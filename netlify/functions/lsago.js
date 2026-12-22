// netlify/functions/lsago.js — patch LSACALLRATE: crm.grayco-cs.com/lsa/<token> (netlify.toml rewrites it here).
//   The Google LSA lead link we text / show a PM: the open is logged on the lead (who, when — _lib/lsacall.js open), then the visitor goes on
//   to that lead in Google LSA. A bad or unknown token goes to Google's LSA leads page and logs nothing. No sign-in; nothing else is shown.
'use strict';
require('./_lib/pause.js').install();   /* the one guard every text / e-mail passes (data-entry mode, quiet hours, limits) */
exports.handler = async function(event){
  event = event || {};
  const q = event.queryStringParameters || {};
  let tok = String(q.t || '');
  if (!tok) { const m = /\/lsa\/([^/?#]+)/.exec(String(event.path || event.rawUrl || '')); if (m) { try { tok = decodeURIComponent(m[1]); } catch (e) { tok = m[1]; } } }
  let to = 'https://ads.google.com/localservices/leads';
  try { const r = await require('./_lib/lsacall.js').open(tok, (event.headers || {})['user-agent'] || ''); if (r && /^https:\/\//.test(r.to)) to = r.to; } catch (e) {}
  return { statusCode: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }, body: '' };
};
