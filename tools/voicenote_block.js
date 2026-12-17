/* __GC_PATCH_VOICENOTE__ patch VOICENOTE (owner 12/16, on the iPhone: "adding voice note should automatically listen to me, I don't
   want to click the button in my phone, and I should be able to post what I said by saying post so I can do this while driving and
   with no hands … when I clicked speak it went through other pages first").
   Hands-free 🎤 voice note, on top of patch AUTAI's sheet (window._gcAUTAI):
     • every way in (🎤 Speak / 🚗 Drive mode Voice note / the red 🎤 / 💎 Voice note / a job's 🎤) listens at once — the recognition
       starts inside the same tap (iOS needs the tap), in Safari and in the installed app; the mic permission is the phone's, asked once;
     • a big "🎙 Listening…" with the words as they come; ⏹ Stop / 🎙 Listen and ✅ Post stay as buttons;
     • say "post" (or "post it", "save", "send it") → it is posted to the job and said out loud: "Posted to <job>";
       "post to Brinkley" picks that job (among the speaker's jobs) first; "which job" says which job it goes to; "cancel" throws it away;
       "new line" starts a new line; the command words never stay in the note;
     • the phone stops listening on a silence: it starts again by itself while the sheet is open, for about 2 minutes (local only —
       nothing here calls the cloud);
     • a trade in the note ("flooring") can show APPROVED subs as a staff-only hint (window._gcSubOk) — a voice note never sends a sub
       anything.
   The 🎤 Speak tile is taken on the window's first click listener and opens the sheet in one step (no other handler, tab or page runs
   on that tap; a second press of the same tap is ignored).
   window._gcVoiceNote = { open(pid), attach(ov), parse(seg), matchJob(name, ov), post(jobName), cancel(), state() } */
