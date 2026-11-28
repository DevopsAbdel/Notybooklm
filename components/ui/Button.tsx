import type { ButtonHTMLAttributes, ReactNode } from 'react';

import Icon from './Icon';
import type { IconName } from './Icon';

type Variante = 'primaire' | 'secondaire' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: IconName;
  variante?: Variante;
  children: ReactNode;
  loading?: boolean;
}

const classes: Record<Variante, string> = {
  primaire: 'bg-primary text-white hover:bg-primary-hover',
  secondaire: 'border border-bordure bg-surface text-texte hover:border-secondary hover:bg-bordure',
  danger: 'border border-erreur/50 bg-erreur/10 text-erreur hover:bg-erreur/20',
};

export default function Button({
  icon,
  variante = 'primaire',
  children,
  loading = false,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`nb-focus inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${classes[variante]} ${className}`}
      {...props}
    >
      {loading ? <Spinner petite /> : icon ? <Icon name={icon} size={16} /> : null}
      {children}
    </button>
  );
}

export function Spinner({ petite = false }: { petite?: boolean }) {
  const taille = petite ? 14 : 20;
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      className="animate-spin"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
