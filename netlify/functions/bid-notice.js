/* ============================================================================
   GrayCo — 📣 Notice to bidders (patch BIDNOTICE).   netlify/functions/bid-notice.js   (rules: _lib/bidnotice.js)

   POST (signed in — the CRM's or the bid site's Supabase sign-in, the same accounts):
     STAFF  {op:'me'}                                   → { staff, admin }
            {op:'audience', scope:'job'|'portal', jobId, filter}   → counts per group, trades, who (an e-mail only for an Admin)
            {op:'bcc', …same}                           → Admin only: { emails, bcc, csv } — paste into Gmail's BCC yourself
            {op:'preview', …, subject, body, files, addendum}      → the e-mail as a bidder will see it, and how many get it
            {op:'send', …, expect}                      → saves the notice and sends the first batch (or waits for 7 AM in quiet hours)
            {op:'continue', id}                         → the next batch (the page calls it until nothing is left)
            {op:'log', scope, jobId}                    → the notices sent, who got them, when
     SUB    {op:'mine', jobId?}                         → { notices (their job notices), news (the bid-site banners) }
   GET ?unsub=<token>  → the "Unsubscribe from bid notices" page (the POST from that page records it — a mail scanner's GET never does)
   Staff only to send; the whole portal and the address lists: Admin only (checked here, never by the page).
   ========================================================================== */
'use strict';
require('./_lib/pause').install();   /* data-entry mode / the mail guard / contact switches — every send is checked */
const BN = require('./_lib/bidnotice.js');
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
const JH = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
function J(code, body){ return { statusCode: code, headers: JH, body: JSON.stringify(body) }; }
const HH = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' };

/* who is asking (tests replace it): staff → bid-hub's whoIs (admin / estimator …); else the bid-site account */
const W = {
  staff: async function(event){ try { const w = await require('./bid-hub.js')._test.whoIs(event); return w && w.ok ? w : null; } catch (e) { return null; } },
  sub: async function(event){ try { return await require('./subportal.js')._hub.whoAmI(event); } catch (e) { return null; } }
};

function unsubPage(tok, done, err){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bid notices — GrayCo</title>'
    + '<style>body{font-family:system-ui,Arial,sans-serif;margin:0;background:#f8fafc;color:#0f172a}main{max-width:520px;margin:24px auto;padding:20px 16px;background:#fff;border:1px solid #e2e8f0;border-radius:12px}button{font:inherit;padding:10px 14px;border-radius:8px;border:1px solid #b45309;background:#D4A017;color:#0f172a;font-weight:700;cursor:pointer}</style></head><body><main>'
    + (err ? '<h1 style="font-size:20px">' + esc(err) + '</h1>' : done ? '<h1 style="font-size:20px">You are unsubscribed from GrayCo bid notices</h1><p>You will still get your own invites, answers and award news. Call 901-585-0944 to turn notices back on.</p>'
      : '<h1 style="font-size:20px">Stop GrayCo bid notices?</h1><form method="post"><input type="hidden" name="unsub" value="' + esc(tok) + '"><button>Yes, unsubscribe me</button></form>')
    + '<p><a href="https://bids.grayco-cs.com/">Open the bid site</a></p></main></body></html>';
}

