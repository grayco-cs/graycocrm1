// test_SUPQUOTE.mjs <build-dir> [shot-dir] [--no-browser] — patch SUPQUOTE (owner 12/18, a window maker's printed quote:
// "See this if we were to send it to bids@ it should auto match the job to Belltower cabins cuz it says it in the name dates and address
// can help match too.").
// Offline: the REAL bid-inbox.js (Resend webhook → processEvent, ?supquotes) on qaa_world's in-memory Supabase; the CRM in Chromium for the
// screenshots. Made-up vendor, jobs, people, addresses and prices; mail and texts captured, never sent. Never reads live data.
//   1. A vendor's quote PDF (QUOTE #, Date Entered, "-Job / P.O. #- Bell Tower Cabins", unit cost / units / total lines, subtotal, tax,
//      total, GrayCo's bill-to address, "QUOTED AS DIRECT SHIP TO JOB SITE") → filed on the CRM job "Bell Tower Cabins" with the reason
//      (NOT "Belltower Drive Duplex"); BASE: it lands in Unsorted or as a sub bid.
//   2. GrayCo staff send the paper themselves with "BELLTOWER CABIN" → the same job.
//   3. "Bell Tower" alone with "Bell Tower Lodge" too → a close call: the top 3 to confirm with one click.
//   4. A job nobody has → Unsorted (the supplier list) with suggestions.
//   5. Wrong job? Move it — logged; archive, never purge.
//   6. Not sure it is a vendor's paper → Unsorted bids@ mail with the suggested kind (never a silent guess).
//   7. A sub's labor bid is still a sub bid. No text to anyone; no e-mail for a supplier quote; prices only on the staff path.
import path from 'path'; import fs from 'fs'; import crypto from 'crypto'; import zlib from 'zlib'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ARGV = process.argv.slice(2), NO_BROWSER = ARGV.includes('--no-browser');
const POS = ARGV.filter(a => !a.startsWith('--'));
const BUILD = path.resolve(POS[0] || '.'), SHOTS = POS[1] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const W = await import('./qaa_world.mjs');
const { DB, TOK, putRow } = W;
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 900) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
W.install();
const MAIL = [], SMS = []; const f0 = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.indexOf('api.resend.com') > -1) { if (init && init.body) MAIL.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ id: 'm' + MAIL.length }), text: async () => '{}' }; }
  if (u.indexOf('api.twilio.com') > -1) { SMS.push(String(init && init.body)); return { ok: true, status: 201, headers: { get: () => null }, json: async () => ({ sid: 'SM' }), text: async () => '{}' }; }
  return f0(url, init);
};
Object.assign(process.env, { RESEND_API_KEY: 'test-mail-key', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-test', TWILIO_FROM: '+19015550000', CUST_QUIET_OFF: '1', BIDS_URL: 'https://bids.test' });
['OWNER_EMAILS', 'SUBPORTAL_NOTIFY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'STAFF_EMAILS', 'ANTHROPIC_API_KEY', 'LEADS_FWD_TO'].forEach(k => delete process.env[k]);
const BI = require(path.join(BUILD, 'netlify/functions/bid-inbox.js'));
let SQ = null; try { SQ = require(path.join(BUILD, 'netlify/functions/_lib/supquote.js')); } catch (e) { SQ = null; }
const BRAND = require(path.join(BUILD, 'netlify/functions/_lib/brand.js'));

/* ── a text PDF (what a vendor's quote PDF reads as) ── */
function pdf(lines){
  const esc = t => t.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const z = zlib.deflateSync(Buffer.from('BT /F1 10 Tf 40 760 Td 12 TL\n' + lines.map(l => '(' + esc(l) + ") '").join('\n') + '\nET', 'latin1'));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  offs.push(out.length);
  const head = Buffer.from(out + '5 0 obj\n<< /Length ' + z.length + ' /Filter /FlateDecode >>\nstream\n', 'latin1'), tail0 = '\nendstream\nendobj\n';
  const xref = 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + (head.length + z.length + tail0.length) + '\n%%EOF\n';
  return Buffer.concat([head, z, Buffer.from(tail0 + xref, 'latin1')]);
}
const OWN_ADDR = BRAND.companyAddress();   /* GrayCo's bill-to block, as the vendor printed it */
const quoteLines = (po, no, extra) => ['GrayCo Construction Services', OWN_ADDR, 'Sample Window Works, Inc.', '1200 Sample Industrial Dr', 'Demo City, TN 38000', 'Ph (901) 555-0177',
  'QUOTE # ' + no + '   Date Entered 12/18/26', '-Job / P.O. #- ' + po, 'Batch ID: B-7781',
  'Dimensions  Product Description  Unit Cost  Units  Total',
  '35 1/2 x 47 1/2  Vinyl Single Hung, White, Low-E  $212.40  6  $1,274.40',
  '23 1/2 x 35 1/2  Vinyl Slider, White, Low-E  $168.75  4  $675.00',
  '71 1/2 x 79 1/2  Vinyl Patio Door, White  $905.10  1  $905.10',
  'Subtotal  $' + (extra && extra.sub || '2,854.50'), 'Tax  $278.31', 'Total  $' + (extra && extra.total || '3,132.81'), 'QUOTED AS DIRECT SHIP TO JOB SITE', 'Terms: Net 30'];
const PRICES = ['3,132.81', '3132.81', '2,854.50', '2854.5', '278.31', '1,274.40', '1274.4', '212.4'];

/* ── the CRM (made up) ── */
const OWN = 'demo.owner@grayco-cs.com', PM = 'pat.demopm@grayco-cs.com', OFF = 'olive.demooffice@grayco-cs.com', MKT = 'mia.demomkt@grayco-cs.com';
W.H.ACCOUNTS[OWN] = { id: 'u-owner', name: 'Demo Owner', role: 'admin' };
W.H.resetCloud(); ['schedule', 'leads', 'estimates', 'gc_office_tasks'].forEach(k => W.H.cset(k, []));
/* bids@ takes known senders only (🛡 mail guard): the window vendor and the sub are on the CRM's lists; Demo Builders is too */
W.H.cset('vendors', [{ id: 'V_SWW', name: 'Sample Window Works', email: 'sales@samplewindows.test', type: 'supplier' }, { id: 'V_DB', name: 'Demo Builders', email: 'est@demobuilders.test' }]);
W.H.cset('subs', [{ id: 'S_SD', name: 'Sample Drywall LLC', email: 'sam@sampledrywall.test', trade: 'Drywall', isSub: true }]);
W.H.cset('users', [{ id: 'u-owner', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }, { id: 'u-pm', name: 'Pat Demopm', email: PM, role: 'Project Manager', active: true },
  { id: 'u-off', name: 'Olive Demooffice', email: OFF, role: 'Office', active: true }, { id: 'u-mkt', name: 'Mia Demomkt', email: MKT, role: 'Marketing', active: true }]);
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const PROJECTS = [
  { id: 'P_BTC', name: 'Bell Tower Cabins', client: 'Demo Ridge LLC', address: '410 Ridge Top Rd, Demo City, TN 38000', status: 'active', pm: 'Pat Demopm', autoPO: 'T4410', createdAt: ago(40), updatedAt: ago(2) },
  { id: 'P_BDD', name: 'Belltower Drive Duplex', client: 'Dee Demo', address: '22 Belltower Dr, Demo City, TN 38000', status: 'active', pm: 'Pat Demopm', autoPO: 'T4411', createdAt: ago(30), updatedAt: ago(3) },
  { id: 'P_OAK', name: 'Oak Hollow Kitchen', client: 'Ola Demo', address: '9 Oak Hollow Cv, Demo City, TN 38000', status: 'active', pm: 'Pat Demopm', autoPO: 'T4412', createdAt: ago(20), updatedAt: ago(1) },
  { id: 'P_DONE', name: 'Riverbend Office', client: 'Rio Demo', address: '5 River Bend Rd, Demo City, TN', status: 'complete', pm: 'Pat Demopm', createdAt: ago(400), updatedAt: ago(200) }];
W.H.cset('projects', PROJECTS);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true }, { email: PM, name: 'Pat Demopm', role: 'Project Manager', active: true },
  { email: OFF, name: 'Olive Demooffice', role: 'office', active: true }, { email: MKT, name: 'Mia Demomkt', role: 'marketing', active: true });
putRow('jobs', 'j_btc', { id: 'j_btc', title: 'Bell Tower Cabins', status: 'open', visibility: 'private', draft: false, createdAt: ago(10) }, { job_id: 'j_btc' });
const tokOf = e => { const t = 'tk-' + crypto.randomBytes(4).toString('hex'); TOK[t] = e; return t; };
const T_OWN = tokOf(OWN), T_PM = tokOf(PM), T_MKT = tokOf(MKT), T_SUB = tokOf('sam@sampledrywall.test');
const mailIn = async (from, subject, text, files, mid) => { if (BI._test.resetKvTable) BI._test.resetKvTable();
  const r = await BI._test.processEvent({ type: 'email.received', data: { from, to: ['bids@grayco-cs.com'], subject, text, message_id: mid, headers: [], created_at: new Date().toISOString(),
    attachments: (files || []).map(f => ({ filename: f.name, content_type: 'application/pdf', content: f.buf.toString('base64'), size: f.buf.length })) } }, { inline: true });
  return (r && r.body) || {}; };
const api = async (tok, method, qs, body) => { const r = await BI.handler({ httpMethod: method, headers: Object.assign({ origin: 'https://app.local' }, tok ? { authorization: 'Bearer ' + tok } : {}), queryStringParameters: Object.assign({ supquotes: '1' }, qs || {}), body: body ? JSON.stringify(body) : '' }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, b }; };
const store = () => { const v = (DB.lkv.get('gc_supplier_quotes') || {}).value; return Array.isArray(v) ? v : []; };
const subRows = () => { const v = (DB.lkv.get('gc_sub_bids_email') || {}).value; return Array.isArray(v) ? v : []; };
const todos = () => { let v = W.H.cget('gc_office_tasks'); if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } if (v && !Array.isArray(v) && Array.isArray(v.list)) v = v.list; return Array.isArray(v) ? v : []; };
const cloudText = () => JSON.stringify([...W.H.cloud.values()].map(x => x.value));

