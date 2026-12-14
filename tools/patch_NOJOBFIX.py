#!/usr/bin/env python3
# patch NOJOBFIX (owner 12/14): "this isn't a schedule entry, it says review bid and it's due in 40 days, why am I seeing this"
# (the dark "No job linked — 📋 Review bid: … was added to the schedule without a project. Create project / Skip — just a meeting" box).
#   1. A row with a bid / lead link, a system source, an automation author (Bid review, Pre-bid meetings, …) or a deadline / to-do
#      kind is never asked about — not right after a Save, not in 🔧 Fix schedule items, not in the To-Do "not tied to a job" count.
#   2. The ask only comes right after a PERSON taps Save / Add on a row they made with no job, once per row (remembered on this
#      device); "Skip" is remembered per row (the row leaves 🔧 Fix schedule items too). Never on load / sync.
#   3. The note is the staff palette (white card, no navy), with Create project (name typed in the note — no prompt()), Link a job
#      and Skip. 🔧 Fix schedule items is the staff palette too, and its "Pick a job first" is in-page (no alert()).
#   4. A stale old box still on the page (a saved copy of an older build) is taken down the moment it appears.
#   Server side (netlify/functions/_lib/planscope-io.js): the 📋 Review bid row is written as a deadline / to-do on the bid
#   (type reminder, kind deadline, todo, deadline = the due day), and old "meeting" rows are turned into that once.
# Idempotent: prints "already patched" on a re-run.
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
def rd(p): return open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
def sub(t, a, b, where):
    n = t.count(a)
    assert n == 1, (where, a[:90], n)
    return t.replace(a, b)

t = rd(IDX)
if '__GC_PATCH_NOJOBFIX__' in t:
    print('already patched'); sys.exit(0)

# ── 1. who is asked about ──
t = sub(t, """  function handMade(s){
    if(!s||!s.id||s.deleted||s.archived||s.virtual) return false;""",
"""  /* __GC_PATCH_NOJOBFIX__ (owner 12/14): bid / lead links, system sources, automation authors, deadlines / to-dos: never asked about;
     a row is asked about once (this device) and "Skip" is remembered per row */
  var SYS_BY=/^(bid review|bid coverage|pre-?bid meetings?|planscope|automation|automations|system|server|auto|bid watch|sam\\.gov|bid board)/i;
  function lsGet(k){ try{ return JSON.parse(localStorage.getItem(k)||'{}')||{}; }catch(x){ return {}; } }
  function lsMark(k,id){ try{ var o=lsGet(k); o[id]=Date.now(); var ks=Object.keys(o); if(ks.length>400){ ks.sort(function(a,b){return o[a]-o[b];}).slice(0,ks.length-400).forEach(function(x){ delete o[x]; }); } localStorage.setItem(k, JSON.stringify(o)); }catch(x){} }
  function skipped(s){ return !!(s&&s.id&&(s.noJobOk===true||lsGet('gc_nojob_skip')[s.id])); }
  function sysRow(s){
    if(!s) return true;
    if(s.pid||s.projectId||s.jobId||s.project||s.projectName||s.leadId||s.lead||s.bidJobId||s.bidId||s.prebidKey||s.link||s.bidKey||s.bid||s.opportunityId||s.samId) return true;
    if(s.source && !/^(manual|self)$/i.test(String(s.source))) return true;
    if(s.auto===true||s._autoBookend||s.internal===true||s.staffOnly===true||s.type==='fyi'||s._gcFyi||s.system===true||s.automation) return true;
    if(/^(deadline|todo|to-do|task)$/i.test(String(s.kind||''))||s.deadline||s.isDeadline||s.todo===true) return true;
    if(SYS_T.test(String(s.title||s.task||''))) return true;
    if(SYS_BY.test(String(s.createdBy||s.by||'').trim())) return true;
    return false;
  }
  function handMade(s){
    if(!s||!s.id||s.deleted||s.archived||s.virtual) return false;
    if(sysRow(s)||skipped(s)||lsGet('gc_nojob_asked')[s.id]) return false;""", 'handMade head')

