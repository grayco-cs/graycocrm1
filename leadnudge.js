/* leadnudge.js — patch NUDGEPM (owner 12/14, on the "🚨 Leads at risk" card: "need to be able to nudge the PM a notification").
   Loaded by index.html (tools/patch_NUDGEPM.py). The sending and every rule live on the server (netlify/functions/lead-nudge.js →
   _lib/leadnudge.js: staff only, staff quiet hours, one nudge per lead every 4 hours, the log, texts only when the PM opted in).
   This page:
     · on each row of 🚨 Leads at risk (Leads page + GrayCo Field home; LEADWATCH's rowHtml asks rowBtn()): "🔔 Nudge <PM first name>",
       "Nudged 2h ago" for 4 hours after one, or "👤 Assign PM" when nobody has it; the card header asks allBtn(): "🔔 Nudge all (N)";
     · on the lead page (the drawer), under "Assigned to", when the lead is at risk: the same button (or Assign PM) + the nudge log;
     · a tap opens a small in-page sheet: what the PM will read, one optional line of note, Send / Cancel (no pop-ups);
     · after a send: the nudge is saved on the lead (lwNudge + lwNudgeLog: who, when, to whom, the note — never in the lead's activity,
       so it never counts as "contacted"), and the answer is shown ("Steven got a phone notification" / "Quiet hours — Steven will get it
       at 7 AM");
     · the PM's To-Do: the CRM's own 👉 Nudge To-Do (patch NUDGE) is added too when the sender may give To-Dos (admins / office).
   No timer polls anything: everything happens on a tap, a repaint the page already does, or a change to the lead page (MutationObserver).
   Console / tests: _gcNudgePM.state(), .open(leadId), .openAll() */
(function(){
'use strict';
if (window._gcNudgePM) return;
var W = window, D = document, FN = '/.netlify/functions/lead-nudge', GAP_MS = 4 * 3600e3, NOTE_MAX = 120;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function now(){ var t = +W.__GC_LW_NOW__; return isFinite(t) && t > 0 ? t : Date.now(); }
function first(n){ n = s(n); if (/@/.test(n)) n = n.split('@')[0].replace(/[._-]+/g, ' '); var f = n.split(/\s+/)[0] || ''; return f ? f[0].toUpperCase() + f.slice(1) : ''; }
function agoLabel(ms){ var m = Math.max(0, Math.round(ms / 60e3)); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.floor(m / 60); return h < 48 ? h + 'h ago' : Math.floor(h / 24) + ' days ago'; }

/* ── who is looking (roles, never names) ── */
function user(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u && (u.name || u.email)) return u; } } catch (e) {} try { var j = JSON.parse(localStorage.getItem('grayco_user') || '{}'); if (j && typeof j === 'object') return j; } catch (e) {} return {}; }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
function myEmail(){ try { var e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); if (e) return e; } catch (e) {} return low(user().email); }
function myName(){ return s(user().name); }
function staff(){ if (vas()) return false; var u = user(); if (!(u.name || u.email)) return false; return !/^(crew|sub|subcontractor|customer)$/i.test(s(u.role)); }
/* NUDGETEXT (owner 12/16: "only admin can nudge"): 📌 Follow up is for the admin role only (gc_staff — never a name); 👤 Assign PM stays for staff */
function admin(){ if (!staff()) return false; try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }

/* ── the lead ── */
function leads(){ return arr(W._crm && W._crm.leads); }
function leadOf(id){ id = s(id); return leads().filter(function(l){ return l && s(l.id) === id; })[0] || null; }
function C(){ return W._gcLeadWatchCore || (W._gcLeadWatch && W._gcLeadWatch.core) || null; }
function assignee(l){ return s(l && (l.pm || l.estimator || l.apm)); }
function assigneeEmail(l){ l = obj(l); return low(s(l.pm) ? l.pmEmail : s(l.estimator) ? l.estimatorEmail : l.apmEmail); }
function leadName(l){ l = obj(l); var c = obj(l.contact), ex = obj(l.leadExtra); return (s(c.name) || s(l.contactName) || s(ex.contactName) || s(l.client) || s(l.name || l.title) || 'Lead').slice(0, 50); }
function mine(l){ var e = myEmail(), n = low(myName()), ae = assigneeEmail(l), an = low(assignee(l)); return !!((e && ae && e === ae) || (n && an && n === an)); }
function riskOf(l){ try { if (W._gcLeadWatch && typeof W._gcLeadWatch.risk === 'function') return W._gcLeadWatch.risk(l); } catch (e) {} try { var c = C(); return c ? c.risk(l, now(), { maxDays: c.CARD_DAYS }) : null; } catch (e) { return null; } }
function ageOf(l, r){ var c = C(); r = r || riskOf(l); try { if (r && c) return c.ago(r.h); } catch (e) {} return ''; }

