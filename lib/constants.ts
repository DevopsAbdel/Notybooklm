/** Domaines NotebookLM autorisés comme cible d'import. */
export const DOMAINES_NOTEBOOKLM = ['notebooklm.google.com', 'notebook.google.com'] as const;

/** Motifs de correspondance des onglets NotebookLM. */
export const MATCHES_NOTEBOOKLM = DOMAINES_NOTEBOOKLM.map(
  (domaine) => `https://${domaine}/*`,
) as string[];

export const MATCHES_YOUTUBE = ['https://www.youtube.com/*'] as string[];

/** Préfixes d'URL qui ne peuvent pas être importés comme source web. */
export const PREFIXES_NON_IMPORTABLES = [
  'chrome://',
  'chrome-extension://',
  'about:',
  'file://',
  'edge://',
  'view-source:',
  'moz-extension://',
] as const;
