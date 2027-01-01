// netlify/functions/_lib/mktmeet.js — patch MKTMEET: the marketing meeting's server side (soc.js op 'mktmeet').
// Kept here (server-only table, never a schedule row): gc_mktmeet { rules, moves, people } = what an Admin changed · gc_mktmeet_notes = the notes,
// one box per person per meeting, so two people who write at once never write over each other. The dates themselves are worked out
// (_lib/mktmeet-core.js), the same way for everyone, so a meeting can not be there twice.
// Acts: get · open { key } (what to go over + notes) · note { key, text } · Admins: rule { time, mins, work, people } · move { key, date, time } ·
// cancel { key } · back { key }. Nothing is sent to anyone from here.
'use strict';
const K = require('./mktmeet-core.js'), KEY = 'gc_mktmeet', NOTES = 'gc_mktmeet_notes';
K.use(require('./taxcal.js').holidays);
const s = function(v){ return v == null ? '' : String(v).trim(); }, low = function(v){ return s(v).toLowerCase(); }, arr = function(v){ return Array.isArray(v) ? v : []; };
function L(){ return require('../bid-inbox.js')._lib; }
function MM(){ return require('./mm.js'); }
function M(){ return require('./mkt.js'); }
const BUSY = 'It did not save just now. Try again in a minute.';
/* a read that failed is an error, never "nothing was changed" */
async function read(key){ return (await L().kvRead(key)).v; }
async function settings(){ return K.norm(await read(KEY)); }
async function change(key, fn){ let err = ''; const r = await L().kvCas(key, function(v){ v = v && typeof v === 'object' ? v : {}; err = fn(v) || ''; return err ? undefined : v; }); if (err) return { err: err }; return { v: r.value }; }
function roleText(u, roles){ try { return require('./roles.js').gateText(u && u.role, { gc_roles: roles }); } catch (e) { return s(u && u.role); } }

/* who: the marketing sign-in, the employee whose position is Marketing Manager, Admins; others only when an Admin ticked them and their role may */
async function member(who, admin, users, cfg, roles){
  if (admin || who.marketing) return true;
  if (await MM().isPosition(who, users)) return true;
  const mine = users.filter(function(u){ return u && low(u.email) === low(who.email); });
  return mine.length > 0 && mine.every(function(u){ return K.seat(roleText(u, roles)) === 'ok' && K.isIn(cfg, u, roleText(u, roles)); });
}
function canTick(users, roles){ const seen = {}; return users.filter(function(u){ const e = low(u && u.email); if (!e || seen[e] || K.gone(u) || K.seat(roleText(u, roles)) !== 'ok') return false; seen[e] = 1; return true; }).map(function(u){ return { email: low(u.email), name: s(u.name) || low(u.email), role: s(u.role) }; }); }
/* amounts, phones and e-mails out of words other people typed */
function clean(t){ const X = MM(); return X.scrubText(X.maskMoney(s(t))).replace(/(\bbudget\b|\bcosts?\b)([^.\n\d$]{0,20})\d[\d,]*/gi, '$1$2$•••'); }

