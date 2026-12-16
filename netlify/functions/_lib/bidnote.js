/* ============================================================================
   GrayCo — 💬 COMMENT / ASK THE SUB ON A BID (patch BIDNOTE, owner 12/3: "be able to comment on the bids from here, jordans i want to say,
   can you please make sure labor is in there etc, and those should go as notifications on the sub portal and here in the bid portal for
   the sub").   netlify/functions/_lib/bidnote.js

   One thread per bid, kept ON THE BID (never purged; a sent note is never edited — "retract" marks it retracted, with who / when):
     · a bid-site / sub-portal / hand-entered bid: sp_rows bids/<id> data.comments[]
     · a bid e-mailed to bids@:                    the gc_sub_bids_email list item's comments[]  (bid-site id "em_<item id>")
   A note = { id, at, from: 'staff' | 'sub', by, byName, text, via, retracted?, retractedAt?, retractedBy? }.

   WHO
     · writes a GrayCo note: staff with the bid-acceptance role (admin / estimator / office / this job's PM — subportal bmRole)
     · writes a reply: only the sub whose bid it is (their own bid; an e-mailed bid is theirs when it came from their account's e-mail,
       else from their exact company name — the bid site and the sub portal share ONE login)
     · nobody else: another sub never sees a thread, a customer never gets anything (bmCustomer refuses the send).
   THE SUB HEARS (after a GrayCo note)
     · a 🔔 notification row (sp_rows duenotes, step 'bidnote', one per sub per job, the newest note) — the bid site's 🔔 Reminders /
       the job's banner and the sub portal's 📋 Jobs to bid show it (both read duenotes)
     · ONE e-mail + ONE text per sub per job in 10 minutes (more notes in that time are on the site, not sent again); tagged 'trade'
       (a sub, not a customer: ⏸ data-entry mode lets it go; the 7 PM–7 AM text hold of _lib/pause.js / custquiet still applies);
       a number that texted STOP gets no text. The e-mail's subject carries "[Bid #<token>]" and replies go to bids@ — bid-inbox.js
       files a reply as the sub's answer on the bid (fromMail).
     · no account anywhere (an e-mailed bid from someone not on the bid site / sub portal): the e-mail only, to the original sender,
       with the job's sign-up link (the existing invite mechanism, linked to this job).
   GRAYCO HEARS (after a sub reply): the job's PM + estimator the way a new bid is told (subportal sfTell 🔔 post + push / text, and
   the e-mail), and "💬 1 new reply" on the bid card until someone opens the thread.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function SP(){ return require('../subportal.js'); }
function H(){ return SP()._hub; }
function BM(){ return SP()._hub.bidmanual; }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function fail(code, msg){ const e = new Error(msg); e.status = code; return e; }
function now(){ return new Date().toISOString(); }
function norm(v){ return low(v).replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, ' ').replace(/\b(llc|inc|co|corp|company|ltd|the)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
function trade(fn){ try { return require('./custquiet.js').run('trade', fn); } catch (e) { return fn(); } }
function rid(p){ return p + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'); }

const CHIPS = ['Please confirm labor is included', 'Please break out material vs labor', 'Please confirm exclusions', 'Please send your COI/W-9', 'Please resubmit with the updated plans'];
const CHIPS_ES = { 'Please confirm labor is included': 'Confirme que la mano de obra está incluida', 'Please break out material vs labor': 'Separe material y mano de obra', 'Please confirm exclusions': 'Confirme las exclusiones',
  'Please send your COI/W-9': 'Envíe su COI / W-9', 'Please resubmit with the updated plans': 'Vuelva a enviar con los planos actualizados' };
const DEDUPE_MS = 10 * 60000, MAX_NOTES = 300, MAX_TEXT = 2000;
const NOTE_KEYS = ['comments', 'notesSeenAt', 'notesSentAt', 'notesSubSeenAt', 'bnToken', 'revisions', 'revisesEmail', 'revisedBy'];

/* ── the e-mailed bids (gc_sub_bids_email, through bid-inbox.js's own store) ── */
function EL(){ const BI = require('../bid-inbox.js'); return { kvGet: BI._lib.kvGet, kvCas: BI._lib.kvCas, KEY: BI._test.KV_SUBBIDS }; }
async function emItems(){ try { const L = EL(); return arr(await L.kvGet(L.KEY)).filter(function(x){ return x && s(x.id) && x.kind !== 'unsorted'; }); } catch (e) { return []; } }
async function subUsers(){ return (await H().listRows([H().eq('collection', 'users')])).map(function(r){ return r.data || {}; }).filter(function(u){ return u && u.id && (u.role === 'sub' || u.role === 'supplier'); }); }
/* an e-mailed bid → the sub's account (ONE login for the bid site and the sub portal): the original sender's e-mail, then the exact company name */
function linkOf(x, users){
  const sub = (x && x.sub) || {}, e = low(sub.email);
  if (H().okEmail(e)) { const u = users.find(function(y){ return low(y.email) === e; }); if (u) return u; }
  const c = norm(sub.company); if (!c) return null;
  const l = users.filter(function(y){ return norm(y.company) === c || (y.dbaName && norm(y.dbaName) === c); });
  return l.length === 1 ? l[0] : null;
}
function emMineFilter(items, users, me){ return items.filter(function(x){ const u = linkOf(x, users); return u && s(u.id) === s(me); }); }

