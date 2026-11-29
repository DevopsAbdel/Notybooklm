import { nanoid } from 'nanoid';

import { SCHEMA_VERSION } from './defaults';

import type { ImportError, ImportItem, ImportQueue, ImportStatus } from '~/types/models';

const STATUTS_FINAUX: ImportStatus[] = ['success', 'failed', 'cancelled'];

export function creerElement(url: string, titre = ''): ImportItem {
  const maintenant = Date.now();
  return {
    id: nanoid(),
    url,
    title: titre,
    status: 'pending',
    attempts: 0,
    error: null,
    createdAt: maintenant,
    nextAttemptAt: maintenant,
    completedAt: null,
  };
}

export interface ResultatAjout {
  file: ImportQueue;
  ajoutes: number;
  doublons: number;
}

/** Ajoute des URLs à la file en évitant les doublons actifs. */
export function ajouterUrls(file: ImportQueue, urls: string[], titres: string[] = []): ResultatAjout {
  const dejaActifs = new Set(
    file.items
      .filter((element) => element.status === 'pending' || element.status === 'running')
      .map((element) => element.url),
  );
  const nouveaux: ImportItem[] = [];
  let doublons = 0;

  urls.forEach((url, index) => {
    if (dejaActifs.has(url)) {
      doublons += 1;
      return;
    }
    dejaActifs.add(url);
    nouveaux.push(creerElement(url, titres[index] ?? ''));
  });

  return {
    file: {
      ...file,
      status: file.status === 'idle' ? 'running' : file.status,
      items: [...file.items, ...nouveaux],
      updatedAt: Date.now(),
    },
    ajoutes: nouveaux.length,
    doublons,
  };
}

export function modifierElement(
  file: ImportQueue,
  id: string,
  patch: Partial<ImportItem>,
): ImportQueue {
  return {
    ...file,
    items: file.items.map((element) => (element.id === id ? { ...element, ...patch } : element)),
    updatedAt: Date.now(),
  };
}

export function elementParId(file: ImportQueue, id: string): ImportItem | undefined {
  return file.items.find((element) => element.id === id);
}

/** Marque l'élément sélectionné comme en cours avant l'envoi de ADD_SOURCE. */
export function marquerElementEnCours(file: ImportQueue, id: string): ImportQueue {
  const element = elementParId(file, id);
  if (!element || element.status !== 'pending') return file;
  return modifierElement(file, id, { status: 'running' });
}

export function prochainElement(file: ImportQueue, maintenant = Date.now()): ImportItem | null {
  const candidats = file.items
    .filter((element) => element.status === 'pending' && element.nextAttemptAt <= maintenant)
    .sort((a, b) => a.createdAt - b.createdAt);
  return candidats[0] ?? null;
}

export function prochainDelai(file: ImportQueue, maintenant = Date.now()): number {
  const futurs = file.items
    .filter((element) => element.status === 'pending' && element.nextAttemptAt > maintenant)
    .map((element) => element.nextAttemptAt - maintenant)
    .sort((a, b) => a - b);
  return futurs[0] ?? 1_000;
}

export function mettreEnPause(file: ImportQueue): ImportQueue {
  return {
    ...file,
    status: 'paused',
    currentId: null,
    items: file.items.map((element) =>
      element.status === 'running'
        ? { ...element, status: 'pending' as const, nextAttemptAt: Date.now() }
        : element,
    ),
    updatedAt: Date.now(),
  };
}

export function annulerTous(file: ImportQueue): ImportQueue {
  return {
    ...file,
    status: 'idle',
    currentId: null,
    activeTabId: null,
    items: file.items.map((element) =>
      STATUTS_FINAUX.includes(element.status)
        ? element
        : { ...element, status: 'cancelled' as const, completedAt: Date.now() },
    ),
    updatedAt: Date.now(),
  };
}

export function annulerElement(file: ImportQueue, id: string): ImportQueue {
  const modifie = modifierElement(file, id, { status: 'cancelled', completedAt: Date.now() });
  const resteActif = modifie.items.some(
    (element) => element.status === 'pending' || element.status === 'running',
  );
  return {
    ...modifie,
    status: resteActif ? modifie.status : 'idle',
    currentId: modifie.currentId === id ? null : modifie.currentId,
  };
}

export function relancerEchecs(file: ImportQueue): ImportQueue {
  const nouveaux = file.items.map((element) =>
    element.status === 'failed'
      ? {
          ...element,
          status: 'pending' as const,
          attempts: 0,
          error: null,
          nextAttemptAt: Date.now(),
          completedAt: null,
        }
      : element,
  );
  const actifs = nouveaux.some(
    (element) => element.status === 'pending' || element.status === 'running',
  );
  return {
    ...file,
    items: nouveaux,
    status: actifs ? 'running' : 'idle',
    currentId: null,
    updatedAt: Date.now(),
  };
}

export function nettoyerTermines(file: ImportQueue): ImportQueue {
  return {
    ...file,
    items: file.items.filter((element) => !STATUTS_FINAUX.includes(element.status)),
    updatedAt: Date.now(),
  };
}

export interface Progression {
  total: number;
  termines: number;
  reussis: number;
  echecs: number;
}

export function progression(file: ImportQueue): Progression {
  return {
    total: file.items.length,
    termines: file.items.filter((element) => STATUTS_FINAUX.includes(element.status)).length,
    reussis: file.items.filter((element) => element.status === 'success').length,
    echecs: file.items.filter((element) => element.status === 'failed').length,
  };
}

function formatErreur(erreur: ImportError | null): string {
  return erreur ? `${erreur.code} — ${erreur.message}` : '';
}

/** Journal texte exportable, lisible dans n'importe quel éditeur. */
export function journalFile(file: ImportQueue): string {
  const entete = [
    'NotebookLM Violet — journal d’import',
    `Exporté le : ${new Date().toISOString()}`,
    `Schéma : ${SCHEMA_VERSION}`,
    '',
  ];

  const lignes = file.items.map((element, index) => {
    const date = new Date(element.completedAt ?? element.createdAt).toLocaleString('fr-FR');
    return [
      `${index + 1}. [${element.status}] ${element.url}`,
      `   Tentatives : ${element.attempts} | Date : ${date}`,
      formatErreur(element.error) ? `   Erreur : ${formatErreur(element.error)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });

  return [...entete, ...lignes, ''].join('\n');
}
