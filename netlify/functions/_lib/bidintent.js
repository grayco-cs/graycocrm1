/* ============================================================================
   GrayCo — "✋ I'm bidding" / "🚫 Not bidding", job views from the sub portal, and the bid-due reminders a sub sees.
   netlify/functions/_lib/bidintent.js   (patch BIDREMIND2, owner 11/23: "on jobs people click yes to bidding on or if they open a
   project at all send follow up notifications and emails when its within 3 days of being due and the day its being due")

   Used by subportal.js (the bid site: actions bid-intent, my-bidstate, notes-read) and portal-access.js (the sub portal's 📋 Jobs to bid:
   p-bid-intent, p-bid-view, p-bid-note-read). Rows in sp_rows:
     intents   id <jobId>__<userId>  { intent: 'yes' | 'no' | '' , at, via }   — the sub's own answer, changeable any time
     activity  kind 'view' (the bid site already logs one when a sub opens a job; the sub portal now does too, once a day per job)
     duenotes  written by _lib/bidmail.js dueReminders (the scheduled run): the reminder = the notification; readAt when dismissed
   Only the sub's own rows; only for a job they may see (subportal subScope). Never anyone else's name.
   ========================================================================== */
'use strict';
function SP(){ return require('../subportal.js')._hub; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function fail(code, msg){ const e = new Error(msg); e.status = code; return e; }
const INTENTS = ['yes', 'no', 'maybe', ''];   /* patch INVONCE (bid intent): + 'maybe' = "Not sure yet" */
const REASONS = ['busy', 'far', 'trade', 'big', 'other'];
/* the optional words with an answer: "No" → a reason (busy / too far / not my trade / too big / other), "Yes" → an expected-by date */
function extraOf(intent, x){
  x = x || {}; const o = {};
  if (intent === 'no') { const r = s(x.reason); if (REASONS.indexOf(r) > -1) o.reason = r; const n = s(x.reasonText).slice(0, 200); if (n) o.reasonText = n; }
  if (intent === 'yes') { const d = s(x.expectedBy).slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) o.expectedBy = d; }
  return o;
}

