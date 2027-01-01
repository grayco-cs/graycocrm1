/* ==========================================================================
   GrayCo CRM — patch MKTEITHER __GC_PATCH_MKTEITHER__ : one card for every marketing post that waits for a yes
   Owner (12/28): "I want to eventually auto post our marketing posts but for now admin reviews and so does marketing manager anyone that
   approves sends it in" · "The customers do not have to ok us posting pics. We will post pics".
   The Admins and the Marketing Manager (both of his sign-ins) see the same card at once: the picture, the words, where and when, Approve and
   Send back. The first yes sends it (netlify/functions/_lib/mktpost.js); the answer says what really happened. By role or position, never by name.
   patch POSTCARDS (owner 12/29: "these marketing posts I'm approving, I want to see the post and the photo going with it to approve it, and be able to
   edit words"): each post of a week is its own small preview: the day, the picture (tap = full size), the words of Facebook, Instagram and Google on
   small tabs; Edit words right in the card, Change picture, Approve or Leave out that one, and Approve all at the top.
   More buttons on the card's row: _gcPostCard.more.push(function(card){ return '<button …>'; }) — they get .gcpc-x's look and their own clicks.
   Used by: Approvals (computer and phone), To-Do, the phone's home, Marketing > Approvals. No timer reads the cloud.
   Console: _gcPostCard.state()
   ========================================================================== */
