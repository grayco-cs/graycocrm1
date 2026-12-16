/* bidlevel-ui.js — patch BIDLEVEL: ⚖ LEVEL BIDS in the CRM (staff only). index.html loads it after /bidlevel-core.js.
   Where: 🏗 Bid portal → a job → 📊 Sub bids (📊 All bids) → each trade's header → ⚖ Level bids. Console: window._gcBidLevel.open(jobId, trade)
   One job + one trade: every sub's bid side by side against the scope checklist —
     · each cell: Included / Excluded / Not mentioned / Allowance / Alternate (a first guess read from the sub's own words, marked "auto";
       a person's pick wins) · MISSING SCOPE in red (Excluded / Not mentioned / Alternate)
     · PLUGS: typed by staff for a missing item — one value for the row (every bid missing it) or the cell's own; blank until entered,
       never invented · LEVELED TOTAL = base bid + plugs; an incomplete total (a plug still blank) is never called the low bid
     · ⬇ Low leveled bid, spread %, 📉 / 📈 outliers vs the median (the plans-to-bid alert's own % settings)
     · each sub's qualifications / exclusions as written; a staff note per bid · 🏆 Award = the existing award flow (📊 All bids confirm sheet)
     · 🖨 Print / PDF: a landscape owner-review sheet.
   The data comes only from bid-hub (?level= / op 'level'), which answers GrayCo staff only. No timers, no polling, nothing sent to anyone. */
