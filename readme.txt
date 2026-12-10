TH PHOTOGRAPHY — WEDDING DESK

Démarrage local
1. Installer Node.js 22 ou ultérieur et PostgreSQL/Neon.
2. Copier .env.example vers .env puis renseigner DATABASE_URL avec la chaîne de connexion Neon.
3. Exécuter npm install.
4. Exécuter npm run dev puis ouvrir http://localhost:5173. Le serveur API local écoute sur le port 8889.

Le serveur Node local applique les migrations PostgreSQL de db/migrations au premier démarrage. La chaîne DATABASE_URL reste côté serveur et ne doit jamais être publiée. Les dossiers, finances, comptes et fichiers sont enregistrés dans Neon. Le navigateur conserve un cache de travail ; il n’est pas la source de référence une fois la synchronisation réussie.

L’adresse racine ouvre directement l’application complète et son écran de connexion. L’interface utilise les routes /api.

Règle de migration : les calculs, validations, rôles et règles de gestion existants restent la référence. Les modules finance-math.js, business-math.js, debts-math.js et reminders-math.js ne doivent pas être changés pour adapter l’infrastructure.

Authentification locale : le premier compte créé devient gérant et rattache les dossiers du navigateur. Le gérant crée les comptes d’équipe avec un mot de passe provisoire. En mode local, un lien de réinitialisation valable 30 minutes est affiché dans le terminal du serveur au lieu d’être envoyé par email.

Créer un compte gérant directement dans Neon : configurer DATABASE_URL dans .env, puis exécuter npm run create-manager. La commande demande l’espace, l’adresse e-mail, le nom et le mot de passe (saisie masquée), puis enregistre le mot de passe haché.

Fichiers importants
- server.mjs : serveur HTTP et service des routes locales.
- server/routes/ : opérations métier précédemment exposées comme fonctions hébergées.
- server/lib/ : accès, transactions, audit et règles d’accès conservés.
- server/platform/ : adaptateurs PostgreSQL, sessions locales et fichiers.
- db/schema.mts et db/migrations/ : schéma et migrations PostgreSQL.
- tests/ : vérifications existantes des calculs et parcours.

La migration de l’interface vers React et une éventuelle préparation Cloudflare restent à faire après stabilisation de l’exécution locale.
