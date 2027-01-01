/* ============================================================================
   GrayCo — SUBS IN THE RIGHT GROUP, and who fits a bid job.   netlify/functions/_lib/subsort.js   (patch SUBSORT)

   Owner 12/28: "i need to make sure my subs are better grouped for that".
   Every sub and supplier: its trades (the one trade list, /trades-core.js, read by ./tradewords.js), sub or supplier, commercial /
   residential / both, area, papers on file, preferred. On top of the directory ./subgroups.js already keeps (same store, same history).
     · What counts by itself: their own sign-up answers and their profile, when the words say exactly one trade.
     · Not clear → never decided here. It goes on "Sort your subs" (Admin and office): what they wrote, what their bills, bids, jobs and
       scopes with us say, one tap for one sub or a whole group. A person's choice always wins and is never written over.
     · Not sorted → not picked for a job; the job says how many might fit.
   match() decides nothing for good: it makes the list a person looks at (./inviteok.js). Papers and licenses never keep a sub off it.
   ========================================================================== */
'use strict';
const TW = require('./tradewords.js'), C = require('./subgroups-core.js'), SGV = require('./suggestinv.js');
const TICK_MAX = 12, ROWS_MAX = 80;
function s(v){ return v == null || typeof v === 'object' ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function uniq(a){ return arr(a).filter((x, i, l) => x && l.indexOf(x) === i); }
function SG(){ return require('./subgroups.js'); }
const _D = { now: () => Date.now(), hub: () => require('../subportal.js')._hub, sg: SG, pool: jobId => require('../bid-hub.js')._test.subsList(jobId), off: async emails => { try { return (await require('./contactpref.js').check({ emails })).filter(h => h.what === 'email').map(h => h.to); } catch (e) { return []; } }, log: async () => 0 };

/* commercial / residential / both, only from what is on file */
function workOf(kinds){ const k = arr(kinds), c = k.some(x => /^(commercial|industrial|multifamily)$/.test(x)), r = k.some(x => /^(residential|insurance)$/.test(x)); return c && r ? 'both' : c ? 'commercial' : r ? 'residential' : ''; }
const WORK = { commercial: ['commercial'], residential: ['residential'], both: ['commercial', 'residential'] };
function areaText(a){ a = obj(a); if (a.any) return 'Everywhere'; const TC = require('../../../trades-core.js'), n = arr(a.areaIds).map(id => { const x = TC.areaById(id); return x ? s(x.en) : ''; }).filter(Boolean); return n.length ? n.slice(0, 3).join(', ') + (n.length > 3 ? ' +' + (n.length - 3) : '') : arr(a.typed).map(s).filter(Boolean).slice(0, 2).join(', ') || (a.travelMiles ? 'within ' + a.travelMiles + ' miles' : arr(a.states).map(x => s(x).toUpperCase()).join(', ')); }

/* where the company itself is: said when its work area is not on file; near() = the same city, or both in one metro area */
function baseOf(rec, u){ rec = obj(rec); u = obj(u); const m = /(?:^|,)\s*([^,\d]+?),?\s+([A-Za-z]{2})\.?(?:\s+\d{5}(?:-\d{4})?)?\s*$/.exec(s(rec.address || u.businessAddress)), city = s(u.businessCity) || s(rec.city), st = s(u.businessCity) ? s(u.businessState) || s(rec.state) : s(rec.city) ? s(rec.state) || s(u.businessState) : ''; return city ? { city, state: st } : m ? { city: s(m[1]), state: m[2] } : { city: '', state: '' }; }
function baseText(b){ return b.city ? b.city + (b.state ? ', ' + (b.state.length === 2 ? b.state.toUpperCase() : b.state) : '') : ''; }
function near(job, b){ const TC = require('../../../trades-core.js'), c = TC.norm(b.city), st = C.stateOf(b.state), J = TC.jobPlace(job || {}); if (!c || !/^(tn|ms|ar)$/.test(st) || !J.text) return false; if (J.state === st && (' ' + J.text + ' ').indexOf(' ' + c + ' ') > -1) return true;
  return TC.AREA_LIST.some(a => /-metro$/.test(a.id) && a.places.indexOf(c) > -1 && TC.areaFit(job, { serviceAreas: [a.id] }) === 'in'); }

/* ── what their work with us says (a suggestion with its reason, never an answer) ── */
function idsIn(list, V){ const o = []; arr(list).forEach(v => { v = s(v); if (!v) return; const r = TW.read(v.slice(0, 160), V); if (r.sure) r.ids.forEach(id => o.push(id)); }); return uniq(o.filter(id => !/^sup-/.test(id))); }
function loose(text, V){ let l = []; try { l = arr(require('./tradeguess.js').tradesIn(s(text).slice(0, 1500))); } catch (e) { l = []; } return idsIn(l, V); }
function evidence(I){
  const V = I.vocab, bill = {}, bid = {}, job = {}, sow = {}, kinds = {}, jobKind = {};
  const add = (m, k, ids) => { if (!s(k)) return; const o = m[s(k)] = m[s(k)] || {}; ids.forEach(id => { o[id] = (o[id] || 0) + 1; }); };
  arr(I.jobs).forEach(j => { if (j && s(j.id) && s(j.projectType)) jobKind[s(j.id)] = C.jobKinds(j); });
  arr(I.bills).forEach(b => { if (!b || low(b.type) !== 'sub' || /void|reject|deleted/i.test(s(b.status))) return; let ids = idsIn([b.trade, b.category, b.cat], V); if (!ids.length) ids = loose([b.desc, b.description, b.memo, b.notes].concat(arr(b.items || b.lines).map(x => obj(x).desc || obj(x).description || obj(x).name)).map(s).filter(Boolean).join('; '), V); add(bill, s(b.subId) ? 'c:' + s(b.subId) : '', ids); });
  arr(I.bids).forEach(b => { if (!b || b.withdrawn === true) return; const e = low(b.userEmail || b.email); if (!e) return; add(bid, 'e:' + e, idsIn([b.trade].concat(arr(b.trades)), V)); (jobKind[s(b.jobId)] || []).forEach(k => add(kinds, 'e:' + e, [k])); });
  arr(I.projects).forEach(p => arr(p && p.subs).forEach(x => { if (x && s(x.subId)) add(job, 'c:' + s(x.subId), idsIn([x.trade], V)); }));
  arr(I.scopes).forEach(x => { if (x && s(x.subId)) add(sow, 'c:' + s(x.subId), idsIn([x.trade], V).length ? idsIn([x.trade], V) : loose(s(x.title) + ' ' + s(x.body), V)); });
  return { bill, bid, job, sow, kinds };
}
const WORD = { bill: ['past bill', 'past bills'], bid: ['past bid', 'past bids'], job: ['job with us', 'jobs with us'], sow: ['scope from us', 'scopes from us'] };
/* one word inside a longer phrase ("Auto paint", "Roof tile") or the company name is only a guess: weak → no tick in front of it */
function suggest(x, typed, open, E, V){
  const keys = ['c:' + x.crmId].concat(arr(x.emails).map(e => 'e:' + e)), say = [], n = {};
  ['bill', 'job', 'sow', 'bid'].forEach(k => { const o = {}; keys.forEach(q => { const h = obj(E[k][q]); Object.keys(h).forEach(id => { o[id] = (o[id] || 0) + h[id]; }); }); Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 3).forEach(id => { n[id] = (n[id] || 0) + o[id]; say.push({ id, t: o[id] + ' ' + WORD[k][o[id] === 1 ? 0 : 1] + ': ' + TW.label(id, V) }); }); });
  const opts = uniq([].concat.apply([], open.map(o => o.options))), wrote = open.length ? 'They wrote: ' + open.map(o => '“' + s(o.typed).slice(0, 60) + '”').slice(0, 3).join(', ') : '';
  let ids = Object.keys(n).sort((a, b) => n[b] - n[a]); if (opts.length && ids.some(id => opts.indexOf(id) > -1)) ids = ids.filter(id => opts.indexOf(id) > -1); ids = ids.slice(0, 3);
  if (ids.length) return { ids, why: say.filter(q => ids.indexOf(q.id) > -1).slice(0, 3).map(q => q.t).concat(wrote ? [wrote] : []).join(' · '), options: opts };
  if (opts.length) return { ids: opts.length === 1 ? opts : [], why: wrote, options: opts, weak: true };
  const w = open.length ? loose(open.map(o => o.typed).join('; '), V) : []; if (w.length && !open.some(o => o.supply)) return { ids: w.slice(0, 3), why: wrote, options: [], weak: true };
  if (open.length) return { ids: [], why: wrote, options: [] };
  const nm = loose(x.company, V); return nm.length && !TW.sellerName(x.company) ? { ids: nm.slice(0, 2), why: 'Company name: ' + x.company, options: [], weak: true } : { ids: [], why: 'No trade on file', options: [] };
}

