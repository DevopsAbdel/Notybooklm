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
  it('laisse intact un schéma v1 valide', () => {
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
      prompts: [{ id: 'p1', title: 'Prompt', content: 'Résume ce document.' }],
      settings: { importDelayMs: 500 },
    };

    const resultat = migrerDonnees(ancien);

    expect(resultat.migrated).toBe(true);
    expect(resultat.data.schemaVersion).toBe(SCHEMA_VERSION);
    expect(resultat.data.folders[0]?.parentId).toBeNull();
    expect(resultat.data.tags[0]?.color).toBe('#8B5CF6');
    expect(resultat.data.notebooks[0]?.tagIds).toEqual([]);
    expect(resultat.data.notebooks[0]?.notes).toBe('');
    expect(resultat.data.prompts[0]?.favorite).toBe(false);
    expect(resultat.data.settings).toEqual({ ...PARAMETRES_DEFAUT, importDelayMs: 500 });
    expect(resultat.avertissements[0]).toContain('Schéma 0 migré vers la version 1.');
  });

  it('supprime les champs inconnus acceptés par le schéma souple', () => {
    const donnees = { ...creerDonneesInitiales(), ancienChamp: 'à supprimer' };

    const resultat = migrerDonnees(donnees);

    expect(resultat.migrated).toBe(true);
    expect(resultat.data).not.toHaveProperty('ancienChamp');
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

  it('crée une file vide quand la clé est absente', async () => {
    const env = installerChrome();

    const file = await chargerFile();

    expect(file).toMatchObject({ ...creerFileVide(), updatedAt: expect.any(Number) });
    expect(env.local.set).toHaveBeenCalledTimes(1);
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