/* ── the views ── */
function staffView(c){ return arr(c).map(function(n){ return { id: s(n.id), at: s(n.at), from: n.from === 'sub' ? 'sub' : 'staff', by: n.from === 'sub' ? '' : low(n.by), byName: s(n.byName), text: n.retracted ? s(n.text) : s(n.text), via: s(n.via), retracted: !!n.retracted, retractedAt: s(n.retractedAt), retractedBy: s(n.retractedBy) }; }); }
/* what the sub sees: GrayCo's notes as "GrayCo", their own as theirs; a retracted note says so with no text; no staff e-mails */
function subView(c){ return arr(c).map(function(n){ return n.retracted ? { id: s(n.id), at: s(n.at), from: n.from === 'sub' ? 'sub' : 'staff', retracted: true, text: '' } : { id: s(n.id), at: s(n.at), from: n.from === 'sub' ? 'sub' : 'staff', text: s(n.text) }; }); }
function unreadStaff(d){ const seen = s(d && d.notesSeenAt); return arr(d && d.comments).filter(function(n){ return n.from === 'sub' && !n.retracted && s(n.at) > seen; }).length; }
function unreadSub(d){ const seen = s(d && d.notesSubSeenAt); return arr(d && d.comments).filter(function(n){ return n.from !== 'sub' && !n.retracted && s(n.at) > seen; }).length; }
function lastStaff(d){ return arr(d && d.comments).filter(function(n){ return n.from !== 'sub' && !n.retracted; }).pop() || null; }

/* ── one bid, by its bid-site id (em_<id> = e-mailed) ── */
async function locate(id0, source){
  const id = s(id0); if (!id) throw fail(400, 'Which bid?');
  if (/^em_/.test(id) || source === 'email') {
    const kid = id.replace(/^em_/, ''), x = (await emItems()).find(function(y){ return s(y.id) === kid; });
    if (!x) throw fail(404, 'No such bid.');
    return { kind: 'email', id: kid, key: 'em_' + kid, d: x, jobId: s(x.jobId) };
  }
  if (id.length > 120 || /[\/\s]/.test(id)) throw fail(400, 'Which bid?');
  const r = await H().getRow('bids', id); if (!r || !r.data) throw fail(404, 'No such bid.');
  return { kind: 'portal', id: id, key: id, d: r.data, jobId: s(r.data.jobId) };
}
/* write: change(d) on a fresh copy — the row (portal) or the e-mail list item (compare-and-set) */
async function update(b, change, by){
  if (b.kind === 'portal') {
    const r = await H().getRow('bids', b.id); if (!r || !r.data) throw fail(404, 'No such bid.');
    const d = Object.assign({}, r.data); const out = change(d);
    if (out === false) return { d: d, changed: false };
    await H().upsertRows([H().rowFor('bids', d)], s(by) || 'bid note');
    return { d: d, changed: true };
  }
  const L = EL(); let got = null;
  await L.kvCas(L.KEY, function(v){ const l = arr(v); const x = l.find(function(y){ return y && s(y.id) === b.id; }); if (!x) return undefined; if (change(x) === false) { got = x; return undefined; } got = x; return l; });
  if (!got) throw fail(404, 'No such bid.');
  return { d: got, changed: true };
}
async function jobOf(jobId){ if (!s(jobId)) return null; try { const r = await H().getRow('jobs', s(jobId)); return r && r.data && !H().isGone(r.data) ? r.data : null; } catch (e) { return null; } }
async function staffCan(who, job){
  if (!who || !who.isAdmin) return { can: false, why: 'GrayCo staff only.' };
  const r = await BM().bmRole(who, job);
  return r.can ? r : { can: false, role: r.role, why: 'Only an admin, an estimator, the office or this job\'s PM comments on bids.' };
}
function bidCompany(b){ const d = b.d; return b.kind === 'email' ? s(d.sub && (d.sub.company || d.sub.name || d.sub.email)) : s(d.userCompany || d.userName); }
function tokenOf(b){ return (b.kind === 'email' ? 'E' : 'P') + s(b.d.bnToken); }

