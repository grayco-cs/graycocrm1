#!/usr/bin/env python3
"""patch PAYOVER (owner 12/11) — idempotent.

  1. 📅 Pay date override (Admin / Office only) on the 🧾 Match this sub invoice card, the sub-invoice approval card (✅ Approvals) and
     the sub invoice in ▥ Invoices: the rule date by default; This Friday / Next Friday / Pick a date + an optional reason; who / when /
     why kept ("📌 Pay date set by <title> — <reason>"); one tap back to the rule. The date is the invoice's payDateOverride, which the
     pay list, the cash forecast / A-P and the drafted check already follow. Approval is still required — nothing is paid by itself.
  2. The 🧾 card's Sub: preselected only on a confident match (the sender's / the invoice's e-mail, the e-mail domain, the company name);
     otherwise "— pick the sub —" + "＋ Add <vendor> as a new sub" (prefilled from the invoice). Book is refused until a sub is picked.
  3. Best guess jobs (no address matched: the city / street word in a job's name), and "Save <address> as this job's address" (undo).
  4. Change type: Sub invoice ↔ Supplier invoice (Admin / Office); a supplier's bill reads "Supplier invoice"; "vendor unknown — pick".

Run: python3 tools/patch_PAYOVER.py [index.html]
"""
import os, sys

MARK = '__GC_PATCH_PAYOVER__'
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'index.html')


def main():
    src = open(PATH, encoding='utf-8').read()
    if MARK in src:
        print('already patched')
        return 0
    edits = []

    def rep(old, new):
        n = src.count(old)
        if n != 1:
            raise SystemExit('PAYOVER: expected one match, found %d for: %s' % (n, old[:120]))
        edits.append((old, new))

    # ── A. SUBINV: makeInv carries the card's pay date; place() needs a sub; the picker ───────────────────────────────────
    rep("""  if (si.byTerms && si.payDate) { inv.payDateOverride = si.payDate; inv.payDateWhy = s(si.payRule); }""",
        """  if (si.byTerms && si.payDate) { inv.payDateOverride = si.payDate; inv.payDateWhy = s(si.payRule); }
  try { if (o.payOver && o.payOver.date && W._gcPayOver) W._gcPayOver.stampNew(inv, o.payOver); } catch (e) {}   /* patch PAYOVER: the date picked on the card */""")
    rep("""  var subRec = arr(crm().subs).filter(function(x){ return s(x.id) === s(o.subId) || (o.sub && low(x.name) === low(o.sub)); })[0];
  var inv = makeInv(rec, { pid: o.pid, sub: subRec ? subRec.name : o.sub, subId: subRec ? subRec.id : '', amt: o.amt });""",
        """  if (!s(o.subId) && !s(o.sub)) return null;   /* patch PAYOVER: never booked without a sub */
  var subRec = arr(crm().subs).filter(function(x){ return (s(o.subId) && s(x.id) === s(o.subId)) || (o.sub && low(x.name) === low(o.sub)); })[0];
  var inv = makeInv(rec, { pid: o.pid, sub: subRec ? subRec.name : o.sub, subId: subRec ? subRec.id : s(o.subId), amt: o.amt, payOver: o.payOver });""")

    start = src.find("/* the picker */\nfunction open(id){")
    end = src.find("/* ── JOB-COST APPROVAL ROUTING: PM → office after 24 h")
    if start < 0 or end < 0 or src.count("/* the picker */\nfunction open(id){") != 1:
        raise SystemExit('PAYOVER: the SUBINV picker was not found')
    edits.append((src[start:end], OPEN_JS))

    # ── B. ✅ Approvals: the pay date on the sub-invoice card ──────────────────────────────────────────────────────────────
    rep("""    + apxNotesHtml(r)   /* patch APXNOTE */""",
        """    + apxNotesHtml(r)   /* patch APXNOTE */
    + (W._gcPayOverRow ? W._gcPayOverRow(r) : '')   /* patch PAYOVER: Pays … · 📅 Pay date (Admin / Office) */""")

    # ── C. ▥ Invoices: the pay date on each sub invoice (On Time? column) ─────────────────────────────────────────────────
    rep("""children:F?e.jsx("span",{style:{color:u.red,fontWeight:700},children:"⚠️ LATE"}):e.jsx("span",{style:{color:u.grn,fontWeight:600},children:"✓ On Time"})}""",
        """children:[F?e.jsx("span",{style:{color:u.red,fontWeight:700},children:"⚠️ LATE"}):e.jsx("span",{style:{color:u.grn,fontWeight:600},children:"✓ On Time"}),window._gcPayOverCell?e.jsx("div",{"data-gcpo-cell":W.id,dangerouslySetInnerHTML:{__html:window._gcPayOverCell(W)}}):null/* patch PAYOVER */]}""")

    # ── D. 📥 Needs a job: "Supplier invoice", "vendor unknown — pick", ↔ Sub invoice ────────────────────────────────────
    rep("""kind === 'supplier' ? 'Supplier bill' : 'Client invoice (QuickBooks)'""",
        """kind === 'supplier' ? 'Supplier invoice' /* patch PAYOVER */ : 'Client invoice (QuickBooks)'""")
    rep("""/*GCINVFIX*/ || s(si && si.read && si.read.vendor) || x.fromName || x.from, amt:""",
        """/*GCINVFIX*/ || (si && si.read && si.read.vendorUnknown ? 'vendor unknown — pick' : '') /* patch PAYOVER */ || s(si && si.read && si.read.vendor) || x.fromName || x.from, amt:""")
    rep("""(it.k !== 'card' ? '<button type="button" data-m="skip\"""",
        """(it.k === 'supplier' && W._gcPayOver && W._gcPayOver.canSet() ? '<button type="button" data-m="totype" style="padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer">↔ Change type: Sub invoice</button>' : '') /* patch PAYOVER */ + (it.k !== 'card' ? '<button type="button" data-m="skip\"""")
    rep("""    if (a === 'skip') { markDone(it.id, { done: true, skip: true, why: 'not ours', at: nowIso(), by: myName() }); row.remove(); return; }""",
        """    if (a === 'skip') { markDone(it.id, { done: true, skip: true, why: 'not ours', at: nowIso(), by: myName() }); row.remove(); return; }
    if (a === 'totype') { if (W._gcPayOver && W._gcPayOver.setType(it.id, 'sub', it.rec)) row.innerHTML = '<div style="color:#15803d;font-weight:700">✓ Now a sub invoice — 🧾 Match it in ✅ Approvals</div>'; return; }   /* patch PAYOVER */""")

    # ── F. (owner 12/11, bills #1530 / #1531) every job in the job pickers (completed too, marked, active first, a search); the
    #       invoice's city in a job's name / address is a likely job (never certain); the pay check reads the sub COMPANY's COI ──
    rep("""  cands.sort(function(a, b){ return b.score - a.score; });
""", JM_CITY)
    rep("""    opts += '<option value="' + esc(c.pid) + '"' + (c.pid === v.best ? ' selected' : '') + '>' + esc(jobLine(p).slice(0, 80) + ' — ' + c.why.slice(0, 70)) + '</option>'; });
  var rest = projects().filter(function(p){ return !seen[s(p.id)] && !closed(p) && !/^(complete|completed|closed|archived)$/i.test(s(p.status)); })
    .sort(function(a, b){ return jobName(a).localeCompare(jobName(b)); }).slice(0, 400);
  if (rest.length) opts += '<optgroup label="Other open jobs">' + rest.map(function(p){ return '<option value="' + esc(p.id) + '">' + esc(jobLine(p).slice(0, 90)) + '</option>'; }).join('') + '</optgroup>';
  return '<div style="display:flex;gap:6px;margin-top:6px;"><select data-jm-sel="' + esc(v.id) + '" aria-label="Job for this invoice\"""",
        """    opts += '<option value="' + esc(c.pid) + '" data-q="' + esc(jmHay(p)) + '"' + (c.pid === v.best ? ' selected' : '') + '>' + esc(jobLine(p).slice(0, 80) + (jmDone(p) ? ' (completed)' : '') + ' — ' + c.why.slice(0, 70)) + '</option>'; });
  /* patch PAYOVER: every job — completed ones too, marked "(completed)", after the active ones (a sub bills after the job is done) */
  var rest = projects().filter(function(p){ return !seen[s(p.id)] && !closed(p) && !/^archived$/i.test(s(p.status)); })
    .sort(function(a, b){ return (jmDone(a) ? 1 : 0) - (jmDone(b) ? 1 : 0) || jobName(a).localeCompare(jobName(b)); }).slice(0, 800);
  var o1 = function(p){ return '<option value="' + esc(p.id) + '" data-q="' + esc(jmHay(p)) + '">' + esc(jobLine(p).slice(0, 90) + (jmDone(p) ? ' (completed)' : '')) + '</option>'; };
  var ro = rest.filter(function(p){ return !jmDone(p); }), rd = rest.filter(jmDone);
  if (ro.length) opts += '<optgroup label="Other open jobs">' + ro.map(o1).join('') + '</optgroup>';
  if (rd.length) opts += '<optgroup label="Completed jobs">' + rd.map(o1).join('') + '</optgroup>';
  return '<input type="search" data-jm-find="' + esc(v.id) + '" placeholder="🔎 Search every job — name, PO, address, city (completed too)" autocomplete="off" style="display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:8px;border-radius:8px;border:1px solid #525252;background:#1c1c1c;color:#f3f4f6;font-size:12.5px;">'
    + '<div style="display:flex;gap:6px;margin-top:6px;"><select data-jm-sel="' + esc(v.id) + '" data-jm-list="' + esc(v.id) + '" aria-label="Job for this invoice\"""")
    rep("""function picker(v){
  var seen = {}, opts""", """function jmDone(p){ return /^(complete|completed|closed|paid|warranty)$/i.test(s(p && p.status)); }   /* patch PAYOVER */
function jmHay(p){ try { if (W._gcJobHay) return W._gcJobHay(p); } catch (e) {} return s([p.autoPO, p.po, p.name, p.address, p.city, p.client].join(' ')).toLowerCase(); }
function picker(v){
  var seen = {}, opts""")
    rep(PICKM, PICKM.replace("""  }).slice(0, 30);""", """  }).sort(function(a, b){ var da = /^(complete|completed|closed|paid|warranty)$/i.test(s(a.status)), db = /^(complete|completed|closed|paid|warranty)$/i.test(s(b.status)); return (da ? 1 : 0) - (db ? 1 : 0); }).slice(0, 30);   /* patch PAYOVER: active jobs first, completed after */""")
        .replace("""esc(jobLabel(p).slice(0, 90)) + '</button>'""", """esc(jobLabel(p).slice(0, 90)) + (/^(complete|completed|closed|paid|warranty)$/i.test(s(p.status)) ? ' (completed)' : '') + '</button>'"""))
    rep("""    var exp = coiExp(r);
    if (!exp) out.problems.push('No COI (insurance certificate) on file for ' + (r.name || sub) + '.');
    else if (exp < today()) out.problems.push('COI expired on ' + exp + ' — get a current one before paying.');
    if (!w9ok(r)) out.problems.push('No W-9 on file for ' + (r.name || sub) + '.');""",
        """    /* patch PAYOVER (owner 12/11, Q&A bills #1530 / #1531 "No COI on file for <the contact person>"): the sub COMPANY's COI — an
       expiry date on the record (any of its names), else the record's COI flag / the uploaded COI (an upload whose date was not read
       sets coi: true with no date). Blocks only when it is really missing or expired; the company is named, not the contact person. */
    var exp = coiExp(r) || s(r.glExp || r.glExpiry || r.coiExpDate || r.insuranceExpiration || r.insExpiry).slice(0, 10);
    var coName = s(r.company || r.companyName || r.businessName || r.dba) || s(r.name) || sub;
    var coiFlag = r.coi === true || /^(yes|y|true|on ?file|ok|current|valid|received)$/i.test(s(r.coi)) || r.insurance === true || !!(r.coiFile || r.coiFileName || r.coiUploadedAt);
    var coiNo = r.coi === false || /^(no|none|missing|expired|false)$/i.test(s(r.coi));
    out.coi = exp ? (exp < today() ? 'expired' : 'current') : coiFlag && !coiNo ? 'on file' : 'missing';
    if (out.coi === 'expired') out.problems.push('COI for ' + coName + ' expired on ' + exp + ' — get a current one before paying.');
    else if (out.coi === 'missing') out.problems.push('No COI (insurance certificate) on file for ' + coName + '.');
    else if (out.coi === 'on file') out.warnings.push('COI on file for ' + coName + ' — no expiry date saved (add it on the sub).');
    if (!w9ok(r)) out.problems.push('No W-9 on file for ' + coName + '.');""")

    rep("""  return { rec: rec, name: rec ? s(rec.name || rec.company) || typed : typed, file: f };""",
        """  return { rec: rec, name: rec ? s(rec.company || rec.companyName || rec.name) || typed : typed, file: f };   /* patch PAYOVER: the company, not the contact person on the record */""")

    # ── E. the module ──────────────────────────────────────────────────────────────────────────────────────────────────────
    rep("""<script id="gc-patch-mailfix">""", MODULE + """<script id="gc-patch-mailfix">""")

    for old, new in edits:
        if src.count(old) != 1:
            raise SystemExit('PAYOVER: a match moved: ' + old[:100])
        src = src.replace(old, new)
    open(PATH, 'w', encoding='utf-8').write(src)
    print('patched: %d edits' % len(edits))
    return 0