(function(){
'use strict';
if (window.__GC_PATCH_MKTEITHER__) return; window.__GC_PATCH_MKTEITHER__ = true;
var W = window, D = document, nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout.bind(W);
var CRMIMG = /^https:\/\/crm\.grayco-cs\.com\/img\/[\w\/-]+\.mp4$/, SAY = {}, GONE = {}, SH = null, TAB = {}, ED = null, ONE = {}, ASKED = {}, FAIL = {}, MORE = [];
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC MKTEITHER]', e && e.message || e); } catch (x) {} }

/* ── who ── */
function prof(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function admin(){ try { var A = W.__GC_AUTH__; return !!(A && A.isAdmin && A.isAdmin()); } catch (e) { return false; } }
function pos(){ if (prof() || admin()) return false; try { var m = W._gcMeNow; return !!m && /^marketing manager$/i.test(s(typeof W._gcRoleOf === 'function' ? W._gcRoleOf(m) : m.role)); } catch (e) { return false; } }
function him(){ return prof() || pos(); }
function office(){ try { return !!(W._gcApOfficeTakes && W._gcApOfficeTakes({ status: 'waiting', kind: 'social_post', step: 'admin' })); } catch (e) { return false; } }
function may(){ return admin() || him() || office(); }

/* ── a card, from the approvals list or from the marketing server ── */
function is(x){ return !!x && /^(social_post|soc_week|mkt_postretry)$/.test(s(x.kind)); }
function queue(){ try { return arr(W._gcCustApprovals && W._gcCustApprovals().all); } catch (e) { return []; } }
function list(){ return (prof() ? arr(W._gcMMData && W._gcMMData.approvals()) : queue()).filter(is); }
function find(id){ return list().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function sent(id){ if (GONE[id]) return true; try { return !!(W._gcApprPending && W._gcApprPending.has(id)); } catch (e) { return false; } }
function waiting(){ return list().filter(function(x){ return x.status === 'waiting' && !sent(x.id); }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }); }
function names(l){ l = arr(l); return l.length < 2 ? s(l[0]) : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]; }
function plain(h){ return s(h).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"'); }
function parts(t){ var o = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).formatToParts(new Date(t)).forEach(function(p){ o[p.type] = p.value; }); return o; }
function whenL(t){ var p = parts(t); return p.month + ' ' + p.day + ' at ' + p.hour + (p.minute === '00' ? '' : ':' + p.minute) + ' ' + p.dayPeriod; }
function later(p){ var t = Date.parse(p.when); return t > Date.now() + 60e3 ? t : 0; }
function view(x){
  var m = x.meta || {}, v = x.view || m.view;
  if (v && arr(v.posts).length) return { posts: v.posts, warn: arr(v.warn).filter(function(w){ return !v.posts.some(function(p){ return arr(p.warn).indexOf(w) >= 0; }); }), week: v.week === true, v: v.v };
  if (x.kind === 'soc_week') return { posts: [], warn: [], week: true };   /* made before this card had pictures: the server makes it new (renew) */
  return { posts: [{ id: '', title: s(x.title).replace(/^\u{1F4E3}\s*/u, ''), text: s(x.text) || plain(x.html), first: '', more: [], image: s(m.image), video: CRMIMG.test(s(m.video)) ? s(m.video) : '', hasVideo: !!s(m.video), nets: [s(x.to).split(/\s*[·,]\s*/).filter(Boolean)].map(names).filter(Boolean), when: s(m.postAt), asked: '' }], warn: [] };
}
/* the pictures that really go out: the video, or the picture (a set: the first one big, the rest small). A tap shows them in full size */
function pic(p, can){
  var d = ' data-gcpc-a="big" data-p="' + esc(p.id) + '"', set = arr(p.pics).length > 1 ? arr(p.pics) : [];
  if (p.video) return '<div class="gcpc-v"><video class="gcpc-i" controls muted loop playsinline preload="' + (p.image ? 'none' : 'metadata') + '" aria-label="The video of this post"' + (p.image ? ' poster="' + esc(p.image) + '"' : '') + ' src="' + esc(p.video) + (p.image ? '' : '#t=0.1') + '"></video></div>';
  if (p.image || set.length) return '<div class="gcpc-v"><button type="button" class="gcpc-z"' + d + ' aria-label="See the picture in full size"><img class="gcpc-i gc-as-keep" loading="lazy" alt="The picture of this post" src="' + esc(set[0] || p.image) + '"></button>' +
    (set.length ? '<div class="gcpc-s">' + set.slice(1, 5).map(function(u){ return '<button type="button" class="gcpc-z"' + d + ' aria-label="See the pictures in full size"><img class="gc-as-keep" loading="lazy" alt="" src="' + esc(u) + '"></button>'; }).join('') + '</div><p class="gcpc-c">' + set.length + ' pictures go with it</p>' : '') + '</div>';
  return '<div class="gcpc-v"><div class="gcpc-i gcpc-no"><span>' + (p.hasVideo ? 'This post has a video' : 'No picture yet') + '</span>' + (can && p.id && !p.hasVideo ? '<button type="button" class="gcpc-x" data-gcpc-a="picture" data-p="' + esc(p.id) + '">Pick a picture</button>' : '') + '</div></div>';
}
function left(v){ return v.posts.filter(function(p){ return !p.state; }); }
function yesL(v){ var l = left(v), t = l.length === 1 && later(l[0]); return v.week ? (l.length === v.posts.length ? 'Approve all ' + l.length : 'Approve the other ' + l.length) : l.length > 1 ? 'Approve these ' + l.length + ' posts' : t ? 'Approve, posts ' + whenL(t) : 'Approve and post'; }
/* the words as people will read them: one text when it is the same everywhere, else a small tab for each network */
function wordsOf(p){ var w = arr(p.words); if (!w.length) w = [{ n: '', l: s(p.first), t: s(p.text) }].concat(arr(p.more).map(function(o){ return { n: '', l: o.net, t: o.text }; })); var g = []; w.forEach(function(o){ var h = g.filter(function(y){ return y.t === o.t; })[0]; if (h) h.l.push(o.l); else g.push({ n: o.n, l: [o.l], t: o.t }); }); return g; }
function tabOf(x, p){ var g = wordsOf(p), k = TAB[x.id + '|' + p.id]; return g.filter(function(y){ return y.l.indexOf(k) >= 0; })[0] || g[0]; }
function editing(x, p){ return ED && ED.id === s(x.id) && ED.p === s(p.id) ? ED : null; }
function words(x, p, edit){
  var g = wordsOf(p), sel = tabOf(x, p), on = g.filter(function(y){ return y.l[0] === sel.l[0]; })[0] || sel, e = edit && editing(x, p), pd = ' data-p="' + esc(p.id) + '"', dis = e && e.busy ? ' disabled' : '';
  var tabs = g.length < 2 ? '' : '<div class="gcpc-tabs" role="tablist" aria-label="The words on each network">' + g.map(function(y){ return '<button type="button" role="tab" aria-selected="' + (y === on) + '" class="gcpc-tab' + (y === on ? ' on' : '') + '" data-gcpc-a="tab" data-n="' + esc(y.l[0]) + '"' + pd + dis + '>' + esc(names(y.l)) + '</button>'; }).join('') + '</div>';
  if (!e) return tabs + '<p class="gcpc-w">' + esc(on.t) + '</p>';
  focusBack();
  return tabs + '<div class="gcpc-ed"><textarea aria-label="The words of the post" data-gcpc-t' + pd + dis + '>' + esc(e.draft) + '</textarea>' +
    (g.length > 1 ? '<label class="gcpc-all"><input type="checkbox" data-gcpc-all' + (e.all ? ' checked' : '') + dis + '> Use these words on ' + esc(names(p.nets)) + '</label>' : '') +
    (e.err ? '<p class="gcpc-f bad" role="alert">' + esc(e.err) + '</p>' : '') +
    '<div class="gcpc-r"><button type="button" class="gcpc-y" data-gcpc-a="esave"' + pd + dis + '>' + (e.busy ? 'Saving…' : 'Save') + '</button><button type="button" class="gcpc-x" data-gcpc-a="ecancel"' + pd + dis + '>Cancel</button></div><p class="gcpc-c">It still waits for a yes after you save.</p></div>';
}
function tools(x, p){ return '<button type="button" class="gcpc-l" data-gcpc-a="words" data-p="' + esc(p.id) + '">Edit words</button>' + (p.image || p.video || p.hasVideo ? '<button type="button" class="gcpc-l" data-gcpc-a="picture" data-p="' + esc(p.id) + '">Change picture</button>' : ''); }
function dayOf(t){ var p = parts(t); return p.weekday + ', ' + p.month + ' ' + p.day + ' at ' + p.hour + (p.minute === '00' ? '' : ':' + p.minute) + ' ' + p.dayPeriod; }
/* one post of a week */
function part(x, p, can){
  var t = Date.parse(p.when) || 0, gone = !p.state && t && t <= Date.now(), n = Date.parse(p.next) || 0, e = editing(x, p), k = x.id + '|' + p.id, dis = ONE[x.id] || SAY[x.id] && SAY[x.id].k === 'go' ? ' disabled' : '', pd = ' data-p="' + esc(p.id) + '" data-sig="' + esc(p.sig) + '"';
  if (p.state) return '<section class="gcpc-p gcpc-done ' + p.state + '">' + (p.image ? '<button type="button" class="gcpc-z" data-gcpc-a="big" data-p="' + esc(p.id) + '" aria-label="See the picture in full size"><img class="gc-as-keep" loading="lazy" alt="" src="' + esc(p.image) + '"></button>' : '') + '<div class="gcpc-t"><h4>' + esc(t ? dayOf(t) : p.title) + '</h4><p>' + esc(p.said) + '</p>' + (can ? '<button type="button" class="gcpc-l" data-gcpc-a="putback"' + pd + dis + '>Take back</button>' : '') + '</div></section>';
  return '<section class="gcpc-p">' + pic(p, can) + '<div class="gcpc-t"><h4>' + esc(t ? dayOf(t) : p.title || 'Post') + '</h4>' +
    (gone ? '<p class="gcpc-f">' + (n > Date.now() ? 'This time has passed. When you approve, it posts <b>' + esc(dayOf(n)) + '</b>.' : 'This time has passed. When you approve, it gets the next free day.') + '</p>' : '') +
    words(x, p, can) + '<p class="gcpc-n">Goes on <b>' + esc(names(p.nets) || 'our pages') + '</b>' + (!p.image && !p.hasVideo && arr(p.nets).indexOf('Instagram') >= 0 ? '. Instagram takes no post without a picture.' : '') + '</p>' +
    arr(p.warn).concat(s(p.asked) || []).map(function(w){ return '<p class="gcpc-f">' + esc(w) + '</p>'; }).join('') + (p.stop ? '<p class="gcpc-f bad">' + esc(p.stop) + ' Change the words first.</p>' : '') + (FAIL[k] ? '<p class="gcpc-f bad" role="alert">' + esc(FAIL[k]) + '</p>' : '') +
    (can && !e ? '<div class="gcpc-r"><button type="button" class="gcpc-y" data-gcpc-a="one"' + pd + (dis || (p.stop ? ' disabled' : '')) + '>Approve this one</button><button type="button" class="gcpc-x" data-gcpc-a="out"' + pd + dis + '>Leave out</button></div><div class="gcpc-e">' + tools(x, p) + '</div>' : '') + '</div></section>';
}
/* buttons other parts of Approvals add to a card (Open / Clear / Delete …) */
function more(x){ return MORE.map(function(f){ try { return s(f(x)); } catch (e) { warn(e); return ''; } }).join(''); }
function rawL(x){ return s(x.title).replace(/^\u{1F4E3}\s*/u, '').replace(/\s*⚑.*$/, '').replace(/^Marketing — /, '').replace(/^the week of (\d{4}-\d\d-\d\d).*$/, function(a, d){ return 'Posts for the week of ' + new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }); }); }
function week(x, v, can){
  var l = left(v), dis = ONE[x.id] ? ' disabled' : '';
  if (!v.posts.length) return '<div class="gcpc" data-gcpc="' + esc(x.id) + '"><div class="gcpc-top"><h3>' + esc(rawL(x)) + '</h3>' + (more(x) ? '<div class="gcpc-b" data-gcpc-row>' + more(x) + '</div>' : '') + '</div><p class="gcpc-n">' + (ASKED[x.id] === 'no' ? 'The posts did not load. <button type="button" class="gcpc-l" data-gcpc-a="renew">Try again</button>' : 'Getting the posts and their pictures…') + '</p></div>';
  return '<div class="gcpc gcpc-wk" data-gcpc="' + esc(x.id) + '" data-sig="' + esc((x.view || (x.meta || {}).view || {}).sig) + '"><div class="gcpc-top"><h3>' + esc(rawL(x)) + '</h3>' + (can ? '<p class="gcpc-n">Each one posts at its time after a yes. Nothing posts before that.</p>' : '') +
    (can && (l.length > 1 || more(x)) ? '<div class="gcpc-b" data-gcpc-row>' + (l.length > 1 ? '<button type="button" class="gcpc-y" data-gcpc-a="yes"' + dis + '>' + esc(yesL(v)) + '</button>' : '') + more(x) + '</div>' : '') + '</div>' +
    v.posts.map(function(p){ return part(x, p, can); }).join('') + v.warn.map(function(w){ return '<p class="gcpc-f">' + esc(w) + '</p>'; }).join('') + '</div>';
}
/* an older card (or one whose time went by): asked once, the server makes it new and the list is read again. No timer. */
function stale(x){ var v = x.view || (x.meta || {}).view; return x.status === 'waiting' && (!v || v.v !== 2 || (v.week && arr(v.posts).some(function(p){ return !p.state && Date.parse(p.when) <= Date.now() && !(Date.parse(p.next) > Date.now()); }))); }
var asking = null;
function renew(x, force){
  if (!may() || (!force && ASKED[x.id])) return; ASKED[x.id] = 1; if (asking) return;
  asking = 1; nST(function(){ api({ op: 'post_cards' }).then(function(j){ return j && j.ok ? (prof() ? W._gcMMData.loadApprovals() : W._gcApprovalsRefresh ? W._gcApprovalsRefresh() : null) : Promise.reject(new Error(s(j && j.error))); }).then(function(){ asking = null; list().forEach(function(y){ if (y.status === 'waiting' && ASKED[y.id] === 1 && view(y).week && !view(y).posts.length) ASKED[y.id] = 'no'; repaint(y.id); }); changed(); }, function(e){ warn(e); asking = null; list().forEach(function(y){ if (ASKED[y.id] === 1) { ASKED[y.id] = 'no'; repaint(y.id); } }); }); }, 50);
}
function repaint(id){ var x = find(id); if (!x || x.status !== 'waiting') return; [].forEach.call(D.querySelectorAll('.gcpc[data-gcpc]'), function(e){ if (e.getAttribute('data-gcpc') === s(id)) { var h = html(x); if (h !== e.outerHTML) e.outerHTML = h; } }); }
/* the list was drawn again while somebody types: the cursor goes back where it was */
var fbk = 0; function focusBack(){ if (!ED || !ED.focus || fbk) return; fbk = 1; nST(function(){ fbk = 0; if (!ED || !ED.focus) return; var a = D.activeElement; if (a && a.hasAttribute && a.hasAttribute('data-gcpc-t')) return; if (a && a !== D.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return; var t = [].filter.call(D.querySelectorAll('[data-gcpc-t]'), function(e){ return e.getBoundingClientRect().width > 0; }).pop(); if (!t) return; t.focus({ preventScroll: true }); try { t.setSelectionRange(ED.at, ED.at); } catch (e) {} }, 0); }
/* the same text for the same data: a list that draws again leaves the card alone */
function html(x){
  css(); if (stale(x)) renew(x); var v = view(x), m = x.meta || {};
  if (v.week) return week(x, v, may() && x.status === 'waiting');
  var many = v.posts.length > 1, can = may() && x.status === 'waiting', edit = can && !!s((v.posts[0] || {}).id);
  return '<div class="gcpc" data-gcpc="' + esc(x.id) + '" data-sig="' + esc((x.view || m.view || {}).sig) + '">' +
    (x.kind === 'mkt_postretry' ? '<p class="gcpc-f bad">' + (m.unsure || x.unsure ? 'No answer came back, so it may be out already. Look at our page first. Approve sends it again.</p>' : 'This one did not go out' + (s(m.why || x.why || x.lastError) ? ': ' + esc(s(m.why || x.why || x.lastError).replace(/\s*\([A-Z_]{4,}[^)]*\)/g, '').replace(/[.\s]+$/, '')) : '') + '. Approve sends it again.</p>') : '') +
    v.posts.map(function(p){ var t = later(p), a = s(p.asked);
      return '<div class="gcpc-p">' + pic(p, edit) + '<div class="gcpc-t"><h4>' + esc(p.title || 'Post') + '</h4>' + words(x, p, edit) +
        '<p class="gcpc-n">' + (arr(p.nets).length ? 'Goes on <b>' + esc(names(p.nets)) + '</b>' : 'Goes on our pages') + '<br>' + (t ? 'Posts <b>' + esc(parts(t).weekday + ', ' + whenL(t)) + '</b>' + (s(p.time) ? '<span class="gcpc-h">' + esc(p.time) + '</span>' : '') /* patch BESTTIME */ : 'Posts as soon as it is approved') + '</p>' +
        arr(p.warn).concat(a || []).map(function(w){ return '<p class="gcpc-f">' + esc(w) + '</p>'; }).join('') + (p.stop ? '<p class="gcpc-f bad">' + esc(p.stop) + ' Change the words first.</p>' : '') + (many && edit ? '<div class="gcpc-e">' + tools(x, p) + '</div>' : '') + '</div></div>'; }).join('') +
    v.warn.map(function(w){ return '<p class="gcpc-f">' + esc(w) + '</p>'; }).join('') +
    (can && !(v.posts.length && editing(x, v.posts[0])) ? '<div class="gcpc-b" data-gcpc-row><button type="button" class="gcpc-y" data-gcpc-a="yes">' + esc(yesL(v)) + '</button><button type="button" class="gcpc-x" data-gcpc-a="back">Send back</button>' + more(x) + '</div>' + (many || !edit ? '' : '<div class="gcpc-e">' + tools(x, v.posts[0]) + '</div>') : '') + '</div>';
}
function css(){
  if (D.getElementById('gcpc-css')) return; var c = D.createElement('style'); c.id = 'gcpc-css';
  c.textContent = '.gcpc{background:#fff;color:#111827;border:1px solid #e5e7eb;border-radius:14px;padding:14px;margin:0 0 12px;max-width:820px;box-sizing:border-box;text-align:left;font:15px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif;overflow-wrap:anywhere}' +
    '.gcpc *{box-sizing:border-box}.gcpc-p{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.gcpc-p+.gcpc-p{border-top:1px solid #e5e7eb;margin-top:14px;padding-top:14px}' +
    '.gcpc .gcpc-i{display:block;width:100%;height:auto;aspect-ratio:4/3;max-height:320px;object-fit:cover;border-radius:10px;background:#f3f4f6}.gcpc .gcpc-no{display:flex;align-items:center;justify-content:center;color:#6b7280;font-size:14px}' +
    '.gcpc h4{margin:0 0 6px;font-size:16px;line-height:1.3;font-weight:700;color:#111827}.gcpc p{margin:0}.gcpc .gcpc-w{white-space:pre-wrap;color:#111827}.gcpc .gcpc-n{margin-top:10px;color:#4b5563;font-size:14px}.gcpc .gcpc-n b{color:#111827;font-weight:600}.gcpc .gcpc-h{display:block;white-space:pre-line}' +
    '.gcpc h3{margin:0;font-size:18px;line-height:1.3;font-weight:700;color:#111827}.gcpc-top{border-bottom:1px solid #e5e7eb;padding-bottom:14px;margin-bottom:14px}.gcpc-top .gcpc-n{margin-top:4px}.gcpc .gcpc-top .gcpc-b{margin-top:12px}' +
    '.gcpc .gcpc-z{display:block;width:100%;padding:0;margin:0;border:0;background:none;cursor:zoom-in;border-radius:10px}.gcpc .gcpc-no{flex-direction:column;gap:10px;border:1px dashed #9ca3af;background:#f9fafb;aspect-ratio:auto;min-height:150px;padding:14px}.gcpc .gcpc-no span{color:#374151}.gcpc-s{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:6px}.gcpc .gcpc-s img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:7px;background:#f3f4f6}.gcpc .gcpc-c{margin-top:6px;color:#4b5563;font-size:13px}' +
    '.gcpc-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.gcpc .gcpc-tab{min-height:36px;padding:6px 12px;border:1px solid #d1d5db;border-radius:999px;background:#fff;color:#374151;font:600 13px/1.2 Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer;margin:0}.gcpc .gcpc-tab.on{background:#374151;border-color:#374151;color:#fff}' +
    '.gcpc .gcpc-ed textarea{display:block;width:100%;min-height:190px!important;resize:vertical;font:16px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#111827;background:#fff;border:1px solid #9ca3af;border-radius:10px;padding:10px 12px;margin:0}.gcpc .gcpc-all{display:flex;gap:8px;align-items:center;min-height:40px;margin-top:6px;font-size:14px;color:#111827;cursor:pointer}.gcpc .gcpc-all input{width:18px;height:18px;flex:none;margin:0}' +
    '.gcpc-r{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:8px;margin-top:12px}.gcpc-done{grid-template-columns:72px minmax(0,1fr)!important;align-items:start}.gcpc-done .gcpc-t:only-child{grid-column:1/-1}.gcpc-done img{display:block;width:72px;height:72px;object-fit:cover;border-radius:9px;background:#f3f4f6}.gcpc-done h4{margin:0 0 2px}.gcpc-done.yes p{color:#166534}.gcpc-done.out p{color:#4b5563}.gcpc-done.out img{opacity:.55}.gcpc-done .gcpc-l{padding:4px 0}' +
    '#gcpc-big{position:fixed;inset:0;z-index:2147483210;background:rgba(17,24,39,.94);overflow:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:safe center;padding:64px 12px 24px;box-sizing:border-box}#gcpc-big img{display:block;max-width:100%;max-height:calc(100vh - 100px);object-fit:contain;border-radius:6px}#gcpc-big button{position:fixed;top:calc(10px + env(safe-area-inset-top,0px));right:12px;min-height:44px;padding:8px 18px;border:0;border-radius:10px;background:#fff;color:#111827;font:600 15px Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer;z-index:1}' +
    '.gcpc .gcpc-f{margin-top:10px;background:#fffbeb;border:1px solid #fde68a;color:#78350f;border-radius:9px;padding:8px 10px;font-size:14px}.gcpc .gcpc-f.bad{margin:0 0 12px;background:#fef2f2;border-color:#fecaca;color:#7f1d1d}' +
    '.gcpc-b{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:8px;margin-top:14px}.gcpc-y,.gcpc-x{min-height:48px;border-radius:10px;padding:10px 12px;font:600 15px/1.25 Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer;margin:0}.gcpc-y{background:#15803d;border:1px solid #15803d;color:#fff}.gcpc-y:hover{background:#166534}.gcpc-x{background:#fff;border:1px solid #d1d5db;color:#111827}.gcpc-x:hover{background:#f9fafb}.gcpc-y:disabled,.gcpc-x:disabled{opacity:.55;cursor:default}' +
    '.gcpc-e{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:6px}.gcpc-l{background:none;border:0;padding:10px 0;min-height:40px;font:500 14px Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#374151;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
    '.gcpc-y:focus-visible,.gcpc-x:focus-visible,.gcpc-l:focus-visible,.gcpc-tab:focus-visible,.gcpc-z:focus-visible,#gcpc-big button:focus-visible,#gcpc-sheet button:focus-visible,#gcpc-say button:focus-visible{outline:3px solid #fbbf24;outline-offset:2px}' +
    '@media(min-width:760px){.gcpc-p{grid-template-columns:270px minmax(0,1fr);gap:18px}.gcpc-b{display:flex;flex-wrap:wrap}.gcpc-r{display:flex}.gcpc-r .gcpc-y{min-width:160px}.gcpc-y{min-width:190px}.gcpc-x{min-width:120px}}' +
    '#gcpc-sheet{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.5);display:flex;align-items:flex-end;justify-content:center;font:15px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#111827}#gcpc-sheet *{box-sizing:border-box}#gcpc-sheet>div{background:#fff;width:100%;max-width:640px;max-height:90vh;overflow:auto;-webkit-overflow-scrolling:touch;border-radius:16px 16px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom,0px))}html.gc-fh-on #gcpc-sheet,html._fieldmode #gcpc-sheet{padding-bottom:calc(58px + env(safe-area-inset-bottom,0px))}@media(min-width:700px){#gcpc-sheet{align-items:center}#gcpc-sheet>div{border-radius:16px}#gcpc-sheet.card>div{max-width:820px}}' +
    '#gcpc-sheet h3{margin:0 0 4px;font-size:18px;font-weight:700;color:#111827}#gcpc-sheet .m{color:#4b5563;font-size:14px;margin:0 0 12px}#gcpc-sheet textarea,#gcpc-sheet input[type=search]{width:100%;font:16px/1.45 Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#111827;background:#fff;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px}#gcpc-sheet textarea{min-height:170px;resize:vertical}#gcpc-sheet.back textarea{min-height:90px}#gcpc-sheet .gcpc{border:0;padding:0;margin:8px 0 0;max-width:none}' +
    '#gcpc-sheet .r{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}#gcpc-sheet .e{color:#991b1b;margin:10px 0 0}#gcpc-sheet .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-top:12px}#gcpc-sheet .g button{padding:0 0 6px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;color:#374151;font:13px/1.3 Inter,-apple-system,Segoe UI,Arial,sans-serif;text-align:left;cursor:pointer;overflow:hidden}#gcpc-sheet .g button:hover{border-color:#9ca3af}#gcpc-sheet .g img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover;background:#f3f4f6;margin:0 0 6px}#gcpc-sheet .g span{display:block;padding:0 8px}' +
    '#gcpc-say{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom,0px));z-index:2147483190;width:min(560px,calc(100vw - 20px));display:grid;gap:8px;font:15px/1.4 Inter,-apple-system,Segoe UI,Arial,sans-serif}html.gc-fh-on #gcpc-say,html._fieldmode #gcpc-say{bottom:calc(84px + env(safe-area-inset-bottom,0px))}' +
    '#gcpc-say>div{background:#fff;color:#111827;border:1px solid #d1d5db;border-left:5px solid #9ca3af;border-radius:12px;padding:12px 14px;box-shadow:0 8px 28px rgba(17,24,39,.18);display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center}#gcpc-say>div.ok{border-left-color:#15803d}#gcpc-say>div.bad{border-left-color:#b91c1c}#gcpc-say p{margin:0;flex:1 1 220px;overflow-wrap:anywhere}#gcpc-say b{display:block;font-size:13px;font-weight:500;color:#6b7280}#gcpc-say button{min-height:40px;padding:8px 14px;border-radius:9px;border:1px solid #d1d5db;background:#fff;color:#111827;font:600 14px Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer}#gcpc-say button.k{background:#15803d;border-color:#15803d;color:#fff}';
  (D.head || D.documentElement).appendChild(c);
}

