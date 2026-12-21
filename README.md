# Lecteur de carte

Application Windows de carte d'exploration pour jeux de rôle, avec brouillard de
guerre. Elle affiche vos cartes Inkarnate (JPEG/PNG) et révèle progressivement
les zones explorées par le groupe d'aventuriers.

**Fonctionne hors connexion**, une fois installée. Compatible Windows 10 et 11.

## Installation (Windows 10 / 11)

L'installateur est fourni dans le dossier **`installateur/`** du dépôt, sous
deux fichiers de moins de 100 Mo chacun (limite GitHub) :

1. Téléchargez le dépôt au format ZIP (bouton **Code** > **Download ZIP**) et
   extrayez-le.
2. Ouvrez le dossier **`installateur`** et double-cliquez sur
   **Assembler-installateur.bat** : l'installateur **Lecteur de carte Setup.exe**
   est recréé dans ce dossier. (Instructions aussi dans
   `installateur/LISEZ-MOI.txt`.)
3. Lancez ce fichier pour démarrer l'installation. Si Windows affiche
   « Windows a protégé votre PC » : l'application n'est pas signée numériquement,
   cliquez sur **Informations complémentaires** puis **Exécuter quand même**.
4. L'application est installée pour votre compte utilisateur, avec un raccourci
   dans le menu Démarrer et sur le bureau. **Aucune connexion Internet n'est
   nécessaire pour l'utiliser.**

## Utilisation

### Cartes

La section « 1. Cartes » gère votre bibliothèque : **Ajouter une carte...**,
ouverture et suppression de chaque carte. La progression (grille, brouillard,
coche, annotations, position du pion) est enregistrée **séparément pour chaque
carte** dans le stockage local de l'application.

### Grille d'hexagones

Section « 2. Grille d'hexagones », bouton **Calibrer / ajuster la grille**.
Deux méthodes au choix :

- **Manuel précis** (recommandé) :
  1. Cliquez au centre d'un hexagone de référence (une loupe grossit la zone pour
     viser précisément).
  2. Cliquez ensuite sur le centre d'un hexagone **lointain** : la taille est
     recalculée sur cette grande distance, ce qui élimine le décalage qui
     s'accumule vers les bords de la carte. Vous pouvez aussi valider
     directement après le premier clic.
- **Automatique (expérimental)** : cliquez sur une zone de la carte ; le logiciel
  analyse les traits de l'image pour estimer la grille. Ce mode est expérimental
  et peut nécessiter un ajustement manuel sur les cartes très détaillées.

Après validation, le panneau **Réglage fin** permet d'ajuster sans effacer la
progression :

- **Taille des hexagones** avec décimales (pas de 0,1 px) ;
- **Épaisseur des traits** de la grille overlay ;
- **Origine** : champs décimaux et boutons de décalage ±0,5 px ;
- **Orientation** (pointes en haut / plats en haut).

### Exploration

1. **Ouvrir une carte** et la calibrer.
2. **Explorer** : cliquez sur un hexagone pour déplacer le pion du groupe
   (icône dorée). Le brouillard se dissipe autour de lui :
   - les hexagones du **rayon entièrement visible** sont révélés définitivement ;
   - ceux du **rayon semi-visible** le sont partiellement.

   Les deux rayons se règlent dans la section « 3. Brouillard de guerre ».
   Les zones déjà découvertes restent visibles.
3. **Marquer des hexagones explorés** : mode « Marquer exploré (coche) », puis
   cliquez sur les hexagones. Une **coche verte** apparaît dans l'hexagone ;
   **le brouillard de guerre n'est pas modifié** et ne revient pas quand on
   retire la coche.
4. **Annotations texte** : mode « Annotation texte », clic sur la carte pour
   ajouter un texte (noms de villes, remarques...). Cliquez sur un texte
   existant pour le modifier ou le supprimer.
5. **Clic droit** sur un hexagone : changer manuellement le brouillard
   (non exploré → semi-visible → exploré → non exploré). Le mode
   « Brouillard (remettre / retirer) » permet aussi de couvrir ou de découvrir
   un hexagone d'un simple clic, pour corriger une erreur de déplacement du pion.

## Commandes souris

- **Molette** : zoom / dézoom
- **Glisser** : déplacer la vue
- **Clic gauche** : agir sur l'hexagone ou l'annotation
- **Clic droit** : brouillard manuel d'un hexagone

## Sauvegarde

La progression de **chaque carte** est enregistrée automatiquement sur
l'ordinateur (stockage local de l'application), avec son image. Rouvez une carte
dans la liste pour retrouver votre partie. Le bouton « Réinitialiser la
progression » efface brouillard, coches et pion de la carte courante, mais
conserve les annotations texte.

## Désinstallation

Panneau de configuration > Programmes > Programmes et fonctionnalités >
**Lecteur de carte** > **Désinstaller**.

## Reconstruction (développeurs)

Prérequis : Node.js. La construction de l'installateur Windows utilise
electron-builder et son `makensis` Linux (aucun Wine requis).

```bash
npm install
npm run icons    # génère icon.png puis icon.ico
npm run dist     # produit dist/Lecteur de carte Setup.exe
```

Le script d'installation est `scripts/installer.nsi`. La détection automatique
de grille est dans `grid-detect.js` (testable sous Node.js).