async function setIntent(who, sc, jobId, intent, via, extra){
  const H = SP(), me = s(who.profile && who.profile.id);
  if (!who.approved && !who.mayBid) throw fail(403, 'Your account is waiting for GrayCo to approve it.');   /* patch PORTALOPEN */
  intent = s(intent); if (INTENTS.indexOf(intent) < 0) throw fail(400, 'Bidding or not bidding?');
  if (!sc || !sc.jobs || !sc.jobs[s(jobId)]) throw fail(403, 'That job is not open to you.');
  const p = who.profile || {}, id = s(jobId) + '__' + me;
  const rec = Object.assign({ id: id, jobId: s(jobId), userId: me, userEmail: low(p.email || who.email), userName: s(p.name), userCompany: s(p.company), role: s(p.role), intent: intent, at: new Date().toISOString(), via: via === 'portal' ? 'portal' : via === 'link' ? 'link' : 'bidsite' }, extraOf(intent, extra));
  await H.upsertRows([H.rowFor('intents', rec)], low(who.email) || 'bid site');
  return { ok: true, jobId: s(jobId), intent: intent, reason: rec.reason, expectedBy: rec.expectedBy };
}
async function logView(who, sc, jobId, via){
  const H = SP(), me = s(who.profile && who.profile.id);
  if (!sc || !sc.jobs || !sc.jobs[s(jobId)]) return { ok: false };
  const day = new Date().toISOString().slice(0, 10), id = 'a_pv_' + (s(jobId) + '_' + me + '_' + day).replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 120);
  if (await H.getRow('activity', id)) return { ok: true, already: true };
  const p = who.profile || {};
  await H.upsertRows([H.rowFor('activity', { id: id, jobId: s(jobId), userId: me, userName: s(p.name), userCompany: s(p.company), kind: 'view', via: via === 'portal' ? 'portal' : 'bidsite', at: new Date().toISOString() })], low(who.email) || 'portal');
  return { ok: true };
}
/* the sub's own reminders (newest first, the last 45 days) and their answers */
async function stateOf(userId, jobIds, email){
  const H = SP(), since = new Date(Date.now() - 45 * 864e5).toISOString();
  let notes = [], intents = {};
  try { notes = (await H.listRows([H.eq('collection', 'duenotes'), H.eq('user_id', s(userId))])).map(function(r){ return r.data || {}; }); } catch (e) { notes = []; }
  /* patch SUBQUIET: a sub notice saved before they had an account (by e-mail) shows too */
  if (low(email)) { try { notes = notes.concat((await H.listRows([H.eq('collection', 'duenotes'), H.eq('user_id', 'e:' + low(email))])).map(function(r){ return r.data || {}; })); } catch (e) {} }
  const info = {};
  try { (await H.listRows([H.eq('collection', 'intents'), H.eq('user_id', s(userId))])).forEach(function(r){ const d = r.data || {}; if (d.intent) { intents[s(d.jobId)] = d.intent; info[s(d.jobId)] = { intent: d.intent, reason: s(d.reason) || undefined, reasonText: s(d.reasonText) || undefined, expectedBy: s(d.expectedBy) || undefined }; } }); } catch (e) {}
  if (Array.isArray(jobIds)) { const ok = {}; jobIds.forEach(function(x){ ok[s(x)] = 1; }); notes = notes.filter(function(n){ return !s(n.jobId) || ok[s(n.jobId)]; }); }   /* patch SUBQUIET: + job-less notices (papers, payment) */
  notes = notes.filter(function(n){ return s(n.at) >= since; }).sort(function(a, b){ return s(b.at).localeCompare(s(a.at)); }).slice(0, 30)
    .map(function(n){ return { id: s(n.id), jobId: s(n.jobId), step: s(n.step), due: s(n.due), title: s(n.title), body: s(n.body), at: s(n.at), readAt: s(n.readAt), kind: s(n.kind) || undefined, urgent: n.urgent === true || undefined,
      link: /^https:\/\/bids\.grayco-cs\.com\//.test(s(n.link)) || /^\/\?/.test(s(n.link)) ? s(n.link) : undefined }; });
  return { notes: notes, intents: intents, intentInfo: info };   /* patch INVONCE: their OWN answers only */
}
async function markRead(userId, ids, email){
  const H = SP(); let n = 0; const at = new Date().toISOString();
  for (const id of (Array.isArray(ids) ? ids : []).slice(0, 50)) {
    const r = await H.getRow('duenotes', s(id)); const d = r && r.data;
    if (!d || (s(d.userId) !== s(userId) && !(email && s(d.userId) === 'e:' + low(email))) || d.readAt) continue;   /* patch SUBQUIET: + a notice kept by e-mail */
    await H.upsertRows([H.rowFor('duenotes', Object.assign({}, d, { readAt: at }))], 'reader'); n++;
  }
  return { ok: true, read: n };
}

/* ═══ patch INVONCE — bid intent (owner: "I would like people that view it and especially download it to say if they are bidding or not")
   · signed one-tap answer links (no login): token = base64url({j, u, i, x}) . HMAC-SHA256 — the job, the sub's account id, the answer, the
     expiry (the bid due date + 1 day). netlify/functions/bid-intent.js answers them.
   · nudgeSweep(): ONE automatic nudge per sub per bid job (automation bid_intent_nudge, ON by default; bid-alerts.js runs it):
       downloaded, no answer → at 2 days after the first download or 5 days before the due date, whichever comes first;
       only viewed (no download) → only when the bid is due within 7 days;
       never after the due date, never once they answered / bid / quoted, never twice (the duenotes row 'bin__<job>__<user>' is the record).
     E-mail always (through the sub-notice queue: quiet hours hold it for 7 AM); a text only when Twilio is set up AND the sub opted in to
     texts (STOP honoured by the queue). Approved bid-site subs / suppliers only; a private job only to the invited. Nobody else's answer is
     ever in it. ═══ */
const crypto = require('crypto');
function secret(){ return s(process.env.BID_INTENT_SECRET) || ('bi|' + s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)); }
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function sign(body){ return b64u(crypto.createHmac('sha256', secret()).update('bidintent|' + body).digest()); }
function linkToken(jobId, userId, intent, expMs){
  const body = b64u(JSON.stringify({ j: s(jobId), u: s(userId), i: s(intent), x: Math.round(Number(expMs) || 0) }));
  return body + '.' + sign(body);
}
function readToken(tok, nowMs){
  const t = s(tok), k = t.indexOf('.'); if (k < 1) return null;
  const body = t.slice(0, k), sig = t.slice(k + 1), want = sign(body);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let o = null; try { o = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
  if (!o || !s(o.j) || !s(o.u) || ['yes', 'no', 'maybe'].indexOf(s(o.i)) < 0) return null;
  if (o.x && (nowMs == null ? Date.now() : nowMs) > o.x) return null;
  return { jobId: s(o.j), userId: s(o.u), intent: s(o.i) };
}
function bidsOrigin(){ const v = s(process.env.BIDS_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; }
function answerUrl(jobId, userId, intent, expMs){ return bidsOrigin() + '/.netlify/functions/bid-intent?t=' + encodeURIComponent(linkToken(jobId, userId, intent, expMs)); }
/* a one-tap answer: the sub's account must still be an approved sub / supplier who may see that job */
async function answerByLink(tok, extra){
  const H = SP(), t = readToken(tok); if (!t) throw fail(400, 'This link is not valid any more — open the job on the bid site to answer.');
  const ur = await H.getRow('users', t.userId), u = ur && ur.data;
  if (!u || !/^(sub|supplier)$/.test(s(u.role)) || u.approved !== true) throw fail(403, 'This link is not valid any more — open the job on the bid site to answer.');
  const jr = await H.getRow('jobs', t.jobId), j = jr && jr.data; if (!j || H.isGone(j)) throw fail(404, 'That bid job is closed.');
  if (s(j.visibility || 'public') !== 'public') {
    const inv = (await H.listRows([H.eq('collection', 'invites'), H.eq('job_id', t.jobId)])).some(function(r){ const d = r.data || {}; return !d.archivedAt && low(d.email || r.email) === low(u.email); });
    if (!inv) throw fail(403, 'This link is not valid any more — open the job on the bid site to answer.');
  }
  const who = { approved: true, email: low(u.email), profile: u }, sc = { jobs: {} }; sc.jobs[t.jobId] = jr;
  const r = await setIntent(who, sc, t.jobId, t.intent, 'link', extra);
  return Object.assign(r, { title: s(j.title) });
}
function dueMs(j){ const d = s(j && j.bidDueDate).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null; const tm = s(j.bidDueTime); const hm = /^(\d{1,2}):(\d{2})/.exec(tm); return Date.parse(d + 'T' + (hm ? String(hm[1]).padStart(2, '0') + ':' + hm[2] : '23:59') + ':00-06:00'); }
/* the rule, pure: when is this sub's one nudge due? null = never */
function nudgeAt(o){
  const due = o.dueMs; if (due == null) return null;
  if (o.firstDownload != null) return Math.min(o.firstDownload + 2 * 864e5, due - 5 * 864e5);
  if (o.firstView != null) return due - 7 * 864e5;   /* only viewed: within 7 days of due */
  return null;
}
/* the sub's OWN text opt-in — the same switch as schedule texts (claude/schedreview: 📱 "Text me schedule reminders" in the sub / bid portal):
   gc_sub_texts.subs[<CRM sub id>].self === true, and staff have not turned that sub off (staffOff). No other field. */
function textOptIn(u, set){ const c = set && set.subs && set.subs[s(u && u.crmSubId)]; return !!(c && c.self === true && c.staffOff !== true); }
function textPhone(u, set){ const c = (set && set.subs && set.subs[s(u && u.crmSubId)]) || {}; return s(c.phone) || s(u && (u.phone || u.cell || u.mobile)); }
function nudgeMail(j, links, es){
  const H = SP(), M = require('./bidmail.js'), title = s(j.title) || (es ? 'el trabajo' : 'the job');
  const due = s(j.bidDueDate).slice(0, 10);
  const btn = function(href, label, bg, fg){ return '<a href="' + H.esc(href) + '" style="display:inline-block;margin:4px 6px 4px 0;padding:10px 16px;border-radius:8px;background:' + bg + ';color:' + fg + ';font-weight:700;text-decoration:none;border:1px solid #cbd5e1">' + H.esc(label) + '</a>'; };
  const lines = [es ? 'Usted abrió los planos de <b>' + H.esc(title) + '</b>.' : 'You opened the plans for <b>' + H.esc(title) + '</b>.',
    (es ? '¿Va a ofertar este trabajo?' : 'Are you bidding this?') + (due ? (es ? ' (Fecha límite: ' : ' (Bid due: ') + H.esc(due) + ')' : ''),
    btn(links.yes, es ? 'Sí, voy a ofertar' : "Yes, I'm bidding", '#15803d', '#ffffff') + btn(links.no, es ? 'No, este no' : 'No, not this one', '#f1f5f9', '#0f172a') + btn(links.maybe, es ? 'Todavía no sé' : 'Not sure yet', '#ffffff', '#0f172a'),
    es ? 'Un toque basta — no necesita iniciar sesión. Puede cambiar su respuesta en el sitio.' : 'One tap is enough — no sign-in needed. You can change your answer on the bid site.'];
  const subject = (es ? '¿Va a ofertar? ' : 'Are you bidding? ') + title;
  return { subject: subject.slice(0, 240), html: H.mailHtml(es ? '¿Va a ofertar?' : 'Are you bidding?', lines, { href: bidsOrigin() + '/?open=' + encodeURIComponent(s(j.id)), label: es ? 'Abrir el trabajo' : 'Open the job' }),
    text: (es ? 'GrayCo: ¿va a ofertar ' : 'GrayCo: are you bidding ') + title + '? ' + (es ? 'Sí: ' : 'Yes: ') + links.yes + ' ' + (es ? 'No: ' : 'No: ') + links.no + ' ' + (es ? 'No sé: ' : 'Not sure: ') + links.maybe };
}
async function nudgeSweep(opts){
  opts = opts || {};
  const AUTO = require('./automations.js');
  const held = await AUTO.gate('bid_intent_nudge'); if (held) return { off: true };
  const H = SP(), SN = require('./subnotify.js'), now = opts.now != null ? opts.now : (SN._D && SN._D.now ? SN._D.now() : Date.now());
  const M = require('./bidmail.js');
  const jobs = (await H.listRows([H.eq('collection', 'jobs')])).map(function(r){ return r.data || {}; })
    .filter(function(j){ const d = dueMs(j); return d != null && d > now && !H.isDraft(j) && !H.isGone(j) && !/^(closed|won|lost|awarded|archived|deleted|draft)$/i.test(s(j.status)) && !j.biddingClosed; });
  if (!jobs.length) return { sent: 0, jobs: 0 };
  const users = {}; (await H.listRows([H.eq('collection', 'users')])).forEach(function(r){ users[s(r.id)] = r.data || {}; });
  const twilio = !!s(process.env.TWILIO_ACCOUNT_SID);
  let tset = null; if (twilio) { try { const U = require('./subtxt.js'); tset = U.settings(await require('../bid-inbox.js')._lib.kvGet(U.SETTINGS_KEY)); } catch (e) { tset = null; } }
  let sent = 0; const out = [];
  for (const j of jobs) {
    const due = dueMs(j);
    const rows = async function(col){ try { return await H.listRows([H.eq('collection', col), H.eq('job_id', j.id)]); } catch (e) { return []; } };
    const [acts, ints, bids, mqs, invs] = await Promise.all(['activity', 'intents', 'bids', 'mquotes', 'invites'].map(rows));
    const seen = {}, stop = {};
    acts.forEach(function(r){ const d = r.data || {}, u = s(r.user_id || d.userId), at = Date.parse(s(d.at)); if (!u || !isFinite(at)) return; const o = seen[u] || (seen[u] = { firstView: null, firstDownload: null });
      if (d.kind === 'download') o.firstDownload = o.firstDownload == null ? at : Math.min(o.firstDownload, at); else if (d.kind === 'view') o.firstView = o.firstView == null ? at : Math.min(o.firstView, at); });
    ints.forEach(function(r){ const d = r.data || {}; if (d.intent) stop[s(r.user_id || d.userId)] = 'answered'; });
    bids.concat(mqs).forEach(function(r){ stop[s(r.user_id || (r.data || {}).userId)] = 'bid'; });
    const invited = {}; invs.forEach(function(r){ const d = r.data || {}; if (!d.archivedAt) invited[low(r.email || d.email)] = 1; });
    for (const uid of Object.keys(seen)) {
      const u = users[uid]; if (!u || stop[uid]) continue;
      if (!/^(sub|supplier)$/.test(s(u.role)) || u.approved !== true || u.archivedAt || !H.okEmail(low(u.email))) continue;
      if (s(j.visibility || 'public') !== 'public' && !invited[low(u.email)]) continue;
      const at = nudgeAt(Object.assign({ dueMs: due }, seen[uid])); if (at == null || now < at) continue;
      const id = ('bin__' + s(j.id) + '__' + uid).replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 180);
      if (await H.getRow('duenotes', id)) continue;   /* one nudge per sub per bid job, ever */
      const es = u.lang === 'es', exp = due + 864e5;
      const links = { yes: answerUrl(j.id, uid, 'yes', exp), no: answerUrl(j.id, uid, 'no', exp), maybe: answerUrl(j.id, uid, 'maybe', exp) };
      const m = nudgeMail(j, links, es), ph = twilio && textOptIn(u, tset) ? textPhone(u, tset) : '';
      let r = null; try { r = await SN.send({ kind: 'bid_intent', to: low(u.email), subject: m.subject, html: m.html, title: m.subject, body: es ? '¿Va a ofertar este trabajo?' : 'Are you bidding this job?', phone: ph || undefined, text: ph ? m.text : undefined,
        jobId: s(j.id), userId: uid, lang: es ? 'es' : 'en', portalDone: true, ref: 'bin|' + s(j.id), ctx: {}, send: function(to, sj, h){ return M.trade(function(){ return H.sendMail(to, sj, h); }); } }); } catch (e) { r = null; }
      if (!SN.handled(r)) continue;
      await H.upsertRows([H.rowFor('duenotes', { id: id, jobId: s(j.id), userId: uid, email: low(u.email), step: 'intent_nudge', kind: 'bid_intent', due: s(j.bidDueDate).slice(0, 10), why: seen[uid].firstDownload != null ? 'downloaded' : 'viewed',
        title: es ? '¿Va a ofertar este trabajo?' : 'Are you bidding this job?', body: s(j.title), at: new Date(now).toISOString(), mailed: r.mail === 'sent', queued: r.mail === 'queued', texted: r.text === 'sent' || r.text === 'queued', readAt: '' })], 'bid-intent');
      sent++; out.push({ jobId: s(j.id), userId: uid, mail: r.mail, text: r.text });
    }
  }
  return { sent: sent, jobs: jobs.length, list: out.slice(0, 50) };
}
/* staff: the answers on one job (staff only — never sent to a sub) */
function staffView(rows){
  return (rows || []).map(function(d){ return d && d.intent ? { jobId: s(d.jobId), userId: s(d.userId), intent: s(d.intent), reason: s(d.reason) || undefined, reasonText: s(d.reasonText) || undefined, expectedBy: s(d.expectedBy) || undefined, at: s(d.at) } : null; }).filter(Boolean);
}
module.exports = { setIntent, logView, stateOf, markRead, INTENTS, REASONS, extraOf, linkToken, readToken, answerUrl, answerByLink, nudgeAt, nudgeSweep, nudgeMail, textOptIn, dueMs, staffView };
