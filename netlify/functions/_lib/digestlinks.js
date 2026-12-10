/* ============================================================================
   GrayCo — each project's own plan-room link out of a plan-room e-mail.   netlify/functions/_lib/digestlinks.js   (patch LEADSRCPR)

   Owner (12/10, the 12/8 "Town of Rossville … Trail Rehabilitation" lead from a Memphis Reprographics "Discover Latest Bidding
   Opportunities" digest): "should have the link, i cant find the link to the job, the plans should be downloaded and entered in
   the crm". A digest lists many projects; the e-mail reading saw only its first links, so the lead got none, its 📐 Plan room
   details box was empty and the plan pickup had nothing to open.

   projectLinks(mail, deps) → [{ url, id, host, board, slug, words }] — every ReproConnect plan-room project page in the e-mail
     (MR plan room / Memphis Reprographics, A2H, RKA, Barge — _lib/planroom.js classify kind 'repro'), from the HTML links (their
     text and the words just before them) and the plain-text part. A link wrapped by a mail click tracker: the address inside it
     when it carries one; else, only in an e-mail FROM a plan room and with deps.fetch, the tracker's redirect is followed (no body
     read, at most 3 hops, a time budget) to see the plan-room page it leads to. Nothing is downloaded here and nothing signs in.
   pickFor(title, links, opts) → the one link for that project: its slug / link text / nearby words carry the project's name
     (most of its words), and no other project scores as well. A one-project e-mail with one project link → that link. Never a guess.
   ========================================================================== */
'use strict';
const PR = require('./planroom.js');

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function decode(t){ return String(t || '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#039;|&apos;|&rsquo;/g, '\'').replace(/&ndash;|&mdash;/g, '-').replace(/&#(\d+);/g, (m, n) => { try { return String.fromCharCode(+n); } catch (e) { return ' '; } }); }
function textOf(h){ return decode(String(h || '').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|td|th)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t ]+/g, ' '); }
function hostOf(u){ try { return low(new URL(u).hostname); } catch (e) { return ''; } }

/* a plan room's own sender (its digests come from these) */
const ROOM_SENDER = /(^|\.)(mrplanroom\.com|memphisreprographics\.com|a2hplanroom\.com|rkaplanroom\.(build|com)|bargedesign\.com|reproconnect\.com)$/i;
const JUNK = /unsubscribe|opt-?out|preferences|privacy|terms|mailto:|tel:|facebook\.com|twitter\.com|x\.com\/|linkedin\.com|instagram\.com|youtube\.com|\.(png|jpe?g|gif|svg)(\?|$)/i;
const STOP = new Set(['the', 'of', 'a', 'an', 'and', 'for', 'to', 'at', 'in', 'on', 'by', 'with', 'project', 'projects', 'bid', 'bids', 'rebid', 're', 'plans', 'plan', 'documents', 'new', 'view', 'details', 'more', 'click', 'here', 'phase', 'package', 'tn', 'ms', 'ar']);
function words(t){ return low(decode(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)); }

