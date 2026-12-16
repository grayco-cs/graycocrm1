/* ── patch BIDPDF2 (owner 12/10: "Let them submit PDFs of the bid, requirement. If they don't, then put approval for the bid to the
   estimator, then it can be included or not.") ─────────────────────────────────────────────────────────────────────────────────────
   netlify/functions/_lib/bidreview.js — one place for the rule:
     • A sub's bid on the bid site carries "📎 Your bid (PDF)" (one or more PDFs; stored like every bid file: bid.docs, the private bucket).
     • A bid WITH a PDF goes exactly as before.
     • A bid WITHOUT a PDF is kept but marked pdfReview.state = 'pending_review' ("Needs estimator OK"): it is not counted in the bid
       leveling / comparison / award (bid-hub ?subbids lists it under `held`, 🏆 Award and the bid site's Accept refuse it, the sub
       ranking leaves it out) until the estimator decides.
     • The decision is a ✅ Approvals card (gc_approval_queue, kind 'bid_review', channel 'crm' — nothing is ever sent to anyone) for the
       bid's / job's ESTIMATOR (the same rule as the plans contact, _lib/subplans.js: never a person whose ROLE is Owner / Admin /
       Executive); nobody → the office. + their To-Do (gc_office_tasks) and a phone push for the estimator (staffpush holds it inside
       the 🌙 quiet hours: employees 6 PM–7 AM, owners until 9 PM).
         ✅ Include       → pdfReview.state 'included'      — it counts like a normal bid.
         ✖ Don't include → pdfReview.state 'not_included'  — archived as excluded (archivedAt; never deleted), optional reason.
     • _lib/autoappr.js never sends this kind by itself (reason 'estimator'); onApproved refuses an auto-approval too (second lock).
     • The sub's page shows "Under review" / "Included" / "Not included" — no e-mail, no text to the sub.
   Gate: by role only (the bid's estimator, any estimator, the office, an admin). Nothing here prints or logs bid data. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }

const KIND = 'bid_review';
const ST = { pending: 'pending_review', included: 'included', excluded: 'not_included' };
const MAX_PDF = 50 * 1024 * 1024;   /* the bid site's own limit for every upload (MAX_FILE) */

function isPdf(d){ return !!d && typeof d === 'object' && (/pdf/i.test(s(d.type)) || /\.pdf$/i.test(s(d.name || d.fileName))); }
function hasPdf(docs){ return arr(docs).some(isPdf); }
function stateOf(b){ const r = b && b.pdfReview; return r && typeof r === 'object' ? s(r.state) : ''; }
function pending(b){ return stateOf(b) === ST.pending; }
function excluded(b){ return stateOf(b) === ST.excluded; }
/* not counted in leveling / comparison / award */
function held(b){ return pending(b) || excluded(b); }

/* the sub's save: prev = the stored bid (or null), b = the bid about to be stored (prev's fields already copied in).
   → { queue: true } when a new approval is needed, { close: true } when a pending one is answered by a PDF */
function onSave(prev, b, nowIso){
  const at = s(nowIso) || new Date().toISOString(), was = stateOf(prev);
  if (hasPdf(b.docs)) {
    if (b.pdfReview) { b.pdfReviewLog = arr(b.pdfReviewLog).concat([{ at: at, what: 'PDF added', was: was }]).slice(-10); delete b.pdfReview; }
    return { close: was === ST.pending, prevReview: prev && prev.pdfReview };
  }
  if (was === ST.included) return {};                    /* the estimator already said yes — it stays counted */
  if (was === ST.pending) return {};                     /* still waiting; the same card */
  const n = arr(b.pdfReviewLog).length + 1;
  b.pdfReview = { state: ST.pending, at: at, n: n };
  return { queue: true };
}
/* what the sub sees: only the state (no names, no reason) */
function subState(b){
  const st = stateOf(b);
  return st === ST.pending ? 'under_review' : st === ST.included ? 'included' : st === ST.excluded ? 'not_included' : '';
}
function subView(b){
  if (!b || typeof b !== 'object') return b;
  const st = subState(b); delete b.pdfReview; delete b.pdfReviewLog; delete b.archivedBy; delete b.archivedWhy;
  if (b.amountStaff) { b.amount = null; delete b.amountStaff; delete b.amountLog; }   /* patch BIDPDF3: GrayCo's ✎ Enter amount stays staff-side */
  if (st) b.reviewState = st; else delete b.reviewState;
  try { require('./bidprice.js').subView(b); } catch (e) {}   /* patch BIDPATH BIDPRICE: GrayCo's price edits / quote sorting stay staff-side — the sub sees their own values */
  return b;
}
/* the staff row (bid-hub ?subbids) */
function staffView(b){
  const r = (b && b.pdfReview) || {};
  return { state: s(r.state), at: s(r.at), to: s(r.toName), toRole: s(r.toRole), decidedBy: s(r.decidedBy), decidedAt: s(r.decidedAt), reason: s(r.reason) };
}
function ids(b){ const r = (b && b.pdfReview) || {}, n = Number(r.n) || 1, base = s(b && b.id); return { appr: 'bidrev_' + base + (n > 1 ? '_' + n : ''), todo: 'bidrev_' + base + (n > 1 ? '_' + n : '') }; }

