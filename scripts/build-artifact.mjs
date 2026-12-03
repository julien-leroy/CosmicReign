// Génère artifact/ : la même version du jeu, autonome, avec les bibliothèques chargées depuis un CDN
// (sans serveur ni npm). C'est cette version qui est publiée en artifact sur claude.ai.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'artifact'), js = path.join(out, 'js');
fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(js, {recursive: true});
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js',
  'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/meshopt_decoder.js',
  'https://cdn.jsdelivr.net/npm/d3-delaunay@6.0.4/dist/d3-delaunay.min.js'
].map(u => `<script src="${u}"></script>`).join('\n');
let html = fs.readFileSync(path.join(root, 'client', 'play.html'), 'utf8');
html = html.replace('<!-- VENDOR -->', CDN).replace('src="/src/main.js"', 'src="js/main.js"');
fs.writeFileSync(path.join(out, 'index.html'), html);
for (const f of fs.readdirSync(path.join(root, 'client', 'src'))) {
  if (!f.endsWith('.js') || f === 'site.js') continue;
  const src = f === 'vendor.js' ? '// Version artifact : les bibliothèques viennent du CDN (voir index.html).\nexport {};\n' : fs.readFileSync(path.join(root, 'client', 'src', f), 'utf8');
  fs.writeFileSync(path.join(js, f), src);
}
console.log('artifact/ prêt :', fs.readdirSync(js).length, 'modules');
// modèles 3D (GLB) et manifeste
fs.mkdirSync(path.join(root, 'artifact', 'models'), {recursive: true});
// l'hébergement d'artifact ne sert pas le .glb : chaque modèle devient un glTF JSON autonome (données en base64)
const msrc = path.join(root, 'client', 'public', 'models'), mdst = path.join(root, 'artifact', 'models');
const glbToJson = buf => { const len = buf.readUInt32LE(12), j = JSON.parse(buf.slice(20, 20 + len).toString()); const bl = buf.readUInt32LE(20 + len), bin = buf.slice(28 + len, 28 + len + bl); if (j.buffers && j.buffers[0]) j.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64'); return JSON.stringify(j); };
(function walk(d) { for (const f of fs.readdirSync(path.join(msrc, d))) { const rel = path.join(d, f), full = path.join(msrc, rel); if (fs.statSync(full).isDirectory()) { fs.mkdirSync(path.join(mdst, rel), {recursive: true}); walk(rel); } else if (f.endsWith('.glb')) fs.writeFileSync(path.join(mdst, rel.replace(/\.glb$/, '.json')), glbToJson(fs.readFileSync(full))); } })('');
fs.writeFileSync(path.join(mdst, 'manifest.json'), fs.readFileSync(path.join(msrc, 'manifest.json'), 'utf8').replace(/\.glb"/g, '.json"'));
console.log('artifact/models copié');
// icônes (client/public/icons, importées par « npm run icons »)
{ const isrc = path.join(root, 'client', 'public', 'icons'), idst = path.join(root, 'artifact', 'icons'); fs.mkdirSync(idst, {recursive: true}); if (fs.existsSync(isrc)) for (const f of fs.readdirSync(isrc)) fs.copyFileSync(path.join(isrc, f), path.join(idst, f)); console.log('artifact/icons copié'); }
// ciel de nébuleuse (client/public/sky)
{ const ssrc = path.join(root, 'client', 'public', 'sky'), sdst = path.join(root, 'artifact', 'sky'); fs.mkdirSync(sdst, {recursive: true}); if (fs.existsSync(ssrc)) for (const f of fs.readdirSync(ssrc)) fs.copyFileSync(path.join(ssrc, f), path.join(sdst, f)); console.log('artifact/sky copié'); }
// musiques (client/public/audio)
{ const asrc = path.join(root, 'client', 'public', 'audio'), adst = path.join(root, 'artifact', 'audio'); fs.mkdirSync(adst, {recursive: true}); if (fs.existsSync(asrc)) for (const f of fs.readdirSync(asrc)) fs.copyFileSync(path.join(asrc, f), path.join(adst, f)); console.log('artifact/audio copié'); }
