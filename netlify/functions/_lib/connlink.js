/* netlify/functions/_lib/connlink.js — patch MKTCONNECT: "Continue with Facebook" and the Google Business Profile, one press each.
   Facebook: an admin presses Connect → Facebook's own sign-in (signed state, 15 minutes) → the code is changed on the server into a long key →
   the Page's own key is sealed (_lib/mktkeys.js, the same place as the pasted key). One Page: done. Several: the admin picks one; the keys wait
   sealed on the server for 15 minutes. Instagram comes with the Page. Nothing is posted here and no key ever goes to the browser or a log.
   Rules checked in Facebook's docs on 12/26: dialog/oauth → GET oauth/access_token → fb_exchange_token; Page keys from a long user key do not end. */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
const VER = process.env.META_LOGIN_VERSION || 'v24.0', FB = 'https://graph.facebook.com/' + VER;
const FB_SCOPE = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish'];
const FB_NUM = ['read_insights', 'instagram_manage_insights'];   /* patch BESTTIME: to read the views of our posts. Asked for only from "Best times to post": an app that does not have them yet would refuse the whole sign-in */
const PICK = 'gc_conn_pick', HOLD = 15 * 60e3;
const _D = { fetch: function(u, o){ return fetch(u, o); }, now: function(){ return Date.now(); }, keys: function(){ return require('./mktkeys.js'); }, x2: function(){ return require('./mkt2.js'); }, fb: function(){ return require('./fblink.js'); },
  kvGet: function(k){ return require('../bid-inbox.js')._lib.kvGet(k); }, kvPut: function(k, f){ return require('../bid-inbox.js')._lib.kvCas(k, f); } };
