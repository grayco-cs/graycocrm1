// test_SUBAUTO_fn.mjs <build-dir> — patch SUBAUTO (owner approved 12/9): the sub autopilot for expiring documents + the bid pipeline's
// "who may post". Offline, made-up subs and people only; every send goes to a fake (nothing leaves this computer, nobody is contacted).
//   A. the rules: steps 30 / 14 / 3 / 0 days then weekly; business hours; papers (CRM approved, bid-site only, a new upload waiting, denied)
//   B. the run (fakes): who gets an e-mail, ONE per sub per day, English / Spanish, the bid-portal link, no navy, never a customer, a new
//      upload waiting → nothing, the older coi_requests run's send that day counts, a second run sends nothing, the ⚡ switch holds it
//      ("held"), outside business hours nothing, the log for the CRM line
//   C. data-entry mode: the e-mail (tagged 'subdoc') goes through pause.js while paused; the same e-mail untagged is skipped
//   D. the PM / office To-Do for an expired COI on an active job (never a text), ticked off once a current COI is on file
//   E. the bid site: action 'doc-expiry' (the real subportal.js on qaa_world's in-memory Supabase) — the signed-in sub's own banner items
//   F. ⚡ Automations row sub_doc_expiry (sub, A, ON) — the same line in index.html; patch_SUBAUTO.py idempotent; the CRM page pieces
//   G. bid pipeline: ppready canSee / canPost (Owners, the office, the bid's estimator); bid-hub posterRole lets the office post
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/* Wednesday Dec 9 2026, 10:00 AM Central (16:00 UTC) — time still moves */
const RealDate = Date, CLOCK_OFFSET = RealDate.parse('2026-12-09T16:00:00Z') - RealDate.now();
class FakeDate extends RealDate { constructor(...a){ if (a.length) super(...a); else super(RealDate.now() + CLOCK_OFFSET); } static now(){ return RealDate.now() + CLOCK_OFFSET; } }
FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
globalThis.Date = FakeDate;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const SA = require(FN + '/_lib/subauto.js');
/* patch SUBQUIET: the sub-notice gate on in-memory fakes (the Owner's default urgent list; nothing read from or written to a database) */
const SN = require(FN + '/_lib/subnotify.js'), SNS = { st: null, portal: [] }; let SNT = Date.parse('2026-12-09T16:00:00Z');
Object.assign(SN._D, { now: () => SNT, readSettings: async () => null, state: async () => SNS.st, account: async () => null, portal: async r => { SNS.portal.push(r); return true; },
  cas: async fn => { const v = fn(SNS.st == null ? null : JSON.parse(JSON.stringify(SNS.st))); if (v !== undefined) SNS.st = v; return { ok: true }; } });
const T0 = Date.parse('2026-12-09T16:00:00Z');
const day = (n, t) => new Date((t || T0) + n * 864e5).toISOString().slice(0, 10);

/* ── A. the rules ── */
/* SUBREVIEW (owner 12/14): the steps are 30 / 14 (portal only) · 7 / on the day (e-mail + text) · weekly after — the 3-day step is gone */
ok('A1 steps: 31 days → nothing; 30 → d30; 15 → d30; 14 → d14; 8 → d14; 7 → d7; 4 → d7; 1 → d7; 0 → d0; −3 → d0; −7 → w1; −15 → w2',
  [31, 30, 15, 14, 8, 7, 4, 1, 0, -3, -7, -15].map(SA.stepOf).join() === ',d30,d30,d14,d14,d7,d7,d7,d0,d0,w1,w2', [31, 30, 15, 14, 8, 7, 4, 1, 0, -3, -7, -15].map(SA.stepOf));
ok('A2 weekly stops after 52 weeks', SA.stepOf(-7 * 52) === 'w52' && SA.stepOf(-7 * 53) === null);
ok('A3 business hours: Wed 10 AM Central yes; 7 AM / 5 PM no; Saturday no',
  SA.businessHours(T0) && !SA.businessHours(Date.parse('2026-12-09T13:00:00Z')) && !SA.businessHours(Date.parse('2026-12-09T23:00:00Z')) && !SA.businessHours(Date.parse('2026-12-12T16:00:00Z')));
