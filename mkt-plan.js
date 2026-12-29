/* mkt-plan.js — patch MKTPLAN: 📣 Marketing → 📅 Monthly plan and 📸 Jobs & LSA leads (the page side of netlify/functions/mkt-plan.js +
   _lib/mktplan.js). Plugs into the Marketing screen (window._gcMktExt) as two sections for the Marketing Manager and admins (by ROLE).
   Reads only when a section is opened or a button is tapped — no timer polls the cloud. The Marketing Manager picks first; only an admin's
   ✅ Approve month makes posts; budgets change only after an admin's ✅ Apply. No dialogs: a second tap confirms. */
(function(){
'use strict';
var W = window, D = document, X = null, tries = 0;
var ST = { month: '', v: null, pool: null, mm: null, loading: '', err: '', edit: '', swap: null, add: '', sure: '', jf: 'all', poolOpen: false };
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var KIND = { showcase: 'Finished work', set: 'Photo set', beforeafter: 'Before / after', tip: 'Home tip', future: 'Future job' };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function role(){ try { return X.role(); } catch (e) { return ''; } }
function isAdmin(){ return role() === 'admin'; }
function canSee(){ var r = role(); return r === 'admin' || r === 'marketing'; }
function api(b){ return X.api('mkt-plan', b); }
function dayLabel(d){ var t = new Date(d + 'T12:00:00Z'); return DAYS[t.getUTCDay()] + ' ' + (t.getUTCMonth() + 1) + '/' + t.getUTCDate(); }
function toast(msg, bad){
  var o = D.getElementById('mpl-toast'); if (o) o.remove();
  var t = D.createElement('div'); t.id = 'mpl-toast'; t.className = 'mpl-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.setAttribute('data-gc-keep', '1'); t.textContent = msg; D.body.appendChild(t);
  W.setTimeout(function(){ t.remove(); }, 4000);
}
function redraw(){ if (X && X.UI && (X.UI.sec === 'monthplan' || X.UI.sec === 'mmview')) X.draw(); }
function load(){
  ST.loading = 'plan'; ST.err = '';
  api({ op: 'view', month: ST.month }).then(function(j){ ST.loading = ''; if (j && j.ok) { ST.v = j; ST.month = j.month; } else ST.err = (j && j.error) || 'Could not load the plan.'; redraw(); });
}
function loadPool(){ api({ op: 'pool' }).then(function(j){ ST.pool = j && j.ok ? j : { eligible: [], candidates: [], before: [], urls: {}, err: (j && j.error) || 'not loaded' }; redraw(); }); }
function loadMM(){ ST.loading = 'mm'; api({ op: 'mm_view' }).then(function(j){ ST.loading = ''; ST.mm = j && j.ok ? j : { err: (j && j.error) || 'Could not load.' }; redraw(); }); }
function after(j, okMsg){ toast(j && j.ok ? okMsg : (j && j.error) || 'Not saved.', !(j && j.ok)); if (j && j.ok) load(); }

var CSS = [
  '.mpl{font-size:14px;color:#1f2937}.mpl h3{margin:0 0 8px;font-size:16px;color:#111827}.mpl .m{color:#6b7280;font-size:12.5px}',
  '.mpl-card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;margin:0 0 14px;max-width:100%;box-sizing:border-box}',
  '.mpl-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}',
  '.mpl-b{background:#111827;color:#fff;border:none;border-radius:8px;padding:8px 12px;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;min-height:36px}',
  '.mpl-b.o{background:#fff;color:#111827;border:1px solid #d1d5db}.mpl-b.g{background:#15803d}.mpl-b.r{background:#fff;color:#b91c1c;border:1px solid #fecaca}.mpl-b.sm{padding:5px 9px;font-size:12px;min-height:30px}.mpl-b:disabled{opacity:.5}',
  '.mpl-chip{display:inline-block;padding:2px 9px;border-radius:10px;font-size:11.5px;font-weight:700;background:#f3f4f6;color:#374151;margin:2px 4px 2px 0}',
  '.mpl-chip.ok{background:#dcfce7;color:#166534}.mpl-chip.no{background:#fef3c7;color:#92400e}.mpl-chip.bad{background:#fee2e2;color:#991b1b}.mpl-chip.ai{background:#ede9fe;color:#5b21b6}.mpl-chip.st{background:#fef9c3;color:#854d0e}',
  '.mpl-warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:8px;padding:8px 10px;font-size:13px;margin:6px 0}',
  '.mpl-day{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:0 0 10px;background:#fff}.mpl-day.del{opacity:.55}.mpl-day.appr{border-color:#86efac}',
  '.mpl-dh{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:8px}.mpl-dh b{font-size:15px}',
  '.mpl-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}',
  '.mpl-opt{border:2px solid #e5e7eb;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;min-width:0}.mpl-opt.pk{border-color:#15803d;background:#f0fdf4}',
  '.mpl-ph{display:flex;gap:4px;overflow:hidden}.mpl-ph img,.mpl-ph .nop{flex:1;min-width:0;height:120px;object-fit:cover;border-radius:6px;background:#f3f4f6}.mpl-ph .nop{display:flex;align-items:center;justify-content:center;color:#9ca3af;font-size:12px;text-align:center}',
  '.mpl-cap{white-space:pre-wrap;font-size:13px;line-height:1.4;word-break:break-word}.mpl-tags{color:#2563eb;font-size:12px;word-break:break-word}',
  '.mpl textarea,.mpl input[type=text],.mpl input[type=time],.mpl select{font:inherit;font-size:14px;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;max-width:100%;box-sizing:border-box}.mpl textarea{width:100%;min-height:90px}.mpl input[type=text]{width:100%}',
  '.mpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px}.mpl-pick{position:relative;border:2px solid transparent;border-radius:8px;overflow:hidden;cursor:pointer;background:#f3f4f6}.mpl-pick.on{border-color:#15803d}',
  '.mpl-pick img{width:100%;height:90px;object-fit:cover;display:block}.mpl-pick span{position:absolute;left:4px;top:4px;background:#fff;border-radius:6px;font-size:11px;padding:1px 5px;font-weight:700}',
  '.mpl-star{position:absolute;right:4px;top:4px;border:none;border-radius:50%;width:30px;height:30px;background:#fff;cursor:pointer;font-size:15px;box-shadow:0 1px 3px rgba(0,0,0,.2)}',
  '.mpl-jobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}.mpl-job{border:1px solid #e5e7eb;border-radius:10px;padding:10px;min-width:0}',
  '.mpl-jph{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:6px}.mpl-jph div{position:relative}.mpl-jph img{width:100%;height:64px;object-fit:cover;border-radius:6px;display:block}.mpl-tg{display:block;font-size:10.5px;color:#4b5563;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.mpl-scroll{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}.mpl table{border-collapse:collapse;width:100%;font-size:13px}.mpl th,.mpl td{padding:6px 7px;border-bottom:1px solid #f1f5f9;text-align:left;white-space:nowrap}.mpl th{font-size:11.5px;color:#6b7280;text-transform:uppercase}',
  '.mpl-ad td.up{color:#166534;font-weight:700}.mpl-ad td.dn{color:#b91c1c;font-weight:700}',
  '.mpl-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom,0px));background:#fff;color:#111827;border:1px solid #e5e7eb;padding:10px 16px;border-radius:10px;z-index:2147483300;font:600 14px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.15);max-width:90vw}',
  '.mpl-toast.bad{background:#fef2f2;color:#991b1b;border-color:#fca5a5}',
  '@media (max-width:520px){.mpl-card{padding:12px}.mpl-opts{grid-template-columns:1fr}.mpl-jph img{height:56px}}'
].join('');

/* ── 📅 the plan ── */
function img(url, alt){ return url ? '<img src="' + esc(url) + '" alt="' + esc(alt || 'photo') + '" loading="lazy">' : '<div class="nop">photo</div>'; }
function optHtml(day, op, urls){
  var pk = day.pick === op.id, k = day.date + '|' + op.id, editing = ST.edit === k;
  var ph = op.photos.length ? op.photos.map(function(p){ return img(urls[p.thumbRef], p.before ? 'before photo' : 'finished photo'); }).join('') : '<div class="nop">📷 pick a photo' + (op.future ? '<br>(' + esc(op.future.label) + ')' : '') + '</div>';
  var h = '<div class="mpl-opt' + (pk ? ' pk' : '') + '"><div class="mpl-ph">' + ph + '</div><div><span class="mpl-chip">' + esc(KIND[op.kind] || op.kind) + '</span>' + (op.src === 'ai' ? '<span class="mpl-chip ai">agent wrote</span>' : op.src === 'edited' || op.src === 'manual' ? '<span class="mpl-chip">by ' + esc(op.editedBy || op.by || 'staff') + '</span>' : '') + (pk ? '<span class="mpl-chip ok">✓ picked</span>' : '') + '</div>';
  if (editing) {
    h += '<textarea id="mpl-cap">' + esc(op.caption) + '</textarea><input type="text" id="mpl-cta" value="' + esc(op.cta) + '" placeholder="Call to action"><input type="text" id="mpl-tags" value="' + esc((op.hashtags || []).join(' ')) + '" placeholder="#hashtags">' +
      '<div class="mpl-row"><button class="mpl-b g sm" data-a="mpl-save" data-d="' + esc(day.date) + '" data-o="' + esc(op.id) + '">Save</button><button class="mpl-b o sm" data-a="mpl-cancel">Cancel</button></div>';
  } else {
    h += '<div class="mpl-cap">' + esc(op.caption) + '</div>' + (op.cta ? '<div class="mpl-cap"><b>' + esc(op.cta) + '</b></div>' : '') + '<div class="mpl-tags">' + esc((op.hashtags || []).join(' ')) + '</div>';
    if (!day.posted) h += '<div class="mpl-row">' + (pk ? '' : '<button class="mpl-b g sm" data-a="mpl-pick" data-d="' + esc(day.date) + '" data-o="' + esc(op.id) + '">Pick</button>') +
      '<button class="mpl-b o sm" data-a="mpl-edit" data-k="' + esc(k) + '">✏️ Edit</button><button class="mpl-b o sm" data-a="mpl-swap" data-d="' + esc(day.date) + '" data-o="' + esc(op.id) + '">🔁 Swap photo</button><button class="mpl-b r sm" data-a="mpl-delopt" data-d="' + esc(day.date) + '" data-o="' + esc(op.id) + '" aria-label="Delete this option">✕</button></div>';
  }
  if (ST.swap && ST.swap.date === day.date && ST.swap.opt === op.id) h += pickerHtml();
  return h + '</div>';
}
function pickerHtml(){
  var P = ST.pool; if (!P) return '<div class="m">Loading photos…</div>';
  var sel = ST.swap.sel || [], cell = function(x, tag){ var on = sel.indexOf(x.id) >= 0; return '<div class="mpl-pick' + (on ? ' on' : '') + '" data-a="mpl-sel" data-id="' + esc(x.id) + '" role="button" aria-pressed="' + on + '">' + img(P.urls[x.thumbRef], x.job) + '<span>' + esc(tag) + '</span></div>'; };
  return '<div class="mpl-card" style="margin:6px 0 0;padding:10px"><b>Pick up to 4 photos</b><div class="m">Only great finished photos are listed. A before photo needs a finished photo of the same job next to it.</div>' +
    '<div class="mpl-grid" style="margin-top:6px">' + P.eligible.map(function(x){ return cell(x, (x.starred ? '⭐ ' : '') + 'finished'); }).join('') + P.before.map(function(x){ return cell(x, 'before'); }).join('') + '</div>' +
    (P.eligible.length ? '' : '<div class="mpl-warn">No photo is ready yet — ⭐ finished photos below (or in 📸 Jobs & LSA leads).</div>') +
    '<div class="mpl-row" style="margin-top:6px"><button class="mpl-b g sm" data-a="mpl-swapsave">Use ' + sel.length + ' photo(s)</button><button class="mpl-b o sm" data-a="mpl-cancel">Cancel</button></div></div>';
}
function addHtml(day){
  if (ST.add !== day.date) return '<button class="mpl-b o sm" data-a="mpl-addopen" data-d="' + esc(day.date) + '">➕ Add post</button>';
  return '<div class="mpl-card" style="margin:8px 0 0;padding:10px"><b>➕ Your own post for ' + esc(dayLabel(day.date)) + '</b><textarea id="mpl-acap" placeholder="Caption (no prices, reviews, names or addresses)"></textarea><input type="text" id="mpl-acta" placeholder="Call to action (optional)"><input type="text" id="mpl-atags" placeholder="#hashtags">' +
    '<label class="m" style="display:flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" id="mpl-afut"> For a future job (placeholder — the Marketing Manager gets a 📷 To-Do)</label><input type="text" id="mpl-ajob" placeholder="Which job? (e.g. Bartlett roof, starts next week)">' +
    '<div class="mpl-row" style="margin-top:6px"><button class="mpl-b g sm" data-a="mpl-addsave" data-d="' + esc(day.date) + '">Add</button><button class="mpl-b o sm" data-a="mpl-cancel">Cancel</button></div><div class="m">A photo can be added after with 🔁 Swap photo.</div></div>';
}
function dayHtml(day, urls){
  var chip = day.posted ? '<span class="mpl-chip ok">posted</span>' : day.deleted ? '<span class="mpl-chip bad">deleted</span>' : day.approved ? '<span class="mpl-chip ok">✅ approved · posts ' + esc(day.time) + '</span>' : day.changedAfter ? '<span class="mpl-chip no">changed — needs ✅ again</span>' : day.pick ? '<span class="mpl-chip st">picked</span>' : '<span class="mpl-chip">not picked</span>';
  return '<div class="mpl-day' + (day.deleted ? ' del' : '') + (day.approved ? ' appr' : '') + '" data-day="' + esc(day.date) + '"><div class="mpl-dh"><div><b>' + esc(dayLabel(day.date)) + '</b> ' + chip + '</div><div class="mpl-row">' +
    (day.posted ? '' : '<label class="m">Time <input type="time" data-ch="mpl-time" data-d="' + esc(day.date) + '" value="' + esc(day.time) + '"></label>' + (day.deleted ? '<button class="mpl-b o sm" data-a="mpl-restore" data-d="' + esc(day.date) + '">↩ Restore</button>' : '<button class="mpl-b r sm" data-a="mpl-del" data-d="' + esc(day.date) + '">🗑 Delete day</button>')) + '</div></div>' +
    (day.deleted ? '' : '<div class="mpl-opts">' + day.options.map(function(op){ return optHtml(day, op, urls); }).join('') + '</div><div style="margin-top:8px">' + (day.posted ? '' : addHtml(day)) + '</div>') + '</div>';
}
function adHtml(v){
  if (!isAdmin() || !v.ads || !v.ads.length) return '';
  return '<div class="mpl-card mpl-ad"><h3>💲 Ad budget by weekday — suggestions</h3>' + v.ads.map(function(a){
    if (a.status === 'info') return '<div class="m">' + esc(a.channel) + ': ' + esc(a.why) + '</div>';
    var rows = (a.days || []).map(function(d){ return '<tr><td>' + DAYS[d.dow] + '</td><td>' + d.leads + '</td><td>' + d.won + '</td><td>' + (d.from != null ? '$' + (+d.from).toFixed(2) : '—') + '</td><td class="' + (d.act === 'raise' ? 'up' : d.act === 'lower' ? 'dn' : '') + '">' + (d.to != null ? '$' + (+d.to).toFixed(2) : (d.pct ? (d.pct > 0 ? '+' : '') + d.pct + '%' : 'same')) + '</td></tr>'; }).join('');
    var st = a.status === 'waiting' ? '<span class="mpl-chip no">waiting for ✅</span>' : a.status === 'scheduled' ? '<span class="mpl-chip ok">applied day by day in Google Ads</span>' : a.status === 'manual' ? '<span class="mpl-chip ok">approved — set by hand</span>' : '<span class="mpl-chip">' + esc(a.status) + '</span>';
    return '<div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:8px 0"><div class="mpl-row"><b>' + esc(a.channel) + '</b>' + st + '<span class="m">week of ' + esc(a.week) + '</span></div><p style="margin:6px 0"><b>' + esc(a.title) + '</b> — ' + esc(a.reason) + '</p>' +
      '<div class="mpl-scroll"><table><thead><tr><th>Day</th><th>Leads</th><th>Won</th><th>Now</th><th>Suggested</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (a.weekly ? '<div class="m">Week: $' + a.weekly.from.toFixed(2) + ' → $' + a.weekly.to.toFixed(2) + ' · budget from ' + esc(a.budgetFrom) + ' · last ' + a.sample.days + ' days, ' + a.sample.leads + ' leads, ' + a.sample.won + ' won</div>' : '<div class="m">No budget on file — percentages only.</div>') +
      (a.status === 'manual' && a.steps ? '<ol class="m">' + a.steps.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      '<div class="mpl-row" style="margin-top:6px">' + (a.status === 'waiting' ? '<button class="mpl-b g" data-a="mpl-adapply" data-id="' + esc(a.id) + '">' + (ST.sure === 'ad' + a.id ? 'Tap again to apply' : '✅ Apply') + '</button><button class="mpl-b o" data-a="mpl-addis" data-id="' + esc(a.id) + '">✕ Dismiss</button>' : '') +
      (a.status === 'scheduled' ? '<button class="mpl-b r" data-a="mpl-adstop" data-id="' + esc(a.id) + '">⏹ Stop — back to the base budget</button>' : '') + '</div>' +
      '<div class="m">' + (a.connected ? 'Google Ads is connected: ✅ Apply sets each morning\'s LSA budget to that weekday\'s amount (inside your 📈 Trends safety rules).' : 'Not connected to Google Ads: ✅ Apply records it and shows the numbers to set by hand.') + ' Nothing changes without ✅.</div></div>';
  }).join('') + '</div>';
}
function poolHtml(){
  var P = ST.pool;
  var h = '<details class="mpl-card"' + (ST.poolOpen ? ' open' : '') + ' data-pool="1"><summary style="cursor:pointer;font-weight:800">⭐ Photos for marketing' + (P ? ' — ' + P.eligible.length + ' ready · ' + P.candidates.length + ' to look at' : '') + '</summary>';
  if (!P) return h + '<div class="m">Open to load.</div></details>';
  var cell = function(x){ return '<div class="mpl-pick">' + img(P.urls[x.thumbRef], x.job) + '<span>' + esc(x.job) + '</span><button class="mpl-star" data-a="mpl-star" data-id="' + esc(x.id) + '" data-on="' + (x.starred ? '0' : '1') + '" aria-label="' + (x.starred ? 'Remove from marketing' : 'Use for marketing') + '">' + (x.starred ? '⭐' : '☆') + '</button></div>'; };
  return h + '<div class="m" style="margin:6px 0">Ready = ⭐ by a person, or a finished photo the photo check found sharp, well lit, with no face, house number or plate. Jobs whose marketing OK is off never show here (commercial / GC jobs are off unless turned on).</div>' +
    '<b>Ready</b><div class="mpl-grid" style="margin:6px 0 10px">' + (P.eligible.map(cell).join('') || '<span class="m">None yet.</span>') + '</div><b>Finished — tap ☆ to use</b><div class="mpl-grid" style="margin-top:6px">' + (P.candidates.map(cell).join('') || '<span class="m">None.</span>') + '</div></details>';
}
function planView(){
  if (!canSee()) return '<div class="mpl"><div class="mpl-warn">📅 The monthly plan is for the Marketing Manager and admins.</div></div>';
  if (!ST.v && !ST.loading && !ST.err) load();
  if (ST.err) return '<div class="mpl"><div class="mpl-warn">' + esc(ST.err) + '</div><button class="mpl-b o" data-a="mpl-reload">Try again</button></div>';
  if (!ST.v) return '<div class="mpl"><div class="mpl-card">Loading the plan…</div></div>';
  var v = ST.v, pl = v.plan, urls = v.urls || {}, months = v.months.indexOf(v.month) < 0 ? v.months.concat([v.month]).sort() : v.months;
  var days = pl ? Object.keys(pl.days).sort().map(function(d){ return pl.days[d]; }) : [];
  var picked = days.filter(function(d){ return !d.deleted && d.pick && !d.approved && !d.posted; }).length, appr = days.filter(function(d){ return d.approved || d.posted; }).length, unp = days.filter(function(d){ return !d.deleted && !d.pick; }).length;
  var top = '<div class="mpl-card"><div class="mpl-row" style="justify-content:space-between"><div class="mpl-row"><h3 style="margin:0">📅 Posts for</h3><select data-ch="mpl-month">' + months.map(function(m){ return '<option' + (m === v.month ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select>' +
    (pl ? '<span class="mpl-chip ' + (pl.status === 'approved' ? 'ok' : pl.status === 'changed' ? 'no' : '') + '">' + esc({ draft: 'draft — Marketing Manager picks', picked: 'picked — waiting for an admin\'s ✅', approved: 'approved', changed: 'changes need ✅' }[pl.status] || pl.status) + '</span>' : '') +
    '<span class="mpl-chip ' + (v.facebook ? 'ok' : 'no') + '">Facebook ' + (v.facebook ? 'connected' : 'not connected') + '</span></div>' +
    '<div class="mpl-row">' + (pl ? '<button class="mpl-b o" data-a="mpl-export">⬇ Export CSV</button>' : '') + '</div></div>';
  if (!pl) top += '<p class="m">No plan for ' + esc(v.month) + ' yet — the marketing agent drafts next month\'s posts on the 1st.</p>' + (isAdmin() ? '<button class="mpl-b" data-a="mpl-draft">Draft ' + esc(v.month) + ' now</button>' : '');
  else top += '<p class="m" style="margin:8px 0">' + days.length + ' days · ' + appr + ' approved · ' + picked + ' picked, not approved yet · ' + unp + ' not picked. Pick one option a day, edit, 🔁 swap photos, delete or ➕ add. ' + (role() === 'marketing' ? 'When you are done, send them to the admins — nothing posts until an admin approves.' : 'Only ✅ Approve month makes posts; each posts once, on its day.') + '</p>' +
    '<div class="mpl-row">' + (unp ? '<button class="mpl-b o" data-a="mpl-pickall">Pick option A for ' + unp + ' unpicked day(s)</button>' : '') + (picked ? '<button class="mpl-b o" data-a="mpl-send">📤 Send to admins (' + picked + ')</button>' : '') +
    (isAdmin() && picked ? '<button class="mpl-b g" data-a="mpl-approve">' + (ST.sure === 'approve' ? 'Tap again to approve ' + picked + ' post(s)' : '✅ Approve month (' + picked + ' picked)') + '</button>' : '') + '</div>' +
    (pl.sentAt ? '<div class="m">Sent to admins by ' + esc(pl.sentBy) + '.</div>' : '') + (v.facebook ? '' : '<div class="mpl-warn">Facebook is not connected yet: approved posts become a "Ready to post" To-Do with the caption and photo on their day (or use ⬇ Export CSV). The owner connects the Facebook Page in 📈 Trends → Auto-apply connections.</div>');
  top += '</div>';
  return '<div class="mpl">' + top + adHtml(v) + (pl ? poolHtml() + days.map(function(d){ return dayHtml(d, urls); }).join('') : '') + '</div>';
}

/* ── 📸 jobs & LSA leads ── */
function mmViewHtml(){
  if (!canSee()) return '<div class="mpl"><div class="mpl-warn">📸 For the Marketing Manager and admins.</div></div>';
  if (!ST.mm && ST.loading !== 'mm') loadMM();
  var V = ST.mm; if (!V) return '<div class="mpl"><div class="mpl-card">Loading jobs and leads…</div></div>';
  if (V.err) return '<div class="mpl"><div class="mpl-warn">' + esc(V.err) + '</div><button class="mpl-b o" data-a="mpl-mmreload">Try again</button></div>';
  var jobs = V.jobs.filter(function(j){ return ST.jf === 'all' || j.state === ST.jf; }), urls = V.urls || {};
  var cnt = function(st){ return V.jobs.filter(function(j){ return st === 'all' || j.state === st; }).length; };
  var jh = jobs.slice(0, 120).map(function(j){
    return '<div class="mpl-job"><div class="mpl-row" style="justify-content:space-between"><b style="font-size:13.5px">' + esc(j.label) + '</b><span class="mpl-chip ' + (j.state === 'active' ? 'st' : j.state === 'finished' ? 'ok' : '') + '">' + esc(j.status) + (j.pct != null ? ' · ' + j.pct + '%' : '') + '</span></div>' +
      '<div class="m">' + esc([j.street, j.city].filter(Boolean).join(', ')) + (j.start ? ' · started ' + esc(j.start) : '') + (j.done ? ' · done ' + esc(j.done) : '') + '</div>' +
      '<div class="m">' + j.count + ' GrayCo photo(s)' + (j.ccCount ? ' · ' + j.ccCount + ' CompanyCam' : '') + ' · ' + (j.photoOk ? '<span style="color:#166534">✓ OK for marketing</span>' : '<span style="color:#9a3412">✗ not for marketing</span>') + ' <span class="m">(' + esc(j.photoOkWhy) + ')</span>' +
      (isAdmin() ? ' <button class="mpl-b o sm" data-a="mpl-jobok" data-pid="' + esc(j.id) + '" data-on="' + (j.photoOk ? '0' : '1') + '">' + (j.photoOk ? 'Turn off' : 'Turn on') + '</button>' : '') + '</div>' +
      '<div class="mpl-jph">' + j.photos.slice(0, 8).map(function(p){ return '<div>' + (urls[p.thumbRef] ? '<img src="' + esc(urls[p.thumbRef]) + '" alt="' + esc(p.tag || 'photo') + '" loading="lazy">' : '<div style="height:60px;background:#f3f4f6;border-radius:6px"></div>') +
        '<span class="mpl-tg">' + esc(p.before ? 'Before · pairs only' : (p.tag || 'photo')) + (p.eligible ? ' ✓' : '') + '</span>' +
        (p.before ? '' : '<button class="mpl-star" style="width:26px;height:26px;font-size:13px" data-a="mpl-star" data-id="' + esc(p.id) + '" data-on="' + (p.starred ? '0' : '1') + '" aria-label="' + (p.starred ? 'Remove from marketing' : 'Use for marketing') + '">' + (p.starred ? '⭐' : '☆') + '</button>') + '</div>'; }).join('') +
        (!j.photos.length && j.ccCover ? '<div><img src="' + esc(j.ccCover) + '" alt="CompanyCam cover"></div>' : '') + '</div></div>';
  }).join('');
  var lh = V.leads.slice(0, 150).map(function(l){ return '<tr><td>' + esc(new Date(l.at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) + '</td><td>' + esc(l.job) + '</td><td>' + esc(l.type) + '</td><td>' + esc(l.city || '—') + '</td><td>' + esc(l.rating) + '</td><td>' + esc(l.stage) + '</td><td>' + esc(l.assigned) + '</td></tr>'; }).join('');
  return '<div class="mpl"><div class="mpl-card"><h3>📞 Google LSA leads (last 90 days)</h3>' + (lh ? '<div class="mpl-scroll"><table><thead><tr><th>When</th><th>Job</th><th>Type</th><th>City</th><th>Rating</th><th>Stage</th><th>With</th></tr></thead><tbody>' + lh + '</tbody></table></div>' : '<div class="m">No Google LSA leads in the last 90 days.</div>') +
    '<div class="m">No names, phone numbers or charges are shown here.</div></div>' +
    '<div class="mpl-card"><div class="mpl-row" style="justify-content:space-between"><h3 style="margin:0">📸 Jobs and their newest photos</h3><div class="mpl-row">' + [['all', 'All'], ['active', 'Active'], ['finished', 'Finished / closed'], ['lost', 'Lost']].map(function(f){ return '<button class="mpl-b ' + (ST.jf === f[0] ? '' : 'o ') + 'sm" data-a="mpl-jf" data-f="' + f[0] + '">' + f[1] + ' (' + cnt(f[0]) + ')</button>'; }).join('') + '</div></div>' +
    '<div class="m" style="margin:6px 0">Every job, every photo. Tap ☆ on a great finished photo to use it for marketing — only those (and photos the photo check rates great) go into posts. No contract amounts, invoices or pay are shown.</div><div class="mpl-jobs">' + (jh || '<div class="m">No jobs.</div>') + '</div></div></div>';
}

function install(){
  if (!D.getElementById('mpl-css')) { var st = D.createElement('style'); st.id = 'mpl-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); }
  X.VIEWS.monthplan = planView; X.VIEWS.mmview = mmViewHtml;
  function ensure(){ var on = canSee(), ch = false;
    [['mmview', '📸', 'Jobs & LSA leads', 'Every job with its newest photos, ⭐ the best ones, Google LSA leads — no money'], ['monthplan', '📅', 'Monthly plan', 'Next month\'s 30 days of Facebook posts: pick, edit, swap, add — then an admin approves']].forEach(function(sct){
      if (on && !X.SECS.some(function(y){ return y.id === sct[0]; })) { X.SECS.splice(Math.min(1, X.SECS.length), 0, { id: sct[0], ic: sct[1], l: sct[2], d: sct[3] }); ch = true; } });
    if (ch && X.UI.root && X.UI.root.isConnected && X.redrawSoon) X.redrawSoon(); return on; }
  ensure();
  var t2 = 0; (function again(){ if (!ensure() && t2++ < 20) W.setTimeout(again, 1500); })();   /* the role can arrive a moment after start-up (bounded, start-up only — nothing is read from the cloud) */
  var hv = X.VIEWS.home; if (hv) X.VIEWS.home = function(){ ensure(); return hv.apply(this, arguments); };   /* somebody who signed in later than that: looked at again when Marketing opens */
  var A = X.ACT, M = function(){ return ST.month; };
  A['mpl-reload'] = function(){ ST.v = null; ST.err = ''; load(); };
  A['mpl-mmreload'] = function(){ ST.mm = null; loadMM(); };
  A['mpl-month'] = function(t){ ST.month = t.value; ST.v = null; load(); };
  A['mpl-draft'] = function(b){ b.disabled = true; api({ op: 'draft', month: M() }).then(function(j){ after(j, j && j.days ? 'Drafted ' + j.days + ' days (' + j.options + ' options).' : 'Done.'); }); };
  A['mpl-pick'] = function(b){ api({ op: 'pick', month: M(), date: b.getAttribute('data-d'), optionId: b.getAttribute('data-o') }).then(function(j){ after(j, 'Picked.'); }); };
  A['mpl-pickall'] = function(){ api({ op: 'pick_all', month: M() }).then(function(j){ after(j, (j && j.n) + ' day(s) picked — look them over.'); }); };
  A['mpl-edit'] = function(b){ ST.edit = b.getAttribute('data-k'); ST.swap = null; redraw(); };
  A['mpl-cancel'] = function(){ ST.edit = ''; ST.swap = null; ST.add = ''; redraw(); };
  A['mpl-save'] = function(b){ api({ op: 'edit', month: M(), date: b.getAttribute('data-d'), optionId: b.getAttribute('data-o'), caption: D.getElementById('mpl-cap').value, cta: D.getElementById('mpl-cta').value, hashtags: D.getElementById('mpl-tags').value })
    .then(function(j){ if (j && j.ok) ST.edit = ''; after(j, 'Saved.'); }); };
  A['mpl-swap'] = function(b){ ST.swap = { date: b.getAttribute('data-d'), opt: b.getAttribute('data-o'), sel: [] }; ST.edit = ''; if (!ST.pool) loadPool(); redraw(); };
  A['mpl-sel'] = function(b){ var id = b.getAttribute('data-id'), sel = ST.swap.sel, i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else if (sel.length < 4) sel.push(id); redraw(); };
  A['mpl-swapsave'] = function(){ var sw = ST.swap; api({ op: 'swap', month: M(), date: sw.date, optionId: sw.opt, photoIds: sw.sel }).then(function(j){ if (j && j.ok) ST.swap = null; after(j, 'Photo swapped.'); }); };
  A['mpl-delopt'] = function(b){ var k = 'do' + b.getAttribute('data-d') + b.getAttribute('data-o'); if (ST.sure !== k) { ST.sure = k; b.textContent = 'Delete?'; return; } ST.sure = ''; api({ op: 'del_option', month: M(), date: b.getAttribute('data-d'), optionId: b.getAttribute('data-o') }).then(function(j){ after(j, 'Option deleted.'); }); };
  A['mpl-del'] = function(b){ var k = 'dd' + b.getAttribute('data-d'); if (ST.sure !== k) { ST.sure = k; b.textContent = 'Tap again — no post this day'; return; } ST.sure = ''; api({ op: 'delete', month: M(), date: b.getAttribute('data-d') }).then(function(j){ after(j, 'Day deleted — nothing posts that day.'); }); };
  A['mpl-restore'] = function(b){ api({ op: 'restore', month: M(), date: b.getAttribute('data-d') }).then(function(j){ after(j, 'Restored.'); }); };
  A['mpl-time'] = function(t){ api({ op: 'time', month: M(), date: t.getAttribute('data-d'), time: t.value }).then(function(j){ after(j, 'Time saved.'); }); };
  A['mpl-addopen'] = function(b){ ST.add = b.getAttribute('data-d'); redraw(); };
  A['mpl-addsave'] = function(b){ api({ op: 'add', month: M(), date: b.getAttribute('data-d'), caption: D.getElementById('mpl-acap').value, cta: D.getElementById('mpl-acta').value, hashtags: D.getElementById('mpl-atags').value, future: D.getElementById('mpl-afut').checked, jobLabel: D.getElementById('mpl-ajob').value, photoIds: [] })
    .then(function(j){ if (j && j.ok) ST.add = ''; after(j, j && j.future ? 'Added — the Marketing Manager has a 📷 To-Do for the photos.' : 'Added and picked.'); }); };
  A['mpl-send'] = function(b){ b.disabled = true; api({ op: 'send', month: M() }).then(function(j){ after(j, 'Sent — the admins have a ✅ To-Do.'); }); };
  A['mpl-approve'] = function(b){ if (ST.sure !== 'approve') { ST.sure = 'approve'; redraw(); return; } ST.sure = ''; b.disabled = true;
    api({ op: 'approve', month: M() }).then(function(j){ toast(j && j.ok ? j.approved + ' post(s) approved' + (j.skipped && j.skipped.length ? ' · ' + j.skipped.length + ' skipped: ' + j.skipped.map(function(x){ return x.date + ' ' + x.why; }).join('; ') : '') : (j && j.error) || 'Not approved.', !(j && j.ok)); load(); }); };
  A['mpl-export'] = function(){ api({ op: 'export', month: M() }).then(function(j){ if (!(j && j.ok)) { toast((j && j.error) || 'No export.', true); return; }
    try { var u = URL.createObjectURL(new Blob([j.csv], { type: 'text/csv' })), a = D.createElement('a'); a.href = u; a.download = j.name; D.body.appendChild(a); a.click(); a.remove(); W.setTimeout(function(){ URL.revokeObjectURL(u); }, 2000); } catch (e) { toast('Could not download.', true); } }); };
  A['mpl-star'] = function(b, ev){ if (ev && ev.stopPropagation) ev.stopPropagation(); var on = b.getAttribute('data-on') === '1'; b.disabled = true;
    api({ op: 'star', id: b.getAttribute('data-id'), on: on }).then(function(j){ toast(j && j.ok ? (on ? '⭐ Used for marketing.' : 'Taken off the marketing list.') : (j && j.error) || 'Not saved.', !(j && j.ok)); if (j && j.ok) { if (ST.pool) loadPool(); if (ST.mm) loadMM(); } else b.disabled = false; }); };
  A['mpl-jobok'] = function(b){ api({ op: 'job_ok', pid: b.getAttribute('data-pid'), on: b.getAttribute('data-on') === '1' }).then(function(j){ toast(j && j.ok ? 'Saved.' : (j && j.error) || 'Not saved.', !(j && j.ok)); if (j && j.ok) loadMM(); }); };
  A['mpl-jf'] = function(b){ ST.jf = b.getAttribute('data-f'); redraw(); };
  A['mpl-adapply'] = function(b){ var id = b.getAttribute('data-id'); if (ST.sure !== 'ad' + id) { ST.sure = 'ad' + id; redraw(); return; } ST.sure = ''; b.disabled = true;
    api({ op: 'ad_apply', id: id }).then(function(j){ after(j, j && j.scheduled ? 'Applied — each morning gets that weekday\'s budget.' : 'Recorded — set the numbers by hand (steps on the card).'); }); };
  A['mpl-addis'] = function(b){ api({ op: 'ad_dismiss', id: b.getAttribute('data-id') }).then(function(j){ after(j, 'Dismissed.'); }); };
  A['mpl-adstop'] = function(b){ api({ op: 'ad_stop', id: b.getAttribute('data-id') }).then(function(j){ after(j, 'Stopped — the base budget is back.'); }); };
  D.addEventListener('toggle', function(ev){ var t = ev.target; if (t && t.getAttribute && t.getAttribute('data-pool')) { ST.poolOpen = t.open; if (t.open && !ST.pool) loadPool(); } }, true);
}
function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.SECS || !X.ACT) { if (tries++ < 160) W.setTimeout(boot, 500); return; } install(); }   /* a bounded wait for the Marketing screen at start-up only */
boot();
W._gcMktPlan = { state: function(){ return ST; } };
})();
