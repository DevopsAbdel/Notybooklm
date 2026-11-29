/** Dossiers de sources locaux : 50 maximum par carnet, cloisonnés par compte. */
import { nanoid } from 'nanoid';

import { ExtensionError } from './errors';
import { t } from './i18n';

import type { AppData, Folder } from '~/types/models';

export const LIMITE_DOSSIERS_PAR_CARNET = 50;

export function dossiersDuCarnet(
  donnees: AppData,
  accountKey: string,
  notebookId: string,
): Folder[] {
  return donnees.folders.filter(
    (dossier) => dossier.accountKey === accountKey && dossier.notebookId === notebookId,
  );
}

export function peutCreerDossier(
  donnees: AppData,
  accountKey: string,
  notebookId: string,
): boolean {
  return dossiersDuCarnet(donnees, accountKey, notebookId).length < LIMITE_DOSSIERS_PAR_CARNET;
}

export function creerDossier(
  donnees: AppData,
  accountKey: string,
  notebookId: string,
  nom: string,
): AppData {
  const titre = nom.trim();
  if (!titre) throw new ExtensionError('EMPTY_NAME', t.errors.emptyName);
  if (!peutCreerDossier(donnees, accountKey, notebookId)) {
    throw new ExtensionError('FOLDER_LIMIT', t.errors.folderLimit);
  }
  const dossier: Folder = {
    id: nanoid(),
    name: titre,
    parentId: null,
    createdAt: Date.now(),
    accountKey,
    notebookId,
  };
  return { ...donnees, folders: [...donnees.folders, dossier] };
}

export function renommerDossier(donnees: AppData, id: string, nom: string): AppData {
  const titre = nom.trim();
  if (!titre) throw new ExtensionError('EMPTY_NAME', t.errors.emptyName);
  return {
    ...donnees,
    folders: donnees.folders.map((dossier) =>
      dossier.id === id ? { ...dossier, name: titre } : dossier,
    ),
  };
}

/** Réorganise un dossier avec les boutons clavier Monter / Descendre. */
export function deplacerDossier(
  donnees: AppData,
  id: string,
  direction: 'up' | 'down',
): AppData {
  const index = donnees.folders.findIndex((dossier) => dossier.id === id);
  if (index < 0) return donnees;
  const dossier = donnees.folders[index];
  if (!dossier?.notebookId) return donnees;
  const indices = donnees.folders
    .map((candidat, position) =>
      candidat.accountKey === dossier.accountKey &&
      candidat.notebookId === dossier.notebookId
        ? position
        : -1,
    )
    .filter((position) => position >= 0);
  const rang = indices.indexOf(index);
  const voisin = indices[rang + (direction === 'up' ? -1 : 1)];
  if (voisin === undefined) return donnees;
  const folders = [...donnees.folders];
  const premier = folders[index];
  const second = folders[voisin];
  if (!premier || !second) return donnees;
  folders[index] = second;
  folders[voisin] = premier;
  return { ...donnees, folders };
}

/** Réorganise par glisser-déposer, uniquement entre dossiers du même carnet. */
export function reordonnerDossier(donnees: AppData, id: string, cibleId: string): AppData {
  const index = donnees.folders.findIndex((dossier) => dossier.id === id);
  const cible = donnees.folders.find((dossier) => dossier.id === cibleId);
  const dossier = donnees.folders[index];
  if (!dossier || !cible || index < 0 || id === cibleId) return donnees;
  if (dossier.accountKey !== cible.accountKey || dossier.notebookId !== cible.notebookId) {
    return donnees;
  }
  const folders = [...donnees.folders];
  const [retire] = folders.splice(index, 1);
  if (!retire) return donnees;
  const destination = folders.findIndex((candidat) => candidat.id === cibleId);
  folders.splice(destination < 0 ? index : destination, 0, retire);
  return { ...donnees, folders };
}

export function supprimerDossier(donnees: AppData, id: string): AppData {
  return {
    ...donnees,
    folders: donnees.folders
      .filter((dossier) => dossier.id !== id)
      .map((dossier) =>
        dossier.parentId === id ? { ...dossier, parentId: null } : dossier,
      ),
  };
}

export function supprimerDossiersCarnet(
  donnees: AppData,
  accountKey: string,
  notebookId: string,
): AppData {
  return {
    ...donnees,
    folders: donnees.folders.filter(
      (dossier) =>
        !(dossier.accountKey === accountKey && dossier.notebookId === notebookId),
    ),
  };
}
