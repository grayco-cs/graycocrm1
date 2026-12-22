/* ============================================================================
   GrayCo — the one-tap "Are you bidding?" answer links in the bid-intent nudge e-mail / text (patch INVONCE).
   netlify/functions/bid-intent.js
   GET  ?t=<signed token>  → a small page that records the answer (by a POST from the page, so a mail scanner that only fetches the link
                              records nothing) and offers the optional reason ("No") / expected-by date ("Yes"). No sign-in.
   POST { t, reason?, reasonText?, expectedBy? } → { ok, intent }
   The token names one job, one sub account and one answer, signed and expiring after the due date (_lib/bidintent.js). Shows nothing about
   anyone else.
   ========================================================================== */
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
const BI = require('./_lib/bidintent.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const HDR = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };
function page(tok, t){
  const say = { yes: "Yes, I'm bidding", no: 'No, not this one', maybe: 'Not sure yet' }[t ? t.intent : ''] || '';
  const extra = !t ? '' : t.intent === 'no'
    ? '<p>Why not? (optional)</p><div class="r">' + [['busy', 'Too busy'], ['far', 'Too far'], ['trade', 'Not my trade'], ['big', 'Too big'], ['other', 'Other']].map(function(x){ return '<button type="button" data-r="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>'
    : t.intent === 'yes' ? '<p>Expected by (optional): <input type="date" id="d"> <button type="button" id="ds">Save</button></p>' : '';
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your answer — GrayCo bids</title>'
    + '<style>body{font-family:system-ui,Arial,sans-serif;margin:0;background:#f8fafc;color:#0f172a}main{max-width:520px;margin:24px auto;padding:20px 16px;background:#fff;border:1px solid #e2e8f0;border-radius:12px}button{font:inherit;padding:8px 12px;margin:4px 6px 4px 0;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer}h1{font-size:20px}.m{color:#475569}</style></head><body><main>'
    + (t ? '<h1 id="h">Saving your answer…</h1><p class="m">' + esc(say) + '</p><noscript><form method="post"><input type="hidden" name="t" value="' + esc(tok) + '"><button>Save my answer</button></form></noscript><div id="x" hidden>' + extra + '</div><p class="m">You can change your answer on the bid site any time.</p>'
      : '<h1>This link is not valid any more</h1><p class="m">Open the job on the bid site to answer.</p>')
    + '<p><a href="https://bids.grayco-cs.com/">Open the bid site</a></p></main>'
    + (t ? '<script>(function(){var T=' + JSON.stringify(tok).replace(/</g, '\\u003c') + ';function go(x){return fetch(location.pathname,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign({t:T},x||{}))}).then(function(r){return r.json();});}'
      + 'go().then(function(j){document.getElementById("h").textContent=j&&j.ok?"Thanks — your answer is saved":(j&&j.error)||"It did not save";if(j&&j.ok)document.getElementById("x").hidden=false;});'
      + 'document.addEventListener("click",function(e){var b=e.target.closest("[data-r]");if(b)go({reason:b.getAttribute("data-r")}).then(function(){document.getElementById("x").textContent="Thanks.";});if(e.target.id==="ds")go({expectedBy:document.getElementById("d").value}).then(function(){document.getElementById("x").textContent="Thanks.";});});})();</script>' : '')
    + '</body></html>';
}
exports.handler = async function(event){
  event = event || {};
  const m = s(event.httpMethod).toUpperCase();
  if (m === 'GET') { const tok = s((event.queryStringParameters || {}).t); return { statusCode: 200, headers: HDR, body: page(tok, BI.readToken(tok)) }; }
  if (m !== 'POST') return { statusCode: 405, headers: { 'Content-Type': 'application/json' }, body: '{"error":"GET or POST"}' };
  let b = {}; const raw = s(event.body);
  try { b = /^\s*\{/.test(raw) ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch (e) { b = {}; }
  try {
    const r = await BI.answerByLink(s(b.t), { reason: b.reason, reasonText: b.reasonText, expectedBy: b.expectedBy });
    if (!/^\s*\{/.test(raw)) return { statusCode: 200, headers: HDR, body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><p style="font-family:system-ui;padding:16px">Thanks — your answer is saved. You can change it on the bid site.</p>' };
    return { statusCode: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify({ ok: true, intent: r.intent }) };
  } catch (e) { return { statusCode: e.status || 500, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: e.status ? e.message : 'It did not save — try again.' }) }; }
};
