/** Récupération des liens de la page active via `activeTab` ; tous les sélecteurs viennent de config/selectors.ts. */
import { SELECTEURS } from '~/config/selectors';
import { enErreurBus } from './errors';
import { normaliserLiens } from './discovered';
import type { LienBrut } from './discovered';
import { t } from './i18n';
import { estUrlImportable } from './urls';

import { fail, ok } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { DiscoveredLink } from '~/types/models';

interface LienPage {
  href: string;
  title: string;
}

export async function extraireLiensPage(tabId: number): Promise<BusResult<DiscoveredLink[]>> {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url || !estUrlImportable(tab.url)) {
      return fail('PAGE_NOT_IMPORTABLE', t.errors.pageLinksUnavailable);
    }

    const [resultat] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (selecteurs: string[]): LienPage[] => {
        const trouves: LienPage[] = [];
        for (const selecteur of selecteurs) {
          const elements = Array.from(document.querySelectorAll<HTMLAnchorElement>(selecteur));
          if (elements.length === 0) continue;
          for (const element of elements) {
            const href = element.getAttribute('href');
            if (!href) continue;
            trouves.push({
              href: new URL(href, window.location.href).href,
              title: (element.textContent ?? '').replace(/\s+/g, ' ').trim(),
            });
          }
          break;
        }
        return trouves;
      },
      args: [[...SELECTEURS.webPageLinks.selectors]],
    });

    const bruts: LienBrut[] = (resultat?.result ?? []).map((lien) => ({
      url: lien.href,
      title: lien.title,
      origin: 'page' as const,
    }));
    return ok(normaliserLiens(bruts).filter((lien) => estUrlImportable(lien.url)));
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(
      normalisee.code === 'UNKNOWN' ? 'PAGE_LINKS_UNAVAILABLE' : normalisee.code,
      t.errors.pageLinksUnavailable,
    );
  }
}
