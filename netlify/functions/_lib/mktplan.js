/* netlify/functions/_lib/mktplan.js — patch MKTPLAN: 📅 the monthly content plan, the marketing photo pool, Facebook auto-posting of
   approved days, day-of-week ad budget suggestions, the Marketing Manager's jobs + Google LSA leads view, marketing To-Do routing.

   Owner (12/17): "Malcolm needs to see LSA leads and current jobs we are in with current photos … our marketing agents … use those photos —
   only beautiful, perfect photos of finished work — and give a couple options for admin to approve … first couple days of every month make
   30 days of posts … we can edit, change, delete, and make for future jobs … all our posts automated every day on Facebook … change how
   much we're spending daily on better days … whatever our marketing agent suggests."
   Owner correction (12/17): the Marketing Manager sees ALL jobs (active, finished, closed) and ALL their photos (still no money). Only the
   best finished photos are posted; a before photo only next to a finished photo of the same job (before / after). ALL marketing To-Dos and
   approvals go to the Marketing Manager first; the Owners / admins get them after 3 days without action. He reviews and picks first; an
   admin's ✅ is still needed before anything posts, and budget changes still need an admin's ✅.

   1. PHOTO POOL (photoPool): a photo is ELIGIBLE for a post when its job's "OK to use photos in marketing" is on (jobPhotoOk: the job's
      own switch, Marketing doc perms.job_<id>.marketing, when set; else ON for residential and OFF for commercial / GC jobs), it shows no
      damage, and it is either ⭐ Use for marketing (the Media library's existing ⭐ Best of flag, media.ph_<photo id>.best — a person picked
      it; never a progress / before photo) or finished work (GrayCo Photos tag "After" / AI stage "final") whose AI marketing read says sharp, well lit, no face, no readable
      house number / plate and showcase ≥ 0.6. Finished photos without that read are CANDIDATES (shown for a ⭐, never used by themselves).
      Before photos (tag "Before" / AI "before") only ever go into a before / after option with an eligible finished photo of the same job.
   2. THE PLAN (gc_kv "gc_mkt_plan".months[YYYY-MM]): drafted on the 1st (server, hourly function; once) for the NEXT month — every day
      2–3 options (photo or photo set, caption, hashtags, call to action). Captions are built from facts only (service, city, materials the
      AI tag saw, a generic home-care tip) and checked by truthProblems() + the address / customer-name guard: no prices, offers, reviews,
      ratings, awards, guarantees, licenses, years in business, customer names or addresses. With ANTHROPIC_API_KEY the app's AI helper
      (_lib/ai.js) rewrites the template captions a few days per run; a rewrite that fails the checks is thrown away.
      The Marketing Manager gets the "📅 Next month's posts — review" To-Do first; he picks / edits / swaps / deletes / adds (also "for a
      future job" placeholders, which make a 📷 To-Do for him) and taps "Send to admins". Admins (or anyone after 3 days) approve: only an
      admin's "✅ Approve month" turns picked days into approved Facebook posts (gc_mkt_v1 posts mp_<date>, networks facebook), posted at
      the day's time by the existing scheduled_posts run (mkt-scheduled.js → _lib/social.js; not connected → the Ready-to-post To-Do).
      A change after approval takes that day's approval back (the post is withdrawn until an admin approves again). A post is made once per
      day (mp_<date>); a posted day is never posted again. A failed post rings the admins' 🔔.
   3. AD BUDGET BY DAY (adDays, weekly on Monday): from the Dashboard's own marketing leads (mkttrends.loadInput/build) per channel
      (Google LSA, Google Ads) — leads and won jobs per weekday, cost per won job where spend exists → "Raise Tue/Wed to $X, lower Sun to $Y".
      A card for admins; nothing changes until an admin taps ✅ Apply. LSA with the Google Ads connection → each morning that weekday's
      daily budget is set through the API (inside the 📈 Trends safety rules: max %, weekly cap, data-entry mode); otherwise the exact
      numbers to set by hand. ⏹ Stop puts the base budget back. Never automatic.
   4. MARKETING VIEW (mmView): every job (active, finished, closed) as a marketing projection — service, city, street without the house
      number, status, its newest photos — and the Google LSA leads (date, job type, call / message, city, rating, stage). No customer name,
      phone, e-mail; no contract, invoice, payment, payroll, charge or price.
   5. ROUTING (addTask / sweepTasks): a marketing To-Do goes to the Marketing Manager(s); not done after 3 days (day 4) → the admins get it
      too. No active Marketing Manager → the admins at once.
   Never messages a customer. No browser timer (the hourly job is a Netlify scheduled function). */
'use strict';
const KEY = 'gc_mkt_plan';
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ESC_MS = 3 * 864e5;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function clip(v, n){ return s(v).slice(0, n); }
function money(n){ return '$' + Math.round(+n || 0).toLocaleString('en-US'); }

/* ── the outside world (tests swap it) ── */
function L(){ return require('../bid-inbox.js')._lib; }
const D = {
  now: function(){ return Date.now(); },
  M: function(){ return require('./mkt.js'); },
  kvGet: function(k){ return L().kvGet(k); },
  kvCas: function(k, f){ return L().kvCas(k, f); },
  ai: function(){ return require('./ai.js'); },
  bell: function(to, o){ return require('./stafftext.js').bell(to, o); },
  people: function(){ return require('./mmmsg.js')._D.people(); },
  todos: function(f){ return require('../portal.js')._core.kvListUpdate('gc_office_tasks', f); },
  todoList: async function(){ const v = await require('../portal.js')._core.kvListRead('gc_office_tasks'); return arr(v && v.list); },
  isOn: function(k){ return require('./automations.js').isOn(k); },
  isPaused: async function(){ try { return await require('./pause.js').isPaused({ fresh: true }); } catch (e) { return true; } },
  social: function(){ try { return require('./social.js').status(); } catch (e) { return {}; } },
  T: function(){ return require('./mkttrends.js'); },
  CC: function(){ return require('./cc-photos.js'); },
  inbox: function(){ return L().kvGet('gc_lead_inbox'); },
  fetch: function(u, o){ return globalThis.fetch(u, o); },
  signMany: async function(refs){ const M = D.M(), out = {}; for (const r of refs) { try { out[r] = await M.signRef(r, 3600); } catch (e) { out[r] = ''; } } return out; }
};

/* ── Memphis time ── */
function ctParts(ms){
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = {}; f.formatToParts(new Date(ms)).forEach(function(x){ p[x.type] = x.value; });
  const day = p.year + '-' + p.month + '-' + p.day;
  return { day: day, h: (+p.hour) % 24, m: +p.minute, dow: new Date(day + 'T12:00:00Z').getUTCDay() };
}
function ctDay(ms){ return ctParts(ms).day; }
/* "YYYY-MM-DD" + "HH:MM" Central → ISO (handles CST / CDT) */
function ctIso(ymd, hm){
  const t = /^(\d{1,2}):(\d{2})$/.exec(s(hm)) || [0, 11, 0], h = +t[1], m = +t[2];
  let g = Date.parse(ymd + 'T00:00:00Z') + (h + 6) * 3600e3 + m * 60e3;
  for (let i = 0; i < 3; i++) { const p = ctParts(g); const dd = p.day === ymd ? 0 : (p.day > ymd ? 1440 : -1440); const diff = dd + p.h * 60 + p.m - (h * 60 + m); if (!diff) break; g -= diff * 60e3; }
  return new Date(g).toISOString();
}
function nextMonth(ym){ const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return m === 12 ? (y + 1) + '-01' : y + '-' + ('0' + (m + 1)).slice(-2); }
function daysOf(ym){ const y = +ym.slice(0, 4), m = +ym.slice(5, 7), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), out = []; for (let d = 1; d <= n; d++) out.push(ym + '-' + ('0' + d).slice(-2)); return out; }
function dowOf(ymd){ return new Date(ymd + 'T12:00:00Z').getUTCDay(); }

/* ── jobs: OK to use photos in marketing ── */
function isCommercialJob(p){
  if (!p) return false;
  if (p.gcJob === true || p.hiredByGc === true || low(p.hiredBy) === 'gc' || p.isCommercial === true || p.commercial === true || /^com/i.test(s(p.jobType))) return true;
  if (/^res/i.test(s(p.jobType)) && p.gcJob !== true) return false;
  return /commercial|industrial|tenant|\bti\b|government|municipal|church|school|warehouse|retail|office build|new construction|general contractor|\bgc\b/i.test([p.type, p.projectType, p.customerType, p.division, p.sector, p.market].map(s).join(' '));
}
/* → { ok, why, explicit, commercial } — the switch when someone set it; else residential ON, commercial / GC OFF */
function jobPhotoOk(doc, p){
  if (!p) return { ok: false, why: 'no job', explicit: false };
  const r = obj(doc && doc.perms && doc.perms['job_' + s(p.id)]), com = isCommercialJob(p);
  if (!r.del && typeof r.marketing === 'boolean') return { ok: r.marketing, why: r.marketing ? 'turned on' : 'turned off', explicit: true, commercial: com };
  if (p.marketingOptOut === true || p.noMarketing === true || p.mktOptOut === true || p.marketingOk === false || p.mktPhotoOk === false) return { ok: false, why: 'the customer said no', explicit: true, commercial: com };
  if (p.marketingOk === true || p.mktPhotoOk === true) return { ok: true, why: 'turned on', explicit: true, commercial: com };
  return com ? { ok: false, why: 'commercial / GC job — off unless turned on', explicit: false, commercial: true } : { ok: true, why: 'residential — on by default', explicit: false, commercial: false };
}
function liveJobs(projects, deleted){
  const del = {}; arr(deleted).forEach(function(x){ del[s(x && (x.id || x))] = 1; });
  return arr(projects).filter(function(p){ return p && p.id && p.deleted !== true && !p.archivedPurge && !del[s(p.id)]; });
}
function svcOf(p){ try { return require('./soc-content.js').serviceOf(p) || ''; } catch (e) { return ''; } }
function cityOf(p){ const a = s(p && (p.address || p.jobAddress)).split(','); return s(p && p.city) || s(a[1]).replace(/\b(TN|MS|AR)\b.*$/i, '').trim(); }
function streetName(a){ return s(a).split(',')[0].replace(/^\s*\d+[A-Za-z]?\s+/, '').trim(); }

