import { describe, expect, it } from 'vitest';

import { COMPTE_LOCAL, creerDonneesInitiales } from '~/lib/defaults';
import { estTagLectureSeule, fusionnerTags, peutModifierTag } from '~/lib/tags';

import type { AppData, Notebook } from '~/types/models';

function carnet(id: string, role: Notebook['role'], tagIds: string[]): Notebook {
  return {
    id,
    title: `Carnet ${id}`,
    url: `https://notebook.google.com/notebook/${id}`,
    folderId: null,
    tagIds,
    notes: '',
    createdAt: 1,
    updatedAt: 1,
    notebookId: id,
    role,
    syncedAt: role === 'viewer' ? 2 : null,
    accountKey: COMPTE_LOCAL,
  };
}

function donneesAvecTags(): AppData {
  const base = creerDonneesInitiales();
  return {
    ...base,
    tags: [
      { id: 't1', name: 'Alpha', color: '#8B5CF6', createdAt: 1 },
      { id: 't2', name: 'Beta', color: '#7C3AED', createdAt: 2 },
      { id: 't3', name: 'Gamma', color: '#6D28D9', createdAt: 3 },
      { id: 't4', name: 'Partagé', color: '#A78BFA', createdAt: 4 },
    ],
    notebooks: [
      carnet('n1', 'owner', ['t1', 't2']),
      carnet('n2', 'owner', ['t3']),
      carnet('n3', 'viewer', ['t4']),
    ],
    prompts: [
      {
        id: 'p1',
        title: 'Prompt',
        content: 'Contenu',
        tagIds: ['t1', 't3'],
        favorite: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
}

describe('lib/tags — fusion locale et lecture seule', () => {
  it('fusionne plusieurs tags dans la cible et déduplique les références', () => {
    const resultat = fusionnerTags(donneesAvecTags(), ['t1', 't2'], 't3');

    expect(resultat.tags.map((tag) => tag.id)).toEqual(['t3', 't4']);
    expect(resultat.notebooks[0]?.tagIds).toEqual(['t3']);
    expect(resultat.notebooks[1]?.tagIds).toEqual(['t3']);
    expect(resultat.notebooks[2]?.tagIds).toEqual(['t4']);
    expect(resultat.prompts[0]?.tagIds).toEqual(['t3']);
  });

  it('fusionne un seul tag sans toucher aux autres', () => {
    const resultat = fusionnerTags(donneesAvecTags(), ['t1'], 't2');

    expect(resultat.tags.map((tag) => tag.id)).toEqual(['t2', 't3', 't4']);
    expect(resultat.notebooks[0]?.tagIds).toEqual(['t2']);
    expect(resultat.notebooks[1]?.tagIds).toEqual(['t3']);
    expect(resultat.prompts[0]?.tagIds).toEqual(['t2', 't3']);
  });

  it('refuse toute fusion impliquant un tag de carnet partagé en lecture seule', () => {
    const donnees = donneesAvecTags();
    expect(estTagLectureSeule(donnees, 't4')).toBe(true);
    expect(peutModifierTag(donnees, 't4')).toBe(false);
    expect(() => fusionnerTags(donnees, ['t1'], 't4')).toThrow(
      expect.objectContaining({ code: 'READONLY' }),
    );
    expect(() => fusionnerTags(donnees, ['t4'], 't2')).toThrow(
      expect.objectContaining({ code: 'READONLY' }),
    );
  });

  it('refuse une cible absente', () => {
    expect(() => fusionnerTags(donneesAvecTags(), ['t1'], 'inconnu')).toThrow(
      expect.objectContaining({ code: 'TAG_NOT_FOUND' }),
    );
  });
});
