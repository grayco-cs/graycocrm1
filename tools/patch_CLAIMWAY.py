#!/usr/bin/env python3
"""patch CLAIMWAY (owner 12/24: the way of an insurance claim): a car into the house, theft and a sewage backup count as insurance and get their cause (one rule, _lib/insrule.js, word for
word in the page; tools/claimauto_block.js too); an insurance lead says its next step; the job's page has a claim block; a claim is given to another Insurance PM with its lead and its job
(claimway-ui.js). Needs patch CLAIMSTEPS. Idempotent."""
import os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(R, 'index.html'); n = 0
t = open(P, encoding='utf-8', newline='').read()
def once(a, b, what):
    global t, n
    if b in t: return
    if t.count(a) != 1: sys.exit('CLAIMWAY: %s found %d times' % (what, t.count(a)))
    t = t.replace(a, b); n += 1
def same(path, start, end, what):
    """the block of a file, word for word, in the page"""
    global t, n
    f = open(os.path.join(R, path), encoding='utf-8').read(); i = f.index(start); b = f[i:f.index(end, i) + len(end)]
    if b in t: return
    if t.count(start) != 1: sys.exit('CLAIMWAY: %s found %d times' % (what, t.count(start)))
    j = t.index(start); t = t[:j] + b + t[t.index(end, j) + len(end):]; n += 1
same('netlify/functions/_lib/insrule.js', 'var GC_INSRULE = (function(){', '\n})();\n', 'the one rule')
same('tools/claimauto_block.js', 'function cause(t){', '\nvar PROG', 'the cause')
same('tools/claimauto_block.js', "    causeOfLoss: cause(", "\n", 'the cause on a claim')
once("if (LR_INS_TYPE.test(typ) || LR_INS_TEXT.test(tx)) return roof", "if (LR_INS_TYPE.test(typ) || LR_INS_TEXT.test(tx) || (W._gcInsRule && W._gcInsRule.loss(tx))) return roof", 'the words of a lead')
once("['storm', 'Storm'], ['hail', 'Hail'], ['wind', 'Wind'], ['mold', 'Mold'], ['other', 'Other']];", "['storm', 'Storm'], ['tree', 'Tree'], ['hail', 'Hail'], ['wind', 'Wind'], ['mold', 'Mold'], ['vehicle', 'Vehicle'], ['theft', 'Theft / vandalism'], ['other', 'Other']];", 'the list of losses')
once("  if (/wind/.test(t)) return 'wind';\n  if (/storm|tree|lightning|tornado/.test(t)) return 'storm';", "  if (/vehicle/.test(t)) return 'vehicle';   /* patch CLAIMWAY */\n  if (/theft|vandal|burglar/.test(t)) return 'theft';\n  if (/\\btree/.test(t)) return 'tree';\n  if (/wind/.test(t)) return 'wind';\n  if (/storm|lightning|tornado/.test(t)) return 'storm';", 'the kind of loss')
# Leads
once("""    + (r.note ? '<div class="gclu-np" title="' + r.note.tip + '">📝 ' + r.note.t + '</div>' : '') + '</td>'""", """    + (r.note ? '<div class="gclu-np" title="' + r.note.tip + '">📝 ' + r.note.t + '</div>' : '') + (W._gcClaimWay ? W._gcClaimWay.leadRow(l) : '') /* patch CLAIMWAY */ + '</td>'""", 'the lead row')
once("""  return hd
    + (W._gcBidCoi ? W._gcBidCoi.panel(l, bc) : '')   /* patch BIDCOI */""", """  return hd
    + (W._gcClaimWay ? W._gcClaimWay.leadBox(l) : '')   /* patch CLAIMWAY */
    + (W._gcBidCoi ? W._gcBidCoi.panel(l, bc) : '')   /* patch BIDCOI */""", 'the lead')
