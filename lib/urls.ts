import { DOMAINES_NOTEBOOKLM, PREFIXES_NON_IMPORTABLES } from './constants';

import type { TabInfo } from '~/types/models';

export interface AnalyseUrls {
  valides: string[];
  doublons: number;
  invalides: string[];
  total: number;
}

/** Nettoie, valide et déduplique une liste d'URLs collée par l'utilisateur. */
export function analyserUrls(texte: string): AnalyseUrls {
  const segments = texte.split(/[\s,;]+/).filter((segment) => segment.length > 0);
  const vus = new Set<string>();
  const valides: string[] = [];
  const invalides: string[] = [];
  let doublons = 0;

  for (const segment of segments) {
    const url = normaliserUrl(segment);
    if (!url) {
      invalides.push(segment);
      continue;
    }
    if (vus.has(url)) {
      doublons += 1;
      continue;
    }
    vus.add(url);
    valides.push(url);
  }

  return { valides, doublons, invalides, total: segments.length };
}

export function normaliserUrl(brut: string): string | null {
  try {
    const url = new URL(brut.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** Découpe une URL YouTube canonique en identifiant vidéo. */
export function identifiantVideoYouTube(url: string): string | null {
  try {
    const objet = new URL(url);
    if (!/(^|\.)youtube\.com$/.test(objet.hostname)) return null;
    if (objet.pathname === '/watch') return objet.searchParams.get('v');
    if (objet.pathname.startsWith('/shorts/')) return objet.pathname.split('/')[2] ?? null;
    if (objet.pathname.startsWith('/embed/')) return objet.pathname.split('/')[2] ?? null;
    return null;
  } catch {
    return null;
  }
}

/** Option du dialogue d'ajout à activer pour une URL donnée. */
export function optionSource(url: string): 'youtube' | 'web' {
  return identifiantVideoYouTube(url) ? 'youtube' : 'web';
}

/** Vrai si l'URL pointe vers un des deux domaines NotebookLM autorisés. */
export function estUrlNotebook(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    return DOMAINES_NOTEBOOKLM.some(
      (domaine) => hostname === domaine || hostname.endsWith(`.${domaine}`),
    );
  } catch {
    return false;
  }
}

/** Filtre les onglets système et les onglets NotebookLM eux-mêmes. */
export function estUrlImportable(url: string): boolean {
  if (!url) return false;
  if (PREFIXES_NON_IMPORTABLES.some((prefixe) => url.toLowerCase().startsWith(prefixe))) {
    return false;
  }
  const normalisee = normaliserUrl(url);
  if (!normalisee) return false;
  return !estUrlNotebook(normalisee);
}

export function filtrerOnglets(onglets: TabInfo[]): TabInfo[] {
  return onglets.filter((onglet) => estUrlImportable(onglet.url));
}

/** Détecte une playlist YouTube et retourne son identifiant. */
export function identifiantPlaylist(url: string): string | null {
  try {
    const objet = new URL(url);
    if (objet.hostname !== 'www.youtube.com' && objet.hostname !== 'm.youtube.com') return null;
    const liste = objet.searchParams.get('list');
    if (!liste) return null;
    const estPlaylist = objet.pathname === '/playlist' || objet.pathname === '/watch';
    return estPlaylist ? liste : null;
  } catch {
    return null;
  }
}
