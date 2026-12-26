<p align="center"><img src="docs/img/couverture.webp" alt="Un homme, un sweat, sept couleurs : vert, moutarde, nuit, brique, gris, sauge et noir"></p>

<h1 align="center">Studio Zero</h1>

<p align="center"><b>Filmer un article une seule fois, en vert. Le montrer dans toutes les couleurs, sous tous les angles, dans le navigateur.</b><br>
Aucune 3D. Le tissu affiché est celui qui a été filmé.</p>

<p align="center"><a href="https://3dstudio.byarkx.com"><b>Essayer en ligne</b></a> · <a href="README.md">English version</a></p>

<p align="center"><img src="docs/img/demo.webp" width="820" alt="Un sac, un sweat porté et une basket tournent pendant que leurs couleurs changent"></p>

<p align="center"><a href="https://3dstudio.byarkx.com/media/studio-zero.mp4"><img src="docs/img/affiche.webp" width="820" alt="Voir le film : 45 secondes, sans son"></a><br><a href="https://3dstudio.byarkx.com/media/studio-zero.mp4">Voir le film</a> (45 s, sans son)</p>

Ce dépôt contient toute la machine :

- **un outil de traitement** (Python) qui transforme une vidéo ordinaire en images recolorables ;
- **une boutique complète** (JavaScript et WebGL, sans framework) qui s'en sert : vues à 360°, zoom, films portés, panier.

L'image du haut vient d'une seule vidéo d'un seul sweat. Rien n'a été filmé sept fois.

## Comment ça marche ?

La plupart des sélecteurs de couleur posent une teinte sur une photo. Ça se voit : l'ancienne couleur reste dans les coutures, les bords brillent, la peau et le métal changent avec le tissu.

Ici, l'ancienne couleur est **d'abord retirée**, et la nouvelle ajoutée ensuite.

### 1. Filmer en vert vif, devant un mur gris

La peau, le caoutchouc blanc, le jean noir et le métal n'ont jamais plus de vert que de rouge. Si l'article est la seule chose verte de l'image, chaque pixel dit de lui-même combien de tissu il contient. Rien à deviner, aucun masque à dessiner.

### 2. Couper chaque pixel en deux

```
pixel = part de tissu × couleur du tissu + reste
```

La *part* est forte sur un pli éclairé, faible dans un creux, nulle sur la peau. Le *reste* est ce qui demeure une fois le vert parti : peau, lacets, fermeture, reflets.

<img src="docs/img/methode.webp" alt="Cinq étapes : la photo verte, la photo sans son tissu, le contour, la part de tissu, et le sweat en bleu nuit">

De gauche à droite : la photo, le **reste** (le sweat est noir, plus vert), le **contour**, la **part de tissu** avec tous ses plis, et le résultat en bleu nuit.

### 3. Rendre une couleur, dans le navigateur

```glsl
couleur = reste + couleur_choisie * part;
```

C'est presque tout le shader ([`image.js`](boutique/src/image.js)). Le vert n'est nulle part dans les fichiers : il ne peut donc pas en rester. Une ligne de plus éclaircit les ombres des tissus clairs, car un vêtement blanc a des ombres plus douces qu'un noir.

### Ce que ça change

<img src="docs/img/comparaison.webp" alt="Col en gris clair, vu de près. À gauche, un masque et une teinte : du vert reste dans la capuche. À droite, cette méthode : bord net">

La même photo, demandée en gris clair. À gauche, un masque et une teinte : du vert reste dans la capuche et le long du bord. À droite, cette méthode.

<img src="docs/img/nuancier.webp" alt="Sept baskets et sept sacs en sept couleurs ; semelles, lacets, fermetures et anneaux gardent la leur">

Semelles, lacets, fermetures et anneaux gardent leur couleur : ils n'ont jamais été du tissu.

## La même idée, en direct

<img src="docs/img/sols.webp" alt="La même pièce et le même homme qui la traverse, sur un damier, un parquet, du zellige et de la terre cuite">

La pièce a été faite avec un sol vert uni. [`piece.py`](machine/piece.py) démonte sa lumière une fois pour toutes : lumière douce, soleil, reflet de la fenêtre, l'homme, et l'ombre qu'il porte. La carte graphique remonte ensuite le tout sur n'importe quel carreau :

```
sol = carreau × (lumière douce + soleil × ce que l'homme laisse passer) + reflet
```

