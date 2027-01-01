/* ============================================================================
   GrayCo — GC PAPERWORK READY WHEN A JOB IS APPROVED.   netlify/functions/_lib/gcdocs.js   (patch GCDOCS, owner 12/14)

   Owner: "For other GCs I need to already have schedule of values, W-9 and COIs ready in the portal when a job is approved. As soon
   as it's approved send a request to our insurance, make a W-9, and fill out a schedule of values based on our estimate."
   Owner (later, same day): when GrayCo is the GC for a client, the same set as soon as the client approves / signs the PROPOSAL.

   THE TRIGGER (once per job — the ledger gc_gcdocs, service-only store; re-saves never fire again):
     (a) a job whose customer is a General Contractor (gcp.js isGcJob: job.gcJob / hiredBy gc / customer type 'gc') reaches Approved
         (approved / sold / signed / won — or later: active / in progress, when the sweep saw it first there), manual or automatic;
     (b) ANY customer's proposal / estimate is approved or signed (portal signature → portal-sign.js calls trigger() at once;
         e-sign / staff marks it accepted → the estimate's status, job.estSigned — the sweep).
     Both → ONE set. Seen by: portal-sign.js (instant), gcdocs-scheduled.js (every 15 min), the job page strip ("Start now").
     BASELINE: the first sweep after release records every job that ALREADY qualifies and does nothing for them — old jobs never
     e-mail the insurer by themselves (the strip's "Start now" does it on purpose). History / imported / data-entry jobs: never.
   THE THREE STEPS
     1. COI — an e-mail to OUR insurance agent only (⚙ Admin → 🛡 Insurance setting, via _lib/coireq.js send(): the [COI-XXXXXX] tag,
        Cc office@, the agent's reply is matched and filed in the job's Files & Docs by the existing COI flow). Certificate holder =
        the customer's legal name + address from the customer record. Additional insured / waiver of subrogation / primary and
        non-contributory ONLY when the job's own contract papers say so (wording(): the words read from the job's contract papers
        / the contract reader's quotes / the billing reader's quotes). Data-entry mode does NOT hold it (it is to our insurer — the
        custquiet tag 'insurer', pause.js); mailguard still counts it. No agent address → ONE ✅ Approvals card to an admin "Add
        your insurance agent's e-mail" and nothing is sent (approving the card after adding it sends the waiting requests).
        COI back (coireq onInbound → onCoiReceived) → on the job, in THAT customer's portal documents. Not back in 2 business days
        → a card to an admin (approve = one follow-up request to the agent).
     2. W-9 — GrayCo's current W-9 made from the company tax profile kept server-side (_lib/w9auto.js dated(): the service-only
        store; the TIN is never logged, never in a page / portal JSON). Missing details or no saved signature → ONE card to an admin;
        nothing posted. Ready → in THAT customer's portal documents at once (only that job's portal links; staff).
     3. SCHEDULE OF VALUES — a DRAFT from the job's approved (else sent) estimate: one line per scope section (the estimate's own
        section / category totals — GrayCo's own prices only, never a sub's), retainage % from the job's billing setup (billmethods
        default). The lines must add up to the contract amount EXACTLY; anything missing or off → ⚠ on the draft (never a made-up
        line or plug). ✅ Approvals card (the job's PM, else an admin) → approved only when there is no ⚠ → posted to the customer's
        portal (a PDF) and handed to the CRM page as the job's schedule of values (srvapply set_billing { sovOnly }) — the pay app
        builder bills from it. Never shown before approval.
   💵 PAY ON COMPLETION (Estimate Builder → job.payOnCompletion / drawPlan 'oncomp'): a client's schedule of values is skipped (the strip
     still offers a one-line one); a GC's is ONE line = the contract amount. The job reaching Complete (or 100 %) → ONE "🧾 Final invoice
     draft" card (draw_draft → the CRM page makes the DRAFT invoice → the normal invoice approval): contract + approved change orders −
     already invoiced; no contract → "enter value".
   HOMEOWNERS (patch HOMEPAPERS, owner 12/28): a homeowner's job gets the W-9 only; the COI request and the schedule of values are made when
     someone asks ("Add" on the job's strip). GC, commercial, public, property-manager and insurance jobs: all three, as before. Papers
     already made stay. A homeowner's job that turns out to be a claim (or a company) later gets the two then.
   Customer contact: none of this e-mails or texts a customer. Tests swap _D.
   ========================================================================== */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_gcdocs';
const WHO = { email: 'office@grayco-cs.com', name: 'GrayCo CRM' };
const REAL = /^(approved|sold|signed|won|active|in[ _-]?progress)$/;
const DEAD = /lost|dead|cancel|archiv|declin|void|deleted/i;
const EST_OK = /accept|signed|won|approved|contract/;
const BIZ_DAYS = 2;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s%]/g, '')); return isFinite(x) ? x : 0; }
function cents(v){ return Math.round(num(v) * 100); }
function r2(v){ return Math.round(num(v) * 100) / 100; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ const x = r2(v); return (x < 0 ? '-$' : '$') + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function safeId(v){ return s(v).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60); }
function L(){ return require('../bid-inbox.js')._lib; }
function C(){ return require('../portal.js')._core; }
function G(){ return require('./gcp.js'); }
function Q(){ return require('./coireq.js'); }
function W9(){ return require('./w9auto.js'); }
function BC(){ return require('../../../billmethods-core.js'); }

const _D = {
  now: function(){ return Date.now(); },
  kvGet: function(k){ return L().kvGet(k); },
  kvCas: function(k, f){ return L().kvCas(k, f); },
  crm: function(){ return C().crmData(true); },
  queue: function(o){ return C().queueApproval(o); },
  pmOf: function(data, p){ try { return C().pmOf(data, p); } catch (e) { return null; } },
  coiCfg: function(){ return Q().cfg(); },
  coiSend: function(b){ return require('./custquiet.js').run('insurer', function(){ return Q().send(b, WHO); }); },
  w9: function(){ return W9().dated({}); },
  store: async function(buf, name){ const m = await L().storeFile(buf, 'application/pdf', name); if (!m || !m.ref || m.stored === false) throw new Error('could not keep the file'); return m.ref; },
  signRefs: function(refs){ return C().signRefs(refs); },
  applyRec: function(item){ return require('./srvapply.js').onApproved(item); },
  jobMsg: async function(m){ try { const w = await C().kvListUpdate('gc_job_messages', function(l){ return l.some(function(x){ return x && x.id === m.id; }) ? null : { list: l.concat([m]), check: function(l2){ return l2.some(function(x){ return x && x.id === m.id; }); } }; }); return !!(w && w.ok); } catch (e) { return false; } },
  pdf: function(lines){ return G().simplePdf(lines); }
};

