#!/usr/bin/env python3
"""Idempotent patch FIELDOFFICE: GrayCo Field for the Office role -- every button works, nothing blocks.

tools/tests/test_FIELDALL.mjs <build> office found, on r102 (all fixes by role, never by name):

1. Home, fresh start: "the jobs on Home -- still empty after 90 s". The office (and admin) Home's job list is the
   COMPANY'S DAY: only jobs with a schedule row dated today. With nothing on today's schedule (an empty day, or a
   schedule dated in another time zone) the list was always empty -- and Update job / Clock in / Which job? had no job
   to offer. Now, when nothing is scheduled today, the list shows the company's active jobs (newest first, 12 at most;
   "All jobs >" still finds the rest), titled "Active jobs".
2. Review > "Filled Form 941 (PDF)": pdf-lib came only from cdnjs; when it does not load, a blocking alert(). pdf-lib
   1.17.1 is now self-hosted (vendor/pdf-lib-1.17.1.min.js -- the same bytes as cdnjs, sha384 checked) with cdnjs as
   the fallback; any error, and the "fields missing" warning, is a note on the card under the button.
3. Review > "Mark filed": "No confirmation number -- mark it filed anyway?" was window.confirm(); now an on-page yes / no
   (#gc-fa-ask, the FIELDALL pattern). "Pick the date it was filed." is an inline note. The worksheet's three
   "Yes, that's right" confirms (no wages that month / Line 7 / paying the balance now) are on-page yes / no too.
4. 💎 > "CRM health": the server (crm-health) answers 403 to anyone but an admin / owner. The shortcut is offered to
   admins only (View as: the Admin role) -- gated by role, hidden for the office.
5. 💎 > "Bank / ACH details": the refusal was a blocking alert() naming people. The screens' role door
   (wrapAdminOnly) now shows an inline note instead of alert(), and the ACH text names the role: "changed by
   Owner 1 / Owner 2 or Admin". The "saved" message is a note too.
6. 💎 > "Set Flat Commission": three window.prompt()s. Commission rules are the owners' (admin role): the button is
   ownerOnly (hidden for the office); the screen is now a sheet on the page (person, %, revenue / profit, Save).
7. 💎 > "Clean Empty Drafts": alert() / confirm() -> an inline note and an on-page yes / no.
8. 💎 > "Pay Structure Templates": the screen asks texts ?owners, which only an admin may (403 "Only an admin can set
   Owner 1 / Owner 2."). ownerOnly now -- hidden for the office.
9. 💎 > "Fix Duplicate Schedule": confirm() / alert() -> an on-page yes / no and inline notes.
10. Review > PM pay check "✓ Checked — this is right" (found once the Home had jobs): "Why is it right?" was
    window.prompt(); now a note box under the button on the card (a note is still required; Cancel does nothing).

The helpers live in one small block: window._gcFoAsk(msg, yesLabel) -> Promise<boolean> (an on-page sheet,
#gc-fa-ask, Cancel / a tap outside = no) and window._gcFoNote(msg, kind, afterEl) (an inline note under afterEl, or a
note at the bottom of the screen, #gc-fo-toast). No navy; nothing blocks.
"""
import sys, os
here = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', 'index.html')
src = open(path, encoding='utf-8').read()
src0 = src
MARK = '/* FIELDOFFICE: '
already = MARK in src   # each change below is skipped when it is already there (the patch grew a 10th item after a first run)

# the CRM writes some symbols as JS escapes (\\u2713 ...): an anchor is tried as written, then with those symbols escaped
ESC = [(chr(0x2713), '\\u2713'), (chr(0x1F44D), '\\uD83D\\uDC4D'), (chr(0x2705), '\\u2705'), (chr(0x1F9F9), '\\uD83E\\uDDF9'), (chr(0x2699), '\\u2699'), (chr(0x1F4B5), '\\uD83D\\uDCB5')]
def J(t, dash=False):
    for a, b in ESC + ([(chr(0x2014), '\\u2014')] if dash else []):
        t = t.replace(a, b)
    return t

def rep(old, new):
    global src
    if src.count(new) == 1:
        return   # already applied
    for cand in (old, J(old), J(old, True)):
        n = src.count(cand)
        if n:
            break
    assert n == 1, ('anchor found %d times' % n, old[:160])
    src = src.replace(cand, new)

