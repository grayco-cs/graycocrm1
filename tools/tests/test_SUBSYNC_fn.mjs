// test_SUBSYNC_fn.mjs <build-dir> — patch PORTALSUBS (owner 12/1: "all these new subs signed in the portal — all their info should be in my
// Subs tab, all documents, phone numbers etc, it's not"). REAL subportal.js / sub-accounts.js / portal-access.js / _lib/portalsubs.js and
// the shared sub-match.js (portalApply — what the CRM's Subs sync runs) on qaa_world's in-memory sp_rows + gc_kv. Made-up data only.
//   1 a new sign-up (register) and a paper saved (subdocs) → the marker gc_kv gc_portal_subs_sig (nothing about anyone in it)
//   2 crm-feed (staff only): every sub / supplier account — status, contact, phones, team, trades, service area, license, papers (+ expiry,
//     no storage path), sign-up, last sign-in, bids / quotes counts
//   3 portalApply: the new sign-up → a CRM sub with every field + papers + compliance fields, source "portal", held from the sub portal
//   4 an existing CRM sub (matched by phone): blanks filled, extra e-mail / team as contacts, nothing a person typed changed ("portal says")
//   5 a supplier → a vendor (isSub false); 6 the catch-up again → nothing changes; a deleted one is not brought back
//   7 🛡 Sub compliance (the CRM's own rule, from index.html) no longer asks for the W-9 / COI they uploaded
//   8 doc-link: staff get a signed link to the portal file; a sub / a stranger cannot; 9 the sub portal stays closed for a held record
import path from 'path'; import fs from 'fs'; import vm from 'vm'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
W.install();
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), now = new Date().toISOString(), old = new Date(Date.now() - 20 * 864e5).toISOString();
/* the sign-in admin list (last sign-in) */
const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.pathname === '/auth/v1/admin/users' && (!init || !init.method || init.method === 'GET')) return { ok: true, status: 200, json: async () => ({ users: Object.keys(ACC).map(e => ({ id: ACC[e].id, email: e, created_at: old, last_sign_in_at: ACC[e].last || null, user_metadata: { portal: 'sub' } })) }), text: async () => '' };
  return f0(url, init);
};
W.H.resetCloud();
DB.gc_staff.push({ email: 'owner@grayco-cs.com', name: 'Demo Owner', role: 'admin', active: true });
TOK['tk-owner'] = 'owner@grayco-cs.com'; ACC['owner@grayco-cs.com'] = { pw: 'x', id: 'auth-owner' };
const SP = require(FN + '/subportal.js'), SA = require(FN + '/sub-accounts.js'), PA = require(FN + '/portal-access.js'), SM = require(path.join(BUILD, 'sub-match.js'));
const ev = (body, tok, extra) => Object.assign({ httpMethod: 'POST', headers: Object.assign({ origin: 'https://app.local', 'x-nf-client-connection-ip': '10.1.2.' + Math.floor(Math.random() * 200) }, tok ? { authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) }, extra || {});
const call = async (F, body, tok) => { const r = await F.handler(ev(body, tok)); let j = {}; try { j = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, j }; };

/* ── 1. the marker on the save paths ── */
const reg = await call(SP, { action: 'register', email: 'nina@newtile.test', password: 'sample-pass-123', force: true, profile: { description: 'We do this trade on commercial and multifamily jobs around Memphis, crew of six.', serviceArea: 'Shelby County', name: 'Nina New', company: 'New Tile Works LLC', phone: '(901) 555-0411', contactTitle: 'Owner',
  businessAddress: '41 Sample Rd', businessCity: 'Memphis', businessState: 'TN', businessZip: '38104', trades: ['Tile', 'Flooring'], serviceArea: 'Memphis metro, North MS', licenseNumbers: 'TN 4411', website: 'newtile.test', yearsInBusiness: 7, numEmployees: 9 } });
const sig1 = W.H.cget('gc_portal_subs_sig');
const nina = (DB.sp_rows.find(r => r.collection === 'users' && r.email === 'nina@newtile.test') || {}).data || {};
ok('1a a new sign-up (register) is saved and leaves the marker gc_kv gc_portal_subs_sig — { at, v, why } only, nothing about anyone', reg.status === 200 && !!nina.id && !!sig1 && !!sig1.at && Object.keys(sig1).sort().join() === 'at,v,why' && !/nina|tile|555/i.test(JSON.stringify(sig1)), { reg, sig1 });
TOK['tk-nina'] = 'nina@newtile.test'; ACC['nina@newtile.test'].last = now;
{ const r = DB.sp_rows.find(x => x.collection === 'users' && x.email === 'nina@newtile.test'); delete r.data.emailVerify; delete r.data.emailUnverified; r.data.emailVerifiedAt = now; Object.assign(nina, r.data); }   /* she confirmed her e-mail */
W.H.cset('gc_portal_subs_sig', null);
const ndocs = [{ id: 'dw9', type: 'w9', label: 'W-9', fileName: 'w9.pdf', fileRef: 'u/' + nina.id + '/a1-w9.pdf', uploadedAt: now },
  { id: 'dgl', type: 'insurance_general', label: 'GL COI', fileName: 'gl.pdf', fileRef: 'u/' + nina.id + '/a2-gl.pdf', expirationDate: day(200), uploadedAt: now },
  { id: 'dwc', type: 'insurance_workers_comp', label: 'WC COI', fileName: 'wc.pdf', fileRef: 'u/' + nina.id + '/a3-wc.pdf', expirationDate: day(90), uploadedAt: now },
  { id: 'dlic', type: 'license', label: '', licState: 'TN', licType: 'Contractor', licNumber: '4411', fileName: 'lic.pdf', fileRef: 'u/' + nina.id + '/a4-lic.pdf', expirationDate: day(400), uploadedAt: now },
  { id: 'dagr', type: 'other', label: 'Signed sub agreement', fileName: 'agreement.pdf', fileRef: 'u/' + nina.id + '/a5-agr.pdf', uploadedAt: now }];
const sv = await call(SP, { action: 'save', key: 'subdocs:' + nina.id, value: ndocs }, 'tk-nina');
const sig2 = W.H.cget('gc_portal_subs_sig');
ok('1b the sub saves papers in My Documents (subdocs) → the marker again', sv.status === 200 && !!(sig2 && sig2.at), { sv, sig2 });
W.H.cset('gc_portal_subs_sig', null);
const pu = await call(SP, { action: 'save', key: 'users', upsert: [Object.assign({}, nina, { phone: '901-555-0412' })] }, 'tk-nina');
ok('1c a profile change (users) → the marker', pu.status === 200 && !!(W.H.cget('gc_portal_subs_sig') || {}).at, pu);
await call(SP, { action: 'save', key: 'users', upsert: [Object.assign({}, nina, { phone: '(901) 555-0411' })] }, 'tk-nina');

/* the rest of the world: an existing CRM sub with a portal account, a supplier, a suspended one, team members */
putRow('users', 'u_old', { id: 'u_old', role: 'sub', approved: true, email: 'olive@oldsubportal.test', name: 'Olive Other', company: 'Old Sub Co', phone: '901 555 0001', trades: ['Drywall', 'Tape'], businessAddress: '1 Other St', businessCity: 'Memphis', businessState: 'TN', authUserId: 'auth-old', createdAt: old, bidsApprovedAt: old, serviceArea: 'Shelby County' }, { user_id: 'u_old', email: 'olive@oldsubportal.test' });
ACC['olive@oldsubportal.test'] = { pw: 'x', id: 'auth-old', last: old };
putRow('subdocs', 'u_old', { items: [{ id: 'ow9', type: 'w9', fileName: 'w9.pdf', fileRef: 'u/u_old/w9.pdf', uploadedAt: old }, { id: 'ogl', type: 'insurance_general', fileName: 'gl.pdf', fileRef: 'u/u_old/gl.pdf', expirationDate: day(300), uploadedAt: now }] }, { user_id: 'u_old' });
putRow('team', 'tm1', { id: 'tm1', company: 'sp:u_old', name: 'Fred Foreman', email: 'fred@oldsubportal.test', phone: '901-555-0002', status: 'active' }, { user_id: 'sp:u_old' });
putRow('team', 'tm2', { id: 'tm2', company: 'sp:u_old', name: 'Gone Guy', email: 'gone@oldsubportal.test', status: 'removed' }, { user_id: 'sp:u_old' });
putRow('bids', 'b1', { id: 'b1', jobId: 'J1', userId: 'u_old', amount: 1000 }, { user_id: 'u_old', job_id: 'J1' });
putRow('bids', 'b2', { id: 'b2', jobId: 'J2', userId: 'u_old', amount: 2000 }, { user_id: 'u_old', job_id: 'J2' });
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: 'orders@demosupply.test', name: 'Sam Supply', company: 'Demo Supply Co', phone: '901-555-0700', authUserId: 'auth-sup', createdAt: old }, { user_id: 'u_sup', email: 'orders@demosupply.test' });
putRow('mquotes', 'q1', { id: 'q1', jobId: 'J1', userId: 'u_sup' }, { user_id: 'u_sup', job_id: 'J1' });
putRow('users', 'u_off', { id: 'u_off', role: 'sub', approved: true, signinDisabled: true, email: 'off@demooff.test', name: 'Off Demo', company: 'Demo Off LLC', phone: '901-555-0800', createdAt: old }, { user_id: 'u_off', email: 'off@demooff.test' });
putRow('users', 'u_del', { id: 'u_del', role: 'sub', approved: true, email: 'deleted@demodel.test', name: 'Del Demo', company: 'Demo Deleted', createdAt: old }, { user_id: 'u_del', email: 'deleted@demodel.test' });

