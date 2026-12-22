/* netlify/functions/_lib/appnews.js — patch APPNEWS (owner 12/22: "If customers make portal an app when I have offers or discounts or news it
   can send a notification to their apps. No texts or emails yet for all of that" · "Never texts").
   One list (gc_kv gc_app_news): { id, title, text, at, by, status: waiting → sending → sent, sentAt, phones, archived }. Written only by
   app-news.js (admins). Each item shows on every customer's portal home for 60 days and goes ONCE as a phone notification to the
   customers who put the portal on their phone and turned notifications on. This file has no e-mail and no text in it. Customer quiet hours
   (7 PM–7 AM) and data-entry mode hold it; portal-reminders.js sends what waited (at most 14 days old). */
'use strict';
const KEY = 'gc_app_news', SHOW_DAYS = 60, HOLD_DAYS = 14, DAY = 864e5;
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function CAPP(){ return require('./capp.js'); }
const _D = { now: function(){ return Date.now(); }, paused: function(){ return require('./pause.js').isPaused(); }, on: function(){ return require('./automations.js').isOn('customer_app_push', { noRan: true }); },
  rows: async function(core, from){ const r = await globalThis.fetch(core.sbUrl() + '/rest/v1/gc_kv?select=key,value&key=like.' + encodeURIComponent(CAPP().KEY_PRE + '*') + '&order=key.asc&limit=500&offset=' + from, { headers: core.H() }); if (!r.ok) throw new Error('gc_kv read ' + r.status); return r.json(); },
  send: function(sub, obj, K){ return CAPP().sendOne(sub, obj, K); } };
/* the portal home's posts */
function posts(list, now){
  now = now || _D.now();
  return arr(list).filter(function(x){ const t = Date.parse(x && x.at); return x && !x.archived && s(x.text) && isFinite(t) && now - t < SHOW_DAYS * DAY; })
    .map(function(x){ return { id: 'news_' + s(x.id), at: s(x.at), by: 'GrayCo', text: '📣 ' + s(x.title) + '\n' + s(x.text), files: [], cqNow: true }; });
}
async function add(core, o, who){
  const title = clip(o.title, 80), text = clip(o.text, 1000); if (!title || !text) return { ok: false, code: 400, error: 'Write a title and a message.' };
  const id = s(o.id).replace(/[^\w-]/g, '').slice(0, 40); if (!id) return { ok: false, code: 400, error: 'Try again.' };
  const rec = { id: id, title: title, text: text, at: new Date(_D.now()).toISOString(), by: s(who.name) || s(who.email), status: 'waiting', phones: 0 };
  const has = function(l){ return l.some(function(x){ return x && s(x.id) === id; }); };
  const w = await core.kvListUpdate(KEY, function(l){ return has(l) ? null : { list: l.concat([rec]).slice(-300), check: has }; });
  return w && w.ok ? { ok: true } : { ok: false, code: 503, error: 'Could not save it. Try again.' };
}
async function archive(core, id, who){
  const w = await core.kvListUpdate(KEY, function(l){ let hit = false; const n = l.map(function(x){ if (!x || s(x.id) !== s(id) || x.archived) return x; hit = true; return Object.assign({}, x, { archived: true, archivedAt: new Date(_D.now()).toISOString(), archivedBy: s(who.email) }); }); return hit ? { list: n, check: function(l2){ return l2.some(function(x){ return x && s(x.id) === s(id) && x.archived; }); } } : null; });
  return w && w.ok ? { ok: true } : { ok: false, code: 503, error: 'Could not save it. Try again.' };
}
/* every phone with notifications on, once each: [{ sub, pid }] */
async function phones(core){
  const seen = {}, out = [];
  for (let from = 0; from < 20000; from += 500) {
    const rows = arr(await _D.rows(core, from));
    rows.forEach(function(x){ let v = x && x.value; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } const pid = s(x && x.key).slice(CAPP().KEY_PRE.length);
      arr(v && v.subs).filter(CAPP().okSub).forEach(function(sub){ if (seen[sub.endpoint]) return; seen[sub.endpoint] = 1; out.push({ sub: sub, pid: pid }); }); });
    if (rows.length < 500) break;
  }
  return out;
}
async function mark(core, id, from, patch){
  let mine = false;
  const w = await core.kvListUpdate(KEY, function(l){ mine = false; const n = l.map(function(x){ if (!x || s(x.id) !== id || x.archived || x.status !== from) return x; mine = true; return Object.assign({}, x, patch); }); return mine ? { list: n, check: function(l2){ return l2.some(function(x){ return x && s(x.id) === id && x.status === patch.status; }); } } : null; });
  return !!(w && w.ok && mine);
}
async function flush(core){
  const now = _D.now(), cur = await core.kvListRead(KEY), wait = arr(cur && cur.list).filter(function(x){ return x && !x.archived && x.status === 'waiting' && now - Date.parse(x.at) < HOLD_DAYS * DAY; });
  if (!wait.length) return { sent: 0 };
  const K = CAPP().vapidKeys(); if (!K) return { held: 'keys', sent: 0 };
  if (await _D.paused()) return { held: 'data-entry mode', sent: 0 };
  if (!(await _D.on())) return { held: 'app notifications are off', sent: 0 };
  if (CAPP().isQuiet(now)) return { held: 'quiet hours', sent: 0 };
  const all = await phones(core); let total = 0;
  for (const x of wait) {
    if (!(await mark(core, s(x.id), 'waiting', { status: 'sending' }))) continue;   /* claimed once: never twice on a phone */
    let n = 0;
    for (let i = 0; i < all.length; i += 20) {
      const rs = await Promise.all(all.slice(i, i + 20).map(function(a){ return Promise.resolve().then(function(){ return _D.send(a.sub, { title: 'GrayCo: ' + clip(x.title, 80), body: clip(x.text, 160), url: '/#job=' + encodeURIComponent(a.pid) + '&tab=home', tag: 'gc-news-' + s(x.id) }, K); }).catch(function(){ return { ok: false }; }); }));
      n += rs.filter(function(r){ return r && r.ok; }).length;
    }
    await mark(core, s(x.id), 'sending', { status: 'sent', sentAt: new Date(now).toISOString(), phones: n }); total += n;
  }
  return { sent: total, phones: all.length };
}
async function view(core){ const cur = await core.kvListRead(KEY); let n = null; try { n = (await phones(core)).length; } catch (e) {} return { ok: true, phones: n, ready: !!CAPP().vapidKeys(), list: arr(cur && cur.list).filter(function(x){ return x && !x.archived; }).slice(-30).reverse() }; }
module.exports = { KEY, posts, add, archive, flush, view, phones, _D };
