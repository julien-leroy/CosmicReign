// ===== Cosmic Reign — données de jeu =====
// Toutes les durées sont en secondes de « temps d'univers » ; les productions sont exprimées par heure d'univers.

export const RES = ['M', 'E', 'C', 'S'];
export const RN = {M: 'Métal', E: 'Énergie', C: 'Cristaux', S: 'Science', X: 'Noyaux exotiques'};
// les noyaux exotiques ne se trouvent que dans les menaces communes (raids à plusieurs) : ils servent aux mégastructures

export const SPEEDS = [
  {v: 1, n: 'Persistant', d: 'Rythme d’un vrai monde permanent : on revient plusieurs fois par jour.'},
  {v: 3, n: 'Soutenu', d: 'Trois fois plus rapide, la progression reste longue.'},
  {v: 10, n: 'Découverte', d: 'Pour découvrir le jeu en quelques jours.'}
];

export const PT = {
  jar: {n: 'Monde-jardin', hab: 1, bio: 0, rich: {M: 1, E: 1, C: .8}, col: ['#2f7d4f', '#5fae62', '#2a6aa8'], w: 4},
  ter: {n: 'Tellurique', hab: .8, bio: 0, rich: {M: 1.1, E: 1, C: 1}, col: ['#6f7f4a', '#a8996a', '#356a9c'], w: 14},
  oce: {n: 'Océanique', hab: .85, bio: 0, rich: {M: .7, E: 1.2, C: 1.1}, col: ['#1c5aa0', '#2f86c8', '#d7ecff'], w: 9},
  des: {n: 'Désertique', hab: .5, bio: 1, rich: {M: 1.2, E: 1.3, C: .8}, col: ['#b9823e', '#e2b46a', '#7d4f24'], w: 12},
  gla: {n: 'Glaciaire', hab: .45, bio: 1, rich: {M: .9, E: .7, C: 1.4}, col: ['#bcd8ec', '#8fb8da', '#f4fbff'], w: 10},
  ast: {n: 'Astéroïdes', hab: .1, bio: 1, rich: {M: 2, E: .5, C: 1.5}, col: ['#6f6f78', '#9a9aa2', '#4d4d55'], w: 6},
  vol: {n: 'Volcanique', hab: .3, bio: 2, rich: {M: 1.7, E: 1.4, C: .7}, col: ['#3a2222', '#ff6a2a', '#1e1414'], w: 9},
  tox: {n: 'Toxique', hab: .25, bio: 2, rich: {M: 1, E: 1, C: 1.7}, col: ['#7d8c26', '#c6d24a', '#3f4c17'], w: 7},
  gaz: {n: 'Géante gazeuse', hab: .2, bio: 3, rich: {M: .3, E: 2.2, C: 1.2}, col: ['#c98f58', '#f0c890', '#94603a'], w: 12}
};

export const STARS = [
  {n: 'Naine jaune', c: '#ffe7a8', e: 1, s: 1, w: 10},
  {n: 'Naine rouge', c: '#ff9a6a', e: .8, s: .8, w: 12},
  {n: 'Étoile blanche', c: '#f2f5ff', e: 1.1, s: 1.1, w: 5},
  {n: 'Géante bleue', c: '#8fb6ff', e: 1.3, s: 1.5, w: 3},
  {n: 'Naine orange', c: '#ffc27a', e: .9, s: .9, w: 8}
];

