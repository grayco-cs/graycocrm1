/* phonetext.js — patch PHONETEXT (staff CRM only): every phone link (tel: / sms:) opens a small menu
     [📞 Call] [💬 Text from GrayCo number] [📋 Copy]
   Owner 12/14 (screenshot of the green "📱 601…" link on a job): "if I click the phone I should be able to text them from our texting number."
   · 💬 opens an in-CRM compose box: "Hi <first name>, " prefilled, optional starters (no prices / dates), the From number, the last
     texts with this number, and "Log on" (the job / customer / lead — or, for a sub's number, only the sub / vendor: a sub's texts never
     go on a customer's record). Send → netlify/functions/texts.js?send=1 { manual: true, rec } (the company's existing Twilio setup) —
     signed with the sender's first name, saved on Job Messages + the job's 💬 timeline (+ the lead's conversation) under the staff
     member's name; their reply comes back to the CRM the usual way (missed-call.js?event=sms).
   · Texting not set up (TWILIO_* missing on Netlify) → "Texting not set up yet — Admin → Connections", Call / Copy still work.
   · STOP → "This number opted out" (no Send). A customer who declined texts on the contract → the reason, no Send.
   · 8 PM – 8 AM in THEIR time (address state, else area code, else Central) → "It's late for <name> — Send anyway / Schedule for 8 AM".
     The company's 7 PM – 7 AM Central hold (patch CUSTQUIET) still applies to "Send anyway".
   · A person sending by hand is allowed in data-entry mode (nothing automatic). No timers, no polling: one check when the box opens.
   · 📞 Call runs the link's own click (so any call logging on it still happens). Pure helpers: phonetext-core.js (window.GCPhoneText).
   API: window._gcPhoneText = { open(phone, opts), menu(link), compose(phone, opts), _state } */