const crmSub = { id: 'S1', isSub: true, insExp: day(10), wcExp: day(-2), wcExempt: false, licenseExp: day(200) };
let ps = SA.papersOf(crmSub, [], null, T0);
ok('A4 CRM record: COI 10 days, WC −2 days, license 200 days (W-9 with no date is not a paper here)', ps.map(p => p.paper + ':' + p.days).join() === 'coi:10,wc:-2,license:200', ps);
ps = SA.papersOf(crmSub, [{ type: 'insurance_general', expirationDate: day(380), uploadedAt: new Date(T0 - 864e5).toISOString() }, { type: 'insurance_workers_comp', expirationDate: day(300), rejected: { reason: 'Expired' } }], null, T0);
ok('A5 a newer COI uploaded on the bid site (not approved yet) → pending; a denied WC never counts', ps.find(p => p.paper === 'coi').pending === day(380) && !ps.find(p => p.paper === 'wc').pending, ps);
ps = SA.papersOf(null, [{ type: 'license', expirationDate: day(5) }, { type: 'license', expirationDate: day(-40) }, { type: 'w9', expirationDate: day(-1), rejected: { reason: 'x' } }], null, T0);
ok('A6 a bid-site-only account: its own newest paper counts, a denied one never', ps.length === 1 && ps[0].paper === 'license' && ps[0].days === 5, ps);
ps = SA.papersOf(crmSub, [], { coi: day(400) }, T0);
ok('A7 a paper sent from the sub portal and not filed yet → pending', ps.find(p => p.paper === 'coi').pending === day(400));
const bn = SA.banner(crmSub, [], null, T0);
ok('A8 banner: COI expiring (10 days), WC expired; the license 200 days out is not shown', bn.map(b => b.paper + ':' + b.state).join() === 'coi:expiring,wc:expired', bn);

/* ── B. the run ── */
const USERS = [{ id: 'u1', name: 'Olive Owner', email: 'owner@grayco-cs.com', role: 'Admin', payType: 'owner', active: true },
  { id: 'u2', name: 'Ola Office', email: 'office@grayco-cs.com', role: 'Office Manager', active: true },
  { id: 'u3', name: 'Pat Manager', email: 'pm1@grayco-cs.com', role: 'Project Manager', active: true }];
function world(t){
  const vendors = [
    { id: 'S30', isSub: true, company: 'Thirty Drywall LLC', email: 'thirty@demo.test', insExp: day(30, t) },
    { id: 'SES', isSub: true, company: 'Pintores Demo', email: 'pintores@demo.test', lang: 'es', wcExp: day(-7, t) },
    { id: 'SPEND', isSub: true, company: 'Pending Roofing', email: 'pending@demo.test', insExp: day(14, t) },
    { id: 'SCUST', cat: 'Customer', company: 'Not A Sub Inc', email: 'cust@demo.test', insExp: day(3, t) },
    { id: 'STWO', isSub: true, company: 'Two Papers Co', email: 'two@demo.test', insExp: day(3, t), licenseExp: day(0, t) },
    { id: 'SCOI', isSub: true, company: 'Already Texted Co', email: 'texted@demo.test', insExp: day(30, t) },
    { id: 'S31', isSub: true, company: 'Far Out Co', email: 'far@demo.test', insExp: day(31, t) },
    { id: 'SSUP', cat: 'Supplier', company: 'Demo Supply', email: 'supply@demo.test', insExp: day(14, t) },
    { id: 'SNOMAIL', isSub: true, company: 'No Mail Co', insExp: day(3, t) },
    { id: 'SGONE', isSub: true, company: 'Merged Co', email: 'merged@demo.test', insExp: day(3, t), mergedInto: 'S30' },
    { id: 'SJOB', isSub: true, company: 'On Job Framing', email: 'onjob@demo.test', insExp: day(-20, t) }
  ];
  const projects = [
    { id: 'P1', name: 'Demo Clinic Reroof', status: 'Active', pm: 'Pat Manager', subs: [{ subId: 'SJOB', name: 'On Job Framing', status: 'In Progress' }] },
    { id: 'P2', name: 'Demo Old Job', status: 'Completed', pm: 'Pat Manager', subs: [{ subId: 'SJOB', name: 'On Job Framing' }] },
    { id: 'P3', name: 'Demo Lead Job', status: 'Bidding', pm: 'Pat Manager', subs: [{ subId: 'SJOB' }] }
  ];
  return { vendors, projects, users: USERS };
}
const bidUsers = [{ id: 'bsup', role: 'supplier', approved: true, email: 'bidonly@demo.test', company: 'Bid Only Supply', lang: 'es' }, { id: 'bspend', role: 'sub', approved: true, email: 'pending@demo.test', company: 'Pending Roofing', crmSubId: 'SPEND' },
  { id: 'badmin', role: 'admin', email: 'staff@grayco-cs.com' }];
