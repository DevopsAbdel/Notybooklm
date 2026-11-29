// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import chatEmpty from './fixtures/chat/chat-empty.html?raw';
import chatEn from './fixtures/chat/chat-en.html?raw';
import chatFlat from './fixtures/chat/chat-flat.html?raw';
import chatFr from './fixtures/chat/chat-fr.html?raw';
import chatLiveEn from './fixtures/chat/chat-live-en.html?raw';
import chatLiveFr from './fixtures/chat/chat-live-fr.html?raw';
import { extraireChat } from '~/lib/chat-extract';

const BASE = 'https://notebook.google.com/notebook/nb-test';
const FIXTURES = {
  'chat-fr.html': chatFr,
  'chat-en.html': chatEn,
  'chat-live-fr.html': chatLiveFr,
  'chat-live-en.html': chatLiveEn,
  'chat-flat.html': chatFlat,
  'chat-empty.html': chatEmpty,
};

/** Fixtures 100 % anonymisées, sans token ni donnée de session réelle. */
function charger(nom: keyof typeof FIXTURES): Document {
  return new DOMParser().parseFromString(FIXTURES[nom], 'text/html');
}

describe('extraireChat — fil groupé FR', () => {
  it('lit les tours dans l’ordre et conserve le HTML de la réponse', () => {
    const document = charger('chat-fr.html');
    const tours = extraireChat(document, BASE);

    expect(tours.map((tour) => tour.id)).toEqual(['t1', 't2']);
    expect(tours.map((tour) => tour.question)).toEqual([
      'Quelles sont les conclusions ?',
      'Deuxième question ?',
    ]);
    expect(tours[0]?.reponseHtml).toContain('<table>');
    expect(tours[0]?.reponseHtml).toContain('language-ts');
    expect(tours[0]?.reponseHtml).toContain('math/tex');
  });

  it('résout les titres et URLs relatives des sources citées', () => {
    const tours = extraireChat(charger('chat-fr.html'), BASE);

    expect(tours[0]?.citations).toEqual([
      {
        titre: 'Rapport annuel',
        url: 'https://notebook.google.com/source/src-1',
      },
    ]);
    expect(tours[1]?.citations).toEqual([]);
  });

  it('ne modifie jamais le DOM lu', () => {
    const document = charger('chat-fr.html');
    const avant = document.body.innerHTML;

    extraireChat(document, BASE);

    expect(document.body.innerHTML).toBe(avant);
  });
});

describe('extraireChat — fil groupé EN', () => {
  it('reconnaît les libellés anglais et les URLs absolues', () => {
    const tours = extraireChat(charger('chat-en.html'), BASE);

    expect(tours).toHaveLength(1);
    expect(tours[0]).toMatchObject({
      id: 't3',
      question: 'What changed?',
      citations: [{ titre: 'Handbook', url: 'https://exemple.test/handbook' }],
    });
    expect(tours[0]?.reponseHtml).toContain('<li>First item</li>');
  });
});

describe('extraireChat — structure de classe observée en session live (FR/EN)', () => {
  it('lit le fil français via .chat-panel-content et .chat-message-pair', () => {
    const tours = extraireChat(charger('chat-live-fr.html'), BASE);

    expect(tours).toHaveLength(1);
    expect(tours[0]).toMatchObject({ id: 'tour-1', question: 'Quelles sont les conclusions ?' });
    expect(tours[0]?.reponseHtml).toContain('<table>');
    expect(tours[0]?.reponseHtml).toContain('language-ts');
    expect(tours[0]?.reponseHtml).toContain('class="katex"');
    expect(tours[0]?.citations).toEqual([]);
  });

  it('lit le fil anglais avec la même structure de classes', () => {
    const tours = extraireChat(charger('chat-live-en.html'), BASE);

    expect(tours).toHaveLength(1);
    expect(tours[0]).toMatchObject({ id: 'tour-1', question: 'What changed?' });
    expect(tours[0]?.reponseHtml).toContain('<li>First item</li>');
    expect(tours[0]?.reponseHtml).toContain('language-py');
    expect(tours[0]?.citations).toEqual([]);
  });
});

describe('extraireChat — repli sur une liste plate', () => {
  it('apparie chaque question avec la réponse suivante dans l’ordre', () => {
    const tours = extraireChat(charger('chat-flat.html'), BASE);

    expect(tours.map((tour) => tour.question)).toEqual([
      'Première question ?',
      'Deuxième question ?',
      'Dernière question sans réponse ?',
    ]);
    expect(tours[0]?.reponseHtml).toContain('Première réponse.');
    expect(tours[1]?.reponseHtml).toContain('Deuxième réponse.');
    expect(tours[2]?.reponseHtml).toBe('');
  });
});

describe('extraireChat — fil vide', () => {
  it('renvoie une liste vide sans lever d’erreur', () => {
    expect(extraireChat(charger('chat-empty.html'), BASE)).toEqual([]);
  });
});