# ── 0. the helpers: an on-page yes / no and an inline note (before the flat-commission block) ──
HELPERS = r"""<script>
/* FIELDOFFICE: an on-page yes / no (window._gcFoAsk) and an inline note (window._gcFoNote) -- no blocking pop-ups in the staff UI */
(function(){
  'use strict';
  var W = window, D = document;
  /* _gcFoAsk(msg, yesLabel) -> Promise<boolean>: the FIELDALL sheet (#gc-fa-ask); Cancel or a tap outside = false */
  W._gcFoAsk = function(msg, yes){
    return new Promise(function(res){
      try {
        var old = D.getElementById('gc-fa-ask'); if (old) old.remove();
        var o = D.createElement('div'); o.id = 'gc-fa-ask'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
        o.style.cssText = 'position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
        var bx = D.createElement('div'); bx.style.cssText = 'background:#fff;color:#111827;width:100%;max-width:480px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:85vh;overflow:auto';
        var tx = D.createElement('div'); tx.style.cssText = 'white-space:pre-line;font-size:15px;line-height:1.4;margin:0 0 14px'; tx.textContent = String(msg == null ? '' : msg); bx.appendChild(tx);
        [[true, yes || 'Yes', 'border:0;background:#16a34a;color:#fff'], [false, 'Cancel', 'border:1px solid #e5e7eb;background:#f9fafb;color:#374151']].forEach(function(x){
          var b = D.createElement('button'); b.type = 'button'; b.textContent = x[1]; b.style.cssText = 'display:block;width:100%;margin:0 0 8px;padding:13px;border-radius:12px;font:800 15px Inter,Arial,sans-serif;cursor:pointer;' + x[2];
          b.addEventListener('click', function(e){ e.stopPropagation(); o.remove(); res(x[0]); }); bx.appendChild(b); });
        o.appendChild(bx); o.addEventListener('click', function(e){ if (e.target === o) { o.remove(); res(false); } });
        D.body.appendChild(o);
      } catch (e) { res(false); }
    });
  };
  var KIND = { ok: ['#f0fdf4', '#16a34a', '#14532d'], warn: ['#fffbeb', '#f59e0b', '#78350f'], err: ['#fef2f2', '#dc2626', '#7f1d1d'], info: ['#f9fafb', '#9ca3af', '#1f2937'] };
  /* _gcFoNote(msg, kind, afterEl): kind ok | warn | err | info. With afterEl: a note right under it (replaces the last one there);
     without: a note at the bottom of the screen (#gc-fo-toast), gone after a few seconds or a tap. */
  W._gcFoNote = function(msg, kind, after){
    try {
      var c = KIND[kind] || KIND.info, t = String(msg == null ? '' : msg);
      var css = 'background:' + c[0] + ';border:1px solid ' + c[1] + ';color:' + c[2] + ';border-radius:10px;padding:10px 12px;font:600 13.5px/1.4 Inter,-apple-system,Arial,sans-serif;white-space:pre-line;';
      if (after && after.parentNode) {
        var nx = after.nextElementSibling; if (nx && nx.getAttribute && nx.getAttribute('data-gc-fo-note')) nx.remove();
        var n = D.createElement('div'); n.setAttribute('data-gc-fo-note', '1'); n.setAttribute('role', 'status'); n.style.cssText = css + 'margin:8px 0;'; n.textContent = t;
        after.parentNode.insertBefore(n, after.nextSibling); return n;
      }
      var el = D.getElementById('gc-fo-toast'); if (!el) { el = D.createElement('div'); el.id = 'gc-fo-toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('data-gcnav-ignore', '1'); el.addEventListener('click', function(){ el.style.display = 'none'; }); D.body.appendChild(el); }
      el.style.cssText = css + 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:2147483200;max-width:min(92vw,460px);box-shadow:0 6px 20px rgba(0,0,0,.18);cursor:pointer;display:block';
      el.textContent = t; clearTimeout(el.__t); el.__t = setTimeout(function(){ el.style.display = 'none'; }, Math.max(4000, Math.min(12000, t.length * 60)));
      return el;
    } catch (e) { return null; }
  };
})();
</script>

<script>
/* ===== Simple flat-commission setter (prompt-based, robust) ===== */"""
rep("""<script>
/* ===== Simple flat-commission setter (prompt-based, robust) ===== */""", HELPERS)

