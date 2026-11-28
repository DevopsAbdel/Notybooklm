import {
  actionFile,
  demarrerBoucle,
  enfileUrls,
  exporterJournal,
} from '~/lib/importer';
import { injecterPromptDansOnglet } from '~/lib/inject';
import { chargerDonnees, chargerFile } from '~/lib/storage';
import { extraireDepuisOnglet } from '~/lib/youtube';
import {
  listerOnglets,
  listerOngletsNotebook,
  ongletActif,
  tabVersInfo,
  trouverOngletNotebook,
} from '~/lib/tabs';
import { fail, isBackgroundRequest, ok } from '~/types/messages';
import type { BackgroundRequest, BusResult } from '~/types/messages';

async function traiter(message: BackgroundRequest): Promise<BusResult<unknown>> {
  switch (message.type) {
    case 'PING':
      return ok({ pong: true });

    case 'GET_APP_DATA':
      return ok(await chargerDonnees());

    case 'OPEN_SIDE_PANEL':
      return fail('NOT_IMPLEMENTED', 'Ouverture gérée directement par le listener.');

    case 'GET_QUEUE':
      return ok(await chargerFile());

    case 'ENQUEUE_URLS':
      return enfileUrls(message.urls, message.titles ?? [], message.tabId);

    case 'QUEUE_PAUSE':
    case 'QUEUE_RESUME':
    case 'QUEUE_CANCEL_ALL':
    case 'QUEUE_CANCEL_ITEM':
    case 'QUEUE_RETRY_FAILED':
    case 'QUEUE_CLEAR_FINISHED':
      return actionFile(message.type, 'itemId' in message ? message.itemId : undefined);

    case 'QUEUE_EXPORT_LOG':
      return exporterJournal();

    case 'LIST_TABS':
      return ok(await listerOnglets(message.allWindows));

    case 'GET_ACTIVE_TAB':
      return ok(await ongletActif());

    case 'FIND_NOTEBOOK_TAB':
      return ok(await trouverOngletNotebook());

    case 'LIST_NOTEBOOK_TABS':
      return ok(await listerOngletsNotebook());

    case 'OPEN_NOTEBOOK_TAB': {
      const tab = await chrome.tabs.create({ url: message.url });
      return ok(tabVersInfo(tab));
    }

    case 'EXTRACT_PLAYLIST':
      return extraireDepuisOnglet(message.tabId);

    case 'INJECT_PROMPT':
      return injecterPromptDansOnglet(message.tabId, message.text);

    default:
      return fail('UNKNOWN_MESSAGE', 'Message non pris en charge.');
  }
}

export default defineBackground(() => {
  function initialiser() {
    void chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((erreur: unknown) => console.error('[NotybookLM] sidePanel:', erreur));
    void demarrerBoucle().catch((erreur: unknown) =>
      console.error('[NotybookLM] file d’attente:', erreur),
    );
  }

  chrome.runtime.onInstalled.addListener(initialiser);
  chrome.runtime.onStartup.addListener(initialiser);

  chrome.runtime.onMessage.addListener(
    (message: unknown, sender: chrome.runtime.MessageSender, sendResponse: (response: BusResult<unknown>) => void) => {
      if (!isBackgroundRequest(message)) return false;

      if (message.type === 'OPEN_SIDE_PANEL') {
        const tabId = sender.tab?.id;
        if (tabId === undefined) {
          sendResponse(fail('NO_ACTIVE_TAB', 'Onglet actif introuvable.'));
          return false;
        }
        void chrome.sidePanel
          .open({ tabId })
          .then(() => sendResponse(ok({ opened: true })))
          .catch(() => sendResponse(fail('SIDE_PANEL_ERROR', 'Ouverture du panneau impossible.')));
        return true;
      }

      void traiter(message)
        .then(sendResponse)
        .catch((erreur: unknown) => {
          const messageErreur = erreur instanceof Error ? erreur.message : 'Erreur inattendue.';
          sendResponse(fail('UNKNOWN', messageErreur));
        });
      return true;
    },
  );
});
