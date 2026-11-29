import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  carnetsObsolescents,
  domaineSession,
  estAccueilNotebook,
  estSessionNotebook,
  libelleBadgeCarnet,
  listerCarnetsReels,
} from '~/lib/notebooks';
import { activerOngletDashboard } from '~/lib/tabs';

import type { Notebook, RealNotebook, TabInfo } from '~/types/models';

function onglet(url: string, id = 7): chrome.tabs.Tab {
  return {
    id,
    url,
    title: 'Notebook',
    favIconUrl: undefined,
    active: true,
    pinned: false,
    highlighted: true,
    selected: true,
    frozen: false,
    discarded: false,
    autoDiscardable: true,
    incognito: false,
    index: 0,
    windowId: 1,
    groupId: -1,
    status: 'complete',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lib/notebooks — détection de session', () => {
  it('traite les deux domaines et les pages de carnet comme une session connectée', () => {
    for (const url of [
      'https://notebook.google.com/',
      'https://notebook.google.com/?pli=1',
      'https://notebook.google.com/notebook/1111',
      'https://notebooklm.google.com/notebook/2222',
    ]) {
      expect(estSessionNotebook(url)).toBe(true);
    }
    expect(estAccueilNotebook('https://notebook.google.com/notebook/1111')).toBe(false);
    expect(estAccueilNotebook('https://notebooklm.google.com/')).toBe(true);
    expect(estSessionNotebook('https://exemple.test/notebook/1111')).toBe(false);
  });

  it('retient le domaine d’un onglet déjà ouvert', () => {
    const onglets: TabInfo[] = [
      { tabId: 1, title: '', url: 'https://notebooklm.google.com/notebook/1', favIconUrl: null },
    ];
    expect(domaineSession(onglets)).toBe('notebooklm.google.com');
    expect(domaineSession([])).toBe('notebooklm.google.com');
  });

  it('lit les carnets depuis un onglet /notebook/<id> sans renvoyer NO_HOME_TAB', async () => {
    const messages: string[] = [];
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [onglet('https://notebook.google.com/notebook/abc')]),
        sendMessage: vi.fn(async (_tabId: number, message: { type: string }) => {
          messages.push(message.type);
          if (message.type === 'CONTENT_PING') {
            return { ok: true, data: { pong: true, script: 'notebooklm' } };
          }
          return {
            ok: true,
            data: {
              carnets: [
                {
                  id: 'abc',
                  title: 'Carnet fictif',
                  url: 'https://notebook.google.com/notebook/abc',
                  role: 'owner',
                  accountKey: 'default',
                },
              ],
              session: { connecte: true, domaine: 'notebook.google.com', mode: 'rpc' },
            },
          };
        }),
      },
    });

    const resultat = await listerCarnetsReels(false);
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.session).toEqual({
      connecte: true,
      domaine: 'notebook.google.com',
      mode: 'rpc',
    });
    expect(resultat.data.carnets).toHaveLength(1);
    expect(messages).toEqual(['CONTENT_PING', 'CONTENT_LIST_NOTEBOOKS']);
  });
});

describe('lib/notebooks — purge et badge unique', () => {
  function fiche(
    id: string,
    url: string,
    options: { syncedAt?: number | null; notebookId?: string | null; role?: Notebook['role'] } = {},
  ): Notebook {
    return {
      id,
      title: 'Carnet de démonstration',
      url,
      folderId: null,
      tagIds: [],
      notes: '',
      createdAt: 1,
      updatedAt: 1,
      notebookId: options.notebookId ?? null,
      role: options.role ?? 'unknown',
      syncedAt: options.syncedAt ?? null,
      accountKey: 'default',
    };
  }

  const reel: RealNotebook = {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Carnet réel de démonstration',
    url: 'https://notebook.google.com/notebook/11111111-1111-4111-8111-111111111111',
    role: 'owner',
    accountKey: 'default',
  };

  it('purge seulement les fiches synchronisées absentes des vrais carnets', () => {
    const fiches = [
      fiche('fausse-1', 'https://notebook.google.com/notebook/aaaa', {
        syncedAt: 2,
        notebookId: 'aaaa',
      }),
      fiche('fausse-2', 'https://notebook.google.com/notebook/bbbb', {
        syncedAt: 3,
        notebookId: 'bbbb',
      }),
      fiche('manuelle', 'https://notebook.google.com/notebook/cccc'),
      fiche('reelle', reel.url, { syncedAt: 4, notebookId: reel.id, role: 'owner' }),
    ];

    expect(carnetsObsolescents(fiches, [reel])).toEqual(['fausse-1', 'fausse-2']);
  });

  it('n’affiche qu’un seul badge cohérent par carte', () => {
    expect(libelleBadgeCarnet({ syncedAt: null, role: 'unknown' })).toBe('Fiche locale');
    expect(libelleBadgeCarnet({ syncedAt: 10, role: 'unknown' })).toBe('Synchronisé');
    expect(libelleBadgeCarnet({ syncedAt: 10, role: 'viewer' })).toBe('Lecteur');
  });
});

describe('lib/tabs — Dashboard unique', () => {
  it('active et focus un Dashboard déjà ouvert', async () => {
    const update = vi.fn(async () => onglet('chrome-extension://abc/dashboard.html'));
    const focus = vi.fn(async () => undefined);
    vi.stubGlobal('chrome', {
      tabs: {
        query: vi.fn(async () => [onglet('chrome-extension://abc/dashboard.html', 42)]),
        update,
      },
      windows: { WINDOW_ID_NONE: -1, update: focus },
    });

    const resultat = await activerOngletDashboard('chrome-extension://abc/dashboard.html');
    expect(resultat?.tabId).toBe(42);
    expect(update).toHaveBeenCalledWith(42, { active: true });
    expect(focus).toHaveBeenCalledWith(1, { focused: true });
  });

  it('ne fait rien si aucun Dashboard n’est ouvert', async () => {
    const update = vi.fn(async () => onglet(''));
    vi.stubGlobal('chrome', {
      tabs: { query: vi.fn(async () => []), update },
      windows: { WINDOW_ID_NONE: -1, update: vi.fn(async () => undefined) },
    });
    expect(await activerOngletDashboard('chrome-extension://abc/dashboard.html')).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
