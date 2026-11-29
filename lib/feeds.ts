/**
 * Lecture de sitemaps XML et de flux RSS/Atom depuis le Service Worker.
 * Le XML est analysé par fast-xml-parser : aucun DOM n'est utilisé, car
 * DOMParser n'existe pas dans un Service Worker MV3.
 */
import { XMLParser, XMLValidator } from 'fast-xml-parser';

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
const PROFONDEUR_MAX = 4;

const analyseur = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  removeNSPrefix: true,
});

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function enTableau(valeur: unknown): unknown[] {
  if (valeur === undefined || valeur === null) return [];
  return Array.isArray(valeur) ? valeur : [valeur];
}

function texteNoeud(valeur: unknown): string {
  if (typeof valeur === 'string') return valeur.trim();
  if (typeof valeur === 'number' || typeof valeur === 'boolean') return String(valeur);
  if (Array.isArray(valeur)) {
    return valeur
      .map((element) => texteNoeud(element))
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  if (estObjet(valeur)) {
    for (const cle of ['#text', '#cdata']) {
      const enfant = valeur[cle];
      if (enfant !== undefined) return texteNoeud(enfant);
    }
  }
  return '';
}

function recuperer(objet: unknown, nom: string): unknown {
  if (!estObjet(objet)) return undefined;
  const cible = nom.toLocaleLowerCase();
  for (const [cle, valeur] of Object.entries(objet)) {
    if (cle.toLocaleLowerCase() === cible) return valeur;
  }
  return undefined;
}

function collecterNoeuds(valeur: unknown, nom: string, profondeur = 0): unknown[] {
  if (profondeur > PROFONDEUR_MAX) return [];
  if (Array.isArray(valeur)) {
    return valeur.flatMap((element) => collecterNoeuds(element, nom, profondeur));
  }
  if (!estObjet(valeur)) return [];

  const resultats: unknown[] = [];
  for (const [cle, enfant] of Object.entries(valeur)) {
    if (cle.toLocaleLowerCase() === nom.toLocaleLowerCase()) {
      resultats.push(...enTableau(enfant));
    } else {
      resultats.push(...collecterNoeuds(enfant, nom, profondeur + 1));
    }
  }
  return resultats;
}

function analyserXml(xml: string): unknown {
  const validation = XMLValidator.validate(xml);
  if (validation !== true) {
    throw new ExtensionError('FEED_INVALID_XML', t.errors.feedInvalidXml);
  }
  return analyseur.parse(xml);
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

function hrefDepuisSection(section: unknown, base: string): string | null {
  for (const lien of collecterNoeuds(section, 'link')) {
    if (typeof lien === 'string') {
      const href = resoudre(lien, base);
      if (href) return href;
      continue;
    }
    if (estObjet(lien)) {
      const rel = texteNoeud(recuperer(lien, '@_rel')).toLocaleLowerCase();
      if (rel === 'self') continue;
      const brut = texteNoeud(recuperer(lien, '@_href')) || texteNoeud(lien);
      const href = resoudre(brut, base);
      if (href) return href;
    }
  }
  return null;
}

async function collecter(
  url: string,
  profondeur: number,
  vus: Set<string>,
): Promise<LienBrut[]> {
  if (profondeur > MAX_SITEMAPS || vus.has(cleUrl(url))) return [];
  vus.add(cleUrl(url));

  const racine = analyserXml(await lireXml(url));
  const estIndex = collecterNoeuds(racine, 'sitemapindex').length > 0;
  const estSitemap = estIndex || collecterNoeuds(racine, 'urlset').length > 0;

  if (estIndex) {
    const enfants = collecterNoeuds(racine, 'sitemap')
      .map((noeud) => texteNoeud(recuperer(noeud, 'loc')))
      .map((href) => resoudre(href, url))
      .filter((enfant): enfant is string => enfant !== null);
    const resultats: LienBrut[] = [];
    for (const enfant of enfants.slice(0, MAX_SITEMAPS)) {
      resultats.push(...(await collecter(enfant, profondeur + 1, vus)));
    }
    return resultats;
  }

  if (estSitemap) {
    const bruts: LienBrut[] = [];
    for (const noeud of collecterNoeuds(racine, 'url')) {
      const urlLien = resoudre(texteNoeud(recuperer(noeud, 'loc')), url);
      if (!urlLien) continue;
      bruts.push({
        url: urlLien,
        title: texteNoeud(recuperer(noeud, 'title')),
        origin: 'sitemap',
      });
    }
    return bruts;
  }

  const sections = [...collecterNoeuds(racine, 'item'), ...collecterNoeuds(racine, 'entry')];
  const bruts: LienBrut[] = [];
  for (const section of sections) {
    const urlLien = hrefDepuisSection(section, url);
    if (!urlLien) continue;
    bruts.push({
      url: urlLien,
      title: texteNoeud(recuperer(section, 'title')),
      origin: 'feed',
    });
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
