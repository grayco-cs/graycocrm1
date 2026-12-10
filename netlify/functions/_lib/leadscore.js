/* netlify/functions/_lib/leadscore.js — ONE copy: the CRM's 📊 Lead scoreboard (pasted into index.html word for word by
   tools/patch_LEADSCORE.py, window.__gcLeadScore) and the Marketing Manager's server answer (soc.js op mm_leadscore, sources only,
   no names). Owner 12/7: "Lead scoreboard — shows which lead sources actually turn into signed jobs and how fast each PM follows
   up. You can see where to spend marketing money and who needs a nudge."
   Pure functions, no network, no DOM. It stands on the marketing numbers (_lib/mktmath.js, window.__gcMktMath): the same leads
   (no tests, duplicates, deleted / merged / cleaned-up leads, imported copies, Google LSA leads marked bad or not marked yet),
   the same source of each lead, the same "won" (= signed: the job is approved / active / completed, or the lead is marked won),
   the same job value (contract + approved change orders; what was invoiced when there is no contract amount) and the same spend
   (💵 Ad spend lines, the Google Ads / Meta pulls, advertising charges in Expenses).
   The period: the leads that ARRIVED between `from` and `to` (Memphis days), each followed to today — so every number on a row
   and the list behind it are the same leads.
     appointment   the lead has an appointment (apptDate / apptSetAt) or got to Site Visit or further (Estimate Sent, Negotiating,
                   Won), or an estimate was sent, or it was signed — a funnel: signed ≤ estimates ≤ appointments ≤ leads
     estimate sent estimateSentAt / proposalSentAt on the lead or its job, an estimate for it marked sent / approved, the stage
                   Estimate Sent / Negotiating, or signed
     close rate    signed ÷ decided (signed + lost); the clean-up's closes are not losses; open leads are not in it
     spend         the source's spend lines; a month only partly inside the period counts for the days inside it (a month's spend
                   spread evenly over its days — the current month over the days so far)
   A lead whose GrayCo-or-own source is still disputed (🏷 Lead source to confirm, patch LEADSRC2) is on the "🏷 Source to confirm"
   row; a lead with no source on "❓ Unknown source". Residential leads and commercial bids are kept apart (segment 'res' / 'com').
   The people (role-based: the people list's Project Managers / Estimators / Assistant PMs / Sales, plus anyone a lead is assigned
   to — never a name in code): leads assigned, time to first contact (the first call / text / e-mail / visit logged on the lead
   after it was assigned — the lead log, ✅ Contacted, a booked appointment), % within 1 hour / the same day, follow-ups overdue now
   (an open lead's follow-up date before today — the PM Home rule), estimates sent, close rate, signed revenue, and a gentle
   "needs a nudge" (follow-ups overdue, or first contact slower than the team's median). */
(function(root, factory){
  var M = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = M;
  if (root && typeof root === 'object' && typeof root.document !== 'undefined') root.__gcLeadScore = M;
})(typeof self !== 'undefined' ? self : this, function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var x = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(x) ? x : 0; }
function r2(x){ return Math.round(x * 100) / 100; }
function r1(x){ return Math.round(x * 10) / 10; }
function tms(v){ if (v == null || v === '') return NaN; if (typeof v === 'number') return v; var t = Date.parse(s(v)); return isFinite(t) ? t : NaN; }
function mm(D){
  if (D && D.MM) return D.MM;
  if (typeof module === 'object' && module && module.exports && typeof require === 'function') return require('./mktmath.js');
  return root && root.__gcMktMath;
}
var DAY = 864e5;
function dayNum(d){ return Math.round(Date.parse(d + 'T12:00:00Z') / DAY); }
function addDays(d, k){ return new Date((dayNum(d) + k) * DAY).toISOString().slice(0, 10); }
function daysIn(m){ var y = +m.slice(0, 4), mo = +m.slice(5, 7); return new Date(Date.UTC(y, mo, 0)).getUTCDate(); }
function median(a){ if (!a.length) return null; var b = a.slice().sort(function(x, y){ return x - y; }), k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; }
var UNKNOWN = '❓ Unknown source', DISPUTED = '🏷 Source to confirm';
var PEOPLE_RE = /project manager|\bpm\b|estimat|assistant pm|\bapm\b|sales/i;
var TOUCH_RE = /^(call|text|sms|email|e-mail|mail|visit|site ?visit|meeting|appt|appointment|contact(ed)?|voicemail)$/i;
var TOUCH_TXT = /^(📞|💬|✉️|📍)|^(called|texted|e-?mailed|visited|left (a )?voicemail|spoke|talked|met )/i;