const subdocs = { bsup: [{ type: 'license', expirationDate: day(14) }], bspend: [{ type: 'insurance_general', expirationDate: day(380), uploadedAt: new Date(T0 - 2 * 864e5).toISOString() }] };
function mk(opts){
  opts = opts || {}; SNT = opts.t || T0;
  const S = { state: opts.state || {}, sent: [], todos: [], held: [], on: opts.on !== false };
  const deps = {
    now: () => opts.t || T0,
    crm: async () => ({ data: world(T0), merges: {} }),   /* the papers' dates stay; the clock moves */
    crmSubOf: (d, u) => u.crmSubId ? d.vendors.find(v => v.id === u.crmSubId) || null : null,
    bidUsers: async () => bidUsers, subdocs: async () => subdocs, pending: async () => ({}),
    state: async () => JSON.parse(JSON.stringify(S.state)), cas: async fn => { S.state = fn(JSON.parse(JSON.stringify(S.state))); return { ok: true }; },
    coiToday: async () => ({ SCOI: 1 }),
    send: async (to, subject, html) => { let tag = ''; try { tag = require(FN + '/_lib/custquiet.js').tag(); } catch (e) {} S.sent.push({ to, subject, html, tag }); return true; },
    isOn: async () => S.on, held: async (k, n, sample) => { S.held.push({ k, n, sample }); },
    todos: async (items, keep, subIds) => { S.todos.push({ items, keep, subIds }); return { added: items.length, closed: 0 }; }
  };
  return { S, deps };
}
let W1 = mk(), r1 = await SA.run(W1.deps);
const to = W1.S.sent.map(x => x.to).sort();
ok('B1 SUBQUIET: e-mailed only once a paper has RUN OUT — Spanish WC week 1, two papers (license on the day + COI), On Job Framing; nobody else',
  to.join() === ['onjob@demo.test', 'pintores@demo.test', 'two@demo.test'].sort().join(), { to, r1 });
