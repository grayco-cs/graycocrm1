/* ═══ patch LIENNOTICE (__GC_PATCH_LIENNOTICE__) — owner 12/17: "Ranking of dates — anyone over 30 days [past due] does draft a lien
   notice for the PM to possibly use … We want it to be approved though and not automatic … If not, we have to do the notice at the least
   in the portal and texted." The rules are in /liennotice-core.js (window.GCLienCore); the drafts are made on the server (the morning sweep,
   netlify/functions/_lib/liennotice.js) and decided through netlify/functions/lien-notice.js. This page part:
     1. 💸 PAST-DUE RANKING — on the ▥ Invoices page (a PM without that tab: at the top of ✅ Approvals): every unpaid customer invoice past due, ranked by days (0–30 · 31–60 · 61–90 · 90+),
        with the job, its PM, the state (TN / MS / AR) and the amount. Staff only: admins and the office see every row, a PM only their jobs
        (by role, never a name). Read from the invoices this page already has — no cloud read.
     2. ✅ APPROVALS CARD "📜 Lien notice draft ready — <customer> · $X · N days" for the job's PM (an admin sees every one):
        the state template, the deadline countdown (or "deadline not set — confirm with attorney"), the [[ ]] blanks, a preview, and
        ✅ Review · approve and send / ✋ Not now. The review sheet: edit the text, ✋ Not now (a note + a recheck date, default +7 days) or
        ✅ Approve and send (asks once more in the sheet). Approving files the notice PDF on the job for the customer's portal
        ("Notice"), sends ONE text and makes the print-ready PDF — nothing goes to the customer without that tap.
     3. ⚙ Admin → 📜 Lien templates (admins): the TN / MS / AR text with {{fields}}, "attorney approved", certified mail / record, the
        deadline (N days after the last day of work); paste or upload a .txt.
   No alert / confirm / prompt. No timers that call the cloud: the list is read when ✅ Approvals, the Invoices page or the admin screen
   is opened, after an action, or from a 🔔 / To-Do link (#liennotice=<id>).
   API: window._gcLienNotice = { load, state, rank, mountRank, open, rows, rowHtml, tplRender, approve, notNow } */
(function(){
'use strict';
var W = window, D = document;
if (W._gcLienNotice) return;
var FN = '/.netlify/functions/lien-notice';
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function strs(v){ return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string' && x; }) : []; }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC LIENNOTICE]', e && e.message || e); } catch (x) {} }
function toast(m){ try { var f = W._gcToast || W.showToast; if (typeof f === 'function') return f(m); } catch (e) {} try { console.log('[GC] ' + m); } catch (e) {} }
function LC(){ return W.GCLienCore || null; }
function crm(){ return W._crm || {}; }
function today(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function F(){ return typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch; }
function call(body){
  var p; try { p = F().call(W, FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); } catch (e) { p = Promise.reject(e); }
  return Promise.resolve(p).then(function(r){ return r.text().then(function(t){ var o = {}; try { o = JSON.parse(t); } catch (e) { o = { error: t.slice(0, 200) }; } o.__status = r.status; return o; }); }, function(){ return { ok: false, error: 'Cannot reach the server right now.', __status: 0 }; });
}
/* ── who (by ROLE) ── */
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function meUser(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} var e = myEmail(); return arr(crm().users).filter(function(u){ return low(u.email) === e; })[0] || null; }
function roleText(u){ return u ? [u.role, u.title, u.profile, u.role2].map(s).join(' ') : ''; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /office/i.test(roleText(meUser())); }
function isMM(){ try { return !!(W._gcIsMM && W._gcIsMM()); } catch (e) { return false; } }
function pmRole(u){ try { if (W._gcPickRoles && u) { var k = W._gcPickRoles.kinds(u) || {}; if (k.pm || k.apm) return true; } } catch (e) {} return /project manager|\bpm\b|\bapm\b|assistant p/i.test(roleText(u)); }
function who(){ if (isMM()) return null; if (isAdmin()) return { kind: 'admin' }; if (isOffice()) return { kind: 'office' }; var u = meUser(); if (!u || !pmRole(u)) return null; return { kind: 'pm', name: s(u.name), email: low(u.email) }; }

