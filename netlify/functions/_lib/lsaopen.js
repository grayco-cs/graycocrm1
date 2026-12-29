/* ============================================================================
   GrayCo — GOOGLE LEADS NOBODY HAS YET (patch LSASENDNOPH).   netlify/functions/_lib/lsaopen.js

   Owner 12/28: "I do need a phone number from Google, but if there isn't one it auto sends to marketing to mark as bad lead no phone number,
   recording needs to be available to hear too, all jobs that do not get assigned in 24 hours from Google LSA get sent back to admin to
   qualify or send to PM."
     tick24(items)       a Google lead nobody was given within 24 hours → ONE Approvals card for the Admin role, once per lead, and one app
                         notification for all of them together (7 AM – 9 PM; no text, no e-mail). It never puts anybody on a lead.
     closeFor(id, why)   somebody has the lead now / it is good / it is bad → that card and Marketing's "no phone number" to-do close
     reopen(id)          an undo → the same card and to-do come back (never a second one)
     markBad / unBad     Marketing's "✓ Marked bad: no phone number" (he marks it in Google; the CRM tells Google nothing) and its undo
     mayHear(who, x)     who may hear a Google call: admins, the office, the Marketing Manager, the PM / APM who has that lead
   By role, never by a person's name. Archive, never delete.
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } if (v && !Array.isArray(v) && Array.isArray(v.v)) v = v.v; return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function SA(){ return require('./smsalert.js'); }
function PL(){ return require('./pmlsa.js'); }
function IB(){ return require('./apprinbox.js'); }
const KEY = 'gc_lsa_open', KIND = 'lsa_unassigned', H = 3600e3, DAY = 24 * H, MAX_AGE = 30 * DAY, FIRST_AGE = 7 * DAY, WHY = 'no phone number', CLR = 'cleared on Leads at risk';
const cleared = l => { try { return require('./lead-watch.js').cleared(l); } catch (e) { return false; } };   /* an admin's ✕ Clear on 🚨 Leads at risk: the row and the card are the same lead — both go */
const now = () => PL()._D.now();
const iso = t => new Date(t == null ? now() : t).toISOString();
const crmId = id => 'LEADIN-' + s(id).replace(/^LI-/, '');
const inbId = id => s(id).replace(/^LEADIN-/, 'LI-');
const cardKey = id => 'lsa24:' + inbId(id);
/* tests swap these */
const _D = {
  addCard: c => IB().addCard(c), resolve: (k, why, by) => IB().resolveCard(k, 'done', why, by), reopenCard: k => IB().reopenCard(k),
  push: (to, p) => require('./staffpush.js').send(to, p)
};
function mark(x){ x = obj(x); return low(x.lsaCheck || obj(x.leadExtra).lsaCheck); }
function bad(x){ x = obj(x); const ex = obj(x.leadExtra); return /^(bad|pm_bad)$/.test(mark(x)) || !!s(x.lsaDisputedAt || ex.lsaDisputedAt) || /lost|dead|declin/i.test(s(x.stage)); }
/* somebody has the lead: a person gave it, he took it, or a rule the owner chose did. One the old automation put on it (5 PM, a released hold) does not count */
function given(x){ x = obj(x); if (!(s(x.pm) || s(x.pmEmail) || s(x.estimator) || s(x.estimatorEmail))) return false;
  if (s(obj(x.roleRule).rule) || PL().byPosition(x) || s(obj(x.pmAssign).at)) return true; return !PL().autoMarks(x).length; }
function open(x){ x = obj(x); return PL().openLead(x) && !s(x.pid) && !/^(won|converted|job)$/i.test(s(x.stage || '')); }
/* the CRM's own copies of these leads, by inbox id (the Leads list may know who has it before the inbox does) */
async function crmBy(items){ const out = {}; if (!items.length) return out; const want = {}; items.forEach(x => { want[s(x.id)] = 1; });
  let l = []; try { l = await PL()._D.leadsRead(); } catch (e) { l = []; }
  l.forEach(y => { [s(y.inboxId), /^LEADIN-/.test(s(y.id)) ? inbId(y.id) : ''].forEach(k => { if (k && want[k]) out[k] = y; }); }); return out; }
