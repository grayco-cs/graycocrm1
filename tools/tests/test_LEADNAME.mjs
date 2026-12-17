// test_LEADNAME.mjs <repo> — owner 12/17 on the "Jump Back In" cards ("Free estimate — Google LSA c…", "Commercial bid inquiry — All …"):
// "Don't put these in our system as free estimate. Put them in as name or address. And commercial bid inquiry … name it the same way and
// just make the project check commercial. Google LSA calls are usually residential by default."
// Made-up people and records only; Supabase / Twilio / Resend are mocked; the CRM page code runs in a node vm (no browser).
//   A. a website free-estimate form → the lead is named by the person (no "Free estimate —"); the form stays in source / websiteForm;
//   B. a website commercial inquiry → the company's name, the commercial flag on;
//   C. a Google LSA call with no name or number → "New caller · 12/16 1:41 PM", residential, never a phone number; Google's details
//      arrive (name) → renamed; the office call log's number arrives → still no phone number in the name; the CRM lead follows;
//   D. a lead a person renamed is never renamed by the robot (Lead Inbox and the CRM lead);
//   E. ⚙ Settings → 🧹 Tidy lead names (admins only): previews old → new for leads and jobs, applies the ticked rows with
//      field-level saves (+ the commercial flag), undo puts them back; a non-admin cannot apply.
//   F. the other robots (CallRail, missed call, text, Google LSA API, partner API, referral) never put a phone number or a label first.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_LEADNAME.mjs <repo>
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const SRC = path.join(REPO, 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-leadname', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.example.test', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0', SMS_ALERTS_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'LEAD_AUTO48', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 600) : '')); } }
const sv = (f, d) => { try { return f(); } catch (e) { return d === undefined ? { error: String(e && e.message || e) } : d; } };
const noPhone = v => !/\d{3}\D{0,3}\d{3}\D?\d{4}/.test(String(v || ''));
const noLabel = v => !/^(free estimate|commercial bid inquiry|missed call|phone call|text message|google lsa (call|message)|referral) *[—–-]/i.test(String(v || ''));

/* ── made-up people ── */
const U = { a1: { id: 'u-a1', name: 'Demo Ownerone', email: 'a1@example.test', role: 'Admin', title: 'Owner 1', active: true },
  pm1: { id: 'u-pm1', name: 'Demo Pm', email: 'pm1@example.test', role: 'Project Manager', active: true } };
const USERS = Object.values(U);

/* ── the mocked cloud ── */
const KV = new Map();
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_kv') {
      const kq = u.searchParams.get('key') || '';
      if (m === 'GET') {
        if (kq.startsWith('in.(')) { const keys = kq.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')); return J(200, keys.filter(k => KV.has(k)).map(k => ({ key: k, value: KV.get(k).value, updated_at: KV.get(k).updated_at }))); }
        const key = kq.replace(/^eq\./, ''); const r = KV.get(key); return J(200, r ? [{ key, value: r.value, updated_at: r.updated_at }] : []);
      }
      const body = JSON.parse(init.body || '{}'), key = kq.replace(/^eq\./, '');
      if (m === 'PATCH') { const r = KV.get(key), at = (u.searchParams.get('updated_at') || '').replace(/^eq\./, ''); if (!r || (at && r.updated_at !== at)) return J(200, []); KV.set(key, { value: body.value, updated_at: body.updated_at || new Date().toISOString() }); return J(200, [{ key }]); }
      if (m === 'POST') { (Array.isArray(body) ? body : [body]).forEach(b => KV.set(b.key, { value: b.value, updated_at: b.updated_at || new Date().toISOString() })); return J(201, null); }
    }
    return J(200, []);
  }
  return J(200, { id: 'm1', sid: 'SM1' });
};
const WI = require(path.join(SRC, 'website-intake.js'));
const LR = require(path.join(SRC, '_lib/lsarec.js'));
const inbox = () => getKv('gc_lead_inbox') || [];
function fresh(){ KV.clear(); setKv('users', USERS); setKv('leads', []); setKv('gc_lead_inbox', []); setKv('gc_lead_inbox_settings', {}); }
const FORM = o => Object.assign({ type: 'estimate', name: '', email: '', phone: '', address: '', city: '', state: 'MS', zip: '', message: 'Roof leak over the kitchen.', company: '', service: '', property: '', bestTime: '', damageDate: '', carrier: '', claimFiled: '', claimNumber: '', project: '', bidDue: '', plansLink: '', buildings: '', plan: '', urgency: '' }, o);