ok('B1b SUBQUIET: "expiring in 30 / 14 days" (Thirty Drywall, the supplier, the bid-site-only supplier) → portal only (the banner), the step still done once', r1.portalOnly === 3 && W1.S.state.log.S30 && W1.S.state.log.S30[0].how === 'portal', r1);
ok('B2 never a customer record, a merged duplicate, a sub with no e-mail, a date 31 days out, or staff', !to.some(e => /cust@|merged@|far@|grayco-cs/.test(e)));
ok('B3 a new COI uploaded on the bid site (waiting for GrayCo) → no e-mail to that sub', !to.includes('pending@demo.test'));
ok('B4 the older coi_requests run already reminded a sub today → no second message that day', !to.includes('texted@demo.test'));
const two = W1.S.sent.filter(x => x.to === 'two@demo.test');
ok('B5 ONE e-mail per sub per day — both papers in it (license on the day first, then the COI in 3 days)', two.length === 1 && /expires on December 9, 2026/.test(two[0].subject) && /\(\+1 more\)/.test(two[0].subject) && /Your insurance expires on December 12, 2026/.test(two[0].html), two.map(x => x.subject));
const es = W1.S.sent.find(x => x.to === 'pintores@demo.test');
ok('B6 Spanish for a Spanish-speaking sub: "su seguro de compensación al trabajador venció el 2 de diciembre de 2026 — suba el nuevo"', es && /venció el 2 de diciembre de 2026/.test(es.subject) && /suba el nuevo/.test(es.subject) && /Subir el nuevo/.test(es.html), es && es.subject);
const th = SA.mail({ name: 'Thirty Drywall LLC', lang: 'en', items: [{ paper: 'coi', type: 'insurance_general', label: 'insurance', exp: day(30), days: 30 }] });
ok('B7 the e-mail links to the bid portal\'s My Documents on that paper', th && th.html.includes('https://bids.grayco-cs.com/?go=docs&amp;paper=insurance_general') && /Your insurance expires on January 8, 2027/.test(th.html), th && th.html.slice(0, 300));
ok('B8 no navy in the e-mail; no model names', W1.S.sent.every(x => !/#0F1D2F|#140665|navy/i.test(x.html) && !/claude|gpt|opus|sonnet/i.test(x.html)));
ok('B9 every send is tagged \'subdoc\' (a sub\'s papers — the pause rule for denied COIs)', W1.S.sent.length > 0 && W1.S.sent.every(x => x.tag === 'subdoc'), W1.S.sent.map(x => x.tag));
const st1 = W1.S.state;
ok('B10 the log per sub for the CRM line (step, paper, date, how; the address masked) and today\'s mark (only for an e-mail that went)', st1.log && st1.log.S30 && st1.log.S30[0].papers[0].step === 'd30' && st1.log.S30[0].to === 't…@demo.test' && st1.log.S30[0].how === 'portal' && !st1.lastMail.S30 && st1.lastMail.SES === '2026-12-09', st1.log && st1.log.S30);
let W2 = mk({ state: st1 }); await SA.run(W2.deps);
ok('B11 a second run the same day sends nothing', W2.S.sent.length === 0, W2.S.sent.map(x => x.to));
let W3 = mk({ state: st1, t: T0 + 864e5 }); await SA.run(W3.deps);
ok('B12 the next day: each step once — only what is newly due (On Job Framing\'s third expired week e-mailed; Far Out reaching 30 days is portal only)', W3.S.sent.map(x => x.to).sort().join() === 'onjob@demo.test' && W3.S.state.log.S31 && W3.S.state.log.S31[0].how === 'portal', W3.S.sent.map(x => x.to + ' ' + x.subject));
let W4 = mk({ state: st1, t: T0 + 16 * 864e5 }); await SA.run(W4.deps);
ok('B13 16 days later: week 3 for the Spanish sub by e-mail; the 14-day step for Thirty Drywall in the portal only', !W4.S.sent.some(x => x.to === 'thirty@demo.test') && W4.S.sent.some(x => x.to === 'pintores@demo.test') && W4.S.state.log.S30.slice(-1)[0].papers[0].step === 'd14', W4.S.sent.map(x => x.to));
let W5 = mk({ on: false }); const r5 = await SA.run(W5.deps);
ok('B14 ⚡ switch OFF: nothing sent, "held: would have done 6" recorded', W5.S.sent.length === 0 && W5.S.held.length === 1 && W5.S.held[0].k === 'sub_doc_expiry' && W5.S.held[0].n === 6 && r5.held === 6, W5.S.held);
let W6 = mk({ t: Date.parse('2026-12-09T12:30:00Z') }); const r6 = await SA.run(W6.deps);
ok('B15 6:30 AM Central: no e-mail (business hours only) — the staff To-Do still kept up', W6.S.sent.length === 0 && r6.outside === true && W6.S.todos.length === 1);
const w2 = world(T0); w2.vendors.find(v => v.id === 'S30').insExp = day(365);
let W7 = mk({ state: {} }); W7.deps.crm = async () => ({ data: w2, merges: {} }); await SA.run(W7.deps);
ok('B16 a new paper approved (the date moved a year out) → no more e-mails for it', !W7.S.sent.some(x => x.to === 'thirty@demo.test'));

/* ── C. data-entry mode ── */
{
  const PA = require(FN + '/_lib/pause.js'), CQ = require(FN + '/_lib/custquiet.js');
  Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're_test' });
  const OUT = [];
  const raw = async (url, o) => { const u = String(url);
    if (/\/rest\/v1\/gc_kv/.test(u) && /gc_automation_pause/.test(u)) return new Response(JSON.stringify([{ value: { on: true, at: new Date().toISOString() } }]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (/api\.resend\.com/.test(u)) { OUT.push(JSON.parse(o.body)); return new Response(JSON.stringify({ id: 'em_' + OUT.length }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
    return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }); };
  const saved = globalThis.fetch; globalThis.fetch = raw; PA.reset(); PA.install();
  const mail = { from: 'portal@grayco-cs.com', to: ['thirty@demo.test'], subject: 'x', html: 'x' };
  const a = await CQ.run('subdoc', () => globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mail) }));
  const n1 = OUT.length;
  const b = await globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mail) });
  ok('C1 data-entry mode ON: the sub e-mail tagged \'subdoc\' goes (sub papers are not customer sends)', n1 === 1 && a.ok, { n1 });
  ok('C2 …and the same e-mail untagged is skipped (data-entry mode still holds everything else)', OUT.length === 1 && PA.heldAnswer(b));
  globalThis.fetch = saved;
}

