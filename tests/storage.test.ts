import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DONNEES_KEY,
  FILE_KEY,
  PARAMETRES_DEFAUT,
  SCHEMA_VERSION,
  creerDonneesInitiales,
} from '~/lib/defaults';
import {
  StorageError,
  chargerDonnees,
  chargerFile,
  creerFileVide,
  migrerDonnees,
  modifierDonneesAtomiquement,
  sauvegarderDonnees,
  sauvegarderFile,
} from '~/lib/storage';

import type { ImportQueue } from '~/types/models';

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function installerChrome() {
  const magasin: Record<string, unknown> = {};
  const local = {
    get: vi.fn(async (cles: unknown): Promise<Record<string, unknown>> => {
      const noms = typeof cles === 'string' ? [cles] : Object.keys(magasin);
      const extrait: Record<string, unknown> = {};
      for (const nom of noms) {
        if (nom in magasin) extrait[nom] = magasin[nom];
      }
      return extrait;
    }),
    set: vi.fn(async (valeurs: unknown): Promise<void> => {
      if (estObjet(valeurs)) Object.assign(magasin, valeurs);
    }),
  };
  vi.stubGlobal('chrome', { storage: { local } });
  return { magasin, local };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lib/storage — migration Zod', () => {
  it('laisse intact un schéma v2 valide', () => {
    const donnees = creerDonneesInitiales();

    const resultat = migrerDonnees(donnees);

    expect(resultat.migrated).toBe(false);
    expect(resultat.avertissements).toEqual([]);
    expect(resultat.data).toEqual(donnees);
  });

  it('migre un ancien format en comblant les champs absents', () => {
    const ancien = {
      schemaVersion: 0,
      folders: [{ id: 'd1', name: 'Dossier' }],
      tags: [{ id: 't1', name: 'Tag', color: 'couleur-inconnue' }],
      notebooks: [{ id: 'n1', title: 'Carnet', url: 'https://exemple.test/carnet' }],
      prompts: [{ id: 'p1', title: 'Prompt', shortcode: '/p1', content: 'Résume ce document.' }],
      settings: { importDelayMs: 500 },
    };

    const resultat = migrerDonnees(ancien);

    expect(resultat.migrated).toBe(true);
    expect(resultat.data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(resultat.data.folders[0]?.parentId).toBeNull();
    expect(resultat.data.tags[0]?.color).toBe('#8B5CF6');
    expect(resultat.data.notebooks[0]?.tagIds).toEqual([]);
    expect(resultat.data.notebooks[0]?.notes).toBe('');
    expect(resultat.data.notebooks[0]?.notebookId).toBeNull();
    expect(resultat.data.notebooks[0]?.role).toBe('unknown');
    expect(resultat.data.notebooks[0]?.syncedAt).toBeNull();
    expect(resultat.data.notebooks[0]?.accountKey).toBe('default');
    expect(resultat.data.prompts[0]?.favorite).toBe(false);
    expect(resultat.data.settings).toEqual({ ...PARAMETRES_DEFAUT, importDelayMs: 500 });
    expect(resultat.avertissements[0]).toContain(
      `Schéma 0 migré vers la version ${SCHEMA_VERSION}.`,
    );
  });

  it('supprime les champs inconnus acceptés par le schéma souple', () => {
    const donnees = { ...creerDonneesInitiales(), ancienChamp: 'à supprimer' };

    const resultat = migrerDonnees(donnees);

    expect(resultat.migrated).toBe(true);
    expect(resultat.data).not.toHaveProperty('ancienChamp');
  });

  it('migre un carnet v1 vers la forme v2 sans perte', () => {
    const v1 = {
      schemaVersion: 1,
      folders: [{ id: 'd1', name: 'Recherche', parentId: null, createdAt: 10 }],
      tags: [{ id: 't1', name: 'Prioritaire', color: '#7C3AED', createdAt: 10 }],
      notebooks: [
        {
          id: 'n1',
          title: 'Mon carnet',
          url: 'https://notebooklm.google.com/notebook/abc',
          folderId: 'd1',
          tagIds: ['t1'],
          notes: 'notes conservées',
          createdAt: 10,
          updatedAt: 20,
          notebookId: 'abc',
          role: 'viewer',
          syncedAt: 30,
          accountKey: 'authuser-1',
        },
      ],
      prompts: [],
      seeded: true,
    };

    const resultat = migrerDonnees(v1);

    expect(resultat.migrated).toBe(true);
    expect(resultat.data.schemaVersion).toBe(2);
    expect(resultat.data.notebooks[0]).toMatchObject({
      notebookId: 'abc',
      role: 'viewer',
      syncedAt: 30,
      accountKey: 'authuser-1',
      notes: 'notes conservées',
      tagIds: ['t1'],
    });
    expect(resultat.data.folders[0]).toMatchObject({
      id: 'd1',
      name: 'Recherche',
      parentId: null,
      accountKey: 'default',
      notebookId: null,
    });
  });

  it('conserve le cloisonnement d’un dossier déjà migré', () => {
    const dejaMigre = {
      schemaVersion: 2,
      folders: [
        {
          id: 'd2',
          name: 'Sources du carnet',
          parentId: null,
          createdAt: 10,
          accountKey: 'authuser-1',
          notebookId: 'abc',
        },
      ],
      tags: [],
      notebooks: [],
      prompts: [],
      settings: PARAMETRES_DEFAUT,
      seeded: true,
    };

    const resultat = migrerDonnees(dejaMigre);

    expect(resultat.migrated).toBe(false);
    expect(resultat.data.folders[0]).toMatchObject({
      accountKey: 'authuser-1',
      notebookId: 'abc',
    });
  });

  it('rejette une structure réellement invalide', () => {
    expect(() => migrerDonnees({ schemaVersion: 1, folders: 'pas-un-tableau' })).toThrow(
      StorageError,
    );
    expect(() => migrerDonnees({ schemaVersion: 1, folders: 'pas-un-tableau' })).toThrow(
      /Données invalides/,
    );
  });
});

