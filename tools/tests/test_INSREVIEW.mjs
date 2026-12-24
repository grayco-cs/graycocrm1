// test_INSREVIEW.mjs <build-dir> — patch INSREVIEW: the owner's decisions on the insurance & claims review (12/13).
//   Server (node, mocks only — nothing leaves the machine):
//     · _lib/autoappr.js: SERIES_AUTO is an explicit allowlist (adjuster_followup only); seriesMaySend needs a PERSON-approved first card;
//     · field-auto.js runCloseout: the first follow-up is an Approvals card (kind adjuster_followup, PM); nothing is e-mailed before it is
//       approved; after a person approved it, follow-up 2 goes by itself 7 days later; an adjuster reply or a phase change stops the series;
//       an auto-approved first card never starts a series;
//     · _lib/claimfile.js + claim-inbox.js fileOnClaim: a matched claims@ e-mail is filed on the claim on the server (same ids as the CRM,
//       idempotent, the claim's updatedAt untouched, a deleted claim skipped);
//     · the patch is idempotent (second run: "already patched"); the page copy of SERIES_AUTO equals the server's.
//   Page (offline harness, made-up data): status change → an approval card by itself; a note / photo → nothing until "Send to carrier";
//     "Send to carrier" → a PM card; a supplement → PM only; a claim paper → portal e-sign request (refId <paper>_<claim>) + "Print
//     instead"; the carrier tag says the homeowner sees it; the margin line says 40 % / alert 30 %; no dialogs, no page errors.
// Usage: NODE_PATH=/opt/node22/lib/node_modules node tools/tests/test_INSREVIEW.mjs <dir with index.html>   (INSREVIEW_SHOTS=<dir>)
import { crmReady } from './lib/crmready.mjs';   // the CRM loads a second time after a first sign-in on a slow computer
import fs from 'fs'; import path from 'path'; import os from 'os'; import { createRequire } from 'module'; import { pathToFileURL, fileURLToPath } from 'url'; import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const BUILD = path.resolve(process.argv[2] || ROOT);
let pass = 0, fail = 0; const ok = (m, c, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 700) : '')); } };
const FN = p => path.join(ROOT, 'netlify', 'functions', p);

/* ═══ 1. autoappr.js: the one series exception ═══ */
const AA = require(FN('_lib/autoappr.js'));
/* patch MONEYREVIEW (owner 12/14, Review 6 decision 5): + payment_reminder (the first past-due reminder per invoice is approved, later steps go) */
ok('SERIES_AUTO is an explicit allowlist with exactly two kinds: adjuster_followup, payment_reminder (MONEYREVIEW)', JSON.stringify(Object.keys(AA.SERIES_AUTO)) === '["adjuster_followup","payment_reminder"]' && Object.isFrozen(AA.SERIES_AUTO));
const person = { kind: 'adjuster_followup', status: 'sent', approvals: [{ step: 'pm', by: 'Demo PM', email: 'pm@grayco-cs.com', role: 'staff' }] };
ok('seriesMaySend: a first card a person approved and sent → yes', AA.seriesMaySend('adjuster_followup', person) === true);
ok('… waiting / rejected → no', !AA.seriesMaySend('adjuster_followup', Object.assign({}, person, { status: 'waiting' })) && !AA.seriesMaySend('adjuster_followup', Object.assign({}, person, { status: 'rejected' })));
ok('… auto-approved (24 h rule or an auto rule) → no', !AA.seriesMaySend('adjuster_followup', Object.assign({}, person, { autoApproved: { at: 'x' } })) && !AA.seriesMaySend('adjuster_followup', Object.assign({}, person, { approvals: [{ by: 'Auto-approved after 24 h (no answer)', role: 'auto', auto: true }] })));
ok('… any other kind (estimate follow-up, anniversary, sign doc) → no — not a general loophole', ['estimate_followup', 'anniversary', 'sign_doc'].every(k => !AA.seriesMaySend(k, Object.assign({}, person, { kind: k }))));
ok('… the first card must be of the same kind', !AA.seriesMaySend('adjuster_followup', Object.assign({}, person, { kind: 'payment_reminder' })));
ok('an adjuster card still never goes by itself after 24 h (customer-facing)', AA.excluded({ kind: 'adjuster_followup', status: 'waiting', meta: { audience: 'customer' }, to: 'adj@carrier.test', channel: 'email' }, AA.cfgOf({})) === 'customer');

