/* netlify/functions/_lib/ytube.js — patch MKTCONNECT: 📺 our YouTube inside the CRM, without any key.
   Owner (12/25): "pull up YouTube videos and see our YouTube".
   · An admin pastes our channel link ONCE (youtube.com/@name, /channel/UC…, /c/name, /user/name). resolve() finds the channel id on
     YouTube's own page, feed() reads the channel's public list of newest videos (feeds/videos.xml — no key needed).
   · Only youtube.com is ever asked: https, no other host, a redirect to another host is refused, 8 seconds, a size limit.
   · The list is kept 30 minutes (service-only store); when YouTube does not answer, the last good list is shown with its time.
   · stats() / search() need the person's own Google sign-in (YouTube, read only) — the page works without them. */
'use strict';
const MAX_PAGE = 3 * 1024 * 1024, MAX_FEED = 1024 * 1024, MS = 8000, KEEP = 30 * 60e3, WAIT = 5 * 60e3, CACHE_KEY = 'gc_yt_feed';
const HOSTS = { 'youtube.com': 1, 'www.youtube.com': 1, 'm.youtube.com': 1 };
function s(v){ return v == null ? '' : String(v).trim(); }
function L(){ return require('../bid-inbox.js')._lib; }
const _D = { fetch: function(u, o){ return fetch(u, o); }, now: function(){ return Date.now(); }, kvGet: function(k){ return L().kvGet(k); }, kvPut: function(k, v){ return L().kvCas(k, function(){ return v; }); } };
const CID = /^UC[A-Za-z0-9_-]{22}$/, VID = /^[A-Za-z0-9_-]{11}$/;

/* what was pasted → { id } or { path } (a youtube.com path to look up) or null */
function parseRef(v){
  v = s(v).slice(0, 300); if (!v) return null;
  if (CID.test(v)) return { id: v };
  if (/^@[\w.\-·]{2,60}$/u.test(v)) return { path: '/' + v };
  let u; try { u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v); } catch (e) { return null; }
  if (!HOSTS[u.hostname.toLowerCase()]) return null;
  let p = u.pathname; try { p = decodeURIComponent(p); } catch (e) {}
  let m = /^\/channel\/(UC[A-Za-z0-9_-]{22})(\/|$)/.exec(p); if (m) return { id: m[1] };
  m = /^\/(@[^\/?#\s]{2,60}|(?:c|user)\/[^\/?#\s]{1,100})(\/|$)/u.exec(p); if (m) return { path: '/' + m[1] };
  return null;
}
/* one read from youtube.com (never another host) → { ok, text } */
async function grab(url, max){
  let at = url;
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(at); if (u.protocol !== 'https:' || !HOSTS[u.hostname.toLowerCase()] || (u.port && u.port !== '443')) return { ok: false, error: 'YouTube sent us somewhere else. Nothing was read.' };
    let r;
    try { r = await _D.fetch(u.href, { method: 'GET', redirect: 'manual', headers: { 'Accept-Language': 'en-US,en;q=0.8', 'User-Agent': 'Mozilla/5.0 (compatible; feed reader)' }, signal: AbortSignal.timeout(MS) }); }
    catch (e) { return { ok: false, error: 'YouTube did not answer. Try again in a minute.' }; }
    if (r.status >= 300 && r.status < 400) { const to = s(r.headers && r.headers.get('location')); if (!to) return { ok: false, error: 'YouTube did not answer.' }; try { at = new URL(to, u.href).href; } catch (e) { return { ok: false, error: 'YouTube did not answer.' }; } continue; }
    if (r.status === 404) return { ok: false, status: 404, error: 'YouTube does not know that channel. Check the link.' };
    if (!r.ok) return { ok: false, status: r.status, error: 'YouTube did not answer (' + r.status + '). Try again later.' };
    return read(r, max);
  }
  return { ok: false, error: 'YouTube sent us in a circle. Try the /channel/ link.' };
}
async function read(r, max){
  if (+(r.headers && r.headers.get('content-length')) > max) return { ok: false, error: 'That page is too big to read.' };
  if (!r.body || !r.body.getReader) { const t = await r.text(); return t.length > max ? { ok: false, error: 'That page is too big to read.' } : { ok: true, text: t }; }
  const rd = r.body.getReader(), parts = []; let n = 0;
  try { for (;;) { const x = await rd.read(); if (x.done) break; n += x.value.length; if (n > max) { try { await rd.cancel(); } catch (e) {} return { ok: false, error: 'That page is too big to read.' }; } parts.push(Buffer.from(x.value)); } }
  catch (e) { return { ok: false, error: 'YouTube did not answer. Try again in a minute.' }; }
  return { ok: true, text: Buffer.concat(parts).toString('utf8') };
}
function unx(t){ return s(t).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d{1,7});/g, function(a, d){ try { return String.fromCodePoint(+d); } catch (e) { return ''; } }).replace(/&amp;/g, '&'); }
function parseFeed(xml){
  if (!/<feed[\s>]/.test(xml)) return null;
  const head = xml.split(/<entry[\s>]/)[0], out = [], re = /<entry[\s>]([\s\S]*?)<\/entry>/g; let m;
  while ((m = re.exec(xml)) && out.length < 15) {
    const e = m[1], g = function(rx){ const k = rx.exec(e); return k ? unx(k[1]) : ''; }, id = g(/<yt:videoId>([^<]+)</); if (!VID.test(id)) continue;
    out.push({ id: id, title: g(/<title>([\s\S]*?)<\/title>/).slice(0, 200), at: g(/<published>([^<]+)</).slice(0, 25), views: +(/<media:statistics[^>]*views="(\d+)"/.exec(e) || [])[1] || 0 });
  }
  return { name: unx((/<title>([\s\S]*?)<\/title>/.exec(head) || [])[1]).slice(0, 100), videos: out };
}
async function readFeed(id){
  const r = await grab('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(id), MAX_FEED); if (!r.ok) return r;
  const f = parseFeed(r.text); return f ? Object.assign({ ok: true }, f) : { ok: false, error: 'YouTube answered with something we cannot read. Try again later.' };
}
/* a pasted link → { ok, id, name, videos } */
async function resolve(v){
  const p = parseRef(v); if (!p) return { ok: false, error: 'Paste the link of our YouTube channel. It looks like youtube.com/@name' };
  let id = p.id;
  if (!id) {
    const r = await grab('https://www.youtube.com' + encodeURI(p.path), MAX_PAGE); if (!r.ok) return r;
    const m = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})"/.exec(r.text) || /"externalId":"(UC[A-Za-z0-9_-]{22})"/.exec(r.text) || /<meta itemprop="(?:identifier|channelId)" content="(UC[A-Za-z0-9_-]{22})"/.exec(r.text) || /feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{22})/.exec(r.text);
    if (!m) return { ok: false, error: 'We could not find the channel behind that link. On YouTube open the channel, press Share, then Copy channel ID, and paste that.' };
    id = m[1];
  }
  const f = await readFeed(id); if (!f.ok) return f.status === 404 ? { ok: false, error: 'YouTube does not know that channel. Check the link.' } : f;
  const row = { id: id, at: _D.now(), name: f.name, videos: f.videos }; try { await _D.kvPut(CACHE_KEY, row); } catch (e) {} mem = row;
  return { ok: true, id: id, name: f.name, videos: f.videos };
}
let mem = null;
/* our newest videos, asked at most twice an hour */
async function feed(id){
  if (!CID.test(s(id))) return { ok: false, error: 'No channel yet.' };
  const now = _D.now(); let c = mem && mem.id === id ? mem : null;
  if (!c || now - c.at >= KEEP) { try { const k = await _D.kvGet(CACHE_KEY); if (k && k.id === id) c = k; } catch (e) {} }
  const out = function(x, err){ return { ok: true, id: id, name: x.name, videos: x.videos || [], at: new Date(x.at).toISOString(), note: err || '' }; };
  if (c && (now - c.at < KEEP || (c.tryAt && now - c.tryAt < WAIT))) { mem = c; return out(c, now - c.at < KEEP ? '' : 'YouTube is not answering. This is the last list we have.'); }
  const f = await readFeed(id);
  if (!f.ok) { if (!c) return f; c = Object.assign({}, c, { tryAt: now }); mem = c; try { await _D.kvPut(CACHE_KEY, c); } catch (e) {} return out(c, 'YouTube is not answering. This is the last list we have.'); }
  c = { id: id, at: now, name: f.name, videos: f.videos }; mem = c; try { await _D.kvPut(CACHE_KEY, c); } catch (e) {}
  return out(c);
}

