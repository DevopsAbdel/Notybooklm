import { useCallback, useEffect, useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import ProgressBar from '~/components/ui/ProgressBar';
import { cleUrl, domainesDesLiens, estDejaPresent, normaliserLiens } from '~/lib/discovered';
import { telechargerTexte } from '~/lib/download';
import { t } from '~/lib/i18n';
import { demanderAccesHote } from '~/lib/permissions';
import { notify } from '~/lib/toast';
import { analyserUrls, normaliserUrl } from '~/lib/urls';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import type { DiscoveredLink, ImportStatus, RealNotebook, SourceRef, TabInfo } from '~/types/models';

const couleursStatut: Record<ImportStatus, string> = {
  pending: 'bg-bordure text-texte-muted',
  running: 'bg-primary/25 text-secondary',
  success: 'bg-succes/15 text-succes',
  failed: 'bg-erreur/15 text-erreur',
  cancelled: 'bg-avertissement/15 text-avertissement',
};

type ActionFile =
  | 'QUEUE_PAUSE'
  | 'QUEUE_RESUME'
  | 'QUEUE_CANCEL_ALL'
  | 'QUEUE_RETRY_FAILED'
  | 'QUEUE_CLEAR_FINISHED';

function libelleRole(role: RealNotebook['role']): string {
  const libelle = t.import.roles[role];
  return libelle === '' ? '' : ` · ${libelle}`;
}

export default function ImportTab() {
  const [texte, setTexte] = useState('');
  const [ongletsNotebook, setOngletsNotebook] = useState<TabInfo[]>([]);
  const [tabCible, setTabCible] = useState<number | null>(null);
  const [carnetsReels, setCarnetsReels] = useState<RealNotebook[]>([]);
  const [carnetUrl, setCarnetUrl] = useState('');
  const [sourcesCible, setSourcesCible] = useState<SourceRef[]>([]);
  const [liensDecouverts, setLiensDecouverts] = useState<DiscoveredLink[]>([]);
  const [selectionLiens, setSelectionLiens] = useState<Set<string>>(new Set());
  const [domaineFiltre, setDomaineFiltre] = useState('');
  const [urlFlux, setUrlFlux] = useState('');
  const [occupe, setOccupé] = useState(false);
  const [occupeDecouverte, setOccupéDecouverte] = useState(false);
  const [inclureDoublons, setInclureDoublons] = useState(false);
  // Champ réservé à la Phase 5 : la case est visible mais désactivée.
  const genererAussi = false;

  const file = useAppStore((state) => state.queue);
  const actualiserFile = useAppStore((state) => state.actualiserFile);

  const analyse = useMemo(() => analyserUrls(texte), [texte]);
  const termine = file
    ? file.items.filter(
        (item) => item.status === 'success' || item.status === 'failed' || item.status === 'cancelled',
      ).length
    : 0;

  const clesSources = useMemo(
    () => new Set(sourcesCible.map((source) => cleUrl(source.url))),
    [sourcesCible],
  );
  const doublonsSaisie = useMemo(
    () => analyse.valides.filter((url) => clesSources.has(cleUrl(url))),
    [analyse.valides, clesSources],
  );
  const urlsAImporter = useMemo(
    () =>
      inclureDoublons
        ? analyse.valides
        : analyse.valides.filter((url) => !clesSources.has(cleUrl(url))),
    [analyse.valides, clesSources, inclureDoublons],
  );

  const domaines = useMemo(() => domainesDesLiens(liensDecouverts), [liensDecouverts]);
  const liensVisibles = useMemo(
    () =>
      domaineFiltre === ''
        ? liensDecouverts
        : liensDecouverts.filter((lien) => lien.domain === domaineFiltre),
    [liensDecouverts, domaineFiltre],
  );
  const tousLiensSelectionnes =
    liensVisibles.length > 0 && liensVisibles.every((lien) => selectionLiens.has(lien.url));
  const liensAImporter = useMemo(
    () =>
      liensDecouverts.filter(
        (lien) =>
          selectionLiens.has(lien.url) &&
          (inclureDoublons || !estDejaPresent(lien.url, sourcesCible)),
      ),
    [liensDecouverts, selectionLiens, inclureDoublons, sourcesCible],
  );

  const chargerOnglets = useCallback(async () => {
    const [liste, detecte] = await Promise.all([
      sendToBackground({ type: 'LIST_NOTEBOOK_TABS' }),
      sendToBackground({ type: 'FIND_NOTEBOOK_TAB' }),
    ]);

    if (liste.ok) setOngletsNotebook(liste.data);
    if (detecte.ok) {
      const onglets = liste.ok ? liste.data : [];
      setTabCible((precedent) => precedent ?? detecte.data?.tabId ?? onglets[0]?.tabId ?? null);
    }
  }, []);

  const chargerCarnets = useCallback(async (ouvrirSiAbsent = false, silencieux = false) => {
    const resultat = await sendToBackground({
      type: 'LIST_REAL_NOTEBOOKS',
      openIfMissing: ouvrirSiAbsent,
    });
    if (!resultat.ok) {
      if (!silencieux) notify.error(resultat.error.message);
      return;
    }
    const carnets = resultat.data.carnets;
    setCarnetsReels(carnets);
    setCarnetUrl((precedent) =>
      precedent && carnets.some((carnet) => carnet.url === precedent)
        ? precedent
        : (carnets[0]?.url ?? ''),
    );
  }, []);

  useEffect(() => {
    void chargerOnglets();
    // Au chargement, on lit seulement un onglet d'accueil déjà ouvert.
    void chargerCarnets(false, true);
  }, [chargerCarnets, chargerOnglets]);

  useEffect(() => {
    if (carnetUrl === '') {
      setSourcesCible([]);
      return;
    }
    let annule = false;
    void sendToBackground({ type: 'LIST_NOTEBOOK_SOURCES', notebookUrl: carnetUrl }).then(
      (resultat) => {
        if (annule) return;
        setSourcesCible(resultat.ok ? resultat.data : []);
      },
    );
    return () => {
      annule = true;
    };
  }, [carnetUrl]);

  function appliquerLiens(nouveaux: DiscoveredLink[]) {
    const fusion = normaliserLiens([
      ...liensDecouverts.map((lien) => ({ ...lien })),
      ...nouveaux.map((lien) => ({ ...lien })),
    ]);
    setLiensDecouverts(fusion);
    setSelectionLiens(new Set(fusion.map((lien) => lien.url)));
  }

  async function enfile(urls: string[], titres: string[] = []): Promise<boolean> {
    if (urls.length === 0) {
      notify.error(t.import.invalidUrls);
      return false;
    }
    setOccupé(true);
    try {
      const cible =
        carnetUrl !== ''
          ? { notebookUrl: carnetUrl }
          : tabCible === null
            ? {}
            : { tabId: tabCible };
      const resultat = await sendToBackground({
        type: 'ENQUEUE_URLS',
        urls,
        ...(titres.length > 0 ? { titles: titres } : {}),
        ...cible,
        generateAlso: genererAussi,
      });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return false;
      }
      notify.success(`${resultat.data.added} ${t.import.valid}`);
      setTexte('');
      await actualiserFile();
      return true;
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
      return false;
    } finally {
      setOccupé(false);
    }
  }

  async function extraireFlux() {
    const url = normaliserUrl(urlFlux.trim());
    if (!url) {
      notify.error(t.errors.invalidFeedUrl);
      return;
    }
    setOccupéDecouverte(true);
    try {
      const accorde = await demanderAccesHote(url);
      if (!accorde) {
        notify.error(t.import.permissionDenied);
        return;
      }
      const resultat = await sendToBackground({ type: 'FETCH_LINK_FEED', url });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      if (resultat.data.length === 0) {
        notify.error(t.import.noDiscoveredLinks);
        return;
      }
      appliquerLiens(resultat.data);
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setOccupéDecouverte(false);
    }
  }

  async function extraireLiensPage() {
    setOccupéDecouverte(true);
    try {
      const resultat = await sendToBackground({ type: 'EXTRACT_PAGE_LINKS' });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      if (resultat.data.length === 0) {
        notify.error(t.import.noDiscoveredLinks);
        return;
      }
      appliquerLiens(resultat.data);
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setOccupéDecouverte(false);
    }
  }

  async function ajouterLiens() {
    const reussi = await enfile(
      liensAImporter.map((lien) => lien.url),
      liensAImporter.map((lien) => lien.title),
    );
    if (reussi) setSelectionLiens(new Set());
  }

  async function action(type: ActionFile) {
    const resultat = await sendToBackground({ type });
    if (!resultat.ok) notify.error(resultat.error.message);
    await actualiserFile();
  }

  async function ouvrirNotebook() {
    const resultat = await sendToBackground({
      type: 'OPEN_NOTEBOOK_TAB',
      url: carnetUrl || 'https://notebooklm.google.com/',
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    setTabCible(resultat.data.tabId);
    await chargerOnglets();
  }

  function basculerLien(url: string) {
    setSelectionLiens((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(url)) suivant.delete(url);
      else suivant.add(url);
      return suivant;
    });
  }

  async function exporterJournal() {
    const resultat = await sendToBackground({ type: 'QUEUE_EXPORT_LOG' });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    telechargerTexte(`notebooklm-violet-journal-${date}.txt`, resultat.data.text, 'text/plain');
  }

  return (
    <div className="space-y-4">
      <Card title={t.import.title} description={t.import.description}>
        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="urls">
          URLs
        </label>
        <textarea
          id="urls"
          className="nb-champ min-h-28 resize-y font-mono text-xs"
          placeholder={t.import.placeholder}
          value={texte}
          onChange={(evenement) => setTexte(evenement.target.value)}
        />

        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <span className="rounded-md bg-succes/15 px-2 py-1 text-succes">
            {urlsAImporter.length} {t.import.valid}
          </span>
          <span className="rounded-md bg-avertissement/15 px-2 py-1 text-avertissement">
            {analyse.doublons} {t.import.duplicates}
          </span>
          <span className="rounded-md bg-erreur/15 px-2 py-1 text-erreur">
            {analyse.invalides.length} {t.import.invalid}
          </span>
          {doublonsSaisie.length > 0 && (
            <span className="rounded-md bg-avertissement/15 px-2 py-1 text-avertissement">
              {doublonsSaisie.length} {t.import.targetDuplicates}
            </span>
          )}
        </div>

        {analyse.invalides.length > 0 && (
          <details className="mt-2 rounded-lg border border-erreur/30 bg-erreur/5 p-2 text-xs">
            <summary className="cursor-pointer text-erreur">{t.import.invalidUrls}</summary>
            <ul className="mt-1 list-inside list-disc text-texte-muted">
              {analyse.invalides.slice(0, 10).map((url, index) => (
                <li key={`${url}-${index}`} className="truncate">
                  {url}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="carnet-reel">
              {t.import.realNotebook}
            </label>
            <select
              id="carnet-reel"
              className="nb-champ"
              value={carnetUrl}
              onChange={(evenement) => setCarnetUrl(evenement.target.value)}
            >
              <option value="">{t.import.noRealNotebooksOption}</option>
              {carnetsReels.map((carnet) => (
                <option key={carnet.id} value={carnet.url}>
                  {carnet.title}
                  {libelleRole(carnet.role)}
                </option>
              ))}
            </select>
            <p className="nb-texte-attenue mt-1 text-xs">
              {carnetsReels.length === 0
                ? t.import.noRealNotebooks
                : `${sourcesCible.length} ${t.import.sourceCount}`}
              {doublonsSaisie.length > 0 && ` · ${doublonsSaisie.length} ${t.import.duplicatesDetected}`}
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="carnet-cible">
              {t.import.fallbackTab}
            </label>
            <select
              id="carnet-cible"
              className="nb-champ"
              value={tabCible ?? ''}
              onChange={(evenement) =>
                setTabCible(evenement.target.value === '' ? null : Number(evenement.target.value))
              }
            >
              <option value="">{t.import.noDetectedTab}</option>
              {ongletsNotebook.map((onglet) => (
                <option key={onglet.tabId} value={onglet.tabId}>
                  {onglet.title || onglet.url}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variante="secondaire"
              icon="refresh"
              onClick={() => void chargerCarnets(true, false)}
            >
              {t.import.refreshNotebooks}
            </Button>
            <Button variante="secondaire" icon="plus" onClick={() => void ouvrirNotebook()}>
              {t.library.openNotebook}
            </Button>
          </div>

          {doublonsSaisie.length > 0 && (
            <label className="flex items-start gap-2 text-xs text-texte">
              <input
                type="checkbox"
                className="mt-0.5 accent-primary"
                checked={inclureDoublons}
                onChange={(evenement) => setInclureDoublons(evenement.target.checked)}
              />
              {t.import.includeDuplicates}
            </label>
          )}

          <label className="flex items-start gap-2 text-xs text-texte-muted" title={t.import.generateAlsoHint}>
            <input type="checkbox" className="mt-0.5 accent-primary" checked={genererAussi} disabled readOnly />
            {t.import.generateAlso}
          </label>
        </div>

        <Button
          className="mt-4 w-full"
          icon="import"
          loading={occupe}
          disabled={urlsAImporter.length === 0}
          onClick={() => void enfile(urlsAImporter)}
        >
          {t.import.addToQueue}
        </Button>
      </Card>

      <Card title={t.import.discoveryTitle} description={t.import.discoveryDescription}>
        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="url-flux">
          {t.import.sitemapUrl}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="url-flux"
            type="url"
            className="nb-champ flex-1"
            placeholder={t.import.sitemapPlaceholder}
            value={urlFlux}
            onChange={(evenement) => setUrlFlux(evenement.target.value)}
          />
          <Button
            variante="secondaire"
            icon="download"
            loading={occupeDecouverte}
            disabled={urlFlux.trim() === ''}
            onClick={() => void extraireFlux()}
          >
            {t.import.fetchFeed}
          </Button>
        </div>
        <p className="nb-texte-attenue mt-1 text-xs">{t.import.feedHint}</p>

        <div className="mt-3">
          <Button
            variante="secondaire"
            icon="link"
            loading={occupeDecouverte}
            onClick={() => void extraireLiensPage()}
          >
            {t.import.fetchPageLinks}
          </Button>
        </div>

        {liensDecouverts.length > 0 && (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="domaine-filtre">
                {t.import.domainFilter}
              </label>
              <select
                id="domaine-filtre"
                className="nb-champ w-auto flex-1"
                value={domaineFiltre}
                onChange={(evenement) => setDomaineFiltre(evenement.target.value)}
              >
                <option value="">{t.import.allDomains}</option>
                {domaines.map((domaine) => (
                  <option key={domaine} value={domaine}>
                    {domaine}
                  </option>
                ))}
              </select>
              <Button
                variante="secondaire"
                icon="check"
                onClick={() =>
                  setSelectionLiens((precedent) => {
                    const suivant = new Set(precedent);
                    if (tousLiensSelectionnes) liensVisibles.forEach((lien) => suivant.delete(lien.url));
                    else liensVisibles.forEach((lien) => suivant.add(lien.url));
                    return suivant;
                  })
                }
              >
                {tousLiensSelectionnes ? t.common.clearSelection : t.common.selectAll}
              </Button>
            </div>

            <ul className="mt-3 space-y-1.5">
              {liensVisibles.map((lien) => {
                const doublon = estDejaPresent(lien.url, sourcesCible);
                return (
                  <li key={lien.url}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-bordure bg-fond p-2 transition-colors hover:border-secondary">
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-primary"
                        checked={selectionLiens.has(lien.url)}
                        onChange={() => basculerLien(lien.url)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-texte" title={lien.title}>
                          {lien.title}
                        </span>
                        <span className="block truncate text-[10px] text-texte-muted">{lien.url}</span>
                      </span>
                      <span className="shrink-0 rounded bg-bordure px-1.5 py-0.5 text-[10px] text-texte-muted">
                        {t.import.origin[lien.origin]}
                      </span>
                      {doublon && (
                        <span className="shrink-0 rounded bg-avertissement/15 px-1.5 py-0.5 text-[10px] text-avertissement">
                          {t.import.duplicates}
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-xs text-texte-muted">
                {liensAImporter.length} {t.import.selectedLinks}
              </span>
              <Button icon="import" loading={occupe} disabled={liensAImporter.length === 0} onClick={() => void ajouterLiens()}>
                {t.import.addSelectedLinks}
              </Button>
            </div>
          </>
        )}

        {liensDecouverts.length === 0 && (
          <EmptyState icon="link" title={t.import.noDiscoveredLinks} description={t.import.discoveryDescription} />
        )}
      </Card>

      <Card
        title={t.import.queueTitle}
        actions={
          file && file.status === 'running' ? (
            <span className="flex items-center gap-1 rounded-full bg-primary/20 px-2 py-1 text-[11px] text-secondary">
              <Icon name="clock" size={12} /> {t.import.queueRunning}
            </span>
          ) : (
            <span className="rounded-full bg-bordure px-2 py-1 text-[11px] text-texte-muted">
              {t.import.queueIdle}
            </span>
          )
        }
      >
        {!file || file.items.length === 0 ? (
          <EmptyState icon="import" title={t.empty.noQueue} description={t.empty.noQueueText} />
        ) : (
          <>
            <ProgressBar value={termine} total={file.items.length} label={t.import.progress} />
            <div className="mt-3 flex flex-wrap gap-2">
              {file.status === 'running' ? (
                <Button variante="secondaire" icon="pause" onClick={() => void action('QUEUE_PAUSE')}>
                  {t.import.pause}
                </Button>
              ) : (
                <Button variante="secondaire" icon="play" onClick={() => void action('QUEUE_RESUME')}>
                  {t.import.resume}
                </Button>
              )}
              <Button variante="danger" icon="stop" onClick={() => void action('QUEUE_CANCEL_ALL')}>
                {t.import.cancelAll}
              </Button>
              <Button variante="secondaire" icon="retry" onClick={() => void action('QUEUE_RETRY_FAILED')}>
                {t.import.retryFailed}
              </Button>
              <Button variante="secondaire" icon="trash" onClick={() => void action('QUEUE_CLEAR_FINISHED')}>
                {t.import.clearFinished}
              </Button>
              <Button variante="secondaire" icon="download" onClick={() => void exporterJournal()}>
                {t.import.exportLog}
              </Button>
            </div>

            <ul className="mt-4 space-y-2">
              {file.items.map((item) => (
                <li key={item.id} className="rounded-lg border border-bordure bg-fond p-2">
                  <div className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 rounded px-2 py-0.5 text-[10px] font-semibold ${couleursStatut[item.status]}`}
                    >
                      {t.import.status[item.status]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-texte" title={item.url}>
                        {item.url}
                      </p>
                      <p className="text-[10px] text-texte-muted">
                        {item.attempts} {t.import.attempts}
                      </p>
                      {item.error && (
                        <p className="mt-1 break-words text-[11px] text-erreur">
                          [{item.error.code}] {item.error.message}
                        </p>
                      )}
                    </div>
                    {(item.status === 'pending' || item.status === 'running') && (
                      <button
                        type="button"
                        className="nb-focus rounded p-1 text-texte-muted hover:text-erreur"
                        aria-label={`${t.import.cancelAll} : ${item.url}`}
                        onClick={() => void sendToBackground({ type: 'QUEUE_CANCEL_ITEM', itemId: item.id })}
                      >
                        <Icon name="x" size={14} />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}
