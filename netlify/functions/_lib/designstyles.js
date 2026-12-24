'use strict';
/* designstyles.js — patch ROOMDESIGN (owner 12/24): "Have where our employees can edit styles and also post their actual photos of that style".
   The styles we start with are in code (_lib/design-styles.json, written by tools/build_choices.mjs from planbuilder/js/styleset.js). What staff change is
   an override in ONE gc_kv list, "gc_design_styles"; nothing in it is ever taken out:
     { id, space, base:true (one of ours) | custom:true,
       draft: { name, words, tags, picks, shown, photos:[{ id, ref, caption, cover, archived, pid, at, by }] }   what staff see and change (saves by itself)
       live:  { name, words, tags, picks, shown, photos:[{ id, ref, caption, cover }] } | null                   what customers see: only after ✅ Approve
       n, back:{ at, by, note }, okAt, okBy, at, by }
     { id:'order-kitchen' …, space, order:true, draft:{ ids }, live:{ ids } }                                    the order of the cards
   Who: any signed-in staff changes styles and adds photos (no money on that screen). What customers see changes only when an admin or the Marketing
   role approves: one card per style in ✅ Approvals (kind design_style), however many photos. A photo keeps the job it came from for staff only; the
   public list never carries a job, a person or a photo that was not approved. Nothing is sent to anybody. */
