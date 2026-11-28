import { useCallback, useEffect, useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import ProgressBar from '~/components/ui/ProgressBar';
import { telechargerTexte } from '~/lib/download';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { analyserUrls } from '~/lib/urls';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import type { ImportStatus, TabInfo } from '~/types/models';

const couleursStatut: Record<ImportStatus, string> = {
  pending: 'bg-bordure text-texte-muted',
  running: 'bg-primary/25 text-secondary',
  success: 'bg-succes/15 text-succes',
  failed: 'bg-erreur/15 text-erreur',
  cancelled: 'bg-avertissement/15 text-avertissement',
};

export default function ImportTab() {
  const [texte, setTexte] = useState('');
  const [ongletsNotebook, setOngletsNotebook] = useState<TabInfo[]>([]);
  const [tabCible, setTabCible] = useState<number | null>(null);
  const [occupe, setOccupé] = useState(false);
  const file = useAppStore((state) => state.queue);
  const actualiserFile = useAppStore((state) => state.actualiserFile);

  const analyse = useMemo(() => analyserUrls(texte), [texte]);
  const termine = file
    ? file.items.filter((item) =>
        item.status === 'success' || item.status === 'failed' || item.status === 'cancelled',
      ).length
    : 0;

  const chargerCibles = useCallback(async () => {
    const [liste, detecte] = await Promise.all([
      sendToBackground({ type: 'LIST_NOTEBOOK_TABS' }),
      sendToBackground({ type: 'FIND_NOTEBOOK_TAB' }),
    ]);
    if (!liste.ok) {
      notify.error(liste.error.message);
      return;
    }
    setOngletsNotebook(liste.data);
    const actif = detecte.ok ? detecte.data : null;
    setTabCible((precedent) =>
      precedent ?? actif?.tabId ?? liste.data[0]?.tabId ?? null,
    );
  }, []);

  useEffect(() => {
    void chargerCibles();
  }, [chargerCibles]);

  async function enfile() {
    if (analyse.valides.length === 0) {
      notify.error(t.import.invalidUrls);
      return;
    }
    setOccupé(true);
    try {
      const resultat = await sendToBackground({
        type: 'ENQUEUE_URLS',
        urls: analyse.valides,
        ...(tabCible === null ? {} : { tabId: tabCible }),
      });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      notify.success(`${resultat.data.added} ${t.import.valid}`);
      setTexte('');
      await actualiserFile();
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setOccupé(false);
    }
  }

  async function action(type: 'QUEUE_PAUSE' | 'QUEUE_RESUME' | 'QUEUE_CANCEL_ALL' | 'QUEUE_RETRY_FAILED' | 'QUEUE_CLEAR_FINISHED') {
    const resultat = await sendToBackground({ type });
    if (!resultat.ok) notify.error(resultat.error.message);
    await actualiserFile();
  }

  async function ouvrirNotebook() {
    const resultat = await sendToBackground({
      type: 'OPEN_NOTEBOOK_TAB',
      url: 'https://notebooklm.google.com/',
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    setTabCible(resultat.data.tabId);
    await chargerCibles();
  }

  async function exporterJournal() {
    const resultat = await sendToBackground({ type: 'QUEUE_EXPORT_LOG' });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    telechargerTexte(`notybooklm-journal-${date}.txt`, resultat.data.text, 'text/plain');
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
            {analyse.valides.length} {t.import.valid}
          </span>
          <span className="rounded-md bg-avertissement/15 px-2 py-1 text-avertissement">
            {analyse.doublons} {t.import.duplicates}
          </span>
          <span className="rounded-md bg-erreur/15 px-2 py-1 text-erreur">
            {analyse.invalides.length} {t.import.invalid}
          </span>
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

        <div className="mt-4">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-texte-muted" htmlFor="carnet-cible">
            {t.import.targetLabel}
          </label>
          <div className="flex gap-2">
            <select
              id="carnet-cible"
              className="nb-champ flex-1"
              value={tabCible ?? ''}
              onChange={(evenement) => setTabCible(Number(evenement.target.value))}
            >
              <option value="">{t.import.noDetectedTab}</option>
              {ongletsNotebook.map((onglet) => (
                <option key={onglet.tabId} value={onglet.tabId}>
                  {onglet.title || onglet.url}
                </option>
              ))}
            </select>
            <Button variante="secondaire" icon="plus" onClick={() => void ouvrirNotebook()}>
              {t.import.openNotebook}
            </Button>
          </div>
          <p className="nb-texte-attenue mt-1 text-xs">
            {tabCible === null ? t.import.noDetectedTab : `${t.import.detectedTab} #${tabCible}`}
          </p>
        </div>

        <Button
          className="mt-4 w-full"
          icon="import"
          loading={occupe}
          disabled={analyse.valides.length === 0}
          onClick={() => void enfile()}
        >
          {t.import.addToQueue}
        </Button>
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
