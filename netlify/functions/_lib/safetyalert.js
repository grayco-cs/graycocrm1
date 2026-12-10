// netlify/functions/_lib/safetyalert.js — patch SAFETYTRAIN: the ONE safety message that is sent — a serious incident (owner 12/10).
//   A death (8 hours), or an in-patient hospital admission, an amputation or the loss of an eye (24 hours) to report to OSHA.
//   Who: the Safety Coordinator (Team roles seat, gc_kv gc_safety_role) and the owners (Owner 1 / Owner 2, else every admin) — by role, never a name.
//   How: the normal routing — a 🔔 notice in 💬 Job Messages (🔔 For you) always; a staff text only in that person's work hours
//   (staffquiet); outside them nothing is held or sent later. Missing safety papers NEVER message anyone (the chip + one To-Do line only).
//   severe(inc, actor, deps) → { told, texted, list }   ·   seat(deps) → { email, name } | null   ·   ROLE_KEY
const ROLE_KEY = 'gc_safety_role', MSGS = 'gc_job_messages';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function arr(v){ return Array.isArray(v) ? v : []; }
function clip(v, n){ v = s(v).replace(/\s+/g, ' '); return v.length > n ? v.slice(0, n - 1) + '…' : v; }
function SA(){ return require('./smsalert.js'); }
const _D = {
  now: () => Date.now(),
  kvGet: k => SA()._D.kvGet(k),
  people: () => SA()._D.people(),
  post: async msg => { const core = require('../portal.js')._core; const has = l => l.some(m => m && s(m.id) === msg.id); const r = await core.kvListUpdate(MSGS, l => has(l) ? null : { list: l.concat([msg]), check: has }); return !!(r && r.ok); },
  quiet: async (email, ms) => require('./staffquiet.js').isQuietFor(email, ms),
  textsOn: async () => { if (s(process.env.SMS_ALERTS_OFF) === '1') return false; try { return await require('./automations.js').isOn('staff_text_alerts'); } catch (e) { return false; } },
  text: async (email, body, link) => { const S = SA(); const ph = await S.cellOf(email); if (!ph) return { sent: 0, why: 'no cell on their CRM record' }; const r = await S.staffDirect(ph, body, { email, link, ctx: { type: 'safety_incident' } }); return r && r.ok && !r.held ? { sent: 1 } : { sent: 0, why: r && r.held ? 'quiet hours' : s(r && (r.why || r.error)) || 'not sent' }; }
};
async function seat(deps){ deps = deps || _D; const v = obj(await deps.kvGet(ROLE_KEY)); return low(v.email) ? { email: low(v.email), name: s(v.name) } : null; }
async function targets(deps){
  deps = deps || _D; const out = [], add = (e, n, why) => { e = low(e); if (e && !out.some(x => x.email === e)) out.push({ email: e, name: s(n), why }); };
  const c = await seat(deps); if (c) add(c.email, c.name, 'Safety Coordinator');
  let pp = {}; try { pp = await deps.people(); } catch (e) {}
  let saved = null; try { saved = await deps.kvGet(require('./owners.js').KEY); } catch (e) {}
  try { require('./owners.js').everyone(pp.users, pp.staff, saved).forEach(o => add(o.email, o.name, o.slot ? 'Owner ' + o.slot : 'admin (owners not set)')); } catch (e) {}
  return out;
}
const HOURS = { death: 8, hosp: 24, amp: 24, eye: 24 };
function hoursOf(sv){ sv = obj(sv); let h = 0; Object.keys(HOURS).forEach(k => { if (sv[k] && (!h || HOURS[k] < h)) h = HOURS[k]; }); return h; }
async function severe(inc, actor, deps){
  deps = deps || _D; inc = obj(inc); const h = hoursOf(inc.severe), out = { told: 0, texted: 0, list: [] }; if (!h) return out;
  const site = (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''), link = site + (s(inc.pid) ? '/#job=' + encodeURIComponent(s(inc.pid)) : '/');
  const what = Object.keys(HOURS).filter(k => obj(inc.severe)[k]).map(k => ({ death: 'a death', hosp: 'an in-patient hospital admission', amp: 'an amputation', eye: 'the loss of an eye' })[k]).join(', ');
  const text = '⛑ SERIOUS INCIDENT — ' + clip(inc.job, 80) + ': ' + what + ' (' + clip(inc.date, 10) + '). OSHA must be told within ' + h + ' hours (1-800-321-6742 or osha.gov). Reported by ' + clip(actor && actor.name, 60) + '.';
  const at = new Date(deps.now()).toISOString();
  let on = false; try { on = await deps.textsOn(); } catch (e) {}
  for (const t of await targets(deps)) {
    const rec = { email: t.email, why: t.why };
    const msg = { id: 'M_SAFE_' + require('crypto').createHash('sha256').update(s(inc.id) + '|' + t.email).digest('hex').slice(0, 14), pid: s(inc.pid), authorId: 'safety', authorName: 'Safety', text, tags: [t.email], mentions: [{ id: '', e: t.email, n: t.name }], notify: [{ id: '', e: t.email, n: t.name, why: 'mention' }], at, source: 'safety-incident', link };
    try { rec.notice = await deps.post(msg); } catch (e) { rec.notice = false; } if (rec.notice) out.told++;
    if (!on) rec.text = 'staff texts are off';
    else if (await deps.quiet(t.email, deps.now())) rec.text = 'outside work hours — the 🔔 notice only';
    else { let r = null; try { r = await deps.text(t.email, text, link); } catch (e) { r = { sent: 0 }; } rec.text = r && r.sent ? 'sent' : (r && r.why) || 'not sent'; if (r && r.sent) out.texted++; }
    out.list.push(rec);
  }
  return out;
}
module.exports = { ROLE_KEY, seat, targets, severe, hoursOf, _D };