async function bnHandler(event){
  event = event || {};
  const m = s(event.httpMethod).toUpperCase();
  if (m === 'OPTIONS') return { statusCode: 204, headers: JH, body: '' };
  const q = event.queryStringParameters || {};
  if (m === 'GET') {
    if (s(q.unsub)) return { statusCode: 200, headers: HH, body: BN.readUnsub(q.unsub) ? unsubPage(s(q.unsub)) : unsubPage('', false, 'This link is not valid any more.') };
    return J(405, { error: 'POST only' });
  }
  if (m !== 'POST') return J(405, { error: 'POST only' });
  let b = {}; const raw = s(event.body);
  try { b = /^\s*\{/.test(raw) ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch (e) { return J(400, { error: 'Bad request.' }); }
  if (s(b.unsub)) { try { await BN.unsubscribe(b.unsub); return { statusCode: 200, headers: HH, body: unsubPage('', true) }; } catch (e) { return { statusCode: 400, headers: HH, body: unsubPage('', false, e.message) }; } }
  const op = s(b.op);
  try {
    const who = await W.staff(event);
    if (!who) {
      if (op === 'me') { const sw = await W.sub(event); return J(200, { ok: true, staff: false, admin: false, sub: !!(sw && sw.isSub && sw.approved) }); }
      if (op !== 'mine') return J(403, { error: 'GrayCo staff only.' });
      const sw = await W.sub(event);
      if (!sw || !sw.isSub) return J(401, { error: 'Sign in to the bid site first.' });
      return J(200, await BN.mine(sw, b));
    }
    if (op === 'me') return J(200, { ok: true, staff: true, admin: !!who.admin, name: s(who.name) });
    if (op === 'mine') return J(200, { ok: true, notices: [], news: [] });
    if (op === 'audience' || op === 'bcc') {
      const scope = b.scope === 'portal' ? 'portal' : 'job';
      if ((scope === 'portal' || op === 'bcc') && !BN.canPortal(who)) return J(403, { error: op === 'bcc' ? 'Only an Admin copies or exports the e-mail list.' : 'Only an Admin sends a notice to every bidder.' });
      const a = await BN.audience(scope, b.jobId, b.filter);
      if (scope === 'job' && !BN.canJob(who, a.job)) return J(403, { error: "Only an Admin, or this job's PM / estimator, sends a notice to its bidders." });
      if (op === 'bcc') { const emails = a.people.map(function(p){ return p.email; }); return J(200, { ok: true, total: emails.length, emails: emails, bcc: emails.join(', '), csv: BN.csv(a.people), excluded: a.excluded }); }
      return J(200, { ok: true, scope: scope, total: a.total, counts: a.counts, excluded: a.excluded, trades: a.trades, filter: a.filter, admin: !!who.admin,
        job: a.job ? { id: s(a.job.id), title: s(a.job.title), po: s(a.job.poNumber), addenda: (a.job.addenda || []).length } : null,
        people: a.people.slice(0, 500).map(function(p){ return BN.view(p, !!who.admin); }) });
    }
    if (op === 'preview') return J(200, await BN.preview(who, b));
    if (op === 'send') return J(200, await BN.send(who, b));
    if (op === 'continue') {
      const n = await BN.D.hub().getRow('bnotices', s(b.id)); const d = n && n.data;
      if (!d) return J(404, { error: 'No such notice.' });
      if (d.scope === 'portal' ? !BN.canPortal(who) : !(who.admin || s(d.by) === s(who.email).toLowerCase())) {
        const jr = d.scope === 'job' ? await BN.D.hub().getRow('jobs', s(d.jobId)) : null;
        if (!(jr && BN.canJob(who, jr.data))) return J(403, { error: 'Not yours to send.' });
      }
      return J(200, Object.assign({ ok: true, id: d.id }, await BN.runBatch(d.id)));
    }
    if (op === 'sendnow') return J(200, Object.assign({ ok: true, id: s(b.id) }, await BN.sendNow(who, s(b.id))));   /* Admin: skip the 7 AM hold */
    if (op === 'log') return J(200, await BN.log(who, b));
    return J(400, { error: 'Unknown op.' });
  } catch (e) {
    if (!e.status) { try { console.log('[bid-notice] ' + s(e && e.message).slice(0, 200)); } catch (x) {} }
    return J(e.status || 500, { error: e.status ? e.message : 'Something went wrong — try again.' });
  }
};
exports.handler = function(event){ return require('./subportal.js')._bidnocust.run(() => bnHandler(event)); };   /* patch BIDNOCUST: a notice to bidders never carries the customer's name */
exports._W = W;
/* patch NOMASS: what a signed-in staff member sends from here is their own click (12 people an hour with the same message; the rest wait on one card) */
exports.handler = require('./_lib/custquiet.js').personWrap(exports.handler);
