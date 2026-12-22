#!/usr/bin/env python3
"""patch PMOWNWORK (owner 12/22: a PM "is seeing leads and projects that aren't his"; "PMs get leads only from admin or office. We text them the
lead or assign on CRM and it texts them"; 12/19 "PMs not named admin only see their work").  By ROLE, never a name.
  * jobs: a PM's lists, schedule, messages and search hold his own jobs only (PMPOSTALL had put every job there; a job with no PM is not his either).
    An APM keeps every job (owner 12/21). A PM still POSTS on any job: "＋ Post on another job" (Projects, and the phone's Pick a Job) finds it by
    name, PO or address and opens it; it never joins his lists.
  * leads (PM / APM / insurance / roofing PM): only the ones an admin / the office gave him, his own, or one he is already working. Not every roofing /
    insurance lead for the Senior seats, not one an automation put on him, not one where he was added as the second person by itself.
  * 🙋 Unclaimed leads: the office, admins and estimators. The server refuses a PM too (_lib/leadqueue.js).
Idempotent. The page blocks are word for word tools/pmpostall.js, leadqueue_ui.js, roleday2_block.js, myday_block.js."""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
if '__GC_PATCH_PMOWNWORK__' in src: print('PMOWNWORK: already patched'); sys.exit(0)
def put(t, a, b, where):
    assert t.count(a) == 1, (where, t.count(a), a[:90]); return t.replace(a, b)
def both(f, pairs):
    global src
    p = os.path.join(HERE, f); t = open(p, encoding='utf-8').read()
    for a, b in pairs:
        src = put(src, a, b, 'index.html')
        if b not in t: t = put(t, a, b, f)
    open(p, 'w', encoding='utf-8').write(t)

