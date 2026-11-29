import { nanoid } from 'nanoid';

import { SCHEMA_VERSION } from './defaults';
import { StorageError, migrerDonnees } from './storage';
import type { MigrationResult } from './storage';

import type { AppData } from '~/types/models';

export interface BackupFile extends AppData {
  exportedAt: string;
}

function estObjet(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Sérialise une sauvegarde lisible, avec date d'export pour info. */
export function serialiserBackup(donnees: AppData): string {
  const fichier: BackupFile = {
    ...donnees,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(fichier, null, 2);
}

export function nomFichierBackup(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `notebooklm-violet-backup-${date}.json`;
}

/** Valide et migre un fichier JSON avant toute écriture. */
export function analyserBackup(texte: string): MigrationResult {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    throw new StorageError('BACKUP_INVALID_JSON', 'Le fichier n’est pas un JSON valide.');
  }

  if (!estObjet(brut)) {
    throw new StorageError('BACKUP_INVALID_SHAPE', 'Le fichier doit contenir un objet JSON.');
  }

  const sansDate: Record<string, unknown> = { ...brut };
  delete sansDate['exportedAt'];
  return migrerDonnees(sansDate);
}

function ref(ancien: string, correspondances: Map<string, string>): string {
  return correspondances.get(ancien) ?? ancien;
}

/**
 * Fusionne une sauvegarde dans l'état courant.
 * Les IDs en conflit reçoivent un nouvel ID et les références sont réécrites.
 * Les paramètres courants sont conservés décision documentée dans le README.
 */
export function fusionnerDonnees(actuelles: AppData, importees: AppData): AppData {
  const idsExistants = new Set<string>(
    [
      ...actuelles.folders,
      ...actuelles.tags,
      ...actuelles.notebooks,
      ...actuelles.prompts,
    ].map((element) => element.id),
  );
  const correspondances = new Map<string, string>();

  /** Première passe : réserver les identifiants avant de réécrire les références. */
  function reserver(ancien: string): string {
    if (!idsExistants.has(ancien)) {
      idsExistants.add(ancien);
      return ancien;
    }
    const nouvelId = nanoid();
    correspondances.set(ancien, nouvelId);
    idsExistants.add(nouvelId);
    return nouvelId;
  }

  const dossiers = importees.folders.map((dossier) => ({ ...dossier, id: reserver(dossier.id) }));
  const tags = importees.tags.map((tag) => ({ ...tag, id: reserver(tag.id) }));
  const carnets = importees.notebooks.map((carnet) => ({ ...carnet, id: reserver(carnet.id) }));
  const prompts = importees.prompts.map((prompt) => ({ ...prompt, id: reserver(prompt.id) }));

  return {
    schemaVersion: SCHEMA_VERSION,
    folders: [
      ...actuelles.folders,
      ...dossiers.map((dossier) => ({
        ...dossier,
        parentId: dossier.parentId === null ? null : ref(dossier.parentId, correspondances),
        notebookId: dossier.notebookId === null ? null : ref(dossier.notebookId, correspondances),
      })),
    ],
    tags: [...actuelles.tags, ...tags],
    notebooks: [
      ...actuelles.notebooks,
      ...carnets.map((carnet) => ({
        ...carnet,
        folderId: carnet.folderId === null ? null : ref(carnet.folderId, correspondances),
        tagIds: carnet.tagIds.map((id) => ref(id, correspondances)),
      })),
    ],
    prompts: [
      ...actuelles.prompts,
      ...prompts.map((prompt) => ({
        ...prompt,
        tagIds: prompt.tagIds.map((id) => ref(id, correspondances)),
      })),
    ],
    settings: actuelles.settings,
    seeded: true,
  };
}