/* ── with the person's own Google sign-in (youtube.readonly) ── */
async function gapi(path, tok){
  try { const r = await _D.fetch('https://www.googleapis.com/youtube/v3/' + path, { headers: { Authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(MS) }); const j = await r.json().catch(function(){ return {}; }); return { ok: r.ok, status: r.status, j: j }; }
  catch (e) { return { ok: false, status: 0, j: {} }; }
}
function arr(v){ return Array.isArray(v) ? v : []; }
async function stats(id, vids, tok){
  const v = arr(vids).filter(function(x){ return VID.test(s(x)); }).slice(0, 50);
  const a = await Promise.all([gapi('channels?part=statistics&id=' + encodeURIComponent(id), tok), v.length ? gapi('videos?part=statistics&id=' + v.join(','), tok) : { ok: true, j: {} }]);
  if (!a[0].ok) return { ok: false, status: a[0].status };
  const c = (arr(a[0].j.items)[0] || {}).statistics || {}, views = {}; arr(a[1].j.items).forEach(function(x){ views[x.id] = +(x.statistics && x.statistics.viewCount) || 0; });
  return { ok: true, subscribers: c.hiddenSubscriberCount ? null : +c.subscriberCount || 0, totalViews: +c.viewCount || 0, views: views };
}
async function search(q, tok){
  const r = await gapi('search?part=snippet&type=video&maxResults=12&safeSearch=moderate&q=' + encodeURIComponent(s(q).slice(0, 120)), tok);
  if (!r.ok) return { ok: false, status: r.status, error: r.status === 403 ? 'YouTube has no more searches for us today.' : 'YouTube did not answer.' };
  return { ok: true, videos: arr(r.j.items).map(function(x){ const n = x.snippet || {}; return { id: s(x.id && x.id.videoId), title: unx(n.title).slice(0, 200), at: s(n.publishedAt).slice(0, 25), by: unx(n.channelTitle).slice(0, 80) }; }).filter(function(x){ return VID.test(x.id); }) };
}
module.exports = { parseRef: parseRef, parseFeed: parseFeed, resolve: resolve, feed: feed, stats: stats, search: search, CID: CID, VID: VID, _D: _D, _reset: function(){ mem = null; } };
