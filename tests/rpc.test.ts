import { afterEach, describe, expect, it, vi } from 'vitest';

import fixtureRlm1Ne from './fixtures/rpc/rLM1Ne.json';
import fixtureUb2Bae from './fixtures/rpc/ub2Bae.json';

import { extraireJetons, sessionValide } from '~/lib/rpc/auth';
import { appelerRpc } from '~/lib/rpc/client';
import { decoderReponse, encoderRequete } from '~/lib/rpc/codec';
import { baseRpc, listerCarnetsViaRpc, listerSourcesViaRpc } from '~/lib/rpc/endpoints';
import { mapperCarnetsRpc, mapperSourcesRpc } from '~/lib/rpc/mappers';
import { RPCIDS, RPCIDS_OBSERVES } from '~/lib/rpc/rpcids';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(nom: 'ub2Bae' | 'rLM1Ne'): unknown {
  return nom === 'ub2Bae' ? fixtureUb2Bae : fixtureRlm1Ne;
}

const jetons = {
  snlm0e: 'jeton-a',
  fSid: 'jeton-b',
  bl: 'jeton-c',
  accountKey: 'authuser-0',
};

describe('lib/rpc — codec', () => {
  it('encode un f.req avec le rpcid, la charge et le jeton at', () => {
    const corps = encoderRequete('rpcidExemple', { value: 1 }, 'jeton-a');
    const parametres = new URLSearchParams(corps);

    expect(parametres.get('f.req')).toBe(
      JSON.stringify([[['rpcidExemple', '{"value":1}', null, 'generic']]]),
    );
    expect(parametres.get('at')).toBe('jeton-a');
    expect(new URLSearchParams(encoderRequete('x', [])).has('at')).toBe(false);
  });

  it('décod une réponse préfixée et rejette un JSON non tableau', () => {
    expect(decoderReponse(")]}'\n[[1,2],3]")).toEqual([[1, 2], 3]);
    expect(decoderReponse('{"a":1}')).toEqual([]);
  });
});

describe('lib/rpc — session', () => {
  it('extrait les jetons du HTML et des URLs de ressources sans valeur codée en dur', () => {
    const resultat = extraireJetons(
      '{"SNlM0e":"jeton-a","FdrFJe":"jeton-b"}',
      'authuser-2',
      ['https://notebook.google.com/_/LabsTailwindUi/data/batchexecute?bl=jeton-c&f.sid=jeton-d'],
    );

    expect(resultat).toEqual({
      snlm0e: 'jeton-a',
      fSid: 'jeton-b',
      bl: 'jeton-c',
      accountKey: 'authuser-2',
    });
    expect(sessionValide(resultat)).toBe(true);
    expect(sessionValide(extraireJetons('{}'))).toBe(false);
  });

  it('extrait f.sid uniquement depuis les URLs quand le HTML ne le contient pas', () => {
    const resultat = extraireJetons('{"SNlM0e":"a"}', 'default', [
      'https://notebook.google.com/_/batchexecute?f.sid=123&bl=build-1',
    ]);
    expect(resultat.fSid).toBe('123');
    expect(resultat.bl).toBe('build-1');
  });
});

describe('lib/rpc — registre', () => {
  it('n’active que des rpcid capturés et consigne les autres sans les activer', () => {
    expect(RPCIDS.listNotebooks).toBe('ub2Bae');
    expect(RPCIDS.listSources).toBe('rLM1Ne');
    const observés = RPCIDS_OBSERVES.map((entree) => entree.id);
    expect(observés).toContain('hPTbtc');
    expect(observés).not.toContain('ub2Bae');
    expect(RPCIDS_OBSERVES.every((entree) => entree.capture === '2026-11-29')).toBe(true);
  });
});

