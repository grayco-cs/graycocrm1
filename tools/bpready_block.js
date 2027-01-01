/* __GC_PATCH_BPREADY__ (tools/patch_BPREADY.py; this file is its word-for-word source; the server: netlify/functions/_lib/bidready.js).
   Owner 12/28: "Everything need to be auto filled out and plans have to be attached" · "We can post it but it's only private. It can only be
   public if there are plans" · "Priority 9 we can post too. But approve. Priority 10 go auto" · "9 needs approval for portal to admin".
     • Approvals: ONE row "Ready for the bid portal (n)" → the list (complete ones first, soonest bid first). Everything found is filled in,
       the rest says "Needs info". An admin posts it public or private; the bid's estimator fills it in and adds plans ("Waiting for an admin").
     • Admins: "On the bid portal without plans (n)": Add plans / Make private / Take down.
     • The lead: "Goes on the bid portal in a few minutes · Undo" after an admin set it to 10.
     • The Bid portal tab: the same list, "Plans are here: make it public?", "n matching subs" → the invite list (admins, patch SUBSORT).
     • The Put on bid portal sheet: no plans → Post private / Add the plans; not an admin → sent to an admin.
   By role: the server says who is an admin (Owner or Admin role). No timer here calls the cloud. */
(function(W, D){
'use strict';
if (!W || W.__GC_PATCH_BPREADY__) return; W.__GC_PATCH_BPREADY__ = true;
var RI = W.__GC_NATIVE_SETINTERVAL__ || W.__GC_RAW_SETINTERVAL__ || W.setInterval, ST = W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC BPREADY]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function pl(n, w){ return n + ' ' + w + (n === 1 ? '' : 's'); }
function md(d){ d = s(d); return /^\d{4}-\d{2}-\d{2}/.test(d) ? (+d.slice(5, 7)) + '/' + (+d.slice(8, 10)) : ''; }
function tm(t){ var m = /^(\d{1,2}):(\d{2})/.exec(s(t)); if (!m) return ''; var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); }
function api(body){ return W.fetch('/.netlify/functions/bid-inbox?planpick=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; return j; }); }, function(){ return { error: 'No connection. Try again.' }; }); }
function hub(body){ return W.fetch('/.netlify/functions/bid-hub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
  .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; if (!r.ok && !j.error) j.error = 'The server answered ' + r.status; return j; }); }, function(){ return { error: 'No connection. Try again.' }; }); }

/* ── what the server gave (one read, shared with Ready to post: _gcPPLogin) ── */
var AUTO = {}, STOPPED = {};
function pp(){ return W._gcPPLogin || {}; }
function cards(){ return arr(pp().ready && pp().ready()).filter(function(d){ return d && d.group === 'bid' && d.state !== 'posted'; }); }
function bp(){ var x = pp().bp && pp().bp(); return x && typeof x === 'object' ? x : {}; }
function admin(){ var b = bp(); if (b.admin !== undefined) return !!b.admin; try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function sorted(){ return cards().slice().sort(function(a, b){ return (b.complete ? 1 : 0) - (a.complete ? 1 : 0) || (s(a.bidDue) || '9999').localeCompare(s(b.bidDue) || '9999') || s(a.leadTitle).localeCompare(s(b.leadTitle)); }); }
function noPlansL(){ return admin() ? arr(bp().noPlans) : []; }
function reload(){ try { if (pp().readyLoad) pp().readyLoad(); } catch (e) { warn(e); } }
function jobsAgain(){ try { if (W._gcSys && W._gcSys.bp && W._gcSys.bp.load) W._gcSys.bp.load(true); } catch (e) {} try { if (W._gcBidPost && W._gcBidPost.jobs) W._gcBidPost.jobs(true); } catch (e) {} }

/* ── Approvals: one row for the cards, one for the jobs without plans ── */
function groups(){
  var L = sorted(), n = L.length, N = noPlansL(), out = [], adm = admin();
  if (n) { var ok = L.filter(function(d){ return d.complete; }).length, first = L.filter(function(d){ return d.bidDue; }).sort(function(a, b){ return s(a.bidDue).localeCompare(s(b.bidDue)); })[0], due = L.filter(function(d){ return d.canPost; }).length;
    out.push({ id: 'bids', title: 'Ready for the bid portal (' + n + ')', sub: (ok ? ok + ' complete' : 'none complete yet') + (n - ok ? ' · ' + (n - ok) + ' need info' : '') + (first ? ' · next bid due ' + md(first.bidDue) + ' ' + s(first.leadTitle) : ''), mine: adm || !!due || n > ok, urgent: L.some(function(d){ return d.urgent; }), waits: adm ? 'an admin' : 'Waiting for an admin' }); }
  if (N.length) { var pub = N.filter(function(x){ return x.pub; }).length;
    out.push({ id: 'noplans', title: 'On the bid portal without plans (' + N.length + ')', sub: (pub ? 'Urgent: subs can see ' + pl(pub, 'public job') + ' without plans · ' : '') + N.slice(0, 3).map(function(x){ return s(x.title) + (x.due ? ' (' + md(x.due) + ')' : ''); }).join(', ') + (N.length > 3 ? ' +' + (N.length - 3) : ''), mine: true, urgent: !!pub, waits: 'an admin' }); }
  return out;
}
function rows(){ return groups().map(function(g){ return { key: 'nt:bpr:' + g.id, drop: 'td:nt:bpr:' + g.id, id: g.id, src: 'bp', group: 'bp', kind: 'bid_group', kindL: g.id === 'bids' ? 'Ready for the bid portal' : 'No plans on the bid portal', icon: g.id === 'bids' ? '🏗' : '⚠️', title: g.title,
  pid: '', job: '', pm: '', step: 'admin', waits: g.waits, since: 0, clock: '', amount: 0, mine: g.mine, escalated: g.urgent, chain: g.sub, approve: { l: g.id === 'bids' ? 'Open the list' : 'See the jobs', f: function(){ open(g.id); } }, open: null, doc: null, edit: null }; }); }
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(rows);
/* … and in the ONE approval set (the count, the phone's My Approvals) */
function setAdd(r){ try { if (!r || !r.groups) return r; var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
  groups().forEach(function(x){ var id = 'nt:bpr:' + x.id; if (!x.mine || have[id]) return; n++; g.push({ id: id, title: (x.id === 'bids' ? '🏗 ' : '⚠️ ') + x.title, sub: x.sub, act: { l: x.id === 'bids' ? 'Open the list' : 'See the jobs', f: function(){ open(x.id); } } }); }); if (n) r.total = (r.total || 0) + n; } catch (e) { warn(e); } return r; }
function wrapSet(){ var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcBPR) return; var w = function(){ return setAdd(f.apply(this, arguments)); }; try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {} w.__gcBPR = true; W._gcApprovalSet = w; fresh(true); }
var LAST = '';
function fresh(force){ var g = groups().map(function(x){ return x.id + x.title + x.sub; }).join('|'); if (!force && g === LAST) return; LAST = g; try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} }

