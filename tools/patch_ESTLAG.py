#!/usr/bin/env python3
"""Idempotent patch ESTLAG (owner 12/3, iPhone, 📐 Estimates → Estimate tab, a new blank estimate):
"Lagging not working and the autosave is skipping" — the page wider than the phone (Customer/GC, Date, Job type cut off).

Measured (tools/tests/test_ESTLAG.mjs; iPhone profile, office-sized data, CPU slowed 4x like a phone) on r84 … r90:
the same on every build — none of today's releases (PORTALFIX, SCHEDSYNC, AWARDSUB, ESTOPENRACE, DOCUNIFY) made it:
  · typing: every key waited 0.1-0.5 s (worst 1-2 s), ~110 long tasks in 25 s. Not the builder: the CRM's background
    loops (badge counts, the To-Do build, the envcomp / EPA sweeps, the screen sweeps, the page scans …) keep waking
    every 0.25-3 s while a person types into the builder. PBQUIET already parks them while 📐 PlanBuilder is on
    screen, but on purpose not while the Estimate Builder is open.
  · autosave: the builder's own as-you-type save (open tabs + the draft) waited for a 400 ms pause in typing — each
    key restarted its timer, so while a person kept typing it never ran ("skipping"); the 4 s "Saved ✓" autosave ran
    late and the seconds counter jumped because the thread was busy.
  · the width: on a phone the builder is a full-screen page (phone UI: left 0 / right 0 / width auto), but the
    📐-tab rule (#gc-est-overlay.gc-rp-tab: right auto !important) out-ranks it, so the page took its content's width
    (690 px on a 390 px iPhone) — every row past the right edge.
Fix:
1. PBQUIET's background gate also closes while the Estimate Builder is being worked in (a key, a tap or typing inside it
   in the last 5 s): the same parked screen / badge / sweep loops and held one-shots, resumed one per idle slice when the
   person stops for 5 s or leaves. The builder's own scripts (the builder, its autosave and "Saved ✓" — patch RP — and
   the est* / bid-estimate patches) keep running; saves, the outbox, every sync engine stay as they always were (PBQUIET's
   keep list). No new timers.
2. The builder's as-you-type saves (open tabs + draft) run at least every 2 s while typing (a pause still saves as before).
3. Phone: the builder page is the screen's width (right 0 wins back), the action bar wraps.
"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '__GC_PATCH_ESTLAG__'
if MARK in t: print('ESTLAG: already patched'); sys.exit(0)
def once(old, new):
    global t
    n = t.count(old); assert n == 1, ('ESTLAG anchor', n, old[:100]); t = t.replace(old, new)

# 1a. the gate: on while the Estimate Builder is being worked in
once("""  try { pqOnV = D.visibilityState === 'hidden' || pqPBUp(); } catch (e) { pqOnV = false; }
  return pqOnV;
}""",
"""  try { pqOnV = D.visibilityState === 'hidden' || pqPBUp(); } catch (e) { pqOnV = false; }
  try { PQ.eb = !pqOnV && pqEBUp(); if (PQ.eb) pqOnV = true; } catch (e) { PQ.eb = false; }   /* patch ESTLAG */
  return pqOnV;
}
/* __GC_PATCH_ESTLAG__: the Estimate Builder is being worked in (a key, a tap or typing inside it in the last 5 s) — the
   background screen / badge / sweep loops wait, as for 📐 PlanBuilder. The builder's own scripts keep running. */
