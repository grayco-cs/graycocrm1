/* netlify/functions/_lib/greetname.js — patch GREETCO: the server's door to /greetname.js (the same file the CRM page loads).
   greet(data, p) / label(data, p): the job's customer greeting / button word ("Maria", "Head Start team" / "Head Start", "John", "there").
   portal(data, p, ident, members, lang): the portal greeting for WHO signed in — ident is the session's ident (an HMAC of 'e:<email>' /
   'p:<phone>', portal-access.js) or null (a link); members = the customer's active portal team rows. */
'use strict';
const crypto = require('crypto');
const G = require('../../../greetname.js');
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function hmac(v){ return crypto.createHmac('sha256', svcKey() || 'gc').update(String(v)).digest('hex'); }   /* the same as portal-access.js */
function custs(data){ return data && Array.isArray(data.customers) ? data.customers : []; }
function greet(data, p, opt){ return G(G.input(p, custs(data)), opt); }
function label(data, p){ return G.label(G.input(p, custs(data))); }
function portal(data, p, ident, members, lang){
  const isMe = ident ? function(k){ return hmac(k) === String(ident); } : null;
  const m = (Array.isArray(members) ? members : []).filter(function(x){ return x && x.status === 'active' && x.kind === 'customer'; });
  return G.forLogin(p, custs(data), isMe, m, { lang: lang });
}
/* the portal team rows of this job's customer (read only; [] on any error) */
async function members(data, p, strict){   /* strict: say so (throw) when the list could not be read */
  try { const TM = require('./portalteam.js'); const keys = TM.custKeys(p, TM.custOf(p, custs(data))); return keys.length ? await TM.ofCompany(keys) : []; } catch (e) { if (strict) throw e; return []; }
}
module.exports = Object.assign(function(o, opt){ return G(o, opt); }, { G: G, greet: greet, label: label, portal: portal, members: members, hmac: hmac, hi: G.hi, who: G.who, firstWord: G.firstWord });
