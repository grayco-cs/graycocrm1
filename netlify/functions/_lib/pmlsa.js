/* ============================================================================
   GrayCo — WHO GAVE THE PM THIS LEAD? + LSA LEADS WITH NO PHONE NUMBER (patch PMLSA).   netlify/functions/_lib/pmlsa.js

   Owner 12/18 (screenshots of a PM's phone: "⏰ Google LSA lead JN4G is not rated yet (call 12/16, 1:47 PM · caller number not known)"
   several times a day per lead, and "⏰ BID DUE TODAY" for a bid nobody gave him):
   "Steven is getting too many texts from Lsa and he shouldn't get any leads to him unless they are assigned directly from admin or office
    no pms get automatic leads. He should get assigned lead by whoever assigned him and all Lsa need to have phone numbers or they need to
    automatically be marked not good lead make that a todo for marketing manager to make sure they have numbers or it's bad".

   1. verdict(x, email, c) — is this PM (or estimator) on this lead because a person with the ADMIN or OFFICE role put him there?
        ok:  the assignment record (pmAssign, written by every assign path from now on) names an admin / office person; or the old
             record does (assignedByAdmin, an assignedBy name / e-mail that is an admin / office person); or he took it himself (his own
             claim / GOOD / a PM's own lead — LEADORIGIN: a PM's own lead stays his); an admin's own lead (the owners' alerts unchanged).
        not: set by automation (Auto · …, autoAssignedAt, auto48, a hold the clock released, the 5 PM "sent to the PM"), no record of who
             assigned it, or someone without the admin / office role. Gated by ROLE (people list + gc_staff), never a name.
      Every PM lead alert asks it: the LSA rating steps (lsarate.js), the bid-due text and e-mail (smsalert bidDueText, bid-alerts remind),
      the reach-out reminder (speedText pm24), "assigned to you" for an automatic assignment (bid-alerts notifyAssigned).
   2. The no-phone rule: an LSA lead with no caller number → "📵 No phone number" (noPhone: auto, why, at). LSASENDNOPH (owner 12/28): 30
      minutes after it came in, and nobody has it → a To-Do for the Marketing Manager ROLE (else the office role) "📵 No phone number: mark it
      bad in Google" (the call time and the service only; in the app, never a text). An admin or the office may give it to a PM without a
      number (that closes the To-Do). No rating texts to anyone while it has no number. A number added → the mark clears (kept in
      noPhoneWas), the To-Do closes, the person who has the lead gets an app notice. Nothing is sent to Google or to a customer by this.
   3. The one-time admin tool (⚙ Settings → 🧹 Remove automatic PM assignments): preview / apply / undo. Clears the PM automation set on
      OPEN leads (the Lead Inbox + the Leads list), so they are back in 🙋 Unclaimed; each change logged in gc_kv "gc_pm_autoclean"
      (archive, never purge — undo puts back what nobody changed since). Never a PM's own lead.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function SA(){ return require('./smsalert.js'); }
function LO(){ return require('./lead-origin.js'); }

const LOG_KEY = 'gc_pm_autoclean', TODO = 'LSANOPH_';
const NOPH_LABEL = '📵 No phone number', NOPH_WAIT = 30 * 60e3;   /* LSASENDNOPH: the Google link, the office call log and Google's e-mail are all tried by then */
const OK_ROLES = { admin: 1, office: 1, self: 1, own: 1 };
/* who / what wrote "assigned by" when no person did */
const AUTO_BY = /^(auto\b|automatic|lead inbox|system|crm\b|server|grayco text|lead ?watch|routing|default|google docs|5 ?pm|48)/i;

/* tests swap these */
const _D = {
  now: () => SA()._D.now(),
  people: () => SA()._D.people(),
  inboxCas: fn => SA()._D.kvCas('gc_lead_inbox', fn),
  inboxAll: () => SA()._D.inboxAll(),
  kvGet: k => SA()._D.kvGet(k),
  kvCas: (k, fn) => SA()._D.kvCas(k, fn),
  leadsUpdate: fn => require('./terminate.js')._t.updateRecs('leads', fn),
  leadsRead: async () => { try { const p = await require('./terminate.js')._t.readParts('leads'); return [].concat.apply([], p.map(x => x.list)).filter(x => x && typeof x === 'object'); } catch (e) { return []; } },
  todo: o => SA()._D.officeTask(o),
  done: (ids, why) => SA()._D.tasksDone(ids, why),
  relabel: (id, o) => require('../portal.js')._core.kvListUpdate('gc_office_tasks', l => { const t = l.find(y => y && y.id === id && !y.done); if (!t || t.label === o.label) return null; t.label = o.label; t.note = o.note; t.updatedAt = nowIso(); return { list: l, check: l2 => l2.some(y => y && y.id === id && y.label === o.label) }; }),
  bell: (to, o) => require('./stafftext.js').bell(to, o),
  push: (to, p) => require('./staffpush.js').send(to, p)
};
function nowIso(){ return new Date(_D.now()).toISOString(); }

