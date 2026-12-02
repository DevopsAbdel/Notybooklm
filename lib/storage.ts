import { z } from 'zod';

import {
  COMPTE_LOCAL,
  COULEURS_TAG,
  DONNEES_KEY,
  FILE_KEY,
  PARAMETRES_DEFAUT,
  QUEUE_SCHEMA_VERSION,
  SCHEMA_VERSION,
  creerDonneesInitiales,
} from './defaults';

import type {
  AppData,
  Folder,
  ImportError,
  ImportItem,
  ImportQueue,
  ImportStatus,
  Notebook,
  Prompt,
  Settings,
  Tag,
} from '~/types/models';

const couleurTagSchema = z.enum(COULEURS_TAG);
const roleSchema = z.enum(['owner', 'editor', 'viewer', 'unknown']);

const dossierSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    parentId: z.string().nullable(),
    createdAt: z.number().finite(),
    accountKey: z.string().min(1).default(COMPTE_LOCAL),
    notebookId: z.string().nullable().default(null),
  })
  .strict();

const tagSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    color: couleurTagSchema,
    createdAt: z.number().finite(),
  })
  .strict();

const carnetSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    url: z.url(),
    folderId: z.string().nullable(),
    tagIds: z.array(z.string()),
    notes: z.string(),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
    notebookId: z.string().nullable(),
    role: roleSchema,
    syncedAt: z.number().finite().nullable(),
    accountKey: z.string().min(1),
  })
  .strict();

const promptSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    content: z.string().min(1),
    tagIds: z.array(z.string()),
    favorite: z.boolean(),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
  })
  .strict();

const reglagesSchema = z
  .object({
    importDelayMs: z.number().int().min(0).max(60_000),
    jitterMs: z.number().int().min(0).max(10_000),
    maxAttempts: z.number().int().min(1).max(10),
    timeoutMs: z.number().int().min(1_000).max(120_000),
    scrollDelayMs: z.number().int().min(0).max(10_000),
    maxScrollSteps: z.number().int().min(1).max(200),
    includeAllWindows: z.boolean(),
  })
  .strict();

const appDataSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    folders: z.array(dossierSchema),
    tags: z.array(tagSchema),
    notebooks: z.array(carnetSchema),
    prompts: z.array(promptSchema),
    settings: reglagesSchema,
    seeded: z.boolean(),
  })
  .strict();

const statutImportSchema = z.enum(['pending', 'running', 'success', 'failed', 'cancelled']);
const codeErreurSchema = z.enum([
  'SELECTOR_NOT_FOUND',
  'SESSION_EXPIRED',
  'PAGE_NOT_READY',
  'TIMEOUT',
  'NO_NOTEBOOK_TAB',
  'CONTENT_SCRIPT_UNAVAILABLE',
  'NETWORK_OR_DOM_ERROR',
  'UNKNOWN',
]);

const erreurImportSchema = z
  .object({ code: codeErreurSchema, message: z.string() })
  .strict();

const elementFileSchema = z
  .object({
    id: z.string().min(1),
    url: z.url(),
    title: z.string(),
    status: statutImportSchema,
    attempts: z.number().int().min(0),
    error: erreurImportSchema.nullable(),
    createdAt: z.number().finite(),
    nextAttemptAt: z.number().finite(),
    completedAt: z.number().finite().nullable(),
  })
  .strict();

const fileSchema = z
  .object({
    schemaVersion: z.literal(QUEUE_SCHEMA_VERSION),
    status: z.enum(['idle', 'running', 'paused']),
    items: z.array(elementFileSchema),
    activeTabId: z.number().int().nullable(),
    currentId: z.string().nullable(),
    updatedAt: z.number().finite(),
  })
  .strict();

/** Schéma souple pour migrer les anciennes sauvegardes. */
const ancienSchema = z
  .object({
    schemaVersion: z.number().int().optional(),
    folders: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          parentId: z.string().nullable().optional(),
          createdAt: z.number().optional(),
          accountKey: z.string().optional(),
          notebookId: z.string().nullable().optional(),
        }),
      )
      .optional(),
    tags: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          color: z.string().optional(),
          createdAt: z.number().optional(),
        }),
      )
      .optional(),
    notebooks: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          url: z.string(),
          folderId: z.string().nullable().optional(),
          tagIds: z.array(z.string()).optional(),
          notes: z.string().optional(),
          createdAt: z.number().optional(),
          updatedAt: z.number().optional(),
          notebookId: z.string().nullable().optional(),
          role: z.string().optional(),
          syncedAt: z.number().nullable().optional(),
          accountKey: z.string().optional(),
        }),
      )
      .optional(),
    prompts: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          content: z.string(),
          tagIds: z.array(z.string()).optional(),
          favorite: z.boolean().optional(),
          createdAt: z.number().optional(),
          updatedAt: z.number().optional(),
        }),
      )
      .optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
    seeded: z.boolean().optional(),
  })
  .passthrough();

