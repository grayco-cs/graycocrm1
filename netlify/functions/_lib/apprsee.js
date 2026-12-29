/* netlify/functions/_lib/apprsee.js: patch APPRSAFE: who gets which approval card from the server, what stands on it, and what a superintendent or an Assistant PM
   decides. One place for every answer that carries a card (portal.js, appr-inbox.js, appr-away.js, comms.js, the notices, the daily plan, the To-Do).
   1. WHOSE: an admin and the office: every card. A PM and an estimator: the cards of the jobs they run, every card they are in the chain of (apprtrust.js chainFor),
      and what they entered. Everybody else: only the cards they are in the chain of, or entered. The Marketing Manager: the marketing cards.
   2. AMOUNTS: a role that sees no money (doorguard.js may().price, by role, never by a name) reads the card without them: the title, the words, the files' names, the
      nested data. Only fields named here are given; a number whose field nobody knows is left out. A card for somebody who sees prices is the stored card, word for word.
   3. FIELD CARDS (owner 12/16: "Apms get super and pm approvals"; Super, then APM, then PM; the PM may always act): a superintendent or an Assistant PM in the card's chain
      approves, edits or declines a field card (daily log, material request without prices, delivery, punch, inspection, safety …) that carries no money and is addressed to
      nobody. Everything else is the PM's, the office's or an admin's, as before. Their approval is recorded; it never sends anything.
   Nothing is stored here and nothing is sent. The people list not readable = the smaller view, never the larger one. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function norm(v){ return low(v).replace(/[^a-z0-9]/g, ''); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
const NM = require('./nomoney.js'), AT = require('./apprtrust.js'), DG = require('./doorguard.js');

/* ── the person ── */
function make(who, data, m){
  who = who || {}; const em = low(who.email), U = arr(data && data.users).filter(function(u){ return em && low(u.email) === em && u.active !== false; })[0];
  const roles = [s(U && U.role), s(who.role), s(who.profile)].join(' ');
  const offc = m.off !== true && (m.office === true || ([U && U.role, who.role].some(function(r){ return /office/i.test(s(r)); }) && !/market/i.test(roles)));   /* the office as the approvals know it (portal.js isOffice): "Front Office" too */
  if (offc && m.price !== true) m = Object.assign({}, m, { price: true });
  return { email: em, name: s(U && U.name) || s(who.name), off: m.off === true, admin: m.admin === true, office: offc, price: m.price === true, pm: m.pm === true && m.price === true,
    field: !m.off && !m.price && m.sub === true, marketing: who.marketing === true || /market/i.test(roles), data: data || {} };
}
async function viewer(who, data){ return make(who, data, await DG.mayOf(who, data || {})); }
/* the same without a look-up: a person of the people list, by e-mail (the notices; admin / office = the lists the notices themselves use) */
function byEmail(email, data, o){
  o = o || {}; const e = low(email), u = arr(data && data.users).filter(function(x){ return low(x.email) === e && x.active !== false; })[0];
  return make({ email: e, role: s(u && u.role) }, data, DG.may({ email: e, role: s(u && u.role), admin: o.admin === true || low(u && u.payType) === 'owner', office: o.office === true }, data || {}));
}

/* ── whose card ── */
function namesOf(v){ return Array.isArray(v) ? v.reduce(function(a, x){ return a.concat(namesOf(x)); }, []) : v && typeof v === 'object' ? namesOf(v.email || v.name) : s(v).split(/\s*[,;]\s*/).filter(Boolean); }
function sameP(v, V){ return namesOf(v).some(function(x){ x = s(x); return (V.email && low(x) === V.email) || (V.name && norm(x) === norm(V.name)); }); }
function myJob(p, V){ return !!p && [p.pm, p.pmEmail, p.projectManager, p.estimator, p.estimatorEmail].some(function(v){ return sameP(v, V); }); }
function jobOf(x, V){
  const id = s(x.jobId || (x.meta && x.meta.leadId)); if (!id) return null;
  if (!V.jobs) { V.jobs = {}; arr(V.data.leads).concat(arr(V.data.projects)).forEach(function(p){ if (p.id != null) V.jobs[s(p.id)] = p; }); }
  return V.jobs[id] || null;
}
function sees(x, V){
  if (!x || !V || V.off || !V.email) return false;
  if (V.admin || V.office) return true;
  if ((x.pmEmail && low(x.pmEmail) === V.email) || (x.pm && V.name && low(x.pm) === low(V.name)) || AT.inChain(x, V)) return true;
  if (low(x.enteredBy) === V.email || low(x.rejectedEmail) === V.email || (x.byClick && low(x.byClick.email) === V.email)) return true;
  if (V.marketing && (x.mmOk === true || AT.isMkt(x.kind) || (x.holder && x.holder.role === 'marketing'))) return true;
  return V.price && myJob(jobOf(x, V), V);
}

