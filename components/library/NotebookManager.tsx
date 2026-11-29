import { useMemo, useState } from 'react';

import { nanoid } from 'nanoid';

import Button from '~/components/ui/Button';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { COMPTE_LOCAL } from '~/lib/defaults';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { normaliserUrl } from '~/lib/urls';

type Tri = 'recent' | 'oldest' | 'title';

export default function NotebookManager() {
  const carnets = useAppStore((state) => state.data?.notebooks ?? []);
  const dossiers = useAppStore((state) => state.data?.folders ?? []);
  const tags = useAppStore((state) => state.data?.tags ?? []);
  const modifier = useAppStore((state) => state.modifierDonnees);

  const [formOuvert, setFormOuvert] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [titre, setTitre] = useState('');
  const [url, setUrl] = useState('');
  const [dossierId, setDossierId] = useState('');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [recherche, setRecherche] = useState('');
  const [filtreDossier, setFiltreDossier] = useState('');
  const [filtreTag, setFiltreTag] = useState('');
  const [tri, setTri] = useState<Tri>('recent');

  const visibles = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    const resultat = carnets.filter((carnet) => {
      if (filtreDossier && carnet.folderId !== filtreDossier) return false;
      if (filtreTag && !carnet.tagIds.includes(filtreTag)) return false;
      if (!terme) return true;
      return [carnet.title, carnet.url, carnet.notes].some((champ) =>
        champ.toLocaleLowerCase().includes(terme),
      );
    });
    return resultat.sort((a, b) => {
      if (tri === 'title') return a.title.localeCompare(b.title, 'fr');
      if (tri === 'oldest') return a.createdAt - b.createdAt;
      return b.createdAt - a.createdAt;
    });
  }, [carnets, filtreDossier, filtreTag, recherche, tri]);

  function reinitialiser() {
    setFormOuvert(false);
    setEdition(null);
    setTitre('');
    setUrl('');
    setDossierId('');
    setTagIds([]);
    setNotes('');
  }

  function ouvrirEdition(id: string) {
    const carnet = carnets.find((candidat) => candidat.id === id);
    if (!carnet) return;
    if (carnet.role === 'viewer') {
      notify.error(t.library.readonly);
      return;
    }
    setEdition(id);
    setTitre(carnet.title);
    setUrl(carnet.url);
    setDossierId(carnet.folderId ?? '');
    setTagIds([...carnet.tagIds]);
    setNotes(carnet.notes);
    setFormOuvert(true);
  }

  async function enregistrer() {
    const urlValide = normaliserUrl(url);
    if (!titre.trim() || !urlValide) {
      notify.error(t.library.invalidUrl);
      return;
    }
    await modifier((brouillon) => {
      if (edition) {
        const cible = brouillon.notebooks.find((carnet) => carnet.id === edition);
        if (cible) {
          cible.title = titre.trim();
          cible.url = urlValide;
          cible.folderId = dossierId || null;
          cible.tagIds = tagIds;
          cible.notes = notes;
          cible.updatedAt = Date.now();
        }
      } else {
        const maintenant = Date.now();
        brouillon.notebooks.push({
          id: nanoid(),
          title: titre.trim(),
          url: urlValide,
          folderId: dossierId || null,
          tagIds,
          notes,
          createdAt: maintenant,
          updatedAt: maintenant,
          notebookId: null,
          role: 'unknown',
          syncedAt: null,
          accountKey: COMPTE_LOCAL,
        });
      }
    });
    notify.success(t.toast.saved);
    reinitialiser();
  }

  async function supprimer(id: string) {
    if (carnets.find((carnet) => carnet.id === id)?.role === 'viewer') {
      notify.error(t.library.readonly);
      return;
    }
    if (!window.confirm(t.common.confirmDelete)) return;
    await modifier((brouillon) => {
      brouillon.notebooks = brouillon.notebooks.filter((carnet) => carnet.id !== id);
    });
    notify.success(t.toast.deleted);
  }

  function basculerTag(id: string) {
    setTagIds((precedent) =>
      precedent.includes(id) ? precedent.filter((candidat) => candidat !== id) : [...precedent, id],
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button
          icon={formOuvert ? 'x' : 'plus'}
          variante={formOuvert ? 'secondaire' : 'primaire'}
          onClick={() => (formOuvert ? reinitialiser() : setFormOuvert(true))}
        >
          {formOuvert ? t.common.cancel : t.library.newNotebook}
        </Button>
      </div>

      {formOuvert && (
        <div className="space-y-2 rounded-lg border border-primary/40 bg-fond p-3">
          <label className="nb-texte-attenue block text-xs" htmlFor="carnet-titre">
            {t.library.notebookTitle}
          </label>
          <input
            id="carnet-titre"
            className="nb-champ"
            value={titre}
            onChange={(evenement) => setTitre(evenement.target.value)}
          />
          <label className="nb-texte-attenue block text-xs" htmlFor="carnet-url">
            {t.library.notebookUrl}
          </label>
          <input
            id="carnet-url"
            type="url"
            className="nb-champ"
            value={url}
            onChange={(evenement) => setUrl(evenement.target.value)}
          />
          <label className="nb-texte-attenue block text-xs" htmlFor="carnet-dossier">
            {t.library.folders}
          </label>
          <select
            id="carnet-dossier"
            className="nb-champ"
            value={dossierId}
            onChange={(evenement) => setDossierId(evenement.target.value)}
          >
            <option value="">{t.library.rootFolder}</option>
            {dossiers.map((dossier) => (
              <option key={dossier.id} value={dossier.id}>
                {dossier.name}
              </option>
            ))}
          </select>
          <p className="nb-texte-attenue text-xs">{t.library.tags}</p>
          <div className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                aria-pressed={tagIds.includes(tag.id)}
                onClick={() => basculerTag(tag.id)}
                className={`nb-focus rounded-full border px-2 py-1 text-xs ${
                  tagIds.includes(tag.id) ? 'bg-primary/20' : 'border-bordure'
                }`}
                style={{ color: tag.color, borderColor: tag.color }}
              >
                {tag.name}
              </button>
            ))}
          </div>
          <label className="nb-texte-attenue block text-xs" htmlFor="carnet-notes">
            {t.common.notes} ({t.common.optional})
          </label>
          <textarea
            id="carnet-notes"
            className="nb-champ min-h-16 resize-y"
            value={notes}
            onChange={(evenement) => setNotes(evenement.target.value)}
          />
          <Button icon="check" onClick={() => void enregistrer()} disabled={!titre.trim() || !url.trim()}>
            {t.common.save}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <input
          type="search"
          aria-label={t.common.search}
          className="nb-champ"
          placeholder={t.common.search}
          value={recherche}
          onChange={(evenement) => setRecherche(evenement.target.value)}
        />
        <select
          className="nb-champ"
          value={filtreDossier}
          onChange={(evenement) => setFiltreDossier(evenement.target.value)}
        >
          <option value="">{t.library.filterFolder}</option>
          {dossiers.map((dossier) => (
            <option key={dossier.id} value={dossier.id}>
              {dossier.name}
            </option>
          ))}
        </select>
        <select
          className="nb-champ"
          value={filtreTag}
          onChange={(evenement) => setFiltreTag(evenement.target.value)}
        >
          <option value="">{t.library.filterTag}</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
      </div>
      <select className="nb-champ" value={tri} onChange={(evenement) => setTri(evenement.target.value as Tri)}>
        <option value="recent">{t.library.sortRecent}</option>
        <option value="oldest">{t.library.sortOldest}</option>
        <option value="title">{t.library.sortTitle}</option>
      </select>

      {visibles.length === 0 ? (
        <EmptyState icon="library" title={t.empty.noNotebooks} description={t.empty.noNotebooksText} />
      ) : (
        <ul className="space-y-2">
          {visibles.map((carnet) => {
            const dossier = dossiers.find((candidat) => candidat.id === carnet.folderId);
            return (
              <li key={carnet.id} className="rounded-lg border border-bordure bg-fond p-3">
                <div className="flex items-start gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-texte">{carnet.title}</span>
                    <span className="block truncate text-[10px] text-texte-muted">{carnet.url}</span>
                  </span>
                  <button
                    type="button"
                    className="nb-focus rounded p-1 text-secondary hover:bg-primary/10"
                    aria-label={`${t.library.openNotebook} ${carnet.title}`}
                    onClick={() => void chrome.tabs.create({ url: carnet.url })}
                  >
                    <Icon name="link" size={14} />
                  </button>
                  {carnet.role === 'viewer' ? (
                    <span className="rounded bg-bordure/50 px-1.5 py-1 text-[10px] text-texte-muted">
                      {t.library.readonly}
                    </span>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="nb-focus rounded p-1 text-texte-muted hover:text-secondary"
                        aria-label={`${t.common.edit} ${carnet.title}`}
                        onClick={() => ouvrirEdition(carnet.id)}
                      >
                        <Icon name="edit" size={14} />
                      </button>
                      <button
                        type="button"
                        className="nb-focus rounded p-1 text-texte-muted hover:text-erreur"
                        aria-label={`${t.common.delete} ${carnet.title}`}
                        onClick={() => void supprimer(carnet.id)}
                      >
                        <Icon name="trash" size={14} />
                      </button>
                    </>
                  )}
                </div>
                {(dossier || carnet.tagIds.length > 0 || carnet.notes) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {dossier && (
                      <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-secondary">
                        {dossier.name}
                      </span>
                    )}
                    {carnet.tagIds.map((id) => {
                      const tag = tags.find((candidat) => candidat.id === id);
                      return tag ? (
                        <span
                          key={id}
                          className="rounded-full border px-1.5 py-0.5 text-[10px]"
                          style={{ color: tag.color, borderColor: tag.color }}
                        >
                          {tag.name}
                        </span>
                      ) : null;
                    })}
                    {carnet.notes && (
                      <span className="text-[10px] italic text-texte-muted">{carnet.notes}</span>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
