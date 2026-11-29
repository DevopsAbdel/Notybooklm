/**
 * Recherche globale — moteur Fuse.js.
 *
 * L'index est construit en mémoire dans le Service Worker à partir des deux
 * étages de persistance : `chrome.storage.local` (carnets, tags, dossiers,
 * notes) via `lib/storage.ts` et IndexedDB (sources, URLs, extraits) via
 * `lib/db.ts`. Aucun composant n'accède directement à ces sources.
 */
import Fuse, { type FuseResultMatch, type IFuseOptions } from 'fuse.js';

import { COMPTE_LOCAL } from './defaults';
import { lireSnippetsCompte, lireSourcesCompte } from './db';
import { enErreurBus } from './errors';
import { chargerDonnees } from './storage';

import { fail, ok } from '~/types/messages';
import type { BusResult } from '~/types/messages';
import type {
  AppData,
  CategorieRecherche,
  ChampCorrespondance,
  CorrespondanceRecherche,
  FiltresRecherche,
  ResultatRecherche,
  SnippetCache,
  SourceCache,
  SourceKind,
} from '~/types/models';

export const FILTRES_RECHERCHE_DEFAUT: FiltresRecherche = { categorie: 'tout', kinds: [] };

interface EntreeIndex {
  categorie: CategorieRecherche;
  id: string;
  titre: string;
  tags: string;
  url: string;
  texte: string;
  kind: SourceKind | null;
  cible: string;
}

export interface IndexRecherche {
  fuse: Fuse<EntreeIndex>;
}

/** Priorité des champs pour le score final (le plus bas est le meilleur). */
const POIDS_CHAMPS: Record<ChampCorrespondance, number> = {
  titre: 0,
  tags: 1,
  url: 2,
  texte: 3,
};

const CLE_CHAMP: Readonly<Record<string, ChampCorrespondance>> = {
  titre: 'titre',
  tags: 'tags',
  url: 'url',
  texte: 'texte',
};

const OPTIONS_FUSE: IFuseOptions<EntreeIndex> = {
  includeScore: true,
  includeMatches: true,
  ignoreLocation: true,
  ignoreDiacritics: true,
  isCaseSensitive: false,
  threshold: 0.4,
  keys: [
    { name: 'titre', weight: 0.5 },
    { name: 'tags', weight: 0.25 },
    { name: 'url', weight: 0.15 },
    { name: 'texte', weight: 0.1 },
  ],
};

