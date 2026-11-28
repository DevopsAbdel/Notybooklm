import '~/assets/styles/global.css';

import { PARAMETRES_DEFAUT } from '~/lib/defaults';
import { clickSafely, queryFirst, typeIntoField, waitForElement, waitForRemoval } from '~/lib/dom';
import { ExtensionError, enErreurBus } from '~/lib/errors';
import { t } from '~/lib/i18n';
import { fail, isContentRequest, ok, sendToBackground } from '~/types/messages';
import type { BusResult, ContentRequest } from '~/types/messages';

const DELAI_ATTENTE = PARAMETRES_DEFAUT.timeoutMs;

async function ajouterSource(url: string): Promise<BusResult<{ url: string }>> {
  try {
    try {
      await waitForElement('pageLoaded', DELAI_ATTENTE);
    } catch {
      throw new ExtensionError('PAGE_NOT_READY', t.errors.pageNotReady);
    }

    if (queryFirst('sessionExpired')) {
      throw new ExtensionError('SESSION_EXPIRED', t.errors.sessionExpired);
    }

    clickSafely(await waitForElement('addSourceButton', DELAI_ATTENTE));

    const optionWeb = queryFirst('webSourceOption');
    if (optionWeb) clickSafely(optionWeb);

    const champ = await waitForElement('urlInput', DELAI_ATTENTE);
    typeIntoField(champ, url);

    clickSafely(await waitForElement('confirmAddSource', DELAI_ATTENTE));

    try {
      await waitForRemoval('sourceDialog', DELAI_ATTENTE);
    } catch {
      throw new ExtensionError('NETWORK_OR_DOM_ERROR', t.errors.confirmFailed);
    }

    return ok({ url });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function injecterPrompt(texte: string): Promise<BusResult<{ injected: true }>> {
  try {
    const champ = await waitForElement('chatInput', DELAI_ATTENTE);
    typeIntoField(champ, texte);
    return ok({ injected: true });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function traiter(message: ContentRequest): Promise<BusResult<unknown>> {
  switch (message.type) {
    case 'CONTENT_PING':
      return ok({ pong: true, script: 'notebooklm' as const });
    case 'ADD_SOURCE':
      return ajouterSource(message.url);
    case 'CONTENT_INJECT_PROMPT':
      return injecterPrompt(message.text);
    case 'CONTENT_EXTRACT_PLAYLIST':
      return fail('WRONG_SCRIPT', 'Cette action est réservée au content script YouTube.');
    default:
      return fail('UNKNOWN_MESSAGE', 'Message non pris en charge.');
  }
}

export default defineContentScript({
  matches: ['https://notebooklm.google.com/*', 'https://notebook.google.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    // Le badge est monté dans un Shadow Root : aucun style n'est injecté dans la page Google.
    const ui = await createShadowRootUi(ctx, {
      name: 'notybooklm-violet-notebooklm',
      position: 'overlay',
      alignment: 'top-right',
      anchor: 'body',
      zIndex: 2_147_483_647,
      isolateEvents: true,
      onMount(container) {
        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.title = t.content.openPanel;
        bouton.setAttribute('aria-label', t.content.openPanel);
        bouton.textContent = '✦';
        bouton.style.cssText =
          'width:34px;height:34px;border-radius:9999px;border:1px solid #8B5CF6;background:#1E293B;color:#F1F5F9;font-size:16px;cursor:pointer;box-shadow:0 8px 20px rgba(124,58,237,.35);';
        bouton.addEventListener('click', () => {
          void sendToBackground({ type: 'OPEN_SIDE_PANEL' });
        });
        container.append(bouton);
        return bouton;
      },
    });
    ui.mount();

    chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      if (!isContentRequest(message)) return false;
      void traiter(message).then(sendResponse);
      return true;
    });
  },
});
