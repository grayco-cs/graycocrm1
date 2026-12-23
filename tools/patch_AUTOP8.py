#!/usr/bin/env python3
"""AUTOP8 (owner 12/22: "PMs get reviews of these jobs that make auto scopes and takeoff … within 7 days of bid and 3 days. Only priority 8-10 gets
those auto scopes made" + "plan builder needs to be getting plans automatically from leads and making me a scope still with a 3d rendering").
 · autotakeoff-core.js: the automatic run is Priority 8–10 only (a prime bid goes first among them); the queue row carries the lead's file; scopeOf(record)
 · _lib/autotakeoff.js: the person-set priority counts too; sweepLeads(): plans that arrived by e-mail / in the lead's files start the run
 · bid-alerts.js: sweepLeads + _lib/pmbidreview.js every 10 minutes · autotakeoff-ui.js: reads the lead's own file; 📋 Scope tab first
 · index.html: the review To-Do's button. Idempotent."""
import os, sys
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); n = 0
def ed(f, pairs):
    global n
    p = os.path.join(R, f); t = open(p, encoding='utf-8', newline='').read(); o = t
    for a, b in pairs:
        if b in t: continue
        if t.count(a) != 1: sys.exit('AUTOP8 %s: %d of: %s' % (f, t.count(a), a[:90]))
        t = t.replace(a, b); n += 1
    if t != o: open(p, 'w', encoding='utf-8', newline='').write(t)
