import '~/assets/styles/global.css';

import { SELECTEURS } from '~/config/selectors';
import { DOMAINES_NOTEBOOKLM, MATCHES_NOTEBOOKLM } from '~/lib/constants';
import { COMPTE_LOCAL, DONNEES_KEY, PARAMETRES_DEFAUT } from '~/lib/defaults';
import { extraireChat } from '~/lib/chat-extract';
import { cleUrl } from '~/lib/discovered';
import {
  clickSafely,
  queryAll,
  queryFirst,
  SelectorError,
  typeIntoField,
  waitForElement,
  waitForEnabledElement,
  waitForRemoval,
} from '~/lib/dom';
import { ExtensionError, enErreurBus } from '~/lib/errors';
import { t } from '~/lib/i18n';
import { extraireJetons, sessionValide } from '~/lib/rpc/auth';
import { listerCarnetsViaRpc, listerSourcesViaRpc } from '~/lib/rpc/endpoints';
import { estUrlNotebook, identifiantVideoYouTube, normaliserUrl, optionSource } from '~/lib/urls';
import { fail, isContentRequest, ok, sendToBackground } from '~/types/messages';
import type { BusResult, ContentRequest } from '~/types/messages';

import type {
  ChatTour,
  ListeCarnetsResultat,
  NotebookRole,
  RealNotebook,
  SessionNotebook,
  SourceRef,
} from '~/types/models';

function estObjet(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null && !Array.isArray(valeur);
}

/** Respecte le réglage utilisateur sans dépendre du schéma Zod dans le content script. */
async function delaiAttente(): Promise<number> {
  try {
    const resultat: unknown = await chrome.storage.local.get(DONNEES_KEY);
    if (!estObjet(resultat)) return PARAMETRES_DEFAUT.timeoutMs;
    const donnees = resultat[DONNEES_KEY];
    if (!estObjet(donnees)) return PARAMETRES_DEFAUT.timeoutMs;
    const reglages = donnees['settings'];
    if (!estObjet(reglages)) return PARAMETRES_DEFAUT.timeoutMs;
    const timeout = reglages['timeoutMs'];
    if (
      typeof timeout === 'number' &&
      Number.isInteger(timeout) &&
      timeout >= 1_000 &&
      timeout <= 120_000
    ) {
      return timeout;
    }
  } catch {
    // Stockage momentanément indisponible : on conserve le délai par défaut.
  }
  return PARAMETRES_DEFAUT.timeoutMs;
}

/** En vue à onglets, le bouton d'ajout n'existe qu'après activation de « Sources ». */
async function activerOngletSources(delai: number): Promise<void> {
  if (queryFirst('addSourceButton')) return;
  const onglet = queryFirst('notebookSourcesTab');
  if (!onglet || onglet.getAttribute('aria-selected') === 'true') return;
  clickSafely(onglet);
  await waitForElement('addSourceButton', delai);
}