# ── 6. Set Flat Commission: a sheet on the page (was three window.prompt()s) ──
rep(r"""  window._gcOpenFlatCommission = function(){
    try{
      var crm=window._crm||{};
      var users=(crm.users||[]).filter(function(u){ return u && u.active && !u.tombstoned && String(u.payType||'').toLowerCase()!=='owner'; });
      if(!users.length){ alert('No active team members to set.'); return; }
      var list=users.map(function(u,i){ return (i+1)+'. '+u.name+(u.customFlat?(' (currently flat '+ (u.customFlatPct||0) +'%)'):''); }).join('\n');
      var pick=prompt('Set a FLAT commission % (same rate no matter who brought the job in).\n\nType the number of the person:\n\n'+list);
      if(pick===null) return;
      var idx=parseInt(pick,10)-1;
      if(isNaN(idx)||idx<0||idx>=users.length){ alert('Not a valid choice.'); return; }
      var u=users[idx];
      var pct=prompt('Flat commission % for '+u.name+' on jobs they estimate & win\n(e.g. 1 for 1%):', (u.customFlatPct!=null?u.customFlatPct:''));
      if(pct===null) return;
      var basis=prompt('Base it on "revenue" or "profit"?', u.customBasis||'revenue');
      if(basis===null) return;
      if(window._gcSetFlatComm){
        window._gcSetFlatComm(u.id, pct, basis);
        try{ if(window._gcPersistNow) window._gcPersistNow(); }catch(e){}
        alert('✓ '+u.name+' set to '+ (parseFloat(pct)||0) +'% flat (any source), based on '+((basis==='profit')?'profit':'revenue')+'.\n\nApplies to every job they estimate and win.');
      }
    }catch(e){ alert('Could not set flat commission: '+e); }
  };""", r"""  /* FIELDOFFICE: a sheet on the page (person · % · revenue / profit), was three window.prompt()s; the 💎 button is for the admin role only (ownerOnly) */
  window._gcOpenFlatCommission = function(){
    var note = function(m, k, el){ try{ if(window._gcFoNote) window._gcFoNote(m, k, el); }catch(e){} };
    try{
      var crm=window._crm||{};
      var users=(crm.users||[]).filter(function(u){ return u && u.active && !u.tombstoned && String(u.payType||'').toLowerCase()!=='owner'; });
      if(!users.length){ note('No active team members to set.', 'warn'); return; }
      var esc=function(v){ return String(v==null?'':v).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
      var old=document.getElementById('gc-fo-flat'); if(old) old.remove();
      var o=document.createElement('div'); o.id='gc-fo-flat'; o.setAttribute('data-gc-keep','1'); o.setAttribute('role','dialog'); o.setAttribute('aria-modal','true');
      o.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Arial,sans-serif';
      var F='display:block;width:100%;box-sizing:border-box;padding:11px;border:1px solid #d1d5db;border-radius:10px;font-size:15px;background:#fff;color:#111827;margin:4px 0 10px';
      o.innerHTML='<div style="background:#fff;color:#111827;width:100%;max-width:480px;box-sizing:border-box;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));max-height:88vh;overflow:auto">'+
        '<div style="font-size:17px;font-weight:800;margin-bottom:4px">💵 Set Flat Commission</div>'+
        '<div style="font-size:13px;color:#6b7280;margin-bottom:10px">The same rate no matter who brought the job in &mdash; on every job the person estimates and wins.</div>'+
        '<label for="gc-fo-fl-u" style="font-size:13px;font-weight:700">Person</label><select id="gc-fo-fl-u" style="'+F+'">'+users.map(function(u,i){ return '<option value="'+i+'">'+esc(u.name)+(u.customFlat?(' (now flat '+esc(u.customFlatPct||0)+'%)'):'')+'</option>'; }).join('')+'</select>'+
        '<label for="gc-fo-fl-p" style="font-size:13px;font-weight:700">Flat commission % <span style="font-weight:400;color:#6b7280">(e.g. 1 for 1%)</span></label><input id="gc-fo-fl-p" type="number" inputmode="decimal" min="0" max="100" step="0.1" style="'+F+'">'+
        '<label for="gc-fo-fl-b" style="font-size:13px;font-weight:700">Based on</label><select id="gc-fo-fl-b" style="'+F+'"><option value="revenue">Revenue</option><option value="profit">Profit</option></select>'+
        '<div id="gc-fo-fl-msg"></div>'+
        '<button type="button" data-go style="display:block;width:100%;margin:6px 0 8px;padding:13px;border-radius:12px;border:0;background:#16a34a;color:#fff;font:800 15px Inter,Arial,sans-serif;cursor:pointer">Save</button>'+
        '<button type="button" data-x style="display:block;width:100%;padding:13px;border-radius:12px;border:1px solid #e5e7eb;background:#f9fafb;color:#374151;font:800 15px Inter,Arial,sans-serif;cursor:pointer">Cancel</button></div>';
      document.body.appendChild(o);
      var selU=o.querySelector('#gc-fo-fl-u'), inP=o.querySelector('#gc-fo-fl-p'), selB=o.querySelector('#gc-fo-fl-b'), msg=o.querySelector('#gc-fo-fl-msg');
      var fill=function(){ var u=users[+selU.value]||{}; inP.value=(u.customFlatPct!=null?u.customFlatPct:''); selB.value=(u.customBasis==='profit'?'profit':'revenue'); };
      selU.onchange=fill; fill();
      o.addEventListener('click', function(e){ if(e.target===o) o.remove(); });
      o.querySelector('[data-x]').onclick=function(){ o.remove(); };
      o.querySelector('[data-go]').onclick=function(){
        var u=users[+selU.value], pct=String(inP.value||'').trim(), basis=selB.value==='profit'?'profit':'revenue', n=parseFloat(pct);
        msg.innerHTML='';
        if(!u){ note('Pick a person.', 'warn', msg); return; }
        if(pct===''||isNaN(n)||n<0||n>100){ note('Type a % between 0 and 100.', 'warn', msg); inP.focus(); return; }
        if(!window._gcSetFlatComm){ note('Not loaded yet — refresh and try again.', 'err', msg); return; }
        window._gcSetFlatComm(u.id, pct, basis);
        try{ if(window._gcPersistNow) window._gcPersistNow(); }catch(e){}
        o.remove();
        note('✓ '+u.name+' set to '+n+'% flat (any source), based on '+basis+'. Applies to every job they estimate and win.', 'ok');
      };
    }catch(e){ note('Could not set flat commission: '+((e&&e.message)||e), 'err'); }
  };""")

