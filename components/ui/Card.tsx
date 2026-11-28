import type { ReactNode } from 'react';

interface CardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export default function Card({ title, description, actions, children, className = '' }: CardProps) {
  return (
    <section className={`nb-carte ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="nb-titre">{title}</h2>}
            {description && <p className="nb-texte-attenue mt-1">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}
