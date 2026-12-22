// test_TRADELIC.mjs <build-dir> — patch TRADELIC (owner 12/10): Electrical and HVAC — a sub may not sign up (or add that trade on My
// Profile) without uploading their state contractor license (the number + the file, PDF or image); Plumbing split into "general (service &
// repair)" (no license) and "new construction" (license); an expired license counts as missing; staff see "⚠ License needed" and such a
// sub is not auto-invited to those trades (a manual invite still goes, with a warning); no e-mail to anyone about it.
// Offline: an in-memory Supabase (qaa_world.mjs) behind the REAL functions; made-up subs on .test domains only.
//   A. /trades-core.js: the split (old "Plumbing" = general, no data lost), licNeed / licMissing (expired = missing), the plumbing family
//      for matching; /invite-fit.js: "Plumbing — new construction" is not a "construction" trade
//   B. _lib/coiread.js reads a license (number, state, classification, expiry) — want 'lic'; older COI seals still hold
//   C. sign-up (subportal.js register): refused without a license for Electrical / HVAC / new-construction Plumbing (English / Spanish,
//      code license_required, no account made); allowed for general plumbing and an old plain "Plumbing"; with a good license (uploaded
//      first: signup-lic-upload) → the account + the license in My Documents (u/<id>/, its trades + number); expired / no number / not a
//      PDF-image / a forged ticket / a sealed read that says expired → refused; a supplier never needs one
//   D. My Profile: adding Electrical refused without a license on file (code license_required); allowed with one; a sub who already had
//      Electrical (no license) can still edit their profile (nothing refused, nothing lost)
//   E. staff (bid-hub.js): "⚠ License needed" on the invite picker rows (CRM record files, the bid site papers; expired = none); Invite all
//      electrical skips the sub with no license (and says who), invites the licensed one; a hand-picked invite goes, with the warning;
//      the bid site's crm-subs + invite-send (bulk skips, single warns); nothing is e-mailed
//   F. ✕ Deny "License" reason: the words point at the license (server + bid site banner)
//   G. the pages: index.html patch idempotent (+ no alert / confirm / navy in the block); the bid site bundle rebuilt (old ones kept)
import fs from 'fs'; import path from 'path'; import os from 'os'; import crypto from 'crypto'; import { execFileSync } from 'child_process';
process.env.TRADELIC_BLOCK_SIGNUP = '1';   /* LICAWARD: the old sign-up refusal is off in production; this test keeps the rule itself covered */
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };

const W = await import('./qaa_world.mjs');
const { DB, ACC, TOK, STORE, putRow, rowData, rowsOf, H } = W;
W.install();
const SENT = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1 || u.indexOf('api.twilio.com') > -1) { SENT.push(u); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' }), text: async () => '{}' }; }
  return f0(url, init);
};
const OWN = 'owner@grayco-cs.com';
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });   /* before the first call (the staff list is cached) */
const F = W.fns(BUILD);
const TC = require(path.join(BUILD, 'trades-core.js')), IVF = require(path.join(BUILD, 'invite-fit.js')), CR = require(FN + '/_lib/coiread.js');

/* ── A. the trade list ── */
const c1 = TC.canon(['Plumbing', 'Plumbing — new construction', 'Plumbing — general (service & repair)', 'new construction plumbing', 'Plumbing service']);
ok('A1 the split: an old plain "Plumbing" (and "Plumbing service") = the general one; new construction is its own trade',
  JSON.stringify(c1.ids) === JSON.stringify(['plumbing', 'plumbing-new']) && TC.label('plumbing', 'en') === 'Plumbing — general (service & repair)' && TC.label('plumbing-new', 'es') === 'Plomería — construcción nueva', c1.ids);
const mep = (TC.groups(null, 'sub').find(g => g.id === 'mep') || { trades: [] }).trades.map(t => t.en);
ok('A2 the sign-up / profile / CRM list (one grouped list) shows both plumbing trades; no label carries a comma or a slash', mep.indexOf('Plumbing — general (service & repair)') > -1 && mep.indexOf('Plumbing — new construction') > -1 && !mep.some(x => /[,\/;]/.test(x)), mep);
ok('A3 licNeed: Electrical, HVAC, new-construction Plumbing — not general plumbing, not "Low voltage" (it only also means electrical)',
  JSON.stringify(TC.licNeed(['Electrical', 'HVAC', 'Plumbing — new construction', 'Plumbing', 'Low voltage', 'Drywall'])) === JSON.stringify(['electrical', 'hvac', 'plumbing-new']) && TC.licNeed(['Plumbing', 'Low voltage']).length === 0);
