// test_NODUPES_fn.mjs <build-dir> — patch NODUPES (owner 12/17: "We should never have jobs post twice, never duplicates. If there's ever exactly
// duplicate data it should be merged, or flagged if there's still a question and it's coincidence").
// Offline. Made-up people, jobs, numbers (555 phones, sample names); every cloud call is answered by an in-memory gc_kv; nothing live.
//   A  the rules (dupes-core.js): normalizers; exact / likely per kind; money merges only when every amount is the same
//   B  create time (guard): the same invoice twice → one; the same expense imported twice (and e-mail + card CSV) → the job P&L counts it
//      once; the same document twice → one; same name + address but another amount → kept + a card, not a merge
//   C  merge: the older id kept, notes / history / files never lost, newest value per field, archived "merged into" (never deleted);
//      links repointed (payments → invoice, docs / schedule → job)
//   D  the server: the same lead from Google LSA + a missed call → one lead with both touches (website-intake fileLead); an exact copy
//      older than 30 days joins too; photo-project jobs (guardAdd); GrayCo Photos (photoRecAdd: the same photo once)
//   E  cards: the page's pairs → ONE card per pair through portal approvals op 'queue'; 🔗 Merge → an approved dup_merge change;
//      ✋ Not a duplicate → remembered (never asked again, page or sweep); the office may decide it
//   F  the nightly sweep: exact pairs → automatic merges (once), likely → at most 20 cards, the most money first
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BUILD = path.resolve(process.argv[2] || '.');
const FN = path.join(BUILD, 'netlify/functions');
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const NOW = Date.now(), ISO = t => new Date(NOW - t).toISOString(), DAY = 864e5;

