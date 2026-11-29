import { useCallback, useEffect, useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import { t } from '~/lib/i18n';
import { estCarnetModifiable } from '~/lib/notebooks-locaux';
import {
  creerDossier,
  deplacerDossier,
  dossiersDuCarnet,
  peutCreerDossier,
  reordonnerDossier,
  renommerDossier,
  supprimerDossier,
} from '~/lib/source-folders';
import { useAppStore } from '~/lib/store';
import { copierDonnees } from '~/lib/storage';
import { notify } from '~/lib/toast';
import { useUndoStore } from '~/lib/undo-store';
import { sendToBackground } from '~/types/messages';

import RenamePanel from './RenamePanel';

import type { Notebook, SourceCache } from '~/types/models';

export default function SourceFoldersPanel({ carnet }: { carnet: Notebook }) {
  const donnees = useAppStore((etat) => etat.data);
  const modifier = useAppStore((etat) => etat.modifierDonnees);
  const enregistrerUndo = useUndoStore((etat) => etat.enregistrer);
  const [nomDossier, setNomDossier] = useState('');
  const [dossierActif, setDossierActif] = useState<string | null>(null);
  const [sources, setSources] = useState<SourceCache[]>([]);
  const [sourcesSelectionnees, setSourcesSelectionnees] = useState<Set<string>>(() => new Set());
  const [renommageDossiers, setRenommageDossiers] = useState(false);
  const [renommageSources, setRenommageSources] = useState(false);
  const [dossierGlisse, setDossierGlisse] = useState<string | null>(null);

  const modifiable = estCarnetModifiable(carnet);
  const idReel = carnet.notebookId ?? carnet.id;
  const dossiers = useMemo(
    () => (donnees ? dossiersDuCarnet(donnees, carnet.accountKey, idReel) : []),
    [donnees, carnet.accountKey, idReel],
  );
  const peutCreer = donnees ? peutCreerDossier(donnees, carnet.accountKey, idReel) : false;

  const chargerSources = useCallback(async () => {
    const resultat = await sendToBackground({
      type: 'LIST_CACHED_SOURCES',
      notebookUrl: carnet.url,
      accountKey: carnet.accountKey,
    });
    if (resultat.ok) setSources(resultat.data);
    else setSources([]);
  }, [carnet.url, carnet.accountKey]);

  useEffect(() => {
    void chargerSources();
  }, [chargerSources]);

  function snapshot() {
    const avant = useAppStore.getState().data;
    if (avant) enregistrerUndo(avant);
  }

  async function creer() {
    if (!donnees || !nomDossier.trim() || !peutCreer) return;
    snapshot();
    const resultat = creerDossier(donnees, carnet.accountKey, idReel, nomDossier);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
    setNomDossier('');
    notify.success(t.dashboard.organization.folderCreated);
  }

  async function deplacer(id: string, direction: 'up' | 'down') {
    if (!donnees) return;
    snapshot();
    const resultat = deplacerDossier(donnees, id, direction);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
  }

  async function reorganiser(cibleId: string) {
    if (!donnees || !dossierGlisse || dossierGlisse === cibleId) return;
    snapshot();
    const resultat = reordonnerDossier(donnees, dossierGlisse, cibleId);
    setDossierGlisse(null);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
  }

  async function supprimer(id: string) {
    if (!donnees || !window.confirm(t.common.confirmDelete)) return;
    snapshot();
    const resultat = supprimerDossier(donnees, id);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
    if (dossierActif === id) setDossierActif(null);
    void sendToBackground({
      type: 'MOVE_SOURCES_TO_FOLDER',
      notebookId: idReel,
      accountKey: carnet.accountKey,
      sourceIds: sources.filter((source) => source.folderId === id).map((source) => source.sourceId),
      folderId: null,
    });
    notify.success(t.dashboard.organization.folderDeleted);
  }

  async function deplacerSources(folderId: string | null) {
    const ids = [...sourcesSelectionnees];
    if (ids.length === 0) return;
    const resultat = await sendToBackground({
      type: 'MOVE_SOURCES_TO_FOLDER',
      notebookId: idReel,
      accountKey: carnet.accountKey,
      sourceIds: ids,
      folderId,
    });
    if (!resultat.ok) {
      notify.error(resultat.error.message);
      return;
    }
    setSourcesSelectionnees(new Set());
    await chargerSources();
    notify.success(
      folderId === null
        ? t.dashboard.organization.folderRemoved
        : t.dashboard.organization.folderMoved,
    );
  }

  if (!modifiable) {
    return (
      <p role="status" className="rounded-lg border border-bordure bg-fond p-3 text-xs text-avertissement">
        {t.errors.readonlyNotebook}
      </p>
    );
  }

  return (
    <section aria-label={t.dashboard.organization.folderTitle} className="space-y-2 rounded-lg border border-bordure bg-fond p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-texte">{t.dashboard.organization.folderTitle}</h4>
        <span className="text-[10px] text-texte-muted">
          {t.dashboard.organization.folderCount.replace('{count}', String(dossiers.length))}
        </span>
      </div>

      <div className="flex gap-2">
        <input
          className="nb-champ min-w-0 flex-1"
          aria-label={t.dashboard.organization.folderName}
          placeholder={t.dashboard.organization.newFolder}
          value={nomDossier}
          onChange={(evenement) => setNomDossier(evenement.target.value)}
          disabled={!peutCreer}
        />
        <Button variante="secondaire" onClick={() => void creer()} disabled={!peutCreer || !nomDossier.trim()} title={peutCreer ? undefined : t.dashboard.organization.folderLimitReached}>
          {t.common.create}
        </Button>
      </div>
      {!peutCreer && (
        <p role="status" className="text-[11px] text-avertissement">
          {t.dashboard.organization.folderLimitReached}
        </p>
      )}

      {dossiers.length > 0 && (
        <ul className="space-y-1" role="list">
          {dossiers.map((dossier, index) => (
            <li
              key={dossier.id}
              draggable
              title={t.dashboard.organization.dragHint}
              onDragStart={() => setDossierGlisse(dossier.id)}
              onDragOver={(evenement) => evenement.preventDefault()}
              onDrop={(evenement) => {
                evenement.preventDefault();
                void reorganiser(dossier.id);
              }}
              onDragEnd={() => setDossierGlisse(null)}
              className={`flex flex-wrap items-center gap-1 rounded border p-2 ${dossierActif === dossier.id ? 'border-primary bg-primary/10' : 'border-bordure'} ${dossierGlisse === dossier.id ? 'opacity-60' : ''}`}
            >
              <button
                type="button"
                className="nb-focus min-w-0 flex-1 truncate text-left text-xs text-texte"
                aria-pressed={dossierActif === dossier.id}
                onClick={() => setDossierActif(dossier.id)}
              >
                {dossier.name}
              </button>
              <button type="button" className="nb-focus rounded p-1 text-texte-muted" aria-label={t.common.up} disabled={index === 0} onClick={() => void deplacer(dossier.id, 'up')}>↑</button>
              <button type="button" className="nb-focus rounded p-1 text-texte-muted" aria-label={t.common.down} disabled={index === dossiers.length - 1} onClick={() => void deplacer(dossier.id, 'down')}>↓</button>
              <button type="button" className="nb-focus rounded p-1 text-texte-muted" aria-label={t.common.delete} onClick={() => void supprimer(dossier.id)}>×</button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variante="secondaire" disabled={dossiers.length === 0} onClick={() => setRenommageDossiers(true)}>
          {t.common.rename}
        </Button>
        <Button variante="secondaire" disabled={sourcesSelectionnees.size === 0} onClick={() => void deplacerSources(dossierActif)}>
          {t.dashboard.organization.moveSelected}
        </Button>
        <Button variante="secondaire" disabled={sourcesSelectionnees.size === 0} onClick={() => void deplacerSources(null)}>
          {t.dashboard.organization.unassign}
        </Button>
        <Button variante="secondaire" disabled={sources.length === 0} onClick={() => setRenommageSources(true)}>
          {t.dashboard.organization.renameTitle}
        </Button>
      </div>

      {sources.length > 0 && (
        <ul className="max-h-32 space-y-1 overflow-y-auto" role="list" aria-label={t.dashboard.organization.sourceSelect}>
          {sources.map((source) => (
            <li key={source.sourceId} className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                className="nb-focus"
                aria-label={`${t.common.select} ${source.title}`}
                checked={sourcesSelectionnees.has(source.sourceId)}
                onChange={() =>
                  setSourcesSelectionnees((etat) => {
                    const suivant = new Set(etat);
                    if (suivant.has(source.sourceId)) suivant.delete(source.sourceId);
                    else suivant.add(source.sourceId);
                    return suivant;
                  })
                }
              />
              <span className="min-w-0 flex-1 truncate text-texte-muted">{source.title}</span>
              {source.folderId && (
                <span className="text-[10px] text-secondary">
                  {dossiers.find((dossier) => dossier.id === source.folderId)?.name ?? ''}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {renommageDossiers && (
        <RenamePanel
          titre={t.dashboard.organization.renameTitle}
          elements={dossiers.map((dossier) => ({ id: dossier.id, nom: dossier.name }))}
          existants={dossiers.map((dossier) => dossier.name)}
          onFermer={() => setRenommageDossiers(false)}
          onAppliquer={async (updates) => {
            if (!donnees) return;
            snapshot();
            let resultat = donnees;
            for (const update of updates) resultat = renommerDossier(resultat, update.id, update.nom);
            await modifier((brouillon) => copierDonnees(resultat, brouillon));
            setRenommageDossiers(false);
            notify.success(t.dashboard.organization.folderRenamed);
          }}
        />
      )}

      {renommageSources && (
        <RenamePanel
          titre={t.dashboard.organization.renameTitle}
          elements={sources.map((source) => ({ id: source.sourceId, nom: source.title }))}
          existants={sources.map((source) => source.title)}
          onFermer={() => setRenommageSources(false)}
          onAppliquer={async (updates) => {
            const resultat = await sendToBackground({
              type: 'RENAME_CACHED_SOURCES',
              notebookId: idReel,
              accountKey: carnet.accountKey,
              updates: updates.map((update) => ({ sourceId: update.id, titre: update.nom })),
            });
            if (!resultat.ok) {
              notify.error(resultat.error.message);
              return;
            }
            setRenommageSources(false);
            await chargerSources();
            notify.success(t.dashboard.organization.renameApplied);
          }}
        />
      )}
    </section>
  );
}
