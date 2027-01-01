/* ============================================================================
   GrayCo — READY FOR THE BID PORTAL (patch BPREADY).   netlify/functions/_lib/bidready.js

   Owner 12/28: "Everything need to be auto filled out" … "We can post it but it's only private. It can only be public if there are plans" …
   "Priority 9 we can post too. But approve. Priority 10 go auto doesn't need approve we set it to 10 so that is the approval" …
   "9 needs approval for portal to admin".

   1. A CARD FOR EVERY COMMERCIAL BID. Priority 9 or 10, or a person assigned as estimator, a bid date that is not past, not lost / archived /
      declined → one filled-in card (gc_portal_ready, id 'p10:<lead>', kind 'p10', group 'bid'), made by itself a few at a time, soonest bid
      first. It fills itself in again when the lead changes; what a person typed stays. Not known → "Needs info". Only an Owner / Admin ROLE
      posts it (isAdmin: gc_staff, never a page's word); the bid's estimator fills it in and sees "Waiting for an admin". One grouped notice
      per person per day, plus the 48-hour one.
   2. PRIORITY 10 SET BY AN OWNER / ADMIN IS THE APPROVAL (approve: their signed-in call, kept here with a time). The next run posts it, once
      (a claim, compare-and-set): plans that open → 🌐 public; else 🔒 private, public by itself when they are there. Lowered, archived or
      Undo before the run → nothing. Taken down by a person → never put back by itself. A 10 with no such record (an automation, a PM, an
      estimator, or set before this change) → the card.
   3. NO WORKING PLANS → the admins hear (sweepPlans): grouped, when found, again the next business morning while still so, gone when the plans
      are there. Never takes a job down, never writes to a sub.
   Everything here runs inside bid-alerts.js (every 10 minutes). Residential leads keep their own rules (_lib/resbids.js, _lib/p10card.js).
   Stores (service only): gc_portal_auto { leads: { <lead>: approval }, told }, gc_portal_noplans { jobs, seen }, gc_portal_invok (./inviteok.js).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function P10(){ return require('./prio10.js'); }
function PC(){ return require('./p10card.js'); }
function IOK(){ return require('./inviteok.js'); }   /* patch SUBSORT: the matching subs of a 10 wait for an Admin */
function PUB(){ return require('./planspub.js'); }
function RB(){ return require('./resbids.js'); }
function AP(){ return require('./adminpost.js'); }
function BSF(){ return require('./bsfill.js'); }
function PPR(){ return require('./ppready.js'); }
function SR(){ return require('./staff-role.js'); }
const KEY_A = 'gc_portal_auto', KEY_N = 'gc_portal_noplans';
const MSG_SENT = 'Sent to an admin to approve';
const WAIT_MS = 2 * 60e3, UNSYNCED_MS = 24 * 3600e3, STUCK_MS = 15 * 60e3, NEW_PER_RUN = 10, FILL_PER_RUN = 12, CHECK_PER_RUN = 15, LOOK_AGAIN = 60 * 60e3, OK_FOR = 12 * 3600e3, QUIET_FOR = 60 * 60e3;

const _D = {
  now: () => Date.now(),
  get: k => require('../bid-inbox.js')._lib.kvGet(k),
  cas: (k, f) => require('../bid-inbox.js')._lib.kvCas(k, f),
  ctx: () => require('../bid-inbox.js')._lib.ppReadyCtx(),
  hub: () => require('../subportal.js')._hub,
  crm: async () => require('../portal.js')._core.kvRead(['leads', P10().KEEP, 'users', 'subs', 'gc_tombstones']),
  staff: async () => { const r = await require('../bid-inbox.js')._lib.sb('gc_staff?select=*'); if (!r.ok) throw new Error('gc_staff ' + r.status); return arr(await r.json()); },
  bell: msg => PC()._D.post(msg),
  push: (to, p) => require('./staffpush.js').send(to, p)
};
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function iso(ms){ return new Date(ms).toISOString(); }
function tms(v){ const t = Date.parse(s(v)); return isFinite(t) ? t : 0; }
function ct(ms){ const p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false, weekday: 'short' }).formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; }); return { day: p.year + '-' + p.month + '-' + p.day, hour: +p.hour % 24, wd: p.weekday }; }
function holiday(day){ try { return require('./paydate.js').holidayName(day); } catch (e) { return ''; } }
function md(d){ d = s(d); return /^\d{4}-\d{2}-\d{2}/.test(d) ? +d.slice(5, 7) + '/' + +d.slice(8, 10) : ''; }
function hash(v){ return crypto.createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 16); }
function staffMail(e){ return /^[a-z0-9._%+-]+@(in\.)?grayco-cs\.com$/.test(low(e)); }

/* ── who: the Owner / Admin ROLE, read from the staff list by the signed-in e-mail (throws when it cannot be read) ── */
async function isAdmin(who){
  const e = low(who && who.email); if (!e || (who && who.ok === false)) return false;
  const r = (await _D.staff()).find(x => x && low(x.email) === e);
  if (r && r.active === false) return false;
  return !!(r && SR().isAdminRole(r.role)) || SR().ownerEmails().indexOf(e) > -1;
}
async function admins(){ const l = (await _D.staff()).filter(x => x && x.active !== false && SR().isAdminRole(x.role)).map(x => low(x.email)).concat(SR().ownerEmails()); return l.filter((e, i) => staffMail(e) && l.indexOf(e) === i); }

/* ── is GrayCo bidding this lead? ── */
const GONE = /^(lost|won|converted|archived|dismissed|dead|closed|declined|merged|spam|junk|deleted|void|no bid|not bidding|cancell?ed)\b/i;
function gone(l){ return !l || l.deleted === true || !!l._deleted || !!l.archived || !!s(l.archivedAt) || !!(l.noBid || l.dismissed) || [l.status, l.stage, l.inboxState, l.bidStatus].some(v => GONE.test(s(v))); }
function dueOf(l){ const m = /^(\d{4}-\d{2}-\d{2})/.exec(s(l && (l.bidDue || l.dueDate || l.bidDueDate))); return m ? m[1] : ''; }
function estOf(l){ if (!l) return ''; const h = obj(l.hold); if (s(h.state) === 'held' && (!s(h.field) || s(h.field) === 'estimator') && !s(l.estimatorEmail) && !s(l.estimator)) return ''; return low(l.estimatorEmail) || s(l.estimator); }
function estMail(l, users){ const e = low(l && l.estimatorEmail); if (staffMail(e)) return e; const n = low(l && l.estimator); const u = n ? arr(users).find(x => x && low(x.name) === n) : null; return u && staffMail(u.email) ? low(u.email) : ''; }
function bidding(l, prio, day){ return !gone(l) && RB().kindOf(l) === 'commercial' && dueOf(l) >= day && (prio >= 9 || !!estOf(l)); }
function idsOf(l){ const id = s(l && l.id), out = [id]; if (/^LEADIN-/.test(id)) out.push('LI-' + id.slice(7)); if (s(l && l.inboxId)) out.push(s(l.inboxId)); return out.filter(Boolean); }
function jobsOf(l, jobs){ const ids = idsOf(l).concat(arr(l && l.mergedFrom).map(s).filter(Boolean));   /* a merged lead: the jobs of the leads it took in are its jobs */
  return arr(jobs).filter(j => j && s(j.id) && (ids.indexOf(s(j.crmLeadId)) > -1 || ids.indexOf(s(j.leadInbox && j.leadInbox.id)) > -1)); }
function person(v){ return !!s(v) && !/^(auto|lead-inbox)$/.test(s(v)); }
function wasPut(j){ return !!(j && s(j.archivedReason) !== 'auto' && (s(j.postedAt) || s(j.personOpenedAt) || j.adminPost || (s(j.publishedAt) && person(j.publishedBy)) || (s(j.openedPrivateAt) && !j.autoPrivate && person(j.openedBy)))); }
/* on the portal, or taken down by a person → nothing is made or posted for it by itself */
function putJob(l, jobs){ const J = jobsOf(l, jobs); return J.find(j => AP().onPortal(j)) || J.find(j => /^(archived|deleted)$/i.test(s(j.status)) && wasPut(j)) || null; }
function draftJob(l, jobs){ return jobsOf(l, jobs).find(j => !AP().onPortal(j) && !/^(archived|deleted)$/i.test(s(j.status))) || null; }

