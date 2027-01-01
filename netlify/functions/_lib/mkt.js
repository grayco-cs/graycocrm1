/* ── GrayCo Marketing — the server side (patch MKT) ─────────────────────────────────────────────────
   Owner (21 Oct 2026): "Make sure our marketing tab is top notch … I want to do all marketing for GrayCo but I know
   nothing, I need help." He approved seasonal e-mails from news@, neighbor marketing, review requests, referral
   thank-yous, maintenance plans and the yearly home report.

   The records: gc_kv "gc_mkt_v1" = { collection: { id: record } } — the CRM's 📣 Marketing tab keeps it (newest
   record wins, record.at). This file changes records only by reading, changing and writing back with a fresh .at,
   then reading again to make sure a save from a browser at the same moment did not take the change out.

   NOTHING CUSTOMER-FACING GOES OUT WITHOUT AN ADMIN'S APPROVAL:
   * A campaign or a social post is put on THE approvals list (gc_approval_queue, patch APPR) by the portal
     function — kinds "mkt_campaign", "social_post", "mkt_neighbor" — with the e-mail / the picture as the preview.
     Step: admin (Owner 1 or Owner 2); after 24 hours the office may decide too (patch AP4, the owner's rule).
   * Approved, the record is "approved" with its time; the scheduled function (mkt-scheduled.js, every 15 min)
     sends / posts it when its time comes. News e-mail goes ONLY through _lib/news.js sendNews(): unsubscribed
     addresses are skipped, every e-mail has the one-click unsubscribe; if the unsubscribe list cannot be read,
     nothing is sent. Each address gets a campaign once (the send log gc_kv "gc_mkt_sendlog").
   * Social posts: the address / insurance-carrier guard runs when the post is queued, and again just before it
     is posted (_lib/social.js refuses too).
   * Review replies: the OFFICE (or an admin) approves them in the Marketing tab (owner decision C9).
   Autopilot (cfg.autopilot.on): every week 3 social posts (a finished job's before/after, a tip, a review or a
   community post) + 1 Google Business post; every month the seasonal news@ e-mail (+ the anniversary home
   report when anyone has an anniversary); after each finished job the neighbor door-hanger list; after each new
   5-star Google review a thank-you post and a reply draft. Every draft goes to Approvals. */
'use strict';
const crypto = require('crypto');
const C = require('./mkt-content.js');
const KEY = 'gc_mkt_v1', LOG_KEY = 'gc_mkt_sendlog', AQ_KEY = 'gc_approval_queue';
const GC_SB_DEFAULT_URL = 'https://ieeonhpfahmwwecizdut.supabase.co';
const MKT_KINDS = { mkt_campaign: 'campaigns', social_post: 'posts', mkt_neighbor: 'neighbors', mkt_ad: 'adchanges', mkt_payout: 'payouts', mkt_event: 'roofevents', mkt_giveaway: 'giveaways', mkt_page: 'citypages', mkt_outreach: 'outreach', soc_week: 'socweeks', mkt_addraft: 'addrafts', mkt_experiment: 'experiments', mkt_feature: 'features', mkt_spend: 'spendsugs', mkt_postretry: 'posts' };   /* patch MKTTRENDS: ad spend suggestions (_lib/mkttrends.js store, Owner / Admin only), a failed post back on Approvals (Approve = retry) */   /* patch MM: 💡 experiments (an admin approves), CRM feature requests (to the owner) */   /* patch SOC: + paid-ads drafts (restoration only, never automatic) */   /* patch SOC: the week of 3 posts, one approval */   /* patch MKT2d: website page text, HOA / PM outreach e-mails */   /* patch MKT2c: the giveaway winner e-mail */   /* patch MKT2: ad changes, partner fees, event reminders */
function stKey(coll){ return coll === 'roofevents' ? 'remindStatus' : coll === 'giveaways' ? 'notifyStatus' : 'status'; }   /* an event keeps its own open / closed status */
function mkt2(){ return require('./mkt2.js'); }
function soc(){ return require('./soc.js'); }   /* patch SOC */
const PN = require('./mktphone.js');   /* patch MKTNUMS: 585 = the office in business hours, 582 = texts and emergencies */
function SC(){ return require('./soc-content.js'); }
function TT(){ return require('./mkttrends.js'); }   /* patch MKTTRENDS */
function PC(){ return require('./postcal.js'); }   /* patch POSTCAL */

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return []; } } return Array.isArray(v) ? v : []; }
function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
function sbUrl(){ return (process.env.SUPABASE_URL || GC_SB_DEFAULT_URL).replace(/\/$/, ''); }
function svcKey(){ return process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''; }
function H(extra){ const k = svcKey(); const jwt = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k); return Object.assign(jwt ? { apikey: k, Authorization: 'Bearer ' + k } : { apikey: k }, { 'Content-Type': 'application/json' }, extra || {}); }
function news(){ return require('./news.js'); }
function social(){ return require('./social.js'); }
let nowFn = function(){ return Date.now(); };
function nowIso(){ return new Date(nowFn()).toISOString(); }

/* ── gc_kv ── */
async function kvRow(key){
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=value,updated_at&key=eq.' + encodeURIComponent(key), { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json(); let v = rows && rows[0] ? rows[0].value : null;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
  return { v: v, at: s(rows && rows[0] && rows[0].updated_at) };
}
async function kvPut(key, value){
  const w = await fetch(sbUrl() + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: H({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({ key: key, value: value, updated_at: nowIso() }) });
  if (!w.ok) throw new Error('gc_kv write ' + w.status);
}
/* the CRM's records (a big list may be stored in pieces: <key>__manifest + <key>__chunkN) */
async function crmData(keys){
  keys = keys || ['customers', 'projects', 'users', 'gc_photos'];
  const want = []; keys.forEach(function(k){ want.push(k, k + '__manifest'); });
  const r = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value,updated_at&key=in.(' + want.map(function(k){ return '"' + k + '"'; }).join(',') + ')', { headers: H() });
  if (!r.ok) throw new Error('gc_kv read ' + r.status);
  const rows = await r.json(), by = {}; (Array.isArray(rows) ? rows : []).forEach(function(x){ by[x.key] = x; });
  const out = {};
  for (const k of keys) {
    let val = by[k] ? by[k].value : null, man = by[k + '__manifest'], mv = man && man.value;
    if (typeof mv === 'string') { try { mv = JSON.parse(mv); } catch (e) { mv = null; } }
    if (mv && mv.chunked && mv.count > 0 && (!by[k] || s(man.updated_at) >= s(by[k].updated_at))) {
      const names = []; for (let i = 0; i < Math.min(mv.count, 60); i++) names.push('"' + k + '__chunk' + i + '"');
      const rr = await fetch(sbUrl() + '/rest/v1/gc_kv?select=key,value&key=in.(' + names.join(',') + ')', { headers: H() });
      if (rr.ok) { const parts = await rr.json(), b = {}; (parts || []).forEach(function(x){ b[x.key] = x.value; }); let all = []; for (let i = 0; i < mv.count; i++) all = all.concat(arr(b[k + '__chunk' + i])); if (all.length) val = all; }
    }
    out[k] = typeof val === 'string' ? (function(){ try { return JSON.parse(val); } catch (e) { return val; } })() : val;
  }
  return out;
}

/* ── the marketing records ── */
function recs(doc, coll, withDel){ const m = (doc && doc[coll]) || {}; return Object.keys(m).map(function(k){ return m[k]; }).filter(function(r){ return r && (withDel || !r.del); }); }
function get(doc, coll, id){ const r = doc && doc[coll] && doc[coll][id]; return r && !r.del ? r : null; }
function cfg(doc){ return get(doc, 'cfg', 'main') || {}; }
function autoCfg(doc){
  const a = cfg(doc).autopilot || {};
  /* patch MKTCONNECT (owner 12/25: "I need to make sure my auto marketing is on"): what makes DRAFTS is on by default — off only when a person
     switched it off (onAt says so; an old saved "false" without it was only a default). The customer e-mail and the door-hanger lists stay
     off until an admin ticks them (ticked: { monthlyEmail: { on, by, at } }; an old saved "true" was only a default too). */
  return { on: !(a.on === false && !!s(a.onAt)), postsPerWeek: Math.max(1, Math.min(7, +a.postsPerWeek || 3)), networks: arr(a.networks).length ? arr(a.networks) : ['facebook', 'instagram', 'gbp'],
    times: BT().times(doc, ['facebook', 'instagram']),   /* patch BESTTIME: the one rule; the weekdays stay */
    monthlyEmail: ticked(a, 'monthlyEmail'), neighbor: ticked(a, 'neighbor'), reviewThanks: a.reviewThanks !== false, gbpWeekly: a.gbpWeekly !== false };
}
function BT(){ return require('./besttime.js'); }   /* patch BESTTIME: when a post goes out, and why */
function ticked(a, k){ const t = a && a.ticked && a.ticked[k]; return !!(t && t.on === true); }
/* the Sunday plan (three posts, ONE card a week): on unless a person switched it off on 🗓 Week plan; auto marketing switched off by a person
   switches it off too, whatever was ticked on that page before */
function planOn(doc){ const p = cfg(doc).socPlan || {}; return autoCfg(doc).on && !(p.on === false && !!s(p.atSet)); }
/* what the Marketing front page says: { on, off: who switched it off, gate, plan, … } */
async function autoState(doc){
  const a = cfg(doc).autopilot || {}, A = autoCfg(doc); let gate = true, waiting = 0;
  try { gate = await require('./automations.js').isOn('mkt_autopilot', { noRan: true }); } catch (e) {}
  try { waiting = arr((await kvRow(AQ_KEY)).v).filter(function(x){ return x && x.status === 'waiting' && MKT_KINDS[s(x.kind)]; }).length; } catch (e) { waiting = null; }
  return { on: A.on && gate, gate: gate, offBy: A.on ? '' : s(a.onBy), offAt: A.on ? '' : s(a.onAt), plan: planOn(doc), gbp: A.gbpWeekly, thanks: A.reviewThanks, email: A.monthlyEmail, doors: A.neighbor, waiting: waiting };
}
async function readDoc(){ const r = await kvRow(KEY); return r.v && typeof r.v === 'object' ? r.v : {}; }
/* change records: mutate(doc) returns [[coll, id], …] it changed (or null). Each changed record gets a new .at. */
async function update(mutate){
  for (let tries = 0; tries < 5; tries++) {
    const doc = await readDoc();
    const ch = mutate(doc);
    if (!ch || !ch.length) return { ok: true, doc: doc, changed: [] };
    let at = nowIso();
    ch.forEach(function(c){ const r = doc[c[0]] && doc[c[0]][c[1]]; if (r) { if (s(r.at) >= at) at = new Date(Date.parse(r.at) + 1).toISOString(); } });
    const stamp = {}; ch.forEach(function(c){ const r = doc[c[0]] && doc[c[0]][c[1]]; if (r) { r.at = at; r.by = r.by || 'GrayCo server'; stamp[c[0] + '|' + c[1]] = at; } });
    await kvPut(KEY, doc);
    await sleep(60 + 120 * tries);
    const after = await readDoc();
    const lost = ch.some(function(c){ const r = after[c[0]] && after[c[0]][c[1]]; return !r || s(r.at) < stamp[c[0] + '|' + c[1]]; });
    if (!lost) return { ok: true, doc: after, changed: ch };
  }
  return { ok: false, error: 'busy' };
}
function put(doc, coll, rec){ (doc[coll] = doc[coll] || {})[rec.id] = rec; return [coll, rec.id]; }
function rid(p){ return p + '_' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); }

