import { describe, expect, it } from 'vitest';

import { creerDonneesInitiales } from '~/lib/defaults';
import {
  LIMITE_DOSSIERS_PAR_CARNET,
  creerDossier,
  deplacerDossier,
  dossiersDuCarnet,
  peutCreerDossier,
  reordonnerDossier,
  renommerDossier,
  supprimerDossier,
} from '~/lib/source-folders';

import type { AppData } from '~/types/models';

function ajouterDossiers(donnees: AppData, compte: string, carnet: string, n: number): AppData {
  let courant = donnees;
  for (let index = 0; index < n; index += 1) {
    courant = creerDossier(courant, compte, carnet, `Dossier ${index}`);
  }
  return courant;
}

describe('lib/source-folders — dossiers locaux par carnet', () => {
  it('cloisonne les dossiers par compte et carnet', () => {
    let donnees = ajouterDossiers(creerDonneesInitiales(), 'compte-a', 'n1', 2);
    donnees = creerDossier(donnees, 'compte-a', 'n2', 'Autre carnet');
    donnees = creerDossier(donnees, 'compte-b', 'n1', 'Autre compte');

    expect(dossiersDuCarnet(donnees, 'compte-a', 'n1')).toHaveLength(2);
    expect(dossiersDuCarnet(donnees, 'compte-a', 'n2')).toHaveLength(1);
    expect(dossiersDuCarnet(donnees, 'compte-b', 'n1')).toHaveLength(1);
  });

  it('autorise 50 dossiers par carnet puis refuse la création suivante', () => {
    let donnees = ajouterDossiers(
      creerDonneesInitiales(),
      'compte-a',
      'n1',
      LIMITE_DOSSIERS_PAR_CARNET,
    );
    expect(peutCreerDossier(donnees, 'compte-a', 'n1')).toBe(false);
    expect(() => creerDossier(donnees, 'compte-a', 'n1', 'Un de trop')).toThrow(
      expect.objectContaining({ code: 'FOLDER_LIMIT' }),
    );

    donnees = creerDossier(donnees, 'compte-a', 'n2', 'Autre carnet autorisé');
    expect(donnees.folders).toHaveLength(LIMITE_DOSSIERS_PAR_CARNET + 1);
  });

  it('refuse un nom vide et renomme sans toucher aux autres carnets', () => {
    const donnees = ajouterDossiers(creerDonneesInitiales(), 'compte-a', 'n1', 2);
    expect(() => renommerDossier(donnees, 'inexistant', 'Alpha')).not.toThrow();
    const cible = dossiersDuCarnet(donnees, 'compte-a', 'n1')[0];
    expect(cible).toBeDefined();
    expect(() => renommerDossier(donnees, cible?.id ?? '', '  ')).toThrow(
      expect.objectContaining({ code: 'EMPTY_NAME' }),
    );
    const renomme = renommerDossier(donnees, cible?.id ?? '', 'Nouveau nom');
    expect(renomme.folders.find((dossier) => dossier.id === cible?.id)?.name).toBe('Nouveau nom');
    expect(renomme.folders.filter((dossier) => dossier.notebookId === 'n1')).toHaveLength(2);
  });

  it('réorganise avec Monter / Descendre dans les limites du carnet', () => {
    const donnees = ajouterDossiers(creerDonneesInitiales(), 'compte-a', 'n1', 3);
    const dossiers = dossiersDuCarnet(donnees, 'compte-a', 'n1');
    const milieu = dossiers[1];
    expect(milieu).toBeDefined();

    const monte = deplacerDossier(donnees, milieu?.id ?? '', 'up');
    expect(dossiersDuCarnet(monte, 'compte-a', 'n1')[0]?.id).toBe(milieu?.id);
    const descend = deplacerDossier(donnees, milieu?.id ?? '', 'down');
    expect(dossiersDuCarnet(descend, 'compte-a', 'n1')[2]?.id).toBe(milieu?.id);
    expect(deplacerDossier(donnees, dossiers[0]?.id ?? '', 'up')).toBe(donnees);
  });

  it('réorganise par glisser-déposer sans traverser les carnets', () => {
    let donnees = ajouterDossiers(creerDonneesInitiales(), 'compte-a', 'n1', 2);
    donnees = creerDossier(donnees, 'compte-a', 'n2', 'Autre carnet');
    const dossiers = dossiersDuCarnet(donnees, 'compte-a', 'n1');
    const autre = dossiersDuCarnet(donnees, 'compte-a', 'n2')[0];
    expect(autre).toBeDefined();

    const reordonne = reordonnerDossier(donnees, dossiers[1]?.id ?? '', dossiers[0]?.id ?? '');
    expect(dossiersDuCarnet(reordonne, 'compte-a', 'n1')[0]?.id).toBe(dossiers[1]?.id);

    const rejete = reordonnerDossier(donnees, dossiers[0]?.id ?? '', autre?.id ?? '');
    expect(rejete).toBe(donnees);
  });

  it('supprime un dossier en détachant ses enfants et en épargnant les autres carnets', () => {
    let donnees = creerDonneesInitiales();
    const parent = creerDossier(donnees, 'compte-a', 'n1', 'Parent');
    const enfant = creerDossier(parent, 'compte-a', 'n1', 'Enfant');
    const avecEnfant = {
      ...enfant,
      folders: enfant.folders.map((dossier, index) =>
        index === 1 ? { ...dossier, parentId: enfant.folders[0]?.id ?? null } : dossier,
      ),
    };
    donnees = creerDossier(avecEnfant, 'compte-a', 'n2', 'Autre carnet');

    const nettoye = supprimerDossier(donnees, parent.folders[0]?.id ?? '');
    expect(nettoye.folders.some((dossier) => dossier.name === 'Parent')).toBe(false);
    expect(nettoye.folders.find((dossier) => dossier.name === 'Enfant')?.parentId).toBeNull();
    expect(nettoye.folders.some((dossier) => dossier.name === 'Autre carnet')).toBe(true);
  });
});