/* ── what fills itself in is read by nobody before a 10 posts it, so what is GrayCo's own stays out by itself ──
   files: an estimate, a quote (another sub's price), a proposal, an invoice, a takeoff, a contract, a W-9, an e-mail → held back, named on the card
   (a person can put one in). A drawing set called "pricing set" or "contract drawings" is plans. */
const HOLD_ANY = /\b(estimates?|quot(e|es|ation|ations)|proposals?|invoices?|receipts?|budgets?|prices?|priced|pricing|costs?|costing|take ?-?offs?|mark ?ups?|margins?|change ?orders?|pay ?apps?|payments?|bid ?tabs?|tabulations?|statements?)\b/i;
const HOLD_PAPER = /\b(contracts?|subcontracts?|agreements?|w ?-?9|coi|insurance|certificates?|licen[cs]es?|resumes?|letters?|e ?mails?)\b/i;
const SETNAME = /\b(pricing|price|contract|estimate|proposal) ?(set|drawings?|plans?|documents?|docs?)\b/ig, DRAWN = /\b(plans?|drawings?|blueprints?|elevations?|specs?|specifications?|addend\w*|project manual)\b/i;
function heldBack(f){
  if (!f) return false; if (low(f.vis) === 'staff') return true; const n = (s(f.name) + ' ' + s(f.label)).replace(/\.[a-z0-9]{2,5}\b/ig, ' ').replace(/[_\-.]+/g, ' '), c = (s(f.category) + ' ' + s(f.cat)).replace(/[_\-.\/]+/g, ' ');
  if (/\.(eml|msg|vcf|ics|html?|xlsx?|csv)$/i.test(s(f.name))) return true; const t = n.replace(SETNAME, ' ');
  return HOLD_ANY.test(t) || HOLD_ANY.test(c.replace(SETNAME, ' ')) || ((HOLD_PAPER.test(t) || HOLD_PAPER.test(c)) && !DRAWN.test(n));
}
/* words: no line that says our price or budget, whom to send the bid to, or where the job is posted */
function subText(v){
  return s(v).split('\n').map(line => line.split(/(?<=[.!?;])\s+/).filter(q => {
    if (/[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(q) || /https?:\/\/|\bwww\./i.test(q) || /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/.test(q)) return false;
    if (/^\s*(gc|general contractor|owner|bid ?#|bid number|source|estimator|from grayco[^:]*)\s*:/i.test(q)) return false;
    const money = /[$]\s?\d|\b\d[\d,.]*\s?(k|dollars|usd)\b/i.test(q);
    return !(money && /\b(our|we|grayco|price|pricing|cost|budget|estimated?|value|margin|markup|profit|bid)\b/i.test(q)) && !/\b(our|grayco'?s?)\s+(price|number|cost|budget|margin|markup|estimate|bid (amount|number|price))\b/i.test(q);
  }).join(' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ── the card, filled in from the lead ── */
const FIELDS = ['title', 'address', 'city', 'due', 'dueTime', 'ourDue', 'ourDueTime', 'scope', 'specs', 'trades', 'walk', 'questionsDue', 'contact'];
function blank(v){ return v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); }
function fromLead(l, users, extra){
  const b = PC().body(l); let F = {}; try { F = BSF().fill({ kind: 'lead', id: s(l.id), rec: l }, { leads: [l], users: arr(users), projects: [], estimates: [] }); } catch (e) { F = {}; }
  if (!b.trades.length) b.trades = arr(F.tradesSuggested).slice(0, 20);
  b.scope = subText(s(l.scope) || s(l.desc) || s(l.description) || s(F.scope)).slice(0, 20000);   /* never the lead's notes: those are the staff's own */
  b.address = b.address || s(F.address); b.walk = F.siteWalk || null; b.noWalk = /^(no|none|n\/a|false)$/i.test(s(l.walkthrough)) || l.preBid === false; b.questionsDue = s(F.questionsDue); b.contact = s(l.contactRules || l.bidInstructions).slice(0, 1000);
  b.specs = subText(F.specifications).slice(0, 20000); b.details = {}; ['projectType', 'ownerGc', 'requirements'].forEach(k => { if (F[k]) b.details[k] = F[k]; });
  const keep = {}; arr(l.files).concat(arr(l.docs)).forEach(f => { if (f && heldBack(f)) keep[s(f.ref)] = 1; }); const all0 = PC().files(l), files = all0.filter(f => !keep[f.ref] && !heldBack(f)), held = all0.filter(f => keep[f.ref] || heldBack(f)).slice(0, 20), seen = {}; all0.forEach(f => { seen[f.ref] = 1; }); arr(extra).forEach(f => { if (!seen[s(f.ref)]) { seen[s(f.ref)] = 1; (heldBack(f) ? held : files).push(f); } });
  const all = arr(F.plansLinks), links = all.filter(x => PUB().planLink(x)).slice(0, 6);
  return { body: b, files: files.slice(0, 60), held, links, room: PUB().roomOf({}, l, true) };
}
/* the plan files the plan-room pickup stored for its Lead Inbox item */
async function pickup(l, ctx){ const out = []; if (!ctx || !ctx.files) return out; for (const id of idsOf(l).slice(1)) { let f = []; try { f = await ctx.files(id); } catch (e) { f = []; } PPR().postable(f).forEach(x => out.push({ ref: s(x.ref), name: s(x.name).slice(0, 160), type: s(x.type), size: +x.size || 0, kind: s(x.kind) === 'specs' ? 'specs' : s(x.kind) === 'addenda' ? 'addenda' : 'plans' })); } return out; }
function planJob(b, links){ return { title: b.title, scope: b.scope, plansLinks: arr(links) }; }
async function planState(b, files, links, jobId){ let items = []; if (s(jobId)) { try { items = await _D.hub().plansOf(s(jobId)); } catch (e) { items = []; } } const r = await PUB().check(planJob(b, links), { items, files }); return { state: r.state, why: s(r.why), at: iso(_D.now()) }; }
function planSig(files, links){ return hash([arr(files).map(f => s(f.ref)), arr(links).map(x => s(x.url))]); }
/* what must be there for a post that can go public */
function missing(b, day){ const m = []; if (!s(b.title)) m.push('a title'); if (!s(b.ourDue || b.due) || s(b.ourDue || b.due) < day) m.push(s(b.ourDue || b.due) ? 'a bid date that is not past' : 'the bid date'); if (!s(b.scope) && !arr(b.trades).length) m.push('the scope or the trades'); return m; }
/* every blank, with what to do (never filled with a guess) */
function needs(d, day){
  const b = obj(d.body), n = [], add = (k, l, todo, must) => n.push({ k, l, todo, must: !!must });
  if (!s(b.title)) add('title', 'Job title', 'Type the job name.', 1);
  if (!s(b.ourDue)) add('ourDue', 'Our bid date', 'Look in the invitation, or ask the GC.', 1); else if (s(b.ourDue) < day) add('ourDue', 'Our bid date', 'The date is past. Type the new one.', 1);
  if (!s(b.due)) add('due', 'Subs\' date', 'One business day before our bid date.');
  if (!s(b.scope)) add('scope', 'Scope', 'Copy it from the invitation or the plans.', !arr(b.trades).length);
  if (!arr(b.trades).length) add('trades', 'Trades', 'Pick the trades we need prices on.', !s(b.scope));
  if (!s(b.city) || /^[a-z]{2}$/i.test(s(b.city))) add('city', 'City and state', 'Look on the cover sheet.');
  if (!b.walk && !b.noWalk) add('walk', 'Pre-bid or site visit', 'Look in the invitation: date, or none.');
  if (!s(b.contact) && !s(b.questionsDue)) add('contact', 'Contact rules', 'Who takes questions, and until when?');
  const p = obj(d.plans); if (p.state !== 'ok') add('plans', 'Plans', p.state === 'unsure' ? 'The plans could not be checked just now.' : s(p.why) === 'no plans added yet' ? 'Add the plans.' : 'Add the plans (' + s(p.why) + ').', 1);
  return n;
}
function complete(d, day){ return !needs(d, day).some(x => x.must); }
function nameOf(users, e){ const u = arr(users).find(x => x && low(x.email) === low(e)); return u ? s(u.name) : low(e).split('@')[0]; }

/* a fresh fill put into the card: a field a person typed stays; files a person added stay, ones they took out stay out */
function pour(d, f, o){
  const b = obj(d.body), t = obj(d.touched);
  FIELDS.forEach(k => { if (!t[k]) b[k] = f.body[k] === undefined ? '' : f.body[k]; });
  if (t.ourDue && !t.due && s(b.ourDue)) { b.due = BSF().subDue ? BSF().subDue(b.ourDue) : PC().subDue(b.ourDue); if (t.ourDueTime) b.dueTime = b.ourDueTime; }
  ['details', 'noWalk', 'pmName', 'pmEmail'].forEach(k => { b[k] = f.body[k]; }); b.leadId = f.body.leadId; b.visibility = s(b.visibility) || 'private'; b.residential = false; b.resMode = ''; b.wholeJob = false;
  const off = obj(d.off), seen = {}; d.files = f.files.concat(arr(d.added)).filter(x => { const r = s(x.ref); if (!r || seen[r] || off[r]) return false; seen[r] = 1; return true; }).slice(0, 60);
  d.links = f.links.concat(arr(d.addedLinks)).filter((x, i, a) => a.findIndex(y => s(y.url) === s(x.url)) === i).slice(0, 8);
  d.held = arr(f.held).filter(x => !seen[s(x.ref)]);
  d.body = b; d.room = f.room || null; d.leadTitle = s(b.title) || 'Bid job'; d.bidDue = s(b.ourDue); d.prio = o.prio; d.estimatorEmail = o.est; d.forEmails = arr(o.admins).concat([o.est, s(d.askedBy)]).filter((e, i, a) => e && a.indexOf(e) === i); d.forAdmins = true; d.forWhy = 'an Owner or Admin';
  d.counts = { plans: d.files.length, specs: 0, addenda: 0 }; d.jobId = s(o.jobId);
  const due = tms(b.ourDue ? b.ourDue + 'T' + (s(b.ourDueTime) || '17:00') + ':00-06:00' : ''); d.urgent = !!due && due >= o.now && due - o.now <= PC().URGENT_MS;
  d.leadSig = o.sig; d.seenAt = iso(o.now); return d;
}
function tick(d, subs){   /* matching subs: ticked when the plans are there, a person's own tick wins */
  const P = obj(d.picks), ok = obj(d.plans).state === 'ok'; d.invite = PC().matchSubs(subs, arr(d.body && d.body.trades)).map(x => Object.assign(x, { selected: P[x.email] === undefined ? ok : !!P[x.email] })); return d;
}
function leadSig(l, prio, extra){ return hash([l.updatedAt, l.name, l.title, l.address, l.city, l.state, l.bidDue, l.scope, l.desc, l.description, l.trades, l.estimator, l.estimatorEmail, l.pm, arr(l.files).map(f => f && f.ref), arr(l.docs).map(f => f && f.ref), l.plansLinks, l.plansLink, l.preBid, l.questionsDue, prio, arr(extra).map(f => f.ref)]); }

/* what the 📢 sheet (or an old page, or the bid site) sent → the card's own fields, as that person's */
const B2F = { title: 'title', address: 'address', due: 'due', dueTime: 'dueTime', ourDue: 'ourDue', ourDueTime: 'ourDueTime', scope: 'scope', specs: 'specs', trades: 'trades', city: 'city', walk: 'walk', questionsDue: 'questionsDue', contact: 'contact' };
function cleanVal(k, v){
  if (k === 'trades') return Array.from(new Set(arr(v).map(x => s(x).slice(0, 60)).filter(Boolean))).slice(0, 30);
  if (/^(due|ourDue|questionsDue)$/.test(k)) { const d = s(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d + 'T12:00:00Z')) ? d : ''; }
  if (/Time$/.test(k)) return /^\d{2}:\d{2}$/.test(s(v)) ? s(v) : '';
  if (k === 'walk') { const w = obj(v), d = cleanVal('due', w.date); if (w.none === true) return { none: true }; return d ? { date: d, time: cleanVal('dueTime', w.time), location: s(w.location).slice(0, 240), mandatory: w.mandatory === true } : null; }
  return s(v).slice(0, k === 'scope' || k === 'specs' ? 20000 : k === 'contact' ? 1000 : 240);
}
function put(d, v, who, at){   /* only what the person changed is theirs: the rest keeps filling itself in */
  const b = obj(d.body); d.touched = obj(d.touched); v = obj(v);
  if (v.details && v.details.siteWalk && v.walk === undefined) v = Object.assign({}, v, { walk: v.details.siteWalk }); if (v.details && v.details.questionsDue && v.questionsDue === undefined) v = Object.assign({}, v, { questionsDue: v.details.questionsDue });
  Object.keys(B2F).forEach(k => { if (v[k] === undefined) return; const x = cleanVal(k, v[k]); if (JSON.stringify(blank(x) ? '' : x) === JSON.stringify(blank(b[k]) ? '' : b[k])) return; b[k] = x; if (blank(x)) delete d.touched[k]; else d.touched[k] = { by: low(who.email), at }; });
  if (v.walk !== undefined) delete b.noWalk; if (b.walk && b.walk.none) { b.walk = null; b.noWalk = true; }
  const have = {}; arr(d.files).forEach(f => { have[s(f.ref)] = 1; });
  arr(v.files).forEach(f => { const r = s(f && f.ref); if (!/^sb:crm-files\//.test(r) || low(f.category) === 'bidform') return; if (d.off) delete d.off[r]; if (!have[r]) { have[r] = 1; const x = { ref: r, name: s(f.name).slice(0, 160) || 'File', type: s(f.type), size: +f.size || 0, kind: /^spec/i.test(s(f.category)) ? 'specs' : /^addend/i.test(s(f.category)) ? 'addenda' : 'plans', by: low(who.email) }; d.added = arr(d.added).concat([x]).slice(-60); d.files = arr(d.files).concat([x]); } }); d.held = arr(d.held).filter(f => !have[s(f.ref)]);
  arr(v.links).forEach(x => { if (x && PUB().planLink(x) && !arr(d.links).some(y => s(y.url) === s(x.url))) { const y = { url: s(x.url).slice(0, 1000), label: s(x.label).slice(0, 120) || 'Plans' }; d.addedLinks = arr(d.addedLinks).concat([y]).slice(-8); d.links = arr(d.links).concat([y]); } });
  arr(v.off).forEach(r => { d.off = obj(d.off); d.off[s(r)] = low(who.email); d.files = arr(d.files).filter(f => s(f.ref) !== s(r)); });
  if (v.picks && typeof v.picks === 'object') { d.picks = obj(d.picks); Object.keys(v.picks).slice(0, 40).forEach(e => { d.picks[low(e)] = !!v.picks[e]; }); }
  d.body = b; return d;
}

/* ── one lead → its card. o: { asked: who, values, lead, prio, users, subs, admins, jobs } → { ok, state, id } ── */
async function card(leadId, o, ctx){
  o = o || {}; let n = o.lead ? { lead: o.lead, prio: { v: o.prio } } : null;
  if (!n) { try { n = await PC()._D.lead(leadId); } catch (e) { return { ok: false, code: 503, error: 'The lead could not be read. Try again.' }; } }
  const l = n && n.lead; if (!l) return { ok: false, code: 404, error: 'No such lead.' };
  const id = 'p10:' + s(l.id), now = _D.now(), at = iso(now), who = o.asked || null, pv = +(n.prio && n.prio.v) || 0;
  let users = o.users, subs = o.subs, adm = o.admins, jobs = o.jobs;
  if (!users) { try { users = await PC()._D.people(); } catch (e) { users = []; } } if (!subs) { try { subs = await PC()._D.subs(); } catch (e) { subs = []; } }
  if (!adm) { try { adm = await admins(); } catch (e) { adm = []; } } if (!jobs) { try { jobs = arr(ctx.jobs ? await ctx.jobs() : []); } catch (e) { jobs = []; } }
  const on = putJob(l, jobs); if (on && AP().onPortal(on)) return { ok: true, state: 'posted', why: 'already on the bid portal' };
  const extra = await pickup(l, ctx), f = fromLead(l, users, extra), dj = draftJob(l, jobs), po = { prio: pv, est: estMail(l, users), admins: adm, now, sig: leadSig(l, pv, extra), jobId: s(dj && dj.id) };
  /* the plans are looked at once, outside the save (what a person adds in the same call counts) */
  const tryD = { body: {}, added: arr(o.values && o.values.files), addedLinks: [] }; pour(tryD, f, po); if (o.values) put(tryD, o.values, who || {}, at);
  const cur = obj(obj(await ctx.get()).drafts)[id]; if (cur) { arr(cur.added).forEach(x => { if (!tryD.files.some(y => y.ref === x.ref)) tryD.files.push(x); }); arr(cur.addedLinks).forEach(x => { if (!tryD.links.some(y => y.url === x.url)) tryD.links.push(x); }); tryD.files = tryD.files.filter(x => !obj(cur.off)[s(x.ref)]); }
  const sigP = planSig(tryD.files, tryD.links); let plans = cur && cur.planSig === sigP && obj(cur.plans).state === 'ok' && now - tms(cur.plans.at) < OK_FOR ? cur.plans : null; if (!plans) plans = await planState(tryD.body, tryD.files, tryD.links, po.jobId);
  let out = null, made = false;
  await ctx.cas(v => { v = obj(v); v.drafts = obj(v.drafts); const was = v.drafts[id], again = was && was.state !== 'open'; made = false;
    if (again && !who && was.state !== 'closed') { out = { ok: true, state: was.state === 'posted' ? 'posted' : was.state, id, was: was.state }; return undefined; }   /* a person said Don't post: it stays so */
    let d = was ? Object.assign({}, was) : { id, itemId: id, kind: 'p10', mode: 'post', leadId: s(l.id), createdAt: at, body: {}, log: [] };
    if (!was || again) { made = true; Object.assign(d, { state: 'open' }); ['archived', 'archivedAt', 'dismissedAt', 'dismissedBy', 'told', 'toldUrgent'].forEach(k => { delete d[k]; }); d.log = arr(d.log).concat([{ at, what: who ? 'Asked for by ' + (s(who.name) || low(who.email)) : pv >= 9 ? 'Priority ' + pv + ', filled in' : 'We are bidding it, filled in' }]).slice(-30); }
    d.group = 'bid'; if (who) d.askedBy = low(who.email); pour(d, f, po); if (o.values && who) put(d, o.values, who, at); d.plans = plans; d.planSig = planSig(d.files, d.links); d.updatedAt = at; tick(d, subs); d.leadTitle = s(d.body.title) || 'Bid job'; d.bidDue = s(d.body.ourDue); d.counts.plans = d.files.length;
    v.drafts[id] = d; out = { ok: true, state: made ? 'open' : 'exists', id, was: s(was && was.state), to: d.forEmails, urgent: d.urgent }; return v; });
  return out;
}
/* somebody who may not approve pressed "put it on" (any page, any call) → the card, with what they filled in */
async function ask(who, leadId, values){ let r; try { r = await card(leadId, { asked: who, values }, _D.ctx()); } catch (e) { r = { ok: false, error: s(e && e.message) }; } return r; }
/* the one question for every way ON the portal: old = the job before. → null or { code, error, toAdmin, prio10 } */
/* a job typed in without its lead: the same title and address as a lead we are bidding = that lead */
async function sameLead(v){
  v = obj(v); if (s(v.title).length < 4 || s(v.address).length < 4) return ''; const d = obj(await P10()._D.kv(['leads', P10().KEEP])), day = ct(_D.now()).day;
  const l = arr(d.leads).find(x => x && bidding(x, P10().prioOf(x, d[P10().KEEP], x.id).v, day) && +obj(BSF().score({ title: s(v.title), address: s(v.address) }, { title: s(x.name || x.title), address: BSF().addrJoin(x) })).score >= 85); return l ? s(l.id) : '';
}
/* o.before(leadId): what to keep first (the bid site saves the new job as a hidden draft, so its plans are not lost) */
async function mayOpen(who, old, ref, values, o){
  ref = Object.assign({}, obj(ref)); if (AP().onPortal(old)) return null;
  if (!s(ref.leadId) && !s(ref.inboxItem) && !s(ref.pid)) { let adm = false; try { adm = await isAdmin(who); if (!adm) ref.leadId = await sameLead(values); } catch (e) { return { code: 503, error: 'The staff list could not be read. Try again.' }; } if (adm || !ref.leadId) return null; }
  const g = await P10().gate(who, { leadId: s(ref.leadId), pid: s(ref.pid), job: old, inboxItem: s(ref.inboxItem) }); if (!g || !g.toAdmin) return g;
  if (o && o.before) { try { await o.before(s(ref.leadId)); } catch (e) { return { code: 503, error: 'It could not be saved just now. Try again.' }; } }
  const r = await ask(who, s(ref.leadId) || s(ref.inboxItem), values); if (r && r.ok && !r.id && r.state === 'posted') return { code: 409, error: 'This lead is already on the bid portal. Open that job there.' };
  return r && r.ok ? Object.assign({}, g, { toAdmin: { id: s(r.id), lead: s(ref.leadId) } }) : { code: 503, error: 'It needs an admin\'s approval, and it could not be sent just now. Try again.' };
}
function jobValues(j){ j = obj(j); return { title: j.title, address: j.address, due: j.bidDueDate, dueTime: j.bidDueTime, scope: j.scope, trades: s(j.tradesSought) ? s(j.tradesSought).split(/\s*,\s*/) : undefined }; }
/* the person's own changes on the card (the estimator, an admin) */
async function save(id, R, b, ctx){
  let out = null, need = null; const at = iso(_D.now()), subs = await PC()._D.subs().catch(() => []);
  const v0 = obj(await ctx.get()), d0 = obj(obj(v0.drafts)[s(id)]); if (!d0.id || d0.state !== 'open') return { code: 404, error: 'That card is done.' }; if (d0.group !== 'bid' || !PPR().canSee(d0, R)) return { code: 403, error: 'Not yours to change.' };
  const t = put(JSON.parse(JSON.stringify(d0)), b, R, at), sig = planSig(t.files, t.links); if (sig !== d0.planSig || obj(d0.plans).state !== 'ok') need = await planState(t.body, t.files, t.links, t.jobId);
  await ctx.cas(v => { v = obj(v); v.drafts = obj(v.drafts); const d = v.drafts[s(id)]; if (!d || d.state !== 'open') { out = { code: 404, error: 'That card is done.' }; return undefined; }
    put(d, b, R, at); if (need && planSig(d.files, d.links) === sig) { d.plans = need; d.planSig = sig; } tick(d, subs); d.leadTitle = s(d.body.title) || 'Bid job'; d.bidDue = s(d.body.ourDue); d.updatedAt = at; d.counts.plans = arr(d.files).length;
    d.log = arr(d.log).concat([{ at, what: 'Filled in', by: s(R.title) || 'staff' }]).slice(-30); out = { ok: true, draft: PPR().view(d, R) }; return v; });
  return out;
}
/* a job went on the portal some other way → its card is done */
async function done(leadId, jobId){ const ctx = _D.ctx(), id = 'p10:' + s(leadId), v0 = obj(await ctx.get()); if (!obj(v0.drafts)[id] || v0.drafts[id].state !== 'open') return false; const at = iso(_D.now());
  await ctx.cas(v => { v = obj(v); const d = obj(v.drafts)[id]; if (!d || d.state !== 'open') return undefined; Object.assign(d, { state: 'posted', jobId: s(jobId), postedAt: at, updatedAt: at }); return v; }); return true; }

/* ── ⭐ priority 10 by an Owner / Admin = the approval ── */
async function autoAll(){ return obj(obj(await _D.get(KEY_A)).leads); }
async function approved(leadId){ const r = obj((await autoAll())[s(leadId)]); return /^(waiting|posting|posted)$/.test(s(r.state)); }
async function approve(leadId, who, n, jobs){
  leadId = s(leadId); const l = n && n.lead, now = _D.now(), at = iso(now); let out = null;
  const on = l ? putJob(l, jobs) : null; if (on) return { ok: true, state: AP().onPortal(on) ? 'posted' : 'down', jobId: s(on.id) };
  await _D.cas(KEY_A, v => { v = obj(v); v.leads = obj(v.leads); const w = obj(v.leads[leadId]);
    if (/^(posting|posted)$/.test(s(w.state))) { out = { ok: true, state: 'posted', jobId: s(w.jobId) }; return undefined; }
    if (w.state === 'waiting') { out = { ok: true, state: 'waiting', at: w.at }; return undefined; }
    v.leads[leadId] = { by: low(who.email), name: s(who.name), at, state: 'waiting', seen: { v: +(n && n.prio && n.prio.v) || 0, at: s(n && n.prio && n.prio.at) } };
    const ks = Object.keys(v.leads); if (ks.length > 2000) ks.sort((a, b) => s(v.leads[a].at).localeCompare(s(v.leads[b].at))).slice(0, ks.length - 2000).forEach(k => { if (v.leads[k].state !== 'waiting') delete v.leads[k]; });
    out = { ok: true, state: 'waiting', at, was: +(n && n.prio && n.prio.v) || 0 }; return v; });
  return out;
}
async function undo(leadId, who){
  leadId = s(leadId); const adm = await isAdmin(who); let out = null;
  await _D.cas(KEY_A, v => { v = obj(v); const r = obj(v.leads)[leadId]; if (!r) { out = { ok: true, state: 'none' }; return undefined; }
    if (!adm && low(r.by) !== low(who.email)) { out = { code: 403, error: 'Only an admin stops it.' }; return undefined; }
    if (r.state !== 'waiting') { out = /^post/.test(s(r.state)) ? { code: 409, error: 'It is already on the bid portal. Take it down there.' } : { ok: true, state: r.state }; return undefined; }
    Object.assign(r, { state: 'undone', undoneBy: low(who.email), undoneAt: iso(_D.now()) }); out = { ok: true, state: 'undone' }; return v; });
  return out;
}
/* waiting → what now? (l = the lead on the server, p = its newest priority) */
function verdict(r, l, p, now){
  const t = tms(r.at); if (now - t < WAIT_MS) return 'wait';
  if (l && gone(l)) return 'stopped';
  if (!l) return now - t > UNSYNCED_MS ? 'stopped' : 'wait';
  if (p.v === 10) return tms(p.at) > t + WAIT_MS && !/^auto\b/i.test(s(p.by)) && low(p.by) !== low(r.name) && low(p.by) !== low(r.by) ? 'card' : 'go';   /* somebody else set it again later: that is not this approval */
  if (r.seen && +r.seen.v !== 10 && p.v === +r.seen.v && s(p.at) === s(r.seen.at)) return now - t > UNSYNCED_MS ? 'stopped' : 'wait';   /* the page's own save has not come in yet */
  return 'stopped';
}
async function setRec(leadId, f){ let r = null; await _D.cas(KEY_A, v => { v = obj(v); const x = obj(v.leads)[leadId]; if (!x) return undefined; r = null; if (f(x) === false) return undefined; r = v.leads[leadId]; return v; }); return r; }
function asWho(r){ return { ok: true, email: low(r.by), name: s(r.name), role: 'admin', admin: true, estimator: false, office: false, canInvite: true, canPublic: true, canInviteSubs: true, auto10: true }; }
function jobBody(d, vis, extra){
  const b = obj(d.body), det = Object.assign({}, obj(b.details)); if (b.walk && b.walk.date) det.siteWalk = b.walk; if (s(b.questionsDue)) det.questionsDue = b.questionsDue;
  return Object.assign({ jobId: s(d.jobId), leadId: s(b.leadId || d.leadId), title: s(b.title) || 'Bid job', address: s(b.address) || s(b.city), due: s(b.due), dueTime: s(b.dueTime), ourDue: s(b.ourDue), ourDueTime: s(b.ourDueTime), scope: s(b.scope), specs: s(b.specs), trades: arr(b.trades), visibility: vis,
    filesLeft: arr(d.held).concat(Object.keys(obj(d.off)).map(ref => ({ ref }))), links: arr(d.links), pmName: s(b.pmName), pmEmail: s(b.pmEmail), details: det, files: arr(d.files).map(f => ({ ref: f.ref, name: f.name, type: f.type, size: f.size, category: f.kind === 'specs' ? 'Specs' : f.kind === 'addenda' ? 'Addenda' : 'Plans' })) }, extra || {});
}
async function stampJob(jobId, f){ const H = _D.hub(), r = await H.getRow('jobs', jobId); if (!r || !r.data) return null; const j = Object.assign({}, r.data); if (f(j) === false) return j; await H.upsertRows([H.rowFor('jobs', j)], 'auto10'); return j; }
/* contact rules (whom the GC wants asked): the staff's own note on the job, never on a sub's page */
async function contactNote(jobId, d){ const c = s(obj(d && d.body).contact); if (!c || !s(jobId)) return; const t = 'Contact rules: ' + c; try { await stampJob(s(jobId), j => { if (s(j.internalNotes).indexOf(t) > -1) return false; j.internalNotes = [s(j.internalNotes), t].filter(Boolean).join('\n').slice(0, 8000); }); } catch (e) {} }
async function postOne(leadId, r, l, o, ctx){
  const now = _D.now(), day = ct(now).day, id = 'p10:' + s(l.id), dr = obj(obj(await ctx.get()).drafts)[id], extra = await pickup(l, ctx), dj = draftJob(l, o.jobs);
  const d = dr && dr.state === 'open' ? JSON.parse(JSON.stringify(dr)) : { id, leadId: s(l.id), body: {} };
  pour(d, fromLead(l, o.users, extra), { prio: 10, est: estMail(l, o.users), admins: o.admins, now, sig: '', jobId: s(dj && dj.id) });
  if (s(d.body.ourDue) && d.body.ourDue < day) { d.body.due = ''; }   /* a past date is not put in front of subs */
  const miss = missing(d.body, day), who = asWho(r); const pl = await planState(d.body, d.files, d.links, d.jobId);
  const J = v => ctx.postjob(who, jobBody(d, v, { via: 'auto10' })); let x = await J(!miss.length && pl.state === 'ok' ? 'public' : 'private');
  if (x && x.code && (x.noPlans || x.plansUnsure || /due date/i.test(s(x.error)))) x = await J('private');
  if (!x || x.code || !s(x.jobId)) return { ok: false, error: s(x && x.error) || 'not posted', dup: !!(x && x.duplicate), jobId: s(x && x.existingId) };
  const pub = x.visibility === 'public', okPlans = pub || (pl.state === 'ok' && !x.noPlans);
  const no = miss.concat(okPlans ? [] : ['the plans']);
  await contactNote(x.jobId, d); await stampJob(x.jobId, j => { j.auto10 = { at: iso(now), by: r.by, missing: no }; if (!pub) j.autoPublic = true; });
  const res = { ok: true, jobId: s(x.jobId), pub, missing: no, match: 0, okPlans };
  if (pub) res.match = await inviteCard(res.jobId, o);
  try { await done(l.id, res.jobId); } catch (e) {}
  return res;
}
function toOne(e, users){ const u = arr(users).find(x => x && low(x.email) === e); return { id: s(u && u.id), e, n: s(u && u.name) || e.split('@')[0] }; }
async function tell(key, to, pid, text, p, users, o, noPush){   /* 🔔 in the CRM + the phone push (its own quiet hours and away rule) */
  to = arr(to).filter(staffMail).filter((e, i, a) => a.indexOf(e) === i); if (!to.length) return false; const P = to.map(e => toOne(e, users));
  const msg = Object.assign({ id: 'M_BPR_' + hash(key), pid: /^[A-Za-z0-9_.:-]{1,80}$/.test(s(pid)) ? s(pid) : 'lead:p10', authorId: 'bidready', authorName: 'Bid portal', text, tags: to.slice(), mentions: P.map(x => ({ id: x.id, e: x.e, n: x.n })), notify: P.map(x => ({ id: x.id, e: x.e, n: x.n, why: 'mention' })), at: iso(_D.now()), source: 'bidready', link: s(p && p.url) }, o || {});
  let ok = false; try { ok = !!obj(await _D.bell(msg)).ok; } catch (e) { ok = false; } if (!noPush) { try { await _D.push(to, p); } catch (e) {} } return ok;
}
/* what went on by itself: told to the admin who set the 10, grouped, one notice an hour at most (20 tens in a row are one or two notices, not 20) */
async function later(e, x){ e = low(e); if (!staffMail(e)) return; x.n = s(x.n).slice(0, 120) || 'Bid job'; await _D.cas(KEY_A, v => { v = obj(v); v.pend = obj(v.pend); const l = arr(v.pend[e]).filter(q => !(q.j === x.j && (q.k === x.k || x.k === 'pub'))); l.push(x); v.pend[e] = l.slice(-60); return v; }); }
async function tellAuto(o){
  const now = _D.now(), A = obj(await _D.get(KEY_A)), P = obj(A.pend); let n = 0;
  for (const e of Object.keys(P)) {
    if (!arr(P[e]).length || now - tms(obj(obj(A.told)[e]).auto) < QUIET_FOR) continue; let L = [];
    await _D.cas(KEY_A, v => { v = obj(v); v.told = obj(v.told); L = []; const w = obj(v.told[e]), l = arr(obj(v.pend)[e]); if (!l.length || now - tms(w.auto) < QUIET_FOR) return undefined; L = l; delete v.pend[e]; w.auto = iso(now); v.told[e] = w; return v; });
    if (!L.length) continue; n++; const x = L[0], one = L.length === 1, word = q => word0(q) + (q.k === 'pub' && q.match ? ', ' + q.match + ' matching sub' + (q.match === 1 ? '' : 's') + ', the invite list waits in Approvals' : ''), word0 = q => q.k === 'est' ? 'priority 10' + (s(q.due) ? ', bid due ' + s(q.due) : '') + (arr(q.roles).length ? ', you are the ' + (q.roles[0] === 'est' ? 'Estimator' : 'Project Manager') : '') : q.k === 'same' ? 'was on it already, not posted again' : q.k === 'pub' ? '🌐 public now, the plans are on it' : (q.pub ? '🌐 public' : '🔒 private' + (arr(q.miss).length ? ', still missing: ' + q.miss.join(', ') : '')) + (q.match ? ', ' + q.match + ' matching sub' + (q.match === 1 ? '' : 's') + ', the invite list waits in Approvals' : '');
    await tell('auto|' + e + '|' + iso(now), [e], one ? s(x.id) : '', one ? '📢 “' + x.n + '” on the bid portal: ' + word(x) + '.' : '📢 On the bid portal (' + L.length + '): ' + L.slice(0, 8).map(q => q.n + ' (' + word(q) + ')').join(' · ') + (L.length > 8 ? ' · +' + (L.length - 8) + ' more' : '') + '.',
      { title: 'On the bid portal' + (one ? '' : ' (' + L.length + ')'), body: L.slice(0, 3).map(q => q.n).join(', '), url: site() + (one ? '/#bidportal&job=' + encodeURIComponent(x.j) : '/#bidportal'), tag: 'bpr-auto' }, o.users, one ? { bidJobId: x.j } : {}, L.every(q => q.k === 'est'));   /* an estimator's: 🔔 in the CRM only, as before */
  }
  return n;
}
/* patch SUBSORT: the list of matching subs for a job that just went public with its plans: a card for the Admins, never a send. → how many fit */
async function inviteCard(jobId, o){ try { if (!o.dir) o.dir = await IOK()._D.dir(); const c = await IOK().make(jobId, { plansOk: true, dir: o.dir, leads: o.leads, keep: o.keep }); return c ? c.fit : 0; } catch (e) { return 0; } }   /* the next run makes it (sweep) */
async function jobRowOf(id){ try { const r = await _D.hub().getRow('jobs', s(id)); return r && r.data ? [r.data] : []; } catch (e) { return []; } }
async function sweepAuto(o, ctx){
  const out = { posted: 0, private: 0, stopped: 0, public: 0 }, now = _D.now(), A = await autoAll(), ids = Object.keys(A).filter(k => A[k].state === 'waiting' || (A[k].state === 'posting' && now - tms(A[k].claimAt) > STUCK_MS)).slice(0, 8);
  for (const id of ids) {
    if (o.end && _D.now() > o.end) break; const r = A[id], l = P10().findLead(o.leads, id), p = P10().prioOf(l, o.keep, id);
    const have = l ? putJob(l, o.jobs) : null;
    if (have && r.state === 'posting' && AP().onPortal(have)) {   /* the run before was cut off after the post: finish it (public by itself, the notice) */
      if (!PUB().isPub(have)) { const j = await stampJob(have.id, q => { q.autoPublic = true; q.auto10 = Object.assign({ at: iso(now), by: r.by, missing: [] }, obj(q.auto10)); }); if (j) o.jobs = o.jobs.map(q => s(q.id) === s(j.id) ? j : q); }
      await later(r.by, { k: 'on', id, n: s(l.name || l.title), j: s(have.id), pub: PUB().isPub(have) });
    }
    if (have) { await setRec(id, x => { x.state = AP().onPortal(have) ? 'posted' : 'down'; x.jobId = s(have.id); }); continue; }
    let v = verdict(r, l, p, now); if (v === 'wait') continue;
    if (v === 'go' && (RB().kindOf(l) !== 'commercial' || !(await isAdmin({ email: r.by })))) v = 'card';
    if (v !== 'go') { await setRec(id, x => { if (x.state === 'posted') return false; x.state = v; x.stoppedAt = iso(now); }); if (v === 'stopped') out.stopped++; continue; }
    const claim = crypto.randomBytes(6).toString('hex'), mine = await setRec(id, x => { if (!(x.state === 'waiting' || (x.state === 'posting' && x.claim === r.claim && now - tms(x.claimAt) > STUCK_MS))) return false; x.state = 'posting'; x.claim = claim; x.claimAt = iso(now); });
    if (!mine || mine.claim !== claim) continue;   /* another run has it */
    let x = null; try { x = await postOne(id, r, l, o, ctx); } catch (e) { x = { ok: false, error: s(e && e.message) }; }
    if (!x.ok && x.dup) {   /* the same bid came in twice (two GCs, two leads): its job is on the portal already, or still a draft for a person to look at */
      const live = arr(o.jobs).concat(await jobRowOf(x.jobId)).some(j => j && s(j.id) === x.jobId && AP().onPortal(j)); await setRec(id, y => { y.state = live ? 'posted' : 'card'; if (live) y.jobId = x.jobId; y.error = x.error.slice(0, 200); });
      if (live) await later(r.by, { k: 'same', id, n: s(l.name || l.title), j: x.jobId });
      out.same = (out.same || 0) + 1; continue;
    }
    if (!x.ok) { await setRec(id, y => { y.tries = (+y.tries || 0) + 1; y.error = x.error.slice(0, 200); if (x.jobId) { y.state = 'posted'; y.jobId = x.jobId; } else y.state = y.tries >= 3 ? 'card' : 'waiting'; }); out.failed = (out.failed || 0) + 1; continue; }
    await setRec(id, y => { Object.assign(y, { state: 'posted', jobId: x.jobId, postedAt: iso(now), pub: x.pub }); });
    out.posted++; if (!x.pub) out.private++; const nm = s(l.name || l.title) || 'Bid job';
    await later(r.by, { k: 'on', id, n: nm, j: x.jobId, pub: x.pub, miss: x.missing, match: x.match });
  }
  out.public = await followAuto(o, ctx); out.told = await tellAuto(o);
  return out;
}
/* posted 🔒 private by a 10 → public by itself once what was missing is there (still a 10, still private, no person decided otherwise) */
async function followAuto(o, ctx){
  let n = 0, k = 0; const now = _D.now(), day = ct(now).day, A = await autoAll();
  for (const j of arr(o.jobs)) {
    if (!j || j.autoPublic !== true || !PUB().live(j) || PUB().isPub(j)) continue; if (k >= 6 || (o.end && _D.now() > o.end)) break;
    const id = s(j.crmLeadId), r = A[id], l = P10().findLead(o.leads, id); if (!r || !l || gone(l) || P10().prioOf(l, o.keep, id).v < 10) continue;
    let items = []; try { items = await _D.hub().plansOf(j.id); } catch (e) { continue; }
    const f = fromLead(l, o.users, await pickup(l, ctx)), sig = hash([PUB().sigOf(j, items), planSig(f.files, f.links), f.body.scope, f.body.trades, f.body.ourDue, j.scope, j.tradesSought, j.bidDueDate]);
    if (sig === s(j.auto10 && j.auto10.sig) && now - tms(j.auto10.seenAt) < 6 * 3600e3) continue; k++;
    const b = { jobId: j.id, leadId: id, title: s(j.title) || f.body.title, trades: s(j.tradesSought) ? s(j.tradesSought).split(/\s*,\s*/).filter(Boolean) : f.body.trades, visibility: 'public', via: 'auto10', files: jobBody({ body: {}, files: f.files }, '').files };
    if (!s(j.scope) && f.body.scope) b.scope = f.body.scope; if (!s(j.bidDueDate) && f.body.due && f.body.ourDue >= day) Object.assign(b, { due: f.body.due, dueTime: f.body.dueTime, ourDue: f.body.ourDue, ourDueTime: f.body.ourDueTime }); if (f.links.length && !arr(j.plansLinks).length) b.links = f.links;
    const m = missing({ title: b.title, ourDue: s(j.ourDue) || f.body.ourDue || s(j.bidDueDate), scope: s(j.scope) || b.scope, trades: b.trades }, day); let x = null;
    if (!m.length) { try { x = await ctx.postjob(asWho(r), b); } catch (e) { x = { code: 503 }; } }
    const pub = x && !x.code && x.visibility === 'public'; if (pub) n++;
    await stampJob(j.id, q => { if (pub) { delete q.autoPublic; if (q.auto10) q.auto10.missing = []; } else if (q.auto10) { q.auto10 = Object.assign({}, q.auto10, { sig, seenAt: iso(now), missing: m.concat(x && x.noPlans ? ['the plans'] : !x && arr(q.auto10.missing).indexOf('the plans') > -1 ? ['the plans'] : []) }); } else return false; });
    if (pub) { await setRec(id, y => { y.pub = true; }); await later(r.by, { k: 'pub', id, n: s(j.title), j: s(j.id), match: await inviteCard(s(j.id), o) }); }
  }
  return n;
}

/* ── the cards by themselves ── */
async function sweepCards(o, ctx){
  const now = _D.now(), day = ct(now).day, out = { made: 0, filled: 0, closed: 0 }, D0 = obj(obj(await ctx.get()).drafts), A = await autoAll(), want = [], close = [], fill = [];
  arr(o.leads).forEach(l => { if (!l || !s(l.id)) return; const d = D0['p10:' + s(l.id)]; if (d && d.state !== 'closed') return; const p = P10().prioOf(l, o.keep, l.id).v; if (!bidding(l, p, day) || /^(waiting|posting|posted)$/.test(s(obj(A[s(l.id)]).state)) || putJob(l, o.jobs)) return; want.push({ l, p, due: dueOf(l) }); });
  want.sort((a, b) => a.due.localeCompare(b.due)); const base = { users: o.users, subs: o.subs, admins: o.admins, jobs: o.jobs };
  Object.keys(D0).map(k => D0[k]).filter(d => d && d.kind === 'p10' && d.state === 'open').forEach(d => { const l = P10().findLead(o.leads, d.leadId); if (!l) return; if (RB().kindOf(l) === 'residential') return; const p = P10().prioOf(l, o.keep, l.id).v, on = putJob(l, o.jobs);
    if ((on && AP().onPortal(on)) || gone(l) || (!d.askedBy && !bidding(l, p, day) && RB().kindOf(l) === 'commercial')) close.push({ id: d.id, on });
    else if (d.group !== 'bid' || d.leadSig !== leadSig(l, p, []) && now - tms(d.seenAt) > 9 * 60e3 && s(d.leadUp) !== s(l.updatedAt) || now - tms(d.seenAt) > LOOK_AGAIN) fill.push({ l, p, at: s(d.seenAt) }); });
  if (close.length) await ctx.cas(v => { v = obj(v); close.forEach(c => { const d = obj(v.drafts)[c.id]; if (d && d.state === 'open') { Object.assign(d, { state: c.on ? 'posted' : 'closed', jobId: s(c.on && c.on.id), updatedAt: iso(now) }); out.closed++; } }); return v; });
  fill.sort((a, b) => a.at.localeCompare(b.at));
  for (const x of want.slice(0, NEW_PER_RUN)) { if (o.end && _D.now() > o.end) break; const r = await card(s(x.l.id), Object.assign({ lead: x.l, prio: x.p }, base), ctx); if (r && r.state === 'open') out.made++; }
  for (const x of fill.slice(0, FILL_PER_RUN)) { if (o.end && _D.now() > o.end) break; const r = await card(s(x.l.id), Object.assign({ lead: x.l, prio: x.p }, base), ctx); if (r && r.ok) out.filled++; }
  out.left = Math.max(0, want.length - NEW_PER_RUN); out.told = await tellCards(o, ctx); return out;
}
/* one grouped notice per person per day; the cards due within 48 hours: one grouped notice, at most every 3 hours */
async function tellCards(o, ctx){
  const now = _D.now(), t = ct(now); if (t.hour < 7 || t.hour >= 21) return 0; let n = 0;
  const open = Object.keys(obj(obj(await ctx.get()).drafts)).length ? Object.values(obj((await ctx.get()).drafts)).filter(d => d && d.group === 'bid' && d.state === 'open') : []; if (!open.length) return 0;
  const told = obj(obj(await _D.get(KEY_A)).told), who = {}; open.forEach(d => arr(d.forEmails).forEach(e => { (who[e] = who[e] || []).push(d); }));
  for (const e of Object.keys(who)) {
    const L = who[e].slice().sort((a, b) => (complete(b, t.day) - complete(a, t.day)) || s(a.bidDue || '9999').localeCompare(s(b.bidDue || '9999'))), T = obj(told[e]), fresh = L.filter(d => !obj(d.told)[e]), urg = fresh.filter(d => d.urgent), adm = arr(o.admins).indexOf(e) > -1;
    const day = fresh.length && s(T.day) !== t.day, hot = !day && urg.length && now - tms(T.urgent) > 3 * 3600e3; if (!day && !hot) continue;
    let mine = false; await _D.cas(KEY_A, v => { v = obj(v); v.told = obj(v.told); const x = obj(v.told[e]); mine = false; if (day ? s(x.day) === t.day : s(x.urgent) !== s(T.urgent)) return undefined; if (day) x.day = t.day; if (urg.length) x.urgent = iso(now); v.told[e] = x; mine = true; return v; }); if (!mine) continue;
    const S = hot ? urg : L, ok = S.filter(d => complete(d, t.day)).length, text = (urg.length ? '⚡ Bid due within 48 hours: ' + urg.slice(0, 3).map(d => d.leadTitle).join(', ') + '. ' : '') + '🏗 Ready for the bid portal (' + S.length + '): ' + ok + ' complete, ' + (S.length - ok) + ' need info. ' + (adm ? 'Open Approvals and post them.' : 'Fill in what is missing. An admin posts them.') + ' Soonest: ' + S.slice().sort((a, b) => s(a.bidDue || '9').localeCompare(s(b.bidDue || '9'))).slice(0, 3).map(d => d.leadTitle + (d.bidDue ? ' ' + md(d.bidDue) : '')).join(', ') + '.';
    await tell('cards|' + e + '|' + (hot ? iso(now) : t.day), [e], '', text, { title: urg.length ? 'Bid due soon' : 'Ready for the bid portal (' + S.length + ')', body: S.slice(0, 3).map(d => d.leadTitle).join(', '), url: site() + '/#approvals', tag: 'bpr-cards' }, o.users, urg.length ? { urgent: true } : {}); n++;
    if (urg.length) { try { await PC()._D.ping({ email: 'p10card@portal.invalid', name: 'Bid portal' }, { pid: 'lead:p10', msgId: 'M_BPR_' + hash('cards|' + e + '|' + (hot ? iso(now) : t.day)), text, tags: [e], head: '⚡ Bid due soon: ' + urg[0].leadTitle, link: site() + '/#approvals', urgent: true }); } catch (x) {} }
    const ids = {}; (hot ? urg : L).forEach(d => { ids[d.id] = 1; }); await ctx.cas(v => { v = obj(v); Object.keys(ids).forEach(k => { const d = obj(v.drafts)[k]; if (d) { d.told = obj(d.told); d.told[e] = 1; } }); return v; });
  }
  return n;
}

/* ── open jobs without working plans → the admins ── */
function sellable(j){ return PUB().live(j) && AP().onPortal(j) && !/^(closed|won|lost|awarded)$/i.test(s(j.status)); }
async function sweepPlans(o){
  const now = _D.now(), t = ct(now), st = obj(await _D.get(KEY_N)), seen = obj(st.seen), J = arr(o.jobs).filter(sellable), res = {}; let items = {}, k = 0;
  try { arr(await _D.hub().listRows([_D.hub().eq('collection', 'plans')])).forEach(r => { items[s(r.job_id || r.id)] = arr(r.data && r.data.items); }); } catch (e) { return { skipped: 'the plan lists could not be read' }; }
  const todo = J.map(j => { const sig = PUB().sigOf(j, items[s(j.id)]), w = obj(seen[s(j.id)]); return { j, sig, w, fresh: w.sig === sig && w.state !== 'unsure' && now - tms(w.at) < (w.state === 'ok' ? OK_FOR : LOOK_AGAIN) }; }).sort((a, b) => tms(a.w.at) - tms(b.w.at));
  for (const x of todo) {
    if (x.fresh) { res[x.j.id] = x.w; continue; }
    if (k >= CHECK_PER_RUN || (o.end && _D.now() > o.end)) { if (x.w.sig) res[x.j.id] = x.w; continue; } k++;
    const r = await PUB().check(x.j, { items: items[s(x.j.id)] || [] });
    res[x.j.id] = r.state === 'unsure' && x.w.state ? Object.assign({}, x.w, { sig: x.w.state === 'none' ? x.w.sig : x.sig, state: x.w.state === 'none' ? 'none' : 'unsure', at: iso(now) }) : { sig: x.sig, state: r.state, why: s(r.why), at: iso(now) };   /* a store that does not answer is never "no plans" */
  }
  const bad = J.filter(j => obj(res[j.id]).state === 'none' || (j.autoPublic === true && arr(j.auto10 && j.auto10.missing).length)), was = obj(st.jobs), morning = t.hour >= 7 && t.hour < 18 && !/^S/.test(t.wd) && !holiday(t.day), ready = now - tms(st.toldAt) >= QUIET_FOR;   /* one grouped notice an hour at most, also while a long list is looked at for the first time */
  const say = !ready ? [] : bad.filter(j => { const w = was[j.id]; return !w || !s(w.toldAt) || (morning && s(w.day) !== t.day && s(w.day) < t.day) || (PUB().isPub(j) && !w.pub); });
  let mine = [], cleared = 0;
  await _D.cas(KEY_N, v => { v = obj(v); const old = obj(v.jobs), nx = {}; mine = []; cleared = 0;
    bad.forEach(j => { const w = old[j.id], pub = PUB().isPub(j), e = { since: s(w && w.since) || iso(now), why: s(obj(res[j.id]).state === 'none' ? obj(res[j.id]).why : ''), pub, title: s(j.title).slice(0, 160), due: s(j.bidDueDate).slice(0, 10), ourDue: s(j.ourDue).slice(0, 10), leadId: s(j.crmLeadId), missing: arr(j.auto10 && j.auto10.missing).slice(0, 5), toldAt: s(w && w.toldAt), day: s(w && w.day), n: +(w && w.n) || 0 };
      if (say.some(x => x.id === j.id) && s(w && w.toldAt) === s(was[j.id] && was[j.id].toldAt)) { e.toldAt = iso(now); e.day = t.day; e.n++; mine.push(j); } nx[j.id] = e; });
    cleared = Object.keys(old).filter(id => !nx[id]).length; if (mine.length) { if (s(v.toldAt) !== s(st.toldAt)) { mine.forEach(j => { const w = old[j.id]; Object.assign(nx[j.id], { toldAt: s(w && w.toldAt), day: s(w && w.day), n: +(w && w.n) || 0 }); }); mine = []; } else v.toldAt = iso(now); }
    v.jobs = nx; v.seen = res; v.at = iso(now); return v; });
  if (mine.length) {
    const pub = mine.filter(j => PUB().isPub(j)), line = j => (PUB().isPub(j) ? '🌐 ' : '🔒 ') + s(j.title) + (s(j.bidDueDate) ? ', bid due ' + md(j.bidDueDate) : ', no bid date') + (arr(j.auto10 && j.auto10.missing).length ? ', missing: ' + j.auto10.missing.join(', ') : '');
    const text = (pub.length ? '⚠ Urgent: subs can see ' + pub.length + ' job' + (pub.length === 1 ? '' : 's') + ' without plans. ' : '') + 'On the bid portal without plans (' + mine.length + '): ' + mine.slice().sort((a, b) => PUB().isPub(b) - PUB().isPub(a)).slice(0, 6).map(line).join(' · ') + (mine.length > 6 ? ' · +' + (mine.length - 6) + ' more' : '') + '. Approvals → Add plans' + (pub.length ? ', Make private' : '') + ' or Take down.';
    await tell('noplans|' + iso(now), o.admins, mine.length === 1 ? s(mine[0].crmLeadId) : '', text, { title: pub.length ? 'Urgent: public without plans' : 'No plans on the bid portal', body: mine.slice(0, 3).map(j => s(j.title)).join(', '), url: site() + '/#approvals', tag: 'bpr-noplans' }, o.users, Object.assign({ noPlans: mine.map(j => s(j.id)) }, pub.length ? { urgent: true } : {}));
  }
  return { open: J.length, noPlans: bad.length, told: mine.length, cleared, looked: k };
}
/* the Bid portal tab: → { <job>: { no, why } } from the last look (never a guess) */
async function flags(){ const st = obj(await _D.get(KEY_N)), out = {}; Object.keys(obj(st.seen)).forEach(id => { out[id] = { state: s(st.seen[id].state), why: s(st.seen[id].why) }; }); return out; }

/* ── bid-alerts.js, every 10 minutes ── o: { leads, users } it already read */
async function run(o){
  o = Object.assign({}, o || {}); const out = {}, T0 = _D.now(); o.end = T0 + 7000;
  let d; try { d = obj(await _D.crm()); } catch (e) { return { skipped: 'the CRM could not be read' }; }
  const T = obj(d.gc_tombstones); Object.assign(o, { leads: arr(d.leads).filter(l => l && !T['leads:' + s(l.id)]), keep: d[P10().KEEP], users: arr(d.users), subs: arr(d.subs) }); if (!o.leads.length) return { skipped: 'no leads' };
  const jobs = async () => arr(await _D.hub().listRows([_D.hub().eq('collection', 'jobs')])).map(r => r && r.data).filter(Boolean);
  try { o.jobs = await jobs(); o.admins = await admins(); } catch (e) { return { skipped: 'the bid portal could not be read' }; }
  const ctx = _D.ctx();
  try { out.auto = await sweepAuto(o, ctx); if (out.auto.posted || out.auto.public) o.jobs = await jobs(); } catch (e) { out.auto = { error: s(e && e.message) }; }
  o.end = Math.max(_D.now() + 2000, T0 + 9000); try { out.cards = await sweepCards(o, ctx); } catch (e) { out.cards = { error: s(e && e.message) }; }
  o.end = _D.now() + 4000; try { out.plans = await sweepPlans(o); } catch (e) { out.plans = { error: s(e && e.message) }; }
  o.end = _D.now() + 3000; try { out.invites = await IOK().sweep(o); } catch (e) { out.invites = { error: s(e && e.message) }; }   /* patch SUBSORT: after the look at the plans, no plans = no card */
  return out;
}

/* ── the page: what GET ?planpick=1&ready=1 adds, and its buttons ── */
async function page(R){
  const adm = !!(R && (R.owner || R.adm)), out = { admin: adm, auto: [], noPlans: [], invites: [], inv: null }; const A = await autoAll();
  Object.keys(A).forEach(id => { if (A[id].state === 'waiting' && (adm || low(A[id].by) === low(R.email))) out.auto.push({ leadId: id, at: s(A[id].at), was: +obj(A[id].seen).v || 0 }); });
  if (adm) { const n = obj(obj(await _D.get(KEY_N)).jobs); out.noPlans = Object.keys(n).map(id => Object.assign({ id }, n[id])).sort((a, b) => (b.pub - a.pub) || s(a.due || '9999').localeCompare(s(b.due || '9999'))); out.invites = await IOK().list(); out.inv = await IOK().states(); }
  return out;
}
/* "Post all ready (n)": the priority 10 cards that are complete, one after the other, 🌐 public (they have plans) */
async function postAll(R, ctx){
  const t0 = _D.now(), day = ct(t0).day, L = Object.values(obj(obj(await ctx.get()).drafts)).filter(d => d && d.group === 'bid' && d.state === 'open' && +d.prio >= 10 && complete(d, day)).sort((a, b) => s(a.bidDue).localeCompare(s(b.bidDue))), out = { ok: true, posted: 0, left: 0, failed: [] };
  for (const d of L) { if (_D.now() - t0 > 16000 || out.posted >= 8) { out.left++; continue; } const r = await PPR().post(d.id, R, ctx, { vis: 'public' }); if (r && r.ok) out.posted++; else { if (r && r.code === 403) return r; out.failed.push(d.leadTitle + ': ' + s(r && r.error)); } }
  return out;
}
module.exports = { later, wasPut, KEY_A, KEY_N, MSG_SENT, isAdmin, admins, gone, dueOf, estOf, bidding, putJob, needs, complete, missing, card, ask, mayOpen, jobValues, jobBody, contactNote, heldBack, subText, save, done, approved, approve, undo, verdict, sweepAuto, sweepCards, sweepPlans, run, page, flags, postAll, planState, ct, _D };