const L = (o) => Object.assign({ type: 'license', fileRef: 'u/x/l.pdf', licNumber: 'E-1' }, o);
ok('A4 licMissing: a current license naming the trade covers it; an expired one does not; a license with no number does not; an old license naming no trade covers all',
  TC.licMissing(['Electrical'], { items: [L({ licTrades: ['electrical'], expirationDate: '2099-01-01' })] }).length === 0
  && TC.licMissing(['Electrical'], { items: [L({ licTrades: ['electrical'], expirationDate: '2020-01-01' })] })[0] === 'electrical'
  && TC.licMissing(['Electrical'], { items: [L({ licNumber: '', licTrades: ['electrical'] })] })[0] === 'electrical'
  && TC.licMissing(['Electrical', 'HVAC'], { items: [L({})] }).length === 0
  && JSON.stringify(TC.licMissing(['Electrical', 'HVAC'], { items: [L({ licTrades: ['hvac'] })] })) === '["electrical"]');
ok('A5 a CRM sub record: a license file (kind license) with a future date covers it; licenseExp in the past = none',
  TC.licMissing(['HVAC'], { files: [{ kind: 'license', ref: 'sb:crm-files/a.pdf', exp: '2099-05-01' }] }).length === 0 && TC.licMissing(['HVAC'], { files: [{ kind: 'license', ref: 'sb:x' }], licenseExp: '2021-01-01' })[0] === 'hvac' && TC.licMissing(['HVAC'], {})[0] === 'hvac');
ok('A6 matching: a "Plumbing" job finds both plumbing trades; "Plumbing — new construction" is not a "General construction" trade',
  TC.same(['Plumbing — new construction'], ['Plumbing']) && IVF.tradeHit(['Plumbing — new construction'], ['Plumbing']) && IVF.tradeHit(['Plumbing — general (service & repair)'], ['Plumbing']) && !IVF.tradeHit(['Plumbing — new construction'], ['General construction']));

/* ── B. the reader ── */
const licText = 'STATE OF TENNESSEE\nBoard for Licensing Contractors\nLicensee: Sample Volt Electric LLC\nLicense No: TN-77881\nClassification: CE Electrical\nExpiration Date: 03/31/2099';
ok('B1 a license read from its words: state, number, classification, expiry (only what is printed)', (() => { const x = CR.licenseOf(licText); return CR.isLicense(licText) && x.state === 'TN' && x.number === 'TN-77881' && x.classes[0] === 'electrical' && x.expires === '2099-03-31'; })(), CR.licenseOf(licText));
const coi = { v: 1, kind: 'coi', via: 'text', at: 'T', file: { name: 'a.pdf', size: 1 }, insuredName: 'X', policies: [], exempt: null }; coi.sig = CR.sign(coi);
ok('B2 a COI read sealed before this change still verifies (the license key is only added when there is one)', CR.verify(coi));

/* ── C. sign-up ── */
let IPN = 0;
const sp = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: tok ? 'Bearer ' + tok : '', 'x-nf-client-connection-ip': '10.8.' + (IPN >> 8) + '.' + (IPN++ % 250) }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const PROF = (co, trades, more) => Object.assign({ name: 'Sam ' + co.split(' ')[0], company: co, phone: '901555' + String(1000 + IPN).slice(-4), businessCity: 'Memphis', businessState: 'TN', trades, lang: 'en',
  description: 'We do this trade on commercial jobs around Memphis.', serviceArea: 'Shelby County', serviceAreas: ['shelby'], spForm: true }, more || {});