/* ── D. the PM / office To-Do ── */
const td = W1.S.todos[0];
const it = td && td.items.find(x => x.id === 'SUBAUTO_COI_SJOB_P1');
ok('D1 an expired COI on an active job → ONE To-Do for the PM and the office ("🛡 COI expired: On Job Framing — on Demo Clinic Reroof"); not for a completed job or a lead',
  td && td.items.length === 1 && it && it.assignees.join() === 'pm1@grayco-cs.com,office@grayco-cs.com' && /COI expired: On Job Framing — on Demo Clinic Reroof/.test(it.label) && it.go.pid === 'P1', td && td.items);
ok('D2 nobody is texted about it — the To-Do is the only staff signal (no staff address in the sends)', !W1.S.sent.some(x => /grayco-cs\.com/.test(x.to)));
{
  /* the real To-Do writer (gc_office_tasks through portal.js _core.kvListUpdate) on an in-memory list */
  const core = require(FN + '/portal.js')._core; let L = [{ id: 'SUBAUTO_COI_SJOB_P9', subId: 'SJOB', done: false, label: 'old' }, { id: 'MINE', label: 'a person\'s own', done: false }];
  const was = core.kvListUpdate; core.kvListUpdate = async (k, fn) => { const r = fn(JSON.parse(JSON.stringify(L))); if (r) L = r.list; return { ok: true }; };
  const dd = mk(); delete dd.deps.todos; await SA.run(dd.deps);
  const a1 = L.find(x => x.id === 'SUBAUTO_COI_SJOB_P1');
  ok('D3 the To-Do is written once; an old one for a job the sub left is ticked off by itself; a person\'s own To-Do is untouched',
    a1 && !a1.done && L.find(x => x.id === 'SUBAUTO_COI_SJOB_P9').done === true && L.find(x => x.id === 'MINE').done === false, L);
  const w3 = world(T0); w3.vendors.find(v => v.id === 'SJOB').insExp = day(300);
  const d2 = mk(); delete d2.deps.todos; d2.deps.crm = async () => ({ data: w3, merges: {} }); await SA.run(d2.deps); await SA.run(d2.deps);
  ok('D4 a current COI on file → the To-Do ticks itself off (and is not added again)', L.filter(x => x.id === 'SUBAUTO_COI_SJOB_P1').length === 1 && L.find(x => x.id === 'SUBAUTO_COI_SJOB_P1').done === true);
  core.kvListUpdate = was;
}

