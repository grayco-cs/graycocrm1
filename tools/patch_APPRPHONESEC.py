#!/usr/bin/env python3
"""patch APPRPHONESEC (owner 12/23) — the phone's ✅ Approvals page (My Approvals) in the computer's sections: "Only you", then "Shared",
one fold-out group per type; a search box and type buttons on top; closed groups hold no cards; and it no longer freezes with hundreds
waiting. The computer's "All" / "Waiting on a PM" … lists use the same groups. Idempotent: a second run prints "already patched" (and
brings the block up to tools/apprphonesec_block.js if it differs).

  python3 tools/patch_APPRPHONESEC.py [index.html]

  1. the approval centre (_gcOpenPmApprovals): each card's text and its buttons become functions (word for word the same), so the page in
     sections and the computer's pop-up draw the very same cards; on the phone render() hands over to window._gcApprPhoneSec.mount;
     its 0.7-s look-again no longer re-reads the expenses there.
  2. the expense card of "Expenses to Approve" → window._gcExpCard (the sheet draws the same text as before).
  3. patch AP2: window._gcAp2Cards (the ✅ queue cards); patch gate fix_3: window._gcApprOther ("Other approvals"); both leave the
     phone page's layout to the sections. LAUNCHQUIET: no second copy of the notices above the sections.
  4. patch APX: _gcAPX.lite (what the sections need of a queue card), panelAt opens the card's group, the filtered lists in type groups.
  5. tools/apprslim_block.js, tools/apprsmooth_block.js, tools/launchquiet.js brought up to date in the page.
  6. an approval stopped by the pay check / "pick the job first" is no longer kept as approved by patch APPRPHONE (the card left and
     "approved" went to the cloud although nobody approved it).
  7. speed: invoices and jobs looked up once per list (patch JOBMATCH), no second style pass on opening, the Home is not rebuilt while the
     page covers it; patch CUSTALL's look for the customer list at most every 5 s (it could loop for good). (cardsrc.js, edited itself: the same for the "CO work not done" check of every card at every count.)
  8. <script id="gc-patch-apprphonesec"> (tools/apprphonesec_block.js, word for word) after the APPRSLIM block.
Every anchor must occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
start = src
MARK = '__GC_PATCH_APPRPHONESEC__'


def tool(name):
    return open(os.path.join(HERE, name), encoding='utf-8').read()


part = tool('apprphonesec_block.js').rstrip('\n')
assert '</script' not in part.lower() and MARK in part
OPEN, SHUT = '<script id="gc-patch-apprphonesec">\n', '\n</script><!-- /APPRPHONESEC -->'
done = []


def block(open_, shut, text, what):
    """the block between its tags = the tools file, word for word"""
    global src
    assert src.count(open_) == 1, (what, src.count(open_))
    a = src.index(open_) + len(open_)
    b = src.index(shut, a)
    if src[a:b] != text:
        src = src[:a] + text + src[b:]
        done.append(what)


if MARK in src:
    block(OPEN, SHUT, part, 'block refreshed')
    if src == start:
        print('APPRPHONESEC: already patched'); sys.exit(0)
    open(path, 'w', encoding='utf-8').write(src)
    print('APPRPHONESEC: ' + ', '.join(done)); sys.exit(0)


def rep(old, new, what):
    global src
    assert src.count(old) == 1, (what, src.count(old))
    src = src.replace(old, new)
    done.append(what)


def cut(a, b, what, lo=0, hi=None):
    """the text from a (kept in it) up to b, each found once in src[lo:hi]"""
    hi = len(src) if hi is None else hi
    seg = src[lo:hi]
    assert seg.count(a) == 1, (what, 'start', seg.count(a))
    i = seg.index(a)
    j = seg.index(b, i)
    return lo + i, lo + j


# ── 1. the approval centre ──
A0 = src.index('/* ===== GrayCo PM Approval Center')
A1 = src.index("console.log('[GC] PM approval center loaded.');", A0)
sec = src[A0:A1]


def srep(old, new, what, n=1):
    global sec
    assert sec.count(old) == n, (what, sec.count(old))
    sec = sec.replace(old, new)


def body(head, tail, name, arg, what):
    """a forEach body → function name(arg){ … return '<card>'; } (the same text), and the loop calls it"""
    global sec
    assert sec.count(head) == 1, (what, sec.count(head))
    i = sec.index(head) + len(head)
    j = sec.index(tail, i)
    b = sec[i:j]
    assert b.count('html+=') == 1, (what, b.count('html+='))
    sec = sec[:i] + '\n          html+=' + name + '(' + arg + ');' + sec[j:]
    return '    function ' + name + '(' + arg + '){' + b.replace('html+=', 'return ') + '\n    }\n'


fns = body('_pend.forEach(function(em){', '\n          });\n        }\n      }catch(e){}', 'emHtml', 'em', 'e-mail card')
fns += body('        subs.forEach(function(a){', '\n        });\n      }\n\n      // INVOICES TO SIGN OFF', 'subHtml', 'a', 'sub card')
fns += body('        toSign.forEach(function(iv){', '\n        });\n      }\n\n      // PROGRESS UPDATES', 'invHtml', 'iv', 'invoice card')
# the source list
i = sec.index('          var _unsourced=projects.filter(function(p){')
j = sec.index('          if(_unsourced.length){', i)
un = sec[i:j].rstrip()
assert un.endswith('});')
sec = sec[:i] + '          var _unsourced=unsourced();\n' + sec[j:]
fns += '    function unsourced(){\n      if(!adm) return [];\n' + un.replace('          var _unsourced=projects', '          return projects') + '\n    }\n'
i = sec.index("            var _users=(window._crm&&window._crm.users)||[];\n            var _opts=")
j = sec.index("            html += '<div style=\"background:#1c2b18;", i)
opts = sec[i:j]
sec = sec[:i] + '            var _opts=srcOpts();\n' + sec[j:]
fns += '    function srcOpts(){\n' + opts.replace('var _opts=', 'return ') + '    }\n'
# the buttons
W1 = "      // Wire the \"job needs a source\" dropdowns"
W2 = "      var close=document.createElement('button'); close.textContent='Close';"
i = sec.index(W1); j = sec.index(W2, i); w1 = sec[i:j]
sec = sec[:i] + '      wireCards(card);\n' + sec[j:]
W3 = '\n      // wire\n'
W4 = '\n    }\n    render();\n    /* patch APPROVALSFIX */'
i = sec.index(W3) + len(W3); j = sec.index(W4, i); w2 = sec[i:j]
sec = sec[:i] + '      /* patch APPRPHONESEC: wireCards(card), above */' + sec[j:]
fns += '    function wireCards(card){\n' + w1 + w2 + '\n    }\n'
HANDOFF = """    /* patch APPRPHONESEC: the cards and their buttons as functions — the phone page in sections and this pop-up draw the very same ones */
    var inAct=false;
    function fresh(){ projects=(window._crm&&window._crm.projects)||projects; invoices=(window._crm&&window._crm.invoices)||invoices; }
    function phAct(row, f){ apAct(row, function(){ inAct=true; try{ f(); }finally{ inAct=false; try{ row.style.opacity=''; row.style.pointerEvents=''; row.removeAttribute('aria-busy'); }catch(e){} } }); }   /* one redraw after the decision (its event), not two; stopped by the pay check: the card can be tapped again */
    function phAgain(){ try{ if(window._gcApprovalSetFresh) window._gcApprovalSetFresh(); }catch(e){} render(); }
