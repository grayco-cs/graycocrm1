/* custmsg-core.js — patch CUSTMSG (owner 12/17, item 7: "per-job and per-PM overrides + appointment confirmations ON").

   THE automatic customer messages a PM can switch, and who decided each switch. ONE file for the CRM page (index.html loads
   /custmsg-core.js → window.GCCustMsg) and the servers (netlify/functions/_lib/custmsg.js requires it). Pure: no network, no storage.

   KINDS
     main (the main five — ON by company default):  👋 welcome + portal link (the FIRST appointment's confirmation rides in it) ·
       ✍️ paper unsigned 7 days · 🧾 invoice sent · 📅 invoice due in 3 days / 1 day · 🙏 thank-you + Google review
     appt (ON by company default, owner 12/17):     📅 confirmation of a 2nd / later appointment · 🔁 appointment moved ·
       ❌ appointment cancelled by staff
     optional (OFF by company default):             ⏰ the 1-hour appointment reminder · 🆕 "your new project is in your portal"
   PRECEDENCE: the job's own switch > the PM's default ("My jobs' customer messages") > the company default (⚡ Automations).
   decide(kind, { job, pm, pmName, company }) → { on, level: 'job' | 'pm' | 'company', say: 'Off — company default' |
   'On — Dana's default' | 'On — this job' }. The main five can be turned off by a job or a PM default too.

   STORED (gc_kv "gc_custmsg", written only by netlify/functions/cust-msg.js, which checks the role):
     { job: { <pid>: { kinds: { <kind>: true|false }, at, by } }, pm: { <email>: { kinds: {…}, at, by } }, log: [ … ] }
   WHO MAY CHANGE (by role, never by name): a job → that job's PM / APM, or an admin; a PM default → the staff member themself,
   or an admin for anyone. */
(function(root, factory){ var m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.GCCustMsg = m; })(typeof self !== 'undefined' ? self : this, function(){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
/* k, label, group ('main' | 'appt' | 'optional'), the ⚡ Automations switch that is the company default (or a fixed default) */
var KINDS = [
  { k: 'welcome', label: '👋 Welcome + portal link (the first appointment rides in it)', group: 'main', auto: 'customer_welcome' },
  { k: 'ctext_sign7', label: '✍️ Paper still unsigned after 7 days', group: 'main', auto: 'ctext_sign7' },
  { k: 'ctext_invoice', label: '🧾 Invoice sent', group: 'main', auto: 'ctext_invoice' },
  { k: 'ctext_due', label: '📅 Invoice due in 3 days / 1 day', group: 'main', auto: 'ctext_due' },
  { k: 'thank_you_queue', label: '🙏 Thank-you + Google review (paid closeout)', group: 'main', auto: 'thank_you_queue' },
  { k: 'appt_confirm', label: '📅 Confirmation of a later appointment', group: 'appt', auto: 'customer_welcome' },
  { k: 'appt_update', label: '🔁 Appointment moved', group: 'appt', auto: 'customer_welcome' },
  { k: 'appt_cancel', label: '❌ Appointment cancelled by staff', group: 'appt', auto: 'customer_welcome' },
  { k: 'appt_reminder', label: '⏰ 1-hour appointment reminder', group: 'optional', def: false },
  { k: 'newproj', label: '🆕 "Your new project is in your portal" (repeat customer)', group: 'optional', def: false }
];
var BY = {}; KINDS.forEach(function(x){ BY[x.k] = x; });
var GROUPS = [['main', 'The main five'], ['appt', 'Appointment notices'], ['optional', 'Optional (off unless turned on)']];
/* welcome.js item kinds → these kinds */
var ITEM_KIND = { welcome: 'welcome', appt: 'appt_confirm', appt_update: 'appt_update', appt_cancel: 'appt_cancel', reminder: 'appt_reminder', newproj: 'newproj' };
function first(n){ return s(n).split(/\s+/)[0] || ''; }
/* the company default for a kind: autoOn(key) = the ⚡ Automations switch (true / false); optional kinds are off */
function companyOn(kind, autoOn){
  var x = BY[kind]; if (!x) return false;
  if (x.auto) { try { return !!(typeof autoOn === 'function' ? autoOn(x.auto) : obj(autoOn)[x.auto]); } catch (e) { return false; } }
  return !!x.def;
}
function decide(kind, o){
  o = o || {};
  var job = obj(o.job), pm = obj(o.pm);
  var jk = obj(job.kinds), pk = obj(pm.kinds);
  if (typeof jk[kind] === 'boolean') return { on: jk[kind], level: 'job', say: (jk[kind] ? 'On' : 'Off') + ' — this job', by: s(job.by) };
  if (typeof pk[kind] === 'boolean') { var nm = first(o.pmName) || 'the PM'; return { on: pk[kind], level: 'pm', say: (pk[kind] ? 'On' : 'Off') + ' — ' + nm + '\u2019s default', by: s(pm.by) }; }
  var c = typeof o.company === 'boolean' ? o.company : companyOn(kind, o.autoOn);
  return { on: c, level: 'company', say: (c ? 'On' : 'Off') + ' — company default' };
}
/* the store's slices */
function jobOf(store, pid){ return obj(obj(obj(store).job)[s(pid)]); }
function pmOf(store, email){ return obj(obj(obj(store).pm)[s(email).toLowerCase()]); }
/* set one switch: value true / false, or null = back to the next level. Returns the new store (a copy). */
function setOne(store, scope, id, kind, value, by, at){
  if (!BY[kind]) throw new Error('unknown message kind');
  var st = JSON.parse(JSON.stringify(obj(store)));
  st.job = obj(st.job); st.pm = obj(st.pm); st.log = Array.isArray(st.log) ? st.log : [];
  var slot = scope === 'job' ? st.job : st.pm, key = scope === 'job' ? s(id) : s(id).toLowerCase();
  var cur = obj(slot[key]); cur.kinds = obj(cur.kinds);
  if (value === null || value === undefined) delete cur.kinds[kind]; else cur.kinds[kind] = !!value;
  cur.at = at || new Date().toISOString(); cur.by = s(by);
  slot[key] = cur;
  st.log = st.log.concat([{ at: cur.at, by: s(by), scope: scope, id: key, kind: kind, value: value === null || value === undefined ? 'default' : !!value }]).slice(-300);
  return st;
}
/* who may (by role, never by name). who = { email, admin }, job = { pmEmail, apmEmail } (the job's PM / APM e-mails) */
function canJob(who, job){
  who = obj(who); job = obj(job); if (who.admin) return true;
  var me = s(who.email).toLowerCase(); if (!me) return false;
  return [job.pmEmail, job.apmEmail].map(function(x){ return s(x).toLowerCase(); }).indexOf(me) >= 0;
}
function canPm(who, email){ who = obj(who); if (who.admin) return true; var me = s(who.email).toLowerCase(); return !!me && me === s(email).toLowerCase(); }
return { KINDS: KINDS, BY: BY, GROUPS: GROUPS, ITEM_KIND: ITEM_KIND, companyOn: companyOn, decide: decide, jobOf: jobOf, pmOf: pmOf, setOne: setOne, canJob: canJob, canPm: canPm, KEY: 'gc_custmsg' };
});
