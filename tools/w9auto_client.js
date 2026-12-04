/* __GC_PATCH_W9AUTO__ — patch W9AUTO (owner 12/3: "we should have automatic w9s created with current date for requests
   from companies" · "once i click create w9 on document it should …"), changed by patch OWNERDEC (owner 12/4: "w9 should be
   filled out when I request, I want it empty"). GrayCo's W-9, FILLED IN BY THE CRM from the company settings on the blank IRS
   form and dated TODAY, wherever the CRM offers it — made by the server (netlify/functions/w9-dated.js); nothing to upload;
   kept in the private file storage, opened through a short-lived link. The tax ID shows masked to the last 4 only.
     W._gcW9.open() / .download()           → today's copy (the CRM's viewer / a download), GrayCo-W-9-<YYYY-MM-DD>.pdf
     W._gcW9.file()                         → a File of it (for an e-mail the CRM builds)
     W._gcW9.sendForm(host, ctx)            → an inline "Send GrayCo's W-9 (dated today) to …" box → a reply on ✅ Approvals
                                              (never sent from here: an admin or the office approves it)
     W._gcW9.toJob(pid)                     → 💾 the filled copy in the job's Files & Docs
     W._gcW9.makeCard(host, { pid })        → ➕ Make a document → "GrayCo's W-9 (dated today)" (+ the details it still needs)
     W._gcW9.details(host)                  → the inline W-9 details box (admin / office): what the CRM fills in, and the one
                                              or two things it cannot find (the TIN, the tax classification) — typed once
   The signature line stays blank unless the CRM has a saved GrayCo signature (it has none today): the card says
   "✍️ unsigned — sign before sending". Who may open it: admins + the office (it carries the tax ID); anyone on the staff may
   put a reply on ✅ Approvals. No popups, no timers: the server is asked only when someone taps or a card opens. */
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
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } if (!r.ok || !j.ok) { var er = new Error(j.error || ('The server answered ' + r.status + '.')); er.missing = j.missing || false; throw er; } return j; }); });
}
function link(){ return api({ op: 'link' }); }
function show(download, near){
  return link().then(function(j){
    if (download) {
      if (typeof W._gcDownloadRef === 'function') W._gcDownloadRef(j.ref, j.name);
      else { var a = D.createElement('a'); a.href = j.download || j.url; a.download = j.name; a.rel = 'noopener'; D.body.appendChild(a); a.click(); a.remove(); }
    } else if (typeof W._gcOpenRef === 'function') W._gcOpenRef(j.ref, j.name);
    else if (j.url) W.open(j.url, '_blank', 'noopener');
    toast('GrayCo’s W-9 dated ' + nice(j.day) + ' — ' + j.name + (j.signed ? '' : ' (✍️ unsigned — sign before sending)'));
    return j;
  }, function(e){ if (e.missing && near) details(near); else toast(e.message, true); throw e; });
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
    toast(j.already ? (j.error || 'A reply with GrayCo’s W-9 is already waiting on ✅ Approvals.') : '✅ GrayCo’s W-9 (dated the day it goes out) is waiting on ✅ Approvals' + (j.noBase ? ' — an admin or the office enters GrayCo’s W-9 details first' : '') + (j.unsigned ? ' — ✍️ unsigned, sign before sending' : '') + '.');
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
/* ── the W-9 details (admin / office, inline — never a popup). The TIN is never shown: masked to the last 4 ── */
var CSS2 = '.gcw9-det{margin:8px 0;padding:10px;border:1px solid #bbf7d0;border-radius:10px;background:#fff;font:13px Inter,Arial,sans-serif;color:#14532d;box-sizing:border-box;max-width:100%}'
  + '.gcw9-det table{border-collapse:collapse;width:100%}.gcw9-det td{padding:4px 6px;border-bottom:1px solid #f1f5f9;font-size:12.5px;vertical-align:top}.gcw9-det td:first-child{color:#64748b;width:40%}'
  + '.gcw9-det .need{color:#b45309;font-weight:700}.gcw9-det .f{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:8px}.gcw9-det label{display:flex;flex-direction:column;gap:3px;font-size:11px;font-weight:700;flex:1;min-width:180px}'
  + '.gcw9-det input,.gcw9-det select{box-sizing:border-box;width:100%;min-height:36px;padding:7px 9px;border:1px solid #86efac;border-radius:8px;font:14px Inter,Arial,sans-serif}'
  + '.gcw9-det button{min-height:36px;border:none;border-radius:8px;padding:7px 12px;font:700 12.5px Inter,Arial,sans-serif;cursor:pointer;background:#166534;color:#fff}.gcw9-det button.g{background:#e2e8f0;color:#14532d}'
  + '.gcw9-uns{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:11.5px;font-weight:800}';
function css2(){ css(); if (D.getElementById('gcw9-css2')) return; var st = D.createElement('style'); st.id = 'gcw9-css2'; st.textContent = CSS2; D.head.appendChild(st); }
var WHAT = { tin: 'the tax ID (EIN)', entity: 'the federal tax classification', address: 'the company address (⚙ Admin → 🏢 Company address)' };
function details(host){
  css2(); if (!host) return null;
  var box = host.hasAttribute && host.hasAttribute('data-gcw9-det') ? host : null;
  if (!box) { var old = (host.parentNode || D).querySelector('[data-gcw9-det]'); if (old) old.remove(); box = D.createElement('div'); box.className = 'gcw9-det'; box.setAttribute('data-gcw9-det', ''); box.setAttribute('data-gc-keep', '1'); if (host.parentNode) host.parentNode.insertBefore(box, host.nextSibling); else D.body.appendChild(box); }
  box.innerHTML = 'Checking GrayCo’s W-9 details…';
  api({ op: 'status' }).then(function(st){
    var i = st.info || {}, miss = (st.missing || []);
    var row = function(k, v, need){ return '<tr><td>' + esc(k) + '</td><td>' + (need ? '<span class="need">missing</span>' : esc(v || '—')) + '</td></tr>'; };
    var h = '<b>GrayCo’s W-9 — filled in by the CRM</b><div style="font-size:12px;margin:2px 0 6px">From the blank IRS form and the company settings, dated the day it goes out. Nothing to upload.</div>';
    if (st.canEdit) h += '<table>' + row('Line 1 — name', i.legalName) + row('Line 2 — business name', i.businessName || '(same as line 1)') + row('Tax classification', i.entityLabel, miss.indexOf('entity') >= 0)
      + row('Address', [i.street, i.csz].filter(Boolean).join(', '), miss.indexOf('address') >= 0)
      + row('Tax ID', i.tinMasked ? i.tinMasked + (i.tinFrom === 'proposals' ? ' (the number on GrayCo’s proposals)' : i.tinFrom === 'payroll' ? ' (payroll settings)' : ' (entered by staff)') : '', miss.indexOf('tin') >= 0)
      + row('Signature', '') .replace('<td>—</td>', '<td><span class="gcw9-uns">✍️ ' + esc(st.unsigned || 'unsigned — sign before sending') + '</span></td>') + '</table>';
    else h += '<span class="gcw9-uns">✍️ ' + esc(st.unsigned || 'unsigned — sign before sending') + '</span>';
    if (miss.length && !st.canEdit) h += '<div class="need" style="margin-top:6px">GrayCo’s W-9 still needs ' + esc(miss.map(function(k){ return WHAT[k] || k; }).join(' and ')) + ' — an admin or the office enters it once.</div>';
    if (st.canEdit && (miss.indexOf('tin') >= 0 || miss.indexOf('entity') >= 0)) {
      h += '<div class="f">' + (miss.indexOf('tin') >= 0 ? '<label>GrayCo’s tax ID (EIN)<input type="text" inputmode="numeric" autocomplete="off" data-gcw9-tin placeholder="12-3456789" maxlength="11"></label>' : '')
        + (miss.indexOf('entity') >= 0 ? '<label>Federal tax classification<select data-gcw9-ent><option value="">Pick one…</option>' + Object.keys(st.entities || {}).map(function(k){ return '<option value="' + esc(k) + '">' + esc(st.entities[k]) + '</option>'; }).join('') + '</select></label>' : '')
        + '<button type="button" data-gcw9-save>Save once</button></div><div class="m" data-gcw9-dm style="font-size:11.5px;margin-top:4px">Kept on the server only; the CRM shows the last 4 digits.</div>';
    }
    h += '<div class="f"><button type="button" class="g" data-gcw9-close>Close</button></div>';
    box.innerHTML = h;
    var sv = box.querySelector('[data-gcw9-save]'), dm = box.querySelector('[data-gcw9-dm]');
    box.querySelector('[data-gcw9-close]').onclick = function(){ box.remove(); };
    if (sv) sv.onclick = function(){
      var t = box.querySelector('[data-gcw9-tin]'), en = box.querySelector('[data-gcw9-ent]'), set = {};
      if (t) { var d = s(t.value).replace(/\D/g, ''); if (d.length !== 9) { dm.textContent = 'A tax ID has 9 digits.'; t.focus(); return; } set.tin = d; }
      if (en) { if (!en.value) { dm.textContent = 'Pick the federal tax classification.'; en.focus(); return; } set.entity = en.value; }
      sv.disabled = true; sv.textContent = 'Saving…';
      api({ op: 'info', set: set }).then(function(){ if (t) t.value = ''; details(box); toast('✓ GrayCo’s W-9 details saved'); }, function(e){ sv.disabled = false; sv.textContent = 'Save once'; dm.textContent = e.message; if (t) t.value = ''; });
    };
  }, function(e){ box.innerHTML = '<span class="need">' + esc(e.message) + '</span>'; });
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
function rowButtons(){ css(); return buttons({}) + '<button type="button" class="gcw9-b g" data-gcw9="details">📝 W-9 details</button>'; }   /* OWNERDEC: nothing to upload — always offered */
function adminCard(){ css(); return '<div style="font-size:12px;color:#334155;margin:2px 0 6px">The CRM fills in the blank IRS form from the company settings and dates it the day it goes out — nothing to upload.</div>' + buttons({}) + '<button type="button" class="gcw9-b g" data-gcw9="details">📝 W-9 details</button>'; }
function leadButton(l, c){ css(); return '<button type="button" class="b" data-gcw9="send"' + ctxAttrs({ to: c && c.email, company: s(l && (l.company || l.gc || l.title || l.name)), contact: s(c && c.name), leadId: s(l && l.id) }) + '>📄 Send GrayCo W-9 (dated today)</button>'; }
function makeCard(host, o){
  css(); if (!host) return null; o = o || {};
  var c = jobCtx(o.pid);
  host.innerHTML = '<div class="gcw9-card" data-gcw9-card><b>GrayCo’s W-9 — filled in, dated ' + esc(nice()) + '</b><div style="font-size:12px;margin-top:3px">The CRM fills in the blank IRS form from the company settings. File: ' + esc(fileName()) + '</div>'
    + '<span class="gcw9-uns" data-gcw9-unsigned>✍️ unsigned — sign before sending</span>'
    + '<div class="r">' + buttons(c, { job: true }) + '</div><div data-gcw9-need></div></div>';
  css2();
  var card = host.firstChild, need = card.querySelector('[data-gcw9-need]');
  api({ op: 'status' }).then(function(st){ if (st.missing && st.missing.length) details(need); else if (st.signed) { var u = card.querySelector('[data-gcw9-unsigned]'); if (u) u.remove(); } }, function(){});   /* asked once, when the card opens */
  return card;
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gcw9]') : null; if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var a = b.getAttribute('data-gcw9'), o = ctxOf(b);
  if (a === 'details') { details(b.parentNode || b); return; }
  if (a === 'open' || a === 'dl') { b.disabled = true; show(a === 'dl', b.parentNode || b).then(function(){ b.disabled = false; }, function(){ b.disabled = false; }); return; }
  if (a === 'job') { b.disabled = true; toJob(o.pid).then(function(){ b.disabled = false; }); return; }
  if (a === 'send') { sendForm(b.parentNode || b, o); return; }
}, true);

W._gcW9 = { open: function(){ return show(false); }, download: function(){ return show(true); }, file: file, queue: queue, sendForm: sendForm, toJob: toJob, makeCard: makeCard,
  sendForJob: function(pid){ return sendForm(null, jobCtx(pid)); }, rowButtons: rowButtons, adminCard: adminCard, details: details, leadButton: leadButton, buttons: buttons, status: function(){ return api({ op: 'status' }); },
  fileName: fileName, TPL: 'gcb_grayco_w9' };
try { console.log('[GC] 📄 GrayCo W-9 filled in + dated today (patch W9AUTO + OWNERDEC): _gcW9.open()'); } catch (e) {}
})();
