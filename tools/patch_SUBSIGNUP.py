#!/usr/bin/env python3
"""Idempotent patch SUBSIGNUP (owner 12/15: "invite to bid site didnt work" + "need to auto email no approval for that" +
"tell them to sign up for the portal.grayco-cs.com not bids").

Leads → 🤝 Subs & suppliers: the "📨 Invite to bid site" mailto: link did nothing on a PC with no mail app. Now, for an item WITH an
e-mail, "📨 Invite to portal" is a button that asks the server (salesblock.js ?act=invite) to e-mail the portal sign-up invite from
portal@grayco-cs.com (_lib/subsignup.js — never the staff member's own mailbox); it says "📨 Invited <date>" once sent (a new sub is
invited automatically by the server). The sms: link stays only when there is no e-mail, and points to portal.grayco-cs.com.
Usage: python3 tools/patch_SUBSIGNUP.py [index.html]"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch SUBSIGNUP:'
if MARK in t:
    print('SUBSIGNUP: already patched'); sys.exit(0)

def once(old, new):
    global t
    n = t.count(old)
    assert n == 1, ('SUBSIGNUP anchor count != 1', n, old[:90])
    t = t.replace(old, new)

once("""var BIDSITE = 'https://bids.grayco-cs.com/';
function inviteHref(x){
  var msg = 'Hi' + (x.name ? ' ' + s(x.name).split(/\\s+/)[0] : '') + ', thanks for reaching out to GrayCo Construction Services. Please sign up on our bid site so we can invite you to bid on upcoming jobs: ' + BIDSITE;
  if (x.email) return 'mailto:' + encodeURIComponent(x.email) + '?subject=' + encodeURIComponent('GrayCo bid site — sign up to get bid invitations') + '&body=' + encodeURIComponent(msg);
  if (d10(x.phone).length === 10) return 'sms:+1' + d10(x.phone) + '?&body=' + encodeURIComponent(msg);
  return '';
}
function subBtns(x){
  var h = inviteHref(x);
  return (h ? '<a class="gcsb-btn go" style="text-decoration:none;display:inline-block" href="' + esc(h) + '" target="_blank" rel="noopener">📨 Invite to bid site</a>' : '')
""", """/* patch SUBSIGNUP (owner 12/15): sign up on portal.grayco-cs.com (not bids). An item with an e-mail → the server e-mails the invite from
   portal@grayco-cs.com (salesblock ?act=invite; never a staff mailbox / mailto:); a new sub is invited automatically. No e-mail → a text. */
var BIDSITE = 'https://portal.grayco-cs.com/?signup=sub';
function inviteHref(x){
  var msg = 'Hi' + (x.name ? ' ' + s(x.name).split(/\\s+/)[0] : '') + ', thanks for reaching out to GrayCo Construction Services. Please sign up on the GrayCo portal so we can invite you to bid on upcoming jobs: ' + BIDSITE;
  if (x.email) return '';
  if (d10(x.phone).length === 10) return 'sms:+1' + d10(x.phone) + '?&body=' + encodeURIComponent(msg);
  return '';
}
function subBtns(x){
  var h = inviteHref(x);
  return (x.email ? (x.invitedAt ? '<span class="gcsb-chip" title="Portal sign-up invite e-mailed' + (x.invitedBy ? ' by ' + esc(x.invitedBy) : '') + '">📨 Invited ' + esc(when(x.invitedAt)) + '</span>'
      : '<button type="button" class="gcsb-btn go" data-a="invite" data-gcsb-invite="' + esc(x.id) + '">📨 Invite to portal</button>')
    : h ? '<a class="gcsb-btn go" style="text-decoration:none;display:inline-block" href="' + esc(h) + '" target="_blank" rel="noopener">📨 Invite to portal</a>' : '')
""")

once("""    else if (a === 'dismiss') j('?act=dismiss', { id: id }).then(function(o){ done(o, 'Dismissed.'); });
  });
  load(ov);""", """    else if (a === 'dismiss') j('?act=dismiss', { id: id }).then(function(o){ done(o, 'Dismissed.'); });
    else if (a === 'invite') j('?act=invite', { id: id }).then(function(o){   /* patch SUBSIGNUP: the server e-mails it (from portal@) */
      b.disabled = false; o = o || {};
      if (o.sent) { toast('📨 Sign-up invite sent to ' + s(o.email || x.email)); load(ov); }
      else if (o.already) { toast('Already invited' + (o.at ? ' ' + when(o.at) : '')); load(ov); }
      else if (o.hasAccount) toast('They already have a GrayCo portal account');
      else toast(s(o.error) || 'Not sent.', true);
    });
  });
  load(ov);""")

open(p, 'w', encoding='utf-8').write(t)
print('SUBSIGNUP: patched')
