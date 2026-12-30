/* teamperf.js: patch TEAMPERF. The screen of 👥 Team activity → 📈 Performance. ADMINS ONLY, by role.
   Loaded, with teamperf-core.js (the arithmetic), only when an admin opens it: opening the CRM downloads nothing new.
   • Reads what the CRM already holds; the activity log only for the chosen dates, and only here.
   • Writes only two kinds of rows, in gc_admin_kv (the database lets admins read and write it, nobody deletes): gc_teamperf_note_<id> (the owner's own
     notes, one row each, archived never deleted) and gc_teamperf_targets (what an admin typed).
   • A person's page and its print never show another person's numbers. No scores, no ranking.
   API: window._gcTeamPerf = { open(), close(), state() } */
(function(W){
'use strict';
var D = W.document, C = W.GCTeamPerf; if (!D || !C || W._gcTeamPerf) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function warn(e){ try { console.warn('[GC TEAMPERF]', e && e.message || e); } catch (x) {} }
function ls(k){ try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function email(){ try { return low(W.__GC_AUTH__.email()); } catch (e) { return ''; } }
/* the admin ROLE, and not while an admin looks at the CRM as somebody else */
function ok(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) && !(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
function myName(){ var m = email(), u = arr(crm().users).filter(function(x){ return low(x.email) === m; })[0]; return s(u && u.name) || m; }
var LATER = W.setTimeout.bind(W);
function fmt(d, y){ if (!d) return ''; var x = new Date(d + 'T12:00:00Z'); return x.toLocaleDateString('en-US', y ? { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' }); }

/* ══ the cloud ══ */
function kv(q){ return W._gcTeamAct && W._gcTeamAct.kv ? W._gcTeamAct.kv(q) : Promise.resolve(null); }
var SB = function(){ return W._gcTeamAct && W._gcTeamAct.base ? W._gcTeamAct.base() : ''; };
function adminGet(q){ if (!ok()) return Promise.resolve(null); return W.fetch(SB() + '/rest/v1/gc_admin_kv?select=key,value&' + q, { cache: 'no-store' }).then(function(r){ return r.ok ? r.json() : null; }).then(function(l){ return Array.isArray(l) ? l.map(function(r){ var v = r.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return { key: s(r.key), value: v }; }) : null; }, function(){ return null; }); }
function adminPut(key, value){ if (!ok()) return Promise.resolve(false); return W.fetch(SB() + '/rest/v1/gc_admin_kv?on_conflict=key', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal,resolution=merge-duplicates' }, body: JSON.stringify([{ key: key, value: value, updated_at: new Date().toISOString() }]) }).then(function(r){ return !!r.ok; }, function(){ return false; }); }
function idb(k, dflt){ return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet(k) : null).then(function(v){ v = arr(v); return v.length ? v : arr(dflt); }, function(){ return arr(dflt); }); }
function waitFor(p, ms){ return Promise.race([p, new Promise(function(r){ LATER(function(){ r('late'); }, ms); })]); }

/* ══ state ══ */
var U = { ov: null, kind: '30', a: '', b: '', person: '', src: {}, since: {}, data: {}, act: {}, notes: null, targets: null, busy: false, run: 0, X: null, draft: {}, msg: '', sheet: null, old: false, ms: 0 };
function P(){ return C.period(U.kind, C.day(Date.now()), U.a, U.b); }
var KIND = [['30', 'Last 30 days'], ['month', 'This month'], ['last', 'Last month'], ['7', 'Last 7 days'], ['90', 'Last 90 days'], ['own', 'Own dates']];

/* activity rows: a day at a time in memory, only the days not read yet (today always again) */
function activity(from, to){
  var today = C.day(Date.now()), miss = [], d; for (d = from; d <= to; d = C.add(d, 1)) if (!U.act[d] || d === today) miss.push(d); if (!miss.length) return Promise.resolve(true);
  var a = miss[0], z = miss[miss.length - 1], got = [];
  function page(o){ return kv('key=gte.gc_activity_' + a + '&key=lt.gc_activity_' + C.add(z, 1) + '&order=key.asc&limit=500&offset=' + o).then(function(r){ if (!r) return false; got = got.concat(r); return r.length === 500 && o < 20000 ? page(o + 500) : true; }); }
  return page(0).then(function(fine){ if (!fine) return false; for (d = a; d <= z; d = C.add(d, 1)) U.act[d] = []; var seen = {}; got.forEach(function(r){ var k = r.key.slice(12, 22); if (U.act[k] && !seen[r.key]) { seen[r.key] = 1; U.act[k].push(r); } }); return true; });
}
function load(){
  if (!ok()) { close(); return; } var run = ++U.run, p = P(), T0 = Date.now(); U.busy = true; U.src = { activity: 'loading', activity0: 'loading', ai: 'loading', appr: 'loading', photos: 'loading', logs: 'loading', posts: 'loading', est: 'loading', estsent: 'loading' }; U.X = null; paint();
  function done(k, good){ if (run !== U.run) return; if (Array.isArray(k)) k.forEach(function(x){ U.src[x] = good ? 'ok' : 'failed'; }); else U.src[k] = good ? 'ok' : 'failed'; var l = D.querySelector('#gc-tp [data-tp-wait]'); if (l) l.textContent = waitText(); }
  var G = U.data, H = W._gcHeavy;
  var heavy = Promise.resolve(H && H.loaded && !H.loaded() ? waitFor(Promise.resolve(H.load('performance')).then(function(){ return new Promise(function(y){ LATER(y, 800); }); }), 45000) : true).then(function(v){ return idb('estimates', crm().estimates).then(function(l){ if (run !== U.run) return;   /* the CRM's live object has no estimates: the saved list (what the Estimates tab shows) */
    G.estimates = l.filter(function(e){ try { return !(e && W._gcIsTombstoned && W._gcIsTombstoned('estimates', e.id)); } catch (x) { return true; } }); done('est', v !== 'late'); }); }, function(){ done('est', false); });
  var jobs = [heavy,
    activity(p.from, p.to).then(function(v){ done('activity', v); return activity(p.pfrom, p.pto); }).then(function(v){ done('activity0', v); }, function(){ done(['activity', 'activity0'], false); }),
    U.since.activity ? null : kv('key=like.gc_activity_*&order=key.asc&limit=1').then(function(r){ if (r && r[0]) U.since.activity = r[0].key.slice(12, 22); }, warn),
    W._gcAiWork && W._gcAiWork.load ? waitFor(W._gcAiWork.load(true), 25000).then(function(v){ G.aiwork = arr(W._gcAiWork.items()).filter(function(x){ return !x.waiting; }); done('ai', v === true); }, function(){ done('ai', false); }) : done('ai', false),
    kv('key=eq.gc_appr_audit').then(function(r){ if (!r) throw new Error('approvals'); G.live = arr(r[0] && r[0].value); return p.pfrom < C.add(C.day(Date.now()), -58) ? kv('key=like.gc_appr_audit_arch_*') : []; }).then(function(r){ var seen = {}; G.approvals = G.live.concat.apply(G.live, arr(r).map(function(x){ return arr(x.value); })).filter(function(x){ var k = s(x.id) || s(x.key) + s(x.at); if (seen[k]) return false; return (seen[k] = 1); }); done('appr', true); }).catch(function(){ done('appr', false); }),
    W._gcPhotos && W._gcPhotos.pullPhotos ? waitFor(W._gcPhotos.pullPhotos(), 30000).then(function(v){ G.photos = arr(W._gcPhotos.records()); done('photos', v !== 'late'); }, function(){ done('photos', false); }) : done('photos', false),
    Promise.all([kv('key=eq.gc_daily_logs'), kv('key=eq.gc_sitebook')]).then(function(r){ var v = r.map(function(x){ x = x && x[0] && x[0].value; return x && Array.isArray(x.v) ? x.v : x; }); G.daily = arr(v[0]).concat(arr(ls('gc_daily_logs'))); G.sitebook = v[1]; done('logs', !!(r[0] && r[1])); }, function(){ done('logs', false); }),
    W._gcMkt && W._gcMkt.doc ? waitFor(Promise.resolve(W._gcMkt.pull && W._gcMkt.pull()), 20000).then(function(){ G.posts = {}; arr(W._gcMkt.doc.all('posts')).forEach(function(x){ G.posts[s(x.id)] = x; }); done('posts', true); }, function(){ done('posts', false); }) : done('posts', false),
    kv('key=eq.gc_est_sent').then(function(r){ if (r) G.estSent = arr(r[0] && r[0].value); done('estsent', !!r); }, function(){ done('estsent', false); }), idb('timesheets', crm().timesheets).then(function(v){ G.timesheets = v; }), idb('punch', crm().punch).then(function(v){ G.punch = v; }),
    adminGet('key=eq.gc_teamperf_targets').then(function(r){ U.targetsOk = !!r; U.targets = (r && r[0] && r[0].value && r[0].value.t) || {}; }), notes()];
  heavy.then(function(){ if (run === U.run) { build(); paint(); } });   /* the numbers of the CRM first, the rest as it comes */
  Promise.all(jobs).catch(warn).then(function(){ if (run !== U.run) return; U.busy = false; U.ms = Date.now() - T0; build(); paint(); });
}
function notes(){ return adminGet('key=like.gc_teamperf_note_*').then(function(r){ U.notes = r ? r.map(function(x){ return x.value; }).filter(function(n){ return n && n.id; }).sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }) : null; }); }
function build(){
  var c = crm(), G = U.data, p = P(), I = W.GCOneSrc && W.GCOneSrc.inv, act = [], d; for (d = p.pfrom; d <= p.to; d = C.add(d, 1)) if (U.act[d]) act = act.concat(U.act[d]);
  var dl = G.approvals ? G.approvals.map(function(x){ return s(x.at).slice(0, 10); }).filter(Boolean).sort()[0] : ''; U.since.appr = dl && dl < '2026-11-23' ? dl : '2026-11-23';   /* the CRM keeps who answered since that day */
  U.X = C.make({ users: c.users, leads: c.leads, projects: c.projects, estimates: G.estimates || c.estimates, invs: c.invs || c.invoices, cos: c.changeOrders || c.cos, expenses: c.expenses, schedule: c.schedule, timesheets: G.timesheets, punch: G.punch, photos: G.photos, daily: G.daily, sitebook: G.sitebook, posts: G.posts, approvals: G.approvals, estSent: G.estSent, aiwork: G.aiwork, activity: act,
    subApprovals: ls('gc_sub_approvals'), officeTasks: ls('gc_office_tasks'), adminTasks: ls('gc_admin_tasks') }, {
    now: Date.now(), ai: W.GCAiWork, aiOpts: W._gcAiWork && W._gcAiWork.opts, src: U.src, curFrom: p.from, since: { activity: U.since.activity, appr: U.since.appr, ai: '2026-12-28' }, inv: I,
    isBid: function(l){ try { return !!(W._gcIsBidLead && W._gcIsBidLead(l)); } catch (e) { return false; } }, kinds: function(u){ try { return W._gcPickRoles.kinds(u); } catch (e) { return {}; } },
    overdue: function(r){ try { return !!W._gcInvoiceOverdue(r); } catch (e) { return false; } }, finished: function(x){ try { return !!W._gcCloseout.finished(x); } catch (e) { return /complet|closed/i.test(s(x.status)); } },
    need: function(pid){ try { return arr((W._gcDataFull.check(pid) || {}).need).map(function(n){ return s(n.label); }); } catch (e) { return []; } } });
  U.memo = {};
}
function two(key){ var p = P(); return U.memo[key] || (U.memo[key] = { a: U.X.person(key, p.from, p.to), b: U.X.person(key, p.pfrom, p.pto) }); }

/* ══ the look ══ */
function css(){
  if (D.getElementById('gc-tperf-css')) return; var st = D.createElement('style'); st.id = 'gc-tperf-css';
  st.textContent = '#gc-tp{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.55);display:flex;align-items:flex-start;justify-content:center;padding:14px;font:14px Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1f2937}#gc-tp *{box-sizing:border-box}#gc-tp button,#gc-tp input,#gc-tp textarea{font-family:inherit}' +
  '#gc-tp .card{position:relative;background:#fff;width:100%;max-width:1120px;height:calc(100vh - 28px);height:calc(100dvh - 28px);overflow:auto;border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.35);-webkit-overflow-scrolling:touch}' +
  '#gc-tp .hd{position:sticky;top:0;z-index:3;background:#fff;border-bottom:1px solid #e5e7eb;padding:12px 16px 10px}#gc-tp .hr{display:flex;align-items:center;gap:8px}#gc-tp .hr b{flex:1;min-width:0;font-size:18px;color:#111827;line-height:1.2}#gc-tp .hr b small{display:block;font-size:12.5px;font-weight:500;color:#4b5563}' +
  '#gc-tp .b{border:1px solid #d1d5db;background:#fff;color:#111827;border-radius:9px;padding:8px 12px;font-size:13px;font-weight:700;cursor:pointer;min-height:38px;white-space:nowrap}#gc-tp .b.p{background:#166534;border-color:#166534;color:#fff}#gc-tp .b.x{min-width:40px;font-size:16px;padding:6px}#gc-tp .b[disabled]{opacity:.55}' +
  '#gc-tp .per{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;align-items:center}#gc-tp .per .b{border-radius:999px;font-weight:600;padding:6px 12px;min-height:34px}#gc-tp .per .b.on{background:#374151;border-color:#374151;color:#fff}#gc-tp .per input{border:1px solid #d1d5db;border-radius:8px;padding:6px 8px;font-size:14px;min-height:34px;color:#111827;background:#fff}' +
  '#gc-tp .bd{padding:14px 16px 22px}#gc-tp h3{font-size:15px;margin:20px 0 8px;color:#111827}#gc-tp h3:first-child{margin-top:0}#gc-tp h3 small{font-weight:500;color:#4b5563;font-size:12.5px;margin-left:6px}#gc-tp .nt{font-size:12.5px;color:#4b5563;line-height:1.45;margin:6px 0}#gc-tp .ld{background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-bottom:12px}' +
  '#gc-tp table{border-collapse:collapse;width:100%}#gc-tp th{white-space:normal;overflow-wrap:anywhere;font-size:12px;font-weight:600;color:#4b5563;text-align:left;padding:5px 8px;border-bottom:1px solid #d1d5db;vertical-align:bottom}#gc-tp td{padding:7px 8px;border-bottom:1px solid #f0f1f3;vertical-align:top}' +
  '#gc-tp .n{border:0;background:none;padding:2px 0;text-align:left;cursor:pointer;color:#111827;font-size:16px;font-weight:700;min-height:26px}#gc-tp .n:hover{text-decoration:underline}#gc-tp .n.z{color:#6b7280;font-size:13px;font-weight:500}#gc-tp .d{display:block;font-size:12px;font-weight:500;color:#4b5563}#gc-tp .d.g{color:#166534}#gc-tp .d.w{color:#92400e}' +
  '#gc-tp .who{border:0;background:none;padding:0;text-align:left;cursor:pointer;color:#111827;font-weight:700;font-size:14.5px}#gc-tp .who:hover{text-decoration:underline}#gc-tp .at{display:inline-block;border:1px solid #fcd34d;background:#fffbeb;color:#92400e;border-radius:999px;padding:3px 10px;font-weight:700;font-size:13px;cursor:pointer}#gc-tp .at.z{border-color:#e5e7eb;background:#fff;color:#4b5563;font-weight:500}' +
  '#gc-tp .t2{table-layout:fixed}#gc-tp .t2 th:first-child{width:20%}#gc-tp .t2 th:last-child{width:110px}' +
  '#gc-tp .gr{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:8px}#gc-tp .ti{border:1px solid #e5e7eb;border-radius:10px;background:#fff;padding:9px 11px;text-align:left;cursor:pointer;color:#111827;min-height:84px;display:flex;flex-direction:column}#gc-tp .ti:hover{border-color:#6b7280}#gc-tp .ti span{font-size:12.5px;color:#4b5563;line-height:1.3}#gc-tp .ti b{font-size:20px;margin:3px 0 2px;line-height:1.15}#gc-tp .ti b.z{font-size:14px;font-weight:600;color:#4b5563}' +
  '#gc-tp ul.pl{list-style:none;margin:0;padding:0}#gc-tp ul.pl li{padding:7px 0;border-bottom:1px solid #f0f1f3;line-height:1.4}#gc-tp ul.pl li b{color:#111827}#gc-tp ul.pl li span{display:block;font-size:13px;color:#4b5563}#gc-tp ul.pl li i{display:block;font-style:normal;margin-top:2px}' +
  '#gc-tp .ms{margin:0 0 10px}#gc-tp .ms>p{margin:0 0 2px;font-weight:700;color:#111827}#gc-tp .r{display:block;width:100%;border:0;border-bottom:1px solid #f0f1f3;background:none;text-align:left;padding:7px 2px;cursor:pointer;color:#111827;font-size:14px;min-height:38px}#gc-tp .r:hover{background:#f9fafb}#gc-tp .r[disabled]{cursor:default}#gc-tp .r span{color:#4b5563;font-size:13px}' +
  '#gc-tp textarea{width:100%;border:1px solid #d1d5db;border-radius:9px;padding:9px 10px;font-size:16px;line-height:1.4;min-height:78px;color:#111827;background:#fff;resize:vertical}#gc-tp label.l{display:block;font-weight:600;margin:8px 0 4px;color:#111827}#gc-tp .old{border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin:8px 0;white-space:pre-wrap;line-height:1.45}#gc-tp .old em{display:block;font-style:normal;font-size:12.5px;color:#4b5563;margin-bottom:4px;white-space:normal}' +
  '#gc-tp .sv{position:fixed;inset:0;z-index:5;background:rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;padding:16px}#gc-tp .sh{background:#fff;border-radius:14px;width:100%;max-width:560px;max-height:82vh;overflow:auto;padding:0 16px 16px}#gc-tp .sh .hr{position:sticky;top:0;background:#fff;padding:12px 0 8px;border-bottom:1px solid #e5e7eb}#gc-tp .cp{font-size:11.5px;border:1px solid #d1d5db;border-radius:999px;padding:1px 7px;color:#374151;white-space:nowrap}' +
  '#gc-tp .tg{display:grid;grid-template-columns:1fr 110px;gap:6px 10px;align-items:center}#gc-tp .tg input{border:1px solid #d1d5db;border-radius:8px;padding:8px;font-size:16px;width:100%;color:#111827;background:#fff}' +
  '@media(max-width:760px){#gc-tp{padding:0}#gc-tp .card{height:100vh;height:100dvh;border-radius:0}#gc-tp .hd{padding:calc(10px + env(safe-area-inset-top)) 12px 8px}#gc-tp .bd{padding:12px 12px calc(28px + env(safe-area-inset-bottom))}#gc-tp .per{flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px}#gc-tp .per .b,#gc-tp .per input{flex:none}#gc-tp .hr .b{padding:8px 9px}#gc-tp .cp{white-space:normal}#gc-tp .hd .hr{flex-wrap:wrap}#gc-tp .hd .hr b{order:-1;flex:1 1 100%}' +
  '#gc-tp table,#gc-tp tbody,#gc-tp tr,#gc-tp td{display:block;width:auto}#gc-tp thead{display:none}#gc-tp tr{border:1px solid #e5e7eb;border-radius:11px;padding:8px 11px;margin:0 0 9px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 12px}#gc-tp .t2 tr{width:100%}#gc-tp .t2 td{min-width:0}#gc-tp td{border:0;padding:3px 0}#gc-tp td.f{grid-column:1/-1}#gc-tp td[data-l]:before{content:attr(data-l);display:block;font-size:12px;color:#4b5563}#gc-tp .gr{grid-template-columns:1fr 1fr}#gc-tp .sv{align-items:flex-end;padding:0}#gc-tp .sh{border-radius:14px 14px 0 0;max-height:86dvh;padding-bottom:calc(16px + env(safe-area-inset-bottom))}}';
  D.head.appendChild(st);
}
function cmp(m, o){   /* against the days just before: a word and a direction, coloured only where one way is better */
  if (!m || !o || m.v == null || o.v == null || o.part) return ''; var was = 'before ' + o.txt, a = m.f === 'of' ? (m.of ? m.v / m.of : null) : m.v, b = m.f === 'of' ? (o.of ? o.v / o.of : null) : o.v; if (a == null || b == null) return '';
  if (a === b) return '<span class="d">same as before</span>'; var up = a > b, good = m.dir === 0 ? '' : (up ? 1 : -1) === m.dir ? ' g' : ' w'; return '<span class="d' + good + '">' + (up ? '▲ ' : '▼ ') + esc(was) + '</span>';
}
function tline(m, role){ var t = C.target(U.targets, role, m.k, P().days); if (t == null) return ''; var g = C.meets(m, t); return '<span class="d' + (g == null ? '' : g ? ' g' : ' w') + '">target ' + (m.f === '$' ? '$' + Math.round(t).toLocaleString('en-US') : t + (m.f === 'of' ? '%' : '')) + (g == null ? '' : g ? ', met' : ', not yet') + '</span>'; }
function waitText(){ var k = Object.keys(U.src), n = k.filter(function(x){ return U.src[x] !== 'loading'; }).length; return 'Reading the records: ' + n + ' of ' + k.length + ' done. Numbers fill in as they come.'; }
/* a list that could not be read is said, on the screen and on paper: a number is never quietly too low */
var SRCNAME = { est: 'estimates', estsent: 'the list of sent estimates', activity: 'activity log', activity0: 'activity log', ai: 'takeoffs', appr: 'approvals', photos: 'photos', logs: 'daily logs', posts: 'marketing posts' };
function badHtml(){ var l = Object.keys(U.src).filter(function(k){ return U.src[k] === 'failed'; }).map(function(k){ return SRCNAME[k]; }).filter(function(x, i, a){ return a.indexOf(x) === i; }); return l.length ? '<p class="ld" data-tp-bad style="color:#92400e"><b>Could not be read just now: ' + esc(l.join(', ')) + '.</b> Numbers that need them may be too low. Tap ↻ to read again.</p>' : ''; }
function per(){ var p = P(); return '<div class="per">' + KIND.map(function(k){ return '<button type="button" class="b' + (U.kind === k[0] ? ' on' : '') + '" data-tp-per="' + k[0] + '">' + k[1] + '</button>'; }).join('') + (U.kind === 'own' ? '<input type="date" aria-label="From" data-tp-a value="' + esc(U.a || p.from) + '"><input type="date" aria-label="To" data-tp-b value="' + esc(U.b || p.to) + '">' : '') + '</div>'; }
function dates(){ var p = P(); return fmt(p.from) + ' to ' + fmt(p.to, 1) + ', compared with ' + fmt(p.pfrom) + ' to ' + fmt(p.pto, 1); }
var FOOT = 'Shows only what is in the CRM. Calls, site visits and e-mail outside it do not count here.';

/* ══ the team page ══ */
function cols(x){ var l = C.TEAMCOLS[x.role].slice(); if (x.role === 'owner' && x.blocks.some(function(b){ return b.k === 'est'; })) l = ['assigned', 'sent', 'value'].concat(l.slice(0, 2)); return l; }
function teamHtml(){
  if (!U.X) return '<div class="ld" data-tp-wait>' + esc(waitText()) + '</div>'; var p = P(), T = U.X.team(p.from, p.to), h = badHtml() + (U.busy ? '<div class="ld" data-tp-wait>' + esc(waitText()) + '</div>' : '');
  C.ORDER.forEach(function(role){
    var L = T.rows.filter(function(x){ return x.role === role; }); if (!L.length) return; var cs = []; L.forEach(function(x){ cols(two(x.key).a).forEach(function(k){ if (cs.indexOf(k) < 0) cs.push(k); }); });
    h += '<h3>' + C.ROLES[role] + '</h3><table class="t2"><thead><tr><th>Name</th>' + cs.map(function(k){ return '<th>' + esc(C.MEASURES[k][0]) + '</th>'; }).join('') + '<th>Needs attention</th></tr></thead><tbody>' + L.map(function(x){ var t = two(x.key); return '<tr data-tp-row="' + esc(x.key) + '"><td class="f"><button type="button" class="who" data-tp-p="' + esc(x.key) + '">' + esc(x.name) + '</button></td>' +
      cs.map(function(k){ var m = t.a.q[k], has = m && cols(t.a).indexOf(k) >= 0; return '<td data-l="' + esc(C.MEASURES[k][0]) + '">' + (has ? '<button type="button" class="n' + (m.v == null ? ' z' : '') + '" data-tp-k="' + k + '" data-tp-w="' + esc(x.key) + '">' + esc(m.txt) + '</button>' + cmp(m, t.b.q[k]) + tline(m, x.role) : '') + '</td>'; }).join('') +
      '<td data-l="Needs attention"><button type="button" class="at' + (t.a.attention ? '' : ' z') + '" data-tp-att="' + esc(x.key) + '">' + (t.a.attention || 'nothing') + '</button></td></tr>'; }).join('') + '</tbody></table>'; });
  var N = T.notes, NL = [['unassigned', 'Work without the right assignment', 'Counts for nobody until the right estimator is on the lead.'], ['noname', 'Records with no name', 'Nobody signed them, so they count for nobody.'], ['nopm', 'Active jobs with no project manager', ''], ['disagree', 'The lead and its job name different estimators', 'The lead decides.'], ['bysystem', 'Commercial bids the CRM put on somebody by itself, counted', 'No person has confirmed these assignments. Change the estimator on the lead if one is wrong.'], ['oldauto', 'Residential leads assigned by the old automatic rule, not counted', ''], ['resi', 'Residential leads a person put on an estimator, not counted', 'Bids here are commercial only.'], ['left', 'Work of people who are no longer here', '']];
  var shown = NL.filter(function(x){ return N[x[0]].length; }); U.noteText = {}; NL.forEach(function(x){ U.noteText[x[0]] = x; }); U.teamNotes = N;
  if (shown.length) h += '<h3>Not on anyone’s page</h3>' + shown.map(function(x){ return '<button type="button" class="r" data-tp-note="' + x[0] + '"><b>' + esc(x[1]) + ' (' + N[x[0]].length + ')</b>' + (x[2] ? '<br><span>' + esc(x[2]) + '</span>' : '') + '</button>'; }).join('');
  return h + '<p class="nt">' + (N.auto ? N.auto + ' automatic action' + (N.auto === 1 ? ' was' : 's were') + ' not counted as anyone’s work. ' : '') + 'Different roles do different work, so they are not compared with each other.</p><p class="nt"><b>' + FOOT + '</b></p>';
}

/* ══ one person ══ */
function noAi(a){ return a.q.takeoffs && a.q.takeoffs.none === 'Could not be read'; }
var ALABEL = { yes: 'in time', no: 'late', unsure: 'time not known' };
function asgHtml(a){
  if (!a.blocks.some(function(b){ return b.k === 'est'; })) return ''; var h = '<h3>Commercial work assigned to ' + esc(a.name) + '<small>' + a.rows.length + '</small></h3>'; if (!a.rows.length) return h + '<p class="nt">No commercial bids assigned to them in these dates.</p>';
  return h + '<table class="as"><thead><tr><th style="width:28%">Bid</th><th>Assigned</th><th>Due</th><th>Takeoff added</th><th>Estimate sent</th><th>Result</th></tr></thead><tbody>' + a.rows.map(function(r){
    return '<tr><td class="f"><button type="button" class="who" data-tp-open="' + esc(r.open) + '">' + esc(r.title) + '</button>' + (r.hands ? ' <span class="cp">changed hands</span>' : '') + (r.system ? ' <span class="cp">assigned by the CRM</span>' : '') + '</td><td data-l="Assigned">' + (r.asg ? esc(fmt(r.asg)) + (r.asgHow ? '' : '<span class="d">day it came in</span>') : 'not recorded') + '</td><td data-l="Due">' + (r.due ? esc(fmt(r.due)) : 'no due date') + '</td>' +
      '<td data-l="Takeoff added">' + (r.take === 'plan' ? 'in the plan builder' : r.take ? esc(fmt(r.take)) + (r.late ? '<span class="d">added later</span>' : '') : noAi(a) ? 'could not be read' : 'none yet') + '</td><td data-l="Estimate sent">' + (r.sent ? esc(fmt(r.sent)) + (r.time ? '<span class="d' + (r.time === 'yes' ? ' g' : r.time === 'no' ? ' w' : '') + '">' + ALABEL[r.time] + '</span>' : '') : r.before ? esc(fmt(r.before)) + '<span class="d">before it was theirs</span>' : r.state === 'Sent, day not recorded' ? 'day not recorded' : 'not yet') + '</td><td data-l="Result">' + esc(r.state) + (r.amt ? '<span class="d">$' + Math.round(r.amt).toLocaleString('en-US') + '</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
}
function tile(m, o, key, role){ return '<button type="button" class="ti" data-tp-k="' + m.k + '" data-tp-w="' + esc(key) + '"><span>' + esc(m.label) + '</span><b' + (m.v == null ? ' class="z"' : '') + '>' + esc(m.txt) + '</b>' + cmp(m, o) + tline(m, role) + '</button>'; }
function pts(l, step){ return l.length ? '<ul class="pl">' + l.map(function(x){ return '<li><b>' + esc(x.t) + '</b>' + (x.n ? '<span>' + esc(x.n) + '</span>' : '') + (step && x.step ? '<i>Next step: ' + esc(x.step) + '</i>' : '') + '</li>'; }).join('') + '</ul>' : ''; }
function missHtml(a, open){ return a.miss.map(function(g){ return '<div class="ms"><p>' + esc(g.label) + ' (' + g.recs.length + ')</p>' + g.recs.slice(0, open ? 999 : 8).map(row).join('') + (!open && g.recs.length > 8 ? '<button type="button" class="r" data-tp-miss="' + esc(g.k) + '"><span>Show all ' + g.recs.length + '</span></button>' : '') + '</div>'; }).join(''); }
function row(r){ return '<button type="button" class="r"' + (r.open ? ' data-tp-open="' + esc(r.open) + '"' : ' disabled') + '><b>' + esc(r.title) + '</b> <span>' + esc(r.sub) + '</span></button>'; }
function personHtml(){
  var t = two(U.person), a = t.a, b = t.b; if (!a) return '<p class="nt">This person is not in the user list.</p>'; var pt = C.points(a, b, P().days, U.targets), h = badHtml() + (U.busy ? '<div class="ld" data-tp-wait>' + esc(waitText()) + '</div>' : ''), T = ['actdays', 'act'].concat(a.q.clockdays.v ? ['clockdays', 'clockh'] : []);
  a.blocks.forEach(function(k){ h += '<h3>' + esc(k.title) + '</h3><div class="gr">' + k.list.map(function(m){ return tile(a.q[m], b.q[m], a.key, a.role); }).join('') + '</div>'; }); if (a.blocks.some(function(k){ return k.k === 'est'; }) && a.q.takeoffs.v === 0) h += '<p class="nt">No takeoffs added to the CRM in these dates.</p>';
  h += asgHtml(a) + '<h3>What is going well</h3>' + (pts(pt.good) || '<p class="nt">Nothing stands out in the records for these dates.</p>');
  h += '<h3>What is missing in the system<small>as of today</small></h3>' + (missHtml(a) || '<p class="nt">' + (a.older.length ? 'Nothing from these dates is missing.' : 'Nothing is missing today.') + '</p>') + (a.older.length ? '<button type="button" class="r" data-tp-older="1"><span>' + a.older.length + ' older bid' + (a.older.length === 1 ? '' : 's') + ' still open with an earlier due date</span></button>' : '');
  h += '<h3>What to get better at</h3>' + (pts(pt.better, true) || '<p class="nt">The records show nothing to raise for these dates.</p>');
  h += '<h3>Time in the CRM</h3><div class="gr">' + T.map(function(m){ return tile(a.q[m], b.q[m], a.key, a.role); }).join('') + '</div><p class="nt">Context only. Time in the CRM is not the same as working hours.</p>' + notesHtml(a);
  return h + '<p class="nt" style="margin-top:16px"><b>' + FOOT + '</b></p>';
}
function notesHtml(a){
  var f = U.draft[a.key] || {}, L = arr(U.notes).filter(function(n){ return n.person === a.key; }), on = L.filter(function(n){ return !n.archivedAt; }), off = L.filter(function(n){ return n.archivedAt; });
  function one(n){ return '<div class="old" data-tp-n="' + esc(n.id) + '"><em>Report of ' + esc(fmt(n.day, 1)) + ' for ' + esc(fmt(n.from)) + ' to ' + esc(fmt(n.to, 1)) + ', by ' + esc(n.by) + (n.archivedAt ? ', archived' : '') + '</em>' + (n.next ? '<b>Agreed next steps</b>\n' + esc(n.next) + (n.notes ? '\n\n' : '') : '') + (n.notes ? '<b>Notes</b>\n' + esc(n.notes) : '') + (n.archivedAt ? '' : '<div style="margin-top:6px"><button type="button" class="b" data-tp-arch="' + esc(n.id) + '">Archive</button></div>') + '</div>'; }
  return '<h3>Notes and agreed next steps<small>only admins see these</small></h3>' + (U.notes === null && !U.busy ? '<p class="nt">The saved notes could not be read. Tap ↻ to try again.</p>' : '') + on.map(one).join('') + (off.length ? '<button type="button" class="r" data-tp-old="1"><span>' + (U.old ? 'Hide' : 'Show') + ' archived notes (' + off.length + ')</span></button>' + (U.old ? off.map(one).join('') : '') : '') +
    '<label class="l" for="tp-nx">Agreed next steps</label><textarea id="tp-nx" data-tp-f="next">' + esc(f.next) + '</textarea><label class="l" for="tp-no">Your own notes</label><textarea id="tp-no" data-tp-f="notes">' + esc(f.notes) + '</textarea><div class="hr" style="margin-top:8px"><button type="button" class="b p" data-tp-save="1">Save with this report</button><span class="nt" data-tp-msg>' + esc(U.msg) + '</span></div><p class="nt">Next steps are printed. Your own notes are not.</p>';
}

/* ══ the frame ══ */
function paint(){
  if (!U.ov) return; if (!ok()) { close(); return; } var bd = U.ov.querySelector('.bd'), hd = U.ov.querySelector('.hd'), who = U.person && U.X && U.X.by[U.person], top = U.ov.querySelector('.card').scrollTop, f = D.activeElement && D.activeElement.getAttribute && D.activeElement.getAttribute('data-tp-f'), pos = f ? D.activeElement.selectionStart : 0;
  hd.innerHTML = '<div class="hr">' + (U.person ? '<button type="button" class="b" data-tp-team="1">‹ Team</button>' : '<button type="button" class="b" data-tp-log="1">‹ Activity</button>') + '<b>' + esc(who ? who.name : 'Performance') + '<small>' + esc((who ? who.roleText + ' · ' : '') + dates()) + '</small></b>' + (U.person ? '' : '<button type="button" class="b" data-tp-targets="1">Targets</button>') + '<button type="button" class="b" data-tp-print="1"' + (U.X && !U.busy ? '' : ' disabled') + '>Print</button><button type="button" class="b x" data-tp-again="1" aria-label="Read again">↻</button><button type="button" class="b x" data-tp-close="1" aria-label="Close">✕</button></div>' + per();
  try { bd.innerHTML = U.person && U.X ? personHtml() : teamHtml(); } catch (e) { warn(e); U.err = s(e && e.stack || e).slice(0, 400); bd.innerHTML = '<div class="ld">The report could not be shown. Tap ↻ to try again.</div>'; }
  U.ov.querySelector('.card').scrollTop = top; if (f) { var el = bd.querySelector('[data-tp-f="' + f + '"]'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
}
function sheet(title, html){ unsheet(); var v = D.createElement('div'); v.className = 'sv'; v.innerHTML = '<div class="sh" role="dialog" aria-label="' + esc(title) + '"><div class="hr"><b>' + esc(title) + '</b><button type="button" class="b x" data-tp-un="1" aria-label="Close the list">✕</button></div>' + html + '</div>'; U.ov.appendChild(v); U.sheet = v; }
function unsheet(){ if (U.sheet) { U.sheet.remove(); U.sheet = null; } }
function list(l){ return l.length ? l.map(row).join('') : '<p class="nt">No records.</p>'; }
function records(key, k){ var t = two(key), m = t.a.q[k], o = t.b.q[k], p = P(); sheet(t.a.name + ': ' + m.label, '<p class="nt"><b>' + esc(m.txt) + '</b> from ' + esc(fmt(p.from)) + ' to ' + esc(fmt(p.to)) + '. ' + esc(m.note) + '</p>' + (m.recs.length || m.v != null ? list(m.recs) : '') + (o ? '<h3>The days before<small>' + esc(o.txt) + '</small></h3>' + (o.note && o.v == null ? '<p class="nt">' + esc(o.note) + '</p>' : '') + (o.recs.length || o.v != null ? list(o.recs) : '') : '')); }
function targetsSheet(){
  var roles = C.ORDER.filter(function(r){ return U.X && U.X.people.some(function(x){ return !x.gone && x.role === r; }); }), T = U.targets || {};
  sheet('Targets', '<p class="nt">For 30 days, unless it says %, days or today. Leave a line empty for no target: the page then only compares with the person’s own days before.</p>' + roles.map(function(r){ var l = C.BLOCK[C.MAIN[r]].filter(function(k){ return C.MEASURES[k][3]; }); return l.length ? '<h3>' + C.ROLES[r] + '</h3><div class="tg">' + l.map(function(k){ var M = C.MEASURES[k]; return '<label for="tp-' + r + k + '">' + esc(M[0]) + (M[3] === '%' ? ' (%)' : M[1] === '$' ? ' ($)' : '') + '</label><input id="tp-' + r + k + '" inputmode="decimal" data-tp-t="' + r + '|' + k + '" value="' + esc(T[r] && T[r][k] != null ? T[r][k] : '') + '">'; }).join('') + '</div>' : ''; }).join('') +
    '<div class="hr" style="border:0;position:static"><button type="button" class="b p" data-tp-tsave="1"' + (U.targetsOk ? '' : ' disabled') + '>Save targets</button><span class="nt" data-tp-tmsg>' + (U.targetsOk ? '' : 'The saved targets could not be read. Tap ↻ first.') + '</span></div>');
}
function go(o){   /* open the record itself */
  var i = o.indexOf('|'), k = o.slice(0, i), id = o.slice(i + 1); if (k === 'act') { var p = U.lastMail || U.person; close(); try { W._gcTeamAct.person(p, id); } catch (e) { warn(e); } return; } close();
  try { if (k === 'lead') W._gcOpenLead(id); else if (k === 'job') W._navToJob(id); else if (k === 'jobinv') { if (W._gcOpenJobTab) W._gcOpenJobTab(id, 'invoices'); else W._navToJob(id); } else if (k === 'todo') W._setView('todo'); else if (k === 'view') W._setView(id); } catch (e) { warn(e); }
}
function click(e){
  var t = e.target; if (t === U.ov) { close(); return; } if (U.sheet && t === U.sheet) { unsheet(); return; } var b = t.closest && t.closest('button'); if (!b) return; if (!ok()) { close(); return; } function g(k){ return b.getAttribute('data-tp-' + k); } var x;
  if (g('close')) close(); else if (g('un')) unsheet(); else if (g('again')) { U.act = {}; load(); }
  else if ((x = g('per'))) { U.kind = x; if (x === 'own' && !U.a) { var p0 = C.period('30', C.day(Date.now())); U.a = p0.from; U.b = p0.to; } load(); } else if (g('log')) { close(); try { W._gcTeamAct.open(); } catch (er) {} }
  else if (g('team')) { U.person = ''; U.msg = ''; paint(); U.ov.querySelector('.card').scrollTop = 0; } else if ((x = g('p'))) { U.person = x; U.msg = ''; U.old = false; paint(); U.ov.querySelector('.card').scrollTop = 0; }
  else if ((x = g('k'))) { U.lastMail = g('w'); records(g('w'), x); } else if ((x = g('att'))) { var a = two(x).a; sheet(a.name + ': needs attention', '<p class="nt">Missing or waiting in the CRM as of today.</p>' + (missHtml(a, true) || '<p class="nt">Nothing is missing today.</p>')); }
  else if ((x = g('note'))) { var n = U.noteText[x]; sheet(n[1], (n[2] ? '<p class="nt">' + esc(n[2]) + '</p>' : '') + list(U.teamNotes[x])); } else if ((x = g('miss'))) { var gr = two(U.person).a.miss.filter(function(y){ return y.k === x; })[0]; sheet(gr.label, list(gr.recs)); } else if (g('older')) sheet('Older bids still open', '<p class="nt">Send them, or mark them Not bidding.</p>' + list(two(U.person).a.older));
  else if ((x = g('open'))) go(x); else if (g('targets')) targetsSheet(); else if (g('tsave')) saveTargets(b); else if (g('save')) saveNote(b); else if ((x = g('arch'))) archive(b, x); else if (g('old')) { U.old = !U.old; paint(); } else if (g('print')) print();
}
function saveNote(b){
  var f = U.draft[U.person] || {}, p = P(), k = U.person, now = new Date().toISOString(); function say(t){ U.msg = t; var m = U.ov && U.ov.querySelector('[data-tp-msg]'); if (m) m.textContent = t; } if (!s(f.next) && !s(f.notes)) return say('Write something first.');
  var n = { v: 1, id: 'tpn' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), person: k, name: U.X.by[k].name, day: C.day(Date.now()), from: p.from, to: p.to, next: s(f.next).slice(0, 8000), notes: s(f.notes).slice(0, 8000), by: myName(), at: now, archivedAt: '', archivedBy: '' }; b.disabled = true; say('Saving…');
  adminPut('gc_teamperf_note_' + n.id, n).then(function(good){ if (!good) { b.disabled = false; return say('Not saved. Your text is still here; try again.'); } U.notes = [n].concat(arr(U.notes)); U.draft[k] = {}; U.msg = 'Saved.'; paint(); });
}
function archive(b, id){   /* two taps, never a delete */
  if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = 'Tap again to archive'; return; } var n = arr(U.notes).filter(function(x){ return x.id === id; })[0]; if (!n) return; var m = Object.assign({}, n, { archivedAt: new Date().toISOString(), archivedBy: myName() }); b.disabled = true;
  adminPut('gc_teamperf_note_' + id, m).then(function(good){ if (good) { Object.assign(n, m); paint(); } else { b.disabled = false; b.textContent = 'Not saved. Try again'; } });
}
function saveTargets(b){
  var T = JSON.parse(JSON.stringify(U.targets || {})), bad = 0; U.sheet.querySelectorAll('[data-tp-t]').forEach(function(i){ var k = i.getAttribute('data-tp-t').split('|'), v = s(i.value).replace(/[$,%\s]/g, ''); T[k[0]] = T[k[0]] || {}; if (v === '') delete T[k[0]][k[1]]; else if (!isFinite(+v) || +v < 0) bad++; else T[k[0]][k[1]] = +v; });
  var m = U.sheet.querySelector('[data-tp-tmsg]'); if (bad) { m.textContent = 'Numbers only, please.'; return; } b.disabled = true; m.textContent = 'Saving…'; adminPut('gc_teamperf_targets', { v: 1, t: T, by: myName(), at: new Date().toISOString() }).then(function(good){ b.disabled = false; if (!good) { m.textContent = 'Not saved. Try again.'; return; } U.targets = T; unsheet(); paint(); });
}

/* ══ paper: the CRM's own viewer and letterhead; a person's paper holds only that person ══ */
function paper(title, body){
  var hd = W._gcPrintHead ? W._gcPrintHead({ logoH: 40, noLicense: true }) : '<div data-gc-logo="1"></div>';
  return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>@page{size:letter;margin:.3in .45in}body{font:9pt/1.22 Arial,Helvetica,sans-serif;color:#111827;margin:0;padding:0}h1{font-size:13pt;margin:0}h1 small{display:block;font-size:9pt;font-weight:400;color:#374151;margin-top:1px}h2{font-size:10pt;margin:6px 0 2px;border-bottom:1px solid #9ca3af;padding-bottom:1px}table{border-collapse:collapse;width:100%}th{font-size:8pt;text-align:left;color:#374151;border-bottom:1px solid #9ca3af;padding:2px 5px 2px 0;vertical-align:bottom}td{border-bottom:1px solid #e5e7eb;padding:1px 5px 1px 0;vertical-align:top;font-size:8.6pt}td small,li small{color:#374151;font-size:8.2pt}.g{display:grid;grid-template-columns:repeat(5,1fr);gap:1px 10px}.g div{border-bottom:1px solid #e5e7eb;padding:1px 0;break-inside:avoid}.g span{display:block;font-size:8pt;color:#374151}.g b{font-size:10.5pt}.g small{color:#374151;font-size:8pt}ul{margin:2px 0;padding-left:15px}li{margin:0}.l{border-bottom:1px solid #6b7280;height:19px}p{margin:3px 0}tr{break-inside:avoid}h2{break-after:avoid}</style></head><body>' + hd + body + '<p style="margin-top:8px"><b>' + FOOT + '</b></p></body></html>';
}
function was(m, o){ return m.v != null && o && o.v != null && !o.part ? ' <small>before ' + esc(o.txt) + '</small>' : ''; }
function print(){
  if (!U.X) return; var p = P(), h, title; var line = fmt(p.from, 1) + ' to ' + fmt(p.to, 1) + ', compared with ' + fmt(p.pfrom, 1) + ' to ' + fmt(p.pto, 1) + '. Printed ' + fmt(C.day(Date.now()), 1);
  if (U.person) {
    var t = two(U.person), a = t.a, b = t.b, pt = C.points(a, b, p.days, U.targets), nx = arr(U.notes).filter(function(n){ return n.person === a.key && !n.archivedAt && n.next; })[0], dr = s((U.draft[a.key] || {}).next), g = function(l){ return '<div class="g">' + l.map(function(k){ var m = a.q[k]; return '<div><span>' + esc(m.label) + '</span><b>' + esc(m.txt) + '</b>' + was(m, b.q[k]) + '</div>'; }).join('') + '</div>'; }, li = function(l){ return '<ul>' + l + '</ul>'; }; title = 'Performance report ' + a.name;
    h = '<h1>Performance report: ' + esc(a.name) + '<small>' + esc(a.roleText) + ' · ' + esc(line) + '</small></h1>' + a.blocks.map(function(k){ return '<h2>' + esc(k.title) + '</h2>' + g(k.list.filter(function(m){ return m !== 'chats' && m !== 'aiother' && m !== 'revs'; })); }).join('');
    if (a.rows.length) h += '<h2>Commercial work assigned to ' + esc(a.name) + '</h2><table><tr><th>Bid</th><th>Assigned</th><th>Due</th><th>Takeoff added</th><th>Estimate sent</th><th>Result</th></tr>' + a.rows.slice(0, 16).map(function(r){ return '<tr><td>' + esc(r.title) + (r.system ? ' <small>(assigned by the CRM)</small>' : '') + '</td><td>' + (r.asg ? esc(fmt(r.asg)) + (r.asgHow ? '' : ' <small>day it came in</small>') : 'not recorded') + '</td><td>' + (esc(fmt(r.due)) || 'no due date') + '</td><td>' + (r.take === 'plan' ? 'plan builder' : esc(fmt(r.take)) || (noAi(a) ? 'could not be read' : 'none yet')) + (r.late ? ' <small>added later</small>' : '') + '</td><td>' + (r.sent ? esc(fmt(r.sent)) + (r.time ? ' <small>' + ALABEL[r.time] + '</small>' : '') : r.before ? esc(fmt(r.before)) + ' <small>before it was theirs</small>' : r.state === 'Sent, day not recorded' ? 'day not recorded' : 'not yet') + '</td><td>' + esc(r.state) + (r.amt ? ' <small>$' + Math.round(r.amt).toLocaleString('en-US') + '</small>' : '') + '</td></tr>'; }).join('') + '</table>' + (a.rows.length > 16 ? '<p><small>And ' + (a.rows.length - 16) + ' more in the CRM.</small></p>' : '');
    h += '<h2>What is going well</h2>' + (pt.good.length ? li(pt.good.map(function(x){ return '<li>' + esc(x.t) + ' <small>' + esc(x.n) + '</small></li>'; }).join('')) : '<p>Nothing stands out in the records for these dates.</p>');
    h += '<h2>What is missing in the system today</h2>' + (a.miss.length ? li(a.miss.map(function(x){ return '<li>' + esc(x.label) + ' (' + x.recs.length + '): <small>' + esc(x.recs.slice(0, 5).map(function(r){ return r.title; }).join(', ') + (x.recs.length > 5 ? ' and ' + (x.recs.length - 5) + ' more' : '')) + '</small></li>'; }).join('')) : '<p>' + (a.older.length ? 'Nothing from these dates is missing.' : 'Nothing is missing today.') + '</p>') + (a.older.length ? '<p><small>' + a.older.length + ' older bid' + (a.older.length === 1 ? '' : 's') + ' still open with an earlier due date.</small></p>' : '');
    h += '<h2>What to get better at</h2>' + (pt.better.length ? li(pt.better.map(function(x){ return '<li><b>' + esc(x.t) + '</b> <small>' + esc(x.n) + '</small> Next step: ' + esc(x.step) + '</li>'; }).join('')) : '<p>The records show nothing to raise for these dates.</p>');
    h += '<h2>Time in the CRM <small style="font-weight:400">(context only, not working hours)</small></h2>' + g(['actdays', 'act'].concat(a.q.clockdays.v ? ['clockdays', 'clockh'] : [])) + '<h2>Agreed next steps</h2>' + (dr || nx ? '<p style="white-space:pre-wrap">' + esc(dr || nx.next) + '</p>' + (dr ? '' : '<p><small>Agreed ' + esc(fmt(nx.day, 1)) + '</small></p>') : '') + '<div class="l"></div>';
  } else {
    title = 'Team performance report'; var T = U.X.team(p.from, p.to); h = '<h1>Team performance report<small>' + esc(line) + '</small></h1>';
    C.ORDER.forEach(function(r){ var L = T.rows.filter(function(x){ return x.role === r; }); if (!L.length) return; var cs = []; L.forEach(function(x){ cols(two(x.key).a).forEach(function(k){ if (cs.indexOf(k) < 0) cs.push(k); }); }); h += '<h2>' + C.ROLES[r] + '</h2><table><tr><th style="width:20%">Name</th>' + cs.map(function(k){ return '<th>' + esc(C.MEASURES[k][0]) + '</th>'; }).join('') + '<th>Needs attention</th></tr>' + L.map(function(x){ var t = two(x.key); return '<tr><td>' + esc(x.name) + '</td>' + cs.map(function(k){ return '<td>' + (cols(t.a).indexOf(k) >= 0 ? '<b>' + esc(t.a.q[k].txt) + '</b>' + was(t.a.q[k], t.b.q[k]) : '') + '</td>'; }).join('') + '<td>' + (t.a.attention || 'nothing') + '</td></tr>'; }).join('') + '</table>'; });
    var sh = Object.keys(U.noteText || {}).filter(function(k){ return T.notes[k].length; }); if (sh.length) h += '<h2>Not on anyone’s page</h2><ul>' + sh.map(function(k){ return '<li>' + esc(U.noteText[k][1]) + ': ' + T.notes[k].length + '</li>'; }).join('') + '</ul>';
  }
  U.paper = paper(title, badHtml().replace(' Tap ↻ to read again.', '') + h); if (W._gcOpenDocHTML) W._gcOpenDocHTML(U.paper);
}

function key(e){ if (e.key !== 'Escape' || !U.ov || D.getElementById('gc-viewer')) return; e.stopPropagation(); if (U.sheet) unsheet(); else if (U.person) { U.person = ''; paint(); } else close(); }
function open(person){
  if (!ok()) return false; css(); close(); var ov = D.createElement('div'); ov.id = 'gc-tp'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1'); ov.innerHTML = '<div class="card" role="dialog" aria-modal="true" aria-label="Performance"><div class="hd"></div><div class="bd"></div></div>';
  ov.addEventListener('click', click); ov.addEventListener('input', function(e){ var k = e.target.getAttribute && e.target.getAttribute('data-tp-f'); if (k && U.person) { var f = U.draft[U.person] = U.draft[U.person] || {}; f[k] = e.target.value; } });
  ov.addEventListener('change', function(e){ var t = e.target; if (t.hasAttribute('data-tp-a')) U.a = t.value; else if (t.hasAttribute('data-tp-b')) U.b = t.value; else return; if (U.a && U.b) load(); });
  D.body.appendChild(ov); U.ov = ov; U.person = typeof person === 'string' ? low(person) : ''; D.addEventListener('keydown', key, true); load(); return true;
}
/* closing forgets the numbers; only what was typed and not saved stays */
function close(){ if (!U.ov) return; U.run++; D.removeEventListener('keydown', key, true); U.ov.remove(); U.ov = null; U.sheet = null; U.X = null; U.memo = {}; U.data = {}; U.act = {}; U.notes = null; U.targets = null; U.paper = ''; U.busy = false; }
W._gcTeamPerf = { open: open, close: close, state: function(){ return ok() ? { open: !!U.ov, busy: U.busy, src: Object.assign({}, U.src), ms: U.ms, person: U.person, period: P(), err: U.err || '', paper: U.paper || '', days: Object.keys(U.act).length } : { open: false }; } };
})(window);
