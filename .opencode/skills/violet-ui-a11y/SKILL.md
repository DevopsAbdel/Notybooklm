---
name: violet-ui-a11y
description: Design system NotebookLM Violet — thème violet sombre, cohérence Side Panel/Dashboard et accessibilité clavier pour la Phase 2.
---

# NotebookLM Violet — UI et accessibilité

## 1. Identité visuelle

- Tokens unique : primaire `#7C3AED`, secondaire `#8B5CF6`, fond `#0F172A`, surface `#1E293B`, bordure `#334155`, texte `#F1F5F9`.
- Définis à la fois dans `tailwind.config.js` et `assets/styles/global.css` (`:root, :host`).
- Aucun bandeau de licence, paywall ou état « Pro » : l'extension est 100 % gratuite et locale.
- Le thème clair/système reste hors périphérie tant que la Phase 2 ne l'a pas explicitement validé.

## 2. Surfaces

- Side Panel : 6 onglets existants, compact et rapide.
- Dashboard plein écran (Phase 2) : `Accueil`, `Carnets`, `Podcast`, `Prompts`, avec bandeau de connexion NotebookLM.
- Les deux surfaces partagent les mêmes composants `components/ui/*` et les mêmes tokens ; aucun style dupliqué.

## 3. i18n

- Toute chaîne visible passe par `lib/i18n.ts` (`t.*`), y compris les erreurs et les `aria-label`.
- Aucun texte français codé en dur dans un composant, un content script ou un message de toast.
- `html lang="fr"` conservé dans `entrypoints/sidepanel/index.html` et dans le Dashboard.

## 4. Accessibilité

- Rôles ARIA existants conservés : `tablist`, `tab`, `tabpanel`, `progressbar`.
- Navigation clavier : flèches gauche/droite, plus *roving tabindex* et touches `Home` / `End` pour la tablist.
- `:focus-visible` via `.nb-focus` ; toujours un libellé pour les boutons icône.
- Toasts : `role="status"` / `role="alert"`, auto-dismiss ~4,5 s, textes traduits.

## 5. Isolation et performance

- Badges injectés via `createShadowRootUi` (`cssInjectionMode: 'ui'`) : aucun style global dans Google/YouTube.
- Listes longues (jusqu'à 2 000 liens) : virtualisation ou pagination ; recherche avec debounce.
- Aucun rendu de données RPC brute : toujours passer par un mapper Zod typé.

## 6. Validation

- `npm run typecheck && npm run lint && npm run build`.
- Vérification manuelle : navigation clavier complète, contraste du thème sombre, ouverture du Side Panel et du Dashboard.
