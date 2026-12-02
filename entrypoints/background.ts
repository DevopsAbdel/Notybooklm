import {
  actionFile,
  demarrerBoucle,
  enfileUrls,
  exporterJournal,
} from '~/lib/importer';
import { COMPTE_LOCAL } from '~/lib/defaults';
import {
  deplacerSourcesVersDossier,
  purgerCacheCarnet,
  renommerSources,
} from '~/lib/db';
import { injecterPromptDansOnglet } from '~/lib/inject';
import { extraireLiensFlux } from '~/lib/feeds';
import { t } from '~/lib/i18n';
import {
  listerCarnetsReels,
  listerSourcesCarnet,
  synchroniserCarnetsReels,
  trouverOuOuvrirCarnet,
} from '~/lib/notebooks';
import { extraireLiensPage } from '~/lib/page-links';
import { rechercherGlobalement } from '~/lib/search';
import {
  alimenterCacheSources,
  lireCacheExport,
  lireSourcesCache,
  purgerCacheDepuisBus,
} from '~/lib/source-cache';
import { chargerDonnees, chargerFile } from '~/lib/storage';
import { estUrlNotebook } from '~/lib/urls';
import { enErreurBus } from '~/lib/errors';
import { avecTimeout, verifierScript } from '~/lib/scripts';
import { extraireDepuisOnglet } from '~/lib/youtube';
import {
  activerOngletDashboard,
  listerOnglets,
  listerOngletsNotebook,
  ongletActif,
  tabVersInfo,
  trouverOngletNotebook,
} from '~/lib/tabs';
import { fail, isBackgroundRequest, ok, sendToTab } from '~/types/messages';
import type { BackgroundRequest, BusResult } from '~/types/messages';

async function traiter(message: BackgroundRequest): Promise<BusResult<unknown>> {
  switch (message.type) {
    case 'PING':
      return ok({ pong: true });

    case 'GET_APP_DATA':
      return ok(await chargerDonnees());

    case 'OPEN_SIDE_PANEL':
      return fail('NOT_IMPLEMENTED', 'Ouverture gérée directement par le listener.');

    case 'OPEN_DASHBOARD': {
      const url = chrome.runtime.getURL('dashboard.html');
      // Un seul Dashboard : on active et on focus l'onglet existant s'il y en a un.
      const existant = await activerOngletDashboard(url);
      if (existant) return ok(existant);
      const tab = await chrome.tabs.create({ url });
      return ok(tabVersInfo(tab));
    }

    case 'GET_QUEUE':
      return ok(await chargerFile());

    case 'ENQUEUE_URLS':
      return enfileUrls(message.urls, message.titles ?? [], message.tabId, message.notebookUrl);

    case 'LIST_REAL_NOTEBOOKS':
      return listerCarnetsReels(message.openIfMissing === true);

    case 'SYNC_REAL_NOTEBOOKS':
      return synchroniserCarnetsReels(message.openIfMissing === true);

    case 'LIST_NOTEBOOK_SOURCES':
      return listerSourcesCarnet(message.notebookUrl);

    case 'CACHE_SOURCES':
      return alimenterCacheSources(message.notebookUrl, message.accountKey);

    case 'LIST_CACHED_SOURCES':
      return lireSourcesCache(message.notebookUrl, message.accountKey);

    case 'LIST_EXPORT_CACHE':
      return lireCacheExport(message.notebookIds, message.accountKey ?? COMPTE_LOCAL);

    case 'PURGE_SOURCE_CACHE':
      return purgerCacheDepuisBus(message.accountKey);

    case 'PURGE_NOTEBOOK_CACHE':
      return ok({
        removed: await purgerCacheCarnet(
          message.accountKey ?? COMPTE_LOCAL,
          message.notebookId,
        ),
      });

    case 'MOVE_SOURCES_TO_FOLDER':
      return ok({
        moved: await deplacerSourcesVersDossier(
          message.accountKey ?? COMPTE_LOCAL,
          message.notebookId,
          message.sourceIds,
          message.folderId,
        ),
      });

    case 'RENAME_CACHED_SOURCES':
      return ok({
        renamed: await renommerSources(
          message.accountKey ?? COMPTE_LOCAL,
          message.notebookId,
          message.updates,
        ),
      });

    case 'GET_PROMPTS_STATE': {
      const d = await chargerDonnees();
      return ok({ prompts: d.prompts, promptAutoSend: d.settings.promptAutoSend ?? false, quickActions: d.settings.quickActions ?? [] });
    }
    case 'SEARCH_GLOBAL':
      return rechercherGlobalement(message.requete, message.filtres, message.accountKey);

    case 'FETCH_LINK_FEED':
      return extraireLiensFlux(message.url);

    case 'EXTRACT_PAGE_LINKS': {
      const actif = await ongletActif();
      if (!actif) return fail('NO_ACTIVE_TAB', t.errors.noActiveTab);
      return extraireLiensPage(actif.tabId);
    }

    case 'EXTRACT_NOTEBOOK_CHAT': {
      const onglet = message.notebookUrl
        ? await trouverOuOuvrirCarnet(message.notebookUrl)
        : await trouverOngletNotebook();
      if (!onglet) return fail('NO_NOTEBOOK_TAB', t.errors.noNotebookTab);
      try {
        await verifierScript(onglet.tabId, 'notebooklm');
        return await avecTimeout(
          sendToTab(onglet.tabId, { type: 'CONTENT_EXTRACT_CHAT' }),
          15_000,
          t.errors.timeout,
        );
      } catch (erreur) {
        const normalisee = enErreurBus(erreur);
        return fail(normalisee.code, normalisee.message);
      }
    }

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
      if (!estUrlNotebook(message.url)) {
        return fail('INVALID_NOTEBOOK_URL', t.errors.invalidNotebookUrl);
      }
      const tab = await chrome.tabs.create({ url: message.url });
      return ok(tabVersInfo(tab));
    }

    case 'EXTRACT_PLAYLIST':
      return extraireDepuisOnglet(message.tabId);

    case 'INJECT_PROMPT':
      return injecterPromptDansOnglet(message.tabId, message.text);

    default:
      return fail('UNKNOWN_MESSAGE', t.errors.unknownMessage);
  }
}

