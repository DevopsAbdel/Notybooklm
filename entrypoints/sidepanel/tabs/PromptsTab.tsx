import { useEffect, useMemo, useRef, useState } from 'react';

import { nanoid } from 'nanoid';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import EmptyState from '~/components/ui/EmptyState';
import Icon from '~/components/ui/Icon';
import { creerPromptsExemples } from '~/lib/defaults';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';
import { sendToBackground } from '~/types/messages';

export default function PromptsTab() {
  const prompts = useAppStore((state) => state.data?.prompts ?? []);
  const tags = useAppStore((state) => state.data?.tags ?? []);
  const modifier = useAppStore((state) => state.modifierDonnees);

  const [formOuvert, setFormOuvert] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [titre, setTitre] = useState('');
  const [contenu, setContenu] = useState('');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [favori, setFavori] = useState(false);
  const [recherche, setRecherche] = useState('');
  const [favorisSeulement, setFavorisSeulement] = useState(false);
  const [filtreTag, setFiltreTag] = useState('');
  const [copieId, setCopieId] = useState<string | null>(null);
  const timerCopie = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerCopie.current !== null) window.clearTimeout(timerCopie.current);
    },
    [],
  );

  const visibles = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    return prompts.filter((prompt) => {
      if (favorisSeulement && !prompt.favorite) return false;
      if (filtreTag && !prompt.tagIds.includes(filtreTag)) return false;
      if (!terme) return true;
      return [prompt.title, prompt.content].some((champ) =>
        champ.toLocaleLowerCase().includes(terme),
      );
    });
  }, [prompts, recherche, favorisSeulement, filtreTag]);

  function reinitialiser() {
    setFormOuvert(false);
    setEdition(null);
    setTitre('');
    setContenu('');
    setTagIds([]);
    setFavori(false);
  }

  function ouvrirEdition(id: string) {
    const prompt = prompts.find((candidat) => candidat.id === id);
    if (!prompt) return;
    setEdition(id);
    setTitre(prompt.title);
    setContenu(prompt.content);
    setTagIds([...prompt.tagIds]);
    setFavori(prompt.favorite);
    setFormOuvert(true);
  }

  async function enregistrer() {
    if (!titre.trim() || !contenu.trim()) return;
    await modifier((brouillon) => {
      if (edition) {
        const cible = brouillon.prompts.find((prompt) => prompt.id === edition);
        if (cible) {
          cible.title = titre.trim();
          cible.content = contenu.trim();
          cible.tagIds = tagIds;
          cible.favorite = favori;
          cible.updatedAt = Date.now();
        }
      } else {
        const maintenant = Date.now();
        brouillon.prompts.push({
          id: nanoid(),
          title: titre.trim(),
          content: contenu.trim(),
          tagIds,
          favorite: favori,
          createdAt: maintenant,
          updatedAt: maintenant,
        });
      }
    });
    notify.success(t.toast.saved);
    reinitialiser();
  }

  async function supprimer(id: string) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await modifier((brouillon) => {
      brouillon.prompts = brouillon.prompts.filter((prompt) => prompt.id !== id);
    });
    notify.success(t.toast.deleted);
  }

  async function basculerFavori(id: string) {
    await modifier((brouillon) => {
      const cible = brouillon.prompts.find((prompt) => prompt.id === id);
      if (cible) cible.favorite = !cible.favorite;
    });
  }

  async function copier(promptId: string, texte: string) {
    try {
      await navigator.clipboard.writeText(texte);
      setCopieId(promptId);
      if (timerCopie.current !== null) window.clearTimeout(timerCopie.current);
      timerCopie.current = window.setTimeout(() => setCopieId(null), 1_500);
      notify.success(t.prompts.copySuccess);
    } catch {
      notify.error(t.common.unknownError);
    }
  }

  async function injecter(texte: string) {
    const onglet = await sendToBackground({ type: 'FIND_NOTEBOOK_TAB' });
    if (!onglet.ok || !onglet.data) {
      notify.error(t.errors.noNotebookTab);
      return;
    }
    const resultat = await sendToBackground({
      type: 'INJECT_PROMPT',
      tabId: onglet.data.tabId,
      text: texte,
    });
    if (!resultat.ok) notify.error(resultat.error.message);
    else notify.success(t.prompts.injectSuccess);
  }

  async function reinitialiserExemples() {
    await modifier((brouillon) => {
      brouillon.prompts.push(...creerPromptsExemples());
    });
    notify.success(t.prompts.examplesReset);
  }

  function basculerTag(id: string) {
    setTagIds((precedent) =>
      precedent.includes(id) ? precedent.filter((candidat) => candidat !== id) : [...precedent, id],
    );
  }

  return (
    <div className="space-y-4">
      <Card title={t.prompts.title} description={t.prompts.description}>
        <Button
          icon={formOuvert ? 'x' : 'plus'}
          variante={formOuvert ? 'secondaire' : 'primaire'}
          onClick={() => (formOuvert ? reinitialiser() : setFormOuvert(true))}
        >
          {formOuvert ? t.common.cancel : t.prompts.newPrompt}
        </Button>

        {formOuvert && (
          <div className="mt-3 space-y-2 rounded-lg border border-primary/40 bg-fond p-3">
            <label className="nb-texte-attenue block text-xs" htmlFor="prompt-titre">
              {t.prompts.promptTitle}
            </label>
            <input
              id="prompt-titre"
              className="nb-champ"
              value={titre}
              onChange={(evenement) => setTitre(evenement.target.value)}
            />
            <label className="nb-texte-attenue block text-xs" htmlFor="prompt-contenu">
              {t.prompts.promptContent}
            </label>
            <textarea
              id="prompt-contenu"
              className="nb-champ min-h-24 resize-y"
              value={contenu}
              onChange={(evenement) => setContenu(evenement.target.value)}
            />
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
            <label className="flex items-center gap-2 text-xs text-texte">
              <input
                type="checkbox"
                className="accent-primary"
                checked={favori}
                onChange={(evenement) => setFavori(evenement.target.checked)}
              />
              {t.prompts.favoritesOnly}
            </label>
            <Button icon="check" disabled={!titre.trim() || !contenu.trim()} onClick={() => void enregistrer()}>
              {t.common.save}
            </Button>
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
        <label className="mt-2 flex items-center gap-2 text-xs text-texte">
          <input
            type="checkbox"
            className="accent-primary"
            checked={favorisSeulement}
            onChange={(evenement) => setFavorisSeulement(evenement.target.checked)}
          />
          {t.prompts.favoritesOnly}
        </label>
        <Button
          className="mt-2"
          variante="secondaire"
          icon="sparkles"
          onClick={() => void reinitialiserExemples()}
        >
          {t.prompts.resetExamples}
        </Button>
      </Card>

      {visibles.length === 0 ? (
        <EmptyState icon="prompts" title={t.empty.noPrompts} description={t.empty.noPromptsText} />
      ) : (
        <ul className="space-y-2">
          {visibles.map((prompt) => (
            <li key={prompt.id} className="rounded-lg border border-bordure bg-surface p-3">
              <div className="flex items-start gap-2">
                <button
                  type="button"
                  className={`nb-focus rounded p-1 ${
                    prompt.favorite ? 'text-avertissement' : 'text-texte-muted hover:text-avertissement'
                  }`}
                  aria-label={t.prompts.favoritesOnly}
                  aria-pressed={prompt.favorite}
                  onClick={() => void basculerFavori(prompt.id)}
                >
                  <Icon name="star" size={16} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-texte">{prompt.title}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-texte-muted">
                    {prompt.content}
                  </p>
                </div>
                <button
                  type="button"
                  className="nb-focus rounded p-1 text-texte-muted hover:text-secondary"
                  aria-label={`${t.common.edit} ${prompt.title}`}
                  onClick={() => ouvrirEdition(prompt.id)}
                >
                  <Icon name="edit" size={14} />
                </button>
                <button
                  type="button"
                  className="nb-focus rounded p-1 text-texte-muted hover:text-erreur"
                  aria-label={`${t.common.delete} ${prompt.title}`}
                  onClick={() => void supprimer(prompt.id)}
                >
                  <Icon name="trash" size={14} />
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <Button
                  variante="secondaire"
                  icon={copieId === prompt.id ? 'check' : 'copy'}
                  onClick={() => void copier(prompt.id, prompt.content)}
                >
                  {copieId === prompt.id ? t.common.copied : t.common.copy}
                </Button>
                <Button icon="sparkles" onClick={() => void injecter(prompt.content)}>
                  {t.common.inject}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