const reg = (email, profile) => sp('', { action: 'register', email, password: 'Sample-pass-1', profile, force: true });
const PDF = Buffer.from('%PDF-1.4\n% sample license\n' + licText + '\n%%EOF');
async function upload(buf, name, type) {
  const u = await sp('', { action: 'signup-lic-upload', name, type: type || 'application/pdf', size: buf.length });
  if (u.code !== 200) return { err: u };
  const p = await fetch(u.b.url.replace('https://sb.test', 'https://sb.test'), { method: 'PUT', headers: { 'Content-Type': type || 'application/pdf' }, body: buf });
  return { path: u.b.path, ticket: u.b.ticket, putOk: p.ok };
}
const users0 = rowsOf('users').length;
const r1 = await reg('volt@sample-electric.test', PROF('Sample Volt Electric', ['Electrical', 'Drywall']));
ok('C1 Electrical with no license: refused (400, code license_required, missing electrical), the message says what to upload; no account, no sign-in made',
  r1.code === 400 && r1.b.code === 'license_required' && JSON.stringify(r1.b.missing) === '["electrical"]' && /license number and upload the license file/.test(r1.b.error || '') && rowsOf('users').length === users0 && !ACC['volt@sample-electric.test'], r1);
const r1es = await reg('volt2@sample-electric.test', PROF('Sample Volt Dos', ['HVAC'], { lang: 'es' }));
ok('C2 in Spanish: "necesita su licencia estatal de contratista"', r1es.code === 400 && /necesita su licencia estatal de contratista/.test(r1es.b.error || '') && /HVAC/.test(r1es.b.error || ''), r1es.b);
const r2 = await reg('pipe@sample-plumb.test', PROF('Sample Pipe Service', ['Plumbing — general (service & repair)']));
ok('C3 "Plumbing — general (service & repair)": no license needed — the account is made', r2.code === 200 && r2.b.ok === true, r2);
const r2b = await reg('oldpipe@sample-plumb.test', PROF('Sample Old Pipe', ['Plumbing']));
ok('C4 an old plain "Plumbing" (an old page) reads as the general one: allowed', r2b.code === 200 && r2b.b.ok === true, r2b);
const r3 = await reg('newpipe@sample-plumb.test', PROF('Sample New Pipe', ['Plumbing — new construction']));
ok('C5 "Plumbing — new construction" with no license: refused (missing plumbing-new)', r3.code === 400 && r3.b.code === 'license_required' && JSON.stringify(r3.b.missing) === '["plumbing-new"]', r3);
const up1 = await upload(PDF, 'TN license.pdf');
ok('C6 signup-lic-upload: a signed upload into pre/lic/… + a ticket (before any account exists)', /^pre\/lic\/\d{4}-\d{2}\/[0-9a-f]{16}-TN_license\.pdf$/.test(up1.path || '') && /^[0-9a-f]{32}$/.test(up1.ticket || '') && up1.putOk && STORE.has('subportal-files/' + up1.path), up1);
const bad1 = await sp('', { action: 'signup-lic-upload', name: 'notes.txt', type: 'text/plain', size: 20 });
ok('C7 a license that is not a PDF / photo is refused at the upload', bad1.code === 400 && /PDF or a photo/.test(bad1.b.error || ''), bad1);
const lic = (up, o) => Object.assign({ trades: ['hvac'], number: 'TN-55120', state: 'TN', expires: '2099-06-30', path: up.path, ticket: up.ticket, fileName: 'TN license.pdf', fileType: 'application/pdf' }, o || {});
const r4 = await reg('cool@sample-hvac.test', PROF('Sample Cool Air', ['HVAC', 'Plumbing — general (service & repair)'], { licenses: [lic(up1)] }));
const p4 = (rowsOf('users').find(r => r.data && r.data.email === 'cool@sample-hvac.test') || {}).data;
const d4 = p4 ? ((rowData('subdocs/' + p4.id) || {}).items || []) : [];
const li4 = d4.find(d => d.type === 'license') || {};
ok('C8 HVAC with the license (number + PDF + not expired): the account is made', r4.code === 200 && r4.b.ok === true && !!p4, r4);
ok('C9 …and the license is in their My Documents: in u/<id>/ (copied; the pre copy kept), its trades, number, state, expiry — the same paper the CRM / bid papers read',
  li4.fileRef && li4.fileRef.indexOf('u/' + p4.id + '/') === 0 && STORE.has('subportal-files/' + li4.fileRef) && STORE.has('subportal-files/' + up1.path) && JSON.stringify(li4.licTrades) === '["hvac"]' && li4.licNumber === 'TN-55120' && li4.licState === 'TN' && li4.expirationDate === '2099-06-30' && TC.licMissing(p4.trades, { items: d4 }).length === 0, li4);
