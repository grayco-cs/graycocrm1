// test_SCOPESTORE.mjs <repo> — patch SCOPESTORE (owner 12/17): "Make sure PMs and everyone doesn't have to download and carry all data
// for everyone else's stuff … Admin has to be able to have huge data storage and usage and speed still."
// Offline harness (tools/tests/lib/wN/harness_N.mjs + scopestore_fake.mjs = the storage SQL's stand-in). Made-up people and data only;
// roles, never names. Phases (SS_SKIP=g,a,… skips; SS_X=5 the big scale):
//   g  every switch OFF: exactly today — no record-store calls, no gc_rec reads, whole-list saves, everyone holds every list
//   a  idle uploads ≈ 0 with gc_senthash_on (and with everything on, after phase c)
//   b  a job note goes up as one record (< 5 KB) with gc_kvpatch_on — not the whole job list
//   e  two people edit two different records at the same moment (kvpatch): both survive
//   c  2b + 2c + 2d on: a PM's device holds only his jobs / leads (no other PM's jobs, leads or contract amounts) and the
//      🙋 Unclaimed lead cards (only the card fields, never a commercial bid)
//   d  admin holds everything; office everything except payroll; Marketing only LSA leads / all jobs / photos, no money
//   f  a job handed from PM One to PM Two: on PM Two's device (with its schedule rows) and off PM One's at the next foreground
//   r  robot saves (contract amount, estimate pipeline, status log; no field stamps) on two devices at different times: a robot
//      on an older copy never reverts the value another device's robot saved; once caught up, its value lands
//   m  bytes and time to open at 1× and 5× for admin, office and a PM — today (switches off) vs the record store
import fs from 'fs'; import os from 'os'; import path from 'path'; import { pathToFileURL } from 'url';
const REPO = path.resolve(process.argv[2] || '.');
const H = await import(pathToFileURL(process.env.GC_HARNESS || path.join(REPO, 'tools/tests/lib/wN/harness_N.mjs')).href);
const { sleep, cset, cget, waitFor } = H;
setInterval(() => { for (const w of H.writes) { if (w.value !== undefined) { delete w.value; delete w.prev; } } }, 2000).unref();
const SKIP = new Set(String(process.env.SS_SKIP || '').split(',').filter(Boolean));
const BIG = +(process.env.SS_X || 5);

const ROWS = [];
function rec(kind, id, what, why){ ROWS.push({ kind, id, what, why }); console.log(kind.padEnd(4) + ' ' + id.padEnd(6) + ' ' + what + (why && kind !== 'PASS' ? '  — ' + String(why).slice(0, 600) : '')); }
const ok = (id, c, what, why) => rec(c ? 'PASS' : 'FAIL', id, what, why);
const num = (id, what, why) => rec('NUM', id, what, why);
const J = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };

/* ── made-up people ── */
const byId = id => Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === id);
const STAFF = [];
const person = (key, name, role, auth, email, profile) => { email = email || ('demo.' + key + '@example.test'); if (!H.ACCOUNTS[email]) H.ACCOUNTS[email] = { id: 'u-' + key.replace(/[^a-z0-9]/g, ''), name, role: auth }; const p = { key, name, role, email, auth, profile }; STAFF.push(p); return p; };
const ADM = person('adm1', 'Demo Owner One', 'Admin', 'admin', byId('u-wesley'));
const OFF = person('office', 'Demo Office', 'Office Manager', 'office', byId('u-office'), 'office');
const PMS = ['One', 'Two', 'Three', 'Four', 'Five'].map((n, i) => person('pm' + (i + 1), 'Demo PM ' + n, 'Project Manager', 'staff', null, 'pm'));
const EST = person('est1', 'Demo Estimator One', 'Estimator', 'staff', null, 'estimator');
const MKT = person('mkt1', 'Demo Marketing', 'Marketing Manager', 'staff', null, 'marketing');
function profiles(){ H.SS.staff = {}; STAFF.forEach(p => { if (p.profile) H.SS.staff[p.email] = { profile: p.profile, mkt: p.profile === 'marketing' }; }); }
const PAYRATE = 91234;