export default defineBackground(() => {
  function initialiser() {
    void chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((erreur: unknown) => console.error('[NotebookLM Violet] sidePanel:', erreur));
    void demarrerBoucle().catch((erreur: unknown) =>
      console.error('[NotebookLM Violet] file d’attente:', erreur),
    );
    // Alarme de reprise : un Service Worker MV3 peut être suspendu alors que la file
    // est encore `running`. L'appel remplace toute alarme du même nom.
    chrome.alarms.create('resume-queue', { periodInMinutes: 1 });
  }

  chrome.runtime.onInstalled.addListener(initialiser);
  chrome.runtime.onStartup.addListener(initialiser);

  chrome.alarms.onAlarm.addListener((alarme) => {
    if (alarme.name !== 'resume-queue') return;
    void (async () => {
      const file = await chargerFile();
      if (file.status !== 'running') return;
      await demarrerBoucle();
    })().catch((erreur: unknown) =>
      console.error('[NotebookLM Violet] reprise de la file:', erreur),
    );
  });

  chrome.runtime.onMessage.addListener(
    (message: unknown, sender: chrome.runtime.MessageSender, sendResponse: (response: BusResult<unknown>) => void) => {
      if (!isBackgroundRequest(message)) return false;

      if (message.type === 'OPEN_SIDE_PANEL') {
        const tabId = sender.tab?.id;
        if (tabId === undefined) {
          sendResponse(fail('NO_ACTIVE_TAB', t.errors.noActiveTab));
          return false;
        }
        void chrome.sidePanel
          .open({ tabId })
          .then(() => sendResponse(ok({ opened: true })))
          .catch(() => sendResponse(fail('SIDE_PANEL_ERROR', t.errors.sidePanelError)));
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