both('pmpostall.js', [
("     • PM / APM: every job opens and takes posts (notes, photos / files, daily logs, job messages, receipts, tasks, schedule work) —\n       window._gcProjVisible / window._gcCanSeeProject say yes for them on every job. Admins / office: as before.\n",
 "     • PM / APM: every job takes posts (notes, photos / files, daily logs, job messages, receipts, tasks, schedule work). Admins / office: as before.\n       patch PMOWNWORK (owner 12/22): an APM has every job in his lists; a PM has his OWN jobs only, and opens another one to post on it\n       with ＋ Post on another job (it never joins his lists).\n"),
("/* ── 1. every job for a PM / APM ── */", "/* ── 1. an APM: every job. A PM: his own, plus one he picked with ＋ Post on another job (asked about one job at a time — never in a list) ── */\n/* __GC_PATCH_PMOWNWORK__ */\nvar PICKED = {};\nfunction pmOnly(u){ return postAll(u) && !(u ? isApm(s(u.role)) : apmNow()); }\nfunction picked(p){ return !!p && PICKED[s(p.id)] === 1; }"),
("if (j && !j.deleted && postAll()) return true;", "if (j && !j.deleted && apmNow() && postAll()) return true;"),
("if (p && postAll(u && u.role ? u : null)) return true; } catch (e) {}", "var me = u && u.role ? u : null; if (p && postAll(me)) { if (!pmOnly(me) || picked(p)) return true; if (!s(p.pm)) return !!(W._gcProjVisibleOwn && W._gcProjVisibleOwn(p, u)); } } catch (e) {}"),
("    w2.__ppa = true; W._gcCanSeeProject = w2;\n  }\n}\nwrapVis();\n", """    w2.__ppa = true; W._gcCanSeeProject = w2;
  }
  var h = W._gcProjScope;
  if (typeof h === 'function' && !h.__ppa) {
    var w3 = function(list){ var r = h.apply(this, arguments); try { if (Array.isArray(list) && list.length === 1 && !r.length && picked(list[0]) && pmOnly()) return list; } catch (e) {} return r; };
    w3.__ppa = true; W._gcProjScope = w3;
  }
}
wrapVis();
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function openOther(pid){
  PICKED[s(pid)] = 1; var o = D.getElementById('gc-postother'); if (o) o.remove();
  try { if (D.documentElement.classList.contains('_fieldmode') && typeof W._gcJobDashboard === 'function') W._gcJobDashboard(pid); else W._navToJob(pid); } catch (e) { warn(e); }
}
function postOther(){
  if (!pmOnly()) return; var o = D.getElementById('gc-postother'); if (o) o.remove();
  o = D.createElement('div'); o.id = 'gc-postother'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Post on another job');
  o.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(27,22,64,.45);display:flex;align-items:flex-start;justify-content:center;padding:8vh 14px 14px;font:15px Arial,sans-serif;color:#1b1640';
  o.innerHTML = '<div style="background:#fff;border-radius:14px;width:100%;max-width:460px;padding:16px;box-sizing:border-box"><div style="display:flex;justify-content:space-between;align-items:center"><b>Post on another job</b><button type="button" data-po-x aria-label="Close" style="border:0;background:none;font-size:20px;min-width:44px;min-height:44px;cursor:pointer">✕</button></div>'
    + '<input data-po-q type="search" placeholder="Job name, PO or address" aria-label="Job name, PO or address" style="width:100%;box-sizing:border-box;min-height:44px;padding:8px 12px;border:1px solid #c9c4e6;border-radius:10px;font-size:16px"><div data-po-l style="margin-top:8px;max-height:50vh;overflow:auto;color:#55626F">Type at least 3 letters.</div></div>';
  D.body.appendChild(o); var q = o.querySelector('[data-po-q]'), l = o.querySelector('[data-po-l]');
  q.addEventListener('input', function(){
    var v = low(q.value); if (v.length < 3) { l.textContent = 'Type at least 3 letters.'; return; }
    var hit = ((W._crm && W._crm.projects) || []).filter(function(p){ return p && p.id && !p.deleted && !p.tombstoned && [p.name, p.po, p.autoPO, p.address].some(function(x){ return low(x).indexOf(v) >= 0; }); }).slice(0, 8);
    l.innerHTML = hit.length ? hit.map(function(p){ return '<button type="button" data-po-id="' + esc(p.id) + '" style="display:block;width:100%;text-align:left;min-height:48px;padding:8px 10px;margin:0 0 6px;border:1px solid #d6d3ea;border-radius:10px;background:#fff;color:#1b1640;font:15px Arial;cursor:pointer"><b>' + esc(p.name) + '</b><br><span style="color:#55626F;font-size:13px">' + esc([p.po || p.autoPO, p.address].filter(Boolean).join(' · ')) + '</span></button>'; }).join('') : 'No job matches that.';
  });
  o.addEventListener('click', function(e){ var b = e.target.closest ? e.target.closest('[data-po-id]') : null; if (b) return openOther(b.getAttribute('data-po-id')); if (e.target === o || (e.target.closest && e.target.closest('[data-po-x]'))) o.remove(); });
  try { q.focus(); } catch (e) {}
}
/* the button: under the Projects heading, and in the phone's Pick a Job */
function postBtn(){
  var on = pmOnly(), pick = D.getElementById('_gcJobPick'), h1 = [].filter.call(D.querySelectorAll('#root h1'), function(h){ return s(h.textContent) === 'Projects'; })[0];
  [['gc-postother-desk', h1 && h1.parentElement], ['gc-postother-phone', pick && pick.firstElementChild]].forEach(function(x){
    var b = D.getElementById(x[0]); if (!on || !x[1]) { if (b) b.remove(); return; } if (b && b.parentElement === x[1]) return; if (b) b.remove();
    b = D.createElement('button'); b.id = x[0]; b.type = 'button'; b.setAttribute('data-gc-keep', '1'); b.textContent = '＋ Post on another job'; b.onclick = postOther;
    b.style.cssText = 'display:block;margin:8px 0 0;min-height:40px;padding:6px 14px;border-radius:999px;border:1px solid #c9c4e6;background:#fff;color:#1b1640;font:600 14px Arial;cursor:pointer'; x[1].appendChild(b);
  });
}
W._gcPostOther = { open: postOther, pick: openOther };
"""),
("function paint(){\n  if (BUSY) return; if (!noCust()) return;", "function paint(){\n  if (BUSY) return; try { postBtn(); } catch (e) { warn(e); } if (!noCust()) return;"),
("PMs / APMs post on every job;", "a PM sees his own jobs and can post on any job; an APM sees every job;"),
])
both('leadqueue_ui.js', [
("function canSee(){ return isAdmin() || isOffice() || taker(meUser()); }", "/* patch PMOWNWORK (owner 12/22: \"PMs get leads only from admin or office\"): not a PM / APM; an estimator as before */\nfunction canSee(){ if (isAdmin() || isOffice()) return true; var u = meUser(); return !!u && taker(u) && /estimat/i.test(roleText(u)) && !/project manager|\\bpm\\b|\\bapm\\b|assistant p/i.test(roleText(u)); }"),
("PMs, APMs and estimators take these;", "Estimators can take these;"),
])
both('roleday2_block.js', [
("{ k: 'leads', t: '🙋 Unclaimed leads', d: 'In ◈ Leads: the leads given to you, and open leads you can take.', b: 'Open Leads' }", "{ k: 'leads', t: '◈ Your leads', d: 'In ◈ Leads: the leads the office or an admin gave you.', b: 'Open Leads' }"),
("📅 Set appointment. 🙋 Unclaimed leads are open for you to take.", "📅 Set appointment. The office or an admin gives you leads and you get a text."),
])
OUT = []
def seat(a, b):
    global src; src = put(src, a, b, 'index.html')
