// test_PORTLAG.mjs <build-dir> — patch PORTLAG (owner 12/9, desktop: "lots of lag here" on a job's 👷 Subs & portal screen).
// Offline harness, made-up data only (1,000 jobs, 2,000 customers, 300 subs, 1,500 invoices). Run on the build BEFORE the patch
// (git: the commit before tools/patch_PORTLAG.py was added, else HEAD) and on this one.
//   A. node: the patch is in, re-running it says "already patched"; no new timers / cloud calls / pop-ups; customerFor() with the
//      per-pass index gives the same customer as the old full scan on made-up rows (ids, names, companies, copies, ties).
//   B. the browser, the same screen before and after: the same words and buttons on 👷 Subs & portal; one s-login and one
//      s-scopes call per open; a check that changes nothing does not repaint the sheet.
//   C. timing (CPU profiler, the page sitting on the screen ~70 s with a scroll and a click): the customer <-> job contact sync
//      pass (every 30 s) under 300 ms, the PROPTERMS pass after a render under 150 ms, opening the screen under 150 ms — and
//      each better than before the patch.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
function baseRef(){ try { const c = execFileSync('git', ['-C', ROOT, 'log', '-n1', '--diff-filter=A', '--format=%H', '--', 'tools/patch_PORTLAG.py'], { encoding: 'utf8' }).trim(); if (c) return c + '^'; } catch (e) {} return 'HEAD'; }
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let baseHtml = null; try { baseHtml = execFileSync('git', ['-C', ROOT, 'show', baseRef() + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 }); } catch (e) {}
/* after a merge into a newer main, the commit before the patch is an OLD main: BASE_HTML=<file> compares against the merged code without this patch instead */
if (process.env.BASE_HTML) { try { baseHtml = fs.readFileSync(process.env.BASE_HTML, 'utf8'); } catch (e) { baseHtml = null; } }
if (baseHtml && baseHtml.includes('/*PORTLAG*/')) baseHtml = null;

