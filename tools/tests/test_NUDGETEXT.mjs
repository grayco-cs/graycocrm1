// test_NUDGETEXT.mjs [build-dir] [shots-dir] — patch NUDGETEXT, the CRM page + the real server (owner 12/16: "when I nudge someone do they
// get the text and whatever message I say with the nudge etc, I want those alerts to be texts"; "only admin can nudge"; "no nudge at
// night, wait till next morning for employees"; the button is now "📌 Follow up"). Offline harness (wN), made-up people and leads only;
// the page's appr-away calls are answered by netlify/functions/appr-away.js itself (mocked Twilio / push / KV).
//   A. an admin follows up with a PM from the Leads list ("📌 Follow up with Gary Zedmore", no "Nudge" anywhere): the To-Do
//      "📌 Follow-up from Wesley: Call the customer — Zedd Kitchen Remodel" + exactly ONE text to Gary's cell with the note and the lead.
//   B. again from the lead drawer, no note → a second text with the reason and (×2).
//   C. the job page header: "📌 Follow up – Gary" (no "Nudge").
//   D. an admin followed up → the To-Do only, 0 texts; an estimator → a text.
//   E. the PM (not an admin): no Follow up button anywhere; his own follow-up call is refused by the server.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_NUDGETEXT.mjs [build]
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { computer, signIn, sleep, cset, cget, resetCloud, ACCOUNTS, waitFor, mclick, onFn } from './lib/wN/harness_N.mjs';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const build = process.argv[2] || '.';
const FN = path.join(path.resolve(build), 'netlify', 'functions');
process.env.TWILIO_FROM = '+19015550999'; process.env.CRM_URL = 'https://crm.test'; delete process.env.SMS_ALERTS_OFF;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); };

/* ── the server, for real (mocked sends) ── */
const ST = require(path.join(FN, '_lib', 'stafftext.js')), SA = require(path.join(FN, '_lib', 'smsalert.js'));
const SQ = require(path.join(FN, '_lib', 'staffquiet.js')), SP = require(path.join(FN, '_lib', 'staffpush.js'));
const portal = require(path.join(FN, 'portal.js')), AA = require(path.join(FN, 'appr-away.js'));
const GZ = 'gzedmore@grayco-cs.com'; ACCOUNTS[GZ] = { pw: 'Correct-Horse-5', id: 'u-gz', name: 'Gary Zedmore', role: 'staff' };
const USERS = [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', phone: '901-555-0101', active: true },
  { id: 'u5', name: 'Nick Gray', email: 'ngray@grayco-cs.com', role: 'Admin', phone: '901-555-0105', active: true },
  { id: 'u3', name: 'Sam Testbid', email: 'sbiffle@grayco-cs.com', role: 'Estimator', phone: '901-555-0103', active: true },
  { id: 'u4', name: 'Gary Zedmore', email: GZ, role: 'Project Manager', phone: '901-555-0104', active: true }];
const DAY = Date.parse('2026-12-16T16:00:00Z');   /* 10 AM Central — the server's clock (the page uses the real one) */
const kv = {}, sent = [];
const kvCas = async (k, f) => { const nv = f(kv[k] == null ? null : JSON.parse(JSON.stringify(kv[k]))); if (nv !== undefined) kv[k] = nv; return { ok: true, value: kv[k] }; };
Object.assign(ST._D, { now: () => DAY, kvGet: async k => kv[k], kvCas });
Object.assign(SA._D, { now: () => DAY, kvGet: async k => kv[k], kvCas, send: async (to, body) => { sent.push({ to: String(to).replace(/\D/g, '').slice(-10), body }); return { ok: true }; },
  paused: async () => false, optouts: async () => ({}), consentNo: async () => false, people: async () => ({ users: USERS, staff: [] }), hours: async () => null, textLog: async () => true });
