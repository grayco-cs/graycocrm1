// netlify/functions/_lib/qdraw.js — patch QDRAW: the quarterly customer drawing (owner 12/31: every customer is in it by itself).
// Who is in: everybody in the customer list, the customer of every job, and everybody who signed up (free) on the website or the portal.
// One entry per person: the same e-mail or phone is one person. Not in: people who work for GrayCo, subs and vendors, commercial companies,
// and records without a phone or an e-mail (nobody could tell them they won; they are counted for the office).
// The list is worked out when it is looked at, so a new customer is in at once. Record (server only, gc_qdraw): "gwq_2027Q1" { prize, prizeValue,
// winner, draw, entries }; the winner e-mail waits on Approvals as the monthly giveaway's does. Nothing is sent to anyone from here.
'use strict';
const crypto = require('crypto');
const s = v => v == null ? '' : String(v).trim(), low = v => s(v).toLowerCase(), arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : [];
const M = () => require('./mkt.js'), X = () => require('./mkt2.js'), L = () => require('../bid-inbox.js')._lib;
const mail = v => { const m = low(v); return /^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/.test(m) && !/@(example|test|invalid)\.|noreply|no-reply/.test(m) ? m : ''; };
const tel = v => { const d = s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return /^[2-9]\d{9}$/.test(d) ? d : ''; };
const day = ms => new Date(ms == null ? Date.now() : ms).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
const dead = x => !!(x.deleted || x.archived || x.tombstoned || x.mergedInto || x.dupMerged);

