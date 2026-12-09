// test_LAGFIX2.mjs <build-dir> — patch LAGFIX2 (owner 12/9, desktop: "lots of lag here"; the long tasks left after PORTLAG).
// Offline harness, made-up data only (1,000 jobs, 2,000 customers, 300 subs, 1,800 invoices, 600 sub bills in the approvals
// queue, 600 expenses). Run on the build BEFORE the patch (git: the commit before tools/patch_LAGFIX2.py was added) and this one.
//   A. node: the patch is in, re-running it says "already patched"; no new timers / cloud calls / pop-ups; idFind() (the register's
//      invoice / expense look-up) gives the same row as .find() on made-up lists (copies of an id, blanks, a list that grows,
//      rows swapped in place), inside a pass and outside one.
//   B. the same answers before and after, on the same page state (the page's timers stopped after start-up, and the lists the
//      start-up work writes put back to the made-up data): the To-Do (TD2) rows and counts, the approvals feed rows
//      (_gcAPX.rows), the sub pay check of every queued sub bill, the money on the books after a reconcile pass, and the
//      duplicate sweep's result.
//   C. timing (in the page; budgets for this shared machine): the To-Do rebuild < 900 ms, the approvals feed rows < 700 ms,
//      600 pay checks < 250 ms, a reconcile pass < 6 s, a duplicate sweep after a write that changed nothing < 600 ms;
//      the To-Do, the pay checks (3x) and that sweep faster than before; the feed and the reconcile pass's longest task no worse.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { pathToFileURL } from 'url'; import { execFileSync } from 'child_process';
const HARNESS = process.env.GC_HARNESS || '/tmp/claude-0/-home-user-graycocrm1/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/wN/harness_N.mjs';
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 1200) : '')); } };
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
function baseRef(){ try { const c = execFileSync('git', ['-C', ROOT, 'log', '-n1', '--diff-filter=A', '--format=%H', '--', 'tools/patch_LAGFIX2.py'], { encoding: 'utf8' }).trim(); if (c) return c + '^'; } catch (e) {} return 'HEAD'; }
const T = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
let baseHtml = null; try { baseHtml = execFileSync('git', ['-C', ROOT, 'show', baseRef() + ':index.html'], { encoding: 'utf8', maxBuffer: 256 << 20 }); } catch (e) {}
/* after a merge into a newer main, the commit before the patch is an OLD main: BASE_HTML=<file> compares against the merged code without this patch instead */
if (process.env.BASE_HTML) { try { baseHtml = fs.readFileSync(process.env.BASE_HTML, 'utf8'); } catch (e) { baseHtml = null; } }
if (baseHtml && baseHtml.includes('/*LAGFIX2*/')) baseHtml = null;

