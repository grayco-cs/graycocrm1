#!/usr/bin/env python3
"""patch CLAIMBOX (owner 12/24: claims@ is the one front door): the claims mail page shows every e-mail and every answer, a claim has one conversation with the box to
answer under it (claimbox-ui.js). Needs patches CLAIMSMAIL, XACTIN, XACTCMP. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
if 'patch XACTCMP' not in t: sys.exit('CLAIMBOX: run tools/patch_XACTCMP.py first')
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('CLAIMBOX: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
once("""  if (it.kind === 'estimate') { var e = arr(c.estimates).find(""", """  if (it.kind === 'reply') ev.reply = { subject: s(it.subject), mid: s(it.mid), files: arr(it.files).map(function(f){ return { name: f.name, ref: f.ref }; }) };   /* patch CLAIMBOX */
  if (it.kind === 'estimate') { var e = arr(c.estimates).find(""", 'payloadFor')
once("""EXT_VIEW.mailmatch = function(A){
  var l = toMatch(),""", """EXT_VIEW.mailmatch = function(A, only){
  if (window._gcClaimBox && !only) return '<div class="gcbb-hd in"><button class="gcbb-back" data-a="board" aria-label="Back">‹</button><span class="gcbb-brand"><img src="' + LOGO_WHITE + '" alt="GrayCo Construction Services"><b>INSURANCE</b></span><span class="gcbb-ttl"><b>Claims mail</b><span>Every e-mail to claims@ and our answers</span></span>' + (A.opts.onClose ? '<button class="gcbb-btn dk sm" data-a="close" aria-label="Close">✕</button>' : '') + '</div><div class="gcbb-main">' + (A.S.err ? '<div class="gcbb-err" role="alert">' + esc(A.S.err) + '</div>' : '') + window._gcClaimBox.page(A, function(){ var h = EXT_VIEW.mailmatch(A, true), k = h.indexOf('<div class="gcbb-main">') + 23; return h.slice(k, h.lastIndexOf('</div>')); }) + '</div>';   /* patch CLAIMBOX */
  var l = toMatch(),""", 'the page')
once("""    (function(){ var j = mailJunk(); return j.length ?""", """    (function(){ if (only) return ''; var j = mailJunk(); return j.length ?""", 'junk')
once("""'<div class="gcbb-empty">Every e-mail found its claim. 🎉</div>') +""", """'<div class="gcbb-empty">Every e-mail found its claim.</div>') +""", 'the empty page')
once("""      '<select class="gcbb-in" style="width:auto;min-width:200px" data-a="mailputsel\"""", """      (window._gcClaimBox && arr(x.files).some(function(f){ return f.ref && (f.kind === 'xactimate' || f.kind === 'esx'); }) ? '<button class="gcbb-btn pri" data-a="cbxmake" data-v="' + esc(x.id) + '">Make the claim from this estimate</button>' : '') +   /* patch CLAIMBOX */
      '<select class="gcbb-in" style="width:auto;min-width:200px" data-a="mailputsel\"""", 'the estimate button')
once("""  return '<div class="gcbb-panel"><h3>👥 People on this claim</h3>'""", """  var box = ''; try { if (W._gcClaimBox) { box = W._gcClaimBox.convo(A, c); mails = null; } } catch (e) { warn(e); box = ''; }   /* patch CLAIMBOX: one conversation, answered here */
  return box + '<div class="gcbb-panel"><h3>👥 People on this claim</h3>'""", 'mailTab')
once("""    '<div class="gcbb-panel"><h3>📨 E-mails on this job' +""", """    (box ? '' : '<div class="gcbb-panel"><h3>📨 E-mails on this job' +""", 'the job mails')
once("""data-a="i3comms" style="margin-top:8px">Open full 💬 history</button>' : '') + '</div>';""", """data-a="i3comms" style="margin-top:8px">Open full 💬 history</button>' : '') + '</div>');""", 'the job mails end')
once("""(function(){ var m = 0; try { m = W._gcClaims.inbox.toMatch().length; } catch (e) {} return m ? '<button""", """(function(){ var m = 0; try { m = W._gcClaims.inbox.toMatch().length; } catch (e) {} if (!m && W._gcClaimBox) { var u = W._gcClaimBox.count().unread; return '<button class="ins4-btn ins4b-big" data-a="mailmatch" data-ins4b="mail" style="width:100%;justify-content:flex-start;text-align:left;margin:0 0 10px">Claims mail' + (u ? ' (' + u + ' new)' : '') + '</button>'; } /* patch CLAIMBOX */ return m ? '<button""", 'the list button')
once("""<script src="xactcmp-ui.js" defer></script>""", """<script src="xactcmp-ui.js" defer></script><script src="claimbox-ui.js" defer></script>""", 'the script tag')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('CLAIMBOX patched (%d)' % n if n else 'CLAIMBOX already patched')