SQ.settings = async () => Object.assign({}, SQ.DEF);
SP.send = async to => ({ to: [], none: to.slice(), held: [] });
portal._core.crmData = async () => ({ users: USERS });
const WHO = { admin: { ok: true, email: 'wjohnson@grayco-cs.com', admin: true, name: 'Wesley Johnson' }, gary: { ok: true, email: GZ, admin: false, role: 'Project Manager' } };
const notifies = [];
onFn('appr-away', async ({ body, A }) => {
  if (!body || body.op !== 'notify') return { ok: true, push: { ready: false }, away: [], admins: [], bell: [] };
  notifies.push({ from: A.name, body });
  const a = await AA._act(body, WHO[A.name]);
  return a.status === 200 ? a.out : { status: a.status, body: a.out };
});
const toPh = ph => sent.filter(x => x.to === ph);

/* ── the CRM's data ── */
resetCloud(); const at = new Date(Date.now() - 3 * 864e5).toISOString();
cset('users', USERS.map(u => Object.assign({}, u)));
const L = (id, o) => Object.assign({ id, client: o.name, stage: 'New Lead', createdAt: at, updatedAt: at, phone: '(901) 555-0142', address: '12 Test Cove, Memphis, TN' }, o);
cset('leads', [L('LZ1', { name: 'Zedd Kitchen Remodel', pm: 'Gary Zedmore', scope: 'Kitchen remodel' }), L('LZ3', { name: 'Zedd Fence Repair', pm: 'Nick Gray', scope: 'Fence' }),
  L('LZ4', { name: 'Zedd Deck Bid', pm: 'Sam Testbid', scope: 'Deck' })]);
cset('projects', [{ id: 'PZ1', name: 'Zedd Office Remodel', client: 'Zedd Test Client', pm: 'Gary Zedmore', status: 'active', companyId: 'construction', createdAt: at, updatedAt: at }]);
cset('gc_office_tasks', []);
const tasks = () => { let v = cget('gc_office_tasks'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } return (Array.isArray(v) ? v : []).filter(t => t && t.kind === 'nudge'); };
const errsOf = c => c.errs.filter(e => !/ResizeObserver/.test(e));
const leadsReady = c => waitFor(c, () => (window._crm && window._crm.leads || []).length >= 3 && (window._crm.users || []).length >= 4, null, 60000, 500);
const NOTE = 'call the homeowner today';