// wk : main-d'œuvre (millions d'habitants) par niveau
export const BLD = {
  farm: {n: 'Fermes', d: 'Cultures et élevages : nourrissent davantage d’habitants à chaque niveau (plus sur un monde fertile). Sans vivres, la population ne grandit pas.', base: {M: 60, E: 20}, g: 1.55, t: 40, tg: 1.45, wk: .1},
  hab: {n: 'Habitations', d: 'Logements : plus d’habitants possibles à chaque niveau. Avec de la place et des vivres, la population fait vite des enfants.', base: {M: 80, E: 30}, g: 1.55, t: 50, tg: 1.45, wk: 0},
  rec: {n: 'Camp de récolteurs', d: 'Des équipes partent explorer la planète et rapportent métal, énergie et un peu de cristaux : vos premières récoltes sans cliquer.', base: {M: 70, E: 30}, g: 1.5, t: 45, tg: 1.45, wk: .2},
  mine: {n: 'Mine de métal', d: 'Produit du métal selon la richesse du sol.', base: {M: 50, E: 45}, g: 1.5, t: 45, tg: 1.45, wk: .3, req: {rec: 2}},
  cen: {n: 'Centrale énergétique', d: 'Produit de l’énergie, qui alimente aussi l’entretien des flottes.', base: {M: 75, C: 15}, g: 1.5, t: 50, tg: 1.45, wk: .2, req: {rec: 2}},
  raf: {n: 'Raffinerie de cristaux', d: 'Extrait les cristaux nécessaires à la haute technologie.', base: {M: 100, E: 90}, g: 1.6, t: 70, tg: 1.45, wk: .3, req: {mine: 1}},
  lab: {n: 'Centre de recherche', d: 'Produit de la science. Son niveau limite Industrie, Biologie et Administration.', base: {M: 160, E: 160, C: 40}, g: 1.7, t: 180, tg: 1.5, wk: .4, req: {hab: 2, farm: 2}},
  pro: {n: 'Laboratoire de propulsion', d: 'Recherche des vaisseaux : son niveau limite la Propulsion (portée et vitesse).', base: {M: 250, E: 250, C: 80}, g: 1.8, t: 300, tg: 1.5, wk: .3, req: {lab: 1}},
  ars: {n: 'Arsenal', d: 'Recherche militaire : son niveau limite l’Armement et le Blindage. Au niveau 3, vos flottes peuvent se replier seules en bataille (repli automatique, à régler vous-même).', base: {M: 400, E: 200, C: 150}, g: 1.8, t: 360, tg: 1.5, wk: .4, req: {lab: 2}},
  cha: {n: 'Chantier spatial', d: 'Construit les vaisseaux. Chaque niveau débloque des coques plus lourdes et accélère la production.', base: {M: 320, E: 260, C: 50}, g: 1.8, t: 300, tg: 1.5, wk: .5, req: {mine: 2}},
  def: {n: 'Défense orbitale', d: 'Bouclier planétaire et batteries de défense.', base: {M: 300, E: 300, C: 100}, g: 1.7, t: 300, tg: 1.5, wk: .2, req: {ars: 1}},
  eco: {n: 'Station écologique', d: 'Recycle, dépollue et soigne la biosphère : +3 de capacité écologique et +1,6 M nourris par niveau.', base: {M: 150, E: 120, C: 30}, g: 1.6, t: 120, tg: 1.45, wk: .2, req: {farm: 2}},
  gov: {n: 'Centre administratif', d: 'Uniquement sur la capitale : +1 colonie gérable par niveau.', base: {M: 500, E: 500, C: 200}, g: 2, t: 600, tg: 1.6, wk: .3, req: {lab: 2}, cap: true}
};
export const BORDER = ['farm', 'hab', 'rec', 'mine', 'cen', 'raf', 'eco', 'lab', 'pro', 'ars', 'cha', 'def', 'gov'];

