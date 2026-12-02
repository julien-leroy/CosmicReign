// ===== Réglages du joueur (stockés dans ce navigateur) : qualité graphique =====
// Trois niveaux. Chacun fixe la résolution de rendu, la quantité d'étoiles et de brumes de la galaxie,
// la finesse du globe, la végétation et le nombre d'habitants affichés, et les modèles chargés.
export const QUALS = {
  low: {n: 'Économie', d: 'Pour les téléphones modestes et les longues sessions sur batterie : résolution réduite, galaxie allégée, pas de végétation.',
    dprMax: 1, dprMin: .6, stars: .35, fog: .35, fogRes: 128, spriteRes: 64, det: 34, flora: 0, people: 120, far: .4, aa: false},
  medium: {n: 'Équilibrée', d: 'Le bon compromis : galaxie riche, végétation clairsemée, résolution adaptée en continu à votre appareil.',
    dprMax: 1.5, dprMin: .75, stars: .7, fog: .7, fogRes: 256, spriteRes: 128, det: 46, flora: .55, people: 300, far: .75, aa: true},
  high: {n: 'Splendeur', d: 'Tout au maximum : pleine résolution, brumes galactiques détaillées, forêts denses, foule complète.',
    dprMax: 2, dprMin: 1, stars: 1.15, fog: 1.3, fogRes: 512, spriteRes: 256, det: 60, flora: 1, people: 500, far: 1, aa: true}
};
const KEY = 'cr-settings';
const phone = () => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 900px), (pointer: coarse)').matches;
export const SET = (() => {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  if (!QUALS[s.quality]) s.quality = phone() ? 'medium' : 'high';
  return s;
})();
export const Q = () => QUALS[SET.quality] || QUALS.medium;
export function saveSettings(patch) {
  Object.assign(SET, patch); try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) {}
  if (patch.quality && typeof dispatchEvent !== 'undefined') dispatchEvent(new Event('cr-quality'));
}
