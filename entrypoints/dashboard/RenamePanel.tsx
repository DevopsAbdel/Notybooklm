import { useMemo, useState } from 'react';

import Button from '~/components/ui/Button';
import { t } from '~/lib/i18n';
import { calculerApercu, apercuValide } from '~/lib/rename';

import type { ElementRenommable, ModeRenommage, ReglesRenommage } from '~/lib/rename';

interface RenamePanelProps {
  titre: string;
  elements: readonly ElementRenommable[];
  existants?: readonly string[];
  onAppliquer: (updates: Array<{ id: string; nom: string }>) => Promise<void>;
  onFermer: () => void;
}

const MODES: ReadonlyArray<{ id: ModeRenommage; libelle: string }> = [
  { id: 'replace', libelle: t.dashboard.organization.modeReplace },
  { id: 'prefixSuffix', libelle: t.dashboard.organization.modePrefixSuffix },
  { id: 'custom', libelle: t.dashboard.organization.modeCustom },
];

export default function RenamePanel({
  titre,
  elements,
  existants = [],
  onAppliquer,
  onFermer,
}: RenamePanelProps) {
  const [mode, setMode] = useState<ModeRenommage>('replace');
  const [remplacement, setRemplacement] = useState('');
  const [prefixe, setPrefixe] = useState('');
  const [suffixe, setSuffixe] = useState('');
  const [modele, setModele] = useState('');
  const [selection, setSelection] = useState<Set<string>>(
    () => new Set(elements.map((element) => element.id)),
  );
  const [occupe, setOccupe] = useState(false);

  const regles: ReglesRenommage = { mode, remplacement, prefixe, suffixe, modele };
  const selectionnes = useMemo(
    () => elements.filter((element) => selection.has(element.id)),
    [elements, selection],
  );
  const apercus = useMemo(
    () => calculerApercu(selectionnes, regles, existants),
    [selectionnes, mode, remplacement, prefixe, suffixe, modele, existants],
  );
  const valide = apercuValide(apercus);

  function basculer(id: string) {
    setSelection((etat) => {
      const suivant = new Set(etat);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });
  }

  async function appliquer() {
    if (!valide) return;
    setOccupe(true);
    try {
      await onAppliquer(
        apercus.map((apercu) => ({ id: apercu.id, nom: apercu.apres })),
      );
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section aria-label={titre} className="rounded-lg border border-primary/30 bg-fond p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-texte">{titre}</h4>
        <button type="button" className="nb-focus rounded p-1 text-texte-muted" onClick={onFermer} aria-label={t.common.close}>
          ×
        </button>
      </div>

      <div role="group" aria-label={titre} className="mt-2 flex flex-wrap gap-1">
        {MODES.map((candidat) => (
          <button
            key={candidat.id}
            type="button"
            aria-pressed={mode === candidat.id}
            onClick={() => setMode(candidat.id)}
            className={`nb-focus rounded-full border px-2 py-1 text-[11px] ${
              mode === candidat.id
                ? 'border-primary bg-primary/20 text-secondary'
                : 'border-bordure text-texte-muted hover:text-texte'
            }`}
          >
            {candidat.libelle}
          </button>
        ))}
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {mode === 'replace' && (
          <label className="nb-texte-attenue block text-xs">
            {t.dashboard.organization.replaceValue}
            <input
              className="nb-champ mt-1 w-full"
              value={remplacement}
              onChange={(evenement) => setRemplacement(evenement.target.value)}
            />
          </label>
        )}
        {mode === 'prefixSuffix' && (
          <>
            <label className="nb-texte-attenue block text-xs">
              {t.dashboard.organization.prefix}
              <input
                className="nb-champ mt-1 w-full"
                value={prefixe}
                onChange={(evenement) => setPrefixe(evenement.target.value)}
              />
            </label>
            <label className="nb-texte-attenue block text-xs">
              {t.dashboard.organization.suffix}
              <input
                className="nb-champ mt-1 w-full"
                value={suffixe}
                onChange={(evenement) => setSuffixe(evenement.target.value)}
              />
            </label>
          </>
        )}
        {mode === 'custom' && (
          <label className="nb-texte-attenue block text-xs sm:col-span-2">
            {t.dashboard.organization.template}
            <input
              className="nb-champ mt-1 w-full"
              value={modele}
              onChange={(evenement) => setModele(evenement.target.value)}
            />
          </label>
        )}
      </div>

      {elements.length === 0 ? (
        <p className="nb-texte-attenue mt-2 text-xs">{t.dashboard.organization.noSelection}</p>
      ) : (
        <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto" role="list">
          {elements.map((element) => {
            const apercu = apercus.find((candidat) => candidat.id === element.id);
            return (
              <li key={element.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selection.has(element.id)}
                  onChange={() => basculer(element.id)}
                  aria-label={`${t.common.select} ${element.nom}`}
                  className="nb-focus"
                />
                <span className="w-24 truncate text-texte-muted">{element.nom}</span>
                <span aria-hidden="true" className="text-texte-muted">→</span>
                <span className={`min-w-0 flex-1 truncate ${apercu?.vide || apercu?.conflit ? 'text-erreur' : 'text-secondary'}`}>
                  {apercu?.apres ?? element.nom}
                </span>
                {apercu?.vide && <span className="text-[10px] text-erreur">{t.common.emptyName}</span>}
                {apercu?.conflit && <span className="text-[10px] text-erreur">{t.common.conflict}</span>}
              </li>
            );
          })}
        </ul>
      )}

      {!valide && selection.size > 0 && (
        <p role="alert" className="mt-2 text-[11px] text-erreur">
          {t.dashboard.organization.invalidPreview}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <Button variante="secondaire" onClick={onFermer}>
          {t.common.cancel}
        </Button>
        <Button onClick={() => void appliquer()} loading={occupe} disabled={!valide}>
          {t.common.apply}
        </Button>
      </div>
    </section>
  );
}
