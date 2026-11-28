import { useEffect, useRef, useState } from 'react';

import Button from '~/components/ui/Button';
import Card from '~/components/ui/Card';
import Icon from '~/components/ui/Icon';
import { analyserBackup, fusionnerDonnees, nomFichierBackup, serialiserBackup } from '~/lib/backup';
import { creerDonneesInitiales } from '~/lib/defaults';
import { telechargerTexte } from '~/lib/download';
import { t } from '~/lib/i18n';
import { notify } from '~/lib/toast';
import { useAppStore } from '~/lib/store';

import type { AppData } from '~/types/models';

interface Apercu {
  nom: string;
  donnees: AppData;
  avertissements: string[];
}

type ChampReglage = 'importDelayMs' | 'jitterMs' | 'maxAttempts' | 'timeoutMs' | 'scrollDelayMs' | 'maxScrollSteps';

const champs: Array<{ cle: ChampReglage; label: string }> = [
  { cle: 'importDelayMs', label: t.settings.delay },
  { cle: 'jitterMs', label: t.settings.jitter },
  { cle: 'maxAttempts', label: t.settings.maxAttempts },
  { cle: 'timeoutMs', label: t.settings.timeout },
  { cle: 'scrollDelayMs', label: t.settings.scrollDelay },
  { cle: 'maxScrollSteps', label: t.settings.maxScrollSteps },
];

