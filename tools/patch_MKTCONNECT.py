#!/usr/bin/env python3
"""patch MKTCONNECT (owner 12/25: "I need to make sure my auto marketing is on"; "Make sure I can connect my Facebook Gmail YouTube etc very easily
in my CRM so I can do marketing, see emails, pull up YouTube videos and see our YouTube"). index.html: the block tools/mktconn_block.js word for word
(front-page card, YouTube, Ready to post, Connect) and the page's copy of the auto-marketing rule (server: netlify/functions/_lib/mkt.js autoCfg /
planOn). Idempotent: a second run says "already patched"; a changed block replaces the old one. Run tools/patch_AUTOREGSYNC.py too.
Usage: python3 tools/patch_MKTCONNECT.py [index.html]"""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(R, 'index.html')
def rd(f): return open(f, encoding='utf-8', newline='').read()
def ed(t, a, b, what):
    if b in t: return t
    if t.count(a) != 1: sys.exit('MKTCONNECT: %s: expected once, found %d' % (what, t.count(a)))
    return t.replace(a, b)
t = t0 = rd(P)
# the rule: on unless a person switched it off; the customer e-mail and the door-hanger lists only when an admin ticked them
t = ed(t, "function autoCfg(){ var a = cfg().autopilot || {}; return { on: a.on === true,", "function autoCfg(){ var a = cfg().autopilot || {}, tick = function(k){ return !!(a.ticked && a.ticked[k] && a.ticked[k].on === true); }; return { on: !(a.on === false && !!s(a.onAt)),   /* patch MKTCONNECT: same rule as _lib/mkt.js */", 'autoCfg')
t = ed(t, "times: arr(a.times).length ? arr(a.times) : C.DEFAULT_TIMES, monthlyEmail: a.monthlyEmail !== false, neighbor: a.neighbor !== false,", "times: arr(a.times).length ? arr(a.times) : C.DEFAULT_TIMES, monthlyEmail: tick('monthlyEmail'), neighbor: tick('neighbor'),", 'autoCfg ticks')
t = ed(t, "function setAuto(patch){ setCfg({ autopilot: Object.assign({}, cfg().autopilot || {}, autoCfg(), patch) }); }", "function setAuto(patch){ setCfg({ autopilot: Object.assign({}, cfg().autopilot || {}, patch) }); }   /* patch MKTCONNECT: only what a person changed is kept */", 'setAuto')
t = ed(t, "ACT['ap-opt'] = function(t){ var p = {}; p[t.getAttribute('data-k')] = t.checked; setAuto(p); };", "ACT['ap-opt'] = function(t){ var p = {}, k = t.getAttribute('data-k'); if (!isAdmin()) return; if (k === 'monthlyEmail' || k === 'neighbor') { p.ticked = Object.assign({}, (cfg().autopilot || {}).ticked || {}); p.ticked[k] = { on: t.checked, by: myName(), at: nowIso() }; } else p[k] = t.checked; setAuto(p); };   /* patch MKTCONNECT */", 'ap-opt')
t = ed(t, "toast(on ? 'Autopilot is ON — drafts arrive in Approvals.' : 'Autopilot is off.'); draw(); };", "toast(on ? 'Auto marketing is on. The posts wait on Approvals.' : 'Auto marketing is off.'); draw(); };", 'toast')
t = ed(t, "<h2>🤖 Marketing Autopilot — ' + (A.on", "<h2>🤖 Auto marketing: ' + (A.on", 'title')
a = t.find("'<div>You don’t need to know marketing. Every week the CRM drafts"); 
if a >= 0:
    z = t.index("</div>' +", a) + len("</div>' +")
    t = t[:a] + "'<div>Every Sunday the CRM makes next week’s <b>three posts</b> (a finished job, a tip, or a thank-you after a 5-star review; also for Google Business). You get <b>one card</b> for the week on <b>Approvals</b>. Nothing goes out until someone approves it. The customer e-mail and the door-hanger lists are made only when you tick them below.</div>' +" + t[z:]
