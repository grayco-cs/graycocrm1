/* ═══════════════════════════════════════════════════════════════════════════
   quiettext_core.js (patch QUIETTEXT) — pure rules for the CRM page. No DOM, no storage, no clock.
   1. isGenericScope(t): "Scope of work", "Other work", "General" … are never a missing trade (the server's
      netlify/functions/_lib/stafftext.js has the same list)
   2. bellTodo(items, me): my server 🔔 items (the 🏖 Away state call) → To-Do lines, one per item key
   3. MODES / modeLabel / readModes(rows): the ⚙ Admin settings → 📱 Staff texts switches
   API (window._gcQuietTextCore / module.exports)
   ═══════════════════════════════════════════════════════════════════════════ */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
var GENERIC = /^(general|general conditions?|sub|subs|subcontract(or|ors)?|travel|misc|miscellaneous|other|other work|others|scope|scopes|scope of work|sow|work|labor|labour|materials?|equipment|allowances?|contingency|overhead|profit|permit|permits|fees?|supervision|project management|cleanup|clean up|final clean|dumpster|mobilization|demo prep|notes?|exclusions?|trade|trades|tbd|n a|na|none|line item|items?)$/i;
function isGenericScope(t){ var k = low(t).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); return !k || GENERIC.test(k); }
function ymd(iso){ var t = Date.parse(s(iso)); if (!isFinite(t)) return ''; var d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function bellTodo(items, me){
  var seen = {}, out = [];
  arr(items).forEach(function(x){
    var k = s(x.key) || s(x.id); if (!k || seen[k] || !s(x.title)) return; seen[k] = 1;
    out.push({ key: 'qtbell:' + k, thing: 'qtbell|' + k, cat: /^(jobstatus|n_job|n_inspection|n_doc)$/.test(s(x.kind)) ? 'jobs' : 'other', prio: 'low', vis: 'who', who: me ? [me] : [],
      due: ymd(x.at), title: '🔔 ' + s(x.title), sub: s(x.body), link: s(x.link) });
  });
  return out;
}
var MODES = ['auto', 'text', 'email', 'bell', 'off'];
var LABEL = { auto: 'As today', text: '📱 Text', email: '✉️ E-mail', bell: '🔔 Bell only', off: 'Off' };
function modeLabel(m){ return LABEL[m] || LABEL.text; }
/* rows: [{ id, mode }] (what the panel's radios say) → { id: mode } (only the three modes) */
function readModes(rows){ var o = {}; arr(rows).forEach(function(r){ var m = low(r.mode); if (s(r.id) && MODES.indexOf(m) >= 0) o[s(r.id)] = m; }); return o; }
var API = { isGenericScope: isGenericScope, bellTodo: bellTodo, MODES: MODES, modeLabel: modeLabel, readModes: readModes, V: 1 };
if (typeof module !== 'undefined' && module.exports) module.exports = API;
else root._gcQuietTextCore = API;
})(this);
