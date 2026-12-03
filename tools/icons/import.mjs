// Importe les icônes générées (Gemini, etc.) : assets-src/icons/*.png|jpg → client/public/icons/*.png
// - fond noir (ou blanc) sans transparence → converti en transparence, le pictogramme devient blanc pur (teinté par le jeu)
//   sauf les fichiers dont le nom commence par « emblem- » ou « portrait- » (couleurs gardées, seul le fond est retiré)
// - recadré sur le pictogramme, mis au carré, redimensionné en 128 px (256 px pour les emblèmes et portraits)
// - met à jour client/public/icons/manifest.json (le jeu n'utilise que les icônes listées)
// Usage : npm run icons
import fs from 'fs'; import path from 'path'; import {PNG} from 'pngjs'; import jpeg from 'jpeg-js';
const SRC = 'assets-src/icons', DST = 'client/public/icons';
fs.mkdirSync(DST, {recursive: true});
const read = f => { const b = fs.readFileSync(f); if (/\.jpe?g$/i.test(f)) { const j = jpeg.decode(b, {useTArray: true}); return {width: j.width, height: j.height, data: j.data}; } return PNG.sync.read(b); };
const files = fs.existsSync(SRC) ? fs.readdirSync(SRC).filter(f => /\.(png|jpe?g)$/i.test(f)) : [];
for (const f of files) {
  const name = f.replace(/\.(png|jpe?g)$/i, '').toLowerCase(), keepColor = /^portrait-/.test(name), S = /^(emblem|portrait)-/.test(name) ? 256 : 128;
  const im = read(path.join(SRC, f)), {width: w, height: h, data: d} = im;
  // fond : couleur moyenne des coins
  const corner = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([x, y]) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; });
  const hasAlpha = corner.some(c => c[3] < 250), bg = corner.reduce((a, c) => a.map((v, k) => v + c[k] / 4), [0, 0, 0, 0]), bgL = (bg[0] + bg[1] + bg[2]) / 3;
  const out = new Uint8ClampedArray(w * h * 4); let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], a0 = d[i * 4 + 3];
    let a = a0;
    if (!hasAlpha) { const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]) / 255; a = Math.min(255, Math.max(0, (dist - .08) / .5 * 255)); }
    if (keepColor) { out.set([r, g, b, a], i * 4); }
    else { const L = (r + g + b) / 3, v = bgL < 128 ? L : 255 - L; out.set([255, 255, 255, hasAlpha ? a0 : Math.min(a, v * 1.2)], i * 4); }
    if (out[i * 4 + 3] > 24) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) { console.log('vide, ignoré :', f); continue; }
  // carré centré avec 6 % de marge, réduction par moyenne de boîte
  const side = Math.max(x1 - x0, y1 - y0) * 1.12, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, png = new PNG({width: S, height: S}), k = side / S;
  for (let Y = 0; Y < S; Y++) for (let X = 0; X < S; X++) {
    let acc = [0, 0, 0, 0], n = 0; const sx = cx - side / 2 + X * k, sy = cy - side / 2 + Y * k;
    for (let yy = Math.floor(sy); yy < Math.ceil(sy + k); yy++) for (let xx = Math.floor(sx); xx < Math.ceil(sx + k); xx++) {
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) { n++; continue; } const i = (yy * w + xx) * 4, a = out[i + 3];
      acc[0] += out[i] * a; acc[1] += out[i + 1] * a; acc[2] += out[i + 2] * a; acc[3] += a; n++;
    }
    const o = (Y * S + X) * 4, A = acc[3] || 1; png.data[o] = acc[0] / A; png.data[o + 1] = acc[1] / A; png.data[o + 2] = acc[2] / A; png.data[o + 3] = acc[3] / Math.max(1, n);
  }
  fs.writeFileSync(path.join(DST, name + '.png'), PNG.sync.write(png)); console.log('✓', name + '.png');
}
const list = fs.readdirSync(DST).filter(f => f.endsWith('.png')).sort();
fs.writeFileSync(path.join(DST, 'manifest.json'), JSON.stringify(list, null, 1)); console.log(list.length, 'icônes dans le manifeste');
