/* ============================================================================
   GrayCo — the page behind the button in a staff e-mail about a bid question, a sub's message, a bid or a material quote.
   netlify/functions/mail-open.js   (patch MAILOPEN; the rules are in _lib/mailopen.js)
   GET  ?t=<personal link>            → the item, ready to read and answer. Changes nothing.
   POST { t, act, text, all, v, n }   → the page's own button: answer (one sub or everyone bidding), send, reply → { ok, html | error }
   ========================================================================== */
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const crypto = require('crypto');
const M = require('./_lib/mailopen.js'), MG = require('./_lib/mailguard.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function hdr(e, k){ const h = (e && e.headers) || {}, n = Object.keys(h).find(function(x){ return x.toLowerCase() === k; }); return s(n && h[n]); }
const LOGO = 'https://crm.grayco-cs.com';

const CSS = '*{box-sizing:border-box}[hidden]{display:none!important}html{-webkit-text-size-adjust:100%}body{margin:0;background:#f3f1ec;color:#1c1917;font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}'
  + 'header{background:#fff;border-bottom:4px solid #d4a017;padding:12px 18px}header img{display:block;height:34px;width:auto}main{max-width:640px;margin:0 auto;background:#fff;padding:20px 18px 32px;min-height:80vh;overflow-wrap:anywhere}'
  + 'h1{font-size:23px;line-height:1.25;margin:0 0 10px}h2{font-size:17px;margin:28px 0 6px}h3{font-size:16px;margin:12px 0 2px}p{margin:0 0 10px}.what{color:#8a6500;font-weight:700;margin-bottom:4px}.who{color:#57534e}.who b{color:#1c1917}'
  + '.txt{white-space:pre-wrap}.ask{font-size:19px;line-height:1.45;background:#fbf6e6;border-left:4px solid #d4a017;border-radius:0 8px 8px 0;padding:12px 14px;margin:14px 0}.ans{border-left:4px solid #15803d;padding:4px 0 4px 14px;margin:8px 0 6px}'
  + '.mut{color:#6b645c;font-size:15px}.amt{font-size:32px;font-weight:700;line-height:1.2;margin:6px 0 10px}.done{background:#e9f7ee;color:#14532d;font-weight:700;border-radius:10px;padding:12px 14px;margin:18px 0 0}.now{background:#fbf6e6;color:#5c4300}'
  + '.err{background:#fdeee6;color:#7c2d12;border-radius:10px;padding:12px 14px;margin:12px 0 0;font-weight:600}label{display:block;font-weight:700;margin:20px 0 6px}textarea{display:block;width:100%;font:inherit;color:inherit;background:#fff;border:1.5px solid #a8a29e;border-radius:10px;padding:12px;resize:vertical}'
  + '.btn{display:block;width:100%;min-height:50px;font:inherit;font-weight:700;text-align:center;text-decoration:none;border-radius:10px;border:1.5px solid #d4a017;padding:11px 14px;margin:12px 0 0;cursor:pointer;-webkit-appearance:none}.gold{background:#d4a017;color:#1c1917}.line{background:#fff;color:#1c1917;border-color:#a8a29e}.btn:disabled{opacity:.55}'
  + 'textarea:focus-visible,.btn:focus-visible,a:focus-visible{outline:3px solid #1c1917;outline-offset:2px}a{color:#7a5a00}dl{margin:0}.kv{display:flex;gap:14px;padding:8px 0;border-bottom:1px solid #e7e5e4}dt{flex:0 0 116px;color:#6b645c}dd{margin:0;flex:1}'
  + '.files,.lines{list-style:none;margin:10px 0;padding:0}.files a{display:block;padding:12px 14px;border:1.5px solid #d6d3d1;border-radius:10px;margin-bottom:8px;font-weight:600}.lines li{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid #e7e5e4}.lines b{white-space:nowrap}.lines small{display:block;color:#6b645c;font-size:15px}'
  + '.hint{margin:10px 0 0}.big{margin:18px 0 0}.foot{margin:28px 0 0;font-size:15px}';
const JS = '(function(){var D=document,m=D.querySelector("main"),T=m.getAttribute("data-t");function $(q){return m.querySelector(q);}'
  + 'function err(t){var p=$(".err")||D.createElement("p");p.className="err";p.setAttribute("role","alert");p.textContent=t;var f=$("#f");if(f&&!f.hidden)f.appendChild(p);else $("#it").insertBefore(p,$("#it").firstChild);p.scrollIntoView({block:"nearest"});}'
  /* words not sent yet stay on this phone (a file opened, the page loaded again); gone once they are sent, or after 14 days */
  + 'var K="gco_"+m.getAttribute("data-k");function keep(w){try{if(w&&w.trim())localStorage.setItem(K,JSON.stringify({w:w,at:Date.now()}));else localStorage.removeItem(K);}catch(e){}}'
  + 'function openBox(w){var x=$("[data-edit]");$("#f").hidden=false;if(x)x.hidden=true;if(w!=null)$("textarea").value=w;}'
  + 'm.addEventListener("input",function(e){if(e.target.tagName==="TEXTAREA")keep(e.target.value);});'
  + 'function had(k){try{return JSON.parse(localStorage.getItem(k))||{};}catch(e){return {};}}(function(){try{for(var i=localStorage.length;i--;){var k=localStorage.key(i);if(k&&k.indexOf("gco_")===0&&!(Date.now()-had(k).at<12096e5))localStorage.removeItem(k);}var o=had(K);if(o.w&&$("textarea")&&$("textarea").value!==o.w)openBox(o.w);}catch(e){}})();'
  + 'm.addEventListener("submit",function(e){e.preventDefault();});'
  + 'm.addEventListener("click",function(e){var b=e.target.closest("button");if(!b)return;if(b.hasAttribute("data-edit")){openBox();$("textarea").focus();return;}var act=b.getAttribute("data-go");if(!act)return;'
  + 'var it=$("#it"),a=$("textarea"),w=a?a.value:"";if(act!=="send"&&!w.trim()){a.focus();return err("Write it first, then tap the button.");}'
  + 'var bs=m.querySelectorAll("button"),old=b.textContent,i;for(i=0;i<bs.length;i++)bs[i].disabled=true;b.textContent="Sending\\u2026";'
  + 'function back(t){for(i=0;i<bs.length;i++)bs[i].disabled=false;b.textContent=old;err(t);}'
  + 'fetch(location.pathname,{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({t:T,act:act,text:w,all:b.hasAttribute("data-all"),v:it.getAttribute("data-v"),n:it.getAttribute("data-n")})})'
  + '.then(function(r){return r.json();}).then(function(j){if(!j||!j.html)return back((j&&j.error)||"It did not send. Your words are still here. Tap again.");m.innerHTML=j.html;if(!j.ok){if($("textarea"))openBox(w);err(j.error);}else{if(act!=="send")keep("");window.scrollTo(0,0);}},'
  + 'function(){back("No signal right now. Your words are still here. Tap again.");});});})();';

function out(code, inner, tok){
  const nonce = crypto.randomBytes(16).toString('base64');
  return { statusCode: code, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'nonce-" + nonce + "'; script-src 'nonce-" + nonce + "'; img-src " + LOGO + "; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'" },
    body: '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="format-detection" content="telephone=no"><title>GrayCo bids</title><style nonce="' + nonce + '">' + CSS + '</style></head><body>'
      + '<header><img src="' + LOGO + '/grayco-logo-wide.jpg" alt="GrayCo Construction Services" height="34" referrerpolicy="no-referrer"></header><main' + (tok ? ' data-t="' + M.esc(tok) + '" data-k="' + M.hash('draft|' + tok) + '"' : '') + '>' + inner + '</main>'
      + (tok ? '<script nonce="' + nonce + '">' + JS + '</script>' : '') + '</body></html>' };
}
function J(code, o){ return { statusCode: code, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' }, body: JSON.stringify(o) }; }
const GONE = { q: 'This question is not here any more', m: 'This message is not here any more', b: 'This bid is not here any more', k: 'This quote is not here any more' };
function gone(t, tok){ return '<h1>' + GONE[t.kind] + '</h1><p>It was taken back or removed.</p><p class="big"><a class="btn gold" href="' + M.esc(M.landing(tok)) + '" rel="noreferrer">Open the job in the CRM</a></p>'; }
function signIn(tok){ return '<h1>Please sign in</h1><p>This link does not open anything for you any more. It works for 14 days, for the person it was sent to.</p><p class="big"><a class="btn gold" href="' + M.esc(M.landing(tok)) + '" rel="noreferrer">Open the CRM</a></p>'; }
const SLOW = '<h1>One moment</h1><p>Please wait a few minutes, then open the link again.</p>', BUSY = '<h1>One moment</h1><p>This did not load just now. Pull down to try again.</p>';
async function over(key, max){ try { return (await MG.D.hit('mo:' + key, 600)) > max; } catch (e) { return false; } }

/* the page's own button only: JSON, sent from our own address */
function ours(event){
  if (!/^application\/json\b/i.test(hdr(event, 'content-type'))) return 415;
  const site = hdr(event, 'sec-fetch-site'), from = hdr(event, 'origin'); let host = '';
  if (site && site !== 'same-origin') return 403;
  try { host = new URL(from).host; } catch (e) { return 403; }
  return host && host === hdr(event, 'host').toLowerCase() ? 0 : 403;
}
async function main(event){
  event = event || {}; const method = s(event.httpMethod).toUpperCase(), ip = MG.h(hdr(event, 'x-nf-client-connection-ip') || hdr(event, 'client-ip'));
  if (method === 'GET' || method === 'HEAD') {
    const tok = s((event.queryStringParameters || {}).t), t = M.read(tok);
    if (!t) return await over('bad:' + ip, 30) ? out(429, SLOW) : out(401, signIn(tok));
    if (await over('g:' + t.key, 200)) return out(429, SLOW);
    try { const x = await M.load(t); return !x ? out(401, signIn(tok)) : x.gone ? out(404, gone(t, tok)) : out(200, await M.view(x), tok); }
    catch (e) { console.warn('[mail-open]', s(e && e.message).slice(0, 200)); return out(503, BUSY); }
  }
  if (method !== 'POST') return J(405, { error: 'Open the link in the e-mail.' });
  const bad = ours(event); if (bad) return J(bad, { error: 'Open the link in the e-mail again.' });
  let b = null; try { b = JSON.parse(event.isBase64Encoded ? Buffer.from(String(event.body), 'base64').toString('utf8') : String(event.body)); } catch (e) { b = null; }
  if (!b || typeof b !== 'object') return J(400, { error: 'Open the link in the e-mail again.' });
  const t = M.read(b.t);
  if (!t) return await over('bad:' + ip, 30) ? J(429, { error: 'Please wait a few minutes and try again.' }) : J(401, { error: 'Please sign in.', html: signIn(b.t) });
  if (await over('p:' + t.key, 20)) return J(429, { error: 'Please wait a few minutes and try again. Your words are still here.' });
  try {
    const x = await M.load(t); if (!x) return J(401, { error: 'Please sign in.', html: signIn(b.t) });
    if (x.gone) return J(410, { error: 'It was taken back or removed.', html: gone(t, b.t) });
    const r = await M.press(x, b);
    if (r.code && r.code !== 409) return J(r.code, { error: s(r.error) || 'It did not send. Your words are still here. Tap again.' });
    const y = await M.load(t); if (!y || y.gone) return J(401, { error: 'Please sign in.', html: signIn(b.t) });
    return J(r.code || 200, { ok: !r.code, error: r.code ? r.error : undefined, html: await M.view(y, r.say) });
  } catch (e) { console.warn('[mail-open]', s(e && e.message).slice(0, 200)); return J(e && e.status ? e.status : 503, { error: 'It did not send. Your words are still here. Tap again.' }); }
}
exports.handler = require('./_lib/pubguard.js').wrap('mail-open', main, { preset: 'portal', clean: false });   /* the words are made harmless in _lib/mailopen.js, so <A-501> stays readable */
