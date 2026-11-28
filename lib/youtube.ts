import { enErreurBus } from './errors';
import { t } from './i18n';
import { avecTimeout, verifierScript } from './scripts';
import { identifiantPlaylist } from './urls';
import { fail, sendToTab } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { PlaylistExtraction } from '~/types/models';

/** Demande au content script YouTube d'extraire la playlist de l'onglet ciblé. */
export async function extraireDepuisOnglet(tabId: number): Promise<BusResult<PlaylistExtraction>> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || !identifiantPlaylist(tab.url)) {
      return fail('NO_PLAYLIST', t.errors.noPlaylist);
    }

    await verifierScript(tabId, 'youtube');
    // Garde-fou : le défilement automatique peut être long sur une grosse playlist.
    return await avecTimeout(
      sendToTab(tabId, { type: 'CONTENT_EXTRACT_PLAYLIST' }),
      60_000,
      t.errors.timeout,
    );
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}