# ── 5. Bank / ACH: "saved" is a note (the role door's refusal is item 5b below) ──
rep(r"""      ov.remove();
      alert('✓ Bank / ACH details saved.');""", r"""      ov.remove();
      try{ if(window._gcFoNote) window._gcFoNote('✓ Bank / ACH details saved.', 'ok'); }catch(e){}   /* FIELDOFFICE: a note, not alert() */""")

# ── 7. Clean Empty Drafts: a note and an on-page yes / no ──
rep(r"""    if(!junk.length){ alert('No empty draft estimates to clean up. 👍'); return; }
    var keep = ests.filter(function(e){ return !isJunk(e); });
    if(!confirm('Remove '+junk.length+' empty "(untitled draft)" estimate'+(junk.length>1?'s':'')+'?\n\nThese have no name, no job number, no line items, and $0 total. Estimates with ANY real data are kept.\n\nThis cannot be undone.')) return;
    try{""", r"""    var note = function(m, k){ try{ if(window._gcFoNote) window._gcFoNote(m, k); }catch(e){} };   /* FIELDOFFICE: notes and an on-page yes / no, not alert() / confirm() */
    if(!junk.length){ note('No empty draft estimates to clean up. 👍', 'ok'); return; }
    var keep = ests.filter(function(e){ return !isJunk(e); });
    var ask = window._gcFoAsk ? window._gcFoAsk('Remove '+junk.length+' empty "(untitled draft)" estimate'+(junk.length>1?'s':'')+'?\n\nThese have no name, no job number, no line items, and $0 total. Estimates with ANY real data are kept.\n\nThis cannot be undone.', '🧹 Remove '+junk.length+' empty draft'+(junk.length>1?'s':'')) : Promise.resolve(false);
    return ask.then(function(yes){ if(!yes) return;
    try{""")
rep(r"""      alert('✅ Removed '+junk.length+' empty draft'+(junk.length>1?'s':'')+'. Your real estimates are untouched.');
    }catch(e){ alert('Cleanup failed: '+e.message); }
  };""", r"""      note('✅ Removed '+junk.length+' empty draft'+(junk.length>1?'s':'')+'. Your real estimates are untouched.', 'ok');
    }catch(e){ note('Cleanup failed: '+e.message, 'err'); }
    });
  };""")

