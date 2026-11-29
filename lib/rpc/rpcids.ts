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
  /** Texte intégral d'une source, validé par `mapperTexteSourceRpc`. */
  sourceText: string | null;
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
  // Capturé et validé le 2026-11-29 : texte d'une source (voir mapper Zod strict).
  sourceText: 'VfAZjd',
};

export const RPCIDS_OBSERVES: readonly RpcidObserve[] = [
  {
    id: 'rLM1Ne',
    capture: '2026-11-29',
    observation:
      'Métadonnées des sources d’un carnet : titre/URL de la source, identifiant, dates de création et de modification. Actif pour listSources. Alimente le cache IndexedDB du Lot A.',
  },
  {
    id: 'VfAZjd',
    capture: '2026-11-29',
    observation:
      'Capturé de nouveau le 2026-11-29 : réponse = [[texte], [[référence, extrait], …], null, null, null, [[référence, occurrences], …]] + identifiant de source UUID. Mapper Zod 4 strict validé sur la capture réelle (texte 797 caractères, markdown conservé) ; activé comme RPCIDS.sourceText.',
  },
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
      'Revalidé le 2026-11-29 en FR et EN : réponse = un identifiant de conversation et deux horodatages ; aucun titre ni URL de source, aucun contenu texte. Confirmé comme localisateur de conversation (GET_LAST_CONVERSATION_ID), distinct de VfAZjd. Aucun rpcid de messages n’est activé : l’export du chat reste DOM-only via P3-5.',
  },
  {
    id: 'hT54vc',
    capture: '2026-11-29',
    observation:
      'Déclenché par l’écran Collections ; réponse de configuration utilisateur uniquement. Aucun autre rpcid de Collections n’est apparu lors de la capture de contrôle du 2026-11-29. Non activé.',
  },
  {
    id: 'EylDcb',
    capture: '2026-11-29',
    observation:
      'Observé en boucle sur une page de carnet ; réponse de statistiques d’utilisation. Le contenu texte d’une source est porté par VfAZjd, pas par EylDcb. Non activé.',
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
  {
    id: 'khqZz',
    capture: '2026-11-29',
    observation:
      'Observé sur une page de carnet contenant un tour de chat. La réponse est une structure imbriquée avec un texte long et des métadonnées de conversation, sans titre ni URL de source. Candidat au contenu des messages, non activé : l’export du chat reste DOM-only via P3-5.',
  },
];
