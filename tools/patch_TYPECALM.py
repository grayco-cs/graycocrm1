#!/usr/bin/env python3
"""patch TYPECALM (owner 12/23, iPhone on the road, ＋ Add job: "Everything is very slow and can't add into in here, it's froze"):
1. On a phone, while the cursor is in a box to type in, the screen / badge / sweep loops wait (the gate 📐 PlanBuilder and the Estimate Builder
   already use). Saves, the outbox, every sync engine and sign-in keep running, and one-time timers (a form's own autosave) are never held.
2. The "New To-Do / Follow-up from" card no longer lies over the phone app: it covered buttons (a tap on ＋ Add job landed on the card).
   The item is on ✅ To-Do and its count, as before; on a computer the card stays.
3. A form opened on the phone gets its ‹ Back bar in the same moment it is drawn. It came a frame or more later (over half a second on a busy
   phone): the whole form moved down under the finger, so a tap on Customer name landed on the text above it and nothing could be typed.
4. That form keeps its place: the room for the floating ‹ Back (60 px, up to a second later) is not added to a form that has its own Back bar,
   and the room at the bottom is there from the start.
5. The Field Home under an open form is not rebuilt (0.6-0.8 s each time on a busy phone); it is brought up to date as soon as the form closes.
6. The to-do box ("Add a to-do") and the bid portal search keep what is being typed, and the cursor, when their page is drawn again.
7. A panel opened on the phone (🧾 Log expense …) becomes its full page with the ‹ Back bar in the same moment, so its boxes do not jump.
8. 🧾 Log expense: the PO row and the receipt row are in the form from the start (they came 0.4 s later and pushed Store and Price down).
Off (1, 5): localStorage gc_typecalm_off = '1'. Test: tools/tests/test_ADDJOBPHONE.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = os.path.join(root, 'index.html')
R = [("  try { PQ.eb = !pqOnV && pqEBUp(); if (PQ.eb) pqOnV = true; } catch (e) { PQ.eb = false; }   /* patch ESTLAG */\n",
      "  try { PQ.eb = !pqOnV && pqEBUp(); if (PQ.eb) pqOnV = true; } catch (e) { PQ.eb = false; }   /* patch ESTLAG */\n  try { PQ.typ = !pqOnV && pqTyping(); if (PQ.typ) pqOnV = true; } catch (e) { PQ.typ = false; }   /* patch TYPECALM */\n"),
     ("var pqEBAt = 0, PQ_EB_MS = 5000,",
      """/* patch TYPECALM: a phone with the cursor in a box to type in: the background loops wait until the person is done with the box */
