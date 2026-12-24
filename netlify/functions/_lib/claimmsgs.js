/* ============================================================================
   GrayCo: ALL MESSAGES OF ONE INSURANCE CLAIM (patch CLAIMMSGS, owner 12/24).   netlify/functions/_lib/claimmsgs.js
   "All emails from the adjusters, tpas, customers etc will be in insurance tab so he can see all messages for each job no matter who messaged."

   Nothing is copied into a second store and nothing here sends or reminds. It only reads what is there and says who each message is with:
     claims@ in and out (the claim's own notes, gc_claim_inbox, the outbox) · the job's e-mail and text history (comms.js timeline) ·
     texts and team notes (gc_job_messages) · calls (the phone log, by number) · the customer's portal messages (only counted here; the
     thread itself comes from portal-access.js).
   p = who it is with:  adj the adjuster / carrier · tpa the program · cust the customer · sub a sub · team only us · other
   list(d, c)        the lines of one claim, newest first
   open(d, c, L)     the messages nobody has answered: { n, since, by: [{ p, n, since, name, way }] } or null
   waiting(o)        the same for every open claim → [{ claimId, projectId, claimNumber, insured, pm, n, since, by }], longest wait first
                     o.who = a signed-in person: only the claims he may work on (the rule of claims@, claimsend.js mayRole)
   Unanswered = it came in by e-mail, text or portal in the last 30 days and nobody wrote to that side after it, by any way the CRM can see, called
   them (the claim's quick notes, the job's call log) or tapped "No reply needed". Mail nobody can answer (no-reply addresses) never counts.
   ========================================================================== */
