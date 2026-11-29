import { describe, expect, it } from 'vitest';

import { SELECTEURS } from '~/config/selectors';
import { SelectorError } from '~/lib/dom';
import { enErreurBus } from '~/lib/errors';

describe('lib/errors — SelectorError', () => {
  it('conserve la clé du sélecteur dans l’erreur de bus', () => {
    const cle = 'confirmAddSource';
    const erreur = new SelectorError(cle, SELECTEURS[cle].selectors, 'délai dépassé');
    const bus = enErreurBus(erreur);

    expect(bus.code).toBe('SELECTOR_NOT_FOUND');
    expect(bus.message).toContain(cle);
    expect(bus.message).not.toBe('Délai dépassé.');
  });
});
