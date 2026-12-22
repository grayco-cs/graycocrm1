// patch OWNERANS — the owner's answers (12/15), server / rule side. Pure node, no network, no live data.
//   1 Septic is its own trade · 2 national supply houses are suppliers · 3 pre-bid alerts for Priority 10 (setting) · 4 a hand-typed text
//   is not held by quiet hours · 5 crm@: the forwarder is not pinged · 7 (browser part in test_OWNERANS_mail.mjs) · 8 no 🐞 button
//   9 retainage per job, blank = 0 · 10 General conditions fill-in · + tools/patch_OWNERANS.py is idempotent
// Run: node tools/tests/test_OWNERANS_fn.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import os from 'os'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TWILIO_ACCOUNT_SID', 'RESEND_API_KEY']) delete process.env[k];
globalThis.fetch = async () => { throw new Error('no network in this test'); };
const R = []; const ok = (c, m, x) => { R.push(!!c); console.log((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
const IDX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

console.log('1. Septic is its own trade');
{
  const T = require(path.join(ROOT, 'trades-core.js')), TG = require(path.join(FN, '_lib/tradeguess.js')), T2 = require(path.join(FN, '_lib/trades.js'));
  const site = T.groups(null, 'sub').find(g => g.id === 'site');
  ok(site && site.trades.some(t => t.id === 'septic' && t.en === 'Septic') && T2.label('septic') === 'Septic', '1a the master list has "Septic" (Site & civil group, sign-up / My Profile chips; the server reads the same file)', site && site.trades.map(t => t.en));
  ok(['Septic', 'septic tank', 'Septic systems', 'drain field', 'Onsite wastewater', 'field lines', 'perc test'].every(v => T.canonOne(v).ids.join() === 'septic'), '1b typed septic words → Septic (only)', ['septic tank', 'drain field'].map(v => T.canonOne(v).ids));
  ok(T.canonOne('Civil & underground utilities').ids.join() === 'civil' && T.canonOne('sewer').ids.join() === 'civil' && !T.same('Septic', 'Civil & underground utilities'), '1c Civil & underground utilities is unchanged (a sub / job tagged Civil keeps that tag; Septic is not Civil)');
  ok(T.label('septic', 'es') === 'Sistemas sépticos' && T.chips(null, 'sub').includes('Septic'), '1d Spanish name; on the sub chip list');
  ok(TG.guess('Septic Plan.pdf', '').trades[0] === 'Septic' && TG.tradesIn('Section 33 36 00 Utility Septic Tanks')[0] === 'Septic' && TG.tradesIn('Section 333600').includes('Septic') && TG.tradesIn('Div 31 earthwork').join() === 'Sitework', '1e plan / spec files: septic words and CSI 33 36 xx → Septic (Div 31 still Sitework)', TG.tradesIn('Section 33 36 00'));
  ok(/\['septic\|on-\?site/.test(IDX) && IDX.indexOf("'Septic'],   /* patch OWNERANS") > 0, '1f the CRM\'s "What is this document?" guess knows Septic');
}

console.log('2. national supply houses are suppliers');
{
  const SI = require(path.join(FN, '_lib/subinv.js')), FA = require(path.join(FN, '_lib/fa-core.js'));
  const nat = ['Ferguson Enterprises', 'ABC Supply Co', 'Beacon Roofing Supply', 'SRS Distribution', '84 Lumber', 'Builders FirstSource', 'Hajoca Corporation', 'Winsupply of Memphis', 'Johnstone Supply', 'Graybar Electric', 'Consolidated Electrical Distributors', 'Grainger', 'Fastenal', 'Home Depot Pro', "Lowe's Pro", 'Sherwin-Williams'];
  const bad = nat.filter(n => SI.payeeKind({ isSub: true, name: n }, n) !== 'supplier');
  ok(!bad.length, '2a every national supply house is a supplier — even when it was put on the sub list (isSub true)', bad);
  ok(SI.payeeKind({ isSub: true }, 'Beacon Electric LLC') === 'sub' && SI.payeeKind({ isSub: true }, 'Ferguson Rd Painting') === 'sub' && SI.payeeKind({ isSub: true }, 'Smith Drywall') === 'sub', '2b real subs stay subs (Beacon Electric, a painter on Ferguson Rd, Smith Drywall)');
  const who = e => (FA.SUPPLIERS.find(x => x[0].test(e)) || [])[1];
  ok(who('orders@hajoca.com') === 'Hajoca' && who('ar@graybar.com') === 'Graybar' && who('x@cedmemphis.com') === 'CED' && who('b@bldr.com') === 'Builders FirstSource' && who('c@winsupplyinc.com') === 'Winsupply' && who('d@johnstonesupply.com') === 'Johnstone Supply', '2c supplier mail / order detection knows them by sender');
  ok(!who('jane@example.com') && !who('office@grayco-cs.com'), '2d an ordinary sender is not a supplier');
}

console.log('3. pre-bid alerts for Priority 10 (setting, default 10)');
{
  const RT = require(path.join(FN, '_lib/route.js'));
  ok(RT.clean({}).prebidMin === 10 && RT.PREBID_MIN_DEFAULT === 10, '3a default floor = 10 (the top priority)');
  ok(RT.clean({ prebidMin: 7 }).prebidMin === 7 && RT.clean({ prebidMin: 0 }).prebidMin === 10 && RT.clean({ prebidMin: 11 }).prebidMin === 10 && RT.clean({ prebidMin: 'x' }).prebidMin === 10, '3b saved 1–10 kept; anything else → 10');
  const v = RT.view({ prebidMin: 9 }, []); ok(v.prebidMin === 9 && v.prebidMinDefault === 10, '3c ⚙ 🔔 Who gets alerts serves it (and its default)');
  ok(/data-nr-pbmin/.test(IDX) && /prebidMin: pb \? pb\.value/.test(IDX) && /prebidMin: d0\.prebidMinDefault \|\| 10/.test(IDX), '3d the settings page has the Pre-bid alerts priority select; Save sends it; Back to the defaults → 10');
  const PX = require(path.join(FN, '_lib/prebid.js'));
  const posts = [], ix = { byEmail: { 'est.demo@grayco-cs.com': { email: 'est.demo@grayco-cs.com', name: 'Est Demo' } }, byId: {}, byName: {}, byUid: {}, uid: {}, role: {}, admin: {} };
  Object.assign(PX._D, { now: () => Date.parse('2026-12-15T15:00:00Z'), people: async () => ({ users: [], staff: [] }), index: async () => ix, target: async () => 'crm', textsOn: async () => false, tasks: async () => [],
    kvCas: async (k, f) => { f({}); return { ok: true }; }, post: async m => { posts.push(m); return true; }, quiet: async () => false, keep: async () => ({}), todo: async () => true });
  const lead = (id, prio) => ({ id, name: 'Demo bid ' + id, stage: 'New Lead', priority: prio, estimatorEmail: 'est.demo@grayco-cs.com', preBid: '2026-12-22T10:00', preBidLocation: '1 Demo St', preBidMandatory: false });
  PX._D.minPrio = async () => require(path.join(FN, '_lib/route.js')).clean({}).prebidMin;   /* the default (no saved setting) */
  const r1 = await PX.sweep({ leads: [lead('P10A', 10), lead('P5A', 5), lead('PNA', '')], items: [], jobs: [] }, { ix });
  const ids = posts.map(m => m.pid);
  ok(r1.minPrio === 10 && r1.meetings === 1 && r1.belowPrio === 2 && ids.includes('P10A') && !ids.includes('P5A') && !ids.includes('PNA'), '3e default: only the Priority 10 bid\'s pre-bid is announced (5 and no priority: nothing)', { r1, ids });
  posts.length = 0; PX._D.minPrio = async () => 1;
  const r2 = await PX.sweep({ leads: [lead('P10B', 10), lead('P5B', 5), lead('PNB', '')], items: [], jobs: [] }, { ix });
  ok(r2.meetings === 3 && ['P10B', 'P5B', 'PNB'].every(id => posts.some(m => m.pid === id)), '3f the setting at 1 = every bid again (the old behaviour)', r2);
  const BR = require(path.join(FN, '_lib/bidremind.js'));
  const pr = { fields: { bidDue: '2026-12-30' } };
  const bl = id => Object.assign(lead(id, id === 'R10' ? 10 : 5), { planRoom: pr, preBid: '2026-12-16', bidDue: '2026-12-30' });
  const want = [];
  const deps = { now: () => Date.parse('2026-12-15T15:00:00Z'), kvCas: async (k, f) => { const v = f({}); return { ok: true, v }; }, people: async () => ({ users: [] }), owners: async () => [], tasks: async () => [], todo: async t => { want.push(t); return true; }, notify: async () => ({}) };
  let out = null; try { out = await BR.run({ leads: [bl('R10'), bl('R5')], items: [], prebidMin: 10 }, deps); } catch (e) { out = { err: e.message }; }
  const keys = JSON.stringify(out) + JSON.stringify(want);
  ok(/R10/.test(keys) && !/R5\|prebid|bidreq_R5_prebid/.test(keys), '3g bid requirement reminders: the Priority 10 bid\'s pre-bid reminder is there; none for a Priority 5 bid with the floor at 10', keys.slice(0, 300));
}

console.log('4. a text typed by hand is not held by quiet hours; automated texts are');
{
  const CQ = require(path.join(FN, '_lib/custquiet.js'));
  const night = Date.parse('2026-10-30T04:00:00Z');   /* 11 PM Central */
  const sms = ['https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json', { method: 'POST', body: 'To=%2B19015551234&From=%2B19015550000&Body=hi' }];
  const m = await CQ.run('manual', async () => CQ.decide(sms[0], sms[1], night));
  const c = await CQ.run('customer', async () => CQ.decide(sms[0], sms[1], night));
  const sch = await CQ.run('manual', async () => CQ.decide(sms[0], sms[1], night), { holdUntil: '2026-10-30T13:00:00Z' });
  ok(CQ.ALLOW.manual === 1 && m === null, '4a 11 PM: a manual (hand-typed) text goes now');
  ok(c && c.kind === 'sms', '4b 11 PM: an automated customer text is still held for 7 AM', c);
  ok(sch && sch.kind === 'sms', '4c a hand-typed text the person chose to "Schedule for 8 AM" still waits');
  const TXT = fs.readFileSync(path.join(FN, 'texts.js'), 'utf8');
  /* ESTSEND: texts.js also carries one automatic send (b.auto — the estimate's own delivery); that one keeps the customer quiet hours */
  ok(/CQ\.run\(override \? 'override' : staffTo \? 'staff' : \(b\.auto === true \? 'customer' : 'manual'\)/.test(TXT) && /kvListUpdate\('gc_job_messages'/.test(TXT), '4d texts.js: a person\'s own typed text sends as manual and is still logged on Job Messages; an automatic one (b.auto) is a customer send — held at night');
}

console.log('5. crm@: in the CRM; the forwarder is not pinged about it');
{
  const CA = require(path.join(FN, '_lib/crmappr.js')), IB = require(path.join(FN, '_lib/apprinbox.js'));
  const rec = { id: 'c1', subject: 'Fwd: invoice', by: { email: 'owner.demo@grayco-cs.com', name: 'Owner Demo' }, files: [], match: {}, sug: { cat: 'other' } };
  const card = IB.cleanCard(CA.cardFor(rec, CA.guess(rec, {})), Date.now());
  const by = { admin: ['owner.demo@grayco-cs.com', 'admin2.demo@grayco-cs.com'], office: ['office.demo@grayco-cs.com'], pm: [], apm: [], estsup: [], marketing: [], crew: [], sub: [] };
  const to = IB.routeCard(card, by);
  ok(card.skip && card.skip[0] === 'owner.demo@grayco-cs.com' && card.roles.join() === 'admin,office', '5a the crm@ card is still for admins + the office (by role) and names the forwarder to skip', card);
  ok(!to.includes('owner.demo@grayco-cs.com') && to.includes('admin2.demo@grayco-cs.com') && to.includes('office.demo@grayco-cs.com'), '5b the ping / digest goes to the other admins and the office — never back to the person who forwarded it', to);
  ok(IB.routeCard(IB.cleanCard({ key: 'x', roles: ['admin'] }, Date.now()), by).length === 2, '5c every other card routes as before');
}

console.log('8. no big 🐞 report button');
ok(!/🐞/.test(IDX) && !fs.readdirSync(ROOT).filter(f => /\.js$/.test(f)).some(f => /🐞/.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))), '8a no 🐞 Report a problem button anywhere (nothing built, nothing turned on)');

console.log('9. retainage is by job; blank = 0 %');
{
  const i = IDX.indexOf('W._gcJobRetPct = function(p){'), j = IDX.indexOf('\n', IDX.indexOf('\n', i) + 1);
  const W = {}; new Function('W', IDX.slice(i, j))(W);
  const R9 = W._gcJobRetPct;
  ok(R9({}) === 0 && R9({ retainagePct: '' }) === 0 && R9({ type: 'Commercial new construction', name: 'Tenant TI' }) === 0, '9a a job with no Retainage % → 0 % (never a company / job-type default)');
  ok(R9({ retainagePct: 7.5 }) === 7.5 && R9({ retainagePct: '5' }) === 5 && R9({ retainagePct: 0 }) === 0 && R9({ billing: { retainage: { work: 10 } } }) === 10 && R9({ retainagePct: 99 }) === 50, '9b only the % on that job applies (its field, else its own billing setup), 0–50');
  const BC = require(path.join(ROOT, 'billmethods-core.js'));
  ok(BC.setupOf({}).retainage.work === 0 && BC.setupOf({ retainagePct: '' }).retainage.work === 0 && BC.setupOf({ retainagePct: 5 }).retainage.work === 5, '9c billing setup (progress bills / pay apps): blank → 0, the job\'s % otherwise');
  ok(!/\? 5 : 10\)\)\) \* 100\) \/ 100;   \/\* LEGAL2-patch \*\/$/m.test(IDX) && /window\._gcJobRetPct \? window\._gcJobRetPct\(p\) : \(Number\(p\.retainagePct\) \|\| 0\)/.test(IDX), '9d the GC project page\'s pay app no longer picks 5 % / 10 % by job type');
  const k = IDX.indexOf('function retainageFor(p){'); const rf = new Function('window', 's', IDX.slice(k, IDX.indexOf('\n', k)) + '\nreturn retainageFor;')(W ? { _gcJobRetPct: R9 } : {}, v => v == null ? '' : String(v));
  ok(rf({ type: 'Commercial', name: 'New construction' }) === 0 && rf({ retainagePct: 10 }) === 10, '9e a sub contract on a commercial job: the job\'s own % (blank = 0, was 10 %)');
  const BM = fs.readFileSync(path.join(ROOT, 'billmethods.js'), 'utf8');
  ok(/Retainage % — this job only/.test(BM) && /Retainage % on work/.test(BM) && /blank = 0 % \(no company-wide default/.test(BM), '9f the job\'s billing setup shows a clear "Retainage %" field: this job only, blank = 0');
}

console.log('10. General conditions: a fill-in spot for each line');
{
  const P = require(path.join(FN, '_lib/planscope.js'));
  const set = { gc: { cushionPct: 10, cushionOn: 'gc', items: [{ name: 'Dumpsters', basis: 'month', price: null }, { name: 'Final clean', basis: 'lump', price: null }] } };
  const people = { users: [{ email: 'super.demo@grayco-cs.com', name: 'Super Demo', annualSalary: 90000 }], laborRates: [{ name: 'Superintendent', rate: 60, unit: 'hour' }] };
  let g = P.generalConditions({ projectType: 'Commercial', duration: '3 months' }, { superEmail: 'super.demo@grayco-cs.com' }, set, people, 0, 'prime');
  ok(g.on && g.lines[0].name === 'Superintendent' && g.lines[0].price === null && g.lines[0].amount === null && g.lines[0].needs === 'needs a price', '10a Superintendent: never pulled from Team pay / a labor rate — blank → "needs a price"', g.lines[0]);
  ok(g.lines.slice(1).every(l => l.amount === null && l.needs === 'needs a price') && g.total === 0, '10b every blank GC line = $0 and "needs a price"', g.lines);
  g = P.generalConditions({ projectType: 'Commercial', duration: '3 months' }, { superMonthly: 8000, items: { dumpsters: { price: 500 }, 'final clean': { price: 1200 } } }, set, people, 0, 'prime');
  ok(g.lines[0].amount === 24000 && g.lines[1].amount === 1500 && g.lines[2].amount === 1200 && g.items === 26700, '10c filled in: super $8,000/mo × 3 + dumpsters $500/mo × 3 + final clean $1,200', g.lines.map(l => l.amount));
  const gi = IDX.indexOf('function gcHtml(gc){'), gh = IDX.slice(gi, IDX.indexOf('\n}\n', gi));
  ok(/var price = '<input type="number"[^\n]*data-psc-gci=/.test(gh) && !/ST\.edit \?/.test(gh) && /data-psc-gc="months" value=/.test(gh) && /'\$0 <span class="pill yel">'/.test(gh), '10d the review always shows the fill-in fields (each line\'s price, the months) — not only in ✎ edit; blank shows "$0 needs a price"');
  const T = fs.readFileSync(path.join(ROOT, 'tools/planscope.js'), 'utf8'); const ti = T.indexOf('function gcHtml(gc){');
  ok(T.slice(ti, T.indexOf('\n}\n', ti)) === gh, '10e tools/planscope.js gcHtml is word for word the copy in index.html');
}

console.log('patch: idempotent');
{
  const tmp = path.join(os.tmpdir(), 'ownerans_idx_' + process.pid + '.html'); fs.copyFileSync(path.join(ROOT, 'index.html'), tmp);
  const out = execFileSync('python3', [path.join(ROOT, 'tools/patch_OWNERANS.py'), tmp], { encoding: 'utf8' }); fs.unlinkSync(tmp);
  ok(/already patched/.test(out), 'P1 a second run of tools/patch_OWNERANS.py prints "already patched"', out);
}
const fails = R.filter(x => !x).length;
console.log(`\nOWNERANS_fn ${R.length - fails}/${R.length} passed`);
process.exit(fails ? 1 : 0);
