import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import Icon from '~/components/ui/Icon';
import type { IconName } from '~/components/ui/Icon';
import Logo from '~/components/ui/Logo';
import Toasts from '~/components/ui/Toasts';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import ImportTab from './tabs/ImportTab';
import LibraryTab from './tabs/LibraryTab';
import PromptsTab from './tabs/PromptsTab';
import SettingsTab from './tabs/SettingsTab';
import TabsTab from './tabs/TabsTab';
import YoutubeTab from './tabs/YoutubeTab';

type Onglet = 'import' | 'tabs' | 'youtube' | 'library' | 'prompts' | 'settings';

const onglets: Array<{ id: Onglet; icon: IconName; label: string }> = [
  { id: 'import', icon: 'import', label: t.nav.import },
  { id: 'tabs', icon: 'tabs', label: t.nav.tabs },
  { id: 'youtube', icon: 'youtube', label: t.nav.youtube },
  { id: 'library', icon: 'library', label: t.nav.library },
  { id: 'prompts', icon: 'prompts', label: t.nav.prompts },
  { id: 'settings', icon: 'settings', label: t.nav.settings },
];

const vues: Record<Onglet, () => ReactElement | null> = {
  import: ImportTab,
  tabs: TabsTab,
  youtube: YoutubeTab,
  library: LibraryTab,
  prompts: PromptsTab,
  settings: SettingsTab,
};

export default function App() {
  const [actif, setActif] = useState<Onglet>('import');
  const initialiser = useAppStore((state) => state.initialiser);
  const chargement = useAppStore((state) => state.chargement);
  const erreur = useAppStore((state) => state.erreur);
  const Vue = vues[actif];

  useEffect(() => {
    void initialiser();
  }, [initialiser]);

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

  return (
    <div className="flex min-h-screen flex-col bg-fond text-texte">
      <header className="sticky top-0 z-10 border-b border-bordure bg-fond/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Logo size={34} />
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold tracking-tight">{t.app.name}</h1>
            <p className="text-[11px] text-texte-muted">{t.app.tagline}</p>
          </div>
          <button
            type="button"
            className="nb-focus rounded-lg border border-primary/50 bg-primary/10 px-2 py-1.5 text-[11px] font-semibold text-secondary hover:bg-primary/20"
            aria-label={t.dashboard.open}
            onClick={() => {
              void sendToBackground({ type: 'OPEN_DASHBOARD' }).then((resultat) => {
                if (!resultat.ok) notify.error(resultat.error.message);
              });
            }}
          >
            {t.dashboard.notebooks}
          </button>
        </div>
      </header>

      <nav aria-label="Navigation principale" className="border-b border-bordure px-3 py-2">
        <div role="tablist" className="grid grid-cols-3 gap-1.5">
          {onglets.map((onglet) => {
            const selectionne = onglet.id === actif;
            return (
              <button
                key={onglet.id}
                type="button"
                role="tab"
                id={`onglet-${onglet.id}`}
                aria-selected={selectionne}
                aria-controls={`panneau-${onglet.id}`}
                onClick={() => setActif(onglet.id)}
                onKeyDown={(evenement) => {
                  if (evenement.key !== 'ArrowRight' && evenement.key !== 'ArrowLeft') return;
                  evenement.preventDefault();
                  const index = onglets.findIndex((candidat) => candidat.id === actif);
                  const delta = evenement.key === 'ArrowRight' ? 1 : -1;
                  const suivant = onglets[(index + delta + onglets.length) % onglets.length];
                  if (!suivant) return;
                  setActif(suivant.id);
                  document.getElementById(`onglet-${suivant.id}`)?.focus();
                }}
                className={`nb-focus flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-medium transition-colors duration-150 ${
                  selectionne
                    ? 'bg-primary/20 text-secondary ring-1 ring-primary/50'
                    : 'text-texte-muted hover:bg-surface hover:text-texte'
                }`}
              >
                <Icon name={onglet.icon} size={18} />
                {onglet.label}
              </button>
            );
          })}
        </div>
      </nav>

      <main
        id={`panneau-${actif}`}
        role="tabpanel"
        aria-labelledby={`onglet-${actif}`}
        className="flex-1 px-4 py-4"
      >
        <Vue />
      </main>

      <Toasts />
    </div>
  );
}
