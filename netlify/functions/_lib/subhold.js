/* ============================================================================
   GrayCo — SUB HOLDS (patch SUBREVIEW, owner decisions 12/14).   netlify/functions/_lib/subhold.js

   2. An EXPIRED insurance certificate (COI) while the sub is on an ACTIVE job:
        · no NEW schedule dates for that sub (the sub portal's 📅 My schedule "save", a 📅 Propose / "can't make it + new date",
          and the PM's ✅ Approve / 📅 Pick of a sub's date request are refused);
        · pay is HELD (the CRM's Friday pay list shows the check as held — the CRM page asks window._gcSubPayHold);
        · a clear banner: the sub's portal home (pHome → holds.coi) and the job page in the CRM (the PM);
        · it lifts by itself once GrayCo has a CURRENT COI date on the sub record (a new upload is confirmed in ✅ Approvals);
        · an ADMIN (by role) can override it for that sub and that expiry date — logged (who, when, why), kept in gc_kv
          "gc_sub_hold_override" { coi: { <subId>: { exp, by, name, at, why } }, log: [...] }; archived, never purged.
   7. Lien waivers per job (lien.js settings.jobs[pid], OFF by default): the sub's portal shows "Sign the lien waiver to get paid"
      (holds.lien) and the CRM's pay list holds the check until the waiver for that invoice is signed.
   Never a price / amount here, and only the asking sub's own jobs.
   ========================================================================== */
'use strict';
const KEY = 'gc_sub_hold_override';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function obj(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return {}; } } return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function ymd(v){ const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s(v)); return m ? m[0] : ''; }
function todayCentral(t){ return new Date(t == null ? Date.now() : t).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }

/* the COI date GrayCo has on the sub record (the same fields as care11 / subauto) */
function coiExp(sub){ return ymd(sub && (sub.coiExp || sub.insExp || sub.insuranceExp || sub.coiExpiration)); }
function activeJob(p){ return !!p && p.deleted !== true && p.archived !== true && !/complete|closed|lost|cancel|dead|archiv|lead|bidding|estimat|prospect|warrant|void/i.test(s(p.status)); }
function rowLive(r){ return !!r && r.deleted !== true && !s(r.removedAt) && !/^(removed|declined|cancel|done|complete)|reject/i.test(s(r.status)); }
function onJob(p, sub){
  const id = s(sub && sub.id), n = low(sub && (sub.company || sub.name));
  return arr(p && p.subs).some(function(r){
    if (!rowLive(r)) return false;
    return (id && (s(r.subId) === id || s(r.vendorId) === id)) || (n && (low(r.name) === n || low(r.sub) === n || low(r.company) === n));
  });
}
/* → null, or { exp, jobs: [{ pid, name }] } — expired COI (before today, Central) and on at least one active job */
function coiHold(sub, projects, t){
  const exp = coiExp(sub); if (!exp || !sub) return null;
  if (exp >= todayCentral(t)) return null;
  const jobs = arr(projects).filter(function(p){ return activeJob(p) && onJob(p, sub); }).map(function(p){ return { pid: s(p.id), name: s(p.name || p.title) }; });
  return jobs.length ? { exp: exp, jobs: jobs } : null;
}
/* an admin's override counts only for the expiry date it was given for */
function overrideFor(ov, subId, exp){ const o = obj(obj(ov).coi)[s(subId)]; return o && ymd(o.exp) === ymd(exp) ? o : null; }
function state(sub, projects, ov, t){
  const h = coiHold(sub, projects, t); if (!h) return null;
  const o = overrideFor(ov, sub.id, h.exp);
  return Object.assign(h, { overridden: o ? { by: s(o.name || o.by), at: s(o.at), why: s(o.why) } : null, blocked: !o });
}
const MSG = {
  en: { sched: function(exp){ return 'Your insurance certificate (COI) expired on ' + exp + '. New schedule dates are on hold until a current certificate is on file — upload it under Papers.'; } },
  es: { sched: function(exp){ return 'Su certificado de seguro (COI) venció el ' + exp + '. Las fechas nuevas están en espera hasta que GrayCo tenga un certificado vigente — súbalo en Papeles.'; } }
};
function schedMsg(lang, exp){ return (MSG[lang === 'es' ? 'es' : 'en']).sched(exp); }

