#!/usr/bin/env python3
"""patch NOUNKNOWN (owner 12/10: the bid site's staff 💬 Messages list showed "Unknown · 1 msg · 15h ago" above
"ELITE EARTHWORKS LLC" — "No one should be unknown. Why does it say that?") — the CRM page's part.

The bid site itself (subportal-app MessagesPanel) and the server (_lib/threadwho.js) are fixed in their own files; the rules
are ONE file, /threadwho-core.js (window._gcThreadWho). On the CRM page:
  • index.html loads /threadwho-core.js (next to /trades-core.js);
  • window._gcMsgWho(m) names a job message's writer: its own name when it has a real one (unchanged), else a CRM contact on
    its phone (10 digits) / e-mail — customers, subs and their contacts, vendors, staff, leads — else the phone
    "(901) 555-0123" / the e-mail, else the channel ("Text message", "Bid site message", …); never "Unknown" / "Someone";
  • 💬 Messages → 📥 Unsorted rows, the 🏗 Bid jobs cards (patch MSGROUTE) and the 🔔 job-message bubbles use it.
The ➕ Make a lead button the Unsorted rows already have stays the "add contact" action. No cloud reads, no timers, no popups.

Idempotent: each anchor must appear exactly once; a rerun prints "already patched".
Usage: python3 tools/patch_NOUNKNOWN.py [index.html]
"""
import sys

MARK = '__GC_PATCH_NOUNKNOWN__'
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
if MARK in src:
    print('already patched')
    sys.exit(0)

BLOCK = r'''<script id="gc-patch-nounknown">
/* __GC_PATCH_NOUNKNOWN__ — who wrote a job message, never "Unknown" / "Someone" (owner 12/10: "No one should be unknown").
   window._gcMsgWho(m): the message's own name when it is a real name (as before); else a CRM contact on its phone / e-mail
   (customers, subs + their contacts, vendors, staff, leads — /threadwho-core.js), else "(901) 555-0123" / the e-mail, else the
   channel. Reads only what the page already has (window._crm, the Leads list); no cloud read, no timer. */
(function(W){
'use strict';
if (W.__GC_PATCH_NOUNKNOWN__) return; W.__GC_PATCH_NOUNKNOWN__ = true;
var GC_NO = '9015828255';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
var IX = { sig: '', idx: null };
function leads(){ var L = []; try { if (typeof W._gcLaLeads === 'function') L = arr(W._gcLaLeads()); } catch (e) {} if (!L.length) try { L = arr((W._crm || {}).leads); } catch (e) {} return L; }
function index(TW){
  var c = {}; try { c = W._crm || {}; } catch (e) {}
  var L = leads(), sig = [arr(c.customers).length, arr(c.subs).length, arr(c.vendors).length, arr(c.users).length, L.length].join('|');
  if (IX.idx && IX.sig === sig) return IX.idx;
  var idx = null; try { idx = TW.index({ customers: c.customers, subs: c.subs, vendors: c.vendors, staff: c.users, leads: L }); } catch (e) { idx = TW.index({}); }
  IX = { sig: sig, idx: idx }; return idx;
}
function phoneOf(TW, m){
  var l = [m.dir === 'out' ? m.smsTo : m.smsFrom, m.smsFrom, m.smsTo, m.from, m.callerPhone, m.phone].map(TW.ph10).filter(function(x){ return x && x !== GC_NO; });
  return l[0] || (/^sms:(\d{10})$/.exec(s(m.authorId)) || [])[1] || '';
}
function channelOf(m){ var a = s(m.authorId); return s(m.channel) || s(m.source) || (/^bidsite:/.test(a) ? 'bidsite' : /^sub:/.test(a) ? 'subportal' : /^sms:/.test(a) ? 'sms' : ''); }
W._gcMsgWho = function(m){
  m = m || {}; var raw = s(m.authorName), TW = W._gcThreadWho;
  if (!TW) return raw || 'Message';
  if (TW.goodName(raw)) return raw;
  var tail = (/\((bid site|sub portal|text|texted in)\)\s*$/i.exec(raw) || [''])[0];
  var em = TW.emailOf(m.emailFrom || m.fromEmail || m.authorEmail || '');
  var r = TW.resolve({ phone: phoneOf(TW, m), email: em, name: s(m.callerName || m.cnam || m.fromName), channel: channelOf(m) }, index(TW));
  return r.label + (tail && r.kind !== 'channel' ? ' ' + tail : '');
};
})(window);
</script>
'''

EDITS = [
    # 1. the shared rules file, next to the trade list
    ('<script src="trades-core.js"></script>',
     '<script src="threadwho-core.js"></script>   <!-- patch NOUNKNOWN: who a conversation is with (the server and the bid site use the same file) -->\n'
     '<script src="trades-core.js"></script>'),
    # 2. window._gcMsgWho, before patch MSGROUTE (which draws the bid-job cards)
    ('<script id="gc-patch-msgroute">', BLOCK + '<script id="gc-patch-msgroute">'),
    # 3. 📥 Unsorted rows
    ("""        + '<div style="flex:1 1 220px;min-width:0;font-size:13px"><b>' + esc(m.authorName || 'Someone') + '</b>""",
     """        + '<div style="flex:1 1 220px;min-width:0;font-size:13px"><b>' + esc(W._gcMsgWho ? W._gcMsgWho(m) : (m.authorName || 'Message')) + '</b>"""),
    # 4. 🏗 Bid jobs cards (patch MSGROUTE)
    ("""    + '<div><b>' + esc(m.authorName || 'Someone') + '</b> <span style="color:#64748b;font-size:11px">' + esc(when(m.at) || s(m.at).slice(0, 10))""",
     """    + '<div><b>' + esc(W._gcMsgWho ? W._gcMsgWho(m) : (m.authorName || 'Message')) + '</b> <span style="color:#64748b;font-size:11px">' + esc(when(m.at) || s(m.at).slice(0, 10))"""),
    # 5. 🔔 job-message bubbles
    ("""esc(mine ? 'You' : (m.authorName || 'Someone'))""",
     """esc(mine ? 'You' : (W._gcMsgWho ? W._gcMsgWho(m) : (m.authorName || 'Message')))"""),
]

for old, new in EDITS:
    n = src.count(old)
    if n != 1:
        sys.exit('anchor found %d times (want 1): %r' % (n, old[:90]))
for old, new in EDITS:
    src = src.replace(old, new, 1)
open(path, 'w', encoding='utf-8').write(src)
print('patched NOUNKNOWN (%d edits)' % len(EDITS))
