/** Points d'entrée RPC. Le repli DOM reste disponible dans `lib/notebooks.ts`. */
import { t } from '~/lib/i18n';
import { fail } from '~/types/messages';
import type { BusResult } from '~/types/messages';
import type { RealNotebook, SourceRef } from '~/types/models';

import type { SessionTokens } from './auth';
import { appelerRpc } from './client';
import { mapperCarnetsRpc, mapperSourcesRpc } from './mappers';
import { RPCIDS } from './rpcids';

/**
 * Charge utile exacte capturée pour `rBs0R` sur la session live (2026-11-29) :
 * possédés et partagés, sans limite de pinned, avec le rôle effectif.
 */
const PAYLOAD_CARNETS: unknown[] = [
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
];

/** Charge utile exacte capturée pour `rLM1Ne` sur la session live. */
function payloadSources(notebookId: string): unknown[] {
  return [...PAYLOAD_CARNETS, null, notebookId, 20];
}

/** Le domaine RPC est celui de la session connectée, jamais une valeur codée en dur. */
export function baseRpc(domaine: string): string {
  return `https://${domaine}/_/LabsTailwindUi/data/batchexecute`;
}

export async function listerCarnetsViaRpc(
  tokens: SessionTokens,
  domaine: string,
): Promise<BusResult<RealNotebook[]>> {
  const rpcid = RPCIDS.listNotebooks;
  if (!rpcid) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);
  return appelerRpc({
    baseUrl: baseRpc(domaine),
    tokens,
    rpcid,
    payload: PAYLOAD_CARNETS,
    sourcePath: '/',
    mapper: (valeur) => mapperCarnetsRpc(valeur, tokens.accountKey, domaine),
  });
}

export async function listerSourcesViaRpc(
  tokens: SessionTokens,
  notebookId: string,
  domaine: string,
): Promise<BusResult<SourceRef[]>> {
  const rpcid = RPCIDS.listSources;
  if (!rpcid) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);
  return appelerRpc({
    baseUrl: baseRpc(domaine),
    tokens,
    rpcid,
    payload: payloadSources(notebookId),
    sourcePath: `/notebook/${encodeURIComponent(notebookId)}`,
    mapper: (valeur) => mapperSourcesRpc(valeur, notebookId, domaine),
  });
}