export const PROJ = {
  recy: {n: 'Recyclage industriel', d: '−25 % de pollution industrielle et −30 % de prélèvement sur les gisements.', base: {M: 1000, E: 800, C: 250}, t: 3000, req: {b: {mine: 4}}},
  bios: {n: 'Restauration de la biosphère', d: '+30 % de capacité écologique.', base: {M: 1400, E: 1400, C: 500}, t: 4800, req: {b: {eco: 3}}},
  plan: {n: 'Bureau de planification', d: 'Un second chantier simultané sur cette planète.', base: {M: 1200, E: 900, C: 300}, t: 3600, req: {b: {lab: 3}}},
  deep: {n: 'Forage profond', d: '+25 % de métal sur cette planète.', base: {M: 1500, E: 1000, C: 300}, t: 3600, req: {b: {mine: 5}}},
  grid: {n: 'Réseau de fusion', d: '+25 % d’énergie sur cette planète.', base: {M: 1500, E: 800, C: 500}, t: 3600, req: {b: {cen: 5}}},
  lens: {n: 'Lentilles cristallines', d: '+25 % de cristaux sur cette planète.', base: {M: 1800, E: 1200, C: 600}, t: 4200, req: {b: {raf: 4}}},
  univ: {n: 'Grande Université', d: '+30 % de science sur cette planète.', base: {M: 2500, E: 2000, C: 1200}, t: 5400, req: {b: {lab: 5}}},
  arc: {n: 'Arcologies', d: '+3 M d’habitants maximum.', base: {M: 3000, E: 2000, C: 800}, t: 5400, req: {b: {hab: 6}}},
  terra: {n: 'Terraformation', d: '+15 % d’habitabilité (croissance et population).', base: {M: 2500, E: 2500, C: 1000}, t: 7200, req: {t: {bio: 2}}},
  elev: {n: 'Ascenseur orbital', d: '−20 % sur le coût des vaisseaux construits ici.', base: {M: 3000, E: 1500, C: 1000}, t: 5400, req: {b: {cha: 3}}},
  aegis: {n: 'Égide planétaire', d: '+50 % de bouclier orbital.', base: {M: 2000, E: 3000, C: 1500}, t: 5400, req: {b: {def: 3}}},
  // mégastructures de fin de partie : elles demandent des noyaux exotiques, arrachés aux menaces communes
  nexus: {n: 'Nexus quantique', d: 'Mégastructure : +35 % de métal, d’énergie et de cristaux sur cette planète.', base: {M: 9000, E: 9000, C: 6000, X: 40}, t: 10800, req: {b: {lab: 6}}, mega: true},
  bastion: {n: 'Bastion stellaire', d: 'Mégastructure : +6 tourelles possibles, tourelles 50 % plus puissantes ici.', base: {M: 8000, E: 6000, C: 4000, X: 30}, t: 9000, req: {b: {def: 4}}, mega: true},
  gate: {n: 'Porte de saut', d: 'Mégastructure : les flottes parties d’ici voyagent deux fois plus vite et 50 % plus loin.', base: {M: 10000, E: 12000, C: 6000, X: 50}, t: 12600, req: {b: {pro: 5}}, mega: true},
  ark: {n: 'Arche génétique', d: 'Mégastructure : +4 M d’habitants maximum et +25 % de vivres ici.', base: {M: 7000, E: 7000, C: 5000, X: 35}, t: 9000, req: {b: {hab: 8}}, mega: true}
};

export const TECH = {
  pro: {n: 'Propulsion', d: 'Niveau 1 : quitter votre monde. Chaque niveau : +35 de portée, +15 % de vitesse.', bld: 'pro', base: {S: 40, M: 200, E: 200}, g: 1.9, t: 600},
  ind: {n: 'Industrie', d: '+8 % de production de métal, énergie et cristaux.', bld: 'lab', base: {S: 80, M: 250, E: 150}, g: 1.8, t: 800},
  bio: {n: 'Biologie', d: 'Coloniser des mondes plus hostiles (désert, glace, astéroïdes → volcans, toxiques → géantes). +10 % de population.', bld: 'lab', base: {S: 120, M: 200, E: 200, C: 80}, g: 2, t: 1200},
  adm: {n: 'Administration', d: '+1 colonie gérable par niveau.', bld: 'lab', base: {S: 150, M: 400, E: 300, C: 100}, g: 2, t: 1500},
  arm: {n: 'Armement', d: '+10 % de dégâts. Débloque frégates (1), missiles (2, avec Propulsion 2), croiseurs (3), cuirassés (5).', bld: 'ars', base: {S: 100, M: 300, C: 100}, g: 1.9, t: 900},
  bli: {n: 'Blindage', d: '+10 % de coque et de boucliers. Requis pour les coques lourdes.', bld: 'ars', base: {S: 100, M: 300, E: 100, C: 50}, g: 1.9, t: 900},
  log: {n: 'Logistique', d: 'Chaque niveau ajoute une place à la file d’attente des constructions de chaque planète (un ordre en attente est payé à son démarrage).', bld: 'lab', base: {S: 30, M: 150, E: 120}, g: 1.75, t: 400}
};

