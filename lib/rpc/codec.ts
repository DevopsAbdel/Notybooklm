/** Encodage/décodage du format `f.req` utilisé par `batchexecute`. */

/**
 * Construit le corps d'une requête `batchexecute` pour un seul appel logique.
 * Le paramètre `at` reproduit le jeton `SNlM0e` envoyé par la page Google.
 */
export function encoderRequete(rpcid: string, payload: unknown, at?: string | null): string {
  // Capture live : f.req = [[[rpcid, payloadJSON, null, "generic"]]].
  const requete = [[[rpcid, JSON.stringify(payload), null, 'generic']]];
  const parametres = new URLSearchParams();
  parametres.set('f.req', JSON.stringify(requete));
  if (at) parametres.set('at', at);
  return parametres.toString();
}

/** Retire le préfixe anti-XSSI puis parse la charge utile JSON. */
export function decoderReponse(brut: string): unknown[] {
  const charge = brut.startsWith(")]}'") ? brut.slice(brut.indexOf('\n') + 1) : brut;
  const parse: unknown = JSON.parse(charge);
  return Array.isArray(parse) ? parse : [];
}
