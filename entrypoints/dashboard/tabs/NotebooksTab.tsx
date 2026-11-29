import { useCallback, useEffect, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { libelleBadgeCarnet } from '~/lib/notebooks';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

import { estCarnetModifiable, creerCarnetLocal, supprimerCarnetLocal } from '~/lib/notebooks-locaux';
import { copierDonnees } from '~/lib/storage';
import { useUndoStore } from '~/lib/undo-store';

import RenamePanel from '../RenamePanel';
import SourceFoldersPanel from '../SourceFoldersPanel';
import TagsCollectionsManager from '../TagsCollectionsManager';

import type { Notebook, SessionNotebook } from '~/types/models';

const ENTREE_ACCUEIL = 'https://notebook.google.com/';

type ModeAffichage = 'list' | 'grid';
type VueDonnees = 'tags' | 'collections';

interface CarteCarnetProps {
  carnet: Notebook;
  compact: boolean;
  surDossiers: () => void;
  surRenommer: () => void;
  surSupprimer: () => void;
  suppressionEnAttente: boolean;
  onConfirmerSuppression: () => void;
  onAnnulerSuppression: () => void;
}

function CarteCarnet({
  carnet,
  compact,
  surDossiers,
  surRenommer,
  surSupprimer,
  suppressionEnAttente,
  onConfirmerSuppression,
  onAnnulerSuppression,
}: CarteCarnetProps) {
  const tags = useAppStore((etat) => etat.data?.tags ?? []);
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
      id={`carte-carnet-${carnet.id}`}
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
        {estCarnetModifiable(carnet) && (
          <>
            <button
              type="button"
              className="nb-focus rounded p-1 text-secondary hover:bg-primary/10"
              aria-label={t.dashboard.organization.folderTitle}
              title={t.dashboard.organization.folderTitle}
              onClick={surDossiers}
            >
              <Icon name="folder" size={14} />
            </button>
            <button
              type="button"
              className="nb-focus rounded p-1 text-secondary hover:bg-primary/10"
              aria-label={`${t.common.rename} ${carnet.title}`}
              onClick={surRenommer}
            >
              <Icon name="edit" size={14} />
            </button>
            <button
              type="button"
              className="nb-focus rounded p-1 text-erreur hover:bg-erreur/10"
              aria-label={`${t.common.delete} ${carnet.title}`}
              onClick={surSupprimer}
            >
              <Icon name="trash" size={14} />
            </button>
          </>
        )}
      </div>
      {suppressionEnAttente && (
        <div role="alert" className="mt-2 flex items-center gap-2 rounded border border-erreur/40 bg-erreur/10 p-2 text-[11px]">
          <span className="min-w-0 flex-1 text-erreur">{t.dashboard.organization.confirmNotebookDelete}</span>
          <button type="button" className="nb-focus rounded px-2 py-1 text-erreur" onClick={onConfirmerSuppression}>
            {t.common.yes}
          </button>
          <button type="button" className="nb-focus rounded px-2 py-1 text-texte-muted" onClick={onAnnulerSuppression}>
            {t.common.no}
          </button>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-secondary">
          {libelleBadgeCarnet(carnet)}
        </span>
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
  const donnees = useAppStore((etat) => etat.data);
  const modifier = useAppStore((etat) => etat.modifierDonnees);
  const actualiserDonnees = useAppStore((etat) => etat.actualiserDonnees);
  const enregistrerUndo = useUndoStore((etat) => etat.enregistrer);
  const [session, setSession] = useState<SessionNotebook>({
    connecte: false,
    domaine: null,
    mode: null,
  });
  const [lectureEnCours, setLectureEnCours] = useState(true);
  const [occupe, setOccupe] = useState(false);
  const [mode, setMode] = useState<ModeAffichage>('list');
  const [vue, setVue] = useState<VueDonnees>('tags');
  const [creation, setCreation] = useState(false);
  const [nouveauTitre, setNouveauTitre] = useState('');
  const [nouvelleUrl, setNouvelleUrl] = useState('');
  const [suppression, setSuppression] = useState<string | null>(null);
  const [carnetDossiers, setCarnetDossiers] = useState<string | null>(null);
  const [renommageCarnets, setRenommageCarnets] = useState(false);

  const charger = useCallback(async (ouvrirSiAbsent: boolean) => {
    setLectureEnCours(true);
    const resultat = await sendToBackground({
      type: 'LIST_REAL_NOTEBOOKS',
      openIfMissing: ouvrirSiAbsent,
    });
    if (resultat.ok) {
      setSession(resultat.data.session);
    } else {
      setSession({ connecte: false, domaine: null, mode: null });
      if (resultat.error.code !== 'NO_HOME_TAB') notify.error(resultat.error.message);
    }
    setLectureEnCours(false);
  }, []);

  useEffect(() => {
    void charger(false);
  }, [charger]);

  async function ouvrirNotebookLM() {
    const url = session.domaine ? `https://${session.domaine}/` : ENTREE_ACCUEIL;
    const resultat = await sendToBackground({
      type: 'OPEN_NOTEBOOK_TAB',
      url,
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

  function snapshot() {
    const avant = useAppStore.getState().data;
    if (avant) enregistrerUndo(avant);
  }

  async function creerLocal() {
    if (!donnees || !nouveauTitre.trim()) return;
    snapshot();
    const resultat = creerCarnetLocal(donnees, nouveauTitre, nouvelleUrl);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
    setNouveauTitre('');
    setNouvelleUrl('');
    setCreation(false);
    notify.success(t.dashboard.organization.notebookCreated);
  }

  async function confirmerSuppression(carnet: Notebook) {
    if (!donnees) return;
    snapshot();
    const resultat = supprimerCarnetLocal(donnees, carnet);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
    const nettoyage = await sendToBackground({
      type: 'PURGE_NOTEBOOK_CACHE',
      notebookId: carnet.notebookId ?? carnet.id,
      accountKey: carnet.accountKey,
    });
    if (!nettoyage.ok) notify.error(nettoyage.error.message);
    if (carnetDossiers === carnet.id) setCarnetDossiers(null);
    setSuppression(null);
    notify.success(t.dashboard.organization.notebookDeleted);
  }

  const mesCarnets = carnets.filter((carnet) => carnet.role !== 'viewer');
  const partages = carnets.filter((carnet) => carnet.role === 'viewer');
  const carnetSelectionne = carnets.find((carnet) => carnet.id === carnetDossiers) ?? null;
  const grille = mode === 'grid' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-1';
  const libelleConnexion =
    session.connecte && session.domaine
      ? t.dashboard.connectedDetail.replace('{domaine}', session.domaine)
      : t.dashboard.disconnected;
  const libelleMode =
    session.mode === 'rpc'
      ? t.dashboard.modeRpc
      : session.mode === 'dom'
        ? t.dashboard.modeDom
        : t.dashboard.modeUnknown;

  return (
    <div className="space-y-4">
      <Card title={t.dashboard.connectionTitle}>
        <div className="flex flex-wrap items-center gap-2">
          <span
            role="status"
            aria-live="polite"
            className={`flex-1 text-sm ${session.connecte ? 'text-secondary' : 'text-erreur'}`}
          >
            <span
              aria-hidden="true"
              className={`mr-2 inline-block h-2 w-2 rounded-full ${
                session.connecte ? 'bg-green-500' : 'bg-erreur'
              }`}
            />
            {lectureEnCours ? t.app.loading : libelleConnexion}
            {session.connecte && (
              <span className="ml-2 rounded bg-primary/15 px-1.5 py-0.5 text-[10px]">
                {libelleMode}
              </span>
            )}
          </span>
          <Button
            icon="link"
            variante="secondaire"
            aria-label={t.dashboard.openNotebookLM}
            onClick={() => void ouvrirNotebookLM()}
          >
            {t.dashboard.openNotebookLM}
          </Button>
          <Button
            icon="refresh"
            variante="secondaire"
            title={t.dashboard.refreshHint}
            onClick={() => void charger(true)}
          >
            {t.dashboard.refresh}
          </Button>
          <Button
            icon="sparkles"
            title={t.dashboard.syncHint}
            onClick={() => void synchroniser()}
            loading={occupe}
          >
            {occupe ? t.dashboard.syncing : t.dashboard.sync}
          </Button>
        </div>
        {!session.connecte && !lectureEnCours && (
          <p className="nb-texte-attenue mt-2 text-xs">{t.dashboard.disconnectedHint}</p>
        )}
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
            aria-expanded={creation}
            onClick={() => setCreation((etat) => !etat)}
          >
            {t.dashboard.newLocal}
          </Button>
        </div>

        {creation && (
          <div className="mt-3 grid gap-2 rounded-lg border border-primary/30 bg-fond p-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="nb-texte-attenue block text-xs">
              {t.dashboard.organization.notebookTitle}
              <input className="nb-champ mt-1 w-full" value={nouveauTitre} onChange={(evenement) => setNouveauTitre(evenement.target.value)} />
            </label>
            <label className="nb-texte-attenue block text-xs">
              {t.dashboard.organization.notebookUrl}
              <input className="nb-champ mt-1 w-full" value={nouvelleUrl} placeholder={t.dashboard.organization.notebookUrlPlaceholder} onChange={(evenement) => setNouvelleUrl(evenement.target.value)} />
            </label>
            <div className="flex items-end gap-2">
              <Button variante="secondaire" onClick={() => setCreation(false)}>{t.common.cancel}</Button>
              <Button onClick={() => void creerLocal()} disabled={!nouveauTitre.trim()}>{t.common.create}</Button>
            </div>
          </div>
        )}

        <div className="mt-3">
          <TagsCollectionsManager vue={vue} />
        </div>
      </Card>

      <Card title={`${t.dashboard.myNotebooks} (${mesCarnets.length})`}>
        {mesCarnets.length === 0 ? (
          <EmptyState icon="library" title={t.empty.noNotebooks} description={t.empty.noNotebooksText} />
        ) : (
          <ul className={`grid grid-cols-1 gap-2 ${grille}`}>
            {mesCarnets.map((carnet) => (
              <CarteCarnet
                key={carnet.id}
                carnet={carnet}
                compact={mode === 'grid'}
                surDossiers={() => setCarnetDossiers(carnet.id)}
                surRenommer={() => setRenommageCarnets(true)}
                surSupprimer={() => setSuppression(carnet.id)}
                suppressionEnAttente={suppression === carnet.id}
                onConfirmerSuppression={() => void confirmerSuppression(carnet)}
                onAnnulerSuppression={() => setSuppression(null)}
              />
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
              <CarteCarnet
                key={carnet.id}
                carnet={carnet}
                compact={mode === 'grid'}
                surDossiers={() => undefined}
                surRenommer={() => undefined}
                surSupprimer={() => undefined}
                suppressionEnAttente={false}
                onConfirmerSuppression={() => undefined}
                onAnnulerSuppression={() => undefined}
              />
            ))}
          </ul>
        )}
      </Card>

      {carnetSelectionne && (
        <Card title={`${t.dashboard.organization.folderTitle} — ${carnetSelectionne.title}`}>
          <SourceFoldersPanel carnet={carnetSelectionne} />
        </Card>
      )}

      {renommageCarnets && (
        <RenamePanel
          titre={t.dashboard.organization.renameTitle}
          elements={mesCarnets.map((carnet) => ({ id: carnet.id, nom: carnet.title }))}
          existants={mesCarnets.map((carnet) => carnet.title)}
          onFermer={() => setRenommageCarnets(false)}
          onAppliquer={async (updates) => {
            if (!donnees) return;
            snapshot();
            await modifier((brouillon) => {
              for (const update of updates) {
                const carnet = brouillon.notebooks.find((candidat) => candidat.id === update.id);
                if (carnet && estCarnetModifiable(carnet)) carnet.title = update.nom;
              }
            });
            setRenommageCarnets(false);
            notify.success(t.dashboard.organization.renameApplied);
          }}
        />
      )}
    </div>
  );
}
