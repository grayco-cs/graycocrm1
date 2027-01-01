/* ============================================================================
   GrayCo — PRIORITY 10 → A PRE-FILLED "POST IT?" CARD, NEVER A POST (patch RESBIDS, part 2).   netlify/functions/_lib/p10card.js

   Owner 12/16: "jobs that get posted automatic on portal go through approval stage with whoever made it priority 10 before it's actually
   posted, it auto makes notification and fills it out to review etc."

   · A lead becomes priority 10 (bid-inbox ?planpick=1 op 'ready.p10' — the CRM page calls it when a person sets 10; an automation calls
     create(leadId, { auto: true }, ctx)) → ONE ✅ Approvals card (the 📢 Ready to post store, gc_portal_ready, id 'p10:<lead id>', kind
     'p10') for the person who set it. Set by an automation ("Auto: …" or no person) → the lead's estimator; none → the Owners (admins).
     A lead already on the bid portal, or one that already has a card (open, posted or ✖ not posted) → nothing new.
   · Filled in, ready to review: title, scope, trades (from the lead), the lead's plan files, the sub bid due date (1 business day before
     ours), location (the full address while 🔒 private; city / state only if it is ever 🌐 public), 🔒 private by default, residential →
     🔧 trade by trade, the subs that match the trades (ticked; invited only when a person presses ✅ Post it — through bid-hub's own op invite, the same path,
     ✅ Approvals e-mail gate, data-entry pause and quiet hours as a normal 📢 post; ✖ Don't post invites nobody).
   · ✅ Post it (ppready.post → bid-hub postjob, via 'p10card') · ✏️ Edit (the 📢 sheet) · ✖ Don't post (ppready.dismiss: archived, kept).
     Nothing reaches the bid site or any sub before ✅ Post it.
   · Told: a 🔔 post on the lead's 💬 thread naming the person (no text). Bid due within 48 hours → the card is urgent and the normal
     staff ping (_lib/jobmsgnotify.js: quiet hours, the person's text-alert row) goes too.
   Tests: tools/tests/test_RESBIDS_fn.mjs (P section)
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function RB(){ return require('./resbids.js'); }
function staffEmail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
const URGENT_MS = 48 * 3600e3;

const _D = {
  now: () => Date.now(),
  lead: async id => require('./prio10.js').leadNow(id),
  people: async () => arr((await require('../portal.js')._core.kvRead(['users'])).users),
  owners: async () => { try { const o = await require('./smsalert.js').loadOwners(); return arr(o).map(x => low(x && (x.email || x))).filter(staffEmail); } catch (e) { return []; } },
  subs: async () => { try { const d = await require('../portal.js')._core.kvRead(['subs']); return arr(d.subs); } catch (e) { return []; } },
  jobs: async () => [],
  post: async msg => { const has = l => l.some(m => m && s(m.id) === msg.id); return require('../portal.js')._core.kvListUpdate('gc_job_messages', l => has(l) ? null : { list: l.concat([msg]), check: has }); },
  ping: (who, b) => require('./jobmsgnotify.js').run(who, b)
};

function ymd(v){ const d = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
function subDue(d){ d = ymd(d); if (!d) return ''; const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - 1); while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10); }
function ourDue(l){ const v = s(l.bidDue || l.dueDate || l.bidDueDate); const d = ymd(v); return { date: d, time: (/T(\d{2}:\d{2})/.exec(v) || [])[1] || '' }; }
function tradesOf(l){ const seen = {}; return arr(l.trades).concat(s(l.tradesSought || l.trade).split(/\s*[,;]\s*/)).map(t => s(t && t.trade ? t.trade : t)).filter(t => t && !seen[low(t)] && (seen[low(t)] = 1)).slice(0, 30); }
function filesOf(l){ return arr(l.files).concat(arr(l.docs)).filter(f => f && /^sb:crm-files\//.test(s(f.ref)) && f.kind !== 'email' && low(f.category || f.cat) !== 'bidform')
  .slice(0, 30).map(f => ({ ref: s(f.ref), name: s(f.name).slice(0, 160) || 'File', type: s(f.type), size: +f.size || 0, kind: 'plans' })); }
function cityOf(l){ return [s(l.city), s(l.state)].filter(Boolean).join(', '); }
function addrOf(l){ const a = s(l.address), out = a ? [a] : []; [s(l.city), s(l.state)].forEach(v => { if (v && low(out.join(', ')).indexOf(low(v)) < 0) out.push(v); }); return out.join(', '); }
/* the subs to invite after ✅ Post it (ticked by default; the reviewer can untick them) */
function matchSubs(subs, trades){
  const want = trades.map(low); if (!want.length) return [];
  return arr(subs).filter(v => v && v.deleted !== true && v.archived !== true && !s(v.mergedInto) && v.isCustomer !== true)
    .filter(v => arr(v.trades).concat(s(v.trade).split(/\s*[,;\/]\s*/)).map(low).some(t => t && want.indexOf(t) >= 0))
    .filter(v => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s(v.email))).slice(0, 12).map(v => ({ name: s(v.company || v.name).slice(0, 80), email: low(v.email), selected: true, trades: arr(v.trades).concat(s(v.trade) ? [s(v.trade)] : []).map(s).filter(Boolean).slice(0, 4) }));
}
/* who gets the card: the person who set 10; an automation → the estimator; none → the Owners */
function recipientOf(l, prio, o, users, owners){
  o = obj(o); const by = s(prio && prio.by), auto = o.auto === true || /^auto\b/i.test(by) || (!by && !s(o.email));
  if (!auto) {
    const me = low(o.email); if (staffEmail(me)) return { to: [me], why: 'set it to 10' };
    const u = arr(users).find(x => x && (low(x.name) === low(by) || low(x.email) === low(by)) && staffEmail(x.email));
    if (u) return { to: [low(u.email)], why: 'set it to 10' };
  }
  const est = low(l.estimatorEmail) || low((arr(users).find(x => x && s(l.estimator) && low(x.name) === low(l.estimator)) || {}).email);
  if (staffEmail(est)) return { to: [est], why: 'the estimator (set to 10 by an automation)' };
  return { to: arr(owners).filter(staffEmail), why: 'the Owners (set to 10 by an automation, no estimator)', admins: true };
}
/* patch BPREADY: the card's fields from the lead alone (_lib/bidready.js fills in the rest) */
function body(l){ const our = ourDue(l); return { title: s(l.name || l.title).slice(0, 200), address: addrOf(l).slice(0, 240), city: cityOf(l), due: subDue(our.date), dueTime: our.time, ourDue: our.date, ourDueTime: our.time,
  scope: s(l.scope || l.desc || l.description || l.notes).slice(0, 20000), trades: tradesOf(l), leadId: s(l.id), pmName: s(l.pm || l.estimator), pmEmail: low(l.pmEmail || l.estimatorEmail) }; }
