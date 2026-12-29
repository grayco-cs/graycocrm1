<script id="gc-patch-mktlink">
/* __GC_PATCH_MKTLINK__ (patch MKTCONNECT, part B; owner 12/25: "Make sure I can connect my Facebook Gmail YouTube etc very easily in my CRM").
   Marketing → Connect: one row per service, green "Connected as …" or one button. Everybody's own Google card: _gcGoogle.open().
   The keys stay on the server; the page learns only yes / no and a name. Copy: tools/mktconn_connect.js. Console: _gcGoogle.state()
   patch LSAGOOGLE: the row "Google LSA phone numbers" (the CRM reads our Google Ads calls: the caller's number and the recording link). */
(function(){
'use strict';
if (window.__GC_PATCH_MKTLINK__) return; window.__GC_PATCH_MKTLINK__ = true;
var W = window, D = document, nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout.bind(W), X = null, tries = 0;
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function post(name, b){ return W.fetch('/.netlify/functions/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'The server did not answer. Try again.' }; }); }, function(){ return { ok: false, error: 'No connection. Try again.' }; }); }
/* the way back from Google / Facebook: a short word → our own words (nothing from the address is shown) */
var WORDS = {
  'fb-ok': [1, 'Facebook and Instagram are connected.'], 'fb-noig': [1, 'Facebook is connected. No Instagram business account is linked to that Page yet.'], 'fb-pick': [1, 'Almost done. Pick our Page below.'], 'fb-cancel': [0, 'Facebook was not connected. You pressed Cancel there.'],
  'fb-old': [0, 'That took too long. Press Connect again.'], 'fb-perm': [0, 'Facebook did not get the OK to post. Press Connect again and leave every switch on.'], 'fb-nopage': [0, 'Facebook showed us no Page. Press Connect again and tick our Page there. You must be an admin of the Page.'], 'fb-fail': [0, 'Facebook did not finish. Try again. If it keeps failing, check the App ID and secret under First time only.'],
  'google-ok': [1, 'Google is connected.'], 'google-cancel': [0, 'Google was not connected. You pressed Cancel there.'], 'google-less': [0, 'A box was left empty at Google. Press Connect again and tick every box.'], 'google-other': [0, 'That was a different Google account. Pick the one with your CRM e-mail.'], 'google-old': [0, 'That took too long. Press Connect again.'], 'google-fail': [0, 'Google did not finish. Try again.'],
  'ads-ok': [1, 'Google LSA is connected.'], 'ads-cancel': [0, 'Google LSA was not connected. You pressed Cancel there.'], 'ads-less': [0, 'The Google Ads box was left empty. Press Connect again and tick it.'], 'ads-old': [0, 'That took too long. Press Connect again.'], 'ads-fail': [0, 'Google did not finish. Try again.'],
  'biz-ok': [1, 'Google Business Profile is connected.'], 'biz-pick': [1, 'Almost done. Pick our business below.'], 'biz-wait': [0, 'Signed in. Google still has to approve our request. Press Check again in a few days.'], 'biz-none': [0, 'That Google account has no business on it. Press Connect and pick the account that manages our business.'], 'biz-fail': [0, 'Google did not finish. Try again.'] };
var back = ''; try { var hm = /^#gc-connect=([a-z-]{4,20})$/.exec(W.location.hash || ''); if (hm && WORDS[hm[1]]) { back = hm[1]; W.history.replaceState(null, '', W.location.pathname + W.location.search); W.sessionStorage.setItem('gc_mkl_back', back + ' ' + Date.now()); }
  else { hm = s(W.sessionStorage.getItem('gc_mkl_back')).split(' '); if (WORDS[hm[0]] && Date.now() - hm[1] < 180000) back = hm[0]; } } catch (e) {}   /* the CRM loaded itself once more (its own update) right after Google: still go back to where he started */

/* ── everybody's own Google ── */
var G = { d: null, busy: false, at: 0, msg: back && /^google/.test(back) ? back : '', err: '', off: false, need: null, sheet: null, going: false };
function gLoad(force){ if (G.busy || (!force && G.d && Date.now() - G.at < 60000)) return Promise.resolve(G.d); G.busy = true; return post('gcal-oauth?op=status').then(function(j){ G.busy = false; G.at = Date.now(); if (j && j.ok) { G.d = j; G.err = ''; } else G.err = s(j && j.error) || 'Try again.'; paint(); return G.d; }); }
function gWant(){ return (G.need || (G.d && G.d.want) || []).slice(); }   /* a button of one part (Google Docs, the away reply) asks for that part only */
function gDone(){ return !!(G.d && G.d.connected && gWant().every(function(k){ return G.d[k]; })); }
function gGo(want, from){ if (G.going) return Promise.resolve(''); want = want || gWant(); G.going = true; G.err = ''; try { if (from) W.sessionStorage.setItem('gc_google_from', from + (from === 'own' && G.need ? ' ' + G.need.join(' ') : '')); else W.sessionStorage.removeItem('gc_google_from'); } catch (e) {} paint(); return post('gcal-oauth?op=start', { want: want }).then(function(j){ if (j && j.ok && /^https:\/\/accounts\.google\.com\//.test(s(j.url))) { W.location.href = j.url; return ''; } G.going = false; G.err = j && j.notConfigured ? 'An admin has to do the one-time Google setup first (Marketing, Connect).' : s(j && j.error) || 'Try again.'; paint(); return G.err; }); }
var NAMES = { mail: 'your e-mail', youtube: 'YouTube', drive: 'Google Docs', away: 'your away reply' };
function names(){ return gWant().map(function(k){ return NAMES[k]; }).join(', ').replace(/, ([^,]*)$/, ' and $1'); }
function gBody(admin){
  if (!G.d) return G.err ? bad(G.err) + btn('g-again', 'Try again', 1) : '<p class="gmt-muted">Looking…</p>';
  var h = '';
  if (!gWant().length) return '<p>Your CRM sign-in is not a GrayCo mailbox. A personal mailbox is never read here.</p>';
  if (gDone()) h += '<div class="mkl-ok">✓ Connected as ' + esc(G.d.as) + '</div>';
  else if (!G.d.can) h += '<p>' + (admin ? 'Do the one-time Google setup below first.' : 'An admin has to do the one-time Google setup first (Marketing, Connect).') + '</p>';
  else h += (G.d.lost ? '<p>The sign-in ended. Connect again.</p>' : G.d.connected ? '<p>Connected as ' + esc(G.d.as) + '. One more OK is needed for ' + esc(names()) + '.</p>' : '') + btn('g-go', G.going ? 'Opening Google…' : 'Connect Google', 0, G.going);
  return h + (G.err ? bad(G.err) : '');
}
function gOff(b){ if (!G.off) { G.off = true; paint(); return; } G.off = false; b.disabled = true; post('gcal-oauth?op=off').then(function(j){ G.err = j && j.ok ? '' : 'Not disconnected. Try again.'; G.msg = ''; gLoad(true); }); }
function btn(a, l, o, dis, more){ return '<button type="button" class="gmt-btn' + (o ? ' o' : '') + '" data-mkl="' + a + '"' + (dis ? ' disabled' : '') + (more || '') + '>' + esc(l) + '</button>'; }
function bad(t){ return '<p role="alert" style="color:#b42318">' + esc(t) + '</p>'; }
function word(k){ var w = WORDS[k]; return w ? '<div class="mkl-note' + (w[0] ? '' : ' no') + '" role="status">' + esc(w[1]) + '</div>' : ''; }

/* ── the sheet anybody can open ── */
function open(o){ G.sheet = o && o.need ? o.need.filter(function(k){ return NAMES[k]; }) : null; G.off = false; close(); css(); var v = D.createElement('div'); v.id = 'gc-mkl-sheet'; v.setAttribute('data-gc-keep', '1'); v.setAttribute('data-gc-linked', '1'); v.innerHTML = '<div class="mkl-p mkc gmt-card" role="dialog" aria-modal="true" aria-label="Connect Google"></div>'; v.addEventListener('click', function(e){ if (e.target === v) close(); }); D.body.appendChild(v); paint(); gLoad(true); }
function close(){ var v = D.getElementById('gc-mkl-sheet'); if (v) v.remove(); }
function sheet(){ var p = D.querySelector('#gc-mkl-sheet .mkl-p'); if (!p) return; var on = G.d && G.d.connected; G.need = G.sheet; p.innerHTML = '<div class="mkl-h"><h2>Google</h2>' + btn('close', 'Close', 1) + '</div>' + (G.d && !gWant().length ? '' : '<p>Connect ' + esc(G.d ? names() : 'your Google') + ' to the CRM.' + (gWant().indexOf('mail') >= 0 ? ' Only you see your mail here.' : '') + '</p>') + word(G.msg) + gBody(false) + (on && G.d.mail && W._gcMyEmail && W._gcMyEmail.can() ? '<p>' + btn('mail', 'Open my e-mail') + '</p>' : '') + (on ? '<p>' + btn('g-off', G.off ? 'Press again to disconnect' : 'Disconnect', 1) + '</p>' : ''); G.need = null; }
function paint(){ sheet(); if (X && X.UI.sec === 'connect' && X.UI.root && X.UI.root.isConnected && !typing()) X.draw(); }
function typing(){ var a = D.activeElement; return !!(a && a.closest && a.closest('[data-mkl-form]') && s(a.value)); }
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && D.getElementById('gc-mkl-sheet')) close(); });
function css(){ if (D.getElementById('gc-mkl-css')) return; var c = D.createElement('style'); c.id = 'gc-mkl-css';
  c.textContent = '#gc-mkl-sheet{position:fixed;inset:0;z-index:2147483500;background:rgba(17,24,39,.45);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1f2937}#gc-mkl-sheet .mkl-p{background:#fff;border-radius:14px;padding:16px;width:460px;max-width:100%;max-height:88vh;overflow:auto;box-sizing:border-box}#gc-mkl-sheet h2{font-size:17px;margin:0}#gc-mkl-sheet p{font-size:15px;line-height:1.45;margin:8px 0}' +
    '#gc-mkl-sheet .gmt-btn{background:#15803d;color:#fff;border:1px solid transparent;border-radius:8px;min-height:44px;padding:9px 14px;font:700 14px Inter,Arial,sans-serif;cursor:pointer}#gc-mkl-sheet .gmt-btn.o{background:#fff;color:#1f2937;border-color:#cbd5e1}.mkl-h{display:flex;justify-content:space-between;align-items:center;gap:10px}' +
    '.mkl-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 0;border-top:1px solid #e5e7eb}.mkl-row:first-of-type{border-top:0}.mkl-row>b{font-size:16px;flex:1 1 180px;min-width:0}.mkl-row>div{flex:0 1 auto;text-align:right;min-width:0;max-width:62%}.mkl-row p{margin:0 0 6px}.mkl-ok{color:#166534;font-weight:800;overflow-wrap:anywhere}.mkl-note{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:10px;padding:10px 12px;font-size:15px;margin:0 0 12px}.mkl-note.no{background:#fff7ed;border-color:#fed7aa;color:#9a3412}' +
    '.mkl-f>summary{cursor:pointer;font-weight:800;font-size:15px;min-height:44px;display:flex;align-items:center}.mkl-f>summary:before{content:"▸";margin-right:8px}.mkl-f[open]>summary:before{content:"▾"}.mkl-f .mkl-f{border-top:1px solid #e5e7eb}.mkl-f ol{margin:4px 0 10px;padding-left:22px;font-size:14px;line-height:1.6}.mkl-f li{margin:0 0 8px}.mkl-f a,.mkl-row p a{color:#166534;font-weight:800}.mkl-cp{display:flex;gap:8px;margin-top:4px}.mkl-cp input,.mkl-in input{flex:1;min-width:0;width:100%}.mkl-in{display:grid;gap:8px;max-width:560px;margin-bottom:12px}' +
    '@media(max-width:700px){.mkl-row{flex-wrap:wrap}.mkl-row>div{text-align:left;flex:1 1 100%;max-width:100%}.mkl-row p{line-height:1.5}.mkl-row>div .gmt-btn{width:100%}.mkl-row>div .gmt-btn+.gmt-btn{margin-top:8px}}';
  D.head.appendChild(c); }
W._gcGoogle = { open: open, close: close, load: gLoad, state: function(){ return G.d; }, go: gGo, word: function(){ var m = G.msg; return m && WORDS[m] ? { ok: !!WORDS[m][0], t: WORDS[m][1] } : null; } };
W._gcConnectGoogleCal = function(k){ open({ need: [k === 'away' ? 'away' : 'drive'] }); };   /* the old buttons (Settings, Google Docs): the same card, no pop-up boxes */

/* ── Marketing → Connect ── */
var C = { d: null, at: 0, busy: false, err: '', msg: back && !/^google/.test(back) ? back : '', open: {}, bad: {}, saved: {}, off: '', going: '', vals: {} };
function load(force){ if (C.busy || (!force && C.d && Date.now() - C.at < 60000)) return; C.busy = true; post('mkt-connect', { op: 'status' }).then(function(j){ C.busy = false; C.at = Date.now(); if (j && j.ok) { C.d = j; C.err = ''; } else C.err = s(j && j.error) || 'Try again.'; paint(); }); }
function row(name, inner, id){ return '<div class="mkl-row" data-mkl-row="' + id + '"><b>' + esc(name) + '</b><div>' + inner + '</div></div>'; }
function okLine(t){ return '<div class="mkl-ok">✓ Connected' + (t ? ' as ' + esc(t) : '') + '</div>'; }
/* patch LSAGOOGLE: one line when it works, else the ONE step still missing */
var L_API = 'https://console.cloud.google.com/flows/enableapi?apiid=googleads.googleapis.com', L_ACC = 'https://console.cloud.google.com/google/ads-apis/overview';
function when(v){ var t = Date.parse(v); if (!isFinite(t)) return ''; try { return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function lsaCheck(){ if (C.lsa) return; C.lsa = true; C.lsaTried = true; paint(); post('mkt-connect', { op: 'lsa_check' }).then(function(j){ C.lsa = false; if (j && j.ok && j.lsa && C.d) { C.d.rows.lsa = j.lsa; if (C.msg === 'ads-ok') C.msg = ''; } paint(); }); }
function lsaRow(r, adm){
  if (C.lsa) return '<p class="gmt-muted" role="status">Reading Google…</p>';
  var st = r.step, go = btn('go', C.going === 'lsa' ? 'Opening…' : 'Connect', 0, !!C.going, ' data-id="lsa"'), again = btn('lsa-check', 'Check again', 1), n = +r.filled || 0;
  if (r.on && !st && r.done) return '<div class="mkl-ok" data-mkl-lsa>✓ Linked: ' + (r.lastCallAt ? 'last call read ' + esc(when(r.lastCallAt)) : 'no calls in the last 30 days') + ', ' + (n === 1 ? '1 number' : n + ' numbers') + ' filled in</div>';
  if (st === 'setup') return need('lsa', adm);
  if (!adm) return '<p>' + (r.on ? 'An admin has to finish it.' : 'An admin connects it.') + '</p>';
  if (st === 'connect') return go;
  if (st === 'signin') return '<p>The sign-in ended. Connect again.</p>' + go;
  if (st === 'account') return '<p>That Google sign-in is not on our Local Services account. Connect again and pick the one that is.</p>' + go;
  if (st === 'api_off') return '<p>One step left: ' + link(L_API, 'turn on the Google Ads API') + '. Pick our project at the top and press Enable. Google needs a few minutes.</p>' + again;
  if (st === 'access') return '<p>One step left: ' + link(L_ACC, 'open this Google page') + '. Press “Upgrade access level”, choose Explorer, press “Apply for access”.</p>' + again;
  return '<p>Google did not answer yet. The CRM tries again every 10 minutes.</p>' + again;
}
function lsaSteps(r, B){
  var li = [];
  if (!r.can) li.push(link('https://console.cloud.google.com/projectcreate', 'Make a project') + ' Sign in with the GrayCo Google admin account. Name it GrayCo CRM.', link('https://console.cloud.google.com/auth/overview', 'Name the app') + ' Name it GrayCo CRM and choose <b>Internal</b>.',
    link('https://console.cloud.google.com/auth/clients/create', 'Make the sign-in') + ' Choose Web application. Paste this in “Authorized redirect URIs” and press Create:' + addr(B.google), 'Google shows a Client ID and a Client secret (the secret only this once). Paste both here:' + form('lsa', 'Client ID', 'Client secret'));
  li.push(link(L_API, 'Turn on the Google Ads API') + ' Pick ' + (r.can ? 'the project the CRM’s Google sign-in is in' : 'the same project') + ' at the top, press Enable.');
  li.push(link(L_ACC, 'Ask Google for access') + ' Same project. Open “Upgrade access level”, choose Explorer, press “Apply for access”.');
  li.push('Press Connect at “Google LSA phone numbers” above. Pick the Google account that opens our Local Services ads and press Allow. The CRM finds the account number by itself.');
  return '<ol>' + li.map(function(x){ return '<li>' + x + '</li>'; }).join('') + '</ol>' + (r.can ? '<p>If Google says the address does not match, paste this one in “Authorized redirect URIs” of our sign-in:</p>' + addr(B.google) : '') +
    '<p class="gmt-muted">Are the ads under a Google account that is not a GrayCo one? Then add the GrayCo one there first: Google Ads, Admin, Access and security. “Read only” is enough.</p>';
}
function need(app, adm){ return adm ? '<p>First do the one-time setup.</p>' + btn('need', 'Set up', 1, false, ' data-app="' + app + '"') : '<p>An admin has to do the one-time setup first.</p>'; }
function picks(l, a){ return '<p>Which one is ours?</p>' + l.map(function(p){ return btn(a, p.name, 1, !!C.going, ' data-id="' + esc(p.id) + '"'); }).join(' '); }
function comp(r, id, app, adm){
  if (r.pick && r.pick.length && adm) return picks(r.pick, id === 'facebook' ? 'fb-pick' : 'biz-pick');
  if (r.on) return okLine(id === 'facebook' ? [r.name || (r.igName ? '' : 'our Page'), r.igName ? '@' + r.igName : ''].filter(Boolean).join(' and ') + (r.ig ? '' : ' (no Instagram yet)') : r.name);
  if (r.wait) return '<p>Google still has to approve our request.</p>' + (adm ? btn('biz-check', C.going === 'biz-check' ? 'Checking…' : 'Check again', 1, !!C.going) : '');
  if (!r.can) return need(app, adm);
  if (!adm) return '<p>An admin connects it.</p>';
  return (r.late ? '<p>The sign-in ended.</p>' : '') + btn('go', C.going === id ? 'Opening…' : 'Connect', 0, !!C.going, ' data-id="' + id + '"');
}
function link(u, t){ return '<a href="' + u + '" target="_blank" rel="noopener">' + t + ' ↗</a>'; }
function addr(v){ return '<div class="mkl-cp"><input readonly value="' + esc(v) + '" aria-label="Address to paste"><button type="button" class="gmt-btn o" data-mkl="copy" data-v="' + esc(v) + '">Copy</button></div>'; }
function form(app, l1, l2){ var v = C.vals[app] || {}; return '<form class="mkl-in" data-mkl-form="' + app + '" autocomplete="off"><input name="id" value="' + esc(v.id) + '" placeholder="' + l1 + '" aria-label="' + l1 + '" autocomplete="off" autocapitalize="off" spellcheck="false"><input name="secret" type="password" placeholder="' + l2 + '" aria-label="' + l2 + '" autocomplete="new-password"><div><button type="submit" class="gmt-btn"' + (C.going === 'setup-' + app ? ' disabled' : '') + '>' + (C.going === 'setup-' + app ? 'Saving…' : 'Save') + '</button></div>' + (C.bad[app] ? bad(C.bad[app]) : '') + (C.saved[app] ? '<div class="mkl-ok" role="status">✓ Saved. Now press Connect above.</div>' : '') + '</form>'; }
function fold(id, t, on, inner){ return '<details class="mkl-f" data-mkl-fold="' + id + '"' + (C.open[id] ? ' open' : '') + '><summary>' + esc(t) + (on ? ' <span class="mkl-ok">&nbsp;✓ done</span>' : '') + '</summary>' + inner + '</details>'; }
function first(){
  var R = C.d.rows, B = C.d.back || {}, h = '<p class="gmt-muted">Somebody does this once, at a computer. Paste the keys only here, never in a text or a chat.</p>';
  h += fold('facebook', 'Facebook and Instagram', R.facebook.can, '<ol><li>' + link('https://developers.facebook.com/apps/creation/', 'Make the app') + ' Name it GrayCo Posts. Tick “Manage everything on your Page” and “Manage messaging & content on Instagram”. Choose GrayCo as the business.</li><li>In the app open Facebook Login, Settings. Paste this in “Valid OAuth Redirect URIs” and save:' + addr(B.facebook) + '</li><li>Press Publish so the app is Live. Privacy page: crm.grayco-cs.com/privacy.html</li><li>Open App settings, Basic. Copy the App ID and the App secret here:</li></ol>' + form('facebook', 'App ID', 'App secret') +
    (SO().one && !R.facebook.on ? fold('onekey', 'Another way: paste one key', false, SO().one()) : ''));
  h += fold('google', 'Google (e-mail, YouTube, Business Profile)', R.business.can, '<ol><li>' + link('https://console.cloud.google.com/projectcreate', 'Make a project') + ' Sign in with the GrayCo Google admin account.</li><li>' + link('https://console.cloud.google.com/flows/enableapi?apiid=gmail.googleapis.com,youtube.googleapis.com,drive.googleapis.com', 'Turn on Gmail, YouTube and Drive') + '</li><li>' + link('https://console.cloud.google.com/auth/overview', 'Name the app') + ' Name it GrayCo CRM and choose <b>Internal</b>.</li><li>' + link('https://console.cloud.google.com/auth/clients/create', 'Make the sign-in') + ' Choose Web application. Paste this in “Authorized redirect URIs”:' + addr(B.google) + '</li><li>Copy the Client ID and the Client secret here:</li></ol>' + form('google', 'Client ID', 'Client secret') +
    '<p>For posting on Google Business Profile, Google has to say yes first: ' + link('https://support.google.com/business/contact/api_default', 'Ask Google') + '</p>');
  if (R.lsa) h += fold('lsa', 'Google LSA phone numbers', R.lsa.on && R.lsa.done && !R.lsa.step, lsaSteps(R.lsa, B));
  h += fold('tiktok', 'TikTok', R.tiktok.can, '<ol><li>' + link('https://developers.tiktok.com/apps/', 'Make the app') + ' Add Login Kit and Content Posting API.</li><li>Paste this as the Redirect URI:' + addr(B.tiktok) + '</li><li>Send it to TikTok for review. They answer in a few days or weeks.</li><li>Copy the Client key and the Client secret here:</li></ol>' + form('tiktok', 'Client key', 'Client secret'));
  h += fold('linkedin', 'LinkedIn', R.linkedin.can, '<ol><li>' + link('https://www.linkedin.com/developers/apps/new', 'Make the app') + ' Link it to the GrayCo company page.</li><li>Under Products ask for Share on LinkedIn, Sign In with LinkedIn, and Community Management API. LinkedIn reviews it.</li><li>Under Auth paste this Redirect URL:' + addr(B.linkedin) + '</li><li>Copy the Client ID and the Client secret here:</li></ol>' + form('linkedin', 'Client ID', 'Client secret'));
  if (SO().steps) h += fold('bl', 'BrightLocal (listings, optional)', false, SO().steps('bl'));
  return h;
}
function discs(){ var R = C.d.rows, L = []; if (R.facebook.on && !R.facebook.keepNetlify) L.push(['facebook', 'Facebook and Instagram']); if (R.business.on && !R.business.keepNetlify) L.push(['business', 'Google Business Profile']); if (R.lsa && R.lsa.on) L.push(['lsa', 'Google LSA phone numbers']); if (R.tiktok.on || R.tiktok.late) L.push(['tiktok', 'TikTok']); if (R.linkedin.on || R.linkedin.late) L.push(['linkedin', 'LinkedIn']); if (G.d && G.d.connected) L.push(['google', 'my Google']);
  return L.length ? fold('off', 'Disconnect', false, '<div class="mkc-row" style="margin-bottom:10px">' + L.map(function(x){ return btn('off', C.off === x[0] ? 'Press again: ' + x[1] : x[1], 1, false, ' data-id="' + x[0] + '"'); }).join('') + '</div>') : ''; }
function SO(){ return W._gcSocConn || {}; }
var oneMsg = '';
function view(){
  css(); if (SO().msg && SO().msg() !== oneMsg) { oneMsg = SO().msg(); load(true); } load(); gLoad(); var d = C.d, h = word(C.msg) + (G.msg && G.msg !== C.msg ? word(G.msg) : '') + '<div class="gmt-card mkc" data-mkl-page data-gc-linked="1"><h2 style="margin-top:0">Connect</h2>';
  if (!d) return h + (C.err ? bad(C.err) + btn('again', 'Try again', 1) : '<p class="gmt-muted">Looking…</p>') + '</div>';
  var adm = d.admin, R = d.rows, mm = X.role() === 'marketing';
  h += row('Facebook and Instagram', comp(R.facebook, 'facebook', 'facebook', adm), 'facebook');
  h += row(mm || (G.d && G.d.want.indexOf('youtube') >= 0 && G.d.want.indexOf('mail') < 0) ? 'Google: YouTube' : G.d && G.d.want.indexOf('youtube') >= 0 ? 'Google: my e-mail and YouTube' : 'Google: my e-mail', gBody(adm).replace('Do the one-time Google setup below first.</p>', 'First do the one-time setup.</p>' + btn('need', 'Set up', 1, false, ' data-app="google"')), 'google');
  if (R.lsa) { h += row('Google LSA phone numbers', lsaRow(R.lsa, adm), 'lsa'); if (adm && R.lsa.on && !R.lsa.done && !R.lsa.step && !C.lsaTried) nST(lsaCheck, 0); }   /* just connected: read Google now */
  h += row('Google Business Profile', comp(R.business, 'business', 'google', adm), 'business') + row('TikTok', comp(R.tiktok, 'tiktok', 'tiktok', adm), 'tiktok') + row('LinkedIn', comp(R.linkedin, 'linkedin', 'linkedin', adm), 'linkedin');
  if (C.err) h += bad(C.err);
  h += '</div>';
  if (adm) h += '<div class="gmt-card mkc" data-mkl-first>' + fold('first', 'First time only', false, first()) + discs() + '</div>'; else if (discs()) h += '<div class="gmt-card mkc">' + discs() + '</div>';
  return h;
}
var ACTS = {
  close: close, mail: function(){ close(); W._gcMyEmail.open(); }, 'g-go': function(b){ var own = !!b.closest('#gc-mkl-sheet'); G.need = own ? G.sheet : null; gGo(null, own ? 'own' : ''); }, 'g-again': function(){ G.err = ''; paint(); gLoad(true); }, 'g-off': gOff, again: function(){ C.err = ''; load(true); paint(); },
  need: function(b){ var a = b.getAttribute('data-app'); C.open.first = true; C.open[a] = true; X.draw(); nST(function(){ var e = D.querySelector('[data-mkl-fold="' + a + '"]'); if (e) e.scrollIntoView({ block: 'start' }); }, 40); },
  copy: function(b){ X.copyText(b.getAttribute('data-v')).then(function(ok){ b.textContent = ok ? 'Copied' : 'Copy it by hand'; }); },
  go: function(b){ var id = b.getAttribute('data-id'); if (id === 'business' || id === 'lsa') { C.going = id; C.msg = ''; paint(); G.err = ''; post('gcal-oauth?op=start', { want: [id === 'lsa' ? 'ads' : id] }).then(away); return; } C.going = id; paint(); post(id === 'facebook' ? 'mkt-connect' : 'soc', id === 'facebook' ? { op: 'fb_start' } : { op: 'connect', platform: id }).then(away); },
  'lsa-check': function(){ C.msg = ''; lsaCheck(); },
  'fb-pick': function(b){ pick('fb_pick', b, 'fb-ok'); }, 'biz-pick': function(b){ pick('biz_pick', b, 'biz-ok'); },
  'biz-check': function(){ C.going = 'biz-check'; paint(); post('mkt-connect', { op: 'biz_check' }).then(function(j){ C.going = ''; C.msg = j && j.ok && WORDS[j.note] ? j.note : ''; C.err = j && j.ok ? '' : s(j && j.error) || 'Try again.'; load(true); paint(); }); },
  off: function(b){ var id = b.getAttribute('data-id'); if (C.off !== id) { C.off = id; X.draw(); return; } C.off = ''; b.disabled = true; C.msg = ''; (id === 'google' ? post('gcal-oauth?op=off') : id === 'facebook' || id === 'business' || id === 'lsa' ? post('mkt-connect', { op: 'off', which: id }) : post('soc', { op: 'disconnect', platform: id })).then(function(j){ C.err = j && j.ok ? '' : 'Not disconnected. Try again.'; G.msg = ''; load(true); gLoad(true); paint(); }); }
};
function away(j){ if (j && j.ok && /^https:\/\/(www\.facebook\.com|accounts\.google\.com|www\.tiktok\.com|www\.linkedin\.com)\//.test(s(j.url))) { W.location.href = j.url; return; } C.going = ''; C.err = s(j && j.error) || 'Try again.'; paint(); }
function pick(op, b, w){ C.going = op; b.disabled = true; post('mkt-connect', { op: op, id: b.getAttribute('data-id') }).then(function(j){ C.going = ''; if (j && j.ok) { C.msg = op === 'fb_pick' && !j.instagram ? 'fb-noig' : w; C.err = ''; } else { C.msg = ''; C.err = s(j && j.error) || 'Try again.'; } load(true); paint(); }); }
D.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-mkl]'); if (!b) return; var f = ACTS[b.getAttribute('data-mkl')]; if (f) { e.preventDefault(); f(b); } }, true);
D.addEventListener('toggle', function(e){ var t = e.target, k = t && t.getAttribute && t.getAttribute('data-mkl-fold'); if (k) C.open[k] = t.open; }, true);
D.addEventListener('input', function(e){ var f = e.target && e.target.closest && e.target.closest('[data-mkl-form]'); if (!f) return; var a = f.getAttribute('data-mkl-form'); C.vals[a] = { id: f.elements.id.value }; C.saved[a] = false; if (X) X.UI.editing = true; }, true);
D.addEventListener('submit', function(e){ var f = e.target, a = f && f.getAttribute && f.getAttribute('data-mkl-form'); if (!a) return; e.preventDefault(); if (C.going) return;
  C.vals[a] = { id: f.elements.id.value }; var sec = f.elements.secret.value; if (!s(f.elements.id.value) || !s(sec)) { C.bad[a] = 'Paste both.'; if (D.activeElement) D.activeElement.blur(); X.draw(); return; }
  C.going = 'setup-' + a; C.bad[a] = ''; if (D.activeElement) D.activeElement.blur(); X.draw();
  post('mkt-connect', { op: 'setup', app: a === 'lsa' ? 'google' : a, id: s(f.elements.id.value), secret: s(sec) }).then(function(j){ C.going = ''; X.UI.editing = false; if (j && j.ok) { if (a !== 'lsa') C.saved[a] = true; else C.open.lsa = true; C.vals[a] = {}; } else C.bad[a] = s(j && j.error) || 'Not saved. Try again.'; load(true); gLoad(true); X.draw(); }); }, true);

(function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.VIEWS.connect || !X.copyText) { X = null; if (tries++ < 240) nST(boot, 500); return; }
  X.VIEWS.connect = view; X.SECS.forEach(function(x){ if (x.id === 'connect') { x.l = 'Connect'; x.d = 'Facebook, Instagram, Google, Google LSA phone numbers, YouTube, TikTok, LinkedIn'; } });
  if (back) ret(0); })();
/* back from Google / Facebook: open the place it was started from. Only when the whole page is read: "My email" is its last part */
function ret(n){ var up = false; try { up = !!(D.body && D.readyState !== 'loading' && X && s(X.myEmail()) && W._gcMkt && (!W.__GC_AUTH__ || W.__GC_AUTH__.mode() !== 'none') && (W._gcMMData || (W._crm && (W._crm.users || []).length))); } catch (e) {} if (!up) { if (n < 120) nST(function(){ ret(n + 1); }, 500); return; }
  var from = '', need = null; try { need = (W.sessionStorage.getItem('gc_google_from') || '').split(' '); from = need.shift(); need = need.length ? need : null; W.sessionStorage.removeItem('gc_google_from'); W.sessionStorage.removeItem('gc_mkl_back'); } catch (e) {}
  if (from === 'mail' && /^google/.test(back) && W._gcMyEmail && W._gcMyEmail.can()) W._gcMyEmail.open(); else if (from !== 'own' && X.full()) W._gcMkt.open('connect'); else open({ need: need }); }
})();
</script>
