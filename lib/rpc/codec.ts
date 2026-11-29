/** Encodage/décodage du format `f.req` utilisé par `batchexecute`. */

/** Construit le corps d'une requête `batchexecute` pour un seul appel logique. */
export function encoderRequete(rpcid: string, payload: unknown): string {
  const requete = [[rpcid, JSON.stringify(payload), null, 'generic']];
  const parametres = new URLSearchParams();
  parametres.set('f.req', JSON.stringify(requete));
  return parametres.toString();
}

/** Retire le préfixe anti-XSSI puis parse la charge utile JSON. */
export function decoderReponse(brut: string): unknown[] {
  const charge = brut.startsWith(")]}'")
    ? brut.slice(brut.indexOf('\n') + 1)
    : brut;
  const parse: unknown = JSON.parse(charge);
  return Array.isArray(parse) ? parse : [];
}
