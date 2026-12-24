// test_PORTALDEF_fn.mjs <build-dir> — patch PORTALDEF (owner 12/9: "show me the default for what customers, GCs, anyone in portal sees,
// I want to edit the default"), the SERVER side. Node only, the offline custportal world (in-memory Supabase; nothing leaves the
// machine; made-up data).
//   1. the table (/portaldef-core.js): the starting default = how the portal worked (all Sees, daily logs Hidden), 🔒 Never rows
//   2. nothing changes until an Owner edits: the customer's view is the same as without the table
//   3. portal-cfg pd-get / pd-set: the office / a PM can look, only an Owner changes, 🔒 Never refused, every change logged in ONE gc_kv row
//   4. the server takes out what a person may not see (photos, invoices, messages, PM contact …) — never sent; a job's own cells win
//   5. who is looking: the job's adjuster → 🛡, a portal sign-up that is not the customer → 🔑, a GC job → 🏗 (sessions)
//   6. daily logs (Sees): date / work / weather only — no $ amount, no sub name; 🔒 costs never in any view
//   7. add-on: the job's 📄 Paperwork "In portal" switches — a paper switched off is never sent (view, portal-sign), one switched on shows
import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const W = await import(path.join(build, 'tools/tests/custportal_world.mjs'));
const FN = path.join(build, 'netlify/functions');
const PD = require(path.join(build, 'portaldef-core.js'));
const PDL = require(FN + '/_lib/portaldef.js');
const S = W.S;
const TOK = { 'x-portal-token': S.link }, ADM = { Authorization: 'Bearer good-admin' }, PMH = { Authorization: 'Bearer good-pm' };
function reset(){ W.resetCaches(); PDL._reset(); }
function seed(){ W.setDay(); W.seedSample({ photos: 4, crmDocs: false }); reset(); }
function job(){ return W.get('projects').find(x => x.id === S.pid); }
function editJob(o){ const l = W.get('projects'); Object.assign(l.find(x => x.id === S.pid), o); W.put('projects', l); reset(); }
const view = async (hd) => (await W.handlerCall('portal', { action: 'view' }, hd || TOK)).data;

console.log('1. the table');
{
  const g = PD.grid(null);
  ok(PD.KINDS.map(k => k.k).join() === 'home,gc,pm,ins,guest,team', 'six kinds: homeowner, GC, property manager, adjuster, invited, team');
  ok(PD.KIND_KEYS.every(k => PD.EDIT.every(i => g[k][i] === (i === 'logs' ? 'hide' : 'see'))), 'the starting default: everyone Sees everything the portal had; daily logs Hidden (never on the portal before)');
  ok(PD.KIND_KEYS.every(k => g[k].costs === 'never' && g[k].bidforms === 'never'), '🔒 Never: costs / margins / sub prices and staff-only bid forms, every kind');
  let threw = null; try { PD.setCell(null, 'home', 'costs', 'see', 'x', 'now'); } catch (e) { threw = e; }
  ok(threw && threw.locked, 'a 🔒 Never cell cannot be turned on (core)');
  const o = PD.setCell(null, 'ins', 'money', 'hide', 'Owner', '2026-12-09T10:00:00Z');
  ok(o.changed && o.table.cells.ins.money === 'hide' && o.table.log.length === 1 && o.table.log[0].from === 'see', 'one change → one cell + one log line');
  const back = PD.setCell(o.table, 'ins', 'money', 'see', 'Owner', '2026-12-09T10:01:00Z');
  ok(!back.table.cells.ins && back.table.log.length === 2, 'back to the start = no stored cell (the log keeps both)');
  const p = { portalDefaults: { cells: { ins: { money: 'see' } } } };
  ok(PD.allows(o.table, p, 'ins').money === true && PD.jobStatus(o.table, p).custom && PD.jobStatus(o.table, {}).label === 'Using defaults', 'a job\'s own cell wins; "Custom for this job" / "Using defaults"');
  ok(PD.docItem({ section: 'closeout', title: 'Lien waiver — final' }) === 'doc_lien' && PD.docItem({ section: 'closeout', title: 'Warranty' }) === 'doc_warranty' && PD.docItem({ kind: 'company', title: 'GrayCo — COI' }) === 'doc_insurance' && PD.docItem({ kind: 'proposal' }) === 'doc_estimate', 'documents → rows (lien, warranty, COI, proposal)');
  const sc = PD.scrubNever({ a: { margin: 31, subPrice: 5, profit: 2, keep: 1, list: [{ markup: 3, jobCost: 4, cost: 9 }] } });
  ok(JSON.stringify(sc) === '{"a":{"keep":1,"list":[{"cost":9}]}}', '🔒 Never scrub: margin / sub price / profit / markup / job cost taken out (a permit\'s "cost" stays)', sc);
}

