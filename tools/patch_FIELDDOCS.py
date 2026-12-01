#!/usr/bin/env python3
"""Idempotent patch FIELDDOCS (owner 12/1) — two parts, see the headers of tools/fielddocs.js and tools/portaltpl.js:
* GrayCo Field → a job → "⬇ Job documents": pick some / all of the job's documents → share (iPhone share sheet), one ZIP made in
  the browser, or one by one; big plan sets by their signed links; every download logged on the job. "📐 New estimate" on the
  Field home and on a Field job (the Estimate Builder for that job, the person's template pre-selected).
* The estimate / contract template "GrayCo — Residential (Steven)": the GrayCo proposal + "Your GrayCo customer portal: sign in at
  portal.grayco-cs.com …" with the job's portal link + QR; chosen per estimate (builder / Send) or by its "default for" users.
The two scripts go in as <script id="gc-patch-portaltpl"> and <script id="gc-patch-fielddocs"> at the end of the page (replaced when
they change). Small hooks in existing code (each anchor asserted exactly once; skipped when already applied):
  ESTIN   proposalHtml(e, o) → the template wraps the GrayCo proposal (o.tpl 'std' = the standard one); storeProposal makes the
          job's portal link first when the template needs it (link only).
  ESTPDF  proposalHtml(e, tplId); designDefault → the estimate's template; PDF design lists the templates (+ ⚙ Templates for
          admins); makePdf 'tpl:<id>'; Send records the choice on the estimate (estimate.proposalTemplate).
  Builder doSave → estimate.proposalTemplate from "📄 Proposal template"; the field is carried across re-saves.
  ESTIN panel → "📄 Estimate templates" button (admins).
Usage: python3 tools/patch_FIELDDOCS.py [index.html]"""
import os, sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
here = os.path.dirname(os.path.abspath(__file__))
t = open(p, encoding='utf-8').read()
for need in ('<script id="gc-patch-fieldportal2">', '__GC_PATCH_ESTPDF__', '__GC_PATCH_ESTIN__', '__GC_PATCH_EST3__'):
    assert need in t, 'FIELDDOCS needs ' + need

