/* ============================================================================
   GrayCo — 💬 MESSAGES: ➡ Send to… and ↩ Reply from the Messages screen (patch MSGROUTE).   netlify/functions/_lib/msgroute.js

   Owner 12/1: "these messages need to be able for admin to send them to the correct PM, estimator, office, whoever" and
   "I also need to be able to answer these messages from the messages button".

   route(who, { msgId, to, note })  — ADMINS AND THE OFFICE (role, never a name). The person picked gets:
       · a post on the same thread naming them (m.notify why 'mention' → their 🔔 For you) + their mention To-Do;
       · a phone push + text by the job-message rules (_lib/jobmsgnotify.js: their 📱 Text alerts row, 🌙 quiet hours, 🏖 Away);
       · an e-mail when their profile's "Messages sent to me" e-mail switch is on (_lib/notifyprefs.js kind 'routed').
     The message itself gets ADDITIVE fields only: routes[] ({ to, toName, by, byName, at, note }) + routedTo / routedToName / routedAt.
     Sending it on to someone else is allowed and logged (one more routes[] entry).
   reply(who, { msgId, text, mode }, event) — answers the sender where the message came from (kindOf):
       · a bid-site / sub-portal question  → bid-hub op subreply (privately, or mode 'public' = the Q&A answer for all bidders)
       · a 📩 plan request                 → bid-hub op subreply kind planreq (↩ Reply), or mode 'sent' = bid-hub op planreq act sent
       · a sub's bid-site message          → bid-hub op subreply kind message
       · a sub portal / sub text message   → bid-hub op subreply kind portal (that sub's thread on the CRM job)
       · a CUSTOMER text / e-mail          → NEVER sent from here: a ✅ Approvals item (kind msg_reply, channel sms / email); the
                                             approval sends it (⏸ data-entry mode still holds it then); the thread says it waits
       · a team message                    → a reply on the thread that @tags the writer (push / text by the job-message rules)
       · a bid / quote / material request  → refused: compared / approved in 🏗 Bid portal / ✅ Approvals
     The original message is marked answered (answeredAt / answeredBy / answeredVia — additive).
   Tests: tools/tests/test_MSGROUTE_fn.mjs swap _D.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function esc(v){ return s(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 14); }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function phone10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
const GC_NO = '9015828255';
const KEY = 'gc_job_messages';
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function core(){ return require('../portal.js')._core; }

/* ── dependencies (tests swap these) ── */
const _D = {
  now: () => Date.now(),
  data: async () => core().kvRead(['users', 'projects']),
  crmData: async () => core().crmData(false),
  listUpdate: (key, f) => core().kvListUpdate(key, f),
  listRead: async key => { const r = await core().kvListRead(key); return r ? r.list : []; },
  queueApproval: o => core().queueApproval(o),
  pmOf: (d, p) => { try { return core().pmOf(d, p); } catch (e) { return null; } },
  notify: (who, b) => require('./jobmsgnotify.js').run(who, b),
  prefs: async () => require('./notifyprefs.js').world(),
  mail: (to, subject, html) => require('./auto-common.js').staffMail(to, subject, html, {}),
  paused: async () => { try { return await require('./pause').isPaused({ fresh: true }); } catch (e) { return true; } },
  /* the bid portal's own reply path (bid-hub.js — the same sign-in, the same rules as 🏗 Bid portal → 📂 Manage) */
  bidHub: async (event, body) => {
    const r = await require('../bid-hub.js').handler(Object.assign({}, event || {}, { httpMethod: 'POST', queryStringParameters: {}, body: JSON.stringify(body) }));
    let j = {}; try { j = JSON.parse(r.body || '{}'); } catch (e) {}
    return { status: r.statusCode, body: j };
  }
};

