/* netlify/functions/_lib/contract-rule.js — patch PROJCLEAN (owner 12/9: "these are still estimates in the pipeline only make
   contract value once its active and a signed contract").

   The same rule as the CRM page's window._gcCountsAsContract(p): a job's amount is a CONTRACT (shown as Contract, counted in
   contract totals, backlog, revenue, the P&L and the scorecard) only when BOTH
     · the job is real work (approved / active / in progress / completed … — the CRM's _gcJobCounts lists; never bidding,
       estimating, lead, lost, cancelled, on hold), and
     · it has a signed contract: a signed paper or portal signature, an estimate marked signed, a contract a person typed, or a
       contract recorded before the contract reader (no source on file). An amount that only came from an estimate when the job
       was moved to active (contractFrom.kind 'activated', no signature) is not signed.
   An admin's override (contractOverride.state 'signed' / 'preliminary') wins. Display and counting only: nothing stored changes. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function num(v){ const x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function ts(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
const COUNTS = ['approved', 'active', 'in progress', 'in-progress', 'working', 'started', 'complete', 'completed', 'closed', 'done', 'finished',
  'won', 'awarded', 'invoiced', 'paid', 'warranty', 'punch', 'scheduled'];
const NEVER = ['bidding', 'bid', 'lead', 'estimate', 'estimating', 'proposal', 'quoted', 'lost', 'dead', 'declined', 'cancelled', 'canceled', 'draft', 'new', 'template'];
const DEAD = /lost|cancel|dead|declin|deleted|void/i;
function stOf(p){ return low(p && (p.status || p.stage || p.jobStatus)); }
function realWork(p){
  if (!p || p.deleted === true || p._deleted === true) return false;
  if (p.countsAnyway === true) return true;
  const st = stOf(p); if (!st || DEAD.test(st)) return false;
  if (NEVER.some(function(w){ return st.indexOf(w) >= 0; })) return false;
  return COUNTS.some(function(w){ return st.indexOf(w) >= 0; });
}
function contractOf(p){ return num(p && (p.contract != null && p.contract !== '' ? p.contract : p.contractAmount)); }
/* patch AUTOSTAGE (owner 12/10): the CRM page's rule, here too — an amount that was only entered when a job was made after the
   contract reader's release (12/4) in the Field app's new-job form (createdVia 'field', "+ More details → Contract"), never
   typed on the job afterwards (contractTypedAt / a person's edit of the contract), never signed and not approved, is the job's price, not a signed contract. Imported / data-entry history keeps the old rule. */
const RELEASE = Date.parse('2026-12-04T04:30:00Z');
function history(p){ return /^QB_/.test(s(p && p.id)) || !!(p && (p.dataEntry || p.importedHistory)) || s(p && p.createdVia) === 'invoice-entry'; }
function createdTs(p){ const c = p && p.createdAt; return (typeof c === 'number' ? c : ts(c)) || ts(p && p.created); }
function unsignedNew(p){
  if (!p || history(p) || /^(approved|sold|signed|won)$/.test(stOf(p))) return false;
  if (!/^field/i.test(s(p.createdVia)) || !(createdTs(p) >= RELEASE)) return false;
  return !(s(p.contractTypedAt) || (p._fe && p._fe.contract && num(p._fe.contract.v) > 0));
}
/* the signed amount on the job (portal signature, an estimate marked / read as signed, a signed paper) — the contract when the
   job has no contract amount of its own */
function signedAmount(p){
  if (!p) return 0;
  const U = Math.max(ts(p.contractSignUndoneAt), ts(p.contractSignUndone && p.contractSignUndone.at)), ok = function(t){ return !U || ts(t) > U; };
  const c = p.contractSigned, e = p.estSigned, f = p.contractFrom;
  if (c && typeof c === 'object' && num(c.amount) > 0 && ok(c.at)) return num(c.amount);
  if (e && typeof e === 'object' && num(e.amount) > 0 && ok(e.at)) return num(e.amount);
  if (f && typeof f === 'object' && !f.cleared && !f.undoneAt && num(f.amount) > 0 && (low(f.kind) !== 'activated' || s(f.signedAt)) && ok(f.signedAt || f.at)) return num(f.amount);
  return 0;
}
function hasSigned(p){
  if (!p) return false;
  if (p.contractSigned && num(p.contractSigned.amount) > 0) return true;
  if (s(p.contractSignedAt) || /^(signed|executed)$/.test(low(p.contractStatus))) return true;
  if (p.estSigned && num(p.estSigned.amount) > 0) return true;
  const f = p.contractFrom && typeof p.contractFrom === 'object' ? p.contractFrom : null;
  const live = !!f && !f.cleared && !f.undoneAt && !!(s(f.file) || s(f.kind) || num(f.amount) > 0);
  const typed = ts(p.contractTypedAt);
  if (typed && (!live || typed >= ts(f.at))) return true;   /* a person typed the contract */
  if (live) return low(f.kind) === 'activated' ? !!s(f.signedAt) : true;
  if (unsignedNew(p)) return false;   /* patch AUTOSTAGE */
  return contractOf(p) > 0;   /* recorded before the contract reader: what a person typed */
}
function countsAsContract(p){
  if (!p || typeof p !== 'object') return false;
  const o = p.contractOverride;
  if (o && /^(signed|preliminary)$/.test(s(o.state))) return o.state === 'signed' && p.deleted !== true && !DEAD.test(stOf(p));
  return realWork(p) && hasSigned(p);
}
/* the amount that counts as contract (0 when it is only an estimate) */
function acctContract(p){ return countsAsContract(p) ? (contractOf(p) || signedAmount(p)) : 0; }   /* patch AUTOSTAGE: the signed amount when no contract amount */
module.exports = { countsAsContract: countsAsContract, acctContract: acctContract, hasSigned: hasSigned, realWork: realWork, contractOf: contractOf, signedAmount: signedAmount, unsignedNew: unsignedNew };
