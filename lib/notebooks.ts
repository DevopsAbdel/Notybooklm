/** Lecture des carnets réels et de leurs sources via le content script NotebookLM. */
import { nanoid } from 'nanoid';

import { DOMAINES_NOTEBOOKLM } from './constants';
import { cleUrl } from './discovered';
import { enErreurBus } from './errors';
import { t } from './i18n';
import { avecTimeout, verifierScript } from './scripts';
import { listerOngletsNotebook, tabVersInfo } from './tabs';
import { modifierDonneesAtomiquement } from './storage';
import { estUrlNotebook, normaliserUrl } from './urls';

import { fail, ok, sendToTab } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { ListeCarnetsResultat, Notebook, RealNotebook, SourceRef, TabInfo } from '~/types/models';

const TIMEOUT_CONTENU = 15_000;
const CHEMINS_ACCUEIL = [
  '/',
  '/ui',
  '/ui/',
  '/home',
  '/home/',
  '/notebook',
  '/notebook/',
  '/notebooks',
  '/notebooks/',
] as const;

/** Vrai si l'URL est une page d'accueil NotebookLM (tous domaines confondus). */
export function estAccueilNotebook(url: string): boolean {
  try {
    if (!estUrlNotebook(url)) return false;
    const chemin = new URL(url).pathname;
    return (CHEMINS_ACCUEIL as readonly string[]).includes(chemin);
  } catch {
    return false;
  }
}

/**
 * Vrai si l'URL appartient à une session NotebookLM connectée, y compris une
 * page de carnet `/notebook/<id>` sur `notebook.google.com` ou `notebooklm.google.com`.
 */
export function estSessionNotebook(url: string): boolean {
  return estUrlNotebook(url);
}

/** Domaine à ouvrir par défaut : celui d'un onglet déjà présent, sinon le premier autorisé. */
export function domaineSession(onglets: readonly TabInfo[]): string {
  for (const onglet of onglets) {
    try {
      const hote = new URL(onglet.url).hostname;
      const trouve = DOMAINES_NOTEBOOKLM.find(
        (domaine) => hote === domaine || hote.endsWith(`.${domaine}`),
      );
      if (trouve) return trouve;
    } catch {
      // URL d'onglet invalide : on passe au suivant.
    }
  }
  return DOMAINES_NOTEBOOKLM[0] ?? 'notebooklm.google.com';
}

async function attendreChargement(tabId: number): Promise<void> {
  for (let tentative = 0; tentative < 20; tentative += 1) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === 'complete') return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

async function ouvrirEnArrierePlan(url: string): Promise<chrome.tabs.Tab> {
  const tab = await chrome.tabs.create({ url, active: false });
  if (tab.id === undefined) throw new Error(t.errors.tabCreatedWithoutId);
  await attendreChargement(tab.id);
  return tab;
}

function erreurBus(erreur: unknown): BusResult<never> {
  const normalisee = enErreurBus(erreur);
  return fail(normalisee.code, normalisee.message);
}

/**
 * Liste les carnets réels de l'utilisateur avec l'état de la session utilisée.
 *
 * Un onglet sur `/notebook/<id>` compte comme une session connectée : `ub2Bae`
 * est appelé depuis la page elle-même. L'accueil reste privilégié pour le repli
 * DOM, mais n'est plus imposé. `openIfMissing` est réservé à l'action explicite.
 */