/* ── 2. crm-feed ── */
const deny = await call(SA, { action: 'crm-feed' }, 'tk-nina');
const fd = await call(SA, { action: 'crm-feed' }, 'tk-owner');
const A = fd.j.accounts || [], an = A.find(a => a.email === 'nina@newtile.test') || {}, ao = A.find(a => a.email === 'olive@oldsubportal.test') || {}, as = A.find(a => a.email === 'orders@demosupply.test') || {}, af = A.find(a => a.email === 'off@demooff.test') || {};
ok('2a crm-feed answers staff only (a sub gets 403)', deny.status === 403 && fd.status === 200 && fd.j.ok === true, { deny, st: fd.status });
ok('2b the new sign-up: pending, company, contact, title, phone, address, trades, service area, license, website, sign-up + last sign-in, 5 papers (W-9, GL + expiry, WC + expiry, license, the agreement)',
  an.status === 'pending' && an.company === 'New Tile Works LLC' && an.contact === 'Nina New' && an.title === 'Owner' && an.phone === '(901) 555-0411' && an.address === '41 Sample Rd' && an.city === 'Memphis' && an.zip === '38104' && an.trades.join() === 'Tile,Flooring'
  && an.serviceArea === 'Memphis metro, North MS' && an.license === 'TN 4411' && !!an.signupAt && an.lastSignInAt === now && an.docs.length === 5 && an.docs.find(d => d.kind === 'coi').exp === day(200) && an.docs.find(d => d.kind === 'wc').exp === day(90)
  && an.docs.find(d => d.kind === 'license').label === 'License TN Contractor 4411' && an.docs.find(d => d.id === 'dagr').kind === 'other', an);