seat("""  if (/insur/.test(x)) { try { if (R.holder && is(R.holder('insurance'))) return { kind: 'insurance', why: 'Senior Insurance PM' }; } catch (e) {} return { kind: 'mine', why: 'insurance PM — assigned to me' }; }
  if (/roof/.test(x)) return { kind: 'roofing', why: 'roofing profile' };
  try { if (R.holder && is(R.holder('insurance'))) return { kind: 'insurance', why: 'Senior Insurance PM' }; } catch (e) {}
  try { if (R.holder && is(R.holder('roofing'))) return { kind: 'roofing', why: 'Senior Roofing PM' }; } catch (e) {}
""", """  /* patch PMOWNWORK (owner 12/19, 12/22): the Senior Insurance / Roofing PM seats and profiles see their own leads, like every PM */
""")
seat("function mineL(l){ var me = low(myName()),", """/* patch PMOWNWORK (owner 12/22: "PMs get leads only from admin or office"): a lead an automation put on a PM — the 5 PM / 48 h / lead-role rules, a hold
   the clock released — is not his until a person gives it to him or he works it (the same marks as the server's _lib/pmlsa.js autoMarks). */
var AUTO_BY_P = /^(auto\\b|automatic|lead inbox|system|crm\\b|server|grayco text|lead ?watch|routing|default|google docs|5 ?pm|48|2-hour insurance rule)/i;
function pmFam(){ try { if (isAdmin() && !(W._gcVAS && W._gcVAS.active && W._gcVAS.active())) return false; var f = W._gcMyScope && W._gcMyScope.family(); if (f) return f === 'pm'; } catch (e) {} var x = low(myScope().label); return !/admin|owner|office|estimat|mitig/.test(x) && /project manager|\\bpm\\b|\\bapm\\b|assistant p|insur|roof/.test(x); }
function autoGiven(l){
  var h = l.hold && typeof l.hold === 'object' ? l.hold : {}, pa = l.pmAssign && typeof l.pmAssign === 'object' ? l.pmAssign : {}, me = low(myName()), em = myEmail();
  if (/^(admin|office|self|own)$/.test(low(pa.role)) || l.assignConfirmed === true || l.assignedByAdmin === true) return false;
  if ([l.pmOwn, l.ownLeadClaim, l.ownLead, l.leadIsMine, l.selfGenerated, l.pmSourced, l.createdByPm].some(Boolean)) return false;
  var by = s(l.assignedBy); if (by && !AUTO_BY_P.test(by)) return false;
  if (!(AUTO_BY_P.test(by) || s(l.autoAssignedAt) || l.auto48 || (h.state === 'auto' && (!s(h.doneBy) || low(h.doneBy) === 'auto')) || (l.lwSent && s(l.lwSent.at)))) return false;
  var mine = function(v){ v = low(v); return !!v && (v === me || v === em); };
  return !(mine(l.contactedBy) || arr(l.activity).some(function(a){ return a && !/^(assign|system|import|priority)$/.test(s(a.type)) && (mine(a.by) || mine(a.savedBy)); }));
}
function mineL(l){ if (pmFam()) { if (autoGiven(l)) return false; if ([l.pm, l.estimator, l.apm, l.assignee, l.assignedTo, l.pmEmail, l.estimatorEmail].every(function(v){ v = low(v); return !v || (v !== low(myName()) && v !== myEmail()); })) { var co = ((W._gcLeadRoles && W._gcLeadRoles.coList) ? W._gcLeadRoles.coList(l) : arr(l.coAssignees)).filter(function(c){ return c && (low(c.name) === low(myName()) || (myEmail() && low(c.email) === myEmail())); }); if (co.length && !co.some(function(c){ return s(c.by) || c.role !== 'roofing'; })) return false; } }
  var me = low(myName()),""")