# the job's page
once(""""gcdocs-"+j.id)/* patch GCDOCS */,e.jsx("div",{style:{display:"flex",gap:0,marginBottom:12""", """"gcdocs-"+j.id)/* patch GCDOCS */,(window._gcClaimWay?window._gcClaimWay.card(e,j):null)/* patch CLAIMWAY */,e.jsx("div",{style:{display:"flex",gap:0,marginBottom:12""", 'the job page')
once("""  APPS.forEach(function(a){ a.render(); });
});""", """  APPS.forEach(function(a){ a.render(); });
  if (window._gcClaimWay) window._gcClaimWay.paint();   /* patch CLAIMWAY */
});""", 'a change of a claim')
once("""  body.insertBefore(b, body.firstChild);
}

/* ── timers: cheap;""", """  body.insertBefore(b, body.firstChild);
  if (window._gcClaimWay) window._gcClaimWay.dash(jobId, body);   /* patch CLAIMWAY */
}

/* ── timers: cheap;""", 'the phone job screen')
once("""try { if (typeof window.__gcbbSub === 'function') window.__gcbbSub('claim'); } catch (e) {} }, 400); }, 200);
}
function makeProject""", """try { if (typeof window.__gcbbSub === 'function' && !(window._gcClaimWay && document.getElementById('gc-claim-card')) /* patch CLAIMWAY: the job itself; its claim block leads back */) window.__gcbbSub('claim'); } catch (e) {} }, 400); }, 200);
}
function makeProject""", 'open the project')
# the claim
once("""cmpButton(c, 'hdr') + (c.projectId && !A.opts.projectId ? '<button class="gcbb-btn sm" data-a="project">Open project ›</button>' : '') + '</div>' +
      (cst ||""", """cmpButton(c, 'hdr') + (c.projectId && !A.opts.projectId ? '<button class="gcbb-btn sm" data-a="project">Open project ›</button>' : '') + '</div>' +
      (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') + /* patch CLAIMWAY */
      (cst ||""", 'the claim')
once("""  return next + auto + suggPanel(c)""", """  return next + auto + (window._gcClaimWay ? window._gcClaimWay.giveHtml(A, c) : '') /* patch CLAIMWAY */ + suggPanel(c)""", 'the easy claim')
once("""function insAll(){ if (Date.now() - INSS.at > 3000)""", """W._gcInsSenior = function(){ return effRole() === 'Insurance' && insAll(); };   /* patch CLAIMWAY */
function insAll(){ if (Date.now() - INSS.at > 3000)""", 'the senior')
once("""function setPm(ids, name){
  var pids = {};""", """function setPm(ids, name){
  var CW = W._gcClaimWay;   /* patch CLAIMWAY: an Insurance PM gets the claim with its lead and its job, and one notice */
  if (CW && s(name) && CW.people().some(function(u){ return low(u.name) === low(name); })) return ids.reduce(function(p, id){ return p.then(function(){ return CW.give(id, name); }); }, Promise.resolve());
  var pids = {};""", 'the list’s PM')
once("""aria-label="PM"><option value="">—</option>' + pms().map(""", """aria-label="PM"><option value="">—</option>' + (W._gcClaimWay && low(W._gcRP && W._gcRP.role && W._gcRP.role()) === 'insurance' ? W._gcClaimWay.people().map(function(u){ return u.name; }) : pms()) /* patch CLAIMWAY */.map(""", 'the list’s names')
# our final estimate
once("""(sideOf(x) ? (sideOf(x) === 'carrier' ? '🏢 ' : '🟨 ') : '') + esc(x.label) + ' · ' + money0(x.totals.rcv)""", """(sideOf(x) ? (sideOf(x) === 'carrier' ? '🏢 ' : '🟨 ') : '') + esc(x.label) + (window._gcClaimWay ? ' (' + esc(window._gcClaimWay.tag(c, x)) + ')' : '') /* patch CLAIMWAY */ + ' · ' + money0(x.totals.rcv)""", 'the versions')
once("""return '<div class="gcbb-kpi"><span>' + esc(x[0]) + '</span><b>' + money(x[1]) + '</b></div>'; }).join('') + '</div></div>';
    var rs = rooms(e)""", """return '<div class="gcbb-kpi"><span>' + esc(x[0]) + '</span><b>' + money(x[1]) + '</b></div>'; }).join('') + '</div></div>' + (window._gcClaimWay ? window._gcClaimWay.finalHtml(A, c, e) : '') /* patch CLAIMWAY */;
    var rs = rooms(e)""", 'the final button')
