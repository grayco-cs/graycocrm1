#!/usr/bin/env python3
"""Idempotent patch SETUPTO (owner 12/8, admin phone: "Stop sending admin these. This goes to PM or office, and admin is PM — don't
send to him."): the blocking confirm() "🎉 "<job>" marked as APPROVED! Missing setup items: … Open project to complete setup now?"
(Automation Suite #13 Won Job Auto-Setup: every computer that saw a job move to active / approved / won — its own approval, another
person's, or the customer's landing through sync — popped it, Owners included) is gone. Instead:
  • ONE To-Do per job, "Finish job setup: <job> — missing: start date, …" (gc_office_tasks, kind "given", id SETUPTO_<job id>:
    patch NUDGE's format, so it is on that person's To-Do with the in-app "📋 New To-Do" card; no text, no e-mail; the browser
    notice NUDGE already holds in the overnight quiet hours). It goes to
      (a) the job's PM when the PM is on the staff list and is not an Owner (by role), else
      (b) the office (by role: Office / Office Manager / Office Admin, an Executive whose title says office, the office account).
    Never to an Owner (role Admin / owner, not an Executive) — even when an Owner is the PM or is the one who approved.
  • It completes itself when nothing is missing any more (or the job leaves approved / active / won), and follows the job: its
    label lists what is still missing, and once a PM is picked it moves from the office to that PM. Approving again while it is
    open never makes a second one (fixed id; a finished one is reopened).
  • The person it is for, approving on their own computer: an inline strip "✅ Job approved — finish setup: start date [Open job]"
    (non-blocking; closes itself). An Owner's computer shows nothing.
No popups. Every find-string must occur exactly once. Usage: python3 tools/patch_SETUPTO.py [index.html]
"""
import sys
path = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(path, encoding='utf-8').read()
MARK = '/* patch SETUPTO'
if MARK in src:
    print('SETUPTO: already patched'); sys.exit(0)

def rep(old, new):
    global src
    n = src.count(old)
    assert n == 1, ('SETUPTO find-string count != 1', n, old[:90])
    src = src.replace(old, new)

