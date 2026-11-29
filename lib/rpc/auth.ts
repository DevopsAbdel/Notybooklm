/** Extraction des jetons de session Google, sans valeur codée en dur ni journalisation. */
import { COMPTE_LOCAL } from '~/lib/defaults';

export interface SessionTokens {
  snlm0e: string | null;
  fSid: string | null;
  bl: string | null;
  accountKey: string;
}

function premierJeton(source: string, motifs: readonly RegExp[]): string | null {
  for (const motif of motifs) {
    const correspondance = motif.exec(source);
    if (correspondance?.[1]) return correspondance[1];
  }
  return null;
}

/**
 * Extrait les jetons depuis le HTML d'une page NotebookLM chargée.
 * Le content script fournit la source ; le Service Worker ne touche jamais au DOM.
 */
export function extraireJetons(source: string, accountKey: string = COMPTE_LOCAL): SessionTokens {
  return {
    snlm0e: premierJeton(source, [/"SNlM0e"\s*:\s*"([^"]+)"/]),
    fSid: premierJeton(source, [/"f\.sid"\s*:\s*"([^"]+)"/, /"FdrFJe"\s*:\s*"([^"]+)"/]),
    bl: premierJeton(source, [/"bl"\s*:\s*"([^"]+)"/]),
    accountKey,
  };
}

/** Une session n'est utilisable que si les trois jetons sont présents. */
export function sessionValide(tokens: SessionTokens): boolean {
  return Boolean(tokens.snlm0e && tokens.fSid && tokens.bl);
}
