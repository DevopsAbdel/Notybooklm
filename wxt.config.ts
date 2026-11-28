import { defineConfig } from 'wxt';

/**
 * Configuration WXT — Manifest V3 strict.
 * Les host permissions sont volontairement limitées aux deux domaines
 * NotebookLM et à YouTube ; aucune origine supplémentaire n'est ajoutée.
 */
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'NotybookLM Violet',
    short_name: 'NotybookLM',
    description:
      'Import en masse d’URLs, gestion locale des carnets et des prompts pour NotebookLM.',
    permissions: [
      'storage',
      'tabs',
      'sidePanel',
      'scripting',
      'activeTab',
      'clipboardWrite',
    ],
    host_permissions: [
      'https://notebooklm.google.com/*',
      'https://notebook.google.com/*',
      'https://www.youtube.com/*',
    ],
    action: {
      default_title: 'Ouvrir NotybookLM Violet',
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
