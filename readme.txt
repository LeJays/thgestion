TH PHOTOGRAPHY — WEDDING DESK PRO

Fichiers :
- index.html : application complète (HTML, CSS, JavaScript)
- logo-th-photography.jpeg : logo fourni par le client

Mise en ligne Netlify :
1. Gardez index.html et logo-th-photography.jpeg ensemble dans le dossier TH_Wedding_Desk_Pro.
2. Ouvrez https://app.netlify.com/drop
3. Déposez le dossier sur Netlify.
4. Ouvrez l'adresse publique fournie.

Fonctionnalités :
- Le tableau de bord affiche les cartes des mariages seulement.
- Ouvrir une carte pour modifier les informations à l'intérieur du mariage.
- Couleur et image personnalisées par mariage.
- Équipe, tâches, livrables, budget, coûts spécifiques, bénéfice estimé, encaissements, livraison et rappels.
- Export de sauvegarde JSON.

Limite importante :
Les données sont conservées dans le navigateur de l'appareil (localStorage). Elles ne se synchronisent pas automatiquement entre appareils ou utilisateurs. Pour cela, il faut connecter un backend/base de données (par exemple Supabase) et configurer ses règles de sécurité.

Gestion financière — TH Photography

La réserve de 20 % est mise de côté automatiquement : 20 % de chaque encaissement client part dans le fonds de réserve, sans saisie. Cet argent est bloqué et ne peut être retiré que le 1er mai de chaque année (contrôlé par le serveur). Les anciens transferts manuels restent dans l’historique mais ne sont plus comptés deux fois.

Argent disponible = encaissements − prestataires (montant engagé) − dépenses des événements (dépenses du mariage et coûts spécifiques) − réserve de 20 % − dépenses de l’entreprise − épargne. Le « reste pour l’entreprise » (avant dépenses générales) finance les dépenses de l’entreprise ; une alerte prévient si une dépense le dépasse.

Les trois compartiments d’épargne ont des objectifs et un registre de dépôts/retraits. Les dépôts déplacent la trésorerie vers l’épargne ; les retraits la ramènent en trésorerie. Ils ne sont pas des revenus ou des dépenses.

Les dépenses générales acceptent une catégorie, un moyen de paiement, une description et un justificatif PDF ou image (3 Mo maximum). Les justificatifs sont conservés dans Netlify Blobs et leur téléchargement vérifie l’espace privé existant. Les dépenses d’un mariage restent saisies dans sa fiche pour éviter un double comptage.

Le résultat estimé correspond aux contrats moins les coûts engagés, avant fiscalité. Les affectations internes (réserve, épargne et ancienne enveloppe entreprise de 10 %) ne sont pas des charges. Les coûts spécifiques d’un mariage sont considérés comme payés lors de leur saisie ; les prestataires distinguent le coût engagé du montant payé.

Les soldes du bilan sont cumulés. Les filtres mois, trimestre et année s’appliquent aux flux et aux graphiques. Les encaissements historiques sans date sont repris à la date de migration, jamais à une date de paiement inventée. Les nouvelles variations d’encaissements utilisent la date indiquée dans la fiche.

Les dossiers sont repris depuis le navigateur au premier accès à un espace sans dossiers en ligne. Les versions en ligne deviennent ensuite la référence. Le navigateur garde un cache et une récupération exportable dans Paramètres. Une erreur d’enregistrement conserve les modifications et propose une reprise ; un conflit de version demande un rechargement explicite. Les transferts sont bloqués tant que les dossiers ne sont pas synchronisés. Les mariages avec des opérations financières sont conservés dans le registre et ne peuvent pas être supprimés.

L’accès conserve le mécanisme d’espace privé de l’application existante, lié au navigateur. Cette mise à jour n’ajoute pas de comptes utilisateurs ni de rôles. Les sauvegardes financières ne contiennent aucun identifiant d’accès à l’espace ; elles ne connectent pas automatiquement un autre appareil au même espace. Les fichiers justificatifs restent téléchargeables séparément.

Vérifications : npm test ; npm run typecheck. Pour les parcours navigateur, démarrer Netlify Dev sur le port 8889, puis npm run test:ui. Les tests navigateur utilisent une API simulée ; les tests serveur isolent le stockage. La nouvelle migration est appliquée automatiquement par Netlify au déploiement. Les tests ne modifient pas la base existante et ne remplacent pas la validation après déploiement.