/* ── 1. the photo pool ── */
function qualityOk(q){ return !!q && q.sharp !== false && q.lit !== false && !q.faces && !q.plates && (q.showcase == null || q.showcase >= 0.6); }
/* o = { projects, deleted, photos (gc_photos records), doc (marketing doc), tags (gc_photo_ai map), cc: [{ id, jobId, ref, thumbRef, tag, at }] }
   → { eligible, before, candidates, byId } — each photo { id (media id), photoId, src, ref, thumbRef, jobId, at, starred, finished, stage, mk } */
function photoPool(o){
  o = o || {}; const doc = o.doc || {}, tags = obj(o.tags), media = obj(doc.media);
  const jobs = {}; liveJobs(o.projects, o.deleted).forEach(function(p){ jobs[s(p.id)] = p; });
  const okJob = {}; Object.keys(jobs).forEach(function(id){ okJob[id] = jobPhotoOk(doc, jobs[id]).ok; });
  const all = [];
  arr(o.photos).forEach(function(r){
    if (!r || r.deleted === true || r.source === 'ccflag' || !s(r.ref) || /\.(mp4|mov|webm|pdf)$/i.test(s(r.ref))) return;
    all.push({ id: 'ph_' + s(r.id), photoId: s(r.id), src: r.source === 'companycam' ? 'CompanyCam' : 'GrayCo Photos', ref: s(r.ref), thumbRef: s(r.thumbRef || r.ref), jobId: s(r.jobId), at: s(r.at || r.takenAt || r.addedAt), tag: s(r.tag), t: obj(tags[s(r.id)]) });
  });
  arr(o.cc).forEach(function(c){ if (!c || !s(c.ref)) return; all.push({ id: 'ph_cc_' + s(c.id), photoId: 'cc_' + s(c.id), src: 'CompanyCam', ref: s(c.ref), thumbRef: s(c.thumbRef || c.ref), jobId: s(c.jobId), at: s(c.at), tag: s(c.tag), t: obj(tags['cc:' + s(c.id)]) }); });
  const out = { eligible: [], before: [], candidates: [], byId: {} };
  all.forEach(function(x){
    const m = obj(media[x.id]), t = x.t; delete x.t;
    if (!jobs[x.jobId]) return;
    x.starred = m.best === true && !m.del; x.stage = s(t.stage); x.mk = t.mk || null; x.damage = arr(t.damage).length > 0 || x.tag === 'Damage';
    x.finished = x.tag === 'After' || x.stage === 'final';
    x.isBefore = !x.finished && x.tag !== 'Damage' && (x.tag === 'Before' || x.stage === 'before');   /* a photo tagged Damage is never a before photo in a post */
    x.inProgress = !x.finished && (x.tag === 'During' || x.tag === 'Punch' || /tear-off|decking|underlayment|dry-in|install|progress|punch/.test(x.stage));   /* a ⭐ never makes a progress photo "finished work" */
    x.jobOk = !!okJob[x.jobId];
    out.byId[x.id] = x;
    if (!x.jobOk) return;
    if (x.isBefore) { if (!(x.mk && (x.mk.faces || x.mk.plates))) out.before.push(x); return; }
    if (x.damage) return;
    if ((x.starred && !x.inProgress) || (x.finished && qualityOk(x.mk))) { x.eligible = true; out.eligible.push(x); }
    else if (x.finished) out.candidates.push(x);
  });
  const score = function(x){ return (x.starred ? 2 : 0) + (x.mk && x.mk.showcase != null ? x.mk.showcase : 0.5); };
  out.eligible.sort(function(a, b){ return score(b) - score(a) || (a.at < b.at ? 1 : -1); });
  out.candidates.sort(function(a, b){ return a.at < b.at ? 1 : -1; });
  out.before.sort(function(a, b){ return a.at < b.at ? -1 : 1; });
  return out;
}
/* is this option's photo set allowed? (eligible finished photos; a before photo only with an eligible finished one of the same job) */
function photosAllowed(photos, pool){
  photos = arr(photos); if (!photos.length) return { ok: true };
  const by = pool.byId, el = {}; pool.eligible.forEach(function(x){ el[x.id] = 1; });
  const befores = photos.filter(function(p){ const x = by[s(p.id)]; return x && x.isBefore; });
  const bad = photos.filter(function(p){ const x = by[s(p.id)]; return !x || !x.jobOk || (!el[x.id] && !x.isBefore); });
  if (bad.length) return { ok: false, why: 'A photo is not on the marketing list (not ⭐ / not a great finished photo, or its job is not OK for marketing).' };
  if (befores.length) {
    const okB = befores.every(function(b){ const jb = by[s(b.id)].jobId; return photos.some(function(p){ const x = by[s(p.id)]; return x && el[x.id] && x.jobId === jb; }); });
    if (!okB) return { ok: false, why: 'A before photo can only be posted next to a finished photo of the same job.' };
  }
  return { ok: true };
}

