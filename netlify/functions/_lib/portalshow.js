'use strict';
/* GrayCo — patch PORTALSEE (owner 11/27, a COMMERCIAL client's portal Home showing "GrayCo Care — Protect your home … 🛠 Your
   maintenance plans": "want to be able to edit what they see on their portal when we make the job, this is a commercial client
   and this is talking about homes … i dont want to show plans unless i want to … all the maintenance plans is too much unless
   its a residential client").

   What the customer's portal shows, per section:
     • the company switch (⚙ Admin → the portal row, gc_portal_settings.plans, default OFF, admins only):
       "🛠 Show GrayCo Care maintenance plans on customer portals"
     • the job's own switches (job.portalShow = { <key>: 'auto' | 'on' | 'off' }, set in the job's ✏️ Edit portal):
         plans    🛠 Maintenance plans        auto = the company switch is ON and the job is residential (not commercial, not a GC job)
         heard    🙋 How did you hear about us auto = shown (residential and commercial), never on a GC job
         review   ⭐ Review / testimonial ask  auto = as before (never on a GC job)
         referral 🎁 Referral program / Refer a friend   auto = residential jobs, insurance jobs too — never a GC or commercial job (owner 12/24)
         project  🏗 Request a new project    auto = as before (never on a GC job)
         myhome   🏠 My home / My property    auto = residential jobs only — hidden on a commercial or GC job (patch PORTALJOB,
                                              owner 12/3: "This shouldn't show if it's a commercial job … default is off")
         super    👷 Your Superintendent card (owner 11/27: "for commercial jobs should also have superintendent here")
                                              auto = commercial / GC jobs only; only when the job has a superintendent
         pay      Payments tab                auto = shown
         photos   Photos tab                  auto = shown
         docs     Documents tab               auto = shown
       'on' = always shown, 'off' = never shown, whatever the job type or the company switch.
   The servers (portal.js view, portal-plus.js, portal-home.js) send nothing of a hidden section. */
/* patch PORTALJOB (owner 12/3: "if there's no info from me in there, don't show that feature. Only show things I edit for them"):
   the features whose content staff put in — Automatic = shown only once there is something in it (p._pcHas, filled by
   _lib/portalcfg.js jobView; unknown = shown, the card hides itself while empty). Show / Hide still win.
         checklist ✅ Your project checklist   (job.portalTasks)
         updates   📣 Updates from your team   (job.portalPosts + approved auto posts)
         needs     📎 We need from you         (cust-care needs)
         choices   🎨 Your selections          (selections) */
const CONTENT = ['checklist', 'updates', 'needs', 'choices'];
const KEYS = ['plans', 'heard', 'review', 'referral', 'project', 'myhome', 'super', 'pay', 'photos', 'docs'].concat(CONTENT);
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
/* the job's own picks: only 'on' / 'off' are kept ('auto' and anything else = automatic) */
function norm(v){
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {}, out = {};
  KEYS.forEach(function(k){ const m = low(o[k]); if (m === 'on' || m === 'off') out[k] = m; });
  return out;
}
/* residential vs commercial: the job's own Residential pick wins; else patch TEAMCO's commercial(p, c) or the job type */
function commercial(p, cust){
  if (!p) return false;
  if (/^res/i.test(s(p.jobType)) && p.gcJob !== true) return false;
  try { if (require('./portalteam.js').commercial(p, cust || {})) return true; } catch (e) {}
  try { return require('./job-auto.js').groupOf(p) === 'commercial'; } catch (e) { return /commercial|\bti\b|tenant|church|school/i.test(s(p.type) + ' ' + s(p.jobType)); }
}
/* PLANADD (owner 12/22: "maintenance plans quotes on portal are default off but we can add them in"): the plans stay off, also when ⚙ Admin hides
   them for everyone — except on a job where someone added them: its own 🛠 switch says Show, or we quoted a plan there (o.plansAdded; then
   only the quoted plans show, nothing else is offered: plansQuoted). The job's Hide always wins. */
