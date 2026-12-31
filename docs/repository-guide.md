# Guide du depot

Ce depot alimente deux surfaces publiques :

- le README de profil GitHub de `Brainfkt` ;
- le site portfolio statique disponible sur `https://github.human---think.ing/`.

Il contient aussi les scripts qui mettent a jour automatiquement les cartes SVG affichees dans le README.

## Ce que vous pouvez trouver ici

| Chemin | Description |
| --- | --- |
| `README.md` | README de profil GitHub. Il affiche les cartes SVG dynamiques et des liens vers le CV et le site. |
| `dark_mode.svg` / `light_mode.svg` | Cartes de profil affichees selon le theme GitHub clair ou sombre. |
| `today.py` | Script Python qui recupere les statistiques GitHub et reecrit les SVG. |
| `update_stars.py` | Script Python qui recalcule le total d'étoiles avec l'API REST, après `today.py`. |
| `cache/` | Dépendances Python (`requirements.txt`) et cache du comptage des lignes de code. |
| `tests/` | Tests des scripts et de la structure des SVG. |
| `.github/workflows/build.yaml` | Workflow GitHub Actions qui regenere les SVG automatiquement. |
| `_site_src/` | Sources du site : gabarit HTML et traductions JSON. |
| `build_site.py` | Génère les pages HTML du site à partir de `_site_src/`. |
| `build_certificates.py` | Génère les vignettes en noir et blanc des certifications. |
| `index.html`, `en/`, `fr/`, `es/` | Pages générées. Ne pas les modifier à la main. |
| `styles.css` | Feuille de style du site portfolio. |
| `script.js` | Interactions front-end du site, données des expériences, des compétences et des outils. |
| `assets/` | Logos, images et visuels utilises par le site. |
| `cv-enzo-de-matos.pdf` | CV public. |
| `CNAME` | Domaine personnalise GitHub Pages. |
| `robots.txt` | Autorise les moteurs de recherche à indexer le site. |
| `LICENSE` | Conditions de reutilisation du code et des contenus. |

## README de profil

Le `README.md` est concu pour le profil GitHub. Il reste volontairement court afin que la premiere chose visible soit la carte SVG du profil.

Il utilise une balise `<picture>` :

- `dark_mode.svg` est affiche si GitHub est en theme sombre ;
- `light_mode.svg` est affiche si GitHub est en theme clair.

Les deux SVG sont des fichiers versionnes dans le depot. Ils sont charges via `raw.githubusercontent.com`, ce qui permet au README GitHub de les afficher directement.

Le README contient aussi des liens vers :

- le CV en version web ;
- le CV en telechargement direct ;
- le site portfolio.

## Mise a jour automatique des SVG

Le script `today.py` met a jour les donnees affichees dans `dark_mode.svg` et `light_mode.svg`.

Il calcule notamment :

- l'age ;
- le nombre de commits ;
- les etoiles (recalculées ensuite par `update_stars.py`) ;
- les repositories ;
- les contributions ;
- les followers ;
- les lignes de code ;
- la barre des langages principaux.

La barre des langages affiche les 6 premiers langages puis regroupe les langages restants dans `Other`.

`today.py` utilise l'API GitHub GraphQL et `update_stars.py` l'API REST. Les deux lisent ces variables d'environnement :

- `ACCESS_TOKEN` : jeton GitHub, obligatoire ;
- `USER_NAME` : compte à analyser, `Brainfkt` par défaut.

Si l'appel API des langages echoue, le script conserve l'ancienne barre presente dans les SVG au lieu de l'effacer.

Le portrait et les autres lignes (rôle, outils, contact) ne sont pas générés : ils se modifient à la main dans les deux SVG. Chaque ligne de texte fait 60 caractères, points compris, pour garder l'alignement à droite. Les nuances du portrait diffèrent entre le thème clair et le thème sombre.

## Automatisation GitHub Actions

Le workflow `.github/workflows/build.yaml` execute la generation automatiquement.

Il se lance :

- a chaque push sur `main` ;
- chaque nuit, avec plusieurs créneaux entre `22:07` et `06:17 UTC` ;
- manuellement avec `workflow_dispatch`.

Les créneaux couvrent minuit à Paris, en été comme en hiver, et compensent les retards de GitHub. Une fois la mise à jour du jour publiée, les créneaux suivants s'arrêtent sans rien faire.

Le workflow :

1. clone le depot ;
2. installe Python ;
3. installe les dependances depuis `cache/requirements.txt` ;
4. execute `python today.py`, puis `python update_stars.py` ;
5. commit les deux SVG et le cache s'ils ont changé ;
6. push les changements vers `main`, en recommençant si la branche a avancé entre-temps.

Le secret GitHub Actions `ACCESS_TOKEN` doit exister pour que le script puisse interroger l'API GitHub.

## Site portfolio

GitHub Pages sert les pages HTML générées à la racine et dans `en/`, `fr/` et `es/`. Ne pas modifier ces pages : modifier les sources, puis tout régénérer.

### Où modifier le contenu