async function ajouterSource(url: string): Promise<BusResult<{ url: string }>> {
  const delai = await delaiAttente();
  try {
    try {
      await waitForElement('pageLoaded', delai);
    } catch {
      throw new ExtensionError('PAGE_NOT_READY', t.errors.pageNotReady);
    }

    if (queryFirst('sessionExpired')) {
      throw new ExtensionError('SESSION_EXPIRED', t.errors.sessionExpired);
    }

    await activerOngletSources(delai);
    clickSafely(await waitForElement('addSourceButton', delai));

    // Le dialogue permet soit de choisir un type, soit de coller directement l'URL.
    await waitForElement('sourceDialog', delai);
    const option = optionSource(url) === 'youtube' ? 'youtubeSourceOption' : 'webSourceOption';
    try {
      clickSafely(await waitForElement(option, 3_000));
    } catch {
      // Repli : les vidéos YouTube s'ajoutent aussi via « Sites Web / YouTube ».
      if (option === 'youtubeSourceOption') {
        try {
          clickSafely(await waitForElement('webSourceOption', 3_000));
        } catch {
          if (!queryFirst('urlInput')) throw new SelectorError(option, SELECTEURS[option].selectors, 'option indisponible');
        }
      } else if (!queryFirst('urlInput')) {
        throw new SelectorError(option, SELECTEURS[option].selectors, 'option indisponible');
      }
    }

    const champ = await waitForElement('urlInput', delai);
    typeIntoField(champ, url);

    // Le bouton reste désactivé jusqu'à ce qu'Angular valide l'URL saisie.
    clickSafely(await waitForEnabledElement('confirmAddSource', delai));

    // Confirmation : fermeture du dialogue OU apparition de la source dans la
    // liste (certaines versions de l'UI rouvrent le dialogue juste après).
    const sourceVisible = (): boolean => {
      const hote = new URL(url).hostname;
      const motif = identifiantVideoYouTube(url);
      const corps = document.body.innerText;
      return motif ? corps.includes(motif) || /video_youtube/.test(corps) : corps.includes(url) || corps.includes(hote);
    };
    try {
      await waitForRemoval('sourceDialog', 5_000);
    } catch {
      if (!sourceVisible()) {
        throw new ExtensionError('NETWORK_OR_DOM_ERROR', t.errors.confirmFailed);
      }
    }

    return ok({ url });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function injecterPrompt(
  texte: string,
  autoSend = false,
): Promise<BusResult<{ injected: true }>> {
  const delai = await delaiAttente();
  try {
    let champ: HTMLElement;
    try {
      champ = (await waitForElement('studioInstructionsInput', 1500)) as HTMLElement;
    } catch {
      champ = (await waitForElement('chatInput', delai)) as HTMLElement;
    }
    typeIntoField(champ, texte);
    if (autoSend) {
      try {
        clickSafely(await waitForEnabledElement('chatSendButton', 2000));
      } catch {
        // Envoi auto optionnel : l'injection reste un succès.
      }
    }
    return ok({ injected: true });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

function textePropre(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Certains badges de rôle n'ont que `aria-label` ou `title`, sans texte visible. */
function texteElement(element: Element | null): string {
  if (!element) return '';
  return [
    textePropre(element),
    element.getAttribute('aria-label') ?? '',
    element.getAttribute('title') ?? '',
    element.getAttribute('data-test-id') ?? '',
  ]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function roleCarnet(carte: Element): NotebookRole {
  const parent = carte.parentElement ?? carte;
  const brute = (
    texteElement(queryFirst('notebookCardRole', carte)) ||
    texteElement(queryFirst('notebookCardRole', parent)) ||
    texteElement(carte)
  ).toLocaleLowerCase('fr');
  if (/propriétaire|owner/.test(brute)) return 'owner';
  if (/éditeur|editor/.test(brute)) return 'editor';
  if (/lecteur|viewer/.test(brute)) return 'viewer';
  return 'unknown';
}

/** Résout un titre porté par `aria-labelledby` (le lien n'a souvent aucun texte). */
function titreReference(element: Element | null): string {
  if (!element) return '';
  const identifiants = (element.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean);
  for (const identifiant of identifiants) {
    const titre = textePropre(document.getElementById(identifiant));
    if (titre) return titre;
  }
  return '';
}

/** Titre réel uniquement : jamais l'identifiant UUID de l'URL. */
function titreCarnet(carte: Element, parent: Element, lien: Element): string {
  return (
    titreReference(lien) ||
    titreReference(carte) ||
    texteElement(queryFirst('notebookCardTitle', carte)) ||
    texteElement(queryFirst('notebookCardTitle', parent)) ||
    t.library.untitledNotebook
  );
}

/** Gère aussi le cas où la carte est elle-même le lien canonique. */
function liensCarnet(carte: Element): Element[] {
  const href = carte.getAttribute('href') ?? '';
  if (href.includes('/notebook/')) return [carte];
  return queryAll('notebookCardLink', carte);
}

function typeSource(url: string): SourceRef['kind'] {
  if (identifiantVideoYouTube(url)) return 'video';
  try {
    const chemin = new URL(url).pathname.toLocaleLowerCase();
    if (chemin.endsWith('.pdf')) return 'pdf';
    if (/\.(docx?|pptx?|xlsx?|txt|csv|md)$/.test(chemin)) return 'file';
    return 'url';
  } catch {
    return 'unknown';
  }
}

/** Domaine Google de la page courante : les deux domaines sont traités à égalité. */
function domaineCourant(): string | null {
  const hote = window.location.hostname;
  return (
    DOMAINES_NOTEBOOKLM.find((domaine) => hote === domaine || hote.endsWith(`.${domaine}`)) ?? null
  );
}

/** Jetons de la session : scripts inline + URLs des appels RPC déjà émis par la page. */
function jetonsSession(): ReturnType<typeof extraireJetons> {
  const html = queryAll('sessionScripts')
    .map((element) => element.textContent ?? '')
    .join('\n');
  const urls = performance
    .getEntriesByType('resource')
    .map((entree) => entree.name)
    .filter((url) => url.includes('/batchexecute') && estUrlNotebook(url));
  const accountKey =
    new URL(window.location.href).searchParams.get('authuser') ?? COMPTE_LOCAL;
  return extraireJetons(html, accountKey, urls);
}

function sessionActive(mode: SessionNotebook['mode']): SessionNotebook {
  return { connecte: true, domaine: domaineCourant(), mode };
}

function identifiantCarnetCourant(): string | null {
  const segments = window.location.pathname.split('/').filter(Boolean);
  if (segments[0] !== 'notebook') return null;
  return segments[1] ?? null;
}

async function listerCarnets(): Promise<BusResult<ListeCarnetsResultat>> {
  const domaine = domaineCourant();
  const jetons = jetonsSession();

  // Source prioritaire : RPC capturé dans la session connectée.
  if (domaine && sessionValide(jetons)) {
    const resultat = await listerCarnetsViaRpc(jetons, domaine);
    if (resultat.ok) {
      return ok({ carnets: resultat.data, session: sessionActive('rpc') });
    }
  }

  // Repli : DOM de la section personnelle uniquement, avec sélecteurs centralisés.
  const delai = await delaiAttente();
  try {
    const racine = await waitForElement('notebookHomeList', delai);
    const vus = new Set<string>();
    const carnets: RealNotebook[] = [];

    for (const carte of queryAll('notebookCards', racine)) {
      const parent = carte.parentElement ?? carte;
      for (const lien of liensCarnet(carte)) {
        const href = lien.getAttribute('href');
        if (!href) continue;
        let url: string | null = null;
        try {
          url = normaliserUrl(new URL(href, window.location.href).href);
        } catch {
          url = null;
        }
        if (!url || !url.includes('/notebook/')) continue;
        const cle = cleUrl(url);
        if (vus.has(cle)) continue;
        vus.add(cle);
        const id = new URL(url).pathname.split('/').filter(Boolean).pop() ?? cle;
        carnets.push({
          id,
          title: titreCarnet(carte, parent, lien),
          url,
          role: roleCarnet(carte),
          accountKey: jetons.accountKey,
        });
      }
    }

    return ok({ carnets, session: sessionActive('dom') });
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function listerSources(): Promise<BusResult<SourceRef[]>> {
  const domaine = domaineCourant();
  const jetons = jetonsSession();
  const notebookId = identifiantCarnetCourant();

  // Source prioritaire : RPC capturé sur la page du carnet ouverte.
  if (domaine && notebookId && sessionValide(jetons)) {
    const resultat = await listerSourcesViaRpc(jetons, notebookId, domaine);
    if (resultat.ok) return resultat;
  }

  const delai = await delaiAttente();
  try {
    await waitForElement('notebookSourceList', delai);
    const cartes = queryAll('sourceCards');
    const liens: Element[] = [];

    if (cartes.length > 0) {
      for (const carte of cartes) {
        const descendants = queryAll('sourceLink', carte);
        if (descendants.length > 0) liens.push(...descendants);
        else if (carte.getAttribute('href')) liens.push(carte);
      }
    } else {
      liens.push(...queryAll('sourceLink'));
    }

    const vus = new Set<string>();
    const sources: SourceRef[] = [];
    for (const lien of liens) {
      const href = lien.getAttribute('href');
      if (!href) continue;
      let url: string | null = null;
      try {
        url = normaliserUrl(new URL(href, window.location.href).href);
      } catch {
        url = null;
      }
      if (!url) continue;
      const cle = cleUrl(url);
      if (vus.has(cle)) continue;
      vus.add(cle);
      sources.push({
        url,
        title: textePropre(queryFirst('sourceTitle', lien)) || textePropre(lien) || url,
        kind: typeSource(url),
      });
    }

    return ok(sources);
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

/** Lecture du fil : aucun clic, aucune écriture, aucun appel réseau. */
async function extraireChatDuFil(): Promise<BusResult<ChatTour[]>> {
  const delai = await delaiAttente();
  try {
    try {
      await waitForElement('chatHistory', Math.min(delai, 3_000));
    } catch {
      // Fil vide ou structure non standard : on tente quand même l'extraction.
    }
    return ok(extraireChat(document, window.location.href));
  } catch (erreur) {
    const normalisee = enErreurBus(erreur);
    return fail(normalisee.code, normalisee.message);
  }
}

async function traiter(message: ContentRequest): Promise<BusResult<unknown>> {
  switch (message.type) {
    case 'CONTENT_PING':
      return ok({ pong: true, script: 'notebooklm' as const });
    case 'ADD_SOURCE':
      return ajouterSource(message.url);
    case 'CONTENT_INJECT_PROMPT':
      return injecterPrompt(message.text);
    case 'CONTENT_LIST_NOTEBOOKS':
      return listerCarnets();
    case 'CONTENT_LIST_SOURCES':
      return listerSources();
    case 'CONTENT_EXTRACT_CHAT':
      return extraireChatDuFil();
    case 'CONTENT_EXTRACT_PLAYLIST':
      return fail('WRONG_SCRIPT', t.errors.wrongScript);
    default:
      return fail('UNKNOWN_MESSAGE', t.errors.unknownMessage);
  }
}

export default defineContentScript({
  matches: [...MATCHES_NOTEBOOKLM],
  cssInjectionMode: 'ui',
  async main(ctx) {
    // Le badge est monté dans un Shadow Root : aucun style n'est injecté dans la page Google.
    const ui = await createShadowRootUi(ctx, {
      name: 'notebooklm-violet-badge',
      position: 'overlay',
      alignment: 'top-right',
      anchor: 'body',
      zIndex: 2_147_483_647,
      isolateEvents: true,
      onMount(container) {
        const bouton = document.createElement('button');
        bouton.type = 'button';
        bouton.title = t.content.openPanel;
        bouton.setAttribute('aria-label', t.content.openPanel);
        bouton.textContent = '✦';
        bouton.style.cssText =
          'width:34px;height:34px;border-radius:9999px;border:1px solid #8B5CF6;background:#1E293B;color:#F1F5F9;font-size:16px;cursor:pointer;box-shadow:0 8px 20px rgba(124,58,237,.35);';
        bouton.addEventListener('click', () => {
          void sendToBackground({ type: 'OPEN_SIDE_PANEL' });
        });
        container.append(bouton);
        return bouton;
      },
    });
    ui.mount();

    chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      if (!isContentRequest(message)) return false;
      void traiter(message).then(sendResponse);
      return true;
    });
  },
});