try {
  /* ── 0. the name rule ── */
  ok('0 "Bell Tower Cabins" = "BELLTOWER CABIN" (spaces, case, plural) and ≠ "Belltower Drive Duplex"', !!SQ && SQ.nameScore('BELLTOWER CABIN', 'Bell Tower Cabins') === 1 && SQ.nameScore('Bell Tower Cabins', 'Belltower Drive Duplex') < 0.6, SQ && [SQ.nameScore('BELLTOWER CABIN', 'Bell Tower Cabins'), SQ.nameScore('Bell Tower Cabins', 'Belltower Drive Duplex')]);

  /* ── 1. the owner's example: a vendor e-mails its quote PDF to bids@ ── */
  const m0 = MAIL.length;
  const r1 = await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48213', 'Please see the attached quote.\n\nThanks,\nSam Sales\nSample Window Works, Inc.', [{ name: 'Quote Q-48213.pdf', buf: pdf(quoteLines('Bell Tower Cabins', 'Q-48213')) }], '<sq1@demo.test>');
  const x1 = store().find(x => x.quoteNo === 'Q-48213');
  ok('1 BASE FAILS HERE: the vendor quote is a supplier quote (not Unsorted, not a sub bid)', r1.inbox === 'supplier-quote' && !subRows().some(x => /Q-48213/.test(x.subject)), { inbox: r1.inbox, sub: subRows().map(x => x.kind + ':' + x.subject) });
  ok('2 filed on "Bell Tower Cabins" (not "Belltower Drive Duplex") automatically', !!x1 && x1.state === 'filed' && x1.pid === 'P_BTC' && x1.match.how === 'auto', x1 && { state: x1.state, pid: x1.pid, top: x1.top });
  ok('3 the reason is recorded: "PO/Job: Bell Tower Cabins = job name \'Bell Tower Cabins\' · open job"', !!x1 && /PO\/Job: Bell Tower Cabins = job name 'Bell Tower Cabins'/.test(x1.match.why) && /open job/.test(x1.match.why), x1 && x1.match);
  ok('4 what the paper states: vendor, quote #, 2026-12-18, the Job / PO text, 3 lines (🔵 stated), subtotal / tax / total, terms, ship note, adds up', !!x1 && x1.vendor === 'Sample Window Works, Inc' && x1.date === '2026-12-18' && x1.po === 'Bell Tower Cabins' && x1.lines.length === 3 && x1.lines.every(l => l.stated === true)
    && x1.lines[0].unitCost === 212.4 && x1.lines[0].units === 6 && x1.lines[0].total === 1274.4 && x1.subtotal === 2854.5 && x1.tax === 278.31 && x1.total === 3132.81 && x1.terms === 'Net 30' && /DIRECT SHIP TO JOB SITE/.test(x1.shipNote) && x1.check.ok === true && x1.status === 'Quote', x1);
  ok('5 the original PDF is kept (private crm-files) on the row; the bid site job is noted', !!x1 && x1.files.length === 1 && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(x1.files[0].ref) && x1.bidJobId === 'j_btc', x1 && { files: x1.files, bid: x1.bidJobId });
  const tl = todos();
  ok('6 in-CRM notices: the job\'s PM (personal To-Do) and the office (To-Do) — no amount in either', tl.some(t => t.id === 'supq_pm_' + (x1 && x1.id) && (t.assignees || []).includes(PM)) && tl.some(t => t.id === 'supq_' + (x1 && x1.id) && !(t.assignees || []).length) && !PRICES.some(p => JSON.stringify(tl).includes(p)), tl.map(t => t.id));
  ok('7 no text and no e-mail for a supplier quote; the vendor is never contacted', SMS.length === 0 && MAIL.length === m0, { sms: SMS.length, mail: MAIL.slice(m0).map(m => m.to) });
  const again = await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48213', 'Please see the attached quote.', [{ name: 'Quote Q-48213.pdf', buf: pdf(quoteLines('Bell Tower Cabins', 'Q-48213')) }], '<sq1@demo.test>');
  ok('8 the same e-mail again → already (one row)', again.already === true && store().filter(x => x.quoteNo === 'Q-48213').length === 1, again);

  /* ── 1b. a vendor bids@ does not know yet: the mail guard holds it; once an Admin releases it, it files the same way ── */
  const evN = { type: 'email.received', data: { from: 'New Glass Co <quotes@newglass.test>', to: ['bids@grayco-cs.com'], subject: 'Quote Q-48250', text: 'Quote attached.', message_id: '<sq1b@demo.test>', headers: [], created_at: new Date().toISOString(),
    attachments: [{ filename: 'Q-48250.pdf', content_type: 'application/pdf', content: pdf(quoteLines('Bell Tower Cabins', 'Q-48250')).toString('base64'), size: 3000 }] } };
  if (BI._test.resetKvTable) BI._test.resetKvTable();
  const held = ((await BI._test.processEvent(evN, { inline: true })) || {}).body || {};
  if (BI._test.resetKvTable) BI._test.resetKvTable();
  const rel = ((await BI._test.processEvent(evN, { inline: true, mgRelease: true })) || {}).body || {};
  const xN = store().find(x => x.quoteNo === 'Q-48250');
  ok('8b an unknown vendor is held by the 🛡 mail guard first; released → filed on Bell Tower Cabins', !!held.quarantined && rel.inbox === 'supplier-quote' && !!xN && xN.pid === 'P_BTC', { held: held.why, rel: rel.inbox, pid: xN && xN.pid });

  /* ── 2. staff send the paper themselves, "BELLTOWER CABIN" ── */
  const r2 = await mailIn('Demo Owner <' + OWN + '>', 'window quote', 'see this', [{ name: 'BELLTOWER CABIN windows.pdf', buf: pdf(quoteLines('BELLTOWER CABIN', 'Q-48300')) }], '<sq2@demo.test>');
  const x2 = store().find(x => x.quoteNo === 'Q-48300');
  ok('9 "BELLTOWER CABIN" (sent by GrayCo staff) also files on Bell Tower Cabins', r2.inbox === 'supplier-quote' && !!x2 && x2.state === 'filed' && x2.pid === 'P_BTC', { r2, x2: x2 && { state: x2.state, pid: x2.pid, why: x2.match && x2.match.why } });

  /* ── 3. a close call → the top 3, one click ── */
  W.H.cset('projects', PROJECTS.concat([{ id: 'P_LODGE', name: 'Bell Tower Lodge', client: 'Lou Demo', address: '77 Summit Way, Demo City, TN 38000', status: 'active', pm: 'Pat Demopm', createdAt: ago(15), updatedAt: ago(1) }]));
  await sleep(1100);   /* the CRM data cache */
  const r3 = await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48400', 'Attached.', [{ name: 'Q-48400.pdf', buf: pdf(quoteLines('Bell Tower', 'Q-48400')) }], '<sq3@demo.test>');
  const x3 = store().find(x => x.quoteNo === 'Q-48400');
  ok('10 "Bell Tower" with Cabins and Lodge both open → a close call (not filed), the top 3 to confirm', r3.inbox === 'supplier-quote' && !!x3 && x3.state === 'confirm' && !x3.pid && x3.top.length === 3 && ['P_BTC', 'P_LODGE'].every(p => x3.top.slice(0, 2).some(t => t.pid === p)), x3 && { state: x3.state, top: x3.top });
  ok('11 the office has the "which job?" To-Do', todos().some(t => t.id === 'supq_pick_' + (x3 && x3.id) && !t.done), todos().map(t => t.id));
  const c3 = await api(T_PM, 'POST', {}, { op: 'confirm', id: x3 && x3.id, pid: 'P_LODGE' });
  const x3b = store().find(x => x.quoteNo === 'Q-48400');
  ok('12 one click (a PM, by role) → filed on Bell Tower Lodge, "picked by"; the To-Do closes; the PM is told in the CRM', c3.status === 200 && x3b.state === 'filed' && x3b.pid === 'P_LODGE' && x3b.match.how === 'confirmed' && /picked by Pat Demopm/.test(x3b.match.why)
    && todos().some(t => t.id === 'supq_pick_' + x3b.id && t.done) && todos().some(t => t.id === 'supq_pm_' + x3b.id), { c3, m: x3b && x3b.match });

  /* ── 4. no job → Unsorted with suggestions ── */
  const r4 = await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48500', 'Attached.', [{ name: 'Q-48500.pdf', buf: pdf(quoteLines('Riverside Storage Units', 'Q-48500')) }], '<sq4@demo.test>');
  const x4 = store().find(x => x.quoteNo === 'Q-48500');
  ok('13 no CRM job → Unsorted (the supplier list) with suggestions, never filed on a guess', r4.inbox === 'supplier-quote' && !!x4 && x4.state === 'unsorted' && !x4.pid && x4.top.length >= 1 && /no CRM job matches "Riverside Storage Units"/.test(x4.match.why), x4 && { state: x4.state, top: x4.top, why: x4.match.why });

  /* ── 5. Wrong job? Move it ── */
  const mv = await api(T_OWN, 'POST', {}, { op: 'move', id: x1.id, pid: 'P_OAK', why: 'the PM said these are for the kitchen' });
  const x1b = store().find(x => x.id === x1.id);
  ok('14 Move works and is logged (who, from, to, why); the row is on Oak Hollow Kitchen now', mv.status === 200 && x1b.pid === 'P_OAK' && x1b.moves.length === 1 && x1b.moves[0].by === 'Demo Owner' && x1b.moves[0].from.pid === 'P_BTC' && x1b.moves[0].to.pid === 'P_OAK' && /kitchen/.test(x1b.moves[0].why)
    && x1b.log.some(l => l.op === 'move') && x1b.match.how === 'moved', { mv, moves: x1b && x1b.moves });
  const gB = await api(T_OWN, 'GET', { pid: 'P_BTC' }), gO = await api(T_OWN, 'GET', { pid: 'P_OAK' });
  ok('15 the job lists follow the move', gB.status === 200 && !gB.b.items.some(x => x.id === x1.id) && gO.b.items.some(x => x.id === x1.id), { b: gB.b.items && gB.b.items.map(x => x.id), o: gO.b.items && gO.b.items.map(x => x.id) });
  const st = await api(T_OWN, 'POST', {}, { op: 'status', id: x1.id, status: 'Ordered' });
  ok('16 Quote → Ordered (logged)', st.status === 200 && store().find(x => x.id === x1.id).status === 'Ordered' && store().find(x => x.id === x1.id).log.some(l => l.op === 'status'), st);

  /* ── 6. not sure → Unsorted bids@ mail with the suggested kind ── */
  const r6 = await mailIn('Demo Builders <est@demobuilders.test>', 'pricing for Bell Tower Cabins', 'Quote # 5521\nLabor and installation of windows, our bid includes:\nSubtotal $9,800.00\nTax $0.00\nTotal $9,800.00\n', [], '<sq6@demo.test>');
  const u6 = subRows().find(x => /pricing for Bell Tower Cabins/.test(x.subject)), x6 = store().find(x => x.state === 'maybe');
  ok('17 not sure → it waits in Unsorted bids@ mail with "🧾 Looks like a supplier quote" + the supplier list (state maybe) — never a silent guess', r6.inbox === 'unsorted' && r6.suggested === 'supplier_quote' && !!u6 && u6.status === 'unsorted' && u6.suggest && u6.suggest.kind === 'supplier_quote' && !!x6 && !x6.pid
    && !/9,?800/.test(JSON.stringify(u6.suggest)), { r6, u6: u6 && u6.suggest, x6: x6 && x6.state });
  const c6 = await api(T_OFF_OR_OWN(), 'POST', {}, { op: 'confirm', id: x6 && x6.id, pid: 'P_BTC' });
  ok('18 yes, it is → filed; the Unsorted bids@ row is handled (kind supplier_quote)', c6.status === 200 && store().find(x => x.id === x6.id).pid === 'P_BTC' && subRows().find(x => x.id === u6.id).status === 'handled' && subRows().find(x => x.id === u6.id).kind === 'supplier_quote', { c6, row: subRows().find(x => x.id === (u6 && u6.id)) });

  /* ── 7. a sub's labor bid is still a sub bid ── */
  const r7 = await mailIn('Sam Sample <sam@sampledrywall.test>', 'Bell Tower Cabins drywall', 'Our price for the drywall at Bell Tower Cabins is $18,900.\nScope of work: hang, tape and finish.\nExclusions: paint.\n\nThanks,\nSam Sample\nSample Drywall LLC', [], '<sq7@demo.test>');
  ok('19 a sub\'s labor bid still goes to the sub bids (not a supplier quote)', r7.inbox === 'sub-bids' && !store().some(x => /drywall/i.test(x.subject)), r7);

  /* ── 7b. a vendor's quote for a job we are still BIDDING (only on the bid site) keeps the material-quote path, as before ── */
  putRow('jobs', 'j_clinic', { id: 'j_clinic', title: 'Sample Clinic Remodel', status: 'open', visibility: 'private', draft: false, createdAt: ago(5) }, { job_id: 'j_clinic' });
  const r7b = await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48700', 'Attached.', [{ name: 'Q-48700.pdf', buf: pdf(quoteLines('Sample Clinic Remodel', 'Q-48700')) }], '<sq7b@demo.test>');
  ok('19b a quote for a job only on the bid site (being bid) keeps the existing bid-site path (filed on that bid job), no supplier-quote row', r7b.inbox !== 'supplier-quote' && ((r7b.jobId === 'j_clinic') || (r7b.bidDocs && r7b.bidDocs.jobId === 'j_clinic')) && !store().some(x => x.quoteNo === 'Q-48700'), r7b);

  /* ── 8. prices: the staff path only ── */
  const gM = await api(T_MKT, 'GET'), gS = await api(T_SUB, 'GET'), gN = await api('', 'GET'), gP = await api(T_PM, 'GET');
  ok('20 GET ?supquotes: marketing 403 · a sub 403 · signed out 401 · a PM 200', gM.status === 403 && gS.status === 403 && gN.status === 401 && gP.status === 200 && gP.b.items.length >= 4, [gM.status, gS.status, gN.status, gP.status]);
  const mM = await api(T_MKT, 'POST', {}, { op: 'move', id: x1.id, pid: 'P_BTC' });
  ok('21 marketing cannot move one either', mM.status === 403 && store().find(x => x.id === x1.id).pid === 'P_OAK', mM);
  const ct = cloudText(), bid = JSON.stringify(DB.sp_rows);
  ok('22 no price reaches gc_kv (the CRM / customer portal / sub portal data) or the bid site rows', !PRICES.some(p => ct.includes(p)) && !PRICES.some(p => bid.includes(p)), PRICES.filter(p => ct.includes(p) || bid.includes(p)));
  ok('23 no text to anyone, the whole run', SMS.length === 0, SMS.length);
  const ar = await api(T_OWN, 'POST', {}, { op: 'archive', id: x4.id, why: 'duplicate' });
  const gA = await api(T_OWN, 'GET'), gAll = await api(T_OWN, 'GET', { archived: '1' });
  ok('24 archive keeps the row (never purged): out of the list, still there with ?archived=1', ar.status === 200 && store().some(x => x.id === x4.id && x.archived) && !gA.b.items.some(x => x.id === x4.id) && gAll.b.items.some(x => x.id === x4.id), ar);
  const flagX = SQ && SQ.read(quoteLines('Bell Tower Cabins', 'Q-1', { sub: '2,954.50', total: '3,232.81' }).join('\n'));
  ok('25 a subtotal that does not add up is flagged (the paper\'s numbers kept as printed)', !!flagX && flagX.check.ok === false && flagX.subtotal === 2954.5 && /line totals add up to \$2,854\.50/.test(flagX.check.flags[0]), flagX && flagX.check);
} catch (e) { ok('server part ran', false, String(e && e.stack || e).slice(0, 600)); }
function T_OFF_OR_OWN(){ return T_OWN; }

