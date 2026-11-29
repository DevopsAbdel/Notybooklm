/** Extraction des jetons de session Google, sans valeur codée en dur ni journalisation. */
import { COMPTE_LOCAL } from '~/lib/defaults';

export interface SessionTokens {
  snlm0e: string | null;
  fSid: string | null;
  bl: string | null;
  accountKey: string;
}

function premierJeton(
  sources: string | readonly string[],
  motifs: readonly RegExp[],
): string | null {
  const morceaux = typeof sources === 'string' ? [sources] : sources;
  for (const motif of motifs) {
    for (const morceau of morceaux) {
      const correspondance = motif.exec(morceau);
      if (correspondance?.[1]) return correspondance[1];
    }
  }
  return null;
}

/**
 * Extrait les jetons depuis la source HTML d'une page NotebookLM chargée.
 *
 * `SNlM0e` et `FdrFJe` sont dans les scripts inline. `bl` et `f.sid` ne figurent
 * pas dans le HTML : le content script fournit les URLs des requêtes
 * `batchexecute` déjà émises par la page (`performance.getEntriesByType`).
 * Le Service Worker ne touche jamais au DOM.
 */
export function extraireJetons(
  source: string,
  accountKey: string = COMPTE_LOCAL,
  urlsRessources: readonly string[] = [],
): SessionTokens {
  const morceaux: readonly string[] = [source, ...urlsRessources];
  return {
    snlm0e: premierJeton(morceaux, [/"SNlM0e"\s*:\s*"([^"]+)"/]),
    fSid: premierJeton(morceaux, [
      /"f\.sid"\s*:\s*"([^"]+)"/,
      /"FdrFJe"\s*:\s*"([^"]+)"/,
      /[?&]f\.sid=([^&"'\\]+)/,
    ]),
    bl: premierJeton(morceaux, [/"bl"\s*:\s*"([^"]+)"/, /[?&]bl=([^&"'\\]+)/]),
    accountKey,
  };
}

/** Une session n'est utilisable que si les trois jetons sont présents. */
export function sessionValide(tokens: SessionTokens): boolean {
  return Boolean(tokens.snlm0e && tokens.fSid && tokens.bl);
}
