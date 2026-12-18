// patch PASCAL3D: the 🧊 3D model page (crm.grayco-cs.com/pascal3d/). Built by build.sh in a scratch folder (node_modules never
// live in the repo); only the built page and its hashed files are copied into ../pascal3d/ — vite never empties that folder.
// patch P3DELEC: Pascal Editor is no longer taken from npm. GrayCo owns a copy of its MIT source in vendor/pascal/ (NOTICE there
// names the upstream commit) and every "@pascal-app/…" import is resolved to that source (pascalSource below).
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { iconDataUri, CURSOR_URI } from './src/icons.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const shim = (f) => path.join(HERE, 'src/shims', f);
const VENDOR = path.join(HERE, 'vendor/pascal/packages');
const PASCAL_RX = /[\\/](@pascal-app|vendor[\\/]pascal)[\\/]/;

/* patch P3DELEC: "@pascal-app/<pkg>[/<sub>]" → GrayCo's vendored source. Each package's own "exports" map says which file a subpath
   is; a published build path (./dist/x.js) is the same file in src (src/x.ts / .tsx / x/index.ts). @pascal-app/lingo (a separate
   tiny npm package, not in Pascal's repo) still comes from npm. */
const VENDORED = ['core', 'viewer', 'editor', 'nodes', 'geometry-script', 'ifc-converter'];
function pascalSource() {
  const maps = {};
  for (const p of VENDORED) { try { maps[p] = JSON.parse(fs.readFileSync(path.join(VENDOR, p, 'package.json'), 'utf8')).exports || {}; } catch (e) { maps[p] = {}; } }
  const pick = (e) => (typeof e === 'string' ? e : e && (e.import || e.style || e.default));
  function srcFile(pkg, rel) {
    const base = path.join(VENDOR, pkg, rel.replace(/^\.\/dist\//, './src/').replace(/\.d\.ts$/, '').replace(/\.js$/, ''));
    for (const c of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) { try { if (fs.statSync(c).isFile()) return c; } catch (e) { /* next */ } }
    return null;
  }
  const SANDBOX = '\0p3d-geometry-sandbox';
  return {
    name: 'grayco-pascal-source',
    enforce: 'pre',
    /* Pascal's own build bundles the geometry-script compile worker into a string module (scripts/build-sandbox.ts, Bun);
       here the same is done with the bundler vite already uses, from the vendored source */
    async load(id) {
      if (id !== SANDBOX) return null;
      const { build } = await import('rolldown');
      const out = await build({ input: path.join(VENDOR, 'geometry-script/src/sandbox-worker.ts'), platform: 'browser', write: false,
        plugins: [pascalSource(), localOnly()], transform: { define: { 'process.env.NODE_ENV': '"production"', 'import.meta': '{}' } },
        output: { format: 'iife', minify: true, codeSplitting: false } });
      const code = out.output[0].code;
      return 'export const sandboxWorkerSource = ' + JSON.stringify(code) + ';';
    },
    resolveId(id) {
      if (id === '@pascal-app/geometry-script/sandbox') return SANDBOX;
      const m = /^@pascal-app\/([a-z-]+)(\/.*)?$/.exec(id); if (!m || !maps[m[1]]) return null;
      const sub = '.' + (m[2] || ''); const e = pick(maps[m[1]][sub]);
      const f = e ? srcFile(m[1], e) : srcFile(m[1], './src' + (m[2] || '/index'));
      if (!f) throw new Error('vendored Pascal: no file for ' + id);
      return f;
    },
  };
}

/* Pascal's own UI icons (/icons/*.webp, /cursor.svg) are not licensed for us to copy (Pascal's ASSETS.md). Each fixed icon path in
   Pascal's code is swapped at build time for a small drawing of our own (src/icons.mjs), so the page asks nobody for them. */
function ownIcons() {
  const rx = /(['"`])\/icons\/([A-Za-z0-9_.-]+?)\.(webp|svg|png)\1/g;
  return {
    name: 'grayco-own-icons',
    enforce: 'pre',
    transform(code, id) {
      if (!PASCAL_RX.test(id)) return null;
      if (code.indexOf('/icons/') < 0 && code.indexOf('/cursor.svg') < 0) return null;
      const out = code.replace(rx, (m, q, name) => q + iconDataUri(name) + q).replace(/(['"`])\/cursor\.svg\1/g, (m, q) => q + CURSOR_URI + q).replace(/url\('\/cursor\.svg'\)/g, "url('" + CURSOR_URI + "')");
      return out === code ? null : { code: out, map: null };
    },
  };
}

/* Local only: every address of Pascal's hosted services, its furniture storage and public CDNs written in Pascal's code points at a
   path on our own site instead (nothing is served there — the request, if one is ever made, stays on crm.grayco-cs.com). */
const REMOTE = [
  [/https:\/\/byrpxoiotywskoojsrzd\.supabase\.co/g, '/pascal3d/none/pascal-storage'],
  [/https:\/\/(editor|cdn)\.pascal\.app/g, '/pascal3d/none/pascal'],
  /* the Draco / Basis decoders three.js would take from Google's and jsDelivr's CDNs: build.sh copies three.js's own copies
     (MIT) to /pascal3d/decoders/ */
  [/https:\/\/www\.gstatic\.com\/draco\/versioned\/decoders\/[0-9.]+\//g, '/pascal3d/decoders/draco/'],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[0-9.]+\/examples\/jsm\/libs\/basis\//g, '/pascal3d/decoders/basis/'],
  [/https:\/\/cdn\.jsdelivr\.net\/npm\//g, '/pascal3d/none/cdn/'],
  [/https:\/\/www\.gstatic\.com\/draco\//g, '/pascal3d/none/draco/'],
  [/https:\/\/api2?\.iconify\.design/g, '/pascal3d/none/iconify'],
];
function localOnly() {
  return {
    name: 'grayco-local-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/[\\/]node_modules[\\/]/.test(id) && !PASCAL_RX.test(id)) return null;
      if (!/https:\/\//.test(code)) return null;
      let out = code; REMOTE.forEach(([rx, to]) => { out = out.replace(rx, to); });
      return out === code ? null : { code: out, map: null };
    },
  };
}

/* The small line icons Pascal's menus draw by name (lucide:…, mdi:…, ph:…, carbon:…) would be fetched one by one from
   api.iconify.design. Instead the ones Pascal's code names are picked out of the open-source icon sets at build time (lucide ISC,
   Material Design Icons Apache-2.0, Phosphor MIT, Carbon Apache-2.0) and shipped inside the page: virtual:p3d-icons. */
const ICON_SETS = ['lucide', 'mdi', 'ph', 'carbon'];
function offlineIcons() {
  const ID = 'virtual:p3d-icons', RID = '\0' + ID;
  function scan(dir, names) {
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules') scan(f, names); continue; }
      if (!/\.(m?js|tsx?|jsx)$/.test(e.name)) continue;
      const src = fs.readFileSync(f, 'utf8');
      const rx = new RegExp('\\b(' + ICON_SETS.join('|') + '):([a-z0-9]+(?:-[a-z0-9]+)*)', 'g');
      let m; while ((m = rx.exec(src))) names.add(m[1] + ':' + m[2]);
    }
  }
  return {
    name: 'grayco-offline-icons',
    resolveId(id) { return id === ID ? RID : null; },
    load(id) {
      if (id !== RID) return null;
      const nm = path.join(HERE, 'node_modules');
      const names = new Set();
      VENDORED.forEach((p) => scan(path.join(VENDOR, p, 'src'), names));
      scan(path.join(HERE, 'src'), names);
      const out = [];
      for (const pre of ICON_SETS) {
        const set = JSON.parse(fs.readFileSync(path.join(nm, '@iconify-json', pre, 'icons.json'), 'utf8'));
        const icons = {}, aliases = {};
        for (const n of names) {
          const [p, k] = n.split(':'); if (p !== pre) continue;
          if (set.icons[k]) icons[k] = set.icons[k];
          else if (set.aliases && set.aliases[k] && set.icons[set.aliases[k].parent]) { aliases[k] = set.aliases[k]; icons[set.aliases[k].parent] = set.icons[set.aliases[k].parent]; }
        }
        if (Object.keys(icons).length) out.push({ prefix: pre, icons, aliases, width: set.width, height: set.height });
      }
      return 'export default ' + JSON.stringify(out) + ';';
    },
  };
}

export default defineConfig({
  base: '/pascal3d/',
  plugins: [pascalSource(), offlineIcons(), ownIcons(), localOnly(), react(), tailwindcss()],
  worker: { plugins: () => [pascalSource(), localOnly()] },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    'process.env': '({})',
  },
  resolve: {
    alias: [
      { find: /^next\/image$/, replacement: shim('next-image.jsx') },
      { find: /^next\/dist\/shared\/lib\/image-config$/, replacement: shim('next-image-config.js') },
      { find: /^next\/dist\/shared\/lib\/image-config-context\.shared-runtime$/, replacement: shim('next-image-context.js') },
      { find: /^next\/dist\/shared\/lib\/match-remote-pattern$/, replacement: shim('next-match-remote.js') },
    ],
    dedupe: ['@iconify/react', 'react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei', 'zustand', '@pascal-app/core', '@pascal-app/viewer', '@pascal-app/editor', '@pascal-app/nodes'],
  },
  build: {
    outDir: process.env.P3D_OUT || 'dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
    chunkSizeWarningLimit: 20000,
    target: 'es2022',
  },
});