| Contenu | Fichier |
| --- | --- |
| Présentation, projets, certifications, langues, menus | `_site_src/portfolio.html` |
| Traductions, titres et descriptions des pages | `_site_src/en.json`, `fr.json` et `es.json` |
| Expériences et formations de la frise | `terminalExperienceCatalog`, `terminalEducationCatalog` et `terminalTimelineLocations` dans `script.js` |
| Compétences | `terminalEnglishSkillCatalog`, `terminalFrenchSkillCatalog` et `terminalSpanishSkillCatalog` dans `script.js` |
| Outils | `terminalEnglishToolCatalog`, `terminalFrenchToolCatalog` et `terminalSpanishToolCatalog` dans `script.js` |

### À savoir avant de modifier

- **Traductions :** les textes anglais servent de clés. Si l'un d'eux change, mettre aussi à jour sa clé dans les trois fichiers JSON. `en.json` reformule certains textes.
- **Frise :** chaque élément est placé selon ses champs `start` et `end`. `end: null` signale ce qui est en cours.
- **Outils :** un outil doit figurer au même rang dans les trois catalogues, puis dans `terminalStackFlow`, `terminalStackCross` ou `terminalStackAround`, qui dessinent le schéma.
- **Langues :** `--level` fixe la hauteur de chaque barre, de 1 à 5. La conversation est dans le bloc `data-chat`. Elle est identique dans les trois versions du site, et `data-chat-visitor` désigne les répliques du visiteur. Elle est masquée sur les petits écrans.
- **Mobile :** sur petit écran, chaque page s'ouvre directement sur son contenu, sauf l'accueil et la page Langues, trop courte. Le portrait, la présentation et les liens restent au-dessus, en remontant.
- **Police :** elle ne contient ni `ù`, `û`, `œ`, ni les majuscules `È`, `Ê`, `Ô`, `Í`. Ces caractères s'affichent dans une autre police.
- **Cache :** si `styles.css` ou `script.js` change, augmenter le numéro `?v=` dans `_site_src/portfolio.html`.

### Ajouter un projet

1. Dessiner une illustration PNG de 20 × 16 pixels, à fond transparent, et la déposer dans `assets/projects/`.
2. Dans `_site_src/portfolio.html`, copier un lien `project-tile` et un bloc `project-card` dans la famille voulue. L'identifiant du projet doit être le même partout.
3. Ajouter les traductions dans les fichiers JSON.

Si le titre est long, entourer la partie facultative d'un `project-title-extra` : elle est masquée sur mobile, où un titre sur deux lignes casserait le cadre.

### Ajouter une certification

1. Déposer son image PNG dans `assets/certifications/public/previews/`.
2. Générer sa vignette avec `python -m pip install Pillow`, puis `python build_certificates.py`.
3. Copier un bloc `certificate-tile` dans `_site_src/portfolio.html` et y changer l'image, la vignette, le titre et l'organisme.

### Régénérer les pages

```bash
python -m pip install lxml
python build_site.py
```

Inclure les fichiers générés dans le même commit que les sources.

L’accueil présente le profil. Chaque rubrique et chaque fiche projet possède sa page dans les trois langues. Les chemins des rubriques sont définis dans `SECTIONS` dans le générateur.

### Lancer le site localement

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Puis ouvrir :

```text
http://127.0.0.1:8000/
```

Lancer la commande à la racine du dépôt, car les pages utilisent des chemins absolus. Les commandes de ce guide sont écrites pour Windows. Sur macOS ou Linux, remplacer `python` par `python3` si `python` est introuvable.

## Tests

```bash
python -m pip install -r cache/requirements.txt
python -m unittest discover -s tests
```

## Deploiement

Le site est deploye avec GitHub Pages.

Configuration attendue :

- source : `Deploy from a branch` ;
- branche : `main` ;
- dossier : `/` ;
- domaine personnalise : `github.human---think.ing` ;
- HTTPS force : active.

Le fichier `CNAME` doit rester a la racine du depot avec ce contenu :

```text
github.human---think.ing
```

Configuration DNS recommandee :

```text
Type: CNAME
Name: github
Target: brainfkt.github.io
```

Une fois deploye, le site est disponible ici :

```text
https://github.human---think.ing/
```

Le CV est disponible ici :

```text
https://github.human---think.ing/cv-enzo-de-matos.pdf
```

## Reutilisation et licence

Le code source est publie sous licence MIT. Cela permet de consulter, reutiliser, modifier et redistribuer le code, sous reserve de conserver la notice de licence.

Le contenu personnel n'est pas inclus dans cette autorisation. Cela concerne notamment :

- le CV ;
- les textes personnels ;
- les donnees de profil ;
- le design de presentation personnelle ;
- les SVG generes du profil ;
- les images, logos, marques et visuels non crees comme code source reutilisable.

Ces contenus restent proteges et ne peuvent pas etre repris comme base d'un autre portfolio sans autorisation explicite.

Voir le fichier `LICENSE` pour le detail.

## Contributions

Ce depot est principalement un portfolio personnel. Les issues ou pull requests peuvent etre utiles pour signaler :

- un lien casse ;
- une faute ;
- un probleme d'affichage ;
- un bug dans le script de generation.

Les modifications du contenu personnel, du CV, du branding ou des donnees de profil ne sont pas destinees a etre reutilisees pour d'autres projets.

