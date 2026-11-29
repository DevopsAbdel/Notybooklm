import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import Icon from '~/components/ui/Icon';
import { t } from '~/lib/i18n';
import { sendToBackground } from '~/types/messages';

import type {
  FiltreCategorie,
  FiltresRecherche,
  ResultatRecherche,
  SourceKind,
} from '~/types/models';

const CATEGORIES: readonly FiltreCategorie[] = ['tout', 'carnet', 'source', 'tag', 'dossier'];
const KINDS: readonly SourceKind[] = ['url', 'pdf', 'video', 'file', 'unknown'];
const DELAI_DEBOUNCE = 180;

const PLURIEL_CATEGORIE: Readonly<Record<FiltreCategorie, keyof typeof t.dashboard.search.categories>> = {
  tout: 'tout',
  carnet: 'carnets',
  source: 'sources',
  tag: 'tags',
  dossier: 'dossiers',
};

function libelleCategorie(categorie: FiltreCategorie): string {
  return t.dashboard.search.categories[PLURIEL_CATEGORIE[categorie]];
}

function libelleKind(kind: SourceKind): string {
  return t.dashboard.search.kinds[kind];
}

/** Surlignage JSX pur : aucun HTML injecté, aucune chaîne parsée. */
function Surlignage({
  texte,
  indices,
}: {
  texte: string;
  indices: ResultatRecherche['correspondances'][number]['indices'];
}) {
  if (indices.length === 0) return <>{texte}</>;
  const segments: ReactNode[] = [];
  let curseur = 0;
  for (const [debut, fin] of [...indices].sort((a, b) => a[0] - b[0])) {
    if (debut < curseur || fin > texte.length) continue;
    if (debut > curseur) segments.push(texte.slice(curseur, debut));
    segments.push(
      <mark
        key={`${debut}-${fin}`}
        className="rounded bg-primary/30 px-0.5 font-semibold text-texte"
      >
        {texte.slice(debut, fin)}
      </mark>,
    );
    curseur = fin;
  }
  if (curseur < texte.length) segments.push(texte.slice(curseur));
  return <>{segments}</>;
}

function correspondances(resultat: ResultatRecherche, champ: 'titre' | 'url' | 'texte') {
  return resultat.correspondances.find((correspondance) => correspondance.champ === champ)?.indices ?? [];
}