function quarter(ymd){ const y = +ymd.slice(0, 4), q = Math.ceil(+ymd.slice(5, 7) / 3), e = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10); return { id: 'gwq_' + y + 'Q' + q, y: y, q: q, name: 'Quarter ' + q + ' ' + y, startDate: y + '-' + String(q * 3 - 2).padStart(2, '0') + '-01', endDate: e }; }
function byId(id){ const m = /^gwq_(20\d{2})Q([1-4])$/.exec(s(id)); return m ? quarter(m[1] + '-' + String(m[2] * 3).padStart(2, '0') + '-01') : null; }
function before(k){ return quarter(new Date(Date.parse(k.startDate + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10)); }

/* d: { customers, projects, users, subs, vendors, members } → { list, customers, signups, noContact } */
function entries(d){
  const NC = require('./nocommtext.js'), out = [], seen = new Map(), no = new Set(); let noContact = 0;
  arr(d.users).concat(arr(d.subs), arr(d.vendors)).forEach(u => { [u.email, u.email2, u.workEmail, u.personalEmail].forEach(e => { if (mail(e)) no.add(mail(e)); }); [u.phone, u.cell, u.mobile, u.phone2].forEach(p => { if (tel(p)) no.add(tel(p)); }); });
  const comm = new Set(); arr(d.projects).concat(arr(d.customers)).forEach(r => { if (NC.isCommercialRecord(r)) [mail(r.email || r.clientEmail), tel(r.phone || r.clientPhone)].forEach(k => { if (k) comm.add(k); }); });
  const add = (name, e, p, src) => {
    name = s(name); e = mail(e); p = tel(p); if (!name) return; if (!e && !p) { noContact++; return; }
    if (no.has(e) || no.has(p) || comm.has(e) || comm.has(p)) return;
    const a = e && seen.get(e), b = p && seen.get(p), x = a || b;
    if (a && b && a !== b) { a.email = a.email || b.email; a.phone = a.phone || b.phone; b.gone = true; seen.forEach((v, k) => { if (v === b) seen.set(k, a); }); return; }   /* this record shows the two are one person */
    if (x) { x.email = x.email || e; x.phone = x.phone || p; if (e) seen.set(e, x); if (p) seen.set(p, x); return; }
    const n = { name: name.slice(0, 100), email: e, phone: p, src: src }; out.push(n); if (e) seen.set(e, n); if (p) seen.set(p, n);
  };
  arr(d.customers).forEach(c => { if (!dead(c) && !NC.isCommercialRecord(c)) add(c.name || c.client || c.company, c.email, c.phone || c.cell || c.mobile, 'customer'); });
  arr(d.projects).forEach(p => { if (!dead(p) && !NC.isCommercialRecord(p)) add(p.client || p.clientName || p.customer, p.clientEmail || p.email, p.clientPhone || p.phone, 'customer'); });
  arr(d.members).forEach(m => { if (!dead(m)) add(m.name, m.email, m.phone, 'signup'); });
  const list = out.filter(x => !x.gone).map(x => { const y = Object.assign({}, x); y.id = 'qe_' + crypto.createHash('sha256').update(y.email || y.phone).digest('hex').slice(0, 14); return y; });
  return { list: list, customers: list.filter(x => x.src === 'customer').length, signups: list.filter(x => x.src === 'signup').length, noContact: noContact };
}
/* a list that could not be read is an error, never a shorter list (somebody would be left out of the draw) */
async function read(){
  const keys = ['customers', 'projects', 'users', 'subs', 'vendors'], d = await M().crmData(keys);
  if (!Array.isArray(d.users) || !d.users.length || !Array.isArray(d.projects) || !Array.isArray(d.customers)) throw new Error('lists');
  d.members = arr(await L().kvGet('gc_ref_members')); return entries(d);
}
function view(k, g, n, today){
  const w = g && g.winner, o = { id: k.id, name: k.name, startDate: k.startDate, endDate: k.endDate, prize: s(g && g.prize), prizeValue: s(g && g.prizeValue), drawn: !!w, canDraw: !w && !!s(g && g.prize) && today >= k.endDate, count: n.list.length, customers: n.customers, signups: n.signups, noContact: n.noContact };
  if (w) { o.winner = s(w.name); o.hasEmail = !!w.email; o.drawnAt = s(g.draw && g.draw.at); o.drawnFrom = +(g.draw && g.draw.count) || 0; o.notify = s(g.notifyStatus); }
  return o;
}
const BUSY = { ok: false, error: 'The customer list could not be read just now. Try again in a minute.' }, AGAIN = { ok: false, error: 'It did not save just now. Try again in a minute.' }, KEY = 'gc_qdraw';
const all = async () => { const v = await L().kvGet(KEY); return v && typeof v === 'object' ? v : {}; };
/* one change at a time (kvCas): another save at the same moment can't take a prize or a winner away */
async function change(id, fn){
  let out = null; try { await L().kvCas(KEY, function(v){ v = v && typeof v === 'object' ? v : {}; out = fn(v[id] || null); if (!out.rec) return undefined; v[id] = out.rec; return v; }); } catch (e) { return AGAIN; }
  if (!out) return AGAIN; if (out.rec) { const now = (await all().catch(() => ({})))[id]; if (!now || now.at !== out.rec.at) return AGAIN; } return out.say;
}
async function told(id){ try { const g = ((await M().readDoc()).giveaways || {})[id]; return s(g && (g.notifyStatus || (g.status === 'waiting' ? 'waiting' : ''))); } catch (e) { return ''; } }
async function get(){
  let G, n; try { G = await all(); n = await read(); } catch (e) { return BUSY; }
  const today = day(), cur = quarter(today), prev = before(cur), pg = G[prev.id], out = [];
  if (pg && s(pg.prize)) { if (pg.winner) pg.notifyStatus = await told(prev.id); if (pg.notifyStatus !== 'sent') out.push(view(prev, pg, n, today)); }   /* last quarter, until its winner is told */
  const cg = G[cur.id]; if (cg && cg.winner) cg.notifyStatus = await told(cur.id); out.push(view(cur, cg, n, today)); return { ok: true, list: out };
}
async function set(b, by){
  const k = byId(b.id); if (!k) return { ok: false, error: 'Unknown quarter.' };
  const prize = s(b.prize).slice(0, 120), val = s(b.prizeValue).replace(/^\$/, '').slice(0, 20); if (!prize) return { ok: false, error: 'Type the prize.' };
  return change(k.id, g => g && g.winner ? { say: { ok: false, error: 'The winner is drawn. The prize stays as it was.' } } : { rec: Object.assign({}, g, { id: k.id, prize: prize, prizeValue: val, by: low(by), at: new Date().toISOString() }), say: { ok: true } });
}
async function draw(b, by){
  const k = byId(b.id); if (!k) return { ok: false, error: 'Unknown quarter.' };
  let n; try { n = await read(); } catch (e) { return BUSY; }
  if (day() < k.endDate) return { ok: false, error: 'The drawing opens on the last day of the quarter.' };
  if (!n.list.length) return { ok: false, error: 'Nobody is in the drawing yet.' };
  return change(k.id, g => {
    if (g && g.winner) return { say: { ok: false, error: 'Already drawn: ' + s(g.winner.name) + '.' } };
    if (!g || !s(g.prize)) return { say: { ok: false, error: 'Set the prize first.' } };
    const seed = crypto.randomBytes(16).toString('hex'), ids = n.list.map(x => x.id).sort(), i = X().pickIndex(seed, ids), w = n.list.find(x => x.id === ids[i]), at = new Date().toISOString();
    return { rec: Object.assign({}, g, { at: at, winner: { id: w.id, name: w.name, email: w.email, phone: w.phone }, draw: { by: low(by), at: at, seed: seed, count: ids.length, index: i, method: 'HMAC-SHA256(seed, sorted entry ids) mod count' }, entries: ids }), say: { ok: true, winner: { name: w.name } } };
  });
}
/* Admin, for the approval card: the winner's record as the monthly giveaway keeps it */
async function mailRec(id){
  const k = byId(id), g = k && (await all())[k.id]; if (!g || !g.winner || !g.winner.email) return { ok: false, error: 'This winner has no e-mail on file.' };
  return { ok: true, rec: { id: k.id, month: k.name, monthName: k.name, prize: g.prize, prizeValue: g.prizeValue, winner: g.winner, draw: g.draw } };
}
module.exports = { quarter, byId, before, entries, view, get, set, draw, mailRec };
