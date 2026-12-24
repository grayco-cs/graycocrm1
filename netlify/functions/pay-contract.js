// netlify/functions/pay-contract.js — patch PAYCONTRACT (owner 12/11): "💵 Pay from contract". An employee contract / offer letter / pay
// agreement / raise letter (PDF or photo, stored in the CRM's file store like the W-4) is read by the existing AI helper (_lib/ai.js) into a
// STRUCTURED PAY PLAN (_lib/payplan.js judge: NO GUESSING — every number must stand in the quoted contract words, words vs figures must agree,
// two numbers for the same pay are flagged, never chosen). Every version is kept with its effective date (archive, never purge).
// NOTHING read here is used for pay until an ADMIN confirms each component (who / when kept); "Needs your answer" questions are saved with
// the plan as addendum notes. This function never pays, never changes payroll, never texts or e-mails, and never logs pay.
//
//   GET  ?ping=1                     → { ok, ready }
//   GET  ?person=<people-list id>    → { ok, versions }
//   GET  ?all=1                      → { ok, people: { <id>: versions } }          (the payroll view's explained lines)
//   POST { action: 'read', person, name, ref, fileName }  → reads the paper → a new version (draft until confirmed) → { ok, plan }
//   POST { action: 'confirm', person, plan, comp }       → ✅ the admin read it side by side with the words (conflict: the others are set aside)
//   POST { action: 'aside', person, plan, comp, note }   → set aside (kept, never used)
//   POST { action: 'fix', person, plan, comp, params, note } → the admin's own numbers (an admin fix, kept with the note and what it was) — confirm after
//   POST { action: 'answer', person, plan, q, answer }   → the admin's answer to a "Needs your answer" question (addendum note)
//   POST { action: 'effective', person, plan, date }     → the date this version takes effect
//   POST { action: 'kind', person, plan, kind }          → 'replaces' (a full contract) | 'amends' (a raise letter: replaces only what it names)
//   POST { action: 'archive' | 'restore', person, plan } → archived versions are kept and never used
//   POST { action: 'tba', job, jobName, decision: 'assign' | 'skip' | 'clear', person, personName } → "Estimator TBA — owner assigns" (admins)
// WHO — CONTRACTADMIN (owner 12/14, replaces answer 1 for contracts): "Contracts are ADMIN ONLY, they can see pay though." Only an ADMIN
// (by role) reads a contract (its versions, words, terms, file), adds a paper, or changes anything here. The office / payroll grant gets:
//   GET ?all=1 → { ok, adminOnly: true, people: {}, onFile: { <id>: true }, tba }  (who HAS a contract — never what it says)
//   POST { action: 'commission', person, from, to, payDate, jobs, allJobs } → the commission AMOUNTS per job from the confirmed contract,
//        figured here on the server (_lib/payreview.js commissionPlan), with the terms taken out (payOnly). Admins get the full lines.
//   GET ?person=… and every other POST → 403 "Contracts are admin only."
// (was) WHO (owner answer 1, 12/13): the admins and THE OFFICE (gc_staff role / profile office, the office rule in _lib/office-access.js, or the
// payroll grant) see everything here and may add a paper to be read (preparing payroll). Confirm / set aside / fix / answer / effective date /
// kind / archive and the Estimator-TBA decision are ADMINS ONLY (staff-role.js). Never a PM, crew, the Marketing Manager, subs or customers.
// Store: service-only gc_lead_inbox_kv "gc_paycontract" { people: { <id>: { name, versions: [plan] } } } (compare-and-set).
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const SR = require('./_lib/staff-role.js');
const PP = require('./_lib/payplan.js');
const PRC = require('./_lib/payreview.js');   /* CONTRACTADMIN: the one commission calculator + payOnly */
const ADMIN_ONLY = 'Contracts are admin only — the office sees the pay (Run Payroll, ADP hand-off), not the contract.';
function env(k){ return String(process.env[k] == null ? '' : process.env[k]).trim(); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ const t = s(v).replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
function AI(){ return require('./_lib/ai.js'); }   /* looked up at call time (tests replace ask) */
const KEY = 'gc_paycontract';
const NOKEY = 'server reader not set up (ANTHROPIC_API_KEY is not set on Netlify)';
const MEDIA = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const PID = /^[A-Za-z0-9_.:@-]{1,80}$/;

/* ── who: 'admin' | 'office' | '' — by role, active, never the Marketing Manager ── */
async function allowed(who){
  if (!who || who.ok === false) return '';
  if (who.marketing === true || low(who.role) === 'marketing') return '';
  const OA = require('./_lib/office-access.js');
  let row = null; try { row = await OA.staffRow(who.email); } catch (e) { row = null; }
  if (row && (row.active === false || low(row.profile) === 'marketing' || row.mkt_active === true)) return '';
  if (SR.isAdmin(who) || !!(row && SR.isAdmin(Object.assign({}, row, { ok: true })))) return 'admin';
  if (row && row.payroll === true) return 'office';
  try { if (await OA.officeOrAdmin(who, row !== null ? { row: row } : undefined)) return 'office'; } catch (e) {}
  return '';
}

/* ── the file (the CRM's own file store, with the service key — as contract-read fetches it) ── */
async function fileBuf(ref){
  const m = /^sb:crm-files\/([0-9a-f]{64})\.([a-z0-9]{1,5})$/.exec(s(ref)); if (!m) return null;
  const k = env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), url = (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
  const h = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k) ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k };
  try { const r = await fetch(url + '/storage/v1/object/crm-files/' + m[1] + '.' + m[2], { headers: h }); if (!r.ok) return null; return { buf: Buffer.from(await r.arrayBuffer()), ext: m[2] }; } catch (e) { return null; }
}

