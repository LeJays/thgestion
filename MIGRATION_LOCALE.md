# Migration locale indépendante de Netlify

## Objectif

Faire tourner le projet sur la machine avec un serveur Node.js et une base Neon configurée dans `.env`. Le navigateur ne reçoit jamais `DATABASE_URL`. Cloudflare ne fait pas partie de cette première étape.

La règle de migration est de conserver les méthodes, calculs, validations, droits et parcours déjà présents. Les changements portent sur le transport HTTP et les fournisseurs techniques.

## Architecture cible locale

- Interface React servie localement.
- API Node.js locale sous `/api/*`.
- PostgreSQL Neon via `DATABASE_URL` chargée côté serveur.
- Authentification locale avec mots de passe hachés et sessions serveur, en gardant les rôles gérant/admin/assistant.
- Stockage des fichiers joints et documents partagés dans Neon, avec les mêmes contrôles d’accès et de format.
- Migrations PostgreSQL existantes conservées et exécutables depuis la machine.

## État du portage

- Les handlers serveur métier sont dans `server/routes/` ; leurs règles et validations ont été conservées, seuls les adaptateurs techniques changent.
- Les appels du navigateur visent `/api/*` au lieu des routes Netlify.
- Le serveur Node applique les fichiers SQL de `db/migrations/` et sert l’interface depuis `http://localhost:8889`.
- Les adaptateurs PostgreSQL et identité sont dans `server/platform/` ; les fichiers sont également stockés dans Neon.
- La page d’entrée React avec authentification et tableau de bord est en place ; les écrans métier complets sont provisoirement conservés dans `legacy.html` et restent à porter.
- La connexion Neon et le démarrage local doivent être configurés avant de pouvoir faire fonctionner l’application.

## Dépendances actuelles repérées

| Partie | Usage actuel | Remplacement local prévu |
| --- | --- | --- |
| `netlify/functions/*.mts` | API métier | Routes Node sous `/api/*` |
| `@netlify/database` | Pool PostgreSQL | Pool PostgreSQL configuré par `DATABASE_URL` |
| `@netlify/identity` | Connexion, comptes et sessions | Auth locale compatible avec les rôles existants |
| `@netlify/blobs` | Reçus, documents et images | Répertoire privé local et accès authentifié |
| `/.netlify/functions/*` | URL appelée par le navigateur | `/api/*` |
| `assets/identity.js` | Client d’identité Netlify | Client d’authentification local |
| `netlify/database/migrations` | Migrations PostgreSQL | `db/migrations/` exécuté par le serveur Node local |

## Routes métier à conserver

Les fonctions existantes couvrent le compte et les rôles, la synchronisation des prestations et finances, les dépenses, la paie, les dettes, les reçus prestataires, les programmes, les justificatifs, les documents partagés et l’affichage des documents.

Les modules de calcul (`*-math.js`) sont la référence métier. Ils ne doivent pas être modifiés pour adapter le serveur.

## Ordre de portage

1. Configurer `DATABASE_URL` dans `.env` et vérifier l’application des migrations sur une base Neon de développement.
2. Vérifier le démarrage local et les routes portées sans modifier les règles de calcul.
3. Migrer l’interface vers React et la relier à la même API.
4. Comparer les parcours et calculs existants avant de considérer la migration locale terminée.

## Configuration locale

Le fichier `.env` sera ignoré par Git. Un `.env.example` indiquera les variables requises sans contenir de secrets. La chaîne Neon sera lue exclusivement par le serveur Node.

