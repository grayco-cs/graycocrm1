#!/usr/bin/env python3
"""patch OWNERANS — the owner's answers to the open questions (owner 12/15), the index.html part.

  python3 tools/patch_OWNERANS.py [index.html]

  1. "Septic is own trade": the CRM's "What is this document?" guess (DOCGUESS) knows Septic before Sitework
     (the master list itself is /trades-core.js — loaded by the page, not inlined).
  3. "Pre-bid alerts for priority 10": ⚙ 🔔 Who gets alerts gets "🚶 Pre-bid alerts — only for bids at priority [10 … 1]" (saved with the
     rest as prebidMin, _lib/route.js; default 10 = the top priority; 1 = every bid). "Back to the defaults" → 10.
  6. "Sure we can do the undo on emails 10 seconds": the CRM's ✉️ New e-mail box (window._gcCompose) waits 10 s with a "Sending… Undo"
     toast before it posts to send-email; Undo reopens the e-mail unsent; leaving / hiding the page sends it at once (keepalive). The
     block is tools/ownerans_mailundo_block.js (the region from "q('._cmSend').onclick" up to the focus line is replaced with it).
  7. "Yes hide QuickBooks wording": with QuickBooks retired (window.__GC_QB_RETIRED__), the QB # badges on invoices / expenses / Approvals
     read "Acct #…" with an "Accounting …" tooltip; the copy toast says "Copied accounting #"; the "Open it in QuickBooks?" question box
     is gone (no confirm). Numbers, search and copy are unchanged; nothing on a record is rewritten.
  9. "retainage is by job, different for everyone" (+ "defaults to ZERO on every job"): window._gcJobRetPct(p) — the job's own Retainage %
     (project.retainagePct, else its 💵 billing setup's work %), blank = 0. The GC project page's pay app (was 5 % / 10 % by job type) and
     the sub contract's retainage (was 10 % for any commercial-looking job) use it; retPct() no longer builds a setup for a job that has none.
  10. Superintendent line — "show a spot to fill in the general conditions pricing": the 📐 review's 🏗 General conditions (tools/planscope.js,
     the same lines word for word) always shows fill-in fields — each GC line's price (Superintendent $ / month, the items) and the months;
     blank = "$0 needs a price". The server (_lib/planscope.js superMonthly) no longer pulls Team pay / labor rates.
Every step is guarded by its own new text; a second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')

STEPS = [
  ('1 DOCGUESS septic',
   "var TRADES = [['site ?work|sitework|site prep|grading|earthwork|excavat', 'Sitework'],",
   "var TRADES = [['septic|on-?site (?:waste ?water|sewage)|drain ?field|leach (?:field|line)|field lines', 'Septic'],   /* patch OWNERANS: Septic is its own trade */\n"
   "  ['site ?work|sitework|site prep|grading|earthwork|excavat', 'Sitework'],"),
  ('3 NOTIFYROUTE prebidMin field',
   "  var rd = d.readers || {};\n",
   "  var pbm = +d.prebidMin || +d.prebidMinDefault || 10;   /* patch OWNERANS: pre-bid alerts only for bids at / above this priority */\n"
   "  h += '<h4>🚶 Pre-bid alerts</h4><div class=\"big\"><label for=\"gc-nr-pbmin\"><b>Pre-bid meeting alerts only for bids at priority</b></label> <select id=\"gc-nr-pbmin\" data-nr-pbmin=\"1\">'\n"
   "    + [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(function(n){ return '<option value=\"' + n + '\"' + (n === pbm ? ' selected' : '') + '>' + (n === 10 ? '10 (top priority only)' : n === 1 ? '1 (every bid)' : n + ' and up') + (n === (+d.prebidMinDefault || 10) ? ' (default)' : '') + '</option>'; }).join('')\n"
   "    + '</select><span class=\"note\">The owner\\'s rule: Priority 10 bids only. Lower bids still show their meeting on the lead.</span></div>';\n"
   "  var rd = d.readers || {};\n"),
  ('3 NOTIFYROUTE prebidMin read',
   "  return { targets: t, bigMoney: b ? b.value : '', readers: r };",
   "  var pb = box.querySelector('[data-nr-pbmin]');   /* patch OWNERANS */\n  return { targets: t, bigMoney: b ? b.value : '', readers: r, prebidMin: pb ? pb.value : '' };"),
  ('3 NOTIFYROUTE prebidMin defaults',
   "save({ targets: {}, bigMoney: d0.bigDefault || 5000 }",
   "save({ targets: {}, bigMoney: d0.bigDefault || 5000, prebidMin: d0.prebidMinDefault || 10 }"),
  ('7 QBWORD badge',
   'function badge(rec){ var q = C.qbNum(rec); if (!q || !q.num && !q.id) return \'\'; return \'<span class="gc-qbnum" data-qbnum="\' + esc(q.num || q.id) + \'" data-qblink="\' + esc(C.qbLink(q)) + \'" title="QuickBooks \' + esc(q.kind || \'\') + \' #\' + esc(q.num || q.id) + \' — click to copy">\' + esc(q.label) + \'</span>\'; }',
   '/* patch OWNERANS (owner 12/15: "Yes hide QuickBooks wording"): QuickBooks is retired (QBRETIRE) — the number badges on invoices / expenses /\n   Approvals say "Acct #85378" and "Accounting …" in staff screens (the numbers, search and copy work as before; nothing on a record changes) */\nfunction qbW(){ return W.__GC_QB_RETIRED__ ? \'Accounting\' : \'QuickBooks\'; }\nfunction qbL(l){ return W.__GC_QB_RETIRED__ ? s(l).replace(/^QB\\b/, \'Acct\') : l; }\nfunction badge(rec){ var q = C.qbNum(rec); if (!q || !q.num && !q.id) return \'\'; return \'<span class="gc-qbnum" data-qbnum="\' + esc(q.num || q.id) + \'" data-qblink="\' + esc(W.__GC_QB_RETIRED__ ? \'\' : C.qbLink(q)) + \'" title="\' + qbW() + \' \' + esc(q.kind || \'\') + \' #\' + esc(q.num || q.id) + \' — click to copy">\' + esc(qbL(q.label)) + \'</span>\'; }'),
  ('7 QBWORD copy toast',
   "  copyText(n); toast('Copied QuickBooks # ' + n);\n  if (link && W.confirm && W.confirm(",
   "  copyText(n); toast('Copied ' + (W.__GC_QB_RETIRED__ ? 'accounting' : 'QuickBooks') + ' # ' + n);   /* patch OWNERANS: neutral words; no question box when retired */\n  if (link && !W.__GC_QB_RETIRED__ && W.confirm && W.confirm("),
  ('7 QBWORD decorate',
   "    sp.title = 'QuickBooks #' + num + ' — click to copy'; sp.textContent = 'QB #' + num; el.appendChild(sp);",
   "    sp.title = qbW() + ' #' + num + ' — click to copy'; sp.textContent = qbL('QB #' + num); el.appendChild(sp);   /* patch OWNERANS */"),
  ('9 RETAIN pay app GC page',
   "    var ret = Math.round(((Number(p.retainagePct) || (/residential|insur|restor|home|roof|water|fire/i.test(String(p.type || p.jobType || '')) ? 5 : 10))) * 100) / 100;   /* LEGAL2-patch */",
   '    var ret = Math.round((window._gcJobRetPct ? window._gcJobRetPct(p) : (Number(p.retainagePct) || 0)) * 100) / 100;   /* LEGAL2-patch · patch OWNERANS (owner 12/15: "retainage is by job, different for everyone"): this job\'s own Retainage %, blank = 0 — never a 5 % / 10 % default by job type */'),
  ('9 RETAIN sub contract',
   "function retainageFor(p){ return /commercial|\\bti\\b|new construction|tenant/i.test(s(p.type) + ' ' + s(p.name)) ? 10 : 0; }",
   '/* patch OWNERANS (owner 12/15: "retainage is by job, different for everyone" — "defaults to ZERO on every job"): the job\'s own Retainage %\n   (its billing setup / project.retainagePct), blank = 0 %. Never a company-wide default (was 10 % for any commercial-looking job). */\nfunction retainageFor(p){ return window._gcJobRetPct ? window._gcJobRetPct(p) : (isFinite(parseFloat(p && p.retainagePct)) ? Math.max(0, Math.min(50, parseFloat(p.retainagePct))) : 0); }'),
  ('9 RETAIN one rule',
   "function retPct(p){ var v = p.retainagePct; return v === 0 || v === '0' ? 0 : (isFinite(parseFloat(v)) ? Math.max(0, Math.min(50, parseFloat(v))) : (W._gcBillCore ? W._gcBillCore.setupOf(p).retainage.work : 0)); }",
   "function retPct(p){ var v = p.retainagePct; return v === 0 || v === '0' ? 0 : (isFinite(parseFloat(v)) ? Math.max(0, Math.min(50, parseFloat(v))) : (W._gcBillCore && p.billing ? W._gcBillCore.setupOf(p).retainage.work : 0)); }\n/* patch OWNERANS: ONE rule for a job's retainage % — that job's Retainage % (project.retainagePct, else its own 💵 billing setup), blank = 0 */\nW._gcJobRetPct = function(p){ p = p || {}; var v = p.retainagePct; if (v != null && v !== '' && isFinite(parseFloat(v))) return Math.max(0, Math.min(50, parseFloat(v)));\n  var b = p.billing && typeof p.billing === 'object' && p.billing.retainage && typeof p.billing.retainage === 'object' ? p.billing.retainage.work : null; return b != null && b !== '' && isFinite(parseFloat(b)) ? Math.max(0, Math.min(50, parseFloat(b))) : 0; };"),
  ('10 GC fill-in price',
   '    var price = ST.edit ? \'<input type="number" min="0" step="1" style="width:100px" data-psc-gci="\' + esc(l.name) + \'" value="\' + (l.price != null ? l.price : \'\') + \'" aria-label="\' + esc(l.name) + \' price">\' : (l.price != null ? money(l.price) + (l.basis === \'month\' ? \'/mo\' : \' lump\') : \'\');',
   '    /* patch OWNERANS (owner 12/15, the Superintendent line: "show a spot to fill in the general conditions pricing"): every GC line is a\n       fill-in field, always (not only in ✎ edit) — Superintendent $ / month, each item\'s price; blank = $0 and "needs a price" */\n    var price = \'<input type="number" min="0" step="1" inputmode="decimal" placeholder="fill in" style="width:100px" data-psc-gci="\' + esc(l.name) + \'" value="\' + (l.price != null ? l.price : \'\') + \'" aria-label="\' + esc(l.name) + (l.basis === \'month\' ? \' $ per month\' : \' price\') + \'">\' + (l.basis === \'month\' ? \' <span class="sm mut">/mo</span>\' : \'\');'),
  ('10 GC $0 needs a price',
   '\'</td><td class="r">\' + (l.amount != null ? money(l.amount) : \'<span class="pill yel">\' + esc(l.needs) + \'</span>\') + \'</td></tr>\';',
   '\'</td><td class="r">\' + (l.amount != null ? money(l.amount) : \'$0 <span class="pill yel">\' + esc(l.needs) + \'</span>\') + \'</td></tr>\';'),
  ('10 GC months fill-in',
   '    + (ST.edit ? \' · months <input type="number" min="0" step="0.5" style="width:70px" data-psc-gc="months" aria-label="Duration in months"> · super $/mo <input type="number" min="0" step="1" style="width:100px" data-psc-gc="superMonthly" aria-label="Super monthly cost">\' : \'\') + \'</span></div>\'',
   '    + \' · months <input type="number" min="0" step="0.5" inputmode="decimal" placeholder="fill in" style="width:70px" data-psc-gc="months" value="\' + (d.months != null ? d.months : \'\') + \'" aria-label="Duration in months">\' + \'</span></div>\'   /* patch OWNERANS: always a fill-in (the super $ / month is on its line) */'),
]

REGIONS = [
  ('6 COMPOSE mail undo', "  q('._cmSend').onclick = function(){\n",
   "  ST.call(window, function(){ var f = o.to ? q('._cmBody') : q('._cmTo'); try{ f.focus(); }catch(e){} }, 50);\n",
   'tools/ownerans_mailundo_block.js', 'patch OWNERANS (owner 12/15: "Sure we can do the undo on emails 10 seconds")'),
]

def main():
    src = open(path, encoding='utf-8').read()
    done = 0
    for name, a, b, rel, mark in REGIONS:
        block = open(os.path.join(ROOT, rel), encoding='utf-8').read()
        if not block.endswith('\n'): block += '\n'
        if mark in src:
            continue
        assert src.count(a) == 1 and src.count(b) == 1, name
        i = src.index(a); j = src.index(b)
        assert i < j and j - i < 6000, name
        src = src[:i] + block + src[j:]
        done += 1
        print('patched: ' + name)
    for name, old, new in STEPS:
        if new in src:
            continue
        c = src.count(old)
        assert c == 1, '%s: anchor found %d times: %r' % (name, c, old[:90])
        src = src.replace(old, new)
        done += 1
        print('patched: ' + name)
    if not done:
        print(os.path.basename(path) + ': already patched')
        return
    open(path, 'w', encoding='utf-8').write(src)
    print(os.path.basename(path) + ': %d step(s) patched' % done)

main()
