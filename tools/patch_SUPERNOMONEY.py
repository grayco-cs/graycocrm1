#!/usr/bin/env python3
"""Idempotent patch SUPERNOMONEY: a Superintendent sees no money on the field job screen.

  Owner 12/15: "Supers don't see contract amounts." Before: on the phone job screen (Today tab -> job) everyone who could
  open the job got the summary strip (CONTRACT $... · Spent $...) and the 💰 Financials, Invoices & COs tile (patch
  FIELDPORTAL perms(p).photos — PROJLEAK's "his own job" rule). Now FIELDPORTAL's perms() gives a new .money flag:
  admins / office (window._gcProjSeesAll) and anyone on the job keep it, EXCEPT the Superintendent / Field Supervisor
  role (by ROLE — window._gcRP.role(), never a name; a PM / APM is never counted as a super here). Without .money:
  no summary strip (patch JOBTOP's fieldSum), no 💰 tile, and the 💰 sheet will not open. In the money strip's place a
  person on the job without money (the super) gets 📍 Today on this job: today's schedule items for the job (title, time,
  crew / sub) and the next one coming (the CRM schedule, through window._gcSchedVisible's own role rules) — no prices.
  Also in tools/fieldportal.js (FIELDPORTAL's source copy) where the same lines are there.
Every find-string must occur exactly once (else nothing is written).
Usage: python3 tools/patch_SUPERNOMONEY.py [index.html]
"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
TAG = '/*SUPERNOMONEY*/'

SUPER = ("function superRole(){ var r = role(); if (pmRole() || (W._gcIAmApm && W._gcIAmApm())) return false;   /* a Superintendent / Field Supervisor by ROLE (a PM / APM keeps the money) */ " + TAG + "\n"
         "  return /^(superintendent|field supervisor)$/i.test(r) || (/super/i.test(r) && !/office|admin|owner|assistant|\\bapm\\b|project manager/i.test(r)); }\n"
         "function perms(p){\n")

def edits(src, pairs, label):
    if TAG in src:
        return src, False
    for a, b, what in pairs:
        n = src.count(a)
        assert n == 1, ('anchor count != 1', label, what, n)
    for a, b, what in pairs:
        src = src.replace(a, b)
    return src, True

PERMS_HEAD = "function perms(p){\n  var all = seesAll(), mine = all || own(p), pm = !all && mine && pmRole();\n"
TILE_A = "pm.photos && mk('money', '💰', 'Financials, Invoices & COs')"
TILE_B = "pm.money && mk('money', '💰', 'Financials, Invoices & COs') " + TAG
SHEET_A = "function moneySheet(p){\n  var m = moneyOf(p)"
SHEET_B = "function moneySheet(p){\n  if (!perms(p).money) return;   /* no money for a super */ " + TAG + "\n  var m = moneyOf(p)"


WORK = (
"/* patch SUPERNOMONEY: no money for a super -- 📍 Today on this job in its place (the schedule, no prices) */\n"
"function ymdL(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }\n"
"function workItems(p){\n"
"  var L = (W._crm && Array.isArray(W._crm.schedule)) ? W._crm.schedule : [];\n"
"  try { if (typeof W._gcSchedVisible === 'function') L = W._gcSchedVisible(L) || []; } catch (e) {}\n"
"  var t = ymdL(new Date()), pid = s(p.id), on = [], next = null;\n"
"  (Array.isArray(L) ? L : []).forEach(function(x){\n"
"    if (!x || x.deleted || (s(x.pid) !== pid && s(x.projectId) !== pid && s(x.jobId) !== pid)) return;\n"
"    var a = s(x.date).slice(0, 10), b = s(x.endDate).slice(0, 10) || a; if (!a) return;\n"
"    if (a <= t && b >= t) on.push(x); else if (a > t && (!next || a < s(next.date).slice(0, 10))) next = x;\n"
"  });\n"
"  on.sort(function(a, b){ return s(a.time).localeCompare(s(b.time)); });\n"
"  return { on: on.slice(0, 4), next: next };\n"
"}\n"
"function workHtml(p){\n"
"  var w = workItems(p), row = function(x, pre){ return '<div class=\"gcjt-wr\">' + (pre ? '<i>' + esc(pre) + '</i> ' : '') + '<b>' + esc(s(x.title) || 'Work') + '</b>' + (s(x.time) ? ' <span>' + esc(x.time) + '</span>' : '') + (s(x.vendor || x.assignee) ? ' <span>· ' + esc(x.vendor || x.assignee) + '</span>' : '') + '</div>'; };\n"
"  var h = '<div class=\"gcjt-wh\">📍 Today on this job</div>' + (w.on.length ? w.on.map(function(x){ return row(x, ''); }).join('') : '<div class=\"gcjt-wr gcjt-wm\">Nothing on the schedule today.</div>');\n"
"  if (w.next) h += row(w.next, 'Next ' + s(w.next.date).slice(5, 10).replace('-', '/') + ':');\n"
"  return h;\n"
"}\n"
"function workStrip(body, p, show){\n"
"  var el = body.querySelector(':scope > .gcjt-fwork');\n"
"  if (!show) { if (el) el.remove(); return; }\n"
"  if (!D.getElementById('gc-snm-css')) { var st = D.createElement('style'); st.id = 'gc-snm-css'; st.textContent = '.gcjt-fwork{margin:0 0 12px;background:#fff;color:#111827;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;font:500 13.5px Inter,Arial,sans-serif}.gcjt-wh{font:700 10px Inter,Arial,sans-serif;letter-spacing:.05em;text-transform:uppercase;color:#64748b;margin:0 0 4px}.gcjt-wr{padding:2px 0;overflow-wrap:anywhere}.gcjt-wr span{color:#4b5563}.gcjt-wr i{font-style:normal;color:#64748b}.gcjt-wm{color:#64748b}.gcfp-shell>.gcfp-body>.gcjt-fwork{order:-3}'; D.head.appendChild(st); }\n"
"  var h = workHtml(p);\n"
"  if (!el || el.getAttribute('data-pid') !== s(p.id)) { if (el) el.remove(); el = D.createElement('div'); el.className = 'gcjt-fwork'; el.setAttribute('data-pid', s(p.id)); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Today on this job'); }\n"
"  if (el.__h !== h) { el.innerHTML = h; el.__h = h; }\n"
"  if (body.firstElementChild !== el) body.insertBefore(el, body.firstChild);\n"
"}\n"
"function fieldSum(){\n"
)

IDX = [
    (PERMS_HEAD, PERMS_HEAD.replace("function perms(p){\n", SUPER), 'superRole'),
    ("  return { cust: all || pm || sp, sub: all || pm || sp, photos: mine, msg: mine };",
     "  return { cust: all || pm || sp, sub: all || pm || sp, photos: mine, msg: mine, money: mine && (all || !superRole()) };   " + TAG, 'perms'),
    (TILE_A, TILE_B, 'tile'),
    (SHEET_A, SHEET_B, 'sheet'),
    ("try { ok = !!(p && M && M.perms && M.perms(p).photos); } catch (e) { ok = false; }",
     "try { ok = !!(p && M && M.perms && M.perms(p).money); } catch (e) { ok = false; }   " + TAG, 'fieldSum'),
    ("  if (!ok) { if (cur) cur.remove(); return; }\n  css();\n  var C = W._crm || {}",
     "  var wk = false; try { wk = !ok && !!(p && M && M.perms && M.perms(p).photos); } catch (e) { wk = false; }\n  try { workStrip(body, p, wk); } catch (e) { warn(e); }   " + TAG + "\n  if (!ok) { if (cur) cur.remove(); return; }\n  css();\n  var C = W._crm || {}", 'workStrip'),
    ("function fieldSum(){\n", WORK, 'work fns'),
]
FP = [
    (PERMS_HEAD, PERMS_HEAD.replace("function perms(p){\n", SUPER), 'superRole'),
    ("  return { cust: all || pm, sub: all || pm, photos: mine, msg: mine };",
     "  return { cust: all || pm, sub: all || pm, photos: mine, msg: mine, money: mine && (all || !superRole()) };   " + TAG, 'perms'),
    (TILE_A, TILE_B, 'tile'),
    (SHEET_A, SHEET_B, 'sheet'),
]

src = open(path, encoding='utf-8').read()
out, ch = edits(src, IDX, 'index.html')
if ch:
    open(path, 'w', encoding='utf-8').write(out); print('index.html: patched')
else:
    print('index.html: already patched')
fp = os.path.join(HERE, 'fieldportal.js')
if os.path.exists(fp):
    f0 = open(fp, encoding='utf-8').read()
    f1, ch = edits(f0, FP, 'tools/fieldportal.js')
    if ch:
        open(fp, 'w', encoding='utf-8').write(f1); print('tools/fieldportal.js: patched')
    else:
        print('tools/fieldportal.js: already patched')
