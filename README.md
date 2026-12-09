# Rugby à 5 IDF — application de tournoi

Application web (PWA) pour organiser les tournois open et férias de la ligue Île-de-France de rugby à 5 :
programme, saisie des scores hors ligne, classements et exports.

Le cadrage complet (règles, formats, architecture, feuille de route) est dans le document de cadrage.

## Structure

- `packages/rules` : moteur de règles en TypeScript pur, sans dépendance (barème, bonus, grille feria,
  classement, matchs de classement et mort subite). Il tourne dans le navigateur pour fonctionner hors ligne.

## Développement

```bash
npm install
npm test          # tests unitaires (Vitest)
npm run typecheck
npm run build
```

## Règles implémentées (étape 1)

- Victoire 4 points, nul 2, défaite 0, victoire par forfait 5, défaite par forfait 0 sans bonus.
- Bonus offensif : victoire avec 4 essais d'écart ou plus. Bonus défensif : défaite de 1 ou 2 essais.
- Départage : points, puis différence d'essais, puis essais marqués (pas de confrontation directe).
- Feria : points, bonus et différence calculés sur le score avec bonus de grille (un niveau par catégorie).
- Match de classement : mort subite en open (le point compte comme un essai), même place en feria.

## Application (packages/app)

Application Angular hors ligne (PWA) : création d'un tournoi, planning, saisie des scores, classements. Données gardées sur l'appareil (IndexedDB).

```
npm ci
npm run build -w @rugby-a5/rules -w @rugby-a5/tournament
cd packages/app && npx ng serve
```

Le mode hors ligne (service worker) n'est actif que dans le build de production (`ng build`).


## Licence et crédit

Le code de ce dépôt est publié sous licence [MIT](LICENSE) : tu peux l'utiliser, le modifier et le redistribuer,
à condition de conserver la mention « Copyright (c) 2026 David Saque » et le texte de la licence.

La licence ne couvre pas :

- le logo et la bannière de la ligue (`packages/app/public/logo-5.png`), qui appartiennent à leurs titulaires ;
- les noms des clubs et équipes, les classements officiels et les calendriers de la ligue
  (`supabase/seed/`, `fixtures/`), repris comme données de référence.

Pour réutiliser l'application, remplace ces éléments par les tiens ou obtiens l'accord de leurs titulaires.