const crypto = require('crypto');
const DATA = require('./design-styles.json'), IDS = require('./design-ids.json'), DP = () => require('./designpicks.js');
const KEY = 'gc_design_styles', KIND = 'design_style', SPACE = { kitchen: 'Kitchen', bath: 'Bath', outdoor: 'Outdoor' };
const MAX = { photos: 40, pic: 6 * 1048576, custom: 120 };
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
function words(v, n){ return s(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
const clone = v => JSON.parse(JSON.stringify(v)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class No extends Error { constructor(code, msg){ super(msg); this.code = code; } }
const BASE = new Map(DATA.styles.map(function(t){ return [t.id, t]; })), OK = {};
Object.keys(DATA.picks).forEach(function(sp){ OK[sp] = {}; Object.keys(DATA.picks[sp]).forEach(function(k){ OK[sp][k] = new Set(DATA.picks[sp][k].ids); }); });
const ID = /^st-[a-z0-9]{6,24}$/, PID = /^sp[a-z0-9]{8,30}$/;
/* a price, a maker or a person has no place in the words customers read */
const WORDS_NO = /\$\s?\d|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|@/;

/* which piece is Good, Better and Best for this style, where staff chose it: { slot: { good, better, best } }; nothing chosen = our own order (roomlevels.js) */
const lv = d => (obj(d.levels) && Object.keys(d.levels).length ? { levels: d.levels } : {});
const asLive = d => Object.assign({ name: d.name, words: d.words, tags: d.tags, picks: d.picks, shown: d.shown !== false, photos: arr(d.photos).filter(p => !p.archived).map(p => ({ id: p.id, ref: p.ref, caption: s(p.caption), cover: p.cover === true })) }, lv(d));
const own = t => ({ name: t.name, words: t.words, tags: t.tags, picks: t.picks, shown: true, photos: [] });
function draftOf(r, id){ return clone((r && r.draft) || own(BASE.get(id))); }
function liveOf(r, id){ return r && r.live ? r.live : BASE.has(id) ? asLive(own(BASE.get(id))) : null; }
/* does what customers see differ from what staff have now? a new style that is hidden asks nothing */
function differs(r){ if (r.order) return !same(arr(r.draft.ids), arr(r.live && r.live.ids)); const L = liveOf(r, r.id), D = asLive(r.draft); return L ? !(L.shown === false && D.shown === false) && !same(D, asLive(L)) : D.shown !== false; }
const orderId = sp => 'order-' + sp;
function sorted(l, ids){ const at = new Map(arr(ids).map(function(id, i){ return [id, i]; })); return l.map(function(x, i){ return [x, at.has(x.id) ? at.get(x.id) : 1000 + i]; }).sort(function(a, b){ return a[1] - b[1]; }).map(function(z, i){ return Object.assign({}, z[0], { order: i }); }); }

async function read(C){ const r = await C.kvListRead(KEY); if (!r) throw new No(503, 'The styles could not be read just now. Try again in a minute.'); return arr(r.list); }
async function change(C, f){ const r = await C.kvListUpdate(KEY, f); if (!r.ok) throw new No(503, 'That could not be saved just now. Try again in a minute.'); return r.result; }

/* ── customers ── only approved and shown styles, no job, no person. pic(photo) → its link */
function publicList(list, pic){
  const by = new Map(list.map(function(r){ return [r.id, r]; })), out = [];
  Object.keys(SPACE).forEach(function(sp){
    const l = []; DATA.styles.filter(function(t){ return t.space === sp; }).map(function(t){ return t.id; }).concat(list.filter(function(r){ return r.custom && r.space === sp; }).map(function(r){ return r.id; })).forEach(function(id){
      const v = liveOf(by.get(id), id); if (!v || v.shown === false) return;
      l.push({ id: id, space: sp, name: v.name, words: v.words, tags: v.tags, picks: v.picks, levels: lv(v).levels, order: 0, shown: true, photos: arr(v.photos).slice().sort(function(a, b){ return (b.cover ? 1 : 0) - (a.cover ? 1 : 0); }).map(function(p){ return { id: p.id, url: pic(p), caption: s(p.caption), cover: p.cover === true }; }) }); });
    const o = by.get(orderId(sp)); sorted(l, o && o.live && o.live.ids).forEach(function(x){ out.push(x); }); });
  return out;
}
let cache = { at: 0, list: null };
/* the approved list, read at most every 60 s by one server copy; a hiccup gives the last one, or our own styles */
async function approved(C){ if (cache.list && Date.now() - cache.at < 60e3) return cache.list; try { cache = { at: Date.now(), list: await read(C) }; } catch (e) { if (!cache.list) return []; } return cache.list; }
function forget(){ cache = { at: 0, list: null }; }
async function photoLink(C, id){ if (!PID.test(s(id))) return ''; const l = await approved(C); for (const r of l) { const v = !r.order && liveOf(r, r.id); if (!v || v.shown === false) continue; const p = arr(v.photos).find(function(q){ return q.id === id; }); if (p) return (await C.signRefs([p.ref]))[p.ref] || ''; } return ''; }

/* for the customer's 3D page: null = nothing was changed yet, the page has our first styles itself */
async function forPortal(C){ const l = await approved(C); if (!l.some(function(r){ return r.live; })) return null; const L = publicList(l, function(p){ return p.ref; }).filter(function(t){ return t.space !== 'outdoor'; }), refs = []; L.forEach(function(t){ t.photos.forEach(function(p){ if (refs.indexOf(p.url) < 0) refs.push(p.url); }); }); const url = {}; for (let i = 0; i < refs.length; i += 100) Object.assign(url, await C.signRefs(refs.slice(i, i + 100))); L.forEach(function(t){ t.photos = t.photos.filter(function(p){ return url[p.url]; }).map(function(p){ return Object.assign({}, p, { url: url[p.url] }); }); }); return L; }
/* every style a customer may have picked, as customers see it now (one hidden since is still theirs to send) */
async function themesNow(C){ const l = await approved(C), m = new Map(); DATA.styles.forEach(function(t){ m.set(t.id, Object.assign({ space: t.space }, own(t))); }); l.forEach(function(r){ if (r.live && !r.order) m.set(r.id, Object.assign({ space: r.space }, r.live)); }); return m; }

/* ── staff ── every style as it stands now, with what waits */
function staffRow(id, r){
  const t = BASE.get(id), d = r && r.draft ? r.draft : own(t), w = r ? differs(r) : false, L = liveOf(r, id);
  return { id: id, space: t ? t.space : r.space, builtin: !!t, name: d.name, words: d.words, tags: d.tags, picks: d.picks, levels: d.levels || {}, shown: d.shown !== false, edited: !!t && !(!lv(d).levels && same(d.name, t.name) && same(d.words, t.words) && same(d.tags, t.tags) && same(d.picks, t.picks)),
    photos: arr(d.photos).map(function(p){ return { id: p.id, ref: p.ref, caption: s(p.caption), cover: p.cover === true, archived: p.archived === true, job: s(p.pid), at: p.at, by: s(p.by) }; }), was: w && L ? { name: L.name, words: L.words, picks: L.picks, levels: L.levels || {}, shown: L.shown !== false } : null, status: w ? (r.back ? 'back' : 'waiting') : L && L.shown !== false ? 'live' : 'hidden', back: w && r.back ? r.back : null, by: r ? s(r.by) : '', at: r ? s(r.at) : '' };
}
async function staffList(C, me){
  const l = await read(C), by = new Map(l.map(function(r){ return [r.id, r]; })), out = [], ord = {};
  Object.keys(SPACE).forEach(function(sp){ const x = DATA.styles.filter(function(t){ return t.space === sp; }).map(function(t){ return staffRow(t.id, by.get(t.id)); }).concat(l.filter(function(r){ return r.custom && r.space === sp; }).map(function(r){ return staffRow(r.id, r); })), o = by.get(orderId(sp)); sorted(x, o && o.draft.ids).forEach(function(y){ out.push(y); }); ord[sp] = o && differs(o) ? (o.back ? 'back' : 'waiting') : ''; });
  const refs = {}; out.forEach(function(x){ x.photos.forEach(function(p){ refs[p.ref] = 1; }); }); const k = Object.keys(refs); let url = {}; for (let i = 0; i < k.length; i += 100) Object.assign(url, await C.signRefs(k.slice(i, i + 100)));
  return { styles: out, order: ord, url: url, may: { approve: me.approve } };
}
function cleanPicks(sp, was, set){
  const p = Object.assign({}, was); if (!obj(set)) throw new No(400, 'Bad request');
  Object.keys(set).forEach(function(k){ if (!Object.prototype.hasOwnProperty.call(OK[sp], k)) throw new No(400, 'That part is not one of ours.'); const S = DATA.picks[sp][k], v = set[k];
    if (S.many) { if (!Array.isArray(v) || v.length > 12 || v.some(function(x){ return !OK[sp][k].has(x); })) throw new No(400, 'That choice is not in the catalog.'); p[k] = v.filter(function(x, i){ return v.indexOf(x) === i; }); return; }
    if (v === '' ? !S.blank : typeof v !== 'string' || !OK[sp][k].has(v)) throw new No(400, 'That choice is not in the catalog.'); p[k] = v; });
  return p;
}
function cleanLevels(sp, was, set){
  const o = clone(was || {}); if (!obj(set) || !DATA.levels[sp]) throw new No(400, 'Bad request');
  Object.keys(set).forEach(function(k){ if (DATA.levels[sp].indexOf(k) < 0 || !obj(set[k])) throw new No(400, 'That part is not one of ours.'); const q = o[k] = Object.assign({}, o[k]); Object.keys(set[k]).forEach(function(g){ const v = s(set[k][g]); if (['good', 'better', 'best'].indexOf(g) < 0) throw new No(400, 'Bad request'); if (!v) delete q[g]; else { if (IDS.slots[sp][k].ids.indexOf(v) < 0) throw new No(400, 'That choice is not in the catalog.'); q[g] = v; } }); const l = Object.values(q); if (new Set(l).size < l.length) throw new No(400, 'Good, Better and Best have to be three different pieces.'); if (!l.length) delete o[k]; });
  return o;
}
function cleanText(set, d){
  if (set.name != null) { const n = words(set.name, 48); if (!n) throw new No(400, 'Give the style a name.'); d.name = n; } if (set.words != null) d.words = words(set.words, 90);
  if (WORDS_NO.test(d.name + ' ' + d.words)) throw new No(400, 'Customers read this: no prices, phone numbers or e-mails here.');
  if (set.tags != null) { if (!Array.isArray(set.tags)) throw new No(400, 'Bad request'); d.tags = DATA.tags.filter(function(t){ return set.tags.indexOf(t) >= 0; }); } if (set.shown != null) d.shown = set.shown === true;
}
/* change one style's draft; f(draft, record) */
async function edit(C, me, id, space, f){
  const now = new Date().toISOString(); if (!BASE.has(id) && !ID.test(id)) throw new No(400, 'Bad request');
  const r = await change(C, function(l){
    let x = l.find(function(q){ return q.id === id; }), isNew = !x; if (x) x = clone(x); else if (BASE.has(id)) x = { id: id, space: BASE.get(id).space, base: true, draft: own(clone(BASE.get(id))), live: null, n: 0 };
    else { if (!SPACE[space]) return { result: { err: [404, 'That style was not found.'] } }; if (l.filter(function(q){ return q.custom; }).length >= MAX.custom) return { result: { err: [409, 'That is a lot of styles. Hide some first.'] } }; x = { id: id, space: space, custom: true, draft: null, live: null, n: 0 }; }
    try { f(x, l); } catch (e) { if (e instanceof No) return { result: { err: [e.code, e.message] } }; throw e; } if (!x.draft) return { result: { err: [404, 'That style was not found.'] } };
    delete x.back; x.at = now; x.by = me.name; if (isNew) l.push(x); else l[l.findIndex(function(q){ return q.id === id; })] = x;
    return { list: l, check: function(a){ const z = a.find(function(q){ return q.id === id; }); return !!z && z.at === now; }, result: { rec: clone(x) } }; });
  if (r.err) throw new No(r.err[0], r.err[1]); await card(C, r.rec, me); forget(); return r.rec;
}

/* ── ✅ Approvals ── one card per style; it says what is new and carries the new photos. Changed back = the card closes by itself */
const PN = { cab: 'cabinets', isl: 'island', hw: 'handles', counter: 'counter', splash: 'backsplash', tile: 'wall tile', lay: 'how the tile is laid', high: 'how high the tile goes', floor: 'floor', paint: 'wall color', metal: 'metal', fau: 'faucet', light: 'lights', sink: 'sink', app: 'appliances', range: 'range', hood: 'hood', ext: 'finishing pieces', van: 'vanity', pan: 'shower floor', mir: 'mirror', tub: 'tub', glass: 'shower glass', wc: 'toilet', bas: 'sink bowl', drain: 'drain', twl: 'towel bar', tph: 'paper holder', grout: 'grout', trim: 'shower trim', fill: 'tub filler', front: 'shower front', frame: 'frame', wood: 'wood', face: 'stone', fabric: 'cushions' };
function news(r){
  if (r.order) return ['A new order of the cards']; const L = liveOf(r, r.id), D = asLive(r.draft), o = []; if (!L) { o.push('A new style'); if (D.photos.length) o.push(D.photos.length + (D.photos.length === 1 ? ' photo' : ' photos')); return o; }
  if (D.shown !== (L.shown !== false)) o.push(D.shown ? 'Shown again' : 'Hidden'); if (D.name !== L.name) o.push('Name: ' + L.name + ' → ' + D.name); if (D.words !== L.words) o.push('Words: ' + D.words); if (!same(D.tags, L.tags)) o.push('Filters: ' + (D.tags.join(', ') || 'none'));
  const p = Object.keys(D.picks).filter(function(k){ return !same(D.picks[k], L.picks[k]); }); if (p.length) o.push('Changed: ' + p.map(function(k){ return PN[k] || k; }).join(', '));
  const was = new Map(arr(L.photos).map(function(q){ return [q.id, q]; })), add = D.photos.filter(function(q){ return !was.has(q.id); }).length, out = arr(L.photos).filter(function(q){ return !D.photos.some(function(z){ return z.id === q.id; }); }).length; if (add) o.push(add + (add === 1 ? ' new photo' : ' new photos')); if (out) o.push(out + (out === 1 ? ' photo' : ' photos') + ' taken out');
  const G = Object.keys(Object.assign({}, D.levels, L.levels)).filter(function(k){ return !same((D.levels || {})[k], (L.levels || {})[k]); }); if (G.length) o.push('Good, better, best: ' + G.map(function(k){ return PN[k] || k; }).join(', '));
  if (!add && !out && !same(D.photos, asLive(L).photos)) o.push('Photos: order, cover or captions'); return o.length ? o : ['Small changes'];
}
const cardId = r => 'appr_dstyle_' + r.id + '_' + (r.n || 0);
async function card(C, r, me){
  const waits = differs(r) && !r.back, id0 = cardId(r), title = r.order ? 'Design styles: the order of the ' + SPACE[r.space].toLowerCase() + ' styles' : 'Design style: ' + r.draft.name + ' (' + SPACE[r.space].toLowerCase() + ')', nw = waits ? news(r) : [], L = r.order ? null : liveOf(r, r.id), had = new Set(arr(L && L.photos).map(function(p){ return p.id; }));
  const files = r.order ? [] : asLive(r.draft).photos.filter(function(p){ return !had.has(p.id); }).slice(0, 12).map(function(p, i){ return { name: (p.caption || 'Photo ' + (i + 1)).slice(0, 60) + '.jpg', ref: p.ref, type: 'image/jpeg' }; });
  const html = '<p><b>' + C.esc(r.order ? title : r.draft.name) + '</b></p><ul>' + nw.map(function(t){ return '<li>' + C.esc(t) + '</li>'; }).join('') + '</ul><p>Approve and customers see it in the portal. Nothing is sent to anybody. To look at it: Plan builder → Design a room → Styles → Edit styles.</p>';
  try {
    const cur = await C.kvListRead(C.AQ_KEY); let id = id0, was = cur && arr(cur.list).find(function(q){ return s(q.id) === id0; });
    if (waits && was && was.status !== 'waiting') { await bump(C, r.id, r.n || 0); r.n = (r.n || 0) + 1; id = cardId(r); was = null; }   /* closed another way (record only): ask again */
    if (waits && !was) await C.queueApproval({ id: id, kind: KIND, title: title, pid: '', jobName: '', pm: null, to: '', channel: 'crm', subject: title, html: html, attachments: files, steps: ['admin'], mmOk: true, priority: 'normal', madeBy: { kind: 'person', name: me.name }, meta: { audience: 'internal', neverAuto: true, adminOnly: true, styleId: r.id, space: r.space } });
    else if (was && was.status === 'waiting' && (!waits || was.html !== html || was.title !== title || !same(arr(was.attachments).map(function(a){ return a.ref; }), files.map(function(a){ return a.ref; })))) { const now = new Date().toISOString(); await C.kvListUpdate(C.AQ_KEY, function(l){ const x = l.find(function(q){ return s(q.id) === id; }); if (!x || x.status !== 'waiting') return null; x.updatedAt = now; if (!waits) { x.status = 'sent'; x.sentAt = now; x.sentBy = me.name; x.note = 'Changed back: nothing to approve.'; } else { x.title = title; x.subject = title; x.html = html; x.text = nw.join('. '); x.attachments = files; } return { list: l, check: function(a){ const z = a.find(function(q){ return s(q.id) === id; }); return !!z && z.updatedAt === now; } }; }); }
    if (!waits && was && was.status === 'waiting') await bump(C, r.id, r.n || 0);
  } catch (e) { try { console.log('[design-styles] card: ' + s(e && e.message || e).slice(0, 120)); } catch (x) {} }   /* the change is saved; the next change makes the card */
}
/* a decided card is done: the next change asks with a new one */
async function bump(C, id, n){ await change(C, function(l){ const x = l.find(function(q){ return q.id === id; }); if (!x || (x.n || 0) !== n) return null; x.n = n + 1; return { list: l }; }); }
/* customers see it from now on: the draft becomes what is live */
async function publish(C, id, by){
  const now = new Date().toISOString(), r = await change(C, function(l){ const x = l.find(function(q){ return q.id === id; }); if (!x || !x.draft) return { result: null }; x.live = x.order ? { ids: arr(x.draft.ids).slice() } : asLive(clone(x.draft)); x.n = (x.n || 0) + 1; x.okAt = now; x.okBy = by; delete x.back; return { list: l, check: function(a){ const z = a.find(function(q){ return q.id === id; }); return !!z && z.okAt === now; }, result: { n: x.n - 1 } }; });
  forget(); if (!r) throw new No(404, 'That style was not found.'); return r.n;
}
/* ✅ on the card in Approvals (portal.js aqSend) — nothing goes out */
async function onApproved(C, item){ const id = s(item && item.meta && item.meta.styleId), by = s((arr(item.approvals).slice(-1)[0] || {}).by); try { await publish(C, id, by); } catch (e) { return { ok: false, error: e.message }; } return { ok: true, sent: false, recorded: true, note: 'Customers see it now.' }; }
async function sendBack(C, id, note, by){ const now = new Date().toISOString(); await change(C, function(l){ const x = l.find(function(q){ return q.id === id; }); if (!x) return null; x.back = { at: now, by: by, note: words(note, 200) }; x.n = (x.n || 0) + 1; return { list: l }; }); forget(); }
async function onRejected(C, item, me){ await sendBack(C, s(item && item.meta && item.meta.styleId), item && item.reason, s(me && me.by)); }

/* me: { name, approve } — approve = an admin or the Marketing role */
async function act(C, me, body){
  const op = s(body.op) || 'list', id = s(body.id), now = new Date().toISOString();
  if (op === 'list') return Object.assign({ ok: true }, await staffList(C, me));
  if (JSON.stringify(body).length > (op === 'photo' ? MAX.pic * 1.4 : 20000)) throw new No(413, 'That is too much at once.');
  if (op === 'save') { const set = obj(body.set) ? body.set : {}; const r = await edit(C, me, id, '', function(x){ if (!x.draft) throw new No(404, 'That style was not found.'); cleanText(set, x.draft); if (set.picks) x.draft.picks = cleanPicks(x.space, x.draft.picks, set.picks); if (set.levels) { x.draft.levels = cleanLevels(x.space, x.draft.levels, set.levels); if (!lv(x.draft).levels) delete x.draft.levels; } }); return { ok: true, style: staffRow(id, r) }; }
  if (op === 'copy') {   /* a new style from another one; its photos stay with the first (they show that style) */
    const to = s(body.to); if (!ID.test(to)) throw new No(400, 'Bad request'); const l = await read(C), from = l.find(function(q){ return q.id === id && !q.order; }), src = from ? from.draft : BASE.has(id) ? own(BASE.get(id)) : null, sp = from ? from.space : BASE.has(id) ? BASE.get(id).space : ''; if (!src) throw new No(404, 'That style was not found.');
    const r = await edit(C, me, to, sp, function(x){ if (x.draft) return; x.draft = Object.assign({ name: words('Copy of ' + src.name, 48), words: src.words, tags: clone(src.tags), picks: clone(src.picks), shown: false, photos: [] }, clone(lv(src))); }); return { ok: true, style: staffRow(to, r) };   /* hidden until staff turn it on: nothing to approve yet */
  }
  if (op === 'original') { const t = BASE.get(id); if (!t) throw new No(400, 'This one is not one of our first styles.'); const r = await edit(C, me, id, '', function(x){ Object.assign(x.draft, { name: t.name, words: t.words, tags: clone(t.tags), picks: clone(t.picks) }); delete x.draft.levels; }); return { ok: true, style: staffRow(id, r) }; }
  if (op === 'order') {
    const sp = s(body.space); if (!SPACE[sp]) throw new No(400, 'Bad request'); const ids = arr(body.ids).map(s).filter(function(x, i, a){ return (BASE.has(x) || ID.test(x)) && a.indexOf(x) === i; }).slice(0, 300); if (!ids.length) throw new No(400, 'Bad request');
    const r = await change(C, function(l){ let x = l.find(function(q){ return q.id === orderId(sp); }); if (!x) { x = { id: orderId(sp), space: sp, order: true, draft: { ids: [] }, live: { ids: DATA.styles.filter(function(t){ return t.space === sp; }).map(function(t){ return t.id; }) }, n: 0 }; l.push(x); } x.draft = { ids: ids }; x.at = now; x.by = me.name; delete x.back; return { list: l, check: function(a){ const z = a.find(function(q){ return q.id === orderId(sp); }); return !!z && z.at === now; }, result: clone(x) }; });
    await card(C, r, me); return { ok: true, order: differs(r) ? 'waiting' : '' };
  }
  if (op === 'photo') {
    const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i.exec(s(body.data)), b = m && Buffer.from(m[1], 'base64'); if (!b || !b.length) throw new No(400, 'No picture was sent.'); if (b.length > MAX.pic) throw new No(413, 'That picture is too big.');
    const k = DP().kindOf(b), c = k && DP().stripped(b, k.ext); if (!c) throw new No(415, 'Only pictures (JPEG, PNG or WebP) can be added.'); if (!BASE.has(id) && !(await read(C)).some(function(q){ return q.id === id && q.custom; })) throw new No(404, 'That style was not found.'); const st = await C.storeImage(c, k), pid = 'sp' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
    const cap = words(body.caption, 80); if (WORDS_NO.test(cap)) throw new No(400, 'Customers read this: no prices, phone numbers or e-mails here.');
    const r = await edit(C, me, id, '', function(x){ if (!x.draft) throw new No(404, 'That style was not found.'); const P = x.draft.photos = arr(x.draft.photos), had = P.find(function(q){ return q.ref === st.ref; }); if (had) { delete had.archived; return; } if (P.filter(function(q){ return !q.archived; }).length >= MAX.photos) throw new No(409, 'This style has ' + MAX.photos + ' photos. Take some out first.'); P.push(Object.assign({ id: pid, ref: st.ref, caption: cap, cover: !P.some(function(q){ return q.cover && !q.archived; }), at: now, by: me.name }, s(body.pid) ? { pid: s(body.pid).slice(0, 80) } : {})); });
    return { ok: true, style: staffRow(id, r), url: await C.signRefs([st.ref]) };
  }
  if (op === 'photoedit') {
    const r = await edit(C, me, id, '', function(x){ const P = arr(x.draft && x.draft.photos), i = P.findIndex(function(q){ return q.id === s(body.photo); }), p = P[i]; if (!p) throw new No(404, 'That photo was not found.');
      if (body.caption != null) { p.caption = words(body.caption, 80); if (WORDS_NO.test(p.caption)) throw new No(400, 'Customers read this: no prices, phone numbers or e-mails here.'); } if (body.archived != null) { if (body.archived === true) { p.archived = true; p.cover = false; } else delete p.archived; } if (body.cover === true) { P.forEach(function(q){ q.cover = q === p; }); delete p.archived; } if (body.move === 1 || body.move === -1) { const on = P.filter(function(q){ return !q.archived; }), j = P.indexOf(on[on.indexOf(p) + body.move]); if (j >= 0) { P[i] = P[j]; P[j] = p; } }
      const live = P.filter(function(q){ return !q.archived; }); if (live.length && !live.some(function(q){ return q.cover; })) live[0].cover = true; });
    return { ok: true, style: staffRow(id, r) };
  }
  if (op === 'approve' || op === 'back') {
    if (!me.approve) throw new No(403, 'An admin or marketing approves what customers see.'); const l = await read(C), x = l.find(function(q){ return q.id === id; }); if (!x) throw new No(404, 'That style was not found.'); const note = words(body.note, 200); if (op === 'back' && !note) throw new No(400, 'Write a few words first.');
    const cid = cardId(x); if (op === 'approve') await publish(C, id, me.name); else await sendBack(C, id, note, me.name);
    try { await C.kvListUpdate(C.AQ_KEY, function(q){ const z = q.find(function(a){ return s(a.id) === cid; }); if (!z || z.status !== 'waiting') return null; z.updatedAt = now; if (op === 'approve') { z.status = 'sent'; z.sentAt = now; z.sentBy = me.name; z.approvals = arr(z.approvals).concat([{ step: z.step, by: me.name, role: me.role, at: now, via: 'styles page' }]); } else { z.status = 'rejected'; z.rejectedAt = now; z.rejectedBy = me.name; z.reason = note; } return { list: q }; }); } catch (e) {}
    const y = (await read(C)).find(function(q){ return q.id === id; }); return y.order ? { ok: true, order: differs(y) ? (y.back ? 'back' : 'waiting') : '' } : { ok: true, style: staffRow(id, y) };
  }
  throw new No(400, 'Bad request');
}
module.exports = { KEY: KEY, KIND: KIND, No: No, act: act, publicList: publicList, approved: approved, photoLink: photoLink, forPortal: forPortal, themesNow: themesNow, onApproved: onApproved, onRejected: onRejected, forget: forget, BASE: BASE };