var tcOff = false; try { tcOff = W.localStorage.getItem('gc_typecalm_off') === '1'; } catch (e) {}
function pqTyping(){
  if (tcOff || !ppPhone()) return false; var a = D.activeElement; if (!a) return false;
  return a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable === true || (a.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|file|image|range|color|hidden)$/i.test(a.type || ''));
}
W._gcFormUp = function(){ try { return !tcOff && ppPhone() && !!D.querySelector('body > .gc-fh-sheet, body > .gc-ra-sheet'); } catch (e) { return false; } };   /* a form lies over the Field Home: the Home is not rebuilt under it */
try { D.addEventListener('focusin', function(){ pqOnAt = 0; try { if (pqTyping()) pqTick(); } catch (e) {} }, true); } catch (e) {}
var pqEBAt = 0, PQ_EB_MS = 5000,"""),
     ("else if (repeat ? pb.ms < 60000 : pb.ms >= 1000) {", "else if (repeat ? pb.ms < 60000 : pb.ms >= 1000 && !PQ.typ) {"),
     ("  on: function(){ return !PQ.boot && pqOn(); },", "  on: function(){ return !PQ.boot && pqOn() && !PQ.typ; }, typing: function(){ return pqOn() && !!PQ.typ; },"),
     ("  if (vas() || !authEmail() || D.getElementById('gc-auth-email')) { if (el) el.remove(); return; }\n  var l = forMe();",
      "  if (vas() || !authEmail() || D.getElementById('gc-auth-email') || D.documentElement.classList.contains('_fieldmode')) { if (el) el.remove(); return; }   /* patch TYPECALM: never over the phone app */\n  var l = forMe();"),
     ("    var mb = new MO(function(ms){\n      var hit = false;\n",
      "    var mb = new MO(function(ms){\n      var hit = false;\n      if (H.classList.contains('gc-pu-app')) ms.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes, function(n){ if (n.nodeType === 1 && n.isConnected && /(^|\\s)gc-(ra|fh)-sheet(\\s|$)/.test(String(n.className || ''))) try { sheetPage(n); } catch (e) {} else if (n.nodeType === 1 && n.isConnected && n.style && n.style.position === 'fixed' && !n.classList.contains('gc-pu-page')) try { if (pageable(n)) { genericPage(n); genericPage(n); } } catch (e) {} }); });   /* patch TYPECALM: before it is drawn, so the form never moves under the finger */\n"),
     ("  if (layer.id === 'gcuOv') return true;\n  var st = safeTop();", "  if (layer.id === 'gcuOv') return true;\n  if (layer.classList.contains('gc-pu-sheet') && layer.querySelector('.gc-pu-back')) return true;   /* patch TYPECALM: its own ‹ Back bar; no second Back, no 60 px pushed in later */\n  var st = safeTop();"),
     ("o.className = 'gc-fh-sheet'; o.setAttribute('data-gc-keep', '1');", "o.className = 'gc-fh-sheet' + (D.documentElement.classList.contains('gc-fs-ph') ? ' gc-fs-tbpad' : '');   /* patch TYPECALM */ o.setAttribute('data-gc-keep', '1');"),
     ("o.className = 'gc-ra-sheet' + (cls ? ' ' + cls : '');", "o.className = 'gc-ra-sheet' + (cls ? ' ' + cls : '') + (D.documentElement.classList.contains('gc-fs-ph') ? ' gc-fs-tbpad' : '');   /* patch TYPECALM */"),
     ("function flCovered(){ try { var L", "function flCovered(){ try { if (typeof W._gcFormUp === 'function' && W._gcFormUp()) return true;   /* patch TYPECALM */ var L"),
     ("  loadPlanDocs();\n  var m = model(); progressLines(m);", "  if (el.firstChild && typeof W._gcFormUp === 'function' && W._gcFormUp()) { render.__tcF = render.__tcF || !!force; if (!render.__tcQ) { var tcAgain = function(){ if (W._gcFormUp()) { render.__tcQ = later(tcAgain, 500); return; } var f = render.__tcF; render.__tcQ = 0; render.__tcF = false; render(f); }; render.__tcQ = later(tcAgain, 500); } return; }   /* patch TYPECALM: not under an open form; right after it */\n  loadPlanDocs();\n  var m = model(); progressLines(m);"),
     ("  var st = state();\n  host.innerHTML = '';\n  root = D.createElement('div'); root.className = 'td2 td2-' + kind",
      "  /* patch TYPECALM: the page was swapped under a to-do being typed: the same box goes back, words and cursor kept */\n  var kept = ensureRoot.kept && ensureRoot.kept[kind], kq = kept && !kept.isConnected && kept.querySelector('.td2-qin');\n  if (kq && s(kq.value) && Date.now() - (kq.__tcAt || 0) < 60000) { var kon = kq.__tcOn; host.innerHTML = ''; host.appendChild(kept); if (kon) try { kq.focus({ preventScroll: true }); } catch (e) {} return kept; }\n  var st = state();\n  host.innerHTML = '';\n  root = D.createElement('div'); root.className = 'td2 td2-' + kind"),
     ("  wire(root);\n  root.__sig = '';\n  return root;", "  wire(root);\n  (ensureRoot.kept = ensureRoot.kept || {})[kind] = root;   /* patch TYPECALM */\n  root.__sig = '';\n  return root;"),
     ("    qin.addEventListener('input', function(){ preview(root); });", "    qin.addEventListener('input', function(){ qin.__tcAt = Date.now(); qin.__tcOn = true; preview(root); });\n    qin.addEventListener('blur', function(){ if (qin.isConnected) qin.__tcOn = false; });   /* patch TYPECALM */"),
     ("qv = q ? q.value : ''; var n2 = bidFlow(); var q2 = n2 && n2.querySelector('[data-ps-q]'); if (q2 && qv) { q2.value = qv; filterRows(n2, qv); }",
      "qv = q ? q.value : '', qon = !!q && D.activeElement === q; var n2 = bidFlow(); var q2 = n2 && n2.querySelector('[data-ps-q]'); if (q2 && qv) { q2.value = qv; filterRows(n2, qv); } if (q2 && qon) { try { q2.focus({ preventScroll: true }); q2.setSelectionRange(qv.length, qv.length); } catch (e) {} }   /* patch TYPECALM */"),
     ("  var w = function(){ var r = f.apply(this, arguments); ST(function(){ try { enhanceField(); } catch (e) {} }, 40); return r; };", "  var w = function(){ var r = f.apply(this, arguments); try { enhanceField(); } catch (e) {} /* patch TYPECALM: at once */ ST(function(){ try { enhanceField(); } catch (e) {} }, 40); return r; };"),
     ("    ST(function(){ try { enhanceExpense(); } catch (e) {} }, 30);", "    try { enhanceExpense(); } catch (e) {}   /* patch TYPECALM: at once */\n    ST(function(){ try { enhanceExpense(); } catch (e) {} }, 30);")]
def run(f, must):
    t = open(f, encoding='utf-8', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        c = t.count(a)
        if c == 0 and not must: continue
        if c != 1: sys.exit('TYPECALM: %s: %d of: %s' % (f, c, a[:90]))
        t = t.replace(a, b); n += 1
    if n: open(f, 'w', encoding='utf-8', newline='').write(t)
    return n
n = run(p, True)
for f in ('phoneui_block.html', 'roleapps.js', 'phonesimple.js'): n += run(os.path.join(root, 'tools', f), False)
print('TYPECALM patched (%d)' % n if n else 'TYPECALM already patched')