/* "12/16, 1:47 PM" · "Roofing — roof repair" / the town — only what we know */
function facts(x){ x = obj(x); const ex = obj(x.leadExtra), r = SA()._r; let t = NaN; try { t = require('./lsarec.js').callAtOf(x); } catch (e) {} if (!isFinite(t)) t = r.arrivedOf(x);
  let city = ''; try { city = require('./lsarate.js').cityOf(x); } catch (e) { city = ''; }
  return { when: t ? r.mdhOf(t) : '', job: clip(s(ex.lsaJob) || s(ex.service) || s(x.service), 40), city: clip(city || s(x.city) || s(ex.city), 30) }; }
function headline(x){ const f = facts(x); return [f.when, [f.job, f.city].filter(Boolean).join(', ')].filter(Boolean).join(' · '); }
function hourC(ms){ return +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); }

/* the first check after this went live: older leads are not raised one by one */
async function since(){ let v = ''; try { v = s(obj(await PL()._D.kvGet(KEY)).since); } catch (e) {} if (v) return Date.parse(v); const at = iso(); try { await PL()._D.kvCas(KEY, x => { const o = obj(x); if (s(o.since)) { v = s(o.since); return undefined; } o.since = at; return o; }); } catch (e) {} return Date.parse(v || at); }

async function tick24(items){
  const t = now(), out = { raised: [], closed: [], told: 0 }, r = SA()._r;
  items = (items || []).filter(x => x && !x.stub && r.isLsaLead(x, x));
  const ripe = x => { const a = r.arrivedOf(x); return !!a && t - a >= DAY && t - a <= MAX_AGE; };
  const up = items.filter(x => s(obj(x.lsa24).at) && !obj(x.lsa24).done), cand = items.filter(x => !s(obj(x.lsa24).at) && ripe(x) && open(x) && !given(x) && !bad(x));
  const shut = items.filter(x => obj(x.lsa24).done && s(obj(x.lsa24).why) === CLR && ripe(x) && open(x));
  if (!up.length && !cand.length && !shut.length) return out;
  const C = await crmBy(up.concat(cand, shut)), over = x => { const l = obj(C[s(x.id)]); return given(x) || given(l) ? 'somebody has it' : bad(x) || bad(l) ? 'marked bad' : !open(x) || (s(l.id) && (!open(l) || l._deleted)) ? 'closed' : cleared(l) ? CLR : s(obj(x.lsa24).at) && s(l.contactedAt) > s(x.lsa24.at) ? 'they were called back' : ''; };
  for (const x of shut) if (!over(x)) await reopen(x.id);   /* something new on a cleared lead: the row is back on Leads at risk, and so is the card */
  for (const x of up) { const why = over(x) || (/^good$/.test(mark(x)) && s(x.lsaDecidedAt) > s(x.lsa24.at) ? 'good lead: it is in Needs assigning' : ''); if (why) { await closeFor(x.id, why); out.closed.push(s(x.id)); } }
  const live = cand.filter(x => !over(x)), first = live.length ? await since() : 0, old = x => { const a = r.arrivedOf(x); return a < first && first - a > FIRST_AGE; };
  const want = {}; live.forEach(x => { if (!old(x)) want[s(x.id)] = 1; });
  const older = live.filter(old).length, mine = [], at = iso(t);
  if (Object.keys(want).length) await PL()._D.inboxCas(v => { const l = arr(v); mine.length = 0;
    l.forEach(x => { if (!want[s(x.id)] || s(obj(x.lsa24).at) || given(x) || bad(x) || !open(x)) return; x.lsa24 = { at, older }; x.rev = (x.rev || 1) + 1; x.updatedAt = at; mine.push(Object.assign({}, x)); });
    return mine.length ? l : undefined; }).catch(() => { mine.length = 0; });
  /* one raised before whose card could not be saved is saved now (the same key: never a second card) */
  const todo = mine.concat(up.filter(x => !obj(x.lsa24).card && out.closed.indexOf(s(x.id)) < 0)), okd = {};
  for (const x of todo) { let c = null; try { c = await _D.addCard(cardOf(x)); } catch (e) { c = null; } if (c && c.ok) { okd[s(x.id)] = 1; if (mine.indexOf(x) >= 0) out.raised.push(s(x.id)); } }
  const h = hourC(t), tell = {}; if (h >= 7 && h < 21) mine.concat(up.filter(x => out.closed.indexOf(s(x.id)) < 0)).forEach(x => { if (!obj(x.lsa24).told) tell[s(x.id)] = 1; });
  const say = [], late = []; if (Object.keys(okd).length || Object.keys(tell).length) await PL()._D.inboxCas(v => { const l = arr(v); let ch = false; say.length = late.length = 0;
    l.forEach(x => { const d = obj(x.lsa24), id = s(x.id); if (d.done && okd[id]) late.push([id, s(d.why)]); if (!s(d.at) || d.done) return; const n = Object.assign({}, d); if (okd[id] && !d.card) n.card = true; if (tell[id] && !d.told && (n.card || okd[id])) { n.told = at; say.push(Object.assign({}, x)); } if (n.card !== d.card || n.told !== d.told) { x.lsa24 = n; ch = true; } });
    return ch ? l : undefined; }).catch(() => { say.length = 0; });
  for (const [id, why] of late) { try { await _D.resolve(cardKey(id), why); } catch (e) {} }   /* sent or marked in the same second the card was made */
  if (say.length) { const c = await PL().ctx(), to = Object.keys(c.admin), base = (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '');
    try { await _D.push(to, { title: say.length === 1 ? 'Google lead nobody took: ' + headline(say[0]) : say.length + ' Google leads nobody took in 24 hours', body: 'Hear the call, send it to a PM, or mark it good or bad.', url: base + '/#inbox=' + encodeURIComponent(say.length === 1 ? 'card:' + cardKey(say[0].id) : ''), tag: 'gc-lsa24' }); out.told = say.length; } catch (e) {} }
  return out;
}
function cardOf(x){ const f = facts(x), ph = PL().phoneOf(x), id = s(x.id), i = require('./lsarec.js').cardInfo(x), older = +obj(x.lsa24).older || 0;
  return { key: cardKey(id), kind: KIND, title: 'Google lead nobody took: ' + (headline(x) || SA()._r.lsaCode(id)), sub: ph ? '' : PL().NOPH_LABEL, roles: ['admin'], risk: 'medium', where: 'Leads', onApprove: 'Marks it a good lead', link: '#leads&lead=' + encodeURIComponent(crmId(id)), handler: 'lsaopen.js',
    meta: { leadId: crmId(id), inboxId: id, code: SA()._r.lsaCode(id), when: f.when, job: f.job, city: f.city, phone: ph, noPhone: !ph, recs: i.recs.map(r => ({ id: r.id, dur: s(r.durLabel) })).slice(0, 5), google: s(obj(i.google).url), link: SA()._r.lsaLinkOf(x), older } }; }
