import { defineConfig } from 'wxt';

/**
 * Configuration WXT — Manifest V3 strict.
 * Les host permissions sont volontairement limitées aux deux domaines
 * NotebookLM et à YouTube ; aucune origine supplémentaire n'est ajoutée.
 */
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'NotebookLM Violet',
    short_name: 'NotebookLM',
    description:
      'Import en masse d’URLs, gestion locale des carnets et des prompts pour NotebookLM.',
    permissions: [
      'alarms',
      'storage',
      'tabs',
      'sidePanel',
      'scripting',
      'activeTab',
      'clipboardWrite',
      // IndexedDB uniquement : aucun appel réseau ni stockage de télémétrie.
      'unlimitedStorage',
    ],
    host_permissions: [
      'https://notebooklm.google.com/*',
      'https://notebook.google.com/*',
      'https://www.youtube.com/*',
    ],
    /**
     * Optionnelles et demandées par origine uniquement lorsqu'utilisateur
     * importe un sitemap ou un flux RSS/Atom situé sur un domaine arbitraire.
     */
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    action: {
      default_title: 'Ouvrir NotebookLM Violet',
      default_icon: {
        '16': '/icon/16.png',
        '32': '/icon/32.png',
        '48': '/icon/48.png',
      },
    },
    icons: {
      '16': '/icon/16.png',
      '32': '/icon/32.png',
      '48': '/icon/48.png',
      '96': '/icon/96.png',
      '128': '/icon/128.png',
    },
  },
});