/* ── the list ── */
var UI = { open: '', ed: {}, busy: {}, msg: {}, ask: {}, top: '', dirty: false };
function css(){
  if (D.getElementById('gcbr-css')) return; var st = D.createElement('style'); st.id = 'gcbr-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '#gcbr-modal{position:fixed;inset:0;z-index:2147482000;background:rgba(17,24,39,.55);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:24px 12px;-webkit-overflow-scrolling:touch}'
    + '.gcbr{font:14px/1.45 Inter,system-ui,Arial,sans-serif;color:#1f2937}#gcbr-modal .gcbr{background:#fff;border-radius:16px;max-width:860px;width:100%;box-sizing:border-box;padding:18px}'
    + '.gcbr h3{margin:0;font-size:20px;color:#111827}.gcbr .sub{color:#4b5563;margin:2px 0 12px}.gcbr .top{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}'
    + '.gcbr button{font:700 14px Inter,system-ui,Arial,sans-serif;border:1px solid #d1d5db;background:#fff;color:#1f2937;border-radius:10px;padding:0 14px;min-height:42px;cursor:pointer}.gcbr button.go{background:#15803d;border-color:#15803d;color:#fff}.gcbr button.red{color:#991b1b;border-color:#fca5a5}.gcbr button.lnk{border:0;background:none;color:#166534;text-decoration:underline;padding:0 4px}.gcbr button:disabled{opacity:.5;cursor:default}'
    + '.gcbr .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}'
    + '.gcbr .c{border:1px solid #e5e7eb;border-radius:12px;margin:0 0 10px;background:#fff;overflow:hidden}.gcbr .c.ok{border-left:5px solid #16a34a}.gcbr .c.q{border-left:5px solid #f59e0b}.gcbr .c.bad{border-left:5px solid #dc2626}'
    + '.gcbr .ch{padding:12px 14px;cursor:pointer}.gcbr .t{font-weight:800;font-size:16px;color:#111827;overflow-wrap:anywhere}.gcbr .m{color:#4b5563;font-size:13.5px;margin-top:2px;overflow-wrap:anywhere}'
    + '.gcbr .tag{display:inline-block;border-radius:999px;padding:2px 9px;font-weight:700;font-size:12.5px;background:#f3f4f6;color:#374151;margin:4px 6px 0 0}.gcbr .tag.g{background:#dcfce7;color:#166534}.gcbr .tag.a{background:#fef3c7;color:#92400e}.gcbr .tag.r{background:#fee2e2;color:#991b1b}'
    + '.gcbr .cb{padding:2px 14px 14px;border-top:1px solid #f3f4f6}.gcbr .grid{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.gcbr label.f{display:block;font-weight:700;font-size:13px;margin:12px 0 3px;color:#374151}.gcbr label.f i{font-style:normal;color:#b45309}'
    + '.gcbr input[type=text],.gcbr input[type=date],.gcbr input[type=time],.gcbr textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:9px;padding:9px 10px;font:15px Inter,system-ui,Arial,sans-serif;color:#111827;background:#fff;min-height:42px}.gcbr textarea{min-height:96px}.gcbr .dt{display:flex;gap:6px}.gcbr .dt input[type=time]{max-width:130px}.gcbr .miss{border-color:#f59e0b!important;background:#fffbeb!important}'
    + '.gcbr .fl{display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #f3f4f6}.gcbr .fl span{flex:1;min-width:0;overflow-wrap:anywhere}.gcbr .box{background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;margin-top:12px}.gcbr .box.r{background:#fef2f2;border-color:#fecaca}'
    + '.gcbr .ck{display:flex;gap:8px;align-items:center;padding:4px 0;min-height:32px}.gcbr .ck input{width:20px;height:20px}.gcbr .err{color:#991b1b;font-weight:700;margin-top:8px;min-height:1em}.gcbr .good{color:#166534;font-weight:700}'
    + '.gcbr-line{margin:8px 16px;padding:10px 12px;border-radius:10px;background:#f0fdf4;border:1px solid #86efac;color:#14532d;font:600 13.5px/1.4 Inter,system-ui,Arial,sans-serif;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gcbr-line span{flex:1;min-width:160px}.gcbr-line button{font:700 13.5px Inter,system-ui,Arial,sans-serif;border:1px solid #166534;background:#fff;color:#166534;border-radius:9px;min-height:38px;padding:0 12px;cursor:pointer}'
    + '#gcbr-tab{margin:8px 0;padding:10px 12px;border:1px solid #e5e7eb;border-radius:12px;background:#fff}#gcbr-tab .ln{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px solid #f3f4f6}#gcbr-tab .ln:first-child{border-top:0}#gcbr-tab .ln>span{flex:1;min-width:180px;overflow-wrap:anywhere}'
    + '@media(max-width:640px){#gcbr-modal{padding:0}#gcbr-modal>.gc-pu-bar~.gcbr .top [data-br="x"],#gcbr-modal>.gc-pu-bar~.gcbr .top h3{display:none}#gcbr-modal .gcbr{border-radius:0;min-height:100%;padding:14px 12px 90px}.gcbr .grid{grid-template-columns:1fr}.gcbr .bar button{flex:1 1 140px}}';
  D.head.appendChild(st);
}
function need(d, k){ return arr(d.needs).filter(function(x){ return x.k === k; })[0] || null; }
function lab(d, k, l){ var n = need(d, k); return '<label class="f">' + esc(l) + (n ? ' <i>Needs info: ' + esc(n.todo) + '</i>' : '') + '</label>'; }
function inp(d, k, v, ph, type){ return '<input type="' + (type || 'text') + '" data-br-k="' + k + '" value="' + esc(v) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (need(d, k) ? ' class="miss"' : '') + ' aria-label="' + esc(ph || k) + '">'; }
function walkOf(b){ var w = b.walk; if (!w) return { d: '', t: '', n: '' }; if (typeof w === 'string') return { d: /^\d{4}-/.test(w) ? w.slice(0, 10) : '', t: '', n: /^\d{4}-/.test(w) ? '' : w }; return { d: s(w.date).slice(0, 10), t: s(w.time), n: s(w.location) + (w.mandatory ? (s(w.location) ? ' · ' : '') + 'mandatory' : ''), l: s(w.location), m: w.mandatory === true }; }
function cardBody(d){
  var b = d.body || {}, w = walkOf(b), id = esc(d.id), pOk = d.plans && d.plans.state === 'ok', adm = !!d.canPost, iv = arr(d.invite), busy = !!UI.busy[d.id];
  var h = lab(d, 'title', 'Job title') + inp(d, 'title', b.title, 'Job title')
    + '<div class="grid"><div>' + lab(d, 'address', 'Address') + inp(d, 'address', b.address, 'Street address') + '</div><div>' + lab(d, 'city', 'City and state') + inp(d, 'city', b.city, 'City, state') + '</div>'
    + '<div>' + lab(d, 'ourDue', 'Our bid date') + '<div class="dt">' + inp(d, 'ourDue', s(b.ourDue).slice(0, 10), '', 'date') + inp(d, 'ourDueTime', b.ourDueTime, '', 'time') + '</div></div><div>' + lab(d, 'due', 'Subs\' date (one business day before)') + '<div class="dt">' + inp(d, 'due', s(b.due).slice(0, 10), '', 'date') + inp(d, 'dueTime', b.dueTime, '', 'time') + '</div></div></div>'
    + lab(d, 'scope', 'Scope of work') + '<textarea data-br-k="scope"' + (need(d, 'scope') ? ' class="miss"' : '') + ' aria-label="Scope of work">' + esc(b.scope) + '</textarea>'
    + lab(d, 'trades', 'Trades we need prices on (put a comma between them)') + inp(d, 'trades', arr(b.trades).join(', '), 'Roofing, Drywall')
    + '<div class="grid"><div>' + lab(d, 'walk', 'Pre-bid or site visit') + '<div class="dt"><input type="date" data-br-k="walkd" value="' + esc(w.d) + '" aria-label="Site visit date"' + (need(d, 'walk') ? ' class="miss"' : '') + '><input type="time" data-br-k="walkt" value="' + esc(w.t) + '" aria-label="Site visit time"></div>' + (w.n ? '<div class="m">' + esc(w.n) + '</div>' : '') + '<label class="ck"><input type="checkbox" data-br-k="nowalk"' + (b.noWalk ? ' checked' : '') + '> No site visit</label></div>'
    + '<div>' + lab(d, 'contact', 'Contact rules (staff only)') + inp(d, 'contact', b.contact, 'Who takes questions') + '<div class="dt" style="margin-top:6px">' + inp(d, 'questionsDue', s(b.questionsDue).slice(0, 10), 'Questions until', 'date') + '</div><div class="m">Questions until</div></div></div>'
    + lab(d, 'plans', 'Plans and addenda') + (arr(d.files).length ? arr(d.files).map(function(f){ return '<div class="fl"><span>📄 ' + esc(f.name) + (f.kind && f.kind !== 'plans' ? ' <small>(' + esc(f.kind) + ')</small>' : '') + '</span><button type="button" class="lnk" data-br="off" data-id="' + id + '" data-ref="' + esc(f.ref) + '">Leave out</button></div>'; }).join('') : '')
    + (arr(d.held).length ? '<div class="m" data-br-held="' + id + '">Kept back, the subs do not see these:</div>' + arr(d.held).map(function(f){ return '<div class="fl"><span>🔒 ' + esc(f.name) + '</span><button type="button" class="lnk" data-br="putin" data-id="' + id + '" data-ref="' + esc(f.ref) + '">Put in</button></div>'; }).join('') : '')   /* BPREADY2 */
    + arr(d.links).map(function(x){ return '<div class="fl"><span>🔗 ' + (x.url ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.label || 'Plans link') + '</a>' : esc(x.label)) + '</span></div>'; }).join('')
    + (pOk ? '<div class="m good">✓ Plans open</div>' : '<div class="box"><b>No plans yet.</b> It can go on only private (the subs you invite). Add the plans to make it public.' + (d.room ? '<div class="m">' + (d.room.url ? 'The plans are in the GC\'s plan room: <a href="' + esc(d.room.url) + '" target="_blank" rel="noopener">' + esc(d.room.name || 'open it') + '</a>' : 'The plans are in the GC\'s plan room' + (d.room.name ? ' (' + esc(d.room.name) + ')' : '') + '. An admin can open it.') + '</div>' : '') + '</div>')
    + '<div class="bar"><button type="button" class="' + (pOk ? '' : 'go') + '" data-br="up" data-id="' + id + '">Add plans</button><input type="file" multiple data-br-file="' + id + '" accept=".pdf,.png,.jpg,.jpeg,.heic,.webp,.tif,.tiff,.dwg,.dxf,.zip,application/pdf,image/*" style="display:none"><input type="text" data-br-k="link" placeholder="or paste a plans link (https://…)" aria-label="Plans link" style="flex:1 1 220px;width:auto"></div>'
    + '<label class="f">Matching subs (' + iv.length + ')</label>' + (iv.length ? '<div class="m">' + (adm ? 'The ticked ones are invited when you post it.' : 'An admin decides; the ticked ones are invited when it is posted.') + (pOk ? '' : ' An invite without plans gets no bids, so nobody is ticked.') + '</div>' + iv.map(function(x){ return '<label class="ck"><input type="checkbox" data-br-pick="' + esc(low(x.email)) + '"' + (x.selected !== false && pOk ? ' checked' : '') + (pOk ? '' : ' disabled') + '> ' + esc(x.name || x.email) + '</label>'; }).join('') : '<div class="m">None yet for these trades.</div>')
    + '<div class="err" data-br-msg="' + id + '">' + esc(UI.msg[d.id] || '') + '</div><div class="bar">';
  if (adm) h += (pOk ? '<button type="button" class="go" data-br="post" data-vis="public" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>Post public</button>' : '') + '<button type="button" class="' + (pOk ? '' : 'go') + '" data-br="post" data-vis="private" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>🔒 Post private</button>';
  h += '<button type="button" data-br="save" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>Save</button><button type="button" data-br="lead" data-lead="' + esc(d.leadId) + '">Open the lead</button>';
  if (adm) h += '<button type="button" class="red" data-br="no" data-id="' + id + '"' + (busy ? ' disabled' : '') + '>' + (UI.ask[d.id] ? 'Tap again: don\'t post it' : 'Don\'t post') + '</button>';
  else h += '<span class="tag a">Waiting for an admin</span>';
  return h + '</div>';
}
function cardH(d){
  var b = d.body || {}, pOk = d.plans && d.plans.state === 'ok', nd = arr(d.needs).filter(function(x){ return x.k !== 'plans'; }), op = !!UI.ed[d.id];
  return '<div class="c ' + (d.complete ? 'ok' : 'q') + '" data-br-card="' + esc(d.id) + '"><div class="ch" data-br="tog" data-id="' + esc(d.id) + '" role="button" tabindex="0" aria-expanded="' + op + '"><div class="t">' + (d.urgent ? '⚡ ' : '') + esc(d.leadTitle || b.title) + '</div>'
    + '<div class="m">' + (d.bidDue ? 'Our bid ' + md(d.bidDue) + (b.ourDueTime ? ' ' + tm(b.ourDueTime) : '') + (b.due ? ' · subs ' + md(b.due) : '') : 'No bid date yet') + (b.city ? ' · ' + esc(b.city) : '') + (arr(b.trades).length ? ' · ' + esc(arr(b.trades).slice(0, 4).join(', ')) + (arr(b.trades).length > 4 ? ' +' + (arr(b.trades).length - 4) : '') : '') + '</div>'
    + (d.prio ? '<span class="tag">Priority ' + d.prio + '</span>' : '<span class="tag">Assigned bid</span>') + (pOk ? '<span class="tag g">Plans: ' + (arr(d.files).length ? pl(arr(d.files).length, 'file') : 'link') + '</span>' : '<span class="tag r">No plans</span>') + (nd.length ? '<span class="tag a">Needs info: ' + esc(nd.map(function(x){ return x.l; }).join(', ')) + '</span>' : '<span class="tag g">Filled in</span>') + (d.canPost ? '' : '<span class="tag a">Waiting for an admin</span>')
    + '</div>' + (op ? '<div class="cb">' + cardBody(d) + '</div>' : '') + '</div>';
}
function noPlansH(){
  var N = noPlansL(); if (!N.length) return '';
  return '<div data-br-np><h3 style="font-size:16px;margin:4px 0 2px;color:#991b1b">On the bid portal without plans (' + N.length + ')</h3><div class="sub">Subs can\'t bid without plans. Nothing changes until you tap.</div>' + N.map(function(x){ var id = esc(x.id), k = 'np:' + x.id;
    return '<div class="c bad" data-br-npj="' + id + '"><div class="ch" style="cursor:default"><div class="t">' + esc(x.title || 'Bid job') + '</div><div class="m">' + (x.due ? 'Subs\' bid date ' + md(x.due) : 'No bid date') + (x.why ? ' · ' + esc(x.why) : '') + '</div>' + (x.pub ? '<span class="tag r">Urgent: public without plans</span>' : '<span class="tag">🔒 Private</span>') + (arr(x.missing).length ? '<span class="tag a">Missing: ' + esc(arr(x.missing).join(', ')) + '</span>' : '')
      + '<div class="bar"><button type="button" class="go" data-br="np-add" data-job="' + id + '">Add plans</button>' + (x.pub ? '<button type="button" data-br="np-priv" data-job="' + id + '">🔒 Make private</button>' : '') + '<button type="button" class="red" data-br="np-down" data-job="' + id + '">' + (UI.ask[k] ? 'Tap again: take it down' : 'Take down') + '</button></div><div class="err" data-br-msg="' + esc(k) + '">' + esc(UI.msg[k] || '') + '</div></div></div>'; }).join('') + '</div>';
}
function draw(){
  var m = D.getElementById('gcbr-modal'); if (!m) return; var L = sorted(), adm = admin(), y = m.scrollTop, all = L.filter(function(d){ return d.canPost && d.complete && +d.prio >= 10; }).length;
  var np = noPlansH(), list = '<div data-br-list>' + (L.length ? '<h3 style="font-size:16px;margin:10px 0 8px">' + (np ? 'Ready for the bid portal (' + L.length + ')' : 'Complete ones first, soonest bid first') + '</h3>' + L.map(cardH).join('') : '<div class="sub">No bids are waiting for the bid portal.</div>') + '</div>';
  (m.querySelector(':scope > .gcbr') || m.firstChild).innerHTML = '<div class="top"><div><h3>' + (UI.open === 'noplans' ? 'Bid portal' : 'Ready for the bid portal (' + L.length + ')') + '</h3><div class="sub">' + (adm ? 'Filled in by the CRM. Nothing here is on the bid site until you post it.' : 'Fill in what is missing and add the plans. An admin posts it.') + '</div></div><button type="button" data-br="x" aria-label="Close">✕</button></div>'
    + (adm && all ? '<div class="bar" style="margin:0 0 12px"><button type="button" class="go" data-br="all"' + (UI.busy.all ? ' disabled' : '') + '>' + (UI.busy.all ? 'Posting…' : UI.ask.all ? 'Tap again: post ' + all : 'Post all ready (' + all + ')') + '</button><span class="m">Priority 10, with plans and nothing missing.</span></div>' : '') + '<div class="err" data-br-msg="top">' + esc(UI.top) + '</div>'
    + (UI.open === 'noplans' ? np + list : list + np);
  m.scrollTop = y; UI.dirty = false;
}
function open(which, id){ css(); close(); UI.open = which || 'bids'; UI.top = ''; UI.ask = {}; UI.msg = {}; UI.ed = {}; if (id) UI.ed[id] = 1; var m = D.createElement('div'); m.id = 'gcbr-modal'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Ready for the bid portal'); m.appendChild(D.createElement('div')).className = 'gcbr';
  m.addEventListener('click', click); m.addEventListener('input', function(){ UI.dirty = true; }); m.addEventListener('change', change); D.body.appendChild(m); draw(); reload(); if (id) ST.call(W, function(){ var c = m.querySelector('[data-br-card="' + id + '"]'); if (c) c.scrollIntoView({ block: 'start' }); }, 30); }