(function(){
'use strict';
var W = window, D = document;
if (W._gcPhoneText) return;
var PT = W.GCPhoneText;
if (!PT) return;
var FN = '/.netlify/functions/texts';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function escRaw(v){ return (v == null ? '' : String(v)).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function arr(v){ return Array.isArray(v) ? v : []; }
function now(){ return typeof W.__GC_PT_NOW__ === 'function' ? W.__GC_PT_NOW__() : Date.now(); }
function signedIn(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return false; } }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function marketingOnly(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.marketing && W.__GC_AUTH__.marketing() && !isAdmin()); } catch (e) { return false; } }
function staff(){ return signedIn() && !marketingOnly(); }
function me(){ try { var u = (W._crm && (W._crm.currentUser || W._crm.user)) || {}; return s(u.name) || s(W.__GC_AUTH__.email()).split('@')[0]; } catch (e) { return ''; } }
function phoneOfHref(h){ var m = /^(tel|sms):([^?;,]*)/i.exec(s(h)); return m ? PT.d10(decodeURIComponent(m[2])) : ''; }
function msgs(){ try { return arr(JSON.parse(localStorage.getItem('gc_job_messages') || '[]')); } catch (e) { return []; } }
function keepMsg(m){ try { var l = msgs(); if (!l.some(function(x){ return x && x.id === m.id; })) { l.push(m); localStorage.setItem('gc_job_messages', JSON.stringify(l)); } } catch (e) {} }
function j(path, opts){
  return W.fetch(path, opts).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); },
    function(e){ return { error: 'Cannot reach the server (' + s(e && e.message) + ').', __status: 0 }; });
}
function toast(msg, bad){
  try { var t = D.createElement('div'); t.className = 'gcpt-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.textContent = msg; D.body.appendChild(t);
    ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 4500); } catch (e) {}
}
function css(){
  if (D.getElementById('gcpt-css')) return;
  var st = D.createElement('style'); st.id = 'gcpt-css';
  st.textContent = ''   /* all at the very top (the order they are added keeps the dim behind the menu): a full-screen page hid the menu, so Call did nothing */
    + '.gcpt-menu{position:fixed;z-index:2147483647;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.18);padding:8px;min-width:230px;max-width:calc(100vw - 32px);font:14px Arial,sans-serif;box-sizing:border-box}'
    + '.gcpt-menu .h{font:700 13px Arial,sans-serif;color:#374151;padding:4px 6px 8px;overflow-wrap:anywhere}'
    + '.gcpt-menu button{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;border:0;background:#fff;color:#111827;border-radius:8px;padding:8px 10px;font:600 15px Arial,sans-serif;cursor:pointer;text-align:left}'
    + '.gcpt-menu button:hover,.gcpt-menu button:focus-visible{background:#f0fdf4;outline:none}'
    + '.gcpt-menu button[aria-disabled="true"]{color:#6b7280;cursor:default;background:#fff}'
    + '.gcpt-menu .why{font:12px Arial,sans-serif;color:#92400e;padding:0 10px 6px 38px}'
    + '.gcpt-back{position:fixed;inset:0;z-index:2147483647;background:rgba(17,24,39,.35)}'
    + '.gcpt-box{position:fixed;z-index:2147483647;left:50%;top:50%;transform:translate(-50%,-50%);width:min(480px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;color:#111827;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.25);padding:16px;box-sizing:border-box;font:14px Arial,sans-serif}'
    + '.gcpt-box h3{margin:0 0 2px;font:800 17px Arial,sans-serif;color:#14532d;padding-right:44px;overflow-wrap:anywhere}'
    + '.gcpt-box .x{position:absolute;right:8px;top:8px;min-width:44px;min-height:44px;border:0;background:transparent;font-size:18px;cursor:pointer;color:#374151}'
    + '.gcpt-box .sub{color:#4b5563;font-size:13px;margin-bottom:10px}'
    + '.gcpt-box label{display:block;font:700 12px Arial,sans-serif;color:#374151;margin:8px 0 4px}'
    + '.gcpt-box select,.gcpt-box textarea{display:block;width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font:15px Arial,sans-serif;color:#111827;background:#fff}'
    + '.gcpt-box select{min-height:44px}.gcpt-box textarea{min-height:96px;resize:vertical}'
    + '.gcpt-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}'
    + '.gcpt-chip{border:1px solid #cbd5e1;background:#f8fafc;color:#1f2937;border-radius:999px;padding:6px 10px;min-height:36px;font:600 13px Arial,sans-serif;cursor:pointer}'
    + '.gcpt-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}'
    + '.gcpt-b{flex:1 1 40%;min-height:46px;border-radius:9px;border:1px solid #166534;background:#fff;color:#14532d;font:700 15px Arial,sans-serif;cursor:pointer;padding:8px 10px}'
    + '.gcpt-b.pri{background:#166534;color:#fff}.gcpt-b[disabled]{opacity:.5;cursor:not-allowed}'
    + '.gcpt-note{font-size:12px;color:#4b5563;margin-top:6px}'
    + '.gcpt-warn{margin-top:10px;padding:10px;border-radius:10px;border:2px solid #f59e0b;background:#fffbeb;color:#78350f;font-weight:700}'
    + '.gcpt-stop{margin-top:10px;padding:10px;border-radius:10px;border:2px solid #fca5a5;background:#fef2f2;color:#991b1b;font-weight:700}'
    + '.gcpt-info{margin-top:10px;padding:8px 10px;border-radius:10px;background:#f8fafc;border:1px solid #e5e7eb;color:#374151;font-size:13px}'
    + '.gcpt-thread{margin-top:8px;max-height:150px;overflow:auto;border:1px solid #e5e7eb;border-radius:8px;padding:6px;background:#f9fafb}'
    + '.gcpt-m{margin:4px 0;padding:6px 8px;border-radius:8px;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:88%}'
    + '.gcpt-m.out{margin-left:auto;background:#dcfce7}.gcpt-m.in{background:#fff;border:1px solid #e5e7eb}.gcpt-m small{display:block;color:#6b7280;font-size:11px}'
    + '.gcpt-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483647;background:#fff;color:#14532d;border:1px solid #86efac;padding:10px 16px;border-radius:10px;font:700 14px Arial,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}'
    + '.gcpt-toast.bad{color:#991b1b;border-color:#fca5a5;background:#fef2f2}'
    + '@media (max-width:640px){.gcpt-menu{left:16px!important;right:16px;top:auto!important;bottom:calc(16px + env(safe-area-inset-bottom,0px));min-width:0;width:auto}'
    + '.gcpt-box{left:0;right:0;top:auto;bottom:0;transform:none;width:100%;max-height:92vh;border-radius:16px 16px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}}';
  (D.head || D.documentElement).appendChild(st);
}

