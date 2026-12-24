/* ============================================================================
   GrayCo — WHO WAITS ON A CLAIM (patches INSEND, CLAIMSWITCH).   /insfacts-core.js   One file for the server and the page.

   Owner (12/24): "we also have to make sure we do supplements don't forget them remind us when an adjuster hasn't answered the
   supplements after 14 days"; "don't remind so many things to insurance pms but some things we need to"; "Don't have insurance pm
   guy click I called them don't give him steps he knows what to do".
   1) SUPPLEMENTS THAT WAIT (GCInsFacts.SF): open(claim, …) = went out and have no answer. An answer = somebody marked it (approved,
      partial, denied, answered), the claim is approved or closed since, or an e-mail came in on the claim since that is not from
      GrayCo, not from the customer and no automatic reply · due() = 14 days and more, 28 also for the Senior · cardId = one card per
      supplement and turn (field-auto.js).
   2) THE SHORT LIST, one line per claim, only for: a new claim nobody has contacted by the next workday · an appointment today · an
      adjuster, a TPA or the customer waiting for our answer more than one workday · a supplement with no answer in 14 days · a drying
      job without a reading today · a claim ready to bill or to close. A line is a fact, not a task: it is gone when the fact is gone,
      nobody ticks it. plan.js writes it before 7 AM; the page works it out again whenever it is shown.
   Pure: nothing is read, saved or sent here. By position, never by name.
   ========================================================================== */