/* what to go over: counted since the last meeting, only from what the CRM has; no source or no answer = the line is left out */
async function agenda(o, prev, users){
  const now = Date.now(), from = K.startMs(prev), to = Math.min(now, K.startMs(o)), d0 = prev.date, d1 = K.central(to).ymd, last = d1 === o.date && prev.date !== o.date;
  const inWin = function(v){ v = s(v); if (!v) return false; if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v >= d0 && (last ? v < d1 : v <= d1); const t = Date.parse(v); return t >= from && t <= to; };
  const top = function(m){ return Object.keys(m).sort(function(a, b){ return m[b] - m[a] || (a < b ? -1 : 1); }).map(function(k){ return k + ' ' + m[k]; }).join(' · '); };
  const names = function(l){ const t = l.map(function(x){ return clean(x).slice(0, 70); }).filter(Boolean); return t.slice(0, 4).join(' · ') + (t.length > 4 ? ' · and ' + (t.length - 4) + ' more' : ''); };
  const cap = function(p, ms){ let t; return Promise.race([p, new Promise(function(r){ t = setTimeout(function(){ r(null); }, ms); })]).catch(function(){ return null; }).then(function(v){ clearTimeout(t); return v; }); };
  const got = await Promise.all([cap(M().readDoc(), 7000), cap(M().crmData(['leads']), 7000), cap(require('./mmphotos.js').index(), 7000), cap(require('../portal.js')._core.kvListRead('gc_office_tasks'), 7000)]);
  const doc = got[0], leads = arr(got[1] && got[1].leads), ph = arr(got[2] && got[2].photos), tasks = arr(got[3] && got[3].list), out = [], recs = function(c){ return doc ? M()._recs(doc, c) : []; };
  if (leads.length) { const by = {}; let n = 0; leads.forEach(function(l){ if (!l || l.deleted || l.softLead || !inWin(l.createdAt || l.receivedAt || l.created || l.date)) return; const src = MM().sourceOf(l); if (!src) return; n++; by[src.source] = (by[src.source] || 0) + 1; }); out.push({ k: 'leads', l: 'New leads', n: n, d: clean(top(by)) }); }
  const posts = recs('posts');
  if (posts.length) {
    const p = posts.filter(function(x){ return x.status === 'posted' && inWin(x.postedAt); }), w = posts.filter(function(x){ return x.status === 'waiting'; });
    out.push({ k: 'posts', l: 'Posts that went out', n: p.length, d: names(p.map(function(x){ return x.title; })) }); out.push({ k: 'waiting', l: 'Posts waiting for approval', n: w.length, d: names(w.map(function(x){ return x.title; })) });
  }
  const rev = recs('reviews');
  /* the day the review was written; "at" is the last time the record changed (an answer to an old review is not a new review) */
  if (rev.length) { const r = rev.filter(function(x){ return inWin(x.date || x.createdAt || x.at); }), st = {}; r.forEach(function(x){ const n = Math.round(+x.rating); if (n >= 1 && n <= 5) st[n] = (st[n] || 0) + 1; }); out.push({ k: 'reviews', l: 'Reviews received', n: r.length, d: Object.keys(st).sort().reverse().map(function(n){ return n + ' stars: ' + st[n]; }).join(' · ').replace('1 stars', '1 star') }); }
  if (ph.length) out.push({ k: 'photos', l: 'Job photos added', n: ph.filter(function(x){ return inWin(x.at); }).length, d: '' });
  const ex = recs('experiments');
  if (ex.length) { const run = ex.filter(function(x){ return /^(running|results)$/.test(s(x.stage)); }), nw = ex.filter(function(x){ return !/^(running|results|keep|kill)$/.test(s(x.stage)) && inWin(x.createdAt); }); out.push({ k: 'ideas', l: 'Ideas being tried, and new ones', n: run.length + nw.length, d: names(run.map(function(x){ return s(x.title) + ' (being tried)'; }).concat(nw.map(function(x){ return s(x.title) + ' (new)'; }))) }); }
  if (tasks.length) {
    const mk = users.filter(function(u){ return !K.gone(u) && K.seat(u.role) === 'mkt'; }).map(function(u){ return low(u.email); });
    const t = tasks.filter(function(x){ return x && !x.done && !x.deleted && !x.personal && !x.self && (MM().mine(x, '-', 'marketing') || !/^mkt_pay_/.test(s(x.id)) && mk.some(function(e){ return low(x.addedByEmail) !== e && MM().mine(x, e, ''); })); });
    out.push({ k: 'tasks', l: 'Open marketing tasks', n: t.length, d: names(t.map(function(x){ return x.label; })) });
  }
  return out;
}
/* the notes of one meeting: my own words as I wrote them; other people's words without amounts (an Admin sees all of it) */
function notesOf(all, key, me, admin){
  const m = (all && all.m && all.m[key]) || {};
  const l = Object.keys(m).filter(function(e){ return m[e] && s(m[e].text); }).sort(function(a, b){ return s(m[a].at) < s(m[b].at) ? -1 : 1; });
  return { mine: m[me] ? String(m[me].text || '') : '', others: l.filter(function(e){ return e !== me; }).map(function(e){ return { by: s(m[e].name), at: s(m[e].at), text: admin ? s(m[e].text) : clean(m[e].text) }; }),
    all: l.map(function(e){ return { by: s(m[e].name), at: s(m[e].at), text: admin || e === me ? s(m[e].text) : clean(m[e].text) }; }) };
}