/* ── the people, by ROLE ── */
async function ctx(pp){
  if (!pp) { try { pp = await _D.people(); } catch (e) { pp = {}; } }
  const c = { admin: {}, office: {}, mm: [], byName: {}, nameOf: {}, pp };
  try { await SA().loadOwners(pp); SA().lsaAdmins().forEach(e => { if (e) c.admin[low(e)] = 1; }); } catch (e) {}
  try { SA()._r.staffList(pp).forEach(p => { if (p.admin) c.admin[low(p.email)] = 1; }); } catch (e) {}
  try { require('./owners.js').admins(arr(pp.users), arr(pp.staff)).forEach(x => { if (x && x.email) c.admin[low(x.email)] = 1; }); } catch (e) {}
  arr(pp.staff).forEach(r => { const e = low(r.email); if (e && r.active !== false && /^admin$/i.test(s(r.role)) && low(r.admin_tier) !== 'executive') c.admin[e] = 1; });
  try { SA()._r.officeEmails(pp).forEach(e => { if (!c.admin[low(e)]) c.office[low(e)] = 1; }); } catch (e) {}
  try { c.mm = require('./mmmsg.js').managers(pp); } catch (e) { c.mm = []; }
  arr(pp.users).forEach(u => { const e = low(u.email), n = low(u.name); if (!e) return; c.nameOf[e] = s(u.name) || e; if (n && !c.byName[n]) c.byName[n] = e; const f = n.split(/\s+/)[0]; if (f && c.byName['first:' + f] === undefined) c.byName['first:' + f] = e; else if (f && c.byName['first:' + f] !== e) c.byName['first:' + f] = ''; });
  arr(pp.staff).forEach(r => { const e = low(r.email), n = low(r.name); if (e && n && !c.byName[n]) c.byName[n] = e; if (e && !c.nameOf[e]) c.nameOf[e] = s(r.name) || e; });
  return c;
}
function roleOfEmail(c, e){ e = low(e); return !e ? '' : c.admin[e] ? 'admin' : c.office[e] ? 'office' : c.mm.some(m => m.email === e) ? 'marketing' : 'staff'; }
/* "Ann Owner (text)" / "ann@x (phone call)" / "Ann" → an e-mail ('' when nobody) */
function emailOfBy(c, by){
  by = s(by).replace(/\s*\((by )?(text|phone call)[^)]*\)\s*$/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (!by) return '';
  const m = /[\w.+-]+@[\w-]+\.[\w.]+/.exec(by); if (m) return low(m[0]);
  const n = low(by); if (c.byName[n]) return c.byName[n];
  const f = c.byName['first:' + n]; return f || '';
}
/* the role of the person a fresh assignment comes from (the assign paths call it) — '' when unknown */
async function roleOf(byEmail, pmEmail){
  byEmail = low(byEmail); if (!byEmail) return '';
  if (pmEmail && low(pmEmail) === byEmail) return 'self';
  const c = await ctx(); return roleOfEmail(c, byEmail);
}
/* the record every assign path writes from now on */
function stamp(pm, by, role, at){ pm = obj(pm); by = obj(by); return { email: low(pm.email), name: s(pm.name), by: s(by.name) || low(by.email), byEmail: low(by.email), role: s(role), at: s(at) || nowIso() }; }