console.log('2. nothing changes until an Owner edits');
seed();
const v0 = await view();
{
  ok(v0.ok && v0.viewer === 'home' && v0.show.msgs === true && v0.show.photos === true && v0.show.pay === true, 'the customer (a link): 🏠 homeowner, every tab as before', { viewer: v0.viewer, show: v0.show });
  ok(v0.money.invoices.length === 2 && v0.estimates.length >= 1 && v0.docs.length >= 5 && v0.pm.phone === S.pm.phone && !v0.dailyLogs, 'invoices, estimates, documents, the PM\'s phone — all there; no daily logs');
  const raw = JSON.stringify(v0);
  ok(!/"margin"|"subPrice"|"profit"|"markup"/.test(raw) && !raw.includes(String(S.subPrice)) && !raw.includes(S.sub), 'no cost / margin / sub price / sub name in the view');
  const m = (await W.handlerCall('portal-access', { action: 'c-msgs' }, TOK)).data;
  ok(m.ok && m.messages.length === 3 && m.pm, 'messages as before');
}

console.log('3. portal-cfg pd-get / pd-set');
{
  let r = await W.handlerCall('portal-cfg', { action: 'pd-get' }, PMH);
  ok(r.status === 200 && r.data.canEdit === false && r.data.grid.home.photos === 'see' && r.data.items.length === PD.ITEMS.length, 'a PM / the office can look (View only)', r.data.canEdit);
  r = await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'home', item: 'photos', value: 'hide' }, PMH);
  ok(r.status === 403 && /Owner/.test(r.data.error), 'a PM cannot change it', r.data);
  r = await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'home', item: 'costs', value: 'see' }, ADM);
  ok(r.status === 403 && r.data.locked, 'nobody turns on 🔒 Never (the Owner neither)', r.data);
  r = await W.handlerCall('portal-cfg', { action: 'pd-get' }, ADM);
  ok(r.data.canEdit === true, 'the Owner can edit');
  for (const [k, i] of [['home', 'photos'], ['home', 'doc_invoice'], ['home', 'messages'], ['home', 'pmContact'], ['home', 'subNames']]) {
    r = await W.handlerCall('portal-cfg', { action: 'pd-set', kind: k, item: i, value: 'hide' }, ADM);
  }
  const row = W.get(PD.KV_KEY);
  ok(r.status === 200 && row && row.cells.home.photos === 'hide' && row.log.length === 5 && row.log.every(x => x.by && x.at && x.to === 'hide'), 'saved in ONE gc_kv row (gc_portal_defaults), every change logged with who / when', row && row.log);
  r = await W.handlerCall('portal-cfg', { action: 'pd-get', projectId: S.pid }, PMH);
  ok(r.data.job && r.data.job.status.label === 'Using defaults' && r.data.job.base === 'home', 'the job: "Using defaults"', r.data.job);
}

