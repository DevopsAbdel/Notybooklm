import { create } from 'zustand';

import { PileUndo } from './undo';

import type { AppData } from '~/types/models';

const pile = new PileUndo<AppData>();

interface UndoState {
  profondeur: number;
  enregistrer: (etat: AppData) => void;
  annuler: () => AppData | null;
}

/** File d'Undo partagée entre les panneaux du Dashboard. */
export const useUndoStore = create<UndoState>((set) => ({
  profondeur: 0,
  enregistrer: (etat) => {
    pile.enregistrer(etat);
    set({ profondeur: pile.profondeur });
  },
  annuler: () => {
    const etat = pile.annuler();
    set({ profondeur: pile.profondeur });
    return etat;
  },
}));
