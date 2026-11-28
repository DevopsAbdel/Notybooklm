/**
 * Lecture de sitemaps XML et de flux RSS/Atom depuis le Service Worker.
 * Aucun DOM n'est utilisé : le XML est analysé par un petit extractor de balises,
 * car DOMParser n'existe pas dans un Service Worker MV3.
 */
import { ExtensionError, enErreurBus } from './errors';
import { t } from './i18n';
import { possedeAccesHote } from './permissions';
import { cleUrl, normaliserLiens } from './discovered';
import type { LienBrut } from './discovered';
import { normaliserUrl } from './urls';

import { fail, ok } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import type { DiscoveredLink } from '~/types/models';

const LIMITE_OCTETS = 5 * 1024 * 1024;
const MAX_SITEMAPS = 12;
const MAX_LIENS = 2_000;
const TIMEOUT_MS = 12_000;

const nomAvecPrefixe = (nom: string): string => `(?:[a-z0-9]+:)?${nom}`;

function decoderEntites(texte: string): string {
  return texte
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_tout, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_tout, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&amp;/g, '&')
    .trim();
}

function extraireSections(xml: string, nom: string): string[] {
  const motif = nomAvecPrefixe(nom);
  const regex = new RegExp(`<${motif}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${motif}>`, 'gi');
  return Array.from(xml.matchAll(regex)).map((correspondance) => correspondance[1] ?? '');
}

function texteEnfant(section: string, nom: string): string {
  const motif = nomAvecPrefixe(nom);
  const regex = new RegExp(`<${motif}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${motif}>`, 'i');
  const contenu = section.match(regex)?.[1];
  return contenu ? decoderEntites(contenu) : '';
}

function attributsBalises(xml: string, nom: string): string[] {
  const motif = nomAvecPrefixe(nom);
  const regex = new RegExp(`<${motif}(?:\\s([^>]*))?/?>`, 'gi');
  return Array.from(xml.matchAll(regex)).map((correspondance) => correspondance[1] ?? '');
}

function valeurAttribut(attributs: string, nom: string): string {
  const correspondance = attributs.match(new RegExp(`\\b${nom}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
  return correspondance?.[2] ? decoderEntites(correspondance[2]) : '';
}

function resoudre(href: string, base: string): string | null {
  try {
    const objet = new URL(href.trim(), base);
    if (objet.protocol !== 'http:' && objet.protocol !== 'https:') return null;
    objet.hash = '';
    return objet.href;
  } catch {
    return null;
  }
}

async function lireXml(url: string): Promise<string> {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
  try {
    const reponse = await fetch(url, {
      signal: controle.signal,
      redirect: 'follow',
      credentials: 'omit',
    });
    if (!reponse.ok) {
      throw new ExtensionError('FEED_UNAVAILABLE', `${t.errors.feedUnavailable} (${reponse.status})`);
    }
    const tailleAnnoncee = Number(reponse.headers.get('content-length') ?? '0');
    if (tailleAnnoncee > LIMITE_OCTETS) {
      throw new ExtensionError('FEED_TOO_LARGE', t.errors.feedTooLarge);
    }
    const texte = await reponse.text();
    if (texte.length > LIMITE_OCTETS) {
      throw new ExtensionError('FEED_TOO_LARGE', t.errors.feedTooLarge);
    }
    return texte;
  } catch (erreur) {
    if (erreur instanceof ExtensionError) throw erreur;
    throw new ExtensionError('FEED_UNAVAILABLE', t.errors.feedUnavailable);
  } finally {
    clearTimeout(timer);
  }
}

async function collecter(
  url: string,
  profondeur: number,
  vus: Set<string>,
): Promise<LienBrut[]> {
  if (profondeur > MAX_SITEMAPS || vus.has(cleUrl(url))) return [];
  vus.add(cleUrl(url));

  const xml = await lireXml(url);
  const estSitemap =
    /<(?:[a-z0-9]+:)?urlset\b/i.test(xml) || /<(?:[a-z0-9]+:)?sitemapindex\b/i.test(xml);

  if (estSitemap) {
    const sectionsSitemap = extraireSections(xml, 'sitemap');
    if (sectionsSitemap.length > 0 || /<(?:[a-z0-9]+:)?sitemapindex\b/i.test(xml)) {
      const enfants = sectionsSitemap
        .map((section) => texteEnfant(section, 'loc'))
        .map((href) => resoudre(href, url))
        .filter((enfant): enfant is string => enfant !== null);
      const resultats: LienBrut[] = [];
      for (const enfant of enfants.slice(0, MAX_SITEMAPS)) {
        resultats.push(...(await collecter(enfant, profondeur + 1, vus)));
      }
      return resultats;
    }

    const bruts: LienBrut[] = [];
    for (const section of extraireSections(xml, 'url')) {
      const urlLien = resoudre(texteEnfant(section, 'loc'), url);
      if (urlLien) {
        bruts.push({ url: urlLien, title: texteEnfant(section, 'title'), origin: 'sitemap' });
      }
    }
    return bruts;
  }

  const sections = [...extraireSections(xml, 'item'), ...extraireSections(xml, 'entry')];
  const bruts: LienBrut[] = [];
  for (const section of sections) {
    const titre = texteEnfant(section, 'title');
    let href = texteEnfant(section, 'link');

    if (!href) {
      for (const attributs of attributsBalises(section, 'link')) {
        if (valeurAttribut(attributs, 'rel').toLocaleLowerCase() === 'self') continue;
        href = valeurAttribut(attributs, 'href');
        if (href) break;
      }
    }

    const urlLien = resoudre(href, url);
    if (urlLien) bruts.push({ url: urlLien, title: titre, origin: 'feed' });
  }
  return bruts;
}

/** Extrait les liens d'un sitemap (y compris les index) ou d'un flux RSS/Atom. */
export async function extraireLiensFlux(urlBrute: string): Promise<BusResult<DiscoveredLink[]>> {
  const url = normaliserUrl(urlBrute);
  if (!url) return fail('INVALID_FEED_URL', t.errors.invalidFeedUrl);

  if (!(await possedeAccesHote(url))) {
    return fail('HOST_PERMISSION_REQUIRED', t.import.permissionDenied);
  }

  try {
    const liens = await collecter(url, 0, new Set<string>());
    return ok(normaliserLiens(liens).slice(0, MAX_LIENS));
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}
