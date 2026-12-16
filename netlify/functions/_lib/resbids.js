/* ============================================================================
   GrayCo — RESIDENTIAL LEADS ON THE BID PORTAL (patch RESBIDS).   netlify/functions/_lib/resbids.js
   Pure rules, no I/O. The SAME file runs on the server (require) and in the CRM page (index.html carries it word for word,
   tools/patch_RESBIDS.py; window._gcResBidsCore).

   Owner 12/16: "jobs that aren't commercial leads that I put priority 10 go on private bids if it even goes on there. I kinda don't want
   those residential ones' whole jobs going to bid. Maybe trade by trade, but those are mostly done with guys we don't need bids from."

   · kindOf(lead) → 'commercial' | 'residential' | '' (nothing says). COMMERCIAL first: a commercial / industrial / government / TI /
     multifamily / new-construction type, or a bid invite (plan room / bid board source, a bid number, a pre-bid, isBid). Then RESIDENTIAL:
     a home type (Residential Reno, Whole-Home Reno, Kitchen, Bath, Roofing, Addition, Repair, Insurance Claim, Water / Fire Damage …,
     the same "insurance is residential" rule as _lib/bidkinds.js), or a homeowner source (CompanyCam, RoofScout, the website, Angi …).
     Nothing at all → '' and today's behavior stays.
   · postCheck(o) — bid-hub op postjob, for a LEAD put ON the portal (not a CRM job, not bid items, not a job already on the portal):
       a residential lead is never posted by an automation (📢 Ready to post: via 'ready'), and never as a whole job unless a person chose
       🏠 Whole job (no trades + no wholeJob → refused); a 🌐 public pick without the sheet's own residential public choice goes 🔒 private.
     Commercial leads: nothing changes.
   · publicRes(job, lead) — a residential bid job that is ON the portal and 🌐 public (the Bid portal tab's notice for admin / office).
   Tests: tools/tests/test_RESBIDS_fn.mjs, tools/tests/test_RESBIDS.mjs
   ========================================================================== */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var NOTE = 'Residential: most trades go to our regular guys — post only the trades you need prices on.';
var MSG_TRADES = 'Residential lead: pick the trade(s) you need prices on — or choose 🏠 Whole job.';
var MSG_READY = 'Residential lead: not posted from 📢 Ready to post — open ✏️ Review and pick only the trades you need prices on.';
var MSG_PUBLIC = 'Residential lead: use 📢 Put on bid portal and pick only the trades you need prices on (it goes 🔒 private).';
var COM_T = /commercial|industrial|government|municipal|tenant|\bti\b|multi-?family|apartment|retail|warehouse|new construction/i;
var BID_SRC = /buildingconnected|planhub|isqft|constructconnect|dodge|bid ?board|plan ?room|bid invite|invitation to bid|bid watch|public bid|sam\.gov|bidnet|demandstar|planetbids/i;
var RES_T = /resid|home|house|kitchen|bath|reno|remodel|roof|insur|claim|water|fire|smoke|mold|addition|repair|handyman|mitigation/i;
var RES_SRC = /companycam|company cam|homeowner|roofscout|website|web form|angi|homeadvisor|thumbtack|nextdoor|facebook|referral/i;
function typeText(l){ return [l.type, l.leadKind, l.projectType, l.kind, l.bucket, l.jobType, l.category].map(s).join(' '); }
function srcText(l){ return [l.source, l.leadSource, l.via, l.origin, l.kind].map(s).join(' '); }
function kindOf(l){
  if (!l || typeof l !== 'object') return '';
  var t = typeText(l), src = srcText(l);
  if (COM_T.test(t)) return 'commercial';
  if (l.isBid === true || l.preBid === true || s(l.bidNumber) || BID_SRC.test(src)) return 'commercial';
  if (RES_T.test(t)) return 'residential';
  if (s(l.rsLeadId) || /^LEAD_RS_/.test(s(l.id)) || s(l.companycamId) || s(l.ccProjectId) || RES_SRC.test(src)) return 'residential';
  return '';
}
function isResidential(l){ return kindOf(l) === 'residential'; }
/* a bid job's own Bid type (📂 Manage → Details), when staff set one: _lib/bidkinds.js isResidential */
function typeRes(pt){ pt = low(pt); return pt ? (pt === 'residential' || pt === 'insurance') : null; }
/* o = { lead, projectType (the sheet's Bid type, only when a person changed it), trades, wholeJob, via, onPortal, isBI, pid, vis, resPublic }
   → { res, mode: 'trades'|'whole'|'', forced (public → private), refuse: { code, error, resbids } } */
function postCheck(o){
  o = o || {}; var out = { res: false, mode: '', forced: false };
  if (s(o.pid) || o.onPortal || o.isBI) return out;
  var pt = typeRes(o.projectType), res = pt === null ? isResidential(o.lead) : pt;
  if (!res) return out;
  out.res = true;
  if (low(o.via) === 'ready') { out.refuse = { code: 409, error: MSG_READY, resbids: { residential: true, why: 'ready' } }; return out; }
  var trades = arr(o.trades).map(s).filter(Boolean);
  if (!trades.length && o.wholeJob !== true) { out.refuse = { code: 409, error: MSG_TRADES, resbids: { residential: true, why: 'trades' } }; return out; }
  out.mode = o.wholeJob === true ? 'whole' : 'trades';
  if (low(o.vis) === 'public' && o.resPublic !== true) out.forced = true;
  return out;
}
/* a residential bid job on the portal and 🌐 public right now (job: the Bid portal tab's list row or the stored job; lead: its CRM lead) */
function publicRes(job, lead){
  if (!job || job.deleted || job.archived || job.draft === true) return false;
  if (/^(archived|deleted|draft|closed|won|lost|awarded)$/i.test(s(job.status))) return false;
  if (low(job.visibility || 'public') !== 'public') return false;
  var pt = typeRes(job.projectType);
  return pt === null ? isResidential(lead) : pt;
}
var API = { V: 1, NOTE: NOTE, MSG_TRADES: MSG_TRADES, MSG_READY: MSG_READY, MSG_PUBLIC: MSG_PUBLIC, kindOf: kindOf, isResidential: isResidential, postCheck: postCheck, publicRes: publicRes };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcResBidsCore = API;
})(typeof window !== 'undefined' ? window : this);
