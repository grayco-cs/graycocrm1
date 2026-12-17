// test_AUTOPANEL2.mjs [build-dir] — patch AUTOPANEL2, Node only (no browser, nothing leaves): the page's own code, taken out
// of index.html and run in a small sandbox.
//   1. ⚡ core: a "held" record of this computer (and the batch not sent yet) survives a page reload, and is sent after it;
//   2. progress-slider auto-draw (_gcSetProjectPct) OFF: "held" is recorded before the % is saved (even when the save
//      fails), no draw invoice; ON: the draw invoice is made;
//   3. AUT3 ensureDraws: job stages ON + progress auto-draw OFF → a draw because the % moved is held, not made; the
//      Complete-stage final invoice (job stages) still is;
//   4. missed-call text-back: one default for the server and the panel (ON, 🔒 safety); the panel asks before ON and OFF;
//   5. AUTOPANEL3: "CompanyCam % -> job %" and "Invoice auto-mark-paid" have switches, OFF by default (held, nothing changed);
//   6. AUTOPANEL4: the ESTIN background proposal maker / supplier-order drafter do nothing while OFF; on demand still works;
//   7. AUTOPANEL5: JOBFILL's expense → job by PO in the memo: OFF by default (held), by hand still works, a link sticks.
// Exit 0 = PASS.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const BUILD = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..'));
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const AUTO = createRequire(path.join(BUILD, 'netlify', 'functions', 'x.js'))('./_lib/automations.js');
let pass = 0, fail = 0;
const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
function between(a, b, from){ const i = html.indexOf(a, from || 0); if (i < 0) throw new Error('not found: ' + a.slice(0, 80)); const j = html.indexOf(b, i + a.length); if (j < 0) throw new Error('no end for: ' + a.slice(0, 80)); return html.slice(i, j); }
const CORE = between('<script id="gc-patch-autopanel-core">', '</script>').replace('<script id="gc-patch-autopanel-core">', '');
const PCT = between('window._gcSetProjectPct = function(pid, val){', '\n};\n') + '\n};\n';
const ENS = between('function ensureDraws(pid, why){', '\n}\n') + '\n}\n';
ok(html.split('/* __GC_PATCH_AUTOPANEL2__ */').length === 2, 'index.html carries the AUTOPANEL2 marker once');

/* a page: window = the sandbox, a localStorage shared across "reloads", timers held until run() */
function page(store, opts){
  opts = opts || {};
  const timers = [], posts = [], on = {};
  const ls = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } };
  const w = { console: { log(){}, warn(){} }, localStorage: ls, JSON, Date, Math, Promise, Object, Array, String, Number, parseFloat, isNaN, Error,
    setTimeout: (f, ms) => { timers.push(f); return timers.length; }, setInterval: () => 0, clearInterval(){}, clearTimeout(){},
    document: { hidden: false, addEventListener(n, f){ (on[n] = on[n] || []).push(f); } }, addEventListener(n, f){ (on[n] = on[n] || []).push(f); }, dispatchEvent(){}, CustomEvent: function(){},
    __GC_AUTH__: { email: () => 'wjohnson@grayco-cs.com', isAdmin: () => true },
    fetch: async (u, o) => { const b = o && o.body ? JSON.parse(o.body) : null; posts.push({ m: (o && o.method) || 'GET', b });
      const row = opts.row || {};
      return { status: 200, text: async () => JSON.stringify({ settings: AUTO.all(row), row, log: [], admin: true }) }; } };
  w.window = w;
  vm.createContext(w);
  vm.runInContext(CORE, w);
  w.__run = async () => { while (timers.length) { const f = timers.shift(); try { f(); } catch (e) {} } await new Promise(r => setImmediate(r)); };
  w.__posts = posts;
  /* the page goes away (a reload / tab closed): the browser fires pagehide (FIELDPERF da13865 flushes the debounced write there) */
  w.__hide = () => { w.document.hidden = true; (on.visibilitychange || []).forEach(f => { try { f(); } catch (e) {} }); (on.pagehide || []).forEach(f => { try { f(); } catch (e) {} }); };
  return w;
}

