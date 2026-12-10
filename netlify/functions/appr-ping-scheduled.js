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
    /* patch LEADHIDE (owner 12/10 (2)): a plan-room-only bid due within 24 h and not submitted → its ✅ card turns urgent + ONE text / push to the admins and the office */
    try { out.bidSubmit = await require('./_lib/bidto.js').escalateRoom(); } catch (e) { out.bidSubmit = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch WELCOMEPROFILE: a new hire's profile not done 3 days after the welcome text → ONE Office To-Do (in the CRM only) */
    try { out.hireProfile = await require('./_lib/hireprof.js').remindSweep(); } catch (e) { out.hireProfile = { error: String(e && e.message || e).slice(0, 120) }; }
    /* patch PORTALPOL: the one-time portal links for the active jobs (nothing sent) and the Jan 1, 2027 go-live (00:00 Central) — _lib/golive.js */
    try { out.golive = await require('./_lib/golive.js').tick(); } catch (e) { out.golive = { error: String(e && e.message || e).slice(0, 120) }; }
    try { console.log('[appr-ping]', JSON.stringify({ sent: (out.sent || []).length, held: (out.held || []).length, unchanged: !!out.unchanged, golive: out.golive || null })); } catch (e) {}
    return { statusCode: out.ok ? 200 : 502, headers, body: JSON.stringify(out) };
  } catch (e) {
    return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Could not check the approvals: ' + String(e && e.message || e).slice(0, 160) }) };
  }
};
