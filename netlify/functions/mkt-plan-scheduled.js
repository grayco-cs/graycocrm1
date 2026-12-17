// netlify/functions/mkt-plan-scheduled.js — patch MKTPLAN, every hour (netlify.toml): the 1st → next month's 30 days of post drafts (2–3
// options a day) for the Marketing Manager to pick and an admin to approve; the AI rewrite of a few days a run; the 3rd → a nudge when the
// picks are not sent; marketing To-Dos not done in 3 days → the admins; failed plan posts → the admins' 🔔; Mondays → the day-of-week ad
// budget suggestions; each morning → today's budget for an admin-approved day-by-day LSA plan (Google Ads connection only).
// Posting itself is the existing scheduled_posts run (mkt-scheduled.js). Nothing posts unapproved; no budget changes without an admin's ✅.
// A scheduled function cannot be called by its URL in production.
'use strict';
require('./_lib/pause').install();   /* data-entry mode — every outbound send is checked here first */
exports.handler = async function(){
  let out = {};
  try { await require('./_lib/mktkeys.js').loadEnv(); } catch (e) {}
  try { out = await require('./_lib/mktplan.js').scheduled({}); } catch (e) { out = { error: String(e && e.message || e).slice(0, 300) }; }
  return { statusCode: 200, body: JSON.stringify(out) };
};
exports.handler = require('./_lib/features.js').gate('marketing', exports.handler);   /* skipped while Marketing is switched off */
