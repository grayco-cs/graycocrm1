/* ============================================================================
   GrayCo — "⚠ CHECK BID DATE" ON THE LEAD + LEAD MESSAGES ON THE LEAD'S THREAD   /biddate.js   (patch BIDDATE)

   Owner 12/14 (a "Job assignments" message in 💬 Messages → "📥 Unsorted — pick a job": "… bid due Sun 11/15/2026 …"):
   "I know that bid date is incorrect."

   A. The bid date. A date the Lead Inbox / plan room / bid documents read (never one a person typed) is checked when the lead is
      shown (biddate-core.js check(): already past when it was read, a weekend / holiday, the year not written, no "bid due" label,
      a pre-bid / RFI / addendum / plan date's words, documents that disagree). A doubtful date is shown as "⚠ Check bid date
      (read as …)" with the sentence it came from and the document; one tap: ✓ It's right (kept on the lead + the Lead Inbox
      item as a person's date — nothing read later overwrites it) or ✏️ Correct it (the lead's own bid-due editor). Nothing stored
      is changed until a person taps.
   B. Messages that belong to a lead (the lead id on the message, its pid, or a "#leads&lead=…" link) are filed on that lead's
      thread — never in "Unsorted — pick a job". The lead pane shows "💬 Messages on this lead"; 💬 Messages lists
      "📋 Lead threads". The Unsorted picker offers leads too ("Pick a job or lead…").

   API: window._gcBidDate = { check(lead), html(lead), dueTxt(lead, txt), leadOf(msg), leadMsgs(leadId), leadMsgsHtml(lead),
        leadThreadsHtml(), leadOpts(), say(msg) }
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcBidDate) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function C(){ return W._gcBidDateCore || null; }
function toast(m){ try { if (typeof W.gcToast === 'function') return W.gcToast(m); if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  var t = D.getElementById('gcbd-toast'); if (!t) { t = D.createElement('div'); t.id = 'gcbd-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1f2937;color:#fff;padding:9px 14px;border-radius:9px;font:600 13px Inter,Arial,sans-serif;z-index:100250;max-width:90vw'; D.body.appendChild(t); }
  t.textContent = m; t.style.display = 'block'; setTimeout(function(){ t.style.display = 'none'; }, 3500); }
function leads(){ var L = []; try { if (typeof W._gcLaLeads === 'function') L = arr(W._gcLaLeads()); } catch (e) {} if (!L.length) try { L = arr((W._crm || {}).leads); } catch (e) {} return L.filter(function(l){ return l && l.id && l.deleted !== true; }); }
function msgs(){ try { return arr(JSON.parse(localStorage.getItem('gc_job_messages') || '[]')); } catch (e) { return []; } }
function css(){
  if (D.getElementById('gcbd-css')) return;
  var st = D.createElement('style'); st.id = 'gcbd-css';
  st.textContent = '.gcbd{border:1px solid #fcd34d;background:#fffbeb;border-radius:10px;padding:8px 10px;margin:6px 0;font-size:13px;color:#78350f;line-height:1.4}'
    + '.gcbd b.h{color:#b45309}.gcbd ul{margin:4px 0 4px 18px;padding:0}.gcbd .src{font-style:italic;color:#92400e;overflow-wrap:anywhere;margin:4px 0}'
    + '.gcbd .bt{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.gcbd button{padding:5px 10px;border-radius:7px;font-weight:700;font-size:12px;cursor:pointer;border:1px solid #d6d3d1;background:#fff;color:#1f2937}'
    + '.gcbd button.ok{border-color:#86efac;color:#166534}.gcbd button.fx{border-color:#fcd34d;color:#92400e}.gcbd-ok{font-size:12px;color:#166534;margin:2px 0}'
    + '.gclm{border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;margin:8px 0;background:#fff}.gclm h4{margin:0 0 6px;font-size:14px}'
    + '.gclm .m{border-top:1px solid #f1f5f9;padding:6px 0;font-size:13px;overflow-wrap:anywhere}.gclm .w{color:#64748b;font-size:11px}'
    + '.gclt{background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;margin:0 0 10px}.gclt summary{cursor:pointer;font-weight:700;color:#334155}'
    + '.gclt .ld{border-top:1px solid #e2e8f0;padding:6px 0}.gclt .ld button{padding:4px 9px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f766e;font-weight:700;cursor:pointer;font-size:12px}';
  D.head.appendChild(st);
}

/* ── A. the bid date ── */
function check(l){ var c = C(); if (!c || !l) return { flag: false, flags: [] }; try { return c.check(l); } catch (e) { return { flag: false, flags: [] }; } }
function dueTxt(l, txt){ var c = check(l); if (!c.flag) return txt; return '⚠ Check bid date (read as ' + C().fmtDay(c.day) + (s(c.due).length > 10 ? ' ' + s(c.due).slice(11, 16) : '') + ')'; }
function html(l){
  if (!l || !l.id) return '';
  var c = check(l); css();
  if (c.confirmed) return '<div class="gcbd-ok" data-gcbd-done="' + esc(l.id) + '">✓ Bid date confirmed' + (c.by ? ' by ' + esc(c.by) : '') + '</div>';
  if (!c.flag) return '';
  var alts = arr(c.alts).map(function(a){ return '<li>' + esc(a.doc || 'another document') + ' says <b>' + esc(C().fmtDay(a.day)) + '</b>' + (a.text ? ': “' + esc(a.text.slice(0, 160)) + '”' : '') + '</li>'; }).join('');
  return '<div class="gcbd" data-gcbd="' + esc(l.id) + '" role="note"><b class="h">⚠ Check bid date</b> — read as <b>' + esc(C().fmtDay(c.day)) + '</b>, not confirmed:'
    + '<ul>' + c.flags.map(function(f){ return '<li>' + esc(f.txt) + '</li>'; }).join('') + '</ul>'
    + (c.sentence ? '<div class="src">From' + (c.doc ? ' ' + esc(c.doc) : '') + ': “' + esc(c.sentence.slice(0, 260)) + '”</div>' : '<div class="src">The words it came from were not kept' + (c.doc ? ' (' + esc(c.doc) + ')' : '') + ' — open the bid documents.</div>')
    + (alts ? '<ul>' + alts + '</ul>' : '')
    + '<div class="bt"><button type="button" class="ok" data-gcbd-ok="' + esc(l.id) + '">✓ It\'s right</button><button type="button" class="fx" data-gcbd-fix="' + esc(l.id) + '">✏️ Correct it</button></div></div>';
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcbd-ok],[data-gcbd-fix]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  var id = b.getAttribute('data-gcbd-ok') || b.getAttribute('data-gcbd-fix'), LA = W._gcLA;
  if (b.hasAttribute('data-gcbd-fix')) { var ok = false; try { ok = !!(LA && LA.edit && LA.edit(id, b)); } catch (e) {} if (!ok) toast('Open the lead to correct the bid date.'); return; }
  if (!LA || typeof LA.confirmDue !== 'function') { toast('Still loading — try again in a moment.'); return; }
  b.disabled = true; b.textContent = 'Saving…';
  Promise.resolve(LA.confirmDue(id)).then(function(r){
    if (r) { toast('✓ Bid date confirmed — it stays as it is.'); var box = b.closest('.gcbd'); if (box) box.outerHTML = '<div class="gcbd-ok">✓ Bid date confirmed</div>'; }
    else { b.disabled = false; b.textContent = '✓ It\'s right'; toast('Could not save — try again.'); }
  });
}, true);

