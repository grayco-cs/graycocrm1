#!/usr/bin/env python3
"""patch LEADSTEP — leads from public bid sites and from phone calls (owner 12/25: "I should be getting a lot more leads in").

  python3 tools/patch_LEADSTEP.py [index.html]

  1. window.__GC_LDI_SOURCES__ (the CRM's own copy of the site list, used when the server does not answer and by the "Watched boards"
     card) is made from netlify/functions/bid-watch.js: the same sites, the same addresses. It had 9 of the sites, several at old
     addresses. When a site changes in bid-watch.js: run this again with --list (only the list is written again).
  2. "Watched boards": ⚠️ only on a site that gave no answer; "no open bids right now" and "no change since the last look" are not faults.
     (word-for-word copy: tools/leadscon_tail.js)
  3. 📞 Log a phone call lead: while the phone number or the address is typed, the jobs and leads already in the CRM with the same phone or
     address are named under it (the same rules as "⚠ Already in the CRM" on the lead page). A hint only: saving works as before. The
     Marketing Manager reads no names, only "may already be in the CRM. Ask the office." (word-for-word copy: tools/mktoffice_block.html)
A second run prints "already patched".
"""
import os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..'))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
ipath = args[0] if args else os.path.join(ROOT, 'index.html')
src = open(ipath, encoding='utf-8').read(); was = src
MARK = '/* patch LEADSTEP */'
JS = r'''const B = require(process.argv[1]), q = x => "'" + String(x).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\s*\n\s*/g, ' ') + "'";
const auto = B.SOURCES.filter(x => x.auto).map(x => "  { id: " + q(x.id) + ", auto: true, name: " + q(x.name) + ", url: " + q(x.html || x.url) + " }");
/* invitation sites the scanner itself does not list */
const inv = [['bc', 'BuildingConnected', 'Profile → Notifications: invitations and addenda by e-mail to leads@grayco-cs.com (or add leads@ as a team member e-mail). Optional API: see docs/LEAD-INBOX.md.'],
  ['ph', 'PlanHub', 'Profile → notification settings: project invitations / new projects in your trades and area by e-mail to leads@grayco-cs.com.'],
  ['ab', 'A&B Planroom (aandbplanroom.com)', 'Sign in → your profile / notification settings: new-project and addendum e-mails to leads@grayco-cs.com.']]
  .filter(x => !B.SOURCES.some(y => y.id === x[0])).map(x => "  { id: " + q(x[0]) + ", auto: false, name: " + q(x[1]) + ", how: " + q(x[2]) + " }");
const mail = B.SOURCES.filter(x => !x.auto && !x.local).map(x => "  { id: " + q(x.id) + ", auto: false, name: " + q(x.name) + ", how: " + q(x.how || '') + " }");
console.log(auto.concat(inv, mail).join(',\n'));'''


def rep(t, old, new):
    assert t.count(old) == 1, 'anchor found %d times: %s' % (t.count(old), old[:90])
    return t.replace(old, new)


def sources(t):
    env = {k: v for k, v in os.environ.items() if k != 'NODE_OPTIONS'}
    rows = subprocess.run(['node', '-e', JS, os.path.join(ROOT, 'netlify/functions/bid-watch.js')], capture_output=True, text=True, check=True, env=env).stdout.rstrip('\n')
    a = t.index('window.__GC_LDI_SOURCES__ = ['); b = t.index('\n];', a)
    return t[:a] + 'window.__GC_LDI_SOURCES__ = [   ' + MARK + '\n' + rows + t[b:]


BOARD_OLD = "w.off ? 'switched off' : (w.why ? '⚠️ ' + esc(w.why) : esc(w.parsed || 0) + ' read · ' + esc(w.matched || 0) + ' matched · ' + esc(w.added || 0) + ' new')"
BOARD_NEW = "w.off ? 'switched off' : (w.why && w.ok !== true ? '⚠️ ' + esc(w.why) : w.why ? esc(w.why) : esc(w.parsed || 0) + ' read · ' + esc(w.matched || 0) + ' matched · ' + esc(w.added || 0) + ' new')" + MARK