export class StorageError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface MigrationResult {
  data: AppData;
  migrated: boolean;
  avertissements: string[];
}

function couleurValide(couleur: string | undefined): Tag['color'] {
  return COULEURS_TAG.find((candidate) => candidate === couleur) ?? '#8B5CF6';
}

function roleValide(role: string | undefined): Notebook['role'] {
  const parse = roleSchema.safeParse(role);
  return parse.success ? parse.data : 'unknown';
}

export function normaliserShortcode(valeur: string): string {
  const brut = valeur.trim().toLocaleLowerCase().replace(/\s+/g, '-');
  if (!brut) return '';
  const sansSlash = brut.startsWith('/') ? brut.slice(1) : brut;
  const propre = sansSlash.replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return propre ? '/' + propre : '';
}

function reglagesMiges(bruts: Record<string, unknown> | undefined): Settings {
  const partiel = reglagesSchema.partial().safeParse(bruts ?? {});
  return partiel.success ? { ...PARAMETRES_DEFAUT, ...partiel.data } : { ...PARAMETRES_DEFAUT };
}

/** Valide et migre un objet de données vers le schéma courant. */
export function migrerDonnees(brut: unknown): MigrationResult {
  const courant = appDataSchema.safeParse(brut);
  if (courant.success) {
    return { data: courant.data, migrated: false, avertissements: [] };
  }

  const ancien = ancienSchema.safeParse(brut);
  if (!ancien.success) {
    throw new StorageError(
      'SCHEMA_INVALID',
      `Données invalides : ${ancien.error.issues[0]?.message ?? 'structure inattendue'}`,
    );
  }

  const source = ancien.data;
  const maintenant = Date.now();
  const dossiers: Folder[] = (source.folders ?? []).map((dossier) => ({
    id: dossier.id,
    name: dossier.name,
    parentId: dossier.parentId ?? null,
    createdAt: dossier.createdAt ?? maintenant,
    accountKey: dossier.accountKey ?? COMPTE_LOCAL,
    notebookId: dossier.notebookId ?? null,
  }));
  const tags: Tag[] = (source.tags ?? []).map((tag) => ({
    id: tag.id,
    name: tag.name,
    color: couleurValide(tag.color),
    createdAt: tag.createdAt ?? maintenant,
  }));
  const carnets: Notebook[] = (source.notebooks ?? []).map((carnet) => ({
    id: carnet.id,
    title: carnet.title,
    url: carnet.url,
    folderId: carnet.folderId ?? null,
    tagIds: carnet.tagIds ?? [],
    notes: carnet.notes ?? '',
    createdAt: carnet.createdAt ?? maintenant,
    updatedAt: carnet.updatedAt ?? maintenant,
    notebookId: carnet.notebookId ?? null,
    role: roleValide(carnet.role),
    syncedAt: carnet.syncedAt ?? null,
    accountKey: carnet.accountKey ?? COMPTE_LOCAL,
  }));
  const prompts: Prompt[] = (source.prompts ?? []).map((prompt) => ({
    id: prompt.id,
    title: prompt.title,
    shortcode: normaliserShortcode(prompt.shortcode ?? ''),
    content: prompt.content,
    tagIds: prompt.tagIds ?? [],
    favorite: prompt.favorite ?? false,
    createdAt: prompt.createdAt ?? maintenant,
    updatedAt: prompt.updatedAt ?? maintenant,
  }));

  const fusion: AppData = {
    schemaVersion: SCHEMA_VERSION,
    folders: dossiers,
    tags,
    notebooks: carnets,
    prompts,
    settings: reglagesMiges(source.settings),
    seeded: source.seeded ?? true,
  };

  const valide = appDataSchema.parse(fusion);
  return {
    data: valide,
    migrated: true,
    avertissements: [
      `Schéma ${source.schemaVersion ?? 0} migré vers la version ${SCHEMA_VERSION}.`,
    ],
  };
}