JM_CITY = r"""  /* patch PAYOVER 2 (owner 12/11, bill "214 Lakeview rd Somerville tn 38068": "those jobs are for ceilings somerville"): the invoice's
     city in a job's NAME or address (completed jobs too) — a likely job for a person to pick, never certain; skipped when more than
     3 jobs share the city (too common to mean anything) */
  var cityC = {};
  st.forEach(function(a){
    var c = nk(a.city); if (c.length < 4 || cityC[c]) return; cityC[c] = 1;
    var re = new RegExp('(^| )' + c + '( |$)');
    var hits = J.filter(function(p){ return !st.some(function(b, i){ return addrHits[i].indexOf(p) >= 0; }) && (re.test(nk(p.name)) || re.test(nk([p.address, p.jobAddress, p.siteAddress, p.city, p.jobCity].join(' ')))); });
    if (hits.length > 3) return;
    hits.forEach(function(p){ var inName = re.test(nk(p.name)); addCand(cands, p, inName ? 35 : 32, 'the city ' + title(a.city) + ' is in the job ' + (inName ? 'name' : 'address') + (DONE.test(s(p.status)) ? ' (completed job)' : '')); });
  });
  cands.sort(function(a, b){ return b.score - a.score; });
"""

PICKM = r"""function pickMatches(q){
  q = low(q);
  return projects().filter(function(p){ return p && !/lost|void|archiv/i.test(s(p.status)); }).filter(function(p){
    if (!q) return true; return low([p.autoPO, p.po, p.name, p.address, p.jobAddress, p.client, p.customer].join(' ')).indexOf(q) > -1;
  }).slice(0, 30);
}
function pickList(q){ var l = pickMatches(q); return l.length ? l.map(function(p){ return '<button type="button" class="apx-jpo" data-apx-jpp="' + esc(p.id) + '">' + esc(jobLabel(p).slice(0, 90)) + '</button>'; }).join('') : '<div class="apx-jpn">No job matches.</div>'; }
"""

