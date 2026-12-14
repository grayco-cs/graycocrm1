// test_CRMATAPPR.mjs <build-dir> [shot-dir] — patch CRMATAPPR (owner 12/14): no "📥 Sent to CRM (crm@)" panel; every crm@ e-mail is an
// ✅ Approvals card. Made-up people / jobs / subs only (example.test) — nothing live, every store in memory.
//   part 1 (node): the guess ("Looks like: sub invoice for <job> → Sub bills", receipt → Expenses, COI → <sub>'s documents, customer
//          contract → <job> Contracts with docclass-core.js, "Not sure — is this a…" on a torn read, other → pick); the card (title
//          "From <staff> via crm@: …", Admin + Office, kind crm_mail, Medium / High for money, never batchable, the auto rules never
//          take it); take() makes the card; old waiting e-mails get theirs on read (only the missing ones — a card only); Approve /
//          Move to… (record type, job + folder, sub) and Deny-archive resolve the card; the server inbox's Approve / Reject (handler).
//   part 2 (browser): the real CRMINBOX block from index.html + /crmappr-ui.js in a mini ✅ Approvals list — no panel, the cards, the
//          files, Approve, Move to…, Not sure, Deny; no dialogs; desktop 1440 + phone 390 screenshots.
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execSync } from 'child_process';
const require = createRequire(import.meta.url);
const build = path.resolve(process.argv[2] || '.');
const SHOTS = process.argv[3] || '';
if (SHOTS) try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) {}
let pass = 0, fail = 0; const ok = (c, m, info) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ FAIL ' + m + (info !== undefined ? '  ' + JSON.stringify(info).slice(0, 600) : '')); } };
process.env.SUPABASE_SERVICE_KEY = ''; process.env.RESEND_API_KEY = '';

/* patch DOCCLASS is on another branch: when its file is not in this build, load it from that branch into the require cache (the server
   lib requires ../../../docclass-core.js and falls back to the CRM's own readers without it) */
