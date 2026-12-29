// netlify/functions/mkt-scheduled.js — GrayCo 📣 Marketing (patch MKT), every 15 minutes (netlify.toml):
//   1. the approvals list → the marketing records (a rejected draft is marked rejected)
//   2. approved posts whose time came are posted; approved news@ campaigns whose time came are sent
//      (unsubscribed skipped; nothing at all when the unsubscribe list cannot be read)
//   3. Autopilot (when on): this week's posts, this month's e-mail, door-hanger lists for finished jobs, new Google
//      reviews → reply drafts + thank-you posts. Every draft goes to Approvals; nothing goes out by itself.
//   4. once a day: likes / reach / clicks of recent posts.
//   5. patch SOC: Sunday → next week's Mon / Wed / Fri plan (when on); stage 3 → the office's "posting tomorrow" list; Friday → the admins' digest.
// A scheduled function cannot be called by its URL in production.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
const L = require('./_lib/mkt.js');
exports.handler = async function(){
  const out = {};
  try { await require('./_lib/mktkeys.js').loadEnv(); } catch (e) {}   /* patch MKTTRENDS: platform keys entered in the CRM (sealed) */
  const AUTO = require('./_lib/automations.js');   /* patch AUTOPANEL */
  try { out.holposts = (await AUTO.gate('mkt_holposts')) || await require('./_lib/holpost.js').scheduled({}); } catch (e) { out.holpostsError = String(e && e.message || e); }   /* patch HOLPOST: holiday posts → ✅ Approvals */
  try { out.dailyposts = (await AUTO.gate('mkt_dailyposts')) || await require('./_lib/dailypost.js').make({}); } catch (e) { out.dailypostsError = String(e && e.message || e); }   /* patch POSTCAL: a ready post for every day, two weeks ahead (drafts only) */
  try { out.due = (await AUTO.gate('scheduled_posts')) || await L.runDue({ budgetMs: 17000 }); } catch (e) { out.dueError = String(e && e.message || e); }
  try { out.retry = await require('./_lib/mkttrends.js').surfaceFailures(); } catch (e) { out.retryError = String(e && e.message || e); }   /* patch MKTTRENDS: a failed post comes back on ✅ Approvals (Approve = retry) */
  try { out.posts = await require('./_lib/mktpost.js').scheduled(); } catch (e) { out.postsError = String(e && e.message || e); }   /* patch MKTEITHER: one bundled app notice for the posts that wait */
  try { out.autopilot = (await AUTO.gate('mkt_autopilot')) || await L.autopilot({}); } catch (e) { out.autopilotError = String(e && e.message || e); }
  try { out.soc = (await AUTO.gate('mkt_autopilot')) || await require('./_lib/soc.js').scheduled({}); } catch (e) { out.socError = String(e && e.message || e); }   /* patch SOC: Sunday plan, posting-tomorrow list, Friday digest */
  try { const h = new Date().getUTCHours(), m = new Date().getUTCMinutes(); if (h === 12 && m < 15) out.insights = (await AUTO.gate('ads_insights')) || await L.refreshInsights(); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify(out) };
};

exports.handler = require('./_lib/features.js').gate('marketing', exports.handler);   /* patch FEATURES: the scheduled run is skipped while Marketing & Autopilot is switched off */