HINT = """/* patch LEADSTEP: is this caller in the CRM already? The same rules as "Already in the CRM" on the lead page (LEADSRC2 matchesFor); a hint only */
function callKnown(phone, address, name){
  try {
    var p = d10(phone).length === 10 ? tidy(phone) : '', a = /\\d+\\s+\\S{2,}/.test(s(address)) ? s(address) : ''; if (!p && !a) return '';
    if (!W._gcLeadSrc2 || !W._gcLeadSrc2.matchesFor) return '';
    var done = function(r){ return /complet|closed|paid|done/i.test(s(r.status)); };
    var M = arr(W._gcLeadSrc2.matchesFor({ id: '__call__', phone: p, address: a, name: s(name) })).sort(function(x, y){ return (x.kind === 'job' && !done(x.rec) ? 0 : 1) - (y.kind === 'job' && !done(y.rec) ? 0 : 1); });
    if (!M.length) return '';
    if (isMM()) return '⚠ This caller may already be in the CRM. Ask the office.';
    var one = function(x){ var r = x.rec, po = s(r.autoPO || r.po); return (x.kind === 'job' ? (done(r) ? 'finished job ' : 'open job ') + (po ? po + ' ' : '') : 'lead ') + '<b>' + esc(s(r.name) || s(r.client) || po || 'no name') + '</b>' + (s(r.pm) ? ' (PM ' + esc(r.pm) + ')' : ''); };
    return '⚠ Already in the CRM: ' + M.slice(0, 3).map(one).join(' · ') + (M.length > 3 ? ' and ' + (M.length - 3) + ' more' : '') + '. Is this call about that? You can still save a new lead.';
  } catch (e) { return ''; }
}
"""
FORM = [
    ("function openForm(pre){\n  if (!canLog()) { toast('Logging a phone call lead", HINT + "function openForm(pre){\n  if (!canLog()) { toast('Logging a phone call lead"),
    ("""value="' + esc(tidy(pre.phone)) + '"></label></div>'\n""", """value="' + esc(tidy(pre.phone)) + '"></label></div>'\n    + '<div data-cl-known role="status" hidden style="margin:6px 0;padding:7px 10px;border-radius:8px;background:#fef9c3;border:1px solid #facc15;color:#1f2937"></div>'   """ + MARK + "\n"),
    ("  ov.addEventListener('change', function(e){ if (e.target === q('to')) touchedTo = true; sync(); });\n",
     "  ov.addEventListener('change', function(e){ if (e.target === q('to')) touchedTo = true; sync(); });\n"
     "  var kT = 0, known = function(){ var k = ov.querySelector('[data-cl-known]'), h = callKnown(q('phone').value, q('address').value, q('name').value); if (k && k.__h !== h) { k.__h = h; k.innerHTML = h; k.hidden = !h; } };   " + MARK + "\n"
     "  ov.addEventListener('input', function(e){ if (e.target !== q('phone') && e.target !== q('address')) return; clearTimeout(kT); kT = later(known, 350); }); known();\n"),
]


def form(t):
    for a, b in FORM: t = rep(t, a, b)
    return t


def other(name, f):
    p = os.path.join(HERE, name); t = open(p, encoding='utf-8').read()
    if MARK in t: return
    open(p, 'w', encoding='utf-8').write(f(t))


if MARK in src and '--list' not in sys.argv:
    print('already patched'); sys.exit(0)
if MARK in src: src = sources(src.replace('window.__GC_LDI_SOURCES__ = [   ' + MARK, 'window.__GC_LDI_SOURCES__ = [', 1))
else:
    src = form(rep(sources(src), BOARD_OLD, BOARD_NEW))
    src = rep(src, "Public bid sites read automatically <span class=\"mini\">(weekdays, every 3 hours · ", "Public bid sites read automatically <span class=\"mini\">(every morning · ")
    if not args:
        other('leadscon_tail.js', lambda t: rep(t, BOARD_OLD, BOARD_NEW)); other('mktoffice_block.html', form)
if src == was: print('already patched')
else: open(ipath, 'w', encoding='utf-8').write(src); print('patched')