ed('autotakeoff-core.js', [
 ("/* ── who gets the AUTOMATIC run (owner rule): a PRIME bid, or a lead / job at Priority 8, 9 or 10. Everything else: by hand only.",
  "/* ── who gets the AUTOMATIC run (owner 12/22): a lead / job at Priority 8, 9 or 10 only (a prime bid goes first among them). Everything else: by hand only."),
 ("  if (low(role) === 'prime') return { run: true, why: 'prime bid', first: true, rank: 0 };\n  var p = priorityOf(lead); if (p >= 8) return { run: true, why: 'Priority ' + p, rank: 11 - p };",
  "  var p = priorityOf(lead), pr = low(role) === 'prime'; if (p >= 8) return { run: true, why: 'Priority ' + p + (pr ? ' · prime bid' : ''), first: pr, rank: 11 - p };   /* patch AUTOP8 */"),
 ("return { run: false, why: (role ? low(role) + ' bid' : 'not a prime bid') + (p ? ', Priority ' + p : ', no priority') + ' — run it by hand (⚡ Auto takeoff)' };",
  "return { run: false, why: (p ? 'Priority ' + p : 'no priority') + ' — only Priority 8–10 runs by itself; run it by hand (⚡ Auto takeoff)' };"),
 ("    rank: +row.rank || 0, first: !!row.first, at: s(row.at), by: s(row.by) || 'system', state: 'queued', tries: 0 };\n",
  "    rank: +row.rank || 0, first: !!row.first, at: s(row.at), by: s(row.by) || 'system', state: 'queued', tries: 0 };\n  if (row.file && s(row.file.ref)) r.file = { ref: s(row.file.ref).slice(0, 300), name: s(row.file.name).slice(0, 160) };   /* patch AUTOP8: the lead's own plan file */\n"),
 ("/* the \"Test plans\" sandbox: one per person, never a project, never on a portal */",
  """/* patch AUTOP8: the written scope of a takeoff — what the plans call for, trade by trade, with the quantities that were read (a blank stays
   "needs info") and what is still to be confirmed. Never a price, never labor. → { trades: [{ k, name, lines: [{ desc, qty, unit, ref }] }], ask, text } */
function scopeOf(r){
  var T = (r && r.trades) || {}, out = { trades: [], ask: [], text: '' };
  Object.keys(T).forEach(function(k){
    var seen = {}, L = [];
    arr(T[k] && T[k].items).forEach(function(i){
      if (!i || i.info || !s(i.item)) return;
      var ex = ['size', 'finishLabel', 'finish', 'brand', 'note'].map(function(f){ return s(i[f]); }).filter(function(v, x, a){ return v && a.indexOf(v) === x && low(s(i.item)).indexOf(low(v)) < 0; });
      var d = s(i.item) + (ex.length ? ' (' + ex.join(', ') + ')' : ''), q = i.qty == null || i.qty === '' ? null : +i.qty, id = low(d + '|' + s(i.unit));
      if (seen[id]) { if (q != null && seen[id].qty != null) seen[id].qty = r1(seen[id].qty + q); else if (q == null) seen[id].qty = null; if (s(i.ref) && seen[id].ref.indexOf(s(i.ref)) < 0) seen[id].ref += (seen[id].ref ? ', ' : '') + s(i.ref); return; }
      seen[id] = { desc: noPriceText(d), qty: q, unit: s(i.unit), ref: s(i.ref) }; L.push(seen[id]);
    });
    if (L.length) out.trades.push({ k: k, name: TRADE_NAME[k] || k.charAt(0).toUpperCase() + k.slice(1), lines: L });
  });
  var asked = {}; arr(r && r.questions).forEach(function(q){ var x = noPriceText(s(q && q.text)); if (x && !asked[low(x)]) { asked[low(x)] = 1; out.ask.push(x + (s(q.sheet) ? ' (' + s(q.sheet) + ')' : '')); } });
  out.text = out.trades.map(function(t){ return t.name.toUpperCase() + '\\n' + t.lines.map(function(l){ return '• ' + l.desc + ' — ' + (l.qty == null ? 'quantity: needs info' : l.qty.toLocaleString('en-US') + (l.unit ? ' ' + l.unit : '')) + (l.ref ? ' [' + l.ref + ']' : ''); }).join('\\n'); }).join('\\n\\n')
    + (out.ask.length ? '\\n\\nTO CONFIRM\\n' + out.ask.map(function(x){ return '• ' + x; }).join('\\n') : '');
  return out;
}
/* the \"Test plans\" sandbox: one per person, never a project, never on a portal */"""),
 ("priorityOf: priorityOf, autoRunWanted: autoRunWanted,", "priorityOf: priorityOf, scopeOf: scopeOf, autoRunWanted: autoRunWanted,"),
])
ed('netlify/functions/_lib/autotakeoff.js', [
 ("    const lead = o.lead || await leadOf(deps, jobId);\n    const want = C.autoRunWanted(lead, opts.roleFn || roleFnServer());\n    if (o.forcePrime) { want.run = true; want.first = true; want.rank = 0; want.why = 'prime bid posted on the bid site'; }\n",
  "    const lead = await withPrio(deps, o.lead || await leadOf(deps, jobId));   /* patch AUTOP8: + the priority a person set on the pages */\n    const want = C.autoRunWanted(lead, opts.roleFn || roleFnServer());\n    if (o.forcePrime && want.run) want.first = true;   /* patch AUTOP8: Priority 8–10 only — a prime bid just goes first */\n"),
 ("source: s(o.source), rank: want.rank, first: !!want.first, at: deps.now(), by: s(o.by) }); row = q.row;",
  "source: s(o.source), rank: want.rank, first: !!want.first, at: deps.now(), by: s(o.by), file: o.file || null }); row = q.row;"),
 ("async function onPlansArrived(deps, o, opts){",
  """/* patch AUTOP8: the lead with its real priority (its own stamp or gc_lead_keep, the newest — _lib/prio10.js) */
async function withPrio(deps, lead, keep){
  if (!lead) return lead;
  try { if (!keep) { const r = await deps.kvGet('gc_lead_keep'); keep = r && r.value; } const v = require('./prio10.js').prioOf(lead, keep || {}).v; return v ? Object.assign({}, lead, { priority: v }) : lead; } catch (e) { return lead; }
}
/* the lead's plan set: a PDF kept on the lead, its Lead Inbox item (e-mailed, picked up from a plan room) or its documents. Never a spec book, an
   addendum, an invitation or our own paper; the ones marked plans first, then plan names, then one big PDF; the biggest of the best. */
const NOT_PLANS = /spec|manual|project ?book|addend|invit|\\bitb\\b|bid ?form|proposal|quote|estimate|insur|\\bcoi\\b|w-?9|contract|agreement|schedule of|receipt|invoice/i;
const PLANS = /plan|drawing|dwg|sheet|\\barch|\\b[as]-?\\d{1,3}\\b|(bid|permit|issue|full|cd)[ _-]?set|\\bcds?\\b/i;
function leadPlan(l, it){
  const seen = {}, L = [];
  arr(l && l.files).concat(arr(it && it.files), arr(l && l.docs)).forEach(f => { const ref = s(f && f.ref), name = s(f && f.name); if (!ref || seen[ref] || f.deleted || f.archived || f.kind === 'email' || !/\\.pdf$/i.test(name) && !/pdf/i.test(s(f.type))) return; seen[ref] = 1;
    const k = s(f.kind).toLowerCase(), size = +f.size || 0; let g = 0;
    if (k === 'specs' || k === 'addendum' || f.addendum || NOT_PLANS.test(name)) g = 0; else if (k === 'plans' || k === 'plan') g = 3; else if (PLANS.test(name)) g = 2; else if (size > 4e6) g = 1;
    if (g) L.push({ ref, name, size, g }); });
  L.sort((a, b) => b.g - a.g || b.size - a.size); return L[0] || null;
}
/* every 10 minutes (bid-alerts.js): an open Priority 8–10 lead whose plan set was not read yet → the queue, whatever way the plans or the
   priority came. The same file is never queued twice (a failed read included: ⚡ Run again is a person's). At most 3 a run. */
async function sweepLeads(deps, src, opts){
  deps = deps || realDeps(); src = src || {}; opts = opts || {}; const BR = require('./pmbidreview.js'), out = { looked: 0, queued: 0 }, now = Date.parse(deps.now());
  let keep = src.keep; if (!keep) { const k = await deps.kvGet('gc_lead_keep').catch(() => null); keep = (k && k.value) || {}; }
  const items = {}; arr(src.items).forEach(i => { if (i && s(i.id)) items[s(i.id)] = i; });
  const q = await deps.kvGet(C.QUEUE_KEY).catch(() => null), had = {}; arr(q && q.value && q.value.list).forEach(x => arr(x && x.planFiles).forEach(f => { had[s(x.jobId) + '|' + s(f)] = 1; }));
  const want = [];
  for (const l of arr(src.leads)) {
    if (!l || !s(l.id) || BR.closed(l)) continue; const d = BR.daysTo(l.bidDue, now); if (d != null && d < 0) continue;
    const lead = await withPrio(deps, l, keep); if (C.priorityOf(lead) < 8) continue; out.looked++;
    const it = items[s(l.inboxId)] || items[s(l.inboxLinked)] || items['LI-' + s(l.id).replace(/^LEADIN-/, '')] || null, f = leadPlan(l, it); if (!f || had[C.cleanId(l.id) + '|' + f.ref]) continue;
    want.push({ lead, f });
  }
  want.sort((a, b) => C.priorityOf(b.lead) - C.priorityOf(a.lead) || (s(a.lead.bidDue) || '9').localeCompare(s(b.lead.bidDue) || '9'));
  for (const x of want) {
    if (out.queued >= 3) break; const id = C.cleanId(x.lead.id), r = await deps.kvGet(C.key(id)).catch(() => null); if (arr(r && r.value && r.value.planFiles).indexOf(x.f.ref.slice(0, 80)) > -1) continue;
    const y = await onPlansArrived(deps, { jobId: id, lead: x.lead, planFiles: [x.f.ref], file: { ref: x.f.ref, name: x.f.name }, source: 'the lead\\'s plans', by: 'system' }, opts); if (y && y.queued) out.queued++;
  }
  return out;
}
async function onPlansArrived(deps, o, opts){"""),
 ("module.exports = { onPlansArrived, onBidJob,", "module.exports = { onPlansArrived, sweepLeads, leadPlan, withPrio, onBidJob,"),
 ("   a sub bid is not forced by this hook (it still runs if its lead is Priority 8+). */", "   every bid runs by itself only when its lead is Priority 8–10 (patch AUTOP8). */"),
])
ed('netlify/functions/bid-alerts.js', [
 ("  /* patch SPECMATS: a bid job's plans",
  """  /* patch AUTOP8 (owner 12/22): plans on a Priority 8–10 lead, however they came → the automatic takeoff, scope and 3D model; its PM reviews it
     7 days and 3 days before the bid is due (one ✅ To-Do each; no text, no e-mail — _lib/pmbidreview.js) */
  try { const crm = crm0 || await crmLeads(), items = await L.kvGet(L.KV); if (!crm.why) { out.autoPlans = await require('./_lib/autotakeoff.js').sweepLeads(null, { leads: crm.leads, items: Array.isArray(items) ? items : [] }); if (staffOn) out.bidReview = await require('./_lib/pmbidreview.js').sweep({ leads: crm.leads }); } } catch (e) { out.bidReview = { error: L.s(e && e.message) }; }
  /* patch SPECMATS: a bid job's plans"""),
])
ed('autotakeoff-ui.js', [
 ("/* ── the queue runner: the automatic runs (prime / Priority 8+) the server queued,", "/* ── the queue runner: the automatic runs (Priority 8–10) the server queued,"),
 ("    return p.then(function(){ return runNewest(it.jobId, { source: 'auto (' + it.reason + ')', quiet: true }); })",
  "    if (it.file && it.file.ref) return Promise.resolve().then(function(){ return W._gcFileUrl(it.file.ref); }).then(function(url){ return run(it.jobId, { url: url, id: it.file.ref, name: it.file.name }, { source: 'auto (' + it.reason + ')', quiet: true, jobName: leadName(it.jobId) }); }).catch(function(e){ return { ok: false, error: 'The plan file could not be opened: ' + s(e && e.message) }; }).then(function(x){ return fn({ action: 'queue-done', id: it.id, failed: !(x && x.ok), why: x && x.error }); });   /* patch AUTOP8: the lead's own file */\n    return p.then(function(){ return runNewest(it.jobId, { source: 'auto (' + it.reason + ')', quiet: true }); })"),
 ("function queueTick(){", "function leadName(id){ var l = arr(crmData().leads).concat(arr(crmData().projects)).filter(function(x){ return x && C.cleanId(x.id) === id; })[0]; return l ? s(l.name || l.title) : ''; }\nfunction queueTick(){"),
 ("  tabs.innerHTML = ks.map(function(k){", "  tabs.innerHTML = '<button data-tab=\":scope\" class=\"' + (S.tab === ':scope' ? 'on' : '') + '\">📋 Scope</button>' + ks.map(function(k){"),
 ("  body.innerHTML = head + (S.tab === ':np' ? npHtml(jobId)", "  body.innerHTML = head + (S.tab === ':scope' ? scopeHtml(jobId) : S.tab === ':np' ? npHtml(jobId)"),
 ("function rpaint(){\n", """/* patch AUTOP8: the written scope, trade by trade — copy it, or make it a scope in 📋 Scopes */
function scopeHtml(jobId){
  var x = C.scopeOf(S.rec[jobId] || {});
  if (!x.trades.length) return '<div class="box muted">Nothing was read from the plans yet.</div>';
  return '<div class="box" data-at-scope="1"><div class="row"><h3 style="flex:1;margin:0">📋 Scope from the plans</h3><button class="gc-at-btn" data-p="sccopy">Copy</button>' + (W._gcScopeSend && W._gcScopeSend.make ? '<button class="gc-at-btn pri" data-p="scmake">Save to Scopes</button>' : '') + '</div>'
    + x.trades.map(function(t){ return '<h3 style="margin:14px 0 4px">' + esc(t.name) + '</h3><table><tbody>' + t.lines.map(function(l){ return '<tr><td>' + esc(l.desc) + (l.ref ? ' <span class="muted">' + esc(l.ref) + '</span>' : '') + '</td><td style="text-align:right;white-space:nowrap">' + (l.qty == null ? '<span class="need">Needs info</span>' : '<b>' + esc(l.qty.toLocaleString('en-US')) + '</b> ' + esc(l.unit)) + '</td></tr>'; }).join('') + '</tbody></table>'; }).join('')
    + (x.ask.length ? '<h3 style="margin:14px 0 4px">To confirm</h3><ul class="fl">' + x.ask.map(function(q){ return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
}
function rpaint(){
"""),
 ("  if (a === 'pick') return pick(jobId, {});", """  if (a === 'sccopy') { var tx = C.scopeOf(r || {}).text; return Promise.resolve(W.navigator.clipboard ? W.navigator.clipboard.writeText(tx) : Promise.reject()).then(function(){ toast('Scope copied'); }, function(){ toast('Could not copy — select the text instead.'); }); }   /* patch AUTOP8 */
  if (a === 'scmake') { b.disabled = true; var isJob = arr(crmData().projects).some(function(x){ return x && C.cleanId(x.id) === jobId; }), nm = leadName(jobId), ar = { title: 'Scope — ' + (nm || jobId), trade: 'All trades', text: C.scopeOf(r || {}).text, src: { kind: 'takeoff', id: jobId + '|' + s(r && r.at) } }; ar[isJob ? 'pid' : 'leadId'] = jobId; return Promise.resolve(W._gcScopeSend.make(ar)).then(function(d){ if (d) toast('📋 Saved in Scopes'); else b.disabled = false; }, function(e){ b.disabled = false; toast(s(e && e.message) || 'It was not saved.'); }); }
  if (a === 'pick') return pick(jobId, {});"""),
])
ed('index.html', [
 ("      else if (t.kind === 'onesource') o.act =", "      else if (t.kind === 'pmbidreview' && t.leadId) o.act = { l: '📋 Review', f: function(){ try { W._gcAutoTakeoff.open(t.leadId, { title: s(t.label).replace(/^📋 Review before we bid — /, ''), tab: ':scope' }); } catch (e) { warn(e); } } };   /* patch AUTOP8 */\n      else if (t.kind === 'onesource') o.act ="),
])
ed('autotakeoff-ui.js', [("  D.body.appendChild(p);\n  p.addEventListener('click', function(e){ if (e.target === p) p.remove(); });", "  D.body.appendChild(p); if (opts.tab) S.tab = opts.tab;   /* patch AUTOP8 */\n  p.addEventListener('click', function(e){ if (e.target === p) p.remove(); });")])
# the way in from the lead: 📐 Plans & files → takeoff, scope and 3D (staff; the marketing role has no takeoff data)
BTN = """    + (W._gcAutoTakeoff && !/^marketing/i.test(s(W._gcRP && W._gcRP.role ? W._gcRP.role() : '')) ? '<div class="row"><button type="button" class="b" data-d="takeoff">⚡ Takeoff, scope & 3D</button><span class="note">Priority 8–10 runs by itself when plans arrive.</span></div>' : '')   /* patch AUTOP8 */
"""
A1 = "    + '<div class=\"note\">Plans that come with an e-mail or as a plain PDF link are stored in the CRM."
A2 = "  if (k === 'openest') { var es = estimateFor(l);"
GO = "  if (k === 'takeoff') { if (W._gcAutoTakeoff) W._gcAutoTakeoff.open(l.id, { title: '⚡ ' + (s(l.name || l.title) || 'Lead'), tab: ':scope' }); return; }   /* patch AUTOP8 */\n"
for f in ['index.html', 'tools/leadsui_hub.js']:
    if f != 'index.html' and open(os.path.join(R, f), encoding='utf-8').read().count(A1) != 1: continue   # an older copy
    ed(f, [(A1, BTN + A1), (A2, GO + A2)])
