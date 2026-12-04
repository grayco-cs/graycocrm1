/* __GC_PATCH_W9AUTO__ — patch W9AUTO (owner 12/3: "we should have automatic w9s created with current date for requests
   from companies" · "once i click create w9 on document it should …"). GrayCo's W-9, signed and dated TODAY, wherever the
   CRM offers it — made by the server (netlify/functions/w9-dated.js) from the signed W-9 in 📁 Company documents → 🧾 Tax;
   only its date changes; kept in the private file storage, opened through a short-lived link.
     W._gcW9.open() / .download()           → today's copy (the CRM's viewer / a download), GrayCo-W-9-<YYYY-MM-DD>.pdf
     W._gcW9.file()                         → a File of it (for an e-mail the CRM builds)
     W._gcW9.sendForm(host, ctx)            → an inline "Send GrayCo's W-9 (dated today) to …" box → a reply on ✅ Approvals
                                              (never sent from here: an admin or the office approves it)
     W._gcW9.toJob(pid)                     → 💾 the dated copy in the job's Files & Docs
     W._gcW9.makeCard(host, { pid })        → ➕ Make a document → "GrayCo's W-9 (dated today)"
   Who may open it follows the signed W-9's own setting (admins + the office by default — it carries the tax ID); anyone on
   the staff may put a reply on ✅ Approvals. No popups, no timers: the server is asked only when someone taps. */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_W9AUTO__) return; W.__GC_W9AUTO__ = true;
var FN = '/.netlify/functions/w9-dated', ST = W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function ymdLocal(){ var d = new Date(); try { var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d).forEach(function(x){ p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day; } catch (e) { return d.toISOString().slice(0, 10); } }
function nice(day){ try { return new Date(s(day || ymdLocal()) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); } catch (e) { return s(day); } }
function fileName(day){ return 'GrayCo-W-9-' + (day || ymdLocal()) + '.pdf'; }
function toast(msg, bad){
  try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.setAttribute('data-gcw9-toast', ''); t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483600;background:' + (bad ? '#b91c1c' : '#14532d') + ';color:#fff;border-radius:10px;padding:10px 16px;font:600 13px Inter,Arial,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.35);max-width:calc(100vw - 32px)';
    D.body.appendChild(t); ST.call(W, function(){ try { t.remove(); } catch (e) {} }, 5000); } catch (e) {}
}
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function api(body){
  return token().then(function(t){ return W.fetch(FN, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } if (!r.ok || !j.ok) { var er = new Error(j.error || ('The server answered ' + r.status + '.')); er.missing = !!j.missing; throw er; } return j; }); });
}
function link(){ return api({ op: 'link' }); }
function show(download){
  return link().then(function(j){
    if (download) {
      if (typeof W._gcDownloadRef === 'function') W._gcDownloadRef(j.ref, j.name);
      else { var a = D.createElement('a'); a.href = j.download || j.url; a.download = j.name; a.rel = 'noopener'; D.body.appendChild(a); a.click(); a.remove(); }
    } else if (typeof W._gcOpenRef === 'function') W._gcOpenRef(j.ref, j.name);
    else if (j.url) W.open(j.url, '_blank', 'noopener');
    toast('GrayCo’s W-9 dated ' + nice(j.day) + ' — ' + j.name);
    return j;
  }, function(e){ toast(e.message, true); throw e; });
}
function file(){
  return api({ op: 'file' }).then(function(j){
    var bin = atob(j.content), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var f; try { f = new File([u], j.name, { type: 'application/pdf' }); } catch (e) { f = new Blob([u], { type: 'application/pdf' }); f.name = j.name; }
    return f;
  });
}
function queue(o){
  return api(Object.assign({ op: 'queue' }, o || {})).then(function(j){
    toast(j.already ? (j.error || 'A reply with GrayCo’s W-9 is already waiting on ✅ Approvals.') : '✅ GrayCo’s W-9 (dated the day it goes out) is waiting on ✅ Approvals' + (j.noBase ? ' — upload the signed W-9 in 📁 Company documents → 🧾 Tax first' : '') + '.');
    try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {}
    return j;
  });
}
/* ── the inline "send to" box (never a popup): host given → under it; none → a small card at the bottom ── */
var CSS = '.gcw9-box{margin:8px 0;padding:10px;border:1px solid #bbf7d0;border-radius:10px;background:#f0fdf4;font:13px Inter,Arial,sans-serif;color:#14532d;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;box-sizing:border-box;max-width:100%}'
  + '.gcw9-box label{display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:700;color:#166534;flex:1;min-width:200px}.gcw9-box input{box-sizing:border-box;width:100%;min-height:36px;padding:7px 9px;border:1px solid #86efac;border-radius:8px;font:14px Inter,Arial,sans-serif}'
  + '.gcw9-box button,.gcw9-b{min-height:36px;border:none;border-radius:8px;padding:7px 12px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;background:#166534;color:#fff}.gcw9-box button.g,.gcw9-b.g{background:#e2e8f0;color:#14532d}'
  + '.gcw9-box .m{flex-basis:100%;font-size:11.5px;color:#3f6212}.gcw9-float{position:fixed;right:12px;bottom:12px;z-index:2147483500;width:min(420px,calc(100vw - 24px));box-shadow:0 10px 30px rgba(0,0,0,.25)}'
  + '#gc-cl .acts .gcw9-b{background:#166534;color:#fff}#gc-cl .acts .gcw9-b.g{background:#e2e8f0;color:#14532d}'
  + '.gcw9-card{margin-top:8px;padding:10px;border:1px solid #bbf7d0;border-radius:10px;background:#f0fdf4;font:13px Inter,Arial,sans-serif;color:#14532d}.gcw9-card .r{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}';