/* a PM's / estimator's own lead (LEADORIGIN: an approved own lead; the old own-lead fields still count — never taken off him) */
function ownLead(x, email, c){
  x = obj(x); let own = false;
  try { own = LO().ownState(x) === 'approved' || LO().legacyOwn(x); } catch (e) { own = false; }
  if (!own && !(x.createdByPm && s(x.holdSkip))) return false;
  let who = ''; try { who = LO().ownPm(x); } catch (e) { who = ''; }
  who = who || s(x.createdByPm);
  if (!who) return true;
  const e = /@/.test(who) ? low(who) : emailOfBy(c, who);
  return !e || e === low(email);
}
function autoMarks(x){
  x = obj(x); const h = obj(x.hold), why = [];
  if (s(x.autoAssignedAt)) why.push('autoAssignedAt');
  if (x.auto48) why.push('auto48');
  if (h.state === 'auto' && (!s(h.doneBy) || low(h.doneBy) === 'auto')) why.push('hold released by the clock');
  if (s(obj(x.lwSent).at)) why.push('sent to the PM by the 5 PM rule');
  if (AUTO_BY.test(s(x.assignedBy))) why.push('assigned by "' + clip(x.assignedBy, 40) + '"');
  if (byPosition(x)) why.push('given by position (app notice only)');
  return why;
}
/* patch CLAIMSTRAIGHT (owner 12/24): a claims@ claim that went straight to the insurance PM (claim-lead.js). It is theirs — but no text, no e-mail says so */
function byPosition(x){ x = obj(x); const pa = obj(x.pmAssign), e = low(x.pmEmail); return pa.role === 'position' && !!s(x.pm) && (e ? e === low(pa.email) : low(x.pm) === low(pa.name)); }
/* → { ok, why, role, by, auto } for this person on this lead (email: the PM / estimator; default the lead's PM) */
function verdict(x, email, c){
  x = obj(x); c = c || { admin: {}, office: {}, mm: [], byName: {}, nameOf: {} };
  email = low(email || x.pmEmail || x.estimatorEmail || x.assigneeEmail);
  if (!email) return { ok: false, why: 'no PM' };
  if (c.admin[email]) return { ok: true, role: 'admin', why: 'an admin (their own alerts are unchanged)' };
  if (ownLead(x, email, c)) return { ok: true, role: 'own', why: 'his own lead' };
  /* PMTEXTONLY (owner 12/18): the role rules he chose (roleassign.js: Mitigation Manager at once, Lead Insurance PM at 2 h, Lead
     Estimator at 48 h) count as assigned — every other automation still does not */
  { const rr = obj(x.roleRule); let RB = null; try { RB = require('./roleassign.js').RULE_BY; } catch (e) { RB = null; }
    if ((s(rr.rule) && low(rr.to) === email) || (RB && RB.test(s(x.assignedBy)) && low(x.pmEmail || x.estimatorEmail) === email)) return { ok: true, role: 'rule', rule: s(rr.rule), why: 'given by the ' + (s(rr.label) || 'role') + ' rule' }; }
  const pa = obj(x.pmAssign);
  if (s(pa.at) && (low(pa.email) === email || (!s(pa.email) && s(pa.name) && emailOfBy(c, pa.name) === email))) {
    const r = s(pa.role) || roleOfEmail(c, pa.byEmail);
    return OK_ROLES[r] ? { ok: true, role: r, by: s(pa.by), why: r === 'self' ? 'he took it himself' : 'assigned by the ' + r } : { ok: false, role: r, by: s(pa.by), why: 'assigned by ' + (r || 'someone') + ' — only the office or an admin assigns leads' };
  }
  /* the GOOD that assigned it (an owner's "GOOD <code> <PM>" text) when the record has no "assigned by" of its own */
  const by = s(x.assignedBy) || (/^(good|pm_good)$/.test(low(x.lsaCheck || obj(x.leadExtra).lsaCheck)) ? s(x.lsaDecidedBy) : ''), auto = autoMarks(x);
  const byE = by && !AUTO_BY.test(by) ? emailOfBy(c, by) : '';
  if (byE) {
    if (byE === email) return { ok: true, role: 'self', by: c.nameOf[byE] || by, why: 'he took it himself' };
    const r = roleOfEmail(c, byE);
    if (r === 'admin' || r === 'office') return { ok: true, role: r, by: c.nameOf[byE] || by, why: 'assigned by the ' + r };
    if (!auto.length) return { ok: false, role: r, by: c.nameOf[byE] || by, why: 'assigned by ' + r + ' — only the office or an admin assigns leads' };
  }
  if (auto.length) return { ok: false, auto: true, why: 'set by automation (' + auto.join(', ') + ')' };
  if (x.assignedByAdmin === true) return { ok: true, role: 'office', why: 'the office / an admin assigned it' };
  return { ok: false, auto: !by, why: by ? 'assigned by "' + clip(by, 40) + '" — not an admin or the office' : 'no record of who assigned it' };
}
/* the same for a bid-alerts entry (it carries the lead's assignment record in .asg) */
function asgOf(it){
  it = obj(it); const o = {};
  ['pm', 'pmEmail', 'estimator', 'estimatorEmail', 'assignedBy', 'lsaCheck', 'lsaDecidedBy', 'assignedAt', 'assignedByAdmin', 'autoAssignedAt', 'auto48', 'hold', 'lwSent', 'pmAssign', 'roleRule', 'pmOwn', 'ownLeadClaim', 'leadSrcCheck', 'ownLead', 'leadIsMine', 'selfGenerated', 'pmSourced', 'commissionSource', 'source', 'leadSource', 'leadSourceTag', 'leadOwner', 'broughtInBy', 'createdByPm', 'holdSkip']
    .forEach(k => { if (it[k] !== undefined && it[k] !== null && it[k] !== '') o[k] = it[k]; });
  return o;
}
/* the people of a list who may get this lead's alert: admins always; anyone else only when verdict() says so */
function allowed(x, emails, c){ return (emails || []).map(low).filter(Boolean).filter(e => verdict(x, e, c).ok); }

