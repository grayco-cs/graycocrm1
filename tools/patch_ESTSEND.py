#!/usr/bin/env python3
"""Idempotent patch ESTSEND (owner 12/18): estimates go to the customer the way the PM taps — and saving never sends.

Owner: "when we send estimate to a customer or a pdf it should be sent as a pdf in the text and a portal link if we click text or
email instead of post to portal or if we click send it has their automation which default is only portal and we can turn
automation texts on for text or email once we enter info on the jobs or they can mark they want texts and emails on portal when
they first get in instead of only portal" + "When we make estimate and save it as official it goes to portal automatically but
sometimes we save and still have to edit … also here just in case we want to one off text or email it."

  1. 📤 Send estimate sheet (patch ESTPDF openSend): 📤 Send (their choice — 📣 How they want to hear from us; Portal only by
     default) · 📋 Post to portal · 📲 Text customer (the stored PDF as MMS + a signed 30-day link, and the portal link —
     texts.js ?estsend=1) · ✉️ E-mail customer (the PDF attached + the portal link, send-email.js) · 📲 + ✉️ Text + e-mail.
     Every way stores the exact PDF first and puts the same PDF in the customer portal (portal approval as today).
  2. The estimate card (paintSlot): the same buttons; "⚠ Changed since vN went out — the customer has the older version"
     with 🔁 Re-send / re-post (never re-sent by itself).
  3. A save never posts or sends (patch ESTIN process): the background proposal maker only saves the PDF on the job;
     "📨 Send for approval now" still makes its one approval card.
Same edits in tools/estpdf_tail.js where its text has the anchor. A second run prints "already patched".
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
PATH = [a for a in sys.argv[1:] if not a.startswith('--')][0] if [a for a in sys.argv[1:] if not a.startswith('--')] else os.path.join(HERE, '..', 'index.html')
MARK = '/* patch ESTSEND */'
src = open(PATH, encoding='utf-8').read()
if MARK in src:
    print('ESTSEND: already patched'); sys.exit(0)

EDITS = []
def E(old, new, label): EDITS.append((old, new, label))

# ── 3. ESTIN: a save makes the PDF on the job only ──
E("""    var old = st.reqId && st.sig !== sig && st.state === 'waiting' ? call(SIGN_FN, { action: 'void', id: st.reqId }) : Promise.resolve(null);""",
  """    /* patch ESTSEND (owner 12/18: "sometimes we save and still have to edit"): a SAVE only makes the PDF on the job (inside the CRM) — never
       the portal, never a send. 📋 Post to portal / 📲 Text / ✉️ E-mail / 📤 Send on the estimate do (a person's tap); "📨 Send for approval
       now" (estinNow / force) still makes its ONE approval card. */
    if (!force && e.estinNow !== true) { setEst(e.id, { estin: { sig: sig, state: 'ready', reason: 'PDF saved on the job — not in the portal, not sent (use the send buttons on the estimate)', at: nowIso(), pid: p.id, docId: docId, ref: f.ref, reqId: st.reqId || '' } }); S.made++; note('Proposal PDF for "' + s(e.name) + '" saved on the job (not posted, not sent)'); delete S.busy[e.id]; return { ok: true, state: 'ready', pid: p.id }; }   /* patch ESTSEND */
    var old = st.reqId && st.sig !== sig && st.state === 'waiting' ? call(SIGN_FN, { action: 'void', id: st.reqId }) : Promise.resolve(null);""", 'ESTIN save never posts')
E("""estinWaiting: true, internalNote: 'Waiting for approval — not in portal', noNotice: true""",
  """estinWaiting: true, internalNote: (force || e.estinNow === true) ? 'Waiting for approval — not in portal' : 'Saved — not in the portal, not sent', noNotice: true""", 'ESTIN doc note')
E("""'Proposal comes after 10 quiet minutes'""", """'The PDF is saved on the job after 10 quiet minutes — nothing goes to the customer until a send button is tapped'""", 'AUTOPANEL4 words')

# ── ESTPDF: a text send counts as sent / in the portal ──
E("""function inPortal(e){ return versions(e).some(function(v){ return /^(crm-email|upload|""",
  """function inPortal(e){ return versions(e).some(function(v){ return /^(crm-email|crm-text|upload|""", 'inPortal + crm-text')

# ── 1. the sheet ──
E("""    '<label for="gcep-body">Message</label><textarea id="gcep-body" rows="7" data-body>' + esc(defaultBody(e, p, v)) + '</textarea>' +""",
  """    '<label for="gcep-body">Message</label><textarea id="gcep-body" rows="7" data-body>' + esc(defaultBody(e, p, v)) + '</textarea>' +
    '<label for="gcep-ph">Mobile for 📲 Text</label><input id="gcep-ph" type="tel" inputmode="tel" autocomplete="off" data-ph value="' + esc(s(prof.phone || v.phone)) + '">' +   /* patch ESTSEND */
    '<label for="gcep-tx">Text message (the PDF and the portal link are added)</label><input id="gcep-tx" type="text" data-tx maxlength="300" value="' + esc(textDefault(e, p, v)) + '">' +""", 'sheet: mobile + text')
E("""    '<div class="gcep-msg" data-m aria-live="polite"></div><div class="row"><button type="button" class="gcep-b" data-x>Cancel</button><button type="button" class="gcep-b pri" data-send>📤 Send estimate</button></div>');""",
  """    '<div class="gcep-msg" data-m aria-live="polite"></div>' + howHtml(opts) + '<div class="row"><button type="button" class="gcep-b" data-x>Cancel</button></div>');   /* patch ESTSEND: the ways to send */""", 'sheet: buttons')

OLD_CLICK_HEAD = """  q('[data-send]').onclick = function(){
    if (W._gcLowBid && W._gcLowBid.gate && !ov.__lbOk) { var _lbSync = true, _lbNow = false; W._gcLowBid.gate({ est: e, action: 'send' }, function(){ if (_lbSync) { _lbNow = true; return; } ov.__lbOk = true; q('[data-send]').click(); }); _lbSync = false; if (!_lbNow) return; }   /* patch LOWBID: a low bid is warned about first (never blocked); no flags → sends straight on */
    var b = q('[data-send]'); b.disabled = true;
    var o = { to: s(q('[data-to]').value), cc: s(q('[data-cc]').value), subject: s(q('[data-subj]').value), body: String(q('[data-body]').value || ''), portal: true, features: readFeatures(ov), design: s(q('[data-design]').value) || 'simple', fromEmail: q('[data-from]') ? s(q('[data-from]').value) : '' };
    send(e.id, o, msg).then(function(r){ if (r && r.ok) { later(function(){ ov.remove(); }, 1200); if (typeof opts.after === 'function') opts.after(r); } else b.disabled = false; }, function(err){ b.disabled = false; msg(s(err && err.message) || 'Not sent — try again.', true); });
  };
  return ov;
}"""
NEW_CLICK = """  /* patch ESTSEND: 📤 Send (their choice) · 📋 Post to portal · 📲 Text · ✉️ E-mail ([data-send], as before) · 📲 + ✉️ both */
  var autoCh = function(){ return reachOf(p); };
  var allBtns = function(on){ Array.prototype.forEach.call(ov.querySelectorAll('[data-send],[data-ch],[data-auto]'), function(x){ x.disabled = !on; }); };
  var goSend = function(how){
    if (W._gcLowBid && W._gcLowBid.gate && !ov.__lbOk) { var _lbSync = true, _lbNow = false; W._gcLowBid.gate({ est: e, action: 'send' }, function(){ if (_lbSync) { _lbNow = true; return; } ov.__lbOk = true; goSend(how); }); _lbSync = false; if (!_lbNow) return; }   /* patch LOWBID: a low bid is warned about first (never blocked); no flags → sends straight on */
    var ch = how === 'auto' ? autoCh() : how === 'both' ? ['email', 'text'] : how === 'portal' ? [] : [how];
    allBtns(false);
    var o = { to: s(q('[data-to]').value), cc: s(q('[data-cc]').value), subject: s(q('[data-subj]').value), body: String(q('[data-body]').value || ''), portal: true, features: readFeatures(ov), design: s(q('[data-design]').value) || 'simple', fromEmail: q('[data-from]') ? s(q('[data-from]').value) : '',
      channels: ch, auto: how === 'auto', phone: q('[data-ph]') ? s(q('[data-ph]').value) : '', text: q('[data-tx]') ? s(q('[data-tx]').value) : '' };
    send(e.id, o, msg).then(function(r){ if (r && r.ok) { later(function(){ ov.remove(); }, 1600); if (typeof opts.after === 'function') opts.after(r); } else allBtns(true); }, function(err){ allBtns(true); msg(s(err && err.message) || 'Not sent — try again.', true); });
  };
  q('[data-send]').onclick = function(){ goSend('email'); };
  Array.prototype.forEach.call(ov.querySelectorAll('[data-ch]'), function(x){ x.onclick = function(){ goSend(x.getAttribute('data-ch')); }; });
  q('[data-auto]').onclick = function(){ goSend('auto'); };
  var paintAuto = function(){ var l = q('[data-auto-l]'); if (l) l.textContent = reachLabel(autoCh()); };
  paintAuto(); try { if (W._gcContactPref && W._gcContactPref.load) Promise.resolve(W._gcContactPref.load()).then(paintAuto, function(){}); } catch (x) {}
  if (opts.only) { var f0 = ov.querySelector(opts.only === 'email' ? '[data-send]' : opts.only === 'auto' ? '[data-auto]' : '[data-ch="' + opts.only + '"]'); if (f0) { try { f0.focus(); f0.scrollIntoView({ block: 'nearest' }); } catch (x) {} } }
  return ov;
}
/* patch ESTSEND helpers: the customer's delivery choice (the SAME setting as 📣 How they want to hear from us on the job — the server reads
   it the same way, _lib/custreach.js keysFor): [] = Portal only (the default) · ['text'] · ['email'] · both */
function reachOf(p){
  try {
    var CPx = W._gcContactPref, ppl = (CPx && CPx._cp && CPx._cp.people) || {}; if (!p || !CPx) return [];
    var nm = low(p.client || p.customer || p.clientName), c = arr(crm().customers).filter(function(x){ return x.deleted !== true && ((s(x.id) && s(x.id) === s(p.customerId)) || (nm && low(x.name || x.company) === nm)); })[0] || null, keys = [];
    if (c) { if (s(c.id)) keys.push(CPx.pkey('customer', c.id)); if (s(c.name || c.company)) keys.push(CPx.pkey('customer', c.name || c.company)); }
    if (s(p.client)) keys.push(CPx.pkey('customer', p.client)); keys.push(CPx.pkey('job', p.id));
    for (var i = 0; i < keys.length; i++) { var rc = ppl[keys[i]] && ppl[keys[i]].reach, l = rc && Array.isArray(rc.ch) ? rc.ch : []; if (l.length) return ['text', 'email'].filter(function(x){ return l.indexOf(x) >= 0; }); }
  } catch (x) { warn(x); }
  return [];
}
function reachLabel(ch){ return 'their choice: ' + (!ch.length ? 'Portal only' : ch.length === 2 ? 'Text + e-mail (+ portal)' : ch[0] === 'text' ? 'Text (+ portal)' : 'E-mail (+ portal)'); }
function howHtml(opts){
  var on = s(opts && opts.only), b = function(attr, lab, k){ return '<button type="button" class="gcep-b' + (on === k ? ' pri' : '') + '" ' + attr + '>' + lab + '</button>'; };
  return '<div class="gcep-how" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:12px">' +
    '<button type="button" class="gcep-b' + (!on || on === 'auto' ? ' pri' : '') + '" data-auto style="grid-column:1/-1">📤 Send — <span data-auto-l>their choice: Portal only</span></button>' +
    b('data-ch="portal"', '📋 Post to portal', 'portal') + b('data-ch="text"', '📲 Text customer', 'text') + b('data-send', '✉️ E-mail customer', 'email') + b('data-ch="both"', '📲 + ✉️ Text + e-mail', 'both') + '</div>' +
    '<div class="sub" style="margin-top:6px">📤 Send follows how this customer wants to hear from us (📣 on the job: Portal only unless staff or the customer turned texts / e-mails on). 📲 Text and ✉️ E-mail carry the PDF and the link to it in their portal. Every way puts the same PDF in their portal.</div>';
}
function textDefault(e, p, v){ var first = s(v.contact || v.name).split(/\\s+/)[0]; return 'Hi' + (first ? ' ' + first : '') + ', here is your GrayCo estimate for ' + scrub(s(e.name || (p && p.name) || 'your project'), wordsFor(e, p)) + '.'; }
/* what the customer was sent, as one fingerprint (lines, totals, scope, the PDF they see) — a later change shows "older version" */
function contentSig(e){
  try {
    var L = (Array.isArray(e && e.lines) ? e.lines : Array.isArray(e && e.mats) ? e.mats : []).map(function(x){ x = x || {}; return [s(x.desc || x.name || x.description), num(x.qty), num(x.charge || x.price || x.total || x.sell), s(x.unit)].join('~'); });
    var t = JSON.stringify([s(e.name), num(e.totalCharge), L, s(e.scopeText || (e.scope && e.scope.text)), s(e.sourceRef), s(e.customerSees)]), h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
    return 'c' + (h >>> 0).toString(36) + '.' + t.length;
  } catch (x) { return ''; }
}
function sendBtns(again){
  return '<button type="button" class="gcep-sm" data-ep="send" data-only="auto" style="font-weight:700">📤 Send' + (again ? ' again' : '') + '</button><button type="button" class="gcep-sm" data-ep="send" data-only="portal">📋 Post to portal</button>' +
    '<button type="button" class="gcep-sm" data-ep="send" data-only="text">📲 Text customer</button><button type="button" class="gcep-sm" data-ep="send" data-only="email">✉️ E-mail customer</button><button type="button" class="gcep-sm" data-ep="send" data-only="both">📲 + ✉️ Both</button>';
}"""
E(OLD_CLICK_HEAD, NEW_CLICK, 'sheet: the sends')

# ── the send itself: e-mail and / or text and / or portal only ──
OLD_SEND_A = """  if (!/^[^@\\s,;]+@[^@\\s,;]+\\.[a-z]{2,}$/i.test(s(o.to).split(/[,;\\s]+/)[0] || '')) { msg('Check the "To" address.', true); return Promise.resolve({ ok: false, error: 'to' }); }
  if (!s(o.subject) || !s(o.body)) { msg('Add a subject and a message.', true); return Promise.resolve({ ok: false, error: 'subject' }); }
  if (S.busy) return Promise.resolve({ ok: false, error: 'busy' });
  S.busy = true;
  var p = ensureJob(e), l = leadOf(e, p), file = null, pdfHow = '';"""
NEW_SEND_A = """  /* patch ESTSEND: which ways — o.channels ⊂ ['email','text'] (none = 📋 portal only); no channels given = e-mail (as before) */
  var ch = Array.isArray(o.channels) ? o.channels.filter(function(x){ return x === 'email' || x === 'text'; }) : ['email'], wantMail = ch.indexOf('email') >= 0, wantText = ch.indexOf('text') >= 0;
  var ph = s(o.phone).replace(/\\D/g, '').replace(/^1(?=\\d{10}$)/, '');
  if (wantMail && !/^[^@\\s,;]+@[^@\\s,;]+\\.[a-z]{2,}$/i.test(s(o.to).split(/[,;\\s]+/)[0] || '')) { msg('Check the "To" address.', true); return Promise.resolve({ ok: false, error: 'to' }); }
  if (wantMail && (!s(o.subject) || !s(o.body))) { msg('Add a subject and a message.', true); return Promise.resolve({ ok: false, error: 'subject' }); }
  if (wantText && ph.length !== 10) { msg('Add the customer\\'s 10-digit mobile number for the text.', true); return Promise.resolve({ ok: false, error: 'phone' }); }
  if (S.busy) return Promise.resolve({ ok: false, error: 'busy' });
  S.busy = true;
  var p = ensureJob(e), l = leadOf(e, p), file = null, pdfHow = '', mj = null, tj = null, csig = contentSig(e);"""
E(OLD_SEND_A, NEW_SEND_A, 'send: checks')
OLD_SEND_B = """  }).then(function(f){
    file = f;
    msg('Sending from ' + (s(o.fromEmail) || myEmail()) + '…');
    var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14202E;white-space:pre-wrap">' + esc(o.body) + '</div>';
    return call('send-email', { mode: 'estimate', estId: e.id, pid: p ? p.id : '', leadId: l ? l.id : '', to: o.to, cc: o.cc, subject: o.subject, html: html, fromName: meName(), customer: s(p && p.client), fromEmail: s(o.fromEmail), estimator: s(e.estimator || e.by),
      pdf: { ref: f.ref, sha256: f.sha256, name: f.name } });
  }).then(function(j){
    if (!j || !j.ok) { var er = new Error(j && j.blocked ? BLOCK : ('Not sent: ' + s(j && j.error || 'try again'))); er.block = !!(j && j.blocked); throw er; }
    if (j.paused) { var ep = new Error('Data-entry mode is on — nothing goes to customers, so it was not sent.'); throw ep; }
    var rec = j.sent || {}, ver = +rec.version || ((versions(e).slice(-1)[0] || {}).version || 0) + 1, at = nowIso();
    var row = { id: s(rec.id) || uid('es_'), ref: file.ref, sha256: file.sha256, size: file.size, version: ver, status: j.held ? 'held' : 'sent', sentAt: j.held ? '' : at, heldAt: j.held ? at : '', releaseAt: s(j.releaseAt),
      sentTo: s(o.to), cc: s(o.cc), sentBy: meName(), sentByEmail: myEmail(), from: s(j.from), via: 'crm-email', method: 'crm-email', name: file.name, how: pdfHow, design: s(o.design) || 'simple' };
    S.sends++; note('sent ' + s(e.name) + ' v' + ver + (j.held ? ' (held)' : ''));
    return afterSent(e, p, l, row, o, '📤 Estimate "' + s(e.name) + '" e-mailed from the CRM to ' + s(o.to) + ' (PDF v' + ver + (j.held ? ', goes out 7:00 AM' : '') + ')').then(function(pr){
      msg(j.held ? '⏰ Saved in the CRM — it goes to ' + s(o.to) + ' at 7:00 AM (v' + ver + ').' : '✅ Sent to ' + s(o.to) + ' — PDF v' + ver + ' is in the CRM.' + (pr && pr.ok ? ' Waiting for the portal approval.' : ''));
      toast(j.held ? '⏰ Estimate saved — goes out 7:00 AM (customer quiet hours).' : '📤 Estimate sent — the PDF is on the job.');
      S.busy = false;
      return { ok: true, version: ver, held: !!j.held, ref: file.ref, sha256: file.sha256, docId: s(S.lastDocId), portal: pr };   /* WKSTALE2: send's answer reads the job-file id afterSent kept (it was a ReferenceError after the e-mail went) */
    });
  }).catch(function(err){"""
NEW_SEND_B = """  }).then(function(f){
    file = f;
    if (!wantMail) return null;   /* patch ESTSEND */
    msg('Sending from ' + (s(o.fromEmail) || myEmail()) + '…');
    var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14202E;white-space:pre-wrap">' + esc(o.body) + '</div>';
    return call('send-email', { mode: 'estimate', estId: e.id, pid: p ? p.id : '', leadId: l ? l.id : '', to: o.to, cc: o.cc, subject: o.subject, html: html, fromName: meName(), customer: s(p && p.client), fromEmail: s(o.fromEmail), estimator: s(e.estimator || e.by),
      pdf: { ref: f.ref, sha256: f.sha256, name: f.name } }).then(function(j){
      if (!j || !j.ok) { var er = new Error(j && j.blocked ? BLOCK : ('Not sent: ' + s(j && j.error || 'try again'))); er.block = !!(j && j.blocked); throw er; }
      if (j.paused) { var ep = new Error('Data-entry mode is on — nothing goes to customers, so it was not sent.'); throw ep; }
      mj = j; return j;
    });
  }).then(function(){
    /* patch ESTSEND: 📲 the exact stored PDF (MMS + a signed 30-day link) and the portal link, from the GrayCo number (texts.js ?estsend=1) */
    if (!wantText) return null;
    if (!p) { var er1 = new Error('A text needs the job — not texted.'); throw er1; }
    msg('Texting the PDF and the portal link…');
    return call('texts?estsend=1', { estId: e.id, pid: p.id, leadId: l ? l.id : '', to: ph, text: s(o.text), auto: o.auto === true, pdf: { ref: file.ref, sha256: file.sha256, name: file.name } }).then(function(j){
      if (j && j.ok) { tj = j; return j; }
      if (mj) { tj = { ok: false, error: s(j && j.error) || 'not texted' }; return tj; }   /* the e-mail went: say the text did not */
      var er = new Error(j && j.blocked ? BLOCK : (j && j.paused ? 'Data-entry mode is on — the text was not sent.' : 'Not texted: ' + s(j && j.error || 'try again'))); er.block = !!(j && j.blocked); throw er;
    });
  }).then(function(){
    var j = mj || (tj && tj.ok ? tj : null) || {}, rec = (mj && mj.sent) || (tj && tj.ok && tj.sent) || {}, held = !!((mj && mj.held) || (tj && tj.ok && tj.held));
    var sentCh = [mj ? 'email' : '', tj && tj.ok ? 'text' : ''].filter(Boolean), via = mj ? 'crm-email' : sentCh.length ? 'crm-text' : 'portal';
    var ver = +rec.version || ((versions(e).slice(-1)[0] || {}).version || 0) + 1, at = nowIso(), textTo = tj && tj.ok ? 'text (…' + ph.slice(-4) + ')' : '';
    var row = { id: s(rec.id) || uid('es_'), ref: file.ref, sha256: file.sha256, size: file.size, version: ver, status: held ? 'held' : 'sent', sentAt: held ? '' : at, heldAt: held ? at : '', releaseAt: s(j.releaseAt),
      sentTo: mj ? s(o.to) : textTo, cc: mj ? s(o.cc) : '', sentBy: meName(), sentByEmail: myEmail(), from: s(mj && mj.from), via: via, method: via, name: file.name, how: pdfHow, design: s(o.design) || 'simple',
      channels: sentCh.concat(['portal']), textTo: textTo, auto: o.auto === true, contentSig: csig };   /* patch ESTSEND */
    S.sends++; note('sent ' + s(e.name) + ' v' + ver + ' by ' + (sentCh.join(' + ') || 'portal') + (held ? ' (held)' : ''));
    var line = via === 'crm-email' && !textTo ? '📤 Estimate "' + s(e.name) + '" e-mailed from the CRM to ' + s(o.to) + ' (PDF v' + ver + (held ? ', goes out 7:00 AM' : '') + ')'
      : '📤 Estimate "' + s(e.name) + '" ' + (sentCh.length ? 'sent from the CRM by ' + sentCh.map(function(c){ return c === 'email' ? 'e-mail to ' + s(o.to) : 'text (PDF + portal link)'; }).join(' and ') : 'put in the customer portal from the CRM') + ' (PDF v' + ver + (held ? ', goes out 7:00 AM' : '') + ')';
    return afterSent(e, p, l, row, o, line).then(function(pr){
      var tw = tj && tj.ok ? (tj.held ? '⏰ The text goes at 7:00 AM (automatic texts go 7 AM–6 PM).' : '📲 Texted the PDF' + (tj.mms === false ? ' link' : '') + ' + the portal link.') : '', tbad = wantText && !(tj && tj.ok);
      if (via === 'crm-email' && !wantText) msg(held ? '⏰ Saved in the CRM — it goes to ' + s(o.to) + ' at 7:00 AM (v' + ver + ').' : '✅ Sent to ' + s(o.to) + ' — PDF v' + ver + ' is in the CRM.' + (pr && pr.ok ? ' Waiting for the portal approval.' : ''));
      else if (via === 'portal') msg('📋 Posted for the customer portal — PDF v' + ver + ' is in the CRM.' + (pr && pr.ok ? ' It shows once the portal approval is given.' : '') + ' Nothing was e-mailed or texted.');
      else msg([mj ? (mj.held ? '⏰ The e-mail goes at 7:00 AM.' : '✅ E-mailed to ' + s(o.to) + '.') : '', tw, tbad ? '⚠ The text did not go: ' + s(tj && tj.error) : '', 'PDF v' + ver + ' is in the CRM.'].filter(Boolean).join(' '), tbad);
      toast(via === 'portal' ? '📋 Estimate posted for the portal — nothing e-mailed or texted.' : held ? '⏰ Estimate saved — goes out 7:00 AM (customer quiet hours).' : '📤 Estimate sent — the PDF is on the job.');
      S.busy = false;
      return { ok: true, version: ver, held: held, ref: file.ref, sha256: file.sha256, docId: s(S.lastDocId), portal: pr, channels: sentCh, via: via, text: tj, mail: mj };   /* WKSTALE2: send's answer reads the job-file id afterSent kept (it was a ReferenceError after the e-mail went) */
    });
  }).catch(function(err){"""
E(OLD_SEND_B, NEW_SEND_B, 'send: the ways')

# ── 2. the card ──
E("""      h += '<button type="button" class="gcep-sm" data-ep="send">📤 Send again</button>';   /* ESTSEND2 */""",
  """      h += sendBtns(true);   /* ESTSEND2 · patch ESTSEND: the ways to send, right on the estimate */
      if (c.contentSig && contentSig(e) !== c.contentSig) h += '<div class="w" data-ep-old style="flex-basis:100%">⚠ Changed since v' + esc(c.version) + ' went out (' + esc(fmtDay(c.sentAt || c.heldAt)) + ') — the customer has the older version. <button type="button" class="gcep-sm" data-ep="send" data-only="' + (Array.isArray(c.channels) && c.channels.indexOf('text') >= 0 && c.channels.indexOf('email') < 0 ? 'text' : Array.isArray(c.channels) && c.channels.length === 1 ? 'portal' : 'auto') + '">🔁 Re-send / re-post</button></div>';   /* never re-sent by itself */""", 'card: buttons + older version')
E("""      h += '<span class="gcep-ns">Not sent yet</span><button type="button" class="gcep-sm" data-ep="send">📤 Send estimate</button><button type="button" class="gcep-sm" data-ep="upsent">📎 Upload the estimate I sent</button>';""",
  """      h += '<span class="gcep-ns">Not sent yet</span>' + sendBtns(false) + '<button type="button" class="gcep-sm" data-ep="upsent">📎 Upload the estimate I sent</button>';   /* patch ESTSEND */""", 'card: not sent buttons')
E("""else if (a === 'send') openSend(estId); else if (a === 'upsent')""",
  """else if (a === 'send') openSend(estId, { only: s(b.getAttribute('data-only')) }); else if (a === 'upsent')""", 'card: click')

# ── the automations list: the proposal maker's words (index.html carries _lib/automations.js word for word — patch AUTOREGSYNC) ──
AUTO_OLD = 'stores it on the job (a bidding job if it has none) and puts ONE "Put proposal in customer portal + send" item on ✅ Approvals. Sends nothing by itself. OFF: nothing runs in the background; "📨 Send for approval now", uploads and 📤 Send estimate still make it.'
AUTO_NEW = 'stores it on the job (a bidding job if it has none). A save never posts it or sends it (owner 12/18: "sometimes we save and still have to edit") — 📋 Post to portal, 📲 Text customer, ✉️ E-mail customer or 📤 Send on the estimate do. Sends nothing by itself. OFF: nothing runs in the background; "📨 Send for approval now" (ONE "Put proposal in customer portal + send" item on ✅ Approvals), uploads and 📤 Send estimate still make it.'
E(AUTO_OLD, AUTO_NEW, 'automations row words')
if '--check' in sys.argv:
    for old, new, label in EDITS: print(src.count(old), label)
    sys.exit(0)
for old, new, label in EDITS:
    n = src.count(old)
    assert n == 1, ('ESTSEND anchor count != 1', label, n)
for old, new, label in EDITS:
    src = src.replace(old, new)
# the marker: on the ESTPDF send sheet's first line
first = "function openSend(estId, opts){"
assert src.count(first) == 1, 'ESTSEND: openSend'
src = src.replace(first, first + '   ' + MARK, 1)
open(PATH, 'w', encoding='utf-8').write(src)

touched = []
AP = os.path.join(HERE, '..', 'netlify', 'functions', '_lib', 'automations.js')
if os.path.exists(AP):
    a = open(AP, encoding='utf-8').read()
    if a.count(AUTO_OLD) == 1 and AUTO_NEW not in a: open(AP, 'w', encoding='utf-8').write(a.replace(AUTO_OLD, AUTO_NEW)); touched.append('_lib/automations.js')
for tn in ['estpdf_tail.js']:
    tp = os.path.join(HERE, tn)
    if not os.path.exists(tp): continue
    t = open(tp, encoding='utf-8').read(); t0 = t
    for old, new, label in EDITS:
        if t.count(old) == 1 and new not in t: t = t.replace(old, new)
    if t != t0 and MARK not in t and t.count(first) == 1: t = t.replace(first, first + '   ' + MARK, 1)
    if t != t0: open(tp, 'w', encoding='utf-8').write(t); touched.append(tn)
print('ESTSEND: patched', PATH, '|', len(EDITS), 'edits | tools updated:', ', '.join(touched) or 'none')
