<script id="gc-patch-portalsubs">
/* patch PORTALSUBS (owner 12/1: "all these new subs signed in the portal — all their info should be in my Subs tab, all documents, phone
   numbers etc, it's not" · then "now the subs are on here … took a minute or 2"). The Subs sync above (window._gcBidSubs) now also reads
   every portal account (sub-accounts.js crm-feed: pending / approved / suspended, subs AND suppliers, team, papers, last sign-in, bids)
   and merges it with sub-match.js portalApply — the same one writer of the Subs list, the same save. This block is what the Subs tab shows:
     • under each name: 🔗 Portal status (⏳ pending / ✅ approved / ⛔ suspended), "new from portal", 📎 papers, "portal says …";
     • on the sub's page: the portal account (sign-up, last sign-in, bids / quotes, service area, team), every paper with its expiry and an
       Open button (a link signed on demand — the file stays in the portal), and "portal says X" beside any value staff typed differently;
     • "↻ Bring in portal subs (N new, M updated)" (owners / office): runs the sync now and lists what changed. Idempotent.
   When it runs: the moment the Subs tab opens (at most every 20 s), on the CRM's start (6 s), when the cloud marker gc_kv
   "gc_portal_subs_sig" changes on the live feed (the server writes it when a sign-up / profile / paper is saved — no new timers), and the
   old 10-minute tick. Also the 🛡 Sub compliance table: every cell keeps its content inside its column (long trades → 2 lines + "+N more").
   window._gcPortalSub = { chips(rec), detail(rec), button(), trades(text), open(userId, docId), onSig(), state() } */
