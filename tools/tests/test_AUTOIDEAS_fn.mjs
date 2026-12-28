/* patch AUTOIDEAS — server / rules tests (fake clock): node tools/tests/test_AUTOIDEAS_fn.mjs [build-dir]
   The owner's ideas of 12/4 (revised the same day). Made-up people, jobs, subs and amounts only; nothing leaves this computer.
   A. 📋 My day: shows only for a PM role, 6–9 AM Central (admin hours), weekdays, once a day; the list (appointments today, estimates
      unsigned 3+ days, overdue draws, jobs with no photos in 7 days); an empty list → nothing; no amounts in it.
   B. sub paper expiry: 30 / 15 days → a portal notice only (nothing sent); 7 days → ONE text (no cell / STOP → one e-mail), only when no
      new paper was uploaded; once each; weekdays only; archived / merged subs skipped; an upload (or a newer date) stops it all.
   D. cash forecast: contracts (green jobs) only — a bid's invoice and estimates never count; owner / admin roles only; never logged.
   E. the photo chip is a nudge: it never blocks (no close rule anywhere).
   + the My day hours setting (autoideas.js): anyone reads, only an admin saves. + the ⚡ Automations rows (default ON, page = server). */
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FN = path.join(ROOT, 'netlify/functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-key-test', CUST_QUIET_OFF: '1', CRM_URL: 'https://crm.test' });
delete process.env.RESEND_API_KEY; delete process.env.OWNER_EMAILS;
const LOGS = []; const _log = console.log; console.log = console.error = console.warn = console.info = (...a) => { LOGS.push(a.map(String).join(' ')); };
const out = (...a) => process.stdout.write(a.join(' ') + '\n');
const R = []; const ok = (n, c, i) => { R.push(!!c); out((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 700) : '')); };
globalThis.fetch = async () => ({ ok: false, status: 599, json: async () => ({}), text: async () => '' });   /* nothing real is reached */

