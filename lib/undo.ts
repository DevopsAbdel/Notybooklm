/** Pile Undo locale : snapshots en mémoire, jamais persistés. */
export class PileUndo<T> {
  private readonly etats: T[] = [];

  constructor(private readonly limite = 20) {}

  get profondeur(): number {
    return this.etats.length;
  }

  enregistrer(etat: T): void {
    this.etats.push(cloner(etat));
    if (this.etats.length > this.limite) this.etats.shift();
  }

  annuler(): T | null {
    const etat = this.etats.pop();
    return etat === undefined ? null : cloner(etat);
  }

  vider(): void {
    this.etats.length = 0;
  }
}

function cloner<T>(valeur: T): T {
  return JSON.parse(JSON.stringify(valeur)) as T;
}

/**
 * Vrai pour un champ texte ou contenteditable. La vérification est structurelle
 * afin de rester testable dans l'environnement Vitest `node`.
 */
export function estChampTexte(cible: unknown): boolean {
  if (typeof cible !== 'object' || cible === null) return false;
  const element = cible as { tagName?: unknown; isContentEditable?: unknown };
  const balise = typeof element.tagName === 'string' ? element.tagName.toUpperCase() : '';
  return balise === 'INPUT' || balise === 'TEXTAREA' || element.isContentEditable === true;
}