""" + fns + """    var SRC={ p:null, l:null };
    var PF={ sub:subHtml, inv:invHtml, eq:emHtml, wire:wireCards, act:phAct, again:phAgain, admin:function(){ return adm; }, now:fresh,
      /* everything the page listed before it had sections (the same rules), whoever it waits on: what is not in the approval set (a bill with the job's PM, on a finished job \u2026) is still listed */
      rest:function(){
        fresh(); var o=[], J={}; projects.forEach(function(p){ if(p) J[p.id]=p; });
        function ls(k){ try{ var v=JSON.parse(localStorage.getItem(k)||'[]'); return Array.isArray(v)?v:[]; }catch(e){ return []; } }
        ls('gc_sub_approvals').forEach(function(a){ if(a&&a.status==='pending_pm'&&(adm||a.pmName===mn)) o.push({k:'sub',ids:[a.invId,a.id],pid:a.pid,pm:a.pmName,t:a.sub||a.desc,at:a.createdAt}); });
        invoices.forEach(function(iv){ if(!iv||iv.type!=='client') return; var st=(iv.status||'').toLowerCase(); if(st!=='draft'&&st!=='pending'&&st!=='pm_review') return; var j=J[iv.pid]; if(j&&(adm||j.pm===mn)) o.push({k:'inv',ids:[iv.id],pid:iv.pid,pm:j.pm,t:iv.desc||'Invoice',at:iv.createdAt||iv.date}); });
        ls('gc_email_queue').forEach(function(e){ if(e&&e.status==='pending'&&(adm||(e.pid&&J[e.pid]&&J[e.pid].pm===mn))) o.push({k:'eq',ids:[e.id],pid:e.pid,pm:(J[e.pid]||{}).pm,t:e.subject,at:e.createdAt||e.at}); });
        try{ (window._gcExpenseApprovalsFor?window._gcExpenseApprovalsFor():[]).forEach(function(b){ if(b) o.push({k:'exp',ids:[b.expId,b.id],pid:b.jobId||b.pid,pm:b.pm,t:b.vendor||b.desc,at:b.enteredAt||b.createdAt}); }); }catch(e){}
        return o;
      },
      expAll:function(box){ box.innerHTML='<button id="_paExp" type="button"></button>'; wireCards(box); },
      src:{
        count:function(){ fresh(); if(SRC.p!==projects){ SRC.p=projects; SRC.l=unsourced(); } return { n:SRC.l.length, key:SRC.l.slice(0,26).map(function(p){ return p.id; }).join('|')+'|'+SRC.l.length }; },
        draw:function(box){
          var l=SRC.l||[];
          box.innerHTML='<div style="color:#475569;font-size:13px;margin:2px 4px 8px;">Who brought in each job? Set the first ones here.</div>'+l.slice(0,25).map(function(p){
            return '<div style="display:flex;gap:8px;align-items:center;margin:0 0 6px;"><span style="flex:1;min-width:0;color:#0f172a;font-size:13.5px;">'+esc(p.name||p.client||p.address||p.id)+'</span>'
              +'<select data-srcpid="'+esc(p.id)+'" style="flex:1;min-width:0;min-height:44px;padding:6px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:14px;"><option value="">\\u2014 set source \\u2014</option></select></div>'; }).join('')
            +(l.length>25?'<div style="color:#92400e;font-size:12.5px;margin:0 4px 8px;">+ '+(l.length-25)+' more \\u2014 set these first.</div>':'');
          wireCards(box);
        },
        fill:function(sel){ if(sel.options.length<2) sel.innerHTML=srcOpts(); }   /* the names go in when the list is touched */
      } };
