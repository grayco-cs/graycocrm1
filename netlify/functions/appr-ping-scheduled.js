// netlify/functions/appr-ping-scheduled.js — patch AWAY: every 5 minutes, each NEW approval reaches the phone of the person
// it waits on (bundled, quiet at night; an away admin gets none) — _lib/apprping.js. Netlify runs it on its schedule
// (netlify.toml); it cannot be called by its address in production. Admins use appr-away.js op ping instead.
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first (staff pushes / texts / e-mails pass) */
exports.handler = async function(){
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_KEY not set.' }) };
  try {
    const out = await require('./_lib/apprping.js').run({});
    /* LSAHOLD (owner 11/19): lead texts held after hours go out at 7:00 AM Central on the next open day — this 5-minute run sends them
       (the 10-minute bid-alerts run does too; each held text is taken once) */
    try { out.leadTexts = await require('./_lib/smsalert.js').flushHeld(); } catch (e) { out.leadTexts = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch PAYFULL (owner 12/28): on the approval day of a payroll week, one app notice to each project manager whose sub bills wait for his yes */
    try { out.subPayday = await require('./_lib/subpayday.js').run(); } catch (e) { out.subPayday = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch GCINVITE: a GC's new invitations to bid → one text to each Admin (quiet hours hold them; several → one text) */
    try { out.gcInvites = await require('./_lib/gcinvite.js').sweep(); } catch (e) { out.gcInvites = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch WELCOMEPROFILE: a new hire's profile not done 3 days after the welcome text → ONE Office To-Do (in the CRM only) */
    try { out.hireProfile = await require('./_lib/hireprof.js').remindSweep(); } catch (e) { out.hireProfile = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch CUST95: one held customer message, when it is its turn (9 AM–5 PM Central; the 10-minute cust-release run does the same — custquiet
       keeps at least 4.5 minutes between two) */
    try { const CQ = require('./_lib/custquiet.js'); if (!CQ.quiet() && !(await require('./_lib/automations.js').gate('cust_release'))) out.custTurn = await require('./cust-release.js')._t.customerTurn({}); } catch (e) { out.custTurn = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch PORTALPOL: the one-time portal links for the active jobs (nothing sent) and the January 4, 2027 go-live (9:00 AM Central) — _lib/golive.js */
    try { out.golive = await require('./_lib/golive.js').tick(); } catch (e) { out.golive = { error: String(e && e.message || e).slice(0, 120) }; }
    try { console.log('[appr-ping]', JSON.stringify({ sent: (out.sent || []).length, held: (out.held || []).length, unchanged: !!out.unchanged, golive: out.golive || null })); } catch (e) {}
    return { statusCode: out.ok ? 200 : 502, headers, body: JSON.stringify(out) };
  } catch (e) {
    return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Could not check the approvals: ' + String(e && e.message || e).slice(0, 160) }) };
  }
};
