/**
 * Extraction DOM du fil de discussion — strictement en lecture seule.
 *
 * Aucun clic, aucune écriture, aucun appel réseau : on ne lit que le DOM déjà
 * présent. Les sélecteurs viennent exclusivement de `config/selectors.ts`.
 * Le content script transmet `window.location.href` pour résoudre les URLs
 * relatives des citations sans dépendre d'un état global dans cette lib.
 */
import { queryAll, queryFirst } from '~/lib/dom';

import type { ChatTour, Citation } from '~/types/models';

type Racine = ParentNode & Node;

function textePropre(valeur: string | null | undefined): string {
  return (valeur ?? '').replace(/\s+/g, ' ').trim();
}

function urlAbsolue(href: string, baseUrl: string): string | null {
  try {
    return new URL(href, baseUrl).href;
  } catch {
    return null;
  }
}

function estAvant(premier: Element, second: Element): boolean {
  return (premier.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

/** Extrait les titres et URLs des sources citées sous une réponse. */
function extraireCitations(conteneur: Element, baseUrl: string): Citation[] {
  const citations: Citation[] = [];
  const vues = new Set<string>();

  for (const element of queryAll('chatCitations', conteneur)) {
    const titre =
      textePropre(element.textContent) ||
      textePropre(element.getAttribute('aria-label')) ||
      textePropre(element.getAttribute('title'));
    if (!titre) continue;

    const cible =
      element.tagName.toLowerCase() === 'a'
        ? element
        : queryFirst('chatCitationLink', element);
    const href = cible?.getAttribute('href') ?? null;
    const url = href ? urlAbsolue(href, baseUrl) : null;
    const cle = `${titre}|${url ?? ''}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    citations.push({ titre, url });
  }

  return citations;
}

function identifiant(element: Element, index: number): string {
  return element.getAttribute('data-turn-id') || element.id || `tour-${index + 1}`;
}

function construireTour(
  element: Element,
  question: Element | null,
  reponse: Element | null,
  index: number,
  baseUrl: string,
): ChatTour | null {
  const texteQuestion = textePropre(
    question ? (queryFirst('chatQuestionText', question)?.textContent ?? question.textContent) : null,
  );
  const reponseHtml = (reponse?.innerHTML ?? '').trim();
  if (!texteQuestion && !reponseHtml) return null;

  return {
    id: identifiant(element, index),
    question: texteQuestion,
    reponseHtml,
    citations: reponse ? extraireCitations(reponse, baseUrl) : [],
  };
}

/** Appariement des questions et réponses quand le fil est une liste plate. */
function extraireToursPlats(historique: Racine, baseUrl: string): ChatTour[] {
  const questions = queryAll('chatQuestion', historique);
  const reponses = queryAll('chatAnswer', historique);
  const tours: ChatTour[] = [];

  for (const [index, question] of questions.entries()) {
    const suivante = questions[index + 1] ?? null;
    const reponse =
      reponses.find(
        (candidat) => estAvant(question, candidat) && (!suivante || estAvant(candidat, suivante)),
      ) ?? null;
    const tour = construireTour(question, question, reponse, index, baseUrl);
    if (tour) tours.push(tour);
  }

  return tours;
}

/**
 * Lit le fil dans l'ordre d'affichage. `baseUrl` est fournie par l'appelant :
 * aucun accès à `window` ici, pour rester testable sur fixtures anonymisées.
 */
export function extraireChat(racine: Racine, baseUrl: string): ChatTour[] {
  const historique = queryFirst('chatHistory', racine) ?? racine;
  const groupes = queryAll('chatTurns', historique);
  const tours: ChatTour[] = [];

  for (const [index, groupe] of groupes.entries()) {
    const tour = construireTour(
      groupe,
      queryFirst('chatQuestion', groupe),
      queryFirst('chatAnswer', groupe),
      index,
      baseUrl,
    );
    if (tour) tours.push(tour);
  }

  return tours.length > 0 ? tours : extraireToursPlats(historique, baseUrl);
}
