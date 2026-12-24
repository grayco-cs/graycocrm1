#!/usr/bin/env python3
"""patch INSPLAIN (12/24, from the look at the pictures): the Insurance and Mitigation pages without navy (neutral dark and amber, chosen filters light grey), the floating Back button white;
"My claims" counts open ones like "All"; the list fits the width (fewer columns at first, the others stay under Columns); on a phone the Xactimate and MICA buttons fold behind one; a full page
opened over the CRM shows nothing above its bar while scrolling; a supplement only says it waits for approval when it does. Idempotent; tools/xactbtn_tail.js gets the same change."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(ROOT, 'index.html'); T = os.path.join(ROOT, 'tools', 'xactbtn_tail.js')
t = open(P, encoding='utf-8', newline='').read()
if 'patch INSPLAIN' in t: print('INSPLAIN already patched'); sys.exit(0)
def r(a, b, n=1):
    global t
    if t.count(a) != n: sys.exit('INSPLAIN: %d of %r' % (t.count(a), a[:90]))
    t = t.replace(a, b)
# ── colours ──
r("--brand:' + BRAND + ';--head:' + INDIGO + ';--head2:#2A2170;", "--brand:#1e293b;--head:#1e293b;--head2:#475569;/* patch INSPLAIN: no navy */")
r("'.gcbb-letter .lh{background:var(--head);", "'.gcbb-letter .lh{background:#1B1452;")
r("'.gcbb-chip.on{background:var(--brand);border-color:var(--brand);color:#fff}'", "'.gcbb-chip.on{background:#e2e8f0;border-color:#94a3b8;color:#1e293b}'")
r("'.gcbb-btn.on{background:var(--brand);border-color:var(--brand);color:#fff}'", "'.gcbb-btn.on{background:#e2e8f0;border-color:#94a3b8;color:#1e293b}'")
r("'.gcbb-step.done{background:#DCD8F5;color:var(--brand)}.gcbb-step.on{background:var(--brand);color:#fff}'", "'.gcbb-step.done{background:#e7f1ea;color:var(--brand)}.gcbb-step.on{background:#F2A51A;color:#1e293b}'")
r(".gcbb-tbl tr.room td{background:#F1EFFA;", ".gcbb-tbl tr.room td{background:#f4f5f7;")
r(".gcbb-type.on{border-color:var(--brand);background:#EEEDF8;", ".gcbb-type.on{border-color:var(--brand);background:#FFF7E6;")
r(".ins4-kpi.big{background:#1B1452;border-color:#1B1452}.ins4-kpi.big span,.ins4-kpi.big small{color:#d8d4f5}.ins4-kpi.big b{color:#fff}", ".ins4-kpi.big{background:#FFF7E6;border-color:#F2A51A}.ins4-kpi.big span,.ins4-kpi.big small{color:#475569}.ins4-kpi.big b{color:#1e293b}")
r(".ins4b-view.on{background:#1B1452;color:#fff;border-color:#1B1452}.ins4b-view.on span{color:#d8d4f5}", ".ins4b-view.on{background:#e2e8f0;color:#1e293b;border-color:#94a3b8}.ins4b-view.on span{color:#475569}")
r(".ins4-btn.pri{background:#1B1452;color:#fff;border-color:#1B1452}", ".ins4-btn.pri{background:#F2A51A;color:#1e293b;border-color:#F2A51A}")
r(".ins4-chip{display:inline-block;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:#eef2ff;color:#3730a3;", ".ins4-chip{display:inline-block;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:#eef1f5;color:#334155;")
L = t.split('\n'); n = 0; i0 = next(i for i, l in enumerate(L) if '.ins4-kpi.big{' in l) - 20
for i in range(i0, i0 + 1800):
    if '#1B1452' in L[i] and ('ins4' in L[i]): n += L[i].count('#1B1452'); L[i] = L[i].replace('#1B1452', '#1e293b')
if n < 8: sys.exit('INSPLAIN: ins4 colours %d' % n)
t = '\n'.join(L)
r("border-radius:22px;border:1px solid rgba(255,255,255,.25);background:#0f2440;color:#fff;font:800 15px Inter,-apple-system,sans-serif;display:none;align-items:center;gap:6px;box-shadow:0 4px 16px rgba(0,0,0,.45);", "border-radius:22px;border:1px solid #94a3b8;background:#fff;color:#1e293b;font:800 15px Inter,-apple-system,sans-serif;display:none;align-items:center;gap:6px;box-shadow:0 2px 10px rgba(0,0,0,.22);")
# ── nothing above the bar while scrolling ──
r("'.gcbb-brand{display:flex;align-items:center;gap:10px;min-width:0}',", "'[data-gcnav-pad] .gcbb-hd{box-shadow:0 -60px 0 #fff}.gcbb-brand{display:flex;align-items:center;gap:10px;min-width:0}',")
# ── the list ──
r("if (L.view === 'mine' && low(r.pm) !== me) return false;", "if (L.view === 'mine' && (low(r.pm) !== me || r.stage === 'closed')) return false;")
r("['loss', 'Loss', 1], ['lossDate', 'Loss date', 0], ['stageL', 'Stage', 1], ['days', 'Days', 1],", "['loss', 'Loss', 0], ['lossDate', 'Loss date', 0], ['stageL', 'Stage', 1], ['days', 'Days', 0],")
r("['job', 'Job (PO · street)', 1],", "['job', 'Job (PO · street)', 0],")   # its number and street stand under the customer's name; the TPA column stays (owner 12/23)
r("if (k === 'customer') return '<b>' + esc(v || r.title) + '</b>'", "if (k === 'customer') return '<b>' + esc(v || r.title) + '</b>' + (r.job && colsOn().indexOf('job') < 0 ? '<small class=\"ins4b-sub\">' + esc(r.job) + '</small>' : '')")
r("['rcv', 'RCV', 1, 'money']", "['rcv', 'RCV', 0, 'money']")
r("['nextDue', 'Due', 1], ['docs', 'Docs', 1],", "['nextDue', 'Due', 1], ['docs', 'Docs', 0],")
r(".ins4b-tbl select{font-size:12.5px;padding:3px 4px;border:1px solid #cbd5e1;border-radius:6px;max-width:170px}.ins4b-tbl td[data-c=\"next\"]{white-space:normal;min-width:180px;", ".ins4b-tbl select{font-size:12.5px;padding:3px 4px;border:1px solid #cbd5e1;border-radius:6px;max-width:150px}.ins4b-sub{display:block;color:#64748b;font-size:12px;max-width:210px;overflow:hidden;text-overflow:ellipsis}.ins4b-tbl td[data-c=\"tpa\"]{max-width:130px}.ins4b-tbl td[data-c=\"next\"]{white-space:normal;min-width:150px;")
# ── a supplement that was only saved ──
r("if (suppAddress(claim(claimId))) prepareSupplement(claimId, id, '', false);", "if (suppAddress(claim(claimId)) && settings().programs.email.on) return prepareSupplement(claimId, id, '', false).then(function(){ return sp; }, function(){ return sp; });")
r("A.toast(suppAddress(c) ? 'Supplement request saved and prepared for the adjuster — waiting for approval (📋)' :", "A.toast(!settings().programs.email.on ? 'Supplement request saved. E-mail to the insurance company is switched off: download it and send it yourself' : suppAddress(c) ? 'Supplement request saved and prepared for the adjuster — waiting for approval (📋)' :")
# ── the phone: one button for the four ──
def tail(x):
    for a, b in (("  w.innerHTML = pl.progs.map(function(k){ return groupHtml(k, pl.where); }).join('');\n",
        "  w.innerHTML = '<button type=\"button\" class=\"gcbb-btn sm gcxb-m\" aria-expanded=\"false\" aria-label=\"' + pl.progs.map(function(k){ return PROG[k].name; }).join(', ') + '\">' + (pl.where === 'claim' ? 'More' : pl.progs.map(function(k){ return PROG[k].name; }).join(', ')) + ' ▾</button>' + pl.progs.map(function(k){ return groupHtml(k, pl.where); }).join('');\n"
        "  var mb = w.querySelector('.gcxb-m'), fold = function(){ w.classList.toggle('open', !!A.S.gcxbOpen); mb.setAttribute('aria-expanded', String(!!A.S.gcxbOpen)); }; mb.onclick = function(e){ e.stopPropagation(); A.S.gcxbOpen = !A.S.gcxbOpen; fold(); }; fold();   /* patch INSPLAIN: one button on a phone */\n"),
        ("st.textContent = '.gcxb-wrap{display:inline-flex;", "st.textContent = '.gcxb-m{display:none!important}@media (max-width:700px){.gcxb-m{display:inline-flex!important;min-height:44px}.gcxb-wrap:not(.open)>.gcxb{display:none}}.gcxb-wrap{display:inline-flex;")):
        if x.count(a) != 1: sys.exit('INSPLAIN tail: %d of %r' % (x.count(a), a[:80]))
        x = x.replace(a, b)
    return x
t = tail(t); j = open(T, encoding='utf-8', newline='').read()
if 'patch INSPLAIN' not in j: j = tail(j); open(T, 'w', encoding='utf-8', newline='').write(j)
open(P, 'w', encoding='utf-8', newline='').write(t); print('INSPLAIN patched')
