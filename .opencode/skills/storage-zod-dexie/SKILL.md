---
name: storage-zod-dexie
description: Persistance NotebookLM Violet — clés historiques chrome.storage.local, Zod 4, migration SCHEMA_VERSION et Dexie/IndexedDB en Phase 2.
---

# NotebookLM Violet — stockage, Zod et Dexie

## 1. Deux étages de persistance

- **Historique et configuration** : `chrome.storage.local`, clés immuables `notybooklm-violet:data` et `notybooklm-violet:queue`.
- **Phase 2** : Dexie.js / IndexedDB pour les volumes plus importants (sources, métadonnées RPC, index de recherche).
- Aucune migration ne doit supprimer ou renommer les deux clés historiques ; une sauvegarde v1 doit rester importable.

## 2. Zod 4

- Tous les schémas sont `.strict()` : les champs inconnus sont rejetés ou explicitement migrés.
- Remplacer progressivement `z.string().url()` (déprécié) par `z.url()`.
- Toute entrée utilisateur, fichier JSON ou réponse RPC passe par un schéma avant d'atteindre le store React.
- Aucun `any` : utiliser `unknown` puis `safeParse()` ou un type guard.

## 3. Migration `SCHEMA_VERSION`

- Passage à `schemaVersion: 2` pour rattacher la Bibliothèque aux vrais carnets : `notebookId`, `role`, `syncedAt`.
- `migrerDonnees()` comble les anciennes fiches avec `notebookId: null`, `role: 'unknown'` et conserve les données existantes.
- Tester la migration dans les deux sens : ancien → courant et import de sauvegarde → fusion.
- En cas d'échec : `StorageError('SCHEMA_INVALID')`, sans écraser les données présentes.

## 4. Dexie / IndexedDB

- Cloisonner par `accountKey` (`authuser`) : aucune fuite de données entre comptes.
- Ouvrir la base dans le Service Worker / Dashboard, jamais directement depuis un composant.
- Sérialiser les écritures côté background (file d'écriture ou ver) ; le store React ne sérialise que ses propres appels.
- Prévoir `unlimitedStorage` uniquement si le quota devient une limite mesurée, jamais par défaut.

## 5. Robustesse

- Gérer `chrome.runtime.lastError` et les erreurs de quota avec un toast explicite.
- Ne jamais réinitialiser silencieusement une file corrompue : la passer en `paused` avec une erreur visible.
- Export JSON : `schemaVersion` courant + `exportedAt`, fusion avec rémap des IDs en conflit, mode Remplacer explicite.

## 6. Tests

- Tests Vitest de migration sur schéma v1, ancien format et champs inconnus.
- Tests de fusion de sauvegardes avec IDs en conflit.
- Tests de file d'écriture Dexie si elle est introduite (mock IndexedDB ou fake-db).
