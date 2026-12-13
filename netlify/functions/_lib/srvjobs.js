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
   SAFETY: data-entry mode (pause.js) → no drafts at all (as the page: a card made now would be skipped at go-live anyway).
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
const KEYS = ['supplier_po_drafts', 'proposal_maker', 'thank_you_queue', 'appt_confirmations'];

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
    if (!estSigned(e, reqs) && !jobSigned(p)) continue;                     /* nothing is ordered before the contract is signed */
    if (signedWhen(e, p, reqs) < since) continue;                            /* no burst: only what was signed after the switch went ON */
    const mats = matLines(e); n++;
    if (!mats.length) { markDone(L, key, e.id, ctx.iso); continue; }
    const groups = {};
    mats.forEach(function(l){ const v = vendorFor(l, vendors), k = slug(v.name); (groups[k] = groups[k] || { v: v, items: [] }).items.push({ desc: l.desc, qty: l.qty, unit: l.unit, cat: l.cat }); });
    let i = 0;
    const list = Object.keys(groups).map(function(k){ const g = groups[k]; i++;
      return { id: 'PO_' + e.id + '_' + k, pid: p.id, estimateId: e.id, poNo: s(p.autoPO || 'PO') + '-' + i, supplier: g.v.name, supplierEmail: g.v.email, vendorId: g.v.id, items: g.items,
        missingQty: g.items.filter(function(x){ return x.qty == null; }).length, status: g.v.email ? 'waiting' : 'needs-supplier', createdAt: ctx.iso, updatedAt: ctx.iso, by: 'CRM (server job, signed estimate)' }; });
    const has = function(l){ return list.every(function(po){ return l.some(function(x){ return s(x.id) === po.id; }); }); };
    const w = await C.kvListUpdate('gc_supplier_pos', function(l){ const add = list.filter(function(po){ return !l.some(function(x){ return s(x.id) === po.id; }); }); return add.length ? { list: l.concat(add), check: has } : null; });
    if (!w || !w.ok) { out.skipped.push(s(e.name || e.id) + ': PO list busy'); continue; }
    out.made += list.length;
    for (const po of list.filter(function(x){ return x.supplierEmail; })) {
      const r = await C.approvalAction({ op: 'queue', kind: 'supplier_po', projectId: p.id, poId: po.id, to: po.supplierEmail, supplier: po.supplier, priority: 'normal',
        title: ('🚚 Purchase order ' + po.poNo + ' — ' + po.supplier + (po.missingQty ? ' — ⚠ enter qty on ' + po.missingQty + ' line(s)' : '')).slice(0, 120),
        subject: 'Purchase order ' + po.poNo + ' — GrayCo Construction Services', html: poHtml(po, p) }, WHO);
      if (r && r.out && r.out.ok) out.cards++;
    }
    if (list.some(function(x){ return !x.supplierEmail; }) && await C.officeTodo('estin_po_' + e.id, '🚚 Pick the supplier for the material orders — ' + s(p.name), 'Signed estimate "' + s(e.name) + '": some materials have no supplier with an e-mail (Vendors). Open 📨 Proposals → POs.', { pid: p.id, kind: 'srvjobs' })) out.todos++;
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
async function jobProposals(ctx){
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
const COMMERCIAL = ['Commercial Reno', 'Commercial TI'];
async function jobThanks(ctx){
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
  if (!r || !r.id || !r.pid || !p) return false;
  if (r.customerVisible === false || r.notify === false) return false;
  if (r.notify === true || (r.portal === true && r.notifyCustomer === true)) return true;
  if (NOT_CUST.test(s(r.type))) return false;
  if (/lost|dead|cancel|complete|closed/.test(low(p.status))) return false;
  return CUST_TYPES.test(s(r.type)) || CUST_WORDS.test(s(r.title));
}
function what(r){ const t = s(r.title).replace(/^.*?—\s*/, ''); return t || ({ inspection: 'Inspection', meeting: 'Meeting', appointment: 'Appointment', work: 'Work day' })[low(r.type)] || 'Appointment'; }
function windowOf(r){
  const t = s(r.time); if (!/^\d{1,2}:\d{2}/.test(t)) return 'during the day (your PM will text when the crew is on the way)';
  const h = +t.split(':')[0], m = t.split(':')[1].slice(0, 2); let end = (h + 2) + ':' + m;
  if (/^\d{1,2}:\d{2}/.test(s(r.endTime))) { const eh = +s(r.endTime).split(':')[0]; if (eh > h && eh - h <= 3) end = s(r.endTime); }
  return 'between ' + niceTime(t) + ' and ' + niceTime(end);
}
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
  let n = 0;
  for (const r of rows) {
    if (!r || !r.id) continue;
    const sig = s(r.date) + ' ' + s(r.time); next[r.id] = sig;
    const p = arr(data.projects).find(function(x){ return s(x.id) === s(r.pid); });
    if (!isCustomerItem(r, p) || !/^\d{4}-\d{2}-\d{2}/.test(s(r.date)) || s(r.date).slice(0, 10) < today) continue;
    if (firstLook) { out.learned++; continue; }
    if (n >= CAP) { next[r.id] = seen[r.id]; continue; }   /* the rest next run */
    const pm = C.pmOf(data, p), day = s(r.date).slice(0, 10).replace(/-/g, '');
    if (seen[r.id] !== sig && s(r.date).slice(0, 10) <= horizon) {   /* made or moved (or now within 14 days) */
      n++;
      const q = await C.approvalAction({ op: 'queue', kind: 'appt_confirm', projectId: p.id, sourceAt: s(r.updatedAt || r.createdAt), apptAt: sig, ref: r.id + '_' + day + s(r.time).replace(/\D/g, ''),
        title: '📅 Confirm ' + what(r) + ' — ' + s(p.name) + ' (' + niceDate(r.date) + ')', subject: 'Confirmed: ' + what(r) + ' on ' + niceDate(r.date) + ' — GrayCo', html: apptHtml('appt_confirm', r, p, pm) }, WHO);
      if (q && q.out && q.out.ok) out.confirm++;
    }
    const rk = r.id + '_' + day;
    if (s(r.date).slice(0, 10) === tomorrow && c.hour >= 16 && !isDone(L, 'appt_reminder', rk)) {
      n++;
      const q = await C.approvalAction({ op: 'queue', kind: 'appt_reminder', projectId: p.id, ref: rk, title: '⏰ Reminder: ' + what(r) + ' tomorrow — ' + s(p.name),
        subject: 'Reminder: GrayCo ' + what(r).toLowerCase() + ' tomorrow (' + niceDate(r.date) + ')', html: apptHtml('appt_reminder', r, p, pm) }, WHO);
      if (q && q.out && q.out.ok) out.remind++;
      markDone(L, 'appt_reminder', rk, ctx.iso);
    }
  }
  L.seen.appt = next;
  return out;
}