/* "Approve" from an old Approvals page (it has no Good / Bad buttons): good, nobody assigned; "Not now" decides nothing */
async function onInboxDecision(card, dec, who){ if (dec !== 'approved') return { ok: true }; return SA().lsaMark({ leadId: s(obj(card.meta).inboxId), verdict: 'good', noCust: true }, Object.assign({}, obj(who), { admin: true })); }

async function closeFor(id, why, by){
  id = inbId(id); let had = false, mk = false;
  await PL()._D.inboxCas(v => { const l = arr(v), x = l.find(y => s(y.id) === id); had = mk = false; if (!x) return undefined; const a = obj(x.lsa24), n = obj(x.noPhone);
    if (s(a.at) && !a.done) { x.lsa24 = Object.assign({}, a, { done: iso(), why: s(why) }); had = true; } if (s(n.mkt) && !n.mktDone) { x.noPhone = Object.assign({}, n, { mktDone: iso() }); mk = true; }
    return had || mk ? l : undefined; }).catch(() => {});
  if (had) { try { await _D.resolve(cardKey(id), why, by); } catch (e) {} }
  if (mk) { try { await PL()._D.done([PL().TODO + id], clip(why, 80)); } catch (e) {} }
  return { card: had, todo: mk };
}
async function reopen(id){
  id = inbId(id); let c = false, m = null;
  await PL()._D.inboxCas(v => { const l = arr(v), x = l.find(y => s(y.id) === id); c = false; m = null; if (!x || given(x) || bad(x) || !open(x)) return undefined; const a = obj(x.lsa24), n = obj(x.noPhone);
    if (a.done) { x.lsa24 = Object.assign({}, a); delete x.lsa24.done; delete x.lsa24.why; c = true; } if (n.mktDone && !PL().phoneOf(x)) { x.noPhone = Object.assign({}, n); delete x.noPhone.mktDone; m = Object.assign({}, x); }
    return c || m ? l : undefined; }).catch(() => {});
  if (c) { try { await _D.reopenCard(cardKey(id)); } catch (e) {} }
  if (m) { try { await PL().giveMkt([m]); } catch (e) {} }
  return { card: c, todo: !!m };
}

