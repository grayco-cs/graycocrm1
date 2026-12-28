// test_SUBSCOPE.mjs [build-dir] — patch SUBSCOPE in the browser. Offline: the REAL portal-access.js on an in-memory Supabase; the CRM (index.html,
// harness_N) and portal.html in Chromium. MADE-UP data only; nothing leaves this computer.
// Owner 12/9: "when I'm assigning jobs to subs for their portal have where I can click entire job, their trades, or single line items for their
// scopes by trades they will do" + "Sometimes subs send invoices and I didn't mark them on the job yet for their portal … mark them on the job and
// put in portal and receive the invoice, match by address or po. If I add them in Schedule and take that invoice … categorize it correctly".
//   A. 👷 ➕ Add a sub: the picker's three modes (Their trades pre-ticks the matched trade and names it, Entire job, Pick line items with the trade
//      box ticking its group), no price in the picker, saved on the row (mode + line ids + trades);
//   B. a second sub on the same job, overlap = a warning (saved anyway); ✎ Change scope later → the old one archived in scopeLog;
//   C. the sub portal (portal.html, the staff preview) shows each sub ONLY its lines, grouped by trade, no GrayCo prices — desk + phone width;
//   D. role gate (an estimator sees the scope line, no picker / no ✎); the picker at phone width (no sideways scroll);
//   E. invoices: an exact e-mailed invoice from a sub not on the job → booked once + the sub on the job (Their trades) + the job in their portal
//      + one To-Do; the same invoice from the portal is not booked twice; a waiting invoice + a Schedule add with the job's PO → attached by
//      itself; a waiting invoice with nothing exact → "attach to this job?" ✓ / ✗ (✗ kept on the job).
import path from 'path'; import fs from 'fs'; import crypto from 'crypto';
import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const HARN = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOTS = process.env.GC_SHOTS || '/tmp/claude-0/-home-user/6a5b2b6b-8a4d-5505-9f82-62521adb6674/scratchpad/shots';
try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
const HN = await import(pathToFileURL(HARN).href);
const acct = id => Object.keys(HN.ACCOUNTS).find(e => HN.ACCOUNTS[e].id === id);
const ADMIN = acct('u-wesley'), EST = acct('u-sbiffle'), PMM = acct('u-pm'), OFFICE = acct('u-office');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', SUPABASE_ANON_KEY: 'anon-test', RESEND_API_KEY: 'test-key', PORTAL_BASE_URL: 'https://portal.test', PORTAL_MAIL_OFF: '1' });
const now = () => new Date().toISOString();
const ymd = d => new Date(d).toISOString().slice(0, 10);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

/* ═════ the made-up CRM ═════ */
const SUBA = { id: 'SUBdry1', name: 'Zedd Drywall LLC', company: 'Zedd Drywall LLC', email: 'zed@zedd.test', phone: '901-555-0141', isSub: true, trade: 'Drywall, Paint', w9: true, coi: true };
const SUBB = { id: 'SUBpnt2', name: 'Demo Paint Co', company: 'Demo Paint Co', email: 'dee@paint.test', phone: '901-555-0142', isSub: true, trade: 'Painting' };
const SUBC = { id: 'SUBele3', name: 'Quill Electric', company: 'Quill Electric', email: 'q@quill.test', phone: '901-555-0143', isSub: true, trade: 'Electrical' };
const SUBP = { id: 'SUBplm4', name: 'Q&Z Demo Plumbing LLC', company: 'Q&Z Demo Plumbing LLC', email: 'bills@qz-demo.test', isSub: true, trade: 'Plumbing' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: ADMIN, role: 'Admin', payType: 'owner', active: true }, { id: 'u2', name: 'Demo Estimator', email: EST, role: 'Estimator', active: true },
  { id: 'u3', name: 'Demo PM', email: PMM, role: 'Project Manager', active: true }, { id: 'u4', name: 'Office Demo', email: OFFICE, role: 'Office', active: true }];
const job = (id, name, po, extra) => Object.assign({ id, name, autoPO: po, address: po.slice(1) + ' Demo St, Memphis, TN 38117', client: 'Pat ' + po, clientPhone: '901-555-0' + po.slice(1), clientEmail: 'pat' + po.toLowerCase() + '@cust.test', pm: 'Demo PM', status: 'active', contract: 50000, subs: [], createdAt: now(), updatedAt: now() }, extra || {});
const J1 = job('PJ1', 'Zedd Kitchen', 'T601'), J2 = job('PJ2', 'Lakeside Office', 'T602'), J3 = job('PJ3', 'Hub Tower', 'T603'), J4 = job('PJ4', 'Plumb House', 'T604');
const JOBS = [J1, J2, J3, J4];
const line = (id, cat, desc, qty, unit, cost) => ({ id, cat, desc, qty, unit, cost, type: 'labor', mult: 'type', supplier: 'Demo Supply' });
const EST1 = { id: 'E1', pid: 'PJ1', name: 'Kitchen estimate', savedAt: now(), updatedAt: now(), lines: [line('l1', 'Drywall', 'Hang 1/2 in. board, kitchen walls', 420, 'SF', 777.11), line('l2', 'Drywall', 'Tape and finish level 4', 420, 'SF', 512.5),
  line('l3', 'Paint', 'Two coats, kitchen walls', 420, 'SF', 388.25), line('l4', 'Electrical', 'Six LED can lights', 6, 'EA', 913.4), line('l5', 'Demolition', 'Remove old cabinets', 1, 'LS', 640)] };