Salaires et primes

La page « Salaires et primes » contient la fiche de chaque employé : nom, poste, téléphone, salaire mensuel, date d’embauche et statut. Pour chaque mois de paie, elle indique qui est payé et qui reste à payer. On peut payer un salaire à la fois ou tous ceux du mois en une seule fois. Le serveur refuse de payer deux fois le même salaire pour un même mois. Une prime de travail se verse à tout moment, demande un motif et peut être donnée plusieurs fois.

Chaque paiement est enregistré comme une dépense de l’entreprise (catégories « Salaires » et « Primes de travail »). Il réduit donc l’argent disponible et apparaît dans le bilan et dans Gestion des dépenses, où il est affiché en lecture seule. Un paiement qui dépasse l’argent disponible demande une confirmation. Annuler un paiement remet l’argent dans l’argent disponible, et l’annulation reste dans l’historique. Un employé passé en inactif n’est plus payé.

Types de prestations

En plus des mariages, l’application gère les événements et les shootings photo. Le type se choisit à la création (« + Nouvelle prestation ») et peut être changé dans la fiche. Chaque type a ses propres tâches et livrables par défaut (un shooting a une checklist plus courte, centrée sur la séance photo), ainsi que des libellés adaptés. Un filtre par type est disponible dans « Mes prestations », et le type apparaît sur les cartes, dans le calendrier, les clients, les tâches et la réserve. Les dossiers existants sans type sont considérés comme des mariages. Les calculs financiers (réserve de 20 %, argent disponible, bilan) s’appliquent de la même façon aux trois types.

Factures et proformas

Chaque prestation a un onglet « Factures & proformas ». Un nouveau document est pré-rempli à partir de la fiche (client, téléphone, lieu, prix, livrables, avance encaissée) et reste entièrement modifiable : numéro, dates, intitulé, détails de l’offre (puces avec « • » ou « - »), lignes, remise, avance, modalités de paiement et note. Le serveur recalcule toujours le total et numérote automatiquement (FAC-2026-001, PRO-2026-001) si le numéro est laissé vide. Une proforma se transforme en facture en un clic. « Imprimer / PDF » ouvre l’impression A4 du navigateur (choisir « Enregistrer en PDF »). Les coordonnées imprimées (nom, téléphone, NIU, site…) se modifient sur la page « Factures et proformas ». Une prestation ayant des documents ne peut pas être supprimée.

Alertes automatiques et indicateurs

Le tableau de bord signale les factures échues non payées, les soldes clients dont la prestation est passée, les prestataires restant à payer, les salaires du mois précédent non payés et une trésorerie négative. Le nombre d’alertes s’affiche dans le menu ; avec les notifications autorisées, un rappel est envoyé une fois par jour. Les indicateurs clés montrent la marge bénéficiaire (contrats de l’année moins leurs coûts et les dépenses de l’entreprise), le chiffre d’affaires et son évolution par rapport à l’année précédente, les dépenses du mois, la trésorerie disponible, la valeur du matériel et les dettes fournisseurs.

Matériel

La page « Matériel » tient l’inventaire (catégorie, n° de série, date et prix d’achat, valeur actuelle, statut). La valeur actuelle des articles non vendus ni perdus forme la « Valeur du matériel ». Un bouton estime la valeur par amortissement linéaire sur 5 ans. L’inventaire ne crée pas de dépense : l’achat se saisit séparément dans Gestion des dépenses.

Comptes et rôles

L’espace de gestion demande maintenant une connexion (email et mot de passe, via Netlify Identity). À la première ouverture, depuis l’appareil habituel, le premier compte créé devient « gérant » et récupère les dossiers déjà enregistrés. Le gérant ajoute ensuite son équipe dans « Comptes et accès » (nom, email, rôle, mot de passe provisoire), change les rôles ou retire un accès, avec effet immédiat.
Rôles : le gérant voit et gère tout. L’assistant gère les prestations, le programme, l’équipe, les tâches, la livraison et les rappels, mais le serveur ne lui envoie aucun montant (prix, avances, coûts, trésorerie, salaires, factures, dettes, matériel, journal) et refuse ses opérations financières. Les montants déjà enregistrés sont conservés quand un assistant modifie un dossier.
Le journal d’activité du bilan indique le compte qui a fait chaque opération. « Mot de passe oublié » envoie un lien de réinitialisation par email.
