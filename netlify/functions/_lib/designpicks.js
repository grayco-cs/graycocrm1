'use strict';
/* designpicks.js — patch ROOMDESIGN (owner 12/24): "they can pick their colors and designs based off the 3d rendering … be able to interact with it in
   the portal" + "customize their own … with their own bathroom photos … and also add in more products for colors or styles that we don't showcase".
   What a customer chose on a design where staff turned on "Let the customer choose" (job.design3dPlan.choose). One small list per job in gc_kv,
   "gc_d3pick_<job id>"; nothing in it is ever written over or taken out:
     { t:'sent', id, v, name, rooms, own, allow, planId, at, by, used:{ at, by } }     each "Send my choices" is a new version
     { t:'style', id, name, rooms, own, planId, at, updatedAt, archived }              the customer's own saved styles
     { t:'pic', id, ref, use:'own'|'room', name, planId, at, archived }                pictures the customer added (location data dropped)
     { t:'say', own, state:'yes'|'cat'|'no', note, at, by }                            what staff said to a "Don't see it?" pick (newest counts)
   and "gc_design_own": the customer's picks staff added to our catalog (no customer, no job in it).
   Only ids of design-ids.json (tools/build_choices.mjs) in the parts staff allowed; words are plain text; a link is never opened by the server.
   A send is one message to the job's PM on the route the portal's other notes take (portalsaid.js). No other text or e-mail, nothing to the customer. */