/* the sub of a bid: { userId, email, phone, name, company, es, account } */
async function subOf(b, users){
  users = users || await subUsers();
  const d = b.d;
  if (b.kind === 'email') {
    const u = linkOf(d, users), sub = d.sub || {};
    if (u) return { userId: s(u.id), email: low(u.email), phone: s(u.phone), name: s(u.name), company: s(u.company), es: u.lang === 'es', account: true };
    return { userId: '', email: low(sub.email), phone: s(sub.phone), name: s(sub.name), company: s(sub.company), es: false, account: false };
  }
  const u = s(d.userId) ? users.find(function(y){ return s(y.id) === s(d.userId); }) : null;
  if (u) return { userId: s(u.id), email: low(u.email || d.userEmail), phone: s(u.phone || d.userPhone), name: s(u.name || d.userName), company: s(u.company || d.userCompany), es: u.lang === 'es', account: true };
  return { userId: '', email: low(d.contactEmail || d.userEmail), phone: s(d.contactPhone || d.userPhone), name: s(d.contactName || d.userName), company: s(d.userCompany), es: false, account: false };
}

/* ── the sub hears: 🔔 + one e-mail + one text per sub per job in 10 minutes ── */
/* patch SUBREPLY: the reply goes straight to the CRM's bid inbox (bids@in — the same [Bid #] route as before) and not through the bids@ group's people */
function replyTo(){ return s(process.env.BIDNOTE_REPLY_TO) || 'bids@in.grayco-cs.com'; }
async function sendMailTo(to, subject, html){
  const key = s(process.env.RESEND_API_KEY);
  const off = process.env.PORTAL_MAIL_OFF === '1' || process.env.PORTAL_MAIL_OFF === 'true';
  if (!key || off || !H().okEmail(to)) return false;
  let subj = subject; try { subj = require('./mailtag.js').tag(subject, [to], 'subs bids'); } catch (e) {}
  const r = await trade(function(){ return fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: require('./subreply.js').fromFor('bids') /* patch SUBREPLY: bid mail From GrayCo Bids <bids@> */, reply_to: replyTo(), to: [to], subject: subj, html: html, headers: { 'X-GrayCo-CRM': 'bid-note' } }) }); });
  return !!(r && r.ok);
}
async function inviteLinkFor(job, email, by){
  const BI = require('./bidinvite.js');
  const have = (await H().listRows([H().eq('collection', 'invites'), H().eq('job_id', s(job.id))])).find(function(r){ return low(r.email) === email && !(r.data && r.data.usedAt); });
  const inv = have ? have.data : BI.newInvite(s(job.id), email, by, 'bid-note');
  if (!have) await H().upsertRows([H().rowFor('invites', inv)], s(by) || 'bid note');
  return BI.link(inv, false, false);
}
async function tellSub(b, job, note, who){
  const users = await subUsers(), sub = await subOf(b, users), at = now(), out = { notice: false, mail: false, text: false, why: [] };
  const title = s(job && job.title) || 'your bid', link = job ? H().PORTAL_ORIGIN + '/?open=' + encodeURIComponent(s(job.id)) : H().PORTAL_ORIGIN + '/';
  /* 🔔 the notification (bid site + sub portal) — always the newest note */
  if (sub.userId && job) {
    const id = ('bidnote__' + s(job.id) + '__' + sub.userId).replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 180);
    const rec = { id: id, jobId: s(job.id), userId: sub.userId, email: sub.email, step: 'bidnote', bidId: b.key, due: '', why: 'bid note',
      title: (sub.es ? 'GrayCo preguntó sobre su oferta: ' : 'GrayCo asked about your bid: ') + title, body: s(note.text).slice(0, 300), at: at, readAt: '' };
    try { await H().upsertRows([H().rowFor('duenotes', rec)], 'bid note'); out.notice = true; } catch (e) { out.why.push('notice not saved'); }
  }
  /* once per 10 minutes per sub per job */
  const last = Date.parse(s(b.d.notesSentAt)) || 0;
  if (Date.now() - last < DEDUPE_MS) { out.deduped = true; return out; }
  if (sub.email && await BM().bmCustomer(sub.email)) { out.why.push('a customer e-mail — never sent'); return out; }
  if (!b.d.bnToken) { b.d.bnToken = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 7); }
  const tok = tokenOf(b), es = sub.es;
  let href = link, label = es ? 'Abrir mi oferta' : 'Open my bid';
  if (!sub.account && job && H().okEmail(sub.email)) { try { href = await inviteLinkFor(job, sub.email, who && who.email); label = es ? 'Crear mi cuenta y ver el trabajo' : 'Sign up and see the job'; } catch (e) { href = link; } }
  if (H().okEmail(sub.email)) {
    const E = H().esc;
    const lines = es ? ['GrayCo Construction Services tiene una nota sobre su oferta para <b>' + E(title) + '</b>:', '<span style="display:block;border-left:3px solid #D4A017;padding:6px 10px;background:#FBF7EC">' + E(note.text).replace(/\n/g, '<br>') + '</span>',
      'Conteste a este correo o en el sitio de licitaciones' + (sub.account ? ' (o en su portal)' : '') + '. Para cambiar su oferta, use "Actualizar mi oferta".']
      : ['GrayCo Construction Services has a note on your bid for <b>' + E(title) + '</b>:', '<span style="display:block;border-left:3px solid #D4A017;padding:6px 10px;background:#FBF7EC">' + E(note.text).replace(/\n/g, '<br>') + '</span>',
        'Reply to this e-mail, or on the bid site' + (sub.account ? ' (or your sub portal)' : '') + '. To change your bid, tap "Update my bid".'];
    if (!sub.account) lines.push(es ? 'Todavía no tiene cuenta: el botón la crea ya ligada a este trabajo.' : 'No account yet? The button makes one, already linked to this job.');
    const subject = (es ? 'GrayCo tiene una pregunta sobre su oferta — ' : 'GrayCo has a question about your bid — ') + title.slice(0, 120) + ' [Bid #' + tok + ']';
    /* patch SUBQUIET: through the sub-notice gate — the 🔔 above is the portal notice; the e-mail only when urgent (or no account to see it) */
    try { const g = await require('./subnotify.js').send({ kind: 'bid_note', to: sub.email, subject: subject, html: H().mailHtml(es ? 'Nota sobre su oferta' : 'A note on your bid', lines, { href: href, label: label }), portalDone: !!(sub.userId && out.notice), userId: s(sub.userId), jobId: s(job && job.id), ref: 'bidnote|' + s(note.id || at), lang: es ? 'es' : 'en', send: sendMailTo });
      out.mail = g.mail === 'sent'; if (g.mail === 'portal') out.why.push('e-mail: portal only (not urgent)'); else if (g.mail === 'queued') out.why.push('e-mail: waits for the morning'); } catch (e) { out.mail = false; }
    if (!out.mail && !out.why.length) out.why.push('e-mail not sent');
  }
  const ph = s(sub.phone).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  let bnUrgent = false; try { const SN = require('./subnotify.js'), st = await SN.settings(); bnUrgent = SN.urgent('bid_note', {}, st) && !SN.quiet(Date.now(), st); } catch (e) {}   /* patch SUBQUIET: a text only when urgent */
  if (ph.length === 10 && !bnUrgent) out.why.push('text: portal only (not urgent)');
  else if (ph.length === 10 && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM) {
    const SA = require('./smsalert.js'); let opt = {}; try { opt = await SA._D.optouts(); } catch (e) { opt = {}; }
    if (opt[ph]) out.why.push('that number texted STOP — no text');
    else {
      const body = (es ? 'GrayCo: tenemos una pregunta sobre su oferta para ' + title.slice(0, 60) + ': "' : 'GrayCo: a question on your bid for ' + title.slice(0, 60) + ': "') + s(note.text).slice(0, 220) + '" ' + (sub.account ? link : href) + (es ? ' Responda STOP para no recibir más.' : ' Reply STOP to opt out.');
      let r = null; try { r = await trade(function(){ return SA.sendC(ph, body.slice(0, 600), 'trade', { who: sub.company || sub.email, kind: 'bid-note' }); }); } catch (e) { r = null; }
      out.text = !!(r && r.ok); if (!out.text) out.why.push('text not sent');
    }
  }
  if (out.mail || out.text) {
    out.sentAt = at;
    try { await update(b, function(d){ d.notesSentAt = at; if (!d.bnToken) d.bnToken = b.d.bnToken; }, 'bid note'); } catch (e) {}
  }
  return out;
}