/* ══ 1. held survives a reload ══ */
console.log('1. ⚡ core: "held" survives a page reload');
{
  const store = new Map();
  const p1 = page(store);
  ok(p1._gcAutoOn('progress_autodraw') === false, 'progress auto-draw is OFF by default (switches not read yet)');
  ok(p1._gcAutoGate('progress_autodraw', 2, ['Smith roof']) === false, 'the gate says no while it is OFF');
  ok((p1._gcAutomations.state().localHeld.progress_autodraw || {}).n === 1, 'and records "held" on this computer');
  /* FIELDPERF da13865: the localStorage copy is written once per burst (5 s debounce), and at once when the page is hidden / goes away */
  ok(!store.has('gc_auto_held_local'), 'not written on every held tick (FIELDPERF: one write per burst)');
  p1.__hide();
  const saved = JSON.parse(store.get('gc_auto_held_local') || '{}');
  ok(saved.held && saved.held.progress_autodraw && saved.pend && saved.pend.progress_autodraw && saved.pend.progress_autodraw.n === 2, 'kept in localStorage (the record and the batch not sent yet)', saved);
  /* the page reloads before the 4-second send (pagehide above flushed the copy) */
  const p2 = page(store);
  const lh = p2._gcAutomations.state().localHeld.progress_autodraw || {};
  ok(lh.n === 1 && lh.would === 2 && lh.sample[0] === 'Smith roof', 'after a reload the page still shows it held ("held on this computer")', lh);
  await p2.__run();
  const sent = p2.__posts.filter(x => x.b && x.b.op === 'held');
  ok(sent.length === 1 && sent[0].b.items.some(i => i.key === 'progress_autodraw' && i.n === 2), 'and the batch that was not sent before the reload is sent now (gc_auto_held)', p2.__posts);
  ok(!(JSON.parse(store.get('gc_auto_held_local')).pend || {}).progress_autodraw, 'once sent it is not sent again');
  const p3 = page(store); await p3.__run();
  ok(!p3.__posts.some(x => x.b && x.b.op === 'held'), 'a second reload sends nothing twice');
  ok(p3._gcAutoGate('progress_autodraw', 1) === false && (p3._gcAutomations.state().localHeld.progress_autodraw || {}).n === 2, 'held again → the count goes on (2)');
  store.set('gc_auto_held_local', '{not json'); let p4; try { p4 = page(store); } catch (e) {}
  ok(!!p4 && p4._gcAutoOn('progress_autodraw') === false, 'a broken saved copy is ignored');
}