/* o: { commercial, gc, plansOn } → { plans, heard, …, commercial, gc, plansOn, mode: { key: 'auto'|'on'|'off' } } */
function resolve(p, o){
  o = o || {};
  const ps = norm(p && p.portalShow), gc = !!o.gc, com = !!o.commercial || gc;
  const auto = { plans: o.plansOn === true && !com && !(p && p.maintOffer === false), heard: !gc, review: !gc, referral: !com /* patch REFWHO (owner 12/24): residential + insurance, never GC / commercial */, project: !gc, myhome: !com /* patch PORTALJOB: residential only */, super: com, pay: true, photos: true, docs: true };
  const has = p && p._pcHas && typeof p._pcHas === 'object' ? p._pcHas : {};
  CONTENT.forEach(function(k){ auto[k] = has[k] !== false; });   /* patch PORTALJOB: nothing added → hidden */
  const out = { commercial: com, gc: gc, plansOn: o.plansOn === true, mode: {} };
  KEYS.forEach(function(k){ out.mode[k] = ps[k] || 'auto'; out[k] = ps[k] === 'on' ? true : ps[k] === 'off' ? false : auto[k]; });
  if (o.plansAdded === true && ps.plans !== 'off') { out.plansQuoted = ps.plans !== 'on' && (!auto.plans || !!(o.homeOff && o.homeOff.plans)); out.plans = true; }   /* PLANADD */
  /* patch CUSTHOME: ⚙ Admin → 🏠 Customer portal home — a card the company marked "Hidden (not finished)" is off on every job, whatever the
     job's own pick says (o.homeOff = custhome-core.js hiddenMap) */
  const off = o.homeOff && typeof o.homeOff === 'object' ? o.homeOff : {};
  out.homeOff = {}; KEYS.forEach(function(k){ if (k === 'plans' && ps.plans !== 'off' && (ps.plans === 'on' || o.plansAdded === true)) return; if (off[k]) { out[k] = false; out.homeOff[k] = true; } });
  return out;
}
/* what the page gets (no reasons, no company switch): { key: true|false, commercial } */
/* the job's superintendent for the customer: name, work phone, work e-mail ONLY (the staff record, matched by name like the PM) */
function superOf(p, users){
  const nm = s(p && p.superintendent); if (!nm) return null;
  const u = (Array.isArray(users) ? users : []).find(function(x){ return x && low(x.name) === low(nm) && x.active !== false; }) || {};
  const clip = function(v, n){ return s(v).slice(0, n); };
  const em = clip(u.email, 120);
  return { name: clip(nm, 60), phone: clip(u.phone || u.cell || u.mobile || '', 40), email: /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(em) ? em : '' };
}
/* patch REFWHO: the program is the customer's own — never an adjuster / TPA or somebody the office let in (portaldef.js kinds) */
function referralKind(kind){ return ['ins', 'guest', 'gc', 'pm'].indexOf(s(kind)) < 0; }
/* patch REALTORREF (owner 12/24: "Realtors get the referral program too"): whose program may this person open here (w = portaldef.js forRow)?
   'own' = a realtor's own membership (residential jobs) · 'job' = the job's customer · 'card' = the household, "Refer a friend" only · '' = nothing */
function referralFor(w){
  if (!w || w.unsure === true) return '';
  if (w.realtor) return w.base === 'home' ? 'own' : '';
  return !referralKind(w.kind) ? '' : w.kind === 'team' ? 'card' : 'job';
}
function forPage(r){ const out = { commercial: !!r.commercial }; KEYS.forEach(function(k){ out[k] = r[k] !== false; }); return out; }
module.exports = { KEYS: KEYS, CONTENT: CONTENT, norm: norm, commercial: commercial, resolve: resolve, referralKind: referralKind, referralFor: referralFor, forPage: forPage, superOf: superOf };