"""
srep('    function render(){\n', HANDOFF + '    function render(){\n      fresh();\n      if(inAct) return;\n      if(window._gcApprPhoneSec && window._gcApprPhoneSec.on()){ window._gcApprPhoneSec.mount(ov, card, PF); return; }\n', 'render')
srep("        ov.remove(); if(window._gcOpenPmApprovals) window._gcOpenPmApprovals();", "        if(ov.__aps){ phAgain(); return; }   /* patch APPRPHONESEC: the page stays, the card leaves */\n        ov.remove(); if(window._gcOpenPmApprovals) window._gcOpenPmApprovals();", 'e-mail act')
assert sec.count('apAct(row, function(){ window._gcPmDecideSub') == 2
sec = sec.replace('apAct(row, function(){ window._gcPmDecideSub', '(ov.__aps?phAct:apAct)(row, function(){ window._gcPmDecideSub')
assert sec.count('isAdminLike()); render(); };') == 1 and sec.count("your note.'); render(); };") == 1
sec = sec.replace('isAdminLike()); render(); };', 'isAdminLike()); if(ov.__aps) phAgain(); else render(); };').replace("your note.'); render(); };", "your note.'); if(ov.__aps) phAgain(); else render(); };")
srep('      var last=sig(), t=SI(function(){\n        if(!ov.parentNode){ CI(t); return; }\n',
     "      var last=ov.__aps?'':sig(), t=SI(function(){\n        if(!ov.parentNode){ CI(t); return; }\n        if(ov.__aps && !ov.__gcApfExp) return;   /* patch APPRPHONESEC: that page is kept current by the approval set's own second (no second read of the expenses) */\n", '0.7 s')
src = src[:A0] + sec + src[A1:]
done.append('approval centre')

# ── 2. the expense card ──
E0 = src.index('  window._gcOpenExpenseApprovals = function(){')
E1 = src.index("  // Background: scan + age every 60s (and once on load)", E0)
sec = src[E0:E1]
i = sec.index('    list.forEach(function(a){\n') + len('    list.forEach(function(a){\n')
j = sec.index('\n    });\n    body.innerHTML=html;', i)
card = sec[i:j]
OPT = "          (crm.projects||[]).filter(function(p){return p&&p.status!=='lost';}).map(function(p){"
assert card.count('html+=') == 1 and card.count(OPT) == 1
k = card.index(OPT); m = card.index(".join('')+", k)
optx = card[k:m] + ".join('')"
card = card[:k] + '          (lite ? expOne(a, job) : expOpts(a, job))+' + card[m + len(".join('')+"):]
sec = sec[:i] + '      html+=expCard(a);' + sec[j:]
EXP = """  /* patch APPRPHONESEC: one expense card (this list and the phone's ✅ Approvals page draw the same one; there the job list is filled when touched) */
  function expOpts(a, job){ var crm=window._crm||{}; return """ + optx.strip() + """; }
  function expOne(a, job){ return job ? '<option value="'+job.id+'" selected>'+((job.autoPO||job.po)?('['+(job.autoPO||job.po)+'] '):'')+String(job.name||job.address||job.id).replace(/</g,'&lt;')+'</option>' : ''; }
  function expCard(a, lite){
      var crm=window._crm||{};
""" + card.replace('html+=', 'return ') + """
  }
  window._gcExpCard = {
    html:function(a){ return expCard(a, true); },
    fill:function(sel){ if(sel.__full) return; sel.__full=1; var v=sel.value, id=sel.getAttribute('data-id'), a=loadQ().find(function(x){ return x&&x.expId===id; })||{ jobId:v }; var job=((window._crm||{}).projects||[]).find(function(p){ return p.id===a.jobId; }); sel.innerHTML='<option value="">-- no job (general overhead) --</option>'+expOpts(a, job); sel.value=v; },
    wire:function(box, act, again){
      var row=box.firstElementChild, q=function(c){ return box.querySelector(c); }, d=q('._eaDetail'), y=q('._eaApprove'), n=q('._eaReject');
      if(d) d.onclick=function(){ if(window._gcShowExpenseDetail) window._gcShowExpenseDetail(d.getAttribute('data-id')); };
      if(y) y.onclick=function(){ act(row, function(){ var id=y.getAttribute('data-id'), sel=q('._eaJobSel'); if(window._gcSetExpenseJob) window._gcSetExpenseJob(id, sel?sel.value:''); window._gcApproveExpense(id); }); };
      if(n) n.onclick=function(){ act(row, function(){ var id=n.getAttribute('data-id'); try{ window._gcRecordApprovalNote&&window._gcRecordApprovalNote('expense', id, 'denied', ''); }catch(e){} window._gcRejectExpense(id, ''); }); };
    } };

