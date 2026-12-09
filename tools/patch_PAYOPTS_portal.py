#!/usr/bin/env python3
"""patch PAYOPTS — the customer portal side (portal.html), patched like PORTALPAY / PORTALWELCOME (idempotent; every anchor once).
Owner 12/9: on each open invoice the customer sees the ways to pay:
  (1) 💳 card / bank through Stripe — unchanged (PORTALPAY), only when the keys are set and the Owner left it on;
  (2) Venmo — ONLY on a job the office / an admin allowed ("Allow Venmo", owner: "not willy nilly"); the server sends the handle only
      then (_lib/portalpay.js viewInfo → payNow.invoices[id].venmo). "Pay with Venmo" opens https://venmo.com/u/<handle>?txn=pay&amount=…&note=…
      and the amount + note are shown with Copy buttons too. "I paid with Venmo" → amount, day, optional last 4 of the Venmo payment ID →
      REPORTED (never paid) + the office's To-Do;
  (3) 🧾 check / call us — the check wording and mailing address from ⚙ 💳 Customer payments; "I mailed a check" → the same, reported.
No fee, no surcharge. Nothing is e-mailed or texted to the customer. EN + ES. The page is network-first in the portal's service worker
(portal-sw.js caches only the shell icons), so no cache version to bump.
Usage: python3 tools/patch_PAYOPTS_portal.py [portal.html]"""
import sys
P = sys.argv[1] if len(sys.argv) > 1 else 'portal.html'
src = open(P, encoding='utf-8').read()
MARK = 'patch PAYOPTS'
if MARK in src:
    print('PAYOPTS (portal): already patched'); sys.exit(0)

CSS_OLD = "[hidden]{display:none!important}\n"
CSS_NEW = ("/* patch PAYOPTS: Venmo (allowed jobs only) and check, under an open invoice — inline, never a pop-up */\n"
  ".po-opt{border:1px solid var(--rule);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;margin-top:6px}.po-opt h3{margin:0;font-size:15px}"
  ".po-kv{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:14px}.po-kv code{background:var(--goldBg,#FBF3DC);padding:2px 6px;border-radius:6px;font-size:13px;word-break:break-word}"
  ".po-kv .btn{min-height:36px;font-size:13px;padding:0 10px}.po-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:end}"
  ".po-form label{display:flex;flex-direction:column;gap:3px;font-size:13px;font-weight:600}.po-form input{min-height:42px;border:1px solid var(--rule);border-radius:8px;padding:0 10px;font-size:16px;width:100%;box-sizing:border-box}"
  ".po-pend{background:var(--goldBg,#FBF3DC);border-radius:8px;padding:8px 10px}\n"
  "[hidden]{display:none!important}\n")

PAID_OLD = "['✓ Paid online ' + usd(pd.amount)"
PAID_NEW = "[(pd.reported ? (LANG === 'es' ? '✓ Pagado ' : '✓ Paid ') : '✓ Paid online ') + usd(pd.amount)"

GATE_OLD = "  if (!(P && P.on && e && e.pay > 0)) { box.appendChild(h('div', { class: 'pp-msg muted', 'data-pp-check': '1', text: (P && P.paused ? 'Online payment is not available right now. ' : '') + 'Pay by check or call us at ' + OFFICE + '.' })); return box; }\n"
GATE_NEW = ("  var PO_ = poParts(x, e, P);   /* patch PAYOPTS: what the customer told us (waiting for the office), then Venmo / check */\n"
  "  PO_.notes.forEach(function(n){ box.appendChild(n); });\n"
  "  if (e && e.state === 'reported') return box;\n"
  "  if (!(P && P.on && e && e.pay > 0)) { if (P && P.paused) box.appendChild(h('div', { class: 'pp-msg muted', text: poT('paused') })); if (PO_.opts.length) PO_.opts.forEach(function(n){ box.appendChild(n); }); else box.appendChild(h('div', { class: 'pp-msg muted', 'data-pp-check': '1', text: 'Pay by check or call us at ' + OFFICE + '.' })); return box; }\n")

END_OLD = "  box.appendChild(h('div', { class: 'act' }, [now])); box.appendChild(pick); box.appendChild(msg);\n  return box;\n}\n"
END_NEW = ("  box.appendChild(h('div', { class: 'act' }, [now])); box.appendChild(pick); box.appendChild(msg);\n"
  "  PO_.opts.forEach(function(n){ box.appendChild(n); });   /* patch PAYOPTS */\n"
  "  return box;\n}\n")

