#!/usr/bin/env python3
"""patch MONEYSTRIP — the job's money strip reads right (owner 12/14).

  python3 tools/patch_MONEYSTRIP.py [index.html] [portal.html]

  index.html: loads /moneystrip.js (Contract tile first · "⏳ Costs waiting for approval" with tap → approve / deny / open ·
              Profit / Margin "needs contract amount" · Add / Use contract amount, a person confirms).
  portal.html: "Contract & payments" / "Invoices & payments" get a source line under Paid so far / Balance due now
              ("from N invoices (paid + unpaid)" with a tap to list them) and, when no contract amount is entered,
              "Contract amount not entered yet — invoiced so far $X". Only numbers the customer already sees on their
              invoices; nothing staff-only.
A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
ipath = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'index.html')
ppath = sys.argv[2] if len(sys.argv) > 2 else (os.path.join(ROOT, 'portal.html') if len(sys.argv) <= 1 else None)
changed = False

src = open(ipath, encoding='utf-8').read()
if 'src="moneystrip.js"' not in src:
    src = src.rstrip('\n') + '\n<script src="moneystrip.js"></script>   <!-- patch MONEYSTRIP: Contract first, costs waiting for approval (tap to approve), needs contract amount -->\n'
    open(ipath, 'w', encoding='utf-8').write(src); changed = True

if ppath and os.path.exists(ppath):
    p = open(ppath, encoding='utf-8').read()
    if 'MONEYSTRIP-P1' not in p:
        anchor = 'function payCommercial(){'
        assert p.count(anchor) == 1, 'payCommercial'
        fn = r"""/* patch MONEYSTRIP-P1 (owner 12/14: "where do those numbers come from?"): Paid so far / Balance due now come from the job's
   invoices — say so, with a tap to list them. Only the customer's own invoices (already listed below); nothing staff-only. */
function moneySrc(m){
  var inv = (m && m.invoices) || [], kids = [];
  var tot = inv.reduce(function(t, x){ return t + (Number(x.amount) || 0); }, 0);
  if (!(m && m.contract) && tot > 0) kids.push(h('div', { class: 'muted', 'data-ms-nocontract': '1', text: 'Contract amount not entered yet — invoiced so far ' + usd(tot) + '.' }));
  if (!inv.length) return kids.length ? h('div', { 'data-ms-src': '0' }, kids) : null;
  var list = h('div', { 'data-ms-srclist': '1', hidden: true }, inv.map(function(x){ return h('div', { class: 'line' }, [h('span', { text: (x.number ? '#' + x.number + ' · ' : '') + (x.date ? dt(x.date) : '') + (x.balance > 0 ? ' · ' + usd(x.balance) + ' due' : ' · paid') }), h('span', { text: usd(x.amount) })]); }));
  var btn = h('button', { type: 'button', class: 'btn', 'data-ms-srcbtn': '1', style: 'padding:2px 10px;font-size:13px;margin-left:6px', text: 'Show them', on: { click: function(){ list.hidden = !list.hidden; btn.textContent = list.hidden ? 'Show them' : 'Hide'; } } });
  kids.push(h('div', { class: 'muted', 'data-ms-src': String(inv.length) }, ['Paid so far and Balance due now come from ' + inv.length + ' invoice' + (inv.length === 1 ? '' : 's') + ' (paid + unpaid).', btn]));
  kids.push(list);
  return h('div', null, kids);
}
"""
        p = p.replace(anchor, fn + anchor)
        a1 = """      h('div', null, [h('span', { class: 'muted', text: 'Contract to date' }), h('b', { 'data-pa-ctd': '1', text: m.contract ? usd((Number(m.contract) || 0) + coTot) : '—' })])
    ]),"""
        assert p.count(a1) == 1, 'ctd'
        p = p.replace(a1, a1 + "\n    moneySrc(m),   /* MONEYSTRIP-P2 */")
        a2 = """      h('div', null, [h('span', { class: 'muted', text: 'Change orders' }), h('b', { text: usd((m.changeOrders || []).reduce(function(t, c){ return t + (Number(c.amount) || 0); }, 0)) })])
    ]),"""
        assert p.count(a2) == 1, 'res'
        p = p.replace(a2, a2 + "\n    moneySrc(m),   /* MONEYSTRIP-P3 */")
        open(ppath, 'w', encoding='utf-8').write(p); changed = True

print('patched' if changed else 'already patched')