const up2 = await upload(PDF, 'old.pdf');
const r5 = await reg('late@sample-hvac.test', PROF('Sample Late Air', ['HVAC'], { licenses: [lic(up2, { expires: '2020-05-01' })] }));
ok('C10 an expired license = missing: refused ("has expired")', r5.code === 400 && r5.b.code === 'license_required' && r5.b.why === 'expired' && /has expired/.test(r5.b.error || ''), r5.b);
const r6 = await reg('nonum@sample-hvac.test', PROF('Sample NoNum Air', ['HVAC'], { licenses: [lic(up2, { number: '' })] }));
ok('C11 no license number: refused', r6.code === 400 && r6.b.code === 'license_required', r6.b);
const r7 = await reg('forge@sample-hvac.test', PROF('Sample Forge Air', ['HVAC'], { licenses: [lic(up2, { ticket: 'ab'.repeat(16) })] }));
const r7b = await reg('forge2@sample-hvac.test', PROF('Sample Forge Two', ['HVAC'], { licenses: [lic(up2, { path: 'u/u_someone/x.pdf' })] }));
ok('C12 a forged ticket / a path that is not a sign-up upload: refused (the file "did not arrive")', r7.code === 400 && r7.b.why === 'file' && r7b.code === 400 && r7b.b.code === 'license_required', [r7.b, r7b.b]);
const up3 = await upload(Buffer.from('just some words, not a license'), 'lic.pdf');
const r8 = await reg('txt@sample-hvac.test', PROF('Sample Text Air', ['HVAC'], { licenses: [lic(up3)] }));
ok('C13 a file whose bytes are not a PDF / image (named .pdf): refused', r8.code === 400 && r8.b.why === 'file', r8.b);
const up4 = await upload(PDF, 'TN.pdf');
const rd = { v: 1, kind: 'license', via: 'text', at: 'T', file: { name: 'TN.pdf', size: PDF.length }, insuredName: '', policies: [], exempt: null, license: { state: 'TN', number: 'TN-1', holder: '', classes: ['hvac'], effective: '', expires: '2021-02-01' } }; rd.sig = CR.sign(rd);
const r9 = await reg('sealed@sample-hvac.test', PROF('Sample Sealed Air', ['HVAC'], { licenses: [lic(up4, { read: rd, expires: '2099-01-01' })] }));
ok('C14 the date printed on the paper (read + sealed) wins over a typed one: expired → refused', r9.code === 400 && r9.b.why === 'expired', r9.b);
const r10 = await reg('two@sample-mep.test', PROF('Sample Two Trades', ['Electrical', 'HVAC'], { licenses: [lic(up4, { trades: ['hvac'] })] }));
ok('C15 two licensed trades, a license for one: refused for the other (missing electrical only)', r10.code === 400 && JSON.stringify(r10.b.missing) === '["electrical"]', r10.b);
const r11 = await reg('parts@sample-supply.test', PROF('Sample Parts Supply', ['Electrical supplies', 'HVAC equipment & supplies'], { acctType: 'supplier' }));
ok('C16 a supplier (what they sell) never needs a license', r11.code === 200 && r11.b.ok === true, r11);

