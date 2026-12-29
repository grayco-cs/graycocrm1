/* __GC_PATCH_APPRCLEAR3__ — Open · Clear · Delete on every ✅ Approvals card, computer and phone (tools/patch_BIDASK.py; owner 12/28: "need to be
   able to get things off this", "clear, open and delete", "clear means come back in 24 hours").
   · Open: the thing itself (the paper, the question, the bill, the job).
   · Clear: off MY list, back by itself 24 hours later if nobody decided (7 AM of a day it can't miss). Kept in the cloud per person.
   · Delete: off for the whole team, kept with who and when; "Put it back" in the Deleted list. It decides nothing, sends nothing, pays nothing
     and tells nobody. Something new on the card brings it back. Who may = who may decide that card.
   The rules are _gcApprClearCore (netlify/functions/_lib/apprclear.js, word for word); the records are saved by patch APPRSYNC.
   No timer: "is it back?" is asked when the list is drawn. Console: _gcApprClear.state() */
(function(){
'use strict';
var W = window, D = document; if (W._gcApprClear) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, C = W._gcApprClearCore; if (!C) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC APPRCLEAR3]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function me(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function user(){ var e = me(); return arr(crm().users).filter(function(u){ return u && e && low(u.email) === e; })[0] || null; }
function myName(){ var u = user(); return s(u && u.name) || me(); }
function preview(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function boss(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var u = user(), r = low(u && u.role); return r === 'admin' || /office/.test(r); }
function lsList(k){ try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return arr(v); } catch (e) { return []; } }
function queue(){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all); } catch (e) { return []; } }
function recs(){ return W._gcApprShared && W._gcApprShared.away ? W._gcApprShared.away() : { a: {}, d: {} }; }
/* what the card says now ('' = cannot tell: then it is the same) */
function sigOf(k, o){
  var m = /^(ap2|sub|exp|inv|eq):(.+)$/.exec(k), x = null;
  if (m) {
    var id = m[2], f = function(ks){ return function(y){ return ks.some(function(z){ return s(y[z]).replace(/^(invId|expId):/, '') === id; }); }; };
    if (m[1] === 'ap2') x = queue().filter(f(['id']))[0]; else if (m[1] === 'sub') x = lsList('gc_sub_approvals').filter(f(['invId', 'id']))[0]; else if (m[1] === 'exp') x = lsList('gc_expense_approvals').filter(f(['expId', 'id']))[0];
    else if (m[1] === 'inv') x = arr(crm().invoices).filter(f(['id']))[0]; else x = lsList('gc_email_queue').filter(f(['id']))[0];
    return x ? C.sigRec(m[1], x) : '';
  }
  if (/^td:hot1:asg:/.test(k)) return '';
  if (o && o.asig) return 'a' + C.hash(o.asig);
  if (/^td:/.test(k)) { try { var tk = k.slice(3), it = arr(W._gcTD2 && W._gcTD2.__lastItems).filter(function(y){ return s(y.key) === tk; })[0]; if (it) return C.sigText(s(it.title) + ' ' + s(it.sub)); } catch (e) {} return ''; }
  return o && o.src && o.title ? C.sigText(o.title) : '';
}
var BUSY = {};   /* a ✅ queue card on its way to the server */
function none(o){ for (var k in o) return false; return true; }
function hidden(key, o){
  var R = recs(); if (none(R.d) && none(R.a) && none(BUSY)) return false;   /* nothing cleared or deleted: no work per card */
  var k = C.norm(key); if (!k) return false; if (BUSY[k]) return true;
  var d = R.d[k], a = preview() ? null : R.a[k];
  if (!d && !(a && +a.until > Date.now())) return false;
  var sg = sigOf(k, o);
  return !!(d && C.same(d.sig, sg)) || !!(a && +a.until > Date.now() && C.same(a.sig, sg));
}
/* changes when a card is cleared, deleted, put back, or comes back by itself: the lists redraw */
function ver(){ var R = recs(), now = Date.now(), n = 0, p = [Object.keys(BUSY).join(',')]; Object.keys(R.a).forEach(function(k){ if (+R.a[k].until > now) p.push(k); }); Object.keys(R.d).forEach(function(k){ n++; p.push(s(R.d[k].at)); }); return p.join('|') + '|' + n; }
function paint(){
  try { if (W._gcApprCount && W._gcApprCount.bump) W._gcApprCount.bump(); else if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) { warn(e); }
  try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) { warn(e); }
  try { if (W._gcApprPhoneSec) W._gcApprPhoneSec.refresh(true); } catch (e) { warn(e); }
  try { W.dispatchEvent(new Event('gc-approvals-changed')); } catch (e) {}
}
/* ── the days a card can't miss (7 AM of that day) ── */
function at7(t){ var d = new Date(t); d.setHours(7, 0, 0, 0); return d.getTime(); }
function ymd7(y){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(y)); return m ? new Date(+m[1], +m[2] - 1, +m[3], 7).getTime() : 0; }
function days(r){
  var out = [], now = Date.now(), t = s(r.title) + ' ' + s(r.kindL) + ' ' + s(r.kind).replace(/_/g, ' ');
  if (/emergenc|urgent|\basap\b/i.test(t)) out.push(at7(now + 864e5));
  if (r.src === 'sub' || /\bsub (?:bill|invoice)/i.test(t)) { var c = {}; try { c = JSON.parse(localStorage.getItem('gc_checkrun_settings') || '{}') || {}; } catch (e) {} var cd = c.cutoffDay != null ? +c.cutoffDay : 3; [0, 1].forEach(function(i){ var d = new Date(now + i * 864e5); if (d.getDay() === cd) out.push(at7(d)); }); }
  if (r.src === 'pay' || /payroll/i.test(t)) { try { var p = W._gcPayApprove(); out.push(ymd7(p.approveDay), ymd7(p.payday)); } catch (e) {} }
  return out.filter(function(d){ return d > now || new Date(d).toDateString() === new Date(now).toDateString(); });
}
/* ── who may ── */
function canClear(r){ return !!r && !!me() && !preview(); }
function canDel(r){ return canClear(r) && !!(r.approve || r.mine || r.coiDeny); }
/* ── the answers ── */
function keysOf(r){ var l = [C.norm(r.key)], d = C.norm(r.drop); if (d && d !== l[0]) l.push(d); return l; }
function clean(t){ return s(t).replace(/\s*[-–—·(]*\s*\$\s?[\d,]+(?:\.\d+)?\)?/g, '').slice(0, 160); }   /* no amount in the shared list */
function clear(rows){
  var now = Date.now(), iso = new Date(now).toISOString(), out = [], tm = [], done = [];
  arr(rows).filter(canClear).forEach(function(r){ var u = C.backAt(now, days(r)); tm.push(u); done.push(r); keysOf(r).forEach(function(k){ out.push({ id: 'ax:' + me() + ':' + k, key: k, at: iso, until: u, sig: sigOf(k, k === C.norm(r.key) ? r : null), st: 'clr' }); }); });
  if (!out.length) return; W._gcApprShared.awayPut(out); paint();
  var t0 = Math.min.apply(null, tm), t1 = Math.max.apply(null, tm);
  toast((done.length > 1 ? done.length + ' cleared. ' : 'Cleared. ') + (t1 - t0 > 6e4 ? 'The first is b' + C.backSay(t0, now).slice(1) : C.backSay(t0, now)), function(){ W._gcApprShared.awayPut(out.map(function(x){ return { id: x.id, key: x.key, at: iso, until: 0, st: '' }; })); paint(); });
}
function hist(r, dec, local){ try { if (W._gcApprHist && W._gcApprHist.log) W._gcApprHist.log({ key: C.norm(r.key), src: s(r.src), kind: s(r.kindL || r.kind), title: s(r.title), job: s(r.job), pid: s(r.pid), decision: dec }, { local: !!local }); } catch (e) { warn(e); } }
function srv(id, op){ return Promise.resolve(W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'approval', op: op, id: id }) })).then(function(r){ return r.json().catch(function(){ return {}; }); }).then(function(j){ if (j && j.item && W._gcApprTake) W._gcApprTake(j.item); return j || {}; }, function(){ return { ok: false, error: 'no answer from the server' }; }); }
function del(rows){
  rows = arr(rows).filter(canDel); if (!rows.length) return Promise.resolve();
  var iso = new Date().toISOString(), out = [], q = [], put = [];
  rows.forEach(function(r){
    var k = C.norm(r.key); delete ASK[k];
    if (/^ap2:/.test(k)) { q.push(r); BUSY[k] = 1; }
    keysOf(r).forEach(function(x, i){ if (/^ap2:/.test(x)) return; out.push({ id: 'dx:' + x, key: x, of: i ? k : '', sig: sigOf(x, i ? null : r), title: clean(r.title), kind: s(r.kindL || r.kind).slice(0, 60), job: s(r.job).slice(0, 100), pid: s(r.pid), pm: s(r.pm).slice(0, 60), by: myName(), email: me(), at: iso, st: 'del' }); });
    if (!/^ap2:/.test(k)) hist(r, 'removed');
  });
  if (out.length) W._gcApprShared.awayPut(out);
  paint();
  var bad = '';
  return q.reduce(function(p, r){ return p.then(function(){ return srv(s(r.key).replace(/^ap2:/, '').replace(/#\d+$/, ''), 'delete'); }).then(function(j){ delete BUSY[C.norm(r.key)]; if (j.ok) put.push(r); else bad = s(j.error) || 'not saved'; }); }, Promise.resolve()).then(function(){
    var n = rows.length - q.length + put.length; if (q.length) paint();
    if (bad) toast('Not deleted: ' + bad.slice(0, 120));
    if (n) toast((n > 1 ? n + ' deleted' : 'Deleted') + ' for the whole team. Nothing was decided or sent.', function(){ out.forEach(function(x){ if (!x.of) back(x.key, true); }); put.forEach(function(r){ back(r.key, true); }); });
  });
}
function back(key, quiet){
  var k = C.norm(key), R = recs(), d = R.d[k], m = /^ap2:(.+)$/.exec(k);
  if (m) return srv(m[1], 'putback').then(function(j){ paint(); if (!j.ok) toast('Not put back: ' + s(j.error).slice(0, 120)); else if (!quiet) toast('It is back on the list.'); });
  if (!d) return Promise.resolve();
  var iso = new Date().toISOString(), l = Object.keys(R.d).filter(function(x){ return x === k || R.d[x].of === k; }).map(function(x){ return Object.assign({}, R.d[x], { st: '', backBy: myName(), backAt: iso }); });
  hist({ key: k, kindL: d.kind, title: d.title, job: d.job, pid: d.pid }, 'putback');
  W._gcApprShared.awayPut(l); paint(); if (!quiet) toast('It is back on the list.'); return Promise.resolve();
}
/* ── the line at the bottom: what happened, with Undo ── */
function toast(t, undo){
  var h = D.getElementById('gc-aw-toasts'); css();
  if (!h) { h = D.createElement('div'); h.id = 'gc-aw-toasts'; h.setAttribute('data-gc-keep', '1'); h.setAttribute('role', 'status'); h.setAttribute('aria-live', 'polite'); D.body.appendChild(h); }
  while (h.children.length > 1) h.firstChild.remove();
  var e = D.createElement('div'); e.className = 'gc-aw-toast'; var sp = D.createElement('span'); sp.textContent = t; e.appendChild(sp);
  if (undo) { var b = D.createElement('button'); b.type = 'button'; b.textContent = 'Undo'; b.setAttribute('data-aw-undo', '1'); b.onclick = function(ev){ ev.stopPropagation(); e.remove(); try { undo(); } catch (x) { warn(x); } }; e.appendChild(b); }
  h.appendChild(e); ST.call(W, function(){ e.remove(); }, undo ? 10000 : 5000);
}
/* ── the buttons ── */
var REG = {}, OPN = {}, GRP = {}, ASK = {}, MORE = {};
var ASKT = 'Delete without deciding? It stays on the job, nothing is paid or sent.';
function reg(r){ var k = s(r.key); REG[k] = r; return k; }
function btn(a, k, l, c){ return '<button type="button" class="' + c + '" data-aw="' + a + '" data-aw-k="' + esc(k) + '">' + l + '</button>'; }
function askHtml(k, cls, g){ return '<div class="gc-aw-ask"><b>' + (g ? 'Delete these ' + g + ' without deciding? They stay on their jobs, nothing is paid or sent.' : ASKT) + '</b><span>' + btn(g ? 'gyes' : 'yes', k, g ? 'Delete all' : 'Delete', cls + ' gc-aw-del') + btn(g ? 'gno' : 'no', k, 'Cancel', cls) + '</span></div>'; }
/* after the deciding button and Open: Clear, Delete */
function pair(r, cls){ var k = reg(r); return (canClear(r) ? btn('clear', k, 'Clear', cls + ' gc-aw-clr') : '') + (canDel(r) ? btn('del', k, 'Delete', cls + ' gc-aw-del') : ''); }
function asking(r){ return !!ASK[C.norm(r.key)]; }
function groupHtml(id, rows, cls){
  rows = arr(rows).filter(function(r){ return r && canClear(r); }); if (rows.length < 3) { delete GRP[id]; return ''; }
  var dl = rows.filter(canDel); GRP[id] = { all: rows, del: dl }; css();
  if (ASK['g:' + id]) return askHtml(id, cls, dl.length);
  return '<span class="gc-aw-g">' + btn('gclear', id, 'Clear all', cls + ' gc-aw-clr') + (dl.length > 2 ? btn('gdel', id, 'Delete all', cls + ' gc-aw-del') : '') + '</span>';
}
function act(b){
  var a = b.getAttribute('data-aw'), k = b.getAttribute('data-aw-k'), r = REG[k], g = GRP[k];
  if (g && /^g/.test(a)) g = { all: g.all.map(full), del: g.del.map(full) };
  if (a === 'popen') { if (OPN[k]) OPN[k](b); return; }
  if (a === 'clear' && r) return clear([r]);
  if (a === 'del' && r) { if (C.money(r)) { ASK[C.norm(k)] = 1; return paint(); } return del([r]); }
  if (a === 'yes' && r) return del([r]);
  if (a === 'no') { delete ASK[C.norm(k)]; return paint(); }
  if (a === 'gclear' && g) return clear(g.all);
  if (a === 'gdel' && g) { if (g.del.some(C.money)) { ASK['g:' + k] = 1; return paint(); } return del(g.del); }
  if (a === 'gyes' && g) { delete ASK['g:' + k]; return del(g.del); }
  if (a === 'gno') { delete ASK['g:' + k]; return paint(); }
  if (a === 'back') return back(k);
}
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('[data-aw]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); try { act(b); } catch (e) { warn(e); } }, true);
D.addEventListener('toggle', function(ev){ var t = ev.target; if (!t || !t.getAttribute) return; if (t.hasAttribute('data-aw-more')) { if (t.open) MORE[t.getAttribute('data-aw-more')] = 1; else delete MORE[t.getAttribute('data-aw-more')]; } else if (t.hasAttribute('data-aw-dl')) DLO = t.open; }, true);
/* ── Deleted (n), closed, at the bottom ── */
var DLO = false;
function deleted(){
  var R = recs(), nm = low(myName()), e = me(), b = boss(), out = [], cut = Date.now() - 60 * 864e5;
  Object.keys(R.d).forEach(function(k){ var x = R.d[k]; if (!x.of) out.push({ key: k, title: x.title, kind: x.kind, job: x.job, pm: x.pm, by: x.by, email: x.email, at: x.at }); });
  queue().forEach(function(x){ if (x.status !== 'removed') return; var d = x.removed || {}; out.push({ key: 'ap2:' + s(x.id), title: s(x.title || x.subject), kind: s(x.kind).replace(/_/g, ' '), job: s(x.jobName), pm: s(x.pm), by: s(d.by), email: s(d.email), at: s(d.at) }); });
  return out.filter(function(x){ return (Date.parse(x.at) || 0) > cut && (b || low(x.email) === e || (nm && low(x.pm) === nm)); }).sort(function(p, q){ return s(p.at) < s(q.at) ? 1 : -1; });
}
function when(t){ try { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function deletedHtml(cls){
  if (preview()) return ''; var l = deleted(); if (!l.length) return ''; css();
  return '<details class="gc-aw-dl" data-aw-dl="1"' + (DLO ? ' open' : '') + '><summary>Deleted (' + l.length + ')</summary><p>Off the list for the whole team. Nothing was decided or sent.</p>' + l.slice(0, 60).map(function(x){
    return '<div class="gc-aw-dr"><div><b>' + esc(x.title || x.kind) + '</b><span>' + esc([x.job, 'deleted by ' + (x.by || 'someone') + ', ' + when(x.at)].filter(Boolean).join(' · ')) + '</span></div>' + btn('back', x.key, 'Put it back', cls || 'gc-aw-b') + '</div>'; }).join('') + '</details>';
}
/* ── the phone card: the same three words under the card's own deciding buttons ── */
/* lite: only what the words of a whole section need; the tap itself takes the full row (full below) */
function full(r){ return r && r.lite ? phoneRow(r.lite[0], r.lite[1], r.lite[2]) : r; }
function phoneRow(id, e, c, lite){
  var r = null; if (!lite) try { r = W._gcAPX && W._gcAPX.row ? W._gcAPX.row(id, e) : null; } catch (x) { warn(x); }
  if (r) return e ? Object.assign({}, r, { mine: true }) : r;
  var m = /^(ap2|sub|inv|exp|eq):/.exec(s(id)); return { key: m || /^td:/.test(s(id)) ? s(id) : 'td:' + s(id), title: s((e && e.title) || (c && c.title)), src: m ? { ap2: 'queue' }[m[1]] || m[1] : 'other', kind: s(c && c.kind), pid: s(c && c.pid), pm: s(c && c.pm), mine: !!e, act: e && e.act, lite: lite ? [id, e, c] : null };
}
function phoneBar(box, id, e, c){
  if (box.querySelector('[data-gcpc]')) { var b0 = box.querySelector(':scope > .gc-aw-bar'); if (b0) b0.remove(); return; }   /* a marketing post's own card has the words on its row (below) */
  var r = phoneRow(id, e, c), o = null; try { o = W._gcAPX && W._gcAPX.openOf ? W._gcAPX.openOf(r) : null; } catch (x) { warn(x); }
  var own = box.querySelector('button[data-i]'), lb = own && /^[^A-Za-z]*(open|see|view)\b/i.test(s(own.textContent)); css();
  if (lb) { own.style.display = 'none'; o = { f: function(){ own.click(); } }; }   /* its own "Open": the same button, once */
  var h = asking(r) ? (reg(r), askHtml(s(r.key), 'gc-aw-b')) : (o ? btn('popen', reg(r), 'Open', 'gc-aw-b') : '') + pair(r, 'gc-aw-b');
  var bar = box.querySelector(':scope > .gc-aw-bar'); if (!bar) { bar = D.createElement('div'); bar.className = 'gc-aw-bar'; box.appendChild(bar); }
  if (bar.__h !== h) { bar.__h = h; bar.innerHTML = h; }
  if (o) OPN[s(r.key)] = o.f;
}
/* the computer's older "My Approvals" pop-up: the same words on its cards; what is cleared or deleted is not there */
function popup(card){
  arr([].slice.call(card.querySelectorAll('[data-sub],[data-inv],[data-email],._ap2Card,[data-gc-appr-other]'))).forEach(function(c){
    var id = c.hasAttribute('data-sub') ? 'sub:' + c.getAttribute('data-sub') : c.hasAttribute('data-inv') ? 'inv:' + c.getAttribute('data-inv') : c.hasAttribute('data-email') ? 'eq:' + c.getAttribute('data-email') : c.hasAttribute('data-gc-appr-other') ? c.getAttribute('data-gc-appr-other') : 'ap2:' + c.getAttribute('data-id');
    var h = hidden(id); if ((c.style.display === 'none') !== h) c.style.display = h ? 'none' : ''; if (h) return;
    if (c.hasAttribute('data-gc-appr-other')) { c.style.flexWrap = 'wrap'; }
    phoneBar(c, id, { id: id });
  });
}
/* the marketing post card (patch MKTEITHER): Clear · Delete next to its Approve; the card itself is the open post */
D.addEventListener('DOMContentLoaded', function(){ var P = W._gcPostCard; if (!P || !P.more || !P.more.push) return; P.more.push(function(x){ if (!x || x.status !== 'waiting' || !P.may()) return ''; return pair(phoneRow('ap2:' + s(x.id), { title: x.title }, { kind: x.kind }), 'gcpc-x'); }); });
function css(){
  if (D.getElementById('gc-aw-css')) return; var t = D.createElement('style'); t.id = 'gc-aw-css';
  t.textContent = '.gc-aw-b{flex:1 1 0;min-height:44px;padding:0 12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#1f2937;font:700 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer}'
    + '.apx-b.gc-aw-opn,.apx-b.gc-aw-clr{color:#1f2937}.gc-aw-b.gc-aw-del,.apx-b.gc-aw-del{color:#b91c1c;border-color:#fca5a5;background:#fff}'
    + '.gc-aw-bar{display:flex;gap:8px;margin:-2px 0 12px;padding:0 2px}.gc-aw-bar:empty{display:none}'
    + '.gc-aw-ask{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;border:1px solid #fca5a5;border-radius:10px;background:#fff5f5;font:14px/1.4 Inter,-apple-system,Arial,sans-serif}.gc-aw-ask b,.slim-g>summary .gc-aw-ask b{flex:1 1 240px;color:#7f1d1d;font-weight:700;background:none;padding:0;font-size:14px}.gc-aw-ask span{display:flex;gap:8px}.gc-aw-ask .gc-aw-del{background:#b91c1c;border-color:#b91c1c;color:#fff}.gc-aw-ask .gc-aw-b{flex:0 0 auto}'
    + '.gc-aw-g{margin-left:auto;display:flex;gap:6px}.slim-g>summary .gc-aw-g .apx-b{min-height:34px;padding:5px 10px;font-size:12.5px}.gc-aw-gb{display:flex;gap:8px;margin:0 0 8px}.gc-aw-gb .gc-aw-g{margin:0;flex:1;gap:8px}'
    + '.gc-aw-more{display:inline-block}.gc-aw-more[open]{flex:1 1 100%}.gc-aw-more>summary{list-style:none;display:inline-flex;align-items:center;color:#374151}.gc-aw-more>summary::-webkit-details-marker{display:none}.gc-aw-more>div{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}'
    + '.apx-row .apdt-t[aria-expanded="false"]{display:none}'
    + '.gc-aw-dl{margin:14px 0;border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#1f2937;font:14px/1.4 Inter,-apple-system,Arial,sans-serif}.gc-aw-dl>summary{cursor:pointer;padding:12px 14px;font-weight:700}.gc-aw-dl>p{margin:0 14px 8px;font-size:13px;color:#475569}'
    + '.gc-aw-dr{display:flex;gap:10px;align-items:center;padding:10px 14px;border-top:1px solid #e2e8f0}.gc-aw-dr>div{flex:1;min-width:0}.gc-aw-dr b,.gc-aw-dr span{display:block;overflow-wrap:anywhere}.gc-aw-dr span{font-size:12.5px;color:#475569}.gc-aw-dr button{flex:none}'
    + '#gc-aw-toasts{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;display:flex;flex-direction:column;gap:6px;width:max-content;max-width:94vw}html.gc-pu-app #gc-aw-toasts{bottom:calc(92px + env(safe-area-inset-bottom))}'
    + '.gc-aw-toast{display:flex;gap:12px;align-items:center;background:#1f2937;color:#fff;border-radius:12px;padding:10px 14px;box-shadow:0 8px 24px rgba(0,0,0,.28);font:600 14px/1.35 Inter,-apple-system,Arial,sans-serif}.gc-aw-toast button{border:0;border-radius:8px;background:#fff;color:#1f2937;min-height:36px;padding:0 14px;font:700 14px Inter,-apple-system,Arial,sans-serif;cursor:pointer}';
  (D.head || D.documentElement).appendChild(t);
}
W._gcApprClear = { hidden: hidden, ver: ver, clear: clear, del: del, back: back, deleted: deleted, deletedHtml: deletedHtml, pair: pair, asking: asking, askHtml: function(r, cls){ css(); return askHtml(reg(r), cls); }, groupHtml: groupHtml, phoneBar: phoneBar, popup: popup, row: phoneRow, css: css, more: function(k){ return !!MORE[k]; }, canDel: canDel, canClear: canClear,
  state: function(){ var R = recs(); return { cleared: Object.keys(R.a), deleted: Object.keys(R.d), list: deleted() }; } };
try { console.log('[GC] ✅ Approvals: Open · Clear · Delete (patch APPRCLEAR3): _gcApprClear.state()'); } catch (e) {}
})();
