#!/usr/bin/env python3
"""Idempotent patch APPRSEND: ✉️ Auto e-mails + "send from the PM's / employee's own Gmail" on ✅ Approvals.

Owner 12/9: "I want these auto emails we are going to do to be put in approvals and directly from the approval when I hit send it
will send the email from PMs or employees email." Then: "not every auto email … just make it easy to create an auto email. I do want
things originally that were going out on their own to go out." — existing automatic e-mails are NOT touched.

The server does the work (netlify/functions/auto-emails.js, _lib/autoemail.js, _lib/apprsend.js; docs/AUTO-EMAILS.md). This page side:
 * ✅ Approvals: a "✉️ Auto e-mails" button above the list → the maker: the list (status, when, to, fired / sent counts; Edit,
   ⏸ Pause / ▶ Resume, 🗄 Archive — never delete) and "＋ New auto e-mail": WHEN (job status becomes … / N days before or after the
   start, completion or invoice due date / estimate with no answer after N days / a new lead), TO (customer, GC contact, each sub,
   each supplier), WHICH jobs (all, job types, picked jobs), subject + message with tap-to-insert merge fields and a live preview
   for a real job (the job's fields are fetched once when it is picked; the preview then updates as you type, with no server calls).
 * Every ✉️ Auto e-mail draft on ✅ Approvals (desk tab rows, the old list's cards, the Open / Edit view) shows
   "✉️ Will send from: <name> <address>" with "Change" (active staff mailboxes or office@ — the server checks role, never a name),
   and once sent which way it went ("Sent from <address> (their Gmail)" or "Sent from office@ with Reply-To <address>").
 * Admin settings → ✉️ Auto e-mails: the "Send as staff" status line (a dry Google check — nothing is sent), "Check now",
   and the setup steps.
No popups (no alert / confirm), no new timers that call the server, works on a phone.
Console: _gcApprSend.open(), .state()
Usage: python3 tools/patch_APPRSEND.py [index.html]
"""
import sys
p = sys.argv[1] if len(sys.argv) > 1 else 'index.html'
t = open(p, encoding='utf-8').read()
MARK = '/* patch APPRSEND'
if MARK in t:
    print('APPRSEND: already patched'); sys.exit(0)

def rep(name, old, new, count=1):
    global t
    n = t.count(old)
    assert n == count, 'APPRSEND %s: expected %d, found %d' % (name, count, n)
    t = t.replace(old, new)