/* A. the admin follows up with Gary from the Leads list */
const Adm = await computer('admin', { build });
await signIn(Adm, 'wjohnson@grayco-cs.com', 12000); await leadsReady(Adm); await sleep(3000);
await Adm.ev(() => window._setView('leads')); await waitFor(Adm, () => !!document.querySelector('#gc-leads-hub [data-gcl-asg="LZ1"]'), null, 30000, 400);
for (let i = 0; i < 4; i++) { await mclick(Adm.page(), '#gc-leads-hub [data-gcl-asg="LZ1"]'); await sleep(900); if (await Adm.ev(() => !!document.querySelector('#gcl-asgpick .gcn-sec'))) break; await Adm.ev(() => { const p = document.getElementById('gcl-asgpick'); if (p) p.remove(); }); await sleep(1500); }   /* the Leads list may still be painting */
await Adm.ev(() => { const d = document.querySelector('#gcl-asgpick details.lb-f'); if (d) d.open = true; });   /* LEADBTN: one closed line at the bottom of the pull-down */
let m = await Adm.ev(() => { const p = document.getElementById('gcl-asgpick'); if (!p) return { nopicker: true, can: window._gcNudge && window._gcNudge.canGive(), admin: !!(window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin()) }; const sec = p && p.querySelector('.gcn-sec'); return sec ? { h: (sec.querySelector('.gcn-h') || {}).textContent || '', go: (sec.querySelector('[data-gcn-go]') || {}).textContent || '', all: sec.innerText } : null; });
ok('admin: the Assigned chip opens "📌 Follow up with Gary Zedmore"', m && m.h && /^📌 Follow up with Gary Zedmore/.test(m.h) && /Follow up/.test(m.go), m);
ok('…no visible "Nudge" in the menu', m && m.all && !/nudg/i.test(m.all), m && m.all);
await mclick(Adm.page(), '#gcl-asgpick [data-gcn-r="Call the customer"]');
await Adm.page().locator('#gcl-asgpick [data-gcn-note]').fill(NOTE, { timeout: 5000 }).catch(() => {});
await mclick(Adm.page(), '#gcl-asgpick [data-gcn-go]'); await sleep(2500);
await waitFor(Adm, () => true, null, 100); for (let i = 0; i < 20 && !sent.length; i++) await sleep(300);
let T = tasks();
ok('the To-Do: "📌 Follow-up from Wesley: Call the customer — Zedd Kitchen Remodel"', T.length === 1 && T[0].label === '📌 Follow-up from Wesley: Call the customer — Zedd Kitchen Remodel' && T[0].assignees[0] === GZ, T.map(t => t.label));
ok('the page asked the server for a follow-up text (kind nudge) for Gary', notifies.length === 1 && notifies[0].body.kind === 'nudge' && notifies[0].body.body === NOTE, notifies.map(n => n.body));
ok('exactly ONE text, to Gary\'s cell, with the note and the lead', sent.length === 1 && toPh('9015550104').length === 1 && sent[0].body.includes(NOTE) && sent[0].body.includes('Zedd Kitchen Remodel'), sent);
ok('…worded "Follow-up from Wesley: Call the customer — Zedd Kitchen Remodel. call the homeowner today"', sent[0] && sent[0].body.includes('Follow-up from Wesley: Call the customer — Zedd Kitchen Remodel. ' + NOTE), sent[0]);
const tst = await Adm.ev(() => (document.getElementById('gcn-toast') || {}).textContent || '');
ok('the toast says Follow-up (no "nudge")', /Follow-up/.test(tst) && !/nudg/i.test(tst), tst);

/* B. again from the drawer, no note */
await Adm.ev(() => window._gcLeadsHub.open('LZ1')); await sleep(2000);
const dr = await Adm.ev(() => { const d = document.getElementById('gcl-drawer'); const h = d && d.querySelector('.gcn-dr'); return h ? h.innerText : ''; });
ok('the lead drawer: "📌 Follow up – Gary" and "followed up … by Wesley", no "Nudge"', /📌 Follow up – Gary/.test(dr) && /followed up just now by Wesley/.test(dr) && !/nudg/i.test(dr), dr);
await mclick(Adm.page(), '#gcl-drawer [data-gcn-open="lead|LZ1"]'); await sleep(700);
ok('…its menu: "📌 Follow up with Gary Zedmore", no "Nudge"', await Adm.ev(() => { const x = document.getElementById('gcn-menu'); return !!x && /Follow up with Gary Zedmore/.test(x.innerText) && !/nudg/i.test(x.innerText) && /Follow up with/.test(x.getAttribute('aria-label') || ''); }));
await mclick(Adm.page(), '#gcn-menu [data-gcn-r="Update the stage"]'); await mclick(Adm.page(), '#gcn-menu [data-gcn-go]');
for (let i = 0; i < 20 && sent.length < 2; i++) await sleep(300);
ok('re-follow-up: a second text with the reason and (×2)', toPh('9015550104').length === 2 && /Update the stage/.test(sent[1].body) && /\(×2\)/.test(sent[1].body), sent.slice(1));
await Adm.ev(() => { const x = document.getElementById('gcn-menu'); if (x) x.remove(); window._gcLeadsHub.close(); }); await sleep(600);

