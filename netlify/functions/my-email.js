// netlify/functions/my-email.js — patch MYEMAIL: "My email" (owner: "Still do want employees to be able to have their email in the CRM").
// Every active employee with a GrayCo mailbox reads and answers HIS OWN mail in the CRM. The mailbox is the sign-in's own address, worked out
// here on every call: no parameter can name another one, and no role sees somebody else's mail here (the admins' page is mail-all.js).
//   GET  ?op=list[&q=]          → the newest mail, "waiting for your answer", may he send from here
//   GET  ?op=get&id=            → one mail with its text and the names of its files, live from Gmail, never stored
//   GET  ?op=file&id=&n=        → one of its files
//   POST ?op=refresh            → look in the mailbox now (the same look as the 15-minute one)
//   POST ?op=link {id, pid}     → this mail belongs to that job        POST ?op=done {id} → no answer needed
//   POST ?op=save {id, n, pid}  → put a file on the job (the one rule: _lib/mailfile.js; an invoice goes to Accounting)
//   POST ?op=send {key, to, cc, subject, text, replyTo} → sent from his own Gmail, once per key, only when he presses Send
// Whose permission: first the person's OWN "Connect Google" (_lib/gperson.js: opens his mailbox only), else the one company permission
// (docs/EMAIL-ALL.md, optional). Neither: the page shows one Connect button. A personal address is never read.
'use strict';
require('./_lib/pause').install();
const G = require('./_lib/gmail.js'), X = require('./_lib/mailidx.js'), SA = require('./_lib/apprsend.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const _t = { now: () => Date.now() };
const iso = () => new Date(_t.now()).toISOString();
const NOT_YET = 'Your office hasn’t connected GrayCo e-mail yet.', WHY = { ask: 'Connect Google to read and answer your GrayCo mail here. Only you see it.', missing: 'Google is connected. One more OK is needed for your e-mail.', reconnect: 'The Google sign-in ended. Connect again.', busy: 'Google did not answer. Try again in a minute.', off: 'An admin has to turn on Gmail in the Google project (Marketing, Connect, First time only).' }, NOT_MINE = 'That e-mail is not in your mailbox.';
const MAX_TO = 15, FILE_CAP = 4 * 1024 * 1024, LIST = 400;
function err(code, msg, more){ return Object.assign(new Error(msg), { http: code, more: more || {} }); }
const gmailUrl = (box, thread) => 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(box) + (thread ? '#all/' + encodeURIComponent(thread) : '');

/* ── who: the sign-in, an active employee on BOTH lists; his mailbox is his sign-in address when that is a GrayCo one ── */
async function person(event){
  const who = await require('./bid-inbox.js')._test.staffAuth(event); if (!who.ok) throw err(who.code || 401, who.error);
  let users = null; try { users = arr((await require('./portal.js')._core.kvRead(['users'])).users); } catch (e) { users = null; }
  if (!users || !users.length) throw err(503, 'The people list could not be read just now. Try again.');
  const mine = users.filter(u => u && low(u.email) === low(who.email)), act = mine.filter(u => require('./_lib/people.js').isActive(u));
  if (mine.length && !act.length) throw err(403, 'This sign-in is not active.');
  const box = SA.inDomain(who.email) ? low(who.email) : '';
  return { who, user: act[0] || null, box, name: s(who.name) || s(act[0] && act[0].name) };
}

/* ── waiting for your answer ── */
const NOTICE = /^(no[-_.]?reply|do[-_.]?not[-_.]?reply|donotreply|notifications?|notify|alerts?|news|newsletters?|marketing|promo(tions)?|deals|offers|updates?|announcements?|mailer(-daemon)?|postmaster|bounces?|automated|auto|system|calendar-notification)([-_.+][^@]*)?@/i;
const NOTICE_SUBJ = /^\s*(automatic reply|auto(matic)?[- ]?reply|out of (the )?office|undeliverable|delivery status|accepted:|declined:|tentative:|invitation:|canceled event)/i;
function dayOf(ms){ return new Date(ms).toLocaleDateString('en-US', { timeZone: 'America/Chicago', weekday: 'short' }); }
function hourOf(ms){ return parseInt(new Date(ms).toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }), 10) || 0; }
const weekend = ms => /^S/.test(dayOf(ms));
/* more than one workday ago: Friday 3 PM → Monday 3 PM; mail from the weekend counts from Monday 8 AM */
function overWorkday(at, now){
  let t = at; if (weekend(t)) { while (weekend(t)) t += 3600e3; t += Math.max(0, 8 - hourOf(t)) * 3600e3; }
  t += 864e5; while (weekend(t)) t += 864e5;
  return now > t;
}
function waiting(rows, box, done, now){
  const last = {}; rows.forEach(r => { const k = r.thread || r.id; if (!last[k] || s(r.at) > s(last[k].at)) last[k] = r; });
  return Object.keys(last).map(k => last[k]).filter(r => {
    const at = Date.parse(r.at);
    return r.dir === 'in' && r.from && !SA.inDomain(r.from) && !/@in\.grayco-cs\.com$/i.test(r.from) && !r.bulk && !NOTICE.test(r.from) && !NOTICE_SUBJ.test(r.subject)
      && !(arr(r.cc).indexOf(box) >= 0 && arr(r.to).indexOf(box) < 0) && now - at < 30 * 864e5 && overWorkday(at, now) && !(s(done[r.thread || r.id]) >= s(r.at));
  }).sort((a, b) => s(a.at).localeCompare(s(b.at))).slice(0, 50).map(r => r.id);
}

