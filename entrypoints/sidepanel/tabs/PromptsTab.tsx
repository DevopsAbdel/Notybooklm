import { useEffect, useMemo, useRef, useState } from "react";

import { nanoid } from "nanoid";

import Button from "~/components/ui/Button";
import Card from "~/components/ui/Card";
import EmptyState from "~/components/ui/EmptyState";
import Icon from "~/components/ui/Icon";
import { creerPromptsExemples } from "~/lib/defaults";
import { t } from "~/lib/i18n";
import { normaliserShortcode } from "~/lib/storage";
import { notify } from "~/lib/toast";
import { useAppStore } from "~/lib/store";
import { sendToBackground } from "~/types/messages";

import type { Prompt } from "~/types/models";

function telechargerJson(nom: string, contenu: string): void {
  const blob = new Blob([contenu], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.append(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

export default function PromptsTab() {
  const prompts = useAppStore((state) => state.data?.prompts ?? []);
  const tags = useAppStore((state) => state.data?.tags ?? []);
  const modifier = useAppStore((state) => state.modifierDonnees);

  const [formOuvert, setFormOuvert] = useState(false);
  const [edition, setEdition] = useState<string | null>(null);
  const [titre, setTitre] = useState("");
  const [shortcode, setShortcode] = useState("");
  const [contenu, setContenu] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [favori, setFavori] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [favorisSeulement, setFavorisSeulement] = useState(false);
  const [filtreTag, setFiltreTag] = useState("");
  const [copieId, setCopieId] = useState<string | null>(null);
  const timerCopie = useRef<number | null>(null);
  const fichierRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => {
    if (timerCopie.current !== null) window.clearTimeout(timerCopie.current);
  }, []);

  const visibles = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    return prompts.filter((prompt) => {
      if (favorisSeulement && !prompt.favorite) return false;
      if (filtreTag && !prompt.tagIds.includes(filtreTag)) return false;
      if (!terme) return true;
      return [prompt.title, prompt.content, prompt.shortcode].some((champ) => champ.toLocaleLowerCase().includes(terme));
    });
  }, [prompts, recherche, favorisSeulement, filtreTag]);

  function reinitialiser() {
    setFormOuvert(false);
    setEdition(null);
    setTitre("");
    setShortcode("");
    setContenu("");
    setTagIds([]);
    setFavori(false);
  }

  function ouvrirEdition(id: string) {
    const prompt = prompts.find((candidat) => candidat.id === id);
    if (!prompt) return;
    setEdition(id);
    setTitre(prompt.title);
    setShortcode(prompt.shortcode ?? "");
    setContenu(prompt.content);
    setTagIds([...prompt.tagIds]);
    setFavori(prompt.favorite);
    setFormOuvert(true);
  }

  async function enregistrer() {
    if (!titre.trim() || !contenu.trim()) return;
    const sc = normaliserShortcode(shortcode);
    const doublon = prompts.some((p) => p.shortcode === sc && p.id !== edition);
    if (sc && doublon) { notify.error(t.prompts.duplicateShortcode); return; }
    if (!edition && prompts.length >= 100) { notify.error(t.prompts.limitReached); return; }
    await modifier((brouillon) => {
      if (edition) {
        const cible = brouillon.prompts.find((prompt) => prompt.id === edition);
        if (cible) {
          cible.title = titre.trim();
          cible.shortcode = sc;
          cible.content = contenu.trim();
          cible.tagIds = tagIds;
          cible.favorite = favori;
          cible.updatedAt = Date.now();
        }
      } else {
        const maintenant = Date.now();
        brouillon.prompts.push({ id: nanoid(), title: titre.trim(), shortcode: sc, content: contenu.trim(), tagIds, favorite: favori, createdAt: maintenant, updatedAt: maintenant });
      }
    });
    notify.success(t.toast.saved);
    reinitialiser();
  }

  async function supprimer(id: string) {
    if (!window.confirm(t.common.confirmDelete)) return;
    await modifier((brouillon) => { brouillon.prompts = brouillon.prompts.filter((prompt) => prompt.id !== id); });
    notify.success(t.toast.deleted);
  }

  async function basculerFavori(id: string) {
    await modifier((brouillon) => { const cible = brouillon.prompts.find((prompt) => prompt.id === id); if (cible) cible.favorite = !cible.favorite; });
  }

  async function copier(promptId: string, texte: string) {
    try {
      await navigator.clipboard.writeText(texte);
      setCopieId(promptId);
      if (timerCopie.current !== null) window.clearTimeout(timerCopie.current);
      timerCopie.current = window.setTimeout(() => setCopieId(null), 1500);
      notify.success(t.prompts.copySuccess);
    } catch { notify.error(t.common.unknownError); }
  }

  async function injecter(texte: string) {
    const onglet = await sendToBackground({ type: "FIND_NOTEBOOK_TAB" });
    if (!onglet.ok || !onglet.data) { notify.error(t.errors.noNotebookTab); return; }
    const resultat = await sendToBackground({ type: "INJECT_PROMPT", tabId: onglet.data.tabId, text: texte });
    if (!resultat.ok) notify.error(resultat.error.message); else notify.success(t.prompts.injectSuccess);
  }

  async function reinitialiserExemples() {
    await modifier((brouillon) => {
      const existants = new Set(brouillon.prompts.map((p) => `${p.title}::${p.shortcode}`));
      for (const ex of creerPromptsExemples()) {
        const cle = `${ex.title}::${ex.shortcode}`;
        if (!existants.has(cle)) { brouillon.prompts.push(ex); existants.add(cle); }
      }
    });
    notify.success(t.prompts.examplesReset);
  }

  function basculerTag(id: string) {
    setTagIds((precedent) => (precedent.includes(id) ? precedent.filter((candidat) => candidat !== id) : [...precedent, id]));
  }

  async function exporterPrompts() {
    telechargerJson(`notebooklm-violet-prompts-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ schemaVersion: 1, prompts }, null, 2));
    notify.success(t.prompts.exportSuccess);
  }

  async function importerPrompts(fichier: File | undefined) {
    if (!fichier) return;
    try {
      const brut = JSON.parse(await fichier.text()) as { prompts?: Prompt[] };
      const liste = Array.isArray(brut.prompts) ? brut.prompts : [];
      if (liste.length === 0) throw new Error("vide");
      await modifier((brouillon) => {
        const existants = new Set(brouillon.prompts.map((p) => p.shortcode).filter(Boolean));
        for (const p of liste.slice(0, Math.max(0, 100 - brouillon.prompts.length))) {
          if (!p || !p.title || !p.content) continue;
          const sc = normaliserShortcode(String(p.shortcode ?? ""));
          if (sc && existants.has(sc)) continue;
          if (sc) existants.add(sc);
          brouillon.prompts.push({ id: nanoid(), title: String(p.title).slice(0, 120), shortcode: sc, content: String(p.content), tagIds: Array.isArray(p.tagIds) ? p.tagIds.filter((x): x is string => typeof x === "string") : [], favorite: Boolean(p.favorite), createdAt: typeof p.createdAt === "number" ? p.createdAt : Date.now(), updatedAt: Date.now() });
        }
      });
      notify.success(t.prompts.importSuccess);
    } catch { notify.error(t.prompts.invalidFile); }
    finally { if (fichierRef.current) fichierRef.current.value = ""; }
  }

  return (
    <div className="space-y-4">
      <Card title={t.prompts.title} description={t.prompts.description}>
        <div className="rounded-lg border border-avertissement/40 bg-avertissement/10 p-3 text-xs text-texte">
          <p>{t.prompts.backupWarning}</p>
          <button type="button" className="nb-focus mt-2 text-secondary underline" onClick={() => void sendToBackground({ type: "OPEN_DASHBOARD" })}>{t.prompts.backupLink}</button>
        </div>
        <p className="mt-3 text-xs text-texte-muted">{t.prompts.count.replace("{count}", String(prompts.length))}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button icon={formOuvert ? "x" : "plus"} variante={formOuvert ? "secondaire" : "primaire"} onClick={() => (formOuvert ? reinitialiser() : setFormOuvert(true))}>{formOuvert ? t.common.cancel : t.prompts.newPrompt}</Button>
          <Button variante="secondaire" icon="download" onClick={() => void exporterPrompts()}>{t.prompts.exportJson}</Button>
          <Button variante="secondaire" icon="upload" onClick={() => fichierRef.current?.click()}>{t.prompts.importJson}</Button>
          <input ref={fichierRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void importerPrompts(e.target.files?.[0])} />
        </div>
        {formOuvert && (
          <div className="mt-3 space-y-2 rounded-lg border border-primary/40 bg-fond p-3">
            <label className="nb-texte-attenue block text-xs" htmlFor="prompt-titre">{t.prompts.promptTitle}</label>
            <input id="prompt-titre" className="nb-champ" value={titre} onChange={(e) => setTitre(e.target.value)} />
            <label className="nb-texte-attenue block text-xs" htmlFor="prompt-shortcode">{t.prompts.promptShortcode}</label>
            <input id="prompt-shortcode" className="nb-champ" value={shortcode} placeholder="/resume" onChange={(e) => setShortcode(e.target.value)} onBlur={() => setShortcode(normaliserShortcode(shortcode))} />
            <p className="text-[11px] text-texte-muted">{t.prompts.promptShortcodeHint}</p>
            <label className="nb-texte-attenue block text-xs" htmlFor="prompt-contenu">{t.prompts.promptContent}</label>
            <textarea id="prompt-contenu" className="nb-champ min-h-24 resize-y" value={contenu} onChange={(e) => setContenu(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <button key={tag.id} type="button" aria-pressed={tagIds.includes(tag.id)} onClick={() => basculerTag(tag.id)} className={"nb-focus rounded-full border px-2 py-1 text-xs " + (tagIds.includes(tag.id) ? "bg-primary/20" : "border-bordure")} style={{ color: tag.color, borderColor: tag.color }}>{tag.name}</button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-texte"><input type="checkbox" className="accent-primary" checked={favori} onChange={(e) => setFavori(e.target.checked)} /> {t.prompts.favoritesOnly}</label>
            <Button icon="check" disabled={!titre.trim() || !contenu.trim() || (!edition && prompts.length >= 100)} onClick={() => void enregistrer()}>{t.common.save}</Button>
          </div>
        )}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input type="search" aria-label={t.common.search} className="nb-champ" placeholder={t.prompts.searchPlaceholder} value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          <select className="nb-champ" value={filtreTag} onChange={(e) => setFiltreTag(e.target.value)}><option value="">{t.library.filterTag}</option>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select>
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs text-texte"><input type="checkbox" className="accent-primary" checked={favorisSeulement} onChange={(e) => setFavorisSeulement(e.target.checked)} /> {t.prompts.favoritesOnly}</label>
        <Button className="mt-2" variante="secondaire" icon="sparkles" onClick={() => void reinitialiserExemples()}>{t.prompts.resetExamples}</Button>
      </Card>
      {visibles.length === 0 ? (
        <EmptyState icon="prompts" title={t.empty.noPrompts} description={t.empty.noPromptsText} />
      ) : (
        <ul className="space-y-2">
          {visibles.map((prompt) => (
            <li key={prompt.id} className="rounded-lg border border-bordure bg-surface p-3">
              <div className="flex items-start gap-2">
                <button type="button" className={"nb-focus rounded p-1 " + (prompt.favorite ? "text-avertissement" : "text-texte-muted hover:text-avertissement")} aria-label={t.prompts.favoritesOnly} aria-pressed={prompt.favorite} onClick={() => void basculerFavori(prompt.id)}><Icon name="star" size={16} /></button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-texte">{prompt.title}</p>
                  {prompt.shortcode && <p className="text-[11px] text-secondary">{prompt.shortcode}</p>}
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-texte-muted">{prompt.content}</p>
                </div>
                <button type="button" className="nb-focus rounded p-1 text-texte-muted hover:text-secondary" aria-label={t.common.edit + " " + prompt.title} onClick={() => ouvrirEdition(prompt.id)}><Icon name="edit" size={14} /></button>
                <button type="button" className="nb-focus rounded p-1 text-texte-muted hover:text-erreur" aria-label={t.common.delete + " " + prompt.title} onClick={() => void supprimer(prompt.id)}><Icon name="trash" size={14} /></button>
              </div>
              <div className="mt-2 flex gap-2">
                <Button variante="secondaire" icon={copieId === prompt.id ? "check" : "copy"} onClick={() => void copier(prompt.id, prompt.content)}>{copieId === prompt.id ? t.common.copied : t.common.copy}</Button>
                <Button icon="sparkles" onClick={() => void injecter(prompt.content)}>{t.common.inject}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}