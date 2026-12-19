#!/usr/bin/env python3
"""patch ROLEDAY2 (owner 12/18: "Everyone having roles and jobs and everything flows automatic and paperwork is easy … simple for us to
use and people to use", and "When we hire 2 new PMs I need to make sure this CRM works for them day one").

The fixes found by the role-by-role full-day walk (tools/tests/test_ROLEDAY.mjs):
  1. 📐 Start estimate on a lead (and 📐 New estimate on a job) fills 📞 Customer phone from the lead / the job, like the name, the
     customer and the address already were. The PM no longer re-types it, and the saved estimate carries it (the 📲 text send needs it).
  2. 📋 My day with no jobs yet spoke only to supers and APMs ("You are not the superintendent or APM on any job yet"). It now speaks to
     a PM too and says where to start (◈ Leads → 🙋 Unclaimed leads).
  3. 💵 + Pay on a job's draw used two browser prompt() boxes (a staff-UI rule: no prompt()). It opens a small payment sheet: the
     amount (filled with what is left on the draw) and a note → 💾 Save payment; saved exactly as before.
  5. The PM's ＋ New lead form: the "Assigned PM / estimator" box is locked to himself (the office and admins keep the list).
  4. 👋 The ONE welcome card (patch PMJAN, #_gcHelpWelcome) — no second card:
     a. it was marked "seen" the moment it was drawn, so when the page reloaded right after (the first open after an update reloads
        the page), a brand-new PM never saw it again (PMDAYONE 1.5 on a busy machine). It is now marked seen when the person taps
        ▶ Take the tour, Later or a screen button; until then it comes back on the next open.
     b. GETTING STARTED for the PM tour: "Your first days", "⚙ Your automations" (opens the person's own My automations panel) and
        "How do I…" for every main area, each with a button to its screen (tools/roleday2_block.js, word for word).
     c. it shows by itself only for staff in their first 14 days (by ROLE + start date; never an admin); any time from
        💎 → ❓ Help Center → 👋 Getting started, or the phone's ☰ More → ❓ Help (index.html + tools/fieldportal.js).
     index.html's PMJAN block and tools/pmjan_block.js get the same edits.
  6. The Project Manager role's left menu (by ROLE; an APM and an admin's 👁 View as PM too) leaves out 📣 Marketing, 🏠 RoofScout,
     🏢 Cordova Club, 📧 Gmail, 🧠 Business Brain, ▦ Products and 🏗 Large Job CRMs. Admins and other roles keep them.
Usage: python3 tools/patch_ROLEDAY2.py [index.html]      Run twice: the second run prints "already patched".
"""
import sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATH = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'index.html'
MARK = '/* patch ROLEDAY2 */'

src = PATH.read_text(encoding='utf-8')
if 'patch ROLEDAY2' in src:
    print('already patched')
    sys.exit(0)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('anchor found %d times (want %d): %r' % (n, count, old[:120]))
    src = src.replace(old, new)

# 1a. the lead's phone travels with 📐 Start estimate (patch ESTLEAD seOpenNew → _gcEST3.newEst ctx)
rep("client: s(l.client || l.contact || l.contactName), address:",
    "client: s(l.client || l.contact || l.contactName), phone: s(l.phone || l.contactPhone || l.mobile || (l.contact && l.contact.phone)), address:")
# 1b. newEst: fill 📞 Customer phone (ej-cphone, patch ESTFLOW) from the lead / the job. The box keeps its value in the builder's
#     slot state through its own input listener, so the fill sends an input event (a plain value would be painted over).
rep("[['ej-name', ctx.name], ['ej-gc', ctx.client], ['ej-address', ctx.address]].forEach(function(f){ var el = D.getElementById(f[0]); if (el && !el.value && s(f[1])) el.value = s(f[1]); });",
    "[['ej-name', ctx.name], ['ej-gc', ctx.client], ['ej-address', ctx.address], ['ej-cphone', ctx.phone]].forEach(function(f){ var el = D.getElementById(f[0]); if (el && !el.value && s(f[1])) { el.value = s(f[1]); if (f[0] === 'ej-cphone') { try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (x) {} } } });   " + MARK)