async function op(body, who, x){
  const act = s(body.act) || 'get', users = arr(x.users), me = low(who.email), own = users.filter(function(u){ return u && low(u.email) === me; });
  /* an Admin: the sign-in list or the people list says Admin / Owner ("Office Admin" is the office) */
  const admin = !who.marketing && (require('./staff-role.js').isAdmin(who) || own.length > 0 && own.every(function(u){ return !K.gone(u) && K.seat(u.role) === 'admin'; }));
  const no = function(c, t){ return { status: c, out: { ok: false, error: t } }; };
  let cfg, roles = null; try { cfg = await settings(); } catch (e) { return no(503, 'The marketing meetings could not be read just now. Try again in a minute.'); }
  if (!users.length && !who.marketing) return no(503, 'The people list could not be read just now. Try again in a minute.');
  if (!admin && !who.marketing) try { roles = (await M().crmData(['gc_roles'])).gc_roles; } catch (e) {}
  if (!(await member(who, admin, users, cfg, roles))) return act === 'get' ? { status: 200, out: { ok: true, member: false } } : no(403, 'The marketing meeting is for the Marketing Manager and Admins.');
  const view = function(c){ c = K.norm(c); const o = { ok: true, member: true, admin: admin, cfg: { rules: c.rules, moves: c.moves } }; if (admin) { o.cfg.people = c.people; o.can = canTick(users, roles); } return { status: 200, out: o }; };
  if (act === 'get') return view(cfg);
  const key = s(body.key), cur = K.item(cfg, key);
  if (act !== 'rule' && !cur) return no(400, 'There is no marketing meeting on that day.');
  if (act === 'open') {
    const prev = K.before(cfg, cur); let nt = null; try { nt = await read(NOTES) || {}; } catch (e) { return no(503, 'The notes could not be read just now. Try again in a minute.'); }
    const my = notesOf(nt, key, me, admin), lst = prev.key ? notesOf(nt, prev.key, me, admin).all : [], o = { ok: true, key: key, since: prev.date, agenda: [], mine: my.mine, others: my.others, last: lst.length ? { date: prev.date, notes: lst } : null, cfg: view(cfg).out.cfg };   /* cfg: a page left open shows a moved meeting right when it is opened */
    if (K.startMs(prev) > Date.now()) o.later = prev.date; else o.agenda = await agenda(cur, prev, users);
    return { status: 200, out: o };
  }
  if (act === 'note') {
    const text = String(body.text == null ? '' : body.text).slice(0, 8000), at = new Date().toISOString(), name = s(who.name) || s((users.find(function(u){ return low(u && u.email) === me; }) || {}).name) || me.split('@')[0];
    try { await change(NOTES, function(v){ v.m = v.m || {}; const m = v.m[key] = v.m[key] || {}, o = m[me]; if (o && o.text === text) return ''; m[me] = { text: text, name: name, at: at, hist: arr(o && o.hist).concat(o && s(o.text) ? [{ text: o.text, at: o.at }] : []) }; }); } catch (e) { return no(503, BUSY); }
    return { status: 200, out: { ok: true, at: at } };
  }
  if (!admin) return no(403, 'Only an Admin changes the marketing meetings.');
  const now = Date.now(), today = K.central(now), by = s(who.name) || me; let fn;
  if (act === 'rule') {
    if (body.time !== undefined && !K.isTime(body.time)) return no(400, 'Pick a time.');
    if (body.mins !== undefined && !(+body.mins >= 15 && +body.mins <= 480)) return no(400, 'Pick how long it takes.');
    const okP = canTick(users, null).map(function(p){ return p.email; });
    fn = function(v){
      const c = K.norm(v), was = c.rules[c.rules.length - 1], n = { from: today.ymd, time: body.time || was.time, mins: body.mins ? Math.round(+body.mins) : was.mins, work: Array.isArray(body.work) ? body.work.map(s).filter(Boolean).slice(0, 20) : was.work };
      if (Array.isArray(body.people)) v.people = body.people.map(low).filter(function(e, i, a){ return okP.indexOf(e) >= 0 && a.indexOf(e) === i; });
      /* counts from today on; today's meeting that has begun keeps its time */
      if (K.list(v, today.ymd, today.ymd).some(function(y){ return K.startMs(y) <= now; })) n.from = K.addDays(today.ymd, 1);
      if (n.time !== was.time || n.mins !== was.mins || n.work.slice().sort().join() !== was.work.slice().sort().join()) { n.by = by; n.at = new Date().toISOString(); v.rules = (arr(v.rules).length ? arr(v.rules) : c.rules).filter(function(r){ return s(r.from) !== n.from; }).concat([n]); if (!v.rules.some(function(r){ return !r.from; })) v.rules.unshift(c.rules[0]); }
    };
  } else if (/^(move|cancel|back)$/.test(act)) {
    if (!cur.cancelled && K.startMs(cur) <= now) return no(400, 'That meeting is over. Only a coming one can be changed.');
    if (act === 'move') { if (!K.isYmd(body.date) || !K.isTime(body.time)) return no(400, 'Pick a day and a time.'); if (K.msOf(body.date, body.time) <= now) return no(400, 'That day and time have passed. Pick a later one.'); if (body.date > K.addDays(key, 370)) return no(400, 'That day is more than a year later. Pick an earlier one.'); }
    fn = function(v){
      const m = v.moves = v.moves && typeof v.moves === 'object' ? v.moves : {}, h = v.log = arr(v.log);
      if (act === 'move' && K.list(v, body.date, body.date).some(function(y){ return y.key !== key; })) return 'There is already a marketing meeting on that day.';
      if (m[key]) h.push(Object.assign({ key: key }, m[key]));
      const o = K.item({ rules: v.rules }, key);
      if (act === 'back' || act === 'move' && o.date === body.date && o.time === body.time) { delete m[key]; return ''; }
      m[key] = act === 'cancel' ? { cancelled: true } : { date: body.date, time: body.time, mins: cur.mins }; m[key].by = by; m[key].at = new Date().toISOString();
    };
  } else return no(400, 'Unknown act');
  try { const r = await change(KEY, fn); return r.err ? no(400, r.err) : view(r.v); } catch (e) { return no(503, BUSY); }
}

/* the phone calendar feed (calendar-feed.js): the meetings of one person, as schedule rows. Not in the company feed. */
async function feed(person, role){
  const seat = person ? K.seat(role) : ''; if (!seat || K.gone(person)) return [];
  let cfg; try { cfg = await settings(); } catch (e) { if (seat === 'ok') return []; throw e; }
  if (!K.isIn(cfg, person, role)) return [];
  const t = K.central(Date.now()).ymd;
  return K.list(cfg, K.addDays(t, -60), (+t.slice(0, 4) + 1) + '-12-31').map(function(x){ return { id: x.id, title: '📣 ' + K.TITLE, date: x.date, time: x.time, endTime: K.endTime(x), type: 'meeting' }; });
}
module.exports = { op: op, feed: feed, core: K, KEY: KEY, NOTES: NOTES };
