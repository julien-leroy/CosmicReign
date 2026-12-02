# Cosmic Reign

**Jouer : https://cosmic-reign.julienfluenceur.online**

Jeu de stratégie spatiale **persistant**, dans le navigateur. On fait émerger une civilisation sur une planète, on l'exploite (sans la tuer), on colonise les étoiles voisines, on affronte des zones PvE de plus en plus dangereuses et on négocie (ou pas) avec les autres empires, humains ou IA.

- **Site** : présentation, univers publics actifs, création d'univers publics ou privés, classement des civilisations et des joueurs.
- **Univers partagés** : simulés en continu par le serveur, même quand personne n'est connecté.
- **Mode solo** : la même partie, simulée dans le navigateur (c'est aussi la version publiée en artifact).

## Le jeu en bref

| Système | Contenu |
| --- | --- |
| Galaxie | 260 systèmes, ~850 planètes de 9 types, 4 bras spiraux en relief, niveaux de détail au zoom |
| Planète | globe 3D qu'on fait tourner, colonie modélisée, 11 bâtiments à niveaux, main-d'œuvre, 11 projets uniques |
| Écologie | gisements de métal et de cristaux qui s'épuisent, écosystème (charge contre capacité), effondrement, ruines, déménagement de la capitale |
| Extraction manuelle | filons de richesse variable répartis sur le globe, à repérer et à exploiter au clic, avec une endurance limitée et un coût écologique |
| Recherche | 6 domaines, chacun plafonné par son bâtiment (propulsion, armement, biologie…) |
| Flottes | 6 types de vaisseaux, portée et vitesse limitées par la technologie, colonisation, assauts, sondes |
| PvE | 40 zones sur 5 paliers de danger (du bord vers le cœur), butin, technologies, 12 artefacts |
| Diplomatie | guerre, paix, alliances, vassalité et tributs, rébellions, propositions entre joueurs |
| IA | 8 empires qui se développent, colonisent, gèrent leur écologie et se font la guerre |
| Débutants | protection de 36 h d'univers pour les nouveaux arrivants |

## Lancer en local

Prérequis : **Node.js 20 LTS** (18.18 minimum) et, si aucun binaire précompilé de `better-sqlite3` n'existe pour votre plateforme, `build-essential` et `python3`.

```bash
git clone https://github.com/julien-leroy/CosmicReign.git
cd CosmicReign
npm ci
npm run build      # compile le site et le jeu dans dist/
npm start          # http://localhost:9500
```

En développement (rechargement à chaud) :

```bash
npm run dev        # serveur API sur :9500 + Vite sur http://localhost:5173
```

Variables d'environnement du serveur :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `9500` | port HTTP |
| `HOST` | `0.0.0.0` | interface d'écoute (`127.0.0.1` derrière nginx) |
| `DB_PATH` | `data/cosmicreign.sqlite` | base SQLite (univers, joueurs, sauvegardes solo) |
| `MAX_UNIVERSES` | `30` | nombre maximum d'univers sur le serveur |

## Installer sur un serveur (Debian, Ubuntu…)

Aucun service à créer : le serveur tourne simplement dans un terminal.

```bash
# Node 20 (une seule fois)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs build-essential python3

# Le jeu
git clone https://github.com/julien-leroy/CosmicReign.git
cd CosmicReign
npm ci
npm run serve        # compile puis lance le serveur sur http://<ip-du-serveur>:9500
```

`Ctrl+C` arrête le serveur ; les univers sont sauvegardés dans `data/cosmicreign.sqlite` et reprennent au prochain lancement. Pour qu'il continue de tourner après la fermeture de la session SSH, lancez-le dans `tmux` ou `screen`.

Le port par défaut est 9500 ; pour en changer : `PORT=8080 npm run serve`.

Mettre à jour : `git pull && npm ci && npm run serve`.

Sauvegarder la base à chaud : `sqlite3 data/cosmicreign.sqlite ".backup 'cosmicreign-$(date +%F).sqlite'"`.

### Nom de domaine

Le site public est **https://cosmic-reign.julienfluenceur.online**. Pour le servir sur ce domaine, nginx relaie vers le port 9500 :

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/cosmic-reign
sudo ln -s /etc/nginx/sites-available/cosmic-reign /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d cosmic-reign.julienfluenceur.online   # certificat HTTPS
```

Le DNS du domaine (enregistrement A) doit pointer vers l'adresse IP du serveur.

Avec **Caddy** à la place de nginx (HTTPS automatique), dans le `Caddyfile` :

```
cosmic-reign.julienfluenceur.online {
    reverse_proxy localhost:9500
}
```

`npm start` seul ne compile rien : après un `git clone` ou un `git pull`, lancez `npm run build` (ou `npm run serve`, qui compile puis démarre). Si la compilation signale « vite: not found », installez aussi les dépendances de développement : `npm install --include=dev`.

## Architecture

```
client/
  index.html        site de présentation (univers, création, classement)
  play.html         le jeu
  src/
    data.js         données de jeu (bâtiments, technologies, vaisseaux, zones, artefacts)
    state.js        état, formules, génération de l'univers, écologie
    sim.js          simulation (économie, flottes, combats, PvE, IA, diplomatie) + dispatch des actions
    galaxy.js       carte galactique Three.js (LOD, nébuleuses, frontières de Voronoï)
    planet.js       vue 3D d'une planète et de sa colonie
    ui.js           interface, infobulles, tutoriel
    main.js         boucle de jeu, mode solo / en ligne
    site.js         scripts du site
    vendor.js       Three.js, OrbitControls, d3-delaunay
server/
  index.js          API HTTP + fichiers statiques
  universes.js      univers partagés : simulation continue, instantanés, actions, classements
  db.js             SQLite (better-sqlite3)
scripts/build-artifact.mjs   version autonome (CDN, sans serveur)
deploy/nginx.conf   exemple de frontal nginx (facultatif)
```

**Un seul moteur.** `state.js` et `sim.js` tournent à l'identique dans le navigateur (solo) et sur le serveur (univers partagés). Le serveur fait autorité : il simule chaque univers une fois par seconde et le sauvegarde toutes les minutes. Le client envoie ses actions (`POST /api/u/:id/act`) ; il les applique aussi localement pour un retour immédiat. Il reçoit un instantané de l'univers toutes les 3 secondes, dans lequel son empire est renommé `me`, et prédit l'écoulement du temps entre deux instantanés.

**Identité.** Chaque navigateur reçoit un jeton aléatoire (stocké en local). Pour retrouver sa partie sur un autre appareil, on ajoute `?code=<jeton>` à l'adresse du jeu ; le code est affiché dans l'onglet Empire.

**Univers privés.** Ils ne sont pas listés : seul leur lien (`play.html?u=<id>`) permet d'entrer.

### API

| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/api/universes` | univers publics et leurs statistiques |
| POST | `/api/universes` | créer un univers `{name, speed: 1/3/10, size, priv, creator, ais}` ; `ais` : liste d'empires IA `{name, color, doc, lvl: easy/normal/hard/brutal}` (10 au maximum en grande galaxie, 6 en moyenne, 4 en petite) |
| GET | `/api/universes/:id` | informations et top 10 d'un univers |
| GET | `/api/leaderboard` | meilleures civilisations et meilleurs joueurs (univers publics) |
| GET | `/api/u/:id/state?token=` | instantané de l'univers pour un joueur |
| POST | `/api/u/:id/join` | rejoindre `{token, pid, name, color, doc, pseudo}` |
| POST | `/api/u/:id/act` | action `{token, type, a}` |
| GET/POST | `/api/save/:code` | sauvegarde d'une partie solo |

## Tailles de galaxie

| | Grande | Moyenne | Petite |
|---|---|---|---|
| Usage | monde persistant, plusieurs mois | quelques semaines | partie rapide |
| Systèmes / zones PvE | 260 / 40 | 50 / 12 | 20 / 5 |
| Empires IA | 8 | 4 | 2 |
| Joueurs humains | illimités | 8 au maximum | 4 au maximum |
| Vitesse conseillée | ×1 ou ×3 | ×3 | ×10 |

## Planètes procédurales et cohérentes

Rien n'est stocké pour décrire une planète : tout découle de sa graine (`p.seed`) via `client/src/terrain.js`, partagé entre client et serveur.

- **Relief** : bruit de Perlin 3D (fbm + crêtes) évalué sur la sphère, avec des paramètres par type (niveau de la mer, liquide eau/glace/lave/acide, montagnes, dunes, cratères, bandes gazeuses).
- **Site de la colonie** : choisi sur la terre ferme, plat, de préférence sur le littoral d'un grand continent et sous un climat tempéré. Seule sa direction (`p.site`, 3 nombres) est enregistrée, à la prise de possession.
- **Ville** : croissance depuis le site par Dijkstra (pente, altitude et éloignement de la côte coûtent cher). Les bâtiments occupent des parcelles et les maisons les cellules suivantes ; jamais en mer, sauf en plateformes offshore sur les mondes océaniques.
- **Gisements** : placés selon la géologie (métal en montagne et sur les crêtes ; cristaux selon le type : latitudes glacées, bords de lave, bassins, canyons secs) et identiques pour le serveur, qui en calcule la richesse.
- **Rendu** (`lowpoly.js` + shader de `planet.js`) : sphère géodésique lissée ; l'altitude, les grandes taches de biome et les crêtes sont interpolées puis seuillées dans le shader, ce qui donne des aplats de couleur nets façon *flat design* (nuages compris). Le cœur de la ville est légèrement aplani ; les objets sont posés exactement sur la surface grâce à un index spatial.
- **Identité de chaque planète** (`planetLook`) : palette tirée de la graine (peu de biomes sur une même planète, des planètes très différentes entre elles, parfois des teintes exotiques) et curiosités : anneaux, aurores, cristaux géants, bioluminescence, lune géante, îles flottantes, pics titanesques. Elles s'affichent dans le panneau de la planète et au survol sur la carte.

Pour changer l'aspect de toutes les planètes, il suffit de modifier `TER` dans `terrain.js` et d'incrémenter `TERRAIN_VERSION`.

## Modèles 3D

Les modèles livrés (packs Quaternius en CC0 et quelques modèles Poly Pizza) sont listés avec leur licence dans `client/public/models/CREDITS.md`. Le manifeste accepte un modèle par palier de niveau, des assemblages (`parts`) et un décor par biome (`deco`). Les modèles sans matériau « accent » reçoivent un liseré lumineux à la couleur de l'empire.

La vue planète utilise des formes procédurales. Pour les remplacer, déposez des modèles `.glb` dans `client/public/models/` et déclarez-les dans `client/public/models/manifest.json` (copiez `manifest.example.json`). Les clés reconnues, la normalisation de taille et la couleur de faction sont décrites dans `client/public/models/README.md`. Relancez `npm run build` après l'ajout.

## Version artifact (solo, sans serveur)

```bash
npm run build:artifact   # génère artifact/ (Three.js et d3 chargés depuis un CDN)
```

## Feuille de route

- Instantanés différentiels ou WebSocket (socket.io) au lieu de l'instantané complet toutes les 3 s.
- Comptes joueurs (aujourd'hui : jeton navigateur + pseudo).
- Crises des Anciens (anti-hégémonie) et résistance clandestine, présentes dans la première maquette.
- Assets graphiques générés (voir le document de prompts) à la place des formes procédurales.
