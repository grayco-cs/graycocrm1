#!/usr/bin/env python3
"""TODOJUMP2: the To-Do's top blocks "lagging back and forth" (owner screenshot: 📥 Needs a job · 📬 Waiting on a reply ·
🔧 Owner setup · 📧 Receipts e-mailed in).
Cause (tools/tests/test_TODOJUMP2.mjs, offline harness, made-up data, owner on a desk): three add-ons each insisted that
THEIR block is the one RIGHT before the To-Do list -- OWNERTODO's 🔧 bar (next sibling === the list, every 1.5 s), OWNERTODO's
📧 receipts chip (the same rule) and SENTLOG's 📬 chip (next sibling === the 📧 chip, every 2 s). Each tick one satisfied its
rule by moving its block, which broke another's rule, so 📬 and 🔧 swapped places for ever (~1.6 block moves a second). The
📧 chip also compared host.innerHTML to its own string (the browser writes `data-mm-open=""`), so it re-wrote itself every tick.
Fix: one owner for the order. window._gcTodoSlot(host, mount) keeps the blocks in ONE fixed order (📥 Needs a job, 🧾 No PO,
📬 Waiting on a reply, 🔧 Owner setup, 📧 Receipts e-mailed in) right above the list, and moves nothing while that order holds;
MONEY, POGUARD, SENTLOG and OWNERTODO place their block through it. The 📧 chip re-renders only when its text changes.
No new timers, nothing read from or written to the cloud. Console: _gcTodoSlot.state()
"""
import sys, os
P = os.path.join(sys.argv[1] if len(sys.argv) > 1 else '.', 'index.html')
s = open(P, encoding='utf-8').read()
MARK = '__GC_PATCH_TODOJUMP2__'
if MARK in s:
    print('already patched'); sys.exit(0)

def rep(old, new, label):
    global s
    n = s.count(old)
    assert n == 1, '%s: anchor found %d times' % (label, n)
    s = s.replace(old, new)


# 0. the helper, in its own script right before OWNERTODO's
rep('<script id="gc-patch-ownertodo">\n', '''<script id="gc-patch-todojump2">
/* __GC_PATCH_TODOJUMP2__ — ONE OWNER FOR THE ORDER OF THE TO-DO'S TOP BLOCKS (owner: "lagging back and forth here").
   Several add-ons each wanted THEIR block to be the one right before the To-Do list and moved it there every 1.5-2 s, which
   moved the others' out of place: the blocks swapped for ever. _gcTodoSlot(host, mount) puts them in ONE order right above the
   list and moves nothing while that order holds. Used by MONEY (📥), POGUARD (🧾), SENTLOG (📬), OWNERTODO (🔧, 📧). */
(function(){
if (window.__GC_PATCH_TODOJUMP2__) return; window.__GC_PATCH_TODOJUMP2__ = true;
var D = document, ORDER = ['gc-money-needs', 'gc-poguard-chip', 'gc-sl-todo', 'gc-ot', 'gc-mm'], N = { checks: 0, moves: 0 };
function slot(host, mount){
  var par = mount && mount.parentElement; if (!host || !par) return false;
  N.checks++;
  var list = ORDER.indexOf(host.id) < 0 ? [host] : ORDER.map(function(id){ return id === host.id ? host : D.getElementById(id); }).filter(function(e){ return e && (e === host || e.parentElement === par); });
  var good = true, prev = null;
  for (var i = 0; i < list.length && good; i++) {
    var e = list[i];
    if (e.parentElement !== par || !(e.compareDocumentPosition(mount) & 4) || (prev && !(prev.compareDocumentPosition(e) & 4))) good = false;
    prev = e;
  }
  if (good) return true;
  list.forEach(function(e){ par.insertBefore(e, mount); });   /* all at once, in order, right above the list */
  N.moves++;
  return true;
}
window._gcTodoSlot = slot;
slot.order = ORDER; slot.state = function(){ return { checks: N.checks, moves: N.moves, order: ORDER.slice() }; };
})();
</script>
<script id="gc-patch-ownertodo">
''', 'helper')

# 1. OWNERTODO 🔧 bar
rep('''  var anchor = D.getElementById('gc-exp2-todo');
  var before = anchor && anchor.parentElement === mount.parentElement ? anchor : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before);
  var sig = JSON.stringify([OS.done, OS.checks]);''', '''  if (W._gcTodoSlot) W._gcTodoSlot(host, mount); else {   /* patch TODOJUMP2: one owner for the order */
  var anchor = D.getElementById('gc-exp2-todo');
  var before = anchor && anchor.parentElement === mount.parentElement ? anchor : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before); }
  var sig = JSON.stringify([OS.done, OS.checks]);''', 'ownertodo bar')

# 2. OWNERTODO 📧 chip (+ re-render only on a real change)
rep('''  var before = D.getElementById('gc-exp2-todo'); before = before && before.parentElement === mount.parentElement ? before : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before);''',
    '''  if (W._gcTodoSlot) W._gcTodoSlot(host, mount); else {   /* patch TODOJUMP2 */
  var before = D.getElementById('gc-exp2-todo'); before = before && before.parentElement === mount.parentElement ? before : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before); }''', 'ownertodo mm')
rep('''  if (host.innerHTML !== html) host.innerHTML = html;
}
function jobOptions(sel){''', '''  if (host.__tjSig !== html) { host.__tjSig = html; host.innerHTML = html; }   /* patch TODOJUMP2: innerHTML never reads back the same string ("data-mm-open") -- it was re-written every tick */
}
function jobOptions(sel){''', 'ownertodo mm sig')

# 3. MONEY 📥 Needs a job
rep('''  if (host.parentElement !== mount.parentElement) mount.parentElement.insertBefore(host, mount);
  var html = '<button type="button" data-mn="needs"''', '''  if (W._gcTodoSlot) W._gcTodoSlot(host, mount); else if (host.parentElement !== mount.parentElement) mount.parentElement.insertBefore(host, mount);   /* patch TODOJUMP2 */
  var html = '<button type="button" data-mn="needs"''', 'money')

# 4. POGUARD 🧾 No PO
rep('''  if (host.parentElement !== mount.parentElement) mount.parentElement.insertBefore(host, mount);
  var html = '<button type="button" data-pgc="1"''', '''  if (W._gcTodoSlot) W._gcTodoSlot(host, mount); else if (host.parentElement !== mount.parentElement) mount.parentElement.insertBefore(host, mount);   /* patch TODOJUMP2 */
  var html = '<button type="button" data-pgc="1"''', 'poguard')

# 5. SENTLOG 📬 Waiting on a reply
rep('''  var anchor = D.getElementById('gc-mm') || D.getElementById('gc-exp2-todo');
  var before = anchor && anchor.parentElement === mount.parentElement ? anchor : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before);''',
    '''  if (W._gcTodoSlot) W._gcTodoSlot(host, mount); else {   /* patch TODOJUMP2 */
  var anchor = D.getElementById('gc-mm') || D.getElementById('gc-exp2-todo');
  var before = anchor && anchor.parentElement === mount.parentElement ? anchor : mount;
  if (host.parentElement !== mount.parentElement || host.nextElementSibling !== before) mount.parentElement.insertBefore(host, before); }''', 'sentlog')

open(P, 'w', encoding='utf-8').write(s)
print('patched')