var pqEBAt = 0, PQ_EB_MS = 5000, PQ_EB_KEEP = /^gc-patch-(rp|est[a-z0-9]*|bidest|pbest)$|^anon:.*(Estimate Builder|ESTIMATE BUILDER|SEED DATA|_estHTML)/;
try { ['keydown', 'input', 'pointerdown'].forEach(function(n){ D.addEventListener(n, function(ev){ try { var x = ev.target; if (x && x.closest && x.closest('#gc-est-overlay')) pqEBAt = Date.now(); } catch (e) {} }, { capture: true, passive: true }); }); } catch (e) {}
function pqEBUp(){
  if (!pqEBAt || Date.now() - pqEBAt > PQ_EB_MS) return false;
  var ov = D.getElementById('gc-est-overlay'); return !!(ov && ov.classList.contains('gcv') && ov.isConnected);
}
function pqEBKeep(o){ return !!(PQ.eb && o && PQ_EB_KEEP.test(o)); }""")

# 1b. the builder's own scripts are not parked / held while the gate is on for the builder
once("if (pc !== 'keep' && PQ.on && pqOn()) {",
     "if (pc !== 'keep' && PQ.on && pqOn() && !pqEBKeep(o)) {")
once("if (pc === 'park' && pb.ms < 60000 && PQ.on && pqOn()) pqPark(pb);",
     "if (pc === 'park' && pb.ms < 60000 && PQ.on && pqOn() && !pqEBKeep(o)) pqPark(pb);")
once("pqReg.forEach(function(b){ if (b.cls === 'park' && b.ms < 60000) pqPark(b); }); }",
     "pqReg.forEach(function(b){ if (b.cls === 'park' && b.ms < 60000 && !pqEBKeep(b.o)) pqPark(b); }); }")
once("if (c === 'keep' || !(j.ms < 60000)) return false;",
     "if (c === 'keep' || !(j.ms < 60000) || pqEBKeep(o)) return false;")

# 2. the builder's as-you-type saves (the open tabs, 500 ms; the draft, 900 ms): every key restarted their timers, so while a
#    person kept typing neither ran. Now each runs at least every 2 s while typing (a pause still saves at once, as before).
once("function _gcSaveSlotsDebounced(){ if(_gcSlotSaveT) clearTimeout(_gcSlotSaveT); _gcSlotSaveT=setTimeout(_gcSaveSlots, 500); }",
     "function _gcSaveSlotsDebounced(){ var _n=Date.now(); if(_gcSlotSaveT){ if(_n-(_gcSaveSlotsDebounced._t0||_n)>=2000) return; clearTimeout(_gcSlotSaveT); } else _gcSaveSlotsDebounced._t0=_n; _gcSlotSaveT=setTimeout(function(){ _gcSlotSaveT=null; _gcSaveSlots(); }, 500); }   /* patch ESTLAG: at least every 2 s while typing */")
once("function _gcAutoSaveEstimateLiveDebounced(){ if(_gcLiveSaveT) clearTimeout(_gcLiveSaveT); _gcLiveSaveT=setTimeout(_gcAutoSaveEstimateLive, 900); }",
     "function _gcAutoSaveEstimateLiveDebounced(){ var _n=Date.now(); if(_gcLiveSaveT){ if(_n-(_gcAutoSaveEstimateLiveDebounced._t0||_n)>=2000) return; clearTimeout(_gcLiveSaveT); } else _gcAutoSaveEstimateLiveDebounced._t0=_n; _gcLiveSaveT=setTimeout(function(){ _gcLiveSaveT=null; _gcAutoSaveEstimateLive(); }, 900); }   /* patch ESTLAG: at least every 2 s while typing */")

# 4. per key, the builder redrew things nobody sees change: the job name's tab label redrew the (hidden) slot tabs, and that
#    redraw rebuilt the "📄 Proposal template" list (patch PORTALTPL) — new nodes on every key, each re-styled and re-checked
#    by the page's watchers. The tab label now redraws once typing pauses (250 ms); the list is rebuilt only when it changed.
once("if(ejName)ejName.addEventListener('input',()=>{openSlots[activeSlot].label=ejName.value||'Estimate '+(activeSlot+1);renderSlotTabs();});",
     "if(ejName)ejName.addEventListener('input',()=>{openSlots[activeSlot].label=ejName.value||'Estimate '+(activeSlot+1);clearTimeout(ejName._gcTabT);ejName._gcTabT=setTimeout(function(){ try{ renderSlotTabs(); }catch(e){} },250);});   /* patch ESTLAG: the tab label once typing pauses */")
PT_NEW = "  var _h = optsHtml(cur); if (sel.__gcH !== _h || sel.options.length < 2) { sel.innerHTML = _h; sel.__gcH = _h; }   /* patch ESTLAG: only when the list changed */\n  if (sel.value !== cur) sel.value = cur;"
PT_OLD = "  sel.innerHTML = optsHtml(cur);\n  sel.value = cur;"
if t.count(PT_NEW) == 1 and t.count(PT_OLD) == 0: pass   # tools/portaltpl.js already has it (FIELDDOCS embeds that file as is)
else: once(PT_OLD, PT_NEW)

# 5. FORMHOLD ("while a form is open, nothing touches it") measured every box on the page (up to 400 getBoundingClientRect)
#    on every key and every 300 ms. Typing in a box cannot open a form, and the cursor in a box already holds the screen:
#    while the cursor is in a box the boxes are counted at most every 2 s.
once("""    var c=fields().length;
    if(c===lastSeen) sameFor++; else { sameFor=0; lastSeen=c; }""",
     """    var c, _fhNow=Date.now();   /* patch ESTLAG: the cursor in a box — counted at most every 2 s */
    if(lastSeen>=0 && focusedField() && _fhNow-(look._at||0)<2000) c=lastSeen; else { c=fields().length; look._at=_fhNow; }
    if(c===lastSeen) sameFor++; else { sameFor=0; lastSeen=c; }""")

# 6. the company colour strip (patch MULTICO-UI) re-set the page's root attribute and the strip's style every 0.9 s on every
#    screen — each a style change of the whole page. Only when they change now.
once("      strip.style.cssText = 'position:fixed;left:0;right:0;top:0;height:4px;z-index:99970;pointer-events:none;background:' + c.color; }",
     "      var _css = 'position:fixed;left:0;right:0;top:0;height:4px;z-index:99970;pointer-events:none;background:' + c.color; if (strip.__gcCss !== _css) { strip.style.cssText = _css; strip.__gcCss = _css; } }   /* patch ESTLAG: only when it changed */")
once("    D.documentElement.setAttribute('data-gc-co', C.filter());",
     "    var _co = String(C.filter()); if (D.documentElement.getAttribute('data-gc-co') !== _co) D.documentElement.setAttribute('data-gc-co', _co);   /* patch ESTLAG: only when it changed */")

# 3. phone: the builder page is the screen's width; its action bar wraps
CSS = """<style id="gc-patch-estlag-css">/* patch ESTLAG: on a phone the builder is a full-screen page — the 📐-tab rule's right:auto made it as wide as its content */
html.gc-pu-app #gc-est-overlay.gc-rp-tab.gc-pu-page{right:0!important;bottom:var(--gc-pu-tabs,0px)!important;width:auto!important;height:auto!important;max-width:100vw!important}
html.gc-pu-app #gc-est-overlay.gc-pu-page #gc-est-bar{flex-wrap:wrap;min-width:0;max-width:100%;box-sizing:border-box}
html.gc-pu-app #gc-est-overlay.gc-pu-page #gc-est-bar>*{min-width:0;max-width:100%}
html.gc-pu-app #gc-est-overlay.gc-pu-page #gc-est3-acts{flex-wrap:wrap;min-width:0;max-width:100%}
html.gc-pu-app #gc-est-overlay.gc-pu-page #gc-est-wrap{min-width:0;max-width:100%;overflow-x:hidden}
@media(max-width:640px){
/* the builder's own phone rule ".g4{1fr 1fr}" lost to "#gc-est-overlay .g4" (4 columns: Date / Due cut off); fields may shrink */
html #gc-est-overlay .g2,html #gc-est-overlay .g3,html #gc-est-overlay .g4{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
#gc-est-overlay #add-line-form>div[style*="grid-template-columns"]{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important}#gc-est-overlay #add-line-form>div[style*="grid-template-columns"]>.f:first-child{grid-column:1/-1}
#gc-est-overlay .f{min-width:0}#gc-est-overlay .f>input,#gc-est-overlay .f>select,#gc-est-overlay .f>textarea{min-width:0;max-width:100%;box-sizing:border-box}
}
</style>
"""
once('\n</head>\n', '\n' + CSS + '</head>\n')

assert t.count(MARK) == 1
open(p, 'w', encoding='utf-8').write(t)
print('ESTLAG: patched')
