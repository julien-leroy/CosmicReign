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
fs.cpSync(path.join(root, 'client', 'public', 'models'), path.join(root, 'artifact', 'models'), {recursive: true, filter: s => !/\.md$|example/.test(s)});
console.log('artifact/models copié');
