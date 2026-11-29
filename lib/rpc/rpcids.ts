/**
 * Registre des `rpcid` NotebookLM.
 *
 * RÈGLE : ne jamais inventer un identifiant. Chaque valeur est capturée dans la
 * session connectée de l'utilisateur (Chrome DevTools MCP → Network →
 * `batchexecute`) puis documentée ici avec la date de capture. Tant qu'une
 * valeur est `null`, l'appel RPC correspondant échoue explicitement et le
 * repli DOM de `config/selectors.ts` reste la source utilisée.
 */
export interface CatalogueRpcIds {
  listNotebooks: string | null;
  listSources: string | null;
}

export const RPCIDS: CatalogueRpcIds = {
  listNotebooks: null,
  listSources: null,
};