/* ── GrayCo hears (a sub's reply) — the new-bid path ── */
async function tellStaff(b, job, note, sub){
  if (!job) return { told: false };
  const X = H(), out = { told: false };
  let contacts = []; try { contacts = await X.planReqContacts(job); } catch (e) { contacts = []; }
  try { await X.sfTell(job, { kind: 'bid', id: note.id, userId: sub.userId, company: sub.company || bidCompany(b), name: sub.name, via: note.via === 'email' ? 'e-mail' : note.via === 'portal' ? 'sub portal' : 'bid site',
    what: 'replied to GrayCo\'s note on their bid', body: note.text, hint: 'See it on the bid card (💬) in 🏗 Bid portal → 📨 Bids.', contacts: contacts, stamp: note.id }); out.told = true; } catch (e) {}
  try { const to = await X.sfEmails(job, contacts); const E = X.esc;
    out.mail = !!(await X.sendMail(to, '💬 Reply on a bid — ' + s(job.title) + ' — ' + (sub.company || bidCompany(b)),
      X.mailHtml('A sub replied on ' + s(job.title), ['<b>' + E(sub.company || bidCompany(b)) + '</b>' + (sub.name ? ' (' + E(sub.name) + ')' : '') + ' replied to GrayCo\'s note on their bid:', E(s(note.text).slice(0, 1500)).replace(/\n/g, '<br>')],
        { href: X.PORTAL_ORIGIN + '/?open=' + encodeURIComponent(s(job.id)), label: 'See the bid' }))); } catch (e) {}
  return out;
}