/* ── amounts ── */
const COUNT = /^(n|no|num|number|count|qty|quantity|hours|hrs|days?|crew|people|men|photos?|steps?|version|v|pages?|sheets?|lat|lng|lon|temp|wind|rain|mins|minutes|size|w|h|width|height|index|i|seq|year|month|week|ms|ts|at|jobNo|floor)$/i, DEGREES = /^(high|low|min|max)$/i;   /* the weather; a price range is no count */
const COUNT_END = /(At|Ms|Count|Qty|Hours|Days|Pages|Sheets)$/, ASIS = /^(id|key|ref|kind|status|step|role|email|phone|channel|device|level|to|by|at)$|(Id|Key|Email|Phone|At|By|Date)$/, PICT = /photo|image|thumb|picture/i;
function plainText(h){ return s(h).replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&#36;|&dollar;/g, '$').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim(); }
function esc(v){ return s(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* W: what was left out (W.hit) */
function word(v, W){ const t = s(v), c = NM.scrub(t); if (c !== t) { W.hit = true; return c; } return v; }
function clean(v, key, W, depth){
  if (v == null || typeof v === 'boolean') return v;
  if (typeof v === 'number' || (typeof v === 'string' && /^\s*[-−]?\$?\s?[\d,]*\.?\d+\s*$/.test(v) && !ASIS.test(key))) { const n = parseFloat(s(v).replace(/[$,\s]/g, '')); if (!/\$/.test(s(v)) && (COUNT.test(key) || COUNT_END.test(key) || (DEGREES.test(key) && Math.abs(n) <= 130))) return v; if (n) W.hit = true; return undefined; }
  if (typeof v === 'string') {
    if (/^html$|Html$/.test(key)) return esc(word(plainText(v), W)).replace(/\n/g, '<br>');
    if (/^(https?:|data:|blob:|\/)/i.test(v)) return PICT.test(key) ? v : undefined;
    if (ASIS.test(key) && !/\$/.test(v)) return v;
    return word(v, W);
  }
  if (typeof v !== 'object' || depth > 7) return undefined;
  if (Array.isArray(v)) return v.map(function(x){ return clean(x, key, W, depth + 1); }).filter(function(x){ return x !== undefined; });
  const o = {}; Object.keys(v).forEach(function(k){ const c = clean(v[k], k, W, depth + 1); if (c !== undefined) o[k] = c; }); return o;
}
function files(l, W){ return arr(l).filter(function(a){ if (NM.docPriced(a) || a.invoiceId || NM.docPriced({ name: s(a.ref).split(/[\/?#]/).pop() }) || NM.scrub(s(a.name).replace(/\.[a-z0-9]{2,5}$/i, '')) !== s(a.name).replace(/\.[a-z0-9]{2,5}$/i, '')) { W.hit = true; return false; } return true; }).map(function(a){ const o = {}; ['kind', 'name', 'ref', 'type', 'size', 'id'].forEach(function(k){ if (a[k] != null) o[k] = a[k]; }); return o; }); }
const OPEN = ['id', 'kind', 'jobId', 'jobName', 'pm', 'pmEmail', 'channel', 'to', 'toMore', 'cc', 'steps', 'step', 'status', 'priority', 'urgency', 'createdAt', 'updatedAt', 'holder', 'holderSince', 'chain', 'chainSay', 'enteredBy', 'byClick', 'trustAuto', 'editedBy', 'editedEmail', 'editedAt',
  'rejectedBy', 'rejectedEmail', 'rejectedAt', 'recordedBy', 'recordedEmail', 'recordedAt', 'noSend', 'noSendBy', 'noSendAt', 'sentAt', 'sentBy', 'scheduledAt', 'scheduledBy', 'releaseAt', 'pauseHeld', 'resubmittedAt', 'resubmittedBy', 'adminSince', 'officeSince', 'officeOk', 'officeMay', 'adminMay', 'mmOk', 'noResubmit', 'byCrm'];
const SAID = ['title', 'subject', 'text', 'html', 'reason', 'note', 'lastError', 'heldSay', 'sentNote', 'approvals', 'log', 'denials', 'edits', 'onHold', 'archived', 'removed', 'escalated', 'undone', 'watch', 'flags', 'madeBy', 'meta'];
function noAmounts(x, W){
  W = W || {}; const o = {}; OPEN.forEach(function(k){ if (x[k] !== undefined) o[k] = x[k]; });
  SAID.forEach(function(k){ if (x[k] === undefined) return; const c = clean(x[k], k, W, 0); if (c !== undefined) o[k] = c; });
  o.attachments = files(x.attachments, W); if (x.trust) o.trust = { level: s(x.trust.level), why: s(x.trust.why) };
  if (W.hit) o.moneyOut = true;   /* the page says an amount is left out */
  return o;
}
/* does the card itself carry money: what it says, its files and its data (not who did what to it) */
function hasMoney(x){
  const W = {}; ['title', 'subject', 'text', 'html', 'meta', 'amount', 'total', 'flags'].forEach(function(k){ if (x[k] !== undefined) clean(x[k], k, W, 0); }); files(x.attachments, W);
  return !!W.hit || AT.amountOf(x) !== 0;
}
/* the field card's rule holds for a superintendent and an Assistant PM, and for anybody else without money who stands on this job as one (a crew lead) */
function fieldHand(x, V){ return !!V && !V.off && !V.price && !V.marketing && (V.field || arr(x && x.chain).some(function(p){ return /^(super|apm)$/.test(s(p.role)) && AT.inChain({ kind: x.kind, chain: [p] }, V); })); }
/* the card for this person: null = not theirs */
function card(x, V){ if (!sees(x, V)) return null; if (V.price) return x; const o = noAmounts(x); if (V.marketing && require('./mktpost.js').isPost(x)) { ['title', 'text', 'html'].forEach(function(k){ if (x[k] !== undefined) o[k] = x[k]; }); if (x.meta && x.meta.view) o.meta = Object.assign({}, o.meta, { view: x.meta.view }); }   /* patch POSTCARDS: a post is what everybody will read: its words, picture and video are whole for marketing */
  o.fieldOk = !fieldHand(x, V) ? undefined : !why(x, V); return o; }
function cards(l, V){ return arr(l).map(function(x){ return card(x, V); }).filter(Boolean); }
function say(t, V){ return V && V.price ? t : NM.scrub(t); }
/* an answer that carries cards, for this person */
function answer(out, V){
  if (!out || typeof out !== 'object' || (V && (V.admin || V.office) && V.price)) return out;
  const o = Object.assign({}, out);
  if (Array.isArray(o.items)) o.items = cards(o.items, V);
  if (o.item) { const c = card(o.item, V); if (c) o.item = c; else delete o.item; }
  if (o.escalated !== undefined) { delete o.ids; delete o.office; delete o.admins; }
  if (V.price) return o;
  delete o.invSeen; if (o.rows && o.mine) o.rows = o.mine; if (o.cfg && o.cfg.limits) { o.cfg = Object.assign({}, o.cfg); delete o.cfg.limits; }
  ['error', 'note', 'say', 'line'].forEach(function(k){ if (typeof o[k] === 'string') o[k] = NM.scrub(o[k]); });
  if (o.hold) o.hold = clean(o.hold, 'hold', {}, 0);
  return o;
}

/* ── the field cards a superintendent / an Assistant PM decides ── '' = yes, else why not */
const NOT = 'This one is for the job\'s PM, the office or an admin.';
function why(x, V){
  if (!x || !fieldHand(x, V)) return NOT;
  if (x.status !== 'waiting') return 'It is not waiting any more.';
  const k = low(x.kind), d = AT.def(k), lv = s(x.trust && x.trust.level) || (d && d.level) || '';
  if (x.step !== 'pm' || arr(x.chain).length === 0 || !AT.inChain(x, V) || (Array.isArray(x.steps) && x.steps.some(function(z){ return z !== 'pm'; }))) return NOT;
  if (lv !== 'super' || AT.audOf(x) !== 'internal' || AT.isCo(k) || AT.isPo(k) || AT.noField(x) || AT.keepReason(x) || AT.isMkt(k)) return NOT;
  if (s(x.to) || (x.toMore || []).length || (x.cc || []).length || /^(sms|portal)$/.test(low(x.channel)) || (x.meta && x.meta.reach)) return NOT;
  return hasMoney(x) ? 'There is an amount on this one, so the PM decides it.' : '';
}
/* before a decision goes in: null = as before; { status, out } = refused; the body is made one that sends nothing. approvalAction asks it before anything else and once
   more (still) in the same step that writes the card, so a card that changed or moved on in between is not decided. */
function guard(body, V, list){
  if (!V || V.price) return null;
  const op = s(body && body.op), no = function(m){ return { status: 403, out: { ok: false, error: m || NM.REFUSE } }; };
  if (V.field && !/^(list|approve|reject|edit|delete|putback)$/.test(op)) return no();
  if (op === 'list') return null;
  const x = arr(list).find(function(y){ return s(y.id) === s(body && body.id); }), hand = V.field || fieldHand(x, V); if (!x) return null;
  if (hand && !/^(approve|reject|edit|delete|putback)$/.test(op)) return no();
  if (!hand) return op === 'edit' && hasMoney(x) ? no('There is an amount on this one, so the PM changes it.') : null;   /* the field, marketing, no role: the card's own rules decide, as before */
  const w = sees(x, V) ? why(op === 'putback' && x.status === 'removed' ? Object.assign({}, x, { status: 'waiting' }) : x, V) : NOT; if (w) return no(w);   /* patch BIDASK: delete / putback by who may decide it */
  const e = body.edit && typeof body.edit === 'object' ? body.edit : null;
  if (e) {
    if (s(e.to) || (Array.isArray(e.cc) ? e.cc.length : s(e.cc))) return no('This one is not sent to anybody.');
    if (hasMoney({ subject: e.subject, text: e.text })) return no('An amount on a card is the PM\'s.');
    body.edit = { subject: e.subject, text: e.text };
  }
  if (op === 'approve') body.noSend = true;
  return null;
}
function still(x, V){ return !V || V.price || !fieldHand(x, V) || (sees(x, V) && !why(x.status === 'removed' ? Object.assign({}, x, { status: 'waiting' }) : x, V)); }   /* patch BIDASK: a deleted card is only ever put back */

/* ── one line of a notice / the inbox ({ title, sub, amt, raw }): the same thing without amounts for somebody who sees none ── */
function line(it){ const o = Object.assign({}, it, { title: NM.scrub(it.title), sub: NM.scrub(it.sub) }); delete o.amt; if (it.raw && typeof it.raw === 'object') { const m = it.raw.meta; o.raw = noAmounts(it.raw); if (it.raw.risk !== undefined) o.raw.risk = it.raw.risk; if (it.raw.emergency === true) o.raw.emergency = true; if (m && m.emergency === true) o.raw.meta.emergency = true; ['link', 'pid'].forEach(function(k){ if (it.raw[k] !== undefined) o.raw[k] = it.raw[k]; }); } return o; }
/* → function (email, item): a notice list's items per person; everybody who sees no money shares one copy */
function forPeople(data, o){
  o = o || {}; const P = {}, M = new Map(), has = function(l, e){ return (l || []).map(low).indexOf(e) >= 0; };
  return function(email, it){ const e = low(email); if (P[e] === undefined) { try { P[e] = byEmail(e, data, { admin: has(o.admins, e), office: has(o.office, e) }).price; } catch (er) { P[e] = false; } } if (P[e]) return it; if (!M.has(it)) M.set(it, line(it)); return M.get(it); };
}
module.exports = { viewer: viewer, byEmail: byEmail, sees: sees, myJob: myJob, card: card, cards: cards, answer: answer, say: say, hasMoney: hasMoney, why: why, guard: guard, still: still, line: line, forPeople: forPeople };
