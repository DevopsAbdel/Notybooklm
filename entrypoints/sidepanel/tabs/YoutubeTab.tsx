import { useCallback, useEffect, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { identifiantPlaylist } from '~/lib/urls';
import { sendToBackground } from '~/types/messages';

import type { PlaylistExtraction, TabInfo } from '~/types/models';

export default function YoutubeTab() {
  const [actif, setActif] = useState<TabInfo | null>(null);
  const [extraction, setExtraction] = useState<PlaylistExtraction | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [occupe, setOccupé] = useState(false);

  const verifierOnglet = useCallback(async () => {
    const resultat = await sendToBackground({ type: 'GET_ACTIVE_TAB' });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    setActif(resultat.data);
  }, []);

  useEffect(() => {
    void verifierOnglet();
    const onActif = () => void verifierOnglet();
    const onMaj = (_id: number, _info: chrome.tabs.OnUpdatedInfo, tab: chrome.tabs.Tab) => {
      if (tab.active) void verifierOnglet();
    };
    chrome.tabs.onActivated.addListener(onActif);
    chrome.tabs.onUpdated.addListener(onMaj);
    return () => {
      chrome.tabs.onActivated.removeListener(onActif);
      chrome.tabs.onUpdated.removeListener(onMaj);
    };
  }, [verifierOnglet]);

  const playlistId = actif ? identifiantPlaylist(actif.url) : null;
  const disponibles = extraction?.videos.filter((video) => video.available) ?? [];
  const indisponibles = (extraction?.videos.length ?? 0) - disponibles.length;

  // Une extraction appartient à une playlist : on la jette dès que l'onglet change.
  useEffect(() => {
    setExtraction(null);
    setSelection(new Set());
  }, [playlistId]);

  async function extraire() {
    if (!actif) return;
    setOccupé(true);
    try {
      const resultat = await sendToBackground({
        type: 'EXTRACT_PLAYLIST',
        tabId: actif.tabId,
      });
      if (!resultat.ok) {
        notify.error(resultat.error.message);
        return;
      }
      setExtraction(resultat.data);
      setSelection(
        new Set(resultat.data.videos.filter((video) => video.available).map((video) => video.videoId)),
      );
    } catch (erreur) {
      notify.error(erreur instanceof Error ? erreur.message : t.common.unknownError);
    } finally {
      setOccupé(false);
    }
  }

  async function ajouter() {
    const choisies = disponibles.filter((video) => selection.has(video.videoId));
    if (choisies.length === 0) return;
    const resultat = await sendToBackground({
      type: 'ENQUEUE_URLS',
      urls: choisies.map((video) => video.url),
      titles: choisies.map((video) => video.title),
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    notify.success(`${resultat.data.added} ${t.toast.videosQueued}`);
  }

  function basculer(videoId: string) {
    setSelection((precedent) => {
      const suivant = new Set(precedent);
      if (suivant.has(videoId)) suivant.delete(videoId);
      else suivant.add(videoId);
      return suivant;
    });
  }

  return (
    <div className="space-y-4">
      <Card title={t.youtube.title} description={t.youtube.description}>
        <div className="rounded-lg border border-bordure bg-fond p-3">
          <p className="flex items-center gap-2 text-xs font-semibold">
            <Icon name="youtube" size={16} className="text-erreur" />
            {actif ? actif.title || actif.url : t.errors.noActiveTab}
          </p>
          <p className="mt-1 truncate text-[10px] text-texte-muted">{actif?.url ?? ''}</p>
          <p className={`mt-2 text-xs ${playlistId ? 'text-succes' : 'text-avertissement'}`}>
            {playlistId ? `${t.youtube.detected} : ${playlistId}` : t.youtube.notDetected}
          </p>
        </div>
        <Button
          className="mt-3 w-full"
          icon="download"
          loading={occupe}
          disabled={!playlistId}
          onClick={() => void extraire()}
        >
          {occupe ? t.youtube.extracting : t.youtube.extract}
        </Button>
      </Card>

      {!extraction ? (
        playlistId ? (
          <EmptyState
            icon="youtube"
            title={t.empty.playlistReady}
            description={t.empty.playlistReadyText}
          />
        ) : (
          <EmptyState icon="youtube" title={t.empty.noPlaylist} description={t.empty.noPlaylistText} />
        )
      ) : extraction.videos.length === 0 ? (
        <EmptyState icon="alert" title={t.empty.noVideos} description={t.empty.noVideosText} />
      ) : (
        <Card
          title={extraction.title || t.youtube.title}
          description={`${extraction.videos.length} ${t.youtube.videosFound}${
            indisponibles > 0 ? ` — ${indisponibles} ${t.youtube.unavailable}` : ''
          }`}
          actions={
            <Button
              variante="secondaire"
              icon="check"
              onClick={() =>
                setSelection((precedent) => {
                  const suivant = new Set(precedent);
                  if (suivant.size === disponibles.length) suivant.clear();
                  else disponibles.forEach((video) => suivant.add(video.videoId));
                  return suivant;
                })
              }
            >
              {selection.size === disponibles.length ? t.common.clearSelection : t.common.selectAll}
            </Button>
          }
        >
          {extraction.truncated && (
            <p className="mb-2 rounded-md bg-avertissement/10 p-2 text-xs text-avertissement">
              {t.youtube.truncated}
            </p>
          )}
          <ul className="space-y-1.5">
            {extraction.videos.map((video) => (
              <li
                key={video.videoId}
                className={`flex items-start gap-2 rounded-lg border p-2 ${
                  video.available ? 'border-bordure bg-fond' : 'border-erreur/30 bg-erreur/5 opacity-70'
                }`}
              >
                <input
                  type="checkbox"
                  className="mt-1 accent-primary"
                  checked={selection.has(video.videoId)}
                  disabled={!video.available}
                  onChange={() => basculer(video.videoId)}
                  aria-label={video.title}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-texte">{video.title}</span>
                  <span className="block truncate text-[10px] text-texte-muted">{video.url}</span>
                </span>
                {video.duration && (
                  <span className="rounded bg-bordure px-1.5 py-0.5 text-[10px] text-texte-muted">
                    {video.duration}
                  </span>
                )}
                {!video.available && (
                  <span className="rounded bg-erreur/15 px-1.5 py-0.5 text-[10px] text-erreur">
                    {t.youtube.unavailable}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Button
            className="mt-3 w-full"
            icon="import"
            disabled={selection.size === 0}
            onClick={() => void ajouter()}
          >
            {t.youtube.addSelected}
          </Button>
        </Card>
      )}
    </div>
  );
}