# ── 💎 items: 6 / 8 ownerOnly (admin role), the "not loaded" alerts are notes ──
rep(r"""        { icon: "🧹", label: "Clean Empty Drafts", adminOnly:true, fn: function(){ if(window._gcCleanEmptyDrafts) window._gcCleanEmptyDrafts(); else alert("Cleanup not loaded — hard-refresh and try again."); } },""",
    r"""        { icon: "🧹", label: "Clean Empty Drafts", adminOnly:true, fn: function(){ if(window._gcCleanEmptyDrafts) window._gcCleanEmptyDrafts(); else if(window._gcFoNote) window._gcFoNote("Cleanup not loaded — hard-refresh and try again.", "warn"); } },   /* FIELDOFFICE: a note, not alert() */""")
rep(r"""        { icon: "⚙", label: "Pay Structure Templates", payroll: true, adminOnly: true, fn: function(){ if(window._gcPayTemplatesOpen) window._gcPayTemplatesOpen(); else alert("Not loaded — hard-refresh and try again."); } },   /* patch PMG */""",
    r"""        { icon: "⚙", label: "Pay Structure Templates", payroll: true, adminOnly: true, ownerOnly: true, fn: function(){ if(window._gcPayTemplatesOpen) window._gcPayTemplatesOpen(); else if(window._gcFoNote) window._gcFoNote("Not loaded — hard-refresh and try again.", "warn"); } },   /* patch PMG */   /* FIELDOFFICE: the admin role only (the screen asks texts ?owners, admin-only) */""")
rep(r"""        { icon: "💵", label: "Set Flat Commission", adminOnly: true, fn: function(){""",
    r"""        { icon: "💵", label: "Set Flat Commission", adminOnly: true, ownerOnly: true /* FIELDOFFICE: commission rules are the admin role's */, fn: function(){""")
rep(r"""        { icon: "🗓️", label: "Fix Duplicate Schedule", adminOnly: true, fn: function(){ if(window._gcForceFixSchedule) window._gcForceFixSchedule(); else alert("Still loading, try again in a moment."); } },""",
    r"""        { icon: "🗓️", label: "Fix Duplicate Schedule", adminOnly: true, fn: function(){ if(window._gcForceFixSchedule) window._gcForceFixSchedule(); else if(window._gcFoNote) window._gcFoNote("Still loading, try again in a moment.", "warn"); } },   /* FIELDOFFICE: a note, not alert() */""")

# ── 9. Fix Duplicate Schedule (_gcSchedSweep loud): an on-page yes / no and notes ──
rep(r"""    if(before === clean.length){
      if(loud) alert('No duplicate schedule rows found — the schedule is clean ('+clean.length+' entries).');
      return { before: before, after: clean.length, removed: 0 };
    }
    if(loud && !confirm('Schedule: '+before+' rows found across this device and the cloud.\n'+
                        'After removing exact duplicates: '+clean.length+' real entries.\n\n'+
                        'Clean it up everywhere now?')) return null;""", r"""    var _foNote = function(m, k){ try{ if(window._gcFoNote) window._gcFoNote(m, k); }catch(e){} };   /* FIELDOFFICE: notes and an on-page yes / no, not alert() / confirm() */
    if(before === clean.length){
      if(loud) _foNote('No duplicate schedule rows found — the schedule is clean ('+clean.length+' entries).', 'ok');
      return { before: before, after: clean.length, removed: 0 };
    }
    if(loud && !(window._gcFoAsk && await window._gcFoAsk('Schedule: '+before+' rows found across this device and the cloud.\n'+
                        'After removing exact duplicates: '+clean.length+' real entries.\n\n'+
                        'Clean it up everywhere now?', '🧹 Clean it up'))) return null;""")
rep(r"""    if(loud) alert('Done. The schedule now has '+clean.length+' entries — '+(before-clean.length)+
                   ' duplicates were removed from this device and the cloud, and marked deleted so they cannot come back.\n\nRefresh to see it.');""",
    r"""    if(loud) _foNote('Done. The schedule now has '+clean.length+' entries — '+(before-clean.length)+
                   ' duplicates were removed from this device and the cloud, and marked deleted so they cannot come back.\n\nRefresh to see it.', 'ok');""")
rep(r"""    if(loud) alert('Schedule cleanup failed: '+((e&&e.message)||e));""",
    r"""    if(loud){ try{ if(window._gcFoNote) window._gcFoNote('Schedule cleanup failed: '+((e&&e.message)||e), 'err'); }catch(_e){} }   /* FIELDOFFICE */""")