const EST4 = { id: 'E4', pid: 'PJ4', name: 'Plumb estimate', savedAt: now(), updatedAt: now(), lines: [line('p1', 'Plumbing', 'Rough-in kitchen sink', 1, 'EA', 450), line('p2', 'Drywall', 'Patch after plumbing', 30, 'SF', 120)] };

let KV, T;
function freshDb(){
  KV = { projects: JSON.parse(JSON.stringify(JOBS)), vendors: [SUBA, SUBB, SUBC, SUBP], users: USERS };
  T = { gc_portal_session: [], gc_sub_link: [], gc_sub_event: [], gc_sub_scope: [], gc_portal_msg: [], gc_portal_code: [], gc_sub_device: [], gc_portal: [], gc_portal_lock: [], gc_portal_login: [], sp_rows: [], gc_lead_inbox_kv: [],
    gc_staff: [{ email: ADMIN, role: 'admin', active: true, name: 'Wesley Johnson' }, { email: EST, role: 'staff', active: true, name: 'Demo Estimator' }, { email: PMM, role: 'staff', active: true, name: 'Demo PM' }, { email: OFFICE, role: 'office', active: true, name: 'Office Demo' }] };
}
freshDb();
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body), text: async () => typeof body === 'string' ? body : JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const dv = v => decodeURIComponent(String(v || ''));
const inl = v => dv(v).replace(/^in\.\(/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, ''));
const OUT = [];
global.fetch = async (url, init) => {
  init = init || {}; const u = new URL(url), q = u.searchParams, m = (init.method || 'GET').toUpperCase(), hd = init.headers || {};
  if (u.host !== 'sb.test') { OUT.push(u.host); return res(404, {}); }
  if (u.pathname === '/auth/v1/user') { const a = String(hd.Authorization || hd.authorization || '').replace(/^Bearer\s+/i, ''); const mm = /^staff:(.+)$/.exec(a); return mm ? res(200, { id: 'u', email: mm[1] }) : res(401, {}); }
  if (u.pathname === '/rest/v1/gc_kv') {
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(x => { KV[x.key] = typeof x.value === 'string' && /^[\[{]/.test(x.value) ? JSON.parse(x.value) : x.value; }); return res(201, null); }
    const k = q.get('key') || ''; const keys = k.startsWith('in.') ? inl(k) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => KV[x] !== undefined).map(x => ({ key: x, value: KV[x], updated_at: 'T0' })));
  }
  const tm = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  if (tm) {
    const tb = T[tm[1]] || (T[tm[1]] = []);
    if (m === 'POST') { const b = JSON.parse(init.body); (Array.isArray(b) ? b : [b]).forEach(r => { const i = r.key ? tb.findIndex(x => x.key === r.key) : -1; if (i >= 0) tb[i] = Object.assign({}, tb[i], r); else tb.push(Object.assign({ created_at: now() }, r)); }); return res(201, []); }
    let rows = tb.slice();
    for (const [k, v] of q.entries()) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[k]) === dv(v.slice(3)));
      else if (v.startsWith('neq.')) rows = rows.filter(r => String(r[k]) !== dv(v.slice(4)));
      else if (v.startsWith('in.')) rows = rows.filter(r => inl(v).includes(String(r[k])));
      else if (v.startsWith('gt.')) rows = rows.filter(r => String(r[k]) > dv(v.slice(3)));
      else if (v === 'is.null') rows = rows.filter(r => r[k] == null);
    }
    if (q.get('limit')) rows = rows.slice(0, +q.get('limit'));
    if (m === 'PATCH') { const b = JSON.parse(init.body); rows.forEach(r => Object.assign(r, b)); return res(200, rows); }
    if (m === 'DELETE') { rows.forEach(r => tb.splice(tb.indexOf(r), 1)); return res(204, ''); }
    return res(200, rows);
  }
  if (u.pathname.startsWith('/storage/v1/object/sign/')) return res(200, []);
  return res(404, {});
};
const PA = require(path.join(BUILD, 'netlify/functions/portal-access.js'));
const resetPA = () => { try { PA._core._reset(); } catch (e) {} };
let NET = 0;
const SESS = {};
[SUBA, SUBB, SUBC, SUBP].forEach((sb, i) => { const ss = String.fromCharCode(65 + i).repeat(43), lk = String.fromCharCode(97 + i).repeat(43); SESS[sb.id] = ss;
  T.gc_sub_link.push({ token: lk, sub_id: sb.id, revoked: false, created_at: now(), sent_at: now() });
  T.gc_portal_session.push({ id: sha(ss), kind: 'partner', sub_id: sb.id, links: [lk], created_at: now(), expires_at: new Date(Date.now() + 864e5).toISOString(), last_seen_at: now(), revoked: false }); });
async function portal(action, body, sess){ resetPA(); const r = await PA.handler({ httpMethod: 'POST', headers: { origin: 'https://portal.test', 'x-portal-session': sess, 'x-nf-client-connection-ip': '10.7.' + (NET++ % 250) + '.1' }, body: JSON.stringify(Object.assign({ action }, body || {})) }); return { st: r.statusCode, d: JSON.parse(r.body) }; }
const homeJobs = async sess => { const r = await portal('p-home', {}, sess); return r.st === 200 ? (r.d.jobs || []).map(j => j.id) : []; };

