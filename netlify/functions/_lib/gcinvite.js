/* ============================================================================
   GrayCo — A GC'S INVITATION TO BID → THE ADMINS' TEXT, ANSWERED BY TEXT (patch GCINVITE).   netlify/functions/_lib/gcinvite.js

   Owner 12/23: "I want GC invites to bid in admin text yes and we can then send that directly to a PM or estimator, qualify the lead priority
   that it is, and from that text I want to be able to open up the lead … don't send 2 links in the text, just the CRM."

   1. arrive(items): bid-alerts.js notifyNew hands over the NEW Lead Inbox leads (a reminder, an addendum, another GC for the same job are never
      "new"). A GC's invitation — a bid site's or the GC's own e-mail — waits here; not a public / prime bid (that text exists), a plan room's
      list of projects, an import, old mail (unless an admin just let it through from "held senders"), or a bid already past due.
   2. sweep() (every 5 minutes, appr-ping-scheduled.js): every Admin (by role, smsalert lsaTextTo) gets ONE staff text per job with ONE link: the
      lead in the CRM. More than 3 within a few minutes, or several held overnight → one text with the list link. The Owners' quiet hours hold it
      here. Only what the invitation says; what it does not say is left out. Never a GC, a PM or the office.
   3. reply(): an Admin's own phone answers: a priority 1-10 and / or a person, in any order ("9 Pat", "give it to Pat"), or "pass" / "no bid"; the
      last thing said wins. It goes to the invite last texted to that phone (or the one whose 4-letter code he types), and the answer names the job.
      The person: smsalert textAssign, the same code as assigning by text for every lead, so he gets the usual new-lead text once. The priority: the
      pages' person-set record (gc_kv gc_lead_keep). Pass: Lead Inbox "dismissed" + the CRM lead Lost / Not bidding (kept, never deleted).
      A newer question to that phone (a customer to answer, a portal message) keeps the answer.
   4. Priority 8–10 → autotakeoff.js startNow: the plans are read right away.
   State: gc_kv "gc_gcinvite" = { items: [{ id, at, title, gc, where, due, doubt }], done: { email: { id: at } }, sent: { phone: [{ ids, at }] }, ans: { id: at } }
   Tests: tools/tests/test_GCINVITE_fn.mjs
   ========================================================================== */