(function(W){
'use strict';
if (W._gcPortalSub) return;
var D = W.document, ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PORTALSUBS]', e && e.message || e); } catch (x) {} }
function staff(){ try { if (W._gcIsOfficeFull && W._gcIsOfficeFull()) return true; } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function toast(m, bad){ try { if (W._gcToast) return W._gcToast(m, bad); } catch (e) {} try { console.log('[GC PORTALSUBS] ' + m); } catch (e) {} }
function day(v){ var d = s(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''; try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return d; } }
function daysTo(d){ d = s(d).slice(0, 10); if (!d) return null; return Math.round((Date.parse(d + 'T12:00:00') - Date.parse(new Date().toISOString().slice(0, 10) + 'T12:00:00')) / 864e5); }
var STAT = { pending: ['⏳', 'pending', 'p'], approved: ['✅', 'approved', 'a'], suspended: ['⛔', 'suspended', 'x'] };
var SAYS = { company: 'Company', contact: 'Contact', contactTitle: 'Title', phone: 'Phone', email: 'E-mail', address: 'Address', city: 'City', state: 'State', zip: 'ZIP', web: 'Website', dba: 'DBA',
  serviceArea: 'Service area', license: 'License #', trade: 'Trades', insExp: 'GL insurance expires', wcExp: 'Workers\' comp expires', licenseExp: 'License expires' };
var CSS = '.gcps-chips{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px}.gcps-c{display:inline-block;border-radius:999px;padding:1px 7px;font:700 10px/1.5 Inter,Arial,sans-serif;background:#eef2f7;color:#334155;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}'
  + '.gcps-c.p{background:#fef3c7;color:#92400e}.gcps-c.a{background:#dcfce7;color:#166534}.gcps-c.x{background:#fee2e2;color:#991b1b}.gcps-c.n{background:#e0f2fe;color:#075985}.gcps-c.d{background:#fff7ed;color:#9a3412}'
  + '.gcps-box{border:1px solid #cbd5e1;border-left:4px solid #0891b2;border-radius:8px;padding:10px 12px;margin-top:12px;background:#f8fafc;color:#1f2937;font:12.5px/1.45 Inter,Arial,sans-serif}'
  + '.gcps-box h4{margin:0 0 6px;font-size:13px}.gcps-box .m{color:#64748b;font-size:11.5px}.gcps-box table{width:100%;border-collapse:collapse;margin-top:6px;table-layout:fixed}'
  + '.gcps-box td,.gcps-box th{padding:5px 6px;border-bottom:1px solid #e2e8f0;text-align:left;vertical-align:top;overflow-wrap:anywhere;font-size:12px}.gcps-box th{font-size:10px;text-transform:uppercase;color:#64748b}'
  + '.gcps-box button,.gcps-btn{padding:5px 10px;border:1px solid #0891b2;border-radius:7px;background:#ecfeff;color:#155e75;font:700 12px Inter,Arial,sans-serif;cursor:pointer;min-height:30px}'
  + '.gcps-says{background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:6px 8px;margin:6px 0}.gcps-says div{margin:2px 0}'
  + '.gcps-res{margin-top:6px;max-width:520px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:6px 9px;font:12px/1.4 Inter,Arial,sans-serif;color:#134e4a}.gcps-res.bad{background:#fef2f2;border-color:#fecaca;color:#991b1b}'
  + '.gcps-tr{cursor:default}.gcps-trl{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere}.gcps-tr.open .gcps-trl{display:block;-webkit-line-clamp:unset}'
  + '.gcps-more{display:block;color:#0e7490;font-weight:700;font-size:10.5px;cursor:pointer}.gcps-tr.open .gcps-more{display:none}'
  /* 🛡 Sub compliance (the Subs tab's table): fixed columns that a person's resize keeps (patch PROJTBL's !important widths win), every
     cell clips / wraps its own content, inputs fill their cell, the box scrolls sideways on a phone */
  + '.gc-subcomp-wrap{max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}'
  + 'table.gc-subcomp{table-layout:fixed;min-width:1180px}'
  + 'table.gc-subcomp>thead>tr>th,table.gc-subcomp>tbody>tr>td{overflow:hidden;box-sizing:border-box;vertical-align:top}'
  + 'table.gc-subcomp>thead>tr>th{text-overflow:ellipsis}'
  + 'table.gc-subcomp.gc-subcomp>tbody>tr>td,table.gc-subcomp.gc-subcomp>tbody>tr>td b,table.gc-subcomp.gc-subcomp>tbody>tr>td span,table.gc-subcomp.gc-subcomp>tbody>tr>td div{white-space:normal!important;overflow-wrap:anywhere!important;word-break:normal!important}'   /* another patch makes every cell nowrap */
  + 'table.gc-subcomp>tbody>tr>td *{max-width:100%;box-sizing:border-box}'
  + 'table.gc-subcomp>tbody>tr>td input{width:100%!important;min-width:0!important}'
  + 'table.gc-subcomp>tbody>tr>td button{white-space:normal;min-width:0}'
  + 'table.gc-subcomp>thead>tr>th:nth-child(1){width:180px}table.gc-subcomp>thead>tr>th:nth-child(2){width:170px}table.gc-subcomp>thead>tr>th:nth-child(3){width:120px}'
  + 'table.gc-subcomp>thead>tr>th:nth-child(4){width:120px}table.gc-subcomp>thead>tr>th:nth-child(5){width:130px}table.gc-subcomp>thead>tr>th:nth-child(6){width:110px}'
  + 'table.gc-subcomp>thead>tr>th:nth-child(n+7):nth-child(-n+12){width:62px}table.gc-subcomp>thead>tr>th:nth-child(13){width:150px}table.gc-subcomp>thead>tr>th:nth-child(14){width:78px}';
function css(){ if (D.getElementById('gc-portalsubs-css')) return; var st = D.createElement('style'); st.id = 'gc-portalsubs-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
css();

/* ── the name cell: chips ── */
function chips(w){
  try {
    var P = w && w.portal; if (!P && low(w && w.source) !== 'portal') return '';
    var st = STAT[P && P.status] || STAT.pending, docs = arr(P && P.docs).filter(function(d){ return !d.rejected; }), says = Object.keys((w && w.portalSays) || {});
    return '<div class="gcps-chips" data-gcps-chips="' + esc(w.id) + '"><span class="gcps-c ' + st[2] + '" title="Their account on the GrayCo sub portal">' + st[0] + ' Portal ' + st[1] + '</span>'
      + (low(w.source) === 'portal' ? '<span class="gcps-c n">new from portal</span>' : '')
      + (P && P.role === 'supplier' ? '<span class="gcps-c">supplier</span>' : '')
      + (docs.length ? '<span class="gcps-c" title="Papers they uploaded in the portal">📎 ' + docs.length + ' paper' + (docs.length === 1 ? '' : 's') + '</span>' : '')
      + (says.length ? '<span class="gcps-c d" title="' + esc(says.map(function(k){ return (SAYS[k] || k) + ': ' + w.portalSays[k]; }).join(' · ')) + '">portal says ' + says.length + ' differ' + (says.length === 1 ? 's' : '') + '</span>' : '')
      + '</div>';
  } catch (e) { warn(e); return ''; }
}
/* ── the trade cell: 2 lines, "+N more", the whole list on hover / tap ── */
function trades(t){
  var all = s(t).split(/\s*[,;]\s*/).filter(Boolean); if (!all.length) return '—';
  var shown = all.slice(0, 4), more = all.length - shown.length;
  return '<div class="gcps-tr" title="' + esc(all.join(', ')) + '"><span class="gcps-trl" data-gcps-full="' + esc(all.join(', ')) + '">' + esc(more ? shown.join(', ') : all.join(', ')) + '</span>'
    + (more ? '<span class="gcps-more" data-gcps-more>… +' + more + ' more</span>' : '') + '</div>';
}
/* ── the sub's page: the portal account ── */
function expChip(d){ var n = daysTo(d.exp); if (d.exempt) return '<span class="gcps-c a">exempt</span>'; if (n === null) return '<span class="m">no expiry</span>';
  return esc(day(d.exp)) + ' ' + (n < 0 ? '<span class="gcps-c x">expired</span>' : n <= 30 ? '<span class="gcps-c p">expires in ' + n + ' d</span>' : '<span class="gcps-c a">current</span>'); }
function detail(w){
  try {
    var P = w && w.portal; if (!P) return '';
    var st = STAT[P.status] || STAT.pending, says = (w && w.portalSays) || {}, sk = Object.keys(says);
    var h = '<div class="gcps-box" data-gcps-detail="' + esc(w.id) + '"><h4>🔗 Portal account <span class="gcps-c ' + st[2] + '">' + st[0] + ' ' + st[1] + '</span>' + (P.role === 'supplier' ? ' <span class="gcps-c">supplier</span>' : '') + '</h4>'
      + '<div class="m">Signed up ' + (day(P.signupAt) || '—') + (P.approvedAt ? ' · approved ' + day(P.approvedAt) : '') + ' · last sign-in ' + (P.lastSignInAt ? day(P.lastSignInAt) : 'never')
      + ' · ' + (+P.bids || 0) + ' bid' + (+P.bids === 1 ? '' : 's') + (P.quotes ? ' · ' + P.quotes + ' quote' + (P.quotes === 1 ? '' : 's') : '') + (P.emailUnconfirmed ? ' · ✉️ e-mail not confirmed yet' : '') + '</div>'
      + ((w.serviceArea || P.yearsInBusiness || P.numEmployees) ? '<div class="m">' + [w.serviceArea ? 'Service area: ' + esc(w.serviceArea) : '', P.yearsInBusiness ? P.yearsInBusiness + ' yrs in business' : '', P.numEmployees ? P.numEmployees + ' employees' : ''].filter(Boolean).join(' · ') + '</div>' : '');
    if (sk.length) h += '<div class="gcps-says" data-gcps-says><b>Portal says something different</b> <span class="m">(what you typed stays; theirs is shown here)</span>'
      + sk.map(function(k){ return '<div><b>' + esc(SAYS[k] || k) + ':</b> ' + esc(s(w[k]) || '—') + ' — <i>portal says</i> <b data-gcps-say="' + esc(k) + '">' + esc(/Exp$/.test(k) ? day(says[k]) : says[k]) + '</b></div>'; }).join('') + '</div>';
    var team = arr(P.team);
    if (team.length) h += '<div style="margin-top:6px"><b>👥 Team on the portal</b>' + team.map(function(m){ return '<div class="m">' + esc(m.name || '—') + (m.email ? ' · ' + esc(m.email) : '') + (m.phone ? ' · ' + esc(m.phone) : '') + (m.status && m.status !== 'active' ? ' · ' + esc(m.status) : '') + '</div>'; }).join('') + '</div>';
    var docs = arr(P.docs);
    h += '<div style="margin-top:8px"><b>📎 Papers in their portal</b>' + (docs.length ? '<table><thead><tr><th style="width:34%">Paper</th><th style="width:28%">File</th><th style="width:24%">Expires</th><th style="width:14%"></th></tr></thead><tbody>'
      + docs.map(function(d){ return '<tr data-gcps-doc-row="' + esc(d.id) + '"><td>' + esc(d.label || d.kind) + (d.rejected ? ' <span class="gcps-c x">denied</span>' : '') + '<div class="m">uploaded ' + (day(d.at) || '—') + '</div></td><td>' + esc(d.name || '—') + '</td><td>' + (d.kind === 'w9' || d.kind === 'other' ? (d.exp ? expChip(d) : '<span class="m">—</span>') : expChip(d)) + '</td><td>'
        + (d.file ? '<button type="button" data-gcps-doc="' + esc(d.id) + '" data-gcps-uid="' + esc(P.userId) + '">Open</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>'
      : '<div class="m">None uploaded yet.</div>') + '</div>'
      + '<div class="m" style="margin-top:6px">From their portal account — Open makes a link to their file for an hour (nothing is copied). Synced ' + (day(P.syncedAt) || '—') + '.</div></div>';
    return h;
  } catch (e) { warn(e); return ''; }
}
function open(uid, docId){
  var win = null; try { win = W.open('', '_blank'); } catch (e) {}
  return Promise.resolve().then(function(){ return F().call(W, '/.netlify/functions/sub-accounts', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'doc-link', id: uid, docId: docId }) }); })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || !j.ok || !j.url) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); })
    .then(function(j){ if (win && !win.closed) win.location.href = j.url; else W.open(j.url, '_blank'); return j; },
      function(e){ try { if (win) win.close(); } catch (x) {} toast('Could not open that paper: ' + s(e && e.message), true); return { error: s(e && e.message) }; });
}