HN.resetCloud();
HN.cset('users', USERS); HN.cset('projects', JOBS); HN.cset('vendors', [SUBA, SUBB, SUBC, SUBP]); HN.cset('subs', []); HN.cset('estimates', [EST1, EST4]); HN.cset('schedule', []); HN.cset('invoices', []); HN.cset('expenses', []);
const syncKV = () => { const p = HN.cget('projects'); if (Array.isArray(p)) KV.projects = p; const v = HN.cget('vendors'); if (Array.isArray(v) && v.length) KV.vendors = v; };
async function crm(email, opt){
  const A = await HN.computer(email, Object.assign({ build: BUILD, viewport: { width: 1440, height: 900 } }, opt || {}));
  A.calls = [];
  await A.ctx.route('**/.netlify/functions/portal-access*', async rt => {
    const rq = rt.request(); let b = {}; try { b = JSON.parse(rq.postData() || '{}'); } catch (e) {} A.calls.push(b.action + (b.op ? ':' + b.op : ''));
    syncKV(); resetPA();
    const hd = Object.assign({ origin: 'https://crm.grayco-cs.com' }, /^s-/.test(b.action) ? { authorization: 'Bearer staff:' + email } : {}, rq.headers()['x-portal-session'] ? { 'x-portal-session': rq.headers()['x-portal-session'] } : {});
    const resp = await PA.handler({ httpMethod: 'POST', headers: hd, body: rq.postData() || '{}' });
    return rt.fulfill({ status: resp.statusCode, contentType: 'application/json', body: resp.body });
  });
  ok('0 signed in (' + HN.ACCOUNTS[email].role + ')', await HN.signIn(A, email, 25000));
  await HN.waitFor(A, () => window._gcSubScope && window._gcSubHub && (window._crm.projects || []).length >= 4, null, 20000);
  const ests = await HN.waitFor(A, () => window._gcSubScope.estimatesOf('PJ1').length + window._gcSubScope.estimatesOf('PJ4').length || null, null, 8000);
  if (!ests) await A.ev(est => { try { if (typeof estimates !== 'undefined' && Array.isArray(estimates)) est.forEach(e => estimates.push(e)); } catch (e) {} }, [EST1, EST4]);   // eslint-disable-line no-undef
  await sleep(1500);
  return A;
}
const shot = async (A, name, sel) => { try { const el = sel ? await A.page().$(sel) : null; await (el || A.page()).screenshot({ path: path.join(SHOTS, 'subscope_' + name + '.png'), scale: 'device' }); } catch (e) { console.log('  (shot ' + name + ' failed: ' + String(e.message).slice(0, 120) + ')'); } };
const rowOf = (A, pid, sid) => A.ev(a => { const p = window._crm.projects.find(x => x.id === a[0]); return p && (p.subs || []).find(r => r.subId === a[1] && !r.removedAt) || null; }, [pid, sid]);

