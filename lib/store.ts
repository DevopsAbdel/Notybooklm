import { create } from 'zustand';

import { DONNEES_KEY, FILE_KEY } from './defaults';
import {
  chargerDonnees,
  chargerFile,
  modifierDonneesAtomiquement,
  surveillerStockage,
} from './storage';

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
  actualiserDonnees: () => Promise<void>;
  actualiserFile: () => Promise<void>;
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
    if (!get().data) throw new Error('Données non chargées.');
    const valide = await modifierDonneesAtomiquement(mutation);
    set({ data: valide });
  },

  actualiserDonnees: async () => {
    set({ data: await chargerDonnees() });
  },

  actualiserFile: async () => {
    const file = await chargerFile();
    set({ queue: file });
  },
}));
