/* 12/28: a field phone sends only the lists a person just changed (FIELDGUARD); a photo or a claim note made with no signal was sent long after the tap, kept back, and
   called saved. The page's own code of the two lists is run against that rule: tap, no signal, signal back after a minute. node test_SIGNALLISTS_fn.mjs <repo folder> */
import fs from 'fs'; import path from 'path';
const T = fs.readFileSync(path.join(process.argv[2] || process.cwd(), 'index.html'), 'utf8'); let bad = 0; const ok = (c, w, x) => { if (!c) bad++; console.log((c ? '  ok ' : '  FAIL ') + w + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const cut = (a, b) => { const i = T.indexOf(a), j = T.indexOf(b, i); if (i < 0 || j < 0) throw new Error('not found: ' + a); return T.slice(i, j); };
async function run(name, src, make, rec, tapAgo) {
  const key = 'gc_test_' + name; let clock = 1e12, sig = false; const cloud = {}, dirty = {}, idb = {}, timers = []; const FG = { lastInput: clock - tapAgo, person: k => { dirty[k] = clock; } };
  const window = { __gcFG: FG, fetch: (u, o) => { if (!sig) return Promise.reject(new Error('no signal')); const R = v => Promise.resolve({ ok: true, status: 200, json: async () => v });
    if (!o || o.method !== 'POST') return R(cloud[key] ? [{ value: cloud[key], updated_at: 'x' + cloud[key].length }] : []);
    const b = JSON.parse(o.body); if (clock - FG.lastInput < 3000) dirty[b.key] = clock; if (!dirty[b.key]) return R(null); /* kept back, "saved" */ cloud[b.key] = b.value; delete dirty[b.key]; return R(null); } };
  const D = class extends Date { constructor(...a) { a.length ? super(...a) : super(clock); } static now() { return clock; } };
  const env = { window, Date: D, later: (f, ms) => { const t = { at: clock + (ms || 0), f }; timers.push(t); return t; }, clearTimeout: t => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); }, online: () => sig, ready: () => true, creds: () => ({ u: 'http://x', k: 'k' }), DEMO: false,
    nowIso: () => new Date(clock).toISOString(), s: v => v == null ? '' : String(v), arr: v => Array.isArray(v) ? v : [], emit: () => {}, clean: r => r, hdr: () => ({}), tomb: () => false, stamp: r => (r && r.updatedAt) || '', stampOf: r => (r && r.updatedAt) || '', mergeClaim: (a, b) => (b.updatedAt || '') > (a.updatedAt || '') ? b : a,
    mergeClaims: (c, l) => { const m = {}; [...(c || []), ...l].forEach(r => { m[r.id] = r; }); return Object.values(m); }, mergeLists: (l, c) => { const m = {}; [...(c || []), ...l].forEach(r => { m[r.id] = r; }); return Object.values(m); }, myKey: () => 'me',
    iget: async (a, b) => b === undefined ? idb[a] : null, iput: async () => true, iputMany: async () => true, iall: async () => [] };
  const L = new Function(...Object.keys(env), src + '\nreturn ' + make + ';')(...Object.values(env)); await (L.load && L.load()); const spin = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setImmediate(r)); };
  const tick = async ms => { const end = clock + ms; for (;;) { await spin(); const n = timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at)[0]; if (!n) break; timers.splice(timers.indexOf(n), 1); clock = Math.max(clock, n.at); n.f(); } clock = end; await spin(); };
  (L.save || L.put)(rec); await tick(60000); const before = !!cloud[key]; sig = true; await tick(130000); return { before, up: !!(cloud[key] && cloud[key].some(r => r.id === rec.id)), dirty: L.dirty, err: L.err };
}
const PHS = cut('function SyncList(key, store){', 'var PH = SyncList('), CLS = cut('function Synced(', 'var CL = Synced(');
let r = await run('ph', PHS, "SyncList('gc_test_ph', 'recs')", { id: 'a', byKey: 'me' }, 500); ok(!r.before && r.up, 'a photo saved with no signal is in the company once the signal is back', r);
r = await run('cl', CLS, "Synced('gc_test_cl', 'claims')", { id: 'c' }, 500); ok(!r.before && r.up, 'a claim changed with no signal is in the company once the signal is back', r);
r = await run('cl', CLS, "Synced('gc_test_cl', 'claims')", { id: 'c' }, 600000); ok(!r.up, 'what the page changed by itself (no tap for ten minutes) still stays on the phone', r);
console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
