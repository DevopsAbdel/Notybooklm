/** Mappers Zod 4 : aucune donnée RPC brute ne remonte dans l'interface. */
import { z } from 'zod';

import { DOMAINES_NOTEBOOKLM } from '~/lib/constants';
import { COMPTE_LOCAL } from '~/lib/defaults';
import { t } from '~/lib/i18n';

import type { NotebookRole, RealNotebook, SourceRef } from '~/types/models';

/**
 * Enveloppe `batchexecute` : seul le PREMIER element est une réponse `wrb.fr`.
 * Les suivants sont des métadonnées (`di`, `af.httprm`, …) et ne doivent pas
 * être validés comme des réponses RPC.
 */
const enveloppeSchema = z
  .tuple([z.tuple([z.literal('wrb.fr'), z.string(), z.string()]).rest(z.unknown())])
  .rest(z.array(z.unknown()));

/**
 * Ligne renvoyée par `rBs0R` (11 champs minimum observés, 23 avec les champs
 * optionnels). Le titre est toujours le champ [1] : aucun identifiant n'est
 * jamais transformé en titre.
 */
const ligneCarnetSchema = z
  .tuple([
    z.string().regex(/^notebooks\/[^/]+$/, 'préfixe "notebooks/" attendu'), // [0] nom complet
    z.string(), // [1] titre réel (peut être vide)
    z.string(), // [2] emoji
    z.array(z.unknown()), // [3] create_time
    z.array(z.unknown()), // [4] last_viewed_time
    z.array(z.unknown()), // [5] access_info
    z.boolean(), // [6] is_owner
    z.union([z.array(z.unknown()), z.null()]), // [7] customizations
    z.union([z.array(z.unknown()), z.null()]), // [8] source_count
    z.union([z.array(z.unknown()), z.null()]), // [9]
    z.array(z.unknown()).min(1), // [10] effective_access.effective_role
  ])
  .rest(z.unknown());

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

/**
 * `effective_access.effective_role` observé sur `rBs0R` : 3 = propriétaire,
 * 2 = éditeur, 1 = lecteur. Le booléen `is_owner` reste la source de vérité
 * quand il est présent.
 */
function roleDepuisCode(valeur: unknown, estProprietaire: boolean): NotebookRole {
  if (estProprietaire) return 'owner';
  const analyse = z.number().int().safeParse(valeur);
  if (!analyse.success) return 'unknown';
  if (analyse.data === 3) return 'owner';
  if (analyse.data === 2) return 'editor';
  if (analyse.data === 1) return 'viewer';
  return 'unknown';
}

/** Construit une URL du carnet sur le domaine réellement utilisé par la session. */
function urlCarnet(id: string, domaine: string): string | null {
  const valide = domaineSchema.safeParse(domaine);
  if (!valide.success) return null;
  return `https://${valide.data}/notebook/${encodeURIComponent(id)}`;
}

/**
 * Mappe la réponse de `rBs0R` vers les carnets personnels et partagés.
 * `null` si l'enveloppe ou une ligne a une forme inattendue : le repli DOM prend le relais.
 * Le titre vient exclusivement du champ [1] ; jamais du nom `notebooks/<id>`.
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
    const id = ligne[0].slice('notebooks/'.length);
    const url = urlCarnet(id, domaine);
    if (!url || vus.has(id)) continue;
    vus.add(id);
    const titre = ligne[1].trim();
    carnets.push({
      id,
      title: titre === '' ? t.library.untitledNotebook : titre,
      url,
      role: roleDepuisCode(ligne[10][0], ligne[6]),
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

/** Réponse validée de `VfAZjd` : texte d'une source et ses références. */
export interface TexteSourceRpc {
  sourceId: string;
  texte: string;
  extraits: ReadonlyArray<{ reference: string; extrait: string }>;
  occurrences: ReadonlyArray<{ reference: string; nombre: number }>;
}

const uuidSourceSchema = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'identifiant de source UUID attendu');

const extraitSchema = z.tuple([z.string().min(1), z.string()]);
const occurrenceSchema = z.tuple([z.string().min(1), z.number().int().nonnegative()]);

/**
 * Charge de `VfAZjd` capturée le 2026-11-29 :
 * `[[texte], [[référence, extrait], …], null, null, null, [[référence, occurrences], …]]`
 * suivie de l'identifiant UUID de la source. Toute autre forme est rejetée.
 */
const blocTexteSourceSchema = z
  .tuple([
    z.array(z.string()).min(1),
    z.array(z.array(extraitSchema)),
    z.null(),
    z.null(),
    z.null(),
    z.array(z.array(occurrenceSchema)),
  ])
  .rest(z.unknown());

const chargeTexteSourceSchema = z.tuple([blocTexteSourceSchema, uuidSourceSchema]);

/**
 * Mappe le texte intégral d'une source renvoyé par `VfAZjd`.
 * `null` si l'enveloppe ou la charge diffère de la capture validée : le texte
 * n'est alors jamais remonté à l'interface.
 */
export function mapperTexteSourceRpc(valeur: unknown): TexteSourceRpc | null {
  const charge = chargeEnveloppe(valeur);
  const analyse = chargeTexteSourceSchema.safeParse(charge);
  if (!analyse.success) return null;

  const [bloc, sourceId] = analyse.data;
  const texte = bloc[0][0] ?? '';
  if (!texte.trim()) return null;

  return {
    sourceId,
    texte,
    extraits: bloc[1].flat().map(([reference, extrait]) => ({ reference, extrait })),
    occurrences: bloc[5].flat().map(([reference, nombre]) => ({ reference, nombre })),
  };
}