export default function SettingsTab() {
  const data = useAppStore((state) => state.data);
  const modifier = useAppStore((state) => state.modifierDonnees);
  const [valeurs, setValeurs] = useState<Record<ChampReglage, string>>({
    importDelayMs: '1500',
    jitterMs: '300',
    maxAttempts: '3',
    timeoutMs: '15000',
    scrollDelayMs: '350',
    maxScrollSteps: '40',
  });
  const [aperçu, setAperçu] = useState<Apercu | null>(null);
  const fichierRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!data) return;
    setValeurs({
      importDelayMs: String(data.settings.importDelayMs),
      jitterMs: String(data.settings.jitterMs),
      maxAttempts: String(data.settings.maxAttempts),
      timeoutMs: String(data.settings.timeoutMs),
      scrollDelayMs: String(data.settings.scrollDelayMs),
      maxScrollSteps: String(data.settings.maxScrollSteps),
    });
  }, [data?.settings]);

  async function enregistrer() {
    const nombres = Object.fromEntries(
      champs.map(({ cle }) => [cle, Number(valeurs[cle])]),
    ) as Record<ChampReglage, number>;
    const invalide =
      Object.values(nombres).some((valeur) => !Number.isFinite(valeur)) ||
      nombres.maxAttempts < 1 ||
      nombres.timeoutMs < 1000 ||
      nombres.maxScrollSteps < 1 ||
      nombres.jitterMs > 10_000 ||
      nombres.importDelayMs > 60_000;
    if (invalide) {
      notify.error(t.settings.invalidFile);
      return;
    }
    await modifier((brouillon) => {
      Object.assign(brouillon.settings, nombres);
    });
    notify.success(t.toast.saved);
  }

  function exporter() {
    if (!data) return;
    telechargerTexte(nomFichierBackup(), serialiserBackup(data));
    notify.success(t.settings.export);
  }

  async function lireFichier(fichier: File | undefined) {
    if (!fichier) return;
    try {
      const texte = await fichier.text();
      const analyse = analyserBackup(texte);
      setAperçu({ nom: fichier.name, donnees: analyse.data, avertissements: analyse.avertissements });
    } catch (erreur) {
      setAperçu(null);
      notify.error(erreur instanceof Error ? erreur.message : t.settings.invalidFile);
    } finally {
      if (fichierRef.current) fichierRef.current.value = '';
    }
  }

  async function appliquer(mode: 'fusionner' | 'remplacer') {
    if (!aperçu || !data) return;
    await modifier((brouillon) => {
      const resultat =
        mode === 'fusionner' ? fusionnerDonnees(data, aperçu.donnees) : aperçu.donnees;
      brouillon.folders = resultat.folders;
      brouillon.tags = resultat.tags;
      brouillon.notebooks = resultat.notebooks;
      brouillon.prompts = resultat.prompts;
      brouillon.settings = resultat.settings;
      brouillon.seeded = true;
    });
    setAperçu(null);
    notify.success(t.settings.importSuccess);
  }

  async function reinitialiser() {
    if (!window.confirm(t.settings.resetConfirm)) return;
    const initiales = creerDonneesInitiales();
    await modifier((brouillon) => {
      brouillon.folders = initiales.folders;
      brouillon.tags = initiales.tags;
      brouillon.notebooks = initiales.notebooks;
      brouillon.prompts = initiales.prompts;
      brouillon.settings = initiales.settings;
      brouillon.seeded = true;
    });
    notify.success(t.toast.saved);
  }

  if (!data) return null;

  return (
    <div className="space-y-4">
      <Card title={t.settings.importSection}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {champs.map(({ cle, label }) => (
            <label key={cle} className="block">
              <span className="nb-texte-attenue text-xs">{label}</span>
              <input
                type="number"
                min={0}
                className="nb-champ mt-1"
                value={valeurs[cle]}
                onChange={(evenement) =>
                  setValeurs((precedent) => ({ ...precedent, [cle]: evenement.target.value }))
                }
              />
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-texte">
          <input
            type="checkbox"
            className="accent-primary"
            checked={data.settings.includeAllWindows}
            onChange={(evenement) =>
              modifier((brouillon) => {
                brouillon.settings.includeAllWindows = evenement.target.checked;
              })
            }
          />
          {t.tabs.allWindows}
        </label>
        <Button className="mt-3" icon="check" onClick={() => void enregistrer()}>
          {t.common.save}
        </Button>
      </Card>

      <Card title={t.settings.backupSection}>
        <div className="flex flex-wrap gap-2">
          <Button icon="download" onClick={exporter}>
            {t.settings.export}
          </Button>
          <Button
            variante="secondaire"
            icon="upload"
            onClick={() => fichierRef.current?.click()}
          >
            {t.settings.import}
          </Button>
          <input
            ref={fichierRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(evenement) => void lireFichier(evenement.target.files?.[0])}
          />
        </div>
        <p className="nb-texte-attenue mt-2 text-xs">{t.settings.exportHint}</p>

        {aperçu && (
          <div className="mt-3 rounded-lg border border-primary/40 bg-fond p-3">
            <p className="text-xs font-semibold text-texte">{t.settings.preview} : {aperçu.nom}</p>
            <ul className="nb-texte-attenue mt-1 list-inside list-disc text-xs">
              <li>{aperçu.donnees.folders.length} {t.settings.foldersCount}</li>
              <li>{aperçu.donnees.tags.length} {t.settings.tagsCount}</li>
              <li>{aperçu.donnees.notebooks.length} {t.settings.notebooksCount}</li>
              <li>{aperçu.donnees.prompts.length} {t.settings.promptsCount}</li>
            </ul>
            {aperçu.avertissements.map((avertissement) => (
              <p key={avertissement} className="mt-1 text-xs text-avertissement">
                {avertissement}
              </p>
            ))}
            <div className="mt-3 flex gap-2">
              <Button icon="import" onClick={() => void appliquer('fusionner')}>
                {t.settings.merge}
              </Button>
              <Button variante="danger" icon="trash-can" onClick={() => void appliquer('remplacer')}>
                {t.settings.replace}
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card title={t.settings.privacyTitle}>
        <p className="nb-texte-attenue flex items-start gap-2 text-xs">
          <Icon name="check" size={14} className="mt-0.5 shrink-0 text-succes" />
          {t.settings.privacyText}
        </p>
        <Button className="mt-3" variante="danger" icon="trash" onClick={() => void reinitialiser()}>
          {t.settings.reset}
        </Button>
      </Card>
    </div>
  );
}
