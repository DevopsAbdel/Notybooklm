import { PARAMETRES_DEFAUT } from './defaults';
import { enErreurBus } from './errors';
import { t } from './i18n';
import { avecTimeout, verifierScript } from './scripts';
import {
  ajouterUrls,
  annulerElement,
  annulerTous,
  elementParId,
  journalFile,
  marquerElementEnCours,
  mettreEnPause,
  nettoyerTermines,
  prochainDelai,
  prochainElement,
  relancerEchecs,
} from './queue';
import { resoudreTabCarnet } from './notebooks';
import { chargerDonnees, chargerFile, codeErreurImport, sauvegarderFile } from './storage';
import { trouverOngletNotebook } from './tabs';
import { DOMAINES_NOTEBOOKLM } from './constants';
import { normaliserUrl } from './urls';
import { fail, ok, sendToTab } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { ImportItem, ImportQueue, Settings } from '~/types/models';

/** Garde-fou transitoire : aucun état durable n'est conservé hors du storage. */
let boucleActive = false;

/**
 * Marge appliquée au timeout du bus : le content script doit pouvoir répondre
 * avec sa propre `SelectorError` (clé du sélecteur) avant le timeout générique.
 */
export const MARGE_TIMEOUT_BUS = 5_000;

function attendre(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function delaiBackoff(tentatives: number, reglages: Settings): number {
  const exponentiel = reglages.importDelayMs * 2 ** Math.max(0, tentatives - 1);
  const jitter = Math.floor(Math.random() * (reglages.jitterMs + 1));
  return Math.min(60_000, exponentiel + jitter);
}

async function estOngletCarnetOuvert(tabId: number): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url) return false;
    const hostname = new URL(tab.url).hostname;
    return DOMAINES_NOTEBOOKLM.some(
      (domaine) => hostname === domaine || hostname.endsWith(`.${domaine}`),
    );
  } catch {
    return false;
  }
}

async function traiterElement(
  element: ImportItem,
  tabId: number,
  reglages: Settings,
): Promise<BusResult<{ url: string }>> {
  try {
    await verifierScript(tabId, 'notebooklm');
    const resultat = await avecTimeout(
      sendToTab(tabId, { type: 'ADD_SOURCE', url: element.url, itemId: element.id }),
      reglages.timeoutMs + MARGE_TIMEOUT_BUS,
      t.errors.timeout,
    );
    return resultat;
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

export function appliquerResultat(
  file: ImportQueue,
  id: string,
  resultat: BusResult<{ url: string }>,
  reglages: Settings,
): ImportQueue {
  const element = elementParId(file, id);
  // Une pause ou une annulation survenue pendant l'action annule le résultat.
  if (!element || element.status !== 'running') return file;

  const maintenant = Date.now();
  if (resultat.ok) {
    return {
      ...file,
      items: file.items.map((item) =>
        item.id === id
          ? { ...item, status: 'success' as const, error: null, completedAt: maintenant }
          : item,
      ),
      currentId: null,
      updatedAt: maintenant,
    };
  }

  const tentatives = element.attempts + 1;
  const erreur = {
    code: codeErreurImport(resultat.error.code),
    message: resultat.error.message,
  };
  const nonRetryable = resultat.error.code === 'SESSION_EXPIRED';
  const epuise = tentatives >= reglages.maxAttempts;

  if (nonRetryable || epuise) {
    return {
      ...file,
      items: file.items.map((item) =>
        item.id === id
          ? {
              ...item,
              status: 'failed' as const,
              attempts: tentatives,
              error: erreur,
              completedAt: maintenant,
            }
          : item,
      ),
      currentId: null,
      updatedAt: maintenant,
    };
  }

  const report = maintenant + delaiBackoff(tentatives, reglages);
  return {
    ...file,
    items: file.items.map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'pending' as const,
            attempts: tentatives,
            error: erreur,
            nextAttemptAt: report,
          }
        : item,
    ),
    currentId: null,
    updatedAt: maintenant,
  };
}