/* ── the last nudge: this page's memory + the lead's own log (every computer) ── */
var MEM = {};
function lastOf(l){ var id = s(l && l.id), a = MEM[id] || null, b = obj(l && l.lwNudge); if (!s(b.at)) b = null; if (!a) return b; if (!b) return a; return s(a.at) >= s(b.at) ? a : b; }
function recent(l){ var x = lastOf(l); return x && now() - Date.parse(x.at) < GAP_MS ? x : null; }

/* ── the buttons (LEADWATCH's card asks for them) ── */
var B = 'min-height:36px;padding:0 12px;border-radius:9px;font:700 13px Inter,Arial,sans-serif;cursor:pointer;';
function rowBtn(l, r){
  if (!staff() || !l) return '';
  r = r || riskOf(l);
  var id = esc(l.id);
  if (!assignee(l)) return '<button type="button" data-ng-assign="' + id + '" title="Nobody has this lead yet — pick the PM" style="' + B + 'border:1px solid #c2410c;background:#fff7ed;color:#9a3412">👤 Assign PM</button>';
  if (mine(l) || !admin()) return '';
  var x = recent(l);
  if (x) return '<span data-ng-done="' + id + '" title="' + esc('Followed up by ' + s(x.by) + (x.note ? ' — “' + s(x.note) + '”' : '') + '. One follow-up per lead every 4 hours.') + '" style="display:inline-flex;align-items:center;min-height:36px;padding:0 10px;border-radius:9px;border:1px dashed #cbd5e1;background:#f8fafc;color:#475569;font:700 12.5px Inter,Arial,sans-serif">📌 Followed up ' + esc(agoLabel(now() - Date.parse(x.at))) + '</span>';
  return '<button type="button" data-ng-open="' + id + '" title="Send ' + esc(assignee(l)) + ' a phone notification + an inbox card about this lead" style="' + B + 'border:1px solid #b45309;background:#fffbeb;color:#92400e">📌 Follow up – ' + esc(first(assignee(l))) + '</button>';
}
function allPick(L){ return arr(L).map(function(z){ return z && z.l ? z : { l: z, r: riskOf(z) }; }).filter(function(z){ return z.l && assignee(z.l) && !mine(z.l) && !recent(z.l); }); }
var LASTL = [];
function allBtn(L){
  if (!admin()) return '';
  LASTL = arr(L); var n = allPick(L).length;
  if (!n) return '';
  return '<button type="button" data-ng-all="1" title="One notification per PM listing their leads (leads followed up in the last 4 hours are left out)" style="' + B + 'min-height:32px;border:1px solid #b45309;background:#fffbeb;color:#92400e;font-size:12.5px">📌 Follow up all (' + n + ')</button>';
}

/* ── quiet hours hint (the server decides; this only warns before sending) ── */
function chi(){ try { var p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false, weekday: 'short' }).formatToParts(new Date(now())); var o = {}; p.forEach(function(x){ o[x.type] = x.value; }); return { h: parseInt(o.hour, 10) % 24, wd: o.weekday }; } catch (e) { var d = new Date(now() - 6 * 3600e3); return { h: d.getUTCHours(), wd: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()] }; } }
function quietNow(){ var c = chi(); return c.wd === 'Sat' || c.wd === 'Sun' || c.h >= 18 || c.h < 7; }
function quietWhen(){ var c = chi(); return c.wd === 'Sat' || c.wd === 'Sun' || (c.wd === 'Fri' && c.h >= 18) ? 'Monday 7 AM' : '7 AM'; }

