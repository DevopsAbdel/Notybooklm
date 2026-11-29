/** Vue d'impression du chat : JSX uniquement, aucune injection de HTML brut. */
import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';

import * as katex from 'katex';

import 'katex/dist/katex.min.css';
import '~/assets/styles/chat-print.css';

import { decouperReponse } from '~/lib/exports/chat-export';
import { t } from '~/lib/i18n';

import type { BlocReponse } from '~/lib/exports/chat-export';
import type { ChatTour } from '~/types/models';

interface ChatPrintViewProps {
  tours: readonly ChatTour[];
  idsSelectionnes: readonly string[];
}

/** KaTeX écrit dans un nœud vide dédié : trust:false, aucune URL exécutable. */
function Formule({ latex, affichage }: { latex: string; affichage: boolean }) {
  const cible = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!cible.current) return;
    katex.render(latex, cible.current, {
      displayMode: affichage,
      throwOnError: false,
      trust: false,
      strict: false,
    });
  }, [latex, affichage]);

  return <span ref={cible} className={affichage ? 'block' : undefined} />;
}

function Titre({ niveau, texte }: { niveau: number; texte: string }) {
  switch (niveau) {
    case 1:
      return <h1>{texte}</h1>;
    case 2:
      return <h2>{texte}</h2>;
    case 3:
      return <h3>{texte}</h3>;
    case 4:
      return <h4>{texte}</h4>;
    case 5:
      return <h5>{texte}</h5>;
    default:
      return <h6>{texte}</h6>;
  }
}

function Bloc({ bloc }: { bloc: BlocReponse }): ReactNode {
  switch (bloc.type) {
    case 'texte':
      return <p>{bloc.texte}</p>;
    case 'titre':
      return <Titre niveau={bloc.niveau} texte={bloc.texte} />;
    case 'liste':
      return bloc.ordonnee ? (
        <ol className="ml-5 list-decimal">
          {bloc.elements.map((element, index) => (
            <li key={`${index}-${element}`}>{element}</li>
          ))}
        </ol>
      ) : (
        <ul className="ml-5 list-disc">
          {bloc.elements.map((element, index) => (
            <li key={`${index}-${element}`}>{element}</li>
          ))}
        </ul>
      );
    case 'code':
      return (
        <pre>
          <code className={bloc.langue ? `language-${bloc.langue}` : undefined}>{bloc.texte}</code>
        </pre>
      );
    case 'tableau':
      return (
        <table>
          <thead>
            <tr>
              {bloc.entete.map((cellule, index) => (
                <th key={`${index}-${cellule}`}>{cellule}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bloc.lignes.map((ligne, indexLigne) => (
              <tr key={indexLigne}>
                {ligne.map((cellule, indexCellule) => (
                  <td key={`${indexLigne}-${indexCellule}`}>{cellule}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'equation':
      return <Formule latex={bloc.latex} affichage={bloc.affichage} />;
  }
}

export default function ChatPrintView({ tours, idsSelectionnes }: ChatPrintViewProps) {
  const retenus = useMemo(() => new Set(idsSelectionnes), [idsSelectionnes]);
  const affiches = tours.filter((tour) => retenus.has(tour.id));

  if (affiches.length === 0) {
    return <p className="text-xs text-texte-muted">{t.exports.chat.empty}</p>;
  }

  return (
    <article className="nb-chat-print" aria-label={t.exports.chat.title}>
      {affiches.map((tour) => (
        <section key={tour.id}>
          <p className="text-xs font-semibold uppercase tracking-wide text-secondary">
            {t.exports.chat.question}
          </p>
          <h3>{tour.question.trim() || t.exports.md.untitled}</h3>
          {decouperReponse(tour.reponseHtml).map((bloc, index) => (
            <Bloc key={index} bloc={bloc} />
          ))}
          {tour.citations.length > 0 && (
            <div className="nb-sources mt-2">
              <p>
                <strong>{t.exports.chat.sourcesTitle}</strong>
              </p>
              <ul className="ml-5 list-disc">
                {tour.citations.map((citation, index) => (
                  <li key={`${index}-${citation.titre}`}>
                    {citation.titre.trim() || t.exports.md.untitled}
                    {citation.url ? ` — ${citation.url}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}
    </article>
  );
}
