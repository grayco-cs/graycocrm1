'use strict';
/* patch MKTPHONE (owner 12/28: "a button that is a quick to a link for any other things he might need Facebook Google AdWords meta etc"):
   the changes to the 🔗 Quick links, saved for everyone in marketing where the CRM already keeps them (gc_mkt_v1 → cfg.main.quickLinks).
   One small change per call, made on the list as it is now, so two phones never undo each other. Links only: https, never a password or a key.
   quickLinks = { urls: { k: https }, names: { k: label }, hide: { k: 1 }, star: { k: time }, order: [k …], extra: [{ k, l, url, g }], cid, ids } */
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ return Array.isArray(v) ? v : []; }
const GROUPS = { google: 1, meta: 1, list: 1, web: 1, x: 1 };
const KEY = /^[a-z0-9_]{1,24}$/i;
const SECRETS = /^(pass(word|wd)?|pwd|secret|client_secret|api_?key|apikey|token|access_token|refresh_token|auth|sig|signature)$/i;
/* a web address he may keep: https, a real site name, no sign-in inside it */
function urlOf(v){
  const t = s(v); if (!t || t.length > 600) return { bad: 'Paste the web address. It starts with https://' };
  let u; try { u = new URL(t); } catch (e) { return { bad: 'That is not a web address. It starts with https://' }; }
  if (u.protocol !== 'https:') return { bad: 'Only addresses that start with https:// can be saved.' };
  if (/[\s<>"'\\]/.test(t) || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(u.hostname) || /^\d+(\.\d+){3}$/.test(u.hostname) || /\.(local|internal|localhost)$/i.test(u.hostname)) return { bad: 'That is not a web address. It starts with https://' };
  if (u.username || u.password || [...u.searchParams.keys()].some(k => SECRETS.test(k)) || /(^|[#&])(access_token|token|password)=/i.test(u.hash)) return { bad: 'This address has a password or key in it. Save the plain sign-in page instead.' };
  return { url: t };
}
function labelOf(v){ const l = s(v).replace(/\s+/g, ' ').slice(0, 40); if (!l) return { bad: 'Give the link a name.' }; if (/pass\s*word|\bpwd\b|api[\s_-]*key|secret/i.test(l)) return { bad: 'Links only. Passwords and keys are never kept in the CRM.' }; if (/[<>|]/.test(l)) return { bad: 'Use letters and numbers in the name.' }; return { l: l }; }
/* q = the list as saved now; c = one change → { q } or { bad } */
function change(q0, c, now){
  const q = JSON.parse(JSON.stringify(obj(q0))); c = obj(c); const k = s(c.k), at = now || new Date().toISOString();
  ['urls', 'names', 'hide', 'star'].forEach(f => { q[f] = obj(q[f]); }); q.extra = arr(q.extra);
  const mine = q.extra.findIndex((x, i) => (s(x && x.k) || 'x' + i) === k);
  if (c.do === 'add') {
    const l = labelOf(c.l), u = urlOf(c.url); if (l.bad || u.bad) return { bad: l.bad || u.bad };
    const same = q.extra.find(x => x && s(x.url) === u.url); if (same) return { bad: 'That link is already here: ' + s(same.l) };
    if (q.extra.length >= 40) return { bad: 'There are 40 added links already. Hide or change one first.' };
    const id = 'l' + Date.parse(at).toString(36) + Math.random().toString(36).slice(2, 5);
    q.extra.push({ k: id, l: l.l, url: u.url, g: GROUPS[s(c.g)] ? s(c.g) : 'x' }); q.at = at; return { q: q, k: id };
  }
  if (c.do === 'order') { const L = arr(c.keys).map(s).filter(x => KEY.test(x)).slice(0, 120); q.order = L.filter((x, i) => L.indexOf(x) === i); q.at = at; return { q: q }; }
  if (!KEY.test(k)) return { bad: 'Which link?' };
  if (c.do === 'name') { const l = labelOf(c.l); if (l.bad) return l; if (mine >= 0) q.extra[mine].l = l.l; else q.names[k] = l.l; }
  else if (c.do === 'url') { const u = urlOf(c.url); if (u.bad) return u; if (mine >= 0) q.extra[mine].url = u.url; else q.urls[k] = u.url; }
  else if (c.do === 'hide') { if (c.on) q.hide[k] = 1; else delete q.hide[k]; }
  else if (c.do === 'star') { if (c.on) q.star[k] = at; else delete q.star[k]; }
  else return { bad: 'Unknown change.' };
  q.at = at; return { q: q };
}
async function op(M, body, who){
  if (!body.change) { const q = obj(obj(M._cfg(await M.readDoc())).quickLinks); return { status: 200, out: { ok: true, links: q } }; }
  let r = null;
  const w = await M.update(function(d){ d.cfg = obj(d.cfg); const m = obj(d.cfg.main); r = change(m.quickLinks, body.change);
    if (r.bad) return []; d.cfg.main = Object.assign({ id: 'main' }, m, { quickLinks: r.q, at: new Date(Math.max(Date.now(), (Date.parse(s(m.at)) || 0) + 1)).toISOString(), by: s(who.name || who.email) }); return [['cfg', 'main']]; });
  if (r && r.bad) return { status: 400, out: { ok: false, error: r.bad } };
  if (!w || !w.ok) return { status: 503, out: { ok: false, error: 'Not saved. Try again.' } };
  return { status: 200, out: { ok: true, links: r.q, k: r.k || '' } };
}
module.exports = { op: op, change: change, urlOf: urlOf, labelOf: labelOf };