function build(l, leadId, rcp, subs, now){
  const res = RB().isResidential(l), our = ourDue(l), trades = tradesOf(l), files = filesOf(l), at = new Date(now).toISOString();
  const dueMs = our.date ? Date.parse(our.date + 'T' + (our.time || '17:00') + ':00-06:00') : NaN;
  const urgent = isFinite(dueMs) && dueMs - now <= URGENT_MS;
  const body = { title: s(l.name || l.title).slice(0, 200) || 'Bid job', address: addrOf(l).slice(0, 240), city: cityOf(l), due: subDue(our.date), dueTime: our.time, ourDue: our.date, ourDueTime: our.time,
    scope: s(l.scope || l.desc || l.description || l.notes).slice(0, 20000), trades, visibility: 'private', leadId, residential: res, resMode: res ? 'trades' : '', wholeJob: false,
    pmName: s(l.pm || l.estimator), pmEmail: low(l.pmEmail || l.estimatorEmail) };
  return { id: 'p10:' + leadId, itemId: 'p10:' + leadId, kind: 'p10', state: 'open', mode: 'post', leadId, leadTitle: body.title, jobId: '', estimatorEmail: low(l.estimatorEmail),
    forEmails: rcp.to, forWhy: rcp.why, forAdmins: !!rcp.admins, urgent, bidDue: our.date, body, files, invite: matchSubs(subs, trades),
    counts: { plans: files.length, specs: 0, addenda: 0 }, createdAt: at, updatedAt: at, log: [{ at, what: '⭐ priority 10 → card for ' + rcp.why }] };
}
/* ctx: the 📢 Ready to post store (ppready: get, cas) → { ok, state: 'open'|'exists'|'posted'|'none', id, to, urgent } */
async function create(leadId, o, ctx){
  leadId = s(leadId); o = obj(o); if (!leadId) return { ok: false, code: 400, error: 'Which lead?' };
  let n; try { n = await _D.lead(leadId); } catch (e) { return { ok: false, code: 503, error: 'The lead could not be read — try again.' }; }
  const l = n && n.lead; if (!l) return { ok: false, code: 404, error: 'No such lead.' };
  const pv = +(n.prio && n.prio.v) || 0;
  if (pv < 10 && o.claim !== true) return { ok: true, state: 'none', why: 'not priority 10' };
  /* patch BPREADY (owner 12/28): a commercial lead (or one whose type nobody set) → the admins' card; only an Owner / Admin posts it. Residential: as before */
  if (RB().kindOf(l) !== 'residential') return require('./bidready.js').card(leadId, { asked: o.email ? { email: o.email, name: o.name } : null, lead: l, prio: Math.max(pv, 10) }, ctx);
  const id = 'p10:' + s(l.id || leadId);
  let jobs = []; try { jobs = arr(ctx.jobs ? await ctx.jobs() : await _D.jobs()); } catch (e) { jobs = []; } if (jobs.some(j => j && s(j.crmLeadId) === s(l.id || leadId) && require('./adminpost.js').onPortal(j))) return { ok: true, state: 'posted', why: 'already on the bid portal' };
  const now = _D.now(); let users = [], owners = [], subs = [];
  try { users = await _D.people(); } catch (e) {} try { owners = await _D.owners(); } catch (e) {} try { subs = await _D.subs(); } catch (e) {}
  const rcp = recipientOf(l, n.prio, o, users, owners), d = build(l, s(l.id || leadId), rcp, subs, now);
  let made = false, was = null;
  await ctx.cas(v => { v = obj(v); v.drafts = obj(v.drafts); if (v.drafts[id]) { was = v.drafts[id]; return undefined; } v.drafts[id] = d; made = true; return v; });
  if (!made) return { ok: true, state: 'exists', id, was: s(was && was.state) };
  const out = { ok: true, state: 'open', id, to: rcp.to, urgent: d.urgent };
  /* 🔔 on the lead's thread, naming them; urgent → the normal staff ping too */
  const byE = {}; arr(users).forEach(u => { if (u && u.email) byE[low(u.email)] = u; });
  const notifyL = rcp.to.map(e => ({ id: s(byE[e] && byE[e].id), e, n: s(byE[e] && byE[e].name) || e.split('@')[0], why: 'mention' }));
  const text = (d.urgent ? '⚡ Urgent — bid due within 48 h. ' : '') + '⭐ Priority 10: “' + d.leadTitle + '” is filled in for the bid portal — nothing is posted yet. ✅ Approvals → ✅ Post it / ✏️ Edit / ✖ Don\'t post.';
  const mid = 'M_P10_' + crypto.createHash('sha256').update(id).digest('hex').slice(0, 16), pid = /^[A-Za-z0-9_.:-]{1,80}$/.test(s(l.id)) ? s(l.id) : 'lead:p10';
  try { out.bell = !!(await _D.post({ id: mid, pid, authorId: 'p10card', authorName: '⭐ Priority 10', text, tags: rcp.to.slice(), mentions: notifyL.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: notifyL, at: d.createdAt, source: 'p10card', urgent: d.urgent || undefined }) || {}).ok; } catch (e) { out.bell = false; }
  if (d.urgent && rcp.to.length) { try { out.ping = await _D.ping({ email: 'p10card@portal.invalid', name: '⭐ Priority 10' }, { pid, msgId: mid, text, tags: rcp.to.slice(), head: '⚡ Bid due soon: ' + d.leadTitle, link: site() + '/#approvals', urgent: true }); } catch (e) { out.ping = { ok: false }; } }
  return out;
}
function mine(d, R){ R = obj(R); const me = low(R.email); return !!me && arr(d.forEmails).indexOf(me) >= 0; }
module.exports = { _D, create, build, body, files: filesOf, subDue, recipientOf, matchSubs, mine, URGENT_MS };
