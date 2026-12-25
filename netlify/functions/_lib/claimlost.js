/* ============================================================================
   GrayCo — "IN CLAIMS@ BUT NOT IN THE CRM".   netlify/functions/_lib/claimlost.js   (patch XACTIN, coordinator 12/24)
   The Email Center keeps one line for every e-mail the CRM's receiving domain got (gc_mail_log: sender, subject, time). This compares the lines that were for
   claims@ with what the CRM still knows of them: the claims mail list, the receipt rows, the claims' journals, the leads. What is in none of them is shown to
   an admin, who can bring it in with one tap: it goes the same way as a new e-mail (same sender check, same claim match), with its real date.
   Read-only until that tap. Nothing is sent to anyone.
   ========================================================================== */
'use strict';
const CM = require('./claimmail.js'), MC = require('./mailcenter.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
const read = async (o, key) => (await o.L.kvRead(key)).v;   /* a read that failed is an error, never an empty list */
const CLAIMS = /^claims@(in\.)?grayco-cs\.com$/i, OURS = /@(in\.)?grayco-cs\.com$/i, AUTO = /^(automatic reply|auto(matic)?[- ]?(reply|response)|out of (the )?office|undeliverable|delivery status|mail delivery|returned mail)\b/i;
/* o: { kv: (key) → value of gc_kv, L: bid-inbox _lib (kvRead: the lead / mail log store) } → { ok, rows: [ { id, at, from, subject, why } ], since, checked } */
async function list(o){
  const [log, inbox, claims] = await Promise.all([read(o, MC.LOG_KEY), o.kv('gc_claim_inbox'), o.kv('gc_claims')]);
  const L = arr(log).filter(x => x && x.id && arr(x.to).some(t => CLAIMS.test(s(t)))), have = {}, meta = {};
  if (!Array.isArray(inbox) && inbox != null) throw new Error('the list could not be read');
  const k = (from, sub, at) => low(from) + '|' + low(sub).replace(/\s+/g, ' ') + '|' + s(at).slice(0, 10);
  const ids = {}; L.forEach(x => { ids[s(x.id)] = 1; });
  /* by its id; only an e-mail whose id is not in the log (forwarded by hand, a crm@ card) is met by sender, subject and day, and it hides ONE line, not every line like it */
  arr(inbox).forEach(x => { const id = s(x.id).replace(/^IN-/, ''); have[id] = 1; if (ids[id]) return; let d = s(x.at); try { if (x.date) d = new Date(x.date).toISOString(); } catch (e) {} const m = k((x.from || {}).email, x.subject, d); meta[m] = (meta[m] || 0) + 1; });
  arr(claims).forEach(c => arr(c && c.notes).forEach(n => { const m = /^N-IN-(.+)$/.exec(s(n && n.id)); if (m) have[m[1]] = 1; }));
  arr(await read(o, 'gc_lead_inbox')).forEach(x => { arr(x && x.emailIds).concat(x && x.claimInboxId ? [s(x.claimInboxId).replace(/^IN-/, '')] : []).forEach(i => { have[s(i)] = 1; }); });
  try { (await CM.log(400)).rows.forEach(r => { if (r.id && !(r.open && !r.itemId)) have[r.id] = 1; }); } catch (e) { throw new Error('the receipts could not be read'); }   /* read before, a copy, our own, not for claims@ */
  const spare = x => { const m = k(x.from, x.subject, x.at); return meta[m] > 0 ? !!meta[m]-- : false; }, rows = L.filter(x => !have[s(x.id)] && !spare(x) && !OURS.test(s(x.from)) && !AUTO.test(s(x.subject)));
  return { ok: true, checked: L.length, since: L.length ? L.map(x => s(x.at)).sort()[0] : '', rows: rows.sort((a, b) => s(a.at) < s(b.at) ? 1 : -1).slice(0, 500).map(x => ({ id: s(x.id), at: s(x.at), from: s(x.from), subject: s(x.subject), why: /guard|quarantine|held/i.test(s(x.what)) ? 'Held by the mail guard then' : 'Never reached the claims mail list' })) };
}
/* one e-mail of that list, brought in like a new one. o also has run(evt) (claim-inbox processEvent or its background half) and get(id) (ask the mail service) */
async function bring(id, o){
  const row = arr(await read(o, MC.LOG_KEY)).find(x => x && s(x.id) === s(id) && arr(x.to).some(t => CLAIMS.test(s(t)))); if (!row) return { ok: false, code: 404, error: 'This e-mail is not on the list any more.' };
  const g = await o.get(row.id); if (g === 404) return { ok: false, code: 410, error: 'The mail service does not keep this one any more. Open it in the mailbox it also went to and forward it to claims@.' }; if (g !== 200) return { ok: false, code: 503, error: 'The mail service did not answer. Try again in a minute.' };
  const r = await o.run({ type: 'email.received', data: { email_id: row.id, from: row.from, to: arr(row.to), subject: row.subject, created_at: row.at } });
  return r && r.status < 300 ? { ok: true, code: 200 } : { ok: false, code: 503, error: 'It could not be brought in just now. Try again in a minute.' };
}
module.exports = { list, bring };