rep("var po = D.getElementById('ej-po'); if (po && !po.value) po.value = s(p.autoPO || p.po);",
    "var po = D.getElementById('ej-po'); if (po && !po.value) po.value = s(p.autoPO || p.po); var _rdPh = function(){ try { var c = D.getElementById('ej-cphone'), v = s(p.clientPhone || p.phone); if (c && !c.value && v) { c.value = v; c.dispatchEvent(new Event('input', { bubbles: true })); } } catch (x) {} }; _rdPh(); later(_rdPh, 400); later(_rdPh, 1200);   /* patch ROLEDAY2: the job's phone */")

# 2. 📋 My day with no jobs: a PM too, and where to start (index.html and its word-for-word copy tools/myday_block.js)
MD_OLD = "You are not the superintendent or APM on any job yet. The PM or an admin sets that on the job (👷 Team)."
MD_NEW = "No jobs on your list yet. A job shows here when you are its PM, APM or superintendent (an admin or the PM sets that on the job → 👷 Team). New to the CRM? Start with ◈ Leads → 🙋 Unclaimed leads, or the leads given to you."
rep(MD_OLD, MD_NEW)
MDJS = ROOT / 'tools' / 'myday_block.js'
if MDJS.exists():
    t = MDJS.read_text(encoding='utf-8')
    if MD_OLD in t:
        MDJS.write_text(t.replace(MD_OLD, MD_NEW), encoding='utf-8')

# 3. 💵 + Pay on a job's draw: two prompt() boxes → the block's payment sheet (W._gcRdPay); the payment is saved exactly as before
rep('onClick:()=>{const _a=prompt("Payment amount for Draw "+_drawNum+":");if(!_a||isNaN(parseFloat(_a)))return;const _n=prompt("Note (optional):") || "";Wn(_ps=>_ps.map(_p=>_p.id===j.id?{..._p,drawPayments:[...(_p.drawPayments||[]),{draw:_drawNum,amt:parseFloat(_a),date:Lt(),note:_n}]}:_p))}',
    'onClick:()=>{if(window._gcRdPay)window._gcRdPay({title:"Payment for Draw "+_drawNum,job:j.name,amt:_remaining},(_a,_n)=>Wn(_ps=>_ps.map(_p=>_p.id===j.id?{..._p,drawPayments:[...(_p.drawPayments||[]),{draw:_drawNum,amt:parseFloat(_a),date:Lt(),note:_n}]}:_p)))/* patch ROLEDAY2: no prompt() */}')

# 5. the PM's ＋ New lead form: "Assigned PM / estimator" (patch PMLEAD already picks him and hides the others) is locked for a PM /
#    estimator — the hidden names are also disabled (a phone's picker shows hidden options) and the box cannot be changed. The office
#    and admins keep the whole list. By ROLE (GO.staffK). index.html and its word-for-word copy tools/leadorigin_ui.js.
PL_OLD = "sel.setAttribute('data-gc-pmself', '1'); sel.title = 'Your lead — the office or an admin can reassign it';"
PL_NEW = "sel.setAttribute('data-gc-pmself', '1'); sel.title = 'Your lead — the office or an admin can reassign it'; Array.prototype.forEach.call(sel.options, function(o){ if (s(o.value) !== s(a.name)) o.disabled = true; }); sel.disabled = true; sel.style.opacity = '1'; sel.style.background = '#f3f4f6';   /* patch ROLEDAY2: locked for a PM */"
rep(PL_OLD, PL_NEW)
LOJS = ROOT / 'tools' / 'leadorigin_ui.js'
if LOJS.exists():
    t = LOJS.read_text(encoding='utf-8')
    if PL_OLD in t and 'patch ROLEDAY2' not in t:
        LOJS.write_text(t.replace(PL_OLD, PL_NEW), encoding='utf-8')