once("""if (!nextStepFor(x)) { x.status = 'queued'; x.nextAt = 0; x.approvedAt = at; x.approvedBy = me; done = true; }
    return OB.put(x, true);
  });
  return Promise.all(ps).then(function(){
""", """if (!nextStepFor(x)) { x.status = 'queued'; x.nextAt = 0; x.approvedAt = at; x.approvedBy = me; done = true; }
    return OB.put(x, true);
  });
  return Promise.all(ps).then(function(){
    if (done && g[0].kind === 'estimate' && window._gcClaimWay) window._gcClaimWay.approved(c.id, refId);   /* patch CLAIMWAY */
""", 'the OK of an estimate')
once("""  return { carrier: carrier, grayco: grayco.concat(builder)""", """  var fin = window._gcClaimWay && window._gcClaimWay.ourFinal(c); if (fin) grayco = grayco.filter(function(e){ return e.id !== fin.id; }).concat([fin]);   /* patch CLAIMWAY: our final one is the one compared */
  return { carrier: carrier, grayco: grayco.concat(builder)""", 'the comparison')
once("""g = liveEstimates(c).filter(function(e){ return sideOf(e) === 'grayco'; }).pop() || compareChoices(c).grayco[0];
  if (!g) return mutate""", """g = (window._gcClaimWay && window._gcClaimWay.ourFinal(c)) /* patch CLAIMWAY */ || liveEstimates(c).filter(function(e){ return sideOf(e) === 'grayco'; }).pop() || compareChoices(c).grayco[0];
  if (!g) return mutate""", 'the automatic comparison')
once("""var ch = E.compareChoices(c), gr = ch.grayco[0]; if (car && gr) R""", """var ch = E.compareChoices(c), gr = (W._gcClaimWay && W._gcClaimWay.ourFinal(c)) /* patch CLAIMWAY */ || ch.grayco[0]; if (car && gr) R""", 'the closeout comparison')
once("""  if (wonJob(x)) return '';""", """  if (wonJob(x) || x.hasAttribute('data-gcw-box')) return '';""", 'the next step stays on top of the lead')
once("""  html += '<div data-gc-trust-host="1"></div></div>';   /* patch APPRTRUST: 🤝 Trust */""", """  html += '<div data-gcw-seen="1"></div><div data-gc-trust-host="1"></div></div>';   /* patch APPRTRUST: 🤝 Trust */""", 'the office list')
once("""  try { if (W._gcApprTrust) W._gcApprTrust.panel(box.querySelector('[data-gc-trust-host]')); } catch (eTr) {}""", """  try { if (W._gcApprTrust) W._gcApprTrust.panel(box.querySelector('[data-gc-trust-host]')); } catch (eTr) {}
  try { if (W._gcClaimWay) W._gcClaimWay.seen(box.querySelector('[data-gcw-seen]')); } catch (eSn) {}   /* patch CLAIMWAY */""", 'the office list, painted')
# "Insurance PMs still get other tabs like the PMs, they just get insurance": the PM's menu and phone buttons, with the insurance ones on top
once("""Insurance:["dashboard","insurance","leads","projects","estbuilder","estimates","customers","docs","allphotos","schedule","todo","messages","myprofile"]""", """Insurance:["dashboard","insurance","leads","projects","estbuilder","estimates","customers","docs","allphotos","schedule","todo","messages","myprofile","approvals","mitigation","roofscout","cordova","scopes","changeorders","dailylogs","punchlist","gmail","claude","subs","products","quickadd","crewboard","warranties","templates","forms","mastercrm","sitebook"]/* patch CLAIMWAY: a PM's tabs + insurance */""", 'the tabs')
once("""    if (TAILORED[role] && Array.isArray(order)) {""", """    if (role === 'Insurance' && Array.isArray(order)) return arr(Uf).filter(function(g){ return g && (order.indexOf(g.id) >= 0 || arr(list).some(function(x){ return x && x.id === g.id; })); });   /* patch CLAIMWAY: the same menu, in the same order, as a PM */
    if (TAILORED[role] && Array.isArray(order)) {""", 'the menu')
