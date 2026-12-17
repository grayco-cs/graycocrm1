/* netlify/functions/_lib/nocommtext.js — patch NOCOMMTEXT (owner 12/17, absolute): "never text commercial-bid numbers".

   ONE shared check for every AUTOMATIC customer / lead text (the lead qualify + "a PM will call" texts in smsalert.js, the text-lead
   replies in textlead.js, the missed-call text-back and the text auto-answers in missed-call.js, the welcome + appointment notices in
   welcome.js, the main-5 texts + the thank-you / review text in custtext3.js):

     isCommercialRecord(rec)        a lead / job / customer / bid that is commercial:
                                      · type Commercial (type / jobType / projectType / customerType / clientType / kind / category);
                                      · it came from a bid invite: the bid inbox (bids@), BuildingConnected, PlanHub, an e-mailed ITB
                                        (invitation to bid), a bid board / plan room (source / leadSource / origin / channel / via /
                                        intakeChannel 'bid', bidId / bidJobId / itb / fromBid / bidInvite / fromBidBoard, LBB_ ids);
                                      · a GC / commercial customer (general contractor, GC, builder, developer, property company …).
     isCommercialBidNumber(phone)   async: the number matches any contact (phone / cell / mobile / contact(s) / GC phone) on such a
                                    record (CRM leads, jobs, customers + the Lead Inbox). isCommercialBidNumberIn(phone, data) is the
                                    same check on records already read.
     blocks(phone, recs)            async: true when any given record is commercial OR the number is a commercial-bid contact.

   Staff texts typed by a person (texts.js manual sends, the CRM's text box) never pass through here — they are unaffected. A record
   that cannot be read never blocks (the other guards — STOP, consent, quiet hours, data-entry mode — still apply). Cached 60 s. */
'use strict';
const TYPE_KEYS = ['type', 'jobType', 'projectType', 'customerType', 'clientType', 'kind', 'category', 'leadType', 'propertyType', 'workType', 'segment'];
const SRC_KEYS = ['source', 'leadSource', 'origin', 'channel', 'via', 'intakeChannel', 'sourceKind', 'how', 'createdVia', 'inbox', 'from'];
const COMM_T = /\bcommercial\b|tenant\s*improvement|(^|[^a-z])ti([^a-z]|$)/i;
const BID_SRC = /bid\s*-?\s*invit|bid\s*-?\s*inbox|bids@|building\s*connected|buildingconnected|plan\s*hub|planhub|(^|[^a-z])itb([^a-z]|$)|invitation\s+to\s+bid|bid\s*board|plan\s*room|isqft|construct\s*connect|dodge|(^|[^a-z])bid([^a-z]|$)/i;
const GC_T = /(^|[^a-z])gc([^a-z]|$)|general\s*contract|\bcontractor\b|\bbuilder\b|\bdeveloper\b|commercial|property\s*(manag|compan)|business|corporate/i;
const MS = 60 * 1000;
let cache = { at: 0, data: null };

function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function phone10(v){ const d = s(v).replace(/\D/g, ''); const x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }

function isCommercialRecord(rec){
  rec = obj(rec); if (!Object.keys(rec).length) return false;
  const ex = obj(rec.leadExtra);
  const types = TYPE_KEYS.map(k => s(rec[k]) + ' ' + s(ex[k])).join(' ');
  if (COMM_T.test(types)) return true;
  if (rec.isCommercial === true || rec.commercial === true || ex.commercial === true) return true;
  if (rec.bidId || rec.bidJobId || rec.itb || rec.fromBid || rec.bidInvite || rec.fromBidBoard || rec.bidInbox || ex.bidInvite || ex.itb || /^LBB_/.test(s(rec.id))) return true;
  const src = SRC_KEYS.map(k => s(rec[k]) + ' ' + s(ex[k])).join(' ');
  if (BID_SRC.test(src)) return true;
  /* a GC / commercial customer */
  const cust = [rec.customerType, rec.clientType, rec.custType, rec.customerKind, ex.customerType, rec.company && rec.isCompany ? 'business' : ''].map(s).join(' ');
  if (GC_T.test(cust)) return true;
  if (s(rec.gc) && (s(rec.bidDue) || s(rec.dueToCompany))) return true;   /* a bid due to a GC */
  return false;
}
/* every phone number on a record (its own + its contacts) */
function phonesOf(rec){
  rec = obj(rec); const out = {}, add = v => { const p = phone10(v); if (p) out[p] = 1; };
  const scan = o => { o = obj(o); Object.keys(o).forEach(k => { if (/phone|cell|mobile|sms(from)?$|^tel$/i.test(k) && (typeof o[k] === 'string' || typeof o[k] === 'number')) add(o[k]); }); };
  scan(rec); scan(rec.leadExtra); scan(rec.contact); scan(rec.gcContact); scan(rec.owner && typeof rec.owner === 'object' ? rec.owner : null);
  arr(rec.contacts).concat(arr(rec.bidders), arr(rec.gcs), arr(rec.people)).forEach(scan);
  return Object.keys(out);
}
function recordsOf(data){
  data = obj(data);
  return ['leads', 'projects', 'customers', 'inbox', 'gc_lead_inbox', 'bids', 'gc_bid_inbox'].reduce((a, k) => a.concat(arr(data[k])), []);
}
function isCommercialBidNumberIn(phone, data){
  const p = phone10(phone); if (!p) return false;
  return recordsOf(data).some(r => isCommercialRecord(r) && phonesOf(r).indexOf(p) >= 0);
}
/* deps (tests swap load) */
const _D = {
  now: () => Date.now(),
  load: async () => {
    const out = {};
    try { Object.assign(out, await require('../portal.js')._core.kvRead(['projects', 'leads', 'customers'])); } catch (e) {}
    try { out.inbox = arr(await require('../bid-inbox.js')._lib.kvGet('gc_lead_inbox')); } catch (e) { out.inbox = []; }
    return out;
  }
};
async function data(){
  if (cache.data && _D.now() - cache.at < MS) return cache.data;
  let d = null; try { d = await _D.load(); } catch (e) { d = null; }
  cache = { at: _D.now(), data: d || {} };
  return cache.data;
}
async function isCommercialBidNumber(phone){
  if (!phone10(phone)) return false;
  try { return isCommercialBidNumberIn(phone, await data()); } catch (e) { return false; }
}
/* one call for a sender: any of the records is commercial, or the number is a commercial-bid contact */
async function blocks(phone, recs){
  if ([].concat(recs || []).some(isCommercialRecord)) return true;
  return isCommercialBidNumber(phone);
}
const SAY = 'commercial / bid contact — never texted automatically (owner 12/17)';
module.exports = { isCommercialRecord, isCommercialBidNumber, isCommercialBidNumberIn, blocks, phonesOf, SAY, _D, _t: { reset: () => { cache = { at: 0, data: null }; } } };
