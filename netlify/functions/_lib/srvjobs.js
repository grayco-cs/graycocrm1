/* netlify/functions/_lib/srvjobs.js — patch SRVJOBS: page-only automations moved to the server, so they run at night and on
   weekends without anyone keeping the CRM open (srvjobs-scheduled.js, every 15 minutes).

   THE SAME SWITCHES. Each job asks `automations.isOn(key)` first (the ⚡ Automations row, the same default — OFF stays OFF).
   OFF → nothing is read or written for it except the usual "held: would have done N" line.

   WHAT EACH JOB MAKES (drafts only — every one waits on ✅ Approvals, nothing is sent from here):
     supplier_po_drafts   a signed estimate (or a signed job) → one PO per supplier from its MATERIAL lines, saved to
                          gc_supplier_pos (ids PO_<estimate>_<supplier>, the page's own ids) and one "🚚 Purchase order"
                          card per supplier that has an e-mail on the Vendors list (kind supplier_po). A blank quantity stays
                          blank ("enter qty") and the card title says so — never a made-up 1. No supplier e-mail → one
                          office To-Do. Prices are never put in the supplier's e-mail.
     proposal_maker       a finished estimate whose customer copy is its OWN PDF (already stored in crm-files) → the ONE
                          "📨 Put proposal in customer portal + send" card through portal-sign (the same request the page
                          makes: one per estimate, asking again is the same request). Template proposals still need the
                          CRM page (the PDF is drawn in the browser).
     thank_you_queue      a residential / insurance job fully paid on / after the go-live cutoff → the thank-you + review
                          card (id appr_thanks_<job>, the page's own) — never sent by itself. A cell on the STOP list → none.
     appt_confirmations   a customer appointment made or moved (≤ 14 days out) → "📅 Confirm …"; the day before, from 4 PM
                          Central → "⏰ Reminder …" (ids appr_appt_*_<job>_<appointment>_<day>, the page's own refs).
                          The first run only learns the schedule (nothing is queued for what was already there).
   ROUND 2 (record changes → DRAFT cards; approve → the CRM page applies it through its own save path, _lib/srvapply.js):
     progress_autodraw    job % past a draw milestone not billed → draw_draft card (contract × milestone − already invoiced)
     auto_mark_paid       open client invoice + same-amount payment on the job → record_fix "mark paid?"
     expense_job_autofill expense on no job, memo carries exactly one job's PO → record_fix "put on job?"
     legacy_po_route      invoice on no job whose PO is one job's PO → record_fix "put on job?"
     dup_invoice_delete   duplicate / $0 sub invoice → record_fix "archive?" (archive, never delete)
     expense_autopost     5 days waiting: matched → "post to the job P&L?"; unmatched → "needs a job" (round 3)
     These internal cards are built in data-entry mode too (no customer is involved).
   SAFETY: data-entry mode (pause.js) → no customer-facing drafts (as the page: a card made now would be skipped at go-live anyway).
   No staff ping is sent here — the cards reach phones through apprping (quiet hours, bundling). Customers / subs / suppliers
   are never contacted from here. Every item has a key: run twice → nothing twice (ledger gc_kv "gc_srvjobs" + the cards'
   own fixed ids). "Since": a job only picks up things that happened after its switch was first seen ON here (no burst).
   THE PAGE: gc_kv gc_srvjobs.ran[key] (sent with the automations GET) — while it is fresh (< 2 h) the page's own copy of
   appt_confirmations / supplier_po_drafts / proposal_maker (own-PDF estimates) stands down (index.html patch SRVJOBS). */
'use strict';
const LEDGER = 'gc_srvjobs';
const FRESH_MS = 2 * 3600e3;
const CAP = 10;                         /* items per job per run */
const PROP_QUIET = 10 * 60e3;           /* the page waits 10 quiet minutes after the last edit */
const BOOT = '2026-10-24';              /* the page's proposal-maker start (estimates started before it never get one) */
const WHO = { ok: true, email: 'automation@grayco-cs.com', name: 'CRM (server job)', role: 'system', server: true };
const KEYS = ['closeout_autopilot', 'companycam_new_jobs',   /* patch CLOSEOUT2 */
  'supplier_po_drafts', 'proposal_maker', 'thank_you_queue', 'appt_confirmations',
  'progress_autodraw', 'auto_mark_paid', 'expense_job_autofill', 'legacy_po_route', 'dup_invoice_delete', 'expense_autopost',   /* round 2/3: record changes → draft cards */
  'onesource_check'];   /* patch ONESOURCE: the daily 🧮 Data check (_lib/onesource.js) — staff To-Do + report only */
const NOT_CUSTOMER = { closeout_autopilot: 1, companycam_new_jobs: 1, onesource_check: 1, progress_autodraw: 1, auto_mark_paid: 1, expense_job_autofill: 1, legacy_po_route: 1, dup_invoice_delete: 1, expense_autopost: 1 };   /* internal cards: built in data-entry mode too */

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,]/g, '')); return isFinite(x) ? x : 0; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function slug(v){ return low(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'x'; }
function h32(t){ t = String(t || ''); let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function phone10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function central(ms){
  const o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
  return { ymd: o.year + '-' + o.month + '-' + o.day, hour: parseInt(o.hour, 10) % 24 };
}
function addDays(day, n){ const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function niceDate(iso){ const d = new Date(s(iso).slice(0, 10) + 'T12:00:00Z'); return isNaN(d) ? s(iso) : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }); }
function niceTime(t){ const m = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (!m) return ''; let h = +m[1]; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return h + (m[2] !== '00' ? ':' + m[2] : '') + ' ' + ap; }

/* ── dependencies (tests swap them) ── */
const D = {
  now: function(){ return Date.now(); },
  core: function(){ return require('../portal.js')._core; },
  ps: function(){ return require('../portal-sign.js')._ps; },
  auto: function(){ return require('./automations.js'); },
  paused: async function(){ return require('./pause.js').isPaused(); },
  optouts: async function(){ try { return await require('./smsalert.js')._D.optouts(); } catch (e) { return {}; } },
  hi: function(p){ try { return require('./greetname.js').hi(p); } catch (e) { return 'there'; } },
  sa: function(){ return require('./srvapply.js'); },   /* patch CLOSEOUT2 */
  ib: function(){ return require('./apprinbox.js'); },
  bell: function(emails, o){ return require('./stafftext.js').bell(emails, o); },
  kv: {
    get: async function(key){ const v = await D.core().kvRead([key]); return v ? v[key] : null; },
    put: async function(key, value){
      const url = String(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, '');
      const k = String(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '');
      if (!k) throw new Error('no SUPABASE_SERVICE_KEY');
      const r = await fetch(url + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: k, Authorization: 'Bearer ' + k, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: key, value: value, updated_at: new Date().toISOString() }) });
      if (!r.ok) throw new Error('gc_kv write ' + r.status);
      return true;
    }
  }
};

/* ── the ledger: { ran: {key: iso}, since: {key: iso}, done: {key: {item: iso}}, seen: {appt: {id: sig}} } ── */
function ledgerOf(v){ const L = obj(v); ['ran', 'since', 'done', 'seen'].forEach(function(k){ L[k] = obj(L[k]); }); return L; }
function isDone(L, key, item){ return !!obj(L.done[key])[item]; }
function markDone(L, key, item, iso){ const d = obj(L.done[key]); d[item] = iso; const ks = Object.keys(d); if (ks.length > 3000) ks.sort(function(a, b){ return d[a] < d[b] ? -1 : 1; }).slice(0, ks.length - 3000).forEach(function(k){ delete d[k]; }); L.done[key] = d; }
/* the page asks this (automations GET → srv): is the server running this job? */
function fresh(ran, key, now){ const t = Date.parse(s(obj(ran)[key])); return isFinite(t) && (now == null ? Date.now() : now) - t < FRESH_MS; }

