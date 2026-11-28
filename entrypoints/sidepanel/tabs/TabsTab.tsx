import { useCallback, useEffect, useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import type { TabInfo } from '~/types/models';

export default function TabsTab() {
  const [onglets, setOnglets] = useState<TabInfo[]>([]);
  const [selection, setSelection] = useState<Set<number>>(new Set());
  const [recherche, setRecherche] = useState('');
  const [chargement, setChargement] = useState(false);
  const data = useAppStore((state) => state.data);
  const modifierDonnees = useAppStore((state) => state.modifierDonnees);
  const inclureToutes = data?.settings.includeAllWindows ?? false;

  const recuperer = useCallback(async () => {
    setChargement(true);
    try {
      const resultat = await sendToBackground({
        type: 'LIST_TABS',
        allWindows: inclureToutes,
      });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      setOnglets(resultat.data);
      setSelection(new Set());
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setChargement(false);
    }
  }, [inclureToutes]);

  // Récupération initiale ; les changements de portée sont gérés par le bouton / la case.
  useEffect(() => {
    void recuperer();
  }, []);

  const visibles = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    if (!terme) return onglets;
    return onglets.filter(
      (onglet) =>
        onglet.title.toLocaleLowerCase().includes(terme) ||
        onglet.url.toLocaleLowerCase().includes(terme),
    );
  }, [onglets, recherche]);

  const tousSelectionnes = visibles.length > 0 && visibles.every((onglet) => selection.has(onglet.tabId));

  function basculer(id: number) {
    setSelection((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }

  async function ajouter() {
    const choisis = onglets.filter((onglet) => selection.has(onglet.tabId));
    if (choisis.length === 0) return;
    const resultat = await sendToBackground({
      type: 'ENQUEUE_URLS',
      urls: choisis.map((onglet) => onglet.url),
      titles: choisis.map((onglet) => onglet.title),
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    notify.success(`${resultat.data.added} ${t.toast.tabsQueued}`);
    setSelection(new Set());
  }

  async function changerPortee(active: boolean) {
    await modifierDonnees((brouillon) => {
      brouillon.settings.includeAllWindows = active;
    });
  }

  return (
    <div className="space-y-4">
      <Card title={t.tabs.title} description={t.tabs.description}>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-texte">
            <input
              type="checkbox"
              className="accent-primary"
              checked={inclureToutes}
              onChange={(evenement) => void changerPortee(evenement.target.checked)}
            />
            {t.tabs.allWindows}
          </label>
          <Button icon="refresh" variante="secondaire" loading={chargement} onClick={() => void recuperer()}>
            {t.tabs.fetch}
          </Button>
        </div>
        <p className="nb-texte-attenue mt-2 text-xs">{t.tabs.filtered}</p>

        <div className="relative mt-3">
          <span className="pointer-events-none absolute left-2 top-2.5 text-texte-muted">
            <Icon name="search" size={16} />
          </span>
          <input
            type="search"
            aria-label={t.common.search}
            className="nb-champ pl-8"
            placeholder={t.common.search}
            value={recherche}
            onChange={(evenement) => setRecherche(evenement.target.value)}
          />
        </div>
      </Card>

      {visibles.length === 0 ? (
        <EmptyState icon="tabs" title={t.empty.noTabs} description={t.empty.noTabsText} />
      ) : (
        <Card
          title={`${visibles.length} ${t.nav.tabs.toLowerCase()}`}
          actions={
            <Button
              variante="secondaire"
              icon="check"
              onClick={() =>
                setSelection((precedent) => {
                  const suivant = new Set(precedent);
                  if (tousSelectionnes) visibles.forEach((onglet) => suivant.delete(onglet.tabId));
                  else visibles.forEach((onglet) => suivant.add(onglet.tabId));
                  return suivant;
                })
              }
            >
              {tousSelectionnes ? t.common.clearSelection : t.common.selectAll}
            </Button>
          }
        >
          <ul className="space-y-1.5">
            {visibles.map((onglet) => (
              <li key={onglet.tabId}>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-bordure bg-fond p-2 transition-colors hover:border-secondary">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={selection.has(onglet.tabId)}
                    onChange={() => basculer(onglet.tabId)}
                  />
                  {onglet.favIconUrl ? (
                    <img src={onglet.favIconUrl} alt="" className="h-4 w-4 shrink-0" />
                  ) : (
                    <Icon name="link" size={16} className="shrink-0 text-texte-muted" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-texte">
                      {onglet.title || t.common.none}
                    </span>
                    <span className="block truncate text-[10px] text-texte-muted">{onglet.url}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-texte-muted">
              {selection.size} {t.tabs.selected}
            </span>
            <Button icon="import" disabled={selection.size === 0} onClick={() => void ajouter()}>
              {t.import.addToQueue}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
