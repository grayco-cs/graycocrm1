/* __GC_PATCH_LSASENDNOPH__ */
/* ── patch LSASENDNOPH (owner 12/28) — the screens of netlify/functions/_lib/lsaopen.js + sendpm.js (tools/lsasend_ui.js, inserted by
   tools/patch_LSASENDNOPH.py) ──
   "Need to send these directly to the PM easier, should be able to send these still without phone" · "if there isn't one it auto sends to
   marketing to mark as bad lead no phone number, recording needs to be available to hear too, all jobs that do not get assigned in 24 hours
   from Google LSA get sent back to admin to qualify or send to PM".
   1. strip(lead)   📤 Send to <first name> — one tap, on the lead page's Google box, 🚨 Leads at risk, the 📤 on a list row and the
                    24-hour card. PMs, assistant PMs and the admins, never an estimator. Then "Sent to Sam · text sent  ↩ Undo".
   2. hearBtn(id)   ▶ Hear the call: our recording plays here; else Google's page opens; else "No recording for this call".
   3. phoneBox(id)  "No phone number yet" + one box (the admins, the office, Marketing, the PM who has the lead).
   4. mktCard(todo) Marketing's "📵 No phone number: mark it bad in Google" · card24(card) the admins' "Google lead nobody took".
   Roles decide, never names. Nothing here contacts a customer. No timers. */