describe('lib/storage — chargement et écriture', () => {
  it('crée les données initiales au premier lancement', async () => {
    const env = installerChrome();

    const donnees = await chargerDonnees();

    expect(donnees.prompts).toHaveLength(5);
    expect(donnees.seeded).toBe(true);
    expect(env.local.set).toHaveBeenCalledTimes(1);
    expect(env.magasin[DONNEES_KEY]).toEqual(donnees);
  });

  it('ne remplace jamais des données existantes invalides', async () => {
    const env = installerChrome();
    const invalide = { schemaVersion: 1, folders: 'invalide' };
    env.magasin[DONNEES_KEY] = invalide;

    await expect(chargerDonnees()).rejects.toMatchObject({
      name: 'StorageError',
      code: 'LOAD_FAILED',
    });
    expect(env.magasin[DONNEES_KEY]).toEqual(invalide);
    expect(env.local.set).not.toHaveBeenCalled();
  });

  it('persiste uniquement des données validées', async () => {
    const env = installerChrome();
    const donnees = creerDonneesInitiales();

    await sauvegarderDonnees(donnees);

    expect(env.magasin[DONNEES_KEY]).toEqual(donnees);
    await expect(
      sauvegarderDonnees({ ...donnees, prompts: 'invalide' } as unknown as typeof donnees),
    ).rejects.toThrow();
  });

  it('sérialise les lectures-modifications-écritures des données', async () => {
    const env = installerChrome();
    await sauvegarderDonnees(creerDonneesInitiales());

    const [premiere, deuxieme] = await Promise.all([
      modifierDonneesAtomiquement((brouillon) => {
        brouillon.notebooks.push({
          id: 'n1',
          title: 'Carnet A',
          url: 'https://notebooklm.google.com/notebook/a',
          folderId: null,
          tagIds: [],
          notes: '',
          createdAt: 1,
          updatedAt: 1,
          notebookId: 'a',
          role: 'unknown',
          syncedAt: null,
          accountKey: 'default',
        });
      }),
      modifierDonneesAtomiquement((brouillon) => {
        brouillon.notebooks.push({
          id: 'n2',
          title: 'Carnet B',
          url: 'https://notebooklm.google.com/notebook/b',
          folderId: null,
          tagIds: [],
          notes: '',
          createdAt: 2,
          updatedAt: 2,
          notebookId: 'b',
          role: 'unknown',
          syncedAt: null,
          accountKey: 'default',
        });
      }),
    ]);

    expect(premiere.notebooks).toHaveLength(1);
    expect(deuxieme.notebooks).toHaveLength(2);
    expect(env.magasin[DONNEES_KEY]).toMatchObject({ notebooks: [{ id: 'n1' }, { id: 'n2' }] });
  });

  it('crée une file vide quand la clé est absente', async () => {
    const env = installerChrome();

    const file = await chargerFile();

    expect(file).toMatchObject({ ...creerFileVide(), updatedAt: expect.any(Number) });
    expect(env.local.set).toHaveBeenCalledTimes(1);
  });

  it('conserve la file en schéma 1 malgré la donnée applicative en v2', async () => {
    const env = installerChrome();
    const file = await chargerFile();

    expect(file.schemaVersion).toBe(1);
    expect(SCHEMA_VERSION).toBe(2);
    expect(env.magasin[FILE_KEY]).toMatchObject({ schemaVersion: 1 });
  });

  it('réinitialise une file corrompue et valide les écritures', async () => {
    const env = installerChrome();
    env.magasin[FILE_KEY] = { status: 'invalide' };

    const file = await chargerFile();

    expect(file.status).toBe('idle');
    expect(file.items).toEqual([]);
    await expect(
      sauvegarderFile({ ...file, status: 'inconnu' } as unknown as ImportQueue),
    ).rejects.toThrow();
  });
});
