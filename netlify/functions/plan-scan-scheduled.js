// netlify/functions/plan-scan-scheduled.js — patch PLANSCAN: the weekly 🏛 planning-commission scan (netlify.toml: Sundays, five passes
// 08:23–12:23 UTC = about 2–7 AM Central, off-peak for us and for the cities' sites). Each pass hands the next part of the week's queue
// to plan-scan-background.js (≤ 13 minutes each); the last pass of the morning sends the ONE in-CRM notice even if the queue is not done.
// ⚡ Automations "Planning commission scan" (planning_scan, ON by default) OFF, or PLANSCAN_OFF=1 → nothing is read (held).
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
exports.handler = async function(){
  if (String(process.env.PLANSCAN_OFF || '').trim() === '1') return { statusCode: 200, body: JSON.stringify({ ok: true, off: true }) };
  try { const AUTO = require('./_lib/automations.js'); if (!(await AUTO.isOn('planning_scan'))) { await AUTO.held('planning_scan', null); return { statusCode: 200, body: JSON.stringify({ ok: true, held: 'planning_scan' }) }; } } catch (e) {}
  const PS = require('./plan-scan.js');
  let st = {}; try { st = await PS._test.D.kvGet('gc_plan_status') || {}; } catch (e) {}
  const week = require('./_lib/planscan.js').weekId(Date.now()), hour = new Date().getUTCHours();
  const final = hour >= 12;
  if (st.week === week && Array.isArray(st.queue) && !st.queue.length && st.noticeWeek === week) return { statusCode: 200, body: JSON.stringify({ ok: true, done: true }) };
  const ok = await PS.kickBackground({ by: 'schedule', final, fresh: st.week !== week });
  try { console.log('[plan-scan-scheduled] ' + JSON.stringify({ ok, week, final })); } catch (e) {}
  return { statusCode: 200, body: JSON.stringify({ ok }) };
};
