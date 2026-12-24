/* netlify/functions/_lib/signtext.js — patch BULKSIGN (owner 12/4: "Once the customer signs, the PM gets a notification they signed
   and it's in the system. I need it easy for the PMs.")

   The customer signs a paper in the portal (portal-sign.js sign) → the job's PM gets ONE GrayCo text on the existing staff-alert path
   (_lib/smsalert.js notify: the PM's 📱 Text alerts row / CRM cell, "New leads assigned to me"-style "mine" alert, opt-outs, the
   staff_text_alerts switch, the staff quiet hours):
     "GrayCo: ✍️ Pat Sample signed the contract “Roof replacement” for Sample Roof — it's in the CRM. Contract $18,400.00. Open: …"
   WHEN (owner rule: no weekend notifications except emergencies):
     · Monday–Friday outside the staff quiet hours (_lib/staffquiet.js — QUIET6: from 6 PM for an employee PM, 9 PM for an Owner; to 7 AM) → at once;
     · a weekend (Saturday, Sunday) and Monday before 8 AM → held to Monday 8:00 AM Central;
     · a weekday night → held to the end of the quiet hours (7 AM) the next weekday — Friday night goes to Monday 8 AM.
   A held text waits in gc_kv "gc_sign_pm_texts" (one row per signature: status held → sent; rows are never removed — archive, never
   purge) and is sent by flushDue(), which the existing 10-minute bid-alerts run calls (no new timer). Nothing here texts a customer.
   Tests: exports._deps (now, notify, kvListUpdate, kvListRead, quiet). */