/* ── the actions (subportal.js action 'bid-note') ── */
async function act(who, body, via){
  const op = s(body && body.op);
  if (who.isAdmin) {
    if (op === 'list') return staffList(who, body);
    if (op === 'add') return staffAdd(who, body);
    if (op === 'retract') return staffRetract(who, body);
    if (op === 'seen') return staffSeen(who, body);
    throw fail(400, 'Unknown bid note action.');
  }
  if (op === 'mine' && (!who.profile || !who.approved)) return { ok: true, threads: [] };   /* a pending account: nothing to show, not an error */
  if (!who.profile || !who.approved) throw fail(403, 'Your account is waiting for GrayCo to approve it.');
  if (op === 'mine') return subMine(who);
  if (op === 'reply') return subReply(who, body, via === 'portal' ? 'portal' : 'bidsite');
  if (op === 'seen') return subSeen(who, body);
  if (op === 'add' || op === 'retract' || op === 'list') throw fail(403, 'GrayCo staff only.');
  throw fail(400, 'Unknown bid note action.');
}
function thread(d, can){ return { comments: staffView(d.comments), unread: unreadStaff(d), token: s(d.bnToken), revisions: arr(d.revisions).length, revisedBy: s(d.revisedBy), revisesEmail: s(d.revisesEmail), canComment: !!can }; }
async function staffList(who, b){
  const jobId = s(b.jobId), job = jobId ? await jobOf(jobId) : null;
  const perm = await staffCan(who, job), out = {};
  if (jobId) {
    (await H().listRows([H().eq('collection', 'bids'), H().eq('job_id', jobId)]).catch(function(){ return []; })).forEach(function(r){ const d = r.data || {}; if (d.id && !d.fromEmailBid) out[s(d.id)] = thread(d, perm.can); });
    (await emItems()).filter(function(x){ return s(x.jobId) === jobId; }).forEach(function(x){ out['em_' + s(x.id)] = thread(x, perm.can); });
  }
  if (Array.isArray(b.emIds)) { const want = {}; b.emIds.forEach(function(i){ want[s(i).replace(/^em_/, '')] = 1; }); (await emItems()).filter(function(x){ return want[s(x.id)]; }).forEach(function(x){ out['em_' + s(x.id)] = thread(x, perm.can || (!s(x.jobId) && who.isAdmin && (perm.role === 'admin' || perm.role === 'estimator' || perm.role === 'office'))); }); }
  return { ok: true, can: perm.can, why: perm.can ? '' : perm.why, chips: CHIPS, threads: out };
}
async function staffAdd(who, b){
  const B = await locate(b.id, b.source), job = await jobOf(B.jobId), perm = await staffCan(who, job);
  if (!perm.can) throw fail(403, perm.why);
  const chips = arr(b.chips).map(s).filter(function(c){ return CHIPS.indexOf(c) > -1; });
  let text = s(b.text).slice(0, MAX_TEXT);
  if (chips.length) text = chips.map(function(c){ return c + '.'; }).join(' ') + (text ? '\n' + text : '');
  if (!text) throw fail(400, 'Pick a quick note or type what to ask.');
  const note = { id: rid('bn_'), at: now(), from: 'staff', by: low(who.email), byName: s(who.profile && who.profile.name) || low(who.email), text: text, via: s(b.via) === 'crm' ? 'crm' : 'bidsite' };
  const up = await update(B, function(d){ d.comments = arr(d.comments).concat([note]).slice(-MAX_NOTES); d.notesSeenAt = note.at; if (!d.bnToken) d.bnToken = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 7); }, who.email);
  B.d = up.d;
  let sent = {}; try { sent = await tellSub(B, job, note, who); } catch (e) { sent = { error: s(e && e.message) }; }
  const fresh = await locate(B.key);
  return { ok: true, note: staffView([note])[0], sent: { notice: !!sent.notice, mail: !!sent.mail, text: !!sent.text, deduped: !!sent.deduped, why: arr(sent.why) }, thread: thread(fresh.d, true) };
}
async function staffRetract(who, b){
  const B = await locate(b.id, b.source), job = await jobOf(B.jobId), perm = await staffCan(who, job);
  if (!perm.can) throw fail(403, perm.why);
  const cid = s(b.noteId); let hit = false;
  const up = await update(B, function(d){ const n = arr(d.comments).find(function(x){ return x && s(x.id) === cid && x.from !== 'sub'; }); if (!n || n.retracted) return false; n.retracted = true; n.retractedAt = now(); n.retractedBy = low(who.email); hit = true; }, who.email);
  if (!hit && !arr(up.d.comments).some(function(x){ return s(x.id) === cid && x.retracted; })) throw fail(404, 'No such note of GrayCo\'s.');
  return { ok: true, thread: thread(up.d, true) };
}
async function staffSeen(who, b){
  const B = await locate(b.id, b.source); const at = now();
  if (!unreadStaff(B.d)) return { ok: true, thread: thread(B.d, true) };
  const up = await update(B, function(d){ d.notesSeenAt = at; }, who.email);
  return { ok: true, thread: thread(up.d, true) };
}
/* the sub's own bids (their portal bids + the e-mailed bids that are theirs) */
async function myBidsAll(who){
  const me = s(who.profile.id), out = [];
  (await H().listRows([H().eq('collection', 'bids'), H().eq('user_id', me)]).catch(function(){ return []; })).forEach(function(r){ const d = r.data || {}; if (d.id && d.withdrawn !== true && !d.fromEmailBid) out.push({ kind: 'portal', id: s(d.id), key: s(d.id), d: d, jobId: s(d.jobId) }); });
  const users = await subUsers();
  emMineFilter(await emItems(), users, me).forEach(function(x){ if (s(x.jobId)) out.push({ kind: 'email', id: s(x.id), key: 'em_' + s(x.id), d: x, jobId: s(x.jobId) }); });
  return out;
}
async function subMine(who){
  const list = await myBidsAll(who), sc = await H().subScope(who);
  return { ok: true, threads: list.filter(function(b){ return arr(b.d.comments).length && sc.jobs[b.jobId]; }).map(function(b){
    const last = lastStaff(b.d);
    return { bidId: b.key, jobId: b.jobId, jobTitle: s(sc.jobs[b.jobId].data && sc.jobs[b.jobId].data.title), email: b.kind === 'email', comments: subView(b.d.comments), unread: unreadSub(b.d), last: last ? { at: s(last.at), text: s(last.text).slice(0, 300) } : null };
  }) };
}
async function ownBid(who, id){
  const B = (await myBidsAll(who)).find(function(b){ return b.key === s(id) || b.id === s(id); });
  if (!B) throw fail(404, 'That is not your bid.');
  return B;
}
async function subReply(who, b, via){
  const B = await ownBid(who, b.id), text = s(b.text).slice(0, MAX_TEXT);
  if (!text) throw fail(400, 'Type your answer.');
  const p = who.profile || {}, note = { id: rid('bn_'), at: now(), from: 'sub', by: low(p.email || who.email), byName: s(p.name), text: text, via: via };
  const up = await update(B, function(d){ d.comments = arr(d.comments).concat([note]).slice(-MAX_NOTES); d.notesSubSeenAt = note.at; }, low(who.email));
  await readNotice(p.id, B.jobId);
  const job = await jobOf(B.jobId); let told = {};
  try { told = await tellStaff(B, job, note, { userId: s(p.id), company: s(p.company), name: s(p.name) }); } catch (e) {}
  return { ok: true, told: !!told.told, comments: subView(up.d.comments) };
}
async function readNotice(userId, jobId){
  const id = ('bidnote__' + s(jobId) + '__' + s(userId)).replace(/[^A-Za-z0-9_.:-]+/g, '-').slice(0, 180);
  try { const r = await H().getRow('duenotes', id); if (r && r.data && !r.data.readAt) await H().upsertRows([H().rowFor('duenotes', Object.assign({}, r.data, { readAt: now() }))], 'reader'); } catch (e) {}
}
async function subSeen(who, b){
  const B = await ownBid(who, b.id), at = now();
  if (unreadSub(B.d)) await update(B, function(d){ d.notesSubSeenAt = at; }, low(who.email));
  await readNotice(who.profile.id, B.jobId);
  return { ok: true };
}