/* ── the CRM page code in a vm ── */
const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
function scriptById(id){ const i = HTML.indexOf('<script id="' + id + '"'); if (i < 0) throw new Error('no <script id="' + id + '"> on the page'); return HTML.slice(HTML.indexOf('>', i) + 1, HTML.indexOf('</script>', i)); }
function page(admin){
  const LS = {}, saves = [];
  const W = { _crm: { users: USERS, projects: [], leads: [] }, console: { log(){}, warn(){}, error(){} }, Promise, Date, JSON, Math, String, Array, Object, RegExp, Number, Boolean, Error, Intl, isFinite, isNaN, parseInt, encodeURIComponent,
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute(){}, appendChild(){} }), addEventListener(){} },
    localStorage: { getItem: k => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); }, removeItem: k => { delete LS[k]; } },
    setTimeout: () => 0, clearTimeout(){}, setInterval: () => 0, clearInterval(){}, addEventListener(){}, confirm: () => true, alert(){},
    __GC_AUTH__: { isAdmin: () => !!admin, email: () => (admin ? U.a1 : U.pm1).email }, _gcCurrentUser: () => (admin ? U.a1 : U.pm1) };
  W.window = W; W.self = W;
  /* the app's map-style setters (one record at a time) — a whole-list overwrite (an array) is counted as wrong */
  W._setLeads = fn => { saves.push({ kind: 'leads', fn: typeof fn === 'function' }); if (typeof fn === 'function') W._crm.leads = fn(W._crm.leads); else W._crm.leads = fn; };
  W._setProjects = fn => { saves.push({ kind: 'projects', fn: typeof fn === 'function' }); if (typeof fn === 'function') W._crm.projects = fn(W._crm.projects); else W._crm.projects = fn; };
  vm.createContext(W);
  vm.runInContext(scriptById('gc-patch-leadname'), W, { filename: 'leadname.js' });
  W.__saves = saves;
  return W;
}

