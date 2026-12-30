# Seutou Daouda Diaw

Application web pour gérer la caisse familiale Seutou Daouda Diaw, dédiée aux journées de ziar : cotisations mensuelles, dépenses, autres entrées et bilan détaillé, à partir de janvier 2027. Elle s'installe sur l'écran d'accueil du téléphone.

En ligne : https://layeuh99.github.io/caisse-familiale/

## Rôles

| Rôle | Droits |
|---|---|
| Responsable | Tout, dont les comptes, les tarifs et les numéros de paiement |
| Gestionnaire | Membres, cotisations et dépenses ; pour les trésoriers |
| Visualisation | Vue simple : cotisations, argent entré, sorti et restant ; pour le reste du bureau |
| Visiteur | Consultation des cotisations seulement ; pour la famille |

Les accès se créent dans **Réglages > Gérer les comptes**. Chaque membre du bureau reçoit un lien personnel, qui ne sert qu'une fois. La famille partage un seul lien, que le responsable peut changer. La personne choisit un numéro de téléphone ou un nom d'utilisateur, et un mot de passe ; le lien fixe son rôle et les règles Firestore le vérifient. Sans adresse mail, un mot de passe oublié se règle avec un nouveau lien.

Chaque enregistrement porte le nom de son auteur. Une cotisation ou une dépense ne s'efface pas : elle s'annule et reste visible.

## Règles de la caisse

La liste contient les petits-fils et petites-filles du grand-père, qui cotisent, et les juniors, trop jeunes pour cotiser. La place de chacun se choisit dans **Membres > Classer les membres** ; une personne non classée compte comme cotisante.

Un homme cotise 2 000 F et une femme 1 000 F par mois. Chaque cotisation est à payer au plus tard le 10 du mois ; après cette date, elle est comptée en retard, même si elle finit par être versée. Un versement reçu avant janvier 2027 compte pour janvier. Les montants et le jour limite se changent dans les réglages.

## Affichage

Ceux qui consultent seulement ont une vue simple : grands symboles, vert pour payé, rouge pour en retard, gris pour pas encore, et un bouton qui lit le résumé à voix haute. Le bouton « Installer l'application » place l'icône sur l'écran d'accueil.

La couleur de base est le bleu ; le responsable peut en choisir une autre dans les réglages. Le bouton à côté des réglages passe du mode clair au mode sombre ; sans choix, l'application suit l'appareil. Dans les fenêtres, la croix recule d'un cran. Un membre ou un compte peut être désactivé, puis réactivé. La rubrique **Bureau** montre à tous les postes et les personnes ; elle suit la gestion des comptes. Un appui sur le portrait ouvre la date du prochain ziar.

## Reçus

Chaque paiement donne un reçu en image JPEG (environ 100 Ko, pour WhatsApp) et en PDF : montant en chiffres et en lettres, mois réglés, moyen, référence et signature de la personne qui a encaissé. Les signatures sont enregistrées dans la base (`reglages/signature` pour le responsable, `signatures` pour les autres trésoriers), jamais dans ce dépôt. Quand tous les mois du reçu sont réglés, un tampon « PAYÉ » avec la date du paiement est ajouté.

## Paiements Wave et Orange Money

L'application affiche les numéros de réception dans les relances et enregistre la référence de chaque transaction. Elle refuse une référence déjà utilisée. Elle n'encaisse pas l'argent elle-même : le paiement automatique demande un compte marchand et un serveur pour garder la clé secrète, ce qu'un site statique ne permet pas.

## Mise en place de Firebase

1. Créer un projet sur https://console.firebase.google.com (offre gratuite Spark) et y ajouter une application Web. Copier sa configuration dans `js/firebase-config.js`.
2. **Authentication** : activer « Adresse e-mail/Mot de passe ». Dans **Paramètres > Domaines autorisés**, ajouter `layeuh99.github.io`, et `localhost` pour les essais.
3. **Firestore** : créer la base en mode production, puis publier le contenu de `firestore.rules`.
4. Dans Firestore, créer le document `systeme/proprietaire` avec un champ texte `email` : l'adresse du responsable, en minuscules.
5. Ouvrir le site avec `?installer` à la fin de l'adresse, saisir cette adresse, puis suivre le lien reçu par mail.

Les clés de `js/firebase-config.js` sont publiques par conception. Les données sont protégées par `firestore.rules`. Ne pas ajouter au dépôt les copies de sauvegarde `.json` : elles contiennent les noms et les montants.

## Essai en local

Avec Tomcat démarré : http://localhost:8080/caisse-familiale/

## Fichiers

- `js/app.js` : écrans, calculs et bilan
- `js/auth.js` : connexion et mots de passe
- `js/comptes.js` : gestion des comptes
- `js/base.js` : lecture et écriture dans Firestore
- `js/recu.js` : reçus et justificatifs en PDF, avec jsPDF 4.2.1 (licence MIT)
- `firestore.rules` : droits d'accès
- `sw.js` : ouverture avec un réseau faible

## Message du mois

Les membres du bureau publient un texte, une voix (2 minutes au plus) ou les deux. `js/son.js` convertit l'audio en MP3 léger, rangé dans `sons` ; le texte est dans `messages`.

## Nouveaux membres

Une personne absente de la liste remplit une demande (`demandes`, une par compte). Un trésorier l'accepte, la relie à une fiche existante ou répond qu'il ne peut pas la confirmer. Rien n'entre dans `membres` sans lui.

## Sécurité

- `firestore.rules` décide de tout : l'application ne fait qu'afficher. À publier dans la console Firebase après chaque changement.
- Le téléphone et la note d'un membre sont dans `prive`, invisible pour les visiteurs de la famille.
- `index.html` limite les scripts et les connexions (Content-Security-Policy). Si un script intégré change, recalculer son empreinte `sha256`.
- Les polices sont dans `fonts` (licences dans `fonts/LICENCES.txt`) : rien n'est demandé à Google Fonts.
