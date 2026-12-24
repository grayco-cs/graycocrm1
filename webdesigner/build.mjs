// Builds webdesigner/dist : index.html + app.js + vendor.js next to dist/assets (textures, sky captures, fonts).
// Nothing is loaded from another site when the page runs.   node webdesigner/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
const here = path.dirname(fileURLToPath(import.meta.url));
const rd = (p) => fs.readFileSync(path.join(here, p), 'utf8');
const dist = path.join(here, 'dist');
fs.mkdirSync(dist, { recursive: true });
if (!fs.existsSync(path.join(dist, 'vendor.js')) || process.argv.includes('--vendor')) {
  await esbuild.build({ entryPoints: [path.join(here, 'src/vendor.js')], bundle: true, format: 'iife', globalName: 'GCV', minify: true, outfile: path.join(dist, 'vendor.js'), legalComments: 'inline' });
}
const order = ['util.js', 'tex.js', 'catalog.js', 'kit.js', 'models.js', 'props.js', 'kitchen.js', 'bath.js', 'outdoor.js', 'engine.js', 'photo.js', 'ui.js', 'main.js'];
const parts = ['"use strict";', 'const THREE = GCV.THREE;', rd('tiers.js'), rd('styles-local.js')];
const core = rd('src/photo-core.js');
parts.push(core, 'const PHOTO_CORE_SRC=' + JSON.stringify(core) + ';');
const b64 = (p) => fs.readFileSync(path.join(here, p)).toString('base64');
let thumbs = [];
const tdir = path.join(dist, 'assets/styles');
if (fs.existsSync(tdir)) thumbs = fs.readdirSync(tdir).filter((f) => /\.(jpg|webp)$/.test(f));
parts.push('const GC_THUMBS=' + JSON.stringify(thumbs) + ';');
for (const f of order) if (fs.existsSync(path.join(here, 'src', f))) parts.push('// ---- ' + f + '\n' + rd('src/' + f));
let js = '(function(){' + parts.join('\n') + '\n})();';
if (!process.argv.includes('--debug')) js = (await esbuild.transform(js, { minify: true, target: 'es2019' })).code;
fs.writeFileSync(path.join(dist, 'app.js'), js);
const font = (f) => 'url(data:font/woff2;base64,' + b64('fonts/' + f) + ') format("woff2")';
const fonts = '@font-face{font-family:"Archivo";src:' + font('archivo.woff2') + ';font-weight:100 900;font-stretch:62% 125%;font-display:swap}'
  + '@font-face{font-family:"IBM Plex Sans";src:' + font('plex-400.woff2') + ';font-weight:400;font-display:swap}'
  + '@font-face{font-family:"IBM Plex Sans";src:' + font('plex-600.woff2') + ';font-weight:600;font-display:swap}'
  + '@font-face{font-family:"IBM Plex Mono";src:' + font('mono-500.woff2') + ';font-weight:400 500;font-display:swap}';
const v = Date.now().toString(36);
const html = rd('src/index.html').replace('/*FONTS*/', () => fonts).replace('/*CSS*/', () => rd('src/style.css')).replace(/__V__/g, v);
fs.writeFileSync(path.join(dist, 'index.html'), html);
const size = (p) => (fs.statSync(path.join(dist, p)).size / 1048576).toFixed(2) + ' MB';
console.log('built dist: index.html', size('index.html'), '| app.js', size('app.js'), '| vendor.js', size('vendor.js'), '|', thumbs.length, 'style pictures');
