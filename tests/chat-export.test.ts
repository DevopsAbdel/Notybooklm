// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

import {
  convertirReponseEnMarkdown,
  decouperReponse,
  echapperHtml,
  genererHtmlImpression,
  nomFichierExportChat,
  rendreLatex,
  serialiserChatMarkdown,
} from '~/lib/exports/chat-export';
import { imprimerChat } from '~/lib/exports/print-pdf';
import { t } from '~/lib/i18n';

import type { ChatTour } from '~/types/models';

const REPONSE = [
  '<h2>Résumé</h2>',
  '<p>Le texte contient <strong>des points clés</strong>.</p>',
  '<ul><li>Premier point</li><li>Deuxième point</li></ul>',
  '<table><thead><tr><th>Colonne A</th><th>Colonne B</th></tr></thead>',
  '<tbody><tr><td>Valeur 1</td><td>Valeur 2</td></tr></tbody></table>',
  '<pre><code class="language-ts">const x = 1;</code></pre>',
  '<script type="math/tex; mode=display">E = mc^2</script>',
].join('');

function tour(id: string, question: string, surcharge: Partial<ChatTour> = {}): ChatTour {
  return {
    id,
    question,
    reponseHtml: REPONSE,
    citations: [],
    ...surcharge,
  };
}

describe('convertirReponseEnMarkdown', () => {
  it('préserve titres, listes, tableaux, code et formules', () => {
    const markdown = convertirReponseEnMarkdown(REPONSE);

    expect(markdown).toContain('## Résumé');
    expect(markdown).toContain('-   Premier point');
    expect(markdown).toContain('| Colonne A | Colonne B |');
    expect(markdown).toContain('| --- | --- |');
    expect(markdown).toContain('```ts');
    expect(markdown).toContain('const x = 1;');
    expect(markdown).toContain('$$E = mc^2$$');
  });

  it('retourne une chaîne vide pour un contenu vide', () => {
    expect(convertirReponseEnMarkdown('')).toBe('');
  });
});

describe('serialiserChatMarkdown', () => {
  it('inclut les tours sélectionnés dans l’ordre d’origine', () => {
    const tours = [
      tour('t1', 'Première question ?'),
      tour('t2', 'Question écartée ?'),
      tour('t3', 'Dernière question ?'),
    ];
    const markdown = serialiserChatMarkdown(tours, ['t3', 't1']);

    expect(markdown).toContain('### Première question ?');
    expect(markdown).toContain('### Dernière question ?');
    expect(markdown).not.toContain('Question écartée ?');
    expect(markdown.indexOf('Première question ?')).toBeLessThan(
      markdown.indexOf('Dernière question ?'),
    );
  });

  it('affiche les titres des sources citées sous chaque réponse', () => {
    const tours = [
      tour('t1', 'Question ?', {
        citations: [
          { titre: 'Source A', url: 'https://exemple.test/a' },
          { titre: 'Source B', url: null },
        ],
      }),
    ];
    const markdown = serialiserChatMarkdown(tours, ['t1']);

    expect(markdown).toContain(`**${t.exports.chat.sourcesTitle}**`);
    expect(markdown).toContain('- Source A (https://exemple.test/a)');
    expect(markdown).toContain('- Source B');
  });

  it('ne produit rien sans sélection', () => {
    expect(serialiserChatMarkdown([tour('t1', 'Question ?')], [])).toBe('');
  });
});

describe('rendu sécurisé', () => {
  it('échappe tout texte destiné au document d’impression', () => {
    expect(echapperHtml('<img src=x onerror=alert(1)>')).toBe(
      '&lt;img src=x onerror=alert(1)&gt;',
    );
    const html = genererHtmlImpression(
      [tour('t1', '<img src=x onerror=alert(1)>', { reponseHtml: '<p>Texte sûr</p>' })],
      ['t1'],
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('onerror=alert(1)&gt;');
  });

  it('rend les formules avec KaTeX sans faire confiance aux URL', () => {
    const rendu = rendreLatex('\\href{javascript:alert(1)}{clic}');
    expect(rendu).toContain('katex');
    expect(rendu).not.toContain('href=');
    expect(() => rendreLatex('\\begin{version-inconnue}')).not.toThrow();
  });
});

describe('decouperReponse', () => {
  it('décompose les blocs en données sûres pour React', () => {
    const blocs = decouperReponse(REPONSE);
    const types = blocs.map((bloc) => bloc.type);

    expect(types).toContain('titre');
    expect(types).toContain('texte');
    expect(types).toContain('liste');
    expect(types).toContain('tableau');
    expect(types).toContain('code');
    expect(types).toContain('equation');
    expect(blocs.find((bloc) => bloc.type === 'equation')).toMatchObject({
      latex: 'E = mc^2',
      affichage: true,
    });
  });

  it('reconnaît les formules KaTeX inline', () => {
    const blocs = decouperReponse('<p>Suite <span class="katex" data-latex="a^2">a²</span></p>');
    expect(blocs.some((bloc) => bloc.type === 'equation' && bloc.latex === 'a^2')).toBe(true);
  });

  it('retourne une liste vide pour un fil vide', () => {
    expect(decouperReponse('')).toEqual([]);
  });
});

describe('impression et nom de fichier', () => {
  it('imprime sans modifier durablement le titre du document', () => {
    const impression = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const titreInitial = document.title;

    imprimerChat(t.exports.chat.title);

    expect(impression).toHaveBeenCalledOnce();
    expect(document.title).toBe(titreInitial);
    impression.mockRestore();
  });

  it('utilise une date ISO stable', () => {
    expect(nomFichierExportChat(new Date('2026-11-29T10:00:00Z'))).toBe(
      'notebooklm-violet-chat-2026-11-29.md',
    );
  });
});