FN_ANCHOR = "/* back from the payment page: what the payment company said (read only — paid only by its confirmation) */\n"
FN = r"""/* patch PAYOPTS (owner 12/9): the other ways to pay one open invoice. Venmo comes from the server ONLY for a job the office allowed
   (e.venmo); the check wording from ⚙ 💳 Customer payments (P.check). "I paid…" is a REPORT: the invoice stays open until the office
   confirms it. GrayCo pays every fee — the amount is the invoice's balance, nothing added. */
var PO_TXT = {
  en: { venmo: 'Pay with Venmo', venmoTo: 'Venmo', amount: 'Amount', note: 'Note', copy: 'Copy', copied: 'Copied', paidVenmo: 'I paid with Venmo', check: '🧾 Pay by check', payTo: 'Make checks payable to', mailTo: 'Mail to',
    memo: 'Write invoice #{n} on the memo line.', mailed: 'I mailed a check', day: 'Day paid', dayMailed: 'Day mailed', last4: 'Last 4 of the Venmo payment ID (optional)', checkNo: 'Check number (optional)', send: 'Send to GrayCo',
    cancel: 'Cancel', saving: 'Sending…', venmoHelp: 'Opens Venmo with the amount and the note filled in. If they are not, copy them from here. No extra fee.', noSignal: 'No connection — check your signal and try again, or call us at ',
    paused: 'Online payment is not available right now.', call: 'Questions? Call us at ', preview: 'Preview — only the customer can do this' },
  es: { venmo: 'Pagar con Venmo', venmoTo: 'Venmo', amount: 'Monto', note: 'Nota', copy: 'Copiar', copied: 'Copiado', paidVenmo: 'Ya pagué con Venmo', check: '🧾 Pagar con cheque', payTo: 'Cheque a nombre de', mailTo: 'Enviar por correo a',
    memo: 'Escriba factura #{n} en la línea de memo.', mailed: 'Ya envié un cheque', day: 'Día del pago', dayMailed: 'Día que lo envió', last4: 'Últimos 4 del ID del pago de Venmo (opcional)', checkNo: 'Número de cheque (opcional)', send: 'Enviar a GrayCo',
    cancel: 'Cancelar', saving: 'Enviando…', venmoHelp: 'Abre Venmo con el monto y la nota. Si no aparecen, cópielos de aquí. Sin cargo extra.', noSignal: 'Sin conexión — revise su señal e intente otra vez, o llámenos al ',
    paused: 'El pago en línea no está disponible ahora.', call: '¿Preguntas? Llámenos al ', preview: 'Vista previa — solo el cliente puede hacer esto' }
};
function poT(k){ var t = PO_TXT[LANG === 'es' ? 'es' : 'en']; return t[k] != null ? t[k] : PO_TXT.en[k]; }
function poToday(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function poCopy(text, btn){
  var done = function(){ var o = btn.textContent; btn.textContent = '✓ ' + poT('copied'); setTimeout(function(){ btn.textContent = o; }, 1500); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function(){ poCopyOld(text); done(); }); return; } } catch (e) {}
  poCopyOld(text); done();
}
function poCopyOld(text){ try { var t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); } catch (e) {} }
function poForm(x, e, method){
  var es = LANG === 'es', wrap = h('div', { class: 'po-form-wrap', hidden: true, 'data-po-form': method });
  var amt = h('input', { type: 'number', inputmode: 'decimal', step: '0.01', min: '0.01', 'data-po-amt': '1', value: (e.open || e.pay || x.balance || 0).toFixed(2) });
  var day = h('input', { type: 'date', 'data-po-day': '1', value: poToday(), max: poToday() });
  var ref = h('input', { type: 'text', inputmode: 'numeric', maxlength: method === 'venmo' ? '4' : '10', 'data-po-ref': '1', autocomplete: 'off' });
  var msg = h('div', { class: 'pp-msg', role: 'status', 'data-po-msg': '1' }), busy = false;
  var send = h('button', { type: 'button', class: 'btn gold', 'data-po-send': method, disabled: PREVIEW, text: poT('send'), on: { click: function(){
    if (busy || PREVIEW) return; busy = true; msg.className = 'pp-msg'; msg.textContent = poT('saving');
    ppPost({ action: 'report', invoiceId: x.id, method: method, amount: amt.value, date: day.value, ref: ref.value }).then(function(r){
      var j = r.data || {}; busy = false;
      if (j.ok) { msg.className = 'pp-msg good'; msg.textContent = j.say || ''; setTimeout(function(){ try { loadView(); } catch (z) {} }, 900); return; }
      msg.className = 'pp-msg bad'; msg.textContent = j.error || (poT('call') + OFFICE + '.');
    }, function(){ busy = false; msg.className = 'pp-msg bad'; msg.textContent = poT('noSignal') + OFFICE + '.'; });
  } } });
  wrap.appendChild(h('div', { class: 'po-form' }, [h('label', null, [poT('amount') + ' ($)', amt]), h('label', null, [method === 'venmo' ? poT('day') : poT('dayMailed'), day]),
    h('label', null, [method === 'venmo' ? poT('last4') : poT('checkNo'), ref])]));
  wrap.appendChild(h('div', { class: 'act' }, [send, h('button', { type: 'button', class: 'btn', text: poT('cancel'), on: { click: function(){ wrap.hidden = true; msg.textContent = ''; } } })]));
  wrap.appendChild(msg);
  return wrap;
}
function poParts(x, e, P){
  var notes = [], opts = [], es = LANG === 'es';
  if (!e) return { notes: notes, opts: opts };
  (e.reported || []).forEach(function(r){ notes.push(h('div', { class: 'pp-msg po-pend', 'data-po-pending': r.id, text: '⏳ ' + (es ? 'Usted nos dijo que pagó ' + usd(r.amount) + ' con ' + (r.method === 'venmo' ? 'Venmo' : 'cheque') + (r.date ? ' el ' + dt(r.date) : '') + '. La oficina lo está confirmando; la factura se marca pagada cuando se confirme.' : r.say) })); });
  if (e.notReceived) notes.push(h('div', { class: 'pp-msg bad', 'data-po-notrec': e.notReceived.id, text: es ? 'Todavía no hemos recibido su pago. Llámenos al ' + OFFICE + '.' : e.notReceived.say }));
  if (e.state !== 'payable' || !(e.open > 0)) return { notes: notes, opts: opts };
  if (e.venmo && e.venmo.url) {
    var vf = poForm(x, e, 'venmo');
    var link = PREVIEW ? h('span', { class: 'btn gold', 'aria-disabled': 'true', title: poT('preview'), 'data-po-venmo': x.id, text: poT('venmo') + ' · ' + usd(e.venmo.amount) })
      : h('a', { class: 'btn gold', href: e.venmo.url, target: '_blank', rel: 'noopener', 'data-po-venmo': x.id, text: poT('venmo') + ' · ' + usd(e.venmo.amount) });
    var cA = h('button', { type: 'button', class: 'btn', 'data-po-copy': 'amount', text: poT('copy'), on: { click: function(){ poCopy(e.venmo.amount.toFixed(2), cA); } } });
    var cN = h('button', { type: 'button', class: 'btn', 'data-po-copy': 'note', text: poT('copy'), on: { click: function(){ poCopy(e.venmo.note, cN); } } });
    opts.push(h('div', { class: 'po-opt', 'data-po-opt': 'venmo' }, [h('div', { class: 'act' }, [link]),
      h('div', { class: 'po-kv' }, [h('span', { text: poT('venmoTo') + ':' }), h('code', { 'data-po-handle': '1', text: '@' + e.venmo.handle })]),
      h('div', { class: 'po-kv' }, [h('span', { text: poT('amount') + ':' }), h('code', { 'data-po-amount': '1', text: e.venmo.amount.toFixed(2) }), cA]),
      h('div', { class: 'po-kv' }, [h('span', { text: poT('note') + ':' }), h('code', { 'data-po-note': '1', text: e.venmo.note }), cN]),
      h('div', { class: 'muted', style: 'font-size:13px', text: poT('venmoHelp') }),
      h('div', { class: 'act' }, [h('button', { type: 'button', class: 'btn', 'data-po-paid': 'venmo', disabled: PREVIEW, text: '✓ ' + poT('paidVenmo'), on: { click: function(){ vf.hidden = !vf.hidden; } } })]), vf]));
  }
  var C = P && P.check;
  if (C) {
    var cf = poForm(x, e, 'check');
    opts.push(h('div', { class: 'po-opt', 'data-po-opt': 'check' }, [h('div', { class: 'pp-msg muted', 'data-pp-check': '1', text: es ? 'Pague con cheque o llámenos al ' + OFFICE + '.' : 'Pay by check or call us at ' + OFFICE + '.' }),
      C.payTo ? h('div', { class: 'po-kv' }, [h('span', { text: poT('payTo') + ':' }), h('b', { 'data-po-payto': '1', text: C.payTo })]) : null,
      C.address ? h('div', { class: 'po-kv' }, [h('span', { text: poT('mailTo') + ':' }), h('span', { 'data-po-addr': '1', text: C.address })]) : null,
      x.number ? h('div', { class: 'muted', style: 'font-size:13px', text: poT('memo').replace('{n}', x.number) }) : null,
      C.note ? h('div', { class: 'muted', style: 'font-size:13px', 'data-po-cnote': '1', text: C.note }) : null,
      h('div', { class: 'act' }, [h('button', { type: 'button', class: 'btn', 'data-po-paid': 'check', disabled: PREVIEW, text: '✉️ ' + poT('mailed'), on: { click: function(){ cf.hidden = !cf.hidden; } } })]), cf].filter(Boolean)));
  }
  return { notes: notes, opts: opts };
}
"""

R = [(CSS_OLD, CSS_NEW), (PAID_OLD, PAID_NEW), (GATE_OLD, GATE_NEW), (END_OLD, END_NEW), (FN_ANCHOR, FN + FN_ANCHOR)]
for old, new in R:
    assert src.count(old) == 1, ('PAYOPTS (portal) anchor count', src.count(old), old[:90])
for old, new in R:
    src = src.replace(old, new)
open(P, 'w', encoding='utf-8').write(src)
print('PAYOPTS (portal): patched')