# the job opener asks the same rule (a picked job opens; it had its own copy and sent an access request)
seat("if(proj && !canSee(u, proj)){", "if(proj && !canSee(u, proj) && !window._gcCanSeeProject(u, proj)){   /* patch PMOWNWORK */")
# the phone's first screen, "Estimates to build": the same lead rule
seat("(typeof W._gcAppLeadOk !== 'function' || W._gcAppLeadOk(l)) /* APPLEADS */ && [l.assignedTo, l.pm, l.estimator, l.owner]", "(typeof W._gcAppLeadOk !== 'function' || W._gcAppLeadOk(l)) /* APPLEADS */ && (!W._gcLeadScope || W._gcLeadScope.has(l)) /* PMOWNWORK */ && [l.assignedTo, l.pm, l.estimator, l.owner]")
# 📨 Waiting: a lead an automation put on a PM waits for the office / an admin, not for him
seat("function canSee(l){ return isAdmin() || isOffice() || sentToMe(l); }", "function canSee(l){ return isAdmin() || isOffice() || sentToMe(l); }\nfunction given(l){ try { return !W._gcLeadScope || !!W._gcLeadScope.has(l); } catch (e) { return true; } }   /* patch PMOWNWORK */")
seat("function sentToMe(l){ var e = myEmail(), n = low(myName()); return (!!e && low(l.pmEmail) === e) || (!!n && low(l.pm) === n); }\n/* by role: admins", "function sentToMe(l){ var e = myEmail(), n = low(myName()); return ((!!e && low(l.pmEmail) === e) || (!!n && low(l.pm) === n)) && given(l); }\n/* by role: admins")
p = os.path.join(HERE, 'myday_block.js'); m = open(p, encoding='utf-8').read()
import re
i = src.index("New to the CRM? Start with ◈ Leads → 🙋 Unclaimed lead")
a = re.match(r"New to the CRM\? Start with ◈ Leads → 🙋 Unclaimed leads?[^<'\"]*", src[i:]).group(0)
b = 'New to the CRM? The office or an admin gives you leads; they show in ◈ Leads.'
src = put(src, a, b, 'index.html'); m = m if b in m else put(m, a, b, 'myday'); open(p, 'w', encoding='utf-8').write(m)
open(path, 'w', encoding='utf-8').write(src); print('PMOWNWORK: patched', path)