JS = r'''<script id="gc-patch-apprsend">
/* patch APPRSEND — ✉️ Auto e-mails (make one in a few taps; each time it fires → a draft on ✅ Approvals) and "Will send from" on
   those drafts: Send goes from the job's PM / the employee's own Gmail (else office@ with Reply-To them). tools/patch_APPRSEND.py,
   docs/AUTO-EMAILS.md. Console: _gcApprSend */
(function(W, D){
'use strict';
if (W.__GC_PATCH_APPRSEND__) return; W.__GC_PATCH_APPRSEND__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC APPRSEND]', e && e.message || e); } catch (x) {} }
var FN = '/.netlify/functions/auto-emails';
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: t.slice(0, 160) }; } j.__status = r.status; return j; }); }, function(){ return { ok: false, error: 'No connection — try again.', __status: 0 }; });
}
var S = { list: null, at: 0, form: null, msg: '', busy: false, info: {}, pick: {}, status: null, fields: null, sampleTo: [] };
var TRIG = { status: 'The job’s status becomes…', date: 'Days before / after a date', est_noanswer: 'Estimate sent, no answer after N days', new_lead: 'A new lead comes in' };
var FIELDS = { startDate: 'start date', completionDate: 'completion date', invoiceDue: 'invoice due date' };
var TO = { customer: 'The customer', gc: 'The GC contact', sub: 'Each sub on the job', supplier: 'Each supplier on the job' };
var MERGE = ['customer_first', 'customer_name', 'job_name', 'address', 'pm_name', 'pm_phone', 'pm_email', 'start_date', 'completion_date', 'invoice_number', 'invoice_due', 'invoice_balance', 'recipient_name', 'portal_link', 'today'];
var MLBL = { customer_first: 'Customer first name', customer_name: 'Customer name', job_name: 'Job name', address: 'Address', pm_name: 'PM name', pm_phone: 'PM phone', pm_email: 'PM e-mail', start_date: 'Start date', completion_date: 'Completion date', invoice_number: 'Invoice #', invoice_due: 'Invoice due', invoice_balance: 'Balance', recipient_name: 'Their name', portal_link: 'Portal link', today: 'Today' };
var SAMPLE = { customer_first: 'Pat', customer_name: 'Pat Sample', job_name: 'Sample Roof Job', address: '123 Main St, Memphis TN', pm_name: 'Your PM', pm_phone: '901-585-0944', pm_email: 'pm@grayco-cs.com', start_date: 'January 12, 2027', completion_date: 'February 2, 2027', invoice_number: '1042', invoice_due: 'January 30, 2027', invoice_balance: '$1,250.00', recipient_name: 'Pat Sample', portal_link: '[Open my project page]', today: '' };

/* ── the item on ✅ Approvals ── */
function itemOf(id){ try { var c = W._gcCustApprovals ? W._gcCustApprovals() : null; return arr(c && c.all).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; } catch (e) { return null; } }
function senderOf(x){
  if (x.sendAs && x.sendAs.email) return { name: s(x.sendAs.name), email: low(x.sendAs.email), picked: true };
  if (x.sendFrom && x.sendFrom.email) return { name: s(x.sendFrom.name), email: low(x.sendFrom.email) };
  if (/@grayco-cs\.com$/i.test(s(x.pmEmail)) && !/^(office|billing|news|portal)@/i.test(s(x.pmEmail))) return { name: s(x.pm), email: low(x.pmEmail) };
  return { name: 'GrayCo office', email: 'office@grayco-cs.com' };
}
function fromHtml(id, where){
  var x = itemOf(id); if (!x || s(x.kind) !== 'autoemail') return '';
  var k = esc(x.id);
  if (x.sentAs && x.sentAs.at) {
    var a = x.sentAs;
    return '<div class="gc-aps-from sent" data-aps-id="' + k + '">' + (a.via === 'gmail' ? '✉️ Sent from <b>' + esc(a.fromName || a.from) + '</b> &lt;' + esc(a.from) + '&gt; — from their own Gmail (in their Sent folder)'
      : '✉️ Sent from ' + esc(a.from || 'office@grayco-cs.com') + ' with Reply-To <b>' + esc(a.replyTo) + '</b>' + (a.why ? ' <span class="gc-aps-why">(' + esc(a.why) + ')</span>' : '')) + (a.approvedBy ? ' · approved by ' + esc(a.approvedBy) : '') + '</div>';
  }
  var f = senderOf(x), box = S.pick[x.id];
  var h = '<div class="gc-aps-from" data-aps-id="' + k + '">✉️ Will send from: <b>' + esc(f.name || f.email) + '</b> <span class="gc-aps-addr">&lt;' + esc(f.email) + '&gt;</span>'
    + (x.status === 'waiting' ? ' <button type="button" class="gc-aps-b" data-aps-change="' + k + '">Change</button>' : '');
  if (box) {
    if (box.loading) h += '<div class="gc-aps-pick">Loading…</div>';
    else if (box.err) h += '<div class="gc-aps-pick gc-aps-err">' + esc(box.err) + '</div>';
    else h += '<div class="gc-aps-pick"><select data-aps-sel="' + k + '" aria-label="Send from">' + arr(box.choices).map(function(c){ return '<option value="' + esc(c.email) + '"' + (c.email === (box.cur || f.email) ? ' selected' : '') + '>' + esc(c.name) + ' — ' + esc(c.email) + '</option>'; }).join('') + '</select>'
      + '<button type="button" class="gc-aps-b go" data-aps-save="' + k + '">Use this sender</button><button type="button" class="gc-aps-b" data-aps-x="' + k + '">Cancel</button>' + (box.msg ? '<span class="gc-aps-msg">' + esc(box.msg) + '</span>' : '') + '</div>';
  }
  return h + '<div class="gc-aps-note">Send goes from their own Gmail (replies come back to them). If Google does not allow it yet, it goes from office@ with Reply-To them.</div></div>';
}
function repaint(){
  try { if (W._gcAp2Refresh) W._gcAp2Refresh(); else if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) { warn(e); }
  try { D.querySelectorAll('[data-aps-id]').forEach(function(n){ var id = n.getAttribute('data-aps-id'), h = fromHtml(id); if (h) { var w = D.createElement('div'); w.innerHTML = h; if (w.firstChild) n.replaceWith(w.firstChild); } }); } catch (e) { warn(e); }
}
function wrapRow(){
  var f = W._gcAutoApRowHtml; if (S.rowWrapped || (f && f.__aps)) return; S.rowWrapped = true;   /* once: another patch may wrap ours later */
  var w = function(r){ var h = ''; try { h = typeof f === 'function' ? s(f.apply(this, arguments)) : ''; } catch (e) { warn(e); } try { if (r && r.src === 'queue') h = fromHtml(r.id) + h; } catch (e) { warn(e); } return h; };
  w.__aps = true; try { Object.keys(f || {}).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {} W._gcAutoApRowHtml = w;
}
function wrapBanner(){
  var f = W._gcAutoApBanner; if (S.banWrapped || (f && f.__aps)) return; S.banWrapped = true;
  var w = function(){ var h = ''; try { h = typeof f === 'function' ? s(f.apply(this, arguments)) : ''; } catch (e) { warn(e); }
    return h + '<div class="gc-aps-bar"><button type="button" class="gc-aps-b go" data-aps-open="1">✉️ Auto e-mails</button><span>Make an automatic e-mail — each time it fires it waits here as a draft, and Send goes from the PM’s own e-mail.</span></div>'; };
  w.__aps = true; W._gcAutoApBanner = w;
}
function hook(){ wrapRow(); wrapBanner(); addAdmin(); }
/* the Open / Edit view: put the From line under the title */
try {
  new MutationObserver(function(){
    var ov = D.getElementById('_gcAp2Prev'); if (!ov || ov.querySelector('[data-aps-id]')) return;
    var h = fromHtml(ov.__id); if (!h) return;
    var at = ov.querySelector('._ap2PvEdited'); if (!at) return;
    var w = D.createElement('div'); w.innerHTML = h; at.parentNode.insertBefore(w.firstChild, at.nextSibling);
  }).observe(D.documentElement, { childList: true, subtree: true });
} catch (e) { warn(e); }

function changeOpen(id){
  S.pick[id] = { loading: true }; repaint();
  post({ op: 'sendas_info', id: id }).then(function(j){
    if (!j.ok) S.pick[id] = { err: j.error || 'Could not load the staff list.' };
    else if (!j.canChange) S.pick[id] = { err: 'Only an admin, the office or the job’s PM can change who it is from.' };
    else S.pick[id] = { choices: j.choices, cur: j.sender && j.sender.email };
    repaint();
  });
}
function changeSave(id, email){
  var b = S.pick[id] || {}; b.msg = 'Saving…'; S.pick[id] = b; repaint();
  post({ op: 'sendas', id: id, email: email }).then(function(j){
    if (j.ok && j.item) {
      try { var x = itemOf(id); if (x) { x.sendAs = j.item.sendAs; x.updatedAt = j.item.updatedAt; x.log = j.item.log; } } catch (e) {}
      delete S.pick[id]; toast('✉️ It will send from ' + s(j.sender && j.sender.name) + '.');
    } else { b.msg = '⚠ ' + (j.error || 'Not saved.'); }
    repaint();
  });
}
function toast(t, bad){
  try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(t, bad); } catch (e) {}
  try { var n = D.createElement('div'); n.setAttribute('role', 'status'); n.className = 'gc-aps-toast' + (bad ? ' bad' : ''); n.textContent = t; D.body.appendChild(n); later(function(){ n.remove(); }, 3500); } catch (e) {}
}

/* ── ✉️ Auto e-mails (the maker) ── */
function load(){ S.busy = true; return post({ op: 'list' }).then(function(j){ S.busy = false; if (j.ok) { S.list = j; S.at = Date.now(); } else S.msg = '⚠ ' + (j.error || 'Could not load.'); paint(); return j; }); }
function trigSay(r){
  var t = r.trigger || {};
  if (t.type === 'status') return 'When the job’s status becomes “' + s(t.status) + '”';
  if (t.type === 'date') return (t.days ? t.days + ' day' + (t.days === 1 ? '' : 's') + ' ' + t.dir + ' ' : 'On ') + 'the ' + (FIELDS[t.field] || t.field);
  if (t.type === 'est_noanswer') return t.days + ' days after the estimate was sent, still not signed';
  if (t.type === 'new_lead') return 'When a new lead comes in';
  return '';
}
function appliesSay(r){ var a = r.applies || {}; if (arr(a.pids).length) return arr(a.pids).length + ' picked job' + (a.pids.length === 1 ? '' : 's'); if (arr(a.jobTypes).length) return 'Job types: ' + a.jobTypes.join(', '); return r.pmOnly ? 'All my jobs' : 'All jobs'; }
function ruleCard(r){
  var st = r.status, k = esc(r.id), st2 = r.stats || {};
  return '<div class="gc-aps-rule ' + esc(st) + '"><div class="gc-aps-rt"><b>' + esc(r.name) + '</b><span class="gc-aps-st ' + esc(st) + '">' + (st === 'active' ? '● On' : st === 'paused' ? '⏸ Paused' : '🗄 Archived') + '</span></div>'
    + '<div class="gc-aps-rl">⏰ ' + esc(trigSay(r)) + ' · 📨 ' + esc(TO[r.to] || r.to) + ' · 🏗 ' + esc(appliesSay(r)) + '</div>'
    + '<div class="gc-aps-rl">✉️ ' + esc(r.subject) + '</div>'
    + '<div class="gc-aps-rl gc-aps-cnt">Fired ' + (+st2.fired || 0) + ' · sent ' + (+st2.sent || 0) + (r.createdBy ? ' · made by ' + esc(r.createdBy.name) : '') + '</div>'
    + (r.canManage && st !== 'archived' ? '<div class="gc-aps-acts"><button type="button" class="gc-aps-b" data-aps-edit="' + k + '">✏️ Edit</button>'
      + (st === 'active' ? '<button type="button" class="gc-aps-b" data-aps-st="pause" data-id="' + k + '">⏸ Pause</button>' : '<button type="button" class="gc-aps-b" data-aps-st="resume" data-id="' + k + '">▶ Resume</button>')
      + '<button type="button" class="gc-aps-b" data-aps-st="archive" data-id="' + k + '">🗄 Archive</button></div>' : '')
    + '</div>';
}
function blankForm(){ return { name: '', trigger: { type: 'date', field: 'startDate', dir: 'before', days: 2, status: '' }, to: 'customer', subject: '', body: 'Hi {{customer_first}},\n\n\n\n{{pm_name}}\nGrayCo Construction Services', applies: { jobTypes: [], pids: [] }, sample: '' }; }
function formHtml(){
  var f = S.form, L = S.list || {}, t = f.trigger;
  var opt = function(v, l, cur){ return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(l) + '</option>'; };
  var h = '<div class="gc-aps-form"><h3>' + (f.id ? '✏️ Edit auto e-mail' : '＋ New auto e-mail') + '</h3>'
    + '<label class="gc-aps-l">Name<input data-aps-f="name" value="' + esc(f.name) + '" placeholder="e.g. 2 days before start — what to expect"></label>'
    + '<label class="gc-aps-l">When<select data-aps-f="trigger.type">' + Object.keys(TRIG).map(function(k){ return opt(k, TRIG[k], t.type); }).join('') + '</select></label>';
  if (t.type === 'status') h += '<label class="gc-aps-l">Status<select data-aps-f="trigger.status">' + opt('', '— pick —', t.status) + arr(L.statuses).map(function(v){ return opt(v, v, t.status); }).join('') + '</select></label>';
  if (t.type === 'date') h += '<div class="gc-aps-row"><input type="number" min="0" max="365" data-aps-f="trigger.days" value="' + esc(t.days) + '" aria-label="Days"><select data-aps-f="trigger.dir">' + opt('before', 'days before', t.dir) + opt('after', 'days after', t.dir) + '</select><select data-aps-f="trigger.field">' + Object.keys(FIELDS).map(function(k){ return opt(k, 'the ' + FIELDS[k], t.field); }).join('') + '</select></div>';
  if (t.type === 'est_noanswer') h += '<div class="gc-aps-row"><input type="number" min="1" max="365" data-aps-f="trigger.days" value="' + esc(t.days) + '" aria-label="Days"><span>days after it was sent</span></div>';
  h += '<label class="gc-aps-l">To<select data-aps-f="to">' + Object.keys(TO).filter(function(k){ return !(t.type === 'new_lead' || t.type === 'est_noanswer') || k === 'customer'; }).map(function(k){ return opt(k, TO[k], f.to); }).join('') + '</select></label>';
  if (t.type !== 'new_lead') {
    h += '<div class="gc-aps-l">Which jobs <span class="gc-aps-hint">(nothing ticked = ' + (L.me && !L.me.admin && !L.me.office ? 'all my jobs' : 'all jobs') + ')</span><div class="gc-aps-chips">' + arr(L.jobTypes).map(function(v){ return '<label class="gc-aps-chip"><input type="checkbox" data-aps-jt="' + esc(v) + '"' + (arr(f.applies.jobTypes).indexOf(v) >= 0 ? ' checked' : '') + '> ' + esc(v) + '</label>'; }).join('') + '</div>'
      + '<select multiple size="4" data-aps-f="applies.pids" aria-label="Picked jobs">' + arr(L.jobs).map(function(j){ return '<option value="' + esc(j.id) + '"' + (arr(f.applies.pids).indexOf(j.id) >= 0 ? ' selected' : '') + '>' + esc(j.name) + '</option>'; }).join('') + '</select></div>';
  }
  h += '<label class="gc-aps-l">Subject<input data-aps-f="subject" value="' + esc(f.subject) + '" placeholder="e.g. Your project starts {{start_date}}"></label>'
    + '<label class="gc-aps-l">Message<textarea rows="8" data-aps-f="body">' + esc(f.body) + '</textarea></label>'
    + '<div class="gc-aps-chips">' + MERGE.filter(function(m){ return f.to === 'customer' || !/^customer_|portal_link/.test(m); }).map(function(m){ return '<button type="button" class="gc-aps-chip" data-aps-ins="' + m + '">+ ' + esc(MLBL[m]) + '</button>'; }).join('') + '</div>'
    + '<div class="gc-aps-pv"><div class="gc-aps-pvh">👁 Preview <select data-aps-f="sample" aria-label="Preview for job">' + opt('', 'sample job', f.sample) + arr(L.jobs).map(function(j){ return opt(j.id, j.name, f.sample); }).join('') + '</select></div><div data-aps-pv="1">' + pvHtml() + '</div></div>'
    + '<div class="gc-aps-note">Each time it fires, one draft per person waits on ✅ Approvals — nothing goes out by itself. Send goes from the job’s PM’s own e-mail. Events from before it was made never fire.' + (L.live ? '' : ' It starts firing at go-live (' + esc(L.goLiveDay || 'Jan 1') + ').') + (L.paused ? ' ⏸ Data-entry mode is on: drafts are made, Send is held until it ends.' : '') + '</div>'
    + '<div class="gc-aps-acts"><button type="button" class="gc-aps-b go big" data-aps-save-rule="1">💾 Save</button><button type="button" class="gc-aps-b big" data-aps-cancel="1">Cancel</button><span class="gc-aps-msg" data-aps-fmsg="1">' + esc(S.msg) + '</span></div></div>';
  return h;
}
function mergeLocal(tpl){ var F = S.fields || SAMPLE, to = S.form && S.form.to; return s(tpl).replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, function(m, k){ k = low(k); if (to !== 'customer' && /^customer_|portal_link/.test(k)) return ''; if (k === 'portal_link') return F.portal_link ? '[Open my project page]' : ''; return F[k] != null ? s(F[k]) : ''; }); }
function pvHtml(){
  var f = S.form; if (!f) return '';
  return '<div class="gc-aps-pvto">To: ' + esc(S.fields ? (S.sampleTo.join(', ') || '(no address on this job — it would be skipped)') : '(the ' + (TO[f.to] || '').toLowerCase().replace(/^the /, '') + ')') + '</div>'
    + '<div class="gc-aps-pvs">' + esc(mergeLocal(f.subject) || '(subject)') + '</div><div class="gc-aps-pvb">' + esc(mergeLocal(f.body)) + '</div>';
}
function paint(){
  var ov = D.getElementById('gc-aps-ov'); if (!ov) return;
  var L = S.list, body = ov.querySelector('.gc-aps-body');
  if (!L) { body.innerHTML = '<div class="gc-aps-note">' + esc(S.msg || 'Loading…') + '</div>'; return; }
  if (S.form) { body.innerHTML = formHtml(); return; }
  var rules = arr(L.rules), act = rules.filter(function(r){ return r.status !== 'archived'; }), arc = rules.filter(function(r){ return r.status === 'archived'; });
  body.innerHTML = (L.me && L.me.canMake ? '<button type="button" class="gc-aps-b go big" data-aps-new="1">＋ New auto e-mail</button>' : '<div class="gc-aps-note">Owners, the office and PMs make auto e-mails.</div>')
    + (S.msg ? '<div class="gc-aps-msg">' + esc(S.msg) + '</div>' : '')
    + (act.length ? act.map(ruleCard).join('') : '<div class="gc-aps-note">No auto e-mails yet.</div>')
    + (arc.length ? '<details class="gc-aps-arc"><summary>🗄 Archived (' + arc.length + ')</summary>' + arc.map(ruleCard).join('') + '</details>' : '');
}
function open(){
  var ov = D.getElementById('gc-aps-ov');
  if (!ov) {
    ov = D.createElement('div'); ov.id = 'gc-aps-ov'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Auto e-mails');
    ov.innerHTML = '<div class="gc-aps-panel"><div class="gc-aps-head"><b>✉️ Auto e-mails</b><button type="button" class="gc-aps-b" data-aps-close="1" aria-label="Close">✕</button></div><div class="gc-aps-body"></div></div>';
    D.body.appendChild(ov);
  }
  ov.style.display = 'flex'; S.form = null; S.msg = ''; paint(); load();
}
function close(){ var ov = D.getElementById('gc-aps-ov'); if (ov) ov.style.display = 'none'; }
function setF(path, v){ var f = S.form, p = path.split('.'); if (p.length === 2) f[p[0]][p[1]] = v; else f[p[0]] = v; }
function readForm(){
  var ov = D.getElementById('gc-aps-ov'); if (!ov || !S.form) return;
  ov.querySelectorAll('[data-aps-f]').forEach(function(n){ var k = n.getAttribute('data-aps-f');
    if (k === 'applies.pids') S.form.applies.pids = Array.prototype.filter.call(n.options, function(o){ return o.selected; }).map(function(o){ return o.value; });
    else setF(k, k === 'trigger.days' ? Number(n.value) : n.value); });
  S.form.applies.jobTypes = Array.prototype.map.call(ov.querySelectorAll('[data-aps-jt]:checked'), function(n){ return n.getAttribute('data-aps-jt'); });
}
function pvUpdate(){ var b = D.querySelector('#gc-aps-ov [data-aps-pv]'); if (b) b.innerHTML = pvHtml(); }
function sample(pid){
  S.fields = null; S.sampleTo = []; pvUpdate(); if (!pid) return;
  post({ op: 'preview', pid: pid, rule: S.form }).then(function(j){ if (j.ok) { S.fields = j.fields || null; S.sampleTo = arr(j.to); } pvUpdate(); });
}
D.addEventListener('input', function(ev){ var n = ev.target; if (!n || !n.closest || !n.closest('#gc-aps-ov') || !S.form) return; if (n.hasAttribute('data-aps-f') && /^(subject|body|name)$/.test(n.getAttribute('data-aps-f'))) { readForm(); pvUpdate(); } }, true);
D.addEventListener('change', function(ev){
  var n = ev.target; if (!n || !n.closest) return;
  if (n.hasAttribute && n.hasAttribute('data-aps-sel')) { var b = S.pick[n.getAttribute('data-aps-sel')]; if (b) b.cur = n.value; return; }
  if (!n.closest('#gc-aps-ov') || !S.form) return;
  readForm();
  var k = n.getAttribute('data-aps-f');
  if (k === 'sample') { sample(n.value); return; }
  if (k === 'trigger.type' || k === 'to') { if ((S.form.trigger.type === 'new_lead' || S.form.trigger.type === 'est_noanswer')) S.form.to = 'customer'; paint(); return; }
  pvUpdate();
}, true);
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-aps-open],[data-aps-close],[data-aps-new],[data-aps-edit],[data-aps-st],[data-aps-save-rule],[data-aps-cancel],[data-aps-ins],[data-aps-change],[data-aps-save],[data-aps-x],[data-aps-check],[data-aps-adm-open]') : null;
  if (!b) { var ov0 = D.getElementById('gc-aps-ov'); if (ov0 && ev.target === ov0) close(); return; }
  ev.preventDefault(); ev.stopPropagation();
  if (b.hasAttribute('data-aps-open') || b.hasAttribute('data-aps-adm-open')) return open();
  if (b.hasAttribute('data-aps-close')) return close();
  if (b.hasAttribute('data-aps-change')) return changeOpen(b.getAttribute('data-aps-change'));
  if (b.hasAttribute('data-aps-x')) { delete S.pick[b.getAttribute('data-aps-x')]; return repaint(); }
  if (b.hasAttribute('data-aps-save')) { var id = b.getAttribute('data-aps-save'), sel = D.querySelector('[data-aps-sel="' + id.replace(/"/g, '') + '"]'); return changeSave(id, sel ? sel.value : ''); }
  if (b.hasAttribute('data-aps-check')) return check(true);
  if (b.hasAttribute('data-aps-new')) { S.form = blankForm(); S.fields = null; S.msg = ''; return paint(); }
  if (b.hasAttribute('data-aps-edit')) { var r = arr(S.list && S.list.rules).filter(function(x){ return x.id === b.getAttribute('data-aps-edit'); })[0]; if (!r) return; S.form = JSON.parse(JSON.stringify({ id: r.id, name: r.name, trigger: Object.assign({ status: '', field: 'startDate', dir: 'before', days: 0 }, r.trigger), to: r.to, subject: r.subject, body: r.body, applies: { jobTypes: arr(r.applies && r.applies.jobTypes), pids: arr(r.applies && r.applies.pids) }, sample: '' })); S.fields = null; S.msg = ''; return paint(); }
  if (b.hasAttribute('data-aps-cancel')) { S.form = null; S.msg = ''; return paint(); }
  if (b.hasAttribute('data-aps-ins')) {
    readForm(); var ta = D.querySelector('#gc-aps-ov [data-aps-f="body"]'), tag = '{{' + b.getAttribute('data-aps-ins') + '}}';
    if (ta) { var a = ta.selectionStart || ta.value.length, e2 = ta.selectionEnd || a; ta.value = ta.value.slice(0, a) + tag + ta.value.slice(e2); S.form.body = ta.value; try { ta.focus(); ta.selectionStart = ta.selectionEnd = a + tag.length; } catch (x) {} }
    return pvUpdate();
  }
  if (b.hasAttribute('data-aps-save-rule')) {
    readForm(); var m = D.querySelector('#gc-aps-ov [data-aps-fmsg]'); if (m) m.textContent = 'Saving…'; b.disabled = true;
    var rule = Object.assign({}, S.form); delete rule.sample;
    return post({ op: 'save', rule: rule }).then(function(j){ b.disabled = false; if (j.ok) { S.form = null; S.msg = '✓ Saved — it fires from now on.'; load(); } else if (m) m.textContent = '⚠ ' + (j.error || 'Not saved.'); });
  }
  if (b.hasAttribute('data-aps-st')) {
    var op = b.getAttribute('data-aps-st'), rid = b.getAttribute('data-id');
    if (op === 'archive' && b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = '🗄 Tap again to archive'; return; }
    b.disabled = true;
    return post({ op: op, id: rid }).then(function(j){ S.msg = j.ok ? (op === 'pause' ? '⏸ Paused.' : op === 'resume' ? '▶ Back on.' : '🗄 Archived (kept with its history).') : '⚠ ' + (j.error || 'Not saved.'); load(); });
  }
}, true);

/* ── Admin settings → ✉️ Auto e-mails: the "Send as staff" status ── */
function check(force){
  var box = D.getElementById('gc-aps-adm'); if (box) { var st = box.querySelector('[data-aps-stline]'); if (st) st.textContent = 'Checking with Google…'; }
  return post({ op: 'status' }).then(function(j){ S.status = j.ok ? j.check : { say: '⚠ ' + (j.error || 'Could not check.') }; paintAdmin(); });
}
function paintAdmin(){
  var box = D.getElementById('gc-aps-adm'); if (!box) return;
  var c = S.status;
  box.innerHTML = '<div class="gc-aps-st2" data-aps-stline="1">' + (c ? esc(c.say) : 'Send as staff: not checked yet.') + '</div>'
    + '<div class="gc-aps-acts"><button type="button" class="gc-aps-b" data-aps-check="1">Check now (nothing is sent)</button><button type="button" class="gc-aps-b go" data-aps-adm-open="1">✉️ Open Auto e-mails</button></div>'
    + (c && arr(c.setup).length ? '<ol class="gc-aps-setup">' + c.setup.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '');
}
var admAdded = false;
function addAdmin(){
  if (admAdded || typeof W._gcAdmAddSection !== 'function') return;
  admAdded = W._gcAdmAddSection({ id: 'apprsend', after: 'autoappr', ic: '✉️', t: 'Auto e-mails & send as staff', d: 'Automatic e-mails staff make (drafts on ✅ Approvals) and whether Send goes from the person’s own Gmail',
    render: function(el){ el.innerHTML = '<div id="gc-aps-adm" class="gc-aps-adm"></div>'; paintAdmin(); check(); } }) || true;
}

var CSS = '.gc-aps-from{font-size:13px;color:#14532d;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:6px 8px;margin:4px 0;line-height:1.5}.gc-aps-addr{display:inline-block;max-width:100%;overflow-wrap:anywhere}.gc-aps-from.sent{color:#334155;background:#f8fafc;border-color:#e2e8f0}'
  + '.gc-aps-why{color:#64748b}.gc-aps-note{font-size:12px;color:#475569;margin-top:3px}.gc-aps-pick{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}.gc-aps-pick select{max-width:100%;min-height:40px;padding:6px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;background:#fff;color:#111827}'
  + '.gc-aps-err{color:#b91c1c}.gc-aps-msg{font-size:13px;color:#166534;font-weight:700}'
  + '.gc-aps-b{border:1px solid #94a3b8;background:#fff;color:#111827;border-radius:8px;padding:6px 12px;font:700 13px Arial,sans-serif;cursor:pointer;min-height:38px}.gc-aps-b.go{background:#16a34a;border-color:#16a34a;color:#fff}.gc-aps-b.big{min-height:46px;font-size:15px;padding:10px 16px}.gc-aps-b:disabled{opacity:.6}'
  + '.gc-aps-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px;color:#14532d;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:8px 10px;margin:6px 0 10px}'
  + '#gc-aps-ov{position:fixed;inset:0;z-index:100260;background:rgba(0,0,0,.5);display:none;align-items:flex-start;justify-content:center;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:calc(10px + env(safe-area-inset-top,0px)) 10px 24px;box-sizing:border-box;font-family:Arial,Helvetica,sans-serif}'
  + '.gc-aps-panel{background:#fff;color:#111827;border-radius:14px;max-width:720px;width:100%;padding:14px;box-sizing:border-box}.gc-aps-head{display:flex;justify-content:space-between;align-items:center;font-size:18px;margin-bottom:10px}'
  + '.gc-aps-rule{border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin:10px 0}.gc-aps-rule.paused{background:#f8fafc}.gc-aps-rule.archived{opacity:.75}.gc-aps-rt{display:flex;justify-content:space-between;gap:8px;font-size:15px}.gc-aps-st{font-size:12px;font-weight:700;color:#15803d}.gc-aps-st.paused{color:#b45309}.gc-aps-st.archived{color:#64748b}'
  + '.gc-aps-rl{font-size:13px;color:#334155;margin-top:4px;word-break:break-word}.gc-aps-cnt{color:#64748b}.gc-aps-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:center}'
  + '.gc-aps-form h3{margin:4px 0 8px;font-size:17px}.gc-aps-l{display:block;font-size:12px;font-weight:700;color:#475569;margin:10px 0 0}.gc-aps-l input,.gc-aps-l select,.gc-aps-l textarea,.gc-aps-form select[multiple]{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px;border:1px solid #cbd5e1;border-radius:8px;font-size:15px;color:#111827;background:#fff;font-family:inherit}'
  + '.gc-aps-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px}.gc-aps-row input{width:80px;padding:9px;border:1px solid #cbd5e1;border-radius:8px;font-size:15px}.gc-aps-row select{padding:9px;border:1px solid #cbd5e1;border-radius:8px;font-size:15px;background:#fff;color:#111827;max-width:100%}'
  + '.gc-aps-hint{font-weight:400;color:#64748b}.gc-aps-chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.gc-aps-chip{border:1px solid #cbd5e1;background:#f8fafc;color:#111827;border-radius:16px;padding:5px 10px;font:600 12.5px Arial,sans-serif;cursor:pointer;min-height:32px;display:inline-flex;align-items:center;gap:4px}'
  + '.gc-aps-pv{border:1px dashed #94a3b8;border-radius:10px;padding:10px;margin-top:10px;background:#fafafa}.gc-aps-pvh{font-size:12px;font-weight:700;color:#475569;display:flex;gap:6px;align-items:center;flex-wrap:wrap}.gc-aps-pvh select{padding:6px;border:1px solid #cbd5e1;border-radius:8px;max-width:100%;background:#fff;color:#111827}'
  + '.gc-aps-pvto{font-size:12px;color:#475569;margin-top:6px}.gc-aps-pvs{font-weight:700;margin:6px 0}.gc-aps-pvb{white-space:pre-wrap;font-size:14px;line-height:1.5}'
  + '.gc-aps-arc summary{cursor:pointer;font-weight:700;color:#475569;margin-top:12px}.gc-aps-adm{display:flex;flex-direction:column;gap:8px;font-size:14px;color:#111827}.gc-aps-st2{font-weight:700}.gc-aps-setup{font-size:13px;color:#334155;padding-left:18px}'
  + '.gc-aps-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100400;background:#166534;color:#fff;padding:10px 14px;border-radius:10px;font:700 14px Arial,sans-serif}.gc-aps-toast.bad{background:#b91c1c}';
try { var st = D.createElement('style'); st.id = 'gc-aps-css'; st.textContent = CSS; (D.head || D.documentElement).appendChild(st); } catch (e) {}

hook();
[0, 2500, 8000, 20000].forEach(function(ms){ later(hook, ms); });   /* local only: re-wrap the hooks after the page's own patches load */
W._gcApprSend = { open: open, close: close, fromHtml: fromHtml, senderOf: senderOf, merge: mergeLocal, state: function(){ return S; }, hook: hook };
try { console.log('[GC] patch APPRSEND: ✉️ Auto e-mails (drafts on ✅ Approvals; Send goes from the PM’s own Gmail) — _gcApprSend'); } catch (e) {}
})(window, document);
</script>
'''

ANCHOR = """try { console.log('[GC] patch AUTOAPPROVE: approvals nobody answers go out by themselves from ' + startL(cfg()) + ' (⏸ Hold stops one) — _gcAutoAp'); } catch (e) {}
})(window, document);
</script>
"""
rep('script', ANCHOR, ANCHOR + JS)
open(p, 'w', encoding='utf-8').write(t)
print('APPRSEND: patched')
