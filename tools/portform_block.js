<script id="gc-patch-portform">
/* __GC_PATCH_PORTFORM__ (owner 12/8, from ✅ Approvals → a lead → 📢 Put on bid portal: "When I put it on the portal I need to assign the
   estimator and PM too. All info the portal needs, I need to enter it here just as much as on the bid portal button.")
   ONE form part for every "put on the portal" entry point — 📢 Put on bid portal (a lead from ✅ Approvals, the Leads page / drawer, the
   Lead Inbox's "Publish to bid portal", a job page, an estimate) and 🏗 Bid portal → ＋ New bid job — so both always have the same fields
   and behave the same. It holds what only 📂 Manage → 📝 Details had, in tabs (no popups):
     👷 People    Estimator and PM (staff by role — estimators / PMs; an Owner can pick anyone), prefilled from the lead / job (its estimator,
                  its hold's suggested person, the newest estimate's estimator, the job's PM). Saved to the lead's / job's own estimator
                  and PM (what the Leads table's Assigned cell shows) through the Leads page's normal assign (so its assignment notice /
                  text fires — no second texting path). A PM picked by anyone who is not an Owner (an estimator, the office) is
                  kept apart as pmPending ("PM: <name> — waiting for Owner approval"; the PM's pages / texts read pm, not this) and
                  shows on ✅ Approvals for the Owners: "Estimator <who> picked <PM> as PM for <job>" — ✅ Approve (assigned through
                  the same assign → the PM's text), 👤 Pick another (this form, People tab), ✕ Decline (cleared; the picker gets an
                  in-app push). An Owner's own pick is assigned at once. They are also the contacts subs see (staff phone / e-mail —
                  never a customer's; a PM still waiting is not shown to subs).
     ⏰ Dates     our bid due (staff only), questions due by, site walk / pre-bid (date, time, where, mandatory), start date, duration
     📋 Job       project type, owner / GC we bid to (+ show it to subs, off by default), how to bid, specs (＋ New bid job)
     ✅ Require   bond, prevailing wage, certified payroll, MBE / WBE, COI limits, licenses, alternates, unit prices, bid form line items
     🔒 Staff     internal notes (never shown to a sub)
   The details go with the post (bid-hub op postjob → details: the same save 📂 Manage does; only what changed). A missing / wrong field
   → an inline message on the form and its tab opens — never alert() / confirm(). Subs never see prices or customer details (the server's
   sub view keeps dropping internal notes, our due date, the RSVP list, and the owner / GC unless ticked).
   window._gcPortForm.create({ c, job, our, host, specs }) → { html(), bind(root), read(), apply(body), assign(r), setCtx(c), state() } */