# 6. 👋 the PMJAN welcome card: marked seen on ▶ Take the tour / Later (not when drawn); the "Your first days" rows (W._gcRdStart)
# (patch OLDTESTS, r280, keeps the card through a reload with sessionStorage gc_pmj_welcome_open; its lines stay word for word —
#  patch_OLDTESTS.py finds them to say "already patched" — so these edits only ADD lines after them)
OT_SEEN = "  if (!force && !reopen) { var seen = ''; try { seen = s(localStorage.getItem(key)); } catch (e) {} if (seen || WEL0 === '1') return false; }\n"
OT_CLOSE = "  var close = function(){ shut = true; t.remove(); try { sessionStorage.removeItem('gc_pmj_welcome_open'); } catch (e) {} };\n"
PJ = [(OT_SEEN,
       OT_SEEN + "  if (!force && !reopen && W._gcRdStart && !W._gcRdStart.auto(u)) return false;   /* patch ROLEDAY2: by itself only for staff in their first 14 days (role + start date); any time from ❓ Help */\n"),
      ("  try { localStorage.setItem(key, nowIso()); localStorage.setItem('gc_help_welcomed', '1'); } catch (e) {}\n",
       "  var markSeen = function(){ try { localStorage.setItem(key, nowIso()); localStorage.setItem('gc_help_welcomed', '1'); } catch (e) {} };   /* patch ROLEDAY2: seen when he taps the tour, Later or a screen button — not the moment it is drawn */\n"),
      (OT_CLOSE,
       OT_CLOSE + "  var close0 = close; close = function(){ markSeen(); close0(); };   /* patch ROLEDAY2: closing it (tour / Later / a screen button) is what marks it seen */\n"),
      ("    + (W._gcMyAuto && W._gcMyAuto.firstDay() ? W._gcMyAuto.stepHtml() : '')",
       "    + (W._gcMyAuto && W._gcMyAuto.firstDay() ? W._gcMyAuto.stepHtml() : '')\n    + (pm && W._gcRdStart ? W._gcRdStart.html(u) : '')   /* patch ROLEDAY2: your first days */"),
      ("    t.querySelector('#_hwDismiss').onclick = function(){ close(); };",
       "    t.querySelector('#_hwDismiss').onclick = function(){ close(); };\n    if (W._gcRdStart) W._gcRdStart.wire(t);   /* patch ROLEDAY2 */")]
for a, b in PJ:
    rep(a, b)
PJJS = ROOT / 'tools' / 'pmjan_block.js'
if PJJS.exists():
    t2 = PJJS.read_text(encoding='utf-8')
    if 'patch ROLEDAY2' not in t2:
        for a, b in PJ:
            if t2.count(a) != 1:
                sys.exit('pmjan_block.js anchor not found once: %r' % a[:80])
            t2 = t2.replace(a, b)
        PJJS.write_text(t2, encoding='utf-8')

# 7. the phone's ☰ More → ❓ Help: 👋 Getting started (opens the Welcome card) — index.html and tools/fieldportal.js
FP_OLD = "'<a class=\"gcfp-sm\" data-g=\"guide\" href=\"' + GUIDE + '\" target=\"_blank\" rel=\"noopener\">📘 Getting started for '"
FP_NEW = "'<button type=\"button\" class=\"gcfp-sm\" data-rd-welcome=\"phone\">👋 Getting started (how do I…)</button>' + /* patch ROLEDAY2 */ " + FP_OLD
rep(FP_OLD, FP_NEW)
FPJS = ROOT / 'tools' / 'fieldportal.js'
if FPJS.exists():
    t3 = FPJS.read_text(encoding='utf-8')
    if 'patch ROLEDAY2' not in t3:
        if t3.count(FP_OLD) != 1:
            sys.exit('fieldportal.js anchor not found once')
        FPJS.write_text(t3.replace(FP_OLD, FP_NEW), encoding='utf-8')

# 4. the block (W._gcRdStart rows, W._gcRdPay) (the block, word for word)
BLOCK = (ROOT / 'tools' / 'roleday2_block.js').read_text(encoding='utf-8')
ANCHOR = '<script id="gc-patch-myday">'
if src.count(ANCHOR) != 1:
    sys.exit('anchor for the block not found once')
src = src.replace(ANCHOR, '<script id="gc-patch-roleday2">\n' + BLOCK.strip() + '\n</script>\n' + ANCHOR)

PATH.write_text(src, encoding='utf-8')
print('patched ROLEDAY2: estimate phone prefill, My day empty state, draw payment sheet (no prompt), Getting started in the welcome card (+ Help entries), PM day-one menu, PM add-lead assign box locked')
