import { describe, expect, it } from 'vitest';

import { creerFileVide } from '~/lib/storage';
import {
  ajouterUrls,
  annulerElement,
  annulerTous,
  creerElement,
  elementParId,
  journalFile,
  marquerElementEnCours,
  mettreEnPause,
  nettoyerTermines,
  prochainDelai,
  prochainElement,
  progression,
  relancerEchecs,
} from '~/lib/queue';

import type { ImportQueue } from '~/types/models';

function fileAvec(...elements: ReturnType<typeof creerElement>[]): ImportQueue {
  return { ...creerFileVide(), status: 'running', items: elements };
}

describe('lib/queue — ajout et machine à états', () => {
  it('crée un élément pending sans tentative ni date de fin', () => {
    const element = creerElement('https://exemple.test/a', 'Titre');

    expect(element.status).toBe('pending');
    expect(element.attempts).toBe(0);
    expect(element.error).toBeNull();
    expect(element.completedAt).toBeNull();
    expect(element.title).toBe('Titre');
  });

  it('ajoute les URLs et refuse les doublons actifs', () => {
    const vide = creerFileVide();
    const premier = ajouterUrls(vide, ['https://exemple.test/a', 'https://exemple.test/b']);

    expect(premier.ajoutes).toBe(2);
    expect(premier.doublons).toBe(0);
    expect(premier.file.status).toBe('running');

    const second = ajouterUrls(premier.file, [
      'https://exemple.test/a',
      'https://exemple.test/c',
    ]);
    expect(second.ajoutes).toBe(1);
    expect(second.doublons).toBe(1);
    expect(second.file.items).toHaveLength(3);
  });

  it('autorise un nouvel ajout après une fin mais pas pendant un état actif', () => {
    const termine = creerElement('https://exemple.test/a');
    termine.status = 'success';
    const file = fileAvec(termine);

    const resultat = ajouterUrls(file, ['https://exemple.test/a']);
    expect(resultat.ajoutes).toBe(1);
    expect(resultat.doublons).toBe(0);
  });

  it('transite pending → running sans toucher aux autres éléments', () => {
    const cible = creerElement('https://exemple.test/a');
    const autre = creerElement('https://exemple.test/b');
    const file = fileAvec(cible, autre);

    const enCours = marquerElementEnCours(file, cible.id);

    expect(elementParId(enCours, cible.id)?.status).toBe('running');
    expect(elementParId(enCours, autre.id)?.status).toBe('pending');
    expect(marquerElementEnCours(enCours, cible.id)).toBe(enCours);
  });

  it('ignore une transition sur un élément final ou inexistant', () => {
    const termine = creerElement('https://exemple.test/a');
    termine.status = 'success';
    const file = fileAvec(termine);

    expect(marquerElementEnCours(file, termine.id)).toBe(file);
    expect(marquerElementEnCours(file, 'inconnu')).toBe(file);
  });

  it('choisit le plus ancien élément dont le délai est écoulé', () => {
    const ancien = creerElement('https://exemple.test/ancien');
    const recent = creerElement('https://exemple.test/recent');
    recent.createdAt += 1_000;
    recent.nextAttemptAt += 1_000;
    const enAttente = creerElement('https://exemple.test/plus-tard');
    enAttente.createdAt -= 1;
    enAttente.nextAttemptAt = Date.now() + 60_000;

    const file = fileAvec(recent, enAttente, ancien);

    expect(prochainElement(file)?.id).toBe(ancien.id);
    expect(prochainDelai(file)).toBeGreaterThan(0);
  });

  it('remet un élément running en pending lors d’une pause', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);

    const pause = mettreEnPause(enCours);

    expect(pause.status).toBe('paused');
    expect(pause.currentId).toBeNull();
    expect(elementParId(pause, element.id)?.status).toBe('pending');
  });

  it('annule un élément et repasse la file en idle s’il ne reste rien d’actif', () => {
    const element = creerElement('https://exemple.test/a');
    const enCours = marquerElementEnCours(fileAvec(element), element.id);

    const annule = annulerElement(enCours, element.id);

    expect(annule.status).toBe('idle');
    expect(annule.currentId).toBeNull();
    expect(elementParId(annule, element.id)?.status).toBe('cancelled');
    expect(elementParId(annule, element.id)?.completedAt).not.toBeNull();
  });

  it('annule tous les éléments non termines et conserve les succès', () => {
    const reussi = creerElement('https://exemple.test/reussi');
    reussi.status = 'success';
    const enAttente = creerElement('https://exemple.test/en-attente');
    const file = fileAvec(reussi, enAttente);

    const annule = annulerTous(file);

    expect(annule.status).toBe('idle');
    expect(elementParId(annule, reussi.id)?.status).toBe('success');
    expect(elementParId(annule, enAttente.id)?.status).toBe('cancelled');
  });

  it('relance les échecs et nettoie uniquement les éléments terminaux', () => {
    const echec = creerElement('https://exemple.test/echec');
    echec.status = 'failed';
    echec.attempts = 3;
    echec.error = { code: 'TIMEOUT', message: 'Délai dépassé.' };
    const reussi = creerElement('https://exemple.test/reussi');
    reussi.status = 'success';
    const enAttente = creerElement('https://exemple.test/en-attente');

    const relance = relancerEchecs(fileAvec(echec, reussi, enAttente));

    expect(relance.status).toBe('running');
    expect(elementParId(relance, echec.id)?.status).toBe('pending');
    expect(elementParId(relance, echec.id)?.attempts).toBe(0);
    expect(elementParId(relance, echec.id)?.error).toBeNull();

    const nettoye = nettoyerTermines(relance);
    expect(nettoye.items).toHaveLength(2);
    expect(progression(nettoye)).toEqual({
      total: 2,
      termines: 0,
      reussis: 0,
      echecs: 0,
    });
  });

  it('produit un journal lisible avec le code et le message d’erreur', () => {
    const element = creerElement('https://exemple.test/a');
    element.status = 'failed';
    element.attempts = 2;
    element.error = { code: 'TIMEOUT', message: 'Délai dépassé.' };

    const journal = journalFile(fileAvec(element));

    expect(journal).toContain('NotebookLM Violet — journal d’import');
    expect(journal).toContain('[failed] https://exemple.test/a');
    expect(journal).toContain('Tentatives : 2');
    expect(journal).toContain('TIMEOUT — Délai dépassé.');
  });
});
