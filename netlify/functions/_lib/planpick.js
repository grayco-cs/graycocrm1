/* ============================================================================
   GrayCo — 📐 PLAN PICKUP.   netlify/functions/_lib/planpick.js   (patch PLANPICK)

   Owner (12/8): "How can we get the plans on these websites [MR plan room, A2H plan room] to be in here — plans only, I don't
   want bid submissions etc. I do want these plans. How do I do that without manually adding?"  The owner chose BOTH:
     1. the CRM signs in to a plan room with GRAYCO'S OWN account (only where the owner put a login on Netlify), opens the
        project page of each open bid lead from that plan room and downloads the plan drawings, specifications and addenda;
     2. a plan-room e-mail forwarded to bids@ ("plans available", "Addendum 2 issued", "download documents") — only the linked
        plan / spec / addenda files are fetched, onto the matching lead (unsure → a question for the office / estimator).
   Owner (12/8, later): bid forms (bid / proposal forms, schedule of values sheets, bid bond forms, prequal forms) are downloaded
   too, filed as STAFF-ONLY "Bid forms" (category 'bidform', vis 'staff'): Owners, the office, estimators and the PM assigned to
   that lead see them; subs NEVER do (the sub portal / bid hub drop anything vis 'staff' or category 'bidform').

   Logins: entered in the CRM (patch PPLOGIN, _lib/pplogin.js — server-only, encrypted; handed in as env.rooms = { custom, saved,
   meta, logins }) or, as a fallback, Netlify environment variables PLANROOM_<KEY>_USER and PLANROOM_<KEY>_PASS (KEY = MR, A2H, RKA,
   BARGE, a plan room added in the CRM, or any other site with PLANROOM_<KEY>_URL = its sign-in page). A login saved in the CRM wins.
   Never in a file, never logged, never sent to the browser (status() gives set / not set, where it is from and a masked login only),
   never in an error message (scrub()).

   What it does on a plan room (politely: our user agent, robots.txt Disallow and Crawl-delay obeyed (at most 10 s), one request
   at a time with a pause, a time budget, it stops at the first error):
     • the site's normal sign-in form (a cookie session, like a browser). A captcha or a two-step code → it stops: "needs a person".
       Sign-in refused → "check PLANROOM_<KEY>_USER / _PASS". Never registers, never submits a bid, never uploads.
     • the project's Plans / Specs / Addenda lists (ReproConnect: /projects/<n>/plans|specs|addenda/<slug>, + the details page's
       Reference files) and, on any other site, the links on the project page under their headings.
     • each file is sorted (classify()):
         in  — plans / drawings, specifications / project manual, addenda drawings / specs;
         in, STAFF ONLY ('bidform') — bid / proposal forms, schedule of values, bid bond forms, prequal / qualification forms,
               bidder affidavits / certifications;
         out — plan holder / bidder lists, sign-in / attendance sheets, submission / upload pages, bid tabulations / results;
         unsure — listed "not downloaded — open in plan room" (a Reference invitation, anything unnamed), never downloaded.
     • a project page that keeps the files for its plan holders → it stops and asks an Owner "Register GrayCo as plan holder on
       <site>?" (a note; the CRM never registers by itself).
   ReproConnect sites say "Content-Signal: ai-input=no": nothing here ever goes to an AI — plain parsing only.

   Files: ≤ 25 MB each into the CRM's own file store (bid-inbox's storeFile → sb:crm-files/<sha256>, the store the lead's 📎 files
   and the bid portal already use); never twice (the plan room's file id, name + size, and the SHA-256). Bigger files are kept as
   a link only ("over 25 MB — open in plan room", or drop it on the job's 📐 big plan sets). Named by sheet / spec section, with the
   site and the date; an addendum is flagged "Addendum N".

   Interface (no database here — bid-inbox.js stores it):
     sites(env) · siteFor(url, env) · status(env) → [{ key, name, userVar, passVar, urlVar, set, login }]   (never a value)
     classify({ name, section, text }) → { take: 'in'|'out'|'unsure', kind, category, vis, addendum, sheet, why }
     pickup(item, deps) → { state, site, msg, files: [new records], listed: [not downloaded], ownerNote?, stopped? }
     mailLinks(mail) · isPlanMail(mail) · matchLead(items, ref, deps) → { item } | { candidates } · fromMail(mail, item, deps)
     canSeeStaff(who, item) · visibleFiles(files, who, item)
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const PR = require('./planroom.js');

const UA = PR.UA;
const LIM = { file: 25 * 1024 * 1024, page: 3 * 1024 * 1024, timeout: 30000, maxReq: 400, maxDelayMs: 10000 };
const BUILTIN = [
  { key: 'MR', name: 'MR Plan Room (Memphis Reprographics)', hosts: /(^|\.)(mrplanroom\.com|memphisreprographics\.com)$/i, login: 'https://www.mrplanroom.com/auth/login', kind: 'repro' },
  { key: 'A2H', name: 'A2H Plan Room', hosts: /(^|\.)a2hplanroom\.com$/i, login: 'https://www.a2hplanroom.com/auth/login', kind: 'repro' },
  { key: 'RKA', name: 'RKA Plan Room', hosts: /(^|\.)rkaplanroom\.(build|com)$/i, login: 'https://www.rkaplanroom.build/auth/login', kind: 'repro' },
  { key: 'BARGE', name: 'Barge Design plan room', hosts: /(^|\.)bargedesign\.com$/i, login: 'https://bidding.bargedesign.com/auth/login', kind: 'repro' },
  /* patch PLANFIX2 (owner 12/10: "PlanHub and BuildingConnected are plan rooms like those too"): listed as plan rooms, each lead gets
     its own project link from their e-mails, but LINK ONLY — the CRM never signs in to them or downloads from them: */
  { key: 'PLANHUB', name: 'PlanHub', hosts: /(^|\.)(planhub\.com|planhubprojects\.com)$/i, login: 'https://app.planhub.com/login', kind: 'linkonly',
    blocked: 'PlanHub’s terms of use forbid robots, scrapers and any other automated tool on the platform (and its sign-in is a script-only app, no sign-in form) — open the project in PlanHub to download the plans.' },
  { key: 'BC', name: 'BuildingConnected', hosts: /(^|\.)buildingconnected\.com$/i, login: 'https://app.buildingconnected.com/login', kind: 'linkonly',
    blocked: 'BuildingConnected signs in through Autodesk (single sign-on with a robot check) and its robots.txt shuts out every automated visitor — open the project in BuildingConnected to download the plans.' },
  /* patch BIDFULL (owner 12/11: every bid platform maps to a plan room, so a bid's documents use the login saved in ⚙ 📐 Plan rooms).
     The sign-in page is the platform's general one — an agency portal on its own address (democounty.bonfirehub.com …) is fixed with
     PLANROOM_<KEY>_URL or by adding that plan room in the CRM. No login → "🔐 Docs need site login" on the lead (Admins add it). */
  { key: 'BONFIRE', name: 'Bonfire', hosts: /(^|\.)bonfirehub\.(com|ca)$/i, login: 'https://app.bonfirehub.com/login', kind: 'generic', platform: true },
  { key: 'IONWAVE', name: 'Ion Wave', hosts: /(^|\.)ionwave\.net$/i, login: 'https://www.ionwave.net/Login.aspx', kind: 'generic', platform: true },
  { key: 'OPENGOV', name: 'OpenGov Procurement', hosts: /(^|\.)opengov\.com$/i, login: 'https://procurement.opengov.com/login', kind: 'generic', platform: true },
  { key: 'CENTRAL', name: 'Central Bidding', hosts: /(^|\.)(centralbidding|centralauctionhouse)\.com$/i, login: 'https://www.centralbidding.com/login', kind: 'generic', platform: true },
  { key: 'BIDNET', name: 'BidNet Direct', hosts: /(^|\.)(bidnetdirect|bidnet)\.com$/i, login: 'https://www.bidnetdirect.com/public/authentication/login', kind: 'generic', platform: true },
  { key: 'DEMANDSTAR', name: 'DemandStar', hosts: /(^|\.)demandstar\.com$/i, login: 'https://www.demandstar.com/app/login', kind: 'generic', platform: true },
  { key: 'PERISCOPE', name: 'Periscope / BidSync', hosts: /(^|\.)(periscopeholdings|bidsync)\.com$/i, login: 'https://www.bidsync.com/bidsync-app-web/login.xhtml', kind: 'generic', platform: true },
  { key: 'VENDORREG', name: 'Vendor Registry', hosts: /(^|\.)vendorregistry\.com$/i, login: 'https://vendorregistry.com/login', kind: 'generic', platform: true },
  { key: 'CCONNECT', name: 'ConstructConnect', hosts: /(^|\.)(isqft|constructconnect|bidclerk|cmdgroup)\.com$/i, login: 'https://app.constructconnect.com/login', kind: 'generic', platform: true },
  { key: 'SMARTBID', name: 'SmartBid', hosts: /(^|\.)smartbidnet\.com$/i, login: 'https://www.smartbidnet.com/login', kind: 'generic', platform: true },
  { key: 'PIPELINE', name: 'PipelineSuite', hosts: /(^|\.)pipelinesuite\.com$/i, login: 'https://www.pipelinesuite.com/login', kind: 'generic', platform: true },
  { key: 'PROCORE', name: 'Procore', hosts: /(^|\.)procore\.com$/i, login: 'https://login.procore.com/', kind: 'generic', platform: true },
  { key: 'DODGE', name: 'Dodge Construction Network', hosts: /(^|\.)(dodge(data|construction)?|construction)\.com$/i, login: 'https://apps.construction.com/login', kind: 'generic', platform: true }
];
/* patch PLANFIX2: a plan room the CRM only links to (PlanHub, BuildingConnected) */
function isLinkOnly(site){ return !!site && site.kind === 'linkonly'; }
function linkOnlyMsg(site){ return 'Open in ' + site.name + ' to download — ' + s(site.blocked || 'the CRM does not sign in there.'); }

