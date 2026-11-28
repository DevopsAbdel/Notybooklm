import { normaliserUrl } from './urls';

import type { DiscoveredLink, SourceRef } from '~/types/models';

type OrigineLien = DiscoveredLink['origin'];

export interface LienBrut {
  url: string;
  title: string;
  origin: OrigineLien;
}

/** Clé de comparaison stable : host minuscule, slash final et fragment ignorés. */
export function cleUrl(url: string): string {
  const propre = normaliserUrl(url);
  try {
    const objet = new URL(propre ?? url.trim());
    const chemin = objet.pathname.length > 1 ? objet.pathname.replace(/\/+$/, '') : objet.pathname;
    return `${objet.origin.toLowerCase()}${chemin}${objet.search}`;
  } catch {
    return url.trim().toLocaleLowerCase();
  }
}

export function domaineDe(url: string): string {
  try {
    return new URL(normaliserUrl(url) ?? url).hostname.replace(/^www\./, '').toLocaleLowerCase();
  } catch {
    return '';
  }
}

/** Normalise, déduplique et enrichit une liste de liens découverts. */
export function normaliserLiens(bruts: LienBrut[]): DiscoveredLink[] {
  const vus = new Set<string>();
  const liens: DiscoveredLink[] = [];

  for (const brut of bruts) {
    const url = normaliserUrl(brut.url);
    if (!url) continue;
    const cle = cleUrl(url);
    if (vus.has(cle)) continue;
    vus.add(cle);
    liens.push({
      url,
      title: brut.title.trim() || domaineDe(url) || url,
      domain: domaineDe(url),
      origin: brut.origin,
    });
  }

  return liens;
}

/** Vrai si l'URL est déjà présente parmi les sources du carnet cible. */
export function estDejaPresent(url: string, sources: SourceRef[]): boolean {
  const cle = cleUrl(url);
  return sources.some((source) => cleUrl(source.url) === cle);
}

/** Domaines uniques d'une liste de liens, triés par ordre alphabétique. */
export function domainesDesLiens(liens: DiscoveredLink[]): string[] {
  return Array.from(new Set(liens.map((lien) => lien.domain).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'fr'),
  );
}
