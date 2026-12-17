/* /mstax-core.js — patch CLOSEOUT2 (owner 12/17): "ms_tax_add ON — add 3.5% only if the Mississippi estimate doesn't already have it."
   Pure rules, no I/O, no timers. The page (index.html, MS contractors-tax auto-check) loads it as window.GCMsTax; node require()s it (tests).

   isMS(est, job)   → true / false / null (cannot tell). The estimate's own state field wins, then the job's state field, then the address:
                      a written state ("…, TN 38134" / "Tennessee") or a zip (MS 386–397, TN 370–385, AR 716–729) decides before a city
                      name — a Tennessee or Arkansas address is never Mississippi because a city shares a name (Jackson, Columbus, Cleveland …).
   taxPresent(est)  → '' or why the 3.5% is already there: the builder's own MS switch (jobState MS, not waived), a recorded flag, a tax
                      percent of 3.5 on the estimate, or a line named like "MS contractor tax", "Mississippi tax", "3.5%".
   shouldAdd(est, job) → true only for a Mississippi estimate with no 3.5% yet. Never twice, never on a non-MS estimate. */
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.GCMsTax = api;
})(this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function up(v){ return s(v).toUpperCase(); }
function num(v){ var x = parseFloat(String(v == null ? '' : v).replace(/[%,$\s]/g, '')); return isFinite(x) ? x : NaN; }
var STATE_NAMES = { MISSISSIPPI: 'MS', TENNESSEE: 'TN', ARKANSAS: 'AR', ALABAMA: 'AL', LOUISIANA: 'LA', KENTUCKY: 'KY', MISSOURI: 'MO', GEORGIA: 'GA', TEXAS: 'TX', FLORIDA: 'FL' };
var ABBR = /^(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)$/;
var MS_CITIES = /\b(senatobia|hernando|southaven|olive branch|horn lake|tupelo|oxford|starkville|meridian|hattiesburg|gulfport|biloxi|clarksdale|batesville|corinth|vicksburg|natchez|pascagoula|laurel|desoto|byhalia|holly springs|nesbit|walls|robinsonville|tunica|coldwater|lake cormorant)\b/i;
/* cities that also exist in Tennessee / elsewhere: Mississippi only when nothing else on the address says otherwise AND "MS" is written */
function zipState(z){ z = parseInt(z, 10); if (!isFinite(z)) return ''; if (z >= 386 && z <= 397) return 'MS'; if (z >= 370 && z <= 385) return 'TN'; if (z >= 716 && z <= 729) return 'AR'; if (z >= 350 && z <= 369) return 'AL'; if (z >= 700 && z <= 714) return 'LA'; return ''; }
/* the state an address names: a written state (abbreviation after a comma / before a zip, or the full name), else its zip */
function stateOfAddress(str){
  var t = s(str); if (!t) return '';
  var full = t.toUpperCase().match(/\b(MISSISSIPPI|TENNESSEE|ARKANSAS|ALABAMA|LOUISIANA|KENTUCKY|MISSOURI|GEORGIA|TEXAS|FLORIDA)\b/); if (full) return STATE_NAMES[full[1]];
  var m = t.match(/,\s*([A-Za-z]{2})\.?\s*(\d{5}(?:-\d{4})?)?\s*(?:,?\s*(USA|US|United States))?\s*$/) || t.match(/\b([A-Z]{2})\s+(\d{5})(?:-\d{4})?\b/);
  if (m && ABBR.test(up(m[1]))) return up(m[1]);
  var z = t.match(/\b(\d{3})\d{2}(?:-\d{4})?\b/); if (z) { var zs = zipState(z[1]); if (zs) return zs; }
  return '';
}
function stateField(o){
  if (!o || typeof o !== 'object') return '';
  var c = [o.jobState, o.settings && o.settings.jobState, o.state, o.projState, o.siteState].map(up).filter(Boolean)[0] || '';
  if (STATE_NAMES[c]) c = STATE_NAMES[c];
  return ABBR.test(c) ? c : '';
}
function isMS(e, job){
  if (!e || typeof e !== 'object') return false;
  var st = stateField(e); if (st) return st === 'MS';
  var addrs = [e.address, e.projAddress, e.siteAddress, job && job.address, job && job.siteAddress];
  for (var i = 0; i < addrs.length; i++) { var a = stateOfAddress(addrs[i]); if (a) return a === 'MS'; }
  var js = stateField(job); if (js) return js === 'MS';
  var nm = s(e.name) + ' ' + s(job && job.name);
  if (/\bMississippi\b/i.test(nm) || /(^|[\s,(])MS($|[\s,)])/.test(nm)) return true;
  if (addrs.concat([e.name, job && job.name]).some(function(x){ return MS_CITIES.test(s(x)); })) return true;
  return null;
}
var LINE_RX = /\b(ms|mississippi)\b[^\n]{0,30}\btax\b|contractor'?s?\s*(privilege\s*)?tax|\b3\.5\s*%/i;
function lineText(l){ return [l && l.desc, l && l.description, l && l.name, l && l.item, l && l.label, l && l.title].map(s).join(' '); }
function taxPresent(e){
  if (!e || typeof e !== 'object') return '';
  var st = e.settings || {};
  if ((up(e.jobState) === 'MS' || up(st.jobState) === 'MS') && !st.msTaxWaived && !e.msTaxWaived) return 'the estimate is set to Mississippi (the builder adds the 3.5 %)';
  if (e._msTaxApplied === true || e.msTaxIncluded === true || e.msTaxAdded === true) return 'the estimate is marked as having the MS tax';
  var pcts = [e.taxPct, e.taxRate, e.taxPercent, e.tax, st.taxPct, st.taxRate, e.msContractorTax];
  if (pcts.some(function(v){ return Math.abs(num(v) - 3.5) < 0.001; })) return 'a tax percent of 3.5 % is on the estimate';
  var lines = [].concat(Array.isArray(e.lines) ? e.lines : [], Array.isArray(e.items) ? e.items : [], Array.isArray(e.lineItems) ? e.lineItems : []);
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i]; if (!l || typeof l !== 'object') continue;
    if (LINE_RX.test(lineText(l))) return 'a line already reads “' + lineText(l).replace(/\s+/g, ' ').trim().slice(0, 60) + '”';
    if (/tax/i.test(lineText(l)) && [l.pct, l.rate, l.taxPct, l.percent].some(function(v){ return Math.abs(num(v) - 3.5) < 0.001; })) return 'a tax line at 3.5 % is on the estimate';
  }
  return '';
}
function shouldAdd(e, job){ return isMS(e, job) === true && !taxPresent(e); }
return { isMS: isMS, stateOfAddress: stateOfAddress, taxPresent: taxPresent, shouldAdd: shouldAdd, zipState: zipState };
});