/* ── D. My Profile ── */
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'owner', role: 'admin', approved: true }, { user_id: 'st_own', email: OWN });
const mk = (id, email, trades, co) => { ACC[email] = { pw: 'x', id: 'auth-' + id }; putRow('users', id, { id, email, role: 'sub', approved: true, name: 'Demo ' + id, company: co, phone: '9015550' + id.slice(-3), authUserId: 'auth-' + id, trades, description: 'We do this trade on commercial and multifamily jobs around Memphis.', serviceArea: 'Shelby', serviceAreas: ['shelby'], lang: 'en' }, { user_id: id, email }); return tokOf(email); };
const tDry = mk('u_dry', 'dry@sample-walls.test', ['Drywall'], 'Sample Walls');
const tOld = mk('u_old', 'old@sample-volt.test', ['Electrical'], 'Sample Old Volt');
const tLic = mk('u_lic', 'lic@sample-volt.test', ['Electrical'], 'Sample Licensed Volt');
putRow('subdocs', 'u_lic', { items: [{ id: 'dL', type: 'license', fileRef: 'u/u_lic/aa-lic.pdf', fileName: 'lic.pdf', licNumber: 'E-9', licTrades: ['electrical'], expirationDate: '2099-01-01' }] }, { user_id: 'u_lic' });
const me = key => (rowData('users/' + key) || {});
const s1 = await sp(tDry, { action: 'save', key: 'users', upsert: [Object.assign({}, me('u_dry'), { trades: ['Drywall', 'Electrical'] })] });
ok('D1 My Profile: adding Electrical with no license on file → refused (code license_required, "Upload it in My Documents → License"); the trades stay as they were',
  s1.code === 400 && s1.b.code === 'license_required' && /My Documents → License/.test(s1.b.error || '') && JSON.stringify(me('u_dry').trades) === '["Drywall"]', s1);
putRow('subdocs', 'u_dry', { items: [{ id: 'dX', type: 'license', fileRef: 'u/u_dry/bb-lic.pdf', fileName: 'lic.pdf', licNumber: 'E-10', licTrades: ['electrical'], expirationDate: '2020-01-01' }] }, { user_id: 'u_dry' });
const s1b = await sp(tDry, { action: 'save', key: 'users', upsert: [Object.assign({}, me('u_dry'), { trades: ['Drywall', 'Electrical'] })] });
ok('D2 …with an EXPIRED license on file: still refused', s1b.code === 400 && s1b.b.code === 'license_required', s1b);
putRow('subdocs', 'u_dry', { items: [{ id: 'dX', type: 'license', fileRef: 'u/u_dry/bb-lic.pdf', fileName: 'lic.pdf', licNumber: 'E-10', licTrades: ['electrical'], expirationDate: '2099-01-01' }] }, { user_id: 'u_dry' });
const s2 = await sp(tDry, { action: 'save', key: 'users', upsert: [Object.assign({}, me('u_dry'), { trades: ['Drywall', 'Electrical'] })] });
ok('D3 …with a current license on file: saved', s2.code === 200 && me('u_dry').trades.indexOf('Electrical') > -1, s2);
const s3 = await sp(tOld, { action: 'save', key: 'users', upsert: [Object.assign({}, me('u_old'), { phone: '901-555-0999' })] });
ok('D4 a sub who already had Electrical (no license) edits the phone: saved (nothing refused, no trade removed)', s3.code === 200 && me('u_old').phone === '901-555-0999' && JSON.stringify(me('u_old').trades) === '["Electrical"]', s3);
const s4 = await sp(tOld, { action: 'save', key: 'users', upsert: [Object.assign({}, me('u_old'), { trades: ['Electrical', 'Plumbing — general (service & repair)'] })] });
ok('D5 …and may add general plumbing (no license needed)', s4.code === 200, s4);

/* ── E. staff ── */
H.resetCloud();
H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }]);
H.cset('vendors', [
  { id: 'V-EL', isSub: true, name: 'Sample Spark Co', email: 'spark@sample-spark.test', trade: 'Electrical' },
  { id: 'V-EL2', isSub: true, name: 'Sample Licensed Spark', email: 'okspark@sample-spark2.test', trade: 'Electrical', files: [{ id: 'f1', kind: 'license', ref: 'sb:crm-files/x.pdf', name: 'lic.pdf', exp: '2099-01-01' }] },
  { id: 'V-EL3', isSub: true, name: 'Sample Expired Spark', email: 'oldspark@sample-spark3.test', trade: 'Electrical, Drywall', files: [{ id: 'f2', kind: 'license', ref: 'sb:crm-files/y.pdf', name: 'lic.pdf', exp: '2021-01-01' }] },
  { id: 'V-PL', isSub: true, name: 'Sample Old Plumber', email: 'plumb@sample-pl.test', trade: 'Plumbing' }]);