(function(W){
'use strict';
if (W._gcBidLevel) return;
var D = W.document, MARK = '__GC_PATCH_BIDLEVEL__';
function C(){ return W._gcBidLevelCore; }
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null || !isFinite(n) ? '—' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function plain(n){ return n == null || !isFinite(n) ? '' : String(Math.round(n * 100) / 100); }
function pct(n){ return n == null || !isFinite(n) ? '—' : (n > 0 ? '+' : '') + n.toFixed(1) + '%'; }
function warn(e){ try { console.warn('[GC BIDLEVEL]', e && e.message || e); } catch (x) {} }
function toast(m, bad){
  try { var S = W._gcSys; if (S && S.toast) return S.toast(m, bad); } catch (e) {}
  var t = D.getElementById('gc-lvl-toast'); if (!t) { t = D.createElement('div'); t.id = 'gc-lvl-toast'; t.setAttribute('role', 'status'); D.body.appendChild(t); }
  t.textContent = m; t.className = bad ? 'bad on' : 'on';
  var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout; ST.call(W, function(){ t.className = ''; }, 3200);
}
function fn(path, body){
  var S = W._gcSys; if (S && S.fn) return S.fn(path, body);
  return W.fetch('/.netlify/functions/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok) throw new Error(j.error || ('The server answered ' + r.status)); return j; }); });
}

var UI = { jobId: '', trade: '', data: null, state: null, err: '', busy: false, edit: '', showRemoved: false };
var SRC = { package: 'bid package', plans: 'plans reading', takeoff: 'takeoff', staff: 'added by staff' };

function css(){
  if (D.getElementById('gc-lvl-css')) return;
  var st = D.createElement('style'); st.id = 'gc-lvl-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = ''
    + '#gc-lvl{--lv-tx:#1f2937;--lv-tx2:#6b7280;--lv-bd:#e5e7eb;--lv-bg:#fff;--lv-soft:#f9fafb;--lv-red:#b91c1c;--lv-redbg:#fee2e2;--lv-grn:#166534;--lv-grnbg:#dcfce7;--lv-amb:#92400e;--lv-ambbg:#fef3c7;--lv-blu:#1d4ed8;'
    + 'position:fixed;inset:0;z-index:100060;background:var(--lv-bg);color:var(--lv-tx);overflow:auto;font:14px/1.4 Inter,system-ui,Arial,sans-serif;-webkit-text-size-adjust:100%}'
    + '#gc-lvl *{box-sizing:border-box}#gc-lvl .lv-in{max-width:1500px;margin:0 auto;padding:14px 16px 60px}'
    + '#gc-lvl .lv-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--lv-bd);padding-bottom:10px;margin-bottom:12px}'
    + '#gc-lvl h2{margin:0;font-size:19px;line-height:1.25}#gc-lvl .lv-sub{color:var(--lv-tx2);font-size:12.5px;margin-top:2px}'
    + '#gc-lvl button,#gc-lvl .lv-btn{border:1px solid #d1d5db;background:#fff;color:var(--lv-tx);border-radius:8px;padding:7px 11px;font:600 13px Inter,system-ui,Arial,sans-serif;cursor:pointer;min-height:36px}'
    + '#gc-lvl button:hover{background:var(--lv-soft)}#gc-lvl button:disabled{opacity:.5;cursor:default}#gc-lvl button.gold{background:#d4a017;border-color:#b8860b;color:#1f1300}#gc-lvl button.sm{padding:3px 7px;min-height:28px;font-size:12px}'
    + '#gc-lvl .lv-acts{display:flex;gap:6px;flex-wrap:wrap}'
    + '#gc-lvl .lv-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:0 0 12px}'
    + '#gc-lvl .lv-card{border:1px solid var(--lv-bd);border-radius:10px;padding:9px 12px;background:var(--lv-soft)}#gc-lvl .lv-card .k{font-size:11.5px;color:var(--lv-tx2);text-transform:uppercase;letter-spacing:.03em;font-weight:700}'
    + '#gc-lvl .lv-card .v{font-size:18px;font-weight:800;margin-top:2px}#gc-lvl .lv-card .d{font-size:12px;color:var(--lv-tx2)}#gc-lvl .lv-card.good{background:var(--lv-grnbg);border-color:#86efac}#gc-lvl .lv-card.bad{background:var(--lv-redbg);border-color:#fca5a5}'
    + '#gc-lvl .lv-note{font-size:12.5px;color:var(--lv-tx2);margin:0 0 10px}#gc-lvl .lv-warn{background:var(--lv-ambbg);border:1px solid #fcd34d;color:var(--lv-amb);border-radius:10px;padding:8px 12px;margin:0 0 10px;font-size:13px}'
    + '#gc-lvl .lv-wrap{overflow:auto;border:1px solid var(--lv-bd);border-radius:10px;max-width:100%}'
    + '#gc-lvl table{border-collapse:separate;border-spacing:0;width:100%;min-width:640px}#gc-lvl th,#gc-lvl td{border-bottom:1px solid var(--lv-bd);border-right:1px solid var(--lv-bd);padding:7px 8px;vertical-align:top;text-align:left;font-size:13px}'
    + '#gc-lvl thead th{background:var(--lv-soft);position:sticky;top:0;z-index:2}#gc-lvl .lv-item{position:sticky;left:0;background:#fff;z-index:1;min-width:220px;max-width:300px}#gc-lvl thead .lv-item{z-index:3;background:var(--lv-soft)}'
    + '#gc-lvl .lv-plug{min-width:110px;width:120px}#gc-lvl .lv-col{min-width:170px}#gc-lvl .lv-col.low{background:#f0fdf4}#gc-lvl th.lv-col .co{font-weight:800;font-size:14px}'
    + '#gc-lvl .tag{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800;margin:2px 4px 0 0;white-space:nowrap}#gc-lvl .tag.low{background:#16a34a;color:#fff}#gc-lvl .tag.aw{background:var(--lv-grnbg);color:var(--lv-grn)}'
    + '#gc-lvl .tag.sel{background:#e0f2fe;color:#075985}#gc-lvl .tag.olow{background:#ffedd5;color:#9a3412}#gc-lvl .tag.ohigh{background:#ede9fe;color:#5b21b6}#gc-lvl .tag.inc{background:var(--lv-ambbg);color:var(--lv-amb)}'
    + '#gc-lvl td.c{min-width:170px}#gc-lvl td.c.miss{background:var(--lv-redbg)}#gc-lvl td.c.inc{background:#f0fdf4}#gc-lvl td.c.allow{background:var(--lv-ambbg)}'
    + '#gc-lvl td.c select{width:100%;font:inherit;font-size:12.5px;padding:4px;border:1px solid #d1d5db;border-radius:6px;background:#fff;min-height:32px}'
    + '#gc-lvl .miss-t{color:var(--lv-red);font-weight:800;font-size:11.5px;margin-top:3px}#gc-lvl .why{color:var(--lv-tx2);font-size:11.5px;margin-top:3px;overflow-wrap:anywhere}'
    + '#gc-lvl input.pl{width:100%;font:inherit;font-size:12.5px;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;margin-top:4px;min-height:30px}#gc-lvl input.pl.need{border-color:#f87171;background:#fff}'
    + '#gc-lvl .it-t{font-weight:600}#gc-lvl .it-s{font-size:11px;color:var(--lv-tx2)}#gc-lvl tr.gap .lv-item{box-shadow:inset 3px 0 0 #ef4444}#gc-lvl .it-a{display:flex;gap:4px;margin-top:4px;flex-wrap:wrap}'
    + '#gc-lvl tfoot td,#gc-lvl tfoot th{background:var(--lv-soft);font-size:13px}#gc-lvl tfoot .lv-item{background:var(--lv-soft)}#gc-lvl tr.tot td{font-size:15px;font-weight:800}#gc-lvl tr.tot td.low{background:var(--lv-grnbg);color:var(--lv-grn)}'
    + '#gc-lvl .q{font-size:12px;max-height:180px;overflow:auto;white-space:normal}#gc-lvl .q ul{margin:0;padding-left:16px}#gc-lvl .q li{margin:1px 0}#gc-lvl textarea{width:100%;min-height:54px;font:inherit;font-size:12.5px;border:1px solid #d1d5db;border-radius:6px;padding:5px}'
    + '#gc-lvl .lv-add{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}#gc-lvl .lv-add input{flex:1;min-width:200px;font:inherit;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;min-height:36px}'
    + '#gc-lvl .lv-leg{display:flex;flex-wrap:wrap;gap:10px;font-size:12px;color:var(--lv-tx2);margin:6px 0 10px}#gc-lvl .lv-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:4px;border:1px solid var(--lv-bd)}'
    + '#gc-lvl .po{display:none}#gc-lvl .lv-removed{font-size:12.5px;margin:8px 0}#gc-lvl .lv-removed li{margin:3px 0}'
    + '#gc-lvl-toast{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#fff;color:#1f2937;border:1px solid #e5e7eb;box-shadow:0 6px 24px rgba(0,0,0,.15);border-radius:10px;padding:9px 14px;font:600 13px Inter,Arial,sans-serif;z-index:100100;display:none;max-width:90vw}'
    + '#gc-lvl-toast.on{display:block}#gc-lvl-toast.bad{border-color:#fca5a5;color:#991b1b}'
    + '@media (max-width:640px){#gc-lvl .lv-in{padding:10px 16px 60px}#gc-lvl h2{font-size:17px}#gc-lvl .lv-item{min-width:150px;max-width:170px}#gc-lvl .lv-col,#gc-lvl td.c{min-width:150px}#gc-lvl .lv-sum{grid-template-columns:1fr 1fr}#gc-lvl .lv-card .v{font-size:16px}}'
    + '@media print{@page{size:landscape;margin:10mm}html.gc-lvl-print body>*:not(#gc-lvl){display:none!important}html.gc-lvl-print #gc-lvl{position:static;overflow:visible}'
    + '#gc-lvl .np{display:none!important}#gc-lvl .po{display:inline}#gc-lvl div.po{display:block}#gc-lvl select,#gc-lvl input.pl,#gc-lvl textarea{display:none!important}#gc-lvl .lv-wrap{overflow:visible;border:0}'
    + '#gc-lvl .lv-item,#gc-lvl thead th{position:static}#gc-lvl table{min-width:0;font-size:10.5px}#gc-lvl th,#gc-lvl td{padding:4px 5px;font-size:10.5px}#gc-lvl .q{max-height:none;overflow:visible}'
    + '#gc-lvl td.c.miss,#gc-lvl .tag,#gc-lvl tr.tot td.low,#gc-lvl td.c.allow,#gc-lvl td.c.inc,#gc-lvl .lv-card{-webkit-print-color-adjust:exact;print-color-adjust:exact}#gc-lvl tr{break-inside:avoid}}';
  D.head.appendChild(st);
}

function shell(){
  var m = D.getElementById('gc-lvl');
  if (!m) { css(); m = D.createElement('div'); m.id = 'gc-lvl'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Bid leveling');
    m.innerHTML = '<div class="lv-in"></div>'; m.addEventListener('click', onClick); m.addEventListener('change', onChange); m.addEventListener('keydown', onKey); D.body.appendChild(m); }
  return m.querySelector('.lv-in');
}
function close(){ var m = D.getElementById('gc-lvl'); if (m) m.remove(); D.documentElement.classList.remove('gc-lvl-print'); UI.data = null; UI.state = null; UI.edit = ''; }

function open(jobId, trade){
  if (!C()) { toast('The leveling page is still loading — try again in a moment.', true); return Promise.resolve(null); }
  UI.jobId = s(jobId); UI.trade = s(trade); UI.data = null; UI.state = null; UI.err = ''; UI.edit = ''; UI.showRemoved = false;
  draw(); return load();
}
function load(){
  return fn('bid-hub?level=' + encodeURIComponent(UI.jobId) + '&trade=' + encodeURIComponent(UI.trade)).then(function(r){ UI.data = r; UI.state = r.state || C().emptyState(UI.jobId, UI.trade); UI.err = ''; draw(); return r; },
    function(e){ UI.err = s(e && e.message) || 'Could not load the bids.'; draw(); return null; });
}

/* the list in use: the staff's saved list, else the candidates (not saved until the first change) */
function saved(){ return !!(UI.state && Array.isArray(UI.state.items)); }
function itemsInUse(){ return saved() ? C().activeItems(UI.state) : arr(UI.data && UI.data.candidates && UI.data.candidates.items); }
function canEdit(){ return !!(UI.data && UI.data.me && UI.data.me.canEdit); }
function canAward(){ return !!(UI.data && UI.data.me && UI.data.me.canAward); }

/* one save: the change applied here first (same rules as the server), then sent; a refusal reloads */
function send(ops){
  if (!canEdit()) { toast('Only an admin, an Executive, the office, an estimator, a PM or an APM changes a leveling.', true); return Promise.resolve(false); }
  if (!saved()) ops = [{ op: 'items.seed', items: arr(UI.data.candidates && UI.data.candidates.items) }].concat(ops);
  var me = ''; try { me = s(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) {}
  var loc = C().applyOps(UI.state, ops, me || 'me', new Date().toISOString());
  if (!loc.ok) { toast(loc.error, true); draw(); return Promise.resolve(false); }
  UI.state = loc.state; draw();
  return fn('bid-hub', { op: 'level', jobId: UI.jobId, trade: UI.trade, ops: ops }).then(function(r){ if (r && r.state) { UI.state = r.state; draw(); } return true; },
    function(e){ toast('Not saved: ' + (s(e && e.message) || 'try again'), true); return load().then(function(){ return false; }); });
}

function stSel(c, key, id, dis){
  var K = C().ST_KEYS, L = C().ST;
  return '<select class="np" data-lvl-cell data-bid="' + esc(key) + '" data-item="' + esc(id) + '"' + (dis ? ' disabled' : '') + ' aria-label="What this bid says">'
    + (c.auto ? '<option value="" selected>Auto: ' + esc(L[c.st]) + '</option>' : '<option value="">↺ Back to auto</option>')
    + K.map(function(k){ return '<option value="' + k + '"' + (!c.auto && c.st === k ? ' selected' : '') + '>' + esc(L[k]) + '</option>'; }).join('') + '</select>'
    + '<span class="po"><b>' + esc(L[c.st]) + '</b>' + (c.auto ? ' (auto)' : '') + '</span>';
}

function draw(){
  var box = shell(), d = UI.data, h = '';
  var title = d && d.job ? s(d.job.title) : '';
  h += '<div class="lv-top"><div><h2>⚖ Bid leveling — ' + esc(UI.trade || 'Trade not given') + '</h2><div class="lv-sub">' + esc(title || 'Bid job') + (d && d.job && d.job.po ? ' · PO ' + esc(d.job.po) : '')
    + ' · <b>GrayCo staff only</b> — never shown to subs or customers · printed ' + esc(new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) + '</div></div>'
    + '<div class="lv-acts np"><button type="button" data-lvl="print">🖨 Print / PDF</button><button type="button" data-lvl="reload">↻ Refresh</button><button type="button" data-lvl="close" aria-label="Close">✕ Close</button></div></div>';
  if (UI.err && !d) { box.innerHTML = h + '<div class="lv-warn" data-lvl-err>' + esc(UI.err) + '</div>'; return; }
  if (!d) { box.innerHTML = h + '<div class="lv-note">Loading the bids…</div>'; return; }
  var items = itemsInUse(), L = C().level(d.bids, UI.state, items, d.settings), S = L.summary, ed = canEdit();
  var lowCol = L.cols.filter(function(c){ return c.isLow; })[0];
  /* the summary */
  h += '<div class="lv-sum">'
    + '<div class="lv-card' + (lowCol ? ' good' : '') + '" data-lvl-low="' + esc(lowCol ? lowCol.key : '') + '"><div class="k">Low leveled bid</div><div class="v">' + (lowCol ? money(lowCol.leveled) : '—') + '</div><div class="d">' + (lowCol ? esc(lowCol.company) + (lowCol.base !== lowCol.leveled ? ' · base ' + money(lowCol.base) : '') : S.complete < 2 ? 'Needs 2+ bids with every plug entered' : 'A tie — see the totals') + '</div></div>'
    + '<div class="lv-card" data-lvl-spread="' + (S.spreadPct == null ? '' : S.spreadPct) + '"><div class="k">Spread</div><div class="v">' + (S.spreadPct == null ? '—' : S.spreadPct.toFixed(1) + '%') + '</div><div class="d">' + (S.spreadPct == null ? 'low → high, complete totals' : money(S.low) + ' → ' + money(S.high)) + '</div></div>'
    + '<div class="lv-card"><div class="k">Bids</div><div class="v">' + S.bids + '</div><div class="d">' + S.complete + ' fully leveled' + (S.noPrice ? ' · ' + S.noPrice + ' with no price' : '') + '</div></div>'
    + '<div class="lv-card' + (S.plugsNeeded ? ' bad' : '') + '" data-lvl-need="' + S.plugsNeeded + '"><div class="k">Plugs to enter</div><div class="v">' + S.plugsNeeded + '</div><div class="d">' + (S.plugsNeeded ? 'missing items with no plug yet' : 'every missing item has a plug') + '</div></div></div>';
  var from = saved() ? 'the staff list for this trade' : arr(d.candidates && d.candidates.from).map(function(x){ return SRC[x] || x; }).join(' + ');
  h += '<p class="lv-note">Scope list: <b>' + esc(from || 'none yet — add the items below') + '</b>' + (saved() ? '' : ' (saved as the staff list on the first change)') + '. Cells marked “auto” are read from the sub\'s own words — check and pick. A missing item (red) is Excluded, Not mentioned or an Alternate; type a <b>plug</b> for it. Plugs are never guessed: a total with a blank plug is incomplete and is never the low bid. Outliers: more than ' + S.lowPct + '% under or ' + S.highPct + '% over the median (3+ complete bids).</p>';
  if (!d.bids.length) { box.innerHTML = h + '<div class="lv-warn">No bids for this trade yet.</div>'; return; }
  if (!items.length) h += '<div class="lv-warn" data-lvl-noitems>No scope items yet — this trade had no scope in the bid package, plans reading or takeoff. Add the items the bids must cover below.</div>';
  h += '<div class="lv-leg np"><span><i style="background:#fee2e2"></i>Missing scope (needs a plug)</span><span><i style="background:#fef3c7"></i>Allowance — check the amount</span><span><i style="background:#f0fdf4"></i>Included</span></div>';
  /* the grid */
  h += '<div class="lv-wrap"><table data-lvl-grid><thead><tr><th class="lv-item">Scope item</th><th class="lv-plug">Plug for every bid missing it</th>'
    + L.cols.map(function(c){
      return '<th class="lv-col' + (c.isLow ? ' low' : '') + '" data-lvl-col="' + esc(c.key) + '"><div class="co">' + esc(c.company) + '</div><div>Base ' + money(c.base) + '</div>' + (c.bid && c.bid.alts ? '<span class="tag" data-lvl-alts="' + esc(c.bid.alts) + '" title="Alternates on this bid — 📊 All bids → 🔍 Bid details">+' + esc(c.bid.alts) + ' alt' + (c.bid.alts === 1 ? '' : 's') + '</span>' : '') /* patch BIDALTS */
        + (c.isLow ? '<span class="tag low" data-lvl-islow>⬇ Low leveled</span>' : '') + (c.awarded ? '<span class="tag aw">🏆 Awarded</span>' : c.selected ? '<span class="tag sel">✅ Selected</span>' : '')
        + (c.outlier === 'low' ? '<span class="tag olow" data-lvl-out="low">📉 Far below median</span>' : c.outlier === 'high' ? '<span class="tag ohigh" data-lvl-out="high">📈 Far above median</span>' : '')
        + (c.bid.partial && c.bid.partLabel ? '<div class="it-s">✂ ' + esc(c.bid.partLabel) + '</div>' : '') + (c.bid.late ? '<div class="it-s" style="color:#b45309">⏰ Late bid</div>' : '') + '</th>';
    }).join('') + '</tr></thead><tbody>';
  L.items.forEach(function(r){
    var editing = UI.edit === r.id;
    h += '<tr data-lvl-row="' + esc(r.id) + '"' + (r.missingIn ? ' class="gap"' : '') + '><td class="lv-item">'
      + (editing ? '<input class="pl np" data-lvl-rename="' + esc(r.id) + '" value="' + esc(r.text) + '" aria-label="Scope item"><div class="it-a np"><button type="button" class="sm" data-lvl="rename-ok" data-id="' + esc(r.id) + '">Save</button><button type="button" class="sm" data-lvl="rename-x">Cancel</button></div>'
        : '<div class="it-t">' + esc(r.text) + '</div><div class="it-s">' + esc(SRC[r.src] || r.src) + (r.missingIn ? ' · <span style="color:#b91c1c;font-weight:700">missing in ' + r.missingIn + ' of ' + L.cols.length + '</span>' : '') + '</div>'
          + (ed ? '<div class="it-a np"><button type="button" class="sm" data-lvl="rename" data-id="' + esc(r.id) + '" aria-label="Rename">✎</button><button type="button" class="sm" data-lvl="remove" data-id="' + esc(r.id) + '" aria-label="Remove">🗑</button></div>' : ''))
      + '</td><td class="lv-plug">' + (r.missingIn ? '<input class="pl' + (r.plug == null ? ' need' : '') + '" inputmode="decimal" data-lvl-rowplug="' + esc(r.id) + '" value="' + esc(plain(r.plug)) + '" placeholder="enter $"' + (ed ? '' : ' disabled') + ' aria-label="Plug for every bid missing this"><span class="po">' + (r.plug == null ? '—' : money(r.plug)) + '</span>' : '<span class="it-s">—</span>') + '</td>';
    L.cols.forEach(function(c){
      var x = c.cells[r.id], cls = x.miss ? 'miss' : x.st === 'allow' ? 'allow' : x.st === 'inc' ? 'inc' : '';
      h += '<td class="c ' + cls + (c.isLow ? ' lowc' : '') + '" data-lvl-c="' + esc(x.st) + '" data-lvl-miss="' + (x.miss ? 1 : 0) + '">' + stSel(x, c.key, r.id, !ed)
        + (x.miss ? '<div class="miss-t">MISSING SCOPE</div><input class="pl np' + (x.plug == null ? ' need' : '') + '" inputmode="decimal" data-lvl-cellplug data-bid="' + esc(c.key) + '" data-item="' + esc(r.id) + '" value="' + esc(x.plugFrom === 'cell' ? plain(x.plug) : '') + '" placeholder="' + esc(x.plugFrom === 'row' ? 'row plug ' + money(x.plug) : 'enter $') + '"' + (ed ? '' : ' disabled') + ' aria-label="Plug for this bid">'
          + '<div class="po">Plug: ' + (x.plug == null ? '<b style="color:#b91c1c">not entered</b>' : money(x.plug)) + '</div>' : '')
        + (x.why ? '<div class="why" title="' + esc(x.why) + '">“' + esc(x.why.length > 90 ? x.why.slice(0, 89) + '…' : x.why) + '”</div>' : '') + '</td>';
    });
    h += '</tr>';
  });
  h += '</tbody><tfoot>'
    + '<tr><th class="lv-item">Base bid</th><td></td>' + L.cols.map(function(c){ return '<td>' + money(c.base) + (c.base == null ? '<div class="it-s">no price on this bid</div>' : '') + '</td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">Plugs added</th><td></td>' + L.cols.map(function(c){ return '<td>' + (c.missing ? money(c.plugSum) + ' <span class="it-s">(' + c.missing + ' missing' + (c.plugsNeeded ? ', ' + c.plugsNeeded + ' blank' : '') + ')</span>' : '<span class="it-s">nothing missing</span>') + '</td>'; }).join('') + '</tr>'
    + '<tr class="tot"><th class="lv-item">Leveled total</th><td></td>' + L.cols.map(function(c){ return '<td class="' + (c.isLow ? 'low' : '') + '" data-lvl-tot="' + esc(c.key) + '" data-v="' + (c.leveled == null ? '' : c.leveled) + '" data-complete="' + (c.complete ? 1 : 0) + '">'
        + (c.leveled == null ? '—' : (c.complete ? '' : '≥ ') + money(c.leveled)) + (c.complete ? '' : '<div><span class="tag inc">' + (c.base == null ? 'No base price' : c.plugsNeeded + ' plug' + (c.plugsNeeded === 1 ? '' : 's') + ' to enter') + '</span></div>')
        + (c.mayBeLower ? '<div class="it-s" style="color:#9a3412">May be lower than the low — enter its plugs</div>' : '') + '</td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">vs low leveled</th><td></td>' + L.cols.map(function(c){ return '<td>' + (c.vsLow == null ? '—' : c.vsLow === 0 && c.isLow ? 'Low' : pct(c.vsLow)) + (c.vsMedian != null ? '<div class="it-s">' + pct(c.vsMedian) + ' vs median</div>' : '') + '</td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">Allowances in bid</th><td></td>' + L.cols.map(function(c){ return '<td>' + (c.allowances ? '<span class="tag inc">' + c.allowances + ' — check the amounts</span>' : '<span class="it-s">none</span>') + '</td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">Scope included (as written)</th><td></td>' + L.cols.map(function(c){ return '<td><div class="q">' + (c.incl.length ? '<ul>' + c.incl.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<span class="it-s">nothing written</span>') + '</div></td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">Qualifications &amp; exclusions (as written)</th><td></td>' + L.cols.map(function(c){ return '<td data-lvl-qual="' + esc(c.key) + '"><div class="q">' + (c.qual.length ? '<ul>' + c.qual.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<span class="it-s">none written</span>') + '</div></td>'; }).join('') + '</tr>'
    + '<tr><th class="lv-item">Staff note</th><td></td>' + L.cols.map(function(c){ return '<td><textarea class="np" data-lvl-note="' + esc(c.key) + '" placeholder="Note for the owner review"' + (ed ? '' : ' disabled') + '>' + esc(c.note) + '</textarea><div class="po">' + esc(c.note) + '</div></td>'; }).join('') + '</tr>'
    + '<tr class="np"><th class="lv-item">Award</th><td></td>' + L.cols.map(function(c){ return '<td>' + (c.awarded ? '<span class="tag aw">🏆 Awarded</span>' : canAward() ? '<button type="button" class="gold" data-lvl="award" data-k="' + esc(c.key) + '">🏆 Award…</button>' : '<span class="it-s">An admin or the estimator awards</span>') + '</td>'; }).join('') + '</tr>'
    + '</tfoot></table></div>';
  if (ed) h += '<div class="lv-add np"><input data-lvl-newitem placeholder="Add a scope item the bids must cover (e.g. Fire caulk at rated walls)" aria-label="New scope item"><button type="button" data-lvl="add">➕ Add scope item</button>'
    + (saved() && arr(d.candidates && d.candidates.items).some(function(x){ return !arr(UI.state.items).some(function(i){ return i.id === x.id; }); }) ? '<button type="button" data-lvl="pull">↻ Pull in new items from the bid package</button>' : '') + '</div>';
  var removed = saved() ? arr(UI.state.items).filter(function(i){ return i && i.removed; }) : [];
  if (removed.length) h += '<details class="lv-removed np"' + (UI.showRemoved ? ' open' : '') + '><summary>Removed items (' + removed.length + ') — kept, never deleted</summary><ul>' + removed.map(function(i){ return '<li>' + esc(i.text) + (ed ? ' <button type="button" class="sm" data-lvl="restore" data-id="' + esc(i.id) + '">Put back</button>' : '') + '</li>'; }).join('') + '</ul></details>';
  if (UI.state && UI.state.updatedAt) h += '<p class="lv-note">Last change ' + esc(new Date(UI.state.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + (UI.state.updatedBy ? ' by ' + esc(UI.state.updatedBy) : '') + '.</p>';
  var keepY = D.getElementById('gc-lvl') ? D.getElementById('gc-lvl').scrollTop : 0, wrap0 = box.querySelector('.lv-wrap'), keepX = wrap0 ? wrap0.scrollLeft : 0;
  box.innerHTML = h;
  try { D.getElementById('gc-lvl').scrollTop = keepY; var w1 = box.querySelector('.lv-wrap'); if (w1) w1.scrollLeft = keepX; } catch (e) {}
  if (UI.edit) { var inp = box.querySelector('[data-lvl-rename]'); if (inp) { inp.focus(); inp.select(); } }
}

/* 🏆 Award → the existing flow: 📊 All bids' own confirm sheet (exclusions, gaps, the award e-mail) for that bid */
function award(key){
  var BE = W._gcBidEst; if (!BE || !BE.open) { toast('Open 📊 Sub bids to award this bid.', true); return; }
  var jobId = UI.jobId; close();
  Promise.resolve(BE.open(jobId)).then(function(){
    var m = D.getElementById('gcsys-modal'), b = null;
    if (m) { var l = m.querySelectorAll('[data-be="award"]'); for (var i = 0; i < l.length; i++) if (l[i].getAttribute('data-k') === key) { b = l[i]; break; } }
    if (b) { b.scrollIntoView && b.scrollIntoView({ block: 'center' }); b.click(); } else toast('Find the bid in 📊 All bids and press 🏆 Award there.', true);
  }, warn);
}

function onClick(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-lvl]') : null; if (!t) return;
  var a = t.getAttribute('data-lvl'), id = t.getAttribute('data-id');
  if (a === 'close') return close();
  if (a === 'reload') return load();
  if (a === 'print') { D.documentElement.classList.add('gc-lvl-print'); try { W.print(); } finally { D.documentElement.classList.remove('gc-lvl-print'); } return; }
  if (a === 'award') return award(t.getAttribute('data-k'));
  if (a === 'add') { var inp = D.querySelector('#gc-lvl [data-lvl-newitem]'), v = s(inp && inp.value); if (!v) { toast('Type the scope item first.', true); return; } send([{ op: 'item.add', text: v }]); return; }
  if (a === 'pull') { var have = {}; arr(UI.state.items).forEach(function(i){ have[i.id] = 1; }); var add = arr(UI.data.candidates.items).filter(function(x){ return !have[x.id]; }); if (add.length) send([{ op: 'items.seed', items: add }]); return; }
  if (a === 'rename') { UI.edit = id; draw(); return; }
  if (a === 'rename-x') { UI.edit = ''; draw(); return; }
  if (a === 'rename-ok') { var ri = D.querySelector('#gc-lvl [data-lvl-rename]'); UI.edit = ''; if (ri && s(ri.value)) send([{ op: 'item.edit', id: id, text: ri.value }]); else draw(); return; }
  if (a === 'remove') { var txt = (itemsInUse().filter(function(i){ return i.id === id; })[0] || {}).text || 'item'; send([{ op: 'item.remove', id: id }]).then(function(ok){ if (ok) toast('Removed “' + txt + '” — it stays under Removed items (Put back any time).'); }); return; }
  if (a === 'restore') { UI.showRemoved = true; send([{ op: 'item.restore', id: id }]); return; }
}
function onChange(ev){
  var t = ev.target; if (!t || !t.hasAttribute) return;
  if (t.hasAttribute('data-lvl-cell')) return send([{ op: 'cell', bid: t.getAttribute('data-bid'), id: t.getAttribute('data-item'), st: t.value }]);
  if (t.hasAttribute('data-lvl-rowplug')) return send([{ op: 'item.plug', id: t.getAttribute('data-lvl-rowplug'), value: t.value }]);
  if (t.hasAttribute('data-lvl-cellplug')) return send([{ op: 'cell', bid: t.getAttribute('data-bid'), id: t.getAttribute('data-item'), plug: t.value }]);
  if (t.hasAttribute('data-lvl-note')) return send([{ op: 'note', bid: t.getAttribute('data-lvl-note'), text: t.value }]);
}
function onKey(ev){
  var t = ev.target; if (!t || !t.hasAttribute) return;
  if (ev.key === 'Escape' && !t.hasAttribute('data-lvl-rename')) { close(); return; }
  if (ev.key !== 'Enter') return;
  if (t.hasAttribute('data-lvl-newitem')) { ev.preventDefault(); var b = D.querySelector('#gc-lvl [data-lvl="add"]'); if (b) b.click(); }
  else if (t.hasAttribute('data-lvl-rename')) { ev.preventDefault(); var ok = D.querySelector('#gc-lvl [data-lvl="rename-ok"]'); if (ok) ok.click(); }
  else if (t.classList && t.classList.contains('pl')) { ev.preventDefault(); t.blur(); }
}
/* ⚖ Level bids on each trade of 📊 All bids (the button is drawn there by patch BIDLEVEL) */
D.addEventListener('click', function(ev){
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-lvl-open]') : null; if (!t) return;
  ev.preventDefault(); ev.stopPropagation();
  open(t.getAttribute('data-job'), t.getAttribute('data-trade'));
}, true);

W._gcBidLevel = { open: open, close: close, load: load, award: award, state: function(){ return { mark: MARK, jobId: UI.jobId, trade: UI.trade, loaded: !!UI.data, err: UI.err, saved: saved(), items: UI.data ? itemsInUse().length : 0 }; },
  level: function(){ return UI.data ? C().level(UI.data.bids, UI.state, itemsInUse(), UI.data.settings) : null; } };
})(window);