# ── 2. the note: staff palette, Create project / Link a job / Skip ──
i = t.index("  function note(item){\n    var old=document.getElementById('gc-nojob-note');")
j = t.index("  function esc(s){", i)
t = t[:i] + r"""  function note(item){
    var old=document.getElementById('gc-nojob-note'); if(old) old.remove();
    lsMark('gc_nojob_asked', item.id);   /* NOJOBFIX: once per row */
    var title=item.title||item.task||'this schedule item';
    var n=document.createElement('div'); n.id='gc-nojob-note'; n.setAttribute('role','dialog'); n.setAttribute('aria-label','No job linked'); n.setAttribute('data-gc-keep','1');
    n.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--gc-pu-tabs,0px) + 16px);z-index:100080;background:#fff;color:#111827;border:1px solid #e5e7eb;border-left:4px solid #f59e0b;box-shadow:0 10px 28px rgba(15,23,42,.18);border-radius:12px;padding:12px 14px;font:13px Inter,-apple-system,sans-serif;width:min(440px,calc(100% - 32px));box-sizing:border-box';
    var B='border-radius:8px;padding:7px 11px;cursor:pointer;font:600 13px Inter,-apple-system,sans-serif;';
    n.innerHTML='<div style="font-weight:700;font-size:14px;margin-bottom:2px">No job linked</div>'
      +'<div style="color:#4b5563;margin-bottom:10px">“'+esc(title)+'” isn’t tied to a job. Create one for it, link it to a job, or skip if it doesn’t need one.</div>'
      +'<div data-nj-form hidden style="margin-bottom:10px"><input data-nj-name type="text" aria-label="Project name" style="width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:13px Inter,-apple-system,sans-serif;color:#111827;background:#fff"><div data-nj-msg style="color:#b45309;font-size:12px;margin-top:4px" hidden></div></div>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">'
      +(window._gcCreateProjectFromSchedule?'<button type="button" data-nj-create style="'+B+'border:0;background:#16a34a;color:#fff">Create project</button>':'')
      +(window._gcOpenFixSchedule?'<button type="button" data-nj-fix style="'+B+'border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8">Link a job</button>':'')
      +'<button type="button" data-nj-skip style="'+B+'border:1px solid #e5e7eb;background:#f9fafb;color:#374151">Skip — no job needed</button></div>';
    document.body.appendChild(n);
    var tmo=setTimeout(function(){ try{ if(!n.contains(document.activeElement)) n.remove(); }catch(x){} }, 15000);
    function close(){ clearTimeout(tmo); n.remove(); }
    function skip(){ lsMark('gc_nojob_skip', item.id); try{ item.noJobOk=true; }catch(x){} close(); }
    n.addEventListener('click', function(e){ var t=e.target; if(!t||!t.closest) return;
      if(t.closest('[data-nj-skip]')) return skip();
      if(t.closest('[data-nj-fix]')){ close(); try{ window._gcOpenFixSchedule(); }catch(x){} return; }
      if(t.closest('[data-nj-create]')){
        clearTimeout(tmo);
        var f=n.querySelector('[data-nj-form]'), inp=n.querySelector('[data-nj-name]'), msg=n.querySelector('[data-nj-msg]');
        if(f.hidden){ f.hidden=false; inp.value=String(title).replace(/^(meeting|mtg|call)\s*[-:]?\s*/i,'')||title; inp.focus(); inp.select(); t.closest('[data-nj-create]').textContent='Create'; return; }
        var nm=inp.value.trim(); if(!nm){ msg.textContent='Enter a project name.'; msg.hidden=false; inp.focus(); return; }
        try{ window._gcCreateProjectFromSchedule(nm, null); }catch(x){}
        lsMark('gc_nojob_skip', item.id); close();
      }
    });
    n.addEventListener('keydown', function(e){ if(e.key==='Escape') skip(); else if(e.key==='Enter'&&e.target&&e.target.matches&&e.target.matches('[data-nj-name]')){ var c=n.querySelector('[data-nj-create]'); if(c) c.click(); } });
  }
  /* NOJOBFIX: a stale old full-screen box (a saved copy of an older build) comes down the moment it appears — watches only the
     page's own top-level children, no timers, no cloud */
  function killOld(el){ try{ if(el&&el.nodeType===1&&el.querySelector&&el.querySelector('#_npNo,#_npYes')) el.remove(); }catch(x){} }
  function sweepOld(){ try{ Array.prototype.slice.call(document.body?document.body.children:[]).forEach(killOld); }catch(x){} }
  function nativeMO(){ try{ var g=new window.MutationObserver(function(){}), n=g._n||g, K=n.constructor; while(K&&Object.getPrototypeOf(K)&&Object.getPrototypeOf(K)!==Function.prototype) K=Object.getPrototypeOf(K); try{ if(g.disconnect) g.disconnect(); }catch(x){} return typeof K==='function'&&K.prototype&&K.prototype.observe?K:window.MutationObserver; }catch(x){ return window.MutationObserver; } }   /* the page's observer governors hold callbacks back while someone is busy */
  try{ var MO=nativeMO(), mo=new MO(function(ms){ ms.forEach(function(m){ Array.prototype.forEach.call(m.addedNodes||[], killOld); }); });
    if(document.body){ mo.observe(document.body,{childList:true}); sweepOld(); } else document.addEventListener('DOMContentLoaded', function(){ mo.observe(document.body,{childList:true}); sweepOld(); }); }catch(x){}
""" + t[j:]
t = sub(t, "  window._gcNoJobCheck = { handMade: handMade };",
           "  window._gcNoJobCheck = { handMade: handMade, sysRow: sysRow, skipped: skipped };", 'export')

