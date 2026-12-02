import { nanoid } from 'nanoid';

import { t } from './i18n';

import type { AppData, Settings } from '~/types/models';

/** Version du schéma des données applicatives (bibliothèque, prompts, réglages). */
export const SCHEMA_VERSION = 3;
/** La file reste en v1 : son schéma n'a pas changé et ne doit pas être réinitialisé. */
export const QUEUE_SCHEMA_VERSION = 1;
/** Valeur par défaut avant rattachement à un `authuser` réel. */
export const COMPTE_LOCAL = 'default';
export const DONNEES_KEY = 'notybooklm-violet:data';
export const FILE_KEY = 'notybooklm-violet:queue';

export const PARAMETRES_DEFAUT: Settings = {
  importDelayMs: 1500,
  jitterMs: 300,
  maxAttempts: 3,
  timeoutMs: 15000,
  scrollDelayMs: 350,
  maxScrollSteps: 40,
  includeAllWindows: false,
  promptAutoSend: false,
  quickActions: ['/resume', '/faq', '/points'],
};

export const COULEURS_TAG = [
  '#8B5CF6',
  '#7C3AED',
  '#6D28D9',
  '#A78BFA',
  '#C084FC',
  '#22C55E',
  '#F59E0B',
  '#EF4444',
] as const;

/** Cinq prompts fournis au premier lancement. */
export function creerPromptsExemples(): AppData['prompts'] {
  const maintenant = Date.now();
  const exemples = [
    [t.examplePrompts.summaryTitle, t.examplePrompts.summaryContent],
    [t.examplePrompts.faqTitle, t.examplePrompts.faqContent],
    [t.examplePrompts.studyPlanTitle, t.examplePrompts.studyContent],
    [t.examplePrompts.keyPointsTitle, t.examplePrompts.keyContent],
    [t.examplePrompts.reviewTitle, t.examplePrompts.reviewContent],
  ] as const;

  return exemples.map(([title, shortcode, content], index) => ({
    id: nanoid(),
    title,
    shortcode,
    content,
    tagIds: [],
    favorite: index === 0,
    createdAt: maintenant + index,
    updatedAt: maintenant + index,
  }));
}

export function creerDonneesInitiales(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    folders: [],
    tags: [],
    notebooks: [],
    prompts: creerPromptsExemples(),
    settings: { ...PARAMETRES_DEFAUT },
    seeded: true,
  };
}