/* ════ supplier_po_drafts ═══════════════════════════════════════════════════════════════════════════ */
function matLines(e){   /* material lines, quantities as written (blank stays blank) */
  const l = arr(e && e.lines);
  if (l.length) return l.filter(function(x){ return /material/i.test(s(x.type)) || (!s(x.type) && arr(e.mats).length); })
    .map(function(x){ return { desc: s(x.desc || x.name), qty: num(x.qty) > 0 ? num(x.qty) : null, unit: s(x.unit), cat: s(x.cat), supplier: s(x.supplier || x.vendor) }; });
  return arr(e && e.mats).map(function(m){ return { desc: s(m.name || m.desc), qty: num(m.qty) > 0 ? num(m.qty) : null, unit: s(m.unit), cat: s(m.cat), supplier: s(m.supplier || m.vendor) }; });
}
function vendorFor(line, vendors){
  const sup = s(line.supplier);
  let v = sup ? vendors.find(function(x){ return low(x.name || x.company) === low(sup); }) : null;
  if (!v && !sup) { const cat = low(line.cat); v = cat ? vendors.find(function(x){ const c = low([x.category, x.trade, x.cat, x.type].join(' ')); return c.indexOf(cat) >= 0 || (x.defaultFor && low(x.defaultFor).indexOf(cat) >= 0); }) || null : null; }
  return { name: sup || s(v && (v.name || v.company)) || 'Supplier not set', email: low(v && (v.orderEmail || v.email || v.contactEmail)), id: s(v && v.id) };
}
function jobOf(data, e){ const ps = arr(data.projects); return ps.find(function(p){ return s(p.id) === s(e.pid); }) || ps.find(function(p){ return s(p.estimateId) === s(e.id) || s(p._lastEstId) === s(e.id); }) || null; }
function estSigned(e, reqs){ return reqs.some(function(r){ return r.kind === 'estimate' && s(r.refId) === s(e.id) && r.status === 'signed'; }) || /signed|accepted|won/i.test(s(e.status)) || !!e.signedAt; }
function jobSigned(p){ return !!(p && (p.contractSigned || p.contractSignedAt || p.signedAt || /active|in progress|scheduled/i.test(s(p.status)))); }
function signedWhen(e, p, reqs){
  const r = reqs.find(function(x){ return x.kind === 'estimate' && s(x.refId) === s(e.id) && x.status === 'signed'; });
  return Date.parse(s((r && (r.signedAt || r.updatedAt)) || e.signedAt || (p && (p.contractSignedAt || p.signedAt)) || e.updatedAt || e.savedAt)) || 0;
}
function poHtml(po, p){
  return '<p>Hello ' + esc(po.supplier) + ',</p><p>Please quote / confirm the order below for GrayCo Construction Services. Reference our PO <b>' + esc(po.poNo) + '</b> on the confirmation and delivery ticket.</p>' +
    '<table style="border-collapse:collapse;font-size:14px"><tr><th style="text-align:left;border-bottom:1px solid #ccc;padding:4px 8px">Item</th><th style="border-bottom:1px solid #ccc;padding:4px 8px">Qty</th><th style="border-bottom:1px solid #ccc;padding:4px 8px">Unit</th></tr>' +
    po.items.map(function(i){ return '<tr><td style="padding:4px 8px">' + esc(i.desc) + '</td><td style="padding:4px 8px;text-align:right">' + (i.qty == null ? '<b style="color:#b45309">enter qty</b>' : esc(String(i.qty))) + '</td><td style="padding:4px 8px">' + esc(i.unit || '') + '</td></tr>'; }).join('') + '</table>' +
    '<p>Deliver to: <b>' + esc(p.address || '') + '</b><br>Job: ' + esc(p.name || '') + ' (PO ' + esc(p.autoPO || '') + ')</p><p>Questions: ' + esc(p.pm || 'GrayCo') + ' · (901) 585-0944</p>' +
    '<p><b>Bill to: invoices@grayco-cs.com</b> (put the PO number on every invoice). Send order confirmations to orders@grayco-cs.com.</p>';
}
/* patch CLOSEOUT2 (owner 12/17: "if there is a way to get materials from estimate anywhere in our system and draft this supplier material list
   yes we want to do it but office doesn't need to approve that just do it"): a FINISHED estimate (or a signed one / a signed job) → one
   DRAFT PO per supplier from its material lines; an estimate with no material lines → the job's takeoff material list (⚡ Auto takeoff /
   PlanBuilder, gc_kv gc_autotakeoff_<job>). DRAFTS ONLY: no ✅ Approvals card, nothing e-mailed — a person opens the PO and sends it. */
function estFinished(e){
  if (e._isDraft === true || /draft|working|in progress/i.test(s(e.status))) return false;
  return !!(e.finishedAt || e.sentAt || e.finalAt || /sent|final|finish|complete|ready|approv|accept|won|signed/i.test(s(e.status)));
}
function finishedWhen(e){ return Date.parse(s(e.finishedAt || e.sentAt || e.finalAt || e.savedAt || e.updatedAt || e.createdAt)) || 0; }
function takeoffLines(rec){
  const AT = require('../../../autotakeoff-core.js'), waits = AT.waitLines(rec); rec = AT.provenOnly(rec);   /* patch WALLSTOP2: an amount nobody proved or confirmed is not ordered (the line stays, no amount) */
  const out = [];
  Object.keys(obj(rec && rec.trades)).forEach(function(k){ arr(rec.trades[k].materials).forEach(function(m){
    const d = s(m.item || m.desc || m.name); if (d) out.push({ desc: d, qty: num(m.qty) > 0 ? num(m.qty) : null, unit: s(m.unit), cat: k, supplier: s(m.supplier || m.vendor) }); }); });
  waits.forEach(function(w){ out.push({ desc: w.item, qty: null, unit: w.unit, cat: w.trade, supplier: '', staffNote: AT.NOT_PROVEN }); });
  return out;
}
async function jobPOs(ctx){
  const C = ctx.C, L = ctx.L, key = 'supplier_po_drafts', out = { made: 0, cards: 0, todos: 0, skipped: [] };
  const kv = await C.kvRead(['estimates', 'vendors', 'gc_sign_requests', 'gc_supplier_pos']);
  const reqs = arr(kv.gc_sign_requests), vendors = arr(kv.vendors), have = arr(kv.gc_supplier_pos), since = Date.parse(L.since[key]) || 0;
  let n = 0;
  for (const e of arr(kv.estimates)) {
    if (n >= CAP) break;
    if (!s(e.id) || e.deleted || e.isTemplate || e.recordOnly || e.noSend || e.estinPO) continue;
    if (isDone(L, key, e.id) || have.some(function(x){ return s(x.estimateId) === s(e.id); })) continue;
    const p = jobOf(ctx.data, e); if (!p || p.importedHistory || p.noSend) continue;
    const signed = estSigned(e, reqs) || jobSigned(p), fin = estFinished(e);
    if (!signed && !fin) continue;                                           /* a draft estimate we are still working on: nothing */
    if ((signed ? signedWhen(e, p, reqs) : finishedWhen(e)) < since) continue;   /* no burst: only what was finished / signed after the switch went ON */
    let mats = matLines(e), src = 'estimate';
    if (!mats.length) { const tk = await C.kvRead(['gc_autotakeoff_' + s(p.id).replace(/[^A-Za-z0-9_.-]/g, '')]); mats = takeoffLines(tk['gc_autotakeoff_' + s(p.id).replace(/[^A-Za-z0-9_.-]/g, '')]); src = 'takeoff'; }
    n++;
    if (!mats.length) { markDone(L, key, e.id, ctx.iso); continue; }
    const groups = {};
    mats.forEach(function(l){ const v = vendorFor(l, vendors), k = slug(v.name); (groups[k] = groups[k] || { v: v, items: [] }).items.push({ desc: l.desc, qty: l.qty, unit: l.unit, cat: l.cat, ...(l.staffNote ? { staffNote: l.staffNote } : {}) });   /* staffNote: shown above the draft, never on the paper or the bid site */ });
    let i = have.filter(function(x){ return s(x.pid) === s(p.id); }).length;
    const list = Object.keys(groups).map(function(k){ const g = groups[k]; i++;
      return { id: 'PO_' + e.id + '_' + k, pid: p.id, estimateId: e.id, poNo: s(p.autoPO || 'PO') + '-' + i, supplier: g.v.name, supplierEmail: g.v.email, vendorId: g.v.id, items: g.items,
        missingQty: g.items.filter(function(x){ return x.qty == null; }).length, status: 'draft', needsSupplier: !g.v.email || undefined, source: src, gate: src === 'takeoff' ? 2 : undefined, createdAt: ctx.iso, updatedAt: ctx.iso,
        by: 'CRM (server job, ' + (signed ? 'signed' : 'finished') + ' estimate' + (src === 'takeoff' ? ', takeoff materials' : '') + ')' }; });
    const hasAll = function(l){ return list.every(function(po){ return l.some(function(x){ return s(x.id) === po.id; }); }); };
    const w = await C.kvListUpdate('gc_supplier_pos', function(l){ const add = list.filter(function(po){ return !l.some(function(x){ return s(x.id) === po.id; }); }); return add.length ? { list: l.concat(add), check: hasAll } : null; });
    if (!w || !w.ok) { out.skipped.push(s(e.name || e.id) + ': PO list busy'); continue; }
    out.made += list.length;
    if (list.some(function(x){ return !x.supplierEmail; }) && await C.officeTodo('estin_po_' + e.id, '🚚 Pick the supplier for the material orders — ' + s(p.name), 'Estimate "' + s(e.name) + '": some materials have no supplier with an e-mail (Vendors). The draft POs are on the job\'s 🚚 Supplier orders.', { pid: p.id, kind: 'srvjobs' })) out.todos++;
    markDone(L, key, e.id, ctx.iso);
  }
  return out;
}