/* ══ 2. the slider ══ */
console.log('2. progress-slider auto-draw (_gcSetProjectPct)');
async function slider(row){
  const store = new Map(), w = page(store, { row });
  if (row) { await w._gcAutomations.load(); }
  const inv = [], saves = [], alerts = [];
  w.__proj = { id: 'P1', name: 'Smith roof', pct: 10, contract: 10000, client: 'Ann Smith' };
  w._crm = { projects: [w.__proj], invoices: [] };
  w._gcFindProject = pid => pid === 'P1' ? w.__proj : null;
  w._gcDrawMilestones = () => [{ n: 1, at: 50, share: 50, pctOfContract: .5 }, { n: 2, at: 100, share: 50, pctOfContract: .5 }];
  w._gcDrawInvoiced = () => null;
  w._gcClientInvoiced = () => 1;   /* something billed already → the consolidated draw, not the final */
  w._setInvoices = f => { inv.push(f([])); };
  w._setProjects = f => { saves.push(f([w.__proj])); };
  w.alert = m => alerts.push(String(m)); w._setView = () => {};
  vm.runInContext(PCT, w);
  return { w, inv, saves, alerts };
}
{
  const t = await slider(null);
  t.w._setProjects = () => { throw new Error('the save failed'); };
  let err = null; try { t.w._gcSetProjectPct('P1', 60); } catch (e) { err = e.message; }
  ok(err === 'the save failed' && (t.w._gcAutomations.state().localHeld.progress_autodraw || {}).n === 1, 'OFF: "held" is recorded before the % is saved — even a failing save cannot skip it', [err, t.w._gcAutomations.state().localHeld]);
  const t2 = await slider(null);
  t2.w._gcSetProjectPct('P1', 60);
  ok(t2.saves.length === 1 && t2.saves[0][0].pct === 60, 'OFF: the % is still saved (60)');
  ok(t2.inv.length === 0 && !t2.alerts.length, 'OFF: no draw invoice, no message', [t2.inv, t2.alerts]);
  ok((t2.w._gcAutomations.state().localHeld.progress_autodraw || {}).would === 1, 'OFF: held "would have done 1"');
  const t3 = await slider({ progress_autodraw: true });
  t3.w._gcSetProjectPct('P1', 60);
  ok(t3.inv.length === 1 && t3.inv[0][0].createdBy === 'auto-draw' && !t3.w._gcAutomations.state().localHeld.progress_autodraw, 'ON: the draw invoice is made (and nothing held)', t3.inv);
  const t4 = await slider(null);
  t4.w.__proj.pct = 60; t4.w._gcDrawInvoiced = (pid, n) => n === 1 ? { id: 'INV-d1' } : null; t4.w._gcSetProjectPct('P1', 70);
  ok(!t4.w._gcAutomations.state().localHeld.progress_autodraw, 'no draw due → nothing held');
}

/* ══ 3. AUT3 ensureDraws ══ */
console.log('3. AUT3: a draw because the % moved needs "Progress-slider auto-draw" ON too');
async function aut3(row){
  const w = page(new Map(), { row }); await w._gcAutomations.load();
  const inv = [];
  const p = { id: 'P1', name: 'Smith roof', pct: 60, contract: 10000, client: 'Ann Smith' };
  w._gcDrawMilestones = () => [{ n: 1, at: 50 }, { n: 2, at: 100 }];
  w._gcClientInvoiced = () => 0;
  w._setInvoices = f => { inv.push(f([])); };
  const A = { proj: () => p, jobAuto: () => true, saveProject(){ return Promise.resolve(); }, jobNote(){}, emit(){} };
  const make = vm.runInContext('(function(W, A, crm, s, num, arr, today, addDays, nowIso, ST, DRAFTED){ ' + ENS + ' return ensureDraws; })', w);
  const ens = make(w, A, () => ({ invoices: [] }), v => v == null ? '' : String(v).trim(), v => parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')) || 0,
    v => Array.isArray(v) ? v : [], () => '2026-11-02', d => d, () => new Date().toISOString(), () => 0, {});
  return { w, inv, ens };
}
{
  const a = await aut3({ job_stages: true, progress_autodraw: false });
  ok(a.ens('P1', 'pct') === null && a.inv.length === 0, 'job stages ON, progress auto-draw OFF: the % moved → no draw invoice', a.inv);
  ok((a.w._gcAutomations.state().localHeld.progress_autodraw || {}).n === 1, '… and "held" recorded for progress auto-draw');
  ok(a.ens('P1') && a.inv.length === 1 && /auto-draw \(milestone\)/.test(a.inv[0][0].createdBy), 'the Complete-stage final / draw (job stages) is still made', a.inv);
  const b = await aut3({ job_stages: true, progress_autodraw: true });
  ok(b.ens('P1', 'pct') && b.inv.length === 1, 'both ON: the % moved → the draw invoice is made');
  const c = await aut3({ job_stages: false, progress_autodraw: true });
  ok(c.ens('P1', 'pct') === null && c.inv.length === 0 && (c.w._gcAutomations.state().localHeld.job_stages || {}).n === 1, 'job stages OFF: nothing (held for job stages)');
  ok(/ensureDraws\(d\.pid, 'pct'\)/.test(html) && /ensureDraws\(pid, 'pct'\)/.test(html) && !/ensureDraws\(d\.pid\)/.test(html), 'every progress-move caller says it is a progress move');
}

