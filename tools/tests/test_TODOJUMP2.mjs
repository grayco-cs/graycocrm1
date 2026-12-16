// test_TODOJUMP2.mjs <build-dir> — owner: "lagging back and forth here" on the To-Do (📥 Needs a job · 📬 Waiting on a reply ·
// 🔧 Owner setup · 📧 Receipts e-mailed in). Before patch TODOJUMP2 three add-ons each insisted their block sits RIGHT before the
// To-Do list (OWNERTODO's bar and receipts chip both "next sibling === the list", SENTLOG's chip "next sibling === the receipts chip"),
// so every 1.5-2 s one moved the others: the four blocks swapped places for ever (layout shifts, childList mutations every tick).
// Offline harness, made-up data, nothing written to the live cloud. Owner (admin) on a desk (1440 px) and a phone (390 px):
//   0. tools/patch_TODOJUMP2.py: the marker once, a second run says "already patched"
//   1. the four blocks are on the To-Do with their counts
//   2. ~20 s left alone: layout shift ≈ 0, no moves / re-renders of the four blocks, their order never changes, long tasks small
//   3. a count that really changes is drawn (one re-render), in the same place
// Usage: node tools/tests/test_TODOJUMP2.mjs <dir with index.html>   (GC_HARNESS = the offline harness_N.mjs)
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process'; import { pathToFileURL, fileURLToPath } from 'url';
const SP = '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs').href);
const { computer, signIn, sleep, cset, resetCloud, waitFor, onFn } = H;
const build = path.resolve(process.argv[2] || '.');
const IDLE = +(process.env.IDLE || 20000);
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };

/* 0 · the patch tool is idempotent */
{
  const here = path.dirname(fileURLToPath(import.meta.url)); const tool = path.join(here, '..', 'patch_TODOJUMP2.py');
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  const n = html.split('/* __GC_PATCH_TODOJUMP2__').length - 1;
  console.log('  (build: ' + (n ? 'TODOJUMP2' : 'before TODOJUMP2') + ')');
  ok(n === 1, 'the TODOJUMP2 marker is in index.html once', n);
  if (n && fs.existsSync(tool)) {
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'tj-')); fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
    let out = ''; try { out = execFileSync('python3', ['-B', tool, tmp], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || e); }
    ok(/already patched/i.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === html, 'a second run of tools/patch_TODOJUMP2.py says "already patched" and changes nothing', out.slice(0, 200));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/* made-up data */