/* ── the drafts (one read on open, after an action) ── */
var S = { v: null, at: 0, busy: null, msg: {}, nn: {}, conf: {}, view: '', edit: {} };
function load(force){
  if (S.busy) return S.busy;
  if (!force && S.at && Date.now() - S.at < 120000) return Promise.resolve(S.v);   /* at most one read in 2 minutes unless a person acted */
  if (!who()) return Promise.resolve(null);
  S.busy = call({ op: 'list' }).then(function(o){ S.busy = null; S.at = Date.now(); if (o && o.ok) { S.v = o; heal(); } redrawAll(); return S.v; });
  return S.busy;
}
function item(id){ return arr(S.v && S.v.items).filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function redrawAll(){ try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {} try { mountRank(true); } catch (e) { warn(e); } try { var d = D.getElementById('gcln-dlg'); if (d && S.view) paintDlg(); } catch (e) { warn(e); } }

/* ── 1. 💸 the ranking ── */
var RANK = { f: '' };
function rank(){
  var L = LC(), w = who(); if (!L || !w) return null;
  var c = crm();
  return L.rank({ projects: c.projects, invs: c.invs, invoices: c.invoices, customers: c.customers }, today(), w);
}
/* 📜 by hand from the ranking (the job's PM or an admin — the office only looks) */
function handBtn(r){
  var w = who(); if (!w || w.kind === 'office') return '';
  var x = arr(S.v && S.v.items).filter(function(y){ return s(y.invId) === s(r.invId); })[0];
  if (x && (x.status === 'draft' || x.status === 'notnow') && x.canAct) return ' <button type="button" class="gcln-x go" data-gcln-open="' + esc(x.id) + '">📜 Open notice</button>';
  if (x && (x.status === 'sending' || x.status === 'sent')) return '';   /* already sent — the chip says so; never a second notice by a stray tap */
  return ' <button type="button" class="gcln-x go" data-gcln-make="' + esc(r.invId) + '">📜 Lien notice</button>';
}
function makeByHand(invId, btn){
  if (btn) { btn.disabled = true; btn.textContent = 'Making…'; }
  return call({ op: 'make', invId: invId }).then(function(o){
    if (!(o && o.ok && o.item)) { if (btn) { btn.disabled = false; btn.textContent = '📜 Lien notice'; } toast(s(o && o.error) || 'Could not make the notice.'); return o; }
    return load(true).then(function(){ open(o.item.id); return o; });
  });
}
function draftChip(r){
  var x = arr(S.v && S.v.items).filter(function(y){ return s(y.invId) === s(r.invId); })[0];
  if (x && x.status === 'draft') return '<span class="gcln-chip am">📜 draft ready</span>';
  if (x && x.status === 'notnow') return '<span class="gcln-chip">✋ back ' + esc(x.recheck) + '</span>';
  if (x && x.status === 'sent') return '<span class="gcln-chip ok">✅ notice sent</span>';
  return r.draft ? '<span class="gcln-chip am">📜 draft tomorrow 7 AM</span>' : '';
}
function rankHtml(){
  var R = rank(); if (!R) return '';
  var rows = RANK.f ? R.rows.filter(function(r){ return r.bucket === RANK.f; }) : R.rows;
  var h = '<div class="gcln-rk"><div class="gcln-hd"><b>💸 Past-due ranking</b><span class="gcln-m">' + R.rows.length + ' unpaid past due · ' + esc(LC().usd(R.total)) + ' · over 30 days → a lien notice draft for the PM to approve</span></div>'
    + '<div class="gcln-bk">' + R.buckets.map(function(b){ return '<button type="button" class="gcln-b' + (RANK.f === b.k ? ' on' : '') + (b.k === 'b91' && b.n ? ' red' : b.k !== 'b0' && b.n ? ' am' : '') + '" data-gcln-f="' + b.k + '"><b>' + esc(b.l) + '</b><span>' + b.n + ' · ' + esc(LC().usd(b.amount)) + '</span></button>'; }).join('') + '</div>';
  if (!rows.length) return h + '<div class="gcln-m" style="padding:8px 0">✓ Nothing past due' + (RANK.f ? ' in this group' : '') + '.</div></div>';
  h += '<div class="gcln-tw"><div class="gcln-t" role="table"><div class="gcln-tr hd" role="row"><div class="gcln-td">Days</div><div class="gcln-td">Customer · job</div><div class="gcln-td">PM</div><div class="gcln-td">State</div><div class="gcln-td">Invoice</div><div class="gcln-td r">Amount</div><div class="gcln-td"></div></div>';
  rows.slice(0, 200).forEach(function(r){
    h += '<div class="gcln-tr" role="row" data-gcln-row="' + esc(r.invId) + '"><div class="gcln-td"><b class="gcln-d ' + (r.days > 90 ? 'red' : r.days > 30 ? 'am' : '') + '">' + r.days + '</b></div><div class="gcln-td"><b>' + esc(r.customer || '—') + '</b><div class="gcln-m">' + esc(r.job) + '</div></div>'
      + '<div class="gcln-td">' + esc(r.pm || '—') + '</div><div class="gcln-td">' + esc(r.state || '—') + '</div><div class="gcln-td">#' + esc(r.number) + '<div class="gcln-m">due ' + esc(r.due) + '</div></div><div class="gcln-td r"><b>' + esc(LC().usd(r.amount)) + '</b></div>'
      + '<div class="gcln-td">' + draftChip(r) + handBtn(r) + (r.pid ? ' <button type="button" class="gcln-x" data-gcln-job="' + esc(r.pid) + '">Open job</button>' : '') + '</div></div>';
  });
  return h + '</div></div></div>';
}
function invoicesHead(){
  var hs = D.querySelectorAll('h1'); for (var i = 0; i < hs.length; i++) { if (s(hs[i].textContent) === 'Invoices' && hs[i].getClientRects().length) return hs[i]; }
  return null;
}
function invoicesTab(){ try { return typeof W._gcViewAllowed === 'function' ? !!W._gcViewAllowed('invoices') : true; } catch (e) { return true; } }
function mountRank(redrawOnly){
  var w = who(); var el = D.getElementById('gcln-rank');
  if (!w) { if (el) el.remove(); return false; }
  var h1 = invoicesHead(), host = null, before = false;
  if (h1) host = h1.parentNode && h1.parentNode.parentNode;
  else if (w.kind === 'pm' && !invoicesTab()) { host = D.getElementById('gc-apx-mount'); before = true; }   /* a PM without the Invoices tab: on ✅ Approvals, above his cards */
  if (!host || !host.parentNode || !host.getClientRects().length) { if (el) el.remove(); return false; }   /* patch STALESTRIP: it never stays on the next page */
  if (el && el.parentNode !== host.parentNode) { el.remove(); el = null; if (redrawOnly) redrawOnly = false; }   /* moved between Invoices and ✅ Approvals */
  if (!el) { if (redrawOnly) return false; el = D.createElement('div'); el.id = 'gcln-rank'; host.parentNode.insertBefore(el, before ? host : host.nextSibling); if (!S.v) load(false); }
  css(); el.innerHTML = rankHtml(); return true;
}
/* patch PICKREAD: he went on to another page: the ranking goes with the page it belongs to */
function leave(){ ST(function(){ try { var e = D.getElementById('gcln-rank'), a = D.getElementById('gc-apx-mount'); if (e && !invoicesHead() && !(a && a.getClientRects().length)) e.remove(); } catch (x) {} }, 400); }
function rankSoon(){ [60, 400, 1500].forEach(function(ms){ ST(function(){ try { mountRank(false); } catch (e) { warn(e); } }, ms); }); }

/* ── 2. ✅ Approvals rows (patch APX: window._gcApxExtra) ── */
function rows(sc){
  if (!who()) return [];
  if (!S.v && !S.busy) load(false);
  return arr(S.v && S.v.items).filter(function(x){ return x.status === 'draft' && x.canAct && !x.manual; }).map(function(x){
    var mine = sc && sc.kind === 'admin' ? !s(x.pmEmail) : true;
    return { key: 'ln:' + x.id, id: x.id, src: 'lien', group: 'other', kind: 'lien_notice', kindL: 'Lien notice', icon: '📜',
      title: 'Lien notice draft ready — ' + (s(x.customer) || 'customer') + ' · ' + LC().usd(x.amount) + ' · ' + x.days + ' days', pid: s(x.pid), job: s(x.job), pm: s(x.pm), step: 'pm',
      waits: (s(x.pm) || 'the job’s PM') + ' (or an admin)', since: Date.parse(x.createdAt) || 0, clock: '', amount: 0, mine: mine, escalated: false, chain: '', ln: x,
      approve: { l: '✅ Review · approve and send', f: function(){ open(x.id); } }, coiDeny: { l: '✋ Not now', f: function(){ open(x.id, 'nn'); } }, open: null, doc: null };
  });
}
function dlHtml(x){ var d = x.deadline || {}; return '<div class="gcln-dl' + (d.bell ? ' red' : d.set ? '' : ' grey') + '" data-gcln-dl="' + esc(x.id) + '">⏳ ' + esc(d.say || (LC() ? LC().NOT_SET : 'deadline not set — confirm with attorney')) + '</div>'; }
function srcSay(x){ return x.tplSource === 'admin' ? 'your template' : x.tplSource === 'builtin' ? 'built-in DRAFT (📚 Company Documents) — attorney review needed' : 'ATTORNEY REVIEW REQUIRED — no template yet'; }
function rowHtml(r){
  if (!r || r.src !== 'lien') return '';
  var x = item(r.id) || r.ln; if (!x) return '';
  css();
  return '<div class="gcln-card" data-gcln-card="' + esc(x.id) + '"><div class="gcln-m">' + esc((LC() && LC().STATES[x.state]) || x.state || 'State not found') + ' · ' + esc(srcSay(x)) + ' · invoice #' + esc(x.number) + ' due ' + esc(x.due) + '</div>'
    + dlHtml(x)
    + (strs(x.blanks).length ? '<div class="gcln-warn">Fill ' + strs(x.blanks).length + ' blank' + (strs(x.blanks).length === 1 ? '' : 's') + ' before it can go: ' + esc(strs(x.blanks).slice(0, 3).join(' · ')) + (strs(x.blanks).length > 3 ? ' …' : '') + '</div>' : '')
    + (x.tplApproved ? '' : '<div class="gcln-warn soft">⚖️ This state’s template is not attorney-approved yet.</div>')
    + '<div class="gcln-pv">' + esc(s(x.text).replace(/\*\*/g, '').replace(/\s+/g, ' ').slice(0, 220)) + '…</div>'
    + '<div class="gcln-m">Nothing goes to the customer until you tap ✅ Approve and send.</div></div>';
}

/* ── the review sheet ── */
function open(id, mode){
  S.view = s(id); S.conf[id] = false; S.nn[id] = mode === 'nn' ? { note: '', recheck: '' } : null; delete S.edit[id];
  var d = D.getElementById('gcln-dlg'); if (!d) { d = D.createElement('div'); d.id = 'gcln-dlg'; D.body.appendChild(d); }
  css(); paintDlg();
  if (!item(id)) load(true).then(paintDlg);
}
function close(){ var d = D.getElementById('gcln-dlg'); if (d) d.remove(); S.view = ''; try { if (/liennotice=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
function paintDlg(){
  var d = D.getElementById('gcln-dlg'); if (!d) return; var id = S.view, x = item(id);
  if (!x) { d.innerHTML = '<div class="gcln-sh"><div class="gcln-top"><b>📜 Lien notice</b><button type="button" class="gcln-x" data-gcln-close>✕</button></div><div class="gcln-m" style="padding:14px">' + (S.busy ? 'Loading…' : 'That notice is not on your list (it may be paid, or for another PM’s job).') + '</div></div>'; return; }
  var m = S.msg[id], text = S.edit[id] != null ? S.edit[id] : s(x.text), bl = LC() ? LC().blanks(text) : [], nn = S.nn[id], open_ = x.status === 'draft' || x.status === 'notnow';
  var h = '<div class="gcln-sh" role="dialog" aria-label="Lien notice"><div class="gcln-top"><b>📜 Lien notice — ' + esc(x.customer || 'customer') + ' · ' + esc(LC().usd(x.amount)) + ' · ' + x.days + ' days past due</b><button type="button" class="gcln-x" data-gcln-close>✕ Close</button></div>'
    + '<div class="gcln-body"><div class="gcln-m">' + esc(x.job) + (x.address ? ' · ' + esc(x.address) : '') + ' · invoice #' + esc(x.number) + ' (due ' + esc(x.due) + ') · PM ' + esc(x.pm || '—') + '</div>'
    + '<div class="gcln-m">Template: <b>' + esc((LC().STATES[x.state]) || x.state || 'state not found') + '</b> — ' + esc(srcSay(x)) + (x.tplMail || x.tplRecord ? ' · the office ' + (x.tplMail ? 'mails it by certified mail' : '') + (x.tplMail && x.tplRecord ? ' and ' : '') + (x.tplRecord ? 'records it' : '') + ' after you approve' : '') + '</div>'
    + dlHtml(x) + (x.tplApproved ? '' : '<div class="gcln-warn soft">⚖️ Not attorney-approved yet — read every line. Not legal advice.</div>');
  if (x.status === 'sent') {
    h += '<div class="gcln-ok">✅ Sent ' + esc(s(x.sentAt).slice(0, 10)) + ' by ' + esc(x.sentBy) + ' — in the customer’s portal (Documents → Notice) · ' + esc(x.textSay || '') + '</div>'
      + (x.pdfRef ? '<button type="button" class="gcln-btn" data-gcln-pdf="' + esc(x.id) + '">📄 Open the PDF (certified mail / recording)</button>' : '');
  } else if (!x.canAct) {
    h += '<div class="gcln-m">Only the job’s PM or an admin decides this notice.</div><pre class="gcln-pre">' + esc(text) + '</pre>';
  } else {
    h += '<label class="gcln-l">The notice (edit anything; {{fields}} were filled from the job)<textarea data-gcln-text="' + esc(id) + '" rows="16">' + esc(text) + '</textarea></label>'
      + (bl.length ? '<div class="gcln-warn" data-gcln-blanks>Fill these before it can go: ' + esc(bl.join(' · ')) + '</div>' : '<div class="gcln-m" data-gcln-blanks>No blanks left.</div>');
    if (nn) h += '<div class="gcln-nn"><b>✋ Not now — the customer says they’ll pay</b><label>Note (for the team)<input type="text" data-gcln-nn-note value="' + esc(nn.note) + '" placeholder="e.g. Called — paying Friday"></label>'
      + '<label>Check again on<input type="date" data-gcln-nn-date value="' + esc(nn.recheck || x.recheckDefault || '') + '"></label>'
      + '<div class="gcln-row"><button type="button" class="gcln-btn go" data-gcln-a="nnsave">✋ Save — bring it back then</button><button type="button" class="gcln-btn" data-gcln-a="nnx">Cancel</button></div></div>';
    else if (S.conf[id]) h += '<div class="gcln-conf"><b>Approve and send?</b><div>This puts the notice in ' + esc(x.customer || 'the customer') + '’s portal as a document (“Notice”), sends ONE text (“GrayCo: a notice about your past-due balance of ' + esc(LC().usd(x.amount)) + ' is in your portal: …” — never to a commercial job or bid number, quiet hours apply) and makes the print-ready PDF' + (x.tplMail || x.tplRecord ? ' with a To-Do for the office to ' + (x.tplMail ? 'mail it' : '') + (x.tplMail && x.tplRecord ? ' / ' : '') + (x.tplRecord ? 'record it' : '') : '') + '. The CRM never files or records anything.</div>'
      + '<div class="gcln-row"><button type="button" class="gcln-btn go" data-gcln-a="yes">✅ Yes — approve and send</button><button type="button" class="gcln-btn" data-gcln-a="no">Cancel</button></div></div>';
    else h += '<div class="gcln-row"><button type="button" class="gcln-btn go" data-gcln-a="approve"' + (bl.length || !open_ ? ' disabled title="Fill the [[ ]] blanks first"' : '') + '>' + (x.manual ? '📜 Send now' : '✅ Approve and send') + '</button>'
      + '<button type="button" class="gcln-btn" data-gcln-a="save">💾 Save my edits</button>' + (x.manual ? '' : '<button type="button" class="gcln-btn" data-gcln-a="nn">✋ Not now (customer says they’ll pay)</button>') + '</div>'
      + '<div class="gcln-m">One tap sends it: the customer’s portal (Documents → Notice), ONE text, the print-ready PDF' + (x.tplMail || x.tplRecord ? ', and the office’s paper-copy To-Do' : '') + '. Nothing else waits on anyone.</div>';
  }
  if (m) h += '<div class="gcln-msg' + (m.bad ? ' bad' : '') + '" data-gcln-msg>' + esc(m.t) + '</div>';
  h += '</div></div>';
  d.innerHTML = h;
}
function say(id, t, bad){ S.msg[id] = { t: t, bad: !!bad }; paintDlg(); }
function saveText(id){
  var t = S.edit[id]; if (t == null) { say(id, 'Nothing changed.'); return Promise.resolve(true); }
  say(id, 'Saving…');
  return call({ op: 'save', id: id, text: t }).then(function(o){ if (o && o.ok) { delete S.edit[id]; return load(true).then(function(){ say(id, '💾 Saved.'); return true; }); } say(id, s(o && o.error) || 'Not saved — try again.', true); return false; });
}
function notNow(id, note, recheck){
  say(id, 'Saving…');
  return call({ op: 'notnow', id: id, note: note, recheck: recheck }).then(function(o){
    if (o && o.ok) { S.nn[id] = null; return load(true).then(function(){ say(id, '✋ Not now — it comes back on ' + o.recheck + '.'); toast('✋ Lien notice: back on ' + o.recheck); return o; }); }
    say(id, s(o && o.error) || 'Not saved — try again.', true); return o;
  });
}
function approve(id){
  var t = S.edit[id];
  say(id, 'Sending…');
  return call({ op: 'approve', id: id, text: t != null ? t : undefined }).then(function(o){
    if (!(o && o.ok)) { S.conf[id] = false; say(id, s(o && o.error) || 'Not sent — try again.', true); return o; }
    delete S.edit[id]; S.conf[id] = false;
    return fileDoc(o.doc).then(function(okd){
      if (okd) call({ op: 'posted', id: id, docId: o.doc.id });
      return load(true).then(function(){ say(id, '✅ Sent by you — the notice is in the customer’s portal (Documents → Notice) · ' + s(o.text && o.text.say) + ' · PDF ready' + (o.mailTodo ? ' · the office has a To-Do to mail / record it' : '') + '.'); toast('✅ Lien notice sent'); return o; });
    });
  });
}
/* the portal document: the PDF filed on the job's documents (portalShare — a paper the CRM made shows in the portal by itself) */
function docsAll(){ return Promise.resolve(typeof W.idbGet === 'function' ? W.idbGet('projectDocs') : null).catch(function(){ return null; }).then(function(a){ return Array.isArray(a) ? a : arr(crm().projectDocs || W._gcProjectDocs).slice(); }); }
function fileDoc(rec){
  if (!rec || !rec.id || !rec.pid) return Promise.resolve(false);
  return docsAll().then(function(all){
    if (all.some(function(d){ return d && s(d.id) === s(rec.id); })) return true;
    var next = all.concat([rec]);
    return Promise.resolve(typeof W.idbSet === 'function' ? W.idbSet('projectDocs', next) : null).catch(function(){}).then(function(){
      try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; return prev.some(function(d){ return d && s(d.id) === s(rec.id); }) ? prev : prev.concat([rec]); }); } catch (e) { warn(e); }
      try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
      try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) { warn(e); }
      return true;
    });
  }, function(){ return false; });
}
/* a sent notice whose document is not on the job yet (the page closed mid-way) → file it once */
function heal(){ arr(S.v && S.v.items).forEach(function(x){ if (x.status === 'sent' && x.canAct && x.doc && !x.docPostedAt) fileDoc(x.doc).then(function(ok){ if (ok) call({ op: 'posted', id: x.id, docId: x.doc.id }); }); }); }

