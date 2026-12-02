import { diff_match_patch, DIFF_EQUAL, DIFF_INSERT } from 'diff-match-patch';

import { cleUrl } from './discovered';
import { t } from './i18n';

import type { DiffResultat, SourceCache } from '~/types/models';

export interface GroupeDoublons {
  /** Clé stable du groupe (URL normalisée ou empreinte sémantique). */
  cle: string;
  raison: 'url' | 'contenu';
  sources: SourceCache[];
}

const SEUIL_JACCARD = 0.82;
const TAILLE_MAX_FUSION = 200_000;

function normaliserTexte(valeur: string): string {
  return valeur
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9s]/g, ' ')
    .replace(/s+/g, ' ')
    .trim();
}

function shingles(texte: string, taille = 3): Set<string> {
  const tokens = normaliserTexte(texte).split(' ').filter(Boolean);
  const resultat = new Set<string>();
  if (tokens.length === 0) { if (texte.trim()) resultat.add(texte.trim()); return resultat; }
  if (tokens.length <= taille) {
    resultat.add(tokens.join(' '));
    return resultat;
  }
  for (let i = 0; i <= tokens.length - taille; i += 1) {
    resultat.add(tokens.slice(i, i + taille).join(' '));
  }
  return resultat;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const [petit, grand] = a.size < b.size ? [a, b] : [b, a];
  for (const valeur of petit) {
    if (grand.has(valeur)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function texteComparable(source: SourceCache, extraits: Readonly<Record<string, string>>): string {
  const extrait = extraits[source.sourceId] ?? '';
  const texte = (source.texte !== 'non-disponible') ? source.texte : '';
  return [source.title, source.url, texte, extrait].filter(Boolean).join(' ');
}

export function detecterDoublons(
  sources: readonly SourceCache[],
  extraits: Readonly<Record<string, string>> = {},
): GroupeDoublons[] {
  const parUrl = new Map<string, SourceCache[]>();
  for (const source of sources) {
    const cle = source.url ? cleUrl(source.url) : `sans-url:${source.sourceId}`;
    const liste = parUrl.get(cle) ?? [];
    liste.push(source);
    parUrl.set(cle, liste);
  }

  const groupes: GroupeDoublons[] = [];
  const dejaGroupe = new Set<string>();
  for (const [cle, liste] of parUrl) {
    if (liste.length > 1) {
      groupes.push({ cle, raison: 'url', sources: liste });
      for (const source of liste) dejaGroupe.add(source.sourceId);
    }
  }

  const restants = sources.filter((source) => !dejaGroupe.has(source.sourceId));
  const empreintes = restants.map((source) => ({
    source,
    shingles: shingles(texteComparable(source, extraits)),
  }));

  for (let i = 0; i < empreintes.length; i += 1) {
    const a = empreintes[i];
    if (!a || dejaGroupe.has(a.source.sourceId)) continue;
    const groupe: SourceCache[] = [a.source];
    for (let j = i + 1; j < empreintes.length; j += 1) {
      const b = empreintes[j];
      if (!b || dejaGroupe.has(b.source.sourceId)) continue;
      if (a.source.notebookId !== b.source.notebookId) continue;
      const score = jaccard(a.shingles, b.shingles);
      if (score >= SEUIL_JACCARD) {
        groupe.push(b.source);
        dejaGroupe.add(b.source.sourceId);
      }
    }
    if (groupe.length > 1) {
      dejaGroupe.add(a.source.sourceId);
      groupes.push({ cle: `contenu:${a.source.sourceId}`, raison: 'contenu', sources: groupe });
    }
  }

  return groupes;
}

export function diffSources(
  reference: SourceCache,
  comparaison: SourceCache,
  extraits: Readonly<Record<string, string>> = {},
): DiffResultat {
  const texteA = texteComparable(reference, extraits);
  const texteB = texteComparable(comparaison, extraits);
  const dmp = new diff_match_patch();
  const diffs = dmp.diff_main(texteA, texteB);
  dmp.diff_cleanupSemantic(diffs);
  return {
    referenceId: reference.sourceId,
    comparaisonId: comparaison.sourceId,
    segments: diffs.map(([type, texte]) => ({
      type: type === DIFF_EQUAL ? 'egal' : type === DIFF_INSERT ? 'ajoute' : 'retire',
      texte,
    })),
  };
}

export interface FusionResultat {
  source: SourceCache;
  avertissement: string | null;
}

export function fusionnerSources(
  sources: readonly SourceCache[],
  extraits: Readonly<Record<string, string>> = {},
): FusionResultat {
  if (sources.length === 0) {
    throw new Error(t.errors.exportEmpty);
  }
  const [premiere, ...reste] = [...sources].sort((a, b) => a.updatedAt - b.updatedAt);
  if (!premiere) throw new Error(t.errors.exportEmpty);

  const textes = sources
    .map((source) => {
      const extrait = extraits[source.sourceId] ?? '';
      const texte = (source.texte !== 'non-disponible') ? source.texte : '';
      return texte || extrait;
    })
    .filter(Boolean);
  const fusionTexte = [...new Set(textes)].join('\n\n---\n\n');
  const depasse = fusionTexte.length > TAILLE_MAX_FUSION;
  const texteFinal = depasse ? fusionTexte.slice(0, TAILLE_MAX_FUSION) : fusionTexte;

  const url = premiere.url || reste.find((s) => s.url)?.url || '';
  const titre = premiere.title || reste.find((s) => s.title)?.title || t.exports.md.untitled;
  const source: SourceCache = {
    ...premiere,
    url,
    title: titre,
    contentHash: premiere.contentHash ?? reste.find((s) => s.contentHash)?.contentHash ?? null,
    texte: (texteFinal || premiere.texte) as SourceCache['texte'],
    updatedAt: Date.now(),
  };

  return {
    source,
    avertissement: depasse
      ? t.sourcesTools.mergeTruncated.replace('{limit}', String(TAILLE_MAX_FUSION))
      : null,
  };
}

export function detecterSourcesObsoletes(
  sources: readonly SourceCache[],
  maintenant = Date.now(),
  maxAgeMs = 30 * 24 * 60 * 60 * 1000,
): SourceCache[] {
  return sources.filter((source) => maintenant - source.updatedAt > maxAgeMs);
}
