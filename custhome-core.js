/* custhome-core.js — patch CUSTHOME (owner 12/17: "Show me what's automated on their Home Screen in their portal because some things I
   haven't finished yet like maintenance plans etc. I don't want to auto them until I'm done").

   ONE list of the customer portal's Home Screen: every card, what it shows, whether it works by itself, and the company switch
   ⚙ Admin → 🏠 Customer portal home: "On for customers" / "Hidden (not finished)". ONE file for the CRM page (index.html loads
   /custhome-core.js → window.GCCustHome) and the servers (netlify/functions/portal.js portalShowFor, through _lib/portalshow.js).
   Pure: no network, no storage.

   Stored in gc_kv "gc_portal_settings".home = { <key>: 'on' | 'hidden' } (admins / owners only — the server checks the role).
   A missing key = the built-in default below: ON only for finished cards; HIDDEN for the ones not finished (maintenance plans).
   The referral program is ON (owner 12/24: "only hidden for GCs, commercial customers … shown for all residential … including insurance jobs"). A HIDDEN card wins over everything (a job's own "Show" too): the server sends none of
   its data, its actions refuse, and nothing about it is ever e-mailed or texted. Maintenance plans keep the older company switch
   (gc_portal_settings.plans) in step: On here = plans true. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCCustHome = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

/* the switchable cards: k = the portal's show key (portalshow.js KEYS), def = the built-in default, done = finished, auto = what it does
   by itself (shows / offers without staff), sends = whether it can ever e-mail / text the customer by itself */
var FEATURES = [
  { k: 'plans', icon: '🛠', t: 'GrayCo Care maintenance plans', d: 'Plan offers, prices, sign-up and the customer’s plan on Home (residential jobs only).', def: 'hidden', done: false,
    auto: 'Offers plans by itself on every residential job once On.', why: 'Owner: not finished yet.' },
  { k: 'referral', icon: '🎁', t: 'Referral program + Refer a friend', d: 'Join, share link, refer a friend (→ a Lead Inbox lead), credit balance, gift codes.', def: 'on', done: true,
    auto: 'Shows on every residential job, insurance jobs too — never to a GC, a commercial customer, an adjuster or a realtor. A credit is only PROPOSED on ✅ Approvals; nothing is e-mailed or texted by showing it.' },
  { k: 'review', icon: '⭐', t: 'Review / testimonial ask', d: 'After the job is complete: the Google review link and “Share a few words”.', def: 'on', done: true, auto: 'Shows by itself once the job is complete.' },
  { k: 'heard', icon: '🙋', t: 'How did you hear about us?', d: 'One tap; the answer goes on the job.', def: 'on', done: true, auto: 'Shows by itself until answered.' },
  { k: 'myhome', icon: '🏠', t: 'My home (house record)', d: 'Materials, colors, warranties, photos and invoices of their home (residential).', def: 'on', done: true, auto: 'Fills itself from the job.' },
  { k: 'project', icon: '🏗', t: 'Request a new project', d: 'A new-project request becomes a Lead Inbox lead.', def: 'on', done: true, auto: 'Customer-started only.' },
  { k: 'choices', icon: '🎨', t: 'Your selections', d: 'Colors / products to pick (no prices).', def: 'on', done: true, auto: 'Only when staff added choices.' },
  { k: 'needs', icon: '📎', t: 'We need from you', d: 'Papers / photos the PM asked for.', def: 'on', done: true, auto: 'Only when staff asked for something.' },
  { k: 'checklist', icon: '✅', t: 'Your project checklist', d: 'Steps staff put on the job.', def: 'on', done: true, auto: 'Only when staff added steps.' },
  { k: 'updates', icon: '📣', t: 'Updates from your team', d: 'Posts from the PM and approved weekly updates.', def: 'on', done: true, auto: 'Only what staff posted / approved.' }
];
/* always on (the portal itself) — listed so the owner sees the whole Home Screen; each has its own job switches (✏️ Edit portal) */
var CORE = [
  { icon: '👋', t: 'Welcome card', d: 'What the portal is; the PM’s name and phone.' },
  { icon: '📍', t: 'Where your job is + schedule', d: 'The stage, the schedule steps the PM marked for the portal.' },
  { icon: '✍️', t: 'Papers to sign / estimates', d: 'Estimates, contracts, change orders to sign; signed copies open as PDFs.' },
  { icon: '💬', t: 'Messages', d: 'Read and send messages to the PM.' },
  { icon: '📷', t: 'Photos', d: 'Job photos marked for the customer.' },
  { icon: '📄', t: 'Documents', d: 'Every paper in the portal (PDFs open in the browser).' },
  { icon: '💳', t: 'Payments', d: 'Invoices, payments, balance, pay buttons.' },
  { icon: '🛡', t: 'Warranty + Report an issue', d: 'The warranty and a ticket for the PM.' },
  { icon: '👥', t: 'Household / My team', d: 'People the customer lets see the job.' },
  { icon: '👷', t: 'PM / superintendent card', d: 'Who to call.' }
];
var KEYS = FEATURES.map(function(x){ return x.k; });
function feature(k){ return FEATURES.filter(function(x){ return x.k === k; })[0] || null; }
/* only known keys, only 'on' / 'hidden' */
function clean(v){ var o = obj(v), out = {}; KEYS.forEach(function(k){ var m = s(o[k]).toLowerCase(); if (m === 'on' || m === 'hidden') out[k] = m; }); return out; }
/* the company setting of one card: 'on' | 'hidden'. st = gc_portal_settings ({ home, plans }) */
function state(st, k){
  st = obj(st); var h = clean(st.home);
  if (k === 'plans') { if (h.plans) return h.plans; return st.plans === true ? 'on' : 'hidden'; }
  if (h[k]) return h[k];
  var f = feature(k); return f ? f.def : 'on';
}
/* { <key>: true } for every card the company hides */
function hiddenMap(st){ var out = {}; KEYS.forEach(function(k){ if (state(st, k) === 'hidden') out[k] = true; }); return out; }
/* the whole list for the admin screen */
function rows(st){ return FEATURES.map(function(f){ var v = state(st, f.k); return Object.assign({}, f, { state: v, isDefault: v === f.def }); }); }
/* one change → the next home map (back to the default = no stored key) */
function setOne(home, k, v){
  if (KEYS.indexOf(k) < 0 || (v !== 'on' && v !== 'hidden')) throw new Error('bad switch');
  var h = clean(home); var f = feature(k);
  if (k !== 'plans' && f && v === f.def) delete h[k]; else h[k] = v;
  return h;
}
return { FEATURES: FEATURES, CORE: CORE, KEYS: KEYS, feature: feature, clean: clean, state: state, hiddenMap: hiddenMap, rows: rows, setOne: setOne };
});
