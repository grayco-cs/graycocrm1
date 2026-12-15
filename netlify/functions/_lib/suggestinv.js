/* ============================================================================
   GrayCo — 📨 SUGGESTED INVITES for a bid-portal job (patch SUGGESTINV).   netlify/functions/_lib/suggestinv.js

   Owner: when a job is on the bid portal, the CRM puts the invite list together and a person sends it with ONE click.
   "dont auto email yet maybe one day" — NOTHING here sends, schedules or saves anything. It only reads and ranks; the send is the
   existing invite path on a person's click (the CRM: bid-hub op invite · the bid site: subportal invite-send), so INVITEHOLD
   (6 PM – 7 AM → 7:00 AM), the sub-notice quiet hours, SUBBLOCK, ⛔ Do not use, the permit-office / rental rule and the send log
   all apply exactly as they do for any other invite.

   Who is suggested (one row per company — its main person; a company with anyone already invited is left out):
     · an approved, active sub (the invite picker's list — bid-hub subsList: ⛔ Do not use, ⛔ blocked, unapproved sign-ups,
       permit offices / rental vendors are already out; a CRM record marked inactive / archived is left out here)
     · one of its trades IS one of the job's trades (whole trades, /invite-fit.js — the same rule as "Invite all")
     · its service area covers where the job is (city / county / state — /trades-core.js areaFit); a sub with no area on file is
       still suggested but NOT ticked ("no service area on file"); one whose area does NOT cover the job is left out (counted)
     · not already invited to this job
     · a licensed trade (Electrical, HVAC, new-construction Plumbing) with no license on file → "⚠ License needed", NOT ticked.
       With claude/tradelic merged the picker rows carry licNeeded (the papers / CRM files / bid-site documents rule); without it, a
       row's own license fields (license / licenses) are read.
   Ranked: ⭐ favorites (the ⭐ Preferred flag — always ticked unless they need a license; owner 12/10), then awards, then bids on past
   bid jobs, then "in their area" before "no area on file", then the name.

   build(job, pool, o) → { jobTrades, rows, counts, plans, hold }   (pure — the tests call it directly)
     pool: the invite picker's rows (bid-hub subsList); o: { recOf(row) → the CRM record | null, userOf(row) → the bid-site account | null,
       history: { <email>: { bids, awards } }, licRule: bool (tradelic's licNeeded present), plans: number, hold: { held, sendsAt } }
   mayRole(text) → true for admin / owner / executive / office / estimator / PM / APM (by role words, never a name)
   ========================================================================== */
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function IV(){ return require('./invitable.js'); }
function TC(){ return require('./trades.js'); }

/* who may see / use the list — the people who invite subs today (the send path checks again on its own) */
const ROLE_RX = /\b(admin|administrator|owner|exec|executive|office|estimat\w*|pm|apm|project manager|assistant project manager|asst\.? project manager)\b/;
function mayRole(text){ const t = low(text); if (!t || /\bmarketing\b/.test(t) && !/\b(admin|owner)\b/.test(t)) return false; return ROLE_RX.test(t); }

/* the job's trades, as typed (for the "why" words) */
function jobTradeNames(job){
  const seen = {}, out = [];
  const put = v => { const t = s(v && typeof v === 'object' ? (v.trade || v.name) : v); if (t && !seen[low(t)]) { seen[low(t)] = 1; out.push(t); } };
  const ts = job && job.tradesSought;
  (Array.isArray(ts) ? ts : s(ts).split(/\s*[,;\n]\s*/)).forEach(put);
  arr(job && job.tradeScopes).forEach(x => put(x && x.trade));
  return out;
}
/* where the job is, in words: "Collierville, Shelby County, TN" */
function placeOf(job){
  const j = job || {}, bits = [s(j.city), s(j.county) && !/county/i.test(s(j.county)) ? s(j.county) + ' County' : s(j.county), s(j.state)].filter(Boolean);
  if (bits.length) return bits.join(', ');
  const a = s(j.address || j.jobAddress || j.location); const m = /,\s*([^,]+?),?\s+([A-Z]{2})\b/.exec(a);
  return m ? m[1] + ', ' + m[2] : a.split(',').slice(-2).join(',').trim();
}
const STATE_RX = /\b(inactive|archived|deleted|retired|closed|out of business|do not use)\b/i;
function inactive(rec){ const r = rec || {}; return r.active === false || r.archived === true || !!s(r.archivedAt) || !!s(r.deletedAt) || STATE_RX.test(s(r.status)) || STATE_RX.test(s(r.subStatus)); }

