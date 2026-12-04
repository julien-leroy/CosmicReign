# Vaisseaux et structures 3D : prompts Gemini, puis passage en 3D

Objectif : des modèles **low poly mais bien texturés**, légers pour le navigateur, cohérents entre eux.
Chaîne : Gemini dessine une **planche d'assets** → un outil « image vers 3D » en fait des modèles → on les range dans le jeu → on les oriente dans l'**Atelier des modèles** du labo.

---

## 1. Ce que le jeu attend (à garder en tête)

**Où on les voit**
- **Carte galactique :** petits, vus de loin et d'en haut. C'est la **silhouette** qui compte : chaque classe doit se reconnaître en un coup d'œil.
- **Vue planète :** les vaisseaux en attente tournent en orbite et se posent près des maisons. On les voit de plus près, en vue plongeante.
- **Batailles et vue rapprochée :** jusqu'à 40 vaisseaux par camp à l'écran en même temps. Il faut donc des modèles très légers.

**Style**
- Stylisé, **aplats de couleurs**, comme les planètes : pas de photoréalisme ni de rendu brillant ou métallique façon film.
- Lignes de panneaux et petits détails peints dans la texture, pas sculptés en géométrie (c'est ce qui permet le low poly).
- **Un seul modèle pour tous les empires.** La coque reste neutre (blanc cassé et graphite). La couleur de l'empire est ajoutée par le jeu :
  - soit sur un matériau nommé `accent` dans le modèle (bandes, ailerons), qui prend la couleur de l'empire ;
  - soit, s'il n'y en a pas, par un anneau lumineux et un feu de réacteur à sa couleur, que le jeu ajoute tout seul.
- Réacteurs à l'arrière, clairement visibles : le jeu y pose une lueur.

**Technique**
- Nez vers l'avant, dessus vers le haut. Si ce n'est pas le cas, l'Atelier du labo le corrige en deux clics.
- Taille : peu importe, le jeu remet chaque modèle à l'échelle.
- Format : `.glb`, une seule texture par vaisseau (base color), sans carte de normales ni réflexions.

**Budgets**

| Modèle | Triangles visés | Texture |
|---|---|---|
| Chasseur | 600 à 1 200 | 512 px |
| Sonde | 400 à 800 | 512 px |
| Missile | 300 à 600 | 512 px |
| Frégate | 1 500 à 2 500 | 1024 px |
| Vaisseau colonial | 2 000 à 3 000 | 1024 px |
| Croiseur | 2 500 à 4 000 | 1024 px |
| Cuirassé | 4 000 à 6 000 | 1024 px |
| Vaisseaux PvE | 800 à 3 000 selon la taille | 512 à 1024 px |
| Grandes structures (station, épave, Léviathan…) | 5 000 à 10 000 | 1024 à 2048 px |

---

## 2. La marche à suivre

1. **Gemini :** colle un prompt de planche (sections 3 à 5). Génère plusieurs fois et garde la planche où les vaisseaux sont les plus nets, les mieux séparés et tous orientés pareil.
2. **Découpe :** les outils image vers 3D sont faits pour **un objet par image**. Essaie la planche entière si ton outil sait séparer plusieurs objets. Sinon (le plus probable), découpe chaque case en image carrée, ou envoie-moi la planche et je la découpe.
3. **Image vers 3D :** une case à la fois. Si l'outil le propose :
   - **mode low poly** ou remaillage, avec un nombre de faces cible (le budget ci-dessus) ;
   - **texture en 1024 px** (ou 512) ;
   - éclairage « délighté » ou albedo seul, pour que les ombres ne soient pas peintes dans la texture ;
   - export en `.glb`.
   Pour un meilleur résultat, certains outils acceptent plusieurs vues du même objet : utilise alors le prompt de fiche (section 6).
4. **Facultatif, dans Blender :**
   - « Decimate » si le modèle dépasse le budget ;
   - sélectionner les bandes de couleur et leur donner un matériau nommé `accent` pour qu'elles prennent la couleur de l'empire.
   Sans cette étape, le jeu met un anneau à la couleur de l'empire.
5. **Dans le jeu :** dépose les fichiers aux emplacements de la section 7 (les mêmes noms remplacent directement les modèles actuels). Ouvre `play.html?lab=atelier` pour vérifier l'orientation et la taille. « Copier les réglages » me donne les corrections à intégrer.

---

## 3. Planche 1 : vaisseaux des empires (`planche-vaisseaux.png`)

Huit cases (4 colonnes × 2 lignes). Fond gris clair uni, car les outils 3D détourent mieux sur fond clair que sur noir.

```
A clean 3D asset concept sheet for a stylized sci-fi space strategy game, 4 columns x 2 rows, 8 separate spaceships, each one fully isolated in its own cell with generous empty space around it, nothing overlapping, nothing cut by the image edge.
Background: plain flat light grey (#E6E8EC), perfectly uniform, no floor, no cast shadows, no gradient, no stars.
Camera: the same for every ship, a 3/4 view from the front-left and slightly above (about 30 degrees), orthographic look, every ship pointing its nose toward the lower-left in the same direction, upright.
Style: stylized low-poly game models with beautiful hand-painted textures, clean flat color panels, crisp painted panel lines and small decals, soft ambient occlusion, matte finish, no glossy reflections, no strong baked lighting, readable bold silhouettes. Think polished mobile strategy game, not photoreal.
Palette for every ship: off-white and warm light grey hull plates, dark graphite structural parts, a few flat light-grey stripes and fin panels reserved for the faction color, small orange-white glowing engine nozzles at the rear, tiny cyan cockpit or window lights. No logos, no text, no numbers.
Ships, row by row, left to right:
Row 1 (warships, from small to huge, keep their relative sizes):
(1) Fighter: small, agile, arrow-shaped dart with two swept wings and twin rear engines, a single cockpit bubble.
(2) Frigate: medium versatile escort, wedge hull with a small cargo module underneath, two side gun pods, three engines.
(3) Cruiser: long heavy ship, thick armored hull, two dorsal turrets and one ventral turret, a raised command bridge, four engines.
(4) Battleship: massive capital ship, blocky armored hull, a huge spinal siege cannon running along its keel ending in two forward prongs (it breaks planetary shields), several turrets, a cluster of six big engines.
Row 2 (support):
(5) Scout probe: very small, a central sensor sphere with a radar dish, two thin antenna masts and one tiny engine.
(6) Colony ship: bulky slow transport, a rotating habitat ring around a central spine, stacked cargo containers and a dome greenhouse, three large engines.
(7) Missile: a slim guided warhead with four tail fins, a red-striped nose cone and one glowing rear thruster.
(8) Orbital shipyard: a compact space dock, open rectangular gantry frame with cranes and a half-built hull inside, small solar panels, a docking ring.
```

| Case | Fichier | Clé du jeu | Rôle |
|---|---|---|---|
| 1 | `chasseur.glb` | `chs` | Chasseur : léger, bon marché |
| 2 | `fregate.glb` | `fre` | Frégate : polyvalente |
| 3 | `croiseur.glb` | `cro` | Croiseur : lourd, résistant |
| 4 | `cuirasse.glb` | `cui` | Cuirassé : brise les boucliers |
| 5 | `sonde.glb` | `son` | Sonde : reconnaissance |
| 6 | `vaisseau-colonial.glb` | `col` | Vaisseau colonial |
| 7 | `espace/missile.glb` | `gx.missile` | Missile |
| 8 | `chantier/chantier-orbital.glb` | à brancher | Chantier spatial en orbite (aujourd'hui une forme dessinée par le code) |

Conseils :
- Si les tailles relatives se perdent, ajoute : « the battleship is at least four times longer than the fighter ».
- Si Gemini mélange les vaisseaux entre les cases, redemande la ligne 1 et la ligne 2 séparément, en grille 4 × 1.

---

## 4. Planche 2 : vaisseaux ennemis des zones PvE (`planche-pve.png`)

Aujourd'hui, les gardiens des zones sont des cônes à la couleur de la zone. Avec ces modèles, chaque zone aura ses propres créatures et vaisseaux. Je les brancherai zone par zone.

```
A clean 3D asset concept sheet for a stylized sci-fi space strategy game, 4 columns x 2 rows, 8 separate hostile ships and space creatures, each fully isolated in its own cell with generous empty space, nothing overlapping, nothing cut by the image edge.
Background: plain flat light grey (#E6E8EC), uniform, no floor, no cast shadows, no stars.
Camera: the same for every model, a 3/4 view from the front-left and slightly above (about 30 degrees), orthographic look, every model facing the lower-left.
Style: stylized low-poly game models with beautiful hand-painted textures, flat color panels, crisp painted details, soft ambient occlusion, matte, no glossy reflections, no strong baked lighting, bold readable silhouettes. No text, no logos.
Models, row by row, left to right:
Row 1:
(1) Pirate drone: small scrappy unmanned drone, a rusty sphere with two mismatched gun arms and a single red eye sensor, patched metal plates, green-tinted scrap.
(2) Pirate raider: small fast fighter built from salvaged parts, asymmetric wings, yellow and black hazard stripes, exposed engine, spiky ram at the nose.
(3) Pirate gunship: medium heavily armed junk ship, bolted armor plates, oversized cannon on top, yellow hazard paint, smoking exhausts.
(4) Ancient automaton: sleek derelict robot ship from a lost civilization, smooth bronze and ivory hull, glowing orange seams, a single elongated sensor head.
Row 2:
(5) Heavy automaton warden: large ancient guardian vessel, bronze armored shell, rotating ring of blades, glowing orange core.
(6) Rift entity: a hostile being made of floating crimson crystal shards around a glowing red core, sharp and jagged, partly organic.
(7) Leviathan spawn: a small space serpent creature, violet scaled body in three segments, finned head with glowing yellow eyes, translucent fins.
(8) Devourer spawn: a dark organic horror, black chitin shell, a magenta glowing maw ringed with teeth, short tentacles at the back.
```

| Case | Fichier proposé | Zone | Remplace |
|---|---|---|---|
| 1 | `pve/drone-pirate.glb` | 1. Champ de débris | chasseurs gardiens |
| 2 | `pve/pillard.glb` | 2. Repaire pirate (et pillards du classement) | chasseurs |
| 3 | `pve/canonniere.glb` | 2. Repaire pirate | frégates |
| 4 | `pve/automate.glb` | 3. Épave de vaisseau-monde | frégates |
| 5 | `pve/gardien-automate.glb` | 3. Épave de vaisseau-monde | croiseurs |
| 6 | `pve/entite-faille.glb` | 4. Faille dimensionnelle | croiseurs et cuirassés |
| 7 | `pve/rejeton-leviathan.glb` | 5. Nid du Léviathan | croiseurs et cuirassés |
| 8 | `pve/rejeton-devoreur.glb` | 6. Dévoreur d'étoiles | croiseurs et cuirassés |

---

## 5. Planche 3 : grandes structures (`planche-structures.png`)

Ce sont les modèles qu'on simule aujourd'hui par des formes du code.

```
A clean 3D asset concept sheet for a stylized sci-fi space strategy game, 4 columns x 2 rows, 8 separate large space structures and props, each fully isolated in its own cell with generous empty space, nothing overlapping, nothing cut by the image edge.
Background: plain flat light grey (#E6E8EC), uniform, no floor, no cast shadows, no stars.
Camera: the same for every model, a 3/4 view from slightly above (about 30 degrees), orthographic look.
Style: stylized low-poly game models with beautiful hand-painted textures, flat color panels, crisp painted details, soft ambient occlusion, matte, no glossy reflections, no strong baked lighting, bold readable silhouettes. No text, no logos.
Models, row by row, left to right:
Row 1:
(1) Surveillance station: an orbital outpost, a central hub with a large radar dish and two antenna masts, a flat ring around it on four spokes, solar panel wings, off-white and graphite with light-grey faction stripes.
(2) Derelict world-ship: a colossal cylindrical generation ship broken in two halves, torn hull plates, exposed decks and girders, faint orange emergency lights.
(3) Pirate asteroid base: a large rocky asteroid hollowed into a hideout, metal hangar doors, lit windows, docking tubes and antennas sticking out, yellow hazard paint.
(4) Rift frame: a ring of jagged dark floating rocks surrounding an empty circular opening (the glowing tear itself will be a visual effect), crimson crystal growths on the rocks.
Row 2:
(5) Leviathan head: the head of a giant cosmic serpent, violet scales, finned crest, glowing yellow eyes, open jaw, cut cleanly at the neck.
(6) Leviathan body segment: one thick ring-shaped section of the same serpent, violet scales with a dorsal fin, cut cleanly at both ends so several can be chained.
(7) Star Devourer: a colossal dark spherical entity, black chitin plates, one huge magenta glowing maw ringed with teeth on the front.
(8) Wreckage kit: a small loose group of five separate broken hull plates and twisted girders, grey metal with scorch marks, each piece clearly separated.
```

| Case | Fichier proposé | Usage |
|---|---|---|
| 1 | `espace/station-supervision.glb` | Station de supervision en vue rapprochée et sur la carte |
| 2 | `espace/epave-vaisseau-monde.glb` | Zone 3 |
| 3 | `espace/base-pirate.glb` | Zone 2 |
| 4 | `espace/faille.glb` | Zone 4 (la déchirure lumineuse reste un effet du jeu) |
| 5 | `espace/leviathan-tete.glb` | Zone 5 : la tête, animée par le jeu |
| 6 | `espace/leviathan-segment.glb` | Zone 5 : le corps, répété et animé en ondulation |
| 7 | `espace/devoreur.glb` | Zone 6 |
| 8 | `espace/debris.glb` | Champ de débris, épaves de bataille |

Le Léviathan est en morceaux exprès : le jeu enchaîne les segments pour le faire onduler.

---

## 6. Fiche d'un seul vaisseau (si l'outil 3D accepte plusieurs vues)

Si la planche donne des modèles approximatifs, une fiche par vaisseau en quatre vues aide beaucoup les outils multi-vues. Remplace `[DESCRIPTION]` par la ligne du vaisseau dans les planches ci-dessus.

```
Character-sheet style orthographic turnaround of ONE stylized low-poly sci-fi spaceship for a strategy game: [DESCRIPTION].
Four views of the exact same ship in a 2x2 grid, same scale, perfectly aligned: front view, left side view, top view, rear view.
Plain flat light grey background (#E6E8EC), no shadows, no floor, no text, no labels.
Beautiful hand-painted textures, flat color panels, crisp painted panel lines, matte, no reflections, no baked lighting. Off-white and graphite hull, light-grey faction stripes, orange-white engine glow.
```

---

## 7. Où ranger les fichiers

| Dossier | Contenu |
|---|---|
| `client/public/models/` | `chasseur.glb`, `fregate.glb`, `croiseur.glb`, `cuirasse.glb`, `sonde.glb`, `vaisseau-colonial.glb` (mêmes noms : ils remplacent directement les modèles actuels) |
| `client/public/models/espace/` | missile et grandes structures |
| `client/public/models/pve/` | vaisseaux des zones PvE (nouveau dossier) |
| `client/public/models/chantier/` | chantier orbital |

Ensuite :
- **Les vaisseaux des empires** s'affichent tout de suite.
- **Les modèles PvE, les structures et le chantier orbital** demandent un peu de code de ma part : dis-moi lesquels sont prêts.
- **Les vaisseaux en bataille** sont encore des cônes. Une fois les nouveaux modèles validés, je les branche aussi dans les batailles, en version allégée pour en afficher 40 par camp.

---

## 8. Vérification rapide avant de m'envoyer un modèle

- [ ] Il se reconnaît en tout petit : regarde-le à 10 % de zoom.
- [ ] Il reste dans son budget de triangles (Blender affiche le compte en bas à droite, avec « Statistiques » activé).
- [ ] Une seule texture, sans ombres peintes dedans.
- [ ] Coque neutre ; les bandes réservées à la couleur de l'empire sont visibles.
- [ ] Les réacteurs sont à l'arrière.
- [ ] Dans l'Atelier (`?lab=atelier`), il est bien orienté : nez vers la flèche bleue, dessus vers la verte.