ok('2c an approved sub: team (removed people left out), 2 bids; a supplier with 1 quote; a turned-off account = suspended', ao.status === 'approved' && ao.team.length === 1 && ao.team[0].email === 'fred@oldsubportal.test' && ao.bids === 2 && as.role === 'supplier' && as.quotes === 1 && af.status === 'suspended', { ao, as, af });
ok('2d no storage path, no password, no staff account in the feed', !/fileRef|u\/u_old\/|password|authUserId|owner@grayco/.test(JSON.stringify(A)), JSON.stringify(A).slice(0, 300));

/* ── 3–6. the CRM's Subs sync (sub-match.js portalApply, as index.html runs it) ── */
const crm0 = [
  { id: 'V1', name: 'Old Sub LLC', contact: 'Olive Old', email: 'old@example.com', phone: '901-555-0001', isSub: true, trade: 'Drywall', w9: false, insExp: day(-10), address: '9 Typed Rd, Memphis, TN', _fe: { contact: { v: 'Olive Old', at: old, by: 'office' } }, updatedAt: old },
  { id: 'V5', name: 'Demo Supply Co', email: 'orders@demosupply.test', isSub: false, cat: 'Supplier', updatedAt: old },
  { id: 'V9', name: 'Kept Typed Co', email: '', phone: '', isSub: true, _fe: { phone: { v: '', at: old, by: 'office' } }, updatedAt: old }];