function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function one(t){ return s(t).replace(/\s+/g, ' '); }
function textOf(h){ return PR._t.textOf(h); }
function decode(t){ return textOf(String(t || '').replace(/</g, '&lt;')); }
function absUrl(href, base){ try { return new URL(String(href).replace(/&amp;/g, '&'), base).href; } catch (e) { return ''; } }
function hostOf(u){ try { return low(new URL(u).hostname); } catch (e) { return ''; } }
function pathOf(u){ try { const x = new URL(u); return x.pathname + x.search; } catch (e) { return '/'; } }
function sha256(b){ return crypto.createHash('sha256').update(b).digest('hex'); }
function envOf(deps){ const e = deps && deps.env; if (typeof e === 'function') return e; const f = k => s(process.env[k]); if (deps && deps.rooms) f.rooms = deps.rooms; return f; }
/* patch PPLOGIN: the plan rooms and logins saved in the CRM ride on the env function (env.rooms) */
function roomsOf(env){ const r = env && env.rooms; return r && typeof r === 'object' ? r : null; }
function hostRe(hosts){ const hs = arr(hosts).map(h => low(h).replace(/^www\./, '')).filter(h => /^[a-z0-9.-]+$/.test(h)); return hs.length ? new RegExp('(^|\\.)(' + hs.map(h => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')$', 'i') : null; }
function nowIso(deps){ return new Date(deps && deps.now ? deps.now() : Date.now()).toISOString(); }

/* ── the plan rooms (built in + any PLANROOM_<KEY>_URL) ──────────────────────── */
function sites(env){
  env = typeof env === 'function' ? env : envOf({ env });
  const out = BUILTIN.map(b => Object.assign({}, b, { login: /^https:\/\//i.test(env('PLANROOM_' + b.key + '_URL')) ? env('PLANROOM_' + b.key + '_URL') : b.login }));
  const keys = Object.keys(process.env).concat(arr(env.keys && env.keys())).filter(k => /^PLANROOM_[A-Z0-9]+_URL$/.test(k));
  keys.forEach(k => {
    const key = k.slice(9, -4); if (out.some(x => x.key === key)) return;
    const u = env(k); if (!/^https:\/\//i.test(u)) return;
    const h = hostOf(u).replace(/^www\./, ''); if (!h) return;
    out.push({ key, name: h + ' plan room', hosts: new RegExp('(^|\\.)' + h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i'), login: u, kind: 'generic' });
  });
  const R = roomsOf(env);   /* patch PPLOGIN: plan rooms added in the CRM (its sign-in page + the hosts of its links) */
  if (R) arr(R.custom).forEach(c => { const key = s(c.key).toUpperCase(); if (!/^[A-Z0-9]{1,20}$/.test(key) || out.some(x => x.key === key)) return; const u = s(c.login); if (!/^https:\/\//i.test(u)) return;
    const re = hostRe([hostOf(u)].concat(arr(c.hosts))); if (!re) return; out.push({ key, name: s(c.name) || hostOf(u) + ' plan room', hosts: re, login: u, kind: s(c.kind) === 'repro' ? 'repro' : 'generic', custom: true }); });
  return out.map(x => Object.assign(x, { userVar: 'PLANROOM_' + x.key + '_USER', passVar: 'PLANROOM_' + x.key + '_PASS', urlVar: 'PLANROOM_' + x.key + '_URL' }));
}
function siteFor(url, env){ const h = hostOf(url); if (!h) return null; return sites(env).find(x => x.hosts.test(h)) || null; }
/* patch PLANFIX2: the lead's plan room — one the CRM can sign in to first, a link-only one (PlanHub, BuildingConnected) last */
function siteOfLinks(urls, env){ let lo = null; for (const u of arr(urls)) { const st = siteFor(u, env); if (!st) continue; if (!isLinkOnly(st)) return { site: st, url: u }; if (!lo) lo = { site: st, url: u }; } return lo; }
/* patch PPLOGIN: the CRM's saved login first, then Netlify */
function credsOf(site, env){ if (isLinkOnly(site)) return null; env = typeof env === 'function' ? env : envOf({ env }); const R = roomsOf(env), c = R && R.logins && R.logins[site.key];
  if (c && s(c.user) && s(c.pass)) return { user: s(c.user), pass: s(c.pass), src: 'crm' };
  const u = env(site.userVar), p = env(site.passVar); return u && p ? { user: u, pass: p, src: 'env' } : null; }
/* where the login is from — without decrypting it ('crm' | 'env' | '') */
function srcOf(site, env){ if (isLinkOnly(site)) return ''; const R = roomsOf(env); if (R && ((R.logins && R.logins[site.key]) || (R.saved && R.saved[site.key] && !(R.bad && R.bad[site.key])))) return 'crm'; return env(site.userVar) && env(site.passVar) ? 'env' : ''; }
/* set / not set, where from, the masked login (CRM) and the variable names — never a value */
function status(env){ env = typeof env === 'function' ? env : envOf({ env }); const R = roomsOf(env);
  return sites(env).map(x => { const m = (R && R.meta && R.meta[x.key]) || {}, src = srcOf(x, env);
    return { key: x.key, name: x.name, kind: x.kind, blocked: s(x.blocked), login: x.login, custom: !!x.custom, userVar: x.userVar, passVar: x.passVar, urlVar: x.urlVar, set: !!src, src, envSet: !!(env(x.userVar) && env(x.passVar)),
      userSet: !!env(x.userVar), passSet: !!env(x.passVar), saved: !!(R && R.saved && R.saved[x.key]), unreadable: !!(R && R.bad && R.bad[x.key]),
      userMask: R && R.saved && R.saved[x.key] ? s(m.userMask) : '', savedAt: s(m.savedAt), savedBy: s(m.savedBy), test: m.test || null }; }); }
/* how to fix a refused login: where it came from */
function fixHint(site, src){ return src === 'crm' ? 'check the login saved in 📐 Plan rooms' : 'check ' + site.userVar + ' / ' + site.passVar; }

/* ── sorting a file ────────────────────────────────────────────────────────── */
const OUT_RE = /\b(plan ?holders?|planholders?|bidders?['’]? ?lists?|bid(der)?s? lists?|plan ?holder lists?|prospective bidders|sign[- ]?in sheets?|sign[- ]?in|attendance (sheet|list|roster)|attendees?|bid submissions?|submission (page|form|portal)|submit (your |a )?bids?|upload|bid tab(ulation)?s?|bid results?|bid opening results|apparent low bidder|plan ?room (registration|order)|order form|print order)\b/i;
const BIDFORM_RE = /\b(bid forms?|bid proposal( forms?)?|proposal forms?|form of (bid|proposal)|bid schedules?|schedule of values|unit price (forms?|schedules?)|bid bond( forms?)?|bid security forms?|pre-?qual\w*|prequalification|qualification (statement|forms?|questionnaire)|statement of (bidder'?s? )?qualifications|contractor'?s? questionnaire|bidder'?s? (certifications?|qualifications?|affidavits?)|non-?collusion|drug[- ]free (workplace )?(affidavit|certification)|e-?verify (affidavit|certification)|affidavits?)\b/i;
const DRAW_RE = /\b(drawings?|plans?|sheets?|plan set|blueprints?|civil|architectural|structural|mechanical|electrical|plumbing|landscape|site plan|floor plan|elevations?|details?|sections?)\b/i;
const SPEC_RE = /\b(specs?|specifications?|project manual|technical spec\w*|division \d+|volume \d+)\b/i;
const NOT_PLANS = /\b(invitation|advertisement|advertis\w*|legal notice|notice (to|of)|instructions to bidders|itb|ifb|rfp|rfq|request for (proposals?|qualifications|bids?)|solicitation|cover letter|pre-?bid (meeting )?(minutes|agenda|presentation)|minutes|agenda|map|directions|photos?)\b/i;
function addendumOf(t){ const m = /\baddend(?:um|a)\s*(?:no\.?|number|#)?\s*0*(\d{1,3})\b/i.exec(s(t)) || /\badd(?:\.|n)?\s*#\s*0*(\d{1,3})\b/i.exec(s(t)) || /\badd(?:endum)?[-_ ]0*(\d{1,2})\b/i.exec(s(t)); return m ? +m[1] : 0; }
function sheetOf(name){
  const n = s(name).replace(/\.[a-z0-9]{2,4}$/i, '');
  const d = /^\s*([A-Z]{1,3}[-.]?\d{1,3}(?:\.\d{1,3})?[A-Z]?)(?=[\s_\-–:]|$)/.exec(n); if (d && !/^(ADD|NO|DIV|VOL)/i.test(d[1])) return { sheet: d[1], kind: 'sheet' };
  const sp = /^\s*(\d{2}\s?\d{2}\s?\d{2}(?:\.\d{2})?)(?=[\s_\-–:]|$)/.exec(n); if (sp) return { sheet: 'Section ' + sp[1].replace(/^(\d{2})\s?(\d{2})\s?(\d{2})/, '$1 $2 $3'), kind: 'spec' };
  return null;
}
function classify(f){
  f = f || {};
  const name = one(f.name), sec = one(f.section), t = (name + ' ' + one(f.text)).trim(), all = t + ' ' + sec;
  const base = { take: 'unsure', kind: '', category: '', vis: '', addendum: addendumOf(name) || addendumOf(sec) || addendumOf(f.text), sheet: '', why: '' };
  const sh = sheetOf(name); if (sh) base.sheet = sh.sheet;
  if (!name) return Object.assign(base, { why: 'no file name' });
  if (OUT_RE.test(t) || /plan ?holders?|bidders? list|submission|upload/i.test(sec)) return Object.assign(base, { take: 'out', why: 'not a plan (' + (OUT_RE.exec(t) || OUT_RE.exec(sec) || [sec])[0] + ')' });
  if (BIDFORM_RE.test(t)) return Object.assign(base, { take: 'in', kind: 'bidform', category: 'bidform', vis: 'staff', why: 'bid form — staff only' });
  const ls = low(sec);
  if (/^addend/.test(ls) || (base.addendum && /addend/i.test(name))) {
    if (!base.addendum && !DRAW_RE.test(name) && !SPEC_RE.test(name) && !/addend/i.test(name) && !sh) return Object.assign(base, { why: 'an addenda file with no name to go by' });
    return Object.assign(base, { take: 'in', kind: 'addenda', why: 'addendum' });
  }
  if (/^(plans?|drawings?)\b/.test(ls)) return Object.assign(base, { take: 'in', kind: 'plans', why: 'plans' });
  if (/^(specs?|specifications?|project manual)\b/.test(ls)) return Object.assign(base, { take: 'in', kind: 'specs', why: 'specifications' });
  /* a Reference / other list, or a link in an e-mail: only by a clear name */
  if (NOT_PLANS.test(name)) return Object.assign(base, { why: 'not a drawing or spec by its name' });
  if (SPEC_RE.test(all) && !/^reference/.test(ls)) return Object.assign(base, { take: 'in', kind: 'specs', why: 'specifications (by name)' });
  if (/\b(drawings?|plan set|plans)\b/i.test(name) || (sh && sh.kind === 'sheet' && !/^reference/.test(ls))) return Object.assign(base, { take: 'in', kind: 'plans', why: 'drawings (by name)' });
  if (/\b(project manual|specifications)\b/i.test(name)) return Object.assign(base, { take: 'in', kind: 'specs', why: 'specifications (by name)' });
  return Object.assign(base, { why: 'not sure it is a plan — open it in the plan room' });
}
function labelOf(rec){ return [rec.addendum ? 'Addendum ' + rec.addendum : '', rec.sheet && s(rec.name).indexOf(rec.sheet) !== 0 ? rec.sheet : '', rec.name].filter(Boolean).join(' · '); }

/* ── robots.txt: every group for us or *, merged (Disallow, Crawl-delay) ─────── */
function robotsAll(txt){
  const lines = String(txt || '').split(/\r?\n/).map(l => l.replace(/#.*$/, '').trim()).filter(Boolean);
  const rules = []; let delay = 0, mine = false, inAgents = false, any = false;
  lines.forEach(l => {
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(l); if (!m) return; const k = low(m[1]), v = m[2].trim();
    if (k === 'user-agent') { if (!inAgents) mine = false; inAgents = true; if (v === '*' || /^publicbidreader/i.test(v)) mine = true; return; }
    inAgents = false; if (!mine) return; any = true;
    if (k === 'allow' || k === 'disallow') { if (v) rules.push({ allow: k === 'allow', path: v }); }
    if (k === 'crawl-delay') { const n = parseFloat(v); if (n > delay) delay = n; }
  });
  return { delayMs: Math.round(delay * 1000), any,
    allows(path){ let best = null; rules.forEach(r => { const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')); if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r; }); return !best || best.allow; } };
}

/* ── a cookie session, like a browser (redirects followed by hand so every cookie is kept) ── */
function setCookies(res){
  const h = res && res.headers; if (!h) return [];
  try { if (typeof h.getSetCookie === 'function') { const v = h.getSetCookie(); if (v && v.length) return v; } } catch (e) {}
  const raw = h.get ? h.get('set-cookie') : ''; return raw ? String(raw).split(/,(?=\s*[^;=\s,]+=)/) : [];
}
function session(site, deps){
  const env = envOf(deps);
  const S = { site, deps, jar: {}, n: 0, last: 0, pauseMs: deps.pauseMs != null ? deps.pauseMs : 600, robots: null, loggedIn: false, state: '', env, t0: Date.now(), errors: 0 };
  /* patch PLANACCESS: a session kept from an earlier run (_lib/ppsess.js, server-only, encrypted) → start signed in with its cookies */
  const kept = deps && deps.jars && deps.jars[site.key];
  if (kept && typeof kept === 'object' && Object.keys(kept).length && !isLinkOnly(site)) { S.jar = Object.assign({}, kept); S.loggedIn = true; S.restored = true; }
  return S;
}
/* patch PLANACCESS: the kept session expired (the site sent us back to its sign-in page) → sign in again ONCE with the stored login */
async function relogin(S){
  if (!S || !S.restored || S.relogged) return null;
  S.relogged = true; S.restored = false; S.jar = {}; S.loggedIn = false; S.state = ''; S.msg = '';
  const lg = await login(S); S.msg = lg.msg;
  if (lg.state !== 'ok') { S.reloginFailed = true; S.dropJar = true; }
  return lg;
}
function cookieHeader(S){ return Object.keys(S.jar).map(k => k + '=' + S.jar[k]).join('; '); }
function keepCookies(S, res){ setCookies(res).forEach(c => { const m = /^\s*([^=;\s]+)=([^;]*)/.exec(c); if (!m) return; if (/max-age=0\b|expires=thu, 01 jan 1970/i.test(c) || m[2] === 'deleted') delete S.jar[m[1]]; else S.jar[m[1]] = m[2]; }); }
function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }
async function req(S, url, opt){
  opt = opt || {}; const f = S.deps.fetch || fetch; let method = opt.method || 'GET', body = opt.body, u = url;
  for (let hop = 0; hop < 7; hop++) {
    if (S.n >= LIM.maxReq) return { status: 0, ok: false, why: 'request limit for one run' };
    const wait = S.last ? S.pauseMs - (Date.now() - S.last) : 0; if (wait > 0) await (S.deps.sleep || sleep)(wait);
    S.last = Date.now(); S.n++;
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), opt.timeout || LIM.timeout);
    const headers = { 'User-Agent': UA, Accept: opt.accept || 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5' };
    const ck = cookieHeader(S); if (ck && !opt.noCookies) headers.Cookie = ck;
    if (method === 'POST') { headers['Content-Type'] = 'application/x-www-form-urlencoded'; try { headers.Origin = new URL(u).origin; } catch (e) {} if (opt.referer) headers.Referer = opt.referer; }
    let r;
    try { r = await f(u, { method, headers, body, redirect: 'manual', signal: ctl.signal }); }
    catch (e) { clearTimeout(tm); return { status: 0, ok: false, why: e && e.name === 'AbortError' ? 'timed out' : 'unreachable', finalUrl: u }; }
    clearTimeout(tm);
    if (!opt.noCookies) keepCookies(S, r);
    const loc = r.headers && r.headers.get && r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) { u = absUrl(loc, u); if (r.status !== 307 && r.status !== 308) { method = 'GET'; body = undefined; } continue; }
    const h = k => { try { return s(r.headers.get(k)); } catch (e) { return ''; } };
    const type = low(h('content-type')).split(';')[0], len = +(h('content-length') || 0), max = opt.max || LIM.page;
    const out = { status: r.status, ok: r.status >= 200 && r.status < 300, type, finalUrl: u };
    if (!out.ok) return out;
    if (len && len > max) { try { r.body && r.body.cancel && r.body.cancel(); } catch (e) {} return Object.assign(out, { tooBig: true, size: len }); }
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > max) return Object.assign(out, { tooBig: true, size: buf.length });
    out.buf = buf; out.size = buf.length; if (!opt.binary || /html|text\/plain/.test(type)) out.text = buf.toString('utf8');
    return out;
  }
  return { status: 0, ok: false, why: 'too many redirects', finalUrl: u };
}
async function robotsFor(S, origin){
  if (S.robots && S.robots.origin === origin) return S.robots;
  const r = await req(S, origin + '/robots.txt', { noCookies: true, max: 200000, timeout: 8000 });
  const R = robotsAll(r.ok ? r.text : ''); R.origin = origin;
  S.pauseMs = Math.max(S.pauseMs, Math.min(R.delayMs, LIM.maxDelayMs));
  return (S.robots = R);
}

/* ── signing in ───────────────────────────────────────────────────────────── */
const CAPTCHA_RE = /g-recaptcha|grecaptcha|h-captcha|hcaptcha|cf-turnstile|data-sitekey|captcha|are you (a )?(human|robot)|verify you are human|cf-challenge|challenge-platform|cf_chl_/i;
const TWOFA_RE = /two[- ]?(factor|step)|\b2fa\b|verification code|one[- ]time (pass)?code|authenticator app|security code (was|has been) sent|enter the code (we|that was) sent/i;
const PLANHOLDER_RE = /(must|need to|required to|please) (be (a |on the )?|register (as )?(a )?|become (a )?|join (the )?|add (yourself|your company) (to|as) (the )?)plan ?holders?|register (as )?(a )?plan ?holder|become a plan ?holder|add (this project|yourself) to (the )?plan ?holders?|plan ?holders? only|available to (registered )?plan ?holders/i;
function attrs(tag){ const o = {}; String(tag).replace(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g, (m, k, v, a, b, c) => { o[low(k)] = a != null ? a : b != null ? b : c; return m; }); return o; }
function forms(html){ const out = []; String(html || '').replace(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi, (m, a, inner) => { out.push({ attrs: attrs('<form ' + a + '>'), inner, html: m }); return m; }); return out; }
function passwordForm(html){ return forms(html).find(f => /<input\b[^>]*type\s*=\s*["']?password/i.test(f.inner)) || null; }
function loginBody(form, cred){
  const inputs = []; form.inner.replace(/<input\b[^>]*>/gi, t => { inputs.push(attrs(t)); return t; });
  const p = new URLSearchParams(); let userName = '', passName = '';
  inputs.forEach(i => { const ty = low(i.type || 'text'); if (ty === 'password' && !passName) passName = i.name; });
  const userIn = inputs.find(i => /^(email|text|)$/.test(low(i.type || '')) && /user|email|login|account|name/i.test(s(i.name))) || inputs.find(i => /^(email|text)$/.test(low(i.type || 'text')));
  userName = userIn ? s(userIn.name) : '';
  inputs.forEach(i => { const ty = low(i.type || 'text'); if (!i.name) return; if (ty === 'hidden') p.append(i.name, i.value == null ? '' : decode(i.value)); });
  if (!userName || !passName) return null;
  p.set(userName, cred.user); p.set(passName, cred.pass);
  return p.toString();
}
function scrub(msg, cred){ msg = s(msg); if (cred) [cred.user, cred.pass, encodeURIComponent(cred.user), encodeURIComponent(cred.pass)].forEach(v => { if (v && v.length > 1) msg = msg.split(v).join('***'); }); return msg; }
function needs(site){ return 'Needs login — add it in 📐 Plan rooms (⚙ Admin settings, or Leads → 📐 Plan rooms), or ' + site.userVar + ' and ' + site.passVar + ' on Netlify, then 🔄 Check for new plans.'; }
async function login(S){
  const site = S.site, cred = credsOf(site, S.env);
  if (!cred) return { state: 'needs-login', msg: needs(site) };
  S.credSrc = cred.src;
  const done = (state, msg) => { S.state = state; return { state, msg: scrub(msg, cred) }; };
  let origin = ''; try { origin = new URL(site.login).origin; } catch (e) { return done('error', 'The sign-in address for ' + site.name + ' is not right (' + site.urlVar + ').'); }
  const R = await robotsFor(S, origin);
  const page = await req(S, site.login);
  if (page.status === 429) return done('error', site.name + ' asked us to slow down (429) — stopped; the next run tries again.');
  if (!page.ok) return done('error', 'The ' + site.name + ' sign-in page answered ' + (page.status || page.why) + ' — stopped.');
  const form = passwordForm(page.text);
  if (CAPTCHA_RE.test(form ? form.html : String(page.text).slice(0, 30000))) return done('captcha', 'Captcha — needs a person: ' + site.name + ' shows an "are you human?" check at sign-in. The CRM does not get past those; open the plan room yourself.');
  if (!form) { if (/log ?out|sign ?out/i.test(page.text)) { S.loggedIn = true; return done('ok', 'Signed in to ' + site.name + ' ✓'); } return done('error', 'No sign-in form found on ' + site.login + ' — check ' + site.urlVar + '.'); }
  const body = loginBody(form, cred); if (!body) return done('error', 'The ' + site.name + ' sign-in form is not one the CRM can fill in — it needs a person.');
  const action = absUrl(form.attrs.action || page.finalUrl, page.finalUrl);
  if (!R.allows(pathOf(action)) && !/login|sign|auth|session/i.test(pathOf(action))) return done('error', site.name + '’s robots.txt does not allow the sign-in page — stopped.');
  const r = await req(S, action, { method: 'POST', body, referer: page.finalUrl });
  if (r.status === 429) return done('error', site.name + ' asked us to slow down (429) — stopped.');
  if (!r.ok) return done(r.status === 401 || r.status === 403 || r.status === 422 ? 'badlogin' : 'error', r.status === 401 || r.status === 403 || r.status === 422 ? site.name + ' did not accept the sign-in — ' + fixHint(site, cred.src) + '.' : 'Signing in to ' + site.name + ' failed (' + (r.status || r.why) + ').');
  const t = String(r.text || '');
  if (CAPTCHA_RE.test(t.slice(0, 40000))) return done('captcha', 'Captcha — needs a person: ' + site.name + ' asked for an "are you human?" check after sign-in.');
  if (TWOFA_RE.test(textOf(t).slice(0, 20000))) return done('twofa', 'Two-step code — needs a person: ' + site.name + ' asked for a code sent to the account. The CRM does not answer those.');
  if (passwordForm(t)) return done('badlogin', site.name + ' did not accept the sign-in — ' + fixHint(site, cred.src) + '.');
  S.loggedIn = true;
  return done('ok', 'Signed in to ' + site.name + ' ✓');
}

/* ── the project's file lists ──────────────────────────────────────────────── */
function rowLink(row, base){
  let best = '';
  row.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (m, a, inner) => { const at = attrs('<a ' + a + '>'), href = s(at.href); if (!href || /^(#|javascript:|mailto:)/i.test(href)) return m;
    const u = absUrl(href, base), tx = one(textOf(inner)) + ' ' + s(at.class) + ' ' + s(at.title);
    if (/download/i.test(href + ' ' + tx) || /\.(pdf|zip|dwg|dxf|tiff?|docx?|xlsx?)(\?|#|$)/i.test(u)) { if (!best || /download/i.test(href + ' ' + tx)) best = u; }
    return m; });
  return best;
}
function sectionBefore(H, i){ const before = H.slice(Math.max(0, i - 8000), i); const all = before.match(/sectionHeader[^>]*>\s*([^<]+)/gi); return all ? one(all[all.length - 1].replace(/^[^>]*>/, '')) : ''; }
function parseRows(html, tabUrl, section){
  const out = [], H = String(html || '');
  H.replace(/<tr[^>]*class=["'][^"']*\bfile-(\d+)\b[^"']*["'][^>]*>([\s\S]*?)<\/tr>/gi, (m, id, row, at) => {
    const cells = []; row.replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, (m2, c) => { cells.push(one(textOf(c))); return m2; });
    const name = cells.filter(c => c && !/^download$/i.test(c))[0] || ''; if (!name) return m;
    const sizeText = cells.filter(c => /\d\s*(KB|MB|GB|bytes)$/i.test(c))[0] || '', sub = sectionBefore(H, at);
    out.push({ id, name: name.slice(0, 200), sizeText, section: section + (sub && low(sub) !== low(section) ? ' — ' + sub : ''), url: rowLink(row, tabUrl), page: tabUrl });
    return m;
  });
  return out;
}
/* any other site: the file links on the page, under the heading above each */
function parseLinks(html, base){
  const out = [], H = String(html || ''), seen = {};
  H.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (m, a, inner, at) => {
    const href = s(attrs('<a ' + a + '>').href), u = absUrl(href, base); if (!u || !/^https?:/i.test(u)) return m;
    const tx = one(textOf(inner)); if (!(/\.(pdf|zip|dwg|dxf|tiff?|docx?|xlsx?)(\?|#|$)/i.test(u) || /download/i.test(href))) return m;
    const k = u.replace(/#.*$/, ''); if (seen[k]) return m; seen[k] = 1;
    const hs = H.slice(Math.max(0, at - 6000), at).match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi);
    const sec = hs ? one(textOf(hs[hs.length - 1])) : '';
    let name = tx && !/^download$/i.test(tx) ? tx : decodeURIComponent(u.split('?')[0].split('/').pop() || '');
    out.push({ id: '', name: name.slice(0, 200), sizeText: '', section: sec, url: u, page: base });
    return m;
  });
  return out;
}
function wallOf(r, S){
  const t = String(r.text || '');
  if (r.status === 429) return { state: 'error', stop: true, msg: S.site.name + ' asked us to slow down (429) — stopped; the next run tries again.' };
  if (!r.ok) return { state: 'error', stop: true, msg: S.site.name + ' answered ' + (r.status || r.why) + ' — stopped.' };
  if (CAPTCHA_RE.test(t.slice(0, 30000)) && !/project-name|file-\d/.test(t)) return { state: 'captcha', stop: true, msg: 'Captcha — needs a person: ' + S.site.name + ' shows an "are you human?" check.' };
  if (passwordForm(t) && textOf(t).length < 4000) return { state: 'badlogin', stop: true, msg: S.site.name + ' sent us back to its sign-in page — ' + fixHint(S.site, S.credSrc) + '.' };
  return null;
}
async function listProject(S, url){
  const site = S.site, rows = []; let origin = ''; try { origin = new URL(url).origin; } catch (e) { return { state: 'error', msg: 'Bad plan room link.' }; }
  const R = await robotsFor(S, origin);
  const c = PR.classify(url);
  const pages = [];
  if (c.ok && c.kind === 'repro') { ['plans', 'specs', 'addenda'].forEach(tab => pages.push({ url: origin + '/projects/' + c.id + '/' + tab + '/' + c.slug, section: tab === 'specs' ? 'Specs' : tab === 'addenda' ? 'Addenda' : 'Plans' })); pages.push({ url: origin + '/projects/' + c.id + '/details/' + c.slug, section: 'Reference', details: true }); }
  else pages.push({ url, section: '', generic: true });
  let planHolder = false, anyLink = false, seenRows = 0;
  for (const p of pages) {
    if (!R.allows(pathOf(p.url))) continue;
    const r = await req(S, p.url); const w = wallOf(r, S); if (w) return Object.assign(w, { rows });
    const t = String(r.text || '');
    if (PLANHOLDER_RE.test(textOf(t))) planHolder = true;
    let got;
    if (p.details) { got = []; const P = PR.parseRepro(t, p.url); P.refs.forEach(d => got.push({ id: '', name: d.name, sizeText: '', section: 'Reference', url: d.url, page: p.url })); }
    else if (p.generic) got = parseLinks(t, p.url);
    else got = parseRows(t, p.url, p.section);
    seenRows += got.length; got.forEach(g => { if (g.url) anyLink = true; rows.push(Object.assign(g, { project: c.ok ? s(c.id) : '' })); });
  }
  if (planHolder && !rows.some(x => x.url && x.section !== 'Reference')) return { state: 'planholder', stop: true, rows, msg: site.name + ' keeps these files for its plan holders. Register GrayCo as plan holder on ' + site.name + '? (an Owner decides; the CRM never registers by itself)' };
  return { state: 'ok', rows, seenRows, anyLink, project: c.ok ? s(c.id) : '' };
}

/* ── patch PPLOGIN (owner 12/8: "they go in the same way BuildingConnected does, we want the texts"): the plan room's OWN
   open-for-bid project list, signed in with GrayCo's login (the projects GrayCo is invited to / sees there). ReproConnect
   lists them at /projects (the same cards as /projects/public: <a class="row" href="/projects/<n>/details/<slug>"> with
   .name / .bid-date / .location / .company / .description / .status). Plain parsing only (Content-Signal ai-input=no); robots.txt
   Disallow and Crawl-delay obeyed; at most 5 pages; stops at the first wall (sign-in refused, captcha, 429). ── */
function cardField(blk, cls){ const r = new RegExp('<(div|span|p|td|h[1-6])[^>]*class=["\'][^"\']*\\b' + cls + '\\b[^"\']*["\'][^>]*>([\\s\\S]*?)<\\/\\1>', 'i').exec(blk); return r ? one(textOf(r[2].replace(/<svg[\s\S]*?<\/svg>/gi, ''))) : ''; }
const ST_NAMES = { mississippi: 'MS', tennessee: 'TN', arkansas: 'AR', alabama: 'AL', georgia: 'GA', kentucky: 'KY', missouri: 'MO', louisiana: 'LA' };
function listDue(t){
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:[^0-9]{1,12}(\d{1,2}):(\d{2})\s*([ap])\.?m)?/i.exec(s(t)); if (!m) return '';
  const y = m[3].length === 2 ? '20' + m[3] : m[3], p2 = n => ('0' + n).slice(-2), d = y + '-' + p2(m[1]) + '-' + p2(m[2]);
  if (!m[4]) return d; let h = +m[4] % 12; if (/p/i.test(m[6])) h += 12; return d + 'T' + p2(h) + ':' + m[5];
}
function parseProjects(html, base){
  const H = String(html || ''), out = [], seen = {};
  const re = /<a\b([^>]*)href=["']([^"']*\/projects\/(\d+)\/details\/[^"'#?]*)[^"']*["']([^>]*)>([\s\S]*?)<\/a>/gi; let m;
  while ((m = re.exec(H))) {
    const id = m[3]; if (seen[id]) continue;
    let blk = m[5];
    if (!/\bclass=["'][^"']*\brow\b/i.test(m[1] + m[4])) {   /* a table row / a card around a plain link */
      const tr = H.lastIndexOf('<tr', m.index), trEnd = H.indexOf('</tr>', m.index);
      if (tr >= 0 && trEnd > m.index && H.slice(tr, m.index).indexOf('</tr>') < 0) blk = H.slice(tr, trEnd);
    }
    const tx = one(textOf(blk));
    const name = cardField(blk, 'name') || cardField(blk, 'project-name') || one(textOf(m[5])); if (!name || /^(details|view|open|more)$/i.test(name)) continue;
    seen[id] = 1;
    const status = cardField(blk, 'status') || ((/\b(bidding closed|bidding open|bidding|awarded|cancell?ed|closed|on hold)\b/i.exec(tx) || [])[1] || '');
    const loc = cardField(blk, 'location'), lm = /([^,]+),\s*([A-Za-z]{2}|Mississippi|Tennessee|Arkansas|Alabama|Georgia|Kentucky|Missouri|Louisiana)\s*(\d{5})?\s*$/i.exec(loc);
    const num = cardField(blk, 'number') || cardField(blk, 'project-number') || ((/\b(?:project|bid)\s*(?:no\.?|number|#)\s*:?\s*([A-Z0-9][A-Z0-9\-\/.]{2,30})/i.exec(tx) || [])[1] || '');
    out.push({ id, url: absUrl(m[2], base), title: name.slice(0, 200), status: status.slice(0, 60), closed: /closed|awarded|cancel|on hold/i.test(status),
      due: listDue(cardField(blk, 'bid-date') || cardField(blk, 'due') || ((/\bbids?\s*(?:due|date)\s*:?\s*([^|]{6,40})/i.exec(tx) || [])[1] || '')),
      location: loc.slice(0, 160), city: lm ? s(lm[1]).slice(0, 80) : '', state: lm ? (ST_NAMES[low(lm[2])] || s(lm[2]).toUpperCase().slice(0, 2)) : '',
      company: cardField(blk, 'company').slice(0, 160), description: (cardField(blk, 'description') || '').slice(0, 600), number: s(num).slice(0, 40) });
  }
  let next = ''; const nm = /<a\b[^>]*rel=["']next["'][^>]*href=["']([^"']+)["']|<a\b[^>]*href=["']([^"']+)["'][^>]*rel=["']next["']/i.exec(H);
  if (nm) next = absUrl(nm[1] || nm[2], base);
  return { projects: out, next };
}
function listUrl(site){ if (s(site.list)) return s(site.list); try { return new URL(site.login).origin + '/projects'; } catch (e) { return ''; } }
/* GrayCo's open-for-bid projects on one plan room → { state, msg, projects: [{ id, url, title, due, city, state, company, … }], pages } */
async function listOpen(site, deps){
  deps = deps || {}; const env = envOf(deps);
  if (site.kind !== 'repro' && !s(site.list)) return { state: 'none', msg: 'Not a plan room with a project list the CRM can read.', projects: [] };
  if (!credsOf(site, env)) return { state: 'needs-login', site: site.name, siteKey: site.key, msg: needs(site), projects: [] };
  deps.sessions = deps.sessions || {};
  const S = deps.sessions[site.key] || (deps.sessions[site.key] = session(site, deps));
  if (S.state && S.state !== 'ok') return { state: S.state, site: site.name, siteKey: site.key, msg: S.msg || 'Stopped earlier this run.', projects: [] };
  if (!S.loggedIn) { const lg = await login(S); S.msg = lg.msg; if (lg.state !== 'ok') return { state: lg.state, site: site.name, siteKey: site.key, msg: lg.msg, projects: [] }; }
  let url = listUrl(site), origin = ''; try { origin = new URL(url).origin; } catch (e) { return { state: 'error', site: site.name, siteKey: site.key, msg: 'No project list address for ' + site.name + '.', projects: [] }; }
  const R = await robotsFor(S, origin), out = { state: 'ok', site: site.name, siteKey: site.key, msg: 'Signed in to ' + site.name + ' ✓', projects: [], pages: 0 }, ids = {};
  for (let pg = 0; pg < 5 && url; pg++) {
    if (hostOf(url) !== hostOf(origin)) break;
    if (!R.allows(pathOf(url))) { if (!pg) { out.state = 'robots'; out.msg = site.name + '’s robots.txt keeps its project list off limits — not read.'; } break; }
    let r = await req(S, url), w = wallOf(r, S);
    if (w && w.state === 'badlogin' && S.restored) { const lg = await relogin(S); if (lg && lg.state !== 'ok') return Object.assign(out, { state: lg.state, msg: lg.msg, relogin: 'failed' }); if (lg) { r = await req(S, url); w = wallOf(r, S); } }   /* patch PLANACCESS */
    if (w) { S.state = w.stop && w.state !== 'error' ? w.state : S.state; return Object.assign(out, { state: w.state, msg: w.msg }); }
    const P = parseProjects(r.text, r.finalUrl || url); out.pages++;
    let fresh = 0; P.projects.forEach(x => { if (!ids[x.id]) { ids[x.id] = 1; fresh++; out.projects.push(x); } });
    if (!fresh) break;
    url = P.next;
  }
  out.requests = S.n;
  return out;
}

/* patch PREBID: a picked-up spec / addendum / bid form PDF (a text PDF up to 8 MB — never a drawing set) is read for a pre-bid / site walk
   meeting (/prebid-core.js, plain rules — nothing goes to an AI): { at, where, mandatory, source } on the file record; bid-inbox puts it on
   the lead's item (_lib/prebid.js fillItem — never over a person's edit) */
function preBidOf(buf, type, name, rec, deps){
  try {
    if (!buf || buf.length > 8 * 1024 * 1024 || !(/pdf/i.test(s(type)) || /\.pdf$/i.test(s(name))) || rec.kind === 'plans') return null;
    const tx = require('./pdftext.js').text(buf, { maxChars: 120000 }); if (!tx || !/pre|site|walk/i.test(tx)) return null;
    const m = require('../../../prebid-core.js').parse(tx, { ref: deps && deps.now ? deps.now() : Date.now() });
    return m ? { at: m.at, where: m.where, mandatory: m.mandatory === true, source: ('Plan file “' + s(name).slice(0, 80) + '”: ' + s(m.source)).slice(0, 300), addendum: rec.addendum || 0 } : null;
  } catch (e) { return null; }
}
/* ── downloading one file ──────────────────────────────────────────────────── */
function remoteKey(site, row){ return row.id ? site.key + ':' + s(row.project) + ':' + row.id : site.key + ':' + s(row.url).replace(/[#?].*$/, ''); }
function haveIt(have, rec){ return arr(have).some(f => f && ((rec.remote && f.remote === rec.remote) || (rec.hash && f.hash === rec.hash) || (rec.name && low(f.name) === low(rec.name) && s(rec.sizeText) && s(f.sizeText) === s(rec.sizeText) && s(f.section) === s(rec.section)))); }
async function fetchOne(S, row, cls, have, deps, extra){
  const rec = Object.assign({ name: row.name, section: row.section, sizeText: row.sizeText, kind: cls.kind, category: cls.category || '', vis: cls.vis || '', addendum: cls.addendum || 0, sheet: cls.sheet || '', remote: remoteKey(S.site, row), site: S.site.name, siteKey: S.site.key, project: s(row.project), page: row.page || '', at: nowIso(deps), by: s(deps.by) || 'Plan pickup' }, extra || {});
  if (haveIt(have, rec)) return { dup: true };
  if (!row.url) return { listed: { name: row.name, section: row.section, why: 'not downloaded — open in plan room (no download link on the page)', page: row.page } };
  if (S.robots && !S.robots.allows(pathOf(row.url))) return { listed: { name: row.name, section: row.section, why: 'not downloaded — the plan room’s robots.txt keeps that address off limits; open in plan room', page: row.page } };
  const r = await req(S, row.url, { binary: true, max: LIM.file, timeout: 60000 });
  if (r.status === 429) return { stop: 'error', msg: S.site.name + ' asked us to slow down (429) — stopped; the next run tries again.' };
  if (r.status === 401 || r.status === 403) return { stop: 'error', msg: S.site.name + ' refused a download (' + r.status + ') — stopped.', listed: { name: row.name, section: row.section, why: 'not downloaded — open in plan room', page: row.page } };
  if (!r.ok) return { stop: 'error', msg: 'A download from ' + S.site.name + ' failed (' + (r.status || r.why) + ') — stopped; the next run tries again.' };
  if (r.tooBig) return { file: Object.assign(rec, { linkOnly: true, size: r.size || 0, why: 'over 25 MB — open in plan room (or drop it on the job’s 📐 big plan sets)', label: labelOf(rec) }) };
  if (/html/.test(r.type)) {
    const w = wallOf(r, S); if (w && w.state !== 'error') return { stop: w.state, msg: w.msg };
    if (PLANHOLDER_RE.test(textOf(r.text))) return { stop: 'planholder', msg: S.site.name + ' keeps these files for its plan holders. Register GrayCo as plan holder on ' + S.site.name + '?' };
    return { listed: { name: row.name, section: row.section, why: 'not downloaded — the link opens a web page; open in plan room', page: row.page } };
  }
  rec.hash = sha256(r.buf); rec.size = r.buf.length;
  if (haveIt(have, rec)) return { dup: true };
  let name = rec.name; if (!/\.[a-z0-9]{2,4}$/i.test(name)) name += /pdf/.test(r.type) ? '.pdf' : /zip/.test(r.type) ? '.zip' : '';
  const st = await deps.storeFile(r.buf, r.type || 'application/pdf', name);
  if (!st || !st.stored) return { stop: 'error', msg: 'Could not store ' + name + ' in the CRM (' + s(st && st.why) + ') — stopped.' };
  const pb = preBidOf(r.buf, r.type, name, rec, deps); if (pb) rec.preBid = pb;   /* patch PREBID */
  return { file: Object.assign(rec, { name, ref: st.ref, type: r.type || 'application/pdf', id: 'pp' + rec.hash.slice(0, 14), label: labelOf(Object.assign({}, rec, { name })) }) };
}

/* ── one lead: sign in, list, download what is a plan ─────────────────────── */
function linksOfItem(item){ return arr(item && item.plansLinks).map(l => s(l && l.url)).concat(arr(item && item.gcs).map(g => s(g && g.link))).concat([s(item && item.planRoom && item.planRoom.url)], arr(item && item.bidFull && item.bidFull.login).map(l => s(l && l.url))).filter(u => /^https:\/\//i.test(u)); }   /* patch BIDFULL: + the bid's sign-in document links */
function siteOfItem(item, env){ return siteOfLinks(linksOfItem(item), env); }   /* patch PLANFIX2: a sign-in plan room before a link-only one */
async function pickup(item, deps){
  deps = deps || {}; const env = envOf(deps);
  const so = deps.url ? { site: siteFor(deps.url, env), url: deps.url } : siteOfItem(item, env);
  if (!so || !so.site) return { state: 'none', msg: 'No plan room link on this lead that the CRM knows how to sign in to.' };
  const site = so.site;
  if (isLinkOnly(site)) return { state: 'linkonly', site: site.name, siteKey: site.key, msg: linkOnlyMsg(site), files: [], listed: [], url: so.url };   /* patch PLANFIX2: never signs in there */
  if (!credsOf(site, env)) return { state: 'needs-login', site: site.name, siteKey: site.key, msg: needs(site), files: [], listed: [] };
  deps.sessions = deps.sessions || {};
  const S = deps.sessions[site.key] || (deps.sessions[site.key] = session(site, deps));
  if (S.state && S.state !== 'ok') return { state: S.state, site: site.name, siteKey: site.key, msg: S.msg || 'Stopped earlier this run.', files: [], listed: [] };
  if (!S.loggedIn) { const lg = await login(S); S.msg = lg.msg; if (lg.state !== 'ok') return { state: lg.state, site: site.name, siteKey: site.key, msg: lg.msg, files: [], listed: [] }; }
  let L = await listProject(S, so.url);
  if (L.state === 'badlogin' && S.restored) { const lg = await relogin(S); if (lg && lg.state !== 'ok') return { state: lg.state, site: site.name, siteKey: site.key, msg: lg.msg, files: [], listed: [], relogin: 'failed' }; if (lg) L = await listProject(S, so.url); }   /* patch PLANACCESS */
  const out = { state: 'ok', site: site.name, siteKey: site.key, signedIn: true, msg: 'Signed in to ' + site.name + ' ✓', files: [], listed: [], skipped: 0, dups: 0, url: so.url };
  if (L.state !== 'ok') { S.state = L.stop && L.state !== 'planholder' ? L.state : S.state; S.msg = L.msg; out.state = L.state; out.msg = L.msg; if (L.state === 'planholder') out.ownerNote = { kind: 'planholder', site: site.name, siteKey: site.key, url: so.url, text: 'Register GrayCo as plan holder on ' + site.name + '?' }; return out; }
  const budget = deps.budgetMs || 600000, have = arr(deps.have).slice();
  for (const row of L.rows) {
    const cls = classify(row);
    if (cls.take === 'out') { out.skipped++; continue; }
    if (cls.take === 'unsure') { out.listed.push({ name: row.name, section: row.section, why: 'not downloaded — open in plan room (' + cls.why + ')', page: row.page }); continue; }
    if (Date.now() - S.t0 > budget) { out.state = 'partial'; out.msg = 'Signed in to ' + site.name + ' ✓ — more files next run (time limit)'; break; }
    const r = await fetchOne(S, row, cls, have, deps);
    if (r.dup) { out.dups++; continue; }
    if (r.listed) out.listed.push(r.listed);
    if (r.file) { out.files.push(r.file); have.push(r.file); }
    if (r.stop) { S.state = r.stop === 'planholder' ? S.state : r.stop; S.msg = r.msg; out.state = r.stop; out.msg = r.msg; out.stopped = true; if (r.stop === 'planholder') out.ownerNote = { kind: 'planholder', site: site.name, siteKey: site.key, url: so.url, text: 'Register GrayCo as plan holder on ' + site.name + '?' }; break; }
  }
  out.requests = S.n;
  return out;
}

/* ── forwarded plan-room e-mails ──────────────────────────────────────────── */
const PLAN_MAIL_RE = /\b(plans?|drawings|documents?|specs?|specifications|bid documents|addend(?:um|a))\b[^.\n]{0,60}\b(are |is |have been |has been )?(now )?(available|posted|issued|released|uploaded|ready)\b|\bdownload (the |all |bid |project )*(documents|plans|files|drawings|addend\w*)\b|\baddend(?:um|a)\s*(?:no\.?|#)?\s*\d+\b[^.\n]{0,40}\b(issued|posted|available|released)\b|\bnew (documents|plans|addend\w*)\b|\brevised (plans|drawings|specs|specifications)\b/i;
const JUNK_LINK = /unsubscribe|opt-?out|preferences|privacy|terms|mailto:|facebook\.com|twitter\.com|linkedin\.com|instagram\.com|youtube\.com|\/(login|auth\/login|signin|sign-in|register|forgot|password)(\/|\?|$)|\/(plan-holders|bidding|submit|upload)(\/|$)/i;
function mailLinks(mail){
  const out = [], seen = {};
  const add = (u, tx) => { u = decode(u).replace(/[)>\].,;'"]+$/, ''); if (!/^https:\/\//i.test(u) || JUNK_LINK.test(u) || JUNK_LINK.test(tx)) return; const k = u.replace(/#.*$/, ''); if (seen[k]) return; seen[k] = 1; out.push({ url: u, text: one(tx).slice(0, 160) }); };
  String(mail && mail.html || '').replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (m, a, inner) => { add(s(attrs('<a ' + a + '>').href), textOf(inner)); return m; });
  String(mail && mail.text || '').replace(/https:\/\/[^\s<>"')\]]+/g, u => { add(u, ''); return u; });
  return out.filter(l => /download|document|plans?|specs?|addend|drawing|files?|project/i.test(l.url + ' ' + l.text) || /\.(pdf|zip|dwg)(\?|#|$)/i.test(l.url)).slice(0, 25);
}
function isPlanMail(mail){ const t = s(mail && mail.subject) + '\n' + s(mail && mail.text).slice(0, 6000); return PLAN_MAIL_RE.test(t) && mailLinks(mail).length > 0; }
function refOf(mail){
  const t = s(mail.subject) + '\n' + s(mail.text).slice(0, 8000), o = { projects: [], bidNumber: '', title: '' };
  mailLinks(mail).forEach(l => { const c = PR.classify(l.url); if (c.ok && c.kind === 'repro' && !o.projects.some(p => p.id === c.id && p.host === c.host)) o.projects.push({ id: s(c.id), host: c.host, url: c.url }); });
  const bn = /\b(?:bid|project|solicitation|contract|rfp|itb|ifb|rfq)\s*(?:no\.?|number|#)\s*:?\s*([A-Z0-9][A-Z0-9\/.-]{2,30})/i.exec(t); if (bn) o.bidNumber = bn[1];
  o.title = one(s(mail.subject).replace(/^((re|fw|fwd)\s*:\s*)+/i, '').replace(/^(new )?(plans?|documents?|addend(?:um|a)\s*(?:no\.?|#)?\s*\d*|bid documents)\s*(are |is |have been )?(now )?(available|posted|issued|released)?\s*(for|[:\-–])\s*/i, '').replace(/\s*[-–:|]\s*(addend(?:um|a)\s*(?:no\.?|#)?\s*\d+|plans? available|documents available).*$/i, ''));
  return o;
}
function normT(t){ return low(t).replace(/^((re|fw|fwd)\s*:\s*)+/g, '').replace(/\baddend(um|a)\s*(no\.?|number|#)?\s*\d+\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && !/^(the|of|a|an|and|for|to|at|in|on|project|bid|bids|plans?|documents?|available|new)$/.test(w)).join(' ').trim(); }
function siteKeyOfHost(h){ const b = BUILTIN.find(x => x.hosts.test(h)); return b ? b.key : h.replace(/^www\./, ''); }
/* → { item, how } | { candidates: [{ id, title }] } — a sure match only; never a guess */
function matchLead(items, ref, deps){
  deps = deps || {}; const nt = deps.normTitle || normT;
  const open = arr(items).filter(x => x && x.id && !x.stub && !/^(dismissed|merged|deleted)$/.test(s(x.status)));
  const byProj = open.filter(it => linksOfItem(it).some(u => { const c = PR.classify(u); return c.ok && c.kind === 'repro' && arr(ref.projects).some(p => s(p.id) === s(c.id) && siteKeyOfHost(p.host) === siteKeyOfHost(c.host)); }));
  if (byProj.length === 1) return { item: byProj[0], how: 'plan room project #' + ref.projects[0].id };
  const num = x => low(x).replace(/[^a-z0-9]/g, '');
  if (num(ref.bidNumber).length >= 4) { const b = open.filter(it => num(it.bidNumber) === num(ref.bidNumber)); if (b.length === 1) return { item: b[0], how: 'bid # ' + ref.bidNumber }; }
  const t = nt(ref.title);
  if (t.length >= 6) { const e = open.filter(it => nt(it.title) === t); if (e.length === 1 && !byProj.length) return { item: e[0], how: 'project name' }; }
  if (deps.ownItemId && !byProj.length) { const o = open.find(x => x.id === deps.ownItemId); if (o && t && nt(o.title) === t) return { item: o, how: 'the lead this e-mail made' }; }
  const words = w => new Set(nt(w).split(' ').filter(x => x.length > 2));
  const tw = words(ref.title);
  const cand = (byProj.length > 1 ? byProj : open).map(it => { const iw = words(it.title); let n = 0; tw.forEach(x => { if (iw.has(x)) n++; }); return { it, sc: tw.size ? n / Math.max(tw.size, iw.size || 1) : 0 }; })
    .filter(x => byProj.length > 1 || x.sc >= 0.34).sort((a, b) => b.sc - a.sc).slice(0, 5).map(x => ({ id: x.it.id, title: s(x.it.title).slice(0, 160) }));
  return { candidates: cand };
}
/* the e-mail's links onto one lead: a plan room project page → the signed-in pickup; a file link → fetched if it is a plan */
async function fromMail(mail, item, deps){
  deps = deps || {}; const env = envOf(deps);
  const out = { state: 'ok', files: [], listed: [], skipped: 0, notes: [] };
  const have = arr(deps.have).slice();
  const links = mailLinks(mail);
  for (const l of links) {
    const c = PR.classify(l.url), site = siteFor(l.url, env);
    if (isLinkOnly(site)) { out.notes.push(linkOnlyMsg(site) + ' ' + l.url); continue; }   /* patch PLANFIX2: nothing is fetched from PlanHub / BuildingConnected */
    if (c.ok && c.kind === 'repro' && !/\.(pdf|zip)(\?|$)/i.test(l.url) && !/download/i.test(l.url)) {
      if (!site) { out.notes.push('Plan room project page (no login known for ' + c.host + '): ' + l.url); continue; }
      const r = await pickup(item, Object.assign({}, deps, { url: l.url, have }));
      r.files.forEach(f => { out.files.push(f); have.push(f); }); out.listed = out.listed.concat(r.listed || []); out.skipped += r.skipped || 0;
      if (r.state !== 'ok') { out.state = r.state; out.msg = r.msg; if (r.ownerNote) out.ownerNote = r.ownerNote; }
      continue;
    }
    /* a file link: by its words and its file name */
    let fname = ''; try { fname = decodeURIComponent(new URL(l.url).pathname.split('/').pop() || ''); } catch (e) {}
    const nm = (/\.[a-z0-9]{2,4}$/i.test(fname) ? fname : '') || l.text || fname;
    const cls = classify({ name: nm, text: l.text, section: /addend/i.test(l.text + ' ' + nm) ? 'Addenda' : '' });
    if (cls.take === 'out') { out.skipped++; continue; }
    if (cls.take === 'unsure' && !/download (the |all |bid |project )*(documents|plans|drawings|files)|plans?|drawings|specs?|addend/i.test(l.text)) { out.listed.push({ name: nm || l.url, why: 'not downloaded — ' + cls.why, page: l.url }); continue; }
    if (cls.take === 'unsure') { cls.take = 'in'; cls.kind = /addend/i.test(l.text) ? 'addenda' : /spec/i.test(l.text) ? 'specs' : 'plans'; }
    const plain = { site: { key: site ? site.key : siteKeyOfHost(hostOf(l.url)), name: site ? site.name : hostOf(l.url), userVar: site ? site.userVar : '', passVar: site ? site.passVar : '' } };
    const S0 = deps.sessions && site && deps.sessions[site.key] && deps.sessions[site.key].loggedIn ? deps.sessions[site.key] : Object.assign(session(plain.site, deps), { loggedIn: false });
    const row = { id: '', name: nm || 'plans.pdf', section: cls.kind === 'addenda' ? 'Addenda' : cls.kind === 'specs' ? 'Specs' : cls.kind === 'bidform' ? 'Bid forms' : 'Plans', sizeText: '', url: l.url, page: l.url, project: '' };
    if (!S0.robots) { try { await robotsFor(S0, new URL(l.url).origin); } catch (e) {} }
    let r = await fetchOne(S0, row, cls, have, deps, { via: 'e-mail' });
    if (r.stop === 'badlogin' && !site) { out.listed.push({ name: row.name, why: 'not downloaded — the link needs a sign-in the CRM has no login for; open it from the e-mail', page: l.url }); continue; }
    if ((r.stop === 'badlogin' || (r.listed && /web page/.test(r.listed.why)) || (r.stop === 'error' && /refused/.test(s(r.msg)))) && site) {
      if (!credsOf(site, env)) { out.state = 'needs-login'; out.msg = needs(site); out.listed.push({ name: row.name, why: 'not downloaded — the link needs a sign-in; ' + needs(site), page: l.url }); continue; }
      deps.sessions = deps.sessions || {}; const S = deps.sessions[site.key] || (deps.sessions[site.key] = session(site, deps));
      if (!S.loggedIn) { const lg = await login(S); if (lg.state !== 'ok') { out.state = lg.state; out.msg = lg.msg; continue; } }
      r = await fetchOne(S, row, cls, have, deps, { via: 'e-mail' });
    }
    if (r.dup) continue;
    if (r.file) { out.files.push(r.file); have.push(r.file); }
    if (r.listed) out.listed.push(r.listed);
    if (r.stop) { out.state = r.stop; out.msg = r.msg; if (r.stop === 'error' || r.stop === 'captcha') break; }
  }
  return out;
}

/* ── who sees the staff-only bid forms ────────────────────────────────────── */
function isStaffOnly(f){ return !!f && (s(f.vis) === 'staff' || low(f.category) === 'bidform'); }
/* who: { email, admin, office, estimator } (owners count as admins); item: the lead (pm / estimator / co-assignees) */
function canSeeStaff(who, item){
  if (!who) return false; if (who.admin || who.office || who.estimator || who.exec) return true;
  const e = low(who.email); if (!e) return false;
  const mine = [item && item.pmEmail, item && item.estimatorEmail].concat(arr(item && item.coAssignees).map(c => c && c.email)).map(low);
  return mine.indexOf(e) >= 0;
}
function visibleFiles(files, who, item){ const ok = canSeeStaff(who, item); return arr(files).filter(f => ok || !isStaffOnly(f)); }

module.exports = { isLinkOnly, linkOnlyMsg, siteOfLinks, listOpen, parseProjects, listUrl, sites, siteFor, status, credsOf, srcOf, fixHint, needs, classify, labelOf, robotsAll, pickup, login, relogin, listProject, parseRows, parseLinks, mailLinks, isPlanMail, refOf, matchLead, fromMail, canSeeStaff, visibleFiles, isStaffOnly, scrub, LIM, _t: { session, req, loginBody, passwordForm, sheetOf, addendumOf, fetchOne, normT, preBidOf } };   /* + patch PREBID */
