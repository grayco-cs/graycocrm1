// netlify/functions/srvjobs-scheduled.js — patch SRVJOBS: the page-only automations that now run on the server (every 15 minutes,
// netlify.toml): supplier PO drafts, the proposal maker (own-PDF estimates), the job-complete thank-you card, appointment
// confirmations / day-before reminders. The same ⚡ switches (OFF stays OFF); drafts on ✅ Approvals only (_lib/srvjobs.js).
// Netlify does not let anyone call a scheduled function by its URL in production; nothing here answers the web.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
exports.handler = async function(){
  let out; try { out = await require('./_lib/srvjobs.js').run(); } catch (e) { out = { ok: false, error: String(e && e.message || e).slice(0, 200) }; }
  /* patch PAYREVIEW (owner 12/14): the payroll draft, 6 AM Central of the approval Wednesday (patch PAYREL: the 1st and the 15th) — one Approvals card */
  try { out.payroll = await require('./_lib/payreview-srv.js').run(); } catch (e) { out.payroll = { error: String(e && e.message || e).slice(0, 200) }; }
  /* patch SIGNFIRST (owner 12/28): a job is Active only when it is signed (small job: its PO), and a bid marked Won moves its job to Approved. Sends nothing */
  try { out.signfirst = await require('./_lib/signfirst-srv.js').run(); } catch (e) { out.signfirst = { error: String(e && e.message || e).slice(0, 200) }; }
  /* patch JOBTRAIL (owner 12/28): the estimate comes along, one To-Do for missing papers, a job finished without them goes back */
  try { out.trail = await require('./_lib/jobtrail-srv.js').run(); } catch (e) { out.trail = { error: String(e && e.message || e).slice(0, 200) }; }
  try { console.log('[srvjobs] ' + JSON.stringify(out).slice(0, 900)); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify(out) };
};
