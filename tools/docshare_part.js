/* ═══════════════════════════════════════════════════════════════════════════
   patch DOCSHARE (owner 12/11): "when i post documents in projects click if visible on portal, email, or just in crm" — and: "email means
   I email or text them, most will be on portal".
   Every place staff post files to a job (the 📦 Import files dialog — also what the job's Files & Docs "📎 Upload Files" opens now —
   and 📄 Post job files) offers the same three choices per file, plus a "Set all files" control:
     🔒 CRM only — the job's files, never a portal (the only choice for what the rules block: sub money paperwork, payroll that is not
        certified payroll, résumés, a folder that says "not for any portal" / a README / "Sub Portal", a sub's own paper);
     👁 Show on portal — as before (the default for every file the rules allow);
     📣 Portal + let the customer know — on the portal AND, for each job of the batch, ONE message (✉️ E-mail and / or 📱 Text) listing
        all its files with the portal link. It is queued by the portal function (action share-notice) as the same ✅ Approvals card as
        the "New in your GrayCo portal" e-mail — nothing goes out until it is approved there, with that path's rules. Never the default.
   The batch control remembers the last choice per person (localStorage; 📣 comes back as 👁 — never a message by default).
   Files & Docs: "Who sees this job's documents" — a 🔒 / 👁 / 📣 chip on each file, and CRM only ↔ portal can be changed later.
   Who: admins, the office and PMs (by role — the server checks again). No timers: painted from the import dialog's existing watch.
   Console: _gcDocShare.block(o), .contact(pid), .state()
   =========================================================================== */
