// Réglages des modèles 3D faits dans l'atelier (page labo) : rotation sur les trois axes, échelle, note.
// Gardés dans le navigateur et appliqués au manifeste au chargement, jusqu'à ce qu'ils soient reportés dans manifest.json.
export const FIX_KEY = 'cr-model-fix';
export function loadFix() { try { return JSON.parse(localStorage.getItem(FIX_KEY) || '{}'); } catch (e) { return {}; } }
export function saveFix(f) { try { localStorage.setItem(FIX_KEY, JSON.stringify(f)); } catch (e) {} }
const isFile = v => typeof v === 'string' && /\.(glb|json)$/.test(v);
// toutes les entrées de modèle du manifeste, avec leur chemin (ex. « deco.houses.big.2 »)
export function listEntries(man) {
  const out = [];
  (function walk(v, path) {
    if (isFile(v)) { out.push({path, file: v, def: {file: v}}); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, path ? path + '.' + i : String(i))); return; }
    if (v && typeof v === 'object') {
      if (typeof v.file === 'string') { out.push({path, file: v.file, def: v}); return; }
      for (const k in v) walk(v[k], path ? path + '.' + k : k);
    }
  })(man, '');
  return out;
}
export const FIELDS = ['rotX', 'rotY', 'rotZ', 'scale'];
export function applyFix(man, fix = loadFix()) {
  for (const path in fix) {
    const seg = path.split('.'); let o = man;
    for (let i = 0; i < seg.length - 1 && o; i++) o = o[seg[i]];
    const k = seg[seg.length - 1]; if (!o || o[k] == null) continue;
    if (typeof o[k] === 'string') o[k] = {file: o[k]};
    const e = o[k], v = fix[path];
    for (const q of FIELDS) if (v[q] != null) { if (q === 'scale' ? v[q] === 1 : !v[q]) delete e[q]; else e[q] = v[q]; }
  }
  return man;
}
