# Base de données (Supabase)

Projet Supabase : `https://pbgvxjcpivgtpvlhqhen.supabase.co`

La clé publique (« publishable ») sert côté application ; elle est faite pour être visible. La clé secrète (« secret » ou « service_role ») ne doit **jamais** être dans le dépôt.

## Structure

| Table | Contenu |
| --- | --- |
| `profiles` | un profil par utilisateur (créé automatiquement à l'inscription) |
| `clubs` | liste officielle des clubs avec leur code, chargée par l'administrateur |
| `seasons` | saisons (2026/2027…) avec la date limite des candidatures des clubs (fin septembre) |
| `season_dates` | calendrier : une date = un week-end réservé à la construction de la saison (D1 à D10 pour les opens, F1 à F6 pour les férias, finale régionale) ; leur nombre est libre |
| `club_members` | représentants d'un club (désignés par l'administrateur) |
| `hosting_offers` | candidatures d'un club pour accueillir une date (catégorie, demi-journée souhaitée) ; l'administrateur accepte ou refuse |
| `tournaments` | tournoi créé à l'attribution d'une date à un club : jour et demi-journée dans le week-end (modifiables), catégorie (open, finale) ou toutes (féria), format, horaires, inscriptions, publication |
| `regional_rankings` | classement régional par saison et par catégorie, recalculé après chaque tournoi open |
| `user_roles` | rôles : `admin` (global), `organizer` et `scorer` (par tournoi) |
| `teams` | équipes : un nom, une catégorie et le club porteur (qui fournit le code club) ; un club a une équipe par catégorie, avec des noms différents ; créées par leur responsable (`manager_id`), elles durent d'une saison à l'autre |
| `registrations` | inscription d'une équipe à un tournoi ; l'heure est fixée par le serveur et ne change jamais ; catégorie jouée (celle de l'équipe, modifiable par l'organisateur en féria) |
| `tournament_events` | journal des événements (scores, forfaits…), en ajout seul |

## Calendrier d'une saison

1. À la construction de la saison, l'administrateur crée les dates (`season_dates`) avec leur week-end : D1 à D10, F1 à F6 et la finale régionale en 2026/2027.
2. Les clubs candidatent avant la date limite (fin septembre).
3. L'administrateur attribue chaque date : il crée le tournoi (club organisateur, jour et demi-journée dans le week-end). Il peut ensuite changer le jour et la demi-journée.
4. Finale régionale : un tournoi par catégorie sur le même week-end et au même lieu.

## Règles d'accès (RLS)

- Visiteur : tournois publiés et leur journal, clubs. Rien d'autre.
- Responsable d'équipe : ses équipes ; inscrit son équipe uniquement entre l'ouverture et la clôture des inscriptions ; ne change ni le statut de l'inscription, ni son club.
- Représentant de club : propose d'accueillir une date pour son club jusqu'à la date limite de la saison.
- Table de marque (`scorer`) : ajoute des événements au journal de son tournoi.
- Organisateur (`organizer`) : en plus, voit les inscriptions, change leur statut, modifie le tournoi.
- Administrateur : tout, y compris les saisons, les clubs, les rôles, l'attribution des tournois aux clubs candidats (il désigne l'organisateur de chaque tournoi) et le classement régional.
- Saisons et classement régional : publics.
- Le journal n'accepte ni modification ni suppression, même pour l'administrateur.

Aucune table n'est ouverte automatiquement : chaque accès est accordé dans la migration (`grant`).

## Appliquer les migrations

Les migrations sont dans `supabase/migrations/`, par ordre de nom.

- **Première fois, sans outil** : dans le tableau de bord Supabase, ouvrir « SQL Editor », coller le contenu de `20261208090000_init.sql`, exécuter.
- **Avec l'intégration GitHub de Supabase** (réglages du projet, Integrations) : les migrations sont appliquées à chaque fusion dans `main`. À désactiver quand la base contiendra de vraies données, pour appliquer à la main après relecture.

## Tests

`npm test -w @rugby-a5/database` applique les migrations sur une base PostgreSQL en mémoire (PGlite), avec un minimum de Supabase Auth simulé, et vérifie les règles d'accès : ce que voit chaque rôle, ce qu'il peut écrire, l'heure d'inscription figée, la clôture des inscriptions, les candidatures avant la date limite, le journal en ajout seul.

