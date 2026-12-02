import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import type { IconName } from '~/components/ui/Icon';
import Logo from '~/components/ui/Logo';
import Toasts from '~/components/ui/Toasts';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { restaurerDonnees } from '~/lib/storage';
import { estChampTexte } from '~/lib/undo';
import { useUndoStore } from '~/lib/undo-store';
import { sendToBackground } from '~/types/messages';

import ExportsTab from './ExportsTab';
import GlobalSearch from './GlobalSearch';
import NotebooksTab from './tabs/NotebooksTab';
import PromptsTab from './tabs/PromptsTab';

type Section = 'home' | 'notebooks' | 'exports' | 'podcast' | 'prompts';

const sections: Array<{ id: Section; icon: IconName; label: string }> = [
  { id: 'home', icon: 'sparkles', label: t.dashboard.home },
  { id: 'notebooks', icon: 'library', label: t.dashboard.notebooks },
  { id: 'exports', icon: 'download', label: t.exports.title },
  { id: 'podcast', icon: 'play', label: t.dashboard.podcast },
  { id: 'prompts', icon: 'prompts', label: t.dashboard.prompts },
];

export default function App() {
  const [active, setActive] = useState<Section>('notebooks');
  const initialiser = useAppStore((etat) => etat.initialiser);
  const chargement = useAppStore((etat) => etat.chargement);
  const erreur = useAppStore((etat) => etat.erreur);
  const actualiserDonnees = useAppStore((etat) => etat.actualiserDonnees);
  const profondeurUndo = useUndoStore((etat) => etat.profondeur);
  const annulerUndo = useUndoStore((etat) => etat.annuler);

  const annuler = useCallback(async () => {
    const snapshot = annulerUndo();
    if (!snapshot) return;
    await restaurerDonnees(snapshot);
    await actualiserDonnees();
  }, [annulerUndo, actualiserDonnees]);

  useEffect(() => {
    void initialiser();
  }, [initialiser]);

  useEffect(() => {
    function surClavier(evenement: KeyboardEvent) {
      if (!(evenement.ctrlKey || evenement.metaKey)) return;
      if (evenement.key.toLowerCase() !== 'z' || estChampTexte(evenement.target)) return;
      evenement.preventDefault();
      void annuler();
    }
    window.addEventListener('keydown', surClavier);
    return () => window.removeEventListener('keydown', surClavier);
  }, [annuler]);

  if (chargement) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fond text-texte-muted">
        {t.app.loading}
      </div>
    );
  }

  if (erreur) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-fond p-6 text-center">
        <p className="font-semibold text-erreur">{t.common.error}</p>
        <p className="nb-texte-attenue">{erreur}</p>
      </div>
    );
  }

  let vue: ReactElement;
  if (active === 'notebooks') {
    vue = <NotebooksTab />;
  } else if (active === 'exports') {
    vue = <ExportsTab />;
  } else {
    vue = (
      <EmptyState
        icon={sections.find((section) => section.id === active)?.icon ?? 'sparkles'}
        title={sections.find((section) => section.id === active)?.label ?? t.app.name}
        description={t.dashboard.comingSoon}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-fond text-texte">
      <header className="sticky top-0 z-10 border-b border-bordure bg-fond/95 px-6 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <Logo size={38} />
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold tracking-tight">{t.app.name}</h1>
            <p className="text-[11px] text-texte-muted">{t.app.tagline}</p>
          </div>
          <button
            type="button"
            className="nb-focus rounded-lg border border-bordure bg-surface px-3 py-2 text-xs font-semibold text-texte hover:border-secondary disabled:opacity-50"
            aria-label={t.common.undo}
            title={t.common.undo}
            disabled={profondeurUndo === 0}
            onClick={() => void annuler()}
          >
            {t.common.undo}
          </button>
          <button
            type="button"
            className="nb-focus rounded-lg border border-bordure bg-surface px-3 py-2 text-xs font-semibold text-texte hover:border-secondary"
            aria-label={t.dashboard.openSidePanel}
            onClick={() => {
              void sendToBackground({ type: 'OPEN_SIDE_PANEL' }).then((resultat) => {
                if (!resultat.ok) notify.error(resultat.error.message);
              });
            }}
          >
            {t.dashboard.openSidePanel}
          </button>
        </div>
      </header>

      <GlobalSearch />

      <nav aria-label={t.app.name} className="border-b border-bordure px-6 py-2">
        <div role="tablist" className="flex gap-2">
          {sections.map((section) => {
            const selectionne = section.id === active;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                id={`dashboard-onglet-${section.id}`}
                aria-selected={selectionne}
                aria-controls={`dashboard-panneau-${section.id}`}
                tabIndex={selectionne ? 0 : -1}
                onClick={() => setActive(section.id)}
                onKeyDown={(evenement) => {
                  if (evenement.key !== 'ArrowRight' && evenement.key !== 'ArrowLeft') return;
                  evenement.preventDefault();
                  const index = sections.findIndex((candidat) => candidat.id === active);
                  const delta = evenement.key === 'ArrowRight' ? 1 : -1;
                  const suivant = sections[(index + delta + sections.length) % sections.length];
                  if (!suivant) return;
                  setActive(suivant.id);
                  document.getElementById(`dashboard-onglet-${suivant.id}`)?.focus();
                }}
                className={`nb-focus inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  selectionne
                    ? 'bg-primary/20 text-secondary ring-1 ring-primary/50'
                    : 'text-texte-muted hover:bg-surface hover:text-texte'
                }`}
              >
                <Icon name={section.icon} size={16} />
                {section.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main
        id={`dashboard-panneau-${active}`}
        role="tabpanel"
        aria-labelledby={`dashboard-onglet-${active}`}
        className="mx-auto w-full max-w-6xl flex-1 px-6 py-6"
      >
        {vue}
      </main>

      <Toasts />
    </div>
  );
}