/* ── B. messages that belong to a lead ── */
function normId(id){ id = s(id); return /^LI-/.test(id) ? 'LEADIN-' + id.slice(3) : id.replace(/^lead:/, ''); }
var IX = { at: 0, n: -1, by: {}, jobs: {} };
function leadIndex(){
  var L = leads(); if (Date.now() - IX.at < 2000 && IX.n === L.length) return IX.by;
  var by = {}, jobs = {}; L.forEach(function(l){ by[s(l.id)] = l; if (s(l.inboxId)) { var k = normId(l.inboxId); if (!by[k]) by[k] = l; } });
  try { arr((W._crm || {}).projects).forEach(function(p){ if (p && p.id && p.deleted !== true) jobs[s(p.id)] = 1; }); } catch (e) {}
  IX = { at: Date.now(), n: L.length, by: by, jobs: jobs }; return by;
}
var LINK_RE = /#leads&lead=([A-Za-z0-9%_.:-]+)/;
/* the lead a message belongs to (its id) — '' when none. A lead link while the lead list is not loaded yet still counts. */
function leadOf(m){
  if (!m) return '';
  var by = leadIndex(), have = Object.keys(by).length > 0;
  var isJob = !!IX.jobs[s(m.pid)];
  var cands = [m.onLead, m.leadId, isJob ? '' : m.pid, !isJob && s(m.recKind) === 'lead' ? m.recId : ''];   /* patch MSGONE: a text written to a lead is on that lead */   /* a message on a real job stays on the job */
  var x = LINK_RE.exec(s(m.link)) || LINK_RE.exec(s(m.text)); var fromLink = '';
  if (x) { try { fromLink = decodeURIComponent(x[1]); } catch (e) { fromLink = x[1]; } cands.push(fromLink); }
  for (var i = 0; i < cands.length; i++) {
    var id = normId(cands[i]); if (!id) continue;
    if (by[id]) return s(by[id].id);
    if (by[s(cands[i])]) return s(by[s(cands[i])].id);
  }
  if (!have) { if (s(m.onLead)) return normId(m.onLead); if (s(m.leadId)) return normId(m.leadId); if (fromLink) return normId(fromLink); if (/^(LEADIN-|LI-|lead:)/.test(s(m.pid))) return normId(m.pid); }
  return '';
}
function leadMsgs(id){ id = s(id); return msgs().filter(function(m){ return m && m.id && !m.deleted && leadOf(m) === id; }).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }); }
/* an assignment notice saved before the check: a doubtful date is not repeated as fact */
function say(m){
  var t = s(m && m.text); if (!t || !(m.source === 'job-assign' || m.authorId === 'job-assign')) return t;
  var l = leadIndex()[leadOf(m)]; if (!l) return t;
  return check(l).flag ? t.replace(/bid due (Sun|Mon|Tue|Wed|Thu|Fri|Sat)[^·.]*?(?=\s·|\.\s|$)/, '⚠ bid date needs checking') : t;
}
function who(m){ try { if (typeof W._gcMsgWho === 'function') return W._gcMsgWho(m); } catch (e) {} return s(m.authorName) || 'Message'; }
function rowHtml(m){ return '<div class="m"><b>' + esc(who(m)) + '</b> <span class="w">' + esc(s(m.at).slice(0, 16).replace('T', ' ')) + '</span><div>' + esc(say(m).slice(0, 600)) + '</div></div>'; }
function leadMsgsHtml(l){
  if (!l || !l.id) return ''; var list = leadMsgs(l.id); if (!list.length) return '';
  css();
  return '<section class="px-sec gclm" data-gclm="' + esc(l.id) + '"><h4>💬 Messages on this lead (' + list.length + ')</h4>' + list.slice(-12).map(rowHtml).join('') + '</section>';
}
function leadName(l){ return s(l.name || l.title || l.contactName) || 'Lead'; }
function leadThreadsHtml(keep){   /* patch MSGCLEAR: keep(lead, msgs) → only the leads this person may see (Owner 1: all) */
  var by = {}, order = [];
  msgs().forEach(function(m){ if (!m || !m.id || m.deleted) return; var id = leadOf(m); if (!id) return; if (!by[id]) { by[id] = []; order.push(id); } by[id].push(m); });
  var L = leadIndex(); order = order.filter(function(id){ if (!L[id]) return false; if (typeof keep !== 'function') return true; try { return !!keep(L[id], by[id]); } catch (e) { return false; } });
  if (!order.length) return '';
  css();
  order.sort(function(a, b){ var la = by[a].map(function(m){ return s(m.at); }).sort().pop() || '', lb = by[b].map(function(m){ return s(m.at); }).sort().pop() || ''; return lb.localeCompare(la); });
  return '<details class="gclt" data-gclt="1"><summary>📋 Lead threads (' + order.length + ') — messages about a lead, not a job yet</summary>'
    + order.slice(0, 40).map(function(id){ var l = L[id], list = by[id].sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); });
      return '<div class="ld"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1 1 200px;min-width:0">' + esc(leadName(l)) + '</b><span class="w" style="color:#64748b;font-size:11px">' + list.length + ' message' + (list.length === 1 ? '' : 's') + '</span>'
        + (W._gcMsgOne && W._gcMsgOne.on() ? '<button type="button" data-mo-lead="' + esc(id) + '">💬 Answer</button>' : '')   /* patch MSGONE: text / e-mail / team note to this lead */
        + '<button type="button" data-gclt-open="' + esc(id) + '">Open the lead</button></div>' + list.slice(-3).map(rowHtml).join('') + '</div>'; }).join('') + '</details>';
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gclt-open]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation();
  try { W._gcOpenLead(b.getAttribute('data-gclt-open')); } catch (e) { toast('Open Leads to see this lead.'); }
}, true);
/* the Unsorted picker: open leads too (value "lead:<id>") */
function leadOpts(){
  var L = leads().filter(function(l){ return !l.converted && !/^(won|lost|dead|archived)$/i.test(s(l.stage)); })
    .sort(function(a, b){ return leadName(a).localeCompare(leadName(b)); }).slice(0, 300);
  if (!L.length) return '';
  return '<optgroup label="Leads">' + L.map(function(l){ return '<option value="lead:' + esc(l.id) + '">📋 ' + esc(leadName(l).slice(0, 80)) + (s(l.city) ? ' — ' + esc(l.city) : '') + '</option>'; }).join('') + '</optgroup>';
}
W._gcBidDate = { check: check, html: html, dueTxt: dueTxt, leadOf: leadOf, leadMsgs: leadMsgs, leadMsgsHtml: leadMsgsHtml, leadThreadsHtml: leadThreadsHtml, leadOpts: leadOpts, say: say };
W._gcMsgLeadOf = leadOf;
try { console.log('[GC] ⚠ Check bid date + lead messages on the lead (patch BIDDATE) — window._gcBidDate'); } catch (e) {}
})(window, document);