/* ── the rows of his own mailbox ── */
const myKey = box => 'gc_my_email__' + box;
const OUT = /^(SPAM|TRASH|DRAFT)$/;
async function live(box, o){ const l = await G.listIds(box, o); return (await G.pool(l.ids, 5, id => G.meta(box, id))).filter(r => r && r.id); }
async function rowsOf(box){ if (G.ownToken(box)) return live(box, { q: 'newer_than:30d', max: 60 }); const r = arr(await X.get(X.boxKey(box))); if (r.length) return r; return live(box, { q: 'newer_than:30d', max: 40 }); }   /* not in the 15-minute look (a hidden mailbox): straight from Gmail, nothing kept */
async function dress(rows){
  const links = (await X.get(X.LINKS_KEY)) || {}, by = {};
  rows = rows.filter(r => !arr(r.labels).some(l => OUT.test(l))).map(r => ({ id: r.id, mid: r.mid, thread: r.thread, at: r.at, from: r.from, fromName: r.fromName, to: r.to, cc: r.cc, subject: r.subject, snippet: r.snippet, att: !!r.att, dir: r.dir, bulk: r.bulk ? true : undefined, unread: arr(r.labels).indexOf('UNREAD') >= 0 || undefined, pid: s(links[r.mid ? 'm:' + low(r.mid) : 'i:' + r.id]) || s(r.pid) }));
  rows.forEach(r => { if (r.pid && r.thread && !by[r.thread]) by[r.thread] = r.pid; });   /* the same conversation is the same job */
  rows.forEach(r => { if (!r.pid && by[r.thread]) r.pid = by[r.thread]; });
  return rows.sort((a, b) => s(b.at).localeCompare(s(a.at)));
}
async function canSend(box){ if (!SA.on()) return false; try { return (await SA.token(box)).ok === true; } catch (e) { return false; } }

/* ── one mail, always asked of HIS mailbox: somebody else's id is simply not there ── */
const ID = /^[A-Za-z0-9_-]{1,64}$/;
async function message(box, id){
  if (!ID.test(s(id))) throw err(404, NOT_MINE);
  try { return await G.api(box, '/messages/' + encodeURIComponent(s(id)), { format: 'full' }); } catch (e) { if (e && (e.status === 404 || e.status === 400)) throw err(404, NOT_MINE); throw e; }
}
function hdr(m, name){ const h = arr(m.payload && m.payload.headers).find(x => low(x.name) === name); return h ? s(h.value) : ''; }
function fileParts(m){ const out = []; (function walk(p){ if (!p) return; if (s(p.filename)) out.push(p); arr(p.parts).forEach(walk); })(m.payload); return out; }
async function fileOf(box, m, n){
  const p = fileParts(m)[parseInt(n, 10)]; if (!p) throw err(404, 'That file is not in this e-mail.');
  const size = (p.body && p.body.size) || 0; if (size > 25 * 1024 * 1024) throw err(413, 'This file is over 25 MB. Open it in Gmail.');
  const data = p.body && p.body.data ? p.body.data : p.body && p.body.attachmentId ? (await G.api(box, '/messages/' + encodeURIComponent(m.id) + '/attachments/' + encodeURIComponent(p.body.attachmentId))).data : '';
  const bytes = G._t.fromB64u(data); if (!bytes.length) throw err(502, 'The file could not be fetched. Try again, or open it in Gmail.');
  return { name: s(p.filename), type: low(p.mimeType), size: bytes.length, bytes };
}
function replies(m, row, box){
  const uniq = l => l.filter((e, i) => e && e !== box && l.indexOf(e) === i), back = SA.addrs(hdr(m, 'reply-to'));
  const to = row.dir === 'out' ? uniq(row.to) : uniq(back.length ? back : [row.from]), first = to.length ? to : [row.from].filter(Boolean);
  const all = uniq((row.dir === 'out' ? row.cc : row.to.concat(row.cc)).filter(e => first.indexOf(e) < 0));
  return { reply: { to: first, cc: [] }, replyAll: { to: first, cc: all } };
}