console.log('4. the server takes it out');
{
  reset();
  const v = await view();
  ok(v.show.photos === false && v.posts.every(p => !p.photos.length), 'photos Hidden → no Photos tab, no photos on posts');
  ok(v.money.invoices.length === 0 && !v.docs.some(d => d.section === 'invoice') && v.money.paid > 0, 'invoices Hidden → no invoices sent; payments & balance still there');
  ok(v.show.msgs === false && v.pm.phone === '' && v.pm.email === '' && Array.isArray(v.crew) && v.crew.length === 0, 'messages, PM contact, crew names Hidden');
  const ph = (await W.handlerCall('portal', { action: 'photos' }, TOK)).data;
  ok(ph.ok && ph.photos.length === 0, 'the photos action sends none');
  const inv = await W.handlerCall('portal', { action: 'invoice', id: 'INVS2' }, TOK);
  ok(inv.status === 404, 'an invoice cannot be fetched by id');
  const m = (await W.handlerCall('portal-access', { action: 'c-msgs' }, TOK)).data;
  ok(m.ok && m.off && m.messages.length === 0, 'c-msgs: no messages');
  const snd = await W.handlerCall('portal-access', { action: 'c-send', text: 'hello' }, TOK);
  ok(snd.status === 403, 'c-send refused');
  editJob({ portalDefaults: { cells: { home: { photos: 'see', messages: 'see' } }, by: 'Dana Rivers', at: '2026-12-09T11:00:00Z' } });
  const v2 = await view();
  ok(v2.show.photos === true && v2.show.msgs === true && v2.money.invoices.length === 0, 'a job\'s own cells win over the default (photos, messages back; invoices still hidden)');
  const r = await W.handlerCall('portal-cfg', { action: 'pd-get', projectId: S.pid }, PMH);
  ok(r.data.job.status.custom && r.data.job.status.label === 'Custom for this job' && r.data.job.status.n === 2, 'the job: "Custom for this job" (2)', r.data.job.status);
  editJob({ portalShow: { photos: 'off' } });
  ok((await view()).show.photos === false, 'the job\'s older "👤 What the customer sees" Hide still hides (works on top)');
  editJob({ portalShow: {}, portalDefaults: null });
}

