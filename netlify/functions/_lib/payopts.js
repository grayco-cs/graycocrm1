/* netlify/functions/_lib/payopts.js — patch PAYOPTS (owner 12/9: customers see these ways to pay on each open invoice in the portal:
   (1) Stripe card + bank (only when the keys are set — otherwise not shown at all), (2) Venmo Business, (3) check / call us.
   GrayCo absorbs every fee: no surcharge, no fee lines.)

   THE SETTING — ⚙ Admin → Admin settings → 💳 Customer payments (index.html patch PAYOPTS, tools/payopts_block.js):
     { stripe: { on }, venmo: { on, handle }, check: { on, payTo, address, note }, venmoJobs: { <job id>: { by, at } }, by, at }
     VENMO IS OFF BY DEFAULT EVERYWHERE (owner 12/9: "we don't want Venmo business in there willy nilly"). The master switch + handle
     alone show nothing: a job shows "Pay with Venmo" ONLY when the office / an admin turned on "Allow Venmo" for THAT job
     (portal-pay.js ?venmojob=1, signed in, office / admin by role — a PM / estimator cannot), recorded with who + when in venmoJobs.
     The portal API returns the Venmo handle only for an allowed job, so another customer never sees it.
     Saved on the server in the service-only kv "gc_pay_options" (the same store as gc_notify_routing / gc_owner_roles — bid-inbox.js
     kvGet / kvCas, never synced to a browser), so a browser cannot write it. Read / saved through portal-pay.js ?opts=1 — Owners /
     admins only (the server checks the sign-in). The customer portal gets ONLY the public parts (publicOf): the Venmo handle and
     the check wording / mailing address — never who saved it or when.
   CUSTOMER-REPORTED PAYMENTS — "I paid with Venmo" / "I mailed a check" in the portal (portal-pay.js action 'report'):
     one record in the shared payment list gc_portal_payments (the PORTALPAY ledger) with status "reported" — NEVER paid. An office
     To-Do ("<Customer> says they paid $X by Venmo for invoice #… — confirm in Venmo, then mark paid") with ✓ Confirm received /
     ✕ Not received. Only the office / an admin decides (portal-pay.js ?decide=1, signed in): Confirm → status "paid" (method Venmo /
     Check) and the CRM books it exactly like a Stripe payment (patch PORTALPAY's bookPays: ledger row, invoice Paid / Partly paid);
     Not received → "not_received". Nothing here e-mails or texts the customer.
   Tests: tools/tests/test_PAYOPTS_fn.mjs, tools/tests/test_PAYOPTS.mjs
   patch PORTALREVIEW (owner 12/13, Review 4):
     · decision 6 — VENMO IS REMOVED as a way to pay: publicOf never returns it, a new "I paid with Venmo" report is refused, "Allow
       Venmo" on a job can no longer be turned on and a save always stores venmo.on = false. ARCHIVE, NEVER PURGE: the stored handle,
       the per-job venmoJobs records and every Venmo payment already reported / confirmed stay readable (ledger, receipts, the office
       can still ✓ Confirm / ✕ Not received a report that was waiting).
     · decision 5 — the optional CARD fee (surcharge): .surcharge = { on, pct, states } (_lib/cardfee.js — OFF by default, only in the
       ticked states, card only, bank free, max 3 %). */
'use strict';
const crypto = require('crypto');

