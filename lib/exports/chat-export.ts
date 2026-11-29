/**
 * Sérialisation du fil de discussion — 100 % locale.
 *
 * Le HTML des réponses est converti en Markdown (turndown) ou en blocs JSX
 * sûrs pour l'impression. Aucune donnée brute n'est injectée dans le DOM :
 * React échappe le texte, et KaTeX n'écrit que dans un nœud dédié avec
 * `trust: false` et `throwOnError: false`.
 */
import * as katex from 'katex';
import TurndownService from 'turndown';

import { t } from '~/lib/i18n';

import type { ChatTour, Citation } from '~/types/models';

const service = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  fence: '```',
  bulletListMarker: '-',
  strongDelimiter: '**',
  emDelimiter: '*',
});

/** Tableaux Markdown : turndown seul ne les prend pas en charge. */
service.addRule('tableaudevx', {
  filter: 'table',
  replacement: (_content, node) => {
    const element = node as HTMLElement;
    const lignes = Array.from(element.querySelectorAll('tr')).map((ligne) =>
      Array.from(ligne.querySelectorAll('th, td')).map((cellule) =>
        (cellule.textContent ?? '')
          .replace(/\s*\n\s*/g, ' ')
          .replace(/\|/g, '\\|')
          .trim(),
      ),
    );
    const premiere = lignes[0];
    if (!premiere) return '';
    const largeur = Math.max(...lignes.map((ligne) => ligne.length));
    const normalisees = lignes.map((ligne) => {
      const copie = [...ligne];
      while (copie.length < largeur) copie.push('');
      return copie;
    });
    const [entete, ...corps] = normalisees;
    if (!entete) return '';
    const separateur = entete.map(() => '---');
    return [
      '',
      `| ${entete.join(' | ')} |`,
      `| ${separateur.join(' | ')} |`,
      ...corps.map((ligne) => `| ${ligne.join(' | ')} |`),
      '',
    ].join('\n');
  },
});

/** Formules MathML/LaTeX : on conserve le LaTeX lisible dans le Markdown. */
service.addRule('mathlatex', {
  filter: (node) =>
    node.nodeName === 'SCRIPT' &&
    (node.getAttribute('type') ?? '').toLowerCase().startsWith('math/tex'),
  replacement: (_content, node) => {
    const element = node as HTMLElement;
    const latex = (element.textContent ?? '').trim();
    const affichage = (element.getAttribute('type') ?? '').includes('mode=display');
    return affichage ? `\n\n$$${latex}$$\n\n` : `$${latex}$`;
  },
});

