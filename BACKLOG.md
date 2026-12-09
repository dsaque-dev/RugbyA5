# Backlog

Réalisé : moteur de règles, formats de la ligue en données, validateur de programme, composition des poules, générateur de la féria à 16, suivi de tournoi (journal d'événements), application Angular hors ligne (création, matchs, scores, classements de poule).

## Ajustements de l'écran (version 1, après les premiers essais)

- [ ] **Classements** : afficher le classement final (places 1 à N) à partir des matchs de classement et des finales, en plus du classement de chaque poule. Pas de récapitulatif des matchs de poule.
- [ ] **Classements de poule** : option d'ajouter les colonnes du classement Excel de la ligue (victoires, nuls, défaites, bonus offensif et défensif). À confirmer avec le coach.
- [ ] **Matchs de classement** : indiquer pour quelle place se joue chaque match (« places 3-4 », « finale »), au moins sur les derniers matchs. Se déduit des rangs et des matchs qui suivent dans le programme.
- [ ] **Couleurs** : s'inspirer du style du site de la ligue Île-de-France (https://ligueidf.ffr.fr/), sans reprendre ses logos ni ses visuels.
- [ ] **Création de tournoi** : colonne « code club » pour la saisie manuelle de l'admin, enregistrée avec l'équipe (même structure que l'inscription de la version 2).

## Version 2 : comptes, inscriptions et publication

- [ ] **Inscription d'une équipe par son responsable** : nom de l'équipe, club, **code club**, catégorie ; heure d'inscription enregistrée côté serveur et non modifiable (critère en cas de trop d'équipes, liste d'attente). Clôture le lundi avant 9 h pour un open, le mardi pour une féria (horaires réglables par l'admin).
- [ ] **Sélection des équipes par l'admin** : liste des équipes inscrites ou déjà connues avec cases à cocher ; cocher une équipe remplit les colonnes du tournoi (nom, club, code club, catégorie, rang régional). Correction et ajout manuels toujours possibles.
- [ ] **Base d'équipes et de clubs** alimentée par les inscriptions et par l'historique des tournois.
- [x] **Formulaire de création de saison** (admin) : libellé (2026/2027), début et fin, date limite des candidatures des clubs, nombre de dates d'open (10 en 2026/2027) et de féria (6), réglables ; pour chaque date, le week-end (samedi) ; la finale régionale.
- [x] Candidatures des clubs par date (onglet Candidatures du représentant) et attribution par l'administrateur (onglet Attribution : jour et demi-journée, le proposant devient organisateur, rattachement des représentants aux clubs par e-mail).
- [ ] **Finale régionale** : un week-end, toutes les catégories au même lieu (un tournoi par catégorie) ; qualification et format à définir avec la ligue.
- [ ] **Classement régional** par catégorie, recalculé après chaque tournoi open ; il fournit le rang des équipes pour la composition des poules. Grille de points de la ligue à obtenir.
- [ ] Rôles : admin, club organisateur, table de marque, responsable d'équipe, public.
- [x] Page publique : liste des tournois publiés (onglet Tournois), programme, scores et classements en lecture seule, actualisés toutes les 30 secondes.
- [x] Synchronisation du journal avec le serveur (envoi et réception, sans doublon) pour les tournois liés au calendrier ; reste hors ligne tant qu'on n'est pas connecté.
- [ ] Deuxième site pour le mixte +35 en cas de trop d'équipes.

## Avant la mise en service

- [ ] **Mise en ligne sur Cloudflare** : suivre `docs/deploiement.md` (connecter le dépôt dans le tableau de bord Cloudflare, puis régler Site URL et Redirect URLs dans Supabase). Domaine facultatif, à brancher plus tard.
- [ ] **SMTP personnalisé dans Supabase** (Authentication › Emails › Set up SMTP). Sans lui, seuls les membres de l'équipe Supabase reçoivent les e-mails de connexion, le débit est très limité et les modèles ne sont pas modifiables. Étapes : service d'envoi (Resend ou Brevo, avec un domaine à valider), saisir hôte, port, utilisateur et mot de passe dans Supabase (jamais dans le dépôt ni dans un chat), puis modifier les modèles « Magic link or OTP » et « Confirm signup » avec le lien et `{{ .Token }}` (code à 6 chiffres, déjà géré par l'appli). Voir `supabase/README.md`.
- [ ] Bouton « Relier à la ligue » pour un tournoi local qui correspond à un tournoi du calendrier (garde scores et signatures) : proposé, à confirmer.

## Plus tard

- [x] Signatures dessinées au doigt : responsable sur la feuille d'équipe, capitaine de chaque équipe et arbitre sur chaque match.
- [x] Feuilles de match dématérialisées par équipe (remplies le jour du tournoi, vérifiées par le club organisateur). Le numéro de licence (13 chiffres) donne le sexe pour les licenciés.
- [ ] Un téléphone par terrain (T1 et T2) avec synchronisation.
- [ ] Exports pour la ligue (format à définir avec elle).
- [ ] Classement régional (bouclier) : points par open 6-5-4-3-2, 1 pour les autres équipes ayant participé, 0 si open non joué ; départage confirmé par les classements officiels : points, puis différence d'essais (puis essais marqués, hypothèse). Fonction `regionalStandings` faite et validée sur les classements après D3 ; classement après D3 chargeable par script. Calcul automatique après un open fait (bouton dans le classement du tournoi, administrateur). Reste : résultats de D4, +50 (seule la participation compte).
- [ ] Changement de catégorie en féria par le club organisateur (équipe sans les deux joueuses requises).

## Questions pour la ligue

Règles
- Catégories : l'open compte-t-il bien six catégories (open masculin, open féminin, masculin +35, mixte, mixte +35, mixte +50) ? La féria n'a pas de +50 pour l'instant.
- Grille féria : l'équipe de la catégorie au niveau le plus élevé reçoit-elle bien l'écart en essais ? Masculin +35 et mixte +35 sont-ils les niveaux 1 et 3 ?
- Existe-t-il un classement par catégorie en féria, en plus du classement général ?
- Égalité parfaite dans une poule (points, différence d'essais, essais marqués) : quelle règle ?
- Forfait : les essais déjà marqués dans la journée comptent-ils ?
- Combien de joueuses faut-il pour jouer en mixte, et jusqu'à quand peut-on changer de catégorie ?
- Règles du nombre d'arbitrages par équipe (le modèle 3 équipes indique x1 alors que le décompte donne 2).

Formats
- Féria à 10 équipes (2 poules de 5 puis matchs de classement ?) et autres nombres d'équipes acceptés en féria (11, 13 à 15). Le 9 est exclu.
- Féria à 16 : répartition des équipes dans les poules, ordre des niveaux, arbitres (programme actuel proposé par l'application).
- Open à 3 équipes (ordre des 6 matchs), 7 équipes sur 2 terrains (matchs de classement), arbitres des matchs de classement à 8, 9 et 10 équipes, matchs de classement à 10 équipes.

Inscriptions et données
- Jour et heure de clôture des inscriptions en féria ; autres critères que l'heure d'inscription.
- Mixte +35 sur deux sites : répartition des équipes, classements fusionnés ou non.
- **Code club** : source officielle et liste des clubs avec leurs codes.
- Feuille de match : limite d'âge des mineurs, durée de conservation des données, validité d'une signature faite à l'écran.

Finale régionale
- Qui est qualifié (nombre d'équipes par catégorie, selon le classement régional ?), format de chaque catégorie, durée de chaque tournoi sur le week-end.

Retour à la ligue
- Grille de points du classement régional (par catégorie, après chaque tournoi open).
- Format des résultats et des feuilles de match attendus par la ligue.
- Calcul du bouclier régional.
- Résultats réels de tournois passés pour vérifier que l'application retrouve exactement les classements.
- Résultats de la date D4 (21-22 novembre) : classement général après D4 pour tous les opens, pour le rang régional de D5.
- Premier critère de départage au-delà de la différence d'essais (essais marqués ?) : aucun cas dans les documents.
