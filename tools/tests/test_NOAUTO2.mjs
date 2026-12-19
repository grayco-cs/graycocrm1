// test_NOAUTO2.mjs <repo> — owner 12/17: "Glenn should never get LSA leads and be auto the estimator. He only gets commercial leads we
// assign him. No one gets auto assigned now." + "There's a Kirby laundry from Biffle that's his lead … it's a residential lead; the
// estimator only does commercial estimates." + the two real threads ("Free estimate — Google LSA caller (1:41 PM)" 12/16 and
// "Free estimate — Audreanna — Lake center ms" 12/14): two "Job assignments" 📌 at the moment the job was made — the PM and the
// Estimator (the Lead Estimator filled in by default).
// Made-up people and records only; Supabase / Twilio / Resend are mocked; the CRM page code runs in a node vm (no browser).
//   A. a Google LSA lead comes in through website-intake fromEmail → nobody on it, eligible for 🙋 Unclaimed;
//   B. a commercial bid invite comes in through bid-inbox afterStore → nobody on it, no 5 PM clock, eligible for 🙋 Unclaimed;
//      with the old ⚡ switches stored ON the 10-minute run still assigns nobody; both switches are retired (locked OFF);
//   C. "Free estimate — Audreanna Sample — Lake Center MS": a residential lead (its PM picked by a person) → 📥 Lead Inbox
//      createJob → the job has that PM and NO estimator; the job-assignment run posts only the PM's 📌, none to the estimator;
//   D. the estimate builder never fills the Lead Estimator; a job made from an estimate has no default estimator;
//   E. a PM enters his own residential lead ("Kirby Sample Laundry") → his, no estimator, never held / routed;
//      an admin enters a commercial lead → nobody on it, no estimator;
//   F. an admin still assigns by hand: an Estimator on a commercial job → his 📌 is posted; an estimator cannot take a
//      residential lead from 🙋 Unclaimed (Estimator only does commercial), an admin may still give it.
// Usage: NODE_PATH=/opt/node22/lib/node_modules TZ=America/Chicago node tools/tests/test_NOAUTO2.mjs <repo>
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import vm from 'vm';
const require = createRequire(import.meta.url);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.resolve(process.argv[2] || path.join(HERE, '..', '..'));
const SRC = path.join(REPO, 'netlify', 'functions');
Object.assign(process.env, { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'svc-test', RESEND_API_KEY: 're-test', BID_ALERT_TO: '',
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok-noauto2', TWILIO_FROM: '+19015550000', CRM_URL: 'https://crm.example.test', CUST_QUIET_OFF: '1', CLAIM_LEAD_ALERTS: '0', SMS_ALERTS_OFF: '1' });
['OWNER_EMAILS', 'ANTHROPIC_API_KEY', 'TWILIO_RING_TO', 'URL', 'DEPLOY_PRIME_URL', 'EMERG_OFF', 'ONCALL_OFF', 'TWILIO_FROM_ALERTS', 'SPEED_TO_LEAD_OFF', 'BID_ALERTS_OFF', 'LEAD_HOLD', 'LEAD_DEFAULT_ASSIGN', 'LEAD_AUTO48', 'OPENAI_API_KEY', 'DEEPGRAM_API_KEY', 'APPR_PING_OFF', 'BID_PORTAL_AUTO'].forEach(k => delete process.env[k]);
let pass = 0, fail = 0;
function ok(c, m, i){ if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 700) : '')); } }

/* ── made-up people (company domain, made-up names) ── */
const D = '@grayco-cs.com';
const EM = { o1: 'demo.ownerone' + D, o2: 'demo.ownertwo' + D, off: 'demo.office' + D, pm: 'demo.pm' + D, est: 'demo.est' + D };
const U = {
  o1: { id: 'u-o1', name: 'Demo Ownerone', email: EM.o1, role: 'Admin', title: 'Owner 1', payType: 'owner', active: true },
  o2: { id: 'u-o2', name: 'Demo Ownertwo', email: EM.o2, role: 'Admin', title: 'Owner 2', payType: 'owner', active: true },
  off: { id: 'u-off', name: 'Demo Office', email: EM.off, role: 'Office', active: true },
  pm: { id: 'u-pm', name: 'Demo Pm', email: EM.pm, role: 'Project Manager', active: true },
  est: { id: 'u-est', name: 'Demo Est', email: EM.est, role: 'Estimator', title: 'Senior Estimator', active: true } };