"""
src = src[:E0] + EXP + sec + src[E1:]
done.append('expense card')

# ── 3. AP2, gate fix_3 ──
rep("var AP2LIM = 20;\n", """/* patch APPRPHONESEC: the same cards for the phone page in sections */
var ALLM = null;
window._gcAp2Cards = { html: card, wire: wire, sig: function(){ return lastSig; },
  all: function(){ var c = C(); if(!c) return []; var k = c.all.length + '|' + c.loadedAt + '|' + lastSig; if(!(ALLM && ALLM.k === k)) ALLM = { k: k, v: c.all }; return ALLM.v; },
  kept: function(){ var o = {}, have = {}; if(!Object.keys(kept).length) return o; items().forEach(function(x){ have[x.id] = 1; }); shown().forEach(function(x){ if(!have[x.id]) o[x.id] = x; }); return o; } };
var AP2LIM = 20;
""", 'AP2 cards')
rep("  var ov = tagged('green'); if(!ov || !ov.parentNode) return;\n", "  var ov = tagged('green'); if(!ov || !ov.parentNode) return;\n  if(ov.__aps && window._gcApprPhoneSec){ window._gcApprPhoneSec.refresh(); return; }   /* patch APPRPHONESEC: the cards are in their type's group */\n", 'AP2 page')
O0 = src.index('  /* the APPROVE panel: a header with the same number + the To-Do approvals it did not list */')
O1 = src.index('  var NS = window.__GC_NATIVE_SETINTERVAL__ || setInterval;', O0)
sec = src[O0:O1]
srep("      var set = current();\n", "      if (ov.__aps && window._gcApprPhoneSec) { window._gcApprPhoneSec.refresh(); return; }   /* patch APPRPHONESEC */\n      var set = current();\n", 'decorate')
R0 = "other.map(function(x, i){ return "
i = sec.index(R0); j = sec.index("; }).join('');", i)
rowx = sec[i + len(R0):j]
assert '\n' not in rowx
sec = sec[:i] + "other.map(otherRow)" + sec[j + 4:]
i = sec.index("      Array.prototype.forEach.call(box.querySelectorAll('button[data-i]')")
j = sec.index("\n    });\n  }", i)
wirex = sec[i:j]
assert wirex.count('\n') == 1
sec = sec[:i] + '      wireOther(box, other, ov);' + sec[j:]
srep("  function decorate(){\n", "  function otherRow(x, i){ return " + rowx + "; }\n  function wireOther(box, other, ov){\n" + wirex + "\n  }\n  window._gcApprOther = { html: otherRow, wire: wireOther };   /* patch APPRPHONESEC */\n  function decorate(){\n", 'other rows')
# the page is found by its tag first (reading a long page's whole text once a second was the slow part)
srep("Array.prototype.filter.call(document.querySelectorAll('body > div'), function(ov){ return ov.style && ov.style.position === 'fixed' && ", "Array.prototype.filter.call(document.querySelectorAll('body > div'), function(ov){ return ov.style && ov.style.position === 'fixed' && (ov.__aps || ", 'decorate find')
srep(".slice(0, 200)); });\n    cards.forEach", ".slice(0, 200))); });\n    cards.forEach", 'decorate find end')
src = src[:O0] + sec + src[O1:]
done.append('other approvals')

# ── 4. APX ──
rep("  if (!call('_gcOpenPmApprovals')) return;\n", "  if (!call('_gcOpenPmApprovals')) return;\n  try { if (W._gcApprPhoneSec) W._gcApprPhoneSec.reveal(sel); } catch (e) { warn(e); }   /* patch APPRPHONESEC: on the phone its group opens */\n", 'panelAt')
rep("open: open, draw: function(){ fresh(); tick(true); }, recent:", "open: open, lite: function(x, now){ return { kindL: kindLabel(x.kind), title: s(x.title) || (kindLabel(x.kind) + (x.to ? ' to ' + s(x.to) : '')), escalated: escalatedQ(x, now), chain: arr(x.approvals).length > 1, since: Date.parse((x.step === 'admin' ? x.adminSince : '') || x.createdAt || x.updatedAt || 0) || 0 }; },   /* patch APPRPHONESEC */\n  draw: function(){ fresh(); tick(true); }, recent:", 'lite')
rep("  if (slimH) h += slimH; else\n", "  if (!slimH && list.length) { try { if (W._gcApprSlim && W._gcApprSlim.listHtml) slimL = W._gcApprSlim.listHtml(UI.f || 'x', list, function(r){ return rowHtml(r, now, 'tab'); }, lim); } catch (e) { warn(e); slimL = ''; } }   /* patch APPRPHONESEC: All, Waiting on a PM …: a group per type */\n  if (slimH || slimL) h += slimH || slimL; else\n", 'groups')
rep("  var slimH = ''; try { if (!UI.f", "  var slimL = '', slimH = ''; try { if (!UI.f", 'groups var')

# ── 5. the blocks changed with it ──
block('<script id="gc-patch-apprslim">\n', '\n</script><!-- /APPRSLIM -->', tool('apprslim_block.js').rstrip('\n'), 'APPRSLIM')
block('<script id="gc-patch-apprsmooth">\n', '</script>', tool('apprsmooth_block.js'), 'APPRSMOOTH')
PB = "  if (!pill) return;\n  var l = list(), sig = l.map("
rep(PB, "  if (!pill) return;\n  if (W._gcApprPhoneSec && W._gcApprPhoneSec.own(pill.closest('body > *'))) { if (box) box.remove(); return; }   /* patch APPRPHONESEC: they are the page's \"Notices\" group */\n  var l = list(), sig = l.map(", 'notices')

# ── 6. an approval the pay check (or "pick the job first") stopped is not a decision: patch APPRPHONE kept it as approved, hid the card and
#    sent "approved" to the cloud 4 s later. Both stops answer false. With the admin's override note it is one, as before.
rep("try { if (approve !== false && person()) { var t = Date.now(), who = me(); record('sub'", "try { if (approve !== false && r !== false && person()) { var t = Date.now(), who = me(); record('sub'", 'stopped is not approved')
rep("f.call(self, invId, true, s(note) || ('Pay check overridden: ' + n));", "f.call(self, invId, true, s(note) || ('Pay check overridden: ' + n)); try { if (W._gcApprPhone) W._gcApprPhone.record('sub', invId, { status: 'pm_approved', pmDecidedBy: me(), pmDecidedAt: Date.now(), decidedBy: me() }); W.dispatchEvent(new Event('gc-approvals-changed')); } catch (e) {}   /* patch APPRPHONESEC */", 'override')

# ── 7. what made it slow besides the page itself ──
rep("function invOf(id){ id = s(id); return arr(crm().invoices).filter(function(iv){ return s(iv.id) === id; })[0] || null; }\nfunction queue()",
    """var IXI = { l: null, n: -1, m: null };   /* patch APPRPHONESEC: where each invoice is, once per list (it was read end to end for every card) */
