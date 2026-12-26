<script id="gc-patch-myemail">/* __GC_PATCH_MYEMAIL__ "My email" (owner: "Still do want employees to be able to have their email in the CRM"): every employee with a
   GrayCo mailbox reads and answers his OWN mail here. The server (netlify/functions/my-email.js) decides whose mailbox it is from the
   sign-in; this page never names one. On the Gmail tab it stands on top (the Email Center stays below); a role whose menu has no Gmail
   tab gets "My email" in its menu, a phone in ☰ More. Loads when opened and on Refresh, no timers. Copy: tools/myemail_tail.js */
(function(W, D){
'use strict';
if (W.__GC_PATCH_MYEMAIL__) return; W.__GC_PATCH_MYEMAIL__ = true;
var FN = '/.netlify/functions/my-email', ST = { d: null, busy: false, err: '', q: '', open: {}, all: {} }, ROOTS = [], DR = {};
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function myMail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function can(){ return /@grayco-cs\.com$/.test(myMail()); }
function call(op, q, body){
  var u = FN + '?op=' + op; Object.keys(q || {}).forEach(function(k){ u += '&' + k + '=' + encodeURIComponent(q[k]); });
  return W.fetch(u, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The server did not answer. Try again.' }; }); }, function(){ return { ok: false, error: 'No connection. Try again.' }; });
}
/* ── jobs (the ones this page already has) ── */
function jobs(){ return arr((W._crm || {}).projects).filter(function(p){ return p && p.id && p.deleted !== true && p.archived !== true && !s(p.mergedInto) && !/^(archived|deleted)$/i.test(s(p.status)); }); }
function job(pid){ return pid ? arr((W._crm || {}).projects).filter(function(p){ return p && s(p.id) === s(pid); })[0] || null : null; }
function jobName(p){ return s(p.name) || s(p.client) || s(p.address) || 'Job'; }
function when(at){ var d = new Date(at), n = new Date(); if (isNaN(d)) return ''; return d.toDateString() === n.toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', d.getFullYear() === n.getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }); }
function css(){
  if (D.getElementById('gcme-css')) return; var st = D.createElement('style'); st.id = 'gcme-css';
  st.textContent = '.gcme{font:14px/1.45 Inter,Arial,sans-serif;color:#1f2328;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:16px;box-sizing:border-box}.gcme *{box-sizing:border-box}'
    + '.gcme h2{font-size:18px;font-weight:800;margin:0;color:#1f2328}.gcme h3{font-size:14px;font-weight:800;margin:20px 0 4px;color:#1f2328}.gcme-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding-right:120px}.gcme-top .sp{flex:1}.gcme-mut{color:#6b7280;font-size:13px}'
    + '.gcme button,.gcme a.b{font:600 14px Inter,Arial,sans-serif;border:1px solid #d1d5db;background:#fff;color:#1f2328;border-radius:8px;padding:8px 14px;min-height:38px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}.gcme button.g,.gcme a.g{background:#d4a017;border-color:#d4a017;color:#1c1503}.gcme button:disabled{opacity:.6;cursor:default}'
    + '.gcme input,.gcme textarea{font:15px/1.4 Inter,Arial,sans-serif;border:1px solid #d1d5db;border-radius:8px;padding:9px 11px;width:100%;background:#fff;color:#1f2328}.gcme form.q{display:flex;gap:8px;margin-top:12px}.gcme form.q input{flex:1;min-width:0}'
    + '.gcme-r{display:grid;grid-template-columns:190px minmax(0,1fr) auto;gap:2px 14px;align-items:center;padding:10px 6px;border-top:1px solid #eef0f2;cursor:pointer}.gcme-r:hover{background:#fafaf7}.gcme-r .w{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gcme-r .x{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.gcme-r .x span{color:#6b7280}.gcme-r .t{color:#6b7280;font-size:13px;text-align:right;white-space:nowrap}.gcme-r .j{grid-column:2/4;font-size:13px}.gcme-r.un .w,.gcme-r.un .x b{font-weight:800}.gcme-r .x b{font-weight:600}'
    + '.gcme .lk{border:0;background:none;color:#7a5800;padding:2px 0;min-height:0;font-size:13px;text-decoration:underline}.gcme .jb{color:#166534;font-weight:600}.gcme details{border-top:1px solid #eef0f2}.gcme summary{cursor:pointer;padding:11px 6px;font-weight:700}.gcme summary span{color:#6b7280;font-weight:400}.gcme-no{color:#b42318}.gcme-ok{color:#166534}'
    + 'html:has(.gcme-ov) #_gcHelpWelcome[data-gc-welcome-folded],html:has(.gcme-page) #_gcHelpWelcome[data-gc-welcome-folded]{display:none!important}'   /* the folded "Start here" lay on the mail's title */
    + '.gcme-ov{position:fixed;inset:0;z-index:100200;background:rgba(17,17,17,.45);display:flex;justify-content:flex-end}.gcme-pn{background:#fff;width:min(780px,100%);height:100%;overflow:auto;margin:0!important;border-radius:0!important;border:0!important;padding:18px 20px calc(28px + env(safe-area-inset-bottom,0px))!important;-webkit-overflow-scrolling:touch}'
    + '.gcme-hd{display:flex;gap:10px;align-items:flex-start;justify-content:space-between}.gcme-ac{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.gcme-f{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid #eef0f2;padding:8px 0}.gcme-f .n{flex:1;min-width:170px;overflow-wrap:anywhere}.gcme-bd{border:1px solid #e5e7eb;border-radius:10px;margin-top:12px;overflow:hidden}.gcme-bd iframe{width:100%;height:56vh;border:0;display:block;background:#fff}.gcme-bd pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:14px;font:14px/1.55 Inter,Arial,sans-serif}'
    + '.gcme label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}.gcme-pk{border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:8px 0;width:100%}.gcme-pk button{display:block;width:100%;text-align:left;border:0;border-top:1px solid #eef0f2;border-radius:0;min-height:44px;font-weight:500}.gcme-say:empty{display:none}.gcme-say{margin-top:10px}.gcme-hide .gcm-root{display:none}'
    + '@media(max-width:700px){.gcme{margin:0;border-radius:0;border-left:0;border-right:0;padding:14px}.gcme-top{padding-right:0}.gcme-top.tab{padding-top:44px}.gcme button,.gcme a.b{min-height:44px}.gcme .lk{min-height:32px}.gcme input,.gcme textarea{font-size:16px}.gcme-r{grid-template-columns:minmax(0,1fr) auto;padding:11px 2px}.gcme-r .x{grid-column:1/3}.gcme-r .j{grid-column:1/3}.gcme-r .t{grid-row:1;grid-column:2}.gcme-bd iframe{height:62vh}}';
  (D.head || D.documentElement).appendChild(st);
}
/* ── the list: one line per conversation ── */
function threads(){
  var by = {}, out = []; arr(ST.d && ST.d.rows).forEach(function(r){ var k = r.thread || r.id; if (!by[k]) { by[k] = { k: k, r: r, n: 0, pid: '', att: false }; out.push(by[k]); } by[k].n++; if (r.pid && !by[k].pid) by[k].pid = r.pid; if (r.att) by[k].att = true; }); return out;
}
function who(r){ var me = myMail(); if (r.dir === 'out') return 'To ' + (arr(r.to).filter(function(e){ return e !== me; })[0] || 'me'); return s(r.fromName) || r.from; }
function line(t, noJob){
  var r = t.r, p = job(t.pid);
  return '<div class="gcme-r' + (r.unread ? ' un' : '') + '" data-me="open" data-id="' + esc(r.id) + '" role="button" tabindex="0"><div class="w">' + esc(who(r)) + (t.n > 1 ? ' <span class="gcme-mut">' + t.n + '</span>' : '') + '</div><div class="x"><b>' + esc(r.subject || '(no subject)') + '</b> <span>' + esc(r.snippet) + '</span></div><div class="t">' + (t.att ? '📎 ' : '') + esc(when(r.at)) + '</div>'
    + (noJob ? '' : '<div class="j">' + (t.pid ? '<span class="jb">' + esc(p ? jobName(p) : 'On a job') + '</span>' : '<button type="button" class="lk" data-me="pick" data-id="' + esc(r.id) + '">Link to job</button>') + '</div>') + '</div>';
}
function group(key, title, list, noJob){
  var lim = ST.all[key] ? list.length : 25;
  return '<details data-gk="' + esc(key) + '"' + (ST.open[key] ? ' open' : '') + '><summary>' + esc(title) + ' <span>' + list.length + '</span></summary>' + list.slice(0, lim).map(function(t){ return line(t, noJob); }).join('') + (list.length > lim ? '<button type="button" class="lk" data-me="all" data-k="' + esc(key) + '">Show all ' + list.length + '</button>' : '') + '</details>';
}
function html(tab){
  var d = ST.d, h = '<div class="gcme-top' + (tab ? ' tab' : '') + '"><div><h2>My email</h2><div class="gcme-mut">' + esc(d && d.mailbox || myMail()) + '</div></div><span class="sp"></span>';
  if (d && d.configured && d.mailbox) h += (d.canSend ? '<button type="button" class="g" data-me="new">New</button>' : '<a class="b g" target="_blank" rel="noopener" href="' + esc(compose({})) + '">New in Gmail</a>') + '<button type="button" data-me="refresh"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Looking…' : 'Refresh') + '</button>';
  h += '</div>';
  if (ST.err) h += '<div class="gcme-say gcme-no">' + esc(ST.err) + ' <button type="button" class="lk" data-me="again">Try again</button></div>';
  if (!d) return h + (ST.err ? '' : '<div class="gcme-mut" style="margin-top:12px">Loading your mail…</div>');
  if (d.why) {   /* patch MKTCONNECT: his own Connect Google */
    var gw = W._gcGoogle && W._gcGoogle.word && W._gcGoogle.word(); if (gw && !gw.ok) h += '<div class="gcme-say gcme-no">' + esc(gw.t) + '</div>';
    h += '<div style="margin-top:12px">' + esc(d.why) + '</div>'; if (d.connect && W._gcGoogle) h += '<p style="margin:12px 0 0"><button type="button" class="g" data-me="connect"' + (ST.going ? ' disabled' : '') + '>' + (ST.going ? 'Opening Google…' : 'Connect Google') + '</button></p>';
    if (d.admin && W._gcMkt) h += '<p style="margin:12px 0 0"><button type="button" class="g" data-me="setup">Set it up once</button></p>'; return h; }
  h += '<form class="q" data-me-q><input type="search" name="q" value="' + esc(ST.q) + '" placeholder="Search my mail" aria-label="Search my mail"><button type="submit">Search</button>' + (ST.q ? '<button type="button" data-me="clear">Clear</button>' : '') + '</form>';
  var T = threads();
  if (ST.q) return h + '<h3>Found for “' + esc(ST.q) + '”</h3>' + (T.length ? T.map(function(t){ return line(t); }).join('') : '<div class="gcme-mut">Nothing found.</div>');
  var W8 = arr(d.waiting), wait = W8.map(function(id){ return T.filter(function(t){ return t.r.id === id; })[0]; }).filter(Boolean), used = {}; wait.forEach(function(t){ used[t.k] = 1; });
  h += '<h3>Waiting for your answer' + (wait.length ? ' (' + wait.length + ')' : '') + '</h3>' + (wait.length ? wait.map(function(t){ return line(t); }).join('') : '<div class="gcme-mut">Nobody is waiting for an answer.</div>');
  var J = {}, order = [], rest = [], bulk = [];
  T.forEach(function(t){ if (t.pid) { if (!J[t.pid]) { J[t.pid] = []; order.push(t.pid); } J[t.pid].push(t); } else if (used[t.k]) return; else (t.r.bulk ? bulk : rest).push(t); });
  if (order.length) h += '<h3>By job</h3>' + order.map(function(pid){ var p = job(pid); return group('j:' + pid, p ? jobName(p) : 'A job that is not on your list', J[pid], true); }).join('');
  h += '<h3>Everything else</h3>' + (rest.length ? rest.slice(0, ST.all.rest ? rest.length : 25).map(function(t){ return line(t); }).join('') + (rest.length > 25 && !ST.all.rest ? '<button type="button" class="lk" data-me="all" data-k="rest">Show all ' + rest.length + '</button>' : '') : '<div class="gcme-mut">No other mail.</div>');
  if (bulk.length) h += group('bulk', 'Newsletters and notices', bulk);
  return h;
}
function paint(){ ROOTS = ROOTS.filter(function(r){ return r.isConnected; }); ROOTS.forEach(function(r){ var h = html(r.getAttribute('data-tab') === '1'); if (r.__h === h) return; r.__h = h; r.innerHTML = h; }); }
function take(j, q){ ST.busy = false; if (j && j.ok) { ST.d = j; ST.err = ''; ST.q = s(q); } else ST.err = s(j && j.error) || 'Your e-mail could not be loaded.'; paint(); return j; }
function load(q){ if (ST.busy) return Promise.resolve(null); ST.busy = true; ST.err = ''; paint(); return call('list', q ? { q: q } : {}).then(function(j){ return take(j, q); }); }
function refresh(){ if (ST.busy) return; ST.busy = true; ST.err = ''; paint(); call('refresh', {}, {}).then(function(j){ take(j, ''); }); }
/* ── the sheet: one mail, or writing one ── */
var OV = null;
function sheet(){ css(); close(); OV = D.createElement('div'); OV.className = 'gcme-ov'; OV.setAttribute('data-gc-keep', '1'); OV.setAttribute('data-gc-linked', '1'); var pn = D.createElement('div'); pn.className = 'gcme gcme-pn'; pn.setAttribute('role', 'dialog'); pn.setAttribute('aria-modal', 'true'); OV.appendChild(pn); D.body.appendChild(OV); OV.addEventListener('mousedown', function(e){ if (e.target === OV) close(); }); bind(pn); return pn; }
function close(){ if (OV) { keep(); OV.remove(); OV = null; } }
function pane(){ return OV && OV.firstChild; }
function head(t, sub){ return '<div class="gcme-hd"><div><h2 style="overflow-wrap:anywhere">' + esc(t) + '</h2>' + (sub || '') + '</div><button type="button" data-me="x">Close</button></div>'; }
function say(t, bad){ var p = pane(), e = p && p.querySelector('.gcme-say'); if (e) { e.className = 'gcme-say ' + (bad ? 'gcme-no' : 'gcme-ok'); e.textContent = t; } }
function rowOf(id){ return arr(ST.d && ST.d.rows).filter(function(r){ return r.id === id; })[0] || null; }
function openMail(id){
  var r = rowOf(id) || { id: id }, pn = sheet(); pn.innerHTML = head(r.subject || 'E-mail') + '<div class="gcme-mut" style="margin-top:12px">Opening…</div>';
  call('get', { id: id }).then(function(j){ if (pane() !== pn) return; if (!j.ok) { pn.innerHTML = head(r.subject || 'E-mail') + '<div class="gcme-say gcme-no">' + esc(j.error) + '</div>'; return; } pn.__m = j; drawMail(pn); });
}
function drawMail(pn){
  var j = pn.__m, r = j.row, B = j.body || {}, k = r.thread || r.id, inList = rowOf(r.id), pid = s(r.pid) || s(inList && inList.pid), p = job(pid), older = arr(ST.d && ST.d.rows).filter(function(x){ return (x.thread || x.id) === k && x.id !== r.id; }), waits = arr(ST.d && ST.d.waiting).indexOf(r.id) >= 0;
  var more = arr(j.replyAll && j.replyAll.cc).length > 0 || arr(j.replyAll && j.replyAll.to).length > 1;
  pn.__pid = pid; pn.innerHTML = head(r.subject || '(no subject)', '<div class="gcme-mut">' + esc((r.fromName ? r.fromName + ' ' : '') + '<' + r.from + '>') + '<br>To ' + esc(arr(r.to).concat(arr(r.cc)).join(', ')) + '<br>' + esc(new Date(r.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })) + '</div>')
    + '<div style="margin-top:8px">' + (pid ? 'Job: <span class="jb">' + esc(p ? jobName(p) : 'on a job') + '</span> <button type="button" class="lk" data-me="pick" data-id="' + esc(r.id) + '">Change</button>' : '<button type="button" class="lk" data-me="pick" data-id="' + esc(r.id) + '">Link to job</button>') + '</div>'
    + '<div class="gcme-ac">' + (j.canSend ? '<button type="button" class="g" data-me="reply">Reply</button>' + (more ? '<button type="button" data-me="replyall">Reply all</button>' : '') + '<a class="b" target="_blank" rel="noopener" href="' + esc(j.gmail) + '">Open in Gmail</a>' : '<a class="b g" target="_blank" rel="noopener" href="' + esc(j.gmail) + '">Reply in Gmail</a>') + (waits ? '<button type="button" data-me="done" data-id="' + esc(r.id) + '">No answer needed</button>' : '') + '</div><div class="gcme-say" role="status"></div><div data-me-w></div>'
    + arr(B.files).map(function(f, i){ return '<div class="gcme-f" data-file="' + i + '"><div class="n">📎 ' + esc(f.name) + ' <span class="gcme-mut">' + (f.size > 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB') + '</span></div><button type="button" data-me="file" data-n="' + i + '">Open</button><button type="button" data-me="save" data-n="' + i + '">Save to the job</button><div class="gcme-say" style="width:100%;margin:0"></div></div>'; }).join('')
    + '<div class="gcme-bd">' + (B.html ? '<iframe title="The e-mail" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>' : '<pre>' + esc(B.text || '(empty)') + '</pre>') + '</div>'
    + (B.html && /<img[^>]+src\s*=\s*["']?https?:/i.test(B.html) ? '<button type="button" class="lk" data-me="pics">Show pictures from the internet</button>' : '')
    + (older.length ? '<h3>In this conversation</h3>' + older.map(function(x){ return line({ r: x, n: 1, pid: pid, att: x.att }, true); }).join('') : '');
  body(pn, false);
}
/* the mail's own page runs no scripts and fetches nothing (no tracking pictures) until the person asks for the pictures */
function body(pn, pics){ var f = pn.querySelector('.gcme-bd iframe'); if (f) f.srcdoc = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:' + (pics ? ' https:' : '') + '"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{font:14px/1.5 Arial,sans-serif;margin:14px;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>' + pn.__m.body.html; }
/* pick the job */
function picker(host, done){
  var L = jobs(), box = D.createElement('div'); box.className = 'gcme-pk'; box.innerHTML = '<input type="search" placeholder="Job name, customer or PO" aria-label="Find the job"><div data-l></div>'; host.innerHTML = ''; host.appendChild(box);
  var inp = box.querySelector('input'), ls = box.querySelector('[data-l]');
  function draw(){ var q = low(inp.value), hit = L.filter(function(p){ return !q || low([p.name, p.client, p.customer, p.po, p.autoPO, p.address].join(' ')).indexOf(q) >= 0; }).slice(0, 8); ls.innerHTML = hit.length ? hit.map(function(p){ return '<button type="button" data-pid="' + esc(p.id) + '">' + esc(jobName(p)) + ' <span class="gcme-mut">' + esc([p.client, p.po || p.autoPO].filter(Boolean).join(' · ')) + '</span></button>'; }).join('') : '<div class="gcme-mut" style="padding:10px">No job found.</div>'; }
  inp.addEventListener('input', draw); ls.addEventListener('click', function(e){ var b = e.target.closest('[data-pid]'); if (b) { e.stopPropagation(); host.innerHTML = ''; done(b.getAttribute('data-pid')); } }); draw(); try { inp.focus(); } catch (e) {}
}
function setPid(id, pid){ var r = rowOf(id); if (!r) return; arr(ST.d.rows).forEach(function(x){ if (x.id === id || (r.thread && x.thread === r.thread)) x.pid = pid; }); }
function linkTo(id, host){ picker(host, function(pid){ call('link', {}, { id: id, pid: pid }).then(function(j){ if (!j.ok) return say(j.error, true); setPid(id, pid); var pn = pane(); if (pn && pn.__m) { pn.__m.row.pid = pid; drawMail(pn); say('Linked to ' + jobName(job(pid) || {}) + '.'); } else close(); paint(); }); }); }
function save(n){
  var pn = pane(), m = pn.__m, el = pn.querySelector('[data-file="' + n + '"]'), out = el.querySelector('.gcme-say'), pid = s(pn.__pid);   /* the job the page shows (from the list when the opened mail does not name it) */
  var go = function(p){ var b = el.querySelector('[data-me="save"]'); b.disabled = true; out.className = 'gcme-say gcme-mut'; out.textContent = 'Saving…'; call('save', {}, { id: m.row.id, n: n, pid: p }).then(function(j){ b.disabled = false; out.className = 'gcme-say ' + (j.ok ? 'gcme-ok' : 'gcme-no'); out.textContent = j.ok ? (j.money ? j.say : (j.already ? 'Already on ' : 'Saved to ') + jobName(job(p) || {}) + ', Files & Docs.') : j.error; if (j.ok && !j.money) { try { W._gcMailFiles.pull(true); } catch (e) {} } }); };
  if (pid) return go(pid); out.className = 'gcme-say'; picker(out, go);
}
function openFile(n, b){
  var pn = pane(), m = pn.__m, out = pn.querySelector('[data-file="' + n + '"] .gcme-say'); b.disabled = true; b.textContent = 'Opening…';
  call('file', { id: m.row.id, n: n }).then(function(j){
    b.disabled = false; b.textContent = 'Open'; if (!j.ok) { out.className = 'gcme-say gcme-no'; out.textContent = j.error; return; }
    var raw = atob(j.data), u8 = new Uint8Array(raw.length); for (var i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i);
    var ext = low(j.name).split('.').pop(), T = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[ext] || '', a = D.createElement('a');   /* only a PDF or a picture is shown; everything else is downloaded, never opened as a page */
    a.href = URL.createObjectURL(new Blob([u8], { type: T || 'application/octet-stream' })); a.rel = 'noopener'; if (T) a.target = '_blank'; else a.download = j.name; a.className = 'b'; a.textContent = (T ? 'Show ' : 'Download ') + j.name; out.className = 'gcme-say'; out.textContent = ''; out.appendChild(a); try { a.click(); } catch (e) {}
  });
}
/* ── writing: goes out only when the person presses Send ── */
function compose(o){ var u = 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(myMail()) + '&view=cm&fs=1'; if (o.to) u += '&to=' + encodeURIComponent(arr(o.to).join(',')); return u; }
function key(){ var a = new Uint8Array(16); W.crypto.getRandomValues(a); return Array.prototype.map.call(a, function(x){ return ('0' + x.toString(16)).slice(-2); }).join(''); }
function keep(){ var f = OV && OV.querySelector('form[data-me-c]'); if (f && f.__k) DR[f.__k] = f.__sent ? null : { to: f.to.value, cc: f.cc.value, su: f.su.value, text: f.text.value, key: f.__key }; }   /* closed by mistake: the words are still there (this page only) */
function write(o){
  var pn = sheet(), k = o.k || 'new', d = DR[k] || {}, v = function(a, b){ return d[a] != null ? d[a] : b || ''; };
  pn.innerHTML = head(o.title) + '<form data-me-c autocomplete="off"><label>To</label><input name="to" value="' + esc(v('to', arr(o.to).join(', '))) + '" inputmode="email" autocapitalize="off"><label>Cc</label><input name="cc" value="' + esc(v('cc', arr(o.cc).join(', '))) + '" inputmode="email" autocapitalize="off"><label>Subject</label><input name="su" value="' + esc(v('su', o.su)) + '"><label>Message</label><textarea name="text" rows="11">' + esc(v('text', '')) + '</textarea><div class="gcme-ac"><button type="submit" class="g">Send</button><span class="gcme-mut" style="align-self:center">From ' + esc(myMail()) + (o.id ? '. Their message is added below yours.' : '') + '</span></div><div class="gcme-say" role="status"></div></form>';
  var f = pn.querySelector('form'); f.__k = k; f.__key = d.key || key(); f.__id = o.id || ''; try { (o.to ? f.text : f.to).focus(); } catch (e) {}
}
function re(su){ su = s(su); return /^re:/i.test(su) ? su : 'Re: ' + su; }
function sendIt(f){
  if (f.__busy || f.__sent) return; f.__busy = true; var b = f.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Sending…'; say('');
  var list = function(v){ return s(v).split(/[,;\s]+/).filter(Boolean); };
  call('send', {}, { key: f.__key, to: list(f.to.value), cc: list(f.cc.value), subject: f.su.value, text: f.text.value, replyTo: f.__id }).then(function(j){
    f.__busy = false; b.textContent = 'Send';
    if (j.ok) { f.__sent = true; DR[f.__k] = null; if (j.held) return say(j.say); if (rowOf(f.__id)) ST.d.waiting = arr(ST.d.waiting).filter(function(id){ return id !== f.__id; }); b.textContent = 'Sent'; say('Sent. It is in your Sent mail in Gmail too.'); paint(); return; }
    if (!j.unsure) b.disabled = false; say(j.error || 'Not sent. Try again.', true);
    if (j.gmail && OV) { var a = D.createElement('a'); a.className = 'b'; a.target = '_blank'; a.rel = 'noopener'; a.href = j.gmail; a.textContent = 'Open in Gmail'; a.style.marginLeft = '8px'; OV.querySelector('.gcme-say').appendChild(a); }
  });
}
/* ── taps ── */
function act(e){
  var b = e.target.closest && e.target.closest('[data-me]'); if (!b) return; var a = b.getAttribute('data-me'), id = b.getAttribute('data-id'), pn = pane(), m = pn && pn.__m; e.stopPropagation();
  if (a === 'open') openMail(id); else if (a === 'x') close(); else if (a === 'refresh') refresh();
  else if (a === 'connect') { ST.going = true; ST.err = ''; paint(); W._gcGoogle.go(['mail'], 'mail').then(function(e){ if (e) { ST.going = false; ST.err = e; paint(); } }); }
  else if (a === 'setup') { var pg = D.querySelector('.gcme-page'); if (pg) pg.remove(); W._gcMkt.open('connect'); }
  else if (a === 'again' || a === 'clear') load('');
  else if (a === 'all') { ST.all[b.getAttribute('data-k')] = 1; paint(); }
  else if (a === 'pick') { if (m) linkTo(id, pn.querySelector('[data-me-w]')); else { var r = rowOf(id), p2 = sheet(); p2.innerHTML = head('Link to job', '<div class="gcme-mut">' + esc(r && r.subject) + '</div>') + '<div class="gcme-say" role="status"></div><div data-me-w></div>'; linkTo(id, p2.querySelector('[data-me-w]')); } }
  else if (a === 'done') call('done', {}, { id: id }).then(function(j){ if (!j.ok) return say(j.error, true); ST.d.waiting = arr(ST.d.waiting).filter(function(x){ return x !== id; }); close(); paint(); });
  else if (a === 'file') openFile(b.getAttribute('data-n'), b); else if (a === 'save') save(+b.getAttribute('data-n'));
  else if (a === 'pics') { body(pn, true); b.remove(); }
  else if (a === 'new') write({ title: 'New e-mail' });
  else if (a === 'reply' || a === 'replyall') { var R = a === 'reply' ? m.reply : m.replyAll; write({ title: a === 'reply' ? 'Reply' : 'Reply all', k: a + m.row.id, id: m.row.id, to: R.to, cc: R.cc, su: re(m.row.subject) }); }
}
function bind(el){
  el.addEventListener('click', act);
  el.addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target.getAttribute && e.target.getAttribute('data-me') === 'open') act(e); if (e.key === 'Escape') close(); });
  el.addEventListener('submit', function(e){ e.preventDefault(); if (e.target.hasAttribute('data-me-c')) sendIt(e.target); else if (e.target.hasAttribute('data-me-q')) load(s(e.target.q.value)); });
  el.addEventListener('toggle', function(e){ var k = e.target.getAttribute && e.target.getAttribute('data-gk'); if (k) ST.open[k] = e.target.open; }, true);
}
function mount(host, tab){ css(); var r = D.createElement('div'); r.className = 'gcme'; r.setAttribute('data-gc-keep', '1'); r.setAttribute('data-gc-linked', '1');   /* the CRM's phone / e-mail linker leaves the mail alone: a tap opens the mail, not a new Gmail tab */ if (tab) r.setAttribute('data-tab', '1'); host.insertBefore(r, host.firstChild); ROOTS.push(r); bind(r); r.innerHTML = html(tab); load(''); return r; }
/* the Gmail tab: on top, drawn when the Email Center draws */
var added = false, slot0 = W._gcMailAllSlot;
W._gcMailAllSlot = function(root){
  try { var host = D.getElementById('gmail-mount'); if (can() && host && !host.querySelector('.gcme')) { host.style.overflow = 'auto'; root.style.height = 'auto'; root.style.overflow = 'visible'; mount(host, true); } if (host) host.classList.toggle('gcme-hide', added); } catch (e) {}
  return slot0 ? slot0.apply(this, arguments) : undefined;
};
/* a role without the Gmail tab: "My email" in the menu */
function menu(){
  var R = W._gcRP; if (!R || typeof R.menu !== 'function' || R.menu.__me) return; var f = R.menu;
  var m = function(){ var l = f.apply(this, arguments); try { if (can() && Array.isArray(l) && l.length) { added = !l.some(function(g){ return g && g.id === 'gmail'; }); if (added) { var i = l.findIndex(function(g){ return g && g.id === 'myprofile'; }), x = { id: 'gmail', l: 'My email', ic: '📧' }; l = i < 0 ? l.concat([x]) : l.slice(0, i).concat([x], l.slice(i)); } } } catch (e) {} return l; };
  for (var k in f) m[k] = f[k]; m.__me = true; R.menu = m;
  var a = W._gcViewAllowed; if (typeof a === 'function' && !a.__me) { var w = function(v){ return v === 'gmail' && can() ? true : a.apply(this, arguments); }; for (var k2 in a) w[k2] = a[k2]; w.__me = true; W._gcViewAllowed = w; }
}
menu();
/* the phone: ☰ More → My email, a page of its own */
function page(){ css(); var o = D.createElement('div'); o.className = 'gcme-page'; o.setAttribute('data-gc-keep', '1'); o.style.cssText = 'position:fixed;inset:0;z-index:100150;background:#fff;overflow:auto;-webkit-overflow-scrolling:touch;padding:env(safe-area-inset-top,0px) 0 calc(24px + env(safe-area-inset-bottom,0px))'; o.innerHTML = '<div style="padding:10px 14px 0"><button type="button" data-me-back style="font:600 15px Inter,Arial,sans-serif;border:0;background:none;color:#7a5800;min-height:44px;padding:0">‹ Back</button></div>'; D.body.appendChild(o); o.querySelector('[data-me-back]').addEventListener('click', function(){ o.remove(); }); var h = D.createElement('div'); o.appendChild(h); mount(h, false); return o; }
function more(){ if (!can()) return; Array.prototype.forEach.call(D.querySelectorAll('.gc-fh-sheet[data-ra-more] .pick'), function(pk){ if (pk.querySelector('[data-me-more]')) return; var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-fm-r'; b.setAttribute('data-me-more', '1'); b.innerHTML = '<span class="e">📧</span><span>My email<small>Your own GrayCo mailbox</small></span>'; var g = pk.querySelector('[data-fs-grp="tools"]'), h = g && g.querySelector('.gc-fs-gh'); if (h) g.insertBefore(b, h.nextSibling); else (g || pk).insertBefore(b, (g || pk).firstChild); }); }
W.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-me-more]'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); var o = b.closest('.gc-fh-sheet'); if (o) o.remove(); page(); return; } [120, 400, 1200].forEach(function(ms){ setTimeout(more, ms); }); }, true);
/* a super / the crew has no ☰ More on the phone: their row stands in the 💎 Menu under Quick (patch PHONEFIELD's own list, tools/phonefield_tail.js) */
W._gcMyEmail = { open: page, load: load, can: can, _state: function(){ return ST; } };
})(window, document);
</script>
