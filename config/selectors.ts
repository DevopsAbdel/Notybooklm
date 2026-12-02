/**
 * SOURCE UNIQUE des sélecteurs DOM de NotebookLM et YouTube.
 *
 * MAINTENANCE : quand l'interface de NotebookLM change, ne modifiez aucun
 * composant ni content script. Mettez à jour uniquement les listes `selectors`
 * ci-dessous, en plaçant en premier le sélecteur le plus stable :
 *   1. aria-label / role / attributs data-* ;
 *   2. texte visible (voir la mini-syntaxe ci-dessous) ;
 *   3. structure HTML générée (dernier recours).
 *
 * Mini-syntaxe acceptée par lib/dom.ts pour le texte visible :
 *   - `text=Mot exact`  -> texte normalisé strictement égal ;
 *   - `text~=contenu`  -> texte normalisé contenant la chaîne ;
 *   - `text^=début`    -> texte normalisé commençant par la chaîne.
 * Les autres entrées sont des sélecteurs CSS standards.
 *
 * Les erreurs de recherche portent toujours la clé du sélecteur concerné
 * (ex. `urlInput`) pour un diagnostic immédiat.
 */

export interface DefinitionSelecteur {
  /** Page concernée par le sélecteur. */
  page: 'notebooklm' | 'youtube' | 'web';
  /** Rôle fonctionnel de l'élément ciblé. */
  role: string;
  /** Liste ordonnée de sélecteurs de repli. */
  selectors: readonly string[];
}