/* ── 3. ⚙ Admin → 📜 Lien templates ── */
var TP = { v: null, busy: false, msg: {} };
function tplLoad(box){ if (TP.busy) return; TP.busy = true; call({ op: 'templates' }).then(function(o){ TP.busy = false; if (o && o.ok) TP.v = o; tplRender(box); }); }
function tplSrc(t){ return t.source === 'admin' ? '<span class="gcln-chip ok">Your text' + (t.attorneyApproved ? ' · attorney approved' : '') + '</span>' : t.source === 'builtin' ? '<span class="gcln-chip am">Built-in DRAFT from 📚 Company Documents — attorney review needed</span>' : '<span class="gcln-chip red">ATTORNEY REVIEW REQUIRED — template text needed</span>'; }
function tplRender(box){
  box = box || D.getElementById('gcln-tpl'); if (!box) return;
  css();
  if (!box.id) box.id = 'gcln-tpl';
  if (!TP.v) { box.innerHTML = '<div class="gcln-m">Loading the templates…</div>'; tplLoad(box); return; }
  var adm = isAdmin();
  var h = '<div class="gcln-tp"><div class="gcln-m">The lien notice a PM approves is filled from one of these, by the job’s state. <b>Have your attorney provide / approve the TN, MS and AR wording and deadlines</b> — paste it here or upload a .txt. Fields in {{double braces}} are filled from the job; anything in [[double brackets]] must be filled before a notice can be approved. Not legal advice — the CRM never files or records anything.</div>'
    + '<details class="gcln-m"><summary>Fields you can use</summary>' + arr((TP.v.fields || []).map(function(f){ return { k: f[0], l: f[1] }; })).map(function(f){ return '<code>{{' + esc(f.k) + '}}</code> ' + esc(f.l); }).join('<br>') + '</details>';
  arr(TP.v.templates).forEach(function(t){
    var st = t.state, m = TP.msg[st];
    h += '<div class="gcln-tc" data-gcln-tpl="' + esc(st) + '"><div class="gcln-hd"><b>' + esc((LC() && LC().STATES[st]) || st) + ' (' + esc(st) + ')</b>' + tplSrc(t) + '</div>'
      + '<textarea data-gcln-tf="body" rows="12"' + (adm ? '' : ' readonly') + '>' + esc(t.body) + '</textarea>'
      + '<div class="gcln-row"><label><input type="checkbox" data-gcln-tf="attorneyApproved"' + (t.attorneyApproved ? ' checked' : '') + (adm ? '' : ' disabled') + '> Attorney approved this text</label>'
      + '<label><input type="checkbox" data-gcln-tf="mail"' + (t.mail ? ' checked' : '') + (adm ? '' : ' disabled') + '> Office mails it by certified mail</label>'
      + '<label><input type="checkbox" data-gcln-tf="record"' + (t.record ? ' checked' : '') + (adm ? '' : ' disabled') + '> Office records it</label></div>'
      + '<div class="gcln-row"><label>Deadline: <input type="number" min="1" max="999" data-gcln-tf="deadlineDays" value="' + esc(t.deadlineDays || '') + '" placeholder="days"' + (adm ? '' : ' disabled') + '> days after the last day of work</label>'
      + '<label style="flex:1;min-width:220px">What it is <input type="text" data-gcln-tf="deadlineWhat" value="' + esc(t.deadlineWhat || '') + '" placeholder="e.g. notice within N days of last work (from your attorney)"' + (adm ? '' : ' disabled') + '></label></div>'
      + (t.deadlineDays ? '' : '<div class="gcln-m">⏳ ' + esc(LC() ? LC().NOT_SET : 'deadline not set — confirm with attorney') + '</div>')
      + (adm ? '<div class="gcln-row"><button type="button" class="gcln-btn go" data-gcln-ts="' + esc(st) + '">💾 Save ' + esc(st) + '</button><label class="gcln-btn">⬆ Upload a .txt<input type="file" accept=".txt,.md,text/plain" data-gcln-up="' + esc(st) + '" style="display:none"></label>'
        + '<button type="button" class="gcln-btn" data-gcln-tclear="' + esc(st) + '">Clear the text (use the attorney placeholder)</button></div>' : '<div class="gcln-m">Only an admin changes these.</div>')
      + (m ? '<div class="gcln-msg' + (m.bad ? ' bad' : '') + '">' + esc(m.t) + '</div>' : '') + '</div>';
  });
  box.innerHTML = h + '</div>';
}
function tplSave(st, clear){
  var c = D.querySelector('[data-gcln-tpl="' + st + '"]'); if (!c) return Promise.resolve(null);
  var v = function(k){ var e = c.querySelector('[data-gcln-tf="' + k + '"]'); return !e ? '' : e.type === 'checkbox' ? e.checked : e.value; };
  var t = { state: st, body: clear ? '' : v('body'), cleared: !!clear, attorneyApproved: v('attorneyApproved') === true, mail: v('mail') === true, record: v('record') === true, deadlineDays: v('deadlineDays'), deadlineWhat: v('deadlineWhat') };
  var cur = arr(TP.v && TP.v.templates).filter(function(x){ return x.state === st; })[0];
  if (!clear && cur && cur.source !== 'admin' && s(t.body) === s(cur.body)) t.body = '';   /* unchanged built-in text: keep using it, save only the settings */
  TP.msg[st] = { t: 'Saving…' }; tplRender();
  return call({ op: 'tplsave', template: t }).then(function(o){ if (o && o.ok) { TP.v = o; TP.msg[st] = { t: '💾 Saved ' + st + '.' }; if (S.v) load(true); } else TP.msg[st] = { t: s(o && o.error) || 'Not saved.', bad: true }; tplRender(); return o; });
}
function addSection(){
  if (typeof W._gcAdmAddSection !== 'function') return false;
  W._gcAdmAddSection({ id: 'lientpl', after: 'localnums', ic: '📜', t: 'Lien templates', d: 'TN / MS / AR lien notice wording, certified mail / recording and deadlines — from your attorney',
    render: function(box){ var inner = D.createElement('div'); inner.id = 'gcln-tpl'; box.innerHTML = ''; box.appendChild(inner); tplRender(inner); },
    count: function(){ return TP.v ? arr(TP.v.templates).filter(function(t){ return t.source === 'admin' && t.attorneyApproved; }).length + ' of 3 attorney-approved' : ''; } });
  return true;
}
W._gcLienTplOpen = function(){ try { if (W._gcAdm && typeof W._gcAdm.open === 'function') { W._gcAdm.open('lientpl'); return true; } } catch (e) {} return false; };