/* ── the sheet ── */
var SH = null;
function css(){
  if (D.getElementById('gc-ng-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ng-css';
  st.textContent = '#gc-ng{position:fixed;inset:0;z-index:2147483100;background:rgba(15,23,42,.45);display:flex;align-items:flex-end;justify-content:center;font:14px/1.45 Inter,Arial,sans-serif;color:#0f172a}'
    + '@media(min-width:700px){#gc-ng{align-items:center}}'
    + '#gc-ng .ng-w{background:#fff;width:100%;max-width:520px;border-radius:16px 16px 0 0;padding:16px 16px 18px;box-sizing:border-box;box-shadow:0 10px 40px rgba(0,0,0,.25);max-height:90vh;overflow:auto}'
    + '@media(min-width:700px){#gc-ng .ng-w{border-radius:14px}}'
    + '#gc-ng h3{margin:0 0 8px;font-size:17px}#gc-ng .ng-msg{background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:10px 12px;margin:0 0 10px}'
    + '#gc-ng .ng-q{background:#eef2ff;border:1px solid #c7d2fe;color:#3730a3;border-radius:10px;padding:8px 12px;margin:0 0 10px;font-size:13px}'
    + '#gc-ng label{display:block;font-weight:700;font-size:13px;margin:0 0 4px}#gc-ng input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:9px;padding:10px 12px;font:14px Inter,Arial,sans-serif}'
    + '#gc-ng .ng-bs{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#gc-ng .ng-b{min-height:42px;padding:0 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;font:700 14px Inter,Arial,sans-serif;cursor:pointer}'
    + '#gc-ng .ng-b.go{background:#b45309;border-color:#b45309;color:#fff}#gc-ng .ng-b[disabled]{opacity:.55;cursor:default}#gc-ng .ng-err{color:#b91c1c;font-weight:700;margin-top:8px}'
    + '#gc-ng .ng-pm{border-top:1px solid #f1f5f9;padding:6px 0}#gc-ng .ng-pm b{display:block}#gc-ng .ng-s{color:#475569;font-size:12.5px}'
    + '#gc-ng-toast{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483200;background:#0f172a;color:#fff;border-radius:10px;padding:10px 14px;font:600 13.5px Inter,Arial,sans-serif;max-width:min(92vw,520px);box-shadow:0 6px 24px rgba(0,0,0,.3)}';
  D.head.appendChild(st);
}
function toast(t){ css(); var o = D.getElementById('gc-ng-toast'); if (o) o.remove(); o = D.createElement('div'); o.id = 'gc-ng-toast'; o.setAttribute('role', 'status'); o.textContent = t; D.body.appendChild(o); later(function(){ if (o.parentNode) o.remove(); }, 6000); }
function sender(){ return myName() || first(myEmail()) || 'GrayCo'; }
function msgOf(l, r){ var a = ageOf(l, r); return sender() + ' is asking about ' + leadName(l) + ' — not contacted yet' + (a ? ' (' + a + ')' : '') + '. Tap to open.'; }
function sheetHtml(){
  var h = '<div class="ng-w" role="dialog" aria-label="Follow up with the PM">';
  if (SH.kind === 'one') {
    var l = SH.l, pm = assignee(l);
    h += '<h3>📌 Follow up with ' + esc(pm) + '</h3><div class="ng-s" style="margin:-4px 0 8px">' + esc(pm) + ' gets a phone notification and a card in their inbox with 📞 Call and ✓ Mark contacted.</div>'
      + '<div class="ng-msg">' + esc(msgOf(l, SH.r)) + '</div>';
  } else {
    h += '<h3>📌 Follow up all</h3><div class="ng-s" style="margin:-4px 0 8px">One notification per PM listing their leads, plus an inbox card per lead.</div>';
    h += SH.groups.map(function(g){ return '<div class="ng-pm"><b>' + esc(g.pm) + ' — ' + g.list.length + ' lead' + (g.list.length === 1 ? '' : 's') + '</b><span class="ng-s">' + esc(g.list.map(function(z){ var a = ageOf(z.l, z.r); return leadName(z.l) + (a ? ' (' + a + ')' : ''); }).join(', ')) + '</span></div>'; }).join('');
  }
  if (quietNow()) h += '<div class="ng-q">🌙 Quiet hours for employees (6 PM – 7 AM, weekends). The push waits — the PM will get it at ' + esc(quietWhen()) + '.</div>';
  h += '<label for="gc-ng-note">Short note (optional)</label><input id="gc-ng-note" type="text" maxlength="' + NOTE_MAX + '" placeholder="e.g. Customer called the office again" value="' + esc(SH.note) + '" autocomplete="off">';
  if (SH.err) h += '<div class="ng-err">' + esc(SH.err) + '</div>';
  h += '<div class="ng-bs"><button type="button" class="ng-b go" data-ng-send="1"' + (SH.busy ? ' disabled' : '') + '>' + (SH.busy ? 'Sending…' : SH.kind === 'one' ? '📌 Send follow-up' : '📌 Send ' + SH.groups.length + ' follow-up' + (SH.groups.length === 1 ? '' : 's')) + '</button><button type="button" class="ng-b" data-ng-x="1">Cancel</button></div></div>';
  return h;
}
function paintSheet(){
  css(); var box = D.getElementById('gc-ng');
  if (!SH) { if (box) box.remove(); return; }
  if (!box) { box = D.createElement('div'); box.id = 'gc-ng'; box.setAttribute('data-gc-keep', '1'); D.body.appendChild(box);
    box.addEventListener('input', function(e){ if (e.target && e.target.id === 'gc-ng-note' && SH) SH.note = e.target.value.replace(/[\r\n]+/g, ' ').slice(0, NOTE_MAX); });
    box.addEventListener('keydown', function(e){ if (e.key === 'Escape') { SH = null; paintSheet(); } if (e.key === 'Enter' && e.target && e.target.id === 'gc-ng-note') { e.preventDefault(); go(); } });
    box.addEventListener('click', function(e){ if (e.target === box || (e.target.closest && e.target.closest('[data-ng-x]'))) { SH = null; paintSheet(); return; } if (e.target.closest && e.target.closest('[data-ng-send]')) go(); }); }
  box.innerHTML = sheetHtml();
  var inp = D.getElementById('gc-ng-note'); if (inp && !SH.busy) { try { inp.focus({ preventScroll: true }); } catch (e) {} }
}
function open(id){
  var l = leadOf(id); if (!l || !staff()) return false;
  if (!assignee(l)) { assignPm(id); return false; }
  if (!admin()) return false;   /* NUDGETEXT */
  SH = { kind: 'one', l: l, r: riskOf(l), note: '', busy: false, err: '' }; paintSheet(); return true;
}
function openAll(L){
  if (!admin()) return false;   /* NUDGETEXT */
  var by = {}, groups = [];
  allPick(L || LASTL).forEach(function(z){ var k = low(assigneeEmail(z.l) || assignee(z.l)); if (!by[k]) { by[k] = { pm: assignee(z.l), list: [] }; groups.push(by[k]); } by[k].list.push(z); });
  if (!groups.length) { toast('Every lead with a PM was followed up in the last 4 hours.'); return false; }
  SH = { kind: 'all', groups: groups, note: '', busy: false, err: '' }; paintSheet(); return true;
}
function post(body){
  return W.fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: t.slice(0, 160) }; } j.__status = r.status; return j; }); }, function(){ return { ok: false, error: 'No internet — not sent. Try again.' }; });
}
function slim(l){ l = obj(l); var c = obj(l.contact); return { id: s(l.id), name: s(l.name), pm: s(l.pm), pmEmail: s(l.pmEmail), estimator: s(l.estimator), estimatorEmail: s(l.estimatorEmail), apm: s(l.apm), apmEmail: s(l.apmEmail), contactName: s(l.contactName), contact: { name: s(c.name), phone: s(c.phone) }, phone: s(l.phone), stage: s(l.stage), createdAt: s(l.createdAt), assignedAt: s(l.assignedAt), source: s(l.source) }; }
/* the nudge, kept on the lead (every computer sees "Nudged 2h ago"; never in the activity list — that would count as contacted) */
function keep(rec){
  var x = { at: s(rec.at), by: s(rec.by), byEmail: s(rec.byEmail), to: s(rec.to), toEmail: s(rec.toEmail), note: s(rec.note), push: s(rec.push), heldUntil: s(rec.heldUntil), text: s(rec.text), all: !!rec.all };
  MEM[s(rec.leadId)] = x;
  var f = function(l){ l.lwNudge = x; l.lwNudgeLog = arr(l.lwNudgeLog).concat([x]).slice(-30); };
  try { if (W._gcLeadsHub && typeof W._gcLeadsHub.patchLead === 'function') return Promise.resolve(W._gcLeadsHub.patchLead(s(rec.leadId), f)).catch(function(){ return false; }); } catch (e) {}
  try { if (typeof W._setLeads === 'function') W._setLeads(function(list){ return arr(list).map(function(l){ if (!l || s(l.id) !== s(rec.leadId)) return l; var y = Object.assign({}, l); f(y); y.updatedAt = new Date().toISOString(); return y; }); }); } catch (e) {}
  return Promise.resolve(true);
}
function repaint(){ try { if (W._gcLeadWatch && W._gcLeadWatch.paint) W._gcLeadWatch.paint(); } catch (e) {} drawer(); }
function go(){
  if (!SH || SH.busy) return;
  var note = s(SH.note).slice(0, NOTE_MAX); SH.busy = true; SH.err = ''; paintSheet();
  var body = SH.kind === 'one' ? { op: 'send', leadId: s(SH.l.id), note: note, lead: slim(SH.l) } : { op: 'all', note: note, items: [].concat.apply([], SH.groups.map(function(g){ return g.list.map(function(z){ return { leadId: s(z.l.id), lead: slim(z.l) }; }); })) };
  var kind = SH.kind;
  try { if (admin() && W._gcNudge && typeof W._gcNudge.send === 'function') body.noText = true; } catch (e) {}   /* NUDGETEXT: the To-Do path texts the PM (one text, not two) */
  return post(body).then(function(j){
    if (!SH) return j;
    if (!j || !j.ok) {
      if (j && j.last && j.last.leadId) { MEM[s(j.last.leadId)] = { at: s(j.last.at), by: s(j.last.by), note: s(j.last.note) }; repaint(); }
      SH.busy = false; SH.err = s(j && j.error) || 'Not sent — try again.'; paintSheet(); return j;
    }
    var recs = kind === 'one' ? [j.rec] : arr(j.recs);
    return Promise.all(recs.map(keep)).then(function(){
      var td = todo(recs, note);
      SH = null; paintSheet(); repaint();
      if (kind === 'one') toast('📌 Follow-up sent. ' + s(j.say) + (td ? ' · on ' + first(j.rec.to) + '’s To-Do' : ''));
      else toast('🔔 ' + arr(j.people).length + ' PM' + (arr(j.people).length === 1 ? '' : 's') + ' followed up. ' + arr(j.people).map(function(p){ return s(p.say); }).join(' · ') + (arr(j.skipped).length ? ' · ' + j.skipped.length + ' left out' : ''));
      return j;
    });
  });
}
function assignPm(id){
  var inDrawer = D.getElementById('gcl-drawer');
  var focus = function(){ var sel = D.querySelector('#gcl-drawer select[data-d="assign"]'); if (sel) { try { sel.scrollIntoView({ block: 'center' }); sel.focus(); } catch (e) {} return true; } return false; };
  if (inDrawer && W._gcLeadsHub && W._gcLeadsHub.ui && s(W._gcLeadsHub.ui().open) === s(id) && focus()) return;
  try { if (W._setView) W._setView('leads'); } catch (e) {}
  later(function(){ try { W._gcLeadsHub.open(id); } catch (e) {} later(function(){ if (!focus()) toast('Pick the PM under "Assigned to" on the lead.'); }, 250); }, 300);
}