function site(){ return s(process.env.URL || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function fbBack(){ return site() + '/.netlify/functions/mkt-connect'; }
async function env(k){ await _D.keys().loadEnv(); return s(process.env[k]); }
async function fbCan(){ return !!(await env('META_APP_ID') && await env('META_APP_SECRET')); }

/* sealed things that wait for a choice: { fb: { sealed, exp }, biz: { sealed, exp } } */
async function hold(k, o, ms){ const row = { sealed: _D.keys()._seal(JSON.stringify(o)), exp: _D.now() + ms }; const r = await _D.kvPut(PICK, function(v){ v = v && typeof v === 'object' ? Object.assign({}, v) : {}; v[k] = row; return v; }); return !!(r && r.ok !== false); }
async function held(k){ let v = null; try { v = await _D.kvGet(PICK); } catch (e) {} const r = v && v[k]; if (!r || +r.exp < _D.now()) return null; try { return JSON.parse(_D.keys()._unseal(r.sealed) || 'null'); } catch (e) { return null; } }
async function drop(k){ try { await _D.kvPut(PICK, function(v){ v = v && typeof v === 'object' ? Object.assign({}, v) : {}; delete v[k]; return v; }); } catch (e) {} }

/* ── Facebook ── */
async function fbStart(email, numbers){
  if (!(await fbCan())) return { ok: false, error: 'The one-time Facebook setup is not done yet. It is under First time only.' };
  const p = { client_id: await env('META_APP_ID'), redirect_uri: fbBack(), state: _D.x2().makeState('fb-connect', email), response_type: 'code' }, cfg = s(process.env.META_LOGIN_CONFIG_ID);
  if (cfg) p.config_id = cfg; else p.scope = FB_SCOPE.concat(numbers === true ? FB_NUM : []).join(',');
  return { ok: true, url: 'https://www.facebook.com/' + VER + '/dialog/oauth?' + new URLSearchParams(p).toString() };
}
/* a GET, as Facebook documents it; the address carries the app secret, so it is never put in an error or a log */
async function fbKey(p){ try { const r = await _D.fetch(FB + '/oauth/access_token?' + new URLSearchParams(p).toString(), { method: 'GET', signal: AbortSignal.timeout(9000) }); const j = await r.json(); return r.ok && j && s(j.access_token) ? s(j.access_token) : ''; } catch (e) { return ''; } }
/* comes back from Facebook → a short word for the page (never Facebook's own text) */
async function fbCallback(q, isAdmin){
  const st = _D.x2().readState(q.state); if (!st || st.p !== 'fb-connect' || !s(st.e)) return 'fb-old';
  if (q.error || q.error_code) return s(q.error_reason) === 'user_denied' || s(q.error) === 'access_denied' ? 'fb-cancel' : 'fb-fail';
  if (!s(q.code)) return 'fb-fail';
  if (!(await isAdmin(st.e))) return 'fb-old';
  if (!(await fbCan())) return 'fb-fail';
  const id = await env('META_APP_ID'), sec = await env('META_APP_SECRET');
  const short = await fbKey({ client_id: id, redirect_uri: fbBack(), client_secret: sec, code: s(q.code) }); if (!short) return 'fb-fail';
  const long = await fbKey({ grant_type: 'fb_exchange_token', client_id: id, client_secret: sec, fb_exchange_token: short }); if (!long) return 'fb-fail';
  const L = await _D.fb().look(long); if (!L.ok) return 'fb-fail';
  if (!L.pages.length) return 'fb-nopage';
  if (L.scopes.length && L.scopes.indexOf('pages_manage_posts') < 0) return 'fb-perm';
  const igOk = !L.scopes.length || L.scopes.indexOf('instagram_content_publish') >= 0;
  const pages = L.pages.map(function(p){ return { id: p.id, name: p.name, token: p.token, ig: igOk ? p.ig : '', igName: igOk ? p.igName : '' }; });
  if (pages.length === 1) { const r = await _D.fb().savePage(pages[0], st.e, 'signin'); return !r.ok ? 'fb-fail' : pages[0].ig ? 'fb-ok' : 'fb-noig'; }
  return (await hold('fb', { by: low(st.e), pages: pages }, HOLD)) ? 'fb-pick' : 'fb-fail';
}
async function fbPick(id, email){
  const h = await held('fb'); if (!h) return { ok: false, error: 'That took too long. Press Connect again.' };
  const p = arr(h.pages).filter(function(x){ return x.id === s(id); })[0]; if (!p) return { ok: false, error: 'That Page is not on the list.' };
  const r = await _D.fb().savePage(p, email, 'signin'); if (r.ok) await drop('fb'); return r;
}

/* ── Google Business Profile (any Google account that manages it; an admin starts it) ── */
async function gget(url, tok){ try { const r = await _D.fetch(url, { headers: { Authorization: 'Bearer ' + tok }, signal: AbortSignal.timeout(9000) }); const j = await r.json().catch(function(){ return {}; }); return { ok: r.ok, status: r.status, j: j || {} }; } catch (e) { return { ok: false, status: 0, j: {} }; } }
async function places(tok){
  const a = await gget('https://mybusinessaccountmanagement.googleapis.com/v1/accounts?pageSize=20', tok);
  if (!a.ok) return { wait: a.status === 403 || a.status === 429, fail: true };
  const out = []; for (const x of arr(a.j.accounts).slice(0, 10)) {
    const l = await gget('https://mybusinessbusinessinformation.googleapis.com/v1/' + s(x.name) + '/locations?readMask=name,title&pageSize=100', tok);
    if (!l.ok) return { wait: l.status === 403 || l.status === 429, fail: true };
    arr(l.j.locations).forEach(function(y){ out.push({ id: s(x.name).replace(/^accounts\//, '') + '/' + s(y.name).replace(/^locations\//, ''), name: s(y.title) || s(y.name) }); });
  }
  return { list: out };
}
async function bizSave(p, refresh, email){ const i = p.id.split('/'); const r = await _D.keys().save('gbp', { accountId: i[0], locationId: i[1], refresh: refresh }, email, { name: p.name, via: 'signin' }); if (r.ok) { await _D.keys().loadEnv(true); await drop('biz'); try { require('./social.js')._reset(); } catch (e) {} } return r; }
async function bizFinish(tok, refresh, email){
  if (!s(refresh)) return 'biz-fail';
  const L = await places(tok);
  if (L.wait) return (await hold('biz', { by: low(email), refresh: refresh, wait: true }, 90 * 864e5)) ? 'biz-wait' : 'biz-fail';   /* Google lets a new app in only after it approved it: the sign-in waits sealed */
  if (L.fail) return 'biz-fail';
  if (!L.list.length) return 'biz-none';
  if (L.list.length === 1) return (await bizSave(L.list[0], refresh, email)).ok ? 'biz-ok' : 'biz-fail';
  return (await hold('biz', { by: low(email), refresh: refresh, list: L.list }, HOLD)) ? 'biz-pick' : 'biz-fail';
}
async function bizPick(id, email){ const h = await held('biz'); if (!h || !arr(h.list).length) return { ok: false, error: 'That took too long. Press Connect again.' }; const p = h.list.filter(function(x){ return x.id === s(id); })[0]; return p ? bizSave(p, h.refresh, email) : { ok: false, error: 'That one is not on the list.' }; }
/* "Check again" while Google still had to approve */
async function bizCheck(email){
  const h = await held('biz'); if (!h || !h.wait) return { ok: false, error: 'Press Connect again.' };
  let j = {}; try { const r = await _D.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: await env('GOOGLE_CLIENT_ID'), client_secret: await env('GOOGLE_CLIENT_SECRET'), refresh_token: h.refresh, grant_type: 'refresh_token' }).toString(), signal: AbortSignal.timeout(9000) }); j = await r.json(); } catch (e) {}
  if (!s(j.access_token)) { if (j.error === 'invalid_grant') await drop('biz'); return { ok: false, error: j.error === 'invalid_grant' ? 'The sign-in ended. Press Connect again.' : 'Google did not answer. Try again in a minute.' }; }
  return { ok: true, note: await bizFinish(j.access_token, h.refresh, email) };
}
/* names and ids only (admins) */
async function waiting(){ const f = await held('fb'), b = await held('biz'); return { fb: f ? arr(f.pages).map(function(p){ return { id: p.id, name: p.name }; }) : null, biz: b && b.list ? b.list : null, bizWait: !!(b && b.wait) }; }
module.exports = { fbCan: fbCan, fbStart: fbStart, fbCallback: fbCallback, fbPick: fbPick, fbBack: fbBack, bizFinish: bizFinish, bizPick: bizPick, bizCheck: bizCheck, waiting: waiting, site: site, FB_SCOPE: FB_SCOPE, _D: _D };
