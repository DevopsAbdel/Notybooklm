import { useCallback, useEffect, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import type { Notebook } from '~/types/models';

const ENTREE_ACCUEIL = 'https://notebooklm.google.com/';

type ModeAffichage = 'list' | 'grid';
type VueDonnees = 'tags' | 'collections';

function CarteCarnet({ carnet, compact }: { carnet: Notebook; compact: boolean }) {
  const tags = useAppStore((etat) => etat.data?.tags ?? []);
  const nomRole = t.dashboard.roles[carnet.role];
  const etiquettes = carnet.tagIds.flatMap((id) => {
    const tag = tags.find((candidat) => candidat.id === id);
    return tag ? [tag] : [];
  });

  function ouvrir() {
    void sendToBackground({ type: 'OPEN_NOTEBOOK_TAB', url: carnet.url }).then((resultat) => {
      if (!resultat.ok) notify.error(resultat.error.message);
    });
  }

  return (
    <li
      className={`rounded-lg border border-bordure bg-fond p-3 ${
        compact ? 'sm:col-span-1' : ''
      }`}
    >
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-texte">{carnet.title}</span>
          <span className="block truncate text-[10px] text-texte-muted">{carnet.url}</span>
        </span>
        <button
          type="button"
          className="nb-focus rounded p-1 text-secondary hover:bg-primary/10"
          aria-label={`${t.common.open} ${carnet.title}`}
          onClick={ouvrir}
        >
          <Icon name="link" size={14} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-secondary">
          {carnet.notebookId === null ? t.dashboard.localOnly : nomRole}
        </span>
        {carnet.syncedAt !== null && (
          <span className="rounded bg-bordure/50 px-1.5 py-0.5 text-[10px] text-texte-muted">
            {t.dashboard.synced}
          </span>
        )}
        {carnet.role === 'viewer' && (
          <span className="rounded bg-bordure/50 px-1.5 py-0.5 text-[10px] text-texte-muted">
            {t.dashboard.readonly}
          </span>
        )}
        {etiquettes.map((tag) => (
          <span
            key={tag.id}
            className="rounded-full border px-1.5 py-0.5 text-[10px]"
            style={{ color: tag.color, borderColor: tag.color }}
          >
            {tag.name}
          </span>
        ))}
      </div>
    </li>
  );
}

export default function NotebooksTab() {
  const carnets = useAppStore((etat) => etat.data?.notebooks ?? []);
  const actualiserDonnees = useAppStore((etat) => etat.actualiserDonnees);
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [mode, setMode] = useState<ModeAffichage>('list');
  const [vue, setVue] = useState<VueDonnees>('tags');

  const charger = useCallback(async (ouvrirSiAbsent: boolean) => {
    const resultat = await sendToBackground({
      type: 'LIST_REAL_NOTEBOOKS',
      openIfMissing: ouvrirSiAbsent,
    });
    if (resultat.ok) {
      setConnecte(true);
      return;
    }
    setConnecte(resultat.error.code === 'NO_HOME_TAB' ? false : null);
    if (resultat.error.code !== 'NO_HOME_TAB') notify.error(resultat.error.message);
  }, []);

  useEffect(() => {
    void charger(false);
  }, [charger]);

  async function ouvrirNotebookLM() {
    const resultat = await sendToBackground({
      type: 'OPEN_NOTEBOOK_TAB',
      url: ENTREE_ACCUEIL,
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    notify.success(t.dashboard.openNotebookLM);
  }

  async function synchroniser() {
    setOccupe(true);
    try {
      const resultat = await sendToBackground({
        type: 'SYNC_REAL_NOTEBOOKS',
        openIfMissing: true,
      });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      await actualiserDonnees();
      await charger(true);
      notify.success(t.dashboard.syncSuccess);
    } finally {
      setOccupe(false);
    }
  }

  const mesCarnets = carnets.filter((carnet) => carnet.role !== 'viewer');
  const partages = carnets.filter((carnet) => carnet.role === 'viewer');
  const grille = mode === 'grid' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-1';

  return (
    <div className="space-y-4">
      <Card title={t.dashboard.connectionTitle}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`flex-1 text-sm ${
              connecte === true
                ? 'text-secondary'
                : connecte === false
                  ? 'text-erreur'
                  : 'text-texte-muted'
            }`}
          >
            {connecte === true
              ? t.dashboard.connected
              : connecte === false
                ? t.dashboard.disconnected
                : t.app.loading}
          </span>
          <Button
            icon="link"
            variante="secondaire"
            onClick={() => void ouvrirNotebookLM()}
          >
            {t.dashboard.openNotebookLM}
          </Button>
          <Button
            icon="refresh"
            variante="secondaire"
            onClick={() => void charger(true)}
          >
            {t.dashboard.refresh}
          </Button>
          <Button icon="sparkles" onClick={() => void synchroniser()} loading={occupe}>
            {occupe ? t.dashboard.syncing : t.dashboard.sync}
          </Button>
        </div>
      </Card>

      <Card title={t.dashboard.notebooks}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-lg border border-bordure p-1">
            <button
              type="button"
              className="nb-focus rounded px-2 py-1 text-xs"
              aria-pressed={mode === 'list'}
              onClick={() => setMode('list')}
            >
              {t.dashboard.list}
            </button>
            <button
              type="button"
              className="nb-focus rounded px-2 py-1 text-xs"
              aria-pressed={mode === 'grid'}
              onClick={() => setMode('grid')}
            >
              {t.dashboard.grid}
            </button>
          </div>
          <div className="flex gap-1 rounded-lg border border-bordure p-1">
            <button
              type="button"
              className="nb-focus rounded px-2 py-1 text-xs"
              aria-pressed={vue === 'tags'}
              onClick={() => setVue('tags')}
            >
              {t.dashboard.tagsView}
            </button>
            <button
              type="button"
              className="nb-focus rounded px-2 py-1 text-xs opacity-50"
              aria-pressed={vue === 'collections'}
              aria-disabled="true"
              title={t.dashboard.collectionsHint}
              onClick={() => setVue('collections')}
            >
              {t.dashboard.collectionsView}
            </button>
          </div>
          <Button
            icon="plus"
            variante="secondaire"
            className="ml-auto"
            onClick={() => {
              void sendToBackground({ type: 'OPEN_SIDE_PANEL' }).then((resultat) => {
                if (!resultat.ok) notify.error(resultat.error.message);
              });
            }}
          >
            {t.dashboard.newLocal}
          </Button>
        </div>

        {vue === 'collections' && (
          <p className="nb-texte-attenue mt-3 text-xs">{t.dashboard.collectionsHint}</p>
        )}
      </Card>

      <Card title={`${t.dashboard.myNotebooks} (${mesCarnets.length})`}>
        {mesCarnets.length === 0 ? (
          <EmptyState icon="library" title={t.empty.noNotebooks} description={t.empty.noNotebooksText} />
        ) : (
          <ul className={`grid grid-cols-1 gap-2 ${grille}`}>
            {mesCarnets.map((carnet) => (
              <CarteCarnet key={carnet.id} carnet={carnet} compact={mode === 'grid'} />
            ))}
          </ul>
        )}
      </Card>

      <Card title={`${t.dashboard.shared} (${partages.length})`}>
        {partages.length === 0 ? (
          <EmptyState icon="library" title={t.empty.noNotebooks} description={t.empty.noNotebooksText} />
        ) : (
          <ul className={`grid grid-cols-1 gap-2 ${grille}`}>
            {partages.map((carnet) => (
              <CarteCarnet key={carnet.id} carnet={carnet} compact={mode === 'grid'} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