/* ── what happened, in a small strip: a problem stays until it is closed ── */
function say(id, kind, text, o){ o = o || {}; SAY[id] = { k: kind, t: text, retry: !!o.retry, title: o.title || (SAY[id] || {}).title || '', at: Date.now() }; paintSay(); if (kind === 'ok') { var at = SAY[id].at; nST(function(){ if (SAY[id] && SAY[id].at === at) { delete SAY[id]; paintSay(); } }, 15000); } }
function clearOk(){ Object.keys(SAY).forEach(function(k){ if (SAY[k].k === 'ok') delete SAY[k]; }); }
function paintSay(){
  css(); var b = D.getElementById('gcpc-say'), ks = Object.keys(SAY); if (!ks.length) { if (b) b.remove(); return; }
  if (!b) { b = D.createElement('div'); b.id = 'gcpc-say'; b.setAttribute('role', 'status'); b.setAttribute('data-gc-keep', '1'); D.body.appendChild(b); }
  b.innerHTML = ks.map(function(k){ var x = SAY[k]; return '<div class="' + x.k + '" data-gcpc-s="' + esc(k) + '"><p>' + (x.title ? '<b>' + esc(x.title) + '</b>' : '') + esc(x.t) + '</p>' + (x.retry ? '<button type="button" class="k" data-gcpc-a="again">Try again</button>' : '') + (x.k === 'go' ? '' : '<button type="button" data-gcpc-a="hide">Close</button>') + '</div>'; }).join('');
}