/* ── one row per company ── list = subgroups.buildSubs(); suppliers = CRM vendors that are not subs + supplier sign-ups */
function entries(I){
  const V = I.vocab, doc = obj(I.doc), E = evidence(I), out = [];
  arr(I.list).forEach(x => {
    const fx = obj(SG().fixOf(doc, x.key, x.emails)), rec0 = obj(obj(x.src).rec), u0 = obj(arr(obj(x.src).users)[0]), base = baseOf(rec0, u0), said = Array.isArray(fx.trades), typed = uniq(arr(x.tradesTyped).map(s)), R = TW.readList(typed, V), sup = R.ids.filter(id => /^sup-/.test(id));
    let ids = uniq((said ? fx.trades : R.ids.filter(id => !/^sup-/.test(id))).map(TW.fam)), open = said ? [] : R.open.filter(o => !o.supply && !(ids.length && (!o.options.length || o.options.some(id => ids.indexOf(id) > -1))));
    /* a supply store with a sub's trade: a person says which it is, until then it is not picked for a job */
    const other = fx.kind === 'other', eith = !fx.kind && !said && !ids.length && !open.length ? TW.either(R.items) : [], seller = fx.kind || said ? '' : TW.sellerName(x.company, rec0.dba, rec0.dbaName, u0.dbaName), says = !fx.kind && !said && (typed.some(TW.saysSupplier) || ids.some(id => sup.indexOf(TW.sellsFor(id)) > -1)), ask = !!((seller || says) && (ids.length || open.length)) || eith.length > 0;
    const isSup = fx.kind ? fx.kind === 'supplier' && !arr(fx.trades).length : !ask && !ids.length && !open.length && R.items.some(i => i.supply); let could = [];
    if (ask) { could = ids.length ? ids : eith; ids = []; } if (other) { ids = []; open = []; }
    const work = workOf(x.kinds), sg = said || isSup || other ? null : ask ? { supply: true, ids: could, options: uniq([].concat.apply([], open.map(o => o.options))), why: (seller ? 'The name reads like a store' + (seller === (s(x.company)) ? '' : ': ' + seller) : says ? 'Also says supplier' : 'We use these words for suppliers too') + ' · They wrote: ' + typed.filter(q => !/^subs?$/i.test(q)).map(q => '“' + q.slice(0, 60) + '”').slice(0, 3).join(', ') } : (ids.length && !open.length ? null : suggest(x, typed, open, E, V)), kd = work ? {} : arr(x.emails).reduce((m, e) => Object.assign(m, obj(E.kinds['e:' + e])), {});
    out.push({ key: x.key, crmId: s(x.crmId), email: s(x.email), emails: arr(x.emails), company: s(x.company) || s(x.name) || s(x.email), kind: other ? 'other' : isSup ? 'supplier' : 'sub', trades: isSup ? [] : ids, phones: arr(x.phones), base, sells: sup.length ? sup : isSup ? TW.sellsOf(R.items.reduce((a, i) => a.concat(i.ids), [])) : [],
      work, workHint: work ? '' : workOf(Object.keys(kd)), area: x.area, areaText: areaText(x.area) || (baseText(base) ? 'Based in ' + baseText(base) : ''), fixAreas: arr(fx.areas).concat(arr(fx.states).map(q => 'statewide-' + q)), papers: { w9: !!obj(x.papers).w9, coi: !!obj(x.papers).coi, coiOld: C.papersExpired(x.papers, I.today), lic: arr(obj(x.papers).licMissing) },
      pref: !!x.prefCom, prefRes: !!x.prefRes, status: s(x.status), noInvite: s(x.noInvite), bids: +x.bids || 0, wins: +x.wins || 0, by: said || fx.kind ? s(fx.byName || fx.by) || 'staff' : '', sorted: isSup || other || ids.length > 0, open: open.map(o => ({ typed: o.typed, options: o.options })),
      maybe: ids.length || !sg ? [] : uniq(sg.ids.concat(sg.options)), suggest: sg, src: x.src });
  });
  const seen = {}; out.forEach(x => { seen['c:' + x.crmId] = 1; x.emails.forEach(e => { seen['e:' + e] = 1; }); });
  arr(I.suppliers).forEach(r => { const id = s(r.id), e = low(r.email), k = r.portal === true ? 'e:' + e : 'c:' + id, co = s(r.company || r.name || r.n); if (!co || seen[k] || (e && seen['e:' + e])) return; seen[k] = 1; if (e) seen['e:' + e] = 1;
    const R = TW.readList([].concat(r.trades || [], r.sells || [], r.materials || [], [s(r.trade), s(r.cat), s(r.category)]).filter(v => typeof v === 'string' && v), V), a = C.subArea(r.portal === true ? r : null, r, null, V);
    out.push({ key: k, crmId: r.portal === true ? '' : id, email: e, emails: e ? [e] : [], company: co, kind: 'supplier', trades: [], sells: TW.sellsOf(R.ids.concat([].concat.apply([], R.items.map(i => i.options)))), work: '', workHint: '', area: a, areaText: areaText(a), fixAreas: [], papers: { w9: !!r.w9, coi: !!r.coi, coiOld: false, lic: [] }, pref: low(r.subFlag) === 'preferred', prefRes: false, status: low(r.subFlag) === 'dnu' ? 'dnu' : r.archived === true || s(r.archivedAt) ? 'archived' : 'approved', noInvite: '', bids: 0, wins: 0, by: '', sorted: true, open: [], maybe: [], suggest: null }); });
  return out;
}
function live(x){ return x.status === 'approved'; }

