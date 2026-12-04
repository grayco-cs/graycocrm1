#!/usr/bin/env python3
"""Idempotent patch ESTFLOW (owner 12/4) — every estimate goes through the CRM; see the headers of tools/estflow.js and
tools/portaltpl.js:
* 📄 Paperwork on the job (desk + GrayCo Field): the packet for its newest estimate, from existing templates only, ⬇ / 🖨 each or all.
* The builder's Save → the job is placed in the customer's portal and the proposal is there to review and sign (portal only —
  nothing e-mailed or texted; Send / Approvals still does the notice).
* "GrayCo — Residential" (portal sign-in by job address + the job's link + QR) is the default for every PM / estimator / office /
  admin on residential jobs (by role); the GrayCo standard and the 5-page proposal carry the same portal section.
* ?estreview=<id> opens a texted-in draft estimate.
Scripts: <script id="gc-patch-portaltpl"> (re-embedded from tools/portaltpl.js) and <script id="gc-patch-estflow"> at the end.
Hooks (each anchor asserted exactly once; skipped when already applied):
  Builder doSave → _gcEstFlow.onSave(est) (after the FIELDDOCS template hook).
  ESTPDF proposal5Html → the portal section on the 5-page proposal (_gcEstTpl.portalOnto).
Usage: python3 tools/patch_ESTFLOW.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
t = open(p, encoding='utf-8').read()
for need in ('<script id="gc-patch-portaltpl">', '__GC_PATCH_ESTPDF__', '__GC_PATCH_ESTIN__'):
    assert need in t, 'ESTFLOW needs ' + need

FD = "  try{ if(window._gcEstTpl&&window._gcEstTpl.onSave) window._gcEstTpl.onSave(est); }catch(_pt){}   /* patch FIELDDOCS: 📄 Proposal template */"
EF = "\n  try{ var _efE=est; setTimeout(function(){ try{ if(window._gcEstFlow&&window._gcEstFlow.onSave) window._gcEstFlow.onSave(_efE); }catch(_ef){} }, 0); }catch(_ef0){}   /* patch ESTFLOW: the job's portal gets the saved estimate (portal only, nothing sent) */"
PR = "\n  try{ if(window._gcPropTerms&&window._gcPropTerms.onSave) window._gcPropTerms.onSave(est); }catch(_pr){}   /* patch ESTFLOW: 📋 terms, payment terms, draws, customer phone */"
if (FD + PR + EF) not in t:   # the builder's Save: propterms first (sync), then the portal post — an earlier build had only the second line
    if (FD + EF) in t: t = t.replace(FD + EF, FD + PR + EF)
    else:
        assert t.count(FD) == 1, 'ESTFLOW: FIELDDOCS save hook'
        t = t.replace(FD, FD + PR + EF)
EDITS = [
    ("  if (!pd) return '';\n  var html = ''; try { html = G.html(pd); } catch (x) { warn(x); }\n  return html ? scrub(html, cc.words) : '';",
     "  if (!pd) return '';\n  var html = ''; try { html = G.html(pd); } catch (x) { warn(x); }\n"
     "  try { if (html && W._gcEstTpl && typeof W._gcEstTpl.portalOnto === 'function') html = W._gcEstTpl.portalOnto(html, Object.assign({}, e, { pid: p.id })); } catch (x) { warn(x); }   /* patch ESTFLOW: portal sign-in + link + QR */\n"
     "  return html ? scrub(html, cc.words) : '';"),
    # ── patch ESTFLOW part 2 (tools/propterms.js): the job's own notes / exclusions / terms / draws on the paper; the job made right ──
    ("'pm','pmName','pmEmail','proposalTemplate'].forEach",
     "'pm','pmName','pmEmail','proposalTemplate','propTerms','payTerms','drawPlan','clientPhone'].forEach"),
    ("        type: 'Commercial TI',\n        created: today(),\n        createdFrom: 'estimate_builder',",
     "        type: (window._gcPropTerms ? window._gcPropTerms.jobType(est) : 'Commercial TI'),   /* patch ESTFLOW: the estimate's own job type */\n        created: today(),\n        createdFrom: 'estimate_builder',"),
    ("      try{ if(window._gcJA) window._gcJA.stamp(proj, 'estbuilder'); }catch(_ja){}\n      projects.unshift(proj);",
     "      try{ if(window._gcJA) window._gcJA.stamp(proj, 'estbuilder'); }catch(_ja){}\n      try{ if(window._gcPropTerms) window._gcPropTerms.jobHook(proj, est, true); }catch(_pr){}   /* patch ESTFLOW: type, PM, phone, payment terms, draws */\n      projects.unshift(proj);"),
    ("        var _lbl='Assign a PM: '+(proj.name||'(unnamed job)');",
     "        if(proj.pm) throw 'has a PM';   /* patch ESTFLOW: the PM who made the estimate is the job's PM */\n        var _lbl='Assign a PM: '+(proj.name||'(unnamed job)');"),
    ("        var _propItems = (est.lines||[]).map(function(l){",
     "        var _propItems = window._gcPropTerms ? window._gcPropTerms.lineItems(est).map(function(x){ return { desc: x.desc, amount: x.charge, qty: x.qty, unit: x.unit, unitPrice: x.unitPrice }; }) : (est.lines||[]).map(function(l){   /* patch ESTFLOW: the estimate's own prices — never a second markup */"),
    ("          _P.estBuilderId = est.id;",
     "          _P.estBuilderId = est.id;\n          try{ if(window._gcPropTerms && !_madeProject) window._gcPropTerms.jobHook(_P, est, false); }catch(_pr){}   /* patch ESTFLOW: payment terms / phone / the auto draw plan follow the estimate (a person's edits stay) */"),
    # ── patch ESTFLOW part 3 (tools/jobgate.js): Company documents → ☣️ Environmental required forms ──
    (", ['leadasb', '☣️', 'Lead & asbestos']];/*COMPDOCS2*/",
     ", ['leadasb', '☣️', 'Lead & asbestos'], ['envreq', '☣️', 'Environmental required forms']];/*COMPDOCS2*/ /* patch ESTFLOW: envreq */"),
    ("  slot({ id: 'osha300', folder: 'safety',",
     "  try { if (W._gcJobGate && W._gcJobGate.slots) W._gcJobGate.slots().forEach(function(o){ slot(o); }); } catch (_jg) {}   /* patch ESTFLOW: the environmental required forms (official forms the owner uploads) */\n  slot({ id: 'osha300', folder: 'safety',"),
    ("  extras(f).forEach(function(d){ h += rowExtra(d); });\n  if (canEdit()) { h += '<div class=\"acts\" style=\"margin-top:10px\">' + btn('form', 'new:' + f,",
     "  extras(f).forEach(function(d){ h += rowExtra(d); });\n  if (f === 'envreq' && W._gcJobGate && W._gcJobGate.folderExtra) h += W._gcJobGate.folderExtra();   /* patch ESTFLOW */\n  if (canEdit()) { h += '<div class=\"acts\" style=\"margin-top:10px\">' + btn('form', 'new:' + f,"),
]
# customer portal links print as https://portal.grayco-cs.com/#t=… (owner 12/4: "customers must never see a crm.grayco-cs.com address");
# the stored link stays as it is (old crm…/portal.html#t= links keep working) — only what is printed / sent changes
CL = "return LINK.test(u) ? (W._gcCustLink ? W._gcCustLink(u) : u) : ''; }   /* patch ESTFLOW: the portal's own address */"
if "return LINK.test(u) ? u : ''; }" in t: t = t.replace("return LINK.test(u) ? u : ''; }", CL)
QL = "/^https:\\/\\/[^\\s]+\\/(?:portal\\.html)?#t=[A-Za-z0-9_-]{43}$/.test(s(p.portalUrl)) ? s(p.portalUrl) : ''; }"
if QL in t: t = t.replace(QL, QL[:-len("s(p.portalUrl) : ''; }")] + "(window._gcCustLink ? window._gcCustLink(s(p.portalUrl)) : s(p.portalUrl)) : ''; }   /* patch ESTFLOW */")
if 'View and pay in your customer portal: crm.grayco-cs.com/portal.html.' in t: t = t.replace('View and pay in your customer portal: crm.grayco-cs.com/portal.html.', 'View and pay in your customer portal: portal.grayco-cs.com.')
done = 0
for old, new in EDITS:
    if new in t:
        continue
    n = t.count(old)
    assert n == 1, 'ESTFLOW anchor found %d times: %r' % (n, old[:80])
    t = t.replace(old, new); done += 1
print('ESTFLOW: %d hooks applied, %d already there' % (done, len(EDITS) - done))

for tag, fn in (('<script id="gc-patch-portaltpl">', 'portaltpl.js'), ('<script id="gc-patch-propterms">', 'propterms.js'), ('<script id="gc-patch-estflow">', 'estflow.js'), ('<script id="gc-patch-jobgate">', 'jobgate.js')):
    js = open(os.path.join(here, fn), encoding='utf-8').read().strip() + '\n'
    assert '</script' not in js.lower()
    if tag in t:
        assert t.count(tag) == 1
        i = t.index(tag) + len(tag) + 1; j = t.index('</script>', i)
        if t[i:j] == js: print('ESTFLOW: %s already current' % fn)
        else: t = t[:i] + js + t[j:]; print('ESTFLOW: %s updated' % fn)
    else:
        assert t.rstrip().endswith('</script>'), 'ESTFLOW: page end'
        t = t.rstrip() + '\n' + tag + '\n' + js + '</script>\n'
        print('ESTFLOW: %s added' % fn)
open(p, 'w', encoding='utf-8').write(t)