(function(W){
'use strict';
if (W.__GC_DOCSHARE__) return; W.__GC_DOCSHARE__ = true;
var D = document, LS_ALL = 'gc_docshare_all', LS_HOW = 'gc_docshare_how';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function proj(pid){ return arr(crm().projects).filter(function(p){ return String(p.id) === String(pid); })[0] || null; }
function nowIso(){ return new Date().toISOString(); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meU(){ var e = myEmail(); return arr(crm().users).filter(function(u){ return e && low(u.email) === e; })[0] || null; }
function me(){ try { var u = W._gcMeUser && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} var m = meU(); return s(m && m.name) || myEmail(); }

/* ── who: admins, the office and PMs (an APM counts) — never the Marketing Manager, crews or field-only roles ── */
function canUse(){
  if (!myEmail()) return false;
  try { if (W.__GC_AUTH__ && W.__GC_AUTH__.marketing && W.__GC_AUTH__.marketing()) return false; } catch (e) {}
  var st = null; try { st = W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) {}
  var r = ''; try { r = s(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) {}
  var u = meU() || {};
  if (st && st.admin && st.viewAs) r = s(st.viewAs);
  else { try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} }
  var t = low(r + ' ' + (st && st.viewAs ? '' : s(u.role)));
  if (/marketing|crew|field|labor|helper|viewer|read.?only/.test(t) && !/admin|office/.test(t)) return false;
  return /admin|office|owner/.test(t) || low(u.payType) === 'owner' || /project manager|^pm\b|\bpm$|\bapm\b|assistant\s*(pm|project)/.test(t);
}

/* ── the rules: what may never be shown to a customer (the reason, or '') ── */
var RESUME = /\br[eé]sum[eé]s?\b(?!\s+(?:work|date|of work))|curriculum\s+vitae|\bcv\b/;
var FOLD_NEVER = /\b(?:do\s*n[o']?t|don'?t|never)\s+(?:show|share|post|put)\b.*\bportals?\b|\bnot\s+(?:for|in|on)\s+(?:any\s+|the\s+)?(?:\w+\s+)?portals?\b|\bno\s+portals?\b|\binternal\s+only\b/;
function norm(t){ return low(t).replace(/[_]+/g, ' ').replace(/\s+/g, ' '); }
function block(o){
  o = o || {};
  if (o.portalRule === 'never') return 'The folder says it is not for any portal';
  if (o.portalRule === 'readme') return 'A README / index note — never in a portal';
  if (o.portalRule === 'subs') return 'The folder says Sub Portal — the job’s subs see it, never the customer';
  var segs = s(o.path).split('/'); segs.pop();
  if (segs.some(function(x){ return FOLD_NEVER.test(norm(x)); })) return 'The folder says it is not for any portal';
  var k = '', C0 = W.GCDocSuper; try { k = C0 ? C0.custNever({ name: o.name, zipPath: o.path, cat: o.cat, subMoney: o.subMoney, scopeFor: o.scopeFor }, { subs: C0.subNameList ? C0.subNameList(W._crm || {}) : [] }) : ''; } catch (e) {}   /* patch SCOPERULE: + the sub names */
  if (k === 'subscope' && !o.subMoney) return 'A sub’s scope (names the sub) — the sub portal only, never the customer';
  if (o.subMoney || k === 'submoney') return 'Sub money paperwork — never shown to customers';
  if (k === 'payroll') return 'Payroll / tax paperwork — never shown to customers';
  if (RESUME.test(norm(s(o.name) + ' ' + s(o.path)))) return 'A résumé — staff paperwork, never shown to customers';
  if (o.sub) return s(o.sub);
  return '';
}

/* ── the customer's e-mail / cell (the job's own, then its customer record — the server's contactOf) ── */
var EMRX = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i;
function ph10(v){ var d = s(v).replace(/\D/g, ''); var x = d.length === 11 && d[0] === '1' ? d.slice(1) : d; return /^[2-9]\d{9}$/.test(x) ? x : ''; }
function custRec(p){ var n = low(p.client || p.customer || p.clientName); return arr(crm().customers).filter(function(c){ return c.deleted !== true && ((s(c.id) && s(c.id) === s(p.customerId)) || (n && low(c.name || c.company) === n)); })[0] || {}; }
function contact(pid){
  var p = proj(pid); if (!p) return { email: '', cell: '' };
  var c = custRec(p);
  return { email: [p.clientEmail, p.customerEmail, p.email, c.email].map(s).filter(function(x){ return EMRX.test(x); })[0] || '',
    cell: [p.clientPhone, p.customerPhone, p.phone, c.phone, c.mobile, c.cell].map(ph10).filter(Boolean)[0] || '' };
}
function tellWhy(pid){ if (!pid || /^__/.test(String(pid))) return 'pick the job first'; var c = contact(pid); return c.email || c.cell ? '' : 'no e-mail or cell on file'; }

/* ── remembered: the batch choice (📣 comes back as 👁) and how the customer is told ── */
function lastAll(){ var v = ''; try { v = s(localStorage.getItem(LS_ALL)); } catch (e) {} return v === 'tell' ? 'portal' : (v === 'crm' || v === 'portal' ? v : ''); }
function remember(v){ try { localStorage.setItem(LS_ALL, v); } catch (e) {} }
function lastHow(){ var h = null; try { h = JSON.parse(localStorage.getItem(LS_HOW) || 'null'); } catch (e) {} return h && typeof h === 'object' ? { email: h.email !== false, text: h.text === true } : { email: true, text: false }; }
function rememberHow(h){ try { localStorage.setItem(LS_HOW, JSON.stringify({ email: !!h.email, text: !!h.text })); } catch (e) {} }
/* the picks that apply to one job (what is on file) */
function howFor(pid, h){ var c = contact(pid); return { email: !!(h.email && c.email), text: !!(h.text && c.cell) }; }

/* ── the look (light; no pop-ups) ── */
function css(){
  if (D.getElementById('gcsh-css')) return;
  var st = D.createElement('style'); st.id = 'gcsh-css';
  st.textContent = '.gcsh-pick{display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;min-width:0}' +
    '.gcsh-o{min-height:34px;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:999px;padding:3px 10px;font:600 12.5px Inter,Arial,sans-serif;cursor:pointer;white-space:nowrap}' +
    '.gcsh-o.on[data-gcsh-v=crm],.gcsh-o.on[data-gcsh-allv=crm]{background:#f1f5f9;border-color:#64748b;color:#0f172a}' +
    '.gcsh-o.on[data-gcsh-v=portal],.gcsh-o.on[data-gcsh-allv=portal]{background:#dcfce7;border-color:#16a34a;color:#14532d}' +
    '.gcsh-o.on[data-gcsh-v=tell],.gcsh-o.on[data-gcsh-allv=tell]{background:#fef3c7;border-color:#d97706;color:#78350f}' +
    '.gcsh-o[disabled]{opacity:.45;cursor:not-allowed}.gcsh-why{display:block;flex:1 1 100%;color:#b45309;font-size:11.5px;font-weight:600}' +
    '.gcsh-all{display:flex;flex-wrap:wrap;gap:6px;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:8px 0;font:13px Inter,Arial,sans-serif;color:#1f2937}' +
    '.gcsh-all b{margin-right:4px}.gcsh-mut{color:#64748b;font-size:12px}' +
    '.gcsh-how{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:8px 10px;margin:8px 0;font:13px Inter,Arial,sans-serif;color:#1f2937;flex:1 1 100%}' +
    '.gcsh-how label{display:inline-flex;gap:6px;align-items:center;font-weight:600}.gcsh-how input{width:20px;height:20px;accent-color:#d97706}.gcsh-how label.off{opacity:.55}' +
    '.gcsh-chip{display:inline-block;border-radius:999px;padding:1px 8px;font:700 11px Inter,Arial,sans-serif;border:1px solid #cbd5e1;background:#f1f5f9;color:#334155;white-space:nowrap}' +
    '.gcsh-chip.portal{background:#dcfce7;border-color:#86efac;color:#14532d}.gcsh-chip.tell{background:#fef3c7;border-color:#fcd34d;color:#78350f}' +
    '.gcsh-tell{border:1px solid #fcd34d;background:#fffbeb;border-radius:12px;padding:10px 12px;margin:8px 0;font:13px Inter,Arial,sans-serif;color:#1f2937}.gcsh-tell ul{margin:4px 0 6px 18px;padding:0}' +
    '.gcsh-btn{min-height:40px;border:1px solid #d97706;background:#f59e0b;color:#1f2937;border-radius:10px;padding:0 14px;font:700 13.5px Inter,Arial,sans-serif;cursor:pointer}.gcsh-btn[disabled]{opacity:.5;cursor:default}' +
    '.gcsh-btn.w{background:#fff;border-color:#cbd5e1;color:#1f2937}' +
    '#gcsh-docs{margin:0 0 10px;font:13px Inter,Arial,sans-serif;color:#1f2937;border:1px solid #e2e8f0;border-radius:12px;background:#fff;padding:8px 10px}' +
    '#gcsh-docs .hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#gcsh-docs .hd b{flex:1 1 220px}' +
    '#gcsh-docs .dr{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;padding:6px 0;border-top:1px solid #eef2f7}#gcsh-docs .dn{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}' +
    '@media(max-width:560px){.gcsh-o{flex:1 1 auto}.gcsh-pick{width:100%}}';
  D.head.appendChild(st);
}

var CH = [{ v: 'crm', ic: '🔒', l: 'CRM only' }, { v: 'portal', ic: '👁', l: 'Show on portal' }, { v: 'tell', ic: '📣', l: 'Portal + let the customer know' }];
/* one file's three choices; why = blocked (only 🔒), tw = why 📣 cannot be picked */
function pickHtml(id, val, why, tw, quiet){
  css();
  return '<span class="gcsh-pick" role="radiogroup" aria-label="Who sees this file" data-gcsh-pick="' + esc(id) + '" data-gcsh-cur="' + esc(val) + '">' + CH.map(function(c){
    var dis = c.v !== 'crm' && (why || (c.v === 'tell' && tw));
    return '<button type="button" class="gcsh-o' + (val === c.v ? ' on' : '') + '" data-gcsh-v="' + c.v + '" role="radio" aria-checked="' + (val === c.v) + '"' + (dis ? ' disabled title="' + esc(why || ('📣 ' + tw)) + '"' : '') + '>' + c.ic + ' ' + c.l + '</button>';
  }).join('') + (why && !quiet ? '<span class="gcsh-why" data-gcsh-why>🔒 ' + esc(why) + '</span>' : why ? '' : tw && val !== 'crm' ? '<span class="gcsh-why" data-gcsh-tellwhy style="color:#64748b">📣 not possible: ' + esc(tw) + '</span>' : '') + '</span>';
}
function allHtml(val, hint){
  css();
  return '<div class="gcsh-all" data-gcsh-all><b>Set all files:</b>' + CH.map(function(c){ return '<button type="button" class="gcsh-o' + (val === c.v ? ' on' : '') + '" data-gcsh-allv="' + c.v + '" aria-pressed="' + (val === c.v) + '">' + c.ic + ' ' + c.l + '</button>'; }).join('') +
    '<span class="gcsh-mut" style="flex:1 1 100%">' + esc(hint || '👁 puts it on the portal — nobody is e-mailed. 📣 also sends the customer ONE message when you tap Send. Files the rules block stay 🔒 CRM only.') + '</span></div>';
}
/* ✉️ / 📱 for the jobs being told (one job: what is not on file is off, with the reason) */
function howHtml(h, pids){
  css();
  var one = pids.length === 1 ? contact(pids[0]) : null, noE = one && !one.email, noT = one && !one.cell;
  return '<div class="gcsh-how" data-gcsh-how><b>📣 Let the customer know by:</b>' +
    '<label' + (noE ? ' class="off"' : '') + '><input type="checkbox" data-gcsh-hw="email"' + (h.email && !noE ? ' checked' : '') + (noE ? ' disabled' : '') + '>✉️ E-mail' + (noE ? ' <span class="gcsh-mut">(no e-mail on file)</span>' : '') + '</label>' +
    '<label' + (noT ? ' class="off"' : '') + '><input type="checkbox" data-gcsh-hw="text"' + (h.text && !noT ? ' checked' : '') + (noT ? ' disabled' : '') + '>📱 Text' + (noT ? ' <span class="gcsh-mut">(no cell on file)</span>' : '') + '</label>' +
    '<span class="gcsh-mut" style="flex:1 1 100%">One message ' + (pids.length > 1 ? 'per job (' + pids.length + ' jobs; each uses what is on file)' : 'to the customer') + ' listing the files, with the portal link. It goes to the customer when you tap Send (after hours: in the morning).</span></div>';
}
function howDefault(pids){ var h = lastHow(); if (pids.length === 1) { var c = contact(pids[0]); if (h.email && !c.email) { h.email = false; if (c.cell) h.text = true; } if (h.text && !c.cell) h.text = false; } return h; }
function readHow(root, h){ Array.prototype.forEach.call(root.querySelectorAll('[data-gcsh-hw]'), function(cb){ if (!cb.disabled) h[cb.getAttribute('data-gcsh-hw')] = cb.checked; }); return h; }

/* ── the message: ONE ✅ Approvals card per job (the portal function's share-notice) ── */
function notify(pid, files, how, key){
  return W.fetch('/.netlify/functions/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'share-notice', projectId: String(pid), files: files.map(function(f){ return { id: s(f.id), name: s(f.name) }; }), email: !!how.email, text: !!how.text, batch: s(key) }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; j.__s = r.status; return j; }); }, function(){ return { ok: false, error: 'No connection — nothing was queued.' }; });
}
function sayResult(pid, r, n){
  var p = proj(pid), job = p ? s(p.name) : 'the job';
  if (r && r.ok) return '📣 ' + job + ': one ' + (r.via === 'email+text' ? 'e-mail + text' : r.via === 'text' ? 'text' : 'e-mail') + ' listing ' + (r.count || n) + ' file' + ((r.count || n) === 1 ? '' : 's') + (r.state === 'sent' ? ' was sent to the customer.' : ' is in ✅ Approvals — not sent yet.') /* patch DOCWORDS */ + (r.left ? ' (' + r.left + ' could not be listed: not on the portal.)' : '');
  return '📣 ' + job + ': the customer was not told — ' + s((r && r.error) || 'try again') + ' The files are on the portal.';
}

/* ── a file's chip (Files & Docs, the post cards) ── */
function shareOf(d){ return d && d.portalShare === true ? (d.docShare === 'tell' ? 'tell' : 'portal') : 'crm'; }
function chip(d){ var v = shareOf(d); css(); return '<span class="gcsh-chip ' + v + '" data-gcsh-chip="' + v + '" title="' + (v === 'tell' ? 'On the portal — a message to the customer was made' : v === 'portal' ? 'On the customer portal' : 'CRM only — never on a portal') + '">' + (v === 'tell' ? '📣 Portal + told' : v === 'portal' ? '👁 Portal' : '🔒 CRM only') + '</span>'; }
function docBlock(d){ return block({ name: d.name, path: d.zipPath, cat: d.cat, portalRule: d.portalRule, subMoney: d.subMoney, sub: (s(d.subOnly) || d.hideFromCustomer === true) ? 'A sub’s paper — it stays off the customer’s portal' : '' }); }
function setDoc(id, fn){ var P = W._gcPostDoc; return P && P._setDoc ? Promise.resolve(P._setDoc(id, fn)) : Promise.reject(new Error('the documents are not loaded yet')); }
function setShare(id, on){
  var at = nowIso(), by = me();
  return setDoc(id, function(q){
    q.portalShare = !!on; q.docShare = on ? 'portal' : 'crm'; q.docShareAt = at; q.docShareBy = by; q.portalHand = true;
    if (on) { q.portalLive = true; q.portalLiveAt = at; q.portalLiveBy = by; q.portalNever = false; q.internal = false; }
    else q.portalLive = false;
  });
}

/* ── 📄 Post job files: the batch control, each card's chip, and the 📣 message for the files posted with it ── */
var GP = { all: '', pending: {}, how: null }, WHY = {};
function gcpdBar(sh){
  if (!sh || !sh.body || !canUse()) return;
  css(); GP = { all: lastAll(), pending: {}, how: null };
  var box = D.createElement('div'); box.setAttribute('data-gcsh-gcpd', '');
  var paint = function(){ box.innerHTML = allHtml(GP.all, GP.all ? 'Files the rules block (sub money, payroll, résumés, a sub’s own paper) stay 🔒 CRM only.' : 'Not set: each file as it reads — customer papers 👁 on the portal, everything else 🔒 CRM only.') + '<div data-gcsh-pending></div>'; paintPending(); };
  box.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-gcsh-allv]'); if (b) { var v = b.getAttribute('data-gcsh-allv'); GP.all = GP.all === v ? '' : v; remember(GP.all); paint(); return; }
    var sd = e.target.closest && e.target.closest('[data-gcsh-send]'); if (sd) sendPending(sd.getAttribute('data-gcsh-send'), sd);
  });
  box.addEventListener('change', function(e){ if (e.target.matches && e.target.matches('[data-gcsh-hw]')) { GP.how = readHow(box, GP.how || lastHow()); rememberHow(GP.how); } });
  paint();
  var ch = sh.body.querySelector('[data-gcdu-chooser]'), ctx = sh.body.querySelector('[data-gcpd-ctx]'), at = ch || ctx;
  if (at && at.nextSibling) sh.body.insertBefore(box, at.nextSibling); else sh.body.insertBefore(box, sh.body.firstChild);
}
function pendHost(){ return D.querySelector('#gcpd-sheet [data-gcsh-pending]'); }
function paintPending(){
  var host = pendHost(); if (!host) return;
  var pids = Object.keys(GP.pending).filter(function(k){ return GP.pending[k].files.length && !GP.pending[k].sent; });
  host.innerHTML = Object.keys(GP.pending).map(function(pid){
    var g = GP.pending[pid], p = proj(pid); if (!g.files.length && !g.sent) return '';
    if (g.sent) return '<div class="gcsh-tell" data-gcsh-told="' + esc(pid) + '">' + esc(g.sent) + '</div>';
    var h = GP.how || howDefault([pid]), hw = howHtml(h, [pid]);
    return '<div class="gcsh-tell" data-gcsh-tell="' + esc(pid) + '"><b>📣 Let the customer know — ' + g.files.length + ' new file' + (g.files.length === 1 ? '' : 's') + ' on ' + esc(p ? p.name : 'the job') + '</b><ul>' + g.files.map(function(f){ return '<li>' + esc(f.name) + '</li>'; }).join('') + '</ul>' + hw +
      '<button type="button" class="gcsh-btn" data-gcsh-send="' + esc(pid) + '">📣 Send to the customer</button></div>';
  }).join('');
  host.hidden = !pids.length && !Object.keys(GP.pending).some(function(k){ return GP.pending[k].sent; });
}
function sendPending(pid, btn){
  var g = GP.pending[pid]; if (!g || !g.files.length || g.busy) return;
  var box = btn.closest('[data-gcsh-tell]'), h = readHow(box, Object.assign({}, GP.how || howDefault([pid])));
  if (!h.email && !h.text) { var w = box.querySelector('[data-gcsh-err]') || box.appendChild(D.createElement('div')); w.setAttribute('data-gcsh-err', ''); w.className = 'gcsh-why'; w.textContent = 'Pick ✉️ E-mail or 📱 Text.'; return; }
  g.busy = true; btn.disabled = true; btn.textContent = 'Sending…';
  rememberHow(h);
  notify(pid, g.files, h, 'pd' + Date.now().toString(36) + '_' + String(pid).replace(/[^A-Za-z0-9]/g, '').slice(0, 12)).then(function(r){
    g.busy = false;
    if (r && r.ok) { var n = g.files.length; g.sent = sayResult(pid, r, n); g.files.forEach(function(f){ setDoc(f.id, function(q){ q.docShare = 'tell'; q.docShareTold = s(r.id); }).catch(function(){}); }); g.files = []; }
    else { btn.disabled = false; btn.textContent = '📣 Send to the customer'; var w2 = box.querySelector('[data-gcsh-err]') || box.appendChild(D.createElement('div')); w2.setAttribute('data-gcsh-err', ''); w2.className = 'gcsh-why'; w2.textContent = s((r && r.error) || 'Not queued — try again.'); return; }
    paintPending();
  });
}
/* before the post's flags are set: the batch choice (a blocked file stays CRM only; "as read" keeps the reader's choice) */
function gcpdPre(rec, m, it){
  if (!rec || !m || !m.dest || (it && it.quiet) || !D.getElementById('gcpd-sheet') || !canUse()) return;
  var why = block({ name: it && it.name, cat: rec.cat, sub: (m.dest.sub || m.dest.subs || m.audience === 'sub') ? 'A sub’s paper — it goes to the sub’s portal, never the customer' : '' });
  var v = GP.all, share;
  if (why || v === 'crm') { share = 'crm'; m.dest.customer = false; }
  else if (v === 'portal' || v === 'tell') { share = v; m.dest.customer = true; }
  else share = m.dest.customer ? 'portal' : 'crm';
  if (share === 'tell' && tellWhy(rec.pid)) share = 'portal';
  rec.docShare = share; rec.docShareAt = nowIso(); rec.docShareBy = me();
  WHY[rec.id] = why;
}
function gcpdCard(card, rec){
  if (!card || !rec || !rec.docShare || !D.getElementById('gcpd-sheet')) return;
  var why = WHY[rec.id] || ''; delete WHY[rec.id];
  if (rec.docShare === 'tell') { var g = GP.pending[rec.pid] = GP.pending[rec.pid] || { files: [] }; if (g.sent) { g.sent = ''; } g.files.push({ id: rec.id, name: rec.name }); paintPending(); }
  var row = D.createElement('div'); row.className = 'gcpd-row'; row.setAttribute('data-gcsh-cardrow', rec.id);
  var draw = function(v){ row.innerHTML = '<span class="gcpd-mut" style="align-self:center">Who sees it:</span>' + pickHtml(rec.id, v, why, tellWhy(rec.pid)); };
  draw(rec.docShare);
  row.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-gcsh-v]'); if (!b || b.disabled) return;
    var v = b.getAttribute('data-gcsh-v'), on = v !== 'crm', g = GP.pending[rec.pid] = GP.pending[rec.pid] || { files: [] };
    g.files = g.files.filter(function(f){ return f.id !== rec.id; }); if (v === 'tell') { g.sent = g.sent && g.files.length ? g.sent : ''; g.files.push({ id: rec.id, name: rec.name }); }
    setDoc(rec.id, function(q){ q.portalShare = on; q.docShare = v; q.docShareAt = nowIso(); q.docShareBy = me(); q.portalHand = true; if (!on) q.portalLive = false; }).then(function(){ draw(v); paintPending(); }, function(){});
  });
  var ub = card.querySelector('[data-gcpd-undo]');
  if (ub) ub.addEventListener('click', function(){ var g2 = GP.pending[rec.pid]; if (g2) { g2.files = g2.files.filter(function(f){ return f.id !== rec.id; }); paintPending(); } row.remove(); });
  card.appendChild(row);
}

