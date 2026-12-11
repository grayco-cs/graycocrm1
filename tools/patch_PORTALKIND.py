#!/usr/bin/env python3
"""Idempotent patch PORTALKIND (owner 12/10: "insurance claim tab is only on insurance jobs roofing jobs that are marked insurance
etc, some roofing in cash non insurance"). The CRM's "🛡 Claim step" bar and "👁 What the customer sees" (index.html block
gc-patch-claimhelp) use the SAME rule as the portal server (netlify/functions/_lib/claimhelp.js insuranceType):
a job is insurance only when it is MARKED that way — isInsurance set by a person (the automatic word-guess tag,
insuranceTaggedBy 'auto', alone is not), an insurance / restoration / mitigation job type, a claim number or the customer's
insurance company on the job, a claim record, or a GrayCo Mitigation job. Roofing alone, "storm", "hail" or "claim" words never.
Usage: python3 tools/patch_PORTALKIND.py [index.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
src = open(P, encoding='utf-8').read()
MARK = 'patch PORTALKIND ('
MARK2 = 'patch PORTALKIND2'
done1 = MARK in src
OLD_RULE = """var INS_TYPE = /insurance|restoration|mitigation|water\\s*damage|fire\\s*damage|smoke\\s*damage|storm\\s*damage|flood|mold\\s*remediation|\\bclaim\\b/i;
function hasClaim(p){ try { var l = W._gcClaims && typeof W._gcClaims.list === 'function' ? W._gcClaims.list() : []; return arr(l).some(function(c){ return c.deleted !== true && String(c.projectId) === String(p.id); }); } catch (e) { return false; } }
function insuranceType(p){
  if (!p) return false;
  if (p.isInsurance === true) return true;
  if (p.isInsurance === false) return false;
  if (INS_TYPE.test([p.type, p.jobType, p.jobTypeLabel].filter(function(v){ return typeof v === 'string'; }).join(' '))) return true;
  return hasClaim(p);   /* a bare claim number does not make an insurance job (patch INSP rule) */
}"""
NEW_RULE = """/* patch PORTALKIND (owner 12/10): the portal server's rule (_lib/claimhelp.js insuranceType) — insurance only when MARKED:
   isInsurance set by a person (not the automatic word-guess tag alone), an insurance / restoration / mitigation type, a claim number
   or the customer's insurance company on the job, a claim record, or a GrayCo Mitigation job. Roofing alone never. */