(function(W){
'use strict';
if (W._gcVoiceNote) return;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function A(){ return W._gcAUTAI || null; }
var MAXMS = 120000;
var V = { ov: null, until: 0, stopped: false, parts: [], interim: '', busy: false, spoken: [], restarts: 0, opens: 0, taps: 0, lastOpen: 0, cmds: [] };

/* ── the words: one final piece at a time ── */
var T_END = '[\\s.,!?;:]*$';
var RX = {
  postTo: new RegExp('(?:^|[\\s,.;:])(?:post|save|send)(?:\\s+(?:it|this|that|the note))?\\s+(?:to|on|for|in|under)\\s+(?:the\\s+)?(?:job\\s+)?([a-z0-9][a-z0-9\'&.\\- ]{1,40}?)(?:\\s+job)?' + T_END, 'i'),
  postEnd: new RegExp('(?:^|[\\s,.;:])(?:post it|post this|post that|save it|save this|send it|send this|okay post|ok post)' + T_END, 'i'),
  postOnly: new RegExp('^\\s*(?:post|save|send|post it|save it|send it)' + T_END, 'i'),
  cancelOnly: new RegExp('^\\s*(?:cancel|cancel it|cancel that|cancel this|cancel the note|never ?mind|discard(?: it)?|throw it away)' + T_END, 'i'),
  cancelEnd: new RegExp('(?:^|[\\s,.;:])(?:cancel (?:it|that|this|the note)|never ?mind)' + T_END, 'i'),
  which: new RegExp('(?:^|[\\s,.;:])which job\\??' + T_END, 'i')
};
function parse(seg){
  var t = String(seg == null ? '' : seg), m;
  var o = { text: t, cmd: '', job: '' };
  if (RX.cancelOnly.test(t)) return { text: '', cmd: 'cancel', job: '' };
  if ((m = RX.cancelEnd.exec(t))) return { text: t.slice(0, m.index).trim(), cmd: 'cancel', job: '' };
  if ((m = RX.postTo.exec(t))) return { text: t.slice(0, m.index).trim(), cmd: 'post', job: s(m[1]).replace(/[.,!?]+$/, '') };
  if (RX.postOnly.test(t)) return { text: '', cmd: 'post', job: '' };
  if ((m = RX.postEnd.exec(t))) return { text: t.slice(0, m.index).trim(), cmd: 'post', job: '' };
  if ((m = RX.which.exec(t))) return { text: t.slice(0, m.index).trim(), cmd: 'which', job: '' };
  o.text = t.replace(/\s*\bnew (?:line|paragraph)\b[\s.,]*/gi, '\n');
  return o;
}
/* "Brinkley" → the job in the sheet's list (the speaker's jobs) whose name has it */
var JSTOP = { the: 1, job: 1, and: 1, for: 1, at: 1, on: 1, house: 1, project: 1 };
function words(t){ return low(t).replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter(function(w){ return w.length >= 3 && !JSTOP[w]; }); }
function matchJob(name, ov){
  ov = ov || V.ov; var sel = ov && ov.querySelector('#_gcMicJob'); if (!sel) return null;
  var n = low(name).replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim(), ws = words(name); if (!n) return null;
  var best = null, bs = 0, tie = false;
  Array.prototype.forEach.call(sel.options, function(o){
    if (!o.value) return; var t = ' ' + low(o.textContent).replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ') + ' ';
    var sc = t.indexOf(' ' + n + ' ') > -1 ? 100 : 0;
    ws.forEach(function(w){ if (t.indexOf(' ' + w + ' ') > -1) sc += 10; else if (w.length >= 5 && t.indexOf(' ' + w) > -1) sc += 4; });
    if (sc > bs) { bs = sc; best = o; tie = false; } else if (sc && sc === bs) tie = true;
  });
  return bs && !tie ? { id: best.value, name: s(best.textContent).replace(/\s+·\s+PO\s+.*$/, '') } : null;
}
function jobName(ov){ var sel = ov && ov.querySelector('#_gcMicJob'), o = sel && sel.options[sel.selectedIndex]; return o && o.value ? s(o.textContent).replace(/\s+·\s+PO\s+.*$/, '') : ''; }

/* ── out loud (the phone's own voice; nothing leaves the phone) ── */
function say(t){
  V.spoken.push(t);
  try { var ss = W.speechSynthesis, U = W.SpeechSynthesisUtterance; if (ss && U) { try { ss.cancel(); } catch (e) {} var u = new U(t); u.lang = 'en-US'; u.rate = 1; ss.speak(u); } } catch (e) {}
}

/* ── the panel on the sheet ── */
var CSS = '.gcvn{border:2px solid #dc2626;border-radius:14px;background:#fff5f5;color:#1f2937;padding:12px;margin:0 0 10px;font-family:Inter,-apple-system,Segoe UI,sans-serif}' +
  '.gcvn-big{font:800 26px/1.2 Inter,-apple-system,sans-serif;color:#b91c1c;display:flex;align-items:center;gap:8px}.gcvn.off .gcvn-big{color:#64748b}' +
  '.gcvn:not(.off) .gcvn-dot{width:12px;height:12px;border-radius:50%;background:#dc2626;animation:gcvnp 1.1s infinite}@keyframes gcvnp{50%{opacity:.25}}' +
  '.gcvn-live{min-height:44px;font:600 17px/1.4 Inter,-apple-system,sans-serif;margin:8px 0;white-space:pre-wrap;color:#0f172a}.gcvn-live i{color:#64748b;font-style:normal}' +
  '.gcvn-job{font:700 14px Inter,sans-serif;color:#334155}.gcvn-tip{font:600 12.5px/1.4 Inter,sans-serif;color:#64748b;margin-top:6px}' +
  '.gcvn-row{display:flex;gap:8px;margin-top:8px}.gcvn-row button{flex:1;min-height:52px;border:none;border-radius:12px;font:800 17px Inter,sans-serif;cursor:pointer}' +
  '.gcvn-stop{background:#e2e8f0;color:#0f172a}.gcvn-post{background:#16a34a;color:#fff}.gcvn-hint{font:700 13px Inter,sans-serif;color:#7c2d12;background:#fff7ed;border-radius:8px;padding:6px 8px;margin-top:6px}' +
  '.gcvn-msg{font:800 16px Inter,sans-serif;margin-top:6px}.gcvn-msg.ok{color:#15803d}.gcvn-msg.bad{color:#b91c1c}';
function css(){ if (D.getElementById('gc-voicenote-css')) return; var st = D.createElement('style'); st.id = 'gc-voicenote-css'; st.setAttribute('data-gc-keep', '1'); st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
function panel(ov){
  var p = ov.querySelector('#_gcVnLive'); if (p) return p;
  css(); p = D.createElement('div'); p.id = '_gcVnLive'; p.className = 'gcvn'; p.setAttribute('role', 'status'); p.setAttribute('aria-live', 'polite');
  p.innerHTML = '<div class="gcvn-big"><span class="gcvn-dot"></span><span data-vn="big">🎙 Listening…</span></div><div class="gcvn-job" data-vn="job"></div>' +
    '<div class="gcvn-live" data-vn="live"><i>Talk now…</i></div><div class="gcvn-hint" data-vn="hint" style="display:none"></div><div class="gcvn-msg" data-vn="msg"></div>' +
    '<div class="gcvn-row"><button type="button" class="gcvn-stop" data-vn="stop">⏹ Stop</button><button type="button" class="gcvn-post" data-vn="post">✅ Post</button></div>' +
    '<div class="gcvn-tip">Say <b>“post”</b> to save it · <b>“post to</b> a job name<b>”</b> · <b>“cancel”</b> to throw it away</div>';
  var sh = ov.querySelector('.gcautai-sheet'), hd = sh && sh.querySelector('.gcautai-h');
  if (hd && hd.nextSibling) sh.insertBefore(p, hd.nextSibling); else if (sh) sh.insertBefore(p, sh.firstChild);
  p.querySelector('[data-vn="stop"]').onclick = function(){ if (V.stopped) listenAgain(ov); else stop(ov, 'Stopped — tap 🎙 Listen to talk again'); };
  p.querySelector('[data-vn="post"]').onclick = function(){ post(''); };
  return p;
}
function q(ov, k){ var p = ov && ov.querySelector('#_gcVnLive'); return p ? p.querySelector('[data-vn="' + k + '"]') : null; }
function paint(ov){
  if (!ov || !ov.isConnected) return;
  var p = panel(ov), txt = V.parts.join(' ').replace(/ ?\n ?/g, '\n'), lv = q(ov, 'live');
  lv.innerHTML = txt || V.interim ? esc(txt) + (V.interim ? ' <i>' + esc(V.interim) + '</i>' : '') : '<i>Talk now…</i>';
  var jn = jobName(ov); q(ov, 'job').textContent = jn ? 'Job: ' + jn : 'No job picked — say “post to” and the job name';
  p.classList.toggle('off', !!V.stopped);
  q(ov, 'big').textContent = V.busy ? '⏳ Posting…' : V.stopped ? '⏸ Not listening' : '🎙 Listening…';
  q(ov, 'stop').textContent = V.stopped ? '🎙 Listen' : '⏹ Stop';
}
function setText(ov){
  var ta = ov.querySelector('#_gcMicText'); if (!ta) return;
  var v = (V.base ? V.base : '') + V.parts.join(' ').replace(/ ?\n ?/g, '\n') + (V.interim ? (V.parts.length ? ' ' : '') + V.interim : '');
  if (ta.value !== v) { ta.value = v; try { ta.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {} }
}
function msg(ov, t, cls){ var m = q(ov, 'msg'); if (m) { m.textContent = t || ''; m.className = 'gcvn-msg' + (cls ? ' ' + cls : ''); } }

/* a trade said → approved subs only, a staff-only hint (never sent) */
var TRADES = ['flooring', 'floor', 'drywall', 'paint', 'painting', 'plumbing', 'plumber', 'electrical', 'electrician', 'hvac', 'roofing', 'roof', 'tile', 'framing', 'concrete', 'cabinets', 'countertops', 'insulation', 'siding', 'gutters', 'windows', 'doors', 'trim', 'masonry', 'demo', 'demolition', 'landscaping', 'fencing'];
function tradeHint(ov){
  var h = q(ov, 'hint'); if (!h) return;
  var t = ' ' + low(V.parts.join(' ')) + ' ', tr = TRADES.filter(function(w){ return t.indexOf(' ' + w + ' ') > -1; })[0];
  if (!tr) { h.style.display = 'none'; h.textContent = ''; return; }
  var stem = tr.replace(/(ing|er|ian|s)$/, '').slice(0, 5), c = W._crm || {}, OK = W._gcSubsOk || function(){ return []; };
  var L = OK(arr(c.subs)).filter(function(r){ return r && r.isSub !== false && low([r.trade].concat(arr(r.trades)).join(' ')).indexOf(stem) > -1; }).slice(0, 3).map(function(r){ return s(r.name || r.company); }).filter(Boolean);
  if (!L.length) { h.style.display = 'none'; h.textContent = ''; return; }
  h.style.display = ''; h.textContent = '👷 Staff only — approved ' + tr + ' subs: ' + L.join(', ') + ' (nothing is sent to them)';
}

/* ── listening ── */
function micRec(){ try { return A() && A().micRec ? A().micRec() : null; } catch (e) { return null; } }
function stop(ov, why){
  V.stopped = true; V.interim = '';
  try { if (A() && A().micStop) A().micStop(); } catch (e) {}
  if (ov && ov.isConnected) { setText(ov); paint(ov); if (why) msg(ov, why); var rb = ov.querySelector('#_gcMicRec'); if (rb) { rb.classList.remove('on'); } }
}
function listenAgain(ov){
  var rb = ov.querySelector('#_gcMicRec'); if (!rb || typeof rb.onclick !== 'function') return;
  V.stopped = false; V.until = Date.now() + MAXMS; msg(ov, '');
  V.base = ov.querySelector('#_gcMicText') ? ov.querySelector('#_gcMicText').value.replace(/\s*$/, ' ').replace(/^\s+$/, '') : '';
  V.parts = []; V.interim = '';
  try { rb.onclick(); } catch (e) {}
  hook(ov); paint(ov);
}
function hook(ov){
  var r = micRec(); if (!r || r.__gcvn) return !!r;
  r.__gcvn = true;
  var oRes = r.onresult, oEnd = r.onend, oErr = r.onerror;
  r.onresult = function(ev){
    try { if (oRes) oRes.call(r, ev); } catch (e) {}
    if (V.ov !== ov || !ov.isConnected) return;
    var interim = '', cmd = null;
    for (var i = ev.resultIndex || 0; i < ev.results.length; i++) {
      var res = ev.results[i], t = res && res[0] ? s(res[0].transcript) : ''; if (!t) continue;
      if (res.isFinal) {
        var pz = parse(t); if (pz.text) V.parts.push(pz.text);
        if (pz.cmd) { cmd = pz; V.cmds.push(pz.cmd + (pz.job ? ':' + pz.job : '')); }
      } else interim += (interim ? ' ' : '') + t;
    }
    V.interim = cmd ? '' : interim;
    V.until = Date.now() + MAXMS;   /* talking keeps it open */
    setText(ov); tradeHint(ov); paint(ov);
    if (cmd) run(cmd);
  };
  r.onend = function(){
    if (V.ov === ov && ov.isConnected && !V.stopped && !V.busy && Date.now() < V.until) { V.restarts++; try { if (oEnd) oEnd.call(r); } catch (e) {} return; }   /* a silence: listen again (local) */
    stop(ov, V.busy || !ov.isConnected ? '' : 'Stopped listening — tap 🎙 Listen to talk again');
  };
  r.onerror = function(ev){
    var e = s(ev && ev.error);
    if (/^(no-speech|aborted|network)$/.test(e) && !V.stopped && Date.now() < V.until) return;   /* onend starts it again */
    try { if (oErr) oErr.call(r, ev); } catch (x) {}
    stop(ov, /not-allowed|service-not-allowed/.test(e) ? 'The microphone is not allowed — allow it for this app in Settings, or tap the 🎤 on your keyboard.' : 'Listening stopped (' + (e || 'error') + ').');
  };
  return true;
}
function attach(ov){
  if (!ov) return;
  V.ov = ov; V.stopped = false; V.busy = false; V.parts = []; V.interim = ''; V.base = ''; V.until = Date.now() + MAXMS; V.opens++; V.lastOpen = Date.now();
  var rb = ov.querySelector('#_gcMicRec'); if (rb) rb.style.display = 'none';   /* the panel's ⏹ / 🎙 takes its place */
  ov.setAttribute('data-gcvn', '1');
  panel(ov); if (!hook(ov)) { V.stopped = true; msg(ov, 'Tap the 🎤 on your keyboard to talk — then say or tap ✅ Post.'); }
  var js = ov.querySelector('#_gcMicJob'); if (js) js.addEventListener('change', function(){ paint(ov); });
  paint(ov);
}

/* ── the commands ── */
function run(c){
  var ov = V.ov; if (!ov || !ov.isConnected) return;
  if (c.cmd === 'cancel') return cancel();
  if (c.cmd === 'which') { var jn = jobName(ov); say(jn ? 'This note goes to ' + jn + '. Say post, or post to and another job name.' : 'No job picked. Say post to and the job name.'); return; }
  if (c.cmd === 'post') return post(c.job);
}
function cancel(){
  var ov = V.ov; stop(ov, ''); V.parts = [];
  try { if (A() && A().closeMic) A().closeMic(); else if (ov) ov.remove(); } catch (e) {}
  V.ov = null; say('Cancelled. Nothing was saved.');
}
var NEED_JOB = { note: 1, board: 1, portal: 1, co: 1, log: 1, sched: 1 };
function post(jobSaid){
  var ov = V.ov; if (!ov || !ov.isConnected || V.busy) return;
  var sel = ov.querySelector('#_gcMicJob');
  if (jobSaid) {
    var m = matchJob(jobSaid, ov);
    if (!m) { msg(ov, 'No job called “' + jobSaid + '” — say “post to” and the job name, or pick it above.', 'bad'); say('I did not find a job called ' + jobSaid + '. Say post to and the job name.'); return; }
    if (sel && sel.value !== m.id) { sel.value = m.id; try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {} }
  }
  var st = ov.__state || {}, dests = Object.keys(st.sel || {}).filter(function(k){ return st.sel[k]; });
  setText(ov);
  var text = s(ov.querySelector('#_gcMicText') && ov.querySelector('#_gcMicText').value), jn = jobName(ov);
  if (!text) { msg(ov, 'Say the note first, then “post”.', 'bad'); say('I did not catch the note. Say it, then say post.'); return; }
  if (!jn && dests.some(function(d){ return NEED_JOB[d]; })) { msg(ov, 'Which job? Say “post to” and the job name.', 'bad'); say('Which job? Say post to and the job name.'); paint(ov); return; }
  V.busy = true; stop(ov, ''); V.busy = true; paint(ov);
  var go = ov.querySelector('#_gcMicGo'); if (go) go.click();
  var pb = ov.querySelector('#_gcMicPost'); if (pb && !pb.disabled) pb.click();
  Array.prototype.forEach.call(ov.querySelectorAll('[data-vs]:not(.vsdone) [data-vs-add]'), function(b){ if (!b.disabled) b.click(); });
  var t0 = Date.now();
  (function wait(){
    var R = Array.prototype.map.call(ov.querySelectorAll('#_gcMicActs ._gcARes'), function(x){ return s(x.textContent); });
    var done = R.length && R.every(function(x){ return /^[✓⚠]/.test(x); });
    if (!done && Date.now() - t0 < 15000) { later(wait, 150); return; }
    V.busy = false;
    var good = done && R.every(function(x){ return /^✓/.test(x); });
    if (good) { var t = jn ? 'Posted to ' + jn : 'Posted'; if (ov.isConnected) { msg(ov, '✅ ' + t, 'ok'); paint(ov); } say(t + '.'); }
    else { var bad = R.filter(function(x){ return /^⚠/.test(x); })[0] || 'it did not post'; if (ov.isConnected) { msg(ov, '⚠ Not posted — ' + bad.replace(/^⚠\s*/, ''), 'bad'); paint(ov); } say('Not posted. ' + bad.replace(/^⚠\s*/, '')); }
  })();
}

/* ── the way in: the 🎤 Speak tile / 🚗 Drive mode Voice note — first on the window, one step, a second press of the same tap ignored ── */
function open(pid){
  var cur = D.getElementById('_gcMicOv');
  if (cur && cur.getAttribute('data-gcvn') === '1' && Date.now() - V.lastOpen < 2500) return cur;   /* the same tap pressed again (a tap-without-click replay) */
  try { Array.prototype.forEach.call(D.querySelectorAll('.gc-ra-sheet'), function(o){ o.remove(); }); } catch (e) {}
  return A() && A().speak ? A().speak(pid != null ? pid : null) : null;
}
W.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest || !A() || typeof A().speak !== 'function') return;
  var b = t.closest('[data-ra-a="speak"], .gc-fs-drive [data-fs-dr="voice"]'); if (!b || b.disabled) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  V.taps++;
  try { open(b.getAttribute('data-pid') || null); } catch (x) { try { console.warn('[GC VOICENOTE]', x); } catch (y) {} }
}, true);

W._gcVoiceNote = { open: open, attach: attach, parse: parse, matchJob: matchJob, post: post, cancel: cancel, say: say,
  state: function(){ return { open: !!(V.ov && V.ov.isConnected), stopped: V.stopped, busy: V.busy, parts: V.parts.slice(), spoken: V.spoken.slice(), restarts: V.restarts, opens: V.opens, taps: V.taps, cmds: V.cmds.slice(), until: V.until }; } };
})(window);