/* ── the sub's bids load (subportal loadKey 'bids'): their notes as the sub sees them + their own e-mailed bids (not one they updated
   on the site since — that one is their bid now; the e-mailed one stays with GrayCo as history) ── */
async function forSub(who, sc, mine){
  const me = s(who.profile && who.profile.id);
  mine.forEach(function(b){ if (b && b.comments) { b.comments = subView(b.comments); } NOTE_KEYS.slice(1).forEach(function(k){ if (k !== 'revisions' && k !== 'revisesEmail') delete b[k]; }); });
  if (!me || who.isSupplier) return mine;
  let items = []; try { items = emMineFilter((await emItems()).filter(function(x){ return s(x.jobId) && sc.jobs[s(x.jobId)]; }), await subUsers(), me); } catch (e) { items = []; }
  const revised = {}; mine.forEach(function(b){ if (b && b.revisesEmail) revised[s(b.revisesEmail)] = 1; });
  const have = {}; mine.forEach(function(b){ if (b && b.jobId && !b.coworker) have[s(b.jobId)] = 1; });   /* patch SUBCO: a coworker's bid never hides this person's own e-mailed bid */
  items = items.filter(function(x){ return !revised['em_' + s(x.id)] && !have[s(x.jobId)]; });
  if (!items.length) return mine;
  let recs = []; try { recs = await H().embRecords(items); } catch (e) { recs = []; }
  return mine.concat(recs.map(function(r){
    const x = items.find(function(y){ return 'em_' + s(y.id) === r.id; }) || {};
    const v = require('./bidparts.js').subView(Object.assign({}, r), 'bids');
    delete v.fwdBy; delete v.match; delete v.crmSubId; delete v.acceptedBy; delete v.rejectedBy;
    v.userId = me; v.notes = 'E-mailed to bids@'; v.comments = subView(x.comments); v.emailed = true;
    return v;
  }));
}
/* subScope: a job one of their e-mailed bids is on is theirs to see (like a job they bid on) */
async function emailJobsOf(who){
  if (!who || !who.profile || who.isSupplier) return [];
  const items = (await emItems()).filter(function(x){ return s(x.jobId); }); if (!items.length) return [];
  return emMineFilter(items, await subUsers(), s(who.profile.id)).map(function(x){ return s(x.jobId); });
}
/* the sub's bid save: an e-mailed bid they update on the site → a new bid-site bid (revisesEmail), the e-mailed one kept as it came */
async function emRevise(who, upsert){
  const out = [];
  let mineEm = null;
  for (const x of upsert) {
    if (x && x._bnRev !== undefined) delete x._bnRev;
    if (!/^em_/.test(s(x && x.id))) { out.push(x); continue; }
    if (mineEm === null) { try { mineEm = emMineFilter(await emItems(), await subUsers(), s(who.profile && who.profile.id)); } catch (e) { mineEm = []; } }
    const kid = s(x.id).slice(3), it = mineEm.find(function(y){ return s(y.id) === kid; });
    if (!it) continue;
    out.push(Object.assign({}, x, { id: ('b_rv_' + kid).slice(0, 120), jobId: s(it.jobId), _bnRev: 'em_' + kid, docs: arr(x.docs).filter(function(f){ return f && !f.fromEmail; }) }));   /* the e-mail's own files stay on the e-mailed bid */
  }
  return out;
}
/* the sub's bid save (prev → b): what it was before is kept (history), and an e-mailed bid's update says which one it replaces */
const REV_FIELDS = ['amount', 'scope', 'notes', 'inclusions', 'exclusions', 'lines', 'trade', 'alternates'];   /* patch BIDALTS: + alternates */
function revise(prev, b, x){
  if (x && s(x._bnRev)) { b.revisesEmail = s(x._bnRev); if (!prev) b.revisedAt = now(); }
  if (!prev) return b;
  const docsSig = function(d){ return JSON.stringify(arr(d && d.docs).map(function(f){ return s(f && (f.name || f.fileName)) + '|' + s(f && (f.fileRef || f.ref)); })); };
  const changed = REV_FIELDS.some(function(k){ return JSON.stringify(prev[k] == null ? null : prev[k]) !== JSON.stringify(b[k] == null ? null : b[k]); }) || docsSig(prev) !== docsSig(b);
  if (!changed) return b;
  const snap = { at: s(prev.updatedAt || prev.submittedAt), replacedAt: now(), docs: arr(prev.docs).map(function(f){ return s(f && (f.name || f.fileName)); }) };
  REV_FIELDS.forEach(function(k){ if (prev[k] !== undefined) snap[k] = JSON.parse(JSON.stringify(prev[k])); });
  b.revisions = arr(prev.revisions).concat([snap]).slice(-30);
  return b;
}
/* the sub portal (portal-access.js p-bidjobs): each job's thread on their bid, and the e-mailed bid shown as theirs */
async function portalMine(who, sc, mine){
  let list = []; try { list = await myBidsAll(who); } catch (e) { list = []; }
  const th = {}, amt = {};
  const ems = list.filter(function(b){ return b.kind === 'email' && sc.jobs[b.jobId] && !mine[b.jobId]; });
  if (ems.length) { try { (await H().embRecords(ems.map(function(b){ return b.d; }))).forEach(function(r){ amt[s(r.id)] = r.amount; }); } catch (e) {} }
  list.forEach(function(b){ if (!sc.jobs[b.jobId]) return; if (b.kind === 'email' && !mine[b.jobId]) mine[b.jobId] = Object.assign({ id: b.key, jobId: b.jobId, amount: amt[b.key] != null ? amt[b.key] : (b.d.amount != null ? b.d.amount : null), notes: 'E-mailed to bids@', docs: arr(b.d.files).map(function(f){ return { name: s(f && f.name) }; }), submittedAt: s(b.d.at), emailed: true });
    if (arr(b.d.comments).length) th[b.jobId] = { bidId: b.key, comments: subView(b.d.comments), unread: unreadSub(b.d) }; });
  return th;
}

