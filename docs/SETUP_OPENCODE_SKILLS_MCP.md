# Configuration OpenCode — Skills & MCP pour NotebookLM Violet

> **Objectif :** Préparer l'environnement **OpenCode** sur le dépôt `Notybooklm` avant de lancer la **Phase 2** (couche RPC Google, Dexie/IndexedDB, `SCHEMA_VERSION = 2` et Dashboard plein écran), en ajoutant des skills ciblées et uniquement les MCP à fort levier.

---

## 1. Skills à ajouter dans `.opencode/skills/`

En complément de la skill globale `.opencode/skills/notebooklm-violet-dev/SKILL.md`, créer les skills spécialisées suivantes (chargées à la demande par OpenCode selon le contexte) :

1. **`.opencode/skills/notebooklm-rpc-dom/SKILL.md`** *(prioritaire Phase 2)*
   - Couche hybride Google : extraction dynamique des jetons (`SNlM0e`, `f.sid`, `bl`), gestion multi-compte `authuser`, encodage/décodage `batchexecute`.
   - Validation stricte des tableaux JSON imbriqués via **Zod 4** dans `lib/rpc/mappers.ts` (jamais d'indices bruts dans les composants React).
   - Repli DOM centralisé dans `config/selectors.ts` (ordre de stabilité : `aria-label` → `role` → `data-*` → texte → classes).

2. **`.opencode/skills/wxt-mv3-patterns/SKILL.md`**
   - Pièges **WXT 0.21** & **Manifest V3** : cycle de vie du Service Worker (`chrome.alarms`, aucun état critique uniquement en RAM), absence de `DOMParser` dans le Service Worker.
   - Montage Shadow Root via `createShadowRootUi` (`cssInjectionMode: 'ui'`).
   - `optional_host_permissions` demandées par origine et configuration propre de `wxt.config.ts`.

3. **`.opencode/skills/storage-zod-dexie/SKILL.md`**
   - Persistance à deux étages : `chrome.storage.local` + **Dexie.js** (`IndexedDB`).
   - Conservation impérative des clés historiques `notybooklm-violet:data` et `notybooklm-violet:queue`.
   - Migrations `SCHEMA_VERSION` sans perte via `migrerDonnees()`, syntaxe Zod 4 (`z.url()` au lieu de `z.string().url()` déprécié), cloisonnement Dexie.js par `accountKey` et sérialisation des écritures côté background.

4. **`.opencode/skills/violet-ui-a11y/SKILL.md`**
   - Design system **NotebookLM Violet** (`#7C3AED`, `#8B5CF6`, `#0F172A`, `#1E293B`), cohérence entre Side Panel et Dashboard plein écran, aucun bandeau de licence/paywall.
   - Zéro chaîne codée en dur : tout passe par `lib/i18n.ts`.
   - Accessibilité clavier (*roving tabindex*, `Home`/`End`, rôles ARIA, `.nb-focus`).

5. **`.opencode/skills/extension-vitest-qa/SKILL.md`** *(optionnelle, recommandée)*
   - Patrons de mocks Chrome (`chrome.storage.local`, `chrome.tabs`, `chrome.alarms`, `chrome.runtime`).
   - Checklist de tests Vitest pour chaque lot livré (machine à états, backoff, migrations Zod, parseurs XML/RPC).

### Fichier racine `AGENTS.md`
Créer un fichier **`AGENTS.md`** court (30–40 lignes) à la racine du dépôt, lu automatiquement à chaque session par OpenCode, qui rappelle les règles d'or du dépôt et indique quelle skill charger selon le dossier/module modifié.

---

## 2. MCP à configurer dans OpenCode

Limiter idéalement à **2 ou 3 MCP actifs simultanément** pour préserver la fenêtre de contexte et la réactivité de l'agent. Les 5 serveurs décrits ci-dessous sont configurés dans `opencode.json` à la demande du projet ; si le contexte devient trop lourd, désactiver ponctuellement les serveurs non utilisés avec `"disabled": true` plutôt que de les supprimer.

### MCP indispensables

| MCP | Paquet | Rôle sur `Notybooklm` |
| :--- | :--- | :--- |
| **Context7** | `@upstash/context7-mcp` | Fournit la documentation officielle à jour de **WXT 0.21**, **Zod 4**, **Dexie.js**, **Vitest**, **JSZip** et **Tailwind v3**. Évite les anciens patterns Zod 3 ou MV2. |
| **Chrome DevTools MCP** | `chrome-devtools-mcp@latest` | Pilote Brave/Chrome en direct pour inspecter le DOM réel, lire la console et capturer les requêtes réseau `batchexecute` (`rpcids` réels et validation de `config/selectors.ts`). |

### MCP optionnels (activés dans ce dépôt)

| MCP | Paquet / endpoint | Quand l'utiliser |
| :--- | :--- | :--- |
| **Playwright MCP** | `@playwright/mcp@latest` | À partir de la fin de Phase 2 pour tester visuellement le Side Panel et le Dashboard (modes sombre/clair). Node.js 20+ requis. |
| **GitHub MCP** | serveur distant officiel `https://api.githubcopilot.com/mcp/` | Uniquement si les tâches sont suivies dans GitHub Issues / Milestones sur `DevopsAbdel/Notybooklm`. L'ancien paquet `@modelcontextprotocol/server-github` n'est plus maintenu. Les toolsets sont limités à `context,issues,pull_requests,projects` via l'en-tête `X-MCP-Toolsets`. |
| **Sequential Thinking** | `@modelcontextprotocol/server-sequential-thinking` | Ponctuellement pour concevoir les mappers `batchexecute` ou la file Studio différée post-quota. Node.js 24+ requis (vérifié : v26.13.0). |

> **Authentification GitHub :** l'OAuth générique d'OpenCode n'est pas accepté par `api.githubcopilot.com/mcp/` (pas d'enregistrement dynamique de client). La configuration utilise donc un **Personal Access Token** via `"oauth": false` et l'en-tête `Authorization: Bearer {env:GITHUB_PERSONAL_ACCESS_TOKEN}`. Définir `GITHUB_PERSONAL_ACCESS_TOKEN` dans l'environnement avant de lancer OpenCode, puis vérifier avec `opencode mcp list`. Ne jamais committer de token.

