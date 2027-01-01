#!/usr/bin/env python3
"""patch MKTMEET — the marketing meeting on the 1st and the 15th of every month (owner 12/28: "The first and 15th we will have auto marketing
meetings in our schedule this coming year if it falls on weekend go to following Monday" · "We are doing the meeting for Jan 1 right now so
ignore that one. Mark the rest on schedule. Always do after holidays or weekends").
Run from the repo root: python3 tools/patch_MKTMEET.py   (a second run says "already patched"). It puts
  · netlify/functions/_lib/mktmeet-core.js (the date rule) word for word, and the page block below, at the end of index.html;
  · one line each in the Dashboard schedule card (its old source tools/dashsched.js is behind the page already and stays), the Team schedule of Marketing, the
    📅 My schedule sheet of the simple phone Home and the Field alerts list. The Content calendar's line is in post-cal.js (edited there). The server side is in netlify/functions/_lib/mktmeet.js (edited there, not by this script)."""
import io, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
def rd(p): return io.open(p, encoding='utf-8', newline='').read()
def wr(p, t):
    with io.open(p, 'w', encoding='utf-8', newline='') as f: f.write(t)
CORE = rd('netlify/functions/_lib/mktmeet-core.js').strip() + '\n'
JS = r'''/* __GC_PATCH_MKTMEET__ — 📣 THE MARKETING MEETING: 1st and 15th of every month, a weekend or a holiday = the next work day (owner 12/28).
   The rows are worked out from the rule (window._gcMktMeetCore) and never saved in the schedule, so nobody can have one twice. What an Admin
   changed (time, a moved or cancelled one, who else, a holiday the company works) and the notes are kept by netlify/functions/soc.js op
   "mktmeet". Who: the Marketing Manager (both kinds of sign-in) and Admins; others only when an Admin ticked them. By role, never by name.
   No timer that calls the cloud: read once when the app is opened, again when a person is using it and it is older than 15 minutes.
   Console: _gcMktMeet.state() · _gcMktMeet.open('MKTMEET_2027-01-15') */
(function(W, D){
'use strict';
if (W.__GC_PATCH_MKTMEET__) return; W.__GC_PATCH_MKTMEET__ = true;
var K = W._gcMktMeetCore; if (!K || !W._gcTaxCal) return; K.use(W._gcTaxCal.holidays);
var TITLE = K.TITLE, PRE = K.PRE, COL = '#be185d', BG = '#fdf2f8', LS = 'gc_mktmeet_c', LSN = 'gc_mktmeet_n:', later = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(t){ return String(t == null ? '' : t).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC MKTMEET]', e && e.message || e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function today(){ return K.central(Date.now()).ymd; }

/* ── who is looking ── */
function isMM(){ try { return !!(W._gcIsMM && W._gcIsMM()); } catch (e) { return false; } }
function viewAs(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function me(){
  if (isMM()) { var n = ''; try { n = s(W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {} return { seat: 'mkt', email: low(n), name: '' }; }
  if (viewAs()) { var P = null; try { P = W._gcVAS.person(); } catch (e) {} return { seat: P ? K.seat(P.role) : '', email: low(P && P.email), name: s(P && P.name), vas: true }; }
  var m = W._gcMeNow; if (!m) return { seat: '', email: '', name: '' };
  var r = ''; try { r = s(typeof W._gcRoleOf === 'function' ? W._gcRoleOf(m) : m.role); } catch (e) {} 
  return { seat: K.seat(r || m.role), email: low(m.email), name: s(m.name) };
}
var S = { j: null, who: '', at: 0, tryAt: 0, tries: 0, busy: false, ver: 1, act: 0 };
function sigOf(j){ return j ? JSON.stringify([j.member, j.cfg]) : ''; }
function load(m){
  if (S.who === m.email) return; S.who = m.email; S.j = null; S.at = 0; S.tries = 0; S.ver++;
  try { var c = JSON.parse(localStorage.getItem(LS) || 'null'); if (c && c.me === m.email && c.j) S.j = c.j; } catch (e) {}
}
function keep(j){ var was = sigOf(S.j); S.j = j; S.at = Date.now(); S.tries = 0; try { localStorage.setItem(LS, JSON.stringify({ me: S.who, j: j })); } catch (e) {} if (sigOf(j) !== was) { S.ver++; repaint(); } }
function api(body){
  return W.fetch('/.netlify/functions/soc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ op: 'mktmeet' }, body)) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { error: 'No connection right now.' }; });
}
/* asked for by what is being drawn; roles that never have the meeting do not ask at all */
function ask(m){
  if (!m.seat || m.vas || !m.email || S.busy) return;
  var now = Date.now(); if (S.at && !(now - S.at > 9e5 && now - S.act < 6e4) || S.tries && now - S.tryAt < (S.tries > 3 ? 9e5 : 6e4)) return;   /* no answer 4 times: again after 15 minutes, never given up */
  S.busy = true; S.tryAt = now; S.tries++;
  api({ act: 'get' }).then(function(j){ S.busy = false; if (S.who === m.email && j && j.ok) keep(j); }, function(){ S.busy = false; });
}
['pointerdown', 'keydown'].forEach(function(t){ W.addEventListener(t, function(){ S.act = Date.now(); }, { capture: true, passive: true }); });
function cfg(){ return (S.j && S.j.cfg) || null; }
function member(){ var m = me(); if (!m.seat) return false; if (m.vas) return m.seat !== 'ok' || arr((cfg() || {}).people).indexOf(m.email) >= 0; load(m); ask(m); return m.seat !== 'ok' || !!(S.j && S.j.member); }
function admin(){ var m = me(); return m.seat === 'admin' && !m.vas; }
/* is this person (by the name the schedule uses) in the meeting? */
/* another person: their own role (_gcRoleOf answers for the one who is signed in: an Admin would make everybody an Admin) */
function has(name){
  var m = me(), n = low(name); if (!n) return false; if (m.name && low(m.name) === n) return member();
  if (isMM()) return true;
  return arr(crm().users).some(function(u){ return u && low(u.name) === n && K.isIn(cfg(), u, u.role); });
}

/* ── the rows ── */
var MEM = { k: '', L: [] };
function all(){ var t = today(), k = S.ver + '|' + t; if (MEM.k !== k) MEM = { k: k, L: K.list(cfg(), K.addDays(t, -400), (+t.slice(0, 4) + 1) + '-12-31') }; return MEM.L; }
function between(a, b){ return member() ? all().filter(function(x){ return x.date >= a && x.date <= b; }) : []; }
function byId(id){ return K.item(cfg(), s(id).replace(PRE, '')); }
function len(m){ return m % 60 ? m < 60 ? m + ' minutes' : (m / 60).toFixed(1).replace('.0', '') + ' hours' : m === 60 ? '1 hour' : m / 60 + ' hours'; }
function deskRow(x, who){ return { id: x.id, key: '', _gcDerived: true, _gcKind: 'mktmeet', title: TITLE, date: x.date, time: K.clock(x.time), endTime: K.clock(K.endTime(x)), type: 'meeting', scope: 'company', status: 'scheduled', assignee: who || 'Marketing and Admins', by: 'Marketing meetings', vendor: '', pid: '', leadId: '', bidJobId: '', link: '', address: '', notes: x.why, _gcColor: COL, _gcBg: BG }; }
function listRow(x){ return { id: x.id, virtual: true, mkm: true, bidKind: '', leadId: '', pid: '', title: TITLE, date: x.date, time: K.clock(x.time), time24: x.time, address: '', type: 'meeting', apptKind: '', assignee: '', scope: 'company', source: 'Marketing meetings' }; }

/* the Schedule page: 👤 My Schedule of someone who has it, and once on 👁 Everything */
function showTab(U, who){ return U === 'all' ? member() : U === 'mine' && member() && has(who); }
(function hookSched(){
  var P = W._gcPrebidSched; if (!P || P.__mkm) return; P.__mkm = true;
  var ver = P.ver, mix = P.mix, extra = P.extra, cell = P.cell, click = P.rowClick, years = P.years;
  P.ver = function(l){ var v = ver.apply(P, arguments); try { return v + '|m' + (member() ? S.ver + today() : 0); } catch (e) { return v; } };
  P.mix = function(l, U, who){ var out = mix.apply(P, arguments); try { if (showTab(U, who)) out = arr(out).concat(all().map(function(x){ return deskRow(x, U === 'mine' ? s(who) : ''); })); } catch (e) { warn(e); } return out; };
  P.extra = function(U, who, l, pidF){ var n = extra.apply(P, arguments); try { var pf = arr(W._gcSchedPersonFilter); if (!pidF && !W._gcSchedJobFilter && (!pf.length || U === 'mine' && pf.indexOf(who) > -1) && showTab(U, who)) n += all().length; } catch (e) {} return n; };
  P.years = function(){ var y = years.apply(P, arguments); try { if (member()) { var a = +today().slice(0, 4); [Math.max(2027, a), a + 1].forEach(function(n){ if (y.indexOf(n) < 0) y.push(n); }); } } catch (e) {} return y; };
  P.cell = function(e, r){
    if (!r || r._gcKind !== 'mktmeet') return cell.apply(P, arguments);
    return e.jsxs('span', { 'data-gc-mkm': r.id, style: { cursor: 'pointer' }, children: [e.jsx('b', { role: 'link', style: { textDecoration: 'underline', textDecorationStyle: 'dotted' }, children: '📣 ' + r.title }, 't'), r.notes ? e.jsx('span', { style: { display: 'block', fontSize: 11, color: '#6b7280', marginTop: 2 }, children: r.notes }, 'w') : null] });
  };
  P.rowClick = function(r){ if (!r || r._gcKind !== 'mktmeet') return click.apply(P, arguments); return function(ev){ try { if (ev.target.closest('button,a,input,select,[data-gc-mkm]')) return; } catch (e) {} open(r.id); }; };
})();
/* the phone's My schedule and Home, the Dashboard card, the Desk: they all read this one list */
(function hookList(){
  var B = W._gcBidDates; if (!B || B.__mkm) return; B.__mkm = true; var f = B.list;
  B.list = function(o){ var out = f.apply(B, arguments); try { o = o || {}; if (o.all ? member() : member() && has(o.name)) out = arr(out).concat(between(s(o.from) || '0000', s(o.to) || '9999').map(listRow)); } catch (e) { warn(e); } return out; };
})();
/* the bell: the one app notice the budget meeting also has; one line per meeting, from the day before until it starts, 7 AM to 6 PM */
function notice(){ if (!member()) return null; var now = Date.now(), t = K.central(now), x = K.next(cfg(), now); if (!x || t.hm < '07:00' || t.hm >= '18:00' || K.startMs(x) <= now || t.ymd < K.addDays(x.date, -1)) return null; return { n: 1, label: '📣 Marketing meeting: ' + nice(x.date) + ' at ' + K.clock(x.time), sub: 'On your schedule', act: 'mktmeet', id: x.id, color: COL, run: function(){ open(x.id); } }; }
(function hookBell(){ var o = W._gcFieldAlerts; if (typeof o !== 'function' || o.__mkm) return; var w = function(){ var a = []; try { a = o.apply(this, arguments) || []; } catch (e) { a = []; } try { var n = notice(); if (n) a.push(n); } catch (e) { warn(e); } return a; }; Object.keys(o).forEach(function(k){ w[k] = o[k]; }); w.__mkm = true; W._gcFieldAlerts = w; })();
function nice(d){ return K.long(d).replace(/^(...)[a-z]+, (...)[a-z]*/, '$1, $2'); }

/* Marketing: the next meeting on its first screen, and the switch in Marketing settings */
var CARD = 'display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;border-left:4px solid ' + COL;
function homeCard(){ var x = member() && K.next(cfg(), Date.now()); return !x ? '' : '<div class="gmt-card" data-gc-mkm-home style="' + CARD + '"><div><b style="font-size:15px">📣 Next marketing meeting</b><div>' + esc(K.long(x.date) + ' at ' + K.clock(x.time)) + '</div></div><button type="button" class="gmt-btn" data-gc-mkm="' + x.id + '">Open</button></div>'; }
function setCard(){ if (!admin() || !member()) return ''; var c = K.norm(cfg()), r = c.rules[c.rules.length - 1]; return '<div class="gmt-card" data-gc-mkm-set style="' + CARD + '"><div><b style="font-size:15px">📣 Marketing meetings</b><div>The 1st and 15th at ' + esc(K.clock(r.time)) + ', ' + esc(len(r.mins)) + '. A weekend or a holiday moves it to the next work day.</div></div><button type="button" class="gmt-btn" data-gc-mkm-rule>Change</button></div>'; }
function hookMkt(n){
  var X = W._gcMktExt;
  if (X && X.VIEWS) [['home', homeCard], ['mktsettings', setCard]].forEach(function(p){ var f = X.VIEWS[p[0]]; if (typeof f !== 'function' || f.__mkm) return;
    var g = function(){ var h = f.apply(this, arguments), c = ''; try { c = p[1](); } catch (e) { warn(e); } if (typeof h !== 'string') return h;
      h = h.replace(/<!--mkm-->[\s\S]*?<!--\/mkm-->/g, ''); if (!c) return h; c = '<!--mkm-->' + c + '<!--/mkm-->';
      var i = p[0] === 'home' && W.innerWidth > 799 ? h.indexOf('<!--/mko-->') : -1;   /* on a computer it stays under the accounts and messages panels; on the phone it is the first thing */
      return i >= 0 ? h.slice(0, i + 11) + c + h.slice(i + 11) : c + h; };
    Object.keys(f).forEach(function(k){ g[k] = f[k]; }); g.__mkm = true; X.VIEWS[p[0]] = g; });
  if (n < 8) later(function(){ hookMkt(n + 1); }, 1500);   /* on this page only: other parts of Marketing arrive a little later */
}
hookMkt(0);

/* ── draw again what is open ── */
var RP = 0;
function repaint(){
  if (RP) return; RP = later(function(){ RP = 0;
    try { var X = W._gcMktExt; if (X && X.UI && X.UI.root && X.UI.root.isConnected && !X.UI.editing) X.draw(); } catch (e) {}
    try { if (W._gcMktPhone && W._gcMktPhone.meet) W._gcMktPhone.meet(); } catch (e) {}
    try { if (W._gcDashSched && D.getElementById('gc-dsched')) W._gcDashSched.apply(); } catch (e) {}
    try { if (W._gcField && W._gcField.render && D.getElementById('_gcJobPick')) W._gcField.render(); } catch (e) {}
    try { var a = D.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('#gc-mkm'); if (!typing && localStorage.getItem('grayco_view') === 'schedule' && typeof W._gcSetMeUser === 'function') W._gcSetMeUser(function(u){ return u ? Object.assign({}, u) : u; }); } catch (e) {}
    try { if (UI.id && UI.box) { var y = byId(UI.id); if (y) head(); } } catch (e) {}
  }, 30);
}

/* ══════════════ the meeting, opened ══════════════ */
var UI = { box: null, id: '', d: null, view: 'main', dirty: false, saving: false };
var CSS = '#gc-mkm{position:fixed;inset:0;z-index:2147482000;background:rgba(17,24,39,.55);display:flex;align-items:flex-start;justify-content:center;padding:28px 12px;overflow:auto;font-family:Inter,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;-webkit-overflow-scrolling:touch}' +
  '#gc-mkm .p{background:#fff;border-radius:16px;width:100%;max-width:640px;box-shadow:0 20px 60px rgba(0,0,0,.3);overflow:hidden}' +
  '#gc-mkm .h{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:18px 20px 14px;border-bottom:1px solid #f3e8ee;border-top:5px solid ' + COL + '}#gc-mkm .h h2{margin:0;font-size:20px;line-height:1.25}#gc-mkm .h .w{font-size:16px;font-weight:600;margin-top:4px}#gc-mkm .h .y{font-size:13.5px;color:#6b7280;margin-top:3px}' +
  '#gc-mkm .x{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid #e5e7eb;background:#fff;font-size:18px;cursor:pointer;color:#374151}' +
  '#gc-mkm .b{padding:6px 20px 20px}#gc-mkm h3{font-size:15px;margin:18px 0 6px}#gc-mkm h3 small{font-weight:500;color:#6b7280}' +
  '#gc-mkm .a{display:flex;gap:12px;align-items:baseline;padding:9px 0;border-bottom:1px solid #f1f5f9}#gc-mkm .a i{font-style:normal;font-weight:800;font-size:18px;min-width:34px;text-align:right;color:' + COL + '}#gc-mkm .a b{font-weight:600}#gc-mkm .a small{display:block;color:#4b5563;font-size:13.5px;margin-top:1px}' +
  '#gc-mkm .q{background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:6px 0;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px}#gc-mkm .q small{display:block;color:#6b7280;margin-bottom:2px}' +
  '#gc-mkm textarea{width:100%;box-sizing:border-box;min-height:120px;border:1px solid #cbd5e1;border-radius:10px;padding:11px 12px;font:inherit;font-size:16px;resize:vertical;color:#111827;background:#fff}' +
  '#gc-mkm .g{background:#15803d;color:#fff;border:0;border-radius:10px;min-height:46px;padding:0 20px;font:inherit;font-weight:700;font-size:15px;cursor:pointer}#gc-mkm .o{background:#fff;color:#111827;border:1px solid #cbd5e1;border-radius:10px;min-height:46px;padding:0 16px;font:inherit;font-weight:600;font-size:14.5px;cursor:pointer}#gc-mkm button:disabled{opacity:.55}#gc-mkm button:focus-visible,#gc-mkm input:focus-visible,#gc-mkm select:focus-visible,#gc-mkm textarea:focus-visible{outline:3px solid #f9a8d4;outline-offset:1px}' +
  '#gc-mkm .r{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px}#gc-mkm .m{font-size:14px;color:#374151}#gc-mkm .m.e{color:#b91c1c;font-weight:600}#gc-mkm .m.k{color:#166534;font-weight:600}' +
  '#gc-mkm label.f{display:block;font-weight:600;font-size:14px;margin-top:12px}#gc-mkm input[type=date],#gc-mkm input[type=time],#gc-mkm select{display:block;margin-top:5px;min-height:46px;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px;font:inherit;font-size:16px;background:#fff;color:#111827;min-width:170px}' +
  '#gc-mkm .c{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:2px 14px}#gc-mkm .c label{display:flex;gap:10px;align-items:center;min-height:40px;font-size:14.5px;cursor:pointer}#gc-mkm .c input{width:20px;height:20px;accent-color:#15803d;flex:none}' +
  '#gc-mkm .l{display:flex;gap:10px;align-items:center;justify-content:space-between;border-bottom:1px solid #f1f5f9;padding:6px 0}#gc-mkm .l small{display:block;color:#6b7280}#gc-mkm .l.z b{text-decoration:line-through;color:#6b7280}#gc-mkm .l .o{min-height:40px;padding:0 14px;font-size:13.5px}#gc-mkm .ft{border-top:1px solid #f3e8ee;margin-top:20px;padding-top:12px}' +
  '@media (max-width:640px){#gc-mkm{padding:0;background:#fff}#gc-mkm .p{border-radius:0;box-shadow:none;min-height:100%;max-width:none}#gc-mkm .h{padding:calc(14px + env(safe-area-inset-top,0px)) 16px 12px;position:sticky;top:0;background:#fff;z-index:1}#gc-mkm .b{padding:4px 16px calc(28px + env(safe-area-inset-bottom,0px))}#gc-mkm .ft .o{flex:1 1 100%}}';
function q(sel){ return UI.box && UI.box.querySelector(sel); }
function when(x){ return K.long(x.date, 1) + ' · ' + K.clock(x.time) + ' to ' + K.clock(K.endTime(x)); }
function headHtml(){
  if (UI.view !== 'main' && UI.view !== 'move') return '<div class="w">The 1st and 15th of every month</div><div class="y">A weekend or a holiday moves it to the next work day.</div>';
  var x = byId(UI.id); return '<div class="w" data-mkm-when>' + esc(when(x)) + '</div>' + (x.cancelled ? '<div class="y">This one is cancelled.</div>' : x.why ? '<div class="y">' + esc(x.why) + '</div>' : '');
}
function head(){ var h = q('[data-mkm-head]'); if (h) h.innerHTML = headHtml(); }   /* the title and ✕ stay: on the phone the app's own ‹ Back header takes their place */
function shell(){
  if (UI.box && UI.box.isConnected) return;
  if (!D.getElementById('gc-mkm-css')) { var st = D.createElement('style'); st.id = 'gc-mkm-css'; st.textContent = CSS; D.head.appendChild(st); }
  var b = D.createElement('div'); b.id = 'gc-mkm'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-label', 'Marketing meeting'); b.innerHTML = '<div class="p"><div class="h"><div><h2>📣 Marketing meeting</h2><div data-mkm-head></div></div><button type="button" class="x" data-m="close" aria-label="Close">✕</button></div><div class="b"></div></div>'; D.body.appendChild(b); UI.box = b;
  b.addEventListener('click', click); b.addEventListener('input', function(e){ if (e.target.hasAttribute('data-mkm-notes')) { UI.dirty = true; keepDraft(UI.id, e.target.value); var m = q('[data-mkm-msg]'); if (m) m.textContent = ''; } });
}
function draft(id){ try { var d = JSON.parse(localStorage.getItem(LSN + S.who + ':' + id) || 'null'); return d && typeof d.t === 'string' ? d.t : null; } catch (e) { return null; } }
function keepDraft(id, t){ try { if (t == null) localStorage.removeItem(LSN + S.who + ':' + id); else localStorage.setItem(LSN + S.who + ':' + id, JSON.stringify({ t: t })); } catch (e) {} }
function open(id){
  var x = byId(id); if (!x || !member()) return false;
  if (UI.box && UI.box.isConnected && UI.dirty) saveNote(true);
  UI.id = x.id; UI.d = null; UI.view = 'main'; UI.dirty = false; shell(); main(); var c = q('.x'); if (c) try { c.focus({ preventScroll: true }); } catch (e) {}
  fetchOne(); return true;
}
function fetchOne(){ var id = UI.id; api({ act: 'open', key: id.replace(PRE, '') }).then(function(j){ if (j && j.ok && j.cfg && S.j) keep(Object.assign({}, S.j, { cfg: j.cfg })); if (UI.id !== id || !UI.box) return; UI.d = j && j.ok ? j : { err: (j && j.error) || 'The server did not answer.' }; if (UI.view === 'main') main(); }); }
function agendaHtml(){
  var d = UI.d; if (!d) return '<div class="m">Loading…</div>'; if (d.err) return '<div class="m e">' + esc(d.err) + '</div><div class="r"><button type="button" class="o" data-m="again">Try again</button></div>';
  if (d.later) return '<div class="m">This list fills in by itself after the meeting on ' + esc(K.long(d.later)) + '.</div>';
  return arr(d.agenda).map(function(a){ return '<div class="a" data-mkm-a="' + esc(a.k) + '"><i>' + esc(a.n) + '</i><div><b>' + esc(a.l) + '</b>' + (a.d ? '<small>' + esc(a.d) + '</small>' : '') + '</div></div>'; }).join('') || '<div class="m">Nothing new in the CRM since then.</div>';
}
function noteHtml(n){ return '<div class="q"><small>' + esc(n.by) + '</small>' + esc(n.text) + '</div>'; }
function main(){
  var x = byId(UI.id), d = UI.d, ta = q('[data-mkm-notes]'), dr = draft(UI.id), mine = ta && UI.dirty ? ta.value : dr != null ? dr : d && d.mine || '', vas = viewAs(), ok = d && !d.err; if (!x) return close();
  var foc = ta && D.activeElement === ta ? ta.selectionStart : -1; if (dr != null) UI.dirty = true; head();
  q('.b').innerHTML = '<h3>What to go over' + (ok && !d.later ? ' <small>since the last meeting, ' + esc(K.long(d.since).replace(/^\w+, /, '')) + '</small>' : '') + '</h3>' + agendaHtml() +
    (ok && d.last ? '<h3>Notes from the last meeting</h3><div data-mkm-last>' + arr(d.last.notes).map(noteHtml).join('') + '</div>' : '') +
    '<h3><label for="gc-mkm-n">My notes for this meeting</label></h3><textarea id="gc-mkm-n" data-mkm-notes' + (vas ? ' readonly' : '') + ' placeholder="What we decided, who does what">' + esc(mine) + '</textarea>' +
    (vas ? '' : '<div class="r"><button type="button" class="g" data-m="note">Save notes</button><span class="m" data-mkm-msg role="status"></span></div>') +
    (ok && arr(d.others).length ? '<div data-mkm-others style="margin-top:12px">' + d.others.map(noteHtml).join('') + '</div>' : '') +
    (admin() ? '<div class="ft r">' + (x.cancelled || K.startMs(x) > Date.now() ? '<button type="button" class="o" data-m="move">Move or cancel this one</button>' : '') + '<button type="button" class="o" data-m="rule">Change the marketing meetings</button></div>' : '<div class="ft r"><button type="button" class="o" data-m="dates">All the coming meetings</button></div>');
  if (foc >= 0) { var t = q('[data-mkm-notes]'); t.focus(); try { t.setSelectionRange(foc, foc); } catch (e) {} }
}
function msg(t, k){ var m = q('[data-mkm-msg]'); if (m) { m.textContent = t; m.className = 'm' + (k ? ' ' + k : ''); } }
function saveNote(quiet){
  var ta = q('[data-mkm-notes]'), id = UI.id; if (!ta || viewAs()) return Promise.resolve(true);
  var t = ta.value; keepDraft(id, t); UI.dirty = true; msg('Saving…');
  return api({ act: 'note', key: id.replace(PRE, ''), text: t }).then(function(j){
    var ok = !!(j && j.ok), now = UI.id === id && q('[data-mkm-notes]');
    if (ok && (!now || now.value === t)) { keepDraft(id, null); if (now) { UI.dirty = false; if (UI.d) UI.d.mine = t; } }
    if (UI.id === id) msg(ok ? 'Saved ✓' : 'Not saved yet: ' + ((j && j.error) || 'no answer') + ' Your notes are kept on this device. Press Save again.', ok ? 'k' : 'e');
    return ok; });
}
function close(){ if (UI.box && UI.dirty && UI.view === 'main') saveNote(true); if (UI.box) UI.box.remove(); UI.box = null; UI.id = ''; UI.d = null; UI.dirty = false; }

/* everyone else who has it: every date until the end of next year, to look at */
function datesView(){
  var L = K.list(cfg(), today(), (+today().slice(0, 4) + 1) + '-12-31'); UI.view = 'dates'; head();
  q('.b').innerHTML = '<div data-mkm-all>' + L.map(function(x){ return '<div class="l"><div><b>' + esc(K.long(x.date, 1)) + '</b><small>' + esc(K.clock(x.time)) + '</small></div><button type="button" class="o" data-m="see" data-id="' + x.id + '">Open</button></div>'; }).join('') + '</div><div class="ft r"><button type="button" class="o" data-m="main">‹ Back</button></div>'; UI.box.scrollTop = 0;
}
/* Admin: this one */
function moveView(ask){
  var x = byId(UI.id); UI.view = 'move'; head();
  q('.b').innerHTML = (x.cancelled ? '<p class="m">Put it back and it is on everyone’s schedule again.</p><div class="r"><button type="button" class="g" data-m="back">Put it back</button>'
    : ask ? '<p class="m"><b>Cancel this one meeting?</b> The other meetings stay as they are.</p><div class="r"><button type="button" class="g" style="background:#b91c1c" data-m="cancel2">Yes, cancel it</button><button type="button" class="o" data-m="move">Keep it</button>'
    : '<p class="m">Only this one changes. The other meetings stay as they are.</p><label class="f">New day<input type="date" data-mkm-d value="' + x.date + '" min="' + today() + '"></label><label class="f">New time (Central)<input type="time" data-mkm-t value="' + x.time + '"></label><div class="r" style="margin-top:16px"><button type="button" class="g" data-m="move2">Save</button>' + (x.moved ? '<button type="button" class="o" data-m="back">Back to its normal day</button>' : '') + '<button type="button" class="o" data-m="cancel">Cancel this meeting</button>') +
    '</div><div class="r"><span class="m" data-mkm-msg role="status"></span></div><div class="ft r"><button type="button" class="o" data-m="main">‹ Back</button></div>';
}
/* Admin: the general time, who, holidays, all dates */
function ruleView(){
  var c = K.norm(cfg()), r = c.rules[c.rules.length - 1], j = S.j || {}, y = Math.max(2027, +today().slice(0, 4)), L = K.list(cfg(), today(), (+today().slice(0, 4) + 1) + '-12-31', true), n = UI.more ? L.length : 8;
  UI.view = 'rule'; head();
  q('.b').innerHTML = '<div class="r" style="align-items:flex-end;margin-top:4px"><label class="f">Time (Central)<input type="time" data-mkm-rt value="' + r.time + '"></label><label class="f">How long<select data-mkm-rm>' + [30, 45, 60, 90, 120].concat([30, 45, 60, 90, 120].indexOf(r.mins) < 0 ? [r.mins] : []).map(function(m){ return '<option value="' + m + '"' + (m === r.mins ? ' selected' : '') + '>' + len(m) + '</option>'; }).join('') + '</select></label></div>' +
    '<h3>Who</h3><div class="m">The Marketing Manager and the Admins always have it.' + (arr(j.can).length ? ' Tick who else comes:' : '') + '</div><div class="c" data-mkm-who>' + arr(j.can).map(function(p){ return '<label><input type="checkbox" value="' + esc(p.email) + '"' + (c.people.indexOf(p.email) >= 0 ? ' checked' : '') + '><span>' + esc(p.name) + ' <small style="color:#6b7280">' + esc(p.role) + '</small></span></label>'; }).join('') + '</div>' +
    '<h3>Holidays we are off <small>untick one we work</small></h3><div class="c" data-mkm-hol>' + K.holidayList(y).map(function(h){ return '<label><input type="checkbox" value="' + esc(h.id) + '"' + (r.work.indexOf(h.id) < 0 ? ' checked' : '') + '><span>' + esc(h.name) + '</span></label>'; }).join('') + '</div>' +
    '<div class="r" style="margin-top:14px"><button type="button" class="g" data-m="rule2">Save</button><span class="m" data-mkm-msg role="status"></span></div><div class="m" style="margin-top:8px">A new time counts for the coming meetings. One you moved by hand stays where you put it.</div>' +
    '<h3>The coming meetings</h3><div data-mkm-all>' + L.slice(0, n).map(function(x){ return '<div class="l' + (x.cancelled ? ' z' : '') + '"><div><b>' + esc(K.long(x.date, 1)) + '</b><small>' + esc(x.cancelled ? 'Cancelled' : K.clock(x.time) + (x.moved ? ' · moved' : '')) + '</small></div><button type="button" class="o" data-m="one" data-id="' + x.id + '">' + (x.cancelled ? 'Put back' : 'Change') + '</button></div>'; }).join('') + '</div>' + (n < L.length ? '<div class="r"><button type="button" class="o" data-m="more">Show all ' + L.length + '</button></div>' : '') +
    (UI.id ? '<div class="ft r"><button type="button" class="o" data-m="main">‹ Back</button></div>' : '');
}
/* read fresh first: Save sends the whole list of people and holidays, so an old or unread copy would undo what another Admin changed */
function ruleLoad(){
  UI.view = 'rule'; UI.more = false; head(); q('.b').innerHTML = '<div class="m" style="padding-top:14px">Loading…</div>'; var box = UI.box;
  api({ act: 'get' }).then(function(j){
    if (UI.box !== box || UI.view !== 'rule') return;
    if (j && j.ok && j.can) { keep(j); return ruleView(); }
    q('.b').innerHTML = '<div class="m e" style="padding-top:14px">' + esc((j && j.error) || 'The server did not answer.') + '</div><div class="r"><button type="button" class="o" data-m="rule">Try again</button></div>' + (UI.id ? '<div class="ft r"><button type="button" class="o" data-m="main">‹ Back</button></div>' : '');
  });
}
function openRule(){ if (!admin() || !member()) return; UI.id = ''; shell(); ruleLoad(); }
function send(body, then){ Array.prototype.forEach.call(UI.box.querySelectorAll('.b button'), function(b){ b.disabled = true; }); msg('Saving…'); api(body).then(function(j){ if (!UI.box) { if (j && j.ok) keep(j); return; } if (j && j.ok) { keep(j); then(); } else { Array.prototype.forEach.call(UI.box.querySelectorAll('.b button'), function(b){ b.disabled = false; }); msg('Not saved: ' + ((j && j.error) || 'no answer from the server. Try again.'), 'e'); } }); }
function key(){ return UI.id.replace(PRE, ''); }
function checked(sel, on){ return Array.prototype.filter.call(UI.box.querySelectorAll(sel + ' input'), function(i){ return i.checked === on; }).map(function(i){ return i.value; }); }
function click(e){
  if (e.target === UI.box) return close();
  var b = e.target.closest('[data-m]'), a = b && b.getAttribute('data-m'); if (!a) return; e.preventDefault(); e.stopPropagation();
  if (a === 'close') close();
  else if (a === 'again') { UI.d = null; main(); fetchOne(); }
  else if (a === 'note') saveNote();
  else if (a === 'main') { UI.view = 'main'; if (!UI.id) return close(); main(); if (!UI.d) fetchOne(); }
  else if (a === 'dates') { if (UI.dirty) saveNote(true); datesView(); }
  else if (a === 'see') open(b.getAttribute('data-id'));
  else if (a === 'more') { UI.more = true; ruleView(); }
  else if (!admin()) return;
  else if (a === 'move' || a === 'rule') { if (UI.dirty && UI.view === 'main') saveNote(true); if (a === 'move') moveView(); else ruleLoad(); }
  else if (a === 'cancel') moveView(true);
  else if (a === 'move2') { var d = q('[data-mkm-d]').value, t = q('[data-mkm-t]').value; if (!K.isYmd(d) || !K.isTime(t)) return msg('Pick a day and a time.', 'e'); send({ act: 'move', key: key(), date: d, time: t }, back); }
  else if (a === 'cancel2') send({ act: 'cancel', key: key() }, function(){ ruleView(); });
  else if (a === 'back') send({ act: 'back', key: key() }, back);
  else if (a === 'one') { UI.id = b.getAttribute('data-id'); UI.d = null; moveView(); }
  else if (a === 'rule2') { var tm = q('[data-mkm-rt]').value; if (!K.isTime(tm)) return msg('Pick a time.', 'e'); send({ act: 'rule', time: tm, mins: +q('[data-mkm-rm]').value, people: checked('[data-mkm-who]', true), work: checked('[data-mkm-hol]', false) }, function(){ ruleView(); msg('Saved ✓', 'k'); }); }
}
function back(){ UI.view = 'main'; UI.d = null; main(); msg('Saved ✓', 'k'); fetchOne(); }
/* a tap on the meeting anywhere: before the lists' own handlers (they would look for a lead) */
W.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-gc-mkm],[data-gc-mkm-rule],[data-id^="' + PRE + '"],[data-act="mktmeet"]') : null; if (!t || t.closest('#gc-mkm')) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  if (t.hasAttribute('data-gc-mkm-rule')) return openRule();
  if (t.getAttribute('data-act') === 'mktmeet') { var n = notice(), o = t; while (o.parentElement && o.parentElement !== D.body) o = o.parentElement; if (o.id !== 'root') o.remove(); if (n) open(n.id); return; }
  open(t.getAttribute('data-gc-mkm') || t.getAttribute('data-id'));
}, true);
W.addEventListener('keydown', function(e){ if (e.key === 'Escape' && UI.box) { e.stopPropagation(); close(); } }, true);

W._gcMktMeet = { when: function(x){ return K.long(x.date) + ' at ' + K.clock(x.time); }, open: open, settings: openRule, close: close, between: between, next: function(){ return member() ? K.next(cfg(), Date.now()) : null; }, member: member, notice: notice, TITLE: TITLE,
  team: function(a, b){ return between(a, b).map(function(x){ return { date: x.date, time: x.time, endTime: K.endTime(x), title: '📣 ' + TITLE, mkm: x.id }; }); },
  state: function(){ return { me: me(), member: member(), admin: admin(), cfg: cfg(), at: S.at, tries: S.tries, rows: member() ? all().length : 0 }; } };
later(function(){ try { member(); } catch (e) {} }, 4000);
})(window, document);
'''
t0 = t = rd('index.html')
def ed(t, a, b, what, n=1):
    if t.count(a) != n: sys.exit('MKTMEET: anchor %s found %d times' % (what, t.count(a)))
    return t.replace(a, b)
