#!/usr/bin/env python3
"""patch SUBTRADES (owner 12/9: the trade buttons had become a messy list of every word a sub typed) — the CRM side. Idempotent.

  · loads /trades-core.js (the ONE master trade list, grouped, English + Spanish, the alias data, the service areas — the same file the
    server and the bid site use) after /invite-fit.js
  · <script id="gc-patch-subtrades">:
      ✅ Approvals — "🧰 New trade typed: X — N subs typed it" (also a new services tag / service area). Open → Map to existing ▾ /
        Add as new trade / Ignore (in the page, no popup windows). By ROLE: the office is the main approver (the item is in its Approvals
        list); Owners and executives may decide too; when no office person is active today the items go to the Owners' Approvals.
        The server (sub-accounts.js trades-review / trades-decide, _lib/tradereview.js) checks the role and logs who decided.
      Subs page — "🧰 Trades" next to "↻ Bring in portal subs": the same grouped master list as a filter (+ service area), each sub's typed
        trades shown under their master trade ("Cmu → Masonry (CMU / brick)"), and the trade review list for those who decide.
      The bid-site sign-up card in ✅ Approvals says "Will be asked to finish: description, service area" when that is missing (patch
        BPAPPR's sheet and row get the line).
    Nothing here is e-mailed or texted; sub-typed text is escaped; no navy.
"""
import sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = os.path.join(ROOT, 'index.html')
src = open(P, encoding='utf-8').read()
orig = src

TAG = '<script src="trades-core.js"></script>   <!-- patch SUBTRADES: the master trade list + service areas (the server and the bid site use the same file) -->'
ANCHOR = '<script src="invite-fit.js"></script>'
if TAG not in src:
    i = src.index(ANCHOR)
    j = src.index('\n', i)
    src = src[:j + 1] + TAG + '\n' + src[j + 1:]

def once(a, b, what):
    global src
    if b in src: return
    assert src.count(a) == 1, 'SUBTRADES %s: %d' % (what, src.count(a))
    src = src.replace(a, b)

# the approval card's "Will be asked to finish" line (patch BPAPPR)
once("""+ (b.vet ? '<div style="margin-top:4px">📨 Joined from a job invite — they already see that job. GrayCo has not checked them yet.</div>' : b.selfSignup ? '<div style="margin-top:4px">🆕 Signed up on their own</div>' : '') + matchLine(b) + P   /* SUBSIGNUP: */""",
     """+ (b.vet ? '<div style="margin-top:4px">📨 Joined from a job invite — they already see that job. GrayCo has not checked them yet.</div>' : b.selfSignup ? '<div style="margin-top:4px">🆕 Signed up on their own</div>' : '') + matchLine(b) + P   /* SUBSIGNUP: */
    + (W._gcStFinishLine ? W._gcStFinishLine(b) : '')   /* patch SUBTRADES: "Will be asked to finish: description, service area" */""", 'sheet line')
once("""function signupTitle(b){ return 'New sub signed up: ' + s(b.company || b.name || b.email) + (arr(b.trades).length ? ' · ' + arr(b.trades).slice(0, 3).join(', ') : '') + (b.name && b.company ? ' · ' + s(b.name) : '') + (b.vet ? ' · 📨 from a job invite — please check' : ''); }""",
     """function signupTitle(b){ return 'New sub signed up: ' + s(b.company || b.name || b.email) + (arr(b.trades).length ? ' · ' + arr(b.trades).slice(0, 3).join(', ') : '') + (b.name && b.company ? ' · ' + s(b.name) : '') + (b.vet ? ' · 📨 from a job invite — please check' : '')
  + (arr(b.finishMissing).length ? ' · Will be asked to finish: ' + arr(b.finishMissing).map(function(x){ return x === 'description' ? 'description' : 'service area'; }).join(', ') : ''); }   /* patch SUBTRADES */""", 'row title')

