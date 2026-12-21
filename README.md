# Lecteur de carte

Application de carte d'exploration pour jeux de rôle, avec brouillard de guerre.
Elle permet d'afficher vos cartes Inkarnate (JPEG/PNG) et de révéler progressivement
les zones explorées par le groupe d'aventuriers.

## Installation (Windows 10 / 11)

1. Téléchargez ce dépôt au format ZIP : bouton **Code** > **Download ZIP** sur la page GitHub du dépôt.
2. Extrayez le fichier ZIP (clic droit > **Extraire tout...**).
3. Double-cliquez sur le fichier **`index.html`**.
   L'application s'ouvre dans votre navigateur (Edge, Chrome...).
   **Aucune installation et aucune connexion Internet ne sont nécessaires.**

## Utilisation

1. **Ouvrir une carte** : section « 1. Carte », bouton « Ouvrir une image... ».
2. **Calibrer la grille d'hexagones** : section « 2. Grille d'hexagones », bouton « Calibrer la grille ».
   - Cliquez au centre d'un hexagone de la carte.
   - Ajustez la taille avec le curseur et choisissez l'orientation (« Pointes en haut » ou « Plats en haut »).
   - Cliquez sur « Valider ». Le pion du groupe se place au centre de la carte.
3. **Explorer** : cliquez sur un hexagone pour déplacer le pion du groupe (icône dorée).
   Le brouillard de guerre se dissipe autour de lui :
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
enregistrée automatiquement dans le navigateur, pour chaque image.
Utilisez le même navigateur et rouvrez la même image pour retrouver votre partie.
Le bouton « Réinitialiser la progression » efface la progression de la carte courante.