OPEN_JS = r"""/* the picker */
/* patch PAYOVER (owner 12/11): the Sub is preselected only on a confident match (W._gcPayOver.subPick: the sender's / the invoice's
   e-mail, the e-mail domain, the company name) — never the first sub or a sub with no id; otherwise "— pick the sub —" + "＋ Add <vendor>
   as a new sub". Book is refused until a sub is picked. 📅 Pay date (Admin / Office), Change type, best-guess jobs, the job's address. */
function open(id){
  var x = S.list.filter(function(y){ return s(y.id) === s(id); })[0]; if (!x) return;
  var si = x.si || {}, r = si.read || {}, f = arr(x.files)[0] || {}, k = S.held[x.id] || si.route, PO = W._gcPayOver || null;
  var top = arr(si.top).filter(function(j){ return proj(j.pid); });
  try { if (PO) top = top.concat(PO.guessJobs(r.jobAddress, top, x)); } catch (e) {}
  var old0 = D.querySelector('.gc-si-ov'); if (old0) old0.remove();
  var ov = D.createElement('div'); ov.className = 'gc-si-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gc-linked', '1');
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.6);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;font-family:inherit';
  /* every job, completed ones too (marked, after the active ones) — a sub often bills after the job is done (owner 12/11 "Somerville ceilings") */
  var jdone = function(p){ return /^(complete|completed|closed|paid|warranty)$/i.test(s(p.status)); };
  var others = projects().filter(function(p){ return !/^(lost|dead|cancel+ed|archived|declined|rejected|void|merged)$/i.test(s(p.status)); })
    .sort(function(a, b){ return (jdone(a) ? 1 : 0) - (jdone(b) ? 1 : 0) || s(a.name).localeCompare(s(b.name)); });
  var subs = arr(crm().subs).filter(function(z){ return z.name && s(z.id); });   /* a sub with no id cannot be picked (it matched an empty pick) */
  var subPick = PO ? PO.subPick(x, subs) : (num(si.sub && si.sub.conf) >= 80 ? s(si.sub && si.sub.id) : '');
  var un = PO ? PO.unEnt : function(v){ return s(v); };
  var vendorName = r.vendorUnknown ? '' : un(r.vendor || x.fromName || x.from);
  var newName = vendorName && !/@/.test(vendorName) && !(PO && PO.isOurs(vendorName)) ? vendorName : '';
  var fromMail = PO ? PO.outsideMail(x) : '';
  var edit = !!(PO && PO.canSet());
  var radio = function(j, i){
    var g = j.guess === true, chk = !g && i === 0;
    return '<label style="display:block;border:1px solid ' + (g ? '#fcd34d' : '#e2e8f0') + ';border-radius:8px;padding:7px;margin:4px 0;font-size:13px' + (g ? ';background:#fffbeb' : '') + '"><input type="radio" name="gcsi-j" value="' + esc(j.pid) + '"' + (chk ? ' checked' : '') + '> ' +
      (g ? 'Best guess: <b>' + esc(j.name) + '</b>' + (j.noAddr ? ' (job has no address on file)' : ' · ' + esc(j.address)) + ' <span style="color:#92400e">— a suggestion, pick it to use it</span>'
         : '<b>' + esc(j.name) + '</b> · ' + esc(j.address) + ' <span style="color:#64748b">(' + esc(j.conf) + '% — ' + esc(j.why) + ')</span>') + '</label>';
  };
  ov.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;width:min(560px,100%);padding:18px;margin-top:20px" data-gcsi-card="' + esc(x.id) + '">' +
    '<div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:16px">' + esc(TITLES[k] || TITLES.match) + '</b><button type="button" data-si="x" aria-label="Close" style="border:none;background:none;font-size:18px;cursor:pointer">✕</button></div>' +
    '<div style="font-size:12.5px;color:#475569;margin:4px 0 10px">From ' + esc(x.fromName || x.from) + (x.forwardedBy ? ' (forwarded by ' + esc(x.forwardedBy) + ')' : '') + ' · ' + esc(s(x.at).slice(0, 10)) + ' · ' + esc(x.subject) + '</div>' +
    (si.why ? '<div style="background:#fef3c7;border-radius:8px;padding:8px;font-size:13px;margin-bottom:8px">Why it waits: ' + esc(si.why) + '</div>' : '') +
    '<div style="font-size:13px;line-height:1.6">' + (r.vendorUnknown ? 'Vendor: <b style="color:#b45309">vendor unknown — pick</b> <span style="color:#64748b">(GrayCo is the Bill To / Ship To on it)</span><br>' : r.vendor ? 'Vendor: <b>' + esc(un(r.vendor)) + '</b><br>' : '') + (r.invoiceNumber ? 'Invoice #: ' + esc(r.invoiceNumber) + '<br>' : '') + (r.jobAddress ? 'Job address on it: ' + esc(r.jobAddress) + '<br>' : '') + (r.dueDate ? 'Due: ' + esc(r.dueDate) + '<br>' : '') +
      (PO ? '' : (si.payDate ? 'Pays: ' + esc(si.payDate) + ' (' + esc(si.payRule) + ')<br>' : '')) + '</div>' +
    (PO ? PO.cardHtml(x) : '') +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' + (f.ref ? '<button type="button" data-si="file" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer">📄 Open the invoice</button>' : '') +
      arr(si.links).map(function(l){ return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener" style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:8px;text-decoration:none;color:#1d4ed8">🔗 Open the link</a>'; }).join('') + '</div>' +
    (edit ? '<label style="display:block;font-size:13px;margin-top:6px">Type<select data-si="type" style="display:block;width:100%;padding:8px;margin-top:3px"><option value="sub" selected>Sub invoice</option><option value="supplier">Supplier invoice (materials)</option></select></label>' : '') +
    (top.length ? '<div style="font-weight:700;font-size:13px;margin-top:6px">Best matches</div>' + top.map(radio).join('') : '') +
    '<label style="display:block;font-size:13px;margin-top:6px">Or another job<input type="search" data-jm-find="si" placeholder="🔎 Search every job — name, PO, address, city" autocomplete="off" style="display:block;width:100%;padding:8px;margin-top:3px;box-sizing:border-box"><select data-si="job" data-jm-list="si" style="display:block;width:100%;padding:8px;margin-top:3px"><option value="">—</option>' + others.map(function(p){ return '<option value="' + esc(p.id) + '" data-q="' + esc(PO ? PO.jobHay(p) : s(p.name).toLowerCase()) + '">' + esc((p.autoPO ? p.autoPO + ' · ' : '') + s(p.name) + (jdone(p) ? ' (completed)' : '') + (p.address ? ' · ' + s(p.address) : '')) + '</option>'; }).join('') + '</select></label>' +
    (r.jobAddress ? '<label data-si="addrrow" style="display:none;font-size:13px;margin-top:6px;background:#f0fdf4;border-radius:8px;padding:7px"><input type="checkbox" data-si="addr" checked> Save <b>' + esc(r.jobAddress) + '</b> as this job\'s address <span style="color:#64748b">(the job has none on file)</span></label>' : '') +
    '<label style="display:block;font-size:13px;margin-top:6px">Sub<select data-si="sub" style="display:block;width:100%;padding:8px;margin-top:3px"><option value=""' + (subPick ? '' : ' selected') + '>— pick the sub —</option>' +
      (newName ? '<option value="__new">＋ Add ' + esc(newName) + ' as a new sub</option>' : '<option value="__new">＋ Add a new sub</option>') +
      subs.map(function(z){ return '<option value="' + esc(z.id) + '"' + (subPick && s(z.id) === subPick ? ' selected' : '') + '>' + esc(un(z.name)) + '</option>'; }).join('') + '</select></label>' +
    '<div data-si="newsub" style="display:none;border:1px solid #e2e8f0;border-radius:8px;padding:8px;margin-top:6px;font-size:12.5px">New sub (from the invoice — check it):' +
      '<input data-si="ns-name" placeholder="Company name" value="' + esc(newName) + '" style="display:block;width:100%;padding:7px;margin-top:4px">' +
      '<input data-si="ns-email" placeholder="E-mail" value="' + esc(fromMail || s(r.vendorEmail)) + '" style="display:block;width:100%;padding:7px;margin-top:4px">' +
      '<input data-si="ns-phone" placeholder="Phone" value="' + esc(s(r.vendorPhone)) + '" style="display:block;width:100%;padding:7px;margin-top:4px"></div>' +
    '<label style="display:block;font-size:13px;margin-top:6px">Amount to pay<input data-si="amt" inputmode="decimal" value="' + esc(r.total ? r2(r.total).toFixed(2) : '') + '" style="display:block;width:100%;padding:8px;margin-top:3px"></label>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button type="button" data-si="ok" style="flex:1;padding:10px;border:none;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;cursor:pointer">' + (k === 'dup' ? 'It is new — book it' : 'Book it on this job') + '</button>' +
    '<button type="button" data-si="no" style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;background:#fff;cursor:pointer">' + (k === 'dup' ? 'Duplicate — set aside' : 'Not a sub invoice') + '</button></div><div data-si="msg" style="font-size:12.5px;margin-top:6px"></div></div>';
  D.body.appendChild(ov);
  function q(n){ return ov.querySelector('[data-si="' + n + '"]'); }
  function pickedPid(){ var radio = ov.querySelector('input[name="gcsi-j"]:checked'); return s(q('job').value) || (radio ? radio.value : ''); }
  function sync(){
    var row = q('addrrow'); if (row) { var p = proj(pickedPid()); row.style.display = p && PO && PO.noAddress(p) ? 'block' : 'none'; }
    var ns = q('newsub'); if (ns) ns.style.display = s(q('sub').value) === '__new' ? 'block' : 'none';
  }
  sync();
  ov.addEventListener('change', function(ev){
    var t = ev.target; if (!t) return;
    if (t.getAttribute && t.getAttribute('data-si') === 'type' && t.value === 'supplier' && PO) {
      if (PO.setType(x.id, 'supplier', x)) ov.innerHTML = '<div style="background:#fff;border-radius:12px;padding:18px;margin-top:20px;color:#15803d;font-weight:700">✓ Now a Supplier invoice — it waits in 📥 Needs a job and is booked as a materials cost (the materials approval). <button type="button" data-si="x" style="margin-left:8px">Close</button></div>';
      return;
    }
    sync();
  });
  ov.addEventListener('click', function(ev){
    var t = ev.target; var b = t && t.closest ? t.closest('[data-si]') : null; var a = b ? b.getAttribute('data-si') : '';
    if (t === ov || a === 'x') { ov.remove(); return; }
    if (a === 'file') { try { if (W._gcOpenRef) W._gcOpenRef(f.ref, f.name); } catch (e) {} return; }
    if (a === 'undoaddr') { try { if (ov.__undoAddr) ov.__undoAddr(); } catch (e) {} b.outerHTML = '<span style="color:#475569">address put back</span>'; return; }
    if (a === 'no') { dismiss(x.id, k === 'dup' ? 'duplicate' : 'not a sub invoice'); ov.remove(); return; }
    if (a === 'ok') {
      var pid = pickedPid(), amt = num(q('amt').value), sid = s(q('sub').value), subName = '';
      if (!pid) { q('msg').textContent = 'Pick the job first.'; return; }
      if (!(amt > 0)) { q('msg').textContent = 'Type the amount first.'; return; }
      if (!sid) { q('msg').textContent = 'Pick the sub first' + (newName ? ' — or ＋ Add ' + newName + ' as a new sub.' : '.'); q('sub').focus(); return; }
      if (sid === '__new') {
        var ns = PO ? PO.addSub({ name: s(q('ns-name').value), email: s(q('ns-email').value), phone: s(q('ns-phone').value), rec: x }) : null;
        if (!ns) { q('msg').textContent = 'Type the new sub\'s company name first.'; return; }
        sid = ns.id; subName = ns.name;
      }
      var po = PO ? PO.cardState(x.id) : null;
      var inv = place(x.id, { pid: pid, subId: sid, sub: subName, amt: amt, payOver: po });
      if (!inv) { q('msg').textContent = 'The CRM is still loading — try again in a moment.'; return; }
      var ab = q('addr'), undo = null;
      if (ab && ab.checked && q('addrrow').style.display !== 'none' && PO) undo = PO.saveJobAddress(pid, r.jobAddress);
      ov.__undoAddr = undo;
      ov.innerHTML = '<div style="background:#fff;border-radius:12px;padding:18px;margin-top:20px;color:#15803d;font-weight:700">✓ Booked on ' + esc((proj(pid) || {}).name) + ' — ' + money(inv.amt) + ', pays ' + esc(inv.payDateOverride || inv.payDate) + ' after approval.' +
        (inv.payOver ? '<div style="font-weight:600;color:#1f2937;margin-top:4px">📌 Pay date set by ' + esc(inv.payOverBy) + (inv.payOverWhy ? ' — ' + esc(inv.payOverWhy) : '') + '</div>' : '') +
        (undo ? '<div style="font-weight:600;color:#1f2937;margin-top:4px">📍 ' + esc(r.jobAddress) + ' saved as the job\'s address. <button type="button" data-si="undoaddr">Undo</button></div>' : '') +
        ' <button type="button" data-si="x" style="margin-left:8px">Close</button></div>';
      try { if (PO) PO.cardClear(x.id); } catch (e) {}
    }
  });
}

"""