/* ── 2. LSA leads with no phone number ── */
function phoneOf(x){ x = obj(x); const ex = obj(x.leadExtra), c = obj(x.contact);
  for (const v of [c.phone, x.phone, ex.phone, ex.callerPhone, ex.lsaPhone, obj(ex.said).phone]) { const p = d10(v); if (p.length === 10) return p; } return ''; }
function isLsa(x){ try { return SA()._r.isLsaLead(x, x); } catch (e) { return false; } }
function openLead(x){ x = obj(x); return !x.stub && !s(x.mergedInto) && !/dismiss|merged|deleted|archived/.test(low(x.status)) && !x.archived && !x.deleted; }
function noPhone(x){ return isLsa(x) && !phoneOf(x); }
/* need(lead, typed, who): a number typed while giving a lead away (📤 Send to PM, 📞 Google calls, "GOOD <code> Pat 901…") is checked and
   saved first → { ok, phone, added }. LSASENDNOPH (owner 12/28: "should be able to send these still without phone") replaces LSANUM (12/23):
   no number typed → { ok: true, phone: '' }, the lead goes without one. */
function findPhone(t){ const m = /(?:^|[^\d])((?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4})(?!\d)/.exec(s(t)); return m ? { phone: d10(m[1]), rest: s(s(t).replace(m[1], ' ')).replace(/\s+/g, ' ') } : null; }
async function need(x, typed, who){
  x = obj(x); if (!noPhone(x)) return { ok: true, phone: phoneOf(x) };
  const ph = d10(typed);
  if (!s(typed)) return { ok: true, phone: '', noPhone: true };
  if (ph.length !== 10) return { ok: false, badPhone: true, error: 'That is not a 10-digit phone number. Fix it, or leave it empty.' };
  const id = s(x.inboxId) || (/^LEADIN-/.test(s(x.id)) ? 'LI-' + s(x.id).slice(7) : s(x.id));
  if (id) { try { await addPhone(id, ph, who); } catch (e) {} }
  return { ok: true, phone: ph, added: true };
}
/* the number came after he was given the lead → an app notice, once; never a second text (LSASENDNOPH). by: who added it (not told himself) */
async function tellPm(x, by){
  x = obj(x); const em = low(x.pmEmail || x.estimatorEmail); if (!em || em === low(by) || !phoneOf(x) || !isLsa(x) || !openLead(x) || handled(x)) return null;
  const at = Date.parse(s(obj(x.pmAssign).at || x.assignedAt)); if (!isFinite(at) || _D.now() - at > 14 * 864e5) return null;   /* an old lead never comes up out of the blue */
  const id = s(x.id), k = 'lsaph:' + id, p = phoneOf(x), title = 'Phone number added for your Google lead', body = '(' + p.slice(0, 3) + ') ' + p.slice(3, 6) + '-' + p.slice(6), link = '#leads&lead=' + encodeURIComponent('LEADIN-' + id.replace(/^LI-/, ''));
  let mine = false; try { await _D.inboxCas(v => { const l = arr(v), y = l.find(z => s(z.id) === id); mine = false; if (!y || low(y.phoneTold) === em) return undefined; y.phoneTold = em; mine = true; return l; }); } catch (e) { mine = false; }
  if (!mine) return null;
  try { await _D.bell([em], { kind: 'lead', key: k, title, body, link }); } catch (e) {}
  try { await _D.push([em], { title, body, url: (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '') + '/' + link, tag: k }); } catch (e) {}
  return { told: em };
}
/* a number typed on the lead's own page is on the CRM's lead only → copied to the Google call it came from */
async function fromLeads(items){
  const w = items.filter(x => openLead(x) && noPhone(x) && (s(obj(x.pmAssign).at) || s(obj(x.noPhone).at))); if (!w.length) return items;
  const by = {}; (await _D.leadsRead()).forEach(l => { const p = phoneOf(l); if (!p) return; [s(l.inboxId), /^LEADIN-/.test(s(l.id)) ? 'LI-' + s(l.id).slice(7) : ''].forEach(k => { if (k) by[k] = p; }); });
  const hit = {}; w.forEach(x => { if (by[s(x.id)]) hit[s(x.id)] = by[s(x.id)]; }); if (!Object.keys(hit).length) return items;
  await _D.inboxCas(v => { const l = arr(v); let ch = false; l.forEach(x => { const p = x && hit[s(x.id)]; if (!p || phoneOf(x)) return; x.contact = Object.assign({}, obj(x.contact), { phone: p }); x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); ch = true; }); return ch ? l : undefined; }).catch(() => {});
  const out = items.map(x => hit[s(x.id)] ? Object.assign({}, x, { contact: Object.assign({}, obj(x.contact), { phone: hit[s(x.id)] }) }) : x);
  for (const x of out) if (hit[s(x.id)] && !s(obj(x.noPhone).at)) await tellPm(x);   /* one marked "no phone number" is told below, when the mark clears */
  return out;
}
/* flagged by this rule and still without a number (what the rating texts ask) */
function flagged(x){ x = obj(x); return !!(obj(x.noPhone).at) && !phoneOf(x); }
function todoText(x){
  const r = SA()._r, ex = obj(x.leadExtra), code = r.lsaCode(x.id), at = r.arrivedOf(x), job = clip(s(ex.lsaJob) || s(ex.service) || s(x.service), 40);
  return { code, label: NOPH_LABEL + ': mark it bad in Google',
    note: [at ? 'Google call ' + r.mdhOf(at) : '', job, code].filter(Boolean).join(' · ') + '. Google gave no number for this caller. Hear the call, then mark it bad in Google, or add the number if it is in the call.' };
}
/* the lead leaves the desk with no number (sendpm.js, "GOOD <code> <PM>"): marked at once, so a number that comes later is noticed */
function markNow(x){ if (!noPhone(x) || s(obj(x.noPhone).at)) return; x.noPhone = markRec(nowIso()); }
function markRec(at){ return { at, auto: true, v: 2, by: 'automatic', label: NOPH_LABEL, why: 'Google LSA gave no caller phone number' }; }
/* Marketing's to-do (the Marketing Manager ROLE, else the office role) — one per lead, the same one again after an undo */
async function giveMkt(list){
  const out = [], c = await ctx(), mm = c.mm.filter(m => m.email);
  for (const x of list) {
    const t = todoText(x), td = { id: TODO + s(x.id), kind: 'lsa_nophone', leadId: s(x.id), code: t.code, prio: 'high', personal: false, addedBy: 'Google LSA (no phone number)', label: t.label, note: t.note, link: s(x.lsaLink || obj(x.leadExtra).lsaLink) };
    if (mm.length) Object.assign(td, { assignees: mm.map(m => m.email), forRole: 'marketing', mmSince: nowIso() }); else Object.assign(td, { assignees: ['office'] });
    let r = null; try { r = await _D.todo(td); } catch (e) { r = { error: s(e && e.message) }; }
    out.push({ id: s(x.id), code: t.code, to: mm.length ? 'marketing' : 'office', todo: !!(r && r.ok) });
  }
  /* one that could not be saved is tried again at the next check · one that was sent or closed in the same second closes */
  const ok = {}, late = []; out.forEach(r => { ok[r.id] = r.todo; });
  if (out.length) await _D.inboxCas(v => { const l = arr(v); let ch = false; late.length = 0;
    l.forEach(x => { const f = obj(x && x.noPhone), id = s(x && x.id); if (ok[id] === undefined) return; if (!s(f.at) || f.mktDone) { if (ok[id]) late.push(TODO + id); return; } if (!ok[id] && s(f.mkt)) { x.noPhone = Object.assign({}, f); delete x.noPhone.mkt; ch = true; } });
    return ch ? l : undefined; }).catch(() => { late.length = 0; });
  if (late.length) { try { await _D.done(late, 'somebody has the lead, or it is closed'); } catch (e) {} }
  return out;
}
const NEW_MS = 30 * 864e5;
/* already handled in Google / marked bad by a person → nothing to raise */
function handled(x){ x = obj(x); const ex = obj(x.leadExtra), c = low(x.lsaCheck || ex.lsaCheck);
  return /^(bad|pm_bad)$/.test(c) || !!s(x.lsaDisputedAt || ex.lsaDisputedAt || x.lsaRatedAt || ex.lsaRatedAt || x.lsaGoogleOkAt || ex.lsaGoogleOkAt); }
