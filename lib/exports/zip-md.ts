/**
 * Export ZIP des sources et notes — couche pure.
 *
 * Aucun accès au stockage, au réseau ou au DOM : les données sont fournies par
 * l'appelant sous forme de `SourceExportOptions`. La génération du ZIP est
 * deterministic pour une même sélection (ordre des carnets, puis des sources).
 */
import JSZip from 'jszip';

import { t } from '~/lib/i18n';

import type { Folder, SourceCache, SourceExportOptions } from '~/types/models';

export interface FichierExport {
  /** Chemin relatif POSIX dans l'archive, sans composante `..`. */
  chemin: string;
  contenu: string;
}

const CARACTERES_INTERDITS = new Set(['<', '>', ':', '"', '/', '\\', '|', '?', '*']);
const NOMS_RESERVES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const LONGUEUR_MAX = 80;

function retirerCaracteresInterdits(nom: string): string {
  return [...nom]
    .map((caractere) =>
      CARACTERES_INTERDITS.has(caractere) || caractere.charCodeAt(0) < 32 ? ' ' : caractere,
    )
    .join('');
}

/**
 * Assainit un nom de fichier ou de dossier. Les caractères interdits sur
 * Windows et POSIX sont remplacés par des espaces ; les noms réservés et les
 * chemins relatifs sont neutralisés.
 */
export function assainirNomFichier(nom: string, repli: string): string {
  const nettoye = retirerCaracteresInterdits(nom)
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, LONGUEUR_MAX)
    .trim();
  if (!nettoye || NOMS_RESERVES.test(nettoye)) return repli;
  return nettoye;
}

/** Remonte la chaîne des dossiers parents, avec garde-fou contre les cycles. */
function cheminDossier(
  folderId: string | null,
  dossiers: ReadonlyMap<string, Folder>,
): string[] {
  const parties: string[] = [];
  const visites = new Set<string>();
  let courant = folderId;

  while (courant && !visites.has(courant) && parties.length < 10) {
    visites.add(courant);
    const dossier = dossiers.get(courant);
    if (!dossier) break;
    parties.unshift(assainirNomFichier(dossier.name, t.exports.md.untitled));
    courant = dossier.parentId;
  }
  return parties;
}

function contenuSource(
  source: SourceCache,
  dossier: Folder | undefined,
  extrait: string | undefined,
): string {
  const lignes = [
    `# ${source.title.trim() || t.exports.md.untitled}`,
    '',
    `- **${t.exports.md.url}** : ${source.url}`,
    `- **${t.exports.md.kind}** : ${t.dashboard.search.kinds[source.kind]}`,
  ];
  if (dossier) {
    lignes.push(`- **${t.exports.md.folder}** : ${dossier.name}`);
  }
  lignes.push('', '---', '', extrait?.trim() || t.exports.md.noExcerpt, '');
  return lignes.join('\n');
}

function contenuNotes(titre: string, url: string, notes: string): string {
  return [
    `# ${t.exports.md.notesTitle} — ${titre}`,
    '',
    `- **${t.exports.md.url}** : ${url}`,
    '',
    '---',
    '',
    notes.trim() || t.exports.md.emptyNotes,
    '',
  ].join('\n');
}

/** Construit la liste ordonnée des fichiers à placer dans l'archive. */
export function construireFichiersZip(options: SourceExportOptions): FichierExport[] {
  const dossiers = new Map(options.folders.map((dossier) => [dossier.id, dossier]));
  const fichiers: FichierExport[] = [];
  const chemins = new Set<string>();
  const sourcesDejaExportees = new Set<string>();

  /** Évite les collisions de noms sans rendre l'ordre dépendant du système de fichiers. */
  function ajouter(chemin: string, contenu: string): void {
    const point = chemin.lastIndexOf('.');
    const base = point === -1 ? chemin : chemin.slice(0, point);
    const extension = point === -1 ? '' : chemin.slice(point);
    let candidat = chemin;
    let suffixe = 2;
    while (chemins.has(candidat.toLowerCase())) {
      candidat = `${base}-${suffixe}${extension}`;
      suffixe += 1;
    }
    chemins.add(candidat.toLowerCase());
    fichiers.push({ chemin: candidat, contenu });
  }

  for (const [index, carnet] of options.carnets.entries()) {
    const racine = `${String(index + 1).padStart(2, '0')}-${assainirNomFichier(
      carnet.title,
      t.exports.md.untitled,
    )}`;

    if (carnet.notes.trim()) {
      ajouter(`${racine}/notes.md`, contenuNotes(carnet.title, carnet.url, carnet.notes));
    }

    if (carnet.notebookId === null) continue;
    const sources = options.sources.filter(
      (source) => source.notebookId === carnet.notebookId && source.accountKey === options.accountKey,
    );

    for (const source of sources) {
      const cle = `${source.accountKey}|${source.notebookId}|${source.sourceId}`;
      if (sourcesDejaExportees.has(cle)) continue;
      sourcesDejaExportees.add(cle);

      const parties = cheminDossier(source.folderId, dossiers);
      const dossier = source.folderId ? dossiers.get(source.folderId) : undefined;
      const partiesAssainies = parties.map((partie) => assainirNomFichier(partie, t.exports.md.untitled));
      const nom = `${assainirNomFichier(source.title, t.exports.md.untitled)}.md`;
      const chemin = [racine, ...partiesAssainies, nom].join('/');
      ajouter(chemin, contenuSource(source, dossier, options.extraits[source.sourceId]));
    }
  }

  return fichiers;
}

/** Vérifie qu'un chemin restera relatif à la racine de l'archive. */
function cheminValide(chemin: string): boolean {
  return chemin.length > 0 && !chemin.startsWith('/') && !chemin.split('/').includes('..');
}

/** Compresse les fichiers en ZIP. Aucun fichier n'est écrit sur le disque. */
export async function genererZip(fichiers: readonly FichierExport[]): Promise<Uint8Array> {
  const archive = new JSZip();
  for (const fichier of fichiers) {
    if (!cheminValide(fichier.chemin)) {
      throw new Error(t.errors.exportInvalidPath);
    }
    archive.file(fichier.chemin, fichier.contenu);
  }
  return archive.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/** Nom de fichier stable, utilisé par le téléchargement du Dashboard. */
export function nomFichierExportZip(date: Date = new Date()): string {
  return `notebooklm-violet-sources-${date.toISOString().slice(0, 10)}.zip`;
}