const USERS = Object.values(U);
const STAFF = { [EM.o1]: 'admin', [EM.o2]: 'admin', [EM.off]: 'office', [EM.pm]: 'Project Manager', [EM.est]: 'Estimator' };

/* ── the mocked cloud ── */
const KV = new Map(), MSGS = [];
const J = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => 'application/json' }, json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0) });
const setKv = (k, v) => KV.set(k, { value: v, updated_at: new Date(Date.now() - 1000).toISOString() });
const getKv = k => { const v = (KV.get(k) || {}).value; if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return v; } } return v; };
global.fetch = async function(url, init = {}){
  const u = new URL(url), m = (init.method || 'GET').toUpperCase();
  if (u.host === 'sb.test') {
    if (u.pathname === '/rest/v1/gc_lead_inbox_kv') return J(404, { code: 'PGRST205', message: 'schema cache' });
    if (u.pathname === '/rest/v1/gc_staff') return J(200, Object.keys(STAFF).map(x => ({ email: x, role: STAFF[x], active: true, name: (USERS.find(y => y.email === x) || {}).name })));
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
  if (u.host === 'api.twilio.com') return J(201, { sid: 'SM1' });
  if (u.host === 'api.resend.com') return J(200, { id: 'm1' });
  return J(404, {});
};
const AUTO = require(path.join(SRC, '_lib/automations.js'));
/* the old ⚡ switches as an admin may have left them: ON */
let AUTO_ROW = Object.assign({}, AUTO.defaults(), { lead_auto_assign: true, lead_auto48: true });
AUTO._t.setStore({ get: async k => k === AUTO.KEY ? AUTO_ROW : null, put: async () => true });
const BI = require(path.join(SRC, 'bid-inbox.js'));
const LQ = require(path.join(SRC, '_lib/leadqueue.js'));
const LA = require(path.join(SRC, '_lib/leadsadm.js'));
const WI = require(path.join(SRC, 'website-intake.js'));
const JA = require(path.join(SRC, '_lib/jobassign.js'));
const ESTR = require(path.join(SRC, '_lib/estimator.js'));
let T = Date.parse('2026-12-16T19:41:00Z');   /* Wed 1:41 PM Central */
BI._now = () => T;
const iso = ms => new Date(ms).toISOString(), H = 3600e3;
const inbox = () => getKv('gc_lead_inbox') || [];
const nobody = x => !!x && !x.pm && !x.pmEmail && !x.estimator && !x.estimatorEmail && !x.apm && !arr(x.coAssignees).length && !(x.hold && x.hold.state === 'auto');
function arr(v){ return Array.isArray(v) ? v : []; }
function fresh(){ KV.clear(); MSGS.length = 0; ESTR._reset && ESTR._reset(); setKv('users', USERS); setKv('leads', []); setKv('gc_office_tasks', []); setKv('gc_lead_inbox', []); setKv('gc_lead_inbox_settings', {}); }

/* the job-assignment run on an in-memory ledger; the 📌 posts are collected */
let LEDGER = {};
Object.assign(JA._D, { now: () => T, kvCas: async (k, f) => { const r = f(JSON.parse(JSON.stringify(LEDGER))); if (r !== undefined) LEDGER = r; return { ok: true }; }, people: async () => ({ users: USERS, staff: Object.keys(STAFF).map(e => ({ email: e, role: STAFF[e], active: true })) }),
  post: async msg => { MSGS.push(msg); return true; }, target: async () => 'crm', textsOn: async () => false, quiet: async () => true });

/* ── the CRM page code in a vm ── */
const HTML = fs.readFileSync(path.join(REPO, 'index.html'), 'utf8');
function scriptAround(marker){ const i = HTML.indexOf(marker); if (i < 0) throw new Error('marker not found: ' + marker); const a = HTML.lastIndexOf('<script', i), b = HTML.indexOf('</script>', i); return HTML.slice(HTML.indexOf('>', a) + 1, b); }
function iifeAt(marker){ const i = HTML.indexOf(marker); if (i < 0) throw new Error('marker not found: ' + marker); const a = HTML.lastIndexOf('(function(){', i), b = HTML.indexOf('\n})();', i); return HTML.slice(a, b + 6); }
function page(o){
  o = o || {}; const LS = {}, timers = [];
  const el = () => ({ style: {}, classList: { add(){}, remove(){}, contains(){ return false; } }, setAttribute(){}, getAttribute(){ return null; }, appendChild(){}, addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, remove(){} });
  const document = { hidden: true, readyState: 'complete', getElementById: id => (o.byId && o.byId[id]) || null, querySelector: () => null, querySelectorAll: () => [], addEventListener(){}, removeEventListener(){}, createElement: el, createTextNode: () => ({}), body: Object.assign(el(), { prepend(){} }), head: el(), documentElement: el() };
  const W = { _crm: { users: USERS, projects: [], leads: [], estimates: [] }, console: { log(){}, warn(){}, error(){}, table(){} }, document, Promise, Date, JSON, Math, String, Array, Object, RegExp, Map, Set, Number, Boolean, Error, isFinite, isNaN, parseFloat, parseInt, encodeURIComponent, decodeURIComponent,
    localStorage: { getItem: k => (k in LS ? LS[k] : null), setItem: (k, v) => { LS[k] = String(v); }, removeItem: k => { delete LS[k]; } },
    setTimeout: (f, ms) => { timers.push(f); return timers.length; }, clearTimeout(){}, setInterval: (f) => { timers.push(f); return timers.length; }, clearInterval(){},
    addEventListener(){}, removeEventListener(){}, dispatchEvent(){}, CustomEvent: function(n, d){ this.type = n; this.detail = d && d.detail; }, location: { hash: '', href: 'https://crm.example.test/' }, history: { replaceState(){} },
    navigator: { userAgent: 'node' }, matchMedia: () => ({ matches: false, addEventListener(){} }), fetch: async () => J(200, {}), confirm: () => true, alert(){}, prompt: () => '', MutationObserver: function(){ this.observe = () => {}; this.disconnect = () => {}; },
    idbGet: async () => null, idbSet: async () => true, _supaUpsert: () => true, _supaUpsertNow: () => true, _gcManualNow(){}, _gcIsTombstoned: () => false };
  W.window = W; W.self = W; W.globalThis = W;
  /* the Senior / Lead Estimator setting, by role (the one Estimator) */
  W._gcDefEst = () => ({ name: U.est.name, email: U.est.email, source: 'role' }); W._gcDefEstName = () => U.est.name;
  W._gcPickRoles = { canEstimate: u => /estimat|project manager|admin/i.test(u && u.role), canPm: u => /project manager/i.test(u && u.role), onlyEstimator: u => /^estimator$/i.test(u && u.role), kinds: u => ({ est: /estimat/i.test(u && u.role), pm: /project manager/i.test(u && u.role) }) };
  vm.createContext(W);
  W.__run = () => { let n = 0; while (timers.length && n < 200) { const f = timers.shift(); n++; try { f(); } catch (e) {} } };
  return W;
}
const flush = () => new Promise(r => setImmediate(r));

(async () => {
  console.log('A. a Google LSA call comes in (website-intake fromEmail, the same path as the real one)');
  fresh(); T = Date.parse('2026-12-16T19:41:00Z');
  let r = null; try { r = await WI.fromEmail({ subject: 'New call from a potential customer — Google Local Services', from: { email: 'noreply@example.test', name: 'Local Services' },
    text: 'Google Local Services\nA potential customer called you on 12/16/2026 at 1:41 PM.\nJob type: Water heater repair\nCustomer: Sam Sample\nPhone: (901) 555-0141\n', html: '', messageId: '<lsa-noauto2-1@example.test>', date: iso(T) }); } catch (e) { r = { error: String(e && e.stack || e) }; }
  const lsa = inbox().find(x => /Google LSA/i.test(String(x.source)));
  ok(!!lsa, 'the LSA lead is in the Lead Inbox', r);
  ok(nobody(lsa), 'nobody is on the LSA lead (no PM, no estimator, no co-assignee)', lsa && { pm: lsa.pm, est: lsa.estimator, co: lsa.coAssignees, hold: lsa.hold });
  ok(!(lsa && lsa.hold && lsa.hold.autoEst), 'no automatic clock on it', lsa && lsa.hold);
  const lsaGood = lsa && Object.assign({}, lsa, { lsaCheck: 'good', leadExtra: Object.assign({}, lsa.leadExtra, { lsaCheck: 'good' }) });
  const lqp = lsaGood ? LQ.plan([lsaGood], [], Date.parse(lsa.receivedAt || iso(T)) + 48 * H + 60e3, null, []) : { queue: [] };   /* BEFORE→AFTER (PMTEXTONLY, owner 12/18): 🙋 Unclaimed opens to everyone at 48 h (was 30 h: past 2 + 4 business h) */
  ok(lqp.queue.some(x => x.id === lsa.id), 'once marked 👍 it lands in 🙋 Unclaimed (nobody took it)', lqp);

  console.log('B. a commercial bid invite (bid-inbox afterStore), the old switches stored ON');
  fresh(); T = Date.parse('2026-12-14T15:00:00Z');
  const bid = { id: 'LI-bidnoauto2', title: 'Sample Store #7031 remodel', source: 'BuildingConnected', origin: 'email', type: 'Commercial', status: 'new', receivedAt: iso(T), contact: { name: 'Sample GC', email: 'bids@example.test' } };
  setKv('gc_lead_inbox', [bid]);
  let af = null; try { af = await BI._lib.afterStore([{ id: bid.id, action: 'added' }], [JSON.parse(JSON.stringify(bid))], {}); } catch (e) { af = { error: String(e && e.message) }; }
  let b1 = inbox().find(x => x.id === bid.id);
  ok(nobody(b1), 'nobody is on the bid invite', b1 && { est: b1.estimator, pm: b1.pm, co: b1.coAssignees });
  ok(!(b1 && b1.hold && (b1.hold.autoEst || b1.hold.until)), 'no 5 PM / 24 h clock on the bid (it is never given by the clock)', b1 && b1.hold);
  let rt = null; try { rt = await BI._lib.routeLead(bid.id); } catch (e) { rt = { error: String(e && e.message) }; }
  b1 = inbox().find(x => x.id === bid.id);
  ok(!(b1 && b1.hold && b1.hold.autoEst), 'routeLead gives no automatic estimator clock either', b1 && b1.hold);
  ok(!LQ.plan([b1], [], T + 30 * H, null, []).queue.some(x => x.id === bid.id) && LQ.plan([b1], [], T + 48 * H + 60e3, null, []).queue.some(x => x.id === bid.id), 'the bid lands in 🙋 Unclaimed at 48 h (BEFORE→AFTER PMTEXTONLY: was 30 h)', b1 && b1.hold);
  T = Date.parse('2026-12-16T00:30:00Z');   /* past 5 PM the next work day */
  let rel = null; try { rel = await BI._lib.releaseHolds([]); } catch (e) { rel = { error: String(e && e.message) }; }
  try { await BI._lib.defaultAssign([]); } catch (e) {}
  try { await BI._lib.auto48([]); } catch (e) {}
  b1 = inbox().find(x => x.id === bid.id);
  ok(nobody(b1), 'after 5 PM / 48 h the 10-minute run still gave it to nobody (the switches were ON)', { rel, b1: b1 && { est: b1.estimator, by: b1.assignedBy, hold: b1.hold } });
  const AL = a => AUTO.LIST.find(x => x.key === a) || {};
  ok(AL('lead_auto_assign').retired && AL('lead_auto48').retired, '⚡ "5 PM lead auto-assign" and "48-hour auto-assign" are retired (locked OFF)', [AL('lead_auto_assign'), AL('lead_auto48')].map(x => ({ k: x.key, r: x.retired })));
  ok(/Assignments are always made by a person/.test(AL('lead_auto_assign').desc || '') && /Assignments are always made by a person/.test(AL('lead_auto48').desc || ''), 'their note says "Assignments are always made by a person."');
  ok(!(await AUTO.isOn('lead_auto_assign')) && !(await AUTO.isOn('lead_auto48')), 'a stored ON no longer turns them on (the stored row is kept, not deleted)');
  const h = LA.estHold({ field: 'estimator', name: U.est.name, email: U.est.email, k: 'bid' }, T, 'x', iso(T + H));
  ok(!!h && !h.autoEst && !h.until && !LA.autoOk(h), 'leadsadm: the "lead estimator" exception is gone — only a suggestion, never released by the clock', h);
  ok(!LA.autoOk({ state: 'held', autoEst: true, field: 'estimator', until: iso(T) }), 'an old stored auto hold is never released either');

  console.log('C. "Free estimate — Audreanna Sample — Lake Center MS" → 📥 Lead Inbox createJob (the path the real job used)');
  {
    const W = page();
    W._gcJA = { stamp: p => p };
    vm.runInContext(iifeAt('if (window.__GC_DUPJOB_H__) return;'), W); W.__run();
    vm.runInContext(scriptAround('__GC_PATCH_LD2__'), W); W.__run();
    const lead = { id: 'LEADIN-aud1', inboxId: 'LI-aud1', name: 'Free estimate — Audreanna Sample — Lake Center MS', type: 'Residential', leadKind: 'Residential', source: 'Website', stage: 'New Lead', pm: U.pm.name, pmEmail: U.pm.email, assignedBy: U.o1.name, phone: '(601) 555-0144', address: '1 Sample Rd, Lake Center, MS', createdAt: iso(T - 2 * H) };
    W._crm.leads = [lead]; W._crm.projects = [];
    W._setLeads = f => { W._crm.leads = f(W._crm.leads.slice()) || W._crm.leads; };
    W._setProjects = f => { const n = f(W._crm.projects.slice()); if (Array.isArray(n)) W._crm.projects = n; };
    W._setProjectDocs = f => { f([]); };
    let cj = null; try { const p = W._gcLeadInbox.createJob(lead.id); for (let i = 0; i < 20; i++) { W.__run(); await flush(); } cj = await p; } catch (e) { cj = { error: String(e && e.message) }; }
    const job = W._crm.projects.find(p => p && p.leadId === lead.id);
    ok(!!job, 'the job was made from the lead', cj);
    ok(!!job && job.pm === U.pm.name, 'its PM is the one a person picked on the lead', job && job.pm);
    ok(!!job && !job.estimator && !job.estimatorDefault, 'NO estimator on the residential job (never the Lead Estimator by default)', job && { est: job.estimator, d: job.estimatorDefault });
    MSGS.length = 0; LEDGER = { boot: iso(T - 24 * H), seen: {}, told: {} };
    const jobs = job ? [Object.assign({}, job, { createdAt: iso(T - 60e3) })] : [];
    await JA.sweepCrm(jobs, {});
    const pins = MSGS.filter(m => m.authorName === 'Job assignments');
    ok(pins.some(m => m.role === 'Project Manager' && /@Demo Pm/.test(m.text)), 'the PM gets his 📌', pins.map(m => m.text));
    ok(!pins.some(m => m.role === 'Estimator'), 'no "you are the Estimator" 📌 to anybody', pins.map(m => m.text));
  }

  console.log('D. estimates: no Lead Estimator by default');
  {
    const f = { value: '', options: [], appendChild(){}, insertBefore(){} };
    const W = page({ byId: { 'ej-est': f } });
    W._crm.currentUser = { name: U.o1.name, email: U.o1.email }; W._gcLeadEstimator = () => ({ name: U.est.name, email: U.est.email, label: 'Lead Estimator' });
    vm.runInContext(scriptAround("Always stamp the PM's name on estimates"), W); W.__run();
    ok(f.value !== U.est.name, 'the estimate builder does not fill the Lead Estimator into an empty estimator box', f.value);
    const W2 = page(); W2._gcJA = { stamp: p => p }; vm.runInContext(iifeAt('if (window.__GC_DUPJOB_H__) return;'), W2); W2.__run();
    const np = W2._gcNewJobPeople({ name: 'Sample Kitchen' }, { id: 'L9', type: 'Residential', pm: U.pm.name });
    ok(!np.estimator && !np.byDefault, 'a job made from an estimate gets no default estimator', np);
    const fx = W2._gcFixNewJob({ id: 'PRJx', name: 'Sample Bath', type: 'Residential Reno', pm: U.pm.name, createdBy: U.pm.name }, 'lead');
    ok(!fx.estimator, 'any code-made job: no default estimator', fx.estimator);
    const fx2 = W2._gcFixNewJob({ id: 'PRJy', name: 'Sample Deck', type: 'Residential Reno', pm: U.pm.name, estimator: U.est.name, createdBy: U.pm.name }, 'lead');
    ok(!fx2.estimator, 'a residential job copied with an only-Estimator on it does not keep him (Estimator only does commercial)', fx2.estimator);
    const fx3 = W2._gcFixNewJob({ id: 'PRJz', name: 'Sample Office TI', type: 'Commercial Reno', estimator: U.est.name, createdBy: U.o1.name }, 'lead');
    ok(fx3.estimator === U.est.name, 'a commercial job keeps the estimator a person put on it', fx3.estimator);
  }

  console.log('E. a PM\'s own lead; an admin\'s commercial lead');
  {
    const mk = who => { const W = page(); W._gcMeUser = () => who; W.__GC_AUTH__ = { email: () => who.email, isAdmin: () => /admin/i.test(who.role) };
      W._gcLeadEstimator = () => ({ name: U.est.name, email: U.est.email, label: 'Lead Estimator' });
      W.GCPmTrackCore = { userNamed: (l, n) => l.find(u => u.name === n) || null, isPmRole: u => /project manager/i.test(u && u.role), creditRule: () => ({ source: 'company', why: 'GrayCo lead — seen before (made-up record)' }),
        pendingFields: (n, why) => ({ ownLeadClaim: { pm: n, state: 'pending', why } }), withHistory: (a, b) => b };
      W._gcLeadHoldCore = { companyFields: (why) => ({ commissionSource: 'company', leadSourceWhy: why }) };
      vm.runInContext(scriptAround('W._gcSelfStamp = function'), W); return W; };
    const Wp = mk(U.pm);
    const kirby = Wp._gcSelfStamp({ id: 'LKIRBY1', name: 'Kirby Sample Laundry', type: 'Residential', address: '2 Sample Ln, Memphis, TN' }, 'lead', 'leads');
    ok(kirby.pm === U.pm.name, 'the PM who entered his own lead is its PM (even when the address was seen before)', { pm: kirby.pm });
    ok(!kirby.estimator, 'no Estimator on the PM\'s residential lead', kirby.estimator);
    ok(kirby.holdSkip === true && !kirby.hold, 'it never goes to the lead routing / hold (not the shared lead system)', { hs: kirby.holdSkip, hold: kirby.hold });
    const unq = { id: 'LI-k', leadId: kirby.id, title: kirby.name, type: 'Residential', status: 'new', receivedAt: iso(T - 30 * H), pm: kirby.pm, pmEmail: U.pm.email, contact: { name: 'Kirby Sample' }, websiteLead: true };
    ok(!LQ.plan([unq], [], T, null, []).queue.length, 'not in 🙋 Unclaimed');
    const Wa = mk(U.o1);
    const com = Wa._gcSelfStamp({ id: 'LCOM1', name: 'Sample Plaza tenant finish', type: 'Commercial' }, 'lead', 'leads');
    ok(!com.pm && !com.estimator && !(com.hold && com.hold.autoEst), 'an admin\'s commercial lead: nobody on it, no estimator', { pm: com.pm, est: com.estimator, hold: com.hold });
    ok(!/estHold\(/.test(HTML.slice(HTML.indexOf('function formOk(z, prev, say)'), HTML.indexOf('function formOk(z, prev, say)') + 4000)), 'the Lead Pipeline "+ Add" form no longer starts the lead estimator\'s clock');
  }

  console.log('F. by hand still works');
  {
    MSGS.length = 0; LEDGER = { boot: iso(T - 24 * H), seen: {}, told: {} };
    const job = { id: 'PRJ-com1', name: 'Sample Plaza tenant finish', type: 'Commercial Reno', status: 'bidding', estimator: U.est.name, estimatorEmail: U.est.email, createdAt: iso(T - 40 * H),
      assignLog: [{ field: 'estimator', to: U.est.name, by: U.o1.name, at: iso(T - 60e3) }] };
    await JA.sweepCrm([job], {});
    ok(MSGS.some(m => m.authorName === 'Job assignments' && m.role === 'Estimator' && /@Demo Est/.test(m.text)), 'an admin puts the Estimator on a commercial job → his 📌 is posted', MSGS.map(m => m.text));
    const it = () => [{ id: 'LI-res1', title: 'Sample porch', type: 'Residential', status: 'imported', receivedAt: iso(T - 40 * H), websiteLead: true, contact: { name: 'Pat Sample' }, lq: { queuedAt: iso(T - H) } }];
    const list1 = it(); const c1 = LQ.claimIn(list1, 'LI-res1', { name: U.est.name, email: U.est.email }, 'estimator', T, []);
    ok(!!c1 && !c1.ok && /commercial/i.test(c1.error || ''), 'an estimator cannot take a residential lead ("Estimator only does commercial")', c1);
    const list2 = it(); const c2 = LQ.giveIn(list2, 'LI-res1', { name: U.est.name, email: U.est.email }, 'estimator', '👤 Sent by an admin', T, []);
    ok(!!c2 && c2.ok && list2[0].estimator === U.est.name, 'an admin may still give it to him by hand (override)', c2 && c2.error);
  }

  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack || e); process.exit(2); });
