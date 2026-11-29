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
  if (estSelecteurBoutonTexte(selecteur)) {
    return (
      element.tagName === 'BUTTON' &&
      normaliserTexte(element).includes(selecteur.slice('button~='.length))
    );
  }
  return false;
}

/** Préfixe `button~=` : cherche un bouton dont le texte contient la valeur. */
function estSelecteurBoutonTexte(selecteur: string): boolean {
  return selecteur.startsWith('button~=');
}

function estSelecteurTexte(selecteur: string): boolean {
  return (
    selecteur.startsWith('text=') ||
    selecteur.startsWith('text~=') ||
    selecteur.startsWith('text^=') ||
    estSelecteurBoutonTexte(selecteur)
  );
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

/** Attend qu'un élément existe et ne soit pas désactivé, sans perdre la clé du sélecteur. */
export function waitForEnabledElement(
  key: SelecteurKey,
  timeout = 10_000,
  racine: Racine = document,
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const estActif = (element: Element | null): boolean =>
      element !== null &&
      !(element instanceof HTMLButtonElement && element.disabled) &&
      element.getAttribute('aria-disabled') !== 'true';

    const existant = queryFirst(key, racine);
    if (estActif(existant)) {
      resolve(existant as Element);
      return;
    }

    const observers = new MutationObserver(() => {
      const trouve = queryFirst(key, racine);
      if (estActif(trouve)) {
        nettoyer();
        resolve(trouve as Element);
      }
    });

    const timer = setTimeout(() => {
      nettoyer();
      reject(new SelectorError(key, SELECTEURS[key].selectors, `élément désactivé après ${timeout} ms`));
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

/** Remonte au premier ancêtre réellement interactif (bouton, lien, role=button). */
function ancêtreInteractif(element: Element): Element {
  if (element.matches('button, a[href], [role="button"], [role="tab"], input, textarea')) {
    return element;
  }
  // `closest` inclut l'élément lui-même : un conteneur de dialogue peut être
  // élu par un sélecteur texte et ne doit jamais être cliqué à la place du bouton.
  const parent = element.parentElement;
  const ancetre = parent?.closest('button, a[href], [role="button"], [role="tab"], input, textarea');
  if (ancetre) return ancetre;
  // Un conteneur d'actions peut n'avoir que le bouton pour enfant.
  const descendant = Array.from(element.children).find((enfant) =>
    enfant.matches('button, a[href], [role="button"], [role="tab"], input, textarea'),
  );
  return descendant ?? element;
}

/** Clique sur un élément après l'avoir rendu visible et focusé. */
export function clickSafely(element: Element): void {
  const cible = ancêtreInteractif(element);
  const bouton = typeof HTMLButtonElement === 'undefined' ? null : HTMLButtonElement;
  if (bouton && cible instanceof bouton && cible.disabled) {
    throw new Error('clickSafely: bouton désactivé');
  }
  const html = typeof HTMLElement === 'undefined' ? null : HTMLElement;
  if (html && cible instanceof html) {
    cible.scrollIntoView({ block: 'center', behavior: 'auto' });
    // Ne pas focuser : déplacer le focus invalide la validation du champ quitté.
  }
  const natif = (cible as HTMLElement).click;
  if (typeof natif === 'function') {
    natif.call(cible);
    return;
  }
  cible.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  cible.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  cible.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
