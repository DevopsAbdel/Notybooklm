import { describe, expect, it } from 'vitest';

import {
  apercuValide,
  appliquerRenommage,
  calculerApercu,
} from '~/lib/rename';

import type { ElementRenommable } from '~/lib/rename';

const elements: ElementRenommable[] = [
  { id: 'a', nom: 'Alpha' },
  { id: 'b', nom: 'Beta' },
];

describe('lib/rename — aperçu et trois modes', () => {
  it('remplace tous les noms', () => {
    const apercu = calculerApercu(elements, { mode: 'replace', remplacement: 'Commun' });
    expect(apercu.map((element) => element.apres)).toEqual(['Commun', 'Commun']);
    expect(apercuValide(apercu)).toBe(false);
  });

  it('ajoute un préfixe et un suffixe en conservant le nom initial', () => {
    const apercu = calculerApercu(elements, {
      mode: 'prefixSuffix',
      prefixe: 'P-',
      suffixe: '-S',
    });
    expect(apercu.map((element) => element.apres)).toEqual(['P-Alpha-S', 'P-Beta-S']);
    expect(apercuValide(apercu)).toBe(true);
  });

  it('applique un modèle personnalisé avec index et numéro', () => {
    const apercu = calculerApercu(elements, {
      mode: 'custom',
      modele: '{index}. {nom} ({n})',
    });
    expect(apercu.map((element) => element.apres)).toEqual([
      '1. Alpha (01)',
      '2. Beta (02)',
    ]);
    expect(appliquerRenommage(elements, { mode: 'custom', modele: '{nom}!' })).toEqual([
      { id: 'a', nom: 'Alpha!' },
      { id: 'b', nom: 'Beta!' },
    ]);
  });

  it('détecte les noms vides', () => {
    const apercu = calculerApercu(elements, { mode: 'replace', remplacement: '  ' });
    expect(apercu.every((element) => element.vide)).toBe(true);
    expect(apercuValide(apercu)).toBe(false);
  });

  it('détecte les conflits entre sélectionnés et avec les noms existants', () => {
    const conflitsInternes = calculerApercu(elements, { mode: 'replace', remplacement: 'Même' });
    expect(conflitsInternes.every((element) => element.conflit)).toBe(true);

    const conflitsExternes = calculerApercu(
      [{ id: 'a', nom: 'Alpha' }],
      { mode: 'replace', remplacement: 'Beta' },
      ['Beta'],
    );
    expect(conflitsExternes[0]?.conflit).toBe(true);
  });

  it('autorise un renommage qui conserve son propre nom', () => {
    const apercu = calculerApercu([{ id: 'a', nom: 'Alpha' }], {
      mode: 'custom',
      modele: '{nom}',
    }, ['Alpha']);
    expect(apercu[0]?.conflit).toBe(false);
    expect(apercuValide(apercu)).toBe(true);
  });

  it('refuse un aperçu vide', () => {
    expect(apercuValide(calculerApercu([], { mode: 'replace', remplacement: 'X' }))).toBe(false);
  });
});