/* ════ proposal_maker (estimates whose customer copy is their own stored PDF) ═══════════════════════ */
function totalOf(e){ return Math.round((num(e.totalCharge) || num(e.quoteTotal) || num(e.contract) || num(e.total) || num(e.priceVal)) * 100) / 100; }
function startedAt(e){ return s(e.createdAt || e.created || e.savedAt || e.date || e.updatedAt).slice(0, 10); }
function changedAt(e){ return Date.parse(e.estinChangedAt || e.savedAt || e.updated || e.updatedAt || e.created || '') || 0; }
function ownPdf(e){ return e.customerSees !== 'template' && /^sb:crm-files\/[0-9a-f]{64}\.pdf$/.test(s(e.sourceRef)); }
function propEligible(e){
  if (!e || !s(e.id) || e.deleted === true) return 'deleted';
  if (e.isTemplate || /^TMP/.test(s(e.id)) || e._isDraft === true) return 'template / draft';
  if (e.supersededBy || e.portalHide === true || e.recordOnly === true || e.history === true || e.importHistory === true || e.noSend === true) return 'record-only';
  if (startedAt(e) && startedAt(e) < BOOT) return 'from before this build';
  if (e.estinHold === true || e.estinReview === true) return 'needs a look';
  if (e.estinNow === true) return 'a person pressed Send now (the page does it)';
  if (/won|signed|accept|lost|declin|dead|void|cancel|archiv/i.test(s(e.status))) return 'closed';
  if (!ownPdf(e)) return 'template proposal (the CRM page draws the PDF)';
  return 'ok';
}
const SAVE_NEVER_POSTS = true;   /* patch ESTSEND (owner 12/18): "sometimes we save and still have to edit" — saving an estimate never posts it
   or sends it; 📋 Post to portal / 📲 Text / ✉️ E-mail / 📤 Send on the estimate do, when a person taps them */
async function jobProposals(ctx){
  if (SAVE_NEVER_POSTS) return { requested: 0, skipped: [], off: 'saving an estimate never posts it (owner 12/18) — the buttons on the estimate do' };
  const C = ctx.C, L = ctx.L, key = 'proposal_maker', out = { requested: 0, skipped: [] };
  const kv = await C.kvRead(['estimates', 'gc_proposal_template']);
  if (obj(kv.gc_proposal_template).autoSend === false) return { off: 'proposal template: automatic proposals are off' };
  const since = Date.parse(L.since[key]) || 0;
  let n = 0;
  for (const e of arr(kv.estimates)) {
    if (n >= CAP) break;
    if (propEligible(e) !== 'ok') continue;
    const ch = changedAt(e); if (ch < since || ctx.now - ch < PROP_QUIET) continue;
    const st = obj(e.estin);
    const item = e.id + ':' + h32(JSON.stringify([s(e.sourceRef), totalOf(e), s(e.name)]));
    if (isDone(L, key, item) || (st.state && st.state !== 'error' && st.ref === s(e.sourceRef))) continue;
    const p = jobOf(ctx.data, e); if (!p) { out.skipped.push(s(e.name || e.id) + ': no job yet (the page makes the bidding job)'); continue; }
    n++;
    const r = await D.ps().request({ action: 'request', projectId: String(p.id), kind: 'estimate', refId: s(e.id), title: ('Estimate — ' + s(e.name || p.name)).slice(0, 120), amount: null, lines: [],
      docRef: s(e.sourceRef), docName: (s(e.sourceName) || ('Estimate — ' + s(e.name || p.name))).replace(/\.pdf$/i, '') + '.pdf', auto: true, estin: true, owner: s(e.estimator || e.by),
      priority: 'normal', apprTitle: ('📨 Put proposal in customer portal + send — ' + s(e.name || p.name)).slice(0, 120) }, WHO);
    if (r && r.out && r.out.ok) { out.requested++; markDone(L, key, item, ctx.iso); }
    else out.skipped.push(s(e.name || e.id) + ': ' + s(r && r.out && r.out.error));
  }
  return out;
}

/* ════ thank_you_queue ══════════════════════════════════════════════════════════════════════════════ */
const COMMERCIAL = ['Commercial Reno', 'Commercial TI', 'Commercial (Government / School)'];
async function jobThanks(ctx){
  /* patch CUSTTEXT3 (owner 12/17): the thank-you + review is ONE automatic text on paid completion (_lib/custtext3.js, run by
     portal-reminders) — no "paid off" card from here any more */
  return { queued: 0, stop: 0, skipped: [], moved: 'custtext3 (the text on paid completion)' };
  const C = ctx.C, L = ctx.L, key = 'thank_you_queue', out = { queued: 0, stop: 0, skipped: [] };
  const since = Date.parse(L.since[key]) || 0, data = ctx.data;
  const aq = await C.kvListRead(C.AQ_KEY || 'gc_approval_queue');
  const queued = {}; (aq ? aq.list : []).forEach(function(x){ queued[s(x.id)] = 1; });
  const dels = (Array.isArray(data.gc_deleted_projects) ? data.gc_deleted_projects : []).map(String);
  let opt = null, n = 0;
  for (const p of arr(data.projects)) {
    if (n >= CAP) break;
    const pid = s(p.id); if (!pid || dels.indexOf(pid) >= 0 || p.deleted || p.importedHistory || p.noSend || p.historyOnly) continue;
    if (COMMERCIAL.indexOf(s(p.jobType)) >= 0) continue;
    if (isDone(L, key, pid) || queued['appr_thanks_' + pid]) continue;
    const paid = C.jobPaidOffAt(data, p); if (!isFinite(paid) || paid < since) continue;
    const cell = phone10(p.clientPhone || p.customerPhone || p.phone);
    if (cell) { if (!opt) opt = await D.optouts(); if (opt[cell] || opt['+1' + cell] || opt['1' + cell]) { out.stop++; markDone(L, key, pid, ctx.iso); continue; } }   /* STOP list: no card */
    n++;
    const r = await C.approvalAction({ op: 'queue', kind: 'thank_you', projectId: pid, subject: 'Thank you from GrayCo Construction!',
      html: '<p>Hi ' + esc(D.hi(p)) + ',</p><p>Thank you for choosing GrayCo Construction for ' + esc(p.name) + '. It was a pleasure working with you.</p>' }, WHO);
    const o = (r && r.out) || {};
    if (o.ok || o.beforeGoLive || o.off || o.noEmail) markDone(L, key, pid, ctx.iso);   /* a final answer: never asked again */
    if (o.queued) out.queued++; else if (!o.ok || o.error) out.skipped.push(s(p.name || pid) + ': ' + s(o.error || 'not queued'));
  }
  return out;
}

