/* GrayCo — THE COMPANY ADDRESS AND ITS MOVE DAY (patch ADDRDATE).
   Owner 12/9: "we do NOT move until the END OF JANUARY 2027". Every output (CRM, e-mail footers, portal, bid site, papers,
   public pages) shows 4007 Broadway Rd until the move day and 5792 Ferguson Rd from that day on (Central time). The
   move day (and the two addresses) is ONE company setting, gc_kv "gc_company_address", edited in ⚙ Admin → 🏢 Company
   address. Only the Owner can change it: this function checks the sign-in, then saves it with v: 2 and a signature
   (_lib/brand.js addressSig). Every reader ignores a value without that signature, so a hand edit of gc_kv by anyone
   else changes nothing (the built-in defaults apply: 4007 Broadway until 2027-02-01, then 5792 Ferguson).
     GET  (staff)  → { ok, address, config: { current, next, switchOn, v }, canEdit, today }
     POST (Owner)  { switchOn: 'YYYY-MM-DD' | '', current?, next? } → { ok, address, config }
   "Owner" = the CRM's owner rule (_lib/staff-role.js: an owner / admin gc_staff role or OWNER_EMAILS) and not the office
   and not an Executive admin tier. */
'use strict';
require('./_lib/pause').install();
const B = require('./_lib/brand.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function hdr(e, k){ const h = (e && e.headers) || {}; return String(h[k] || h[k.toLowerCase()] || ''); }
function cors(event){
  const allowed = (process.env.SITE_ORIGIN || 'https://graycocrm1.netlify.app,https://crm.grayco-cs.com').split(',').map(x => x.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = hdr(event, 'origin').replace(/\/$/, '');
  return { 'Access-Control-Allow-Origin': allowed.indexOf(origin) > -1 ? origin : allowed[0], Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
}
const D = {
  auth: function(event){ return require('./bid-inbox.js')._test.staffAuth(event); },
  write: async function(value){
    const L = require('./bid-inbox.js')._lib;
    const r = await L.sb('gc_kv?on_conflict=key', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ key: B.ADDRESS_KEY, value: value, updated_at: new Date().toISOString() }) });
    return !!(r && r.ok);
  }
};
function isOwner(who){ return !!(who && who.ok && who.admin && !who.office && !who.exec); }
function view(){ const c = B.addressConfig(); return { current: c.current, next: c.next, switchOn: c.switchOn, v: 2 }; }
function okAddr(a){ return /^\d{1,6}[A-Za-z]?\s+[^,]{2,60},\s*[A-Za-z .'-]{2,40},?\s+[A-Z]{2}\s+\d{5}$/.test(s(a)); }
exports.handler = async function(event){
  event = event || {};
  const headers = Object.assign(cors(event), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  const J = (code, body) => ({ statusCode: code, headers, body: JSON.stringify(body) });
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'POST') return J(405, { ok: false, error: 'Method not allowed' });
  const who = await D.auth(event);
  if (!who || !who.ok) return J((who && who.code) || 401, { ok: false, error: (who && who.error) || 'Sign in to the GrayCo CRM first.' });
  await B.refreshAddress();
  if (event.httpMethod === 'GET') return J(200, { ok: true, address: B.companyAddress(), config: view(), canEdit: isOwner(who), today: B.centralDay(new Date()) });
  if (!isOwner(who)) return J(403, { ok: false, error: 'Only the Owner can change the company address or the move day.' });
  let b = {}; try { b = JSON.parse(event.body || '{}') || {}; } catch (e) { return J(400, { ok: false, error: 'Bad request.' }); }
  const c = view();
  const v = { current: b.current != null ? s(b.current) : c.current, next: b.next != null ? s(b.next) : c.next, switchOn: b.switchOn != null ? s(b.switchOn) : c.switchOn };
  if (!okAddr(v.current)) return J(400, { ok: false, error: 'The current address should look like "4007 Broadway Rd, Bartlett, TN 38135".' });
  if (v.next && !okAddr(v.next)) return J(400, { ok: false, error: 'The new address should look like "5792 Ferguson Rd, Bartlett, TN 38134".' });
  if (v.switchOn && (!/^\d{4}-\d{2}-\d{2}$/.test(v.switchOn) || isNaN(Date.parse(v.switchOn + 'T12:00:00Z')))) return J(400, { ok: false, error: 'Pick the move day from the calendar.' });
  const value = { current: v.current, next: v.next, switchOn: v.switchOn, v: 2, updatedAt: new Date().toISOString(), by: s(who.email).toLowerCase() };
  value.sig = B.addressSig(value);
  if (!value.sig) return J(503, { ok: false, error: 'The server cannot save settings right now (no database key).' });
  if (!(await D.write(value))) return J(502, { ok: false, error: 'Could not save to the database. Try again.' });
  B._setAddress(value);
  return J(200, { ok: true, address: B.companyAddress(), config: view() });
};
exports._test = { D, isOwner, okAddr, view };
/* patch MAILGUARD: 🛡 the public-endpoint guard — blocked IPs, size / honeypot / disposable checks, per-IP limits, login lockout (_lib/pubguard.js) */
exports.handler = require('./_lib/pubguard.js').wrap('company-address', exports.handler, { preset: 'open' });
