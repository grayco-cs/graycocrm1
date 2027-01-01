/* __GC_PATCH_LEADBTN__ */
/* ── patch LEADBTN (owner 12/28: "On leads those buttons are huge send to pm That's one small button that opens to the list pull down who to
   send to … yes closed leads at risk button too but keep notifications number for that pull down") — tools/leadbtn_ui.js, put in by
   tools/patch_LEADBTN.py ──
   1. send(lead)            one small button "Send to PM ▾" (or the name of who has it); it opens the list of people; one tap sends, through the
                            same sending as before: _gcLsaSend.go (his text, ↩ Undo) or the Leads page's own assign (bids, leads typed by hand).
   2. group(key, name, h)   one small button that opens a list of the buttons in h ("How did it go? ▾", "More ▾"): a tap presses the real one.
   3. on(k) / toggle(k)     the closed buttons "Leads at risk 3" and "No project yet 3": open or closed is remembered on this device only and
                            closed again when the person leaves the page.
   Menus stand on top of everything (no table cuts them off), open up or down where there is room, close on a tap outside or Escape, work with
   the arrow keys. Nothing here talks to the cloud. */
(function(){
var W = window; if (W._gcLeadBtn) return;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout, SI = W.__GC_NATIVE_SETINTERVAL__ || W.setInterval;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function q(v){ return s(v).replace(/["\\]/g, ''); }
function LS(){ return W._gcLsaSend || null; }
function hub(){ return W._gcLeadsHub || {}; }
function flow(){ return W._gcLeadFlow || {}; }
function shown(e){ return !!(e && e.getClientRects().length); }
function leadOf(id){ id = s(id); var g = LS(); if (g && g.lead) return g.lead(id); return arr(W._crm && W._crm.leads).filter(function(l){ return s(l.id) === id; })[0] || null; }
function whoOf(l){ if (!l) return ''; try { if (W._gcLeadAsg) return s(W._gcLeadAsg.who(l)); } catch (e) {} return s(l.pm || l.estimator || l.apm); }
function isBid(l){ try { return !!(l && hub().isBid && hub().isBid(l)); } catch (e) { return false; } }
function canSend(){ try { return !!(W._gcSendPm && W._gcSendPm.canSend()); } catch (e) { return false; } }
function may(){ try { return canSend() || !!(hub().canAssign && hub().canAssign()); } catch (e) { return false; } }

/* ── the look ── */
function css(){
  if (D.getElementById('gc-lb-css')) return; var st = D.createElement('style'); st.id = 'gc-lb-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.lb-b{display:inline-flex!important;align-items:center;justify-content:center;gap:5px;flex:0 0 auto!important;width:auto!important;min-width:0!important;max-width:100%;height:auto!important;min-height:28px!important;padding:2px 9px!important;margin:0!important;box-sizing:border-box;border:1px solid #cbd5e1!important;border-radius:8px!important;background:#fff!important;color:#1f2937!important;font:600 12.5px/1.2 Inter,Arial,sans-serif!important;text-align:left;text-decoration:none!important;white-space:nowrap;cursor:pointer;box-shadow:none!important;vertical-align:middle}'
    + '.lb-b:hover,.lb-b[aria-expanded=true]{background:#f1f5f9!important;border-color:#94a3b8!important}.lb-b:focus-visible,.lb-m [data-lb-i]:focus-visible,.lb-m summary:focus-visible{outline:2px solid #2563eb;outline-offset:1px}.lb-b[disabled]{opacity:.55}'
    + '.lb-b .lb-t{overflow:hidden;text-overflow:ellipsis;min-width:0}.lb-b .lb-c{flex:none;font-style:normal;font-size:10px;color:#64748b}.lb-b.lb-un{border-color:#f59e0b!important;color:#92400e!important}.lb-b.lb-hot{border-color:#16a34a!important;background:#f0fdf4!important;color:#166534!important}'
    + '.lb-n{display:inline-block;min-width:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#e2e8f0;color:#475569;font:700 11.5px/18px Inter,Arial,sans-serif;text-align:center}.lb-n.r{background:#dc2626;color:#fff}.lb-n.y{background:#fde68a;color:#78350f}'
    + '.lb-g{display:inline-flex;flex:0 0 auto;max-width:100%}.lb-ph,.lb-phl{display:none}#gc-lb-strip{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.lb-st{flex:1 1 100%;font-size:13px;color:#475569}'
    + '.lf-ra{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}.lf-ra>small{margin-top:0!important}.lf-box .h{flex-wrap:wrap}.lf-box .h .lb-b{font-weight:600!important}.lb-g~.gc-bw{flex:1 1 100%;order:9}#gc-lw-card .lw-row .lb-b,#gc-lw-field .lw-row .lb-b{flex:0 0 auto!important}'
    + '.lb-m{position:fixed!important;z-index:2147483590!important;box-sizing:border-box;width:max-content;min-width:210px;max-width:min(330px,calc(100vw - 16px));overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:5px;background:#fff;color:#1f2937;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 12px 34px rgba(15,23,42,.22);font:14px/1.3 Inter,Arial,sans-serif;text-align:left}'
    + '.lb-m .lb-h{padding:6px 10px 5px;color:#64748b;font:600 12px/1.3 Inter,Arial,sans-serif}.lb-m [data-lb-i],.lb-m summary{display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:5px 10px;box-sizing:border-box;border:0;border-radius:8px;background:none;color:#1f2937;font:600 14px/1.25 Inter,Arial,sans-serif;text-align:left;cursor:pointer;list-style:none}.lb-m summary::-webkit-details-marker{display:none}'
    + '.lb-m [data-lb-i]:hover,.lb-m [data-lb-i]:focus,.lb-m summary:hover{background:#f1f5f9}.lb-m [data-asg-sug]{background:#fef3c7}.lb-m [data-lb-i][disabled]{opacity:.5;cursor:default}.lb-m [data-lb-i] small{margin-left:auto;padding-left:10px;font:400 12px Inter,Arial,sans-serif;color:#64748b;white-space:nowrap}.lb-m [data-lb-i] em{display:block;font:400 12px/1.35 Inter,Arial,sans-serif;color:#64748b}.lb-m .lb-f{border-top:1px solid #e5e7eb;margin-top:4px;padding-top:4px}.lb-m .lb-e{padding:6px 10px;color:#b91c1c;font-weight:600}.lb-m details .gcn-sec{border-bottom:0;border-radius:8px}'
    + '@media (max-width:760px){.lb-b{min-height:40px!important;padding:4px 12px!important;font-size:14px!important}.lb-m [data-lb-i],.lb-m summary{min-height:46px;font-size:15.5px}.lb-n{font-size:12.5px;line-height:20px;min-width:20px}}'
    + '@media (max-width:640px){.lb-ph{display:inline-flex;max-width:100%}.lb-phl{display:flex;margin:5px 0 2px}.lb-ph .lb-b{max-width:180px}}'
    + '@media (min-width:641px){.gcl-lc th.c-who{width:150px!important}}.gcl-lc td.c-who .lb-w{display:flex;align-items:center;gap:5px;min-width:0}.gcl-lc td.c-who .lb-w .gclu-av{flex:none}.gcl-lc td.c-who .lb-w .lb-b{flex:0 1 auto!important}.gcl-card .lb-b{max-width:170px}';
  (D.head || D.documentElement).appendChild(st);
}

/* ── 1. Send to PM ── */
function label(l){ return whoOf(l) || (isBid(l) ? 'Send to estimator' : 'Send to PM'); }
function send(l, o){
  o = o || {}; if (!l && !o.id || !may()) return ''; css(); var id = s(l ? l.id : o.id), who = whoOf(l), t = label(l);
  return '<button type="button" class="lb-b lb-send' + (who || !o.un ? '' : ' lb-un') + '" data-lb="' + (o.calls ? 'calls' : 'send') + '" data-id="' + esc(id) + '"' + (o.asg ? ' data-gcl-asg="' + esc(id) + '"' : '') + ' aria-haspopup="menu" aria-expanded="false" title="' + esc(who ? who + ' has this lead. Tap to give it to somebody else' : t) + '"><span class="lb-t">' + esc(t) + '</span><i class="lb-c" aria-hidden="true">▾</i></button>';
}
/* in the row's Assigned column (inner = what everybody else sees there) */
function cell(l, who, inner, held){ if (!may()) return inner; var av = /<span class="gclu-av">[\s\S]*?<\/span>/.exec(inner); return '<div class="lb-w">' + (who && av ? av[0] : '') + send(l, { asg: 1, un: 1 }) + '</div>' + (held ? '<div>' + held + '</div>' : ''); }
/* under the lead's name in a row: How did it go? and, on the phone (no Assigned column there), Send to PM beside it */
function rowLine(l){ var p = may() ? '<span class="lb-ph">' + send(l, { un: 1 }) + '</span>' : '', a = ''; css(); try { a = flow().rowAns ? flow().rowAns(l, p) : ''; } catch (e) {} return a || (p ? '<div class="lb-phl">' + p + '</div>' : ''); }
/* the way it goes: '' = the Leads page's own assign, 'ls' = the send with his text and ↩ Undo */
function wayOf(l, plain){ var g = LS(); if (!g || !canSend()) return ''; if (!l || g.isLsa(l)) return 'ls'; return !plain && !isBid(l) && (s(l.inboxId || l.leadInboxId) || /^LEADIN-/.test(s(l.id))) ? 'ls' : ''; }
function people(l, way){
  var g = LS(); if (way === 'ls' && (!l || g.isLsa(l))) return g.people().map(function(p){ return { n: s(p.name), e: low(p.email), t: g.loadN(p) }; });
  return arr(hub().pickPeople ? hub().pickPeople([l.id]) : []).map(function(x){ var u = W._gcUserOf ? W._gcUserOf(x.n) : null; return { n: s(x.n), e: low(u && u.email), t: x.ld.leads, sug: x.sug }; }).filter(function(p){ return way !== 'ls' || p.e; });
}

/* ── 2. a list of buttons behind one ── */
function group(key, name, h, o){
  o = o || {}; if (!h) return ''; css();
  return '<span class="lb-g"><button type="button" class="lb-b' + (o.hot ? ' lb-hot' : '') + '" data-lb="menu" data-lb-k="' + esc(key) + '" aria-haspopup="menu" aria-expanded="false"' + (o.off ? ' disabled' : '') + (o.tip ? ' title="' + esc(o.tip) + '"' : '') + '><span class="lb-t">' + esc(name) + '</span><i class="lb-c" aria-hidden="true">▾</i></button><span data-lb-rest style="display:none"' + (o.attr || '') + '>' + h + '</span></span>';
}
function rest(b){ var g = b && b.closest('.lb-g'); return g ? [].slice.call(g.querySelectorAll('[data-lb-rest] button,[data-lb-rest] a')) : []; }
function anchorOf(b){ var g = b && b.closest && b.closest('[data-lb-rest]') && b.closest('.lb-g'); return (g && g.querySelector('[data-lb]')) || b; }

/* ── the open list ── */
var M = null;
function close(back){
  if (!M) return; var m = M; M = null; try { W.clearInterval(m.tm); } catch (e) {} if (m.el.isConnected) m.el.remove(); var b = find(m);
  if (b) { b.setAttribute('aria-expanded', 'false'); if (back) { try { b.focus({ preventScroll: true }); } catch (e) {} stay(m); } }
}
/* the list may draw itself anew right after: the same button keeps the keyboard, unless the person went on */
var MOVED = 0;
function stay(m){ var t0 = Date.now(); [60, 160, 350, 700, 1000].forEach(function(ms){ ST.call(W, function(){ var a = D.activeElement; if (M || MOVED > t0 || (a && a !== D.body)) return; var b = find(m); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }, ms); }); }
/* the button again, after the page drew itself anew */
function find(m){ if (m.btn && m.btn.isConnected && shown(m.btn)) return m.btn; if (!m.sel) return null; var L = [].filter.call(D.querySelectorAll(m.sel), shown); L.sort(function(a, b){ return Math.abs(a.getBoundingClientRect().top - m.top) - Math.abs(b.getBoundingClientRect().top - m.top); }); return (m.btn = L[0] || null); }
function fit(){
  if (!M) return; if (!M.el.isConnected) return close(); var b = find(M), e = M.el, r = b ? b.getBoundingClientRect() : M.free ? { left: 20, right: 20, top: 80, bottom: 80 } : null, vw = D.documentElement.clientWidth, vh = W.innerHeight; if (!r || r.bottom < 0 || r.top > vh) return close();
  if (b) { M.top = r.top; if (b.getAttribute('aria-expanded') !== 'true') b.setAttribute('aria-expanded', 'true'); }
  var y = e.scrollTop; e.style.maxHeight = 'none'; var h = e.offsetHeight, w = e.offsetWidth, dn = vh - r.bottom - 12, up = r.top - 12, down = h <= dn || dn >= up, room = Math.max(120, down ? dn : up); e.style.maxHeight = Math.min(h, room) + 'px'; h = Math.min(h, room);
  e.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px'; e.style.top = Math.max(8, Math.min(down ? r.bottom + 4 : r.top - 4 - h, vh - h - 8)) + 'px'; e.style.right = 'auto'; if (e.scrollTop !== y) e.scrollTop = y;
}
function show(m, btn, kb){
  close(); css(); var e = D.createElement('div'); e.className = 'lb-m'; e.id = m.id2 || 'gc-lb-menu'; e.setAttribute('data-gc-keep', '1'); e.setAttribute('role', 'menu'); m.el = e; m.btn = btn || null; m.free = !btn; m.top = btn ? btn.getBoundingClientRect().top : 0; M = m; draw(); D.body.appendChild(e); fit();
  e.addEventListener('toggle', fit, true); m.tm = SI.call(W, fit, 250);
  var f = e.querySelector('[aria-checked=true]:not([disabled])') || e.querySelector('[data-lb-i]:not([disabled])'); if (f) try { f.focus({ preventScroll: true }); } catch (x) {}
  return e;
}
function draw(){ if (!M) return; var h = M.html(); if (M.h === h) return; M.h = h; var fu = M.el.querySelector('details'), at = D.activeElement && M.el.contains(D.activeElement) ? D.activeElement.getAttribute('data-lb-i') : null; M.el.innerHTML = h; if (fu) M.el.appendChild(fu); if (at != null) { var b = M.el.querySelector('[data-lb-i="' + at + '"]'); if (b && !b.disabled) try { b.focus({ preventScroll: true }); } catch (e) {} } if (M.el.isConnected) fit(); }
function item(i, t, o){ o = o || {}; var long = s(o.sub).length > 34; return '<button type="button" role="' + (o.on === undefined ? 'menuitem' : 'menuitemradio') + '"' + (o.on === undefined ? '' : ' aria-checked="' + !!o.on + '"') + ' data-lb-i="' + i + '"' + (o.off ? ' disabled' : '') + (o.attr || '') + '><span>' + (o.on ? '✓ ' : '') + esc(t) + (long ? '<em>' + esc(o.sub) + '</em>' : '') + '</span>' + (o.sub && !long ? '<small>' + esc(o.sub) + '</small>' : '') + '</button>'; }

function openGroup(b, kb){
  var key = b.getAttribute('data-lb-k'), sel = '[data-lb-k="' + q(key) + '"]', name = s(b.textContent).replace(/\s*▾$/, '');
  if (!rest(b).length) return null;
  var m = { sel: sel, html: function(){ return '<div class="lb-h">' + esc(name) + '</div>' + rest(find(M) || b).map(function(x, i){ return item(i, s(x.getAttribute('data-lb-n')) || s(x.textContent) || s(x.title), { off: x.disabled, sub: s(x.getAttribute('data-lb-s')) }); }).join(''); },
    run: function(i){ var x = rest(find(m) || b), t = x[i]; close(true); if (t && !t.disabled) t.click(); } };
  return show(m, b, kb);
}
/* the people for one lead; plain = the caller wants the Leads page's own assign (an approval waits for it) */
function openSend(id, btn, o){
  o = o || {}; var l = leadOf(id); if (!may() || !l && !(o.any || canSend())) return null; if (!o.calls) id = s(l ? l.id : id);   /* the calls page knows the call by its own id */
  var g = LS(), way = o.calls ? 'calls' : wayOf(l, o.plain), who = whoOf(l), P0 = function(){ return o.calls ? W._gcLsaCalls.pms().map(function(p){ return { n: s(p.name), e: low(p.email), sug: p.on }; }) : people(l, way); };
  var m = { id2: 'gcl-asgpick', sel: btn && btn.getAttribute('data-lb') ? '[data-lb="' + q(btn.getAttribute('data-lb')) + '"][data-id="' + q(btn.getAttribute('data-id')) + '"]' : '', L: [],
    html: function(){
      var z = way === 'ls' && g.state(id) || {}, had = low(who); m.L = P0();
      var h = '<div class="lb-h">' + (who ? esc(who) + ' has it. Reassign to…' : isBid(l) ? 'Send this bid to' : o.calls ? 'Send this lead to (marks it good)' : 'Send this lead to') + '</div>' + (z.msg ? '<div class="lb-e" role="status">' + esc(z.msg) + '</div>' : '');
      h += m.L.map(function(p, i){ var on = !!had && low(p.n) === had, busy = !!z.busy && z.to === p.e; return item(i, p.n, { on: on, off: !!z.busy, sub: busy ? 'Sending…' : on ? 'has it now' : p.sug ? '⭐ suggested' : p.t === undefined ? '' : p.t + ' open lead' + (p.t === 1 ? '' : 's'), attr: ' data-asg-to="' + esc(p.n) + '" data-lb-to="' + esc(p.e) + '"' + (p.sug ? ' data-asg-sug="1"' : '') }); }).join('');
      if (!m.L.length) h += '<div class="lb-h">Nobody to send to yet (Admin, Employees).</div>';
      return h + (l && canSend() && way !== 'calls' && !o.plain ? '<div class="lb-f">' + item('note', isBid(l) || g && g.isLsa(l) ? 'Add a note first' : 'Add a note first, or an estimator', { off: !!z.busy }) + '</div>' : ''); },
    run: function(i){
      if (i === 'note') { close(); if (g) g.note(id); return; } var p = m.L[+i]; if (!p) return; if (who && low(p.n) === low(who)) return close(true);
      if (way === 'calls') { close(true); W._gcLsaCalls.assign(id, p.e); return; }
      if (way === 'ls') { g.go(id, p.e).then(function(r){ if (r && r.sent && M === m) close(true); else if (M === m) draw(); try { hub().redraw(); } catch (e) {} }); return; }
      close(true); if (hub().assign) hub().assign(id, p.n); } };
  var e = show(m, btn, o.kb); if (who && !o.calls && W._gcNudge && W._gcNudge.into) try { W._gcNudge.into(id); } catch (x) {}
  return e;
}
/* the button of this lead that is on the screen now (a row's ⋯ menu, another page's button) */
function openFor(id, at){ var L = [].filter.call(D.querySelectorAll('[data-lb="send"][data-id="' + q(id) + '"]'), shown), b = L[0] || (at && shown(at) ? at : null); if (!b) { b = [].filter.call(D.querySelectorAll('[data-gcl-id="' + q(id) + '"] .gclu-rm'), shown)[0] || null; } return openSend(id, b); }

W.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return; var b = t.closest('[data-lb-i],[data-lb]'); if (!b) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); if (b.disabled) return; var kb = !e.detail;
  if (b.hasAttribute('data-lb-i')) { if (M && M.el.contains(b)) M.run(b.getAttribute('data-lb-i')); return; }
  var k = b.getAttribute('data-lb'); if (k === 'tg') { close(); return toggle(b.getAttribute('data-k')); }
  if (M && find(M) === b) return close(true);
  if (k === 'menu') openGroup(b, kb); else openSend(b.getAttribute('data-id'), b, { kb: kb, calls: k === 'calls' });
}, true);
var AWAY = 0;
W.addEventListener('pointerdown', function(e){ AWAY = 0; MOVED = Date.now(); if (!M) return; if (M.el.contains(e.target)) { return; } if (M.btn && M.btn.contains(e.target)) return; close(); AWAY = Date.now(); }, true);
/* the tap that closed a list does not also open the lead under it (a tap on another button still counts) */
W.addEventListener('click', function(e){ if (!AWAY || !e.detail) return; AWAY = 0;   /* the same press, however slow the computer is; the next press starts anew */ if (e.target.closest && e.target.closest('button,a,input,select,textarea,label,[role=button]')) return; e.preventDefault(); e.stopPropagation(); }, true);
W.addEventListener('keydown', function(e){
  if (e.key === 'Tab') MOVED = Date.now();
  if (!M) { var b0 = e.target; if (e.key === 'ArrowDown' && b0 && b0.getAttribute && /^(menu|send|calls)$/.test(s(b0.getAttribute('data-lb')))) { e.preventDefault(); e.stopPropagation(); b0.click(); } return; }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return close(true); }
  var typing = /INPUT|TEXTAREA|SELECT/.test(s(e.target && e.target.tagName)) && M.el.contains(e.target); if (typing) return;
  if (e.key === 'Tab') { close(true); return; }
  if (!/^(ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return; e.preventDefault(); e.stopPropagation();
  var L = [].filter.call(M.el.querySelectorAll('[data-lb-i]:not([disabled]),summary'), shown), i = L.indexOf(D.activeElement); if (!L.length) return;
  L[e.key === 'Home' ? 0 : e.key === 'End' ? L.length - 1 : e.key === 'ArrowDown' ? (i + 1) % L.length : (i <= 0 ? L.length : i) - 1].focus();
}, true);
W.addEventListener('scroll', function(e){ if (M && !(e.target && e.target.nodeType === 1 && M.el.contains(e.target))) fit(); }, true);
W.addEventListener('resize', function(){ if (M) fit(); });
W.addEventListener('gc-ls2', function(){ if (M) draw(); });

/* ── 3. the closed buttons over the list ── */
var KEY = 'gc_lb_open', OPEN = {}; try { OPEN = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { OPEN = {}; }
function on(k){ return !!OPEN[k]; }
function keep(){ try { localStorage.setItem(KEY, JSON.stringify(OPEN)); } catch (e) {} }
function panels(){ try { if (W._gcLeadWatch && W._gcLeadWatch.paint) W._gcLeadWatch.paint(); } catch (e) {} try { if (flow().paintLine) flow().paintLine(); } catch (e) {} }
function here(p){ return p === 'home' ? shown(D.querySelector('#_gcJobPick.gc-fh .fh-wrap')) : shown(D.getElementById('gc-leads-hub')) || shown(D.getElementById('gcl-drawer')); }
function toggle(k, v){ v = v === undefined ? !OPEN[k] : !!v; if (v) OPEN[k] = here('home') ? 'home' : 'leads'; else delete OPEN[k]; keep(); strip(); panels(); }
function tg(k, name, n, c, tip){ css(); return '<button type="button" class="lb-b lb-tg" data-lb="tg" data-k="' + k + '" aria-expanded="' + on(k) + '" title="' + esc(tip) + '"><span class="lb-t">' + esc(name) + '</span><b class="lb-n' + (n ? ' ' + c : '') + '" data-lb-num>' + n + '</b><i class="lb-c" aria-hidden="true">' + (on(k) ? '▴' : '▾') + '</i></button>'; }
function riskBtn(n){ return tg('risk', 'Leads at risk', n, 'r', 'Leads nobody has, or nobody called yet'); }
function strip(){
  var h0 = D.getElementById('gc-leads-hub'), top = shown(h0) ? h0.querySelector('.gclu-top') : null, e = D.getElementById('gc-lb-strip'), h = '', n;
  if (top) { try { n = W._gcLeadWatch && W._gcLeadWatch.riskN ? W._gcLeadWatch.riskN() : -1; if (n >= 0) h += riskBtn(n); } catch (x) {} try { n = flow().lineN ? flow().lineN() : 0; if (n) h += tg('line', 'No project yet', n, 'y', n + (n === 1 ? ' lead has' : ' leads have') + ' an appointment or an estimate and no project yet'); } catch (x) {} }
  if (!h) { if (e) e.remove(); return; }
  if (!e) { e = D.createElement('div'); e.id = 'gc-lb-strip'; e.setAttribute('data-gc-keep', '1'); }
  if (e.__h !== h) { var f = e.contains(D.activeElement) ? D.activeElement.getAttribute('data-k') : ''; e.__h = h; e.innerHTML = h; if (f) { f = e.querySelector('[data-k="' + f + '"]'); if (f) try { f.focus({ preventScroll: true }); } catch (x) {} } }
  var q0 = e.parentElement === top.parentElement ? e.previousElementSibling : null; while (q0 && q0 !== top && q0.hasAttribute('data-gc-keep')) q0 = q0.previousElementSibling; if (q0 !== top) top.insertAdjacentElement('afterend', e);   /* other kept blocks may stand between */
}
var SEEN = {};
/* the person left the page: closed the next time (an open lead still belongs to its page) */
function tick(){ if (D.hidden) return; strip(); Object.keys(OPEN).forEach(function(k){ if (here(OPEN[k])) SEEN[k] = 1; else if (SEEN[k]) { delete SEEN[k]; delete OPEN[k]; keep(); } }); }
SI.call(W, function(){ try { tick(); } catch (e) {} }, 700);
css();
W._gcLeadBtn = { send: send, cell: cell, rowLine: rowLine, group: group, anchorOf: anchorOf, openSend: openSend, openFor: openFor, may: may, whoOf: whoOf, close: close, fit: fit, on: on, toggle: toggle, riskBtn: riskBtn, strip: strip, menu: function(){ return M && M.el; }, draw: draw };
try { if (hub().redraw) hub().redraw(); } catch (e) {}
})();