/* ══ 4. missed-call text-back ══ */
console.log('4. missed-call text-back: one default, asks both ways');
{
  const m = AUTO.BY.missed_call_textback;
  ok(m.defaultOn === true && m.critical && m.group === 'safety' && m.effect === 'A', 'registry: 🔒 safety, ON by default, sends to customers', m);
  const fn = fs.readFileSync(path.join(BUILD, 'netlify', 'functions', 'missed-call.js'), 'utf8');
  ok(/isOn\('missed_call_textback'\)/.test(fn) && /require\('\.\/_lib\/pause'\)\.install\(\)/.test(fn), 'the server asks the same switch (default ON = texts as today); pause still installed');
  ok(AUTO.valueOf({}, 'missed_call_textback') === true && AUTO.valueOf(null, 'missed_call_textback') === true, 'no row / unreadable row → ON (the server and the panel use this one rule)');
  const w = page(new Map(), { row: {} }); await w._gcAutomations.load();
  ok(w._gcAutomations.state().settings.missed_call_textback === true, 'the panel\'s switch state with no row → ON');
  ok(/if \(want && a\.group === 'safety' && !confirm\('Turn ON "'/.test(html) && /if \(!want && a\.critical && !confirm\('Turn OFF "'/.test(html), 'the panel confirms a safety switch before ON and before OFF');
}
/* ══ 5. AUTOPANEL3: the two timers that had no switch ══ */
console.log('5. AUTOPANEL3: CompanyCam % -> job % and invoice auto-mark-paid have switches (default OFF)');
{
  const cc = AUTO.BY.cc_pct_sync, mp = AUTO.BY.auto_mark_paid, js = AUTO.BY.job_stages;
  ok(cc && cc.defaultOn === false && cc.effect === 'C' && cc.group === 'rec' && cc.where === 'page' && !cc.critical, 'registry: cc_pct_sync — record change, page, OFF by default', cc);
  ok(mp && mp.defaultOn === false && mp.effect === 'C' && mp.group === 'rec' && mp.where === 'page' && !mp.critical && /guess/i.test(mp.desc), 'registry: auto_mark_paid — record change (a guess), OFF by default', mp);
  ok(/Progress-slider auto-draw/.test(js.desc) && !/milestone \/ final draws/.test(js.desc), 'job_stages says a draw because the % moved also needs progress auto-draw', js.desc);
  const mm = /\/\* AUTOREG-BEGIN \*\/\n([\s\S]*?)\/\* AUTOREG-END \*\//.exec(html);
  ok(!!mm && mm[1] === fs.readFileSync(path.join(BUILD, 'netlify', 'functions', '_lib', 'automations.js'), 'utf8'), 'the page still carries _lib/automations.js word for word');
  ok(/var STATE = \{[^}]*cc_pct_sync: [^}]*auto_mark_paid: /.test(html), 'the panel warns how many are waiting before either is switched ON');
  const CCF = between('window._gcAutoInvoiceFromProgress = function(){', '\n  };\n') + '\n  };\n';
  const MPF = between('window._gcAutoMarkPaid = function(){', '\n  };\n') + '\n  };\n';
  async function acct(row){
    const w = page(new Map(), { row }); await w._gcAutomations.load();
    const pctCalls = [], invSets = [];
    w._crm = { projects: [{ id: 'P1', name: 'Smith roof', status: 'active', pct: 10, ccProgressPct: 60 }, { id: 'P2', name: 'Done', status: 'active', pct: 50, ccProgressPct: 50 }],
      invoices: [{ id: 'I1', pid: 'P1', type: 'client', status: 'sent', amt: 5000, desc: 'Draw 1' }, { id: 'I2', pid: 'P1', type: 'client', status: 'sent', amt: 1234 }],
      projectPayments: [{ id: 'PAY1', pid: 'P1', amount: 5000, method: 'check' }] };
    w._gcSetProjectPct = (pid, v) => pctCalls.push([pid, v]);
    w._setInvoices = f => { invSets.push(f(w._crm.invoices)); };
    w.__GC_ALERT_BAR__ = null;
    vm.runInContext(CCF + MPF, w);
    w._gcAutoInvoiceFromProgress(); w._gcAutoMarkPaid();
    return { w, pctCalls, invSets, lh: w._gcAutomations.state().localHeld };
  }
  const off = await acct({});
  ok(off.pctCalls.length === 0 && (off.lh.cc_pct_sync || {}).would === 1 && /Smith roof 10% -> 60%/.test((off.lh.cc_pct_sync || {}).sample[0]), 'OFF: the job % is left alone, held "would have done 1" (Smith roof 10% -> 60%)', [off.pctCalls, off.lh.cc_pct_sync]);
  ok(off.invSets.length === 0 && !off.w._crm.projectPayments[0]._linkedInv && (off.lh.auto_mark_paid || {}).would === 1, 'OFF: no invoice marked paid, payment not linked, held "would have done 1"', [off.invSets, off.lh.auto_mark_paid]);
  const on = await acct({ cc_pct_sync: true, auto_mark_paid: true });
  ok(on.pctCalls.length === 1 && on.pctCalls[0][0] === 'P1' && on.pctCalls[0][1] === 60 && !on.lh.cc_pct_sync, 'ON: the CompanyCam % is copied to the job (P1 → 60)', on.pctCalls);
  const paid = on.invSets[0] || [];
  ok(paid.length === 2 && paid.find(i => i.id === 'I1').status === 'paid' && paid.find(i => i.id === 'I1')._autoPaid && paid.find(i => i.id === 'I2').status === 'sent', 'ON: the same-job, same-amount invoice is marked paid (as before)', paid);
  const none = page(new Map(), { row: {} }); await none._gcAutomations.load();
  none._crm = { projects: [{ id: 'P1', status: 'active', pct: 60, ccProgressPct: 60 }], invoices: [], projectPayments: [] };
  vm.runInContext(CCF + MPF, none); none._gcAutoInvoiceFromProgress(); none._gcAutoMarkPaid();
  ok(!none._gcAutomations.state().localHeld.cc_pct_sync && !none._gcAutomations.state().localHeld.auto_mark_paid, 'nothing waiting → nothing held');
}
/* ══ 6. AUTOPANEL4: the ESTIN background proposal maker / supplier-order drafter ══ */
console.log('6. AUTOPANEL4: the background proposal maker does nothing while OFF; on demand still works');
{
  const pm = AUTO.BY.proposal_maker, po = AUTO.BY.supplier_po_drafts;
  ok(pm && pm.defaultOn === true && /Sends nothing by itself/.test(pm.desc) && /Send for approval now/.test(pm.desc), 'registry: proposal_maker ON by default (owner 12/16), says it sends nothing and how to make one by hand', pm);
  ok(po && po.defaultOn === false && po.effect === 'C' && /Draft supplier orders/.test(po.desc), 'registry: supplier_po_drafts (new) OFF by default', po);
  const mm = /\/\* AUTOREG-BEGIN \*\/\n([\s\S]*?)\/\* AUTOREG-END \*\//.exec(html);
  ok(!!mm && mm[1] === fs.readFileSync(path.join(BUILD, 'netlify', 'functions', '_lib', 'automations.js'), 'utf8'), 'the page still carries _lib/automations.js word for word');
  const i0 = html.indexOf('/* __GC_PATCH_ESTIN__'), i1 = html.indexOf('</script>', i0), EST = html.slice(i0, i1);
  const SCAN = between('function scan(){\n  if (!signedIn() || D.hidden) return Promise.resolve();\n  /* __GC_PATCH_AUTOPANEL4__ */', '\n}\n') + '\n}\n';
  ok(EST.indexOf(SCAN.trim()) > 0, 'the gated scan() is the ESTIN one');
  /* every background trigger goes through scan(): 20 s after load, every 5 min, 5 s after an estimate save */
  ok(/later\(function\(\)\{ loadTpl\(\); loadPos\(\); scan\(\); pullInbox\(\); \}, 20000\);/.test(EST) && /SI\.call\(W, function\(\)\{ if \(!D\.hidden\) scan\(\); \}, 5 \* 60e3\);/.test(EST) && /function soon\(ms\)\{ if \(tmr\) return; tmr = later\(function\(\)\{ tmr = null; scan\(\); \}/.test(EST),
    'the background triggers (20 s, 5 min, after a save) all go through scan()');
  /* process() / makePOs() outside scan(): only a person's action */
  const calls = EST.split('\n').filter(l => /\bprocess\(|makePOs\(/.test(l) && !/^function (process|makePOs)\(/.test(l) && SCAN.indexOf(l) < 0);
  ok(calls.length === 5 && calls.every(l => /k === 'now'|k === 'accept'|k === 'pos'|savePending|toast\(est\.estinReview|later\(function\(\)\{ process\(estById\(est\.id\) \|\| est\); \}, 400\)/.test(l)), 'outside the background run, a proposal / PO is made only from a person\'s action (Send now, Accept, an upload, Draft supplier orders)', calls.map(l => l.trim().slice(0, 90)));
  ok(/k === 'now' && e\) \{[^\n]*process\(Object\.assign\(\{\}, e, \{ estinNow: true \}\), true\)/.test(EST) && /if \(!force && e\.estinNow !== true && \(tpl\(\)\.autoSend === false \|\| !\(window\._gcAutoGate/.test(EST), '"📨 Send for approval now" forces it; a person\'s upload / Accept passes the switch (on demand)');
  ok(/'📤 Send estimate|Send estimate/.test(html) && between('function pdfBlob(r){', '\n}\n').length > 0, '📤 Send estimate has its own PDF maker (patch ESTPDF), not the background run');
  ok(!/AUTOPANEL4/.test(between('function pdfBlob(html){', '\n}\n')), 'pdfBlob() itself is not touched (patch DESKFRAME changes it)');
  async function estScan(row, list){
    const w = page(new Map(), { row }); await w._gcAutomations.load();
    const t = { lists: 0, proc: [], pos: [] };
    const make = vm.runInContext('(function(W, D, signedIn, estList, startedAt, BOOT, sigOf, signedEstimate, canRun, paused, eligible, s, loadLists, makePOs, process){ ' + SCAN + ' return scan; })', w);
    const scan = make(w, { hidden: false }, () => true, () => list, e => e.createdAt, '2026-11-01', e => 'sig-' + e.id, e => !!e.signedAt, () => true, () => false, e => e.total > 0 ? 'ok' : 'no total yet',
      v => v == null ? '' : String(v), () => { t.lists++; return Promise.resolve(); }, e => { t.pos.push(e.id); return Promise.resolve(); }, e => { t.proc.push(e.id); return Promise.resolve(); });
    await scan();
    return Object.assign(t, { lh: w._gcAutomations.state().localHeld });
  }
  const L = [{ id: 'E1', name: 'Smith roof', createdAt: '2026-11-02', total: 9000 },
    { id: 'E2', name: 'Upload that failed', createdAt: '2026-11-02', total: 500, estinNow: true, estin: { sig: 'sig-E2', state: 'error', reason: 'PDF failed' } },
    { id: 'E3', name: 'Signed job', createdAt: '2026-11-02', total: 700, signedAt: '2026-11-02', estin: { sig: 'sig-E3', state: 'waiting' } },
    { id: 'E4', name: 'Old', createdAt: '2026-10-01', total: 100 }];
  const off = await estScan({ proposal_maker: false }, L);   /* owner 12/16: proposal_maker is ON by default — OFF is now an admin's choice */
  const dflt = await estScan({}, L);
  ok(dflt.proc.join() === 'E1,E2' && !dflt.lh.proposal_maker, 'by default (nothing saved) the proposal maker runs (ON, owner 12/16); supplier orders stay OFF', dflt);
  ok(off.lists === 0 && off.proc.length === 0 && off.pos.length === 0, 'both OFF: the background run reads no lists, makes no PDF / proposal / PO (not even the retry of a failed upload)', off);
  ok((off.lh.proposal_maker || {}).would === 2 && (off.lh.supplier_po_drafts || {}).would === 1, 'both OFF: "held: would have done 2" (proposals) and "1" (supplier orders)', off.lh);
  const on = await estScan({ proposal_maker: true }, L);
  ok(on.lists === 1 && on.proc.join() === 'E1,E2' && on.pos.length === 0 && (on.lh.supplier_po_drafts || {}).would === 1, 'proposal maker ON only: proposals made (and the failed one retried), supplier orders still held', on);
  const both = await estScan({ proposal_maker: true, supplier_po_drafts: true }, L);
  ok(both.pos.join() === 'E3' && both.proc.join() === 'E1,E2' && !both.lh.proposal_maker, 'both ON: as before (orders for the signed one, proposals for the rest)', both);
  const many = await estScan({ proposal_maker: true }, Array.from({ length: 9 }, (_, i) => ({ id: 'M' + i, createdAt: '2026-11-02', total: 1 })));
  ok(many.proc.length === 6, 'ON: still at most 6 a run', many.proc.length);
  ok(/Automatic proposals are OFF \(⚡ Automations\) — 📨 Send for approval now/.test(html) && /var STATE = \{[^}]*proposal_maker: [^}]*supplier_po_drafts: /.test(html), 'the estimate chip says automatic proposals are OFF; the panel warns how many are waiting before switching ON');
}
/* ══ 7. AUTOPANEL5: JOBFILL's "put an expense on the job whose PO is in its memo" ══ */
console.log('7. AUTOPANEL5: expense → job by the PO in its memo has a switch (default OFF); a link sticks');
{
  const a = AUTO.BY.expense_job_autofill;
  ok(a && a.name === 'Put card charges on a job by PO in the memo' && a.group === 'rec' && a.effect === 'C' && a.where === 'page' && a.defaultOn === false && !a.critical, 'registry: expense_job_autofill — record change, page, OFF by default', a);
  const mm = /\/\* AUTOREG-BEGIN \*\/\n([\s\S]*?)\/\* AUTOREG-END \*\//.exec(html);
  ok(!!mm && mm[1] === fs.readFileSync(path.join(BUILD, 'netlify', 'functions', '_lib', 'automations.js'), 'utf8'), 'the page still carries _lib/automations.js word for word');
  ok(/var STATE = \{ expense_job_autofill: /.test(html), 'the panel warns how many are waiting before it is switched ON');
  const JF = between('<script id="gc-patch-jobfill">', '</script>').replace('<script id="gc-patch-jobfill">', '');
  async function jobfill(row, role){
    const store = new Map([['grayco_user', JSON.stringify({ name: 'Wesley Johnson', role: role || 'Admin' })]]);
    const w = page(store, { row }); await w._gcAutomations.load();
    w._crm = { projects: [{ id: 'P1', name: 'Smith roof', autoPO: '24117', status: 'active', client: 'Ann Smith' }, { id: 'P2', name: 'Jones gutters', autoPO: '24120', status: 'active', client: 'Bo Jones' }],
      expenses: [{ id: 'X1', vendor: 'Lowes', desc: 'shingles PO 24117', amt: 412.5, updatedAt: '2026-11-01T10:00:00.000Z' },
        { id: 'X2', vendor: 'Home Depot', memo: 'PO 24117 / 24120', amt: 90 },
        { id: 'X3', vendor: 'Shell', desc: 'gas', amt: 40 },
        { id: 'X4', vendor: 'Lowes', desc: 'PO 24120 nails', amt: 12, overhead: true }],
      estimates: [], projectDocs: [] };
    w._setExpenses = f => { w._crm.expenses = f(w._crm.expenses); };
    w.document = Object.assign(w.document, { getElementById: () => null, querySelectorAll: () => [], querySelector: () => null, createElement: () => ({ style: {}, setAttribute(){}, appendChild(){} }), head: { appendChild(){} }, body: { appendChild(){} } });
    w.sessionStorage = { getItem: () => null, setItem(){} };
    vm.runInContext(JF, w);
    return w;
  }
  const ex = (w, id) => w._crm.expenses.find(x => x.id === id);
  const off = await jobfill({});
  const before = JSON.stringify(off._crm.expenses);
  off._gcJobFill.autofill(); await off.__run();
  const lh = off._gcAutomations.state().localHeld.expense_job_autofill || {};
  ok(JSON.stringify(off._crm.expenses) === before, 'OFF: no expense moves', off._crm.expenses);
  ok(lh.would === 1 && /^Lowes \$412\.50 → PO 24117$/.test(lh.sample[0]), 'OFF: held "would have done 1" with an example (Lowes $412.50 → PO 24117)', lh);
  const sug = off._gcJobFill.suggest(off._crm.projects[0], 'expenses');
  ok(sug.some(r => r.item.id === 'X1' && r.score >= 60), 'OFF: the job\'s 🔗 Unmatched expenses still suggests it (PO in the memo)', sug.map(r => [r.item.id, r.score]));
  off._gcJobFill.link('expenses', 'X1', 'P1', 'suggested'); await off.__run();
  const m = ex(off, 'X1');
  ok(m.pid === 'P1' && m.jobLinkedHow === 'suggested' && m.updatedAt > '2026-11-01T10:00:00.000Z' && m.updatedAt === m.jobLinkedAt, 'by hand (OFF): Link puts it on the job and stamps updatedAt', m);
  const on = await jobfill({ expense_job_autofill: true });
  const n = on._gcJobFill.autofill(); await on.__run();
  ok(n === 1 && ex(on, 'X1').pid === 'P1' && /^auto: PO 24117$/.test(ex(on, 'X1').jobLinkedHow) && !!ex(on, 'X1').updatedAt && !ex(on, 'X2').pid && !ex(on, 'X3').pid && !ex(on, 'X4').pid, 'ON: only the expense with exactly one job\'s PO moves (two POs, none, overhead stay)', on._crm.expenses);
  ok(!on._gcAutomations.state().localHeld.expense_job_autofill, 'ON: nothing held');
  const pm = await jobfill({ expense_job_autofill: true }, 'PM');
  ok(pm._gcJobFill.autofill() === 0 && !ex(pm, 'X1').pid && !pm._gcAutomations.state().localHeld.expense_job_autofill, 'a non-admin computer does nothing (as before)');
  /* the merge every list goes through: the linked copy now wins over another computer's unlinked copy */
  const UM = between('  function newer(x, prev){\n    /* SYNC-A: only real save stamps', "\n  console.log('[GC] Never-lose-data");
  const um = vm.runInNewContext('(function(window, deadSet, QALT, qRank){ ' + UM + ' return window._gcUnionMerge; })', {})({ _gcEnsureRecordIds(){} }, () => ({}), {}, () => 0);
  const stale = { id: 'X1', pid: '', vendor: 'Lowes', desc: 'shingles PO 24117', amt: 412.5, updatedAt: '2026-11-01T10:00:00.000Z' };   /* an expense on no job carries pid: '' */
  ok(um('expenses', [m], [stale])[0].pid === 'P1' && um('expenses', [stale], [m])[0].pid === 'P1', 'a stale unlinked copy from another computer no longer undoes the link (either order of the merge)');
  const unstamped = Object.assign({}, m, { updatedAt: stale.updatedAt });
  ok(!um('expenses', [unstamped], [stale])[0].pid, '(why: without the new stamp the incoming stale copy won the tie — the flapping)');
  ok(/'is listed below to link \(⚡ Automations: putting it on the job by itself is OFF\)'/.test(html), 'the Expenses tab says it is listed to link while the switch is OFF');
}
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' — ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
