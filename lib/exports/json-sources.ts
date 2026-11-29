/**
 * Export JSON consolidé des sources, notes et dossiers locaux.
 *
 * Format autonome et validé par Zod à la réimportation : il ne remplace pas la
 * sauvegarde `notybooklm-violet:data` et n'écrit jamais dans les clés
 * historiques. Les dossiers sont conservés avec leur `accountKey` et leur
 * `notebookId` d'origine.
 */
import { z } from 'zod';

import { ExtensionError } from '~/lib/errors';
import { t } from '~/lib/i18n';

import type { Folder, SourceExportOptions } from '~/types/models';

export const FORMAT_EXPORT_SOURCES = 'notebooklm-violet-sources';
export const VERSION_EXPORT_SOURCES = 1;

const compteSchema = z.string().min(1).max(128);
const identifiantSchema = z.string().min(1).max(256);

const carnetExportSchema = z
  .strictObject({
    id: identifiantSchema,
    title: z.string().min(1),
    url: z.url(),
    notes: z.string(),
    notebookId: z.string().nullable(),
  });

const dossierExportSchema = z.strictObject({
  id: identifiantSchema,
  name: z.string().min(1),
  parentId: z.string().nullable(),
  createdAt: z.number().finite(),
  accountKey: compteSchema,
  notebookId: z.string().nullable(),
});

const sourceExportSchema = z.strictObject({
  accountKey: compteSchema,
  notebookId: identifiantSchema,
  sourceId: identifiantSchema,
  url: z.url(),
  title: z.string().max(2_000),
  kind: z.enum(['url', 'pdf', 'video', 'file', 'unknown']),
  contentHash: z
    .string()
    .regex(/^[0-9a-f]{8}$/)
    .nullable(),
  texte: z.enum(['non-disponible', 'disponible']),
  folderId: z.string().nullable(),
  updatedAt: z.number().int().nonnegative(),
});

const extraitExportSchema = z.strictObject({
  sourceId: identifiantSchema,
  text: z.string().max(100_000),
});

/** Schéma strict du fichier d'export, utilisé avant toute réimportation. */
export const exportSourcesJsonSchema = z.strictObject({
  format: z.literal(FORMAT_EXPORT_SOURCES),
  version: z.literal(VERSION_EXPORT_SOURCES),
  exportedAt: z.iso.datetime(),
  accountKey: compteSchema,
  carnets: z.array(carnetExportSchema),
  folders: z.array(dossierExportSchema),
  sources: z.array(sourceExportSchema),
  extraits: z.array(extraitExportSchema),
});

export type ExportSourcesJson = z.infer<typeof exportSourcesJsonSchema>;

/** Construit un export validable, restreint aux carnets sélectionnés. */
export function construireExportJson(
  options: SourceExportOptions,
  date: Date = new Date(),
): ExportSourcesJson {
  const carnets = options.carnets.filter(
    (carnet) => carnet.notebookId === null || carnet.notebookId.length > 0,
  );
  const notebookIds = new Set(
    carnets.map((carnet) => carnet.notebookId).filter((id): id is string => id !== null),
  );
  const folders: Folder[] = options.folders.filter(
    (dossier) =>
      dossier.accountKey === options.accountKey &&
      dossier.notebookId !== null &&
      notebookIds.has(dossier.notebookId),
  );
  const sources = options.sources.filter(
    (source) =>
      source.accountKey === options.accountKey && notebookIds.has(source.notebookId),
  );
  const conservees = new Set(sources.map((source) => source.sourceId));
  const extraits = Object.entries(options.extraits)
    .filter(([sourceId]) => conservees.has(sourceId))
    .map(([sourceId, text]) => ({ sourceId, text }));

  const resultat: ExportSourcesJson = {
    format: FORMAT_EXPORT_SOURCES,
    version: VERSION_EXPORT_SOURCES,
    exportedAt: date.toISOString(),
    accountKey: options.accountKey,
    carnets: carnets.map((carnet) => ({
      id: carnet.id,
      title: carnet.title,
      url: carnet.url,
      notes: carnet.notes,
      notebookId: carnet.notebookId,
    })),
    folders,
    sources,
    extraits,
  };
  return exportSourcesJsonSchema.parse(resultat);
}

/** Sérialise l'export de façon lisible et reproductible. */
export function serialiserExportJson(
  options: SourceExportOptions,
  date: Date = new Date(),
): string {
  return JSON.stringify(construireExportJson(options, date), null, 2);
}

/** Valide un fichier d'export avant toute réimportation. Aucune écriture ici. */
export function analyserExportJson(texte: string): ExportSourcesJson {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    throw new ExtensionError('EXPORT_INVALID_JSON', t.errors.exportInvalidJson);
  }
  const analyse = exportSourcesJsonSchema.safeParse(brut);
  if (!analyse.success) {
    throw new ExtensionError('EXPORT_INVALID_JSON', t.errors.exportInvalidJson);
  }
  return analyse.data;
}

/** Nom de fichier stable, utilisé par le téléchargement du Dashboard. */
export function nomFichierExportJson(date: Date = new Date()): string {
  return `notebooklm-violet-sources-${date.toISOString().slice(0, 10)}.json`;
}