/* ═══ 2. field-auto runCloseout (mocked database) ═══ */
process.env.SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test-only';
const portal = require(FN('portal.js')), C = portal._core, FAm = require(FN('field-auto.js')), T = FAm._test;
const KV = {}; let AQ = [];
const lists = { gc_field_auto: [], gc_ins_closeout: [] };
const DAY = 864e5, T0 = Date.parse('2027-02-10T15:00:00Z');   /* 9 AM Central */
let NOW = T0;
const pkt = new Date(T0 - 8 * DAY).toISOString();
const claimRec = () => ({ id: 'CLX', projectId: 'P1', claimNumber: 'D-9', insured: 'Demo Lane', address: '10 Demo Ln', phase: 'Supplement', phaseHistory: [{ id: 'h1', phase: 'Supplement', at: new Date(T0 - 20 * DAY).toISOString() }],
  adjuster: { email: 'adj@carrier.test' }, closeout: { supp: { state: 'none' }, dep: { requestedAt: pkt, sentAt: pkt } } });   /* patch INSEND: the series is for the depreciation; a supplement has its own card (test_INSEND_fn) */
let CLAIMS = [claimRec()], INBOX = [];
C.crmData = async () => ({ gc_claims: CLAIMS, projects: [{ id: 'P1', name: 'Demo Lane', pm: 'Demo PM' }], users: [{ name: 'Demo PM', email: 'pm@grayco-cs.com' }] });
C.kvRead = async keys => ({ gc_integration_outbox: [], gc_claim_inbox: INBOX });
C.kvListRead = async key => key === C.AQ_KEY ? { list: AQ, at: 'x' } : { list: (lists[key] || []).slice(), at: 'x' };
C.kvListUpdate = async (key, fn) => { const m = fn(JSON.parse(JSON.stringify(lists[key] || []))); if (!m || !m.list) return { ok: true, unchanged: true }; lists[key] = m.list; return { ok: true }; };
C.replyToFor = () => 'pm@grayco-cs.com';
const MAILS = [], QUEUED = [];
T.D.now = () => NOW;
T.D.mail = async o => { MAILS.push(o); return { ok: true }; };
T.D.queue = async o => { QUEUED.push(o); AQ.push(Object.assign({ status: 'waiting', approvals: [] }, o)); return true; };
T.D.aqList = async () => AQ;
let r = await T.runCloseout({ force: true });
ok('follow-up 1 is an ✅ Approvals card (kind adjuster_followup, the PM, to the adjuster) — nothing e-mailed', QUEUED.length === 1 && QUEUED[0].kind === 'adjuster_followup' && QUEUED[0].pm && QUEUED[0].pm.name === 'Demo PM' && QUEUED[0].to === 'adj@carrier.test' && MAILS.length === 0 && r.queued === 1, { r, q: QUEUED.map(q => q.kind) });
ok('… the card says only the first one needs approval', /Only this first follow-up needs approval/.test(QUEUED[0].meta.note) && QUEUED[0].meta.audience === 'customer');
r = await T.runCloseout({ force: true });
ok('a second run while it waits: no second card, no e-mail', QUEUED.length === 1 && MAILS.length === 0 && r.waiting === 1, r);
/* the PM approves; the approvals list sends it */
AQ[0] = Object.assign({}, AQ[0], { status: 'sent', sentAt: new Date(T0).toISOString(), approvals: [{ step: 'pm', by: 'Demo PM', email: 'pm@grayco-cs.com', role: 'staff' }] });
await T.runCloseout({ force: true });
ok('once approved and sent it is logged as follow-up 1 (approved)', (lists.gc_ins_closeout.find(x => x.id === 'CLX') || {}).dep && lists.gc_ins_closeout.find(x => x.id === 'CLX').dep[0].how === 'approved' && MAILS.length === 0);
NOW = T0 + 3 * DAY; await T.runCloseout({ force: true });
ok('3 days later: nothing (every 7 days)', MAILS.length === 0);
NOW = T0 + 7 * DAY; r = await T.runCloseout({ force: true });
ok('7 days later: follow-up 2 goes by itself (the approved series)', MAILS.length === 1 && /follow-up \(2\)/.test(MAILS[0].subject) && MAILS[0].to[0] === 'adj@carrier.test' && r.dep === 1, { r, s: MAILS.map(m => m.subject) });
INBOX = [{ id: 'IN-1', at: new Date(T0 + 8 * DAY).toISOString(), status: 'applied', match: { claimId: 'CLX' }, from: { email: 'adj@carrier.test' } }];
NOW = T0 + 14 * DAY; r = await T.runCloseout({ force: true });
ok('the adjuster replied → the series stops (no follow-up 3)', MAILS.length === 1 && r.stopped === 1 && /replied/.test(lists.gc_ins_closeout.find(x => x.id === 'CLX').stopped.dep.why), r);
/* a fresh claim: the claim moves → stops; an auto-approved first card never starts a series */
lists.gc_ins_closeout = []; lists.gc_field_auto = []; AQ = []; QUEUED.length = 0; MAILS.length = 0; INBOX = []; NOW = T0;
CLAIMS = [claimRec()]; CLAIMS[0].phaseHistory.push({ id: 'h2', phase: 'Work', at: new Date(T0 - 2 * DAY).toISOString() });
r = await T.runCloseout({ force: true });
ok('the claim moved after the request went out → no card at all, the series is stopped', QUEUED.length === 0 && r.stopped === 1, r);
lists.gc_ins_closeout = []; CLAIMS = [claimRec()]; r = await T.runCloseout({ force: true });
AQ[0] = Object.assign({}, AQ[0], { status: 'sent', sentAt: new Date(T0).toISOString(), autoApproved: { at: 'x' }, approvals: [{ by: 'Auto-approved after 24 h (no answer)', role: 'auto', auto: true }] });
await T.runCloseout({ force: true }); NOW = T0 + 7 * DAY; r = await T.runCloseout({ force: true });
ok('an auto-approved first card never starts the series (no follow-up 2)', MAILS.length === 0 && r.skipped.some(x => /not approved by a person/.test(x.why)), r);
ok('the switch stays OFF by default (adjuster_followups)', require(FN('_lib/automations.js')).ROWS ? require(FN('_lib/automations.js')).ROWS.find(x => x[0] === 'adjuster_followups')[4] === 0 : /\['adjuster_followups', 'cust', 'A', 0, 0,/.test(fs.readFileSync(FN('_lib/automations.js'), 'utf8')));

/* ═══ 3. claims@ mail filed on the claim by the server ═══ */
const CF = require(FN('_lib/claimfile.js'));
const mail = { id: 'IN-abc', status: 'matched', at: '2027-02-10T15:00:00.000Z', match: { claimId: 'CL1', conf: 0.98 }, from: { name: 'Adj', email: 'adj@carrier.test' }, subject: 'Claim D-200 update', text: 'Approved.',
  files: [{ name: 'photo1.jpg', kind: 'photo', ref: 'sb:crm-files/' + 'a'.repeat(64) + '.jpg', type: 'image/jpeg', size: 10 }, { name: 'est.pdf', kind: 'xactimate', ref: 'sb:crm-files/' + 'b'.repeat(64) + '.pdf', type: 'application/pdf', size: 10 }, { name: 'letter.pdf', kind: 'letter', ref: 'sb:crm-files/' + 'c'.repeat(64) + '.pdf' }],
  facts: { approved_amount: 5000, payment_amount: 2500, check_number: '77', summary: 'Approved' } };
const cl0 = [{ id: 'CL1', projectId: 'P1', updatedAt: '2027-01-01T00:00:00.000Z', notes: [], docs: [] }, { id: 'CL2', deleted: true }];
const f1 = CF.fileMail(cl0, mail), c1 = f1.list[0];
ok('server filing: the journal entry N-<mail id> (internal, from the adjuster)', f1.changed && c1.notes.length === 1 && c1.notes[0].id === 'N-IN-abc' && c1.notes[0].internal === true && /Claim D-200 update/.test(c1.notes[0].text));
ok('… the photo + letter on the claim (D-<id>-0, D-<id>-2); the Xactimate PDF is left for the CRM\'s importer', c1.docs.map(d => d.id + ':' + d.kind).join() === 'D-IN-abc-0:photos,D-IN-abc-2:letter' && c1.photoCount === 1);
ok('… one-tap suggestions with the CRM\'s ids (no money field changed)', c1.suggestions.map(g => g.id).join() === 'S-IN-abc-pay,S-IN-abc-appr' && c1.carrierApproved === undefined && !c1.payments);
ok('… the claim\'s updatedAt is untouched (a person\'s newer edit always wins the merge)', c1.updatedAt === '2027-01-01T00:00:00.000Z');
const f2 = CF.fileMail(f1.list, mail);
ok('… idempotent: the second time changes nothing', f2.changed === false && JSON.stringify(f2.list) === JSON.stringify(f1.list));
ok('… a deleted claim / an unmatched mail is skipped', CF.fileMail(cl0, Object.assign({}, mail, { match: { claimId: 'CL2' } })).changed === false && CF.fileMail(cl0, Object.assign({}, mail, { status: 'to-match' })).changed === false);
/* fileOnClaim through claim-inbox.js with an in-memory gc_kv */
{
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
  const rows = { gc_claims: { value: cl0, updated_at: '2027-01-01T00:00:00Z' } }; let puts = 0;
  const realFetch = global.fetch;
  const FILE = (await import('fs')).readFileSync(new URL('./fixtures/xactin/files/15_photo_report.pdf', import.meta.url));   /* patch XACTIN: the server opens the mail's files, so the storage answers */
  global.fetch = async (u, o) => { const url = new URL(u); if (/\/storage\//.test(url.pathname)) return { ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => new Uint8Array(FILE).buffer }; const key = decodeURIComponent((url.searchParams.get('key') || '').replace(/^eq\./, ''));
    if (!o || !o.method || o.method === 'GET') { const r0 = rows[key]; return { ok: true, json: async () => r0 ? [{ value: r0.value, updated_at: r0.updated_at }] : [] }; }
    const b = JSON.parse(o.body), k = b.key || key, at = url.searchParams.get('updated_at'); if (at && at !== 'eq.' + (rows[k] || {}).updated_at) return { ok: true, status: 200, json: async () => [] };   /* patch CLAIMSMAIL: the write is a compare-and-set now */
    rows[k] = { value: b.value, updated_at: b.updated_at || new Date().toISOString() + (puts + 1) }; puts++; return { ok: true, status: 200, json: async () => [rows[k]] }; };
  const CI = require(FN('claim-inbox.js'));
  const a = await CI._test.fileOnClaim(mail), first = puts, b = await CI._test.fileOnClaim(mail);
  global.fetch = realFetch;
  ok('claim-inbox fileOnClaim: the mail and what the file says are on the claim after the first call, the second call writes nothing', a.ok && a.claimId === 'CL1' && b.ok && b.already && first <= 2 && puts === first && rows.gc_claims.value[0].notes.length === new Set(rows.gc_claims.value[0].notes.map(n => n.id)).size && rows.gc_claims.value[0].notes[0].id === 'N-IN-abc', { a, b, puts });
}

/* ═══ 4. the patch: idempotent; page copy = server ═══ */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'insrev-')); fs.copyFileSync(path.join(BUILD, 'index.html'), path.join(tmp, 'index.html'));
  const out = execFileSync('python3', [path.join(ROOT, 'tools', 'patch_INSREVIEW.py'), path.join(tmp, 'index.html')]).toString();
  ok('patch_INSREVIEW.py on the built index.html: "already patched"', /already patched/.test(out), out);
  fs.rmSync(tmp, { recursive: true, force: true });
  const html = fs.readFileSync(path.join(BUILD, 'index.html'), 'utf8');
  const m = /var SERIES_AUTO = Object\.freeze\((\{[^\n]*?\})\);/.exec(html);
  ok('index.html AUTOAPPROVE copy carries the same SERIES_AUTO allowlist', !!m && JSON.stringify(Object.keys(eval('(' + m[1] + ')'))) === JSON.stringify(Object.keys(AA.SERIES_AUTO)) && eval('(' + m[1] + ')').adjuster_followup === AA.SERIES_AUTO.adjuster_followup);
  const srvRow = /\['adjuster_followups'[^\n]*\],/.exec(fs.readFileSync(FN('_lib/automations.js'), 'utf8'))[0];
  ok('index.html copy of the adjuster_followups switch row = _lib/automations.js (word for word)', html.indexOf(srvRow) >= 0);
}