/** Charge les données utilisateur ; crée l'état initial au premier lancement. */
export async function chargerDonnees(): Promise<AppData> {
  const resultat = await chrome.storage.local.get(DONNEES_KEY);
  const brut: unknown = resultat[DONNEES_KEY];
  if (brut === undefined) {
    const initiales = creerDonneesInitiales();
    await sauvegarderDonnees(initiales);
    return initiales;
  }

  try {
    const migration = migrerDonnees(brut);
    if (migration.migrated) await sauvegarderDonnees(migration.data);
    return migration.data;
  } catch (erreur) {
    // Ne jamais écraser des données existantes invalides : on lève l'erreur.
    throw new StorageError(
      'LOAD_FAILED',
      erreur instanceof Error ? erreur.message : 'Lecture des données impossible.',
    );
  }
}

/** Écriture atomique de l'état complet (une seule clé, une seule opération). */
export async function sauvegarderDonnees(donnees: AppData): Promise<void> {
  const valide = appDataSchema.parse(donnees);
  await chrome.storage.local.set({ [DONNEES_KEY]: valide });
}

/**
 * Lecture-modification-écriture sérialisée pour tous les contextes (background,
 * Side Panel, Dashboard). Empêche qu'une synchronisation RPC écrase une
 * modification locale simultanée.
 */
let chaineEcrituresDonnees: Promise<unknown> = Promise.resolve();

export function modifierDonneesAtomiquement(
  mutation: (brouillon: AppData) => void,
): Promise<AppData> {
  const tache = chaineEcrituresDonnees.then(async () => {
    const actuelles = await chargerDonnees();
    const brouillon = JSON.parse(JSON.stringify(actuelles)) as AppData;
    mutation(brouillon);
    const valide = migrerDonnees(brouillon).data;
    await sauvegarderDonnees(valide);
    return valide;
  });
  chaineEcrituresDonnees = tache.then(
    () => undefined,
    () => undefined,
  );
  return tache;
}

/** Remplace le contenu d'un brouillon par un état déjà validé (copie profonde). */
export function copierDonnees(source: AppData, cible: AppData): void {
  const copie = JSON.parse(JSON.stringify(source)) as Record<string, unknown>;
  const destination = cible as unknown as Record<string, unknown>;
  for (const cle of Object.keys(destination)) delete destination[cle];
  Object.assign(destination, copie);
}

/** Restaure un snapshot complet (Undo) sans contourner la file d'écritures. */
export function restaurerDonnees(snapshot: AppData): Promise<AppData> {
  return modifierDonneesAtomiquement((brouillon) => copierDonnees(snapshot, brouillon));
}

export function creerFileVide(): ImportQueue {
  return {
    schemaVersion: QUEUE_SCHEMA_VERSION,
    status: 'idle',
    items: [],
    activeTabId: null,
    currentId: null,
    updatedAt: Date.now(),
  };
}

export async function chargerFile(): Promise<ImportQueue> {
  const resultat = await chrome.storage.local.get(FILE_KEY);
  const brut: unknown = resultat[FILE_KEY];
  if (brut === undefined) {
    const vide = creerFileVide();
    await sauvegarderFile(vide);
    return vide;
  }
  const parse = fileSchema.safeParse(brut);
  if (!parse.success) {
    // Une file corrompue est réinitialisée : elle ne contient aucune donnée utilisateur durable.
    const vide = creerFileVide();
    await sauvegarderFile(vide);
    return vide;
  }
  return parse.data;
}

export async function sauvegarderFile(file: ImportQueue): Promise<void> {
  await chrome.storage.local.set({
    [FILE_KEY]: fileSchema.parse({ ...file, updatedAt: Date.now() }),
  });
}

export type CleStockage = typeof DONNEES_KEY | typeof FILE_KEY;

export function surveillerStockage(
  callback: (cles: CleStockage[]) => void,
): () => void {
  const ecouteur = (
    changements: Record<string, chrome.storage.StorageChange>,
    zone: string,
  ) => {
    if (zone !== 'local') return;
    const clefs = [DONNEES_KEY, FILE_KEY].filter(
      (cle): cle is CleStockage => cle in changements,
    );
    if (clefs.length > 0) callback(clefs);
  };
  chrome.storage.onChanged.addListener(ecouteur);
  return () => chrome.storage.onChanged.removeListener(ecouteur);
}

export function codeErreurImport(code: string): ImportError['code'] {
  const parse = codeErreurSchema.safeParse(code);
  return parse.success ? parse.data : 'UNKNOWN';
}

export function statutImportValide(statut: string): statut is ImportStatus {
  return statutImportSchema.safeParse(statut).success;
}

export function erreurImportValide(erreur: unknown): erreur is ImportError {
  return erreurImportSchema.safeParse(erreur).success;
}

export function elementFileValide(element: unknown): element is ImportItem {
  return elementFileSchema.safeParse(element).success;
}
