/* ============================================================================
   GrayCo — 💲 PRICE CHECK on the CRM page (patch PRICEUPD).   /pricecheck-ui.js   __GC_PATCH_PRICEUPD__
   Rules: /pricecheck-core.js (window.GCPriceCheck). Server: netlify/functions/price-check.js (+ price-check-scheduled.js).

   STAFF ONLY, by ROLE (admins, estimators, PMs, the office — never a name):
     • Products → "💲 Price check" (also #pricecheck — the To-Do's link):
         💲 Price check   each open check: item · old price → proposed · source + date · % change, ✅ Use / ✖ Keep old per line,
                          Use all / Keep all. Nothing changes until someone accepts a line.
         📋 Tracked materials   the short list by group: today's book price (or "no price yet"), the newest real supplier price,
                          cadence (monthly / yearly), ✖ take off, ＋ add (admins and estimators).
   No browser timer talks to the cloud: the state is read when the panel opens and after an action. No alert / confirm / prompt.
   ========================================================================== */
(function(W, D){
'use strict';
if (!W || !D || W._gcPriceCheck) return;
var PC = W.GCPriceCheck; if (!PC) return;
var FN = '/.netlify/functions/price-check';
var ST = { v: null, loading: false, err: '', msg: '', tab: 'check', busy: '', add: { name: '', group: 'drywall' }, q: '' };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null ? '—' : PC.money(n); }
function day(d){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(d)); return m ? (+m[2]) + '/' + (+m[3]) + '/' + m[1].slice(2) : ''; }

/* ── who (by role) ── */
function me(){ try { return W._gcMeNow || (typeof W._gcMeUser === 'function' ? W._gcMeUser() : null) || {}; } catch (e) { return {}; } }
function isAdmin(){ try { if (W._gcVAS && W._gcVAS.active && W._gcVAS.active()) return false; } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function who(){ var u = me(), r = s(u.role), mk = false; try { if (W.GCRoles && typeof W.GCRoles.roleOf === 'function') r = s(W.GCRoles.roleOf(u)) || r; } catch (e) {} try { mk = !!(W.__GC_AUTH__ && W.__GC_AUTH__.marketing && W.__GC_AUTH__.marketing()); } catch (e) {}
  return { admin: isAdmin(), role: r, peopleRole: s(u.title || u.jobTitle || u.position), marketing: mk }; }
function canSee(){ return PC.canCheck(who()); }

function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} return ''; }
function call(body){
  var h = { 'Content-Type': 'application/json' }, t = token(); if (t) h.Authorization = 'Bearer ' + t;
  return W.fetch(FN, { method: 'POST', headers: h, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'No answer (' + r.status + ')' }; }); }, function(){ return { ok: false, error: 'Could not reach the server.' }; });
}
function load(){
  if (ST.loading) return Promise.resolve(null); ST.loading = true; paint();
  return call({ op: 'state' }).then(function(j){ ST.loading = false; if (j && j.ok) { ST.v = j; ST.err = ''; } else ST.err = s(j && j.error) || 'Could not load the price check.'; paint(); return j; });
}

