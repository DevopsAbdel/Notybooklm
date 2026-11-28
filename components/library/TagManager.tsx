import { useState } from 'react';

import { nanoid } from 'nanoid';

import Button from '~/components/ui/Button';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { COULEURS_TAG } from '~/lib/defaults';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';

import type { TagColor } from '~/types/models';

export default function TagManager() {
  const tags = useAppStore((state) => state.data?.tags ?? []);
  const modifier = useAppStore((state) => state.modifierDonnees);
  const [nom, setNom] = useState('');
  const [couleur, setCouleur] = useState<TagColor>('#8B5CF6');
  const [edition, setEdition] = useState<string | null>(null);

  function reinitialiser() {
    setNom('');
    setCouleur('#8B5CF6');
    setEdition(null);
  }

  async function enregistrer() {
    const titre = nom.trim();
    if (!titre) return;
    await modifier((brouillon) => {
      if (edition) {
        const cible = brouillon.tags.find((tag) => tag.id === edition);
        if (cible) {
          cible.name = titre;
          cible.color = couleur;
        }
      } else {
        brouillon.tags.push({ id: nanoid(), name: titre, color: couleur, createdAt: Date.now() });
      }
    });
    notify.success(t.toast.saved);
    reinitialiser();
  }

  async function supprimer(id: string) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await modifier((brouillon) => {
      brouillon.tags = brouillon.tags.filter((tag) => tag.id !== id);
      brouillon.notebooks.forEach((carnet) => {
        carnet.tagIds = carnet.tagIds.filter((tagId) => tagId !== id);
      });
      brouillon.prompts.forEach((prompt) => {
        prompt.tagIds = prompt.tagIds.filter((tagId) => tagId !== id);
      });
    });
    notify.success(t.toast.deleted);
    if (edition === id) reinitialiser();
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-bordure bg-fond p-3">
        <label className="nb-texte-attenue block text-xs" htmlFor="tag-nom">
          {t.library.tagName}
        </label>
        <input
          id="tag-nom"
          className="nb-champ mt-1"
          value={nom}
          onChange={(evenement) => setNom(evenement.target.value)}
          onKeyDown={(evenement) => {
            if (evenement.key === 'Enter') void enregistrer();
          }}
        />
        <p className="nb-texte-attenue mt-2 text-xs">{t.library.color}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {COULEURS_TAG.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-label={`Couleur ${candidate}`}
              aria-pressed={couleur === candidate}
              onClick={() => setCouleur(candidate)}
              className={`nb-focus h-6 w-6 rounded-full border-2 transition-transform ${
                couleur === candidate ? 'scale-110 border-white' : 'border-transparent'
              }`}
              style={{ backgroundColor: candidate }}
            />
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <Button icon="plus" onClick={() => void enregistrer()} disabled={!nom.trim()}>
            {edition ? t.common.save : t.library.newTag}
          </Button>
          {edition && (
            <Button variante="secondaire" onClick={reinitialiser}>
              {t.common.cancel}
            </Button>
          )}
        </div>
      </div>

      {tags.length === 0 ? (
        <EmptyState icon="tag" title={t.empty.noTags} description={t.empty.noTagsText} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span
              key={tag.id}
              className="flex items-center gap-1 rounded-full border px-2 py-1 text-xs"
              style={{ borderColor: tag.color, color: tag.color }}
            >
              <button
                type="button"
                className="nb-focus"
                onClick={() => {
                  setEdition(tag.id);
                  setNom(tag.name);
                  setCouleur(tag.color);
                }}
              >
                {tag.name}
              </button>
              <button
                type="button"
                className="nb-focus rounded-full p-0.5 hover:bg-white/10"
                aria-label={`${t.common.delete} ${tag.name}`}
                onClick={() => void supprimer(tag.id)}
              >
                <Icon name="x" size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
