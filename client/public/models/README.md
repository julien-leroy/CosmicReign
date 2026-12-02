# Modèles 3D

Déposez ici des modèles **glTF binaires (`.glb`)** puis créez `manifest.json` (copiez `manifest.example.json`).
Seuls les modèles listés sont chargés ; les autres éléments gardent leur forme procédurale.

- Clés : `hab mine cen raf eco lab pro ars def gov` (bâtiments), `station` (chantier en orbite),
  `depM depC` (filons), `son col chs fre cro cui` (vaisseaux).
- Taille et position sont normalisées automatiquement (base posée au sol, centrée). Options par modèle :
  `size` (taille de la plus grande dimension, en unités de jeu), `rotY` (rotation en degrés).
- Vaisseaux : le nez doit pointer vers +Z (sinon corrigez avec `rotY`).
- Couleur de faction : nommez un matériau `accent` (ou `faction`) dans le modèle, il prendra la couleur de l'empire.
- Visez des modèles low poly : moins de 5 000 triangles par bâtiment, textures 512 px au plus.