/* ── ↻ Bring in portal subs (N new, M updated) ── */
var UI = { shown: null, busy: false, autoAt: 0 };
function counts(){ var P = W._gcBidSubs && W._gcBidSubs.portal ? W._gcBidSubs.portal() : null; return P; }
function resHtml(){
  var r = UI.shown; if (!r) return '';
  if (r.error) return '<div class="gcps-res bad" data-gcps-res>' + esc(r.error) + '</div>';
  var ch = arr(r.changes);
  return '<div class="gcps-res" data-gcps-res><b>' + (r.added || 0) + ' new, ' + (r.updated || 0) + ' updated</b>' + (ch.length ? '' : ' — everything from the portal is already here.')
    + ch.slice(0, 12).map(function(c){ return '<div>' + (c.isNew ? '➕ ' : '✏️ ') + esc(c.name) + ' <span style="color:#64748b">— ' + esc(arr(c.what).slice(0, 6).join(', ')) + '</span></div>'; }).join('')
    + (ch.length > 12 ? '<div>… and ' + (ch.length - 12) + ' more</div>' : '') + (arr(r.review).length ? '<div>🔗 ' + r.review.length + ' look like a sub you have — not merged on their own (✅ Approvals → Same sub?).</div>' : '') + '</div>';
}
function label(){ var P = counts(); return UI.busy ? '↻ Bringing in portal subs…' : '↻ Bring in portal subs' + (P ? ' (' + (P.added || 0) + ' new, ' + (P.updated || 0) + ' updated)' : ''); }
function button(){
  try {
    if (!staff()) return '';
    if (!UI.busy && W._gcBidSubs && Date.now() - UI.autoAt > 20000) { UI.autoAt = Date.now(); later(function(){ auto('subs-tab'); }, 30); }   /* the Subs tab opened: bring them in now */
    return '<span data-gcps-wrap style="display:inline-block;vertical-align:top"><button type="button" class="gcps-btn" data-gcps-run title="Every sub / supplier account on the GrayCo portal → this list (new ones added, blanks filled, papers linked; what you typed is never changed)"' + (UI.busy ? ' disabled' : '') + '>' + esc(label()) + '</button>' + resHtml() + '</span>';
  } catch (e) { warn(e); return ''; }
}
function repaint(){ [].forEach.call(D.querySelectorAll('[data-gcps-wrap]'), function(w){ var t = D.createElement('span'); t.innerHTML = button(); var n = t.firstChild; if (n) w.innerHTML = n.innerHTML; }); }
function auto(why){ if (!W._gcBidSubs || !W._gcBidSubs.run) return; W._gcBidSubs.run({ force: true, why: why }).then(function(){ repaint(); }, warn); }
function press(){
  if (UI.busy || !W._gcBidSubs) return; UI.busy = true; UI.autoAt = Date.now(); repaint();
  return W._gcBidSubs.run({ force: true, why: 'button' }).then(function(r){
    UI.busy = false; var P = counts();
    UI.shown = r && r.error && !(r.portal) ? { error: 'Not brought in: ' + r.error } : (r && r.portal) || P || { added: 0, updated: 0, changes: [] };
    repaint(); return UI.shown;
  }, function(e){ UI.busy = false; UI.shown = { error: s(e && e.message) || 'Not brought in.' }; repaint(); });
}
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var b = t.closest('[data-gcps-run]'); if (b) { ev.preventDefault(); press(); return; }
  var d = t.closest('[data-gcps-doc]'); if (d) { ev.preventDefault(); open(d.getAttribute('data-gcps-uid'), d.getAttribute('data-gcps-doc')); return; }
  var m = t.closest('.gcps-tr'); if (m && (t.closest('[data-gcps-more]') || m.classList.contains('open'))) { m.classList.toggle('open'); }
}, false);