/* ── which jobs he may put mail on: PMs, APMs, the office, estimating and insurance any live job; everybody else the jobs he is on ── */
function mayJob(p, me){
  const w = me.who, u = me.user || {}, role = [u.role, u.profile, u.title, w.role].map(s).join(' ');
  if (w.admin || w.office || w.exec || require('./_lib/nomoney.js').postAll(u.role) || /estimat|insurance|mitigation|office|account|admin|owner/i.test(role)) return true;
  const em = low(w.email), nm = low(me.name), on = v => { if (Array.isArray(v)) return v.some(on); if (v && typeof v === 'object') return Object.keys(v).some(k => on(v[k])); const t = low(v); return !!t && (t === em || (!!nm && t === nm)); };
  return Object.keys(p || {}).some(k => /^(pm|apm|super|foreman|crew|team|assign|staff|tech|lead|estimator|projectmanager|superintendent)/i.test(k) && on(p[k]));
}
async function jobFor(me, pid){
  const j = await require('./_lib/mailfile.js').jobNow(pid); if (!j.ok) throw err(409, j.why);
  if (!mayJob(j.job, me)) throw err(403, 'That is not one of your jobs. Ask its PM or the office.');
  return j.job;
}

/* ── Send ── */
async function send(me, b){
  const box = me.box, key = s(b.key), text = String(b.text == null ? '' : b.text).replace(/\r\n/g, '\n').trim();
  const to = SA.addrs(b.to), cc = SA.addrs(b.cc).filter(e => to.indexOf(e) < 0);
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(key)) throw err(400, 'Close this window and open it again.');
  if (!to.length) throw err(400, 'Who is it for? Check the e-mail address.');
  if (to.length + cc.length > MAX_TO) throw err(400, 'That is more than ' + MAX_TO + ' people. Use Gmail for a long list.');
  if (!text) throw err(400, 'Write your message first.');
  if (text.length > 50000) throw err(400, 'The message is too long.');
  let m = null, row = null; if (s(b.replyTo)) { m = await message(box, b.replyTo); row = G.rowOf(box, m); }
  if (!(await canSend(box))) return { code: 409, ok: false, gmail: gmailUrl(box, row && row.thread), error: 'The CRM may not send from your mailbox yet. Use “Open in Gmail”.' };
  /* once per key: the claim is written before anything leaves */
  let was = null; await X.cas(myKey(box), v => { v = v || {}; const o = v.sent || {}; was = o[key] || null; if (was) return undefined; const n = Object.assign({}, o, { [key]: { st: 'going', at: iso() } }); const k = Object.keys(n).sort((x, y) => s(n[x].at).localeCompare(s(n[y].at))); while (k.length > 200) delete n[k.shift()]; v.sent = n; return v; });
  if (was) return was.st === 'sent' ? { code: 200, ok: true, sent: true, already: true } : unsure(box, row);
  const mark = st => X.cas(myKey(box), v => { v = v || {}; v.sent = v.sent || {}; if (st) v.sent[key] = { st, at: iso() }; else delete v.sent[key]; if (st === 'sent' && row) { v.done = v.done || {}; v.done[row.thread || row.id] = iso(); } return v; });
  const headers = {}; let words = text;
  if (row) {
    const refs = (hdr(m, 'references') + ' ' + row.mid).trim().split(/\s+/).filter(x => /^<[^<>\s]+>$/.test(x)).slice(-20); if (refs.length) { headers['In-Reply-To'] = refs[refs.length - 1]; headers.References = refs.join(' '); }
    const B = G.bodyOf(m), old = (B.text || SA.textOf(B.html)).slice(0, 12000); if (old) words += '\n\nOn ' + new Date(row.at).toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' }) + ', ' + (row.fromName || row.from) + ' wrote:\n' + old.split('\n').map(l => '> ' + l).join('\n');
  }
  const ctx = { own: true, sender: { name: me.name || box.split('@')[0], email: box }, threadId: row ? row.thread : '' }, CQ = require('./_lib/custquiet.js');
  let r = null, body = {};
  try {
    r = await CQ.byPerson(() => CQ.run('manual', () => SA.withSender(ctx, () => globalThis.fetch('https://api.resend.com/emails', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: box, to, cc: cc.length ? cc : undefined, subject: s(b.subject).slice(0, 250) || '(no subject)', text: words, headers }) }))));
    body = await r.json().catch(() => ({}));
  } catch (e) { r = null; }
  const R = ctx.result;
  if (R && R.via === 'gmail' && R.ok) { try { await mark('sent'); } catch (e) {} return { code: 200, ok: true, sent: true, at: R.at, thread: R.thread }; }
  if (R && R.via === 'gmail' && (!R.status || R.status >= 500)) return unsure(box, row);   /* no clear answer: the claim stays, it is never sent a second time by itself */
  if (!R && !r) return unsure(box, row);
  if (!R && r && r.headers.get('x-gc-held')) { await mark('sent'); return { code: 200, ok: true, sent: false, held: true, say: 'The same message was going to many people, so this one waits on ✅ Approvals.' }; }
  await mark('');
  if (R) return { code: 409, ok: false, gmail: gmailUrl(box, row && row.thread), error: 'Not sent: Gmail did not take it. Use “Open in Gmail”.' };
  return { code: 409, ok: false, error: 'Not sent: ' + (s(body.why || body.error || body.skipped).replace(/^not sent:?\s*/i, '').slice(0, 200) || 'a safety rule stopped it') + '.' };
}
function unsure(box, row){ return { code: 409, ok: false, unsure: true, gmail: gmailUrl(box, row && row.thread), error: 'Google did not answer. Look in your Sent mail in Gmail before you send it again.' }; }

