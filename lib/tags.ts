import { ExtensionError } from './errors';
import { t } from './i18n';

import type { AppData } from '~/types/models';

function sansDoublons(ids: readonly string[], cible: string): string[] {
  return [...new Set(ids.map((id) => (id === cible ? cible : id)))];
}

/** Un tag attaché à un carnet partagé en lecture seule ne peut pas être modifié. */
export function estTagLectureSeule(donnees: AppData, tagId: string): boolean {
  return donnees.notebooks.some(
    (carnet) => carnet.role === 'viewer' && carnet.tagIds.includes(tagId),
  );
}

export function peutModifierTag(donnees: AppData, tagId: string): boolean {
  return donnees.tags.some((tag) => tag.id === tagId) && !estTagLectureSeule(donnees, tagId);
}

/** Fusionne un ou plusieurs tags dans un tag cible, en réécrivant toutes les références. */
export function fusionnerTags(
  donnees: AppData,
  idsSource: readonly string[],
  idCible: string,
): AppData {
  if (!donnees.tags.some((tag) => tag.id === idCible)) {
    throw new ExtensionError('TAG_NOT_FOUND', t.errors.tagNotFound);
  }
  const aFusionner = [...new Set(idsSource)].filter((id) => id !== idCible);
  if (aFusionner.some((id) => estTagLectureSeule(donnees, id)) || estTagLectureSeule(donnees, idCible)) {
    throw new ExtensionError('READONLY', t.errors.readonlyNotebook);
  }
  const sources = new Set(aFusionner);
  if (sources.size === 0) return donnees;

  return {
    ...donnees,
    tags: donnees.tags.filter((tag) => !sources.has(tag.id)),
    notebooks: donnees.notebooks.map((carnet) => ({
      ...carnet,
      tagIds: sansDoublons(
        carnet.tagIds.map((id) => (sources.has(id) ? idCible : id)),
        idCible,
      ),
    })),
    prompts: donnees.prompts.map((prompt) => ({
      ...prompt,
      tagIds: sansDoublons(
        prompt.tagIds.map((id) => (sources.has(id) ? idCible : id)),
        idCible,
      ),
    })),
  };
}
