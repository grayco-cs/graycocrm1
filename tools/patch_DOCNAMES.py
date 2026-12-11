#!/usr/bin/env python3
"""patch DOCNAMES (owner 12/11): "every document the CRM makes (and that Claude makes for us) must be NAMED so that when it is imported /
posted again it lands in the right spot every time".

  python3 tools/patch_DOCNAMES.py [index.html]

The standard is ONE function in /docname-core.js (window.GCDocName / window.gcDocName — the server's docsuper-core.js, _lib/docpost.js
and _lib/cofiles.js require the same file), written down for staff in docs/DOCUMENT_NAMING.md:
    <PO> <Short job name> - <Type>[ <No.>][ - Customer|Super][ - <Sub / company / person>][ - INV 1043 | G702 G703][ - SIGNED][ - Rev <n>] - <YYYY-MM-DD>.pdf
    Company - <Type> - <who> - <YYYY-MM-DD>.pdf
This script, on index.html:
  · loads /docname-core.js before /docsuper-core.js, and adds <script id="gc-patch-docnames"> — window._gcDocNameFor(job | pid, type, o)
    and window._gcDocNameGen(job, kind) for the page's generators;
  · <script id="gc-patch-zipimp"> (📦 Import files): a standard name is read EXACTLY first — PO → the job, type → the category and the
    portal rule, the sub, SIGNED, Rev / date — before any fuzzy matching; a "Company - …" name → 🏢 Company documents (its category).
    Mirrored in tools/zipimport_tail.js;
  · the inlined _lib/cofiles.js reader (📄 Post job files' company files) reads the standard name first (the file is edited in place);
  · 📁 Company documents gets a "Résumé / hiring" category (hiring access — the same as the company files on 📄 Post job files);
  · the generators name their PDFs by the standard: invoices, pay apps (G702 G703), change orders / lien waivers / warranties /
    certificates / work authorizations, estimates / proposals (and the sent copy filed on the job), contracts, the sub scope PDF, sub
    agreements, the job schedule PDF (Super), the photo report (Photos), the closeout package, GrayCo's dated W-9, the COI returned by
    the agent (Company - COI - <holder>). Existing stored files are never renamed.
Server files edited in place: docsuper-core.js, netlify/functions/_lib/docpost.js, _lib/cofiles.js, _lib/w9auto.js, portal-sign.js
(the signed copy: "… - SIGNED - <date>.pdf"), _lib/subsign.js (a sub's signed copy).
Every anchor must occur exactly once; a re-run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')
src = open(path, encoding='utf-8').read()
orig = src

CORE = '<script src="docsuper-core.js"></script>'
PAGE_BLOCK = r'''<script src="docname-core.js"></script>   <!-- patch DOCNAMES: the naming standard, shared with netlify/functions (docsuper-core.js, _lib/docpost.js, _lib/cofiles.js) -->
<script id="gc-patch-docnames">
/* patch DOCNAMES (owner 12/11): every document the CRM makes is NAMED by one standard (docname-core.js, docs/DOCUMENT_NAMING.md) so that
   when it is imported / posted again it lands on the right job, in the right category, with the right portal choice:
     "H206 Brinkley - Change Order 2 - SIGNED - 2027-02-10.pdf" · "Company - W-9 - GrayCo - 2026-12-11.pdf"
   window.gcDocName(o) — the standard itself (docname-core.js); window._gcDocNameFor(job | pid | estimate, type, o) — the same with the CRM
   job looked up; window._gcDocNameGen(job, kind) — the quick papers (change order, lien waiver, certificate, warranty, work authorization).
   Never renames a stored file; a name is only made for a new PDF. */
(function(W){
'use strict';
if (W.__GC_PATCH_DOCNAMES__) return; W.__GC_PATCH_DOCNAMES__ = true;
function s(v){ return v == null ? '' : String(v).trim(); }
function N(){ return W.GCDocName && typeof W.GCDocName.name === 'function' ? W.GCDocName : null; }
function projects(){ var c = W._crm || {}; return Array.isArray(c.projects) ? c.projects : []; }
function proj(id){ id = s(id); if (!id) return null; return projects().filter(function(p){ return p && String(p.id) === id; })[0] || null; }
/* a CRM job, a job id, or something that points at one (an estimate / invoice: pid / projectId / jobId); a plain name → that name */
function jobOf(j){
  if (j == null || j === '') return null;
  if (typeof j === 'string' || typeof j === 'number') return proj(j) || (/^company$/i.test(s(j)) ? 'Company' : null);
  if (typeof j !== 'object') return null;
  if (s(j.autoPO || j.po || j.poNumber) && s(j.name)) return j;
  var p = proj(j.pid || j.projectId || j.jobId || j.projId);
  if (p) return p;
  return s(j.name) ? j : null;
}
function today(){ try { var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function(x){ p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; } catch (e) { return new Date().toISOString().slice(0, 10); } }
function nameFor(job, type, o){
  var X = N(); if (!X) return '';
  var t = X.type(type); if (!t) return '';
  var j = t.rule === 'company' ? 'Company' : jobOf(job);
  if (!j) return '';
  try { return X.name(Object.assign({ date: today() }, o || {}, { job: j, type: t.key })); } catch (e) { return ''; }
}
var GEN = { change_order: ['Change Order', ''], lien: ['Lien Waiver', ''], cert_completion: ['Closeout', 'Certificate of Completion'], warranty: ['Warranty', ''], work_auth: ['Contract', 'Work Authorization'], contract: ['Contract', ''] };
W._gcDocNameFor = nameFor;
W._gcDocNameGen = function(job, kind, o){ var g = GEN[kind]; return g ? nameFor(job, g[0], Object.assign({ party: g[1] }, o || {})) : ''; };
W._gcDocNameParse = function(n){ var X = N(); try { return X ? X.parse(n) : null; } catch (e) { return null; } };
try { console.log('[GC] 🏷 Document names (patch DOCNAMES) — gcDocName({ job, type, … }), _gcDocNameFor(pid, type, o), _gcDocNameParse(name)'); } catch (e) {}
})(window);
</script>
'''

# ── the inlined _lib/cofiles.js: the same edit as the file (the page's root is window) ──
COF = [
    ("""function guess(fileName, text){
  var n = norm(fileName), gc = GC.test(n);""",
     """/* patch DOCNAMES (owner 12/11): a file named by the standard (docname-core.js) is read exactly first — "Company - Résumé - <name> - <date>"
   → that company category, sure; "<PO> <job> - <type> - …" → a job paper, never a company file */
function dnc(){ try { return typeof module !== 'undefined' && module.exports ? require('../../../docname-core.js') : root.GCDocName || null; } catch (e) { return null; } }
function guess(fileName, text){
  var dn = dnc(), sd = null; try { sd = dn ? dn.parse(fileName) : null; } catch (e) { sd = null; }
  if (sd && !sd.company) return null;
  if (sd && sd.company) { var sc = cat(sd.coCat) || cat('other'); return { cat: sc.key, label: sc.label, sure: true, why: 'the standard file name (Company - ' + sd.type + ')' }; }
  var n = norm(fileName), gc = GC.test(n);"""),
]
# ── 📁 Company documents: a résumé / hiring category (hiring access) ──
COLIB = [
    ("  { key: 'policies', label: 'Policies & safety', folder: 'safety', kind: 'safety', access: 'all' },\n",
     "  { key: 'policies', label: 'Policies & safety', folder: 'safety', kind: 'safety', access: 'all' },\n"
     "  { key: 'resume', label: 'Résumé / hiring', folder: 'hr', kind: 'hr', access: 'hiring' },   /* patch DOCNAMES: \"Company - Résumé - …\" (Admin / Owner + the Office Manager only) */\n"),
]
# ── 📦 Import files (also tools/zipimport_tail.js) ──
ZIP = [
    ("function addRow(o){\n",
     "/* patch DOCNAMES (owner 12/11): a standard name (docname-core.js) is read EXACTLY before any guessing — PO → the job, the type → the\n"
     "   category and the portal rule (customer / our money paper / sub portal only / never the customer / CRM only), the sub, SIGNED, the\n"
     "   date; \"Company - …\" → 🏢 Company documents under its category. A folder that says \"not for any portal\" still wins. */\n"
     "function DNC(){ return W.GCDocName && typeof W.GCDocName.parse === 'function' ? W.GCDocName : null; }\n"
     "function dnRow(r){\n"
     "  var X = DNC(), p = null; if (!X) return; try { p = X.parse(r.name); } catch (e) { p = null; } if (!p) return;\n"
     "  var fr = r.portalRule, hard = fr === 'never' || fr === 'readme';\n"
     "  r.std = p; r.stdHow = X.say(p); r.cat = pick(p.cat);\n"
     "  if (p.rule === 'customer') { if (!hard && fr !== 'subs') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; } }\n"
     "  else if (p.rule === 'custmoney') { if (fr !== 'owner') { r.portal = false; r.portalWhy = 'our money paper (' + p.type + ') — CRM only until you share it'; } r.portalNote = ''; }\n"
     "  else if (p.rule === 'never') { r.portal = false; r.portalWhy = p.type + ' paperwork'; r.portalNote = ''; if (p.money === 'submoney' && fr !== 'subs') r.subMoney = true; }\n"
     "  else if (p.rule === 'crm') { r.portal = false; r.portalWhy = 'CRM only (' + p.type + (p.variant ? ' - ' + p.variant : '') + ') — tick to share it'; r.portalNote = ''; }\n"
     "  if (r.size > MAX_FILE) return;\n"
     "  if (p.company) { if (coOK()) { r.coSeen = true; r.coCat = p.libCat || 'other'; r.coWhy = r.stdHow; r.auto = { pid: '__co', how: 'company document — ' + r.stdHow, coCat: r.coCat }; } return; }\n"
     "  var hit = null; try { hit = X.findJob(p, projects()); } catch (e) { hit = null; }\n"
     "  if (hit) r.auto = { pid: String(hit.id), how: r.stdHow + ' → ' + (poOf(hit) ? 'PO ' + poOf(hit) : s(hit.name)) };\n"
     "}\n"
     "/* after the 🔒 / 👁 choice: our money papers and CRM-only papers are not \"never shown to customers\" — the reason moves to the note */\n"
     "function dnShare(r){ if (r.std && !r.portal && (r.std.rule === 'custmoney' || r.std.rule === 'crm') && r.portalWhy && !r.subMoney) { r.portalNote = r.portalWhy; r.portalWhy = ''; } }\n"
     "function dnAfter(){ if (!S) return; S.rows.forEach(function(r){ if (r.std && !r.catHand) r.cat = pick(r.std.cat); }); }\n"
     "function addRow(o){\n"),
    ("  dshRow(r);   /* patch DOCSHARE: 🔒 / 👁 (never 📣 by default) */\n",
     "  dnRow(r);   /* patch DOCNAMES: the standard name first (job, category, portal rule) */\n"
     "  dshRow(r);   /* patch DOCSHARE: 🔒 / 👁 (never 📣 by default) */\n"
     "  dnShare(r);   /* patch DOCNAMES */\n"),
    ("  try { dsAfter(); } catch (e) { warn(e); }   /* patch DOCSUPER */\n",
     "  try { dsAfter(); } catch (e) { warn(e); }   /* patch DOCSUPER */\n"
     "  try { dnAfter(); } catch (e) { warn(e); }   /* patch DOCNAMES: the standard name's category stays */\n"),
    ("  if (r.scopeSubs && !r.subMoney) {   /* patch SCOPERULE */\n",
     "  if (r.std) { rec.docType = r.std.key; rec.docStd = true; }   /* patch DOCNAMES: filed from a standard name */\n"
     "  if (r.scopeSubs && !r.subMoney) {   /* patch SCOPERULE */\n"),
    ("ds: S.dsIx && S.dsIx['row:' + r.id] ?",
     "std: r.std ? r.std.key : '', stdRule: r.std ? r.std.rule : '', ds: S.dsIx && S.dsIx['row:' + r.id] ?"),
]

# ── the generators (each keeps its old name as the fallback) ──
GENS = [
    # invoices (field PM: ⬇ PDF / 💬 Text)
    ("doc.save('Invoice_'+(j?j.name.replace(/[^a-z0-9]/gi,'_'):id)+'.pdf');",
     "doc.save((window._gcDocNameFor&&window._gcDocNameFor(j,'Invoice',{n:iv&&(iv.number||iv.invoiceNumber||iv.invNum||iv.num),date:iv&&(iv.date||iv.issued)}))||('Invoice_'+(j?j.name.replace(/[^a-z0-9]/gi,'_'):id)+'.pdf'));   /* patch DOCNAMES */", 2),
    # the proposal PDF (html2pdf)
    ("      var name = 'Proposal - ' + (est.name||'Estimate').replace(/[\\\\/:*?\"<>|]/g,'-');\n",
     "      var name = ((window._gcDocNameFor&&window._gcDocNameFor(projId||est,'Estimate',{n:est.num||est.number}))||('Proposal - ' + (est.name||'Estimate').replace(/[\\\\/:*?\"<>|]/g,'-'))).replace(/\\.pdf$/i,'');   /* patch DOCNAMES */\n", 1),
    # the estimate PDF (jsPDF)
    ("      var name='Estimate_'+String(est.name||'Job').replace(/[^a-z0-9]/gi,'_').slice(0,40)+'.pdf';\n",
     "      var name=(window._gcDocNameFor&&window._gcDocNameFor(est,'Estimate',{n:est.num||est.number}))||('Estimate_'+String(est.name||'Job').replace(/[^a-z0-9]/gi,'_').slice(0,40)+'.pdf');   /* patch DOCNAMES */\n", 1),
    # the job's scope "PDF for Sub"
    ("doc.save('Scope_'+(name.replace(/[^a-z0-9]/gi,'_')||'job')+'.pdf');",
     "doc.save((window._gcDocNameFor&&window._gcDocNameFor(job,'Sub Scope'))||('Scope_'+(name.replace(/[^a-z0-9]/gi,'_')||'job')+'.pdf'));   /* patch DOCNAMES */", 1),
    # the sub agreement (download)
    ("doc.save('SubAgreement_'+subName.replace(/[^a-z0-9]/gi,'_')+'_'+(job.name||'job').replace(/[^a-z0-9]/gi,'_')+'.pdf');",
     "doc.save((window._gcDocNameFor&&window._gcDocNameFor(job,'Sub Contract',{sub:subName}))||('SubAgreement_'+subName.replace(/[^a-z0-9]/gi,'_')+'_'+(job.name||'job').replace(/[^a-z0-9]/gi,'_')+'.pdf'));   /* patch DOCNAMES */", 1),
    # the sub agreement (filed on the job / the sub portal)
    ("  var name = 'SubAgreement_' + s(subName).replace(/[^a-z0-9]/gi, '_') + '_' + s(job.name || 'job').replace(/[^a-z0-9]/gi, '_') + '.pdf', blob;\n",
     "  var name = (window._gcDocNameFor && window._gcDocNameFor(job, 'Sub Contract', { sub: subName })) || ('SubAgreement_' + s(subName).replace(/[^a-z0-9]/gi, '_') + '_' + s(job.name || 'job').replace(/[^a-z0-9]/gi, '_') + '.pdf'), blob;   /* patch DOCNAMES */\n", 1),
    # the quick papers: change order, lien waiver, certificate of completion, warranty, work authorization
    ("      doc.save(title.replace(/[^A-Z]+/gi,'_')+'_'+safe+'.pdf');\n",
     "      doc.save((window._gcDocNameGen&&window._gcDocNameGen(job,kind))||(title.replace(/[^A-Z]+/gi,'_')+'_'+safe+'.pdf'));   /* patch DOCNAMES */\n", 1),
    # the job schedule PDF — it lists the subs, so it is the Super's (never the customer's)
    ("openPdf(doc, 'Schedule_'+(proj.name||'Job').replace(/[^a-z0-9]/gi,'_')+(subFilter?('_'+subFilter.replace(/[^a-z0-9]/gi,'_')):'')+'.pdf');",
     "openPdf(doc, (window._gcDocNameFor&&window._gcDocNameFor(proj,'Schedule',{variant:'Super',party:subFilter||''}))||('Schedule_'+(proj.name||'Job').replace(/[^a-z0-9]/gi,'_')+(subFilter?('_'+subFilter.replace(/[^a-z0-9]/gi,'_')):'')+'.pdf'));   /* patch DOCNAMES */", 1),
    # automations: certificate of completion, warranty, contract, work authorization
    ("  var name = title.replace(/[^A-Za-z]+/g, '_').replace(/^_|_$/g, '') + '_' + s(job.name).replace(/[^a-z0-9]+/gi, '_').slice(0, 40) + '.pdf';\n",
     "  var name = (window._gcDocNameGen && window._gcDocNameGen(job, kind)) || (title.replace(/[^A-Za-z]+/g, '_').replace(/^_|_$/g, '') + '_' + s(job.name).replace(/[^a-z0-9]+/gi, '_').slice(0, 40) + '.pdf');   /* patch DOCNAMES */\n", 1),
    # pay applications (G702 / G703)
    ("      var name = 'Pay Application ' + draft.n + ' — ' + s(p.autoPO || p.name).replace(/[^\\w .#()-]+/g, '-') + '.pdf';\n",
     "      var name = (window._gcDocNameFor && window._gcDocNameFor(p, 'Pay App', { n: draft.n, form: 'G702 G703' })) || ('Pay Application ' + draft.n + ' — ' + s(p.autoPO || p.name).replace(/[^\\w .#()-]+/g, '-') + '.pdf');   /* patch DOCNAMES */\n", 1),
    # the photo report
    ("function repName(){ var it = itemById(S.jobId); return (s(it && it.name) || 'Job').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-photo-report.pdf'; }",
     "function repName(){ var it = itemById(S.jobId); return (window._gcDocNameFor && window._gcDocNameFor(S.jobId, 'Photos', { party: 'Report' })) || ((s(it && it.name) || 'Job').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-photo-report.pdf'); }   /* patch DOCNAMES */", 1),
    # the closeout package (two places)
    ("nm = ('Closeout package — ' + s(p.autoPO ? p.autoPO + ' ' : '') + s(p.name)).replace(/[\\\\/:*?\"<>|]+/g, '-') + '.pdf';",
     "nm = (window._gcDocNameFor && window._gcDocNameFor(p, 'Closeout', { party: 'Package' })) || (('Closeout package — ' + s(p.autoPO ? p.autoPO + ' ' : '') + s(p.name)).replace(/[\\\\/:*?\"<>|]+/g, '-') + '.pdf');   /* patch DOCNAMES */", 1),
    ("var nm = ('Closeout package — ' + (s(p.autoPO) ? s(p.autoPO) + ' ' : '') + s(p.name)).replace(/[\\\\/:*?\"<>|]+/g, '-').slice(0, 120) + '.pdf';",
     "var nm = (window._gcDocNameFor && window._gcDocNameFor(p, 'Closeout', { party: 'Package' })) || (('Closeout package — ' + (s(p.autoPO) ? s(p.autoPO) + ' ' : '') + s(p.name)).replace(/[\\\\/:*?\"<>|]+/g, '-').slice(0, 120) + '.pdf');   /* patch DOCNAMES */", 1),
    # GrayCo's dated W-9 (filed copy + download)
    ("function fileName(day){ return 'GrayCo-W-9-' + (day || ymdLocal()) + '.pdf'; }",
     "function fileName(day){ return (window._gcDocNameFor && window._gcDocNameFor('Company', 'W-9', { company: 'GrayCo', date: day || ymdLocal() })) || ('GrayCo-W-9-' + (day || ymdLocal()) + '.pdf'); }   /* patch DOCNAMES */", 1),
    ("a.download = 'GrayCo-W-9-' + chiDay() + '.pdf';",
     "a.download = (window._gcDocNameFor && window._gcDocNameFor('Company', 'W-9', { company: 'GrayCo', date: chiDay() })) || ('GrayCo-W-9-' + chiDay() + '.pdf');   /* patch DOCNAMES */", 1),
    # the COI our agent sends back for a certificate holder
    ("function fileName(r){ var d = s(r.receivedAt || r.at).slice(0, 10) || chiDay(); var m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(d); return 'COI — '",
     "function fileName(r){ var d = s(r.receivedAt || r.at).slice(0, 10) || chiDay(); var m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(d); var dn = window._gcDocNameFor && window._gcDocNameFor('Company', 'COI', { holder: s(r.holder && r.holder.name) || 'Certificate', date: m ? m[0] : '' }); if (dn) return dn;   /* patch DOCNAMES */ return 'COI — '", 1),
    # the sent estimate filed on the job (one per version: Rev 2, Rev 3 …)
    ("function docName(e, v){ var nm = scrub(",
     "function docName(e, v){ var jp = jobOf(e), dn = jp && window._gcDocNameFor ? window._gcDocNameFor(jp, 'Estimate', { n: s(e.num), version: (+v.version || 1) > 1 ? +v.version : '', date: s(v.sentAt || v.heldAt || nowIso()).slice(0, 10) }) : ''; if (dn) return dn;   /* patch DOCNAMES */ var nm = scrub(", 1),
]

def apply(text, reps, what, strict=True):
    changed = False
    for rep in reps:
        old, new = rep[0], rep[1]
        cnt = rep[2] if len(rep) > 2 else 1
        if new in text:
            continue
        n = text.count(old)
        assert n == cnt, what + ': anchor found ' + str(n) + 'x (want ' + str(cnt) + '): ' + old[:80]
        text = text.replace(old, new); changed = True
    return text

if 'id="gc-patch-docnames"' not in src:
    assert src.count(CORE) == 1, 'docsuper-core script tag'
    src = src.replace(CORE, PAGE_BLOCK + CORE)
src = apply(src, COF, 'cofiles (inlined)')
src = apply(src, COLIB, 'company documents')
src = apply(src, ZIP, 'zip import')
src = apply(src, GENS, 'generators')

# the mirror of the zip import block
tail = os.path.join(HERE, 'zipimport_tail.js')
if os.path.exists(tail) and os.path.abspath(path) == os.path.abspath(os.path.join(HERE, '..', 'index.html')):
    t0 = open(tail, encoding='utf-8').read()
    t1 = apply(t0, ZIP, 'zipimport_tail.js')
    if t1 != t0:
        open(tail, 'w', encoding='utf-8').write(t1)

if src == orig:
    print('already patched'); sys.exit(0)
open(path, 'w', encoding='utf-8').write(src)
print('patched ' + path)