export const SHIP = {
  son: {n: 'Sonde', d: 'Révèle les forces d’une zone ou d’une planète.', cargo: 15, atk: 0, hp: 2, spd: 2.2, cost: {M: 50, E: 50, C: 20}, t: 60, up: 0, cha: 1, req: {pro: 1}},
  col: {n: 'Vaisseau colonial', d: 'Fonde une colonie sur une planète libre.', cargo: 300, atk: 0, hp: 30, spd: .7, cost: {M: 500, E: 500, C: 120}, t: 900, up: 0, cha: 1, req: {pro: 1}},
  chs: {n: 'Chasseur', d: 'Léger et bon marché.', cargo: 25, atk: 4, hp: 10, spd: 1.3, cost: {M: 120, E: 40}, t: 120, up: 1, cha: 1, req: {}},
  fre: {n: 'Frégate', d: 'Polyvalente.', cargo: 120, atk: 12, hp: 40, spd: 1.1, cost: {M: 400, E: 150, C: 60}, t: 300, up: 3, cha: 2, req: {arm: 1}},
  cro: {n: 'Croiseur', d: 'Lourd, résistant.', cargo: 350, atk: 35, hp: 130, spd: .9, cost: {M: 1200, E: 500, C: 250}, t: 800, up: 8, cha: 3, req: {arm: 3, bli: 2}},
  msl: {n: 'Missile', d: 'Frappe unique sur une planète, une station ou une zone : énormes dégâts, ne revient pas. Plus puissant et plus loin avec l’Armement et la Propulsion.', cargo: 0, atk: 0, hp: 1, spd: 3.2, cost: {M: 500, E: 300, C: 120}, t: 420, up: 0, cha: 2, req: {arm: 2, pro: 2}},
  cui: {n: 'Cuirassé', d: 'Brise les boucliers (dégâts ×3).', cargo: 900, atk: 100, hp: 420, spd: .8, cost: {M: 3500, E: 1500, C: 900}, t: 2000, up: 20, cha: 4, req: {arm: 5, bli: 4}}
};
export const SK = Object.keys(SHIP);
export const MIL = ['chs', 'fre', 'cro', 'cui'];
// missile : débloqué par Armement 2 et Propulsion 2 ; chaque niveau au-delà le rend plus destructeur (Armement) et plus lointain (Propulsion)
export const MISSILE = {dmg: 900, perArm: .3, perPro: .12, rng: 1.5};