const JOBS = { supplier_po_drafts: jobPOs, proposal_maker: jobProposals, thank_you_queue: jobThanks, appt_confirmations: jobAppts };

/* one run of every job: OFF → held; data-entry mode → nothing; else the job; then the ledger once */
async function run(opts){
  opts = opts || {};
  const now = D.now(), iso = new Date(now).toISOString(), AUTO = D.auto(), C = D.core();
  const L = ledgerOf(await D.kv.get(LEDGER).catch(function(){ return null; }));
  const res = { at: iso, jobs: {} };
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
    if (paused) { res.jobs[key] = { paused: 'data-entry mode — no drafts' }; continue; }
    try {
      if (!data) data = await C.crmData(true);
      res.jobs[key] = await JOBS[key]({ C: C, L: L, data: data, now: now, iso: iso });
    } catch (e) { res.jobs[key] = { error: s(e && e.message || e).slice(0, 200) }; }
  }
  try { await D.kv.put(LEDGER, L); res.saved = true; } catch (e) { res.saved = false; res.saveError = s(e && e.message).slice(0, 120); }
  return res;
}

module.exports = { run, fresh, LEDGER, FRESH_MS, KEYS, WHO, D, _t: { matLines, vendorFor, poHtml, propEligible, ownPdf, isCustomerItem, central, ledgerOf, apptHtml } };