/* the range: { from, to } Memphis days; days = 30 / 90 / 365 back from today, or the custom dates */
function range(o, today){
  o = o || {}; today = s(today);
  var f = s(o.from), t = s(o.to);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f) && /^\d{4}-\d{2}-\d{2}$/.test(t)) { if (f > t) { var x = f; f = t; t = x; } return { from: f, to: t > today ? today : t, days: dayNum(t > today ? today : t) - dayNum(f) + 1, custom: true }; }
  var n = Math.max(1, Math.min(3660, Math.round(num(o.days) || 90)));
  return { from: addDays(today, -(n - 1)), to: today, days: n, custom: false };
}
/* the spend of the period: each month's line spread over its days (the current month over the days so far) */
function spendIn(rows, from, to, today){
  var by = {}, lines = [];
  arr(rows).forEach(function(x){
    var m = s(x.month).slice(0, 7); if (!/^\d{4}-\d{2}$/.test(m)) return;
    var a = m + '-01', z = m + '-' + ('0' + daysIn(m)).slice(-2); if (z > today) z = today; if (a > z) return;
    var lo = a > from ? a : from, hi = z < to ? z : to; if (lo > hi) return;
    var part = (dayNum(hi) - dayNum(lo) + 1) / (dayNum(z) - dayNum(a) + 1), amt = num(x.amount) * part;
    if (!(amt > 0)) return;
    by[x.channel] = (by[x.channel] || 0) + amt;
    lines.push({ channel: x.channel, month: m, amount: r2(num(x.amount)), counted: r2(amt), part: r2(part), origin: s(x.origin) });
  });
  Object.keys(by).forEach(function(k){ by[k] = r2(by[k]); });
  return { by: by, lines: lines };
}
function disputed(x){ var d = x && x.leadSourceDisputed; return !!(d && typeof d === 'object' && !d.resolved); }
function assigneeOf(l, p){ return s(l ? (l.pm || l.estimator || l.apm || l.assignedTo) : '') || s(p ? (p.pm || p.estimator || p.projectManager) : ''); }
function stageOf(l){ var st = low(l && (l.stage || l.status)); if (/won|sold|signed/.test(st)) return 'won'; if (/lost|dead|declin|no ?bid/.test(st)) return 'lost'; if (/negotiat/.test(st)) return 'neg'; if (/estimate|quote|proposal|submit|sent/.test(st)) return 'est'; if (/estimating/.test(st)) return 'estg'; if (/portal/.test(st)) return 'portal'; if (/site|visit|appoint|inspect|measure/.test(st)) return 'visit'; if (/contact/.test(st)) return 'contacted'; return 'new'; }
function arrivedMs(l, p){
  var x = l || p || {}, ex = (l && l.leadExtra) || {};
  var c = [x.receivedAt, ex.receivedAt, x.inboxAt, x.createdAt, x.created, x.date];
  for (var i = 0; i < c.length; i++) { var t = tms(c[i]); if (isFinite(t)) return t; }
  return NaN;
}
/* the first contact after the lead was assigned: a call / text / e-mail / visit in the lead log, ✅ Contacted, a booked appointment */
function firstContact(l, startMs){
  var best = NaN, why = '';
  function see(t, w){ t = tms(t); if (!isFinite(t) || t < startMs - 60e3) return; if (!isFinite(best) || t < best) { best = t; why = w; } }
  arr(l.activity).forEach(function(a){ var ty = s(a.type || a.kind); if (TOUCH_RE.test(ty) || (!ty || /^note$/i.test(ty)) && TOUCH_TXT.test(s(a.text || a.t))) see(a.at, (ty || 'logged') + ': ' + s(a.text || a.t).slice(0, 60)); });
  arr(l.calls).forEach(function(a){ see(a.at || a.date, 'call'); });
  arr(l.followUps).forEach(function(a){ see(a.at || a.date, 'follow-up'); });
  arr(l.contactLog).forEach(function(a){ see(a.at || a.date, 'contact log'); });
  see(l.contactedAt, '✅ Contacted'); see(l.firstContactAt, 'first contact'); see(l.apptSetAt, 'appointment booked');
  return isFinite(best) ? { at: best, why: why } : null;
}
function fuDay(l){ var v = s(l.nextAt || l.followUpDate || l.followUpAt || l.followUp || l.nextStepDate || l.nextActionDate); return v ? v.slice(0, 10) : ''; }
function openLead(l){
  if (!l || l.deleted || l._deleted || l.archived || l.dismissed || s(l.mergedInto) || l.converted === true || s(l.convertedAt)) return false;
  var st = stageOf(l); return st !== 'won' && st !== 'lost' && !/^(won|lost|dead|closed|archived|converted|dismissed|declined)$/i.test(s(l.status));
}

