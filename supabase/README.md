# Base de données (Supabase)

Projet Supabase : `https://pbgvxjcpivgtpvlhqhen.supabase.co`

La clé publique (« publishable ») sert côté application ; elle est faite pour être visible. La clé secrète (« secret » ou « service_role ») ne doit **jamais** être dans le dépôt.

## Structure

| Table | Contenu |
| --- | --- |
| `profiles` | un profil par utilisateur (créé automatiquement à l'inscription) |
| `clubs` | liste officielle des clubs avec leur code, chargée par l'administrateur |
| `seasons` | saisons (2026/2027…) : date limite des candidatures des clubs (fin septembre), nombre de dates d'open (10) et de féria (6), réglables |
| `club_members` | représentants d'un club (désignés par l'administrateur) |
| `hosting_offers` | candidatures d'un club pour accueillir un tournoi ; l'administrateur accepte ou refuse |
| `tournaments` | tournoi d'une saison : numéro de date (D3 = date 3), open (une catégorie) ou féria, format, horaires, inscriptions, publication |
| `regional_rankings` | classement régional par saison et par catégorie, recalculé après chaque tournoi open |
| `user_roles` | rôles : `admin` (global), `organizer` et `scorer` (par tournoi) |
| `teams` | équipes, créées par leur responsable (`manager_id`) ; elles durent d'une saison à l'autre |
| `registrations` | inscription d'une équipe à un tournoi ; l'heure est fixée par le serveur et ne change jamais |
| `tournament_events` | journal des événements (scores, forfaits…), en ajout seul |

## Règles d'accès (RLS)

- Visiteur : tournois publiés et leur journal, clubs. Rien d'autre.
- Responsable d'équipe : ses équipes ; inscrit son équipe uniquement entre l'ouverture et la clôture des inscriptions ; ne change ni le statut de l'inscription, ni son club.
- Représentant de club : propose d'accueillir un tournoi pour son club jusqu'à la date limite de la saison.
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
