import { afterEach, describe, expect, it, vi } from 'vitest';

import fixtureRlm1Ne from './fixtures/rpc/rLM1Ne.json';
import fixtureRbs0R from './fixtures/rpc/rBs0R.json';
import fixtureVfazjd from './fixtures/rpc/VfAZjd.json';

import { extraireJetons, sessionValide } from '~/lib/rpc/auth';
import { appelerRpc } from '~/lib/rpc/client';
import { decoderReponse, encoderRequete } from '~/lib/rpc/codec';
import {
  baseRpc,
  lireTexteSourceViaRpc,
  listerCarnetsViaRpc,
  listerSourcesViaRpc,
} from '~/lib/rpc/endpoints';
import { mapperCarnetsRpc, mapperSourcesRpc, mapperTexteSourceRpc } from '~/lib/rpc/mappers';
import { RPCIDS, RPCIDS_OBSERVES } from '~/lib/rpc/rpcids';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fixture(nom: 'rBs0R' | 'rLM1Ne' | 'VfAZjd'): unknown {
  if (nom === 'rBs0R') return fixtureRbs0R;
  if (nom === 'rLM1Ne') return fixtureRlm1Ne;
  return fixtureVfazjd;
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
  it('active les rpcid vérifiés et consigne les observations sans activer les autres', () => {
    expect(RPCIDS.listNotebooks).toBe('rBs0R');
    expect(RPCIDS.listSources).toBe('rLM1Ne');
    expect(RPCIDS.sourceText).toBe('VfAZjd');
    const observés = RPCIDS_OBSERVES.map((entree) => entree.id);
    expect(observés).toContain('rLM1Ne');
    expect(observés).toContain('VfAZjd');
    expect(observés).toContain('hPTbtc');
    expect(observés).toContain('khqZz');
    expect(observés).toContain('ub2Bae');
    expect(observés).toContain('izAoDd');
    expect(observés).not.toContain('rBs0R');
    expect(RPCIDS_OBSERVES.every((entree) => entree.capture === '2026-11-29')).toBe(true);
  });
});

describe('lib/rpc — mappers stricts', () => {
  it('mappe rBs0R avec le titre réel, le rôle effectif et le domaine de la session', () => {
    const carnets = mapperCarnetsRpc(fixture('rBs0R'), 'authuser-0', 'notebook.google.com');

    expect(carnets).toEqual([
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Carnet personnel de démonstration',
        url: 'https://notebook.google.com/notebook/11111111-1111-4111-8111-111111111111',
        role: 'owner',
        accountKey: 'authuser-0',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Carnet partagé de démonstration',
        url: 'https://notebook.google.com/notebook/22222222-2222-4222-8222-222222222222',
        role: 'editor',
        accountKey: 'authuser-0',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        title: 'Carnet en lecture seule de démonstration',
        url: 'https://notebook.google.com/notebook/33333333-3333-4333-8333-333333333333',
        role: 'viewer',
        accountKey: 'authuser-0',
      },
    ]);
    expect(mapperCarnetsRpc([['id', 'titre']])).toBeNull();
    expect(mapperCarnetsRpc(fixture('rBs0R'), 'default', 'exemple.test')).toBeNull();
  });

  it('ne transforme jamais un identifiant en titre et replie seulement un titre vide', () => {
    const ligne = (
      titre: string,
    ): unknown[] => [
      'notebooks/44444444-4444-4444-8444-444444444444',
      titre,
      '📄',
      [1, 0],
      [2, 0],
      [false, false, false, false],
      false,
      null,
      null,
      null,
      [1],
    ];
    const enveloppe = (lignes: unknown[][]): unknown => [
      ['wrb.fr', 'rBs0R', JSON.stringify([lignes]), null, null, null, 'generic'],
      ['di', 1],
      ['af.httprm', 1, 'reponse-fictive', 1],
    ];

    expect(mapperCarnetsRpc(enveloppe([ligne('')]))?.[0]?.title).toBe('Notebook sans titre');
    expect(mapperCarnetsRpc(enveloppe([ligne('Titre explicite')]))?.[0]?.title).toBe(
      'Titre explicite',
    );
    expect(mapperCarnetsRpc(enveloppe([ligne('')]))?.[0]?.id).toBe(
      '44444444-4444-4444-8444-444444444444',
    );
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

  it('mappe VfAZjd avec le texte, les extraits et les occurrences sans donnée réelle', () => {
    const texte = mapperTexteSourceRpc(fixture('VfAZjd'));

    expect(texte).toMatchObject({
      sourceId: '99999999-9999-4999-8999-999999999999',
      texte: 'Texte **anonymisé** de démonstration pour le mapper.',
    });
    expect(texte?.extraits).toEqual([
      { reference: 'ref-1', extrait: 'Extrait anonymisé un.' },
      { reference: 'ref-2', extrait: 'Extrait anonymisé deux.' },
    ]);
    expect(texte?.occurrences).toEqual([
      { reference: 'ref-1', nombre: 2 },
      { reference: 'ref-2', nombre: 1 },
    ]);
  });

  it('rejette une réponse VfAZjd dont la charge diffère de la capture validée', () => {
    const invalide = JSON.parse(JSON.stringify(fixture('VfAZjd'))) as unknown[];
    const premier = invalide[0];
    if (Array.isArray(premier) && typeof premier[2] === 'string') {
      premier[2] = '["texte sans structure validée"]';
    }
    expect(mapperTexteSourceRpc(invalide)).toBeNull();
    expect(mapperTexteSourceRpc({ id: 'x' })).toBeNull();
  });
});

describe('lib/rpc — client et endpoints', () => {
  it('appelle rBs0R avec la charge personnelle capturée et le bon domaine', async () => {
    const appels: Array<{ url: string; corps: URLSearchParams }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      appels.push({ url, corps: new URLSearchParams(String(options.body)) });
      return { ok: true, status: 200, text: async () => JSON.stringify(fixture('rBs0R')) };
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
          'rBs0R',
          JSON.stringify([
            [2, null, [1], [1, null, null, null, null, null, null, null, null, [1, 3]]],
            500,
            '',
            [
              [
                'name',
                'display_name',
                'emoji',
                'create_time',
                'last_viewed_time',
                'access_info',
                'is_owner',
                'effective_access.effective_role',
              ],
            ],
            'is_owner=true OR is_shared=true',
          ]),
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

  it('appelle VfAZjd avec l’identifiant de source capturé', async () => {
    const appels: Array<{ url: string; corps: URLSearchParams }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      appels.push({ url, corps: new URLSearchParams(String(options.body)) });
      return { ok: true, status: 200, text: async () => JSON.stringify(fixture('VfAZjd')) };
    }));

    const resultat = await lireTexteSourceViaRpc(
      jetons,
      '99999999-9999-4999-8999-999999999999',
      'carnet-1',
      'notebook.google.com',
    );
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.sourceId).toBe('99999999-9999-4999-8999-999999999999');
    expect(appels[0]?.url).toContain('source-path=%2Fnotebook%2Fcarnet-1');
    const requete: unknown = JSON.parse(appels[0]?.corps.get('f.req') ?? '[]');
    expect(requete).toEqual([
      [
        [
          'VfAZjd',
          JSON.stringify([
            '99999999-9999-4999-8999-999999999999',
            [2, null, [1], [1, null, null, null, null, null, null, null, null, null, [1, 3]]],
          ]),
          null,
          'generic',
        ],
      ],
    ]);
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