var INS_TYPE = /insurance|restoration|mitigation|water\\s*(damage|loss|extraction)|fire\\s*(damage|loss)|smoke\\s*damage|flood|mold\\s*remediation/i;
var INS_CLAIM_KEYS = ['claimNumber', 'claimNo', 'claimNum', 'claim_number', 'insClaimNumber', 'insuranceClaimNumber'];
var INS_CARRIER_KEYS = ['insCarrier', 'carrier', 'insurer', 'insuranceCompany', 'insuranceCarrier', 'insCompany', 'insuranceCo', 'carrierName'];
function hasClaim(p){ try { var l = W._gcClaims && typeof W._gcClaims.list === 'function' ? W._gcClaims.list() : []; return arr(l).some(function(c){ return c.deleted !== true && String(c.projectId) === String(p.id); }); } catch (e) { return false; } }
function insMarks(p){
  if (INS_TYPE.test([p.type, p.jobType, p.jobTypeLabel, p.jobKind].filter(function(v){ return typeof v === 'string'; }).join(' '))) return true;
  if (INS_CLAIM_KEYS.some(function(k){ return s(p[k]).length >= 2 && !/^(n\\/?a|none|tbd|-+|0+)$/i.test(s(p[k])); })) return true;
  if (INS_CARRIER_KEYS.some(function(k){ return s(p[k]).length >= 3 && !/^(n\\/?a|none|tbd|cash|self[\\s-]*pay|no insurance|-+)$/i.test(s(p[k])); })) return true;
  if (s(p.companyId) === 'mitigation') return true;
  return hasClaim(p);
}
function insuranceType(p){
  if (!p) return false;
  if (p.isInsurance === false) return false;
  if (p.isInsurance === true && s(p.insuranceTaggedBy) !== 'auto') return true;
  return insMarks(p);
}"""
OLD_PICK = "  var o = {}; ['type', 'jobType', 'isInsurance', 'claimNumber', 'dateOfLoss',"
NEW_PICK = "  var o = {}; ['type', 'jobType', 'isInsurance', 'insuranceTaggedBy', 'claimNo', 'insCarrier', 'carrier', 'insuranceCompany', 'companyId', 'claimNumber', 'dateOfLoss',"
R = [(OLD_RULE, NEW_RULE), (OLD_PICK, NEW_PICK)]
def in_block(src, block_id, reps, tag):
    blk_at = src.find('<script id="%s">' % block_id)
    assert blk_at > -1, '%s: the %s block is missing' % (tag, block_id)
    blk_end = src.find('</script>', blk_at)
    blk = src[blk_at:blk_end]
    for old, new in reps:
        assert blk.count(old) == 1, (tag + ' anchor count', blk.count(old), old[:80])
    for old, new in reps:
        blk = blk.replace(old, new)
    return src[:blk_at] + blk + src[blk_end:]
changed = []
if not done1:
    src = in_block(src, 'gc-patch-claimhelp', R, 'PORTALKIND')
    changed.append('claim rule')

# ── step 2, patch PORTALKIND2 (owner 12/11: "we use AIA type documents too on the commercials, have choice for those"):
#    🏗 Pay apps (patch AUTO8) — "Pay app document: AIA-style (G702 / G703) / Standard pay app" on the job (payAppFormat;
#    unset → the customer's last choice on their other jobs → AIA-style, what every pay app was until now). The AIA-style PDF
#    is AUTO8's own G702 / G703; the standard one is a one-page application with the same numbers. The choice goes with the
#    pay app to the GC portal (field-ops → gcp format) and the retainage of the app (was not sent before).
R2 = [
    ("function appsOf(p){ return arr(p.payApps).filter(function(x){ return x && x.id && !x.removed; }).sort(function(a, b){ return num(a.n) - num(b.n); }); }",
     "function appsOf(p){ return arr(p.payApps).filter(function(x){ return x && x.id && !x.removed; }).sort(function(a, b){ return num(a.n) - num(b.n); }); }\n"
     "/* patch PORTALKIND2: the pay application document — 'aia' (AIA-style G702 / G703) or 'standard'; the job's choice, else this customer's\n"
     "   last choice on another job, else AIA-style */\n"
     "var PAYFMT_L = { aia: 'AIA-style (G702 / G703)', standard: 'Standard pay app' };\n"
     "function payFmt(p){\n"
     "  var v = low(p && p.payAppFormat); if (PAYFMT_L[v]) return v;\n"
     "  var cid = s(p && p.customerId), nm = low(p && (p.client || p.customer));\n"
     "  var cu = arr(crm().customers).filter(function(c){ return (cid && s(c.id) === cid) || (nm && low(c.name || c.company) === nm); })[0]; if (cu && PAYFMT_L[low(cu.payAppFormat)]) return low(cu.payAppFormat);\n"
     "  var o = arr(crm().projects).filter(function(x){ return x && x.id !== p.id && PAYFMT_L[low(x.payAppFormat)] && ((cid && s(x.customerId) === cid) || (nm && low(x.client || x.customer) === nm)); })\n"
     "    .sort(function(a, b){ return s(b.payAppFormatAt || b.updatedAt).localeCompare(s(a.payAppFormatAt || a.updatedAt)); })[0];\n"
     "  return o ? low(o.payAppFormat) : 'aia';\n"
     "}\n"
     "function payAppFmtOf(p, app){ var f = low(app && app.format); return PAYFMT_L[f] ? f : payFmt(p); }"),
    ("function payAppPdf(p, app, c){\n  return jsPdf().then(function(J){",
     "function payAppPdf(p, app, c){\n  if (payAppFmtOf(p, app) === 'standard') return payAppPdfStd(p, app, c);   /* patch PORTALKIND2 */\n  return jsPdf().then(function(J){"),
    ("function payAppHtml(p, app, c){",
     "/* patch PORTALKIND2: the standard pay app — one page, the same numbers as the G702 (contract, change orders, completed, retainage,\n"
     "   previous payments, this payment), then the schedule of values with % complete. No AIA form names. */\n"
     "function payAppPdfStd(p, app, c){\n"
     "  return jsPdf().then(function(J){\n"
     "    var doc = new J({ unit: 'pt', format: 'letter' });\n"
     "    pdfHead(doc, 'PAY APPLICATION #' + app.n, 'Period to ' + s(app.periodTo) + ' · ' + (W._gcPoTag2 ? W._gcPoTag2(p) : poTag(p)));\n"
     "    var y = 132; doc.setFontSize(10);\n"
     "    [['To:', s(p.client || p.customer)], ['Project:', s(p.name) + (p.address ? ' — ' + s(p.address) : '')], ['From:', 'GrayCo Construction Services, LLC'], ['Date:', s(app.date)]].concat(W._gcPoRows ? W._gcPoRows(p) : [])\n"
     "      .forEach(function(r){ doc.setFont('helvetica', 'bold'); doc.text(r[0], 36, y); doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize(r[1] || '—', 420)[0] || '—', 130, y); y += 15; });\n"
     "    y += 8;\n"
     "    [['Contract amount', c.l1], ['Approved change orders', c.l2], ['Contract to date', c.l3], ['Work completed to date', c.l4], ['Less retainage (' + c.rp + '%)', -c.l5], ['Less previous payments', -c.l7], ['THIS PAYMENT DUE', c.l8], ['Balance to finish (incl. retainage)', c.l9]]\n"
     "      .forEach(function(r, i){ if (i === 6) { doc.setFillColor(255, 248, 225); doc.rect(32, y - 11, 548, 16, 'F'); doc.setFont('helvetica', 'bold'); } else doc.setFont('helvetica', 'normal'); doc.text(r[0], 40, y); doc.text((r[1] < 0 ? '−' : '') + money(Math.abs(r[1])), 572, y, { align: 'right' }); y += 18; });\n"
     "    y += 10; doc.setFont('helvetica', 'bold'); doc.setFontSize(9);\n"
     "    var X = [36, 330, 400, 460, 520]; ['Work', 'Value', '% done', 'To date', 'This period'].forEach(function(t, i){ if (i) doc.text(t, X[i] + 56, y, { align: 'right' }); else doc.text(t, X[0], y); }); y += 4; doc.line(36, y, 576, y); y += 12;\n"
     "    doc.setFont('helvetica', 'normal');\n"
     "    c.rows.forEach(function(r){ if (y > 740) { doc.addPage(); y = 60; } doc.text(doc.splitTextToSize(s(r.desc), 285)[0] || '', X[0], y); doc.text(money(r.C), X[1] + 56, y, { align: 'right' }); doc.text(r.pctG + '%', X[2] + 56, y, { align: 'right' }); doc.text(money(r.G), X[3] + 56, y, { align: 'right' }); doc.text(money(r.E), X[4] + 56, y, { align: 'right' }); y += 13; });\n"
     "    y += 30; if (y > 720) { doc.addPage(); y = 80; } doc.line(36, y, 270, y); doc.text('GrayCo Construction Services, LLC — authorized signature / date', 36, y + 12);\n"
     "    return doc.output('blob');\n"
     "  });\n"
     "}\n"
     "function payAppHtml(p, app, c){"),
    ("(AIA G702 / G703) for <b>' + esc(p.name) + '</b>, period to '",
     "' + (payAppFmtOf(p, app) === 'standard' ? '' : '(AIA G702 / G703) ') + 'for <b>' + esc(p.name) + '</b>, period to '"),
    ("Change orders are added as lines once they are approved. Each pay app goes to the GC / owner only after ✅ Approvals (PM, then admin) — the PDF is attached.</div>';",
     "Change orders are added as lines once they are approved. Each pay app goes to the GC / owner only after ✅ Approvals (PM, then admin) — the PDF is attached.</div>';\n"
     "    h += '<div class=\"gc-a8-note\" data-a8-fmt-row=\"1\"><label><b>Pay app document</b> <select data-a8fmt=\"1\">' + ['aia', 'standard'].map(function(k){ return '<option value=\"' + k + '\"' + (payAppFmtOf(p, draft) === k ? ' selected' : '') + '>' + esc(PAYFMT_L[k]) + '</option>'; }).join('') + '</select></label> — saved on this job; the GC / owner sees this one in their portal. A new job for this customer starts with their last choice.</div>';   /* patch PORTALKIND2 */"),
    ("  O.sh.addEventListener('change', function(e){ if (e.target && e.target.getAttribute('data-a8')) {",
     "  O.sh.addEventListener('change', function(e){ var fm = e.target && e.target.getAttribute && e.target.getAttribute('data-a8fmt'); if (fm) { var fv = e.target.value === 'standard' ? 'standard' : 'aia'; draft.format = fv;   /* patch PORTALKIND2: the job's pay app document */\n"
     "      save(pid, function(q){ q.payAppFormat = fv; q.payAppFormatAt = nowIso(); }).then(function(){ p = proj(pid) || p; toast('Pay app document: ' + PAYFMT_L[fv] + '.'); paint(); }); return; }\n"
     "    if (e.target && e.target.getAttribute('data-a8')) {"),
    ("          var body = { action: 'queue_doc', kind: 'pay_app', projectId: pid, number: draft.n, amount: c.l8, ref: rec.ref, fileName: name,",
     "          var body = { action: 'queue_doc', kind: 'pay_app', projectId: pid, number: draft.n, amount: c.l8, retainage: c.l5, format: payAppFmtOf(p, draft), period: 'to ' + s(draft.periodTo), ref: rec.ref, fileName: name,   /* patch PORTALKIND2: + retainage, the document, the period */"),
    ("            var done = { status: 'queued', queuedAt: nowIso(), queuedBy: me(), ref: rec.ref,",
     "            var done = { format: payAppFmtOf(p, draft), status: 'queued', queuedAt: nowIso(), queuedBy: me(), ref: rec.ref,"),
]
if MARK2 not in src:
    src = in_block(src, 'gc-patch-auto8', R2, 'PORTALKIND2')
    changed.append('pay app document')
if not changed:
    print('PORTALKIND: already patched'); sys.exit(0)
open(P, 'w', encoding='utf-8').write(src)
print('PORTALKIND: patched (' + ', '.join(changed) + ')')