export default function GlobalSearch() {
  const [requete, setRequete] = useState('');
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [filtres, setFiltres] = useState<FiltresRecherche>({ categorie: 'tout', kinds: [] });
  const [actif, setActif] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const champRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!requete.trim()) {
      setResultats([]);
      setErreur(null);
      setEnCours(false);
      return;
    }
    let annule = false;
    setEnCours(true);
    const minuteur = setTimeout(() => {
      void sendToBackground({ type: 'SEARCH_GLOBAL', requete, filtres }).then((resultat) => {
        if (annule) return;
        if (resultat.ok) {
          setResultats(resultat.data);
          setErreur(null);
        } else {
          setResultats([]);
          setErreur(resultat.error.message);
        }
        setActif(0);
        setEnCours(false);
      });
    }, DELAI_DEBOUNCE);
    return () => {
      annule = true;
      clearTimeout(minuteur);
    };
  }, [requete, filtres]);

  const naviguer = useCallback((resultat: ResultatRecherche | undefined) => {
    if (!resultat) return;
    const cible =
      document.getElementById(resultat.cible) ??
      document.getElementById(`resultat-recherche-${resultat.categorie}-${resultat.id}`);
    cible?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    cible?.querySelector<HTMLElement>('.nb-focus')?.focus();
  }, []);

  useEffect(() => {
    function surClavier(evenement: KeyboardEvent) {
      const element = evenement.target as HTMLElement | null;
      const dansChamp =
        element?.tagName === 'INPUT' ||
        element?.tagName === 'TEXTAREA' ||
        element?.isContentEditable === true;
      const raccourci =
        (evenement.key === '/' && !dansChamp) ||
        (evenement.key.toLowerCase() === 'k' && (evenement.ctrlKey || evenement.metaKey));

      if (raccourci) {
        evenement.preventDefault();
        champRef.current?.focus();
        return;
      }
      if (evenement.key === 'Escape' && (document.activeElement === champRef.current || requete)) {
        evenement.preventDefault();
        setRequete('');
        setResultats([]);
        setActif(0);
        champRef.current?.blur();
        return;
      }
      if (document.activeElement !== champRef.current || resultats.length === 0) return;
      if (evenement.key === 'ArrowDown' || evenement.key === 'ArrowUp') {
        evenement.preventDefault();
        const delta = evenement.key === 'ArrowDown' ? 1 : -1;
        setActif((index) => (index + delta + resultats.length) % resultats.length);
      } else if (evenement.key === 'Enter') {
        evenement.preventDefault();
        naviguer(resultats[actif]);
      }
    }
    window.addEventListener('keydown', surClavier);
    return () => window.removeEventListener('keydown', surClavier);
  }, [resultats, actif, requete, naviguer]);

  function basculerKind(kind: SourceKind) {
    setFiltres((etat) => ({
      ...etat,
      kinds: etat.kinds.includes(kind)
        ? etat.kinds.filter((candidat) => candidat !== kind)
        : [...etat.kinds, kind],
    }));
  }

  return (
    <section
      aria-label={t.dashboard.search.label}
      className="border-b border-bordure bg-surface/60 px-6 py-3"
    >
      <div className="mx-auto w-full max-w-6xl space-y-2">
        <div className="flex items-center gap-2 rounded-lg border border-bordure bg-fond px-3 py-2">
          <Icon name="search" size={16} />
          <input
            ref={champRef}
            type="search"
            value={requete}
            aria-label={t.dashboard.search.label}
            placeholder={t.dashboard.search.placeholder}
            onChange={(evenement) => setRequete(evenement.target.value)}
            className="nb-focus min-w-0 flex-1 bg-transparent text-sm text-texte placeholder:text-texte-muted"
          />
          <span className="hidden rounded border border-bordure px-1.5 py-0.5 text-[10px] text-texte-muted sm:inline">
            {t.dashboard.search.shortcut}
          </span>
          {requete && (
            <button
              type="button"
              className="nb-focus rounded p-1 text-texte-muted hover:text-texte"
              aria-label={t.dashboard.search.clear}
              onClick={() => {
                setRequete('');
                setResultats([]);
                champRef.current?.focus();
              }}
            >
              <Icon name="x" size={14} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div role="group" aria-label={t.dashboard.search.label} className="flex flex-wrap gap-1">
            {CATEGORIES.map((categorie) => (
              <button
                key={categorie}
                type="button"
                className={`nb-focus rounded-full border px-2 py-1 text-[11px] ${
                  filtres.categorie === categorie
                    ? 'border-primary bg-primary/20 text-secondary'
                    : 'border-bordure text-texte-muted hover:text-texte'
                }`}
                aria-pressed={filtres.categorie === categorie}
                onClick={() => setFiltres((etat) => ({ ...etat, categorie }))}
              >
                {libelleCategorie(categorie)}
              </button>
            ))}
          </div>
          {(filtres.categorie === 'tout' || filtres.categorie === 'source') && (
            <div role="group" aria-label={t.dashboard.search.kinds.url} className="flex flex-wrap gap-1">
              {KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className={`nb-focus rounded-full border px-2 py-1 text-[11px] ${
                    filtres.kinds.includes(kind)
                      ? 'border-secondary bg-primary/15 text-secondary'
                      : 'border-bordure text-texte-muted hover:text-texte'
                  }`}
                  aria-pressed={filtres.kinds.includes(kind)}
                  onClick={() => basculerKind(kind)}
                >
                  {libelleKind(kind)}
                </button>
              ))}
            </div>
          )}
        </div>

        <p aria-live="polite" className="text-[11px] text-texte-muted">
          {enCours
            ? t.app.loading
            : resultats.length > 0
              ? t.dashboard.search.resultCount.replace('{count}', String(resultats.length))
              : t.dashboard.search.navigateHint}
        </p>
        {erreur && (
          <p role="alert" className="text-xs text-erreur">
            {erreur}
          </p>
        )}

        {requete && !enCours && resultats.length === 0 && !erreur && (
          <div className="rounded-lg border border-bordure p-3">
            <p className="text-sm font-semibold text-texte">{t.dashboard.search.noResults}</p>
            <p className="nb-texte-attenue text-xs">{t.dashboard.search.noResultsText}</p>
          </div>
        )}

        {resultats.length > 0 && (
          <ul role="listbox" aria-label={t.dashboard.search.label} className="max-h-72 space-y-1 overflow-y-auto">
            {resultats.map((resultat, index) => (
              <li
                key={`${resultat.categorie}-${resultat.id}`}
                id={`resultat-recherche-${resultat.categorie}-${resultat.id}`}
                role="option"
                aria-selected={index === actif}
                onMouseEnter={() => setActif(index)}
                onClick={() => naviguer(resultat)}
                className={`cursor-pointer rounded-lg border px-3 py-2 text-xs ${
                  index === actif
                    ? 'border-primary bg-primary/10'
                    : 'border-bordure bg-fond hover:border-secondary'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-secondary">
                    {libelleCategorie(resultat.categorie)}
                  </span>
                  {resultat.kind && (
                    <span className="rounded bg-bordure/50 px-1.5 py-0.5 text-[10px] text-texte-muted">
                      {libelleKind(resultat.kind)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-semibold text-texte">
                    <Surlignage texte={resultat.titre} indices={correspondances(resultat, 'titre')} />
                  </span>
                </div>
                {resultat.url && (
                  <p className="mt-1 truncate text-[10px] text-texte-muted">
                    <Surlignage texte={resultat.url} indices={correspondances(resultat, 'url')} />
                  </p>
                )}
                {resultat.contexte && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-texte-muted">
                    <span className="mr-1 font-semibold">{t.dashboard.search.context} :</span>
                    <Surlignage texte={resultat.contexte} indices={correspondances(resultat, 'texte')} />
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