const tombs = { 'vendors:SBPdeleteddemodeltest': 1 };
const tomb = id => !!(tombs['vendors:' + id] || tombs['subs:' + id]);
const r1 = SM.portalApply(A, JSON.parse(JSON.stringify(crm0)), { tomb, at: now });
const N = r1.add.find(v => v.email === 'nina@newtile.test') || {};
ok('3a the new sign-up → a NEW CRM sub (SBP id), source "portal": company, contact, title, phone, e-mail, address, trades, service area, license, website',
  N.id === 'SBPninanewtiletest' && N.source === 'portal' && N.isSub === true && N.cat === 'Subcontractor' && N.name === 'New Tile Works LLC' && N.contact === 'Nina New' && N.contactTitle === 'Owner' && N.phone === '(901) 555-0411' && N.address === '41 Sample Rd, Memphis, TN 38104'
  && N.trade === 'Tile, Flooring' && N.serviceArea === 'Memphis metro, North MS' && N.license === 'TN 4411' && N.web === 'newtile.test', N);
ok('3b …its papers on the record (all 5, with expiry) and the compliance fields: W-9 ✓, COI + insExp, WC + wcExp, license expiry, the signed agreement; portal status pending, last sign-in; held from the sub portal until approved',
  N.portal && N.portal.docs.length === 5 && N.w9 === true && N.coi === true && N.insExp === day(200) && N.coiExp === day(200) && N.wc === true && N.wcExp === day(90) && N.licenseExp === day(400) && N.subAgreement === true && N.portal.status === 'pending' && N.portal.lastSignInAt === now && N.portalHold === true, N);
const V1 = r1.upd.V1 || {};
ok('4a an existing CRM sub matched by PHONE: linked (no new sub), contact a person typed kept, e-mail kept (portal e-mail as an extra), address kept → "portal says"',
  !r1.add.some(v => v.email === 'olive@oldsubportal.test') && V1.contact === 'Olive Old' && V1.email === 'old@example.com' && (V1.altEmails || []).includes('olive@oldsubportal.test') && V1.address === '9 Typed Rd, Memphis, TN' && V1.bidPortalUserId === 'u_old'
  && V1.portalSays && V1.portalSays.address === '1 Other St, Memphis, TN' && V1.portalSays.contact === 'Olive Other', V1);
ok('4b …the team member as a contact, the newer COI moves the expired insurance date forward, the W-9 they uploaded marks W-9 on file, service area filled, approved / 2 bids',
  (V1.contacts || []).some(c => c.email === 'fred@oldsubportal.test' && c.role === 'team member') && !(V1.contacts || []).some(c => c.email === 'gone@oldsubportal.test') && V1.insExp === day(300) && V1.w9 === true && V1.serviceArea === 'Shelby County' && V1.portal.status === 'approved' && V1.portal.bids === 2 && V1.trade === 'Drywall' && V1.portalSays.trade === 'Drywall, Tape', V1);
