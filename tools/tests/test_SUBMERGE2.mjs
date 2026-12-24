// test_SUBMERGE2.mjs <build-dir> — patch SUBMERGE2 (owner 12/10, the ✉️ Invite subs picker showed TWO rows for one sub:
//   "Uniteddrywall construction · Luis · Drywall, Paint, Siding · <gmail>" and "Uniteddrywall construction · Luis Cancino · Drywall, Paint,
//   Siding · <another gmail>" — "same guy should've merged it better"). Made-up e-mails only (the owner's pair, with fake addresses).
//   R  the rules (sub-match.js — the CRM page and the server use the same file):
//      R1 the owner's pair → certain (same name + same contact first name / trade / near-identical e-mail); the older record is the main one
//      R2 each supporting signal alone is enough with the same normalized name ("United Drywall Construction LLC" = "Uniteddrywall construction")
//      R3 the same name and nothing else → only a "Possible duplicate" (never merged on its own)
//      R4 the same phone with another company name → asked (patch SUBJOIN); not a shared line (3+ records), not GrayCo's own number, not two company e-mail domains
//      R5 near-identical e-mails: never info@ / office@ …, never a different company name
//   M  the merge: one record, the fuller contact name, BOTH e-mails (the other one a contact), trades union, files kept, the duplicate archived
//      (mergedInto), the merge recorded; ↩ undo exact
//   P  pickers: the merged record is ONE person with both e-mails (peopleOf / coItems / coSearch); the REAL bid-hub.js picker (GET ?subs=1)
//      shows ONE row for it (the bid-site account of the other e-mail is not its own row); an invite gives BOTH e-mails the job's access
//      (both sign in to the bid site) and sends ONE e-mail (to the picked e-mail)
import path from 'path'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const SM = require(path.join(BUILD, 'sub-match.js'));
const clone = x => JSON.parse(JSON.stringify(x));
const now = new Date().toISOString(), old = new Date(Date.now() - 400 * 864e5).toISOString();
const E1 = 'uniteddrywall@freemail-demo.test', E2 = 'uniteddrywalll.construction@freemail-demo.test';
const UD1 = { id: 'V_UD1', isSub: true, name: 'Uniteddrywall construction', contact: 'Luis', email: E1, trade: 'Drywall, Paint, Siding', createdAt: '2025-02-01T10:00:00Z', updatedAt: old };
const UD2 = { id: 'V_UD2', isSub: true, name: 'Uniteddrywall construction', contact: 'Luis Cancino', email: E2, trade: 'Drywall, Paint, Siding', createdAt: '2025-08-01T10:00:00Z', updatedAt: old,
  files: [{ id: 'f1', kind: 'coi', name: 'ud-coi.pdf', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.pdf', exp: '2027-03-01' }], w9: true };

/* ═══ R ═══ */
{
  const x = SM.relate(UD1, UD2);
  ok('R1a the owner\'s pair → certain (same company name + same contact first name + same trade + near-identical e-mail)', x.certain && /same contact first name/.test(x.why) && /same trade/.test(x.why) && /near-identical e-mail/.test(x.why), x);
  const P = SM.dupPlan([UD2, UD1], {});
  ok('R1b dupPlan: one group, the older record (V_UD1) is the main one, nothing left to review', P.groups.length === 1 && P.groups[0].main.id === 'V_UD1' && P.groups[0].dups[0].id === 'V_UD2' && P.review.length === 0, P);
  const base = { isSub: true, name: 'United Drywall Construction LLC' };
  const only = (extra, label) => SM.relate(UD1, Object.assign({ id: 'V_X' }, base, { email: 'someone@otherdomain-demo.test' }, extra)).certain;
  ok('R2a "United Drywall Construction LLC" (spacing, LLC, Construction) + the same contact first name only → certain', only({ contact: 'luis garcia' }));
  ok('R2b … + a trade in common only → certain', only({ trade: 'Siding' }));
  ok('R2c … + a near-identical e-mail only → certain (united.drywall2@ ~ uniteddrywall@)', only({ email: 'united.drywall2@freemail-demo.test' }));
  ok('R2d … + the same phone only → certain', SM.relate(Object.assign({}, UD1, { phone: '(901) 555-0177' }), Object.assign({ id: 'V_X' }, base, { email: 'someone@otherdomain-demo.test', phone: '901.555.0177' })).certain);
  const r3 = SM.relate(UD1, Object.assign({ id: 'V_X' }, base, { email: 'someone@otherdomain-demo.test', contact: 'Maria Lopez', trade: 'Roofing' }));
  ok('R3 the same name and NOTHING else (another person, another trade, an unlike e-mail) → only "Possible duplicate" (unsure), never certain', !r3.certain && r3.unsure, r3);
  const pz = { phone: '901-555-0199' };
  const A = Object.assign({ id: 'P_A', isSub: true, name: 'Alpha Gutters', email: 'a@alpha-demo.test' }, pz), B = Object.assign({ id: 'P_B', isSub: true, name: 'Bravo Fence' }, pz);
  ok('R4a the same phone with two different company names → a person is asked, never certain (patch SUBJOIN)', !SM.relate(A, B).certain && SM.relate(A, B).unsure, SM.relate(A, B));
  const C = Object.assign({ id: 'P_C', isSub: true, name: 'Charlie Tile', email: 'c@charlie-demo.test' }, pz);
  ok('R4b a phone on 3+ records (a shared line / answering service) → none of them merged on the phone', SM.dupPlan([A, B, C], {}).groups.length === 0);
  ok('R4c the same phone but two company e-mail domains (two legal entities) → not certain', !SM.relate(A, C).certain);
  ok('R4d GrayCo\'s own number proves nothing', !SM.relate(Object.assign({}, A, { phone: '901-585-0944' }), Object.assign({}, B, { phone: '9015850944' })).certain);
  ok('R5a info@ / office@ e-mails are never "near-identical"', !SM.nearEmail(['info@a-demo.test'], ['info1@b-demo.test']) && !SM.nearEmail(['office@a-demo.test'], ['offices@b-demo.test']));
  ok('R5b near-identical e-mails with a DIFFERENT company name → not certain', !SM.relate(UD1, { id: 'V_Y', isSub: true, name: 'Hilltop Siding', email: 'uniteddrywal@freemail-demo.test' }).certain);
  ok('R5c the e-mail core drops dots / digits / "construction"-like words', SM.emailCore(E2) === 'uniteddrywalll' && SM.emailCore('united.drywall2@x.test') === 'uniteddrywall');
}

/* ═══ M ═══ */
const mg = SM.mergeSubs(clone(UD1), clone(UD2), { at: now, by: 'auto', why: 'same company name + same contact first name' });
{
  const r = mg.rec;
  ok('M1 one record: the fuller contact name (Luis Cancino), BOTH e-mails (main + the other one as an alt e-mail and a contact), trades once, the COI file and W-9 flag kept',
    r.id === 'V_UD1' && r.contact === 'Luis Cancino' && r.email === E1 && (r.altEmails || []).includes(E2) && (r.contacts || []).some(c => c.email === E2) && r.trade === 'Drywall, Paint, Siding' && (r.files || []).some(f => f.name === 'ud-coi.pdf') && r.w9 === true, r);
  ok('M2 the duplicate is archived (mergedInto V_UD1), never purged; its id is an alias; the merge is recorded on the record (who / when / why)',
    mg.archived.archived === true && mg.archived.mergedInto === 'V_UD1' && mg.archived.email === E2 && (r.portalAliases || []).includes('V_UD2') && r.subMerges[0].id === 'V_UD2' && r.subMerges[0].at === now && /first name/.test(r.subMerges[0].why), mg.archived);
  ok('M3 the old id resolves to the main record (bids / invoices / COIs / waivers that name V_UD2)', SM.resolve('V_UD2', [r]).id === 'V_UD1');
  const u = SM.undoMerge(r, r.subMerges[0], mg.archived, { at: now });
  const strip = x => { const o = Object.assign({}, x); ['updatedAt', 'savedAt', 'subNotSame'].forEach(k => delete o[k]); return JSON.stringify(o); };
  ok('M4 ↩ undo: the main record exactly as before (contact "Luis" again), the duplicate back; never merged again', strip(u.rec) === strip(UD1) && u.dup.id === 'V_UD2' && !u.dup.archived && SM.dupPlan([u.rec, u.dup], {}).groups.length === 0, { rec: u.rec });
  ok('M5 twice = nothing: after the merge the plan has nothing to merge', SM.dupPlan([r], {}).groups.length === 0);
  const live = { id: 'V_L', isSub: true, name: 'Uniteddrywall construction', contact: 'Luis', email: E1, altEmails: [E2], contacts: [{ name: 'Luis Cancino', email: E2, role: 'from merged record' }], subMerges: [{ id: 'V_old', at: old }] };
  ok('M6 a record the OLD rules merged ("Luis" + contact "Luis Cancino"): fullerContact → "Luis Cancino" (the load applies it once); never a typed name, never an unmerged record',
    SM.fullerContact(live) === 'Luis Cancino' && SM.fullerContact(Object.assign({}, live, { contact: 'Luis Cancino' })) === '' && SM.fullerContact(Object.assign({}, live, { _fe: { contact: { v: 'Luis' } } })) === '' && SM.fullerContact(Object.assign({}, live, { subMerges: [] })) === '');
  ok('M7 its picker rows: ONE person (was two: "Luis" and "Luis Cancino")', SM.peopleOf(live).length === 1 && SM.coSearch(SM.coItems([live]), 'united').length === 1);
}

/* ═══ P ═══ */
{
  const pp = SM.peopleOf(mg.rec);
  ok('P1 peopleOf: ONE person (Luis Cancino) with both e-mails', pp.length === 1 && pp[0].name === 'Luis Cancino' && pp[0].email === E1 && pp[0].alsoEmails.includes(E2), pp);
  const items = SM.coItems([mg.rec]), rows = SM.coSearch(items, 'united');
  ok('P2 the staff sub search ("united"): one row, no "2 people" header', rows.length === 1 && rows[0].kind === 'person' && rows[0].key === E1, rows.map(x => [x.kind, x.key]));
  const two = SM.peopleOf({ id: 'Q', name: 'Q Co', contact: 'Mary Major', email: 'mary@q-demo.test', contacts: [{ name: 'Mary Smith', email: 'msmith@q-demo.test' }] });
  ok('P3 two different people with one first name stay two (Mary Major / Mary Smith)', two.length === 2, two);
}
/* the REAL bid-hub.js picker + invite */
{
  const W = await import('./qaa_world.mjs');
  const { DB, TOK, ACC, putRow, rowsOf } = W;
  W.install();
  const MAIL = []; const f0 = globalThis.fetch;
  globalThis.fetch = async (url, init) => { const u = String(url); if (u.indexOf('api.resend.com') > -1) { MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; } return f0(url, init); };
  Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', CUST_QUIET_OFF: '1' }); delete process.env.PORTAL_MAIL_OFF;
  const F = W.fns(BUILD);
  W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []); W.H.cset('users', [{ id: 'c1', name: 'Demo Owner', email: 'owner@grayco-cs.com', role: 'Admin' }]);
  W.H.cset('vendors', [mg.rec, { id: 'v_o', name: 'Other Drywall Demo', email: 'od@otherdrywall-demo.test', trade: 'Drywall', isSub: true }]);
  W.H.cset('subs', [mg.archived]);   /* an old copy of the archived duplicate still in the "subs" list: never its own sub */
  DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
  putRow('users', 'st_owner', { id: 'st_owner', email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', approved: true }, { user_id: 'st_owner', email: 'owner@grayco-cs.com' });
  const acct = (id, email, company, trades, name) => { putRow('users', id, { id, role: 'sub', approved: true, email, name, company, trades, authUserId: 'auth-' + id }, { user_id: id, email }); TOK['tk-' + id] = email; ACC[email] = { pw: 'x', id: 'auth-' + id }; };
  acct('u_ud1', E1, 'Uniteddrywall construction', ['Drywall'], 'Luis');
  acct('u_ud2', E2, 'Uniteddrywall construction', ['Drywall', 'Paint', 'Siding'], 'Luis Cancino');
  const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.9.' + Math.floor(Math.random() * 200) + '.1' }, body: JSON.stringify(body) }); return { code: r.statusCode, b: JSON.parse(r.body) }; };
  const BI = require(path.join(FN, 'bid-inbox.js'));
  const hubCall = async (who, method, body, qs) => { const ra = BI._test.staffAuth; BI._test.staffAuth = async () => Object.assign({ ok: true }, who);
    try { const o = await F.hub.handler({ httpMethod: method, headers: {}, queryStringParameters: qs || {}, body: body ? JSON.stringify(body) : '' }); return { code: o.statusCode, j: JSON.parse(o.body) }; } finally { BI._test.staffAuth = ra; } };
  const OWNER = { email: 'owner@grayco-cs.com', name: 'Demo Owner', admin: true, role: 'admin' };
  let r = await hubCall(OWNER, 'POST', { op: 'postjob', title: 'Demo Drywall Job', address: '2 Demo Rd', visibility: 'private', trades: ['Drywall'], due: new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10) });
  const J = r.j.jobId;
  const pick = await hubCall(OWNER, 'GET', null, { subs: '1', job: J });
  const shown = (pick.j.subs || []).filter(x => !x.dupOf && !x.noInvite), ud = shown.filter(x => /uniteddrywall/i.test(x.company || x.name || ''));
  ok('P4 the invite picker (bid-hub GET ?subs=1): ONE row for Uniteddrywall construction (the other e-mail rides on it), on the bid site; the other sub still listed',
    ud.length === 1 && ud[0].email === E1 && (ud[0].alsoEmails || []).includes(E2) && ud[0].onBidSite === true && shown.some(x => x.email === 'od@otherdrywall-demo.test'), (pick.j.subs || []).map(x => [x.email, x.company, x.dupOf, x.alsoEmails]));
  const m0 = MAIL.length;
  r = await hubCall(OWNER, 'POST', { op: 'invite', jobId: J, emails: [E1] });
  const live = rowsOf('invites').filter(x => x.job_id === J).map(x => x.email).sort();
  ok('P5 invite the one row → both e-mails get the job\'s access (invite rows), ONE e-mail sent (to the picked e-mail)', r.code === 200 && r.j.invited === 1 && r.j.alsoAccess === 1 && live.join() === [E1, E2].sort().join() && MAIL.length - m0 === 1 && (MAIL[m0].to || [])[0] === E1, { j: r.j, live, to: MAIL.slice(m0).map(m => m.to) });
  const sees = async (id) => { const x = await sp('tk-' + id, { action: 'load', keys: ['jobs'] }); return (x.b.data && x.b.data.jobs || []).some(j => j.id === J); };
  ok('P6 both e-mails sign in to the bid site and see the private job', await sees('u_ud1') && await sees('u_ud2'));
  const again = await hubCall(OWNER, 'GET', null, { subs: '1', job: J });
  const ud2 = (again.j.subs || []).filter(x => !x.dupOf && /uniteddrywall/i.test(x.company || '') );
  ok('P7 after the invite the row says Invited (still one row)', ud2.length === 1 && ud2[0].invited === true, ud2);
}
const fails = R.filter(x => !x).length;
console.log(fails ? 'FAILED ' + fails + ' of ' + R.length : 'ALL ' + R.length + ' PASS');
process.exit(fails ? 1 : 0);