# ── 5b. the screens' role door: an inline note, not alert(); the ACH text names the role ──
rep("""    if (a.known && !a.admin && !(alsoPayroll && a.payroll) && !(alsoOffice && a.officeDb)) {   /* patch OFFICEFULL: alsoOffice */ try { alert(msg); } catch (e) {} return; }""",
    """    if (a.known && !a.admin && !(alsoPayroll && a.payroll) && !(alsoOffice && a.officeDb)) {   /* patch OFFICEFULL: alsoOffice */ try { if (window._gcFoNote) window._gcFoNote(msg, 'warn'); } catch (e) {} return; }   /* FIELDOFFICE: a note, not alert() */""")
rep("""  wrapAdminOnly('_gcEditACHDetails', 'The bank details printed on invoices are changed by Owner 1, Owner 2 or the office only.', false, true);""",
    """  wrapAdminOnly('_gcEditACHDetails', 'The bank details printed on invoices are changed by Owner 1 / Owner 2 or Admin.', false, true);   /* FIELDOFFICE: the role, not a person */""")

# ── 2. Form 941 PDF: pdf-lib self-hosted, cdnjs the fallback; errors as a note on the card ──
rep("""var PDFLIB_URL='https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', FORM_URL='forms/f941-2026.pdf';
function loadPdfLib(){
  if(W.PDFLib && W.PDFLib.PDFDocument) return Promise.resolve(W.PDFLib);
  if(UI.libP) return UI.libP;
  UI.libP=new Promise(function(ok, no){ var sc=document.createElement('script'); sc.src=PDFLIB_URL; sc.async=true;
    sc.onload=function(){ W.PDFLib ? ok(W.PDFLib) : no(new Error('pdf-lib did not load')); };
    sc.onerror=function(){ UI.libP=null; no(new Error('could not load pdf-lib from cdnjs')); }; document.head.appendChild(sc); });
  return UI.libP;
}""", """/* FIELDOFFICE: our own copy first (vendor/, the same bytes as cdnjs), cdnjs the fallback */
var PDFLIB_URLS=['/vendor/pdf-lib-1.17.1.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'], FORM_URL='forms/f941-2026.pdf';
function loadPdfLib(){
  if(W.PDFLib && W.PDFLib.PDFDocument) return Promise.resolve(W.PDFLib);
  if(UI.libP) return UI.libP;
  var one=function(u){ return new Promise(function(ok, no){ var sc=document.createElement('script'); sc.src=u; sc.async=true;
    sc.onload=function(){ W.PDFLib && W.PDFLib.PDFDocument ? ok(W.PDFLib) : no(new Error('pdf-lib did not load')); };
    sc.onerror=function(){ try{ sc.remove(); }catch(e){} no(new Error('could not load pdf-lib')); }; document.head.appendChild(sc); }); };
  UI.libP=PDFLIB_URLS.reduce(function(p, u){ return p.catch(function(){ return one(u); }); }, Promise.reject(new Error('start')))
    .catch(function(){ UI.libP=null; throw new Error('the PDF tool (pdf-lib) could not be loaded — check the connection and try again'); });
  return UI.libP;
}""")
rep("""    if(miss.length) alert('The PDF was made, but the '+miss.join(', ')+' is missing in Payroll → Settings — write it on the form by hand.');
  }catch(e){ alert('The filled PDF could not be made: '+(e && e.message)+'\\nThe numbers on the worksheet are still right — copy them onto the form.'); }""",
    """    if(miss.length) foNote('The PDF was made, but the '+miss.join(', ')+' is missing in Payroll → Settings — write it on the form by hand.', 'warn', btn);
  }catch(e){ foNote('The filled PDF could not be made: '+(e && e.message)+'\\nThe numbers on the worksheet are still right — copy them onto the form.', 'err', btn); }   /* FIELDOFFICE: a note on the card, not alert() */""")
rep("""async function downloadPdf(R, set, btn){""",
    """function foNote(m, k, el){ try{ if(W._gcFoNote) W._gcFoNote(m, k, el && el.parentNode ? el : null); }catch(e){} }   /* FIELDOFFICE */
function foAsk(m, y){ return W._gcFoAsk ? W._gcFoAsk(m, y) : Promise.resolve(false); }
async function downloadPdf(R, set, btn){""")

