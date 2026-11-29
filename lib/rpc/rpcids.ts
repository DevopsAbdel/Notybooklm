/**
 * Registre des `rpcid` NotebookLM.
 *
 * RÈGLE : ne jamais inventer un identifiant. Chaque valeur est capturée dans la
 * session connectée de l'utilisateur (Chrome DevTools → Network →
 * `batchexecute`) puis documentée ici avec la date de capture. Tant qu'une
 * valeur est `null`, l'appel RPC correspondant échoue explicitement et le
 * repli DOM de `config/selectors.ts` reste la source utilisée.
 *
 * Les identifiants consignés dans `RPCIDS_OBSERVES` sont réels mais leur
 * sémantique n'est pas exploitée : ils ne sont PAS activés.
 */
export interface CatalogueRpcIds {
  listNotebooks: string | null;
  listSources: string | null;
}

export interface RpcidObserve {
  /** Identifiant capturé, jamais deviné. */
  id: string;
  /** Date de la capture, au format AAAA-MM-JJ. */
  capture: '2026-11-29';
  /** Ce qui a été observé, sans donnée utilisateur. */
  observation: string;
}

export const RPCIDS: CatalogueRpcIds = {
  // Capturé sur notebook.google.com : liste personnelle (possédés + partagés).
  listNotebooks: 'rBs0R',
  // Capturé sur notebook.google.com : détail d'un carnet et de ses sources.
  listSources: 'rLM1Ne',
};

export const RPCIDS_OBSERVES: readonly RpcidObserve[] = [
  {
    id: 'ub2Bae',
    capture: '2026-11-29',
    observation:
      'Liste « Sélection de notebooks » : 42 carnets publics/featured, titre en [0] et identifiant en [2]. Ne contient pas les carnets personnels. Non activé.',
  },
  {
    id: 'izAoDd',
    capture: '2026-11-29',
    observation:
      'Ajout de source par URL (f.req : [[[URL]], notebookId, ...]). Consigné pour diagnostic ; l’ajout reste automatisé par le DOM afin de préserver la session et les événements Google. Non activé.',
  },
  {
    id: 'hPTbtc',
    capture: '2026-11-29',
    observation:
      'Réponse = un identifiant de conversation et deux horodatages ; aucun titre ni URL de source. Documenté comme GET_LAST_CONVERSATION_ID. Non activé comme source.',
  },
  {
    id: 'hT54vc',
    capture: '2026-11-29',
    observation:
      'Déclenché par l’écran Collections ; réponse de configuration utilisateur uniquement. Non activé.',
  },
  {
    id: 'EylDcb',
    capture: '2026-11-29',
    observation:
      'Observé en boucle sur une page de carnet, réponse texte courte. Contenu texte d’une source non confirmé. Non activé.',
  },
  {
    id: 'ozz5Z',
    capture: '2026-11-29',
    observation: 'Appel réseau observé sur l’accueil et les pages de carnet. Non activé.',
  },
  {
    id: 'I3xc3c',
    capture: '2026-11-29',
    observation: 'Appel réseau observé au chargement d’un carnet (libellés). Non activé.',
  },
  {
    id: 'ZwVcOc',
    capture: '2026-11-29',
    observation: 'Appel réseau observé au chargement (paramètres utilisateur). Non activé.',
  },
];
