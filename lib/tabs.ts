import { MATCHES_NOTEBOOKLM } from './constants';
import { filtrerOnglets } from './urls';

import type { TabInfo } from '~/types/models';

export function tabVersInfo(tab: chrome.tabs.Tab): TabInfo {
  return {
    tabId: tab.id ?? -1,
    title: tab.title ?? '',
    url: tab.url ?? '',
    favIconUrl: tab.favIconUrl ?? null,
  };
}

export async function listerOnglets(allWindows: boolean): Promise<TabInfo[]> {
  const onglets = await chrome.tabs.query(allWindows ? {} : { currentWindow: true });
  const infos = onglets.map(tabVersInfo).filter((info) => info.tabId >= 0);
  return filtrerOnglets(infos);
}

export async function ongletActif(): Promise<TabInfo | null> {
  const onglets = await chrome.tabs.query({ active: true, currentWindow: true });
  const premier = onglets[0];
  if (!premier) return null;
  const info = tabVersInfo(premier);
  return info.tabId >= 0 ? info : null;
}

export async function listerOngletsNotebook(): Promise<TabInfo[]> {
  const onglets = await chrome.tabs.query({ url: [...MATCHES_NOTEBOOKLM] });
  return onglets.map(tabVersInfo).filter((info) => info.tabId >= 0);
}

export async function trouverOngletNotebook(): Promise<TabInfo | null> {
  const onglets = await chrome.tabs.query({ url: [...MATCHES_NOTEBOOKLM] });
  const actif = onglets.find((tab) => tab.active);
  const choix = actif ?? onglets[0];
  if (!choix) return null;
  const info = tabVersInfo(choix);
  return info.tabId >= 0 ? info : null;
}

/**
 * Réutilise un Dashboard déjà ouvert : l'active dans sa fenêtre puis ramène
 * cette fenêtre au premier plan. Renvoie `null` s'il faut créer l'onglet.
 */
export async function activerOngletDashboard(url: string): Promise<TabInfo | null> {
  const onglets = await chrome.tabs.query({ url });
  const cible = onglets.find((tab) => tab.url === url && tab.id !== undefined);
  if (!cible || cible.id === undefined) return null;

  await chrome.tabs.update(cible.id, { active: true });
  if (cible.windowId !== undefined && cible.windowId !== chrome.windows.WINDOW_ID_NONE) {
    await chrome.windows.update(cible.windowId, { focused: true });
  }
  return tabVersInfo(cible);
}