const AI = require(path.join(FN, '_lib/autoideas.js'));
/* Central times as UTC (December: CST = UTC-6) */
const C = (ymd, h, m) => Date.parse(ymd + 'T' + String(h + 6).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0') + ':00Z');
const FRI = '2026-12-04', SAT = '2026-12-05', SUN = '2026-12-06', MON = '2026-12-07';
const day = (base, n) => AI.addDays(base, n);

/* ═══ A ═══ */
{
  const S = (t, cfg, last, pm) => AI.showMorning(t, cfg, last, pm).show;
  ok('A1 a PM at 6:00, 7:30 and 8:59 AM on a Friday → the card', S(C(FRI, 6), {}, '', true) && S(C(FRI, 7, 30), {}, '', true) && S(C(FRI, 8, 59), {}, '', true));
  ok('A2 5:59 AM, 9:00 AM, 2 PM → no card (the CRM opens as usual)', !S(C(FRI, 5, 59), {}, '', true) && !S(C(FRI, 9), {}, '', true) && !S(C(FRI, 14), {}, '', true));
  ok('A3 Saturday / Sunday 7 AM → no card; Monday 7 AM → the card', !S(C(SAT, 7), {}, '', true) && !S(C(SUN, 7), {}, '', true) && S(C(MON, 7), {}, '', true));
  ok('A4 once a day: shown today already → no; tomorrow → yes', !S(C(FRI, 8), {}, FRI, true) && S(C(MON, 8), {}, FRI, true));
  ok('A5 not a PM role → never (roles, not names)', !S(C(FRI, 7), {}, '', false) && AI.isPmRole('Project Manager') && AI.isPmRole('Assistant PM') && !AI.isPmRole('Office') && !AI.isPmRole('Estimator') && !AI.isPmRole('Crew Lead'));
  ok('A6 the admin hours move the window (7–10: 9:30 yes, 6:30 no); a bad setting falls back to 6–9', S(C(FRI, 9, 30), { from: 7, to: 10 }, '', true) && !S(C(FRI, 6, 30), { from: 7, to: 10 }, '', true) && AI.windowOf({ from: 9, to: 6 }).from === 6 && AI.windowOf(null).to === 9);
  const ME = { email: 'pm.demo@grayco-cs.com', name: 'Pat Demo' };
  const now = C(FRI, 7);
  const data = {
    projects: [
      { id: 'J1', name: 'Demo Roof One', pm: 'Pat Demo', status: 'Active', address: '1 Sample St', contractAmount: 20000, contractSignedAt: day(FRI, -30), startDate: day(FRI, -30) },
      { id: 'J2', name: 'Demo Kitchen', pm: 'pm.demo@grayco-cs.com', status: 'In Progress', contractSignedAt: day(FRI, -20), address: '2 Sample St', startDate: day(FRI, -20) },
      { id: 'J3', name: 'Someone Else Job', pm: 'Other Person', status: 'Active', startDate: day(FRI, -40) },
      { id: 'J4', name: 'Brand New Job', pm: 'Pat Demo', status: 'Active', startDate: day(FRI, -2) },
      { id: 'J5', name: 'Finished Job', pm: 'Pat Demo', status: 'Completed', startDate: day(FRI, -90) }],
    schedule: [
      { id: 'S1', pid: 'J1', date: FRI, time: '09:00', title: 'Site visit' },
      { id: 'S2', pid: 'J3', date: FRI, time: '10:00', title: 'Inspection' },
      { id: 'S3', pid: 'J1', date: day(FRI, 1), title: 'Site visit' },
      { id: 'S4', pid: 'J2', date: FRI, title: 'Drywall', subId: 'SUB1' },
      { id: 'S5', date: FRI, time: '13:00', title: 'Estimate appointment', leadId: 'L1', pm: 'Pat Demo', address: '9 Lead Rd' }],
    estimates: [
      { id: 'E1', pid: 'J2', name: 'Kitchen add-on', status: 'sent', sentAt: day(FRI, -4) },
      { id: 'E2', pid: 'J1', name: 'Too new', status: 'sent', sentAt: day(FRI, -1) },
      { id: 'E3', pid: 'J1', name: 'Signed one', status: 'signed', sentAt: day(FRI, -10) },
      { id: 'E4', pid: 'J3', name: 'Not mine', status: 'sent', sentAt: day(FRI, -9) }],
    invoices: [
      { id: 'I1', number: '1001', pid: 'J1', type: 'client', status: 'sent', total: 5000, dueDate: day(FRI, -5) },
      { id: 'I2', number: '1002', pid: 'J1', type: 'client', status: 'paid', total: 5000, dueDate: day(FRI, -20) },
      { id: 'I3', number: '1003', pid: 'J1', type: 'sub', status: 'sent', total: 900, dueDate: day(FRI, -5) },
      { id: 'I4', number: '1004', pid: 'J3', type: 'client', status: 'sent', total: 700, dueDate: day(FRI, -5) },
      { id: 'I5', number: '1005', pid: 'J2', type: 'client', status: 'draft', total: 800, dueDate: day(FRI, -5) }],
    projectDocs: [{ id: 'D1', pid: 'J2', name: 'roof.jpg', type: 'image/jpeg', uploadedAt: new Date(now - 2 * 864e5).toISOString() }]
  };
  const ccidx = { p: { '9001': [12, Math.floor((now - 10 * 864e5) / 1000), '', 'J1'] } };
  const d = AI.myDay(data, ME, { now, ccidx });
  ok('A7 appointments today on my jobs / with me, by time (not tomorrow\'s, not a sub\'s day, not another PM\'s)', d.appts.map(x => x.id).join() === 'S1,S5', d.appts);
  ok('A8 customers to call about an estimate sent 3 working days ago, on my jobs only (not 1 day, not signed, not another PM\'s)', d.estimates.map(x => x.id).join() === 'E1' && /sent 4 working days ago/.test(d.estimates[0].label), d.estimates);
  ok('A9 overdue draws on my jobs (not paid, not a sub invoice, not a draft, not another PM\'s) — and no amount in the line', d.draws.map(x => x.id).join() === '1001' && !/\$|5,?000/.test(d.draws[0].label), d.draws);
  ok('A10 jobs with no photos in 7 days: J1 (last CompanyCam photo 10 days ago) — not J2 (photo 2 days ago), not a 2-day-old job, not a finished one', d.photos.map(x => x.pid).join() === 'J1' && /No photos in 10 days/.test(d.photos[0].label), d.photos);
  ok('A11 the count adds up', d.count === 5, d.count);
  const empty = AI.myDay({ projects: [{ id: 'X', pm: 'Pat Demo', status: 'Active', startDate: day(FRI, -1) }] }, ME, { now });
  ok('A12 an empty list → count 0 (the page shows nothing)', empty.count === 0, empty);
  const html = fs.readFileSync(path.join(ROOT, 'tools/autoideas_block.js'), 'utf8');
  ok('A13 the page shows it only when the list has something; no text / e-mail send anywhere in A', /if \(!d\.count\) \{ LAST\.why = 'nothing on the list'/.test(html) && !/smsalert|staffText|sendC|resend/i.test(html) && !/sms|text/i.test(fs.readFileSync(path.join(FN, 'autoideas.js'), 'utf8').replace(/Content-Type|text\(\)|context/gi, '')));
}

/* ═══ B ═══ */
{
  const CARE = require(path.join(FN, '_lib/care11.js'));
  const PA = require(path.join(FN, 'portal-access.js'));
  ok('B1 the steps: 30 → p30 · 16 → p30 · 15 → p15 · 8 → p15 (portal only) · 7 → d7 (sends) · 1 → d7 · 0 / late → nothing sent',
    CARE.stageOf(30) === 'p30' && CARE.stageOf(16) === 'p30' && CARE.stageOf(15) === 'p15' && CARE.stageOf(8) === 'p15' && CARE.stageOf(7) === 'd7' && CARE.stageOf(1) === 'd7' && CARE.stageOf(0) === null && CARE.stageOf(-10) === null && CARE.stageOf(31) === null);
  /* the portal notice (real clock: papersOf counts days from now) */
  const DAYR = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const n30 = PA._papers.paperNeeds(PA._papers.subPapersOf({ id: 'P', coi: true, insExp: DAYR(30) }, []));
  const n15 = PA._papers.paperNeeds(PA._papers.subPapersOf({ id: 'P', wc: true, wcExp: DAYR(15) }, []));
  const nUp = PA._papers.paperNeeds(PA._papers.subPapersOf({ id: 'P', coi: true, insExp: DAYR(15) }, [{ kind: 'paper', data: { paper: 'coi' } }]));
  const nNew = PA._papers.paperNeeds(PA._papers.subPapersOf({ id: 'P', coi: true, insExp: DAYR(365) }, []));
  const nW9 = PA._papers.paperNeeds(PA._papers.subPapersOf({ id: 'P', w9: true, w9Exp: DAYR(20) }, []));
  ok('B2 the sub\'s portal: 30 days → "COI expires on <date>" notice (p30); WC at 15 days → p15; a W-9 with a date counts', n30.length === 1 && n30[0].kind === 'paper-expiring' && n30[0].paper === 'coi' && n30[0].stage === 'p30' && n30[0].exp === DAYR(30)
    && n15.length === 1 && n15[0].paper === 'wc' && n15[0].stage === 'p15' && nW9.length === 1 && nW9[0].paper === 'w9', [n30, n15, nW9]);
  ok('B3 … gone once a new paper is uploaded (waiting to be filed) or a newer date is on file', nUp.length === 0 && nNew.length === 0, [nUp, nNew]);
  const app = fs.readFileSync(path.join(ROOT, 'portal-app.js'), 'utf8');
  ok('B4 the portal says "Your {paper} expires on {date} — upload the new one" (English + Spanish)', /nPaperSoon: 'Your \{p\} expires on \{date\} — upload the new one'/.test(app) && /nPaperSoon: 'Su \{p\} vence el \{date\}/.test(app) && /n\.kind === 'paper-expiring'/.test(app));
  /* the run, on a fake clock */
  const T0 = C('2026-12-02', 9, 35);   /* Wednesday 9:35 AM Central */
  const base = '2026-12-02';
  let PH = 10; const S = (id, x) => Object.assign({ id, isSub: true, name: 'Demo Sub ' + id, email: id.toLowerCase() + '@sub.example', phone: '90155501' + String(PH++) }, x);
  let vendors = [
    S('A30', { insExp: day(base, 30) }), S('A15', { wcExp: day(base, 15) }), S('A7', { insExp: day(base, 7) }), S('A5UP', { licenseExp: day(base, 5) }),
    Object.assign(S('ANOCELL', { insExp: day(base, 6) }), { phone: '' }), Object.assign(S('ASTOP', { insExp: day(base, 6) }), { phone: '9015550199' }),
    S('AARCH', { insExp: day(base, 7), archived: true }), S('AMERGED', { insExp: day(base, 7) }), S('AW9', { w9: true, w9Exp: day(base, 4) }), S('AGONE', { insExp: day(base, -3) })];
  const KV = { gc_coi_req_state: {} }, TODOS = [], MAIL = [], TEXTS = [];
  const biPath = require.resolve(path.join(FN, 'bid-inbox.js'));
  require.cache[biPath] = { id: biPath, filename: biPath, loaded: true, exports: { _lib: {
    kvGet: async k => KV[k], kvCas: async (k, fn) => { KV[k] = fn(KV[k]); return { ok: true }; },
    sb: async () => ({ ok: true, json: async () => [{ sub_id: 'A5UP', data: { paper: 'license' }, applied_at: null }] }) } } };   /* A5UP already uploaded a new license (not filed yet) */
  CARE.setCore({ kvRead: async () => ({ vendors, users: [] }), kvListUpdate: async (k, fn) => { const r = fn(TODOS.slice()); if (r && r.list) { TODOS.length = 0; TODOS.push(...r.list); } return { ok: true }; } });
  CARE.setDeps({ link: async (id) => 'https://portal.grayco-cs.com/#t=' + 'T'.repeat(43) + '&go=papers', optouts: async () => ({ '9015550199': 1 }),
    merges: async () => ({ merges: { AMERGED: { mainId: 'A7', at: '2026-11-30' } } }),
    text: async (ph, body) => { TEXTS.push({ ph, body, tag: require(path.join(FN, '_lib/custquiet.js')).tag() }); return { ok: true }; },
    mail: async (to, subj, html) => { MAIL.push({ to, subj, html }); return { ok: true }; } });
  const r1 = await CARE.coiRun(T0);
  const tx = id => TEXTS.filter(t => t.ph === vendors.find(v => v.id === id).phone);
  ok('B5 30 and 15 days out → nothing sent (portal notice only)', !tx('A30').length && !tx('A15').length && !MAIL.some(m => /a30|a15/.test(m.to)), [TEXTS, MAIL.map(m => m.to)]);
  /* owner 12/14 (subnotify paper_expired; care11 fix ea41deba): from 7 days before a paper runs out the sub hears — still ONE message: a text
     to the cell, an e-mail only with no cell / STOP. (This older run is no longer scheduled: B17; the live one is _lib/subauto.js.) */
  ok('B6 7 days out → ONE text with the one-tap upload link, tagged trade (sub send), no e-mail to that sub', tx('A7').length === 1 && /go=papers/.test(tx('A7')[0].body) && tx('A7')[0].tag === 'trade' && !MAIL.some(m => m.to === 'a7@sub.example') && !r1.portalOnly, { t: tx('A7'), r1 });
  ok('B7 a new paper already uploaded → no text (A5UP)', !tx('A5UP').length && r1.waitingFiling === 1, r1);
  ok('B8 no cell → one e-mail instead; a cell that texted STOP → never a text, one e-mail', MAIL.filter(m => m.to === 'anocell@sub.example').length === 1 && !tx('ASTOP').length && MAIL.filter(m => m.to === 'astop@sub.example').length === 1, MAIL.map(m => m.to));
  ok('B9 archived and merged subs are skipped; a paper that already ran out gets nothing more', !tx('AARCH').length && !tx('AMERGED').length && !tx('AGONE').length && !MAIL.some(m => /aarch|amerged|agone/.test(m.to)));
  ok('B10 a W-9 with an expiry date gets its 7-day text too, its To-Do made', tx('AW9').length === 1 && /W-9/.test(tx('AW9')[0].body) && !MAIL.some(m => m.to === 'aw9@sub.example') && TODOS.some(t => /^W9_REQ_AW9_/.test(t.id)), tx('AW9'));
  ok('B11 the 7-day step is logged once per sub / paper / date; a staff To-Do each', Object.keys(KV.gc_coi_req_state.done || {}).length === 4 && TODOS.length === 4 && TODOS.some(t => /^W9_REQ_AW9_/.test(t.id)), [Object.keys(KV.gc_coi_req_state.done || {}), TODOS.map(t => t.id)]);
  const n1 = TEXTS.length + MAIL.length;
  const r2 = await CARE.coiRun(T0 + 3600e3); const r3 = await CARE.coiRun(C('2026-12-04', 9, 35));
  ok('B12 later the same day and two days later → nothing again (once per step)', TEXTS.length + MAIL.length === n1 && r2.sent === 0 && r3.sent === 0 && r2.due === 1 && r2.waitingFiling === 1, [r2, r3]);
  vendors = vendors.map(v => v.id === 'A30' ? Object.assign({}, v, { insExp: day('2026-12-05', 7) }) : v);
  const rSat = await CARE.coiRun(C('2026-12-05', 9, 35)), rSun = await CARE.coiRun(C('2026-12-06', 9, 35));
  ok('B13 Saturday / Sunday → nothing (weekdays only)', rSat.weekend === true && rSun.weekend === true && TEXTS.length + MAIL.length === n1, [rSat, rSun]);
  const rMon = await CARE.coiRun(C('2026-12-07', 9, 35));
  ok('B14 … Monday the 7-day step still goes, once', rMon.due === 1 && rMon.sent === 1 && tx('A30').length === 1, rMon);
  vendors = vendors.map(v => v.id === 'A15' ? Object.assign({}, v, { wcExp: day('2026-12-07', 6) }) : v);
  const KVb = JSON.stringify(KV.gc_coi_req_state);
  vendors = vendors.map(v => v.id === 'A15' ? Object.assign({}, v, { wcExp: '2027-12-01' }) : v);   /* a new WC with a new date was filed */
  const rNew = await CARE.coiRun(C('2026-12-08', 9, 35));
  ok('B15 a new valid paper on file → nothing is sent for it', !tx('A15').length && rNew.sent === 0 && JSON.stringify(KV.gc_coi_req_state) === KVb, rNew);
  const AU = require(path.join(FN, '_lib/automations.js'));
  /* STALE (owner 12/14): coi_requests was replaced by sub_doc_expiry (one system) — OFF by default, says so; sub_doc_expiry is ON */
  ok('B16 ⚡ Automations: coi_requests is the replaced old run (OFF, "replaced"); sub_doc_expiry ON', !AU.BY.coi_requests.defaultOn && AU.BY.coi_requests.effect === 'A' && /replaced/i.test(AU.BY.coi_requests.desc + ' ' + AU.BY.coi_requests.name) && AU.BY.sub_doc_expiry && AU.BY.sub_doc_expiry.defaultOn, AU.BY.coi_requests);
  /* the scheduled function itself must never start the old run (two systems = two messages to a sub) */
  const c11 = fs.readFileSync(path.join(FN, 'care11-scheduled.js'), 'utf8');
  ok('B17 the scheduled job never starts the old run — one reminder system', !/coiRun/.test(c11) && /out\.coi = \{ off: true/.test(c11));
}

/* ═══ D ═══ */
{
  const now = C(FRI, 10);
  const data = {
    projects: [
      { id: 'G1', name: 'Signed Job A', status: 'Active', contractSigned: true, contractAmount: 50000 },
      { id: 'G2', name: 'Signed Job B', status: 'approved', contractAmount: 10000 },
      { id: 'B1', name: 'A Bid Only', status: 'Bidding', contractAmount: 99000 },
      { id: 'E1', name: 'Estimating Job', status: 'Estimating', contractAmount: 77000 },
      { id: 'L1', name: 'Lost Job', status: 'Lost', contractSigned: true, contractAmount: 66000 },
      { id: 'G3', name: 'Done Job', status: 'Completed', contractSigned: true, contractAmount: 8000 }],
    estimates: [{ id: 'X1', pid: 'B1', status: 'sent', totalCharge: 123456 }],
    invoices: [
      { id: 'i1', number: '2001', pid: 'G1', type: 'client', status: 'sent', total: 10000, dueDate: day(FRI, 5) },
      { id: 'i2', number: '2002', pid: 'G1', type: 'client', status: 'sent', total: 15000, paid: 5000, dueDate: day(FRI, -3) },
      { id: 'i3', number: '2003', pid: 'G2', type: 'client', status: 'draft', total: 4000, dueDate: day(FRI, 10) },
      { id: 'i4', number: '2004', pid: 'G2', type: 'client', status: 'sent', total: 2000, dueDate: day(FRI, 30) },
      { id: 'i5', number: '2005', pid: 'B1', type: 'client', status: 'sent', total: 9999, dueDate: day(FRI, 2) },
      { id: 'i6', number: '2006', pid: 'G1', type: 'sub', status: 'sent', total: 3000, dueDate: day(FRI, 2) },
      { id: 'i7', number: '2007', pid: 'G3', type: 'client', status: 'sent', total: 1000, dueDate: day(FRI, -40) },
      { id: 'i8', number: '2008', pid: 'G1', type: 'client', status: 'void', total: 5000, dueDate: day(FRI, 1) }]
  };
  const n0 = LOGS.length;
  const f = AI.cashForecast(data, { now });
  ok('D1 due in the next 14 days: G1 #2001 ($10,000) + G2\'s scheduled draft #2003 ($4,000) — not 30 days out, not a sub bill, not a void one, not a bid\'s invoice',
    f.dueSoon.total === 14000 && f.dueSoon.items.map(x => x.inv).join() === '2001,2003', f.dueSoon);
  ok('D2 past due: #2002 ($10,000 open) and the finished job\'s #2007 ($1,000)', f.pastDue.total === 11000 && f.pastDue.items.map(x => x.inv).sort().join() === '2002,2007', f.pastDue);
  ok('D3 backlog left to bill: G1 50,000 − 25,000 billed = 25,000; G2 10,000 − 2,000 = 8,000 (draft not billed); no bid / estimating / lost / finished job, no estimate',
    f.backlog.total === 33000 && f.backlog.items.map(x => x.pid).join() === 'G1,G2' && f.contracts === 3, f.backlog);
  ok('D4 only owners / admins (roles): Admin, Owner, an owner pay type — not Office, PM, Estimator', AI.isOwnerAdminRole('Admin') && AI.isOwnerAdminRole('Owner') && AI.isOwnerAdminRole('Staff', 'owner') && !AI.isOwnerAdminRole('Office Admin') && !AI.isOwnerAdminRole('Project Manager') && !AI.isOwnerAdminRole('Estimator'));
  ok('D5 no amount is logged anywhere', LOGS.length === n0 && !/console\.(log|warn|info)\([^)]*(total|amount|money)/i.test(fs.readFileSync(path.join(ROOT, 'tools/autoideas_block.js'), 'utf8')));
  const html = fs.readFileSync(path.join(ROOT, 'tools/autoideas_block.js'), 'utf8');
  ok('D6 nothing is e-mailed (no Monday e-mail): the card is drawn in ⚙ Admin only', /_gcAdmAddSection\(\{ id: 'cashfc'/.test(html) && !/resend|staffMail/i.test(html) && !fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8').includes('autoideas'));
}

/* ═══ E ═══ */
{
  const now = C(FRI, 7);
  const idx = AI.photoIndex({ p: { '1': [3, Math.floor((now - 12 * 864e5) / 1000), '', 'P1'] } }, []);
  const c = AI.photoChip({ id: 'P1', status: 'Active', startDate: day(FRI, -60) }, idx, now);
  ok('E1 "📷 No photos in 12 days" on an active job; it never blocks', c && c.label === '📷 No photos in 12 days' && c.blocks === false, c);
  ok('E2 no chip on a finished / lost job or one with a photo this week; "No photos yet" on an old job without any',
    !AI.photoChip({ id: 'P1', status: 'Completed' }, idx, now) && !AI.photoChip({ id: 'P1', status: 'Lost' }, idx, now) && !AI.photoChip({ id: 'P2', status: 'Active', lastPhotoAt: new Date(now - 864e5).toISOString() }, {}, now)
    && AI.photoChip({ id: 'P3', status: 'Active', startDate: day(FRI, -30) }, {}, now).label === '📷 No photos yet');
  const all = ['netlify/functions/_lib/autoideas.js', 'tools/autoideas_block.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  ok('E3 no required-photo list, no close rule, no override anywhere', !/requiredPhotos|photoChecklist|override|preventClose|blockClose\s*[:=]\s*true/i.test(all) && /blocksClose: false/.test(all));
}

/* ═══ the My day hours (autoideas.js) + ⚡ Automations ═══ */
{
  const F = require(path.join(FN, 'autoideas.js'));
  let stored = null, who = null;
  F._D.auth = async () => who; F._D.get = async () => stored; F._D.put = async v => { stored = v; };
  const call = (m, body, q) => F.handler({ httpMethod: m, headers: { origin: 'https://crm.grayco-cs.com' }, queryStringParameters: q || {}, body: body ? JSON.stringify(body) : '' }).then(r => ({ code: r.statusCode, j: JSON.parse(r.body || '{}') }));
  who = { ok: true, email: 'pm.demo@grayco-cs.com', role: 'Project Manager' };
  let r = await call('GET', null, { cfg: '1' });
  ok('H1 any staff reads the hours (default 6–9)', r.code === 200 && r.j.cfg.from === 6 && r.j.cfg.to === 9, r);
  r = await call('POST', { op: 'cfg', from: 7, to: 10 });
  ok('H2 a PM cannot change them (403)', r.code === 403 && stored === null, r);
  who = { ok: true, email: 'admin.demo@grayco-cs.com', role: 'Admin' };
  r = await call('POST', { op: 'cfg', from: 7, to: 10 });
  ok('H3 an admin saves 7–10; a bad window is refused', r.code === 200 && stored.from === 7 && stored.to === 10 && (await call('POST', { op: 'cfg', from: 10, to: 8 })).code === 400, r);
  who = null; r = await call('GET', null, { cfg: '1' });
  ok('H4 not signed in → refused', r.code === 401, r);
  const AU = require(path.join(FN, '_lib/automations.js'));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const rows = ['pm_my_day', 'cash_forecast', 'photo_nudge'];
  ok('H5 ⚡ Automations: pm_my_day / cash_forecast / photo_nudge are staff-only (not customer / sub sends), ON by default, the same row in the page', rows.every(k => AU.BY[k] && AU.BY[k].defaultOn && AU.BY[k].group === 'staff' && /^[BD]$/.test(AU.BY[k].effect))
    && fs.readFileSync(path.join(FN, '_lib/automations.js'), 'utf8').split('\n').filter(l => /^  \['(pm_my_day|cash_forecast|photo_nudge|coi_requests)'/.test(l)).every(l => html.includes(l)));
  ok('H6 the page carries the same rules file (window._gcAutoIdeas)', html.includes(fs.readFileSync(path.join(FN, '_lib/autoideas.js'), 'utf8').trim()));
  const srcAll = ['netlify/functions/_lib/autoideas.js', 'netlify/functions/autoideas.js', 'tools/autoideas_block.js', 'tools/patch_AUTOIDEAS.py'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  ok('H7 no person\'s name and no navy in the new code', !/wesley|nick|wjohnson|ngray|nthomas/i.test(srcAll) && !/#0f2440|#0a1628|#0F1D2F|navy/i.test(srcAll));
}

const pass = R.filter(Boolean).length;
out('AUTOIDEAS_fn ' + pass + '/' + R.length);
process.exit(pass === R.length ? 0 : 1);
