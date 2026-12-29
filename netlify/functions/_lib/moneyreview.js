/* ============================================================================
   GrayCo — JOB MONEY, the owner's decisions on Review 6 (patch MONEYREVIEW, owner 12/14).   netlify/functions/_lib/moneyreview.js

   Server half (the page half is /moneyreview.js; index.html patch MONEYREVIEW):
   1. SUB BILL STUCK AT THE PM STEP → THE OFFICE AFTER 48 HOURS (decision 2).
      A sub bill (gc_kv "gc_sub_approvals", status pending_pm) the job's PM has not answered in 48 hours moves to the office (by ROLE):
      the office gets ONE shared To-Do "⏫ Approve sub bill …" and a phone push; the PM gets ONE internal note (a personal To-Do + push,
      "moved to the office — you can still approve it"). Nothing goes to the sub. Pushes go through _lib/staffpush.js, so the staff quiet
      hours hold them (employees 6 PM–7 AM, owners until 9 PM, weekends) for the 7 AM bundle. Each bill is handed off once: the To-Do ids
      are the lock, and gc_kv "gc_subbill_esc" keeps { id, at } (this file never rewrites the page's gc_sub_approvals list). The page
      (routeGroups) and the 7 AM digest (_lib/auto-digest.js) show it to the office from the same 48 hours. Run by approval-escalate.js
      every 15 minutes (the existing approvals sweep — no new timer); a bill with no PM goes to the office at once (unchanged).
   2. RETAINAGE RELEASE REMINDER (decision 4): every morning (auto-wins.js part "retain", switch office_todos) a job marked complete
      that still has retainage — held from the customer on its pay apps (receivable) or held back from subs on their bills (payable) —
      gets ONE office To-Do card "💵 Release retainage — <job>": bill the customer's retainage (🏗 Pay apps → Bill retainage) and pay
      the subs' retainage once their final lien waivers are in. retainageOf() is the same math as the page's copy (moneyreview.js).
   Nothing here e-mails or texts a customer, a sub or a GC.
   ========================================================================== */
'use strict';
const A = require('./auto-common.js');
const { s, low, num, r2, usd, arr, clip } = A;

const PM_ESC_MS = 48 * 3600e3;            /* owner 12/14: 48 hours at the PM step */
const ESC_KEY = 'gc_subbill_esc';
const D = {                                /* tests swap these */
  now: function(){ return Date.now(); },
  core: function(){ return A.core(); },
  push: async function(emails, p){ try { return await require('./staffpush.js').send(emails, p); } catch (e) { return { sent: 0, error: String(e && e.message || e) }; } },
  todo: function(id, label, opts){ return A.todo(id, label, opts); }
};
function msOf(v){ const n = +v; if (n > 1e11) return n; const t = Date.parse(s(v)); return isNaN(t) ? 0 : t; }
function billId(a){ return s(a && (a.id || a.invId)); }
/* the bills that waited 48 h at the PM step (pure) */
function dueBills(list, nowMs, done){
  done = done || {};
  return arr(list).filter(function(a){
    if (a.status !== 'pending_pm' || !s(a.pmName)) return false;            /* no PM: the office has it already */
    const id = billId(a), t = msOf(a.createdAt || a.receivedAt || a.at); if (!id || !t || done[id]) return false;
    return nowMs - t >= PM_ESC_MS;
  });
}
async function subBillEsc(opts){
  opts = opts || {};
  const C = D.core(), nowMs = opts.now != null ? +opts.now : D.now(), at = new Date(nowMs).toISOString();
  const kv = await C.kvRead(['gc_sub_approvals', ESC_KEY, 'gc_apx_decided_approvals']);
  const gone = require('./apprclear.js').gone(arr(kv.gc_apx_decided_approvals));   /* patch BIDASK: a card deleted for the team moves nobody */
  const doneRows = arr(kv[ESC_KEY]), done = {}; doneRows.forEach(function(x){ done[s(x.id)] = 1; });
  const due = dueBills(kv.gc_sub_approvals, nowMs, done).filter(function(a){ return !gone('sub:' + billId(a), 'sub', a); });
  if (!due.length) return { ok: true, moved: 0 };
  await A.loadStaff();
  let data = {}; try { data = await C.crmData(true); } catch (e) {}
  let office = []; try { office = C.officeEmails(data) || []; } catch (e) { office = []; }
  const base = A.crmBase(), out = { ok: true, moved: 0, ids: [] };
  for (const a of due) {
    const id = billId(a), what = 'Sub bill ' + usd(a.amt != null ? a.amt : a.amount) + ' from ' + (s(a.sub || a.subName || a.vendor) || 'a sub') + (s(a.jobName) ? ' — ' + s(a.jobName) : '');
    const link = base + '/#apx=' + encodeURIComponent('sub:' + id);
    const made = await D.todo('subbill_esc_' + id, '⏫ Approve: ' + clip(what, 120), { by: 'CRM (sub bills)', pid: s(a.pid), prio: 'high',
      note: s(a.pmName) + ' (the PM) did not answer in 48 hours, so it is the office\'s to approve now: ✅ Approvals → Sub invoices. The PM can still approve it.' });
    if (!made) { out.ids.push(id); continue; }   /* another run did it */
    out.moved++; out.ids.push(id);
    let pm = null; try { pm = await C.pmByName(s(a.pmName)); } catch (e) { pm = null; }
    if (pm && A.staffEmail(pm.email)) {
      await D.todo('subbill_esc_pm_' + id, 'ℹ Moved to the office after 48 h: ' + clip(what, 110), { email: pm.email, name: pm.name, by: 'CRM (sub bills)', pid: s(a.pid), prio: 'normal',
        note: 'Internal note — nobody outside GrayCo is told. You can still approve or deny it in ✅ Approvals; whoever acts first wins.' });
      await D.push([pm.email], { title: 'Sub bill moved to the office', body: clip(what, 120) + ' — waited 48 h for you', url: link, tag: 'subbill-esc-pm-' + id });
    }
    if (office.length) await D.push(office, { title: '⏫ Sub bill for the office', body: clip(what, 120) + ' — the PM did not answer in 48 h', url: link, tag: 'subbill-esc-' + id });
  }
  try {
    const C2 = D.core();
    await C2.kvListUpdate(ESC_KEY, function(l){
      const have = {}; l.forEach(function(x){ have[s(x && x.id)] = 1; });
      const add = out.ids.filter(function(id){ return !have[id]; }).map(function(id){ return { id: id, at: at }; });
      if (!add.length) return null;
      return { list: l.concat(add).slice(-800), check: function(l2){ return add.every(function(x){ return l2.some(function(y){ return y && y.id === x.id; }); }); } };
    });
  } catch (e) {}
  return out;
}