const crypto = require('crypto');
const IDS = require('./design-ids.json'), CORE = require('../../../design3d-core.js'), STY = require('./designstyles.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function obj(v){ return !!v && typeof v === 'object' && !Array.isArray(v); }
const MAX = { body: 40000, own: 20, styles: 12, sentDay: 10, picDay: 20, pics: 60, pic: 4 * 1048576 };
const KEY = pid => 'gc_d3pick_' + s(pid), OWNKEY = 'gc_design_own';
const has = {}; ['kitchen', 'bath'].forEach(function(sp){ has[sp] = {}; Object.keys(IDS.slots[sp]).forEach(function(k){ has[sp][k] = new Set(IDS.slots[sp][k].ids); }); has[sp].theme = new Set(IDS.themes[sp]); });
const OWN_ID = /^own-[a-z0-9]{4,20}$/, REF = /^sb:crm-files\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/;
/* plain words: one line, no tags, no odd characters */
function words(v, n){ return s(v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202f\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
function newId(p){ return p + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); }
class No extends Error { constructor(code, msg, more){ super(msg); this.code = code; this.more = more; } }

/* what came from the customer's page → only what we know. ctx: { rooms:Set, allow, refs:Set, extra:Map, themes:Map id → style as customers see it, had: their own earlier rooms } */
function clean(b, ctx){
  const may = g => !ctx.allow.length || ctx.allow.indexOf(g) >= 0, out = { rooms: {}, own: [] };
  if (JSON.stringify(b).length > MAX.body) throw new No(413, 'That is too much at once.');
  if (!obj(b.rooms) || (b.own != null && !Array.isArray(b.own)) || arr(b.own).length > MAX.own) throw new No(400, 'Bad request');
  arr(b.own).forEach(function(w){
    if (!may('own')) throw new No(400, 'Your own picks are not turned on for this design.');
    if (!obj(w) || !OWN_ID.test(s(w.id)) || ['color', 'photo', 'product'].indexOf(w.kind) < 0) throw new No(400, 'Bad request');
    const slot = s(w.slot), g = ['kitchen', 'bath'].map(function(sp){ return IDS.slots[sp][slot]; }).filter(Boolean)[0]; if (!g || (IDS.own[w.kind] && IDS.own[w.kind].indexOf(slot) < 0)) throw new No(400, 'Bad request');
    const o = { id: s(w.id), kind: w.kind, slot: slot, name: words(w.name, 60) }; if (!o.name) throw new No(400, 'Give it a name first.');
    if (w.kind === 'color') { if (!/^#[0-9a-f]{6}$/i.test(s(w.color))) throw new No(400, 'Pick a color first.'); o.color = s(w.color).toLowerCase(); }
    if (w.door && IDS.doors.indexOf(s(w.door)) >= 0) o.door = s(w.door);
    if (w.ref) { if (!ctx.refs.has(s(w.ref))) throw new No(400, 'That picture is not here. Add it again.'); o.ref = s(w.ref); } else if (w.kind === 'photo') throw new No(400, 'Add a picture first.');
    if (w.link) { const l = words(w.link, 300).replace(/\s/g, ''); if (/^https?:\/\/[^"'`\\]+$/i.test(l)) o.link = l; }   /* text only: nothing here ever opens it */
    const n = words(w.note, 300); if (n) o.note = n; if (w.base && has.kitchen[slot] && has.kitchen[slot].has(s(w.base)) || w.base && has.bath[slot] && has.bath[slot].has(s(w.base))) o.base = s(w.base);
    out.own.push(o);
  });
  const mine = {}; out.own.forEach(function(w){ mine[w.id] = w; });
  const rs = Object.keys(b.rooms); if (rs.length > 30) throw new No(400, 'Bad request');
  rs.forEach(function(id){
    const x = b.rooms[id]; if (!ctx.rooms.has(id) || !obj(x)) throw new No(400, 'That room is not in this design.'); const r = { picks: {} }, sp = x.space === 'bath' ? 'bath' : 'kitchen';
    r.space = sp;
    if (x.theme) { if (!may('style') || (ctx.themes.get(s(x.theme)) || {}).space !== sp) throw new No(400, 'That style is not one of ours.'); r.theme = s(x.theme); const was = obj(x.tp) && arr(ctx.had).find(function(q){ return q.theme === r.theme && JSON.stringify(q.tp) === JSON.stringify(x.tp); }), v = ctx.themes.get(r.theme); if (was) r.tp = was.tp; else if (v && v.space === sp) r.tp = { name: v.name, tags: v.tags, picks: v.picks }; }   /* the style as it is today goes with the choice: a later change of the style never changes it (styleset, design-styles.js) */
    if (x.picks != null && !obj(x.picks)) throw new No(400, 'Bad request');
    const put = function(from, to){ Object.keys(from || {}).forEach(function(k){ const v = s(from[k]), S = IDS.slots[sp][k]; if (!v) return; if (!S || !Object.prototype.hasOwnProperty.call(IDS.slots[sp], k) || !may(S.g)) throw new No(400, 'That part is not open for changes.'); if (!has[sp][k].has(v) && !(mine[v] && sameSlot(mine[v].slot, k)) && !(ctx.extra.has(v) && sameSlot(ctx.extra.get(v), k))) throw new No(400, 'That choice is not one of ours.'); to[k] = v; }); }; put(x.picks, r.picks);
    /* the whole room on one level (roomlevels.js): the pieces it stood for that day, under the customer's own picks */
    if (x.level) { if (['good', 'better', 'best'].indexOf(s(x.level)) < 0 || (x.lp != null && !obj(x.lp))) throw new No(400, 'Bad request'); r.level = s(x.level); r.lp = {}; put(x.lp, r.lp); }
    if (r.theme || r.level || Object.keys(r.picks).length) out.rooms[id] = r;
  });
  return out;
}
const PAIR = { cab: 1, isl: 1 }, TILES = { splash: 1, tile: 1, pan: 1 };
function sameSlot(a, b){ return a === b || (PAIR[a] && PAIR[b]) || (TILES[a] && TILES[b]) || (a === 'floor' && b === 'pan') || (a === 'paint' && b === 'acc'); }

/* a picture without where it was taken: JPEG APP1.. / comments, PNG eXIf / text and WebP EXIF / XMP are left out (the page already shrinks and
   redraws it; this is for a page that did not). null = not a picture we can clean */
function stripped(b, ext){
  if (ext === 'jpg') { const out = [b.slice(0, 2)]; let i = 2; while (i + 4 <= b.length) { if (b[i] !== 0xff) return null; const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xda) { out.push(b.slice(i)); return Buffer.concat(out); } const n = b.readUInt16BE(i + 2); if (n < 2 || i + 2 + n > b.length) return null; if (!(m >= 0xe1 && m <= 0xef && m !== 0xee) && m !== 0xfe) out.push(b.slice(i, i + 2 + n)); i += 2 + n; } return null; }
  if (ext === 'png') { const out = [b.slice(0, 8)]; let i = 8; while (i + 12 <= b.length) { const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8); if (i + 12 + n > b.length) return null; if (!/^(eXIf|tEXt|iTXt|zTXt|tIME)$/.test(t)) out.push(b.slice(i, i + 12 + n)); i += 12 + n; if (t === 'IEND') return Buffer.concat(out); } return null; }
  if (ext === 'webp') { const out = []; let i = 12; while (i + 8 <= b.length) { const t = b.toString('latin1', i, i + 4), n = b.readUInt32LE(i + 4), e = i + 8 + n + (n & 1); if (e > b.length + 1) return null; if (t !== 'EXIF' && t !== 'XMP ') { const c = Buffer.from(b.slice(i, Math.min(e, b.length))); if (t === 'VP8X') c[8] &= ~0x0c; out.push(c); } i = e; } const body = Buffer.concat(out), h = Buffer.from(b.slice(0, 12)); h.writeUInt32LE(body.length + 4, 4); return Buffer.concat([h, body]); }
  return null;
}
function kindOf(b){ if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' }; if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { ext: 'png', type: 'image/png' }; if (b.length > 24 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return { ext: 'webp', type: 'image/webp' }; return null; }

async function read(C, key){ const r = await C.kvListRead(key); if (!r) throw new No(503, 'We could not save or load that just now. Please try again in a minute.'); return arr(r.list); }
async function change(C, key, f){ const r = await C.kvListUpdate(key, f); if (!r.ok) throw new No(503, 'We could not save that just now. Please try again in a minute.'); return r.result; }
const live = l => l.filter(function(x){ return x && !x.archived; });
/* what staff said to the customer's own picks (newest counts) */
function sayOf(l){ const o = {}; l.filter(function(x){ return x.t === 'say'; }).forEach(function(x){ o[x.own] = { state: x.state === 'no' ? 'no' : 'yes', note: x.state === 'no' ? s(x.note) : '' }; }); return o; }
async function signed(C, lists){ const refs = {}; lists.forEach(function(l){ l.forEach(function(x){ if (REF.test(s(x && x.ref))) refs[x.ref] = 1; }); }); const k = Object.keys(refs); return k.length ? await C.signRefs(k) : {}; }
/* our catalog's additions that came from customers' picks: options for everybody */
async function extras(C){ let l = []; try { l = live(await read(C, OWNKEY)); } catch (e) {} return l; }
const pubOwn = w => { const o = {}; ['id', 'kind', 'slot', 'name', 'color', 'door', 'ref', 'link', 'note', 'base'].forEach(function(k){ if (w[k]) o[k] = w[k]; }); return o; };
const pubExtra = w => { const o = pubOwn(w); delete o.link; delete o.note; return o; };

/* for the customer's page: their styles, what they sent (when), their pictures, what we said, whether it is locked */
async function mine(C, p, x, ch){
  const l = await read(C, KEY(p.id)), ex = await extras(C), at = live(l).filter(function(q){ return !q.planId || s(q.planId) === s(x.id); }), st = at.filter(function(q){ return q.t === 'style'; }), se = l.filter(function(q){ return q.t === 'sent' && s(q.planId) === s(x.id); }), pi = at.filter(function(q){ return q.t === 'pic'; });
  const url = await signed(C, [pi, ex].concat(st.map(function(q){ return arr(q.own); }), se.slice(-1).map(function(q){ return arr(q.own); })));
  return { allow: ch.allow, locked: ch.locked, styles: st.map(function(q){ return { id: q.id, name: q.name, rooms: q.rooms, own: arr(q.own).map(pubOwn), at: q.updatedAt || q.at }; }), sent: se.map(function(q, i){ return i === se.length - 1 ? { id: q.id, v: q.v, name: q.name, at: q.at, rooms: q.rooms, own: arr(q.own).map(pubOwn) } : { id: q.id, v: q.v, name: q.name, at: q.at }; }),
    pics: pi.map(function(q){ return { id: q.id, use: q.use, name: q.name, ref: q.ref, at: q.at }; }), extra: ex.map(pubExtra), say: sayOf(l), url: url, themes: await STY.forPortal(C) };
}
function ctxOf(x, ch, l, ex, themes){
  const rooms = new Set(); arr(x.data && x.data.levels).forEach(function(v){ arr(v && v.rooms).forEach(function(r){ if (r && r.id) rooms.add(s(r.id)); }); });
  return { rooms: rooms, allow: ch.allow, refs: new Set(l.filter(function(q){ return q.t === 'pic'; }).map(function(q){ return q.ref; })), extra: new Map(ex.map(function(w){ return [w.id, w.slot]; })), themes: themes || new Map(), had: [].concat.apply([], l.map(function(q){ return Object.keys(obj(q.rooms) ? q.rooms : {}).map(function(k){ return q.rooms[k]; }); })) };
}
/* the customer's own actions. x = the plan, ch = what staff turned on; both already checked to be this job's */
async function act(C, p, x, ch, body, o){
  o = o || {}; const op = s(body.op), now = new Date().toISOString(), today = C.centralDay ? C.centralDay(now) : now.slice(0, 10), day = function(q){ return (C.centralDay ? C.centralDay(q.at) : s(q.at).slice(0, 10)) === today; };
  if (ch.locked) throw new No(409, 'Your choices are locked in now. Please call your Project Manager to change something.', { locked: true });
  const key = KEY(p.id), l = await read(C, key);
  if (op === 'photo') {
    const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i.exec(s(body.data)), b = m && Buffer.from(m[1], 'base64'); if (!b || !b.length) throw new No(400, 'No picture was sent.');
    if (b.length > MAX.pic) throw new No(413, 'That picture is too big (4 MB at most).'); const k = kindOf(b), c = k && stripped(b, k.ext); if (!c) throw new No(415, 'Only pictures (JPEG, PNG or WebP) can be added.');
    const P = l.filter(function(q){ return q.t === 'pic'; }); if (P.filter(day).length >= MAX.picDay || P.length >= MAX.pics) throw new No(429, 'That is a lot of pictures. Please send the rest tomorrow.');
    const st = await C.storeImage(c, k), hit = P.find(function(q){ return q.ref === st.ref && !q.archived && q.use === (body.use === 'room' ? 'room' : 'own') && s(q.planId) === s(x.id); }), rec = hit || { t: 'pic', id: newId('dp'), ref: st.ref, use: body.use === 'room' ? 'room' : 'own', name: words(body.name, 60), planId: s(x.id), at: now };
    if (!hit) await change(C, key, function(q){ return { list: q.concat([rec]), check: function(a){ return a.some(function(z){ return z.id === rec.id; }); } }; });
    return { ok: true, pic: { id: rec.id, ref: rec.ref, use: rec.use, name: rec.name, at: rec.at }, url: (await C.signRefs([rec.ref]))[rec.ref] || '' };
  }
  if (op === 'hide') { const id = s(body.id2); await change(C, key, function(q){ const z = q.find(function(a){ return a.id === id && (a.t === 'style' || a.t === 'pic'); }); if (!z || z.archived) return null; z.archived = true; z.archivedAt = now; return { list: q }; }); return { ok: true }; }
  if (op !== 'save' && op !== 'send') throw new No(400, 'Bad request');
  const ex = await extras(C), c = clean({ rooms: body.rooms, own: body.own }, ctxOf(x, ch, l, ex, await STY.themesNow(C))), name = words(body.name, 40);
  if (op === 'save') {
    const id = /^ds[a-z0-9]{6,24}$/.test(s(body.id2)) ? s(body.id2) : newId('ds'); if (!name) throw new No(400, 'Give your style a name.');
    const r = await change(C, key, function(q){ const z = q.find(function(a){ return a.t === 'style' && a.id === id; }); if (!z && live(q).filter(function(a){ return a.t === 'style'; }).length >= MAX.styles) return { result: 'full' }; const rec = Object.assign(z || { t: 'style', id: id, planId: s(x.id), at: now }, { name: name, rooms: c.rooms, own: c.own, updatedAt: now }); delete rec.archived; if (!z) q.push(rec); return { list: q, result: 'ok', check: function(a){ return a.some(function(w){ return w.id === id && w.updatedAt === now; }); } }; });
    if (r === 'full') throw new No(409, 'You have ' + MAX.styles + ' styles. Take one out first.'); return { ok: true, style: { id: id, name: name, at: now } };
  }
  if (!Object.keys(c.rooms).length) throw new No(400, 'Pick something first.');
  const rec = { t: 'sent', id: /^dc[a-z0-9]{6,24}$/.test(s(body.id2)) ? s(body.id2) : newId('dc'), v: 0, name: name, rooms: c.rooms, own: c.own, allow: ch.allow, planId: s(x.id), at: now, by: words(o.by || 'Customer', 80) };
  const r = await change(C, key, function(q){ const S = q.filter(function(a){ return a.t === 'sent'; }), was = S.find(function(a){ return a.id === rec.id; }); if (was) return { result: { v: was.v, again: true } }; if (S.filter(day).length >= MAX.sentDay) return { result: { many: true } }; rec.v = S.filter(function(a){ return s(a.planId) === rec.planId; }).length + 1; return { list: q.concat([rec]), result: { v: rec.v }, check: function(a){ return a.some(function(w){ return w.id === rec.id; }); } }; });
  if (r.many) throw new No(429, 'You sent your choices many times today. Please try again tomorrow, or call your Project Manager.');
  if (!r.again) { const n = Object.keys(c.rooms).length, own = c.own.length;   /* one message to the job's PM, on the route the portal's other notes take */
    try { await (o.said || require('./portalsaid.js').said)(p, '🎨 I sent my color and style choices' + (r.v > 1 ? ' again (version ' + r.v + ')' : '') + (name ? ': ' + name : '') + '. ' + (n > 1 ? n + ' rooms. ' : '') + (own ? own + (own === 1 ? ' pick' : ' picks') + ' of my own. ' : '') + 'They are with the 3D design on this job.', { calm: true }); } catch (e) {} }
  return { ok: true, sent: { id: rec.id, v: r.v, name: name, at: now } };
}

/* ── staff ── what was sent and saved, with links to the pictures */
async function staffList(C, pid, planId){
  const l = await read(C, KEY(pid)), se = l.filter(function(q){ return q.t === 'sent' && (!planId || s(q.planId) === s(planId)); }), pics = live(l).filter(function(q){ return q.t === 'pic'; }), ex = await extras(C), say = {}; l.filter(function(x){ return x.t === 'say'; }).forEach(function(x){ say[x.own] = { state: x.state, note: x.note, by: x.by, at: x.at }; });
  return { sent: se, pics: pics, say: say, extra: ex, url: await signed(C, [pics, ex].concat(se.map(function(q){ return arr(q.own); }))) };
}
/* op 'used': these are on the plan now. op 'own': 'yes' (use it), 'cat' (add to our catalog: opt.mayCatalog), 'no' (with a short note the customer sees) */
async function staffAct(C, pid, body, opt){
  const op = s(body.op), now = new Date().toISOString(), by = s(opt && opt.by), key = KEY(pid);
  if (op === 'used') { const ok = await change(C, key, function(q){ const z = q.find(function(a){ return a.t === 'sent' && a.id === s(body.id); }); if (!z) return { result: false }; z.used = { at: now, by: by }; return { list: q, result: true }; }); if (!ok) throw new No(404, 'Those choices were not found.'); return { ok: true }; }
  if (op !== 'own' || ['yes', 'cat', 'no'].indexOf(body.state) < 0) throw new No(400, 'Bad request');
  if (body.state === 'cat' && !(opt && opt.mayCatalog)) throw new No(403, 'An admin, the office or an estimator adds to the catalog.');
  const note = words(body.note, 160); if (body.state === 'no' && !note) throw new No(400, 'Write a few words for the customer first.');
  let w = null; await change(C, key, function(q){ q.forEach(function(a){ if (a.t === 'sent') arr(a.own).forEach(function(z){ if (z.id === s(body.own)) w = z; }); }); if (!w) return null; return { list: q.concat([{ t: 'say', own: w.id, state: body.state, note: note, at: now, by: by }]) }; });
  if (!w) throw new No(404, 'That pick was not found.');
  if (body.state === 'cat') await change(C, OWNKEY, function(q){ if (q.some(function(a){ return a.id === w.id; })) return null; const r = Object.assign(pubOwn(w), { priceNeeded: true, laborNeeded: true, at: now, by: by }); delete r.note; return { list: q.concat([r]), check: function(a){ return a.some(function(z){ return z.id === w.id; }); } }; });
  return { ok: true };
}
module.exports = { KEY: KEY, OWNKEY: OWNKEY, No: No, MAX: MAX, clean: clean, stripped: stripped, kindOf: kindOf, mine: mine, act: act, extras: extras, staffList: staffList, staffAct: staffAct, chooseOf: CORE.chooseOf };