# ── 3. Mark filed: an on-page yes / no; the date note inline ──
rep("""if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(dt)){ alert('Pick the date it was filed.'); return; }
    var cf=s(card.querySelector('[data-fc]').value).trim(); if(!cf && !confirm('No confirmation number — mark it filed anyway?')) return;""",
    """if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(dt)){ foNote('Pick the date it was filed.', 'warn', fb); return; }
    var cf=s(card.querySelector('[data-fc]').value).trim(); if(!cf && !(await foAsk('No confirmation number — mark it filed anyway?', '📮 Mark filed'))) return;   /* FIELDOFFICE: was window.confirm() */""")

# ── 3b. the 941 worksheet's confirms: an on-page yes / no ──
rep("""catch(e){ alert('Could not save: '+(e&&e.message)); return; } render(body); }""",
    """catch(e){ foNote('Could not save: '+(e&&e.message), 'err'); return; } render(body); }   /* FIELDOFFICE: a note, not alert() */""")
rep("""if(!confirm('Nobody at all was paid wages in '+MONTHS[+mk.slice(5,7)-1]+' '+mk.slice(0,4)+'?')) return; _ack(function(st){ var a=Array.isArray(st.f941NoPayMonths)?st.f941NoPayMonths:[]; if(a.indexOf(mk)<0) a.push(mk); st.f941NoPayMonths=a; }); }; });""",
    """foAsk('Nobody at all was paid wages in '+MONTHS[+mk.slice(5,7)-1]+' '+mk.slice(0,4)+'?', '✓ Yes, nobody was paid').then(function(y){ if(y) _ack(function(st){ var a=Array.isArray(st.f941NoPayMonths)?st.f941NoPayMonths:[]; if(a.indexOf(mk)<0) a.push(mk); st.f941NoPayMonths=a; }); }); }; });   /* FIELDOFFICE: was window.confirm() */""")
rep("""if(!confirm('Every check is entered exactly as paid, and Line 7 ('+money(v)+') is just the cents from checks paid separately?')) return; _ack(function(st){ st.f941L7Ok=Object.assign({}, st.f941L7Ok||{}); st.f941L7Ok[UI.sel.year+'-Q'+UI.sel.q]=v; }); };""",
    """foAsk('Every check is entered exactly as paid, and Line 7 ('+money(v)+') is just the cents from checks paid separately?', '✓ Yes, that is right').then(function(y){ if(y) _ack(function(st){ st.f941L7Ok=Object.assign({}, st.f941L7Ok||{}); st.f941L7Ok[UI.sel.year+'-Q'+UI.sel.q]=v; }); }); };   /* FIELDOFFICE: was window.confirm() */""")
rep("""if(!confirm('No 941 deposits were made for Q'+UI.sel.q+' '+UI.sel.year+', and you are paying the balance now?')) return; _ack(function(st){ st.f941PayLater=Object.assign({}, st.f941PayLater||{}); st.f941PayLater[UI.sel.year+'-Q'+UI.sel.q]=new Date().toISOString(); }); };""",
    """foAsk('No 941 deposits were made for Q'+UI.sel.q+' '+UI.sel.year+', and you are paying the balance now?', '✓ Yes, paying it now').then(function(y){ if(y) _ack(function(st){ st.f941PayLater=Object.assign({}, st.f941PayLater||{}); st.f941PayLater[UI.sel.year+'-Q'+UI.sel.q]=new Date().toISOString(); }); }); };   /* FIELDOFFICE: was window.confirm() */""")

# ── 4. 💎 CRM health: the admin role only (crm-health answers 403 to everyone else) ──
rep("""  { id: 'gc-dm-crmhealth', ic: '🩺', l: 'CRM health (job health, data health)', can: staff, run: adm('crmhealth') },""",
    """  { id: 'gc-dm-crmhealth', ic: '🩺', l: 'CRM health (job health, data health)', can: function(){ return vas() ? /^admin$/i.test(role()) : realAdmin(); }, run: adm('crmhealth') },   /* FIELDOFFICE: crm-health is admin / owner only (403 for the office) */""")