/* ── clicks / typing ── */
D.addEventListener('click', function(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var b;
  if ((b = t.closest('[data-gcln-f]'))) { ev.preventDefault(); var f = b.getAttribute('data-gcln-f'); RANK.f = RANK.f === f ? '' : f; mountRank(true); return; }
  if ((b = t.closest('[data-gcln-job]'))) { ev.preventDefault(); var pid = b.getAttribute('data-gcln-job'); try { if (typeof W._gcGoToTaskJob === 'function') { W._gcGoToTaskJob(pid, ''); return; } } catch (e) {} try { localStorage.setItem('grayco_openpid', pid); if (W._setView) W._setView('projects'); } catch (e) {} return; }
  if ((b = t.closest('[data-gcln-make]'))) { ev.preventDefault(); if (!b.disabled) makeByHand(b.getAttribute('data-gcln-make'), b); return; }
  if ((b = t.closest('[data-gcln-open]'))) { ev.preventDefault(); var oid = b.getAttribute('data-gcln-open'); load(true).then(function(){ open(oid); }); return; }
  if ((b = t.closest('[data-gcln-close]'))) { ev.preventDefault(); close(); return; }
  if ((b = t.closest('[data-gcln-pdf]'))) { ev.preventDefault(); var x0 = item(b.getAttribute('data-gcln-pdf')); if (x0 && x0.pdfRef) { try { W._gcOpenRef(x0.pdfRef, 'Notice — ' + x0.customer + '.pdf'); } catch (e) { warn(e); } } return; }
  if ((b = t.closest('[data-gcln-a]'))) {
    ev.preventDefault(); var id = S.view, a = b.getAttribute('data-gcln-a'); if (!id || b.disabled) return;
    if (a === 'save') return void saveText(id);
    if (a === 'nn') { S.nn[id] = { note: '', recheck: '' }; S.conf[id] = false; paintDlg(); return; }
    if (a === 'nnx') { S.nn[id] = null; paintDlg(); return; }
    if (a === 'nnsave') { var n = D.querySelector('[data-gcln-nn-note]'), dt = D.querySelector('[data-gcln-nn-date]'); return void notNow(id, n ? n.value : '', dt ? dt.value : ''); }
    if (a === 'approve') { b.disabled = true; S.nn[id] = null; return void approve(id); }   /* owner 12/17: the person's tap IS the send — no second step, no card */
    if (a === 'no') { S.conf[id] = false; paintDlg(); return; }
    if (a === 'yes') { b.disabled = true; return void approve(id); }
    return;
  }
  if ((b = t.closest('[data-gcln-ts]'))) { ev.preventDefault(); tplSave(b.getAttribute('data-gcln-ts'), false); return; }
  if ((b = t.closest('[data-gcln-tclear]'))) { ev.preventDefault(); tplSave(b.getAttribute('data-gcln-tclear'), true); return; }
  /* the Invoices page drawn again by the app: put the ranking back (page only, no cloud) */
  ST(function(){ try { var el = D.getElementById('gcln-rank'); if (!el || !(invoicesHead() || (D.getElementById('gc-apx-mount') || el).getClientRects().length && D.getElementById('gc-apx-mount'))) mountRank(false); } catch (e) {} }, 300);   /* patch STALESTRIP */
}, true);
D.addEventListener('input', function(ev){
  var t = ev.target; if (!t || !t.getAttribute) return;
  if (t.hasAttribute('data-gcln-text')) { var id = t.getAttribute('data-gcln-text'); S.edit[id] = t.value; var bl = LC() ? LC().blanks(t.value) : [], e = D.querySelector('[data-gcln-blanks]'), go = D.querySelector('[data-gcln-a="approve"]');
    if (e) { e.className = bl.length ? 'gcln-warn' : 'gcln-m'; e.textContent = bl.length ? 'Fill these before it can go: ' + bl.join(' · ') : 'No blanks left.'; } if (go) go.disabled = !!bl.length; }
  if (t.hasAttribute('data-gcln-nn-note') && S.nn[S.view]) S.nn[S.view].note = t.value;
  if (t.hasAttribute('data-gcln-nn-date') && S.nn[S.view]) S.nn[S.view].recheck = t.value;
}, true);
D.addEventListener('change', function(ev){
  var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-gcln-up')) return;
  var st = t.getAttribute('data-gcln-up'), f = t.files && t.files[0]; if (!f) return;
  if (f.size > 200000) { TP.msg[st] = { t: 'That file is too big for a notice (200 KB max).', bad: true }; tplRender(); return; }
  var r = new FileReader(); r.onload = function(){ var c = D.querySelector('[data-gcln-tpl="' + st + '"] [data-gcln-tf="body"]'); if (c) c.value = String(r.result || '').replace(/\r\n?/g, '\n'); TP.msg[st] = { t: 'Loaded ' + f.name + ' — check it, tick “Attorney approved” if it is, then 💾 Save.' }; var m = D.querySelector('[data-gcln-tpl="' + st + '"] .gcln-msg'); if (m) m.textContent = TP.msg[st].t; }; r.readAsText(f);
}, true);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gcln-dlg')) close(); }, true);
/* a 🔔 / To-Do link: #liennotice=<id> */
function fromHash(){ var m = /liennotice=([^&]+)/.exec(location.hash || ''); if (m) { var id = decodeURIComponent(m[1]); load(true).then(function(){ open(id); }); } }
W.addEventListener('hashchange', fromHash);
/* the Invoices page: when the app switches to it, the ranking goes under its header */
function wrapSet(){
  var f = W._setView; if (typeof f !== 'function' || f.__gcln) return !!f;
  var g = function(v){ var r = f.apply(this, arguments); try { if (v === 'invoices') rankSoon(); else if (v === 'approvals' && who()) { load(false); rankSoon(); } else leave(); } catch (e) { warn(e); } return r; };
  g.__gcln = true; for (var k in f) { try { g[k] = f[k]; } catch (e) {} } W._setView = g; return true;
}
[0, 1000, 3000, 8000].forEach(function(ms){ ST(function(){ wrapSet(); addSection(); if (ms === 1000) { fromHash(); try { if (localStorage.getItem('grayco_view') === 'invoices') rankSoon(); } catch (e) {} } }, ms); });
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(rows);   /* patch APXKEEP: the list of other modules' row FUNCTIONS is kept (this block's arr() keeps only objects) */