function invOf(id){
  id = s(id); var l = crm().invoices; if (!id || !Array.isArray(l)) return null;
  for (var k = 0; k < 2; k++) {
    if (k || IXI.l !== l || IXI.n !== l.length) { IXI = { l: l, n: l.length, m: new Map() }; l.forEach(function(iv, i){ var j = iv && typeof iv === 'object' ? s(iv.id) : ''; if (j && !IXI.m.has(j)) IXI.m.set(j, i); }); }
    var p = IXI.m.get(id), x = p == null ? null : l[p]; if (x && s(x.id) === id) return x;
    if (p == null && !k && IXI.miss === l.length) return null; if (k) IXI.miss = l.length;
  }
  return null;
}
function queue()""", 'invoice lookup')
rep("function projects(){ return arr(crm().projects); }\nvar IXI", """var PJ = { l: null, n: -1, at: 0, v: null };
function projects(){ var l = crm().projects, t = Date.now(); if (PJ.l === l && l && PJ.n === l.length && t - PJ.at < 1000) return PJ.v; PJ = { l: l, n: l ? l.length : -1, at: t, v: arr(l) }; return PJ.v; }   /* patch APPRPHONESEC: one list for a whole page of cards */
var IXI""", 'job list')
rep("var k = kids[i]; try{ if(getComputedStyle(k).position === 'fixed' && test(k)) return k; }catch(e){} }",
    "var k = kids[i]; try{ if(((k.style && k.style.position === 'fixed') || getComputedStyle(k).position === 'fixed') && test(k)) return k; }catch(e){} }   /* patch APPRPHONESEC: its own style first (no extra style pass over the page) */", 'newest')
if 'patch PROBELOOP' not in src:   # the same loop is already ended another way (tools/patch_PROBELOOP.py)
    rep("typeof W.__gcSetCustomersNow !== 'function')) return; probing = true;",
        "typeof W.__gcSetCustomersNow !== 'function')) return;\n  if (Date.now() - PROBED < 5000) return; PROBED = Date.now();   /* patch APPRPHONESEC: with no customer list in yet, each look drew the CRM again, which asked for the next look: the page froze for good (after approving a bill). The queue runs when the list comes in. */\n  probing = true;", 'customer look')
    rep("var probing = false, STAT = {", "var probing = false, PROBED = 0, STAT = {", 'customer look var')
rep("function queue(){ try { return arr(JSON.parse(localStorage.getItem('gc_sub_approvals') || '[]')); } catch (e) { return []; } }\nfunction rowOf(id){ id = s(id); return queue()",
    """var QC = { r: 0, v: null };
