/** Renommage individuel ou groupé, avec aperçu déterministe. */

export type ModeRenommage = 'replace' | 'prefixSuffix' | 'custom';

export interface ReglesRenommage {
  mode: ModeRenommage;
  remplacement?: string;
  prefixe?: string;
  suffixe?: string;
  modele?: string;
}

export interface ElementRenommable {
  id: string;
  nom: string;
}

export interface ApercuRenommage extends ElementRenommable {
  apres: string;
  vide: boolean;
  conflit: boolean;
}

function nomApres(element: ElementRenommable, index: number, regles: ReglesRenommage): string {
  if (regles.mode === 'replace') return (regles.remplacement ?? '').trim();
  if (regles.mode === 'prefixSuffix') {
    return `${regles.prefixe ?? ''}${element.nom}${regles.suffixe ?? ''}`.trim();
  }
  const modele = regles.modele ?? '';
  return modele
    .split('{nom}')
    .join(element.nom)
    .split('{index}')
    .join(String(index + 1))
    .split('{n}')
    .join(String(index + 1).padStart(2, '0'))
    .trim();
}

function cleNom(nom: string): string {
  return nom.trim().toLocaleLowerCase('fr');
}

/** Construit l'aperçu avant/après et détecte noms vides et conflits. */
export function calculerApercu(
  elements: readonly ElementRenommable[],
  regles: ReglesRenommage,
  existants: readonly string[] = [],
): ApercuRenommage[] {
  const apercus = elements.map((element, index) => {
    const apres = nomApres(element, index, regles);
    return { ...element, apres, vide: apres.length === 0, conflit: false };
  });

  const occupants = new Map<string, string>();
  for (const nom of existants) {
    const cle = cleNom(nom);
    if (!occupants.has(cle)) occupants.set(cle, nom);
  }

  const groupes = new Map<string, ApercuRenommage[]>();
  for (const apercu of apercus) {
    const cle = cleNom(apercu.apres);
    const groupe = groupes.get(cle) ?? [];
    groupe.push(apercu);
    groupes.set(cle, groupe);
  }
  for (const [cle, groupe] of groupes) {
    const titulaire = occupants.get(cle);
    const conflitExterne =
      titulaire !== undefined && !groupe.some((apercu) => cleNom(apercu.nom) === cle);
    if (groupe.length > 1 || conflitExterne) {
      for (const apercu of groupe) apercu.conflit = true;
    }
  }
  return apercus;
}

/** Applique les règles et renvoie uniquement les couples id/nom mis à jour. */
export function appliquerRenommage(
  elements: readonly ElementRenommable[],
  regles: ReglesRenommage,
): Array<{ id: string; nom: string }> {
  return elements.map((element, index) => ({
    id: element.id,
    nom: nomApres(element, index, regles),
  }));
}

export function apercuValide(apercus: readonly ApercuRenommage[]): boolean {
  return apercus.length > 0 && apercus.every((apercu) => !apercu.vide && !apercu.conflit);
}