/* ── the live feed: the server's marker row → bring the change in (debounced) ── */
var SIG = { at: '', t: null, n: 0, client: null, ch: null };
function onSig(at){
  if (at && at === SIG.at) return; SIG.at = at || String(Date.now()); SIG.n++;
  if (!staff() || SIG.t) return;
  SIG.t = later(function(){ SIG.t = null; UI.autoAt = Date.now(); auto('portal-change'); }, 1500);
}
function listen(){
  try {
    if (SIG.ch || !W.supabase || typeof W.supabase.createClient !== 'function' || !staff()) return false;
    var A = W.__GC_AUTH__; if (!A || !A.email || !A.email()) return false;
    var u = '', k = ''; try { u = localStorage.getItem('grayco_sb_url') || ''; k = localStorage.getItem('grayco_sb_key') || ''; } catch (e) {}
    u = (u || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); k = k || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImllZW9uaHBmYWhtd3dlY2l6ZHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNTU2MDgsImV4cCI6MjA4ODgzMTYwOH0.imxBPB0xD4LKy40smBWSUq27iwpCy6fEOMtVx8Cu8ls';
    SIG.client = W.supabase.createClient(u, k, { realtime: { params: { eventsPerSecond: 5 } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'gc-live-ps' } });
    SIG.ch = SIG.client.channel('gc-portal-subs');
    SIG.ch.on('postgres_changes', { event: '*', schema: 'public', table: 'gc_kv', filter: 'key=eq.gc_portal_subs_sig' }, function(ev){ var r = ev && (ev.new || ev.record) || {}; onSig(s(r.value && r.value.at) || s(r.updated_at)); });
    SIG.ch.subscribe();
    return true;
  } catch (e) { SIG.ch = null; warn(e); return false; }
}
/* try to start the listener a few times while the CRM signs in (no polling of the cloud: only this page's own state is looked at) */
(function start(n){ if (listen() || n > 40) return; later(function(){ start(n + 1); }, 3000); })(0);

W._gcPortalSub = { chips: chips, detail: detail, button: button, trades: trades, open: open, onSig: onSig, press: press, repaint: repaint,
  state: function(){ return { ui: Object.assign({}, UI), sig: { at: SIG.at, n: SIG.n, live: !!SIG.ch }, last: counts() }; } };
try { console.log('[GC] patch PORTALSUBS: portal sign-ups / papers → Subs (↻ Bring in portal subs) — _gcPortalSub.state()'); } catch (e) {}
})(window);
</script>