/* ═══ 5. the page ═══ */
const SP = '/tmp/claude-0/s/056645135592/scratchpad';
const HARNESS = process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_N.mjs';
const SHOT = process.env.INSREVIEW_SHOTS || '';
if (SHOT) { process.env.GC_DSF = '2'; fs.mkdirSync(SHOT, { recursive: true }); }
const H = await import(pathToFileURL(HARNESS).href);
const { computer, signIn, sleep, cset, cget, resetCloud, waitFor, onFn } = H;
resetCloud();
const now = new Date().toISOString(), d2 = new Date(Date.now() - 2 * DAY).toISOString();
cset('users', [{ id: 'u1', name: 'Wesley Johnson', email: 'wjohnson@grayco-cs.com', role: 'Admin', payType: 'owner', active: true }, { id: 'u5', name: 'Demo PM', email: 'pm@grayco-cs.com', role: 'Project Manager', active: true }]);
cset('projects', [{ id: 'P1', name: 'Demo Lane roof + interior', client: 'Demo Lane', status: 'active', type: 'Insurance Claim', isInsurance: true, pm: 'Demo PM', address: '10 Demo Ln, Memphis, TN', updatedAt: now }]);
cset('gc_claims', [{ id: 'CL1', projectId: 'P1', title: 'Demo Lane roof + interior', phase: 'Estimate written', scope: 'reconstruction', jobType: 'storm', carrier: 'Demo Mutual', claimNumber: 'D-200', insured: 'Demo Lane', createdAt: d2, updatedAt: now,
  adjuster: { name: 'Demo Adjuster', email: 'adj@carrier.test' }, estimates: [{ id: 'E1', version: 1, kind: 'original', side: 'carrier', label: 'Original estimate', totals: { rcv: 20000, acv: 16000, dep: 4000 }, lines: [] }] }]);
