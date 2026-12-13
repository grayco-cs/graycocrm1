// netlify/functions/mkt-trends-scheduled.js — patch MKTTRENDS, Mondays (netlify.toml): 📈 Trends — the week's snapshot, the best posting
// times (cfg.main.trendTimes → Week plan + Autopilot), and at most a few ad spend suggestions on ✅ Approvals (Owner / Admin only).
// Nothing is changed and nothing is posted here: a person approves first. ⏸ Data-entry mode: the suggestions are kept ("held") and go to
// ✅ Approvals at the first run after the mode is over. Its approval pings follow the usual quiet hours (appr-ping-scheduled.js).
// A scheduled function cannot be called by its URL in production.
'use strict';
require('./_lib/pause').install();   /* patch PAUSE: data-entry mode — every outbound send is checked here first */
exports.handler = async function(){
  const out = {};
  try { await require('./_lib/mktkeys.js').loadEnv(); } catch (e) {}
  const AUTO = require('./_lib/automations.js'), T = require('./_lib/mkttrends.js');
  try {
    const g = await AUTO.gate('mkt_trends'); if (g) return { statusCode: 200, body: JSON.stringify({ off: g }) };
    const v = await T.store(), wk = T.mondayOf(Date.now());
    if (!v.lastRun || v.lastRun.week !== wk) out.week = await T.weekly({});
    else out.held = await T.releaseHeld();
  } catch (e) { out.error = String(e && e.message || e).slice(0, 300); }
  return { statusCode: 200, body: JSON.stringify(out) };
};