D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-ng-open],[data-ng-assign],[data-ng-all]') : null; if (!t) return;
  e.preventDefault(); e.stopPropagation();
  if (t.hasAttribute('data-ng-open')) open(t.getAttribute('data-ng-open'));
  else if (t.hasAttribute('data-ng-assign')) assignPm(t.getAttribute('data-ng-assign'));
  else openAll();
}, true);

/* ── the lead page (drawer): under "Assigned to", when it is at risk ── */
function drawerHtml(l){
  var r = riskOf(l), btn = r ? rowBtn(l, r) : '', log = arr(l.lwNudgeLog).slice(-3).reverse();
  if (!btn && !log.length) return '';
  var h = '<div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center">' + (r ? '<span style="font:700 12.5px Inter,Arial,sans-serif;color:#991b1b">🚨 ' + esc(r.k === 'nopm' || r.k === 'nopm24' ? 'No PM yet' : 'Not contacted — ' + ageOf(l, r)) + '</span>' : '') + btn + '</div>';
  if (log.length) h += '<div style="font-size:12px;color:#475569;margin-top:4px">' + log.map(function(x){ return '📌 ' + esc(first(x.by)) + ' followed up with ' + esc(first(x.to)) + ' · ' + esc(agoLabel(now() - Date.parse(x.at))) + (x.note ? ' — “' + esc(x.note) + '”' : '') + (x.push === 'held' ? ' (quiet hours: ' + esc(x.heldUntil || '7 AM') + ')' : ''); }).join('<br>') + '</div>';
  return h;
}
var DOBS = null, BOBS = null;
function drawer(){
  var d = D.getElementById('gcl-drawer'); if (!d) return;
  if (!DOBS && W.MutationObserver) { DOBS = new MutationObserver(function(){ drawer(); }); DOBS.observe(d, { childList: true }); }
  var id = ''; try { id = s(W._gcLeadsHub && W._gcLeadsHub.ui && W._gcLeadsHub.ui().open); } catch (e) {}
  var l = id ? leadOf(id) : null, asg = d.querySelector('.gclu-asg'), box = d.querySelector('[data-ng-box]');
  var h = l && staff() ? drawerHtml(l) : '';
  if (!h || !asg) { if (box) box.remove(); return; }
  if (!box) { box = D.createElement('div'); box.setAttribute('data-ng-box', '1'); box.style.cssText = 'margin:6px 0 2px;padding:8px 10px;border-radius:10px;border:1px solid #fde68a;background:#fffbeb'; }
  if (box.__h !== h) { box.__h = h; box.innerHTML = h; }
  if (box.previousSibling !== asg) asg.parentNode.insertBefore(box, asg.nextSibling);
}
function watchBody(){
  if (BOBS || !W.MutationObserver || !D.body) return;
  BOBS = new MutationObserver(function(){ if (!DOBS && D.getElementById('gcl-drawer')) drawer(); });
  BOBS.observe(D.body, { childList: true });
  drawer();
}
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', watchBody); else watchBody();