/* ── A. node ── */
console.log('A. node');
const marks = (T.match(/\/\*LAGFIX2\*\//g) || []).length;
ok(marks >= 15, 'the LAGFIX2 marks are in index.html (' + marks + ')');
{
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'lagfix2-'));
  fs.copyFileSync(path.join(build, 'index.html'), path.join(tmp, 'index.html'));
  let out = ''; try { out = execFileSync('python3', [path.join(ROOT, 'tools/patch_LAGFIX2.py'), path.join(tmp, 'index.html')], { encoding: 'utf8' }); } catch (e) { out = String(e.stdout || e); }
  ok(/already patched/.test(out) && fs.readFileSync(path.join(tmp, 'index.html'), 'utf8') === T, 're-running the patch: "already patched", nothing changed', out);
  fs.rmSync(tmp, { recursive: true, force: true });
}
{
  const src = fs.readFileSync(path.join(ROOT, 'tools/patch_LAGFIX2.py'), 'utf8');
  const code = src.replace(/"""[\s\S]*?"""/, '');
  const calls = t => (t.match(/(^|[^.\w$])(alert|confirm|prompt)\s*\(/g) || []).length;
  ok(baseHtml && calls(T) === calls(baseHtml), 'no new pop-ups (' + calls(T) + ' alert / confirm / prompt calls, as before)', baseHtml && [calls(T), calls(baseHtml)]);
  ok(!/setInterval\s*\(|setTimeout\s*\(|fetch\s*\(|_supaUpsert|idbSet/.test(code.replace(/^#.*$/mg, '').split('for old, new in EDITS')[0].replace(/"[^"\n]*(lsSet\(QK, JSON\.stringify\(q\)\))[^"\n]*"/g, '')), 'no new timers or cloud calls in the patch');
  ok(!/claude-|sonnet|opus|haiku|gpt-?\d/i.test(src) && !/navy|#1e3a8a|#172554|#0f1d2f/i.test(src), 'no model names, no navy in the patch');
}
/* idFind (the register's look-up) against .find() */
{
  const m = T.match(/var IDX = \[\], IDXrun = 0, IDXdepth = 0;\n[\s\S]*?function idFind\(L, id\)\{[\s\S]*?\n\}\n/);
  let same = !!m, info = null, n = 0;
  if (same) {
    const W = {}, G = new Function('window', m[0] + ' return idFind;')(W);
    /* in a pass (as the sweep and the add guard call it), and outside one */
    const F = (L, id) => (n % 2 ? W._gcRegDiffScope(() => G(L, id)) : G(L, id));
    let seed = 5; const rnd = k => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
    for (let round = 0; round < 60 && same; round++) {
      const L = []; for (let i = 0; i < 80; i++) L.push(rnd(12) === 0 ? null : { id: rnd(5) === 0 ? 'X' + rnd(20) : (rnd(10) === 0 ? rnd(20) : 'X' + i), v: i });
      for (let j = 0; j < 60 && same; j++) {
        if (rnd(15) === 0) L.push({ id: 'X' + rnd(120), v: 'new' });          /* the list grows */
        if (rnd(20) === 0) L[rnd(L.length)] = rnd(6) ? { id: 'X' + rnd(130), v: 'swap' } : null;   /* a row swapped in place */
        if (rnd(40) === 0) { L.splice(rnd(L.length), 1); L.push({ id: 'X' + rnd(130), v: 'moved' }); }   /* one out, one in: the same length */
        const id = rnd(4) === 0 ? rnd(20) : 'X' + rnd(130); n++;
        const a = L.find(x => x && x.id === id), b = F(L, id);
        if (a !== b) { same = false; info = { id, a, b }; }
        /* several look-ups in one pass (the list does not change inside a pass) */
        W._gcRegDiffScope(() => { for (let q = 0; q < 4 && same; q++) { const id2 = rnd(4) === 0 ? rnd(20) : 'X' + rnd(130); n++; const a2 = L.find(x => x && x.id === id2), b2 = G(L, id2); if (a2 !== b2) { same = false; info = { id: id2, a: a2, b: b2, pass: true }; } } });
      }
    }
  }
  ok(same && n > 3000, 'idFind gives the same row as .find(x => x && x.id === id) (' + n + ' look-ups: copies, blanks, number ids, a growing list, rows swapped in place)', info);
}

/* ── B / C. the browser ── */
const H = await import(pathToFileURL(HARNESS).href);
const sleep = H.sleep;
const ADMIN = 'wjohnson@grayco-cs.com';
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const PMS = ['Demo PM', 'Other PM', 'Wesley Johnson'];
const DAY0 = Date.now();
const agoF = d => new Date(DAY0 - d * 864e5).toISOString();
function seed(){
  H.resetCloud();
  const projects = [], customers = [], subs = [], invs = [], sa = [], exps = [];
  for (let i = 0; i < 2000; i++) customers.push({ id: 'C' + i, name: 'Sample Customer ' + i, phone: '555010' + String(i).padStart(4, '0'), email: 'c' + i + '@example.test', updatedAt: agoF(30) });
  for (let i = 0; i < 1000; i++) projects.push({ id: 'P' + i, po: 'PO-' + (7000 + i), autoPO: String.fromCharCode(65 + i % 26) + String(1 + Math.floor(i / 26)).padStart(3, '0'), name: 'Demo Job ' + i, client: 'Sample Customer ' + (i * 2), address: (100 + i) + ' Demo St', pm: PMS[i % 3], status: i % 3 ? 'Active' : 'Complete', contract: 1000 * (i + 1),
    subs: i % 3 ? [] : [{ name: 'Made-up Sub ' + (i % 300) + ' LLC', subId: 'S' + (i % 300), trade: 'Trade', status: 'Awarded', agreementAmt: i % 2 ? 5000 : 0, agreementSignedAt: i % 2 ? agoF(50) : '' }], updatedAt: agoF(20) });
  for (let i = 0; i < 300; i++) subs.push({ id: 'S' + i, name: 'Made-up Sub ' + i + ' LLC', trade: 'Trade ' + (i % 12), isSub: true, insExp: i % 4 === 0 ? '' : '2027-0' + (1 + i % 9) + '-15', w9: i % 7 !== 0, updatedAt: agoF(30) });
  for (let i = 0; i < 600; i++) { const pend = i < 120, pid = 'P' + ((i * 7) % 1000), sn = 'Made-up Sub ' + (i % 300) + ' LLC';
    invs.push({ id: 'SI' + i, type: 'sub', pid, sub: sn, subId: 'S' + (i % 300), invNum: String(80000 + i), amt: 400 + i * 3, desc: 'QuickBooks bill #' + (80000 + i), status: pend ? 'received' : (i % 2 ? 'paid' : 'approved'), approved: !pend, date: agoF(40 + (i % 30)).slice(0, 10), updatedAt: agoF(10) });
    sa.push({ invId: 'SI' + i, id: 'SI' + i, pid, sub: sn, amt: 400 + i * 3, desc: 'QuickBooks bill #' + (80000 + i), matched: true, pmName: PMS[((i * 7) % 1000) % 3], status: pend ? 'pending_pm' : 'approved', createdAt: DAY0 - 864e5 * (i % 20) }); }
  for (let i = 0; i < 1200; i++) invs.push({ id: 'CI' + i, pid: 'P' + (i % 1000), num: 'INV-' + i, amt: 500 + (i % 97) * 11, client: 'Sample Customer ' + ((i % 1000) * 2), status: i % 5 ? 'overdue' : 'paid', paid: i % 5 ? undefined : true, paidDate: i % 5 ? undefined : agoF(5).slice(0, 10), type: 'client', date: agoF(30 + (i % 40)).slice(0, 10), desc: 'Draw ' + (i % 4), updatedAt: agoF(25) });
  for (let i = 0; i < 600; i++) exps.push({ id: 'EX' + i, pid: 'P' + (i % 1000), amt: 250 + (i % 50), vendor: 'Made-up Supply ' + (i % 40), date: agoF(10 + (i % 30)).slice(0, 10), desc: 'Materials ' + (i % 25), type: 'material', source: 'quickbooks', status: 'paid', updatedAt: agoF(9) });
  H.cset('projects', projects); H.cset('customers', customers); H.cset('vendors', subs); H.cset('subs', subs); H.cset('invoices', invs); H.cset('invs', invs); H.cset('gc_sub_approvals', sa); H.cset('expenses', exps);
  H.cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }, { id: 'u3', name: 'Other PM', role: 'Project Manager', active: true }]);
  return { sa, projects, customers, subs, invs, exps };
}
function baseBuild(){
  if (!baseHtml) return null;
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'lagfix2-base-'));
  for (const n of fs.readdirSync(build)) { if (n === 'index.html' || n === '.git') continue; fs.symlinkSync(path.join(build, n), path.join(dir, n)); }
  fs.writeFileSync(path.join(dir, 'index.html'), baseHtml);
  return dir;
}
const NOFN = (k, v) => typeof v === 'function' ? undefined : v;
async function run(dir, label){
  const FX = seed();
  const c = await H.computer('Desk ' + label, { build: dir });
  const R = { label, errs: c.errs };
  try {
    await H.signIn(c, ADMIN, 30000);
    await H.waitFor(c, () => (window._crm.projects || []).length >= 1000 && (window._crm.invoices || []).length >= 1800 && window._gcTD2 && window._gcAPX && window._gcSubPayCheck, null, 240000);
    { const t = await c.ev(() => performance.now()); if (t < 160000) await sleep(160000 - t); }   /* the start-up work is done */
    /* the same page state for both builds: the start-up work runs on its own clock (on this loaded machine, a build that is
       slower or faster gets to a different point), so the page's timers are stopped, and the lists that start-up work writes
       (the approvals queue, the office task list, the register) are put back to the made-up data before each step */
    const freeze = () => c.ev(() => { const top = setTimeout(() => {}, 0); for (let i = 0; i <= top + 50; i++) { clearTimeout(i); clearInterval(i); } });
    await freeze();
    /* C. the timing first, on the page as start-up left it (the made-up data as the page has made it its own) */
    R.t = {};
    { const tdms = () => c.ev(() => { const a = performance.now(); window._gcTD2.state(); return Math.round(performance.now() - a); });
      R.t.td1 = await tdms(); R.t.td2 = Math.min(await tdms(), await tdms(), await tdms());   /* the steady state: the best of three (a shared machine) */
      await sleep(700); R.t.apx = await c.ev(() => { const a = performance.now(); window._gcAPX.rows(); return Math.round(performance.now() - a); });
      R.t.pay = await c.ev(() => { const q = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]'); const a = performance.now(); q.forEach(x => window._gcSubPayCheck(x.invId)); return Math.round(performance.now() - a); });
      await freeze(); }
    /* work already started (a chain of register adds, a write on its way) finishes without timers: wait until the register
       stops changing, then put the lists back, and again until they stay put */
    const regN = () => c.ev(async () => { const r = await window.idbGet('gcAcctRegister'); return JSON.stringify(r || []).length; });
    for (let k = 0, last = -1, still = 0; k < 40 && still < 3; k++) { const n = await regN(); still = n === last ? still + 1 : 0; last = n; await sleep(1500); await freeze(); }
    for (let k = 0; k < 5; k++) {
      await c.ev(async sa => { localStorage.setItem('gc_sub_approvals', JSON.stringify(sa)); localStorage.setItem('gc_office_tasks', '[]'); localStorage.setItem('gcAcctRegister', '[]'); await window.idbSet('gcAcctRegister', []); }, FX.sa);
      await sleep(4000); await freeze();
      if (await regN() === 2) break;
    }
    /* the CRM's lists back to the made-up data, in place (start-up work changes them on its own clock: stock suppliers added,
       a status moved on, a PO filled in) */
    await c.ev(F => { const done = new Set(); const put = (k, v) => { const L = window._crm[k]; if (!Array.isArray(L) || done.has(L)) return; done.add(L); L.length = 0; JSON.parse(JSON.stringify(v)).forEach(x => L.push(x)); };
      put('projects', F.projects); put('customers', F.customers); put('subs', F.subs); put('vendors', F.subs); put('invoices', F.invs); put('invs', F.invs); put('expenses', F.exps); }, { projects: FX.projects, customers: FX.customers, subs: FX.subs, invs: FX.invs, exps: FX.exps });
    await sleep(500); await freeze();
    /* the office list's own copy of the lists (TD2 reads it) is read again now, from the same lists in both builds */
    await c.ev(async () => { try { if (window._gcOMLoadAll) await window._gcOMLoadAll(); } catch (e) {} }); await freeze();
    R.st = await c.ev(() => { const o = {}; for (const k of ['invoices', 'invs']) for (const x of (window._crm[k] || [])) { if (!x || x.type !== 'client') continue; const t = k + ':' + x.status + (x.paidAt || x.paidDate ? ':pd' : '') + (x.paid ? ':P' : ''); o[t] = (o[t] || 0) + 1; } return o; });
    /* 1. the To-Do rebuild (twice: the second is the steady state) */
    const td = () => c.ev(() => { const a = performance.now(); const st = window._gcTD2.state(); const ms = performance.now() - a;
      return { ms: Math.round(ms), out: JSON.stringify({ items: st.items.map(g => [g.key, g.title, g.due, g.dueCls, g.cat, g.count, g.mine, g.waiting, g.pid]), all: st.all.length }) }; });
    R.td1 = await td(); R.td2 = await td();
    R.counts = await c.ev(nf => JSON.stringify(window._gcTD2.counts(), (k, v) => typeof v === 'function' || k === 'apprSet' ? undefined : v));
    /* for the comparison, the Office To-Do generator's rows are left out (the same in both builds): its inputs are lists other
       start-up work fills on its own clock (the field alerts, the expense categories), and this patch does not touch it */
    R.brain = await c.ev(() => JSON.stringify((window._gcBusinessBrainScan() || []).map(x => [x.sev, x.title, x.pid, x.detail, x.kind])));
    R.tdc = await c.ev(() => { const g = window._gcOfficeBuildTasks; window._gcOfficeBuildTasks = () => [];
      try { const st = window._gcTD2.state(); return JSON.stringify({ items: st.items.map(g => [g.key, g.title, g.due, g.dueCls, g.cat, g.count, g.mine, g.waiting, g.pid]), all: st.all.length })
        + JSON.stringify(window._gcTD2.counts(), (k, v) => typeof v === 'function' || k === 'apprSet' ? undefined : v); }
      finally { window._gcOfficeBuildTasks = g; } });
    /* 2. the approvals feed rows */
    await freeze();
    R.apx = await c.ev(() => { const a = performance.now(); const r = window._gcAPX.rows(); return { ms: Math.round(performance.now() - a), out: JSON.stringify(r) }; });
    /* the rows for the comparison: again (past the feed's 0.5 s memo), with the Office To-Do generator's rows left out (as above) */
    await sleep(700);
    R.apxc = await c.ev(() => { const g = window._gcOfficeBuildTasks; window._gcOfficeBuildTasks = () => []; try { return JSON.stringify(window._gcAPX.rows()); } finally { window._gcOfficeBuildTasks = g; } });
    /* 3. the sub pay check of every queued sub bill (one run of code, as the feed does) */
    R.pay = await c.ev(() => { const q = JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]'); const a = performance.now(); const out = q.map(x => [x.invId, JSON.stringify(window._gcSubPayCheck(x.invId))]); return { ms: Math.round(performance.now() - a), n: q.length, out: JSON.stringify(out) }; });
    /* 4. the register: a reconcile pass (every invoice / bill / expense offered), then the duplicate sweep twice (the second: nothing changed) */
    await freeze();
    R.recon = await c.ev(async () => { let lt = 0; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) lt = Math.max(lt, e.duration); }); po.observe({ type: 'longtask' });
      const a = performance.now(); try { await window._gcReconcileAccounting(); } catch (e) {} const ms = performance.now() - a; await new Promise(r => setTimeout(r, 4000)); po.disconnect();
      const reg = await window.idbGet('gcAcctRegister'); return { ms: Math.round(ms), longest: Math.round(lt), n: (reg || []).length, out: JSON.stringify((reg || []).map(r => [r.srcInvId, r.amt != null ? r.amt : r.amount, r.date, r.desc, r.pid, r.type]).map(x => JSON.stringify(x)).sort()) }; });
    /* the sweep twice; before the second, the register is written again with the same rows (a write: the sweep looks again, but
       nothing it reads has changed) */
    const sweep = touch => c.ev(async touch => { if (touch) { const reg = await window.idbGet('gcAcctRegister'); await window.idbSet('gcAcctRegister', (reg || []).concat([{ _id: 'LAGFIX2_T1', id: 'LAGFIX2_T1', srcInvId: 'LAGFIX2_T1', amt: 1.23, amount: 1.23, desc: 'Made-up test row', date: '2026-01-02', type: 'expense', pid: 'P1', vendor: 'Made-up Test Vendor' }])); await new Promise(r => setTimeout(r, 3000)); }   /* a register write (one new row); the invoice and expense lists unchanged */
      const a = performance.now(); const r = await window._gcNoDupesSweep(true); return { ms: Math.round(performance.now() - a), gated: !!(r && r.unchanged), out: JSON.stringify({ removed: r && r.removed, per: r && r.per }) }; }, touch);
    R.sw1 = await sweep(false); R.sw2 = await sweep(true);
  } finally { await c.close().catch(() => {}); }
  return R;
}
const base = baseBuild();
console.log('B. the same answers (' + (base ? 'before = ' + baseRef() : 'no build before the patch found') + ')');
/* a page that crashes on this shared machine (out of memory) is started again, up to twice */
const tryRun = async (dir, label) => { for (let k = 0; ; k++) { try { return await run(dir, label); } catch (e) { if (k >= 2 || !/crash|closed|Timeout/i.test(String(e && e.message))) throw e; console.log('    (' + label + ': the page crashed — started again)'); } } };
const after = await tryRun(build, 'after');
const before = base ? await tryRun(base, 'before') : null;
if (base) fs.rmSync(base, { recursive: true, force: true });
if (process.env.LAGFIX2_DUMP) fs.writeFileSync(process.env.LAGFIX2_DUMP, JSON.stringify({ after, before }));
ok(!after.errs.length, 'after: no page errors', after.errs);
const firstDiff = (a, b) => { a = a || ''; b = b || ''; let i = 0; while (i < a.length && a[i] === b[i]) i++; return { at: i, a: a.slice(Math.max(0, i - 120), i + 160), b: b.slice(Math.max(0, i - 120), i + 160) }; };
if (before) {
  const same = (k, label, f) => { const a = f(after), b = f(before); ok(a && a === b, label, a === b ? undefined : firstDiff(a, b)); };
  /* the feed shows the To-Do's approvals from the To-Do's own last list, so the Office To-Do generator's rows (left out above, for
     the same reason) are taken out of the feed and out of the approval counts here */
  const otdN = R => JSON.parse(R.apxc).filter(r => /^td:otd:/.test(r.key)).length;
  /* the rows as a set (each row word for word): rows that tie on the To-Do's order keep the order of the lists behind them, which
     start-up work fills on its own clock (the check queue) */
  const tdc = R => { const i = R.tdc.indexOf('}{'), c = JSON.parse(R.tdc.slice(i + 1)), n = otdN(R), t = JSON.parse(R.tdc.slice(0, i + 1)); if (typeof c.appr === 'number') c.appr -= n; if (typeof c.now === 'number') c.now -= n;
    return JSON.stringify(t.items.map(x => JSON.stringify(x)).sort()) + t.all + JSON.stringify(c); };
  same('td', 'the To-Do: the same rows (' + (JSON.parse(after.td2.out).items.length) + ') and the same counts (the Office To-Do generator\'s rows left out)', tdc);
  same('apx', 'the approvals feed: the same rows (' + JSON.parse(after.apxc).length + '; the Office To-Do generator\'s rows left out)', R => JSON.stringify(JSON.parse(R.apxc).filter(r => !/^td:otd:/.test(r.key))));
  same('pay', 'the sub pay check: the same answer for every queued sub bill (' + after.pay.n + ')', R => JSON.stringify(JSON.parse(R.pay.out).sort()));
  /* the register: the same money on the books -- for each invoice / bill / expense, its amount and job, money in or out. Each
     can be offered by more than one poster (the reconcile pass, the paid-invoice poster, the expense bridge); whichever comes
     first on the page's clock writes its own wording, day and name for it (SUB_x or x), and the others are refused as the same
     money -- so the poster's wording is not compared */
  same('reg', 'the accounting register after a reconcile pass: the same money on the books (' + after.recon.n + ' rows: each source, amount, job, in / out)',
    R => JSON.stringify(JSON.parse(R.recon.out).map(x => { const a = JSON.parse(x); return JSON.stringify([String(a[0]).replace(/^(SUB_|EXPENSE_|SUPPLIER_)/, ''), Number(a[1]), a[4], a[5] === 'income']); }).sort()));
  same('sw', 'the duplicate sweep: the same result, twice', R => R.sw1.out + R.sw2.out);
  ok(!before.errs.length || before.errs.every(e => after.errs.includes(e)) || !after.errs.length, 'no page error that was not there before', { a: after.errs, b: before.errs });
}
console.log('C. timing');
const fmt = R => R ? JSON.stringify({ todoRebuildMs: [R.t.td1, R.t.td2], feedRowsMs: R.t.apx, payChecksMs: R.t.pay, reconcileMs: R.recon.ms, reconcileLongestTask: R.recon.longest, sweepMs: [R.sw1.ms, R.sw2.ms] }) : '-';
console.log('    before: ' + fmt(before));
console.log('    after:  ' + fmt(after));
ok(after.t.td2 < 900, 'the To-Do rebuild: ' + after.t.td2 + ' ms (budget 900)');
ok(after.t.apx < 700, 'the approvals feed rows: ' + after.t.apx + ' ms (budget 700)');
ok(after.t.pay < 250, after.pay.n + ' sub pay checks: ' + after.t.pay + ' ms (budget 250)');
ok(after.recon.ms < 6000, 'a reconcile pass: ' + after.recon.ms + ' ms (budget 6000; longest task ' + after.recon.longest + ' ms)');
ok(after.sw2.ms < 600, 'a duplicate sweep after a register write (the invoice and expense lists unchanged): ' + after.sw2.ms + ' ms (budget 600)');
if (before) {
  ok(after.t.td2 < before.t.td2, 'the To-Do rebuild is faster than before (' + after.t.td2 + ' vs ' + before.t.td2 + ' ms)');
  /* the feed's own drawing work is the same code before and after (only its pay checks changed, measured above): on this shared
     machine it is held to "not slower", within the machine's noise */
  ok(after.t.apx <= before.t.apx + 200, 'the approvals feed rows are not slower than before (' + after.t.apx + ' vs ' + before.t.apx + ' ms, noise 200 ms)');
  ok(after.t.pay * 3 < before.t.pay, 'the pay checks are at least 3x faster than before (' + after.t.pay + ' vs ' + before.t.pay + ' ms)');
  ok(after.recon.longest <= Math.max(before.recon.longest, 1000), 'the reconcile pass: its longest task is no longer than before (' + after.recon.longest + ' vs ' + before.recon.longest + ' ms; 1 s allowed for noise)');
  ok(!before.sw2.gated && !after.sw2.gated, 'the sweep after the write is a pass in both builds (not skipped as "nothing written")', [before.sw2.gated, after.sw2.gated]);
  ok(after.sw2.ms < before.sw2.ms, 'that sweep is faster than before (the unchanged invoice and expense lists are not collapsed again) (' + after.sw2.ms + ' vs ' + before.sw2.ms + ' ms)');
}
console.log(`LAGFIX2 ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
