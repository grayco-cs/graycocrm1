#!/usr/bin/env python3
"""patch CUSTRACE — a customer made on GrayCo Field is never lost, and never doubled (owner 12/4).

  python3 tools/patch_CUSTRACE.py [index.html]

Two causes, both on r126 too (measured with tools/tests/test_CUSTRACE.mjs and an instrumented copy of the page):
  A. a dead setter. The hold (patch "hold the redraws", ~113900) wraps window._setCustomers as an accessor and, when a guard it
     calls calls back in, goes "straight to React's real setter" — known for the jobs / leads / schedule (window.__GC_RAW_SETTERS__)
     but not for the customers. If the hold came after another guard (ONLYYOU) it never learned React's setter, and when the
     tombstone guard then wrapped the accessor (its 12-second re-wrap landing before patch TOMB's shield marked it), the chain
     became hold → tombstone guard → hold → tombstone guard … until it gave up: every window._setCustomers(...) on that computer
     did nothing. Start-up timing decides it; on the harness 1 PM phone in 2. pflNewLead's customer then lived only in
     window._crm.customers until the next redraw — sometimes uploaded from there, sometimes not (the customer LOST).
  B. an older list drawn over the save. While the 📅 New appointment form is open the cloud pull hands the CRM the cloud's whole
     customer list; the only-your-clicks hold (patch ONLYYOU) parks it (a person is typing). Save adds the new customer and
     then releases the parked redraws ("your schedule save (GrayCo Field)"): the parked list, older than the save, is drawn
     over the screen — guard J (an older list is merged, never drawn over a newer one) covered jobs, leads, the schedule,
     invoices, expenses and job files, not the customers. pflNewLead's own upload a moment later sees a list without it.
  And the double: on the desk the every-customer rule (patch CUSTALL) saw the lead — or the job the desk makes from it — naming
  a customerId it did not have yet and made a second customer (CUSA_…) from its phone; when the first one arrived, the person
  was on the list twice.

The fix (small parts):
  0. the hold's way back to React for _setCustomers / _setUsers: the setter the CRM publishes as it is drawn
     (window.__gcSetCustomersNow, patch CUSTALL; window.__gcCoSetUsers, patch COLEAK2) — never a loop.
  1. guard J covers the customers too: a parked customer list becomes a merge (a customer it never saw is kept).
  2. pflNewLead: 0.4 s and 2.5 s after the save, a record (lead / customer) that an older list drew over is put back once
     (by id: never twice; never one a person deleted) and saved.
  3. CUSTALL: a job / lead made or changed in the last 15 minutes whose customerId (or its lead's) is not on this computer's
     list yet waits in the queue (it runs again when the customer list next comes in; no timer) instead of making a second one.

Anchors are asserted exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
MARK = '/*CUSTRACE*/'
if MARK in src:
    print('already patched')
    sys.exit(0)

EDITS = [
    # 0. the hold's way back to React for the customers (and the people): the live setter, not a loop
    ("  try{ var r=window.__GC_RAW_SETTERS__; if(r && typeof r[name]==='function') return r[name]; }catch(e){}\n  return null;\n}\n",
     "  try{ var r=window.__GC_RAW_SETTERS__; if(r && typeof r[name]==='function') return r[name]; }catch(e){}\n"
     "  /*CUSTRACE*/ /* patch CUSTRACE: the customers and the people have no entry above. When another guard wrapped the setter\n"
     "     before this hold knew React's own, a guard calling back in here went round the chain until it gave up — every\n"
     "     window._setCustomers(...) on that computer did nothing (measured: 1 phone in 2 on the harness). React's setter as the\n"
     "     CRM is drawn now is published by patch CUSTALL / COLEAK2: go there. */\n"
     "  try{ var lv = name==='_setCustomers' ? window.__gcSetCustomersNow : name==='_setUsers' ? window.__gcCoSetUsers : null; if(typeof lv==='function' && !isWrapper(lv)) return lv; }catch(e){}\n"
     "  return null;\n}\n"),
    # 1. guard J: the customers too
    ("var KEY_OF = { _setInvoices:'invs', _setProjects:'projects', _setExpenses:'expenses', _setSchedule:'schedule',\n"
     "               _setLeads:'leads', _setProjectDocs:'projectDocs' };",
     "var KEY_OF = { _setInvoices:'invs', _setProjects:'projects', _setExpenses:'expenses', _setSchedule:'schedule',\n"
     "               _setLeads:'leads', _setProjectDocs:'projectDocs',\n"
     "               _setCustomers:'customers' };   /*CUSTRACE*/ /* patch CUSTRACE: a parked customer list is merged too (a customer\n"
     "                  made while it waited - GrayCo Field's new appointment - is kept, not drawn over) */"),
    # 2. pflNewLead: put back what an older list drew over
    ("    later(function(){ try { if (typeof W[setter] === 'function') W[setter](function(prev){ var n = arr(prev); if (had > 0 && n.length > had && n.some(function(x){ return x && x.id === rec.id; })) { if (W.idbSet) W.idbSet(key, n); if (W._supaUpsert) W._supaUpsert(key, n); } return prev; }); if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty([key]); } catch (e) { warn(e); } }, 400);\n",
     "    var chk = function(){ try { if (typeof W[setter] === 'function') W[setter](function(prev){ var n = arr(prev), back = false;\n"
     "      /*CUSTRACE*/ /* patch CUSTRACE: an older list drawn over the save (a held redraw let go by this save) — the record goes back, once, by id */\n"
     "      if (had > 0 && n.length && !n.some(function(x){ return x && x.id === rec.id; }) && !pflDead(key, rec.id)) { n = n.concat([rec]); back = true; try { console.log('[CUSTRACE] ' + key + ': ' + rec.id + ' was drawn over by an older list — put back'); } catch (e) {} }\n"
     "      if (had > 0 && (back || n.length > had) && n.some(function(x){ return x && x.id === rec.id; })) { if (W.idbSet) W.idbSet(key, n); if (W._supaUpsert) W._supaUpsert(key, n); } return back ? n : prev; }); if (typeof W._gcSyncDirty === 'function') W._gcSyncDirty([key]); } catch (e) { warn(e); } };\n"
     "    later(chk, 400); later(chk, 2500);\n"),
    ("function pflNewLead(f, me, at){\n",
     "function pflDead(key, id){   /*CUSTRACE*/ /* a person deleted it (tombstone): never put back */\n"
     "  try { var t = typeof W._gcTombstones === 'function' ? W._gcTombstones() : null; if (t && t[key + ':' + id]) return true; } catch (e) {}\n"
     "  try { var d = JSON.parse(localStorage.getItem('gc_deleted_' + key) || '[]'); return Array.isArray(d) && d.indexOf(id) >= 0; } catch (e) { return false; }\n"
     "}\n"
     "function pflNewLead(f, me, at){\n"),
    # 3. CUSTALL: a fresh customerId that is not here yet waits
    ("    var rec = arr(LAST[x[2]]).filter(function(r){ return r && s(r.id) === x[1]; })[0];\n"
     "    if (!rec) return;\n",
     "    var rec = arr(LAST[x[2]]).filter(function(r){ return r && s(r.id) === x[1]; })[0];\n"
     "    if (!rec) return;\n"
     "    if (notHereYet(rec, list)) { wait.push(x); return; }   /*CUSTRACE*/\n"),
    ("  var q = Q.splice(0), ctx = CA.ctxOf(d), list = arr(d.customers), put = {}, links = {}, at = nowIso(), by = myName() + ' (auto)', done = {};\n",
     "  var q = Q.splice(0), ctx = CA.ctxOf(d), list = arr(d.customers), put = {}, links = {}, at = nowIso(), by = myName() + ' (auto)', done = {}, wait = [];\n"),
    ("  write(put, links);\n}\n",
     "  if (wait.length) { STAT.waits++; Q.push.apply(Q, wait); }   /* again when the customer list next comes in (no timer) */\n"
     "  write(put, links);\n}\n"
     "/* patch CUSTRACE: a job / lead made or changed in the last 15 minutes that names a customer (customerId) this computer does not\n"
     "   have yet — made on another computer a moment ago (GrayCo Field's new appointment), on its way — is not a new person: making\n"
     "   one from its phone would put that person on the list twice. It waits; a deleted customer, or an older record, goes on as before. */\n"
     "function notHereYet(rec, list){\n"
     "  var cid = s(rec.customerId || rec.custId);\n"
     "  if (!cid && s(rec.leadId)) { var ld = arr(LAST.leads || crm().leads).filter(function(l){ return l && s(l.id) === s(rec.leadId); })[0]; cid = ld ? s(ld.customerId) : ''; }   /* a job made from that lead */\n"
     "  if (!cid || dead(cid)) return false;\n"
     "  if (arr(list).some(function(c){ return c && s(c.id) === cid; })) return false;\n"
     "  var t = Math.max(Date.parse(s(rec.createdAt || rec.created)) || 0, Date.parse(s(rec.updatedAt || rec.savedAt)) || 0);\n"
     "  return t > 0 && Date.now() - t < 15 * 60e3;\n"
     "}\n"),
]
for old, new in EDITS:
    n = src.count(old)
    assert n == 1, ('anchor not found exactly once', n, old[:90])
    src = src.replace(old, new)
assert src.count(MARK) == 5, src.count(MARK)
open(path, 'w', encoding='utf-8').write(src)
print('CUSTRACE ok')