## Premier administrateur

Après avoir créé un compte dans l'application (ou dans Authentication > Users), donner le rôle d'administrateur depuis le SQL Editor :

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'ton.adresse@exemple.fr';
```

Les administrateurs suivants se gèrent dans l'application : Administration › Comptes (nommer ou retirer un admin, renommer, rattacher à un club, supprimer). La base garantit qu'il reste toujours au moins un administrateur.

## Connexion dans l'application

L'application se connecte avec un lien magique envoyé par e-mail. Dans Supabase, **Authentication → URL Configuration** :

- **Site URL** : l'adresse de l'application (en essai local : `http://localhost:4200`).
- **Redirect URLs** : y ajouter la même adresse (avec `/**` à la fin).

**Prérequis : SMTP personnalisé.** Supabase ne permet de modifier les modèles d'e-mail qu'avec un SMTP personnalisé (Authentication › Emails › Set up SMTP) ; avec l'envoi par défaut, seuls les membres de l'équipe Supabase reçoivent les e-mails.

**Code à 6 chiffres.** Pour se connecter depuis un autre appareil que celui qui lit l'e-mail, l'appli accepte aussi un code. Dans **Authentication → Emails → Magic link**, ajouter dans le modèle une ligne : `Ou saisis ce code dans l'appli : {{ .Token }}`. Le lien continue de fonctionner. Le code expire comme le lien (1 heure par défaut).

L'envoi d'e-mails par défaut de Supabase est limité à quelques messages par heure. Pour la mise en service, brancher un service d'envoi (SMTP) dans **Authentication → Emails**.

## Données de la saison 2026/2027

`supabase/seed/saison_2026_2027.sql` crée la saison, ses 17 dates (10 opens, 6 férias, la finale), les clubs organisateurs et les 61 tournois attribués d'après le tableau de la ligue (mise à jour du 17/11/2026). À lancer une fois dans le SQL Editor, après la migration ; il peut être relancé sans créer de doublon. Les codes club commencent par `PROV-` : à remplacer par les vrais codes dans la table `clubs`.

## Migrations suivantes

Chaque nouvelle migration (dossier `supabase/migrations/`) se colle dans le SQL Editor, une seule fois, dans l'ordre des dates.

- `20261208120000_registration_cancel.sql` : un responsable d'équipe peut annuler l'inscription de son équipe tant que les inscriptions sont ouvertes.
- `20261208150000_regional_rankings_detail.sql` : détail du classement régional (différence d'essais, essais, participations, dernière date prise en compte).
- `20261208170000_regional_results.sql` : totaux de départ de la ligue (`regional_base`, copiés depuis le classement après D3) et résultats de chaque open (`open_results`) ; le classement se recalcule à partir des deux.
- `20261208190000_regional_standings_view.sql` : vue `regional_standings`, le classement du championnat avec noms d'équipes et de clubs, lisible par tous sans compte.
- `20261208210000_profiles_email.sql` : e-mail dans le profil (rempli pour les comptes existants et les nouveaux), pour rattacher un représentant à un club.
- `20261208230000_hosting_offers_day.sql` : jour souhaité (samedi ou dimanche) dans les candidatures.
- `20261209090000_match_sheets.sql` : feuilles de match par équipe et par tournoi (joueurs, statut brouillon, envoyée ou vérifiée), avec leurs droits d'accès. Données personnelles : jamais publiques.
- `20261209120000_signatures.sql` : signature du responsable sur la feuille d'équipe (colonne `signature`) et table `match_signatures` (signature du capitaine de chaque équipe et de l'arbitre sur chaque match). Privées : jamais publiques. Relançable.

## Classement régional après D3

`supabase/seed/classement_regional_post_d3.sql` charge le classement général officiel après D3 (54 équipes, 5 catégories ; le +50 n'a pas de classement). À lancer après la migration `20261208150000`. Les équipes qui n'existent pas encore sont créées au nom du premier compte (l'administrateur), à reprendre par leurs responsables ; celles déjà créées par leurs responsables (même club, même catégorie, même nom) sont reprises. Les clubs sont rapprochés par leur nom, sans tenir compte des accents ni des majuscules.