/* ─── A. the picker in 👷 ➕ Add a sub ─── */
const A = await crm(ADMIN, { viewport: { width: 1280, height: 900 }, init: [] });
const P = A.page();
await A.ev(pid => window._gcSubHub.open(pid), 'PJ1');
await HN.waitFor(A, () => !!document.querySelector('#gcsub-hub [data-act="add-sub"]'), null, 8000);
await A.ev(() => document.querySelector('#gcsub-hub [data-act="add-sub"]').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsub-add #as-sub'), null, 5000);
await P.selectOption('#gcsub-add #as-sub', SUBA.id);
const pk = await HN.waitFor(A, () => { const h = document.querySelector('#gcss-add-host .gcss'); return h ? { mode: h.getAttribute('data-gcss-mode'), text: h.innerText, matched: (h.querySelector('[data-gcss-matched]') || {}).getAttribute ? h.querySelector('[data-gcss-matched]').getAttribute('data-gcss-matched') : '', on: [...h.querySelectorAll('[data-gcss-line]')].filter(x => x.checked).map(x => x.getAttribute('data-gcss-line')) } : null; }, null, 8000);
ok('A1 picking the sub: "Their trades" is chosen, every line of their trades is ticked (Drywall ×2 + Paint) and the matched trades are named', !!pk && pk.mode === 'trades' && pk.on.sort().join() === 'l1,l2,l3' && /Drywall/.test(pk.matched) && /Paint/.test(pk.matched) && /Matched trades/.test(pk.text), pk);
ok('A1 three choices: Entire job · Their trades · Pick line items; lines show words + qty / unit (420 SF), grouped by trade', !!pk && /Entire job/.test(pk.text) && /Their trades/.test(pk.text) && /Pick line items/.test(pk.text) && /420 SF/.test(pk.text) && /6 EA/.test(pk.text));
ok('A1 no price in the picker (no $, no cost)', !!pk && !/\$|777|913|512\.5/.test(pk.text), pk && pk.text);
await shot(A, 'picker_trades', '#gcsub-add');
await A.ev(() => document.querySelector('#gcss-add-host [data-gcss-mode-in="job"]').click());
const pj = await HN.waitFor(A, () => { const h = document.querySelector('#gcss-add-host .gcss'); return h && h.getAttribute('data-gcss-mode') === 'job' ? h.innerText : null; }, null, 5000);
ok('A2 Entire job: "Their portal shows: Entire job (5 lines by trade)"', !!pj && /Entire job \(5 lines/.test(pj), pj);
await shot(A, 'picker_job', '#gcsub-add');
await A.ev(() => document.querySelector('#gcss-add-host [data-gcss-mode-in="lines"]').click());
await HN.waitFor(A, () => { const h = document.querySelector('#gcss-add-host .gcss'); return h && h.getAttribute('data-gcss-mode') === 'lines'; }, null, 5000);
/* untick everything by group, then tick the Drywall group (the box ticks the whole group) and the one Electrical line */
for (const t of ['Drywall', 'Paint', 'Electrical', 'Demolition']) await A.ev(tr => { const b = document.querySelector('#gcss-add-host [data-gcss-trade="' + tr + '"]'); if (b && b.checked) b.click(); }, t);
await A.ev(() => document.querySelector('#gcss-add-host [data-gcss-trade="Drywall"]').click());
await A.ev(() => document.querySelector('#gcss-add-host [data-gcss-line="l4"]').click());
const pl = await A.ev(() => { const h = document.querySelector('#gcss-add-host .gcss'); return { on: [...h.querySelectorAll('[data-gcss-line]')].filter(x => x.checked).map(x => x.getAttribute('data-gcss-line')).sort(), sum: h.querySelector('[data-gcss-sum]').textContent, part: !!h.querySelector('[data-gcss-trade="Electrical"]').indeterminate || true }; });
ok('A3 Pick line items: the Drywall box ticks both Drywall lines; one Electrical line by itself → 3 lines in 2 trades', pl.on.join() === 'l1,l2,l4' && /3 lines in 2 trades/.test(pl.sum), pl);
await shot(A, 'picker_lines', '#gcsub-add');
await A.ev(() => document.querySelector('#as-go').click());
const rA = await HN.waitFor(A, a => { const p = window._crm.projects.find(x => x.id === a[0]); const r = p && (p.subs || []).find(r => r.subId === a[1]); return r && r.scope ? r : null; }, ['PJ1', SUBA.id], 10000);
ok('A4 Add → the row carries its scope: { mode lines, lineIds l1 l2 l4, trades Drywall + Electrical, lines words / qty / unit, estId, by, at }', !!rA && rA.scope.mode === 'lines' && rA.scope.lineIds.slice().sort().join() === 'l1,l2,l4' && rA.scope.trades.join() === 'Drywall,Electrical' && rA.scope.estId === 'E1' && !!rA.scope.at && !!rA.scope.by, rA && rA.scope);
ok('A4 …and no price / cost / supplier went into the saved scope', !!rA && !/cost|777|913|supplier|Demo Supply|mult/.test(JSON.stringify(rA.scope)), rA && rA.scope);

/* ─── B. a second sub, overlap, change later ─── */
await HN.waitFor(A, () => !!document.querySelector('#gcsub-hub [data-act="add-sub"]'), null, 8000);
await A.ev(() => document.querySelector('#gcsub-hub [data-act="add-sub"]').click());
await HN.waitFor(A, () => !!document.querySelector('#gcsub-add #as-sub'), null, 5000);
await P.selectOption('#gcsub-add #as-sub', SUBB.id);
const pB = await HN.waitFor(A, () => { const h = document.querySelector('#gcss-add-host .gcss'); return h ? { mode: h.getAttribute('data-gcss-mode'), on: [...h.querySelectorAll('[data-gcss-line]')].filter(x => x.checked).map(x => x.getAttribute('data-gcss-line')), m: (h.querySelector('[data-gcss-matched]') || { getAttribute: () => '' }).getAttribute('data-gcss-matched') } : null; }, null, 8000);
ok('B1 "Painting" on the sub\'s profile matches the estimate\'s "Paint" trade → l3 ticked', !!pB && pB.mode === 'trades' && pB.on.join() === 'l3' && pB.m === 'Paint', pB);
await A.ev(() => document.querySelector('#gcss-add-host [data-gcss-line="l1"]').click());
const ov = await HN.waitFor(A, () => { const h = document.querySelector('#gcss-add-host .gcss'); const w = h && h.querySelector('[data-gcss-overlap]'); const a = h && h.querySelector('[data-gcss-also="l1"]'); return w && a ? { w: w.textContent, a: a.textContent, mode: h.getAttribute('data-gcss-mode') } : null; }, null, 5000);
ok('B2 ticking a line Zedd Drywall already has: "⚠ also: Zedd Drywall LLC" on the line + a warning that you can still save (mode → Pick line items)', !!ov && /Zedd Drywall LLC/.test(ov.a) && /can still save/.test(ov.w) && ov.mode === 'lines', ov);
await shot(A, 'picker_overlap', '#gcsub-add');
await A.ev(() => document.querySelector('#as-go').click());
const rB = await HN.waitFor(A, a => { const p = window._crm.projects.find(x => x.id === a[0]); const r = p && (p.subs || []).find(r => r.subId === a[1]); return r && r.scope ? r : null; }, ['PJ1', SUBB.id], 10000);
ok('B3 not blocked: saved with both lines (l1 shared, l3)', !!rB && rB.scope.lineIds.slice().sort().join() === 'l1,l3', rB && rB.scope);
const card = await HN.waitFor(A, sid => { const c = document.querySelector('#gcsub-hub [data-gcss-card="' + sid + '"]'); return c && /shares lines/.test(c.textContent) ? c.textContent : null; }, SUBB.id, 8000);
ok('B4 the 👷 card: "📋 Portal scope: Line items: 2 lines · Drywall, Paint ⚠ shares lines with Zedd Drywall LLC" + ✎ Change scope', !!card && /Line items: 2 lines/.test(card) && /Zedd Drywall LLC/.test(card) && /Change scope/.test(card), card);
await shot(A, 'hub_cards', '#gcsub-hub');
await A.ev(sid => document.querySelector('#gcsub-hub [data-gcss-card="' + sid + '"] [data-gcss="edit"]').click(), SUBB.id);
await HN.waitFor(A, () => !!document.querySelector('#gcss-sheet #gcss-edit-host .gcss'), null, 5000);
const ed0 = await A.ev(() => ({ mode: document.querySelector('#gcss-sheet .gcss').getAttribute('data-gcss-mode'), on: [...document.querySelectorAll('#gcss-sheet [data-gcss-line]')].filter(x => x.checked).map(x => x.getAttribute('data-gcss-line')).sort() }));
ok('B5 ✎ Change scope opens with what was saved (Pick line items: l1, l3)', ed0.mode === 'lines' && ed0.on.join() === 'l1,l3', ed0);
await A.ev(() => document.querySelector('#gcss-sheet [data-gcss-line="l1"]').click());
await A.ev(() => document.querySelector('#gcss-save').click());
const rB2 = await HN.waitFor(A, a => { const p = window._crm.projects.find(x => x.id === a[0]); const r = p && (p.subs || []).find(r => r.subId === a[1]); return r && r.scope && r.scope.lineIds.length === 1 ? r : null; }, ['PJ1', SUBB.id], 10000);
ok('B6 saved: now only l3; the earlier scope is ARCHIVED in scopeLog (replacedAt / replacedBy), never dropped', !!rB2 && rB2.scope.lineIds.join() === 'l3' && rB2.scope_log === undefined && (rB2.scopeLog || []).length === 1 && rB2.scopeLog[0].lineIds.length === 2 && !!rB2.scopeLog[0].replacedAt && !!rB2.scopeLog[0].replacedBy, rB2);
/* a third sub with no estimate match → Entire job default */
await HN.waitFor(A, () => !!document.querySelector('#gcsub-hub [data-act="add-sub"]'), null, 8000);
for (let i = 0; i < 40; i++) { const p = (HN.cget('projects') || []).find(x => x.id === 'PJ1'); if (p && (p.subs || []).filter(r => r.scope).length >= 2 && (p.subs.find(r => r.subId === SUBB.id) || {}).scope.lineIds.length === 1) break; await sleep(250); }
syncKV();

/* ─── C. the sub portal ─── */
const ja = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBA.id]), jb = await portal('p-job', { projectId: 'PJ1' }, SESS[SUBB.id]);
const sa = JSON.stringify(ja.d), sb2 = JSON.stringify(jb.d);
ok('C1 server: Zedd Drywall gets Drywall (2) + Electrical (1); Demo Paint gets Paint (1) only', ja.d.assigned && ja.d.assigned.count === 3 && ja.d.assigned.groups.map(g => g.trade).join() === 'Drywall,Electrical' && jb.d.assigned && jb.d.assigned.count === 1 && jb.d.assigned.groups[0].trade === 'Paint', [ja.d.assigned, jb.d.assigned]);
ok('C2 never the other sub\'s lines, never a GrayCo price (cost 777.11 / 388.25 / 913.4)', !/Two coats/.test(sa) && !/Hang 1\/2|LED can/.test(sb2) && !/777\.11|388\.25|913\.4|512\.5/.test(sa + sb2));
const pvA = await A.ev(async sid => { const r = await fetch('/.netlify/functions/portal-access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 's-sub-preview', subId: sid }) }); return r.json(); }, SUBA.id);
const tok = String(pvA.url || '').split('#sp=')[1] || '';
async function portalPage(vp, name){
  const Pp = await A.ctx.newPage(); await Pp.setViewportSize(vp);
  const perrs = []; Pp.on('pageerror', e => perrs.push(String(e.message).slice(0, 200)));
  await Pp.goto('http://app.local/portal.html#sp=' + tok, { waitUntil: 'domcontentloaded' });
  const W2 = { ev: (f, a) => Pp.evaluate(f, a) };
  await Pp.waitForSelector('#tabs [data-tab="home"]', { timeout: 20000 }).catch(() => {}); await Pp.click('#tabs [data-tab="home"]').catch(() => {});   /* the portal opens on Home (tiles); their jobs are on My jobs */
  await HN.waitFor(W2, () => /Zedd Kitchen/.test((document.getElementById('main') || {}).innerText || ''), null, 20000);
  await Pp.evaluate(() => { const b = document.querySelector('#tabs [data-tab="home"]'); if (b) b.click(); });   /* My jobs has its own tab since the simple phone layout */
  await HN.waitFor(W2, () => !!document.querySelector('[data-myjob-open="PJ1"]'), null, 15000);
  await Pp.evaluate(() => { const b = [...document.querySelectorAll('[data-myjob-open], button')].find(x => x.offsetParent && (x.getAttribute('data-myjob-open') === 'PJ1')); if (b) b.click(); });
  const txt = await HN.waitFor(W2, () => { const c = document.querySelector('[data-assigned]'); return c ? c.innerText : null; }, null, 15000);
  const wide = await Pp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  await Pp.evaluate(() => { const c = document.querySelector('[data-assigned]'); if (c) c.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }); await sleep(300);
  try { await Pp.screenshot({ path: path.join(SHOTS, 'subscope_' + name + '.png'), fullPage: false, scale: 'device' }); } catch (e) {}
  await Pp.close();
  return { txt, perrs, wide };
}
const pDesk = await portalPage({ width: 1280, height: 900 }, 'portal_desk');
ok('C3 portal.html (the sub\'s own view via 👁 preview): "📋 Your part of this job" — Drywall: the two lines, Electrical: the one, qty + unit', !!pDesk.txt && /Your part of this job/.test(pDesk.txt) && /Hang 1\/2 in\. board/.test(pDesk.txt) && /Six LED can lights/.test(pDesk.txt) && /420 SF/.test(pDesk.txt) && /Drywall/.test(pDesk.txt) && /Electrical/.test(pDesk.txt), pDesk);
ok('C3 …no paint line, no demolition line, no $', !!pDesk.txt && !/Two coats|Remove old cabinets|\$/.test(pDesk.txt), pDesk.txt);
ok('C3 no page errors in the portal', pDesk.perrs.length === 0, pDesk.perrs);
const pPhone = await portalPage({ width: 390, height: 844 }, 'portal_phone');
ok('C4 phone width: the same card, no sideways scroll', !!pPhone.txt && /Your part of this job/.test(pPhone.txt) && pPhone.wide && pPhone.perrs.length === 0, pPhone);

/* ─── E. invoices ─── */
/* E-A: an e-mailed invoice, exact PO of Plumb House, from a sub NOT on that job (the server's decision is si.assignSub) */
const SI = require(path.join(BUILD, 'netlify/functions/_lib/subinv.js'));
const INVTXT = 'INVOICE\nQ&Z Demo Plumbing LLC\nInvoice #: 702\nDate: 12/01/2026\nBill To: GrayCo\nPO #: T604\nRough-in kitchen sink\nAmount due: $1,250.00\nTotal: $1,250.00';
const si = await SI.analyze({ from: { email: 'bills@qz-demo.test', name: 'Q&Z Demo Plumbing' }, subject: 'Invoice 702', text: INVTXT, date: now() }, [], { data: { projects: KV.projects, subs: KV.vendors, vendors: [], invs: [] }, now: Date.now(), ai: null });
ok('E0 server: exact PO, the sub not on the job → book + assignSub "po"', si.route === 'book' && si.job.pid === 'PJ4' && si.assignSub === 'po', { route: si.route, why: si.why, a: si.assignSub });
const REC = { id: 'MM-e702', kind: 'sub_invoice', from: 'bills@qz-demo.test', fromName: 'Q&Z Demo Plumbing', subject: 'Invoice 702', at: now(), files: [], si };
const booked = await A.ev(rec => { const I = window._gcSubInv; I.load([rec], {}); const tk = I.take(rec, { invoices: window._crm.invoices || [], expenses: window._crm.expenses || [] }); if (!tk || !tk.inv) return { tk };
  window._setInvoices(l => (Array.isArray(l) ? l : []).concat([tk.inv])); I.post([tk.inv]); return { id: tk.inv.id, flag: tk.inv.assignedSubFromInvoice }; }, REC);
ok('E1 the CRM books it (take → post, the same calls the invoices@ booking makes) and marks it "assign from invoice"', !!booked.id && booked.flag === 'po', booked);
const rP = await HN.waitFor(A, a => { const p = window._crm.projects.find(x => x.id === a[0]); const r = p && (p.subs || []).find(r => r.subId === a[1]); return r && r.scope ? r : null; }, ['PJ4', SUBP.id], 12000);
ok('E2 the sub is put on the job: addedFromInvoice { how po }, scope "Their trades" (Plumbing: the rough-in line only)', !!rP && rP.addedFromInvoice && rP.addedFromInvoice.how === 'po' && rP.scope.mode === 'trades' && rP.scope.lineIds.join() === 'p1' && rP.scope.auto === 'invoice', rP);
const fin = await HN.waitFor(A, id => { const inv = (window._crm.invoices || []).filter(i => i.id === id); const ex = (window._crm.expenses || []).filter(e => e.subInvId === id); return ex.length && ex[0].trade ? { n: inv.length, st: inv[0] && inv[0].status, ex: ex.length, cat: ex[0].category, trade: ex[0].trade, est: ex[0].status } : null; }, booked.id, 8000);
ok('E3 booked ONCE: one received invoice, one PENDING job cost — Subcontractor + Plumbing (nothing paid)', !!fin && fin.n === 1 && fin.st === 'received' && fin.ex === 1 && fin.cat === 'Subcontractor' && fin.trade === 'Plumbing' && fin.est === 'pending', fin);
const todo = await A.ev(() => { try { return JSON.parse(localStorage.getItem('gc_office_tasks') || '[]').filter(t => /^SUBSCOPE-ASSIGN/.test(t.id)); } catch (e) { return []; } });
const upd = await A.ev(() => (window._crm.projects.find(x => x.id === 'PJ4').updates || []).filter(u => /^SUBSCOPE-ASSIGN/.test(u.id)).map(u => u.text));
ok('E4 ONE note to the job\'s PM + the office: "Q&Z Demo Plumbing LLC invoiced Plumb House but wasn\'t assigned — added them from the invoice; check the scope."', (todo.length === 1 || upd.length === 1) && upd.length === 1 && /invoiced Plumb House but wasn't assigned — added them from the invoice; check the scope/.test(upd[0]) && (!todo.length || (todo[0].assignees.includes(PMM) && todo[0].assignees.includes(OFFICE))), { todo, upd });
for (let i = 0; i < 40; i++) { const p = (HN.cget('projects') || []).find(x => x.id === 'PJ4'); if (p && (p.subs || []).some(r => r.subId === SUBP.id)) break; await sleep(250); } syncKV();
ok('E5 the job is now in their portal', (await homeJobs(SESS[SUBP.id])).includes('PJ4'));
await A.ev(rec => { const I = window._gcSubInv; const tk = I.take(rec, { invoices: window._crm.invoices || [], expenses: window._crm.expenses || [] }); window.__tk2 = tk; }, REC);
ok('E6 the same e-mail again → "already" (never booked twice)', (await A.ev(() => window.__tk2 && window.__tk2.skip)) === 'already');
/* the same invoice from the sub portal (the filing path) */
const dd = await A.ev(id => { const inv = { id: 'SPI_E99', type: 'sub', pid: 'PJ4', sub: 'Q&Z Demo Plumbing LLC', subId: 'SUBplm4', amt: 1250, invNum: '702', recvDate: new Date().toISOString().slice(0, 10), source: 'sub-portal', status: 'received' };
  const notes = []; const out = window._gcSubScope.dropDupInvs([inv], (pid, fn) => { const q = { updates: [] }; fn(q); notes.push(q.updates); }, (q, i, t) => q.updates.push({ id: i, text: t })); return { kept: out.length, notes }; }, booked.id);
ok('E7 the same invoice sent in the sub portal (same sub, same #702) is NOT booked again — a line on the job says so', dd.kept === 0 && /already booked/.test(JSON.stringify(dd.notes)), dd);
const dd2 = await A.ev(() => window._gcSubScope.dropDupInvs([{ id: 'SPI_E98', type: 'sub', pid: 'PJ4', subId: 'SUBplm4', amt: 300, invNum: '703', source: 'sub-portal' }]).length);
ok('E7 …a different invoice # from the portal is booked as usual', dd2 === 1);

/* E-B: waiting invoices (no certain job) for Quill Electric; later he is put on jobs */
const yday = ymd(Date.now() - 864e5);
const W1 = { id: 'MM-w1', kind: 'sub_invoice', from: 'q@quill.test', fromName: 'Quill Electric', subject: 'Invoice 88', at: now(), files: [], si: { route: 'match', why: 'no job matched', payee: 'sub', sub: { id: SUBC.id, name: SUBC.name, conf: 95 }, read: { vendor: 'Quill Electric', invoiceNumber: '88', total: 900, po: 'T602', jobAddress: '' }, recvDate: yday, top: [], job: null } };
const W2 = { id: 'MM-w2', kind: 'sub_invoice', from: 'q@quill.test', fromName: 'Quill Electric', subject: 'Invoice 89', at: now(), files: [], si: { route: 'match', why: 'no job matched', payee: 'sub', sub: { id: SUBC.id, name: SUBC.name, conf: 95 }, read: { vendor: 'Quill Electric', invoiceNumber: '89', total: 410, po: '', jobAddress: '' }, recvDate: yday, top: [], job: null } };
const W3 = { id: 'MM-w3', kind: 'sub_invoice', from: 'q@quill.test', fromName: 'Quill Electric', subject: 'Invoice 90', at: now(), files: [], si: { route: 'match', why: 'no job matched', payee: 'sub', sub: { id: SUBC.id, name: SUBC.name, conf: 95 }, read: { vendor: 'Quill Electric', invoiceNumber: '90', total: 230, po: '', jobAddress: '' }, recvDate: yday, top: [], job: null } };
await A.ev(l => window._gcSubInv.load(l, {}), [REC, W1, W2, W3]);
await sleep(500);
ok('E8 waiting alone does nothing (no job for them yet)', (await A.ev(() => (window._crm.invoices || []).filter(i => /w[123]$/.test(i.mailId || '')).length)) === 0);
/* Schedule: Quill Electric on Lakeside Office (PO T602) */
await A.ev(sid => { window._setSchedule(prev => (Array.isArray(prev) ? prev : []).concat([{ id: 'SCH' + Date.now().toString(36) + 'q', pid: 'PJ2', subId: sid, vendor: 'Quill Electric', title: 'Electrical rough-in', date: new Date(Date.now() + 864e5).toISOString().slice(0, 10), createdAt: new Date().toISOString() }])); }, SUBC.id);
const att = await HN.waitFor(A, () => (window._crm.invoices || []).find(i => i.mailId === 'MM-w1') || null, null, 15000);
ok('E9 Schedule add → the waiting invoice with Lakeside Office\'s PO is attached there by itself (received, waiting for approval)', !!att && att.pid === 'PJ2' && att.status === 'received' && att.subId === SUBC.id && att.attachedFrom && att.attachedFrom.how === 'po', att);
const ex9 = await HN.waitFor(A, id => { const e = (window._crm.expenses || []).find(x => x.subInvId === id); return e && e.trade ? e : null; }, att && att.id, 6000);
ok('E9 …its job cost: Subcontractor + Electrical, pending', !!ex9 && ex9.category === 'Subcontractor' && ex9.trade === 'Electrical' && ex9.status === 'pending', ex9);
ok('E9 …the two invoices with nothing exact are NOT attached anywhere', (await A.ev(() => (window._crm.invoices || []).filter(i => i.mailId === 'MM-w2' || i.mailId === 'MM-w3').length)) === 0);
/* the hub: Quill Electric on Hub Tower → "attach to this job?" ✓ / ✗ */
await A.ev(() => { ['gcsub-hub', 'gcsub-add', 'gcss-sheet'].forEach(id => { const e = document.getElementById(id); if (e) e.remove(); }); });
await A.ev(sid => window._gcSubJobs.addToJob('PJ3', sid, 'Electrical'), SUBC.id);
await A.ev(pid => window._gcSubHub.open(pid), 'PJ3');
const pr = await HN.waitFor(A, () => { const b = document.querySelector('#gcsub-hub [data-gcss-invprompt]'); return b ? b.innerText : null; }, null, 10000);
ok('E10 on the job: "🧾 Quill Electric has 2 unplaced invoices — attach to this job?" with ✓ / ✗ for each', !!pr && /Quill Electric has 2 unplaced invoices — attach to this job\?/.test(pr) && (pr.match(/✓ Attach/g) || []).length === 2 && (pr.match(/✗ Not this job/g) || []).length === 2, pr);
await shot(A, 'invoice_prompt', '#gcsub-hub');
await A.ev(() => document.querySelector('#gcsub-hub [data-gcss-invno="MM-w3"]').click());
const no = await HN.waitFor(A, () => { const p = window._crm.projects.find(x => x.id === 'PJ3'); return (p.invPromptNo || []).find(x => x.mailId === 'MM-w3') || null; }, null, 8000);
ok('E11 ✗ Not this job → kept on the job (invPromptNo: who / when), the invoice still waits in 🧾 Match', !!no && !!no.at && !!no.by && (await A.ev(() => (window._crm.invoices || []).filter(i => i.mailId === 'MM-w3').length)) === 0, no);
await A.ev(() => { const h = document.getElementById('gcsub-hub'); if (h && h.__paint) h.__paint(); });
await HN.waitFor(A, () => !!document.querySelector('#gcsub-hub [data-gcss-invok="MM-w2"]'), null, 5000);
await A.ev(() => document.querySelector('#gcsub-hub [data-gcss-invok="MM-w2"]').click());
const a2 = await HN.waitFor(A, () => (window._crm.invoices || []).find(i => i.mailId === 'MM-w2') || null, null, 8000);
ok('E12 ✓ Attach → booked on Hub Tower (received; the person who attached it recorded)', !!a2 && a2.pid === 'PJ3' && a2.status === 'received' && a2.attachedFrom && a2.attachedFrom.how === 'person', a2);
const left = await A.ev(() => { const h = document.getElementById('gcsub-hub'); if (h && h.__paint) h.__paint(); return window._gcSubScope.prompts('PJ3').length; });
ok('E12 …nothing left to ask on that job', left === 0, left);
ok('E13 nothing was paid (every booked sub invoice is "received")', await A.ev(() => (window._crm.invoices || []).filter(i => i.type === 'sub').every(i => i.status === 'received')));
ok('E14 the server sent nothing anywhere', OUT.length === 0, OUT);
ok('Z no page errors / no alert-confirm-prompt dialogs (admin)', A.errs.length === 0 && A.dialogs.length === 0, A.errs.concat(A.dialogs).slice(0, 5));
await A.close();

/* ─── D. role gate + phone width ─── */
const E = await crm(EST);
await E.ev(pid => window._gcSubHub.open(pid), 'PJ1');
const ec = await HN.waitFor(E, sid => { const c = document.querySelector('#gcsub-hub [data-gcss-card="' + sid + '"]'); return c ? c.innerHTML : null; }, SUBA.id, 10000);
ok('D1 an estimator (not admin / office / PM) sees the scope line but no ✎ / 📋 Pick scope button', !!ec && /Portal scope/.test(ec) && !/data-gcss="edit"/.test(ec), ec);
const es = await E.ev(() => window._gcSubScope.setScope('PJ1', 'SUBdry1', { mode: 'job', lineIds: [], lines: [], trades: [] }));
ok('D1 …and saving a scope is refused by role', es === null);
await E.ev(() => document.querySelector('#gcsub-hub [data-act="add-sub"]') && document.querySelector('#gcsub-hub [data-act="add-sub"]').click());
await sleep(800);
ok('D1 …the add sheet has no picker for them', !(await E.ev(() => !!document.querySelector('#gcss-add-host .gcss'))));
ok('D1 no page errors / dialogs', E.errs.length === 0 && E.dialogs.length === 0, E.errs.concat(E.dialogs).slice(0, 4));
await E.close();
const M = await crm(PMM, { mobile: true });
await M.ev(pid => window._gcSubHub.open(pid), 'PJ1');
await HN.waitFor(M, () => !!document.querySelector('#gcsub-hub [data-act="add-sub"]'), null, 8000);
await M.ev(() => document.querySelector('#gcsub-hub [data-act="add-sub"]').click());
await HN.waitFor(M, () => !!document.querySelector('#gcsub-add #as-sub'), null, 5000);
await M.page().selectOption('#gcsub-add #as-sub', SUBC.id);
const mp = await HN.waitFor(M, () => { const h = document.querySelector('#gcss-add-host .gcss'); if (!h) return null; const r = h.getBoundingClientRect(); return { w: r.width, vw: window.innerWidth, fits: r.right <= window.innerWidth + 1 && h.scrollWidth <= h.clientWidth + 1, mode: h.getAttribute('data-gcss-mode'), m: (h.querySelector('[data-gcss-matched]') || { getAttribute: () => '' }).getAttribute('data-gcss-matched') }; }, null, 8000);
ok('D2 a PM can pick (by role); at phone width (390) the picker fits — no sideways scroll; Electrical matched', !!mp && mp.fits && mp.mode === 'trades' && mp.m === 'Electrical', mp);
await shot(M, 'picker_phone');
ok('D2 no page errors / dialogs (PM, phone)', M.errs.length === 0 && M.dialogs.length === 0, M.errs.concat(M.dialogs).slice(0, 4));
await M.close();

const n = R.filter(Boolean).length;
console.log('\nSUBSCOPE ' + n + '/' + R.length + ' passed');
process.exit(n === R.length ? 0 : 1);