/* C. the job page header */
await Adm.ev(() => window._navToJob('PZ1')); await sleep(3500);
await waitFor(Adm, () => !!document.querySelector('.gcn-job [data-gcn-open]'), null, 8000, 300);
const jb = await Adm.ev(() => { const e = document.querySelector('.gcn-job'); return e ? e.innerText : ''; });
ok('the job page: "📌 Follow up – Gary" in the header, no "Nudge"', /📌 Follow up – Gary/.test(jb) && !/nudg/i.test(jb), jb);
await Adm.ev(() => { try { window._openJobDetail(null); } catch (e) {} window._setView('leads'); }); await sleep(2000);

/* D. an admin → the To-Do only; an estimator → a text */
let n0 = sent.length, r = await Adm.ev(() => !!window._gcNudge.send('lead', 'LZ3', { reason: 'Call the customer', note: 'fence posts' }));
await sleep(3000);
ok('an admin followed up (Nick): the To-Do, 0 texts', r && tasks().some(t => t.nudgeId === 'LZ3') && sent.length === n0, sent.slice(n0));
r = await Adm.ev(() => !!window._gcNudge.send('lead', 'LZ4', { reason: 'Bid it or pass on it', note: 'bid due Friday' }));
for (let i = 0; i < 20 && sent.length === n0; i++) await sleep(300);
ok('an estimator followed up (Sam): one text with the note', r && toPh('9015550103').length === 1 && /bid due Friday/.test(toPh('9015550103')[0].body), sent.slice(n0));

/* E. the PM: no buttons, refused by the server */
const G = await computer('gary', { build });
await signIn(G, GZ, 12000); await leadsReady(G); await sleep(3000);
{ const ev0 = G.ev; G.ev = async (fn, arg) => { for (let i = 0; ; i++) { try { return await ev0(fn, arg); } catch (e) { if (i >= 5 || !/context was destroyed|navigation/i.test(String(e && e.message))) throw e; await sleep(2500); await leadsReady(G); } } }; }   /* the page may reload once after the sign-in */
await waitFor(G, () => typeof window._setView === 'function' && !!window._gcNudge && !/Loading system data/.test(document.body.innerText.slice(0, 300)), null, 90000, 500); await sleep(2000);
await G.ev(() => { try { window._setView('leads'); } catch (e) {} }); await sleep(2500);
await waitFor(G, () => !!(window._gcLeadsHub && window._gcLeadsHub.open), null, 30000, 400);
await G.ev(() => { try { window._gcLeadsHub.open('LZ3'); } catch (e) {} }); await sleep(2000);
const gd = await G.ev(() => ({ open: !!document.querySelector('[data-gcn-open]'), can: !!(window._gcNudge.canNudge && window._gcNudge.canNudge()), send: !!window._gcNudge.send('lead', 'LZ4', { reason: 'Call the customer' }) }));
ok('the PM: no Follow up button on the lead, cannot send one', !gd.open && !gd.can && !gd.send, gd);
await G.ev(() => { try { window._gcLeadsHub.close(); } catch (e) {} }); await sleep(500);
await G.ev(() => { try { window._navToJob('PZ1'); } catch (e) {} }); await sleep(3500);
ok('…and none on the job page header', !(await G.ev(() => !!document.querySelector('.gcn-job [data-gcn-open]'))));
n0 = sent.length;
const gr = await G.ev(() => window._gcNotify('Sam Testbid', { kind: 'nudge', title: 'Follow-up from Gary: Call the customer — Zedd Deck Bid', body: 'please' }));
ok('the PM sending a follow-up to the server directly → refused, nothing sent', (!gr || gr.ok !== true) && sent.length === n0, gr);

for (const [nm, c] of [['admin', Adm], ['Gary', G]]) ok('no page errors (' + nm + ')', !errsOf(c).length, errsOf(c).slice(0, 3));
const np = R.filter(Boolean).length; console.log('NUDGETEXT ' + np + '/' + R.length);
for (const c of [Adm, G]) { try { await c.b.close(); } catch (e) {} }
process.exit(np === R.length ? 0 : 1);