export const ZT = [
  {tier: 1, n: 'Champ de débris', d: 'Des épaves dérivent, surveillées par quelques drones pirates.', g: {chs: 4}, loot: {M: 700, E: 300, C: 120}, tech: .03, art: .02, col: '#5fe39a'},
  {tier: 2, n: 'Repaire pirate', d: 'Une base pirate cachée dans un nuage de poussière.', g: {chs: 12, fre: 3}, loot: {M: 1800, E: 900, C: 450}, tech: .06, art: .05, col: '#f2d14a'},
  {tier: 3, n: 'Épave de vaisseau-monde', d: 'La carcasse d’un vaisseau colossal, encore défendue par ses automates.', g: {fre: 12, cro: 3}, loot: {M: 4500, E: 2500, C: 1600}, tech: .12, art: .1, col: '#ff9a3d'},
  {tier: 4, n: 'Faille dimensionnelle', d: 'Une déchirure de l’espace d’où surgissent des entités hostiles.', g: {cro: 12, cui: 3}, loot: {M: 11000, E: 6500, C: 4500}, tech: .2, art: .2, col: '#ff4d6a'},
  {tier: 5, n: 'Nid du Léviathan', d: 'Le repaire d’une créature cosmique et de sa progéniture.', g: {cro: 25, cui: 12}, loot: {M: 30000, E: 16000, C: 12000}, tech: .35, art: .4, col: '#c86bff'},
  // menace commune : trop forte pour un seul empire, elle ravage les mondes voisins tant qu'on ne l'abat pas ensemble
  {tier: 6, n: 'Dévoreur d’étoiles', d: 'Une entité colossale qui ravage les mondes voisins. Aucun empire ne l’abattra seul : lancez un raid commun.', g: {cro: 70, cui: 40}, loot: {M: 60000, E: 40000, C: 30000, X: 120}, tech: .5, art: .6, col: '#ff3df0', group: true}
];

export const ARTS = {
  forge: {n: 'Cœur de forge', d: '+5 % de métal', k: 'M', v: .05},
  sun: {n: 'Éclat solaire', d: '+5 % d’énergie', k: 'E', v: .05},
  prism: {n: 'Prisme de Kessar', d: '+5 % de cristaux', k: 'C', v: .05},
  codex: {n: 'Codex oublié', d: '+8 % de science', k: 'S', v: .08},
  compass: {n: 'Boussole des Anciens', d: '+8 % de vitesse des flottes', k: 'spd', v: .08},
  chart: {n: 'Carte des abîmes', d: '+10 % de portée', k: 'rng', v: .1},
  gene: {n: 'Mémoire génétique', d: '+10 % de croissance', k: 'grow', v: .1},
  seed: {n: 'Graine de monde', d: '+5 % de population maximale', k: 'pop', v: .05},
  blade: {n: 'Lame-étoile', d: '+5 % de dégâts', k: 'atk', v: .05},
  aegis: {n: 'Fragment d’Égide', d: '+5 % de coque et boucliers', k: 'hp', v: .05},
  seal: {n: 'Sceau impérial', d: '+1 colonie gérable', k: 'cap', v: 1},
  ghost: {n: 'Moteur fantôme', d: '−8 % de temps de construction des vaisseaux', k: 'yard', v: .08}
};

export const DOCS = {
  ind: {n: 'Industrielle', d: '+15 % de métal, d’énergie et de cristaux'},
  sci: {n: 'Savante', d: '+20 % de science'},
  mil: {n: 'Militaire', d: '+10 % de dégâts, vaisseaux −10 %'},
  exp: {n: 'Exploratrice', d: '+20 % de portée et de vitesse'}
};

