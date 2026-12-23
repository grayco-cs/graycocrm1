#!/usr/bin/env python3
"""patch CLAIMAUTO (owner 12/23: "Insurance, TPA and word-of-mouth jobs that get into the system automatically as insurance go into the
Insurance tab too, as a lead and a claim, with TPA or not. If anything gets in the system with a claim number it's automatically insurance."):
1. ONE rule for "is it insurance", leads and jobs: netlify/functions/_lib/insrule.js, copied word for word into the page (window._gcInsRule).
   A claim number always counts; else a person's "not insurance" stays; else flagged / TPA / a type or source that says insurance / "Claim # …" in its words.
   The page's own copies of the question (_gcIsInsuranceJob, _gcJobIsInsurance, the isIns helpers, the lead roles) ask it first.
2. Every open insurance lead or job with no claim record shows in the Insurance tab as a claim made at read time (tools/claimauto_block.js): list,
   pipeline, dashboard, Xactimate matching. Nothing is written until a person changes it; then it is saved under a fixed id (never two).
3. The list has a TPA column ("No TPA" when there is none); a lead's row says Lead; "Not insurance" takes a wrong lead out.
4. The phone-call form: a claim number typed = insurance, whatever the insurance box says.
Test: tools/tests/test_CLAIMAUTO.mjs. Idempotent."""
import os, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); p = os.path.join(root, 'index.html')
rd = lambda *a: open(os.path.join(root, *a), encoding='utf-8', newline='').read()
RULE = rd('netlify', 'functions', '_lib', 'insrule.js'); BLOCK = rd('tools', 'claimauto_block.js')
A0, A1 = '<script id="gc-patch-claimauto">\n', '</script>\n<script id="gc-patch-bb">\n'
FULL = A0 + '/* __GC_PATCH_CLAIMAUTO__ netlify/functions/_lib/insrule.js, word for word: */\n' + RULE + '\n' + BLOCK + A1
V = "try { var v0 = window._gcInsRule ? window._gcInsRule.verdict(p) : null; if (v0 !== null) return v0; } catch (e) {}   /* patch CLAIMAUTO: the one rule */ "
R = [
 # ── the one rule ──
 ("    if(!proj) return false;\n    return !!(proj.isInsurance ||", "    if(!proj) return false;\n    try{ var v0=window._gcInsRule?window._gcInsRule.verdict(proj):null; if(v0!==null) return v0; }catch(e){}   /* patch CLAIMAUTO: the one rule */\n    return !!(proj.isInsurance ||"),
 ("  if(!job) return false;\n  if(job.isInsurance===true) return true;              // set by hand", "  if(!job) return false;\n  try{ var v0=window._gcInsRule?window._gcInsRule.verdict(job):null; if(v0!==null) return v0; }catch(e){}   /* patch CLAIMAUTO: the one rule (a claim number always counts) */\n  if(job.isInsurance===true) return true;              // set by hand"),
 ("function isIns(p){ if (!p) return false; if (p.isInsurance === true) return true; if (p.isInsurance === false) return false; return /insurance\\s*claim/i.test(", "function isIns(p){ if (!p) return false; " + V + "return /insurance\\s*claim/i.test("),
 ("function isInsurance(p, claim){ var t = jobText(p || {}); return !!claim ||", "function isInsurance(p, claim){ if (!claim && p) { " + V + "} var t = jobText(p || {}); return !!claim ||"),
 ("function isIns(p){ if (!p) return false; if (p.isInsurance === true) return true; if (p.isInsurance === false) return false; return /insurance\\s*claim|insurance|restoration|mitigation/i.test(", "function isIns(p){ if (!p) return false; " + V + "return /insurance\\s*claim|insurance|restoration|mitigation/i.test("),
 ("  try { if (W._gcJobIsInsurance && W._gcJobIsInsurance(p)) return true; } catch (e) {}\n  return /insur|claim|restor", "  " + V + "\n  try { if (W._gcJobIsInsurance && W._gcJobIsInsurance(p)) return true; } catch (e) {}\n  return /insur|claim|restor"),
 ("  if (LR_INS_PROGRAM.test(lrText(l) + ", "  if (W._gcInsRule && W._gcInsRule.claimNoOf(l)) return 'insurance';   /* patch CLAIMAUTO: a claim number is always insurance (same as _lib/lead-roles.js) */\n  if (LR_INS_PROGRAM.test(lrText(l) + "),
 # ── the phone-call form ──
 ("  if (f.insurance === 'yes') { L.isInsurance = true; L.insurance = 'yes'; if (s(f.carrier)) L.carrier = s(f.carrier); if (s(f.claim)) L.claimNumber = s(f.claim); }",
  "  var cNo = W._gcInsRule ? W._gcInsRule.claimNoOf({ claimNumber: f.claim }) || (f.insurance === 'no' ? '' : W._gcInsRule.claimNoInText(f.need)) : '';   /* patch CLAIMAUTO: a claim number = insurance */\n  if (f.insurance === 'yes' || cNo) { L.isInsurance = true; L.insurance = 'yes'; if (s(f.carrier)) L.carrier = s(f.carrier); if (cNo || s(f.claim)) L.claimNumber = cNo || s(f.claim); }"),
 ("mkChannel: L.mkChannel, emergency: !!f.emergency }) })", "mkChannel: L.mkChannel, emergency: !!f.emergency, insurance: s(f.insurance), carrier: s(f.carrier), claim: s(f.claim) }) })"),
 # ── a Lead Inbox lead already here gets the claim number that came later ──
 ("  if (it.portal && it.portal.jobId) l.bidPortalJob = it.portal.jobId;\n", "  if (it.portal && it.portal.jobId) l.bidPortalJob = it.portal.jobId;\n  try { var IR = window._gcInsRule, cn = IR && !IR.claimNoOf(l) && IR.claimNoOf(it); if (cn) { l.claimNumber = cn; l.isInsurance = true; } } catch (e) {}   /* patch CLAIMAUTO */\n"),
 # ── patch BB: claims made at read time ──
 ("function claims(){ return CL.all().filter(function(c){ return c && c.deleted !== true; }); }\nfunction claim(id){ var c = CL.map[s(id)]; return c && c.deleted !== true ? c : null; }",
  """/* patch CLAIMAUTO: a lead's claim follows the job made from that lead; every insurance lead / job with no claim yet has one by itself (window._gcInsAuto) */
function onJob(c){ if (c.projectId || !c.leadId || !window._gcInsAuto) return c; var pid = ''; try { pid = window._gcInsAuto.jobOfLead(c.leadId); } catch (e) {} return pid ? Object.assign({}, c, { projectId: pid }) : c; }
function autoClaims(){ try { return window._gcInsAuto ? window._gcInsAuto.list(claims(), CL.map) : []; } catch (e) { return []; } }
function autoClaim(id){ try { return window._gcInsAuto && !CL.map[s(id)] ? window._gcInsAuto.byId(s(id), claims(), CL.map) : null; } catch (e) { return null; } }
function claims(){ return CL.all().filter(function(c){ return c && c.deleted !== true; }).map(onJob); }
function claim(id){ var c = CL.map[s(id)]; return c ? (c.deleted !== true ? onJob(c) : null) : autoClaim(id); }"""),
 ("function mutate(id, fn, quiet){ var c = CL.map[s(id)]; if (!c) return Promise.resolve(null); var copy = JSON.parse(JSON.stringify(c)); var r = fn(copy); return saveClaim(copy, quiet).then(function(){ return r === undefined ? copy : r; }); }\nfunction createClaim(f){\n  var c = newClaim(f);\n",
  """function mutate(id, fn, quiet){
  var c = CL.map[s(id)], au = c ? null : autoClaim(id); if (!c && !au) return Promise.resolve(null);
  var copy = au ? window._gcInsAuto.real(au, myName()) : JSON.parse(JSON.stringify(onJob(c))); var r = fn(copy);   /* patch CLAIMAUTO: the first change saves an automatic claim */
  return saveClaim(copy, quiet).then(function(){ if (au && copy.projectId) flagJob(copy.projectId); return r === undefined ? copy : r; });
}
function flagJob(pid){ try { if (typeof window._gcSetInsuranceJob === 'function' && !(proj(pid) || {}).isInsurance) window._gcSetInsuranceJob(pid, true); } catch (e) {} }
function createClaim(f){
  f = f || {};
  /* patch CLAIMAUTO: one claim per lead / job: a claim the lead already has is filled in; else the fixed id (two devices make the same one) */
  var ex = s(f.leadId) ? claims().filter(function(x){ return s(x.leadId) === s(f.leadId) && (!s(x.projectId) || s(x.projectId) === s(f.projectId)); })[0] : null;
  if (ex) return mutate(ex.id, function(x){ if (s(f.projectId)) x.projectId = s(f.projectId); ['title', 'insured', 'address', 'carrier', 'claimNumber', 'policyNumber', 'causeOfLoss', 'dateOfLoss', 'tpa'].forEach(function(k){ if (s(f[k]) && !s(x[k])) x[k] = s(f[k]); }); if (f.adjuster && !s((x.adjuster || {}).name)) x.adjuster = f.adjuster; }).then(function(x){ if (x.projectId) flagJob(x.projectId); return x; });
  var c = newClaim(f), fid = window._gcInsAuto && !(s(f.projectId) && claimForProject(f.projectId)) ? window._gcInsAuto.idFor(f) : '';
  if (fid && !CL.map[fid]) c.id = fid; if (s(f.leadId)) c.leadId = s(f.leadId); if (s(f.tpa)) c.tpa = s(f.tpa);
"""),
 ("return claims().filter(function(c){ try { if (CO && CO.filter() !== 'all') { var p = proj(c.projectId); if (p ?", "return claims().concat(autoClaims()).filter(function(c){ try { if (CO && CO.filter() !== 'all') { var p = proj(c.projectId); if (!p && c.leadId && window._gcInsAuto) { if (!window._gcInsAuto.passLead(c, CO)) return false; } else if (p ?"),
 ("function isMitClaim(c){ return !!c && c.deleted !== true && (", "function isMitClaim(c){ return !!c && c.deleted !== true && !c.auto /* patch CLAIMAUTO: not a drying job until someone works it */ && ("),
 ("  open: openOverlay, close: closeOverlay, mount: function(el, o){ ensureCss(); return App(el, o || {}); },\n  list: claims,", "  open: openOverlay, close: closeOverlay, mount: function(el, o){ ensureCss(); return App(el, o || {}); },\n  listAll: function(){ return claims().concat(autoClaims()); } /* patch CLAIMAUTO */, list: claims,"),
 # ── patch INS4: no to-do, "late" or "stuck" for a claim nobody has touched ──
 ("  if (k === 'closed') return out;\n  var title = claimTitle(c);", "  if (k === 'closed' || c.auto) return out;   /* patch CLAIMAUTO */\n  var title = claimTitle(c);"),
 ("function stuck(c){ var k = stageOf(c); return k !== 'closed' &&", "function stuck(c){ var k = stageOf(c); return k !== 'closed' && !c.auto /* patch CLAIMAUTO */ &&"),
 ("    var k = stageOf(c), st = SK[k]; if (k === 'closed' || !st.todo) return;\n", "    var k = stageOf(c), st = SK[k]; if (k === 'closed' || !st.todo || c.auto /* patch CLAIMAUTO */) return;\n"),
 ("  chips.push('<span class=\"ins4-chip\">' + esc(LOSSN[lossOf(c)]) + '</span>');\n", "  chips.push('<span class=\"ins4-chip\">' + esc(LOSSN[lossOf(c)]) + '</span>');\n  try { if (isLeadClaim(c)) chips.push('<span class=\"ins4-chip warn\">📥 Lead</span>'); chips.push('<span class=\"ins4-chip\">' + esc(tpaName(c) || 'No TPA') + '</span>'); } catch (e) {}   /* patch CLAIMAUTO */\n"),
 ("function visible(){ try { return G().visible(); } catch (e) { return []; } }\nfunction pmOf(c){", "function visible(){ try { return G().visible(); } catch (e) { return []; } }\nfunction isLeadClaim(c){ return !!c && !!s(c.leadId) && !s(c.projectId); }   /* patch CLAIMAUTO */\nfunction tpaName(c){ var IA = W._gcInsAuto; return IA ? s(IA.tpa(c, proj(c.projectId), IA.leadOf(c.leadId))) : s(c.tpa); }\nfunction pmOf(c){"),
 ("'<div class=\"ins4-facts\">' + f('Claim #', c.claimNumber) +", "'<div class=\"ins4-facts\">' + f('Claim #', c.claimNumber) + f('TPA', tpaName(c) || 'No TPA') /* patch CLAIMAUTO */ +"),
 ("  _int: { home: home, pipeInner: pipeInner,", "  _int: { isLeadClaim: isLeadClaim, tpaName: tpaName, home: home, pipeInner: pipeInner,"),
 # ── patch INS4b: the list ──
 ("  return { id: c.id, claim: c, pid: s(c.projectId), customer: s(c.insured || p.client), job: jobLabel(p, c), title:", "  return { tpa: I().tpaName(c) || 'No TPA', lead: I().isLeadClaim(c), auto: s(c.auto), /* patch CLAIMAUTO */ id: c.id, claim: c, pid: s(c.projectId), customer: s(c.insured || p.client), job: jobLabel(p, c), title:"),
 ("contact: lastContact(c), needs: n.length,\n", "contact: lastContact(c), needs: n.length || (c.auto ? 1 : 0) /* patch CLAIMAUTO */,\n"),
 ("  return { id: 'P:' + p.id, claim: null,", "  return { tpa: (W._gcInsRule && W._gcInsRule.tpaOf(p)) || 'No TPA', id: 'P:' + p.id, claim: null,"),
 ("maxOf(pr, 'updatedAt') + '|' + s(W._gcRP && W._gcRP.role && W._gcRP.role()) + '|' + today();", "maxOf(pr, 'updatedAt') + '|' + s(W._gcRP && W._gcRP.role && W._gcRP.role()) + '|' + today();\n  var LL = allLeads(); sig += '|' + LL.length + '|' + maxOf(LL, 'updatedAt') + '|' + (W._gcCo ? W._gcCo.filter() : '');   /* patch CLAIMAUTO: leads are claims too */"),
 ("  projects().forEach(function(p){ if (!have[p.id] && isInsJob(p)", "  projects().forEach(function(p){ if (!have[p.id] && !(W._gcInsAuto && W._gcInsAuto.coveredJob(p.id)) /* patch CLAIMAUTO: its claim is there already */ && isInsJob(p)"),
 ("  ['claimNo', 'Claim #', 1], ['carrier',", "  ['claimNo', 'Claim #', 1], ['tpa', 'TPA', 1] /* patch CLAIMAUTO */, ['carrier',"),
 ("low([r.customer, r.job, r.title, r.claimNo, canMoney()", "low([r.customer, r.job, r.title, r.claimNo, r.tpa, canMoney()"),
 ("  if (k === 'customer') return '<b>' + esc(v || r.title) + '</b>';", "  if (k === 'customer') return '<b>' + esc(v || r.title) + '</b>' + (r.lead ? ' <span class=\"ins4-chip warn\">📥 Lead</span>' : '');   /* patch CLAIMAUTO */\n  if (k === 'tpa') return v === 'No TPA' ? '<span style=\"color:#64748b\">No TPA</span>' : esc(v);"),
 ("  return '<div class=\"ins4b-card\" data-row=\"' + esc(r.id) + '\"><div class=\"ins4-row\" style=\"justify-content:space-between\"><b>' + esc(r.customer || r.title) + '</b>' +", "  return '<div class=\"ins4b-card\" data-row=\"' + esc(r.id) + '\"><div class=\"ins4-row\" style=\"justify-content:space-between\"><b>' + esc(r.customer || r.title) + '</b>' + (r.lead ? '<span class=\"ins4-chip warn\">📥 Lead</span>' : '') /* patch CLAIMAUTO */ +"),
 ("r.claimNo ? '#' + r.claimNo : '', r.pm ? 'PM ' + r.pm : ''].filter(Boolean)", "r.claimNo ? '#' + r.claimNo : '', r.tpa, r.pm ? 'PM ' + r.pm : ''].filter(Boolean)"),
 ("function insLeads(){\n  var LR = W._gcLeadRoles;\n  return allLeads().filter(function(l){\n", "W._gcIns4bPeek = function(){ return PEEK.list; };   /* patch CLAIMAUTO */\nfunction insLeads(){\n  var LR = W._gcLeadRoles;\n  return allLeads().filter(function(l){\n"),
 ("    try { if (LR && LR.classify) return LR.classify(l) === 'insurance'; } catch (e) {}\n    return /insurance|claim|water damage|fire|storm|mitigation|restoration/i.test(s(l.type) + ' ' + s(l.desc || l.notes || l.message));\n  });\n}",
  "    try { var IA = W._gcInsAuto; if (IA) return IA.openLead(l) && !IA.jobOfLead(l.id) && (typeof W._gcInsVisible !== 'function' || W._gcInsVisible({ pm: s(l.pm || l.assignedTo) }, null)) && IA.isLead(l); } catch (e) {}   /* patch CLAIMAUTO: the one rule; a PM: his own */\n    try { if (LR && LR.classify) return LR.classify(l) === 'insurance'; } catch (e) {}\n    return /insurance|claim|water damage|fire|storm|mitigation|restoration/i.test(s(l.type) + ' ' + s(l.desc || l.notes || l.message));\n  });\n}"),
 ("esc(s(l.name || l.customer || l.title)) + '</b><span>' + esc([s(l.address),", "esc(s(l.name || l.customer || l.title)) + '</b><span>' + esc([W._gcInsRule && (W._gcInsRule.claimNoOf(l) || W._gcInsRule.textClaimNo(l)) ? 'Claim #' + (W._gcInsRule.claimNoOf(l) || W._gcInsRule.textClaimNo(l)) : '', (W._gcInsRule && W._gcInsRule.tpaOf(l)) || 'No TPA' /* patch CLAIMAUTO */, s(l.address),"),
 ("'</span></div><button class=\"ins4-btn pri\" data-a=\"ins4blead\" data-v=\"' + esc(l.id) + '\">→ Open claim</button></div>'; })", "'</span></div>' + (W._gcInsRule && W._gcInsRule.claimNoOf(l) ? '' : '<button class=\"ins4-btn\" data-a=\"ins4bnot\" data-v=\"' + esc(l.id) + '\" title=\"Takes it off the Insurance tab; it stays a lead\">Not insurance</button>') /* patch CLAIMAUTO */ + '<button class=\"ins4-btn pri\" data-a=\"ins4blead\" data-v=\"' + esc(l.id) + '\">→ Open claim</button></div>'; })"),
 ("  X.ins4blead = function(A, v){", "  X.ins4bnot = function(A, v){ try { if (typeof W._setLeads === 'function') W._setLeads(function(prev){ return arr(prev).map(function(l){ return l && s(l.id) === s(v) ? Object.assign({}, l, { isInsurance: false, insurance: 'no', insuranceSetBy: myName(), leadRole: l.leadRole === 'insurance' ? '' : l.leadRole, updatedAt: nowIso() }) : l; }); }); } catch (e) { warn(e); } I().toastA(A, 'Marked: not insurance. It is still a lead.'); later(function(){ rr(A); }, 300); };   /* patch CLAIMAUTO */\n  X.ins4blead = function(A, v){"),
 ("insuranceTaggedBy: 'claim', insCarrier: s(f.carrier), created:", "insuranceTaggedBy: 'claim', insCarrier: s(f.carrier), claimNumber: s(f.claimNumber), tpaName: s(f.tpa), leadId: s(f.leadId), fromLeadId: s(f.leadId) /* patch CLAIMAUTO */, created:"),
 ("phone: f.phone, email: f.email, carrier: f.carrier });\n  return go.then(function(pid){", "phone: f.phone, email: f.email, carrier: f.carrier, claimNumber: f.claimNumber, tpa: f.tpa, leadId: f.leadId });\n  return go.then(function(pid){"),
 ("    return G().create({ projectId: pid, title: s(p.name),", "    return G().create({ leadId: s(f.leadId), tpa: s(f.tpa), program: s(f.program), /* patch CLAIMAUTO */ projectId: pid, title: s(p.name),"),
 ("      if (pre.projectId) f.projectId = pre.projectId;\n      var b = ov.querySelector('[data-i4go]');", "      if (pre.projectId) f.projectId = pre.projectId;\n      if (pre.leadId) { f.leadId = pre.leadId; f.tpa = pre.tpa; f.program = pre.program; }   /* patch CLAIMAUTO */\n      var b = ov.querySelector('[data-i4go]');"),
 ("address: s(l.address), loss: lossFromText(t), leadId: l.id }; }", "address: s(l.address), loss: lossFromText(t), leadId: l.id }; }\nfunction leadPre2(l){ var o = leadPre(l), IA = W._gcInsAuto, c = null; try { c = IA && G().get('CLM-L-' + s(l.id)); } catch (e) {} if (c) { o.claimNumber = s(c.claimNumber); o.carrier = s(c.carrier); o.tpa = s(c.tpa); o.program = s(c.program); o.lossDate = ymd(c.dateOfLoss); o.adjName = s((c.adjuster || {}).name); o.adjEmail = s((c.adjuster || {}).email); } return o; }   /* patch CLAIMAUTO: what the lead already says */"),
 ("if (l) return quickForm(A, leadPre(l)); };", "if (l && W._gcInsAuto && W._gcInsAuto.claimOfLead(l.id) && G().get(W._gcInsAuto.claimOfLead(l.id))) return I().goTab(A, W._gcInsAuto.claimOfLead(l.id), 'cc'); if (l) return quickForm(A, leadPre2(l)); };"),
 ("  var h = (est && est.header) || {}, list = G().list();", "  var h = (est && est.header) || {}, list = G().listAll();   /* patch CLAIMAUTO */"),
 ("    var opts = G().list().map(function(c){ return '<option value=\"' + esc(c.id)", "    var opts = G().listAll().map(function(c){ return '<option value=\"' + esc(c.id)"),
 # ── the office report "Insurance jobs, no claim record" keeps counting the ones nobody has opened ──
 ("var withClaim = {}; list.forEach(function(c){ if (c && c.projectId)", "var withClaim = {}; list.forEach(function(c){ if (c && c.projectId && !c.auto /* patch CLAIMAUTO */)"),
]
def run(f, must):
    t = open(f, encoding='utf-8', newline='').read(); n = 0
    for a, b in R:
        if b in t: continue
        c = t.count(a)
        if c == 0 and not must: continue
        if c != 1: sys.exit('CLAIMAUTO: %s: %d of: %s' % (f, c, a[:110]))
        t = t.replace(a, b); n += 1
    if must:
        i = t.find(A0)
        if i < 0:
            if t.count('<script id="gc-patch-bb">\n') != 1: sys.exit('CLAIMAUTO: patch BB not found')
            t = t.replace('<script id="gc-patch-bb">\n', FULL); n += 1
        else:
            j = t.index(A1, i) + len(A1)
            if t[i:j] != FULL: t = t[:i] + FULL + t[j:]; n += 1
    if n: open(f, 'w', encoding='utf-8', newline='').write(t)
    return n
n = run(p, True)
for f in ('mktoffice_block.html', 'activedates_tail.js', 'estpdf_tail.js', 'fieldsimple.js', 'dashviews.js'): n += run(os.path.join(root, 'tools', f), False)
print('patch CLAIMAUTO: ' + ('%d change(s)' % n if n else 'already patched'))