/* ── pictures: a signed link to a CRM file (the bucket is private) ── */
async function signRef(ref, secs){
  const m = /^sb:crm-files\/(.+)$/.exec(s(ref)); if (!m) return /^https:\/\//.test(s(ref)) ? s(ref) : '';
  try {
    const r = await fetch(sbUrl() + '/storage/v1/object/sign/crm-files/' + m[1].split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: H(), body: JSON.stringify({ expiresIn: secs || 3600 }) });
    if (!r.ok) return '';
    const j = await r.json(); const u = s(j.signedURL || j.signedUrl);
    return u ? (/^https:/.test(u) ? u : sbUrl() + '/storage/v1' + (u[0] === '/' ? '' : '/') + u) : '';
  } catch (e) { return ''; }
}

/* ── who may do what ── */
function roleOf(who, data){
  if (who && who.marketing === true) return 'marketing';   /* patch MM: the Marketing Manager profile (never admin, never office) */
  if (require('./staff-role.js').isAdmin(who)) return 'admin';   /* patch AUTHFIX: one rule — an owner counts as an admin */
  if (/office/.test(low(who && who.role)) || low(who && who.email) === 'office@grayco-cs.com') return 'office';
  const u = arr(data && data.users).find(function(x){ return low(x.email) === low(who && who.email); });
  if (u && /admin|owner/i.test(s(u.role))) return 'admin';
  if (u && /office/i.test(s(u.role))) return 'office';
  return 'staff';
}

/* ── the audience, with the unsubscribed taken out (throws when the list cannot be read) ── */
async function audienceFor(rec, data){
  /* patch JA: a job with "Add to the newsletter list" off keeps its customer out of every campaign (unless another of their jobs has it on) */
  let jaOff = {};
  try {
    const JA = require('./job-auto.js');
    let adm = data && data.jobAutoDefaults;
    if (adm === undefined) { try { adm = (await crmData(['jobAutoDefaults'])).jobAutoDefaults; } catch (e) { adm = null; } }
    adm = JA.parseAdmin(adm); const on = {};
    arr(data && data.projects).forEach(function(p){ if (!p || p.deleted === true) return; const e = String(p.clientEmail || p.customerEmail || p.email || '').trim().toLowerCase(); if (!e) return; if (JA.allows(p, 'newsletter', adm) && !(JA.otherCo && JA.otherCo(p))) on[e] = 1; else jaOff[e] = 1; });   /* patch COTRAIN: Construction's campaigns never go to a Mitigation / Environmental job's customer */
    Object.keys(on).forEach(function(e){ delete jaOff[e]; });
  } catch (e) { jaOff = {}; }
  if (data && data.newsSignups === undefined) { try { data = Object.assign({}, data, { newsSignups: await mkt2().signups() }); } catch (e) {} }   /* patch MKT2: lead-magnet sign-ups */
  const list = C.audience(data, rec.aud || { type: 'all' }, nowIso()).filter(function(c){ return !jaOff[String(c.email || '').toLowerCase()]; });
  const off = await news().suppressed(list.map(function(c){ return c.email; }));
  return { send: list.filter(function(c){ return !off.has(c.email); }), skipped: list.filter(function(c){ return off.has(c.email); }).map(function(c){ return c.email; }) };
}
function campaignVars(rec, c){
  const v = C.varsFor(c, rec.vars || {});
  if (rec.vars && rec.vars.city && !v.city) v.city = rec.vars.city;
  v.review_link = s(rec.reviewLink) || C.BRAND.reviewLink;
  return v;
}
function campaignBodyFor(rec, c){
  rec = PN.fixCampaign(rec);   /* patch MKTNUMS */
  const v = campaignVars(rec, c);
  if (rec.approvedHtml) return { subject: C.fill(rec.subject, v), html: C.emailShell({ bodyHtml: C.fill(rec.approvedHtml, v) }) };
  return { subject: C.fill(rec.subject, v), html: C.campaignHtml(rec, v) };
}

/* patch MKTEITHER: the card of a post or a week — made here only, for a new card and again after somebody changed the words or the picture on it.
   retryCard: the card of a post that did not go out (its title says so) */
