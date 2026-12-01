# LEADSLAG (owner 12/1, a screenshot of the top of Leads: "theres lags up here").
# Measured on the made-up live-size world (222 leads incl. 5 waiting, 550 jobs, a 700 KB gc_office_tasks), admin, 1440x900:
# every redraw of the Leads hub (a chip, a search, a sync) set hub.innerHTML, which wiped what other patches had put in the hub
# (➕ Lead from an e-mail or website, ❓ Same job?, 📨 Waiting strip, 🚨 Leads at risk card, the toolbar's 📞 Google calls /
# 📊 LSA by month / 📞 Log a phone call / 📋 Call script). Each came back 0.9-2 s later on its own timer, in whatever order the
# timers fired, so the toolbar, chips and cards jumped down and up after every click (CLS ~1.0 in 8 chip clicks).
#   1. the hub redraw changes only the parts that changed; the other patches' blocks stay where they are (never re-inserted)
#   2. LEADMAKE 📨 Waiting strip: repainted when something it shows changed (leads, the hub, the drawer, who), not rebuilt every
#      1.2 s; the role checks once per paint; it stands just before the toolbar (where it already showed) and is never moved
#      when it is already there
#   3. LEADWATCH 🚨 Leads at risk card: was moved onto itself every paint (insertBefore(box, box): a remove + insert each tick,
#      waking every page observer); now left alone when it is in place
#   4. STATUSFIX's click listener read document.documentElement.textContent (25 MB: the page with its scripts) on a click that
#      landed on the page itself (0.3-0.7 s a click); the page / body are skipped (they never hold a status word)
# Usage: python3 tools/patch_LEADSLAG.py   (from the repo root; each anchor must occur exactly once)
p = 'index.html'; s = open(p, encoding='utf-8').read()
assert '__GC_PATCH_LEADSLAG__' not in s, 'LEADSLAG is applied already'

def once(a, b):
    global s
    n = s.count(a)
    assert n == 1, (n, a[:90])
    s = s.replace(a, b)