'use strict';
const KEY = 'gc_gcinvite', KEEP = 'gc_lead_keep', INBOX = 'gc_lead_inbox', DEC = 'gc_lsa_decisions';
const MIN = 60e3, HOUR = 3600e3, OPEN = 72 * HOUR, SETTLE = 3 * MIN, NEAR = 10 * MIN, OLDMAIL = 48 * HOUR, MANY = 3;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, Math.max(0, n - 1)) + '…' : v; }
function d10(v){ const d = s(v).replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
/* words from the invitation: no web address in them (the text has one link) */
function plain(v){ return s(v).replace(/(?:\bhttps?[\s:-]*)?\/\/\S+/gi, ' ').replace(/\b(?:[a-z0-9-]+\.)+(?:com|net|org|us|gov|io|co|edu|biz|info)\b(?:\/\S*)?/gi, ' ').replace(/\s+/g, ' ').trim(); }
function SA(){ return require('./smsalert.js'); }
function PR(){ return require('./pickroles.js'); }
function BI(){ return require('../bid-inbox.js')._lib; }
function now(){ return SA()._D.now(); }
function crmId(id){ return s(id).replace(/^LI-/, 'LEADIN-'); }
function host(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, '').replace(/^https?:\/\//, ''); }
function code(id){ return SA()._lsaCode(id); }
function load(v){ const o = obj(v), st = { items: arr(o.items), done: obj(o.done), sent: obj(o.sent), ans: obj(o.ans) }; const cut = new Date(now() - 14 * 24 * HOUR).toISOString();
  st.items = st.items.filter(x => s(x.at) > cut).slice(-400); const live = {}; st.items.forEach(x => { live[x.id] = 1; });
  Object.keys(st.done).forEach(e => { const d = obj(st.done[e]); Object.keys(d).forEach(i => { if (!live[i]) delete d[i]; }); st.done[e] = d; }); Object.keys(st.ans).forEach(i => { if (!live[i]) delete st.ans[i]; });
  Object.keys(st.sent).forEach(p => { st.sent[p] = arr(st.sent[p]).filter(x => s(x.at) > cut).slice(-30); }); return st; }
const _D = {
  cas: f => SA()._D.kvCas(KEY, v => { const st = load(v), r = f(st); return r === undefined ? undefined : st; }),
  peek: async () => { let st = load(null); await SA()._D.kvCas(KEY, v => { st = load(v); return undefined; }); return st; },
  inbox: () => SA()._D.inboxAll(),
  keepCas: f => require('./adminpost.js')._D.gcKvCas(KEEP, f),
  decide: row => require('../portal.js')._core.kvListUpdate(DEC, l => ({ list: l.filter(x => x && !(s(x.id) === row.id && (x.noBid || x.reopen || !x.sent))).concat([row]).slice(-500), check: l2 => l2.some(x => x && s(x.id) === row.id && x.at === row.at) })),
  start: id => require('./autotakeoff.js').startNow(null, { id })
};

/* ── 1. is this new lead a GC's invitation that should reach the Admins' phones? → '' or why not ── */
function skip(it, o){
  it = it || {}; o = o || {}; const kind = low(it.sourceKind), org = low(it.origin), t = now();
  if (!/^LI-/.test(s(it.id)) || !/^(new|imported)$/.test(s(it.status) || 'new')) return 'not an open lead';
  if (!(org === 'email' || (org === 'api' && s(it.bcId)))) return 'not an invitation (an import, a watcher or a form)';
  if (/^(public_bid|planroom_notice)$/.test(kind)) return 'a public notice / a list of projects';
  const l = Object.assign({}, it, { leadExtra: obj(it.leadExtra) });
  try { if (require('./lead-watch.js').kindOf(l) !== 'bid') return 'not a bid'; } catch (e) { return 'not a bid'; }
  let role = /^(prime|sub)$/.test(low(it.bidRole)) ? low(it.bidRole) : ''; if (!role) { try { role = s(require('./bid-role.js').role(l)); } catch (e) {} }
  if (role === 'prime') return 'a prime bid (it has its own text)';
  if (!o.released && org === 'email') { const d = Date.parse(s(obj(arr(it.emails)[0]).date)); if (isFinite(d) && t - d > OLDMAIL) return 'old mail'; }
  if (o.first && org === 'api') return 'the first import of the bid board';
  const due = Date.parse(s(it.bidDue).slice(0, 10) + 'T23:59:00-06:00'); if (isFinite(due) && due < t) return 'already past due';
  return '';
}
async function arrive(items, o){
  const add = arr(items).filter(it => !skip(it, o)); if (!add.length) return { n: 0 };
  const at = new Date(now()).toISOString(); let n = 0;
  await _D.cas(st => { n = 0; add.forEach(it => { if (st.items.some(x => x.id === s(it.id))) return; n++;
    let doubt = false; try { doubt = !!require('../../../biddate-core.js').check(it, { now: now() }).flag; } catch (e) {}
    st.items.push({ id: s(it.id), at, title: clip(plain(it.title), 90) || 'A new bid', gc: clip(plain(it.gc || it.dueToCompany), 45), where: clip(plain([s(it.city), s(it.state)].filter(Boolean).join(', ')), 34), due: s(it.bidDue), doubt }); });
    return n ? st : undefined; });
  return { n };
}

/* ── 2. the text ── */
function dueS(x, short){ if (!s(x.due)) return short ? '' : 'no due date in the invite'; if (x.doubt) return short ? '' : 'due date needs checking'; let d = ''; try { d = s(require('./bid-due.js').fmtDue(x.due)); } catch (e) {} if (!d) return ''; return 'due ' + (short ? d.replace(/\s+\d{1,2}:\d{2}.*$/, '').replace(/,?\s*(at)?\s*$/, '') : d); }
function oneText(x){ const c = code(x.id); return 'GrayCo BID INVITE ' + c + ': ' + [clip(x.title, 80), x.gc, x.where, dueS(x)].filter(Boolean).join(' · ') + '. ' + host() + '/#leads&lead=' + encodeURIComponent(crmId(x.id)) + ' Reply a priority 1-10 and a name, or PASS.'; }
function manyText(L){ const top = L.slice(0, 4); return 'GrayCo: ' + L.length + ' BID INVITES: ' + top.map(x => code(x.id) + ' ' + clip(x.title, 38) + (dueS(x, 1) ? ' (' + dueS(x, 1) + ')' : '')).join('; ') + (L.length > 4 ? '; +' + (L.length - 4) + ' more' : '') + '. ' + host() + '/#leads Reply the code + a priority 1-10 and a name, or PASS.'; }
/* every Admin by role with his own number (one text per phone) */
async function admins(pp){
  const A = SA(); pp = pp || await A._D.people(); await A.loadOwners(pp); const set = await A.load(), list = A.staffList(pp), seen = {}, out = [];
  A.lsaTextTo(pp).forEach(e => { const x = list.find(y => y.email === e); if (!x) return; const p = obj(set.people[e]), ph = d10(p.phone) || d10(x.phone); if (ph.length !== 10 || seen[ph]) return; seen[ph] = 1; out.push({ email: e, name: s(x.name), phone: ph, off: !!set.people[e] && p.on === false }); });
  return out;
}
async function sweep(){
  const t = now(), out = { sent: 0, held: 0 }, st0 = await _D.peek(), cut = new Date(t - OPEN).toISOString(), fresh = st0.items.filter(x => s(x.at) > cut);
  if (!fresh.length) return out;
  const pp = await SA()._D.people(), to = await admins(pp); if (!to.length || !fresh.some(x => to.some(a => !obj(st0.done[a.email])[x.id]))) return out;
  if (s(process.env.SMS_ALERTS_OFF) === '1' || !(await require('./automations.js').isOn('staff_text_alerts'))) return Object.assign(out, { off: true });
  /* dealt with in the CRM meanwhile (dismissed, merged, given to someone by a person) → no text about it */
  const box = {}; arr(await _D.inbox()).forEach(x => { box[s(x.id)] = x; }); const live = x => { const it = box[x.id]; return !!it && /^(new|imported)$/.test(s(it.status)) && !it.assignManual && !st0.ans[x.id]; };
  const SQ = require('./staffquiet.js'), qs = await SQ.settings(), ow = {}; to.forEach(a => { ow[a.email] = true; }); const opt = await SA()._D.optouts();
  for (const a of to) {
    const wait = fresh.filter(x => !obj(st0.done[a.email])[x.id]); if (!wait.length) continue;
    if (SQ.quietFor(t, qs, a.email, ow)) { out.held += wait.length; continue; }
    const times = wait.map(x => Date.parse(x.at)); if (t - Math.max.apply(null, times) < SETTLE && t - Math.min.apply(null, times) < NEAR) continue;   /* more may be on the way */
    const near = arr(st0.sent[a.phone]).filter(x => !x.bell && t - Date.parse(x.at) < NEAR && x.ids.length === 1).length;
    let L = []; await _D.cas(st => { const d = st.done[a.email] = obj(st.done[a.email]); L = wait.filter(x => !d[x.id]); L.forEach(x => { d[x.id] = new Date(t).toISOString(); }); return L.length ? st : undefined; });   /* claimed first: two runs at once never both text */
    L = L.filter(live); if (!L.length) continue;
    const night = L.some(x => SQ.quietFor(Date.parse(x.at), qs, a.email, ow)), one = L.length > 1 && (night || L.length + near > MANY);
    for (const g of one ? [L] : L.map(x => [x])) {
      const body = g.length > 1 ? manyText(g) : oneText(g[0]), link = 'https://' + host() + (g.length > 1 ? '/#leads' : '/#leads&lead=' + encodeURIComponent(crmId(g[0].id)));
      if (a.off || opt[a.phone]) { try { await require('./stafftext.js').bell([a.email], { kind: 'a_gcinvite', key: 'gcinv:' + g[0].id, title: body, link }); } catch (e) {} continue; }
      const tk = 'tries_' + a.phone.slice(-4), again = g.some(x => +(st0.items.find(y => y.id === x.id) || {})[tk] > 0), bell = () => require('./stafftext.js').bell([a.email], { kind: 'a_gcinvite', key: 'gcinv:' + g[0].id, title: body, link }).catch(() => {});
      /* a try that failed already holds its place in the day's limit: the next try is the plain staff send (staffDirect would call it a repeat) */
      const r = await (again ? SA()._r.sendStaff(a.phone, body) : SA().staffDirect(a.phone, body, { email: a.email, from: SA()._r.leadNum(), stKind: 'a_gcinvite', stKey: 'gcinv:' + g.map(x => x.id).join('+').slice(0, 200), text: body, link, ctx: { type: 'gcinvite', leadId: g.length === 1 ? g[0].id : '', code: g.length === 1 ? code(g[0].id) : '' } })).catch(() => null);
      if (!r || !r.ok) { let out3 = false; await _D.cas(st => { out3 = false; const d = obj(st.done[a.email]); g.forEach(x => { const it = st.items.find(y => y.id === x.id); if (!it) return; it[tk] = (+it[tk] || 0) + 1; if (it[tk] < 3) delete d[x.id]; else out3 = true; }); return st; }).catch(() => {}); if (out3) await bell(); continue; }   /* not sent: again on the next run, 3 times at most, then the bell */
      const texted = !(r.bell || r.off || r.held || r.suppressed); if (texted) out.sent++;   /* the day's limit / his own setting → the bell: only its code answers it */
      await _D.cas(st => { st.sent[a.phone] = arr(st.sent[a.phone]).concat([Object.assign({ ids: g.map(x => x.id), at: new Date(t).toISOString() }, texted ? {} : { bell: true })]); return st; }).catch(() => {});
    }
  }
  return out;
}

/* ── 3. the answer ── */
const FILL = new Set(('a an and the to it this that one ones his hers is its be for in on at as of with by from no nope not wait sorry oops i we you me he she mean meant actually nvm nevermind rather instead change changed make made set put give gave send assign hand let have has do should can could will would please pls plz thanks thank thx ty ok okay yep yeah sure cool great good priority prio pri p number num level rank lead leads job bid bids invite its take handle estimate look go gets get now just rather but or').split(' '));
const STOPW = /^(am|pm|st|street|ave|avenue|rd|road|dr|drive|ln|lane|ct|court|blvd|way|hwy|works?|working|mins?|minutes?|hours?|hrs?|days?|weeks?|tomorrow|today|tonight|noon|mon|tue|wed|thu|fri|sat|sun|(?:mon|tues|wednes|thurs|fri|satur|sun)day|call|called|text|texted|price|prices|k|sq|squares?|sheets?|feet|ft|sf|bad|na|rated|appt|appointment|new|note|photos?|about|late|running|po|dollars?|materials?|stop|start|help|what|when|where|who|why|how|did|does|need|needs|meet|meeting)$/;
const NUMW = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NOBID = /\b(?:no[\s-]*bid(?:ding)?|(?:are\s+|we(?:'?re)?\s+|i'?m\s+)?not\s+(?:going\s+to\s+|gonna\s+|interested\s+in\s+)?bid(?:ding)?|(?:don'?t|do\s+not|won'?t|will\s+not)\s+(?:want\s+to\s+)?bid|(?:we(?:'?ll|\s+will)\s+|i'?ll\s+|let'?s\s+)?pass(?:ing)?|not\s+interested)\b/g;
function names(u){ const w = low(u.name).split(/\s+/).filter(Boolean), f = w[0] || '', l = w.length > 1 ? w[w.length - 1] : ''; return [w.join(' '), f, l, l && f + ' ' + l, l && f + ' ' + l[0]].filter(Boolean); }
/* → null (not an answer) | { prio, pass, codes: [], who: [people], said, bad: 'number' | 'name' }  people = active staff { name, email, ok } */
function parse(body, people, codes, me){
  let t = low(body).replace(/[’‘]/g, "'"); if (!t || t.length > 120 || /https?:|@|\$|\?\s*\S/.test(t) || /^\s*(good|bad|g|b|yes|na|n\/a|no answer|rated|vm)\b/.test(t)) return null;
  t = t.replace(/\b(\d{1,2})\s*(?:\/|out\s+of\s+)\s*10\b/g, '$1 ').replace(NOBID, ' zzpass ');
  const W = t.split(/[^a-z0-9'.-]+/).map(x => x.replace(/^[.'-]+|[.'-]+$/g, '')).filter(Boolean); if (!W.length || W.length > 14) return null;
  const out = { prio: 0, pass: false, codes: [], who: null, said: '', bad: '' }; let unk = [], unkAt = -1, whoAt = -1, passAt = -1, numAt = -1, facts = 0;
  for (let i = 0; i < W.length; i++) {
    const w = W[i];
    if (codes.indexOf(w.toUpperCase()) >= 0) { out.codes.push(w.toUpperCase()); continue; }
    if (w === 'zzpass') { passAt = i; facts++; continue; }
    const m = /^p?(\d{1,2})$/.exec(w), v = m ? +m[1] : NUMW[w] || 0; if (m || v) { numAt = i; facts++; out.prio = v >= 1 && v <= 10 ? v : -1; continue; }
    let hit = null; for (let k = Math.min(3, W.length - i); k >= 1 && !hit; k--) { const run = W.slice(i, i + k).join(' '); const p = people.filter(u => names(u).indexOf(run) >= 0); if (p.length) hit = { p, k, run }; }
    if (!hit && w === 'me' && me) hit = { p: people.filter(u => low(u.email) === low(me)), k: 1, run: 'me' };
    if (hit && hit.p.length) { out.who = hit.p; out.said = W.slice(i, i + hit.k).join(' '); whoAt = i; facts++; i += hit.k - 1; continue; }
    if (FILL.has(w)) continue;
    if (STOPW.test(w) || /\d/.test(w)) return null;
    unk.push(w); unkAt = i;
  }
  if (passAt > whoAt && passAt > numAt && passAt >= 0) return unk.length ? null : Object.assign(out, { pass: true, prio: 0, who: null });   /* the last thing said wins */
  if (passAt >= 0) { if (numAt < passAt) out.prio = 0; if (whoAt < passAt) out.who = null; }
  if (unk.length) {
    if (unk.length > 2 || (unk.length === 2 && W.indexOf(unk[1]) !== W.indexOf(unk[0]) + 1)) return null;
    const lead = /\b(?:give|send|assign|hand)\b[^.]*\bto\b|^to\b/.test(t); if (!facts && !lead) return null;
    if (unkAt > whoAt) { out.who = []; out.said = unk.join(' '); }
  } else if (!facts) return null;
  if (out.prio < 0) { out.prio = 0; out.bad = 'number'; }
  return out;
}
function cap(v){ return s(v).replace(/\b[a-z]/g, c => c.toUpperCase()); }
function first(n){ return s(n).split(/\s+/)[0]; }
async function reply(ph, body, sid, claim){
  ph = d10(ph); if (ph.length !== 10 || !s(body)) return null;
  const st = await _D.peek(), t = now(), mine = arr(st.sent[ph]).filter(x => t - Date.parse(x.at) <= OPEN); if (!mine.length) return null;
  const ids = []; mine.forEach(x => x.ids.forEach(i => { if (ids.indexOf(i) < 0) ids.push(i); })); const last = mine.filter(x => !x.bell).pop();
  const pp = await SA()._D.people(), who = (await admins(pp)).find(a => a.phone === ph); if (!who) return null;   /* an Admin's own number only */
  /* who may take it: active, a PM / APM / estimator / admin (the CRM's own picker rule, _lib/pickroles.js) */
  const sr = {}; arr(pp.staff).forEach(r => { sr[low(r.email)] = r; });
  const all = arr(pp.users).filter(u => s(u.name) && s(u.email)).map(u => ({ name: s(u.name), email: low(u.email), rec: PR().person(u, sr[low(u.email)]) })).filter((u, i, l) => l.findIndex(y => y.email === u.email) === i), may = all.filter(u => PR().canEstimate(u.rec) || PR().canPm(u.rec));
  const byCode = {}; ids.forEach(i => { byCode[code(i)] = i; });
  const p = parse(body, may, Object.keys(byCode), who.email); if (!p) return null;
  /* a newer question on this phone gets the answer, unless he typed the invite's code */
  if (!p.codes.length) { if (!last) return null; let nw = 0; try { await SA()._D.kvCas(SA().SKEY, v => { const x = obj(v), r = obj(obj(x.reply)[ph]), l = arr(obj(x.lsa)[ph]).pop(); if (r.to && t - Date.parse(s(r.at)) <= SA().REPLY_MS) nw = Date.parse(s(r.at)) || 0; if (l && /^\s*send\b/i.test(body)) nw = Math.max(nw, Date.parse(s(l.at)) || 0); return undefined; }); } catch (e) {}
    try { nw = Math.max(nw, await require('./portaltext.js').lastAsk(ph)); } catch (e) {}
    if (nw > Date.parse(last.at)) return null; }
  if (claim && !(await claim())) return { handled: true, staff: who.email, skipped: 'already handled' };
  const say = async b => { try { await SA()._r.sendStaff(ph, 'GrayCo: ' + b); } catch (e) {} }, T = id => { const x = st.items.find(y => y.id === id); return x ? clip(x.title, 60) : 'that lead'; };
  const base = { handled: true, staff: who.email, staffName: who.name, gcInvite: true };
  const id = p.codes.length ? byCode[p.codes[p.codes.length - 1]] : last.ids.length === 1 ? last.ids[0] : '';
  if (!id) { await say('Which one? ' + last.ids.slice(0, 5).map(i => code(i) + ' ' + T(i)).join('; ') + '. Reply the code first, like ' + code(last.ids[0]) + ' 9 and a name. Nothing saved.'); return Object.assign(base, { ask: 'which' }); }
  const res = await apply(id, p, who, { title: T(id) }), c = code(id), out = Object.assign(base, { lsa: id, code: c, saved: res });   /* lsa: the lead's id for the text log */
  if (p.pass) { await say(res.item ? T(id) + ' (' + c + ') is marked not bidding. It stays in the CRM under Lost; the GC was not told.' + still(st, ids, id) : T(id) + ' (' + c + ') was not found. Open it in the CRM.'); return out; }
  const bits = [];
  if (p.bad === 'number') bits.push('Priority is 1 to 10; not changed.');
  if (p.who && p.who.length !== 1) { const L = p.who.length ? p.who : may.filter(u => u.email !== who.email); await say(T(id) + ' (' + c + ')' + (p.prio ? ': priority ' + p.prio + ' saved.' : '.') + (bits.length ? ' ' + bits.join(' ') : '') + ' ' + (p.who.length ? 'Which ' + cap(p.said) + '? ' : 'No PM or estimator named ' + cap(p.said) + '. ') + 'Reply ' + L.slice(0, 8).map(u => u.name).join(', ').replace(/, ([^,]*)$/, ' or $1') + '.'); return Object.assign(out, { ask: 'who' }); }
  if (!res.item) { await say(T(id) + ' (' + c + ') was not found. Open it in the CRM.'); return out; }
  const w = p.who && p.who[0], did = [p.prio ? 'priority ' + p.prio : '', w ? (res.already ? 'already ' + first(w.name) + "'s" : 'given to ' + w.name + (w.email === who.email ? '' : ', who is told')) : ''].filter(Boolean).join(', ');
  const go = res.start || {}; if (p.prio >= 8) bits.push(go.queued ? 'Reading the plans now.' : go.noPlans ? 'No plans on it yet; they are read as soon as they come.' : go.had ? 'The plans were read already.' : '');
  await say([T(id) + ' (' + c + ')' + (did ? ': ' + did + '.' : '.')].concat(bits.filter(Boolean)).join(' ') + still(st, ids, id)); return out;
}
function still(st, ids, id){ const L = ids.filter(i => i !== id && !st.ans[i]); return L.length ? ' Still open: ' + L.slice(-2).map(i => code(i) + ' ' + clip((st.items.find(x => x.id === i) || {}).title, 34)).join(', ') + '.' : ''; }

/* a person's value on the lead, by its own time (the pages put it on the lead: patch LEADKEEP) */
async function keepSet(id, f){
  const ks = ['id:' + crmId(id), 'id:' + id, 'ib:' + id];
  await _D.keepCas(v => { const st = obj(v); st.recs = arr(st.recs); let r = st.recs.find(x => arr0(x.k).some(k => ks.indexOf(k) > -1)); if (!r) { r = { k: ks.slice(), f: {} }; st.recs.push(r); }
    r.k = arr0(r.k); ks.forEach(k => { if (r.k.indexOf(k) < 0) r.k.push(k); }); r.f = Object.assign(obj(r.f), f); if (st.recs.length > 4000) st.recs = st.recs.slice(-4000); st.updatedAt = new Date(now()).toISOString(); return st; });
}
function arr0(v){ return Array.isArray(v) ? v : []; }
async function apply(id, p, who, o){
  const at = new Date(now()).toISOString(), by = s(who.name) || who.email, out = { item: false }; let was = '';
  await SA()._D.kvCas(INBOX, v => { const l = arr(v), x = l.find(y => s(y.id) === id); out.item = false; was = ''; if (!x || x.status === 'merged') return undefined; out.item = true; was = s(x.status);
    if (p.pass) { if (was === 'dismissed') return undefined; x.status = 'dismissed'; x.reason = 'Not bidding'; x.by = who.email; x.dismissedAt = at; x.passedByText = at; }
    else if ((p.prio || (p.who && p.who.length === 1)) && was === 'dismissed' && x.passedByText) { x.status = x.leadId ? 'imported' : 'new'; x.reason = ''; delete x.passedByText; delete x.dismissedAt; }
    else return undefined;
    x.rev = (x.rev || 1) + 1; x.updatedAt = at; return l; });
  if (!out.item) return out;
  const f = {}; if (p.prio && !p.pass) f.prio = { v: p.prio, at, by: by + ' (text)' };
  if (p.pass) f.stage = { v: 'Lost', at, by }; else if (was === 'dismissed' && (p.prio || p.who)) { f.stage = { v: 'New Lead', at, by }; out.back = true; }
  if (Object.keys(f).length) await keepSet(id, f);
  if (p.pass || out.back) { try { await _D.decide(Object.assign({ id, isLsa: false, by, byEmail: who.email, at, code: code(id), name: s(o && o.title) }, p.pass ? { noBid: true, good: false, reason: 'not bidding' } : { reopen: true, noAnswer: true, good: false, at: new Date(now() - 1).toISOString() })); } catch (e) {} }
  if (p.who && p.who.length === 1 && !p.pass) { const w = p.who[0], fld = PR().canEstimate(w.rec) ? 'estimator' : 'pm';   /* on a bid the CRM's Assign sets the estimator (a PM too) */
    const r = await SA()._D.textAssign({ leadId: id, field: fld, name: w.name, email: w.email, by, byEmail: who.email, code: code(id), lead: s(o && o.title) }); out.assigned = w.email; out.already = !!r.already; }
  if (p.prio >= 8 && !p.pass) { try { out.start = await _D.start(id); } catch (e) { out.start = { error: s(e && e.message) }; } }
  await _D.cas(st => { st.ans[id] = at; return st; }).catch(() => {});
  return out;
}
module.exports = { KEY, arrive, sweep, reply, parse, skip, apply, admins, oneText, manyText, _D };