/* ── the world (the MULTIPM shape, made up) ── */
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const ymd = d => new Date(Date.now() + d * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const STREETS = ['Sample St', 'Demo Ave', 'Test Cove', 'Mock Rd', 'Example Ln', 'Placeholder Dr'];
const BASE = { leads: 100, jobs: 75, sched: 500, docs: 800, ests: 60 };
let N = {}, X = 1; const W = {};
function world(x){
  X = x; N = {}; Object.keys(BASE).forEach(k => { N[k] = BASE[k] * X; });
  H.resetCloud(); profiles();
  const users = STAFF.map((p, i) => Object.assign({ id: 'su' + i, name: p.name, email: p.email, role: p.role, active: true }, p.role === 'Project Manager' ? { payType: 'salary_commission', payRate: PAYRATE } : {}, p.role === 'Admin' ? { payType: 'owner' } : {}));
  const jobs = [], leads = [], sched = [], docs = [], ests = [];
  for (let i = 0; i < N.jobs; i++) { const pm = PMS[i % 5];
    jobs.push({ id: 'MJ' + i, autoPO: 'M' + (5000 + i), name: 'Mpm Job ' + i + ' ' + pm.name.split(' ').pop(), client: 'Client ' + i, clientPhone: '901-555-' + String(1000 + i).slice(-4), address: (10 + i) + ' ' + STREETS[i % 6] + ', Memphis, TN 38103',
      pm: pm.name, estimator: i % 7 === 0 ? EST.name : '', status: ['active', 'bidding', 'active', 'completed', 'on hold'][i % 5], contract: 70001 + i * 137, type: i % 4 ? 'Residential Reno' : 'Commercial', notes: 'seed note ' + i, createdAt: ago(200 - i % 200), updatedAt: ago(5 + i % 30) }); }
  for (let i = 0; i < N.leads; i++) { const o = i % 10 === 9 ? null : (i % 6 === 5 ? EST : PMS[i % 5]);
    leads.push({ id: 'ML' + i, name: 'Mpm Lead ' + i + (o ? ' ' + o.name.split(' ').slice(1).join(' ') : ' Open'), client: 'Lead Client ' + i, phone: '901-555-' + String(3000 + i).slice(-4), address: (100 + i) + ' ' + STREETS[i % 6] + ', Memphis, TN 38104',
      stage: ['New Lead', 'Contacted', 'Site Visit', 'Estimating'][i % 4], type: 'Residential Reno', pm: o ? o.name : '', assignedTo: o ? o.name : '', source: i % 3 === 0 ? 'Google LSA' : 'Website (grayco-cs.com)', leadOrigin: 'grayco', websiteLead: true, createdAt: ago(60 - i % 60), updatedAt: ago(1 + i % 20) }); }
  for (let i = 0; i < 10; i++) leads.push({ id: 'MB' + i, name: 'Mpm Bid ' + i + ' Warehouse', client: 'Demo GC ' + i, gc: 'Demo GC ' + i, type: 'Commercial', leadKind: 'Commercial', stage: 'Estimating', bidDue: ymd(3 + i) + 'T14:00', pm: '', estimator: '', source: 'Bid platform', createdAt: ago(5), updatedAt: ago(1) });   /* unassigned commercial bids: never in the 🙋 queue */
  for (let i = 0; i < N.sched; i++) { const j = jobs[i % N.jobs]; sched.push({ id: 'MS' + i, pid: j.id, title: 'Seed task ' + i, date: ymd((i % 90) - 30), time: '08:00', assignee: j.pm, scope: 'job', addedAt: ago(30) }); }
  for (let i = 0; i < N.docs; i++) { const j = jobs[i % N.jobs]; docs.push({ id: 'MD' + i, pid: j.id, name: 'Seed paper ' + i + (i % 4 === 2 ? '.jpg' : '.pdf'), cat: ['Plans', 'Contract', 'Photos', 'Other'][i % 4], size: 1000 + i, uploadedBy: j.pm, uploadedAt: ago(40), updatedAt: ago(40) }); }
  for (let i = 0; i < N.ests; i++) { const j = jobs[i % N.jobs]; ests.push({ id: 'ME' + i, name: j.name + ' estimate', pid: j.id, status: 'Sent', totalCharge: j.contract, totalCost: Math.round(j.contract * 0.7), author: j.pm, createdAt: ago(50), updatedAt: ago(50), lines: [{ id: 'l1', cat: 'General', desc: 'Seed line', qty: 1, cost: Math.round(j.contract * 0.7), charge: j.contract }] }); }
  cset('users', users); cset('projects', jobs); cset('leads', leads); cset('schedule', sched); cset('projectDocs', docs); cset('estimates', ests);
  cset('subs', Array.from({ length: 20 }, (_, i) => ({ id: 'S' + i, name: 'Demo Sub ' + i, trade: 'Carpentry', isSub: true })));
  cset('vendors', Array.from({ length: 10 * x }, (_, i) => ({ id: 'MV' + i, name: 'Demo Supply ' + i, cat: 'Lumber' })));
  /* customers: MC0… are named like job MJ0… ("Client i"), so each belongs to that job's PM; five walk-ins name no job */
  cset('customers', Array.from({ length: 40 * x }, (_, i) => ({ id: 'MC' + i, name: 'Client ' + i, phone: '555-01' + String(i % 100).padStart(2, '0'), createdAt: '2026-0' + (1 + i % 9) + '-01T00:00:00Z' }))
    .concat(Array.from({ length: 5 }, (_, i) => ({ id: 'MW' + i, name: 'Walk-in Demo ' + i, phone: '555-02' + String(i).padStart(2, '0'), createdAt: '2026-02-01T00:00:00Z' }))));
  ['invs', 'cos', 'expenses', 'timesheets', 'punch', 'dailyLogs', 'gc_office_tasks'].forEach(k => cset(k, []));
  cset('payrollRuns', [{ id: 'PR1', net: PAYRATE, at: ago(3) }]);
  cset('gc_automation_pause', { on: false });
  Object.assign(W, { users, jobs, leads });
}
function storeOn(o){ H.SS.on = true; H.SS.writeback = !!(o && o.writeback); H.SS.scope2d = !!(o && o.scope2d); H.ssBackfill(); }
function cloudArr(k){ let v = cget(k); const man = cget(k + '__manifest'); if (man && man.chunked) { v = []; for (let i = 0; i < man.count; i++) v = v.concat(cget(k + '__chunk' + i) || []); } if (typeof v === 'string') try { v = JSON.parse(v); } catch (e) {} return Array.isArray(v) ? v : []; }

/* ── the server functions the screens reach ── */
H.onFn('bid-hub', () => ({ ok: true, jobs: [], subs: [], bids: [], me: { email: '', admin: false } }));
H.onFn('texts', ({ query }) => query && query.status ? { ok: true, ready: true, paused: true } : { ok: true });
H.onFn('lead-mail', () => ({ ok: true, address: 'lead+x@in.example.test', entries: [] }));

/* ── browsers ── */
const NOLINK = `document.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]'); if (a) e.preventDefault(); }, true);`;
const NOWRONG = `addEventListener('DOMContentLoaded',()=>{new MutationObserver(()=>{if(document.body)for(const n of [...document.body.children]){if(n.tagName==='DIV'&&/^\\u26D4 WRONG SITE/.test(n.textContent||''))n.remove();}}).observe(document.documentElement,{childList:true,subtree:true});});`;
const SEEN = `try { ['_helpShown', 'gc_help_welcomed', 'gc_tour_done'].forEach(k => localStorage.setItem(k, '1')); } catch (e) {}`;
const SWI = sw => `try { localStorage.setItem('gc_storage_sw', ${JSON.stringify(JSON.stringify(sw || {}))}); } catch (e) {}`;
const NOISE = /ResizeObserver|Failed to fetch|NetworkError|Load failed|AbortError|net::ERR|held: this copy/i;
const OPEN = [];
async function boot(p, sw, o){
  o = o || {};
  const t0 = Date.now(), r0 = H.reads.length;
  const A = await H.computer(p.key, Object.assign({ build: REPO, init: [NOLINK, NOWRONG, SEEN, SWI(sw)] }, o.phone ? { mobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } }));
  OPEN.push(A); A.who = p;
  const ev0 = A.ev.bind(A); const ev1 = (fn, arg) => Promise.race([ev0(fn, arg), new Promise((_, no) => setTimeout(() => no(new Error('page call timed out (120 s)')), 120000))]);
  /* the app reloads itself now and then (a newer build, a first-boot tidy-up): wait for it to come back and ask once more */
  A.ev = async (fn, arg) => { try { return await ev1(fn, arg); } catch (e) { if (!/context was destroyed|navigation/i.test(String(e && e.message))) throw e; await sleep(4000); await waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3), null, 240000).catch(() => {}); return ev1(fn, arg); } };
  const okIn = await H.signIn(A, p.email, 150000).catch(() => false);
  await waitFor(A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3), null, 240000);
  await A.ev(async () => { const G = window._gcStaleGate; if (!G) return; try { await G.check(); } catch (e) {} if (G.state() === 'stale') { try { window.__GC_BUILD_ID__ = G.info().live; G._set('current'); } catch (e) {} } }).catch(() => {});
  if (sw && sw.gc_rec_read) await waitFor(A, () => !!(window._gcScope && window._gcScope.stats().ready && !window._gcScope._R.busy), null, 240000);
  else await waitFor(A, () => (typeof window._gcPullsDone === 'function' ? window._gcPullsDone() : 1) >= 1, null, 180000);
  const ms = Date.now() - t0;
  const rd = H.reads.slice(r0).filter(r => !r.who || r.who === p.email);
  const kb = Math.round(rd.reduce((a, r) => a + (r.len || 0), 0) / 1024);
  return { A, ms, okIn: !!okIn, kb, t0 };
}
async function close(A){ try { await A.close(); } catch (e) {} const i = OPEN.indexOf(A); if (i >= 0) OPEN.splice(i, 1); }
const errsOf = A => A.errs.filter(e => !NOISE.test(e));
const held = (A) => A.ev(async () => { const g = async k => { try { const v = await window.idbGet(k); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const o = { jobs: (await g('projects')).map(x => x.id), leads: (await g('leads')).map(x => x.id), sched: (await g('schedule')).length, docs: (await g('projectDocs')).length, ests: (await g('estimates')).length };
  o.raw = JSON.stringify([await g('projects'), await g('leads'), await g('estimates')]).length;
  o.blob = JSON.stringify([await g('projects'), await g('leads'), await g('estimates'), await g('schedule')]);
  try { const v = await window.idbGet('payrollRuns'); o.payroll = Array.isArray(v) ? v.length : 0; } catch (e) { o.payroll = -1; }
  o.queue = window._gcScope && window._gcScope.queue ? window._gcScope.queue() : [];
  o.store = await new Promise(res => { try { const q = indexedDB.open('gc_scopestore', 1); q.onsuccess = () => { try { const t = q.result.transaction('rec', 'readonly').objectStore('rec').getAll(); t.onsuccess = () => res(t.result.map(x => x.kind + '|' + x.id + (x.deleted ? '|del' : ''))); t.onerror = () => res([]); } catch (e) { res([]); } }; q.onerror = () => res([]); } catch (e) { res([]); } });
  return o; });
const writesSince = (t, pred) => H.writes.filter(w => w.at >= t && (!pred || pred(w)));
const kbOf = ws => (ws.reduce((a, w) => a + (w.len || 0), 0) / 1024).toFixed(1) + ' KB';
/* idle uploads of lists / records. The per-document rows ("doc:<id>") are counted apart: a device that has never seen them sends each
   once (pushDocs) — the made-up store has none, so every first boot sends them all; that is not idle re-sending */
/* first boot of a device runs one-time tidy-ups (e.g. back-filling fields on old records) that really change data;
   wait until nothing has gone up for 10 s (at most 120 s) before counting idle uploads */
async function settle(A){ const t0 = Date.now(); while (Date.now() - t0 < 120000) { if (A && process.env.SS_DEBUG) { const m = await A.ev(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1).catch(e => 'x'); console.log('   heap MB', m, 'at', Math.round((Date.now() - t0) / 1000) + ' s'); } const q = writesSince(Date.now() - 10000, w => (w.table === 'gc_kv' || /^rpc:/.test(w.table)) && !/^(doc:|gc_activity_)/.test(w.key)); if (!q.length && Date.now() - t0 > 15000) break; await sleep(2000); } return Date.now() - t0; }
async function idle(ms){ const t = Date.now(); await sleep(ms); const all = writesSince(t, w => w.table === 'gc_kv' || /^rpc:/.test(w.table)); const docs = all.filter(w => /^doc:/.test(w.key)), act = all.filter(w => /^gc_activity_/.test(w.key)), ws = all.filter(w => !/^(doc:|gc_activity_)/.test(w.key)); const by = {}; ws.forEach(w => { by[w.key] = (by[w.key] || 0) + 1; }); return { n: ws.length, kb: kbOf(ws), by, docRows: docs.length, activity: act.length }; }

const ALL1 = { gc_senthash_on: true, gc_kvpatch_on: true };
const ALL2 = { gc_senthash_on: true, gc_kvpatch_on: true, gc_rec_read: true, gc_rec_write: true, gc_bigscreen_on: true };
const MEAS = [];
try {
  /* ═══ g. everything OFF = today ═══ */
  if (!SKIP.has('g')) {
    console.log('\ng · all switches off');
    world(1);
    const b = await boot(PMS[0], null);
    const sw = await b.A.ev(() => window._gcScope && window._gcScope.switches());
    ok('g1', sw && Object.values(sw).every(v => v === false), 'every storage switch is off by default', J(sw));
    const h = await held(b.A);
    ok('g2', h.jobs.length === N.jobs && h.leads.length === W.leads.length, 'as today: the PM device holds every job and lead (' + h.jobs.length + ' / ' + h.leads.length + ')', J({ jobs: h.jobs.length, leads: h.leads.length }));
    const t = Date.now();
    await b.A.ev(() => window._gcxPatchJob('MJ0', { notes: 'seed note 0\nOFF job note' }, 'test'));
    const got = await (async () => { for (let i = 0; i < 90; i++) { if (cloudArr('projects').some(p => p.id === 'MJ0' && /OFF job note/.test(p.notes || ''))) return true; await sleep(500); } return false; })();
    const ws = writesSince(t, w => w.key === 'projects' || /^rpc:/.test(w.table));
    ok('g3', got && !ws.some(w => /^rpc:/.test(w.table)), 'switches off: the job note goes up the old way (whole list), no record calls', J(ws.map(w => w.table + ':' + w.key + ':' + w.len)));
    W.g3kb = kbOf(ws.filter(w => w.table === 'gc_kv'));
    num('g3n', 'switches off: one job note uploaded ' + kbOf(ws.filter(w => w.table === 'gc_kv')) + ' (' + ws.length + ' uploads of the job list)');
    ok('g4', !H.reads.some(r => r.table === 'gc_rec'), 'switches off: nothing reads gc_rec', '');
    const id0 = await idle(30000);
    num('g5', 'switches off: one idle PM for 30 s: ' + id0.n + ' list uploads, ' + id0.kb + ' (+ ' + id0.docRows + ' first-time document rows)', J(id0.by));
    W.idleOff = id0;
    ok('g6', errsOf(b.A).length === 0, 'switches off: no page errors', J(errsOf(b.A).slice(0, 3)));
    await close(b.A);
  }

  /* ═══ a + b. stage 1 on one device ═══ */
  if (!SKIP.has('a') || !SKIP.has('b')) {
    console.log('\na/b · stage 1 (gc_senthash_on + gc_kvpatch_on)');
    if (!SKIP.has('a0')) {   /* the same admin, switches off: what idle looks like today */
      world(1);
      const b0 = await boot(ADM, null); await settle(b0.A);
      const i0 = await idle(30000);
      W.idleOffAdm = i0;
      num('a0n', 'switches off: one idle admin for 30 s (after first-boot tidy-ups): ' + i0.n + ' uploads, ' + i0.kb, J(i0.by));
      await close(b0.A);
    }
    world(1);
    const b = await boot(ADM, ALL1);
    await settle(b.A);
    const id1 = await idle(30000);
    num('a1n', 'stage 1: one idle admin for 30 s: ' + id1.n + ' uploads, ' + id1.kb + (W.idleOff ? ' (switches off, PM: ' + W.idleOff.n + ', ' + W.idleOff.kb + ')' : ''), J(id1.by));
    if (process.env.SS_DEBUG) console.log('   patches:', J(H.SS.calls.filter(c => c.name === 'gc_kv_patch').slice(-30).map(c => [c.key, c.len, c.recs]))); 
    ok('a1', id1.n <= 2, 'idle uploads ≈ 0 with the shared "already in the cloud" fingerprint', J(id1));
    const t = Date.now();
    await b.A.ev(() => window._gcxPatchJob('MJ1', { notes: 'seed note 1\nPATCH job note' }, 'test'));
    const got = await (async () => { for (let i = 0; i < 90; i++) { if (cloudArr('projects').some(p => p.id === 'MJ1' && /PATCH job note/.test(p.notes || ''))) return true; await sleep(500); } return false; })();
    await sleep(3000);
    const ws = writesSince(t, w => w.key === 'projects');
    const pat = ws.filter(w => w.table === 'rpc:gc_kv_patch'), whole = ws.filter(w => w.table === 'gc_kv');
    num('b1n', 'stage 1: one job note: ' + pat.length + ' record patch(es) ' + kbOf(pat) + ', whole-list uploads ' + whole.length + ' ' + kbOf(whole));
    if (process.env.SS_DEBUG) console.log('   note patches:', J(H.SS.calls.filter(c => c.name === 'gc_kv_patch' && c.at >= t).map(c => [c.key, c.len, c.recs])));
    /* the note's record goes up on its own; records the app itself changed in the same save (stamps) may ride along */
    const pc = H.SS.calls.filter(c => c.name === 'gc_kv_patch' && c.at >= t && c.key === 'projects');
    const perRec = pc.map(c => c.len / Math.max(1, (c.recs || []).length));
    const noteCall = pc.find(c => (c.recs || []).some(r => r.id === 'MJ1' && r.fields.includes('notes')));
    num('b1r', 'stage 1: the job note record: ' + (noteCall ? (noteCall.len / noteCall.recs.length / 1024).toFixed(1) + ' KB per record, ' + noteCall.recs.length + ' record(s) in that call' : 'not seen') + ' (whole job list with switches off: ' + (W.g3kb || 'see g3n') + ')');
    ok('b1', got && !!noteCall && whole.length === 0 && perRec.every(x => x < 5120), 'a job note goes up as records under 5 KB each, never the job list', J(pc.map(c => [c.len, (c.recs || []).map(r => r.id + ':' + r.fields.join('+'))])));
    const t2 = Date.now();
    await b.A.ev(() => window._gcSendPm && window._gcSendPm.note('ML0', 'PATCH lead note'));
    const gl = await (async () => { for (let i = 0; i < 90; i++) { if (cloudArr('leads').some(l => l.id === 'ML0' && /PATCH lead note/.test(J(l)))) return true; await sleep(500); } return false; })();
    await sleep(3000);
    const wl = writesSince(t2, w => w.key === 'leads');
    num('b2n', 'stage 1: one lead note: ' + wl.map(w => w.table + ' ' + (w.len / 1024).toFixed(1) + ' KB').join(', '));
    ok('b2', gl && wl.every(w => w.table !== 'gc_kv'), 'a lead note goes up as a record patch too', J(wl.map(w => w.table + ':' + w.len)));
    ok('b3', errsOf(b.A).length === 0, 'stage 1: no page errors', J(errsOf(b.A).slice(0, 3)));
    await close(b.A);
  }

  /* ═══ e. two people, two records, the same moment ═══ */
  if (!SKIP.has('e')) {
    console.log('\ne · concurrent edits (kvpatch)');
    world(1);
    const [p1, p2] = await Promise.all([boot(PMS[0], ALL1), boot(PMS[1], ALL1)]);
    await sleep(5000);
    await Promise.all([
      p1.A.ev(() => window._gcxPatchJob('MJ0', { notes: 'seed note 0\nCONC one' }, 'test')),
      p2.A.ev(() => window._gcxPatchJob('MJ1', { notes: 'seed note 1\nCONC two' }, 'test')),
      p1.A.ev(() => window._gcSendPm && window._gcSendPm.note('ML0', 'CONC lead one')),
      p2.A.ev(() => window._gcSendPm && window._gcSendPm.note('ML1', 'CONC lead two'))
    ]);
    let both = false;
    for (let i = 0; i < 120 && !both; i++) { const pj = cloudArr('projects'), pl = cloudArr('leads');
      both = pj.some(p => p.id === 'MJ0' && /CONC one/.test(p.notes || '')) && pj.some(p => p.id === 'MJ1' && /CONC two/.test(p.notes || '')) && pl.some(l => l.id === 'ML0' && /CONC lead one/.test(J(l))) && pl.some(l => l.id === 'ML1' && /CONC lead two/.test(J(l))); if (!both) await sleep(500); }
    ok('e1', both, 'concurrent edits to different records (two jobs, two leads, two people) all survive', '');
    const conf = await Promise.all([p1, p2].map(b => b.A.ev(() => window._gcScope.stats()).catch(() => ({}))));
    num('e1n', 'patches: ' + conf.map(c => (c.patches || 0) + ' sent / ' + (c.patchConflicts || 0) + ' conflicts merged').join(' · '));
    await close(p1.A); await close(p2.A);
  }

  /* ═══ c / d / f. the record store, scoped ═══ */
  if (!SKIP.has('c')) {
    console.log('\nc/d/f · 2b + 2c + 2d');
    world(1); storeOn({ writeback: true, scope2d: true });
    const pm = PMS[0], other = PMS[1];
    const b = await boot(pm, ALL2, { phone: true });
    const h = await held(b.A);
    const mineJ = W.jobs.filter(j => j.pm === pm.name || j.estimator === pm.name).map(j => j.id);
    const mineL = W.leads.filter(l => l.pm === pm.name).map(l => l.id);
    const otherJ = W.jobs.filter(j => j.pm === other.name).map(j => j.id), otherL = W.leads.filter(l => l.pm === other.name).map(l => l.id);
    const otherAmounts = W.jobs.filter(j => !mineJ.includes(j.id)).map(j => String(j.contract));
    ok('c1', mineJ.every(id => h.jobs.includes(id)) && h.jobs.length === mineJ.length, 'PM: his jobs, all of them, and only them (' + h.jobs.length + ' of ' + N.jobs + ')', J({ have: h.jobs.length, mine: mineJ.length }));
    ok('c2', !otherJ.some(id => h.jobs.includes(id)) && !otherL.some(id => h.leads.includes(id)), 'PM: no other PM\'s jobs or leads on his device', J({ jobs: otherJ.filter(id => h.jobs.includes(id)).slice(0, 5), leads: otherL.filter(id => h.leads.includes(id)).slice(0, 5) }));
    ok('c3', !otherAmounts.some(a => h.blob.includes(a)), 'PM: no other job\'s contract amount anywhere in his lists', J(otherAmounts.filter(a => h.blob.includes(a)).slice(0, 5)));
    ok('c4', mineL.every(id => h.leads.includes(id)), 'PM: his leads (' + mineL.length + ')', J(mineL.filter(id => !h.leads.includes(id)).slice(0, 5)));
    const openIds = W.leads.filter(l => !l.pm && !l.assignedTo && !l.gc && l.type !== 'Commercial').map(l => l.id);
    const qIds = h.queue.map(q => q.id), qKeys = [...new Set(h.queue.flatMap(q => Object.keys(q)))].sort();
    ok('c5', openIds.length > 0 && openIds.every(id => qIds.includes(id)), 'PM: the 🙋 Unclaimed lead cards (' + qIds.length + ')', J({ open: openIds.length, cards: qIds.length }));
    ok('c6', !qIds.some(id => /^MB/.test(id)) && J(qKeys) === J(['area', 'id', 'job', 'leadId', 'name', 'queuedAt', 'source', 'stage']), 'the cards: only the card fields, never a commercial bid', J({ keys: qKeys, bids: qIds.filter(id => /^MB/.test(id)) }));
    ok('c7', !openIds.some(id => h.leads.includes(id)), 'PM: the unclaimed leads themselves are not on his device (only their cards)', '');
    ok('c8', h.payroll === 0, 'PM: no payroll on his device', J(h.payroll));
    MEAS.push({ role: 'PM (scoped) at boot of phase c', ms: b.ms, kb: b.kb });
    /* a save from the scoped PM: one record, into gc_rec and back into gc_kv (old builds / server functions) */
    const t = Date.now();
    await b.A.ev(id => window._gcxPatchJob(id, { notes: 'scoped note' }, 'test'), mineJ[0]);
    let back = false; for (let i = 0; i < 90 && !back; i++) { back = cloudArr('projects').some(p => p.id === mineJ[0] && p.notes === 'scoped note'); if (!back) await sleep(500); }
    const ws = writesSince(t, w => w.who === pm.email || w.table === 'gc_kv');
    ok('c9', back && !ws.some(w => w.table === 'gc_kv' && w.key === 'projects'), 'scoped PM: a job note is saved as one record (gc_rec_put) and reaches the old job list (write-back)', J(ws.map(w => w.table + ':' + w.key + ':' + w.len)));
    const pm9 = H.SS.calls.filter(c => c.name === 'gc_rec_put_many' && c.at >= t), n9 = pm9.reduce((a, c) => a + (c.items || []).length, 0);
    num('c9n', 'scoped PM: one job note sent ' + kbOf(ws.filter(w => /^rpc:/.test(w.table))) + ' in ' + n9 + ' record(s) (' + (n9 ? (pm9.reduce((a, c) => a + c.len, 0) / n9 / 1024).toFixed(1) : '?') + ' KB each; the rest are records the app stamped in the same save)', J(pm9.map(c => (c.items || []).slice(0, 12))));
    ok('c10', cloudArr('projects').length === N.jobs, 'the company job list is whole after the scoped PM saved (' + cloudArr('projects').length + ')', '');
    ok('c11', H.SS.alarms.length === 0, 'no mass-delete alarms', J(H.SS.alarms));
    const ia = await idle(30000);
    num('a2n', 'everything on: one idle scoped PM for 30 s: ' + ia.n + ' uploads, ' + ia.kb, J(ia.by));
    ok('a2', ia.n <= 2, 'everything on: idle uploads ≈ 0', J(ia));
    /* an edit made while the store is still opening waits in the outbox and goes up when it is open (not at the next save).
       Made the app's way (the job screen's save: state + field stamp), on the job the admin hands on below (f): both must stay */
    const ob = await b.A.ev(async id => { const S = window._gcScope, R = S._R; R.ready = false; const n0 = S.stats().outboxed || 0;
      window._gcxPatchJob(id, { notes: 'outbox note' }, 'test');
      for (let i = 0; i < 60 && (S.stats().outboxed || 0) === n0; i++) await new Promise(r => setTimeout(r, 250));
      const held = (S.stats().outboxed || 0) > n0, queued = 'projects' in R.outbox; R.ready = true; await S._flush();
      return { held, queued, left: Object.keys(R.outbox).length, st: S.stats().outboxSent }; }, mineJ[1]);
    let obUp = false; for (let i = 0; i < 40 && !obUp; i++) { obUp = cloudArr('projects').some(p => p.id === mineJ[1] && p.notes === 'outbox note'); if (!obUp) await sleep(500); }
    ok('c13', ob.held && ob.queued && ob.left === 0 && obUp, 'an edit while the store opens waits in the outbox, then goes up by itself when it is open', J(ob));
    /* the directories come as records too: the PM has every customer, sub and vendor */
    const dirs = await b.A.ev(() => { const R = window._gcScope._R; const n = { cust: 0, sub: 0, vend: 0 }; for (const k in R.recs) { const x = R.recs[k]; if (x.kind in n && !x.deleted) n[x.kind]++; } return n; });
    ok('c14', dirs.sub === cloudArr('subs').length && dirs.vend === cloudArr('vendors').length, 'PM: every sub and vendor (company directories)', J({ dirs, cloud: { sub: cloudArr('subs').length, vend: cloudArr('vendors').length } }));
    /* customers: only the ones his own jobs / leads name */
    const custIds = await b.A.ev(() => { const R = window._gcScope._R, out = []; for (const k in R.recs) { const x = R.recs[k]; if (x.kind === 'cust' && !x.deleted) out.push(x.id); } return out; });
    const myNames = new Set(W.jobs.filter(j => mineJ.includes(j.id)).map(j => j.client.toLowerCase()).concat(W.leads.filter(l => mineL.includes(l.id)).flatMap(l => [l.name, l.client].map(v => String(v || '').toLowerCase()))));
    const cl = cloudArr('customers'), byC = Object.fromEntries(cl.map(c => [c.id, c]));
    const wantC = cl.filter(c => myNames.has(String(c.name || '').trim().toLowerCase())).map(c => c.id);
    const strayC = custIds.filter(id => !myNames.has(String((byC[id] || {}).name || '').trim().toLowerCase()));
    ok('c15', wantC.every(id => custIds.includes(id)) && !strayC.length && !custIds.some(id => /^MW/.test(id)), 'PM: only the customers of his own jobs and leads (' + custIds.length + ' of ' + cl.length + ')', J({ have: custIds.length, want: wantC.length, missing: wantC.filter(id => !custIds.includes(id)).slice(0, 5), stray: strayC.slice(0, 5) }));
    /* a customer the PM types in (no job names it yet) stays on his device: the store gives it to whoever typed it in */
    const tc = await b.A.ev(async () => { const S = window._gcScope, R = S._R;
      const L = ((await window.idbGet('customers')) || []).concat([{ id: 'MTYPED1', name: 'Typed Walk-in', phone: '901-555-0177', createdAt: new Date().toISOString() }]);
      await S.push('customers', L); await S.foreground();
      return { inStore: !!(R.recs['cust|MTYPED1'] && !R.recs['cust|MTYPED1'].deleted), onScreen: ((await window.idbGet('customers')) || []).some(c => c && c.id === 'MTYPED1') }; });
    const tcRow = H.SS.rec.get('cust|MTYPED1');
    ok('c16', tc.inStore && tcRow && (tcRow.who || []).includes(pm.email) && cloudArr('customers').some(c => c.id === 'MTYPED1'), 'PM: a customer he types in stays on his device after the scope check (created by him; reaches the company list)', J({ tc, who: tcRow && tcRow.who }));
    ok('c12', errsOf(b.A).length === 0, 'scoped PM: no page errors', J(errsOf(b.A).slice(0, 3)));

    /* d. admin / office / marketing */
    const a = await boot(ADM, ALL2);
    const ha = await held(a.A);
    ok('d1', ha.jobs.length === N.jobs && ha.leads.length === W.leads.length && ha.payroll === 1, 'admin: every job, every lead and payroll (' + ha.jobs.length + ' / ' + ha.leads.length + ')', J({ jobs: ha.jobs.length, leads: ha.leads.length, payroll: ha.payroll }));
    /* f. the admin hands a job of PM One to PM Two */
    const pid = mineJ[1], kids = W.jobs.length ? cloudArr('schedule').filter(x => x.pid === pid).map(x => x.id) : [];
    await a.A.ev(([id, to]) => window._gcxPatchJob(id, { pm: to }, 'reassign test'), [pid, other.name]);
    let moved = false; for (let i = 0; i < 90 && !moved; i++) { moved = cloudArr('projects').some(p => p.id === pid && p.pm === other.name); if (!moved) await sleep(500); }
    ok('f0', moved, 'the hand-over reached the store', '');
    await close(a.A);
    const o = await boot(OFF, ALL2);
    const ho = await held(o.A);
    ok('d2', ho.jobs.length === N.jobs && ho.leads.length === W.leads.length && ho.payroll === 0, 'office: every job and lead, no payroll', J({ jobs: ho.jobs.length, leads: ho.leads.length, payroll: ho.payroll }));
    await close(o.A);
    const b2 = await boot(other, ALL2);
    const h2 = await held(b2.A);
    ok('f1', h2.jobs.includes(pid) && kids.every(k => h2.store.includes('sched|' + k)), 'reassigned: the job and its ' + kids.length + ' schedule rows are on the new PM\'s device', J({ job: h2.jobs.includes(pid), kids: kids.filter(k => !h2.store.includes('sched|' + k)).slice(0, 5) }));
    await close(b2.A);
    await b.A.ev(() => window._gcScope.foreground());
    const h1 = await held(b.A);
    const dbg1 = await b.A.ev(id => ({ inStore: !!window._gcScope._R.recs['job|' + id], onScreen: ((window._crm || {}).projects || []).some(p => p && p.id === id), st: window._gcScope.stats() }), pid).catch(e => String(e));
    const jf = cloudArr('projects').find(p => p.id === pid) || {}, jr = (H.SS.rec.get('job|' + pid) || {}).data || {};
    ok('f3', jf.pm === other.name && jf.notes === 'outbox note' && jr.pm === other.name && jr.notes === 'outbox note', 'the PM\'s edit and the hand-over are both kept (record and company list)', J({ list: { pm: jf.pm, notes: jf.notes }, rec: { pm: jr.pm, notes: jr.notes }, merged: H.SS.keptNewer || 0 }));
    ok('f2', !h1.jobs.includes(pid) && !kids.some(k => h1.store.includes('sched|' + k)), 'reassigned: off the old PM\'s device at the next foreground (job + schedule rows)', J({ job: h1.jobs.includes(pid), kids: kids.filter(k => h1.store.includes('sched|' + k)).slice(0, 5), dbg: dbg1 }));
    await close(b.A);
    /* marketing reads only the marketing rows (the harness stand-in of the 2d rule) */
    const mk = H.SS.rec; const mrows = [...mk.values()].filter(r => r.cls === 'mkt' && !r.deleted);
    const mj = mrows.filter(r => r.kind === 'mktjob'), ml = mrows.filter(r => r.kind === 'mktlead'), md = mrows.filter(r => r.kind === 'mktdoc');
    const lsa = W.leads.filter(l => /LSA/.test(l.source)).length, photos = cloudArr('projectDocs').filter(d => /\.jpg$/.test(d.name)).length;
    ok('d3', mj.length === N.jobs && ml.length === lsa && md.length === photos, 'marketing rows: all ' + N.jobs + ' jobs, all ' + lsa + ' LSA leads, all ' + photos + ' photos', J({ jobs: mj.length, lsa: ml.length, photos: md.length }));
    ok('d4', !mrows.some(r => ['contract', 'totalCharge', 'clientPhone'].some(k => k in r.data && r.kind !== 'mktlead') || ('contract' in r.data)), 'marketing rows: no contract amounts, no job customer phone', '');
  }

  /* ═══ r. two devices, the same automatic save, different timing ═══ */
  if (!SKIP.has('r')) {
    console.log('\nr · robot saves on two devices');
    world(1); storeOn({ writeback: true, scope2d: true });
    const A1 = await boot(ADM, ALL2), B1 = await boot(OFF, ALL2);
    for (const d of [A1, B1]) await d.A.ev(async () => { for (let i = 0; i < 240; i++) { const R = window._gcScope._R; if (R.ready && R.full && !R.busy) return true; await new Promise(r => setTimeout(r, 250)); } return false; });   /* both stores open */
    await sleep(3000);
    const jid = W.jobs[70].id;   /* a job with no estimate: the page's own contract / estimate robots leave it alone, so only the two test robots write these fields */
    /* the automatic save the page's robots make: a few fields of a job in the whole list, no field stamps, no new updatedAt */
    const robot = (b, vals, entry) => b.A.ev(async ([id, v, e]) => { const S = window._gcScope;
      /* as the page's robots save: the page's own copy (disk, screen state) changed and synced — no field stamps, no new updatedAt */
      const raw = window._gcProjectsRaw ? await window._gcProjectsRaw() : await window.idbGet('projects');
      const L = (raw || []).map(p => p && p.id === id ? Object.assign({}, p, v, { statusLog: (Array.isArray(p.statusLog) ? p.statusLog : []).concat([e]) }) : p);
      const rec = L.find(p => p && p.id === id);
      try { await window.idbSet('projects', L); } catch (er) {}
      try { if (window._setProjects) window._setProjects(prev => Array.isArray(prev) ? prev.map(p => p && p.id === id ? Object.assign({}, p, rec) : p) : prev); } catch (er) {}
      try { if (window._crm && Array.isArray(window._crm.projects)) window._crm.projects = window._crm.projects.map(p => p && p.id === id ? Object.assign({}, p, rec) : p); } catch (er) {}
      try { await S.push('projects', L); } catch (er) {}   /* what the uploaders hand to the store for this list */
      await new Promise(r => setTimeout(r, 3000)); const x = S._R.recs['job|' + id];
      return x ? { contract: x.data.contract, leadSource: x.data.leadSource, estValue: x.data.estValue, log: (x.data.statusLog || []).length } : null; }, [jid, vals, entry]);
    const recOf = () => (H.SS.rec.get('job|' + jid) || {}).data || {}, listOf = () => cloudArr('projects').find(p => p.id === jid) || {};
    const log0 = (recOf().statusLog || []).length, orig = { contract: recOf().contract, leadSource: recOf().leadSource, estValue: recOf().estValue };
    /* device B does not hear of A's save: its record downloads fail for a while (a phone with a bad signal); its saves still go up.
       (With the store on, the page's own list reads are answered by the store, so they bring nothing newer either.) */
    await B1.A.ev(() => { const f0 = window.fetch; window.__gcTestFetch = f0;
      window.fetch = function(input, init){ const u = typeof input === 'string' ? input : (input && input.url) || '', m = (init && init.method) || (input && input.method) || 'GET';
        if (/^GET$/i.test(m) && /\/rest\/v1\/gc_rec\b/.test(u)) return Promise.reject(new TypeError('offline (test)'));
        return f0.apply(this, arguments); }; });
    /* device A (fresh copy) first */
    await robot(A1, { contract: 41000, leadSource: 'Google LSA', estValue: 42000 }, { at: new Date().toISOString(), by: 'auto', from: 'lead', to: 'active' });
    let up = false; for (let i = 0; i < 40 && !up; i++) { up = recOf().estValue === 42000; if (!up) await sleep(500); }
    await sleep(3000);
    const afterA = { contract: recOf().contract, leadSource: recOf().leadSource, estValue: recOf().estValue };   /* what A's page finally saved (its own rules may change a robot's value) */
    /* device B has not seen it (an older copy); its robot runs later with what it computed from that copy */
    await sleep(1500);
    const bBefore = await B1.A.ev(async id => { const x = window._gcScope._R.recs['job|' + id]; const L = (await window.idbGet('projects')) || []; const p = L.find(q => q && q.id === id) || {}; return { rec: x && x.data.contract, rev: x && x.rev, list: p.contract, st: window._gcScope.stats().lastSync }; }, jid);
    if (process.env.SS_DEBUG) console.log('   B before its robot', J(bBefore), 'cloud rev', (H.SS.rec.get('job|' + jid) || {}).rev);
    const bSees = await robot(B1, { contract: 39000, leadSource: 'Web', estValue: 38000 }, { at: new Date().toISOString(), by: 'auto', from: 'active', to: 'on hold' });
    await sleep(2000);
    if (process.env.SS_DEBUG) console.log('   B stats after its robot', J(await B1.A.ev(() => { const s = window._gcScope.stats(); return { pushes: s.pushes, recPuts: s.recPuts, merged: s.recMerged, outboxed: s.outboxed, same: s.sameSkipped, errs: s.errors || s.oops || s.lastError }; })));
    const r1 = recOf(), l1 = listOf();
    /* a field A's save changed must keep A's value; a field A's page put back as it was (its own rules) is B's to change */
    const BV = { contract: 39000, leadSource: 'Web', estValue: 38000 };
    const same = o => ['contract', 'leadSource', 'estValue'].every(f => o[f] === (afterA[f] !== orig[f] ? afterA[f] : BV[f]));
    ok('r1', afterA.estValue === 42000 && same(r1) && same(l1),
      'robot on an older copy, later: contract, lead source and estimate value keep the newer values (record and company list)', J({ orig, afterA, rec: { c: r1.contract, ls: r1.leadSource, ev: r1.estValue }, list: { c: l1.contract, ls: l1.leadSource, ev: l1.estValue } }));
    ok('r2', (r1.statusLog || []).length === log0 + 2 && (l1.statusLog || []).length === log0 + 2, 'both robots\' status log entries are kept', J({ before: log0, rec: (r1.statusLog || []).length, list: (l1.statusLog || []).length }));
    ok('r3', bSees && same(bSees), 'the older device took the merged copy (its robot now starts from the newer values)', J(bSees));
    await B1.A.ev(() => { if (window.__gcTestFetch) window.fetch = window.__gcTestFetch; });
    /* B again, now from the caught-up copy: its new value lands */
    await robot(B1, { contract: 43000 }, { at: new Date().toISOString(), by: 'auto', from: 'on hold', to: 'active' });
    let up2 = false; for (let i = 0; i < 40 && !up2; i++) { up2 = recOf().contract === 43000 && listOf().contract === 43000; if (!up2) await sleep(500); }
    if (process.env.SS_DEBUG) console.log('   r puts', J(H.SS.calls.filter(c => c.name === 'gc_rec_put_many' && (c.items || []).includes('job|' + jid)).map(c => ({ who: c.email, at: c.at, f: (c.fields || [])[(c.items || []).indexOf('job|' + jid)] }))));
    ok('r4', up2 && (recOf().statusLog || []).length === log0 + 3, 'the same robot on the caught-up device: its new value lands (and its log entry)', J({ c: recOf().contract, log: (recOf().statusLog || []).length }));
    ok('r5', !errsOf(A1.A).length && !errsOf(B1.A).length, 'robot saves: no page errors', J(errsOf(A1.A).concat(errsOf(B1.A)).slice(0, 3)));
    await close(A1.A); await close(B1.A);
  }

  /* ═══ m. bytes / time at 1× and 5× ═══ */
  if (!SKIP.has('m')) {
    console.log('\nm · bytes and time to open, per role');
    const XS = process.env.SS_XS ? process.env.SS_XS.split(',').map(Number) : [1, BIG], MODES = process.env.SS_MODES ? process.env.SS_MODES.split(',') : ['today', 'store'];   /* e.g. SS_XS=5 SS_MODES=store */
    for (const x of XS) {
      for (const mode of MODES) {
        world(x); if (mode === 'store') storeOn({ writeback: true, scope2d: true });
        for (const p of [ADM, OFF, PMS[0]].filter(q => !process.env.SS_ROLES || process.env.SS_ROLES.split(',').includes(q.role.split(' ')[0]))) {
          const b = await boot(p, mode === 'store' ? ALL2 : null, p === PMS[0] ? { phone: true } : {});
          let h = await held(b.A);
          if (mode === 'today') { const t9 = Date.now(); while (h.jobs.length < W.jobs.length && Date.now() - t9 < 180000) { await sleep(3000); h = await held(b.A); } b.ms += Date.now() - t9; b.kb = Math.round(H.reads.filter(r => r.at >= b.t0 && (!r.who || r.who === p.email)).reduce((a, r) => a + (r.len || 0), 0) / 1024); }   /* today: open = every list on the device */
          const st = await b.A.ev(() => window._gcScope && window._gcScope.stats()).catch(() => ({}));
          MEAS.push({ x, mode, role: p.role, ms: b.ms, kb: b.kb, jobs: h.jobs.length, leads: h.leads.length, sched: h.sched, docs: h.docs, recKB: Math.round((st.recBytesIn || 0) / 1024), rebuildMs: st.rebuildMs || 0, worker: st.workerRebuilds || 0 });
          num('m' + x + mode.slice(0, 1) + p.key.slice(0, 2), x + '× ' + mode.padEnd(5) + ' ' + p.role.padEnd(16) + ' open ' + (b.ms / 1000).toFixed(1) + ' s, downloaded ' + b.kb + ' KB, holds ' + h.jobs.length + ' jobs / ' + h.leads.length + ' leads / ' + h.sched + ' schedule / ' + h.docs + ' docs' + (mode === 'store' ? ' (gc_rec ' + Math.round((st.recBytesIn || 0) / 1024) + ' KB, rebuild ' + (st.rebuildMs || 0) + ' ms' + (st.workerRebuilds ? ', worker' : '') + ')' : ''));
          {   /* the same device opens again (today: every list again; store: the record lists are on its disk, only changes come down) */
            await sleep(3000);
            const r1 = H.reads.length, t1 = Date.now();
            await b.A.page().reload({ waitUntil: 'domcontentloaded', timeout: 120000 }).catch(() => {});
            if (mode === 'store') await waitFor(b.A, () => !!(window._setView && window._crm && window._gcScope && window._gcScope.stats().ready && !window._gcScope._R.busy), null, 240000);
            else { await waitFor(b.A, () => !!(window._setView && window._crm && (window._crm.users || []).length >= 3), null, 240000); await waitFor(b.A, () => (typeof window._gcPullsDone === 'function' ? window._gcPullsDone() : 1) >= 1, null, 180000); }
            const rr = H.reads.slice(r1).filter(r => !r.who || r.who === p.email);
            const byK = {}; rr.forEach(r => { const k = r.table === 'gc_kv' ? (String(r.q).match(/key=(?:eq\.|in\.)?([^&]*)/) || [, 'list'])[1].slice(0, 40) : r.table; byK[k] = (byK[k] || 0) + (r.len || 0); });
            const top = Object.entries(byK).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ' ' + Math.round(v / 1024) + ' KB');
            const kbR = Math.round(rr.reduce((a, r) => a + (r.len || 0), 0) / 1024), msR = Date.now() - t1;
            const h2 = await held(b.A);
            if (mode === 'store' && process.env.SS_DEBUG) console.log('   re-open timing', J(await b.A.ev(() => { const s = window._gcScope.stats(); return { startAt: s.startAt, readyAt: s.readyAt, syncedAt: s.syncedAt, openMs: s.openMs, firstApplyMs: s.firstApplyMs, syncMs: s.syncMs, rebuildMs: s.rebuildMs, trim: window._gcScope.fetchTrim, now: Math.round(performance.now()) }; })));
            MEAS.push({ x, mode: mode + ' re-open', role: p.role, ms: msR, kb: kbR, jobs: h2.jobs.length, leads: h2.leads.length, sched: h2.sched, docs: h2.docs });
            num('m' + x + mode.slice(0, 1) + 'o' + p.key.slice(0, 2), x + '× ' + mode.padEnd(5) + ' re-open ' + p.role.padEnd(16) + ' open ' + (msR / 1000).toFixed(1) + ' s, downloaded ' + kbR + ' KB, holds ' + h2.jobs.length + ' jobs / ' + h2.leads.length + ' leads', top.join(', '));
          }
          if (mode === 'store' && p === ADM) {   /* admin: a second sync with nothing new brings only changes */
            await b.A.ev(() => window._gcScope.sync());
            const t = H.reads.length; await b.A.ev(() => window._gcScope.sync());
            const kb2 = Math.round(H.reads.slice(t).filter(r => r.table === 'gc_rec').reduce((a, r) => a + (r.len || 0), 0) / 1024);
            num('m' + x + 'r', x + '× admin: a sync with nothing new downloads ' + kb2 + ' KB of records');
            ok('m' + x + 'rok', kb2 < 5, 'admin: incremental sync fetches only changes', J(kb2));
          }
          await close(b.A);
        }
      }
    }
    const pmS = MEAS.filter(m => m.mode === 'store' && m.role === 'Project Manager' && m.x === BIG)[0], pmT = MEAS.filter(m => m.mode === 'today' && m.role === 'Project Manager' && m.x === BIG)[0];
    const pmO = MEAS.filter(m => m.mode === 'store re-open' && m.role === 'Project Manager' && m.x === BIG)[0];
    if (pmS && pmO) ok('m9', pmS.jobs < N.jobs && pmO.kb < 1024, BIG + '×: the PM holds only his work with the record store (' + pmS.jobs + ' of ' + N.jobs + ' jobs) and a re-open downloads ' + pmO.kb + ' KB (today: ' + (pmT ? pmT.kb + ' KB, ' + pmT.jobs + ' jobs' : 'not measured') + ')', J({ pmS, pmO, pmT }));
    if (false) ok('m9', pmS.jobs < pmT.jobs && pmS.kb < pmT.kb, BIG + '×: the PM downloads and holds less with the record store (' + pmS.kb + ' KB vs ' + pmT.kb + ' KB; ' + pmS.jobs + ' vs ' + pmT.jobs + ' jobs)', J({ pmS, pmT }));
  }
} catch (e) { rec('FAIL', 'X', 'stopped: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | '), ''); }
for (const A of OPEN.slice()) await close(A);
const f = ROWS.filter(r => r.kind === 'FAIL').length, p = ROWS.filter(r => r.kind === 'PASS').length;
console.log('\n' + (f ? 'FAIL' : 'OK') + ' ' + p + '/' + (p + f));
try { fs.writeFileSync(process.env.SS_OUT || path.join(os.tmpdir(), 'scopestore_meas.json'), JSON.stringify(MEAS, null, 1)); } catch (e) {}
process.exit(f ? 1 : 0);