/* ── the panel ── */
var BTN = 'padding:6px 11px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#1f2937;font-size:12px;font-weight:700;cursor:pointer;min-height:32px';
var BTNG = 'padding:6px 12px;border-radius:8px;border:none;background:#1f7a3d;color:#fff;font-size:12px;font-weight:800;cursor:pointer;min-height:32px';
var INP = 'border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px;font-size:13px;min-width:0;box-sizing:border-box;max-width:100%';
function open(tab){ if (!canSee()) return; if (tab) ST.tab = tab; ST.msg = ''; build(); load(); }
function close(){ var o = D.getElementById('gc-pc-ov'); if (o) o.remove(); try { if (/^#price(check|track)/.test(W.location.hash)) history.replaceState(null, '', W.location.pathname + W.location.search); } catch (e) {} }
function build(){
  var ov = D.getElementById('gc-pc-ov');
  if (!ov) {
    ov = D.createElement('div'); ov.id = 'gc-pc-ov'; ov.setAttribute('data-gc-keep', '1');
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:1000001;display:flex;align-items:flex-start;justify-content:center;padding:12px;box-sizing:border-box;overflow:auto;font-family:system-ui,Arial,sans-serif';
    ov.innerHTML = '<div id="gc-pc-box" style="background:#fff;color:#1f2937;border-radius:12px;width:100%;max-width:980px;box-sizing:border-box;padding:16px;box-shadow:0 18px 60px rgba(0,0,0,.35);overflow-wrap:anywhere"></div>';
    ov.addEventListener('mousedown', function(e){ if (e.target === ov) close(); });
    ov.addEventListener('click', onClick); ov.addEventListener('input', onInput); ov.addEventListener('change', onChange);
    D.body.appendChild(ov);
  }
  css(); paint();
}
/* phones: each line is a small card (no sideways table) */
function css(){ if (D.getElementById('gc-pc-css')) return; var st = D.createElement('style'); st.id = 'gc-pc-css';
  st.textContent = '@media (max-width:640px){#gc-pc-box .gc-pc-t thead{display:none}#gc-pc-box .gc-pc-t,#gc-pc-box .gc-pc-t tbody{display:block}#gc-pc-box .gc-pc-t tr{display:block;padding:6px 0}#gc-pc-box .gc-pc-t td{display:inline-block;vertical-align:top;padding:3px 6px!important}#gc-pc-box .gc-pc-t td:first-child{display:block}}';
  D.head.appendChild(st); }
function openCycles(){ return arr(ST.v && ST.v.cycles).filter(function(c){ return c.state === 'open'; }); }
function tabs(){
  var n = openCycles().reduce(function(t, c){ return t + arr(c.lines).filter(function(l){ return l.state === 'open'; }).length; }, 0);
  var T = [['check', '💲 Price check' + (n ? ' (' + n + ')' : '')], ['track', '📋 Tracked materials']];
  return '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">' + T.map(function(t){ return '<button type="button" data-pc="tab" data-v="' + t[0] + '" style="' + BTN + (ST.tab === t[0] ? ';background:#fef3c7;border-color:#f59e0b' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>';
}
function pctHtml(p){ if (p == null) return '<span style="color:#64748b">new price</span>'; var c = p > 0 ? '#b91c1c' : p < 0 ? '#15803d' : '#64748b'; return '<b style="color:' + c + '">' + esc(PC.pctText(p)) + '</b>'; }
function lineRow(c, l){
  var done = l.state !== 'open';
  return '<tr data-pc-line="' + esc(l.lid) + '" style="border-top:1px solid #eef2f7' + (done ? ';opacity:.6' : '') + '">' +
    '<td style="padding:7px 6px"><b>' + esc(l.name) + '</b><div style="font-size:11px;color:#64748b">' + esc((PC.group(l.group) || {}).label || '') + (l.unit ? ' · per ' + esc(l.unit) : '') + '</div></td>' +
    '<td style="padding:7px 6px;white-space:nowrap" data-pc-oldnew>' + money(l.old) + ' → <b>' + money(l.nw) + '</b></td>' +
    '<td style="padding:7px 6px">' + pctHtml(l.pct) + '</td>' +
    '<td style="padding:7px 6px;font-size:12px">' + (l.url && /^https:/.test(l.url) ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.srcLabel || l.src) + '</a>' : esc(l.srcLabel || l.src)) + '<div style="color:#64748b">' + esc(day(l.date)) + '</div></td>' +
    '<td style="padding:7px 6px;white-space:nowrap">' + (done ? (l.state === 'used' ? '✅ Used' : '✖ Kept old') + '<div style="font-size:11px;color:#64748b">' + esc(l.by || '') + '</div>'
      : '<button type="button" data-pc="use" data-c="' + esc(c.id) + '" data-l="' + esc(l.lid) + '" style="' + BTNG + '">✅ Use</button> <button type="button" data-pc="keep" data-c="' + esc(c.id) + '" data-l="' + esc(l.lid) + '" style="' + BTN + '">✖ Keep old</button>') + '</td></tr>';
}
function checkTab(){
  var v = ST.v, h = '';
  var cyc = arr(v.cycles), open = openCycles();
  h += '<p style="margin:0 0 8px;color:#475569;font-size:13px">Proposed prices come only from real supplier prices (store page reads with their source and date, or a written quote). Nothing in the price book changes until someone taps ✅ Use. Build materials are checked monthly, consumables once a year.</p>';
  if (!open.length) h += '<div data-pc-empty style="padding:12px;border:1px dashed #cbd5e1;border-radius:10px;color:#475569">No price check is waiting. The next one is built on the ' + PC.CONFIG.buildDay + 'nd of the month from the supplier prices read on the 1st.' + (v.canBuild ? ' <button type="button" data-pc="build" data-v="monthly" style="' + BTN + '">Build one now</button>' : '') + '</div>';
  open.forEach(function(c){
    var left = arr(c.lines).filter(function(l){ return l.state === 'open'; }).length;
    h += '<div data-pc-cycle="' + esc(c.id) + '" style="border:1px solid #e2dccd;border-radius:12px;padding:10px 12px;margin:10px 0">' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between"><div><b style="font-size:15px">' + (c.kind === 'yearly' ? '💲 Yearly consumables — ' : '💲 Monthly price check — ') + esc(PC.cycleLabel(c.id)) + '</b><div style="font-size:12px;color:#64748b">' + arr(c.lines).length + ' item(s) · ' + left + ' left</div></div>' +
      (left ? '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" data-pc="useall" data-c="' + esc(c.id) + '" style="' + BTNG + '">✅ Use all</button><button type="button" data-pc="keepall" data-c="' + esc(c.id) + '" style="' + BTN + '">✖ Keep all old</button></div>' : '') + '</div>' +
      '<div style="overflow-x:auto;margin-top:6px"><table class="gc-pc-t" style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;color:#64748b;font-size:11px"><th style="padding:4px 6px">Item</th><th style="padding:4px 6px">Old → proposed</th><th style="padding:4px 6px">Change</th><th style="padding:4px 6px">Source · date</th><th style="padding:4px 6px"></th></tr></thead><tbody>' +
      arr(c.lines).map(function(l){ return lineRow(c, l); }).join('') + '</tbody></table></div></div>';
  });
  var past = cyc.filter(function(c){ return c.state !== 'open'; }).slice(0, 6);
  if (past.length) h += '<details style="margin-top:8px"><summary style="font-size:12px;color:#64748b">Earlier checks</summary><ul style="font-size:12px;margin:6px 0 0;padding-left:18px">' + past.map(function(c){ var u = arr(c.lines).filter(function(l){ return l.state === 'used'; }).length; return '<li>' + esc(PC.cycleLabel(c.id)) + ': ' + arr(c.lines).length + ' item(s), ' + u + ' used' + (c.doneBy ? ' — finished by ' + esc(c.doneBy) : c.note ? ' — ' + esc(c.note) : '') + '</li>'; }).join('') + '</ul></details>';
  return h;
}
function trackTab(){
  var v = ST.v, can = !!v.canTrack, q = s(ST.q).toLowerCase(), h = '';
  var list = arr(v.tracked).filter(function(t){ return !q || (t.name + ' ' + t.group).toLowerCase().indexOf(q) >= 0; });
  h += '<p style="margin:0 0 8px;color:#475569;font-size:13px">The short list the price check watches — ' + arr(v.tracked).length + ' items. An item not in the price book has no price until a real supplier price comes in (link its Home Depot / Lowe\u2019s page on 🏬 Supplier prices).</p>';
  h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px"><input type="search" data-pc-in="q" placeholder="Find an item…" value="' + esc(ST.q) + '" style="' + INP + ';width:min(320px,100%)"></div>';
  if (can) h += '<div data-pc-addrow style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;padding:8px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc"><b style="font-size:12px">＋ Add an item</b><input data-pc-in="name" placeholder="Item name (the price book name if it has it)" value="' + esc(ST.add.name) + '" style="' + INP + ';flex:1 1 220px"><select data-pc-in="group" style="' + INP + '">' + v.groups.map(function(g){ return '<option value="' + g.key + '"' + (ST.add.group === g.key ? ' selected' : '') + '>' + esc(g.label) + '</option>'; }).join('') + '</select><button type="button" data-pc="add" style="' + BTNG + '">Add</button></div>';
  arr(v.groups).forEach(function(g){
    var items = list.filter(function(t){ return t.group === g.key; }); if (!items.length) return;
    h += '<div data-pc-group="' + g.key + '" style="margin:10px 0"><div style="font-weight:800;font-size:13px;margin-bottom:4px">' + esc(g.label) + ' <span style="color:#64748b;font-weight:600">(' + items.length + ' · ' + (g.cadence === 'yearly' ? 'yearly' : 'monthly') + ' by default)</span></div><div style="overflow-x:auto"><table class="gc-pc-t" style="width:100%;border-collapse:collapse;font-size:12.5px"><tbody>' +
      items.map(function(t){ var L = t.latest;
        return '<tr data-pc-item="' + esc(t.id) + '" style="border-top:1px solid #eef2f7"><td style="padding:5px 6px">' + esc(t.name) + (t.pid ? '' : ' <span style="font-size:11px;color:#b45309">not in the price book</span>') + '</td>' +
          '<td style="padding:5px 6px;white-space:nowrap" data-pc-price>' + (t.price != null ? money(t.price) + (t.unit ? '/' + esc(t.unit) : '') : '<span style="color:#64748b">no price yet</span>') + '</td>' +
          '<td style="padding:5px 6px;font-size:11.5px;color:#475569">' + (L ? esc(L.srcLabel) + ' ' + money(L.price) + ' · ' + esc(day(L.date)) : (arr(t.links).length ? 'linked — waiting for the 1st' : 'no supplier link')) + '</td>' +
          '<td style="padding:5px 6px;white-space:nowrap">' + (can ? '<select data-pc-cad="' + esc(t.id) + '" style="' + INP + ';padding:3px 6px;font-size:12px"><option value="monthly"' + (t.cadence !== 'yearly' ? ' selected' : '') + '>monthly</option><option value="yearly"' + (t.cadence === 'yearly' ? ' selected' : '') + '>yearly</option></select> <button type="button" data-pc="remove" data-id="' + esc(t.id) + '" title="Take off the list" style="' + BTN + ';padding:3px 8px;min-height:26px">✖</button>' : esc(t.cadence)) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  });
  return h;
}
function paint(){
  var box = D.getElementById('gc-pc-box'); if (!box) return;
  var h = '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><div style="font-size:17px;font-weight:800">💲 Price check</div><div style="font-size:12px;color:#64748b">Tracked materials · real supplier prices only · nothing changes until you accept it</div></div><button type="button" data-pc="close" style="' + BTN + ';white-space:nowrap">Close</button></div>';
  h += tabs();
  if (ST.msg) h += '<div data-pc-msg style="margin:6px 0;padding:8px 10px;border-radius:8px;background:#f0fdf4;border:1px solid #86efac;font-size:13px">' + esc(ST.msg) + '</div>';
  if (!ST.v) h += '<p style="color:#475569">' + esc(ST.loading ? 'Loading…' : ST.err || 'Loading…') + '</p>';
  else h += ST.tab === 'track' ? trackTab() : checkTab();
  var f = D.activeElement && D.activeElement.getAttribute && D.activeElement.getAttribute('data-pc-in'), pos = f && D.activeElement.selectionStart;
  box.innerHTML = h;
  if (f) { var el = box.querySelector('[data-pc-in="' + f + '"]'); if (el) { el.focus(); try { el.selectionStart = el.selectionEnd = pos; } catch (e) {} } }
}
function decide(c, lines, all){
  ST.busy = 'decide';
  return call({ op: 'decide', cycle: c, lines: lines || {}, all: all || '' }).then(function(j){ ST.busy = '';
    ST.msg = j && j.ok ? (j.used ? '✅ ' + j.used + ' price(s) now in the price book' : '') + (j.kept ? (j.used ? ' · ' : '') + '✖ ' + j.kept + ' kept at the old price' : '') + (j.done ? ' — this check is finished (the To-Do is ticked for everyone).' : '') : 'Could not: ' + s(j && j.error);
    return load(); });
}
function onClick(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-pc]') : null; if (!b) return;
  var a = b.getAttribute('data-pc');
  if (a === 'close') return close();
  if (a === 'tab') { ST.tab = b.getAttribute('data-v'); ST.msg = ''; return paint(); }
  if (a === 'use' || a === 'keep') { var o = {}; o[b.getAttribute('data-l')] = a; b.disabled = true; return decide(b.getAttribute('data-c'), o); }
  if (a === 'useall' || a === 'keepall') { b.disabled = true; return decide(b.getAttribute('data-c'), null, a === 'useall' ? 'use' : 'keep'); }
  if (a === 'build') { b.disabled = true; return call({ op: 'build', kind: b.getAttribute('data-v') }).then(function(j){ ST.msg = j && j.ok ? (j.built && j.built[0] ? j.built[0].lines + ' price(s) to check.' : 'Built.') : 'Could not: ' + s(j && j.error); return load(); }); }
  if (a === 'add') { var n = s(ST.add.name); if (!n) { ST.msg = 'Type the item name first.'; return paint(); }
    return call({ op: 'track', what: 'add', name: n, group: ST.add.group }).then(function(j){ ST.msg = j && j.ok ? '＋ ' + n + ' added.' : 'Could not: ' + s(j && j.error); if (j && j.ok) ST.add.name = ''; return load(); }); }
  if (a === 'remove') { b.disabled = true; return call({ op: 'track', what: 'remove', id: b.getAttribute('data-id') }).then(function(j){ ST.msg = j && j.ok ? '✖ Taken off the tracked list.' : 'Could not: ' + s(j && j.error); return load(); }); }
}
function onInput(ev){ var t = ev.target, k = t.getAttribute('data-pc-in'); if (k === 'q') { ST.q = t.value; paint(); } else if (k === 'name') ST.add.name = t.value; }
function onChange(ev){ var t = ev.target; if (t.getAttribute('data-pc-in') === 'group') ST.add.group = t.value;
  if (t.hasAttribute('data-pc-cad')) call({ op: 'track', what: 'cadence', id: t.getAttribute('data-pc-cad'), cadence: t.value }).then(function(j){ ST.msg = j && j.ok ? 'Cadence saved.' : 'Could not: ' + s(j && j.error); load(); }); }

/* ── the Products button + #pricecheck (DOM only) ── */
function productsBtn(){
  if (D.getElementById('gc-pc-btn')) return;
  var h1 = Array.prototype.filter.call(D.querySelectorAll('main h1'), function(h){ return /^Products\s*\(/.test(h.textContent); })[0]; if (!h1) return;
  var b = D.createElement('button'); b.id = 'gc-pc-btn'; b.type = 'button'; b.textContent = '💲 Price check'; b.style.cssText = BTN + ';margin-left:8px;vertical-align:middle';
  b.addEventListener('click', function(){ open('check'); });
  var after = D.getElementById('gc-sp-btn') || h1; after.insertAdjacentElement('afterend', b);
}
var pend = 0;
function onDom(){ if (pend) return; pend = 1; (W.requestAnimationFrame || function(f){ return setTimeout(f, 50); })(function(){ pend = 0; if (canSee()) productsBtn(); }); }
function fromHash(){ var h = s(W.location.hash); if (/^#pricecheck/.test(h)) open('check'); else if (/^#pricetrack/.test(h)) open('track'); }
function start(){
  try { new MutationObserver(onDom).observe(D.body, { childList: true, subtree: true }); } catch (e) {}
  W.addEventListener('hashchange', fromHash); fromHash(); onDom();
}
W._gcPriceCheck = { mark: '__GC_PATCH_PRICEUPD__', open: open, close: close, load: load, canSee: canSee, state: function(){ return ST; } };
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
