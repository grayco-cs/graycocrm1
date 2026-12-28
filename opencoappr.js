/* opencoappr.js — patch OPENCOAPPR (owner screenshot, ✅ Approvals, r230).
   A card "CO pending approval: Change order from SIGNED BY … .pdf — <job> — $900.00" had ✕ Deny · ✏️ Open change order ·
   🏗 Open job, and "✏️ Open change order" did nothing (the button only took the focus ring).

   Root cause: that card comes from the office to-do list (buildTodoItems → To-Do → Approvals "other" rows). Its action is a STRING
   of code ("if(window._setView)window._setView('changeorders')"). The To-Do runs such strings (its run() helper), but the Approvals
   card called act.f() directly → "act.f is not a function" → caught by goAway()'s try/catch → nothing on screen. The same string
   broke ✅ Approve on every such card (Approvals / Review Costs / Change Order to-do lines). And even when it ran, it only switched
   to the hidden company-wide Change Orders view, never to the change order on the card.

   Now (window._gcOpenCoAppr):
   · act(a): a to-do action given as a code string becomes a function (the To-Do's own way of running it) — every "other" card.
   · "✏️ Open change order" (and "✅ Review & approve") on a change-order card opens a review panel beside the card:
       – the change order record on the job, found by its id, else by job + pending + description, else by job + amount;
       – or, when there is no record yet (a change-order paper still waiting in the approval queue), the paper itself;
       – the attached PDF (the shared file resolver window._gcFileDl: sb: refs, data:, links, nested files), inline;
       – CO #, description, amount and job — editable (a blank amount stays blank: "enter value", never a guess);
       – ✅ Approve · ✕ Deny · 💾 Save · 🏗 Job's change orders · Close.
     For a queue paper (the customer side: "Approve & send"), ✅ Approve / ✕ Deny hand over to the card's own buttons, so the
     existing confirm step ("This sends it to …") still shows — nothing is sent from the panel itself.
   · Never silent: anything missing (no job, job not on this computer, no PDF, file missing, the file viewer not loaded, no change
     order list) is said in the panel / an in-page message.
   Console: _gcOpenCoAppr.state(), _gcOpenCoAppr.open({ pid, coId }) */
(function(W, D){
'use strict';
if (W._gcOpenCoAppr) return;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[OPENCOAPPR]', e); } catch (x) {} }
function crm(){ return W._crm || {}; }
function proj(pid){ pid = s(pid); return pid ? arr(crm().projects).filter(function(p){ return p && s(p.id) === pid; })[0] || null : null; }
function jobName(p){ try { if (W._gcJobLabel) return s(W._gcJobLabel(p)); } catch (e) {} return s(p && (p.name || p.address || p.id)); }
function myName(){ try { var e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); var u = arr(crm().users).filter(function(x){ return x && e && low(x.email) === e; })[0]; if (u && s(u.name)) return s(u.name); } catch (e2) {} try { return s(localStorage.getItem('grayco_user')); } catch (e3) { return ''; } }
function cos(){ return arr(crm().changeOrders); }
function live(c){ return c && c.deleted !== true && c.archived !== true && !/^void/i.test(s(c.status)); }
function pending(c){ return /^(pending|submitted|draft|)$/i.test(s(c.status)); }
var STATE = { opens: 0, last: null, msgs: [] };

function toast(msg, bad){
  STATE.msgs.push(msg);
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('data-oca-toast', '1'); t.className = 'oca-toast' + (bad ? ' bad' : ''); t.textContent = msg; D.body.appendChild(t); later(function(){ t.remove(); }, 6000); } catch (e) {}
}

/* ── a to-do action as a code string → a function (the To-Do's own run()) ── */
function act(a){
  if (!a || typeof a.f !== 'string') return a;
  var code = a.f;
  return Object.assign({}, a, { f: function(){ try { return (new Function(code))(); } catch (e) { warn(e); toast('That action could not run (' + s(e && e.message).slice(0, 80) + ').', true); } } });
}