async function postCard(kind, rec, doc, projects, retryCard, lax){
  let title, to, subject, html; const meta = {};
  const weekPosts = kind === 'soc_week' ? arr(rec.postIds).map(function(x){ return get(doc, 'posts', x); }).filter(Boolean) : [];
  if (kind === 'soc_week') {   /* patch SOC: the week — three posts, one approval */
    const a = await soc().weekApproval(rec, doc, lax); if (a.error) return { error: a.error };
    title = a.title; to = a.to; subject = a.subject; html = a.html; meta.posts = a.meta.posts;
  } else {
    const pr = C.guard(rec.caption, rec.jobAddresses || []).concat(SC().postProblems(rec));   /* patch SOC: every platform's version */
    if (pr.length && !retryCard && !lax) return { error: pr.map(function(p){ return p.l; }).join(' ') };
    const img = rec.photoRef ? await signRef(rec.photoRef, 7 * 86400) : '';
    const nets = arr(rec.networks).map(function(v){ const n0 = C.NETWORKS.find(function(x){ return x.v === v; }); return n0 ? n0.l : v; }).join(' · ');
    title = (rec.holiday ? '📣 ' + s(rec.title) + ' post' : '📣 Marketing — social post (' + (nets || 'no network') + ')') + (rec.scheduleAt ? ' · ' + C.ctLabel(rec.scheduleAt) : '');
    to = nets; subject = s(rec.title) || 'Social post';
    html = (img ? '<img src="' + C.esc(img) + '" alt="post picture" style="max-width:100%;border-radius:8px;display:block;margin:0 0 10px">' : '') + '<div>' + C.esc(rec.caption).replace(/\n/g, '<br>') + '</div>';
    meta.image = img; meta.postAt = s(rec.scheduleAt); if ((rec.holiday || rec.ready) && /^https:\/\/crm\.grayco-cs\.com\/img\//.test(s(rec.videoRef))) meta.video = s(rec.videoRef);   /* patch HOLCARD: the card shows when it posts */
    if (rec.versions) html += SC().PLATS.filter(function(x){ return rec.versions[x.v] && arr(rec.networks).indexOf(x.v) >= 0; }).map(function(x){ return '<div style="margin-top:8px"><b>' + C.esc(x.ic + ' ' + x.l) + '</b><br>' + C.esc(SC().captionFor(x.v, rec.versions[x.v])).replace(/\n/g, '<br>') + '</div>'; }).join('');   /* patch SOC */
  }
  const flags = SC().flagsOf(kind, rec, SC().stageCfg(cfg(doc)), { posts: weekPosts });
  meta.view = await PO().view(kind === 'soc_week' ? weekPosts : [rec], doc, projects, flags, kind === 'soc_week');
  if (retryCard) { title = ''; to = ''; }
  /* patch POSTCARDS: no flag names in the title ("a new template" says nothing to the person who approves); what matters is one line under the post */
  return { title: title, to: to, subject: subject, html: html, meta: meta, flags: flags };
}
function PO(){ return require('./mktpost.js'); }   /* patch MKTEITHER: the one set of rules for marketing posts */
/* patch MKTNUMS: what is not out yet gets the right phone numbers and the page of its subject by itself: the drafts, the posts waiting for a yes, the
   approved ones. Only the phone sentence and the link change; a person's own words stay; no new card. A post that is out is never touched. */
function numbersPlan(doc, coll, id){
  const out = [], add = function(c, r, x){ if (x !== r) out.push([c, r.id]); };
  const only = !coll ? null : coll === 'socweeks' ? arr((get(doc, 'socweeks', id) || {}).postIds) : [id];
  if (!coll || coll === 'posts' || coll === 'socweeks') recs(doc, 'posts').forEach(function(p){ if ((!only || only.indexOf(p.id) >= 0) && PN.openPost(p)) add('posts', p, PN.fixPost(p)); });
  if (!coll || coll === 'campaigns') recs(doc, 'campaigns').forEach(function(c){ if ((!only || c.id === id) && /^(|draft|waiting|approved)$/.test(s(c.status))) add('campaigns', c, PN.fixCampaign(c)); });
  return out;
}
function numbersPut(d, plan){ return plan.map(function(x){ const r = get(d, x[0], x[1]); if (!r || (x[0] === 'posts' && !PN.openPost(r))) return null; Object.assign(r, x[0] === 'posts' ? PN.fixPost(r) : PN.fixCampaign(r)); return x; }).filter(Boolean); }
async function numbersIn(doc, coll, id){ const plan = numbersPlan(doc, coll, id); if (!plan.length) return doc; const w = await update(function(d){ return numbersPut(d, plan); }); return w.ok ? w.doc : doc; }
/* every 15 minutes: the records, and the words on the cards that already wait on ✅ Approvals (the same card, the same id) */
async function numbersSweep(doc){
  doc = await numbersIn(doc);
  let q = []; try { q = arr((await kvRow(AQ_KEY)).v); } catch (e) { return doc; }
  const post = PO().isPost, off = function(x){ return !post(x) && PN.fixCard(x) !== x; };
  if (q.some(off)) await require('../portal.js')._core.kvListUpdate(AQ_KEY, function(l){ let n = 0; arr(l).forEach(function(x){ if (!off(x)) return; const f = PN.fixCard(x); x.html = f.html; if (f.text) x.text = f.text; x.updatedAt = nowIso(); n++; }); return n ? { list: l } : null; });
  /* patch POSTCARDS: the card of a post shows its record (meta.view), and a yes is compared with it: it is made new from the record, not patched */
  if (q.some(function(x){ return x && x.status === 'waiting' && post(x); })) { await PO().freshen(); doc = await readDoc(); }
  return doc;
}
/* the words a person changed on a card made before patch POSTCARDS (the e-mail window kept them on the card only) → the record. A card with a view
   has them in the record already: its text is a list of all networks, never a caption */
function takeEdit(rec, item){
  if (!rec || !item || !item.editedAt || !s(item.text) || (item.meta || {}).view || s(item.kind) === 'soc_week') return false;
  const was = s(rec.caption), now = s(item.text); if (was === now) return false; rec.caption = now;
  if (rec.versions) { rec.versions = Object.assign({}, rec.versions); Object.keys(rec.versions).forEach(function(n){ const v = rec.versions[n]; if (v && typeof v.caption === 'string' && (n === 'facebook' || s(v.caption) === was)) rec.versions[n] = Object.assign({}, v, { caption: now }); }); }
  return true;
}

/* ── 1. onto the approvals list (called by portal.js op "queue") ── */
async function queueForApproval(body, who, core){
  const kind = s(body.kind), coll = MKT_KINDS[kind], id = s(body.recId);
  if (!coll || !id) return { status: 400, out: { ok: false, error: 'Bad request' } };
  let data = {}; try { data = await crmData(['customers', 'projects', 'users']); } catch (e) {}
  const role = roleOf(who, data);
  if (role === 'marketing' && !(SC().CONTENT_KINDS[kind] || kind === 'mkt_event' || kind === 'mkt_page' || kind === 'mkt_outreach' || kind === 'mkt_experiment' || kind === 'mkt_feature')) return { status: 403, out: { ok: false, error: 'The Marketing Manager profile cannot send that for approval.' } };   /* patch MM */
  if (role === 'staff' && !body.system) return { status: 403, out: { ok: false, error: 'Only the office or an admin can send marketing for approval.' } };
  const doc = await numbersIn(await readDoc(), coll, id); const rec0 = get(doc, coll, id), rec = rec0 ? Object.assign({}, rec0, { reviewLink: s(cfg(doc).reviewLink) }) : null;
  if (!rec) return { status: 404, out: { ok: false, retry: true, error: 'That draft is not in the cloud yet — try again in a few seconds.' } };
  if (/^(waiting|approved|sending|sent|posting|posted|applied|paid)$/.test(s(rec[stKey(coll)])) && !body.again) return { status: 200, out: { ok: true, already: rec[stKey(coll)], id: rec.apprId } };
  if (kind === 'social_post' && s(rec.socWeek)) { const wk = get(doc, 'socweeks', s(rec.socWeek)); if (wk && s(wk.status) === 'waiting' && arr(wk.postIds).indexOf(id) >= 0) return { status: 200, out: { ok: true, already: 'waiting', id: wk.apprId, week: true } }; }   /* patch POSTCARDS: it is on the card of its week, not on a second one */
  const n = (+rec.submits || 0) + 1, qid = 'appr_mkt_' + id + '_' + n;
  let title, to, subject, html, meta = { recId: id, coll: coll, by: low(who && who.email) };
  if (PO().isPost(kind)) {   /* patch MKTEITHER */
    const c = await postCard(kind, rec, doc, data.projects); if (c.error) return { status: 400, out: { ok: false, error: c.error } };
    title = c.title; to = c.to; subject = c.subject; html = c.html; Object.assign(meta, c.meta);
  } else if (kind === 'mkt_campaign') {
    let aud; try { aud = await audienceFor(rec, data); } catch (e) { return { status: 503, out: { ok: false, error: 'The GrayCo News unsubscribe list cannot be read (run docs/news-unsubscribe.sql) — nothing can be queued blind.' } }; }
    title = '📣 Marketing — e-mail “' + s(rec.title || rec.subject) + '”' + (rec.scheduleAt ? ' · ' + C.ctLabel(rec.scheduleAt) : ' · when approved');
    to = aud.send.length + ' customers (' + C.audLabel(rec.aud) + ')' + (aud.skipped.length ? ' — ' + aud.skipped.length + ' unsubscribed skipped' : '');
    const sample = aud.send[0] || { first: 'Pat', zip: '', kinds: [] };
    const b = campaignBodyFor(rec, sample); subject = b.subject; html = b.html;
    meta.count = aud.send.length; meta.skipped = aud.skipped.length;
  } else if (kind === 'mkt_experiment' || kind === 'mkt_feature') {   /* patch MM: an experiment to run / a CRM feature request — always an admin */
    const isF = kind === 'mkt_feature';
    title = (isF ? '💡 CRM feature request: ' : '🧪 Marketing experiment: ') + s(rec.title); to = isF ? 'The owner → development' : (s(rec.channel) || 'Marketing') + (rec.cost ? ' · est. $' + Math.round(+rec.cost || 0) : '');
    subject = s(rec.title);
    html = '<p><b>' + C.esc(rec.title) + '</b></p>' + (isF ? '<p>' + C.esc(rec.detail || rec.notes || '').replace(/\n/g, '<br>') + '</p><p class="m">Why it helps: ' + C.esc(rec.why || rec.goal || '') + '</p>'
      : '<p>Goal: ' + C.esc(rec.goal) + ' · Channel: ' + C.esc(rec.channel) + ' · Cost estimate: $' + C.esc(Math.round(+rec.cost || 0)) + '<br>Dates: ' + C.esc(rec.start || '?') + ' → ' + C.esc(rec.end || '?') + '<br>How we measure: ' + C.esc((rec.measure && (rec.measure.campaign || rec.measure.source)) || '—') + '</p><p>' + C.esc(rec.notes || '').replace(/\n/g, '<br>') + '</p>');
    if (isF) { try { await featureLog(rec, 'waiting', who); } catch (e) {} }
  } else if (kind === 'mkt_addraft') {   /* patch SOC: a Google Ads draft / a boost — restoration only (cfg.main.adsFocus); the CRM never spends */
    if (!SC().adsAllowed(cfg(doc).adsFocus, { service: rec.service || '', title: rec.name || rec.title })) return { status: 400, out: { ok: false, error: 'Ads focus: paid ads are for ' + Object.keys(SC().adsFocusOf(cfg(doc).adsFocus)).filter(function(k){ return SC().adsFocusOf(cfg(doc).adsFocus)[k] > 0; }).join(', ') + ' only.' } };
    title = '📣 Marketing — paid ads draft: ' + s(rec.name || rec.title); to = rec.kind === 'boost' ? 'Facebook / Instagram boost' : 'Google Ads (built by hand from the file)'; subject = s(rec.name || rec.title); html = SC().addraftHtml(rec);
  } else if (kind === 'mkt_ad' || kind === 'mkt_payout' || kind === 'mkt_event' || kind === 'mkt_giveaway' || kind === 'mkt_page' || kind === 'mkt_outreach') {   /* patch MKT2 */
    if (kind !== 'mkt_event' && kind !== 'mkt_page' && kind !== 'mkt_outreach' && role !== 'admin' && !body.system) return { status: 403, out: { ok: false, error: 'Only an admin can send this for approval.' } };
    const a = mkt2().approvalFor(kind, rec, doc); title = a.title; to = a.to; subject = a.subject; html = a.html;
  } else {
    title = '📣 Marketing — door hangers / postcards near ' + (s(rec.street) || 'a finished job'); to = (+rec.count || 0) + ' homes';
    subject = 'Neighbor marketing: ' + s(rec.street); html = '<p>Print and deliver ' + C.esc(rec.count || '') + ' door hangers on ' + C.esc(rec.street) + ' (' + C.esc(rec.city) + '). The list and the printable door hanger are in Marketing → Neighborhood.</p>';
  }
  /* patch SOC: the approval stage (cfg.main.apprStage) decides who approves; stage 3 lets a known template post by itself after a 24-hour veto */
  const weekPosts = kind === 'soc_week' ? arr(rec.postIds).map(function(x){ return get(doc, 'posts', x); }).filter(Boolean) : [];
  const rt = SC().route(SC().stageCfg(cfg(doc)), kind, rec, { posts: weekPosts });
  const ttPost = (kind === 'social_post' || kind === 'soc_week') && TT().trendTimed(rec, weekPosts);   /* patch MKTTRENDS: a post timed by 📈 Trends always waits for an Owner or the Marketing Manager — never by itself, never the office alone */
  if (ttPost) { rt.auto = false; rt.office = false; meta.neverAuto = true; meta.trendTimed = true; }
  if (rec.holiday) { rt.auto = false; meta.neverAuto = true; meta.holiday = s(rec.holiday); }   /* patch HOLPOST (owner 12/23): a holiday post always waits for a person (an admin or the office) */
  const calPost = kind === 'social_post' && rec.cal === true; if (calPost) { rt.auto = false; meta.neverAuto = true; }   /* patch POSTCAL: a post from the calendar too — never by itself, at any stage */
  if (body.system && kind !== 'soc_week') { rt.auto = false; meta.neverAuto = true; }   /* patch MKTCONNECT: what the CRM made by itself always waits for a person's Approve, at any stage */
  /* patch MKTEITHER (owner 12/28): a post goes out by itself only after an Admin turned on "Post by itself without a review", whatever stage is
     saved: then an ordinary post or week with nothing flagged, a day after it was made. Every card made here waits for a person. */
  const isPost = PO().isPost(kind);
  if (isPost) { rt.auto = !rt.flags.length && !ttPost && !rec.holiday && !calPost && !body.system && await PO().autoOn(); if (rt.auto) rt.veto = 24;   /* patch BESTTIME (owner 12/28: "we do have to approve all auto ads"): the week the CRM made waits too; the switch is only for what a person sent */ meta.neverAuto = true; }
  meta.stage = rt.stage; meta.flags = rt.flags;
  if (rt.auto) {
    const veto = new Date(nowFn() + rt.veto * 3600e3).toISOString();
    const ids = kind === 'soc_week' ? weekPosts.map(function(x){ return x.id; }) : coll === 'posts' ? [id] : [];
    await update(function(d){ const ch = [], r = get(d, coll, id); if (!r) return null; r[stKey(coll)] = 'approved'; r.approvedBy = isPost ? 'Posts by itself' : 'Autopilot (stage 3)'; r.approvedAt = nowIso(); r.vetoUntil = veto; r.autoApproved = true; if (coll === 'posts' && (!r.scheduleAt || r.scheduleAt < veto)) r.scheduleAt = veto; ch.push([coll, id]);
      ids.forEach(function(pid){ const x = get(d, 'posts', pid); if (!x || !/^(draft|waiting|rejected)$/.test(s(x.status) || 'draft')) return; x.status = 'approved'; x.approvedBy = isPost ? 'Posts by itself' : 'Autopilot (stage 3)'; x.approvedAt = nowIso(); x.autoApproved = true; x.vetoUntil = veto; if (!x.scheduleAt || x.scheduleAt < veto) x.scheduleAt = veto; if (x.id !== id) ch.push(['posts', x.id]); });
      return ch; });
    return { status: 200, out: { ok: true, auto: true, vetoUntil: veto, stage: 3 } };
  }
  /* patch MM: the Marketing Manager approves at stage 2+ what the office could (setting, default on) — never a flagged draft, never paid ads */
  let mmS = { approvesStage2: false }; try { mmS = await require('./mm.js').settings(); } catch (e) {}
  const mmOk = isPost /* patch MKTEITHER: every post, a flag only warns */ || (rt.office && !rt.flags.length && kind !== 'mkt_addraft' && rt.stage >= 2 && mmS.approvesStage2 === true) || (ttPost && !rt.flags.length);   /* patch MKTTRENDS: + a trend-timed post with no flag */
  meta.mmOk = mmOk;
  const ok = await core.queueApproval({ mmOk: mmOk, id: qid, kind: kind, steps: isPost ? ['admin'] : undefined, noTodo: isPost, title: title + (rt.flags.length && !rec.holiday && !isPost ? ' ⚑ ' + rt.flags.map(function(f){ return SC().FLAG_L[f] || f; }).join(', ') : ''), pid: s(rec.jobId), jobName: s(rec.jobName), pm: null, to: to, subject: subject, html: html, attachments: [], meta: meta, officeOk: rt.office || !!rec.holiday || calPost, flags: rt.flags });
  if (ok && rt.office && !isPost) { try { await core.officeTodo('mkt_appr_' + qid, '✅ Approve marketing: ' + (s(rec.title) || subject || 'a draft'), 'Approvals → ' + title + '. Stage ' + rt.stage + ': the office approves this one.'); } catch (e) {} }
  if (!ok) return { status: 502, out: { ok: false, error: 'Could not put it on the approvals list — try again.' } };
  await update(function(d){ const r = get(d, coll, id); if (!r) return null; r[stKey(coll)] = 'waiting'; r.apprId = qid; r.submits = n; r.submittedBy = low(who && who.email); r.submittedAt = nowIso(); r.reason = ''; return [[coll, id]]; });
  return { status: 200, out: { ok: true, id: qid, queued: true } };
}

/* ── 2. approved / rejected on the approvals list (portal.js calls these) ── */
async function onApproved(item){
  if (s(item.kind) === 'mkt_spend') return TT().onSpendApproved(item);   /* patch MKTTRENDS: applied through the Google Ads API (or recorded + the steps by hand) */
  const m = item.meta || {}, coll = m.coll || MKT_KINDS[item.kind], id = s(m.recId);
  if (coll === 'posts') { try { const h0 = get(await readDoc(), 'posts', id); if (require('./holpost.js').passed(h0, nowFn())) return { ok: false, error: 'That day has passed, so this holiday post was not posted.' }; } catch (e) {} }   /* patch HOLPOST */
  const last = (item.approvals || []).slice(-1)[0] || {};
  if (PO().isPost(item) && (last.auto === true || low(last.role) === 'auto')) return { ok: false, error: 'A post waits for an Admin or the Marketing Manager.' };   /* patch MKTEITHER */
  let edited = false;   /* patch MKTFIX */
  const r = await update(function(d){
    const rec = get(d, coll, id); if (!rec) return null;
    if (/^edited:/.test(s(rec.apprId))) { edited = true; return null; }   /* patch MKTFIX: changed after it was sent for approval (_lib/mm.js) */
    if (coll === 'posts' && /^(posting|posted)$/.test(s(rec.status))) return null;   /* patch MKTEITHER: the same yes heard twice: it is on its way or out already */
    rec[stKey(coll)] = 'approved'; rec.approvedBy = s(last.by) || 'admin'; rec.approvedEmail = s(last.email); rec.approvedAt = nowIso(); rec.apprId = s(item.id);
    if (coll === 'posts') takeEdit(rec, item);   /* patch MKTNUMS: the words a person changed on an older card go out too */
    if (coll === 'campaigns' && item.editedAt) { rec.subject = s(item.subject) || rec.subject; rec.approvedHtml = String(item.html || ''); }
    if (coll === 'posts') { if (PN.openPost(rec)) Object.assign(rec, PN.fixPost(rec)); } else if (coll === 'campaigns') Object.assign(rec, PN.fixCampaign(rec));   /* patch MKTNUMS */
    if (coll === 'posts' && !rec.scheduleAt) rec.scheduleAt = nowIso();
    if (coll === 'posts' && rec.cal) {   /* patch POSTCAL: a retry forgets only what failed; a yes that came after the post's time gets the next good time */
      if (s(item.kind) === 'mkt_postretry') { const res = Object.assign({}, rec.results || {}); Object.keys(res).forEach(function(n){ if (!(res[n] && (res[n].ok || res[n].notLinked))) delete res[n]; }); rec.results = res; }
      else if (Date.parse(rec.scheduleAt) <= nowFn() && PC().nowOk(rec, recs(d, 'posts'), nowFn())) { rec.scheduleAt = nowIso(); rec.netAt = null; }   /* patch MKTEITHER: the yes sends it now (by day, 3 hours from another post) */
      else PC().late(d, rec, nowFn());
    }
    const ch = [[coll, id]];
    if (coll === 'socweeks') numbersPut(d, numbersPlan(d, 'socweeks', id));   /* patch MKTNUMS (its posts are stamped just below) */
    if (coll === 'socweeks') soc().afterWeekApproved(d, rec, { by: last.by, email: last.email, apprId: item.id }).forEach(function(x){ ch.push(x); });   /* patch SOC */
    if (/admin/.test(low(last.role)) && SC().CONTENT_KINDS[item.kind]) {   /* patch SOC: an admin approved this kind of draft → a known template for stage 3 */
      const posts = coll === 'socweeks' ? arr(rec.postIds).map(function(x){ return get(d, 'posts', x); }).filter(Boolean) : [];
      const c0 = get(d, 'cfg', 'main') || { id: 'main' }, a0 = Object.assign({}, c0.apprStage || {}), known = arr(a0.known).slice();
      SC().tplKeys(item.kind, rec, posts).forEach(function(k){ if (known.indexOf(k) < 0) known.push(k); });
      if (known.length !== arr(a0.known).length) { a0.known = known.slice(-200); c0.apprStage = a0; c0.id = 'main'; (d.cfg = d.cfg || {}).main = c0; ch.push(['cfg', 'main']); }
    }
    return ch;
  });
  if (edited) return { ok: false, error: 'Not sent: the Marketing Manager changed this draft after it was sent for approval. It is back in his drafts — approve the new version when he sends it again.' };   /* patch MKTFIX */
  if (!r.ok) return { ok: false, error: 'Approved, but the marketing record could not be updated — try again.' };
  if (coll === 'adchanges' || coll === 'payouts' || coll === 'roofevents' || coll === 'giveaways' || coll === 'citypages' || coll === 'outreach') {   /* patch MKT2 */
    try { const r2 = get(r.doc, coll, id); if (r2) await mkt2().afterApproved(item.kind, r2, item, { officeTodo: require('../portal.js')._core.officeTodo }); } catch (e) {}
  }
  if (coll === 'experiments' || coll === 'features') {   /* patch MM: an approved experiment may run; an approved feature request goes to development */
    try { const r3 = get(r.doc, coll, id); if (coll === 'experiments') await update(function(d){ const x = get(d, 'experiments', id); if (!x || (x.stage && x.stage !== 'idea')) return null; x.stage = 'approved'; return [['experiments', id]]; });
      else await featureLog(r3 || { id: id }, 'approved', { email: last.email, name: last.by }); } catch (e) {}
  }
  if (coll === 'addrafts') {   /* patch SOC: approved ads draft → a person builds it (nothing is spent by the CRM) */
    try { const a = get(r.doc, 'addrafts', id); await require('../portal.js')._core.officeTodo('mkt_ads_' + id, (a && a.kind === 'boost' ? '🚀 Boost on Facebook: ' : '🔎 Build in Google Ads: ') + s(a && (a.name || a.title)), 'Approved paid-ads draft. Marketing → 🚨 Restoration ads → ' + (a && a.kind === 'boost' ? 'open the post in Meta Business Suite → Boost (set the amount there).' : 'download the Google Ads Editor file, import it, set the budget in Google Ads.') + ' The CRM never spends money by itself.'); } catch (e) {}
  }
  if (coll === 'neighbors') {
    try { const core = require('../portal.js')._core; await core.officeTodo('mkt_nb_' + id, 'Print & deliver door hangers on ' + s(get(r.doc, 'neighbors', id) && get(r.doc, 'neighbors', id).street), 'Marketing → Neighborhood has the list, the CSV and the printable door hanger.'); } catch (e) {}
  }
  return { ok: true, scheduled: true };
}
async function onRejected(item, me){
  if (s(item.kind) === 'mkt_spend') return TT().onSpendRejected(item, me);   /* patch MKTTRENDS: dismissed — recorded */
  const m = item.meta || {}, coll = m.coll || MKT_KINDS[item.kind], id = s(m.recId);
  if (!coll || !id) return;
  if (coll === 'features') { try { await featureLog({ id: id }, 'rejected', me); } catch (e) {} }   /* patch MM */
  await update(function(d){ const rec = get(d, coll, id); if (!rec || rec.apprId !== s(item.id)) return null; rec[stKey(coll)] = 'rejected'; rec.reason = s(item.reason); rec.rejectedBy = s(me && me.by); return [[coll, id]]; });
}
/* the approvals list said so, but the record did not hear it (a reject, or an approve whose update failed) */
async function reconcile(doc){
  let q = []; try { const r = await kvRow(AQ_KEY); q = arr(r.v); } catch (e) { return 0; }
  const by = {}; q.forEach(function(x){ if (x && x.id) by[x.id] = x; });
  const fix = [];
  Object.keys(MKT_KINDS).forEach(function(k){ recs(doc, MKT_KINDS[k]).forEach(function(rec){ const it = rec.apprId && by[rec.apprId]; if (!it || rec[stKey(MKT_KINDS[k])] !== 'waiting') return; if (it.status === 'rejected' || it.status === 'sent') fix.push(it); }); });
  for (const it of fix) { if (it.status === 'rejected') await onRejected(it, { by: it.rejectedBy }); else await onApproved(it); }
  return fix.length;
}

/* ── 3. sending: approved campaigns whose time came, approved posts whose time came ── */
async function sendCampaign(rec, deadline){
  const claim = 'k' + crypto.randomBytes(5).toString('hex');
  const c1 = await update(function(d){ const r = get(d, 'campaigns', rec.id); if (!r || !(r.status === 'approved' || (r.status === 'sending' && nowFn() - Date.parse(r.claimAt || 0) > 10 * 60e3))) return null; r.status = 'sending'; r.claim = claim; r.claimAt = nowIso(); r.startedAt = r.startedAt || nowIso(); return [['campaigns', r.id]]; });
  const mine = get(c1.doc, 'campaigns', rec.id);
  if (!mine || mine.claim !== claim) return { skipped: 'busy' };
  let data, aud;
  try { data = await crmData(['customers', 'projects']); aud = await audienceFor(mine, data); }
  catch (e) { await update(function(d){ const r = get(d, 'campaigns', rec.id); if (!r || r.claim !== claim) return null; r.status = 'approved'; r.lastError = 'The unsubscribe list could not be read — nothing was sent.'; return [['campaigns', r.id]]; }); return { error: 'suppression' }; }
  mine.reviewLink = s(cfg(c1.doc).reviewLink);
  const logRow = await kvRow(LOG_KEY).catch(function(){ return { v: {} }; });
  const log = logRow.v && typeof logRow.v === 'object' ? logRow.v : {};
  const L = log[rec.id] = log[rec.id] || {};
  aud.skipped.forEach(function(e){ if (!L[e]) L[e] = { st: 'unsubscribed', at: nowIso() }; });
  let n = 0, more = false;
  for (const c of aud.send) {
    if (L[c.email] && L[c.email].st !== 'failed') continue;
    if (nowFn() > deadline) { more = true; break; }
    const b = campaignBodyFor(mine, c);
    const res = await news().sendNews({ to: c.email, subject: b.subject, html: b.html });
    L[c.email] = { st: res.skipped ? (/before January/.test(s(res.skipped)) ? 'portal only (customer from before ' + require('./startday.js').LABEL + ')' : 'unsubscribed') : (res.ok ? 'sent' : 'failed'), at: nowIso(), err: res.ok ? '' : s(res.error || res.status) };
    n++;
    if (n % 10 === 0) { try { await kvPut(LOG_KEY, log); } catch (e) {} }
    await sleep(+process.env.MKT_SEND_GAP_MS || 250);
  }
  try { await kvPut(LOG_KEY, log); } catch (e) {}
  const vals = Object.keys(L).map(function(k){ return L[k]; });
  const stats = { total: aud.send.length + aud.skipped.length, sent: vals.filter(function(x){ return x.st === 'sent'; }).length, skipped: vals.filter(function(x){ return x.st === 'unsubscribed' || /^portal only/.test(x.st); }).length, failed: vals.filter(function(x){ return x.st === 'failed'; }).length };
  await update(function(d){ const r = get(d, 'campaigns', rec.id); if (!r || r.claim !== claim) return null; r.stats = stats; if (more) { r.status = 'approved'; r.claim = ''; } else { r.status = 'sent'; r.sentAt = nowIso(); } return [['campaigns', r.id]]; });
  return { sent: n, more: more, stats: stats };
}
async function publishPost(rec){
  rec = PN.fixPost(rec);   /* patch MKTNUMS: the last look before it goes out */
  const st = await soc().status();   /* patch SOC: + TikTok / LinkedIn */
  const cal = PC().dueNets(rec, nowFn());   /* patch POSTCAL: a calendar post goes to each network at that network's own time */
  const want = cal || arr(rec.networks);
  /* patch SOC: the platforms that cannot post by themselves → one Ready-to-post To-Do (caption + picture + Open app) */
  const done0 = rec.results || {}, noMedia = !rec.photoRef && !rec.videoRef;
  if (cal) {   /* patch POSTCAL: a network that is not linked is said so on the calendar — no copy-and-paste To-Do, and the others still post */
    const offN = want.filter(function(n){ return !st[n] || (noMedia && n === 'instagram'); });
    if (offN.length && !arr(rec.networks).some(function(n){ return st[n]; })) { if (!rec.needsManual) await update(function(d){ const r = get(d, 'posts', rec.id); if (!r || r.status !== 'approved') return null; r.needsManual = true; r.lastError = 'Not posted: Facebook, Instagram and Google are not linked yet.'; return [['posts', r.id]]; }); return { manual: true, notLinked: true }; }
    if (offN.length) {
      await update(function(d){ const r = get(d, 'posts', rec.id); if (!r || r.status !== 'approved') return null; r.results = Object.assign({}, r.results || {}); offN.forEach(function(n){ if (!r.results[n]) r.results[n] = { ok: false, manual: true, notLinked: true, at: nowIso() }; }); calStatus(r, ''); return [['posts', r.id]]; });
      if (!want.some(function(n){ return offN.indexOf(n) < 0; })) return { notLinked: offN };
    }
  }
  const manualNets = cal ? [] : want.filter(function(n){ return (!st[n] || (noMedia && (n === 'instagram' || n === 'tiktok'))) && !(done0[n] && (done0[n].ok || done0[n].manual)); });
  if (manualNets.length) {
    const tid = await soc().readyTodo(rec, manualNets);
    await update(function(d){ const r = get(d, 'posts', rec.id); if (!r) return null; r.results = Object.assign({}, r.results || {}); manualNets.forEach(function(n){ r.results[n] = { ok: false, manual: true, todo: tid, at: nowIso() }; }); r.readyTodo = tid; return [['posts', r.id]]; });
    rec = Object.assign({}, rec, { results: Object.assign({}, done0) }); manualNets.forEach(function(n){ rec.results[n] = { manual: true }; });
  }
  if (!want.some(function(n){ return st[n] && !(noMedia && (n === 'instagram' || n === 'tiktok')) && !(rec.results && rec.results[n] && rec.results[n].ok); })) {
    if (!rec.needsManual) await update(function(d){ const r = get(d, 'posts', rec.id); if (!r || r.status !== 'approved') return null; r.needsManual = true; r.lastError = 'Not connected yet — use the Ready-to-post pack (on the To-Do) or “Copy + open” in Marketing → Social, or connect the networks (Marketing → 🔌 Connections).'; return [['posts', r.id]]; });
    return { manual: true };
  }
  const claim = 'p' + crypto.randomBytes(5).toString('hex');
  const c1 = await update(function(d){ const r = get(d, 'posts', rec.id); if (!r || r.status !== 'approved') return null; if (PN.openPost(r)) Object.assign(r, PN.fixPost(r)); /* patch MKTNUMS */ r.status = 'posting'; r.claim = claim; r.claimAt = nowIso(); r.tried = want.filter(function(n){ return st[n] && !(r.results && r.results[n] && r.results[n].ok); }); return [['posts', r.id]]; });
  let mine = get(c1.doc, 'posts', rec.id);
  if (!mine || mine.claim !== claim) return { skipped: 'busy' };
  mine = PN.fixPost(mine);
  const img = mine.photoRef ? await signRef(mine.photoRef, 3600) : '';
  const imgs = arr(mine.photoRefs).length > 1 ? (await Promise.all(arr(mine.photoRefs).slice(0, 10).map(function(r){ return signRef(r, 3600); }))).filter(Boolean) : [];   /* patch MKTPLAN: a photo set */
  const noPic = !mine.photoRef && !mine.videoRef;   /* patch SOC: a platform connected since its Ready-to-post pack posts now; one that needs a picture waits for the pack */
  const nets = want.filter(function(n){ return st[n] && !(noPic && (n === 'instagram' || n === 'tiktok')) && !(mine.results && mine.results[n] && mine.results[n].ok); });
  const vid = /\.(mp4|mov|m4v)(\?|$)/i.test(s(mine.videoRef)) ? await signRef(mine.videoRef, 6 * 3600) : '';   /* patch MKTTRENDS: a video → Facebook video / Instagram Reel */
  const res = await social().publish({ caption: mine.caption, captions: soc().captionsFor(mine), imageUrl: img, imageUrls: imgs, videoUrl: vid, networks: nets, link: mine.link || '', extra: mine.jobAddresses || [], names: mine.names || [], nameOk: !!mine.nameOk, photoRef: mine.photoRef || '', videoRef: mine.videoRef || '' });
  await update(function(d){
    const r = get(d, 'posts', rec.id); if (!r || r.claim !== claim) return null;
    r.results = Object.assign({}, r.results || {}); Object.keys(res).forEach(function(k){ if (k !== '_error') r.results[k] = Object.assign({ at: nowIso() }, res[k]); });
    const oks = Object.keys(r.results).filter(function(k){ return r.results[k] && r.results[k].ok; });
    if (cal) { nets.forEach(function(n){ if (!r.results[n]) r.results[n] = { ok: false, error: s(res._error) || 'No answer from the network.', at: nowIso() }; }); r.status = 'approved'; r.claim = ''; calStatus(r, s(res._error)); return [['posts', r.id]]; }   /* patch POSTCAL */
    if (res._error) { r.status = 'failed'; r.lastError = res._error; }
    else if (oks.length) { r.status = 'posted'; r.postedAt = r.postedAt || nowIso(); r.lastError = Object.keys(r.results).filter(function(k){ return !r.results[k].ok && !r.results[k].manual; }).map(function(k){ return r.results[k].error; }).join(' ').slice(0, 400); }
    else { r.status = 'failed'; r.lastError = Object.keys(r.results).filter(function(k){ return !r.results[k].manual; }).map(function(k){ return r.results[k].error; }).join(' ').slice(0, 400); }
    return [['posts', r.id]];
  });
  return res;
}
/* patch POSTCAL: where a calendar post stands after a network was tried: others still to come → approved; else posted (any went out) / failed */
function calStatus(r, err){
  const R0 = r.results || {}, nets = arr(r.networks), left = nets.filter(function(n){ return !R0[n]; }), ok = nets.some(function(n){ return R0[n] && R0[n].ok; }), errs = nets.filter(function(n){ return R0[n] && !R0[n].ok && !R0[n].manual; });
  r.lastError = errs.map(function(n){ return s(R0[n].error); }).filter(Boolean).join(' ').slice(0, 400);
  if (ok && !r.postedAt) r.postedAt = nowIso();
  if (left.length) return;
  if (ok) r.status = 'posted'; else if (errs.length) { r.status = 'failed'; r.lastError = r.lastError || err; } else r.needsManual = true;
}
/* patch MKTEITHER: the server stopped while a post was going out: it may be out already, so it is never sent again by itself. A person looks at
   the page, then presses Try again. The claim stays: if that first run is only slow, its answer still counts. */
async function cutOff(p){
  await update(function(d){ const r = get(d, 'posts', p.id); if (!r || r.status !== 'posting' || r.claim !== p.claim) return null; const nets = (arr(r.tried).length ? arr(r.tried) : arr(r.networks)).filter(function(n){ return !(r.results && r.results[n]); });
    r.results = Object.assign({}, r.results || {}); nets.forEach(function(n){ r.results[n] = { ok: false, error: PO().UNSURE, at: nowIso() }; });
    if (r.cal) { r.status = 'approved'; calStatus(r, PO().UNSURE); } else { r.status = arr(r.networks).some(function(n){ return r.results[n] && r.results[n].ok; }) ? 'posted' : 'failed'; r.lastError = PO().UNSURE; } return [['posts', r.id]]; });
  return { id: p.id, unsure: true };
}
/* one approved post whose time came → what happened, or null (patch MKTEITHER: also called right after a person's yes) */
async function postOne(p, now){
  if (p.status === 'posting') return now - (Date.parse(p.claimAt) || 0) > 10 * 60e3 ? await cutOff(p) : null;
  if (require('./holpost.js').passed(p, now) || soc().tooLate(p, now)) return null;   /* patch HOLPOST: a late holiday greeting never posts */
  if (p.needsManual && now - (Date.parse(p.scheduleAt || p.approvedAt || p.updatedAt || p.at) || 0) > 2 * 864e5) return null;   /* patch FBLINK: the day Facebook is linked, old copy-and-paste posts do not all go out at once */
  if (p.status === 'approved' && !yesBy(p)) return null;   /* patch BESTTIME: nobody's name on the yes: it waits for a person */
  if (p.vetoUntil && Date.parse(p.vetoUntil) > now) return null;   /* patch SOC: stage 3 — the 24-hour veto window */
  if (p.status === 'approved' && (!p.scheduleAt || Date.parse(p.scheduleAt) <= now) && !(p.needsManual && !social().status().any)) {
    if (p.cal) {   /* patch POSTCAL: only when one of its networks is due, and never within 3 hours of another post (read again: one may have just gone out) */
      if (p.status === 'approved' && !PC().dueNets(p, now).length) return null;
      if (PC().tooSoon(p, recs(await readDoc(), 'posts'), nowFn())) return { id: p.id, later: true };
    }
    /* patch MKTTRENDS (owner 12/13): data-entry mode HOLDS an approved post — not posted, not marked posted (the pause would only
       pretend); it goes out at the first run after the mode is over */
    let held = true; try { held = await require('./pause.js').isPaused(); } catch (e) { held = true; }
    /* patch HOLPOST (owner 12/23: "if we press approve it'll post for us"): a post a PERSON approved goes to GrayCo's own pages in data-entry
       mode too. One already held before this change stays held until the mode ends (an old post never jumps out); one approved by itself stays held. */
    const byPerson = !!(s(p.approvedEmail) || s(p.approvedBy)) && p.autoApproved !== true && !p.heldPause;
    if (held && byPerson) return { id: p.id, r: await require('./custquiet.js').run('approvedpost', function(){ return publishPost(p); }, { approvedPost: s(p.id) }) };
    if (held) { if (!p.heldPause) { await update(function(d){ const r = get(d, 'posts', p.id); if (!r || r.heldPause) return null; r.heldPause = nowIso(); r.lastError = 'Held — data-entry mode is on. It posts at its first run after the mode ends.'; return [['posts', p.id]]; }); } return { id: p.id, held: true }; }
    if (p.heldPause) await update(function(d){ const r = get(d, 'posts', p.id); if (!r) return null; r.heldPause = ''; r.lastError = ''; return [['posts', p.id]]; });
    return { id: p.id, r: await publishPost(p) };
  }
  return null;
}
/* patch MKTEITHER: right after the yes. A video or a big photo set takes too long to wait for, so the 15-minute job sends it */
async function postNow(ids){
  const now = nowFn(), out = []; for (const id of arr(ids)) { const p = get(await readDoc(), 'posts', id); if (!p || p.deleted || s(p.videoRef) || arr(p.photoRefs).length > 4) continue; const r = await postOne(p, now); if (r) out.push(r); } return out;
}
/* patch MKTEITHER: a post that was let through by itself before (stage 3) goes back to a person while the switch is off */
function yesBy(p){ return !!(s(p.approvedBy) || s(p.approvedEmail)); }   /* patch BESTTIME: a yes always has a name */
async function backToPeople(doc){
  let l = recs(doc, 'posts').filter(function(p){ return p.status === 'approved' && !Object.keys(p.results || {}).length && (p.autoApproved === true || (/^auto/i.test(s(p.approvedBy)) && !s(p.approvedEmail)) || !yesBy(p)); }); if (!l.length) return 0;
  if (await PO().autoOn()) l = l.filter(function(p){ return p.autopilot || !yesBy(p); }); if (!l.length) return 0;   /* patch BESTTIME: with the switch on, what the CRM made by itself still goes to a person */
  const weeks = {}, single = []; l.forEach(function(p){ if (s(p.socWeek) && get(doc, 'socweeks', p.socWeek)) weeks[p.socWeek] = 1; else single.push(p.id); });
  await update(function(d){ const ch = [], off = function(c, id){ const r = get(d, c, id); if (!r) return; r.status = 'draft'; r.approvedBy = ''; r.approvedAt = ''; r.autoApproved = false; r.vetoUntil = ''; r.heldPause = ''; r.lastError = ''; ch.push([c, id]); }; l.forEach(function(p){ off('posts', p.id); }); Object.keys(weeks).forEach(function(w){ off('socweeks', w); }); return ch; });
  const who = { email: 'autopilot@grayco-cs.com', role: 'admin' }, core = require('../portal.js')._core;
  for (const id of single) { try { await queueForApproval({ kind: 'social_post', recId: id, system: true }, who, core); } catch (e) {} }
  for (const w of Object.keys(weeks)) { try { await queueForApproval({ kind: 'soc_week', recId: w, system: true }, who, core); } catch (e) {} }
  return l.length;
}
async function runDue(o){
  o = o || {}; const deadline = nowFn() + (o.budgetMs || 18000), out = { campaigns: [], posts: [], reconciled: 0 };
  let doc = await readDoc();
  out.reconciled = await reconcile(doc);
  if (out.reconciled) doc = await readDoc();
  try { out.passed = await soc().sweepPassed(doc); } catch (e) { out.passedError = s(e && e.message); }   /* patch MKTCONNECT: a week that is over leaves Approvals; an old post never goes out late */
  try { out.back = await backToPeople(doc); } catch (e) { out.backError = s(e && e.message); }   /* patch MKTEITHER */
  if (out.passed !== 0 || out.back) doc = await readDoc();
  try { doc = await numbersSweep(doc); } catch (e) { out.numbersError = s(e && e.message); }   /* patch MKTNUMS */
  const now = nowFn();
  for (const p of recs(doc, 'posts')) {
    if (nowFn() > deadline) break;
    const r = await postOne(p, now); if (r) out.posts.push(r);
  }
  for (const c of recs(doc, 'campaigns')) {
    if (nowFn() > deadline) break;
    if ((c.status === 'approved' || c.status === 'sending') && (!c.scheduleAt || Date.parse(c.scheduleAt) <= now)) out.campaigns.push({ id: c.id, r: await sendCampaign(c, deadline) });
  }
  return out;
}

/* ── 4. Autopilot: the drafts (each one goes to Approvals) ── */
function sharedPhotos(data, pid){
  return arr(data.gc_photos).filter(function(r){ return r && r.deleted !== true && r.source !== 'ccflag' && s(r.jobId) === s(pid) && s(r.ref) && (r.shared === true || (r.shared == null && s(r.tag) !== 'Damage')); })
    .sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; });
}
function reviewReplyDraft(r){
  const first = s(r.author).split(/\s+/)[0] || 'there';
  if ((+r.rating || 0) >= 4) return 'Thank you, ' + first + '! It was a pleasure working with you. We’re glad you’re happy with the work — and we’re always here if you need anything. — The GrayCo team';
  return 'Thank you for the feedback, ' + first + '. We’re sorry we fell short. Please call our office at ' + C.BRAND.phone + ' so we can make it right. — The GrayCo team';   /* NONAMES: no person's name in a reply draft */
}
async function autopilot(o){
  o = o || {};
  const core = require('../portal.js')._core;
  let doc = await readDoc();
  const A = autoCfg(doc);
  if (!A.on && !o.force) return { off: true };
  const nowMs = nowFn(), mo = C.monthKey(nowMs), month = +mo.slice(5, 7);
  const state = get(doc, 'auto', 'state') || { id: 'state', weeks: {}, months: {}, jobs: {}, reviews: {} };
  const made = { posts: [], campaigns: [], neighbors: [], reviews: [] };
  let data = {}; try { data = await crmData(['customers', 'projects', 'users', 'gc_photos']); } catch (e) {}
  const JAc = require('./job-auto.js');
  const projects = arr(data.projects).filter(function(p){ return p && p.deleted !== true && !JAc.otherCo(p); });   /* patch COTRAIN: Autopilot is Construction's — never a Mitigation / Environmental job's photos, address or customer */
  const newRecs = [];
  const socOn = planOn(doc);   /* the week's posts are the Sunday plan's (soc.scheduled: ONE card). Switched off by a person = no weekly posts, never single cards instead */
  let thanks = A.reviewThanks && !socOn && !recs(doc, 'posts').some(function(p){ return p.kind === 'review' && p.autopilot && nowMs - (Date.parse(p.createdAt) || 0) < 7 * 864e5; });   /* without the plan: one thank-you card a week at most */
  if (A.monthlyEmail && (!state.months[mo] || o.forceMonth)) {
    const t = C.seasonalFor(month)[0];
    const sendAt = C.nextSlots(nowMs, 1, [{ d: 2, h: 10, m: 0 }])[0];
    if (t) newRecs.push(['campaigns', { id: rid('camp'), tpl: t.id, title: t.name + ' — ' + mo, ctitle: t.title, subject: t.subject, preheader: t.preheader, body: t.body, cta: t.cta, aud: t.audience, scheduleAt: sendAt, status: 'draft', autopilot: true, createdAt: nowIso() }]);
    const ann = C.audience(data, { type: 'anniversary' }, nowIso());
    if (ann.length) { const h = C.tplById('home_report'); newRecs.push(['campaigns', { id: rid('camp'), tpl: 'home_report', title: 'Home report — ' + mo, ctitle: h.title, subject: h.subject, preheader: h.preheader, body: h.body, cta: h.cta, aud: { type: 'anniversary' }, scheduleAt: sendAt, status: 'draft', autopilot: true, createdAt: nowIso() }]); }
    state.months[mo] = nowIso();
  }
  if (A.neighbor) {
    const since = new Date(nowMs - 21 * 864e5).toISOString().slice(0, 10);
    projects.filter(function(p){ return C.isDone(p) && (C.doneDate(p) || '') >= since && !state.jobs[s(p.id)] && /\d/.test(s(p.address)); }).slice(0, 5).forEach(function(p){
      const street = C.streetOnly(p.address), zip = C.zipOf(p.address);
      newRecs.push(['neighbors', { id: rid('nb'), jobId: s(p.id), jobName: s(p.name), street: street, city: C.areaOf(p), zip: zip, count: 40, kind: C.kindOf(p), status: 'draft', autopilot: true, createdAt: nowIso() }]);
      state.jobs[s(p.id)] = nowIso();
    });
  }
  /* new Google reviews (when the Business Profile is connected) → a reply draft (office approves) and, for 5 stars, a thank-you post */
  if (social().status().gbpReviews) {
    try {
      const have = {}; recs(doc, 'reviews', true).forEach(function(r){ if (r.gid) have[r.gid] = 1; });
      (await social().gbpReviews()).forEach(function(g){
        if (have[g.gid]) return;
        const r = { id: rid('rev'), gid: g.gid, source: 'google', author: g.author, rating: g.rating, text: g.text, date: g.date, reply: g.reply || '', replyStatus: g.replied ? 'posted' : 'draft', createdAt: nowIso() };
        if (!g.replied) r.replyDraft = reviewReplyDraft(r);
        newRecs.push(['reviews', r]); made.reviews.push(r.id);
        if (thanks && g.rating >= 5 && g.text) { thanks = false;   /* patch MKTCONNECT: with the week plan on, the thank-you is one of the week's three posts (soc.planWeek), not another card */
           const pid = rid('post'), nx = BT().next(nowMs, doc, ['facebook']); r.thanksPostId = pid; newRecs.push(['posts', { id: pid, title: 'Review thank-you', kind: 'review', reviewId: r.id, caption: C.reviewCaption(r), networks: A.networks.filter(function(n){ return n !== 'instagram' && n !== 'gbp'; }).concat([]), scheduleAt: nx.at, timeWhy: nx.timeWhy, status: 'draft', autopilot: true, trendTimed: !!nx.own /*MKTTRENDS*/, createdAt: nowIso() }]); }
      });
    } catch (e) { made.reviewError = s(e.message); }
  }
  const w = await update(function(d){
    const ch = newRecs.map(function(x){ return put(d, x[0], x[1]); });
    state.at = ''; ch.push(put(d, 'auto', Object.assign({}, state)));
    return ch;
  });
  if (!w.ok) return { ok: false, error: 'busy' };
  /* every draft onto the approvals list */
  const who = { email: 'autopilot@grayco-cs.com', role: 'admin' };
  for (const x of newRecs) {
    const kind = x[0] === 'posts' ? 'social_post' : x[0] === 'campaigns' ? 'mkt_campaign' : x[0] === 'neighbors' ? 'mkt_neighbor' : '';
    if (!kind) continue;
    made[x[0]].push(x[1].id);
    try { await queueForApproval({ kind: kind, recId: x[1].id, system: true }, who, core); } catch (e) {}
  }
  /* patch MKTCONNECT: a person pressed "Draft this week's posts now" → the week plan, now (one card) */
  if (o.forceWeek) { const p = await soc().planWeek({ week: 'next' }); made.week = { ok: !!p.ok, week: s(p.week), existing: p.existing === true }; if (p.ok) made.posts = made.posts.concat(arr(p.postIds)); }
  return { ok: true, made: made };
}