MODULE = r"""/* patch SETUPTO (owner 12/8): the job-setup To-Do goes to the job's PM (not an Owner) or the office — never to an Owner, never a popup */
(function(W){
  var OT = 'gc_office_tasks', WON = /^(active|approved|won)$/, D = W.document, lastInput = 0;
  function s(v){ return v == null ? '' : String(v).trim(); }
  function low(v){ return s(v).toLowerCase(); }
  function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
  function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nowIso(){ return new Date().toISOString(); }
  function today(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function vas(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
  function authEmail(){ try { var A = W.__GC_AUTH__, e = A && A.email && A.email(); return low(e); } catch (e) { return ''; } }
  function users(){ return arr(W._crm && W._crm.users); }
  function projects(){ return arr(W._crm && W._crm.projects); }
  function proj(pid){ pid = s(pid); return projects().filter(function(p){ return s(p.id) === pid; })[0] || null; }
  function jobName(p){ return s(p && (p.name || p.address || p.client)) || 'Job'; }
  function live(u){ return !!u && u.active !== false && !u.departed && !/disabled|inactive|terminated/i.test(s(u.status)); }
  function userOf(n){ n = low(n); if (!n) return null; return users().filter(function(u){ return low(u.email) === n || low(u.name) === n; })[0] || null; }
  function isExec(u){ try { return low(u && u.adminTier) === 'executive' || !!(W._gcIsExecEmail && W._gcIsExecEmail(u && u.email)); } catch (e) { return false; } }
  /* an Owner: the Admin / owner role (an Executive is an admin, not an Owner); the shared office account never is */
  function isOwnerU(u){
    if (!u || isExec(u) || /^office@/.test(low(u.email))) return false;
    if (/^(admin|owner)$/.test(low(u.role)) || low(u.payType) === 'owner') return true;
    try { return !!(u.email && W._gcIsOwnerEmail && W._gcIsOwnerEmail(u.email)); } catch (e) { return false; }
  }
  function meUser(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u && (u.name || u.email)) return u; } } catch (e) {} return userOf(authEmail()); }
  function myKeys(){ var u = meUser() || {}, k = [authEmail(), low(u.email), low(u.name)]; return k.filter(function(x, i){ return x && k.indexOf(x) === i; }); }
  function iAmOwner(){
    try { if (W.__GC_AUTH__ && typeof W.__GC_AUTH__.isOwner === 'function' && W.__GC_AUTH__.isOwner()) return true; } catch (e) {}
    var u = meUser(); return !!u && isOwnerU(u);
  }
  function officeRole(u){
    var r = low(u.role), t = low(u.title || u.jobTitle);
    return /^office( manager| admin)?$/.test(r) || /office manager/.test(t) || (isExec(u) && /office/.test(low(u.execTitle) + ' ' + t)) || /^office@/.test(low(u.email));
  }
  function office(){
    var keys = [], names = [];
    users().forEach(function(u){ if (!live(u) || isOwnerU(u) || !officeRole(u)) return; var k = low(u.email) || low(u.name); if (k && keys.indexOf(k) < 0) { keys.push(k); names.push(s(u.name) || k); } });
    if (keys.indexOf('office@grayco-cs.com') < 0) { keys.push('office@grayco-cs.com'); names.push('Office'); }
    return { to: 'office', keys: keys, name: 'the office' };
  }
  /* who finishes the setup: the PM (on the staff list, not an Owner), else the office */
  function route(p){
    var u = userOf(p && (p.pm || p.projectManager));
    if (u && live(u) && !isOwnerU(u)) return { to: 'pm', keys: [low(u.email) || low(u.name)], name: s(u.name) || s(u.email) };
    return office();
  }
  function missing(p){
    var m = [];
    if (!s(p.pm || p.projectManager)) m.push('PM assignment');
    if (!s(p.startDate)) m.push('start date');
    if (!p.contract || parseFloat(p.contract) === 0) m.push('contract value');
    if (!s(p.address)) m.push('property address');
    return m;
  }
  function label(p, m){ return ('Finish job setup: ' + jobName(p) + ' — missing: ' + m.join(', ')).slice(0, 220); }
  function rid(pid){ return 'SETUPTO_' + s(pid); }
  function list(){ try { var l = JSON.parse(localStorage.getItem(OT) || '[]'); return Array.isArray(l) ? l.filter(function(x){ return x && typeof x === 'object'; }) : []; } catch (e) { return []; } }
  function save(l){
    if (vas()) return false;   /* "View as" is a preview: nothing is written */
    try { localStorage.setItem(OT, JSON.stringify(l)); } catch (e) { return false; }
    try { if (W._gcApplySync) W._gcApplySync(OT, l); } catch (e) {}
    try { if (typeof W._gcOfficeTasksPush === 'function') W._gcOfficeTasksPush(); else if (typeof W._supaUpsertNow === 'function') W._supaUpsertNow(OT, JSON.stringify(l)); } catch (e) {}
    try { if (W._gcTD2 && W._gcTD2.paint) W._gcTD2.paint(); } catch (e) {}
    return true;
  }
  function same(a, b){ return arr2(a).join('|') === arr2(b).join('|'); }
  function arr2(v){ return (Array.isArray(v) ? v : []).map(low).filter(Boolean).sort(); }
  /* one per job: create it, or bring the open / finished one up to date */
  function upsert(p, m, why){
    if (vas() || !p || !s(p.id)) return null;
    var l = list(), id = rid(p.id), r = route(p), at = nowIso(), t = l.filter(function(x){ return s(x.id) === id; })[0];
    if (!t) {
      t = { id: id, kind: 'given', setupTo: true, label: label(p, m), givenNote: 'job just approved — open it and fill these in', note: '', addedBy: 'GrayCo CRM', addedByEmail: '',
        addedAt: at, updatedAt: at, done: false, assignees: r.keys.slice(0, 12), assignee: r.name, personal: false, shared: false, self: false, prio: 'high', due: today(),
        pid: s(p.id), linkName: jobName(p), setupMissing: m.slice(), setupWhy: why || '' };
      l.push(t);
    } else {
      var open = !t.done && !t.deleted;
      if (open && t.label === label(p, m) && same(t.assignees, r.keys)) return t;
      if (!open) { t.done = false; t.doneAt = ''; t.doneBy = ''; t.deleted = false; delete t.autoDone; t.seenAt = ''; t.addedAt = at; t.due = today(); }
      if (!same(t.assignees, r.keys)) t.seenAt = '';
      t.label = label(p, m); t.setupMissing = m.slice(); t.assignees = r.keys.slice(0, 12); t.assignee = r.name; t.linkName = jobName(p); t.updatedAt = at; t.setupWhy = why || t.setupWhy || '';
    }
    save(l); return t;
  }
  function markSeen(id){ var l = list(), hit = false; l.forEach(function(t){ if (s(t.id) === s(id) && !t.seenAt) { t.seenAt = nowIso(); t.seenBy = s((meUser() || {}).name); t.updatedAt = t.seenAt; hit = true; } }); if (hit) save(l); }
  /* the open ones follow their job: done when nothing is missing (or the job is no longer approved), relabelled, re-routed */
  function sweep(){
    if (vas() || !authEmail() || !projects().length) return 0;
    var l = list(), at = nowIso(), n = 0;
    l.forEach(function(t){
      if (!t || !t.setupTo || t.done || t.deleted) return;
      var p = proj(t.pid); if (!p) return;   /* not on this computer's list (another company / not mine): leave it */
      var why = '';
      if (p.deleted || p.archived) why = 'the job was archived';
      else if (!WON.test(low(p.status))) why = 'the job is ' + (s(p.status) || 'no longer approved');
      else {
        var m = missing(p), r = route(p);
        if (!m.length) why = 'setup finished';
        else {
          if (t.label !== label(p, m)) { t.label = label(p, m); t.setupMissing = m; t.updatedAt = at; n++; }
          if (!same(t.assignees, r.keys)) { t.assignees = r.keys.slice(0, 12); t.assignee = r.name; t.seenAt = ''; t.updatedAt = at; n++; }
        }
      }
      if (why) { t.done = true; t.doneAt = at; t.updatedAt = at; t.autoDone = why; t.doneBy = 'Auto (job setup)'; n++; }
    });
    if (n) save(l);
    return n;
  }
  /* the inline strip for the person it is for, when they approved it here (no popup; closes itself) */
  var stripT = null;
  function strip(p, m){
    var el = D.getElementById('gc-setupto-strip');
    if (!el) {
      el = D.createElement('div'); el.id = 'gc-setupto-strip'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:78px;margin:0 auto;max-width:560px;box-sizing:border-box;z-index:9998;display:flex;align-items:center;gap:8px;flex-wrap:wrap;'
        + 'background:#f0fdf4;color:#1f2937;border:1px solid #86efac;border-left:4px solid #16a34a;border-radius:10px;padding:9px 12px;font:600 13px/1.35 inherit;font-family:inherit;box-shadow:0 4px 14px rgba(0,0,0,.18)';
      D.body.appendChild(el);
      el.addEventListener('click', function(e){
        var b = e.target.closest && e.target.closest('button'); if (!b) return;
        var pid = el.getAttribute('data-pid'); el.remove();
        if (b.hasAttribute('data-sto-open')) { try { if (typeof W._navToJob === 'function') W._navToJob(pid); else if (typeof W._gcOpenJobProfile === 'function') W._gcOpenJobProfile(pid); } catch (x) {} }
      });
    }
    el.setAttribute('data-pid', s(p.id));
    el.innerHTML = '<span style="flex:1;min-width:0;overflow-wrap:anywhere">✅ Job approved — finish setup: <b>' + esc(m.join(', ')) + '</b> <span style="color:#4b5563;font-weight:500">· ' + esc(jobName(p)) + '</span></span>'
      + '<button type="button" data-sto-open style="background:#16a34a;color:#fff;border:none;border-radius:7px;padding:6px 12px;font-weight:800;cursor:pointer;font-family:inherit">Open job</button>'
      + '<button type="button" data-sto-x aria-label="Close" style="background:transparent;color:#4b5563;border:none;font-size:16px;cursor:pointer;padding:2px 6px">✕</button>';
    if (stripT) clearTimeout(stripT);
    stripT = setTimeout(function(){ var x = D.getElementById('gc-setupto-strip'); if (x) x.remove(); }, 25000);
    return el;
  }
  /* a job just moved to active / approved / won (seen by this computer). o.auto: the CRM moved it (the customer signed) */
  function onApproved(p, curr, o){
    o = o || {};
    var m = missing(p), r = route(p), mineHere = !iAmOwner() && r.keys.some(function(k){ return myKeys().indexOf(k) >= 0; });
    var local = !o.auto && (Date.now() - lastInput < 45000) && !D.hidden;   /* this person did it here, just now */
    var out = { missing: m, to: r.to, keys: r.keys.slice(), strip: false, rec: null };
    if (!m.length) return out;
    out.rec = upsert(p, m, o.auto ? 'moved by the CRM (' + curr + ')' : 'marked ' + curr);
    if (local && mineHere) { strip(p, m); out.strip = true; if (out.rec) markSeen(out.rec.id); }
    return out;
  }
  function touch(){ lastInput = Date.now(); }
  try { ['pointerdown', 'keydown', 'touchstart'].forEach(function(ev){ D.addEventListener(ev, touch, true); }); } catch (e) {}
  setInterval(function(){ try { sweep(); } catch (e) {} }, 30000);
  setTimeout(function(){ try { sweep(); } catch (e) {} }, 12000);
  /* a one-tap offer in the same inline strip (no popup): text, button label, what the button does */
  function offer(text, btn, fn){
    var el = D.getElementById('gc-setupto-offer'); if (el) el.remove();
    el = D.createElement('div'); el.id = 'gc-setupto-offer'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:130px;margin:0 auto;max-width:560px;box-sizing:border-box;z-index:9998;display:flex;align-items:center;gap:8px;flex-wrap:wrap;'
      + 'background:#f0fdf4;color:#1f2937;border:1px solid #86efac;border-left:4px solid #16a34a;border-radius:10px;padding:9px 12px;font-weight:600;font-size:13px;font-family:inherit;box-shadow:0 4px 14px rgba(0,0,0,.18)';
    el.innerHTML = '<span style="flex:1;min-width:0;overflow-wrap:anywhere">' + esc(text) + '</span>'
      + '<button type="button" data-sto-go style="background:#16a34a;color:#fff;border:none;border-radius:7px;padding:6px 12px;font-weight:800;cursor:pointer;font-family:inherit">' + esc(btn) + '</button>'
      + '<button type="button" data-sto-x aria-label="Close" style="background:transparent;color:#4b5563;border:none;font-size:16px;cursor:pointer;padding:2px 6px">✕</button>';
    el.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('button'); if (!b) return; el.remove(); if (b.hasAttribute('data-sto-go')) { try { fn(); } catch (x) {} } });
    D.body.appendChild(el);
    setTimeout(function(){ if (el.parentNode) el.remove(); }, 25000);
    return el;
  }
  W._gcSetupTo = { onApproved: onApproved, route: route, missing: missing, sweep: sweep, strip: strip, offer: offer, office: office, isOwnerUser: isOwnerU, iAmOwner: iAmOwner, touch: touch, rid: rid };
})(window);

"""