/* ── which cards are change orders ── */
var TODO_RE = /^CO pending approval:\s*/i;
function todoQ(o, it){
  var t = s((o && o.title) || (it && it.title)), sub = s((o && o.sub) || (it && it.sub));
  if (!TODO_RE.test(t) && !(it && it.tag === 'Change Order')) return null;
  var body = t.replace(TODO_RE, ''), p = proj(it && it.pid), desc = body;
  var jn = s(p && p.name); if (jn && body.slice(-(jn.length + 3)) === ' — ' + jn) desc = body.slice(0, -(jn.length + 3));
  else { var i = body.lastIndexOf(' — '); if (i > 0 && !/\$/.test(body.slice(i))) desc = body.slice(0, i); }
  desc = desc.replace(/\s+—\s+\$[\d,.]+$/, '');
  var m = /\$\s*(-?[\d,]+(?:\.\d+)?)/.exec(sub) || /\$\s*(-?[\d,]+(?:\.\d+)?)\s*$/.exec(t);
  return { src: 'todo', pid: s(it && it.pid), desc: desc, amount: m ? num(m[1]) : null, rowKey: 'td:' + s(it && it.key), title: t };
}
function queueIsCo(x, inv){
  var m = (x && x.meta) || {}, k = s(x && x.kind);
  if (k === 'portal_publish' && m.type === 'e' && s(m.refId || m.estId || m.estimateId)) return false;
  if (m.estId || m.estimateId || inv) return false;
  return /^(co|change_order)$/.test(k) || !!m.coId;
}
function queueQ(x){
  var m = x.meta || {}, att = arr(x.attachments).filter(function(a){ return a && (a.ref || a.url || a.data || a.dataUrl || a.path || a.fileRef || a.file); });
  var file = att[0] || (m.fileRef ? { name: s(m.fileName) || 'Change order.pdf', ref: s(m.fileRef) } : null);
  if (file && !file.ref && file.fileRef) file = Object.assign({}, file, { ref: file.fileRef });
  var amt = m.amount != null ? m.amount : m.amt != null ? m.amt : m.total;
  return { src: 'queue', queueId: s(x.id), rowKey: 'ap2:' + s(x.id), pid: s(x.jobId || x.pid), coId: s(m.coId), num: s(m.coNum || m.num), desc: s(m.desc || m.description || x.title || x.subject),
    amount: amt != null && s(amt) !== '' ? num(amt) : null, file: file, title: s(x.title || x.subject) };
}

/* ── the change order record ── */
function findCo(q){
  var L = cos().filter(live), hit = null;
  if (q.coId) hit = L.filter(function(c){ return s(c.id) === q.coId; })[0] || null;
  if (hit) return hit;
  var J = L.filter(function(c){ return q.pid && s(c.pid) === q.pid; });
  if (q.file && q.file.ref) hit = J.filter(function(c){ return s(c.fileRef) === s(q.file.ref) || arr(c.files).some(function(f){ return f && s(f.ref) === s(q.file.ref); }); })[0] || null;
  if (!hit && q.desc) hit = J.filter(function(c){ return pending(c) && low(c.desc) === low(q.desc); })[0] || J.filter(function(c){ return low(c.desc) === low(q.desc); })[0] || null;
  if (!hit && q.desc && q.desc.length >= 12) hit = J.filter(function(c){ return pending(c) && low(c.desc).indexOf(low(q.desc).slice(0, 40)) === 0; })[0] || null;   /* the to-do line cuts nothing, but be kind to edits */
  if (!hit && q.amount != null) { var A = J.filter(function(c){ return pending(c) && Math.abs(num(c.amt != null ? c.amt : c.amount) - q.amount) < 0.01; }); if (A.length === 1) hit = A[0]; }
  return hit;
}
function fileOfCo(c){
  if (!c) return null;
  var f = arr(c.files).filter(function(x){ return x && typeof x === 'object'; })[0];
  if (f) return Object.assign({ name: s(c.fileName) || 'Change order.pdf' }, f);
  if (c.fileRef) return { name: s(c.fileName) || 'Change order.pdf', ref: s(c.fileRef), type: 'application/pdf' };
  if (c.file && typeof c.file === 'object') return c.file;
  if (c.docId) { var d = docById(c.docId); if (d) return d; }
  return null;
}
var DOCS = null;
function docById(id){ id = s(id); var l = arr(crm().projectDocs).concat(arr(DOCS)); return l.filter(function(d){ return d && s(d.id) === id; })[0] || null; }
function loadDocs(){ if (DOCS || typeof W.idbGet !== 'function') return Promise.resolve(); return Promise.resolve(W.idbGet('projectDocs')).then(function(v){ DOCS = arr(v); }, function(){ DOCS = []; }); }

