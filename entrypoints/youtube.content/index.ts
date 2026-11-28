import '~/assets/styles/global.css';

import { nanoid } from 'nanoid';

import { chargerDonnees } from '~/lib/storage';
import { queryAll, queryFirst } from '~/lib/dom';
import { enErreurBus } from '~/lib/errors';
import { t } from '~/lib/i18n';
import { identifiantPlaylist, identifiantVideoYouTube } from '~/lib/urls';
import { fail, isContentRequest, ok, sendToBackground } from '~/types/messages';
import type { BusResult, ContentRequest } from '~/types/messages';
import type { PlaylistExtraction } from '~/types/models';

function attendre(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nettoyer(texte: string): string {
  return texte.replace(/\s+/g, ' ').trim();
}

async function extrairePlaylist(): Promise<BusResult<PlaylistExtraction>> {
  try {
    const playlistId = identifiantPlaylist(window.location.href);
    if (!playlistId) return fail('NO_PLAYLIST', t.errors.noPlaylist);

    const reglages = (await chargerDonnees()).settings;
    const conteneur = queryFirst('playlistScrollContainer') ?? document.documentElement;

    let comptePrecedent = -1;
    let stable = 0;
    for (let etape = 0; etape < reglages.maxScrollSteps; etape += 1) {
      const compte = queryAll('playlistItems').length;
      if (compte === comptePrecedent) stable += 1;
      else {
        stable = 0;
        comptePrecedent = compte;
      }
      if (stable >= 3) break;

      if (conteneur instanceof HTMLElement) {
        conteneur.scrollTop += Math.max(200, conteneur.clientHeight * 0.8);
      } else {
        window.scrollBy(0, Math.max(200, window.innerHeight * 0.8));
      }
      await attendre(reglages.scrollDelayMs);
    }

    const tronque = stable < 3;
    const elements = queryAll('playlistItems');
    const vus = new Set<string>();
    const videos: PlaylistExtraction['videos'] = [];

    for (const element of elements) {
      const lien = queryFirst('playlistVideoLink', element);
      const href = lien?.getAttribute('href') ?? '';
      let videoId: string | null = null;
      try {
        videoId = identifiantVideoYouTube(new URL(href, window.location.href).href);
      } catch {
        videoId = null;
      }
      if (!videoId || vus.has(videoId)) continue;
      vus.add(videoId);

      const titre = nettoyer(queryFirst('playlistVideoTitle', element)?.textContent ?? '') || videoId;
      const duree = nettoyer(queryFirst('playlistDuration', element)?.textContent ?? '') || null;
      const indisponible = /^\[?(deleted|private|unavailable|supprim|indisponible)/i.test(titre);

      videos.push({
        id: nanoid(),
        videoId,
        title: titre,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        duration: duree,
        available: !indisponible,
      });
    }

    return ok({
      playlistId,
      title: nettoyer(queryFirst('playlistTitle')?.textContent ?? ''),
      videos,
      truncated: tronque,
    });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function traiter(message: ContentRequest): Promise<BusResult<unknown>> {
  switch (message.type) {
    case 'CONTENT_PING':
      return ok({ pong: true, script: 'youtube' as const });
    case 'CONTENT_EXTRACT_PLAYLIST':
      return extrairePlaylist();
    case 'ADD_SOURCE':
    case 'CONTENT_INJECT_PROMPT':
      return fail('WRONG_SCRIPT', 'Cette action est réservée au content script NotebookLM.');
    default:
      return fail('UNKNOWN_MESSAGE', 'Message non pris en charge.');
  }
}

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    // Badge isolé dans un Shadow Root ; aucun style n'est injecté dans YouTube.
    const ui = await createShadowRootUi(ctx, {
      name: 'notebooklm-violet-youtube-badge',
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
