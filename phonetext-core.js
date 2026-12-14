/* phonetext-core.js — patch PHONETEXT: tap a phone number in the staff CRM → 📞 Call · 💬 Text from GrayCo number · Copy.
   Owner 12/14 (screenshot of the green "📱 601…" link on a job): "if I click the phone I should be able to text them from our
   texting number."

   ONE pure file for the CRM page (index.html loads /phonetext-core.js → window.GCPhoneText; /phonetext.js draws the menu and the
   compose box) and the server (netlify/functions/texts.js requires '../../phonetext-core.js'). No network, no storage.
     · tzFor({ phone, address, state }) → the person's time zone (IANA): the address's state first, else the area code, else Central
     · isLate(tz, ms)  → 8:00 PM – 8:00 AM in THEIR time (the "It's late for …" warning)
     · next8am(tz, ms) → the next 8:00 AM in their time (UTC ms) — "Schedule for 8 AM"
     · firstName(name), greeting(name) → "Hi Mary, "
     · matchRecords(crm, phone) → the job / customer / lead / sub / vendor records with this phone (the "Log on" choice)
     · audienceOf(list) → 'sub' when the number belongs to a sub / vendor only (never shown to a customer), else 'customer' */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCPhoneText = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function d10(v){ var d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function tidy(v){ var d = d10(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }

var LATE_H = 20, EARLY_H = 8;
var DEFAULT_TZ = 'America/Chicago';
var EAST = 'America/New_York', CENT = 'America/Chicago', MTN = 'America/Denver', AZ = 'America/Phoenix', PAC = 'America/Los_Angeles';
/* the state → time zone (the main zone of a split state) */
var STATE_TZ = {
  MS: CENT, AR: CENT, TN: CENT, AL: CENT, LA: CENT, MO: CENT, TX: CENT, OK: CENT, KS: CENT, NE: CENT, IA: CENT, MN: CENT, WI: CENT, IL: CENT,
  SD: CENT, ND: CENT, KY: EAST, GA: EAST, FL: EAST, SC: EAST, NC: EAST, VA: EAST, WV: EAST, OH: EAST, IN: EAST, MI: EAST, PA: EAST, NY: EAST,
  NJ: EAST, DE: EAST, MD: EAST, DC: EAST, CT: EAST, RI: EAST, MA: EAST, VT: EAST, NH: EAST, ME: EAST,
  CO: MTN, NM: MTN, UT: MTN, WY: MTN, MT: MTN, ID: MTN, AZ: AZ, NV: PAC, CA: PAC, OR: PAC, WA: PAC, AK: 'America/Anchorage', HI: 'Pacific/Honolulu'
};
var STATE_NAMES = { mississippi: 'MS', arkansas: 'AR', tennessee: 'TN', alabama: 'AL', louisiana: 'LA', missouri: 'MO', kentucky: 'KY', georgia: 'GA', texas: 'TX', florida: 'FL' };
/* area codes that are NOT Central (the CRM's area is mostly Central; anything not listed counts as Central) */
var AREA_TZ = {};
['423', '865', '404', '470', '678', '770', '762', '706', '912', '229', '478', '850', '904', '352', '386', '407', '321', '813', '727', '941', '239', '305', '786', '954', '561', '772',
 '502', '859', '606', '864', '803', '843', '704', '919', '336', '828', '910', '252', '757', '540', '703', '804', '304', '614', '216', '513', '317', '313', '248', '616', '412', '215',
 '212', '646', '718', '917', '201', '973', '410', '301', '202', '617', '203'].forEach(function(a){ AREA_TZ[a] = EAST; });
['303', '720', '970', '505', '575', '801', '385', '307', '406', '208'].forEach(function(a){ AREA_TZ[a] = MTN; });
['602', '480', '623', '520', '928'].forEach(function(a){ AREA_TZ[a] = AZ; });
['702', '725', '775', '213', '310', '323', '415', '408', '510', '619', '714', '818', '916', '949', '503', '971', '206', '253', '425', '509'].forEach(function(a){ AREA_TZ[a] = PAC; });

function stateOf(address){
  var a = s(address); if (!a) return '';
  var m = /,\s*([A-Za-z]{2})\.?\s*(\d{5}(-\d{4})?)?\s*(,?\s*(USA|US|United States))?\s*$/.exec(a) || /\b([A-Z]{2})\s+\d{5}(-\d{4})?\b/.exec(a);
  if (m && STATE_TZ[m[1].toUpperCase()]) return m[1].toUpperCase();
  var low = a.toLowerCase(), k = Object.keys(STATE_NAMES).filter(function(n){ return low.indexOf(n) > -1; })[0];
  return k ? STATE_NAMES[k] : '';
}
function tzFor(o){
  o = o || {};
  var st = s(o.state).toUpperCase(); if (!STATE_TZ[st]) st = stateOf(o.address);
  if (st && STATE_TZ[st]) return STATE_TZ[st];
  var a = d10(o.phone).slice(0, 3);
  return AREA_TZ[a] || DEFAULT_TZ;
}
function parts(tz, ms){
  var o = {};
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz || DEFAULT_TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function(p){ o[p.type] = p.value; });
    return { y: +o.year, mo: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, se: +o.second };
  } catch (e) { var d = new Date(ms - 6 * 3600000); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), se: d.getUTCSeconds() }; }
}
function hourIn(tz, ms){ return parts(tz, ms == null ? Date.now() : ms).h; }
function isLate(tz, ms){ var h = hourIn(tz, ms); return h >= LATE_H || h < EARLY_H; }
/* the UTC ms of y-mo-d h:00 in tz */
function atLocal(tz, y, mo, d, h){
  var want = Date.UTC(y, mo - 1, d, h, 0, 0), guess = want;
  for (var i = 0; i < 3; i++) { var p = parts(tz, guess), shown = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.se), diff = want - shown; if (!diff) break; guess += diff; }
  return guess;
}
function next8am(tz, ms){
  ms = ms == null ? Date.now() : ms;
  var p = parts(tz, ms), day = p;
  if (p.h >= EARLY_H) { var t = new Date(Date.UTC(p.y, p.mo - 1, p.d + 1)); day = { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  return atLocal(tz, day.y, day.mo, day.d, EARLY_H);
}
function timeLabel(tz, ms){
  try { return new Intl.DateTimeFormat('en-US', { timeZone: tz || DEFAULT_TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(ms == null ? Date.now() : ms)); } catch (e) { return ''; }
}
function zoneLabel(tz){ return { 'America/New_York': 'Eastern', 'America/Chicago': 'Central', 'America/Denver': 'Mountain', 'America/Phoenix': 'Arizona', 'America/Los_Angeles': 'Pacific' }[tz] || tz; }

function firstName(name){
  var n = s(name).replace(/\s*[&+]\s*.*$/, '').replace(/^(mr|mrs|ms|miss|dr)\.?\s+/i, '');
  if (/,/.test(n)) n = s(n.split(',')[1]) || s(n.split(',')[0]);   /* "Smith, Mary" */
  var f = s(n.split(/\s+/)[0]);
  if (!f || /\d|@|llc|inc\b|co\.?$|construction|roofing|services|supply/i.test(n) && !/\s/.test(n)) return '';
  return f.charAt(0).toUpperCase() + f.slice(1);
}
function greeting(name){ var f = firstName(name); return f ? 'Hi ' + f + ', ' : 'Hi, '; }

var PHONE_KEYS = ['clientPhone', 'phone', 'customerPhone', 'contactPhone', 'cell', 'mobile', 'homePhone', 'ownerPhone', 'phone2', 'altPhone', 'officePhone', 'cellPhone', 'mobilePhone'];
function phonesOf(r){
  if (!r || typeof r !== 'object') return [];
  var out = PHONE_KEYS.map(function(k){ return d10(r[k]); });
  if (r.contact && typeof r.contact === 'object') out.push(d10(r.contact.phone));
  arr(r.contacts).forEach(function(c){ if (c && typeof c === 'object') out.push(d10(c.phone)); });
  return out.filter(function(d){ return d.length === 10; });
}
function nameOf(kind, r){
  if (kind === 'job') return s(r.clientName || r.customerName || r.client || r.name);
  if (kind === 'sub' || kind === 'vendor') return s(r.contact && typeof r.contact === 'object' ? r.contact.name : r.contact) || s(r.contactName || r.name || r.company);
  return s(r.name || r.clientName || (r.firstName ? r.firstName + ' ' + s(r.lastName) : '') || (r.contact && r.contact.name));
}
function labelOf(kind, r){
  if (kind === 'job') return s(r.name || r.title || r.jobName || r.address || r.id);
  if (kind === 'sub' || kind === 'vendor') return s(r.company || r.name);
  return s(r.name || r.clientName || r.address || r.id);
}
var CLOSED = /closed|complete|lost|cancel|archiv|deleted|dead/i;
/* every record with this phone; jobs first (open before closed, newest first), then customer, lead, sub, vendor */
function matchRecords(crm, phone){
  var d = d10(phone); if (d.length !== 10) return [];
  crm = crm || {};
  var out = [], kinds = [['job', 'projects'], ['customer', 'customers'], ['lead', 'leads'], ['sub', 'subs'], ['vendor', 'vendors']];
  kinds.forEach(function(k){
    arr(crm[k[1]]).forEach(function(r){
      if (!r || r.deleted || r._deleted || phonesOf(r).indexOf(d) < 0) return;
      out.push({ kind: k[0], id: s(r.id), name: nameOf(k[0], r), label: labelOf(k[0], r), address: s(r.address || r.jobAddress || r.siteAddress), state: s(r.state),
        closed: CLOSED.test(s(r.status || r.stage)), at: s(r.updatedAt || r.createdAt || r.startDate) });
    });
  });
  var order = { job: 0, customer: 1, lead: 2, sub: 3, vendor: 4 };
  out.sort(function(a, b){ return (order[a.kind] - order[b.kind]) || ((a.closed ? 1 : 0) - (b.closed ? 1 : 0)) || s(b.at).localeCompare(s(a.at)); });
  return out;
}
/* a number that only belongs to subs / vendors is a sub's number (their texts never go on a customer's record) */
function audienceOf(list){
  list = arr(list); if (!list.length) return 'customer';
  return list.every(function(r){ return r.kind === 'sub' || r.kind === 'vendor'; }) ? 'sub' : 'customer';
}
/* the records a staff member may log this text on: a sub's number → only the sub / vendor records (never a customer's job) */
function logChoices(list){
  list = arr(list);
  return audienceOf(list) === 'sub' ? list : list.filter(function(r){ return r.kind !== 'sub' && r.kind !== 'vendor'; });
}
/* short starters — no prices, no dates, nothing made up; the person edits before sending */
var TEMPLATES = {
  customer: [
    { k: 'otw', t: 'On my way', x: 'I\'m on my way to you now.' },
    { k: 'late', t: 'Running late', x: 'I\'m running a few minutes behind — I\'ll be there as soon as I can.' },
    { k: 'call', t: 'Call me back', x: 'I tried to call you — please call or text me back when you have a minute.' },
    { k: 'fu', t: 'Following up', x: 'just following up — do you have any questions I can help with?' }
  ],
  sub: [
    { k: 'call', t: 'Call me back', x: 'please call me back when you get a chance.' },
    { k: 'conf', t: 'Confirm schedule', x: 'can you confirm you\'re still good for the scheduled day?' },
    { k: 'otw', t: 'On my way', x: 'I\'m on my way to the job now.' }
  ]
};
return { LATE_H: LATE_H, EARLY_H: EARLY_H, DEFAULT_TZ: DEFAULT_TZ, STATE_TZ: STATE_TZ, d10: d10, tidy: tidy, stateOf: stateOf, tzFor: tzFor, hourIn: hourIn, isLate: isLate,
  next8am: next8am, timeLabel: timeLabel, zoneLabel: zoneLabel, firstName: firstName, greeting: greeting, phonesOf: phonesOf, matchRecords: matchRecords,
  audienceOf: audienceOf, logChoices: logChoices, TEMPLATES: TEMPLATES };
});