F.sp._photoshare.fresh();   /* the CRM lists are cached 30 s (sections A–D read them empty): read the ones just seeded */
const tOwn = tokOf(OWN);
putRow('jobs', 'j_el', { id: 'j_el', title: 'Demo electrical job', status: 'open', visibility: 'private', draft: false, tradesSought: ['Electrical'] }, { job_id: 'j_el' });
putRow('jobs', 'j_mix', { id: 'j_mix', title: 'Demo drywall + electrical', status: 'open', visibility: 'private', draft: false, tradesSought: ['Drywall'] }, { job_id: 'j_mix' });
const hub = async (tok, method, q, body) => { const r = await F.hub.handler({ httpMethod: method, headers: { authorization: 'Bearer ' + tok, origin: 'https://app.local' }, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : undefined }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const g = await hub(tOwn, 'GET', { subs: '1', job: 'j_el' });
const row = e => (g.b.subs || []).find(x => x.email === e) || {};
ok('E1 the invite picker: "⚠ License needed: Electrical" on a CRM sub with no license file and on one whose license expired; not on the licensed one; an old plain Plumbing sub has none',
  g.code === 200 && JSON.stringify(row('spark@sample-spark.test').licNeeded) === '["electrical"]' && row('spark@sample-spark.test').licNeededText === 'Electrical' && JSON.stringify(row('oldspark@sample-spark3.test').licNeeded) === '["electrical"]' && !row('okspark@sample-spark2.test').licNeeded && !row('plumb@sample-pl.test').licNeeded, (g.b.subs || []).map(x => [x.email, x.licNeeded]));
ok('E2 bid-site accounts: the papers on the bid site count (licensed u_lic none; u_old no license → needed)', !row('lic@sample-volt.test').licNeeded && JSON.stringify(row('old@sample-volt.test').licNeeded) === '["electrical"]', [row('lic@sample-volt.test'), row('old@sample-volt.test')].map(x => [x.email, x.licNeeded]));
SENT.length = 0;
const all = await hub(tOwn, 'POST', null, { op: 'invite', jobId: 'j_el', all: true, trades: ['electrical'] });
const invTo = (j) => rowsOf('invites').filter(r => r.data && r.data.jobId === j && !r.data.archivedAt).map(r => r.data.email);
const iv = invTo('j_el');
ok('E3 "Invite all" electrical: the licensed subs are invited; the ones with no / an expired license are NOT (and it says who)',
  all.code === 200 && iv.indexOf('okspark@sample-spark2.test') > -1 && iv.indexOf('lic@sample-volt.test') > -1 && iv.indexOf('spark@sample-spark.test') < 0 && iv.indexOf('oldspark@sample-spark3.test') < 0 && iv.indexOf('old@sample-volt.test') < 0
  && (all.b.licSkipped || []).some(x => x.email === 'spark@sample-spark.test') && /no license on file/.test(all.b.licSkippedMsg || ''), { all: all.b, iv });
const mixAll = await hub(tOwn, 'POST', null, { op: 'invite', jobId: 'j_mix', all: true, trades: ['drywall'] });
ok('E4 …but a drywall job still invites the expired-license sub for drywall (only the licensed trade is held back)', mixAll.code === 200 && invTo('j_mix').indexOf('oldspark@sample-spark3.test') > -1, invTo('j_mix'));
const man = await hub(tOwn, 'POST', null, { op: 'invite', jobId: 'j_el', emails: ['spark@sample-spark.test'] });
ok('E5 a hand-picked invite of the unlicensed sub: invited, with the "⚠ License needed" warning', man.code === 200 && invTo('j_el').indexOf('spark@sample-spark.test') > -1 && (man.b.licWarn || []).some(x => x.email === 'spark@sample-spark.test') && /License needed/.test(man.b.licWarnMsg || ''), man.b);
ok('E6 nothing was e-mailed or texted about licenses (data-entry / PORTAL_MAIL_OFF harness: no send at all)', SENT.length === 0, SENT);
const cs = await sp(tOwn, { action: 'crm-subs' });
const csr = e => (cs.b.subs || []).find(x => x.email === e) || {};
ok('E7 the bid site\'s Invite subs list (crm-subs): the same chip data', cs.code === 200 && JSON.stringify(csr('spark@sample-spark.test').licNeeded) === '["electrical"]' && !csr('okspark@sample-spark2.test').licNeeded, cs.code);
putRow('jobs', 'j_el2', { id: 'j_el2', title: 'Demo electrical two', status: 'open', visibility: 'private', draft: false, tradesSought: ['Electrical'] }, { job_id: 'j_el2' });
const bulk = await sp(tOwn, { action: 'invite-send', jobId: 'j_el2', emails: ['spark@sample-spark.test', 'okspark@sample-spark2.test'], skipDnu: true });
const one = await sp(tOwn, { action: 'invite-send', jobId: 'j_el2', emails: ['oldspark@sample-spark3.test'] });
ok('E8 the bid site\'s invite-send: a bulk / group send skips the unlicensed one (says so); one typed by hand goes with the warning',
  bulk.code === 200 && (bulk.b.licSkipped || []).some(x => x.email === 'spark@sample-spark.test') && (bulk.b.invites || []).some(x => x.email === 'okspark@sample-spark2.test') && !(bulk.b.invites || []).some(x => x.email === 'spark@sample-spark.test')
  && one.code === 200 && (one.b.invites || []).some(x => x.email === 'oldspark@sample-spark3.test') && /License needed/.test(one.b.licWarnMsg || ''), [bulk.b, one.b]);

/* ── F. the deny reason ── */
const SD = require(FN + '/_lib/signupdeny.js');
ok('F1 ✕ Deny → "License": the e-mail says upload the license file + number in My Documents → License, for Electrical / HVAC / new-construction Plumbing (EN / ES)',
  /My Documents → License/.test(SD.REASONS.license.fixEn) && /Electrical, HVAC and new-construction Plumbing/.test(SD.REASONS.license.fixEn) && /Mis Documentos → Licencia/.test(SD.REASONS.license.fixEs) && SD.REASONS.license.paper === 'license');
const sf = fs.readFileSync(path.join(BUILD, 'subportal-app/src/SignupFix.jsx'), 'utf8');
ok('F2 the bid site\'s fix banner: the License reason has 📷 Upload it → My Documents (license)', /license:[^\n]*paper: 'license'/.test(sf.replace(/\n\s+fix/g, ' fix')) && /state contractor license/.test(sf));

/* ── G. the pages ── */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tradelic-'));
const src0 = path.join(tmp, 'index.html');
/* later patches changed the page too, so it is no longer "that old branch + this patch": the committed page itself is checked */
fs.copyFileSync(path.join(BUILD, 'index.html'), src0);
const o1 = execFileSync('python3', [path.join(BUILD, 'tools/patch_TRADELIC.py'), src0]).toString();
const patched = fs.readFileSync(src0, 'utf8'), live = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
ok('G1 index.html carries the patch: a re-run says "already patched" and changes nothing', /already patched/.test(o1) && patched === live, o1);
const blk = fs.readFileSync(path.join(BUILD, 'tools/tradelic_block.html'), 'utf8');
ok('G2 the CRM block: no alert() / confirm(), no navy', !/\balert\(|\bconfirm\(/.test(blk) && !/navy|#140665|#1e1b4b/i.test(blk));
const html = fs.readFileSync(path.join(BUILD, 'subportal/index.html'), 'utf8'), bm = /assets\/(index-[A-Za-z0-9_-]+\.js)/.exec(html);
const bundle = bm ? fs.readFileSync(path.join(BUILD, 'subportal/assets', bm[1]), 'utf8') : '';
ok('G3 the bid site bundle is rebuilt with the license step (data-lic-box, signup-lic-upload, Spanish words) and the old bundles are kept',
  /data-lic-box/.test(bundle) && /signup-lic-upload/.test(bundle) && /Licencia \(necesaria/.test(bundle) && /Plumbing — new construction/.test(bundle) && fs.readdirSync(path.join(BUILD, 'subportal/assets')).filter(f => /^index-.*\.js$/.test(f)).length > 50, bm && bm[1]);
fs.rmSync(tmp, { recursive: true, force: true });

const failed = R.filter(x => !x).length;
console.log((failed ? 'FAILED ' : 'ALL PASS ') + (R.length - failed) + '/' + R.length);
process.exit(failed ? 1 : 0);
