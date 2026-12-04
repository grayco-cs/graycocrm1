/* ============================================================================
   GrayCo — patch PERMIT: 🏛 Permits on each job, in the customer's portal.   netlify/functions/_lib/jobpermits.js

   Owner 12/4: "when permits are created and prices are made from the permit we update crm and once we enter it will go into
   portal". Earlier rules: residential, environmental and new construction — permits are at cost, paid directly by the homeowner,
   no markup; insurance and mitigation — not owner-paid, billed at cost to the insurance claim.

   The permit rows live on the job (p.permits — the list the permit automation and the old 🏗 Permits overlay already use). A row
   (index.html patch PERMIT writes it):
     { id, kind: building|roofing|electrical|plumbing|mechanical|demolition|other, type (its words), number, office, officeUrl,
       applied, issued, expires (YYYY-MM-DD), cost, payer: owner|claim|gc|contract, payerAuto, status, portal (default on),
       card: { ref, name, type }, notes                        ← INTERNAL: never in a portal
       invoiced: { invId, at, by, amt }, archived, history, updatedAt, updatedBy }
   A permit reaches the portal once it has its number or its cost (and is not archived, and "show on the portal" is not off).
   Nothing is e-mailed or texted: the portal reads the job; the "new in your portal" notice lists papers only (noticeItems).

   What leaves for the customer (only these words): type, number, issuing office, status, cost (at cost), who pays (plain
   words), the dates, the permit card (a short-lived link), and the inspections tied to the permit (type, date, plain result —
   only when the job's inspections show on the portal). Never the notes, who saved it, the invoice or history.
   ========================================================================== */
'use strict';
const KINDS = [['building', 'Building'], ['roofing', 'Roofing'], ['electrical', 'Electrical'], ['plumbing', 'Plumbing'], ['mechanical', 'Mechanical'], ['demolition', 'Demolition'], ['other', 'Other']];
const KIND_NAME = {}; KINDS.forEach(function(k){ KIND_NAME[k[0]] = k[1]; });
const PAYERS = {
  owner: { staff: 'Homeowner pays the permit office directly (at cost, no markup)', cust: 'Paid by you directly to the permit office — at cost, no markup', invoice: false },
  claim: { staff: 'Billed to the insurance claim at cost', cust: 'Billed to your insurance claim at cost', invoice: true },
  gc: { staff: 'GrayCo pays — passed through at cost (no markup)', cust: 'Paid by GrayCo and billed to you at cost — no markup', invoice: true },
  contract: { staff: 'Included / per contract', cust: 'Included in your contract', invoice: false }
};

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''); return t.length > n ? t.slice(0, n) : t; }
function ymd(v){ const m = /^(\d{4}-\d{2}-\d{2})/.exec(s(v)); return m ? m[1] : ''; }
function money(v){ const n = typeof v === 'number' ? v : parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }

/* the job's kind for "who pays" (the owner's rules) */
function jobKind(p){
  p = p || {};
  const t = low([p.type, p.jobType, p.projectType].filter(Boolean).join(' ')), co = low(p.companyId);
  if (/environment|asbestos|lead abat|mold remed/.test(t) || co === 'environmental') return 'environmental';
  if (/new construction/.test(t)) return 'newconstruction';
  if (p.isInsurance === true || (p.isInsurance !== false && /insurance|claim|fire damage|water damage|storm|restoration/.test(t))) return 'insurance';
  if (/mitigation|water mitig|dry.?out/.test(t) || co === 'mitigation') return 'mitigation';
  if (/commercial|industrial|tenant|\bti\b|program|government|municipal/.test(t)) return 'commercial';
  return 'residential';
}
/* who pays, from the job: homeowner (residential, environmental, new construction), the insurance claim at cost (insurance,
   mitigation), included / per contract (commercial) */
