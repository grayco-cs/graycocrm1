#!/usr/bin/env python3
"""patch CLOSEOUT (owner 12/9): 📦 Closeout documents on the job.

  python3 tools/patch_CLOSEOUT.py [index.html]

Owner: "Make sure closing documents can be easily accessed when jobs are finished on projects. All the closing warranty closing
documents lien waivers o and m all that can be sent easily from documents on the Job if requested".

What changes in index.html
  · <script id="gc-patch-closeout"> (tools/closeout.js, word for word) at the end of the page: window._gcCloseout — the 📦 Closeout
    sheet (every closeout paper with its status, ⬆ Upload, ✨ Make it from the CRM's own papers, ✉️ Send closeout package through
    send-email "jobshare" — the staff path 📄 Documents → ✉️ E-mail already uses — ⬇ Download all, 📄 One PDF), the desk card under
    🧭 Steps & papers, 🧰 Job tools → "📦 Closeout docs" on a finished job, "📦 Closeout" on a finished job's Projects row.
  · 📄 Documents on the phone (patch FIELDSIMPLE's sheet): a "📦 Closeout" button next to ⬇️ Download all (also in
    tools/fieldsimple.js, which patch_FIELDSIMPLE.py copies in).
  · 🛡 WARRANTY (owner 12/9: "each type of job has different warranties and language" · "Replace the warranty documents I have
    with these ones"): <script id="gc-patch-warranty"> (tools/warranty.js, word for word) — window._gcWarranty, one warranty paper
    per job type; and these edits so it REPLACES the old ones everywhere the CRM makes or offers a warranty:
      gcDocLib (📚 Documents' generators): 'warranty' + the three old ids → the job type's warranty; the three old papers stay as
        '*_v1' with an ARCHIVED banner; its card list and its auto-prompt / where-it-lives tables name the one new warranty.
      patch DOCS3 (📚 Documents): one "Warranty (per job type)" row; the old three under a new "Old versions" group; gcb_warranty and
        the old gen ids alias to gen:warranty; an uploaded / Office warranty template is shown under Old versions (supersede()).
      _gcDocLib.render('gcb_warranty') (the built-in library paper, ESTFLOW / playbooks) → the new paper.
      patch AUT3: warrantyOf() (certificate of completion, contract draft, year-end record) and the automations' warranty
        certificate → the new paper's term and wording (the automation pause still applies — nothing new is sent).
Needs patch THEIRPO for the "Our PO · Their PO" line (works without it). Idempotent: a re-run prints "already patched".
Anchors are asserted to occur exactly once.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
MARK = '/* __GC_PATCH_CLOSEOUT__'
JS = open(os.path.join(HERE, 'closeout.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in JS and JS.startswith(MARK)

FS = [('phone Documents button',
  "  var top = docs ? (canAdd ? '<button type=\"button\" class=\"pri\" data-fs-d=\"add\">＋ Add documents</button>' : '') + '<button type=\"button\" data-fs-d=\"zip\">⬇️ Download all</button>'",
  "  var top = docs ? (canAdd ? '<button type=\"button\" class=\"pri\" data-fs-d=\"add\">＋ Add documents</button>' : '') + '<button type=\"button\" data-fs-d=\"zip\">⬇️ Download all</button>' + (W._gcCloseout ? '<button type=\"button\" data-gccl-open=\"' + esc(pid) + '\">📦 Closeout</button>' : '')   /* CLOSEOUT */")]

JSW = open(os.path.join(HERE, 'warranty.js'), encoding='utf-8').read().rstrip('\n')
assert '</script' not in JSW and JSW.startswith('/* __GC_PATCH_WARRANTY__')
BANNER = "      '<div style=\"border:2px solid #b91c1c;color:#b91c1c;padding:6px 10px;font-weight:700;text-align:center;margin-bottom:8px\">ARCHIVED VERSION — replaced 12/2026 by the warranty for each job type. Do not issue.</div>',\n"
WAR = [
 ('gcDocLib: the new warranty (the job type\'s template)',
  "  case 'warranty_res':\n    return printDoc([\n      header('RESIDENTIAL REMODEL",
  "  case 'warranty': case 'warranty_res': case 'warranty_ins': case 'warranty_com':   /* patch WARRANTY: one warranty — the job type's template (window._gcWarranty); the three old papers are archived below as *_v1 */\n"
  "    if (window._gcWarranty) { try { var _wyM = window._gcWarranty.model(p || {}); return printDoc(header(esc(_wyM.title)) + window._gcWarranty.body(_wyM), window._gcWarranty.docTitle(_wyM)); } catch (_wyE) { try { console.warn('[GC WARRANTY]', _wyE); } catch (_wyX) {} } }\n"
  "    return generateHTML(docId === 'warranty' ? 'warranty_res_v1' : docId + '_v1', filled);\n\n"
  "  case 'warranty_res_v1':   /* patch WARRANTY: ARCHIVED (Old versions) */\n    return printDoc([\n" + BANNER + "      header('RESIDENTIAL REMODEL"),
 ('gcDocLib: old insurance warranty archived',
  "  case 'warranty_ins':\n    return printDoc([\n",
  "  case 'warranty_ins_v1':   /* patch WARRANTY: ARCHIVED (Old versions) */\n    return printDoc([\n" + BANNER),
 ('gcDocLib: old commercial warranty archived',
  "  case 'warranty_com':\n    return printDoc([\n",
  "  case 'warranty_com_v1':   /* patch WARRANTY: ARCHIVED (Old versions) */\n    return printDoc([\n" + BANNER),
 ('gcDocLib: card list',
  "    {id:'warranty_res',   icon:'🏠', title:'Residential Warranty (1 Year)', desc:'Issue at closeout for residential remodel jobs'},\n"
  "    {id:'warranty_ins',   icon:'🛡', title:'Roofing & Insurance/Restoration Warranty (5 Year)', desc:'Issue at closeout for every roof job and for insurance restoration jobs'},\n"
  "    {id:'warranty_com',   icon:'🏢', title:'Commercial Warranty (1 Year)', desc:'Issue at closeout for commercial jobs'},\n",
  "    {id:'warranty',       icon:'🛡', title:'Warranty (per job type)', desc:'Issue at closeout — the wording for the job\\'s type (commercial, GC subcontract, residential, roofing, insurance, mitigation, environmental …)'},   /* patch WARRANTY: replaces the three old warranties */\n"),
 ('gcDocLib: final-paid prompt',
  "    docs: ['warranty_res', 'warranty_reg'],",
  "    docs: ['warranty', 'warranty_reg'],   /* patch WARRANTY */"),
 ('gcDocLib: where it lives',
  "  'warranty_res':      { tab:'client',   label:'🏠 Residential Warranty',     when:'Final payment → auto-prompted' },\n"
  "  'warranty_ins':      { tab:'client',   label:'🛡 Insurance Warranty',       when:'Final payment → auto-prompted' },\n"
  "  'warranty_com':      { tab:'client',   label:'🏢 Commercial Warranty',      when:'Final payment → auto-prompted' },\n",
  "  'warranty':          { tab:'client',   label:'🛡 Warranty (per job type)', when:'Final payment → auto-prompted' },   /* patch WARRANTY */\n"),
 ('DOCS3: one warranty row, the old ones under Old versions',
  "  ['warranty_res', 'Residential Warranty (1 Year)', 'Closeout', R, true, /residential warranty/i],\n"
  "  ['warranty_ins', 'Roofing & Insurance / Restoration Warranty (5 Year)', 'Closeout', ['residential', 'insurance'], true, /5.year|roofing .*warranty/i],\n"
  "  ['warranty_com', 'Commercial Warranty (1 Year)', 'Closeout', C, true, /commercial warranty/i],\n",
  "  ['warranty', 'Warranty (per job type — picked from the job)', 'Closeout', ALL, true, /\\bwarrant(y|ies)\\b(?!.*(registration|claim))/i],   /* patch WARRANTY */\n"
  "  ['warranty_res_v1', 'Old version — Residential Warranty (1 Year) — archived', 'Old versions', ALL, false, /(?!)/],\n"
  "  ['warranty_ins_v1', 'Old version — Roofing & Insurance / Restoration Warranty (5 Year) — archived', 'Old versions', ALL, false, /(?!)/],\n"
  "  ['warranty_com_v1', 'Old version — Commercial Warranty (1 Year) — archived', 'Old versions', ALL, false, /(?!)/],\n"),
 ('DOCS3: Old versions group',
  "var GROUPS = ['Client', 'Sub', 'Lien Waivers', 'Closeout', 'Insurance', 'Commercial', 'Internal', 'HR', 'Marketing', 'My uploads'];",
  "var GROUPS = ['Client', 'Sub', 'Lien Waivers', 'Closeout', 'Insurance', 'Commercial', 'Internal', 'HR', 'Marketing', 'My uploads', 'Old versions'];   /* patch WARRANTY: Old versions */"),
 ('DOCS3: aliases',
  "var ALIAS = { gcb_contract: 'gen:contract', gcb_change_order: 'gen:change_order', gcb_work_auth: 'gen:work_auth', gcb_warranty: 'gen:warranty_res', ",
  "var ALIAS = { 'gen:warranty_res': 'gen:warranty', 'gen:warranty_ins': 'gen:warranty', 'gen:warranty_com': 'gen:warranty', /* patch WARRANTY */ gcb_contract: 'gen:contract', gcb_change_order: 'gen:change_order', gcb_work_auth: 'gen:work_auth', gcb_warranty: 'gen:warranty', "),
 ('DOCS3: uploaded warranty templates → Old versions',
  "    return out;\n  });\n}\nfunction entry(uid){",
  "    try { if (W._gcWarranty && W._gcWarranty.supersede) out.forEach(W._gcWarranty.supersede); } catch (e) {}   /* patch WARRANTY: an uploaded / Office warranty → Old versions */\n    return out;\n  });\n}\nfunction entry(uid){"),
 ('company map',
  "  'gen:warranty_res': 'con', 'gen:warranty_ins': 'con', 'gen:warranty_com': 'con', ",
  "  'gen:warranty_res_v1': 'con', 'gen:warranty_ins_v1': 'con', 'gen:warranty_com_v1': 'con', /* patch WARRANTY: gen:warranty — every company */ "),
 ('_gcDocLib: gcb_warranty → the new paper',
  "function render(id, pid, opts){\n  opts = opts || {};\n  return W._fetchOneTpl(id).then(function(t){",
  "function render(id, pid, opts){\n  opts = opts || {};\n"
  "  if (id === 'gcb_warranty' && W._gcWarranty) return Promise.all([W._gcWarranty.ready(), W._gcWarranty.prefetch ? W._gcWarranty.prefetch(pid) : null]).then(function(){ var pj = pid ? job(pid) : null, h = W._gcWarranty.html(pj || {}); return { t: { id: id, name: 'Warranty' }, job: pj, fields: {}, body: h, page: h }; });   /* patch WARRANTY */\n"
  "  return W._fetchOneTpl(id).then(function(t){"),
 ('AUT3: warrantyOf',
  "function warrantyOf(p){\n  var t = groupText(p),",
  "function warrantyOf(p){\n  try { if (W._gcWarranty && W._gcWarranty.legacyOf) return W._gcWarranty.legacyOf(p); } catch (e) {}   /* patch WARRANTY: the job type's term */\n  var t = groupText(p),"),
 ('AUT3: warranty certificate',
  "DM.warranty = function(job, opts){\n  var w = warrantyOf(job),",
  "DM.warranty = function(job, opts){\n"
  "  if (W._gcWarranty && W._gcWarranty.pdfInto) return Promise.all([W._gcWarranty.ready(), W._gcWarranty.prefetch ? W._gcWarranty.prefetch(job.id) : null]).then(function(){ var wm = W._gcWarranty.model(job); return pdfDoc(wm.title, job, function(P){ W._gcWarranty.pdfInto(P, wm); }); }).then(function(b){ return fileMade(job, 'warranty', 'Warranty Certificate', 'Warranty', b, opts); });   /* patch WARRANTY */\n"
  "  var w = warrantyOf(job),"),
 ('CONTRACTAMT: the contract reader also reads the warranty term',
  "r = ev || readText(ft.t), via = ev ? 'est' : ft.via;   /* patch CAREADER */",
  "r = ev || readText(ft.t), via = ev ? 'est' : ft.via;   /* patch CAREADER */\n      try { if (ft && ft.t && W._gcWarranty && W._gcWarranty.termFor) wt = W._gcWarranty.termFor(s(p.id), ft.t, docName(d)) || wt; } catch (eW) { warn(eW); }   /* patch WARRANTY: the warranty term the contract states → the job, in the same write (never over a person's own entry; nothing when it states none) */"),
 ('CONTRACTAMT: readJob keeps the warranty term',
  "  var o = plan(p, docs), L = o.unread || [], got = {}, n = 0;",
  "  var o = plan(p, docs), L = o.unread || [], got = {}, n = 0, wt = null;   /* patch WARRANTY: wt */"),
 ('CONTRACTAMT: one write for papers + warranty term',
  "  await patchJob(s(p.id), { contractDocReads: Object.assign({}, q.contractDocReads || {}, got) }, 'papers read for the contract');",
  "  var pw = { contractDocReads: Object.assign({}, q.contractDocReads || {}, got) }; if (wt) pw.warrantyTerm = wt;   /* patch WARRANTY */\n  await patchJob(s(p.id), pw, 'papers read for the contract');"),
 ('FAQ: the warranty answer',
  "GrayCo provides a written workmanship warranty at closeout. 5 years on roofs and insurance restoration work; 1 year on all other work. Manufacturer warranties on materials are separate.",
  "GrayCo provides a written workmanship warranty at closeout. 5 years on roofing and insurance restoration work done under GrayCo\\'s contract; on other work, the warranty term your contract states, or 1 year if it does not state one. Manufacturer warranties on materials are separate.   ' /* patch WARRANTY */ + '"),
 ('registration card: the warranty period',
  "row2('Completion Date',filled?fmtDate(today()):'','Warranty Period',/roof|shingle|insurance|restoration|water|fire|mitigation|rebuild/.test(String(j.type||'').toLowerCase())?'5 Years':'1 Year'),",
  "row2('Completion Date',filled?fmtDate(today()):'','Warranty Period',(function(){ try { var _wy = window._gcWarranty, _pp = filled && j.id ? ((window._crm||{}).projects||[]).filter(function(x){ return x && x.id === j.id; })[0] : null; if (_wy && _pp) return _wy.term(_pp).label + ' (see your warranty)'; } catch(_e){} return 'Per your contract — 5 years on roofing / insurance restoration (GrayCo contract), otherwise 1 year if the contract states none'; })()),   /* patch WARRANTY */"),
 ('warranty check-ups: the rule',
  "When a finished job’s GrayCo warranty (5 years on roofing and insurance work, 1 year on everything else) ends within 60 days,",
  "When a finished job’s GrayCo warranty (the term on its warranty: 5 years on roofing and insurance restoration on GrayCo’s contract, otherwise the contract’s term or 1 year) ends within 60 days,"),
 ('proposal table (estimate): commercial workmanship',
  '["Workmanship","1 Year","All labor per contract specs"]',
  '["Workmanship","Per contract (else 1 Year)","All labor per contract specs, from Substantial Completion"]'),
 ('proposal table (estimate): mold remediation',
  '["Mold Remediation","90 Days","Post-treatment clearance"]',
  '["Mold Remediation","As of the clearance date","Per the clearance results; future growth not warranted"]'),
 ('proposal table (job): commercial workmanship',
  'base=[["Workmanship","1 Year","All labor and installation"],["Drywall","1 Year","Workmanship"],["Paint","1 Year","Workmanship"],["Flooring","5-10 Years (Mfg)"',
  'base=[["Workmanship","Per contract (else 1 Year)","All labor and installation, from Substantial Completion"],["Drywall","1 Year","Workmanship"],["Paint","1 Year","Workmanship"],["Flooring","5-10 Years (Mfg)"'),
 ('proposal table (job): insurance roofing',
  '["Paint","5 Years","Workmanship"],["Roofing","Per Mfg","Manufacturer warranty"],["Plumbing","5 Years"',
  '["Paint","5 Years","Workmanship"],["Roofing","5 Years","Workmanship (materials per manufacturer)"],["Plumbing","5 Years"'),
 ('proposal table (job): residential roofing',
  '["Framing","1 Year","Workmanship"],["Roofing","Per Mfg","Manufacturer warranty"]',
  '["Framing","1 Year","Workmanship"],["Roofing","5 Years","Workmanship (materials per manufacturer)"]'),
]

def apply(t, edits, where, must=True):
    for name, a, b in edits:
        if b in t: continue
        n = t.count(a)
        if not must and n != 1: print('%s: %s anchor not found (%d) — skipped' % (where, name, n)); continue
        assert n == 1, '%s: %s anchor found %d times' % (where, name, n)
        t = t.replace(a, b); print('%s: %s' % (where, name))
    return t

t0 = open(path, encoding='utf-8').read()
BLOCKS = [('warranty', JSW), ('closeout', JS)]
if all('<script id="gc-patch-%s">\n' % k + v + '\n</script>' in t0 for k, v in BLOCKS) and all(b in t0 for _, _, b in FS + WAR):
    print('already patched'); sys.exit(0)
t = apply(t0, FS, 'index.html')
t = apply(t, WAR, 'index.html')
for k, v in BLOCKS:
    st = '<script id="gc-patch-%s">\n' % k
    if st in t:
        assert t.count(st) == 1
        i = t.index(st) + len(st); j = t.index('</script>', i)
        if t[i:j] != v + '\n': t = t[:i] + v + '\n' + t[j:]; print('gc-patch-%s: copied in again' % k)
    else:
        t = t.rstrip('\n') + '\n' + st + v + '\n</script>\n'; print('gc-patch-%s: added at the end' % k)
if t != t0: open(path, 'w', encoding='utf-8').write(t)
src = os.path.join(HERE, 'fieldsimple.js')
if os.path.exists(src) and os.path.abspath(path) == os.path.join(ROOT, 'index.html'):
    s0 = open(src, encoding='utf-8').read(); s1 = apply(s0, FS, 'fieldsimple.js', must=False)
    if s1 != s0: open(src, 'w', encoding='utf-8').write(s1)
print('done')
