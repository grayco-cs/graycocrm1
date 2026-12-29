/* mkt-trends.js — patch MKTTRENDS: 📣 Marketing → 📈 Trends & timing (owner 12/13). The page side of
   netlify/functions/mkt-trends.js + _lib/mkttrends.js. Plugs into the Marketing screen (window._gcMktExt) as one section, shown to
   Owner 1 / Owner 2 (admins) and the Marketing Manager. Reads only when the section is opened or a button is tapped — no timer
   polls the cloud. Every number comes from the server (the Dashboard's own math); a blank is "no data", never a guess.
   Spend changes and posts happen ONLY after an Owner (posts: or the Marketing Manager) approves on ✅ Approvals. */
(function(){
'use strict';
var W = window, D = document, X = null, tries = 0, ST = { v: null, p: null, keys: null, loading: false, err: '', src: 'All sources', metric: 'l', busy: '' };
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ return n == null ? '' : '$' + Math.round(+n).toLocaleString('en-US'); }
function money2(n){ return n == null ? '' : '$' + (+n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function num(n){ return n ? String(n) : ''; }
function hl(h){ h = ((h % 24) + 24) % 24; return (h % 12 || 12) + (h < 12 ? 'a' : 'p'); }
function hL(h){ h = ((h % 24) + 24) % 24; return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }
function when(iso){ if (!iso) return ''; try { return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return iso; } }
function role(){ try { return X.role(); } catch (e) { return ''; } }
function isAdmin(){ return role() === 'admin'; }
function canSee(){ var r = role(); return r === 'admin' || r === 'marketing'; }
function api(body){ return X.api('mkt-trends', body); }
function toast(msg, bad){
  var old = D.getElementById('mtr-toast'); if (old) old.remove();
  var t = D.createElement('div'); t.id = 'mtr-toast'; t.className = 'mtr-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = msg; D.body.appendChild(t);
  W.setTimeout(function(){ t.remove(); }, 3800);
}
function redraw(){ if (X && X.UI && X.UI.sec === 'trends') X.draw(); }
function load(fresh){
  if (ST.loading) return; ST.loading = true; ST.err = '';
  Promise.all([api({ op: 'view', fresh: !!fresh }), api({ op: 'posts' }), isAdmin() ? api({ op: 'keys' }) : Promise.resolve(null)]).then(function(r){
    ST.loading = false;
    if (r[0] && r[0].ok) ST.v = r[0]; else ST.err = (r[0] && r[0].error) || 'Could not load the trends.';
    if (r[1] && r[1].ok) ST.p = r[1];
    if (r[2] && r[2].ok) ST.keys = r[2];
    redraw();
  });
}

var CSS = [
  '.mtr{font-size:14px;color:#1f2937}.mtr h3{margin:0 0 8px;font-size:16px;color:#111827}.mtr .m{color:#6b7280;font-size:12.5px}',
  '.mtr-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin:0 0 14px;max-width:100%;box-sizing:border-box}',
  '.mtr-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.mtr-b{background:#111827;color:#fff;border:none;border-radius:8px;padding:8px 13px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit}',
  '.mtr-b.o{background:#fff;color:#111827;border:1px solid #d1d5db}.mtr-b.g{background:#15803d}.mtr-b.r{background:#fff;color:#b91c1c;border:1px solid #fecaca}.mtr-b:disabled{opacity:.5}',
  '.mtr-chip{display:inline-block;padding:2px 9px;border-radius:10px;font-size:11.5px;font-weight:700;background:#f3f4f6;color:#374151;margin:2px 4px 2px 0}',
  '.mtr-chip.ok{background:#dcfce7;color:#166534}.mtr-chip.no{background:#fef3c7;color:#92400e}.mtr-chip.bad{background:#fee2e2;color:#991b1b}.mtr-chip.tt{background:#e0f2fe;color:#075985}',
  '.mtr-warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:8px;padding:8px 10px;font-size:13px;margin:6px 0}',
  '.mtr-scroll{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}',
  '.mtr table{border-collapse:collapse;width:100%;font-size:13px}.mtr th,.mtr td{padding:6px 7px;border-bottom:1px solid #f1f5f9;text-align:right;white-space:nowrap}.mtr th:first-child,.mtr td:first-child{text-align:left}',
  '.mtr th{font-size:11.5px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.02em}.mtr tr.tot td{border-top:2px solid #e5e7eb;font-weight:700}',
  '.mtr table.mtr-hm{border-collapse:separate;border-spacing:2px;width:auto}.mtr-hm td,.mtr-hm th{padding:0;border:0;text-align:center}.mtr-hm td.c{width:26px;height:24px;border-radius:4px;font-size:10px;color:#064e3b}',
  '.mtr-hm th{font-size:10px;color:#6b7280;font-weight:600;text-transform:none}.mtr-hm td.d{font-size:11px;color:#374151;font-weight:700;padding-right:6px;text-align:left}',
  '.mtr-bar{height:8px;background:#10b981;border-radius:4px;display:inline-block;vertical-align:middle}',
  '.mtr-sug{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:8px 0}.mtr-sug b{color:#111827}.mtr-sug ol{margin:6px 0 0 18px;padding:0}',
  '.mtr label{font-size:12.5px;color:#374151;font-weight:600}.mtr input[type=number],.mtr input[type=text],.mtr input[type=password],.mtr select{font:inherit;font-size:14px;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;max-width:100%;box-sizing:border-box}',
  '.mtr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}',
  '.mtr-cap{white-space:pre-wrap;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:8px;font-size:12.5px;max-height:140px;overflow:auto}',
  '.mtr-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom,0px));background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.18);max-width:calc(100vw - 32px)}',
  '.mtr-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}'
].join('');

/* ── the parts ── */
function sourcesTable(T){
  var rows = T.sources.map(function(r){
    var tot = r.source === 'All sources';
    return '<tr' + (tot ? ' class="tot"' : '') + '><td>' + esc(r.source) + '</td><td>' + num(r.leads) + '</td><td>' + num(r.booked) + '</td><td>' + num(r.won) + '</td><td>' + (r.revenue ? money(r.revenue) : '') + '</td>' +
      '<td>' + (r.spend != null ? money(r.spend) : '') + '</td><td title="' + esc(r.cpl == null ? r.why : '') + '">' + (r.cpl != null ? money(r.cpl) : '') + '</td><td title="' + esc(r.cpw == null ? r.why : '') + '">' + (r.cpw != null ? money(r.cpw) : '') + '</td></tr>';
  }).join('');
  return '<div class="mtr-scroll"><table><thead><tr><th>Source</th><th>Leads</th><th>Booked est.</th><th>Won</th><th>Revenue</th><th>Spend</th><th>Cost / lead</th><th>Cost / won job</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="m">Since ' + esc(T.from) + ' (12 months, the 📊 Dashboard\'s marketing leads). Booked = a site visit, an estimate, or won. A blank means no data — cost columns stay blank where no spend was entered.</div>';
}
function heatmap(T){
  var C = T.cube[ST.src] || T.cube['All sources']; if (!C) return '<div class="m">No leads with a time yet.</div>';
  var k = ST.metric, max = 0, H = [];
  for (var h = 0; h < 24; h++) H.push(h);
  DAYS.forEach(function(_, d){ H.forEach(function(h){ var c = C.grid[d + '_' + h]; if (c && c[k] > max) max = c[k]; }); });
  var head = '<tr><th></th>' + H.map(function(h){ return '<th>' + (h % 3 === 0 ? hl(h) : '') + '</th>'; }).join('') + '</tr>';
  var body = DAYS.map(function(dn, d){ return '<tr><td class="d">' + dn + '</td>' + H.map(function(h){ var c = C.grid[d + '_' + h], v = c ? c[k] : 0;
    var a = v && max ? 0.12 + 0.88 * v / max : 0, txt = v ? (k === 'r' ? '' : v) : '';
    return '<td class="c" style="background:' + (v ? 'rgba(16,185,129,' + a.toFixed(2) + ')' : '#f8fafc') + (a > 0.6 ? ';color:#fff' : '') + '" title="' + esc(dn + ' ' + hL(h) + ': ' + (c ? c.l + ' leads, ' + c.b + ' booked, ' + c.w + ' won' + (c.r ? ', ' + money(c.r) : '') : 'no data')) + '">' + txt + '</td>'; }).join('') + '</tr>'; }).join('');
  var opts = Object.keys(T.cube).sort(function(a, b){ return a === 'All sources' ? -1 : b === 'All sources' ? 1 : a < b ? -1 : 1; }).map(function(x){ return '<option' + (x === ST.src ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
  var mopts = [['l', 'Leads'], ['b', 'Booked estimates'], ['w', 'Won jobs'], ['r', 'Revenue']].map(function(m){ return '<option value="' + m[0] + '"' + (m[0] === k ? ' selected' : '') + '>' + m[1] + '</option>'; }).join('');
  var dow = C.dow.map(function(c, d){ return '<tr><td>' + DAYS[d] + '</td><td>' + num(c.l) + '</td><td>' + num(c.b) + '</td><td>' + num(c.w) + '</td><td>' + (c.r ? money(c.r) : '') + '</td></tr>'; }).join('');
  return '<div class="mtr-row" style="margin-bottom:8px"><label>Source <select data-ch="mtr-src">' + opts + '</select></label><label>Show <select data-ch="mtr-metric">' + mopts + '</select></label></div>' +
    '<div class="mtr-scroll"><table class="mtr-hm">' + head + body + '</table></div>' +
    '<div class="m">Memphis time. Darker = more. ' + (T.hourUnknown ? T.hourUnknown + ' lead' + (T.hourUnknown > 1 ? 's have' : ' has') + ' a date but no time — counted by day below, not in the hours.' : '') + '</div>' +
    '<details style="margin-top:8px"><summary class="m" style="cursor:pointer">By day of week</summary><div class="mtr-scroll"><table><thead><tr><th>Day</th><th>Leads</th><th>Booked</th><th>Won</th><th>Revenue</th></tr></thead><tbody>' + dow + '</tbody></table></div></details>';
}
function seasonsPart(T){
  var maxL = Math.max.apply(null, [1].concat(T.months.map(function(m){ return m.leads; })));
  var mo = T.months.map(function(m){ return '<tr><td>' + esc(m.month) + '</td><td style="text-align:left"><span class="mtr-bar" style="width:' + Math.round(m.leads / maxL * 90) + 'px"></span> ' + num(m.leads) + '</td><td>' + num(m.booked) + '</td><td>' + num(m.won) + '</td><td>' + (m.revenue ? money(m.revenue) : '') + '</td></tr>'; }).join('');
  var se = T.seasons.map(function(m){ return '<tr><td>' + esc(m.season) + '</td><td>' + num(m.leads) + '</td><td>' + num(m.booked) + '</td><td>' + num(m.won) + '</td><td>' + (m.revenue ? money(m.revenue) : '') + '</td></tr>'; }).join('');
  var jt = T.jobTypes.map(function(m){ var top = Object.keys(m.bySource || {}).sort(function(a, b){ return m.bySource[b] - m.bySource[a]; }).slice(0, 2).join(', ');
    return '<tr><td>' + esc(m.label) + '</td><td>' + num(m.leads) + '</td><td>' + num(m.booked) + '</td><td>' + num(m.won) + '</td><td>' + (m.revenue ? money(m.revenue) : '') + '</td><td style="text-align:left" class="m">' + esc(top) + '</td></tr>'; }).join('');
  return '<h3>By month</h3><div class="mtr-scroll"><table><thead><tr><th>Month</th><th style="text-align:left">Leads</th><th>Booked</th><th>Won</th><th>Revenue</th></tr></thead><tbody>' + (mo || '<tr><td colspan="5" class="m">No leads yet.</td></tr>') + '</tbody></table></div>' +
    '<h3 style="margin-top:14px">By season</h3><div class="mtr-scroll"><table><thead><tr><th>Season</th><th>Leads</th><th>Booked</th><th>Won</th><th>Revenue</th></tr></thead><tbody>' + se + '</tbody></table></div>' +
    '<h3 style="margin-top:14px">By job type</h3><div class="mtr-scroll"><table><thead><tr><th>Job type</th><th>Leads</th><th>Booked</th><th>Won</th><th>Revenue</th><th style="text-align:left">Top sources</th></tr></thead><tbody>' + (jt || '<tr><td colspan="6" class="m">No leads yet.</td></tr>') + '</tbody></table></div>';
}
var SUG_ST = { waiting: ['no', 'Waiting on ✅ Approvals'], held: ['no', 'Held — data-entry mode'], applied: ['ok', 'Approved — applied in Google Ads'], approved_manual: ['ok', 'Approved — do it by hand'], dismissed: ['', 'Dismissed'], blocked: ['bad', 'Blocked by safety rules'], failed: ['bad', 'Google refused — retry on ✅ Approvals'], undone: ['', 'Undone'], error: ['bad', 'Not queued'] };
function sugCard(r){
  var st = SUG_ST[r.status] || ['', r.status], b = r.change && r.change.budget, sc = r.change && r.change.schedule;
  var ch = [];
  if (b) ch.push('Daily budget: ' + (b.fromMicros ? money2(b.fromMicros / 1e6) + ' → <b>' + money2(b.toMicros / 1e6) + '</b>' : '<b>+' + b.pct + '%</b> (connect Google Ads to see the amounts)'));
  if (sc) ch.push('Ad schedule → <b>' + esc(schedText(sc.to)) + '</b>');
  else if (r.window && r.window.block) ch.push('Ad schedule: <b>off ' + (r.window.block === 'nights' ? '8 PM–6 AM' : 'Sat & Sun') + '</b>');
  var steps = (r.status === 'approved_manual' || r.status === 'waiting' && !r.connected) && r.steps ? '<ol>' + r.steps.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '';
  return '<div class="mtr-sug"><div class="mtr-row"><b>' + esc(r.title) + '</b><span class="mtr-chip ' + st[0] + '">' + esc(st[1]) + '</span></div><div>' + esc(r.line) + '</div>' +
    (ch.length ? '<div class="m" style="margin-top:4px">' + ch.join(' · ') + '</div>' : '') +
    '<div class="m">Week of ' + esc(r.week) + (r.decidedBy ? ' · ' + esc(r.decidedBy) + ' ' + esc(when(r.decidedAt)) : '') + (r.blockedWhy ? ' · ' + esc(r.blockedWhy) : '') + (r.error ? ' · ' + esc(r.error) : '') + '</div>' + steps + '</div>';
}
function schedText(entries){
  if (!entries || !entries.length) return 'all day, every day';
  var by = {}; entries.forEach(function(e){ var k = e.start + '-' + e.end; (by[k] = by[k] || []).push(['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].indexOf(e.day)); });
  return Object.keys(by).map(function(k){ var p = k.split('-'), ds = by[k].sort(); return (ds.length === 7 ? 'every day' : ds.map(function(d){ return DAYS[d]; }).join(', ')) + ' ' + (p[0] === '0' && p[1] === '24' ? 'all day' : hL(+p[0]) + '–' + hL(+p[1])); }).join('; ');
}
function suggestionsPart(V){
  var cur = V.suggestions.filter(function(r){ return r.week === (V.lastRun && V.lastRun.week); }), old = V.suggestions.filter(function(r){ return cur.indexOf(r) < 0; });
  var lr = V.lastRun;
  var head = '<div class="m">Suggest only — nothing changes until Owner 1 or Owner 2 taps Approve on ✅ Approvals. ' + (V.connections.googleAds.connected ? 'Google Ads is connected: Approve applies the change to the Local Services campaign (budget / ad schedule only).' : '<b>Connect Google Ads to apply automatically</b> — until then Approve records the decision and shows the steps to do it in Google LSA.') + '</div>';
  var why = lr ? '<div class="m">Last run ' + esc(when(lr.at)) + (lr.why ? ' — ' + esc(lr.why) : '') + (lr.paused ? ' · data-entry mode: held, goes to ✅ Approvals once it is over.' : '') + '</div>' : '<div class="m">The first run is next Monday morning' + (isAdmin() ? ' — or tap “Run now”.' : '.') + '</div>';
  var log = V.log.length ? '<details style="margin-top:8px"><summary class="m" style="cursor:pointer">Change log (' + V.log.length + ')</summary>' + V.log.map(function(x){
    return '<div class="mtr-sug"><div class="mtr-row"><b>' + esc(x.what === 'undo' ? '↩ Undo' : '✓ Applied') + '</b> <span class="m">' + esc(when(x.at)) + ' · ' + esc(x.by) + ' · ' + esc(x.campaign) + '</span></div>' +
      '<div class="m">Budget ' + (x.before && x.before.budgetMicros ? money2(x.before.budgetMicros / 1e6) : '—') + ' → ' + (x.after && x.after.budgetMicros ? money2(x.after.budgetMicros / 1e6) : '—') + ' · schedule ' + esc(schedText(x.before && x.before.schedule)) + ' → ' + esc(schedText(x.after && x.after.schedule)) + '</div>' +
      (x.what === 'applied' && !x.undoneAt && isAdmin() ? '<button class="mtr-b r" data-a="mtr-undo" data-id="' + esc(x.id) + '">↩ Undo — put the old values back</button>' : (x.undoneAt ? '<span class="mtr-chip">Undone ' + esc(when(x.undoneAt)) + '</span>' : '')) + '</div>'; }).join('') + '</details>' : '';
  return head + why + (cur.length ? cur.map(sugCard).join('') : '') + (old.length ? '<details style="margin-top:8px"><summary class="m" style="cursor:pointer">History (' + old.length + ')</summary>' + old.map(sugCard).join('') + '</details>' : '') + log;
}
function safetyPart(V){
  var S = V.settings, dis = isAdmin() ? '' : ' disabled';
  function f(k, l, extra){ return '<label>' + l + '<br><input type="number" id="mtr-set-' + k + '" value="' + esc(S[k] == null ? '' : S[k]) + '"' + (extra || '') + dis + '></label>'; }
  return '<div class="mtr-grid">' + f('weeklyCap', 'Weekly spend cap ($) — required for a raise', ' min="0" placeholder="enter value"') + f('maxPct', 'Max change per approval (%)', ' min="1" max="50"') + f('stepPct', 'Suggested raise (%)', ' min="1" max="50"') +
    f('minLeads', 'Min leads before suggesting') + f('minWon', 'Min won jobs before suggesting') + f('minWindowWon', 'Min won jobs in a time window') + f('minPostLeads', 'Min leads to pick posting times') + '</div>' +
    '<label style="display:block;margin-top:8px"><input type="checkbox" id="mtr-set-trendTimesOn"' + (S.trendTimesOn !== false ? ' checked' : '') + dis + '> Schedule Week plan / Autopilot posts at the best times from these trends</label>' +
    (isAdmin() ? '<div class="mtr-row" style="margin-top:8px"><button class="mtr-b" data-a="mtr-save">Save safety settings</button></div>' : '<div class="m">Only Owner 1 or Owner 2 can change these.</div>');
}
function postsPart(){
  var P = ST.p; if (!P) return '<div class="m">Loading…</div>';
  var tt = P.trendTimes, so = P.social || {};
  var times = tt && tt.soc ? Object.keys(tt.soc).map(function(k){ return k.charAt(0).toUpperCase() + k.slice(1) + ' ' + tt.soc[k]; }).join(' · ') : '';
  var conn = ['facebook', 'instagram', 'gbp', 'tiktok'].map(function(n){ var L = { facebook: 'Facebook', instagram: 'Instagram', gbp: 'Google Business', tiktok: 'TikTok' }[n]; return '<span class="mtr-chip ' + (so[n] ? 'ok' : 'no') + '">' + L + (so[n] ? ' — posts by itself' : ' — ready-to-post') + '</span>'; }).join('');
  var rows = P.posts.map(function(p){
    var st = { draft: ['', 'Draft'], waiting: ['no', 'Waiting on ✅ Approvals'], approved: ['ok', 'Approved — posts ' + when(p.scheduleAt)], posting: ['ok', 'Posting'], failed: ['bad', 'Failed' + (p.retryAppr ? ' — retry is on ✅ Approvals' : '')] }[p.status] || ['', p.status];
    return '<div class="mtr-sug"><div class="mtr-row"><b>' + esc(p.title || 'Post') + '</b><span class="mtr-chip ' + st[0] + '">' + esc(st[1]) + '</span>' + (p.held ? '<span class="mtr-chip no">⏸ Held — data-entry mode</span>' : '') + (p.trendTimed ? '<span class="mtr-chip tt">⏱ best time</span>' : '') + (p.video ? '<span class="mtr-chip">🎬 video</span>' : '') + '</div>' +
      '<div class="m">' + esc(when(p.scheduleAt)) + ' · ' + esc((p.networks || []).join(', ')) + (p.lastError ? ' · ' + esc(p.lastError) : '') + '</div>' +
      (p.needsConsent ? '<div class="mtr-warn">This video shows a customer\'s property (' + esc(p.jobName || p.jobId) + '). It cannot be approved until the customer OK\'d marketing use.' + (isAdmin() || role() === 'office' ? '<br><label><input type="checkbox" data-ch="mtr-consent" data-pid="' + esc(p.jobId) + '"> Customer OK\'d marketing use of this job\'s photos / videos</label>' : '') + '</div>' : '') +
      (p.links.length ? '<div class="m">' + p.links.map(function(l){ return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.net) + ' post ↗</a>'; }).join(' · ') + '</div>' : '') +
      (p.ready && p.status !== 'waiting' && p.status !== 'draft' ? '<div class="m" style="margin-top:4px"><b>Ready to post</b> (not connected): copy the text and post it by hand.</div><div class="mtr-cap">' + esc(p.caption) + '</div><button class="mtr-b o" data-a="mtr-copy" data-id="' + esc(p.id) + '">Copy text</button>' : '') + '</div>';
  }).join('');
  return '<div class="m">Best posting times from the trends: ' + (times ? '<b>' + esc(times) + '</b>' + (tt.on === false ? ' (switched off — posts use the usual times)' : '') : 'not enough leads with a time yet — the usual times stay.') + '</div>' +
    (tt && tt.evidence && tt.evidence.length ? '<div class="m">' + esc(tt.evidence.join(' · ')) + '</div>' : '') +
    '<div style="margin:6px 0">' + conn + '</div><div class="m">Every timed post waits on ✅ Approvals for an Owner or the Marketing Manager — nothing posts without approval. Customers are never messaged.</div>' + (rows || '<div class="m" style="margin-top:6px">No posts waiting or scheduled.</div>');
}
function keysPart(){
  var K = ST.keys; if (!K) return '<div class="m">Loading…</div>';
  var c = K.connections || {};
  return Object.keys(K.keys).map(function(pl){
    var P = K.keys[pl];
    return '<div class="mtr-sug"><div class="mtr-row"><b>' + esc(P.label) + '</b><span class="mtr-chip ' + (P.ready ? 'ok' : 'no') + '">' + (P.ready ? 'keys saved' : 'keys missing') + '</span>' +
      (pl === 'gads' ? '<span class="mtr-chip ' + (c.googleAds && c.googleAds.connected ? 'ok' : 'no') + '">' + (c.googleAds && c.googleAds.connected ? 'signed in' : 'not signed in') + '</span>' : '') + '</div>' +
      '<div class="mtr-grid" style="margin-top:6px">' + P.fields.map(function(f){ return '<label>' + esc(f.label) + '<br><input type="' + (f.secret ? 'password' : 'text') + '" autocomplete="off" id="mtr-k-' + pl + '-' + f.id + '" placeholder="' + esc(f.fromNetlify ? 'set on Netlify' : f.set ? '•••• ' + f.last4 : 'enter value') + '"></label>'; }).join('') + '</div>' +
      '<div class="mtr-row" style="margin-top:6px"><button class="mtr-b" data-a="mtr-keys" data-pl="' + pl + '">Save (sealed)</button>' + (pl === 'gads' ? '<button class="mtr-b o" data-a="mtr-gads">Sign in with Google Ads</button>' : '') + '</div>' +
      (P.at ? '<div class="m">Saved ' + esc(when(P.at)) + ' by ' + esc(P.by) + '</div>' : '') + '</div>';
  }).join('') + '<div class="m">Keys are sealed on the server (never shown again, never sent to a browser; only the last 4 characters). Leave a box empty to keep what is saved.</div>';
}
function view(){
  if (!canSee()) return '<div class="mtr"><div class="mtr-warn">📈 Trends are for Owner 1, Owner 2 and the Marketing Manager.</div></div>';
  if (!ST.v && !ST.loading && !ST.err) load(false);
  if (ST.err) return '<div class="mtr"><div class="mtr-warn">' + esc(ST.err) + '</div><button class="mtr-b o" data-a="mtr-refresh">Try again</button></div>';
  if (!ST.v) return '<div class="mtr"><div class="mtr-card">Loading the trends…</div></div>';
  var V = ST.v, T = V.trends, c = V.connections || { googleAds: {} };
  var top = '<div class="mtr-card"><div class="mtr-row"><span class="mtr-chip ' + (c.googleAds.connected ? 'ok' : 'no') + '">Google Ads ' + (c.googleAds.connected ? 'connected' : 'not connected') + '</span>' +
    '<span class="mtr-chip">' + (T ? T.n + ' marketing leads · updated ' + esc(when(T.at)) : 'no snapshot yet') + '</span>' +
    '<button class="mtr-b o" data-a="mtr-refresh">↻ Refresh numbers</button>' + (isAdmin() ? '<button class="mtr-b o" data-a="mtr-run">Run this week\'s suggestions now</button>' : '') + '</div>' +
    (V.adsNote ? '<div class="mtr-warn">' + esc(V.adsNote) + ' Spend below is what staff entered (Marketing → 📊 Dashboard → Ad spend) and advertising charges in Expenses.</div>' : '') + '</div>';
  return '<div class="mtr">' + top +
    (T ? '<div class="mtr-card"><h3>By source</h3>' + sourcesTable(T) + '</div><div class="mtr-card"><h3>Best days & hours</h3>' + heatmap(T) + '</div><div class="mtr-card">' + seasonsPart(T) + '</div>' : '') +
    '<div class="mtr-card"><h3>💲 Spend suggestions</h3>' + suggestionsPart(V) + '</div>' +
    '<div class="mtr-card"><h3>🛡 Safety</h3>' + safetyPart(V) + '</div>' +
    '<div class="mtr-card"><h3>⏱ Timed posts</h3>' + postsPart() + '</div>' +
    (isAdmin() ? '<div class="mtr-card"><h3>🔌 Auto-apply connections (Owners only)</h3>' + keysPart() + '</div>' : '') + '</div>';
}

function install(){
  if (!D.getElementById('mtr-css')) { var st = D.createElement('style'); st.id = 'mtr-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
  X.VIEWS.trends = view;
  function ensure(){ var on = canSee(), has = X.SECS.some(function(y){ return y.id === 'trends'; });
    if (on && !has) { X.SECS.splice(Math.max(0, X.SECS.length - 1), 0, { id: 'trends', ic: '📈', l: 'Trends & timing', d: 'Best days / hours by source, cost per lead and per won job, spend suggestions to approve, best posting times' }); if (X.UI.root && X.UI.root.isConnected) X.redrawSoon(); }
    return on; }
  ensure();
  var tries2 = 0; (function again(){ if (!ensure() && tries2++ < 20) W.setTimeout(again, 1500); })();   /* the role can arrive a moment after start-up (bounded, start-up only — nothing is read from the cloud) */
  var hv = X.VIEWS.home; if (hv) X.VIEWS.home = function(){ ensure(); return hv.apply(this, arguments); };   /* somebody who signed in later than that: looked at again when Marketing opens */
  var A = X.ACT;
  A['mtr-refresh'] = function(){ ST.v = null; ST.err = ''; load(true); redraw(); };
  A['mtr-src'] = function(t){ ST.src = t.value; redraw(); };
  A['mtr-metric'] = function(t){ ST.metric = t.value; redraw(); };
  A['mtr-run'] = function(b){ b.disabled = true; api({ op: 'run' }).then(function(j){ toast(j && j.ok ? (j.made && j.made.length ? j.made.length + ' suggestion(s) sent to ✅ Approvals.' : (j.why || 'No new suggestion this week.')) : (j && j.error) || 'Did not run.', !(j && j.ok)); load(false); }); };
  A['mtr-undo'] = function(b){ var id = b.getAttribute('data-id');
    if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = 'Tap again to undo in Google Ads'; W.setTimeout(function(){ b.removeAttribute('data-sure'); b.textContent = '↩ Undo — put the old values back'; }, 5000); return; }
    b.disabled = true; api({ op: 'undo', logId: id }).then(function(j){ toast(j && j.ok ? 'Undone — the previous values are back in Google Ads.' : (j && j.error) || 'Could not undo.', !(j && j.ok)); load(false); }); };
  A['mtr-save'] = function(){ var o = { op: 'settings' };
    ['weeklyCap', 'maxPct', 'stepPct', 'minLeads', 'minWon', 'minWindowWon', 'minPostLeads'].forEach(function(k){ var el = D.getElementById('mtr-set-' + k); if (el) o[k] = el.value; });
    var tt = D.getElementById('mtr-set-trendTimesOn'); if (tt) o.trendTimesOn = !!tt.checked;
    api(o).then(function(j){ toast(j && j.ok ? 'Saved.' : (j && j.error) || 'Not saved.', !(j && j.ok)); if (j && j.ok && ST.v) { ST.v.settings = j.settings; redraw(); } }); };
  A['mtr-consent'] = function(t){ var pid = t.getAttribute('data-pid'); api({ op: 'consent', pid: pid, on: !!t.checked }).then(function(j){ toast(j && j.ok ? (t.checked ? 'Recorded: the customer OK\'d marketing use.' : 'Removed.') : (j && j.error) || 'Not saved.', !(j && j.ok)); if (j && j.ok) api({ op: 'posts' }).then(function(p){ if (p && p.ok) { ST.p = p; redraw(); } }); }); };
  A['mtr-copy'] = function(b){ var p = ST.p && ST.p.posts.filter(function(x){ return x.id === b.getAttribute('data-id'); })[0]; if (!p) return; Promise.resolve(X.copyText(p.caption)).then(function(){ toast('Copied — paste it into the app.'); }); };
  A['mtr-keys'] = function(b){ var pl = b.getAttribute('data-pl'), P = ST.keys && ST.keys.keys[pl]; if (!P) return; var vals = {}, any = false;
    P.fields.forEach(function(f){ var el = D.getElementById('mtr-k-' + pl + '-' + f.id); if (el && s(el.value)) { vals[f.id] = s(el.value); any = true; } });
    if (!any) { toast('Type at least one value first.', true); return; }
    b.disabled = true; api({ op: 'keys_save', plat: pl, vals: vals }).then(function(j){ toast(j && j.ok ? 'Saved and sealed.' : (j && j.error) || 'Not saved.', !(j && j.ok)); api({ op: 'keys' }).then(function(k){ if (k && k.ok) { ST.keys = k; redraw(); } }); }); };
  A['mtr-gads'] = function(){ api({ op: 'gads_connect' }).then(function(j){ if (j && j.ok && j.url) X.openUrl(j.url); else toast((j && j.error) || 'Not ready.', true); }); };
}
function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.SECS || !X.ACT) { if (tries++ < 160) W.setTimeout(boot, 500); return; } install(); }   /* a bounded wait for the Marketing screen at start-up only */
boot();
})();
