# Planches d'assets : prompts Gemini et Google Flow Music

Les planches générées vont dans `assets-src/sheets/` (planche-icones.png, planche-emblemes.png). On les découpera ensemble ensuite : chaque case deviendra un fichier dans `assets-src/icons/`, puis `npm run icons`.

Règles communes aux planches :
- Image carrée 1:1, la plus grande résolution possible.
- Grille 4 × 4 : 16 cases, lues de gauche à droite puis de haut en bas.
- Blanc pur sur noir pur, sans dégradé : le jeu teinte ensuite chaque pictogramme à la couleur de l'empire.
- Les détails intérieurs sont « creusés » en noir, pour rester lisibles une fois teintés.
- Pas de texte, pas de numéros, pas de traits de grille.

---

## Planche 1 : icônes de la carte (`planche-icones.png`)

```
A 4x4 sprite sheet of 16 flat vector game icons for a sci-fi space strategy game, on a solid pure black background (#000000).
Each icon is a single pure white pictogram (#FFFFFF), centered in its own invisible square cell, all cells the same size, evenly spaced, with generous black margin between icons. Nothing crosses into another cell.
Style: bold, clean, geometric, rounded joints, the same thick stroke weight on every icon, inner details cut out in black (negative space), readable at 24 pixels. No gradients, no shading, no glow, no textures, no text, no numbers, no grid lines, no circles or frames around the icons.
Icons, row by row, left to right:
Row 1: (1) a hexagonal sci-fi shield with a small chevron inside, (2) two crossed angular energy blades, (3) a small rounded colony ship with a dome and three landing legs, (4) a futuristic pickaxe crossing a faceted crystal.
Row 2: (5) a radar-arc eye with a probe dot as the pupil, (6) a small ring-shaped space station seen in 3/4 view with two antennas and two short speed lines, (7) a curved U-turn arrow returning to a small planet dot, (8) an angular alien skull.
Row 3: (9) three small arrowheads converging on one target point, (10) a targeting crosshair with an arrowhead entering from the side, (11) a forward chevron arrow with two motion lines, (12) a shield with a small plus sign.
Row 4: (13) a ring-shaped space station seen from the front with four spokes, a central hub and two antenna masts, (14) a clenched fist breaking a chain, (15) two hands clasped, geometric, (16) two crossed sci-fi rifles.
```

| Case | Fichier | Sens |
|---|---|---|
| 1 | mission-pos | Flotte en position, garnison |
| 2 | mission-atk | Assaut |
| 3 | mission-col | Colonisation |
| 4 | mission-mine | Expédition minière |
| 5 | mission-scout | Reconnaissance |
| 6 | mission-sup | Station en route |
| 7 | mission-ret | Retour |
| 8 | mission-pve | Expédition PvE |
| 9 | mission-raid | Raid commun |
| 10 | mission-int | Interception |
| 11 | mission-move | Transfert |
| 12 | mission-gar | Renfort de station |
| 13 | station | Station de supervision |
| 14 | stat-rage | Rage de reconquête |
| 15 | stat-alliance | Alliance |
| 16 | stat-guerre | Guerre |

### Planche 1 bis (facultative) : ressources, vaisseaux et zones

Même prompt, avec cette liste à la place :

```
Row 1: (1) a stack of three angular metal ingots, (2) a lightning bolt inside a small hexagonal cell, (3) a cluster of three sharp faceted crystals, (4) an atom with three elliptical orbits.
Row 2: (5) a glowing irregular shard with small orbiting particles, (6) a tiny probe with a dish antenna and two solar panels, (7) a small arrowhead fighter seen from above, (8) a slim warship seen from above with two side turrets.
Row 3: (9) a large angular cruiser seen from above with three turrets in a line, (10) a massive armored battleship seen from above with a big forward cannon, (11) scattered broken hull fragments and rocks, (12) a crossed sci-fi wrench and blaster like a pirate flag.
Row 4: (13) a huge cylindrical ship cracked in two halves, (14) a jagged rift tearing open space with sparks, (15) a coiled space serpent head with fin-like tentacles, (16) a giant toothed maw swallowing a small star.
```

Cases : res-m, res-e, res-c, res-s, res-x, ship-son, ship-chs, ship-fre, ship-cro, ship-cui, zone-debris, zone-pirates, zone-epave, zone-faille, zone-leviathan, zone-devoreur.

---

## Planche 2 : emblèmes d'empire loufoques (`planche-emblemes.png`)

```
A 4x4 sprite sheet of 16 funny cartoon emblems for player empires in a lighthearted sci-fi space strategy game, on a solid pure black background (#000000).
Each emblem is a bold sticker-like badge drawn as a single pure white silhouette (#FFFFFF) with its inner details carved out in black (negative space), so it can later be tinted to any single color. Each emblem is centered in its own invisible square cell, all cells the same size, evenly spaced, with generous black margin between emblems. Nothing crosses into another cell.
Style: chunky, playful, cheeky, thick consistent outlines, simple readable shapes that still work at 32 pixels, a mix of round badges, heraldic shields and free silhouettes. No gradients, no shading, no colors other than white, no text, no letters, no numbers, no grid lines.
Emblems, row by row, left to right:
Row 1: (1) a cheeky "royal family jewels" emblem: two round bouncy balls side by side with three little curly hairs on top and a tiny crown, comedic and non-explicit, (2) a classic big-eyed grey alien head sticking its tongue out, (3) a three-eyed alien head winking, (4) a rubber duck wearing a space helmet.
Row 2: (5) a cat head in an astronaut helmet, (6) a taco-shaped spaceship with flames, (7) an angry potato planet with a ring, (8) an octopus wearing a crown on a heraldic shield.
Row 3: (9) a heraldic shield with a rocket between two laurel branches, (10) a skull wearing a party hat over two crossed ray guns, (11) a banana-shaped rocket blasting off, (12) a flying saucer abducting a cow with a tractor beam.
Row 4: (13) a fried egg shaped like a sun with rays, (14) a crescent moon with a big curly mustache and a monocle, (15) a donut planet with a ring and sprinkles, (16) a tardigrade (water bear) flexing its arms in a heroic pose.
```

