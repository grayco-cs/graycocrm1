#!/usr/bin/env python3
# patch_ACCTWEEK.py — three small accounting points for the first week of January:
#   1) a Net 30 bill's pay day that falls on a bank holiday (Friday January 1) is the business day before, like every other pay date;
#      a pay date a person typed is left alone;
#   2) payroll of the CURRENT week typed by hand with check numbers counts for the next check number (past payroll from old paystubs
#      still never does);
#   3) the 🧾 Statement button on a customer's page sends the customer's number, so two customers with one name each get their own.
# index.html and tools/patch_ACCTFIX2.block.js. Idempotent. Test: tools/tests/test_ACCTWEEK_fn.mjs
import os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def go(name, pairs):
    P = os.path.join(R, name); t = open(P, encoding='utf-8', newline='').read()
    if 'patch ACCTWEEK' in t: print(name + ': already patched'); return
    for a, b in pairs:
        if t.count(a) != 1: print('ACCTWEEK: %s has a place %d times: %s' % (name, t.count(a), a[:90])); sys.exit(1)
        t = t.replace(a, b)
    open(P + '.tmp', 'w', encoding='utf-8', newline='').write(t); os.replace(P + '.tmp', P); print(name + ': patched ACCTWEEK')
STM = [
 ("b.setAttribute('data-acctstmt', name); b.textContent = '🧾 Statement';", "b.setAttribute('data-acctstmt', name); if (c && c.id) b.setAttribute('data-acctstmt-cid', c.id);   /* patch ACCTWEEK: his number, not only his name */ b.textContent = '🧾 Statement';"),
 ("else openStatement({ customer: t.getAttribute('data-acctstmt') });", "else openStatement({ customer: t.getAttribute('data-acctstmt'), customerId: t.getAttribute('data-acctstmt-cid') || '' });"),
 ("return Object.assign({ action: 'statement', customer: s(o.customer), pid: s(o.pid),", "return Object.assign({ action: 'statement', customer: s(o.customer), customerId: s(o.customerId), pid: s(o.pid),"),
]
go('tools/patch_ACCTFIX2.block.js', STM)
go('index.html', STM + [
 ("var p = new Date(mon); p.setDate(mon.getDate() + ((payDay() + 6) % 7)); return ymd(p); }\n", "var p = new Date(mon); p.setDate(mon.getDate() + ((payDay() + 6) % 7)); return bizDay(ymd(p)); }\nfunction bizDay(v){ return v && typeof W._gcPayDateAdjust === 'function' ? W._gcPayDateAdjust(v) : v; }   /* patch ACCTWEEK: a pay day on a bank holiday is the business day before */\n"),
 ("', paid Friday ' + pd.slice(5) };", "', paid ' + ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][dt(pd).getDay()] + ' ' + pd.slice(5) };"),
 ("  var pays = s(iv.payDateOverride || iv.payDate); if (!pays)", "  var pays = s(iv.payDateOverride) || bizDay(s(iv.payDate).slice(0, 10)); if (!pays)"),
 ("fri.setDate(d.getDate() + ((payDay() - d.getDay() + 7) % 7)); var pd = ymd(fri), by = {};", "fri.setDate(d.getDate() + ((payDay() - d.getDay() + 7) % 7)); var pd = bizDay(ymd(fri)), by = {};"),
 ("    var p = dueOf(r).pays; if (!p || p > pd) return;\n", "    var p = dueOf(r).pays; if (!p || bizDay(p) > pd) return;\n"),
 ("  past:function(x){ return !!x&&(x.source==='paystub-entry'||x.enteredManually===true||x.noBooks===true); },\n", "  /* patch ACCTWEEK: the current week typed by hand (paid from 6 days before it was typed) uses today's check book: it counts */\n  now:function(r){ var p=String((r&&(r.payDate||r.payday))||'').slice(0,10), at=Date.parse((r&&(r.enteredAt||r.createdAt||r.approvedAt))||''); return !!p&&!!at&&r.source!=='paystub-entry'&&r.noBooks!==true&&Date.parse(p+'T12:00:00Z')>=at-6*864e5; },\n  past:function(x,cur){ return !!x&&(x.source==='paystub-entry'||(x.enteredManually===true&&!cur)||x.noBooks===true); },\n"),
 ("(Array.isArray(runs)?runs:[]).forEach(function(r){ if(!r||window._gcCheckCounter.past(r)||(at&&String(r.approvedAt||'')<at)) return; (r.lines||[]).forEach(function(L){ if(window._gcCheckCounter.past(L)) return;", "(Array.isArray(runs)?runs:[]).forEach(function(r){ var cur=window._gcCheckCounter.now(r); if(!r||window._gcCheckCounter.past(r,cur)||(at&&String(r.approvedAt||'')<at)) return; (r.lines||[]).forEach(function(L){ if(window._gcCheckCounter.past(L,cur)) return;"),
])
