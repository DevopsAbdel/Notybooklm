import { ExtensionError, enErreurBus } from './errors';
import { t } from './i18n';
import { sendToTab } from '~/types/messages';

export type NomScript = 'notebooklm' | 'youtube';

/** Timeout explicite avec annulation du timer, pour éviter les requêtes pendantes. */
export function avecTimeout<T>(promesse: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new ExtensionError('TIMEOUT', message)), ms);
    promesse.then(
      (valeur) => {
        clearTimeout(timer);
        resolve(valeur);
      },
      (erreur: unknown) => {
        clearTimeout(timer);
        reject(erreur);
      },
    );
  });
}

/** Injecte le fichier de content script compilé, en le retrouvant dans le manifeste. */
export async function injecterScript(tabId: number, nom: NomScript): Promise<void> {
  const manifeste = chrome.runtime.getManifest();
  const groupe = (manifeste.content_scripts ?? []).find((entree) =>
    (entree.js ?? []).some((fichier) => fichier.includes(nom)),
  );
  const fichiers = groupe?.js ?? [];
  if (fichiers.length === 0) {
    throw new ExtensionError('CONTENT_SCRIPT_UNAVAILABLE', t.errors.contentUnavailable);
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: fichiers });
}

/** Vérifie que le content script répond ; sinon l'injecte une fois puis retente. */
export async function verifierScript(tabId: number, nom: NomScript): Promise<void> {
  const ping = await sendToTab(tabId, { type: 'CONTENT_PING' });
  if (ping.ok && ping.data.script === nom) return;

  await injecterScript(tabId, nom);
  const second = await avecTimeout(
    sendToTab(tabId, { type: 'CONTENT_PING' }),
    3_000,
    t.errors.contentUnavailable,
  );
  if (!second.ok || second.data.script !== nom) {
    const normalisee = enErreurBus(
      new ExtensionError('CONTENT_SCRIPT_UNAVAILABLE', t.errors.contentUnavailable),
    );
    throw new ExtensionError(normalisee.code, normalisee.message);
  }
}