/* ── E. the bid site: action 'doc-expiry' ── */
{
  delete process.env.RESEND_API_KEY;
  const Wd = await import('./qaa_world.mjs');
  Wd.install();
  const F = Wd.fns(BUILD);
  const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); Wd.TOK[t] = e; return t; };
  let ipN = 0;
  const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://bids.test', 'x-nf-client-connection-ip': '10.9.' + (++ipN % 200) + '.' + (ipN % 250) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, j }; };
  Wd.H.resetCloud(); ['schedule', 'subs', 'leads', 'projects'].forEach(k => Wd.H.cset(k, []));
  Wd.H.cset('users', USERS);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }), dd = n => new Date(Date.parse(today + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  Wd.H.cset('vendors', [{ id: 'SBID', isSub: true, company: 'Demo Bid Drywall LLC', email: 'biddry@demo.test', insExp: dd(12), wcExp: dd(-3), licenseExp: dd(90) }]);
  Wd.putRow('users', 'ub1', { id: 'ub1', role: 'sub', approved: true, email: 'biddry@demo.test', name: 'Dee Demo', company: 'Demo Bid Drywall LLC', crmSubId: 'SBID', description: 'We hang drywall.', serviceArea: 'Shelby county', emailVerifiedAt: new Date(Date.now() - 9e8).toISOString() }, { user_id: 'ub1', email: 'biddry@demo.test' });
  Wd.putRow('users', 'ub2', { id: 'ub2', role: 'supplier', approved: true, email: 'bidsup@demo.test', name: 'Sam Supply', company: 'Demo Supply Two', description: 'Materials.', serviceArea: 'Shelby county', emailVerifiedAt: new Date(Date.now() - 9e8).toISOString() }, { user_id: 'ub2', email: 'bidsup@demo.test' });
  Wd.putRow('subdocs', 'ub2', { items: [{ id: 'd1', type: 'license', expirationDate: dd(2), fileName: 'license.pdf' }] }, { user_id: 'ub2' });
  Wd.DB.gc_staff.push({ email: 'office@grayco-cs.com', name: 'Ola Office', role: 'office', active: true });
  const r = await call(tokOf('biddry@demo.test'), { action: 'doc-expiry' });
  ok('E1 a linked sub: COI expiring in 12 days, WC expired 3 days ago (from the CRM record); the license 90 days out is not shown',
    r.code === 200 && r.j.items.map(x => x.paper + ':' + x.state + ':' + x.days).join() === 'coi:expiring:12,wc:expired:-3', r);
  const r2 = await call(tokOf('bidsup@demo.test'), { action: 'doc-expiry' });
  ok('E2 a bid-site supplier: its own license in 2 days', r2.code === 200 && r2.j.items.length === 1 && r2.j.items[0].paper === 'license' && r2.j.items[0].days === 2, r2);
  Wd.putRow('subdocs', 'ub1', { items: [{ id: 'd2', type: 'insurance_general', expirationDate: dd(375), fileName: 'coi.pdf', uploadedAt: new Date().toISOString() }] }, { user_id: 'ub1' });
  const r3 = await call(tokOf('biddry@demo.test'), { action: 'doc-expiry' });
  ok('E3 a new COI uploaded → "pending" (GrayCo is checking it) until the CRM record is approved', r3.j.items.find(x => x.paper === 'coi').state === 'pending', r3.j);
  const r4 = await call(tokOf('office@grayco-cs.com'), { action: 'doc-expiry' });
  ok('E4 staff get no banner items', r4.code === 200 && r4.j.items.length === 0, r4);
}

/* ── F. ⚡ Automations, index.html, the patch ── */
const AU = require(FN + '/_lib/automations.js'), row = AU.BY.sub_doc_expiry;
ok('F1 ⚡ Automations: sub_doc_expiry — group sub, effect A, ON by default, server', row && row.group === 'sub' && row.effect === 'A' && row.defaultOn && row.where === 'server' && !row.critical, row);
const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
const line = fs.readFileSync(FN + '/_lib/automations.js', 'utf8').split('\n').find(l => l.startsWith("  ['sub_doc_expiry'"));
ok('F2 the same row word for word in index.html (the page\'s copy of automations.js)', html.includes(line) && html.includes(fs.readFileSync(FN + '/_lib/automations.js', 'utf8')));
ok('F3 index.html: the marker, the Subs list host, the sub record line host, the bid-post office rule',
  html.includes('__GC_PATCH_SUBAUTO__') && html.includes('"data-subauto-host":"list"') && html.includes('"data-subauto-host":"line"') && html.includes("if (/office/i.test(role())) return true;   /* patch SUBAUTO") && html.includes("waits: 'an Owner, the office or the bid’s estimator'"));
{
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'subauto-')), 'index.html'); fs.copyFileSync(path.join(BUILD, 'index.html'), tmp);
  const out = execFileSync('python3', [path.join(BUILD, 'tools/patch_SUBAUTO.py'), tmp]).toString();
  ok('F4 patch_SUBAUTO.py again → "already patched", the file unchanged', /already patched/.test(out) && fs.readFileSync(tmp, 'utf8') === html, out);
  fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
}
{
  /* the page's _gcSubAuto (the block from index.html) on fake records */
  const m = /<script id="gc-patch-subauto">([\s\S]*?)<\/script>/.exec(html);
  const win = { document: { querySelectorAll: () => [] }, _crm: {}, fetch: null, console: { log(){} } };
  new Function('window', 'localStorage', m[1])(win, { getItem: () => '' });
  const GA = win._gcSubAuto, t = new Date().toISOString().slice(0, 10), dd = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const subs = [{ id: 'A', isSub: true, company: 'Late Drywall', insExp: dd(-5) }, { id: 'B', isSub: true, company: 'Fine Paint', insExp: dd(200) }, { id: 'C', cat: 'Supplier', company: 'Late Supply', licenseExp: dd(-1) }, { id: 'D', cat: 'Customer', company: 'Cust', insExp: dd(-9) }];
  GA._set({ log: { A: [{ at: dd(-1) + 'T15:00:00Z', papers: [{ paper: 'coi', exp: dd(-5), step: 'd0' }] }] } });
  const lh = GA.listHtml(subs);
  ok('F5 Subs → "⚠ Expired papers — 2 subs": the expired sub and supplier (not the current one, not a customer), with the last reminder',
    /Expired papers — 2 subs/.test(lh) && /Late Drywall/.test(lh) && /Late Supply/.test(lh) && !/Fine Paint|Cust\b/.test(lh) && /last reminder/.test(lh), lh.slice(0, 400));
  const ln = GA.line(subs[0]);
  ok('F6 the sub record: "Expiry reminders sent: <date> (insurance (COI), on the day)"', /Expiry reminders sent:/.test(ln) && /insurance \(COI\), on the day/.test(ln), ln);
  ok('F7 a sub with nothing due and no reminders: no line', GA.line(subs[1]) === '');
}