Si Gemini refuse la case 1, remplace-la par :
`(1) two round space balls side by side wearing a tiny crown, with three little curly hairs on top, silly and cute`

Fichiers : emblem-1 à emblem-16, dans l'ordre des cases.

Idées pour une deuxième planche (même prompt, autre liste) :
- un cornichon en armure ;
- une chaussette spatiale ;
- un hamster dans une roue-station ;
- un toast avec un réacteur ;
- une méduse avec des lunettes de soleil ;
- un poing qui tient une planète ;
- un champignon nucléaire mignon ;
- un œil sur pattes ;
- un trombone robot ;
- une dent avec une cape ;
- une pizza-galaxie ;
- un escargot à réacteur ;
- un crâne de licorne ;
- une cafetière-vaisseau ;
- un ver des sables qui sourit ;
- un écusson avec deux tentacules croisées.

---

## Musiques : Google Flow Music (Lyria 3.5)

Conseils :
- Demande de l'instrumental, une durée de 2 à 3 minutes et « seamless loop » : le jeu boucle chaque piste.
- Génère 2 ou 3 versions par piste et garde celle dont la fin se raccorde le mieux au début.
- Export : .mp3 ou .ogg, dans `client/public/audio/`.

### `music-galaxy` : carte galactique, exploration
```
Instrumental space ambient for exploring a galaxy map in a strategy game. Slow evolving analog synth pads, distant shimmering arpeggios, a deep warm sub-bass drone, soft granular textures like stardust, occasional glassy bell notes. Mood: vast, calm, curious, a little mysterious. Tempo around 70 BPM, no drums, only a very soft pulse in the middle section. Structure: gentle fade-in, slow build of layers, calm plateau, then returns to the opening texture so it loops seamlessly. About 3 minutes. No vocals.
```

### `music-planet` : vue planète, construction de la colonie
```
Instrumental cozy cosmic ambient for building an alien colony. Warm Rhodes electric piano, soft marimba and kalimba patterns, a light plucked synth melody, airy pads, gentle nature-like textures. Mood: peaceful, hopeful, productive, slightly whimsical. Tempo around 85 BPM with minimal soft percussion (shakers, light rim clicks). Loops seamlessly, ends the way it starts. About 2 minutes 30. No vocals.
```

### `music-combat` : assauts, combats, raids
```
Instrumental synthwave battle theme for a space war. Pulsing 16th-note bass arpeggio, punchy gated-reverb 80s drums, aggressive sawtooth leads, bright retro brass synth stabs, driving and heroic. Tempo 118 BPM, steady high energy, a short breakdown at the midpoint then back to full intensity. Designed to loop seamlessly. About 2 minutes. No vocals.
```

### `music-threat` : attaque en approche, intrusion
```
Instrumental dark synthwave suspense cue before a space battle. Low ominous pulsing bass, ticking hi-hats, filtered synth stabs slowly opening, a tense two-note motif, distant alarms blended into the music. Mood: danger approaching, nervous tension. Tempo 100 BPM, builds slowly without ever fully exploding. Loops seamlessly. About 1 minute 30. No vocals.
```

### `music-rage` : Rage de reconquête (10 minutes de sursaut)
```
Instrumental furious high-energy synthwave rebellion anthem in space. Distorted driving bass, fast arpeggios, pounding drums with big fills, a heroic soaring lead melody, epic and defiant. Tempo 128 BPM, relentless intensity from start to finish. Loops seamlessly. About 2 minutes. No vocals.
```

### `music-victory` : victoire, grand objectif accompli (court)
```
Short instrumental triumphant synthwave fanfare. Bright brass-like synths, a rising arpeggio, a big drum hit, ending on a bright resolved major chord with a shimmering tail. About 12 seconds. No vocals.
```

### `music-menu` : écran d'accueil
```
Instrumental majestic cinematic space synth theme for a game title screen. Slow build with arpeggiated synths, wide lush pads, a memorable hopeful melody, deep bass swells, subtle choir-like synth texture (no words). Mood: grand, mysterious, inviting. Tempo 90 BPM. Loops seamlessly. About 2 minutes 30. No vocals.
```

### Bruitages
Flow Music sert à la musique. Pour les bruitages courts (clics, lasers, explosions), utilise un générateur de bruitages comme ElevenLabs Sound Effects, avec la liste de `PROMPTS-ASSETS.md`. Flow peut quand même produire de petits jingles de quelques secondes : victoire, objectif, construction terminée.
