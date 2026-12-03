# Cosmic Reign : prompts pour les icônes et les sons

## Comment ça s'intègre au jeu

1. Génère l'image avec Gemini, enregistre-la sous le **nom de fichier indiqué** (png ou jpg) dans `assets-src/icons/`.
2. Lance `npm run icons`. Le script :
   - retire le fond noir ;
   - rend le pictogramme blanc (le jeu le teinte à la couleur de l'empire, et en rouge pour les ennemis) ;
   - recadre, met au carré et redimensionne en 128 px ;
   - met à jour `client/public/icons/manifest.json`.
3. `npm run build`. Une icône présente remplace automatiquement le pictogramme de base. Une icône absente garde le pictogramme dessiné par le code : rien ne casse.

Les emblèmes (`emblem-*`) et portraits (`portrait-*`) gardent leurs couleurs.

## 1. Le style commun (à coller au début de chaque prompt d'icône)

> Flat vector game icon, single centered pictogram, pure white shapes on a solid pure black background (#000000), no gradient, no texture, no shadow, no text, no letters, no border, no frame, no circle around it. Bold clean geometric lines, rounded joints, consistent 6 % stroke weight, sci-fi space strategy game UI, readable at 24 pixels. Square 1:1 image, the pictogram fills about 70 % of the image.

Conseils :
- Génère 4 variantes à chaque fois et garde la plus lisible en tout petit (regarde-la à 10 % de zoom).
- Garde la même session Gemini pour toute une famille, pour que le trait reste cohérent.
- Si Gemini ajoute un cercle ou un cadre, redis : « no circle, no frame, just the pictogram ».

## 2. Pastilles de flottes dans l'espace (branchées)

Ces icônes apparaissent dans les pastilles cliquables au-dessus des flottes et des stations sur la carte galactique.

| Fichier | Sens | Prompt (après le style commun) |
|---|---|---|
| `mission-pos.png` | Flotte en position, garnison | A sci-fi shield, hexagonal, with a small chevron inside, meaning "guarding / stationed". |
| `mission-atk.png` | Assaut | Two crossed angular energy blades, aggressive, meaning "attack". |
| `mission-col.png` | Colonisation | A small rounded colony ship descending, with a little dome and three landing legs underneath. |
| `mission-mine.png` | Expédition minière | A futuristic mining pick crossing a faceted crystal chunk. |
| `mission-scout.png` | Reconnaissance | A stylized eye made of a radar arc, with a small probe dot as the pupil. |
| `mission-sup.png` | Station de supervision en route | A small ring-shaped space station seen in 3/4 view, with two antennas, moving forward (two short speed lines). |
| `mission-ret.png` | Retour | A curved arrow making a U-turn back to a small planet dot. |
| `mission-pve.png` | Expédition PvE | A menacing alien skull with angular eye sockets. |
| `mission-raid.png` | Raid commun | Three small arrowheads converging on one target point. |
| `mission-int.png` | Interception | A targeting crosshair with a small arrowhead entering it from the side. |
| `mission-move.png` | Transfert | A simple forward chevron arrow with two motion lines. |
| `mission-gar.png` | Renfort de station | A shield with a small plus sign, meaning "reinforce". |
| `station.png` | Station de supervision (sur la carte) | A ring-shaped space station seen from the front, with four spokes, a central hub and two antenna masts. |

## 3. Points d'intérêt (zones PvE)

Prévus pour des pastilles de zones, comme celles des flottes.

| Fichier | Zone | Prompt |
|---|---|---|
| `zone-debris.png` | Champ de débris | Scattered broken hull fragments and small rocks floating, loose cluster. |
| `zone-pirates.png` | Repaire pirate | A pirate-style crossed-bones emblem made of sci-fi wrench and blaster. |
| `zone-epave.png` | Épave de vaisseau-monde | A huge broken cylindrical colony ship cracked in two halves. |
| `zone-faille.png` | Faille dimensionnelle | A jagged vertical rift tearing open space, with small sparks. |
| `zone-leviathan.png` | Nid du Léviathan | A coiled space serpent head with tentacle-like fins. |
| `zone-devoreur.png` | Dévoreur d'étoiles (menace commune) | A giant maw with rows of teeth swallowing a small star. |

## 4. Ressources et vaisseaux (pour les menus)

| Fichier | Prompt |
|---|---|
| `res-m.png` | Métal : a stack of three angular metal ingots. |
| `res-e.png` | Énergie : a lightning bolt inside a small hexagonal cell. |
| `res-c.png` | Cristaux : a cluster of three sharp faceted crystals. |
| `res-s.png` | Science : an atom with three elliptical orbits. |
| `res-x.png` | Ressources exotiques : a glowing irregular shard with small orbiting particles. |
| `ship-son.png` | Sonde : a tiny probe with a dish antenna and two solar panels. |
| `ship-col.png` | Vaisseau colonial : a bulky rounded transport with a dome on top. |
| `ship-chs.png` | Chasseur : a small arrowhead fighter seen from above, two wings. |
| `ship-fre.png` | Frégate : a slim mid-size warship seen from above, long hull, two side turrets. |
| `ship-cro.png` | Croiseur : a large angular cruiser seen from above, three turrets in a line. |
| `ship-cui.png` | Cuirassé : a massive heavy battleship seen from above, wide armored hull, big forward cannon. |

## 5. États et diplomatie

| Fichier | Prompt |
|---|---|
| `stat-rage.png` | Rage de reconquête : a clenched fist breaking a chain, with three flame-like strokes. |
| `stat-tutelle.png` | Tutelle : a large shield covering a smaller shield. |
| `stat-alliance.png` | Alliance : two hands clasped, geometric. |
| `stat-guerre.png` | Guerre : two crossed sci-fi rifles. |
| `stat-protection.png` | Protection des nouveaux arrivants : a dome bubble over a small planet. |
| `stat-intrusion.png` | Intrusion : a radar sweep with a blip and an exclamation-free alert wedge. |

## 6. Emblèmes des empires (en couleur)

Fichiers `emblem-1.png` à `emblem-12.png`. Ils restent en couleur, sans pictogramme blanc. Prompt :

> Sci-fi empire emblem for a space strategy game, flat vector, symmetrical insignia, [THÈME], two-tone using [COULEUR] and white on a solid pure black background, no text, no letters, crisp edges, square 1:1, centered, readable at 32 pixels.

Thèmes à varier, un par emblème :
- 1 : a stylized star with wings
- 2 : a crystal crown
- 3 : a spiral galaxy inside a triangle
- 4 : a bird of prey with a planet
- 5 : three moons in a row
- 6 : a gear and a comet
- 7 : a serpent forming a ring
- 8 : a tree with roots like circuits
- 9 : an eye inside a hexagon
- 10 : twin swords and a sun
- 11 : a flower made of thrusters
- 12 : a mask with antennas

Couleurs du jeu : cyan #3ad1ff, violet #a78bfa, rouge #ff5a5f, ambre #ffb02e, turquoise #2dd4bf, or #facc15, orange #fb923c, rose #f472b6, vert #4ade80.

## 7. Portraits des espèces (en couleur)

Fichiers `portrait-jar.png`, `portrait-ter.png`, `portrait-oce.png`, `portrait-des.png`, `portrait-gla.png`, `portrait-vol.png`, `portrait-tox.png`. Prompt :

> Friendly stylized alien character bust portrait, chunky low-poly 3D look, soft rim light, adapted to a [CLIMAT] planet ([DÉTAILS]), curious expression, centered, plain solid pure black background, no text, square 1:1.

| Fichier | Climat | Détails |
|---|---|---|
| `portrait-jar.png` | garden world | leafy crest, green-blue skin |
| `portrait-ter.png` | rocky temperate world | stone-like plates, ochre skin |
| `portrait-oce.png` | ocean world | fins and gills, glossy teal skin |
| `portrait-des.png` | desert world | large ears, sand-colored, wrapped scarf |
| `portrait-gla.png` | ice world | fur ruff, pale blue, frost on the tips |
| `portrait-vol.png` | volcanic world | basalt skin with glowing orange cracks |
| `portrait-tox.png` | toxic world | breathing mask, acid green, bioluminescent spots |

## 8. Musiques

À générer avec un générateur musical (Suno, Udio, ElevenLabs Music, Lyria de Google…). Il faut des boucles instrumentales sans voix, de 2 à 3 minutes, qui bouclent proprement. Format de sortie : .ogg ou .mp3 en 128 kb/s.

| Fichier | Moment | Prompt |
|---|---|---|
| `music-galaxy.ogg` | Carte galactique, exploration | Instrumental space ambient, slow evolving analog synth pads, distant shimmering arpeggios, deep sub bass drone, sense of vastness and wonder, 70 BPM, no drums or very soft brushed pulse, seamless loop, no vocals. |
| `music-planet.ogg` | Vue planète, construction | Calm cosmic ambient with warm Rhodes and soft marimba, gentle plucked synth melody, light airy textures, cozy colony-building mood, 85 BPM, minimal percussion, seamless loop, no vocals. |
| `music-combat.ogg` | Combats, assauts, raids | Driving synthwave battle track, pulsing 16th-note bass arpeggio, punchy gated-reverb drums, aggressive saw leads, retro-futuristic 80s space war, 118 BPM, energetic but not chaotic, seamless loop, no vocals. |
| `music-threat.ogg` | Attaque en approche, intrusion | Tense dark synthwave, low ominous bass pulse, ticking hi-hats, rising filtered synth stabs, suspense before a space battle, 100 BPM, builds slowly, seamless loop, no vocals. |
| `music-rage.ogg` | Rage de reconquête (10 min) | Furious high-energy synthwave, distorted bass, fast arpeggios, heroic lead melody, epic rebellion anthem in space, 128 BPM, seamless loop, no vocals. |
| `music-victory.ogg` | Victoire, objectif majeur (court) | Short triumphant synthwave fanfare, bright brass-like synths, 12 seconds, ends on a resolved chord, no vocals. |
| `music-menu.ogg` | Écran d'accueil | Majestic cinematic space synth theme, slow build with arpeggiated synths and wide pads, hopeful and mysterious, 90 BPM, seamless loop, no vocals. |

## 9. Bruitages

À générer avec un générateur de bruitages (ElevenLabs Sound Effects, Stable Audio…). Il faut des sons courts, mono, normalisés, sans musique ni voix. Format : .ogg.

| Fichier | Prompt |
|---|---|
| `sfx-click.ogg` | Soft futuristic UI click, short glassy tick, 0.1 s. |
| `sfx-hover.ogg` | Very subtle sci-fi UI hover blip, airy, 0.08 s. |
| `sfx-open.ogg` | Holographic panel sliding open, soft whoosh with a digital chirp, 0.4 s. |
| `sfx-build-start.ogg` | Construction drones starting work, mechanical servo whir and a metallic clank, 1 s. |
| `sfx-build-done.ogg` | Pleasant sci-fi completion chime, two ascending notes with a soft sparkle, 0.8 s. |
| `sfx-goal.ogg` | Rewarding achievement jingle, bright synth arpeggio up, 1.5 s. |
| `sfx-warp-in.ogg` | Hyperspace tunnel dive, rising whoosh into a deep boom and a shimmering tail, 0.7 s. |
| `sfx-warp-out.ogg` | Exiting hyperspace, reverse whoosh with a low thump, 0.7 s. |
| `sfx-launch.ogg` | Spaceship fleet departing, rumbling engines igniting then fading into the distance, 1.5 s. |
| `sfx-alert-attack.ogg` | Urgent spaceship red alert klaxon, two-tone pulsing, 1.2 s. |
| `sfx-intrusion.ogg` | Radar detection ping with a low warning tone, sonar-like, 1 s. |
| `sfx-laser.ogg` | Short sci-fi laser blast, punchy, 0.3 s. |
| `sfx-explosion.ogg` | Distant space explosion, muffled deep boom with crackling debris, 1.5 s. |
| `sfx-crossfire.ogg` | Rapid exchange of laser fire passing by, several zaps panning left to right, 1 s. |
| `sfx-station-deploy.ogg` | Space station unfolding and locking in place, heavy mechanical latches and a power-up hum, 2 s. |
| `sfx-station-destroyed.ogg` | Large structure breaking apart in space, metal groans then a big explosion, 2.5 s. |
| `sfx-rage.ogg` | Rebellion war cry turned synth, distorted rising power-up roar with heavy drums hit, 1.5 s. |
| `sfx-mine.ogg` | Futuristic pickaxe hitting crystal ore, sharp ringing impact with small shards, 0.4 s. |
| `sfx-coin.ogg` | Resources collected, soft metallic clinks and a digital tally, 0.5 s. |
| `sfx-message.ogg` | Incoming message notification, gentle two-note chime, 0.5 s. |
| `amb-waves.ogg` | Seamless loop of calm alien ocean waves on a shore, soft wind, 20 s. |
| `amb-wind.ogg` | Seamless loop of dry desert wind with faint sand hiss, 20 s. |
| `amb-colony.ogg` | Seamless loop of a small alien settlement, distant machinery hum, soft chatter in an unknown language, 20 s. |
| `amb-alien-voices.ogg` | Short cute alien gibberish murmurs, several tiny voices, playful, 3 s, no real words. |

Place ces fichiers dans `client/public/audio/`. Préviens-moi quand tu as un premier lot : je branche le lecteur (musique qui change selon la vue et les combats, volume dans les Réglages, coupé par défaut sur téléphone jusqu'au premier toucher).
