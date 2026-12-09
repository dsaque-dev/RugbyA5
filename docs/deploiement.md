# Mettre l'appli en ligne (Cloudflare)

L'appli est un site statique (Angular) : Cloudflare l'héberge gratuitement, sans domaine à acheter. Elle sera d'abord accessible
à l'adresse `rugby-a5.<ton-compte>.workers.dev` ; un domaine pourra être ajouté plus tard sans rien refaire.

Le fichier `wrangler.jsonc` (à la racine) décrit ce qu'il faut publier. Aucun secret n'est dans le dépôt : la clé Supabase de
`supabase.config.ts` est publique par conception (la sécurité repose sur les règles RLS).

## Une seule fois, dans le tableau de bord Cloudflare

1. **Workers & Pages › Create › Import a repository** (« Workers Builds »), choisir `dsaque-dev/RugbyA5` ; Cloudflare demande d'autoriser son application GitHub sur ce dépôt.
2. Nom du Worker : `rugby-a5` (le même que dans `wrangler.jsonc`). Branche de production : `main`.
3. **Build command** :
   `npm ci && npm run build -w @rugby-a5/rules -w @rugby-a5/tournament && npm run build -w @rugby-a5/app`
4. **Deploy command** : `npx wrangler deploy` (valeur par défaut).
5. Lancer le premier déploiement. Chaque merge dans `main` redéploie ensuite tout seul.

## Réglages Supabase (Authentication › URL Configuration)

- **Site URL** : l'adresse de l'appli (par exemple `https://rugby-a5.xxx.workers.dev`).
- **Redirect URLs** : la même adresse, avec `/**` à la fin, plus `http://localhost:4200/**` pour le développement.

Sans cela, les liens de connexion envoyés par e-mail renvoient vers la mauvaise adresse.

## Plus tard : un domaine

Workers › rugby-a5 › Settings › Domains & Routes › Add › Custom domain. Le certificat HTTPS est automatique. Penser à mettre
la nouvelle adresse dans les réglages Supabase ci-dessus.

## Vérifier après le premier déploiement

Ouvrir l'adresse, aller sur Tournois puis recharger la page (F5) : elle doit s'afficher, pas une erreur 404. Se connecter par
lien magique ou code à 6 chiffres, puis installer l'appli sur l'écran d'accueil du téléphone.
