/* netlify/functions/_lib/apprclear.js — patch BIDASK (owner 12/28: "need to be able to get things off this", "clear, open and delete",
   "clear means come back in 24 hours"). The rules of ⏳ Clear and 🗑 Delete on an approval card, for the server (require) and the CRM page
   (word for word in index.html → window._gcApprClearCore). Pure: no network, no storage, no clock except what is passed.
   Records (gc_kv "gc_apx_decided_approvals", next to the ones patch APPRSYNC keeps):
     { id: 'ax:<e-mail>:<card key>', key, at, until, sig, st: 'clr' | '' }            Clear: gone for that person until `until`
     { id: 'dx:<card key>', key, sig, title, kind, job, pid, pm, by, email, at, st: 'del' | '' }   Delete: gone for the whole team
   sig = what the card said. Something new on it (another amount, another paper, one question more) → the card is back.
   A ✅ queue card ("ap2:") is deleted on the server itself (portal.js op 'delete', status 'removed'), never here. */
(function(root, make){ if (typeof module === 'object' && module && module.exports) module.exports = make(); else root._gcApprClearCore = make(); })(typeof window !== 'undefined' ? window : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function hash(v){ v = String(v); var a = 5381, b = 52711; for (var i = 0; i < v.length; i++) { var c = v.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return 'h' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }
/* one card, one key: "sub:invId:X" = "sub:X", "bidsite_X" = "bp:su:X", "sub:X#2" = "sub:X" */
function norm(k){ return s(k).replace(/#\d+$/, '').replace(/^(sub|exp|eq|inv):(?:invId|expId):/, '$1:').replace(/^(?:td:)?bidsite_/, 'bp:su:'); }
/* the amount and the paper of a record: another amount or another number is something new (never the amount itself: a superintendent reads this list too) */
function sigRec(kind, x){
  x = x || {};
  if (kind === 'ap2') return hash([s(x.createdAt), s((x.meta || {}).amount), s(x.editedAt), s(x.resubmittedAt)].join('|'));
  if (kind === 'eq') return hash([s(x.subject), s(x.to), s(x.body || x.html || x.text).length].join('|'));
  return hash([(Math.round((parseFloat(String(x.amt != null ? x.amt : x.amount != null ? x.amount : 0).replace(/[$,\s]/g, '')) || 0) * 100)), low(x.sub || x.subName || x.vendor || x.payee), low(x.invNum || x.number)].join('|'));
}
/* a card without a record: its words. How long it waits is no news; an amount is kept as a mark, not in the open */
function sigText(t){
  t = s(t).replace(/\$\s?[\d,]+(?:\.\d+)?/g, function(m){ return '<' + hash(m.replace(/[$,\s]/g, '')) + '>'; })
    .replace(/\b(?:about |over |open )?(?:more than )?\d+\+?\s*(?:business |work |working )?(?:min(?:ute)?s?|h(?:ou)?rs?|h|days?|d|weeks?|w)\b(?:\s*ago)?/gi, '~').replace(/\s+/g, ' ');
  return 't' + t.slice(0, 300);
}
/* the same thing? For words: a number that went down (2 of 3 done) is no news, one that went up is */
function same(was, now){
  was = String(was == null ? '' : was); now = String(now == null ? '' : now);
  if (was === now || !was || !now) return true;
  if (was[0] !== 't' || now[0] !== 't') return false;
  var R = /<h[^>]*>|\d+/g, a = was.match(R) || [], b = now.match(R) || [];
  if (was.replace(R, '#').replace(/s\b/g, '') !== now.replace(R, '#').replace(/s\b/g, '') || a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) { if (a[i] === b[i]) continue; if (a[i][0] === '<' || b[i][0] === '<' || +b[i] > +a[i]) return false; }
  return true;
}
/* Clear: back 24 hours later; with a day it can't miss inside those 24 hours, at 7 AM of that day (never sooner than an hour from now) */
function backAt(now, days){
  var t = now + 864e5; (days || []).forEach(function(d){ d = +d; if (d && d < t && d + 864e5 > now) t = Math.max(d, now + 36e5); }); return t;
}
function backSay(t, now){
  var d = new Date(t), n = new Date(now), tm = new Date(now); tm.setDate(tm.getDate() + 1);
  var day = d.toDateString() === n.toDateString() ? 'today' : d.toDateString() === tm.toDateString() ? 'tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' });
  return 'Back ' + day + ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
/* the server's lists of what waits: not the deleted ones (list = the saved records) */
function gone(list){ var m = {}; (Array.isArray(list) ? list : []).forEach(function(x){ if (x && /^dx:/.test(s(x.id)) && x.st === 'del') m[norm(x.key)] = x; });
  return function(key, kind, rec){ var x = m[norm(key)]; return !!x && same(x.sig, rec ? sigRec(kind, rec) : ''); }; }
/* money and signatures: asked once before a Delete */
var MONEY = /invoice|\bbill|payment|payroll|\bpay\b|contract|change[ _]?order|\bco\b|\bpo\b|\be?-?sign(?:ature|ed|ing|[ -]?off)?\b(?![ -]?up)|expense|refund|\bchecks?\b.{0,3} to |lien|commission|deposit|purchase/i;
function money(c){ c = c || {}; return /^(sub|inv|exp|pay|refund|lien)$/.test(s(c.src)) || +c.amount > 0 || MONEY.test(s(c.kind).replace(/_/g, ' ') + ' ' + s(c.kindL) + ' ' + (s(c.kind) === 'todo' ? s(c.title) : '')); }
return { hash: hash, norm: norm, sigRec: sigRec, sigText: sigText, same: same, backAt: backAt, backSay: backSay, gone: gone, money: money };
});