/* ── the PM's To-Do: the CRM's own 👉 Nudge To-Do (patch NUDGE, gc_office_tasks kind "nudge" — it stacks "×2" and clears itself when the
   lead's stage / PM changes). Only for those that patch lets give To-Dos (admins / the office); everyone else's nudge is the push + inbox card. */
function todo(recs, note){
  var N = W._gcNudge, full = admin();   /* NUDGETEXT: admins only (the To-Do + the follow-up text come from patch NUDGE's send) */
  if (!N || typeof N.send !== 'function' || !full) return false;
  var d = new Date(now()), day = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2), n = 0;
  arr(recs).forEach(function(r){ try { if (N.send('lead', s(r.leadId), { reason: 'Call the customer', note: s(note), due: day })) n++; } catch (e) {} });
  var t0 = D.getElementById('gcn-toast'); if (t0) t0.remove();   /* one message: ours */
  return n > 0;
}

W._gcNudgePM = { rowBtn: rowBtn, allBtn: allBtn, open: open, openAll: openAll, drawer: drawer, send: go, lastOf: lastOf,
  state: function(){ return { sheet: SH ? { kind: SH.kind, busy: SH.busy, err: SH.err, note: SH.note, n: SH.kind === 'all' ? SH.groups.length : 1 } : null, mem: MEM, quiet: quietNow() }; } };
try { repaint(); } catch (e) {}
})();
