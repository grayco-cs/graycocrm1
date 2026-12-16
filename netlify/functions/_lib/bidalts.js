/* ============================================================================
   GrayCo — BID ALTERNATES (patch BIDALTS, owner 12/16: "when people are putting in bids on bid site, they can put in their base bid and
   have a section for alternates for people needing different, so I can see base bids as the price on my bids but I need to click their
   bid and see alternates too and all the PDFs").   netlify/functions/_lib/bidalts.js

   Kept ON the bid record (sp_rows bids/<id>): alternates: [{ name, sign: 'add' | 'deduct', amount, note }].
     · the sub's bid form (bid site) sends them; subportal.js cleans them here (plain text, limits, dollars ≥ 0, at most 20).
     · a save that sends no `alternates` (an old page left open) keeps what the bid had; an empty list clears them.
     · the base bid (amount) stays THE price everywhere: lists, ranking, results sharing, award, estimate. Alternates never change it.
     · who sees them: GrayCo staff (bid-hub.js ?subbids=, the bid site's staff view) and the sub who sent the bid. A coworker's copy, another
       sub and customers never.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim(); }
function money(v){ if (v === '' || v == null) return null; const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, '')); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; }
const MAX = 20;

/* the list a sub sent → what is stored (a row with no name or no valid amount is dropped — never guessed) */
function clean(list){
  if (!Array.isArray(list)) return [];
  const out = [];
  list.slice(0, 60).forEach(function(a){
    if (!a || typeof a !== 'object' || out.length >= MAX) return;
    const name = s(a.name).slice(0, 200), amount = money(a.amount);
    if (!name || amount == null) return;
    const sign = a.sign === 'deduct' || a.sign === '-' || a.sign === '−' ? 'deduct' : 'add';
    out.push({ name: name, sign: sign, amount: amount, note: s(a.note).slice(0, 1000) });
  });
  return out;
}
/* what staff get (bid-hub.js) — the same shape, re-checked; + the base ± each */
function staffOut(b){
  const base = b && b.amount != null && b.amount !== '' && isFinite(Number(b.amount)) ? Number(b.amount) : null;
  return clean(b && b.alternates).map(function(a){ return Object.assign({}, a, { total: base == null ? null : Math.round((base + (a.sign === 'deduct' ? -a.amount : a.amount)) * 100) / 100 }); });
}
/* a coworker's copy of a bid (same company, read-only) carries no alternates and no files */
function coworkerView(b){ if (b && typeof b === 'object') { delete b.alternates; delete b.docs; } return b; }

module.exports = { clean, staffOut, coworkerView, MAX };
