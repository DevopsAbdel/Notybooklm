import { enErreurBus } from './errors';
import { t } from './i18n';
import { avecTimeout, verifierScript } from './scripts';
import { estUrlNotebook } from './urls';
import { fail, sendToTab } from '~/types/messages';
import type { BusResult } from '~/types/messages';

/** Injecte un prompt dans le champ de chat de l'onglet NotebookLM ciblé. */
export async function injecterPromptDansOnglet(
  tabId: number,
  texte: string,
): Promise<BusResult<{ injected: true }>> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || !estUrlNotebook(tab.url)) {
      return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
    }
    await verifierScript(tabId, 'notebooklm');
    return await avecTimeout(
      sendToTab(tabId, { type: 'CONTENT_INJECT_PROMPT', text: texte }),
      10_000,
      t.errors.timeout,
    );
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}