/* ── the info the box needs (once per open) ── */
var INFO = {};
function info(ph, force){
  var c = INFO[ph];
  if (!force && c && now() - c.t < 60000) return Promise.resolve(c.o);
  return j(FN + '?phonetext=1&to=' + encodeURIComponent(ph)).then(function(o){ if (o && o.ok) INFO[ph] = { o: o, t: now() }; return o; });
}
function recordsFor(ph){ try { return PT.matchRecords(W._crm || {}, ph); } catch (e) { return []; } }

/* ── the menu ── */
var OPEN = null, BYPASS = null;
function closeAll(){ if (OPEN) { try { OPEN.forEach(function(el){ el.remove(); }); } catch (e) {} OPEN = null; } D.removeEventListener('keydown', onKey, true); ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach(function(k){ W.removeEventListener(k, away, true); }); }
/* patch PHONEMENU (owner 12/23: "popup in way"): a click, tap or scroll anywhere else closes the box, and still does its own job */
function away(e){ if (OPEN && !(e.target && OPEN[1].contains(e.target))) closeAll(); }
function onKey(e){ if (e.key === 'Escape' && OPEN) { e.stopImmediatePropagation(); e.preventDefault(); closeAll(); } }   /* Esc closes this box only, not the lead behind it */
function nameFor(ph, link){
  if (link && link.closest && link.closest('#gcl-drawer')) return '';   /* on a lead's own page its name is on top; an older call from the same number would show another name */
  var r = recordsFor(ph)[0];
  return r && r.name ? r.name : '';
}
/* the lead / job was drawn again while the menu was open: the same link in the new drawing (so the call is still logged) */
function twin(a){
  var k = function(x){ return [x.getAttribute('href'), x.getAttribute('data-d'), x.getAttribute('data-k'), x.id].join('|'); }, w = k(a);
  return Array.prototype.filter.call(D.querySelectorAll('a[href^="tel:"]'), function(x){ return k(x) === w && x.getClientRects().length; })[0] || null;
}
function menu(link, ph){
  closeAll(); css();
  var name = nameFor(ph, link), st = INFO[ph] ? INFO[ph].o : null;
  var back = D.createElement('div'); back.className = 'gcpt-back'; back.setAttribute('data-gc-pu-own', '1'); back.addEventListener('click', closeAll);   /* on a phone: dimmed (own = not made a full page; a fully clear layer would let the tap through) */
  var m = D.createElement('div'); m.className = 'gcpt-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Phone ' + PT.tidy(ph));
  function draw(){
    var notSet = st && st.ready === false;
    m.innerHTML = '<div class="h">' + esc((name ? name + ' · ' : '') + PT.tidy(ph)) + '</div>'
      + '<button type="button" role="menuitem" data-pt="call">📞 Call</button>'
      + '<button type="button" role="menuitem" data-pt="text"' + (notSet ? ' aria-disabled="true"' : '') + '>💬 Text from GrayCo number</button>'
      + (notSet ? '<div class="why" data-pt-why="setup">' + esc(st.setup || 'Texting not set up yet — Admin → Connections') + '</div>' : '')
      + '<button type="button" role="menuitem" data-pt="copy">📋 Copy</button>';
  }
  draw();
  m.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-pt]') : null; if (!b) return;
    var k = b.getAttribute('data-pt');
    if (k === 'call') { closeAll(); if (link && !link.isConnected) link = twin(link); if (link && link.isConnected && /^tel:/i.test(link.getAttribute('href') || '')) { BYPASS = link; try { link.click(); } catch (er) {} BYPASS = null; } else W.location.href = 'tel:' + ph; return; }
    if (k === 'copy') { closeAll(); copy(PT.tidy(ph)); return; }
    if (k === 'text') { if (b.getAttribute('aria-disabled') === 'true') return; closeAll(); compose(ph, { link: link }); }
  });
  if ((W.innerWidth || 0) <= 640) D.body.appendChild(back);   /* a phone dims the page; a computer needs no layer over it */
  D.body.appendChild(m); OPEN = [back, m];
  place(m, link);
  D.addEventListener('keydown', onKey, true);
  ['pointerdown', 'mousedown', 'touchstart', 'wheel'].forEach(function(k){ W.addEventListener(k, away, { capture: true, passive: true }); });
  try { m.querySelector('[data-pt="call"]').focus({ preventScroll: true }); } catch (e) {}
  info(ph).then(function(o){ if (OPEN && OPEN[1] === m && o) { st = o; draw(); } });
  return m;
}
function place(m, link){
  if (W.innerWidth <= 640 || !link || !link.getBoundingClientRect) return;
  var r = link.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  var left = Math.max(16, Math.min(r.left, W.innerWidth - w - 16)), top = r.bottom + 6;
  if (top + h > W.innerHeight - 16) top = Math.max(16, r.top - h - 6);
  m.style.left = left + 'px'; m.style.top = top + 'px';
}
function copy(txt){
  function ok(){ toast('📋 Copied ' + txt); }
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(ok, fallback); return; } } catch (e) {}
  fallback();
  function fallback(){ try { var t = D.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;left:-9999px'; D.body.appendChild(t); t.select(); D.execCommand('copy'); t.remove(); ok(); } catch (e) { toast('Could not copy — ' + txt, true); } }
}

/* ── the compose box ── */
var BOX = null;
function thread(ph){
  return msgs().filter(function(x){ return x && (PT.d10(x.smsTo) === ph || PT.d10(x.smsFrom) === ph); })
    .sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }).slice(-6);
}
function compose(ph, opts){
  opts = opts || {}; closeAll(); closeBox(); css();
  var recs = recordsFor(ph), aud = PT.audienceOf(recs), choices = PT.logChoices(recs);
  if (opts.pid) { var pick = choices.filter(function(r){ return r.kind === 'job' && r.id === opts.pid; })[0]; if (pick) choices = [pick].concat(choices.filter(function(r){ return r !== pick; })); }
  var who = choices[0] || recs[0] || null, name = s(opts.name) || (who && who.name) || '';
  var S0 = { ph: ph, recs: recs, aud: aud, choices: choices, sel: 0, text: PT.greeting(name), info: null, busy: false, late: null, msg: '' };
  var back = D.createElement('div'); back.className = 'gcpt-back'; back.setAttribute('data-gc-pu-own', '1'); back.addEventListener('click', closeBox);
  var box = D.createElement('div'); box.className = 'gcpt-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Text from GrayCo number');
  D.body.appendChild(back); D.body.appendChild(box); BOX = { back: back, box: box, S: S0 };
  D.addEventListener('keydown', onBoxKey, true);
  draw();
  info(ph, true).then(function(o){ S0.info = o || { ok: false, error: 'Could not check the number.' }; draw(); });
  function rec(){ return S0.choices[S0.sel] || null; }
  function tzNow(){ var r = rec() || {}; var tz = PT.tzFor({ phone: ph, address: r.address, state: r.state }); return tz; }
  function draw(){
    var o = S0.info, r = rec(), nm = (r && r.name) || name;
    var blocked = o && (o.ready === false || o.optedOut || o.blocked);
    var h = '<button type="button" class="x" data-px="close" aria-label="Close">✕</button>'
      + '<h3>💬 Text ' + esc(nm || PT.tidy(ph)) + '</h3>'
      + '<div class="sub">' + esc(PT.tidy(ph)) + (o && o.fromLabel ? ' · from ' + esc(o.fromLabel) : o && o.from ? ' · from GrayCo ' + esc(o.from) : ' · from the GrayCo number') + (aud === 'sub' ? ' · sub / vendor' : '') + '</div>';
    if (!o) h += '<div class="gcpt-info">Checking the number…</div>';
    else if (o.ready === false) h += '<div class="gcpt-stop" data-pt-state="setup">' + esc(o.setup || 'Texting not set up yet — Admin → Connections') + '</div>';
    else if (o.optedOut) h += '<div class="gcpt-stop" data-pt-state="optout">🚫 This number opted out (texted STOP). GrayCo can\'t text it until they text START.</div>';
    else if (o.blocked) h += '<div class="gcpt-stop" data-pt-state="blocked">🚫 ' + esc(o.blocked) + '</div>';
    else if (o.error && !o.ok) h += '<div class="gcpt-stop">' + esc(o.error) + '</div>';
    if (S0.choices.length) {
      h += '<label for="gcpt-rec">Save on</label><select id="gcpt-rec" data-px="rec">' + S0.choices.map(function(c, i){
        var k = { job: '🏗 Job', customer: '👤 Customer', lead: '🎯 Lead', sub: '🔧 Sub', vendor: '🏪 Vendor' }[c.kind] || c.kind;
        return '<option value="' + i + '"' + (i === S0.sel ? ' selected' : '') + '>' + esc(k + ': ' + (c.label || c.name || c.id) + (c.closed ? ' (closed)' : '')) + '</option>'; }).join('') + '</select>';
    }
    var th = thread(ph);
    if (th.length) h += '<label>Recent texts</label><div class="gcpt-thread">' + th.map(function(m){ var out = m.dir === 'out' || !!m.smsTo && !m.smsFrom;
      return '<div class="gcpt-m ' + (out ? 'out' : 'in') + '"><small>' + esc(s(m.authorName).replace(/ 📱.*$/, '') + ' · ' + s(m.at).slice(0, 16).replace('T', ' ')) + '</small>' + esc(m.text) + '</div>'; }).join('') + '</div>';
    h += '<label for="gcpt-text">Message</label><textarea id="gcpt-text" data-px="text" maxlength="560"' + (blocked ? ' disabled' : '') + '>' + escRaw(S0.text) + '</textarea>'
      + '<div class="gcpt-chips">' + (PT.TEMPLATES[aud] || PT.TEMPLATES.customer).map(function(t){ return '<button type="button" class="gcpt-chip" data-px="tpl" data-k="' + esc(t.k) + '"' + (blocked ? ' disabled' : '') + '>' + esc(t.t) + '</button>'; }).join('') + '</div>'
      + '<div class="gcpt-note">Signed "— ' + esc(PT.firstName(me()) || 'you') + ', GrayCo". Saved on the record under your name; their reply comes back to the CRM.'
      + (o && o.paused ? ' Data-entry mode is on — this still goes, because you are sending it yourself.' : '') + '</div>';
    if (S0.late) {
      h += '<div class="gcpt-warn" data-pt-state="late">🌙 It\'s late for ' + esc(PT.firstName(nm) || nm || 'them') + ' (' + esc(S0.late.time) + ' their time).'
        + (S0.late.coQuiet ? '<div class="gcpt-note" style="color:#78350f">GrayCo holds customer and sub texts 7 PM–7 AM Central, so "Send anyway" goes out at 7:00 AM Central.</div>' : '')
        + '<div class="gcpt-row"><button type="button" class="gcpt-b" data-px="anyway">Send anyway</button><button type="button" class="gcpt-b pri" data-px="at8">⏰ Schedule for 8 AM</button></div></div>';
    }
    h += '<div class="gcpt-row"><button type="button" class="gcpt-b" data-px="close">Cancel</button><button type="button" class="gcpt-b pri" data-px="send"' + (!o || blocked || S0.busy || S0.late ? ' disabled' : '') + '>' + (S0.busy ? 'Sending…' : '📤 Send') + '</button></div>';
    if (blocked) h += '<div class="gcpt-row"><a class="gcpt-b" style="text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center" href="tel:' + esc(ph) + '" data-pt-skip="1">📞 Call</a><button type="button" class="gcpt-b" data-px="copy">📋 Copy</button></div>';
    if (S0.msg) h += '<div class="gcpt-info" data-pt-state="msg">' + esc(S0.msg) + '</div>';
    var ta = box.querySelector('#gcpt-text'), pos = ta && D.activeElement === ta ? ta.selectionStart : null;
    box.innerHTML = h;
    var t2 = box.querySelector('#gcpt-text'); if (t2 && (pos != null || !o)) { try { t2.focus({ preventScroll: true }); var p = pos != null ? pos : t2.value.length; t2.setSelectionRange(p, p); } catch (e) {} }
  }
  box.addEventListener('input', function(e){ if (e.target && e.target.id === 'gcpt-text') S0.text = s(e.target.value) ? e.target.value : ''; });
  box.addEventListener('change', function(e){ if (e.target && e.target.id === 'gcpt-rec') { S0.sel = +e.target.value || 0; S0.late = null; draw(); } });
  box.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-px]') : null; if (!b || b.disabled) return;
    var k = b.getAttribute('data-px');
    if (k === 'close') { closeBox(); return; }
    if (k === 'copy') { copy(PT.tidy(ph)); return; }
    if (k === 'tpl') { var t = (PT.TEMPLATES[aud] || PT.TEMPLATES.customer).filter(function(x){ return x.k === b.getAttribute('data-k'); })[0]; if (!t) return;
      var r = rec(), g = PT.greeting((r && r.name) || name); S0.text = g + t.x; draw(); return; }
    if (k === 'send') { trySend({}); return; }
    if (k === 'anyway') { trySend({ anyway: true }); return; }
    if (k === 'at8') { trySend({ schedule: '8am' }); return; }
  });
  function trySend(o2){
    var body = s(S0.text);
    if (!body || body === s(PT.greeting((rec() || {}).name || name))) { S0.msg = 'Type the text first.'; draw(); return; }
    if (!o2.anyway && !o2.schedule) {
      var tz = tzNow(), t = now();
      if (PT.isLate(tz, t)) { var ch = PT.hourIn('America/Chicago', t); S0.late = { tz: tz, time: PT.timeLabel(tz, t) + ' ' + PT.zoneLabel(tz), coQuiet: ch >= 19 || ch < 7 }; S0.msg = ''; draw(); return; }
    }
    var r = rec();
    S0.busy = true; S0.msg = ''; draw();
    var payload = { to: ph, text: body, pid: r && r.kind === 'job' ? r.id : '', manual: true, rec: r ? { kind: r.kind, id: r.id, name: r.name, address: r.address, state: r.state } : null,
      purpose: aud === 'sub' ? 'subs' : '' };
    if (o2.anyway) payload.anyway = true;
    if (o2.schedule) payload.schedule = o2.schedule;
    j(FN + '?send=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(function(res){
      S0.busy = false;
      if (res && res.late) { S0.late = { tz: res.tz, time: s(res.theirTime) + ' ' + PT.zoneLabel(res.tz), coQuiet: false }; draw(); return; }
      if (!res || !res.ok) { S0.late = null; S0.msg = s(res && res.error) || 'Could not send — try again.'; if (res && /STOP/.test(S0.msg) && S0.info) S0.info.optedOut = true; draw(); return; }
      if (res.message) keepMsg(res.message);
      closeBox();
      toast(res.held ? '⏰ ' + (res.say || 'Scheduled') + ' — saved on the record' : '✅ Sent from the GrayCo number — saved on the record');
      try { W.dispatchEvent(new CustomEvent('gc-phonetext-sent', { detail: { id: res.id, pid: payload.pid, rec: payload.rec, held: !!res.held, text: body } })); } catch (e) {}
    });
  }
  return box;
}
function onBoxKey(e){ if (e.key === 'Escape') closeBox(); }
function closeBox(){ if (BOX) { try { BOX.back.remove(); BOX.box.remove(); } catch (e) {} BOX = null; } D.removeEventListener('keydown', onBoxKey, true); }

/* ── every phone link in the staff CRM ── */
function onClick(e){
  if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
  var href = a.getAttribute('href') || ''; if (!/^(tel|sms):/i.test(href)) return;
  if (a === BYPASS || a.closest('[data-pt-skip],.gcpt-menu,.gcpt-box') || a.hasAttribute('data-pt-skip')) return;
  if (!staff()) return;
  var ph = phoneOfHref(href); if (ph.length !== 10) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  menu(a, ph);
}
W.addEventListener('click', onClick, true);
W._gcPhoneText = { open: function(ph, o){ ph = PT.d10(ph); return o && o.text ? compose(ph, o) : menu(o && o.link, ph); }, menu: function(link){ return menu(link, phoneOfHref(link.getAttribute('href'))); },
  compose: function(ph, o){ return compose(PT.d10(ph), o); }, close: function(){ closeAll(); closeBox(); }, _state: function(){ return { info: INFO, open: !!OPEN, box: !!BOX }; } };
})();
