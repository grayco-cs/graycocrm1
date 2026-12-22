// netlify/functions/pm-emerg.js
// GrayCo — 🚨 the maintenance person's page for a property emergency (patch PMCARE; the rules are in _lib/pmcare.js).
//   GET  ?t=<the private link>   → the address, what is wrong, photos, ✅ On my way / ❌ I can't go. Opening it changes nothing
//                                  (a phone's link preview opens it too).
//   POST t=…&a=going|cant        → recorded; GrayCo's office and the PM hear it; "going" stops GrayCo's emergency calls.
// A sub sees no customer name, phone or e-mail; our own tech also gets the person to call.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
const PC = require('./_lib/pmcare.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const HD = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" };
function page(code, body){
  return { statusCode: code, headers: HD, body: '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GrayCo emergency</title><style>'
    + 'body{margin:0;background:#F6F3EC;color:#1f2937;font:17px/1.5 Arial,sans-serif}main{max-width:560px;margin:0 auto;padding:16px}.top{background:#DC2626;color:#fff;border-radius:14px;padding:14px 16px;font:800 22px/1.25 Arial}.c{background:#fff;border:1px solid #E2DCCD;border-radius:14px;padding:14px 16px;margin:12px 0}'
    + '.l{color:#5B6B7F;font-size:14px;font-weight:700}.p{font:800 20px/1.3 Arial}a.map,a.call{display:block;text-align:center;min-height:48px;line-height:48px;border-radius:12px;border:1px solid #CBD5E1;background:#fff;color:#1f2937;font-weight:700;text-decoration:none;margin-top:10px}'
    + 'button{width:100%;min-height:60px;border:0;border-radius:14px;font:800 19px Arial;cursor:pointer;margin-top:10px}.go{background:#0F766E;color:#fff}.no{background:#fff;color:#B91C1C;border:2px solid #FCA5A5}.ok{background:#E6F4F1;color:#0F5F58;border-radius:12px;padding:12px 14px;font-weight:800}.bad{background:#FEF3C7;color:#7C4A00;border-radius:12px;padding:12px 14px;font-weight:800}img{width:100%;border-radius:12px;margin-top:8px;display:block}'
    + '</style></head><body><main>' + body + '</main></body></html>' };
}
const OFF = '<div class="c"><div class="p">This link is not active.</div><p>Call GrayCo: ' + esc(PC.EMERGENCY_LINE) + '</p><a class="call" href="tel:9015828255">📞 Call GrayCo</a></div>';
async function show(tok, code){
  const d = await PC.pageRow(tok); if (!d) return page(404, OFF);
  const r = d.row, a = r.answer && r.answer.a, ct = r.contact && (r.contact.name || r.contact.phone) ? r.contact : null;
  const form = function(v, cls, label){ return '<form method="post"><input type="hidden" name="t" value="' + esc(r.tok) + '"><input type="hidden" name="a" value="' + v + '"><button class="' + cls + '">' + label + '</button></form>'; };
  return page(code || 200, '<div class="top"' + (r.asap ? '' : ' style="background:#B45309"') + '>' + (r.asap ? '🚨 EMERGENCY: ' : '🔧 ' + require('./_lib/pmcare.js').WHEN[require('./_lib/pmcare.js').whenOf(r.when)].t + ': ') + esc(d.T.label) + '</div>'
    + '<div class="c"><div class="l">Where / Dónde</div><div class="p">' + esc(d.place) + '</div>' + (r.address ? '<a class="map" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent(r.address) + '">🗺 Directions / Cómo llegar</a>' : '') + '</div>'
    + '<div class="c"><div class="l">What is wrong / Qué pasa</div><div>' + esc(r.what).replace(/\n/g, '<br>') + '</div>' + (r.access ? '<div class="l" style="margin-top:10px">Access / Acceso</div><div>' + esc(r.access) + '</div>' : '') + d.photos.map(function(u){ return '<img alt="Photo" src="' + esc(u) + '">'; }).join('') + '</div>'
    + (a === 'going' ? '<div class="ok">✓ ' + (r.asap ? 'GrayCo knows you are on the way. / GrayCo ya sabe que va en camino.' : 'GrayCo knows you have this one. / GrayCo ya sabe que usted va.') + '</div>' + form('cant', 'no', '❌ I can’t go now / No puedo ir')
      : a === 'cant' ? '<div class="bad">GrayCo knows you can’t go and is finding someone else.</div>' + form('going', 'go', '✅ I can go / Sí voy')
      : form('going', 'go', r.asap ? '✅ On my way / Voy en camino' : '✅ I’ll take it / Yo voy') + form('cant', 'no', '❌ I can’t go / No puedo ir'))
    + (ct ? '<div class="c"><div class="l">On site</div><div>' + esc(ct.name) + '</div>' + (ct.phone ? '<a class="call" href="tel:' + esc(ct.phone) + '">📞 Call them</a>' : '') + '</div>' : '')
    + '<a class="call" href="tel:9015828255">📞 GrayCo emergency line</a>');
}
exports.handler = async function(event){
  event = event || {};
  try {
    if (event.httpMethod === 'GET' || event.httpMethod === 'HEAD') return await show(s((event.queryStringParameters || {}).t));
    if (event.httpMethod !== 'POST') return page(405, OFF);
    let raw = event.body || ''; if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
    const p = new URLSearchParams(raw), tok = s(p.get('t')), r = await PC.answer(tok, s(p.get('a')));
    if (!r.ok) return r.code === 503 ? page(503, '<div class="c"><div class="p">That did not save.</div><p>Go back and tap again, or call GrayCo.</p><a class="call" href="tel:9015828255">📞 Call GrayCo</a></div>') : page(r.code || 404, OFF);
    return await show(tok);
  } catch (e) { return page(500, '<div class="c"><div class="p">Something went wrong.</div><a class="call" href="tel:9015828255">📞 Call GrayCo</a></div>'); }
};
exports.handler = require('./_lib/pubguard.js').wrap('pm-emerg', exports.handler, { preset: 'portal' });   /* patch MAILGUARD */
