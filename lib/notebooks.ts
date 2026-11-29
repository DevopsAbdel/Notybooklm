/** Lecture des carnets réels et de leurs sources via le content script NotebookLM. */
import { nanoid } from 'nanoid';

import { cleUrl } from './discovered';
import { enErreurBus } from './errors';
import { t } from './i18n';
import { avecTimeout, verifierScript } from './scripts';
import { listerOngletsNotebook, tabVersInfo } from './tabs';
import { modifierDonneesAtomiquement } from './storage';
import { estUrlNotebook, normaliserUrl } from './urls';

import { fail, ok, sendToTab } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { RealNotebook, SourceRef } from '~/types/models';

const ACCUEIL_NOTEBOOKLM = 'https://notebooklm.google.com/';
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

/** Vrai si l'URL est la page d'accueil (et non la page d'un carnet précis). */
export function estAccueilNotebook(url: string): boolean {
  try {
    const objet = new URL(url);
    if (!estUrlNotebook(url)) return false;
    return (
      (CHEMINS_ACCUEIL as readonly string[]).includes(objet.pathname) ||
      !objet.pathname.startsWith('/notebook/')
    );
  } catch {
    return false;
  }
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
 * Liste les carnets réels de l'utilisateur.
 * Par défaut, lit un onglet d'accueil déjà ouvert sans en créer un nouveau.
 * `openIfMissing` est réservé à l'action explicite « Actualiser les carnets ».
 */
export async function listerCarnetsReels(openIfMissing = false): Promise<BusResult<RealNotebook[]>> {
  try {
    const onglets = await listerOngletsNotebook();
    const accueil = onglets.find((onglet) => estAccueilNotebook(onglet.url));
    if (!accueil && !openIfMissing) {
      return fail('NO_HOME_TAB', t.errors.noHomeTab);
    }
    const cible = accueil ?? tabVersInfo(await ouvrirEnArrierePlan(ACCUEIL_NOTEBOOKLM));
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
 * Rattache durablement les carnets réels à la Bibliothèque locale (schéma v2).
 * Les fiches saisies à la main et leurs tags/dossiers sont conservées telles quelles.
 */
export async function synchroniserCarnetsReels(
  openIfMissing = false,
): Promise<BusResult<{ added: number; updated: number; total: number }>> {
  const lecture = await listerCarnetsReels(openIfMissing);
  if (!lecture.ok) return lecture;

  const maintenant = Date.now();
  let added = 0;
  let updated = 0;

  const donnees = await modifierDonneesAtomiquement((brouillon) => {
    for (const reel of lecture.data) {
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
  });

  return ok({ added, updated, total: donnees.notebooks.length });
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
