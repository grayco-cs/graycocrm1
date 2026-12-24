// build_designpage.mjs — patch ATTICPLAN: packs planbuilder/js/designpage-view.js, PlanBuilder's 3D view and three.js into ONE plain script,
// planbuilder/vendor/designpage.js. PlanBuilder writes it into every customer design page (.html), so the page works by itself: in the closed
// box of the portal, from a file, with no internet. The looks-only product list (catalog-look.js) stands in for catalog.js and layers.js, so no
// price list, sku or vendor is ever inside. Needs esbuild only to build (it is not in this repo):
//   ESBUILD=<folder>/node_modules/esbuild node tools/build_designpage.mjs          after any of the files listed in its first line changes
//   node tools/build_designpage.mjs --check                                        is it in step with its sources? (no esbuild needed; exit 1 = not)
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), PB = path.join(ROOT, 'planbuilder'), OUT = path.join(PB, 'vendor/designpage.js');
const hash = files => { const h = crypto.createHash('sha256'); files.slice().sort().forEach(f => h.update(f + '\0').update(fs.readFileSync(path.join(PB, f)))); return h.digest('hex').slice(0, 16); };
if (process.argv.includes('--check')) {
  const m = fs.existsSync(OUT) && /^\/\* designpage (\w{16}) (\{.*?\}) \*\//.exec(fs.readFileSync(OUT, 'utf8').slice(0, 4000)), ok = m && (() => { try { return hash(JSON.parse(m[2]).from) === m[1]; } catch (e) { return false; } })();
  console.log(ok ? 'designpage.js is in step' : 'designpage.js is NOT in step: run node tools/build_designpage.mjs'); process.exit(ok ? 0 : 1);
}
const es = createRequire(import.meta.url)(process.env.ESBUILD || 'esbuild');
const EMPTY = 'export const StudioScene = class {}, EffectComposer = null, RenderPass = null, GTAOPass = null, OutputPass = null, UnrealBloomPass = null, exportCleanGLB = null;';
const plug = { name: 'gc', setup(b) {
  b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(PB, 'vendor/three.module.min.js') }));
  b.onResolve({ filter: /^three\/addons\/postprocessing\/|\/(studio3d|glbio)\.js$/ }, a => ({ path: a.path, namespace: 'none' }));
  b.onResolve({ filter: /^three\/addons\// }, a => ({ path: path.join(PB, 'vendor/addons', a.path.slice(13)) }));
  b.onResolve({ filter: /\/(catalog|layers)\.js$/ }, () => ({ path: path.join(PB, 'js/catalog-look.js') }));
  b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: EMPTY }));
} };
const r = await es.build({ entryPoints: [path.join(PB, 'js/designpage-view.js')], bundle: true, minify: true, format: 'iife', globalName: 'GCDesignPage', target: 'es2019', charset: 'ascii', legalComments: 'none', write: false, metafile: true, plugins: [plug], absWorkingDir: PB });
const from = Object.keys(r.metafile.inputs).filter(f => !f.startsWith('none:')).sort(), code = r.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--').trim();
fs.writeFileSync(OUT, '/* designpage ' + hash(from) + ' ' + JSON.stringify({ from }) + ' */\n/* three.js: MIT License, see THREE-LICENSE.txt */\n' + code + '\n');
console.log('designpage.js: ' + from.length + ' files, ' + Math.round(fs.statSync(OUT).size / 1024) + ' KB');
