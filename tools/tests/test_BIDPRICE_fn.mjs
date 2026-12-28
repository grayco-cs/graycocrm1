// test_BIDPRICE_fn.mjs <build-dir> — patch BIDPATH BIDPRICE (owner 12/16: "if someone posts PDFs with no price let me be able to edit their price
// … If it's one estimate and 1 price read it in there and put price for me … they sent 4 quotes those need to be categorized by us before accepted
// so a 0 is good and I need to look at all 4 PDFs for alternates"). Offline: the REAL subportal.js / bid-hub.js / _lib/bidprice.js on qaa_world's
// in-memory Supabase (as test_BIDALTS_fn). Made-up people, companies, jobs, PDFs and amounts only.
//   R1 one PDF with ONE total, no price typed → "📄 Read from PDF: $12,500 — check"; ✅ OK; the sub never sees it
//   R2 one PDF with no total → left blank (never a guess)
//   R3 4 PDFs with 4 totals → no price picked, "4 quotes to sort", each file's total as a hint; award / accept refused until sorted;
//      sorted (base / alternate / separate / ignore) → base bid + GrayCo's alternates
//   E  ✏️ Edit price by the job's PM: who / when / old value in the revisions; the sub's own value kept and still all the sub sees; a non-PM refused
import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, TOK, ACC, putRow, rowData } = W;
const BUILD = path.resolve(process.argv[2] || '.'), FN = path.join(BUILD, 'netlify/functions');
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
function textPdf(lines){
  const content = 'BT /F1 12 Tf 72 720 Td ' + lines.map((l, i) => (i ? '0 -16 Td ' : '') + '(' + l.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
  const z = zlib.deflateSync(Buffer.from(content, 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = Buffer.from('%PDF-1.4\n'); const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); const n = i + 1; out = Buffer.concat([out, o === null ? Buffer.concat([Buffer.from(n + ' 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n'), z, Buffer.from('\nendstream\nendobj\n')]) : Buffer.from(n + ' 0 obj\n' + o + '\nendobj\n')]); });
  const x = out.length, xr = 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.concat([out, Buffer.from(xr + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF')]);
}
W.install();
const F = W.fns(BUILD);
const HUB = require(path.join(FN, 'bid-hub.js'));
let ipN = 0; const ip = () => '10.8.' + Math.floor(++ipN / 250) + '.' + (ipN % 250);
const call = async (tok, body) => { const r = await F.sp.handler({ httpMethod: 'POST', headers: { origin: 'https://bids.test', authorization: 'Bearer ' + tok, 'x-nf-client-connection-ip': ip() }, body: JSON.stringify(body) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { code: r.statusCode, b }; };
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', PM = 'pat.pm@grayco-cs.com', OTHER = 'olly.other@grayco-cs.com';
W.H.resetCloud(); W.H.cset('leads', []); W.H.cset('schedule', []);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', active: true }, { id: 'u-pm', name: 'Pat PM', email: PM, role: 'Project Manager', active: true }, { id: 'u-oth', name: 'Olly Other', email: OTHER, role: 'Project Manager', active: true }]);
W.H.cset('projects', []);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: PM, name: 'Pat PM', role: 'staff', profile: 'pm', active: true }, { email: OTHER, name: 'Olly Other', role: 'staff', profile: 'pm', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'x', id: 'auth-st_own' };
const PAPERS = id => putRow('subdocs', id, { items: ['w9', 'insurance_general', 'insurance_workers_comp'].map(k => ({ id: 'd' + k, type: k, fileName: k + '.pdf', fileRef: 'u/' + id + '/' + k + '.pdf', expirationDate: k === 'w9' ? null : DAY(200) })) }, { user_id: id });
const SUBS = {
  ann: { id: 'u_ann', email: 'ann@demodrywall.test', name: 'Ann Board', company: 'Demo Drywall LLC', phone: '9015550111', trades: ['Drywall'] },
  ned: { id: 'u_ned', email: 'ned@demoplumb.test', name: 'Ned Pipe', company: 'Demo Plumbing', phone: '9015550133', trades: ['Plumbing'] },
  four: { id: 'u_four', email: 'fay@demopaint.test', name: 'Fay Volt', company: 'Demo Painting Co', phone: '9015550144', trades: ['Painting'] }
};
Object.values(SUBS).forEach(u => { putRow('users', u.id, Object.assign({ role: 'sub', approved: true, authUserId: 'auth-' + u.id, emailVerifiedAt: ago(500) }, u), { user_id: u.id, email: u.email }); ACC[u.email] = { pw: 'x', id: 'auth-' + u.id }; PAPERS(u.id); });
const BT = 'j_price_demo';
putRow('jobs', BT, { id: BT, title: 'Demo Clinic - Shell', address: '5 Demo Rd, Demo TN', status: 'open', visibility: 'private', draft: false, bidDueDate: DAY(8), grayCoRole: 'sub', tradesSought: 'Drywall, Plumbing, Painting',
  pmName: 'Pat PM', pmEmail: PM, estimatorId: 'st_own', postedAt: ago(200), createdAt: ago(200), plans: [], bidResultsSharing: 'none' }, { job_id: BT });
Object.keys(SUBS).forEach(k => putRow('invites', 'inv_' + k, { id: 'inv_' + k, jobId: BT, email: SUBS[k].email, usedAt: ago(100), usedBy: SUBS[k].id }, { job_id: BT, email: SUBS[k].email }));
const put = (ref, lines) => { const b = textPdf(lines); W.STORE.set('subportal-files/' + ref, b); return { name: ref.split('/').pop(), type: 'application/pdf', size: b.length, fileRef: ref }; };
const d1 = put('u/u_ann/ann-proposal.pdf', ['Demo Drywall LLC - Proposal', 'Hang, tape and finish 12,000 SF', 'Total: $12,500.00', 'Price good 30 days']);
const d2 = put('u/u_ned/ned-scope.pdf', ['Demo Plumbing - scope letter', 'Rough-in and trim per plans', 'Pricing to follow']);
const D4 = [['Quote A - Base building', 'Total: $40,000.00'], ['Quote B - Site lighting', 'Total: $6,500.00'], ['Quote C - Generator option', 'Total: $18,000.00'], ['Quote D - Old revision', 'Total: $41,200.00']].map((l, i) => put('u/u_four/quote-' + 'ABCD'[i] + '.pdf', l));
const AT = tokOf(SUBS.ann.email), NT = tokOf(SUBS.ned.email), FT = tokOf(SUBS.four.email);
const save = (tok, b) => call(tok, { action: 'save', key: 'bids', upsert: [b], del: [] });
const bid = (id, u, docs, x) => Object.assign({ id, jobId: BT, amount: '', scope: '', exclusions: '', notes: '', docs: docs.map((d, i) => Object.assign({ id: id + 'd' + i }, d)), submittedAt: new Date().toISOString() }, x || {});
const WHO_OWN = { ok: true, email: OWN, name: 'Demo Owner', admin: true }, WHO_PM = { ok: true, email: PM, name: 'Pat PM', admin: false }, WHO_OTHER = { ok: true, email: OTHER, name: 'Olly Other', admin: false };

try {
  const s1 = await save(AT, bid('b_ann', SUBS.ann, [d1])), s2 = await save(NT, bid('b_ned', SUBS.ned, [d2])), s3 = await save(FT, bid('b_four', SUBS.four, D4));
  ok('S the three made-up subs send PDF bids with no price typed (all saved)', s1.code === 200 && s2.code === 200 && s3.code === 200, [s1, s2, s3].map(x => x.code + ' ' + JSON.stringify(x.b).slice(0, 120)));
  let L = await HUB._test.subBids(BT); const by = id => L.find(x => x.id === id) || {};
  const a = by('b_ann');
  ok('R1 one PDF, ONE total → the price is read in: $12,500, marked "from PDF — check" (pdf-check), the file named', a.amount === 12500 && a.priceFrom === 'pdf-check' && a.priceFile === 'ann-proposal.pdf' && a.quotesToSort === 0, a);
  const n = by('b_ned');
  ok('R2 one PDF with no total → left blank (no number invented), nothing to sort', n.amount == null && n.priceFrom === '' && n.quotesToSort === 0 && (n.reads || []).length === 1 && n.reads[0].totals.length === 0, n);
  const f = by('b_four');
  ok('R3 4 PDFs with 4 totals → NO price picked (stays $0 / blank), "4 quotes to sort", each file\'s total shown as a hint', f.amount == null && f.quotesToSort === 4 && (f.reads || []).map(r => r.totals[0]).join(',') === '40000,6500,18000,41200', f);
  let aw = await HUB._test.award(WHO_OWN, { jobId: BT, source: 'portal', id: 'b_four', on: true, mail: false });
  ok('R3 🏆 Award is refused with a clear message (no dialog) until the quotes are sorted', aw.code === 409 && /4 quotes on this bid — sort them first/.test(aw.error), aw);
  const acc = await call(tokOf(OWN), { action: 'bid-parts', kind: 'bids', id: 'b_four', accept: true });
  ok('R3 …the bid site\'s Accept too', acc.code === 409 && /sort them first/.test(acc.b.error || ''), acc);
  ok('R3 the 4-quote bid stays out of the low-bid compare (no amount) — Ann\'s $12,500 is the only priced drywall', L.filter(x => x.amount != null).map(x => x.id).join(',') === 'b_ann', L.map(x => [x.id, x.amount]));
  /* ✅ OK on the read price */
  let r; const call2 = (who, body) => require(path.join(FN, 'bid-hub.js'))._bidPrice(who, body);
  r = await call2(WHO_OWN, { jobId: BT, id: 'b_ann', do: 'ok' });
  ok('R1 ✅ OK → "pdf-ok" (checked by Demo Owner), the revision says so', r.ok && r.priceFrom === 'pdf-ok' && r.staffRevisions.slice(-1)[0].what.indexOf('✅ OK') > -1 && r.staffRevisions.slice(-1)[0].by === OWN, r);
  const annSees = (((await call(AT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || []).find(x => x.id === 'b_ann') || {};
  ok('R1 the sub never sees GrayCo\'s read / edit: her bid still shows the price she typed (blank), no staff fields', annSees.amount == null && !('priceRead' in annSees) && !('staffRevisions' in annSees) && !('amountStaff' in annSees) && !('subOriginal' in annSees), annSees);
  /* sort the 4 quotes */
  r = await call2(WHO_OWN, { jobId: BT, id: 'b_four', do: 'sort', picks: [{ i: 0, as: 'base', amount: 40000 }, { i: 1, as: 'alt', name: 'Alt 1 - Site lighting', amount: 6500 }] });
  ok('R3 sorting must cover every quote (4) — refused with a message', r.code === 400 && /Sort every quote \(4\)/.test(r.error), r);
  r = await call2(WHO_OWN, { jobId: BT, id: 'b_four', do: 'sort', picks: [{ i: 0, as: 'base', amount: 40000 }, { i: 1, as: 'alt', name: 'Alt 1 - Site lighting', amount: 6500 }, { i: 2, as: 'separate', name: 'Generator (separate scope)', amount: 18000 }, { i: 3, as: 'ignore' }] });
  L = await HUB._test.subBids(BT); const f2 = L.find(x => x.id === 'b_four') || {};
  ok('R3 sorted: base bid $40,000 (Quote A), GrayCo\'s alternate "Alt 1 - Site lighting" +$6,500, the generator kept as a separate scope, the old revision ignored', r.ok && f2.amount === 40000 && f2.quotesToSort === 0 && f2.priceFrom === 'sorted' && (f2.alternates || []).length === 1 && f2.alternates[0].amount === 6500 && f2.alternates[0].total === 46500 && f2.quoteSort.picks[2].as === 'separate', f2);
  aw = await HUB._test.award(WHO_OWN, { jobId: BT, source: 'portal', id: 'b_four', on: true, mail: false });
  ok('R3 sorted, but we have not won the job: the bid is only selected, nothing is awarded (AWARDWON)', aw.ok === true && aw.awarded === false && aw.selected === true, aw);
  { const j = rowData('jobs/' + BT); j.status = 'Won'; }
  aw = await HUB._test.award(WHO_OWN, { jobId: BT, source: 'portal', id: 'b_four', on: true, mail: false });
  ok('R3 after sorting the award goes through', aw.ok === true && aw.awarded === true, aw);
  { const j = rowData('jobs/' + BT); j.status = 'open'; }   /* open again: the steps below are about a bid that can still change */
  /* ✏️ Edit price */
  r = await call2(WHO_OTHER, { jobId: BT, id: 'b_ned', amount: '9,900' });
  ok('E a PM who is not on this job cannot edit a sub\'s price', r.code === 403, r);
  r = await call2(WHO_PM, { jobId: BT, id: 'b_ned', amount: '9,900', alternates: [{ name: 'Alt - PEX in lieu of copper', sign: 'deduct', amount: '1,100' }] });
  L = await HUB._test.subBids(BT); const n2 = L.find(x => x.id === 'b_ned') || {}; const rv = (n2.staffRevisions || []).slice(-1)[0] || {};
  ok('E this job\'s PM: ✏️ Edit price → base $9,900 + a deduct alternate; who / when / old value in Revisions ("Price set by GrayCo staff from the PDF")', r.ok && n2.amount === 9900 && n2.priceFrom === 'staff' && n2.priceBy === 'Pat PM' && (n2.alternates || [])[0].sign === 'deduct' && rv.by === PM && rv.amount === null && /Price set by GrayCo staff from the PDF/.test(rv.what) && !!rv.at, n2);
  ok('E the sub\'s own submitted value is kept (subOriginal: blank, at their submit time)', n2.subOriginal && n2.subOriginal.amount === null && !!n2.subOriginal.at, n2.subOriginal);
  r = await call2(WHO_PM, { jobId: BT, id: 'b_ned', amount: '10,250' });
  L = await HUB._test.subBids(BT); const n3 = L.find(x => x.id === 'b_ned') || {};
  ok('E a second edit keeps the history: the revision records the old $9,900', n3.amount === 10250 && (n3.staffRevisions || []).slice(-1)[0].amount === 9900, n3.staffRevisions);
  const nedSees = (((await call(NT, { action: 'load', keys: ['bids'] })).b.data || {}).bids || []).find(x => x.id === 'b_ned') || {};
  ok('E the sub sees only what he sent: no price (he left it blank), not GrayCo\'s $10,250, no GrayCo alternates', nedSees.amount == null && !/10250|PEX/.test(JSON.stringify(nedSees)), nedSees);
  const s4 = await save(NT, Object.assign(bid('b_ned', SUBS.ned, [d2]), { notes: 'Added a note' }));
  const raw = rowData('bids/b_ned') || {};
  ok('E the sub edits his note (price still blank) → GrayCo\'s $10,250 stays', s4.code === 200 && raw.amount === 10250 && raw.amountStaff && raw.notes === 'Added a note', { code: s4.code, amount: raw.amount });
  const s5 = await save(NT, Object.assign(bid('b_ned', SUBS.ned, [d2]), { amount: '11,000' }));
  const raw2 = rowData('bids/b_ned') || {};
  ok('E the sub types his own new price → his number is the price; GrayCo\'s edit stays in the revision history', s5.code === 200 && raw2.amount === 11000 && !raw2.amountStaff && (raw2.staffRevisions || []).length >= 2, { amount: raw2.amount });
} catch (e) { ok('run', false, String(e && e.stack || e).slice(0, 1200)); }
const nn = R.filter(Boolean).length; console.log('\nBIDPRICE_fn ' + nn + '/' + R.length); process.exit(nn === R.length ? 0 : 1);