/* ── people ── */
var STATS = /\s+[—–-]+\s+\d+\s+jobs?\b.*$/;
function clean(n){ return s(n).replace(STATS, '').replace(/\s+/g, ' ').trim(); }
function inactive(u){ return !u || u.active === false || u.disabled === true || !!u.terminated || !!u.letGo || !!u.departed || /^(inactive|terminated|disabled|former|let go)$/i.test(s(u.status)); }
function external(u){ return /\b(sub|subcontractor|customer|client|vendor|supplier|homeowner)\b/i.test(s(u.role) + ' ' + s(u.type) + ' ' + s(u.profile)) || !!u.isCustomer || !!u.isSub; }
function staffOf(users){ return arr(users).filter(u => !inactive(u) && !external(u) && (clean(u.name) || s(u.email))); }
function userBy(users, v){
  const k = low(clean(v)); if (!k) return null;
  return staffOf(users).filter(u => low(u.id) === k || low(u.email) === k || low(clean(u.name)) === k)[0] || null;
}

/* ── what a message is, and how it is answered (the page's patch MSGROUTE has the same rule) ── */
function kindOf(m){
  m = obj(m);
  const sf = obj(m.sf);
  const base = { pid: s(m.pid), bidJobId: s(m.bidJobId || sf.jobId), company: s(sf.company) || s(m.authorName).replace(/\s*\((bid site|sub portal)\)\s*$/, '') };
  if (/^(bid|mquote|matreq)$/.test(s(sf.kind))) return Object.assign(base, { kind: 'bidnote', sfKind: s(sf.kind), id: s(sf.id) });
  if (/^(question|planreq|message)$/.test(s(sf.kind))) return Object.assign(base, { kind: s(sf.kind), id: s(sf.id) });
  if (s(m.planReqId)) return Object.assign(base, { kind: 'planreq', id: s(m.planReqId) });
  const aid = s(m.authorId);
  if (s(m.dir) === 'in' && (s(m.channel) === 'subportal' || /^sub:/.test(aid)) && (s(m.subId) || /^sub:/.test(aid))) return Object.assign(base, { kind: 'portal', subId: s(m.subId) || aid.slice(4), company: s(m.subName) || clean(s(m.authorName).replace(/^[^\w]+/, '').replace(/\s*\((sub portal|text)\)\s*$/, '')) || 'the sub' });
  const ph = [phone10(m.smsFrom), phone10(m.smsTo)].filter(x => x.length === 10 && x !== GC_NO)[0] || (/sms:(\d{10})/.exec(aid) || [])[1] || '';
  if ((s(m.channel) === 'sms' || s(m.source) === 'sms' || m.smsFrom) && ph && s(m.dir) !== 'out') return Object.assign(base, { kind: 'customer', channel: 'sms', to: ph });
  const em = low(m.emailFrom || m.fromEmail || (/^(email|mail)$/.test(s(m.channel) || s(m.source)) ? (m.from || m.authorEmail) : ''));
  if (em && /@/.test(em) && !staffEmail(em) && s(m.dir) !== 'out') return Object.assign(base, { kind: 'customer', channel: 'email', to: em, subject: s(m.subject) });
  if (/^bidsite:/.test(aid)) return Object.assign(base, { kind: 'bidnote', sfKind: '' });
  return Object.assign(base, { kind: 'team', to: s(m.authorEmail) || (aid.indexOf('@') > 0 ? low(aid) : ''), toName: clean(m.authorName), toId: aid });
}

/* ── the shared list: find one message, change it (additive fields only) ── */
async function findMsg(id){ const l = await _D.listRead(KEY); return l.filter(m => m && s(m.id) === s(id))[0] || null; }
async function patchMsg(id, f, add){
  return _D.listUpdate(KEY, l => {
    let hit = false;
    l.forEach(m => { if (m && s(m.id) === s(id)) { f(m); hit = true; } });
    if (!hit) return null;
    if (add && !l.some(m => m && m.id === add.id)) l.push(add);
    return { list: l, check: l2 => l2.some(m => m && s(m.id) === s(id)) && (!add || l2.some(m => m && m.id === add.id)) };
  });
}
function meOf(users, who){ const u = staffOf(users).filter(x => low(x.email) === low(who.email))[0]; return { id: s(u && u.id) || low(who.email), name: clean(u && u.name) || s(who.name) || low(who.email), email: low(who.email) }; }