const J = (code, body, C) => ({ statusCode: code, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, C || {}), body: JSON.stringify(body) });
function cors(event){
  const ok = (s(process.env.SITE_ORIGIN) || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const h = (event && event.headers) || {}, k = Object.keys(h).find(x => x.toLowerCase() === 'origin'), o = s(k ? h[k] : '').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': ok.indexOf(o) > -1 ? o : ok[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
const POSTS = { refresh: 1, link: 1, done: 1, save: 1, send: 1 };
async function run(me, op, q, b){
  const box = me.box;
  if (!box) return { ok: true, mailbox: '', rows: [], waiting: [], why: 'Your sign-in is not a GrayCo mailbox. A personal mailbox is never read here.' };
  const GP = require('./_lib/gperson.js'), own = await GP.tokenFor({ email: me.who.email, name: me.who.name }, 'mail').catch(() => ({ ok: false, why: 'busy' }));
  if (own.ok && own.email === box) return G.withOwn(box, own.token, () => work(me, op, q, b).catch(e => { const t = s(e && e.message), off = /has not been used|is disabled/i.test(t); if (!e || (e.status !== 401 && e.status !== 403) || /rate|quota/i.test(t)) throw e; return Object.assign({ ok: true, configured: false, mailbox: box, rows: [], waiting: [] }, off ? { why: WHY.off } : { why: WHY.reconnect, connect: true }); }));
  if (G.configured()) return work(me, op, q, b);
  if (own.why === 'busy') throw err(503, WHY.busy);
  const can = await GP.configured();
  return { ok: true, configured: false, mailbox: box, rows: [], waiting: [], why: can ? WHY[own.why] || WHY.ask : NOT_YET, connect: can || undefined, admin: !can && me.who.admin ? true : undefined };
}
async function work(me, op, q, b){
  const box = me.box, all = G.configured() && !G.ownToken(box);
  if (op === 'refresh' && all) { const A = require('./mail-all.js'); if ((await A.mailboxes()).indexOf(box) >= 0) await A.syncOne(box); }
  if (op === 'list' || op === 'refresh') {
    let rows = await rowsOf(box); const st = (await X.get(myKey(box))) || {}, words = s(q.q);
    if (words) { const hit = X.filter(rows, { q: words }), have = {}; hit.forEach(r => { have[r.id] = 1; }); rows = hit.concat((await live(box, { q: words, max: 25 })).filter(r => !have[r.id])); }   /* + Gmail's own search, which also looks inside the mails */
    rows = await dress(rows);
    return { ok: true, configured: true, mailbox: box, canSend: await canSend(box), gmail: gmailUrl(box), q: words || undefined, waiting: words ? [] : waiting(rows, box, st.done || {}, _t.now()), rows: rows.slice(0, LIST) };
  }
  if (op === 'send') return send(me, b);
  const m = await message(box, op === 'get' || op === 'file' ? q.id : b.id), row = G.rowOf(box, m);
  if (op === 'get') { const B = G.bodyOf(m); return Object.assign({ ok: true, row: (await dress([row]))[0] || row, body: B, gmail: gmailUrl(box, row.thread), canSend: await canSend(box) }, replies(m, row, box)); }
  if (op === 'file') { const f = await fileOf(box, m, q.n); if (f.size > FILE_CAP) throw err(413, 'This file is too big to open here. Open it in Gmail, or save it to the job.', { gmail: gmailUrl(box, row.thread) }); return { ok: true, name: f.name, type: f.type, size: f.size, data: f.bytes.toString('base64') }; }
  if (op === 'done') { await X.cas(myKey(box), v => { v = v || {}; v.done = v.done || {}; v.done[row.thread || row.id] = iso(); const k = Object.keys(v.done).sort((x, y) => s(v.done[x]).localeCompare(s(v.done[y]))); while (k.length > 500) delete v.done[k.shift()]; return v; }); return { ok: true }; }
  if (op === 'link') { const p = await jobFor(me, b.pid); await X.cas(X.LINKS_KEY, v => { v = v || {}; v[row.mid ? 'm:' + low(row.mid) : 'i:' + row.id] = s(p.id); return v; }); return { ok: true, pid: s(p.id) }; }
  if (op === 'save') {
    const p = await jobFor(me, b.pid), f = await fileOf(box, m, b.n), MF = require('./_lib/mailfile.js'), o = { mailbox: box, msgId: row.id, mid: row.mid, pid: s(p.id), by: low(me.who.email), from: row.from, to: row.to, subject: row.subject, at: row.at, dir: row.dir };
    const r = await MF.fileToJob(Object.assign({ file: f }, o));
    if (r.money) { const own = !!G.ownToken(box), B = own ? G.bodyOf(m) : null;   /* his own connection: nobody else can open this mail later, so the file goes along now */
      const t = await MF.toMoney(Object.assign({ kind: r.kind }, o, own ? { file: f, only: fileParts(m).length === 1, mail: { from: { email: row.from, name: row.fromName }, to: SA.addrs(hdr(m, 'to')).map(e => ({ email: e, name: '' })), cc: SA.addrs(hdr(m, 'cc')).map(e => ({ email: e, name: '' })), subject: row.subject, date: row.at, text: B.text || SA.textOf(B.html) } } : {}));
      if (t.ok && own) { try { await require('./bid-inbox.js')._lib.handOffJson({ type: 'money.pull' }); } catch (e) {} }   /* read now; else the 15-minute run (mail-all.js) */
      return t.ok ? { ok: true, money: true, say: MF.LABEL[r.kind] + ' sent to Accounting. Money papers are filed there, not in the job files.' } : { ok: false, error: t.why }; }
    return r.ok ? r : { ok: false, error: r.why };
  }
  throw err(400, 'Bad request.');
}
exports.handler = async function(event){
  event = event || {}; const C = cors(event), m = s(event.httpMethod).toUpperCase(), q = event.queryStringParameters || {}, op = s(q.op) || 'list';
  if (m === 'OPTIONS') return J(200, {}, C);
  try {
    if (!!POSTS[op] !== (m === 'POST')) throw err(405, 'Bad request.');
    const me = await person(event); let b = {}; if (m === 'POST') { try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { throw err(400, 'Not JSON.'); } }
    const r = await run(me, op, q, b), code = r.code || 200; delete r.code; return J(code, r, C);
  } catch (e) {
    if (e && e.http) return J(e.http, Object.assign({ ok: false, error: e.message }, e.more), C);
    if (e && e.code === 'denied') return J(502, { ok: false, error: 'Google does not open your mailbox for the CRM yet. Tell the office.' }, C);
    return J(503, { ok: false, error: 'Your e-mail could not be loaded just now. Try again.' }, C);
  }
};
exports.handler = require('./_lib/mailguard.js').seen(exports.handler);   /* patch PERSONWALL: a signed-in staff member's own click is not an automatic message */
exports._t = Object.assign(_t, { overWorkday, waiting, mayJob });