/* D = { leads, projects, estimates, invs, users, spend, expenses, srcfix, normSource, isBid, contractOf, needsContact, waitState,
         now (ms), from, to | days, segment 'res'|'com'|'all', sourcesOnly, redact, soldValues } */
function compute(D){
  D = D || {};
  var M = mm(D); if (!M || !M.compute) throw new Error('the marketing numbers (mktmath) are not loaded');
  var nowMs = isFinite(tms(D.now)) ? tms(D.now) : Date.now(), today = M.ctDay(nowMs);
  var R = range(D, today), from = R.from, to = R.to, seg = /^(res|com|all)$/.test(s(D.segment)) ? s(D.segment) : 'res';
  var redact = !!D.redact, money = !redact || D.soldValues !== false;
  var months = 1; var fm = from.slice(0, 7), tm = today.slice(0, 7); while (M.monthAdd(tm, -(months - 1)) > fm && months < 240) months++;
  var spendRows = M.withExpenseSpend(D.spend, D.expenses, D.normSource);
  var base = M.compute({ leads: D.leads, projects: D.projects, invs: D.invs, expenses: [], spend: spendRows, srcfix: D.srcfix, users: D.users, now: today, basis: 'contract', months: months,
    normSource: D.normSource, isBid: D.isBid, contractOf: D.contractOf, waitState: D.waitState });
  var leadById = {}, jobById = {};
  arr(D.leads).forEach(function(l){ if (l.id != null) leadById[s(l.id)] = l; });
  arr(D.projects).forEach(function(p){ if (p.id != null) jobById[s(p.id)] = p; });
  var estBy = {};
  arr(D.estimates).forEach(function(e){ if (e.deleted) return; if (!/sent|approv|accept|signed|won|viewed|deliver/i.test(s(e.status)) && !s(e.sentAt)) return; [e.leadId, e.fromLeadId, e.pid, e.projectId, e.jobId].forEach(function(k){ if (s(k)) estBy[s(k)] = 1; }); });
  var needs = typeof D.needsContact === 'function' ? D.needsContact : null;

  /* the leads of the period, one record each */
  var pool = arr(base.marketing).concat(arr(base.leads).filter(function(o){ return o.bid; }));
  var recs = [], items = {}, n = 0;
  pool.forEach(function(o){
    if (!o.date || o.date < from || o.date > to) return;
    if (seg === 'res' && o.bid) return; if (seg === 'com' && !o.bid) return;
    var l = o.kind === 'lead' ? leadById[o.id] : null, p = o.jobId ? jobById[o.jobId] : null;
    var src = disputed(l) || disputed(p) ? DISPUTED : o.bid ? '🏗 ' + (s(o.platform) || 'Bid invitation') : (o.channel === '(not set)' || !o.channel ? UNKNOWN : o.channel);
    var st = l ? stageOf(l) : (o.won ? 'won' : o.lost ? 'lost' : 'new');
    var est = !!o.won || st === 'est' || st === 'neg' || !!(l && (s(l.estimateSentAt) || s(l.proposalSentAt) || estBy[s(l.id)])) || !!(p && (s(p.estimateSentAt) || s(p.proposalSentAt) || estBy[s(p.id)]));
    var appt = est || st === 'visit' || !!(l && (s(l.apptDate) || s(l.apptSetAt)));
    var who = assigneeOf(l, p);
    var r = { id: s(o.id), kind: o.kind, date: o.date, source: src, channel: o.channel, bid: !!o.bid, who: who, won: !!o.won, lost: !!o.lost, value: o.won ? r2(num(o.value)) : 0,
      appt: appt, est: est, stage: o.won ? 'Signed' : o.lost ? 'Lost' : ({ new: 'New', contacted: 'Contacted', visit: 'Site visit', portal: 'On portal', estg: 'Estimating', est: 'Estimate sent', neg: 'Negotiating', won: 'Won', lost: 'Lost' }[st] || 'Open'), label: o.label, jobId: o.jobId || '' };
    /* first contact (leads only) */
    if (l && !o.bid || l && o.bid && needs) {
      var ok = true; if (needs) { try { ok = !!needs(l); } catch (e) { ok = !o.bid; } }
      if (ok) {
        var arr0 = arrivedMs(l, p), asg = tms(l.assignedAt), start = isFinite(asg) && (!isFinite(arr0) || asg >= arr0) ? asg : arr0;
        if (isFinite(start)) { var fc = firstContact(l, start); r.contact = { start: start, at: fc ? fc.at : null, why: fc ? fc.why : '', h: fc ? r2((fc.at - start) / 3600e3) : null,
          in1h: !!fc && fc.at - start <= 3600e3, sameDay: !!fc && M.ctDay(fc.at) === M.ctDay(start), waitingH: fc ? null : r1((nowMs - start) / 3600e3) }; }
      }
    }
    r.key = redact ? 'x' + (++n) : r.id;
    recs.push(r); items[r.key] = itemOf(r, redact, money);
  });

  /* ── by source ── */
  var sp = seg === 'com' ? { by: {}, lines: [] } : spendIn(base.spend && base.spend.rows, from, to, today);
  var rowsBy = {};
  function srow(k){ return rowsBy[k] || (rowsBy[k] = { key: k, source: k, leads: 0, appts: 0, ests: 0, signed: 0, lost: 0, decided: 0, revenue: 0, spend: 0, ids: { leads: [], appts: [], ests: [], signed: [], decided: [], lost: [] } }); }
  recs.forEach(function(r){ var x = srow(r.source); x.leads++; x.ids.leads.push(r.key);
    if (r.appt) { x.appts++; x.ids.appts.push(r.key); } if (r.est) { x.ests++; x.ids.ests.push(r.key); }
    if (r.won) { x.signed++; x.ids.signed.push(r.key); x.revenue += r.value; x.decided++; x.ids.decided.push(r.key); }
    else if (r.lost) { x.lost++; x.ids.lost.push(r.key); x.decided++; x.ids.decided.push(r.key); } });
  Object.keys(sp.by).forEach(function(ch){ if (sp.by[ch] > 0) srow(ch).spend = sp.by[ch]; });
  function finish(x){
    x.revenue = r2(x.revenue); x.spend = r2(x.spend);
    x.closeRate = x.decided ? r1(x.signed / x.decided * 100) : null;
    x.avgJob = x.signed ? r2(x.revenue / x.signed) : null;
    x.cpl = x.spend && x.leads ? r2(x.spend / x.leads) : null;
    x.cps = x.spend && x.signed ? r2(x.spend / x.signed) : null;
    x.roas = x.spend ? r2(x.revenue / x.spend) : null;
    if (!money) { x.revenue = null; x.avgJob = null; x.roas = null; }
    return x;
  }
  var srcRows = Object.keys(rowsBy).map(function(k){ return finish(rowsBy[k]); });
  var order = M.CHANNEL_ORDER || [];
  srcRows.sort(function(a, b){ var sa = a.key === UNKNOWN || a.key === DISPUTED ? 1 : 0, sb = b.key === UNKNOWN || b.key === DISPUTED ? 1 : 0; return sa - sb || b.leads - a.leads || (order.indexOf(a.key) - order.indexOf(b.key)) || (a.key < b.key ? -1 : 1); });
  var tot = srow.call(null, '__total'); delete rowsBy.__total;
  tot.key = 'total'; tot.source = 'All sources';
  srcRows.forEach(function(x){ ['leads', 'appts', 'ests', 'signed', 'lost', 'decided'].forEach(function(k){ tot[k] += x[k]; }); tot.revenue += num(x.revenue); tot.spend += x.spend; Object.keys(x.ids).forEach(function(k){ tot.ids[k] = tot.ids[k].concat(x.ids[k]); }); });
  finish(tot);
  /* best / worst of each column (real sources only, enough data) */
  var COLS = { closeRate: { hi: true, ok: function(x){ return x.decided >= 2; } }, revenue: { hi: true, ok: function(x){ return x.leads >= 1; } }, avgJob: { hi: true, ok: function(x){ return x.signed >= 1; } },
    signed: { hi: true, ok: function(x){ return x.leads >= 1; } }, cpl: { hi: false, ok: function(x){ return x.cpl != null; } }, cps: { hi: false, ok: function(x){ return x.cps != null; } }, roas: { hi: true, ok: function(x){ return x.roas != null; } } };
  var best = {}, worst = {};
  Object.keys(COLS).forEach(function(c){
    var C = COLS[c], L = srcRows.filter(function(x){ return x.key !== UNKNOWN && x.key !== DISPUTED && x[c] != null && C.ok(x); });
    if (L.length < 2) return;
    L.sort(function(a, b){ return C.hi ? b[c] - a[c] : a[c] - b[c]; });
    if (L[0][c] === L[L.length - 1][c]) return;
    best[c] = L[0].key; worst[c] = L[L.length - 1].key;
  });

  /* ── by person ── */
  var people = null;
  if (!D.sourcesOnly && !redact) {
    var users = arr(D.users).filter(function(u){ return u.active !== false && !u.deleted && s(u.name); });
    var byName = {}; users.forEach(function(u){ byName[low(u.name)] = u; });
    var pBy = {};
    function prow(name){ var k = low(name) || '(unassigned)'; if (pBy[k]) return pBy[k]; var u = byName[k];
      return (pBy[k] = { key: k, name: u ? s(u.name) : (name ? s(name) : 'Unassigned'), role: u ? s(u.role) : (name ? 'not on the people list' : ''), assigned: 0, contactable: 0, contacted: 0, hours: [], in1h: 0, sameDay: 0, notYet: 0, overdue: 0, ests: 0, signed: 0, lost: 0, decided: 0, revenue: 0,
        ids: { assigned: [], contacted: [], in1h: [], sameDay: [], notYet: [], slow: [], overdue: [], ests: [], signed: [], decided: [] } }); }
    users.forEach(function(u){ if (PEOPLE_RE.test(s(u.role) + ' ' + s(u.title) + ' ' + s(u.profile))) prow(u.name); });
    recs.forEach(function(r){ var x = prow(r.who); x.assigned++; x.ids.assigned.push(r.key);
      if (r.est) { x.ests++; x.ids.ests.push(r.key); }
      if (r.won) { x.signed++; x.ids.signed.push(r.key); x.revenue += r.value; x.decided++; x.ids.decided.push(r.key); } else if (r.lost) { x.lost++; x.decided++; x.ids.decided.push(r.key); }
      if (r.contact) { x.contactable++;
        if (r.contact.at != null) { x.contacted++; x.ids.contacted.push(r.key); x.hours.push(r.contact.h); if (r.contact.in1h) { x.in1h++; x.ids.in1h.push(r.key); } if (r.contact.sameDay) { x.sameDay++; x.ids.sameDay.push(r.key); } }
        else { x.notYet++; x.ids.notYet.push(r.key); } } });
    /* follow-ups overdue NOW (every open lead, not only the period's) */
    var fuItems = {};
    arr(D.leads).forEach(function(l){ if (!openLead(l)) return; var d = fuDay(l); if (!d || d >= today) return; var who = assigneeOf(l, null); var x = prow(who); x.overdue++;
      var k = 'fu:' + s(l.id); x.ids.overdue.push(k); fuItems[k] = { id: s(l.id), kind: 'lead', label: s(l.name || l.client) || '(no name)', date: M.ctDay(arrivedMs(l, null)) || '', source: '', who: who, stage: 'Follow-up due ' + d, value: 0 }; });
    Object.keys(fuItems).forEach(function(k){ items[k] = fuItems[k]; });
    var all = []; Object.keys(pBy).forEach(function(k){ all = all.concat(pBy[k].hours); });
    var teamMed = median(all);
    people = Object.keys(pBy).map(function(k){ var x = pBy[k];
      x.revenue = r2(x.revenue); x.medianH = x.hours.length ? r2(median(x.hours)) : null; x.avgH = x.hours.length ? r2(x.hours.reduce(function(a, b){ return a + b; }, 0) / x.hours.length) : null;
      x.pct1h = x.contactable ? r1(x.in1h / x.contactable * 100) : null; x.pctSameDay = x.contactable ? r1(x.sameDay / x.contactable * 100) : null;
      x.closeRate = x.decided ? r1(x.signed / x.decided * 100) : null;
      var why = [];
      if (x.overdue) why.push(x.overdue + ' follow-up' + (x.overdue === 1 ? '' : 's') + ' overdue');
      if (teamMed != null && x.medianH != null && x.hours.length >= 2 && x.medianH > Math.max(1, teamMed * 1.5)) why.push('first contact ' + hrs(x.medianH) + ' (team median ' + hrs(teamMed) + ')');
      if (x.notYet >= 2 && x.notYet * 2 >= x.contactable) why.push(x.notYet + ' leads not contacted yet');
      x.nudge = why.length ? why.join(' · ') : '';
      if (teamMed != null) recs.forEach(function(r){ if (low(r.who || '(unassigned)') === k && r.contact && r.contact.h != null && r.contact.h > Math.max(1, teamMed * 1.5)) x.ids.slow.push(r.key); });
      delete x.hours; return x; }).filter(function(x){ return x.assigned || x.overdue || PEOPLE_RE.test(x.role); });
    people.sort(function(a, b){ return (a.key === '(unassigned)') - (b.key === '(unassigned)') || b.assigned - a.assigned || (a.name < b.name ? -1 : 1); });
    people = { rows: people, teamMedianH: teamMed != null ? r2(teamMed) : null };
  }
  return { from: from, to: to, days: R.days, custom: R.custom, today: today, segment: seg, money: money, redacted: redact,
    sources: { rows: srcRows, total: tot, best: best, worst: worst }, people: people, items: items,
    spend: { any: sp.lines.length > 0, lines: sp.lines }, n: recs.length };
}
function hrs(h){ if (h == null) return '—'; if (h < 1) return Math.max(1, Math.round(h * 60)) + ' min'; if (h < 48) return r1(h) + ' h'; return r1(h / 24) + ' d'; }
function itemOf(r, redact, money){
  if (redact) return { kind: r.kind === 'job' ? 'job' : 'lead', date: r.date, source: r.source, stage: r.stage, value: money && r.won ? r.value : null };
  return { id: r.id, kind: r.kind, label: r.label, date: r.date, source: r.source, who: r.who || 'Unassigned', stage: r.stage, value: r.won ? r.value : 0, jobId: r.jobId,
    firstContact: r.contact ? (r.contact.at != null ? hrs(r.contact.h) + ' (' + r.contact.why + ')' : 'not contacted yet') : '' };
}
/* the list behind a number: table 'src' | 'ppl', row key, metric */
function listOf(res, tbl, key, metric){
  var rows = tbl === 'ppl' ? (res.people ? res.people.rows : []) : res.sources.rows.concat([res.sources.total]);
  var x = rows.filter(function(r){ return r.key === key; })[0]; if (!x || !x.ids[metric]) return [];
  return x.ids[metric].map(function(k){ return res.items[k]; }).filter(Boolean);
}
return { compute: compute, listOf: listOf, range: range, spendIn: spendIn, firstContact: firstContact, median: median, hrs: hrs, UNKNOWN: UNKNOWN, DISPUTED: DISPUTED };
});