'use strict';
const KEY = 'gc_sign_pm_texts';
const KEEP = 300;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function clip(v, n){ const t = s(v); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
function usd(n){ n = Math.round((+n || 0) * 100) / 100; return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function core(){ return require('../portal.js')._core; }
const _deps = {
  now: () => Date.now(),
  notify: o => require('./smsalert.js').notify(o),
  kvListUpdate: (k, f) => core().kvListUpdate(k, f),
  kvListRead: async k => { const c = core(); const r = c.kvListRead ? await c.kvListRead(k) : null; return r ? r.list : []; },
  quiet: async (ms, email) => { try { const SQ = require('./staffquiet.js'); return email ? SQ.quietFor(ms, await SQ.settings(), email, await SQ.owners()) : SQ.quiet(ms, await SQ.settings()); } catch (e) { return false; } }   /* QUIET6: by the PM's tier (an employee from 6 PM) */
};

/* Central wall clock */
function wall(ms){
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(ms));
    const g = t => (f.find(x => x.type === t) || {}).value || '';
    return { wd: g('weekday'), h: (+g('hour')) % 24, m: +g('minute') || 0 };
  } catch (e) { const d = new Date(ms - 6 * 3600e3); return { wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()], h: d.getUTCHours(), m: d.getUTCMinutes() }; }
}
/* may a PM "signed" text go now? a weekday, outside the quiet hours, and never Monday before 8 AM (the weekend's hold ends at 8) */
async function okAt(ms, email){
  const w = wall(ms);
  if (w.wd === 'Sat' || w.wd === 'Sun') return false;
  if (w.wd === 'Mon' && w.h < 8) return false;
  return !(await _deps.quiet(ms, email));
}
/* the first moment from ms on when it may go (15-minute steps on the hour grid, at most 5 days ahead) */
async function nextOk(ms, email){
  let t = Math.ceil(ms / 900e3) * 900e3;
  for (let i = 0; i < 5 * 96; i++, t += 900e3) if (await okAt(t, email)) return t;
  return t;
}
function textOf(o){
  const who = clip(o.customer || 'The customer', 40), label = low(o.label || 'paper'), title = clip(o.title, 60), job = clip(o.job, 50);
  let money = '';
  if (o.kind === 'change_order' && isFinite(+o.amount) && o.amount != null) money = ' Change ' + usd(o.amount) + '.';
  else if (+o.contract > 0) money = ' Contract ' + usd(o.contract) + '.';
  return '✍️ ' + who + ' signed the ' + label + (title ? ' “' + title + '”' : '') + (job ? ' for ' + job : '') + ' — it\'s in the CRM.' + money;
}
function send(row){
  const text = row.text;
  return _deps.notify({ type: 'assigned', nonLead: true /* PMTEXTONLY: a job, not a lead */, text, link: site() + '/#job=' + encodeURIComponent(row.pid), only: [row.email], mine: [row.email], thread: 'signed:' + row.id, hold: true, sqOnly: true });
}
/* o = { id (the signature's reference), pid, job, customer, kind, label, title, amount, contract, pm: { name, email } } */
async function pmSigned(o){
  o = o || {};
  const em = low(o.pm && o.pm.email);
  if (!em || !/@/.test(em)) return { skipped: 'no PM e-mail' };
  if (!s(o.id) || !s(o.pid)) return { skipped: 'bad request' };
  const now = _deps.now(), at = new Date(now).toISOString();
  const row = { id: 'sgt_' + s(o.id).replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80), pid: s(o.pid), email: em, pmName: clip(o.pm.name, 60), text: textOf(o), at, status: 'held' };
  const goNow = await okAt(now, em);
  if (!goNow) row.dueAt = new Date(await nextOk(now, em)).toISOString();
  let fresh = false;
  const w = await _deps.kvListUpdate(KEY, function(l){
    if (l.some(x => s(x.id) === row.id)) { fresh = false; return null; }   /* one text per signature, ever */
    fresh = true;
    const r2 = goNow ? Object.assign({}, row, { status: 'sending' }) : row;
    return { list: l.concat([r2]).slice(-KEEP), check: l2 => l2.some(x => s(x.id) === row.id) };
  });
  if (!fresh) return { already: true };
  if (w && w.ok === false) return { skipped: 'could not save' };
  if (!goNow) return { held: true, until: row.dueAt, text: row.text };
  let r = null; try { r = await send(row); } catch (e) { r = { sent: 0, why: s(e && e.message) }; }
  await mark(row.id, r);
  return { sent: !!(r && r.sent), result: r, text: row.text };
}
async function mark(id, r){
  const t = new Date(_deps.now()).toISOString(), ok = !!(r && (r.sent || (r.skipped && r.skipped.held)));
  try { await _deps.kvListUpdate(KEY, function(l){
    const x = l.find(y => s(y.id) === id); if (!x) return null;
    const up = Object.assign({}, x, { status: ok ? 'sent' : 'not sent', sentAt: t, result: { sent: (r && r.sent) || 0, why: s(r && (r.why || (r.off ? 'text alerts off' : ''))).slice(0, 80) } });
    return { list: l.map(y => s(y.id) === id ? up : y), check: l2 => l2.some(y => s(y.id) === id && y.sentAt === t) };
  }); } catch (e) {}
}
/* the 10-minute run: held texts whose time came */
async function flushDue(){
  const now = _deps.now(), out = { sent: 0, due: 0 };
  if (!(await okAt(now))) return out;
  let l = []; try { l = arr(await _deps.kvListRead(KEY)); } catch (e) { return out; }
  const due = l.filter(x => x.status === 'held' && Date.parse(x.dueAt || 0) <= now);
  out.due = due.length;
  for (const row of due) {
    let claimed = false;
    const cw = await _deps.kvListUpdate(KEY, function(l2){ const x = l2.find(y => s(y.id) === s(row.id)); if (!x || x.status !== 'held') { claimed = false; return null; } claimed = true;
      return { list: l2.map(y => s(y.id) === s(row.id) ? Object.assign({}, y, { status: 'sending' }) : y), check: l3 => l3.some(y => s(y.id) === s(row.id) && y.status === 'sending') }; }).catch(() => null);
    if (!claimed || !cw || cw.ok === false) continue;
    let r = null; try { r = await send(row); } catch (e) { r = { sent: 0, why: s(e && e.message) }; }
    await mark(row.id, r); if (r && r.sent) out.sent++;
  }
  return out;
}
module.exports = { pmSigned, flushDue, okAt, nextOk, textOf, KEY, _deps };