/* every 10 minutes (lsarate tick, first). Never a text.
   → marked: no number (at once when somebody has the lead, else after NOPH_WAIT) · given to Marketing once, when nobody has the lead ·
     closed: somebody has it / it is bad / it is closed · cleared: a number came */
async function sweep(items, o){
  o = o || {}; const out = { marked: [], cleared: [], closed: [] }, OP = require('./lsaopen.js');
  items = (items || []).filter(x => x && !x.stub && isLsa(x));
  try { items = await fromLeads(items); } catch (e) {}   /* LSANUM */
  const t = _D.now(), age = x => { const a = SA()._r.arrivedOf(x); return a ? t - a : -1; }, look = {}, over = [], crmHas = {};
  /* the Leads list may know who has a lead before the Google call does */
  const ask = items.filter(x => openLead(x) && noPhone(x) && !handled(x) && !OP.given(x) && age(x) >= NOPH_WAIT && age(x) <= NEW_MS && !obj(x.noPhone).mktDone), C = ask.length ? await OP.crmBy(ask) : {};
  ask.forEach(x => { const l = C[s(x.id)]; if (l && (OP.given(l) || l.deleted || l._deleted || /lost|dead/i.test(s(l.stage)))) crmHas[s(x.id)] = 1; });
  const step = x => {   /* what this lead needs now ('' = nothing) */
    const f = obj(x.noPhone), id = s(x.id), has = OP.given(x) || !!crmHas[id];
    if (s(f.at) && phoneOf(x)) return openLead(x) ? 'clear' : '';
    if (s(f.mkt) && !f.mktDone && (has || handled(x) || !openLead(x))) return 'close';
    if (phoneOf(x) || !openLead(x) || handled(x) || age(x) < 0 || age(x) > NEW_MS) return '';   /* Google's 30-day window: older calls are not raised now */
    if (has) return s(f.at) ? '' : 'mark';
    if (s(f.at) && f.v !== 2) return 'old';   /* marked before 12/28: its to-do is there already — only the words change */
    return age(x) >= NOPH_WAIT && !s(f.mkt) ? 'give' : ''; };
  items.forEach(x => { const k = step(x); if (k === 'close') over.push(s(x.id)); else if (k) look[s(x.id)] = k; });
  for (const id of over) { await OP.closeFor(id, 'somebody has the lead, or it is closed'); out.closed.push(id); }
  if (!Object.keys(look).length) return out;
  const at = nowIso(), mk = [], cl = [], old = [];
  await _D.inboxCas(v => { const l = arr(v); mk.length = cl.length = old.length = 0; let ch = false;
    l.forEach(x => { if (!x || !look[s(x.id)]) return; const k = step(x), f = obj(x.noPhone);
      if (k === 'clear') { x.noPhoneWas = arr(x.noPhoneWas).concat([Object.assign({}, f, { clearedAt: at, clearedBy: s(o.by) || 'a phone number was added' })]).slice(-10); delete x.noPhone; cl.push(x); }
      else if (k === 'mark') x.noPhone = markRec(at);
      else if (k === 'old') { x.noPhone = Object.assign({}, f, { v: 2, mkt: s(f.at), label: NOPH_LABEL }); old.push(Object.assign({}, x)); }
      else if (k === 'give') { x.noPhone = Object.assign(s(f.at) ? Object.assign({}, f) : markRec(at), { mkt: at }); mk.push(Object.assign({}, x)); }
      else return;
      x.rev = (x.rev || 1) + 1; x.updatedAt = at; ch = true; });
    for (let i = 0; i < cl.length; i++) cl[i] = Object.assign({}, cl[i]);
    return ch ? l : undefined; }).catch(() => { mk.length = cl.length = old.length = 0; });
  if (mk.length) out.marked = await giveMkt(mk);
  for (const x of old) { try { await _D.relabel(TODO + s(x.id), todoText(x)); } catch (e) {} }
  for (const x of cl) { try { await _D.done([TODO + s(x.id)], 'the caller\'s number was added'); } catch (e) {} out.cleared.push({ id: s(x.id), code: SA()._r.lsaCode(x.id) }); await tellPm(x, o.byEmail); }
  return out;
}
/* someone adds the caller's number (the office, an admin, the Marketing Manager, or the PM who has the lead) */
async function addPhone(leadId, phone, who){
  leadId = s(leadId); const ph = d10(phone); who = obj(who);
  if (ph.length !== 10) return { ok: false, error: 'A 10-digit phone number, please.' };
  let found = false, had = '';
  await _D.inboxCas(v => { const l = arr(v), x = l.find(y => y && s(y.id) === leadId); found = !!x; if (!x) return undefined;
    had = phoneOf(x); if (had) return undefined;
    x.contact = Object.assign({}, obj(x.contact), { phone: ph }); x.phoneAddedBy = { by: s(who.name) || low(who.email), byEmail: low(who.email), at: nowIso() }; x.rev = (x.rev || 1) + 1; x.updatedAt = nowIso(); return l; }).catch(() => {});
  if (!found) return { ok: false, error: 'Lead not found.' };
  if (had) return { ok: false, error: 'This lead already has a number.' };
  try { await _D.leadsUpdate(l => { if (phoneOf(l) || (s(l.inboxId) !== leadId && s(l.id) !== leadId && s(l.id) !== 'LEADIN-' + leadId.replace(/^LI-/, ''))) return null;   /* LSANUM: the lead on the Leads list has it too */
    return { rec: Object.assign({}, l, { phone: ph }, l.contact && typeof l.contact === 'object' ? { contact: Object.assign({}, l.contact, { phone: ph }) } : {}, { rev: (+l.rev || 1) + 1, updatedAt: nowIso() }), info: 1 }; }); } catch (e) {}
  const items = (await _D.inboxAll()).filter(x => x && s(x.id) === leadId), r = await sweep(items, { by: s(who.name) || low(who.email), byEmail: low(who.email) });
  if (!r.cleared.length && items[0]) await tellPm(items[0], low(who.email));
  return { ok: true, leadId, cleared: r.cleared.length > 0 };
}