/* ── the panel ── */
var P = null;   /* { q, co, file, url } */
function css(){
  if (D.getElementById('gc-oca-css')) return;
  var st = D.createElement('style'); st.id = 'gc-oca-css';
  st.textContent = [
    '#gc-oca{position:fixed;inset:0;z-index:100050;background:rgba(15,23,42,.45);display:flex;align-items:stretch;justify-content:flex-end;font-family:Arial,Helvetica,sans-serif}',
    '#gc-oca .oca-box{background:#fff;color:#111827;width:min(1100px,100%);height:100%;display:flex;flex-direction:column;box-shadow:-8px 0 30px rgba(0,0,0,.18)}',
    '#gc-oca .oca-hd{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #e5e7eb;background:#f8fafc}',
    '#gc-oca .oca-hd b{font-size:16px;flex:1;min-width:0}',
    '#gc-oca .oca-st{font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;background:#fef3c7;color:#92400e;white-space:nowrap}',
    '#gc-oca .oca-st.ok{background:#dcfce7;color:#166534}#gc-oca .oca-st.no{background:#fee2e2;color:#991b1b}',
    '#gc-oca .oca-bd{flex:1;display:flex;gap:14px;padding:14px 16px;min-height:0;overflow:auto}',
    '#gc-oca .oca-pdf{flex:1.4;min-width:0;display:flex;flex-direction:column;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#f3f4f6;min-height:320px}',
    '#gc-oca .oca-pdf iframe{flex:1;border:0;width:100%;min-height:300px;background:#fff}',
    '#gc-oca .oca-ph{padding:6px 10px;font-size:12.5px;color:#374151;background:#fff;border-bottom:1px solid #e5e7eb;display:flex;gap:8px;align-items:center}',
    '#gc-oca .oca-ph span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '#gc-oca .oca-none{padding:24px 16px;color:#92400e;font-size:14px}',
    '#gc-oca .oca-f{flex:1;min-width:260px;display:flex;flex-direction:column;gap:9px}',
    '#gc-oca label{display:flex;flex-direction:column;gap:3px;font-size:12px;font-weight:700;color:#374151}',
    '#gc-oca input,#gc-oca textarea,#gc-oca select{font:14px Arial,Helvetica,sans-serif;padding:8px 9px;border:1px solid #d1d5db;border-radius:7px;color:#111827;background:#fff}',
    '#gc-oca textarea{min-height:76px;resize:vertical}',
    '#gc-oca .oca-msg{font-size:13px;line-height:1.4;padding:8px 10px;border-radius:8px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412}',
    '#gc-oca .oca-msg.ok{background:#f0fdf4;border-color:#bbf7d0;color:#166534}',
    '#gc-oca .oca-note{font-size:12px;color:#6b7280}',
    '#gc-oca .oca-bs{display:flex;flex-wrap:wrap;gap:7px;margin-top:4px}',
    '#gc-oca .oca-b{font:700 13.5px Arial,Helvetica,sans-serif;padding:8px 13px;border-radius:8px;border:1px solid #d1d5db;background:#fff;color:#111827;cursor:pointer}',
    '#gc-oca .oca-b.go{background:#16a34a;border-color:#16a34a;color:#fff}#gc-oca .oca-b.dn{background:#fff;border-color:#fca5a5;color:#b91c1c}',
    '#gc-oca .oca-b.sv{background:#f0fdf4;border-color:#86efac;color:#166534}#gc-oca .oca-b:disabled{opacity:.55;cursor:default}',
    '.oca-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100060;background:#111827;color:#fff;padding:10px 16px;border-radius:9px;font:14px Arial,Helvetica,sans-serif;max-width:92vw;box-shadow:0 6px 20px rgba(0,0,0,.25)}',
    '.oca-toast.bad{background:#b91c1c}',
    '@media (max-width:760px){#gc-oca .oca-bd{flex-direction:column}#gc-oca .oca-pdf{min-height:300px;flex:none;height:46vh}#gc-oca .oca-f{min-width:0}}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function jobOptions(pid){
  var L = arr(crm().projects).filter(function(p){ return p && p.id && (s(p.id) === pid || !/lost|void|archiv/i.test(s(p.status))); });
  L.sort(function(a, b){ return jobName(a).localeCompare(jobName(b)); });
  return '<option value="">— pick the job —</option>' + L.slice(0, 400).map(function(p){ return '<option value="' + esc(p.id) + '"' + (s(p.id) === pid ? ' selected' : '') + '>' + esc(jobName(p).slice(0, 90)) + '</option>'; }).join('');
}
function statusChip(co){
  if (!co) return '<span class="oca-st" data-oca-status="paper">Not on the job yet — read from the paper</span>';
  var st = low(co.status);
  if (/approv|signed/.test(st)) return '<span class="oca-st ok" data-oca-status="approved">Approved</span>';
  if (/reject|denied|declin/.test(st)) return '<span class="oca-st no" data-oca-status="rejected">Denied</span>';
  return '<span class="oca-st" data-oca-status="pending">Waiting approval</span>';
}
function close(){
  var el = D.getElementById('gc-oca'); if (el) el.remove();
  if (P && P.url) { var u = P.url; later(function(){ try { URL.revokeObjectURL(u); } catch (e) {} }, 1000); }
  P = null;
}
function setMsg(t, ok){ var m = D.querySelector('#gc-oca [data-oca-msg]'); if (!m) { toast(t, !ok); return; } m.style.display = t ? '' : 'none'; m.className = 'oca-msg' + (ok ? ' ok' : ''); m.textContent = t; }
function paint(){
  css();
  var q = P.q, co = P.co, pid = s((co && co.pid) || q.pid), p = proj(pid);
  var cnum = s(co ? (co.num || co.coNum || co.number) : q.num), desc = s(co ? (co.desc || co.description) : q.desc);
  var amtV = co ? (co.amt != null ? co.amt : co.amount) : q.amount, amt = amtV == null || s(amtV) === '' ? '' : String(num(amtV));
  var miss = [];
  if (q.note) miss.push(q.note);
  if (!pid) miss.push('No job is linked to this change order — pick the job below before approving.');
  else if (!p) miss.push('The job (' + pid + ') is not on this computer yet — reload, or pick the job below.');
  if (amt === '') miss.push('The amount was not read from the paper — enter it before approving.');
  if (!co && q.src === 'todo') miss.push('The change order record could not be found on the job (it may have been changed or removed). Saving makes it again from what is shown here.');
  if (!co && q.src === 'todo' && !cos().length && typeof W._gcSetCOs !== 'function') miss.push('The change order list is not loaded on this page — reload.');
  var host = D.getElementById('gc-oca');
  if (!host) { host = D.createElement('div'); host.id = 'gc-oca'; host.setAttribute('data-gc-keep', '1'); host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', 'Change order review'); D.body.appendChild(host); }
  var queueSrc = q.src === 'queue' && !co;
  host.innerHTML = '<div class="oca-box">'
    + '<div class="oca-hd"><b>📝 Change order' + (cnum ? ' ' + esc(cnum) : '') + (p ? ' — ' + esc(jobName(p).slice(0, 70)) : '') + '</b>' + statusChip(co) + '<button type="button" class="oca-b" data-oca="close">Close</button></div>'
    + '<div class="oca-bd">'
    + '<div class="oca-pdf" data-oca-pdf><div class="oca-none">Loading the paper…</div></div>'
    + '<div class="oca-f">'
    + '<div class="oca-msg" data-oca-msg' + (miss.length ? '' : ' style="display:none"') + '>' + esc(miss.join(' ')) + '</div>'
    + '<label>CO #<input data-oca-f="num" type="text" value="' + esc(cnum) + '" placeholder="e.g. CO-001"></label>'
    + '<label>Description<textarea data-oca-f="desc" placeholder="What the change is">' + esc(desc) + '</textarea></label>'
    + '<label>Amount ($)<input data-oca-f="amt" type="number" step="0.01" value="' + esc(amt) + '" placeholder="enter value"></label>'
    + '<label>Job<select data-oca-f="pid">' + jobOptions(pid) + '</select></label>'
    + (co ? '<div class="oca-note">On the job since ' + esc(s(co.createdAt || co.date).slice(0, 10) || '—') + (co.source ? ' · from ' + esc(co.source) : '') + (pending(co) ? (s(co.by || co.askedBy) ? ' · asked by ' + esc(co.by || co.askedBy) : '') : co.approvedBy ? ' · approved by ' + esc(co.approvedBy) : '') + '</div>' : '')
    + (queueSrc ? '<div class="oca-note">This paper is still in the approval queue. ✅ Approve / ✕ Deny use the card’s own buttons (the confirm step shows first). 💾 Save puts it on the job as a pending change order.</div>' : '')
    + '<div class="oca-bs">'
    + '<button type="button" class="oca-b go" data-oca="approve">✅ Approve</button>'
    + '<button type="button" class="oca-b dn" data-oca="deny">✕ Deny</button>'
    + '<button type="button" class="oca-b sv" data-oca="save">💾 Save</button>'
    + (pid ? '<button type="button" class="oca-b" data-oca="job">🏗 Job’s change orders</button>' : '')
    + '</div></div></div></div>';
  paintPdf();
}
/* patch COWHY: no paper (made on the phone) — what the PM gave with it: the reason, the notes and the photos */
function why(co, box){
  var rs = s(co && (co.proofReason || co.reason)), nt = s(co && co.notes), ph = arr(co && co.proofPhotos); if (!rs && !nt && !ph.length) return false;
  box.innerHTML = '<div style="flex:1;overflow:auto;padding:14px 16px;font-size:14px;color:#111827;white-space:pre-wrap">' + (rs ? '<b>Why</b>\n' + esc(rs) + '\n\n' : '') + (nt ? '<b>Notes</b>\n' + esc(nt) + '\n\n' : '')
    + (ph.length ? '<b>Photos (' + ph.length + ')</b>\n' : 'No photo came with it.') + ph.map(function(x, i){ return '<img data-oca-ph="' + i + '" alt="Photo ' + (i + 1) + '" style="display:block;max-width:100%;border-radius:8px;margin:8px 0" src="' + esc(x && (x.url || x.thumb)) + '">'; }).join('') + '</div>';
  ph.forEach(function(x, i){ if (x && !x.url && !x.thumb && x.ref && W._gcFileUrl) Promise.resolve(W._gcFileUrl(x.ref)).then(function(u){ var im = box.querySelector('[data-oca-ph="' + i + '"]'); if (im && u) im.src = u; }, function(){}); });
  return true;
}
function paintPdf(){
  var box = D.querySelector('#gc-oca [data-oca-pdf]'); if (!box || !P) return;
  var f = P.file, FD = W._gcFileDl;
  function none(t){ box.innerHTML = '<div class="oca-none" data-oca-nofile>' + esc(t) + '</div>'; }
  if (!f && why(P.co, box)) return;   /* patch COWHY */
  if (!f) return none('No PDF is attached to this change order. Upload the signed paper on the job (Files & Docs), then open it again.');
  if (!FD || typeof FD.resolve !== 'function') return none('The file viewer is not loaded on this page — reload and try again. (' + s(f.name || 'the file') + ')');
  var r = FD.resolve(f), name = s(f.name || f.fileName || 'Change order.pdf');
  if (r.kind === 'none') return none('File missing — upload again (' + name + ': ' + s(r.why || 'no file saved') + ').');
  var head = '<div class="oca-ph"><span>📄 ' + esc(name) + '</span><button type="button" class="oca-b" data-oca="full">Open full screen</button><button type="button" class="oca-b" data-oca="dl">⬇ Download</button></div>';
  if (r.kind === 'url') { box.innerHTML = head + '<div class="oca-none" style="color:#374151">This file is a link — use Open full screen.</div>'; return; }
  box.innerHTML = head + '<div class="oca-none" style="color:#374151">Loading ' + esc(name) + '…</div>';
  var want = P;
  Promise.resolve(FD.blobOf(f)).then(function(b){
    if (P !== want) return;
    var t = (b && b.type) || '';
    if (!/pdf/i.test(t) && /\.pdf$/i.test(name)) { try { b = new Blob([b], { type: 'application/pdf' }); } catch (e) {} }
    P.url = URL.createObjectURL(b);
    box.innerHTML = head + '<iframe data-oca-frame title="' + esc(name) + '" src="' + esc(P.url) + '"></iframe>';
  }, function(e){
    if (P !== want) return;
    none(e && e.kind === 'missing' ? 'File missing — upload again (' + name + ' is not in the company file storage).' : 'Could not load ' + name + ' right now (' + s(e && e.message || 'offline') + '). Try again when online.');
  });
}
function vals(){
  var v = {}; Array.prototype.forEach.call(D.querySelectorAll('#gc-oca [data-oca-f]'), function(i){ v[i.getAttribute('data-oca-f')] = i.value; });
  return { num: s(v.num), desc: s(v.desc), amt: s(v.amt) === '' ? null : Math.round(num(v.amt) * 100) / 100, pid: s(v.pid) };
}
function setCOs(fn){
  if (typeof W._gcSetCOs !== 'function') return false;
  try { W._gcSetCOs(function(l){ return fn(arr(l)); }); } catch (e) { warn(e); return false; }
  try { var c = W._crm; if (c && Array.isArray(c.changeOrders)) c.changeOrders = fn(c.changeOrders); } catch (e) {}
  return true;
}
function newId(){ return 'CO' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(); }
/* save what is on screen; extra = status fields. Returns the record, or null with the reason shown. */
function save(extra, need){
  var v = vals(), now = new Date().toISOString(), by = myName();
  if (!v.pid) { setMsg('Pick the job first — a change order has to be on a job.'); return null; }
  if (!proj(v.pid)) { setMsg('That job is not on this computer yet — reload, then try again.'); return null; }
  if (need && v.amt == null) { setMsg('Enter the amount first — it was not read from the paper.'); return null; }
  if (need && !v.desc) { setMsg('Enter a description first.'); return null; }
  var patch = Object.assign({ num: v.num || (P.co && P.co.num) || '', desc: v.desc, pid: v.pid, updatedAt: now, editedBy: by }, extra || {});
  if (v.amt != null) patch.amt = v.amt;
  var rec;
  if (P.co) {
    var id = s(P.co.id);
    if (!setCOs(function(l){ return l.map(function(c){ return c && s(c.id) === id ? Object.assign({}, c, patch) : c; }); })) { setMsg('Could not save — the change order list is not loaded on this page. Reload and try again.'); return null; }
    rec = Object.assign({}, P.co, patch);
  } else {
    var f = P.file, list = cos().filter(function(c){ return c && s(c.pid) === v.pid; });
    rec = Object.assign({ id: newId(), pid: v.pid, num: v.num || ('CO-' + (list.length + 1)), status: 'pending', date: now.slice(0, 10), by: by, createdBy: by, createdAt: now, source: 'approvals review',
      queueId: s(P.q.queueId), fileName: s(f && (f.name || f.fileName)), fileRef: s(f && (f.ref || f.fileRef)), files: f ? [Object.assign({ type: 'application/pdf' }, f)] : [] }, patch);
    if (!rec.num) rec.num = 'CO-' + (list.length + 1);
    var nid = rec.id;
    if (!setCOs(function(l){ return l.some(function(c){ return c && s(c.id) === nid; }) ? l : l.concat([rec]); })) { setMsg('Could not save — the change order list is not loaded on this page. Reload and try again.'); return null; }
  }
  P.co = rec; P.q.pid = v.pid;
  refreshLists();
  return rec;
}
/* the office to-do list keeps its own copy of the change orders (read when it loads): read it again, so the card follows */
function refreshLists(){
  try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
  try {
    Promise.resolve(typeof W._gcOMLoadAll === 'function' ? W._gcOMLoadAll() : null).then(function(){
      try { if (W._gcTD2 && W._gcTD2.state) W._gcTD2.state(); } catch (e) {}
      try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {}
      try { if (typeof W._gcApprovalsRefresh === 'function') W._gcApprovalsRefresh(); } catch (e) {}
    }, function(e){ warn(e); });
  } catch (e) { warn(e); }
}
function cardBtn(kind){
  var key = P && P.q.rowKey; if (!key) return null;
  var row = null; try { row = D.querySelector('.apx-row[data-k="' + key.replace(/["\\]/g, '\\$&') + '"]'); } catch (e) {}
  return row ? row.querySelector('[data-apx-act$="|' + kind + '"]') : null;
}
function doAction(a){
  if (!P) return;
  if (a === 'close') return close();
  if (a === 'full' || a === 'dl') { var FD = W._gcFileDl; if (!FD) return setMsg('The file viewer is not loaded on this page — reload.'); try { a === 'full' ? FD.open(P.file) : FD.download(P.file); } catch (e) { warn(e); setMsg('Could not open the file (' + s(e && e.message) + ').'); } return; }
  if (a === 'job') {
    var pid = s((P.co && P.co.pid) || P.q.pid); if (!proj(pid)) return setMsg('That job is not on this computer yet — reload.');
    close();
    try { if (typeof W._navToJob === 'function') W._navToJob(pid); else if (typeof W._gcOpenJobProfile === 'function') W._gcOpenJobProfile(pid); else return toast('The job page could not be opened here — open the job from Projects.', true); } catch (e) { warn(e); return toast('The job page could not be opened (' + s(e && e.message) + ').', true); }
    later(function(){ try { if (typeof W._gcOpenJobTab === 'function') W._gcOpenJobTab(pid, 'changeorders'); } catch (e) { warn(e); } }, 700);
    return;
  }
  var queueSrc = P.q.src === 'queue' && !P.co;
  if (queueSrc && (a === 'approve' || a === 'deny')) {
    var b = cardBtn(a === 'approve' ? 'approve' : 'deny');
    if (!b) return setMsg(a === 'approve' ? 'This paper cannot be approved from here by you (no ✅ Approve on its card) — it is waiting on someone else.' : 'This card has no ✕ Deny for you — it is waiting on someone else.');
    close(); b.click(); return;
  }
  if (a === 'save') { var r0 = save(null, false); if (r0) { setMsg('💾 Saved' + (P.q.src === 'queue' && r0.status === 'pending' ? ' on the job as a pending change order' : '') + '.', true); later(function(){ if (P) paint(); setMsg('💾 Saved.', true); }, 0); } return; }
  if (a === 'approve') {
    var now = new Date().toISOString(), by = myName();
    var r1 = save({ status: 'approved', approvedAt: now, approvedBy: by, approvedVia: 'Approvals review' }, true);
    if (!r1) return;
    close(); toast('✅ Change order ' + s(r1.num) + ' approved — ' + money(r1.amt) + ' counts on the job now.');
    return;
  }
  if (a === 'deny') {
    var r2 = save({ status: 'rejected', deniedAt: new Date().toISOString(), deniedBy: myName() }, false);
    if (!r2) return;
    close(); toast('✕ Change order ' + s(r2.num) + ' denied — kept on the job as denied (nothing deleted, nothing sent).');
  }
}
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  if (t.id === 'gc-oca') { close(); return; }
  var b = t.closest('#gc-oca [data-oca]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  try { doAction(b.getAttribute('data-oca')); } catch (e) { warn(e); setMsg('Something went wrong: ' + s(e && e.message)); }
}, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && P) close(); }, true);

function open(q){
  try {
    q = Object.assign({ src: 'direct', pid: '', coId: '', desc: '', amount: null, num: '', file: null, rowKey: '' }, q || {});
    STATE.opens++;
    var co = findCo(q);
    if (co && !q.pid) q.pid = s(co.pid);
    close();
    P = { q: q, co: co, file: co ? (fileOfCo(co) || q.file) : q.file, url: '' };
    STATE.last = { src: q.src, found: !!co, coId: co ? s(co.id) : '', pid: s(q.pid), file: P.file ? s(P.file.name || P.file.fileName) : '' };
    paint();
    if (!P.file && co && co.docId) { var want = P; loadDocs().then(function(){ if (P === want) { P.file = fileOfCo(co); paintPdf(); } }); }
    return true;
  } catch (e) { warn(e); toast('Could not open the change order: ' + s(e && e.message), true); return false; }
}
function fromTodo(o, it){ var q = todoQ(o, it); if (!q) { toast('This card is not a change order.', true); return false; } return open(q); }
function fromQueue(x){ if (!x) { toast('That approval is not on this computer any more — reload.', true); return false; } return open(queueQ(x)); }
/* the Approvals "other" row: change-order to-do lines open the panel */
function row(r, o, it){
  try {
    var q = todoQ(o, it);
    if (!q) {   /* the roll-up card "N change order(s) to approve" (its action only went to Approvals — where the card already is) */
      var mm = /^(\d+) change orders? to approve/i.exec(s((o && o.title) || (it && it.title)));
      if (!mm || !waitingCos().length) return r;
      var go = function(){ var L = waitingCos(); if (!L.length) { toast('No change order is waiting for approval any more.'); return false; }
        return open({ src: 'todo', coId: s(L[0].id), pid: s(L[0].pid), rowKey: r.key, note: L.length > 1 ? L.length + ' change orders are waiting — this is the oldest; each one also has its own card.' : '' }); };
      r.edit = { l: '✏️ Open change order', f: go };
      if (r.approve) r.approve = { l: '✅ Review & approve', f: go };
      return r;
    }
    r.edit = { l: '✏️ Open change order', f: function(){ open(todoQ(o, it) || q); } };
    if (r.approve) r.approve = { l: '✅ Review & approve', f: function(){ open(todoQ(o, it) || q); } };
    if (r.open) r.open = { l: 'Open', f: function(){ open(todoQ(o, it) || q); } };
    return r;
  } catch (e) { warn(e); return r; }
}
function waitingCos(){ return cos().filter(function(c){ return live(c) && /^(pending|submitted)$/i.test(s(c.status)); }).sort(function(a, b){ return s(a.createdAt || a.date).localeCompare(s(b.createdAt || b.date)); }); }
function queueEdit(x){ return { l: '✏️ Open change order', f: function(){ fromQueue(x); } }; }

W._gcOpenCoAppr = { open: open, fromTodo: fromTodo, fromQueue: fromQueue, row: row, act: act, queueIsCo: queueIsCo, queueEdit: queueEdit, findCo: findCo, todoQ: todoQ, close: close,
  state: function(){ return Object.assign({}, STATE, { panel: !!D.getElementById('gc-oca'), co: P && P.co ? { id: s(P.co.id), status: s(P.co.status) } : null }); } };
try { console.log('[GC] 📝 Approvals "✏️ Open change order" opens the change order + its PDF (patch OPENCOAPPR) — _gcOpenCoAppr.state()'); } catch (e) {}
})(window, document);
