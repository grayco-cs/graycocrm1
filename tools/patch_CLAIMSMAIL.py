#!/usr/bin/env python3
"""patch CLAIMSMAIL (owner 12/24: no e-mail to claims@ is ever lost): the claims mail list shows who wrote it ("New sender", "Sender not
confirmed", "Still loading"), an admin lets a new sender in with one tap, automatic replies and held mail are listed under Junk. Idempotent."""
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what):
    global t, n
    if b in t or 'patch CLAIMBOX' in t: return   # CLAIMBOX comes after this one and changes some of its lines
    if t.count(a) != 1: sys.exit('CLAIMSMAIL: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
once("""function toMatch(){ return inboxItems().filter(function(x){ return x.status === 'to-match'; })""", """function toMatch(){ return inboxItems().filter(function(x){ return (x.status === 'to-match' || x.status === 'loading') && !MAIL_LET[x.id]; })""", 'toMatch')
once("""var INB_BUSY = false;
function processInbox(){""", """var MAIL_LET = {};   /* patch CLAIMSMAIL: let in or put away on this computer a moment ago; the server's copy follows */
function mailAdmin(){ try { if (window.__GC_AUTH__ && window.__GC_AUTH__.isAdmin && window.__GC_AUTH__.isAdmin()) return true; } catch (e) {} return isOwnerUser(); }
function mailTag(x){ var l = x.status === 'loading' ? 'Still loading' : s(x.sender && x.sender.label); return l ? '<span class="gcbb-tag ' + (/not confirmed|not the adjuster/i.test(l) ? 'bad' : 'warn') + '" data-mailtag="1">' + esc(l) + '</span>' : ''; }
function mailFiles(x){
  var f = arr(x.files), k = arr(x.skipped);
  return (f.length ? ' · 📎 ' + esc(f.map(function(y){ return y.name; }).join(', ')) + (f.some(function(y){ return y.held; }) ? ' (not opened)' : '') : '') + (k.length ? ' · not kept: ' + esc(k.map(function(y){ return y.name + ' (' + y.why + ')'; }).join(', ')) : '');
}
function mailJunk(){ return inboxItems().filter(function(x){ return x.status === 'auto' || x.status === 'held' || x.status === 'ignored'; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); }
function mailGuard(A, id, op){
  var x = IB.map[id], q = x && x.sender && x.sender.qid; if (!q) return Promise.reject(new Error('This e-mail is not waiting any more.'));
  return window.fetch('/.netlify/functions/mailguard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: op, id: q }) }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if ((!r.ok || j.ok === false) && !/already handled/i.test(s(j.error))) throw new Error(s(j.error) || 'That did not work. Try again.'); MAIL_LET[id] = 1; return op === 'approve' ? null : markInbox(x, { status: 'ignored', ignoredBy: myName(), ignoredAt: nowIso() }); }); });
}
var INB_BUSY = false;
function processInbox(){""", 'processInbox')
A0 = """(l.length ? l.map(function(x){ return '<div class="gcbb-panel gcbb-mail" data-mail="' + esc(x.id) + '"><div class="gcbb-bar"><b style="flex:1;min-width:200px">' + esc(x.subject || '(no subject)') + '</b><span class="gcbb-tag">'"""
once(A0, """(l.length ? l.map(function(x){ var hold = x.status === 'loading' || !!(x.sender && x.sender.hold); return '<div class="gcbb-panel gcbb-mail" data-mail="' + esc(x.id) + '"><div class="gcbb-bar"><b style="flex:1;min-width:200px">' + esc(x.subject || '(no subject)') + '</b>' + mailTag(x) + '<span class="gcbb-tag">'""", 'the row')
once("""(x.from || {}).email) + (arr(x.files).length ? ' · 📎 ' + esc(x.files.map(function(f){ return f.name; }).join(', ')) : '') + '</div><div class="txt">' + esc(s(x.text).slice(0, 500)) + '</div>' +
      '<p class="m">Best guess: '""", """(x.from || {}).email) + mailFiles(x) + '</div><div class="txt">' + esc(s(x.text).slice(0, 500)) + '</div>' +
      (hold ? (x.status === 'loading' ? '' : '<p class="m">' + (/not confirmed/i.test(s(x.sender.label)) ? 'The CRM has not met this sender and the mail check could not prove who it is. The files stay closed until the sender is let in.' : 'The CRM has not met this sender. The files stay closed until the sender is let in.') + '</p><div class="gcbb-bar">' + (!x.sender.qid ? '' : mailAdmin() ? '<button class="gcbb-btn pri" data-a="mailin" data-v="' + esc(x.id) + '">Let it in</button><button class="gcbb-btn" data-a="mailjunk" data-v="' + esc(x.id) + '">Junk</button>' : '<span class="m">An admin lets a new sender in.</span>') + '</div>') + '</div>' : '') + (hold ? '' : (/not confirmed/i.test(s(x.sender && x.sender.label)) ? '<p class="m">The mail check could not prove this sender. Make sure it is really the adjuster before you put it on the claim; amounts in it change nothing by themselves.</p>' : '') +
      '<p class="m">Best guess: '""", 'the buttons')
once("""data-a="mailno" data-v="' + esc(x.id) + '">Not claim mail</button></div></div>'; }).join('') : '<div class="gcbb-empty">Every e-mail found its claim. 🎉</div>') + '</div>';""", """data-a="mailno" data-v="' + esc(x.id) + '">Not claim mail</button></div></div>'); }).join('') : '<div class="gcbb-empty">Every e-mail found its claim. 🎉</div>') +
    (function(){ var j = mailJunk(); return j.length ? '<details class="gcbb-panel" data-mailjunk="1"><summary style="cursor:pointer;font-weight:700">Junk and automatic replies (' + j.length + ')</summary>' + j.slice(0, 200).map(function(x){ return '<div class="m" style="padding:8px 0;border-top:1px solid #e5e7eb"><b>' + esc(x.subject || '(no subject)') + '</b><br>' + esc((x.from || {}).email) + ' · ' + esc(when(x.at)) + ' · ' + esc(x.status === 'auto' ? 'automatic reply' : x.status === 'held' ? s(x.sender && x.sender.label) : 'put away' + (x.ignoredBy ? ' by ' + x.ignoredBy : '')) + (s(x.text) ? '<details><summary style="cursor:pointer">Read it</summary><div class="txt">' + esc(s(x.text).slice(0, 4000)) + '</div></details>' : '') + (x.status === 'held' && x.sender && x.sender.qid && mailAdmin() ? ' <button class="gcbb-btn sm" data-a="mailin" data-v="' + esc(x.id) + '">Let it in</button>' : x.status === 'ignored' && !(x.sender && x.sender.hold) ? ' <button class="gcbb-btn sm" data-a="mailback" data-v="' + esc(x.id) + '">Put back</button>' : '') + '</div>'; }).join('') + '</details>' : ''; })() + '</div>';""", 'the end of the list')
once("""EXT_ACT.mailno = function(A, v){""", """EXT_ACT.mailin = function(A, v){ return mailGuard(A, v, 'approve').then(function(){ A.toast('Let in. It shows on its claim or as a new lead in a minute.'); A.render(true); }, A.fail); };   /* patch CLAIMSMAIL */
EXT_ACT.mailjunk = function(A, v){ return mailGuard(A, v, 'archive').then(function(){ A.render(true); }, A.fail); };
EXT_ACT.mailback = function(A, v){ return markInbox(IB.map[v], { status: 'to-match' }).then(function(){ A.render(true); }, A.fail); };
EXT_ACT.mailno = function(A, v){""", 'the actions')
once("try { if (typeof window._gcX12ClaimUpdates === 'function') { var x12c = x.match && claim(x.match.claimId)", "try { if (!(x.sender && x.sender.label) && typeof window._gcX12ClaimUpdates === 'function') { /* patch CLAIMSMAIL: only a proven adjuster changes the claim's facts */ var x12c = x.match && claim(x.match.claimId)", 'the facts')
once("""    (leads.length ? '<div class="ins4-sec ins4b-leads" data-ins4b="leads">""", """    (function(){ var m = 0; try { m = W._gcClaims.inbox.toMatch().length; } catch (e) {} return m ? '<button class="ins4-btn ins4b-big" data-a="mailmatch" data-ins4b="mail" style="width:100%;justify-content:flex-start;text-align:left;margin:0 0 10px;border-color:#b45309;color:#92400e">📥 ' + m + ' claims e-mail' + (m === 1 ? '' : 's') + ' to look at</button>' : ''; })() +   /* patch CLAIMSMAIL: the list opens first, and it never said that e-mails wait */
    (leads.length ? '<div class="ins4-sec ins4b-leads" data-ins4b="leads">""", 'the list')
once("clearInterval(iv); openOverlay(); }, 500); }", """clearInterval(iv); mailLink(); }, 500); }""", 'the notice link')
once("""function openOverlay(o){
  o = o || {}; ensureCss(); closeOverlay();""", """/* patch CLAIMSMAIL: a notice opens the e-mail it is about: ?app=claims&mail=<id> (still to look at) · &claim=<id>&mail=<id> (on the claim) */
function mailLink(){
  var q = new URLSearchParams(location.search), id = s(q.get('mail')).replace(/[^\\w.@|-]/g, '').slice(0, 120), cid = s(q.get('claim')).replace(/[^\\w.@|-]/g, '').slice(0, 120), o = openOverlay(), t = 0; if (!id && !cid) return;
  var iv = every(function(){
    t++; if (OV !== o || t > 60) return clearInterval(iv);
    if (cid) { if (!claim(cid)) return; clearInterval(iv); o.S.screen = 'claim'; o.S.claimId = cid; o.S.tab = 'notes'; o.S.easy = false; o.render(true); }
    else { var x = IB.map[id]; if (!x) return; clearInterval(iv); if (x.status === 'matched' || x.status === 'applied') { o.S.screen = 'claim'; o.S.claimId = s(x.match && x.match.claimId); o.S.tab = 'notes'; o.S.easy = false; } else o.S.screen = 'mailmatch'; o.render(true); }
    var k = 0, seen = false, mark = every(function(){   /* the page may repaint when the cloud's copy lands: the mark stays for a few seconds */
      k++; if (OV !== o || k > 24) return clearInterval(mark);
      var e = o.root.querySelector(cid ? '[data-note="N-' + id + '"]' : '[data-mail="' + id + '"]'); if (!e || e.style.outline) return;
      e.style.outline = '3px solid #c9971c'; if (!seen) { seen = true; e.scrollIntoView({ block: 'center' }); }
    }, 400);
  }, 500);
}
function openOverlay(o){
  o = o || {}; ensureCss(); closeOverlay();""", 'mailLink')
if n: open(P, 'w', encoding='utf-8', newline='').write(t); print('CLAIMSMAIL patched (%d)' % n)
else: print('CLAIMSMAIL already patched')
