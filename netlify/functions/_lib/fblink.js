/* ── patch FBLINK (owner 12/23: "let's link Facebook, IG and all this now so it can auto post for us") ──
   ONE key pasted in Marketing → Platform connections. This file asks Facebook which Page and which Instagram account that key opens,
   checks it may post and does not run out, and keeps the Page's own key sealed (_lib/mktkeys.js). Nothing is posted here, and a key
   never goes back to the browser, into a log or into an error line. */
'use strict';
const GRAPH = 'https://graph.facebook.com/' + (process.env.META_GRAPH_VERSION || 'v21.0');
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const _D = { fetch: function(u, o){ return fetch(u, o); }, keys: function(){ return require('./mktkeys.js'); }, now: function(){ return Date.now(); } };
const NEED_FB = ['pages_manage_posts', 'pages_read_engagement'], NEED_IG = ['instagram_basic', 'instagram_content_publish'];

async function get(path, tok){
  try {
    const r = await _D.fetch(GRAPH + path, { method: 'GET', headers: { Authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(9000) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    return { ok: r.ok && !(j && j.error), j: j || {}, err: s(j && j.error && j.error.message).split(tok).join('…').slice(0, 200), code: j && j.error && j.error.code };
  } catch (e) { return { ok: false, j: {}, err: 'Facebook did not answer. Try again in a minute.', code: 0 }; }
}
const IGF = 'instagram_business_account{id,username}';
function pageOf(p, tok){ const ig = p.instagram_business_account || {}; return { id: s(p.id), name: s(p.name), token: s(p.access_token) || tok, ig: s(ig.id), igName: s(ig.username) }; }

/* what the key opens: { ok, pages:[{id,name,token,ig,igName}], scopes, expiresAt } */
async function look(tok){
  const a = await get('/me/accounts?limit=100&fields=' + encodeURIComponent('id,name,access_token,' + IGF), tok);
  let pages = a.ok ? arr(a.j.data).filter(function(p){ return p && s(p.id) && s(p.access_token); }).map(function(p){ return pageOf(p, ''); }) : [];
  if (!pages.length) {   /* the Page's own key was pasted: it opens just that Page */
    const me = await get('/me?fields=' + encodeURIComponent('id,name,category,' + IGF), tok);
    if (me.ok && s(me.j.category)) pages = [pageOf(me.j, tok)];
    else if (!a.ok && !me.ok) return { ok: false, error: a.code === 190 ? 'Facebook says this key is not valid. Make a new one and paste the whole thing.' : (a.err || me.err || 'Facebook did not accept the key.') };
  }
  const d = await get('/debug_token?input_token=' + encodeURIComponent(tok), tok), x = (d.ok && d.j.data) || {};
  let scopes = arr(x.scopes);
  if (!scopes.length) { const p = await get('/me/permissions', tok); if (p.ok) scopes = arr(p.j.data).filter(function(y){ return y.status === 'granted'; }).map(function(y){ return s(y.permission); }); }
  return { ok: true, pages: pages, scopes: scopes, expiresAt: +x.expires_at > 0 ? new Date(+x.expires_at * 1000).toISOString() : '' };
}

/* the Page's own key, sealed; its name and the Instagram name are kept next to it for the Connect page (patch MKTCONNECT) */
async function savePage(P, by, via){
  const r = await _D.keys().save('meta', { pageId: P.id, pageToken: P.token, igUserId: P.ig || '' }, by, { name: s(P.name).slice(0, 100), ig: P.ig ? s(P.igName).slice(0, 60) : '', via: via });
  if (r.ok) await _D.keys().loadEnv(true);
  return r.ok ? { ok: true, page: s(P.name), instagram: P.ig ? (s(P.igName) || 'connected') : '' } : r;
}
/* o: { token, pageId } → { ok, page, instagram, missing, warn } | { ok:false, pick:[{id,name}] } | { ok:false, error } */
async function link(o, by){
  const tok = s(o && o.token).replace(/\s+/g, '');
  if (tok.length < 40) return { ok: false, error: 'Paste the whole key from Facebook. It is long and usually starts with EAA.' };
  const L = await look(tok);
  if (!L.ok) return L;
  if (!L.pages.length) return { ok: false, error: 'The key works, but it opens no Facebook Page. On Facebook: Settings → System users → Add assets → Pages → pick the GrayCo Page → turn on Full control. Then make the key again.' };
  let P = null; const want = s(o.pageId);
  if (want) P = L.pages.filter(function(p){ return p.id === want; })[0] || null;
  else if (L.pages.length === 1) P = L.pages[0];
  if (!P) return { ok: false, pick: L.pages.map(function(p){ return { id: p.id, name: p.name }; }), error: 'Which Page is ours?' };
  const lacks = function(n){ return L.scopes.length > 0 && L.scopes.indexOf(n) < 0; };
  const missFb = NEED_FB.filter(lacks); if (missFb.length) return { ok: false, error: 'The key may not post yet. Make it again on Facebook and also tick: ' + missFb.join(', ') + '.' };
  const missIg = NEED_IG.filter(lacks), ig = P.ig && !missIg.length ? P.ig : '';
  const left = L.expiresAt ? (Date.parse(L.expiresAt) - _D.now()) / 864e5 : null;
  if (left != null && left < 2) return { ok: false, error: 'This key runs out within hours. Make it from Settings → System users and choose “Never” for when it ends.' };
  const r = await savePage(Object.assign({}, P, { ig: ig }), by, 'key');
  if (!r.ok) return r;
  const warn = [];
  if (!P.ig) warn.push('Instagram is not linked to this Page yet. In the Instagram app switch to a Business account and link it to the Page, then paste the key here again.');
  else if (missIg.length) warn.push('Instagram is linked, but the key may not post there. Make the key again and also tick: ' + missIg.join(', ') + '.');
  if (left != null) warn.push('This key stops working on ' + L.expiresAt.slice(0, 10) + '. A System user key set to “Never” does not.');
  return { ok: true, page: P.name, instagram: ig ? (P.igName || 'connected') : '', warn: warn };
}
module.exports = { link: link, look: look, savePage: savePage, _D: _D };