const dcPath = path.join(build, 'docclass-core.js');
let DOCCLASS = fs.existsSync(dcPath) ? 'build' : '';
if (!DOCCLASS) {
  try {
    const src = execSync('git -C ' + JSON.stringify(build) + ' show origin/claude/docclass:docclass-core.js', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const Module = require('module'); const m = new Module(dcPath); m.filename = dcPath; m.paths = Module._nodeModulePaths(build); m._compile(src, dcPath); m.loaded = true; require.cache[dcPath] = m; DOCCLASS = 'branch';
    const rf = Module._resolveFilename; Module._resolveFilename = function(req, parent, ...a){ if (/docclass-core\.js$/.test(req) && path.resolve(path.dirname(parent && parent.filename || build), req) === dcPath) return dcPath; return rf.call(this, req, parent, ...a); };
  } catch (e) { DOCCLASS = ''; }
}
console.log('docclass-core.js: ' + (DOCCLASS || 'not available — the CRM\'s own readers only'));

console.log('part 1 — server');
const CI = require(path.join(build, 'netlify/functions/_lib/crminbox.js'));
const CA = require(path.join(build, 'netlify/functions/_lib/crmappr.js'));
const IB = require(path.join(build, 'netlify/functions/_lib/apprinbox.js'));
const R = require(path.join(build, 'netlify/functions/_lib/apprrisk.js'));
/* the Approvals card list in memory (apprinbox's swappable D) */
const KV = {}; let CARDLIST = [];
Object.assign(IB.D, {
  now: () => Date.parse('2026-12-14T16:00:00Z'),
  kvListRead: async k => k === IB.CARDS ? { list: JSON.parse(JSON.stringify(CARDLIST)), at: 'x' } : { list: [], at: '' },
  kvListUpdate: async (k, f) => { const m = f(JSON.parse(JSON.stringify(CARDLIST))); if (!m || !m.list) return { ok: true, result: m && m.result, unchanged: true }; CARDLIST = m.list; return { ok: true, result: m.result }; },
  audit: async () => {}
});
const store = { get: async k => JSON.parse(JSON.stringify(KV[k] || [])), cas: async (k, f) => { const n = f(JSON.parse(JSON.stringify(KV[k] || []))); if (n !== undefined) KV[k] = n; return { ok: true }; } };
const DATA = {
  projects: [{ id: 'P1', name: 'Maple St Reroof', address: '12 Maple St' }, { id: 'P2', name: 'Oak Ave Siding', address: '40 Oak Ave' }],
  subs: [{ id: 'S1', company: 'Ridgeline Roofing', email: 'office@ridgeline.example.test' }, { id: 'S2', company: 'Bluebird Gutters' }]
};
const GLENN = { email: 'glenn.test@grayco-cs.com', name: 'Glenn Miller' }, JUAN = { email: 'juan.test@grayco-cs.com', name: 'Juan Marquez' };
const f = (name, ref) => ({ name, type: 'application/pdf', size: 84000, ref: ref || 'sb:crm-files/' + name.replace(/\W/g, ''), sha: 'h' + name.replace(/\W/g, '') });
function rec(id, o){ return Object.assign({ id, at: '2026-12-14T15:0' + id.slice(-1) + ':00Z', status: 'open', by: GLENN, from: GLENN, subject: 'x', preview: '', files: [], sug: { cat: 'other' }, match: {}, raw: { text: '' } }, o); }
const items = [
  rec('CRM-a1', { subject: 'Fwd: Invoice 1042 Maple St', from: { email: 'office@ridgeline.example.test', name: 'Ridgeline Roofing' }, files: [f('Ridgeline_Invoice_1042.pdf')], preview: 'Please find invoice 1042 for the Maple St tear-off.',
    sug: { cat: 'invoice', why: 'an invoice from a known sub', alt: ['message'] }, match: { job: { pid: 'P1', name: 'Maple St Reroof', how: 'the address 12 Maple St' }, sub: { id: 'S1', name: 'Ridgeline Roofing', how: 'their e-mail' } } }),
  rec('CRM-a2', { by: JUAN, from: JUAN, subject: 'Home Depot receipt — Oak Ave', files: [f('receipt.jpg')], sug: { cat: 'receipt', why: 'reads like a store receipt' }, match: { job: { pid: 'P2', name: 'Oak Ave Siding', how: 'the address' } } }),
  rec('CRM-a3', { subject: 'Fwd: insurance cert', from: { email: 'office@ridgeline.example.test', name: 'Ridgeline Roofing' }, files: [f('Ridgeline_COI_2027.pdf')], sug: { cat: 'message', why: 'from sub Ridgeline Roofing' }, match: { sub: { id: 'S1', name: 'Ridgeline Roofing', how: 'their e-mail' } } }),
  rec('CRM-a4', { subject: 'Signed proposal Maple', files: [f('GrayCo_Proposal Maple St.pdf')], raw: { text: 'GrayCo Construction Services\nProposal\nProposed scope of work: tear off and reroof\nThe total amount of this proposal\nCustomer signature: ______' }, sug: { cat: 'message', why: 'someone on job Maple St Reroof' }, match: { job: { pid: 'P1', name: 'Maple St Reroof', how: 'the address' } } }),
  rec('CRM-a5', { subject: 'Scope agreement', files: [f('Scope_agreement.pdf')], raw: { text: 'Subcontractor: Bluebird Gutters\nScope for gutters\nCustomer signature: ____\nAccepted by' }, sug: { cat: 'message' }, match: { job: { pid: 'P2', name: 'Oak Ave Siding', how: 'the address' } } }),
  rec('CRM-a6', { subject: 'notes from the walk', preview: 'random thoughts', sug: { cat: 'other', why: 'none of the CRM\'s detectors recognised it' } }),
  rec('CRM-a7', { subject: 'New lead: leak on Elm', sug: { cat: 'lead', why: 'asks about work' } })
];
{
  const g = id => CA.guess(items.find(x => x.id === id), DATA);
  let x = g('CRM-a1'); ok(/^sub invoice from Ridgeline Roofing for Maple St Reroof → Sub bills$/.test(x.look) && x.to.kind === 'cat' && x.to.cat === 'invoice', 'guess: sub invoice for <job> → Sub bills', x);
  x = g('CRM-a2'); ok(x.look === 'receipt for Oak Ave Siding → Expenses' && x.to.cat === 'receipt', 'guess: receipt for <job> → Expenses', x);
  x = g('CRM-a3'); ok(x.look === 'COI for Ridgeline Roofing → Ridgeline Roofing\'s documents' && x.to.kind === 'subdoc' && x.to.subId === 'S1' && x.to.subKind === 'coi', 'guess: COI for <sub> → <sub>\'s documents', x);
  if (DOCCLASS) {
    x = g('CRM-a4'); ok(/customer (proposal \/ )?contract → Maple St Reroof Contracts$/.test(x.look) && x.to.kind === 'jobdoc' && x.to.pid === 'P1' && x.to.folder === 'Contracts', 'guess (docclass): customer contract → <job> Contracts', x);
    x = g('CRM-a5'); ok(x.conflict && x.ask.map(a => a.label).join('|') === 'Customer contract|Sub scope|Other' && !CA.ready(x.to), 'guess (docclass): torn read → "Not sure — is this a: Customer contract / Sub scope / Other", nothing filed until answered', x);
    const t = CA.answer(x, 'sub_scope'); ok(t.kind === 'jobdoc' && t.folder === 'Sub Docs' && t.pid === 'P2', 'the answer "Sub scope" → the job\'s Sub Docs', t);
  } else ok(true, '(docclass-core.js not available — contract checks skipped)');
  x = g('CRM-a6'); ok(/^not sure/.test(x.look) && !CA.ready(x.to), 'guess: unrecognised → "not sure — pick where it goes", Approve needs a place', x);
  x = g('CRM-a7'); ok(x.look === 'lead → Leads' && x.to.cat === 'lead', 'guess: lead → Leads', x);
  /* the card */
  const c1 = CA.cardFor(items[0], CA.guess(items[0], DATA)), c2 = CA.cardFor(items[6], CA.guess(items[6], DATA));
  ok(c1.title === 'From Glenn Miller via crm@: Fwd: Invoice 1042 Maple St' && /^Looks like: sub invoice/.test(c1.sub), 'card: "From <staff> via crm@: <subject>" + "Looks like: …"', c1);
  ok(c1.kind === 'crm_mail' && c1.roles.join() === 'admin,office' && c1.handler === 'crmappr.js' && c1.meta.madeBy.name === 'Glenn Miller', 'card: kind crm_mail, Admin + Office (by role), its handler, "Made by" the staff member');
  ok(c1.risk === 'high' && c2.risk === 'medium', 'card: money (invoice / receipt) is High, the rest Medium');
  const tc1 = IB.toCard({ key: 'card:crm:CRM-a1', title: c1.title, raw: { kind: c1.kind, risk: c1.risk } }, Date.now(), 'admin'), tc2 = IB.toCard({ key: 'card:crm:CRM-a7', title: c2.title, raw: { kind: c2.kind, risk: c2.risk } }, Date.now(), 'admin');
  ok(tc1.risk === 'high' && !tc1.batchable && tc2.risk === 'medium' && !tc2.batchable, 'Approvals risk rules: never in "Approve all low-risk"', [tc1.risk, tc2.risk]);
  ok(IB.ruleFits({ status: 'waiting', kind: 'crm_mail', createdAt: '2026-01-01' }, undefined, Date.now()) === false && R.audience({ kind: 'crm_mail', meta: { audience: 'internal' } }) === 'internal', 'auto-approve: no rule for crm@ by default (and the rules only run on the send queue)');
  ok(/^#apx=crm:CRM-a1$/.test(c1.link), 'card link opens the card in ✅ Approvals', c1.link);
}
/* take(): a new crm@ e-mail → the stored item + its card */
{
  KV[CI.KEY] = []; CARDLIST = [];
  const mail = { id: 'em1', messageId: '<m1@example.test>', from: { email: GLENN.email, name: GLENN.name }, to: [{ email: 'crm@in.grayco-cs.com' }], subject: 'Lead from the yard sign', text: 'Neighbor at 9 Elm wants a quote for a new roof. Interested in an estimate.', files: [], skipped: [], headers: {} };
  let r = null, err = '';
  try { r = await CI.take(mail, { kv: store, storeFile: async () => ({ stored: true, ref: 'sb:x' }), recipients: ['crm@in.grayco-cs.com'], moneyRead: async () => ({ list: [] }), crmData: async () => DATA }); } catch (e) { err = e.message; }
  ok(r && r.added && r.carded && CARDLIST.length === 1 && CARDLIST[0].key === 'card:' + CA.keyOf(r.id) && CARDLIST[0].status === 'waiting', 'take(): the e-mail is stored and becomes ONE ✅ Approvals card (the normal card path)', { r, err, cards: CARDLIST.map(c => c.key) });
  ok(CARDLIST[0] && /^From Glenn Miller via crm@: Lead from the yard sign$/.test(CARDLIST[0].title), 'take(): the card title', CARDLIST[0] && CARDLIST[0].title);
  const r2 = await CI.take(mail, { kv: store, storeFile: async () => ({ stored: true, ref: 'sb:x' }), recipients: [], moneyRead: async () => ({ list: [] }), crmData: async () => DATA });
  ok(r2.already && CARDLIST.length === 1, 'take(): the same e-mail again → no second card');
}
/* old waiting items migrate into cards on read — only the missing ones, nothing else written */
{
  KV[CI.KEY] = JSON.parse(JSON.stringify(items)).concat([rec('CRM-z9', { status: 'filed', subject: 'done already' })]);
  CARDLIST = [{ key: 'card:crm:CRM-a1', kind: 'crm_mail', status: 'waiting', title: 'kept', createdAt: '2026-12-13T00:00:00Z' }];
  const before = JSON.stringify(KV[CI.KEY]);
  const sm = await CI.summary({ kv: store, crmData: async () => DATA });
  ok(CARDLIST.length === items.length && CARDLIST.find(c => c.key === 'card:crm:CRM-a1').title === 'kept' && !CARDLIST.some(c => /CRM-z9/.test(c.key)), 'read: each waiting crm@ e-mail without a card gets one (an existing card untouched, a filed e-mail none)', CARDLIST.map(c => c.key));
  ok(JSON.stringify(KV[CI.KEY]) === before, 'read: the crm@ list itself is not written (a card only)');
  const v = sm.items.find(x => x.id === 'CRM-a3');
  ok(v && v.guess && /COI for Ridgeline/.test(v.guess.look), 'read: each item carries its guess for the card', v && v.guess);
  const n = CARDLIST.length; await CI.summary({ kv: store, crmData: async () => DATA });
  ok(CARDLIST.length === n, 'read again: no new cards');
}
/* Approve / Move to… / Deny */
{
  const comms = []; const done = [];
  const o = { kv: store, crmData: async () => DATA, comms: { add: async (pid, e) => { comms.push({ pid, e }); return { added: true }; }, stripQuoted: t => t }, loadRef: async () => Buffer.from('pdf'),
    leadIntake: async () => ({ id: 'L9', lead: 'L9' }), cardDone: async (id, st, why) => { done.push({ id, st, why }); return CA.done(id, st, why, 'test'); } };
  let r = await CI.act({ op: 'move', id: 'CRM-a4', to: { kind: 'jobdoc', pid: 'P1', folder: 'Contracts' } }, GLENN, o);
  let it = KV[CI.KEY].find(x => x.id === 'CRM-a4');
  ok(r.ok && r.folder === 'Contracts' && r.files.length === 1 && it.status === 'filed' && it.filed.cat === 'jobdoc' && it.filed.docs.pending && comms[0].pid === 'P1', 'Approve (job + folder): on the job\'s e-mails, the files for the page to put in Contracts', { r, filed: it.filed });
  ok(CARDLIST.find(c => c.key === 'card:crm:CRM-a4').status === 'done', 'its ✅ Approvals card leaves the inbox (kept, status done)');
  r = await CI.act({ op: 'move', id: 'CRM-a3', to: { kind: 'subdoc', subId: 'S1', subKind: 'coi' } }, GLENN, o);
  it = KV[CI.KEY].find(x => x.id === 'CRM-a3');
  ok(r.ok && r.subId === 'S1' && r.sub === 'Ridgeline Roofing' && it.filed.cat === 'subdoc' && it.filed.docs.subKind === 'coi', 'Move to… a sub: on Ridgeline Roofing\'s documents', r);
  r = await CI.act({ op: 'move', id: 'CRM-a7', to: { kind: 'cat', cat: 'lead' } }, GLENN, o);
  ok(r.ok && r.cat === 'lead' && KV[CI.KEY].find(x => x.id === 'CRM-a7').status === 'filed' && CARDLIST.find(c => c.key === 'card:crm:CRM-a7').status === 'done', 'Move to… a record type: the leads@ intake (same as before)', r);
  r = await CI.act({ op: 'move', id: 'CRM-a6', to: { kind: 'jobdoc', pid: 'NOPE', folder: 'Other' } }, GLENN, o);
  ok(!r.ok && /not in the CRM/.test(r.error), 'Move to… a job that is not there → refused', r);
  r = await CI.act({ op: 'archive', id: 'CRM-a6', why: 'denied in Approvals' }, GLENN, o);
  ok(r.ok && KV[CI.KEY].find(x => x.id === 'CRM-a6').status === 'archived' && CARDLIST.find(c => c.key === 'card:crm:CRM-a6').status === 'rejected', 'Deny / archive: archived (never deleted), the card rejected');
  r = await CI.act({ op: 'docsdone', id: 'CRM-a4' }, GLENN, o);
  ok(r.ok && KV[CI.KEY].find(x => x.id === 'CRM-a4').filed.docs.pending === false, 'docsdone: the page put the files on the job — said once');
  /* the server Approvals inbox: Approve → filed where the guess said; Reject → archived */
  const card2 = CARDLIST.find(c => c.key === 'card:crm:CRM-a2');
  const h1 = await CA.onInboxDecision({ meta: { crmId: 'CRM-a5', to: null } }, 'approved', GLENN, o);
  ok(h1 && !h1.ok && /Pick where it goes/.test(h1.error), 'server inbox Approve with no place yet → asks to open the card', h1);
  const h2 = await CA.onInboxDecision({ meta: { crmId: 'CRM-a5' } }, 'rejected', GLENN, o);
  ok(h2 && h2.ok && KV[CI.KEY].find(x => x.id === 'CRM-a5').status === 'archived', 'server inbox Reject → archived');
  ok(card2 && card2.meta && card2.meta.to && card2.meta.to.cat === 'receipt' && card2.handler === 'crmappr.js', 'the receipt card carries where Approve files it (receipts@ intake)', card2 && card2.meta);
}
/* wiring */
{
  const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
  ok(html.includes('<script src="crmappr-ui.js" defer></script>'), 'index.html loads /crmappr-ui.js');
  ok(html.includes("|| W._gcCrmAppr) { els.forEach(function(w){ if (w.parentNode) w.parentNode.removeChild(w); }); return; }"), 'CRMINBOX: the panel is never mounted');
  ok(html.includes("r.src !== 'crm' /* patch CRMATAPPR") && html.includes("W._gcCrmApprRow(r, where)"), 'APX: crm@ cards have their own Deny / archive and body');
  const bi = fs.readFileSync(path.join(build, 'netlify/functions/bid-inbox.js'), 'utf8');
  ok(/\^\(file\|attach\|archive\|reopen\|move\|docsdone\)\$/.test(bi), 'bid-inbox: the crm@ endpoint takes move / docsdone');
}

console.log('part 2 — browser');
const html = fs.readFileSync(path.join(build, 'index.html'), 'utf8');
const m = /<script id="gc-patch-crminbox">\n([\s\S]*?)\n<\/script>/.exec(html);
ok(!!m, 'the CRMINBOX block is in index.html');
const UI = fs.readFileSync(path.join(build, 'crmappr-ui.js'), 'utf8');
/* a fresh list for the page: the 7 fixtures again (all open) */
KV[CI.KEY] = JSON.parse(JSON.stringify(items));
const POSTS = [];
const { chromium } = require('playwright');
const browser = await chromium.launch();
const HARNESS = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:#f6f4ef;font:14px Inter,system-ui,sans-serif;color:#111827}.wrap{max-width:980px;margin:0 auto;padding:16px}h2{margin:0 0 10px;font-size:19px}
.apx-row{background:#fff;border:1px solid #e5e7eb;border-left:4px solid #f59e0b;border-radius:12px;padding:10px 12px;margin:10px 0;overflow-wrap:anywhere}.apx-t{font-weight:700}.apx-kl{color:#6b7280;font-weight:600}
.apx-j{font-size:13px;color:#374151;margin-top:2px}.apx-bs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.apx-b{border:1px solid #d1d5db;background:#f3f4f6;border-radius:8px;padding:7px 12px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;min-height:38px}
.apx-b.go{background:#047857;color:#fff;border-color:#047857}.apx-b.dn{background:#fff;color:#b91c1c;border-color:#fca5a5}.apx-b.ed{background:#fff}
</style></head><body><div class="wrap"><h2>✅ Approvals</h2><div id="gc-apx-mount"></div><div id="list"></div></div>
<script>
window._gcMeUser = function(){ return { name: 'Office Kim', email: 'office.kim@example.test', role: 'Office' }; };
window._crm = ${JSON.stringify({ projects: DATA.projects, subs: DATA.subs, projectDocs: [] })};
window.__opened = []; window._gcOpenRef = function(ref, name){ window.__opened.push(name); };
window.alert = window.confirm = window.prompt = function(){ window.__dialog = true; };
var ACTS = {};
window._gcAPX = { draw: function(){ draw(); } };
function draw(){
  var rows = []; (window._gcApxExtra || []).forEach(function(f){ rows = rows.concat(f({ kind: 'office' }, Date.now()) || []); });
  ACTS = {}; var h = '';
  rows.forEach(function(r){
    function b(k, o, cls){ if (!o) return ''; ACTS[r.key + '|' + k] = o.f; return '<button type="button" class="apx-b ' + cls + '" data-act="' + r.key + '|' + k + '">' + o.l + '</button>'; }
    h += '<div class="apx-row" data-k="' + r.key + '"><div class="apx-t">' + r.icon + ' <span class="apx-kl">' + r.kindL + '</span> · ' + r.title.replace(/</g, '&lt;') + '</div>' + (r.job ? '<div class="apx-j">🏗 ' + r.job + '</div>' : '')
      + (window._gcCrmApprRow ? window._gcCrmApprRow(r, 'tab') : '')
      + '<div class="apx-bs">' + b('approve', r.approve, 'go') + b('note', { l: '📝 Note', f: function(){} }, 'op') + b('coideny', r.coiDeny, 'dn') + b('edit', r.edit, 'ed') + '</div></div>';
  });
  document.getElementById('list').innerHTML = h || '<p>Nothing waiting.</p>';
}
document.addEventListener('click', function(e){ var t = e.target.closest && e.target.closest('[data-act]'); if (t && ACTS[t.getAttribute('data-act')]) ACTS[t.getAttribute('data-act')](); });
</script>
<script>${m ? m[1] : ''}</script>
<script>${UI}</script>
<script>draw();</script></body></html>`;
async function page(width){
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('   page error: ' + e.message));
  await p.route('**/.netlify/functions/bid-inbox**', async route => {
    const req = route.request();
    if (req.method() === 'GET') return route.fulfill({ contentType: 'application/json', body: JSON.stringify(Object.assign({ ok: true }, await CI.summary({ kv: store, crmData: async () => DATA, ensure: false }))) });
    const b = JSON.parse(req.postData() || '{}'); POSTS.push(b);
    const r = await CI.act(b, { email: 'office.kim@example.test', name: 'Office Kim' }, { kv: store, crmData: async () => DATA, comms: { add: async () => ({ added: true }), stripQuoted: t => t }, loadRef: async () => Buffer.from('x'), leadIntake: async () => ({ id: 'L1' }), cardDone: async () => null });
    const sm = await CI.summary({ kv: store, crmData: async () => DATA, ensure: false });
    return route.fulfill({ status: r.ok ? 200 : (r.code || 400), contentType: 'application/json', body: JSON.stringify(Object.assign({}, r, { crm: sm })) });
  });
  await p.route('https://crm.example.test/', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HARNESS }));
  await p.goto('https://crm.example.test/');
  await p.waitForFunction(() => document.querySelectorAll('.apx-row').length >= 7, null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(1800);   /* CRMINBOX's own page loop (mount) has run */
  return { ctx, p };
}
{
  const { ctx, p } = await page(1440);
  const st = await p.evaluate(() => ({ rows: document.querySelectorAll('.apx-row').length, panel: document.querySelectorAll('.gc-crmin').length,
    titles: Array.from(document.querySelectorAll('.apx-t')).map(e => e.textContent), looks: Array.from(document.querySelectorAll('[data-gcca-look]')).map(e => e.textContent),
    files: document.querySelectorAll('[data-gcca-file]').length, ask: !!document.querySelector('[data-gcca-ask]'), btns: document.querySelector('.apx-row') ? Array.from(document.querySelector('.apx-row').querySelectorAll('.apx-b')).map(b => b.textContent) : [] }));
  ok(st.rows === 7 && st.panel === 0, 'no "📥 Sent to CRM (crm@)" panel — 7 ✅ Approvals cards', st);
  ok(st.titles.some(t => t.includes('From Glenn Miller via crm@: Fwd: Invoice 1042 Maple St')) && st.titles.some(t => t.includes('From Juan Marquez via crm@:')), 'card titles: "From <staff> via crm@: <subject>"', st.titles);
  ok(st.looks.some(t => /Looks like: sub invoice from Ridgeline Roofing for Maple St Reroof → Sub bills/.test(t)) && st.looks.some(t => /receipt for Oak Ave Siding → Expenses/.test(t)) && st.looks.some(t => /COI for Ridgeline Roofing → Ridgeline Roofing's documents/.test(t)), 'the guess on each card', st.looks);
  ok(st.btns.join('|') === '✅ Approve — file it there|📝 Note|🗄 Deny / archive|📂 Move to…', 'buttons: Approve — file it there · Note · Deny / archive · Move to…', st.btns);
  ok(st.files >= 5 && (!DOCCLASS || st.ask), 'attachments on the cards' + (DOCCLASS ? ' + "Not sure — is this a…"' : ''), st);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'crmappr-desktop.png'), fullPage: true });
  await p.click('[data-gcca-file]'); ok((await p.evaluate(() => window.__opened)).length === 1, 'tap a file → the CRM\'s file viewer');
  /* Approve the receipt */
  await p.click('.apx-row[data-k="crm:CRM-a2"] [data-act$="|approve"]');
  await p.waitForFunction(() => !document.querySelector('.apx-row[data-k="crm:CRM-a2"]'), null, { timeout: 5000 }).catch(() => {});
  ok(POSTS.some(b => b.op === 'move' && b.id === 'CRM-a2' && b.to && b.to.cat === 'receipt'), 'Approve → files it where the guess said (receipts@ intake)', POSTS);
  /* Move to… on the "not sure" one: job + folder */
  await p.click('.apx-row[data-k="crm:CRM-a6"] [data-act$="|edit"]');
  await p.selectOption('[data-gcca-move="CRM-a6"] select[data-gcca-k="type"]', 'jobdoc');
  await p.selectOption('[data-gcca-move="CRM-a6"] select[data-gcca-k="pid"]', 'P2');
  await p.selectOption('[data-gcca-move="CRM-a6"] select[data-gcca-k="folder"]', 'Permits');
  if (SHOTS) await p.locator('.apx-row[data-k="crm:CRM-a6"]').screenshot({ path: path.join(SHOTS, 'crmappr-moveto.png') });
  await p.click('[data-gcca-go="CRM-a6"]');
  await p.waitForFunction(() => !document.querySelector('.apx-row[data-k="crm:CRM-a6"]'), null, { timeout: 5000 }).catch(() => {});
  ok(POSTS.some(b => b.op === 'move' && b.id === 'CRM-a6' && b.to.kind === 'jobdoc' && b.to.pid === 'P2' && b.to.folder === 'Permits'), 'Move to… job + folder → filed there', POSTS.slice(-1));
  /* Approve on the COI → the sub's documents on this page */
  await p.click('.apx-row[data-k="crm:CRM-a3"] [data-act$="|approve"]');
  await p.waitForFunction(() => !document.querySelector('.apx-row[data-k="crm:CRM-a3"]'), null, { timeout: 5000 }).catch(() => {});
  const sd = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem('gc_sub_docs') || '{}'); } catch (e) { return {}; } });
  ok(sd.S1 && sd.S1.coi && sd.S1.coi.name === 'Ridgeline_COI_2027.pdf', 'Approve the COI → on Ridgeline Roofing\'s documents', sd);
  if (DOCCLASS) {
    await p.click('[data-gcca-ans="CRM-a5"][data-a="sub_scope"]');
    const lk = await p.textContent('[data-gcca-look="CRM-a5"]');
    ok(/Oak Ave Siding → Sub Docs/.test(lk), '"Not sure" → Sub scope: the card now says Oak Ave Siding → Sub Docs', lk);
  }
  /* Deny / archive */
  await p.click('.apx-row[data-k="crm:CRM-a7"] [data-act$="|coideny"]');
  await p.waitForFunction(() => !document.querySelector('.apx-row[data-k="crm:CRM-a7"]'), null, { timeout: 5000 }).catch(() => {});
  ok(KV[CI.KEY].find(x => x.id === 'CRM-a7').status === 'archived', 'Deny / archive → archived (kept)');
  ok(!(await p.evaluate(() => window.__dialog)), 'no alert / confirm / prompt');
  await ctx.close();
}
{
  KV[CI.KEY] = JSON.parse(JSON.stringify(items));
  const { ctx, p } = await page(390);
  const w = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, rows: document.querySelectorAll('.apx-row').length }));
  ok(w.rows === 7 && w.sw <= 390, 'phone 390: the cards fit (no side scroll)', w);
  await p.click('.apx-row[data-k="crm:CRM-a1"] [data-act$="|edit"]');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'crmappr-phone.png'), fullPage: true });
  await ctx.close();
}
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