### À ne pas installer
- **Aucun MCP `filesystem`, `git` ou `shell`** : OpenCode possède déjà ses outils natifs pour lire/éditer les fichiers et exécuter `npm` / `git`.

---

## 3. Configuration `opencode.json` (racine du dépôt)

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "context7": {
        "type": "local",
        "command": ["npx", "-y", "@upstash/context7-mcp"]
      },
      "chrome-devtools": {
        "type": "local",
        "command": ["npx", "-y", "chrome-devtools-mcp@latest"]
      },
      "playwright": {
        "type": "local",
        "command": ["npx", "-y", "@playwright/mcp@latest"]
      },
      "sequential-thinking": {
        "type": "local",
        "command": ["npx", "-y", "@modelcontextprotocol/server-sequential-thinking"]
      },
      "github": {
        "type": "remote",
        "url": "https://api.githubcopilot.com/mcp/",
        "oauth": false,
        "headers": {
          "Authorization": "Bearer {env:GITHUB_PERSONAL_ACCESS_TOKEN}",
          "X-MCP-Toolsets": "context,issues,pull_requests,projects"
        }
      }
    }
  }
}
```

> **OpenCode V2 :** les serveurs sont déclarés sous `mcp.servers` et non plus directement sous `mcp`. Le champ `enabled` n'existe pas : un serveur est actif par défaut et se désactive avec `"disabled": true`. Vérifier avec `opencode mcp list`.

### Session navigateur connectée pour la capture des `rpcid`

Le MCP Chrome DevTools démarre par défaut un Chrome avec un profil dédié : il ne voit donc pas votre session Google. Pour capturer les vrais `rpcid` `batchexecute`, deux options officielles (le MCP ne garantit que Chrome, pas Brave) :

1. **Chrome ≥ 144 — connexion automatique** : dans Chrome, ouvrir `chrome://inspect/#remote-debugging` et autoriser les connexions de débogage, puis ajouter `--autoConnect` à la commande `chrome-devtools` dans `opencode.json`.
2. **Connexion manuelle (toutes versions)** : fermer Chrome, le relancer avec un profil **non par défaut** (obligatoire depuis Chrome 136), vous connecter à NotebookLM, puis ajouter `--browser-url=http://127.0.0.1:9222` à la commande `chrome-devtools` :

```json
"chrome-devtools": {
  "type": "local",
  "command": ["npx", "-y", "chrome-devtools-mcp@latest", "--browser-url=http://127.0.0.1:9222"]
}
```

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:TEMP\chrome-profile-stable"
```

> ⚠️ Le port de débogage donne à tout programme local le contrôle du navigateur : ne l'ouvrez que le temps de la capture et ne naviguez pas sur des sites sensibles pendant cette période.

Une fois la session visible (`opencode mcp list` puis liste des onglets), la capture se fait via le réseau DevTools, sans inventer d'identifiant : les valeurs trouvées sont ensuite consignées dans `lib/rpc/rpcids.ts` avec leur date de capture.

---

## 4. Ordre d'exécution avant la Phase 2

1. Créer `AGENTS.md` à la racine du dépôt et les 4–5 skills spécialisées dans `.opencode/skills/`.
2. Créer `opencode.json` avec **Context7**, **Chrome DevTools**, **Playwright**, **GitHub** et **Sequential Thinking**, définir `GITHUB_PERSONAL_ACCESS_TOKEN` dans l'environnement, puis vérifier avec `opencode mcp list`.
3. Lancer le **Message 2 (Phase 2)** en demandant à OpenCode d'utiliser `context7` pour vérifier les APIs WXT / Zod 4 / Dexie et `chrome-devtools` pour valider les endpoints réels de NotebookLM.