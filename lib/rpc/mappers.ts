/** Mappers Zod 4 : aucune donnée RPC brute ne remonte dans l'interface. */
import { z } from 'zod';

import { DOMAINES_NOTEBOOKLM } from '~/lib/constants';
import { COMPTE_LOCAL } from '~/lib/defaults';

import type { NotebookRole, RealNotebook, SourceRef } from '~/types/models';

/** Enveloppe `batchexecute` : les trois premiers éléments sont invariants. */
const enveloppeSchema = z.array(
  z.tuple([z.literal('wrb.fr'), z.string(), z.string()]).rest(z.unknown()),
);

/** Ligne de carnet renvoyée par `ub2Bae` (15 champs observés). */
const ligneCarnetSchema = z.tuple([
  z.string().min(1), // [0] titre
  z.array(z.unknown()), // [1] détails
  z.string().min(1), // [2] identifiant du carnet
  z.string(), // [3] emoji
  z.null(), // [4]
  z.array(z.unknown()).min(1), // [5] métadonnées, dont le rôle en [0]
  z.null(), // [6]
  z.union([z.array(z.unknown()), z.null()]), // [7]
  z.union([z.array(z.unknown()), z.null()]), // [8]
  z.array(z.unknown()), // [9]
  z.array(z.unknown()), // [10]
  z.null(), // [11]
  z.null(), // [12]
  z.null(), // [13]
  z.array(z.unknown()), // [14]
]);

/** Ligne de source renvoyée par `rLM1Ne` (4 champs observés). */
const ligneSourceSchema = z.tuple([
  z.array(z.string().min(1)).min(1), // [0] identifiant de la source
  z.string(), // [1] titre
  z.array(z.unknown()), // [2] métadonnées (type MIME)
  z.array(z.unknown()), // [3] état
]);

const domaineSchema = z.enum(DOMAINES_NOTEBOOKLM);

/** Déroule l'enveloppe et parse la charge JSON sérialisée. */
function chargeEnveloppe(valeur: unknown): unknown | null {
  const analyse = enveloppeSchema.safeParse(valeur);
  if (!analyse.success || !analyse.data[0]) return null;
  try {
    const parse: unknown = JSON.parse(analyse.data[0][2]);
    return parse;
  } catch {
    return null;
  }
}

/** `Notebook.userRole` : 1 = owner, 2 = editor, 3 = viewer (doc RPC publique). */
function roleDepuisCode(valeur: unknown): NotebookRole {
  const analyse = z.number().int().safeParse(valeur);
  if (!analyse.success) return 'unknown';
  if (analyse.data === 1) return 'owner';
  if (analyse.data === 2) return 'editor';
  if (analyse.data === 3) return 'viewer';
  return 'unknown';
}

/** Construit une URL du carnet sur le domaine réellement utilisé par la session. */
function urlCarnet(id: string, domaine: string): string | null {
  const valide = domaineSchema.safeParse(domaine);
  if (!valide.success) return null;
  return `https://${valide.data}/notebook/${encodeURIComponent(id)}`;
}

/**
 * Mappe la réponse de `ub2Bae` vers des carnets réels.
 * `null` si l'enveloppe ou une ligne a une forme inattendue : le repli DOM prend le relais.
 */
export function mapperCarnetsRpc(
  valeur: unknown,
  accountKey: string = COMPTE_LOCAL,
  domaine: string = 'notebook.google.com',
): RealNotebook[] | null {
  if (!domaineSchema.safeParse(domaine).success) return null;
  const charge = chargeEnveloppe(valeur);
  const analyse = z.array(z.array(ligneCarnetSchema).min(1)).safeParse(charge);
  if (!analyse.success) return null;

  const lignes = analyse.data[0];
  if (!lignes) return null;
  const carnets: RealNotebook[] = [];
  const vus = new Set<string>();

  for (const ligne of lignes) {
    const url = urlCarnet(ligne[2], domaine);
    if (!url || vus.has(ligne[2])) continue;
    vus.add(ligne[2]);
    carnets.push({
      id: ligne[2],
      title: ligne[0],
      url,
      role: roleDepuisCode(ligne[5][0]),
      accountKey,
    });
  }

  return carnets;
}

/** Cherche un type MIME dans les métadonnées d'une source, sur deux niveaux. */
function typeMime(valeur: unknown, profondeur = 0): string | null {
  if (profondeur > 2 || valeur === null) return null;
  if (typeof valeur === 'string') {
    return /^[a-z][a-z0-9.+-]*\/[a-z0-9.+-]+$/i.test(valeur) ? valeur.toLocaleLowerCase('fr') : null;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      const trouve = typeMime(element, profondeur + 1);
      if (trouve) return trouve;
    }
  }
  return null;
}

function kindDepuisMime(mime: string | null): SourceRef['kind'] {
  if (!mime) return 'unknown';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('application/') || mime.startsWith('text/')) return 'file';
  return 'unknown';
}

/**
 * Mappe la réponse de `rLM1Ne` vers les sources d'un carnet.
 *
 * Le RPC ne renvoie ni URL d'origine ni titre d'URL : il fournit un identifiant
 * de source et un titre. `url` est donc une référence locale au carnet, avec
 * `sourceId` en paramètre, qui sert de clé de déduplication stable. Le repli DOM
 * reste la source des URL d'origine quand il est disponible.
 */
export function mapperSourcesRpc(
  valeur: unknown,
  notebookId: string,
  domaine: string = 'notebook.google.com',
): SourceRef[] | null {
  if (!domaineSchema.safeParse(domaine).success) return null;
  const charge = chargeEnveloppe(valeur);
  const analyse = z.array(z.array(z.unknown()).min(2)).safeParse(charge);
  if (!analyse.success) return null;

  const carnet = analyse.data[0];
  if (!carnet) return null;
  const sources = z.array(ligneSourceSchema).safeParse(carnet[1]);
  if (!sources.success) return null;
  const urlBase = urlCarnet(notebookId, domaine);
  if (!urlBase) return null;

  const resultat: SourceRef[] = [];
  const vus = new Set<string>();
  for (const ligne of sources.data) {
    const identifiant = ligne[0][0];
    if (!identifiant || vus.has(identifiant)) continue;
    vus.add(identifiant);
    const reference = new URL(urlBase);
    reference.searchParams.set('sourceId', identifiant);
    resultat.push({
      id: identifiant,
      url: reference.href,
      title: ligne[1] || identifiant,
      kind: kindDepuisMime(typeMime(ligne[2])),
    });
  }

  return resultat;
}