/* ── the store: service-only, compare-and-set ── */
function sbUrl(){ return (env('SUPABASE_URL') || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function H(extra){ const k = env('SUPABASE_SERVICE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY'), h = { apikey: k, 'Content-Type': 'application/json' }; if (/^[\w-]+\.[\w-]+\.[\w-]+$/.test(k)) h.Authorization = 'Bearer ' + k; return Object.assign(h, extra || {}); }
const dbStore = {
  async read(){
    const r = await fetch(sbUrl() + '/rest/v1/gc_lead_inbox_kv?select=value,updated_at&key=eq.' + KEY, { headers: H() });
    if (!r.ok) throw new Error('store read ' + r.status);
    const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
    let v = row ? row.value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    return { exists: !!row, v: v, at: row ? s(row.updated_at) : '' };
  },
  async write(cur, value){
    const at = new Date().toISOString();
    const r = cur.exists
      ? await fetch(sbUrl() + '/rest/v1/gc_lead_inbox_kv?key=eq.' + KEY + '&updated_at=eq.' + encodeURIComponent(cur.at), { method: 'PATCH', headers: H({ Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: at }) })
      : await fetch(sbUrl() + '/rest/v1/gc_lead_inbox_kv', { method: 'POST', headers: H({ Prefer: 'return=minimal' }), body: JSON.stringify({ key: KEY, value: value, updated_at: at }) });
    if (!r.ok) { if (r.status >= 500) throw new Error('store write ' + r.status); return false; }
    if (cur.exists) { const rows = await r.json().catch(() => []); return Array.isArray(rows) && rows.length > 0; }
    return true;
  }
};
function store(){ return exports._store || dbStore; }
function load(v){ const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; return { people: o.people && typeof o.people === 'object' ? o.people : {}, tba: o.tba && typeof o.tba === 'object' && !Array.isArray(o.tba) ? o.tba : {} }; }
/* Estimator TBA — owner assigns (owner answer 2): an admin picks the person or skips; every change is kept in the job's history */
const JID = /^[A-Za-z0-9_.:@-]{1,80}$/;
function tba(st, b, who){
  const job = s(b.job), d = s(b.decision); if (!JID.test(job)) return { err: 'bad', error: 'No job.' };
  if (!/^(assign|skip|clear)$/.test(d)) return { err: 'bad', error: 'Pick the person or skip.' };
  if (d === 'assign' && !PID.test(s(b.person))) return { err: 'bad', error: 'Pick the person.' };
  const now = new Date().toISOString(), by = s(who.name) || s(who.email), cur = st.tba[job] || {};
  const rec = { decision: d === 'clear' ? '' : d, person: d === 'assign' ? s(b.person) : '', personName: d === 'assign' ? clip(b.personName, 80) : '', jobName: clip(b.jobName, 120) || s(cur.jobName), by: by, at: now };
  rec.history = arr(cur.history).concat([{ decision: d, person: rec.person, personName: rec.personName, by: by, at: now }]).slice(-50);
  st.tba[job] = rec;
  return { tba: rec, job: job };
}
async function getState(){ const cur = await store().read(); return load(cur.v); }
async function cas(change){
  for (let i = 0; i < 6; i++) {
    const cur = await store().read();
    const st = load(cur.v && JSON.parse(JSON.stringify(cur.v)));
    const r = change(st);
    if (r && r.err) return r;
    if (await store().write(cur, st)) return Object.assign({ ok: true }, r || {});
    await new Promise(res => setTimeout(res, 60 + Math.floor(Math.random() * 200)));
  }
  return { err: 'busy' };
}

/* ── the reader ── */
const COMP_TYPES = Object.keys(PP.TYPES).filter(t => t !== 'terms');
const TOOL = { name: 'pay_plan', description: 'Every way this employee / worker is paid under this contract, offer letter, pay agreement or raise letter, with the exact words.',
  input_schema: { type: 'object', properties: {
    document_kind: { type: 'string', enum: ['contract', 'amendment'], description: '"amendment" for a raise letter / addendum / change that only changes some pay; "contract" for a full contract or offer letter' },
    terms: { type: 'object', description: 'each { value, quote, page } — value "" when the paper does not say', properties: {
      worker_type: { type: 'object', properties: { value: { type: 'string', description: '"W-2" or "1099" exactly as stated, else ""' }, quote: { type: 'string' }, page: { type: ['integer', 'null'] } } },
      pay_frequency: { type: 'object', properties: { value: { type: 'string', description: 'weekly / biweekly / semimonthly / monthly as stated, else ""' }, quote: { type: 'string' }, page: { type: ['integer', 'null'] } } },
      start_date: { type: 'object', properties: { value: { type: 'string', description: 'YYYY-MM-DD' }, quote: { type: 'string' }, page: { type: ['integer', 'null'] } } },
      effective_date: { type: 'object', properties: { value: { type: 'string', description: 'YYYY-MM-DD' }, quote: { type: 'string' }, page: { type: ['integer', 'null'] } } },
      end_date: { type: 'object', properties: { value: { type: 'string', description: 'YYYY-MM-DD' }, quote: { type: 'string' }, page: { type: ['integer', 'null'] } } } } },
    components: { type: 'array', description: 'one item per way of paying. Anything that does not fit a type → type "other" with its words. Never drop a pay term.', items: { type: 'object', properties: {
      type: { type: 'string', enum: COMP_TYPES },
      label: { type: 'string', description: 'a short name, e.g. "Probation rate", "Truck allowance"' },
      quote: { type: 'string', description: 'the exact words of the paper for this pay, character for character, including every number (at most 400 characters)' },
      page: { type: ['integer', 'null'], description: '1 = first page' },
      confident: { type: 'boolean', description: 'true only when the words are clear and state every number used' },
      conflict: { type: 'boolean', description: 'true when the paper states a different number for this same pay somewhere else' },
      effective_date: { type: 'string', description: 'YYYY-MM-DD when this part starts (e.g. a raise after probation), else ""' },
      end_date: { type: 'string', description: 'YYYY-MM-DD when this part ends (e.g. the end of probation), else ""' },
      params: { type: 'object', description: 'only numbers printed in the quote — never worked out. Percent as a number (5 for 5%). By type: ' +
        'hourly {rate, ot_multiplier, ot_after_weekly, ot_after_daily, exempt}; salary {annual | per_period, exempt}; day_rate {rate, half_day_rate}; ' +
        'piece_rate {rate, unit: "square"|"LF"|"SF"|"job"|…}; per_diem {rate, per: "day_worked"|"night_away"|"week"}; allowance {amount, per: "period"|"week"|"month"|"year", kind: "vehicle"|"phone"|"tool"|…}; ' +
        'mileage {rate}; commission {pct, basis: "contract"|"gross_profit"|"collected", jobs: "sold"|"pm"|"sold_or_pm"|"all", earned: "signed"|"completed"|"collected", pay_when: "earned"|"collected"|"paid_in_full", profit_definition}; ' +
        'tiered_commission {tiers: [{from, to, pct}], basis, jobs, earned, measure: "period"|"month"|"year", mode: "marginal"|"whole"}; ' +
        'bonus {kind: "fixed"|"performance"|"profit_share"|"retention", amount, pct, target_metric, target_value, per, dates: [{date, amount}]}; ' +
        'draw {amount, per, recoverable}; minimum {amount, per}; cap {amount, per, applies_to: "commission"|"total"}; holdback {pct, release_days, release_when}; ' +
        'clawback {days, pct, on: "callback"}; raise {applies_to: "hourly"|"salary"|"day_rate", rate | annual | pct_increase} with effective_date; other {}. Leave out what is not printed.' },
      notes: { type: 'string', description: 'one short line when something is unclear' } }, required: ['type', 'quote', 'confident'] } },
    questions: { type: 'array', description: 'what the admin must answer because the paper does not say (e.g. commission on "profit" but profit is not defined)', items: { type: 'object', properties: { question: { type: 'string' }, component_index: { type: ['integer', 'null'] } } } },
    notes: { type: 'string' } },
    required: ['components'] } };
const PROMPT = 'This file is an employee contract, offer letter, pay agreement or raise letter that a construction company (GrayCo Construction Services) filed for one of its people. ' +
  'Call the pay_plan tool once. List EVERY way this person is paid, each as its own component with the exact words. Copy exactly what is printed — never guess, never work a number out, never fill in a usual value. ' +
  'When a number is written in words and figures, copy both in the quote. When the paper states two different numbers for the same pay, list both and set conflict true on each. ' +
  'A probation rate and the raise after it are two components with their dates. Anything that does not fit a type is type "other" with its words. ' +
  'When the paper leaves something open that pay depends on (what "profit" means, when commission is earned, overtime), add a question instead of assuming.';

async function read(o){
  const ai = AI();
  if (!ai.ready()) return { state: 'nokey', why: NOKEY };
  const f = o.file; if (!f || !f.buf || !f.buf.length) return { state: 'none', why: 'the file could not be opened' };
  const media = MEDIA[f.ext]; if (!media) return { state: 'none', why: 'only a PDF or a picture can be read' };
  if (f.buf.length > 20 * 1048576) return { state: 'none', why: 'the file is over 20 MB' };
  let text = ''; if (f.ext === 'pdf') { try { text = require('./_lib/pdftext.js').text(f.buf, { maxChars: 80000 }); } catch (e) { text = ''; } }
  const r = await ai.ask({ tool: TOOL, maxTokens: 6000, effort: 'medium', timeoutMs: 25000, content: [{ type: media === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: media, data: f.buf.toString('base64') } }, { type: 'text', text: PROMPT }] });
  if (!r || !r.ok) { const w = s(r && r.why); return /ANTHROPIC_API_KEY/.test(w) ? { state: 'nokey', why: NOKEY } : { state: 'err', why: clip(w || 'the reader did not answer', 120) }; }
  if (!r.out || !Array.isArray(r.out.components)) return { state: 'none', why: 'no pay terms were found in this paper' };
  return { state: 'ok', plan: PP.judge(r.out, text), scan: f.ext !== 'pdf' || !text };
}

function findPlan(st, person, planId){ const P = st.people[person]; const v = P && arr(P.versions).find(x => x && x.id === planId); return v ? { P: P, v: v } : null; }
function act(st, b, who){
  const person = s(b.person), f = findPlan(st, person, s(b.plan)); if (!f) return { err: 'notfound' };
  const v = f.v, now = new Date().toISOString(), by = s(who.name) || s(who.email);
  const comp = b.comp ? arr(v.components).find(c => c && c.id === s(b.comp)) : null;
  if (b.comp && !comp) return { err: 'notfound' };
  v.log = arr(v.log).concat([{ action: b.action, comp: comp ? comp.id : '', q: s(b.q), by: by, at: now }]).slice(-200);
  if (b.action === 'confirm') {
    if (comp.state === 'check') return { err: 'check', error: 'The numbers are not in the quoted words — type the right numbers (✏ Fix) or set it aside.' };
    if (comp.setAside) return { err: 'aside', error: 'It was set aside — restore it first.' };
    if (comp.state === 'conflict' && comp.numbersOk === false) return { err: 'check', error: 'The numbers are not in the quoted words — ✏ Fix it first.' };
    comp.confirm = { by: by, at: now };
    if (comp.state === 'conflict' && comp.group) arr(v.components).forEach(c => { if (c !== comp && c.group === comp.group && !c.setAside) { c.setAside = { by: by, at: now, note: 'the admin chose ' + (comp.label || comp.id) }; c.confirm = null; } });
    return { plan: v };
  }
  if (b.action === 'aside') { if (b.undo === true) comp.setAside = null; else { comp.setAside = { by: by, at: now, note: clip(b.note, 200) }; comp.confirm = null; } return { plan: v }; }
  if (b.action === 'fix') {
    const note = clip(b.note, 300); if (!note) return { err: 'bad', error: 'Say why (where the right number comes from).' };
    if (!b.params || typeof b.params !== 'object') return { err: 'bad', error: 'No numbers sent.' };
    comp.adminFix = { by: by, at: now, note: note, was: comp.params };
    comp.params = JSON.parse(JSON.stringify(b.params)); comp.state = 'admin'; comp.numbersOk = true; comp.confirm = null; comp.why = 'numbers typed by ' + by + ': ' + note;
    if (comp.group) arr(v.components).forEach(c => { if (c !== comp && c.group === comp.group && !c.setAside) { c.setAside = { by: by, at: now, note: 'replaced by the admin fix on ' + (comp.label || comp.id) }; c.confirm = null; } });
    return { plan: v };
  }
  if (b.action === 'answer') {
    const q = arr(v.questions).find(x => x && x.id === s(b.q)); if (!q) return { err: 'notfound' };
    const a = clip(b.answer, 1000); if (!a) return { err: 'bad', error: 'Type the answer.' };
    q.answer = a; q.by = by; q.at = now; return { plan: v };
  }
  if (b.action === 'effective') { const d = s(b.date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return { err: 'bad', error: 'Pick a date.' }; v.effective = d; v.effectiveBy = { by: by, at: now }; arr(v.questions).forEach(q => { if (!q.compId && /start|effective/i.test(q.q) && !s(q.answer)) { q.answer = 'From ' + d; q.by = by; q.at = now; } }); return { plan: v }; }
  if (b.action === 'kind') { if (!/^(replaces|amends)$/.test(s(b.kind))) return { err: 'bad' }; v.kind = s(b.kind); return { plan: v }; }
  if (b.action === 'archive' || b.action === 'restore') { v.status = b.action === 'archive' ? 'archived' : 'active'; v.archivedBy = b.action === 'archive' ? { by: by, at: now } : null; return { plan: v }; }
  return { err: 'bad', error: 'Unknown action.' };
}
const CODE = { notfound: 404, bad: 400, check: 409, aside: 409, busy: 503 };

exports.handler = async function(event){
  event = event || {};
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers: JH, body: '' };
  const who = await (exports._auth || require('./portal.js')._core.gcStaffAuth)(event);
  if (!who || !who.ok) return J((who && who.statusCode) || 401, { ok: false, error: (who && who.error) || 'Sign in first.' });
  const lvl = await (exports._allowed || allowed)(who);
  if (!lvl) return J(403, { ok: false, error: 'Contracts are admin only.' });
  const qs = event.queryStringParameters || {};
  try {
    if (event.httpMethod === 'GET') {
      if (qs.ping) return J(200, { ok: true, ready: AI().ready() });
      const st = await getState();
      if (qs.all && lvl !== 'admin') { const on = {}; Object.keys(st.people).forEach(k => { if (arr(st.people[k].versions).some(v => v && v.status !== 'archived')) on[k] = true; }); return J(200, { ok: true, adminOnly: true, people: {}, onFile: on, tba: st.tba, canAct: false }); }   /* CONTRACTADMIN */
      if (qs.all) { const out = {}; Object.keys(st.people).forEach(k => { out[k] = arr(st.people[k].versions); }); return J(200, { ok: true, people: out, tba: st.tba, canAct: lvl === 'admin' }); }
      if (lvl !== 'admin') return J(403, { ok: false, adminOnly: true, error: ADMIN_ONLY });   /* CONTRACTADMIN: one person's contract — admins only */
      const person = s(qs.person); if (!PID.test(person)) return J(400, { ok: false, error: 'No person.' });
      return J(200, { ok: true, versions: arr(st.people[person] && st.people[person].versions), canAct: lvl === 'admin' });
    }
    if (event.httpMethod !== 'POST') return J(405, { ok: false, error: 'GET or POST.' });
    let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request' }); }
    if (b.action === 'commission') {   /* CONTRACTADMIN: the pay from the contract, figured here — the office never gets the contract */
      const person = s(b.person); if (!PID.test(person)) return J(400, { ok: false, error: 'No person.' });
      const from = s(b.from).slice(0, 10), to = s(b.to).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return J(400, { ok: false, error: 'No pay period.' });
      const jobs = arr(b.jobs).slice(0, 5000), allJobs = arr(b.allJobs).slice(0, 5000);
      const st = await getState(), vers = arr(st.people[person] && st.people[person].versions);
      const c = PRC.commissionPlan({ versions: vers, payplan: PP, from: from, to: to, payDate: s(b.payDate).slice(0, 10), jobs: jobs, allJobs: allJobs });
      return J(200, { ok: true, commission: lvl === 'admin' ? c : PRC.payOnly(c, allJobs) });
    }
    if (lvl !== 'admin') return J(403, { ok: false, adminOnly: true, error: ADMIN_ONLY });   /* CONTRACTADMIN (owner 12/14): adding a paper, confirming, fixing terms — admins only */
    if (b.action === 'tba') { const t = await cas(st => tba(st, b, who)); if (t.err) return J(CODE[t.err] || 400, { ok: false, error: t.error || t.err }); return J(200, { ok: true, job: t.job, tba: t.tba }); }
    const person = s(b.person); if (!PID.test(person)) return J(400, { ok: false, error: 'No person.' });
    if (b.action === 'read') {
      if (!/^sb:crm-files\/[0-9a-f]{64}\.[a-z0-9]{1,5}$/.test(s(b.ref))) return J(400, { ok: false, error: 'No file was sent.' });
      if (!AI().ready()) return J(200, { ok: true, read: { state: 'nokey', why: NOKEY } });
      const f = await (exports._t.fileBuf)(b.ref);
      const rd = await read({ file: f });
      if (rd.state !== 'ok') return J(200, { ok: true, read: { state: rd.state, why: rd.why } });
      const now = new Date().toISOString(), by = s(who.name) || s(who.email);
      const r = await cas(st => {
        const P = st.people[person] = st.people[person] || { versions: [] }; P.name = clip(b.name, 80) || P.name || '';
        const n = arr(P.versions).reduce((m, x) => Math.max(m, +x.version || 0), 0) + 1;
        const plan = Object.assign(rd.plan, { id: 'pv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), version: n, file: { ref: s(b.ref), name: clip(b.fileName, 120) }, readAt: now, readBy: by, scan: !!rd.scan, log: [{ action: 'read', by: by, at: now }] });
        P.versions = arr(P.versions).concat([plan]);
        return { plan: plan };
      });
      if (r.err) return J(CODE[r.err] || 400, { ok: false, error: r.error || r.err });
      return J(200, { ok: true, read: { state: 'ok' }, plan: r.plan });
    }
    const r = await cas(st => act(st, b, who));
    if (r.err) return J(CODE[r.err] || 400, { ok: false, error: r.error || (r.err === 'notfound' ? 'Not found.' : r.err === 'busy' ? 'Busy — try again.' : 'Bad request') });
    return J(200, { ok: true, plan: r.plan });
  } catch (e) { return J(503, { ok: false, error: 'Could not reach the pay store just now — try again.' }); }   /* never the pay, never the file, in an error */
};
exports._t = { allowed: allowed, read: read, act: act, tba: tba, fileBuf: fileBuf, TOOL: TOOL, PROMPT: PROMPT, NOKEY: NOKEY, KEY: KEY };
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