function close(){ var m = D.getElementById('gcbr-modal'); if (m) m.remove(); }
function one(id){ return cards().filter(function(d){ return d.id === id; })[0] || null; }
function say(k, t, ok){ UI.msg[k] = ok ? '' : t; var x = D.querySelector('#gcbr-modal [data-br-msg="' + k + '"]'); if (x) { x.textContent = t; x.className = 'err' + (ok ? ' good' : ''); } }
/* only what was changed goes to the server: the rest keeps filling itself in */
function changes(id){
  var c = D.querySelector('#gcbr-modal [data-br-card="' + id + '"] .cb'), d = one(id); if (!c || !d) return null; var b = d.body || {}, out = {}, v = function(k){ var e = c.querySelector('[data-br-k="' + k + '"]'); return e ? s(e.value) : ''; };
  ['title', 'address', 'city', 'due', 'dueTime', 'ourDue', 'ourDueTime', 'scope', 'questionsDue', 'contact'].forEach(function(k){ var x = v(k), was = /^(due|ourDue|questionsDue)$/.test(k) ? s(b[k]).slice(0, 10) : s(b[k]); if (x !== was) out[k] = x; });
  var tr = v('trades').split(/\s*[,;\n]\s*/).filter(Boolean); if (tr.join('|') !== arr(b.trades).join('|')) out.trades = tr;
  var w = walkOf(b), nw = c.querySelector('[data-br-k="nowalk"]'); if (nw && nw.checked && !b.noWalk) out.walk = { none: true }; else if (v('walkd') !== w.d || v('walkt') !== w.t) out.walk = v('walkd') ? { date: v('walkd'), time: v('walkt'), location: w.l, mandatory: w.m } : null; else if (nw && !nw.checked && b.noWalk) out.walk = null;
  var u = v('link'); if (u) out.links = [{ url: u, label: 'Plans' }];
  if (d.plans && d.plans.state === 'ok') { var p = {}, any = false; arr(d.invite).forEach(function(x){ var e = c.querySelector('[data-br-pick="' + low(x.email) + '"]'); if (e && e.checked !== (x.selected !== false)) { p[low(x.email)] = !!e.checked; any = true; } }); if (any) out.picks = p; }
  return out;
}
function took(id, j){ if (j && j.draft && pp().take) pp().take(j.draft); }
function save(id, extra, quiet){
  var c = changes(id), body = Object.assign({}, c || {}, extra || {}); if (c && c.links && !/^https?:\/\/\S+$/i.test(c.links[0].url)) { say(id, 'Paste a full link (https://…).'); return Promise.resolve({ error: 'link' }); }
  if (!Object.keys(body).length) { if (!quiet) say(id, 'Nothing to save.', true); return Promise.resolve({ ok: true }); }
  return api(Object.assign({ op: 'ready.save', id: id }, body)).then(function(j){ if (j.error) { say(id, j.error); return j; } took(id, j); UI.dirty = false; if (!quiet) { UI.msg[id] = ''; draw(); if (c && c.links && j.draft && !arr(j.draft.links).some(function(x){ return !x.url || s(x.url) === c.links[0].url; })) say(id, 'Saved, but that link is not a plan folder or plan file.'); else say(id, 'Saved.', true); } return j; });
}
function upload(id, list){
  var d = one(id), fs = Array.prototype.slice.call(list || []); if (!d || !fs.length) return Promise.resolve(); var BP = W._gcBidPost || {};
  if (typeof W._gcStoreFile !== 'function') { say(id, 'Files can\'t be added on this device right now. Paste a link.'); return Promise.resolve(); }
  say(id, 'Uploading ' + pl(fs.length, 'file') + '…', true); if (W.GCBigUpload) { try { W.GCBigUpload.prefetch(fs, 'crm'); } catch (e) {} }
  var cut = W.GCPlanSplit ? W.GCPlanSplit.expand(fs, function(t){ say(id, t, true); }).then(null, function(){ return fs; }) : Promise.resolve(fs), got = [], left = [];
  return cut.then(function(L){ return arr(Array.prototype.slice.call(L)).reduce(function(p, f){ return p.then(function(){ return W._gcStoreFile(f, { kind: 'doc', pid: d.leadId, name: f.name }).then(function(meta){ if (!meta || !/^sb:crm-files\//.test(s(meta.ref))) { left.push(f.name); return; }
      var x = { ref: meta.ref, name: s(f.name) || 'File', type: s(f.type), size: +f.size || 0, category: BP.catOf ? BP.catOf(f.name) : 'Plans' }; got.push(x); try { if (BP.saveDoc) BP.saveDoc({ leadId: d.leadId }, meta, x.name, x.type, x.size); } catch (e) { warn(e); } }, function(){ left.push(f.name); }); }); }, Promise.resolve()); })
    .then(function(){ if (!got.length) { say(id, 'Not uploaded: ' + left.slice(0, 3).join(', ') + '. Try again.'); return; } return save(id, { files: got }, true).then(function(j){ if (j.error) return; draw(); say(id, pl(got.length, 'file') + ' added.' + (left.length ? ' Not uploaded: ' + left.slice(0, 3).join(', ') : ''), !left.length); }); });
}
function post(id, vis){
  UI.busy[id] = 1; say(id, 'Posting…', true); var d = one(id);
  return save(id, null, true).then(function(j){ if (j.error) { delete UI.busy[id]; return; }
    return api({ op: 'ready.post', id: id, vis: vis }).then(function(r){ delete UI.busy[id];
      if (r.error) { UI.msg[id] = r.error; reload(); draw(); return; }
      toast('On the bid portal (' + (r.visibility === 'public' ? 'public' : '🔒 private') + '): ' + s(d && d.leadTitle) + (r.invited ? ' · ' + pl(r.invited, 'sub') + ' invited' : '') + (r.inviteError ? ' · invites not sent: ' + r.inviteError : '')); if (pp().drop) pp().drop(id); delete UI.ed[id]; draw(); reload(); jobsAgain(); }); });
}
function twice(k, b, t){ if (UI.ask[k]) { delete UI.ask[k]; return true; } UI.ask[k] = 1; b.textContent = t; return false; }
function click(ev){
  var t = ev.target; if (t && t.id === 'gcbr-modal') { if (!UI.dirty) close(); return; } var b = t && t.closest && t.closest('[data-br]'); if (!b || b.disabled) return; var a = b.getAttribute('data-br'), id = s(b.getAttribute('data-id')), job = s(b.getAttribute('data-job')); ev.preventDefault(); ev.stopPropagation();
  if (a === 'x') return close();
  if (a === 'tog') { var was = UI.ed[id]; if (was && UI.dirty) { save(id, null, true).then(function(j){ if (!j.error) { delete UI.ed[id]; draw(); } }); return; } var go = function(){ UI.ed = {}; if (!was) UI.ed[id] = 1; draw(); }; var o = Object.keys(UI.ed)[0]; if (o && UI.dirty) { save(o, null, true).then(function(j){ if (!j.error) go(); }); return; } return go(); }
  if (a === 'save') return void save(id);
  if (a === 'putin') { var hf = arr((cards().filter(function(x){ return x.id === id; })[0] || {}).held).filter(function(x){ return x.ref === b.getAttribute('data-ref'); })[0]; if (hf) save(id, { files: [{ ref: hf.ref, name: hf.name, type: hf.type, size: hf.size }] }, true).then(function(j){ if (!j.error) draw(); }); return; }   /* BPREADY2: a person's decision */
  if (a === 'off') return void save(id, { off: [b.getAttribute('data-ref')] }, true).then(function(j){ if (!j.error) draw(); });
  if (a === 'up') { var f = D.querySelector('#gcbr-modal [data-br-file="' + id + '"]'); if (f) f.click(); return; }
  if (a === 'post') { b.disabled = true; return void post(id, b.getAttribute('data-vis')); }
  if (a === 'lead') { var l = b.getAttribute('data-lead'); close(); return openLead(l); }
  if (a === 'no') { if (!twice(id, b, 'Tap again: don\'t post it')) return; return void api({ op: 'ready.dismiss', id: id }).then(function(j){ if (j.error) return say(id, j.error); toast('Not on the bid portal: ' + s((one(id) || {}).leadTitle)); if (pp().drop) pp().drop(id); draw(); reload(); }); }
  if (a === 'all') { if (!twice('all', b, 'Tap again to post them')) return; UI.busy.all = 1; draw(); return void api({ op: 'ready.postall' }).then(function(j){ delete UI.busy.all; UI.top = j.error ? j.error : pl(j.posted || 0, 'job') + ' posted.' + (j.left ? ' ' + j.left + ' more: tap again.' : '') + (arr(j.failed).length ? ' Not posted: ' + arr(j.failed).slice(0, 3).join('; ') : ''); draw(); reload(); jobsAgain(); }); }
  if (a === 'np-add') { close(); return addPlans(job); }
  if (a === 'np-priv') { b.disabled = true; return void hub({ op: 'visibility', jobId: job, mode: 'private' }).then(function(j){ if (j.error) { b.disabled = false; return say('np:' + job, j.error); } toast('🔒 Private: only the subs you invite see it'); arr(bp().noPlans).forEach(function(x){ if (x.id === job) x.pub = false; }); draw(); reload(); jobsAgain(); }); }
  if (a === 'np-down') { if (!twice('np:' + job, b, 'Tap again: take it down')) return; b.disabled = true; return void hub({ op: 'unpost', jobId: job }).then(function(j){ if (j.error) { b.disabled = false; return say('np:' + job, j.error); } toast('Taken off the bid portal (it is in Archived)'); var N = arr(bp().noPlans); for (var i = N.length - 1; i >= 0; i--) if (N[i].id === job) N.splice(i, 1); draw(); reload(); jobsAgain(); }); }
}
function change(ev){ var t = ev.target; UI.dirty = true; if (t && t.getAttribute && t.getAttribute('data-br-file')) { var id = t.getAttribute('data-br-file'), L = t.files; upload(id, L).then(function(){ try { t.value = ''; } catch (e) {} }); } }
function openLead(id){ if (!id) return; try { if (W._setView) W._setView('leads'); } catch (e) {} ST.call(W, function(){ try { W._gcLeadsHub.open(id); } catch (e) { warn(e); } }, 400); }
/* Manage → Plans of a job on the portal */
function addPlans(job){ if (!W._gcSys2 || !W._gcSys2.open) return toast('Still loading. Try again in a moment.', true); W._gcSys2.open(job, 'plans'); }

/* ── the lead ── */
function waiting(id){ if (!id || STOPPED[id]) return false; if (AUTO[id]) return Date.now() - AUTO[id].at < 20 * 60000; return arr(bp().auto).some(function(x){ return s(x.leadId) === id; }); }
function setWaiting(id, was){ delete STOPPED[id]; AUTO[id] = { at: Date.now(), was: +was || 0 }; paintLead(); }
function undo(id, b){
  if (b) b.disabled = true;
  return api({ op: 'ready.undo10', leadId: id }).then(function(j){ if (j.error) { if (b) b.disabled = false; toast(j.error, true); if (/already on/.test(j.error)) { delete AUTO[id]; reload(); } return j; }
    var was = AUTO[id] && AUTO[id].was; STOPPED[id] = 1; delete AUTO[id];
    if (was && W._gcLeadsHub && W._gcLeadsHub.patchLead) { var at = new Date().toISOString(), by = ''; try { by = s((W._gcMeNow || {}).name); } catch (e) {}
      try { Promise.resolve(W._gcLeadsHub.patchLead(id, function(l){ l.priority = was; l.prioritySetAt = at; l.prioritySetBy = by || 'staff'; l.activity = arr(l.activity).concat([{ at: at, type: 'priority', text: 'Priority 10 → ' + was, by: by }]); })).then(function(){ try { if (W._supaUpsertNow && W._crm && Array.isArray(W._crm.leads)) W._supaUpsertNow('leads', W._crm.leads); } catch (e) {} try { W._gcLeadsHub.open(id); } catch (e) {} }); } catch (e) { warn(e); } }
    toast('Stopped. It does not go on the bid portal' + (was ? ', priority is ' + was + ' again.' : '.')); paintLead(); return j; });
}
function paintLead(){
  var dr = D.getElementById('gcl-drawer'); if (!dr) return; var id = ''; try { id = s(W._gcLeadsHub.ui().open); } catch (e) {} var old = dr.querySelector('#gcbr-lead'), h = '';
  if (id) { if (waiting(id)) h = '<span>🏗 Goes on the bid portal in a few minutes</span><button type="button" data-br-l="undo">Undo</button>';
    else { var c = cards().filter(function(d){ return s(d.leadId) === id; })[0]; if (c) h = '<span>🏗 Filled in for the bid portal. ' + (c.canPost ? (c.complete ? 'Ready for you to post.' : 'Something is missing.') : 'Waiting for an admin.') + '</span><button type="button" data-br-l="card">Open it</button>'; } }
  if (!h) { if (old) old.remove(); return; }
  if (old && old.__k === id + h) return; if (old) old.remove(); css();
  var n = D.createElement('div'); n.id = 'gcbr-lead'; n.className = 'gcbr-line'; n.setAttribute('role', 'status'); n.__k = id + h; n.innerHTML = h; var hd = dr.querySelector('.hd'); if (hd && hd.parentNode) hd.parentNode.insertBefore(n, hd.nextSibling); else dr.insertBefore(n, dr.firstChild);
  n.addEventListener('click', function(ev){ var b = ev.target.closest && ev.target.closest('[data-br-l]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); if (b.getAttribute('data-br-l') === 'undo') return void undo(id, b); var c = cards().filter(function(d){ return s(d.leadId) === id; })[0]; open('bids', c && c.id); });
}

/* ── the Bid portal tab ── */
function tab(fbar, jobs){
  if (!fbar || !fbar.parentNode) return; css(); var old = D.getElementById('gcbr-tab'), adm = admin(), n = cards().length, J = arr(jobs).filter(function(j){ return j && !j.deleted && !j.archived; }), np = J.filter(function(j){ return j.noPlans; }), h = '', inv = bp().inv || {};
  if (n) h += '<div class="ln"><span><b>Ready for the bid portal (' + n + ')</b><br>' + (adm ? 'Filled in. They wait for you.' : 'Fill in what is missing. An admin posts them.') + '</span><button type="button" class="go" data-br-t="list">Open the list</button></div>';
  if (np.length) h += '<div class="ln"><span><b style="color:#991b1b">🔴 ' + pl(np.length, 'job') + ' without plans</b><br>Subs can\'t bid without plans.</span><button type="button" data-br-t="np">Show them</button></div>';
  J.filter(function(j){ return j.plansHere; }).slice(0, 5).forEach(function(j){ h += '<div class="ln" data-br-here="' + esc(j.id) + '"><span><b>' + esc(j.title) + '</b><br>Plans are here: make it public?</span><button type="button" class="go" data-br-t="pub" data-job="' + esc(j.id) + '">Make public</button><button type="button" data-br-t="keep" data-job="' + esc(j.id) + '">Keep private</button></div>'; });
  if (adm) J.filter(function(j){ return inv[j.id] && /^(open|no)$/.test(inv[j.id].s) && !j.noPlans; }).slice(0, 5).forEach(function(j){ h += '<div class="ln" data-br-inv="' + esc(j.id) + '"><span><b>' + esc(j.title) + '</b><br>' + pl(inv[j.id].fit || 0, 'matching sub') + ', nobody invited yet</span><button type="button" class="go" data-br-t="inv" data-job="' + esc(j.id) + '">See the list</button></div>'; });   /* patch SUBSORT */
  if (!h) { if (old) old.remove(); return; }
  if (old && old.__h === h && old.nextSibling === fbar) return; if (old) old.remove();
  var b = D.createElement('div'); b.id = 'gcbr-tab'; b.className = 'gcbr'; b.setAttribute('data-gc-keep', '1'); b.__h = h; b.innerHTML = h; fbar.parentNode.insertBefore(b, fbar);
  b.addEventListener('click', function(ev){ var x = ev.target.closest && ev.target.closest('[data-br-t]'); if (!x || x.disabled) return; ev.preventDefault(); ev.stopPropagation(); var a = x.getAttribute('data-br-t'), id = s(x.getAttribute('data-job')), end = function(ok){ return function(j){ if (j.error) { x.disabled = false; toast(j.error, true); return; } toast(ok(j)); jobsAgain(); reload(); }; };
    if (a === 'list') return open('bids'); if (a === 'np') { var c = fbar.querySelector('[data-f="noplans"]'); if (c) c.click(); return; } if (a === 'inv') return void (W._gcSubSort && W._gcSubSort.invites(id)); x.disabled = true;
    if (a === 'pub') return void hub({ op: 'visibility', jobId: id, mode: 'public' }).then(end(function(){ return 'Public: every approved sub can see it'; }));
    if (a === 'keep') return void hub({ op: 'planskeep', jobId: id }).then(end(function(){ return '🔒 Kept private'; })); });
}
function mark(j){ return j && j.noPlans && !j.deleted ? '<div><span class="pill" data-br-mark="' + esc(j.id) + '" style="background:#fee2e2;color:#991b1b;font-weight:800">🔴 No plans</span></div>' : ''; }
/* public was refused, or would be: say it plainly and offer the two ways on */
function offer(job, msg){
  css(); close(); var m = D.createElement('div'); m.id = 'gcbr-modal'; m.setAttribute('data-gc-keep', '1'); m.setAttribute('role', 'dialog'); m.innerHTML = '<div class="gcbr" style="max-width:480px"><h3>No plans yet</h3><p data-br-offer>' + esc(msg) + '</p><div class="bar"><button type="button" class="go" data-o="add">Add the plans</button><button type="button" data-o="x">Keep it private</button></div></div>';
  m.addEventListener('click', function(ev){ var b = ev.target.closest && ev.target.closest('[data-o]'); if (!b && ev.target !== m) return; m.remove(); if (b && b.getAttribute('data-o') === 'add') addPlans(job); }); D.body.appendChild(m);
}

/* ── the Put on bid portal sheet ── */
/* does the sheet have something that can be a plan? (the server looks again: it opens the file) */
function hasPlans(files){ return arr(files).some(function(f){ if (!f || f.priv || f.checked === false) return false; if (f.link) return true; var n = low(f.name), c = low(f.category); if (/bid\s*form|bidform|invit|\bitb\b|\brfp\b|\bletter\b|logo|proposal/.test(n + ' ' + c)) return false; return /\.(pdf|dwg|dxf|zip|tiff?)$/.test(n) || /pdf/.test(low(f.type)) || (/^image\//.test(low(f.type)) && /plan|sheet|drawing|scope/.test(n + ' ' + c)); }); }
function sheet(box, o){
  if (!box || o.on || o.res) return; var go = box.querySelector('[data-bp="post"]');
  if (!admin() && o.leadId && !o.pid) { css(); var n = D.createElement('div'); n.className = 'gcbr-line'; n.style.margin = '8px 0 0'; n.setAttribute('data-br-sheet', '1'); n.innerHTML = '<span>An Owner or Admin approves every new job on the bid portal. What you fill in here goes to them.</span>'; var h = box.firstElementChild; box.insertBefore(n, h ? h.nextSibling : null); if (go) go.textContent = 'Send to an admin to approve'; }
}
/* the sheet's answer when the server said no. true = handled */
function sheetErr(e, o){
  var x = (e && e.extra) || {}; if (x.toAdmin) { if (o.close) o.close(); toast('Sent to an admin to approve'); reload(); return true; }
  if (!x.noPlans || !o.err) return false; css();
  o.err.innerHTML = '<div class="gcbr"><div class="box r" data-br-np-sheet><b>' + esc(s(e.message)) + '</b>' + (x.noPlans.why ? '<div class="m">' + esc(x.noPlans.why) + '</div>' : '') + (x.noPlans.room && x.noPlans.room.url && admin() ? '<div class="m">The plans are in the GC\'s plan room: <a href="' + esc(x.noPlans.room.url) + '" target="_blank" rel="noopener">' + esc(x.noPlans.room.name || 'open it') + '</a></div>' : '') + '<div class="bar"><button type="button" class="go" data-o="add">Add the plans</button><button type="button" data-o="priv">🔒 Post private</button></div></div></div>';
  o.err.querySelector('[data-o="add"]').onclick = function(){ if (o.add) o.add(); }; o.err.querySelector('[data-o="priv"]').onclick = function(){ if (o.priv) o.priv(); }; return true;
}

/* local only: draws what is already here (the reads are _gcPPLogin's own) */
var SIG = '';
RI.call(W, function(){ if (D.hidden) return; try { wrapSet(); fresh(); paintLead(); var m = D.getElementById('gcbr-modal'); if (m && m.querySelector('[data-br-list]')) { var g = JSON.stringify([cards().map(function(d){ return [d.id, d.updatedAt, d.complete]; }), noPlansL().map(function(x){ return [x.id, x.pub]; })]); if (g !== SIG && !UI.dirty && !Object.keys(UI.busy).length) { SIG = g; draw(); } } } catch (e) { warn(e); } }, 1500);

W._gcBidReady = { V: 1, open: open, close: close, rows: rows, groups: groups, cards: sorted, admin: admin, tab: tab, mark: mark, offer: offer, sheet: sheet, sheetErr: sheetErr, hasPlans: hasPlans, setWaiting: setWaiting, waiting: waiting, undo: undo, paintLead: paintLead, addPlans: addPlans };
try { console.log('[GC] patch BPREADY: ready for the bid portal, no plans = private only — _gcBidReady'); } catch (e) {}
})(window, document);
