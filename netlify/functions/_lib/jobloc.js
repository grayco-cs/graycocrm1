/* netlify/functions/_lib/jobloc.js — patch JOBLOC: where a job IS (owner 12/14: the customer portal header said "Somerville TN"
   for a job at Cordova High School; Somerville was another job / the customer's own city).

   Pure, no I/O. The SAME file runs on the server (require) and in the CRM page (tools/patch_JOBLOC.py copies it to
   /jobloc-core.js, loaded by index.html; tools/tests/test_JOBLOC.mjs checks the two are identical).

   ONE rule for every customer- / sub-facing location: THIS job's site address — the same field the CRM job header's 📍 link shows
   (✏️ Edit Project → "Address" = job.address), then the older names of that field (jobAddress, siteAddress). NEVER the customer
   record's address (billing / office), never another job's address, never a separate city / state field. No site → nothing.

   siteOf(job)          → the job's site text ('' when none)
   place(text)          → "City ST" when the site text has a city and state, else the site text itself ("Cordova High School")
   placeOf(job)         → place(siteOf(job))
   warnOf(job, jobs)    → staff check: { kind: 'missing' } (no site address) | { kind: 'dup', other: '<job name>', otherId } (the same
                          site address as another job of the same customer with a different name) | null
   warnText(w)          → the plain words for warnOf()
*/
(function(root, factory){
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GCJobLoc = api;
})(typeof self !== 'undefined' ? self : this, function(){
  function s(v){ return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function low(v){ return s(v).toLowerCase(); }
  var ST = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC';
  var NAMES = { tennessee: 'TN', mississippi: 'MS', arkansas: 'AR', alabama: 'AL', kentucky: 'KY', missouri: 'MO', georgia: 'GA', louisiana: 'LA', texas: 'TX' };
  var TAIL = new RegExp('^(.*?)[\\s,]+(' + ST + '|' + Object.keys(NAMES).join('|') + ')\\.?(?:[\\s,]+\\d{5}(?:-\\d{4})?)?\\s*(?:,\\s*(?:USA|US|United States))?$', 'i');

  function siteOf(job){
    job = job || {};
    var loc = job.location && typeof job.location === 'object' ? job.location.address : '';
    return s(job.address) || s(job.jobAddress) || s(job.siteAddress) || s(loc);
  }
  function place(text){
    var t = s(text); if (!t) return '';
    var m = TAIL.exec(t); if (!m) return t;
    var st = m[2].length === 2 ? m[2].toUpperCase() : NAMES[low(m[2])];
    var head = s(m[1]).replace(/,\s*$/, ''), parts = head.split(',').map(s).filter(Boolean);
    var city = parts.length ? parts[parts.length - 1] : '';
    if (parts.length === 1) {   /* "123 Main St Somerville TN" — no commas: the city is the last word(s) after a street word */
      var w = /\b(?:st|street|rd|road|ave|avenue|dr|drive|ln|lane|blvd|pkwy|parkway|hwy|highway|ct|court|cv|cove|pl|place|way|cir|circle|trl|trail|loop)\.?\s+(.+)$/i.exec(city);
      if (w) city = s(w[1]); else if (/\d/.test(city)) return t;
    }
    if (!city || /\d/.test(city)) return t;
    return city + ' ' + st;
  }
  function placeOf(job){ return place(siteOf(job)); }
  function key(a){ return low(a).replace(/[^a-z0-9]+/g, ' ').replace(/\b(street|st|road|rd|avenue|ave|drive|dr|lane|ln|the)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  function custKey(job){ job = job || {}; return s(job.customerId) ? 'id:' + s(job.customerId) : (low(job.client || job.customer || job.customerName) ? 'n:' + low(job.client || job.customer || job.customerName) : ''); }
  function nameKey(n){ return low(n).replace(/[^a-z0-9]+/g, ' ').trim(); }
  function warnOf(job, jobs){
    if (!job) return null;
    var site = siteOf(job);
    if (!site) return { kind: 'missing' };
    var k = key(site), ck = custKey(job); if (!k || !ck) return null;
    var list = Array.isArray(jobs) ? jobs : [];
    for (var i = 0; i < list.length; i++) {
      var o = list[i]; if (!o || o === job || s(o.id) === s(job.id) || o.deleted === true || o.archived === true) continue;
      if (custKey(o) !== ck || key(siteOf(o)) !== k) continue;
      if (nameKey(o.name) === nameKey(job.name)) continue;
      return { kind: 'dup', other: s(o.name) || s(o.autoPO) || 'another job', otherId: s(o.id) };
    }
    return null;
  }
  function warnText(w){
    if (!w) return '';
    if (w.kind === 'missing') return 'Add the job site address (✏️ Edit Project → Address) — the customer portal shows no location until then.';
    if (w.kind === 'dup') return 'Site address matches ' + w.other + ' — correct?';
    return '';
  }
  return { siteOf: siteOf, place: place, placeOf: placeOf, warnOf: warnOf, warnText: warnText };
});
