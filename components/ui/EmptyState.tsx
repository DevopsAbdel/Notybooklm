import type { ReactNode } from 'react';

import Icon from './Icon';
import type { IconName } from './Icon';

interface EmptyStateProps {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon = 'sparkles', title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-bordure bg-fond/60 px-5 py-10 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-secondary">
        <Icon name={icon} size={24} />
      </span>
      <p className="font-semibold text-texte">{title}</p>
      {description && <p className="nb-texte-attenue mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
