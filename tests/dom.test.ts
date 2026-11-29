import { beforeAll, describe, expect, it, vi } from 'vitest';

import { clickSafely } from '~/lib/dom';

describe('lib/dom — clic fiable sur les libellés Angular', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'MouseEvent',
      class {
        constructor(
          public readonly type: string,
          public readonly options: unknown,
        ) {}
      },
    );
  });

  it('remonte au bouton parent quand on clique sur un label', () => {
    const clics: string[] = [];
    const bouton = {
      matches: (selecteur: string) => selecteur.includes('button'),
      disabled: false,
      scrollIntoView: vi.fn(),
      focus: vi.fn(),
      click: vi.fn(() => clics.push('click')),
      dispatchEvent: vi.fn((evenement: Event) => {
        clics.push(evenement.type);
        return true;
      }),
    };
    const label = {
      matches: () => false,
      parentElement: { closest: () => bouton },
    };

    clickSafely(label as unknown as Element);

    expect(clics).toEqual(['click']);
  });
});