/* ── G. bid pipeline: who may post ── */
const PPR = require(FN + '/_lib/ppready.js');
const draft = { id: 'd1', state: 'open', estimatorEmail: 'est1@grayco-cs.com', held: false };
const R_ = { owner: { owner: true, email: 'o@grayco-cs.com' }, office: { office: true, email: 'office@grayco-cs.com' }, bidEst: { estimator: true, email: 'est1@grayco-cs.com' },
  bidEstPm: { email: 'est1@grayco-cs.com' }, otherEst: { estimator: true, email: 'est2@grayco-cs.com' }, pm: { pm: true, email: 'pm1@grayco-cs.com' } };
ok('G1 ready draft: Owners, the office and the bid\'s estimator (whatever their role) see and post it', ['owner', 'office', 'bidEst', 'bidEstPm'].every(k => PPR.canSee(draft, R_[k]) && PPR.canPost(draft, R_[k])));
ok('G2 …another estimator and a PM do not', !PPR.canPost(draft, R_.otherEst) && !PPR.canPost(draft, R_.pm) && !PPR.canSee(draft, R_.otherEst) && !PPR.canSee(draft, R_.pm));
{
  let posted = null;
  const ctx = { get: async () => ({ drafts: { d1: Object.assign({ mode: 'post', body: { title: 'Demo Job' }, files: [] }, draft) } }), cas: async () => {}, now: () => Date.now(), postjob: async (who, b) => { posted = who; return { jobId: 'j1', created: true }; } };
  const r = await PPR.post('d1', R_.office, ctx);
  ok('G3 the office posts a ready draft (1 tap) — bid-hub gets an office poster', r.ok && posted && posted.office === true, r);
  posted = null; await PPR.post('d1', R_.bidEstPm, ctx);
  ok('G4 the bid\'s estimator (role says PM) posts as its estimator', posted && posted.estimator === true);
}
const BH = require(FN + '/bid-hub.js')._test;
ok('G5 bid-hub: the office may put a job on the bid portal / edit it (posterRole office); Owners and estimators as before',
  (await BH.posterRole({ office: true, email: 'office@grayco-cs.com' }, {}, null)) === 'office' && (await BH.posterRole({ admin: true, email: 'o@grayco-cs.com' }, {}, null)) === 'admin' && (await BH.posterRole({ estimator: true, email: 'e@grayco-cs.com' }, {}, null)) === 'estimator');
const src = fs.readFileSync(FN + '/bid-hub.js', 'utf8');
ok('G6 bid-hub: the bid\'s estimator by e-mail on the lead counts', src.includes('low(l.estimatorEmail) === who.email)) return \'pm\''));

const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