/* ── the server ── */
function call(id, op, extra){
  if (prof()) return W._gcMMData.approve(id, op, extra).then(function(j){ return W._gcMMData.loadApprovals().then(function(){ return j; }, function(){ return j; }); });
  return Promise.resolve(W._gcApprovalAct ? W._gcApprovalAct(id, op, extra) : { error: 'Still loading. Try again.' }).then(function(j){ return j || { busy: true }; });
}
function changed(){ try { W.dispatchEvent(new Event('gc-postcards')); } catch (e) {} try { if (!prof() && W._gcAp2Refresh) W._gcAp2Refresh(); } catch (e) {} try { if (W._gcMktExt && W._gcMktExt.MK) W._gcMktExt.MK.pull(true); } catch (e) {} }
function titleOf(id){ var x = find(id); return x ? (view(x).week ? rawL(x) : s((view(x).posts[0] || {}).title)) : ''; }
function decide(id, op, extra){
  if (GONE[id]) return; if (ED && ED.id === s(id) && op === 'approve') { ED.err = 'Save your words first.'; return repaint(id); } var t = titleOf(id); clearOk(); GONE[id] = 1; say(id, 'go', op === 'reject' ? 'Sending it back…' : 'Approving…', { title: t }); if (SH && SH.id === id) shut(); changed();
  call(id, op, extra).then(function(j){
    delete GONE[id];
    if (j.busy) { delete SAY[id]; paintSay(); }
    else if (j.ok) { if (op === 'reject') say(id, 'ok', 'Sent back. It stays a draft to fix.'); else say(id, j.retry || /^Not posted/.test(s(j.say)) ? 'bad' : 'ok', s(j.say) || 'Approved. It posts within 15 minutes.', { retry: j.retry }); }
    else if (j.already || j.alreadySay) say(id, 'ok', s(j.alreadySay).replace(/^✓\s*/, '') || 'Someone already decided this one.');
    else if (j.queued) say(id, 'ok', 'No signal. Your answer is kept on this phone and goes by itself when you are back online.');
    else say(id, 'bad', (op === 'reject' ? 'Not sent back: ' : 'Not posted: ') + (s(j.error) || 'the server did not answer') + (/[.!?]$/.test(s(j.error)) ? '' : '.'));
    changed();
  }, function(e){ delete GONE[id]; warn(e); say(id, 'bad', 'That did not go through. Look at the card and try again.'); changed(); });
}
/* one post of a week: approve it, leave it out, take the answer back */
function one(id, op, pid, seen){
  if (ONE[id] || GONE[id]) return; if (ED && ED.id === s(id) && ED.p === s(pid) && op !== 'putback') { ED.err = 'Save your words first.'; return repaint(id); }
  ONE[id] = 1; delete FAIL[id + '|' + pid]; clearOk(); repaint(id); var x0 = find(id), p0 = x0 && view(x0).posts.filter(function(p){ return s(p.id) === s(pid); })[0], t = p0 && Date.parse(p0.when) ? dayOf(Date.parse(p0.when)) : titleOf(id);
  call(id, op, { postId: pid, seen: seen }).then(function(j){ delete ONE[id];
    if (j.ok) { say(id, 'ok', s(j.say), { title: t }); if (j.done && SH && SH.id === s(id)) shut(); } else if (!j.busy) { FAIL[id + '|' + pid] = s(j.error) || 'That did not go through. Try again.'; }
    repaint(id); changed(); }, function(e){ warn(e); delete ONE[id]; FAIL[id + '|' + pid] = 'No answer. Look at the post and try again.'; repaint(id); });
}
function again(id){ if (SAY[id] && SAY[id].k === 'go') return; say(id, 'go', 'Trying again…', { title: titleOf(id) }); call(id, 'retrypost').then(function(j){ say(id, j.ok && !j.retry && !/^Not posted/.test(s(j.say)) ? 'ok' : 'bad', s(j.say) || s(j.error) || 'It did not go through.', { retry: !j.ok || j.retry }); changed(); }, function(e){ warn(e); say(id, 'bad', 'No answer. Try again in a moment.', { retry: true }); }); }