/* ── 2. captions: truthful, from facts only ── */
const BAD = [
  [/\$\s?\d|\b\d+\s?(?:%|percent)\b|\bdollars?\b|\bprices?\b|\bpricing\b|\bcheap|\bdiscount|\bdeals?\b|\bsale\b|\bfree\b|\bfinanc|\bcoupon|\bpromo/i, 'a price or an offer'],
  [/\breviews?\b|\brated\b|\bstars?\b|★|⭐|\bawards?\b|\baward-winning\b|#1\b|\bnumber one\b|\bbest in\b|\btop[- ]rated\b|\bwinner\b|\bvoted\b|\btestimonial/i, 'a review, rating or award'],
  [/\bguarantee|\bwarrant(?:y|ies|ied)\b|\blicensed\b|\binsured\b|\bbonded\b|\bcertified\b|\byears? (?:of )?(?:experience|in business)\b|\bsince (?:19|20)\d\d\b|\bfamily[- ]owned\b|\bA\+|\bBBB\b|\bcheapest\b|\blowest\b|\bfastest\b|\bonly company\b/i, 'a claim we have not checked'],
  [/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b|[^\s@]+@[^\s@]+\.[a-z]{2,}/i, 'a phone number or e-mail']
];
function truthProblems(text, ctx){
  ctx = ctx || {}; const t = s(text), out = [];
  BAD.forEach(function(b){ if (b[0].test(t)) out.push('Has ' + b[1] + '.'); });
  try { require('./soc-content.js').problems(t, { addresses: arr(ctx.addresses), names: arr(ctx.names) }).forEach(function(p){ out.push(p.l); }); } catch (e) {}
  return out;
}
const SVC = { roofing: ['roof', 'roof', ['#Roofing', '#NewRoof']], remodel: ['remodel', 'remodel', ['#Remodel', '#HomeRenovation']], restoration: ['restoration project', 'repair', ['#Restoration', '#HomeRepair']],
  commercial: ['commercial project', 'project', ['#CommercialConstruction']], '': ['project', 'project', ['#Construction']] };
const SHOW = ['Finished {svc} in {city}. {mat}Proud of how this one came together.', 'Another {svc} wrapped up in {city}. {mat}Thanks to our crew for the careful work.', 'Here is a finished {svc} from {city}. {mat}'];
const SET = ['A few more looks at a finished {svc} in {city}. {mat}', 'Some views of a {svc} our crew finished in {city}. {mat}'];
const BA = ['Before and after: a {svc} in {city}. {mat}Same home, finished work.', 'From before to finished — a {svc} in {city}. {mat}'];
const TIPS = ['Tip: after a storm, look at your roof from the ground for missing or lifted shingles. Please do not climb up yourself.', 'Tip: keep gutters clear so rain drains away from your roof and walls.',
  'Tip: a water stain on a ceiling usually means water is getting in somewhere above it. Have it looked at soon.', 'Tip: trim branches that hang over your roof so they do not rub the shingles.',
  'Tip: check the caulk around tubs and showers once a year and redo any that is cracked.', 'Tip: know where your main water shut-off is before you ever need it.',
  'Tip: keep attic vents clear so warm, damp air can get out.', 'Tip: planning a kitchen or bath remodel? Start by listing what bothers you most about the room today.',
  'Tip: after heavy rain, check your basement or crawl space for standing water.', 'Tip: take photos of your home now so you have a record if you ever need to show damage later.'];
const CTA = ['Planning a project? Send us a message.', 'Questions about your home? Message GrayCo and we will talk it through.', 'Thinking about a {short}? Reach out to GrayCo.', 'Learn more at grayco-cs.com.'];
function factsOf(job, photos, tags){
  const svc = svcOf(job), city = cityOf(job) || 'the Memphis area', mats = [];
  arr(photos).forEach(function(p){ arr(obj(tags[s(p.photoId)] || tags['cc:' + s(p.photoId).replace(/^cc_/, '')]).materials).forEach(function(m){ m = low(m); if (m && mats.indexOf(m) < 0 && mats.length < 3) mats.push(m); }); });
  return { svc: svc, city: city, mats: mats };
}
function fill(tpl, f){ const S = SVC[f.svc] || SVC['']; return tpl.replace('{svc}', S[0]).replace('{short}', S[1]).replace('{city}', f.city).replace('{mat}', f.mats.length ? 'Materials: ' + f.mats.join(', ') + '. ' : '').replace(/\s+$/, '').replace(/\s{2,}/g, ' '); }
function tagsFor(f){ const S = SVC[f.svc] || SVC[''], c = s(f.city).replace(/^the /i, '').replace(/ area$/i, '').replace(/[^A-Za-z]/g, ''); return ['#GrayCo', '#' + (c || 'Memphis')].concat(S[2]).filter(function(x, i, a){ return a.indexOf(x) === i; }); }
function caption(kind, f, i){
  if (kind === 'tip') return TIPS[i % TIPS.length] + (f.svc || f.city ? ' (Photo: a finished ' + (SVC[f.svc] || SVC[''])[0] + ' in ' + f.city + '.)' : '');
  const L0 = kind === 'set' ? SET : kind === 'beforeafter' ? BA : SHOW; return fill(L0[i % L0.length], f);
}
function postText(o){ return [s(o.caption), s(o.cta), arr(o.hashtags).join(' ')].filter(Boolean).join('\n\n'); }

/* ── 2b. draft a month (pure) ── */
function lite(x){ return { id: x.id, photoId: x.photoId, ref: x.ref, thumbRef: x.thumbRef, jobId: x.jobId, before: !!x.isBefore }; }
function draftMonth(month, pool, ctx){
  ctx = ctx || {}; const jobs = {}; arr(ctx.projects).forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  const tags = obj(ctx.tags), dates = daysOf(month), el = pool.eligible, used = {}, plan = { month: month, status: 'draft', createdAt: new Date(D.now()).toISOString(), by: 'Marketing agent', days: {} };
  const byJob = {}; el.forEach(function(x){ (byJob[x.jobId] = byJob[x.jobId] || []).push(x); });
  const pairs = []; Object.keys(byJob).forEach(function(j){ const b = pool.before.filter(function(x){ return x.jobId === j; }); if (b.length) pairs.push({ before: b[0], after: byJob[j][0] }); });
  let cur = 0, ci = 0;
  const fresh = function(di, today){ for (let k = 0; k < el.length; k++) { const x = el[(cur + k) % el.length]; if (today[x.jobId]) continue; if (used[x.id] != null && di - used[x.id] < 7 && el.length > 21) continue; cur = (cur + k + 1) % el.length; return x; } return el.length ? el[(cur++) % el.length] : null; };
  dates.forEach(function(d, di){
    const n = el.length >= 4 ? 3 : 2, today = {}, opts = [], rot = ['showcase', 'set', 'beforeafter', 'tip'];
    for (let k = 0; k < n; k++) {
      let kind = rot[(di + k) % 4], photos = [];
      if (kind === 'beforeafter') { const pr = pairs.filter(function(p){ return !today[p.after.jobId]; })[(di + k) % Math.max(1, pairs.length)]; if (pr) photos = [pr.before, pr.after]; else kind = 'showcase'; }
      if (kind === 'set') { const js = Object.keys(byJob).filter(function(j){ return byJob[j].length >= 2 && !today[j]; }); if (js.length) { const j = js[(di + k) % js.length]; photos = byJob[j].slice(0, 3); } else kind = 'showcase'; }
      if (kind === 'showcase' || kind === 'tip') { const x = fresh(di, today); if (x) photos = [x]; }
      photos.forEach(function(x){ today[x.jobId] = 1; used[x.id] = di; });
      const job = photos.length ? jobs[photos[photos.length - 1].jobId] : null, f = job ? factsOf(job, photos, tags) : { svc: '', city: 'the Memphis area', mats: [] };
      const o = { id: d.replace(/-/g, '') + '_' + 'abc'[k], kind: kind, photos: photos.map(lite), caption: photos.length || kind === 'tip' ? caption(kind, f, di + k) : caption('tip', { svc: '', city: '', mats: [] }, di + k),
        cta: fill(CTA[(ci++) % CTA.length], f), hashtags: tagsFor(f), src: 'template', needsPhoto: !photos.length };
      if (!photos.length) o.kind = 'tip';
      opts.push(o);
    }
    plan.days[d] = { date: d, time: timeFor(d, ctx.trendTimes), options: opts, pick: '', deleted: false, approved: false };
  });
  return plan;
}
function timeFor(ymd, tt){
  const dw = dowOf(ymd); tt = obj(tt);
  const hit = arr(tt.times).find(function(t){ return +t.d === dw; }); if (hit && tt.on !== false) return ('0' + (+hit.h)).slice(-2) + ':' + ('0' + (+hit.m || 0)).slice(-2);
  const soc = obj(tt.soc)[['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][dw]]; if (soc && tt.on !== false) return soc;
  return dw === 0 ? '14:00' : dw === 6 ? '10:00' : '11:00';
}

/* ── the store ── */
async function store(){ const v = await D.kvGet(KEY); const o = obj(v); o.months = obj(o.months); o.ads = obj(o.ads); o.tasks = obj(o.tasks); o.belled = obj(o.belled); return o; }
async function change(f){ let res; await D.kvCas(KEY, function(v){ v = obj(v); v.months = obj(v.months); v.ads = obj(v.ads); v.tasks = obj(v.tasks); v.belled = obj(v.belled); res = f(v); return res === false ? undefined : v; }); return res; }

/* the CRM's records for the pool (CompanyCam photos only for jobs whose CompanyCam photos are ⭐ or tagged finished / before) */
async function loadPool(){
  const M = D.M();
  const [data, doc, tags] = await Promise.all([M.crmData(['projects', 'gc_photos', 'gc_deleted_projects', 'gc_photo_ai']), M.readDoc(), D.kvGet('gc_photo_ai').catch(function(){ return null; })]);
  const tmap = obj(obj(data.gc_photo_ai || tags).map), media = obj(doc.media), want = {};   /* patch POSTCAL: the photo tags are kept in gc_kv (_lib/phototag.js); they were read from the lead-inbox table, where there are none */
  Object.keys(tmap).forEach(function(k){ const t = tmap[k]; if (/^cc:/.test(k) && t && (t.stage === 'final' || t.stage === 'before') && s(t.jobId)) want[s(t.jobId)] = 1; });
  Object.keys(media).forEach(function(k){ const m = media[k]; if (/^ph_cc_/.test(k) && m && m.best && s(m.jobId)) want[s(m.jobId)] = 1; });
  const cc = []; let n = 0;
  for (const p of liveJobs(data.projects, data.gc_deleted_projects)) {
    if (!want[s(p.id)] || n >= 25) continue; n++;
    let ids = []; try { ids = D.CC().ccIdsOf(p); } catch (e) {}
    for (const cid of ids.slice(0, 2)) {
      let row = null; try { row = (await M.kvRow('ccidx:' + cid)).v; } catch (e) {} if (!row) { try { row = await D.kvGet('ccidx:' + cid); } catch (e) {} }   /* patch POSTCAL: kept in gc_kv too (_lib/cc-photos.js) */
      if (!row) continue;
      D.CC().unpackRow(row).forEach(function(x){ if (x.removed && !x.gpath) return; cc.push({ id: x.id, jobId: s(p.id), ref: x.gpath ? 'sb:crm-files/' + x.gpath : x.web, thumbRef: x.gthumb ? 'sb:crm-files/' + x.gthumb : (x.thumb || x.web), tag: x.tag, at: x.at ? new Date(x.at * 1000).toISOString() : '' }); });
    }
  }
  const pool = photoPool({ projects: data.projects, deleted: data.gc_deleted_projects, photos: data.gc_photos, doc: doc, tags: tmap, cc: cc });
  return { pool: pool, data: data, doc: doc, tags: tmap };
}

/* ── people + To-Dos ── */
async function whoIs(){
  const pp = await D.people(), MS = require('./mmmsg.js');
  return { mm: MS.managers(pp).map(function(m){ return { email: m.email, name: m.name }; }), admins: MS.admins(pp) };
}
function todoItem(id, p, label, note, extra){
  const at = new Date(D.now()).toISOString();
  return Object.assign({ id: id, kind: 'mkt_task', label: label, note: note, assignees: [low(p.email)], assignee: s(p.name) || p.email, personal: true, shared: false, prio: 'med', forMarketing: true, source: 'marketing',
    addedBy: 'Marketing (automatic)', addedAt: at, createdAt: at, updatedAt: at, done: false, go: { tab: 'marketing' } }, extra || {});
}
async function putTodos(items){
  if (!items.length) return 0; let added = 0;
  await D.todos(function(l){ const have = {}; l.forEach(function(t){ have[s(t.id)] = 1; }); const add = items.filter(function(t){ return !have[t.id]; }); added = add.length; return add.length ? { list: l.concat(add), check: function(x){ return add.every(function(a){ return x.some(function(y){ return y.id === a.id; }); }); } } : null; });
  return added;
}
/* a marketing To-Do: the Marketing Manager first; the admins after 3 days without action (sweepTasks) — or at once with no Marketing Manager */
async function addTask(t, ppl){
  ppl = ppl || await whoIs();
  const id = s(t.id), first = ppl.mm.length ? ppl.mm : ppl.admins, at = D.now();
  await putTodos(first.map(function(p){ return todoItem(id + '_' + low(p.email).replace(/[^a-z0-9]/g, ''), p, t.label, t.note, t.extra); }));
  await change(function(v){ if (v.tasks[id]) return false; v.tasks[id] = { id: id, label: clip(t.label, 200), note: clip(t.note, 600), at: new Date(at).toISOString(), escalateAt: new Date(at + ESC_MS).toISOString(), to: ppl.mm.length ? 'mm' : 'admins', escalated: !ppl.mm.length, extra: t.extra || null }; });
  return { to: ppl.mm.length ? 'mm' : 'admins', n: first.length };
}
/* a task counts as handled when any copy of it is done, or its own check says so (e.g. the month was approved) */
async function sweepTasks(o){
  o = o || {}; const v = await store(), nowMs = D.now(), list = await D.todoList(), ppl = o.ppl || await whoIs(), out = { escalated: [] };
  for (const id of Object.keys(v.tasks)) {
    const t = v.tasks[id]; if (t.escalated || t.closed) continue;
    const copies = list.filter(function(x){ return x && s(x.id).indexOf(id + '_') === 0; });
    const done = copies.some(function(x){ return x.done; }) || (o.isDone && o.isDone(t, v));
    if (done) { await change(function(w){ if (w.tasks[id]) w.tasks[id].closed = new Date(nowMs).toISOString(); }); continue; }
    if (nowMs < Date.parse(t.escalateAt)) continue;
    await putTodos(ppl.admins.map(function(p){ return todoItem(id + '_adm_' + low(p.email).replace(/[^a-z0-9]/g, ''), p, '⏫ ' + t.label, 'The Marketing Manager has not handled this in 3 days. ' + s(t.note), t.extra); }));
    await change(function(w){ if (w.tasks[id]) { w.tasks[id].escalated = true; w.tasks[id].escalatedAt = new Date(nowMs).toISOString(); } });
    out.escalated.push(id);
  }
  return out;
}

/* ── 2c. drafting + AI rewrite ── */
async function draftNext(o){
  o = o || {};
  const month = o.month || nextMonth(ctDay(D.now()).slice(0, 7));
  const v0 = await store(); if (v0.months[month] && !o.replace) return { month: month, already: true };
  if (v0.months[month] && /^(approved|changed)$/.test(v0.months[month].status)) return { month: month, already: true, error: 'That month is approved — change days one by one.' };
  const P = o.loaded || await loadPool();
  const plan = draftMonth(month, P.pool, { projects: P.data.projects, tags: P.tags, trendTimes: obj(obj(P.doc.cfg).main).trendTimes });
  await change(function(v){ if (v.months[month] && !o.replace) return false; v.months[month] = plan; archiveOld(v); });
  const t = await addTask({ id: 'mktplan_' + month, label: '📅 Next month\'s posts — review (' + month + ')', note: 'Marketing → 📅 Monthly plan: pick one option a day, edit, swap photos, delete or add posts, then tap "Send to admins". Nothing posts until an admin approves.', extra: { month: month } }, o.ppl);
  return { month: month, days: Object.keys(plan.days).length, options: Object.keys(plan.days).reduce(function(a, d){ return a + plan.days[d].options.length; }, 0), pool: P.pool.eligible.length, task: t };
}
function archiveOld(v){ const ks = Object.keys(v.months).sort(); ks.slice(0, Math.max(0, ks.length - 6)).forEach(function(k){ v.archive = obj(v.archive); v.archive[k] = { month: k, status: v.months[k].status, approvedAt: v.months[k].approvedAt, days: Object.keys(obj(v.months[k].days)).length }; delete v.months[k]; }); }   /* archive, never purge: a summary stays */
const AI_TOOL = { name: 'captions', description: 'Facebook captions for GrayCo Construction Services posts.', input_schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: {
  key: { type: 'string' }, caption: { type: 'string' }, cta: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } } }, required: ['key', 'caption'] } } }, required: ['items'] } };