/* 7. the jobs (of this sub) where GrayCo requires a lien waiver with each payment, and the waivers still to sign */
function lienJobs(settings, jobs){
  const on = obj(obj(settings).jobs);
  return arr(jobs).filter(function(p){ const v = on[s(p.id)]; return v === true || !!(v && typeof v === 'object' && v.on !== false); }).map(function(p){ return { pid: s(p.id), job: s(p.name) }; });
}
/* pay waits for the signed waiver: { hold: bool, why } for one approved invoice */
function lienHoldFor(inv, settings, waivers){
  const pid = s(inv && inv.pid); if (!pid) return { hold: false };
  const v = obj(obj(settings).jobs)[pid]; if (!(v === true || (v && typeof v === 'object' && v.on !== false))) return { hold: false };
  const w = arr(waivers).find(function(x){ return s(x.id) === 'LWc_' + s(inv.id); });
  if (w && /^(signed|uploaded)$/.test(s(w.status))) return { hold: false, signed: true };
  return { hold: true, why: 'waiting for the signed lien waiver' };
}

/* ── the store (deps: tests replace them) ── */
const D = {
  read: async function(){ return obj(await require('../bid-inbox.js')._lib.kvGet(KEY)); },
  cas: function(fn){ return require('../bid-inbox.js')._lib.kvCas(KEY, fn); },
  lienSettings: async function(){ try { const C = require('../portal.js')._core; let v = (await C.kvRead(['gc_lien_settings'])).gc_lien_settings; return obj(v); } catch (e) { return {}; } }
};
async function overrides(){ try { return await D.read(); } catch (e) { return {}; } }
/* an admin's override (or taking it back) — logged; the caller checks the role */
async function setOverride(sub, exp, on, who, why){
  const at = new Date().toISOString(); let out = null;
  await D.cas(function(v){
    const y = obj(v); y.coi = obj(y.coi); y.log = arr(y.log);
    if (on) y.coi[s(sub.id)] = { exp: ymd(exp), by: low(who.email), name: s(who.name) || low(who.email), at: at, why: s(why).slice(0, 300) };
    else if (y.coi[s(sub.id)]) { y.archived = arr(y.archived).concat([Object.assign({}, y.coi[s(sub.id)], { subId: s(sub.id), endedAt: at, endedBy: low(who.email) })]).slice(-500); delete y.coi[s(sub.id)]; }
    y.log = y.log.concat([{ at: at, subId: s(sub.id), sub: s(sub.company || sub.name), exp: ymd(exp), on: !!on, by: low(who.email), why: s(why).slice(0, 300) }]).slice(-500);
    out = y; return y;
  });
  return out;
}
/* the sub portal's home: { coi: { exp, jobs:[names], overridden } | null, lien: [{ pid, job }] } — this sub's own jobs only */
async function forPartner(ctx){
  const out = { coi: null, lien: [] };
  try { const st = state(ctx.sub, arr(ctx.data && ctx.data.projects), await overrides()); if (st) out.coi = { exp: st.exp, jobs: st.jobs.filter(function(j){ return arr(ctx.jobs).some(function(p){ return s(p.id) === j.pid; }); }).map(function(j){ return j.name; }), held: st.blocked }; } catch (e) {}
  try { out.lien = lienJobs(await D.lienSettings(), ctx.jobs); } catch (e) {}
  return out;
}
/* throws when this sub may not get a NEW schedule date */
async function schedGuard(sub, projects, lang, Fail){
  const st = state(sub, projects, await overrides());
  if (st && st.blocked) throw Fail(403, schedMsg(lang, st.exp), { coiHold: true });
}
module.exports = { KEY, D, coiExp, activeJob, onJob, coiHold, overrideFor, state, schedMsg, lienJobs, lienHoldFor, overrides, setOverride, forPartner, schedGuard, todayCentral };
