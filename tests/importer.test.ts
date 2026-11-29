import { afterEach, describe, expect, it, vi } from 'vitest';

import { DONNEES_KEY, FILE_KEY, PARAMETRES_DEFAUT, creerDonneesInitiales } from '~/lib/defaults';
import { appliquerResultat, delaiBackoff, demarrerBoucle } from '~/lib/importer';
import { annulerElement, creerElement, marquerElementEnCours } from '~/lib/queue';
import { creerFileVide } from '~/lib/storage';
import { fail, ok } from '~/types/messages';

import type { BusResult } from '~/types/messages';
import type { ImportQueue, Settings } from '~/types/models';

const REGLAGES_RAPIDES: Settings = {
  ...PARAMETRES_DEFAUT,
  importDelayMs: 0,
  jitterMs: 0,
  timeoutMs: 1_000,
};

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

function fileAvec(...elements: ReturnType<typeof creerElement>[]): ImportQueue {
  return { ...creerFileVide(), status: 'running', items: elements };
}

function creerEnvironnement() {
  const magasin: Record<string, unknown> = {};
  const etats: ImportQueue[] = [];

  const local = {
    get: vi.fn(async (cles: unknown): Promise<Record<string, unknown>> => {
      const noms =
        typeof cles === 'string'
          ? [cles]
          : Array.isArray(cles)
            ? cles.filter((cle): cle is string => typeof cle === 'string')
            : Object.keys(magasin);
      const extrait: Record<string, unknown> = {};
      for (const nom of noms) {
        if (nom in magasin) extrait[nom] = magasin[nom];
      }
      return extrait;
    }),
    set: vi.fn(async (valeurs: unknown): Promise<void> => {
      if (!estObjet(valeurs)) return;
      Object.assign(magasin, valeurs);
      const file = valeurs[FILE_KEY];
      if (file !== undefined) etats.push(file as ImportQueue);
    }),
  };

  const sendMessage = vi.fn(async (_tabId: number, message: unknown): Promise<unknown> => {
    if (estObjet(message) && message['type'] === 'CONTENT_PING') {
      return ok({ pong: true, script: 'notebooklm' as const });
    }
    const url = estObjet(message) && typeof message['url'] === 'string' ? message['url'] : '';
    return ok({ url });
  });

  vi.stubGlobal('chrome', {
    storage: { local },
    tabs: {
      get: vi.fn(async (tabId: number) => ({
        id: tabId,
        url: 'https://notebooklm.google.com/notebook/test',
      })),
      sendMessage,
    },
  });

  return { magasin, etats, local, sendMessage };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lib/importer — application du résultat', () => {
  it('transite running → success et libère l’élément courant', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);

    const resultat: BusResult<{ url: string }> = ok({ url: element.url });
    const applique = appliquerResultat(enCours, element.id, resultat, REGLAGES_RAPIDES);
    const final = applique.items[0];

    expect(final?.status).toBe('success');
    expect(final?.error).toBeNull();
    expect(final?.completedAt).not.toBeNull();
    expect(applique.currentId).toBeNull();
  });

  it('transite running → pending avec backoff lors d’une erreur retentable', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);
    const avant = Date.now();

    const resultat: BusResult<{ url: string }> = fail('TIMEOUT', 'Délai dépassé.');
    const applique = appliquerResultat(enCours, element.id, resultat, {
      ...REGLAGES_RAPIDES,
      importDelayMs: 100,
    });
    const final = applique.items[0];

    expect(final?.status).toBe('pending');
    expect(final?.attempts).toBe(1);
    expect(final?.error).toEqual({ code: 'TIMEOUT', message: 'Délai dépassé.' });
    expect(final?.nextAttemptAt).toBeGreaterThanOrEqual(avant + 100);
    expect(final?.completedAt).toBeNull();
  });

  it('transite running → failed après épuisement des tentatives', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);

    const resultat: BusResult<{ url: string }> = fail('NETWORK_OR_DOM_ERROR', 'Échec réseau.');
    const applique = appliquerResultat(enCours, element.id, resultat, {
      ...REGLAGES_RAPIDES,
      maxAttempts: 1,
    });
    const final = applique.items[0];

    expect(final?.status).toBe('failed');
    expect(final?.attempts).toBe(1);
    expect(final?.completedAt).not.toBeNull();
  });

  it('ne retente pas SESSION_EXPIRED', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);

    const resultat: BusResult<{ url: string }> = fail('SESSION_EXPIRED', 'Reconnectez-vous.');
    const applique = appliquerResultat(enCours, element.id, resultat, {
      ...REGLAGES_RAPIDES,
      maxAttempts: 5,
    });
    const final = applique.items[0];

    expect(final?.status).toBe('failed');
    expect(final?.attempts).toBe(1);
    expect(final?.error?.code).toBe('SESSION_EXPIRED');
  });

  it('préserve une annulation survenue pendant l’appel', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);
    const annule = annulerElement(enCours, element.id);

    const resultat: BusResult<{ url: string }> = ok({ url: element.url });
    const applique = appliquerResultat(annule, element.id, resultat, REGLAGES_RAPIDES);

    expect(applique).toBe(annule);
    expect(applique.items[0]?.status).toBe('cancelled');
  });
});