const KEY = 'gc_pay_options';
const LEDGER = 'gc_portal_payments';
const OFFICE_PHONE = '901-585-0944';
const HANDLE_RE = /^[A-Za-z0-9_-]{5,30}$/;   /* a Venmo username: 5–30 letters, numbers, - or _ (the @ is not part of it) */
const MANUAL = { venmo: { label: 'Venmo', ledger: 'Venmo (confirmed by the office)' }, check: { label: 'Check', ledger: 'Check (confirmed by the office)' } };
const REPORT_WINDOW_DAYS = 120;
const _D = {
  kvGet: function(k){ return require('../bid-inbox.js')._lib.kvGet(k); },
  kvCas: function(k, f){ return require('../bid-inbox.js')._lib.kvCas(k, f); },
  now: function(){ return Date.now(); }
};
let CACHE = null;

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (v == null || v === '') return 0; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function money(n){ return Math.round(num(n) * 100) / 100; }
function usd(n){ return '$' + money(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function clip(v, n){ const t = s(v).replace(/[\u0000-\u001f\u007f]/g, ' '); return t.length > n ? t.slice(0, n) : t; }
function iso(){ return new Date(_D.now()).toISOString(); }
function core(){ return require('../portal.js')._core; }
function brand(){ try { return require('./brand.js'); } catch (e) { return null; } }
function companyName(){ const B = brand(); return s(B && B.BRAND && B.BRAND.name) || 'GrayCo Construction Services'; }
function companyAddress(){ const B = brand(); try { return s(B && B.companyAddress()); } catch (e) { return ''; } }

/* ── the setting ── */
function handleOf(v){ return s(v).replace(/^@+/, '').replace(/^https?:\/\/(www\.)?venmo\.com\/(u\/)?/i, '').replace(/[/?#].*$/, ''); }
function defaults(){ return { stripe: { on: true }, venmo: { on: false, handle: '' }, check: { on: true, payTo: '', address: '', note: '' }, venmoJobs: {}, surcharge: CF().norm(null) }; }
function CF(){ return require('./cardfee.js'); }   /* patch PORTALREVIEW: the card fee rules */
const VENMO_REMOVED = true;   /* patch PORTALREVIEW (owner 12/13): Venmo removed — kept readable, never offered */
const PID_RE = /^[A-Za-z0-9_.:-]{1,90}$/;
function jobsOf(v){ const o = obj(v), out = {}; Object.keys(o).forEach(function(k){ const x = obj(o[k]); if (PID_RE.test(k) && x.on !== false) out[k] = { by: clip(x.by, 80), at: s(x.at).slice(0, 40) }; }); return out; }
/* normalize whatever is stored (never trusts the shape) */
function norm(v){
  v = obj(v); const d = defaults(), st = obj(v.stripe), ve = obj(v.venmo), ch = obj(v.check);
  const h = handleOf(ve.handle);
  return { stripe: { on: st.on !== false }, venmo: { on: !VENMO_REMOVED && ve.on === true && HANDLE_RE.test(h), handle: HANDLE_RE.test(h) ? h : '', removed: VENMO_REMOVED || undefined },   /* PORTALREVIEW: the handle stays readable (archive) */
    check: { on: ch.on !== false, payTo: clip(ch.payTo, 120), address: clip(ch.address, 200), note: clip(ch.note, 300) },
    venmoJobs: jobsOf(v.venmoJobs), surcharge: CF().norm(v.surcharge), by: low(v.by).slice(0, 120), at: s(v.at).slice(0, 40) };
}
/* an Owner's save: validated — a bad handle is refused (never saved half right) */
function clean(b){
  b = obj(b); const ch = obj(b.check), st = obj(b.stripe);
  /* patch PORTALREVIEW: Venmo is removed — whatever the page sends, it is saved OFF; the stored handle is kept as it was (save() below) */
  const sc = CF().clean(b.surcharge == null ? null : obj(b.surcharge)); if (!sc.ok) return sc;
  const set = { stripe: { on: st.on !== false }, venmo: { on: false },
    check: { on: ch.on !== false, payTo: clip(ch.payTo, 120), address: clip(ch.address, 200), note: clip(ch.note, 300) }, surcharge: sc.set };
  return { ok: true, set: set };
}
async function settings(force){
  if (!force && CACHE && _D.now() - CACHE.at < 60e3) return CACHE.v;
  let v = null; try { v = await _D.kvGet(KEY); } catch (e) { v = null; }
  const out = norm(v); CACHE = { at: _D.now(), v: out }; return out;
}
async function save(b, by){
  const c = clean(b); if (!c.ok) return c;
  let v = null;
  await _D.kvCas(KEY, function(cur){ const ov = obj(obj(cur).venmo); v = Object.assign({}, c.set, { venmo: { on: false, handle: s(ov.handle) }, venmoJobs: jobsOf(obj(cur).venmoJobs), by: low(by).slice(0, 120), at: iso() }); return v; });   /* the per-job switches stay; PORTALREVIEW: the Venmo handle is archived, never wiped */
  CACHE = { at: _D.now(), v: norm(v) };
  return { ok: true, set: norm(v) };
}
/* "Allow Venmo" on ONE job — the office / an admin (the caller checks the role); who + when kept */
async function setJob(pid, on, who){
  pid = s(pid); if (!PID_RE.test(pid)) return { ok: false, error: 'Bad job id.' };
  if (on && VENMO_REMOVED) return { ok: false, removed: true, error: 'Venmo was removed as a way to pay (owner 12/13). Customers can pay by card, bank account or check.' };   /* patch PORTALREVIEW */
  let v = null; const by = s(who && (who.name || who.email)).slice(0, 80) || 'Office';
  await _D.kvCas(KEY, function(cur){
    const n = Object.assign({}, obj(cur)); const j = jobsOf(n.venmoJobs);
    if (on) j[pid] = { by: by, at: iso() }; else delete j[pid];
    n.venmoJobs = j; v = n; return n;
  });
  CACHE = { at: _D.now(), v: norm(v) };
  return { ok: true, job: jobView(norm(v), pid) };
}
function jobView(set, pid){ const j = set.venmoJobs[s(pid)] || null; return { pid: s(pid), allowed: !!j, by: j ? j.by : '', at: j ? j.at : '', master: !!(set.venmo.on && set.venmo.handle), handle: set.venmo.on ? set.venmo.handle : '' }; }
/* what the customer's portal may see — the public parts only */
function publicOf(set, pid){
  set = set || norm(null);
  const allowed = !!(pid && set.venmoJobs[s(pid)]);   /* Venmo only on a job the office allowed — never by default */
  return { stripe: set.stripe.on !== false,
    venmo: !VENMO_REMOVED && set.venmo.on && set.venmo.handle && allowed ? { handle: set.venmo.handle } : null,   /* patch PORTALREVIEW: never */
    check: set.check.on ? { payTo: set.check.payTo || companyName(), address: set.check.address || companyAddress(), note: set.check.note } : null };
}
/* the Owner's page: everything + the defaults the empty fields fall back to */
function staffView(set){
  const jobs = Object.keys(set.venmoJobs).map(function(k){ return { pid: k, by: set.venmoJobs[k].by, at: set.venmoJobs[k].at }; });
  return { settings: { stripe: set.stripe, venmo: set.venmo, check: set.check, surcharge: set.surcharge }, venmoRemoved: VENMO_REMOVED, cardFeeMax: CF().MAX_PCT, venmoJobs: jobs, by: set.by, at: set.at, defaults: { payTo: companyName(), address: companyAddress() }, phone: OFFICE_PHONE };
}

/* ── the Venmo link for one invoice ──
   https://venmo.com/u/<handle> is Venmo's public profile link; txn=pay / amount / note pre-fill the payment where the Venmo app or site
   honours them (the portal also shows the amount and the note with Copy buttons, so nothing depends on it). */
function venmoNote(inv, p){
  const n = s(inv && inv.number), po = s(p && (p.autoPO || p.po));
  return clip('GrayCo invoice ' + (n ? '#' + n : '') + (po ? ' · PO ' + po : ''), 120).trim();
}
function venmoUrl(handle, amount, note){
  return 'https://venmo.com/u/' + encodeURIComponent(handle) + '?txn=pay&amount=' + money(amount).toFixed(2) + '&note=' + encodeURIComponent(note);
}

/* ── customer-reported payments (on the PORTALPAY ledger) ── */
function isReport(e){ return !!(e && MANUAL[e.method] && /^pr_/.test(s(e.id))); }
function pendingFor(list, pid, invId){ return arr(list).filter(function(e){ return isReport(e) && e.status === 'reported' && s(e.pid) === s(pid) && (!invId || s(e.invId) === s(invId)); }); }
function dayOk(d){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(d + 'T12:00:00Z'); if (!isFinite(t)) return false;
  const now = _D.now(); return t <= now + 36 * 3600e3 && t >= now - REPORT_WINDOW_DAYS * 864e5;
}
/* the customer's report — ctx { pid, ip }, e = viewInfo's entry for that invoice (the server's amounts), inv = the portal's invoice */
async function report(ctx, body, p, inv, e, opts){
  opts = opts || {};
  const method = s(body.method); if (!MANUAL[method]) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const pub = opts.pub || publicOf(await settings(), p && p.id);
  if (method === 'venmo' && (VENMO_REMOVED || !pub.venmo)) return { status: 409, out: { ok: false, error: 'Venmo is not offered. Please pay by card, bank account or check, or call us at ' + OFFICE_PHONE + '.' } };   /* patch PORTALREVIEW */
  if (method === 'check' && !pub.check) return { status: 409, out: { ok: false, error: 'Please call us at ' + OFFICE_PHONE + '.' } };
  const amount = money(body.amount);
  if (!(amount > 0)) return { status: 400, out: { ok: false, error: 'Type the amount you paid.' } };
  const day = s(body.date); if (!dayOk(day)) return { status: 400, out: { ok: false, error: 'Pick the day you paid (not a future day).' } };
  const ref = s(body.ref).replace(/\D/g, '');
  if (ref && (method === 'venmo' ? ref.length !== 4 : !/^\d{1,10}$/.test(ref))) return { status: 400, out: { ok: false, error: method === 'venmo' ? 'The last 4 of the Venmo payment ID are 4 numbers (or leave it empty).' : 'The check number is numbers only (or leave it empty).' } };
  const list = await core().kvListRead(LEDGER).then(function(c){ return c ? c.list : null; }, function(){ return null; });
  if (!list) return { status: 503, out: { ok: false, error: 'We could not save that just now. Please try again in a minute, or call us at ' + OFFICE_PHONE + '.' } };
  const now = _D.now();
  const again = pendingFor(list, p.id, inv.id).find(function(x){ return x.method === method && money(x.amount) === amount && s(x.reported && x.reported.date) === day && now - Date.parse(x.createdAt) < 30 * 60e3; });
  if (again) return { status: 200, out: { ok: true, id: again.id, again: true, say: sayOf(again) } };
  if (!e || !(num(e.open) > 0)) return { status: 409, out: { ok: false, error: e && e.why ? e.why : 'This invoice has nothing to pay.' } };
  if (amount > money(e.open) + 0.009) return { status: 400, out: { ok: false, error: 'That is more than this invoice\'s balance (' + usd(e.open) + '). Please call us at ' + OFFICE_PHONE + '.' } };
  const id = 'pr_' + now.toString(36) + crypto.randomBytes(5).toString('hex');
  const at = iso(), cust = clip(p.client || p.clientName || p.customer || 'The customer', 80);
  const rec = { id: id, kind: 'reported', pid: s(p.id), invId: s(inv.id), invNum: s(inv.number), job: clip(p.name, 90), po: clip(p.autoPO || p.po, 30), customer: cust,
    amount: amount, method: method, processor: 'customer', status: 'reported', reported: { date: day, ref: ref, at: at, ip: clip(ctx.ip, 60) }, createdAt: at, updatedAt: at, todoId: 'payopts_' + id };
  const w = await core().kvListUpdate(LEDGER, function(l){ return l.some(function(x){ return s(x.id) === id; }) ? null : { list: l.concat([rec]), check: function(l2){ return l2.some(function(x){ return s(x.id) === id; }); } }; });
  if (!w.ok) return { status: 503, out: { ok: false, error: 'We could not save that just now. Please try again in a minute, or call us at ' + OFFICE_PHONE + '.' } };
  /* the office's To-Do (staff only — never the customer): ✓ Confirm received / ✕ Not received */
  const invTxt = 'invoice ' + (rec.invNum ? '#' + rec.invNum : rec.invId) + (rec.po ? ' (PO ' + rec.po + ')' : '');
  const what = method === 'venmo' ? 'by Venmo' : 'by check';
  const label = cust + ' says they paid ' + usd(amount) + ' ' + what + ' for ' + invTxt + ' — ' + (method === 'venmo' ? 'confirm in Venmo, then mark paid' : 'confirm the check arrived, then mark paid');
  const note = 'Reported in the customer portal on ' + at.slice(0, 10) + ': ' + usd(amount) + ' ' + what + ', ' + (method === 'venmo' ? 'paid' : 'mailed') + ' ' + day
    + (ref ? (method === 'venmo' ? ', Venmo payment ID ends in ' + ref : ', check #' + ref) : '') + '. Job: ' + rec.job + '. It is NOT marked paid until you tap ✓ Confirm received.';
  try { await core().officeTodo(rec.todoId, label, note, { kind: 'payopts_reported', ppId: id, pid: rec.pid, invId: rec.invId, amount: amount, method: method }); } catch (x) {}
  return { status: 200, out: { ok: true, id: id, say: sayOf(rec) } };
}
function sayOf(e){
  const m = MANUAL[e.method] ? MANUAL[e.method].label : 'payment', d = s(e.reported && e.reported.date);
  if (e.status === 'reported') return 'Thank you — you told us you paid ' + usd(e.amount) + ' by ' + m + (d ? ' on ' + d : '') + '. The office is confirming it; the invoice shows paid once it is confirmed.';
  if (e.status === 'paid') return 'Payment received — thank you!';
  if (e.status === 'not_received') return 'We have not received your ' + m + ' payment of ' + usd(e.amount) + ' yet. Please call us at ' + OFFICE_PHONE + '.';
  return '';
}
/* the office decides (signed-in office / admin; the caller checks the role) */
async function decide(b, who){
  b = obj(b); const id = s(b.id), verdict = s(b.verdict);
  if (!/^pr_[a-z0-9]+$/.test(id) || (verdict !== 'confirm' && verdict !== 'not_received')) return { status: 400, out: { ok: false, error: 'Bad request' } };
  const list = await core().kvListRead(LEDGER).then(function(c){ return c ? c.list : null; }, function(){ return null; });
  if (!list) return { status: 503, out: { ok: false, error: 'Could not read the payments — try again.' } };
  const cur = list.find(function(x){ return s(x.id) === id; });
  if (!cur || !isReport(cur)) return { status: 404, out: { ok: false, error: 'That customer-reported payment is not on the list.' } };
  if (cur.status !== 'reported') return { status: 200, out: { ok: true, already: true, status: cur.status } };
  const at = iso(), next = verdict === 'confirm' ? 'paid' : 'not_received', by = s(who && (who.name || who.email)).slice(0, 80) || 'Office';
  const w = await core().kvListUpdate(LEDGER, function(l){
    const x = l.find(function(y){ return s(y.id) === id; }); if (!x || x.status !== 'reported') return null;
    const up = Object.assign({}, x, { status: next, updatedAt: at, decidedBy: by, decidedAt: at }, next === 'paid' ? { paidAt: at, confirmedBy: by } : { notReceivedAt: at });
    return { list: l.map(function(y){ return y === x ? up : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === id && y.status === next; }); } };
  });
  if (!w.ok) return { status: 503, out: { ok: false, error: 'Could not save — try again.' } };
  /* the To-Do is done for everyone */
  try {
    const tid = s(cur.todoId) || 'payopts_' + id;
    await core().kvListUpdate('gc_office_tasks', function(l){
      const t = l.find(function(y){ return s(y.id) === tid; }); if (!t || t.done) return null;
      const up = Object.assign({}, t, { done: true, doneAt: at, doneBy: by, decidedBy: by, updatedAt: at, outcome: next });
      return { list: l.map(function(y){ return y === t ? up : y; }), check: function(l2){ return l2.some(function(y){ return s(y.id) === tid && y.done; }); } };
    });
  } catch (e) {}
  return { status: 200, out: { ok: true, status: next, id: id, pid: s(cur.pid), invId: s(cur.invId), amount: money(cur.amount), method: cur.method } };
}
/* the office's list of reports still waiting (office / admin) */
function waiting(list){
  return arr(list).filter(function(e){ return isReport(e) && e.status === 'reported'; }).map(function(e){
    return { id: s(e.id), pid: s(e.pid), invId: s(e.invId), invNum: s(e.invNum), job: s(e.job), po: s(e.po), customer: s(e.customer), amount: money(e.amount), method: e.method,
      label: MANUAL[e.method].label, date: s(e.reported && e.reported.date), ref: s(e.reported && e.reported.ref), at: s(e.createdAt) };
  });
}

module.exports = { VENMO_REMOVED: VENMO_REMOVED, KEY: KEY, LEDGER: LEDGER, MANUAL: MANUAL, HANDLE_RE: HANDLE_RE, handleOf: handleOf, defaults: defaults, norm: norm, clean: clean, settings: settings, save: save,
  publicOf: publicOf, staffView: staffView, setJob: setJob, jobView: jobView, venmoNote: venmoNote, venmoUrl: venmoUrl, isReport: isReport, pendingFor: pendingFor, report: report, sayOf: sayOf, decide: decide, waiting: waiting,
  _D: _D, _reset: function(){ CACHE = null; } };