function payerDefault(p){
  const k = jobKind(p);
  if (k === 'insurance' || k === 'mitigation') return 'claim';
  if (k === 'commercial') return 'contract';
  return 'owner';
}
function payerOf(row, p){ const v = low(row && row.payer); return PAYERS[v] ? v : payerDefault(p); }
function invoiceable(row, p){ return PAYERS[payerOf(row, p)].invoice === true && money(row && row.cost) > 0; }
function kindOf(row){
  const k = low(row && row.kind); if (KIND_NAME[k]) return k;
  const t = low(row && (row.type || row.label));
  if (/roof/.test(t)) return 'roofing'; if (/electr/.test(t)) return 'electrical'; if (/plumb/.test(t)) return 'plumbing';
  if (/mechan|hvac/.test(t)) return 'mechanical'; if (/demo/.test(t)) return 'demolition'; if (/build|rebuild|reno|remodel/.test(t)) return 'building';
  return 'other';
}
function typeName(row){
  const k = kindOf(row);
  if (k !== 'other') return KIND_NAME[k] + ' permit';
  const t = clip(s(row && row.type).replace(/\s+permit$/i, ''), 60);
  return t ? t + ' permit' : 'Permit';
}
/* Applied · Issued · Expired · Closed — from the dates, unless a person set a final word */
function statusOf(row, today){
  const st = low(row && row.status);
  if (/final|closed/.test(st)) return 'Closed';
  const exp = ymd(row && row.expires);
  if (exp && today && exp < today) return 'Expired';
  if (ymd(row && row.issued) || /issued|active/.test(st)) return 'Issued';
  if (ymd(row && row.applied) || /applied|submitted/.test(st)) return 'Applied';
  return 'Needed';
}
/* on the portal: its number or its cost is in, it is not archived, and "show on the portal" is not off */
function posted(row){ return !!row && row.archived !== true && row.deleted !== true && row.portal !== false && (!!s(row.number) || money(row.cost) > 0); }
function cardRef(row){ const c = row && row.card; const r = c && s(c.ref); return /^sb:/.test(r) ? r : ''; }
function refsOf(p){ return arr(p && p.permits).filter(posted).map(cardRef).filter(Boolean); }

/* the inspections tied to a permit (the CRM's one inspections list), in the customer's words */
function inspOf(store, p, permitId){
  if (!p || p.portalInspections === false) return [];
  let IN2 = null; try { IN2 = require('./inspect2.js'); } catch (e) { return []; }
  return IN2.rowsOf(store, p.id).filter(function(r){ return s(r.permitId) === s(permitId) && ymd(r.date); }).map(function(r){
    const st = IN2.statusOf(r);
    return { type: IN2.typeName(r) + ' inspection', date: ymd(r.date), result: st === 'passed' ? 'Passed' : st === 'scheduled' ? 'Scheduled' : 'Rescheduled' };
  }).sort(function(a, b){ return a.date < b.date ? -1 : 1; }).slice(0, 12);
}
function fileKind(c){ const t = low((c && c.type) + ' ' + (c && c.name)); return /pdf/.test(t) ? 'pdf' : (/image|jpe?g|png|heic|webp/.test(t) ? 'image' : 'file'); }

/* the customer's view: what was saved with a number or a cost. signed: { ref → short-lived URL } */
function custView(p, store, signed, today){
  if (!p) return null;
  const out = arr(p.permits).filter(posted).map(function(r){
    const pay = payerOf(r, p), cost = money(r.cost), ref = cardRef(r), url = ref && signed ? s(signed[ref]) : '';
    return { id: clip(r.id, 80), type: typeName(r), number: clip(r.number, 60), office: clip(r.office, 120), status: statusOf(r, today),
      applied: ymd(r.applied), issued: ymd(r.issued), expires: ymd(r.expires), cost: cost || null, payer: pay, payerText: PAYERS[pay].cust,
      card: url ? { url: url, kind: fileKind(r.card), name: clip(s(r.card.name) || 'Permit card', 90) } : null,
      inspections: inspOf(store, p, r.id) };
  });
  return out.length ? out.slice(0, 30) : null;
}

module.exports = { KINDS, KIND_NAME, PAYERS, jobKind, payerDefault, payerOf, invoiceable, kindOf, typeName, statusOf, posted, cardRef, refsOf, custView, money };