export const AIS = [
  {id: 'a1', name: 'Hégémonie de Varkos', color: '#ff5a5f'},
  {id: 'a2', name: 'Consortium Lyrane', color: '#ffb02e'},
  {id: 'a3', name: 'Essaim d’Ixtar', color: '#9d8bff'},
  {id: 'a4', name: 'Théocratie Solenne', color: '#4fe39a'},
  {id: 'a5', name: 'Ligue de Moraq', color: '#ff7f3f'},
  {id: 'a6', name: 'Collectif Nébra', color: '#4fd6d0'},
  {id: 'a7', name: 'Dynastie Aurel', color: '#e8d66a'},
  {id: 'a8', name: 'Clans de Kharn', color: '#e06aa8'},
  {id: 'a9', name: 'Archontes de Velis', color: '#7ec8ff'},
  {id: 'a10', name: 'Marée de Qorrh', color: '#b5e655'}
];
// pseudos portés par les empires IA : elles se présentent comme des joueurs
export const PSEUDOS = ['Kaelith', 'xVortex', 'Nyra_77', 'GalacticDad', 'Orbitalis', 'Mr.Nova', 'Zephyrine', 'Tchoupi42', 'Draknar', 'SpaceLlama', 'Ilyana', 'Kronos_fr', 'Belzebuth', 'Morgane', 'ZeroGravity', 'Pixelord', 'Arkadia', 'LeBaronRouge', 'Soren', 'Mireille_K', 'Vandal', 'Cassiopee', 'ToxicPanda', 'Elowen', 'RoiDesRats', 'Quasar', 'Nebulix', 'Hyperion', 'Lunaria', 'Captain_Flan'];
// niveaux de difficulté des empires IA
// eco : production ; think : secondes d'univers entre deux décisions ; aggr : envie de guerre ; war : supériorité militaire exigée avant d'attaquer
export const AI_LEVELS = {
// think : secondes réelles entre deux décisions pendant une session ; sessions : nombre de connexions par jour réel (une IA joue comme un humain : par sessions, pas en continu)
  easy: {n: 'Facile', d: 'Joue deux fois par jour, se développe lentement et attaque rarement.', eco: .85, think: 600, aggr: .5, war: 2.2, sessions: 2},
  normal: {n: 'Normal', d: 'Joue quatre fois par jour, comme un joueur régulier.', eco: 1, think: 300, aggr: 1, war: 1.5, sessions: 4},
  hard: {n: 'Difficile', d: 'Joue six fois par jour, décide vite et saisit ses chances.', eco: 1.15, think: 180, aggr: 1.4, war: 1.2, sessions: 6},
  brutal: {n: 'Impitoyable', d: 'Presque toujours connectée, une guerre quasi permanente.', eco: 1.35, think: 90, aggr: 1.9, war: 1.05, sessions: 10}
};
export const AI_MAX = {large: 10, medium: 6, small: 4};
// délai réel avant de pouvoir lancer un nouvel assaut contre le même empire (en secondes réelles, selon la vitesse de l'univers)
export const ATK_CD = {1: 3600, 3: 1800, 10: 600};
// projets d'alliance : financés à deux, actifs tant que l'alliance tient
export const APROJ = {
  route: {n: 'Route commerciale', d: 'Un couloir marchand relie vos deux empires : +6 % de métal, d’énergie et de cristaux pour chacun (jusqu’à +18 % avec plusieurs routes).', cost: {M: 24000, E: 18000, C: 9000}},
  rad1: {n: 'Réseau de veille partagé', d: 'Vos stations mutualisent leurs relevés : chacun voit les flottes présentes dans la zone de supervision de l’autre.', cost: {M: 3000, E: 2500, C: 1200}},
  rad2: {n: 'Liaison tactique intégrée', req: 'rad1', d: 'Vous voyez toutes les flottes de votre allié où qu’elles soient et ce qu’elles font, et vous êtes prévenu dès qu’une menace entre sur son territoire.', cost: {M: 16000, E: 14000, C: 8000}},
  accel: {n: 'Accélérateur de particules', d: 'Un anneau propulse les flottes entre vos deux territoires : vitesse ×2,5 et portée ×1,5 pour tout trajet d’une planète de l’un vers une planète de l’autre.', cost: {M: 40000, E: 45000, C: 20000}}
};
// extraction manuelle : trois améliorations d'empire, presque gratuites au début, exponentielles ensuite
// cadence : un coup de pioche récupéré toutes les 5 s au départ, 1 s au maximum (niveau 10, très cher)
// zones de supervision : une colonie supervise son système ; une station en revendique un sans le coloniser
// vaisseau colonial : il emporte des colons de la planète de départ et des matériaux, la colonie démarre avec une petite ville
export const COLONY = {pop: .3, keep: .25, cost: {M: 250, E: 120, C: 40}, b: {hab: 1, farm: 1, rec: 1}};
// une station spatiale par système : lente et chère à envoyer, elle étend la zone et taxe les colonies des autres dans son système
export const STATION = {n: 'Station de supervision', cost: {M: 2500, E: 1200, C: 900}, spd: .2, reach: 120, R: 46, tax: .2, taxLv: [.1, .2, .3], guns: 6, atk: 8, hp: 60, scout: 2 * 3600};
export const MIS_N = {pill: 'Pillage', missile: 'Missile', col: 'Colonisation', atk: 'Assaut', pve: 'Expédition PvE', scout: 'Reconnaissance', move: 'Transfert', mine: 'Expédition minière', ret: 'Retour', raid: 'Raid commun', sup: 'Station de supervision', int: 'Interception', gar: 'Garnison de station', pos: 'En position'};
// tutelle : délai minimal avant de pouvoir se rebeller (temps réel) et sursaut des rebelles
export const VASSAL = {rebelWait: 2 * 3600, boost: 10 * 60, boostK: 2, tax: .2, rage: 'Rage de reconquête'};
export const MINE_UP = {
  cd: {n: 'Cadence d’extraction', d: 'Vos équipes récupèrent plus vite : un coup de pioche toutes les {v}.', max: 10, v: L => Math.max(1, 5 * Math.pow(.85, L)), cost: L => ({M: Math.round(40 * Math.pow(2.3, L)), E: Math.round(25 * Math.pow(2.3, L))})},
  yld: {n: 'Outils d’extraction', d: 'Chaque coup rapporte davantage : rendement {v}.', max: 12, v: L => 1 + .25 * L, cost: L => ({M: Math.round(60 * Math.pow(2, L)), C: Math.round(10 * Math.pow(2, L))})},
  cap: {n: 'Équipes d’extraction', d: 'Plus de coups en réserve par planète : {v} de base, plus un par tranche de 2 M d’habitants (10 au plus).', max: 15, v: L => 10 + 4 * L, cost: L => ({M: Math.round(30 * Math.pow(1.9, L)), E: Math.round(20 * Math.pow(1.9, L))})}
};
// tourelles de défense : construites à l'unité, améliorées par niveau (le niveau maximum suit la Défense orbitale)
export const TUR = {n: 'Tourelle', d: 'Tire sur les flottes qui attaquent la planète et encaisse une partie des coups.', cost: {M: 150, E: 60, C: 25}, t: 120, atk: 10, hp: 40,
  max: p => 3 + 2 * (p.b.def || 0) + (p.proj && p.proj.bastion ? 6 : 0), lvlMax: p => 1 + (p.b.def || 0), up: L => ({M: Math.round(400 * Math.pow(1.7, L)), E: Math.round(300 * Math.pow(1.7, L)), C: Math.round(120 * Math.pow(1.7, L))}), upT: L => Math.round(300 * Math.pow(1.5, L)), k: L => 1 + .3 * L};
