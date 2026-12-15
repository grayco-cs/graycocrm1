/* netlify/functions/_lib/notakeoff.js — patch NOTAKEOFF (owner 12/15: "We don't want to show our ai takeoff as the jobs scope takeoff. The
   scope we put in portal is for materials and scope only. Not takeoff data for subs to see. All takeoff data from our plan builder or auto
   estimate builder is internal"). A scope MADE by the CRM (from an estimate / bid items / the reader / Xactimate) loses its quantities
   before a sub can see it — " — 1,200 SF", "(120 LF)", "Qty: 12", "12 ea" — the words (the work, the materials, the specs) stay.
   A scope a person typed (mode 'manual') is left as written. */
'use strict';
function s(v){ return v == null ? '' : String(v); }
const UNIT = '(?:sq\\.?\\s*ft|square\\s*feet|sf|sq|squares?|sy|sq\\.?\\s*yd|square\\s*yards?|lf|lin\\.?\\s*ft|linear\\s*feet|ln\\s*ft|ea|each|cy|cu\\.?\\s*yd|cubic\\s*yards?|gal(?:lons?)?|hrs?|hours?|man[-\\s]?hours?|units?|pcs?|pieces?|sheets?|bdls?|bundles?|rolls?|boxes?|bags?|tons?|lbs?|pounds?|days?|openings?|fixtures?|outlets?|devices?|ls|lump\\s*sum)';
const NUM = '\\d[\\d,]*(?:\\.\\d+)?';
const RX = [
  new RegExp('\\s*[—–-]\\s*' + NUM + '\\s*' + UNIT + '\\.?\\s*$', 'i'),            /* "… — 1,200 SF" at the end of a line */
  new RegExp('\\s*\\(\\s*(?:qty\\.?\\s*:?\\s*)?' + NUM + '\\s*' + UNIT + '?\\.?\\s*\\)', 'gi'),   /* "(120 LF)", "(qty 4)" */
  new RegExp('\\bqty\\.?\\s*:?\\s*' + NUM + '(?:\\s*' + UNIT + ')?\\.?', 'gi'),       /* "Qty: 12 ea" */
  new RegExp('(^|[\\s,;:•])' + NUM + '\\s*' + UNIT + '\\b\\.?', 'gi'),              /* "… 640 sf …" */
  new RegExp('\\s*[x×]\\s*' + NUM + '\\s*$', 'i')                                    /* "… x 4" at the end */
];
function strip(t){
  return s(t).split('\n').map(function(line){
    let x = line;
    x = x.replace(RX[0], '').replace(RX[1], '').replace(RX[2], '').replace(RX[3], '$1').replace(RX[4], '');
    return x.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([,.;)])/g, '$1').replace(/[ \t]*[—–-][ \t]*$/, '').replace(/\(\s*\)/g, '').replace(/[ \t]+$/, '');
  }).join('\n');
}
/* a trade scope the CRM made (not typed by a person) */
function made(ts, job){ const all = Array.isArray(job && job.tradeScopes) ? job.tradeScopes : [];
  const o = all.find(function(y){ return y && ((s(ts && ts.id) && s(y.id) === s(ts.id)) || (!s(ts && ts.id) && s(y.trade) === s(ts && ts.trade))); }) || ts;
  const m = s(o && o.mode); if (m && m !== 'manual') return true;
  const tr = s(ts && ts.trade).toLowerCase(); return !!tr && (Array.isArray(job && job.bidItemsPosted) ? job.bidItemsPosted : []).some(function(b){ return s(b && b.trade).toLowerCase() === tr; }); }
/* the copy a sub sees: CRM-made scopes without quantities */
function forSub(v, job){
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v.tradeScopes)) v.tradeScopes = v.tradeScopes.map(function(ts){ return ts && made(ts, job || v) && ts.scope ? Object.assign({}, ts, { scope: strip(ts.scope) }) : ts; });
  if ((job || v).scopeFromBidItems && v.scope) v.scope = strip(v.scope);
  return v;
}
module.exports = { strip, made, forSub };