/** Normalise accents et casse pour la requête saisie. */
export function normaliserRecherche(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

export interface ExtraitSurlignage {
  texte: string;
  indices: ReadonlyArray<readonly [number, number]>;
}

/**
 * Découpe un long texte autour de la première correspondance et décale les
 * indices pour que le surlignage reste exact dans l'extrait affiché.
 */
export function extraitAvecSurlignage(
  texte: string,
  indices: ReadonlyArray<readonly [number, number]>,
  taille = 180,
): ExtraitSurlignage {
  if (indices.length === 0) return { texte: texte.slice(0, taille), indices: [] };
  const premiere = indices.reduce((minimum, [debut]) => Math.min(minimum, debut), texte.length);
  const debut = Math.max(0, premiere - Math.floor(taille / 3));
  const fin = Math.min(texte.length, debut + taille);
  const ajustes = indices
    .map(
      ([a, b]) =>
        [Math.max(a, debut) - debut, Math.min(b, fin) - debut] as readonly [number, number],
    )
    .filter(([a, b]) => b > a && a < fin - debut);
  return { texte: texte.slice(debut, fin), indices: ajustes };
}

/** Construit l'index en mémoire, sans aucune lecture réseau. */
export function construireIndex(
  donnees: AppData,
  sources: readonly SourceCache[],
  snippets: readonly SnippetCache[],
  accountKey: string = COMPTE_LOCAL,
): IndexRecherche {
  const nomsTags = new Map(donnees.tags.map((tag) => [tag.id, tag.name]));
  const extraits = new Map<string, string[]>();
  for (const extrait of snippets) {
    if (extrait.accountKey !== accountKey) continue;
    const cle = `${extrait.notebookId}|${extrait.sourceId}`;
    const liste = extraits.get(cle) ?? [];
    liste.push(extrait.text);
    extraits.set(cle, liste);
  }

  const entrees: EntreeIndex[] = [];
  const tagsUtilises = new Set<string>();
  const dossiersUtilises = new Set<string>();

  for (const carnet of donnees.notebooks) {
    if (carnet.accountKey !== accountKey) continue;
    for (const id of carnet.tagIds) tagsUtilises.add(id);
    if (carnet.folderId) dossiersUtilises.add(carnet.folderId);
    entrees.push({
      categorie: 'carnet',
      id: carnet.id,
      titre: carnet.title,
      tags: carnet.tagIds.flatMap((id) => nomsTags.get(id) ?? []).join(' '),
      url: carnet.url,
      texte: carnet.notes,
      kind: null,
      cible: `carte-carnet-${carnet.id}`,
    });
  }

  for (const source of sources) {
    if (source.accountKey !== accountKey) continue;
    entrees.push({
      categorie: 'source',
      id: source.sourceId,
      titre: source.title,
      tags: '',
      url: source.url,
      texte: (extraits.get(`${source.notebookId}|${source.sourceId}`) ?? []).join(' '),
      kind: source.kind,
      cible: `carte-source-${source.sourceId}`,
    });
  }

  for (const tag of donnees.tags) {
    if (!tagsUtilises.has(tag.id)) continue;
    entrees.push({
      categorie: 'tag',
      id: tag.id,
      titre: tag.name,
      tags: '',
      url: '',
      texte: '',
      kind: null,
      cible: `carte-tag-${tag.id}`,
    });
  }

  for (const dossier of donnees.folders) {
    if (!dossiersUtilises.has(dossier.id)) continue;
    entrees.push({
      categorie: 'dossier',
      id: dossier.id,
      titre: dossier.name,
      tags: '',
      url: '',
      texte: '',
      kind: null,
      cible: `carte-dossier-${dossier.id}`,
    });
  }

  return { fuse: new Fuse(entrees, OPTIONS_FUSE) };
}

function correspondancesDepuis(match: FuseResultMatch, terme: string): CorrespondanceRecherche | null {
  const champ = CLE_CHAMP[match.key ?? ''];
  if (!champ) return null;
  const indices = match.indices
    .filter(([debut, fin]) => fin >= debut)
    .map(([debut, fin]) => [debut, fin + 1] as const);
  if (indices.length === 0) return null;
  const valeur = match.value ?? '';
  return {
    champ,
    indices,
    exact: normaliserRecherche(valeur).includes(terme),
  };
}

/** Recherche dans l'index avec filtres par catégorie et sous-type de source. */
export function rechercher(
  index: IndexRecherche,
  requete: string,
  filtres: FiltresRecherche = FILTRES_RECHERCHE_DEFAUT,
): ResultatRecherche[] {
  const terme = normaliserRecherche(requete);
  if (!terme) return [];

  const resultats: ResultatRecherche[] = [];
  for (const bride of index.fuse.search(terme)) {
    const entree = bride.item;
    if (filtres.categorie !== 'tout' && entree.categorie !== filtres.categorie) continue;
    if (
      entree.categorie === 'source' &&
      filtres.kinds.length > 0 &&
      (!entree.kind || !filtres.kinds.includes(entree.kind))
    ) {
      continue;
    }

    const correspondances = (bride.matches ?? [])
      .map((match) => correspondancesDepuis(match, terme))
      .filter((correspondance): correspondance is CorrespondanceRecherche => correspondance !== null);
    const poids = correspondances.reduce(
      (minimum, correspondance) =>
        correspondance.exact ? Math.min(minimum, POIDS_CHAMPS[correspondance.champ]) : minimum,
      POIDS_CHAMPS.texte + 1,
    );

    const correspondanceTexte = correspondances.find(
      (correspondance) => correspondance.champ === 'texte' && entree.texte.length > 0,
    );
    const extrait = correspondanceTexte
      ? extraitAvecSurlignage(entree.texte, correspondanceTexte.indices)
      : null;
    const correspondancesAffichees = extrait
      ? correspondances.map((correspondance) =>
          correspondance.champ === 'texte'
            ? { champ: correspondance.champ, indices: extrait.indices, exact: correspondance.exact }
            : correspondance,
        )
      : correspondances;

    resultats.push({
      categorie: entree.categorie,
      id: entree.id,
      titre: entree.titre,
      contexte: extrait?.texte ?? '',
      url: entree.url || null,
      kind: entree.kind,
      score: poids * 1000 + (bride.score ?? 1),
      correspondances: correspondancesAffichees,
      cible: entree.cible,
    });
  }

  return resultats.sort((a, b) => a.score - b.score || a.titre.localeCompare(b.titre, 'fr'));
}

/** Charge les deux étages puis effectue la recherche dans le Service Worker. */
export async function rechercherGlobalement(
  requete: string,
  filtres: FiltresRecherche = FILTRES_RECHERCHE_DEFAUT,
  accountKey: string = COMPTE_LOCAL,
): Promise<BusResult<ResultatRecherche[]>> {
  if (!normaliserRecherche(requete)) return ok([]);
  try {
    const [donnees, sources, snippets] = await Promise.all([
      chargerDonnees(),
      lireSourcesCompte(accountKey),
      lireSnippetsCompte(accountKey),
    ]);
    return ok(rechercher(construireIndex(donnees, sources, snippets, accountKey), requete, filtres));
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}