/* ── who fits ONE bid job ── pool = the invite picker's rows (bid-hub subsList: approved only, never blocked / do not use). I.off = addresses with e-mail switched off in the CRM: never on the list */
function match(I){
  const V = I.vocab, job = obj(I.job), T = TW.jobTrades(job, V), byKey = {}, res = C.isResidentialJob(job), cos = {}, order = [], off = {}; arr(I.off).forEach(e => { off[low(e)] = 1; });
  arr(I.entries).forEach(x => { byKey[x.key] = x; if (x.crmId) byKey['c:' + x.crmId] = byKey['c:' + x.crmId] || x; x.emails.forEach(e => { byKey['e:' + e] = byKey['e:' + e] || x; }); });
  arr(I.pool).filter(p => p && s(p.email) && !p.noInvite && p.flag !== 'dnu' && !p.unapproved && !/@(in\.)?grayco-cs\.com$/i.test(s(p.email))).forEach(p => { const x = byKey['c:' + s(p.coId || p.crmId || p.dupOf)] || byKey['e:' + low(p.email)], k = x ? x.key : 'p:' + s(p.coId || p.email); if (!cos[k]) { cos[k] = { x, L: [] }; order.push(k); } cos[k].L.push(p); });
  const out = { trades: T.items.map(t => ({ id: t.id, label: t.label, wide: t.wide, from: t.from, rows: [], unsorted: 0 })), unknown: T.unknown, place: SGV.placeOf(job), left: { invited: 0, area: 0, work: 0, off: 0 }, unsorted: 0 }, all = {};
  order.forEach(k => {
    const x = cos[k].x, L0 = cos[k].L, L = L0.filter(p => !off[low(p.email)]); if (!x || !live(x) || x.noInvite || x.kind !== 'sub') return;
    const main = L.find(p => !p.dupOf && !p.contactOf) || L.find(p => !p.dupOf) || L[0], done = L0.some(p => p.invited); if (done) all[k] = { x, invited: true, r: [] };
    if (!x.trades.length) { if (done) return; out.unsorted++; out.trades.forEach(t => { if (x.maybe.indexOf(t.id) > -1) t.unsorted++; }); return; }
    const hit = out.trades.filter(t => x.trades.indexOf(t.id) > -1); if (!hit.length) return;
    if (done) { out.left.invited++; return; } if (!main) { out.left.off++; return; }
    const src = obj(x.src), rec = src.rec || null, u = arr(src.users)[0] || null; if (SGV.inactive(rec)) return;
    let area = SGV.areaOf(job, rec, x.fixAreas.length ? Object.assign({}, u, { serviceAreas: arr(u && u.serviceAreas).concat(x.fixAreas) }) : u, V); if (area === 'out') { out.left.area++; return; } if (area !== 'in' && near(job, x.base)) area = 'base';
    if (x.work && (res ? x.work === 'commercial' : x.work === 'residential')) { out.left.work++; return; }
    const lic = uniq([].concat.apply([], L.map(p => arr(p.licNeeded))).map(TW.fam)), pref = res ? x.prefRes : x.pref || L.some(p => low(p.flag) === 'preferred');
    hit.forEach(t => { const notes = []; if (area === 'in') notes.push('Works in ' + (out.place || 'this area')); else notes.push(baseText(x.base) ? 'Based in ' + baseText(x.base) + '; work area not on file' : 'Area not on file'); if (!x.work) notes.push('Commercial or residential: not on file'); if (x.wins) notes.push(x.wins + (x.wins === 1 ? ' job won' : ' jobs won')); else if (x.bids) notes.push(x.bids + (x.bids === 1 ? ' past bid' : ' past bids'));
      const need = lic.indexOf(t.id) > -1, miss = [x.papers.w9 ? '' : 'W-9', x.papers.coi ? (x.papers.coiOld ? 'new insurance' : '') : 'insurance'].filter(Boolean);
      const row = { email: low(main.email), company: x.company, key: x.key, pref, area, work: x.work, onBidSite: L.some(p => p.onBidSite), notes, lic: need ? 'License needed before award' : '', papers: miss.length ? 'Missing: ' + miss.join(', ') : '', bids: x.bids, wins: x.wins, tick: !t.wide && (pref || area === 'in' || area === 'base') }; t.rows.push(row); (all[k] = all[k] || { x, invited: false, r: [] }).r.push(row); });
  });
  /* one company in the list twice (the same phone number, or the same name): one of them is picked, the others say why */
  const SM = require('../../../sub-match.js'), A = Object.keys(all).map(k => all[k]), top = q => q.r.some(r => r.tick), own = {};
  A.sort((a, b) => (b.invited - a.invited) || (top(b) - top(a)) || (b.x.pref - a.x.pref) || (b.r.some(r => r.onBidSite) - a.r.some(r => r.onBidSite)) || b.x.wins - a.x.wins || b.x.bids - a.x.bids || a.x.company.localeCompare(b.x.company)).forEach(q => {
    const co = SM.normCo(q.x.company), ids = q.x.phones.map(p => 't' + p).concat(co.length > 3 ? ['n' + co] : []), hit = ids.find(i => own[i]), m = hit ? own[hit] : q; ids.forEach(i => { own[i] = own[i] || m; });
    if (m !== q) q.r.forEach(r => { r.tick = false; r.same = 'Same ' + (hit[0] === 't' ? 'phone number' : 'company name') + ' as ' + m.x.company + (m.invited ? ', invited already' : ''); }); });
  const AR = { in: 0, base: 1 }, ar = r => AR[r.area] === undefined ? 2 : AR[r.area];
  out.trades.forEach(t => { t.rows.sort((a, b) => (b.pref - a.pref) || ar(a) - ar(b) || (a.work ? 0 : 1) - (b.work ? 0 : 1) || b.wins - a.wins || b.bids - a.bids || a.company.localeCompare(b.company)); t.more = Math.max(0, t.rows.length - ROWS_MAX); t.rows = t.rows.slice(0, ROWS_MAX); let n = 0; t.rows.forEach(r => { if (r.tick && ++n > TICK_MAX) r.tick = false; }); });
  out.n = uniq([].concat.apply([], out.trades.map(t => t.rows.filter(r => r.tick).map(r => r.email)))).length; out.fit = uniq([].concat.apply([], out.trades.map(t => t.rows.map(r => r.email)))).length;
  return out;
}

