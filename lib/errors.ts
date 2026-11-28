import { SelectorError } from './dom';
import { t } from './i18n';

import type { BusError } from '~/types/messages';

export class ExtensionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ExtensionError';
  }
}

/** Convertit toute erreur interne en erreur de bus lisible et typée. */
export function enErreurBus(erreur: unknown): BusError {
  if (erreur instanceof ExtensionError) {
    return { code: erreur.code, message: erreur.message };
  }
  if (erreur instanceof SelectorError) {
    return {
      code: 'SELECTOR_NOT_FOUND',
      message: `${t.errors.selectorNotFound} (clé : ${erreur.key})`,
    };
  }
  if (erreur instanceof Error) {
    if (/timeout|délai|expir/i.test(erreur.message)) {
      return { code: 'TIMEOUT', message: erreur.message };
    }
    return { code: 'UNKNOWN', message: erreur.message };
  }
  return { code: 'UNKNOWN', message: t.common.unknownError };
}
