/* __GC_PATCH_VOICELOG__ — 🎤 Talk my daily log (tools/patch_VOICELOG.py, owner 12/7).   (patch VOICELOG)
   Owner: "Talk-to-text daily log. A PM records 30 seconds in the truck. It becomes the daily log, adds the photos, and posts a short
   update to the customer's portal."
   WHERE: GrayCo Field — the PM's phone job page (🎤 Talk my daily log, under the 8 buttons), the job page tiles (🎤 next to 📒 Daily
   Log), Home's ➕ More; the desk job page's 🏠 Home · 🔐 Codes · 📋 Inspections bar; the Site Book's Daily log (every device).
   HOW:
     1. 🎤 Tap and talk — up to 60 s. The phone's own speech recognition writes the words live (nothing leaves the phone for that).
        Where it is not there: a recording goes to the CRM's existing transcription path (voice-intake.js "transcribe", only when the
        server has that key — the option is hidden otherwise); else the box is typed (the keyboard's own 🎤 dictation works).
     2. ✨ Make my daily log — voice-intake.js "dailylog" (the CRM's own AI helper, _lib/ai.js) sorts the PM's words into work done ·
        crew / people on site · materials · issues / delays · next steps · weather, keeping his words (a line that was not said is
        dropped — _lib/voicelog.js grounded). No AI / no signal: the same sorting of his sentences, here, word for word.
     3. 📸 Today's photos of the job (GrayCo Photos taken today, CompanyCam photos already on this device, the job's files added today)
        with checkboxes.
     4. 💾 Save daily log — the Site Book's own daily log for today (gc_sitebook, patch RP's SB: the same record the 📒 Daily Log tile
        opens). "✓ Saved" shows only after the cloud has it (one read of the record); with no signal it says so — the Site Book's
        own queue keeps it on the phone and sends it again by itself (also after a reload).
     5. 📣 Customer update — a DRAFT made from it (no prices, internal notes, sub / crew pay or blame: _lib/voicelog.js scrub), for the
        PM to edit. It goes to the customer's portal ONLY when he taps "📣 Post to portal" (project.portalPosts, like the portal card's
        📣 Post). Never an e-mail or a text. No button when the job's portal is off; held while ⏸ data-entry mode is on. Who may post:
        the same rule as the portal card (patch FIELDPORTAL perms: admins / office / the job's PM); anyone else asks the PM (✅ Approvals,
        the Site Book's "Approve & post").
   No pop-up dialogs, no timers that reach the cloud (the 60 s clock and the "Saved" watch read this page only). Console: _gcVoiceLog */