/* the sub's service area (the CRM record's + the bid-site account's) vs the job → 'in' | 'out' | 'unknown' */
function areaOf(job, rec, u, vocab){
  const pa = rec && rec.portal && typeof rec.portal === 'object' ? rec.portal : {};
  const prof = { serviceArea: s((u && u.serviceArea) || (rec && (rec.serviceArea || rec.area)) || pa.serviceArea), serviceAreas: arr(u && u.serviceAreas).concat(arr(pa.serviceAreas)),
    travelMiles: (u && u.travelMiles) || pa.travelMiles, travelFrom: (u && u.travelFrom) || pa.travelFrom, businessCity: s(u && u.businessCity) || s(rec && rec.city), businessState: s(u && u.businessState) || s(rec && rec.state) };
  try { return TC().areaFit(job, prof, vocab || {}); } catch (e) { return 'unknown'; }
}

/* licensed trades (fallback when tradelic is not merged): the sub's own trade words that hit the job */
function licFallback(hitTrades, row){
  const need = [];
  hitTrades.forEach(t => { const w = low(t);
    if (/\belectric/.test(w) && need.indexOf('Electrical') < 0) need.push('Electrical');
    if (/\b(hvac|mechanical|heating|cooling|air condition)/.test(w) && need.indexOf('HVAC') < 0) need.push('HVAC');
    if (/plumb/.test(w) && /new\s*construction|\bnew\b/.test(w) && need.indexOf('Plumbing — new construction') < 0) need.push('Plumbing — new construction'); });
  if (!need.length) return [];
  const has = s(row.license) || s(row.licenses) || s(row.licenseNumbers) || arr(row.licenseItems).length;
  return has ? [] : need;
}