(function(W, D){
'use strict';
if (W._gcPortForm) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PORTFORM]', e && e.message || e); } catch (x) {} }
function toast(m, bad){ try { if (W._gcSys && W._gcSys.toast) return W._gcSys.toast(m, bad); if (W._gcToast) W._gcToast(m); } catch (e) {} }
function crm(){ return W._crm || {}; }
function nowIso(){ return new Date().toISOString(); }
function day(v){ v = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ''; }
function hm(v){ v = s(v); return /^\d{2}:\d{2}$/.test(v) ? v : ''; }
function lines(v){ return s(v).split(/\n/).map(s).filter(Boolean); }

/* ── who ── */
function isAdmin(){ try { if (W._gcBidRole && W._gcBidRole.admin) return !!W._gcBidRole.admin(); } catch (e) {} try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function roleOf(u){ return s(u && u.role) + ' ' + s(u && u.profile) + ' ' + s(u && u.title); }
function staff(){ return arr(crm().users).filter(function(u){ return u && s(u.name) && u.active !== false && !u.archived && !u.deleted && !/\b(sub|subcontractor|vendor|customer|client)\b/i.test(s(u.role) + ' ' + s(u.type)); }); }
function userBy(n){ n = low(n); return n ? staff().filter(function(u){ return low(u.name) === n || low(u.email) === n; })[0] || null : null; }
function nameOf(n){ var u = userBy(n); return u ? s(u.name) : s(n); }
function isEstU(u){ return /estimat/i.test(roleOf(u)); }
function isPmU(u){ return /project manager|\bpm\b|superintend|operations/i.test(roleOf(u)); }
function people(kind, keep){   /* an Owner picks anyone; everyone else the people of that role */
  var all = staff(), adm = isAdmin(), l = all.filter(function(u){ return adm || (kind === 'est' ? isEstU(u) : isPmU(u)); });
  l.sort(function(a, b){ var ra = kind === 'est' ? isEstU(a) : isPmU(a), rb = kind === 'est' ? isEstU(b) : isPmU(b); return (rb - ra) || s(a.name).localeCompare(s(b.name)); });
  var out = l.map(function(u){ return { name: s(u.name), tag: kind === 'est' ? (isEstU(u) ? 'Estimator' : s(u.role)) : (isPmU(u) ? 'PM' : s(u.role)) }; });
  if (s(keep) && !out.some(function(x){ return low(x.name) === low(keep); })) out.unshift({ name: s(keep), tag: '' });
  return out;
}

/* ── the lead / job ── */
function ctxOf(c){ c = c || {}; try { if (W._gcBidPost && W._gcBidPost.ctx) return W._gcBidPost.ctx(c); } catch (e) { warn(e); }
  var p = c.pid ? arr(crm().projects).filter(function(x){ return x && s(x.id) === s(c.pid); })[0] : null, l = c.leadId ? arr(crm().leads).filter(function(x){ return x && s(x.id) === s(c.leadId); })[0] : null;
  return { pid: p ? s(p.id) : '', p: p || null, leadId: s(c.leadId), l: l || null, estId: s(c.estId), e: null }; }
function isBid(l){ try { return !!(l && W._gcLeadsHub && W._gcLeadsHub.isBid ? W._gcLeadsHub.isBid(l) : (W._gcIsBidLead && W._gcIsBidLead(l))); } catch (e) { return false; } }
function estOfL(l){ try { if (W._gcBidRole && W._gcBidRole.estOf) return s(W._gcBidRole.estOf(l)); } catch (e) {} return s(l && l.estimator); }
function pmOfL(l){ try { if (W._gcBidRole && W._gcBidRole.pmOf && isBid(l)) return s(W._gcBidRole.pmOf(l)); } catch (e) {} return s(l && l.pm); }
function holdOf(l, f){ var h = l && l.hold; return h && s(h.name) && (!f || s(h.field) === f || (!s(h.field) && f === 'estimator')) && !/released|cancel|done/i.test(s(h.state)) ? s(h.name) : ''; }
function guess(c, J){
  var l = c.l, p = c.p, jc = (J && J.contacts) || {}, est = '', pm = '';
  est = estOfL(l) || holdOf(l, 'estimator') || s(p && p.estimator);
  if (!est) { try { est = W._gcEstimatorFor ? s(W._gcEstimatorFor({ leadId: c.leadId, pid: c.pid, estId: c.estId })) : ''; } catch (e) {} }
  est = est || s(jc.estName); if (!est && (c.p || isBid(c.l))) { try { est = W._gcDefEstName ? s(W._gcDefEstName()) : ''; } catch (e) {} }
  pm = s(p && (p.pm || p.projectManager)) || pmOfL(l) || holdOf(l, 'pm') || s(jc.pmName);
  return { est: nameOf(est), pm: nameOf(pm) };
}
/* the PM on a bid: only an Owner sets it (patch BIDROLE — the estimator works the bid; the PM comes when it is won) */
function pmLocked(c){ return false; }   /* owner 12/8: "Estimator can select which PM, but then that goes to approval for admin [Owners], then it will get sent to PM" */
function pendOf(x){ var p = x && x.pmPending; return p && s(p.name) ? p : null; }

/* ── the values ── */
var REQ = [['bond', 'Bond'], ['prevailingWage', 'Prevailing wage / Davis-Bacon'], ['certifiedPayroll', 'Certified payroll'], ['mbeWbe', 'MBE / WBE'], ['coi', 'COI limits'], ['licenses', 'Licenses']];
var PT = [['', '—'], ['commercial', 'Commercial'], ['multifamily', 'Multifamily'], ['residential', 'Residential'], ['insurance', 'Insurance']];
var TABS = [['people', '👷 People'], ['dates', '⏰ Dates'], ['job', '📋 Job'], ['req', '✅ Requirements'], ['staff', '🔒 Staff notes']];
var IDS = ['gcpf-est', 'gcpf-pm', 'gcpf-ourdue', 'gcpf-ourduet', 'gcpf-qdue', 'gcpf-walkd', 'gcpf-walkt', 'gcpf-walkl', 'gcpf-start', 'gcpf-dur', 'gcpf-ptype', 'gcpf-ogc', 'gcpf-howto', 'gcpf-specs',
  'gcpf-coiGl', 'gcpf-coiWc', 'gcpf-coiAuto', 'gcpf-licensesText', 'gcpf-mbeWbeText', 'gcpf-alts', 'gcpf-units', 'gcpf-bidform', 'gcpf-notes'];
function blank(){ var v = { est: '', pm: '', ourDue: '', ourDueTime: '', questionsDue: '', walkDate: '', walkTime: '', walkLocation: '', walkMandatory: false, startDate: '', duration: '', projectType: '', ownerGc: '', showOwnerGc: false,
  bidInstructions: '', specs: '', coiGl: '', coiWc: '', coiAuto: '', licensesText: '', mbeWbeText: '', alternates: '', unitPrices: '', bidForm: '', internalNotes: '', showContacts: true };
  REQ.forEach(function(r){ v['rq_' + r[0]] = false; }); return v; }
function bfText(l){ return arr(l).map(function(x){ return [s(x.item), s(x.unit), s(x.trade)].join(' | ').replace(/( \| )+$/, ''); }).join('\n'); }
function bfList(t, J){ var old = arr(J && J.bidForm); return lines(t).map(function(x){ var p = x.split('|').map(s), o = old.filter(function(y){ return s(y.item) === p[0]; })[0]; return { id: s(o && o.id), item: p[0], unit: p[1] || '', trade: p[2] || '' }; }).filter(function(x){ return x.item; }); }
function fromJob(J){   /* what the bid job has now (the base: only what changes is sent) */
  var v = blank(); if (!J) return v; var w = J.siteWalk || {}, rq = J.requirements || {};
  v.ourDue = day(J.ourDue); v.ourDueTime = hm(J.ourDueTime); v.questionsDue = day(J.questionsDue); v.walkDate = day(w.date); v.walkTime = hm(w.time); v.walkLocation = s(w.location); v.walkMandatory = w.mandatory === true;
  v.startDate = day(J.startDate); v.duration = s(J.duration); v.projectType = s(J.projectType); v.ownerGc = s(J.ownerGc); v.showOwnerGc = J.showOwnerGc === true; v.bidInstructions = s(J.bidInstructions); v.specs = s(J.specs);
  REQ.forEach(function(r){ v['rq_' + r[0]] = rq[r[0]] === true; }); ['coiGl', 'coiWc', 'coiAuto', 'licensesText', 'mbeWbeText'].forEach(function(k){ v[k] = s(rq[k]); });
  v.alternates = arr(J.alternates).join('\n'); v.unitPrices = arr(J.unitPrices).join('\n'); v.bidForm = bfText(J.bidForm); v.internalNotes = s(J.internalNotes);
  return v;
}
function fromLead(v, c){   /* a new post: what the lead already says (never the customer's name / phone) */
  var l = c.l || {}, p = c.p || {};
  if (!v.walkDate) { var wd = s(l.walkthroughDate || l.siteWalkDate || l.prebidDate); v.walkDate = day(wd); if (!v.walkTime) v.walkTime = hm((/T(\d{2}:\d{2})/.exec(wd) || [])[1]); }
  if (!v.walkLocation && s(l.walkthrough) && !/^(yes|no|true|false|mandatory|optional)$/i.test(s(l.walkthrough))) v.walkLocation = s(l.walkthrough).slice(0, 240);
  if (/mandatory/i.test(s(l.walkthrough) + ' ' + s(l.walkthroughType))) v.walkMandatory = true;
  if (l.bondRequired === true) v.rq_bond = true; if (l.prevailingWage === true) v.rq_prevailingWage = true;
  if (!v.projectType) { var t = low(l.type || p.type || l.leadKind); v.projectType = /multi/.test(t) ? 'multifamily' : /insur|claim|storm/.test(t) ? 'insurance' : /resid|home/.test(t) ? 'residential' : /commerc|industr|gov|retail|office|ti\b/.test(t) ? 'commercial' : ''; }
  return v;
}

function create(o){
  o = o || {};
  var st = { o: o, c: ctxOf(o.c), J: o.job || null, tab: 'people', touched: {}, err: '', root: null };
  function prefill(){
    var base = fromJob(st.J), v = JSON.parse(JSON.stringify(base));
    if (!st.J || !st.J.id) fromLead(v, st.c);
    if (o.our && day(o.our.date) && !v.ourDue) { v.ourDue = day(o.our.date); v.ourDueTime = hm(o.our.time); }
    var g = guess(st.c, st.J); v.est = g.est; v.pm = g.pm;
    st.base = base; st.g0 = g;
    return v;
  }
  st.v = prefill();
  function v(){ return st.v; }
  function sel(id, kind, cur, dis){
    var l = people(kind, cur);
    return '<select id="' + id + '" data-pf="' + (kind === 'est' ? 'est' : 'pm') + '"' + (dis ? ' disabled' : '') + '><option value="">' + (kind === 'est' ? '— pick the estimator —' : '— no PM yet —') + '</option>'
      + l.map(function(u){ return '<option value="' + esc(u.name) + '"' + (low(u.name) === low(cur) ? ' selected' : '') + '>' + esc(u.name) + (u.tag ? ' · ' + esc(u.tag) : '') + '</option>'; }).join('') + '</select>';
  }
  function inp(id, k, type, ph, extra){ return '<input type="' + (type || 'text') + '" id="' + id + '" data-pf="' + k + '" value="' + esc(v()[k]) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (extra || '') + '>'; }
  function chk(k, label, id){ return '<label class="gcpf-ck"><input type="checkbox" data-pf="' + k + '"' + (id ? ' id="' + id + '"' : '') + (v()[k] ? ' checked' : '') + '> ' + label + '</label>'; }
  function ta(id, k, rows, ph){ return '<textarea id="' + id + '" data-pf="' + k + '" rows="' + (rows || 2) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>' + esc(v()[k]) + '</textarea>'; }
  function pane(k, h){ return '<div class="gcpf-pane' + (st.tab === k ? ' on' : '') + '" data-pf-pane="' + k + '" role="tabpanel">' + h + '</div>'; }
  function lab(t, forId, req){ return '<label class="gcpf-l"' + (forId ? ' for="' + forId + '"' : '') + '>' + t + (req ? ' <span class="gcpf-req" title="Required">*</span>' : '') + '</label>'; }
  function html(){
    css();
    var c = st.c, lock = pmLocked(c), V = v();
    var people1 = '<div class="gcpf-g2"><div>' + lab('📐 Estimator', 'gcpf-est') + sel('gcpf-est', 'est', V.est) + '</div><div>' + lab('👷 PM', 'gcpf-pm') + sel('gcpf-pm', 'pm', V.pm, lock)
      + (lock ? '<div class="gcpf-mut" data-pf-pmlock>On a bid an Owner sets the PM (when it is won).</div>' : '')
      + (pendOf(c.p || c.l) ? '<div class="gcpf-pend" data-pf-pmpending>PM: <b>' + esc(pendOf(c.p || c.l).name) + '</b> — waiting for Owner approval</div>' : '')
      + (!isAdmin() ? '<div class="gcpf-mut" data-pf-pmnote>A PM you pick goes to an Owner for approval first — the PM is not told until then.</div>' : '') + '</div></div>'
      + '<div class="gcpf-mut" data-pf-asgnote>' + (c.l || c.p ? 'Saved on the ' + (c.p ? 'job' : 'lead') + ' — the Leads table shows them; the person assigned gets the usual assignment notice.' : 'Link a CRM lead or job to save them on it too.') + '</div>'
      + chk('showContacts', 'Subs see them as the contacts (staff phone / e-mail only)');
    var dates = '<div class="gcpf-g2"><div>' + lab('Our bid due <span class="gcpf-mut">(to the GC / owner — staff only)</span>', 'gcpf-ourdue') + '<div class="gcpf-row">' + inp('gcpf-ourdue', 'ourDue', 'date') + inp('gcpf-ourduet', 'ourDueTime', 'time', '', ' style="max-width:120px"') + '</div></div>'
      + '<div>' + lab('Questions due by', 'gcpf-qdue') + inp('gcpf-qdue', 'questionsDue', 'date') + '</div></div>'
      + lab('Site walk / pre-bid meeting', 'gcpf-walkd') + '<div class="gcpf-row">' + inp('gcpf-walkd', 'walkDate', 'date') + inp('gcpf-walkt', 'walkTime', 'time', '', ' style="max-width:120px"') + chk('walkMandatory', 'mandatory') + '</div>'
      + inp('gcpf-walkl', 'walkLocation', 'text', 'Where — e.g. meet at the front gate', ' maxlength="240"')
      + '<div class="gcpf-g2"><div>' + lab('Start date', 'gcpf-start') + inp('gcpf-start', 'startDate', 'date') + '</div><div>' + lab('Duration', 'gcpf-dur') + inp('gcpf-dur', 'duration', 'text', 'e.g. 10 weeks', ' maxlength="80"') + '</div></div>';
    var job = '<div class="gcpf-g2"><div>' + lab('Project type', 'gcpf-ptype') + '<select id="gcpf-ptype" data-pf="projectType">' + PT.map(function(x){ return '<option value="' + x[0] + '"' + (V.projectType === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>'
      + '<div>' + lab('Owner / GC we bid to', 'gcpf-ogc') + inp('gcpf-ogc', 'ownerGc', 'text', 'e.g. Sample Builders Inc.', ' maxlength="200"') + chk('showOwnerGc', 'show it to subs') + '</div></div>'
      + lab('How to bid', 'gcpf-howto') + ta('gcpf-howto', 'bidInstructions', 3, 'What to include — scope sheet, schedule, exclusions…')
      + (o.specs ? lab('Specs / notes for bidders', 'gcpf-specs') + ta('gcpf-specs', 'specs', 3, 'e.g. Colors, work hours, occupied building.') : '');
    var req = '<div class="gcpf-row gcpf-wrap">' + REQ.map(function(r){ return chk('rq_' + r[0], r[1]); }).join('') + '</div>'
      + '<div class="gcpf-row gcpf-wrap">' + inp('gcpf-coiGl', 'coiGl', 'text', 'COI GL — $1M/$2M') + inp('gcpf-coiWc', 'coiWc', 'text', 'WC — statutory') + inp('gcpf-coiAuto', 'coiAuto', 'text', 'Auto — $1M') + '</div>'
      + '<div class="gcpf-row gcpf-wrap">' + inp('gcpf-licensesText', 'licensesText', 'text', 'Licenses — e.g. TN contractor license') + inp('gcpf-mbeWbeText', 'mbeWbeText', 'text', 'MBE / WBE goal — e.g. 10%') + '</div>'
      + '<div class="gcpf-g2"><div>' + lab('Alternates <span class="gcpf-mut">(one per line)</span>', 'gcpf-alts') + ta('gcpf-alts', 'alternates', 2) + '</div><div>' + lab('Unit prices requested <span class="gcpf-mut">(one per line)</span>', 'gcpf-units') + ta('gcpf-units', 'unitPrices', 2) + '</div></div>'
      + lab('Bid form — line items subs fill in <span class="gcpf-mut">(one per line: item | unit | trade)</span>', 'gcpf-bidform') + ta('gcpf-bidform', 'bidForm', 2, 'Hang + finish walls | SF | Drywall');
    var stf = lab('Internal notes <span class="gcpf-mut">(never shown to a sub)</span>', 'gcpf-notes') + ta('gcpf-notes', 'internalNotes', 3);
    return '<div class="gcpf" data-pf-root data-pf-host="' + esc(o.host || '') + '">'
      + '<div class="gcpf-hd"><b>Everything the bid portal needs</b> <span class="gcpf-mut"><span class="gcpf-req">*</span> = required</span></div>'
      + '<div class="gcpf-tabs" role="tablist">' + TABS.map(function(t){ return '<button type="button" role="tab" class="gcpf-tab' + (st.tab === t[0] ? ' on' : '') + '" data-pf-tab="' + t[0] + '" aria-selected="' + (st.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>'
      + pane('people', people1) + pane('dates', dates) + pane('job', job) + pane('req', req) + pane('staff', stf)
      + '<div class="gcpf-err" data-pf-err role="alert">' + esc(st.err) + '</div></div>';
  }
  function rootIn(x){ return x ? (x.matches && x.matches('[data-pf-root]') ? x : x.querySelector('[data-pf-root]')) : (st.host ? st.host.querySelector('[data-pf-root]') : null); }
  function read(x){
    var r = rootIn(x); if (!r) return st.v;
    r.querySelectorAll('[data-pf]').forEach(function(e){ var k = e.getAttribute('data-pf'); if (e.disabled && (k === 'pm')) return; st.v[k] = e.type === 'checkbox' ? !!e.checked : String(e.value || ''); });
    return st.v;
  }
  function showTab(k){ st.tab = k; var r = rootIn(); if (!r) return; r.querySelectorAll('[data-pf-tab]').forEach(function(b){ var on = b.getAttribute('data-pf-tab') === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    r.querySelectorAll('[data-pf-pane]').forEach(function(p){ p.classList.toggle('on', p.getAttribute('data-pf-pane') === k); }); }
  function bind(host){
    if (!host || host.__gcpf === st) return; st.host = host; host.__gcpf = st;
    host.addEventListener('click', function(ev){ var t = ev.target && ev.target.closest ? ev.target.closest('[data-pf-tab]') : null; if (!t || !host.contains(t)) return; ev.preventDefault(); read(); showTab(t.getAttribute('data-pf-tab')); });
    var up = function(ev){ var t = ev.target; if (!t || !t.getAttribute || !t.hasAttribute('data-pf')) return; var k = t.getAttribute('data-pf'); st.touched[k] = 1; st.v[k] = t.type === 'checkbox' ? !!t.checked : String(t.value || ''); if (t.getAttribute('aria-invalid')) { t.removeAttribute('aria-invalid'); setErr(''); } };
    host.addEventListener('input', up); host.addEventListener('change', up);
  }
  function setErr(m, k, tab){ st.err = m || ''; var r = rootIn(); if (!r) return; var e = r.querySelector('[data-pf-err]'); if (e) e.textContent = st.err; if (tab) showTab(tab);
    if (k) { var f = r.querySelector('[data-pf="' + k + '"]'); if (f) { f.setAttribute('aria-invalid', 'true'); try { f.focus({ preventScroll: false }); } catch (x) {} } } }
  function check(due){
    var V = read();
    var bad = function(m, k, tab){ setErr(m, k, tab); return m; };
    if (s(V.ourDue) && !day(V.ourDue)) return bad('Our bid due is not a date.', 'ourDue', 'dates');
    if (s(V.walkTime) && !day(V.walkDate)) return bad('Add the site walk date (or clear its time).', 'walkDate', 'dates');
    if (s(V.walkLocation) && !day(V.walkDate)) return bad('Add the site walk date — where is filled in.', 'walkDate', 'dates');
    if (day(V.questionsDue) && day(due) && day(V.questionsDue) > day(due)) return bad('Questions are due after the bid — make it on or before the sub bid due date.', 'questionsDue', 'dates');
    if (day(V.walkDate) && day(due) && day(V.walkDate) > day(due)) return bad('The site walk is after the bid is due — check the dates.', 'walkDate', 'dates');
    if (s(V.ownerGc) === '' && V.showOwnerGc) return bad('Type the owner / GC to show it to subs (or untick "show it").', 'ownerGc', 'job');
    if (s(V.est) && !userBy(V.est) && !(st.g0 && low(st.g0.est) === low(V.est))) return bad('Pick the estimator from the staff list.', 'est', 'people');
    if (s(V.pm) && !userBy(V.pm) && !(st.g0 && low(st.g0.pm) === low(V.pm))) return bad('Pick the PM from the staff list.', 'pm', 'people');
    setErr(''); return '';
  }
  /* the PM subs may see / write to: the picked one when an Owner picks it, else the PM the lead / job already has (a pick waiting on an Owner is not the PM yet) */
  function realPm(){ var V = st.v, c = st.c, cur = c.p ? s(c.p.pm || c.p.projectManager) : pmOfL(c.l); return isAdmin() || low(V.pm) === low(cur) ? s(V.pm) : cur; }
  function contacts(V){ V = Object.assign({}, V, { pm: realPm() }); var pu = userBy(V.pm), eu = userBy(V.est), ph = function(u){ return s(u && (u.phone || u.cell || u.mobile)); };
    return { pmName: s(V.pm), pmPhone: ph(pu), pmEmail: low(pu && pu.email), estName: s(V.est), estPhone: ph(eu), estEmail: low(eu && eu.email) }; }
  function details(){
    var V = read(), B = st.base || blank(), out = {}, J = st.J, ch = function(k){ return JSON.stringify(V[k]) !== JSON.stringify(B[k]); };
    if (ch('projectType')) out.projectType = V.projectType;
    if (ch('ownerGc')) out.ownerGc = s(V.ownerGc);
    if (ch('showOwnerGc')) out.showOwnerGc = !!V.showOwnerGc;
    if (ch('questionsDue')) out.questionsDue = day(V.questionsDue);
    if (ch('startDate')) out.startDate = day(V.startDate);
    if (ch('duration')) out.duration = s(V.duration);
    if (ch('bidInstructions')) out.bidInstructions = s(V.bidInstructions);
    if (['walkDate', 'walkTime', 'walkLocation', 'walkMandatory'].some(ch)) out.siteWalk = { date: day(V.walkDate), time: hm(V.walkTime), location: s(V.walkLocation), mandatory: !!V.walkMandatory, rsvp: arr(J && J.siteWalk && J.siteWalk.rsvp) };
    if (REQ.some(function(r){ return ch('rq_' + r[0]); }) || ['coiGl', 'coiWc', 'coiAuto', 'licensesText', 'mbeWbeText'].some(ch)) { var rq = {}; REQ.forEach(function(r){ rq[r[0]] = !!V['rq_' + r[0]]; }); ['coiGl', 'coiWc', 'coiAuto', 'licensesText', 'mbeWbeText'].forEach(function(k){ rq[k] = s(V[k]); }); out.requirements = rq; }
    if (ch('alternates')) out.alternates = lines(V.alternates);
    if (ch('unitPrices')) out.unitPrices = lines(V.unitPrices);
    if (ch('bidForm')) out.bidForm = bfList(V.bidForm, J);
    if (ch('internalNotes')) out.internalNotes = s(V.internalNotes);
    if (V.showContacts && (s(V.est) || s(V.pm))) { var jc = (J && J.contacts) || {}; if (low(jc.estName) !== low(V.est) || low(jc.pmName) !== low(realPm())) out.contacts = contacts(V); }
    return out;
  }
  /* the post's body: checked, then the details, our due date, the PM / estimator subs write to */
  function apply(body){
    var m = check(body && body.due); if (m) return m;
    var V = st.v; body.details = details();
    if (day(V.ourDue) || st.base.ourDue || (o.our && o.our.date)) { body.ourDue = day(V.ourDue); body.ourDueTime = day(V.ourDue) ? hm(V.ourDueTime) : ''; }
    if (o.specs && s(V.specs)) body.specs = s(V.specs);
    var who = realPm() || s(V.est); if (who) { var u = userBy(who); body.pmName = who; body.pmEmail = low(u && u.email) || s(body.pmEmail); }
    return '';
  }
  /* ── estimator / PM → the lead / job: an Owner's pick is assigned now; anyone else's PM pick waits on an Owner (✅ Approvals) ── */
  function assign(r){
    if (r && r.detailsError) toast('Posted — but the details were not saved: ' + r.detailsError, true);
    var V = st.v, c = st.c, rec = c.p ? { kind: 'P', id: c.pid, x: c.p } : (c.leadId ? { kind: 'L', id: c.leadId, x: c.l } : null);
    if (!rec) { st.saved = []; return Promise.resolve([]); }
    return saveWho(rec, s(V.est), s(V.pm)).then(function(x){ st.saved = x; return x; }, function(e){ warn(e); return []; });
  }
  function setCtx(c){
    st.c = ctxOf(c); var g = guess(st.c, st.J);
    if (!st.touched.est) st.v.est = g.est; if (!st.touched.pm) st.v.pm = g.pm; st.g0 = g;
    var t = st.touched, v2 = fromLead(JSON.parse(JSON.stringify(st.v)), st.c);
    ['walkDate', 'walkTime', 'walkLocation', 'walkMandatory', 'rq_bond', 'rq_prevailingWage', 'projectType'].forEach(function(k){ if (!t[k]) st.v[k] = v2[k]; });
  }
  st.api = { html: html, bind: bind, read: read, check: check, details: details, apply: apply, assign: assign, setCtx: setCtx, tab: showTab,
    state: function(){ read(); return { ctx: { pid: st.c.pid, leadId: st.c.leadId }, values: JSON.parse(JSON.stringify(st.v)), tab: st.tab, err: st.err, pmLocked: pmLocked(st.c), saved: st.saved || null }; } };
  return st.api;
}
/* ── saving who: the lead (the Leads page's own patchLead + assign — its activity line, its assignment notice / text, the hold ends) or the job ── */
function me(){ try { var m = W._gcMeNow || {}; return { name: s(m.name), email: low(m.email || (W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email())) }; } catch (e) { return { name: '', email: '' }; } }
function allLeads(){ var L = []; try { L = W._gcLeadsHubKit && W._gcLeadsHubKit.all ? arr(W._gcLeadsHubKit.all()) : []; } catch (e) {} return L.length ? L : arr(crm().leads); }
function leadNow(id){ var f = function(x){ return x && s(x.id) === s(id); }; return allLeads().filter(f)[0] || arr(crm().leads).filter(f)[0] || null; }
function projNow(id){ return arr(crm().projects).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
function act(x, text){ var a = arr(x.activity).slice(); a.push({ type: 'assign', text: text, at: nowIso(), by: me().name || me().email }); x.activity = a.slice(-200); }
function patchL(id, f){
  var H = W._gcLeadsHub, viaSet = function(){
  try { if (typeof W._setLeads === 'function') { W._setLeads(function(list){ return arr(list).map(function(x){ if (!x || s(x.id) !== s(id)) return x; var y = Object.assign({}, x); f(y); y.updatedAt = nowIso(); return y; }); }); return Promise.resolve(true); } } catch (e) { warn(e); }
  return Promise.resolve(false); };
  /* the Leads page's own save (its screen redraws at once); when it does not have the lead, the app's lead list */
  if (H && H.patchLead) return Promise.resolve(H.patchLead(id, f)).then(function(ok){ return ok || viaSet(); }, viaSet);
  return viaSet();
}
function patchP(id, f){
  if (typeof W._setProjects !== 'function') return false;
  try { W._setProjects(function(prev){ return arr(prev).map(function(x){ if (!x || s(x.id) !== s(id)) return x; var y = Object.assign({}, x, { updatedAt: nowIso() }); f(y); return y; }); }); return true; } catch (e) { warn(e); return false; }
}
/* the lead's real assignment (an Owner's pick / an approval) through the hub's normal assign */
function assignLead(id, est, pm){
  var H = W._gcLeadsHub, l = leadNow(id) || {}, chE = !!est && low(est) !== low(estOfL(l)), chP = !!pm && low(pm) !== low(pmOfL(l));
  if (!chE && !chP) return Promise.resolve(false);
  var at = nowIso(), m = me().name;
  var set = function(x){ if (chE) x.estimator = est; if (chP) { x.pm = pm; delete x.pmPending; } };
  if (!(H && H.patchLead && H.assign)) return patchL(id, function(x){ set(x); x.assignedAt = at; x.assignedBy = m; }).then(function(){ try { W.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: id, to: chP ? pm : est } })); } catch (e) {} return true; });
  return patchL(id, set).then(function(){
    var L = leadNow(id) || l;
    /* which field the normal assign writes (patch BIDROLE: a bid → the estimator until it has a PM an Owner set) */
    var f = isBid(L) && ((!s(L.pm) && !/won/i.test(s(L.stage))) || !isAdmin()) ? 'estimator' : 'pm';
    var first = f === 'estimator' ? (chE ? est : '') : (chP ? pm : ''), other = f === 'estimator' ? (chP ? pm : '') : (chE ? est : '');
    return Promise.resolve(first ? H.assign(id, first) : true).then(function(){
      if (!other) return true;
      return patchL(id, function(x){ act(x, (f === 'estimator' ? 'PM' : 'Estimator') + ': ' + other + ' (📢 bid portal form)'); if (!first) { x.assignedAt = at; x.assignedBy = m; } })
        .then(function(){ try { W.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: id, to: other } })); } catch (e) {} return true; });
    });
  }).then(function(r){   /* the hub did not have this lead (not on its list yet): the fields go on through the app's lead list */
    var L2 = leadNow(id) || {}; if ((chE && low(L2.estimator) !== low(est)) || (chP && low(L2.pm) !== low(pm))) return patchL(id, function(x){ set(x); x.assignedAt = at; x.assignedBy = m; }).then(function(){ try { W.dispatchEvent(new CustomEvent('gc-lead-assigned', { detail: { id: id, to: chP ? pm : est } })); } catch (e) {} return true; });
    return r;
  });
}
function assignJob(id, est, pm){
  var p = projNow(id) || {}, chE = !!est && low(est) !== low(p.estimator), chP = !!pm && low(pm) !== low(p.pm || p.projectManager), pu = userBy(pm);
  if (!chE && !chP) return false;
  var ok = patchP(id, function(y){ if (chE) y.estimator = est; if (chP) { y.pm = pm; if (pu && pu.email) y.pmEmail = low(pu.email); delete y.pmPending; act(y, 'PM: ' + pm); } });
  if (ok && chP) { try { if (W._gcNotify) W._gcNotify(pm, { kind: 'assign', title: 'You are the PM on ' + s(p.name || 'a job'), body: 'Assigned by ' + (me().name || 'an Owner') + '.', link: '#job/' + s(id) }); } catch (e) {} }
  return ok;
}
/* a PM picked by someone who is not an Owner: kept apart (pmPending) — the PM's pages and texts read pm, never this */
function pendPm(rec, pm){
  var cur = rec.kind === 'P' ? s((projNow(rec.id) || {}).pm) : pmOfL(leadNow(rec.id)), was = pendOf(rec.kind === 'P' ? projNow(rec.id) : leadNow(rec.id));
  if (!pm || low(pm) === low(cur) || (was && low(was.name) === low(pm))) return Promise.resolve(false);
  var u = userBy(pm), m = me(), pend = { name: pm, email: low(u && u.email), by: m.name, byEmail: m.email, byRole: (function(){ var x = userBy(m.email) || userBy(m.name); return x ? s(x.role) : ''; })(), at: nowIso() };
  var f = function(x){ x.pmPending = pend; delete x.pmDeclined; act(x, 'PM picked: ' + pm + ' — waiting for Owner approval'); };
  var done = rec.kind === 'P' ? Promise.resolve(patchP(rec.id, f)) : patchL(rec.id, f);
  return done.then(function(){ LOG.push({ at: nowIso(), pending: rec.kind + ':' + rec.id, pm: pm }); try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} return true; });
}
function saveWho(rec, est, pm){
  var out = [], own = isAdmin();
  var p1 = rec.kind === 'P' ? Promise.resolve(assignJob(rec.id, est, own ? pm : '')) : assignLead(rec.id, est, own ? pm : '');
  return p1.then(function(x){ if (x) out.push(rec.kind === 'P' ? 'job' : 'lead'); return own ? false : pendPm(rec, pm); }).then(function(x){ if (x) out.push('pm-pending'); return out; });
}
/* ── ✅ Approvals (Owners): "Estimator picked <PM> as PM for <job> — Approve / Pick another / Decline" ── */
var LOG = [];
function pendingList(){
  var out = [];
  allLeads().forEach(function(l){ if (l && !l.deleted && !l.archived && pendOf(l)) out.push({ kind: 'L', id: s(l.id), x: l, p: pendOf(l), name: s(l.name || l.title || l.company) || 'a lead' }); });
  arr(crm().projects).forEach(function(p){ if (p && !p.deleted && !p.archived && pendOf(p)) out.push({ kind: 'P', id: s(p.id), x: p, p: pendOf(p), name: [s(p.autoPO), s(p.name)].filter(Boolean).join(' · ') || 'a job' }); });
  return out;
}
function refreshAppr(){ try { if (W._gcApprovalsRefresh) W._gcApprovalsRefresh(); } catch (e) {} try { if (W._gcApprovalSetFresh) W._gcApprovalSetFresh(); } catch (e) {} }
function approvePm(kind, id, name){
  if (!isAdmin()) { toast('Only an Owner approves the PM.', true); return Promise.resolve(false); }
  var x = kind === 'P' ? projNow(id) : leadNow(id), pd = pendOf(x); name = s(name) || s(pd && pd.name); if (!name) return Promise.resolve(false);
  var by = me().name || 'Owner';
  var go = kind === 'P' ? Promise.resolve(assignJob(id, '', name)) : assignLead(id, '', name);
  return go.then(function(){
    var f = function(y){ delete y.pmPending; act(y, (pd && low(pd.name) !== low(name) ? 'PM set to ' + name + ' (instead of ' + pd.name + ')' : 'PM approved: ' + name) + ' by ' + by); };
    return kind === 'P' ? patchP(id, f) : patchL(id, f);
  }).then(function(){ LOG.push({ at: nowIso(), approved: kind + ':' + id, pm: name }); toast('✅ ' + name + ' is the PM' + (pd && pd.by ? ' — ' + pd.by + ' picked them' : '')); refreshAppr(); return true; });
}
function declinePm(kind, id){
  if (!isAdmin()) { toast('Only an Owner declines the PM pick.', true); return Promise.resolve(false); }
  var x = kind === 'P' ? projNow(id) : leadNow(id), pd = pendOf(x); if (!pd) return Promise.resolve(false);
  var by = me().name || 'Owner', what = kind === 'P' ? s(x && x.name) : s(x && (x.name || x.title));
  var f = function(y){ delete y.pmPending; y.pmDeclined = { name: pd.name, by: by, at: nowIso(), pickedBy: pd.by }; act(y, 'PM pick declined: ' + pd.name + ' (by ' + by + ')'); };
  return Promise.resolve(kind === 'P' ? patchP(id, f) : patchL(id, f)).then(function(){
    /* the person who picked hears it in the app (a push — never a text) */
    try { if (W._gcNotify && (pd.byEmail || pd.by)) W._gcNotify(pd.byEmail || pd.by, { kind: 'info', quiet: true, title: 'PM pick declined', body: by + ' declined ' + pd.name + ' as PM for ' + (what || 'the job') + '. Pick another on its 📢 bid portal form.', link: kind === 'P' ? '#job/' + id : '#lead/' + id }); } catch (e) {}
    LOG.push({ at: nowIso(), declined: kind + ':' + id }); toast('Declined — ' + (pd.by || 'the estimator') + ' is told in the app'); refreshAppr(); return true;
  });
}
function pickAnother(kind, id){ try { if (W._gcBidPost && W._gcBidPost.open) { var r = W._gcBidPost.open(kind === 'P' ? { pid: id } : { leadId: id }); var n = 0; (function t(){ var b = D.querySelector('#gcbp-modal [data-pf-tab="people"]'); if (b) { b.click(); var p = D.getElementById('gcpf-pm'); if (p) p.focus(); } else if (n++ < 30) setTimeout(t, 200); })(); return r; } } catch (e) { warn(e); } }
function apxRows(sc, now){
  if (!isAdmin() || (sc && sc.kind && sc.kind !== 'admin')) return [];
  return pendingList().map(function(it){ var pd = it.p, who = s(pd.byRole) && /estimat/i.test(pd.byRole) ? 'Estimator' : s(pd.byRole) || 'Staff';
    return { apdtSrc: function(){ return it; } /* patch OPENPDF: 🔍 Details */, key: 'pmpick:' + it.kind + ':' + it.id, id: it.id, src: 'pmpick', group: 'other', kind: 'pm_pick', kindL: 'PM pick', icon: '👷',
      title: who + ' ' + s(pd.by || '') + ' picked ' + s(pd.name) + ' as PM for ' + it.name, pid: it.kind === 'P' ? it.id : '', job: it.name, pm: s(pd.name), step: 'admin', waits: 'an Owner', since: Date.parse(pd.at) || 0, clock: '', amount: 0, mine: true, escalated: false,
      chain: 'The PM is not told until an Owner approves',
      approve: { l: '✅ Approve', f: function(){ return approvePm(it.kind, it.id); } },
      edit: { l: '👤 Pick another', f: function(){ return pickAnother(it.kind, it.id); } },
      doc: { l: '✕ Decline', f: function(){ return declinePm(it.kind, it.id); } }, open: null };
  });
}
W._gcApxExtra = arr(W._gcApxExtra); W._gcApxExtra.push(apxRows);

function css(){
  if (D.getElementById('gcpf-css')) return;
  var st = D.createElement('style'); st.id = 'gcpf-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gcpf{border:1px solid #eadfb8;background:#fffdf6;border-radius:12px;padding:10px 12px;margin:10px 0 4px;box-sizing:border-box;max-width:100%;color:#1f2937}'
    + '.gcpf .gcpf-hd{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:baseline;font-size:13px;margin-bottom:6px}'
    + '.gcpf .gcpf-tabs{display:flex;gap:4px;overflow-x:auto;-webkit-overflow-scrolling:touch;border-bottom:1px solid #eadfb8;margin:0 -2px 8px;padding:0 2px}'
    + '.gcpf .gcpf-tab{flex:0 0 auto;border:1px solid transparent;border-bottom:0;background:none;border-radius:8px 8px 0 0;padding:7px 10px;font:600 12.5px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#57534e;cursor:pointer;min-height:36px}'
    + '.gcpf .gcpf-tab.on{background:#fff;border-color:#eadfb8;color:#1f2937;box-shadow:inset 0 3px 0 #d4a017}'
    + '.gcpf .gcpf-pane{display:none}.gcpf .gcpf-pane.on{display:block}'
    + '.gcpf .gcpf-l{display:block;font-weight:700;font-size:13px;margin:10px 0 4px}.gcpf .gcpf-mut{color:#6b7280;font-size:12px;font-weight:400}'
    + '.gcpf .gcpf-req{color:#b91c1c;font-weight:700}.gcpf .gcpf-err{color:#b91c1c;font-weight:600;min-height:0;margin-top:6px;font-size:13px}.gcpf .gcpf-err:empty{display:none}'
    + '.gcpf input[type=text],.gcpf input[type=date],.gcpf input[type=time],.gcpf select,.gcpf textarea{width:100%;box-sizing:border-box;border:1px solid #d6d3d1;border-radius:8px;padding:8px 10px;font:inherit;background:#fff;min-height:38px;color:#1f2937}'
    + '.gcpf [aria-invalid=true]{border-color:#b91c1c!important;box-shadow:0 0 0 2px #fecaca}'
    + '.gcpf .gcpf-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.gcpf .gcpf-row{display:flex;gap:6px;align-items:center;margin-top:4px}.gcpf .gcpf-wrap{flex-wrap:wrap}.gcpf .gcpf-wrap>input{flex:1 1 160px;width:auto}'
    + '.gcpf .gcpf-ck{display:inline-flex;gap:5px;align-items:center;margin:6px 10px 0 0;font-size:13px;white-space:nowrap}'
    + '.gcpf-req{color:#b91c1c;font-weight:700}.gcpf .gcpf-pend{margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef3c7;border:1px solid #fcd34d;color:#78350f;font-size:12.5px}'
    + '@media(max-width:560px){.gcpf .gcpf-g2{grid-template-columns:1fr}.gcpf{padding:8px}.gcpf .gcpf-row{flex-wrap:wrap}.gcpf .gcpf-row>input[type=date]{flex:1 1 140px}}';
  D.head.appendChild(st);
}
W._gcPortForm = { create: create, ids: IDS, people: people, css: css, pending: pendingList, approve: approvePm, decline: declinePm, pickAnother: pickAnother, rows: apxRows, saveWho: saveWho, log: function(){ return LOG.slice(); } };
try { console.log('[GC] patch PORTFORM: one "put on the portal" form part (estimator, PM, dates, requirements…) — _gcPortForm'); } catch (e) {}
})(window, document);
</script>