(function(){
'use strict';
if (window.__GC_PATCH_VOICELOG__) return; window.__GC_PATCH_VOICELOG__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
var VL = W._gcVoiceLogLib;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function today(){ return ymd(new Date()); }
function dayOf(v){ var t = Date.parse(s(v)); if (!t) return s(v).slice(0, 10); return ymd(new Date(t)); }
function C(){ return W._crm || {}; }
function proj(pid){ return arr(C().projects).filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0]; return u ? s(u.name) : (s(lsGet('grayco_user')) || e); }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function role(){ try { return W._gcRP && typeof W._gcRP.role === 'function' ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function samePM(p){ try { if (typeof W._gcSamePM === 'function') return !!W._gcSamePM(p.pm, { name: myName() }, p); } catch (e) {} return !!p && low(p.pm) === low(myName()); }
function perms(p){
  try { if (W._gcFP && typeof W._gcFP.perms === 'function') { var x = W._gcFP.perms(p.id); if (x) return x; } } catch (e) {}
  var all = realAdmin() || /admin|office/i.test(role()), mine = all || samePM(p), pm = !all && mine && /project manager|\bapm\b|assistant p/i.test(role());
  return { cust: all || pm, photos: mine };
}
function canPost(p){ return !!p && !!perms(p).cust; }
function canLog(p){ var x = p ? perms(p) : {}; return !!(x.photos || x.cust); }
function paused(){ try { var st = W._gcPause && W._gcPause.state(); return !!(st && st.paused); } catch (e) { return false; } }
function SB(){ try { return W._gcRP && W._gcRP.site ? W._gcRP.site() : null; } catch (e) { return null; } }
function creds(){ return { u: (s(lsGet('grayco_sb_url')) || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k: s(lsGet('grayco_sb_key')) }; }
function cloudGet(key){
  if (typeof W._gcCloudGet === 'function') return Promise.resolve(W._gcCloudGet(key));
  var c = creds(); if (!c.k) return Promise.resolve(null);
  return W.fetch(c.u + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&select=value', { headers: { apikey: c.k, Authorization: 'Bearer ' + c.k }, cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; }).then(function(rows){ var v = rows && rows[0] ? rows[0].value : null; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; });
}
function fn(path, body, method){
  return W.fetch('/.netlify/functions/' + path, method === 'GET' ? { method: 'GET', cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: t.slice(0, 200) }; } j.__status = r.status; return j; }); },
      function(e){ return { ok: false, offline: true, error: 'No signal (' + s(e && e.message) + ')', __status: 0 }; });
}
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  var t = D.getElementById('gc-vl-toast'); if (!t) { t = D.createElement('div'); t.id = 'gc-vl-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); D.body.appendChild(t); }
  t.textContent = m; t.style.display = 'block'; later(function(){ t.style.display = 'none'; }, 4000);
}
var LOG = [];
function log(what, o){ LOG.push(Object.assign({ at: nowIso(), what: what }, o || {})); if (LOG.length > 60) LOG.shift(); }

/* ── who may use it, which jobs ── */
function myJobs(){
  var L = arr(C().projects).filter(function(p){ return p.deleted !== true && p.archived !== true && !/complete|closed|lost|cancel|dead|archived/i.test(s(p.status)) && canLog(p); });
  var mine = L.filter(samePM), rest = L.filter(function(p){ return mine.indexOf(p) < 0; });
  var by = function(a, b){ return s(b.updatedAt) < s(a.updatedAt) ? -1 : 1; };
  return mine.sort(by).concat(rest.sort(by)).slice(0, 120);
}
function currentPid(){
  try { var cj = W._gcCurrentJob; if (cj && cj.id && proj(cj.id)) return String(cj.id); } catch (e) {}
  try { var op = W._gcOpenProject; if (op && op.id && proj(op.id)) return String(op.id); } catch (e) {}
  var d = D.getElementById('_gcJobDash'), b = d && d.querySelector('[data-pid]'); if (b && proj(b.getAttribute('data-pid'))) return b.getAttribute('data-pid');
  return '';
}

/* ── the phone's speech recognition (as patch AUTAI's 🎤: Safari yes, a home-screen app on iPhone no) ── */
function speechCtor(){ return W.SpeechRecognition || W.webkitSpeechRecognition || null; }
function speechUsable(){
  try { if (W._gcAUTAI && typeof W._gcAUTAI.speechUsable === 'function') return !!W._gcAUTAI.speechUsable(); } catch (e) {}
  if (!speechCtor()) return false;
  var sa = false; try { sa = !!(W.navigator.standalone || (W.matchMedia && W.matchMedia('(display-mode: standalone)').matches)); } catch (e) {}
  return !(/iPhone|iPad|iPod/.test(navigator.userAgent) && sa);
}
var CAPS = null;
function caps(){ if (CAPS) return Promise.resolve(CAPS); return fn('voice-intake?caps=1', null, 'GET').then(function(j){ CAPS = { ai: !!j.ai, transcribe: !!j.transcribe }; return CAPS; }); }

/* ── today's photos of the job ── */
function isImg(x){ return /^image\//i.test(s(x.type || x.mime)) || /\.(jpe?g|png|webp|hei[cf]|gif)$/i.test(s(x.name || x.fileName || x.ref)); }
function photosToday(pid){
  var t = today(), out = [], seen = {};
  var add = function(x){ if (!x.id || seen[x.id]) return; seen[x.id] = 1; out.push(x); };
  try {
    var P = W._gcPhotos;
    arr(P && typeof P.records === 'function' ? P.records() : []).forEach(function(r){
      if (r.deleted === true || r.source === 'ccflag' || String(r.jobId) !== String(pid) || dayOf(r.at || r.takenAt || r.createdAt || r.addedAt) !== t) return;
      add({ id: s(r.id), name: s(r.note || r.name || r.tag) || 'Photo', ref: s(r.annotatedRef || r.ref), thumbRef: s(r.thumbRef || r.annotatedRef || r.ref), src: r.source === 'companycam' ? 'CompanyCam' : 'GrayCo Photos', at: s(r.at || r.takenAt) });
    });
  } catch (e) {}
  arr(C().projectDocs).forEach(function(d){
    if (d.deleted === true || String(d.pid || d.projectId) !== String(pid) || !isImg(d) || !s(d.ref) || dayOf(d.createdAt || d.uploadedAt || d.addedAt || d.date) !== t) return;
    add({ id: 'doc_' + s(d.id), name: s(d.name) || 'Job file', ref: s(d.ref), thumbRef: s(d.thumbRef || d.ref), src: 'Job files', at: s(d.createdAt || d.uploadedAt) });
  });
  return out.sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; });
}
/* CompanyCam photos the Photos app has already loaded on this device (never a new read from here) */
function ccToday(pid){
  try { var P = W._gcPhotos; if (!P || typeof P.ccLoad !== 'function') return Promise.resolve([]);
    return Promise.resolve(P.ccLoad(pid)).then(function(l){ var t = today(); return arr(l).filter(function(x){ return dayOf(x.at) === t; }).map(function(x){ return { id: s(x.id), name: s(x.note || x.tag) || 'CompanyCam photo', ref: '', url: s(x.thumbUrl || x.fullUrl), full: s(x.fullUrl), src: 'CompanyCam', at: s(x.at) }; }); }, function(){ return []; });
  } catch (e) { return Promise.resolve([]); }
}

