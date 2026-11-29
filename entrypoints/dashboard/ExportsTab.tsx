import { useEffect, useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { COMPTE_LOCAL } from '~/lib/defaults';
import { telechargerOctets, telechargerTexte } from '~/lib/download';
import {
  nomFichierExportJson,
  serialiserExportJson,
} from '~/lib/exports/json-sources';
import { construireFichiersZip, genererZip, nomFichierExportZip } from '~/lib/exports/zip-md';
import { t } from '~/lib/i18n';
import { useAppStore } from '~/lib/store';
import { notify } from '~/lib/toast';
import { sendToBackground } from '~/types/messages';

import type { Notebook, SourceExportOptions, SourceCache } from '~/types/models';

type FormatExport = 'zip' | 'json';

export default function ExportsTab() {
  const carnets = useAppStore((etat) => etat.data?.notebooks ?? []);
  const dossiers = useAppStore((etat) => etat.data?.folders ?? []);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [sources, setSources] = useState<SourceCache[]>([]);
  const [extraits, setExtraits] = useState<Readonly<Record<string, string>>>({});
  const [sourcesRetenues, setSourcesRetenues] = useState<Readonly<Record<string, ReadonlySet<string>>>>({});
  const [depliees, setDepliees] = useState<ReadonlySet<string>>(new Set());
  const [chargement, setChargement] = useState(false);
  const [occupe, setOccupe] = useState<FormatExport | null>(null);

  const carnetsSelectionnes = useMemo(
    () => carnets.filter((carnet) => selection.has(carnet.id)),
    [carnets, selection],
  );
  const notebookIds = useMemo(
    () =>
      carnetsSelectionnes
        .map((carnet) => carnet.notebookId)
        .filter((id): id is string => id !== null),
    [carnetsSelectionnes],
  );
  const accountKey = carnetsSelectionnes[0]?.accountKey ?? COMPTE_LOCAL;

  useEffect(() => {
    if (notebookIds.length === 0) {
      setSources([]);
      setExtraits({});
      setChargement(false);
      return;
    }
    let annule = false;
    setChargement(true);
    void sendToBackground({ type: 'LIST_EXPORT_CACHE', notebookIds, accountKey }).then(
      (resultat) => {
        if (annule) return;
        if (resultat.ok) {
          setSources(resultat.data.sources);
          setExtraits(Object.fromEntries(resultat.data.extraits.map((extrait) => [extrait.sourceId, extrait.text])));
        } else {
          notify.error(resultat.error.message);
          setSources([]);
          setExtraits({});
        }
        setChargement(false);
      },
    );
    return () => {
      annule = true;
    };
  }, [notebookIds, accountKey]);

  const dossiersRetenus = useMemo(
    () =>
      dossiers.filter(
        (dossier) =>
          dossier.accountKey === accountKey &&
          dossier.notebookId !== null &&
          notebookIds.includes(dossier.notebookId),
      ),
    [dossiers, accountKey, notebookIds],
  );

  function sourcesDuCarnet(carnet: Notebook): SourceCache[] {
    if (carnet.notebookId === null) return [];
    return sources.filter(
      (source) => source.accountKey === accountKey && source.notebookId === carnet.notebookId,
    );
  }

  function sourcesInclues(carnet: Notebook): SourceCache[] {
    const disponibles = sourcesDuCarnet(carnet);
    const retenues = sourcesRetenues[carnet.id];
    return retenues ? disponibles.filter((source) => retenues.has(source.sourceId)) : disponibles;
  }

  function basculerCarnet(carnet: Notebook): void {
    setSelection((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(carnet.id)) suivant.delete(carnet.id);
      else suivant.add(carnet.id);
      return suivant;
    });
  }

  function basculerSource(carnet: Notebook, sourceId: string): void {
    setSourcesRetenues((precedent) => {
      const disponibles = sourcesDuCarnet(carnet).map((source) => source.sourceId);
      const retenues = new Set(precedent[carnet.id] ?? disponibles);
      if (retenues.has(sourceId)) retenues.delete(sourceId);
      else retenues.add(sourceId);
      return { ...precedent, [carnet.id]: retenues };
    });
  }

  function optionsExport(): SourceExportOptions {
    return {
      accountKey,
      carnets: carnetsSelectionnes.map((carnet) => ({
        id: carnet.id,
        title: carnet.title,
        url: carnet.url,
        notes: carnet.notes,
        notebookId: carnet.notebookId,
      })),
      sources: carnetsSelectionnes.flatMap((carnet) => sourcesInclues(carnet)),
      folders: dossiersRetenus,
      extraits,
    };
  }

  async function exporter(format: FormatExport): Promise<void> {
    if (carnetsSelectionnes.length === 0) {
      notify.error(t.exports.nothingSelected);
      return;
    }
    setOccupe(format);
    try {
      const options = optionsExport();
      if (format === 'zip') {
        const octets = await genererZip(construireFichiersZip(options));
        telechargerOctets(nomFichierExportZip(), octets, 'application/zip');
        notify.success(t.exports.zipDone);
      } else {
        telechargerTexte(nomFichierExportJson(), serialiserExportJson(options));
        notify.success(t.exports.jsonDone);
      }
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setOccupe(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card title={t.exports.title} description={t.exports.description}>
        <p className="nb-texte-attenue text-xs">{t.exports.cachedOnly}</p>
        <p className="nb-texte-attenue mt-1 text-xs">
          {t.exports.folderCount.replace('{count}', String(dossiersRetenus.length))}
        </p>

        {carnets.length === 0 ? (
          <EmptyState
            icon="library"
            title={t.exports.noNotebooks}
            description={t.exports.noNotebooks}
          />
        ) : (
          <ul className="mt-3 space-y-2">
            {carnets.map((carnet) => {
              const disponibles = sourcesDuCarnet(carnet);
              const inclues = sourcesInclues(carnet);
              const ouvert = depliees.has(carnet.id) && selection.has(carnet.id);
              return (
                <li key={carnet.id} className="rounded-lg border border-bordure bg-fond p-3">
                  <div className="flex items-start gap-2">
                    <input
                      id={`export-carnet-${carnet.id}`}
                      type="checkbox"
                      className="nb-focus mt-1"
                      checked={selection.has(carnet.id)}
                      aria-label={t.exports.selectNotebook}
                      onChange={() => basculerCarnet(carnet)}
                    />
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`export-carnet-${carnet.id}`}
                        className="block cursor-pointer truncate text-sm font-semibold text-texte"
                      >
                        {carnet.title}
                      </label>
                      <span className="block truncate text-[10px] text-texte-muted">{carnet.url}</span>
                      {disponibles.length > 0 && (
                        <span className="block text-[10px] text-texte-muted">
                          {t.exports.sourceCount.replace(
                            '{count}',
                            `${inclues.length}/${disponibles.length}`,
                          )}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className="nb-focus rounded p-1 text-secondary hover:bg-primary/10"
                      aria-label={`${t.exports.expandSources}: ${carnet.title}`}
                      aria-expanded={ouvert}
                      onClick={() =>
                        setDepliees((precedent) => {
                          const suivant = new Set(precedent);
                          if (suivant.has(carnet.id)) suivant.delete(carnet.id);
                          else suivant.add(carnet.id);
                          return suivant;
                        })
                      }
                    >
                      <Icon name="chevron" size={14} />
                    </button>
                  </div>

                  {ouvert && (
                    <div className="mt-2 border-t border-bordure pt-2">
                      <p className="mb-1 text-xs font-semibold text-secondary">
                        {t.exports.sourcesLabel}
                      </p>
                      {disponibles.length === 0 ? (
                        <p className="text-xs text-texte-muted">{t.exports.noSources}</p>
                      ) : (
                        <ul className="space-y-1">
                          {disponibles.map((source) => (
                            <li key={source.sourceId} className="flex items-start gap-2">
                              <input
                                type="checkbox"
                                className="nb-focus mt-1"
                                checked={inclues.some((item) => item.sourceId === source.sourceId)}
                                aria-label={t.exports.selectSource}
                                onChange={() => basculerSource(carnet, source.sourceId)}
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs text-texte">{source.title}</span>
                                <span className="block truncate text-[10px] text-texte-muted">
                                  {source.url}
                                </span>
                              </span>
                              <span className="shrink-0 text-[10px] text-texte-muted">
                                {t.dashboard.search.kinds[source.kind]}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button icon="download" onClick={() => void exporter('zip')} loading={occupe === 'zip'}>
            {t.exports.zip}
          </Button>
          <Button
            variante="secondaire"
            icon="download"
            onClick={() => void exporter('json')}
            loading={occupe === 'json'}
          >
            {t.exports.json}
          </Button>
          <span role="status" aria-live="polite" className="text-xs text-texte-muted">
            {chargement ? t.app.loading : ''}
          </span>
        </div>
      </Card>
    </div>
  );
}
