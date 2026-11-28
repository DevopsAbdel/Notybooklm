import Icon from './Icon';

import { useToastStore } from '~/lib/toast';

const couleurs = {
  success: 'border-succes/40 bg-succes/10 text-succes',
  error: 'border-erreur/40 bg-erreur/10 text-erreur',
  warning: 'border-avertissement/40 bg-avertissement/10 text-avertissement',
} as const;

const icones = {
  success: 'check',
  error: 'alert',
  warning: 'alert',
} as const;

export default function Toasts() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      className="pointer-events-none fixed bottom-4 left-4 right-4 z-50 flex flex-col gap-2"
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3 py-2 text-sm shadow-lg ${couleurs[toast.type]}`}
          role="status"
        >
          <Icon name={icones[toast.type]} size={16} />
          <span className="flex-1 text-texte">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            className="nb-focus rounded p-1 hover:bg-white/10"
            aria-label="Fermer la notification"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