/* ── patch MM: the CRM feature requests the owner reads (gc_kv "mkt_feature_requests": newest last) ── */
const FEATURE_KEY = 'mkt_feature_requests';
async function featureLog(rec, status, who){
  const cur = await kvRow(FEATURE_KEY); const l = arr(cur.v);   /* a failed read throws: never overwrite the list blind */
  let x = l.find(function(y){ return y && y.id === s(rec.id); });
  if (!x) { x = { id: s(rec.id), createdAt: nowIso() }; l.push(x); }
  if (rec.title) x.title = s(rec.title).slice(0, 200); if (rec.detail || rec.notes) x.detail = s(rec.detail || rec.notes).slice(0, 4000); if (rec.why || rec.goal) x.why = s(rec.why || rec.goal).slice(0, 600);
  if (rec.createdBy) x.by = s(rec.createdBy); x.status = status; x[status + 'At'] = nowIso(); if (status !== 'waiting') x[status + 'By'] = s(who && (who.name || who.by || who.email));
  await kvPut(FEATURE_KEY, l.slice(-500)); return x;
}
/* ── 5. review replies (office or admin approves) and insights ── */
async function approveReply(id, text, who){
  let data = {}; try { data = await crmData(['users']); } catch (e) {}
  const role = roleOf(who, data);
  if (role !== 'admin' && role !== 'office' && role !== 'marketing') return { status: 403, out: { ok: false, error: 'The office or an admin approves review replies.' } };
  if (role === 'marketing') {   /* patch MM: like the office at stage 2+, never a flagged (1–3★) reply, and only with the admin setting on */
    const d1 = await readDoc(), r1 = get(d1, 'reviews', id), rt1 = SC().route(SC().stageCfg(cfg(d1)), 'review_reply', r1 || {}, { rating: r1 && r1.rating });
    let mmS1 = { approvesStage2: false }; try { mmS1 = await require('./mm.js').settings(); } catch (e) {}
    if (!(rt1.office && !rt1.flags.length && rt1.stage >= 2 && mmS1.approvesStage2)) return { status: 403, out: { ok: false, error: rt1.stage === 1 ? 'Stage 1: an admin approves review replies for now.' : 'This reply needs an admin.' } };
  }
  if (role !== 'admin') {   /* patch SOC: the approval stage — stage 1 admins only; stage 2 the office except 1–3★ replies; stage 3 the office */
    const d0 = await readDoc(), r0 = get(d0, 'reviews', id), rt = SC().route(SC().stageCfg(cfg(d0)), 'review_reply', r0 || {}, { rating: r0 && r0.rating });
    if (!rt.office) return { status: 403, out: { ok: false, error: rt.stage === 1 ? 'Stage 1: an admin approves review replies for now (Marketing → Approval stage).' : 'A 1–3★ review reply needs an admin.' } };
  }
  const doc = await readDoc(); const r = get(doc, 'reviews', id);
  if (!r) return { status: 404, out: { ok: false, error: 'That review is not in the cloud yet.' } };
  const reply = s(text) || s(r.replyDraft);
  const pr = C.guard(reply, []); if (pr.length) return { status: 400, out: { ok: false, error: pr.map(function(p){ return p.l; }).join(' ') } };
  let posted = false, err = '';
  if (r.gid && social().status().gbpReviews) { const g = await social().gbpReply(r.gid, reply); posted = g.ok; err = g.error || ''; }
  const u = await update(function(d){ const x = get(d, 'reviews', id); if (!x) return null; x.reply = reply; x.replyStatus = posted ? 'posted' : 'approved'; x.replyBy = s(who.name) || low(who.email); x.replyAt = nowIso(); x.replyError = err; return [['reviews', id]]; });
  return { status: 200, out: { ok: u.ok, posted: posted, error: err, manual: !posted } };
}
async function refreshInsights(){
  const doc = await readDoc(), since = nowFn() - 45 * 864e5, out = [];
  /* patch POSTCAL: with a post a day there are more than 25 — the ones never read, then the ones read longest ago, come first (it was always the same oldest 25) */
  const seen = function(p){ return s(p.insights && p.insights.at) || s(p.insightsTry); };
  const list = recs(doc, 'posts').filter(function(p){ return p.status === 'posted' && Date.parse(p.postedAt || 0) > since; }).sort(function(a, b){ return seen(a) < seen(b) ? -1 : seen(a) > seen(b) ? 1 : 0; }).slice(0, 25), tried = {};
  for (const p of list) {
    tried[p.id] = 1;
    const ins = Object.assign(await social().insights(p.results || {}), await soc().insights(p.results || {}));   /* patch SOC: TikTok / LinkedIn */
    if (Object.keys(ins).length) out.push([p.id, ins]);
  }
  const got = {}; out.forEach(function(x){ got[x[0]] = 1; });
  const none = Object.keys(tried).filter(function(id){ return !got[id]; });
  if (out.length || none.length) await update(function(d){ return out.map(function(x){ const r = get(d, 'posts', x[0]); if (!r) return null; r.insights = Object.assign({}, x[1], { at: nowIso() }); return ['posts', x[0]]; }).concat(none.map(function(id){ const r = get(d, 'posts', id); if (!r) return null; r.insightsTry = nowIso(); return ['posts', id]; })).filter(Boolean); });
  return out.length;
}

module.exports = { FEATURE_KEY: FEATURE_KEY, featureLog: featureLog, kvRow: kvRow, KEY: KEY, LOG_KEY: LOG_KEY, MKT_KINDS: MKT_KINDS, isMktKind: function(k){ return !!MKT_KINDS[s(k)]; },
  queueForApproval: queueForApproval, onApproved: onApproved, onRejected: onRejected, reconcile: reconcile, runDue: runDue, autopilot: autopilot,
  approveReply: approveReply, refreshInsights: refreshInsights, audienceFor: audienceFor, readDoc: readDoc, update: update, crmData: crmData, roleOf: roleOf, signRef: signRef,
  kvPut: kvPut, postCard: postCard, postNow: postNow, numbersIn: numbersIn, takeEdit: takeEdit,   /* patch MKTEITHER */
  reviewReplyDraft: reviewReplyDraft, publishPost: publishPost, numbersSweep: numbersSweep, _recs: recs, _get: get, _put: put, _rid: rid, _cfg: cfg,   /* patch SOC */
  autoCfg: autoCfg, planOn: planOn, autoState: autoState,   /* patch MKTCONNECT */
  _setNow: function(f){ nowFn = f || function(){ return Date.now(); }; } };
