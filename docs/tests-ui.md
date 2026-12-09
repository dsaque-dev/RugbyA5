# Tester l'interface : guide pour l'agent de test

Application : **Rugby à 5 - LIFR**, organisation des tournois (opens et férias) de la ligue Île-de-France.
Interface en français. Ce guide dit où tester, avec quels comptes, quels parcours, ce qu'on attend, et comment rendre compte.

## 1. Lancer l'application

- **Version en ligne** : **https://rugby-a5.dsaque.workers.dev** (déployée à chaque merge dans `main`, voir `docs/deploiement.md`). C'est elle qu'il faut tester en priorité, depuis un téléphone aussi.
- En local : depuis la racine du dépôt, `npm run dev` (installe, compile les paquets, lance l'appli). Adresse : **http://localhost:4200**.
- L'appli parle à un projet Supabase dont l'adresse et la clé publique sont dans `packages/app/src/app/supabase.config.ts`. Aucun secret n'est nécessaire pour tester.
- Les migrations de `supabase/migrations/` (dans l'ordre des dates) et les deux scripts de `supabase/seed/` doivent être passés. Sans la vue `regional_standings`, la page Classement est vide ; sans `match_sheets` (avec `referees` et `coach`), les feuilles de match échouent.

## 2. Se connecter (point délicat pour un agent)

La connexion se fait **par lien magique envoyé par e-mail** : Connexion › saisir l'e-mail › « Recevoir le lien » › ouvrir le lien reçu **dans le même navigateur**. Les adresses de retour autorisées sont `http://localhost:4200/**` et `https://rugby-a5.dsaque.workers.dev/**` (réglage Supabase › Authentication › URL Configuration).

Si le modèle d'e-mail contient le code (voir `supabase/README.md`), l'e-mail contient aussi un **code à 6 chiffres** : après « Recevoir le lien », saisir le code dans « Code à 6 chiffres » › « Valider le code ». Ce chemin marche depuis n'importe quel appareil, sans ouvrir le lien.

Pour un agent, il faut une boîte aux lettres qu'il sait lire (adresse dédiée ou alias), ou que l'humain lui fournisse le lien. Il n'existe pas de connexion par mot de passe. Si c'est bloquant, on peut en ajouter une réservée aux essais : le demander.

## 3. Comptes de test et rôles

Un compte se crée à la première connexion (il faut s'être connecté une fois avant d'avoir un rôle). Les rôles :

| Rôle | Ce qu'il fait dans l'interface | Comment l'obtenir |
|---|---|---|
| Visiteur | Accueil, Classement, tournois publiés en lecture seule | aucune connexion |
| Responsable d'équipe | Mes équipes, Inscriptions, feuille de match de ses équipes | créer une équipe (il en est le responsable) |
| Représentant de club | Candidatures pour accueillir un tournoi | l'administrateur le rattache à un club (Administration › Comptes › « Rattacher à un club », ou Attribution › Représentants des clubs) |
| Club organisateur | Fiche de ses tournois (feuilles de match, lieu, table de marque) | devient organisateur quand l'administrateur lui attribue un tournoi |
| Table de marque | Saisie des scores d'un tournoi | l'organisateur ou l'administrateur la désigne par e-mail dans la fiche du tournoi › « Lieu et table de marque » |
| Administrateur | Tout : tournois, clubs, saisons, attribution, classement régional | le premier administrateur se crée en SQL (voir ci-dessous) ; les suivants se nomment dans Administration › Comptes |

À coller dans le SQL Editor de Supabase (remplacer l'e-mail) :

```sql
-- administrateur
insert into public.user_roles (user_id, role)
select id, 'admin' from public.profiles where email = 'admin-test@exemple.fr'
on conflict do nothing;

```

Il faut au minimum : un administrateur, un responsable d'équipe, un représentant de club, et un visiteur (sans compte). Un seul compte peut cumuler plusieurs rôles ; mieux vaut plusieurs comptes pour tester les droits.

## 4. Plan de l'application

Barre du haut, toujours visible : **Accueil · Tournois · Classement · Connexion** (devient **Mon compte** une fois connecté). Le logo ramène à l'accueil.

- **Accueil** : bannière, titre, raccourcis, puis « À faire » (feuilles de match à remplir, pour un responsable : un clic ouvre directement Mon compte › Inscriptions avec la feuille concernée dépliée ; « Inscriptions ouvertes » ouvre Inscriptions), « Inscriptions ouvertes », « En direct » (tournois du jour : derniers résultats et prochains matchs, actualisés toutes les 30 s), « Cette semaine » (tournois des 7 prochains jours, y compris ceux présents sur l'appareil dont le programme n'est pas encore publié ; ceux-ci figurent aussi sous « Autres tournois sur cet appareil » dans Tournois).
- **Tournois** : une seule liste « Tournois de la ligue » avec filtre par catégorie ; chaque carte indique date, demi-journée, club, nombre d'équipes et l'**état unique** du tournoi (À attribuer, Attribué, Inscriptions ouvertes, …, Terminé). Pour l'organisateur ou l'administrateur d'un tournoi sans programme : bouton **« Préparer le programme »**, qui préremplit la création. « Nouveau tournoi » reste pour un tournoi hors calendrier. « Autres tournois sur cet appareil » liste ceux qui ne sont pas au calendrier.
- **Classement** : classement du championnat, un onglet par catégorie.
- **Mon compte**, onglets selon le rôle : Mes équipes · Inscriptions · Candidatures (représentant de club). Les anciens onglets « Feuilles de match » et « Organisation » ont disparu : tout passe par la **fiche du tournoi** (page Tournois › « Mes tournois à organiser » pour l'organisateur désigné, même si le tournoi n'est pas publié ; bouton « Fiche du tournoi » sur les cartes pour l'administrateur).
- **Administration** (administrateur seulement, dans la barre du haut) : Attribution (grille et candidatures) · Toutes les équipes · Tournois · Clubs · Saisons · Comptes.
- **Confirmations** (suppressions, remplacement d'un programme) : boîte dans l'appli, pas du navigateur.
- **Un tournoi ouvert** : onglets Programme · Matchs · Terrain (saisie seulement) · Classements.

Catégories : Open masculin, Open féminin, Masculin +35, Mixte, Mixte +35, Mixte +50.

## 5. Parcours à tester

Pour chaque parcours : étapes, puis résultat attendu.

**P1. Visiteur.** Ouvrir l'appli sans compte. *Attendu* : accueil avec bannière et news vides ; Classement lisible ; page Tournois sans bouton « Nouveau tournoi » ni liste d'appareil, avec « Connecte-toi pour créer ou saisir un tournoi » ; aucun accès aux feuilles de match.

**P2. Connexion et déconnexion.** Connexion › e-mail › lien › retour dans l'appli. *Attendu* : « Connecté : … », ligne « Rôle : … » cohérente. « Se déconnecter » : retour au visiteur, rôles effacés.

**P3. Équipes (responsable).** Mon compte › Mes équipes : « Nouvelle équipe » en haut, recherche du club par code ou nom, catégorie, nom ; la liste en dessous, avec filtre par catégorie. Modifier une équipe ; la suppression n'est proposée qu'à l'administrateur (avec confirmation). *Attendu* : nom d'équipe unique par club et catégorie (message sinon) ; une liste rafraîchie après chaque action.

**P4. Clubs et saisons (administrateur).** Onglets Clubs (recherche, ajout, modification, suppression avec confirmation ; un club qui a des équipes ou des tournois ne se supprime pas, avec un message clair en haut de page) et Saisons (calendrier : dates de samedi, jamais deux fois le même week-end). La saison **2026/2027** existe déjà (10 dates d'open, 6 de féria, la finale).

**P5. Candidatures et attribution.** (a) Administrateur : Attribution › Représentants des clubs › e-mail + club › « Ajouter le représentant » (le compte doit s'être connecté une fois). (b) Repousser la date limite des candidatures (celle de 2026/2027 était le 30 septembre : **candidatures closes** tant qu'on ne la repousse pas). (c) Représentant : Candidatures › date, catégorie (open), jour et demi-journée souhaités, message › « Proposer mon club ». (d) Administrateur : Attribution › « Attribuer » ; le jour et la demi-journée **proposés par le club sont respectés** (l'administrateur ne choisit que ce que le club a laissé « indifférent »). *Attendu* : le tournoi existant de cette date et catégorie est mis à jour (pas de doublon), le proposant devient organisateur, les autres candidatures du même tournoi passent en « Non retenue ».

**P6. Inscription d'une équipe.** (a) Administrateur : Tournois › « Modifier » : ouverture et **clôture obligatoire**, case « Publié : visible par tous ». (b) Responsable : Inscriptions › « Inscriptions ouvertes » › « Inscrire » une de ses équipes de la bonne catégorie ; « Annuler » tant que c'est ouvert. *Attendu* : l'équipe d'une autre catégorie n'est pas proposée ; l'heure d'inscription ne se modifie pas ; hors période, plus d'inscription.

**P7. Feuille de match.** Responsable : Inscriptions › Mes inscriptions › « Feuille de match ». Remplir : joueurs (**11 maximum**, nom, prénom, licence ou `PASS RUGBY1`, mineur, un capitaine), **2 arbitres** (formé), **1 entraîneur** (diplômé D ou en cours ECF). « Enregistrer », puis « Envoyer au club organisateur ». Organisateur ou administrateur : fiche du tournoi › Feuilles de match › « Ouvrir » › corriger › « Marquer comme vérifiée » ; « Rouvrir la feuille ». « Imprimer » : la feuille seule s'imprime.

*Effectif de l'équipe* (responsable, feuille non vérifiée) : au-dessus des joueurs, l'effectif connu de l'équipe se **coche** (jamais plus de 11 joueurs sur la feuille) ; un arbitre et l'entraîneur se choisissent dans les listes « Choisir dans l'effectif ». Sur une feuille remplie à la main, « Garder dans l'effectif (n nouvelle(s) personne(s)) » mémorise joueurs, arbitres et entraîneur pour les feuilles suivantes ; « Retirer de l'effectif » oublie une personne sans toucher aux feuilles déjà remplies. *Attendu* : la deuxième feuille de la même équipe se remplit en quelques coches ; un mineur reste marqué mineur ; l'effectif d'une équipe n'est visible que de son responsable, de l'administrateur et de l'organisateur d'un tournoi où elle est inscrite.
La licence est `AAAAMMS` + 6 chiffres : année de naissance, mois de naissance, **sexe au 7e chiffre (1 homme, 2 femme)**. Exemples réels : `1998111771181` (homme, né en novembre 1998), `2001101692236` (homme, né en octobre 2001).
*Alertes attendues* (jamais bloquantes) : plus de 11 joueurs ; plus de 2 mineurs ; pas de capitaine ou plusieurs ; licence manquante, invalide ou en double ; Pass Rugby1 (libre jusqu'au 30 octobre, ensuite un seul par feuille et réservé aux joueurs) ; moins de 2 arbitres ; pas d'entraîneur ; mixte, +35 ou +50 avec moins de deux joueuses ; open féminin avec une licence masculine ; mineur non coché, ou majeur coché mineur (aucune alerte le mois des 18 ans). Une feuille **vérifiée n'est plus modifiable** par le responsable.

**P8. Créer un tournoi.** Compte avec rôle de gestion : Tournois › « Nouveau tournoi » : type (Open ou Féria) → date du calendrier (filtrée par le type) → catégorie → nom (prérempli, modifiable) → format → équipes (cases à cocher, ou choix par ligne) → horaires (premier match, durée disponible **proposée d'après le programme** (créneaux × (2 mi-temps + transition), modifiable, lien « Utiliser la durée calculée »), avec **dernier match et heure de fin affichés**, transition, mi-temps) → « Créer et composer les poules ». *Attendu* : le tournoi s'ouvre sur l'onglet **Programme** ; poules tirées en serpentin selon le rang régional, équipes d'un même club séparées quand c'est possible.

**P9. Saisir un tournoi.** Onglet Matchs : saisir des essais dans « Valider le score », « Modifier le score », « Effacer », forfait (aucune signature demandée : le bloc « Signatures » disparaît et la ligne « Forfait : aucune signature requise » s'affiche), mort subite en cas d'égalité. Onglet Classements : classement final ; l'administrateur voit « Envoyer au classement régional » quand tous les matchs sont joués. *Attendu* : les matchs de classement se remplissent à mesure ; les places en jeu sont indiquées.

**P9a. Ouverture des inscriptions en lot (administrateur).** Administration › Tournois : cases à cocher devant chaque tournoi, bouton « À ouvrir » (tournois avec un club et sans période d'inscription), choix du nombre de jours avant le tournoi pour la clôture (7 par défaut, à 23 h 59), « Ouvrir les inscriptions (N) » avec confirmation : ouverture immédiate et publication. *Attendu* : les tournois sans club et ceux dont la clôture serait déjà passée sont ignorés avec un message ; les inscriptions apparaissent côté responsable ; « Modifier » reste possible tournoi par tournoi.

**P9b. Inscriptions : validation par l'administrateur.** Administration › Tournois › « Gérer les inscriptions » : liste des équipes inscrites par ordre d'arrivée (heure d'inscription), avec statut (À traiter, Retenue, Liste d'attente, Refusée) et boutons Retenir / Attente / Refuser. Les équipes refusées restent listées (grisées) avec « Rétablir ». Un responsable ne peut annuler que son inscription encore « à traiter » (une équipe retenue ou en attente : message « contacte l'administrateur »). Le résumé suit la sélection (« N équipes retenues… ») et indique si le nombre d'inscrites correspond à un format (« il suffit de valider ») ou non. Le bouton « Valider les N équipes » ou « Sélectionner N équipes » retient une équipe par club d'abord (la première arrivée), puis comble par ordre d'arrivée ; les autres passent en liste d'attente. *Attendu* : ensuite, Tournois › « Préparer le programme » (ou Nouveau tournoi sur la même date et catégorie) ne propose et ne coche que les équipes retenues ; avant toute sélection, toutes les inscrites sont cochées ; le formulaire suit les nouvelles inscriptions tant qu'on n'a rien coché soi-même.

**P9c. Comptes (administrateur).** Administration › Comptes : liste de tous les comptes (nom, e-mail, dernière connexion ou « jamais connecté », rôles : Administrateur, Organisateur / Table de marque d'un tournoi, Représentant d'un club, nombre d'équipes), recherche par nom, e-mail ou club. Actions : **Renommer**, **Nommer admin / Retirer admin** (avec confirmation), « × » pour retirer un rôle de tournoi ou un rattachement de club, **Rattacher à un club**, **Supprimer le compte**, et « Inviter par e-mail » (envoie le lien de connexion ; le compte n'apparaît dans la liste qu'après rechargement de la page, « jamais connecté » jusqu'à sa première connexion). *Attendu* : sur sa propre fiche, pas de boutons « Retirer admin » ni « Supprimer le compte » (« C'est ton compte ») ; impossible de retirer le dernier administrateur (message clair) ; la suppression d'un compte qui gère des équipes est refusée avec un message ; un non-administrateur n'a pas l'onglet.

**P9d. Clôture du tournoi et validation des résultats.** Organisateur (ou admin) sur un tournoi ouvert en saisie, onglet Classements : quand tous les matchs sont joués, « Clôturer le tournoi » (confirmation) ; avant, le message dit que la clôture sera possible quand tous les matchs seront joués. Après clôture : « Tournoi clôturé le … : en attente de validation par l'administrateur », avec « Rouvrir » tant que les résultats ne sont pas validés. Administrateur : l'accueil affiche « Résultats à valider » (un clic ouvre le tournoi) ; pour un open, « Envoyer au classement régional » met le classement à jour **et valide** les résultats ; pour une féria (pas de classement régional), « Valider les résultats ». *Attendu* : après validation, « ✓ Résultats validés le … » ; l'organisateur ne peut plus rouvrir (message « demande à l'administrateur ») ; un administrateur peut rouvrir ; la table de marque et un visiteur n'ont pas ces boutons ; l'organisateur ne peut pas valider.

**P10. Synchronisation et page publique.** Tournoi créé depuis une date du calendrier déjà attribuée : indicateur discret ✓ À jour / ⏳ En attente (n modifications) / ⚠ Hors connexion, sans bouton ; envoi automatique à l'ouverture, au retour du réseau et toutes les 20 s. Tournoi **publié** : visiteur sans compte › Tournois › « Tournois de la ligue » › ouvrir : programme, matchs, classements en **lecture seule**, actualisés toutes les 30 secondes ; aucune saisie. **Saisie depuis un autre appareil** : un administrateur, l'organisateur ou la table de marque du tournoi qui ouvre le tournoi publié voit « Saisir les scores sur cet appareil » (aussi « Ouvrir pour saisir les scores » dans la liste Tournois) : le programme et les scores sont chargés depuis la base et la saisie, les signatures et l'envoi au classement régional deviennent possibles. *Attendu* : sans connexion, les scores restent sur l'appareil et partent au retour ; un visiteur ne voit jamais ce bouton.

**P11. Classement du championnat.** Page Classement : un onglet par catégorie, saison la plus récente, « après la date D3 » ; points 6-5-4-3-2 puis 1 par équipe ayant participé ; égalité départagée par la différence d'essais. Le **mixte +50 n'a pas de classement** (participation seulement).

**P13. Signatures.** (a) Feuille d'équipe : le responsable ouvre sa feuille › « Signer et envoyer au club organisateur » › dessine au doigt (ou à la souris) dans la zone › « Valider la signature » : la feuille est signée **et envoyée en une seule action** (« Signer la feuille » seule reste possible pour signer sans envoyer ; avec une signature à jour, le bouton devient « Envoyer au club organisateur ») ; modifier la feuille après coup rend la signature caduque (message « à signer de nouveau »). L'organisateur voit la signature, un avertissement si elle manque ou est caduque ; elle figure sur l'impression. (b) Match : dans l'onglet Matchs d'un tournoi, sous un match dont le score est saisi : **Signatures** › toucher **l'emplacement entier** de la signature (cadre vide ou tracé existant, aussi à la touche Entrée ; plus de bouton « Signer / Refaire ») pour le capitaine de chaque équipe, l'arbitre 1 et l'arbitre 2 (grille de quatre cartes) ; « ✓ signée » ; un match est **signé** avec les deux capitaines et **au moins un des deux arbitres** (l'arbitre 2 est facultatif) : sinon le message « Il manque : … » liste ce qui manque, sinon « ✓ Match signé » ; changer le score rend les signatures caduques (« Score modifié : à signer de nouveau »). *Attendu* : le cadre touché est surligné et ouvre la zone de dessin ; une zone vide ou un simple point est refusé ; sans score, pas de signature de match ; le visiteur d'un tournoi publié voit seulement « Match signé : capitaine …, arbitre … » (ou « Signatures en cours : … » tant qu'il manque quelqu'un) (jamais le tracé) ; les tracés ne sont lisibles que de l'administrateur, de l'organisateur et de la table de marque.

**P14. Préparer le programme et table de marque.** (a) Administrateur ou organisateur d'un tournoi attribué sans programme : Tournois › carte du tournoi › « Préparer le programme » : type, date du calendrier, catégorie, **jour et heure** (14h00 si après-midi) et équipes inscrites sont préremplis. Créer : le tournoi s'ouvre. Recréer le même tournoi (autre appareil ou programme publié) : **boîte de confirmation** avant remplacement. (b) Fiche du tournoi › « Lieu et table de marque » : **lieu** du tournoi (public s'il est renseigné : visible sur les cartes Tournois et l'accueil), puis table de marque : choisir le tournoi, saisir l'e-mail d'un compte connecté au moins une fois › « Désigner » ; message clair si le compte est inconnu ; « Retirer » avec confirmation. Le compte désigné peut saisir les scores mais pas modifier le tournoi. (c) *Arbitres* : dans un programme à 2 poules, aucune équipe n'arbitre un match d'une équipe de son club (sauf cas inévitable, signalé avant création).

**P15. Mode terrain.** Dans un tournoi ouvert en saisie, onglet **Terrain** (absent en lecture seule) : choisir un terrain (Terrain 1, 2…). Le match en cours s'affiche avec deux gros compteurs : « +1 essai » par équipe (« −1 » pour corriger), puis « Valider le score » ; en cas d'égalité, la mort subite propose les deux équipes ; « Forfait » reste disponible. Le score validé, l'écran demande **les signatures à la suite** : capitaine de chaque équipe puis un arbitre (« 0/3 » à « 3/3 »), puis **passe seul au match suivant** du même terrain (« Ensuite : … »). « Passer les signatures de ce match » reporte les signatures (elles se font ensuite dans l'onglet Matchs). *Attendu* : un match joué mais non signé reste à l'écran ; un forfait ne demande aucune signature ; après le dernier match, « plus aucun match à jouer ni à signer » ; les scores saisis ici apparaissent dans Matchs et Classements, et inversement.

**P16. Fiche tournoi et état.** Page Tournois : chaque carte affiche **l'état unique** du tournoi (À attribuer, Attribué, Inscriptions ouvertes, Inscriptions closes, Équipes retenues, Programme prêt, En cours, À clôturer, Terminé ; « À clôturer » = programme existant, date passée, tournoi pas encore clôturé) à la place de « Programme publié / à venir » ; « · programme sur cet appareil » s'ajoute pour un tournoi présent sur l'appareil. L'état se déduit des dates d'inscription, de la sélection, du programme et de la clôture ; un visiteur ne voit pas « Équipes retenues » (les inscriptions ne sont pas publiques). Organisateur ou administrateur : bouton **« Fiche du tournoi »** sur la carte. La fiche réunit l'état, le club, le lieu, une **liste de préparation cochée d'après les données réelles** (club, lieu, équipes retenues, feuilles reçues et vérifiées, programme), « Préparer le programme » ou « Ouvrir pour saisir les scores », les feuilles de match du tournoi (ouvrir, vérifier) et « Lieu et table de marque ». « Retour aux tournois » referme la fiche. *Attendu* : les lignes passent de ☐ à ✓ quand l'étape est faite ; la fiche ne montre que ce tournoi ; changer de section puis revenir à Tournois ouvre la liste (pas la fiche) ; dans « Lieu et table de marque », pas de sélecteur de tournoi (celui de la fiche est utilisé) ; Administration › Tournois propose un filtre Saison (saison en cours par défaut).

**P16b. Tournoi validé : figé.** Une fois les résultats validés par l'administrateur, l'organisateur et la table de marque ne peuvent plus ni saisir ni signer ni rouvrir le tournoi (message « Résultats validés : le tournoi est figé… » ; côté base, refus aussi en direct). L'administrateur peut toujours rouvrir. Accueil › « Résultats à valider » ouvre directement le tournoi concerné. Mode terrain : le forfait demande une confirmation ; quand un terrain attend les résultats d'autres matchs, il l'annonce avec l'heure du prochain match au lieu de « plus aucun match ».

**P17. Assistant de saison : copie et grille d'attribution.** (a) Administration › Saisons : sous chaque saison, « Préparer la saison suivante à partir de celle-ci » ouvre le formulaire rempli : intitulé et bornes un an plus tard, chaque week-end décalé de 52 semaines (même samedi), nombre d'opens et de férias repris. Les erreurs habituelles (week-end hors saison, doublon) s'affichent ; « Créer la saison » enregistre. Le formulaire propose un **calendrier mensuel** : choisir Open, Féria ou Finale puis cliquer les samedis ; D1…Dn et F1…Fn se numérotent seuls dans l'ordre du calendrier, un second clic retire la date, la finale est unique ; « Saisie date par date » reste disponible. À la création, **un tournoi « à attribuer » est créé pour chaque date et catégorie** (six par open ou finale, un par féria) : la grille les montre tous. (b) Administration › Attribution : en tête, la **grille d'attribution** (dates en lignes, six catégories en colonnes, féria dans sa colonne) ; chaque case montre le club retenu, « n candidat(s) » ou « — » ; le compteur « x/y attribués » suit l'avancement. Cliquer une case ouvre un panneau : candidatures en attente (« Attribuer »), ou **attribution directe à n'importe quel club** (jour, demi-journée), y compris pour une date sans candidat ; « Changer de club » sur une case déjà attribuée. *Attendu* : le tournoi est créé ou mis à jour, les représentants du club en deviennent organisateurs, les autres candidatures de la case sont refusées, la case passe en vert et le compteur augmente. Dans la colonne des dates, « Ouvrir les inscriptions » ouvre d'un coup, pour tous les tournois attribués de cette date, les inscriptions (ouverture maintenant, clôture 7 jours avant à 23 h 59) et les publie, après confirmation ; les tournois sans club sont ignorés. Les listes « Candidatures par date » restent en dessous.

**P12. Hors ligne.** Couper le réseau après connexion : l'accueil, la saisie d'un tournoi local déjà ouvert et le Programme restent utilisables ; les rôles du dernier chargement sont gardés sur l'appareil.

## 6. Données utiles

- Saison 2026/2027 : 61 tournois (opens 8 équipes, férias 12 équipes), ~54 équipes classées, clubs avec codes provisoires `PROV-…`.
- Équipes types : « Funky Five Bears », « Funky Five 2 », « Funky Five 3 » (club Antony Metro 92).
- Formats : opens à 8 équipes sur un ou deux terrains, féria à 12 équipes.

## 7. Pièges et comportements voulus

- **Les droits réels sont dans la base**, pas dans l'interface : un bouton absent n'est pas une preuve, tenter l'action avec un mauvais compte doit échouer côté serveur.
- La page Tournois publique ne montre que les tournois **publiés**. Un tournoi publié sans programme affiche « programme à venir ».
- Les licences, noms et feuilles de match sont des données personnelles : visibles seulement du responsable de l'équipe, de l'organisateur, de la table de marque et de l'administrateur, jamais du public.
- Une erreur d'accès (ligne de sécurité) affichée à l'écran n'est un défaut que si le compte aurait dû y avoir droit.

## 8. Comment rendre compte (format conseillé)

Pour chaque anomalie, un bloc :

```
Parcours : P7 (feuille de match)
Compte / rôle : responsable d'équipe (resp-test@exemple.fr)
Étapes : 1) … 2) … 3) …
Attendu : …
Observé : …
Où : écran / onglet / bouton (libellé exact)
Capture : (jointe)
Console / réseau : message d'erreur ou requête en échec (code, URL)
Gravité : bloquant · gênant · détail
```

Un parcours réussi se résume en une ligne (« P3 OK »). Les captures du libellé exact des boutons aident à retrouver le composant.