describe('lib/importer — backoff', () => {
  it('applique une progression exponentielle avec jitter, plafonnée à 60 s', () => {
    const random = vi.spyOn(Math, 'random');
    const reglages: Settings = {
      ...REGLAGES_RAPIDES,
      importDelayMs: 1_000,
      jitterMs: 500,
    };

    random.mockReturnValue(0);
    expect(delaiBackoff(1, reglages)).toBe(1_000);
    expect(delaiBackoff(3, reglages)).toBe(4_000);

    random.mockReturnValue(1);
    expect(delaiBackoff(10, { ...reglages, importDelayMs: 60_000 })).toBe(60_000);
  });
});

describe('lib/importer — boucle séquentielle', () => {
  it('écrit running avant ADD_SOURCE puis enregistre le succès', async () => {
    const env = creerEnvironnement();
    const element = creerElement('https://exemple.test/a');
    env.magasin[DONNEES_KEY] = {
      ...creerDonneesInitiales(),
      settings: REGLAGES_RAPIDES,
    };
    env.magasin[FILE_KEY] = {
      ...fileAvec(element),
      activeTabId: 7,
    };

    await demarrerBoucle();

    expect(env.etats.some((etat) => etat.items[0]?.status === 'running')).toBe(true);
    expect(env.sendMessage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ type: 'ADD_SOURCE', url: element.url }),
    );
    const final = env.magasin[FILE_KEY] as ImportQueue;
    expect(final.items[0]?.status).toBe('success');
    expect(final.items[0]?.attempts).toBe(0);
    expect(final.status).toBe('idle');
  });

  it('remonte la SelectorError même quand sa réponse dépasse le timeout réglé', async () => {
    const env = creerEnvironnement();
    const element = creerElement('https://exemple.test/a');
    env.magasin[DONNEES_KEY] = {
      ...creerDonneesInitiales(),
      settings: { ...REGLAGES_RAPIDES, maxAttempts: 1 },
    };
    env.magasin[FILE_KEY] = {
      ...fileAvec(element),
      activeTabId: 7,
    };

    env.sendMessage.mockImplementation(async (_tabId: number, message: unknown) => {
      if (estObjet(message) && message['type'] === 'CONTENT_PING') {
        return ok({ pong: true, script: 'notebooklm' as const });
      }
      await new Promise((resolve) => setTimeout(resolve, 1_100));
      return fail('SELECTOR_NOT_FOUND', 'Élément introuvable (clé : confirmAddSource)');
    });

    await demarrerBoucle();

    const final = env.magasin[FILE_KEY] as ImportQueue;
    expect(final.items[0]?.error?.code).toBe('SELECTOR_NOT_FOUND');
    expect(final.items[0]?.error?.message).toContain('confirmAddSource');
    expect(final.items[0]?.status).not.toBe('success');
  });

  it('ne remplace pas une annulation survenue pendant ADD_SOURCE', async () => {
    const env = creerEnvironnement();
    const element = creerElement('https://exemple.test/a');
    env.magasin[DONNEES_KEY] = {
      ...creerDonneesInitiales(),
      settings: REGLAGES_RAPIDES,
    };
    env.magasin[FILE_KEY] = {
      ...fileAvec(element),
      activeTabId: 7,
    };

    env.sendMessage.mockImplementation(async (_tabId: number, message: unknown) => {
      if (estObjet(message) && message['type'] === 'CONTENT_PING') {
        return ok({ pong: true, script: 'notebooklm' as const });
      }
      const courant = env.magasin[FILE_KEY] as ImportQueue;
      const annule = annulerElement(courant, element.id);
      await env.local.set({ [FILE_KEY]: annule });
      return ok({ url: element.url });
    });

    await demarrerBoucle();

    const final = env.magasin[FILE_KEY] as ImportQueue;
    expect(final.items[0]?.status).toBe('cancelled');
    expect(final.items[0]?.attempts).toBe(0);
    expect(final.status).toBe('idle');
  });
});
