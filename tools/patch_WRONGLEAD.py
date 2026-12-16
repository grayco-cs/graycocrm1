#!/usr/bin/env python3
"""patch WRONGLEAD (owner 12/16: a residential CompanyCam lead showed a commercial BuildingConnected bid — its Notes box was the bid
invite and the GC's "Message from GC … (Preconstruction PM …)", P10, the owner assigned, stage Estimating with "Lost because: Not
bidding (bid job deleted)"; "this thing with Morgan shouldn't be on this job"; "won't let me x out").
  Cause (wronglead.js has the long story): LEADKEEP (gc_kv 'gc_lead_keep') found the lead's record by an id a duplicates merge had
  folded into a BID lead (mergedFrom) and put the bid's person-set values on the homeowner lead (notes when empty, priority, estimator,
  stage — the stage set straight on the lead, so the old Lost reason stayed); the drawer's ✕ was handled only after the lead was looked
  up again, and a press on ✕ while the drawer redrew (LEADKEEP rewrote the lead every 3 s) landed on the redrawn panel.
  index.html
    · <script src="wronglead.js"> (window._gcWrongLead — the rules + the move / pick windows; wronglead.js is the code)
    · LEADKEEP: each value is stamped with the lead it came from and that lead's kind; apply() takes only values okFact() allows (an own
      lead — CompanyCam, QuickBooks, website, phone, residential — only its own); own leads have only their id as a key and use only
      records with id keys; a merge of two shared records never joins an own record with a bid record; a bid's notes it will not put on
      a lead wait as "📨 GC message — pick the lead" (held(), shared in the same gc_kv value); a restored open stage archives the
      old Lost reason
    · Leads hub drawer: ✕ first (before the lead lookup); a press on ✕ that the redraw swallowed still closes; closeDrawer() removes the
      drawer in try/finally (and any second copy); Esc closes it from anywhere on the page; "Lost because" only on a Lost lead;
      moveStage() to an open stage archives the Lost reason; Notes & activity (admin / office): "↪ Not this lead → move to…" and
      "⛓ Unlink bid"
    · Leads ⋯ More (admin / office): "📨 GC message — pick the lead (N)"
    · LEADKEEP capture() / apply() wait for wronglead.js (the page loads its scripts in stages)
  wronglead.js also keeps the nudge / To-Do notice (#gcn-card, z-index above the drawer, top right) off the drawer's ✕
  tools/leadsui_hub.js (the LEADSUI source copy): the same "Lost because" rule
Idempotent: python3 tools/patch_WRONGLEAD.py [index.html]"""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
M = '/* patch WRONGLEAD */'

def edit(p, pairs):
    src = open(p, encoding='utf-8').read(); out = src
    for a, b, mark, n in pairs:
        if mark in out: continue
        assert out.count(a) == n, 'WRONGLEAD anchor %r in %s: %d (want %d)' % (a[:80], p, out.count(a), n)
        out = out.replace(a, b)
    if out != src: open(p, 'w', encoding='utf-8').write(out); return 1
    return 0

LOST_A = """(l.lostReason ? '<div class="note">Lost because: '"""
LOST_B = """(l.lostReason && stageOf(l) === 'Lost' ? '<div class="note">Lost because: '"""

