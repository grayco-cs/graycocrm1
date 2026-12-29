/* ============================================================================
   GrayCo — the button in a staff e-mail opens the thing itself.   netlify/functions/_lib/mailopen.js   (patch MAILOPEN)
   Owner (12/28, from his phone): "This should open into it directly not a sign in page".

   A staff e-mail about one bid question, one sub message, one bid or one material quote carries a personal link to a small page of our own
   (netlify/functions/mail-open.js): read it, answer it, done.
     · one link = one person + one item, 14 days, signed by the server; it opens nothing else and is not a sign-in
     · at every use the person is looked up again: still on the staff list, still working here, still somebody who answers that job (by role:
       the same rule as the CRM, bid-hub.js canAnswer)
     · opening changes nothing; only the page's own button does, and it saves the way the CRM saves (bid-hub.js answer / subReply)
     · amounts show only for the roles the CRM shows them to (bid-hub.js mayTakeoffs)
   What the CRM keeps of these e-mails (Sent by the CRM, a reply that quotes one) has the normal address instead: plain().
   url() = '' when the server has no secret: the e-mail then keeps its usual button.
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function SP(){ return require('../subportal.js'); }
function H(){ return SP()._hub; }
function HUB(){ return require('../bid-hub.js')._mail; }
function MG(){ return require('./mailguard.js'); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const DAYS = 14, KINDS = ['q', 'm', 'b', 'k'], MAX_TEXT = 8000, BOX = 'office@grayco-cs.com';

/* ── the link ── */
function secret(){ const own = s(process.env.BID_INTENT_SECRET); if (own) return own; const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return k ? 'mo|' + k : ''; }
function b64u(buf){ return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function mac(what, v){ return b64u(crypto.createHmac('sha256', secret()).update('mailopen-' + what + '|' + v).digest()); }
function hash(v){ return crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 24); }
function refOf(email){ return mac('person', low(email)).slice(0, 27); }
function same(a, b){ const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function origin(){ const v = s(process.env.BIDS_URL).replace(/\/$/, ''); return /^https:\/\//.test(v) ? v : 'https://bids.grayco-cs.com'; }
function token(kind, id, email, job){
  if (!secret() || KINDS.indexOf(kind) < 0 || !s(id) || !low(email)) return '';
  const body = b64u(JSON.stringify({ k: kind, i: s(id), j: s(job) || undefined, p: refOf(email), x: Date.now() + DAYS * 864e5 }));
  return body + '.' + mac('link', body);
}
function url(kind, id, email, job){ const t = token(kind, id, email, job); return t ? origin() + '/.netlify/functions/mail-open?t=' + t : ''; }
function open(tok){   /* what a link of ours says, whatever its date; anything else = null */
  const t = s(tok); if (!secret() || t.length > 900 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(t)) return null;
  const k = t.indexOf('.'), body = t.slice(0, k); if (!same(t.slice(k + 1), mac('link', body))) return null;
  let o = null; try { o = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch (e) { return null; }
  return o && KINDS.indexOf(o.k) >= 0 && s(o.i) && s(o.p) ? { kind: o.k, id: s(o.i), job: s(o.j), person: s(o.p), till: Number(o.x) || 0, key: hash(t) } : null;
}
function read(tok){ const o = open(tok); return o && o.till > Date.now() ? o : null; }
function crmJob(jobId, tab){ return H().crmUrl() + '?bidjob=' + encodeURIComponent(s(jobId)) + '&bidtab=' + encodeURIComponent(s(tab)); }
/* where the same thing is in the CRM (a normal address: the person signs in there) */
function inCrm(o){ return !o || !o.job ? H().crmUrl() : crmJob(o.job, { q: 'qa', m: 'msg', b: 'bids', k: 'details' }[o.kind]) + (o.kind === 'q' ? '&bidq=' + encodeURIComponent(o.id) : ''); }
function landing(tok){ return inCrm(open(tok)); }
/* an e-mail the CRM keeps or shows to others: the personal address becomes the normal CRM address of the same thing */
function plain(v){
  const t = v == null ? '' : String(v); if (t.indexOf('mail-open') < 0) return t; const tag = /<[a-z]/i.test(t);
  return t.replace(/https?(?::|%3A)[^\s"'<>]*?mail-open[^\s"'<>]*/gi, function(x){ const m = /t(?:=3D|%3D|=)([A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43})/i.exec(x), u = inCrm(m && open(m[1])); return tag ? esc(u) : u; });
}

/* ── the person behind the link, as of right now ── */
/* the sign-in address of the one staff member whose e-mail lands in this mailbox (the Email Center's aliases); '' = nobody, or more than one: no personal link */
async function readerOf(mailbox){
  const e = low(mailbox); if (e === BOX || e === low(process.env.SUBPORTAL_NOTIFY)) return e;
  const r = await require('../bid-inbox.js')._lib.sb('gc_staff?select=email,active'); if (!r.ok) return e;   /* not readable just now: the page looks again when it is opened */
  const on = arr(await r.json()).filter(function(x){ return x.active !== false; }).map(function(x){ return low(x.email); }); if (on.indexOf(e) > -1) return e;
  const B = require('./bidnotify.js'), bk = B.book(await require('./route.js')._D.center()), hit = on.filter(function(a){ return B.canon(a, bk) === e; });
  return hit.length === 1 ? hit[0] : '';
}
async function personOf(ref){
  const L = require('../bid-inbox.js')._lib;
  try { SP()._bidnocust.fresh(); } catch (e) {}
  const r = await L.sb('gc_staff?select=email,active'); if (!r.ok) throw new Error('staff list ' + r.status);
  const rows = arr(await r.json()), crm = arr((await H().kvRead(['users'])).users);
  const hit = rows.map(function(x){ return low(x.email); }).find(function(e){ return e && same(refOf(e), ref); });
  if (hit) {
    const u = crm.filter(function(x){ return low(x.email) === hit; });
    if (u.length && !u.some(require('./people.js').isActive)) return null;
    const who = await HUB().whoOf(hit); if (who.ok && !s(who.name) && u[0]) who.name = s(u[0].name);
    return who.ok ? who : null;
  }
  /* the office's shared mailbox (nobody on the job → the office hears): the office's role, no person's name */
  const box = [BOX, low(process.env.SUBPORTAL_NOTIFY)].find(function(e){ return e && same(refOf(e), ref); });
  return box ? { ok: true, email: box, name: 'GrayCo office', role: 'office', admin: false, exec: false, office: true, canInvite: true, desk: { office: true, sub: true } } : null;
}

/* ── the item: { t, who, d, job, company, money } · { gone } = it was there, for this person · null = Please sign in ── */
async function load(t){
  const col = { q: 'questions', m: 'messages', b: 'bids', k: 'mquotes' }[t.kind], X = H();
  const got = await Promise.all([personOf(t.person), t.kind === 'b' && /^em_/.test(t.id) ? emailBid(t.id) : X.getRow(col, t.id).then(function(r){ return r && r.data; })]);
  const who = got[0], d = got[1]; if (!who) return null;
  if (!d) return t.job && await HUB().canAnswer(who, await HUB().jobRow(t.job)) ? { gone: true, t: t, who: who } : null;
  const job = await HUB().jobRow(d.jobId); if (!job || !(await HUB().canAnswer(who, job))) return null;
  return { t: t, who: who, d: d, job: job, company: s(d.userCompany || d.senderCompany || d.userName || d.senderName) || 'the sub', money: await HUB().mayTakeoffs(who, job) };
}
async function emailBid(key){
  const id = key.replace(/^em_/, ''), x = (await H().embItems()).find(function(y){ return s(y.id) === id; }); if (!x) return null;
  const r = (await H().embRecords([x]))[0]; return r ? Object.assign(r, { comments: x.comments }) : null;
}

/* ── the words ── */
function when(v){ const d = new Date(s(v)); return isNaN(d) ? '' : d.toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function day(v, tm){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); if (!m) return ''; const d = new Date(m[0] + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const h = /^(\d{1,2}):(\d{2})/.exec(s(tm)); return d + (h ? ', ' + ((+h[1] % 12) || 12) + ':' + h[2] + (+h[1] < 12 ? ' AM' : ' PM') : ''); }
function usd(v){ const n = Number(v); return v == null || v === '' || !isFinite(n) ? '' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
function row(k, v){ return v ? '<div class="kv"><dt>' + esc(k) + '</dt><dd>' + v + '</dd></div>' : ''; }
function part(title, v){ return s(v) ? '<h2>' + esc(title) + '</h2><p class="txt">' + esc(v) + '</p>' : ''; }
function files(list){
  const l = arr(list).filter(function(f){ return /^https:\/\//i.test(s(f.dataUrl)); });
  return l.length ? '<ul class="files">' + l.map(function(f){ return '<li><a href="' + esc(f.dataUrl) + '" target="_blank" rel="noopener noreferrer">' + (esc(f.name || f.fileName) || 'Open the file') + '</a></li>'; }).join('') + '</ul>' : '';
}
async function signed(list){ const l = arr(list).map(function(f){ const o = Object.assign({}, f); if (s(o.fileRef)) delete o.dataUrl; return o; }); try { await H().signAll(l); } catch (e) {} return l; }
function head(x, what, name, at){ return '<p class="what">' + esc(what) + '</p><h1>' + (esc(x.job.title) || 'Bid job') + '</h1><p class="who"><b>' + esc(x.company) + '</b>' + (s(name) && s(name) !== x.company ? '<br>' + esc(name) : '') + (at ? '<br>' + esc(when(at)) : '') + '</p>'; }
function dates(x){ const j = x.job; return '<h2>Dates</h2><dl>' + (row('Sub bids due', esc(day(j.bidDueDate, j.bidDueTime))) + row('Questions due', esc(day(j.questionsDue))) + row('Our bid due', esc(day(j.ourDue, j.ourDueTime))) || row('Sub bids due', 'No date set')) + row('Address', esc(j.address)) + '</dl>'; }
/* the words of a bid for somebody who sees no prices: the amounts are left out (measurements stay) */
function noPrice(v){ return s(v).replace(/\$\s*\d[\d,]*(?:\.\d+)?\s*(?:k|m|mm)?\b/gi, '[price]').replace(/\b\d[\d,]*(?:\.\d+)?\s*(?:dollars|usd)\b/gi, '[price]')
  .replace(/\b\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\b(?!\s*(?:sf|sq|lf|lin|linear|sy|cy|cf|ft|feet|gal|lbs?|psi|btu|cfm|sheets?|units?|pcs|pieces|square|cubic|yards?)\b)/gi, '[price]'); }
function crmBtn(href, label, big){ return '<p class="' + (big ? 'big' : 'foot') + '"><a ' + (big ? 'class="btn gold" ' : '') + 'href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a></p>'; }
function box(id, label, value, buttons, hidden){ return '<form id="f" novalidate' + (hidden ? ' hidden' : '') + '><label for="' + id + '">' + esc(label) + '</label><textarea id="' + id + '" rows="5" maxlength="' + MAX_TEXT + '">' + esc(value) + '</textarea>' + buttons + '</form>'; }
function btn(act, label, gold, all){ return '<button type="button" class="btn ' + (gold ? 'gold' : 'line') + '" data-go="' + act + '"' + (all ? ' data-all="1"' : '') + '>' + esc(label) + '</button>'; }
function done(v){ return v ? '<p class="done" role="status">' + esc(v) + '</p>' : ''; }

function stamp(d){ return hash([s(d.answer), s(d.visibility), s(d.noticeStatus), s(d.answeredAt)].join('\u0001')); }
function scopes(x, trades){
  const all = arr(x.job.tradeScopes).filter(function(z){ return s(z.scope) && z.closed !== true; });
  const mine = all.filter(function(z){ const t = low(z.trade); return !t || trades.some(function(m){ return t.indexOf(m) > -1 || m.indexOf(t) > -1; }); });
  const l = (mine.length ? mine : all).slice(0, 8);
  if (!l.length) return part('Scope', s(x.job.scope).slice(0, 4000));
  return '<h2>Scope</h2>' + l.map(function(z){ return (s(z.trade) ? '<h3>' + esc(z.trade) + '</h3>' : '') + '<p class="txt">' + esc(s(z.scope).slice(0, 4000)) + '</p>'; }).join('');
}
/* what really went out when everyone got the answer (subportal.js keeps it when it sends) */
async function toldOf(id){ const r = await H().getRow('mailopen', 'told_' + s(id)).catch(function(){ return null; }); return (r && r.data) || null; }
function toldLine(z){
  if (!z || !(z.n > 0)) return 'Sent to everyone bidding. They see it on the bid site.';
  const got = [z.mail > 0 ? z.mail + ' got an e-mail too.' : '', z.later > 0 ? 'The e-mail to ' + z.later + ' goes out ' + (when(z.laterAt) || 'in the morning') + '.' : ''].filter(Boolean);
  return 'Sent to everyone bidding (' + z.n + '). They see it on the bid site. ' + (got.join(' ') || 'No e-mail went out.');
}
async function viewQuestion(x, say){
  const q = x.d, has = !!s(q.answer), all = q.visibility === 'public', wait = all && s(q.noticeStatus) !== 'sent', may = await HUB().mayApprove(x.who, x.job);
  const ur = await H().getRow('users', s(q.userId)).catch(function(){ return null; }), u = (ur && ur.data) || {};
  const trades = (Array.isArray(u.trades) ? u.trades : []).concat(s(u.tradesSought).split(/[,;]/)).map(low).filter(Boolean);
  const said = say || (!has ? '' : wait ? 'Saved for everyone bidding. The e-mail to them waits for an OK.' : all ? toldLine(await toldOf(q.id)) : 'Sent to ' + x.company + '. They see it on the bid site.');
  const buttons = has && all && !wait ? btn('answer', 'Save the change for everyone', 1, 1) : btn('answer', 'Answer them', 1) + btn('answer', 'Answer everyone bidding', 0, 1);
  return head(x, (q.num ? 'Bid question Q' + q.num : 'Bid question'), q.userName, q.at) + '<p class="ask txt">' + esc(q.body) + '</p>' + files(await signed(q.attachments))
    + (has ? done(said) + '<h2>The answer</h2><p class="txt ans">' + esc(q.answer) + '</p><p class="mut">' + esc([s(q.answeredBy), when(q.answeredAt)].filter(Boolean).join(', ')) + '</p>'
        + (wait && may ? btn('send', 'Send it to everyone bidding', 1) : '') + '<button type="button" class="btn line" data-edit>Change the answer</button>' : '')
    + box('a', has ? 'Your change' : 'Your answer', has ? q.answer : '', buttons + (has ? '' : '<p class="mut hint">“Answer them” goes to ' + esc(x.company) + ' only.</p>'), has)
    + scopes(x, trades) + dates(x) + crmBtn(crmJob(x.job.id, 'qa') + '&bidq=' + encodeURIComponent(s(q.id)), 'Open the CRM');
}
async function repliesTo(x){
  const X = H(), got = await Promise.all([X.listRows([X.eq('collection', 'mailopen'), X.eq('job_id', s(x.job.id))]), X.listRows([X.eq('collection', 'messages'), X.eq('job_id', s(x.job.id))])]);
  const mine = got[0].map(function(r){ return r.data || {}; }).filter(function(r){ return s(r.msgId) === s(x.d.id); });
  got[1].map(function(r){ return r.data || {}; }).forEach(function(m){ if (s(m.replyTo) === s(x.d.id) && m.senderRole === 'admin' && !mine.some(function(r){ return s(r.text) === s(m.body); })) mine.push({ at: m.at, byName: m.senderName, text: m.body }); });
  return mine.sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); });
}
function stampReplies(l){ return hash(l.map(function(r){ return s(r.at) + '\u0001' + s(r.text); }).join('\u0002')); }
async function viewMessage(x){
  const m = x.d, l = await repliesTo(x); x.v = stampReplies(l);
  return head(x, 'Message from a sub', m.senderName, m.at) + '<p class="ask txt">' + esc(m.body) + '</p>' + files(await signed(m.attachments))
    + (l.length ? done('Sent to ' + x.company + '. They see it on the bid site.') + '<h2>GrayCo\'s reply</h2>' + l.map(function(r){ return '<p class="txt ans">' + esc(r.text) + '</p><p class="mut">' + esc([s(r.byName), when(r.at)].filter(Boolean).join(', ')) + '</p>'; }).join('') + '<button type="button" class="btn line" data-edit>Write again</button>' : '')
    + box('a', 'Your reply', '', btn('reply', 'Send the reply', 1), l.length > 0) + dates(x) + crmBtn(crmJob(x.job.id, 'msg') + '&msgpid=' + encodeURIComponent(H().sfPid(x.job)), 'Open the CRM');
}
function table(rows, money){ return rows.length ? '<ul class="lines">' + rows.map(function(r){ return '<li><span>' + esc(r[0]) + (s(r[1]) ? '<small>' + esc(r[1]) + '</small>' : '') + '</span>' + (money && s(r[2]) ? '<b>' + esc(r[2]) + '</b>' : '') + '</li>'; }).join('') + '</ul>' : ''; }
/* where it stands now, in the CRM's words */
function standing(x){
  const b = x.d, j = x.job;
  const w = b.withdrawn === true ? 'This was taken back' + (day(b.withdrawnAt) ? ' ' + day(b.withdrawnAt) : '') + '.' : s(b.crmAwardedAt) ? 'Awarded.' : b.accepted === true ? 'Selected.' : b.rejected === true ? 'Not selected.' : '';
  const c = s(j.archivedAt) || /^(archived|deleted)$/i.test(s(j.status)) ? 'This bid job was taken off the bid site.' : s(j.status) && !/^(open|draft)$/i.test(s(j.status)) ? 'This bid job is closed.' : '';
  return w || c ? '<p class="done now">' + esc([w, c].filter(Boolean).join(' ')) + '</p>' : '';
}
const NOPRICE = '<p class="mut">The amounts and the file are for the PM, the estimator and the office.</p>';
async function viewBid(x){
  const $ = x.money, b = $ ? x.d : Object.assign({}, x.d, ['trade', 'scope', 'inclusions', 'exclusions', 'notesOwn', 'notes'].reduce(function(o, k){ o[k] = noPrice(x.d[k]); return o; }, {})), cut = $ ? s : noPrice, priced = Number(b.amount) > 0, notes = require('./bidnote.js').staffView(b.comments).filter(function(n){ return !n.retracted; });
  const lines = arr(b.lines).map(function(l){ return [cut(l.item) || cut(l.desc) || 'Line', [l.trade, l.unit, l.note].map(cut).filter(Boolean).join(' · '), usd(l.amount)]; });
  const alts = arr(b.alternates).map(function(a){ return [cut(a.name), cut(a.note), (a.sign === 'deduct' ? '−' : '+') + usd(a.amount)]; });
  const per = arr(b.tradeAmounts).map(function(a){ return [s(a.trade), '', usd(a.amount)]; });
  const docs = !$ ? [] : /^em_/.test(x.t.id) ? arr(b.docs) : await signed(b.docs);
  return head(x, b.late ? 'Late bid' : 'New bid', b.userName, b.submittedAt) + standing(x) + ($ ? '<p class="amt">' + (priced ? usd(b.amount) : 'The amount is in their file') + '</p>' : NOPRICE)
    + files(docs) + (notes.length ? '<h2>Notes on this bid</h2>' + notes.map(function(n){ return '<p class="txt ' + (n.from === 'sub' ? 'ask' : 'ans') + '">' + esc(cut(n.text)) + '</p><p class="mut">' + esc([n.from === 'sub' ? x.company : (n.byName || 'GrayCo'), when(n.at)].filter(Boolean).join(', ')) + '</p>'; }).join('') : '')
    + crmBtn(crmJob(x.job.id, 'bids'), 'Open it in the CRM', 1)
    + (s(b.trade) ? part('Trade', b.trade) : '') + (lines.length ? '<h2>Lines</h2>' + table(lines, $) : '') + (per.length ? '<h2>By trade</h2>' + table(per, $) : '') + (alts.length ? '<h2>Alternates</h2>' + table(alts, $) : '')
    + part('Included', s(b.scope).slice(0, 6000)) + part('Also included', b.inclusions) + part('Not included', b.exclusions) + part('Notes', s(b.notesOwn || b.notes).slice(0, 4000)) + dates(x);
}
async function viewQuote(x){
  const q = x.d, $ = x.money, cut = $ ? s : noPrice, lines = arr(q.lines).map(function(l){ return [cut(l.desc || l.item) || 'Line', [s(l.qty), s(l.unit)].filter(Boolean).join(' ') + ($ && usd(l.unitPrice) ? ' × ' + unit(l.unitPrice) : ''), usd(l.total)]; });
  return head(x, 'Material quote', q.userName, q.submittedAt) + standing(x) + ($ ? '<p class="amt">' + usd(q.total) + '</p>' + files(await signed(q.docs)) : NOPRICE) + crmBtn(crmJob(x.job.id, 'details'), 'Open it in the CRM', 1)
    + '<h2>Lines</h2>' + table(lines.concat($ && Number(q.tax) ? [['Tax', '', usd(q.tax)]] : [], $ && Number(q.freight) ? [['Freight', '', usd(q.freight)]] : []), $)
    + '<dl>' + row('Lead time', esc(q.leadTime)) + row('Good until', esc(day(q.validUntil))) + '</dl>' + part('Notes', cut(q.notes)) + dates(x);
}
function unit(v){ const n = Number(v); return isFinite(n) ? '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : ''; }
async function view(x, say){
  const html = await ({ q: viewQuestion, m: viewMessage, b: viewBid, k: viewQuote }[x.t.kind])(x, say);
  return '<div id="it" data-v="' + (x.t.kind === 'q' ? stamp(x.d) : s(x.v)) + '" data-n="' + crypto.randomBytes(9).toString('hex') + '">' + html + '</div>';
}

/* ── the buttons ── */
/* saved and sent the way a tap in the CRM is: by this person */
function asPerson(fn){ return MG().asStaff(function(){ return require('./custquiet.js').byPerson(function(){ return SP()._bidnocust.run(fn); }); }); }
/* the first of several taps sends; the others wait and see what it did ({ again: true }: the caller looks whether it was the same) */
async function once(key, run, isDone){
  const k = 'mo:c:' + hash(key);
  if ((await MG().D.hit(k, 600)) === 1) {
    let r = null; try { r = await run(); return r; }
    finally { let keep = !!r && !r.code; if (keep) try { keep = !!(await isDone()); } catch (e) {} if (!keep) { try { await MG().D.hit(k, 600, -1); } catch (e) {} } }   /* nothing new saved: the next tap may go */
  }
  for (let i = 0; i < 24; i++) { if (await isDone()) return { ok: true, again: true }; await new Promise(function(z){ setTimeout(z, 250); }); }
  return { code: 409, error: 'It is still being sent. Look again in a moment.' };
}
/* typed words: kept readable (<A-501> → ‹A-501›) and harmless in every screen (_lib/doorguard.js) */
function words(v){ return typeof v !== 'string' ? '' : require('./doorguard.js').clean(v.replace(/<(?=[a-z!\/?])([^<>]*)>/gi, '\u2039$1\u203a')).trim(); }
function faster(name, did){ return { code: 409, error: name ? name + ' ' + did + ' it while this page was open. Your words are kept below.' : 'This page is a little old. Try again.' }; }
async function press(x, b){
  const act = s(b.act), text = words(b.text), X = H();
  if (x.t.kind === 'q' && (act === 'answer' || act === 'send')) {
    const cur = stamp(x.d), pub = x.d.visibility === 'public', sent = pub && s(x.d.noticeStatus) === 'sent', all = act === 'send' || b.all === true || sent, say = act === 'send' ? s(x.d.answer) : text;
    if (!say) return { code: 400, error: 'Write the answer first.' };
    if (say.length > MAX_TEXT) return { code: 400, error: 'That is too long. Shorten it a little.' };
    const asSaved = function(d){ return s(d.answer) === say && (d.visibility === 'public') === all; };
    if (s(b.v) !== cur) return asSaved(x.d) ? { ok: true, say: '' } : faster(s(x.d.answer) && (s(x.d.answeredBy) || 'A colleague'), 'answered');
    const may = all && await HUB().mayApprove(x.who, x.job);
    if (asSaved(x.d) && (!all || sent || !may)) return { ok: true, say: '' };   /* the same words, nothing to send */
    const r = await once('q|' + x.t.id + '|' + cur, function(){ return asPerson(function(){ return HUB().answer(x.who, { id: x.t.id, answer: say, publish: all }, { approve: may }); }); },
      async function(){ const q = await X.getRow('questions', x.t.id); return !!q && stamp(q.data) !== cur; });
    if (r.code) return r;
    if (r.again) { const q = await X.getRow('questions', x.t.id), d = (q && q.data) || {}; if (!asSaved(d)) return faster(s(d.answeredBy) || 'A colleague', 'answered'); }
    return { ok: true, say: sent ? 'Changed. Everyone bidding sees it on the bid site.' : '' };
  }
  if (x.t.kind === 'm' && act === 'reply') {
    if (!text) return { code: 400, error: 'Write the reply first.' };
    if (text.length > 4000) return { code: 400, error: 'That is too long. Shorten it a little.' };
    if (!/^[0-9a-f]{18}$/.test(s(b.n))) return { code: 400, error: 'Open the link in the e-mail again.' };
    const id = 'mo_' + hash(x.t.id + '|' + x.t.person + '|' + s(b.n)), l = await repliesTo(x), cur = stampReplies(l), mine = async function(){ return !!(await X.getRow('mailopen', id)); };
    const late = async function(list){ const z = list[list.length - 1]; return await mine() ? { ok: true, say: '' } : faster(z && (s(z.byName) || 'A colleague'), 'answered'); };
    if (s(b.v) !== cur) return late(l);
    const r = await once('m|' + x.t.id + '|' + cur, function(){ return asPerson(function(){ return HUB().subReply(x.who, { kind: 'message', id: x.t.id, text: text, pid: s(x.job.crmProjectId) }, { rid: id }); }); },
      async function(){ return stampReplies(await repliesTo(x)) !== cur; });
    return r.code ? r : r.again ? late(await repliesTo(x)) : { ok: true, say: '' };
  }
  return { code: 400, error: 'Open it in the CRM.' };
}
module.exports = { url, readerOf, read, landing, plain, load, view, press, crmJob, esc, hash, DAYS };
