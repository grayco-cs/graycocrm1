#!/usr/bin/env python3
"""patch INVITEHOLD (owner 12/10: "when i invite people after 6pm on bid site send that invite 7 am the next day not at 10 pm lol") —
the CRM page (index.html) side. The server holds every bid-site notice to a sub / supplier made 6 PM – 7 AM Central (invites, re-invites,
plans posted, addenda, bid-due reminders …) and sends it at 7:00 AM (netlify/functions/_lib/subnotify.js, sub-notify-scheduled.js).

  1. ✉️ Invite subs (the picker): a sub whose invite waits shows "⏰ Sends 7:00 AM" and a "Send now" button (bid-hub op invitenow — who may
     invite may send it now; the server sends it once). Inline result, no popups.
  2. The picker's result line says how many wait for 7:00 AM.
  3. 📨 Send sign-up link: a link made after 6 PM says it goes at 7:00 AM (not "Not sent").
  4. ⚙ Admin → 📬 Urgent for subs: the quiet-hours line says bid-site invites / notices wait too (e-mail and text).
Idempotent: every anchor is asserted to be there exactly once; a second run prints "already patched".
Usage: python3 tools/patch_INVITEHOLD.py [index.html]"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(here), 'index.html')
MARK = '__GC_PATCH_INVITEHOLD__'
src = open(P, encoding='utf-8').read()
if MARK in src:
    print('INVITEHOLD: already patched'); sys.exit(0)

def rep(old, new, tag):
    global src
    n = src.count(old)
    assert n == 1, ('INVITEHOLD anchor', tag, n)
    src = src.replace(old, new)

# 1. the chip on the picker row
rep("""+ (x.invited ? '<span class="pill priv">Invited</span>' : '') + '</label>';""",
    """+ (x.invited ? '<span class="pill priv">Invited</span>' : '') + (W._gcInvHold ? W._gcInvHold.chip(x, INV.jobId) : '') + '</label>';   /* patch INVITEHOLD */""",
    'picker row')
# 2. the result line
rep("""(+r.mailed < +r.invited ? ' · ' + r.invited + ' invited' : ''))""",
    """(+r.mailed < +r.invited ? ' · ' + r.invited + ' invited' : '') + (+r.queued ? ' · ⏰ ' + r.queued + ' go at 7:00 AM (invites made after 6 PM wait for the morning)' : ''))""",
    'invite result')
# 3. the sign-up link
rep("""    msg.style.color = got ? '#15803d' : '#b91c1c';
    msg.innerHTML = (got ? '✓ Sign-up link ' + got : 'Not sent')""",
    """    msg.style.color = got ? '#15803d' : (j.queued || j.textQueued ? '#b45309' : '#b91c1c');   /* patch INVITEHOLD */
    msg.innerHTML = (got ? '✓ Sign-up link ' + got : (j.queued || j.textQueued ? '⏰ Sign-up link waits for 7:00 AM' : 'Not sent'))""",
    'signup link')
# 4. the 📬 Urgent for subs quiet-hours line
rep("""'<h4>Quiet hours and the daily limit</h4><div class="gcsq-bar">No texts (and no morning digest) from""",
    """'<h4>Quiet hours and the daily limit</h4><div class="gcsq-bar">No texts (and no morning digest; bid-site invites and notices — e-mail too — wait for the morning) from""",
    'urgent tab')

BLOCK = r"""<script id="gc-patch-invitehold">
/* __GC_PATCH_INVITEHOLD__ — owner 12/10: "when i invite people after 6pm on bid site send that invite 7 am the next day not at 10 pm lol"
   (tools/patch_INVITEHOLD.py). An invite made 6 PM – 7 AM Central waits for 7:00 AM (the server: netlify/functions/_lib/subnotify.js, the
   hourly sub-notify-scheduled run at :02). The ✉️ Invite subs picker shows it on the sub's row — "⏰ Sends 7:00 AM" — with "Send now"
   (bid-hub op invitenow; the server checks who may invite and sends it once). Inline, no popups, no timers. Console: _gcInvHold */
(function(W, D){
'use strict';
if (W.__GC_PATCH_INVITEHOLD__) return; W.__GC_PATCH_INVITEHOLD__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} }
/* "7:00 AM" (Central) while it waits; '' once it went (the server clears sendsAt) or when the stamp is hours old */
function when(iso){
  var t = Date.parse(s(iso)); if (!isFinite(t) || t < Date.now() - 3 * 3600e3) return '';
  try { return new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }); } catch (e) { return '7:00 AM'; }
}
function chip(x, jobId){
  var w = when(x && x.sendsAt); if (!w) return '';
  return '<span data-invhold="' + esc(x.email) + '" title="Invites made after 6 PM go at 7:00 AM Central" style="display:inline-flex;align-items:center;gap:4px;margin-left:4px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:12px;font-weight:700;white-space:nowrap">⏰ Sends ' + esc(w)
    + ' <button type="button" data-invhold-now="' + esc(x.email) + '" data-invhold-job="' + esc(jobId) + '" style="border:0;border-radius:999px;background:#15803d;color:#fff;font-weight:700;font-size:11.5px;padding:2px 8px;cursor:pointer">Send now</button></span>';
}
function sendNow(btn){
  var email = btn.getAttribute('data-invhold-now'), jobId = btn.getAttribute('data-invhold-job'), box = btn.parentNode;
  btn.disabled = true; btn.textContent = '…';
  return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'invitenow', jobId: jobId, email: email }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || !j || j.error) throw new Error((j && j.error) || 'It did not go out.'); return j; }); })
    .then(function(j){
      var m = j.mailed || j.texted ? '✉ Sent now' : (j.already ? '✉ Already sent' : '✉ Sent');
      if (box) { box.textContent = m; box.style.background = '#dcfce7'; box.style.color = '#166534'; }
      toast(m + ' — ' + email);
      return j;
    }, function(e){ btn.disabled = false; btn.textContent = 'Send now'; if (box && !box.querySelector('[data-invhold-err]')) box.insertAdjacentHTML('beforeend', '<span data-invhold-err style="color:#b91c1c;font-weight:600"> ' + esc(e.message) + '</span>'); toast(e.message, true); });
}
/* the button sits inside the row's <label>: stop it ticking the checkbox */
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-invhold-now]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); if (!b.disabled) sendNow(b);
}, true);
W._gcInvHold = { chip: chip, when: when, sendNow: sendNow };
})(window, document);
</script>
"""
ANCHOR = '<script id="gc-patch-bidinvite">'
assert src.count(ANCHOR) == 1, ('INVITEHOLD anchor', 'block', src.count(ANCHOR))
src = src.replace(ANCHOR, BLOCK + ANCHOR)
assert src.count(MARK) >= 1
open(P, 'w', encoding='utf-8').write(src)
print('INVITEHOLD: patched')
