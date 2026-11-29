/** Points d'entrée RPC. Le repli DOM reste disponible dans `lib/notebooks.ts`. */
import { t } from '~/lib/i18n';
import { fail } from '~/types/messages';
import type { BusResult } from '~/types/messages';
import type { RealNotebook, SourceRef } from '~/types/models';

import type { SessionTokens } from './auth';
import { appelerRpc } from './client';
import { mapperCarnetsRpc, mapperSourcesRpc } from './mappers';
import { RPCIDS } from './rpcids';

const BASE_RPC = 'https://notebooklm.google.com/_/LabsTailwindUi/data/batchexecute';

export async function listerCarnetsViaRpc(
  tokens: SessionTokens,
): Promise<BusResult<RealNotebook[]>> {
  const rpcid = RPCIDS.listNotebooks;
  if (!rpcid) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);
  return appelerRpc({
    baseUrl: BASE_RPC,
    tokens,
    rpcid,
    payload: [],
    mapper: (valeur) => mapperCarnetsRpc(valeur, tokens.accountKey),
  });
}

export async function listerSourcesViaRpc(
  tokens: SessionTokens,
  notebookId: string,
): Promise<BusResult<SourceRef[]>> {
  const rpcid = RPCIDS.listSources;
  if (!rpcid) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);
  return appelerRpc({
    baseUrl: BASE_RPC,
    tokens,
    rpcid,
    payload: [notebookId],
    mapper: mapperSourcesRpc,
  });
}