var CSS_DONE = false;
function css(){
  if (CSS_DONE || D.getElementById('gcln-css')) { CSS_DONE = true; return; } CSS_DONE = true;
  var st = D.createElement('style'); st.id = 'gcln-css';
  st.textContent = '#gcln-rank{margin:8px 0 12px}.gcln-rk{border:1px solid #E2DCCD;border-radius:12px;background:#fff;padding:10px 12px;font:14px Arial,sans-serif;color:#14202E}'
    + '.gcln-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;margin-bottom:6px}.gcln-hd b{font-size:15px}.gcln-m{color:#55626F;font-size:12.5px;line-height:1.45}'
    + '.gcln-bk{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:4px 0 8px}.gcln-b{border:1px solid #E2DCCD;background:#FBFAF6;border-radius:10px;padding:8px;text-align:left;cursor:pointer;min-height:44px;font:13px Arial;color:#14202E}'
    + '.gcln-b b{display:block;font-size:12.5px}.gcln-b span{font-size:12px;color:#55626F}.gcln-b.am{border-color:#F59E0B;background:#FEF3C7}.gcln-b.red{border-color:#DC2626;background:#FEE2E2}.gcln-b.on{outline:2px solid #D4A017}'
    + '.gcln-tw{overflow-x:auto}.gcln-t{width:100%;font-size:13px}.gcln-tr{display:grid;grid-template-columns:56px minmax(0,2fr) minmax(0,1fr) 52px minmax(0,1.2fr) minmax(90px,1fr) 300px;gap:0 8px;align-items:start;padding:6px 5px;border-top:1px solid #F1EEE6}.gcln-tr.hd{font-size:11px;color:#55626F;text-transform:uppercase;border-top:0;border-bottom:1px solid #E2DCCD;padding:5px}.gcln-td{min-width:0;line-height:1.35}.gcln-t .r{text-align:right}'
    + '.gcln-d{display:inline-block;min-width:34px;text-align:center;border-radius:7px;padding:2px 6px;background:#F1EEE6}.gcln-d.am{background:#FEF3C7;color:#92400E}.gcln-d.red{background:#FEE2E2;color:#991B1B}'
    + '.gcln-chip{display:inline-block;border-radius:999px;padding:2px 8px;font-size:11.5px;background:#F1EEE6;color:#14202E;margin:1px 0}.gcln-chip.am{background:#FEF3C7;color:#92400E}.gcln-chip.ok{background:#DCFCE7;color:#166534}.gcln-chip.red{background:#FEE2E2;color:#991B1B}'
    + '.gcln-x.go{background:#15803D;color:#fff;border-color:#15803D}.gcln-x:disabled{opacity:.6}.gcln-tr:not(.hd) .gcln-td:last-child{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:flex-end}'
    + '.gcln-x{border:1px solid #CBD5E1;background:#fff;border-radius:8px;padding:5px 10px;font:600 12.5px Arial;cursor:pointer;min-height:34px;color:#14202E}'
    + '.gcln-card{margin:4px 0;font-size:13px}.gcln-dl{font-size:13px;font-weight:700;color:#14202E;margin:3px 0}.gcln-dl.red{color:#B91C1C}.gcln-dl.grey{color:#6B7280;font-weight:600}'
    + '.gcln-warn{background:#FEF3C7;border:1px solid #F59E0B;color:#7C2D12;border-radius:8px;padding:6px 9px;margin:4px 0;font-size:12.5px}.gcln-warn.soft{background:#FFFBEB;border-color:#FDE68A}'
    + '.gcln-pv{background:#FBFAF6;border:1px solid #E2DCCD;border-radius:8px;padding:6px 9px;margin:4px 0;font-size:12.5px;color:#14202E}'
    + '#gcln-dlg{position:fixed;inset:0;z-index:2147482500;background:rgba(20,32,46,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:16px}'
    + '.gcln-sh{background:#fff;color:#14202E;border-radius:14px;max-width:780px;width:100%;font:14px/1.45 Arial,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.25)}'
    + '.gcln-top{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:3px solid #D4A017;background:#FBFAF6;border-radius:14px 14px 0 0}.gcln-top b{font-size:15px}'
    + '.gcln-body{padding:12px 14px;display:flex;flex-direction:column;gap:8px}.gcln-l{display:flex;flex-direction:column;gap:4px;font-size:12.5px;color:#55626F}'
    + '.gcln-l textarea,.gcln-tc textarea{width:100%;box-sizing:border-box;font:13px/1.45 Menlo,Consolas,monospace;border:1px solid #CBD5E1;border-radius:8px;padding:8px;color:#14202E}'
    + '.gcln-pre{white-space:pre-wrap;background:#FBFAF6;border:1px solid #E2DCCD;border-radius:8px;padding:8px;font-size:12.5px}'
    + '.gcln-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.gcln-btn{border:1px solid #CBD5E1;background:#fff;color:#14202E;border-radius:10px;padding:9px 14px;font:700 13.5px Arial;cursor:pointer;min-height:44px;display:inline-flex;align-items:center}'
    + '.gcln-btn.go{background:#166534;border-color:#166534;color:#fff}.gcln-btn:disabled{opacity:.5;cursor:not-allowed}'
    + '.gcln-nn,.gcln-conf{border:1px solid #E2DCCD;background:#FBFAF6;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px}.gcln-nn label{display:flex;flex-direction:column;font-size:12.5px;color:#55626F;gap:3px}'
    + '.gcln-nn input{border:1px solid #CBD5E1;border-radius:8px;padding:8px;font:14px Arial;min-height:40px}'
    + '.gcln-msg{font-weight:700;color:#166534}.gcln-msg.bad{color:#B91C1C}.gcln-ok{background:#DCFCE7;border:1px solid #86EFAC;border-radius:8px;padding:8px;color:#14532D;font-weight:700}'
    + '.gcln-tp{display:flex;flex-direction:column;gap:10px;font:14px Arial,sans-serif;color:#14202E}.gcln-tc{border:1px solid #E2DCCD;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;background:#fff}'
    + '.gcln-tc label{font-size:13px;display:inline-flex;gap:6px;align-items:center}.gcln-tc input[type=number]{width:80px!important}.gcln-tc input[type=checkbox]{-webkit-appearance:checkbox!important;appearance:auto!important;display:inline-block!important;position:static!important;opacity:1!important;width:18px!important;height:18px!important;min-height:0!important;margin:0!important;padding:0!important;flex:0 0 auto;accent-color:#15803D}.gcln-tc label{min-height:0!important;height:auto!important;margin:0!important;padding:2px 0!important;line-height:1.3}.gcln-tc textarea{font-size:13px!important;line-height:1.45!important;min-height:180px}.gcln-tc input[type=text],.gcln-tc input[type=number]{border:1px solid #CBD5E1;border-radius:7px;padding:6px;font:13px Arial;min-height:36px}'
    + '@media (max-width:760px){.gcln-bk{grid-template-columns:repeat(2,minmax(0,1fr))}.gcln-tr.hd{display:none}.gcln-tr{grid-template-columns:48px minmax(0,1fr) auto;padding:8px 0}.gcln-td:nth-child(1){grid-row:1/span 4}'
    + '.gcln-td:nth-child(3),.gcln-td:nth-child(4){grid-column:2;font-size:12px;color:#55626F}.gcln-td:nth-child(5){grid-column:2}.gcln-td:nth-child(2){grid-column:2;grid-row:1}.gcln-td:nth-child(3){grid-row:2}.gcln-td:nth-child(4){grid-row:3}.gcln-td:nth-child(5){grid-row:4}.gcln-td:nth-child(6){grid-column:3;grid-row:1}.gcln-tr:not(.hd) .gcln-td:nth-child(7){grid-column:2/-1;grid-row:5;justify-content:flex-start;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding-top:4px!important}.gcln-td:nth-child(7) .gcln-x{padding:4px 10px}#gcln-dlg{padding:0}.gcln-sh{border-radius:0;min-height:100%}}';
  (D.head || D.documentElement).appendChild(st);
}

W._gcLienNotice = { load: load, state: function(){ return { v: S.v, view: S.view, edit: S.edit, tpl: TP.v }; }, rank: rank, mountRank: mountRank, open: open, close: close, rows: rows, rowHtml: rowHtml,
  tplRender: tplRender, tplSave: tplSave, approve: approve, notNow: notNow, saveText: saveText, fileDoc: fileDoc, who: who };
try { console.log('[GC] 📜 Lien notices: 💸 Past-due ranking on Invoices · ✅ Approvals card · ⚙ Admin → 📜 Lien templates (patch LIENNOTICE) — _gcLienNotice'); } catch (e) {}
})();