/* ── the job's Files & Docs: who sees each document (chips; CRM only ↔ portal) ── */
var FD = { pid: '', open: false, all: false, sig: '' };
function jobDocs(pid){ return arr(W._gcProjectDocs || crm().projectDocs).filter(function(d){ return String(d.pid) === String(pid) && d.deleted !== true && d.docArchived !== true && d.archived !== true; })
  .sort(function(a, b){ return s(b.uploadedAt || b.uploaded).localeCompare(s(a.uploadedAt || a.uploaded)); }); }
function paintDocs(){
  try {
    var host = D.getElementById('gcsh-docs'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    var L = j ? jobDocs(j.id) : [];
    if (!st || !j || tab !== 'projfiles' || D.hidden || !canUse() || !L.length) { if (host) host.remove(); return; }
    if (FD.pid !== String(j.id)) FD = { pid: String(j.id), open: false, all: false, sig: '' };
    css();
    if (!host) {
      host = D.createElement('div'); host.id = 'gcsh-docs'; host.setAttribute('data-gc-keep', '1');
      host.addEventListener('click', function(e){
        var t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-gcsh-dtoggle]')) { FD.open = !FD.open; FD.sig = ''; paintDocs(); return; }
        if (t.closest('[data-gcsh-dall]')) { FD.all = !FD.all; FD.sig = ''; paintDocs(); return; }
        var sw = t.closest('[data-gcsh-dset]'); if (sw && !sw.disabled) { sw.disabled = true; var on = sw.getAttribute('data-on') === '1';
          setShare(sw.getAttribute('data-gcsh-dset'), on).then(function(){ FD.sig = ''; paintDocs(); }, function(err){ sw.disabled = false; sw.title = s(err && err.message); }); }
      });
    }
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    var sig = j.id + '|' + FD.open + '|' + FD.all + '|' + L.map(function(d){ return d.id + ':' + shareOf(d); }).join(',');
    if (sig === FD.sig && host.firstChild) return;
    FD.sig = sig;
    var on = L.filter(function(d){ return shareOf(d) !== 'crm'; }).length, show = FD.all ? L : L.slice(0, 40);
    host.innerHTML = '<div class="hd"><b>👁 Who sees this job’s documents — ' + on + ' on the portal · 🔒 ' + (L.length - on) + ' CRM only</b><button type="button" class="gcsh-btn w" data-gcsh-dtoggle>' + (FD.open ? 'Hide' : 'Show') + '</button></div>' +
      (FD.open ? show.map(function(d){
        var v = shareOf(d), why = v === 'crm' ? docBlock(d) : '';
        return '<div class="dr" data-gcsh-doc="' + esc(d.id) + '">' + chip(d) + '<span class="dn">' + esc(d.name || 'Document') + '</span>' +
          (v === 'crm' ? '<button type="button" class="gcsh-btn w" data-gcsh-dset="' + esc(d.id) + '" data-on="1"' + (why ? ' disabled title="' + esc(why) + '"' : '') + '>👁 Show on portal</button>' + (why ? '<span class="gcsh-why">🔒 ' + esc(why) + '</span>' : '')
            : '<button type="button" class="gcsh-btn w" data-gcsh-dset="' + esc(d.id) + '" data-on="0">🔒 Make CRM only</button>') + '</div>';
      }).join('') + (L.length > show.length || FD.all ? '<div class="dr"><button type="button" class="gcsh-btn w" data-gcsh-dall>' + (FD.all ? 'Show fewer' : 'Show all ' + L.length) + '</button></div>' : '') : '');
  } catch (e) { try { console.warn('[GC docshare]', e && e.message || e); } catch (x) {} }
}

