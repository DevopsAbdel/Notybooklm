/** Création / suppression de carnets locaux et nettoyage de toutes les références. */
import { nanoid } from 'nanoid';
import { z } from 'zod';

import { COMPTE_LOCAL } from './defaults';
import { ExtensionError } from './errors';
import { t } from './i18n';
import { supprimerDossiersCarnet } from './source-folders';

import type { AppData, Notebook } from '~/types/models';

export function estCarnetModifiable(carnet: Notebook): boolean {
  return carnet.role !== 'viewer';
}

export function creerCarnetLocal(
  donnees: AppData,
  titre: string,
  url: string,
  accountKey: string = COMPTE_LOCAL,
): AppData {
  const nom = titre.trim();
  if (!nom) throw new ExtensionError('EMPTY_NAME', t.errors.emptyName);
  const urlValide = z.url().safeParse(url.trim() || 'https://notebook.google.com/');
  if (!urlValide.success) throw new ExtensionError('INVALID_URL', t.errors.invalidNotebookUrl);
  const maintenant = Date.now();
  const carnet: Notebook = {
    id: nanoid(),
    title: nom,
    url: urlValide.data,
    folderId: null,
    tagIds: [],
    notes: '',
    createdAt: maintenant,
    updatedAt: maintenant,
    notebookId: null,
    role: 'unknown',
    syncedAt: null,
    accountKey,
  };
  return { ...donnees, notebooks: [...donnees.notebooks, carnet] };
}

/** Retire le carnet, ses dossiers de sources et les tags devenus orphelins. */
export function supprimerCarnetLocal(donnees: AppData, carnet: Notebook): AppData {
  if (!estCarnetModifiable(carnet)) {
    throw new ExtensionError('READONLY', t.errors.readonlyNotebook);
  }
  const idReel = carnet.notebookId ?? carnet.id;
  const restants = donnees.notebooks.filter((candidat) => candidat.id !== carnet.id);
  const tagsDuCarnet = new Set(carnet.tagIds);
  const referencesRestantes = new Set<string>();
  for (const restant of restants) {
    for (const id of restant.tagIds) referencesRestantes.add(id);
  }
  for (const prompt of donnees.prompts) {
    for (const id of prompt.tagIds) referencesRestantes.add(id);
  }
  const orphelins = new Set(
    [...tagsDuCarnet].filter((id) => !referencesRestantes.has(id)),
  );
  const nettoye = supprimerDossiersCarnet(donnees, carnet.accountKey, idReel);
  return {
    ...nettoye,
    notebooks: restants,
    tags: nettoye.tags.filter((tag) => !orphelins.has(tag.id)),
    prompts: nettoye.prompts.map((prompt) => ({
      ...prompt,
      tagIds: prompt.tagIds.filter((id) => !orphelins.has(id)),
    })),
  };
}