(async () => {
  console.log('A. a website free-estimate form');
  fresh();
  let a = await sv(() => WI._lib.fileLead(FORM({ name: 'Jamie Sample', email: 'jamie@example.test', phone: '(601) 555-0101', address: '12 Elm St, Lake Center, MS', city: 'Lake Center' }), { screened: true, customer: null }));
  a = await a;
  const ar = (a && a.rec) || {};
  ok(ar.title === 'Jamie Sample', 'named by the person: "Jamie Sample"', ar.title);
  ok(/Free estimate/i.test(String(ar.websiteForm || ar.sourceRef)), 'where it came from stays in websiteForm / sourceRef', { websiteForm: ar.websiteForm, sourceRef: ar.sourceRef });
  ok(ar.titleAuto === ar.title, 'the robot name is remembered (titleAuto)', ar.titleAuto);
  fresh();
  let a2 = await sv(() => WI._lib.fileLead(FORM({ name: '', email: 'x2@example.test', phone: '(601) 555-0102', address: '44 Oak Ave, Lake Center, MS', city: 'Lake Center' }), { screened: true, customer: null }));
  a2 = await a2;
  ok(((a2 && a2.rec) || {}).title === '44 Oak Ave, Lake Center', 'no name → the job address', a2 && a2.rec && a2.rec.title);

  console.log('B. a website commercial inquiry');
  fresh();
  let b = await sv(() => WI._lib.fileLead(FORM({ type: 'commercial', name: 'Pat Sample', company: 'Acme Sample Storage LLC', email: 'pat@example.test', phone: '(601) 555-0103', address: '9 Industrial Way, Lake Center, MS', city: 'Lake Center' }), { screened: true, customer: null }));
  b = await b;
  const br = (b && b.rec) || {};
  ok(br.title === 'Acme Sample Storage LLC', 'named by the company: "Acme Sample Storage LLC"', br.title);
  ok(br.isCommercial === true && br.type === 'commercial', 'the commercial flag is on (isCommercial, type commercial)', { isCommercial: br.isCommercial, type: br.type });
  ok(((br.leadExtra || {}).isCommercial) === true, 'the CRM lead gets the flag too (leadExtra.isCommercial)', br.leadExtra && br.leadExtra.isCommercial);

  console.log('C. a Google LSA call with no name or number');
  fresh();
  const T0 = Date.parse('2026-12-16T19:41:00Z');
  let c = await sv(() => WI.fromEmail({ subject: 'New call from a potential customer — Google Local Services', from: { email: 'noreply@example.test', name: 'Local Services' },
    text: 'Google Local Services\nA potential customer called you on 12/16/2026 at 1:41 PM.\nYour Customer ID: 555-434-0000\n', html: '', messageId: '<lsa-leadname-1@example.test>', date: new Date(T0).toISOString() }));
  c = await c;
  let lsa = inbox().find(x => /Google LSA/i.test(String(x.source)));
  ok(!!lsa, 'the LSA lead is in the Lead Inbox', c);
  ok(lsa && lsa.title === 'New caller · 12/16 1:41 PM', 'named "New caller · 12/16 1:41 PM"', lsa && lsa.title);
  ok(lsa && lsa.type === 'residential', 'residential by default', lsa && lsa.type);
  ok(lsa && noPhone(lsa.title) && noLabel(lsa.title), 'never a phone number or a label', lsa && lsa.title);
  /* the office call log finds the number → still no phone number in the name */
  if (lsa) { const x = JSON.parse(JSON.stringify(lsa)); sv(() => LR.applyCall(x, { from: '6015550199', sid: 'CA1', at: new Date(T0).toISOString(), recs: [] })); ok(noPhone(x.title) && x.title === lsa.title, 'the number arrives (office call log) → the name stays without a phone number', x.title); }
  /* Google's details arrive */
  const g = { id: 'g-ln-1', type: 'PHONE_CALL', status: 'NEW', charged: false, customer: '', name: 'Robin Sample', phone: '6015550199', email: '', at: T0, texts: [], calls: [], job: 'Roof repair' };
  if (lsa) { const x = JSON.parse(JSON.stringify(lsa)); sv(() => LR.enrich(x, g)); ok(x.title === 'Robin Sample', 'Google\'s details arrive → renamed "Robin Sample"', x.title); ok(x.titleAuto === 'Robin Sample', '…and the new robot name is remembered', x.titleAuto); }
  else { ok(false, 'renamed when the details arrive (no lead)'); ok(false, 'robot name remembered (no lead)'); }
  /* the CRM lead follows the inbox's robot rename */
  const P = sv(() => page(true), null);
  ok(!!(P && typeof P._gcLeadNameSync === 'function'), 'the CRM page has the lead-name sync (LD2 import)', P && P.error);
  if (P && P._gcLeadNameSync) {
    const prev = { id: 'L-lsa', name: 'New caller · 12/16 1:41 PM', nameAuto: 'New caller · 12/16 1:41 PM' }, l = Object.assign({}, prev);
    P._gcLeadNameSync(l, { title: 'Robin Sample', titleAuto: 'Robin Sample' }, prev);
    ok(l.name === 'Robin Sample' && l.nameAuto === 'Robin Sample', 'the CRM lead is renamed with it', l);
    const nl = { name: 'New caller · 12/16 1:41 PM' }; P._gcLeadNameSync(nl, { title: 'New caller · 12/16 1:41 PM', titleAuto: 'New caller · 12/16 1:41 PM' }, null);
    ok(nl.nameAuto === 'New caller · 12/16 1:41 PM', 'a new CRM lead remembers the robot name', nl);
  } else { ok(false, 'CRM lead renamed'); ok(false, 'new CRM lead remembers robot name'); }
  ok(/_gcLeadNameSync\(l, it, prev\)/.test(sv(() => scriptById('gc-patch-ld2'), '')), 'the Lead Inbox import (LD2 fromItem) calls it');

  console.log('D. a lead a person renamed is left alone');
  if (lsa) {
    const x = Object.assign(JSON.parse(JSON.stringify(lsa)), { title: 'Robin — church roof' });
    sv(() => LR.enrich(x, Object.assign({}, g, { name: 'Robin Sample' })));
    ok(x.title === 'Robin — church roof', 'Lead Inbox: the robot does not rename a hand-renamed lead', x.title);
    const y = Object.assign(JSON.parse(JSON.stringify(lsa)), { _fe: { title: { v: lsa.title, at: new Date().toISOString(), by: 'Demo Office' } } });
    sv(() => LR.enrich(y, g)); ok(y.title === lsa.title, 'Lead Inbox: a person\'s edit stamp on the name keeps it', y.title);
  } else { ok(false, 'hand-renamed inbox lead kept'); ok(false, 'stamped inbox lead kept'); }
  if (P && P._gcLeadNameSync) {
    const prev = { id: 'L-hand', name: 'Robin — church roof', nameAuto: 'New caller · 12/16 1:41 PM' }, l = Object.assign({}, prev);
    P._gcLeadNameSync(l, { title: 'Robin Sample', titleAuto: 'Robin Sample' }, prev);
    ok(l.name === 'Robin — church roof', 'CRM: a hand-renamed lead keeps its name', l.name);
    const prev2 = { id: 'L-fe', name: 'New caller · 12/16 1:41 PM', nameAuto: 'New caller · 12/16 1:41 PM', _fe: { name: { v: 'New caller · 12/16 1:41 PM', at: '2026-12-16T20:00:00Z', by: 'Demo Office' } } }, l2 = Object.assign({}, prev2);
    P._gcLeadNameSync(l2, { title: 'Robin Sample', titleAuto: 'Robin Sample' }, prev2);
    ok(l2.name === prev2.name, 'CRM: a person\'s edit stamp (_fe.name) keeps it', l2.name);
  } else { ok(false, 'CRM hand-renamed kept'); ok(false, 'CRM stamped kept'); }

  console.log('E. ⚙ Settings → 🧹 Tidy lead names');
  const seed = W => {
    W._crm.leads = [{ id: 'L1', name: 'Free estimate — Jamie Sample — 12 Elm St', createdAt: '2026-12-14T15:00:00Z' }, { id: 'L2', name: 'Commercial bid inquiry — Acme Sample Storage LLC — 9 Industrial Way', type: 'Commercial Reno' },
      { id: 'L3', name: 'Free estimate — Google LSA caller (1:41 PM)', inboxAt: '2026-12-16T19:41:00Z' }, { id: 'L4', name: 'Sample roof job' }];
    W._crm.projects = [{ id: 'P1', name: 'Free estimate — Audreanna Sample — Lake Center MS', status: 'Active' }, { id: 'P2', name: 'Sample Store #7 remodel' }];
  };
  const N = sv(() => page(false), null);
  if (N && N._gcTidyNames) { seed(N); const r = await N._gcTidyNames.apply(['lead:L1']); ok(!(r && r.ok) && N._crm.leads[0].name.startsWith('Free estimate'), 'a non-admin cannot apply (role-gated)', r); }
  else ok(false, 'non-admin cannot apply (no tidy on the page)');
  const A = sv(() => page(true), null);
  if (A && A._gcTidyNames) {
    seed(A);
    const rows = A._gcTidyNames.rows();
    const by = k => rows.find(x => x.key === k) || {};
    ok(rows.length === 4, 'the preview lists the 3 labelled leads and the labelled job (not the others)', rows.map(x => x.key));
    ok(by('lead:L1').name === 'Jamie Sample — 12 Elm St' && by('lead:L1').was === 'Free estimate — Jamie Sample — 12 Elm St', 'old → new: "Jamie Sample — 12 Elm St"', by('lead:L1'));
    ok(by('lead:L2').name === 'Acme Sample Storage LLC — 9 Industrial Way' && by('lead:L2').commercial === true, 'a commercial inquiry → the company + the commercial flag', by('lead:L2'));
    ok(by('lead:L3').name === 'New caller · 12/16 1:41 PM', 'an old "Google LSA caller" → "New caller · 12/16 1:41 PM"', by('lead:L3'));
    ok(by('job:P1').name === 'Audreanna Sample — Lake Center MS', 'the job → "Audreanna Sample — Lake Center MS"', by('job:P1'));
    const r = await A._gcTidyNames.apply(['lead:L1', 'lead:L2', 'job:P1']);
    const L = id => A._crm.leads.find(x => x.id === id), Pj = id => A._crm.projects.find(x => x.id === id);
    ok(r && r.ok && r.done === 3, 'Apply renames the ticked rows only', r);
    ok(L('L1').name === 'Jamie Sample — 12 Elm St' && L('L3').name.startsWith('Free estimate'), 'ticked renamed, unticked untouched', [L('L1').name, L('L3').name]);
    ok(L('L2').isCommercial === true && /commercial/i.test(L('L2').leadKind || ''), 'the commercial lead gets the commercial flag', L('L2'));
    ok(Pj('P1').name === 'Audreanna Sample — Lake Center MS' && Pj('P2').name === 'Sample Store #7 remodel', 'the job is renamed, the other job untouched', [Pj('P1').name, Pj('P2').name]);
    ok(L('L1')._fe && L('L1')._fe.name && L('L1')._fe.name.v === L('L1').name && L('L1')._fe.name.by === U.a1.name, 'a field stamp (_fe.name) by the admin, so the sync keeps it', L('L1')._fe);
    ok(A.__saves.length > 0 && A.__saves.every(x => x.fn), 'field-level saves only (map updates, never a whole-list overwrite)', A.__saves);
    const u = await A._gcTidyNames.undo();
    ok(u && u.ok && L('L1').name === 'Free estimate — Jamie Sample — 12 Elm St' && Pj('P1').name === 'Free estimate — Audreanna Sample — Lake Center MS' && L('L2').isCommercial !== true, 'Undo puts the names and the flag back', [L('L1').name, Pj('P1').name, L('L2').isCommercial]);
    ok(typeof A._gcLeadNameSection === 'object' && A._gcLeadNameSection.id === 'leadname' && /Tidy lead names/.test(A._gcLeadNameSection.t), 'the 🧹 Tidy lead names section is in ⚙ Settings', A._gcLeadNameSection && A._gcLeadNameSection.t);
  } else { for (let i = 0; i < 12; i++) ok(false, 'tidy (no tidy on the page) #' + (i + 1)); }

  console.log('F. the other robots');
  const srcOf = f => fs.readFileSync(path.join(SRC, f), 'utf8');
  ok(!/title: \(c\.answered === false \? 'Missed call — '/.test(srcOf('callrail.js')), 'CallRail: no "Missed call — / Phone call —" name');
  ok(!/'Missed call — '\) \+ \(who \|\| tidy\(ph\)\)/.test(srcOf('missed-call.js')) && !/title: 'Text message — '/.test(srcOf('missed-call.js')), 'missed call / text: no label, no phone number in the name');
  ok(!/title: 'Google LSA ' \+/.test(srcOf('_lib/lsarec.js')), 'Google LSA API: no "Google LSA call —" name');
  ok(!/title: \[f\.service \? clip\(f\.service, 40\) : 'Lead'/.test(srcOf('partner-api.js')), 'partner API: no service label first');
  ok(!/title: \('Referral — '/.test(srcOf('website-intake.js')), 'referral: named by the person');
  const LN = sv(() => require(path.join(SRC, '_lib/leadname.js')), {});
  ok(LN.nameFor && LN.nameFor({ name: '(601) 555-0123', at: T0 }) === 'New caller · 12/16 1:41 PM', 'a phone number is never a name', LN.nameFor && LN.nameFor({ name: '(601) 555-0123', at: T0 }));
  ok(sv(() => scriptById('gc-patch-leadname'), '').indexOf(fs.readFileSync(path.join(SRC, '_lib/leadname.js'), 'utf8').split('/* LEADNAME-CORE-BEGIN */')[1].split('/* LEADNAME-CORE-END */')[0]) >= 0, 'the page carries leadname.js word for word');

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH ' + (e && e.stack || e)); process.exit(2); });
