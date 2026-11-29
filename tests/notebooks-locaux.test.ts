import { describe, expect, it } from 'vitest';

import { COMPTE_LOCAL, creerDonneesInitiales } from '~/lib/defaults';
import {
  creerCarnetLocal,
  estCarnetModifiable,
  supprimerCarnetLocal,
} from '~/lib/notebooks-locaux';
import { creerDossier } from '~/lib/source-folders';

import type { AppData, Notebook } from '~/types/models';

function carnetLocal(id: string, role: Notebook['role'], tagIds: string[]): Notebook {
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

function donneesAvecCarnets(): AppData {
  const base = creerDonneesInitiales();
  return {
    ...base,
    tags: [
      { id: 't1', name: 'Alpha', color: '#8B5CF6', createdAt: 1 },
      { id: 't2', name: 'Beta', color: '#7C3AED', createdAt: 2 },
    ],
    notebooks: [carnetLocal('n1', 'owner', ['t1']), carnetLocal('n2', 'viewer', ['t2'])],
    prompts: [
      {
        id: 'p1',
        title: 'Prompt',
        content: 'Contenu',
        tagIds: ['t2'],
        favorite: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ],
  };
}

describe('lib/notebooks-locaux — création et garde-fou', () => {
  it('crée un carnet local avec une URL valide', () => {
    const resultat = creerCarnetLocal(creerDonneesInitiales(), 'Nouveau carnet', '');
    expect(resultat.notebooks[0]?.url).toBe('https://notebook.google.com/');
    expect(resultat.notebooks[0]?.role).toBe('unknown');
    expect(() => creerCarnetLocal(creerDonneesInitiales(), 'Titre', 'pas-une-url')).toThrow(
      expect.objectContaining({ code: 'INVALID_URL' }),
    );
  });

  it('interdit toute suppression sur un carnet Partagés avec moi', () => {
    const donnees = donneesAvecCarnets();
    const viewer = donnees.notebooks[1];
    expect(viewer).toBeDefined();
    expect(estCarnetModifiable(viewer as Notebook)).toBe(false);
    expect(() => supprimerCarnetLocal(donnees, viewer as Notebook)).toThrow(
      expect.objectContaining({ code: 'READONLY' }),
    );
    expect(supprimerCarnetLocal(donnees, donnees.notebooks[0] as Notebook).notebooks).toHaveLength(1);
  });

  it('nettoie tags orphelins, dossiers de sources et références des prompts', () => {
    let donnees = creerDossier(donneesAvecCarnets(), COMPTE_LOCAL, 'n1', 'Dossier du carnet');
    donnees = creerDossier(donnees, COMPTE_LOCAL, 'n2', 'Dossier du partagé');
    const cible = donnees.notebooks[0];
    expect(cible).toBeDefined();

    const nettoye = supprimerCarnetLocal(donnees, cible as Notebook);

    expect(nettoye.notebooks.map((carnet) => carnet.id)).toEqual(['n2']);
    expect(nettoye.folders.map((dossier) => dossier.name)).toEqual(['Dossier du partagé']);
    expect(nettoye.tags.map((tag) => tag.id)).toEqual(['t2']);
    expect(nettoye.prompts[0]?.tagIds).toEqual(['t2']);
  });

  it('préserve un tag encore utilisé par un autre carnet', () => {
    const donnees = creerDonneesInitiales();
    const avecPartage = {
      ...donnees,
      tags: [{ id: 'commun', name: 'Commun', color: '#8B5CF6' as const, createdAt: 1 }],
      notebooks: [
        { ...carnetLocal('n1', 'owner', ['commun']), id: 'n1' },
        { ...carnetLocal('n2', 'owner', ['commun']), id: 'n2' },
      ],
    };
    const nettoye = supprimerCarnetLocal(avecPartage, avecPartage.notebooks[0] as Notebook);
    expect(nettoye.tags.map((tag) => tag.id)).toEqual(['commun']);
  });
});