// imprévus du voyage spatial : une chance par heure de trajet, plus d'embuscades vers le cœur dangereux de la galaxie
export const TRAVEL = {rate: .3, ev: [
  {k: 'ambush', w: 30, n: 'Embuscade pirate'}, {k: 'beacon', w: 16, n: 'Balise abandonnée'}, {k: 'wreck', w: 14, n: 'Épave à la dérive'},
  {k: 'storm', w: 12, n: 'Tempête ionique'}, {k: 'worm', w: 8, n: 'Couloir gravitationnel'}, {k: 'comet', w: 10, n: 'Comète cristalline'},
  {k: 'distress', w: 10, n: 'Signal de détresse'}]};
// pillards de l'espace : l'empire qui écrase le classement attire des raids PvE, d'autant plus violents que l'écart est grand
export const PILLAGE = {gap: 2, max: 5, check: 30 * 60, cd: 12 * 3600, base: .3, loot: .08, minPl: 5, minScore: 1500};
// batailles dans la durée : une manche toutes les 30 s d'univers. Chaque type de vaisseau a sa cadence (tirs par manche), sa précision,
// son esquive (les petits vaisseaux sont durs à toucher) et ses cibles préférées. scale règle la durée des batailles (≈ 20 à 40 manches).
// turArmor : les tourelles et batteries sont blindées
// retreatLv : niveau d'Arsenal qui débloque le repli automatique (sans lui, une flotte se bat jusqu'au bout ou jusqu'au repli ordonné)
export const BATTLE = {round: 30, approach: 1, bomb: 1, maxRounds: 80, retreat: .7, retreatLv: 3, scale: .3, turArmor: 1.6};
export const COMBAT = {
  chs: {rate: 3, acc: .55, eva: .42, pref: ['chs', 'fre', 'cro', 'cui']},
  fre: {rate: 2, acc: .68, eva: .26, pref: ['chs', 'fre', 'cro', 'cui']},
  cro: {rate: 2, acc: .7, eva: .12, pref: ['fre', 'cro', 'cui', 'chs']},
  cui: {rate: 1, acc: .62, eva: .05, pierce: 3, pref: ['cui', 'cro', 'tur', 'fre', 'chs']},
  tur: {rate: 2, acc: .72, eva: 0, pref: ['cui', 'cro', 'fre', 'chs']},
  def: {rate: 2, acc: .78, eva: 0, pref: ['cro', 'cui', 'fre', 'chs']},
  son: {eva: .5}, col: {eva: .05}, msl: {eva: .6}
};
export const EMBLEMS = 16; // icons/emblem-1..16.png, pictogrammes blancs teintés à la couleur de l'empire
export const PCOLORS = ['#3ad1ff', '#ff7ad9', '#f2f4ff', '#c6ff4a', '#7aa7ff', '#8af5d0', '#ff9e8a', '#ffd9f0'];