# ── 3. 🔧 Fix schedule items / To-Do count: no system rows, no skipped rows ──
t = sub(t, "    return sched.filter(function(e){ return e && e.date && !e.pid; });",
           "    var C=window._gcNoJobCheck; return sched.filter(function(e){ return e && e.date && !e.pid && !e.deleted && !e.archived && !(C && (C.sysRow(e) || C.skipped(e))); });   /* NOJOBFIX: bid / lead / system rows and skipped rows are not orphans */", 'orphans')

# restyle the fixer (staff palette) + in-page "pick a job first"
i = t.index("  window._gcOpenFixSchedule = function(){")
j = t.index("  console.log('[GC] Schedule orphan fixer ready.');", i)
blk = t[i:j]
R = [
 ("background:rgba(6,12,20,0.94)", "background:rgba(17,24,39,0.45)"),
 ("card.style.cssText='background:#0f2440;border:1px solid #1e3a5f;", "card.style.cssText='background:#fff;color:#111827;box-shadow:0 20px 50px rgba(15,23,42,.25);border:1px solid #e5e7eb;"),
 ("<h2 style=\"margin:0;color:#fff;", "<h2 style=\"margin:0;color:#111827;"),
 ("background:#1e3a5f;color:#cbd5e1;border:none;border-radius:16px;width:32px", "background:#f3f4f6;color:#374151;border:none;border-radius:16px;width:32px"),
 ("<div style=\"color:#8fa8c4;font-size:12.5px;margin-bottom:14px;\">", "<div style=\"color:#4b5563;font-size:12.5px;margin-bottom:14px;\">"),
 ("background:#0a1628;border:1px solid #1e3a5f;border-radius:10px;padding:11px;", "background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:11px;"),
 ("<div style=\"color:#e2e8f0;font-weight:700;font-size:14px;\">", "<div style=\"color:#111827;font-weight:700;font-size:14px;\">"),
 ("<div style=\"color:#8fa8c4;font-size:12px;margin:2px 0 8px;\">", "<div style=\"color:#6b7280;font-size:12px;margin:2px 0 8px;\">"),
 ("background:#0f2440;color:#e2e8f0;border:1px solid #2563eb;", "background:#fff;color:#111827;border:1px solid #d1d5db;"),
 ("color:#86efac;background:rgba(22,163,74,0.1)", "color:#166534;background:#f0fdf4"),
 ("if(!pid){ alert('Pick a job first.'); return; }", "if(!pid){ if(sel){ sel.style.borderColor='#f59e0b'; sel.focus(); var w=sel.parentNode.parentNode.querySelector('._fxMsg'); if(!w){ w=document.createElement('div'); w.className='_fxMsg'; w.style.cssText='color:#b45309;font-size:12px;margin-top:6px'; w.textContent='Pick a job first.'; sel.parentNode.parentNode.appendChild(w); } } return; }   /* NOJOBFIX: in-page, no browser dialog */"),
]
for a, b in R:
    assert blk.count(a) == 1, ('fixer', a[:60], blk.count(a))
    blk = blk.replace(a, b)
import re; assert not re.search(r"#0f2440|#1e3a5f|#0a1628|alert\(", blk), "fixer still navy"
t = t[:i] + blk + t[j:]

wr(IDX, t)
print('patched')