# 1. the module, ahead of the Won Job Auto-Setup check
rep("""var _lastProjectStatuses = {};

async function checkWonJobSetup(){""",
    MODULE + """var _lastProjectStatuses = {};

async function checkWonJobSetup(){""")

# 2. the transition: route the To-Do (the customer's / the CRM's moves too); no popup
rep("""    if(prev && prev !== curr && ['active','approved','won'].includes(curr) && !_auto){
      // Check what's missing
      var missing = [];
      if(!p.pm) missing.push('PM assignment');
      if(!p.startDate) missing.push('start date');
      if(!p.contract || parseFloat(p.contract)===0) missing.push('contract value');
      if(!p.address) missing.push('property address');

      if(missing.length > 0){
        setTimeout(function(){
          var go = confirm('🎉 "'+p.name+'" marked as '+curr.toUpperCase()+'!\\n\\nMissing setup items:\\n• '+missing.join('\\n• ')+'\\n\\nOpen project to complete setup now?');
          if(go){   /* OPENJOBFIX (owner 11/9: "clicked it and it didn't open the job"): open the job itself */
            try { if (typeof window._navToJob === 'function') { window._navToJob(p.id); return; } } catch(e) {}
            if(window._setView){ window._setView('projects'); setTimeout(function(){ try { if (typeof window._navToJob === 'function') window._navToJob(p.id); } catch(e) {} },600); }
          }
        },800);
      } else {
        toast('✅ "'+p.name+'" is '+curr+' and fully set up!','#16a34a');
      }
""",
    """    var _won = ['active','approved','won'], _fresh = prev && prev !== curr && _won.includes(curr) && _won.indexOf(prev) < 0;
    if(_fresh && _auto){ try { if (window._gcSetupTo) window._gcSetupTo.onApproved(p, curr, { auto: true }); } catch(e) {} }   """ + MARK + """: the customer's signature (a move the CRM made) still routes the setup To-Do — no strip */
    if(prev && prev !== curr && ['active','approved','won'].includes(curr) && !_auto){
      """ + MARK + """ (owner 12/8: "Stop sending admin these. This goes to PM or office"): no blocking popup — ONE "Finish job setup" To-Do for the
         job's PM (not an Owner) or the office, never an Owner; the person it is for, approving here, gets an inline strip */
      if(_fresh){ try { if (window._gcSetupTo) window._gcSetupTo.onApproved(p, curr, {}); } catch(e) {} }
""")

