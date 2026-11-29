import { useState } from 'react';

import { nanoid } from 'nanoid';

import Button from '~/components/ui/Button';
import { COMPTE_LOCAL } from '~/lib/defaults';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';

export default function FolderManager() {
  const dossiers = useAppStore((state) => state.data?.folders ?? []);
  const modifier = useAppStore((state) => state.modifierDonnees);
  const [nom, setNom] = useState('');
  const [parentId, setParentId] = useState('');
  const [edition, setEdition] = useState<string | null>(null);

  function reinitialiser() {
    setNom('');
    setParentId('');
    setEdition(null);
  }

  async function enregistrer() {
    const titre = nom.trim();
    if (!titre) return;
    await modifier((brouillon) => {
      if (edition) {
        const cible = brouillon.folders.find((dossier) => dossier.id === edition);
        if (cible) {
          cible.name = titre;
          cible.parentId = parentId || null;
        }
      } else {
        brouillon.folders.push({
          id: nanoid(),
          name: titre,
          parentId: parentId || null,
          createdAt: Date.now(),
          accountKey: COMPTE_LOCAL,
          notebookId: null,
        });
      }
    });
    notify.success(t.toast.saved);
    reinitialiser();
  }

  async function supprimer(id: string) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await modifier((brouillon) => {
      brouillon.folders = brouillon.folders.filter(
        (dossier) => dossier.id !== id && dossier.parentId !== id,
      );
      brouillon.notebooks.forEach((carnet) => {
        if (carnet.folderId === id) carnet.folderId = null;
      });
    });
    notify.success(t.toast.deleted);
    if (edition === id) reinitialiser();
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-bordure bg-fond p-3">
        <label className="nb-texte-attenue block text-xs" htmlFor="dossier-nom">
          {t.library.folderName}
        </label>
        <input
          id="dossier-nom"
          className="nb-champ mt-1"
          value={nom}
          onChange={(evenement) => setNom(evenement.target.value)}
          onKeyDown={(evenement) => {
            if (evenement.key === 'Enter') void enregistrer();
          }}
        />
        <label className="nb-texte-attenue mt-2 block text-xs" htmlFor="dossier-parent">
          {t.library.parentFolder}
        </label>
        <select
          id="dossier-parent"
          className="nb-champ mt-1"
          value={parentId}
          onChange={(evenement) => setParentId(evenement.target.value)}
        >
          <option value="">{t.library.rootFolder}</option>
          {dossiers
            .filter((dossier) => dossier.id !== edition && dossier.parentId === null)
            .map((dossier) => (
              <option key={dossier.id} value={dossier.id}>
                {dossier.name}
              </option>
            ))}
        </select>
        <div className="mt-2 flex gap-2">
          <Button icon="plus" onClick={() => void enregistrer()} disabled={!nom.trim()}>
            {edition ? t.common.save : t.library.newFolder}
          </Button>
          {edition && (
            <Button variante="secondaire" onClick={reinitialiser}>
              {t.common.cancel}
            </Button>
          )}
        </div>
      </div>

      {dossiers.length === 0 ? (
        <EmptyState icon="folder" title={t.empty.noFolders} description={t.empty.noFoldersText} />
      ) : (
        <ul className="space-y-1.5">
          {dossiers.map((dossier) => {
            const parent = dossiers.find((candidat) => candidat.id === dossier.parentId);
            return (
              <li
                key={dossier.id}
                className="flex items-center gap-2 rounded-lg border border-bordure bg-fond p-2"
              >
                <Icon name="folder" size={16} className="text-secondary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-texte">{dossier.name}</span>
                  {parent && (
                    <span className="block text-[10px] text-texte-muted">↳ {parent.name}</span>
                  )}
                </span>
                <button
                  type="button"
                  className="nb-focus rounded p-1 text-texte-muted hover:text-secondary"
                  aria-label={`${t.common.edit} ${dossier.name}`}
                  onClick={() => {
                    setEdition(dossier.id);
                    setNom(dossier.name);
                    setParentId(dossier.parentId ?? '');
                  }}
                >
                  <Icon name="edit" size={14} />
                </button>
                <button
                  type="button"
                  className="nb-focus rounded p-1 text-texte-muted hover:text-erreur"
                  aria-label={`${t.common.delete} ${dossier.name}`}
                  onClick={() => void supprimer(dossier.id)}
                >
                  <Icon name="trash" size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
