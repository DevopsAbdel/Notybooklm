/** Client `batchexecute` : une seule requête par lot, timeout et validation stricte. */
import { t } from '~/lib/i18n';
import { estUrlNotebook } from '~/lib/urls';
import { fail, ok } from '~/types/messages';
import type { BusResult } from '~/types/messages';

import { sessionValide } from './auth';
import type { SessionTokens } from './auth';
import { decoderReponse, encoderRequete } from './codec';

const TAILLE_MAX_REPONSE = 5_000_000;
const TIMEOUT_DEFAUT = 15_000;

export interface AppelRpcOptions<T> {
  baseUrl: string;
  tokens: SessionTokens;
  rpcid: string | null;
  payload: unknown;
  mapper: (valeur: unknown) => T | null;
  /** Chemin de la page à l'origine de l'appel (`source-path` dans la capture). */
  sourcePath?: string;
  timeoutMs?: number;
}

export async function appelerRpc<T>(options: AppelRpcOptions<T>): Promise<BusResult<T>> {
  if (!options.rpcid) return fail('RPC_NOT_CONFIGURED', t.errors.rpcNotConfigured);
  if (!estUrlNotebook(options.baseUrl)) return fail('RPC_FORBIDDEN', t.errors.rpcForbidden);
  if (!sessionValide(options.tokens)) return fail('SESSION_EXPIRED', t.errors.rpcSessionMissing);

  const url = new URL(options.baseUrl);
  if (options.sourcePath) url.searchParams.set('source-path', options.sourcePath);

  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), options.timeoutMs ?? TIMEOUT_DEFAUT);

  try {
    const reponse = await fetch(url.href, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: encoderRequete(options.rpcid, options.payload, options.tokens.snlm0e),
      signal: controle.signal,
    });
    if (!reponse.ok) {
      return fail('RPC_HTTP_ERROR', `${t.errors.rpcInvalidResponse} (${reponse.status})`);
    }

    const texte = await reponse.text();
    if (texte.length > TAILLE_MAX_REPONSE) {
      return fail('RPC_TOO_LARGE', t.errors.rpcInvalidResponse);
    }

    const donnees = options.mapper(decoderReponse(texte));
    if (donnees === null) return fail('RPC_INVALID_RESPONSE', t.errors.rpcInvalidResponse);
    return ok(donnees);
  } catch (erreur) {
    if (erreur instanceof Error && erreur.name === 'AbortError') {
      return fail('TIMEOUT', t.errors.timeout);
    }
    return fail(
      'NETWORK_OR_DOM_ERROR',
      erreur instanceof Error ? erreur.message : t.errors.rpcInvalidResponse,
    );
  } finally {
    clearTimeout(minuteur);
  }
}