/* ══ the sheet ══ */
function css(){
  if (D.getElementById('gc-vl-css')) return;
  var st = D.createElement('style'); st.id = 'gc-vl-css';
  st.textContent = [
    '#gc-vl{position:fixed;inset:0;z-index:2147483300;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font:15px/1.4 Inter,Arial,sans-serif;color:#111827}',
    '#gc-vl .in{background:#fff;width:100%;max-width:640px;max-height:94vh;display:flex;flex-direction:column;border-radius:16px 16px 0 0;box-shadow:0 -8px 30px rgba(0,0,0,.25)}',
    '@media (min-width:700px){#gc-vl{align-items:center}#gc-vl .in{border-radius:16px;max-height:90vh}}',
    '#gc-vl .hd{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid #e5e7eb}#gc-vl .hd h3{margin:0;font-size:18px;flex:1}',
    '#gc-vl .hd button{border:none;background:#f3f4f6;border-radius:10px;min-width:44px;min-height:44px;font-size:18px;cursor:pointer}',
    '#gc-vl .bd{overflow:auto;padding:12px 16px calc(16px + env(safe-area-inset-bottom,0px));-webkit-overflow-scrolling:touch}',
    '#gc-vl label{display:block;font-weight:700;font-size:13px;color:#374151;margin:10px 0 4px}',
    '#gc-vl select,#gc-vl textarea,#gc-vl input[type=text]{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:10px;font:16px Inter,Arial,sans-serif;color:#111827;background:#fff}',
    '#gc-vl textarea{min-height:64px;resize:vertical}',
    '#gc-vl .mic{display:block;width:100%;min-height:72px;border:none;border-radius:16px;background:#16a34a;color:#fff;font:800 20px Inter,Arial,sans-serif;cursor:pointer;margin-top:10px;touch-action:manipulation}',
    '#gc-vl .mic.on{background:#dc2626;animation:gcvlp 1.4s infinite}@keyframes gcvlp{50%{opacity:.82}}',
    '#gc-vl .m{font-size:13px;color:#4b5563;margin:6px 0}#gc-vl .hint{font-size:13px;color:#92400e;margin:6px 0;min-height:1px}',
    '#gc-vl .b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:48px;padding:10px 16px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:700 15px Inter,Arial,sans-serif;cursor:pointer;touch-action:manipulation}',
    '#gc-vl .b.pri{background:#16a34a;border-color:#16a34a;color:#fff}#gc-vl .b.post{background:#ea580c;border-color:#ea580c;color:#fff}#gc-vl .b[disabled]{opacity:.55;cursor:default}',
    '#gc-vl .w{width:100%;margin-top:10px}#gc-vl .sec{border-top:1px solid #e5e7eb;margin-top:14px;padding-top:6px}#gc-vl h4{margin:8px 0 2px;font-size:16px}',
    '#gc-vl .st{margin-top:8px;padding:8px 10px;border-radius:10px;font-weight:700;font-size:14px;display:none}#gc-vl .st.on{display:block}',
    '#gc-vl .st.ok{background:#dcfce7;color:#14532d}#gc-vl .st.wait{background:#fef3c7;color:#78350f}#gc-vl .st.bad{background:#fee2e2;color:#7f1d1d}',
    '#gc-vl .ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin-top:6px}',
    '#gc-vl .ph label{margin:0;font-weight:600;font-size:12px;color:#374151;border:1px solid #e5e7eb;border-radius:10px;padding:6px;display:flex;flex-direction:column;gap:4px;cursor:pointer}',
    '#gc-vl .ph .im{width:100%;aspect-ratio:1;border-radius:8px;background:#f3f4f6 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:26px}',
    '#gc-vl .ph input{width:22px;height:22px}#gc-vl .ph small{color:#6b7280;font-weight:500}',
    '#gc-vl .note{background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px;font-size:13px;color:#374151;margin-top:8px}',
    '#gc-vl-toast{display:none;position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;background:#111827;color:#fff;padding:10px 14px;border-radius:12px;font:600 14px Inter,Arial,sans-serif;max-width:calc(100vw - 32px)}',
    '.gc-fs-vl{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;margin:10px 0 0;border:none;border-radius:14px;background:#16a34a;color:#fff;font:800 17px Inter,Arial,sans-serif;cursor:pointer;touch-action:manipulation}',
    '.gc-sb-vl{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:8px 10px;margin:8px 0;font-size:13px;color:#14532d}.gc-sb-vl b{display:block;margin-top:4px}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
var S = null;   /* the open sheet's state */
var FIELDS = [['work', 'Work done', 'What got done today'], ['crew', 'Crew / people on site', 'Who was there (only if said)'], ['materials', 'Materials', 'Delivered, used or needed'],
  ['issues', 'Issues / delays', 'Anything holding the job up'], ['next', 'Next steps', 'What happens next'], ['weather', 'Weather', 'Only if said']];
function q(sel){ return S && S.o ? S.o.querySelector(sel) : null; }
function val(k){ var e = q('[data-vl-f="' + k + '"]'); return e ? s(e.value) : ''; }
function stat(which, txt, cls){ var b = q('[data-vl-st="' + which + '"]'); if (!b) return; b.className = 'st on ' + (cls || ''); b.textContent = txt; }
function close(){
  stopTalk(true);
  if (S && S.o) { S.o.remove(); if (S.pending) toast('📶 Your daily log is on this device — it goes up by itself when there is signal.'); }
  S = null;
}
function open(pid){
  if (S) close();
  pid = s(pid) || currentPid();
  var jobs = myJobs(); if (pid && !jobs.some(function(p){ return String(p.id) === String(pid); }) && proj(pid) && canLog(proj(pid))) jobs.unshift(proj(pid));
  if (!pid && jobs.length) pid = String(jobs[0].id);
  css();
  var o = D.createElement('div'); o.id = 'gc-vl'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1');
  o.innerHTML = '<div class="in" role="dialog" aria-label="Talk my daily log"><div class="hd"><h3>🎤 Talk my daily log</h3><button type="button" data-vl="x" aria-label="Close">✕</button></div><div class="bd">' +
    '<label for="gc-vl-job">Job</label><select id="gc-vl-job" data-vl-f="job">' + (jobs.length ? jobs.map(function(p){ return '<option value="' + esc(p.id) + '"' + (String(p.id) === String(pid) ? ' selected' : '') + '>' + esc(s(p.name) || s(p.client) || p.id) + (p.address ? ' — ' + esc(p.address) : '') + '</option>'; }).join('') : '<option value="">No jobs of yours</option>') + '</select>' +
    '<button type="button" class="mic" data-vl="talk" aria-label="Tap and talk">🎤 Tap and talk</button>' +
    '<div class="m" data-vl-tm>Up to 60 seconds: what got done, who was there, materials, problems, what\'s next, the weather.</div>' +
    '<label for="gc-vl-said">What you said</label><textarea id="gc-vl-said" data-vl-f="said" rows="4" placeholder="Talk, or type here (the keyboard\'s 🎤 works too)"></textarea>' +
    '<div class="hint" data-vl-hint role="status"></div>' +
    '<button type="button" class="b pri w" data-vl="make">✨ Make my daily log</button>' +
    '<div data-vl-log hidden></div></div></div>';
  o.addEventListener('click', onClick);
  o.addEventListener('change', function(e){ if (e.target && e.target.getAttribute('data-vl-f') === 'job') { var said = val('said'); var np = s(e.target.value); close(); open(np); if (said) { var t = q('[data-vl-f="said"]'); if (t) t.value = said; } } });
  D.body.appendChild(o);
  S = { o: o, pid: pid, how: 'typed', said0: '', rec: null, media: null, on: false, t0: 0, photos: [], ai: false, logId: '', base: null, want: '', pending: false, verifying: false, verifies: 0, post: null };
  log('open', { pid: pid });
  if (!pid) { hint('Pick a job first.'); }
  return o;
}
function hint(t){ var h = q('[data-vl-hint]'); if (h) h.textContent = t || ''; }
function onClick(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-vl]') : null;
  if (!t && e.target === S.o) { close(); return; }
  if (!t) return;
  var a = t.getAttribute('data-vl');
  if (a === 'x') { close(); return; }
  if (a === 'talk') { if (S.on) stopTalk(); else startTalk(); return; }
  if (a === 'make') { make(); return; }
  if (a === 'save') { save(null); return; }
  if (a === 'post') { post(); return; }
  if (a === 'ask') { askPm(); return; }
  if (a === 'redraft') { var c = q('[data-vl-f="cust"]'); if (c) c.value = VL.draftCustomer(readLog(), {}); checkCust(); return; }
}

/* ── 🎤 talking (60 s at most) ── */
var MAX_MS = 60000;
function tick(){
  if (!S || !S.on) return;
  var sec = Math.floor((Date.now() - S.t0) / 1000), b = q('[data-vl="talk"]');
  if (b) b.textContent = '⏹ Done · 0:' + ('0' + Math.min(60, sec)).slice(-2);
  if (Date.now() - S.t0 >= MAX_MS) { stopTalk(); hint('60 seconds — that is the most. Tap ✨ Make my daily log.'); return; }
  later(tick, 500);
}
function startTalk(){
  if (!S) return;
  var ta = q('[data-vl-f="said"]'), btn = q('[data-vl="talk"]');
  S.said0 = s(ta.value); S.t0 = Date.now();
  if (speechUsable()) {
    var R = speechCtor(), r;
    try { r = new R(); } catch (e) { r = null; }
    if (r) {
      r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
      var fin = '';
      r.onresult = function(ev){
        var interim = '';
        for (var i = ev.resultIndex || 0; i < ev.results.length; i++) { var x = ev.results[i]; var tx = s(x && x[0] && x[0].transcript); if (!tx) continue; if (x.isFinal) fin += (fin ? ' ' : '') + tx; else interim += (interim ? ' ' : '') + tx; }
        ta.value = [S.said0, fin, interim].filter(Boolean).join(' ');
      };
      r.onerror = function(ev){ var c = s(ev && ev.error); if (c === 'not-allowed' || c === 'service-not-allowed') { S.on = false; hint('The microphone is blocked here — tap the 🎤 on your keyboard and talk, or type.'); try { ta.focus(); } catch (x) {} resetBtn(); } };
      r.onend = function(){ if (S && S.on && S.rec === r && Date.now() - S.t0 < MAX_MS) { S.said0 = s(ta.value); fin = ''; try { r.start(); return; } catch (x) {} } if (S && S.rec === r) { S.on = false; resetBtn(); } };
      try { r.start(); S.rec = r; S.on = true; S.how = 'speech'; btn.classList.add('on'); hint('Listening… the words show as you talk.'); tick(); log('talk', { how: 'speech' }); return; } catch (e) { S.rec = null; }
    }
  }
  /* no speech recognition here: a recording for the CRM's transcription path, when the server has it */
  caps().then(function(c){
    if (!S) return;
    if (c.transcribe && W.MediaRecorder && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream){
        if (!S) { stream.getTracks().forEach(function(t){ t.stop(); }); return; }
        var mr = new MediaRecorder(stream), chunks = [];
        mr.ondataavailable = function(ev){ if (ev.data && ev.data.size) chunks.push(ev.data); };
        mr.onstop = function(){
          stream.getTracks().forEach(function(t){ t.stop(); });
          if (!S) return;
          hint('⏳ Writing it out…');
          var blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), fr = new FileReader();
          fr.onload = function(){ fn('voice-intake', { action: 'transcribe', audio: String(fr.result).split(',')[1], mime: blob.type }).then(function(j){
            if (!S) return;
            if (j.ok && j.text) { ta.value = [S.said0, s(j.text)].filter(Boolean).join(' '); hint('Check the words, then tap ✨ Make my daily log.'); }
            else hint((j.offline ? 'No signal — ' : '') + 'it could not be written out. Type it, or tap the 🎤 on your keyboard.');
          }); };
          fr.readAsDataURL(blob);
        };
        mr.start(); S.media = mr; S.on = true; S.how = 'recording'; btn.classList.add('on'); hint('Recording… tap Done when you finish.'); tick(); log('talk', { how: 'recording' });
      }, function(){ typed('The microphone is blocked here — tap the 🎤 on your keyboard and talk, or type.'); });
    } else typed('Talking is not available in this browser — tap the 🎤 on your keyboard and talk, or type it.');
  });
}
function typed(msg){ if (!S) return; S.how = 'typed'; hint(msg); var ta = q('[data-vl-f="said"]'); try { ta.focus(); } catch (e) {} resetBtn(); }
function resetBtn(){ var b = q('[data-vl="talk"]'); if (b) { b.classList.remove('on'); b.textContent = '🎤 Tap and talk'; } }
function stopTalk(quiet){
  if (!S) return;
  var was = S.on; S.on = false;
  if (S.rec) { try { S.rec.stop(); } catch (e) {} S.rec = null; }
  if (S.media && S.media.state === 'recording') { try { S.media.stop(); } catch (e) {} }
  resetBtn();
  if (was && !quiet && S.how === 'speech') hint('Check the words, then tap ✨ Make my daily log.');
}