BLOCK = '<script id="gc-patch-mktmeet">\n' + CORE + '</script>\n<script id="gc-patch-mktmeet-ui">\n' + JS.strip() + '\n</script><!-- /MKTMEET -->'
assert '</script' not in CORE and '</script' not in JS
DS = [("type: x.bidKind === 'prebid' ? 'meeting' : 'reminder', pid: x.pid, job: '', who: x.address, personal: false, leadId: x.leadId });", "type: x.bidKind === 'prebid' || x.mkm /* patch MKTMEET */ ? 'meeting' : 'reminder', pid: x.pid, job: '', who: x.address, personal: false, leadId: x.leadId });"),
  ("""return '<button type="button" class="gc-ds-row" data-gc-ds-pid="' + esc(x.pid) + '" title="'""", """return '<button type="button" class="gc-ds-row"' + (/^MKTMEET_/.test(x.id) ? ' data-gc-mkm="' + esc(x.id) + '"' : '') /* patch MKTMEET */ + ' data-gc-ds-pid="' + esc(x.pid) + '" title="'"""),
  ("""esc(x.title) + '</button>' : '<b>' + esc(x.title) + '</b>') + (t ?""", """esc(x.title) + '</button>' : /^MKTMEET_/.test(x.id) ? '<button type="button" class="gc-ra-jn" data-gc-mkm="' + esc(x.id) + '">' + esc(x.title) + '</button>' /* patch MKTMEET */ : '<b>' + esc(x.title) + '</b>') + (t ?""")]
