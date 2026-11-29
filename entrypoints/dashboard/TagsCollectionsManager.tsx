import { useMemo, useState } from 'react';

import { nanoid } from 'nanoid';

import Button from '~/components/ui/Button';
import EmptyState from '~/components/ui/EmptyState';
import { COULEURS_TAG } from '~/lib/defaults';
import { t } from '~/lib/i18n';
import { estTagLectureSeule, fusionnerTags } from '~/lib/tags';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { copierDonnees } from '~/lib/storage';
import { useUndoStore } from '~/lib/undo-store';

import RenamePanel from './RenamePanel';

export type VueOrganisation = 'tags' | 'collections';

export default function TagsCollectionsManager({ vue }: { vue: VueOrganisation }) {
  const donnees = useAppStore((etat) => etat.data);
  const modifier = useAppStore((etat) => etat.modifierDonnees);
  const enregistrerUndo = useUndoStore((etat) => etat.enregistrer);
  const [selection, setSelection] = useState<Set<string>>(() => new Set());
  const [cible, setCible] = useState<string | null>(null);
  const [nouveauTag, setNouveauTag] = useState('');
  const [renommage, setRenommage] = useState(false);

  const tags = donnees?.tags ?? [];
  const cibleEffective = cible ?? tags[0]?.id ?? null;
  const selectionnable = useMemo(
    () => selection.size > 0 && cibleEffective !== null && selection.has(cibleEffective),
    [selection, cibleEffective],
  );

  function snapshot() {
    const avant = useAppStore.getState().data;
    if (avant) enregistrerUndo(avant);
  }

  async function creerTag() {
    const nom = nouveauTag.trim();
    if (!nom) return;
    snapshot();
    const id = nanoid();
    await modifier((brouillon) => {
      brouillon.tags.push({
        id,
        name: nom,
        color: COULEURS_TAG[0] ?? '#8B5CF6',
        createdAt: Date.now(),
      });
    });
    setCible(id);
    setNouveauTag('');
    notify.success(t.dashboard.organization.tagCreated);
  }

  async function fusionner() {
    if (!donnees || !cibleEffective || selection.size < 2) return;
    if (estTagLectureSeule(donnees, cibleEffective)) {
      notify.error(t.errors.readonlyNotebook);
      return;
    }
    snapshot();
    const resultat = fusionnerTags(donnees, [...selection], cibleEffective);
    await modifier((brouillon) => copierDonnees(resultat, brouillon));
    setSelection(new Set());
    notify.success(t.dashboard.organization.tagsMerged);
  }

  if (vue === 'collections') {
    return (
      <section aria-label={t.dashboard.organization.collectionsPane} className="rounded-lg border border-bordure bg-fond p-4">
        <p className="text-sm font-semibold text-texte">{t.dashboard.organization.collectionsPane}</p>
        <p className="nb-texte-attenue mt-1 text-xs">{t.dashboard.organization.collectionsPending}</p>
        <Button variante="secondaire" disabled title={t.dashboard.organization.convertHint} className="mt-3">
          {t.dashboard.organization.convert}
        </Button>
      </section>
    );
  }

  return (
    <section aria-label={t.dashboard.organization.tagsPane} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="rounded-lg border border-bordure bg-fond p-3">
        <h4 className="text-sm font-semibold text-texte">{t.dashboard.organization.tagsPane}</h4>
        <div className="mt-2 flex gap-2">
          <input
            className="nb-champ min-w-0 flex-1"
            aria-label={t.dashboard.organization.tagName}
            placeholder={t.dashboard.organization.newTag}
            value={nouveauTag}
            onChange={(evenement) => setNouveauTag(evenement.target.value)}
          />
          <Button variante="secondaire" onClick={() => void creerTag()} disabled={!nouveauTag.trim()}>
            {t.common.create}
          </Button>
        </div>
        {tags.length === 0 ? (
          <div className="mt-3"><EmptyState icon="tag" title={t.empty.noTags} description={t.empty.noTagsText} /></div>
        ) : (
          <ul className="mt-2 space-y-1" role="list">
            {tags.map((tag) => {
              const lectureSeule = donnees ? estTagLectureSeule(donnees, tag.id) : false;
              const compte = donnees?.notebooks.filter((carnet) => carnet.tagIds.includes(tag.id)).length ?? 0;
              return (
                <li key={tag.id} className={`rounded border p-2 ${cibleEffective === tag.id ? 'border-primary bg-primary/10' : 'border-bordure'}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="nb-focus"
                      aria-label={`${t.common.select} ${tag.name}`}
                      checked={selection.has(tag.id)}
                      disabled={lectureSeule}
                      onChange={() =>
                        setSelection((etat) => {
                          const suivant = new Set(etat);
                          if (suivant.has(tag.id)) suivant.delete(tag.id);
                          else suivant.add(tag.id);
                          return suivant;
                        })
                      }
                    />
                    <button
                      type="button"
                      className="nb-focus min-w-0 flex-1 truncate text-left text-xs text-texte"
                      aria-pressed={cibleEffective === tag.id}
                      onClick={() => setCible(tag.id)}
                    >
                      <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} aria-hidden="true" />
                      {tag.name}
                    </button>
                    <span className="text-[10px] text-texte-muted">{compte}</span>
                  </div>
                  {lectureSeule && <p className="mt-1 text-[10px] text-avertissement">{t.dashboard.readonly}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-bordure bg-surface/60 p-3">
        <h4 className="text-sm font-semibold text-texte">{t.dashboard.organization.mergeTags}</h4>
        <p className="nb-texte-attenue mt-1 text-xs">
          {t.dashboard.organization.selectedCount.replace('{count}', String(selection.size))}
        </p>
        <label className="nb-texte-attenue mt-2 block text-xs">
          {t.dashboard.organization.mergeTarget}
          <select
            className="nb-champ mt-1 w-full"
            value={cibleEffective ?? ''}
            onChange={(evenement) => setCible(evenement.target.value)}
          >
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variante="secondaire" disabled={!selectionnable || lectureSeuleCible()} onClick={() => void fusionner()}>
            {t.common.merge}
          </Button>
          <Button variante="secondaire" disabled={!cibleEffective || !peutRenommerCible()} onClick={() => setRenommage(true)}>
            {t.common.rename}
          </Button>
          <Button variante="secondaire" disabled title={t.dashboard.organization.convertHint}>
            {t.dashboard.organization.convert}
          </Button>
        </div>

        {renommage && cibleEffective && (
          <div className="mt-3">
            <RenamePanel
              titre={t.dashboard.organization.renameTitle}
              elements={tags
                .filter((tag) => !donnees || !estTagLectureSeule(donnees, tag.id))
                .map((tag) => ({ id: tag.id, nom: tag.name }))}
              existants={tags.map((tag) => tag.name)}
              onFermer={() => setRenommage(false)}
              onAppliquer={async (updates) => {
                snapshot();
                await modifier((brouillon) => {
                  for (const update of updates) {
                    const tag = brouillon.tags.find((candidat) => candidat.id === update.id);
                    if (tag && !estTagLectureSeule(brouillon, tag.id)) tag.name = update.nom;
                  }
                });
                setRenommage(false);
                notify.success(t.dashboard.organization.tagRenamed);
              }}
            />
          </div>
        )}
      </div>
    </section>
  );

  function lectureSeuleCible(): boolean {
    return donnees !== null && cibleEffective !== null && estTagLectureSeule(donnees, cibleEffective);
  }

  function peutRenommerCible(): boolean {
    return donnees !== null && cibleEffective !== null && !estTagLectureSeule(donnees, cibleEffective);
  }
}