function repro(u){ const c = PR.classify(s(u)); return c.ok && c.kind === 'repro' ? c : null; }
/* the address a click tracker carries inside it (a query value, or an encoded address in its path) */
function unwrap(u){
  if (repro(u)) return u;
  try { const x = new URL(u); for (const v of x.searchParams.values()) { if (/^https?:\/\//i.test(v) && repro(v)) return v; } } catch (e) {}
  let d = u; for (let i = 0; i < 2; i++) { try { d = decodeURIComponent(d); } catch (e) { break; } }
  const m = /https?:\/\/[^\s"'<>&]*\/projects\/\d+\/(details|plans|specs|addenda)\/[^\s"'<>&?#]*/i.exec(d.slice(8));
  return m && repro(m[0]) ? m[0] : '';
}

/* every anchor (+ the words right before it) and every bare address in the text */
function anchors(mail){
  const out = [], html = String(mail && mail.html || '');
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(html))) {
    const href = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]); if (!href) continue;
    const url = decode(href[2] || href[3] || href[4] || '').trim(); if (!/^https?:\/\//i.test(url) || JUNK.test(url)) continue;
    const before = textOf(html.slice(Math.max(0, m.index - 1500), m.index)).replace(/\s+/g, ' ').slice(-220);
    out.push({ url, label: textOf(m[2]).replace(/\s+/g, ' ').trim().slice(0, 200), before });
  }
  const text = String(mail && mail.text || ''), tr = /https?:\/\/[^\s<>"')\]]+/g; let t;
  while ((t = tr.exec(text))) { const url = t[0].replace(/[).,;'"]+$/, ''); if (JUNK.test(url)) continue; out.push({ url, label: '', before: text.slice(Math.max(0, t.index - 220), t.index).replace(/\s+/g, ' ') }); }
  return out;
}

async function follow(u, deps, until){
  const f = deps.fetch; let cur = u;
  for (let hop = 0; hop < 3 && Date.now() < until; hop++) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, left = Math.max(500, Math.min(5000, until - Date.now()));
    const tm = ctl ? setTimeout(() => ctl.abort(), left) : null;
    let r; try { r = await f(cur, { method: 'GET', redirect: 'manual', headers: { 'User-Agent': PR.UA }, signal: ctl ? ctl.signal : undefined }); } catch (e) { return ''; } finally { if (tm) clearTimeout(tm); }
    try { if (r && r.body && typeof r.body.cancel === 'function') r.body.cancel(); } catch (e) {}
    const loc = r && r.status >= 300 && r.status < 400 && r.headers && r.headers.get ? s(r.headers.get('location')) : '';
    if (!loc) return '';
    try { cur = new URL(loc, cur).href; } catch (e) { return ''; }
    const w = unwrap(cur); if (w) return w;
  }
  return '';
}

async function projectLinks(mail, deps){
  deps = deps || {};
  const fromDom = low(s(mail && mail.from && (mail.from.domain || mail.from.email)).replace(/^.*@/, ''));
  const fromRoom = ROOM_SENDER.test(fromDom);
  const list = anchors(mail), byId = {}, order = [];
  const put = (url, a) => {
    const c = repro(url); if (!c) return;
    const k = c.host.replace(/^www\./, '') + '#' + c.id;
    const x = byId[k] || (byId[k] = { url: c.url, id: s(c.id), host: c.host, board: c.board, slug: c.slug, text: [] });
    if (order.indexOf(k) < 0) order.push(k);
    x.text.push(s(a.label), s(a.before));
  };
  const opaque = [];
  list.forEach(a => { const w = unwrap(a.url); if (w) put(w, a); else if (fromRoom && hostOf(a.url) && !ROOM_SENDER.test(hostOf(a.url))) opaque.push(a); });
  /* a tracker that hides the plan-room address: follow it (an e-mail from a plan room only; a few, within a time budget) */
  if (deps.fetch && opaque.length) {
    const until = Date.now() + Math.max(1000, +deps.budgetMs || 12000), seen = {};
    for (const a of opaque.slice(0, 40)) {
      if (Date.now() >= until) break; if (seen[a.url]) continue; seen[a.url] = 1;
      const w = await follow(a.url, deps, until); if (w) put(w, a);
    }
  }
  return order.map(k => { const x = byId[k]; return { url: x.url, id: x.id, host: x.host, board: x.board, slug: x.slug, label: s(x.text.find(Boolean)).slice(0, 120), words: words(x.slug.replace(/-/g, ' ') + ' ' + x.text.join(' ')) }; });
}

function scoreOf(tw, link){
  if (!tw.length) return 0;
  const strong = new Set(words(s(link.slug).replace(/-/g, ' ') + ' ' + s(link.label))), all = new Set(link.words || []);
  let a = 0, b = 0; tw.forEach(w => { if (strong.has(w)) a++; if (all.has(w)) b++; });
  return Math.max(a / tw.length, 0.9 * b / tw.length);
}
function pickFor(title, links, opts){
  opts = opts || {}; links = arr(links);
  if (!links.length) return null;
  if (opts.single && links.length === 1) return links[0];
  const tw = Array.from(new Set(words(title)));
  if (tw.length < 2) return null;
  const sc = links.map(l => ({ l, sc: scoreOf(tw, l) })).sort((a, b) => b.sc - a.sc);
  if (sc[0].sc < 0.6) return null;
  if (sc[1] && sc[1].sc >= sc[0].sc - 0.05) return null;   /* two projects fit as well: no guess */
  return sc[0].l;
}

module.exports = { projectLinks, pickFor, unwrap, ROOM_SENDER, _t: { words, anchors, scoreOf } };