/* ── an e-mail reply to bids@ with "[Bid #<token>]" in the subject → the sub's answer on that bid (bid-inbox.js) ── */
const TOKEN_RE = /\[\s*Bid\s*#\s*([PE][0-9A-F]{7})\s*\]/i;
function mailToken(subject){ const m = TOKEN_RE.exec(s(subject)); return m ? m[1].toUpperCase() : ''; }
function stripQuoted(t){
  let x = s(t).replace(/\r\n?/g, '\n');
  const cut = [/\n\s*On [^\n]{4,200} wrote:\s*\n/i, /\n\s*-{2,}\s*Original Message\s*-{2,}/i, /\n\s*_{8,}\s*\n/, /\n\s*From:\s[^\n]+\n\s*(Sent|Date):/i, /\n\s*El [^\n]{4,200} escribió:\s*\n/i];
  cut.forEach(function(re){ const m = re.exec('\n' + x); if (m) x = ('\n' + x).slice(0, m.index).trim(); });
  return x.split('\n').filter(function(l){ return !/^\s*>/.test(l); }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
async function fromMail(mail){
  const tok = mailToken(mail && mail.subject); if (!tok) return null;
  const from = low(mail.from && mail.from.email), want = tok.slice(1);
  let B = null;
  if (tok[0] === 'E') { const x = (await emItems()).find(function(y){ return s(y.bnToken).toUpperCase() === want; }); if (x) B = { kind: 'email', id: s(x.id), key: 'em_' + s(x.id), d: x, jobId: s(x.jobId) }; }
  else { const r = (await H().listRows([H().eq('collection', 'bids')]).catch(function(){ return []; })).find(function(y){ return y.data && s(y.data.bnToken).toUpperCase() === want; }); if (r) B = { kind: 'portal', id: s(r.data.id), key: s(r.data.id), d: r.data, jobId: s(r.data.jobId) }; }
  if (!B) return null;
  const users = await subUsers(), sub = await subOf(B, users);
  const okFrom = [sub.email, low(B.d.sub && B.d.sub.email), low(B.d.userEmail), low(B.d.contactEmail)].filter(Boolean);
  if (!from || okFrom.indexOf(from) < 0) return null;   /* only the sub of that bid answers on it */
  const text = (stripQuoted(mail.text) || '(no text)').slice(0, MAX_TEXT) + (arr(mail.files).length ? '\n📎 ' + arr(mail.files).map(function(f){ return s(f && f.name); }).join(', ') + ' (in the e-mail to bids@)' : '');
  const nid = 'bn_m' + crypto.createHash('sha256').update(s(mail.messageId || mail.id || (from + mail.subject + mail.date))).digest('hex').slice(0, 16);
  if (arr(B.d.comments).some(function(n){ return s(n.id) === nid; })) return { ok: true, already: true, bidId: B.key };
  const note = { id: nid, at: now(), from: 'sub', by: from, byName: s(mail.from && mail.from.name), text: text, via: 'email' };
  await update(B, function(d){ if (arr(d.comments).some(function(n){ return s(n.id) === nid; })) return false; d.comments = arr(d.comments).concat([note]).slice(-MAX_NOTES); }, 'bids@');
  if (sub.userId) await readNotice(sub.userId, B.jobId);
  let told = {}; try { told = await tellStaff(B, await jobOf(B.jobId), note, sub); } catch (e) {}
  return { ok: true, bidNote: true, bidId: B.key, told: !!told.told };
}

module.exports = { CHIPS, CHIPS_ES, NOTE_KEYS, act, forSub, emailJobsOf, emRevise, revise, portalMine, subReply, fromMail, mailToken, stripQuoted, staffView, subView, unreadStaff, linkOf, DEDUPE_MS };