i = t.find('<script id="gc-patch-mktmeet">')
if i >= 0:
    j = t.index('<!-- /MKTMEET -->', i) + len('<!-- /MKTMEET -->'); t = t[:i] + BLOCK + t[j:]
else:
    for a, b in DS: t = ed(t, a, b, 'dashsched ' + a[:30])
    t = ed(t, "  var items = arr(ST.team.j.items), by = {}; items.forEach(function(r){", "  var items = arr(ST.team.j.items), by = {}; try { if (W._gcMktMeet) items = items.concat(W._gcMktMeet.team(ymd(a), ymd(b))).sort(function(p, q){ return s(p.time) < s(q.time) ? -1 : s(p.time) > s(q.time) ? 1 : 0; }); } catch (e) {}   /* patch MKTMEET */\n  items.forEach(function(r){", 'team items')
    t = ed(t, "l.map(function(r){ return '<div style=\"border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin:4px 0;background:' + (r.tentative ? '#fffbeb' : '#fff') + '\"><b>'", "l.map(function(r){ return '<div' + (r.mkm ? ' role=\"button\" tabindex=\"0\" data-gc-mkm=\"' + esc(r.mkm) + '\"' : '') /* patch MKTMEET */ + ' style=\"border:1px solid #e2e8f0;border-radius:10px;padding:8px;margin:4px 0;' + (r.mkm ? 'cursor:pointer;border-left:4px solid #be185d;' : '') + 'background:' + (r.tentative ? '#fffbeb' : '#fff') + '\"><b>'", 'team row')
    t = ed(t, """(J.length ? J.map(function(j){ return '<div class="j">' + (j.time ?""", """(J.length ? J.map(function(j){ return '<div class="j"' + (/^MKTMEET_/.test(j.id) ? ' role="button" tabindex="0" data-gc-mkm="' + esc(j.id) + '" style="cursor:pointer;text-decoration:underline;padding:8px 0"' : '') /* patch MKTMEET: a tap opens it */ + '>' + (j.time ?""", 'my schedule sheet')
    t = ed(t, "label:a.label, sub:'Needs review/approval', color:a.color||'#f59e0b',\n          action:function(){ if(a.act==='approvals'", "label:a.label, sub:a.sub||'Needs review/approval', color:a.color||'#f59e0b',\n          action:function(){ if(a.act==='mktmeet'&&a.run) a.run(); /* patch MKTMEET */ else if(a.act==='approvals'", 'alerts')
    k = t.rindex('</script>') + len('</script>')
    t = t[:k] + '\n' + BLOCK + t[k:]
# findable in the top search (index.html and tools/featsearch_block.js change together)
FIND = [("  return out;\n}\n/* patch FINDALL: 6.", "  if (W._gcMktMeet && W._gcMktMeet.next()) out.push({ kind: 'act', act: 'mktmeet', ic: '📣', t: 'Marketing meetings', d: 'The 1st and 15th: the next one, its notes, every day of the year', where: '📅 Schedule' });   /* patch MKTMEET */\n  return out;\n}\n/* patch FINDALL: 6."),
  ("besttime: function(){ W._gcBestTimes.open(); } };", "besttime: function(){ W._gcBestTimes.open(); }, mktmeet: function(){ W._gcMktMeet.open(W._gcMktMeet.next().id); } };")]
def find(x, f):
    return x if "act: 'mktmeet'" in x else ed(ed(x, *FIND[0], f + ' search'), *FIND[1], f + ' search go')
t = find(t, 'index.html'); q = 'tools/featsearch_block.js'; c0 = rd(q); c = find(c0, q)
if c != c0: wr(q, c); print('patched', q)
if t == t0: print('MKTMEET: already patched'); sys.exit(0)
wr('index.html', t)
print('patched MKTMEET')
