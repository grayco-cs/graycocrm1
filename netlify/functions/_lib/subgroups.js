/* ============================================================================
   GrayCo — 👥 SUB GROUPS on the bid site's staff side + AUTO-INVITE (default OFF).   netlify/functions/_lib/subgroups.js   (patch SUBGROUPS2)

   Owner 12/11: "make sure we have the right subs and make the right groups for it" — then "build auto-invite now but DEFAULT OFF, with a
   switch staff (Admin only) can turn on".
   The rules are in ./subgroups-core.js (pure). Here: the directory (every sub — the CRM's Subs + the bid-site accounts, joined by
   sub-match.js, the same link logic as the invite picker), the store, the staff actions and the auto-invite hand-off.

   STORE gc_kv "gc_sub_groups" (class "staff"; the CRM page's named groups live in the same row — patch SUBGROUPS — and are kept as they are):
     { v: 1,
       groups:   { <id>: { id, name, subs:[keys] (CRM picker), rule?: { trade, kinds[], states[], areas[], radiusMi?, center?, preferredOnly?,
                   papersOk?, excludeDoNotUse: true }, auto?: true (made by "Make the default groups"), autoInvite?: false, archived, … } },
       settings: { autoInvite: false, approval: true, updatedAt, updatedBy },       ← the Admin switches (default OFF / approval ON)
       fixes:    { <sub key>: { trades?:[ids], kinds?:[], states?:[], areas?:[], by, at, history:[…] } }   ← staff-confirmed corrections
       subsArchived: { <sub key>: { by, at, why, restoredAt? } }                     ← archive, never purge
       merges:   { <sub key>: { into: <sub key>, by, at, undoneAt? } } }              ← both records stay, each keeps its history
   A fix / archive / merge never rewrites the CRM record or the sub's own profile (what the sub typed stays); the groups read them on top.
   Writes: read → change → compare-and-swap on updated_at → read back (a failed read never writes).
   LOG gc_kv "gc_sub_autoinv_log": every auto-invite decision (queued / invited / held / skipped), last 1000. No e-mails or phones in it.
   ========================================================================== */
'use strict';
const C = require('./subgroups-core.js');
const KEY = 'gc_sub_groups', LOG_KEY = 'gc_sub_autoinv_log', LOG_MAX = 1000;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function okEmail(e){ return /^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$/i.test(s(e)); }
function rid(){ return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }

/* ── deps (tests swap these) ── */
function sbEnv(){ return { url: s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''), key: s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) }; }
function H(extra){ const k = sbEnv().key; return Object.assign({ apikey: k, Authorization: 'Bearer ' + k }, extra || {}); }
function rawFetch(){ const f = globalThis.fetch; return f && f.__gcRaw ? f.__gcRaw : f; }
async function kvGet(key){
  const e = sbEnv(); if (!e.key) throw new Error('no service key');
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r.ok) throw new Error('read ' + r.status);
  const rows = await r.json(); const row = Array.isArray(rows) && rows[0];
  return { v: row ? row.value : null, at: row ? s(row.updated_at) : '', exists: !!row };
}
async function kvCas(key, value, at){
  const e = sbEnv(), now = new Date(_D.now()).toISOString();
  if (!at) {
    const r = await rawFetch()(e.url + '/rest/v1/gc_kv', { method: 'POST', headers: H({ 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=representation' }), body: JSON.stringify({ key: key, value: value, updated_at: now }) });
    if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
  }
  const r = await rawFetch()(e.url + '/rest/v1/gc_kv?key=eq.' + encodeURIComponent(key) + '&updated_at=eq.' + encodeURIComponent(at), { method: 'PATCH', headers: H({ 'Content-Type': 'application/json', Prefer: 'return=representation' }), body: JSON.stringify({ value: value, updated_at: now }) });
  if (!r.ok) return false; const rows = await r.json().catch(function(){ return []; }); return Array.isArray(rows) && rows.length === 1;
}
const _D = {
  now: function(){ return Date.now(); },
  read: function(){ return kvGet(KEY); },
  cas: function(v, at){ return kvCas(KEY, v, at); },
  logRead: function(){ return kvGet(LOG_KEY); },
  logCas: function(v, at){ return kvCas(LOG_KEY, v, at); },
  hub: function(){ return require('../subportal.js')._hub; },
  bidHub: function(){ return require('../bid-hub.js')._test; },
  core: function(){ return require('../portal.js')._core; },
  paused: async function(){ try { return await require('./pause').isPaused({ fresh: true }); } catch (e) { return true; } },
  vocab: async function(){ try { return await require('./tradereview.js').vocab(); } catch (e) { return {}; } },
  flaggers: async function(){ const FV = require('./subfav.js'); let a = null, b = null; try { a = await FV.flagger(); } catch (e) {} try { b = await FV.flagger('residential'); } catch (e) {} return { com: a, res: b }; },
  blocked: async function(){ try { return await require('./subblock.js').matcher(); } catch (e) { return null; } },
  guess: function(t){ try { return require('./tradeguess.js').tradesIn(t); } catch (e) { return []; } }
};

/* ── the doc ── */
function normDoc(v){
  const d = Object.assign({}, obj(v));   /* every field kept (the CRM page's groups and anything newer) */
  d.v = 1; d.groups = obj(d.groups); d.settings = Object.assign({ autoInvite: false, approval: true }, obj(d.settings));
  d.settings.autoInvite = d.settings.autoInvite === true; d.settings.approval = d.settings.approval !== false;
  d.fixes = obj(d.fixes); d.subsArchived = obj(d.subsArchived); d.merges = obj(d.merges);
  return d;
}
async function readDoc(){ const r = await _D.read(); return { doc: normDoc(r.v), at: r.at }; }
/* the ONE change, on the row as it is now; fn(doc) → doc | null (nothing to do) */
async function update(fn){
  for (let i = 0; i < 4; i++) {
    const r = await _D.read();   /* throws when the cloud does not answer: nothing written */
    const before = normDoc(r.v), nGroups = Object.keys(before.groups).length;
    const next = fn(JSON.parse(JSON.stringify(before)));
    if (!next) return before;
    if (Object.keys(obj(next.groups)).length < nGroups) throw new Error('Not saved (a group would have been lost).');
    if (await _D.cas(next, r.at)) return next;
  }
  throw new Error('Someone else was saving the groups at the same moment — try again.');
}
async function log(entry){
  try {
    for (let i = 0; i < 3; i++) {
      const r = await _D.logRead(); const l = arr(obj(r.v).log);
      const next = { v: 1, log: l.concat([Object.assign({ at: new Date(_D.now()).toISOString() }, entry)]).slice(-LOG_MAX) };
      if (await _D.logCas(next, r.at)) return true;
    }
  } catch (e) { console.log('[subgroups] log failed: ' + (e && e.message)); }
  return false;
}

/* ── who (by ROLE, never a name): see / edit = an Admin / Owner, an estimator or the office; the auto-invite switches = Admin / Owner ── */
function roleOf(txt){ const t = low(txt); return { edit: /\b(admin|owner|estimat\w*|office)\b/.test(t), admin: /\b(admin|owner)\b/.test(t) && !/\bmarketing\b/.test(t) }; }

/* ── the directory: one row per sub ── */
function papersOf(rec, user, docs, vocab, trades){
  const r = rec || {}, files = arr(r.files), P = arr(user && user.papersCrm), items = arr(docs);
  const fk = function(re){ return files.some(function(f){ return f && re.test(s(f.kind) + ' ' + s(f.sub) + ' ' + s(f.label) + ' ' + s(f.name)); }); };
  const has = function(k){ return P.some(function(p){ return p && p.kind === k; }) || items.some(function(it){ return it && !it.rejected && s(it.type).indexOf(k === 'coi' ? 'insurance_general' : k) === 0; }); };
  const coiExp = s(r.insExp || r.coiExp || r.glExp || r.insuranceExp) || s((P.filter(function(p){ return p && p.kind === 'coi' && p.exp; }).map(function(p){ return p.exp; }).sort().reverse()[0]) || '') ||
    s((items.filter(function(it){ return it && /^insurance_general/.test(s(it.type)) && it.exp; }).map(function(it){ return it.exp; }).sort().reverse()[0]) || '');
  let licMissing = [];
  try { const TC = require('./trades.js'); licMissing = TC.licMissing(TC.split(arr(trades)), { files: files, license: r.license, licenseNumbers: r.licenseNumbers, licenseExp: r.licenseExp, licExpiration: r.licExpiration, papersCrm: P, items: items }, undefined, vocab); } catch (e) { licMissing = []; }
  const licStates = items.filter(function(it){ return it && /^license/.test(s(it.type)) && s(it.licState); }).map(function(it){ return C.stateOf(it.licState); }).filter(Boolean);
  return { w9: !!(r.w9 || fk(/w-?9/i) || has('w9')), coi: !!(r.coi || coiExp || fk(/\bcoi\b|liabil/i) || has('coi')), coiExp: C.ymd(coiExp), licMissing: licMissing, licStates: licStates };
}
/* patch SUBSORT: a person's correction stays with the sub when a bid-site sign-up gets its CRM record (its key changes from its e-mail to the record) */
function fixOf(doc, key, emails){ const F = obj(obj(doc).fixes); if (F[key]) return obj(F[key]); let b = {}; arr(emails).forEach(function(e){ const f = obj(F['e:' + low(e)]); if (s(f.at) > s(b.at)) b = f; }); return b; }
/* in: { recs (CRM Subs / Vendors records that are subs), users (bid-site accounts), docs {userId: items}, bids [bid data], invites [invite data],
   doc (the store), flags { com(flag, rec), res(flag, rec) }, blocked(email), noInvite(rec) → '' | why, decisions (gc_sub_same), match (sub-match), vocab, today } */
function buildSubs(I){
  I = I || {}; const SM = I.match || require('../../../sub-match.js'), vocab = I.vocab, today = I.today || C.today10(), doc = normDoc(I.doc);
  const out = {}, order = [];
  const put = function(key, rec, user){ if (!out[key]) { out[key] = { key: key, rec: rec || null, users: [] }; order.push(key); } if (user) out[key].users.push(user); if (rec && !out[key].rec) out[key].rec = rec; return out[key]; };
  const recs = arr(I.recs).filter(function(r){ return r && s(r.id); });
  recs.forEach(function(r){ put('c:' + s(r.id), r, null); });
  arr(I.users).filter(function(u){ return u && u.role === 'sub' && okEmail(u.email); }).forEach(function(u){
    let rec = u.crmSubId ? recs.find(function(r){ return s(r.id) === s(u.crmSubId); }) : null;
    if (!rec) { try { const m = SM.match({ email: u.email, phone: u.phone, company: u.company, dba: u.dbaName, name: u.name, city: u.businessCity, state: u.businessState, portalUserId: u.id, crmId: u.crmSubId }, recs, { decisions: I.decisions || {} }); if (m && m.kind === 'strong') rec = m.rec; } catch (e) { rec = null; } }
    put(rec ? 'c:' + s(rec.id) : 'e:' + low(u.email), rec, u);
  });
  /* bids → last bid / win rate (by e-mail) */
  const bidBy = {};
  arr(I.bids).forEach(function(b){ const e = low(b && (b.userEmail || b.email)); if (!e || b.withdrawn === true) return; const o = bidBy[e] || (bidBy[e] = { n: 0, won: 0, last: '' });
    o.n++; if (b.accepted === true || s(b.crmAwardedAt)) o.won++; const at = s(b.submittedAt || b.updatedAt); if (at > o.last) o.last = at; });
  const invBy = {}; arr(I.invites).forEach(function(v){ const e = low(v && v.email); if (e && !v.archivedAt) invBy[e] = (invBy[e] || 0) + 1; });
  const list = order.map(function(k){
    const e = out[k], r = e.rec || {}, u = e.users.find(function(x){ return x.approved; }) || e.users[0] || null;
    const fix = fixOf(doc, k, (SM.emailsOf ? SM.emailsOf(r) : [low(r.email)]).concat(e.users.map(function(x){ return low(x.email); })));   /* patch SUBSORT */
    const typed = arr(r.trades).concat([r.trade, r.cat]).concat(u ? arr(u.trades) : []).filter(function(x){ return typeof x === 'string' && s(x); });
    const nt = C.normTrades(typed, vocab);
    const trades = Array.isArray(fix.trades) ? fix.trades.map(C.fam) : nt.ids;
    const emails = (SM.emailsOf ? SM.emailsOf(r) : [low(r.email)]).concat(e.users.map(function(x){ return low(x.email); })).filter(okEmail).filter(function(x, i, a){ return a.indexOf(x) === i; });
    const phones = (SM.phonesOf ? SM.phonesOf(r) : []).concat(e.users.map(function(x){ return SM.phone10 ? SM.phone10(x.phone) : ''; })).filter(Boolean).filter(function(x, i, a){ return a.indexOf(x) === i; });
    const email = low(r.email) && okEmail(r.email) ? low(r.email) : (emails[0] || '');
    let status = 'approved';
    const portalSt = low(r.portal && r.portal.status);
    if (e.rec && portalSt && portalSt !== 'approved') status = /denied|archived|deleted/.test(portalSt) ? 'archived' : 'pending';
    if (!e.rec && u) status = u.approved ? 'approved' : (u.denied || u.archived || s(u.archivedAt)) ? 'archived' : 'pending';
    if (e.rec && u && u.approved) status = 'approved';
    if (r.archived === true) status = 'archived';
    const flagC = I.flags && I.flags.com ? I.flags.com(s(r.subFlag), Object.assign({}, r, { email: email, emails: emails, crmId: s(r.id) })) : (low(r.subFlag) === 'preferred' ? 'preferred' : '');
    const flagR = I.flags && I.flags.res ? I.flags.res(s(r.subFlag), Object.assign({}, r, { email: email, emails: emails, crmId: s(r.id) })) : '';
    if (low(r.subFlag) === 'dnu' || flagC === 'dnu' || (I.blocked && emails.some(function(x){ return !!I.blocked(x); }))) status = 'dnu';
    const arch = obj(doc.subsArchived[k]); if (arch.at && !arch.restoredAt && status !== 'dnu') status = 'archived';
    const b = emails.reduce(function(acc, x){ const o = bidBy[x]; if (o) { acc.n += o.n; acc.won += o.won; if (o.last > acc.last) acc.last = o.last; } return acc; }, { n: 0, won: 0, last: '' });
    const crews = parseInt(r.crewCount || r.crews || r.numCrews || (u && (u.crewCount || u.crewSize)), 10) || null;
    let noInvite = ''; try { noInvite = I.noInvite ? I.noInvite(Object.assign({}, r, { email: email, name: s(r.name || (u && u.name)), company: s(r.company || (u && u.company)), trades: typed })) : ''; } catch (x) { noInvite = ''; }
    return {
      key: k, crmId: s(r.id), portalUserId: s(u && u.id), company: s(r.company || r.name || (u && (u.company || u.name))), name: s(r.contact || (u && u.name)),
      email: email, emails: emails, phones: phones, onBidSite: !!(u && u.approved), inCrm: !!e.rec,
      trades: trades, tradesTyped: nt.typed, tradesMessy: Array.isArray(fix.trades) ? [] : nt.messy, tradesUnknown: Array.isArray(fix.trades) ? [] : nt.unknown,
      kinds: C.subKinds(u, r, fix), area: C.subArea(u, r, fix, vocab), crews: crews, status: status, noInvite: noInvite || '',
      papers: papersOf(r, u, u ? obj(I.docs)[s(u.id)] : null, vocab, trades.map(function(t){ return C.tradeLabel(t, vocab); })),
      prefCom: flagC === 'preferred' && status !== 'dnu', prefRes: flagR === 'preferred' && status !== 'dnu',
      bids: b.n, wins: b.won, winRate: b.n ? Math.round(100 * b.won / b.n) : null, lastBidAt: b.last, invitedCount: emails.reduce(function(n, x){ return n + (invBy[x] || 0); }, 0),
      src: { rec: e.rec, users: u ? [u].concat(e.users.filter(function(x){ return x !== u; })) : e.users },   /* patch SUBSORT: server only, never in subOut */
      fixed: fix.at ? { by: s(fix.byName || fix.by), at: s(fix.at) } : null, archivedAt: arch.at && !arch.restoredAt ? s(arch.at) : ''
    };
  });
  /* merges: the second record rides on the first (both stay as they are; the groups count them once) */
  const byKey = {}; list.forEach(function(x){ byKey[x.key] = x; });
  Object.keys(doc.merges).forEach(function(k){ const m = obj(doc.merges[k]); const a = byKey[s(m.into)], b = byKey[k]; if (!a || !b || m.undoneAt || a === b) return;
    b.mergedInto = a.key; ['trades', 'emails', 'phones', 'kinds', 'tradesTyped'].forEach(function(f){ a[f] = arr(a[f]).concat(arr(b[f])).filter(function(x, i, l){ return l.indexOf(x) === i; }); });
    a.mergedFrom = arr(a.mergedFrom).concat([b.key]); a.prefCom = a.prefCom || b.prefCom; a.prefRes = a.prefRes || b.prefRes; if (b.status === 'dnu') a.status = 'dnu'; a.bids += b.bids; a.wins += b.wins; a.winRate = a.bids ? Math.round(100 * a.wins / a.bids) : null; if (b.lastBidAt > a.lastBidAt) a.lastBidAt = b.lastBidAt; });
  return list.filter(function(x){ return !x.mergedInto; });
}

/* ── groups: what the staff page shows ── */
function groupsOf(doc){ return Object.keys(doc.groups).map(function(id){ return doc.groups[id]; }).filter(function(g){ return g && s(g.id) && s(g.name); }); }
function groupView(g, subs, vocab, today, job){
  const rule = g.rule ? C.cleanRule(g.rule, vocab) : null;
  const ms = rule ? C.members(rule, subs, { vocab: vocab, today: today, center: job ? C.jobPlace(job).zip : '' }) : subs.filter(function(x){ return arr(g.subs).some(function(k){ return k === x.key || k === 'c:' + x.crmId || k === x.crmId || k === 'e:' + x.email; }) && x.status !== 'dnu'; });
  const ok = rule ? ms.filter(function(x){ return C.papersOk(x, rule.trade, rule.states, today); }).length : ms.length;
  return { id: s(g.id), name: s(g.name), emoji: s(g.emoji), rule: rule, auto: g.auto === true, manual: !rule, autoInvite: g.autoInvite === true, archived: !!g.archived, n: ms.length, papersOkN: ok,
    members: ms.map(function(x){ return x.key; }), updatedAt: s(g.updatedAt), updatedBy: s(g.updatedBy) };
}
/* a sample job for the "who would be invited" preview: the newest open job this group fits, else a made-up one in the group's area */
function sampleJob(rule, jobs, vocab){
  const fit = arr(jobs).filter(function(j){ return j && j.draft !== true && !/^(draft|archived|deleted)$/i.test(s(j.status)) && C.jobFits(rule, j, vocab).ok; }).sort(function(a, b){ return s(b.createdAt).localeCompare(s(a.createdAt)); })[0];
  if (fit) return { job: fit, sample: false };
  const st = rule.states[0] || (rule.areas[0] === 'north-ms' ? 'ms' : 'tn'), city = rule.areas[0] === 'north-ms' ? 'Southaven, MS 38671' : st === 'ms' ? 'Tupelo, MS 38801' : st === 'ar' ? 'West Memphis, AR 72301' : 'Memphis, TN 38103';
  const k = rule.kinds[0] || 'commercial';
  return { job: { id: 'sample', title: 'Sample ' + C.tradeLabel(rule.trade, vocab) + ' job', address: '100 Main St, ' + city, projectType: k === 'multifamily' ? 'multifamily' : k, tradesSought: [C.tradeLabel(rule.trade, vocab)], visibility: 'public' }, sample: true };
}
function preview(g, subs, vocab, today, job, invited){
  const rule = C.cleanRule(g.rule || {}, vocab);
  const plan = C.autoPlan({ settings: { autoInvite: true }, groups: [Object.assign({}, g, { rule: rule, autoInvite: true })], subs: subs, job: job, invited: invited || [], vocab: vocab, today: today });
  return { job: { id: s(job.id), title: s(job.title), address: s(job.address), projectType: s(job.projectType), visibility: s(job.visibility) || 'public' }, fits: C.jobFits(rule, job, vocab),
    would: plan.on ? plan.members.map(function(x){ return x.key; }) : [], skipped: plan.on ? plan.skipped : null, private: !!plan.private, preferredGroup: plan.preferredGroup || '', why: plan.on ? '' : plan.why };
}

/* ── the directory, read live ── */
async function load(opts){
  opts = opts || {};
  const SP = _D.hub();
  const [data, users, docsRows, bidRows, invRows, vocab, flags, blocked, st] = await Promise.all([
    SP.crmData(), SP.listRows([SP.eq('collection', 'users')]).catch(function(){ return []; }), SP.listRows([SP.eq('collection', 'subdocs')]).catch(function(){ return []; }),
    SP.listRows([SP.eq('collection', 'bids')]).catch(function(){ return []; }), SP.listRows([SP.eq('collection', 'invites')]).catch(function(){ return []; }),
    _D.vocab(), _D.flaggers(), _D.blocked(), readDoc()]);
  let dec = {}; try { dec = obj((await SP.kvRead(['gc_sub_same'])).gc_sub_same); } catch (e) { dec = {}; }
  const docs = {}; docsRows.forEach(function(r){ if (r && r.id) docs[s(r.id)] = arr(r.data && r.data.items); });
  let IV = null; try { IV = require('./invitable.js'); } catch (e) { IV = null; }
  const subs = buildSubs({ recs: SP.crmSubList(data), users: users.map(function(r){ return r.data || {}; }), docs: docs, bids: bidRows.map(function(r){ return r.data || {}; }), invites: invRows.map(function(r){ return r.data || {}; }),
    doc: st.doc, flags: flags, blocked: blocked, noInvite: IV ? IV.blocked : null, decisions: dec, vocab: vocab, today: C.today10(_D.now()) });
  let jobs = []; if (opts.jobs) { try { jobs = (await SP.listRows([SP.eq('collection', 'jobs')])).map(function(r){ return r.data || {}; }); } catch (e) { jobs = []; } }
  return { subs: subs, doc: st.doc, at: st.at, vocab: vocab, jobs: jobs, invites: invRows.map(function(r){ return r.data || {}; }), today: C.today10(_D.now()) };
}
/* what a staff page may show of a sub (staff only — never a sub; never a tax id) */
function subOut(x, vocab){
  return { key: x.key, crmId: x.crmId, portalUserId: x.portalUserId, company: x.company, name: x.name, email: x.email, onBidSite: x.onBidSite, inCrm: x.inCrm,
    trades: x.trades, tradeLabels: x.trades.map(function(t){ return C.tradeLabel(t, vocab); }), tradesTyped: x.tradesTyped, kinds: x.kinds,
    area: { states: x.area.states, areaIds: x.area.areaIds, any: x.area.any, zip: x.area.zip, onFile: x.area.onFile, travelMiles: x.area.travelMiles }, crews: x.crews, status: x.status, noInvite: x.noInvite || undefined,
    papers: { w9: x.papers.w9, coi: x.papers.coi, coiExp: x.papers.coiExp, licMissing: x.papers.licMissing, ok: C.papersOk(x, '', [], null) && !x.papers.licMissing.length },
    prefCom: x.prefCom, prefRes: x.prefRes, bids: x.bids, wins: x.wins, winRate: x.winRate, lastBidAt: x.lastBidAt, invitedCount: x.invitedCount, fixed: x.fixed, archivedAt: x.archivedAt || undefined, mergedFrom: x.mergedFrom };
}
async function view(who, opts){
  opts = opts || {};
  const L = await load({ jobs: true });
  const groups = groupsOf(L.doc).map(function(g){ return groupView(g, L.subs, L.vocab, L.today, null); });
  const known = {}; groups.forEach(function(g){ known[g.id] = 1; });
  const suggested = C.defaultGroups(L.subs, L.vocab, L.today).filter(function(g){ return !known[g.id]; }).map(function(g){ return { id: g.id, name: g.name, rule: g.rule, n: g.n, auto: true }; });
  const cl = C.cleanup(L.subs, { vocab: L.vocab, today: L.today, guess: _D.guess });
  const TC = require('./trades.js');
  return { ok: true, canEdit: !!who.edit, canAdmin: !!who.admin, settings: L.doc.settings, subs: L.subs.map(function(x){ return subOut(x, L.vocab); }), groups: groups, suggested: suggested, cleanup: cl,
    gaps: C.gaps(L.subs, L.vocab, L.today, 3).filter(function(x){ return x.any > 0 || x.eligible > 0; }),
    trades: TC.TRADES.filter(function(t){ return !t.supply; }).map(function(t){ return { id: t.id, en: t.en }; }), kinds: C.KINDS.map(function(k){ return { id: k, en: C.KIND_LABEL[k] }; }),
    areas: [{ id: 'memphis-metro', en: 'Memphis metro' }, { id: 'north-ms', en: 'North MS' }, { id: 'shelby', en: 'Shelby County' }, { id: 'desoto', en: 'DeSoto County' }, { id: 'west-tn', en: 'West TN' }, { id: 'east-ar', en: 'East AR' }],
    jobs: L.jobs.filter(function(j){ return j && j.id && j.draft !== true && !/^(draft|archived|deleted)$/i.test(s(j.status)); }).sort(function(a, b){ return s(b.createdAt).localeCompare(s(a.createdAt)); }).slice(0, 40).map(function(j){ return { id: s(j.id), title: s(j.title), projectType: s(j.projectType), visibility: s(j.visibility) || 'public', autoInvite: s(j.autoInvite) }; }) };
}
/* the groups that fit ONE bid job, with their members' e-mails — for "👥 Invite a group" (pre-selects; the person reviews and sends as today) */
async function forJob(who, jobId){
  const SP = _D.hub(); const row = await SP.getRow('jobs', s(jobId)); if (!row || !row.data) return { code: 404, error: 'No such bid job.' };
  const job = row.data, L = await load({});
  const P = C.jobPlace(job);
  const out = groupsOf(L.doc).filter(function(g){ return !g.archived; }).map(function(g){
    const gv = groupView(g, L.subs, L.vocab, L.today, job), fits = g.rule ? C.jobFits(g.rule, job, L.vocab) : { ok: true, why: [] };
    const ms = L.subs.filter(function(x){ return gv.members.indexOf(x.key) > -1 && x.status === 'approved' && !x.noInvite && okEmail(x.email); });
    return { id: gv.id, name: gv.name, fits: fits.ok, why: fits.why, n: ms.length, rule: gv.rule, autoInvite: gv.autoInvite,
      members: ms.map(function(x){ return { email: x.email, company: x.company, name: x.name, trades: x.trades.map(function(t){ return C.tradeLabel(t, L.vocab); }), papersOk: gv.rule ? C.papersOk(x, gv.rule.trade, gv.rule.states.length ? gv.rule.states : (P.state ? [P.state] : []), L.today) : true, prefCom: x.prefCom, prefRes: x.prefRes }; }) };
  }).sort(function(a, b){ return (b.fits ? 1 : 0) - (a.fits ? 1 : 0) || a.name.localeCompare(b.name); });
  return { ok: true, jobId: s(job.id), autoInvite: s(job.autoInvite), master: L.doc.settings.autoInvite === true, groups: out };
}

/* ── staff actions ── body.op: get · save · archive · restore · defaults · preview · fix · subarchive · subrestore · merge · unmerge · settings · groupauto · jobauto · forjob · log */
function nowIso(){ return new Date(_D.now()).toISOString(); }
function byOf(who){ return { by: low(who.email), byName: s(who.name) || low(who.email) }; }
async function act(who, b){
  b = b || {}; const op = s(b.op) || 'get';
  if (!who || !who.edit) return { code: 403, error: 'Only an Admin, an estimator or the office manages sub groups.' };
  if (op === 'get') return view(who);
  if (op === 'forjob') return forJob(who, b.jobId);
  if (op === 'log') { try { return { ok: true, log: arr(obj((await _D.logRead()).v).log).slice(-200).reverse() }; } catch (e) { return { ok: true, log: [] }; } }
  if (op === 'preview') {
    const L = await load({ jobs: true }); const g = b.group && typeof b.group === 'object' ? b.group : L.doc.groups[s(b.id)];
    if (!g || !g.rule) return { code: 400, error: 'Pick a group with a rule.' };
    const rule = C.cleanRule(g.rule, L.vocab); let job = null, sample = false;
    if (s(b.jobId)) job = L.jobs.find(function(j){ return s(j.id) === s(b.jobId); }) || null;
    if (!job) { const sj = sampleJob(rule, L.jobs, L.vocab); job = sj.job; sample = sj.sample; }
    const inv = L.invites.filter(function(v){ return s(v.jobId) === s(job.id) && !v.archivedAt; }).map(function(v){ return low(v.email); });
    return Object.assign({ ok: true, sample: sample }, preview(Object.assign({}, g, { rule: rule }), L.subs, L.vocab, L.today, job, inv));
  }
  const at = nowIso(), me = byOf(who);
  if (op === 'save') {
    const g0 = obj(b.group), name = s(g0.name).slice(0, 80); if (!name) return { code: 400, error: 'Give the group a name.' };
    const V = await _D.vocab(); const rule = g0.rule ? C.cleanRule(g0.rule, V) : null;
    if (rule && !rule.trade) return { code: 400, error: 'Pick the trade for this group.' };
    const id = s(g0.id) || 'sg-' + rid();
    let keys = null; if (rule) { try { const L = await load({}); keys = C.members(rule, L.subs, { vocab: L.vocab, today: L.today }).map(function(x){ return x.crmId || 'e:' + x.email; }); } catch (e) { keys = null; } }   /* the CRM picker's chip ticks the same subs */
    const doc = await update(function(d){ const prev = obj(d.groups[id]);
      d.groups[id] = Object.assign({}, prev, { id: id, name: name, emoji: s(g0.emoji || prev.emoji).slice(0, 8), subs: keys || arr(prev.subs), labels: obj(prev.labels), createdBy: s(prev.createdBy) || me.byName, createdAt: s(prev.createdAt) || at,
        updatedAt: at, updatedBy: me.byName, rev: rid(), archived: false, archivedAt: '' }, rule ? { rule: rule } : {}, prev.auto && !g0.custom ? { auto: true } : { auto: false });
      if (prev.autoInvite === undefined) d.groups[id].autoInvite = false;   /* a new group never auto-invites until an Admin turns it on */
      return d; });
    return { ok: true, id: id, group: doc.groups[id] };
  }
  if (op === 'defaults') {   /* make (or refresh) the default trade × kind × area groups — saved filters, members worked out live */
    const L = await load({}); const want = C.defaultGroups(L.subs, L.vocab, L.today), pick = arr(b.ids).map(s);
    const list = pick.length ? want.filter(function(g){ return pick.indexOf(g.id) > -1; }) : want;
    let made = 0;
    await update(function(d){ list.forEach(function(g){ if (d.groups[g.id] && d.groups[g.id].archived) return; const prev = obj(d.groups[g.id]);
      if (!prev.id) made++;
      d.groups[g.id] = Object.assign({ autoInvite: false, createdBy: me.byName, createdAt: at, labels: {} }, prev, { id: g.id, name: s(prev.name) || g.name, rule: prev.rule || g.rule, auto: true, subs: L.subs.filter(function(x){ return C.matchSub(g.rule, x, { vocab: L.vocab }).ok; }).map(function(x){ return x.crmId || 'e:' + x.email; }), updatedAt: at, updatedBy: me.byName, rev: rid() }); });
      return made || list.length ? d : null; });
    return { ok: true, made: made, refreshed: list.length - made };
  }
  if (op === 'archive' || op === 'restore') {
    const id = s(b.id); let found = false;
    await update(function(d){ const g = d.groups[id]; if (!g) return null; found = true; g.archived = op === 'archive'; g.archivedAt = op === 'archive' ? at : ''; if (op === 'archive') g.autoInvite = false; g.updatedAt = at; g.updatedBy = me.byName; g.rev = rid(); return d; });
    return found ? { ok: true } : { code: 404, error: 'No such group.' };
  }
  if (op === 'fix') {   /* a staff-confirmed correction (a suggestion is only a suggestion until a person taps it) */
    const k = s(b.key); if (!/^(c|e):/.test(k)) return { code: 400, error: 'Which sub?' };
    const V = await _D.vocab(), f = obj(b.fix), ch = {};
    if (Array.isArray(f.trades)) { ch.trades = f.trades.map(s).filter(function(t){ return !!require('./trades.js').byId(t, V); }).map(C.fam); if (!ch.trades.length) return { code: 400, error: 'Pick at least one trade from the list.' }; }
    if (Array.isArray(f.kinds)) ch.kinds = f.kinds.map(low).filter(function(x){ return C.KINDS.indexOf(x) > -1; });
    if (Array.isArray(f.states)) ch.states = f.states.map(C.stateOf).filter(function(x){ return !!C.STATES[x]; });
    if (Array.isArray(f.areas)) ch.areas = f.areas.map(s).filter(function(x){ return !!require('./trades.js').areaById(x, V); });
    if (!Object.keys(ch).length) return { code: 400, error: 'Nothing to change.' };
    await update(function(d){ const prev = obj(d.fixes[k]); const hist = arr(prev.history).concat([{ at: at, by: me.by, byName: me.byName, set: ch, was: { trades: prev.trades, kinds: prev.kinds, states: prev.states, areas: prev.areas } }]).slice(-50);
      d.fixes[k] = Object.assign({}, prev, ch, { at: at, by: me.by, byName: me.byName, history: hist }); return d; });
    return { ok: true, key: k, fix: ch };
  }
  if (op === 'subarchive' || op === 'subrestore') {
    const k = s(b.key); if (!/^(c|e):/.test(k)) return { code: 400, error: 'Which sub?' };
    await update(function(d){ const prev = obj(d.subsArchived[k]);
      d.subsArchived[k] = op === 'subarchive' ? Object.assign({}, prev, { at: at, by: me.by, byName: me.byName, why: s(b.why).slice(0, 200), restoredAt: '' }) : Object.assign({}, prev, { restoredAt: at, restoredBy: me.by });
      return d; });
    return { ok: true };
  }
  if (op === 'merge' || op === 'unmerge') {
    const k = s(b.key), into = s(b.into); if (!/^(c|e):/.test(k) || (op === 'merge' && (!/^(c|e):/.test(into) || into === k))) return { code: 400, error: 'Pick the two subs.' };
    await update(function(d){ const prev = obj(d.merges[k]);
      d.merges[k] = op === 'merge' ? { into: into, at: at, by: me.by, byName: me.byName, history: arr(prev.history).concat(prev.into ? [{ into: prev.into, at: prev.at, undoneAt: prev.undoneAt }] : []) } : Object.assign({}, prev, { undoneAt: at, undoneBy: me.by });
      return d; });
    return { ok: true };
  }
  /* ── the auto-invite switches: Admin / Owner only ── */
  if (op === 'settings' || op === 'groupauto') {
    if (!who.admin) return { code: 403, error: 'Only an Admin turns auto-invite on or off.' };
    if (op === 'settings') {
      const doc = await update(function(d){ const st = Object.assign({}, d.settings);
        if (b.autoInvite !== undefined) st.autoInvite = b.autoInvite === true; if (b.approval !== undefined) st.approval = b.approval !== false;
        st.updatedAt = at; st.updatedBy = me.byName; st.history = arr(st.history).concat([{ at: at, by: me.by, autoInvite: st.autoInvite, approval: st.approval }]).slice(-100); d.settings = st; return d; });
      await log({ what: 'settings', autoInvite: doc.settings.autoInvite, approval: doc.settings.approval, by: me.by });
      return { ok: true, settings: doc.settings };
    }
    const id = s(b.id); let found = false;
    await update(function(d){ const g = d.groups[id]; if (!g || g.archived) return null; found = true; g.autoInvite = b.on === true; g.updatedAt = at; g.updatedBy = me.byName; g.rev = rid(); return d; });
    if (found) await log({ what: 'group', group: id, autoInvite: b.on === true, by: me.by });
    return found ? { ok: true } : { code: 404, error: 'No such group.' };
  }
  if (op === 'jobauto') {   /* this job: 'on' | 'off' | '' (follow the groups) — an Admin, an estimator or the office */
    const SP = _D.hub(), row = await SP.getRow('jobs', s(b.jobId)); if (!row || !row.data) return { code: 404, error: 'No such bid job.' };
    const v = low(b.value) === 'on' ? 'on' : low(b.value) === 'off' ? 'off' : '';
    const job = Object.assign({}, row.data, { autoInvite: v, updatedAt: at });
    job.log = arr(job.log).concat([{ at: at, by: me.byName, what: '👥 Auto-invite on this job: ' + (v || 'follow the groups') }]).slice(-300);
    await SP.upsertRows([SP.rowFor('jobs', job)], who.email);
    await log({ what: 'job', jobId: s(job.id), value: v, by: me.by });
    return { ok: true, autoInvite: v };
  }
  return { code: 400, error: 'Unknown op.' };
}

/* ── AUTO-INVITE: a job just went on the bid site → (only when the Admin switch is on) one ✅ Approvals item, or the invites at once when
   the Admin switched approval off. The invite itself is the existing path (bid-hub invite: ⛔ / blocked / already-invited skipped, the
   7 AM hold for evening sends, the same e-mail as a person's invite). While the switch is OFF nothing is queued or sent. ── */
async function plan(job){
  const L = await load({});
  const inv = L.invites.filter(function(v){ return s(v.jobId) === s(job.id) && !v.archivedAt; }).map(function(v){ return low(v.email); });
  return { L: L, p: C.autoPlan({ settings: L.doc.settings, groups: groupsOf(L.doc), subs: L.subs, job: job, invited: inv, vocab: L.vocab, today: L.today }) };
}
function apprId(job){ return 'appr_sai_' + s(job.id).replace(/[^A-Za-z0-9_-]/g, '').slice(-24) + '_' + new Date(_D.now()).toISOString().slice(0, 10).replace(/-/g, ''); }
async function onPosted(job, who){
  try {
    if (!job || !s(job.id)) return { ok: false, why: 'no job' };
    let st; try { st = await readDoc(); } catch (e) { return { ok: false, why: 'groups not readable' }; }
    if (st.doc.settings.autoInvite !== true) return { ok: true, off: true };   /* DEFAULT: off — nothing read further, nothing sent */
    const r = await plan(job), p = r.p;
    const base = { jobId: s(job.id), jobTitle: s(job.title).slice(0, 160), by: low(who && who.email) || 'auto' };
    if (!p.on) { await log(Object.assign({ what: 'skipped', why: p.why }, base)); return { ok: true, off: true, why: p.why }; }
    const ms = p.members.slice(0, 300);
    const info = Object.assign({}, base, { groups: p.groups, n: ms.length, keys: ms.map(function(x){ return /^c:/.test(x.key) ? x.key : 'bid-site account'; }), companies: ms.map(function(x){ return x.company; }).slice(0, 300), skipped: p.skipped, private: p.private });
    if (!ms.length) { await log(Object.assign({ what: 'skipped', why: 'Nobody eligible (approved, papers OK, not ⛔, not invited yet).' }, info)); return { ok: true, n: 0 }; }
    if (await _D.paused()) { await log(Object.assign({ what: 'held', why: 'data-entry mode' }, info)); return { ok: true, held: true }; }
    if (r.L.doc.settings.approval !== false) {
      const id = apprId(job), core = _D.core();
      const names = ms.map(function(x){ return x.company || x.name; }).filter(Boolean);
      const esc = function(t){ return s(t).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
      const html = '<p>Auto-invite <b>' + ms.length + ' sub' + (ms.length === 1 ? '' : 's') + '</b> to <b>' + esc(job.title) + '</b> from ' + p.groups.map(function(g){ return '“' + esc(g.name) + '”'; }).join(', ') + '.</p><p>' + names.slice(0, 60).map(esc).join(' · ') + (names.length > 60 ? ' …' : '') +
        '</p><p>Approve → each gets today\'s bid invite e-mail (one each, the same as a manual invite; evening invites wait for 7 AM). Reject → nobody is invited.</p>';
      const ok = await core.queueApproval({ id: id, kind: 'sub_autoinvite', channel: 'crm', title: 'Auto-invite ' + ms.length + ' sub' + (ms.length === 1 ? '' : 's') + ' to ' + s(job.title), pid: '', jobName: s(job.title),
        to: ms.length + ' sub' + (ms.length === 1 ? '' : 's') + ' (one e-mail each)', subject: 'Auto-invite ' + ms.length + ' subs — ' + s(job.title), html: html,
        meta: { jobId: s(job.id), emails: ms.map(function(x){ return x.email; }), groups: p.groups, companies: names.slice(0, 300), by: base.by, private: p.private } });
      await log(Object.assign({ what: ok ? 'queued' : 'error', apprId: id, why: ok ? '' : 'could not reach ✅ Approvals' }, info));
      return { ok: !!ok, queued: !!ok, apprId: id, n: ms.length };
    }
    const res = await _D.bidHub().invite({ email: 'auto-invite', name: 'Auto-invite', admin: false }, { jobId: s(job.id), emails: ms.map(function(x){ return x.email; }) });
    await log(Object.assign({ what: res && res.ok ? 'invited' : 'error', invited: res && res.invited, mailed: res && res.mailed, queuedMail: res && res.queued, why: res && res.error ? s(res.error) : '' }, info));
    return Object.assign({ auto: true }, res);
  } catch (e) { console.log('[subgroups] auto-invite: ' + (e && e.message)); return { ok: false, why: s(e && e.message) }; }
}
/* ✅ Approvals → Approve on a "sub_autoinvite" item (portal.js aqSend) */
async function onApproved(item){
  const m = obj(item && item.meta), jobId = s(m.jobId);
  let st; try { st = await readDoc(); } catch (e) { return { ok: false, error: 'The sub groups could not be read — nothing sent. Try again.' }; }
  if (st.doc.settings.autoInvite !== true) { await log({ what: 'skipped', jobId: jobId, why: 'approved after auto-invite was switched off — nothing sent' }); return { ok: false, error: 'Auto-invite was switched off — nothing sent.' }; }
  const SP = _D.hub(), row = await SP.getRow('jobs', jobId); if (!row || !row.data || /^(deleted|archived)$/i.test(s(row.data.status))) return { ok: false, error: 'The bid job is gone — nothing sent.' };
  if (low(row.data.autoInvite) === 'off') { await log({ what: 'skipped', jobId: jobId, why: 'turned off on the job before approval' }); return { ok: false, error: 'Auto-invite was turned off on this job — nothing sent.' }; }
  const emails = arr(m.emails).map(low).filter(okEmail);
  const ap = arr(item && item.approvals).slice(-1)[0] || {};
  const res = await _D.bidHub().invite({ email: low(ap.by || ap.email) || 'auto-invite', name: s(ap.name) || 'Auto-invite (approved)', admin: false }, { jobId: jobId, emails: emails });
  await log({ what: res && res.ok ? 'invited' : 'error', jobId: jobId, jobTitle: s(row.data.title).slice(0, 160), apprId: s(item && item.id), n: emails.length, invited: res && res.invited, mailed: res && res.mailed, queuedMail: res && res.queued, why: res && res.error ? s(res.error) : '', by: low(ap.by || ap.email) });
  return res && res.ok ? { ok: true, sent: true, invited: res.invited, mailed: res.mailed, queued: res.queued } : { ok: false, error: s(res && res.error) || 'Not sent.' };
}

module.exports = { KEY, LOG_KEY, normDoc, roleOf, buildSubs, fixOf, load, papersOf, groupView, groupsOf, preview, sampleJob, subOut, act, view, forJob, onPosted, onApproved, plan, log, update, apprId, _D };