console.log('5. who is looking');
{
  seed();
  const H = require(FN + '/_lib/greetname.js').hmac, C = require(FN + '/portal.js')._core;
  editJob({ adjusterEmail: 'pat.adjuster@example.com' });
  const data = await C.crmData(true), p = C.findProject(data, S.pid);
  let k = await PDL.kindFor(C, data, p, H('e:pat.adjuster@example.com'));
  ok(k.kind === 'ins', 'the job\'s adjuster signed in → 🛡 adjuster', k);
  k = await PDL.kindFor(C, data, p, H('e:' + S.customer.email));
  ok(k.kind === 'home', 'the customer signed in → 🏠', k);
  W.put('gc_portal_signups', [{ id: 'su1', kind: 'other', email: 'rita.realtor@example.com', status: 'granted', grant: { pid: S.pid, pids: [S.pid], keys: ['e:rita.realtor@example.com'] } }]); reset();
  k = await PDL.kindFor(C, await C.crmData(true), p, H('e:rita.realtor@example.com'));
  ok(k.kind === 'guest', 'a portal sign-up the office let in (not the customer) → 🔑 invited', k);
  /* a real session: the adjuster sees what the 🛡 column says (money Hidden), the customer still sees it */
  await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'ins', item: 'money', value: 'hide' }, ADM);
  await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'ins', item: 'doc_invoice', value: 'hide' }, ADM);
  const sess = W.tok();
  W.TABLES.gc_portal_session = (W.TABLES.gc_portal_session || []).concat([{ id: crypto.createHash('sha256').update(sess).digest('hex'), kind: 'customer', links: [S.link], expires_at: new Date(Date.now() + 864e5).toISOString(), revoked: false, ident: H('e:pat.adjuster@example.com') }]);
  reset();
  const va = await view({ 'x-portal-session': sess });
  ok(va.viewer === 'ins' && va.money.paid === 0 && va.money.invoices.length === 0, 'the adjuster\'s session: 🛡 — no payments, no invoices', { viewer: va.viewer, money: va.money, show: va.show });
  (W.TABLES.gc_portal || []).forEach(r => { delete r.ident; });   /* the in-memory Supabase hands back its own rows (sessionRow tags the hit with ident) */
  const vc = await view();
  ok(vc.viewer === 'home' && vc.money.invoices.length === 2, '…the customer\'s link on the same job still sees them');
  const pay = await W.handlerCall('portal-pay', { action: 'checkout', invoiceId: 'INVS2', method: 'card' }, { 'x-portal-session': sess, });
  ok(pay.status === 403, 'portal-pay: the adjuster cannot pay', pay.data);
  (W.TABLES.gc_portal || []).forEach(r => { delete r.ident; });
  editJob({ portalStyle: 'gc' });
  await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'gc', item: 'pmContact', value: 'hide' }, ADM);
  const vg = await view();
  ok(vg.viewer === 'gc' && vg.variant === 'gc' && vg.pm.phone === '', 'a GC job → 🏗 GC column (PM contact Hidden)', { viewer: vg.viewer, pm: vg.pm });
  const gv = PD.applyGcView({ job: { stage: 2, steps: [1] }, pm: { name: 'x', phone: '1' }, updates: [{ text: 'a', photos: ['u'], weekly: true }, { text: 'b', photos: [] }], payapps: [1], cos: [1], docs: [1], schedule: [1], rfis: [{ id: 1 }] },
    PD.allows({ cells: { gc: { weekly: 'hide', doc_invoice: 'hide', schedule: 'hide' } } }, {}, 'gc'));
  ok(gv.updates.length === 1 && gv.payapps.length === 0 && gv.schedule.length === 0 && gv.cos.length === 1, 'the GC portal page (#g=): the same table (weekly, pay apps, schedule)', gv);
}

console.log('6. daily logs and 🔒 Never');
{
  seed();
  await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'home', item: 'logs', value: 'see' }, ADM);
  W.put('logs', [{ id: 'lg1', pid: S.pid, date: '2026-10-29', work: 'Tear-off done by ' + S.sub + '; extra decking $1,250 approved', weather: 'Sunny' }, { id: 'lg2', pid: S.other, date: '2026-10-29', work: 'other job' }]); reset();
  const v = await view();
  ok(Array.isArray(v.dailyLogs) && v.dailyLogs.length === 1 && v.dailyLogs[0].date === '2026-10-29' && v.dailyLogs[0].weather === 'Sunny', 'daily logs (Sees): this job\'s only, date / weather', v.dailyLogs);
  ok(!/\$|1,250/.test(v.dailyLogs[0].work) && !v.dailyLogs[0].work.includes(S.sub) && /the crew/.test(v.dailyLogs[0].work), '…no $ amount, no sub name', v.dailyLogs[0]);
  const raw = JSON.stringify(v);
  ok(!/"margin"|"subPrice"|"markup"|"jobCost"/.test(raw) && !raw.includes(String(S.subPrice)), '🔒 Never: no cost / margin / sub price anywhere');
}