/* ── A. node ── */
console.log('A. node');
ok((T.match(/\/\*PORTLAG\*\//g) || []).length === 5, 'the PORTLAG marks are in index.html (5)', (T.match(/\/\*PORTLAG\*\//g) || []).length);
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'portlag-'));
  fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_PORTLAG.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 're-running the patch: "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
{
  const src = fs.readFileSync(path.join(ROOT, 'tools/patch_PORTLAG.py'), 'utf8');
  const calls = t => (t.match(/(^|[^.\w$])(alert|confirm|prompt)\s*\(/g) || []).length;
  /* the old base (the commit before the patch) is months behind now and the page has changed a lot since, so a whole-page count no longer
     isolates this patch: when BASE_HTML is given the whole-page count is still compared; otherwise the patch itself must add no pop-ups */
  if (process.env.BASE_HTML) ok(baseHtml && calls(T) === calls(baseHtml), 'no new pop-ups (' + calls(T) + ' alert / confirm / prompt calls, as before)', baseHtml && [calls(T), calls(baseHtml)]);
  else ok(calls(src.replace(/"""[\s\S]*?"""/, '')) === 0, 'no new pop-ups (the patch adds no alert / confirm / prompt call)');
  ok(!/setInterval\s*\(|setTimeout\s*\(|fetch\s*\(|api\(\{/.test(src.replace(/"""[\s\S]*?"""/, '')), 'no new timers or cloud calls in the patch');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(src) && !/navy|#1e3a8a|#172554|#0f1d2f/i.test(src), 'no model names, no navy in the patch');
}
/* customerFor: the old full scan and the per-pass index, on made-up rows */
if (baseHtml) {
  const grab = (h, re) => { const m = h.match(re); return m ? m[0] : null; };
  const nn = grab(T, /function normName\(v\)\{[^\n]*\n/);
  const oldF = grab(baseHtml, /function customerFor\(p\)\{[\s\S]*?\n\}\n/), newF = grab(T, /function custIndex\(cs\)\{[\s\S]*?\nfunction customerFor\(p, ix\)\{[\s\S]*?\n\}\n/);
  let same = !!(nn && oldF && newF), info = null, n = 0;
  if (same) {
    const mk = body => new Function('CS', `function s(v){ return v == null ? '' : String(v).trim(); } function low(v){ return s(v).toLowerCase(); } function customers(){ return CS; } ${nn} ${body} return { customerFor: customerFor, custIndex: typeof custIndex === 'function' ? custIndex : null };`);
    let seed = 11; const rnd = k => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
    const NAMES = ['Ann Demo', 'Ann Demo LLC', 'The Ann Demo Co', 'Bo Sample', 'Bo  Sample', 'Cy & Dee', 'Cy and Dee', 'Ed', 'Flo Made-up Inc', 'Gus Test', '', null];
    for (let round = 0; round < 40 && same; round++) {
      const cs = []; for (let i = 0; i < 120; i++) cs.push(rnd(25) === 0 ? null : { id: rnd(6) === 0 ? 'C' + rnd(40) : (rnd(9) === 0 ? rnd(40) : 'C' + i), name: NAMES[rnd(NAMES.length)], company: rnd(3) ? undefined : NAMES[rnd(NAMES.length)], email: rnd(2) ? 'x' + i + '@example.test' : '', phone: rnd(3) ? '' : '555' + i });
      const O = mk(oldF)(cs), N = mk(newF)(cs), ix = N.custIndex(cs);
      for (let j = 0; j < 80 && same; j++) {
        const p = rnd(15) === 0 ? null : { customerId: rnd(3) ? undefined : (rnd(2) ? 'C' + rnd(130) : rnd(40)), client: NAMES[rnd(NAMES.length)], company: rnd(3) ? undefined : NAMES[rnd(NAMES.length)], customer: rnd(4) ? undefined : NAMES[rnd(NAMES.length)] };
        const a = O.customerFor(p), b = N.customerFor(p, ix), c = N.customerFor(p); n++;
        if (a !== b || a !== c) { same = false; info = { p, a, b, c }; }
      }
    }
  }
  ok(same && n > 3000, 'customerFor: the per-pass index finds the same customer as the full scan (' + n + ' made-up jobs, ids / names / companies / copies / ties)', info);
}

/* ── B / C. the browser ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const ADMIN = 'wjohnson@grayco-cs.com';
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const NJ = 1000, NC = 2000, NS = 300, PID = 'P3';
function seed(){
  H.resetCloud();
  const projects = [], customers = [], subs = [], invs = [];
  for (let i = 0; i < NC; i++) customers.push({ id: 'C' + i, name: 'Sample Customer ' + i, phone: '555010' + String(i).padStart(4, '0'), email: 'c' + i + '@example.test', address: i + ' Demo St', notes: 'x'.repeat(200), updatedAt: ago(30) });
  for (let i = 0; i < NJ; i++) projects.push({ id: 'P' + i, name: 'Demo Job ' + i, client: 'Sample Customer ' + (i * 2), clientPhone: '555010' + String(i * 2).padStart(4, '0'), clientEmail: 'c' + (i * 2) + '@example.test', address: i + ' Demo St', status: 'Active', pm: 'Demo PM', contract: 1000 + i,
    subs: i % 3 ? [] : [{ name: 'Made-up Sub ' + (i % NS) + ' LLC', subId: 'S' + (i % NS), trade: 'Trade', status: 'Awarded' }], payTermsDays: i % 4 ? undefined : 30, payTermsAt: i % 4 ? undefined : ago(400), payTerms: 'net30', notes: 'x'.repeat(500), updatedAt: ago(20) });
  for (let i = 0; i < NS; i++) subs.push({ id: 'S' + i, name: 'Made-up Sub ' + i + ' LLC', trade: 'Trade ' + (i % 12), isSub: true, phone: '5550200' + String(i).padStart(3, '0'), email: 's' + i + '@example.test', updatedAt: ago(30) });
  for (let i = 0; i < 1500; i++) invs.push({ id: 'I' + i, type: i % 3 ? 'client' : 'sub', pid: 'P' + (i % NJ), subId: 'S' + (i % NS), amt: 100 + i, status: i % 3 ? 'paid' : 'received', date: ago(10).slice(0, 10) });
  H.cset('projects', projects); H.cset('customers', customers); H.cset('vendors', subs); H.cset('subs', subs); H.cset('invoices', invs); H.cset('invs', invs);
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }]);
}
const FNC = {};
H.onFn('portal-access', ({ body }) => { const a = body && body.action; FNC[a] = (FNC[a] || 0) + 1;
  if (a === 's-login') return { ok: true, loginWorks: true, email: 'login@example.test', phone: '5550100006', changed: false };
  if (a === 's-scopes') return { ok: true, scopes: [] };
  if (a === 's-sync') return { ok: true, unread: {}, links: {}, waiting: [], bids: [], codes: [], admin: true, events: [] };
  return { ok: true }; });
const INIT = `(() => { const P = window.__pl = { lt: [] };
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) {} })()`;

function baseBuild(){
  if (!baseHtml) return null;
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'portlag-base-'));
  for (const n of fs.readdirSync(build)) { if (n === 'index.html' || n === '.git') continue; fs.symlinkSync(path.join(build, n), path.join(dir, n)); }
  fs.writeFileSync(path.join(dir, 'index.html'), baseHtml);
  return dir;
}
/* the CPU profile cut into busy stretches; each stretch is named by the functions it ran */
function stretches(p){
  const byId = new Map(p.nodes.map(n => [n.id, n])), parent = new Map(); p.nodes.forEach(n => (n.children || []).forEach(ch => parent.set(ch, n.id)));
  let t = p.startTime, cur = null; const out = [];
  p.samples.forEach((id, i) => { t += p.timeDeltas[i]; const f = byId.get(id).callFrame.functionName; if (f === '(idle)') { if (cur) { out.push(cur); cur = null; } return; } if (!cur) cur = { a: t, b: t, fns: new Map() }; cur.b = t;
    const seen = new Set(); let x = id; while (x) { const fn = byId.get(x).callFrame.functionName; if (fn && !seen.has(fn)) { seen.add(fn); cur.fns.set(fn, (cur.fns.get(fn) || 0) + (p.timeDeltas[i] || 0) / 1000); } x = parent.get(x); } });
  if (cur) out.push(cur);
  return out;
}
const SCREEN = `(() => { const h = document.getElementById('gcsub-hub'); if (!h) return null; const b = h.querySelector('.gcsub-body');
  return { text: b.innerText.replace(/\\s+/g, ' ').trim(), btns: [...b.querySelectorAll('button,a.gcsub-btn')].map(x => x.textContent.trim()) }; })()`;

async function run(dir, label){
  seed(); for (const k of Object.keys(FNC)) delete FNC[k];
  const c = await H.computer('Desk ' + label, { build: dir, init: INIT });
  const R = { label, errs: c.errs };
  try {
    await H.signIn(c, ADMIN, 30000);
    await H.waitFor(c, n => (window._crm.projects || []).length >= n && window._gcSubHub, NJ, 180000);
    { const t = await c.ev(() => performance.now()); if (t < 150000) await sleep(150000 - t); }   /* the start-up work is done */
    const cdp = await c.ctx.newCDPSession(c.page());
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
    for (const k of Object.keys(FNC)) delete FNC[k];
    const t0 = await c.ev(() => performance.now());
    R.openMs = Math.round(await c.ev(pid => { const a = performance.now(); window._gcSubHub.open(pid); return performance.now() - a; }, PID));
    await H.waitFor(c, () => /Login:/.test((document.querySelector('#gcsub-hub .gcsub-body') || {}).textContent || '') && !!document.querySelector('#gcsub-hub .gcss-hubrow'), null, 20000);
    await sleep(4000);
    R.calls = { login: FNC['s-login'] || 0, scopes: FNC['s-scopes'] || 0 };
    await H.waitFor(c, () => !!document.querySelector('#gcsub-hub .gcss-hubrow') && /Login:/.test(document.querySelector('#gcsub-hub .gcsub-body').textContent), null, 20000);
    R.screen = await c.ev(s => eval(s), SCREEN);
    /* a check that changes nothing: the sheet stays as it is */
    R.repaint = await c.ev(() => { const b = document.querySelector('#gcsub-hub .gcsub-body'); const k0 = [...b.children]; k0.forEach(x => { x.__pl = 1; });
      for (let i = 0; i < 3; i++) document.getElementById('gcsub-hub').__paint();
      const k1 = [...b.children]; return { nodes: k1.filter(x => !x.__pl).length + k0.filter(x => !x.isConnected).length, hubrow: !!b.querySelector('.gcss-hubrow') }; });
    /* sit on the screen: scroll, a click on 📍 Site notes and ‹ Back, the rest idle (≥ two contact-sync passes) */
    for (let i = 0; i < 8; i++) { await c.page().mouse.move(720, 450); await c.page().mouse.wheel(0, i < 4 ? 250 : -250); await sleep(200); }
    await c.ev(() => document.querySelector('#gcsub-hub [data-act=site]').click()); await sleep(1500);
    await c.ev(() => { const b = [...document.querySelectorAll('.gcsub-sheet .gcsub-back')].pop(); if (b) b.click(); }); await sleep(1500);
    if (!await c.ev(() => !!document.getElementById('gcsub-hub'))) await c.ev(pid => window._gcSubHub.open(pid), PID);
    /* two CRM renders (a list set to a copy of itself: the same rows) — PROPTERMS runs 600 ms after each */
    for (let k = 0; k < 2; k++) { await c.ev(() => { try { window._setInvoices(l => Array.isArray(l) ? l.slice() : l); } catch (e) {} }); await sleep(8000); }
    await sleep(48000);
    const { profile } = await cdp.send('Profiler.stop');
    R.lt = await c.ev(t => window.__pl.lt.filter(x => x[0] >= t).map(x => x[1]), t0);
    const S = stretches(profile);
    const passes = fn => S.filter(x => (x.fns.get(fn) || 0) > 1).map(x => Math.round(x.fns.get(fn)));
    R.csync = passes('csync1p'); R.terms = S.filter(x => (x.fns.get('stampInvoices') || 0) + (x.fns.get('placeStop') || 0) > 1).map(x => Math.round((x.fns.get('stampInvoices') || 0) + (x.fns.get('placeStop') || 0)));
    R.big = S.filter(x => (x.b - x.a) / 1000 > 300).map(x => Math.round((x.b - x.a) / 1000) + 'ms ' + [...x.fns].filter(f => !/^\(|^(w|a\.<computed>|run|r)$/.test(f[0])).sort((a, b) => b[1] - a[1]).slice(0, 6).map(f => f[0] + ':' + Math.round(f[1])).join(' '));
    R.paint = Math.round(S.reduce((a, x) => a + (x.fns.get('paint') || 0), 0));
  } finally { await c.close().catch(() => {}); }
  return R;
}

const base = baseBuild();
console.log('B. the screen (' + (base ? 'before = ' + baseRef() : 'no build before the patch found') + ')');
const tryRun = async (dir, label) => { for (let k = 0; ; k++) { try { return await run(dir, label); } catch (e) { if (k >= 2 || !/crash|closed|Timeout/i.test(String(e && e.message))) throw e; console.log('    (' + label + ': the page crashed — started again)'); } } };
const after = await tryRun(build, 'after');
const before = base ? await tryRun(base, 'before') : null;
if (base) fs.rmSync(base, { recursive: true, force: true });
const S = after.screen || {};
ok(S.text && /📋 Scopes for subs/.test(S.text) && /Customer — Sample Customer 6/.test(S.text) && /Login: .* · starter password = first name · changed: no/.test(S.text) && /Subs on this job \(1\)/i.test(S.text), 'after: the screen reads 📋 Scopes for subs, Customer — <client>, the Login strip, Subs on this job (1)', S.text && S.text.slice(0, 400));
ok(S.btns && ['📞 Call', '💬 Text', '✉️ Email', '📨 Welcome note (link + login)', '➕ Add a sub to this job', '📍 Site notes (gate, parking, hours…)'].every(b => S.btns.includes(b)), 'after: Call / Text / Email, 📨 Welcome note, ➕ Add a sub, 📍 Site notes', S.btns);
ok(after.calls.login === 1 && after.calls.scopes === 1, 'one s-login and one s-scopes call per open', after.calls);
ok(after.repaint.nodes === 0 && after.repaint.hubrow, 'a check that changes nothing does not repaint the sheet (the 📋 Scopes for subs card stays)', after.repaint);
ok(!after.errs.length, 'after: no page errors', after.errs);
if (before) {
  ok(before.repaint.nodes > 0, 'before the patch the same check rebuilt the sheet (' + before.repaint.nodes + ' nodes replaced; the 📋 Scopes for subs card ' + (before.repaint.hubrow ? 'stayed' : 'dropped') + ')', before.repaint);
  ok(JSON.stringify(S) === JSON.stringify(before.screen), 'the same words and buttons on the screen before and after', (() => { const a = S.text || '', b = (before.screen || {}).text || ''; let i = 0; while (i < a.length && a[i] === b[i]) i++; return { at: i, a: a.slice(Math.max(0, i - 80), i + 120), b: b.slice(Math.max(0, i - 80), i + 120), btnsA: (S.btns || []).filter(x => !((before.screen || {}).btns || []).includes(x)), btnsB: ((before.screen || {}).btns || []).filter(x => !(S.btns || []).includes(x)) }; })());
  ok(before.calls.login === after.calls.login && before.calls.scopes === after.calls.scopes, 'the same calls per open as before', { a: after.calls, b: before.calls });
  ok(!before.errs.length || before.errs.every(e => after.errs.includes(e)) || !after.errs.length, 'no page error that was not there before', { a: after.errs, b: before.errs });
}
console.log('C. timing');
const fmt = R => R ? JSON.stringify({ openMs: R.openMs, csyncPassesMs: R.csync, propTermsPassesMs: R.terms, repaintNodes: R.repaint.nodes, longTasks: R.lt.length, longTaskMs: R.lt.reduce((a, b) => a + b, 0), longest: Math.max(0, ...R.lt) }) : '-';
console.log('    before: ' + fmt(before));
console.log('    after:  ' + fmt(after));
for (const R of [before, after]) if (R) console.log('    ' + R.label + ' busy stretches over 300 ms (other background work, for the record): ' + JSON.stringify(R.big));
const mx = a => Math.max(0, ...(a || []));
ok(after.openMs < 150, 'opening the screen: ' + after.openMs + ' ms (budget 150)');
ok(after.csync.length === 0 || mx(after.csync) < 300, 'the customer <-> job contact sync pass: ' + (after.csync.length ? mx(after.csync) + ' ms' : 'under 1 ms') + ' (budget 300)', after.csync);
ok(mx(after.terms) < 150, 'the PROPTERMS pass after a render: ' + mx(after.terms) + ' ms (budget 150)', after.terms);
if (before) {
  ok(before.csync.length && mx(after.csync) < mx(before.csync) / 3, 'the contact sync pass is at least 3x faster than before (' + mx(after.csync) + ' vs ' + mx(before.csync) + ' ms)', { a: after.csync, b: before.csync });
  ok(before.terms.length && after.terms.length && mx(after.terms) < mx(before.terms), 'the PROPTERMS pass is faster than before (' + mx(after.terms) + ' vs ' + mx(before.terms) + ' ms)', { a: after.terms, b: before.terms });
}
console.log(`PORTLAG ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