once("""  ins:    ['camera', 'receipt', 'log', 'msgs', 'todo', 'search', 'addjob'],""", """  ins:    ['camera', 'receipt', 'sched', 'log', 'msgs', 'todo', 'search', 'cust', 'sub', 'sendest', 'addjob'],   /* patch CLAIMWAY */""", 'More, at the job')
once("""ins: ['appr'], crew: [], office""", """ins: ['appr', 'leads', 'estimates', 'maint'], crew: [], office""", 'More, office')
once("""  ins:    ['emerg', 'oncall', 'drying', 'equip', 'photos', 'claims', 'tpa', 'speak'],""", """  ins:    ['claims', 'leads', 'photos', 'sched', 'msgs', 'appr', 'log', 'punch', 'drying', 'equip', 'tpa', 'emerg', 'oncall', 'speak'],   /* patch CLAIMWAY: a PM's buttons + insurance */""", 'the home buttons')
once("""  ins:    ['msgs', 'appr', 'addjob', 'receipt', 'todo', 'search'],""", """  ins:    ['maint', 'cust', 'sub', 'estimates', 'sendest', 'addjob', 'receipt', 'todo', 'search'],   /* patch CLAIMWAY */""", 'More')
once("""['ra-claims', '🛡', 'Claims'], ['ra-leads', '📥', 'Leads'], ['photos', '📸', 'Photos'], ['more', '☰', 'More']],
""", """['ra-claims', '🛡', 'Claims'], ['jobs', '◫', 'My Jobs'], ['photos', '📸', 'Photos'], ['more', '☰', 'More']],   /* patch CLAIMWAY */
""", 'the bar')
once("""  jobOfLead: function(id){ id = s(id); if (!id) return ''; var P = projects()""", """  /* patch CLAIMWAY: what the job and its lead already say, for a claim somebody (or a step) makes on that job: nothing is typed twice */
  fromJob: function(pid){ var p = projects().filter(function(x){ return x && s(x.id) === s(pid); })[0]; if (!p) return null; var l = leadIdsOf(p).map(leadOf).filter(Boolean)[0] || null; return make('job', p, l); },
  jobOfLead: function(id){ id = s(id); if (!id) return ''; var P = projects()""", 'what the job and its lead say')
once("""  if (fid && !CL.map[fid]) c.id = fid; if (s(f.leadId)) c.leadId = s(f.leadId); if (s(f.tpa)) c.tpa = s(f.tpa);""", """  if (fid && !CL.map[fid]) c.id = fid; if (s(f.leadId)) c.leadId = s(f.leadId); if (s(f.tpa)) c.tpa = s(f.tpa);
  /* patch CLAIMWAY: a claim made on a job takes what the job and its lead already have; only empty fields */
  try { var jb = c.projectId && window._gcInsAuto && window._gcInsAuto.fromJob(c.projectId); if (jb) { ['title', 'insured', 'address', 'carrier', 'claimNumber', 'policyNumber', 'tpa', 'causeOfLoss', 'dateOfLoss', 'deductible', 'leadId', 'pm'].forEach(function(k){ if (!(k === 'deductible' ? num(c[k]) : s(c[k])) && jb[k]) c[k] = jb[k]; }); if (!s(f.program) && s(jb.tpa)) c.program = jb.program; if (!s((c.adjuster || {}).name) && !s((c.adjuster || {}).email)) c.adjuster = jb.adjuster; } } catch (e) {}""", 'a claim made on a job is filled in')