console.log('7. add-on: the job\'s 📄 Paperwork "In portal" switches');
{
  seed();
  const docs = W.get('projectDocs');
  const ref = W.storeFile(W.pdfOf('Warranty Certificate', ['x']), 'pdf', 'application/pdf');
  docs.push({ id: 'pdoc_pw_warranty_1', pid: S.pid, name: 'Warranty Certificate.pdf', cat: 'Customer portal', ref, type: 'application/pdf', portalShare: true, portalLive: true, portalLiveAt: '2026-11-01T15:00:00.000Z', source: 'portal-card', paperId: 'warranty', paperEst: 'ESAMPLE1', uploadedAt: '2026-11-01T15:00:00.000Z' });
  W.put('projectDocs', docs); reset();
  let v = await view();
  ok(v.docs.some(d => d.paper === 'warranty') && v.estimates.some(e => e.id === 'ESAMPLE1'), 'no choice → the paper and the proposal are in the portal (the grid says Sees)');
  editJob({ paperPortal: { sel: { proposal: false, warranty: false }, estId: 'ESAMPLE1', by: 'Dana Rivers', at: '2026-12-09T12:00:00Z' } });
  v = await view();
  ok(!v.docs.some(d => d.paper === 'warranty') && !v.estimates.some(e => e.id === 'ESAMPLE1') && !v.docs.some(d => d.estId === 'ESAMPLE1'), 'switched off → the paper and the proposal are not sent (no link made)', v.docs.map(d => d.title));
  ok(!JSON.stringify(v).includes(ref.slice(15, 40)), '…the file\'s address is nowhere in the view (cannot be fetched)');
  const sv = (await W.handlerCall('portal-sign', { action: 'view' }, TOK)).data;
  ok(sv.ok && !sv.items.some(x => x.kind === 'estimate' && x.refId === 'ESAMPLE1') && sv.items.length >= 1, 'portal-sign: the proposal is not offered to sign', sv.items && sv.items.map(x => x.kind + ':' + x.refId));
  const sg = await W.handlerCall('portal-sign', { action: 'sign', id: 'sr_' + S.pid + '_estimate_ESAMPLE1', name: 'Sample Customer', agree: true }, TOK);
  ok(sg.status === 404, '…and cannot be signed', sg.data);
  await W.handlerCall('portal-cfg', { action: 'pd-set', kind: 'home', item: 'doc_warranty', value: 'hide' }, ADM);
  editJob({ paperPortal: { sel: { proposal: true, warranty: true }, estId: 'ESAMPLE1' } });
  v = await view();
  ok(v.docs.some(d => d.paper === 'warranty') && !v.docs.some(d => d.title && /Warranty certificate — Roof/.test(d.title)), 'switched ON on the job → that paper shows although the default hides warranties (other warranty papers stay hidden)', v.docs.map(d => d.title));
  const p = W.get('projects').find(x => x.id === S.pid), t = W.get(PD.KV_KEY);
  ok(PD.paperIn(t, p, 'home', 'warranty') === true && PD.paperIn(t, {}, 'home', 'warranty') === false && PD.paperIn(t, {}, 'home', 'co') === true, 'the switch: the job\'s choice, else the grid (warranty Hidden → off, change order → on)');
  const ps = PD.paperSet({}, 'co', false, 'Dana', '2026-12-09T12:00:00Z', 'ESAMPLE1');
  ok(ps.paperPortal.sel.co === false && ps.paperPortalLog[0].to === 'out' && ps.paperPortal.estId === 'ESAMPLE1', 'paperSet: the choice + its history');
}
console.log('8. add-on: portal accounts — starter password = the first word of the company name (new), nobody reset');
{
  /* made-up names and words only; a password is never printed (ok() prints details only on a failure, and never the words) */
  const G = require(path.join(build, 'greetname.js'));
  const st = (client, cust) => G.starter({ client }, cust ? [Object.assign({ name: client }, cust)] : []);
  ok(st('Moser Construction, LLC').word === 'Moser' && st('Moser Construction, LLC').co === true, 'a company: "Moser Construction, LLC" → its first word, punctuation dropped');
  ok(st('The Hale Group Inc').word === 'Hale' && st('Maria Lopez').word === 'Maria' && st('Maria Lopez').co === false, 'a leading "The" is skipped; a person → the first name (as before)');
  ok(st('Jim Hale', { company: 'Ridge Partners LLC', firstName: 'Jim' }).word === 'Ridge' && st('Jim Hale', { company: 'Ridge Partners LLC', firstName: 'Jim' }).legacy === 'Jim', 'a person at a company → the company word; the first name kept as the old starter');
  seed();
  const NEWCO = 'Moser Construction, LLC';
  const cs = W.get('customers'); Object.assign(cs.find(x => x.id === 'CUSAMPLE'), { name: NEWCO, company: NEWCO }); W.put('customers', cs);
  editJob({ client: NEWCO });
  const PW = (password, who) => W.handlerCall('portal-access', { action: 'signin-password', email: who || S.customer.email, password });
  /* patch FIRSTCODE: a starting password signs nobody in — it sends the 6-digit code (once an hour ≤ 5: the counters are cleared between checks) */
  const FC = async (w, who) => { W.TABLES.gc_portal_lock = []; W.TABLES.gc_portal_code = []; const n = W.RESEND.length, a = await W.firstSignin(who || S.customer.email, w); return Object.assign(a, { mailed: W.RESEND.length - n }); };
  let r = await FC('moser'); ok(r.data.ok && r.data.kind === 'customer' && r.data.starter === true && r.mailed === 1, 'user name = their e-mail, starter = the company\'s first word', r.status);
  r = await FC('MoSeR'); ok(r.data.session && r.mailed === 1, 'case does not matter', r.status);
  r = await PW(S.customer.phone); ok(!r.data.ok && r.status === 401, 'a wrong word is refused', r.status);
  r = await FC('Moser', S.customer.phone); ok(r.data.session && r.data.kind === 'customer', 'the mobile number still works as the user name', r.status);
  r = await FC('Sample'); ok(r.data.session, 'not reset: the first name (what they were told before) still opens an account that never chose a password', r.status);
  const login = await W.handlerCall('portal-access', { action: 's-login', projectId: S.pid }, PMH);
  ok(login.data.ok && login.data.starterCo === true && login.data.starterSays === 'first word of company name' && login.data.loginWorks, 'the staff strip: "starter password = first word of company name"', { co: login.data.starterCo, says: login.data.starterSays });
  const wel = await W.handlerCall('portal-access', { action: 's-login', op: 'welcome', projectId: S.pid, via: 'pm-phone' }, PMH);
  ok(/Your password is the first word of your company name: Moser \(the first time, we send you a 6-digit code and you pick your own password\)/.test(wel.data.message || ''), 'the Welcome note says so');   /* wording now: they pick their own password at the first sign-in (portal.js pwSentence) */
  const C = require(FN + '/portal.js')._core, d = await C.crmData(true), pj = C.findProject(d, S.pid);
  const sentence = C.pwSentence(C.starterFirst(d, pj));
  ok(/^Your password is the first word of your company name: Moser /.test(sentence) && C.withPwLine('<p>{{PORTAL_LINK}}</p>', C.starterFirst(d, pj)).includes('first word of your company name'), 'the portal e-mails / texts say the same');
  /* an account with its own password keeps it — the starter words do not open it */
  const own = 'Own-Words-' + Math.random().toString(36).slice(2, 8);
  const PA = require(FN + '/portal-access.js');
  const hashOf = PA._core.pwHash;
  W.TABLES.gc_portal_login = [{ login: 'e:' + S.customer.email, pw_hash: hashOf(own), changed: true }];
  r = await FC('moser'); ok(!r.data.session && r.mailed === 0, 'an account that chose its own password: the company word does not open it', r.status);
  r = await PW(own); ok(r.data.ok && r.data.starter === false, '…its own password still does (nobody reset)', r.status);
  W.TABLES.gc_portal_login = [];
  /* a person (not a company): unchanged */
  seed();
  r = await FC('Sample'); ok(r.data.session, 'a person: the first name, as before', r.status);
  const l2 = await W.handlerCall('portal-access', { action: 's-login', projectId: S.pid }, PMH);
  ok(l2.data.starterCo === false && l2.data.starterSays === 'first name', 'the strip: "starter password = first name"', l2.data.starterSays);
}
console.log((fail ? 'FAILED ' : 'OK ') + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