export async function listerCarnetsReels(
  openIfMissing = false,
): Promise<BusResult<ListeCarnetsResultat>> {
  try {
    const onglets = await listerOngletsNotebook();
    const accueil = onglets.find((onglet) => estAccueilNotebook(onglet.url));
    const session = onglets.find((onglet) => estSessionNotebook(onglet.url));
    if (!accueil && !session && !openIfMissing) {
      return fail('NO_HOME_TAB', t.errors.noHomeTab);
    }

    const cible =
      accueil ??
      session ??
      tabVersInfo(await ouvrirEnArrierePlan(`https://${domaineSession(onglets)}/`));
    await verifierScript(cible.tabId, 'notebooklm');
    return await avecTimeout(
      sendToTab(cible.tabId, { type: 'CONTENT_LIST_NOTEBOOKS' }),
      TIMEOUT_CONTENU,
      t.errors.timeout,
    );
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

/**
 * Fiches déjà synchronisées qui ne correspondent à aucun vrai carnet.
 * Les fiches saisies à la main (`syncedAt === null`) ne sont jamais retirées.
 */
export function carnetsObsolescents(
  notebooks: readonly Notebook[],
  reels: readonly RealNotebook[],
): string[] {
  const idsReels = new Set(reels.map((reel) => reel.id));
  const clesReelles = new Set(reels.map((reel) => cleUrl(reel.url)));
  return notebooks
    .filter(
      (notebook) =>
        notebook.syncedAt !== null &&
        !idsReels.has(notebook.notebookId ?? '') &&
        !clesReelles.has(cleUrl(notebook.url)),
    )
    .map((notebook) => notebook.id);
}

/** Un seul badge par carte : local, synchronisé, ou rôle réel. */
export function libelleBadgeCarnet(
  carnet: Pick<Notebook, 'syncedAt' | 'role'>,
): string {
  if (carnet.syncedAt === null) return t.dashboard.localOnly;
  return carnet.role === 'unknown' ? t.dashboard.synced : t.dashboard.roles[carnet.role];
}

/**
 * Rattache durablement les carnets réels à la Bibliothèque locale (schéma v2).
 * Les fiches saisies à la main et leurs tags/dossiers sont conservées telles quelles.
 * Les fiches précédemment synchronisées qui ne correspondent plus au RPC sont purgées.
 */
export async function synchroniserCarnetsReels(
  openIfMissing = false,
): Promise<BusResult<{ added: number; updated: number; removed: number; total: number }>> {
  const lecture = await listerCarnetsReels(openIfMissing);
  if (!lecture.ok) return lecture;

  const maintenant = Date.now();
  let added = 0;
  let updated = 0;
  let removed = 0;

  const donnees = await modifierDonneesAtomiquement((brouillon) => {
    for (const reel of lecture.data.carnets) {
      const cle = cleUrl(reel.url);
      const existant = brouillon.notebooks.find(
        (fiche) =>
          (fiche.notebookId !== null && fiche.notebookId === reel.id) ||
          cleUrl(fiche.url) === cle,
      );

      if (existant) {
        existant.notebookId = reel.id;
        existant.title = reel.title;
        existant.url = reel.url;
        existant.role = reel.role;
        existant.syncedAt = maintenant;
        existant.accountKey = reel.accountKey;
        existant.updatedAt = maintenant;
        updated += 1;
      } else {
        brouillon.notebooks.push({
          id: nanoid(),
          title: reel.title,
          url: reel.url,
          folderId: null,
          tagIds: [],
          notes: '',
          notebookId: reel.id,
          role: reel.role,
          syncedAt: maintenant,
          accountKey: reel.accountKey,
          createdAt: maintenant,
          updatedAt: maintenant,
        });
        added += 1;
      }
    }

    const aRetirer = new Set(carnetsObsolescents(brouillon.notebooks, lecture.data.carnets));
    if (aRetirer.size > 0) {
      brouillon.notebooks = brouillon.notebooks.filter((fiche) => !aRetirer.has(fiche.id));
      removed += aRetirer.size;
    }
  });

  return ok({ added, updated, removed, total: donnees.notebooks.length });
}

/** Liste les sources déjà présentes dans un carnet réel. */
export async function listerSourcesCarnet(notebookUrl: string): Promise<BusResult<SourceRef[]>> {
  const propre = normaliserUrl(notebookUrl);
  if (!propre || !estUrlNotebook(propre)) {
    return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
  }

  try {
    const onglets = await listerOngletsNotebook();
    const cle = cleUrl(propre);
    const dejaOuvert = onglets.find((onglet) => cleUrl(onglet.url) === cle);
    const cible = dejaOuvert ?? tabVersInfo(await ouvrirEnArrierePlan(propre));
    await verifierScript(cible.tabId, 'notebooklm');
    return await avecTimeout(
      sendToTab(cible.tabId, { type: 'CONTENT_LIST_SOURCES' }),
      TIMEOUT_CONTENU,
      t.errors.timeout,
    );
  } catch (erreur) {
    return erreurBus(erreur);
  }
}

/** Résout l'onglet cible d'un import : carnet réel fourni ou onglet déjà sélectionné. */
export async function resoudreTabCarnet(
  notebookUrl: string | undefined,
  tabIdFourni?: number,
): Promise<number | null> {
  if (!notebookUrl) return tabIdFourni ?? null;
  const propre = normaliserUrl(notebookUrl);
  if (!propre || !estUrlNotebook(propre)) return null;

  try {
    const onglets = await listerOngletsNotebook();
    const cle = cleUrl(propre);
    const trouve = onglets.find((onglet) => cleUrl(onglet.url) === cle);
    if (trouve) return trouve.tabId;
    const tab = await ouvrirEnArrierePlan(propre);
    return tab.id ?? null;
  } catch {
    return null;
  }
}


/** Trouve un onglet NotebookLM correspondant à l'URL, ou l'ouvre en arrière-plan. */
export async function trouverOuOuvrirCarnet(notebookUrl: string): Promise<TabInfo | null> {
  const propre = normaliserUrl(notebookUrl);
  if (!propre || !estUrlNotebook(propre)) return null;

  try {
    const onglets = await listerOngletsNotebook();
    const cle = cleUrl(propre);
    const trouve = onglets.find((onglet) => cleUrl(onglet.url) === cle);
    if (trouve) return trouve;
    const tab = await ouvrirEnArrierePlan(propre);
    return tabVersInfo(tab);
  } catch {
    return null;
  }
}
