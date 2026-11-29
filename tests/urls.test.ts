import { describe, expect, it } from 'vitest';

import { optionSource } from '~/lib/urls';

describe('lib/urls — option du dialogue d’ajout', () => {
  it('choisit YouTube pour une vidéo et Sites Web pour une autre URL', () => {
    expect(optionSource('https://www.youtube.com/watch?v=exemple')).toBe('youtube');
    expect(optionSource('https://www.youtube.com/shorts/exemple')).toBe('youtube');
    expect(optionSource('https://exemple.test/article')).toBe('web');
  });
});