PAIRS = [
  # 1. the module
  ("""<script src="reopenlead.js" id="gc-patch-reopenlead"></script>   <!-- patch REOPENLEAD: reopening a lost lead clears every Lost mark (history kept) -->""",
   """<script src="reopenlead.js" id="gc-patch-reopenlead"></script>   <!-- patch REOPENLEAD: reopening a lost lead clears every Lost mark (history kept) -->
<script src="wronglead.js" id="gc-patch-wronglead"></script>   <!-- patch WRONGLEAD: a bid's notes / values never land on another lead; Not this lead → move; ✕ always closes -->""",
   'id="gc-patch-wronglead"', 1),
  # 2. LEADKEEP: keys — an own lead is known only by its id
  ("""  if (!l) return []; var C = core(), out = [];""",
   """  if (!l) return []; var C = core(), out = [];
  if (W._gcWrongLead && W._gcWrongLead.fam(l) === 'own') return s(l.id) ? ['id:' + s(l.id)] : [];   """ + M + """ /* no inbox / bid # / name keys, no merged-in ids */""",
   "W._gcWrongLead.fam(l) === 'own') return s(l.id) ? ['id:' + s(l.id)] : [];", 1),
  # 3. LEADKEEP: index — records with id keys only (an own lead's), apart
  ("""  var m = {}; DB.recs.forEach(function(r, i){ arr(r && r.k).forEach(function(k){ if (m[k] == null) m[k] = i; }); });
  return (IDX = { n: DB.recs.length, v: DB.v, m: m });""",
   """  var m = {}, mo = {}, mb = {}; DB.recs.forEach(function(r, i){ var ao = allId(r); arr(r && r.k).forEach(function(k){ if (m[k] == null) m[k] = i; if (ao && mo[k] == null) mo[k] = i; if (!ao && mb[k] == null) mb[k] = i; }); });   """ + M + """ /* mo: own leads' records; mb: bid records */
  return (IDX = { n: DB.recs.length, v: DB.v, m: m, mo: mo, mb: mb });""",
   'var m = {}, mo = {}, mb = {}; DB.recs.forEach', 1),
  ("""function find(l){ var I = index(), ks = keys(l);""",
   """function allId(r){ var k = arr(r && r.k); return k.length > 0 && k.every(function(x){ return x.indexOf('id:') === 0; }); }   """ + M + """
function isOwn(l){ return !!(W._gcWrongLead && W._gcWrongLead.fam(l) === 'own'); }
function find(l){ var I = index(), ks = keys(l); if (isOwn(l)) { for (var j = 0; j < ks.length; j++) if (I.mo[ks[j]] != null) return DB.recs[I.mo[ks[j]]]; return null; }   """ + M + """ /* an own lead: only its own record, never a bid's that lists its id */""",
   'if (isOwn(l)) { for (var j = 0; j < ks.length; j++) if (I.mo[ks[j]] != null)', 1),
  # 4. LEADKEEP: each value stamped with the lead it came from
  ("""  if (s(l.notes) && s(l.notes).length > 3) F.notes = { v: s(l.notes).slice(0, 6000), at: s(l.updatedAt) };
  return F;""",
   """  if (s(l.notes) && s(l.notes).length > 3) F.notes = { v: s(l.notes).slice(0, 6000), at: s(l.updatedAt) };
  var fm = W._gcWrongLead ? W._gcWrongLead.fam(l) : ''; Object.keys(F).forEach(function(g){ F[g].from = s(l.id); if (fm) F[g].fam = fm; });   """ + M + """
  return F;""",
   'Object.keys(F).forEach(function(g){ F[g].from = s(l.id);', 1),
  # 5. LEADKEEP: apply only the values this lead may take; a bid's note it will not put on a lead waits for a person
  ("""  if (!l || !l.id) return false; var r = find(l); if (!r) return false; var f = r.f || {}, ch = false, x;""",
   """  if (!l || !l.id) return false; var r = find(l), WL = W._gcWrongLead;   """ + M + """
  var holdOf = function(f0){ var n0 = f0 && f0.notes; if (n0 && s(n0.v) && s(n0.from) !== s(l.id) && s(l.notes).indexOf(s(n0.v)) < 0 && (s(n0.fam) === 'bid' || (!s(n0.fam) && WL.bidLines(n0.v).length))) hold({ text: s(n0.v), fromLead: s(n0.from), why: 'A bid note that LEADKEEP did not put on "' + s(l.name || l.title || l.id) + '" (its id is on a bid record, e.g. an old merge)', at: s(n0.at) }); };
  if (WL && isOwn(l)) { var I0 = index(), j0 = I0.mb['id:' + s(l.id)], r0 = j0 != null ? DB.recs[j0] : null; if (r0 && r0 !== r) holdOf(r0.f || {}); }
  if (!r) return false; var f = r.f || {}, ch = false, x;
  if (WL) { var f1 = {}; Object.keys(f).forEach(function(g){ if (WL.okFact(l, f[g])) f1[g] = f[g]; }); if (!f1.notes) holdOf(f); f = f1; }""",
   "var holdOf = function(f0){ var n0 = f0 && f0.notes;", 1),
  ("""l.stage = x.v; l.stageChangedAt = x.at; ch = true;""",
   """l.stage = x.v; l.stageChangedAt = x.at; ch = true; if (W._gcWrongLead) W._gcWrongLead.clearLost(l, 'LEADKEEP', x.at, x.v);   """ + M + """ """,
   "W._gcWrongLead.clearLost(l, 'LEADKEEP', x.at, x.v);", 1),
  # 5b. LEADKEEP waits for the kind rule (the page loads its scripts in stages: before wronglead.js it would apply a bid's values to a homeowner lead)
  ("""function capture(list){""", """function capture(list){ if (!W._gcWrongLead) return false;   """ + M + """ /* wait for the kind rule */""", "function capture(list){ if (!W._gcWrongLead) return false;", 1),
  ("""function apply(l){""", """function apply(l){ if (!W._gcWrongLead) return false;   """ + M + """ /* wait for the kind rule */""", "function apply(l){ if (!W._gcWrongLead) return false;", 1),
  # 6. LEADKEEP: the "pick the lead" list, shared in the same gc_kv value
  ("""kvPut({ recs: DB.recs, updatedAt""",
   """kvPut({ recs: DB.recs, held: arr(DB.held), updatedAt""",
   'kvPut({ recs: DB.recs, held: arr(DB.held), updatedAt', 1),
  ("""    var I = index(), hit = null; for (var i = 0; i < o.k.length && !hit; i++) if (/^(id|ib):/.test(o.k[i]) && I.m[o.k[i]] != null) hit = DB.recs[I.m[o.k[i]]];""",
   """    var I = index(), hit = null; for (var i = 0; i < o.k.length && !hit; i++) if (/^(id|ib):/.test(o.k[i]) && I.m[o.k[i]] != null) hit = DB.recs[I.m[o.k[i]]];
    if (hit && allId(hit) !== allId(o)) { hit = null; for (var i2 = 0; i2 < o.k.length && !hit; i2++) { var k2 = o.k[i2]; if (!/^(id|ib):/.test(k2)) continue; for (var j2 = 0; j2 < DB.recs.length; j2++) { var r2 = DB.recs[j2]; if (r2 && allId(r2) === allId(o) && arr(r2.k).indexOf(k2) > -1) { hit = r2; break; } } } }   """ + M + """ /* an own lead's record and a bid's never join */""",
   'if (hit && allId(hit) !== allId(o)) { hit = null;', 1),
  ("""    o.k.forEach(function(k){ if (hit.k.indexOf(k) < 0) hit.k.push(k); }); IDX = null; takeFacts(hit, o.f || {}); });""",
   """    o.k.forEach(function(k){ if (hit.k.indexOf(k) < 0) hit.k.push(k); }); IDX = null; takeFacts(hit, o.f || {}); });
  arr(other && other.held).forEach(function(h){ if (!h || !h.id) return; var mine = arr(DB.held).filter(function(x){ return x && x.id === h.id; })[0]; if (!mine) { DB.held = arr(DB.held).concat([JSON.parse(JSON.stringify(h))]); return; } if (h.done && !mine.done) mine.done = h.done; });   """ + M,
   'arr(other && other.held).forEach(function(h){ if (!h || !h.id) return;', 1),
  ("""W._gcLeadKeep = { apply: apply, capture: capture,""",
   """/* patch WRONGLEAD: "📨 GC message — pick the lead" — a bid's note that was not put on a lead (deduped by its words; archived when done, never deleted) */
function hkey(t){ var h = 0, x = s(t).replace(/\\s+/g, ' '); for (var i = 0; i < x.length; i++) { h = ((h << 5) - h + x.charCodeAt(i)) | 0; } return 'H' + (h >>> 0).toString(36) + '-' + x.length; }
function hold(o){ if (!o || !s(o.text)) return null; var id = hkey(o.text); var have = arr(DB.held).filter(function(x){ return x && x.id === id; })[0]; if (have) return have;
  var h = { id: id, text: s(o.text).slice(0, 6000), fromLead: s(o.fromLead), fromName: s(o.fromName), why: s(o.why).slice(0, 300), by: s(o.by), at: s(o.at) || new Date().toISOString() };
  DB.held = arr(DB.held).concat([h]).slice(-300); DB.v = (DB.v || 0) + 1; DIRTY = true; save(); return h; }
function heldList(){ return arr(DB.held).filter(function(x){ return x && !x.done; }); }
function holdDone(id, how){ var h = arr(DB.held).filter(function(x){ return x && x.id === id; })[0]; if (!h) return false; h.done = Object.assign({ at: new Date().toISOString() }, how || {}); DB.v = (DB.v || 0) + 1; DIRTY = true; save(); return true; }
W._gcLeadKeep = { hold: hold, held: heldList, holdDone: holdDone, apply: apply, capture: capture,""",
   'W._gcLeadKeep = { hold: hold, held: heldList, holdDone: holdDone,', 1),
  # 7. the drawer: "Lost because" only on a Lost lead (both layouts)
  (LOST_A, LOST_B, LOST_B, 2),
  # 8. moveStage to an open stage: the Lost reason is archived, not left on the card
  ("""    var from = stageOf(l); l.stage = st; l.stageChangedAt = at;""",
   """    var from = stageOf(l); l.stage = st; l.stageChangedAt = at; if (st !== 'Lost' && W._gcWrongLead) W._gcWrongLead.clearLost(l, myName() || myEmail(), at, st);   """ + M,
   "if (st !== 'Lost' && W._gcWrongLead) W._gcWrongLead.clearLost(l, myName() || myEmail(), at, st);", 1),
  # 9. ✕ always closes
  ("""function closeDrawer(){ var d = D.getElementById('gcl-drawer'), sh = D.getElementById('gcl-shade'); held(function(){ try { if (d && d.contains(D.activeElement)) D.activeElement.blur(); } catch (e) {} if (d) Element.prototype.remove.call(d); if (sh) Element.prototype.remove.call(sh); }); UI.open = ''; }""",
   """function closeDrawer(){   """ + M + """ /* whatever fails, the drawer (and any second copy) goes */
  UI.open = ''; XDOWN = false;
  var gone = function(){ [].slice.call(D.querySelectorAll('#gcl-drawer,#gcl-shade')).forEach(function(x){ try { if (x.contains(D.activeElement)) D.activeElement.blur(); } catch (e) {} Element.prototype.remove.call(x); }); };
  try { held(gone); } finally { try { gone(); } catch (e) {} }
}
var XDOWN = false;   """ + M + """ /* a press that started on ✕ (the drawer may redraw before the finger lifts) */
D.addEventListener('pointerup', function(ev){ var x0 = XDOWN; if (!x0) return; XDOWN = false; var u = null; try { u = D.elementFromPoint(ev.clientX, ev.clientY); } catch (e) {}
  if ((x0.nodeType && !D.documentElement.contains(x0)) || (u && u.closest && u.closest('#gcl-drawer [data-d="x"]') && u.closest('[data-d="x"]') !== x0)) closeDrawer(); }, true);   /* the ✕ that was pressed was redrawn away before the finger lifted */
D.addEventListener('keydown', function(e){ if (e.key !== 'Escape' || !D.getElementById('gcl-drawer') || D.getElementById('gc-wl-modal')) return; var a = D.activeElement, d0 = D.getElementById('gcl-drawer'); if (!a || a === D.body || a === D.documentElement || d0.contains(a)) closeDrawer(); });""",
   'var XDOWN = false;', 1),
  ("""    d.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') closeDrawer(); });""",
   """    d.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') closeDrawer(); });
    d.addEventListener('pointerdown', function(ev){ XDOWN = (ev.target && ev.target.closest && ev.target.closest('[data-d="x"]')) || false; }, true);   """ + M,
   """d.addEventListener('pointerdown', function(ev){ XDOWN = (ev.target""", 1),
  ("""  var t = ev.target.closest ? ev.target.closest('[data-d]') : null; if (!t) return;
  var k = t.getAttribute('data-d'), l = cur(); if (!l) return;
  if (k === 'x') return closeDrawer();""",
   """  var t = ev.target.closest ? ev.target.closest('[data-d]') : null; if (!t) { if (XDOWN) closeDrawer(); return; }   """ + M + """ /* ✕ pressed, the panel redrew under the finger */
  var k = t.getAttribute('data-d'); XDOWN = false; if (k === 'x') return closeDrawer();   /* ✕ first — never behind a lead lookup */
  var l = cur(); if (!l) return;
  if ((k === 'wlmove' || k === 'wlunlink') && W._gcWrongLead) { W._gcWrongLead.drawerAct(k, l, { leads: rawLeads, patchLead: patchLead, by: myName() || myEmail(), done: function(m){ toast(m); if (UI.open === l.id) openDrawer(l.id); redraw(); } }); return; }""",
   "if ((k === 'wlmove' || k === 'wlunlink') && W._gcWrongLead)", 1),
  # 10. Notes & activity: the two buttons (admin / office)
  ("""'<div class="row"><button type="button" class="b" data-d="lognote">📝 Add a note / log a call</button></div>'""",
   """'<div class="row"><button type="button" class="b" data-d="lognote">📝 Add a note / log a call</button>' + (W._gcWrongLead ? W._gcWrongLead.drawerBtns(l) : '') /* patch WRONGLEAD */ + '</div>'""",
   "(W._gcWrongLead ? W._gcWrongLead.drawerBtns(l) : '') /* patch WRONGLEAD */", 1),
  # 11. Leads ⋯ More: the pick-the-lead list
  ("""    + (adm && W._gcLeadKeep ? it('data-gcl-restoreprio',""",
   """    + (W._gcWrongLead && W._gcWrongLead.canFix() && W._gcWrongLead.pickCount() ? it('data-gcl-gcmsgpick', '📨 GC message — pick the lead (' + W._gcWrongLead.pickCount() + ')', 'Notes from a bid that were not put on a lead because it was not certain which lead they belong to') : '')   """ + M + """
    + (adm && W._gcLeadKeep ? it('data-gcl-restoreprio',""",
   "it('data-gcl-gcmsgpick'", 1),
]

n = edit(TARGET, PAIRS)
hub = os.path.join(ROOT, 'tools', 'leadsui_hub.js')
n2 = edit(hub, [(LOST_A, LOST_B, LOST_B, 1)]) if os.path.exists(hub) and os.path.abspath(TARGET) == os.path.join(ROOT, 'index.html') else 0
print('WRONGLEAD: patched' if (n or n2) else 'WRONGLEAD: already patched')