t = ed(t, "(A.on ? 'Turn Autopilot off' : '▶ Turn Autopilot on')", "(A.on ? 'Turn auto marketing off' : 'Turn auto marketing on')", 'button')
t = ed(t, "'<div class=\"gmt-muted\" style=\"margin-top:6px\">Owner 1 or Owner 2 turn it on.</div>')", "'<div class=\"gmt-muted\" style=\"margin-top:6px\">An admin turns it on or off.</div>')", 'who')
t = ed(t, "['reviewThanks', 'Thank-you post after each new 5-star Google review'], ['gbpWeekly', 'Weekly Google Business post']]", "['reviewThanks', 'Thank-you post after a new 5-star review'], ['gbpWeekly', 'Google Business post every week']]", 'labels')
t = ed(t, "[['monthlyEmail', 'Monthly seasonal e-mail (+ anniversary home reports)'], ['neighbor', 'Door-hanger list after each finished job'],", "[['monthlyEmail', 'Monthly e-mail to customers'], ['neighbor', 'Door-hanger list after each finished job'],", 'labels 2')
t = ed(t, "  var st = STATE.st, c = cfg(), sp = c.socPlan || {}, w = curWeek(), h = '';\n", "  var st = STATE.st, c = cfg(), sp = { on: c.socPlan && c.socPlan.on === false && c.socPlan.atSet ? false : !!(!(c.autopilot && c.autopilot.on === false && c.autopilot.onAt) || (c.socPlan && c.socPlan.on === true)) }, w = curWeek(), h = '';   /* patch MKTCONNECT: on by default (planOn in _lib/mkt.js) */\n", 'week plan')
# with the week plan on, "posts per week" and the times are the plan's: not shown twice
L1 = "'<label>Posts per week</label><select data-ch=\"ap-ppw\"'"; L2 = "'<label>Networks</label>'"; L3 = "'<label>Best posting times (Central)</label>' + A.times.map("
if '(PLAN ? ' not in t:
    i = t.index(L1); j = t.index("</select>' +", i) + len("</select>'"); t = t[:i] + '(PLAN ? \'\' : ' + t[i:j] + ')' + t[j:]
    i = t.index(L3); j = t.index("}).join('') +\n", i) + len("}).join('')"); t = t[:i] + '(PLAN ? \'\' : ' + t[i:j] + ')' + t[j:]
t = ed(t, "  var A = autoCfg(), x = monthSummary(), adm = isAdmin();\n", "  var A = autoCfg(), x = monthSummary(), adm = isAdmin(), sp0 = cfg().socPlan || {}, PLAN = !(sp0.on === false && sp0.atSet);\n", 'plan flag')
G = "{ id: 'gs_autopilot', t: 'Auto marketing', how: 'It is on. The CRM makes the posts. You approve them on your phone.', sec: 'autopilot' }"
t = ed(t, "{ id: 'gs_autopilot', t: 'Turn on Autopilot', how: 'Marketing → Autopilot → On. The CRM drafts the posts and e-mails; you just approve them on your phone.', sec: 'autopilot' }", G, 'getting started')
t = ed(t, "l: 'Media library', sec: 'media', also: [] },", "l: 'Media library', sec: 'media', also: ['youtube'] },", 'his tabs')
BLOCKS = [('gc-patch-mktconn', 'tools/mktconn_block.js')]
# part B: the Connect page and everybody's own Google card
if os.path.exists(os.path.join(R, 'tools/mktconn_connect.js')):
    BLOCKS.append(('gc-patch-mktlink', 'tools/mktconn_connect.js'))
    t = ed(t, "sec: 'logins', also: [] }", "sec: 'logins', also: ['connect'] }", 'his Connect tab')
    t = ed(t, "/* patch FBLINK: one key links Facebook and Instagram */\n", "/* patch FBLINK: one key links Facebook and Instagram */\nW._gcSocConn = { one: fbLink, steps: steps, msg: function(){ return FBL.msg; } };   /* patch MKTCONNECT: shown under Connect, First time only */\n", 'one key')
    t = ed(t, "{ id: 'gs_connect', t: 'Connect them to the CRM (docs/SOCIAL-SETUP.md)', how: 'Follow docs/SOCIAL-SETUP.md step by step — or ask whoever set up Netlify to paste the keys. The status lights in Social turn green when it works.', sec: 'social' }", "{ id: 'gs_connect', t: 'Connect them to the CRM', how: 'Press Connect next to each one. Green means it works.', sec: 'connect' }", 'getting started, connect')
    i = t.find("  return '<div class=\"gmt-card\" data-gmt=\"social-setup\" style=")
    if i >= 0:   # a page of developer steps -> one button
        j = t.index("</b>. Keys go in Netlify only — never in an e-mail, a text or the CRM.</div></div>';", i); j = t.index("\n", j)
        t = t[:i] + "  return '<div class=\"gmt-card\" data-gmt=\"social-setup\"><h2>Facebook, Instagram and Google are not connected</h2><p>Until then an approved post waits with a “Copy + open” button.</p>' + (full() ? '<button class=\"gmt-btn\" data-a=\"go\" data-sec=\"connect\">Connect</button>' : '') + '</div>';   /* patch MKTCONNECT */" + t[j:]
for bid, f in BLOCKS:
    blk = rd(os.path.join(R, f)).strip('\n'); m = re.search('<script id="' + bid + '">.*?</script>', t, re.S)
    if m: t = t[:m.start()] + blk + t[m.end():]
    else: t = ed(t, '<script id="gc-patch-enviro">', blk + '\n<script id="gc-patch-enviro">', 'block ' + bid)
if t == t0: print('already patched')
else: open(P + '.new', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.new', P); print('ok')
