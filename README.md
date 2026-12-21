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
   **Assembler-installateur.bat** : l'installateur
   **Lecteur de carte Setup 1.0.0.exe** est recréé dans ce dossier.
   (Instructions aussi dans `installateur/LISEZ-MOI.txt`.)
3. Lancez ce fichier pour démarrer l'installation. Si Windows affiche
   « Windows a protégé votre PC » : l'application n'est pas signée numériquement,
   cliquez sur **Informations complémentaires** puis **Exécuter quand même**.
4. L'application est installée pour votre compte utilisateur, avec un raccourci
   dans le menu Démarrer et sur le bureau. **Aucune connexion Internet n'est
   nécessaire pour l'utiliser.**

## Utilisation

1. **Ouvrir une carte** : section « 1. Carte », bouton « Ouvrir une image... ».
2. **Calibrer la grille d'hexagones** : section « 2. Grille d'hexagones », bouton
   « Calibrer la grille ».
   - Cliquez au centre d'un hexagone de la carte.
   - Ajustez la taille avec le curseur et choisissez l'orientation
     (« Pointes en haut » ou « Plats en haut »).
   - Cliquez sur « Valider ». Le pion du groupe se place au centre de la carte.
3. **Explorer** : cliquez sur un hexagone pour déplacer le pion du groupe
   (icône dorée). Le brouillard de guerre se dissipe autour de lui :
   - les hexagones du **rayon entièrement visible** sont révélés définitivement ;
   - ceux du **rayon semi-visible** sont partiellement visibles (brouillard léger).

   Les deux rayons se règlent dans la section « 3. Brouillard de guerre ».
   Les zones déjà découvertes restent visibles.
4. **Marquer des hexagones entièrement explorés** : section « 4. Pion du groupe »,
   mode « Marquer comme exploré », puis cliquez sur les hexagones.
5. **Clic droit** sur un hexagone : changer manuellement son état
   (non exploré → semi-visible → exploré → non exploré).

## Commandes souris

- **Molette** : zoom / dézoom
- **Glisser** : déplacer la vue
- **Clic gauche** : agir sur l'hexagone survolé
- **Clic droit** : état manuel d'un hexagone

## Sauvegarde

La progression (grille, brouillard de guerre, position du pion, rayons) est
enregistrée automatiquement sur l'ordinateur, pour chaque image. Rouvez la même
image pour retrouver votre partie. Le bouton « Réinitialiser la progression »
efface la progression de la carte courante.

## Désinstallation

Panneau de configuration > Programmes > Programmes et fonctionnalités >
**Lecteur de carte** > **Désinstaller** (ou clic droit sur le raccourci de
désinstallation créé dans le menu Démarrer).

## Reconstruction (développeurs)

Prérequis : Node.js. La construction de l'installateur Windows utilise
-electron-builder et son `makensis` Linux (aucun Wine requis).

```bash
npm install
npm run icons    # génère icon.png puis icon.ico
npm run dist     # produit dist/Lecteur de carte Setup 1.0.0.exe
```

Le script d'installation est `scripts/installer.nsi`.