/* ── live ── */
async function load(){
  const H = _D.hub(), d = obj(await H.crmData()), L = await _D.sg().load({ jobs: true }), rows = async c => (await H.listRows([H.eq('collection', c)]).catch(() => [])).map(r => r && r.data).filter(Boolean), [bids, users] = await Promise.all([rows('bids'), rows('users')]);
  const subIds = {}; arr(H.crmSubList(d)).forEach(r => { subIds[s(r.id)] = 1; }); const T = obj(d.gc_tombstones), cut = {}; arr(d.gc_deleted_vendors).forEach(id => { cut[s(id)] = 1; });
  const sup = arr(d.vendors).filter(v => v && s(v.id) && v.isSub !== true && !subIds[s(v.id)] && !cut[s(v.id)] && !T['vendors:' + s(v.id)] && !(v.archived === true && s(v.mergedInto))).concat(users.filter(u => u.role === 'supplier' && u.approved === true).map(u => Object.assign({}, u, { portal: true })));
  const I = { list: L.subs, doc: L.doc, vocab: L.vocab, today: L.today, jobs: L.jobs, bids, bills: arr(d.invoices).concat(arr(d.invs)), projects: arr(d.projects), scopes: arr(d.scopes), suppliers: sup };
  return { entries: entries(I), vocab: L.vocab, doc: L.doc, subs: L.subs, at: _D.now() };
}
async function forJob(job, dir){ const D = dir || await load(), pool = await _D.pool(s(job && job.id)); return match({ job, pool, entries: D.entries, vocab: D.vocab, off: await _D.off(uniq(arr(pool).map(p => low(p && p.email)).filter(Boolean))) }); }

