/* patch PLANDLHOT (owner 12/14): a one-time "Resend invites — apology" for Admins on the bid site.
   Some subs could not download or open GrayCo's plans this week (fixed in r238). This lists every sub / supplier invited to a bid job in the
   last 7 days (one line per person per job), shows the message, and sends ONLY when an Admin presses Send.
     · through the sub-notice gate (_lib/subnotify.js send): the e-mail path every invite uses (mail guard, the daily cap, the 7 AM hold),
       texts never in quiet hours (queued for the morning), text opt-outs (STOP list) skipped
     · never to GrayCo staff or to a customer; archived invites and jobs no longer on the bid site are skipped
     · one per person per job, never twice: ledger rows sp_rows collection 'apology' (id = person + job); a second Send skips them. Only a send
       that went (sent / queued for 7 AM / on their portal) counts — a FAILED one is recorded as failed and "Retry failed (N)" sends it again
   deps: { listRows, eq, getRow, upsertRows, staffEmails() → Set, isCustomer(email), jobOpen(job), link(inv), send(n), optedOut(phone10), now() } */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function okEmail(e){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(e)); }
const DAYS = 7;
function ledgerId(email, jobId){ return 'ap_' + crypto.createHash('sha256').update(low(email) + '|' + s(jobId)).digest('hex').slice(0, 24); }
function dueText(job){
  const d = s(job && job.bidDueDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  const dt = new Date(d + 'T12:00:00Z'); const txt = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return txt + (/^\d{2}:\d{2}$/.test(s(job.bidDueTime)) ? ' ' + s(job.bidDueTime) : '');
}
function message(job, link){
  const due = dueText(job);
  return 'Sorry — some of you couldn\'t download or open our plans this week. That\'s fixed now. Here\'s your link to ' + (s(job && job.title) || 'the job') +
    (due ? ' — bid due ' + due : '') + ': ' + link + ' You can download plans and submit your bid right away; just finish your profile and papers so we can approve it. — GrayCo';
}
function html(job, link){
  const e = function(t){ return s(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const due = dueText(job);
  return '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#0F172A">' +
    '<p>Sorry — some of you couldn\'t download or open our plans this week. That\'s fixed now.</p>' +
    '<p>Here\'s your link to <b>' + e(s(job && job.title) || 'the job') + '</b>' + (due ? ' — bid due <b>' + e(due) + '</b>' : '') + ':</p>' +
    '<p><a href="' + e(link) + '" style="display:inline-block;padding:10px 16px;background:#B45309;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold">Open the job and the plans</a></p>' +
    '<p>You can download plans and submit your bid right away; just finish your profile and papers so we can approve it.</p><p>— GrayCo Construction Services</p></div>';
}
/* patch BIDINBOX (owner 12/28: "be able to delete this notice"): an Admin's ✕ on the card — gone for every Admin and for good, new invites too.
   One small record says who and when; nothing is sent, and what was sent before stays on file. Undo brings the card back. */
const OFF = 'notice_off';
async function deleted(d){ const r = await d.getRow('apology', OFF), x = r && r.data; return x && x.on === true ? x : null; }
async function notice(d, who, on){
  const old = await d.getRow('apology', OFF), at = new Date(d.now()).toISOString(), by = low(who.email);
  if (!!(old && old.data && old.data.on === true) !== on)
    await d.upsertRows([{ collection: 'apology', id: OFF, data: { id: OFF, on: on, by: by, byName: s(who.profile && who.profile.name), at: at, log: ((old && old.data && old.data.log) || []).concat([{ at: at, by: by, on: on }]).slice(-20) } }], by);
  return on ? view(GONE()) : Object.assign(view(await list(d)), { restored: true });
}
function GONE(){ return { ok: true, deleted: true, days: DAYS, waiting: 0, failed: 0, people: [], jobs: [], preview: '', _jobs: {} }; }
/* who would get it (preview) — never staff / customers, one line per person per job, already-sent ones marked */
async function list(d){
  if (await deleted(d)) return GONE();
  const since = d.now() - DAYS * 86400e3, staff = await d.staffEmails();
  const rows = await d.listRows([d.eq('collection', 'invites')]);
  const jobs = {}, out = [], seen = {};
  for (const r of rows) {
    const x = r.data || {}, e = low(x.email), jobId = s(x.jobId || r.job_id);
    if (!okEmail(e) || !jobId || x.archivedAt || x.mailCancelled) continue;
    const at = Date.parse(s(x.createdAt) || s(x.mailedAt)) || 0; if (at < since) continue;
    const k = e + '|' + jobId; if (seen[k]) continue; seen[k] = 1;
    if (staff.has(e)) continue;
    if (!(jobId in jobs)) { let j = null; try { const jr = await d.getRow('jobs', jobId); j = jr && jr.data; } catch (er) { j = null; } jobs[jobId] = j && d.jobOpen(j) ? j : null; }
    if (!jobs[jobId]) continue;
    if (await d.isCustomer(e)) continue;
    out.push({ jobId: jobId, job: s(jobs[jobId].title), email: e, company: s(x.company), as: s(x.as) === 'supplier' ? 'supplier' : 'sub', phone: s(x.phone), invite: x, ledger: ledgerId(e, jobId) });
  }
  const st = {}; for (const o of out) { try { const r = await d.getRow('apology', o.ledger); if (r) st[o.ledger] = s((r.data || r).state) || 'sent'; } catch (er) {} }
  out.forEach(function(o){ o.failed = st[o.ledger] === 'failed'; o.sent = !!st[o.ledger] && !o.failed; });
  const perJob = {}; out.forEach(function(o){ const p = perJob[o.jobId] || (perJob[o.jobId] = { jobId: o.jobId, job: o.job, due: dueText(jobs[o.jobId]), people: 0, waiting: 0 }); p.people++; if (!o.sent) p.waiting++; });
  const first = out.find(function(o){ return !o.sent; }) || out[0];
  return { ok: true, days: DAYS, people: out, jobs: Object.keys(perJob).map(function(k){ return perJob[k]; }), waiting: out.filter(function(o){ return !o.sent && !o.failed; }).length, failed: out.filter(function(o){ return o.failed; }).length,
    preview: first ? message(jobs[first.jobId], d.link(first.invite)) : message({ title: '<job>', bidDueDate: '' }, 'https://bids.grayco-cs.com/'), _jobs: jobs };
}
function view(L){ const o = Object.assign({}, L); delete o._jobs; o.people = L.people.map(function(p){ return { jobId: p.jobId, job: p.job, email: p.email, company: p.company, as: p.as, sent: p.sent, failed: p.failed }; }); return o; }
/* Send — only on an Admin's press; each person + job once, ever */
async function sendAll(d, by, retry){   /* retry = true: only the ones that failed before */
  const L = await list(d), res = { ok: true, sent: 0, skipped: 0, queued: 0, failed: 0, already: 0 };
  for (const o of L.people) {
    if (o.sent || (!retry && o.failed) || (retry && !o.failed)) { res.already++; continue; }
    const job = L._jobs[o.jobId], link = d.link(o.invite);
    /* claim the ledger first — a double press never sends twice */
    try { const cur = await d.getRow('apology', o.ledger); if (cur && !(retry && s((cur.data || cur).state) === 'failed')) { res.already++; continue; } } catch (e) {}
    await d.upsertRows([{ collection: 'apology', id: o.ledger, job_id: o.jobId, email: o.email, data: { id: o.ledger, jobId: o.jobId, email: o.email, by: s(by), at: new Date(d.now()).toISOString(), state: 'sending' } }], s(by) || 'apology');
    const ph = s(o.phone).replace(/\D/g, '').replace(/^1(\d{10})$/, '$1');
    const textOk = ph.length === 10 && !(await d.optedOut(ph));
    let r = null;
    try { r = await d.send({ kind: 'bid_invite', to: o.email, subject: 'GrayCo: plans fixed — ' + (s(job.title) || 'your bid job').slice(0, 120), html: html(job, link), title: 'Plans fixed — ' + s(job.title), body: message(job, link),
      phone: textOk ? ph : '', text: textOk ? message(job, link) : '', jobId: o.jobId, inviteId: s(o.invite.id), ref: 'apology|' + o.jobId, link: link, now: true }); } catch (e) { r = { mail: 'failed', error: s(e && e.message) }; }
    const st = r && (r.mail === 'sent' || r.text === 'sent') ? 'sent' : r && (r.mail === 'queued' || r.text === 'queued') ? 'queued' : r && r.mail === 'portal' ? 'portal' : 'failed';
    res[st === 'sent' ? 'sent' : st === 'queued' ? 'queued' : st === 'portal' ? 'skipped' : 'failed']++;
    await d.upsertRows([{ collection: 'apology', id: o.ledger, job_id: o.jobId, email: o.email, data: { id: o.ledger, jobId: o.jobId, email: o.email, by: s(by), at: new Date(d.now()).toISOString(), state: st, mail: s(r && r.mail), text: s(r && r.text) } }], s(by) || 'apology');
  }
  return res;
}
module.exports = { notice: notice, list: list, view: view, sendAll: sendAll, message: message, html: html, ledgerId: ledgerId, DAYS: DAYS };