/* ── Marketing's "✓ Marked bad: no phone number" — he did it in Google; here the lead closes as bad, kept, with the reason ── */
const TASKS = ['LSARATE_', 'LSAUNM_', 'LSAMKT_', 'LSA25_', 'LSACHECK_', 'LSAIN_', 'LWASG_'];
const FIELDS = ['lsaCheck', 'lsaReason', 'lsaReasonBy', 'lsaReasonAt', 'lsaDecidedBy', 'lsaDecidedAt', 'lsaVia', 'lsaDisputedAt', 'lsaDisputedBy', 'lostReason', 'lostAt', 'stage', 'stageChangedAt', 'status'];
function closeRec(x, by, at, crm){ const was = {}; FIELDS.forEach(k => { was[k] = x[k] === undefined ? null : x[k]; }); was.exCheck = s(obj(x.leadExtra).lsaCheck); was.exDisputed = s(obj(x.leadExtra).lsaDisputedAt);
  return Object.assign({}, x, { noPhoneBad: { at, by, was }, lsaCheck: 'bad', lsaReason: WHY, lsaReasonBy: by, lsaReasonAt: at, lsaDecidedBy: by, lsaDecidedAt: at, lsaVia: 'app', lsaDisputedAt: at, lsaDisputedBy: by, lostReason: 'LSA — not a real lead (' + WHY + ')',
    leadExtra: Object.assign({}, obj(x.leadExtra), { lsaCheck: 'bad', lsaDisputedAt: at }), rev: (+x.rev || 1) + 1, updatedAt: at }, crm ? { stage: 'Lost', status: 'lost', lostAt: at, stageChangedAt: at } : {}); }
function backRec(x, at){ const w = obj(obj(x.noPhoneBad).was), y = Object.assign({}, x, { leadExtra: Object.assign({}, obj(x.leadExtra), { lsaCheck: s(w.exCheck) || 'pending' }) });
  FIELDS.forEach(k => { if (w[k] === null || w[k] === undefined) delete y[k]; else y[k] = w[k]; }); if (s(w.exDisputed)) y.leadExtra.lsaDisputedAt = w.exDisputed; else delete y.leadExtra.lsaDisputedAt;
  y.noPhoneBadWas = arr(x.noPhoneBadWas).concat([{ at: s(x.noPhoneBad.at), by: s(x.noPhoneBad.by), undoneAt: at }]).slice(-10); delete y.noPhoneBad; y.lsaDecidedAt = at; y.rev = (+x.rev || 1) + 1; y.updatedAt = at; return y; }