const crmPerson = JSON.parse(JSON.stringify(crm0)); crmPerson[0]._fe.insExp = { v: day(-10), at: now, by: 'office' };
const rP = SM.portalApply(A, crmPerson, { tomb, at: now });
ok('4c an expiry a person typed is never moved by the portal — shown as "portal says" instead', rP.upd.V1.insExp === day(-10) && rP.upd.V1.portalSays.insExp === day(300), rP.upd.V1);
const V5 = r1.upd.V5 || {};
ok('5 the supplier account → the CRM vendor with that e-mail (stays a supplier, isSub false), quote count; no new record', !r1.add.some(v => v.email === 'orders@demosupply.test') && V5.isSub === false && V5.portal.role === 'supplier' && V5.portal.quotes === 1 && V5.phone === '901-555-0700', V5);
const supNew = SM.portalApply(A.filter(a => a.role === 'supplier'), [], { at: now }).add[0] || {};
ok('5b a supplier not in the CRM yet → added as a vendor (Supplier, isSub false), not a sub', supNew.isSub === false && supNew.cat === 'Supplier' && supNew.source === 'portal', supNew);
const merged = JSON.parse(JSON.stringify(crm0)).map(v => r1.upd[v.id] || v).concat(r1.add);
const r2 = SM.portalApply(A, merged, { tomb, at: new Date(Date.now() + 60000).toISOString() });
ok('6a the catch-up again with the same accounts: nothing new, nothing changed (idempotent)', r2.add.length === 0 && Object.keys(r2.upd).length === 0 && r2.changes.length === 0, r2.changes);
ok('6b a sub deleted in the CRM on purpose (tombstone) is not brought back; a suspended account is listed as suspended', !r1.add.some(v => v.email === 'deleted@demodel.test') && (r1.add.find(v => v.email === 'off@demooff.test') || {}).portal.status === 'suspended', r1.add.map(v => v.email));
const V9 = { id: 'V9x', name: 'Typed Phone Co', email: 'typed@typedco.test', phone: '', isSub: true, _fe: { phone: { v: '', at: old, by: 'office' } } };
SM.portalMerge(V9, { email: 'typed@typedco.test', phone: '901-555-0999', portalUserId: 'u_t', status: 'approved' }, now);
ok('6c a field a person cleared on purpose (_fe) is not filled by the portal (shown as portal says)', V9.phone === '' && V9.portalSays && V9.portalSays.phone === '901-555-0999', V9);

/* ── 7. 🛡 Sub compliance — the CRM's own rules, from index.html ── */
{
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const a = html.indexOf('/* ===== GrayCo Sub Compliance flags'), b = html.indexOf('})();', a) + 5;
  const win = {}; vm.runInNewContext(html.slice(a, b), { window: win, console: { log(){} }, Date });
  const before = win._gcSubCompliance(crm0[0]), after = win._gcSubCompliance(V1), nn = win._gcSubCompliance(N);
  ok('7 🛡 Sub compliance: before — "No W-9" + "Insurance expired"; after the sync — the W-9 / COI they uploaded count (the request list stops asking)', before.noW9 && before.expired && !after.noW9 && !after.expired && nn.ok === true, { before, after, nn });
}

/* ── 8. doc-link ── */
const dl = await call(SA, { action: 'doc-link', id: nina.id, docId: 'dgl' }, 'tk-owner');
const dlSub = await call(SA, { action: 'doc-link', id: nina.id, docId: 'dgl' }, 'tk-nina');
const dlNo = await call(SA, { action: 'doc-link', id: nina.id, docId: 'nope' }, 'tk-owner');
const dlStr = await call(SA, { action: 'doc-link', id: nina.id, docId: 'dgl' }, '');
ok('8 doc-link: staff get a signed link to that file in the portal\'s bucket (nothing copied); a sub / no sign-in cannot; an unknown paper → 404',
  dl.status === 200 && /\/storage\/v1\/object\/sign\/subportal-files\/u\/.+a2-gl\.pdf\?token=/.test(dl.j.url) && dlSub.status === 403 && dlStr.status === 401 && dlNo.status === 404, { dl, dlSub: dlSub.status, dlNo: dlNo.status, dlStr: dlStr.status });

/* ── 9. the sub portal stays closed for a record made from a sign-up GrayCo has not approved ── */
{
  const data = { vendors: [N], subs: [] }, prof = Object.assign({}, nina, { role: 'sub' });
  const held = PA._acct.crmSubOf(data, prof);
  const r3 = SM.portalApply([Object.assign({}, an, { status: 'approved' })], [N], { at: new Date(Date.now() + 120000).toISOString() });
  const after = PA._acct.crmSubOf({ vendors: [r3.upd[N.id]], subs: [] }, Object.assign({}, prof, { approved: true }));
  ok('9 a held (pending) portal record opens no sub portal; once GrayCo approves it, the hold is gone and their own record opens', held === null && !!after && after.id === N.id && r3.upd[N.id].portalHold === undefined, { held, after: after && after.id });
}
const n = R.filter(Boolean).length; console.log('SUBSYNC_fn ' + n + '/' + R.length); process.exit(n === R.length ? 0 : 1);
