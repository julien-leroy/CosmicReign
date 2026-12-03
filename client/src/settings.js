// ===== Réglages du joueur (stockés dans ce navigateur) : qualité graphique =====
// Trois niveaux. Chacun fixe la résolution de rendu, la quantité d'étoiles et de brumes de la galaxie,
// la finesse du globe, la végétation et le nombre d'habitants affichés, et les modèles chargés.
export const QUALS = {
  low: {n: 'Économie', d: 'Pour les téléphones modestes et les longues sessions sur batterie : résolution réduite, galaxie allégée, sans ciel de nébuleuse ni végétation.',
    dprMax: 1, dprMin: .6, stars: .35, fog: .35, fogRes: 256, spriteRes: 64, det: 34, flora: 0, people: 120, far: .4, aa: false, fx: 0, sky: 0},
  medium: {n: 'Équilibrée', d: 'Le bon compromis : galaxie riche, végétation clairsemée, résolution adaptée en continu à votre appareil.',
    dprMax: 1.5, dprMin: .75, stars: .7, fog: .7, fogRes: 512, spriteRes: 128, det: 46, flora: .7, people: 300, far: .75, aa: true, fx: .5, sky: 4},
  high: {n: 'Splendeur', d: 'Tout au maximum : pleine résolution, brumes galactiques nettes et détaillées, nuages animés, orages et aurores, forêts denses, foule complète.',
    dprMax: 2.5, dprMin: 1.25, stars: 1.7, fog: 1.4, fogRes: 1024, spriteRes: 256, det: 64, flora: 2.4, people: 600, far: 1.3, aa: true, fx: 1, sky: 8}
};
const KEY = 'cr-settings';
export const phone = () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 900px), (pointer: coarse)').matches;
export const SET = (() => {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  if (!QUALS[s.quality]) s.quality = 'high'; // Splendeur par défaut, sur tous les appareils
  return s;
})();
export const Q = () => QUALS[SET.quality] || QUALS.medium;
export function saveSettings(patch) {
  Object.assign(SET, patch); try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) {}
  if (patch.quality && typeof dispatchEvent !== 'undefined') dispatchEvent(new Event('cr-quality'));
}