function build(job, pool, o){
  o = o || {}; job = job || {};
  const names = jobTradeNames(job), want = names.map(low);
  const recOf = typeof o.recOf === 'function' ? o.recOf : () => null, userOf = typeof o.userOf === 'function' ? o.userOf : () => null;
  const hist = o.history && typeof o.history === 'object' ? o.history : {};
  const counts = { pool: 0, trade: 0, area: 0, invited: 0, inactive: 0, people: 0, license: 0 };
  const rows0 = arr(pool).filter(x => x && x.email && !x.dupOf && !x.noInvite && x.flag !== 'dnu' && !x.unapproved && !/@grayco-cs\.com$/i.test(String(x.email)));   /* patch INVONCE: approved subs only, never staff */
  counts.pool = rows0.length;
  /* a company: its rows (coId; a bid-site account alone is its own) */
  const cos = {}, order = [];
  rows0.forEach(x => { const k = s(x.coId || x.crmId) || 'e:' + low(x.email); if (!cos[k]) { cos[k] = []; order.push(k); } cos[k].push(x); });
  const out = [];
  if (!want.length) return { jobTrades: names, rows: out, counts, plans: o.plans, hold: o.hold || null, place: placeOf(job), noTrades: true };
  order.forEach(k => {
    const list = cos[k];
    if (list.some(x => x.invited)) { counts.invited++; return; }
    const main = list.filter(x => !x.contactOf)[0] || list[0];
    if (list.length > 1) counts.people += list.length - 1;
    const rec = recOf(main), u = userOf(main);
    if (inactive(rec) || (u && (u.approved === false || u.active === false || u.archivedAt))) { counts.inactive++; return; }
    const subTrades = []; list.forEach(x => arr(x.trades).concat([x.trade]).forEach(t => { t = s(t); if (t && subTrades.map(low).indexOf(low(t)) < 0) subTrades.push(t); }));
    if (!(IV().strictHit || IV().tradeHit)(subTrades, want)) { counts.trade++; return; }   /* patch INVONCE: strict trade match */
    const hitJob = names.filter(t => (IV().strictHit || IV().tradeHit)(subTrades, [t]));
    const hitSub = subTrades.filter(t => (IV().strictHit || IV().tradeHit)([t], want));
    const area = areaOf(job, rec, u, o.vocab);
    if (area === 'out') { counts.area++; return; }
    /* ⚠ a licensed trade without a license on file */
    let lic = [];
    if (o.licRule) {
      const need = arr(main.licNeeded).concat(...list.map(x => arr(x.licNeeded)));
      const lab = Array.from(new Set(need)).map(id => { try { return TC().label(id, 'en') || id; } catch (e) { return id; } });
      lic = lab.filter(l => IV().tradeHit([l], want));
    } else lic = licFallback(hitSub, Object.assign({}, rec || {}, main, { licenses: s(main.licenses) || s(u && u.licenseNumbers) }));
    if (lic.length) counts.license++;
    const emails = list.map(x => low(x.email)).concat(...list.map(x => arr(x.alsoEmails).map(low)));
    const h = emails.reduce((a, e) => { const v = hist[e] || {}; a.bids += +v.bids || 0; a.awards += +v.awards || 0; return a; }, { bids: 0, awards: 0 });
    const fav = list.some(x => low(x.flag) === 'preferred');   /* ⭐ a favorite (the ⭐ Preferred flag) — first, and ticked unless it needs a license */
    const why = [hitJob.join(', ') || hitSub.join(', '), area === 'in' ? 'serves ' + (placeOf(job) || 'the job\'s area') : 'no service area on file'];
    if (fav) why.unshift('⭐ favorite');
    if (h.awards) why.push('🏆 ' + h.awards + ' award' + (h.awards === 1 ? '' : 's')); else if (h.bids) why.push(h.bids + ' past bid' + (h.bids === 1 ? '' : 's'));
    const coName = s(main.company) || s(main.name) || low(main.email);
    out.push({ email: low(main.email), company: coName, name: (n => low(n) === low(coName) ? '' : n)(s(main.person || main.contact || (main.name !== main.company ? main.name : ''))), trades: hitSub.slice(0, 4),
      jobTrades: hitJob, area, flag: fav ? 'preferred' : s(main.flag), fav, crmId: s(main.crmId) || undefined, onBidSite: !!main.onBidSite, lang: main.lang === 'es' ? 'es' : 'en', bids: h.bids, awards: h.awards,
      license: lic.length ? lic : undefined, licenseText: lic.length ? '⚠ License needed — ' + lic.join(', ') : undefined, tick: !lic.length && (fav || area === 'in'), why: why.join(' • '), people: list.length > 1 ? list.length : undefined });
  });
  out.sort((a, b) => (a.fav ? 0 : 1) - (b.fav ? 0 : 1) || b.awards - a.awards || b.bids - a.bids || (a.flag === 'preferred' ? 0 : 1) - (b.flag === 'preferred' ? 0 : 1) || (a.area === 'in' ? 0 : 1) - (b.area === 'in' ? 0 : 1) || (a.license ? 1 : 0) - (b.license ? 1 : 0) || a.company.localeCompare(b.company));
  return { jobTrades: names, rows: out.slice(0, 300), counts, plans: o.plans, hold: o.hold || null, place: placeOf(job) };
}

/* past bids / awards per e-mail from the bid-site bid rows (and the e-mailed bids GrayCo logged) */
function history(bidRows, mailRecs, awardOf){
  const h = {}, jobsOf = {};
  const add = (e, job, aw) => { e = low(e); if (!e || e.indexOf('@') < 0) return; const o = h[e] || (h[e] = { bids: 0, awards: 0 }); const k = e + '|' + s(job);
    if (!jobsOf[k]) { jobsOf[k] = 1; o.bids++; } if (aw && !jobsOf[k + '|aw']) { jobsOf[k + '|aw'] = 1; o.awards++; } };
  arr(bidRows).forEach(r => { const d = (r && r.data) || {}; if (d.withdrawn === true || d.archivedAt || d.deletedAt) return; let aw = false; try { aw = !!(awardOf && awardOf(d)); } catch (e) { aw = false; }
    [d.userEmail, d.contactEmail].forEach(e => add(e, d.jobId || (r && r.job_id), aw)); });
  arr(mailRecs).forEach(x => { if (!x) return; const e = low((x.sub && x.sub.email) || x.fromEmail || x.from); const m = /<([^>]+)>/.exec(e); add(m ? m[1] : e, x.jobId, !!x.awarded); });
  return h;
}

module.exports = { build, history, mayRole, jobTradeNames, placeOf, inactive, areaOf, licFallback };