MODULE = r"""<script id="gc-patch-payover">
/* __GC_PATCH_PAYOVER__ — 📅 PAY DATE BY HAND, THE SUB PICK, THE INVOICE TYPE (owner 12/11: "sometimes we get an invoice and we pay the
   Friday. It says wait till 12/18 but we can pay tomorrow. Make exceptions here.")
   • The sub pay rule is unchanged. An Admin / the Office sets a pay date on ONE sub invoice — on the 🧾 Match this sub invoice card (before
     it is booked), on its ✅ Approvals card, or in ▥ Invoices: This Friday · Next Friday (when that is not the rule date) · Pick a date, and
     an optional reason. It is the invoice's payDateOverride — the pay list (_gcChecksDue), the cash forecast / A-P and the check drafted on
     approval follow it. Who / when / why are kept (payOverBy / payOverAt / payOverWhy, and every change in payOverLog — never deleted):
     "📌 Pay date set by <title> — <reason>"; ↺ Back to the rule puts the rule date back. Nothing is paid by itself: approval as before.
   • The 🧾 card's Sub is preselected only on a confident match; else "— pick the sub —" / "＋ Add <vendor> as a new sub".
   • Change type: Sub invoice ↔ Supplier invoice (saved on the stored e-mail by bid-inbox op "type"; a supplier's bill → 📥 Needs a job).
   • A job with no address: "Save <address> as this job's address" (the person-edit stamp _fe.address; Undo).
   API: window._gcPayOver = { canSet, set, reset, effective, ruleOf, thisFriday, nextFriday, subPick, addSub, setType, saveJobAddress, … } */
(function(){
'use strict';
if (window.__GC_PATCH_PAYOVER__) return; window.__GC_PATCH_PAYOVER__ = true;
var W = window, D = document;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function unEnt(v){ return s(v).replace(/&(amp|#38|#x26);/gi, '&').replace(/&(quot|#34);/gi, '"').replace(/&(#39|#x27|apos);/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>'); }
function nowIso(){ return new Date().toISOString(); }
function crm(){ return W._crm || {}; }
function invs(){ return arr(crm().invoices || crm().invs); }
function invRaw(id){ return invs().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function ymd(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function day(v){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} var e2 = ''; try { e2 = low(localStorage.getItem('grayco_user')); } catch (x) {} return arr(crm().users).filter(function(u){ return e2 && (low(u.email) === e2 || low(u.name) === e2); })[0] || {}; }
/* Admin (or the owner) and the Office only */
function canSet(){ var u = me(); return /^admin/i.test(s(u.role)) || low(u.payType) === 'owner' || /^office/i.test(s(u.role)) || /^office/i.test(s(u.profile)); }
function title(){ var u = me(); return s(u.title || u.jobTitle || u.role) || s(u.name) || 'the office'; }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0]; }
function thisFriday(now){ var d = now ? new Date(now) : new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7)); return ymd(d); }
function nextFriday(now){ var d = new Date(thisFriday(now) + 'T12:00:00'); d.setDate(d.getDate() + 7); return ymd(d); }

/* ── the invoice's dates ──────────────────────────────────────────────────── */
var LOCAL = {};   /* the change just made here, until the CRM's list has it (the screen never shows the old date) */
function invOf(id){ var b = invRaw(id), l = LOCAL[s(id)]; if (!b) return null; return l && s(b.payOverStamp) !== l.payOverStamp ? Object.assign({}, b, l) : b; }
function over(iv){ return !!(iv && iv.payOver === true && day(iv.payDateOverride)); }
function calc(iv){
  var c = Object.assign({}, iv, { payDateOverride: '', payAsap: false }), d = '';
  try { d = W._gcSubPayDate ? s(W._gcSubPayDate(c)) : ''; } catch (e) {}
  return day(d) || (W._gcPayDateFor ? day(W._gcPayDateFor(iv.recvDate || iv.date).payDate) : '');
}
/* the date the invoice would be paid without the hand-set one: its own (later) terms, else the rule date it was given */
function ruleOf(iv){
  if (!iv) return '';
  if (over(iv)) return day(iv.payOverWas) || day(iv.payOverRule) || day(iv.payDateAuto) || calc(iv);
  return day(iv.payDateOverride) || day(iv.payDate) || day(iv.payDateAuto) || calc(iv);
}
/* the date it is paid — as the pay list reads it (_gcChecksDue: override, then its pay date, then the rule) */
function effective(iv){ if (!iv) return ''; return day(iv.payDateOverride) || day(iv.payDate) || calc(iv); }

/* the check already drafted for this invoice (still "entered") follows the date */
function checkDate(invId, d){
  var q = []; try { q = JSON.parse(localStorage.getItem('gc_check_queue') || '[]'); } catch (e) { return; }
  if (!Array.isArray(q)) return; var ch = false;
  q.forEach(function(c){ if (c && s(c.subInvId) === s(invId) && c.status === 'entered' && c.payDate !== d) { c.payDate = d; c.checkDate = d; c.payDateBy = 'PAYOVER'; ch = true; } });
  if (ch) try { localStorage.setItem('gc_check_queue', JSON.stringify(q)); } catch (e) {}
}
function write(invId, fn){
  if (typeof W._setInvoices !== 'function') return null;
  var b = invRaw(invId); if (!b) return null;
  var patch = fn(invOf(invId) || b); if (!patch) return null;
  patch.payOverStamp = nowIso() + '-' + Math.random().toString(36).slice(2, 6);
  patch.updatedAt = nowIso();
  LOCAL[s(invId)] = patch;
  W._setInvoices(function(prev){
    var next = (Array.isArray(prev) ? prev : []).map(function(p){ return p && s(p.id) === s(invId) ? Object.assign({}, p, patch) : p; });
    try { if (W.idbSet) W.idbSet('invs', next); } catch (e) {}
    try { if (W._supaUpsert) W._supaUpsert('invs', next); } catch (e) {}
    return next;
  });
  checkDate(invId, day(patch.payDateOverride) || day(patch.payDate));
  try { if (W._gcRefreshCheckRun) W._gcRefreshCheckRun(); } catch (e) {}
  return patch;
}
function logOf(iv, e){ return arr(iv.payOverLog).concat([e]).slice(-30); }
/* set ONE invoice's pay date (Admin / Office). Approval is untouched: it is still required. */
function set(invId, date, why){
  if (!canSet()) return { ok: false, why: 'Only an Admin or the Office can change a pay date.' };
  var d = day(date); if (!d) return { ok: false, why: 'Pick a date.' };
  var t = title(), at = nowIso(), w = s(why).slice(0, 200);
  var p = write(invId, function(iv){
    var was = iv.payOver === true ? s(iv.payOverWas) : s(iv.payDateOverride);
    return { payOver: true, payDateOverride: d, payDate: d, payOverWas: was, payOverRule: over(iv) ? s(iv.payOverRule) : ruleOf(iv), payOverBy: t, payOverName: myName(), payOverAt: at, payOverWhy: w,
      payDateRule: '📌 set by ' + t + (w ? ' — ' + w : ''), payOverLog: logOf(iv, { date: d, by: t, name: myName(), at: at, why: w, rule: ruleOf(iv) }) };
  });
  return p ? { ok: true, date: d } : { ok: false, why: 'The CRM is still loading — try again in a moment.' };
}
function reset(invId){
  if (!canSet()) return { ok: false, why: 'Only an Admin or the Office can change a pay date.' };
  var p = write(invId, function(iv){
    var was = s(iv.payOverWas), rule = ruleOf(iv);
    return { payOver: false, payDateOverride: was, payDate: was || rule, payOverWas: '', payOverBy: '', payOverAt: '', payOverWhy: '', payOverName: '',
      payDateRule: was ? 'the invoice\'s own terms' : 'on the Wednesday rule', payOverLog: logOf(iv, { reset: true, date: was || rule, by: title(), name: myName(), at: nowIso() }) };
  });
  return p ? { ok: true } : { ok: false, why: 'The CRM is still loading — try again in a moment.' };
}
/* a new invoice booked from the 🧾 card with a date picked there */
function stampNew(inv, o){
  if (!o || !day(o.date)) return inv;
  var rule = day(inv.payDateOverride) || day(inv.payDate);
  inv.payOverWas = s(inv.payDateOverride); inv.payOver = true; inv.payDateAuto = inv.payDateAuto || rule; inv.payDateOverride = day(o.date); inv.payDate = day(o.date); inv.payOverRule = rule;
  inv.payOverBy = s(o.by); inv.payOverName = s(o.name); inv.payOverAt = s(o.at) || nowIso(); inv.payOverWhy = s(o.why);
  inv.payDateRule = '📌 set by ' + s(o.by) + (o.why ? ' — ' + s(o.why) : ''); inv.payOverLog = [{ date: inv.payDateOverride, by: s(o.by), name: s(o.name), at: inv.payOverAt, why: s(o.why), rule: rule }];
  return inv;
}

/* ── the control (one HTML for the 🧾 card, ✅ Approvals and ▥ Invoices) ────────────────────────────────────── */
var OPEN = {}, CARD = {};
function css(){
  if (D.getElementById('gcpo-css')) return;
  var st = D.createElement('style'); st.id = 'gcpo-css';
  st.textContent = '.gcpo{font-size:13px;line-height:1.5;color:#1f2937;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 9px;margin:6px 0}' +
    '.gcpo b{font-weight:700}.gcpo .gcpo-m{color:#64748b;font-size:12px}.gcpo .gcpo-pin{background:#fef9c3;border-radius:6px;padding:3px 7px;margin-top:4px;font-size:12.5px}' +
    '.gcpo button{font:inherit;font-size:12.5px;padding:4px 9px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#1f2937;cursor:pointer;margin:3px 4px 0 0}' +
    '.gcpo button.on{background:#0f766e;border-color:#0f766e;color:#fff}.gcpo input{font:inherit;font-size:12.5px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:7px;margin:3px 4px 0 0;max-width:100%}' +
    '.gcpo .gcpo-ctl{margin-top:4px;display:flex;flex-wrap:wrap;align-items:center}.gcpo .gcpo-msg{color:#b91c1c;font-size:12px}.gcpo-cellbox{min-width:150px}';
  (D.head || D.documentElement).appendChild(st);
}
function box(key, o){
  css();
  var tf = thisFriday(), nf = nextFriday(), cur = o.date, isOver = !!o.over;
  var h = '<div class="gcpo' + (o.cell ? ' gcpo-cellbox' : '') + '" data-gcpo-box="' + esc(key) + '">' +
    '<div>Pays: <b data-gcpo-date>' + esc(cur || '—') + '</b>' + (isOver ? '' : (o.ruleText ? ' <span class="gcpo-m">(' + esc(o.ruleText) + ')</span>' : '')) + '</div>' +
    (isOver ? '<div class="gcpo-pin">📌 Pay date set by ' + esc(o.by) + (o.why ? ' — ' + esc(o.why) : '') + (o.rule ? ' <span class="gcpo-m">· the rule: ' + esc(o.rule) + '</span>' : '') + '</div>' : '');
  if (!o.edit) return h + '</div>';
  if (isOver) h += '<button type="button" data-gcpo="reset" data-k="' + esc(key) + '">↺ Back to the rule' + (o.rule ? ' (' + esc(o.rule) + ')' : '') + '</button>';
  var open = o.cell ? !!OPEN[key] : (o.card || !!OPEN[key]);
  if (!open) return h + '<button type="button" data-gcpo="toggle" data-k="' + esc(key) + '">📅 Pay date</button></div>';
  h += '<div class="gcpo-ctl"><span style="margin-right:4px">Pay date:</span>' +
    '<button type="button" data-gcpo="fri" data-k="' + esc(key) + '" data-d="' + tf + '"' + (cur === tf && isOver ? ' class="on"' : '') + '>This Friday (' + tf + ')</button>' +
    (nf !== o.rule ? '<button type="button" data-gcpo="fri" data-k="' + esc(key) + '" data-d="' + nf + '"' + (cur === nf && isOver ? ' class="on"' : '') + '>Next Friday (' + nf + ')</button>' : '') +
    '<label style="font-size:12.5px">Pick a date <input type="date" data-gcpo="pick" data-k="' + esc(key) + '" value="' + esc(isOver ? cur : '') + '"></label>' +
    '<input data-gcpo="why" data-k="' + esc(key) + '" placeholder="Reason (optional)" value="' + esc(o.whyDraft || '') + '" style="flex:1;min-width:140px">' +
    '</div><div class="gcpo-m">The rule date stays the default. Approval is still required — nothing is paid by itself.</div><div class="gcpo-msg" data-gcpo-msg="' + esc(key) + '"></div></div>';
  return h;
}
/* ▥ Invoices / ✅ Approvals: a stored sub invoice */
function invBox(id, cell, ivObj){
  var iv = invOf(id) || (ivObj && s(ivObj.id) === s(id) ? ivObj : null); if (!iv || !/sub/i.test(s(iv.type))) return '';
  var paid = /^(paid|written|void|rejected|deleted)$/i.test(s(iv.status));
  var rule = ruleOf(iv);
  return box('inv:' + s(id), { date: effective(iv), rule: rule, ruleText: s(iv.payDateRule) && !/^📌/.test(s(iv.payDateRule)) ? s(iv.payDateRule) : 'the sub pay rule', over: over(iv), by: s(iv.payOverBy), why: s(iv.payOverWhy), edit: canSet() && !paid, cell: !!cell });
}
W._gcPayOverRow = function(r){ try { if (!r || r.src !== 'sub') return ''; return invBox(r.id, false); } catch (e) { return ''; } };
W._gcPayOverCell = function(iv){ try { if (!iv || !/sub/i.test(s(iv.type))) return ''; return invBox(iv.id, true, iv); } catch (e) { return ''; } };
/* the 🧾 card (not booked yet): the date picked here goes on the invoice when it is booked */
function cardHtml(x){
  var si = (x && x.si) || {}, st = CARD[s(x.id)];
  var rule = day(si.payDate) || day(si.ruleDate);
  return box('card:' + s(x.id), { date: st ? st.date : rule, rule: rule, ruleText: s(si.payRule) || 'the sub pay rule', over: !!st, by: st && st.by, why: st && st.why, whyDraft: st && st.why, edit: canSet(), card: true });
}
function cardState(id){ var st = CARD[s(id)]; return st ? Object.assign({}, st) : null; }
function cardClear(id){ delete CARD[s(id)]; }
function rerender(key){
  Array.prototype.forEach.call(D.querySelectorAll('[data-gcpo-box]'), function(el){
    if (el.getAttribute('data-gcpo-box') !== key) return;
    var h = '';
    if (/^card:/.test(key)) { var id = key.slice(5), x = (W._gcSubInv && W._gcSubInv.state ? arr(W._gcSubInv.state().list) : []).filter(function(y){ return s(y.id) === id; })[0]; h = x ? cardHtml(x) : ''; }
    else h = invBox(key.slice(4), el.classList.contains('gcpo-cellbox'));
    if (h) el.outerHTML = h;
  });
}
function apply(key, date, why){
  if (!canSet()) return 'Only an Admin or the Office can change a pay date.';
  if (/^card:/.test(key)) { CARD[key.slice(5)] = { date: day(date), why: s(why).slice(0, 200), by: title(), name: myName(), at: nowIso() }; rerender(key); return ''; }
  var r = set(key.slice(4), date, why); if (!r.ok) return r.why; OPEN[key] = false; rerender(key); return '';
}
function whyOf(key){ var el = null; Array.prototype.forEach.call(D.querySelectorAll('[data-gcpo="why"]'), function(x){ if (x.getAttribute('data-k') === key) el = x; }); return el ? el.value : ''; }
function say(key, t){ Array.prototype.forEach.call(D.querySelectorAll('[data-gcpo-msg]'), function(x){ if (x.getAttribute('data-gcpo-msg') === key) x.textContent = t; }); }
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcpo]') : null; if (!b) return;
  var a = b.getAttribute('data-gcpo'), key = s(b.getAttribute('data-k'));
  if (a === 'why' || a === 'pick') { ev.stopPropagation(); return; }
  ev.preventDefault(); ev.stopPropagation();
  if (a === 'toggle') { OPEN[key] = !OPEN[key]; rerender(key); return; }
  if (a === 'fri') { var m = apply(key, b.getAttribute('data-d'), whyOf(key)); if (m) say(key, m); return; }
  if (a === 'reset') {
    if (/^card:/.test(key)) { delete CARD[key.slice(5)]; rerender(key); return; }
    var r = reset(key.slice(4)); if (!r.ok) say(key, r.why); else rerender(key); return;
  }
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || t.getAttribute('data-gcpo') !== 'pick') return;
  ev.stopPropagation();
  var key = s(t.getAttribute('data-k')); if (!day(t.value)) return;
  var m = apply(key, t.value, whyOf(key)); if (m) say(key, m);
}, true);
/* the old typed-date editor (Money Out "date", the check run) opens this control instead */
W._gcSetPayDate = function(invId){
  var iv = invOf(invId); if (!iv) return;
  var old = D.querySelector('.gcpo-ov'); if (old) old.remove();
  OPEN['inv:' + s(invId)] = true;
  var ov = D.createElement('div'); ov.className = 'gcpo-ov'; ov.setAttribute('data-gc-keep', '1');
  ov.style.cssText = 'position:fixed;inset:0;z-index:2147483300;background:rgba(17,24,39,.55);display:flex;align-items:center;justify-content:center;padding:16px';
  ov.innerHTML = '<div style="background:#fff;color:#1f2937;border-radius:12px;width:min(480px,100%);padding:16px;font-size:14px"><div style="display:flex;justify-content:space-between"><b>📅 Pay date — ' + esc(unEnt(iv.sub) || 'sub invoice') + '</b><button type="button" data-gcpo-x style="border:none;background:none;font-size:18px;cursor:pointer">✕</button></div>' + invBox(invId, false) + '</div>';
  ov.addEventListener('click', function(e){ if (e.target === ov || (e.target.closest && e.target.closest('[data-gcpo-x]'))) ov.remove(); });
  D.body.appendChild(ov);
};

/* ── the check drafted on approval carries the pay date ───────────────────── */
function hookDraft(){
  var d = W._gcDraftCheck; if (typeof d !== 'function' || d.__gcPayOver) return;
  var w = function(check){
    try {
      if (check && check.isSub && s(check.subInvId) && !check.payDate) {
        var iv = invOf(check.subInvId);
        if (iv) { var pd = effective(iv); if (pd) { check = Object.assign({}, check, { payDate: pd, checkDate: pd }); if (over(iv)) { check.payDateBy = s(iv.payOverBy); check.payDateWhy = s(iv.payOverWhy); } } }
      }
    } catch (e) {}
    return d.call(this, check);
  };
  try { Object.keys(d).forEach(function(k){ if (!(k in w)) w[k] = d[k]; }); } catch (e) {}
  w.__gcPayOver = true; W._gcDraftCheck = w;
}

/* ── the 🧾 card's sub: a confident match only ───────────────────────────── */
var FREE = /@(gmail|yahoo|hotmail|outlook|live|aol|icloud|me|msn|comcast|att|bellsouth|sbcglobal|protonmail)\./i;
function staff(e){ return /@([a-z0-9-]+\.)*grayco-cs\.com$/i.test(s(e)); }
function normName(v){ return low(unEnt(v)).replace(/&/g, ' and ').replace(/\b(llc|inc|co|corp|company|ltd|l\.l\.c|the)\b\.?/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function mailList(v){ return (Array.isArray(v) ? v : [v]).map(function(e){ return e && typeof e === 'object' ? e.email : e; }).filter(function(e){ return typeof e === 'string'; }); }
function emailsOf(x){
  var raw = [x.email, x.contactEmail, x.billingEmail, x.apEmail, x.email2, x.altEmail, x.repEmail, x.officeEmail, x.accountingEmail, x.invoiceEmail]
    .concat(mailList(x.emails), mailList(x.altEmails), mailList(x.contacts), mailList(x.team), mailList(x.people));
  var out = []; raw.forEach(function(e){ s(e).split(/[;,\s]+/).forEach(function(one){ var v = low(one).replace(/^mailto:/, ''); if (/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(v) && out.indexOf(v) < 0) out.push(v); }); });
  return out;
}
function isOurs(v){ return /\bgray\s*co\b/i.test(s(v)) || staff(v); }
function outsideMail(x){ var si = (x && x.si) || {}; return [si.fromEmail, x && x.from].map(low).filter(function(e){ return /@/.test(e) && !staff(e); })[0] || ''; }
function subPick(x, subs){
  var si = (x && x.si) || {}, r = si.read || {}, sb = si.sub || {};
  subs = arr(subs).filter(function(z){ return s(z.id) && z.deleted !== true && z.archived !== true; });
  var one = function(l){ var ids = []; l.forEach(function(z){ if (ids.indexOf(s(z.id)) < 0) ids.push(s(z.id)); }); return ids.length === 1 ? ids[0] : ''; };
  var mails = [si.fromEmail, x && x.from, r.vendorEmail].map(low).filter(function(e, i, a){ return /@/.test(e) && !staff(e) && a.indexOf(e) === i; });
  /* 1. the sender's e-mail / the e-mail on the invoice is on a sub's record */
  var byMail = subs.filter(function(z){ var em = emailsOf(z); return mails.some(function(m){ return em.indexOf(m) >= 0; }); });
  if (byMail.length) return one(byMail);
  /* 2. the company's own e-mail domain (never gmail / yahoo …) */
  var doms = mails.filter(function(m){ return !FREE.test(m); }).map(function(m){ return m.split('@')[1]; });
  var byDom = doms.length ? subs.filter(function(z){ return emailsOf(z).some(function(e){ return doms.indexOf(e.split('@')[1]) >= 0; }); }) : [];
  if (byDom.length) return one(byDom);
  /* 3. the company name on the invoice, the same once "&" / "LLC" / punctuation are set aside */
  var v = normName(r.vendor);
  var byName = v && !r.vendorUnknown && !isOurs(r.vendor) ? subs.filter(function(z){ return [z.company, z.companyName, z.name].some(function(n){ return normName(n) === v; }); }) : [];
  if (byName.length) return one(byName);
  /* 4. the server's own match, only when it was sure of it */
  if (s(sb.id) && num(sb.conf) >= 80 && subs.some(function(z){ return s(z.id) === s(sb.id); })) return s(sb.id);
  return '';
}
/* ＋ Add <vendor> as a new sub (from the invoice) */
function addSub(o){
  var name = s(o && o.name); if (!name || isOurs(name)) return null;
  if (typeof W._setSubs !== 'function') return null;
  var have = arr(crm().subs).filter(function(z){ return normName(z.company || z.name) === normName(name) && s(z.id); })[0];
  if (have) return { id: s(have.id), name: s(have.name) };
  var id = 'SUB' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var email = low(o.email), rec = o.rec || {};
  var sub = { id: id, name: name, company: name, email: /@/.test(email) && !staff(email) ? email : '', phone: s(o.phone), isSub: true, status: 'active',
    source: 'invoice', addedFrom: 'invoice ' + s(rec.subject).slice(0, 80), addedBy: myName(), createdAt: nowIso(), updatedAt: nowIso() };
  try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('add a sub from an invoice'); } catch (e) {}
  W._setSubs(function(prev){ var l = Array.isArray(prev) ? prev : []; return l.some(function(z){ return z && s(z.id) === id; }) ? l : l.concat([sub]); });
  try { if (W._gcPushAll) (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ W._gcPushAll(); }, 900); } catch (e) {}
  return { id: id, name: name };
}

/* ── best-guess jobs (no address matched): the invoice's city / street word in a job's name ── */
var SKIP = /^(road|street|drive|lane|avenue|highway|suite|north|south|east|west|county|memphis|tennessee|arkansas|mississippi|cordova|germantown)$/;
var SUFX = /^(rd|road|st|street|dr|drive|ln|lane|ave|avenue|blvd|cv|cove|ct|court|cir|circle|pl|place|pkwy|hwy|highway|trl|trail|way|loop)$/;
function noAddress(p){ return !!p && !s(p.address) && !s(p.siteAddress) && !s(p.street); }
function jobDone(p){ return /^(complete|completed|closed|paid|warranty)$/i.test(s(p && p.status)); }
/* the words a job is found by (the job pickers' search): PO, name, address, city, customer */
function jobHay(p){ p = p || {}; var loc = p.location && typeof p.location === 'object' ? p.location.address : ''; return normName([p.autoPO, p.po, p.name, p.address, p.jobAddress, p.siteAddress, p.city, p.jobCity, loc, p.client, p.customer].join(' ')); }
/* best-guess jobs: the invoice's city in a job's NAME (45), in its address / city (42), a street word (40); completed jobs too, marked;
   active first on a tie; a tie shows every job in it (up to 3) — a suggestion only, never booked by itself */
function guessJobs(address, have, x){
  have = arr(have); var a = s(address); if (!a) return [];
  if (have.some(function(j){ return num(j.conf) >= 50 && !j.guess; })) return [];
  var parts = a.split(',').map(function(t){ return s(t); });
  var city = parts.length >= 2 ? normName(parts[parts.length >= 3 ? parts.length - 2 : 1]).replace(/ [a-z]{2}( \d{5})?$/, '') : '';
  if (!city) { var m = /\b(?:rd|road|st|street|dr|drive|ln|lane|ave|avenue|hwy|highway|blvd|ct|cove|cv|pkwy|way|pl)\.?\s+([a-z][a-z ]{2,30}?)\s+(?:[a-z]{2})\.?\s*\d{5}\b/i.exec(a); if (m) city = normName(m[1]); }
  var street = normName(parts[0]).split(' ').filter(function(w){ return w.length >= 4 && !/^\d/.test(w) && !SUFX.test(w) && !SKIP.test(w) && w !== city; });
  if (city.length < 4 || SKIP.test(city)) city = '';
  if (!city && !street.length) return [];
  var out = [];
  arr(crm().projects).forEach(function(p){
    if (p.deleted || /^(lost|dead|cancel+ed|archived|declined|rejected|void|merged)$/i.test(s(p.status)) || have.some(function(j){ return s(j.pid) === s(p.id); })) return;
    var nm = ' ' + normName(p.name) + ' ', loc = ' ' + jobHay(Object.assign({}, p, { name: '' })) + ' ', w = '', sc = 0;
    if (city && nm.indexOf(' ' + city + ' ') >= 0) { w = city; sc = 45; } else if (city && loc.indexOf(' ' + city + ' ') >= 0) { w = city; sc = 42; }
    else { w = street.filter(function(t){ return (nm + loc).indexOf(' ' + t + ' ') >= 0; })[0] || ''; sc = 40; }
    if (!w) return;
    var dn = jobDone(p), na = noAddress(p);
    out.push({ pid: s(p.id), name: s(p.name) + (dn ? ' (completed)' : ''), address: s(p.address), conf: sc, guess: true, noAddr: na, completed: dn, why: 'Best guess: ' + s(p.name) + (dn ? ' (completed)' : '') + (na ? ' (job has no address on file)' : '') + ' — "' + w + '" on the invoice' });
  });
  out.sort(function(a, b){ return b.conf - a.conf || (a.completed ? 1 : 0) - (b.completed ? 1 : 0); });
  return out.slice(0, 3);
}
/* "Save <address> as this job's address" — the normal job save, stamped as a person's edit (_fe.address); undo puts it back */
function saveJobAddress(pid, address){
  var a = s(address), p = arr(crm().projects).filter(function(x){ return s(x.id) === s(pid); })[0];
  if (!a || !p || !noAddress(p) || typeof W._setProjects !== 'function') return null;
  var who = myName();
  function put(v, was){
    var at = nowIso();
    try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow('job address from an invoice'); } catch (e) {}
    W._setProjects(function(prev){ return (Array.isArray(prev) ? prev : []).map(function(x){
      if (!x || s(x.id) !== s(pid)) return x;
      var fe = Object.assign({}, x._fe || {}); fe.address = { v: v, at: at, by: who, was: [was] };
      var log = arr(x.addressLog).concat([{ from: was, to: v, at: at, by: who, why: v ? 'from a sub invoice' : 'undo' }]);
      return Object.assign({}, x, { address: v, addressFrom: v ? 'invoice' : '', addressLog: log, _fe: fe, updatedAt: at, updatedBy: who, savedAt: at });
    }); });
    try { if (W._gcPushAll) (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ W._gcPushAll(); }, 900); } catch (e) {}
  }
  put(a, '');
  return function(){ put('', a); };
}

/* ── Change type: Sub invoice ↔ Supplier invoice — saved on the stored record by the server (bid-inbox ?moneymail op "type") ── */
var TYPES = { m: {} };   /* this session's changes, until the next read of the list has them */
function typed(list){
  var m = TYPES.m;
  return arr(list).map(function(x){ var t = m[s(x.id)]; if (!t || !x.si || x.si.payee === t.payee) return x; return Object.assign({}, x, { si: Object.assign({}, x.si, { payee: t.payee, typeBy: s(t.by), typeAt: s(t.at) }) }); });
}
function setType(id, payee, rec){
  if (!canSet() || !/^(sub|supplier)$/.test(payee)) return false;
  var e = { payee: payee, by: title(), name: myName(), at: nowIso() };
  TYPES.m[s(id)] = e;
  var SI = W._gcSubInv && W._gcSubInv.state ? W._gcSubInv.state() : null, M = W._gcMoney && W._gcMoney.state ? W._gcMoney.state() : null;
  var fix = function(x){ if (x && s(x.id) === s(id) && x.si) x.si = Object.assign({}, x.si, { payee: payee, typeBy: e.by, typeAt: e.at }); return x; };
  if (rec) fix(rec);
  if (SI) { SI.list = arr(SI.list).map(fix); if (payee === 'supplier') SI.list = SI.list.filter(function(x){ return s(x.id) !== s(id); }); else if (rec && !SI.list.some(function(x){ return s(x.id) === s(id); })) SI.list = SI.list.concat([rec]); }
  if (M) { M.list = arr(M.list).map(fix); if (payee === 'supplier' && rec && !M.list.some(function(x){ return s(x.id) === s(id); })) M.list = M.list.concat([rec]); }
  try { W.fetch('/.netlify/functions/bid-inbox?moneymail=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'type', id: s(id), payee: payee, by: e.by + ' (' + e.name + ')' }) }).catch(function(){}); } catch (er) {}
  return true;
}
/* the records the CRM loads carry the type a person just set (outermost, after patch MONEY's own wrapper) */
function hookLoad(){
  var SI = W._gcSubInv; if (!SI || !SI.__gcMoney || (SI.load && SI.load.__gcPayOver)) return;
  var ld = SI.load;
  var w = function(list, done){ return ld.call(this, typed(list), done); };
  w.__gcPayOver = true; SI.load = w;
}

/* the job pickers' search (🧾 card "Or another job", ✅ Approvals "❓ Pick the job"): every word typed must be in the job's PO / name /
   address / city / customer; the list keeps only those, and the first one found is picked in the list (a person still books / uses it) */
D.addEventListener('input', function(e){
  var inp = e.target; if (!inp || !inp.getAttribute || !inp.hasAttribute('data-jm-find')) return;
  var id = inp.getAttribute('data-jm-find'), root = inp.parentElement, sel = null, hop = 0;
  while (root && !sel && hop++ < 4) { sel = Array.prototype.filter.call(root.querySelectorAll('select[data-jm-list]'), function(x){ return x.getAttribute('data-jm-list') === id; })[0] || null; root = root.parentElement; }
  if (!sel) return;
  var words = normName(inp.value).split(' ').filter(Boolean), first = null;
  Array.prototype.forEach.call(sel.options, function(o){
    if (!o.value) { o.hidden = false; return; }
    var hay = ' ' + s(o.getAttribute('data-q') || normName(o.textContent)) + ' ';
    var ok = !words.length || words.every(function(w){ return hay.indexOf(w) >= 0; });
    o.hidden = !ok; if (ok && !first) first = o;
  });
  Array.prototype.forEach.call(sel.querySelectorAll('optgroup'), function(g){ g.hidden = !Array.prototype.some.call(g.children, function(o){ return !o.hidden; }); });
  if (words.length && first && (!sel.value || sel.selectedOptions[0] && sel.selectedOptions[0].hidden)) { sel.value = first.value; try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (x) {} }
  var n = Array.prototype.filter.call(sel.options, function(o){ return o.value && !o.hidden; }).length;
  inp.setAttribute('aria-label', n + ' job' + (n === 1 ? '' : 's') + ' found');
}, true);
W._gcJobHay = jobHay;

function tick(){ try { hookDraft(); hookLoad(); } catch (e) {} }
tick(); RI.call(W, tick, 2000);
W._gcPayOver = { canSet: canSet, set: set, reset: reset, effective: effective, ruleOf: ruleOf, thisFriday: thisFriday, nextFriday: nextFriday, stampNew: stampNew,
  cardHtml: cardHtml, cardState: cardState, cardClear: cardClear, invBox: invBox, subPick: subPick, addSub: addSub, setType: setType, saveJobAddress: saveJobAddress,
  guessJobs: guessJobs, noAddress: noAddress, jobHay: jobHay, jobDone: jobDone, isOurs: isOurs, outsideMail: outsideMail, unEnt: unEnt, emailsOf: emailsOf, normName: normName, title: title,
  apply: apply, state: function(){ return { CARD: CARD, OPEN: OPEN, LOCAL: LOCAL, TYPES: TYPES }; } };
try { console.log('[GC] 📅 Pay date by hand (Admin / Office), the 🧾 card\'s sub pick, Sub ↔ Supplier type (patch PAYOVER)'); } catch (e) {}
})();
</script>
"""

if __name__ == '__main__':
    sys.exit(main())
