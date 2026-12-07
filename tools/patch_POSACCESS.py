#!/usr/bin/env python3
# POSACCESS (Phase 1 of docs/POSITIONS-PLAN.md, owner 12/7: "make many more positions … without major editing in the future"):
# the CRM page gets window.GC.can(cap) / GC.caps() / GC.position() / GC.scope(area) / GC.isOwnerTier(), DERIVED from the same
# fields that decide access today (the sign-in's admin answer, the Marketing profile, the office rule, the payroll flag,
# the gc_staff profile, the people list's role, the team seats). ZERO behavior change: nothing reads it yet.
# The rules are netlify/functions/_lib/positions-core.js, copied in verbatim (test_POSACCESS.mjs checks they are identical).
# Idempotent: run it again → "already patched" (the core text is refreshed when it changed).
#   python3 tools/patch_POSACCESS.py [index.html]
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
CORE_FILE = os.path.join(ROOT, 'netlify', 'functions', '_lib', 'positions-core.js')
MARK = '__GC_PATCH_POSACCESS__'
ANCHOR = '<script id="gc-patch-multico">'
CB, CE = '/* ── positions-core.js (begin) ── */', '/* ── positions-core.js (end) ── */'

core = open(CORE_FILE, encoding='utf-8').read().rstrip('\n')
assert '</script' not in core.lower(), 'positions-core.js must not contain a closing script tag'
assert 'gc-patch-posaccess' not in core or '<script' not in core, 'positions-core.js must not contain the block\'s own tag'

GLUE = r"""
/* ── the signed-in person's input, from today's fields (never from the editable people list for admin / office / payroll) ── */
var CORE = W.__GC_POSCORE__;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function lsJ(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function myEmail(){ try { var A = W.__GC_AUTH__; return A && A.email ? low(A.email()) : ''; } catch (e) { return ''; } }
function meRow(e){
  try { var L = (W._crm && W._crm.users) || []; for (var i = 0; i < L.length; i++) if (L[i] && low(L[i].email) === e) return L[i]; } catch (x) {}
  var m = W._gcMeNow; return m && low(m.email) === e ? m : null;
}
function holderIs(h, e){ return !!(h && e && low(h.email) === e); }
function input(){
  var e = myEmail(); if (!e) return { ok: false };
  var A = W.__GC_AUTH__ || {}, admin = false, mkt = false, office = false;
  try { admin = !!(A.isAdmin && A.isAdmin()); } catch (x) {}
  try { mkt = !!(A.marketing && A.marketing()); } catch (x) {}
  try { office = !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (x) {}
  var acc = lsJ('gc_sec2_access'), pr = lsJ('gc_rp_profile:' + e), u = meRow(e) || {};
  var seats = {}, team = {};
  try { seats.seniorPm = holderIs(W._gcPeople && W._gcPeople.senior && W._gcPeople.senior(), e); } catch (x) {}
  try { var LR = W._gcLeadRoles; if (LR && LR.holder) { seats.seniorEstimator = holderIs(LR.holder('bid'), e); seats.insurancePm = holderIs(LR.holder('insurance'), e); seats.roofingMgr = holderIs(LR.holder('roofing'), e); } } catch (x) {}
  try { team = (W._gcPeople && W._gcPeople.team && W._gcPeople.team()) || {}; } catch (x) {}
  if (mkt) return { ok: true, active: false, role: 'staff', profile: 'marketing', mkt_active: true, email: e };
  return { ok: true, active: true, role: admin ? 'admin' : 'staff', admin: admin, profile: pr && typeof pr.p === 'string' ? low(pr.p) : '',
    payroll: !!(acc && low(acc.email) === e && acc.payroll === true), office: office, email: e,
    peopleRole: s(u.role), payType: s(u.payType), title: s(u.title || u.jobTitle), seats: seats, apmCanApprove: team.apmCanApprove === true };
}
var MEMO = { at: 0, v: null };
function cur(){
  var t = Date.now(); if (MEMO.v && t - MEMO.at < 2000) return MEMO.v;
  var d; try { d = CORE.derive(input()); } catch (x) { d = CORE.derive({ ok: false }); }
  MEMO = { at: t, v: d }; return d;
}
W.GC = W.GC || {};
W.GC.can = function(cap){ try { return CORE.can(cur(), cap); } catch (e) { return false; } };
W.GC.caps = function(){ try { return CORE.caps(cur()); } catch (e) { return []; } };
W.GC.position = function(){ try { var d = cur(); return { id: d.preset, title: d.title, acts_as: d.acts_as, audience: d.audience, tier: d.tier, slots: d.slots.slice() }; } catch (e) { return null; } };
W.GC.scope = function(area){ try { return cur().scope[area] || 'own'; } catch (e) { return 'own'; } };
W.GC.isOwnerTier = function(){ try { return cur().tier === 'owner'; } catch (e) { return false; } };
W._gcPos = { core: CORE, input: input, derive: function(){ MEMO.v = null; return cur(); }, state: function(){ var d = cur(); return { preset: d.preset, tier: d.tier, caps: d.caps.length, scope: d.scope, slots: d.slots }; } };
try { console.log('[GC] 🧩 Positions core (patch POSACCESS, phase 1 — read-only) — _gcPos.state()'); } catch (e) {}
"""

BLOCK = ('<script id="gc-patch-posaccess">\n/* ' + MARK + ' — patch POSACCESS: GC.can(cap) from today\'s fields (docs/POSITIONS-PLAN.md, phase 1). '
         'Read-only: nothing uses it yet. */\n(function(W){\n\'use strict\';\nif (W.' + MARK + ') return; W.' + MARK + ' = true;\ntry {\n'
         + CB + '\n' + core + '\n' + CE + '\n' + GLUE.strip('\n') + '\n} catch (err) { try { console.warn(\'[GC POSACCESS] not started\', err); } catch (x) {} }\n})(window);\n</script>\n')

t = open(P, encoding='utf-8').read()
if MARK in t:
    m = re.search(r'<script id="gc-patch-posaccess">.*?</script>\n', t, re.S)
    assert m, 'marker present but the block is not whole'
    if m.group(0) == BLOCK:
        print('POSACCESS already patched'); sys.exit(0)
    t = t[:m.start()] + BLOCK + t[m.end():]
    open(P, 'w', encoding='utf-8').write(t)
    print('POSACCESS already patched — block refreshed'); sys.exit(0)
assert t.count(ANCHOR) == 1, ('anchor', t.count(ANCHOR))
t = t.replace(ANCHOR, BLOCK + ANCHOR)
open(P, 'w', encoding='utf-8').write(t)
print('POSACCESS applied')