const isCrmOf = (l, id) => s(l.inboxId) === id || s(l.id) === crmId(id);
async function row(r){ try { await require('../portal.js')._core.kvListUpdate('gc_lsa_decisions', l => ({ list: l.filter(x => x && s(x.id) !== r.id).concat([r]).slice(-500), check: l2 => l2.some(x => x && s(x.id) === r.id && x.at === r.at) })); } catch (e) {} }
async function markBad(id, who){
  id = inbId(id); who = obj(who); const at = iso(), by = s(who.name) || 'Marketing Manager'; let why = 'Lead not found.', x = null;
  await PL()._D.inboxCas(v => { const l = arr(v), i = l.findIndex(y => s(y.id) === id); x = null; if (i < 0) return undefined; const y = l[i];
    if (s(obj(y.noPhoneBad).at)) { x = y; why = ''; return undefined; } if (PL().phoneOf(y)) { why = 'This lead has a phone number now. Mark it good or bad on the lead.'; return undefined; } if (given(y)) { why = s(y.pm || y.estimator) + ' has this lead now.'; return undefined; }
    if (bad(y)) { why = 'This lead is closed already.'; return undefined; } l[i] = x = closeRec(y, by, at, false); why = ''; return l; }).catch(() => { why = 'Not saved yet, tap again.'; x = null; });
  if (!x) return { ok: false, error: why };
  if (s(x.noPhoneBad.at) !== at) return { ok: true, already: true, leadId: id };
  try { await PL()._D.leadsUpdate(l => isCrmOf(l, id) && !s(l.pid) && !s(obj(l.noPhoneBad).at) ? { rec: closeRec(l, by, at, true), info: 1 } : null); } catch (e) {}
  await row({ id, isLsa: true, good: false, reason: WHY, notes: '', by, byEmail: low(who.email), at, code: SA()._r.lsaCode(id), name: '', phone: '', disputed: true, disputedAt: at, disputedBy: by });
  await closeFor(id, 'marked bad: ' + WHY, by); try { await PL()._D.done([PL().TODO + id].concat(TASKS.map(t => t + id), TASKS.map(t => t + crmId(id))), 'marked bad: ' + WHY); } catch (e) {}
  return { ok: true, leadId: id, code: SA()._r.lsaCode(id), at };
}
async function unBad(id, who){
  id = inbId(id); const at = iso(); let x = null;
  await PL()._D.inboxCas(v => { const l = arr(v), i = l.findIndex(y => s(y.id) === id && s(obj(y.noPhoneBad).at)); x = null; if (i < 0) return undefined; l[i] = x = backRec(l[i], at); return l; }).catch(() => { x = null; });
  if (!x) return { ok: false, error: 'Nothing to undo.' };
  try { await PL()._D.leadsUpdate(l => isCrmOf(l, id) && s(obj(l.noPhoneBad).at) ? { rec: backRec(l, at), info: 1 } : null); } catch (e) {}
  await row({ id, isLsa: true, reopen: true, at, by: s(obj(who).name), byEmail: low(obj(who).email) });
  const r = await reopen(id); return { ok: true, leadId: id, undone: true, todo: r.todo };
}

/* ── who may hear a Google call (call-recording.js) ── */
async function mayHear(who, x){
  who = obj(who); if (who.admin || who.office) return true;
  const me = low(who.email); if (!me) return false; let pp = {}; try { pp = await SA()._D.people(); } catch (e) { return false; }
  if (who.marketing) return true; try { if ((await PL().ctx(pp)).mm.some(m => m.email === me)) return true; } catch (e) {}
  if (!(await SA().lsaPms(pp)).some(p => p.email === me)) return false;   /* PM / assistant PM only: never a superintendent, an estimator or a field person */
  const nm = low((arr(pp.users).find(u => low(u.email) === me) || {}).name), his = y => { y = obj(y); return low(y.pmEmail) === me || (!s(y.pmEmail) && !!nm && low(y.pm) === nm); };
  if (his(x)) return true; return his((await crmBy([x]))[s(x.id)]);
}
module.exports = { KEY, KIND, _D, tick24, cardOf, cardKey, closeFor, reopen, markBad, unBad, mayHear, onInboxDecision, given, facts, headline, crmBy };
