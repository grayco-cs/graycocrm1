#!/usr/bin/env python3
"""Idempotent patch REFAUTO (owner 12/24: a referral that hires us "auto credits them"), the CRM page's part. The rules: netlify/functions/_lib/referral.js.
1. Admin → 🎁 Referral program: "Add the credit by itself" On / Ask first.
2. The admins' line "🎁 Credit added by itself: $400 for …" (To-Do) has one button, "Take it back"; the member's History has it too.
A second run prints "already patched". Usage: python3 tools/patch_REFAUTO.py [repo dir]"""
import os, sys
root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
p = os.path.join(root, 'index.html'); t = open(p, encoding='utf-8').read(); MARK = '/* patch REFAUTO */'
if MARK in t: print('REFAUTO: already patched'); sys.exit(0)
PAIRS = [
("      else if (t.kind === 'portal_signup_match' && t.signupId)",
 "      else if (t.kind === 'ref_autocredit' && t.ledgerId) o.act = { l: 'Take it back', f: function(){ if (W._gcRef && W._gcRef.takeBack) W._gcRef.takeBack(s(t.ledgerId), function(){ storeDone(n, id, true); dirty = true; }); } };   /* patch REFAUTO */\n"
 "      else if (t.kind === 'portal_signup_match' && t.signupId)"),
("gift_void: 'Gift code cancelled (back)', adjust:", "gift_void: 'Gift code cancelled (back)', takeback: 'Credit taken back', adjust:"),
("The CRM proposes the credit on ✅ Approvals; nothing changes until an admin approves it.", "The credit goes on by itself when everything is certain (the friend\\'s own job, one referrer, the contract amount and a real payment on file); anything else waits on ✅ Approvals with the reason."),
("    + '<label>Website address for members\\' links</label>",
 "    + '<label>Add the credit by itself</label><select data-ra=\"auto\"><option value=\"on\"' + (st.auto !== 'ask' ? ' selected' : '') + '>On — admins see one line, with \"Take it back\"</option><option value=\"ask\"' + (st.auto === 'ask' ? ' selected' : '') + '>Ask first — every credit waits on ✅ Approvals</option></select>'\n"
 "    + '<label>Website address for members\\' links</label>"),
("W._gcRef = { fillMkt: fillMkt,",
 "function takeBack(id, done){ return api('?act=takeback', { ledgerId: id }).then(function(j){ toast(j.message || 'Taken back.'); if (done) done(); load(true); }, function(e){ toast(e.message, true); }); }\n"
 "W._gcRef = { takeBack: takeBack, fillMkt: fillMkt,"),
("  if (a === 'use-member') {", "  if (a === 'takeback') { takeBack(id); return; }\n  if (a === 'use-member') {"),
("{ tiers: tiers, trigger: v('trigger'),", "{ tiers: tiers, auto: v('auto'), trigger: v('trigger'),"),
("toast('Checked: ' + (j.proposed || 0)", "toast('Checked: ' + (j.credited ? j.credited + ' added by itself, ' : '') + (j.proposed || 0)"),
("+ money(Math.abs(num(e.amount))) + '</td><td>' + esc(e.by) + '</td></tr>'; }).join('') : '<tr><td colspan=\"4\" class=\"gmt-muted\">Nothing yet.",
 "+ money(Math.abs(num(e.amount))) + '</td><td>' + esc(e.by) + (d.admin && e.type === 'earn' && !arr(d.ledger).some(function(x){ return x.type === 'takeback' && x.takes === e.id; }) ? ' <button class=\"gmt-btn o\" data-gref=\"takeback\" data-id=\"' + esc(e.id) + '\">Take it back</button>' : '') + '</td></tr>'; }).join('') : '<tr><td colspan=\"4\" class=\"gmt-muted\">Nothing yet."),
]
for a, b in PAIRS:
    assert t.count(a) == 1, ('REFAUTO anchor count != 1', t.count(a), a[:90]); t = t.replace(a, b)
t = t.replace('var AD = { st: null, err: \'\', box: null };', 'var AD = { st: null, err: \'\', box: null };   ' + MARK, 1); assert MARK in t
open(p, 'w', encoding='utf-8').write(t); print('REFAUTO: patched index.html')