EDITS = [
    # ── ESTIN: the GrayCo proposal, wrapped by the estimate's template ──
    ("function proposalHtml(e){\n  var t = tpl(), lines = sellLines(e);",
     "function proposalHtml(e, o){   /* patch FIELDDOCS: o.tpl — a template id, or 'std' = the GrayCo standard */\n  var t = tpl(), lines = sellLines(e);"),
    ("  return applyTpl(html, t, est);",
     "  var _gh = applyTpl(html, t, est);\n  try { if (W._gcEstTpl && typeof W._gcEstTpl.wrap === 'function') return W._gcEstTpl.wrap(_gh, e, o && o.tpl); } catch (x) {}   /* patch FIELDDOCS (PORTALTPL) */\n  return _gh;"),
    ("function storeProposal(e, pid, html){",
     "function storeProposal(e, pid, html){   /* patch FIELDDOCS: a template with the portal section → the job's portal link first (link only, nothing sent) */\n"
     "  var _lf = null; try { _lf = W._gcEstTpl && W._gcEstTpl.linkFirst ? W._gcEstTpl.linkFirst(e, pid) : null; } catch (x) { _lf = null; }\n"
     "  if (_lf) return Promise.resolve(_lf).then(null, function(){ return null; }).then(function(){ return storeProposal0(e, pid, proposalHtml(Object.assign({}, e, { pid: pid }))); });\n"
     "  return storeProposal0(e, pid, html);\n}\nfunction storeProposal0(e, pid, html){"),
    ("(isAdmin() ? '<button class=\"gces-b\" data-es=\"tpl\">⚙ Proposal template</button>' : '')",
     "(isAdmin() ? '<button class=\"gces-b\" data-es=\"tpl\">⚙ Proposal template</button>' : '') + (isAdmin() && W._gcEstTpl ? '<button class=\"gces-b\" data-gcpt-open>📄 Estimate templates</button>' : '')"),
    # ── ESTPDF ──
    ("function proposalHtml(e){\n  var cc = customerCopy(e), html = '';",
     "function proposalHtml(e, tplId){   /* patch FIELDDOCS: tplId — the estimate template (none = the GrayCo standard) */\n  var cc = customerCopy(e), html = '';"),
    ("  try { if (W._gcEstin && typeof W._gcEstin.proposalHtml === 'function') html = W._gcEstin.proposalHtml(cc.est); } catch (x) { warn(x); }",
     "  try { if (W._gcEstin && typeof W._gcEstin.proposalHtml === 'function') html = W._gcEstin.proposalHtml(cc.est, { tpl: tplId || 'std' }); } catch (x) { warn(x); }"),
    ("function designDefault(p, e){",
     "function designDefault(p, e){\n  try { if (W._gcEstTpl) { var _td = W._gcEstTpl.designFor(p, e); if (_td) return _td; } } catch (x) {}   /* patch FIELDDOCS: the estimate's template (its own choice, or its person's default) */"),
    ("  if (design === 'p5') { var h5 = proposal5Html(e);",
     "  if (/^tpl:/.test(design)) {   /* patch FIELDDOCS: an estimate template — the job's portal link made first when missing (link only) */\n"
     "    var T = W._gcEstTpl, tid = design.slice(4), tj = jobOf(e);\n"
     "    return Promise.resolve(T && T.linkFirst ? T.linkFirst(Object.assign({}, e, { proposalTemplate: tid }), tj ? tj.id : '') : null).then(null, function(){ return null; }).then(function(){\n"
     "      var ht = proposalHtml(e, tid); if (!ht) return null;\n"
     "      return viaFrame(ht).then(function(b){ return b ? { blob: b, how: s(((T && T.get(tid)) || {}).name) || 'GrayCo template' } : null; });   /* the whole page drawn like the 5-page proposal */\n"
     "    });\n  }\n"
     "  if (design === 'p5') { var h5 = proposal5Html(e);"),
    ("opt('simple', '📄 Simple estimate') + (isUploadPdf(e)",
     "opt('simple', '📄 Simple estimate') + (W._gcEstTpl ? W._gcEstTpl.list().map(function(t){ return opt('tpl:' + t.id, '📄 ' + t.name + ' (portal sign-in + QR)'); }).join('') : '') + (isUploadPdf(e)"),
    ("(realAdmin() && g ? '<button type=\"button\" class=\"gcep-sm\" data-ddef data-g=\"' + esc(g) + '\">⚙ Default for ' + esc(g) + ' jobs</button>' : '') + '</div>';",
     "(realAdmin() && g ? '<button type=\"button\" class=\"gcep-sm\" data-ddef data-g=\"' + esc(g) + '\">⚙ Default for ' + esc(g) + ' jobs</button>' : '') + (W._gcEstTpl && W._gcEstTpl.isAdmin() ? '<button type=\"button\" class=\"gcep-sm\" data-gcpt-open>⚙ Templates</button>' : '') + '</div>';"),
    ("  try { if (o && o.design && o.design !== 'upload') { var csNew",
     "  try { if (o && o.design && W._gcEstTpl) W._gcEstTpl.chosen(estId, o.design, setEst); } catch (x) {}   /* patch FIELDDOCS: the template picked at Send stays the estimate's */\n"
     "  try { if (o && o.design && o.design !== 'upload') { var csNew"),
    ("W._gcEstPdf = { openNewPdf: openNewPdf,", "W._gcEstPdf = { makePdf: makePdf, openNewPdf: openNewPdf,"),   # patch FIELDDOCS: the PDF of a design (previews, tests)
    # ── the Estimate Builder ──
    ("est.jobType=(qs('ej-type')||{}).value||'';est.savedAt=new Date().toISOString();est.updatedAt=est.savedAt;   /* patch EST */",
     "est.jobType=(qs('ej-type')||{}).value||'';est.savedAt=new Date().toISOString();est.updatedAt=est.savedAt;   /* patch EST */\n"
     "  try{ if(window._gcEstTpl&&window._gcEstTpl.onSave) window._gcEstTpl.onSave(est); }catch(_pt){}   /* patch FIELDDOCS: 📄 Proposal template */"),
    ("'pm','pmName','pmEmail'].forEach",
     "'pm','pmName','pmEmail','proposalTemplate'].forEach"),
]
done = 0
for old, new in EDITS:
    if new in t:
        continue
    n = t.count(old)
    assert n == 1, 'FIELDDOCS anchor found %d times: %r' % (n, old[:80])
    t = t.replace(old, new); done += 1
print('FIELDDOCS: %d hooks applied, %d already there' % (done, len(EDITS) - done))

for tag, fn in (('<script id="gc-patch-portaltpl">', 'portaltpl.js'), ('<script id="gc-patch-fielddocs">', 'fielddocs.js')):
    js = open(os.path.join(here, fn), encoding='utf-8').read().strip() + '\n'
    assert '</script' not in js.lower()
    if tag in t:
        i = t.index(tag) + len(tag) + 1; j = t.index('</script>', i)
        if t[i:j] == js: print('FIELDDOCS: %s already current' % fn)
        else: t = t[:i] + js + t[j:]; print('FIELDDOCS: %s updated' % fn)
    else:
        assert t.rstrip().endswith('</script>'), 'FIELDDOCS: page end'
        t = t.rstrip() + '\n' + tag + '\n' + js + '</script>\n'
        print('FIELDDOCS: %s added' % fn)
open(p, 'w', encoding='utf-8').write(t)
