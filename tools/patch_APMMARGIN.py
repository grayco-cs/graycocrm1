#!/usr/bin/env python3
"""patch APMMARGIN (owner rule: an Assistant PM / a superintendent / a field person sees no customer money, by role):
 1. the job page's strip of money boxes (Expected margin, Profit, Costs waiting for approval, Next payment …) and the Draw Payment Tracker are not built
    for them; the expected-margin card goes with it. Patch PMPOSTALL knows these labels as well,
    Draw schedule in Edit Project and the Job tools Billing, Cost codes, Costs to confirm and Accounting.
 2. the phone's job page and "Edit job info": no deductible; no "Estimate" button on a job that is not signed yet.
 3. the phone's Documents: no proposals, estimates, invoices, contracts, change orders or receipts (the computer's papers leave them out already).
 4. the job page's Overview (Project Info, notes) and Notes tab are back for them on a computer: the word "Contract" in there was taken for a folder and
    the whole page went.
index.html, tools/fieldsimple.js, tools/fielddocs.js, tools/pmpostall.js. Idempotent."""
import os, sys
T = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(T)
IDX, FS, FD, PP = os.path.join(R, 'index.html'), os.path.join(T, 'fieldsimple.js'), os.path.join(T, 'fielddocs.js'), os.path.join(T, 'pmpostall.js')
NO = 'window._gcNoCustMoney&&window._gcNoCustMoney()'
E = []
def ed(tail, a, b): E.append((tail, a, b))
ed(None, 'e.jsx("div",{style:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:6,marginBottom:10},children:[...(window._gcJobMoneyTiles?',
         'e.jsx("div",{style:{display:' + NO + '?"none":"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:6,marginBottom:10},children:' + NO + '?[]:[...(window._gcJobMoneyTiles?')
ed(None, '(H==="overview"||H==="invoices")&&j.contract>0&&e.jsxs(', '(H==="overview"||H==="invoices")&&j.contract>0&&!(' + NO + ')&&e.jsxs(')
ed(PP, "|change orders total|retainage|deposit)$/i;", "|change orders total|retainage|deposit|expected margin|bid \\/ estimate|next payment|draw schedule|costs waiting for approval)$/i;")
ed(PP, "    if (t.length > 40 || !FOLDER_HIDE.test(t)) continue;\n", "    if (t.length > 40 || !FOLDER_HIDE.test(t) || e.closest('.gc-fs-jm')) continue;   /* patch APMMARGIN: the phone job page's Receipt button is no folder (without Estimate beside it the whole row of buttons went) */\n")
ed(PP, "|^(deductible|retainage)/i;", "|^(deductible|retainage|draw schedule|expected margin|commission)/i;")
ed(PP, "|record payment|financials/i;", "|record payment|financials|^(billing|cost codes|costs to confirm|accounting)$/i;")
ed(PP, "    if (c !== root && !others.length && txt(c).length < 2500) hide(c, 'folder');\n",
       "    if (c !== root && !others.length && txt(c).length < 2500 && (/[📎📤]\\s*upload/iu.test(txt(c)) || c.querySelector('input[type=file]')) && !c.querySelector('textarea')) hide(c, 'folder');   /* patch APMMARGIN: a folder has an Upload; the word Contract in Project Info took the job's Overview and Notes off his screen */\n")
ed(FS, "function insKey(p, keys){", "function INSV(){ var no = false; try { no = !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) {} return no ? INS.filter(function(f){ return f[0] !== 'deductible'; }) : INS; }   /* patch APMMARGIN: who sees no money sees no deductible */\nfunction insKey(p, keys){")
ed(FS, "p.status, p.notes, INS.map(", "p.status, p.notes, INSV().map(")
ed(FS, "var ins = isIns(p) ? INS.map(", "var ins = isIns(p) ? INSV().map(")
ed(FS, "Insurance / claim</div>' + INS.map(", "Insurance / claim</div>' + INSV().map(")
ed(FS, "acct ? ['wo', '🧰', 'Work orders'] : ['punch', '☐', 'Punch / final']];\n", "acct ? ['wo', '🧰', 'Work orders'] : ['punch', '☐', 'Punch / final']];\n  if (INSV().length < INS.length) B = B.filter(function(x){ return x[0] !== 'est'; });   /* patch APMMARGIN */\n")
ed(FD, "    a[1].forEach(function(f){ out.push({ k: 'plan', id: s(f.id),", """    /* patch APMMARGIN: the papers with a customer's price, as on the computer: not for an Assistant PM / superintendent */
    try { if (W._gcNoCustMoney && W._gcNoCustMoney()) out = out.filter(function(it){ var d = it.d || {}; return !/^(est|inv|co|exp)$/.test(it.k) && !W._gcPMPostAll.docPriced([it.t, it.sub, it.name, d.cat, d.category, d.name, d.kind].map(s).join(' ')); }); } catch (e) { out = []; }
    a[1].forEach(function(f){ out.push({ k: 'plan', id: s(f.id),""")
P = [IDX, FS, FD, PP]
done = 0; src = {p: open(p, encoding='utf-8', newline='').read() for p in P}
for tail, a, b in E:
    for p in ([IDX, tail] if tail else [IDX]):
        t = src[p]
        if b in t: continue
        if t.count(a) != 1: sys.exit('APMMARGIN: %d times in %s: %s' % (t.count(a), os.path.basename(p), a[:90]))
        src[p] = t.replace(a, b); done += 1
if done:
    for p, t in src.items(): open(p, 'w', encoding='utf-8', newline='').write(t)
print('APMMARGIN patched (%d)' % done if done else 'APMMARGIN already patched')