# 2b. the Office Manager page's local "New job ready" flag: not on an Owner's computer either
rep("""        var pmScopes = await idb('gcPMScope') || {};""",
    """        try { if (window._gcSetupTo && window._gcSetupTo.iAmOwner()) return; } catch(e) {}   """ + MARK + """: not an Owner's */
        var pmScopes = await idb('gcPMScope') || {};""")

# 3. a check right after this person's own tap (the strip shows within seconds, not on the next 30 s poll)
rep("""// Poll for status changes every 30 seconds
setInterval(checkWonJobSetup, 30000);""",
    """// Poll for status changes every 30 seconds
setInterval(checkWonJobSetup, 30000);
""" + MARK + """: after a tap here, look again soon (one at a time) */
(function(){ var t = null; function soon(){ if (t) return; t = setTimeout(function(){ t = null; checkWonJobSetup().catch(function(){}); }, 1500); }
  try { document.addEventListener('pointerup', soon, true); document.addEventListener('keyup', soon, true); } catch(e) {}
  if (window._gcSetupTo) window._gcSetupTo.check = checkWonJobSetup; })();""")

# 4. the same approval's other popup ("✅ Estimate approved! Auto-generate the client contract now?") → the same inline strip
rep("""            if(window.gcDocLib && confirm('✅ Estimate approved!\\n\\nAuto-generate the client contract now?\\n(Pre-filled with job info from the estimate)')){""",
    """            if(window.gcDocLib && window._gcSetupTo && window._gcSetupTo.offer) window._gcSetupTo.offer('✅ Estimate approved — make the client contract now? (pre-filled from the estimate)', '📄 Make contract', function(){   """ + MARK + """: an inline strip, not a popup */""")
rep("""                if(contractBtn) contractBtn.click();
              }, 800);
            }
          }, 2000);""",
    """                if(contractBtn) contractBtn.click();
              }, 800);
            });   """ + MARK + """ */
          }, 2000);""")

open(path, 'w', encoding='utf-8').write(src)
print('SETUPTO: patched')
