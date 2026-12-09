/* GrayCo — 🏛 the planning scan's slow half (patch PLANSCAN). A Netlify BACKGROUND function: it answers 202 at once and may run up to
   15 minutes; it works ~13 minutes, keeps the week's queue in gc_plan_status, and the next Sunday pass carries on where it stopped.
   It only accepts work handed to it by plan-scan-scheduled.js or the CRM's "Scan now" (plan-scan.js), signed with a key made from
   SUPABASE_SERVICE_KEY. All the code is in plan-scan.js. */
'use strict';
require('./_lib/pause').install();   /* patch PAUSE */
exports.handler = require('./plan-scan.js').backgroundHandler;
