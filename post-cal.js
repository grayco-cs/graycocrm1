/* post-cal.js — patch POSTCAL: 📣 Marketing → 🗓 Content calendar (owner 12/23: "daily posts made for grayco so i can add drag drop in the
   calendar for it to post"). The page side of netlify/functions/_lib/postcal.js (calls: mkt.js cal_*). Takes the place of the old read-only month.

   * Computer: "Ready to use" on the left, the month (or the week) on the right. Drag a post onto a day; drag it to another day to move it; drag
     it back to the list to take it off. Phone: tap a post, pick the day; the calendar is a list of days.
   * An admin's or the office's drop is the yes and the post goes out by itself at its time. The Marketing Manager's goes to Approvals.
   * Every drop can be undone. No browser timer calls the cloud: it reads when the section opens and after a tap. No pop-up questions. */
(function(){
'use strict';
var W = window, D = document, X = null, tries = 0;
var ST = { mode: 'month', at: '', v: null, vAt: 0, loading: false, drag: '', busy: {}, bar: null, sheet: '', edit: false, pics: null, picOpen: false, then: null, time: '', days: 0, err: '' };
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var NET = { facebook: 'Facebook', instagram: 'Instagram', gbp: 'Google', tiktok: 'TikTok', linkedin: 'LinkedIn' };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function p2(n){ return ('0' + n).slice(-2); }
function ms(v){ return Date.parse(s(v)) || 0; }
function dayOf(t){ var p = X.C.ctParts(t); return p.y + '-' + p2(p.mo) + '-' + p2(p.d); }
function today(){ return dayOf(Date.now()); }
function add(day, n){ var d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function wd(day){ return new Date(day + 'T12:00:00Z').getUTCDay(); }
function long(day){ return DAYS[wd(day)] + ', ' + MON[+day.slice(5, 7) - 1].slice(0, 3) + ' ' + (+day.slice(8)); }
function clock(t){ var p = X.C.ctParts(t); return (p.h % 12 || 12) + ':' + p2(p.mi) + (p.h < 12 ? ' AM' : ' PM'); }
function hm(t){ var p = X.C.ctParts(t); return p2(p.h) + ':' + p2(p.mi); }
function phone(){ return W.innerWidth < 800; }
function mm(){ return X.role() === 'marketing'; }
function here(){ return !!(X && X.UI && X.UI.sec === 'calendar' && X.UI.root && X.UI.root.isConnected); }
function redraw(){ if (here() && !ST.drag) X.draw(); }   /* never while he is dragging: the end of the drag redraws */
function posts(){ return X.MK.all('posts'); }
function post(id){ return X.MK.get('posts', id); }
function movable(p){ return !!p && !p.holiday && !s(p.socWeek) && !s(p.fromPlan) && !/^(mp_|hol_)/.test(s(p.id)); }
function anyOut(p){ var r = p.results || {}; return Object.keys(r).some(function(n){ return r[n] && r[n].ok; }); }
function canDrag(p){ return movable(p) && !anyOut(p) && /^(draft|waiting|approved|paused|failed|rejected|)$/.test(s(p.status)); }
function whenOf(p){ return s(p.status) === 'posted' ? ms(p.postedAt) || ms(p.scheduleAt) : ms(p.scheduleAt); }
function ready(){ return posts().filter(function(p){ return movable(p) && /^(draft|rejected|)$/.test(s(p.status)) && !s(p.scheduleAt) && s(p.caption); }).sort(function(a, b){ return (s(a.forDay) || '9999') < (s(b.forDay) || '9999') ? -1 : 1; }); }
function linked(n){ return !ST.v || !ST.v.linked || !(n in ST.v.linked) || ST.v.linked[n]; }
function offNets(p){ return arr(p.networks).filter(function(n){ return !linked(n); }); }

/* ── one post's state, in plain words ── */
function state(p){
  var st = s(p.status), t = whenOf(p), off = offNets(p), all = off.length && off.length === arr(p.networks).length;
  if (ST.busy[p.id]) return ['wait', 'Saving…'];
  if (st === 'posted') return ['done', 'Posted'];
  if (st === 'failed') return ['bad', 'Did not post'];
  if (st === 'waiting') return ['wait', 'Waits for a yes'];
  if (st === 'approved' || st === 'posting' || st === 'paused') { if (st === 'paused') return ['wait', 'Paused']; if (all) return ['bad', t && t < Date.now() ? 'Not posted: not linked' : 'Not linked yet']; if (anyOut(p)) return ['ok', 'Going out']; return ['ok', 'Set to post']; }
  if (st === 'expired') return ['', 'Not used'];
  if (st === 'rejected') return ['bad', 'Not approved'];
  return ['', 'Draft'];
}
function pic(p, cls){ var r = s(p.thumbRef || p.photoRef); if (!r) return '<span class="pc-nop ' + cls + '">Needs a picture</span>';
  r = r.replace(/^https:\/\/crm\.grayco-cs\.com\//, '/'); var u = /^(https:|\/)/.test(r) ? r : ST.v && ST.v.urls && ST.v.urls[r]; return '<img class="' + cls + '" draggable="false" alt="" ' + (u ? 'src="' + esc(u) + '"' : 'data-pc-ref="' + esc(r) + '"') + '>'; }

var CSS = [
  '#gc-mk-mount{scroll-margin-top:56px}.pc{color:#1f2937;font-size:14px}.pc *,.pc-ov *,.pc-bar *{box-sizing:border-box}',
  '.pc-note{background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:10px;padding:10px 14px;margin:0 0 12px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}',
  '.pc-b{font:600 14px Inter,-apple-system,Segoe UI,Arial,sans-serif;height:38px;padding:0 14px;border-radius:9px;border:1px solid #d1d5db;background:#fff;color:#111827;cursor:pointer;white-space:nowrap}.pc-b:hover{background:#f9fafb}.pc-b.k{background:#111827;border-color:#111827;color:#fff}.pc-b.k:hover{background:#1f2937}.pc-b:disabled{opacity:.5}.pc-b.on{background:#f3f4f6;border-color:#9ca3af}',
  '.pc-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 12px}.pc-top h2{font-size:18px;margin:0 6px 0 2px;color:#111827;min-width:168px}.pc-top .sp{flex:1}.pc-say{color:#4b5563;margin:0 0 12px}',
  '.pc-two{display:grid;grid-template-columns:252px minmax(0,1fr);gap:14px;align-items:start}',
  '.pc-side{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px;position:sticky;top:72px;max-height:calc(100vh - 245px);overflow-y:auto}.pc-side h3{margin:0 0 8px;font-size:15px;color:#111827}.pc-side.over{outline:2px dashed #6b7280;outline-offset:-4px}',
  '.pc-card{display:flex;gap:9px;align-items:flex-start;width:100%;text-align:left;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:7px;margin:0 0 8px;font:inherit;color:inherit;cursor:pointer}.pc-card:hover{border-color:#9ca3af}.pc-card.drag{opacity:.45}.pc-card b{display:block;font-size:13px;line-height:1.3;color:#111827;font-weight:600}.pc-card small{display:block;color:#6b7280;font-size:12px;margin-top:2px}',
  '.pc-th{width:52px;height:52px;object-fit:cover;border-radius:7px;background:#f3f4f6;flex:none}.pc-nop{display:flex;align-items:center;justify-content:center;text-align:center;font-size:10.5px;line-height:1.15;color:#92400e;background:#fffbeb;border:1px dashed #fcd34d;padding:2px}',
  '.pc-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));background:#e5e7eb;gap:1px;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden}.pc-hd{background:#f9fafb;text-align:center;font-weight:600;font-size:12px;color:#6b7280;padding:7px 0}',
  '.pc-day{background:#fff;min-height:112px;padding:5px;min-width:0}.pc-week .pc-day{min-height:420px}.pc-day.low{min-height:34px}.pc-day.out{color:#9ca3af}.pc-day.past{background:#fafafa}.pc-day .n{font-size:12px;font-weight:600;color:#6b7280;padding:1px 3px 4px}.pc-day.now .n span{background:#111827;color:#fff;border-radius:10px;padding:1px 7px}.pc-day.over{background:#ecfdf5;box-shadow:inset 0 0 0 2px #16a34a}',
  '.pc-it{display:block;width:100%;text-align:left;font:inherit;background:#fff;border:1px solid #e5e7eb;border-left:4px solid #9ca3af;border-radius:7px;padding:4px 6px;margin:0 0 4px;cursor:pointer;color:#111827;font-size:12px;line-height:1.28}.pc-it:hover{border-color:#9ca3af}.pc-it b{font-weight:600;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pc-it small{display:block;color:#4b5563;font-size:11.5px}.pc-it.ok,.pc-it.ok:hover{border-left-color:#16a34a}.pc-it.wait,.pc-it.wait:hover{border-left-color:#d97706}.pc-it.bad,.pc-it.bad:hover{border-left-color:#dc2626}.pc-it.done{background:#f9fafb;color:#4b5563}.pc-it.drag{opacity:.45}.pc-it img{width:100%;height:96px;object-fit:cover;border-radius:5px;margin:0 0 4px;display:block}',
  '.pc-it.mkm{border-left-color:#be185d;background:#fdf2f8}',
  '.pc-x{display:block;font-size:11.5px;color:#6b7280;padding:1px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.pc-strip{display:flex;gap:10px;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -16px 14px;padding:2px 16px 6px}.pc-strip .pc-card{flex:0 0 236px;margin:0}.pc-list .pc-day{min-height:0;border:1px solid #e5e7eb;border-radius:12px;margin:0 0 8px;padding:10px 12px}.pc-list .n{font-size:14px;color:#111827;padding:0 0 6px}.pc-list .pc-it{display:flex;gap:10px;align-items:center;padding:7px 8px;font-size:14px;margin:0 0 6px}.pc-list .pc-it small{font-size:13px}.pc-list .pc-it img{width:52px;height:52px;margin:0;flex:none}.pc-none{color:#9ca3af;font-size:13px}',
  '.pc-ov{position:fixed;inset:0;z-index:100070;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:18px;font:14px Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1f2937}.pc-sh{background:#fff;border-radius:14px;width:min(880px,100%);max-height:calc(100vh - 36px);overflow-y:auto;padding:18px 20px;-webkit-overflow-scrolling:touch}',
  '.pc-shh{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;margin:0 0 12px}.pc-shh h3{margin:0;font-size:18px;color:#111827}.pc-shh small{color:#6b7280;font-size:13px;display:block;margin-top:2px}',
  '.pc-cols{display:grid;grid-template-columns:320px minmax(0,1fr);gap:20px}.pc-big{width:100%;height:auto;max-height:400px;object-fit:cover;border-radius:10px;background:#f3f4f6;display:block}.pc-nop.pc-big{height:200px;font-size:14px}.pc-words{white-space:pre-wrap;line-height:1.5;word-break:break-word;margin:0 0 12px}.pc-sh textarea{width:100%;min-height:260px;font:inherit;line-height:1.5;padding:10px;border:1px solid #d1d5db;border-radius:9px}',
  '.pc-sh h4{margin:14px 0 7px;font-size:14px;color:#111827}.pc-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pc-t{margin:0 0 4px;color:#374151}.pc-sh input{font:inherit;height:38px;padding:0 10px;border:1px solid #d1d5db;border-radius:9px;background:#fff;color:#111827}',
  '.pc-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.pc-d{font:inherit;border:1px solid #d1d5db;background:#fff;border-radius:9px;padding:6px 2px;text-align:center;cursor:pointer;color:#111827;line-height:1.25;min-height:52px}.pc-d:hover{background:#f9fafb}.pc-d b{display:block;font-size:15px}.pc-d span{font-size:11.5px;color:#6b7280}.pc-d.has b:after{content:"";display:inline-block;width:6px;height:6px;border-radius:3px;background:#16a34a;margin-left:4px;vertical-align:middle}.pc-d.sel{border-color:#111827;box-shadow:inset 0 0 0 1px #111827}',
  '.pc-pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:8px;margin:10px 0}.pc-p{border:1px solid #e5e7eb;border-radius:9px;overflow:hidden;background:#fff;padding:0;cursor:pointer;font:inherit;text-align:left}.pc-p img{width:100%;height:104px;object-fit:cover;display:block;background:#f3f4f6}.pc-p span{display:block;padding:4px 7px 6px;font-size:12px;color:#4b5563}',
  '.pc-first{margin:0 0 16px}.pc-first h4{margin-top:0}.pc-err{color:#b91c1c;font-weight:600;margin:0 0 10px}',
  '.pc-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(26px + env(safe-area-inset-bottom,0px));z-index:100090;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:9px 10px 9px 16px;display:flex;gap:12px;align-items:center;font:14px Inter,-apple-system,Segoe UI,Arial,sans-serif;max-width:min(94vw,620px)}.pc-bar.bad{border-color:#fca5a5;background:#fef2f2}.pc-bar span{flex:1}',
  '@media (max-width:799px){.pc-ov{padding:0;align-items:flex-end}.pc-sh{border-radius:16px 16px 0 0;max-height:92vh;padding:16px 16px calc(24px + env(safe-area-inset-bottom,0px))}.pc-cols{grid-template-columns:1fr;gap:12px}.pc-big{max-height:260px}.pc-top h2{min-width:0;flex:1;font-size:17px}.pc-bar{bottom:calc(84px + env(safe-area-inset-bottom,0px));width:94vw}.pc-note .pc-b{width:100%}}'
].join('');

/* ── the bar at the bottom: what just happened, with Undo ── */
function bar(msg, o){
  o = o || {}; var b = D.getElementById('pc-bar'); if (b) b.remove(); ST.bar = msg ? o : null; if (!msg) return;
  b = D.createElement('div'); b.id = 'pc-bar'; b.className = 'pc-bar' + (o.bad ? ' bad' : ''); b.setAttribute('role', 'status'); b.setAttribute('data-gc-keep', '1');
  b.innerHTML = '<span>' + esc(msg) + '</span>' + (o.act ? '<button class="pc-b" data-pc-bar="act">' + esc(o.actL) + '</button>' : '') + '<button class="pc-b" data-pc-bar="x" aria-label="Close">Close</button>';
  b.addEventListener('click', function(e){ var k = e.target.closest('[data-pc-bar]'); if (!k) return; var f = o.act; bar(''); if (k.getAttribute('data-pc-bar') === 'act' && f) f(); });
  D.body.appendChild(b); W.setTimeout(function(){ if (b.isConnected) { b.remove(); } }, o.bad ? 12000 : 20000);
}
function merge(list){ var m = X.MK.doc.posts = X.MK.doc.posts || {}; arr(list).forEach(function(p){ if (p && p.id && (!m[p.id] || s(m[p.id].at) <= s(p.at))) m[p.id] = p; }); X.MK.save(); }
function call(op, b){ return (X.MK.dirty ? X.MK.push() : Promise.resolve(true)).then(function(){ return X.api('mkt', Object.assign({ op: op }, b)); }); }
function open(){
  if (ST.loading) return; ST.loading = true; X.MK.pull(true);
  X.api('mkt', { op: 'cal_view' }).then(function(j){ ST.loading = false; ST.vAt = Date.now(); if (j && j.ok) { ST.v = j; ST.err = ''; } else ST.err = (j && j.error) || 'Could not check the links.'; redraw(); if (ST.sheet) sheet(); });
}

/* ── the actions ── */
function drop(id, day, o){
  o = o || {}; var p = post(id); if (!p) return Promise.resolve(false);
  if (day < today()) { bar('That day has passed. Pick today or later.', { bad: true }); return Promise.resolve(false); }
  if (!s(p.photoRef) && !s(p.videoRef)) { ST.then = { id: id, day: day, time: o.time || '' }; ST.sheet = id; ST.edit = false; ST.picOpen = true; sheet(); return Promise.resolve(false); }
  ST.busy[id] = day; bar(''); redraw();
  return call('cal_drop', { id: id, day: day, time: o.time || '', keep: o.keep === true }).then(function(j){
    delete ST.busy[id];
    if (j && j.ok) { merge(j.posts); var q = post(id) || {}, t = ms(q.scheduleAt); ST.sheet = ''; sheet();
      bar(j.waiting ? 'Sent to Approvals for ' + long(day) + '. It posts after a yes.' : offNets(q).length === arr(q.networks).length ? 'Set for ' + long(day) + ', ' + clock(t) + '. It cannot post until Facebook, Instagram or Google is linked.' : 'Set for ' + long(day) + '. It posts by itself at ' + clock(t) + '.', { actL: 'Undo', act: function(){ undo(id); } }); }
    else if (j && j.needsPicture) { ST.then = { id: id, day: day, time: o.time || '' }; ST.sheet = id; ST.picOpen = true; sheet(); }
    else bar((j && j.error) || 'Not saved. Try again.', j && j.open ? { bad: true, actL: 'Use ' + clock12(j.open), act: function(){ drop(id, day, { time: j.open }); } } : { bad: true });
    redraw(); return !!(j && j.ok);
  });
}
function clock12(t){ var q = s(t).split(':'); return ((+q[0] % 12) || 12) + ':' + q[1] + (+q[0] < 12 ? ' AM' : ' PM'); }
function off(id){ var p = post(id); if (!p) return; ST.busy[id] = 'off'; bar(''); redraw();
  call('cal_off', { id: id }).then(function(j){ delete ST.busy[id]; if (j && j.ok) { merge(j.posts); ST.sheet = ''; sheet(); bar('Taken off. It is back under Ready to use.', { actL: 'Undo', act: function(){ undo(id); } }); } else bar((j && j.error) || 'Not saved. Try again.', { bad: true }); redraw(); }); }
function undo(id){ ST.busy[id] = 'undo'; redraw(); call('cal_undo', { id: id }).then(function(j){ delete ST.busy[id]; if (j && j.ok) { merge(j.posts); bar('Undone.'); } else bar((j && j.error) || 'Could not undo it.', { bad: true }); redraw(); if (ST.sheet) sheet(); }); }
function save(id, b){ var btn = D.querySelector('#pc-ov [data-pc="save"]'); if (btn) btn.disabled = true;
  return call('cal_edit', Object.assign({ id: id }, b)).then(function(j){ if (j && j.ok) { merge(j.posts); ST.edit = false; ST.picOpen = false; ST.shErr = ''; var t = ST.then; ST.then = null; if (b.photoRef && !/^https:/.test(b.photoRef)) open(); if (t && t.id === id) { sheet(); redraw(); drop(id, t.day, { time: t.time }); return; } bar(j.waiting ? 'Saved. The new version is on Approvals.' : 'Saved.'); } else ST.shErr = (j && j.error) || 'Not saved. Try again.'; sheet(); redraw(); }); }
function loadPics(){ ST.pics = null; X.api('mkt', { op: 'cal_pics' }).then(function(j){ ST.pics = j && j.ok ? j.pics : []; if (ST.picOpen) sheet(); }); }
function upload(file){
  if (!file) return; var fr = new FileReader(); ST.shErr = ''; ST.up = true; sheet();
  fr.onload = function(){ var im = new Image(); im.onload = function(){ var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      X.storeDataUrl(c.toDataURL('image/jpeg', .86), 'post.jpg').then(function(ref){ ST.up = false; if (!ref) throw new Error('x'); return save(ST.sheet, { photoRef: ref }); }).catch(function(){ ST.up = false; ST.shErr = 'The picture did not upload. Try again.'; sheet(); }); };
    im.onerror = function(){ ST.up = false; ST.shErr = 'That file is not a picture.'; sheet(); }; im.src = fr.result; };
  fr.readAsDataURL(file);
}

/* ── one post, open: picture, words, day, time ── */
/* patch BESTTIME: where this time comes from (the server wrote it when it picked the time) */
function say(p, k){ var y = p.timeWhy || {}; return s(y.at) === s(p.scheduleAt) && y.by && s((p.whyAt || {})[k]) !== 'typed' ? s(y.by[k]) : ''; }
function sheet(){
  var ov = D.getElementById('pc-ov'), p = ST.sheet && post(ST.sheet); if (!p) { if (ov) ov.remove(); ST.sheet = ''; X.UI.editing = !!ST.drag; return; }
  var keepY = ov ? ov.firstChild.scrollTop : 0, typed = ov && ov.querySelector('textarea'), txt = typed ? typed.value : null;
  if (!ov) { ov = D.createElement('div'); ov.id = 'pc-ov'; ov.className = 'pc-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Post'); ov.addEventListener('click', onSheet); D.body.appendChild(ov); }
  X.UI.editing = true;
  var pick = '', st = state(p), t = whenOf(p), on = t && !/^(draft|rejected|)$/.test(s(p.status)), can = canDrag(p), n = p.netAt || {}, w = p.whyAt || {}, why = (ST.v && ST.v.why) || {}, h = '';
  h += '<div class="pc-shh"><div><h3>' + esc(p.title || 'Post') + '</h3><small>' + esc([p.topicL, on ? long(dayOf(t)) : '', st[1]].filter(Boolean).join(' · ')) + '</small></div><button class="pc-b" data-pc="close">Close</button></div>';
  if (ST.shErr) h += '<p class="pc-err">' + esc(ST.shErr) + '</p>';
  if (ST.picOpen) {
    h += '<p class="pc-t">' + (ST.then ? 'Pick a picture first. Then it goes on ' + esc(long(ST.then.day)) + '.' : 'Pick a picture.') + '</p><div class="pc-row"><button class="pc-b k" data-pc="up"' + (ST.up ? ' disabled' : '') + '>' + (ST.up ? 'Uploading…' : 'Use my own picture') + '</button><button class="pc-b" data-pc="pics-x">Back</button></div>';
    if (!ST.pics) { h += '<p class="pc-t" style="margin-top:12px">Loading the job photos…</p>'; if (!ST.picLoad) { ST.picLoad = true; loadPics(); } }
    else h += ST.pics.length ? '<div class="pc-pics">' + ST.pics.map(function(x, i){ return '<button class="pc-p" data-pc="pic" data-i="' + i + '"><img src="' + esc(x.url) + '" alt="" loading="lazy"><span>' + esc(x.what) + (x.used ? ' · used lately' : '') + '</span></button>'; }).join('') + '</div>' : '<p class="pc-t" style="margin-top:12px">No job photos are marked for marketing yet. Star the good ones in Media library, or use your own picture.</p>';
  } else {
    h += '<div class="pc-cols"><div>' + pic(p, 'pc-big') + (p.picWhat ? '<small style="color:#6b7280;display:block;margin:5px 0 0">' + esc(p.picWhat) + '</small>' : '') + (can ? '<div class="pc-row" style="margin-top:10px"><button class="pc-b" data-pc="pics">' + (s(p.photoRef) ? 'Change the picture' : 'Pick a picture') + '</button></div>' : '') + '</div><div>';
    if (ST.edit) h += '<textarea aria-label="The words">' + esc(txt != null ? txt : p.caption) + '</textarea><div class="pc-row" style="margin-top:8px"><button class="pc-b k" data-pc="save">Save</button><button class="pc-b" data-pc="edit-x">Cancel</button></div>';
    else h += '<div class="pc-words">' + esc(p.caption) + '</div>' + (can ? '<button class="pc-b" data-pc="edit">Change the words</button>' : '');
    if (on) {
      var ks = Object.keys(n).length ? Object.keys(n) : [];
      h += '<h4>' + (s(p.status) === 'posted' ? 'When it posted' : 'When it posts') + '</h4>' + (ks.length ? ks.sort(function(a, b){ return ms(n[a]) - ms(n[b]); }).map(function(k){ var r = (p.results || {})[k]; return '<p class="pc-t"><b>' + esc(NET[k] || k) + ' ' + esc(clock(r && r.ok ? ms(r.at) : ms(n[k]))) + '</b>: ' + esc(r && r.ok ? 'posted' : r && r.notLinked ? 'not posted, not linked' : r ? 'did not post' : !linked(k) ? 'not linked yet' : say(p, k) || why[w[k]] || '') + '</p>'; }).join('') : '<p class="pc-t"><b>' + esc(clock(t)) + '</b></p>');
      var ins = p.insights || {}, it = Object.keys(ins).filter(function(k){ return k !== 'at' && ins[k]; }).map(function(k){ var z = ins[k]; return (NET[k] || k) + ': ' + (z.likes || 0) + ' likes, ' + (z.comments || 0) + ' comments' + (z.reach ? ', ' + z.reach + ' people reached' : ''); }); if (it.length) h += '<h4>How it did</h4>' + it.map(function(x){ return '<p class="pc-t">' + esc(x) + '</p>'; }).join('');
      if (s(p.lastError) && s(p.status) !== 'posted') h += '<p class="pc-t" style="color:#b91c1c">' + esc(p.lastError) + '</p>';
      if (can) h += '<div class="pc-row" style="margin-top:8px"><input type="time" aria-label="Another time" value="' + esc(hm(t)) + '" data-pc-time><button class="pc-b" data-pc="time">Set this time</button>' + (Object.keys(w).some(function(k){ return w[k] === 'typed'; }) ? '<button class="pc-b" data-pc="best">Use the best time</button>' : '') + '</div>';
    }
    if (p.holiday) h += '<p class="pc-t" style="margin-top:12px">A holiday post stays on its day.' + (s(p.status) === 'waiting' ? ' It is waiting on Approvals.' : '') + '</p>'; else if (!movable(p)) h += '<p class="pc-t" style="margin-top:12px">This post is part of a plan. Change it there.</p>';
    if (can) {
      var td = today(), start = add(td, ST.days * 14), has = {}; posts().forEach(function(q){ if (q.id !== p.id && /^(approved|waiting|posting|posted)$/.test(s(q.status)) && whenOf(q)) has[dayOf(whenOf(q))] = 1; });
      pick += '<h4>' + (on ? 'Move it to another day' : mm() ? 'Pick the day. It goes to Approvals first' : 'Pick the day. It posts by itself') + '</h4><div class="pc-days">';
      for (var i = 0; i < 14; i++) { var d = add(start, i); pick += '<button class="pc-d' + (has[d] ? ' has' : '') + (on && dayOf(t) === d ? ' sel' : '') + '" data-pc="day" data-d="' + d + '" aria-label="' + esc(long(d)) + '"><span>' + (d === td ? 'Today' : DAYS[wd(d)]) + '</span><b>' + (+d.slice(8)) + '</b></button>'; }
      pick += '</div><div class="pc-row" style="margin-top:10px"><button class="pc-b" data-pc="days-' + (ST.days ? 'less' : 'more') + '">' + (ST.days ? 'Earlier days' : 'Later days') + '</button>' + (s(p.status) === 'waiting' && !mm() ? '<button class="pc-b k" data-pc="yes">Approve it</button>' : '') + (on ? '<button class="pc-b" data-pc="off">Take off the calendar</button>' : '') + '</div>';
    }
    if (phone() && !on && !ST.edit && pick) h = h.replace('<div class="pc-cols">', function(x){ return '<div class="pc-first">' + pick + '</div>' + x; }); else h += pick;   /* phone: the days come first, no scrolling past the words */
    h += '</div></div>';
  }
  ov.innerHTML = '<div class="pc-sh">' + h + '</div>'; ov.firstChild.scrollTop = keepY; hydrate(ov);
}
function close(){ ST.sheet = ''; ST.edit = false; ST.picOpen = false; ST.then = null; ST.shErr = ''; ST.days = 0; sheet(); redraw(); }
function show(id){ ST.sheet = id; ST.edit = false; ST.picOpen = false; ST.then = null; ST.shErr = ''; ST.days = 0; bar(''); sheet(); }
function onSheet(e){
  if (e.target.id === 'pc-ov') { if (!ST.edit) close(); return; }
  var b = e.target.closest('[data-pc]'); if (!b) return; var a = b.getAttribute('data-pc'), id = ST.sheet, p = post(id), ov = D.getElementById('pc-ov');
  if (a === 'close') close();
  else if (a === 'edit') { ST.edit = true; sheet(); } else if (a === 'edit-x') { ST.edit = false; ST.shErr = ''; sheet(); }
  else if (a === 'save') save(id, { caption: ov.querySelector('textarea').value });
  else if (a === 'pics') { ST.picOpen = true; ST.picLoad = !!ST.pics; ST.shErr = ''; sheet(); } else if (a === 'pics-x') { ST.picOpen = false; ST.then = null; ST.shErr = ''; sheet(); }
  else if (a === 'up') picker().click();
  else if (a === 'pic') { var x = ST.pics[+b.getAttribute('data-i')]; if (x) { b.disabled = true; if (ST.v) ST.v.urls = Object.assign({}, ST.v.urls); save(id, { photoRef: x.ref }); } }
  else if (a === 'day') drop(id, b.getAttribute('data-d')).then(function(k){ if (!k) sheet(); });
  else if (a === 'days-more') { ST.days++; sheet(); } else if (a === 'days-less') { ST.days = 0; sheet(); }
  else if (a === 'time') { var v = s(ov.querySelector('[data-pc-time]').value); if (v) drop(id, dayOf(whenOf(p)), { time: v }); }
  else if (a === 'best') drop(id, dayOf(whenOf(p)));
  else if (a === 'yes') drop(id, dayOf(whenOf(p)) < today() ? today() : dayOf(whenOf(p)), { keep: true });
  else if (a === 'off') off(id);
}
/* the file box lives outside the window: the window redraws when the job photos arrive, and a picture picked meanwhile must not be lost */
function picker(){ var f = D.getElementById('pc-file'); if (f) return f; f = D.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.id = 'pc-file'; f.style.display = 'none'; f.setAttribute('data-gc-keep', '1');
  f.addEventListener('change', function(){ var x = f.files && f.files[0]; if (x && ST.sheet) upload(x); f.value = ''; }); D.body.appendChild(f); return f; }
function hydrate(root){ Array.prototype.forEach.call(root.querySelectorAll('img[data-pc-ref]'), function(im){ var r = im.getAttribute('data-pc-ref'); im.removeAttribute('data-pc-ref'); X.fileUrl(r).then(function(u){ if (u) im.src = u; }, function(){}); }); }

/* ── the calendar ── */
function item(p, big){ var st = state(p), t = whenOf(p);
  return '<button class="pc-it ' + st[0] + '" data-pc-id="' + esc(p.id) + '"' + (canDrag(p) && !ST.busy[p.id] ? ' draggable="true"' : '') + '>' + (big && s(p.thumbRef || p.photoRef) ? pic(p, '') : '') + '<div style="min-width:0"><b>' + esc(p.title || 'Post') + '</b><small>' + (t ? esc(clock(t)) + ' · ' : '') + esc(st[1]) + '</small></div></button>'; }
function byDay(){ var m = {}, put = function(d, h){ (m[d] = m[d] || []).push(h); };
  posts().forEach(function(p){ if (!s(p.caption)) return; var d = ST.busy[p.id]; if (d && d !== 'off' && d !== 'undo') return put(d, [0, p]); if (d === 'off') return; var t = whenOf(p); if (t && s(p.status) !== 'expired') put(dayOf(t), [t, p]); });
  X.MK.all('campaigns').forEach(function(c){ var t = ms(c.sentAt || c.scheduleAt); if (t) put(dayOf(t), [t, null, 'E-mail: ' + s(c.title || c.subject)]); });
  X.MK.all('events').forEach(function(e){ if (/^\d{4}-\d\d-\d\d/.test(s(e.date))) put(s(e.date).slice(0, 10), [1, null, 'Event: ' + s(e.name)]); });
  try { if (W._gcMktMeet) W._gcMktMeet.between(add(ST.at, -45), add(ST.at, 60)).forEach(function(x){ put(x.date, [0, null, '📣 Marketing meeting', x.id]); }); } catch (e) {}   /* patch MKTMEET: the 1st and the 15th; a tap opens it */
  Object.keys(m).forEach(function(d){ m[d].sort(function(a, b){ return a[0] - b[0]; }); }); return m; }
function xline(x){ return x[3] ? '<button type="button" class="pc-it mkm" data-gc-mkm="' + esc(x[3]) + '"><b>' + esc(x[2]) + '</b></button>' : '<span class="pc-x">' + esc(x[2]) + '</span>'; }
function cell(d, m, month, big, low){ var td = today(), l = m[d] || [];
  return '<div class="pc-day' + (month && d.slice(0, 7) !== month ? ' out' : '') + (low ? ' low' : '') + (d < td ? ' past' : '') + (d === td ? ' now' : '') + '" data-pc-day="' + d + '"><div class="n"><span>' + (month && d.slice(0, 7) !== month && +d.slice(8) === 1 ? MON[+d.slice(5, 7) - 1].slice(0, 3) + ' ' : '') + (+d.slice(8)) + '</span></div>' + l.map(function(x){ return x[1] ? item(x[1], big) : xline(x); }).join('') + '</div>'; }
function card(p){ return '<button class="pc-card" draggable="true" data-pc-id="' + esc(p.id) + '">' + pic(p, 'pc-th') + '<span style="min-width:0"><b>' + esc(p.title || 'Post') + '</b><small>' + esc([p.topicL || 'Your draft', p.forDay ? 'for ' + long(p.forDay) : '', s(p.status) === 'rejected' ? 'not approved' : ''].filter(Boolean).join(' · ')) + '</small></span></button>'; }
function view(){
  if (!ST.at) ST.at = today();
  var os = D.querySelector('[data-pc-side]'), oh = D.querySelector('.pc-strip'); ST.y = os ? os.scrollTop : 0; ST.x = oh ? oh.scrollLeft : 0;   /* the list stays where it was scrolled */
  if (!ST.loading && Date.now() - ST.vAt > 120000) W.setTimeout(open, 0);
  var L = ST.v && ST.v.linked, miss = L ? ['facebook', 'instagram', 'gbp'].filter(function(n){ return !L[n]; }) : [], names = miss.map(function(n){ return NET[n]; }), rd = ready().filter(function(p){ return !ST.busy[p.id] || ST.busy[p.id] === 'off'; }), ph = phone(), m = byDay(), h = '<div class="pc" data-pc-root>';
  if (miss.length) h += '<div class="pc-note"><span>' + (miss.length === 3 ? '<b>Nothing can post yet.</b> Facebook, Instagram and Google are not linked. You can still plan the days.' : '<b>' + esc(names.join(' and ')) + (miss.length > 1 ? ' are' : ' is') + ' not linked yet.</b> Posts skip ' + (miss.length > 1 ? 'them' : 'it') + ' until then.') + '</span><button class="pc-b" data-pc-go="connect">Platform connections</button></div>';
  if (ST.err) h += '<div class="pc-note"><span>' + esc(ST.err) + '</span></div>';
  var month = ST.at.slice(0, 7), ws = add(ST.at, -wd(ST.at)), week = ST.mode === 'week' && !ph, title = week || ph ? (function(){ var a = ph ? ST.at : ws, z = add(a, ph ? 13 : 6); return MON[+a.slice(5, 7) - 1].slice(0, 3) + ' ' + (+a.slice(8)) + ' to ' + MON[+z.slice(5, 7) - 1].slice(0, 3) + ' ' + (+z.slice(8)); })() : MON[+month.slice(5) - 1] + ' ' + month.slice(0, 4);
  var nav = '<div class="pc-top"><button class="pc-b" data-pc-nav="-1" aria-label="Earlier">‹</button><h2>' + esc(title) + '</h2><button class="pc-b" data-pc-nav="1" aria-label="Later">›</button><button class="pc-b" data-pc-nav="0">Today</button>' + (ph ? '' : '<span class="sp"></span><button class="pc-b' + (week ? '' : ' on') + '" data-pc-mode="month">Month</button><button class="pc-b' + (week ? ' on' : '') + '" data-pc-mode="week">Week</button>') + '</div>';
  var say = mm() ? (ph ? 'Tap a post and pick the day. It goes to Approvals first.' : 'Drop it on a day and it goes to Approvals. It posts by itself after a yes.') : (ph ? 'Tap a post and pick the day. It posts by itself.' : 'Drop it on a day and it posts by itself.');
  h += '<p class="pc-say">' + say + '</p>';
  var none = '<p class="pc-none">' + (ST.v ? 'No posts are ready right now. A new one is made every day.' : 'Loading…') + '</p>';
  if (ph) {
    h += '<h2 style="font-size:16px;margin:0 0 8px">Ready to use</h2>' + (rd.length ? '<div class="pc-strip">' + rd.map(card).join('') + '</div>' : none) + nav + '<div class="pc-list">';
    for (var i = 0; i < 14; i++) { var d = add(ST.at, i), l = m[d] || []; h += '<div class="pc-day' + (d === today() ? ' now' : '') + '" data-pc-day="' + d + '"><div class="n"><span>' + (d === today() ? 'Today' : esc(long(d))) + '</span></div>' + (l.length ? l.map(function(x){ return x[1] ? item(x[1], true) : xline(x); }).join('') : '<span class="pc-none">Nothing yet</span>') + '</div>'; }
    return h + '</div></div>';
  }
  h += '<div class="pc-two"><div class="pc-side" data-pc-side><h3>Ready to use</h3>' + (rd.length ? rd.map(card).join('') : none) + '</div><div>' + nav + '<div class="pc-grid' + (week ? ' pc-week' : '') + '">' + DAYS.map(function(x){ return '<div class="pc-hd">' + x + '</div>'; }).join('');
  if (week) for (var k = 0; k < 7; k++) h += cell(add(ws, k), m, '', true);
  else { var f = add(month + '-01', -wd(month + '-01')), n = Math.ceil((wd(month + '-01') + new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate()) / 7) * 7; if (month === today().slice(0, 7)) while (add(f, n - 1) < add(today(), 14)) n += 7;   /* late in the month: the next two weeks are always there to drop on */
    for (var j = 0; j < n; j++) { var w0 = add(f, j - j % 7), low = add(w0, 6) < today(); for (var q = 0; low && q < 7; q++) if ((m[add(w0, q)] || []).length) low = false; h += cell(add(f, j), m, month, false, low); } }
  return h + '</div></div></div></div>';
}
function nav(n){ if (!n) ST.at = today(); else if (phone()) ST.at = add(ST.at, 14 * n); else if (ST.mode === 'week') ST.at = add(ST.at, 7 * n); else { var y = +ST.at.slice(0, 4), m = +ST.at.slice(5, 7) + n; ST.at = m > 12 ? (y + 1) + '-01-01' : m < 1 ? (y - 1) + '-12-01' : y + '-' + p2(m) + '-01'; } redraw(); }

/* ── drag and drop (one set of listeners for the page) ── */
function over(e){ if (!ST.drag) return null; return e.target.closest && (e.target.closest('[data-pc-day]') || e.target.closest('[data-pc-side]')); }
function unmark(){ Array.prototype.forEach.call(D.querySelectorAll('.pc-day.over,.pc-side.over'), function(x){ x.classList.remove('over'); }); }
function wire(){
  D.addEventListener('dragstart', function(e){ var b = e.target.closest && e.target.closest('[data-pc-root] [data-pc-id][draggable]'); if (!b || !here()) return; ST.drag = b.getAttribute('data-pc-id'); X.UI.editing = true; b.classList.add('drag'); bar(''); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ST.drag); } catch (x) {} });
  D.addEventListener('dragover', function(e){ var z = over(e); if (!z) return; var d = z.getAttribute('data-pc-day'); unmark(); if (d && d < today()) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'move'; } catch (x) {} z.classList.add('over'); });
  D.addEventListener('drop', function(e){ var z = over(e); if (!z) return; e.preventDefault(); var id = ST.drag, d = z.getAttribute('data-pc-day'), p = post(id); end(); if (!p) return; var on = whenOf(p) && !/^(draft|rejected|)$/.test(s(p.status));
    if (d) { if (!(on && dayOf(whenOf(p)) === d)) drop(id, d); } else if (whenOf(p)) off(id); });
  function end(){ ST.drag = ''; unmark(); if (!ST.sheet) X.UI.editing = false; Array.prototype.forEach.call(D.querySelectorAll('.pc .drag'), function(x){ x.classList.remove('drag'); }); }
  D.addEventListener('dragend', function(){ if (!ST.drag) return; end(); redraw(); });
  D.addEventListener('click', function(e){ if (!here() || !e.target.closest) return; var r = e.target.closest('[data-pc-root]'); if (!r) return; var b;
    if ((b = e.target.closest('[data-pc-id]'))) show(b.getAttribute('data-pc-id')); else if ((b = e.target.closest('[data-pc-nav]'))) nav(+b.getAttribute('data-pc-nav')); else if ((b = e.target.closest('[data-pc-mode]'))) { ST.mode = b.getAttribute('data-pc-mode'); redraw(); } else if ((b = e.target.closest('[data-pc-go]'))) X.go(b.getAttribute('data-pc-go')); });
  D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && ST.sheet && !ST.edit) close(); });
  var was = phone(); W.addEventListener('resize', function(){ if (phone() !== was) { was = phone(); redraw(); } });
}
function boot(){
  X = W._gcMktExt; if (!X || !X.VIEWS || !X.MK) { if (tries++ < 200) W.setTimeout(boot, 150); return; }
  var c = D.createElement('style'); c.id = 'pc-css'; c.textContent = CSS; D.head.appendChild(c);
  arr(X.SECS).forEach(function(x){ if (x.id === 'calendar') x.d = 'A ready post for every day. Drop it on a day and it posts by itself'; });
  X.VIEWS.calendar = function(){ var h = view(); W.setTimeout(function(){ if (!here()) return; hydrate(X.UI.root); var a = D.querySelector('[data-pc-side]'), b = D.querySelector('.pc-strip'); if (a && ST.y) a.scrollTop = ST.y; if (b && ST.x) b.scrollLeft = ST.x; }, 0); return h; };
  wire(); W._gcPostCal = { state: ST, open: open, drop: drop };
  if (here()) X.draw();
}
boot();
})();