/** Convertit une réponse HTML en Markdown lisible (tableaux, code, listes, maths). */
export function convertirReponseEnMarkdown(html: string): string {
  return service
    .turndown(html)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Échappe tout texte destiné à un document HTML généré localement. */
export function echapperHtml(texte: string): string {
  return texte
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Rend une formule avec KaTeX en mode strict : jamais de HTML ni d'URL arbitraire. */
export function rendreLatex(latex: string, affichage = false): string {
  return katex.renderToString(latex, {
    displayMode: affichage,
    throwOnError: false,
    trust: false,
    strict: false,
  });
}

function ligneCitation(citation: Citation): string {
  const titre = citation.titre.trim() || t.exports.md.untitled;
  return citation.url ? `- ${titre} (${citation.url})` : `- ${titre}`;
}

/**
 * Sérialise les tours retenus dans leur ordre d'origine. Une sélection vide
 * produit un document vide : l'appelant décide explicitement de tout inclure.
 */
export function serialiserChatMarkdown(
  tours: readonly ChatTour[],
  idsSelectionnes: readonly string[],
): string {
  const retenus = new Set(idsSelectionnes);
  const blocs: string[] = [];

  for (const tour of tours) {
    if (!retenus.has(tour.id)) continue;
    const parties = [
      `### ${tour.question.trim() || t.exports.md.untitled}`,
      '',
      convertirReponseEnMarkdown(tour.reponseHtml),
    ];
    if (tour.citations.length > 0) {
      parties.push('', `**${t.exports.chat.sourcesTitle}**`, '', ...tour.citations.map(ligneCitation));
    }
    const bloc = parties.join('\n').trim();
    if (bloc) blocs.push(bloc);
  }

  return blocs.length > 0 ? `${blocs.join('\n\n')}\n` : '';
}

/**
 * Document d'impression autonome. Tout le texte est échappé ; seule la sortie
 * de KaTeX (déjà désinfectée par `trust: false`) est insérée telle quelle.
 */
export function genererHtmlImpression(
  tours: readonly ChatTour[],
  idsSelectionnes: readonly string[],
): string {
  const retenus = new Set(idsSelectionnes);
  const sections: string[] = [];

  for (const tour of tours) {
    if (!retenus.has(tour.id)) continue;
    const parties = [
      `<h3>${echapperHtml(tour.question.trim() || t.exports.md.untitled)}</h3>`,
      `<div class="nb-reponse">${convertirReponseEnHtmlSur(tour.reponseHtml)}</div>`,
    ];
    if (tour.citations.length > 0) {
      parties.push(
        `<p class="nb-sources-titre"><strong>${echapperHtml(t.exports.chat.sourcesTitle)}</strong></p>`,
        '<ul>',
        ...tour.citations.map((citation) => `<li>${echapperHtml(ligneCitation(citation))}</li>`),
        '</ul>',
      );
    }
    sections.push(`<section>${parties.join('')}</section>`);
  }

  return [
    '<!doctype html><html lang="fr"><head><meta charset="utf-8">',
    `<title>${echapperHtml(t.exports.chat.title)}</title>`,
    '<style>body{font-family:system-ui,sans-serif;line-height:1.5}pre{white-space:pre-wrap}table{border-collapse:collapse}td,th{border:1px solid #334155;padding:.25rem .5rem}</style>',
    '</head><body>',
    ...sections,
    '</body></html>',
  ].join('');
}

/** Convertit une réponse HTML en HTML sûr : texte échappé, formules via KaTeX. */
function convertirReponseEnHtmlSur(html: string): string {
  return convertirReponseEnMarkdown(html)
    .split('\n')
    .map((ligne) => `<p>${echapperHtml(ligne)}</p>`)
    .join('');
}

/** Blocs sûrs consommés par la vue d'impression React (aucun HTML brut). */
export type BlocReponse =
  | { type: 'texte'; texte: string }
  | { type: 'titre'; niveau: number; texte: string }
  | { type: 'liste'; ordonnee: boolean; elements: string[] }
  | { type: 'code'; langue: string | null; texte: string }
  | { type: 'tableau'; entete: string[]; lignes: string[][] }
  | { type: 'equation'; latex: string; affichage: boolean };

function visiter(noeud: Node, blocs: BlocReponse[]): void {
  for (const enfant of Array.from(noeud.childNodes)) {
    if (enfant.nodeType === Node.TEXT_NODE) {
      const texte = (enfant.textContent ?? '').trim();
      if (texte) blocs.push({ type: 'texte', texte });
      continue;
    }
    if (enfant.nodeType !== Node.ELEMENT_NODE) continue;
    const element = enfant as HTMLElement;
    const balise = element.tagName.toLowerCase();

    if (/^h[1-6]$/.test(balise)) {
      blocs.push({
        type: 'titre',
        niveau: Number(balise.slice(1)),
        texte: element.textContent?.trim() ?? '',
      });
    } else if (balise === 'p') {
      if (element.querySelector('.katex')) {
        visiter(element, blocs);
      } else {
        const texte = element.textContent?.trim() ?? '';
        if (texte) blocs.push({ type: 'texte', texte });
      }
    } else if (balise === 'pre') {
      const code = element.querySelector('code');
      blocs.push({
        type: 'code',
        langue: code?.className.match(/language-([\w+-]+)/)?.[1] ?? null,
        texte: (code ?? element).textContent?.trim() ?? '',
      });
    } else if (balise === 'ul' || balise === 'ol') {
      const elements = Array.from(element.querySelectorAll(':scope > li')).map(
        (item) => item.textContent?.trim() ?? '',
      );
      if (elements.length > 0) blocs.push({ type: 'liste', ordonnee: balise === 'ol', elements });
    } else if (balise === 'table') {
      const lignes = Array.from(element.querySelectorAll('tr')).map((ligne) =>
        Array.from(ligne.querySelectorAll('th, td')).map((cellule) => cellule.textContent?.trim() ?? ''),
      );
      const entete = lignes[0] ?? [];
      blocs.push({ type: 'tableau', entete, lignes: lignes.slice(1) });
    } else if (
      balise === 'script' &&
      (element.getAttribute('type') ?? '').toLowerCase().startsWith('math/tex')
    ) {
      blocs.push({
        type: 'equation',
        latex: element.textContent?.trim() ?? '',
        affichage: (element.getAttribute('type') ?? '').includes('mode=display'),
      });
    } else if (element.classList.contains('katex')) {
      blocs.push({
        type: 'equation',
        latex: element.getAttribute('data-latex') ?? element.textContent?.trim() ?? '',
        affichage: false,
      });
    } else {
      visiter(element, blocs);
    }
  }
}

/** Décompose une réponse en blocs affichables par React sans HTML injecté. */
export function decouperReponse(html: string): BlocReponse[] {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const blocs: BlocReponse[] = [];
  visiter(document.body, blocs);
  return blocs;
}

/** Nom de fichier stable pour l'export Markdown. */
export function nomFichierExportChat(date: Date = new Date()): string {
  return `notebooklm-violet-chat-${date.toISOString().slice(0, 10)}.md`;
}