/* ── the sheet: the card, the words, the pictures, the reason ── */
function shut(){ var e = D.getElementById('gcpc-sheet'); if (e) e.remove(); SH = null; }
function sheet(){
  if (!SH) return; css(); var x = find(SH.id); if (!x || (x.status !== 'waiting' && !SH.busy)) { shut(); return; }
  var e = D.getElementById('gcpc-sheet'), h = '', dis = SH.busy ? ' disabled' : '', top = e && e.firstChild ? e.firstChild.scrollTop : 0;
  if (SH.up1 && (!e || e.style.display === 'none')) { shut(); return; }   /* the phone's own ‹ Back closed it */
  if (!SH.up1 && e) { e.remove(); e = null; }
  SH.up1 = true;
  if (!e) { e = D.createElement('div'); e.id = 'gcpc-sheet'; e.setAttribute('data-gc-keep', '1'); e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); D.body.appendChild(e); }
  e.className = SH.m;
  if (SH.m === 'card') h = '<div class="r" style="margin:0;justify-content:space-between"><h3>Waiting for a yes</h3><button type="button" class="gcpc-x" data-gcpc-a="shut">Close</button></div>' + html(x);
  if (SH.m === 'back') h = '<h3>Send back</h3><p class="m">It does not post. It stays a draft with your reason on it.</p><textarea aria-label="What should change?" placeholder="What should change?">' + esc(SH.draft) + '</textarea>' + err() + '<div class="r"><button type="button" class="gcpc-y" data-gcpc-a="send">Send back</button><button type="button" class="gcpc-x" data-gcpc-a="shut">Cancel</button></div>';
  if (SH.m === 'picture') h = '<h3>' + (hasPic(SH) ? 'Change picture' : 'Pick a picture') + '</h3><p class="m">Tap one to use it.</p><input type="search" aria-label="Find a job or a city" placeholder="Find a job or a city" value="' + esc(SH.q) + '"><div class="r"><label class="gcpc-x" style="display:inline-flex;align-items:center">' + (SH.up ? 'Uploading…' : 'Use my own picture') + '<input type="file" accept="image/*" data-gcpc-up style="display:none"' + dis + '></label><button type="button" class="gcpc-x" data-gcpc-a="shut">Cancel</button></div>' + err() +
    (SH.pics ? (SH.pics.length ? '<div class="g">' + SH.pics.map(function(p){ return '<button type="button" data-gcpc-pic="' + esc(p.ref) + '"' + dis + '><img src="' + esc(p.url) + '" alt="" loading="lazy"><span>' + esc(p.what) + (p.used ? ', used lately' : '') + (p.asked ? '<br>Asked us not to post' : '') + '</span></button>'; }).join('') + '</div>' + (SH.more ? '<div class="r"><button type="button" class="gcpc-x" data-gcpc-a="more"' + (SH.load ? ' disabled' : '') + '>Show more</button></div>' : '') : '<p class="m" style="margin-top:12px">' + (SH.q ? 'No pictures for that. Try another word.' : 'No job pictures yet.') + '</p>') : SH.err ? '' : '<p class="m" style="margin-top:12px">Loading our job pictures…</p>');
  e.innerHTML = '<div>' + h + '</div>'; e.firstChild.scrollTop = top;
}
function err(){ return SH.err ? '<p class="e" role="alert">' + esc(SH.err) + '</p>' : ''; }
/* the words are changed right in the card */
function editIn(id, pid){ var x = find(id), p = x && view(x).posts.filter(function(q){ return s(q.id) === s(pid); })[0]; if (!p) return; var o = tabOf(x, p); ED = { id: s(id), p: s(pid), n: o.n, l: o.l, draft: o.t, from: o.t, all: wordsOf(p).length < 2, err: '', focus: true, at: o.t.length }; delete FAIL[id + '|' + pid]; repaint(id); }
function saveIn(){
  var E = ED; if (!E || E.busy) return; if (!s(E.draft)) { E.err = 'The post needs some words.'; return repaint(E.id); } if (E.draft === E.from && !E.all) { ED = null; return repaint(E.id); }
  E.busy = true; E.err = ''; repaint(E.id); call(E.id, 'editpost', { postId: E.p, text: E.draft, net: E.all ? '' : E.n, nets: E.l.length }).then(function(j){ E.busy = false;
    if (!j.ok) { E.err = j.busy ? 'One moment. Press Save again.' : s(j.error) || 'Not saved. Try again.'; return repaint(E.id); }
    if (ED === E) ED = null; clearOk(); say(E.id, 'ok', 'Saved. It still waits for a yes.', { title: titleOf(E.id) }); repaint(E.id); changed(); }, function(e){ warn(e); E.busy = false; E.err = 'Not saved. Try again.'; repaint(E.id); });
}
function hasPic(S){ var x = find(S.id), p = x && view(x).posts.filter(function(q){ return s(q.id) === s(S.p); })[0]; return !p || !!(p.image || p.video || p.hasVideo); }
function big(id, pid){ var x = find(id), p = x && view(x).posts.filter(function(q){ return s(q.id) === s(pid); })[0] || (x && view(x).posts[0]); if (!p) return; bigOff(); var l = arr(p.pics).length > 1 ? p.pics : [p.image], e = D.createElement('div'); e.id = 'gcpc-big'; ['data-gc-keep', 'data-gcnav-ignore', 'data-gc-pu-own'].forEach(function(k){ e.setAttribute(k, '1'); }); e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'The picture in full size'); e.innerHTML = '<button type="button" data-gcpc-a="bigoff">Close</button>' + l.map(function(u){ return '<img class="gc-as-keep" alt="The picture of this post" src="' + esc(u) + '">'; }).join(''); D.body.appendChild(e); e.firstChild.focus(); }
function bigOff(){ var e = D.getElementById('gcpc-big'); if (e) e.remove(); return !!e; }
function open(id){ if (!find(id)) return false; SH = { id: s(id), m: 'card' }; sheet(); return true; }
function edit(id, m, pid){ var x = find(id), v = x && view(x), p = v && (v.posts.filter(function(q){ return s(q.id) === s(pid); })[0] || v.posts[0]); if (!p) return; SH = { id: s(id), p: s(p.id), m: m, draft: '', q: '', back: !!(SH && SH.m === 'card') }; sheet(); if (m === 'picture') pics(); else { var t = D.querySelector('#gcpc-sheet textarea'); if (t) t.focus(); } }
function api(b){ return prof() ? W._gcMMData.call(b) : W.fetch('/.netlify/functions/soc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(function(r){ return r.json(); }); }
function pics(more){
  var S = SH, q = S.q, n = S.n = (S.n || 0) + 1; S.load = true; S.err = '';
  api({ op: 'post_pics', q: q, skip: more ? S.pics.length : 0 }).then(function(j){ if (SH !== S || S.n !== n) return; S.load = false; if (j && j.ok) { S.pics = (more ? S.pics : []).concat(arr(j.pics)); S.more = !!j.more; } else S.err = (j && j.error) || 'The pictures did not load. Close and try again.'; redo(); }, function(){ if (SH !== S) return; S.load = false; S.err = 'The pictures did not load. Close and try again.'; redo(); });
}
/* draw again; someone typing in the search box stays in it */
function redo(){ var a = D.activeElement, i = a && a.type === 'search' && a.closest('#gcpc-sheet'), at = i ? a.selectionStart : 0; if (i && SH) SH.q = a.value; sheet(); if (i) { var b = D.querySelector('#gcpc-sheet input[type=search]'); if (b) { b.focus(); try { b.setSelectionRange(at, at); } catch (e) {} } } }
function save(b){
  var S = SH; if (S.busy) return; S.busy = true; S.err = ''; sheet();
  call(S.id, 'editpost', Object.assign({ postId: S.p }, b)).then(function(j){ S.busy = false; if (!j.ok) { S.err = s(j.error) || 'Not saved. Try again.'; if (SH === S) sheet(); return; }
    clearOk(); say(S.id, 'ok', 'Saved. It still waits for a yes.', { title: titleOf(S.id) }); if (SH === S) { if (S.back) { SH = { id: S.id, m: 'card' }; sheet(); } else shut(); } changed(); }, function(e){ warn(e); S.busy = false; S.err = 'Not saved. Try again.'; if (SH === S) sheet(); });
}
function upload(f){
  if (!f || !SH) return; var S = SH, bad = function(t){ S.up = S.busy = false; S.err = t; if (SH === S) sheet(); }, r = new FileReader(); S.up = S.busy = true; S.err = ''; sheet();
  r.onerror = function(){ bad('That file is not a picture.'); };
  r.onload = function(){ var im = new Image(); im.onerror = function(){ bad('That file is not a picture.'); }; im.onload = function(){ var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    Promise.resolve(W._gcMktExt.storeDataUrl(c.toDataURL('image/jpeg', .86), 'post.jpg')).then(function(ref){ if (!ref) throw new Error('no file'); S.up = S.busy = false; if (SH === S) save({ photoRef: ref }); }).catch(function(e){ warn(e); bad('The picture did not upload. Try again.'); }); }; im.src = r.result; };
  r.readAsDataURL(f);
}

/* ── one set of listeners for every card, wherever it is drawn ── */
function onClick(ev){
  var t = ev.target; if (!t || !t.closest) return;
  if (t.closest('#gcpc-big')) { ev.preventDefault(); ev.stopPropagation(); bigOff(); return; }
  var b = t.closest('[data-gcpc-a],[data-gcpc-pic]');
  if (!b && t.closest('[data-gcpc-row]') && t.closest('button,a,label,select,input')) return;   /* a button another part put on the row: its own click */
  if (!b) { if (t.id === 'gcpc-sheet') { ev.stopPropagation(); if (!SH || !SH.busy) shut(); } else if (t.closest('.gcpc') && !t.closest('a')) ev.stopPropagation(); return; }
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-gcpc-a'), c = b.closest('[data-gcpc]'), r = b.closest('[data-gcpc-s]'), id = c ? c.getAttribute('data-gcpc') : r ? r.getAttribute('data-gcpc-s') : SH ? SH.id : '';
  if (b.hasAttribute('data-gcpc-pic')) return save({ photoRef: b.getAttribute('data-gcpc-pic') });
  if (a === 'yes') return decide(id, 'approve', { seen: s(c && c.getAttribute('data-sig')) });   /* what is on his screen: when it changed since, the server shows him the new one first */
  var pid = b.getAttribute('data-p');
  if (a === 'one') return one(id, 'approveone', pid, s(b.getAttribute('data-sig'))); if (a === 'out') return one(id, 'leaveout', pid); if (a === 'putback') return one(id, 'putback', pid);
  if (a === 'words') return editIn(id, pid); if (a === 'esave') return saveIn(); if (a === 'ecancel') { ED = null; return repaint(id); } if (a === 'big') return big(id, pid);
  if (a === 'renew') { var rx = find(id); if (rx) { renew(rx, true); repaint(id); } return; }
  if (a === 'tab') { TAB[id + '|' + pid] = b.getAttribute('data-n'); if (ED && ED.id === s(id) && ED.p === s(pid)) { if (ED.draft !== ED.from) { ED.err = 'Save these words first, or press Cancel.'; return repaint(id); } return editIn(id, pid); } return repaint(id); }
  if (a === 'back' || a === 'picture') return edit(id, a, b.getAttribute('data-p'));
  if (a === 'shut') { if (SH && SH.back) { SH = { id: SH.id, m: 'card' }; return sheet(); } return shut(); }
  if (a === 'send') { if (!s(SH.draft)) { SH.err = 'Say in a few words what should change.'; return sheet(); } return decide(SH.id, 'reject', { reason: s(SH.draft).slice(0, 400) }); }
  if (a === 'more') { SH.load = true; b.disabled = true; return pics(true); }
  if (a === 'again') return again(id);
  if (a === 'hide') { delete SAY[id]; paintSay(); }
}
D.addEventListener('click', onClick, true);
D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-gcpc-t')) { if (ED) { ED.draft = t.value; ED.at = t.selectionStart; } return; } if (!SH || !t.closest || !t.closest('#gcpc-sheet')) return; if (t.tagName === 'TEXTAREA') SH.draft = t.value; else if (t.type === 'search') { SH.q = t.value; var S = SH; clearTimeout(S.t); S.t = nST(function(){ if (SH === S) pics(); }, 350); } }, true);
D.addEventListener('focusin', function(ev){ var t = ev.target; if (ED && t && t.hasAttribute && t.hasAttribute('data-gcpc-t')) ED.focus = true; });
D.addEventListener('focusout', function(ev){ var t = ev.target; if (ED && t && t.hasAttribute && t.hasAttribute('data-gcpc-t')) { ED.at = t.selectionStart; nST(function(){ if (ED && t.isConnected && D.activeElement !== t) ED.focus = false; }, 0); } });
/* a picture that does not load never leaves an empty box */
D.addEventListener('error', function(ev){ var t = ev.target; if (!t || t.tagName !== 'IMG' || !t.closest || !t.closest('.gcpc')) return; var z = t.closest('.gcpc-z'); if (!z) return; if (t.classList.contains('gcpc-i')) { var d = D.createElement('div'); d.className = 'gcpc-i gcpc-no'; d.innerHTML = '<span>The picture did not load. Open Approvals again to see it.</span>'; z.replaceWith(d); } else z.style.display = 'none'; }, true);
D.addEventListener('change', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-gcpc-all')) { if (ED) ED.all = t.checked; return; } if (t && t.hasAttribute && t.hasAttribute('data-gcpc-up')) upload(t.files && t.files[0]); }, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && bigOff()) { ev.stopPropagation(); return; } if (ev.key === 'Escape' && SH && !SH.busy) { ev.stopPropagation(); shut(); } }, true);

/* ── the history: who, when, and what happened ── */
function record(x){ try { return x.kind === 'soc_week' ? null : W._gcMktExt.MK.get('posts', s((x.meta || {}).recId)); } catch (e) { return null; } }
function past(x){
  var a = arr(x.approvals).slice(-1)[0] || {}, no = x.status === 'rejected', who = x.who || (no ? x.rejectedBy : a.by), at = Date.parse(x.at || (no ? x.rejectedAt : a.at)), d = x.done || x.post || {}, r = record(x), t = s(d.say);
  if (no) return (/^Every post was left out/.test(s(x.reason)) ? 'Left out' : 'Sent back') + (who ? ' by ' + s(who) : '') + (at ? ', ' + whenL(at) : '') + (s(x.reason) ? ': ' + s(x.reason) : '');
  if (x.status === 'expired') return s(x.note) || 'Its day has passed. It was not posted.';
  if (d.state === 'later' || d.state === 'soon') { if (r && r.status === 'posted') t = 'Posted' + (Date.parse(r.scheduleAt) ? ' ' + whenL(r.scheduleAt) : '') + '.'; else if (r && r.status === 'failed') t = 'Not posted. It is back on the list to try again.'; }
  return 'Approved' + (who ? ' by ' + s(who) : '') + (at ? ', ' + whenL(at) : '') + '. ' + t.replace(/^Approved\. /, '');
}
function history(l){ return arr(l).filter(function(x){ return is(x) && x.status !== 'waiting'; }).sort(function(a, b){ return s(a.at || a.updatedAt || a.createdAt) < s(b.at || b.updatedAt || b.createdAt) ? 1 : -1; }).slice(0, 15).map(function(x){ var d = x.done || x.post || {};
  return '<div class="gcpc-h" data-gcpc="' + esc(x.id) + '" style="border-top:1px solid #e5e7eb;padding:10px 0;font-size:14px"><b style="font-weight:600">' + esc((view(x).week ? rawL(x) : (view(x).posts[0] || {}).title) || x.title) + '</b><div style="color:#4b5563">' + esc(past(x)) + '</div>' + (x.status === 'sent' && d.retry ? '<button type="button" class="gcpc-l" data-gcpc-a="again">Try again</button>' : '') + '</div>'; }).join(''); }

/* ── his screen follows what others decide: when he comes back to the page, and when the marketing document says so ── */
function openNow(){ var X = W._gcMktExt; return !!(X && X.UI && X.UI.sec === 'mmappr' && X.UI.root && X.UI.root.isConnected); }
function reload(){ if (prof() && W._gcMMData) W._gcMMData.loadApprovals().then(function(){ try { W.dispatchEvent(new Event('gc-postcards')); } catch (e) {} }, function(){}); }
D.addEventListener('visibilitychange', function(){ if (!D.hidden && prof() && (openNow() || D.getElementById('gc-fh-tabs'))) reload(); });
function count(){ return prof() ? arr(W._gcMMData && W._gcMMData.approvals()).filter(function(x){ return x.status === 'waiting' && x.mine && !sent(x.id); }).length : waiting().length; }
/* the notice's link */
function fromHash(n){
  if (!/^#mktposts\b/.test(s(W.location.hash))) return; var A = W.__GC_AUTH__, inn = false; try { inn = !!(A && A.email && A.email()); } catch (e) {}
  if (!inn || typeof W._setView !== 'function' || (!prof() && !W._gcMeNow && n > 0)) { if (n > 0) nST(function(){ fromHash(n - 1); }, 1000); return; }
  try { W.history.replaceState(W.history.state, '', W.location.pathname + W.location.search); } catch (e) {}
  if (!him()) { if (D.documentElement.classList.contains('_fieldmode') && W._gcOpenPmApprovals) return W._gcOpenPmApprovals(); return W._setView('approvals'); }
  var h = D.querySelector('#_gcJobPick.gc-fh'); if (h) { h.remove(); W.__gcFhLeft = Date.now(); } W._setView('mmt_appr');
}
W.addEventListener('hashchange', function(){ fromHash(5); });

/* is this call the yes on a post? */
function asks(body){ try { return !!find(JSON.parse(body).id); } catch (e) { return false; } }
W._gcPostCard = { posts: function(l){ return arr(l).reduce(function(n, x){ return n + left(view(x)).length; }, 0); }, is: is, asks: asks, may: may, him: him, pos: pos, html: html, open: open, list: list, waiting: waiting, history: history, past: past, count: count, more: MORE, repaint: repaint, state: function(){ return { may: may(), him: him(), waiting: waiting().length, say: SAY, sheet: SH && SH.m, editing: ED && ED.p }; } };

/* an employee whose position is Marketing Manager: the Approvals screen is on his list of sections */
function install(){
  var X = W._gcMktExt;
  function ensure(){ if (!pos()) return; if (X.PM_SECS && X.PM_SECS.indexOf('mmappr') < 0) X.PM_SECS.push('mmappr'); if (!X.SECS.some(function(y){ return y.id === 'mmappr'; })) X.SECS.push({ id: 'mmappr', ic: '✔️', l: 'Approvals', d: 'Posts that wait for a yes' }); }
  ensure(); var g = X.go; X.go = function(sec){ if (sec === 'mmappr') ensure(); return g.apply(this, arguments); };
  var tv = W._gcMMTabView; if (typeof tv === 'function') W._gcMMTabView = function(v){ if (v === 'mmt_appr') ensure(); return tv.apply(this, arguments); };
  var sig = ''; function draw(){ if (!openNow() || X.UI.editing) return; var n = JSON.stringify([list().map(function(x){ return [x.id, x.status, x.updatedAt || (x.view || {}).at || '', sent(x.id)]; })]); if (n === sig) return; sig = n; if (ED) return; X.redrawSoon(); }
  W.addEventListener('gc-postcards', function(){ sig = ''; draw(); if (SH && SH.m === 'card') sheet(); }); W.addEventListener('gc-appr', draw);
  X.MK.on(function(){ if (!prof() || !openNow()) return; if (waiting().some(function(x){ return arr(view(x).posts).some(function(p){ var r = p.id && X.MK.get('posts', p.id); return r && s(r.status) && !/^(waiting|draft|failed)$/.test(s(r.status)); }); })) reload(); });
  if (prof()) reload();
}
try { if (D.querySelector('._ap2Card') && W._gcAp2Refresh) W._gcAp2Refresh(); } catch (e) { warn(e); }   /* Approvals was opened while the page still loaded */
var tries = 0; (function wait(){ if (W._gcMktExt && W._gcMktExt.MK) { try { install(); } catch (e) { warn(e); } fromHash(40); return; } if (++tries < 240) nST(wait, 500); })();
try { console.log('[GC] marketing posts: one card for the Admins and the Marketing Manager, the first yes sends it (patch MKTEITHER)'); } catch (e) {}
})();