const AI_RULES = 'You write short, warm Facebook captions for GrayCo Construction Services (roofing, remodeling, restoration around Memphis). Use ONLY the facts given for each post. ' +
  'Never invent anything: no prices, discounts, offers, financing, reviews, ratings, stars, awards, guarantees, warranties, licenses, insurance, years in business, rankings, customer names, street names or house numbers, phone numbers or e-mails. ' +
  'Do not name the customer. A city is fine. 1–3 sentences, plain words, at most one emoji. Call to action: one short line asking people to message GrayCo. 3–6 hashtags. Answer with the captions tool.';
async function polish(month, o){
  o = o || {}; const A = D.ai(); if (!A.ready()) return { skipped: 'no AI key' };
  const v = await store(), plan = v.months[month]; if (!plan || plan.status === 'approved') return { skipped: 'nothing to polish' };
  let data = o.data; if (!data) { try { data = await D.M().crmData(['projects', 'customers']); } catch (e) { data = {}; } }
  const jobs = {}; arr(data.projects).forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  const todo = [];
  Object.keys(plan.days).sort().forEach(function(d){ const day = plan.days[d]; if (day.deleted || todo.length >= (o.max || 12)) return; day.options.forEach(function(op){ if (op.src === 'template' && !op.aiTried && todo.length < (o.max || 12)) todo.push({ d: d, op: op }); }); });
  if (!todo.length) return { done: true };
  const facts = todo.map(function(x){ const j = x.op.photos.length ? jobs[x.op.photos[x.op.photos.length - 1].jobId] : null, f = j ? factsOf(j, x.op.photos, o.tags || {}) : { svc: '', city: 'the Memphis area', mats: [] };
    return { key: x.op.id, kind: x.op.kind, service: (SVC[f.svc] || SVC[''])[0], city: f.city, materials: f.mats, photos: x.op.photos.length, draft: x.op.caption }; });
  const r = await A.ask({ system: AI_RULES, content: [{ type: 'text', text: 'Rewrite these drafts. Facts as JSON:\n' + JSON.stringify(facts) }], tool: AI_TOOL, maxTokens: 3000, timeoutMs: 20000 });
  const items = r && r.ok && r.out && Array.isArray(r.out.items) ? r.out.items : [];
  let took = 0, refused = 0;
  await change(function(w){
    const pl = w.months[month]; if (!pl || pl.status === 'approved') return false;
    todo.forEach(function(x){
      const day = pl.days[x.d], op = day && day.options.find(function(y){ return y.id === x.op.id; }); if (!op || op.src !== 'template') return;
      op.aiTried = true;
      const it = items.find(function(y){ return y && s(y.key) === op.id; }); if (!it) return;
      const j = op.photos.length ? jobs[op.photos[op.photos.length - 1].jobId] : null, ctx = { addresses: j ? [s(j.address || j.jobAddress)] : [], names: j ? [s(j.client || j.customer || j.clientName)] : [] };
      const cap = clip(it.caption, 600), cta = clip(it.cta, 160) || op.cta, tags = arr(it.hashtags).map(function(h){ h = s(h).replace(/\s+/g, ''); return /^#[A-Za-z][A-Za-z0-9]{1,30}$/.test(h) ? h : ''; }).filter(Boolean).slice(0, 6);
      if (!cap || truthProblems([cap, cta, tags.join(' ')].join('\n'), ctx).length) { refused++; return; }
      op.caption = cap; op.cta = cta; if (tags.length >= 2) op.hashtags = tags; op.src = 'ai'; took++;
    });
  });
  return { tried: todo.length, took: took, refused: refused, why: r && !r.ok ? r.why : '' };
}

/* the posting run marks a post posted in the Marketing doc: the plan's day follows (a posted day never changes again) */
async function syncPosted(month){
  const v = await store(), pl = v.months[s(month)]; if (!pl) return 0;
  const ids = Object.keys(pl.days).filter(function(d){ return pl.days[d].postId && !pl.days[d].posted; }); if (!ids.length) return 0;
  let doc = {}; try { doc = await D.M().readDoc(); } catch (e) { return 0; }
  const done = ids.filter(function(d){ const p = obj(obj(doc.posts)[pl.days[d].postId]); return /^(posted|posting)$/.test(s(p.status)); }); if (!done.length) return 0;
  await change(function(w){ const x = w.months[s(month)]; if (!x) return false; done.forEach(function(d){ if (x.days[d]) { x.days[d].posted = true; x.days[d].postedAt = s(obj(obj(doc.posts)[x.days[d].postId]).postedAt); } }); });
  return done.length;
}
/* ── 2d. review actions (admin or the Marketing Manager; only an admin approves) ── */
function findDay(v, month, date){ const pl = v.months[s(month)]; const day = pl && pl.days[s(date)]; return { pl: pl, day: day }; }
function touch(pl, day, who){ day.editedAt = new Date(D.now()).toISOString(); day.editedBy = s(who && who.by); if (day.approved) { day.approved = false; day.changedAfter = true; pl.status = 'changed'; } }
async function act(op, b, who, o){
  o = o || {}; b = b || {}; const role = s(who && who.role), admin = role === 'admin', mm = role === 'marketing';
  if (!admin && !mm) return { ok: false, status: 403, error: 'The monthly plan is for the Marketing Manager and admins.' };
  const month = s(b.month), date = s(b.date);
  if (month && op !== 'send') { try { await syncPosted(month); } catch (e) {} }
  let P = null; const pool = async function(){ if (!P) P = o.loaded || await loadPool(); return P; };
  if (op === 'pick' || op === 'edit' || op === 'swap' || op === 'delete' || op === 'restore' || op === 'add' || op === 'del_option' || op === 'time' || op === 'pick_all') {
    let jobs = null, need = null;
    if (op === 'swap' || op === 'add') {
      const p = await pool(), photos = arr(b.photoIds).map(function(id){ return p.pool.byId[s(id)]; }).filter(Boolean).map(lite);
      if (arr(b.photoIds).length !== photos.length) return { ok: false, status: 400, error: 'That photo is not in the photo list any more.' };
      const ok = photosAllowed(photos, p.pool); if (!ok.ok) return { ok: false, status: 400, error: ok.why };
      need = photos; jobs = {}; arr(p.data.projects).forEach(function(x){ if (x && x.id) jobs[s(x.id)] = x; });
    }
    if (op === 'edit' || op === 'add') {
      const p = await pool(); jobs = jobs || {}; arr(p.data.projects).forEach(function(x){ if (x && x.id) jobs[s(x.id)] = x; });
    }
    let err = '';
    const res = await change(function(v){
      const f = findDay(v, month, date), pl = f.pl, day = f.day;
      if (!pl) { err = 'No plan for that month.'; return false; }
      if (op === 'pick_all') { let n = 0; Object.keys(pl.days).forEach(function(d){ const x = pl.days[d]; if (!x.deleted && !x.pick && x.options.length) { x.pick = x.options[0].id; n++; } }); pl.reviewedBy = s(who.by); return { n: n }; }
      if (!day) { err = 'No such day.'; return false; }
      if (day.posted) { err = 'That day already posted — it cannot change.'; return false; }
      const opn = day.options.find(function(x){ return x.id === s(b.optionId); });
      if (op === 'pick') { if (!opn) { err = 'No such option.'; return false; } day.pick = opn.id; touch(pl, day, who); }
      else if (op === 'time') { if (!/^\d{2}:\d{2}$/.test(s(b.time))) { err = 'Time as HH:MM.'; return false; } day.time = s(b.time); touch(pl, day, who); }
      else if (op === 'edit') {
        if (!opn) { err = 'No such option.'; return false; }
        const cap = clip(b.caption != null ? b.caption : opn.caption, 1500), cta = clip(b.cta != null ? b.cta : opn.cta, 200), tags = b.hashtags != null ? (Array.isArray(b.hashtags) ? b.hashtags : s(b.hashtags).split(/[\s,]+/)).map(function(h){ h = s(h); return h ? (h[0] === '#' ? h : '#' + h).replace(/[^#A-Za-z0-9]/g, '') : ''; }).filter(function(h){ return h.length > 1; }).slice(0, 10) : opn.hashtags;
        const j = opn.photos.length && jobs ? jobs[opn.photos[opn.photos.length - 1].jobId] : null;
        const pr = truthProblems([cap, cta, tags.join(' ')].join('\n'), { addresses: j ? [s(j.address || j.jobAddress)] : [], names: j ? [s(j.client || j.customer || j.clientName)] : [] });
        if (pr.length) { err = 'Not saved: ' + pr.join(' '); return false; }
        opn.caption = cap; opn.cta = cta; opn.hashtags = tags; opn.src = 'edited'; opn.editedBy = s(who.by); touch(pl, day, who);
      }
      else if (op === 'swap') { if (!opn) { err = 'No such option.'; return false; } opn.photos = need; opn.needsPhoto = !need.length; if (need.length === 2 && need[0].before) opn.kind = 'beforeafter'; else if (opn.kind === 'beforeafter') opn.kind = need.length > 1 ? 'set' : 'showcase'; touch(pl, day, who); }
      else if (op === 'del_option') { if (!opn) { err = 'No such option.'; return false; } day.options = day.options.filter(function(x){ return x.id !== opn.id; }); if (day.pick === opn.id) day.pick = ''; touch(pl, day, who); }
      else if (op === 'delete') { day.deleted = true; touch(pl, day, who); }
      else if (op === 'restore') { day.deleted = false; touch(pl, day, who); }
      else if (op === 'add') {
        const cap = clip(b.caption, 1500), cta = clip(b.cta, 200), tags = (Array.isArray(b.hashtags) ? b.hashtags : s(b.hashtags).split(/[\s,]+/)).map(function(h){ h = s(h); return h ? (h[0] === '#' ? h : '#' + h).replace(/[^#A-Za-z0-9]/g, '') : ''; }).filter(function(h){ return h.length > 1; }).slice(0, 10);
        const future = b.future === true;
        if (!cap) { err = 'Write the caption first.'; return false; }
        const j = need.length && jobs ? jobs[need[need.length - 1].jobId] : null;
        const pr = truthProblems([cap, cta, tags.join(' ')].join('\n'), { addresses: j ? [s(j.address || j.jobAddress)] : [], names: j ? [s(j.client || j.customer || j.clientName)] : [] });
        if (pr.length) { err = 'Not saved: ' + pr.join(' '); return false; }
        const id = date.replace(/-/g, '') + '_m' + (day.options.length + 1) + Math.floor(D.now() % 1000);
        day.options.push({ id: id, kind: future ? 'future' : (need.length > 1 ? (need[0].before ? 'beforeafter' : 'set') : 'showcase'), photos: need, caption: cap, cta: cta, hashtags: tags, src: 'manual', by: s(who.by), needsPhoto: !need.length,
          future: future ? { label: clip(b.jobLabel, 120) || 'a future job' } : null });
        day.deleted = false; if (b.pickIt !== false) day.pick = id; touch(pl, day, who);
        return { id: id, future: future };
      }
      return { ok: true };
    });
    if (err) return { ok: false, status: 400, error: err };
    if (res === undefined) return { ok: false, status: 503, error: 'Busy — try again.' };
    if (op === 'add' && res && res.future) await addTask({ id: 'mktfuture_' + date + '_' + res.id, label: '📷 Get photos at ' + (clip(b.jobLabel, 80) || 'the future job') + ' for the ' + date + ' post', note: 'Marketing → 📅 Monthly plan → ' + date + ': swap the placeholder photo for a finished photo of that job (then an admin approves).', extra: { month: month, date: date } });
    if (op !== 'pick_all') await withdrawIfChanged(month, date);
    return Object.assign({ ok: true }, res && typeof res === 'object' ? res : {});
  }
  if (op === 'send') {   /* the Marketing Manager (or an admin) is done picking → the admins' ✅ */
    const v = await store(), pl = v.months[month]; if (!pl) return { ok: false, status: 404, error: 'No plan for that month.' };
    const picked = Object.keys(pl.days).filter(function(d){ return !pl.days[d].deleted && pl.days[d].pick; }).length;
    if (!picked) return { ok: false, status: 400, error: 'Pick at least one day first.' };
    await change(function(w){ const x = w.months[month]; if (!x) return false; x.sentAt = new Date(D.now()).toISOString(); x.sentBy = s(who.by); if (x.status === 'draft') x.status = 'picked'; if (w.tasks['mktplan_' + month]) w.tasks['mktplan_' + month].closed = x.sentAt; });
    const ppl = o.ppl || await whoIs();
    await putTodos(ppl.admins.map(function(p){ return todoItem('mktplan_appr_' + month + '_' + low(p.email).replace(/[^a-z0-9]/g, ''), p, '✅ Approve next month\'s posts (' + month + ', ' + picked + ' days picked)', 'Marketing → 📅 Monthly plan → ✅ Approve month. ' + (mm ? 'The Marketing Manager picked them.' : ''), { month: month, prio: 'high' }); }));
    try { await D.bell(ppl.admins.map(function(p){ return p.email; }), { key: 'mktplan_sent_' + month, kind: 'mkt_plan', title: '📅 ' + month + ' posts are ready for your ✅', body: picked + ' days picked. Marketing → 📅 Monthly plan.', link: '/?tab=marketing' }); } catch (e) {}
    return { ok: true, picked: picked };
  }
  if (op === 'approve') {
    if (!admin) return { ok: false, status: 403, error: 'Only an admin approves the month — the Marketing Manager picks and sends it.' };
    return approveMonth(month, who, o);
  }
  return { ok: false, status: 400, error: 'Unknown op' };
}
/* a changed / deleted day that already had an approved (not yet posted) post: the post is withdrawn until an admin approves again */
async function withdrawIfChanged(month, date){
  const v = await store(), f = findDay(v, month, date); if (!f.day || f.day.approved || !f.day.postId) return;
  const M = D.M(), pid = f.day.postId;
  await M.update(function(d){ const r = M._get(d, 'posts', pid); if (!r || !/^(approved|waiting)$/.test(s(r.status))) return null; r.status = 'draft'; r.withdrawn = true; r.reason = 'Changed in the monthly plan — approve again.'; r.weekApproved = false; return [['posts', pid]]; });
}
async function approveMonth(month, who, o){
  o = o || {}; const v = await store(), pl = v.months[month]; if (!pl) return { ok: false, status: 404, error: 'No plan for that month.' };
  const P = o.loaded || await loadPool(), jobs = {}; arr(P.data.projects).forEach(function(x){ if (x && x.id) jobs[s(x.id)] = x; });
  const M = D.M(), nowIso = new Date(D.now()).toISOString(), made = [], skipped = [];
  const todo = Object.keys(pl.days).sort().filter(function(d){ const x = pl.days[d]; return !x.deleted && x.pick && !x.approved && !x.posted; });
  const posts = [];
  todo.forEach(function(d){
    const day = pl.days[d], op = day.options.find(function(x){ return x.id === day.pick; });
    if (!op) { skipped.push({ date: d, why: 'the picked option is gone' }); return; }
    if (op.needsPhoto || !op.photos.length) { skipped.push({ date: d, why: op.future ? 'future-job placeholder — swap in a finished photo first' : 'no photo yet' }); return; }
    const ok = photosAllowed(op.photos, P.pool); if (!ok.ok) { skipped.push({ date: d, why: ok.why }); return; }
    const at = ctIso(d, day.time || '11:00'); if (Date.parse(at) < D.now() - 3600e3) { skipped.push({ date: d, why: 'that day is past' }); return; }
    const j = jobs[op.photos[op.photos.length - 1].jobId] || {};
    const text = postText(op), pr = truthProblems(text, { addresses: [s(j.address || j.jobAddress)], names: [s(j.client || j.customer || j.clientName)] });
    if (pr.length) { skipped.push({ date: d, why: pr.join(' ') }); return; }
    const id = 'mp_' + d.replace(/-/g, '');
    posts.push({ id: id, date: d, rec: { id: id, title: '📅 ' + d + ' — ' + ({ showcase: 'finished work', set: 'photo set', beforeafter: 'before / after', tip: 'home tip', future: 'future job' }[op.kind] || 'post'), caption: text, networks: ['facebook'],
      photoRef: op.photos[op.photos.length - 1].ref, photoRefs: op.photos.length > 1 ? op.photos.map(function(p){ return p.ref; }) : [], jobId: s(j.id), jobName: (svcOf(j) || 'job') + ' — ' + (cityOf(j) || 'Memphis area'),
      jobAddresses: [s(j.address || j.jobAddress)].filter(Boolean), names: [s(j.client || j.customer || j.clientName)].filter(Boolean), scheduleAt: at, status: 'approved', approvedBy: s(who.by) || 'admin', approvedEmail: low(who.email), approvedAt: nowIso,
      apprId: 'plan:' + month, fromPlan: month, planDay: d, results: {}, withdrawn: false, reason: '' } });
  });
  const already = {};
  const r = await M.update(function(doc){
    const ch = [];
    posts.forEach(function(x){ const cur = M._get(doc, 'posts', x.id);
      if (cur && /^(posted|posting|failed)$/.test(s(cur.status))) { already[x.id] = cur.status; return; }   /* posts once */
      doc.posts = doc.posts || {}; doc.posts[x.id] = Object.assign({}, cur || {}, x.rec, { results: cur && cur.results ? cur.results : {} }); ch.push(['posts', x.id]); });
    return ch;
  });
  if (r && r.ok === false) return { ok: false, status: 503, error: 'Busy — try again.' };
  await change(function(w){
    const x = w.months[month]; if (!x) return false;
    posts.forEach(function(p){ const day = x.days[p.date]; if (!day) return; if (already[p.id] && already[p.id] !== 'failed') { day.posted = true; day.postId = p.id; return; } day.approved = true; day.approvedAt = nowIso; day.approvedBy = s(who.by); day.postId = p.id; day.changedAfter = false; made.push(p.date); });
    x.approvedAt = nowIso; x.approvedBy = s(who.by); x.status = Object.keys(x.days).some(function(d){ const y = x.days[d]; return !y.deleted && y.pick && !y.approved && !y.posted; }) ? 'changed' : 'approved';
    if (w.tasks['mktplan_' + month]) w.tasks['mktplan_' + month].closed = nowIso;
  });
  return { ok: true, approved: made.length, skipped: skipped, facebook: !!D.social().facebook };
}

/* ── 2e. failed plan posts → the admins' 🔔 (once per try) ── */
async function bellFailures(ppl){
  const doc = await D.M().readDoc(), v = await store(), out = [];
  for (const p of D.M()._recs(doc, 'posts').filter(function(x){ return x.fromPlan && x.status === 'failed'; })) {
    const k = p.id + '|' + s(p.claimAt); if (v.belled[k]) continue;
    ppl = ppl || await whoIs();
    try { await D.bell(ppl.admins.map(function(a){ return a.email; }), { key: 'mktplan_fail_' + k, kind: 'mkt_post_failed', title: '⚠️ Facebook post did not go out — ' + s(p.planDay), body: clip(p.lastError || 'unknown error', 200) + ' — ✅ Approvals has a retry card.', link: '/?tab=marketing' }); } catch (e) {}
    await change(function(w){ w.belled[k] = new Date(D.now()).toISOString(); const ks = Object.keys(w.belled); if (ks.length > 400) ks.slice(0, ks.length - 400).forEach(function(x){ delete w.belled[x]; }); });
    out.push(p.id);
  }
  return out;
}

/* ── 3. ad budget by weekday (pure) ── */
const AD_DEF = { lookbackDays: 180, minLeads: 30, minWon: 5, stepPct: 15, maxPct: 20, minDayLeads: 4 };
function adDays(rows, o){
  o = Object.assign({}, AD_DEF, o || {}); const ch = o.channel || 'Google LSA', label = ch === 'Google LSA' ? 'LSA' : ch;
  const from = new Date(Date.parse((o.now || ctDay(D.now())) + 'T12:00:00Z') - o.lookbackDays * 864e5).toISOString().slice(0, 10);
  const R = arr(rows).filter(function(x){ return x && x.ch === ch && s(x.date) >= from; }), L0 = R.length, W = R.filter(function(x){ return x.won; }).length;
  const sample = { leads: L0, won: W, days: o.lookbackDays };
  if (L0 < o.minLeads || W < o.minWon) return { channel: ch, list: [], why: 'Not enough ' + ch + ' data yet: ' + L0 + ' leads and ' + W + ' won jobs in ' + o.lookbackDays + ' days (needs ' + o.minLeads + ' and ' + o.minWon + ').', sample: sample };
  const per = DAYS.map(function(_, d){ const xs = R.filter(function(x){ return x.dow === d; }); return { dow: d, leads: xs.length, won: xs.filter(function(x){ return x.won; }).length, emergency: xs.some(function(x){ return x.type === 'mitigation' && x.won; }) }; });
  const avgW = W / 7, step = Math.min(o.stepPct, o.maxPct) / 100, base = o.base > 0 ? +o.base : null, spend = o.spend > 0 ? +o.spend : null;
  const cpw = function(p){ return spend && p.won ? Math.round(spend * (p.leads / L0) / p.won) : null; }, cpwAll = spend && W ? Math.round(spend / W) : null;
  const days = per.map(function(p){
    const v = p.won / (avgW || 1); let act = 'keep';
    if (v >= 1.3 && p.leads >= o.minDayLeads) act = 'raise'; else if (v <= 0.6 && p.leads >= o.minDayLeads && !p.emergency) act = 'lower';
    const to = base == null ? null : Math.round(base * (act === 'raise' ? 1 + step : act === 'lower' ? 1 - step : 1) * 100) / 100;
    return Object.assign({}, p, { act: act, from: base, to: to, pct: act === 'keep' ? 0 : Math.round(step * 100) * (act === 'raise' ? 1 : -1), cpw: cpw(p),
      why: DAYS[p.dow] + ': ' + p.leads + ' leads, ' + p.won + ' won' + (cpw(p) != null ? ', about ' + money(cpw(p)) + ' per won job' : '') + (p.emergency && act !== 'raise' ? ' (emergency jobs came in — never lowered)' : '') });
  });
  /* the weekly cap: raises are trimmed so the week stays under it */
  if (base != null && o.weeklyCap > 0) { const tot = function(){ return days.reduce(function(a, d){ return a + d.to; }, 0); };
    if (tot() > o.weeklyCap) { const over = tot() - o.weeklyCap, rs = days.filter(function(d){ return d.act === 'raise'; }); rs.forEach(function(d){ d.to = Math.max(base, Math.round((d.to - over / rs.length) * 100) / 100); if (d.to === base) { d.act = 'keep'; d.pct = 0; } }); } }
  const up = days.filter(function(d){ return d.act === 'raise'; }), dn = days.filter(function(d){ return d.act === 'lower'; });
  if (!up.length && !dn.length) return { channel: ch, list: [], why: 'Enough data, but no weekday stands out — no change suggested.', sample: sample, days: days };
  const amt = function(d){ return d.to != null ? '$' + d.to.toFixed(2) : (d.pct > 0 ? '+' : '') + d.pct + '%'; };
  const grp = function(l){ const by = {}; l.forEach(function(d){ (by[amt(d)] = by[amt(d)] || []).push(DAYS[d.dow]); }); return Object.keys(by).map(function(k){ return by[k].join('/') + ' to ' + k; }).join(', '); };
  const text = [up.length ? 'Raise ' + label + ' ' + grp(up) : '', dn.length ? (up.length ? 'lower ' : 'Lower ' + label + ' ') + grp(dn) : ''].filter(Boolean).join(', ');
  const reason = (up.length ? up.map(function(d){ return DAYS[d.dow]; }).join('/') + ' bring ' + Math.round(up.reduce(function(a, d){ return a + d.won; }, 0) / W * 100) + '% of won ' + ch + ' jobs' : '') +
    (dn.length ? (up.length ? '; ' : '') + dn.map(function(d){ return DAYS[d.dow]; }).join('/') + ' bring ' + dn.reduce(function(a, d){ return a + d.won; }, 0) + ' won jobs from ' + dn.reduce(function(a, d){ return a + d.leads; }, 0) + ' leads' : '') +
    (cpwAll != null ? ' (all days: about ' + money(cpwAll) + ' per won job)' : '') + '.';
  return { channel: ch, list: [{ channel: ch, text: text + ' — ' + reason, title: text, reason: reason, base: base, days: days, sample: sample, weekly: base != null ? { from: Math.round(base * 7 * 100) / 100, to: Math.round(days.reduce(function(a, d){ return a + d.to; }, 0) * 100) / 100 } : null }], why: '', sample: sample, days: days };
}
function mondayOf(ms){ const p = ctParts(ms), d = Date.parse(p.day + 'T12:00:00Z'); return new Date(d - ((p.dow + 6) % 7) * 864e5).toISOString().slice(0, 10); }
/* the weekly run: one card per channel per week, the admins' 🔔 */
async function adWeekly(o){
  o = o || {}; const T = D.T(), v = await store(), week = mondayOf(D.now());
  if (v.ads.lastWeek === week && !o.force) return { already: week };
  const inp = o.input || await T.loadInput(), B = T.build(inp.I, { keepRows: true }), rows = B.rows, set = T.settingsOf(await T.store().catch(function(){ return {}; }));
  let cur = null; if (!o.noGoogle) { try { const g = await T.gads(); if (g.ok) cur = await T.readLsa(g); } catch (e) { cur = null; } }
  const made = [];
  ['Google LSA', 'Google Ads'].forEach(function(ch){
    const src = arr(B.sources).find(function(x){ return x.source === ch; }) || {};
    const base = ch === 'Google LSA' && cur ? cur.budget.micros / 1e6 : (+obj(obj(v.ads.base)[ch]).daily || (src.spend ? Math.round(src.spend / 365 * 100) / 100 : null));
    const r = adDays(rows, { channel: ch, base: base, spend: src.spend, weeklyCap: ch === 'Google LSA' ? set.weeklyCap : 0, maxPct: set.maxPct, stepPct: set.stepPct });
    r.list.forEach(function(sg){ made.push(Object.assign({ id: 'ad_' + week + '_' + ch.replace(/\W+/g, ''), week: week, at: new Date(D.now()).toISOString(), status: 'waiting', connected: ch === 'Google LSA' && !!cur, budgetFrom: ch === 'Google LSA' && cur ? 'Google' : (obj(obj(v.ads.base)[ch]).daily ? 'entered' : 'average spend') }, sg)); });
    if (!r.list.length) made.push({ id: 'ad_' + week + '_' + ch.replace(/\W+/g, '') + '_none', week: week, channel: ch, status: 'info', why: r.why, at: new Date(D.now()).toISOString() });
  });
  await change(function(w){ w.ads.lastWeek = week; w.ads.sugs = obj(w.ads.sugs); made.forEach(function(m){ if (!w.ads.sugs[m.id]) w.ads.sugs[m.id] = m; }); const ks = Object.keys(w.ads.sugs).sort(); ks.slice(0, Math.max(0, ks.length - 60)).forEach(function(k){ w.ads.sugs[k].archived = true; }); });
  const real = made.filter(function(m){ return m.status === 'waiting'; });
  if (real.length) { try { const ppl = o.ppl || await whoIs(); await D.bell(ppl.admins.map(function(a){ return a.email; }), { key: 'mktads_' + week, kind: 'mkt_ads', title: '💲 Ad budget by day — ' + real.length + ' suggestion(s)', body: clip(real[0].text, 200), link: '/?tab=marketing' }); } catch (e) {} }
  return { week: week, made: made.map(function(m){ return { id: m.id, status: m.status, text: m.text || m.why }; }) };
}
/* ✅ Apply (admin only): LSA + Google connected → day-by-day budgets from tomorrow morning; otherwise the numbers to set by hand */
async function adDecide(op, id, who){
  if (s(who && who.role) !== 'admin') return { ok: false, status: 403, error: 'Only an admin can change ad budgets.' };
  const v = await store(), sg = obj(v.ads.sugs)[s(id)]; if (!sg || sg.status === 'info') return { ok: false, status: 404, error: 'That suggestion is gone.' };
  const at = new Date(D.now()).toISOString(), by = s(who.by);
  if (op === 'dismiss') { await change(function(w){ const x = w.ads.sugs[id]; if (x) { x.status = 'dismissed'; x.decidedBy = by; x.decidedAt = at; } }); return { ok: true }; }
  if (op === 'stop') {
    let g = null; try { g = await D.T().gads(); } catch (e) {}
    const plan = obj(obj(v.ads.plans)[sg.channel]);
    if (g && g.ok && plan.baseMicros) { try { const cur = await D.T().readLsa(g); if (cur.budget.micros !== plan.baseMicros) await setBudget(g, cur, plan.baseMicros); } catch (e) { return { ok: false, status: 502, error: 'Google Ads: ' + s(e && e.message).slice(0, 200) }; } }
    await change(function(w){ w.ads.plans = obj(w.ads.plans); if (w.ads.plans[sg.channel]) { w.ads.plans[sg.channel].active = false; w.ads.plans[sg.channel].stoppedBy = by; w.ads.plans[sg.channel].stoppedAt = at; } const x = w.ads.sugs[id]; if (x) x.status = 'stopped'; });
    return { ok: true, stopped: true };
  }
  if (op !== 'apply') return { ok: false, status: 400, error: 'Unknown op' };
  if (/^(applied|manual|scheduled)$/.test(sg.status)) return { ok: true, already: sg.status };
  const auto = sg.connected && sg.channel === 'Google LSA' && sg.base > 0 && sg.days.every(function(d){ return d.to != null; });
  let g = null; if (auto) { try { g = await D.T().gads(); } catch (e) { g = null; } }
  const steps = manualAdSteps(sg);
  if (!auto || !g || !g.ok) {
    await change(function(w){ const x = w.ads.sugs[id]; if (x) { x.status = 'manual'; x.decidedBy = by; x.decidedAt = at; x.steps = steps; } });
    return { ok: true, manual: true, steps: steps };
  }
  await change(function(w){ w.ads.plans = obj(w.ads.plans); w.ads.plans[sg.channel] = { sugId: id, active: true, baseMicros: Math.round(sg.base * 1e6), micros: sg.days.map(function(d){ return Math.round(d.to * 100) * 10000; }), approvedBy: by, approvedAt: at, log: [] };
    const x = w.ads.sugs[id]; if (x) { x.status = 'scheduled'; x.decidedBy = by; x.decidedAt = at; } });
  return { ok: true, scheduled: true, note: 'Each morning Google Ads gets that weekday\'s budget (from the next run). ⏹ Stop puts the base back.' };
}
function manualAdSteps(sg){
  const st = [sg.channel === 'Google LSA' ? 'Open ads.google.com/localservices → the GrayCo profile → Budget.' : 'Open ads.google.com → the campaign → Settings → Budget.'];
  st.push('Google has one daily budget, so change it each morning (or set the average once): ' + sg.days.map(function(d){ return DAYS[d.dow] + ' ' + (d.to != null ? '$' + d.to.toFixed(2) : (d.pct ? (d.pct > 0 ? '+' : '') + d.pct + '%' : 'no change')); }).join(' · ') + '.');
  if (sg.weekly) st.push('Week total: $' + sg.weekly.from.toFixed(2) + ' → $' + sg.weekly.to.toFixed(2) + '. Average daily budget: $' + (sg.weekly.to / 7).toFixed(2) + '.');
  st.push('Back in the CRM nothing else is needed — the decision is recorded.');
  return st;
}
async function setBudget(g, cur, micros){
  const r = await D.fetch(g.G.base() + '/customers/' + g.cid + '/campaignBudgets:mutate', { method: 'POST', headers: g.G.headers(g.at), body: JSON.stringify({ operations: [{ update: { resourceName: cur.budget.resource, amountMicros: String(micros) }, updateMask: 'amount_micros' }] }) });
  if (!r.ok) { let t = ''; try { t = await r.text(); } catch (e) {} throw new Error('Google Ads refused: ' + s(t).slice(0, 200)); }
}
/* each morning (6 AM Central or later): today's budget for an approved day-by-day plan — inside the 📈 Trends safety rules */
async function adMorning(){
  const v = await store(), plan = obj(obj(v.ads.plans)['Google LSA']), today = ctDay(D.now());
  if (!plan.active || plan.lastDay === today || ctParts(D.now()).h < 6) return { skipped: true };
  if (await D.isPaused()) return { held: 'data-entry mode' };
  const T = D.T(), set = T.settingsOf(await T.store().catch(function(){ return {}; })), want = plan.micros[ctParts(D.now()).dow];
  const why = Math.abs(want - plan.baseMicros) / plan.baseMicros * 100 > set.maxPct + 0.01 ? 'more than the max change' : (set.weeklyCap > 0 && plan.micros.reduce(function(a, b){ return a + b; }, 0) / 1e6 > set.weeklyCap + 0.01 ? 'over the weekly cap' : '');
  if (why) { await change(function(w){ const p = w.ads.plans['Google LSA']; if (p) { p.active = false; p.blocked = why; } }); return { blocked: why }; }
  const g = await T.gads(); if (!g.ok) return { error: g.why };
  const cur = await T.readLsa(g);
  if (cur.budget.micros !== want) await setBudget(g, cur, want);
  await change(function(w){ const p = w.ads.plans['Google LSA']; if (!p) return false; p.lastDay = today; p.log = arr(p.log).concat([{ day: today, from: cur.budget.micros, to: want }]).slice(-60); });
  return { set: want };
}

/* ── 4. the marketing view (no money) ── */
const MONEY_KEY = /contract|amount|price|cost|invoice|payment|paid|balance|budget|payroll|commission|margin|profit|charge|deposit|total|value|revenue/i;
function mmView(o){
  o = o || {}; const doc = o.doc || {}, photos = arr(o.photos), jobs = liveJobs(o.projects, o.deleted), users = arr(o.users), pool = o.pool || { byId: {} };
  const byJob = {}; photos.forEach(function(r){ if (r && r.deleted !== true && r.source !== 'ccflag' && s(r.ref) && !/\.(pdf)$/i.test(s(r.ref))) (byJob[s(r.jobId)] = byJob[s(r.jobId)] || []).push(r); });
  const stateOf = function(p){ const st = low(p.status); return /lost|cancel|dead/.test(st) ? 'lost' : /complete|closed|done|finished|archiv|paid/.test(st) || p.completedAt || p.closedAt ? 'finished' : 'active'; };
  const list = jobs.map(function(p){
    const ph = (byJob[s(p.id)] || []).sort(function(a, b){ return s(a.at || a.takenAt) < s(b.at || b.takenAt) ? 1 : -1; }), ok = jobPhotoOk(doc, p);
    return { id: s(p.id), label: ((SVC[svcOf(p)] || SVC[''])[0].replace(/^./, function(c){ return c.toUpperCase(); })) + ' — ' + (cityOf(p) || 'Memphis area') + ' · ' + s(p.autoPO || p.po || p.id).slice(-6),
      street: streetName(p.address || p.jobAddress), city: cityOf(p), status: s(p.status) || 'Active', state: stateOf(p), pct: (function(){ const x = parseFloat(p.pct != null ? p.pct : p.progress); return isFinite(x) ? Math.max(0, Math.min(100, Math.round(x))) : null; })(),
      start: s(p.startDate || p.start).slice(0, 10), done: s(p.completedAt || p.completionDate || p.closedAt).slice(0, 10), photoOk: ok.ok, photoOkWhy: ok.why, commercial: !!ok.commercial, count: ph.length,
      photos: ph.slice(0, o.perJob || 8).map(function(r){ const x = pool.byId['ph_' + s(r.id)] || {}; return { id: 'ph_' + s(r.id), thumbRef: s(r.thumbRef || r.ref), tag: s(r.tag) || s(x.stage), at: s(r.at || r.takenAt).slice(0, 10), starred: !!x.starred, eligible: !!x.eligible, before: !!x.isBefore }; }) };
  }).sort(function(a, b){ const r = { active: 0, finished: 1, lost: 2 }; return (r[a.state] - r[b.state]) || (a.start < b.start ? 1 : -1); });
  const roleOf = function(who){ const n = low(who); if (!n) return 'Unassigned'; const u = users.find(function(x){ return x && (low(x.name) === n || low(x.email) === n); }); const r = s(u && u.role) || 'Staff'; return /admin|owner/i.test(r) ? 'Owner / admin' : /office/i.test(r) ? 'Office' : /project|pm/i.test(r) ? 'Project Manager' : 'Staff'; };
  let isLsa = function(){ return false; }; try { isLsa = require('./lsarec.js').isLsa; } catch (e) {}
  const since = D.now() - (o.leadDays || 90) * 864e5;
  const leads = arr(o.inbox).filter(function(x){ if (!x || x.deleted || x.mergedInto || !isLsa(x)) return false; const t = Date.parse(obj(x.leadExtra).lsaCallAt || obj(x.leadExtra).receivedAt || x.receivedAt || x.createdAt || x.created || ''); return isFinite(t) && t >= since; })
    .map(function(x){ const ex = obj(x.leadExtra), t = Date.parse(ex.lsaCallAt || ex.receivedAt || x.receivedAt || x.createdAt || x.created);
      return { id: 'LSA-' + require('crypto').createHash('sha256').update('mkt|' + s(x.id)).digest('hex').slice(0, 8), at: new Date(t).toISOString(), job: s(ex.lsaJob || x.projectType || x.service || x.type) || 'Not given', type: ex.lsaCall ? 'Call' : /message/i.test(s(ex.lsaLeadType)) ? 'Message' : s(ex.lsaLeadType) || 'Call',
        city: s(x.city || ex.city) || cityOf({ address: s(obj(x.contact).address || x.address) }) || '', rating: s(ex.lsaCheck) || 'pending', stage: s(x.status || x.stage) || 'New', assigned: roleOf(x.assignedTo || x.pm || x.owner) }; })
    .sort(function(a, b){ return a.at < b.at ? 1 : -1; });
  return { jobs: list, leads: leads };
}
function hasMoney(o){ let bad = ''; (function walk(v, k){ if (bad) return; if (k && MONEY_KEY.test(k) && v != null && v !== '' && typeof v !== 'boolean') bad = k; if (typeof v === 'string' && /\$\s?\d/.test(v)) bad = k || 'text'; if (v && typeof v === 'object') Object.keys(v).forEach(function(x){ walk(v[x], x); }); })(o, ''); return bad; }

/* ── what a screen gets ── */
async function view(month, who){
  const m0 = s(month) || nextMonth(ctDay(D.now()).slice(0, 7)); try { await syncPosted(m0); } catch (e) {}
  const v = await store(), m = m0, pl = v.months[m] || null;
  const refs = {}; if (pl) Object.keys(pl.days).forEach(function(d){ pl.days[d].options.forEach(function(op){ op.photos.forEach(function(p){ if (p.thumbRef) refs[p.thumbRef] = 1; }); }); });
  const urls = Object.keys(refs).length ? await D.signMany(Object.keys(refs).slice(0, 400)) : {};
  const admin = s(who && who.role) === 'admin', soc = D.social();
  const ads = admin ? Object.keys(obj(v.ads.sugs)).map(function(k){ return v.ads.sugs[k]; }).filter(function(x){ return !x.archived; }).sort(function(a, b){ return a.at < b.at ? 1 : -1; }).slice(0, 8) : [];
  return { ok: true, month: m, months: Object.keys(v.months).sort(), plan: pl, urls: urls, role: s(who && who.role), facebook: !!soc.facebook, ads: ads, adPlans: admin ? obj(v.ads.plans) : {}, today: ctDay(D.now()) };
}
async function poolView(){
  const P = await loadPool(), jobs = {}; arr(P.data.projects).forEach(function(p){ if (p && p.id) jobs[s(p.id)] = p; });
  const pick = function(x){ const j = jobs[x.jobId] || {}; return { id: x.id, thumbRef: x.thumbRef, jobId: x.jobId, job: ((SVC[svcOf(j)] || SVC[''])[0]) + ' — ' + (cityOf(j) || 'Memphis area'), starred: !!x.starred, finished: !!x.finished, before: !!x.isBefore, mk: x.mk, at: s(x.at).slice(0, 10) }; };
  const L0 = P.pool.eligible.slice(0, 150).map(pick), C0 = P.pool.candidates.slice(0, 80).map(pick), B0 = P.pool.before.slice(0, 60).map(pick);
  const refs = {}; L0.concat(C0, B0).forEach(function(x){ refs[x.thumbRef] = 1; });
  return { ok: true, eligible: L0, candidates: C0, before: B0, urls: await D.signMany(Object.keys(refs)) };
}
/* ⭐ Use for marketing (the Media library's ⭐ Best of): admins and the Marketing Manager */
async function star(id, on, who){
  if (!/^(admin|marketing)$/.test(s(who && who.role))) return { ok: false, status: 403, error: 'Admins and the Marketing Manager pick marketing photos.' };
  if (!/^ph_[A-Za-z0-9_-]+$/.test(s(id))) return { ok: false, status: 400, error: 'Bad photo.' };
  const P = await loadPool(), x = P.pool.byId[s(id)]; if (!x) return { ok: false, status: 404, error: 'That photo is not in the system any more.' };
  if (on && x.isBefore) return { ok: false, status: 400, error: 'A before photo is used only next to a finished photo of the same job — ⭐ the finished one.' };
  const M = D.M(), r = await M.update(function(d){ const cur = M._get(d, 'media', id) || { id: id }; return [M._put(d, 'media', Object.assign({}, cur, { id: id, best: on === true, src: x.src, jobId: x.jobId, by: s(who.by), bestBy: s(who.by), bestAt: new Date(D.now()).toISOString() }))]; });
  return r.ok === false ? { ok: false, status: 503, error: 'Busy — try again.' } : { ok: true, on: on === true };
}
/* the per-job "OK to use photos in marketing" switch: admins and the office (never the Marketing Manager — he cannot open a job's photos himself) */
async function jobOk(pid, on, who){
  if (!/^(admin|office)$/.test(s(who && who.role))) return { ok: false, status: 403, error: 'An admin or the office sets a job\'s marketing OK.' };
  const M = D.M(), r = await M.update(function(d){ return [M._put(d, 'perms', Object.assign({}, M._get(d, 'perms', 'job_' + pid) || {}, { id: 'job_' + pid, pid: s(pid), marketing: on === true, by: s(who.by), setAt: new Date(D.now()).toISOString() }))]; });
  return r.ok === false ? { ok: false, status: 503, error: 'Busy — try again.' } : { ok: true };
}
function exportCsv(plan){
  const q = function(v){ return '"' + s(v).replace(/"/g, '""') + '"'; }, rows = [['date', 'time (Central)', 'status', 'kind', 'caption', 'call to action', 'hashtags', 'photos'].join(',')];
  Object.keys(obj(plan && plan.days)).sort().forEach(function(d){ const day = plan.days[d]; if (day.deleted) return; const op = day.options.find(function(x){ return x.id === day.pick; }); if (!op) return;
    rows.push([d, day.time, day.posted ? 'posted' : day.approved ? 'approved' : 'not approved', op.kind, op.caption, op.cta, arr(op.hashtags).join(' '), op.photos.map(function(p){ return p.photoId; }).join(' ')].map(q).join(',')); });
  return rows.join('\n');
}

/* ── the hourly job ── */
async function scheduled(o){
  o = o || {}; const out = {}, nowMs = D.now(), today = ctDay(nowMs), dom = +today.slice(8, 10), next = nextMonth(today.slice(0, 7));
  let ppl = null; const P = async function(){ if (!ppl) ppl = await whoIs(); return ppl; };
  if (await D.isOn('mkt_monthplan')) {
    try {
      const v = await store();
      if (!v.months[next]) out.draft = await draftNext({ month: next, ppl: await P() });
      else out.polish = await polish(next, {});
      const pl = (await store()).months[next];
      if (pl && dom >= 3 && !pl.sentAt && !/^(approved|changed)$/.test(pl.status) && !pl.nudgedAt) {
        const pp = await P(), to = pp.mm.length ? pp.mm : pp.admins;
        try { await D.bell(to.map(function(x){ return x.email; }), { key: 'mktplan_nudge_' + next, kind: 'mkt_plan', title: '📅 Next month\'s posts still need picks', body: 'It is the 3rd — pick a post for each day and send them to the admins. Nothing posts without an admin\'s ✅.', link: '/?tab=marketing' }); } catch (e) {}
        await change(function(w){ if (w.months[next]) w.months[next].nudgedAt = new Date(nowMs).toISOString(); });
        out.nudged = to.length;
      }
    } catch (e) { out.planError = s(e && e.message).slice(0, 200); }
  } else out.plan = 'off';
  try { out.tasks = await sweepTasks({ ppl: await P(), isDone: function(t, v){ const m = obj(t.extra).month; return /^mktplan_\d/.test(t.id) && m && v.months[m] && (v.months[m].sentAt || /^(approved|changed)$/.test(v.months[m].status)); } }); } catch (e) { out.tasksError = s(e && e.message).slice(0, 200); }
  try { out.failed = await bellFailures(await P()); } catch (e) { out.failedError = s(e && e.message).slice(0, 200); }
  if (await D.isOn('mkt_ad_days')) {
    try { if (ctParts(nowMs).dow === 1 && ctParts(nowMs).h >= 9) out.ads = await adWeekly({ ppl: await P() }); } catch (e) { out.adsError = s(e && e.message).slice(0, 200); }
    try { out.adMorning = await adMorning(); } catch (e) { out.adMorningError = s(e && e.message).slice(0, 200); }
  } else out.ads = 'off';
  return out;
}

module.exports = { KEY, DAYS, AD_DEF, _D: D, ctParts, ctDay, ctIso, nextMonth, daysOf, isCommercialJob, jobPhotoOk, qualityOk, photoPool, photosAllowed, truthProblems, cityOf, caption, postText, draftMonth, timeFor,
  store, change, syncPosted, loadPool, whoIs, addTask, sweepTasks, draftNext, polish, act, approveMonth, withdrawIfChanged, bellFailures, adDays, adWeekly, adDecide, adMorning, manualAdSteps, mmView, hasMoney, view, poolView, star, jobOk, exportCsv, scheduled, TIPS };
