#!/usr/bin/env python3
# patch PHONEFIELD (owner 12/12, the phone app):
#   1. "No job linked — '📋 Review bid: …' was added to the schedule without a project. Create project / Skip — just a meeting" took
#      over the phone by itself. Root cause: an old poller (every 2.5 s) treated EVERY schedule row it had not seen before as one the
#      person had just added — rows that arrive from the cloud (the server's 📋 Review bid rows, pre-bids, bid dues, a lead's visits)
#      included — and put a full-screen box (with a browser prompt()) over whatever was open. It is gone: nothing watches the list any
#      more. Only right after a person taps a Save / Add button, a row that person made by hand (no job, no lead / bid link, no system
#      source) gets a small note at the bottom of the page ("Link a job" opens 🔧 Fix schedule items) — never for a system row, never
#      a page change.
#   2. The 📋 Review bid row goes on the work day before the due day — server side (netlify/functions/_lib/planscope-io.js:
#      reviewDay / redateRows, the existing bid-alerts sweep; already on this branch). Nothing in index.html.
#   3. The phone's bottom bar: 🏠 Home first, then ✅ Approvals, Jobs, 📅 My Schedule, ☰ More, 💎 Menu (patch PMFIELD's bar hook put
#      Home in the middle).
#   4. The Field 💎 menu: field tiles, a short list, "🖥 All desktop tools ▸" (the desk's own panel, collapsed), ✏️ Pick my buttons —
#      tools/phonefield_tail.js (a script of its own at the end). Patch ROLEAPPS' window._gcRA gets shown() (the same gate its own
#      buttons use) and patch FIELD's window._gcField gets plansN(pid). The desktop 💎 menu is unchanged.
# Idempotent: prints "already patched" on a re-run.
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'index.html')
TAIL = open(os.path.join(ROOT, 'tools', 'phonefield_tail.js'), encoding='utf-8').read().rstrip('\n') + '\n'

def rd(p): return open(p, encoding='utf-8').read()
def wr(p, t): open(p, 'w', encoding='utf-8').write(t)
def sub(t, a, b, where):
    n = t.count(a)
    assert n == 1, (where, a[:90], n)
    return t.replace(a, b)

t = rd(IDX)
if '__GC_PATCH_PHONEFIELD__' in t:
    print('already patched'); sys.exit(0)