# 1. the Leads hub: only the changed parts are drawn; other patches' blocks stay put
once("function redraw(){ HUB_SIG = ''; FORCE = true; mount(); FORCE = false; }",
r"""/* __GC_PATCH_LEADSLAG__ (owner 12/1 "theres lags up here"): a redraw changes only the parts of the hub whose drawing changed; what other
   patches put in the hub (➕ Lead from an e-mail, ❓ Same job?, 📨 Waiting, 🚨 Leads at risk, the toolbar's 📞 Google calls …) stays where
   it is. Before, hub.innerHTML wiped them on every chip / search / sync and each came back 0.9–2 s later: the screen jumped. */
function swapHub(hub, hh){
  var tmp = D.createElement('div'); tmp.innerHTML = hh;
  var fresh = Array.prototype.slice.call(tmp.childNodes), kids = Array.prototype.slice.call(hub.childNodes);
  function idIn(id){ try { return !!tmp.querySelector('#' + (W.CSS && W.CSS.escape ? W.CSS.escape(id) : id)); } catch (e) { return true; } }
  function keyOf(n){ return n.nodeType === 1 ? (n.id ? '#' + n.id : '.' + String(n.className || n.nodeName).split(' ')[0]) : '#text'; }
  var foreign = [], pool = {}, keysNew = {}, want = [], seen = {};
  kids.forEach(function(n, i){
    if (n.nodeType === 1 && n.__gcSec != null) { (pool[n.__gcSec] = pool[n.__gcSec] || []).push(n); return; }
    if (n.nodeType === 1 && n.id && n.hasAttribute('data-gc-keep') && !idIn(n.id)) { var an = []; for (var j = i + 1; j < kids.length; j++) if (kids[j].nodeType === 1 && kids[j].__gcSec != null) an.push(keyOf(kids[j])); foreign.push({ n: n, an: an }); }
  });
  fresh.forEach(function(f){ keysNew[keyOf(f)] = 1; });
  function emitFor(k){ foreign.forEach(function(x){ if (x.done) return; var a = x.an.filter(function(q){ return keysNew[q]; })[0]; if (a === k) { x.done = 1; want.push(x.n); } }); }
  fresh.forEach(function(f){
    var k = keyOf(f); if (!seen[k]) { seen[k] = 1; emitFor(k); }
    if (f.nodeType !== 1) { want.push(f); return; }
    var h = f.outerHTML, old = pool[h] && pool[h].shift();
    if (old) { want.push(old); return; }
    f.__gcSec = h; want.push(f);
  });
  foreign.forEach(function(x){ if (!x.done) want.push(x.n); });
  /* other patches' things inside a part drawn anew (the toolbar's own buttons): carried into the new part, same order */
  Object.keys(pool).forEach(function(h){ pool[h].forEach(function(o){
    var ks = Array.prototype.slice.call(o.querySelectorAll('[data-gc-keep][id]')).filter(function(x){ var up = x.parentElement && x.parentElement.closest('[data-gc-keep][id]'); return !(up && o.contains(up)) && !idIn(x.id); });
    ks.forEach(function(x){
      var par = x.parentElement, c = par && (par.id ? '#' + par.id : par.classList.length ? '.' + par.classList[0] : ''); if (!c) return;
      for (var i = 0; i < want.length; i++) { var w = want[i]; if (w.nodeType !== 1 || w.__gcSec == null || w === o) continue; var dst = w.matches(c) ? w : w.querySelector(c); if (dst) { dst.appendChild(x); return; } }
    });
  }); });
  kids.forEach(function(n){ if (want.indexOf(n) < 0 && n.parentNode === hub) hub.removeChild(n); });
  var ref = hub.firstChild;
  want.forEach(function(n){ if (n === ref) { ref = ref.nextSibling; return; } hub.insertBefore(n, ref); });
  while (ref) { var nx = ref.nextSibling; hub.removeChild(ref); ref = nx; }
}
function redraw(){ HUB_SIG = ''; FORCE = true; mount(); FORCE = false; }""")
once("held(function(){ hub.innerHTML = hh; try { if (W._gcLeadsChips) W._gcLeadsChips.mount(hub); } catch (e) {} });",
     "held(function(){ try { swapHub(hub, hh); } catch (e) { hub.innerHTML = hh; } try { if (W._gcLeadsChips) W._gcLeadsChips.mount(hub); } catch (e) {} });   /* patch LEADSLAG */")

# 2. LEADMAKE: the strip / box repainted on change; roles once per paint; the strip before the toolbar, never moved when in place
once("  var w = list().filter(canSee).sort(function(a, b){ return sentAt(b) - sentAt(a); });",
     "  var seeAll = isAdmin() || isOffice(), w = list().filter(function(l){ return seeAll || sentToMe(l); }).sort(function(a, b){ return sentAt(b) - sentAt(a); });   /* patch LEADSLAG: the role once per paint */")
once("  if (top && top.parentElement) { if (top.nextSibling !== have) top.insertAdjacentElement('afterend', have); } else if (have.parentElement !== hub) hub.insertBefore(have, hub.firstChild);",
     "  if (top && top.parentElement) { if (top.nextSibling !== have) top.insertAdjacentElement('afterend', have); }\n"
     "  else {   /* patch LEADSLAG: just before the toolbar (.gclu-top), where it showed; left alone when only other kept blocks sit between */\n"
     "    var t2 = null; for (var c = hub.firstElementChild; c; c = c.nextElementSibling) if (c.classList && c.classList.contains('gclu-top')) { t2 = c; break; }\n"
     "    if (!t2) { if (have.parentElement !== hub) hub.insertBefore(have, hub.firstChild); }\n"
     "    else { var inPl = have.parentElement === hub, n2 = have.nextElementSibling; if (inPl) { while (n2 && n2 !== t2 && n2.hasAttribute('data-gc-keep')) n2 = n2.nextElementSibling; inPl = n2 === t2; } if (!inPl) hub.insertBefore(have, t2); }\n"
     "  }")