function queue(){ var r = null; try { r = localStorage.getItem('gc_sub_approvals'); } catch (e) {} if (QC.r !== r || !QC.v) { var v = []; try { v = arr(JSON.parse(r || '[]')); } catch (e) {} QC = { r: r, v: v }; } return QC.v; }   /* patch APPRPHONESEC: read again only when it changed (with 110 bills waiting the phone's Home stood still 2 s each time) */
function rowOf(id){ id = s(id); return queue()""", 'bills')
SJ = tool('subinvjob_block.js').strip()
i = src.index(SJ[:200]); j = src.index('</script>', i)
if src[i:j].strip() != SJ:
    src = src[:i] + SJ + '\n' + src[j:]
    done.append('SUBINVJOB')
rep("""function topLayer(){
  var best = null, bz = -1e9;
  layers().forEach(function(e){ var z = parseInt(cs(e).zIndex, 10); if (isNaN(z)) z = 0; if (z >= bz) { bz = z; best = e; } });
  return best;
}""", """function topLayer(L){
  var best = null, bz = -1e9;
  (L || layers()).forEach(function(e){ var z = parseInt(cs(e).zIndex, 10); if (isNaN(z)) z = 0; if (z >= bz) { bz = z; best = e; } });
  return best;
}""", 'top page')
rep("    layers().forEach(function(L){\n      var k = kindOf(L);\n", "    var L0 = layers(), T0 = topLayer(L0);   /* patch APPRPHONESEC: the pages are measured once, before the marks below (each look after a mark styled the whole page again) */\n    L0.forEach(function(L){\n      var k = kindOf(L);\n", 'pages once')
rep("!x.closest('.gc-pu-bar') && /^(close|✕|×|done)$/i.test(txt(x))", "x.textContent.length < 40 && !x.closest('.gc-pu-bar') && /^(close|✕|×|done)$/i.test(txt(x))", 'close buttons')
rep("    var T = topLayer(), k = T ? s(T.getAttribute('data-pt-tab')) : '';", "    var T = T0 && T0.isConnected ? T0 : topLayer(), k = T ? s(T.getAttribute('data-pt-tab')) : '';", 'top page once')
COVER = "(W._gcApprPhoneSec && W._gcApprPhoneSec.covers())"
rep("backField(); if (inField()) { render(false); paintTabs(); }", "backField(); if (inField()) { if (!" + COVER + ") render(false); paintTabs(); }   /* patch APPRPHONESEC: the Home is not built again under the Approvals page */", 'home')

# ── 8. the block ──
END = '\n</script><!-- /APPRSLIM -->\n'
rep(END, END + OPEN + part + SHUT + '\n', 'block')
open(path, 'w', encoding='utf-8').write(src)
print('APPRPHONESEC: patched (' + str(len(done)) + ' places)')