once("""todo: 'Call the insured and set the inspection' },""", """todo: 'Call the customer and set the appointment' },""", 'the same words everywhere')
once("""    next: n[0] ? n[0].text : (st.todo || ''), nextDue""", """    next: n[0] ? n[0].text : ((k === 'fnol' && W._gcClaimWay && W._gcClaimWay.rowNext(c)) || st.todo || ''), /* patch CLAIMWAY */ nextDue""", 'the list says the same next step')
once("""two = function(ks){ return first(r, ks) || first(le, ks) || first(x, ks); };""", """two = function(ks){ return first(r, ks) || first(le, ks) || first(x, ks) || first(x && x.leadExtra, ks) /* patch CLAIMWAY */; };""", "the adjuster from the lead")
once("""<span>' + (sideOf(e) ? SIDES[sideOf(e)] + ' · ' : '') + 'RCV ' + money(e.totals.rcv) + '</span></div>'; }).join('') + '</div>';""", """<span>' + (window._gcClaimWay ? esc(window._gcClaimWay.tag(c, e)) + ' · ' : sideOf(e) ? SIDES[sideOf(e)] + ' · ' : '') + 'RCV ' + money(e.totals.rcv) + '</span></div>' + (window._gcClaimWay ? window._gcClaimWay.finalHtml(A, c, e) : '') /* patch CLAIMWAY */; }).join('') + '</div>';""", "our final one on the simple page")
once("W._gcRP.role() === 'Project Manager'); } catch (e) { return false; } }\nfunction wrapMenu(){", '/^(Project Manager|Insurance)$/.test(W._gcRP.role()) /* patch CLAIMWAY */); } catch (e) { return false; } }\nfunction wrapMenu(){', "the PM's short menu for an Insurance PM too")
once('function canTab(){ return seesAll() || ((isPm() || isSuper())', "function canTab(){ return seesAll() || ((isPm() || isSuper() || role() === 'Insurance' /* patch CLAIMWAY */)", 'Customer portals, his own jobs')
once('    return /^(project manager|office( admin| manager)?|assistant pm|apm)$/i.test(r);\n  } catch (e) { return false; }', '    return /^(project manager|insurance|office( admin| manager)?|assistant pm|apm)$/i.test(r);   /* patch CLAIMWAY */\n  } catch (e) { return false; }', 'Maintenance')
once('function isPM(){ try { return /^project manager$/i.test(s(W._gcRP && W._gcRP.role && W._gcRP.role()));', 'function isPM(){ try { return /^(project manager|insurance)$/i.test(s(W._gcRP && W._gcRP.role && W._gcRP.role())); /* patch CLAIMWAY */', 'Running accounts, his own')
once('    if (!m || !H || !TAILORED[role] || !Array.isArray(l)) return;', "    if (!m || !H || !TAILORED[role] || role === 'Insurance' /* patch CLAIMWAY: the same tabs are put away as for a PM */ || !Array.isArray(l)) return;", 'tabs a PM has put away')
# another person's estimate and no claim number to compare: a person looks (the server's rule, _lib/claimest.js)
once("""    /* patch XACTCMP: only the adjuster on this claim (or a colleague at the same company) changes it by himself;""", """    if (r.est && window.GCXactRead.stranger) { var c9 = claim(claimId) || {}, odd = window.GCXactRead.stranger(r.est.header, c9, proj(c9.projectId)); if (odd) r = { est: r.est, wait: true, why: odd }; }   /* patch CLAIMWAY */
    /* patch XACTCMP: only the adjuster on this claim (or a colleague at the same company) changes it by himself;""", 'whose estimate')
once("""<script src="claimsteps-ui.js" defer></script>""", """<script src="claimsteps-ui.js" defer></script><script src="claimway-ui.js" defer></script>""", 'the script tag')
if n: open(P, 'w', encoding='utf-8', newline='').write(t)
print('CLAIMWAY patched (%d)' % n if n else 'CLAIMWAY already patched')