(function(root){
'use strict';
/* the shared rules of a claim: the server's file, on the page the same one inside index.html */
function FA(){ return root.GCFA && root.GCFA.closeoutState ? root.GCFA : require('./netlify/functions/_lib/fa-core.js'); }

const EVERY = 14, SENIOR = 28, ANSWERED = /approv|partial|paid|den(y|ied)|reject|answer|cancel|withdrawn/i;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(Boolean) : []; }
function answered(sp){ return ANSWERED.test(s(sp && sp.status)); }
/* an automatic mail (out of office, "we have received your message", not delivered) is no answer: by how it was kept, its subject, or its first words */
const AUTO_SUBJ = /^\s*(re:\s*|fwd?:\s*)*(automatic reply|auto(matic|mated)?[- ]?(reply|response)|out[- ]of[- ](the[- ])?office|away from (the |my )?office|on vacation|undeliver|delivery status|delivery (has )?failed|mail delivery|returned mail|read:|not read:)/i;
const AUTO_TEXT = /\b(this is an? (auto(matic|mated)|auto-generated)|automated (response|reply|message)|(i am|i'm|i’m|i will be|we are) (currently )?(out of (the )?office|away from (the |my )?(office|desk)|on (vacation|leave|pto)))/i;
/* "do not reply to this e-mail" stands under receipts and under real answers: one that says what was decided is the answer */
const NO_REPLY = /\bdo not reply to this (e-?mail|message)/i, DECIDED = /\b(was|were|is|are|has|have|been|we) (been |partially |not )*(approved|denied|declined|rejected)\b/i, NOT_YET = /\b(once|until|if|when|after|unless)\b[^.!?\n]{0,60}\b(approved|denied|declined|rejected)\b/i;
function receipt(t){ t = t.slice(0, 600); return NO_REPLY.test(t.slice(0, 160)) && (!DECIDED.test(t) || NOT_YET.test(t)); }
function automatic(x){ return x.status === 'auto' || x.auto === true || AUTO_SUBJ.test(s(x.subject)) || AUTO_TEXT.test(s(x.text).slice(0, 160)) || receipt(s(x.text)); }
/* mail on this claim since then, from somebody outside who is not the customer */
function reply(inbox, c, p, since){
  const cust = [c.email, c.insuredEmail, p && p.email, p && p.clientEmail].map(low).filter(Boolean);
  return arr(inbox).some(function(x){ const f = low(x && x.from && x.from.email); return !!x && !!x.match && s(x.match.claimId) === s(c.id) && x.status !== 'ignored' && !automatic(x) && Date.parse(s(x.at)) > Date.parse(since) && !!f && !/@grayco-cs\.com$/.test(f) && cust.indexOf(f) < 0; });
}
function open(c, p, outbox, inbox, now){
  if (!c || c.deleted === true || c.phase === 'Closed') return [];
  const co = (c.closeout || {}).supp || {};
  return arr(c.supplements).filter(function(x){ return x && x.deleted !== true && !answered(x); }).map(function(x){
    const mine = s(co.suppId) === s(x.id); if (mine && /^(approved|denied)$/.test(s(co.state))) return null;
    const out = arr(outbox).filter(function(y){ return y && s(y.claimId) === s(c.id) && s(y.refId) === s(x.docId) && s(x.docId) && y.status === 'sent'; }).map(function(y){ return s(y.sentAt); }).filter(Boolean).sort()[0];
    const at = out || s(x.sentAt) || (mine ? s(co.sentAt) : ''); if (!at || !(Date.parse(at) <= now)) return null;
    if (arr(c.phaseHistory).some(function(h){ return h && /^(Approved|Closed)$/.test(s(h.phase)) && Date.parse(s(h.at)) > Date.parse(at); })) return null;
    if (reply(inbox, c, p, at)) return null;
    return { id: s(x.id), docId: s(x.docId), sentAt: at, total: x.total, items: arr(x.items).length, days: Math.floor((now - Date.parse(at)) / 864e5) };
  }).filter(Boolean);
}
function due(c, p, outbox, inbox, now){ return open(c, p, outbox, inbox, now).filter(function(x){ return x.days >= EVERY; }).map(function(x){ return Object.assign(x, { n: Math.floor(x.days / EVERY), senior: x.days >= SENIOR }); }); }
function cardId(id, n){ return 'appr_suppfu_' + s(id) + '_' + n; }

const PH = ['New loss', 'Inspection', 'Estimate written', 'Submitted to carrier', 'Approved', 'Supplement', 'Work', 'Final invoice', 'Depreciation released', 'Closed'];
const WHO = { adj: 'The adjuster', tpa: 'The TPA', cust: 'The customer' };
function live(l){ return arr(l).filter(function(x){ return x.deleted !== true; }); }
function md(v){ const d = new Date(/^\d{4}-\d\d-\d\d$/.test(s(v)) ? v + 'T17:00:00Z' : v); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', timeZone: 'America/Chicago' }); }
function wd(ms){ return new Date(ms).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Chicago' }); }
/* one workday after t: the same hour of the next workday */
function nextWorkday(t){ do { t += 864e5; } while (/Sat|Sun/.test(wd(t))); return t; }
function time(v){ v = s(v); const m = /^(\d{1,2}):(\d\d)$/.exec(v); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : v; }

/* somebody has reached out already: an appointment, a call, text or e-mail, or a note a person typed (owner 12/24: nobody clicks "I called them") */
function touched(l, c){
  return !!(s(c.contactedAt) || s(l.apptDate) || s(l.apptSetAt) || arr(l.activity).some(function(a){ return /call|text|sms|e-?mail|contact|visit|appoint|note/i.test(s(a.type)) && s(a.by) && !/^(crm|system|grayco|claims@|website|auto)/i.test(s(a.by)); }));
}
/* an appointment of today is over an hour after its time (only on the page; the morning list is made before the day starts) */
function over(r, x){ const m = /^(\d{1,2}):(\d\d)/.exec(s(r.time || r.startTime)); if (!m || !x.clock) return false; return x.clock > (+m[1]) * 60 + (+m[2]) + 60; }

/* what one claim (or one insurance lead that has no claim yet) needs this morning: [] = nothing.
   u { claim, job, lead } · x { now, day, contacted(lead), schedule, outbox, inbox, waiting: { claimId: row }, clock (minutes of the day, on the page) } */
function reasons(u, x){
  const c = u.claim || {}, p = u.job || {}, l = u.lead || null, out = [], pid = s(c.projectId || p.id);
  if (l && !x.contacted(l) && !touched(l, c) && !pid && Date.parse(s(l.createdAt || l.created || c.createdAt)) < Date.parse(x.day + 'T05:00:00Z')) out.push('New claim, nobody has contacted the customer yet');
  live(x.schedule).filter(function(r){ return s(r.date).slice(0, 10) === x.day && !/cancel|done|complete/i.test(s(r.status)) && !over(r, x) && (l && s(r.leadId) === s(l.id) || s(r.claimId) && s(r.claimId) === s(c.id) || pid && FA().pidOf(r) === pid && /visit|appoint|inspect|estimat|adjuster|meeting|walk/i.test(s(r.type) + ' ' + s(r.title) + ' ' + s(r.kind))); }).slice(0, 1)
    .forEach(function(r){ out.push('Appointment today' + (s(r.time || r.startTime) ? ' at ' + time(r.time || r.startTime) : '')); });
  if (!u.claim || c.phase === 'Closed') return out;
  const w = (x.waiting || {})[s(c.id)], late = arr(w && w.by).filter(function(b){ return nextWorkday(Date.parse(b.since)) < x.now; }).sort(function(a, b){ return Date.parse(a.since) - Date.parse(b.since); });
  if (late.length) out.push((WHO[late[0].p] || 'Somebody') + ' waits for our answer since ' + md(late[0].since));
  if (live(c.equipment).some(function(e){ return !e.removedAt; }) && !(c.drying && c.drying.completeAt) && !live(c.moisture).some(function(m){ return s(m.date || m.at).slice(0, 10) === x.day; })) out.push('Drying: no reading today');
  const sp = due(c, p, x.outbox, x.inbox, x.now)[0]; if (sp) out.push('Supplement: no answer for ' + sp.days + ' days');
  const i = PH.indexOf(s(c.phase)), coc = live(c.docs).some(function(d){ return d.kind === 'coc' && (d.signedAt || d.signed === true); });
  if (i < PH.indexOf('Final invoice')) { if (s(c.workDoneAt) || coc || /complete|finished/i.test(s(p.status))) out.push('Ready to bill: the work is finished'); }
  else { let st = null; try { st = FA().closeoutState(c, p, { now: x.now }); } catch (e) {} if (st && st.due && !st.open) out.push('Ready to close'); }
  return out;
}
function title(u){ const c = u.claim || {}, p = u.job || {}, l = u.lead || {}; return (s(c.insured) || s(p.client) || s(p.name) || s(l.name || l.title) || 'Claim').slice(0, 50) + (s(c.claimNumber || l.claimNumber) ? ', claim ' + s(c.claimNumber || l.claimNumber) : ''); }
/* the lines of one person. me { name, email } · senior · mine(v) = is it me · o = src + { day, now, contacted, jobBy, leads (open insurance ones) } */
function lines(me, senior, mine, o){
  const x = { now: o.now, day: o.day, contacted: o.contacted, schedule: arr(o.schedule), outbox: arr(o.outbox), inbox: arr(o.inbox), waiting: {} }, out = [], used = {};
  arr(o.waiting).forEach(function(w){ x.waiting[s(w.claimId)] = w; });
  const leadBy = {}; arr(o.leads).forEach(function(l){ leadBy[s(l.id)] = l; });
  live(o.claims).forEach(function(c){
    const p = o.jobBy[s(c.projectId)] || null, l = p ? null : leadBy[s(c.leadId)] || null, pm = s(p && p.pm) || s(c.pm) || s(l && l.pm), free = !pm; if (l) used[s(l.id)] = 1;
    if (c.importedHistory === true || (p && /archived|cancel|lost|dead/i.test(s(p.status)))) return;
    const u = { claim: c, job: p, lead: l }, go = { claim: s(c.id) }; if (p) go.pid = s(p.id);
    if (free ? senior : mine(pm)) { const r = reasons(u, x); if (r.length) out.push({ key: 'insc:' + s(c.id), label: '🛡 ' + title(u) + ': ' + r.join('. '), go: go, lead: l ? s(l.id) : '' }); return; }
    if (senior) { const sp = due(c, p, x.outbox, x.inbox, x.now).filter(function(y){ return y.senior; })[0]; if (sp) out.push({ key: 'insc:' + s(c.id), label: '🛡 ' + title(u) + ': Supplement, no answer for ' + sp.days + ' days (' + pm + ')', go: go }); }
  });
  arr(o.leads).forEach(function(l){ if (used[s(l.id)] || !(s(l.pm) ? mine(s(l.pm)) : senior)) return; const r = reasons({ lead: l }, x); if (r.length) out.push({ key: 'insl:' + s(l.id), label: '🛡 ' + title({ lead: l }) + ': ' + r.join('. '), go: { lead: s(l.id) }, lead: s(l.id) }); });
  return out;
}

const API = { SF: { EVERY, SENIOR, open, due, cardId, answered, reply, automatic }, lines, reasons, nextWorkday, title };
if (typeof module === 'object' && module.exports) module.exports = API; else root.GCInsFacts = API;
})(typeof window !== 'undefined' ? window : globalThis);