/* ── the in-memory cloud (gc_kv) ── */
const cloud = new Map(); let tick = 0;
const res = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => 'application/json' } });
const dv = v => decodeURIComponent(String(v || ''));
globalThis.fetch = async (url, o) => {
  url = String(url); o = o || {}; const m = (o.method || 'GET').toUpperCase();
  if (/api\.resend\.com|api\.twilio\.com|anthropic\.com|googleapis/.test(url)) return res(500, { error: 'offline in tests' });
  const u = new URL(url);
  if (u.pathname === '/rest/v1/gc_kv') {
    const k = u.searchParams.get('key') || '';
    if (m === 'POST') { const b = JSON.parse(o.body); (Array.isArray(b) ? b : [b]).forEach(x => cloud.set(x.key, { key: x.key, value: x.value, updated_at: new Date(NOW + (++tick)).toISOString() })); return res(201, {}); }
    if (m === 'PATCH') { const key = dv(k).replace(/^eq\./, ''), r = cloud.get(key), at = dv(u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return res(200, []); const b = JSON.parse(o.body || '{}'); const nr = { key, value: b.value !== undefined ? b.value : r.value, updated_at: new Date(NOW + (++tick)).toISOString() }; cloud.set(key, nr); return res(200, [nr]); }
    const keys = k.startsWith('in.') ? dv(k.slice(3)).replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')) : [dv(k).replace(/^eq\./, '')];
    return res(200, keys.filter(x => cloud.has(x)).map(x => cloud.get(x)));
  }
  if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return res(404, { code: 'PGRST205', message: 'schema cache' });
  return res(m === 'POST' ? 201 : 200, []);
};
Object.assign(process.env, { SUPABASE_URL: 'https://example-test.supabase.co', SUPABASE_SERVICE_KEY: 'sb_secret_test_only', CUST_QUIET_OFF: '1', SPAM_AI_OFF: '1', SPAM2_FILE_OFF: '1', LEAD_INTAKE_ALERTS: '0', PORTAL_MAIL_OFF: '1' });
const kvSet = (k, v) => cloud.set(k, { key: k, value: typeof v === 'string' ? v : JSON.stringify(v), updated_at: new Date(NOW + (++tick)).toISOString() });
const kvGet = k => { const r = cloud.get(k); if (!r) return null; let v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; };

const G = require(path.join(BUILD, 'dupes-core.js'));

/* ══ A ══ */
console.log('A the rules');
const N = G.norm;
ok(N.name('Oakline Properties, LLC') === 'oakline properties' && N.name('Whitfield, Dana') === 'dana whitfield' && N.name('B & B Roofing Inc.') === 'b and b roofing', 'A1 names: case, punctuation, "&", Inc / LLC, "Last, First"', [N.name('Oakline Properties, LLC'), N.name('Whitfield, Dana'), N.name('B & B Roofing Inc.')]);
ok(N.addrKey('123 North Main Street, Apt 4, Memphis, TN 38104') === N.addrKey('123 n main st #4') && N.addrKey('123 N Main St') !== N.addrKey('125 N Main St') && N.addrKey('TBD') === '', 'A2 addresses USPS style (number, direction, street, suffix, unit)', [N.addrKey('123 North Main Street, Apt 4, Memphis, TN 38104'), N.addrKey('123 n main st #4')]);
ok(N.phone('+1 (901) 555-0142') === '9015550142' && N.email(' Pat@Sample.TEST ') === 'pat@sample.test' && N.cents('$1,234.50') === 123450 && N.day('12/3/2026') === '2026-12-03', 'A3 phones (digits), e-mails (lowercase), amounts (cents), dates (day)');
const INV = { id: 'I1', type: 'client', pid: 'P1', invNum: '1042', amt: 2500, date: '2026-12-01', createdAt: ISO(5 * DAY) };
ok(G.compare('invoice', INV, Object.assign({}, INV, { id: 'I2', amt: '2,500.00', invNum: '#1042' })).outcome === 'exact', 'A4 invoice: same job + number + amount + date → exact');
const lk = G.compare('invoice', INV, Object.assign({}, INV, { id: 'I3', amt: 2600 }));
ok(lk.outcome === 'likely' && lk.differs.includes('amount'), 'A5 invoice: same job + number, another amount → likely (money merges only when every amount is the same)', lk);
ok(G.compare('invoice', INV, Object.assign({}, INV, { id: 'I4', pid: 'P2' })).outcome === 'likely', 'A6 invoice: same number, amount and date on a different job → likely');
const EXP = { id: 'X1', pid: 'P1', date: '2026-12-02', amt: 412.37, vendor: 'Home Depot #6831', card: '**** 4417', memo: 'Lumber for deck', source: 'card csv import', createdAt: ISO(DAY) };
ok(G.compare('expense', EXP, Object.assign({}, EXP, { id: 'X2' })).outcome === 'exact', 'A7 expense: same date + amount + vendor + card last-4 + memo → exact');
ok(G.compare('expense', EXP, Object.assign({}, EXP, { id: 'X3', memo: 'HOME DEPOT 6831 MEMPHIS TN', source: 'receipts@ e-mail' })).outcome === 'exact', 'A8 expense: the same charge by e-mail AND in the card CSV (memo written differently) → exact');
ok(G.compare('expense', EXP, Object.assign({}, EXP, { id: 'X4', pid: 'P2' })).outcome === 'likely', 'A9 expense: same charge on another job → likely, never two job P&Ls by itself');
ok(G.compare('expense', EXP, Object.assign({}, EXP, { id: 'X5', amt: 99 })).outcome === 'none', 'A10 expense: another amount → not a duplicate');
const JOB = { id: 'J1', name: 'Kitchen remodel', client: 'Dana Whitfield', address: '88 Elm Ave, Memphis, TN 38117', status: 'active', contract: 30000, createdAt: ISO(20 * DAY) };
const JOBN = Object.assign({}, JOB); delete JOBN.contract;   /* patch JOBAPART: a job with a contract is never joined by itself */
ok(G.compare('job', JOBN, Object.assign({}, JOBN, { id: 'J2', client: 'Whitfield, Dana', address: '88 Elm Avenue' })).outcome === 'exact' && G.compare('job', JOB, Object.assign({}, JOB, { id: 'J2' })).outcome === 'likely', 'A11 job: same normalized address + same customer → exact; with a contract on it → a card');
const jl = G.compare('job', JOB, Object.assign({}, JOB, { id: 'J3', contract: 34500 }));
ok(jl.outcome === 'likely' && jl.differs.includes('contract amount'), 'A12 job: same name and address but a different amount → likely (a card, not a merge)', jl);
ok(G.compare('job', Object.assign({}, JOB, { status: 'completed' }), Object.assign({}, JOB, { id: 'J4' })).outcome === 'none', 'A13 job: a finished job and a new one at the address = a repeat customer, not a duplicate');
const DOC = { id: 'D1', pid: 'J1', name: 'contract.pdf', sha256: 'ab12cd34', size: 51200, uploadedAt: ISO(DAY) };
ok(G.compare('document', DOC, Object.assign({}, DOC, { id: 'D2', name: 'contract (1).pdf' })).outcome === 'exact' && G.compare('document', DOC, Object.assign({}, DOC, { id: 'D3', pid: 'J9' })).outcome === 'likely', 'A14 document: same hash on the same job → exact; on another job → likely');
ok(G.kindOf('invs', { type: 'sub' }) === 'bill' && G.kindOf('projectDocs', { name: 'roof.JPG' }) === 'photo' && G.kindOf('invs', { type: 'client' }) === 'invoice', 'A15 kinds: sub invoice = bill, an image in the documents = photo');
const BILL = { id: 'B1', type: 'sub', sub: 'Ace Drywall LLC', pid: 'J1', invNum: 'A-77', amt: 1800, recvDate: '2026-12-04', createdAt: ISO(3 * DAY) };
ok(G.compare('bill', BILL, Object.assign({}, BILL, { id: 'B2', sub: 'ACE DRYWALL' })).outcome === 'exact' && G.compare('bill', BILL, Object.assign({}, BILL, { id: 'B3', sub: 'Other Sub' })).outcome === 'none', 'A16 sub bill: same sub + job + number + amount + date → exact; another sub → never');
const PAY = { id: 'PY1', pid: 'J1', invoiceId: 'I1', amt: 2500, date: '2026-12-05', method: 'check', ref: '1001' };
ok(G.compare('payment', PAY, Object.assign({}, PAY, { id: 'PY2' })).outcome === 'exact' && G.compare('payment', PAY, Object.assign({}, PAY, { id: 'PY3', ref: '1002' })).outcome === 'likely', 'A17 payment: same invoice + amount + date + check # → exact; another check # → likely');
const SCH = { id: 'S1', pid: 'J1', date: '2026-12-10', title: 'Drywall hang', crew: 'Crew A' };
ok(G.compare('schedule', SCH, Object.assign({}, SCH, { id: 'S2' })).outcome === 'exact' && G.compare('schedule', SCH, Object.assign({}, SCH, { id: 'S3', crew: 'Crew B' })).outcome === 'none', 'A18 schedule: same job + day + task + crew → exact; two crews on one task are two rows');
ok(G.compare('po', { id: 'PO1', pid: 'J1', supplier: 'Sample Lumber', poNo: 'K101-1', items: [] }, { id: 'PO2', pid: 'J1', supplier: 'Sample Lumber Co', poNo: 'K1011', items: [] }).outcome === 'exact' && G.compare('co', { id: 'C1', pid: 'J1', number: '3', amt: 900 }, { id: 'C2', pid: 'J1', number: '3', amt: 950 }).outcome === 'likely', 'A19 POs and change orders');
ok(G.compare('lead', { id: 'L1', contact: { phone: '901-555-0142' }, status: 'new' }, { id: 'L2', contact: { phone: '(901) 555-0142', name: 'Lee Sample' }, status: 'new' }).outcome === 'exact', 'A20 lead: same phone, no other address / name → exact (one lead)');
ok(G.compare('customer', { id: 'CU1', name: 'Pat Sample', phone: '9015550111', address: '5 Oak Cv' }, { id: 'CU2', name: 'PAT SAMPLE', phone: '901.555.0111', address: '5 Oak Cove' }).outcome === 'exact', 'A21 customer: same name + phone + address → exact');

/* ══ B ══ */
console.log('B create time');
const now = new Date().toISOString();
let g = G.guard('invoice', [INV], [INV, Object.assign({}, INV, { id: 'I9', createdAt: now, notes: 'second copy from the import' })], { listKey: 'invs', by: 'Office Sample' });
ok(g.list.length === 1 && g.list[0].id === 'I1' && g.merged.length === 1 && g.alias.I9 === 'I1' && /second copy/.test(g.list[0].notes), 'B1 the same invoice twice → one invoice (the older id), its note kept', g.list.map(x => x.id));
const pnl = (list, pid) => list.filter(x => x && x.pid === pid && x.status !== 'denied' && !x.archived).reduce((a, x) => a + G.norm.cents(x.amt), 0);
const imp1 = [EXP];
g = G.guard('expense', imp1, imp1.concat([Object.assign({}, EXP, { id: 'X7', createdAt: now })]), { listKey: 'expenses' });
g = G.guard('expense', g.list, g.list.concat([Object.assign({}, EXP, { id: 'X8', memo: 'HOME DEPOT 6831', source: 'receipts@ e-mail', createdAt: now })]), { listKey: 'expenses' });
ok(g.list.length === 1 && pnl(g.list, 'P1') === 41237, 'B2 the same expense imported twice, and e-mailed too → the job P&L counts it once ($412.37)', { n: g.list.length, pnl: pnl(g.list, 'P1') });
const g2 = G.guard('expense', [EXP], [EXP, (({ createdAt, ...r }) => r)(Object.assign({}, EXP, { id: 'X9' /* no creation stamp: may have come from another computer */ }))], { listKey: 'expenses', keepArchived: r => !r.createdAt });
ok(g2.list.length === 2 && g2.list.find(x => x.id === 'X9').archived && g2.list.find(x => x.id === 'X9').mergedInto === 'X1' && pnl(g2.list, 'P1') === 41237, 'B3 a copy with no creation stamp is kept ARCHIVED "merged into" (never deleted) — and still not counted on the P&L');
g = G.guard('document', [DOC], [DOC, Object.assign({}, DOC, { id: 'D5', name: 'contract.pdf', uploadedAt: now })], { listKey: 'projectDocs' });
ok(g.list.length === 1 && g.merged[0].keepId === 'D1', 'B4 the same document uploaded twice → one');
g = G.guard('job', [JOB], [JOB, Object.assign({}, JOB, { id: 'J5', contract: 34500, createdAt: now })], { listKey: 'projects' });
ok(g.list.length === 2 && !g.merged.length && g.likely.length === 1 && /^Possible duplicate job — same customer, address, differs in contract amount/.test(g.likely[0].title), 'B5 same name and address but a different amount → kept, and a "Possible duplicate" card, not a merge', g.likely.map(l => l.title));
g = G.guard('job', [JOB], [JOB, Object.assign({}, JOB, { id: 'J6', contract: 34500, createdAt: now })], { listKey: 'projects', notDup: { [G.pairKey('job', 'J1', 'J6')]: 1 } });
ok(!g.likely.length && g.list.length === 2, 'B6 a pair a person said "Not a duplicate" to is never asked again');
g = G.guard('invoice', [INV], [INV, Object.assign({}, INV, { id: 'I10', createdAt: new Date(NOW - 3600e3).toISOString() })], { listKey: 'invs', fresh: r => Date.now() - Date.parse(r.createdAt) < 180e3 });
ok(g.list.length === 2 && !g.merged.length, 'B7 an older record a sync brings in is not dropped at create time (left to the nightly sweep)');

/* ══ C ══ */
console.log('C merge + links');
const K = { id: 'J1', name: 'Kitchen remodel', client: 'Dana Whitfield', address: '88 Elm Ave', notes: 'Gate code 1234.', activity: [{ id: 'a1', text: 'Called' }], files: [{ id: 'f1', name: 'plan.pdf' }], pm: '', createdAt: ISO(20 * DAY), updatedAt: ISO(10 * DAY) };
const Dp = { id: 'J2', name: 'Kitchen remodel', client: 'Dana Whitfield', address: '88 Elm Ave', notes: 'Dog in the yard.', activity: [{ id: 'a2', text: 'Texted' }, { id: 'a1', text: 'Called' }], files: [{ id: 'f2', name: 'photo.jpg' }], pm: 'PM Sample', phone: '9015550142', createdAt: ISO(2 * DAY), updatedAt: ISO(DAY) };
const mg = G.merge('job', K, Dp, { by: 'Office Sample', why: 'test' });
ok(mg.ok && mg.kept.id === 'J1' && /Gate code/.test(mg.kept.notes) && /Dog in the yard/.test(mg.kept.notes) && mg.kept.activity.length === 2 && mg.kept.files.length === 2, 'C1 a merge never loses notes, history or files (union)', mg.kept);
ok(mg.kept.pm === 'PM Sample' && mg.kept.phone === '9015550142' && mg.kept.mergedFrom[0].id === 'J2' && mg.kept.log.some(l => /Merged duplicate job J2/.test(l.what)), 'C2 the newest value per field / blanks filled; who and what merged it is logged');
ok(mg.archived.archived && mg.archived.mergedInto === 'J1' && mg.archived.archivedWhy === 'merged into J1' && !mg.archived.deleted, 'C3 the other is archived "merged into J1" — never deleted');
ok(!G.merge('invoice', INV, Object.assign({}, INV, { id: 'I3', amt: 2600 })).ok, 'C4 money records never merge when an amount differs');
const lists = { projectPayments: [{ id: 'PY1', invoiceId: 'I9', amt: 2500 }], projectDocs: [{ id: 'D1', pid: 'J2' }], schedule: [{ id: 'S1', pid: 'J2' }], invs: [{ id: 'I1', pid: 'J2' }], leads: [{ id: 'L1', projectId: 'J2' }] };
const rp1 = G.repoint(lists, 'invoice', 'I9', 'I1'), rp2 = G.repoint(lists, 'job', 'J2', 'J1');
ok(rp1.lists.projectPayments[0].invoiceId === 'I1' && rp2.lists.projectDocs[0].pid === 'J1' && rp2.lists.schedule[0].pid === 'J1' && rp2.lists.invs[0].pid === 'J1' && rp2.lists.leads[0].projectId === 'J1', 'C5 links are repointed after a merge: payments → invoice, docs / schedule / invoices / leads → job');

/* ══ D ══ */
console.log('D the server create paths');
const DUP = require(FN + '/_lib/dupes.js');
const WI = require(FN + '/website-intake.js')._lib;
kvSet('projects', []); kvSet('customers', []); kvSet('gc_deleted_projects', []); kvSet('gc_lead_inbox', []);
const lsa = await WI.fileLead({ type: 'estimate', name: 'Morgan Sample', phone: '(901) 555-0177', email: '', address: '', message: 'Roof leak over the kitchen.' },
  { sid: 'lsa-sample-001', customer: null, screened: true, source: 'Google LSA', how: 'a Google LSA message', leadExtra: { leadSource: 'Google LSA', lsaLeadId: 'lsa-test-001' } });
const mc = await WI.fileLead({ type: 'estimate', name: 'Missed caller', phone: '901-555-0177', email: '', address: '', message: 'Missed call, no voicemail.' },
  { sid: 'mc-sample-001', customer: null, screened: true, source: 'Missed call', how: 'a missed call to the GrayCo number', formLabel: 'Missed call' });
let inbox = kvGet('gc_lead_inbox') || [];
const morgan = inbox.filter(x => /555-0177|5550177/.test(JSON.stringify(x.contact || {})));
const tch = ((morgan[0] || {}).leadExtra || {}).touches || [];
ok(lsa.action === 'added' && mc.action === 'merged' && mc.id === lsa.id && morgan.length === 1, 'D1 the same lead from Google LSA + a missed call → one lead', { lsa: lsa.action, mc: mc.action, n: morgan.length });
ok(tch.length === 2 && /LSA/i.test(tch[0].how + tch[0].source) && /Missed call/i.test(tch[1].how + tch[1].source), 'D2 … with both touches (leadExtra.touches: the LSA message, the missed call)', tch);
/* an exact copy older than 30 days (the old repeat window) still joins the OPEN lead */
inbox = kvGet('gc_lead_inbox'); inbox.push({ id: 'LEADIN-old1', title: 'Old lead', status: 'new', contact: { name: 'Rory Sample', phone: '9015550188' }, address: '9 Birch Ln', leadExtra: { receivedAt: ISO(60 * DAY) }, receivedAt: ISO(60 * DAY), notes: [] }); kvSet('gc_lead_inbox', inbox);
const old2 = await WI.fileLead({ type: 'estimate', name: 'Rory Sample', phone: '901 555 0188', email: '', address: '9 Birch Lane', message: 'Still need the fence.' }, { customer: null, screened: true });
const rory = (kvGet('gc_lead_inbox') || []).filter(x => /0188/.test(JSON.stringify(x.contact || {})));
ok(old2.action === 'merged' && old2.id === 'LEADIN-old1' && rory.length === 1 && rory[0].notes.some(n => /Same person again/.test(n)), 'D3 an exact copy of an open lead older than 30 days joins it (one lead, the touch noted)', { a: old2.action, n: rory.length });
const ga = DUP.guardAdd('job', [JOB], [Object.assign({}, JOBN, { id: 'PRJcc_9001', name: 'Kitchen remodel', ccProjectId: '9001', createdAt: now })], { at: now });
ok(!ga.add.length && ga.fold.J1 && ga.fold.J1.ccProjectId === '9001', 'D4 a job made from a photo project that is an exact copy of a live job → not added; its photo-project id goes onto that job');
const portal = require(FN + '/portal.js'); const C = portal._core;
kvSet('gc_photos', [{ id: 'ph1', jobId: 'J1', hash: 'feed01', ref: 'sb:x/1.jpg', at: ISO(DAY) }]);
const pr = await C.photoRecAdd({ id: 'ph2', jobId: 'J1', hash: 'feed01', ref: 'sb:x/2.jpg', at: now });
ok(pr === true && (kvGet('gc_photos') || []).length === 1, 'D5 GrayCo Photos: the same photo (same contents) on the same job is added once (portal upload / texted photo)');
const pr2 = await C.photoRecAdd({ id: 'ph3', jobId: 'J1', hash: 'feed02', ref: 'sb:x/3.jpg', at: now });
ok(pr2 === true && (kvGet('gc_photos') || []).length === 2, 'D6 … and a different photo is added');

/* ══ E ══ */
console.log('E cards');
kvSet('gc_approval_queue', []); kvSet('gc_srv_apply', []); kvSet('gc_dup_notdup', []);
kvSet('projects', [JOB]); kvSet('users', [{ name: 'Office Sample', email: 'office@sample-test.test', role: 'Office Manager' }]);
const ADM = { ok: true, email: 'owner@sample-test.test', name: 'Owner Sample', role: 'Admin', admin: true };
const pairs = [{ kind: 'job', listKey: 'projects', a: { id: 'J1', line: 'Kitchen remodel · Dana Whitfield · 88 Elm Ave', createdAt: JOB.createdAt }, b: { id: 'J5', line: 'Kitchen remodel · $34,500', createdAt: now }, same: ['customer', 'address'], differs: ['contract amount'] }];
const q1 = await C.approvalAction({ op: 'queue', kind: 'dup_review', pairs }, ADM);
let aq = kvGet('gc_approval_queue') || [];
const card = aq.find(x => x.kind === 'dup_review');
ok(q1.status === 200 && q1.out.queued === 1 && card && card.channel === 'crm' && /^Possible duplicate job — same customer, address, differs in contract amount/.test(card.title), 'E1 the page\'s possible duplicate → ONE ✅ Approvals card "Possible duplicate job — same …, differs in …" (staff only, nothing sent)', q1.out);
ok(card && card.meta.apply.op === 'dup_merge' && card.meta.apply.data.keepId === 'J1' && card.meta.apply.data.dupId === 'J5' && card.meta.neverAuto === true, 'E2 🔗 Merge keeps the older record (J1); never auto-approved');
await C.approvalAction({ op: 'queue', kind: 'dup_review', pairs }, ADM);
ok((kvGet('gc_approval_queue') || []).filter(x => x.kind === 'dup_review').length === 1, 'E3 asked again → still one card (fixed id per pair)');
const docs2 = [{ kind: 'document', listKey: 'projectDocs', a: { id: 'D1', pid: 'J1', line: 'Demo form.pdf' }, b: { id: 'D2', pid: 'J2', line: 'Demo form.pdf' }, same: ['file (same contents)'], differs: ['job'] }];
const qd = await C.approvalAction({ op: 'queue', kind: 'dup_review', pairs: docs2 }, ADM);
ok(qd.out.queued === 0 && !(kvGet('gc_approval_queue') || []).some(x => x.meta.dup.kind === 'document'), 'E3b owner 12/21, the screenshot: the same file on two jobs is not a duplicate → no card', qd.out);
const OK4 = require(FN + '/_lib/office-kinds.js');
ok(OK4.isOfficeKind({ kind: 'dup_review' }) && !OK4.isAdminOnly({ kind: 'dup_review' }), 'E4 the office may decide it (by role)');
const rj = await C.approvalAction({ op: 'reject', id: card.id }, ADM);
const nd = kvGet('gc_dup_notdup') || [];
ok(rj.status === 200 && nd.length === 1 && nd[0].pairKey === G.pairKey('job', 'J1', 'J5'), 'E5 ✋ Not a duplicate → remembered for the pair', { st: rj.status, nd });
const q3 = await C.approvalAction({ op: 'queue', kind: 'dup_review', pairs: pairs.map(p => Object.assign({}, p, { a: Object.assign({}, p.a) })) }, ADM);
ok(q3.out.queued === 0 && q3.out.skipped === 1, 'E6 "Not a duplicate" is remembered: the same pair is never carded again', q3.out);
const pairs2 = [{ kind: 'invoice', listKey: 'invs', a: { id: 'I1', line: 'Invoice 1042 · $2,500.00', createdAt: INV.createdAt }, b: { id: 'I3', line: 'Invoice 1042 · $2,600.00', createdAt: now }, same: ['job', 'number'], differs: ['amount'] }];
await C.approvalAction({ op: 'queue', kind: 'dup_review', pairs: pairs2 }, ADM);
const card2 = (kvGet('gc_approval_queue') || []).find(x => x.kind === 'dup_review' && x.meta.dup.kind === 'invoice');
const ap = await C.approvalAction({ op: 'approve', id: card2.id }, ADM);
const sa = kvGet('gc_srv_apply') || [];
ok(ap.status === 200 && sa.some(x => x.op === 'dup_merge' && x.data.keepId === 'I1' && x.data.dupId === 'I3' && x.status === 'approved'), 'E7 🔗 Merge → an approved dup_merge change for the CRM page (the server never writes the record lists)', { st: ap.status, out: ap.out, sa: sa.map(x => x.op) });

/* ══ F ══ */
console.log('F the nightly sweep');
const many = [];
for (let i = 0; i < 25; i++) many.push({ id: 'JA' + i, name: 'Bath ' + i, client: 'Client ' + i, address: (100 + i) + ' Oak St', status: 'active', contract: 1000 * (i + 1), createdAt: ISO(30 * DAY) },
  { id: 'JB' + i, name: 'Bath ' + i, client: 'Client ' + i, address: (100 + i) + ' Oak Street', status: 'active', contract: 1000 * (i + 1) + 50, createdAt: ISO(10 * DAY) });
const fake = { kv: { projects: many.concat([JOBN, Object.assign({}, JOBN, { id: 'J7', createdAt: ISO(DAY) })]), invs: [INV, Object.assign({}, INV, { id: 'I11', createdAt: ISO(DAY) })], expenses: [EXP, Object.assign({}, EXP, { id: 'X12', createdAt: ISO(1000) })], projectDocs: [DOC] },
  aq: [], apply: [], notdup: [{ pairKey: G.pairKey('job', 'JA0', 'JB0') }], log: [] };
DUP.D.core = () => ({ AQ_KEY: 'gc_approval_queue',
  crmData: async () => ({ projects: fake.kv.projects, invs: fake.kv.invs, projectDocs: fake.kv.projectDocs }),
  kvRead: async () => ({ expenses: fake.kv.expenses }),
  kvListRead: async k => ({ list: k === 'gc_dup_notdup' ? fake.notdup : k === 'gc_approval_queue' ? fake.aq : k === 'gc_srv_apply' ? fake.apply : fake.log, at: 'x' }),
  kvListUpdate: async (k, fn) => { const cur = k === 'gc_srv_apply' ? fake.apply : k === 'gc_dup_notdup' ? fake.notdup : fake.log; const m = fn(JSON.parse(JSON.stringify(cur))); if (m && m.list) { if (k === 'gc_srv_apply') fake.apply = m.list; else if (k === 'gc_dup_notdup') fake.notdup = m.list; else fake.log = m.list; } return { ok: true }; },
  queueApproval: async c => { if (fake.aq.some(x => x.id === c.id)) return false; fake.aq.push(c); return true; } });
const r1 = await DUP.run();
ok(r1.merges === 3 && fake.apply.every(x => x.op === 'dup_merge' && x.status === 'approved') && fake.apply.some(x => x.data.keepId === 'J1' && x.data.dupId === 'J7') && fake.apply.some(x => x.data.keepId === 'I1' && x.data.dupId === 'I11') && fake.apply.some(x => x.data.keepId === 'X1' && x.data.dupId === 'X12'), 'F1 exact copies → automatic merges (job, invoice, expense), the older kept', fake.apply.map(x => x.data));
ok(r1.cards === 20 && fake.aq.length === 20 && fake.aq[0].meta.dup.aId === 'JA24' && !fake.aq.some(x => x.meta.dup.aId === 'JA0') && r1.moreCards === 4, 'F2 at most 20 cards a night, the most money first; a "Not a duplicate" pair is skipped', { cards: r1.cards, first: fake.aq[0] && fake.aq[0].meta.dup, more: r1.moreCards });
const r2 = await DUP.run();
ok(r2.merges === 0 && fake.apply.length === 3 && r2.cards === 4 && fake.aq.length === 24, 'F3 the next night: nothing twice (merges once, carded pairs skipped), the rest carded', { m: r2.merges, c: r2.cards });

/* the scripts are wired */
const TOML = fs.readFileSync(path.join(BUILD, 'netlify.toml'), 'utf8');
ok(/\[functions\."dupes-scheduled"\]\s*\n\s*schedule = "37 8 \* \* \*"/.test(TOML) && fs.existsSync(path.join(FN, 'dupes-scheduled.js')), 'F4 the sweep runs once a night (netlify.toml)');
const SRC = ['dupes-core.js', 'nodupes.js', 'netlify/functions/_lib/dupes.js'].map(f => fs.readFileSync(path.join(BUILD, f), 'utf8')).join('\n');
ok(!/\balert\(|\bconfirm\(|\bprompt\(|setInterval\(|#1e3a8a|navy|quickbooks|claude|opus|sonnet|haiku|gpt/i.test(SRC.replace(/no alert \/ confirm \/ prompt/gi, '')), 'F5 no alert / confirm / prompt, no interval timer, no navy, no accounting-product or model names');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