function iso(){ return new Date(_D.now()).toISOString(); }
function ymdC(ms){ const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).forEach(function(x){ p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; }
/* n business days after a moment (Mon–Fri, Central) */
function bizAfter(at, n){
  let t = Date.parse(at); if (!isFinite(t)) return 0;
  let left = n;
  while (left > 0) { t += 86400e3; const d = new Date(ymdC(t) + 'T12:00:00Z').getUTCDay(); if (d !== 0 && d !== 6) left--; }
  return t;
}

/* ── which jobs ── */
function stOf(p){ return low(p && (p.status || p.stage || p.jobStatus)); }
function history(p){ return !!p && (/^QB_/.test(s(p.id)) || !!p.dataEntry || p.importedHistory === true || p.historyOnly === true || p.noSend === true || p.noAutomations === true || s(p.createdVia) === 'invoice-entry'); }
function gone(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || DEAD.test(stOf(p)); }
function estsOf(data, p){ return arr(data && data.estimates).filter(function(e){ return s(e.pid || e.projectId || e.jobId) === s(p.id) && e._isDraft !== true && e.deleted !== true && !DEAD.test(low(e.status)); }); }
function signedEst(data, p){
  const e = estsOf(data, p).filter(function(x){ return EST_OK.test(low(x.status)) || !!x.signedAt || !!x.acceptedAt; });
  if (e.length) return e.sort(function(a, b){ return s(b.signedAt || b.acceptedAt || b.updatedAt).localeCompare(s(a.signedAt || a.acceptedAt || a.updatedAt)); })[0];
  return null;
}
function isGc(data, p){ try { return G().isGcJob(data, p); } catch (e) { return false; } }
/* patch HOMEPAPERS: a plain homeowner's job? Anything that says GC, company, public, property manager, program or insurance = no; when it cannot be told = no
   (then every paper is made, as before) */
const HOME_NOT = /commercial|industrial|\bgc\b|general contractor|business|tenant|\bti\b|government|municipal|public|county|city of|school|church|non-?profit|institution|multi-?family|apartment|\bhoa\b|retail|warehouse|hotel|restaurant|office|property.?manag|program/i;
function homeowner(data, p){
  if (!p) return false;
  try {
    if (isGc(data, p) || p.isCommercial === true || p.commercial === true || C().insJobOf(data, p) || C().commercialKind(data, p)) return false;
    const R = require('./insrule.js'), J = require('./job-auto.js'), c = custOf(data, p) || {};
    if (R.ofJob(p, R.leadOf(p, arr(data && data.leads))) || (p.isInsurance !== false && J.groupOf(p) === 'insurance')) return false;
    if (HOME_NOT.test([p.type, p.jobType, p.projectType, p.category, p.kind, p.segment, p.customerType, p.division, p.sector, p.market].map(s).join(' '))) return false;
    if (s(c.type || c.kind) && !/^(home|res|owner|individual|person|customer|client|insur|private)/i.test(s(c.type || c.kind))) return false;
    return !require('./portalteam.js').commercial(Object.assign({}, p, { jobType: '' }), c);
  } catch (e) { return false; }
}
const HOME_SKIP = function(){ return { state: 'skipped', home: true, at: iso() }; };
function qualify(data, p){
  if (!p || !s(p.id) || gone(p) || history(p)) return { ok: false };
  const gc = isGc(data, p);
  if (gc && REAL.test(stOf(p))) return { ok: true, why: 'gc_approved', kind: 'gc' };
  if (signedEst(data, p) || (p.estSigned && num(p.estSigned.amount) > 0)) return { ok: true, why: 'proposal_signed', kind: gc ? 'gc' : 'client' };
  return { ok: false };
}

/* ── the customer (certificate holder) ── */
function custOf(data, p){
  return require('./custrec.js').any(data && data.customers, p);
}
function holderOf(data, p){
  const c = custOf(data, p) || {};
  const name = s(c.legalName || c.legal_name || c.company || c.name || p.gcCompany || p.client || p.customer);
  const addr = s(c.billingAddress) || [s(c.address || c.addr), s(c.city), [s(c.state), s(c.zip)].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return { name: clip(name, 160), address: clip(addr, 300), customerId: s(c.id) };
}

/* ── the contract's insurance wording (only what the papers say) ── */
const RX = { ai: /\badditional(?:ly)?[\s-]+insureds?\b/i, waiver: /\bwaiver\s+of\s+subrogation\b|\bwaives?\s+(?:all\s+)?(?:rights?\s+of\s+)?subrogation\b/i, pnc: /\bprimary\s+(?:and|&)\s+non[\s-]?contributory\b/i };
const CONTRACTISH = /contract|agreement|subcontract|purchase\s*order|\bpo\b|terms|insurance\s+req|exhibit|proposal|signed/i;
function textsOf(data, p){
  const out = [], pid = s(p.id);
  const add = function(t, from){ t = s(t); if (t) out.push({ t: t.slice(0, 80000), from: clip(from, 120) }); };
  arr(data && data.projectDocs).forEach(function(d){
    if (s(d.pid || d.projectId || d.jobId) !== pid || d.removed || d.deleted) return;
    const nm = s(d.name || d.title || d.fileName), cat = s(d.cat || d.category || d.kind);
    if (!CONTRACTISH.test(nm + ' ' + cat)) return;
    ['text', 'readText', 'gdocText', 'words', 'ocrText', 'textSample', 'excerpt'].forEach(function(k){ if (typeof d[k] === 'string') add(d[k], nm); });
    if (d.read && typeof d.read === 'object') add(d.read.text || d.read.quote, nm);
  });
  arr(p.contractDocReads).forEach(function(r){ add([r.quote, r.why, r.text].map(s).join(' '), 'contract reader'); });
  obj(p.contractDocReads) && Object.keys(obj(p.contractDocReads)).forEach(function(k){ const r = obj(p.contractDocReads)[k]; if (r && typeof r === 'object') add([r.quote, r.why, r.text].map(s).join(' '), 'contract reader'); });
  arr(p.billingSuggest && p.billingSuggest.found).forEach(function(f){ add(f.quote, 'billing reader'); });
  ['contractText', 'insuranceReqText', 'coiReqText'].forEach(function(k){ if (typeof p[k] === 'string') add(p[k], k); });
  return out;
}
function quoteAt(t, re){ const m = re.exec(t); if (!m) return ''; const a = Math.max(0, m.index - 80), b = Math.min(t.length, m.index + m[0].length + 80); return clip(t.slice(a, b).replace(/\s+/g, ' '), 200); }
function wording(data, p, extra){
  const w = { ai: false, waiver: false, pnc: false, quotes: [] };
  const fx = Object.assign({}, obj(p && p.coiRequire), obj(extra));   /* a person ticked it on the job's GC paperwork strip */
  ['ai', 'waiver', 'pnc'].forEach(function(k){ if (fx[k] === true) { w[k] = true; w.quotes.push({ k: k, from: 'set on the job', q: '' }); } });
  textsOf(data, p).forEach(function(x){ Object.keys(RX).forEach(function(k){ if (!w[k] && RX[k].test(x.t)) { w[k] = true; w.quotes.push({ k: k, from: x.from, q: quoteAt(x.t, RX[k]) }); } }); });
  return w;
}

/* ── the schedule of values (draft) ── */
function pickEst(data, p){
  const all = estsOf(data, p); if (!all.length) return null;
  const by = function(a, b){ return s(b.signedAt || b.acceptedAt || b.sentDate || b.savedAt || b.updatedAt || b.date).localeCompare(s(a.signedAt || a.acceptedAt || a.sentDate || a.savedAt || a.updatedAt || a.date)); };
  const ok = all.filter(function(e){ return EST_OK.test(low(e.status)) || !!e.signedAt || !!e.acceptedAt; }).sort(by);
  if (ok.length) return { e: ok[0], how: 'approved estimate' };
  const sent = all.filter(function(e){ return /sent|submitted|viewed/.test(low(e.status)) || !!e.sentPdf || !!e.sentDate; }).sort(by);
  return sent.length ? { e: sent[0], how: 'sent estimate (not marked approved)' } : null;
}
function contractOf(p, e){
  const c = num(p.contract != null && p.contract !== '' ? p.contract : p.contractAmount);
  if (c > 0) return { amount: r2(c), from: 'the job’s contract amount' };
  if (p.estSigned && num(p.estSigned.amount) > 0) return { amount: r2(p.estSigned.amount), from: 'the signed estimate' };
  const t = e ? num(e.totalCharge || e.quoteTotal || e.total) : 0;
  return t > 0 ? { amount: r2(t), from: 'the estimate total' } : { amount: 0, from: '' };
}
function retainageOf(p){
  try { const b = BC().setupOf(p); const v = b && b.retainage ? num(b.retainage.work) : 0; if (p.retainagePct != null && p.retainagePct !== '' && isFinite(parseFloat(p.retainagePct))) return { pct: Math.max(0, Math.min(50, parseFloat(p.retainagePct))), from: 'the job' }; return { pct: v, from: p.billing ? 'the job’s billing setup' : 'billing methods default' }; }
  catch (e) { return { pct: 0, from: 'billing methods default' }; }
}
function buildSov(data, p){
  const pick = pickEst(data, p), warn = [], lines = [];
  if (!pick) warn.push('No approved or sent estimate on this job — the lines cannot be filled. Enter value.');
  const e = pick ? pick.e : null;
  if (e) {
    const groups = {}, order = [];
    arr(e.lines || e.items || e.lineItems).forEach(function(l){
      if (l.hidden === true || l.removed === true) return;
      const c = clip(s(l.section || l.cat || l.category || l.scope) || 'Work', 80);
      if (!(c in groups)) { groups[c] = { cents: 0, missing: 0 }; order.push(c); }
      const v = l.charge != null && l.charge !== '' ? l.charge : (l.sell != null && l.sell !== '' ? l.sell : null);
      if (v == null) groups[c].missing++; else groups[c].cents += cents(v);
    });
    arr(e.sections).forEach(function(sec){ const c = clip(s(sec.name || sec.title || sec.label) || 'Work', 80); if (c in groups) return; const v = sec.total != null ? sec.total : sec.charge; groups[c] = { cents: v == null ? 0 : cents(v), missing: v == null ? 1 : 0 }; order.push(c); });
    order.forEach(function(c, i){ const g = groups[c]; lines.push({ id: 'sov_' + (i + 1), desc: c, value: g.missing && !g.cents ? null : g.cents / 100, warn: g.missing ? g.missing + ' line(s) in this section have no price — enter value' : '' }); });
    if (!lines.length) warn.push('The estimate has no priced lines / sections — enter the lines.');
    pick.how !== 'approved estimate' && warn.push('Built from the ' + pick.how + '.');
  }
  lines.forEach(function(l){ if (l.warn) warn.push(l.desc + ': ' + l.warn); else if (l.value == null) warn.push(l.desc + ': no amount — enter value'); });
  const k = contractOf(p, e), sum = lines.reduce(function(t, l){ return t + (l.value == null ? 0 : cents(l.value)); }, 0);
  if (!(k.amount > 0)) warn.push('No contract amount on the job — enter value.');
  else if (lines.length && sum !== cents(k.amount)) warn.push('The lines add up to ' + money(sum / 100) + ' but the contract is ' + money(k.amount) + ' (difference ' + money((cents(k.amount) - sum) / 100) + '). Fix the lines — nothing is added to make it match.');
  const ret = retainageOf(p);
  return { lines: lines, total: sum / 100, contract: k.amount, contractFrom: k.from, retainagePct: ret.pct, retainageFrom: ret.from, estId: e ? s(e.id) : '', estName: e ? clip(e.name || e.num, 90) : '', warn: warn, ok: warn.length === 0 };
}

function onComp(p){ return !!p && (p.payOnCompletion === true || !!(p.drawPlan && s(p.drawPlan.key) === 'oncomp')); }
function oneLineSov(data, p){
  const k = contractOf(p, (pickEst(data, p) || {}).e), warn = [];
  if (!(k.amount > 0)) warn.push('No contract amount on the job — enter value.');
  return { lines: [{ id: 'sov_1', desc: clip('Contract work — ' + s(p.name), 120), value: k.amount > 0 ? k.amount : null, warn: '' }], total: k.amount, contract: k.amount, contractFrom: k.from, retainagePct: 0, retainageFrom: 'pay on completion — no retainage', estId: '', estName: '', warn: warn, ok: !warn.length, single: true };
}

/* ── 💵 pay on completion: the job is complete → the final invoice draft (✅ Approvals, the job's PM; the existing draw_draft card →
   the CRM page makes the DRAFT invoice and it goes through the normal invoice approval before the customer sees anything) ── */
const DONE = /^(complete|completed|closeout|closed|done|finished)$/;
function doneJob(p){ return DONE.test(stOf(p)) || num(p.pct != null ? p.pct : (p.progress != null ? p.progress : p.percentComplete)) >= 100; }
async function finalCard(data, p){
  const pid = s(p.id), k = contractOf(p, null);
  /* patch FINALLEFT: what is left, by the page's rule (moneystrip.js): + approved change orders without their own invoice, − every invoice, drafts too */
  const tb = require('../../../moneystrip.js').toBill(Object.assign({}, p, { contract: k.amount }), arr(data && data.invs).concat(arr(data && data.invoices)), arr(data && data.cos).concat(arr(data && data.changeOrders)));
  const cos = Math.round((tb.base - tb.contract) * 100) / 100, billed = tb.billed, amt = k.amount > 0 ? tb.left : null;
  const day = ymdC(_D.now()), job = s(p.name) || 'the job', invId = 'INV_FIN_' + safeId(pid), po = s(p.autoPO || p.po);
  const inv = { id: invId, pid: pid, type: 'client', drawType: 'Final', client: s(p.client), customer: s(p.client), po: po, autoPO: po, project: job, desc: 'Final invoice — payment in full upon completion — ' + job + (amt == null ? ' (enter amount)' : ''),
    amt: amt, date: day, due: day, status: 'draft', createdBy: 'pay on completion (approved card)', created: day, createdAt: iso(), needsAmount: amt == null || undefined };
  if (amt != null && amt <= 0) return false;
  return card({ id: 'appr_gcdocs_final_' + safeId(pid), kind: 'draw_draft', pid: pid, jobName: job, pm: _D.pmOf(data, p), title: ('🧾 Final invoice draft (pay on completion) — ' + job).slice(0, 120), subject: ('Final invoice draft — ' + job).slice(0, 200),
    html: '<p>' + esc(job) + ' is complete and is billed <b>pay on completion</b>.</p><p>Final invoice: <b>' + (amt == null ? 'enter value' : esc(money(amt))) + '</b>' + (k.amount > 0 ? ' — contract ' + esc(money(k.amount)) + (cos ? (cos < 0 ? ' − ' : ' + ') + 'approved change orders ' + esc(money(Math.abs(cos))) : '') + (billed ? ' − already invoiced (drafts too) ' + esc(money(billed)) : '') : ' — no contract amount on the job') + '.</p><p style="color:#55626F">' + require('./invsend.js').cardSay(amt) + '</p>',
    meta: { risk: 'medium', amount: amt, kickoff: true, apply: { op: 'create_invoice', target: invId, pid: pid, data: { invoice: inv } } } });
}

/* ── the ledger ── */
async function ledger(){ return obj(await _D.kvGet(KEY)); }
async function jobRec(pid){ return obj(obj((await ledger()).jobs)[s(pid)]); }
async function mutate(pid, fn){
  let out = null;
  await _D.kvCas(KEY, function(v){
    const all = obj(v); all.jobs = obj(all.jobs);
    const cur = obj(all.jobs[s(pid)]); const r = fn(cur, all);
    if (r === false) return undefined;
    cur.log = arr(cur.log).slice(-80); all.jobs[s(pid)] = cur; out = cur; return all;
  });
  return out;
}
function logTo(rec, what){ rec.log = arr(rec.log).concat([{ at: iso(), what: clip(what, 300) }]); }
async function activity(p, what){
  try { await _D.jobMsg({ id: 'GCD_' + safeId(p.id) + '_' + crypto.randomBytes(4).toString('hex'), pid: s(p.id), authorId: 'gcdocs', authorName: '🛡 GC paperwork (CRM)', authorEmail: WHO.email, text: what, tags: [], at: iso(), source: 'gcdocs', po: s(p.autoPO || p.po) }); } catch (e) {}
}

/* ── the cards (✅ Approvals; nothing in them is sent to a customer) ── */
async function card(o){
  return _D.queue(Object.assign({ channel: 'crm', to: '', attachments: [], priority: 'normal' }, o, { meta: Object.assign({ server: true, neverAuto: true, gcdocs: true, by: 'automation@grayco-cs.com' }, o.meta || {}) }));
}

/* ── 1 · COI ── */
function coiBody(p, holder, w, agentName){
  const draft = Q().draft({ agentName: agentName, holder: { name: holder.name, address: holder.address }, project: { name: s(p.name), address: s(p.address), jobNo: s(p.autoPO || p.po) },
    wording: { ai: w.ai, waiver: w.waiver, pnc: w.pnc, text: '' }, byName: 'GrayCo Construction Services' });
  const why = w.quotes.filter(function(x){ return x.q || x.from; }).map(function(x){ return '• ' + ({ ai: 'Additional insured', waiver: 'Waiver of subrogation', pnc: 'Primary and non-contributory' })[x.k] + ' — from ' + x.from + (x.q ? ': “' + x.q + '”' : ''); });
  return why.length ? draft.replace('\nThank you,', '\nWhere the wording comes from (the job’s contract papers):\n' + why.join('\n') + '\n\nThank you,') : draft;
}
async function coiStep(data, p, rec){
  const c = await _D.coiCfg();
  if (!c || c.saved === false || !/@/.test(s(c.agentEmail))) {   /* only an address an admin SAVED in ⚙ Admin → 🛡 Insurance (never the built-in fallback) */
    await card({ id: 'appr_gcdocs_agent_' + ymdC(_D.now()), kind: 'gcp_paper', pid: '', jobName: '', pm: null, title: '🛡 Add your insurance agent’s e-mail — COI requests are waiting',
      subject: 'Add your insurance agent’s e-mail', html: '<p>A job was approved and its certificate of insurance request could not go out: the CRM has no insurance agent e-mail.</p><p><b>⚙ Admin settings → 🛡 Insurance → “Our insurance agent e-mail”</b>, then approve this card — the waiting requests go to the agent. Nothing was sent.</p>',
      meta: { gcdocs: { step: 'agent' } } });
    rec.coi = Object.assign({}, rec.coi, { state: 'need_agent', at: iso() }); logTo(rec, 'COI request waiting — no insurance agent e-mail'); return { state: 'need_agent' };
  }
  const holder = holderOf(data, p), w = wording(data, p, rec.coiRequire);
  if (!holder.name || !holder.address) {
    rec.coi = Object.assign({}, rec.coi, { state: 'need_holder', at: iso(), holder: holder, missing: [!holder.name ? 'legal name' : '', !holder.address ? 'address' : ''].filter(Boolean) });
    await card({ id: 'appr_gcdocs_holder_' + safeId(p.id), kind: 'gcp_paper', pid: s(p.id), jobName: s(p.name), pm: _D.pmOf(data, p), title: ('🛡 COI request — add the customer’s ' + rec.coi.missing.join(' and ') + ' — ' + s(p.name)).slice(0, 120),
      subject: 'COI request waiting', html: '<p>The COI request for <b>' + esc(p.name) + '</b> needs the certificate holder’s ' + esc(rec.coi.missing.join(' and ')) + ' on the customer record. Add it, then approve this card to send the request to our insurance agent.</p>',
      meta: { gcdocs: { step: 'coi', pid: s(p.id) } } });
    logTo(rec, 'COI request waiting — the customer record has no ' + rec.coi.missing.join(' / ')); return { state: 'need_holder' };
  }
  const text = coiBody(p, holder, w, c.agentName);
  const r = await _D.coiSend({ rec: { kind: 'job', id: s(p.id), pid: s(p.id), name: s(p.name) }, holder: { name: holder.name, address: holder.address }, project: { name: s(p.name), address: s(p.address), jobNo: s(p.autoPO || p.po) },
    wording: { ai: w.ai, waiver: w.waiver, pnc: w.pnc, text: '' }, subject: Q().draftSubject({ holder: holder, project: { name: s(p.name) } }), text: text, sentKey: 'gcdocs_' + safeId(p.id) + '_' + s(rec.coi && rec.coi.tries || 0) });
  if (!r || !r.ok) { rec.coi = Object.assign({}, rec.coi, { state: 'failed', at: iso(), error: clip(r && r.error, 160) }); logTo(rec, 'COI request did not go out: ' + clip(r && r.error, 120)); return { state: 'failed' }; }
  rec.coi = { state: 'requested', at: iso(), reqId: s(r.request && r.request.id), to: s(c.agentEmail), holder: holder, wording: { ai: w.ai, waiver: w.waiver, pnc: w.pnc }, tries: num(rec.coi && rec.coi.tries) + 1, remindAfter: new Date(bizAfter(iso(), BIZ_DAYS)).toISOString(), files: [] };
  logTo(rec, 'COI requested from our insurance agent [' + rec.coi.reqId + '] — holder ' + holder.name);
  await activity(p, '🛡 COI requested from our insurance agent for ' + holder.name + ' [' + rec.coi.reqId + ']' + (w.ai || w.waiver || w.pnc ? ' — wording: ' + [w.ai ? 'additional insured' : '', w.waiver ? 'waiver of subrogation' : '', w.pnc ? 'primary & non-contributory' : ''].filter(Boolean).join(', ') : ''));
  return { state: 'requested', reqId: rec.coi.reqId };
}

/* ── 2 · W-9 ── */
async function w9Step(data, p, rec){
  let d; try { d = await _D.w9(); } catch (e) { d = { ok: false, error: 'the W-9 could not be made' }; }
  if (!d || !d.ok || !d.signed) {
    const why = d && d.ok ? 'GrayCo’s signature is not saved (sign once on any job’s 🛡 GC paperwork strip — admins)' : clip((d && d.error) || 'details are missing', 200);
    await card({ id: 'appr_gcdocs_w9_' + ymdC(_D.now()), kind: 'gcp_paper', pid: '', jobName: '', pm: null, title: '📄 GrayCo’s W-9 is not ready — W-9s for new jobs are waiting', subject: 'GrayCo’s W-9 needs a detail',
      html: '<p>A job was approved and GrayCo’s W-9 could not be posted to the customer’s portal: ' + esc(why) + '.</p><p>Fix it on the W-9 card (📄 Company documents → W-9) or the job’s 🛡 GC paperwork strip, then approve this card — the waiting W-9s are posted. Nothing was posted.</p>',
      meta: { gcdocs: { step: 'w9' } } });
    rec.w9 = { state: d && d.ok ? 'need_signature' : 'need_info', at: iso(), missing: arr([]).concat(d && d.missing || []) };
    logTo(rec, 'W-9 waiting — ' + (d && d.ok ? 'no signature' : 'missing details')); return { state: rec.w9.state };
  }
  rec.w9 = { state: 'posted', at: iso(), ref: s(d.ref), name: s(d.name), day: s(d.day) };
  logTo(rec, 'W-9 (' + s(d.day) + ') posted to the customer’s portal');
  await activity(p, '📄 GrayCo’s W-9 dated ' + s(d.day) + ' posted to this job’s portal documents');
  return { state: 'posted' };
}

/* ── 3 · schedule of values ── */
function sovHtml(p, v){
  const rows = v.lines.map(function(l, i){ return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.desc) + '</td><td style="text-align:right">' + (l.value == null ? '<b style="color:#b45309">enter value</b>' : esc(money(l.value))) + '</td></tr>'; }).join('');
  return '<p><b>Schedule of values — draft</b> for <b>' + esc(p.name) + '</b>' + (v.estName ? ' from estimate ' + esc(v.estName) : '') + '.</p>' +
    '<table style="border-collapse:collapse;font-size:13px"><tr><th>#</th><th style="text-align:left">Scope section</th><th style="text-align:right">Scheduled value</th></tr>' + rows +
    '<tr><td></td><td><b>Total</b></td><td style="text-align:right"><b>' + esc(money(v.total)) + '</b></td></tr></table>' +
    '<p>Contract: <b>' + (v.contract > 0 ? esc(money(v.contract)) : 'enter value') + '</b> (' + esc(v.contractFrom || '—') + ') · Retainage: <b>' + esc(String(v.retainagePct)) + ' %</b> (' + esc(v.retainageFrom) + ')</p>' +
    (v.warn.length ? '<p style="color:#b45309"><b>⚠ Fix before approving:</b><br>' + v.warn.map(esc).join('<br>') + '</p>' : '<p style="color:#166534">✓ The lines add up to the contract exactly.</p>') +
    '<p style="color:#55626F">Approve → posted to the customer’s portal as the schedule of values and set as the job’s schedule of values for pay apps. Nothing is shown to the customer before.</p>';
}
/* patch PAYAPPINV (owner 12/28): a schedule of values is for pay applications, and those are only for commercial jobs: none is made anywhere else */
function sovOff(p, data){ try { return !require('./payappoffer.js').offerNow(p, data).show; } catch (e) { return false; } }
async function sovStep(data, p, rec, force){
  if (rec.sov && /^(approved|posted)$/.test(s(rec.sov.state))) return { state: rec.sov.state };
  if (sovOff(p, data)) { rec.sov = { state: 'skipped', off: true, at: iso(), lines: [], warn: [], note: '' }; return { state: 'skipped' }; }
  /* 💵 Pay on completion (Estimate Builder): a client who pays in full at the end needs no schedule of values — skipped, still offered
     on the strip ("Make one anyway"); a GC (or "anyway") gets a ONE-line schedule: the contract amount itself (nothing invented) */
  if (onComp(p) && rec.kind !== 'gc' && !force) {
    rec.sov = { state: 'skipped', at: iso(), lines: [], warn: [], note: 'Pay on completion — no schedule of values needed (one final invoice).' };
    logTo(rec, 'Schedule of values skipped — pay on completion (the strip still offers one)'); return { state: 'skipped' };
  }
  const v = onComp(p) ? oneLineSov(data, p) : buildSov(data, p);
  rec.sov = Object.assign({ state: 'draft', at: iso(), cardId: 'appr_gcdocs_sov_' + safeId(p.id) }, v);
  await card({ id: rec.sov.cardId, kind: 'gcp_sov', pid: s(p.id), jobName: s(p.name), pm: _D.pmOf(data, p), title: ('📋 Schedule of values draft' + (v.warn.length ? ' ⚠' : '') + ' — ' + s(p.name)).slice(0, 120),
    subject: 'Schedule of values draft — ' + s(p.name), html: sovHtml(p, v), meta: { gcdocs: { step: 'sov', pid: s(p.id) }, risk: 'medium' } });
  logTo(rec, 'Schedule of values draft made' + (v.warn.length ? ' (⚠ ' + v.warn.length + ' to fix)' : '') + ' — waiting for approval');
  await activity(p, '📋 Schedule of values draft made from ' + (v.estName ? 'estimate ' + v.estName : 'the estimate') + (v.warn.length ? ' — ⚠ ' + v.warn.length + ' to fix' : '') + '; waiting on ✅ Approvals');
  return { state: 'draft', warn: v.warn.length };
}

/* ── the trigger ── */
async function trigger(o){
  o = o || {};
  let data = o.data; if (!data) { try { data = await _D.crm(); } catch (e) { return { ok: false, error: 'The CRM records could not be read.' }; } }
  const p = o.p || arr(data && data.projects).find(function(x){ return s(x.id) === s(o.pid); });
  if (!p) return { ok: false, code: 404, error: 'The job is not in the cloud yet.' };
  let q = qualify(data, p);
  if (!q.ok && o.why === 'proposal_signed' && !gone(p) && !history(p)) q = { ok: true, why: 'proposal_signed', kind: isGc(data, p) ? 'gc' : 'client' };   /* portal-sign: the signature itself is the trigger */
  if (!q.ok) { if (!o.force || gone(p)) return { ok: true, skipped: 'does not qualify' }; q = { ok: true, why: 'started by hand', kind: isGc(data, p) ? 'gc' : 'client' }; }
  /* claim the job once (the ledger) */
  let claimed = false;
  await _D.kvCas(KEY, function(v){
    const all = obj(v); all.jobs = obj(all.jobs); const cur = obj(all.jobs[s(p.id)]);
    if (cur.at) return undefined;
    all.jobs[s(p.id)] = { coiRequire: cur.coiRequire, at: iso(), why: o.force ? 'started by hand' + (o.by ? ' (' + clip(o.by, 60) + ')' : '') : s(o.why || q.why), kind: q.kind, name: clip(p.name, 120), log: [{ at: iso(), what: 'GC paperwork started — ' + (o.force ? 'by hand' : s(o.why || q.why)) }] };
    claimed = true; return all;
  });
  if (!claimed) return { ok: true, already: true };
  const res = {};
  const rec = await jobRec(p.id);
  const home = homeowner(data, p);   /* patch HOMEPAPERS: the two wait until someone asks */
  if (home) { rec.coi = HOME_SKIP(); rec.sov = HOME_SKIP(); res.coi = res.sov = { state: 'skipped' }; logTo(rec, 'Homeowner job — COI request and schedule of values only when someone asks (Add)'); }
  if (!home) try { res.coi = await coiStep(data, p, rec); } catch (e) { res.coi = { state: 'failed', error: clip(e && e.message, 120) }; rec.coi = { state: 'failed', at: iso(), error: res.coi.error }; }
  try { res.w9 = await w9Step(data, p, rec); } catch (e) { res.w9 = { state: 'failed' }; rec.w9 = { state: 'failed', at: iso() }; }
  if (!home) try { res.sov = await sovStep(data, p, rec); } catch (e) { res.sov = { state: 'failed' }; rec.sov = { state: 'failed', at: iso(), error: clip(e && e.message, 120) }; }
  await mutate(p.id, function(cur){ ['coi', 'w9', 'sov'].forEach(function(k){ if (rec[k]) cur[k] = rec[k]; }); cur.log = arr(cur.log).concat(arr(rec.log).filter(function(x){ return !arr(cur.log).some(function(y){ return y.at === x.at && y.what === x.what; }); })); });
  try { console.log('[gcdocs] ' + JSON.stringify({ pid: s(p.id), why: s(o.why || q.why), coi: res.coi.state, w9: res.w9.state, sov: res.sov.state })); } catch (e) {}
  return { ok: true, started: true, res: res };
}

/* the sweep (gcdocs-scheduled.js): new qualifying jobs + the 2-business-day COI reminder */
async function sweep(){
  let data; try { data = await _D.crm(); } catch (e) { return { ok: false, error: 'crm' }; }
  const led = await ledger(), jobs = obj(led.jobs), out = { started: 0, baselined: 0, reminded: 0 };
  const qual = arr(data.projects).filter(function(p){ return qualify(data, p).ok; });
  if (!led.baselineAt) {
    await _D.kvCas(KEY, function(v){ const all = obj(v); if (all.baselineAt) return undefined; all.jobs = obj(all.jobs); all.baselineAt = iso();
      qual.forEach(function(p){ if (!all.jobs[s(p.id)]) { all.jobs[s(p.id)] = { baseline: true, at: '', seenAt: iso(), name: clip(p.name, 120) }; out.baselined++; } }); return all; });
    return Object.assign({ ok: true, baseline: true }, out);
  }
  for (const p of qual) { const j0 = jobs[s(p.id)]; if (j0 && (j0.at || j0.baseline)) continue; const r = await trigger({ data: data, p: p, why: qualify(data, p).why }); if (r && r.started) out.started++; if (out.started >= 10) break; }
  let turned = 0;   /* patch HOMEPAPERS: a homeowner's job that is a claim / a company's now */
  for (const pid of Object.keys(jobs)) {
    const c0 = obj(jobs[pid].coi), v0 = obj(jobs[pid].sov); if (!(c0.home && c0.state === 'skipped') && !(v0.home && v0.state === 'skipped') && !(v0.off && v0.state === 'skipped')) continue;
    const p = arr(data.projects).find(function(x){ return s(x.id) === pid; }); if (!p || gone(p) || history(p) || homeowner(data, p)) continue;
    if (!(c0.home && c0.state === 'skipped') && sovOff(p, data)) continue;   /* patch PAYAPPINV: still not a commercial job */
    if (++turned > 10) break;
    const rec = await jobRec(pid); rec.kind = isGc(data, p) ? 'gc' : s(rec.kind);
    if (rec.coi && rec.coi.home && rec.coi.state === 'skipped') { rec.coi = null; try { await coiStep(data, p, rec); } catch (e) { rec.coi = { state: 'failed', at: iso(), error: clip(e && e.message, 120) }; } }
    if (rec.sov && (rec.sov.home || rec.sov.off) && rec.sov.state === 'skipped') { rec.sov = null; try { await sovStep(data, p, rec); } catch (e) { rec.sov = { state: 'failed', at: iso(), error: clip(e && e.message, 120) }; } }
    await mutate(pid, function(cur){ cur.kind = rec.kind; cur.coi = rec.coi; cur.sov = rec.sov; cur.log = arr(rec.log); });
    out.turned = turned;
  }
  for (const p of arr(data.projects)) {
    if (!onComp(p) || gone(p) && !DONE.test(stOf(p)) || history(p) || !doneJob(p) || obj(led.finals)[s(p.id)]) continue;
    let made = false; try { made = await finalCard(data, p); } catch (e) { made = false; }
    await _D.kvCas(KEY, function(v){ const all = obj(v); all.finals = obj(all.finals); if (all.finals[s(p.id)]) return undefined; all.finals[s(p.id)] = { at: iso(), card: !!made }; return all; });
    out.finals = (out.finals || 0) + 1;
  }
  const now = _D.now();
  for (const pid of Object.keys(jobs)) {
    const j = jobs[pid], c = j.coi; if (!c || c.state !== 'requested' || c.reminded || !(Date.parse(c.remindAfter) <= now)) continue;
    const p = arr(data.projects).find(function(x){ return s(x.id) === pid; }); if (!p || gone(p)) continue;
    await card({ id: 'appr_gcdocs_coilate_' + safeId(pid) + '_' + s(c.reqId), kind: 'gcp_paper', pid: pid, jobName: s(p.name), pm: null, title: ('🛡 No COI back yet (2 business days) — ' + s(p.name)).slice(0, 120), subject: 'No COI back yet — ' + s(p.name),
      html: '<p>The certificate of insurance requested from our agent for <b>' + esc(c.holder && c.holder.name) + '</b> (' + esc(p.name) + ', [' + esc(c.reqId) + ']) has not come back in 2 business days.</p><p>Approve → one follow-up request goes to our insurance agent (only the agent). Or deny if you already have it.</p>',
      meta: { gcdocs: { step: 'coi_late', pid: pid } } });
    await mutate(pid, function(cur){ cur.coi = Object.assign({}, cur.coi, { reminded: iso() }); logTo(cur, 'No COI back in 2 business days — card to an admin'); });
    out.reminded++;
  }
  return Object.assign({ ok: true }, out);
}

/* ── approvals ── */
async function sovApprove(pid, by, now){
  let data; try { data = await _D.crm(); } catch (e) { return { ok: false, error: 'The CRM records could not be read — try again.' }; }
  const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); if (!p) return { ok: false, error: 'The job is not in the cloud (deleted?).' };
  if (sovOff(p, data)) return { ok: true, posted: false, sent: false, note: 'Not a commercial job: nothing was set, its payment schedule stays.' };   /* patch PAYAPPINV */
  const rec = await jobRec(pid); if (!rec.sov) return { ok: false, error: 'No schedule of values draft on this job.' };
  if (/^(approved|posted)$/.test(s(rec.sov.state))) return { ok: true, already: true };
  /* the draft as it stands now (lines edited on the strip are kept; the contract is read again) */
  const v = Object.assign({}, rec.sov), k = contractOf(p, null);
  const sum = arr(v.lines).reduce(function(t, l){ return t + (l.value == null ? 0 : cents(l.value)); }, 0);
  const warn = [];
  if (!arr(v.lines).length) warn.push('no lines');
  arr(v.lines).forEach(function(l){ if (l.value == null || l.warn) warn.push(l.desc + ': ' + (l.warn || 'no amount')); });
  const contract = k.amount > 0 ? k.amount : num(v.contract);
  if (!(contract > 0)) warn.push('no contract amount');
  else if (sum !== cents(contract)) warn.push('the lines add up to ' + money(sum / 100) + ', the contract is ' + money(contract));
  if (warn.length) return { ok: false, error: '⚠ Not approved — fix the schedule of values first (job → 🛡 GC paperwork → Schedule of values): ' + warn.slice(0, 4).join('; ') + '.' };
  const lines = arr(v.lines).map(function(l, i){ return { id: s(l.id) || 'sov_' + (i + 1), desc: clip(l.desc, 120), value: r2(l.value), co: false }; });
  const pdfLines = [{ t: 'Schedule of Values', size: 16, bold: true }, { t: s(p.name) + (s(p.address) ? ' — ' + s(p.address) : ''), size: 11 }, { t: 'Contractor: GrayCo Construction Services, LLC' + (s(p.autoPO || p.po) ? ' · Job #' + s(p.autoPO || p.po) : ''), size: 10, gap: 10 }]
    .concat(lines.map(function(l, i){ return { t: (i + 1) + '.  ' + l.desc + '  —  ' + money(l.value), size: 11 }; }))
    .concat([{ t: 'Total (contract sum): ' + money(contract), size: 12, bold: true, gap: 6 }, { t: 'Retainage: ' + num(v.retainagePct) + ' %', size: 10 }, { t: 'Approved ' + ymdC(_D.now()) + ' by GrayCo' + (by ? ' (' + clip(by, 60) + ')' : '') + '. Pay applications bill against these lines.', size: 9 }]);
  let ref = '', name = 'Schedule of Values — ' + clip(s(p.name).replace(/[\\/:*?"<>|]+/g, '-'), 60) + '.pdf';
  try { ref = await _D.store(_D.pdf(pdfLines), name); } catch (e) { return { ok: false, error: 'Could not keep the schedule of values PDF — try again.' }; }
  const at = s(now) || iso();
  try { await _D.applyRec({ id: 'gcdocs_sov_' + safeId(pid), jobId: s(pid), approvals: [{ by: by }], meta: { apply: { op: 'set_billing', target: s(pid), pid: s(pid), data: { pid: s(pid), sovOnly: true, sov: lines, retainagePct: num(v.retainagePct), at: at } } } }); } catch (e) {}
  await mutate(pid, function(cur){ cur.sov = Object.assign({}, cur.sov, { state: 'posted', approvedAt: at, approvedBy: clip(by, 80), ref: ref, name: name, lines: lines, total: sum / 100, contract: contract }); logTo(cur, 'Schedule of values approved' + (by ? ' by ' + clip(by, 60) : '') + ' — posted to the portal and set for pay apps'); });
  await activity(p, '📋 Schedule of values approved' + (by ? ' by ' + clip(by, 60) : '') + ' — posted to the customer’s portal; pay apps bill from it');
  return { ok: true, posted: true, sent: false, note: 'Approved — the schedule of values is on the customer’s portal and set on the job for pay apps.' };
}
/* a person edited the draft on the strip (descriptions / amounts typed by staff — never filled in by the CRM) */
async function sovEdit(pid, lines, by){
  const rec = await jobRec(pid); if (!rec.sov) return { ok: false, error: 'No draft on this job.' };
  if (/^(approved|posted)$/.test(s(rec.sov.state))) return { ok: false, error: 'Already approved — it cannot be changed here.' };
  const clean = arr(lines).slice(0, 60).map(function(l, i){ const v = s(l.value) === '' || l.value == null ? null : r2(l.value); return { id: 'sov_' + (i + 1), desc: clip(l.desc, 120) || 'Work', value: v, warn: '' }; }).filter(function(l){ return l.desc; });
  let data = {}; try { data = await _D.crm(); } catch (e) {}
  const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }) || {};
  const k = contractOf(p, null), contract = k.amount > 0 ? k.amount : num(rec.sov.contract), sum = clean.reduce(function(t, l){ return t + (l.value == null ? 0 : cents(l.value)); }, 0);
  const warn = clean.filter(function(l){ return l.value == null; }).map(function(l){ return l.desc + ': no amount — enter value'; });
  if (!(contract > 0)) warn.push('No contract amount on the job — enter value.');
  else if (sum !== cents(contract)) warn.push('The lines add up to ' + money(sum / 100) + ' but the contract is ' + money(contract) + ' (difference ' + money((cents(contract) - sum) / 100) + ').');
  const out = await mutate(pid, function(cur){ cur.sov = Object.assign({}, cur.sov, { lines: clean, total: sum / 100, contract: contract, warn: warn, editedAt: iso(), editedBy: clip(by, 80) }); logTo(cur, 'Schedule of values draft edited by ' + clip(by, 60)); });
  return { ok: true, sov: out && out.sov };
}
/* the "fix it" cards: approved after the fix → the step runs again for every job waiting on it */
async function fixApproved(item){
  const m = obj(item && item.meta && item.meta.gcdocs), step = s(m.step);
  let data; try { data = await _D.crm(); } catch (e) { return { ok: false, error: 'The CRM records could not be read — try again.' }; }
  const jobs = obj((await ledger()).jobs);
  const want = step === 'agent' ? function(j){ return j.coi && j.coi.state === 'need_agent'; } : step === 'w9' ? function(j){ return j.w9 && /^need_/.test(s(j.w9.state)); } : function(j, pid){ return pid === s(m.pid); };
  if (step === 'agent') { const c = await _D.coiCfg(); if (!c || c.saved === false || !/@/.test(s(c.agentEmail))) return { ok: false, error: 'Still no insurance agent e-mail — add it in ⚙ Admin settings → 🛡 Insurance first.' }; }
  if (step === 'w9') { let d = null; try { d = await _D.w9(); } catch (e) {} if (!d || !d.ok || !d.signed) return { ok: false, error: 'GrayCo’s W-9 is still not ready: ' + (d && d.ok ? 'no saved signature.' : clip(d && d.error, 160) || 'details missing.') }; }
  let n = 0;
  for (const pid of Object.keys(jobs)) {
    if (!want(jobs[pid], pid)) continue;
    const p = arr(data.projects).find(function(x){ return s(x.id) === pid; }); if (!p) continue;
    const rec = Object.assign({}, jobs[pid]);
    if (step === 'w9') await w9Step(data, p, rec); else await coiStep(data, p, rec);
    await mutate(pid, function(cur){ cur.coi = rec.coi; cur.w9 = rec.w9; cur.log = arr(rec.log); });
    n++;
  }
  return { ok: true, sent: step !== 'w9' && n > 0, note: n ? n + ' job(s) done.' : 'Nothing was waiting.' };
}
async function onApproved(item, now){
  const last = (arr(item && item.approvals).slice(-1)[0]) || {};
  const by = s(last.by || last.name || last.email);
  if (s(item.kind) === 'gcp_sov') return sovApprove(s(item.jobId || (item.meta && item.meta.gcdocs && item.meta.gcdocs.pid)), by, now);
  return fixApproved(item);
}

/* the COI came back (coireq onInbound matched it to a request) */
async function onCoiReceived(request){
  const pid = s(request && request.rec && request.rec.pid); if (!pid) return { ok: false };
  const files = arr(request.files).filter(function(f){ return /^sb:crm-files\//.test(s(f.ref)); });
  if (!files.length) return { ok: false };
  const out = await mutate(pid, function(cur){
    if (!cur.at || !cur.coi || s(cur.coi.reqId) !== s(request.id)) return false;
    cur.coi = Object.assign({}, cur.coi, { state: 'received', receivedAt: cur.coi.receivedAt || iso(), files: files.map(function(f){ return { ref: s(f.ref), name: clip(f.name, 150) || 'COI.pdf', at: s(f.at) }; }) });
    logTo(cur, 'COI received from our agent — on the job and in the customer’s portal');
  });
  if (out) { try { const data = await _D.crm(); const p = arr(data.projects).find(function(x){ return s(x.id) === pid; }); if (p) await activity(p, '🛡 COI received from our insurance agent [' + s(request.id) + '] — filed on the job and posted to the customer’s portal'); } catch (e) {} }
  return { ok: !!out };
}

/* ── what a portal shows (only this job's record → only this job's links) ── */
function portalFiles(rec){
  const out = [];
  if (!rec || !rec.at) return out;
  if (rec.w9 && rec.w9.state === 'posted' && rec.w9.ref) out.push({ id: 'gcd_w9', kind: 'w9', kindLabel: 'W-9', title: 'GrayCo W-9', ref: rec.w9.ref, name: rec.w9.name || 'GrayCo W-9.pdf', at: rec.w9.at });
  if (rec.coi && rec.coi.state === 'received') arr(rec.coi.files).slice(0, 3).forEach(function(f, i){ out.push({ id: 'gcd_coi' + i, kind: 'coi', kindLabel: 'Certificate of insurance (COI)', title: 'GrayCo certificate of insurance — this project', ref: f.ref, name: f.name, at: rec.coi.receivedAt }); });
  if (rec.sov && rec.sov.state === 'posted' && rec.sov.ref) out.push({ id: 'gcd_sov', kind: 'sov', kindLabel: 'Schedule of values', title: 'Schedule of values', ref: rec.sov.ref, name: rec.sov.name || 'Schedule of values.pdf', at: rec.sov.approvedAt });
  return out;
}
/* the #g= GC link (gcp.js gcView): { id, kind, kindLabel, title, expires, at } — never a ref, never a number */
async function gcDocs(pid){ return portalFiles(await jobRec(pid)).map(function(d){ return { id: d.id, kind: d.kind === 'sov' ? 'other' : d.kind, kindLabel: d.kindLabel, title: d.title, expires: '', expired: false, at: s(d.at) }; }); }
async function gcDocFile(pid, id){ const d = portalFiles(await jobRec(pid)).find(function(x){ return x.id === s(id); }); return d ? { ref: d.ref, name: d.name } : null; }
/* the main portal (portal.js buildView): signed links into view.docs */
async function portalInto(view, p){
  const files = portalFiles(await jobRec(p.id)); if (!files.length || !view || !Array.isArray(view.docs)) return 0;
  const sg = await _D.signRefs(files.map(function(f){ return f.ref; }));
  let n = 0;
  files.forEach(function(f){ const u = sg && sg[f.ref]; if (u) { view.docs.push({ kind: 'company', title: f.kind === 'sov' ? 'Schedule of values' : 'GrayCo — ' + f.title, date: s(f.at).slice(0, 10), type: 'pdf', url: u, gcdocs: f.kind }); n++; } });
  return n;
}

/* ── the staff strip (gc-docs.js state): no TIN, no file refs for the page beyond the ids ── */
function pubRec(rec){
  if (!rec) return null;
  const c = rec.coi || null, w = rec.w9 || null, v = rec.sov || null;
  return { started: !!rec.at, baseline: !!rec.baseline && !rec.at, at: s(rec.at), why: s(rec.why), kind: s(rec.kind),
    coi: c ? { state: s(c.state), home: !!c.home, at: s(c.at), reqId: s(c.reqId), holder: c.holder ? { name: s(c.holder.name), address: s(c.holder.address) } : null, wording: c.wording || null, receivedAt: s(c.receivedAt), files: arr(c.files).length, reminded: s(c.reminded), missing: c.missing || [] } : null,
    w9: w ? { state: s(w.state), at: s(w.at), day: s(w.day) } : null,
    sov: v ? { state: s(v.state), off: !!v.off, home: !!v.home, at: s(v.at), lines: arr(v.lines).map(function(l){ return { desc: s(l.desc), value: l.value == null ? null : r2(l.value), warn: s(l.warn) }; }), total: r2(v.total), contract: r2(v.contract), contractFrom: s(v.contractFrom), retainagePct: num(v.retainagePct), retainageFrom: s(v.retainageFrom), warn: arr([]).concat(v.warn || []).map(s), estName: s(v.estName), approvedAt: s(v.approvedAt), approvedBy: s(v.approvedBy), cardId: s(v.cardId) } : null,
    coiRequire: rec.coiRequire ? { ai: !!rec.coiRequire.ai, waiver: !!rec.coiRequire.waiver, pnc: !!rec.coiRequire.pnc } : null,
    log: arr(rec.log).slice(-12) };
}
async function state(pid){ let data = {}; try { data = await _D.crm(); } catch (e) {} const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); const q = p ? qualify(data, p) : { ok: false }; const led = await ledger(); return { rec: pubRec(Object.keys(obj(obj(led.jobs)[s(pid)])).length ? obj(led.jobs)[s(pid)] : null), qualifies: !!q.ok, why: s(q.why), gc: p ? isGc(data, p) : false, home: homeowner(data, p), live: !!led.baselineAt }; }
async function setRequire(pid, w, by){
  /* the strip's "the contract asks for" ticks are kept on the ledger and used by the next request (the job record is the page's) */
  return mutate(pid, function(cur){ cur.coiRequire = { ai: !!(w && w.ai), waiver: !!(w && w.waiver), pnc: !!(w && w.pnc), by: clip(by, 80), at: iso() }; logTo(cur, 'COI wording set by ' + clip(by, 60)); });
}

/* the strip's buttons: run one step again (a person pressed it) */
async function retry(pid, step, by){
  let data; try { data = await _D.crm(); } catch (e) { return { ok: false, error: 'The CRM records could not be read — try again.' }; }
  const p = arr(data.projects).find(function(x){ return s(x.id) === s(pid); }); if (!p) return { ok: false, code: 404, error: 'The job is not in the cloud yet.' };
  const rec = await jobRec(pid); if (!rec.at) return { ok: false, error: 'Start the GC paperwork on this job first.' };
  if (step === 'sov' && rec.sov && /^(approved|posted)$/.test(s(rec.sov.state))) return { ok: false, error: 'The schedule of values is already approved.' };
  if (step === 'sov' && sovOff(p, data)) return { ok: false, error: 'This is only for commercial jobs.' };
  if (step === 'sov') rec.sov = null; if (step === 'coi' && rec.coi && rec.coi.state === 'skipped') rec.coi = null;
  const r = step === 'coi' ? await coiStep(data, p, rec) : step === 'w9' ? await w9Step(data, p, rec) : step === 'sov' ? await sovStep(data, p, rec, true) : null;
  if (!r) return { ok: false, error: 'Unknown step.' };
  logTo(rec, step.toUpperCase() + ' run again by ' + clip(by, 60));
  await mutate(pid, function(cur){ cur.coi = rec.coi; cur.w9 = rec.w9; cur.sov = rec.sov; cur.log = arr(rec.log); });
  return { ok: true, step: step, state: r.state };
}

module.exports = { _sovOff: sovOff, retry, onComp, oneLineSov, finalCard, doneJob, KEY, _D, qualify, holderOf, wording, buildSov, pickEst, contractOf, retainageOf, trigger, sweep, sovApprove, sovEdit, fixApproved, onApproved, onCoiReceived,
  portalFiles, gcDocs, gcDocFile, portalInto, state, pubRec, setRequire, ledger, jobRec, bizAfter, coiBody, signedEst, isGc, homeowner };