describe('lib/rpc — mappers stricts', () => {
  it('mappe ub2Bae avec titre, identifiant, rôle et domaine de la session', () => {
    const carnets = mapperCarnetsRpc(fixture('ub2Bae'), 'authuser-0', 'notebook.google.com');

    expect(carnets).toEqual([
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Carnet de démonstration A',
        url: 'https://notebook.google.com/notebook/11111111-1111-4111-8111-111111111111',
        role: 'owner',
        accountKey: 'authuser-0',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Carnet de démonstration B',
        url: 'https://notebook.google.com/notebook/22222222-2222-4222-8222-222222222222',
        role: 'viewer',
        accountKey: 'authuser-0',
      },
    ]);
    expect(mapperCarnetsRpc([['id', 'titre']])).toBeNull();
    expect(mapperCarnetsRpc(fixture('ub2Bae'), 'default', 'exemple.test')).toBeNull();
  });

  it('mappe rLM1Ne sans inventer d’URL d’origine', () => {
    const sources = mapperSourcesRpc(
      fixture('rLM1Ne'),
      '11111111-1111-4111-8111-111111111111',
      'notebook.google.com',
    );

    expect(sources).toHaveLength(2);
    expect(sources?.[0]).toMatchObject({
      id: 'source-111',
      title: 'Article de démonstration',
      kind: 'unknown',
      url: expect.stringContaining('sourceId=source-111'),
    });
    expect(sources?.[1]?.kind).toBe('pdf');
    expect(mapperSourcesRpc({ id: 'x' }, 'abc')).toBeNull();
  });
});

describe('lib/rpc — client et endpoints', () => {
  it('appelle ub2Bae avec la charge capturée et le bon domaine', async () => {
    const appels: Array<{ url: string; corps: URLSearchParams }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      appels.push({ url, corps: new URLSearchParams(String(options.body)) });
      return { ok: true, status: 200, text: async () => JSON.stringify(fixture('ub2Bae')) };
    }));

    const resultat = await listerCarnetsViaRpc(jetons, 'notebook.google.com');
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data[0]?.role).toBe('owner');
    expect(appels[0]?.url).toContain('source-path=%2F');
    expect(appels[0]?.corps.get('at')).toBe('jeton-a');
    const requete: unknown = JSON.parse(appels[0]?.corps.get('f.req') ?? '[]');
    expect(requete).toEqual([
      [
        [
          'ub2Bae',
          JSON.stringify([[2, null, [1], [1, null, null, null, null, null, null, null, null, [1, 3]]]]),
          null,
          'generic',
        ],
      ],
    ]);
  });

  it('appelle rLM1Ne avec l’identifiant du carnet', async () => {
    const corps: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
      corps.push(String(options.body));
      return { ok: true, status: 200, text: async () => JSON.stringify(fixture('rLM1Ne')) };
    }));

    const resultat = await listerSourcesViaRpc(jetons, 'carnet-1', 'notebooklm.google.com');
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data).toHaveLength(2);
    const parametres = new URLSearchParams(corps[0] ?? '');
    const requete: unknown[] = JSON.parse(parametres.get('f.req') ?? '[]');
    const premier = requete[0];
    expect(Array.isArray(premier)).toBe(true);
    if (!Array.isArray(premier)) return;
    const appel = premier[0];
    expect(Array.isArray(appel)).toBe(true);
    if (!Array.isArray(appel)) return;
    expect(appel[0]).toBe('rLM1Ne');
    expect(String(appel[1])).toContain('carnet-1');
    expect(baseRpc('notebook.google.com')).toBe(
      'https://notebook.google.com/_/LabsTailwindUi/data/batchexecute',
    );
  });

  it('laisse le repli DOM prendre le relais quand le RPC échoue', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('réseau indisponible');
    }));
    const resultat = await listerCarnetsViaRpc(jetons, 'notebook.google.com');
    expect(resultat.ok).toBe(false);
    if (!resultat.ok) expect(resultat.error.code).toBe('NETWORK_OR_DOM_ERROR');
  });

  it('refuse une origine hors NotebookLM et une session incomplète', async () => {
    const base = { rpcid: 'rpcidExemple', payload: [], mapper: mapperCarnetsRpc };
    const horsDomaine = await appelerRpc({
      ...base,
      baseUrl: 'https://exemple.test/batchexecute',
      tokens: jetons,
    });
    expect(horsDomaine.ok).toBe(false);
    if (!horsDomaine.ok) expect(horsDomaine.error.code).toBe('RPC_FORBIDDEN');

    const sansSession = await appelerRpc({
      ...base,
      baseUrl: 'https://notebooklm.google.com/_/batchexecute',
      tokens: { ...jetons, snlm0e: null, fSid: null, bl: null },
    });
    expect(sansSession.ok).toBe(false);
    if (!sansSession.ok) expect(sansSession.error.code).toBe('SESSION_EXPIRED');
  });
});