/* ── 3. ⚙ Settings → 🧹 Remove automatic PM assignments (admins, by role) ── */
const CLOSED = /^(won|lost|dead|deleted|converted|declined|not\s*bidding|no\s*bid|archived|cancell?ed|closed|dismissed|merged|completed)$/i;
function openRec(x){ x = obj(x); return !x.stub && !x.deleted && !x._deleted && !x.archived && !x.converted && !s(x.mergedInto) && !s(x.pid) && ![x.stage, x.status, x.bidStatus].some(v => CLOSED.test(s(v))); }
const KEEP = ['pm', 'pmEmail', 'assignedBy', 'assignedAt', 'autoAssignedAt', 'auto48', 'hold', 'lwSent', 'assignedTo', 'assignedToEmail', 'pmAssign'];
function target(x, c){
  x = obj(x); if (!openRec(x) || !s(x.pm) && !s(x.pmEmail)) return null;
  let em = low(x.pmEmail); if (!em && s(x.pm)) em = emailOfBy(c, x.pm);
  if (em && c.admin[em]) return null;   /* an admin's own work stays */
  if (ownLead(x, em, c)) return null;   /* LEADORIGIN: a PM's own lead stays with that PM */
  const v = verdict(Object.assign({}, x, { pmEmail: em || x.pmEmail }), em || 'x@unknown', c);
  if (v.ok || !v.auto) return null;   /* only what automation set (or nobody recorded) */
  return { why: v.why, email: em };
}
function rowOf(where, x, t, c){
  const r = SA()._r; return { key: where + ':' + s(x.id), where, id: s(x.id), code: isLsa(x) ? r.lsaCode(where === 'inbox' ? x.id : s(x.inboxId) || x.id) : '', title: clip(s(x.name || x.title) || 'Lead', 70),
    pm: s(x.pm) || c.nameOf[t.email] || '', why: clip(t.why, 120), lsa: isLsa(x) };
}
async function preview(){
  const c = await ctx(), rows = [];
  (await _D.inboxAll()).forEach(x => { if (!x || !/^(new|imported|)$/.test(s(x.status))) return; const t = target(x, c); if (t) rows.push(rowOf('inbox', x, t, c)); });
  (await _D.leadsRead()).forEach(x => { const t = target(x, c); if (t) rows.push(rowOf('lead', x, t, c)); });
  return { ok: true, rows, n: rows.length, last: await lastRun() };
}
async function lastRun(){ let v = null; try { v = obj(await _D.kvGet(LOG_KEY)); } catch (e) { v = {}; } const runs = arr(v.runs); const r = runs.filter(x => !x.undoneAt).slice(-1)[0];
  return r ? { id: r.id, at: r.at, by: r.by, n: arr(r.items).length } : null; }