(function(){
var W = window; if (W._gcLsaSend) return;
var D = W.document, ST = W.setTimeout, UNDO_MS = 90000, WAIT_MS = 25000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function dig(v){ return s(v).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1'); }
function tidy(p){ p = dig(p); return p.length === 10 ? '(' + p.slice(0, 3) + ') ' + p.slice(3, 6) + '-' + p.slice(6) : ''; }
var LIST = 'https://ads.google.com/localservices/leads', GLINE = 'Google plays it: sign in with the GrayCo Google account.';
function P(){ return W._gcSendPm || {}; }
function canSend(){ try { return !!(P().canSend && P().canSend()); } catch (e) { return false; } }
function me(){ var e = ''; try { e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (x) {} var u = arr(W._crm && W._crm.users).filter(function(x){ return e && low(x.email) === e && x.active !== false; }); u = u.filter(function(x){ return /\s/.test(s(x.name)); })[0] || u[0] || {}; return { email: e || low(u.email), name: s(u.name), u: u }; }
function mkt(){ try { if (W._gcIsMM && W._gcIsMM()) return true; } catch (e) {} var u = me().u; return /marketing/i.test([u.role, u.profile, u.title].map(s).join(' ')); }
function officeOnly(){ try { return !(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) && !!(W._gcIsOfficeFull && W._gcIsOfficeFull()); } catch (e) { return false; } }
function ibId(id){ id = s(id && typeof id === 'object' ? (id.inboxId || id.leadInboxId || id.id) : id); return id.replace(/^LEADIN-/, 'LI-'); }
function lead(id){ id = s(id); var ib = ibId(id), crm = 'LEADIN-' + ib.replace(/^LI-/, ''); return arr(W._crm && W._crm.leads).filter(function(l){ return s(l.id) === id || s(l.id) === crm || s(l.inboxId) === ib; })[0] || null; }
function isLsa(l){ l = l || {}; var ex = obj(l.leadExtra); return !!s(l.lsaCheck) || !!s(ex.lsaCheck) || /google\s*lsa|local\s*services/i.test([l.source, l.leadSource, ex.leadSource].map(s).join(' ')); }
function phoneOf(l){ l = l || {}; var c = obj(l.contact), ex = obj(l.leadExtra); return [l.phone, c.phone, ex.phone, ex.callerPhone, ex.lsaPhone, ex.smsFrom].map(dig).filter(function(v){ return v.length === 10; })[0] || ''; }
function has(l){ return s(l.pm || l.pmEmail || l.estimator || l.estimatorEmail || l.apm); }
function mine(l){ var m = me(); return !!m.email && (low(l.pmEmail) === m.email || (!!m.name && !s(l.pmEmail) && low(l.pm) === low(m.name))); }
function closed(l){ return !l || l.deleted || l.archived || l.dismissed || l.converted || s(l.pid) || /^(bad|pm_bad)$/.test(low(l.lsaCheck || obj(l.leadExtra).lsaCheck)) || /won|lost|dead|declin/i.test(s(l.stage) + ' ' + s(l.status)); }
function sendable(l){ return !!l && isLsa(l) && !closed(l) && !has(l) && canSend(); }
/* the Google call the server knows about this lead (📞 Google calls list) */
function item(id){ id = ibId(id); try { return arr(W._gcLsaCalls && W._gcLsaCalls.items()).filter(function(x){ return s(x.id) === id; })[0] || null; } catch (e) { return null; } }
function api(q, body){
  var send = Promise.resolve(W.fetch('/.netlify/functions/texts?' + q, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' }))
    .then(function(r){ return r.json().catch(function(){ return {}; }); }).catch(function(){ return { ok: false, net: true }; });
  return Promise.race([send, new Promise(function(ok){ ST.call(W, function(){ ok({ ok: false, net: true }); }, WAIT_MS); })]);
}
var LATER = 'Not saved yet, tap again.';

/* ── who can get it ── */
var PPL = { list: [], at: 0, busy: false };
function people(){
  if (!PPL.busy && Date.now() - PPL.at > 600000 && P().people) { PPL.busy = true; PPL.at = Date.now(); Promise.resolve(P().people()).then(function(l){ PPL.busy = false; if (arr(l).length) { PPL.list = arr(l); repaint(); } }, function(){ PPL.busy = false; }); }
  var l = PPL.list.length ? PPL.list : arr(W._crm && W._crm.users).filter(function(u){ return u.active !== false && s(u.name) && /@/.test(s(u.email)); }).map(function(u){ var t = [u.role, u.title, u.position, u.jobTitle].map(s).join(' ');
    return { name: s(u.name), email: low(u.email), role: /^admin$/i.test(s(u.role)) || /owner/i.test(t + ' ' + s(u.payType)) ? 'admin' : /estimator/i.test(t) ? 'estimator' : /project\s*manager|\bapm\b|\bpm\b/i.test(t) ? 'pm' : '' }; });
  return l.filter(forLsa).sort(function(a, b){ return (a.role === 'pm' ? 0 : 1) - (b.role === 'pm' ? 0 : 1) || loadN(a) - loadN(b) || (a.name < b.name ? -1 : 1); });
}
function forLsa(p){ return !!p && /^(pm|owner|admin)$/.test(s(p.role)); }   /* owner 12/17: an estimator gets no Google LSA leads */
/* open leads per person, counted once a second at most (the lead page asks every 0.7 s, 🚨 Leads at risk once per row) */
var LD = { at: 0, l: [], n: {} };
function loadN(p){ var n = low(p.name), e = low(p.email), k = e + '|' + n;
  if (Date.now() - LD.at > 1000) LD = { at: Date.now(), n: {}, l: arr(W._crm && W._crm.leads).filter(function(l){ return has(l) && !closed(l); }).map(function(l){ return [low(l.pm || l.estimator || l.apm), low(l.pmEmail), low(l.estimatorEmail)]; }) };
  if (LD.n[k] == null) LD.n[k] = LD.l.filter(function(x){ return x[0] === n || (e && (x[1] === e || x[2] === e)); }).length; return LD.n[k]; }
function firstOf(p, all){ var w = s(p.name).split(/\s+/), f = w[0]; return all.some(function(q){ return q !== p && s(q.name).split(/\s+/)[0] === f; }) && w[1] ? f + ' ' + w[1][0] + '.' : f; }

/* ── 1. one tap ── */
var S = {};   /* by inbox id: { busy, to, msg, sent: { sid, to, how, at, prev }, back } */
function st(id){ id = ibId(id); return S[id] || (S[id] = {}); }
var B = 'box-sizing:border-box;border-radius:10px;font:700 14px Inter,Arial,sans-serif;cursor:pointer;';
var HOW = { sent: 'text sent', held: 'text waits for 7:00 AM', nocell: 'no cell on file', already: 'texted about it before', off: 'in the CRM only: lead texts are off for this person', optout: 'no text: this phone said STOP', paused: 'in the CRM only: staff texts are off' };
function how(j){ return j.noCell ? HOW.nocell : HOW[j.sms] || s(j.say) || 'in the CRM'; }
/* the job for this lead (LEADWATCH makes it when a person gives a lead to a PM) waits: while ↩ Undo is there, and on a lead without a number until
   the number is here or somebody marked it good — a caller nobody can call back is not a job yet */
function hold(l, sure){ if (!isLsa(l)) return false; var t = Date.now() - Date.parse(s(obj(l.sentToPm).at)); return (!phoneOf(l) && !sure) || (t > -60000 && t < UNDO_MS + 5000); }
function undoOk(z){ return !!(z && z.sent && s(z.sent.sid) && !z.sent.undone && Date.now() - z.sent.at < UNDO_MS); }
function sentHtml(id){
  var z = st(id); if (!z.sent) return '';
  if (z.sent.undone) return '<div data-ls2-done role="status" style="flex:1 1 100%;font-weight:700;color:#334155">' + esc(z.sent.undone) + '</div>';
  return '<div data-ls2-done role="status" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;padding:8px 10px;border-radius:10px;background:#f0fdf4;border:1px solid #bbf7d0;color:#14532d"><span>✓ Sent to <b>' + esc(z.sent.to) + '</b> · ' + esc(z.sent.how) + '</span>'
    + (undoOk(z) ? '<button type="button" data-ls2-undo="' + esc(ibId(id)) + '" style="' + B + 'min-height:40px;padding:0 12px;border:1px solid #cbd5e1;background:#fff;color:#334155">↩ Undo</button>' : '') + (z.msg ? '<span style="color:#b91c1c">' + esc(z.msg) + '</span>' : '') + '</div>';
}
function strip(l, o){
  o = o || {}; if (!l && !o.id) return ''; var id = ibId(o.id || l), z = st(id);
  if (z.sent && (z.sent.undone ? Date.now() - z.sent.at < 12000 : undoOk(z) || o.page) && (!z.sent.undone || !sendable(l))) return sentHtml(id);
  if (!(o.id && !l ? canSend() : sendable(l))) return '';
  var all = people(), had = z.sent && z.sent.undone ? sentHtml(id) : '';
  return had + '<div data-ls2-strip="' + esc(id) + '" role="group" aria-label="Send this Google lead to" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px;align-items:stretch"><b style="align-self:center;color:#166534">📤 Send to</b>'
    + all.map(function(p){ var n = loadN(p), on = z.busy && z.to === low(p.email); return '<button type="button" data-ls2-to="' + esc(p.email) + '" data-id="' + esc(id) + '"' + (z.busy ? ' disabled' : '') + ' title="' + esc('Send to ' + p.name) + '" style="' + B + 'min-height:48px;min-width:84px;padding:4px 12px;border:1px solid #166534;background:#166534;color:#fff;line-height:1.2' + (z.busy && !on ? ';opacity:.5' : '') + '">'
      + (on ? 'Sending…' : esc(firstOf(p, all)) + '<span style="display:block;font:400 12px Inter,Arial,sans-serif;color:#dcfce7">' + n + ' open lead' + (n === 1 ? '' : 's') + '</span>') + '</button>'; }).join('')
    + (o.note === false ? '' : '<button type="button" data-ls2-note="' + esc(id) + '"' + (z.busy ? ' disabled' : '') + ' style="' + B + 'min-height:48px;padding:0 10px;border:0;background:none;color:#166534;text-decoration:underline">Add a note first</button>')
    + (z.msg ? '<div data-ls2-msg role="status" style="flex:1 1 100%;color:#b91c1c;font-weight:700">' + esc(z.msg) + '</div>' : '') + '</div>';
}
var KEEP = ['pm', 'pmEmail', 'estimator', 'estimatorEmail', 'assignedAt', 'assignedBy', 'assignConfirmed', 'sentToPm', 'lwMade', 'hold', 'pmAssign', 'autoAssignedAt', 'inboxState'];
function go(id, email, o){
  id = ibId(id); var z = st(id); if (z.busy) return Promise.resolve({ busy: true });   /* a double tap sends once */
  var l = lead(id), prev = {}; if (!l) { z.msg = 'This lead is still coming in. Tap again in a moment.'; repaint(id); return Promise.resolve({ ok: false }); }
  KEEP.forEach(function(k){ prev[k] = l[k]; }); z.busy = true; z.to = low(email); z.msg = ''; z.sent = null; repaint(id);
  var end = function(r){
    z.busy = false; r = r || {}; if (!r.sent) { z.msg = r.net || !s(r.error) ? 'Not sent yet, tap again' : s(r.error); repaint(id); return r; }
    var j = r.j || {}; z.sent = { sid: s(j.sid), to: s(j.to), how: how(j), at: Date.now(), prev: prev, leadId: s(l.id) }; z.msg = ''; delete ASK[id]; repaint(id);
    if (!(o && o.quiet)) sayBar(id); gone24(id);
    ST.call(W, function(){ repaint(id); try { W.dispatchEvent(new Event('gc-ls2-over')); } catch (e) {} }, UNDO_MS + 6000); return r; };
  return Promise.resolve().then(function(){ return P().send(l.id, email, s(o && o.note), { once: true, deep: true }); }).then(end, function(){ return end({ net: true }); });
}
function undo(id){
  id = ibId(id); var z = st(id), t = z.sent; if (!undoOk(z) || z.busy) return Promise.resolve(null); z.busy = true; z.msg = '';
  return api('sendpm=1&undo=1', { sid: t.sid }).then(function(j){
    z.busy = false; if (!j || !j.ok) { z.msg = s(j && j.error) || 'Not taken back yet, tap again.'; repaint(id); sayBar(id); return j; }
    var at = new Date().toISOString(), H = W._gcLeadsHub, back = Object.assign({}, t.prev, obj(j.back)), f = function(x){ KEEP.forEach(function(k){ x[k] = back[k] === undefined || back[k] === null || back[k] === '' ? (/^(sentToPm|lwMade|hold|pmAssign)$/.test(k) ? null : '') : back[k]; });   /* written empty, not left out: a field left out is filled in again from another copy */
      var fe = Object.assign({}, obj(x._fe)); ['pm', 'estimator', 'sentToPm', 'lwMade'].forEach(function(k){ if (fe[k] || k === 'pm') fe[k] = { v: back[k] === undefined ? '' : back[k], at: at, by: me().name }; }); x._fe = fe; x.takenBackAt = at;
      x.activity = arr(x.activity).concat([{ id: 'LS2_undo_' + at, type: 'assign', text: '↩ Taken back from ' + t.to, at: at, by: me().name }]).slice(-200); };
    var p = null; try { p = H && H.patchLead ? H.patchLead(t.leadId, f) : null; } catch (e) {}
    t.undone = s(j.say) || 'Taken back.'; t.at = Date.now(); try { if (M24[id] && W._gcInbox && W._gcInbox.gone) W._gcInbox.gone(M24[id].key, true); } catch (e) {} return Promise.resolve(p).then(function(){ repaint(id); sayBar(id); return j; }, function(){ repaint(id); return j; }); });
}
/* the same words at the bottom of the screen: from 🚨 Leads at risk, a list row or a card the lead itself moves away once it is sent */
function sayBar(id){
  var b = D.getElementById('gc-ls2-bar'); if (b) b.remove(); var z = st(id), page = D.querySelector('#gc-lsa-dispute [data-ls2-done]'); if (!z.sent || (page && page.getClientRects().length)) return;
  b = low1('gc-ls2-bar', sentHtml(id)); ST.call(W, function(){ if (b.isConnected) b.remove(); }, z.sent.undone ? 6000 : 20000);
}
function low1(id, h){ var o = D.getElementById(id); if (o) o.remove(); o = D.createElement('div'); o.id = id; o.setAttribute('data-gc-keep', '1'); o.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));margin:0 auto;max-width:520px;box-sizing:border-box;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:12px;padding:10px 12px;box-shadow:0 10px 30px rgba(15,23,42,.25);font:14px/1.4 Inter,Arial,sans-serif;z-index:2147483600'; o.innerHTML = h; D.body.appendChild(o); return o; }
/* 📤 on a list row: the names right there */
function menu(id, at){
  closeMenu(); var l = lead(id); if (!l) return; var o = low1('gc-ls2-menu', ''); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Send this Google lead to'); o.setAttribute('data-id', ibId(l)); o.style.bottom = 'auto'; o.style.right = 'auto'; o.style.margin = '0'; o.style.width = 'min(380px,calc(100vw - 24px))'; paintMenu();
  var r = at && at.getBoundingClientRect ? at.getBoundingClientRect() : null; if (!r || !(r.width || r.bottom)) r = { left: (W.innerWidth - o.offsetWidth) / 2, bottom: W.innerHeight / 3 };   /* the button sits in the row's ⋯ menu */ o.style.left = Math.max(12, Math.min(r.left, W.innerWidth - o.offsetWidth - 12)) + 'px'; o.style.top = Math.max(8, Math.min(r.bottom + 6, W.innerHeight - o.offsetHeight - 8)) + 'px';
}
function paintMenu(){ var o = D.getElementById('gc-ls2-menu'); if (!o) return; var h = strip(lead(o.getAttribute('data-id'))); if (!h || /data-ls2-done/.test(h)) { o.remove(); return; } o.innerHTML = '<div style="display:flex;gap:8px;align-items:flex-start"><div style="flex:1">' + h + '</div><button type="button" data-ls2-x aria-label="Close" style="' + B + 'min-height:40px;min-width:40px;border:0;background:none;color:#475569;font-size:18px">✕</button></div>'; }
function closeMenu(){ var o = D.getElementById('gc-ls2-menu'); if (o) o.remove(); }

/* ── 2. ▶ Hear the call ── */
function canHear(l, id){ if (canSend() || mkt()) return true; l = l || lead(id); return !!l && mine(l) && !/superintendent|estimator|field|labor/i.test([me().u.role, me().u.position, me().u.title].map(s).join(' ')); }
function hearBtn(id, l, o){ id = ibId(id); if (!id || !canHear(l, id)) return ''; o = o || {}; return '<button type="button" data-ls2-hear="' + esc(id) + '" aria-label="Hear the call" title="Hear the call" style="' + (o.css || B + 'min-height:44px;padding:0 14px;border:1px solid #166534;background:#fff;color:#166534') + '">▶' + (o.icon ? '' : ' Hear the call') + '</button>'; }
function au(id){ return '<div data-ls2-au="' + esc(ibId(id)) + '" style="flex:1 1 100%"></div>'; }
var REC = {}, LINK = {};
function linkOf(id){ var x = item(id), l = lead(id), ex = obj(l && l.leadExtra), t = Date.parse(s(ex.lsaCallAt) || s(l && (l.receivedAt || l.createdAt)) || s(x && x.at)), u = [s(l && l.lsaLink), s(ex.lsaLink), s(LINK[id]), s(x && x.link), s(obj(M24[id]).link)].filter(function(v){ return /^https:\/\/(ads\.google\.com|localservices\.google\.com|c\.gle)\//.test(v) && !(/c\.gle\//.test(v) && isFinite(t) && Date.now() - t > 3 * 864e5); })[0]; return u || LIST; }
function gLink(u, t){ return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" data-ls2-g style="' + B + 'display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #166534;background:#fff;color:#166534;text-decoration:none">' + t + ' ↗</a>'; }
function hear(id, btn){
  id = ibId(id); var box = btn && btn.closest ? btn.closest('[data-ls2-box]') : null, out = box && box.querySelector('[data-ls2-au]'), t0 = btn && btn.innerHTML;
  var put = function(h){ HEARD[id] = box && out ? { h: h, at: Date.now() } : null; if (out && out.isConnected) out.innerHTML = h; else { var o = low1('gc-ls2-play', '<div style="display:flex;gap:8px;align-items:center"><div style="flex:1">' + h + '</div><button type="button" data-ls2-x aria-label="Close" style="' + B + 'min-height:40px;min-width:40px;border:0;background:none;color:#475569;font-size:18px">✕</button></div>'); o.setAttribute('data-id', id); } };
  if (btn) { if (btn.disabled) return Promise.resolve(null); btn.disabled = true; btn.textContent = btn.getAttribute('data-ls2-ic') ? '…' : 'Loading…'; }
  var get = function(q){ return Promise.race([Promise.resolve(W.fetch('/.netlify/functions/call-recording?lead=' + encodeURIComponent(id) + q, { cache: 'no-store' })).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.__s = r.status; return j; }); }).catch(function(){ return { net: true }; }), new Promise(function(ok){ ST.call(W, function(){ ok({ net: true }); }, WAIT_MS); })]); };
  var fin = function(h, k){ if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = t0; } put(h); return { id: id, k: k }; };
  return get('').then(function(j){
    if (j.__s === 403) return fin(esc(s(j.error) || 'Only the people who have this lead can hear it.'), 'no');
    if (j.net || !j.ok) return j.__s === 404 ? fin('No recording for this call', 'none') : fin('Not loaded yet, tap again.', 'net');
    var i = obj(j.info), r = arr(i.recs)[0], u = s(obj(i.google).url), l = lead(id), own = linkOf(id);
    if (r) { if (REC[r.id]) return fin(player(REC[r.id], i), 'play');
      return get('&play=' + encodeURIComponent(r.id)).then(function(o){ if (!o.ok || !o.b64) return u ? google(u) : fin(o.net ? 'Not loaded yet, tap again.' : 'No recording for this call', 'none');
        try { var bin = atob(o.b64), a = new Uint8Array(bin.length); for (var k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k); REC[r.id] = URL.createObjectURL(new Blob([a], { type: s(o.mime) || 'audio/mpeg' })); } catch (e) { return fin('Not loaded yet, tap again.', 'net'); }
        return fin(player(REC[r.id], i), 'play'); }); }
    var x = item(id), call = x ? x.call !== false : obj(l && l.leadExtra).lsaCall !== false, missed = /miss|no answer|not connected/i.test(s(i.outcome));
    if (u || (call && !missed)) return google(u || own, !u && own === LIST);
    return fin('No recording for this call', 'none');
    function google(url, list){ var w = null; try { w = W.open(url, '_blank', 'noopener'); } catch (e) {} return fin('<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' + gLink(url, 'Open in Google LSA') + '<span style="color:#475569;font-size:13px">' + GLINE + (list && s(i.callAtLabel) ? ' Find the call of ' + esc(i.callAtLabel) + '.' : '') + '</span></div>', 'google'); }
  });
}
function player(u, i){ return '<audio controls autoplay preload="auto" src="' + esc(u) + '" style="width:100%;max-width:420px;display:block"></audio>'; }
var HEARD = {};   /* a redraw of the box keeps what is open in it */

/* ── 3. the phone number ── */
var ASK = {}, PH = {};
function phoneBox(id, l, o){
  id = ibId(id); o = o || {}; if (l && phoneOf(l)) return ''; if (!(canSend() || mkt() || (l && mine(l)))) return '';
  var z = obj(PH[id]);
  return '<span data-ls2-phrow style="display:flex;flex:1 1 100%;gap:8px;align-items:center;flex-wrap:wrap"><input data-ls2-phin="' + esc(id) + '" type="tel" inputmode="tel" autocomplete="off" placeholder="Phone number" aria-label="Caller\'s phone number" value="' + esc(z.v) + '" style="min-height:44px;flex:1 1 150px;max-width:220px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:10px;padding:0 10px;font:16px Inter,Arial,sans-serif;background:#fff;color:#111827">'
    + '<button type="button" data-ls2-phgo="' + esc(id) + '"' + (z.busy ? ' disabled' : '') + ' style="' + B + 'min-height:44px;padding:0 14px;border:1px solid #cbd5e1;background:#fff;color:#111827">' + (z.busy ? 'Saving…' : 'Save number') + '</button><span data-ls2-phmsg role="status" style="color:#b91c1c;font-size:13px">' + esc(z.msg) + '</span></span>';
}
function savePhone(id, v){
  id = ibId(id); var z = PH[id] || (PH[id] = {}), p = dig(v); z.v = s(v); if (z.busy) return Promise.resolve(null);
  if (p.length !== 10) { z.msg = 'Type all 10 digits.'; repaint(id); return Promise.resolve(null); }
  try { if (D.activeElement && D.activeElement.hasAttribute('data-ls2-phin')) D.activeElement.blur(); } catch (e) {}
  z.busy = true; z.msg = ''; repaint(id);
  return api('lsaphone=1', { leadId: id, phone: p }).then(function(j){ z.busy = false; if (!j || !j.ok) { z.msg = s(j && j.error) || LATER; repaint(id); return j; }
    delete PH[id]; var l = lead(id), H = W._gcLeadsHub, q = null; try { q = l && !phoneOf(l) && H && H.patchLead ? H.patchLead(l.id, function(x){ x.phone = p; if (x.contact && typeof x.contact === 'object') x.contact = Object.assign({}, x.contact, { phone: p }); }) : null; } catch (e) {}
    try { if (W._gcLsaCalls && item(id)) W._gcLsaCalls.load(); } catch (e) {}
    DONE[id] = { t: 'Saved. It is a normal lead now.', at: Date.now() }; return Promise.resolve(q).then(function(){ repaint(id); return j; }, function(){ repaint(id); return j; }); });
}
function noPh(id, l){   /* the words on a lead without a number: '' · 'mkt' */
  if (!l || phoneOf(l) || !isLsa(l)) return ''; var x = item(id), n = obj(x && x.noPhone); return n.mkt ? 'mkt' : 'no'; }

/* ── the lead page's Google box ── */
function pageTop(l){ var h = strip(l, { page: true }); return h; }
function pagePhone(l){
  var id = ibId(l), n = noPh(id, l); if (!n || closed(l)) return ''; if (!(canSend() || mkt() || mine(l))) return '';
  return '<div data-ls2-noph style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;padding-top:8px;border-top:1px solid #e5e7eb"><b style="flex:1 1 100%">' + (canSend() ? '📵 No phone number' + (n === 'mkt' && !has(l) ? ': with Marketing' : '') : 'No phone number yet') + '</b>' + phoneBox(id, l) + (n === 'mkt' && !has(l) && officeOnly() ? bt('data-ls2-badno', id, '✓ Marked bad: no phone number') : '') + '</div>';
}
function sig(l){ var id = ibId(l), z = st(id), p = obj(PH[id]); return [has(l), phoneOf(l), s(l.stage), noPh(id, l), canSend() ? 1 : 0, z.busy ? z.to : '', z.msg, z.sent ? z.sent.sid + (z.sent.undone || '') + (undoOk(z) ? 'u' : '') : '', PPL.list.length, sendable(l) ? people().map(loadN).join(',') : '', p.busy ? 1 : 0, p.msg].join('~'); }
function repaint(id){ LD.at = 0;
  try { if (W._gcLsaBar) W._gcLsaBar(); } catch (e) {} try { paintMenu(); } catch (e) {}
  try { if (W._gcLeadWatch && W._gcLeadWatch.paint) W._gcLeadWatch.paint(true); } catch (e) {}
  Array.prototype.forEach.call(D.querySelectorAll('[data-ls2-card]'), function(c){ if (!id || c.getAttribute('data-ls2-card') === ibId(id)) { var h = cardIn(ibId(c.getAttribute('data-ls2-card')), c.getAttribute('data-ls2-k')); c.innerHTML = h; } });
  try { W.dispatchEvent(new CustomEvent('gc-ls2', { detail: { id: s(id) } })); } catch (e) {}
}

/* ── 4. Marketing's to-do and the admins' 24-hour card: the same box ── */
var DONE = {}, BAD = {}, M24 = {};
var WHYS = ['No phone number', 'Wrong number / spam', 'Not our kind of work', 'Out of our area', 'Only asked a question'];
function box(id, k){ id = ibId(id); return '<div data-ls2-box data-ls2-card="' + esc(id) + '" data-ls2-k="' + k + '" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px;font:14px/1.4 Inter,Arial,sans-serif">' + cardIn(id, k) + '</div>'; }
function heard(id){ var h = HEARD[id]; return au(id).replace('></div>', '>' + (h && Date.now() - h.at < 600000 ? h.h.replace(' autoplay', '') : '') + '</div>'); }
function bt(a, id, t, c){ var z = BAD[id] || {}; return '<button type="button" ' + a + '="' + esc(id) + '"' + (z.busy ? ' disabled' : '') + ' style="' + B + 'min-height:44px;padding:0 14px;' + (c || 'border:1px solid #cbd5e1;background:#fff;color:#111827') + '">' + t + '</button>'; }
function cardIn(id, k){
  var d = DONE[id], z = BAD[id] || {}, l = lead(id), g = '<a href="' + esc(linkOf(id)) + '" target="_blank" rel="noopener noreferrer" style="' + B + 'display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid #166534;background:#fff;color:#166534;text-decoration:none">Open in Google LSA ↗</a>', msg = z.msg ? '<div role="status" style="flex:1 1 100%;color:#b91c1c;font-weight:700">' + esc(z.msg) + '</div>' : '';
  if (d) return '<div data-ls2-done role="status" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;font-weight:700;color:#14532d"><span>✓ ' + esc(d.t) + '</span>' + (d.undo ? bt('data-ls2-unbad', id, '↩ Undo') : '') + '</div>' + msg;
  if (k === 'mkt') return hearBtn(id, l) + g + heard(id) + bt('data-ls2-badno', id, z.busy ? 'Saving…' : '✓ Marked bad: no phone number', 'border:1px solid #166534;background:#166534;color:#fff') + (ASK[id] ? phoneBox(id, l) : bt('data-ls2-found', id, 'Found the number')) + msg;
  var no = !obj(M24[id]).phone && !(l && phoneOf(l));
  return (strip(l, { id: id, note: !!l }) || '') + hearBtn(id, l) + (z.busy ? '' : bt('data-ls2-good', id, '👍 Good lead')) + bt('data-ls2-bad', id, z.busy ? 'Saving…' : '👎 Bad lead') + heard(id)
    + (z.ask ? '<div style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px"><b style="flex:1 1 100%">Why is it bad?</b>' + WHYS.filter(function(w, i){ return i || no; }).map(function(w){ return '<button type="button" data-ls2-why="' + esc(w) + '" data-id="' + esc(id) + '" style="' + B + 'min-height:44px;padding:0 12px;border:1px solid #cbd5e1;background:#fff;color:#111827">' + esc(w) + '</button>'; }).join('') + '</div>' : '') + msg;
}
function mktCard(t){ if (t && t.link) LINK[s(t.id).replace(/^LSANOPH_/, '')] = s(t.link); return box(s(t && t.id).replace(/^LSANOPH_/, ''), 'mkt'); }
function card24(m, key){ var id = ibId(m && (m.inboxId || m.leadId)); M24[id] = Object.assign({ key: s(key) }, m);
  return (m.phone ? '<div style="margin-top:6px"><a href="tel:' + esc(dig(m.phone)) + '" style="color:#1d4ed8;font-weight:800">📞 ' + esc(tidy(m.phone)) + '</a></div>' : '') + box(id, '24') + (+m.older ? '<div style="margin-top:8px;font-size:13px;color:#475569">' + (+m.older) + ' older Google lead' + (+m.older === 1 ? '' : 's') + ' nobody took: on Leads, under Leads at risk.</div>' : ''); }
function gone24(id){ var m = M24[ibId(id)]; if (!m) return; try { if (W._gcInbox && W._gcInbox.gone) ST.call(W, function(){ W._gcInbox.gone(m.key); }, 1500); } catch (e) {} }
function mark(id, body, q, t, undo){
  var z = BAD[id] || (BAD[id] = {}); if (z.busy) return Promise.resolve(null); z.busy = true; z.msg = ''; z.ask = false; repaint(id);
  return api(q, Object.assign({ leadId: id }, body)).then(function(j){ z.busy = false; if (!j || !j.ok) { z.msg = s(j && j.error) || LATER; repaint(id); return j; }
    if (t) DONE[id] = { t: t, undo: undo, at: Date.now() }; else delete DONE[id]; repaint(id); return j; });
}
function own(id, f){ var l = lead(id), H = W._gcLeadsHub; try { if (l && H && H.patchLead) return Promise.resolve(H.patchLead(l.id, f)).then(function(){}, function(){}); } catch (e) {} return Promise.resolve(); }
function good(id){ return mark(id, { verdict: 'good', noCust: true }, 'lsamark=1', 'Good lead. It is in Needs assigning.').then(function(j){ if (!j || !j.ok) return; var at = new Date().toISOString(), n = me().name; gone24(id);
  return own(id, function(x){ x.lsaCheck = 'good'; x.leadExtra = Object.assign({}, obj(x.leadExtra), { lsaCheck: 'good' }); x.lsaDecidedBy = n; x.lsaDecidedAt = at; if (!s(obj(x.lwMade).at)) x.lwMade = { at: at, by: n, was: 'lsa' }; }); }); }
function bad(id, why){
  if (/^no phone number$/i.test(why)) return badNo(id).then(function(j){ if (j && j.ok) gone24(id); });
  return mark(id, { verdict: 'bad', reason: why }, 'lsamark=1', 'Bad lead: ' + why).then(function(j){ if (!j || !j.ok) return; var at = new Date().toISOString(), n = me().name; gone24(id);
    return own(id, function(x){ x.lsaCheck = 'bad'; x.leadExtra = Object.assign({}, obj(x.leadExtra), { lsaCheck: 'bad' }); x.lsaReason = why; x.lsaReasonBy = x.lsaDecidedBy = n; x.lsaReasonAt = x.lsaDecidedAt = at; x.stage = 'Lost'; x.lostAt = x.stageChangedAt = at; x.lostReason = 'LSA — not a real lead (' + why + ')'; }); }); }
function badNo(id){ return mark(id, { op: 'bad' }, 'lsanoph=1', 'Marked bad: no phone number', true); }   /* the server closes the lead and the to-do */

D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-ls2-to],[data-ls2-undo],[data-ls2-note],[data-ls2-hear],[data-ls2-x],[data-ls2-phgo],[data-ls2-badno],[data-ls2-unbad],[data-ls2-found],[data-ls2-good],[data-ls2-bad],[data-ls2-why]') : null;
  var m = D.getElementById('gc-ls2-menu'); if (m && !(t && m.contains(t)) && !m.contains(e.target) && !(e.target.closest && e.target.closest('[data-spm-row]'))) closeMenu();
  if (!t) return; e.preventDefault(); e.stopPropagation(); var g = function(a){ return t.getAttribute(a); }, v;
  if (t.hasAttribute('data-ls2-x')) { var p = t.closest('#gc-ls2-menu,#gc-ls2-play'); if (p) p.remove(); return; }
  if (g('data-ls2-to')) { go(g('data-id'), g('data-ls2-to')); return; }
  if ((v = g('data-ls2-undo'))) { t.disabled = true; undo(v); return; }
  if ((v = g('data-ls2-note'))) { var l = lead(v); closeMenu(); if (!l) return; try { if (W._gcInbox && W._gcInbox.close) W._gcInbox.close(); if (W._setView) W._setView('leads'); } catch (x) {} ST.call(W, function(){ try { W._gcLeadsHub.open(l.id); } catch (x) {} P().openPick(l.id); }, 60); return; }
  if ((v = g('data-ls2-hear'))) { hear(v, t); return; }
  if ((v = g('data-ls2-phgo'))) { var i = t.closest('[data-ls2-phrow]').querySelector('input'); savePhone(v, i && i.value); return; }
  if ((v = g('data-ls2-badno'))) { badNo(v); return; }
  if ((v = g('data-ls2-unbad'))) { mark(v, { op: 'undo' }, 'lsanoph=1', ''); return; }
  if ((v = g('data-ls2-found'))) { ASK[v] = 1; repaint(v); var b = D.querySelector('[data-ls2-phin="' + v.replace(/["\\]/g, '') + '"]'); if (b) b.focus(); return; }
  if ((v = g('data-ls2-good'))) { good(v); return; }
  if ((v = g('data-ls2-bad'))) { BAD[v] = Object.assign(BAD[v] || {}, { ask: !(BAD[v] && BAD[v].ask), msg: '' }); repaint(v); return; }
  if ((v = g('data-ls2-why'))) { bad(g('data-id'), v); }
}, true);
D.addEventListener('input', function(e){ var t = e.target, v = t && t.getAttribute && t.getAttribute('data-ls2-phin'); if (v) { PH[v] = Object.assign(PH[v] || {}, { v: t.value }); } }, true);
D.addEventListener('keydown', function(e){ var v = e.key === 'Enter' && e.target && e.target.getAttribute && e.target.getAttribute('data-ls2-phin'); if (v) { e.preventDefault(); e.stopPropagation(); savePhone(v, e.target.value); } }, true);
W._gcLsaSend = { strip: strip, go: go, undo: undo, menu: menu, sendable: sendable, hold: hold, forLsa: forLsa, hearBtn: hearBtn, hear: hear, au: au, heard: heard, phoneBox: phoneBox, pageTop: pageTop, pagePhone: pagePhone, sig: sig, linkOf: linkOf, mktCard: mktCard, card24: card24, gone24: gone24, isLsa: isLsa, noPh: noPh, state: function(id){ return S[ibId(id)] || null; } };
})();