cset('gc_integration_settings', { programs: { email: { on: true } } });
const SIGN = [];
onFn('portal-sign', ({ body }) => { SIGN.push(body); return { ok: true, id: 'SR' + SIGN.length, queued: true }; });
const errs = []; let A;
try {
  A = await computer('wjohnson@grayco-cs.com', { build: BUILD });
  A.page().on('pageerror', e => errs.push(String(e.message).slice(0, 200)));
  await signIn(A, 'wjohnson@grayco-cs.com', 15000); await crmReady(A);
  await waitFor(A, () => !!window._gcClaims && window._gcClaims.list().length >= 1 && !!window._gcPortalESign, null, 60000);
  await sleep(3000);
  await A.ev(() => { let n = 0; window._gcStoreFile = (f, o) => Promise.resolve({ ref: 'sb:crm-files/' + String(++n).padStart(64, 'a') + '.pdf', name: f.name }); });
  const ob = () => A.ev(() => window._gcClaims.outbox().map(x => ({ kind: x.kind, refId: x.refId, status: x.status, needs: x.needs, program: x.program })));
  /* status change → a card by itself */
  await A.ev(() => window._gcClaims.move('CL1', 'Submitted to carrier')); await sleep(300);
  let o = await ob();
  ok('page: a status change is prepared by itself (an approval card)', o.some(x => x.kind === 'phase' && x.status === 'approval'), o);
  /* note / photo → nothing until "Send to carrier" */
  const nid = await A.ev(() => window._gcClaims.note('CL1', 'Met the adjuster on site.').then(n => n.id)); await sleep(200);
  await A.ev(() => window._gcClaims.doc('CL1', { kind: 'photos', name: 'roof1.jpg', ref: 'sb:crm-files/x.jpg' })); await sleep(200);
  o = await ob();
  ok('page: a note and a photo are NOT prepared by themselves (no hourly photo batch)', !o.some(x => x.kind === 'note' || x.kind === 'photos'), o);
  /* drying report no longer by itself; supplement → PM only; invoice → PM then owner */
  await A.ev(() => window._gcClaims.ext.enqueue(window._gcClaims.get('CL1'), 'supplement', 'SUPDOC1', 'Supplement request: 2 items', null, { only: ['email'], manual: true, what: 'Supplement request', item: { to: 'adj@carrier.test' } }));
  await A.ev(() => window._gcClaims.doc('CL1', { kind: 'invoice', name: 'Final invoice.pdf', ref: 'sb:crm-files/i.pdf' })); await sleep(300);
  o = await ob();
  ok('page: a supplement request needs the PM only (owner step removed)', o.some(x => x.kind === 'supplement' && JSON.stringify(x.needs) === '["pm"]'), o);
  ok('page: an invoice is still prepared by itself (PM, then owner)', o.some(x => x.kind === 'doc' && JSON.stringify(x.needs) === '["pm","owner"]'), o);
  /* the claim page */
  const open = (tab) => A.ev(t => { const X = window._gcClaims.open({ claimId: 'CL1' }); if (X && X.S) { X.S.easy = false; X.S.screen = 'claim'; X.S.tab = t; X.render(true); } }, tab);
  await open('notes'); await sleep(600);
  const act = await A.ev(n => ({ save: !!document.querySelector('.gcbb [data-a="notesend"]'), row: !!document.querySelector('.gcbb [data-note="' + n + '"] [data-a="notesendid"]') }), nid);
  ok('page: the note composer has "✉ Save + send to carrier" and the saved note has "✉ Send to carrier"', act.save && act.row, act);
  if (SHOT) { await A.page().setViewportSize({ width: 1440, height: 900 }); await sleep(300); await A.page().screenshot({ path: SHOT + '/desk_notes.png' }); }
  await A.ev(n => document.querySelector('.gcbb [data-note="' + n + '"] [data-a="notesendid"]').click(), nid); await sleep(500);
  o = await ob();
  ok('page: tapping "✉ Send to carrier" prepares the note for the PM', o.some(x => x.kind === 'note' && x.refId === nid && JSON.stringify(x.needs) === '["pm"]'), o);
  await open('photos'); await sleep(500);
  const ph = await A.ev(() => { const b = document.querySelector('.gcbb [data-a="photosend"]'); return b ? b.innerText : ''; });
  ok('page: the photos tab offers "✉ Send 1 new photo to the carrier"', /Send 1 new photo to the carrier/.test(ph), ph);
  await A.ev(() => document.querySelector('.gcbb [data-a="photosend"]').click()); await sleep(500);
  o = await ob();
  ok('page: … tapping it prepares one photo card (PM)', o.filter(x => x.kind === 'photos').length === 1 && /^PHM-/.test(o.find(x => x.kind === 'photos').refId), o);
  if (SHOT) await A.page().screenshot({ path: SHOT + '/desk_photos.png' });
  await open('overview'); await sleep(500);
  const ov = await A.ev(() => (document.querySelector('.gcbb') || {}).innerText || '');
  ok('page: the claim page says the homeowner sees their insurance company\'s name', /The homeowner sees their insurance company’s name in the portal/.test(ov) && !/Carrier never shown/.test(ov));
  ok('page: the margin line says 40 % target, alert under 30 %', /40 % target margin/.test(ov) && /alert under 30 %/.test(ov), (ov.match(/Insurance job:[^\n]*/) || [''])[0]);
  if (SHOT) await A.page().screenshot({ path: SHOT + '/desk_overview.png' });
  await open('papers'); await sleep(500);
  const pp = await A.ev(() => ({ send: document.querySelectorAll('.gcbb [data-a="paper"]').length, print: document.querySelectorAll('.gcbb [data-a="paperprint"]').length, text: (document.querySelector('.gcbb') || {}).innerText || '' }));
  ok('page: each claim paper has "✍ Send to sign in the portal" + "🖨 Print instead"', pp.send >= 4 && pp.print === pp.send && /Approvals for the claim’s PM/.test(pp.text), { send: pp.send, print: pp.print });
  if (SHOT) await A.page().screenshot({ path: SHOT + '/desk_papers.png' });
  await A.ev(() => document.querySelector('.gcbb [data-a="paper"][data-v="coc"]').click());
  await waitFor(A, () => !!(window._gcClaims.get('CL1').docs || []).find(d => d.kind === 'coc' && d.esign), null, 15000);
  const sg = SIGN[SIGN.length - 1] || {};
  ok('page: certificate of completion → the portal signing request (refId coc_CL1, the PDF attached, on the job)', sg.action === 'request' && sg.refId === 'coc_CL1' && sg.projectId === 'P1' && /^sb:crm-files\//.test(sg.docRef || '') && /Certificate of completion/.test(sg.title || ''), sg);
  await A.ev(() => document.querySelector('.gcbb [data-a="paperprint"][data-v="dtp"]').click()); await sleep(1500);
  const pr = await A.ev(() => (window._gcClaims.get('CL1').docs || []).filter(d => d.kind === 'dtp').map(d => ({ printed: !!d.printed, esign: !!d.esign })));
  ok('page: "🖨 Print instead" makes the PDF only (no signing request)', pr.length === 1 && pr[0].printed && !pr[0].esign && SIGN.length === 1, { pr, n: SIGN.length });
  if (SHOT) {
    await A.page().screenshot({ path: SHOT + '/desk_papers_sent.png' });
    await A.page().setViewportSize({ width: 390, height: 844 }); await sleep(500); await A.page().screenshot({ path: SHOT + '/phone_papers.png' });
    await open('overview'); await sleep(500); await A.page().screenshot({ path: SHOT + '/phone_overview.png' });
    await open('notes'); await sleep(500); await A.page().screenshot({ path: SHOT + '/phone_notes.png' });
  }
  ok('page: no alert / confirm / prompt', !A.dialogs.length, A.dialogs);
  ok('page: no page errors', !errs.length && !A.errs.length, errs.concat(A.errs).slice(0, 5));
} catch (e) { ok('page run finished', false, String(e && e.stack || e).slice(0, 600)); }
finally { try { if (A) await A.close(); } catch (e) {} }
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
