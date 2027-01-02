# Mes poules

Application web installable sur Android pour suivre ses poules pondeuses : granulés distribués, œufs ramassés, stock, coûts et moyennes. L’interface claire orange et marron reprend le principe de l’application de suivi d’heures, avec un agenda en première page puis quatre onglets.

L’application est créée à partir du tableur [Suivi de mes poules pondeuses](https://docs.google.com/spreadsheets/d/117zKjP10TcHlVRdx50Jx02J8gyyaAz6cBYeAqFL3qOI/edit?usp=drivesdk). Elle utilise HTML, CSS et JavaScript, sans dépendance externe, et fonctionne hors ligne après sa première ouverture.

## Fonctionnalités

- Navigation par quatre onglets : **Agenda**, **Synthèse**, **Historique** et **Réglages**.
- Agenda mensuel du lundi au dimanche avec marqueurs granulés et œufs, jour courant et jour sélectionné.
- Saisie ou modification d’une journée : date, granulés en kg, nombre d’œufs et commentaire.
- Calcul immédiat du coût de la distribution, du stock après la date et du nombre d’œufs par poule.
- Synthèse des totaux, de la consommation moyenne, de la ponte moyenne et de la marge optionnelle.
- Coût de l’aliment consommé par œuf conservé, avec en complément les achats cumulés depuis le début et les achats par année civile, chacun divisé par les œufs de son périmètre.
- Historique des achats datés : nombre de sacs, prix unitaire et poids, avec ajout et suppression.
- Alerte lorsque le stock passe sous le seuil configurable, fixé à 5 kg par défaut.
- Rappel de nourrissage configurable, fixé à 5 jours par défaut, avec bandeau dans l’agenda et notification système optionnelle.
- Historique modifiable, export CSV compatible avec un tableur et import CSV fusionné par date.
- Sauvegarde et restauration JSON complètes, paramètres compris.
- Installation sur l’écran d’accueil et fonctionnement hors ligne.
- Logo poule original en SVG et icônes Android PNG 192 × 192 et 512 × 512.

## Données initiales

Au premier lancement, l’application reprend les paramètres et les deux saisies présentes dans le tableur :

- 5 poules pondeuses ;
- stock initial de 45 kg ;
- sac de 20 kg à 19,99 €, soit 0,9995 €/kg ;
- 2 sacs achetés le 29 décembre 2026, date de début retenue pour l’historique initial ;
- 5 kg de granulés le 29 décembre 2026 ;
- 6 œufs ramassés le 31 décembre 2026.

Les données sont ensuite enregistrées dans le stockage local du navigateur. **La synchronisation automatique avec Google Sheets n’est pas incluse** : utiliser les imports et exports pour échanger les données. Effacer les données du site dans le navigateur supprime également la sauvegarde locale.

Lors de la migration d’une ancienne sauvegarde, les sacs déjà déclarés sont transformés en un achat daté de la première journée du suivi, ou de la date du jour si celle-ci est vide. Cet achat peut être supprimé puis recréé avec sa date réelle dans **Historique → Achats de granulés**.

## Règles de calcul

Les formules reprennent celles du tableur :

- **Prix au kg actuel** = prix actuel d’un sac / poids actuel d’un sac.
- **Coût d’une distribution** = granulés distribués × prix au kg actuel.
- **Stock restant** = stock initial − total des granulés distribués. Le stock initial reste manuel : les achats datés servent aux coûts et ne l’incrémentent pas automatiquement.
- **Coût par œuf — aliment consommé** = coût total des granulés distribués au tarif actuel / total des œufs, si au moins un œuf est saisi.
- **Coût d’achat cumulé par œuf** = somme des `nombre de sacs × prix unitaire` de tous les achats saisis / tous les œufs saisis, sans filtre de date.
- **Coût d’achat annuel par œuf** = somme des `nombre de sacs × prix unitaire` des achats datés dans l’année / œufs ramassés pendant cette même année.
- **Jours écoulés** = aujourd’hui − première date du suivi + 1, dès qu’une distribution est saisie.
- **Consommation moyenne** = granulés × 1000 / (nombre de poules × jours écoulés). Un jour sans distribution compte donc comme zéro.
- **Ponte moyenne** = œufs ramassés / (nombre de poules × nombre de jours avec une saisie d’œufs), comme dans le tableur.
- **Marge par œuf** = prix de vente saisi − coût par œuf de l’aliment consommé.

Les indicateurs couvrent uniquement les granulés, hors litière, électricité, aménagement du poulailler et autres frais. Les ratios d’achats, cumulé comme annuel, incluent le stock acheté mais pas encore distribué : ils mesurent une dépense par œuf, pas le coût comptable exact de l’aliment consommé.

## Utilisation

1. Ouvrir **Réglages** pour vérifier le nombre de poules, le stock et le tarif actuel des sacs.
2. Dans **Agenda**, toucher un jour puis saisir les granulés et les œufs. Le bouton **Supprimer** efface la saisie du jour affiché.
3. Dans **Historique → Achats de granulés**, ajouter chaque achat avec sa date, son nombre de sacs, son prix unitaire et son poids.
4. Consulter **Synthèse** pour voir le cumul depuis le début des saisies, puis choisir une année civile pour afficher son détail séparé.
5. Utiliser **Exporter une sauvegarde** dans **Réglages** pour conserver une copie JSON des journées, des achats et des paramètres.

L’import CSV accepte les exports de l’application et les CSV du tableur avec les colonnes `Date`, `Granulés distribués (kg)`, `Œufs ramassés` et `Commentaires`. Les dates ISO et les dates françaises `JJ/MM/AAAA` sont reconnues. Les dates importées remplacent les saisies existantes à la même date ; les autres journées sont conservées. Ce CSV concerne les journées uniquement : utiliser la sauvegarde JSON pour conserver ou restaurer aussi les achats.

## Rappel de nourrissage

- Le délai est configurable dans **Réglages** et vaut **5 jours** par défaut. Les anciennes sauvegardes récupèrent automatiquement cette valeur sans perdre leurs données.
- Le calcul utilise la dernière distribution **supérieure à 0 kg** à la date du jour. Une saisie à 0 kg et une date future ne réinitialisent pas le délai. Si aucune distribution positive n’existe, la première journée suivie sert de référence.
- Le bandeau apparaît dans **Agenda** lorsque le délai est atteint et reste visible jusqu’à une nouvelle distribution positive.
- Le bouton **Autoriser les notifications** dans **Réglages** demande la permission du navigateur. Une notification système est envoyée au maximum une fois par période de retard ; un toucher dessus ouvre l’application.
- La vérification a lieu à l’ouverture, au retour au premier plan et toutes les heures pendant l’utilisation. Cette PWA statique ne peut **pas garantir une notification lorsque l’application est complètement fermée**. Aucun e-mail n’est envoyé.

## Installation sur Android

1. Publier les fichiers sur un hébergement HTTPS. GitHub Pages peut être utilisé : **Settings → Pages → Deploy from a branch**, puis sélectionner `main` et `/ (root)` après fusion de la pull request.
2. Ouvrir l’adresse publiée dans Chrome.
3. Ouvrir le menu **⋮**, puis choisir **Ajouter à l’écran d’accueil** ou **Installer**.

La première ouverture doit se faire en ligne pour mettre en cache l’application. Les ouvertures suivantes peuvent se faire hors ligne.

## Développement et vérifications

Aucun paquet npm n’est nécessaire.

```bash
npm test
npm run check
```

Pour un essai local :

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Ouvrir ensuite `http://127.0.0.1:8080` dans un navigateur.

À chaque nouvelle version, incrémenter `CACHE_NAME` dans `sw.js`, les paramètres `?v=` des ressources dans `index.html` et `app.js`, ainsi que le numéro affiché dans le pied de page.

## Structure

- `index.html` : agenda, formulaire quotidien, synthèse, historique et réglages.
- `styles.css` : thème orange et marron, navigation mobile et mise en page tactile.
- `core.js` : validation, dates, calculs, état et imports/exports CSV.
- `app.js` : navigation, agenda, formulaires, historique, rappels, stockage local et sauvegardes.
- `manifest.webmanifest` et `sw.js` : installation, mode hors ligne et ouverture des notifications.
- `icons/` : logo poule SVG et icônes Android PNG.
- `scripts/generate_icons.py` : génération reproductible des icônes PNG sans dépendance.
- `tests/` : tests automatisés des calculs, des imports/exports et des ressources PWA.