'use strict';
const DAYS = 30, OURS = /@([a-z0-9-]+\.)*grayco-cs\.com$/i, FREE = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|protonmail|proton|gmx|mail|zoho|yandex|charter|cox)\.[a-z.]+$/i;
const NOREPLY = /^(no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster|auto[a-z-]*)[@+._-]/i, PROGRAM = /@([a-z0-9-]+\.)*(xactanalysis|xactware|verisk|cotality|ngsuite|nextgearsolutions|contractorconnection|alacritysolutions|alacrity|codeblue|codeblue360|accuserve|sedgwick)\.[a-z.]+$/i;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
const mails = v => (s(v).match(/[^\s,;<>"']+@[^\s,;<>"']+/g) || []).map(low), dom = e => low(e).split('@')[1] || '', ms = v => { const t = Date.parse(s(v)); return isNaN(t) ? 0 : t; };
const CM = () => require('./claimmail.js'), CL = () => require('./claimsend.js');
const isOpen = c => !!c && !!c.id && c.deleted !== true && !/closed/i.test(s(c.phase)), jobOf = (d, c) => s(c.projectId) ? arr(d.projects).find(p => s(p.id) === s(c.projectId)) || null : null;
/* a claim number in the words of a message: letters and digits only, at least 5 long, not in the middle of a longer number */
function numIn(no, text){ const k = low(no).replace(/[^a-z0-9]/g, ''); if (k.length < 5) return false; return new RegExp('(^|[^a-z0-9])' + k.split('').join('[\\s-]?') + '($|[^a-z0-9])', 'i').test(s(text)); }

function sides(d, c, p){
  const a = c.adjuster || {}, k = c.deskAdjuster || {}, i = c.ia || {}, L = c.links || {}, st = d.gc_integration_settings && typeof d.gc_integration_settings === 'object' ? d.gc_integration_settings : {}, P = p || {};
  const cust = p ? require('./portalanswer.js').custOf(d, p) : { mails: [], phones: [] }, set = l => new Set([].concat.apply([], l.map(mails))), ph = l => new Set(l.map(d10).filter(x => x.length === 10));
  const subs = arr(d.subs).concat(arr(d.vendors));
  const o = { adj: set([a.email, k.email, i.email, c.carrierEmail, c.claimsEmail]), tpa: set([(L.dash || {}).email, (L.xa || {}).email, (L.email || {}).to, ((st.programs || {}).email || {}).to, (c.programContact || {}).email]),
    cust: new Set(cust.mails.concat(mails(c.insuredEmail), mails(P.clientEmail))), sub: set([].concat.apply([], subs.map(x => [x.email, x.email2, x.contactEmail]))),
    phAdj: ph([a.phone, k.phone, i.phone, c.carrierPhone]), phCust: new Set(cust.phones.concat([d10(c.insuredPhone)]).filter(x => x.length === 10)), phSub: ph([].concat.apply([], subs.map(x => [x.phone, x.cell, x.mobile]))), names: {} };
  [[a, 'adjuster'], [k, 'desk adjuster'], [i, 'adjuster']].forEach(x => { if (s(x[0].email)) o.names[low(x[0].email)] = s(x[0].name); if (d10(x[0].phone)) o.names[d10(x[0].phone)] = s(x[0].name); });
  o.adj.forEach(e => { o.tpa.delete(e); o.cust.delete(e); }); (Array.isArray(c.recipients) ? c.recipients : []).forEach(v => mails(v).forEach(e => { if (!OURS.test(e) && !o.cust.has(e) && !o.tpa.has(e)) o.adj.add(e); }));   /* picked by hand on the claim */ o.custName = s(c.insured) || s(P.client) || 'Customer'; return o;
}
/* carrier = it came through claims@: somebody we do not know there is on the carrier's side, never the customer's */
function sideOf(S, e, carrier){
  e = low(e); if (!e) return ''; if (OURS.test(e)) return 'team';
  if (S.cust.has(e)) return 'cust'; if (S.adj.has(e)) return 'adj'; if (S.tpa.has(e)) return 'tpa'; if (S.sub.has(e)) return 'sub'; if (PROGRAM.test(e)) return 'tpa';
  const m = dom(e); if (m && !FREE.test(e)) { if (Array.from(S.tpa).some(x => dom(x) === m)) return 'tpa'; if (Array.from(S.adj).some(x => dom(x) === m)) return 'adj'; }
  return carrier ? 'adj' : 'other';
}
const first = (l, order) => order.find(x => l.indexOf(x) >= 0) || '', ORDER = ['adj', 'tpa', 'cust', 'sub', 'other', 'team'];
const TALKED = { adj: /^(talked to|met|called|spoke (to|with)) the adjuster/i, cust: /^(homeowner updated|(talked to|met|called|spoke (to|with)) the (homeowner|customer))/i };

function list(d, c){
  const p = jobOf(d, c), S = sides(d, c, p), pid = s(c.projectId), out = [], inbox = {}, notes = arr(c.notes).filter(n => n.deleted !== true), box = arr(d.gc_integration_outbox).filter(x => s(x.claimId) === s(c.id) && x.deleted !== true), byRef = {};
  const push = o => { o.ps = o.ps && o.ps.length ? o.ps : [o.p]; out.push(o); };
  arr(d.gc_claim_inbox).forEach(x => { if (x.match && s(x.match.claimId) === s(c.id) && /^(matched|applying|applied)$/.test(s(x.status)) && x.deleted !== true) inbox[s(x.id)] = x; });
  const docsOf = id => arr(c.docs).filter(f => f.deleted !== true && s(f.id).indexOf('D-' + id + '-') === 0).map(f => ({ name: s(f.name), ref: s(f.ref), type: s(f.type) }));
  /* 1. claims@ in */
  const mailIn = (id, at, from, subject, text, files, x, to) => { const e = low(from && from.email), out1 = OURS.test(e), rc = arr0(to).filter(z => z && !OURS.test(z)), ps = out1 ? rc.map(z => sideOf(S, z, true)) : [sideOf(S, e, true)];
    push({ id: 'N-' + id, at: s(at), way: 'email', box: 'claims', dir: out1 ? 'out' : 'in', p: first(ps, ORDER) || 'team', ps, who: s(from && from.name).replace(/\s*\(sender not confirmed\)$/i, '') || e, mail: e, to: out1 && rc.length ? rc : ['claims@grayco-cs.com'], subject: s(subject), text: s(text), files, label: s(x && x.sender && x.sender.label) }); };
  const arr0 = v => Array.isArray(v) ? v.map(low) : [];
  notes.forEach(n => { if (!n.inbound) return; const id = s(n.inbound.itemId), x = inbox[id]; delete inbox[id];
    if (x) return mailIn(id, x.at, x.from, x.subject, x.text, arr(x.files).map(f => ({ name: s(f.name), ref: s(f.ref), type: s(f.type) })), x, x.to);
    mailIn(id, n.at, { name: s(n.by).replace(/^✉\s*/, ''), email: s(n.inbound.from) }, n.inbound.subject, s(n.text).replace(/^Subject:[^\n]*\n+/, ''), docsOf(id), null); });
  Object.keys(inbox).forEach(id => { const x = inbox[id]; mailIn(id, x.at, x.from, x.subject, x.text, arr(x.files).map(f => ({ name: s(f.name), ref: s(f.ref), type: s(f.type) })), x, x.to); });
  /* 2. claims@ out: the server's line says it went; what waits for an approval says so */
  const said = {}; notes.forEach(n => { if (/^N-SENT-/.test(s(n.id))) said[s(n.id).slice(7)] = n; });
  const known = {}; box.forEach(x => { if (s(x.program) !== 'email' && !said[s(x.id)]) return; known[s(x.id)] = 1; const n = said[s(x.id)], st = s(x.status), sent = !!n || st === 'sent'; if (!sent && s(x.kind) === 'phase') return; if (/^(denied|off)$/.test(st) && !n) return;
    const to = n ? arr0(n.sentTo) : mails(x.to), nt = notes.find(z => s(z.id) === s(x.refId)), f = arr(c.docs).find(z => s(z.id) === s(x.refId) || s(z.id) === s(x.docId)), held = !!n && /^E-mail waiting/.test(s(n.text)), ps = to.length ? to.map(e => sideOf(S, e, true)) : ['adj']; byRef[s(x.refId)] = 1;
    push({ id: 'OB-' + s(x.id), at: s(n && n.at) || s(x.sentAt) || s(x.createdAt), way: 'email', box: 'claims', dir: 'out', p: first(ps, ORDER), ps, who: s(n && n.by) || s(x.by) || 'GrayCo', to: to.length ? to : ['the address on the claim'], subject: '', text: s(nt && nt.text) || s(x.text), files: f ? [{ name: s(f.name), ref: s(f.ref), type: s(f.type) }] : [],
      st: held ? 'held' : sent ? 'sent' : st === 'approval' ? 'approval' : st === 'failed' || st === 'needs-access' ? 'failed' : 'sending', err: sent ? '' : s(x.lastError), auto: s(x.kind) === 'phase' }); });
  Object.keys(said).forEach(k => { if (known[k]) return; const n = said[k], to = arr0(n.sentTo), ps = to.length ? to.map(e => sideOf(S, e, true)) : ['adj']; const ref = s(k).replace(/^OB-/, '').replace(/-(email|dash|xa|webhook)$/, ''), nt = notes.find(z => s(z.id) === ref); byRef[ref] = 1;
    push({ id: 'OB-' + k, at: s(n.at), way: 'email', box: 'claims', dir: 'out', p: first(ps, ORDER), ps, who: s(n.by) || 'GrayCo', to, subject: '', text: s(nt && nt.text) || s(n.text).replace(/^E-mail [^:]*:\s*/, ''), files: [], st: /^E-mail waiting/.test(s(n.text)) ? 'held' : 'sent', auto: /^PH/.test(ref) }); });
  /* 3. what we wrote on the claim ourselves */
  notes.forEach(n => { if (n.inbound || byRef[s(n.id)] || /^N-SENT-/.test(s(n.id))) return; if (n.noReply) { push({ id: s(n.id), at: s(n.at), way: 'team', dir: 'out', p: 'team', who: s(n.by), text: s(n.text), files: [], done: s(n.noReply), upTo: s(n.upTo) }); return; }
    push({ id: s(n.id), at: s(n.at), way: 'team', dir: 'out', p: 'team', who: s(n.by) || 'GrayCo', text: s(n.text), files: [], note: true, talked: TALKED.adj.test(s(n.text)) ? 'adj' : TALKED.cust.test(s(n.text)) ? 'cust' : '' }); });
  /* 4. the job's e-mail and text history. The same e-mail through claims@ and through Google's copy is one line */
  const claimsIn = out.filter(x => x.box === 'claims' && x.dir === 'in'), twin = x => claimsIn.some(y => y.mail === low(x.from && x.from.email) && low(y.subject) === low(x.subject) && Math.abs(ms(y.at) - ms(x.at)) < 30 * 60e3), have = {};
  arr(d.timeline).forEach(x => { const id = s(x.id), k = s(x.kind) || 'email'; if (have[id]) return; have[id] = 1; const fe = low(x.from && x.from.email), to = (Array.isArray(x.to) ? x.to : []).concat(Array.isArray(x.cc) ? x.cc : []).map(v => low(v && typeof v === 'object' ? v.email : v)).filter(Boolean);
    if (k === 'email') { if (s(x.dir) !== 'out' && twin(x)) return; const ps = s(x.dir) === 'out' ? to.filter(e => /@/.test(e) && !OURS.test(e)).map(e => sideOf(S, e, false)) : [sideOf(S, fe, false)];
      push({ id, at: s(x.at), way: 'email', dir: s(x.dir) === 'out' ? 'out' : 'in', p: first(ps, ORDER) || (s(x.dir) === 'out' ? 'cust' : 'other'), ps, who: s(x.from && x.from.name) || fe || 'GrayCo', mail: fe, to: (Array.isArray(x.to) ? x.to : []).map(v => s(v && typeof v === 'object' ? v.email : v)), subject: s(x.subject), text: s(x.text), files: arr(x.files), held: x.held === true || undefined, ask: x.doubt === true || undefined, maybe: x.doubt === true ? x.maybe : undefined, via: s(x.via) }); return; }
    if (k === 'text') { const out1 = s(x.dir) === 'out', ph = out1 ? d10(to[0]) : d10(fe), q = S.phAdj.has(ph) ? 'adj' : S.phCust.has(ph) ? 'cust' : S.phSub.has(ph) ? 'sub' : 'cust'; push({ id, at: s(x.at), way: 'text', dir: out1 ? 'out' : 'in', p: q, who: (!out1 && q === 'adj' && S.names[ph]) || s(x.from && x.from.name) || (out1 ? 'GrayCo' : S.custName), phone: ph, to: out1 ? (Array.isArray(x.to) ? x.to : []).map(s) : [], text: s(x.text), files: arr(x.files), robot: /auto-answer/i.test(fe) || undefined }); return; }
    push({ id, at: s(x.at), way: k === 'portal' ? 'portal' : 'team', dir: s(x.dir) === 'in' ? 'in' : 'out', p: k === 'portal' ? 'cust' : 'team', who: s(x.from && x.from.name) || 'GrayCo', to: [], subject: s(x.subject), text: s(x.text), files: arr(x.files), info: true }); });
  /* 5. texts and team notes of the job; an adjuster's text without a job goes with the claim he is on */
  arr(d.gc_job_messages).forEach(m => { const id = s(m.id), text = !!(m.smsFrom || m.smsTo || s(m.channel) === 'sms' || s(m.source) === 'sms'), ph = d10(s(m.dir) === 'out' ? m.smsTo : m.smsFrom); if (!id || m.deleted || have['sms_' + id.replace(/^SMS_/, '')] || have['sms_' + id] || have[id]) return; let ask;
    if (s(m.pid)) { if (s(m.pid) !== pid || !pid) return; } else { if (!text || !S.phAdj.has(ph)) return; const l = (d.adjPhones || {})[ph] || [], hit = l.filter(z => numIn(z.no, m.text)); if (l.length > 1) { if (hit.length === 1) { if (hit[0].id !== s(c.id)) return; } else ask = l.length; } }
    if (text) { const out1 = s(m.dir) === 'out', q = s(m.purpose) === 'subs' || s(m.subId) ? 'sub' : S.phAdj.has(ph) ? 'adj' : S.phCust.has(ph) ? 'cust' : S.phSub.has(ph) ? 'sub' : 'cust';
      push({ id, at: s(m.at), way: 'text', dir: out1 ? 'out' : 'in', p: q, who: (!out1 && q === 'adj' && S.names[ph]) || s(m.authorName).replace(/^📱\s*/, '').replace(/\s*\(text[^)]*\)$/, '') || S.custName, phone: ph, to: out1 ? [s(m.smsTo)] : [], text: s(m.text), files: arr(m.files), held: s(m.heldUntil) && ms(m.heldUntil) > Date.now() ? true : undefined, shared: ask, robot: !out1 ? undefined : !/@/.test(s(m.authorId)) || undefined }); return; }
    const sub = s(m.channel) === 'subportal'; push({ id, at: s(m.at), way: sub ? 'portal' : 'team', dir: sub && s(m.dir) !== 'out' ? 'in' : 'out', p: sub ? 'sub' : 'team', who: s(m.authorName) || 'GrayCo', to: [], text: s(m.text), files: arr(m.files) }); });
  /* 6. calls, by the number */
  arr(d.calls).forEach(x => { const ph = d10(x.from), q = S.phAdj.has(ph) ? 'adj' : S.phCust.has(ph) ? 'cust' : ''; if (!q || ph.length !== 10) return; if (q === 'adj' && ((d.adjPhones || {})[ph] || []).length > 1 && !numIn(c.claimNumber, x.what)) return;
    push({ id: 'call_' + s(x.sid), at: s(x.at), way: 'call', dir: 'in', p: q, who: S.names[ph] || (q === 'cust' ? S.custName : ''), phone: ph, to: [], text: ['Called us: ' + (s(x.outcome) || 'call'), s(x.what)].filter(Boolean).join('. '), files: [], info: true }); });
  return out.filter(x => x.at).sort((a, b) => ms(b.at) - ms(a.at));
}

/* what nobody has answered. portalWait = { since, n } of the portal thread (portaltext.js), rows = the thread's own last days when they were read */
function open(d, c, L){
  L = L || list(d, c); const p = jobOf(d, c), cut = Date.now() - DAYS * 864e5, by = [];
  const w = (d.portalWait || {})[s(c.projectId)], rows = arr(d.portalRows).filter(x => s(x.project_id) === s(c.projectId));
  for (const g of ['adj', 'tpa', 'cust']) {
    let last = 0; L.forEach(x => { const t = ms(x.at); if (x.dir === 'out' && x.ps && x.ps.indexOf(g) >= 0 && (x.way === 'email' || x.way === 'text') && !x.held && !x.robot && !x.auto && !/^(approval|failed|sending|held)$/.test(s(x.st))) last = Math.max(last, t); if (x.done === g) last = Math.max(last, ms(x.upTo) || t); if (x.talked === g) last = Math.max(last, t); });
    if (g === 'cust') rows.forEach(x => { if (x.side === 'gc' && !/^MAU/.test(s(x.id))) last = Math.max(last, ms(x.created_at)); });
    const q = L.filter(x => x.dir === 'in' && x.p === g && (x.way === 'email' || x.way === 'text') && !x.info && ms(x.at) > Math.max(last, cut) && !NOREPLY.test(s(x.mail))).map(x => ({ at: s(x.at), who: x.who, way: x.way }));
    if (g === 'cust' && w && ms(w.since) > Math.max(last, cut)) q.push({ at: s(w.since), who: '', way: 'portal', n: +w.n || 1 });
    if (!q.length) continue; q.sort((a, b) => ms(a.at) - ms(b.at));
    if (g === 'cust' && p) { const z = q[q.length - 1]; if (require('./portalanswer.js').inLists(d, s(p.id), z.at, arr(d.timeline))) continue; }   /* a logged call, a follow-up, an approved reply … */
    by.push({ p: g, n: q.reduce((t, x) => t + (x.n || 1), 0), since: q[0].at, name: s(q[q.length - 1].who) || (g === 'cust' ? s(c.insured) || s(p && p.client) : ''), way: q[q.length - 1].way });
  }
  return by.length ? { n: by.reduce((t, x) => t + x.n, 0), since: by.map(x => x.since).sort((a, b) => ms(a) - ms(b))[0], by } : null;
}

/* ── reading ── */
const KEYS = ['gc_claim_inbox', 'gc_integration_outbox', 'gc_integration_settings', 'gc_job_messages', 'gc_email_log', 'gc_approval_queue', 'gc_portal_auto_posts', 'selectionResponses', 'customers', 'subs', 'vendors', 'users', 'gc_team_settings'];
const one = v => { if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v; };
async function base(claims){
  const K = require('./kvpieces.js'), d = await require('../portal.js')._core.kvRead(KEYS); d.gc_claims = claims || await K.list('gc_claims'); d.projects = await K.list('projects'); d.gc_integration_settings = one(d.gc_integration_settings) || {}; d.gc_team_settings = one(d.gc_team_settings);
  d.adjPhones = {}; arr(d.gc_claims).filter(isOpen).forEach(c => [c.adjuster, c.deskAdjuster].forEach(a => { const ph = d10(a && a.phone); if (ph.length === 10) { const l = d.adjPhones[ph] = d.adjPhones[ph] || []; if (!l.some(x => x.id === s(c.id))) l.push({ id: s(c.id), no: s(c.claimNumber) }); } }));
  try { d.calls = arr((one(await require('../bid-inbox.js')._lib.kvGet(require('./callorder.js').LOG_KEY)) || {}).calls); } catch (e) { d.calls = []; }
  try { let w = {}; await require('./portaltext.js')._D.kvCas(v => { w = require('./portaltext.js').loadState(v).wait || {}; return undefined; }); d.portalWait = w; } catch (e) { d.portalWait = {}; }
  return d;
}
async function withJob(d, c){ const pid = s(c.projectId); return Object.assign({}, d, { timeline: pid ? await require('../comms.js')._timeline(pid, d) : [] }); }
async function people(){ const P = await require('./mailguard.js').D.people(); if (!arr(P.staff).length) throw new Error('staff list'); return P; }
const mayP = (who, d, c, P) => CL().mayRole(who, jobOf(d, c), P, c, d.gc_team_settings, d.projects);
async function may(who, d, c){ return mayP(who, d, c, await people()); }
/* the same question with nothing else read */
async function allowed(who, c){ const t = await require('../portal.js')._core.kvRead(['gc_team_settings']); return may(who, { projects: await require('./kvpieces.js').list('projects'), gc_team_settings: one(t.gc_team_settings) }, c); }

async function waiting(o){
  o = o || {}; const d = o.d || await base(), l = arr(d.gc_claims).filter(isOpen), P = o.who ? await people() : null, out = [];
  const mine = []; for (const c of l) if (!o.who || await mayP(o.who, d, c, P)) mine.push(c);
  const pids = Array.from(new Set(mine.map(c => s(c.projectId)).filter(Boolean)));
  if (!d.portalRows) { d.portalRows = []; const iso = new Date(Date.now() - DAYS * 864e5).toISOString(); for (let i = 0; i < pids.length; i += 60) { try { d.portalRows = d.portalRows.concat(await require('../portal-access.js')._core.portalOut(pids.slice(i, i + 60), iso)); } catch (e) {} } }
  for (let i = 0; i < mine.length; i += 8) (await Promise.all(mine.slice(i, i + 8).map(async c => { const z = await withJob(d, c), u = open(z, c); if (!u) return null; const p = jobOf(d, c); return Object.assign({ claimId: s(c.id), projectId: s(c.projectId), claimNumber: s(c.claimNumber), insured: s(c.insured) || s(p && p.client), pm: s(p && (p.pm || p.projectManager)) || s(c.pm) }, u); }))).forEach(x => { if (x) out.push(x); });
  return out.sort((a, b) => ms(a.since) - ms(b.since));
}
/* one claim for one person: null = he may not see the carrier's side of it */
async function forStaff(who, c0, claims){
  const d = await base(claims), c = arr(d.gc_claims).find(x => s(x.id) === s(c0)) || null; if (!c || c.deleted === true) return null; if (!(await may(who, d, c))) return null;
  const z = await withJob(d, c); try { z.portalRows = s(c.projectId) ? await require('../portal-access.js')._core.portalOut([s(c.projectId)], new Date(Date.now() - DAYS * 864e5).toISOString()) : []; } catch (e) { z.portalRows = []; }
  const L = list(z, c), u = open(z, c, L), others = {}, P = L.some(x => x.maybe) ? await people() : null;
  for (const x of P ? arr(d.gc_claims) : []) if (x.id && x.deleted !== true && L.some(y => y.maybe && y.maybe.indexOf(s(x.projectId)) >= 0) && await mayP(who, d, x, P)) others[s(x.projectId)] = [s(x.claimNumber), s(x.insured) || s((jobOf(d, x) || {}).name)].filter(Boolean).join(' · ') || 'Claim';
  L.forEach(x => { if (x.maybe) { const n = x.maybe.length; x.maybe = x.maybe.map(id => ({ pid: s(id), name: others[s(id)] })).filter(m => m.name); if (x.maybe.length < n) x.others = true; } });   /* another PM's claim: said, never named */
  return { claimId: s(c.id), items: L, waiting: u };
}
/* what somebody without the claim may still see of the job's history: only what is with the customer, a sub or among ourselves. An address or a number
   nobody knows may be the carrier's: it goes. A mail of ours to ourselves goes when its words hold a claim number of the job or somebody else's address.
   An archived claim still counts. d needs projects, customers, subs, vendors */
function noCarrier(d, claims, pid, items){
  const cs = arr(claims).filter(c => s(c.projectId) === s(pid)); if (!cs.length) return items;
  const S = cs.map(c => sides(d, c, jobOf(d, c))), OK = /^(team|cust|sub)$/, fine = e => S.every(z => OK.test(sideOf(z, e, false))), num = ph => S.every(z => !z.phAdj.has(ph) && (z.phCust.has(ph) || z.phSub.has(ph)));
  const vals = v => [].concat.apply([], (Array.isArray(v) ? v : v ? [v] : []).map(x => { const t = s(x && typeof x === 'object' ? x.email : x), m = mails(t); return m.length ? m : t ? [t] : []; }));
  return items.filter(x => {
    const k = s(x.kind) || 'email'; if (k !== 'email' && k !== 'text') return true; const from = vals(x.from && x.from.email), to = vals(x.to).concat(vals(x.cc));
    if (k === 'text') { const ph = (s(x.dir) === 'out' ? to : from).map(d10).filter(z => z.length === 10); return ph.length > 0 && ph.every(num); }
    const l = from.concat(to), out = l.filter(e => !OURS.test(e)); if (out.length) return out.every(e => /@/.test(e) && fine(e));
    const w = s(x.subject) + '\n' + s(x.text); return !cs.some(c => numIn(c.claimNumber, w)) && mails(w).every(e => fine(e.replace(/[.)\]]+$/, '').replace(/^(mailto:|[(\[])/, '')));
  });
}
module.exports = { list, open, waiting, forStaff, may, allowed, noCarrier, numIn, sides, sideOf, base, isOpen, DAYS };
