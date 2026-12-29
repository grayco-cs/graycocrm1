/* _lib/payweek.js — patch PAYWEEKLY (owner 12/28): "Every week we will approve payroll for that week and every other week (when we do payroll direct
   deposits) we get review for sub payroll checks too." "Payroll is Sunday to Saturday approved for the previous week on Wednesdays."

   A Wednesday WITH a payroll: the payroll draft of today (payreview-srv.js). Its card now also says what became of the weeks in it.
   A Wednesday WITHOUT one: one card "Payroll week Sun Dec 27 to Sat Jan 2", made from 6 AM. Approving it records who approved which hours; nobody is
   paid by it and nothing is sent. The payroll of the payday stays the only thing that pays, figured from the time clock as always.
   Never in the way of the pay: a week nobody approved is approved with its payroll, and the card says so. Hours that changed after the approval are
   named on the payroll's card. Hours only on the cards (that list is staff-wide); the pay is shown on Payroll > ADP hand-off (adp.js payDrafts).
   One row per week in the service-only store, key gc_payweek_<Sunday>; an earlier approval is kept in its history, never deleted. */
'use strict';
const crypto = require('crypto');
const PR = require('./payreview.js'), PD = require('./paydays.js'), X = require('./payexact.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function n2(v){ const x = parseFloat(v); return isFinite(x) ? x : 0; }
function r2(v){ return Math.round((n2(v) + 1e-9) * 100) / 100; }
function esc(v){ return String(v == null ? '' : v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function SRV(){ return require('./payreview-srv.js'); }   /* the two files need each other: asked for when used */
function key(sun){ return 'gc_payweek_' + sun; }
function cardId(sun){ return 'appr_pay_week_' + sun; }
function span(w){ return PD.nice(w.from) + ' to ' + PD.nice(w.to); }

/* pure: the week that ends on this Saturday, as far as it is still to pay → { sun, from, to, payday, check } or null (paid before) */
function weekOf(sc, sat){
  if (!sc || sc.needs || sat <= sc.paidThrough) return null;
  const sun = PD.addDays(sat, -6), per = PD.periodContaining(sc, sat); if (!per || !per.id) return null;
  return { sun: sun, from: per.start > sun ? per.start : sun, to: sat, payday: per.payday, check: per.end === sat, periodId: per.id };
}
/* pure: the last work week whose approval morning (Wednesday 6 AM; before a bank holiday the business day before) has come */
function lastWeek(sc, today, hour){
  let sat = PD.addDays(today, -PD.dow(today) - 1);
  for (let i = 0; i < 3; i++, sat = PD.addDays(sat, -7)) { const d = PD.weekApproval(sat); if (today > d || (today === d && hour >= 6)) return weekOf(sc, sat); }
  return null;
}
/* the week that needs its own card now; null when its payroll is due (that card approves it) */
function weekDue(sc, today, hour){ const w = lastWeek(sc, today, hour); return w && !w.check ? w : null; }

/* one week from the time clock, with the one payroll rule. L = payreview-srv load(). Days an approved run paid already are still counted: the week
   is what was WORKED, so it does not change when its payroll is approved */
function figure(L, w, iso){
  const S = SRV(), at = require('./autoclockout.js').wall(Date.parse(iso)), names = {}, lines = [], other = [];
  arr(L.users).forEach(function(u){ names[low(u.name)] = 1; });
  function one(prof, left){
    const u = arr(L.users).find(function(x){ return (prof.userId && s(x.id) === s(prof.userId)) || (prof.email && low(x.email) === low(prof.email)) || (s(prof.name) && low(x.name) === low(prof.name)); }) || null;
    const p = X.pay({ prof: prof, rows: S.entriesFor(prof, u, L.lists, L.tomb, names), from: w.from, clockFrom: w.sun, to: w.to, weekStartDay: 0, classRate: L.classRate, today: at.day, nowMin: at.min, paid: w.from > w.sun ? [[w.sun, PD.addDays(w.from, -1)]] : [] }), h = p.hours;
    if (!h.total && !h.cls && !h.needs.length && !h.open.length) return;
    lines.push({ empId: s(prof.userId || prof.name), name: s(prof.name), reg: h.reg, ot: h.ot, em: h.em, cls: h.cls, hours: r2(h.reg + h.ot), gross: p.gross, noRate: !!p.noRate, left: !!left,
      needs: h.needs.map(function(x){ return { date: s(x.date), clockIn: s(x.clockIn) }; }), open: h.open.map(function(x){ return { date: s(x.date), clockIn: s(x.clockIn) }; }) });
  }
  arr(L.profiles).forEach(function(p){ if (p.active === false || PR.is1099(p)) return; const t = low(p.payType);
    if (t === 'hourly') one(p); else if (t === 'day_rate' && S.entriesFor(p, null, L.lists, L.tomb, names).some(function(e){ const d = s(e.date).slice(0, 10); return d >= w.from && d <= w.to; })) other.push(s(p.name)); });
  X.leavers(L.profiles, PR.is1099).forEach(function(p){ if (low(p.payType) === 'hourly') one(p, true); });
  lines.sort(function(a, b){ return a.name.localeCompare(b.name); });
  return { lines: lines, dayRate: other, notOn: S.notOnPayroll(L, w.from, w.to), hours: r2(lines.reduce(function(t, l){ return t + l.hours; }, 0)), gross: r2(lines.reduce(function(t, l){ return t + l.gross; }, 0)) };
}
/* a mark of exactly these numbers */
function mark(f){ return crypto.createHash('sha256').update(JSON.stringify([f.lines.map(function(l){ return [l.empId, l.reg, l.ot, l.em, l.cls, l.gross, l.needs.map(function(x){ return x.date + x.clockIn; }), l.open.length]; }), arr(f.notOn).map(function(x){ return [x.name, x.days]; }), f.dayRate])).digest('hex').slice(0, 24); }
/* who changed between two looks: hours only, never an amount */
function changes(was, now){
  const old = {}, out = []; arr(was && was.lines).forEach(function(l){ old[l.empId] = l; });
  arr(now.lines).forEach(function(l){ const o = old[l.empId]; delete old[l.empId]; if (o && l.hours === o.hours && l.gross === o.gross && l.ot === o.ot) return; if (!o && !l.hours) return;
    out.push(l.name + (l.hours !== n2(o && o.hours) ? ' ' + n2(o && o.hours).toFixed(2) + ' → ' + l.hours.toFixed(2) + ' hours' : ' (pay changed)')); });
  Object.keys(old).forEach(function(k){ if (old[k].hours) out.push(old[k].name + ' ' + old[k].hours.toFixed(2) + ' → 0.00 hours'); });
  return out;
}
function some(l, n){ return l.slice(0, n).join(', ') + (l.length > n ? ' and ' + (l.length - n) + ' more' : ''); }
function toCheck(f){
  const o = [];
  f.lines.forEach(function(l){ l.needs.forEach(function(x){ o.push(l.name + ', ' + PD.nice(x.date) + ', in ' + x.clockIn + ': no clock-out, no pay for it yet.'); }); l.open.forEach(function(x){ o.push(l.name + ' is on the clock since ' + PD.nice(x.date) + ', ' + x.clockIn + '. Not in these hours.'); });
    if (l.noRate) o.push(l.name + ': no pay rate on file.'); if (l.left) o.push(l.name + ' left the company: last hours.'); });
  arr(f.notOn).forEach(function(x){ o.push(x.name + ': ' + x.days + (x.days === 1 ? ' day' : ' days') + ' on the clock, not on payroll.'); });
  f.dayRate.forEach(function(n){ o.push(n + ' is paid by the day: counted on the payday.'); });
  return o;
}
function cardFor(w, f){
  const c = toCheck(f), n = f.lines.length;
  return { id: cardId(w.sun), kind: 'pay_week', title: ('💵 Payroll week ' + span(w) + ' — ' + n + (n === 1 ? ' person' : ' people') + (c.length ? ' · ⚠ ' + c.length + ' to check' : '')).slice(0, 120), pid: '', channel: 'crm', to: '', subject: 'Payroll week ' + span(w), priority: 'high', attachments: [],
    html: '<p>Hours of <b>' + esc(span(w)) + '</b>: ' + n + (n === 1 ? ' person, ' : ' people, ') + f.hours.toFixed(2) + ' hours. Paid with the payroll of <b>' + esc(PD.nice(w.payday)) + '</b>.</p>' +
      (n ? '<ul>' + f.lines.map(function(l){ return '<li>' + esc(l.name) + ': ' + l.hours.toFixed(2) + ' hours' + (l.ot ? ' (' + l.ot.toFixed(2) + ' of them overtime or emergency)' : '') + '</li>'; }).join('') + '</ul>' : '') +
      (c.length ? '<p><b>To check:</b></p><ul>' + c.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><p>Fix the times in Timesheets first, then approve.</p>' : '') +
      '<p>Approve = these hours are right. Nobody is paid by this card and nothing is sent. The pay per person is on Payroll > ADP hand-off.</p>',
    meta: { by: SRV().WHO.email, server: true, payroll: true, neverAuto: true, risk: 'high', payWeek: { sun: w.sun, from: w.from, to: w.to, payday: w.payday } } };
}
/* is this week on a payroll that is approved already (made by hand)? */
function onRun(runs, w){ return arr(runs).find(function(r){ return X.done(r) && s(r.from) && s(r.from).slice(0, 10) <= w.from && s(r.to).slice(0, 10) >= w.to && !s(r.splitFrom); }) || null; }

/* payreview-srv run(), every 15 minutes while no payroll draft is due: the card of the week, once */
async function run(sc, c, iso){
  const S = SRV(), w = weekDue(sc, c.ymd, c.hour); if (!w) return { skipped: 'no week to approve now' };
  const rec = await S.D.store.get(key(w.sun)); if (rec.card || rec.approved) return { skipped: 'week card already made', week: w.sun };
  const L = await S.load(); if (onRun(L.runs, w)) return { skipped: 'that week is on an approved payroll', week: w.sun };
  const f = figure(L, w, iso); if (!f.lines.length && !f.notOn.length) return { skipped: 'nobody has hours in that week', week: w.sun };
  await S.D.store.put(key(w.sun), { week: w, shown: Object.assign({ mark: mark(f), at: iso }, f), history: arr(rec.history) });
  const card = cardFor(w, f), ok = await S.D.card(card); if (ok) await S.D.store.put(key(w.sun), { week: w, card: card.id, shown: Object.assign({ mark: mark(f), at: iso }, f), history: arr(rec.history) });
  return { ok: !!ok, week: w.sun, people: f.lines.length, card: ok ? card.id : '' };
}
/* the card was approved: the clock is read again first. Other hours than on the card = not approved, the card has the new ones */
async function onApproved(item, now){
  const S = SRV(), m = (item && item.meta && item.meta.payWeek) || {}, iso = new Date(now || S.D.now()).toISOString(), sun = s(m.sun);
  if (!/^\d{4}-\d\d-\d\d$/.test(sun)) return { ok: false, error: 'This card has no week on it.' };
  let L, rec; try { L = await S.load(); rec = await S.D.store.get(key(sun)); } catch (e) { return { ok: false, error: 'The time clock could not be read just now, so nothing was approved. Approve it again in a minute.' }; }
  const w = weekOf(PR.sched(L.settings), PD.addDays(sun, 6)); if (!w) return { ok: false, error: 'This week is already paid ("Paid through" was changed since). Delete this card.' };
  const f = figure(L, w, iso), k = mark(f), fresh = Object.assign({ mark: k, at: iso }, f);
  if (k !== s(rec.shown && rec.shown.mark) || w.from !== s(rec.week && rec.week.from)) {
    const ch = changes(rec.shown, f), c = cardFor(w, f); await S.D.store.put(key(sun), Object.assign({}, rec, { week: w, shown: fresh }));
    try { await S.D.recard(s(item.id), function(x){ x.title = c.title; x.html = c.html; x.text = c.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); return true; }); } catch (e) {}
    return { ok: false, error: 'Not approved yet: the time clock changed after this card was made' + (ch.length ? '. ' + some(ch, 6) : '') + '. The card has the new hours now. Look at it, then approve.' };
  }
  const by = arr(item.approvals).slice(-1)[0] || {};
  await S.D.store.put(key(sun), Object.assign({}, rec, { approved: { at: iso, by: s(by.name || by.by) || 'an admin', via: 'week', lines: f.lines, hours: f.hours }, history: arr(rec.history).concat(rec.approved ? [rec.approved] : []) }));
  return { ok: true, applied: 'reviewed', sent: false, note: 'The hours of ' + span(w) + ' are approved. They are paid with the payroll of ' + PD.nice(w.payday) + '.' };
}

/* the weeks in a payroll, for its card: [{ sun, from, to, by, at, changes }] — the last one is approved with the payroll itself */
async function ofPayroll(L, per, iso){
  const S = SRV(), sc = PR.sched(L.settings), out = []; if (per.old) return out;
  for (const sun of (Array.isArray(per.weeks) ? per.weeks : [])) {
    const w = weekOf(sc, PD.addDays(sun, 6)); if (!w) continue;
    const rec = w.check ? {} : await S.D.store.get(key(sun)), a = rec.approved, f = figure(L, w, iso);
    out.push({ sun: sun, from: w.from, to: w.to, hours: f.hours, gross: f.gross, by: a ? a.by : '', at: a ? a.at : '', changes: a ? changes(a, f) : [], last: w.check, lines: f.lines.map(function(l){ return { empId: l.empId, name: l.name, reg: l.reg, ot: l.ot, cls: l.cls, gross: l.gross }; }) });
  }
  return out;
}
function weekText(w){ return 'Week ' + span(w) + ': ' + (w.last ? 'approved with this payroll.' : !w.by ? 'was not approved, this approves it too.' : w.changes.length ? 'changed after ' + w.by + ' approved it: ' + some(w.changes, 6) + '.' : 'approved by ' + w.by + ', ' + PD.nice(PD.central(Date.parse(w.at)).ymd) + '.'); }
function weeksHtml(l){ return arr(l).length > 1 ? '<ul>' + l.map(function(w){ return '<li>' + esc(weekText(w)) + '</li>'; }).join('') + '</ul>' : ''; }
/* a week card nobody answered goes away when its payroll is there: archived, never deleted */
async function replaced(l, iso){
  const S = SRV(); for (const w of arr(l)) { if (w.last || w.by) continue; try { await S.D.recard(cardId(w.sun), function(x){ if (!/^(pending|waiting|)$/.test(low(x.status))) return false; x.status = 'archived'; x.archivedAt = iso; x.archivedBy = 'GrayCo (tidy)'; x.why = 'Approved with the payroll of its payday'; x.updatedAt = iso; return true; }); } catch (e) {} }
}
/* Payroll > ADP hand-off (payroll staff): the newest week that has its own card, with the pay */
async function view(now){
  const S = SRV(), t = now || S.D.now(), c = PD.central(t), sc = PR.sched((await S.D.kv(['payrollSettings'])).payrollSettings || {}), w = weekDue(sc, c.ymd, c.hour); if (!w) return null;
  const rec = await S.D.store.get(key(w.sun)); if (!rec.shown) return null;
  const L = await S.load(), f = figure(L, w, new Date(t).toISOString());
  return { week: w, people: f.lines, hours: f.hours, gross: f.gross, check: toCheck(f), approved: rec.approved ? { by: rec.approved.by, at: rec.approved.at } : null, changes: rec.approved ? changes(rec.approved, f) : [] };
}
module.exports = { weekOf, lastWeek, weekDue, figure, mark, changes, toCheck, cardFor, run, onApproved, ofPayroll, weekText, weeksHtml, replaced, view, key, cardId };