ed('autotakeoff-ui.js', [("var r = low(typeof W._gcRoleOf === 'function' ? W._gcRoleOf() : (W._gcRP && W._gcRP.role && W._gcRP.role()));", "var r = low((W._gcRP && W._gcRP.role && W._gcRP.role()) || (typeof W._gcRoleOf === 'function' ? W._gcRoleOf() : ''));")])   # _gcRoleOf() without a person is always empty: the marketing role still got the card
# a PM's "Review before we bid" stays on their ✅ To-Do (a to-do tied to a lead was taken for a Leads line and hidden)
ed('index.html', [("function leadItem(g){\n  if (!g) return false;\n", "function leadItem(g){\n  if (!g || (g.rec && g.rec.kind === 'pmbidreview')) return false;   /* patch AUTOP8: the bid review stays on the To-Do */\n")])
ed('index.html', [('W._gcAppLeadItemOk = function(g){ try { if (!appViewAL()) return true; ', "W._gcAppLeadItemOk = function(g){ try { if (!appViewAL() || (g && g.rec && g.rec.kind === 'pmbidreview')) return true; /* patch AUTOP8 */ ")])   # … on a phone too (bids are hidden there; the review To-Do is not)
ed('autotakeoff-ui.js', [('@media (max-width:640px){#gc-at-panel .sh{width:100%}#gc-at-panel td.q input{width:70px}}', '@media (max-width:640px){#gc-at-panel .sh{width:100%}#gc-at-panel td.q input{width:70px}#gc-at-panel .tabs{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch}#gc-at-panel .tabs button{flex:none}#gc-at-panel .top .tag.int{display:none}}')])   # a phone: the tabs on one line you slide, not four rows
print('AUTOP8 patched (%d)' % n if n else 'AUTOP8 already patched')