/* ── ✨ the log ── */
function make(){
  stopTalk(true);
  var text = val('said'), p = proj(S.pid);
  if (!p) { hint('Pick a job first.'); return; }
  if (!text) { hint('Talk or type what happened today first.'); return; }
  var b = q('[data-vl="make"]'); b.disabled = true; b.textContent = '✨ Making your log…';
  var job = { name: s(p.name) };
  fn('voice-intake', { action: 'dailylog', text: text, job: job, today: today() }).then(function(j){
    if (!S) return;
    b.disabled = false; b.textContent = '✨ Make it again';
    var r = j && j.log ? j : VL.normalize(null, text, job);
    S.ai = !!(j && j.ok && j.ai);
    S.transcript = text;
    paintLog(r, S.ai ? '✨ Sorted by the AI helper, in your words — check it and fix anything.' : (j && j.offline ? '📶 No signal — your sentences were sorted here, word for word. Check them.' : 'Your sentences were sorted as you said them. Check them.'));
    log('make', { ai: S.ai, offline: !!(j && j.offline) });
  });
}
function readLog(){ var o = {}; FIELDS.forEach(function(f){ o[f[0]] = val(f[0]); }); return o; }
function paintLog(r, note){
  var box = q('[data-vl-log]'); if (!box) return;
  var p = proj(S.pid), lg = r.log || {};
  S.photos = photosToday(S.pid);
  var h = '<div class="sec"><h4>📒 Daily log — ' + esc(today()) + '</h4><div class="m">' + esc(note) + '</div>' +
    FIELDS.map(function(f){ return '<label for="gc-vl-' + f[0] + '">' + esc(f[1]) + '</label><textarea id="gc-vl-' + f[0] + '" data-vl-f="' + f[0] + '" rows="' + (f[0] === 'work' ? 4 : 2) + '" placeholder="' + esc(f[2]) + '">' + esc(lg[f[0]]) + '</textarea>'; }).join('') +
    '<label>📸 Today\'s photos</label><div class="ph" data-vl-ph>' + photoHtml(S.photos) + '</div>' +
    '<button type="button" class="b pri w" data-vl="save">💾 Save daily log</button><div class="st" data-vl-st="log" role="status"></div></div>' +
    custHtml(p, r.customer);
  box.innerHTML = h; box.hidden = false;
  thumbs();
  var mine = S, addIn = function(l){ if (S !== mine || !l.length) return; var have = {}; S.photos.forEach(function(x){ have[x.id] = 1; }); var add = l.filter(function(x){ return !have[x.id]; }); if (!add.length) return;
    var sel = selIds(); add.forEach(function(x){ sel[x.id] = 1; }); S.photos = S.photos.concat(add); var g = q('[data-vl-ph]'); if (g) { g.innerHTML = photoHtml(S.photos, sel); thumbs(); } };
  ccToday(S.pid).then(addIn);
  /* the job's photo list as the cloud has it now (GrayCo Photos reads it only while its app is open) — once, for this tap */
  try { if (W._gcPhotos && typeof W._gcPhotos.sync === 'function') Promise.resolve(W._gcPhotos.sync()).then(function(){ addIn(photosToday(mine.pid)); }, function(){}); } catch (e) {}
  checkCust();
  try { box.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
}
function photoHtml(list, sel){
  if (!list.length) return '<div class="m" style="grid-column:1/-1">No photos of this job from today yet (📷 Add Photo/File, or GrayCo Photos).</div>';
  return list.map(function(x){ var on = sel ? !!sel[x.id] : true; return '<label><span class="im" data-vl-im="' + esc(x.id) + '">📷</span><span><input type="checkbox" data-vl-pick="' + esc(x.id) + '"' + (on ? ' checked' : '') + '> ' + esc(x.name).slice(0, 40) + '</span><small>' + esc(x.src) + (x.ref ? '' : ' · log only') + '</small></label>'; }).join('');
}
function selIds(){ var o = {}; if (!S || !S.o) return o; Array.prototype.forEach.call(S.o.querySelectorAll('[data-vl-pick]'), function(c){ if (c.checked) o[c.getAttribute('data-vl-pick')] = 1; }); return o; }
function picked(){ var sel = selIds(); return S.photos.filter(function(x){ return sel[x.id]; }); }
function thumbs(){
  if (!S) return;
  S.photos.forEach(function(x){
    var im = q('[data-vl-im="' + (W.CSS && CSS.escape ? CSS.escape(x.id) : x.id) + '"]'); if (!im) return;
    if (x.url) { im.style.backgroundImage = 'url("' + x.url.replace(/"/g, '') + '")'; im.textContent = ''; return; }
    if (!x.thumbRef || typeof W._gcFileUrl !== 'function') return;
    Promise.resolve(W._gcFileUrl(x.thumbRef)).then(function(u){ if (u && im.isConnected) { im.style.backgroundImage = 'url("' + String(u).replace(/"/g, '') + '")'; im.textContent = ''; } }, function(){});
  });
}

/* ── 📣 the customer's update (a draft until the PM taps Post) ── */
function custHtml(p, draft){
  var h = '<div class="sec" data-vl-cust><h4>📣 Customer update — draft</h4><div class="m">Nothing goes to the customer until you tap <b>Post to portal</b>. No prices, internal notes, pay or blame. Never e-mailed or texted.</div>' +
    '<label for="gc-vl-cust">What the customer reads</label><textarea id="gc-vl-cust" data-vl-f="cust" rows="4">' + esc(draft) + '</textarea>' +
    '<div class="hint" data-vl-cwarn role="status"></div><button type="button" class="b" data-vl="redraft">↻ Draft it again from the log</button>';
  if (!p) return h + '</div>';
  if (p.portalOff) return h + '<div class="note" data-vl-off>👤 The customer portal is off for this job, so nothing can be posted. The log is saved for the team only.</div></div>';
  if (canPost(p)) {
    var off = paused();
    return h + '<button type="button" class="b post w" data-vl="post"' + (off ? ' disabled' : '') + '>📣 Post to portal</button>' + (off ? '<div class="note" data-vl-paused>⏸ Data-entry mode is on — nothing goes to the customer portal until ▶ Resume sending. Your log is still saved.</div>' : '') + '<div class="st" data-vl-st="post" role="status"></div></div>';
  }
  return h + '<button type="button" class="b w" data-vl="ask">🙋 Ask the PM to post it</button><div class="st" data-vl-st="post" role="status"></div></div>';
}
function checkCust(){
  var w = q('[data-vl-cwarn]'); if (!w) return [];
  var pr = VL.problems(val('cust'));
  w.textContent = pr.length ? '⚠️ Take out ' + pr.join(' and ') + ' before posting — the customer only sees progress.' : '';
  return pr;
}
D.addEventListener('input', function(e){ if (S && e.target && e.target.getAttribute && e.target.getAttribute('data-vl-f') === 'cust') checkCust(); }, true);

/* ── 💾 saving: the Site Book's daily log of today; "Saved" only when the cloud has it ── */
function mergeTxt(a, b){ a = s(a); b = s(b); if (!a) return b; if (!b) return a; if (a.indexOf(b) >= 0) return a; if (b.indexOf(a) >= 0) return b; return a + '\n' + b; }
function save(extra){
  var p = proj(S.pid), sb = SB();
  if (!p) { stat('log', 'Pick a job first.', 'bad'); return null; }
  if (!sb || typeof sb.logStart !== 'function' || typeof sb.logSet !== 'function') { stat('log', 'The daily log is not on this device yet — reload the page.', 'bad'); return null; }
  var d = today(), lg = sb.logGet(S.pid, d);
  if (lg && lg.signedAt) { stat('log', 'Today\'s log is already signed by ' + s(lg.signedBy) + ' — open it in the 📒 Site Book to change it.', 'bad'); return null; }
  if (!lg) lg = sb.logStart(S.pid, d);
  if (!lg) { stat('log', 'Could not start today\'s log — reload the page.', 'bad'); return null; }
  if (!S.base || S.logId !== lg.id) S.base = JSON.parse(JSON.stringify(lg));
  S.logId = lg.id;
  var B = S.base, v = readLog(), stamp = nowIso();
  var ph = picked().map(function(x){ return { id: x.id, name: x.name, ref: x.ref || '', thumbRef: x.thumbRef || '', url: x.ref ? '' : (x.full || x.url || ''), src: x.src }; });
  var keepOld = arr(B.photos).filter(function(x){ return !S.photos.some(function(y){ return y.id === x.id; }); });
  var f = { work: mergeTxt(B.work, v.work), delays: mergeTxt(B.delays, v.issues), weather: v.weather || s(B.weather), crew: mergeTxt(B.crew, v.crew), materials: mergeTxt(B.materials, v.materials), next: v.next || s(B.next),
    photos: keepOld.concat(ph), voice: arr(B.voice).concat([{ id: 'v' + Date.now().toString(36), at: stamp, by: myName(), how: S.how, ai: !!S.ai, transcript: s(S.transcript || val('said')).slice(0, 6000) }]).slice(-10),
    custDraft: val('cust'), vlSavedAt: stamp };
  Object.assign(f, extra || {});
  /* the PM's tap is "a person's change" to the Site Book list (FIELDGUARD): with no signal the upload only happens later,
     after the guard's few seconds — marked now, so it goes up when the signal is back instead of being kept back */
  try { if (W.__gcFG && typeof W.__gcFG.wouldHold === 'function') W.__gcFG.wouldHold('gc_sitebook'); } catch (e) {}
  try { sb.logSet(S.pid, lg.id, f); } catch (e) { stat('log', 'Not saved — ' + s(e && e.message), 'bad'); return null; }
  S.want = stamp; S.pending = true; S.verifies = 0;
  stat('log', '⏳ Saving…', 'wait');
  log('save', { pid: S.pid, log: lg.id });
  var sv = q('[data-vl="save"]'); if (sv) sv.textContent = '💾 Save again';
  Promise.resolve(typeof sb.push === 'function' ? sb.push() : null).then(afterPush, afterPush);
  return lg.id;
}
function afterPush(){
  if (!S || !S.pending) return;
  var st = SB() && SB().state ? SB().state() : {};
  if (st.dirty || st.err) { queued(); watch(); return; }
  verify();
}
function queued(){ stat('log', '📶 No signal right now — the log is kept on this device and goes up by itself (it keeps trying, also after a reload).', 'wait'); }
function verify(){
  if (!S || !S.pending || S.verifying) return;
  S.verifying = true; S.verifies++;
  var mine = S, pid = S.pid, id = S.logId, want = S.want;
  cloudGet('gc_sitebook').then(function(v){
    var rec = arr(Array.isArray(v) ? v : (v && Array.isArray(v.v) ? v.v : [])).filter(function(r){ return String(r.id) === String(pid); })[0];
    var lg = rec && arr(rec.logs).filter(function(x){ return x.id === id; })[0];
    return !!(lg && s(lg.vlSavedAt) >= want);
  }, function(){ return false; }).then(function(ok){
    if (S !== mine) return;
    S.verifying = false;
    if (ok) { S.pending = false; stat('log', '✓ Saved — today\'s daily log on ' + s((proj(pid) || {}).name) + '.', 'ok'); log('saved', { pid: pid, log: id }); if (S.post && S.post.wait) postSaved(); return; }
    queued();
    if (S.verifies < 6) { try { SB().logSet(pid, id, { vlSavedAt: want }); } catch (e) {} }   /* not there yet: marked to go up again (the Site Book's own queue sends it) */
    watch();
  });
}
/* the "Saved" watch: reads this page's own Site Book state only; the one cloud read is verify() above, once the queue is empty */
function watch(){
  if (!S || S.watching) return;
  S.watching = true;
  var mine = S;
  (function look(){
    if (S !== mine || !S.pending) { mine.watching = false; return; }
    var st = SB() && SB().state ? SB().state() : {};
    if (!st.dirty && !st.err && !S.verifying && S.verifies < 8) verify();
    later(look, 2500);
  })();
}

/* ── 📣 Post to portal (the PM's tap — the only way anything reaches the customer) ── */
function post(){
  var p = proj(S.pid); if (!p) return;
  if (!canPost(p)) { stat('post', 'Only the job\'s PM, the office or an admin can post to the portal.', 'bad'); return; }
  if (p.portalOff) { stat('post', 'The customer portal is off for this job.', 'bad'); return; }
  if (paused()) { stat('post', '⏸ Data-entry mode is on — nothing is posted.', 'bad'); return; }
  var text = val('cust');
  if (!text) { stat('post', 'Write the update first (↻ Draft it again from the log).', 'bad'); return; }
  if (checkCust().length) { stat('post', 'Not posted — take out what the warning above says first.', 'bad'); return; }
  var A = W._gcAut; if (!A || typeof A.saveProject !== 'function') { stat('post', 'Posting is not ready on this device yet — try again in a moment.', 'bad'); return; }
  var files = picked().filter(function(x){ return x.ref; }).slice(0, 10).map(function(x){ return { ref: x.ref, name: x.name }; });
  var lid = save({ custDraft: text, custPhotos: files, portal: 'posted', portalPostedAt: nowIso(), portalPostedBy: myName() });
  if (!lid) { stat('post', 'Not posted — the log could not be saved (see above).', 'bad'); return; }
  var pp = { id: 'pp_vl_' + lid, at: nowIso(), by: myName(), text: text.slice(0, 2000), files: files, source: 'voicelog', logId: lid };
  try { SB().logSet(S.pid, lid, { portalPostId: pp.id }); } catch (e) {}
  var b = q('[data-vl="post"]'); if (b) { b.disabled = true; b.textContent = '📣 Posting…'; }
  stat('post', '⏳ Posting…', 'wait');
  var mine = S;
  Promise.resolve(A.saveProject(S.pid, function(q2){ var l = Array.isArray(q2.portalPosts) ? q2.portalPosts.slice() : []; if (l.some(function(x){ return x && x.id === pp.id; })) return false; l.push(pp); q2.portalPosts = l; })).then(function(){
    if (S !== mine) return;
    log('post', { pid: S.pid, id: pp.id, files: files.length });
    S.post = { id: pp.id, tries: 0, wait: false };
    var fl = null; try { if (W._gcSyncQ && typeof W._gcSyncQ.flush === 'function') fl = W._gcSyncQ.flush(); } catch (e) {}
    Promise.resolve(fl).then(function(){ later(postCheck, 600); }, function(){ later(postCheck, 600); });
    postWatch();
  }, function(e){ if (S !== mine) return; if (b) { b.disabled = false; b.textContent = '📣 Post to portal'; } stat('post', 'Not posted — ' + s(e && e.message || 'try again') + '.', 'bad'); });
}
function postCheck(){
  if (!S || !S.post) return;
  var mine = S, id = S.post.id, pid = S.pid;
  S.post.tries++;
  cloudGet('projects').then(function(l){ var p = arr(l).filter(function(x){ return String(x.id) === String(pid); })[0]; return !!(p && arr(p.portalPosts).some(function(x){ return x.id === id; })); }, function(){ return false; }).then(function(ok){
    if (S !== mine || !S.post) return;
    var b = q('[data-vl="post"]');
    if (ok) { S.post.done = true; if (b) b.textContent = '✓ Posted'; stat('post', '✓ Posted — it is on the customer\'s portal page (no e-mail or text was sent).', 'ok'); return; }
    if (b) b.textContent = '✓ Posted on this device';
    stat('post', '📶 Posted on this device — it goes up with the next sync (it keeps trying by itself).', 'wait');
    S.post.wait = true;   /* looked at again when the log's own save is confirmed, or when the signal comes back — no timer reads the cloud */
  });
}
/* after the post: when the CRM's own sync has pushed something (its counter moves), look once more — reads this page only until then */
/* the job list is still on its way up from this device: the CRM's live push has it (dirty / pushing) or its save queue holds it */
function jobsBusy(){
  try { var G = W.__gcFG; if (G && G.dirty && G.dirty.projects && typeof G.guarded === 'function' && G.guarded()) return true; } catch (e) {}   /* a phone: the job list this person changed is marked until the database answers OK */
  try { var L = W._gcLiveDebug && W._gcLiveDebug(); if (L && (L.pushing || (Array.isArray(L.dirty) && L.dirty.indexOf('projects') >= 0))) return true; } catch (e) {}
  try { if (W._gcSyncQ && W._gcSyncQ.waiting && W._gcSyncQ.waiting().some(function(x){ return x && x.key === 'projects'; })) return true; } catch (e) {}
  return false;
}
function pushedN(){ try { var st = W._gcSyncQ && W._gcSyncQ.state ? W._gcSyncQ.state() : null; return st ? (+st.pushed || 0) + '|' + (+st.lastFlushAt || 0) : ''; } catch (e) { return ''; } }
function postWatch(){
  if (!S || !S.post) return;
  var mine = S, seen = pushedN(), wasBusy = false;
  (function look(){
    if (S !== mine || !S.post || S.post.done || S.post.tries >= 8) return;
    var n = pushedN(), busy = jobsBusy();
    /* looked at again once this device has sent the job list (busy → not busy) or the save queue moved */
    if (S.post.wait && !busy && (wasBusy || n !== seen || S.post.tries < 2)) { seen = n; wasBusy = false; S.post.wait = false; postCheck(); }
    else if (busy) wasBusy = true;
    later(look, 2500);
  })();
}
function postSaved(){ if (S && S.post && !S.post.done && S.post.tries < 8) { S.post.wait = false; postCheck(); } }
W.addEventListener('online', function(){ if (S && S.post && S.post.wait) later(postSaved, 1500); });
/* a person who may not post: the PM is asked (✅ Approvals → the Site Book's "Approve & post") */
function askPm(){
  var p = proj(S.pid); if (!p) return;
  var text = val('cust'); if (checkCust().length) { stat('post', 'Take out what the warning above says first.', 'bad'); return; }
  var files = picked().filter(function(x){ return x.ref; }).slice(0, 10).map(function(x){ return { ref: x.ref, name: x.name }; });
  var lid = save({ custDraft: text, custPhotos: files, portal: 'requested', portalWanted: true });
  if (!lid) return;
  try { if (typeof W._gcNeedsApproval === 'function') W._gcNeedsApproval({ id: 'sitelog:' + lid, kind: 'portalpost', forRole: 'pm', what: 'Post the daily log of ' + s(p.name) + ' (' + today() + ') to the customer portal', detail: 'From ' + myName() + ' (🎤 talked). Open the job\'s Site Book → Daily log → "Approve & post".', opens: 'sitebook' }); } catch (e) {}
  var b = q('[data-vl="ask"]'); if (b) { b.disabled = true; b.textContent = '✓ The PM was asked'; }
  stat('post', '✓ The PM was asked to post it — nothing went to the customer.', 'ok');
}

/* ══ the buttons that open it ══ */
W.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-vl-open],#_gcJobDash .gcfp-grid>[data-fp="talklog"]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  open(t.getAttribute('data-vl-open') || t.getAttribute('data-pid') || '');
}, true);
function btnHtml(p){ return p && canLog(p) ? '<button type="button" class="gc-fs-vl" data-vl-open="' + esc(p.id) + '">🎤 Talk my daily log</button>' : ''; }
/* the Site Book's daily log: the button, and what was said */
function sbBtn(p){ return p && canLog(p) ? '<button type="button" class="gc-rp-btn pri" data-vl-open="' + esc(p.id) + '">🎤 Talk my daily log</button>' : ''; }
function sbHtml(lg){
  if (!lg) return '';
  var v = arr(lg.voice), last = v[v.length - 1], h = '';
  if (s(lg.crew)) h += '<b>Crew / people on site</b>' + esc(lg.crew);
  if (s(lg.materials)) h += '<b>Materials</b>' + esc(lg.materials);
  if (s(lg.next)) h += '<b>Next steps</b>' + esc(lg.next);
  if (last) h += '<b>🎤 Said by ' + esc(last.by) + '</b>“' + esc(s(last.transcript).slice(0, 600)) + '”';
  if (lg.portal === 'posted' && s(lg.custDraft)) h += '<b>📣 Posted to the customer portal</b>' + esc(lg.custDraft);
  return h ? '<div class="gc-sb-vl" data-vl-sb>' + h + '</div>' : '';
}
/* the desk job page: the 🏠 Home · 🔐 Codes · 📋 Inspections bar gets the button */
function deskBtn(){
  if (D.hidden || D.documentElement.classList.contains('_fieldmode')) return;
  var op = W._gcOpenProject, p = op && op.id ? proj(op.id) : null; if (!p || !canLog(p)) return;
  var bar = D.querySelector('main .gcx10-jobbar:not([data-field])'); if (!bar || bar.getAttribute('data-pid') !== String(p.id)) return;
  var span = bar.children[1]; if (!span || span.querySelector('[data-vl-open]')) return;
  css();
  var b = D.createElement('button'); b.type = 'button'; b.setAttribute('data-vl-open', String(p.id)); b.textContent = '🎤 Talk my daily log'; span.appendChild(b);
}
try { (W.__gcJobPaint = W.__gcJobPaint || []).push(function(){ try { deskBtn(); } catch (e) {} }); } catch (e) {}

W._gcVoiceLog = { open: open, close: close, btn: btnHtml, sbBtn: sbBtn, sbHtml: sbHtml, deskBtn: deskBtn, photosToday: photosToday, canPost: function(pid){ return canPost(proj(pid)); },
  state: function(){ return S ? { pid: S.pid, how: S.how, on: S.on, ai: S.ai, logId: S.logId, pending: S.pending, verifies: S.verifies, post: S.post ? JSON.parse(JSON.stringify(S.post)) : null, photos: S.photos.length } : null; },
  log: function(){ return LOG.slice(); }, lib: VL };
try { console.log('[GC] 🎤 Talk my daily log (patch VOICELOG) — _gcVoiceLog.open(pid)'); } catch (e) {}
})();
