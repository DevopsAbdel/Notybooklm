import { t } from './i18n';
import { notify } from './toast';

/** Capture les erreurs non gérées du Side Panel et les transforme en toast. */
export function installerGestionnaireErreurs(): void {
  window.addEventListener('error', (evenement) => {
    evenement.preventDefault();
    notify.error(evenement.message || t.common.unknownError);
  });

  window.addEventListener('unhandledrejection', (evenement) => {
    evenement.preventDefault();
    const raison: unknown = evenement.reason;
    notify.error(raison instanceof Error ? raison.message : t.common.unknownError);
  });
}