function clearFields(x, who, at, runId){
  const was = {}; KEEP.forEach(k => { if (x[k] !== undefined) was[k] = JSON.parse(JSON.stringify(x[k])); });
  const y = Object.assign({}, x); ['pm', 'pmEmail', 'assignedBy', 'assignedAt', 'pmAssign'].forEach(k => { y[k] = ''; });
  delete y.autoAssignedAt; delete y.auto48; delete y.hold; delete y.lwSent; if (low(y.assignedTo) === low(x.pm)) { y.assignedTo = ''; y.assignedToEmail = ''; }
  y.pmAutoCleared = { run: runId, at, by: s(who.name) || low(who.email), why: 'automation set this PM — owner 12/18: only the office or an admin assigns leads', was };
  y._fe = Object.assign({}, obj(x._fe)); y._fe.pm = { v: '', at, by: s(who.name) || low(who.email) };   /* a person's value: older copies never put it back */
  y.rev = (+x.rev || 1) + 1; y.updatedAt = at;
  return { y, was };
}
async function apply(keys, who){
  who = obj(who); const want = {}; (keys || []).forEach(k => { want[s(k)] = 1; });
  const c = await ctx(), at = nowIso(), runId = 'PMC' + _D.now().toString(36), items = [];
  await _D.inboxCas(v => { const l = arr(v); let ch = false; items.length = 0;
    l.forEach((x, k) => { if (!x || !want['inbox:' + s(x.id)] || !/^(new|imported|)$/.test(s(x.status)) || !target(x, c)) return;
      const r = clearFields(x, who, at, runId); l[k] = r.y; ch = true; items.push({ where: 'inbox', id: s(x.id), was: r.was }); });
    return ch ? l : undefined; }).catch(() => {});
  const nIn = items.length;
  try { const w = await _D.leadsUpdate(x => { if (!want['lead:' + s(x.id)] || !target(x, c)) return null; const r = clearFields(x, who, at, runId); return { rec: r.y, info: { where: 'lead', id: s(x.id), was: r.was } }; });
    if (w && w.ok) arr(w.infos).forEach(i => items.push(i)); } catch (e) {}
  if (!items.length) return { ok: true, done: 0 };
  await _D.kvCas(LOG_KEY, v => { const st = obj(v); st.runs = arr(st.runs).concat([{ id: runId, at, by: s(who.name) || low(who.email), byEmail: low(who.email), items }]).slice(-50); return st; }).catch(() => {});
  return { ok: true, done: items.length, inbox: nIn, leads: items.length - nIn, run: runId };
}
async function undo(who){
  who = obj(who); let run = null;
  try { const st = obj(await _D.kvGet(LOG_KEY)); run = arr(st.runs).filter(x => !x.undoneAt).slice(-1)[0] || null; } catch (e) { run = null; }
  if (!run) return { ok: false, error: 'Nothing to undo.' };
  const by = {}; arr(run.items).forEach(i => { by[i.where + ':' + i.id] = i; });
  const at = nowIso(); let n = 0; const back = (x, i) => { const pc = obj(x.pmAutoCleared); if (pc.run !== run.id || s(x.pm) || s(x.pmEmail)) return null;   /* given to someone since — that wins */
    const y = Object.assign({}, x, JSON.parse(JSON.stringify(i.was))); y.pmAutoClearedWas = arr(x.pmAutoClearedWas).concat([Object.assign({}, pc, { undoneAt: at, undoneBy: s(who.name) || low(who.email) })]).slice(-10); delete y.pmAutoCleared;
    y._fe = Object.assign({}, obj(x._fe)); y._fe.pm = { v: s(y.pm), at, by: s(who.name) || low(who.email) }; y.rev = (+x.rev || 1) + 1; y.updatedAt = at; return y; };
  await _D.inboxCas(v => { const l = arr(v); let ch = false; l.forEach((x, k) => { const i = x && by['inbox:' + s(x.id)]; if (!i) return; const y = back(x, i); if (y) { l[k] = y; ch = true; n++; } }); return ch ? l : undefined; }).catch(() => {});
  try { const w = await _D.leadsUpdate(x => { const i = by['lead:' + s(x.id)]; if (!i) return null; const y = back(x, i); return y ? { rec: y, info: 1 } : null; }); if (w && w.ok) n += arr(w.infos).length; } catch (e) {}
  await _D.kvCas(LOG_KEY, v => { const st = obj(v); arr(st.runs).forEach(r => { if (r.id === run.id) { r.undoneAt = at; r.undoneBy = s(who.name) || low(who.email); } }); return st; }).catch(() => {});
  return { ok: true, undone: n, run: run.id };
}

module.exports = { need, findPhone, markNow, giveMkt, openLead, NOPH_WAIT, verdict, allowed, asgOf, ctx, roleOf, roleOfEmail, stamp, ownLead, autoMarks, byPosition, phoneOf, noPhone, flagged, sweep, addPhone, preview, apply, undo, target, NOPH_LABEL, TODO, LOG_KEY, AUTO_BY, _D };