export const SYL1 = ['Ka', 'Vel', 'Or', 'Tha', 'Zen', 'Ix', 'Mor', 'Ae', 'Ryn', 'Sol', 'Qua', 'Dra', 'Ny', 'Ce', 'Lu', 'Bar', 'Es', 'Ul', 'Tor', 'Vey', 'Sa', 'Ki', 'Nor', 'Hel', 'Pyr', 'Gal', 'Xe', 'Ob', 'Ira', 'Mi', 'Ven', 'Ast', 'Cor', 'Del', 'Fen', 'Ith'];
export const SYL2 = ['ion', 'ara', 'is', 'os', 'eth', 'un', 'ix', 'ora', 'ane', 'ys', 'ar', 'el', 'on', 'ea', 'ul', 'em', 'ia', 'or', 'aris', 'enne'];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

// Charge écologique de chaque bâtiment par niveau (pollution, prélèvements)
export const LOAD = {mine: .6, raf: .6, cen: .45, ars: .3, cha: .3, pro: .2, def: .1, lab: .1, gov: .1, hab: 0, eco: 0};
export const CAP_MOVE = {M: 1500, E: 1500, C: 600};

// tailles de galaxie : grande = monde persistant pour beaucoup de joueurs (quelques mois) ; petite = 4 joueurs, une soirée
export const GSIZES = {
  large: {n: 'Grande', d: 'Monde persistant : 260 systèmes, 8 IA, sur plusieurs mois.', sys: 260, R: 430, zones: 40, ais: 8},
  medium: {n: 'Moyenne', d: 'Une cinquantaine de systèmes, 4 IA, sur quelques semaines.', sys: 50, R: 175, zones: 12, ais: 4},
  small: {n: 'Petite', d: 'Une vingtaine de systèmes, 2 IA : une partie rapide.', sys: 20, R: 110, zones: 5, ais: 2}
};