/* ════ appt_confirmations ═══════════════════════════════════════════════════════════════════════════ */
const CUST_TYPES = /^(appointment|inspection|meeting|walkthrough|estimate|site.?visit|consult)$/i;
const CUST_WORDS = /estimate|walk.?through|consult|measure|site visit|inspection|appointment|\bstart\b|install|tear.?off|kick.?off|selection/i;
const NOT_CUST = /^(personal|reminder|sub_work|delivery)$/i;
function isCustomerItem(r, p){
  if (!r || !r.id || !r.pid || !p || require('./schedvis.js').isHeld(r)) return false;   /* SCHEDHOLD: on hold with its job */
  if (r.customerVisible === false || r.notify === false) return false;
  /* patch SCHEDREVIEW: a sub's work row (their portal days, a row with a sub / vendor on it) is never a customer appointment */
  try { const SY = require('./schedsync.js'); if (SY.subAssigned(r) && r.notify !== true && r.customerVisible !== true) return false; } catch (e) {}
  if (r.notify === true || (r.portal === true && r.notifyCustomer === true)) return true;
  if (NOT_CUST.test(s(r.type))) return false;
  if (/lost|dead|cancel|complete|closed/.test(low(p.status))) return false;
  return CUST_TYPES.test(s(r.type)) || CUST_WORDS.test(s(r.title));
}
let CUR_NAMES = [];   /* patch SCHEDREVIEW: the names never to show the customer (the job's subs / vendors / staff), set per job in jobAppts */
function what(r, names){
  let t = s(r.title).replace(/^.*?—\s*/, '');
  try { t = require('./schedsync.js').neutral(t, names || CUR_NAMES); } catch (e) {}   /* patch SCHEDREVIEW: never a sub / crew name */
  t = t.replace(/\$\s?[\d,]+(\.\d+)?/g, '').replace(/\s+/g, ' ').trim();   /* patch SCHEDREVIEW: never a price */
  return t || ({ inspection: 'Inspection', meeting: 'Meeting', appointment: 'Appointment', work: 'Work day' })[low(r.type)] || 'Appointment';
}
function windowOf(r){
  const t = s(r.time); if (!/^\d{1,2}:\d{2}/.test(t)) return 'during the day (your PM will text when the crew is on the way)';
  const h = +t.split(':')[0], m = t.split(':')[1].slice(0, 2); let end = (h + 2) + ':' + m;
  if (/^\d{1,2}:\d{2}/.test(s(r.endTime))) { const eh = +s(r.endTime).split(':')[0]; if (eh > h && eh - h <= 3) end = s(r.endTime); }
  return 'between ' + niceTime(t) + ' and ' + niceTime(end);
}
function pmNameOf(p){ return s(p && (p.pm || p.projectManager)); }
function apptHtml(kind, r, p, pm){
  const addr = s(r.address) || s(p.address), phone = s(pm && pm.phone) || '(901) 585-0944';
  const lead = kind === 'appt_reminder' ? 'A quick reminder: we will see you <b>tomorrow, ' + esc(niceDate(r.date)) + '</b>.' : 'This confirms your appointment with GrayCo on <b>' + esc(niceDate(r.date)) + '</b>.';
  return '<p>Hi ' + esc(D.hi(p)) + ',</p><p>' + lead + '</p><table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.6;margin:10px 0">' +
    '<tr><td style="color:#55626F;padding-right:12px">What</td><td><b>' + esc(what(r)) + '</b></td></tr>' +
    '<tr><td style="color:#55626F;padding-right:12px">When</td><td>' + esc(niceDate(r.date)) + ', ' + esc(windowOf(r)) + '</td></tr>' +
    (addr ? '<tr><td style="color:#55626F;padding-right:12px">Where</td><td>' + esc(addr) + '</td></tr>' : '') + '</table>' +
    '<p>Your project manager: <b>' + esc((pm && pm.name) || 'your GrayCo project manager') + '</b> · ' + esc(phone) + '</p><p>Need a different time? Just reply or call ' + esc(phone) + '.</p>';
}
async function jobAppts(ctx){
  const C = ctx.C, L = ctx.L, out = { confirm: 0, remind: 0, learned: 0 };
  const sk = await C.kvRead(['schedule']), rows = arr(sk.schedule), data = ctx.data;
  const c = central(ctx.now), today = c.ymd, tomorrow = addDays(today, 1), horizon = addDays(today, 14);
  const firstLook = !L.seen.appt; const seen = obj(L.seen.appt), next = {};
  /* patch CUSTMSG (owner 12/17): the appointment confirmations are welcome.js's texts (the first one rides in the welcome) — no second
     confirmation card from here for an appointment welcome.js tracks */
  let wTracked = {}; try { wTracked = (await require('./welcome.js').trackedAppts()) || {}; } catch (e) { wTracked = {}; }
  let n = 0;
  for (const r of rows) {
    if (!r || !r.id) continue;
    const sig = s(r.date) + ' ' + s(r.time); next[r.id] = sig;
    const p = arr(data.projects).find(function(x){ return s(x.id) === s(r.pid); });
    if (!isCustomerItem(r, p) || !/^\d{4}-\d{2}-\d{2}/.test(s(r.date)) || s(r.date).slice(0, 10) < today) continue;
    try { CUR_NAMES = require('./schedsync.js').otherNames(p, data, null).concat(arr(data.users).map(function(u){ return s(u.name); }).filter(function(n){ return n.length >= 3 && !(pmNameOf(p) && low(n) === low(pmNameOf(p))); })); } catch (e) { CUR_NAMES = []; }   /* patch SCHEDREVIEW */
    if (firstLook) { out.learned++; continue; }
    if (n >= CAP) { next[r.id] = seen[r.id]; continue; }   /* the rest next run */
    const pm = C.pmOf(data, p), day = s(r.date).slice(0, 10).replace(/-/g, '');
    if (wTracked[s(r.id)]) continue;   /* CUSTMSG: welcome.js confirms it */
    if (seen[r.id] !== sig && s(r.date).slice(0, 10) <= horizon) {   /* made or moved (or now within 14 days) */
      n++;
      const q = await C.approvalAction({ op: 'queue', kind: 'appt_confirm', autoAppt: true, projectId: p.id, sourceAt: s(r.updatedAt || r.createdAt), apptAt: sig, ref: r.id + '_' + day + s(r.time).replace(/\D/g, ''),
        title: '📅 Confirm ' + what(r) + ' — ' + s(p.name) + ' (' + niceDate(r.date) + ')', subject: 'Confirmed: ' + what(r) + ' on ' + niceDate(r.date) + ' — GrayCo', html: apptHtml('appt_confirm', r, p, pm) }, WHO);
      if (q && q.out && q.out.ok) out.confirm++;
    }
    const rk = r.id + '_' + day;
    if (s(r.date).slice(0, 10) === tomorrow && c.hour >= 16 && !isDone(L, 'appt_reminder', rk)) {
      n++;
      const q = await C.approvalAction({ op: 'queue', kind: 'appt_reminder', autoAppt: true, projectId: p.id, ref: rk, title: '⏰ Reminder: ' + what(r) + ' tomorrow — ' + s(p.name),
        subject: 'Reminder: GrayCo ' + what(r).toLowerCase() + ' tomorrow (' + niceDate(r.date) + ')', html: apptHtml('appt_reminder', r, p, pm) }, WHO);
      if (q && q.out && q.out.ok) out.remind++;
      markDone(L, 'appt_reminder', rk, ctx.iso);
    }
  }
  Object.keys(require('./schedvis.js').heldIn(sk.schedule)).forEach(function(id){ if (seen[id]) next[id] = seen[id]; else delete next[id]; });   /* SCHEDHOLD: back at the same time = not a new appointment */
  L.seen.appt = next;
  return out;
}