function css(){ if (D.getElementById('gcw9-css')) return; var st = D.createElement('style'); st.id = 'gcw9-css'; st.textContent = CSS; D.head.appendChild(st); }
function ctxAttrs(o){ o = o || {}; return ['to', 'company', 'contact', 'pid', 'jobName', 'leadId', 'customerId'].map(function(k){ return o[k] ? ' data-' + k.toLowerCase() + '="' + esc(o[k]) + '"' : ''; }).join(''); }
function ctxOf(el){ var o = {}; ['to', 'company', 'contact', 'pid', 'jobName', 'leadId', 'customerId'].forEach(function(k){ var v = el && el.getAttribute('data-' + k.toLowerCase()); if (v) o[k] = v; }); return o; }
function sendForm(host, o){
  css(); o = o || {};
  var old = (host && host.parentNode ? host.parentNode : D).querySelector('[data-gcw9-form]'); if (old) { old.remove(); if (host) return null; }
  var box = D.createElement('div'); box.className = 'gcw9-box' + (host ? '' : ' gcw9-float'); box.setAttribute('data-gcw9-form', ''); box.setAttribute('data-gc-keep', '1');
  box.innerHTML = '<label>Send GrayCo’s W-9 (dated today) to<input type="email" data-gcw9-to autocomplete="email" placeholder="name@company.com" value="' + esc(o.to || '') + '"></label>'
    + '<button type="button" data-gcw9-go>Put on ✅ Approvals</button><button type="button" class="g" data-gcw9-x>Cancel</button>'
    + '<div class="m" data-gcw9-msg>' + esc(o.company ? 'For ' + o.company + '. ' : '') + 'It goes out only after an admin or the office approves it, with the W-9 dated the day it is sent.</div>';
  if (host && host.parentNode) host.parentNode.insertBefore(box, host.nextSibling); else D.body.appendChild(box);
  var inp = box.querySelector('[data-gcw9-to]'), msg = box.querySelector('[data-gcw9-msg]'), go = box.querySelector('[data-gcw9-go]');
  box.querySelector('[data-gcw9-x]').onclick = function(){ box.remove(); };
  go.onclick = function(){
    var to = s(inp.value);
    if (!okEmail(to)) { msg.textContent = 'Type the e-mail address of the company that asked.'; inp.focus(); return; }
    go.disabled = true; go.textContent = 'Putting it on ✅ Approvals…';
    queue(Object.assign({}, o, { to: to })).then(function(j){ msg.textContent = j.already ? (j.error || 'Already waiting on ✅ Approvals.') : '✅ Waiting on ✅ Approvals.'; go.textContent = 'Done'; ST.call(W, function(){ try { box.remove(); } catch (e) {} }, 2500); },
      function(e){ go.disabled = false; go.textContent = 'Put on ✅ Approvals'; msg.textContent = e.message; });
  };
  try { if (!o.to) inp.focus(); } catch (e) {}
  return box;
}
/* ── 💾 to the job's Files & Docs (the reference to the private copy; nothing public) ── */
function sb(k){ try { return Promise.resolve(W._ehSb ? W._ehSb(k) : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }); } catch (e) { return Promise.resolve(null); } }
function put(k, v){ try { var f = W._supaUpsertNow || W._supaUpsert; return Promise.resolve(f ? f(k, v) : null); } catch (e) { return Promise.resolve(null); } }
function job(pid){ return (((W._crm || {}).projects) || []).filter(function(x){ return x && String(x.id) === String(pid); })[0] || null; }
function me(){ try { return JSON.parse(localStorage.getItem('grayco_user') || '{}') || {}; } catch (e) { return {}; } }
function toJob(pid){
  if (!pid) { toast('Pick the job first.', true); return Promise.resolve(null); }
  return link().then(function(j){
    return sb('projectDocs').then(function(list){
      if (list != null && !Array.isArray(list)) { toast('Could not read the job files list — nothing was changed. Try again.', true); return null; }
      var ds = Array.isArray(list) ? list.slice() : [], seen = {}; ds.forEach(function(x){ if (x && x.id) seen[x.id] = 1; });
      try { (((W._crm || {}).projectDocs) || []).forEach(function(x){ if (x && x.id && !seen[x.id]) { ds.push(x); seen[x.id] = 1; } }); } catch (e) {}
      if (ds.some(function(x){ return x && String(x.pid) === String(pid) && x.data === j.ref; })) { toast('Today’s W-9 is already in this job’s Files & Docs.'); return null; }
      var doc = { id: 'DOC' + Date.now().toString(36) + Math.floor(Math.random() * 999).toString(36), pid: String(pid), cat: 'Other', name: j.name, type: 'application/pdf', data: j.ref,
        uploaded: ymdLocal(), by: s(me().name) || 'Office', confirmed: false, fromTemplate: 'gcb_grayco_w9', w9Dated: j.day };
      ds.push(doc);
      try { if (W._gcApplySync) W._gcApplySync('projectDocs', ds); } catch (e) {}
      return put('projectDocs', ds).then(function(){ try { if (W._crm) W._crm.projectDocs = ds; } catch (e) {} var p = job(pid); toast('✓ Saved ' + j.name + ' to ' + (p ? p.name : 'the job') + ' → Files & Docs'); return doc; });
    });
  }, function(e){ toast(e.message, true); return null; });
}
function jobCtx(pid){
  var p = job(pid) || {};
  return { pid: s(pid), jobName: s(p.name), to: s(p.gcEmail || p.clientEmail || p.customerEmail || p.email), company: s(p.gc || p.client || p.customer), contact: s(p.gcContact || p.client) };
}
/* ── the buttons the CRM's screens draw ── */
function buttons(o, opts){
  opts = opts || {}; css();
  return (opts.noOpen ? '' : '<button type="button" class="gcw9-b" data-gcw9="open"' + ctxAttrs(o) + '>📄 GrayCo W-9 dated today</button><button type="button" class="gcw9-b g" data-gcw9="dl"' + ctxAttrs(o) + '>⬇ Download</button>')
    + (opts.job && o && o.pid ? '<button type="button" class="gcw9-b g" data-gcw9="job"' + ctxAttrs(o) + '>💾 Save to this job</button>' : '')
    + '<button type="button" class="gcw9-b g" data-gcw9="send"' + ctxAttrs(o) + '>✉ Send GrayCo W-9 (dated today)</button>';
}
function rowButtons(has){ css(); return has ? buttons({}) : ''; }
function leadButton(l, c){ css(); return '<button type="button" class="b" data-gcw9="send"' + ctxAttrs({ to: c && c.email, company: s(l && (l.company || l.gc || l.title || l.name)), contact: s(c && c.name), leadId: s(l && l.id) }) + '>📄 Send GrayCo W-9 (dated today)</button>'; }
function makeCard(host, o){
  css(); if (!host) return null; o = o || {};
  var c = jobCtx(o.pid);
  host.innerHTML = '<div class="gcw9-card" data-gcw9-card><b>GrayCo’s W-9 — signed, dated ' + esc(nice()) + '</b><div style="font-size:12px;margin-top:3px">Made from the signed W-9 in 📁 Company documents → 🧾 Tax; only the date is today’s. File: ' + esc(fileName()) + '</div>'
    + '<div class="r">' + buttons(c, { job: true }) + '</div></div>';
  return host.firstChild;
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcw9]') : null; if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-gcw9'), o = ctxOf(b);
  if (a === 'open' || a === 'dl') { b.disabled = true; show(a === 'dl').then(function(){ b.disabled = false; }, function(){ b.disabled = false; }); return; }
  if (a === 'job') { b.disabled = true; toJob(o.pid).then(function(){ b.disabled = false; }); return; }
  if (a === 'send') { sendForm(b.parentNode || b, o); return; }
}, true);

W._gcW9 = { open: function(){ return show(false); }, download: function(){ return show(true); }, file: file, queue: queue, sendForm: sendForm, toJob: toJob, makeCard: makeCard,
  sendForJob: function(pid){ return sendForm(null, jobCtx(pid)); }, rowButtons: rowButtons, leadButton: leadButton, buttons: buttons, status: function(){ return api({ op: 'status' }); },
  fileName: fileName, TPL: 'gcb_grayco_w9' };
try { console.log('[GC] 📄 GrayCo W-9 dated today (patch W9AUTO): _gcW9.open()'); } catch (e) {}
})();
