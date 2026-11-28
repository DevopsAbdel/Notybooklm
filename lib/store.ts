import { create } from 'zustand';

import { DONNEES_KEY, FILE_KEY } from './defaults';
import { chargerDonnees, chargerFile, migrerDonnees, sauvegarderDonnees, surveillerStockage } from './storage';

import type { AppData, ImportQueue } from '~/types/models';

interface AppStore {
  data: AppData | null;
  queue: ImportQueue | null;
  chargement: boolean;
  erreur: string | null;
  initialiser: () => Promise<void>;
  definirDonnees: (donnees: AppData) => void;
  definirFile: (file: ImportQueue) => void;
  modifierDonnees: (mutation: (brouillon: AppData) => void) => Promise<void>;
  actualiserFile: () => Promise<void>;
}

/** Sérialise les écritures pour éviter les courses entre deux onglets du Side Panel. */
let chaineEcritures: Promise<void> = Promise.resolve();
function enFile<T>(tache: () => Promise<T>): Promise<T> {
  const resultat = chaineEcritures.then(tache, tache);
  chaineEcritures = resultat.then(
    () => undefined,
    () => undefined,
  );
  return resultat;
}

let abonnementInstalle = false;

export const useAppStore = create<AppStore>((set, get) => ({
  data: null,
  queue: null,
  chargement: true,
  erreur: null,

  initialiser: async () => {
    if (!get().chargement && get().data !== null) return;
    try {
      const [donnees, file] = await Promise.all([chargerDonnees(), chargerFile()]);
      set({ data: donnees, queue: file, chargement: false, erreur: null });
    } catch (erreur) {
      set({
        chargement: false,
        erreur: erreur instanceof Error ? erreur.message : 'Chargement impossible.',
      });
      return;
    }

    if (!abonnementInstalle) {
      abonnementInstalle = true;
      surveillerStockage((cles) => {
        if (cles.includes(DONNEES_KEY)) {
          void chargerDonnees()
            .then((donnees) => set({ data: donnees }))
            .catch(() => undefined);
        }
        if (cles.includes(FILE_KEY)) {
          void chargerFile()
            .then((file) => set({ queue: file }))
            .catch(() => undefined);
        }
      });
    }
  },

  definirDonnees: (donnees) => set({ data: donnees }),
  definirFile: (file) => set({ queue: file }),

  modifierDonnees: async (mutation) => {
    const actuelles = get().data;
    if (!actuelles) throw new Error('Données non chargées.');
    const brouillon: AppData = JSON.parse(JSON.stringify(actuelles)) as AppData;
    mutation(brouillon);
    const valide = migrerDonnees(brouillon).data;
    await enFile(async () => {
      await sauvegarderDonnees(valide);
      set({ data: valide });
    });
  },

  actualiserFile: async () => {
    const file = await chargerFile();
    set({ queue: file });
  },
}));