# ── 1. the "No job linked" poller → a note after the person's own save ──
A = "  var _knownIds=null;   // ids we've already seen (so we only prompt on brand-new items)"
Z = "  setInterval(check, 2500);\n"
i = t.index(A); j = t.index(Z, i) + len(Z)
assert t.count(A) == 1 and j - i < 6000, 'no-project block'
old = t[i:j]
assert 'askCreate' in old and '_noProjAsked' in old, 'no-project block content'
NEW = r"""  /* patch PHONEFIELD (owner 12/12): this used to poll the list every 2.5 s and put a full-screen "No job linked — Create project"
     box (with a prompt()) over the page for ANY row it had not seen — rows synced from the cloud included (the server's 📋 Review bid,
     pre-bids, bid dues). Now nothing watches the list: only right after a person taps Save / Add, a row THAT PERSON made by hand
     with no job gets a small note at the bottom of the page. System rows never; never a page change. */
  var SYS_T=/^\s*(📋\s*)?(review bid|bid review|pre-?bid|bid due|bid date)\b/i;
  function lc(v){ return String(v==null?'':v).trim().toLowerCase(); }
  function me(){ var e=''; try{ var A=window.__GC_AUTH__, em=A&&A.email; e=lc(typeof em==='function'?em():em); }catch(x){} var n=''; try{ ((window._crm&&window._crm.users)||[]).forEach(function(u){ if(u&&e&&lc(u.email)===e) n=lc(u.name); }); }catch(x){} return { e:e, n:n }; }
  function handMade(s){
    if(!s||!s.id||s.deleted||s.archived||s.virtual) return false;
    if(s.pid||s.projectId||s.jobId||s.project||s.projectName||s.leadId||s.lead||s.bidJobId||s.bidId||s.prebidKey||s.link||s.bidKey) return false;
    if(s.source && !/^(manual|self)$/i.test(String(s.source))) return false;
    if(s.auto===true||s._autoBookend||s.internal===true||s.staffOnly===true||s.type==='fyi'||s._gcFyi) return false;
    if(SYS_T.test(String(s.title||s.task||''))) return false;
    var by=lc(s.createdBy||s.by), m=me(); if(by && (m.n||m.e) && by!==m.n && by!==m.e) return false;
    return true;
  }
  var _snap=null, _snapAt=0;
  function saveTap(t){ var b=t&&t.closest&&t.closest('button,[role="button"],input[type="submit"]'); if(!b) return false; var tx=String(b.textContent||b.value||'').replace(/\s+/g,' ').trim(); return tx.length<48 && /\b(save|add|create|book|schedule it)\b/i.test(tx); }
  document.addEventListener('click', function(ev){
    try{ if(!ev.isTrusted || !saveTap(ev.target)) return; _snap={}; getSchedule().forEach(function(s){ if(s&&s.id) _snap[s.id]=true; }); _snapAt=Date.now(); [800,2000,4000].forEach(function(ms){ setTimeout(check, ms); }); }catch(e){}
  }, true);
  function check(){
    if(!_snap) return; if(Date.now()-_snapAt>6000){ _snap=null; return; }
    var sched=getSchedule();
    for(var i=0;i<sched.length;i++){ var s=sched[i]; if(!s||!s.id||_snap[s.id]) continue; _snap[s.id]=true; if(handMade(s)){ _snap=null; note(s); return; } }
  }
  function note(item){
    var old=document.getElementById('gc-nojob-note'); if(old) old.remove();
    var title=item.title||item.task||'this schedule item';
    var n=document.createElement('div'); n.id='gc-nojob-note'; n.setAttribute('role','status'); n.setAttribute('data-gc-keep','1');
    n.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--gc-pu-tabs,0px) + 16px);z-index:100080;background:#fff;color:#111827;border:1px solid #e5e7eb;border-left:4px solid #f59e0b;box-shadow:0 6px 18px rgba(15,23,42,.15);border-radius:10px;padding:10px 12px;font:13px Inter,-apple-system,sans-serif;max-width:min(420px,calc(100% - 32px));display:flex;gap:10px;align-items:center';
    n.innerHTML='<span style="flex:1">“'+esc(title)+'” has no job linked.</span>'+(window._gcOpenFixSchedule?'<button type="button" data-nj-fix style="border:0;background:#eff6ff;color:#1d4ed8;font-weight:700;border-radius:8px;padding:6px 10px;cursor:pointer">Link a job</button>':'')+'<button type="button" data-nj-ok aria-label="Dismiss" style="border:0;background:#f3f4f6;color:#111827;border-radius:8px;padding:6px 10px;cursor:pointer">OK</button>';
    document.body.appendChild(n);
    n.addEventListener('click', function(e){ var t=e.target; if(!t||!t.closest) return; if(t.closest('[data-nj-fix]')){ n.remove(); try{ window._gcOpenFixSchedule(); }catch(x){} } else if(t.closest('[data-nj-ok]')) n.remove(); });
    setTimeout(function(){ try{ n.remove(); }catch(x){} }, 10000);
  }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  window._gcNoJobCheck = { handMade: handMade };
"""
t = t[:i] + NEW + t[j:]
t = sub(t, "  console.log('[GC] Schedule \"no project\" prompt ready.');", "  console.log('[GC] Schedule \"no job linked\" note (after your own save only) ready — patch PHONEFIELD.');", 'no-project log')

# ── 3. the bottom bar: Home first ──
t = sub(t, "  L.splice(2, 0, [home[0], '🏠', 'Home']);",
        "  L.unshift([home[0], '🏠', 'Home']);   /* patch PHONEFIELD (owner 12/12): 🏠 Home first, then ✅ Approvals, Jobs, 📅 My Schedule, ☰ More (💎 Menu after) */", 'bar hook')

# ── 4. the hooks the Field 💎 menu uses ──
t = sub(t, "  run: run, open: deskOpen, hide: deskHide, sync: sync, paintBadge: paintBadge, more: moreSheet, label: function(id){ return A[id] ? label(id) : ''; }",
        "  run: run, open: deskOpen, hide: deskHide, sync: sync, paintBadge: paintBadge, more: moreSheet, label: function(id){ return A[id] ? label(id) : ''; },\n  shown: function(id){ return shown(id); }   /* patch PHONEFIELD: the Field 💎 tiles use the same gate */", 'RA export')
t = sub(t, "measure: measure, measurements: measurementsOf, roleTools:",
        "measure: measure, measurements: measurementsOf, plansN: function(pid){ var p = proj(pid); return p ? plansOf(p).length : 0; } /* patch PHONEFIELD */, roleTools:", 'Field export')

t = t.rstrip('\n') + '\n<script id="gc-patch-phonefield">\n' + TAIL + '</script>\n'
wr(IDX, t)
print('patched')