/* ➡ Send to… */
async function route(who, b){
  b = obj(b);
  if (!who || !(who.admin || who.office)) return { code: 403, error: 'Only an admin or the office sends a message to someone.' };
  const id = s(b.msgId).slice(0, 120), note = s(b.note).slice(0, 600);
  if (!id) return { code: 400, error: 'Which message?' };
  const mP = findMsg(id); mP.catch(() => {});   /* owner 12/22 "took a little long to send it": what does not depend on each other runs together */
  let data = {}; try { data = obj(await _D.data()); } catch (e) { return { code: 502, error: 'Could not read the people list — try again.' }; }
  const u = userBy(data.users, b.to); if (!u) return { code: 404, error: 'Pick a person on the GrayCo team.' };
  const email = low(u.email), toName = clean(u.name) || email;
  const m = await mP; if (!m) return { code: 404, error: 'That message is gone.' };
  const me = meOf(data.users, who), at = new Date(_D.now()).toISOString();
  const rec = { to: email, toName, toId: s(u.id), by: me.email, byName: me.name, at, note };
  const pid = s(m.pid) || 'unsorted';
  const text = '➡ ' + me.name + ' sent this to @' + toName + (note ? ': ' + note : '') + ' — ' + (s(m.authorName) || 'a message') + ': “' + clip(m.text, 400) + '”';
  const tell = { id: s(u.id), e: email, n: toName, why: 'mention' };
  const post = { id: 'M_RT_' + hash(id + '|' + email + '|' + at), pid, authorId: me.id, authorName: me.name, authorEmail: me.email, text, tags: [s(u.id) || email],
    mentions: [{ id: tell.id, e: tell.e, n: tell.n }], notify: [tell], at, source: 'route', routeOf: id };
  if (s(m.bidJobId)) post.bidJobId = s(m.bidJobId);
  if (obj(m.sf).jobTitle) post.bidTitle = s(m.sf.jobTitle);
  const w = await patchMsg(id, x => {
    x.routes = arr(x.routes).concat([rec]).slice(-30);
    x.routedTo = email; x.routedToName = toName; x.routedAt = at; x.routedBy = me.name;
  }, post);
  if (!w || w.ok === false) return { code: 502, error: 'Could not save it — try again.' };
  /* their mention To-Do (the patch JOBMENTION shape: reading the thread clears it) */
  const tid = 'jmmn_' + post.id + '_' + email.replace(/[^a-z0-9]/g, '');
  const task = { id: tid, kind: 'mention', label: '➡ ' + me.name + ' sent you a message from ' + (s(m.authorName) || 'Messages'), note: clip((note ? note + ' — ' : '') + s(m.text), 300), addedBy: me.name, addedAt: at, updatedAt: at, done: false,
    assignee: toName, forUser: email, assignees: [email], personal: true, pid, msgId: post.id, routeOf: id, source: 'Job Messages' };
  let todo = false, told = null, mailed = false, mailWhy = '';
  await Promise.all([
  (async () => { try { todo = !!(await _D.listUpdate('gc_office_tasks', l => l.some(t => t && t.id === tid) ? null : { list: l.concat([task]), check: l2 => l2.some(t => t && t.id === tid) })).ok; } catch (e) {} })(),
  /* push + text by their own settings (the job-message rules) */
  (async () => { try { told = await _D.notify({ email: me.email, name: me.name }, { pid: /^[A-Za-z0-9_.:-]{1,80}$/.test(pid) ? pid : 'unsorted', msgId: post.id, text, tags: [email], head: me.name + ' sent you a message' }); } catch (e) { told = { ok: false, error: s(e && e.message) }; } })(),
  /* e-mail: their profile's "Messages sent to me" e-mail switch */
  (async () => { try {
    const NP = require('./notifyprefs.js'), W = await _D.prefs();
    if (W && !NP.mailKeep(W, email, 'routed')) mailWhy = 'their e-mail switch is off';
    else {
      const link = site() + '/?jobmsg=' + encodeURIComponent(pid);
      const html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;color:#14202E;font-size:14px;line-height:1.5"><p><b>' + esc(me.name) + '</b> sent you a message in the GrayCo CRM' + (note ? ': ' + esc(note) : '.') + '</p>' +
        '<p style="border-left:3px solid #cbd5e1;padding-left:10px;color:#334155"><b>' + esc(m.authorName) + '</b>: ' + esc(clip(m.text, 1200)) + '</p><p><a href="' + esc(link) + '">Open it in 💬 Messages</a></p></div>';
      const r = await _D.mail(email, '➡ ' + me.name + ' sent you a message — ' + clip(m.authorName, 60), html);
      mailed = !!(r && r.ok); if (!mailed) mailWhy = s(r && (r.skipped || r.error)) || 'not sent';
    }
  } catch (e) { mailWhy = 'not sent'; } })()]);
  const who2 = arr(told && told.to)[0] || {};
  return { ok: true, route: rec, post, todo, notified: { pushed: !!who2.pushed, texted: !!who2.texted, held: !!who2.held, throttled: !!who2.throttled, noPhone: !!who2.noPhone }, mailed, mailWhy };
}