const iso = d => new Date(Date.now() - d * 864e5).toISOString();
const FU = { waiting: 9, overdue: 8 };
function seed(){
  resetCloud();
  cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }]);
  cset('projects', Array.from({ length: 8 }, (_, i) => ({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Demo Client ' + i, status: 'Active', phase: 'In Progress', createdAt: iso(9) })));
  cset('expenses', Array.from({ length: 5 }, (_, i) => ({ id: 'EXC' + i, vendor: 'Demo Vendor ' + i, amt: 10 + i, date: iso(i).slice(0, 10), payMethod: 'Credit Card', source: 'cc import', status: 'approved' })));
  const rc = Array.from({ length: 4 }, (_, i) => ({ id: 'MM-r' + i, kind: 'receipt', subject: 'Demo receipt ' + i, from: 'demo' + i + '@example.test', fromName: 'Demo Store ' + i, at: iso(i), files: [] }));
  onFn('bid-inbox', ({ query }) => query.moneymail ? { ok: true, list: rc, done: {} } : { ok: true, items: [] });
  onFn('mail-sent', ({ query }) => query.op === 'followups' ? { ok: true, rows: [], counts: { waiting: FU.waiting, overdue: FU.overdue, escalated: 0 } } : { ok: true, rows: [], total: 0, counts: {} });
}

const INIT = `(() => {
  const M = window.__tj = { on: false, ls: 0, lsN: 0, lt: [], src: {} };
  try { new PerformanceObserver(l => { if (M.on) for (const e of l.getEntries()) { if (e.hadRecentInput) continue; M.ls += e.value; M.lsN++; (e.sources || []).forEach(s => { const n = s.node && (s.node.id || (s.node.closest && (s.node.closest('[id]') || {}).id)) || '?'; M.src[n] = (M.src[n] || 0) + 1; }); } }).observe({ type: 'layout-shift', buffered: false }); } catch (e) {}
  try { new PerformanceObserver(l => { if (M.on) for (const e of l.getEntries()) M.lt.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: false }); } catch (e) {}
})()`;
const IDS = ['gc-money-needs', 'gc-sl-todo', 'gc-ot', 'gc-mm'];

async function run(label, mobile){
  seed();
  const A = await computer('TJ-' + label, mobile ? { build, mobile: true, viewport: { width: 390, height: 844 }, init: [INIT] } : { build, init: [INIT] });
  try {
    await signIn(A, 'wjohnson@grayco-cs.com', 30000); await sleep(3000);
    await A.ev(() => window._setView('todo'));
    const up = await waitFor(A, ids => ids.every(id => document.getElementById(id)), IDS, 60000);
    const there = await A.ev(ids => ids.map(id => { const e = document.getElementById(id); return e ? id + ':' + e.textContent.replace(/\s+/g, ' ').slice(0, 60) : id + ':-'; }), IDS);
    ok(!!up, label + ': the four blocks are on the To-Do', there);
    ok(there.some(t => /Waiting on a reply \(9 · 8 to follow up\)/.test(t)) && there.some(t => /Receipts e-mailed in \(4\)/.test(t)) && there.some(t => /Needs a job \(\d+\)/.test(t)) && there.some(t => /Owner setup/.test(t)), label + ': with their counts', there);
    await sleep(6000);   /* the first pulls settle */
    await A.ev(() => { const e = document.getElementById('gc-money-needs'); if (e) e.scrollIntoView({ block: 'start' }); }); await sleep(800);   /* the blocks in view: a shift there counts */
    await A.ev(ids => {
      const M = window.__tj, mount = document.getElementById('_todoMount'), par = mount.parentElement;
      M.lt = []; M.ls = 0; M.lsN = 0; M.src = {}; M.moves = 0; M.inner = {}; M.orders = new Set();
      const o = new MutationObserver(rs => { for (const r of rs) { if (r.target === par) { [].forEach.call(r.addedNodes, n => { if (ids.includes(n.id)) M.moves++; }); } else { const h = r.target.closest ? r.target.closest(ids.map(i => '#' + i).join(',')) : null; if (h) M.inner[h.id] = (M.inner[h.id] || 0) + 1; } } });
      o.observe(par, { childList: true }); ids.forEach(id => { const e = document.getElementById(id); if (e) o.observe(e, { childList: true, subtree: true, characterData: true }); });
      M.mo = o; M.on = true;
      const ord = () => [].filter.call(par.children, c => ids.includes(c.id)).map(c => c.id + '@' + Math.round(c.getBoundingClientRect().top)).join(' ');
      M.orders.add(ord()); M.tk = setInterval(() => M.orders.add(ord()), 200);
    }, IDS);
    await sleep(IDLE);
    const r = await A.ev(() => { const M = window.__tj; M.on = false; clearInterval(M.tk); M.mo.disconnect(); return { ls: +M.ls.toFixed(4), lsN: M.lsN, src: M.src, moves: M.moves, inner: M.inner, orders: [...M.orders], lt: M.lt.length, ltMs: M.lt.reduce((a, b) => a + b, 0) }; });
    const inner = Object.values(r.inner).reduce((a, b) => a + b, 0);
    console.log('  [' + label + '] ' + IDLE / 1000 + ' s idle: layout shift ' + r.ls + ' (' + r.lsN + ' entries ' + JSON.stringify(r.src) + '), block moves ' + r.moves + ' (' + (r.moves / (IDLE / 1000)).toFixed(2) + '/s), inner re-renders ' + inner + ' ' + JSON.stringify(r.inner) + ', orders seen ' + r.orders.length + ', long tasks ' + r.lt + ' (' + r.ltMs + ' ms)');
    ok(r.ls < 0.01, label + ': near-zero layout shift while idle (' + r.ls + ')', r);
    ok(r.moves === 0, label + ': none of the four blocks is moved while idle (' + r.moves + ')', r.orders.slice(0, 4));
    ok(inner <= 2, label + ': no repeated re-renders of the blocks while idle (' + inner + ')', r.inner);
    ok(r.orders.length === 1, label + ': their order / place never changes', r.orders.slice(0, 4));
    ok(r.ltMs < 6000, label + ': idle long tasks ' + r.ltMs + ' ms', r.lt);
    /* 3 · a real change is drawn once, in place */
    const before = await A.ev(() => { const e = document.getElementById('gc-sl-todo'); return e && Math.round(e.getBoundingClientRect().top); });
    FU.waiting = 10; await A.ev(() => window._gcSentLog && window._gcSentLog.refresh());
    const upd = await waitFor(A, () => /\(10 · 8 to follow up\)/.test((document.getElementById('gc-sl-todo') || {}).textContent || ''), null, 10000);
    const after = await A.ev(() => { const e = document.getElementById('gc-sl-todo'); return e && Math.round(e.getBoundingClientRect().top); });
    ok(!!upd && before === after, label + ': a count that really changes is drawn, in the same place', { before, after });
    FU.waiting = 9;
    ok(!A.errs.length, label + ': no page errors', A.errs.slice(0, 5));
    return r;
  } finally { await A.close(); }
}

try {
  await run('desk', false);
  await run('phone', true);
} catch (e) { fail++; console.log('  ✗ FAIL threw ' + (e && e.stack || e)); }
finally { try { if (H.closeAll) await H.closeAll(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