/* ── the job's Files & Docs "📎 Upload Files" → the 📦 Import files dialog on this job (each file's choice; no pop-up questions) ── */
D.addEventListener('click', function(e){
  try {
    var lb = e.target && e.target.closest && e.target.closest('label'); if (!lb) return;
    var inp = lb.querySelector('input[type=file][multiple]'); if (!inp || inp.getAttribute('accept') !== '*/*' || !/📎 Upload Files/.test(lb.textContent || '')) return;
    var j = W._gcOpenProject, Z = W._gcZipImport; if (!j || !j.id || !Z || typeof Z.openFor !== 'function' || !canUse()) return;
    e.preventDefault(); e.stopPropagation();
    Z.openFor(j.id, true);
  } catch (x) {}
}, true);

W._gcDocShare = { block: block, contact: contact, tellWhy: tellWhy, canUse: canUse, pickHtml: pickHtml, allHtml: allHtml, howHtml: howHtml, howDefault: howDefault, readHow: readHow, howFor: howFor,
  lastAll: lastAll, remember: remember, lastHow: lastHow, rememberHow: rememberHow, notify: notify, sayResult: sayResult, chip: chip, shareOf: shareOf, setShare: setShare,
  gcpdBar: gcpdBar, gcpdPre: gcpdPre, gcpdCard: gcpdCard, paintDocs: paintDocs, css: css, state: function(){ return { gcpd: JSON.parse(JSON.stringify({ all: GP.all, pending: GP.pending })), docs: FD }; } };
try { console.log('[GC] 🔒 / 👁 / 📣 who sees each posted file (patch DOCSHARE) — _gcDocShare'); } catch (e) {}
})(window);