/* ── retainage (pure; page copy in /moneyreview.js) ───────────────────────────
   receivable: the latest sent pay app's retainage − what was billed (p.retainageBilled) — the pay app screen's own rule;
   payable: retainage held back on this job's sub bills (iv.retainage, type sub, not void) not yet released (iv.retainageReleased). */
function isVoid(iv){ return /void|denied|rejected|cancel|deleted/.test(low(iv && iv.status)) || (iv && iv.deleted === true); }
function retainageOf(p, invs){
  const apps = arr(p && p.payApps).filter(function(a){ return a.id && !a.removed && a.status !== 'draft'; }).sort(function(a, b){ return num(a.n) - num(b.n); });
  const last = apps[apps.length - 1];
  const heldIn = last ? Math.max(0, r2(num(last.retainage) - num(p.retainageBilled))) : 0;
  const pid = s(p && p.id);
  let heldOut = 0, subs = {};
  arr(invs).forEach(function(iv){
    if (low(iv.type) !== 'sub' || s(iv.pid || iv.projectId) !== pid || isVoid(iv) || iv.retainageReleased) return;
    const rt = r2(iv.retainage); if (!(rt > 0)) return;
    heldOut = r2(heldOut + rt); const nm = s(iv.sub || iv.vendor) || 'Sub'; subs[nm] = r2((subs[nm] || 0) + rt);
  });
  return { receivable: heldIn, billed: r2(p && p.retainageBilled), payable: heldOut, bySub: subs };
}
function isComplete(p){ return /^(complete|completed|closed|done|finished)$/i.test(s(p && p.status)) || /complete|closed/i.test(s(p && p.jobStage)) || !!(p && (p.completedAt || p.completeDate)); }
async function run(opts){
  opts = opts || {};
  const C = D.core(), rep = { ok: true, jobs: 0, cards: 0 };
  const data = await C.crmData(true);
  const invs = C.listOf(data, ['invs', 'invoices']);
  for (const p of arr(data.projects)) {
    if (!p.id || p.deleted || p.importedHistory === true || p.historyOnly === true || !isComplete(p)) continue;
    const R = retainageOf(p, invs); if (!(R.receivable > 0) && !(R.payable > 0)) continue;
    rep.jobs++;
    const parts = [];
    if (R.receivable > 0) parts.push(usd(R.receivable) + ' to collect from ' + (s(p.client || p.customer) || 'the customer') + ' (job → 🧰 Job tools → 🏗 Pay apps → Bill retainage)');
    if (R.payable > 0) parts.push(usd(R.payable) + ' held back from subs (' + Object.keys(R.bySub).map(function(k){ return k + ' ' + usd(R.bySub[k]); }).join(', ') + ') — pay it once their final lien waivers are in');
    const made = await D.todo('retrel_' + s(p.id), '💵 Release retainage — ' + clip(p.name || p.autoPO, 80), { by: 'CRM (retainage)', pid: s(p.id), prio: 'high',
      note: 'The job is marked complete. ' + parts.join('. ') + '. Shown on the job\'s money tiles too.' });
    if (made) rep.cards++;
  }
  return rep;
}

module.exports = { PM_ESC_MS, ESC_KEY, D, dueBills, subBillEsc, retainageOf, isComplete, run };