# ── 1. the office / admin Home: nothing on today's schedule → the company's active jobs ──
rep("""  var c = all.filter(function(p){ return schedToday(p).length > 0; });   /* admin / office / others: the company's day */
  return { today: true, company: true, list: c };""",
    """  var c = all.filter(function(p){ return schedToday(p).length > 0; });   /* admin / office / others: the company's day */
  if (!c.length && all.length) {   /* FIELDOFFICE: nothing on today's schedule → the company's active jobs, newest first (Home was empty) */
    var at = function(p){ return Date.parse(s(p.updatedAt || p.createdAt)) || 0; };
    return { today: false, company: true, recent: true, total: all.length, list: all.slice().sort(function(a, b){ return at(b) - at(a); }).slice(0, 12) };
  }
  return { today: true, company: true, list: c };""")
rep("""      var title = m.J.company ? 'Today on the schedule' : (m.J.today ? 'My jobs today' : 'My active jobs');
      h += '<div class="fh-sec"><span>' + title + ' (' + m.J.list.length + ')</span>""",
    """      var title = m.J.company ? (m.J.recent ? 'Active jobs' : 'Today on the schedule') : (m.J.today ? 'My jobs today' : 'My active jobs');   /* FIELDOFFICE: recent */
      h += '<div class="fh-sec"><span>' + title + ' (' + (m.J.recent ? m.J.total : m.J.list.length) + ')</span>""")

# ── 10. PM pay check (Review on the office Home): "✓ Checked — this is right" asked Why? with window.prompt() → a note box on the card ──
rep("""    var note = W.prompt('✓ Checked — this is right.\\n' + f.name + (f.payDate ? ' ' + f.payDate : '') + ': ' + f.reason + '\\n\\nWhy is it right? (required)');
    if(note == null) return; note = s(note).trim(); if(!note){ W.alert('A note is needed to clear the flag.'); return; }""",
    """    var note = await foWhy(b, '✓ Checked — this is right.\\n' + f.name + (f.payDate ? ' ' + f.payDate : '') + ': ' + f.reason + '\\n\\nWhy is it right? (required)');   /* FIELDOFFICE: a box on the card, was window.prompt() */
    if(note == null) return;""")
rep("""function wire(el, R, again){
  Array.prototype.forEach.call(el.querySelectorAll('[data-pmp-job]')""", """/* FIELDOFFICE: the "why is it right?" box under the button (was window.prompt()) → Promise<string|null> (Cancel = null; a note is required) */
function foWhy(btn, msg){
  return new Promise(function(res){
    var nx = btn.nextElementSibling; if(nx && nx.getAttribute && nx.getAttribute('data-fo-why')) nx.remove();
    var bx = document.createElement('div'); bx.setAttribute('data-fo-why', '1'); bx.style.cssText = 'margin:8px 0;padding:10px;border:1px solid #d1d5db;border-radius:10px;background:#f9fafb;color:#111827;font-size:13px';
    var tx = document.createElement('div'); tx.style.cssText = 'white-space:pre-line;margin-bottom:6px'; tx.textContent = msg; bx.appendChild(tx);
    var ta = document.createElement('textarea'); ta.rows = 3; ta.setAttribute('aria-label', 'Why is it right?'); ta.style.cssText = 'display:block;width:100%;box-sizing:border-box;padding:8px;border:1px solid #d1d5db;border-radius:8px;font:14px Inter,Arial,sans-serif;background:#fff;color:#111827'; bx.appendChild(ta);
    var msgEl = document.createElement('div'); bx.appendChild(msgEl);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:8px'; bx.appendChild(row);
    var done = function(v){ bx.remove(); res(v); };
    [['✓ Save — it is right', 'border:0;background:#16a34a;color:#fff', function(){ var v = s(ta.value).trim(); if(!v){ msgEl.innerHTML = ''; try{ if(W._gcFoNote) W._gcFoNote('A note is needed to clear the flag.', 'warn', msgEl); }catch(e){} ta.focus(); return; } done(v); }],
     ['Cancel', 'border:1px solid #e5e7eb;background:#fff;color:#374151', function(){ done(null); }]].forEach(function(x){
      var b = document.createElement('button'); b.type = 'button'; b.textContent = x[0]; b.style.cssText = 'flex:1;padding:10px;border-radius:8px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;' + x[1]; b.onclick = x[2]; row.appendChild(b); });
    btn.parentNode.insertBefore(bx, btn.nextSibling); try{ ta.focus(); }catch(e){}
  });
}
function wire(el, R, again){
  Array.prototype.forEach.call(el.querySelectorAll('[data-pmp-job]')""")

if src == src0:
    print('FIELDOFFICE already applied'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('FIELDOFFICE applied')