once("function paint(){ try { paintBox(); } catch (e) {} try { paintStrip(); } catch (e) {} }",
     "/* patch LEADSLAG: painted when something it shows changed (the leads, the hub, the drawer and its lead, who) — the 1.2 s tick only\n"
     "   compares that (a full paint at least every 15 s all the same) */\n"
     "var LM_SIG = '', LM_AT = 0, LM_ARR = null, LM_GEN = 0, LM_IDS = 0;\n"
     "function lmKey(){\n"
     "  var L = W._crm && W._crm.leads; if (L !== LM_ARR) { LM_ARR = L; LM_GEN++; }\n"
     "  var hub = D.getElementById('gc-leads-hub'), d = D.getElementById('gcl-drawer'), st = D.getElementById('gc-lm-strip'), bx = D.getElementById('gc-lm-box');\n"
     "  var nid = function(n){ return n ? (n.__gcLmId || (n.__gcLmId = ++LM_IDS)) : 0; };\n"
     "  return [LM_GEN, L ? L.length : -1, nid(hub), hub && hub.getClientRects().length ? 1 : 0, st ? (st.parentElement === hub ? 1 : 2) : 0, nid(d), d && d.getClientRects().length ? 1 : 0, openId(), bx ? (bx.parentElement === d ? 1 : 2) : 0, myEmail(), vas() ? 1 : 0].join('|');\n"
     "}\n"
     "function paint(force){\n"
     "  var k = ''; try { k = lmKey(); } catch (e) { k = ''; }\n"
     "  var now = Date.now(); if (force !== true && k && k === LM_SIG && now - LM_AT < 15000) return;\n"
     "  LM_SIG = k; LM_AT = now;\n"
     "  try { paintBox(); } catch (e) {} try { paintStrip(); } catch (e) {}\n"
     "  try { LM_SIG = lmKey(); } catch (e) {}\n"
     "}")
once("function paintSoon(){ ST.call(W, paint, 60); ST.call(W, paint, 700); }",
     "function paintNow(){ paint(true); }\n"
     "function paintSoon(){ ST.call(W, paintNow, 60); ST.call(W, paintNow, 700); }")
once("canAct: canAct, canSee: canSee, paint: paint, boxHtml: boxHtml",
     "canAct: canAct, canSee: canSee, paint: paintNow, boxHtml: boxHtml")

# 3. LEADWATCH: the 🚨 card is not moved onto itself
once("  if (box.parentElement !== parent || (before && box.nextSibling !== before)) parent.insertBefore(box, before || parent.firstChild);",
     "  if (box.parentElement !== parent || (before && before !== box && box.nextSibling !== before)) parent.insertBefore(box, before || parent.firstChild);   /* patch LEADSLAG: before === box: in place */")
once("    place('gc-lw-card', top ? top.parentElement : null, top ? top.nextSibling : null, L, 'leads');",
     "    var lwBefore = top ? top.nextSibling : null, lwHave = D.getElementById('gc-lw-card');   /* patch LEADSLAG: in place when only other kept blocks sit between the toolbar and it */\n"
     "    if (top && lwHave && lwHave.parentElement === top.parentElement) { var q = top.nextSibling; while (q && q !== lwHave && q.nodeType === 1 && q.hasAttribute('data-gc-keep')) q = q.nextSibling; if (q === lwHave) lwBefore = lwHave; }\n"
     "    place('gc-lw-card', top ? top.parentElement : null, lwBefore, L, 'leads');")

# 4. STATUSFIX: a click on the page itself does not read the whole page's text
once("      var x = a + ' ' + (d < 2 ? String(t.textContent || '').slice(0, 60) : '');",
     "      if(t === document.documentElement || t === document.body) break;   /* patch LEADSLAG: never the whole page's text (25 MB with the scripts) */\n"
     "      var x = a + ' ' + (d < 2 ? String(t.textContent || '').slice(0, 60) : '');")

open(p, 'w', encoding='utf-8').write(s); print('LEADSLAG applied')