/* ── "Sort your subs": the same answer for many at once ── */
function sortList(E, V){
  const g = {}, put = (id, base, x, why) => { const o = g[id] = g[id] || Object.assign({ id, subs: [] }, base); o.subs.push({ key: x.key, company: x.company, why, weak: x.suggest && x.suggest.weak && base.what === 'trade' || undefined, ids: base.what === 'supply' ? x.suggest.ids : undefined, has: x.trades.map(t => TW.label(t, V)) }); };
  E.filter(x => live(x) && x.kind === 'sub' && !x.noInvite).forEach(x => {
    if (x.suggest && (!x.trades.length || x.open.length)) { const q = x.suggest, ids = x.trades.concat(q.ids).filter((t, i, a) => a.indexOf(t) === i);
      if (q.supply) put('s:', { what: 'supply', ids: [], labels: [], options: [] }, x, q.why); else if (q.ids.length) put('t:' + ids.slice().sort().join('+'), { what: 'trade', ids, labels: ids.map(t => TW.label(t, V)), options: q.options }, x, q.why); else if (q.options.length) put('o:' + q.options.slice().sort().join('+') + '|' + x.trades.join('+'), { what: 'pick', ids: x.trades, labels: x.trades.map(t => TW.label(t, V)), options: q.options }, x, q.why); else put('n:' + x.trades.join('+'), { what: 'none', ids: x.trades, labels: x.trades.map(t => TW.label(t, V)), options: [] }, x, q.why); }
    else if (x.trades.length && !x.work) put('w:' + (x.workHint || 'none'), { what: 'work', work: x.workHint }, x, x.workHint ? 'Bids on ' + (x.workHint === 'both' ? 'commercial and residential' : x.workHint) + ' jobs' : 'Not on file');
  });
  const R = { trade: 0, supply: 1, pick: 2, none: 3, work: 4 };
  return Object.values(g).map(o => { o.options = arr(o.options).map(id => ({ id, label: TW.label(id, V) })); o.subs.sort((a, b) => (a.weak ? 1 : 0) - (b.weak ? 1 : 0) || a.company.localeCompare(b.company)); return o; }).sort((a, b) => R[a.what] - R[b.what] || b.subs.length - a.subs.length);
}
function tidyOf(doc, subs, V, today){   /* saved groups nobody is in, and the second one of two that are the same */
  const G = obj(obj(doc).groups), seen = {}, out = [];
  Object.keys(G).map(id => G[id]).filter(g => g && s(g.id) && s(g.name) && !g.archived).sort((a, b) => (b.autoInvite === true) - (a.autoInvite === true) || (a.auto === true) - (b.auto === true) || s(a.createdAt).localeCompare(s(b.createdAt))).forEach(g => {
    const rule = g.rule ? C.cleanRule(g.rule, V) : null, ms = rule ? C.members(rule, subs, { vocab: V, today }).map(x => x.key) : arr(g.subs).map(s).filter(Boolean), k = (rule ? JSON.stringify([rule.trade, rule.kinds, rule.states, rule.areas, !!rule.preferredOnly, !!rule.papersOk]) : low(g.name)) + '|' + ms.slice().sort().join(',');
    if (!ms.length) out.push({ id: s(g.id), name: s(g.name), why: 'empty' }); else if (seen[k]) out.push({ id: s(g.id), name: s(g.name), why: 'same as ' + seen[k] }); else seen[k] = s(g.name); });
  return out;
}
/* the groups that are no trade. A company we never invite (a rental vendor, a permit office) is not waiting to be sorted */
const LAST = { suppliers: 'Suppliers', other: 'Not for bids', unsorted: 'Not sorted yet' };
function groupOf(x){ return x.kind === 'supplier' ? 'suppliers' : x.kind === 'other' || (x.noInvite && !x.trades.length) ? 'other' : x.trades.length ? '' : 'unsorted'; }
async function view(who){
  const D = await load(), V = D.vocab, TC = require('../../../trades-core.js'), can = !!(who && who.sort), n = {}, E = D.entries.filter(live);
  E.forEach(x => (groupOf(x) ? [groupOf(x)] : x.trades).forEach(t => { n[t] = (n[t] || 0) + 1; }));
  const groups = Object.keys(n).filter(id => !LAST[id]).map(id => ({ id, label: TW.label(id, V), n: n[id] })).sort((a, b) => a.label.localeCompare(b.label)); Object.keys(LAST).forEach(id => { if (n[id]) groups.push({ id, label: LAST[id], n: n[id] }); });
  const out = { ok: true, canSort: can, groups, subs: E.map(x => ({ key: x.key, crmId: x.crmId || undefined, company: x.company, kind: x.kind, in: groupOf(x) || undefined, by: can && x.by ? 1 : undefined, trades: x.trades, sells: x.sells.length ? x.sells.map(t => s(TC.label(t, 'en', V))) : undefined, work: x.work, area: x.areaText, pref: x.pref || undefined, w9: x.papers.w9, coi: x.papers.coi && !x.papers.coiOld, coiOld: x.papers.coiOld || undefined, lic: x.papers.lic.length ? 1 : undefined, onSite: /^e:/.test(x.key) || undefined })).sort((a, b) => (b.pref ? 1 : 0) - (a.pref ? 1 : 0) || a.company.localeCompare(b.company)) };
  if (can) { out.sort = sortList(D.entries, V); out.sortN = n.unsorted || 0; out.trades = TC.TRADES.filter(t => !t.supply && t.id !== 'plumbing-new').map(t => ({ id: t.id, label: TW.label(t.id, V) })).concat(arr(V && V.added).map(a => ({ id: s(a.id), label: s(a.en) })).filter(a => a.id && a.label)); out.tidy = tidyOf(D.doc, D.subs, V, D.at ? C.today10(D.at) : ''); }
  return out;
}
/* a person's answers: [{ key, trades?: [ids], work?: 'commercial' | 'residential' | 'both', kind?: 'supplier' | 'sub' | 'other' (not for bids), again?: true (ask once more) }], many at once; the store keeps who, when and what it was */
async function set(who, b){
  if (!(who && who.sort)) return { code: 403, error: 'Only an Admin or the office sorts the subs.' };
  const G = _D.sg(), V = await G._D.vocab(), TC = require('../../../trades-core.js'), at = new Date(_D.now()).toISOString(), by = low(who.email), byName = s(who.name) || by, L = [];
  for (const q of arr(b && b.set).slice(0, 300)) { const k = s(q && q.key), ch = {}; if (!/^(c|e):.+/.test(k)) continue;
    if (Array.isArray(q.trades)) { const t = uniq(q.trades.map(s).filter(id => !!TC.byId(id, V) && !/^sup-/.test(id)).map(TW.fam)); if (t.length) { ch.trades = t; ch.kind = 'sub'; } }
    if (WORK[s(q.work)]) ch.kinds = WORK[s(q.work)]; if (/^(supplier|other)$/.test(s(q.kind))) { ch.kind = s(q.kind); ch.trades = []; } else if (s(q.kind) === 'sub') ch.kind = 'sub'; if (q.again === true) { ch.kind = ''; ch.trades = null; } if (Object.keys(ch).length) L.push({ k, ch }); }
  if (!L.length) return { code: 400, error: 'Pick a trade first.' };
  await G.update(d => { L.forEach(x => { const p = obj(d.fixes[x.k]); d.fixes[x.k] = Object.assign({}, p, x.ch, { at, by, byName, history: arr(p.history).concat([{ at, by, byName, set: x.ch, was: { trades: p.trades, kinds: p.kinds, kind: p.kind } }]).slice(-50) }); }); return d; });
  return { ok: true, saved: L.length };
}
async function tidy(who){
  if (!(who && who.sort)) return { code: 403, error: 'Only an Admin or the office does this.' };
  const D = await load(), T = tidyOf(D.doc, D.subs, D.vocab, C.today10(D.at)), at = new Date(_D.now()).toISOString(); if (!T.length) return { ok: true, put: 0 };
  await _D.sg().update(d => { T.forEach(t => { const g = d.groups[t.id]; if (g && !g.archived) Object.assign(g, { archived: true, archivedAt: at, autoInvite: false, archivedWhy: t.why, updatedAt: at, updatedBy: s(who.name) || low(who.email) }); }); return d; });
  return { ok: true, put: T.length };
}
module.exports = { entries, match, load, forJob, view, set, tidy, sortList, tidyOf, workOf, TICK_MAX, _D };