function H(){ return require('../subportal.js')._hub; }
function CORE(){ return require('../portal.js')._core; }
function money(n){ const v = Number(n); return isFinite(v) ? '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'; }
function crmUrl(){ const v = s(process.env.CRM_URL).replace(/\/$/, ''); return (/^https:\/\//.test(v) ? v : 'https://crm.grayco-cs.com') + '/'; }

/* a new "Needs estimator OK": the ✅ Approvals card, the To-Do, the estimator's push (quiet hours by tier) */
async function queue(b, job, deps){
  deps = deps || {}; job = job || {};
  const hub = deps.hub || H(), core = deps.core || CORE();
  const contacts = await hub.planAskContacts(job).catch(function(){ return []; });
  const c = contacts[0] || { email: 'office@grayco-cs.com', name: 'Office', roles: ['Office'] };
  const office = c.roles.indexOf('Office') > -1;
  const id = ids(b), who = s(b.userCompany) || s(b.userName) || 'A sub', title = s(job.title) || 'a bid job';
  const what = who + (s(b.trade) ? ' (' + s(b.trade) + ')' : '') + ' — ' + money(b.amount) + ' on ' + title;
  const html = '<p><b>' + esc(who) + '</b> sent a bid with <b>no PDF</b> on the bid site' + (s(b.trade) ? ' for ' + esc(s(b.trade)) : '') + ': <b>' + esc(money(b.amount)) + '</b> on “' + esc(title) + '”.</p>'
    + '<p>It is not counted in the bid leveling until you decide. ✅ Include = it counts like a normal bid. ✖ Don\'t include = archived as excluded (never deleted).</p>'
    + '<p>Nothing is sent to the sub — their bid page shows “Under review”, then “Included” or “Not included”.</p>';
  const ok = await core.queueApproval({ id: id.appr, kind: KIND, channel: 'crm', pid: s(job.crmProjectId), jobName: title,
    pm: { name: s(c.name) || (office ? 'Office' : 'Estimator'), email: low(c.email) }, to: '', title: 'Bid with no PDF — include it? ' + what,
    subject: 'Bid with no PDF — include it?', html: html, attachments: [], priority: 'high',
    meta: { bidId: s(b.id), bidJobId: s(job.id), company: who, amount: b.amount, trade: s(b.trade), estimator: office ? 'office' : 'estimator', sourceAt: s(b.pdfReview && b.pdfReview.at), noAuto: true } }).catch(function(){ return false; });
  const at = new Date().toISOString();
  const task = { id: id.todo, kind: KIND, label: '📨 ' + who + ' sent a bid with no PDF — include it? (' + title.slice(0, 80) + ')',
    note: money(b.amount) + (s(b.trade) ? ' · ' + s(b.trade) : '') + ' · Not counted in the bid leveling until you decide: ✅ Approvals → ✅ Include / ✖ Don\'t include (or 🏗 Bid portal → 📊 All bids).',
    bidId: s(b.id), bidJobId: s(job.id), pid: s(job.crmProjectId) || undefined, assignees: [low(c.email)], assignee: s(c.name), personal: true, prio: 'high', due: at.slice(0, 10),
    addedBy: 'Bid site', addedAt: at, updatedAt: at, done: false };
  const hasT = function(l){ return l.some(function(t){ return t && s(t.id) === id.todo; }); };
  let r2 = { ok: false }; try { r2 = await hub.kvListUpd('gc_office_tasks', function(l){ return hasT(l) ? null : { list: l.concat([task]), check: hasT }; }); } catch (e) {}
  let pushed = false;
  if (!office) { try { const pr = await (deps.push || require('./staffpush.js')).send([low(c.email)], { title: '📨 Bid with no PDF — include it?', body: what.slice(0, 140), url: crmUrl() + '?approvals=1', tag: id.appr }); pushed = !!(pr && (pr.sent || (pr.held && pr.held.length))); } catch (e) {} }   /* staffpush holds it inside the 🌙 quiet hours (by tier) */
  /* who it waits on, on the bid (staff view only) */
  try {
    const row = await hub.getRow('bids', s(b.id));
    if (row && row.data && pending(row.data)) {
      const d = Object.assign({}, row.data); d.pdfReview = Object.assign({}, d.pdfReview, { toName: s(c.name), toEmail: low(c.email), toRole: office ? 'office' : 'estimator', apprId: ok ? id.appr : '', todoId: r2.ok ? id.todo : '', pushed: pushed });
      await hub.upsertRows([hub.rowFor('bids', d)], 'bid site');
    }
  } catch (e) {}
  return { ok: !!ok, appr: ok ? id.appr : '', todo: r2.ok ? id.todo : '', to: { role: office ? 'office' : 'estimator', email: low(c.email) }, pushed: pushed };
}
function esc(t){ return s(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/* close the To-Do (and, when decided outside ✅ Approvals, the card) */
async function closeOut(b, how, by, deps, apprStatus){
  deps = deps || {}; const hub = deps.hub || H(), at = new Date().toISOString(), r = (b && b.pdfReview) || {}, id = ids(b);
  const tid = s(r.todoId) || id.todo;
  try { await hub.kvListUpd('gc_office_tasks', function(l){ let ch = false; l.forEach(function(t){ if (t && s(t.id) === tid && !t.done) { t.done = true; t.doneAt = at; t.doneBy = s(by) || 'Bid site'; t.doneWhy = how; t.updatedAt = at; ch = true; } }); return ch ? { list: l, check: function(l2){ return l2.some(function(t){ return t && s(t.id) === tid && t.done; }); } } : null; }); } catch (e) {}
  if (!apprStatus) return;
  const aid = s(r.apprId) || id.appr;
  try {
    const core = deps.core || CORE();
    await core.kvListUpdate(core.AQ_KEY, function(l){
      const x = l.find(function(y){ return y && s(y.id) === aid; }); if (!x || x.status !== 'waiting') return null;
      x.status = apprStatus; x.updatedAt = at; x.decidedVia = how; x.log = arr(x.log).concat([{ at: at, by: s(by) || 'Bid site', what: how }]).slice(-30);
      if (apprStatus === 'sent') { x.sentAt = at; x.sentBy = s(by); } else { x.rejectedAt = at; x.rejectedBy = s(by); }
      return { list: l, check: function(l2){ const z = l2.find(function(y){ return y && s(y.id) === aid; }); return !!(z && z.status === apprStatus); }, result: x };
    });
  } catch (e) {}
}

/* ✅ Include / ✖ Don't include — by = { email, name }; opts.via 'approvals' (the card is closed by portal.js) or 'bid hub' */
async function decide(bidId, include, by, reason, opts){
  opts = opts || {}; const hub = opts.hub || H();
  const row = await hub.getRow('bids', s(bidId)); if (!row || !row.data) return { ok: false, code: 404, error: 'No such bid.' };
  const d = Object.assign({}, row.data), st = stateOf(d);
  if (st !== ST.pending) return { ok: true, already: true, state: st || 'normal', say: st === ST.included ? 'Already included.' : st === ST.excluded ? 'Already not included.' : 'It has a PDF now — it counts as a normal bid.' };
  const at = new Date().toISOString(), nm = s(by && (by.name || by.email)) || 'GrayCo';
  d.pdfReview = Object.assign({}, d.pdfReview, { state: include ? ST.included : ST.excluded, decidedAt: at, decidedBy: nm, decidedEmail: low(by && by.email), via: s(opts.via) || 'bid hub' });
  if (!include) { const why = s(reason).slice(0, 500); if (why) d.pdfReview.reason = why; d.archivedAt = at; d.archivedBy = nm; d.archivedWhy = 'Not included (bid had no PDF)' + (why ? ': ' + why : ''); }
  d.pdfReviewLog = arr(d.pdfReviewLog).concat([{ at: at, what: include ? 'included' : 'not included', by: nm }]).slice(-10);
  await hub.upsertRows([hub.rowFor('bids', d)], low(by && by.email) || 'GrayCo');
  await closeOut(d, include ? '✅ Included' : '✖ Not included', nm, opts, opts.via === 'approvals' ? '' : (include ? 'sent' : 'rejected'));
  return { ok: true, state: d.pdfReview.state, bidId: s(d.id) };
}
/* portal.js: the ✅ Approvals card approved (= Include) / rejected (= Don't include) */
async function onApproved(item){
  if (item && item.autoApproved) return { ok: false, error: 'A bid with no PDF waits for the estimator — never approved by itself.' };   /* second lock (autoappr.js excludes it) */
  const m = (item && item.meta) || {}, a = arr(item && item.approvals).slice(-1)[0] || {};
  const r = await decide(s(m.bidId), true, { email: a.email, name: a.by }, '', { via: 'approvals' });
  return r.ok ? { ok: true, included: true, already: !!r.already } : { ok: false, error: r.error };
}
async function onRejected(item, me){
  const m = (item && item.meta) || {};
  return decide(s(m.bidId), false, { email: me && me.email, name: me && me.by }, s(item && item.reason), { via: 'approvals' });
}
/* a pending bid that now has a PDF: the card + To-Do are closed (it flows as a normal bid) */
async function pdfAdded(b, by){ return closeOut(b, '📎 PDF added — counts as a normal bid', s(by) || 'Bid site', {}, 'sent'); }

/* who may decide from the bid hub: by role (an admin, an estimator, the office) — never a name */
function mayDecide(who){ return !!(who && (who.admin || who.estimator || who.office)); }

/* ── patch BIDPDF3 (owner 12/10 follow-up: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only
   required if no PDF.") ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
     • WITH a bid PDF: Bid Amount, Scope Included, Inclusions and Exclusions are optional — the bid goes as a normal bid (no review).
     • NO PDF: Bid Amount, Scope Included and Exclusions are required (the server refuses it, 400, saying which) — then the review above.
     • A PDF bid with no typed amount: "📎 See PDF" in the leveling; the estimator / office / an admin may ✎ Enter amount (staffAmount —
       logged who / when; never read or guessed from the PDF). Sorted as "no amount yet" (after the priced bids); 🏆 Award still works. */
function priced(b){ if (!b || b.amount == null || b.amount === '') return false; const n = Number(b.amount); return isFinite(n) && n > 0; }
const NEED = { amount: 'Bid Amount', scope: 'Scope Included', exclusions: 'Exclusions' };
function needs(b){
  if (!b || hasPdf(b.docs)) return [];
  const m = []; if (!priced(b)) m.push('amount'); if (!s(b.scope)) m.push('scope'); if (!s(b.exclusions)) m.push('exclusions');
  return m;
}
function needSay(m){
  const l = arr(m).map(function(k){ return NEED[k] || k; });
  const list = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l.join('');
  return 'No PDF attached — fill in ' + list + ' (or attach your bid PDF).';
}
/* the amount a sub typed (0 / blank → null; never 0 as a price) */
function amountIn(v){
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[$,\s]/g, ''));
  return isFinite(n) && n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : null;
}
/* the sub's save: what goes in b.amount. Their own number wins; blank keeps an amount GrayCo staff entered from their PDF */
function subAmount(prev, x){
  const a = amountIn(x && x.amount);
  if (a != null) return { amount: a, staff: false };
  if (a != null && prev && prev.amountStaff && priced(prev) && prev.subOriginal && Number(prev.subOriginal.amount) === a) return { amount: Number(prev.amount), staff: true };   /* patch BIDPATH: the sub re-sent their own number (the form shows it) — GrayCo's edit stays */
  if (prev && prev.amountStaff && priced(prev)) return { amount: Number(prev.amount), staff: true };
  return { amount: null, staff: false };
}
/* ✎ Enter amount (staff, from the PDF). Only on a PDF bid whose amount the sub left blank (or one staff entered before). */
function staffAmount(b, v, by, nowIso){
  const a = amountIn(v);
  if (a == null) return { code: 400, error: 'Type the amount from the PDF — numbers only, like 48,250.' };
  if (!hasPdf(b.docs)) return { code: 409, error: 'This bid has no PDF — its amount is the one the sub typed.' };
  if (priced(b) && !b.amountStaff) return { code: 409, error: 'The sub typed this amount — it stays theirs.' };
  const at = s(nowIso) || new Date().toISOString(), from = priced(b) ? Number(b.amount) : null;
  b.amount = a; b.amountStaff = { by: s(by && by.email), name: s(by && (by.name || by.email)), at: at };
  b.amountLog = arr(b.amountLog).concat([{ at: at, by: s(by && by.email), from: from, to: a, what: 'entered from the PDF' }]).slice(-20);
  return { ok: true, amount: a };
}

module.exports = { priced, needs, needSay, amountIn, subAmount, staffAmount, KIND, ST, MAX_PDF, isPdf, hasPdf, stateOf, pending, excluded, held, onSave, subState, subView, staffView, ids, queue, decide, onApproved, onRejected, pdfAdded, closeOut, mayDecide };