/** Boucle séquentielle, relançable à chaque réveil du Service Worker. */
export async function demarrerBoucle(): Promise<void> {
  if (boucleActive) return;
  boucleActive = true;

  try {
    while (true) {
      const file = await chargerFile();
      if (file.status !== 'running') break;

      const maintenant = Date.now();
      const suivant = prochainElement(file, maintenant);
      if (!suivant) {
        const reste = file.items.some((element) => element.status === 'pending');
        if (!reste) {
          await sauvegarderFile({ ...file, status: 'idle', currentId: null });
          break;
        }
        await attendre(Math.min(prochainDelai(file, maintenant), 5_000));
        continue;
      }

      let tabId = file.activeTabId;
      if (tabId === null || !(await estOngletCarnetOuvert(tabId))) {
        const trouve = await trouverOngletNotebook();
        if (!trouve) {
          await sauvegarderFile({
            ...file,
            status: 'paused',
            currentId: null,
            items: file.items.map((element) =>
              element.status === 'pending'
                ? {
                    ...element,
                    error: { code: 'NO_NOTEBOOK_TAB', message: t.errors.noNotebookTab },
                  }
                : element,
            ),
          });
          break;
        }
        tabId = trouve.tabId;
      }

      // L'élément doit être running avant l'appel : appliquerResultat l'exige, et une
      // pause/annulation concurrente doit pouvoir écraser ce statut durablement.
      const enCours = marquerElementEnCours(file, suivant.id);
      await sauvegarderFile({ ...enCours, currentId: suivant.id, activeTabId: tabId });
      const reglages = (await chargerDonnees()).settings;
      const resultat = await traiterElement(suivant, tabId, reglages);

      // Rechargement systématique : une pause ou une annulation survenue pendant ADD_SOURCE
      // est déjà écrite dans le storage et doit gagner sur le résultat de l'action.
      let apres = await chargerFile();
      if (apres.status !== 'running') break;
      apres = appliquerResultat(apres, suivant.id, resultat, reglages);
      await sauvegarderFile(apres);

      const pause =
        reglages.importDelayMs + Math.floor(Math.random() * (reglages.jitterMs + 1));
      await attendre(Math.min(pause, 60_000));
    }
  } finally {
    boucleActive = false;
  }
}

export async function enfileUrls(
  urls: string[],
  titres: string[] = [],
  tabIdFourni?: number,
  notebookUrl?: string,
): Promise<BusResult<{ added: number; duplicates: number }>> {
  const propres = urls.map(normaliserUrl).filter((url): url is string => url !== null);
  if (propres.length === 0) return ok({ added: 0, duplicates: 0 });

  const resolu = await resoudreTabCarnet(notebookUrl, tabIdFourni);
  if (notebookUrl && resolu === null) {
    return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
  }
  let tabId = resolu;
  if (tabId !== null && !(await estOngletCarnetOuvert(tabId))) {
    return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
  }
  if (tabId === null) {
    const trouve = await trouverOngletNotebook();
    if (!trouve) return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
    tabId = trouve.tabId;
  }

  const resultat = ajouterUrls(await chargerFile(), propres, titres);
  await sauvegarderFile({ ...resultat.file, activeTabId: tabId });
  if (resultat.file.status === 'running') void demarrerBoucle();
  return ok({ added: resultat.ajoutes, duplicates: resultat.doublons });
}

export async function actionFile(type: string, itemId?: string): Promise<BusResult<ImportQueue>> {
  let file = await chargerFile();
  switch (type) {
    case 'QUEUE_PAUSE':
      file = mettreEnPause(file);
      break;
    case 'QUEUE_RESUME':
      file = { ...file, status: file.items.length > 0 ? 'running' : 'idle', currentId: null };
      break;
    case 'QUEUE_CANCEL_ALL':
      file = annulerTous(file);
      break;
    case 'QUEUE_CANCEL_ITEM':
      if (!itemId) return fail('MISSING_ID', 'Identifiant d’élément manquant.');
      file = annulerElement(file, itemId);
      break;
    case 'QUEUE_RETRY_FAILED':
      file = relancerEchecs(file);
      break;
    case 'QUEUE_CLEAR_FINISHED':
      file = nettoyerTermines(file);
      break;
    default:
      return fail('UNKNOWN_MESSAGE', 'Action de file inconnue.');
  }
  await sauvegarderFile(file);
  if (file.status === 'running') void demarrerBoucle();
  return ok(file);
}

export async function exporterJournal(): Promise<BusResult<{ text: string }>> {
  return ok({ text: journalFile(await chargerFile()) });
}

export function delaiEntreElements(reglages: Settings = PARAMETRES_DEFAUT): number {
  return reglages.importDelayMs;
}