BLOCK = r'''<script id="gc-patch-subtrades">
/* patch SUBTRADES (owner 12/9) — ONE master trade list (/trades-core.js) and the office's review of new typed trades / services tags /
   service areas. window._gcSubTrades = { refresh(), rows(), items(), sheet(item), panel(), state() } · window._gcStFinishLine(b) */
(function(W){
'use strict';
if (W._gcSubTrades) return;
var D = W.document, FN = '/.netlify/functions/sub-accounts';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return (v == null ? '' : String(v)).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function TC(){ return W._gcTrades || null; }
function warn(e){ try { console.warn('[GC SUBTRADES]', e && e.message || e); } catch (x) {} }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function toast(t, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {} }
function api(body){
  return Promise.resolve().then(function(){ return F().call(W, FN, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return { ok: r.ok && j && j.ok !== false, status: r.status, data: j || {} }; }); });
}
var ST = { items: [], decided: [], route: '', as: '', mine: false, may: null, at: 0, vocab: null, groups: null, areaGroups: null, busy: false };
function refresh(force){
  if (ST.may === false && !force) return Promise.resolve(ST);
  if (ST.busy || (!force && Date.now() - ST.at < 120000)) return Promise.resolve(ST);
  ST.busy = true;
  return api({ action: 'trades-review' }).then(function(r){
    ST.busy = false; ST.at = Date.now();
    if (r.status === 403 || r.status === 401) { ST.may = false; return ST; }
    if (!r.ok) return ST;
    var d = r.data; ST.may = true; ST.items = arr(d.items); ST.decided = arr(d.decided); ST.route = s(d.route); ST.as = s(d.as); ST.mine = !!d.mine; ST.vocab = d.vocab || null;
    ST.groups = arr(d.groups); ST.areaGroups = arr(d.areaGroups);
    try { W._gcTradesVocab = d.vocab || null; } catch (e) {}
    try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {}
    paint();
    return ST;
  }, function(e){ ST.busy = false; warn(e); return ST; });
}
var KIND = { trade: ['🧰', 'New trade typed'], service: ['🏷', 'New services tag typed'], area: ['📍', 'New service area typed'] };
function title(it){ var k = KIND[it.kind] || KIND.trade, n = +it.count || arr(it.subs).length || 1;
  return k[1] + ': "' + s(it.value) + '" — ' + n + ' sub' + (n === 1 ? '' : 's') + ' typed it' + (it.review ? ' · ' + s(it.note || 'not a trade?') : ''); }
/* ✅ Approvals rows: the office's list; with no active office person, the Owners' (route 'owners') */
function rows(sc){
  if (!ST.may) { refresh(false); return []; }
  refresh(false);
  if (!ST.mine) return [];
  return ST.items.map(function(it){ var k = KIND[it.kind] || KIND.trade;
    return { key: 'st:' + s(it.id), id: s(it.id), src: 'st', group: 'bp', kind: 'trade_review', kindL: k[1], icon: k[0], title: k[0] + ' ' + title(it),
      pid: '', job: arr(it.subs).slice(0, 3).map(function(x){ return s(x.company); }).join(', '), pm: '', step: ST.route === 'owners' ? 'admin' : 'office',
      waits: ST.route === 'owners' ? 'the Owners (no office person active today)' : 'the office (Owners / executives may decide too)', since: Date.parse(it.createdAt || 0) || 0, clock: '', amount: 0, mine: true, escalated: false,
      chain: 'Map to existing / Add as new / Ignore', approve: { l: '🧰 Decide', f: function(){ sheet(it); } }, open: null, doc: null, edit: null };
  });
}
function optsTrades(sel){
  var T = TC(); if (!T) return '';
  return T.groups(ST.vocab).map(function(g){ return '<optgroup label="' + esc(g.en) + '">' + g.trades.map(function(t){ return '<option value="' + esc(t.id) + '"' + (t.id === sel ? ' selected' : '') + '>' + esc(t.en) + '</option>'; }).join('') + '</optgroup>'; }).join('');
}
function optsAreas(){
  var T = TC(); if (!T) return '';
  return T.areaGroups(ST.vocab).map(function(g){ return '<optgroup label="' + esc(g.en) + '">' + g.areas.map(function(a){ return '<option value="' + esc(a.id) + '">' + esc(a.en) + '</option>'; }).join('') + '</optgroup>'; }).join('');
}
function optsServices(){ var T = TC(); return (T ? T.SERVICES.concat(arr(ST.vocab && ST.vocab.services)) : []).map(function(x){ return '<option>' + esc(x) + '</option>'; }).join(''); }
function guess(it){ var T = TC(); if (!T || it.kind !== 'trade') return ''; var best = ''; T.TRADES.forEach(function(t){ if (!best && T.norm(it.value).indexOf(T.norm(t.en).split(' ')[0]) > -1) best = t.id; }); return best; }
function sheet(it){
  var old = D.getElementById('gcst-sheet'); if (old) old.remove();
  var m = D.createElement('div'); m.id = 'gcst-sheet'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('data-gc-noac', '1'); m.setAttribute('data-gcst-sheet', s(it.id));
  m.style.cssText = 'position:fixed;inset:0;z-index:100300;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;padding:14px';
  var mapSel = it.kind === 'trade' ? '<select data-gcst-to style="flex:1 1 220px">' + optsTrades(guess(it)) + '</select>' : it.kind === 'area' ? '<select data-gcst-to style="flex:1 1 220px">' + optsAreas() + '</select>' : '<select data-gcst-to style="flex:1 1 220px">' + optsServices() + '</select>';
  var grp = it.kind === 'trade' ? '<select data-gcst-group>' + (TC() ? TC().groups(ST.vocab).map(function(g){ return '<option value="' + esc(g.id) + '">' + esc(g.en) + '</option>'; }).join('') : '') + '</select>'
    : it.kind === 'area' ? '<select data-gcst-group><option value="tn">Tennessee</option><option value="ms">Mississippi</option><option value="ar">Arkansas</option></select>' : '';
  var btn = 'border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;';
  m.innerHTML = '<div role="dialog" aria-label="' + esc((KIND[it.kind] || KIND.trade)[1]) + '" style="background:#fff;border-radius:14px;max-width:620px;width:100%;padding:18px;font:14px/1.5 system-ui;color:#1f2937;max-height:90vh;overflow:auto">'
    + '<div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:17px">' + esc((KIND[it.kind] || KIND.trade)[0] + ' ' + title(it)) + '</b><button type="button" data-gcst="x" aria-label="Close" style="border:0;background:none;font-size:20px;cursor:pointer">✕</button></div>'
    + '<div style="color:#64748b;font-size:13px;margin:4px 0 10px">Typed by: ' + arr(it.subs).map(function(x){ return esc(s(x.company) || 'a sub') + (s(x.typed) && s(x.typed) !== s(it.value) ? ' ("' + esc(x.typed) + '")' : ''); }).join(', ') + '. What they typed stays on their profile whatever you pick.</div>'
    + '<div style="display:grid;gap:12px">'
    + '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px"><b>Map to existing ▾</b><div style="font-size:12px;color:#64748b">It means a trade already on the list — their jobs and invites follow that trade.</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' + mapSel + '<button type="button" data-gcst="map" style="' + btn + 'background:#15803d;color:#fff">Map</button></div></div>'
    + '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:10px"><b>Add as new ' + (it.kind === 'trade' ? 'trade' : it.kind === 'area' ? 'service area' : 'services tag') + '</b><div style="font-size:12px;color:#64748b">Becomes a button on the master list for everyone.</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">'
      + '<input data-gcst-label value="' + esc(s(it.value).charAt(0).toUpperCase() + s(it.value).slice(1)) + '" placeholder="English name" style="flex:1 1 160px">' + (it.kind !== 'service' ? '<input data-gcst-es placeholder="Spanish name (optional)" style="flex:1 1 160px">' : '') + grp
      + '<button type="button" data-gcst="add" style="' + btn + 'background:#b45309;color:#fff">Add</button></div></div>'
    + '<div><button type="button" data-gcst="ignore" style="' + btn + 'background:#fff;color:#1f2937;border:1px solid #cbd5e1">Ignore</button> <span style="font-size:12px;color:#64748b">keeps the text on the sub, never a button</span></div>'
    + '</div><div data-gcst-msg style="margin-top:8px;font-size:13px"></div></div>';
  m.addEventListener('click', function(ev){
    var t = ev.target.closest && ev.target.closest('[data-gcst]'); if (ev.target === m || (t && t.getAttribute('data-gcst') === 'x')) return m.remove(); if (!t) return;
    var op = t.getAttribute('data-gcst'), q = function(sel){ var n = m.querySelector(sel); return n ? n.value : ''; };
    var body = { action: 'trades-decide', id: it.id, op: op };
    if (op === 'map') body.to = [q('[data-gcst-to]')];
    if (op === 'add') { body.label = q('[data-gcst-label]'); body.labelEs = q('[data-gcst-es]'); body.group = q('[data-gcst-group]'); }
    t.disabled = true;
    decide(body).then(function(r){ t.disabled = false; if (r.ok) m.remove(); else { var n = m.querySelector('[data-gcst-msg]'); if (n) n.textContent = s(r.data && r.data.error) || 'Not saved'; } });
  });
  D.body.appendChild(m);
}
function decide(body){
  return api(body).then(function(r){
    if (r.ok) { ST.items = ST.items.filter(function(x){ return x.id !== body.id; }); if (r.data && r.data.vocab) { ST.vocab = r.data.vocab; try { W._gcTradesVocab = ST.vocab; } catch (e) {} }
      toast(body.op === 'ignore' ? '✓ Ignored — the text stays on the sub' : body.op === 'map' ? '✓ Mapped — those subs now match that trade' : '✓ Added to the master list');
      try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {}
      ST.at = 0; refresh(true); }
    else toast(s(r.data && r.data.error) || 'Not saved', true);
    return r;
  });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);
/* the approval card's line */
W._gcStFinishLine = function(b){ var m = arr(b && b.finishMissing); if (!m.length) return '';
  return '<div data-gcst-finish style="margin-top:8px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px">✍️ <b>Will be asked to finish: ' + m.map(function(x){ return x === 'description' ? 'description' : 'service area'; }).join(', ') + '</b> — the next time they sign in, before they see jobs or bid (nothing is e-mailed or texted).</div>'; };

/* ── Subs page: 🧰 Trades — the master list as a filter, typed trades under their master trade, the review list ── */
var UI = { open: false, trade: '', area: '', q: '' };
function subs(){ var c = W._crm || {}, seen = {}; return arr(c.subs).concat(arr(c.vendors).filter(function(r){ return r && (r.isSub || r.portal); })).filter(function(r){ if (!r || r.archived || r.mergedInto || r.isSub === false) return false; var k = s(r.id) || s(r.name); if (seen[k]) return false; seen[k] = 1; return true; }); }
function typedOf(r){ var P = r.portal || {}; return arr(r.trades).concat(s(r.trade).split(/\s*,\s*/)).concat(arr(P.trades)).map(s).filter(function(x, i, a){ return x && a.indexOf(x) === i; }); }
function results(){
  var T = TC(); if (!T) return '';
  var L = subs(), q = s(UI.q).toLowerCase();
  var hit = L.filter(function(r){ var c = T.canon(typedOf(r), ST.vocab);
    if (UI.trade && c.ids.indexOf(UI.trade) < 0) return false;
    if (UI.area) { var P = r.portal || {}, a = T.profileAreas({ serviceArea: s(r.serviceArea || r.area || P.serviceArea), serviceAreas: arr(P.serviceAreas) }, ST.vocab); if (a.ids.indexOf(UI.area) < 0 && a.ids.indexOf('*') < 0) return false; }
    if (q && [r.name, r.company].concat(typedOf(r)).join(' ').toLowerCase().indexOf(q) < 0) return false;
    return true; });
  return '<div class="gcst-m" style="margin:6px 0">' + hit.length + ' sub' + (hit.length === 1 ? '' : 's') + '</div>' + hit.slice(0, 120).map(function(r){
    var c = T.canon(typedOf(r), ST.vocab);
    var how = c.items.map(function(x){ var to = x.ids.map(function(id){ return T.label(id, 'en', ST.vocab); }).join(' + ');
      return x.status === 'master' ? esc(to) : to ? esc(x.typed) + ' → <b>' + esc(to) + '</b>' + (x.review ? ' <span class="gcst-c">check</span>' : '') : esc(x.typed) + ' <span class="gcst-c">' + (x.status === 'ignored' ? 'ignored' : x.status === 'nontrade' ? 'not a trade' : 'waiting for review') + '</span>'; });
    return '<div data-gcst-sub="' + esc(r.id) + '" style="border-top:1px solid #e2e8f0;padding:5px 0"><b>' + esc(r.name || r.company) + '</b> <span class="gcst-m">' + (how.join(' · ') || 'no trade on file') + '</span></div>'; }).join('');
}
function reviewHtml(){
  if (!ST.may || !ST.items.length) return '';
  return '<div data-gcst-review style="margin-top:10px"><b>Waiting for review (' + ST.items.length + ')</b> <span class="gcst-m">' + (ST.route === 'owners' ? 'no office person active today — the Owners decide' : 'the office decides; Owners / executives may too') + '</span>'
    + ST.items.map(function(it){ return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid #e2e8f0;padding:5px 0"><span style="flex:1">' + esc((KIND[it.kind] || KIND.trade)[0] + ' ' + title(it)) + '</span><button type="button" class="gcst-btn" data-gcst-open="' + esc(it.id) + '">Decide</button></div>'; }).join('') + '</div>';
}
function panel(){
  var T = TC(); if (!T) return '';
  return '<div class="gcst-pan" data-gcst-panel><div><b>🧰 Trades</b> <span class="gcst-m">GrayCo\'s master list — what each sub typed is kept and shown under its trade</span></div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px"><input data-gcst-q placeholder="Search company or typed trade…" value="' + esc(UI.q) + '" style="flex:2 1 180px">'
    + '<select data-gcst-trade style="flex:1 1 180px"><option value="">All trades</option>' + optsTrades(UI.trade) + '</select>'
    + '<select data-gcst-area style="flex:1 1 160px"><option value="">Any service area</option>' + optsAreas().replace('value="' + esc(UI.area) + '"', 'value="' + esc(UI.area) + '" selected') + '</select></div>'
    + '<div data-gcst-res>' + results() + '</div>' + reviewHtml() + '</div>';
}
function button(){ return '<span data-gcst-wrap style="display:inline-block;vertical-align:top"><button type="button" class="gcst-btn" data-gcst-toggle aria-expanded="' + UI.open + '">🧰 Trades' + (ST.mine && ST.items.length ? ' (' + ST.items.length + ' to review)' : '') + (UI.open ? ' ▴' : ' ▾') + '</button>' + (UI.open ? panel() : '') + '</span>'; }
function paint(all){ [].forEach.call(D.querySelectorAll(all === false ? '[data-gcst-res]' : '[data-gcst-wrap]'), function(n){ if (all === false) n.innerHTML = results(); else { var t = D.createElement('span'); t.innerHTML = button(); n.innerHTML = t.firstChild ? t.firstChild.innerHTML : ''; } }); }
var CSS = '.gcst-btn{padding:5px 10px;border:1px solid #0f766e;border-radius:7px;background:#f0fdfa;color:#115e59;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px;margin-left:6px}'
  + '.gcst-pan{display:block;margin-top:8px;max-width:980px;border:1px solid #e2e8f0;border-radius:10px;background:#fff;padding:10px 12px;font:12.5px/1.45 Inter,Arial,sans-serif;color:#1f2937;white-space:normal}'
  + '.gcst-pan input,.gcst-pan select{padding:6px 8px;border:1px solid #cbd5e1;border-radius:7px;font:13px Inter,Arial,sans-serif;max-width:100%;box-sizing:border-box}.gcst-m{color:#64748b;font-size:11.5px}'
  + '.gcst-c{display:inline-block;border-radius:999px;padding:0 6px;font:700 10px/1.6 Inter,Arial,sans-serif;background:#fef3c7;color:#92400e}';
(function(){ if (D.getElementById('gc-subtrades-css')) return; var st = D.createElement('style'); st.id = 'gc-subtrades-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); })();
D.addEventListener('click', function(ev){ var t = ev.target; if (!t || !t.closest) return;
  if (t.closest('[data-gcst-toggle]')) { ev.preventDefault(); UI.open = !UI.open; if (UI.open) refresh(true); paint(); return; }
  var o = t.closest('[data-gcst-open]'); if (o) { var it = ST.items.filter(function(x){ return x.id === o.getAttribute('data-gcst-open'); })[0]; if (it) sheet(it); } }, false);
D.addEventListener('input', function(ev){ var t = ev.target; if (t && t.matches && t.matches('[data-gcst-q]')) { UI.q = t.value; paint(false); } }, false);
D.addEventListener('change', function(ev){ var t = ev.target; if (!t || !t.matches) return; if (t.matches('[data-gcst-trade]')) { UI.trade = t.value; paint(false); } else if (t.matches('[data-gcst-area]')) { UI.area = t.value; paint(false); } }, false);
function hook(){
  var PS = W._gcPortalSub; if (!PS || PS.__gcst) return !!(PS && PS.__gcst);
  var b0 = PS.button; PS.button = function(){ return (b0 ? b0.apply(this, arguments) : '') + button(); };
  PS.__gcst = true; return true;
}
(function start(n){ if (hook() || n > 60) return; try { (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ start(n + 1); }, 500); } catch (e) {} })(0);
(W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, function(){ refresh(true); }, 5000);
(W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ if (!D.hidden) refresh(false); }, 120000);
W._gcSubTrades = { refresh: function(){ return refresh(true); }, rows: function(){ return rows({ kind: 'office' }); }, items: function(){ return ST.items.slice(); }, sheet: sheet, panel: panel, decide: decide,
  state: function(){ return { may: ST.may, route: ST.route, as: ST.as, mine: ST.mine, items: ST.items.length, decided: ST.decided.length, ui: Object.assign({}, UI) }; } };
try { console.log('[GC] patch SUBTRADES: the master trade list + the office\'s review of new typed trades — _gcSubTrades.state()'); } catch (e) {}
})(window);
</script>
'''
if 'id="gc-patch-subtrades"' not in src:
    a = src.index('<script id="gc-patch-subacct">')
    src = src[:a] + BLOCK + src[a:]
else:   # an older copy of this block → the current one (same place)
    a = src.index('<script id="gc-patch-subtrades">'); b = src.index('</script>', a) + len('</script>\n')
    src = src[:a] + BLOCK + src[b:]

if src != orig:
    open(P, 'w', encoding='utf-8').write(src)
    print('patch SUBTRADES: applied')
else:
    print('patch SUBTRADES: already applied')