/* ════ round 2: record changes as DRAFT cards (approve → the CRM page applies it, srvapply.js) ═══════════════════════════════ */
function money(n){ return '$' + (Math.round(num(n) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function invList(data){ const seen = {}, out = []; ['invs', 'invoices'].forEach(function(k){ arr(data[k]).forEach(function(r){ const id = s(r.id); if (id && seen[id]) return; if (id) seen[id] = 1; out.push(r); }); }); return out; }
function deadInv(r){ return !!(r.deleted || r.archived || /void|cancel|deleted|archiv/i.test(s(r.status))); }
function projOf(data, pid){ return arr(data.projects).find(function(p){ return s(p.id) === s(pid); }) || null; }
/* one card (staff only: amounts are fine here) — fixed id, so asking again is harmless */
async function fixCard(ctx, o){
  const C = ctx.C, p = o.pid ? projOf(ctx.data, o.pid) : null;
  const ok = await C.queueApproval({ id: o.id, kind: o.kind, title: s(o.title).slice(0, 120), pid: s(o.pid), jobName: s(p && p.name), pm: p ? C.pmOf(ctx.data, p) : null,
    channel: 'crm', to: '', subject: s(o.title).slice(0, 200), html: o.html, attachments: [], priority: o.priority || 'normal',
    meta: Object.assign({ by: WHO.email, server: true, apply: o.apply, risk: o.risk || 'medium' }, o.meta || {}) });
  return !!ok;
}
function cardHtml(lines){ return '<p>' + lines.map(esc).join('<br>') + '</p><p style="color:#55626F">Approve → the CRM makes this change the next time it syncs. Nothing is sent to anyone.</p>'; }

/* progress_autodraw: the job's % reached a draw milestone that is not billed → ONE draw_draft card (the PM approves). The amount is
   the job's own contract × the milestone − what is already invoiced to the client — never a made-up number. */
function validDraws(ds){ const raw = String(ds || '').split('/').map(function(x){ return parseFloat(String(x).replace('%', '').trim()); }).filter(function(n){ return !isNaN(n) && n > 0; });
  const sum = raw.reduce(function(a, b){ return a + b; }, 0); return { ok: raw.length > 0 && Math.abs(sum - 100) < 0.51, raw: raw }; }
function milestones(p){
  const v = validDraws(p.drawSchedule), raw = v.ok ? v.raw : validDraws('50/50').raw, total = raw.reduce(function(a, b){ return a + b; }, 0) || 100;
  let cum = 0; return raw.map(function(share, i){ cum += share; return { n: i + 1, at: Math.round(cum / total * 100) }; });
}
async function jobDraws(ctx){
  const data = ctx.data, L = ctx.L, key = 'progress_autodraw', out = { cards: 0 };
  if (out) return Object.assign(out, { drag: true });   /* patch PAYTERMS2 (owner 12/17): a person's progress drag bills on the CRM page (the switch is ON by default now) — the server never sweeps every job */
  const invs = invList(data), aq = await ctx.C.kvListRead(ctx.C.AQ_KEY || 'gc_approval_queue'), have = {}; (aq ? aq.list : []).forEach(function(x){ have[s(x.id)] = 1; });
  let n = 0;
  for (const p of arr(data.projects)) {
    if (n >= CAP) break;
    if (!s(p.id) || p.importedHistory || p.noAutomations || p.noSend || p.deleted || /lost|dead|cancel|archiv/i.test(s(p.status))) continue;
    if (p.auto && (p.auto.drawInvoices === false && p.auto.invoiceEmail === false)) continue;
    if (p.billing && typeof p.billing === 'object' && s(p.billing.method)) continue;   /* patch BILLMETHODS: the job's own billing setup bills it (billmethods.js) — never two draw engines on one job */
    if (require('../../../stagesync-core.js').graceActive(p, Date.now())) continue;   /* patch STAGESYNC: the 1-day grace after a progress jump (Undo / Send now / Hold on the job) */
    const contract = num(p.contract), pct = num(p.pct); if (!contract || !pct) continue;
    const sur = milestones(p).filter(function(m){ return pct >= m.at; }); if (!sur.length) continue;
    const top = sur[sur.length - 1], invId = 'INV_AUTO_' + p.id + '_' + top.at, cid = 'appr_draw_draft_' + p.id + '_' + top.at;
    if (isDone(L, key, cid) || have[cid] || invs.some(function(r){ return s(r.id) === invId; })) continue;
    const billed = Math.round(invs.filter(function(r){ return s(r.pid) === s(p.id) && r.type === 'client' && !deadInv(r) && r.drawType !== 'change_order'; }).reduce(function(a, r){ return a + num(r.amt); }, 0) * 100) / 100;
    const target = Math.round(contract * top.at) / 100, amt = Math.round((target - billed) * 100) / 100;
    if (amt <= 0.01) { markDone(L, key, cid, ctx.iso); continue; }
    n++;
    const label = top.at >= 100 ? (billed > 0 ? 'Final' : 'Final (100%)') : ('Draw to ' + top.at + '%'), d = central(ctx.now).ymd;
    const inv = { id: invId, pid: p.id, type: 'client', drawType: label, client: s(p.client), customer: s(p.client), po: s(p.autoPO || p.po), autoPO: s(p.autoPO || p.po), project: s(p.name),
      desc: label + ' at ' + pct + '% complete — ' + s(p.name), amt: amt, date: d, due: addDays(d, 30), status: 'draft', createdBy: 'server job (milestone, approved)', isFinal: top.at >= 100, created: d, createdAt: ctx.iso };
    if (await fixCard(ctx, { id: cid, kind: 'draw_draft', pid: p.id, title: '🧾 Draw invoice draft — ' + label + ' · ' + s(p.name), risk: 'medium',
      html: cardHtml(['Job: ' + s(p.name) + ' (PO ' + s(p.autoPO) + ')', 'Progress: ' + pct + '% — milestone ' + top.at + '% reached', 'Contract ' + money(contract) + ' × ' + top.at + '% = ' + money(target) + '; already invoiced ' + money(billed), 'Proposed invoice: ' + money(amt) + '. ' + require('./invsend.js').cardSay(amt)]),
      apply: { op: 'create_invoice', target: invId, pid: p.id, data: { invoice: inv } }, meta: { amount: amt, milestone: top.at } })) out.cards++;
    markDone(L, key, cid, ctx.iso);
  }
  return out;
}
/* auto_mark_paid: an open client invoice + a payment on the same job with the same amount (not linked yet) → a card */
/* auto_mark_paid — patch CLOSEOUT2 (owner 12/17): each recorded payment not tied to an invoice yet → _lib/paymatch.js. A sure match →
   recorded on its invoice by itself (srvapply apply_payment: paid, or the balance lowered for a part payment) with how it matched;
   anything less sure → ONE office card "💵 Which invoice is this payment for?" with the top 3 (closeout2.js decides it). Only payments
   recorded after the switch was first seen ON here (no burst over old payments). */
async function jobMarkPaid(ctx){
  const data = ctx.data, L = ctx.L, key = 'auto_mark_paid', out = { auto: 0, cards: 0, none: 0 }, since = Date.parse(L.since[key]) || 0;
  const PM = require('./paymatch.js'), invs = invList(data), used = {};
  invs.forEach(function(iv){ arr(iv.payments).forEach(function(x){ if (s(x.id || x.paymentId)) used[s(x.id || x.paymentId)] = 1; }); if (s(iv.paymentId)) used[s(iv.paymentId)] = 1; });
  let n = 0;
  /* patch ACCTANS (owner 12/24: "when a payment is found without an invoice make it an invoice and match it to the correct job"): + the
     payments kept on the job itself; a payment no invoice has → its own invoice, already paid by it (acctans-core.js payinv, one fixed id) */
  const PI = require('../../../acctans-core.js').payinv, cos = arr(data.changeOrders).concat(arr(data.cos)); let now = invs.slice();   /* now = the invoices with this run's payments on them */
  const jobs = {}, all = arr(data.projectPayments).slice(); arr(data.projects).forEach(function(p){ if (s(p.id)) jobs[s(p.id)] = p; });
  const histJob = function(p){ return !p || p.importedHistory === true || p.noSend === true || p.historyOnly === true; };
  arr(data.projects).forEach(function(p){ const own = arr(p.drawPayments).concat(arr(p.payments)); if (!own.length || histJob(p) || p.deleted === true) return;
    PI.loose(p, invs, own).forEach(function(x){ if (!arr(data.projectPayments).some(function(y){ return s(y.pid) === s(p.id) && PI.amount(y) === PI.amount(x) && Math.abs(Date.parse(s(y.date)) - Date.parse(s(x.date))) <= 3 * 864e5; })) all.push(Object.assign({}, x, { pid: s(p.id), _onJob: true })); }); });
  for (const pay of all) {
    if (n >= CAP) break;
    const pid = s(pay.id); if (!pid || used[pid] || pay._linkedInv || pay.invoiceId || pay.invId || pay.deleted || pay.void || /void|bounced|reversed|failed|returned|declined/i.test(s(pay.status))) continue;
    if (isDone(L, key, 'pay_' + pid)) continue;
    const typed = Date.parse(s(pay.createdAt || pay.at || pay.recordedAt)) || 0, when = typed || Date.parse(s(pay.date).slice(0, 10) + 'T23:59:59Z') || 0;
    if (when < since) continue;
    const at = PM.jobOf(pay, data.projects), job = at ? jobs[at.pid] : null;
    let m = PM.match(pay, { invoices: invs, projects: data.projects });
    if (m.decision !== 'auto' && job) m = PM.match(Object.assign({}, pay, { pid: at.pid }), { invoices: invs.filter(function(v){ return s(v.pid) === at.pid; }), projects: data.projects });   /* only that job's invoices */
    else if (m.decision === 'ask' && !job && !m.top.some(function(c){ return c.keys.strong.length || c.keys.amountOk; })) continue;   /* nothing to go by: 📥 Needs a job (the CRM's list) */
    if (m.decision === 'none' && !job) continue;
    if (m.decision === 'none') {
      if (typed && ctx.now - typed < 10 * 60e3) continue;   /* somebody may be typing its invoice right now */
      if (histJob(job)) { markDone(L, key, 'pay_' + pid, ctx.iso); continue; }
      const amt = PI.amount(pay), mine = invs.filter(function(v){ return s(v.pid) === at.pid; });
      if (!PI.loose(job, invs, [Object.assign({}, pay, { invId: '' })]).length) { out.none++; markDone(L, key, 'pay_' + pid, ctx.iso); continue; }   /* an invoice already has this money */
      const draft = mine.filter(function(v){ return /draft|pm_review/i.test(s(v.status)) && !deadInv(v) && !/sub|vendor/i.test(s(v.type)) && Math.abs(num(v.amt != null ? v.amt : v.amount) - amt) < 0.005; });
      n++; let r = null;
      if (draft.length === 1) r = await D.sa().queueAuto({ id: 'apply_paymatch_' + pid, op: 'apply_payment', target: s(draft[0].id), pid: at.pid, data: { invoiceId: s(draft[0].id), paymentId: pid, amount: amt, paidDate: s(pay.date).slice(0, 10), how: at.how + ' + the draft invoice of that amount' }, why: 'payment ' + money(amt) + ' ' + at.how });
      else { const pl = PI.plan(pay, job, now, cos, { at: ctx.iso, by: 'server job' }), v = pl && pl.invoice, put = pl && pl.act === 'put';   /* its own invoice, or (the contract is all billed) on the last paid one — the page decides again with what it has */
        if (pl && pl.act !== 'have') { r = await D.sa().queueAuto({ id: 'apply_payinv_' + PI.id(pid), op: 'create_invoice', target: v.id, pid: at.pid, data: put ? { pid: at.pid, on: pl.on, payment: Object.assign({}, pl.row, { onJob: !!pay._onJob }), by: 'server job' } : { invoice: v, payment: { id: pid, onJob: !!pay._onJob } }, why: 'payment ' + money(amt) + ' had no invoice; ' + at.how });
          now = put ? now.map(function(x){ return s(x.id) === pl.on ? v : x; }) : now.concat([v]); if (r && r.ok && !r.already) out.made = (out.made || 0) + 1; } }
      if (r && r.ok) markDone(L, key, 'pay_' + pid, ctx.iso);
      continue;
    }
    n++;
    if (m.decision === 'auto') {
      const c = m.pick, amt = Math.round(num(pay.amount != null ? pay.amount : pay.amt) * 100) / 100;
      const r = await D.sa().queueAuto({ id: 'apply_paymatch_' + pid, op: 'apply_payment', target: c.invoiceId, pid: c.pid,
        data: { invoiceId: c.invoiceId, paymentId: pid, amount: amt, paidDate: s(pay.date).slice(0, 10), how: m.how }, why: 'payment ' + money(amt) + ' ' + m.how });
      if (r && r.ok) { out.auto++; markDone(L, key, 'pay_' + pid, ctx.iso); }
      continue;
    }
    const amt = Math.round(num(pay.amount != null ? pay.amount : pay.amt) * 100) / 100, who = s(pay.payer || pay.customer || pay.client || pay.from || pay.method);
    const r = await D.ib().addCard({ key: 'paymatch_' + pid.replace(/[^A-Za-z0-9_.:|@-]/g, ''), kind: 'payment_match', roles: ['office', 'admin'], risk: 'medium', handler: 'closeout2.js',
      title: '💵 Which invoice is this payment for? ' + money(amt) + (who ? ' — ' + who : ''), sub: m.top.map(function(c, i){ return (i + 1) + '. ' + c.label; }).join(' · ').slice(0, 120),
      onApprove: 'Records the payment on choice 1 (open it to pick another, or None of these)', where: 'Which invoice? (the payment)', link: '#paymatch=' + pid.replace(/[^A-Za-z0-9_.:-]/g, ''),
      jobId: s(pay.pid) || (at ? at.pid : ''), amount: amt,
      meta: { payment: { id: pid, amount: amt, date: s(pay.date).slice(0, 10), payer: who, memo: s(pay.memo || pay.ref || pay.reference || pay.note).slice(0, 160), pid: s(pay.pid) || (at ? at.pid : ''), onJob: !!pay._onJob, checkNo: s(pay.checkNo), method: s(pay.method) },
        choices: m.top.map(function(c){ return { invoiceId: c.invoiceId, pid: c.pid, label: c.label, amount: c.amount, balance: c.balance, why: c.why }; }), why: s(m.why) } });
    if (r && r.ok) { out.cards++; markDone(L, key, 'pay_' + pid, ctx.iso); }
  }
  return out;
}
/* the jobs whose PO stands alone in a text (the page's rule: one of the text's letter / number runs IS the PO) */
function posIn(projects, text){
  const runs = {}; s(text).split(/[^A-Za-z0-9]+/).forEach(function(a){ if (a) runs[a.toLowerCase()] = 1; });
  return projects.filter(function(p){ const po = s(p.autoPO || p.poNumber || p.po).replace(/[^A-Za-z0-9]/g, '').toLowerCase(); return po && runs[po] === 1; });
}
function textOf(x){ return [x.desc, x.description, x.memo, x.note, x.notes, x.vendor, x.payee, x.client, x.customer, x.name, x.projName, x.po, x.projPO, x.ref, x.invNum, x.address, x.jobAddress].map(s).join(' | '); }
/* expense_job_autofill: an expense on no job whose memo carries exactly ONE job's PO → a card */
/* expense_job_autofill — patch CLOSEOUT2 (owner 12/17: ON): a charge on no job whose memo carries exactly ONE job's PO → put on that job by
   itself (srvapply set_expense_job, already approved — the page applies it; a charge someone has put on a job by hand is never moved:
   the page checks again). Each charge once (fixed change id + the ledger). */
async function jobExpenseJob(ctx){
  const L = ctx.L, key = 'expense_job_autofill', out = { moved: 0 }, kv = await ctx.C.kvRead(['expenses']), projects = arr(ctx.data.projects);
  let n = 0;
  for (const x of arr(kv.expenses)) {
    if (n >= CAP) break;
    if (!s(x.id) || s(x.pid) || s(x.jobId) || x.overhead || x.deleted || x.jobLinkedBy || x.unlinkedBy) continue;
    const hits = posIn(projects, textOf(x)); if (hits.length !== 1) continue;
    const p = hits[0], item = 'exp_' + s(x.id); if (isDone(L, key, item)) continue;
    n++;
    const r = await D.sa().queueAuto({ id: 'apply_expjob_' + s(x.id), op: 'set_expense_job', target: s(x.id), pid: p.id,
      data: { expenseId: s(x.id), pid: p.id, how: 'PO ' + s(p.autoPO) + ' in the memo (automatic)', onlyIfNoJob: true }, why: 'PO ' + s(p.autoPO) + ' in the memo' });
    if (r && r.ok) { out.moved++; markDone(L, key, item, ctx.iso); }
  }
  return out;
}

/* ════ closeout_autopilot — patch CLOSEOUT2 (owner 12/17) ════════════════════════════════════════════════════════════════════
   The job's work is done (100 %, the final invoice sent, or the PM marked the work complete) → the job's PM gets ONE 🔔 + To-Do with
   the closeout papers checklist. The papers are encouraged, not required. Nothing is completed or archived here: the page completes
   the job by itself the moment it is paid in full (pmcloseout.js paidRule, PAIDCHECKS owner 12/19). The first run only learns which jobs are done already (no burst). */
const CO_PAPERS = ['Warranty certificate', 'Certificate of completion', 'Final photos', 'Lien waivers', 'Permit final', 'The 📦 Closeout list'];
function workDone(p, invs){
  if (num(p.pct) >= 100) return 'the work is at 100 %';
  if (p.workCompleteAt || p.workDone === true || /^(complete|work_?complete|work_?done)$/i.test(s(p.jobStage))) return 'the PM marked the work complete';
  if (invs.some(function(iv){ return s(iv.pid) === s(p.id) && (iv.type === 'client' || !iv.type) && !deadInv(iv) && !/draft/i.test(s(iv.status)) && (iv.isFinal === true || /final/i.test(s(iv.drawType || iv.kind || iv.desc))); })) return 'the final invoice was sent';
  return '';
}
function pmUserOf(data, p){
  const U = arr(data.users), e = low(p.pmEmail), id = low(p.pmId || p.pmUserId), nm = low(p.pm || p.pmName);
  return U.find(function(u){ return (e && low(u.email) === e) || (id && low(u.id) === id); }) || U.find(function(u){ return nm && low(u.name) === nm; }) || null;
}
async function jobCloseout(ctx){
  const C = ctx.C, L = ctx.L, data = ctx.data, out = { notices: 0, learned: 0 }, invs = invList(data);
  const first = !L.seen.closeout, seen = obj(L.seen.closeout);
  let n = 0;
  for (const p of arr(data.projects)) {
    const pid = s(p.id); if (!pid || seen[pid] || p.deleted || p.importedHistory || p.historyOnly || p.noAutomations) continue;
    if (/lost|dead|cancel|declin|bid|lead|archiv|^complete|^closed|^done/i.test(s(p.status)) || (p.pmCloseout && p.pmCloseout.at)) continue;
    const why = workDone(p, invs); if (!why) continue;
    if (first) { seen[pid] = ctx.iso; out.learned++; continue; }
    if (n >= CAP) break;
    n++;
    const pm = pmUserOf(data, p), email = low(pm && pm.email), name = s(p.name || pid);
    const body = 'Closeout papers (encouraged, not required): ' + CO_PAPERS.join(' · ') + '. Once every customer invoice is paid in full the job is Completed by itself and your commission starts — no tap needed. ✅ Close out job is only for a job with nothing billed (PAIDCHECKS, owner 12/19).';
    const at = ctx.iso, todo = { id: 'PMCO_' + pid, kind: 'assigned', pmCloseoutFor: pid, pid: pid, closeoutList: CO_PAPERS, label: '🏁 Close out ' + name + ' — ' + why,
      note: body, assignees: email ? [email] : [], assignee: s(pm && pm.name), personal: !!email, shared: !email, prio: 'normal', addedBy: 'GrayCo CRM', addedAt: at, updatedAt: at, done: false };
    const has = function(l){ return l.some(function(x){ return x && s(x.id) === todo.id; }); };
    try { await C.kvListUpdate('gc_office_tasks', function(l){ const x = l.find(function(y){ return y && s(y.id) === todo.id; }); if (x && !x.done) return null; return { list: x ? l.map(function(y){ return y === x ? todo : y; }) : l.concat([todo]), check: has }; }); } catch (e) {}
    try { if (email) await D.bell([email], { kind: 'n_job', key: 'closeout:' + pid, title: '🏁 ' + name + ': ' + why + ' — tick the closeout papers', body: body, link: '#job=' + encodeURIComponent(pid) }); } catch (e) {}
    seen[pid] = ctx.iso; out.notices++;
  }
  L.seen.closeout = seen;
  return out;
}

/* ════ companycam_new_jobs: the review of a new photo project's job — patch CLOSEOUT2 (owner 12/17) ═════════════════════════
   A job made from a NEW GrayCo Photos project (＋ New project) or a new CompanyCam project whose own-lead claim is still pending →
   ONE ✅ Approvals card for the admins ("📸 New PM job from photos — confirm it is <PM>'s own job"); waiting 24 h → the office may
   approve it too. Approve → own lead confirmed; not approved → a GrayCo lead (closeout2.js). Decided on the job another way → the card
   is closed. Only jobs made after the switch was first seen ON here. */
function photoJob(p){ return /grayco photos|companycam/i.test(s(p.createdVia) + ' ' + s(p.source)) || /^(PRJcc_|LCC_|LCCR_)/.test(s(p.id)) || p._ccServer === true; }
async function jobPhotoReview(ctx){
  const L = ctx.L, key = 'companycam_new_jobs', out = { cards: 0, office: 0, closed: 0 }, since = Date.parse(L.since[key]) || 0, IB = D.ib();
  const cur = await IB.D.kvListRead(IB.CARDS), cards = {}; (cur ? cur.list : []).forEach(function(c){ if (c && c.key) cards[c.key] = c; });
  let n = 0;
  for (const p of arr(ctx.data.projects)) {
    const pid = s(p.id), claim = obj(p.ownLeadClaim), ck = 'card:photojob_' + pid.replace(/[^A-Za-z0-9_.:|@-]/g, ''), c = cards[ck];
    if (!pid || !photoJob(p)) continue;
    if (c && c.status === 'waiting' && claim.state && claim.state !== 'pending') { await IB.resolveCard(ck, 'done', 'Decided on the job (' + s(claim.state) + ')', s(claim.decidedBy) || 'GrayCo'); out.closed++; continue; }
    if (claim.state !== 'pending' || p.deleted || /lost|dead|cancel/i.test(s(p.status))) continue;
    const made = Date.parse(s(claim.at || p.createdAt || p.created)) || 0;
    if (made < since) continue;
    const pm = s(claim.pm || p.pm) || 'the PM', name = s(p.name || p.client || p.address || pid);
    const via = /companycam/i.test(s(p.createdVia) + s(p.source) + pid) ? 'CompanyCam' : 'GrayCo Photos';
    const card = function(office){ return { key: ck, kind: 'photo_new_job', roles: office ? ['admin', 'office'] : ['admin'], risk: 'medium', handler: 'closeout2.js', jobId: pid,
      title: '📸 New PM job from photos — ' + name + ': confirm it is ' + pm + '’s own job',
      sub: ((s(p.address) ? s(p.address) + ' · ' : '') + 'Bidding · made in ' + via + ' by ' + pm + (office ? ' · no admin in 24 h — the office may approve' : '')).slice(0, 120),
      onApprove: 'Confirms it as ' + pm + '’s own job (Not approved = a GrayCo lead)', where: 'The job', link: '#job=' + pid.replace(/[^A-Za-z0-9_.:-]/g, ''), meta: { pid: pid, pm: pm, why: s(claim.why).slice(0, 300) } }; };
    if (!c) {
      if (n >= CAP) break; n++;
      const r = await IB.addCard(card(false));
      if (r && r.ok) out.cards++;
      continue;
    }
    if (c.status === 'waiting' && arr(c.roles).indexOf('office') < 0 && ctx.now - (Date.parse(s(c.createdAt)) || ctx.now) >= 24 * 3600e3) {
      const r = await IB.addCard(card(true));
      if (r && r.ok) out.office++;
    }
  }
  return out;
}
/* legacy_po_route: an invoice on no job whose PO is exactly one job's PO → a card */
async function jobInvoiceJob(ctx){
  const L = ctx.L, key = 'legacy_po_route', out = { cards: 0 }, projects = arr(ctx.data.projects);
  let n = 0;
  for (const iv of invList(ctx.data)) {
    if (n >= CAP) break;
    if (!s(iv.id) || s(iv.pid) || !s(iv.po) || deadInv(iv)) continue;
    const hits = projects.filter(function(p){ return s(p.autoPO) && low(p.autoPO) === low(iv.po); }); if (hits.length !== 1) continue;
    const p = hits[0], cid = 'appr_record_fix_inv_' + s(iv.id); if (isDone(L, key, cid)) continue;
    n++;
    if (await fixCard(ctx, { id: cid, kind: 'record_fix', pid: p.id, title: '🔗 Put invoice on ' + s(p.name) + '? (PO ' + s(p.autoPO) + ')',
      html: cardHtml(['Invoice: ' + s(iv.invNum || iv.desc || iv.id) + ' · ' + s(iv.sub || iv.client || '') + ' · ' + money(iv.amt), 'Its PO ' + s(iv.po) + ' is job ' + s(p.name) + '.']),
      apply: { op: 'set_invoice_job', target: s(iv.id), pid: p.id, data: { invoiceId: s(iv.id), pid: p.id } } })) out.cards++;
    markDone(L, key, cid, ctx.iso);
  }
  return out;
}
/* dup_invoice_delete: a duplicate sub invoice (same sub, amount, PO, date, job, number) or a $0 sub row → a card; approve ARCHIVES it */
async function jobDupInvoices(ctx){
  const L = ctx.L, key = 'dup_invoice_delete', out = { cards: 0 }, seen = {};
  let n = 0;
  const subs = invList(ctx.data).filter(function(iv){ return iv.type === 'sub' && !deadInv(iv); })
    .sort(function(a, b){ return s(a.createdAt || a.recvDate || a.date) < s(b.createdAt || b.recvDate || b.date) ? -1 : 1; });   /* the oldest copy is kept */
  for (const iv of subs) {
    if (n >= CAP) break;
    const amt = Math.round(num(iv.amt != null ? iv.amt : iv.amount) * 100) / 100;
    const sig = [low(iv.sub || iv.subId || iv.company || iv.from), amt, low(iv.po), s(iv.recvDate || iv.date).slice(0, 10), s(iv.pid), low(iv.invNum || iv.number)].join('|');
    let why = '';
    if (!(amt > 0) && !arr(iv.lines).length) why = '$0 row with no lines';
    else if (seen[sig]) why = 'duplicate of ' + seen[sig];
    else { seen[sig] = s(iv.id); continue; }
    const cid = 'appr_record_fix_dup_' + s(iv.id); if (isDone(L, key, cid)) continue;
    n++;
    if (await fixCard(ctx, { id: cid, kind: 'record_fix', pid: iv.pid, title: '🗄 Archive sub invoice? ' + why,
      html: cardHtml(['Sub invoice: ' + s(iv.sub || iv.company || '') + ' · ' + s(iv.invNum || iv.id) + ' · ' + money(amt), 'Why: ' + why, 'Approve archives it (kept, never deleted).']),
      apply: { op: 'archive_invoice', target: s(iv.id), pid: s(iv.pid), data: { invoiceId: s(iv.id), why: why } } })) out.cards++;
    markDone(L, key, cid, ctx.iso);
  }
  return out;
}

/* expense_autopost (round 3): the page's 5-day rules on the expense approvals list (gc_expense_approvals) — waiting 5 days
   (counted from when the switch went ON here, no burst): MATCHED → "post to the job P&L?" card; UNMATCHED → "needs a job" card
   for the office (approve = escalated). Approve → the page applies it (the expense posted / the list entry updated). */
async function jobExpensePost(ctx){
  const L = ctx.L, key = 'expense_autopost', out = { post: 0, escalate: 0 }, since = Date.parse(L.since[key]) || 0;
  const kv = await ctx.C.kvRead(['gc_expense_approvals', 'expenses']), exps = arr(kv.expenses);
  let n = 0;
  for (const a of arr(kv.gc_expense_approvals)) {
    if (n >= CAP) break;
    if (a.status !== 'pending_pm' || !s(a.expId)) continue;
    const age = (ctx.now - Math.max(Date.parse(s(a.enteredAt)) || 0, since)) / 864e5; if (age < 5) continue;
    const x = exps.find(function(e){ return s(e.id) === s(a.expId); }); if (!x || x._posted || x.deleted) continue;
    const post = !!a.matched, cid = 'appr_record_fix_' + (post ? 'post_' : 'esc_') + s(a.expId); if (isDone(L, key, cid)) continue;
    n++;
    const line = s(a.payee || x.vendor || x.payee) + ' · ' + money(a.amount != null ? a.amount : (x.amt || x.amount)) + (s(a.desc) ? ' · ' + s(a.desc) : '');
    const made = await fixCard(ctx, post
      ? { id: cid, kind: 'record_fix', pid: s(a.jobId), title: '📒 Post expense to the job P&L? ' + line, html: cardHtml(['Expense: ' + line, 'Matched to the job, waiting 5 days for the PM.']),
          apply: { op: 'post_expense', target: s(a.expId), pid: s(a.jobId), data: { expenseId: s(a.expId), how: 'auto (5-day, matched) — approved' } } }
      : { id: cid, kind: 'record_fix', pid: '', title: '⚠ Expense needs a job (5 days) — ' + line, html: cardHtml(['Expense: ' + line, 'No job after 5 days. Put it on its job (🔗 Match to Jobs); approve marks it escalated.']),
          apply: { op: 'escalate_expense', target: s(a.expId), data: { expenseId: s(a.expId) } }, meta: { officeTask: true } });
    if (made) out[post ? 'post' : 'escalate']++;
    markDone(L, key, cid, ctx.iso);
  }
  return out;
}

/* patch ONESOURCE: the daily 🧮 Data check — once a Central day, from 4 AM (before the 7 AM alert); flags only, never a change */
async function jobOneSource(ctx){
  const c = central(ctx.now), key = 'onesource_check';
  if (c.hour < 4) return { skipped: 'before 4 AM Central' };
  if (isDone(ctx.L, key, c.ymd)) return { skipped: 'ran today' };
  const out = await require('./onesource.js').run(ctx.C, { now: ctx.now });
  if (out && out.ok) markDone(ctx.L, key, c.ymd, ctx.iso);
  return out;
}
const JOBS = { closeout_autopilot: jobCloseout, companycam_new_jobs: jobPhotoReview, onesource_check: jobOneSource, supplier_po_drafts: jobPOs, proposal_maker: jobProposals, thank_you_queue: jobThanks, appt_confirmations: jobAppts,
  progress_autodraw: jobDraws, auto_mark_paid: jobMarkPaid, expense_job_autofill: jobExpenseJob, legacy_po_route: jobInvoiceJob, dup_invoice_delete: jobDupInvoices, expense_autopost: jobExpensePost };

/* one run of every job: OFF → held; data-entry mode → nothing; else the job; then the ledger once */
/* patch SCHEDHOLD: the schedule items held with a job go back whichever way the job became active again (the server, another person, another
   computer). Only the schedule rows change; nothing is sent. The page does the same at once when the person here changes the status. */
async function schedBack(C, now){
  const SV = require('./schedvis.js'), held = SV.heldIn((await C.kvRead(['schedule'])).schedule), today = central(now).ymd;
  if (!Object.keys(held).some(function(id){ return s(held[id].date).slice(0, 10) >= today; })) return 0;
  const ids = SV.backIds(held, arr((await C.kvRead(['projects'])).projects), now, today); if (!Object.keys(ids).length) return 0;
  const iso = new Date(now).toISOString(); let n = 0;
  const w = await C.kvListUpdate('schedule', function(l){ n = 0; l.forEach(function(r, i){ if (SV.isHeld(r) && ids[s(r.id)]) { l[i] = SV.unhold(r, iso); n++; } }); return n ? { list: l, check: function(a){ return !a.some(function(r){ return SV.isHeld(r) && ids[s(r.id)]; }); } } : null; });
  return w && w.ok ? n : 0;
}
async function run(opts){
  opts = opts || {};
  const now = D.now(), iso = new Date(now).toISOString(), AUTO = D.auto(), C = D.core();
  const L = ledgerOf(await D.kv.get(LEDGER).catch(function(){ return null; }));
  const res = { at: iso, jobs: {} };
  if (typeof AUTO.migrateNow === 'function') { try { const mg = await AUTO.migrateNow(iso); if (mg && mg.applied && mg.applied.length) res.migrated = mg.applied; } catch (e) {} }   /* patch CLOSEOUT2b: one-time owner defaults */
  if (!opts.only) { try { const n = await schedBack(C, now); if (n) res.schedBack = n; } catch (e) { res.schedBackError = s(e && e.message).slice(0, 120); } }   /* SCHEDHOLD */
  const only = opts.only ? [].concat(opts.only) : KEYS;
  let paused = null, data = null;
  for (const key of only) {
    if (!JOBS[key]) continue;
    if (!(await AUTO.isOn(key))) {
      delete L.since[key]; delete L.ran[key]; res.jobs[key] = { off: true };
      const h = obj(L.held), last = Date.parse(s(h[key])) || 0;   /* "held" at most every 6 hours from here (the run is every 15 minutes) */
      if (now - last > 6 * 3600e3) { Object.assign(res.jobs[key], await AUTO.held(key, null, ['server job: switch is OFF'])); h[key] = iso; L.held = h; }
      continue;
    }
    if (!L.since[key]) L.since[key] = iso;                     /* first time ON here: from now on (no burst) */
    L.ran[key] = iso;                                          /* the page stands down while this is fresh */
    if (paused === null) paused = !!(await D.paused());
    if (paused && !NOT_CUSTOMER[key]) { res.jobs[key] = { paused: 'data-entry mode — no drafts' }; continue; }
    try {
      if (!data) data = await C.crmData(true);
      res.jobs[key] = await JOBS[key]({ C: C, L: L, data: data, now: now, iso: iso });
    } catch (e) { res.jobs[key] = { error: s(e && e.message || e).slice(0, 200) }; }
  }
  try { await D.kv.put(LEDGER, L); res.saved = true; } catch (e) { res.saved = false; res.saveError = s(e && e.message).slice(0, 120); }
  return res;
}

module.exports = { run, fresh, NOT_CUSTOMER, LEDGER, FRESH_MS, KEYS, WHO, D, _t: { workDone, photoJob, takeoffLines, estFinished, milestones, posIn, matLines, vendorFor, poHtml, propEligible, ownPdf, isCustomerItem, central, ledgerOf, apptHtml } };
