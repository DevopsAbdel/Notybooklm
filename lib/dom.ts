import { SELECTEURS } from '~/config/selectors';
import type { SelecteurKey } from '~/config/selectors';

/** Erreur explicite : elle nomme toujours la clé du sélecteur concerné. */
export class SelectorError extends Error {
  public readonly key: SelecteurKey;
  public readonly selectors: string[];

  constructor(key: SelecteurKey, selectors: readonly string[], raison: string) {
    const liste = selectors.join(' | ');
    super(`Sélecteur « ${key} » : ${raison}. Tentés : ${liste}`);
    this.name = 'SelectorError';
    this.key = key;
    this.selectors = [...selectors];
  }
}

type Racine = ParentNode & Node;

function normaliserTexte(element: Element): string {
  return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function correspondAuTexte(selecteur: string, element: Element): boolean {
  const regles = [
    { prefixe: 'text~=', test: (texte: string, valeur: string) => texte.includes(valeur) },
    { prefixe: 'text^=', test: (texte: string, valeur: string) => texte.startsWith(valeur) },
    { prefixe: 'text=', test: (texte: string, valeur: string) => texte === valeur },
  ] as const;

  for (const regle of regles) {
    if (selecteur.startsWith(regle.prefixe)) {
      return regle.test(normaliserTexte(element), selecteur.slice(regle.prefixe.length));
    }
  }
  return false;
}

function estSelecteurTexte(selecteur: string): boolean {
  return selecteur.startsWith('text=') || selecteur.startsWith('text~=') || selecteur.startsWith('text^=');
}

/** Recherche le premier élément correspondant à une clé de sélecteur. */
export function queryFirst(key: SelecteurKey, racine: Racine = document): Element | null {
  const definition = SELECTEURS[key];
  for (const selecteur of definition.selectors) {
    try {
      if (estSelecteurTexte(selecteur)) {
        const elements = Array.from(racine.querySelectorAll('*'));
        const trouve = elements.find((element) => correspondAuTexte(selecteur, element));
        if (trouve) return trouve;
      } else {
        const trouve = racine.querySelector(selecteur);
        if (trouve) return trouve;
      }
    } catch {
      // Un sélecteur CSS obsolète ne doit pas empêcher d'essayer les suivants.
    }
  }
  return null;
}

/** Recherche tous les éléments correspondant à une clé de sélecteur. */
export function queryAll(key: SelecteurKey, racine: Racine = document): Element[] {
  const definition = SELECTEURS[key];
  for (const selecteur of definition.selectors) {
    try {
      if (estSelecteurTexte(selecteur)) {
        const elements = Array.from(racine.querySelectorAll('*')).filter((element) =>
          correspondAuTexte(selecteur, element),
        );
        if (elements.length > 0) return elements;
      } else {
        const elements = Array.from(racine.querySelectorAll(selecteur));
        if (elements.length > 0) return elements;
      }
    } catch {
      // On passe au sélecteur de repli suivant.
    }
  }
  return [];
}

/** Attend l'apparition d'un élément via MutationObserver. */
export function waitForElement(
  key: SelecteurKey,
  timeout = 10_000,
  racine: Racine = document,
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const existant = queryFirst(key, racine);
    if (existant) {
      resolve(existant);
      return;
    }

    const observers = new MutationObserver(() => {
      const trouve = queryFirst(key, racine);
      if (trouve) {
        nettoyer();
        resolve(trouve);
      }
    });

    const timer = setTimeout(() => {
      nettoyer();
      reject(new SelectorError(key, SELECTEURS[key].selectors, `délai de ${timeout} ms dépassé`));
    }, timeout);

    function nettoyer() {
      clearTimeout(timer);
      observers.disconnect();
    }

    observers.observe(racine, { childList: true, subtree: true, attributes: true });
  });
}

/** Attend la disparition d'un élément (utile pour la fermeture d'un dialogue). */
export function waitForRemoval(
  key: SelecteurKey,
  timeout = 10_000,
  racine: Racine = document,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!queryFirst(key, racine)) {
      resolve();
      return;
    }

    const observers = new MutationObserver(() => {
      if (!queryFirst(key, racine)) {
        nettoyer();
        resolve();
      }
    });

    const timer = setTimeout(() => {
      nettoyer();
      reject(new SelectorError(key, SELECTEURS[key].selectors, `élément toujours présent après ${timeout} ms`));
    }, timeout);

    function nettoyer() {
      clearTimeout(timer);
      observers.disconnect();
    }

    observers.observe(racine, { childList: true, subtree: true, attributes: true });
  });
}

/** Saisit du texte en déclenchant les événements attendus par React/Google. */
export function typeIntoField(element: Element, valeur: string): void {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const prototype =
      element instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
    if (setter) setter.call(element, valeur);
    else element.value = valeur;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  if (element instanceof HTMLElement && element.isContentEditable) {
    element.focus();
    element.textContent = valeur;
    element.dispatchEvent(new InputEvent('input', { bubbles: true, data: valeur }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  throw new Error('typeIntoField: élément non éditable');
}

/** Clique sur un élément après l'avoir rendu visible et focusé. */
export function clickSafely(element: Element): void {
  if (element instanceof HTMLButtonElement && element.disabled) {
    throw new Error('clickSafely: bouton désactivé');
  }
  if (element instanceof HTMLElement) {
    element.scrollIntoView({ block: 'center', behavior: 'auto' });
    element.focus({ preventScroll: true });
  }
  element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
