import { describe, expect, it } from 'vitest';

import { PileUndo, estChampTexte } from '~/lib/undo';

describe('lib/undo — pile locale', () => {
  it('restaure le dernier snapshot et respecte la limite', () => {
    const pile = new PileUndo<{ valeur: string }>(2);
    pile.enregistrer({ valeur: 'un' });
    pile.enregistrer({ valeur: 'deux' });
    pile.enregistrer({ valeur: 'trois' });

    expect(pile.profondeur).toBe(2);
    expect(pile.annuler()).toEqual({ valeur: 'trois' });
    expect(pile.annuler()).toEqual({ valeur: 'deux' });
    expect(pile.annuler()).toBeNull();
  });

  it('clonne les snapshots pour éviter les mutations ultérieures', () => {
    const pile = new PileUndo<{ valeurs: string[] }>();
    const etat = { valeurs: ['a'] };
    pile.enregistrer(etat);
    etat.valeurs.push('b');

    expect(pile.annuler()).toEqual({ valeurs: ['a'] });
  });

  it('ne considère pas les champs texte comme cible du raccourci Ctrl+Z', () => {
    expect(estChampTexte({ tagName: 'INPUT' })).toBe(true);
    expect(estChampTexte({ tagName: 'textarea' })).toBe(true);
    expect(estChampTexte({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(estChampTexte({ tagName: 'BUTTON' })).toBe(false);
    expect(estChampTexte(null)).toBe(false);
    expect(estChampTexte('texte')).toBe(false);
  });
});