Un motif plat ressemble à du papier peint. Trois choses en font un carrelage : le **miroir** (la fenêtre, le fauteuil et les jambes s'y reflètent, surtout de biais), l'**épaisseur** (joints creux, bords arrondis qui accrochent la lumière) et la **pose** (chaque carreau penche un peu, donc le reflet se casse au joint). Sept sols, toutes les couleurs, tailles et angles : [essayer](https://3dstudio.byarkx.com/direct/).

Le chêne, le marbre, la terre cuite et l'enduit du ciment sont de **vraies photos**, découpées en lames et en dalles par [`matieres.py`](machine/matieres.py) : chaque carreau en tire une au hasard. Le zellige, lui, est calculé, faute de photo libre assez bonne.

**Ta caméra** marche aussi : toucher un objet de couleur vive, puis choisir une autre couleur. Là, rien n'est préparé, et l'image ne quitte jamais l'appareil. Le résultat est meilleur sur un seul objet vif, sous une lumière régulière.

Cette pièce est un exemple, pas un outil général : les plinthes, les pieds des meubles et la perspective ont été relevés à la main sur cette image.

## Rouge à lèvres, en direct

<img src="docs/img/levres.webp" alt="La même bouche, sans maquillage puis en rose, rouge, bordeaux et brun ; les plis, les reflets et les dents ne changent pas">

Même règle : la couleur des lèvres est remplacée, leur lumière reste. Un modèle repère le contour de la bouche à chaque image, sur l'appareil ; rien n'est envoyé. Huit teintes, du mat au brillant, sur l'exemple, sur sa caméra ou sur une photo : [essayer](https://3dstudio.byarkx.com/levres/).

Sur la caméra imitée des essais (l'exemple qui bouge), le rouge s'écarte au plus de 2 % de la largeur de la bouche, à 26 images par seconde sur un portable sans carte graphique dédiée. Une main ou un verre devant la bouche serait maquillé aussi, et en plein profil le visage n'est plus trouvé : le rouge disparaît.

## Dans ta propre page

L'article qui tourne existe aussi en un fichier de 10 Ko, sans dépendance, à coller dans n'importe quelle page : [essayer](https://3dstudio.byarkx.com/module/).

```html
<script type="module" src="tour.js"></script>
<tour-couleur article="tours/sac/" couleur="#b07a48" tourne><img src="sac.jpg" alt="Sac"></tour-couleur>
```

`article` est le dossier du tour, `couleur` la couleur (on change l'attribut, l'article change), `tourne` le fait tourner seul. L'image placée dedans reste visible si le tour ne peut pas se lancer. `npm run build` écrit le fichier dans `public/module/tour.js`. Le tour doit être sur le même site que la page, ou autorisé par CORS.

## Ce qui a été difficile

La formule tient en une ligne. Obtenir une image nette a demandé tout le reste du travail.

| Le défaut | Sa cause | Ce qui l'a réglé |
|---|---|---|
| Liseré clair autour du sweat gris | le contour emportait un peu de mur | calculer, pour chaque pixel du bord, la part de mur, et la retirer *avant* de séparer les couleurs |
| Taches pâles sur le jean noir | la teinte d'un pixel très sombre n'est pas fiable | plus un pixel est sombre, plus il doit être vert pour compter comme du tissu |
| Fantôme à la fermeture du tour | fondu entre deux formes différentes | déformer une image vers l'autre ([`raccord`](machine/studio.py)) |
| L'homme saute à la fin du tour | personne ne finit dans sa pose de départ | la page le fait tourner dans un sens, puis dans l'autre |
| 2 à 8 images par seconde | grandes images décodées sur le fil principal | décoder à part ; vues légères en mouvement, pleine taille à l'arrêt |
| À-coups dans Firefox | décodage plus lent que le tour | le tour attend la vue suivante ; dessin direct à l'écran |

### Mesures

- **Vert restant :** 9 pixels en tout sur 980 images, aucun dans les trois tours à 360°. Un pixel compte si son vert dépasse le rouge et le bleu de 13 sur 255.
- **Bords comparés à la vidéo source,** écart moyen sur 255 : de 4,4 à 10,9 selon le film.
- **Vitesse :** 17 à 24 vues par seconde dans Chrome, sur un portable sans carte graphique dédiée, y compris avec une connexion limitée à 10 Mbit/s. Firefox, sans fenêtre : 11 à 20 selon la charge.

## Essayer

Il faut [Node](https://nodejs.org) 24.2 ou plus récent. Toutes les images sont dans le dépôt.

```bash
git clone https://github.com/MNametissa/studio-zero
cd studio-zero
npm install
npm run build
npm run serve        # http://127.0.0.1:8600
```

`npm run single` fabrique `boutique.html` : toute la boutique dans un fichier de 72 Mo, qui s'ouvre sans serveur ni connexion.

`npm test` parcourt la boutique comme un client et échoue si quelque chose casse. Ajouter `-- --firefox` pour Firefox.

## Utiliser son propre article

Il faut Python 3.12 et [ffmpeg](https://ffmpeg.org). Aucune carte graphique n'est nécessaire.

```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -r machine/requirements.txt
```

Commencer par la vidéo fournie. Les points disent quoi suivre, en fractions de la première image :

```bash
python machine/studio.py film essai exemples/marche.mp4 \
  "0.42,0.6;0.85,0.42;0.42,0.25;0.72,0.15;0.3,0.725;0.13,0.675;0.847,0.54;0.66,0.64" --boucle
python machine/loupe.py boutique/media/essai.mp4 controle.png 0,10,20
```

La première commande écrit `boutique/media/essai.mp4`. La seconde fait une planche en cinq couleurs, à regarder de près avant d'aller plus loin. Le modèle de suivi (EdgeTAM, 56 Mo) est téléchargé au premier lancement. Compter environ une demi-heure pour ce film de cinq secondes sur le processeur d'un portable ; le suivi est conservé, les essais suivants vont plus vite.

Pour une vue à 360° :

```bash
python machine/studio.py tour sac mon_sac.mp4 0.5,0.7 --angle
```

### Conseils de tournage

- **Article :** un seul vert, vif et uni. Rien d'autre de vert dans l'image.
- **Fond :** gris clair uni, éclairé partout pareil. Pas blanc : une semelle blanche doit s'en détacher.
- **Tour :** un tour complet, continu, à vitesse constante. C'est l'objet qui tourne, pas la caméra.
- **Cadre :** de la place de chaque côté. Un coude qui sort de l'image est perdu.
- **Définition :** filmer plus grand que ce qui sera montré. Un zoom n'invente pas de détail.

### Options

| Option | Effet |
|---|---|
| `--hd=photo.jpg` | utilise une grande photo de la première pose pour le zoom de face |
| `--angle` | vitesse constante dans la page, même si le tour filmé était irrégulier |
| `--retour` | va puis revient (personnes) |
| `--boucle` | coupe un geste répété là où il se ressemble le plus (marche) |
| `--sans-ombre` | ne garde pas l'ombre au sol |
| `--lisse` | lisse les petites marques d'une semelle blanche, à partir de la deuxième prise |

## La suite possible

Des idées, pas encore construites. La règle reste la même : séparer la lumière de la couleur, puis ne changer que la couleur.

- **Ongles, cheveux :** sur sa propre caméra, comme le rouge à lèvres, avec un suivi de la main ou de la tête.
- **Murs, façades, rideaux, canapés :** une pièce filmée, tous les tissus et toutes les peintures du catalogue.
- **Voitures et vélos :** un tour filmé par modèle ; les reflets restent dans le *reste*.
- **Motion design :** un vrai geste filmé, dont la couleur, le motif et le sol suivent le montage.

## Limites

- **Les personnes, les vêtements, la pièce et les films de cette démonstration sont générés par des modèles d'IA.** Ils remplacent un vrai tournage ; aucune personne réelle n'y figure. L'outil, lui, ne génère rien : il traite une vidéo, quelle que soit son origine. Il n'a pas encore été essayé sur des images de vraie caméra.
- L'article doit être filmé en vert. Une photo existante d'un pull rouge ne convient pas.
- Il change la couleur, pas la matière : du coton reste du coton.
- Le film de marche, fait en 720p, est plus doux que le reste.
- Sur le sol, la prise s'arrête au milieu de la pièce : la sortie est faite de deux pas filmés, répétés et agrandis (`piece.py --sortir`). Les réglages de ce raccord valent pour cette prise seulement.
- Testé sur WebKitGTK, un moteur de la même famille que Safari, mais ni sur Safari lui-même ni sur un vrai téléphone.
- « En Route » est une boutique inventée. Les prix sont provisoires et les commandes ne partent nulle part.

## Licences

- Code : [MIT](LICENSE).
- Images et vidéos de démonstration (`boutique/media`, `direct/media`, `levres/media`, `exemples`, `docs`), sauf les matières ci-dessous : faites avec des modèles d'IA, fournies pour essayer le projet. À remplacer par ses propres articles.
- Matières des sols : [Poly Haven](https://polyhaven.com) (oak_veneer_01, terracotta_floor_tiles, clay_plaster), CC0 ; marbre de Titus Tscharntke, « Marble blocks » et « Marble blocks pattern » sur Wikimedia Commons, domaine public.
- Repérage du visage : [MediaPipe](https://github.com/google-ai-edge/mediapipe), Apache 2.0 ([texte](licences/mediapipe-APACHE-2.0.txt)).
- Polices : Philosopher et Jost, SIL Open Font License ([textes](licences)).
- Suivi : [EdgeTAM](https://github.com/facebookresearch/EdgeTAM), Apache 2.0, téléchargé à part.