/* ── the CRM in a browser: the job's row with its reason, the confirm card, Move (screenshots) ── */
if (!NO_BROWSER) {
  let A = null;
  try {
    const tokB = tokOf(OWN);
    W.H.onFn('bid-inbox', async ({ body, query, method }) => { const r = await BI.handler({ httpMethod: method, headers: { origin: 'https://app.local', authorization: 'Bearer ' + tokB }, queryStringParameters: query, body: typeof body === 'string' ? body : JSON.stringify(body || {}) }); let b = {}; try { b = JSON.parse(r.body); } catch (e) {} return { status: r.statusCode, body: b }; });
    A = await W.H.computer(OWN, { build: BUILD, deviceScaleFactor: 2, viewport: { width: 1280, height: 900 } });
    await W.H.signIn(A, OWN, 30000);
    const up = await W.H.waitFor(A, () => !!window._gcSupQuote && !!window._crm && (window._crm.projects || []).length >= 4, null, 60000);
    ok('B0 the CRM is up with _gcSupQuote', !!up);
    /* a clean picture: the real card's markup copied onto a plain page layer above the CRM's own pop-ups (the card itself stays live) */
    const shot = async (sel, file, title, closed) => { if (!SHOTS) return; await A.page().setViewportSize({ width: 1280, height: 1500 }); await A.ev(([sel, title, closed]) => { const el = document.querySelector(sel); if (!el) return; const o = document.createElement('div'); o.id = 'zz-shot';
        o.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f1f5f9;overflow:auto;padding:16px;font:14px Inter,Arial,sans-serif;color:#0f172a';
        o.innerHTML = '<div id="zz-shot-in" style="width:820px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px">' + (title ? '<div style="font-weight:800;margin-bottom:6px">' + title + '</div>' : '') + el.outerHTML.replace(/ id="[^"]*"/, '') + '</div>';
        o.querySelectorAll('details').forEach(d => { d.open = !closed; }); document.body.appendChild(o); }, [sel, title || '', !!closed]);
      await sleep(300); const el = await A.page().$('#zz-shot-in'); if (el) await el.screenshot({ path: SHOTS + '/' + file }); await A.ev(() => { const o = document.getElementById('zz-shot'); if (o) o.remove(); }); await A.page().setViewportSize({ width: 1280, height: 900 }); };
    if (up) {
      let onJob = false;
      for (let k = 0; k < 5 && !onJob; k++) { await A.ev(id => { window._gcOpenProject = { id }; window._setView('projects'); window._navToJob(id); }, 'P_BTC'); onJob = !!(await W.H.waitFor(A, () => !!document.getElementById('gc-supq'), null, 8000)); }
      await A.ev(() => { try { if (window._gcJtb && window._gcJtb.open) window._gcJtb.open('#gc-supq'); } catch (e) {} const c = document.getElementById('gc-supq'); if (c) c.open = true; });   /* 🧰 Job tools → its drawer */
      await sleep(600);
      const card = await A.ev(() => { const c = document.getElementById('gc-supq'); if (!c) return null; const r = [...c.querySelectorAll('[data-sq-row]')].find(e => /#Q-48300/.test(e.textContent)); return { rows: c.querySelectorAll('[data-sq-row]').length, why: r ? (r.querySelector('[data-sq-why]') || {}).textContent || '' : '', text: r ? r.innerText : '', vis: c.getClientRects().length > 0 }; });
      ok('B1 the job page shows "🧾 Supplier quotes & orders" with the match reason', !!card && card.rows >= 1 && /Matched by the CRM: PO\/Job: BELLTOWER CABIN = job name 'Bell Tower Cabins'/.test(card.why) && /Total \$3,132\.81/.test(card.text), card);
      ok('B1b the card opens from the 🧰 Job tools row (visible)', !!card && card.vis, card && card.vis);
      if (card && card.vis) { await A.ev(() => { const r = [...document.querySelectorAll('#gc-supq [data-sq-row]')].find(e => /#Q-48300/.test(e.textContent)); if (r) r.setAttribute('data-zz', 'row'); }); await shot('#gc-supq [data-zz="row"]', '1-job-supplier-quote-row.png', 'Bell Tower Cabins → 🧾 Supplier quotes &amp; orders'); }
      /* Move */
      await A.ev(() => { const r = [...document.querySelectorAll('#gc-supq [data-sq-row]')].find(e => /#Q-48300/.test(e.textContent)); const b = r && r.querySelector('[data-sq-move-open]'); if (b) b.click(); });
      const form = await W.H.waitFor(A, () => !!document.querySelector('#gc-supq [data-sq-move] select'), null, 5000);
      ok('B2 "Wrong job? Move it" opens an inline picker (no dialog)', !!form && A.dialogs.length === 0, A.dialogs);
      if (form) {
        await A.ev(() => { const r = document.querySelector('#gc-supq [data-sq-move]'); r.querySelector('select').value = 'P_BDD'; r.querySelector('[data-sq-move-why]').value = 'demo: wrong cabin'; });
        await A.ev(() => { const f = document.querySelector('#gc-supq [data-sq-move]'); const r = f && f.closest('[data-sq-row]'); if (r) { r.setAttribute('data-zz', 'move'); const c = r.querySelector('[data-sq-move-to]'); if (c) [...c.options].forEach(o => { if (o.value === 'P_BDD') o.setAttribute('selected', ''); }); const w = r.querySelector('[data-sq-move-why]'); if (w) w.setAttribute('value', w.value); } });
        await shot('#gc-supq [data-zz="move"]', '3-move.png', 'Wrong job? Move it — pick the job, say why, Move (logged)', true);
        await A.ev(() => document.querySelector('#gc-supq [data-sq-move-go]').click());
        const moved = await (async () => { for (let i = 0; i < 40; i++) { const x = store().find(y => y.quoteNo === 'Q-48300'); if (x && x.pid === 'P_BDD') return x; await sleep(250); } return null; })();
        ok('B3 Move from the job page → the server moved it and logged who / why', !!moved && moved.moves.length === 1 && moved.moves[0].why === 'demo: wrong cabin' && moved.moves[0].by === 'Demo Owner', moved && moved.moves);
      }
      /* the confirm card (Leads → 📨 Sub bids → above Unsorted bids@ mail): a fresh close call */
      await mailIn('Sample Window Works <sales@samplewindows.test>', 'Quote Q-48600', 'Attached.', [{ name: 'Q-48600.pdf', buf: pdf(quoteLines('Bell Tower', 'Q-48600')) }], '<sq8@demo.test>');
      await A.ev(() => { try { if (window._gcJtb && window._gcJtb.close) window._gcJtb.close(); } catch (e) {} const m = document.querySelector('main') || document.body; const d = document.createElement('div'); d.id = 'gcbs-unsorted'; m.prepend(d); window._gcSupQuote.load(true).then(() => window._gcSupQuote.paint(true)); });
      const cc = await W.H.waitFor(A, () => { const b = document.getElementById('gc-supq-confirm'); return b && b.querySelector('[data-sq-pick]') ? { picks: b.querySelectorAll('[data-sq-pick]').length, btns: [...b.querySelectorAll('[data-sq-confirm]')].map(x => x.textContent.slice(0, 40)) } : null; }, null, 10000);
      ok('B4 the "🧾 Supplier quotes — which job?" card shows the close call with its top 3 buttons', !!cc && cc.btns.length >= 3 && cc.btns.some(t => /Bell Tower Cabins/.test(t)) && cc.btns.some(t => /Bell Tower Lodge/.test(t)), cc);
      if (cc) await shot('#gc-supq-confirm', '2-confirm-top3.png', 'Leads → 📨 Sub bids (above Unsorted bids@ mail)');
      if (cc) {
        await A.ev(() => { const p = [...document.querySelectorAll('#gc-supq-confirm [data-sq-pick]')].find(e => /Q-48600|#Q-48600/.test(e.textContent)); const b = p && p.querySelector('[data-sq-confirm="P_BTC"]'); if (b) b.click(); });
        const filed = await (async () => { for (let i = 0; i < 40; i++) { const x = store().find(y => y.quoteNo === 'Q-48600'); if (x && x.state === 'filed') return x; await sleep(250); } return null; })();
        ok('B5 one click on "✓ Bell Tower Cabins" files it', !!filed && filed.pid === 'P_BTC' && filed.match.how === 'confirmed', filed && filed.match);
      }
      ok('B6 no page errors, no alert / confirm / prompt', A.errs.length === 0 && A.dialogs.length === 0, { errs: A.errs.slice(0, 5), dialogs: A.dialogs });
      ok('B7 no text from the browser run either', SMS.length === 0, SMS.length);
    }
  } catch (e) { ok('browser part ran', false, String(e && e.stack || e).slice(0, 600)); }
  try { if (A) await A.close(); } catch (e) {}
}
const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} passed`); process.exit(pass === R.length ? 0 : 1);