export const SELECTEURS = {
  /** NotebookLM — bouton qui ouvre le panneau d'ajout de source. */
  addSourceButton: {
    page: 'notebooklm',
    role: 'Bouton « Ajouter une source »',
    selectors: [
      '[aria-label="Ajouter une source"]',
      '[aria-label*="Add source" i]',
      '[data-test-id="add-source"]',
      'text~=Ajouter une source',
      'text~=Add source',
    ],
  },
  /** NotebookLM — onglet « Sources » des carnets affichés en vue à onglets. */
  notebookSourcesTab: {
    page: 'notebooklm',
    role: 'Onglet « Sources »',
    selectors: [
      '[role="tab"][aria-controls*="source" i]',
      '[role="tab"][id*="source" i]',
    ],
  },
  /** NotebookLM — panneau modal d'ajout de source. */
  sourceDialog: {
    page: 'notebooklm',
    role: 'Dialogue d’ajout de source',
    selectors: [
      'add-sources-dialog',
      '[data-test-id="add-source-dialog"]',
      '[role="dialog"]:has(textarea[aria-label*="URL" i])',
      '[role="dialog"]',
    ],
  },
  /** NotebookLM — option « Sites Web / Website » dans le dialogue. */
  webSourceOption: {
    page: 'notebooklm',
    role: 'Option « Sites Web / Website »',
    selectors: [
      '[data-test-id="source-type-web"]',
      '[aria-label="Sites Web"]',
      '[aria-label="Website"]',
      'text=Sites Web',
      'text=Websites',
      'text=Site web',
      'text=Website',
    ],
  },
  /** NotebookLM — option YouTube quand le dialogue distingue les types. */
  youtubeSourceOption: {
    page: 'notebooklm',
    role: 'Option « YouTube »',
    selectors: [
      '[data-test-id="source-type-youtube"]',
      '[aria-label="YouTube"]',
      'text=YouTube',
    ],
  },
  /** NotebookLM — champ de saisie de l'URL de la source. */
  urlInput: {
    page: 'notebooklm',
    role: 'Champ de saisie de l’URL source',
    selectors: [
      'textarea[aria-label^="Saisissez des URL"]',
      'textarea[aria-label^="Enter URLs"]',
      'input[type="url"]',
      'input[placeholder*="URL" i]',
      'input[aria-label*="URL" i]',
      'textarea[aria-label*="URL" i]',
      '[role="textbox"][aria-label*="URL" i]',
    ],
  },
  /** NotebookLM — bouton de confirmation de l'ajout de source. */
  confirmAddSource: {
    page: 'notebooklm',
    role: 'Bouton de confirmation d’ajout de source',
    selectors: [
      'button~=Insérer',
      'button~=Insert',
      '[aria-label="Insérer"]',
      '[aria-label="Insert"]',
      '[aria-label="Ajouter"]',
      '[aria-label="Add"]',
      '[data-test-id="confirm-add-source"]',
      'button[type="submit"]',
      'text=Insérer',
      'text=Insert',
    ],
  },
    chatInput: {
    page: 'notebooklm',
    role: 'Champ de saisie du chat',
    selectors: [
      'div[contenteditable="true"][role="textbox"]',
      'textarea[aria-label*="prompt" i]',
      'textarea[aria-label*="message" i]',
      '[data-test-id="chat-input"]',
      'rich-textarea [contenteditable="true"]',
      'div[contenteditable="true"]',
      'textarea',
    ],
  },
  /** NotebookLM - bouton d'envoi du chat. */
  chatSendButton: {
    page: 'notebooklm',
    role: "Bouton d'envoi du chat",
    selectors: [
      'button[aria-label*="Envoyer" i]:not([disabled])',
      'button[aria-label*="Send" i]:not([disabled])',
      '[data-test-id="send-button"]',
      'button[type="submit"]:not([disabled])',
    ],
  },
  /** NotebookLM - champ d'instructions Studio (repli: chatInput). */
  studioInstructionsInput: {
    page: 'notebooklm',
    role: "Champ d'instructions Studio",
    selectors: [
      'textarea[aria-label*="instruction" i]',
      'textarea[aria-label*="personnaliser" i]',
      '[data-test-id="studio-instructions"] textarea',
      'textarea[placeholder*="instruction" i]',
    ],
  },
  /** NotebookLM - scripts inline portant les jetons de session Google. */
    sessionScripts: {
    page: 'notebooklm',
    role: 'Scripts inline contenant les jetons de session',
    selectors: ['script:not([src])', 'head script'],
  },
  /** NotebookLM — marqueur de session expirée / page de connexion. */
  sessionExpired: {
    page: 'notebooklm',
    role: 'Indicateur de session expirée',
    selectors: [
      '[aria-label*="Sign in" i]',
      '[data-test-id="signed-out"]',
      'text~=Session expirée',
      'text~=Sign in',
    ],
  },
  /** NotebookLM — marqueur indiquant que la page du carnet est chargée. */
  pageLoaded: {
    page: 'notebooklm',
    role: 'Conteneur principal d’un carnet chargé',
    selectors: ['[data-test-id="notebook-page"]', 'main', 'body'],
  },
  /** NotebookLM — fil de discussion du carnet (lecture seule). */
  chatHistory: {
    page: 'notebooklm',
    role: 'Fil de discussion du carnet',
    selectors: [
      '.chat-panel-content',
      '.chat-panel',
      '[data-test-id="chat-history"]',
      '[data-test-id="chat-messages"]',
      '[role="log"]:not(button)',
      '[aria-label*="conversation" i]:not(button):not(nb-icon-button)',
      '[aria-label*="discussion" i]:not(button):not(nb-icon-button)',
    ],
  },
  /** NotebookLM — paire question/réponse, quand le fil est regroupé. */
  chatTurns: {
    page: 'notebooklm',
    role: 'Tour question/réponse du fil',
    selectors: [
      '.chat-message-pair',
      '[data-test-id="chat-turn"]',
      '[data-test-id="chat-message-pair"]',
      'chat-message.individual-message',
      '[data-turn-id]',
      '[role="listitem"]:has([data-test-id="user-message"])',
    ],
  },
  /** NotebookLM — question de l’utilisateur (FR/EN). */
  chatQuestion: {
    page: 'notebooklm',
    role: 'Question de l’utilisateur dans le fil',
    selectors: [
      '.from-user-container',
      '.from-user-message-card-content',
      '[data-test-id="user-message"]',
      '[data-test-id="chat-question"]',
      '[data-author="user"]',
      '[aria-label*="question" i]:not(button):not(nb-icon-button)',
      '[aria-label*="Votre message" i]:not(button):not(nb-icon-button)',
      '[aria-label*="Your message" i]:not(button):not(nb-icon-button)',
    ],
  },
  /** NotebookLM — texte utile d’une question, sans le libellé du badge. */
  chatQuestionText: {
    page: 'notebooklm',
    role: 'Texte d’une question du fil',
    selectors: [
      '.from-user-container .message-text-content',
      '[data-test-id="question-text"]',
      '[aria-label*="question text" i]:not(button)',
      'p',
    ],
  },
  /** NotebookLM — réponse de l’assistant (FR/EN). */
  chatAnswer: {
    page: 'notebooklm',
    role: 'Réponse de l’assistant dans le fil',
    selectors: [
      '.to-user-container',
      '.to-user-message-card-content',
      '[data-test-id="assistant-message"]',
      '[data-test-id="chat-answer"]',
      '[data-author="assistant"]',
      '[aria-label*="answer" i]:not(button):not(nb-icon-button)',
      '[aria-label*="response" i]:not(button):not(nb-icon-button)',
      '[aria-label*="réponse" i]:not(button):not(nb-icon-button)',
    ],
  },
  /**
   * NotebookLM — source citée sous une réponse (FR/EN).
   * Aucune citation n'était présente dans les réponses observées le
   * 2026-11-29 : les sélecteurs génériques sont conservés tels quels.
   */
  chatCitations: {
    page: 'notebooklm',
    role: 'Source citée dans une réponse',
    selectors: [
      '[data-test-id="chat-citation"]',
      '[data-test-id="citation"]',
      '[aria-label*="source" i]',
      'a[href*="/source/"]',
    ],
  },
  /** NotebookLM — lien canonique d’une citation. */
  chatCitationLink: {
    page: 'notebooklm',
    role: 'Lien d’une source citée',
    selectors: ['a[href]', '[role="link"][href]'],
  },
  /** YouTube — éléments d'une liste de vidéos de playlist. */
  playlistItems: {
    page: 'youtube',
    role: 'Lignes de vidéos dans une playlist',
    selectors: [
      'ytd-playlist-video-renderer',
      'ytd-playlist-panel-video-renderer',
      '#video-list ytd-playlist-video-renderer',
    ],
  },
  /** YouTube — conteneur défilant de la playlist. */
  playlistScrollContainer: {
    page: 'youtube',
    role: 'Conteneur de défilement de la playlist',
    selectors: [
      'ytd-playlist-video-list-renderer #contents',
      '#scroll-container',
      'ytd-playlist-video-list-renderer',
      'ytd-app',
    ],
  },
  /** YouTube — lien canonique vers une vidéo. */
  playlistVideoLink: {
    page: 'youtube',
    role: 'Lien « watch?v=… » d’une vidéo de playlist',
    selectors: ['a#video-title[href*="watch?v="]', 'a[href*="watch?v="]'],
  },
  /** YouTube — titre d'une vidéo de playlist. */
  playlistVideoTitle: {
    page: 'youtube',
    role: 'Titre d’une vidéo de playlist',
    selectors: ['#video-title', 'yt-formatted-string#video-title', 'h3'],
  },
  /** YouTube — durée affichée d'une vidéo de playlist. */
  playlistDuration: {
    page: 'youtube',
    role: 'Durée d’une vidéo',
    selectors: [
      'ytd-thumbnail-overlay-time-status-renderer span',
      'span.video-time-status',
      '.video-time',
    ],
  },
  /** YouTube — titre de la playlist. */
  playlistTitle: {
    page: 'youtube',
    role: 'Titre de la playlist',
    selectors: ['yt-formatted-string#playlist-name', 'h1#playlist-name', 'h1'],
  },

  /** NotebookLM — page d'accueil : SECTION PERSONNELLE uniquement, jamais la sélection publique. */
  notebookHomeList: {
    page: 'notebooklm',
    role: 'Liste personnelle des carnets sur la page d’accueil',
    selectors: [
      '[data-test-id="my-notebooks"]',
      '.my-projects-container',
      '[aria-label*="Mes notebooks" i]',
    ],
  },
  /** NotebookLM — cartes de la liste personnelle (liens canoniques `/notebook/…`). */
  notebookCards: {
    page: 'notebooklm',
    role: 'Cartes des carnets personnels sur la page d’accueil',
    selectors: [
      '[data-test-id="notebook-list-item"] a[href*="/notebook/"]',
      '.my-projects-container a[href*="/notebook/"]',
      'a[href*="/notebook/"]',
    ],
  },
  /** NotebookLM — lien canonique à l'intérieur d'une carte de carnet. */
  notebookCardLink: {
    page: 'notebooklm',
    role: 'Lien canonique d’une carte de carnet',
    selectors: [
      '[data-test-id="notebook-list-item"] a[href*="/notebook/"]',
      'a[href*="/notebook/"]',
      '[role="link"][href*="/notebook/"]',
      'a[href*="/notebook"]',
    ],
  },
  /** NotebookLM — titre d'une carte de carnet. */
  notebookCardTitle: {
    page: 'notebooklm',
    role: 'Titre d’un carnet réel',
    selectors: [
      '[data-test-id="notebook-title"]',
      '[id$="-title"]',
      '.project-button-title',
      '[aria-label*="notebook title" i]',
      'h3',
      'h2',
      '[role="heading"]',
    ],
  },
  /** NotebookLM — badge de rôle Owner / Editor / Viewer d'un carnet. */
  notebookCardRole: {
    page: 'notebooklm',
    role: 'Rôle de l’utilisateur sur un carnet',
    selectors: [
      '[data-test-id="notebook-role"]',
      '[aria-label*="Owner" i]',
      '[aria-label*="Editor" i]',
      '[aria-label*="Viewer" i]',
      'text=Propriétaire',
      'text=Éditeur',
      'text=Lecteur',
      'text=Owner',
      'text=Editor',
      'text=Viewer',
    ],
  },
  /** NotebookLM — conteneur des sources d'un carnet ouvert. */
  notebookSourceList: {
    page: 'notebooklm',
    role: 'Liste des sources d’un carnet',
    selectors: [
      '[data-test-id="source-list"]',
      '[aria-label*="Sources" i]',
      'main ul',
      'main',
    ],
  },
  /** NotebookLM — éléments/lignes de sources d'un carnet. */
  sourceCards: {
    page: 'notebooklm',
    role: 'Lignes de sources dans un carnet',
    selectors: [
      '[data-test-id="source-item"]',
      '[data-test-id="source-list-item"]',
      '[role="listitem"]',
      'a[href^="http"]',
    ],
  },
  /** NotebookLM — lien d'une source. */
  sourceLink: {
    page: 'notebooklm',
    role: 'Lien d’une source du carnet',
    selectors: [
      'a[href^="http"]',
      '[data-test-id="source-url"]',
      '[aria-label*="source" i]',
    ],
  },
  /** NotebookLM — titre d'une source. */
  sourceTitle: {
    page: 'notebooklm',
    role: 'Titre d’une source du carnet',
    selectors: [
      '[data-test-id="source-title"]',
      '[aria-label*="source title" i]',
      'h3',
      'h4',
      '[role="heading"]',
    ],
  },

  /** Pages web ordinaires — liens à récupérer (sélecteurs passés au script injecté). */
  webPageLinks: {
    page: 'web',
    role: 'Liens d’une page web importable',
    selectors: [
      'main a[href^="http"]',
      'article a[href^="http"]',
      '[role="main"] a[href^="http"]',
      'a[href^="http"]',
    ],
  },
} as const satisfies Record<string, DefinitionSelecteur>;

export type SelecteurKey = keyof typeof SELECTEURS;