/* ↩ Reply */
async function reply(who, b, event){
  b = obj(b);
  const id = s(b.msgId).slice(0, 120), text = s(b.text).slice(0, 4000), mode = s(b.mode);
  if (!id) return { code: 400, error: 'Which message?' };
  if (!text && mode !== 'sent') return { code: 400, error: 'Write the answer first.' };
  const m = await findMsg(id); if (!m) return { code: 404, error: 'That message is gone.' };
  const k = kindOf(m), at = new Date(_D.now()).toISOString();
  let data = {}; try { data = obj(await _D.data()); } catch (e) {}
  const me = meOf(data.users, who);
  let out = null, via = '';
  if (k.kind === 'bidnote') return { code: 400, error: k.sfKind === 'matreq' ? 'Approve or decline it in ✅ Approvals.' : 'Compare it in 🏗 Bid portal → 📨 Bids.' };
  if (/^(question|planreq|message|portal)$/.test(k.kind)) {
    const body = k.kind === 'planreq' && mode === 'sent' ? { op: 'planreq', id: k.id, act: 'sent', text: '' }
      : { op: 'subreply', kind: k.kind, id: k.id, subId: k.subId, pid: k.pid, company: k.company, msgId: id, text, publish: k.kind === 'question' && mode === 'public' };
    const r = await _D.bidHub(event, body);
    if (!r || r.status >= 400 || obj(r.body).error) return { code: (r && r.status >= 400 && r.status) || 502, error: s(obj(r && r.body).error) || 'Not sent — try again.' };
    out = Object.assign({ ok: true }, r.body); via = body.op === 'planreq' ? 'planreq-sent' : k.kind === 'question' ? (body.publish ? 'qa-public' : 'qa-private') : k.kind;
  } else if (k.kind === 'customer') {
    /* a customer is NEVER answered automatically: the reply waits on ✅ Approvals (the office or an admin sends it) */
    let d = {}; try { d = obj(await _D.crmData()); } catch (e) {}
    const p = arr(d.projects).filter(x => s(x.id) === k.pid)[0] || null;
    let body = text; if (k.channel === 'sms') { try { body = require('./smsroute.js').sign(text, me.name); } catch (e) {} }
    const qid = 'msgreply_' + hash(id + '|' + text + '|' + at);
    const ok = await _D.queueApproval({ clickBy: me && (me.email || me.name) ? { name: s(me.name), email: s(me.email) } : undefined, id: qid, kind: 'msg_reply', pid: p ? s(p.id) : '', jobName: p ? s(p.name) : '', pm: p ? _D.pmOf(d, p) : null, to: k.to, channel: k.channel, officeOk: true,
      title: '↩ Reply to ' + (k.channel === 'sms' ? 'a text from ' : 'an e-mail from ') + k.to + (p ? ' — ' + clip(p.name, 60) : ''), subject: k.channel === 'email' ? (/^re:/i.test(k.subject) ? k.subject : 'Re: ' + (k.subject || (p ? p.name : 'your message'))) : '',
      html: '<div style="white-space:pre-wrap">' + esc(k.channel === 'sms' ? body : text) + '</div>', meta: { msgId: id, by: me.email, byName: me.name, from: '💬 Messages', original: clip(m.text, 300) } });
    if (!ok) return { code: 502, error: 'Could not put it on ✅ Approvals — try again.' };
    const held = await _D.paused();
    out = { ok: true, queued: true, approvalId: qid, paused: !!held, say: 'Waits on ✅ Approvals — nothing goes to the customer until it is approved' + (held ? ' (⏸ data-entry mode is on: it is held even then)' : '') + '.' };
    via = 'approval-' + k.channel;
    const post = { id: 'M_MR_' + hash(qid), pid: s(m.pid), authorId: me.id, authorName: me.name, authorEmail: me.email, text: '↩ Reply to ' + k.to + ' (waits on ✅ Approvals): ' + text, tags: [], mentions: [], notify: [], at, source: 'msg-reply', replyTo: id, approvalId: qid };
    try { await _D.listUpdate(KEY, l => l.some(x => x && x.id === post.id) ? null : { list: l.concat([post]), check: l2 => l2.some(x => x && x.id === post.id) }); out.post = post; } catch (e) {}
  } else {
    /* a team message: a reply on the same thread that @tags the writer */
    const tu = userBy(data.users, k.to) || userBy(data.users, k.toId) || userBy(data.users, k.toName);
    const name = clean(tu && tu.name) || k.toName;
    const tell = tu && low(tu.email) !== me.email ? [{ id: s(tu.id), e: low(tu.email), n: name, why: 'mention' }] : [];
    const post = { id: 'M_MR_' + hash(id + '|' + text + '|' + at), pid: s(m.pid), authorId: me.id, authorName: me.name, authorEmail: me.email, text: (name ? '@' + name + ' ' : '') + text,
      tags: tell.map(x => x.id || x.e), mentions: tell.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: tell, at, source: 'msg-reply', replyTo: id };
    if (s(m.bidJobId)) post.bidJobId = s(m.bidJobId);
    const w = await _D.listUpdate(KEY, l => l.some(x => x && x.id === post.id) ? null : { list: l.concat([post]), check: l2 => l2.some(x => x && x.id === post.id) });
    if (!w || w.ok === false) return { code: 502, error: 'Could not save it — try again.' };
    if (tell.length) { try { await _D.notify({ email: me.email, name: me.name }, { pid: /^[A-Za-z0-9_.:-]{1,80}$/.test(s(m.pid)) ? s(m.pid) : 'unsorted', msgId: post.id, text: post.text, tags: [tell[0].e] }); } catch (e) {} }
    out = { ok: true, post }; via = 'team';
  }
  try { await patchMsg(id, x => { x.answeredAt = at; x.answeredBy = me.name; x.answeredVia = via; if (out.approvalId) x.answerApproval = out.approvalId; }); } catch (e) {}
  out.via = via; out.answeredAt = at; out.answeredBy = me.name;
  return out;
}

module.exports = { _D, kindOf, route, reply, staffOf, userBy };
