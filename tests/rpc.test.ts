import { afterEach, describe, expect, it, vi } from 'vitest';

import { extraireJetons, sessionValide } from '~/lib/rpc/auth';
import { appelerRpc } from '~/lib/rpc/client';
import { decoderReponse, encoderRequete } from '~/lib/rpc/codec';
import { listerCarnetsViaRpc } from '~/lib/rpc/endpoints';
import { mapperCarnetsRpc, mapperSourcesRpc } from '~/lib/rpc/mappers';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('lib/rpc — codec', () => {
  it('encode un f.req avec le rpcid et la charge sérialisée', () => {
    const corps = encoderRequete('rpcidExemple', { value: 1 });
    const parametres = new URLSearchParams(corps);

    expect(parametres.get('f.req')).toBe(
      JSON.stringify([['rpcidExemple', '{"value":1}', null, 'generic']]),
    );
  });

  it('décod une réponse préfixée et rejette un JSON non tableau', () => {
    expect(decoderReponse(")]}'\n[[1,2],3]")).toEqual([[1, 2], 3]);
    expect(decoderReponse('{"a":1}')).toEqual([]);
  });
});

describe('lib/rpc — session', () => {
  it('extrait les jetons sans valeur codée en dur', () => {
    const jetons = extraireJetons(
      '{"SNlM0e":"jeton-a","FdrFJe":"jeton-b","bl":"jeton-c"}',
      'authuser-2',
    );

    expect(jetons).toEqual({
      snlm0e: 'jeton-a',
      fSid: 'jeton-b',
      bl: 'jeton-c',
      accountKey: 'authuser-2',
    });
    expect(sessionValide(jetons)).toBe(true);
    expect(sessionValide(extraireJetons('{}'))).toBe(false);
  });
});

describe('lib/rpc — mappers', () => {
  it('mappe des carnets valides et refuse une forme inattendue', () => {
    const carnets = mapperCarnetsRpc([['abc', 'Mon carnet']], 'authuser-0');

    expect(carnets).toEqual([
      {
        id: 'abc',
        title: 'Mon carnet',
        url: 'https://notebooklm.google.com/notebook/abc',
        role: 'unknown',
        accountKey: 'authuser-0',
      },
    ]);
    expect(mapperCarnetsRpc({ id: 'abc' })).toBeNull();
  });

  it('mappe les sources et déduit leur nature', () => {
    const sources = mapperSourcesRpc([
      ['https://exemple.test/doc.pdf', 'PDF'],
      ['https://www.youtube.com/watch?v=abc', 'Vidéo'],
    ]);

    expect(sources?.map((source) => source.kind)).toEqual(['pdf', 'video']);
    expect(mapperSourcesRpc([['pas-une-url', 'Titre']])).toEqual([]);
  });
});

describe('lib/rpc — client', () => {
  it('refuse un appel sans rpcid capturé', async () => {
    const resultat = await listerCarnetsViaRpc({
      snlm0e: 'a',
      fSid: 'b',
      bl: 'c',
      accountKey: 'default',
    });

    expect(resultat.ok).toBe(false);
    if (!resultat.ok) expect(resultat.error.code).toBe('RPC_NOT_CONFIGURED');
  });

  it('refuse une origine hors NotebookLM et une session incomplète', async () => {
    const base = {
      rpcid: 'rpcidExemple',
      payload: [],
      mapper: mapperCarnetsRpc,
    };

    const horsDomaine = await appelerRpc({
      ...base,
      baseUrl: 'https://exemple.test/batchexecute',
      tokens: { snlm0e: 'a', fSid: 'b', bl: 'c', accountKey: 'default' },
    });
    expect(horsDomaine.ok).toBe(false);
    if (!horsDomaine.ok) expect(horsDomaine.error.code).toBe('RPC_FORBIDDEN');

    const sansSession = await appelerRpc({
      ...base,
      baseUrl: 'https://notebooklm.google.com/_/batchexecute',
      tokens: { snlm0e: null, fSid: null, bl: null, accountKey: 'default' },
    });
    expect(sansSession.ok).toBe(false);
    if (!sansSession.ok) expect(sansSession.error.code).toBe('SESSION_EXPIRED');
  });
});
