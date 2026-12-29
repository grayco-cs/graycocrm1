/* _lib/subpayday.js — patch PAYFULL (owner 12/28): "For the pm he will get notification on Thursday to approve payment for pay on Friday for that sub."
   patch PAYREL: on the last approval day of a payday (Thursday; the Wednesday when the payday is a Thursday; until 2 PM) each project manager whose own jobs have
   sub bills waiting for his yes gets ONE notice in the app, after 7 AM Central: the subs' names, no amounts, a tap opens his bills.
   Nothing waits = nothing is sent. Never a text or an e-mail, never to another project manager. The bell keeps one item per person and payday, and the phone
   push goes only when that item is new, so the notice is given once. Called by appr-ping-scheduled.js (every 5 minutes). */
'use strict';
const SI = require('./subinv.js'), SP = require('./subpay.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const FROM = 7, TO = 12;
const D = { now: function(){ return Date.now(); }, core: function(){ return require('../portal.js')._core; }, base: function(){ return require('./automations.js').crmBase(); },
  bell: function(e, o){ return require('./stafftext.js').bell(e, o); }, push: function(e, p){ return require('./staffpush.js').send(e, p, { noAway: true }); }, away: function(){ return require('./away.js').activeNow(); },
  /* invoices sent from the sub portal that no CRM page has taken in yet (nobody had it open since) */
  events: async function(){ const e = process.env, u = s(e.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), k = s(e.SUPABASE_SERVICE_ROLE_KEY || e.SUPABASE_SERVICE_KEY); if (!k) return [];
    const r = await fetch(u + '/rest/v1/gc_sub_event?select=id,project_id,sub_id,data,created_at&kind=eq.invoice&applied_at=is.null&order=created_at.desc&limit=300', { headers: { apikey: k, Authorization: 'Bearer ' + k } }); const j = r && r.ok ? await r.json() : []; return Array.isArray(j) ? j : []; } };
function hourOf(ms){ return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); }
/* pure: the bills that wait for the job's own project manager and can still be paid on this payday → { pm e-mail: [ { id, sub } ] } */
function waiting(kv, data, cal, today, wk, events, now){
  const jobs = {}, bills = {}, mail = {}, out = {};
  arr(data.projects).forEach(function(p){ if (p && p.id != null) jobs[s(p.id)] = p; });
  arr(data.invs).concat(arr(data.invoices)).forEach(function(v){ if (v && v.id != null && !bills[s(v.id)]) bills[s(v.id)] = v; });
  arr(data.users).forEach(function(u){ if (u && s(u.name) && /@/.test(s(u.email)) && u.active !== false && u.deleted !== true) { mail[low(u.name)] = low(u.email); mail[low(u.email)] = low(u.email); } });
  arr(kv.gc_sub_approvals).forEach(function(a){
    if (!a || a.status !== 'pending_pm') return;
    const id = s(a.invId || a.id), iv = bills[id] || {}, job = jobs[s(iv.pid || a.pid || a.jobId)], pm = job ? mail[low(job.pm)] : ''; if (!pm) return;
    if (iv.deleted === true || (/^(paid|void|voided|rejected|denied|approved|cancell?ed)$/.test(low(iv.status)) && !(low(iv.status) === 'denied' && a.kickedBackToPm === true))) return;   /* sent back to him by the office = it waits for him */
    if (mail[low(iv.enteredBy || iv.createdBy || iv.addedBy || iv.by)] === pm) return;   /* he typed it in himself: an admin or the office says yes */
    const d = s(iv.payDateOverride).slice(0, 10) || (/^(net\d+|manual|ondemand)$/.test(low(iv.payTerms)) ? '' : SI.expectDate({ recvDate: iv.recvDate || a.recvDate || a.createdAt || iv.date, createdAt: iv.createdAt || a.createdAt }, cal, today, false, now)); if (!d || d > wk.payDate) return;
    const l = out[pm] = out[pm] || []; if (!l.some(function(x){ return x.id === id; })) l.push({ id: id, sub: s(iv.sub || a.sub || a.subName || a.vendor) || 'a sub' });
  });
  const gone = {}; arr(kv.gc_deleted_invs).forEach(function(x){ gone[s(x && x.id != null ? x.id : x)] = 1; });
  arr(events).forEach(function(e){
    const d = e && e.data || {}, id = s(d.invId), job = jobs[s(e && e.project_id)], pm = job ? mail[low(job.pm)] : ''; if (!id || !pm || bills[id] || gone[id] || !(+d.amount > 0)) return;
    const day = SI.expectDate({ recvDate: s(d.recvDate) || e.created_at, createdAt: e.created_at }, cal, today, false, now); if (!day || day > wk.payDate) return;
    const l = out[pm] = out[pm] || []; if (!l.some(function(x){ return x.id === id; })) l.push({ id: id, sub: s(d.subName) || 'a sub', fresh: true });
  });
  return out;
}
function words(l, wk){
  const names = l.map(function(x){ return x.sub; }).filter(function(n, i, a){ return a.indexOf(n) === i; }), more = names.length - 4;
  return { title: (l.length === 1 ? '1 sub bill waits' : l.length + ' sub bills wait') + ' for your approval', body: names.slice(0, 4).join(', ') + (more > 0 ? ' and ' + more + ' more' : '') + '. Approve today by 2 PM to pay ' + (names.length === 1 ? 'this sub ' : 'them ') + SP.nice(wk.payDate) + '. Later goes to the next payday.' };
}
async function run(o){
  o = o || {}; const now = o.now != null ? +o.now : D.now(), h = hourOf(now); if (h < FROM || h >= TO) return { ok: true, skipped: 'hour' };
  const C = D.core(), kv = await C.kvRead(['payrollSettings', 'gc_checkrun_settings', 'gc_sub_approvals', 'gc_deleted_invs']), cal = SI.calOf(kv), today = SI.centralYmd(now), wk = cal && SP.approveDay(cal, today);
  if (!wk) return { ok: true, skipped: 'day' };
  let ev = []; try { ev = arr(await D.events()); } catch (e) {}
  if (!ev.length && !arr(kv.gc_sub_approvals).some(function(a){ return a && a.status === 'pending_pm'; })) return { ok: true, sent: 0 };
  const list = waiting(kv, await C.crmData(true), cal, today, wk, ev, now), out = { ok: true, sent: 0, to: 0 }; let off = {}; try { off = await D.away() || {}; } catch (e) {}
  for (const pm of Object.keys(list)) {
    const w = words(list[pm], wk), link = D.base() + '/#apx=' + (list[pm].length === 1 && !list[pm][0].fresh ? encodeURIComponent('sub:' + list[pm][0].id) : 'subs');
    const b = await D.bell([pm], { key: 'subpayday_' + wk.payDate, kind: 'a_approvals', title: w.title, body: w.body, link: link });
    if (!b || !arr(b.added).length) continue;   /* he has it already */
    out.to++; if (off[pm]) continue;             /* on Away: it waits in his bell */
    const r = await D.push([pm], { title: w.title, body: w.body, url: link, tag: 'subpayday-' + wk.payDate }); out.sent += (r && r.sent) || 0;
  }
  return out;
}
module.exports = { run: run, waiting: waiting, words: words, D: D };
