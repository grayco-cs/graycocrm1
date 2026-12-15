/* ==========================================================================
   GrayCo CRM — patch MKTBUTTONS __GC_PATCH_MKTBUTTONS__ : 🚀 One-tap marketing tools (📣 Marketing home)
   Owner (Dec 2026): seven one-tap marketing tools "for our marketing manager".
   WHO: the Marketing role (the Marketing Manager profile — gc_staff profile 'marketing' + mkt_active — or a CRM person
   whose role is Marketing) and admins / owners. Gated by role, never by a name. The office, PMs, supers: not shown.
   WHAT: 1 social media strategy · 2 our audience · 3 authority positioning · 4 five content pillars · 5 30-day calendar
   (→ "Use this in the week plan": draft posts in the marketing document's posts, the same storage the 🗓 Week plan /
   Autopilot use) · 6 a scroll-stopping post (→ "Save as draft for approval") · 7 followers into customers.
   Each tool fills in GrayCo's context from the CRM: the companies (Construction, Mitigation, Environmental), the trades,
   the service area, the review count / rating on file, a few recently finished job TYPES + CITIES. NEVER a price, an
   amount, a customer's name, address, phone or e-mail, a sub, a margin or a note — the prompt is built only from those
   fields and scrubbed again; the answer is scrubbed too.
   The AI: the Marketing tab's own writer (_gcMktExt.ai → claude-proxy, the staff sign-in). Results open in a sheet:
   📋 Copy · 📝 Save to Marketing notes (gc_mkt_v1 "mknotes"; archive, never delete) · 📝 Save as draft for approval.
   NOTHING posts or sends by itself: drafts wait for a person to send them for approval on 📱 Social posts.
   Console: _gcMktTools.state() · _gcMktTools.context() · _gcMktTools.can()
   ========================================================================== */
(function(){
'use strict';
var W = window, D = document;
if (W.__GC_PATCH_MKTBUTTONS__) return; W.__GC_PATCH_MKTBUTTONS__ = true;
var nST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC MKTBUTTONS]', e && e.message || e); } catch (x) {} }
var X = null, tries = 0;
var ST = { tool: '', busy: false, out: '', json: null, details: '', msg: '', bad: false, noteId: '', draftId: '', planDone: false, notes: false, archived: false, lastPrompt: '' };

/* ── who ── */
function isMM(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function myCrmRole(){
  try { var em = X && X.myEmail ? low(X.myEmail()) : ''; if (!em) return '';
    var u = arr((W._crm || {}).users).filter(function(x){ return x && low(x.email) === em; })[0];
    return u ? low(s(u.role) + ' ' + s(u.profile)) : ''; } catch (e) { return ''; }
}
function can(){
  if (!X) return false;
  if (isMM()) return true;
  var r = ''; try { r = X.role(); } catch (e) {}
  if (r === 'admin' || r === 'marketing') return true;
  return /\bmarketing\b/.test(myCrmRole());
}

/* ── the 7 tools ── */
var RULES = 'RULES: no prices, no dollar amounts, no discounts in dollars; never a customer\'s name, address, house number, phone number or e-mail; ' +
  'never name an insurance company (say "your insurance company"); never promise an insurance approval; never target or mention race, religion, national origin, ' +
  'sex, familial status, disability or age; plain friendly words, short sentences, no hype. Write a phone number as [our phone] and a link as [our website].';
var TOOLS = [
  { id: 'strategy', ic: '🧭', l: 'Build a complete social media strategy', d: 'Positioning, content plan, audience growth — and how it brings in jobs', max: 2200,
    ask: 'Build a complete social media strategy for GrayCo. Sections with short headings and bullets:\n1. Positioning — one sentence, and why it fits GrayCo.\n2. Platforms — Facebook, Instagram, Google Business Profile, TikTok, LinkedIn, Nextdoor: the job of each one for GrayCo.\n3. Content plan — the weekly rhythm (how many posts, which days) and the mix (job progress, before / after, tips, team, reviews, seasonal / storm).\n4. Audience growth — 8 concrete tactics for a local contractor.\n5. How it brings in jobs — the path from a post to a call, an estimate request or a free inspection; what to track (leads by source in the CRM).\n6. The first 2 weeks — a short checklist.' },
  { id: 'audience', ic: '👥', l: 'Understand our audience', d: 'Homeowners, property managers, insurance customers, GCs → messaging angles', max: 2200,
    ask: 'Help us understand our audience. For each group — homeowners, property managers, insurance customers (storm, water or fire damage), general contractors — give: their pain points, their fears, what they watch and read online, the questions they ask before they call, 3 messaging angles for GrayCo, and 1 example opening line. Finish with the 3 messages that work for every group.' },
  { id: 'authority', ic: '🏆', l: 'Authority positioning', d: 'What makes GrayCo the go-to contractor in the area', max: 1800,
    ask: 'Position GrayCo as the go-to contractor in our area. Give: the 5 strongest proof points (from the facts below — three companies under one roof, the trades, the service area, the reviews), a short "Why GrayCo" paragraph, 8 authority content ideas (education, behind the scenes, process, credentials, community), 5 phrases to use often and 5 to stop using, and how to show it on the Google Business Profile and the website.' },
  { id: 'pillars', ic: '🏛', l: '5 content pillars', d: 'Pillars with post ideas — and why each one works', max: 2000,
    ask: 'Create 5 content pillars for GrayCo. For each pillar: the name, why it works for a local roofing / restoration / remodeling contractor, how often to post it, and 5 post ideas (each with the format: reel, carousel, photo, story or text).' },
  { id: 'calendar', ic: '🗓', l: '30-day content calendar', d: 'A daily idea, format, angle and goal — use it in the week plan as drafts', max: 4000, json: true,
    ask: 'Make a 30-day content calendar for GrayCo, starting tomorrow. Mix the companies, the trades and the seasons (it is ' + 'MONTH' + '). Answer ONLY with JSON: {"days":[{"day":1,"idea":"…(max 90 chars)","format":"Reel|Carousel|Photo|Story|Video|Text","angle":"…(max 60 chars)","goal":"Awareness|Trust|Engagement|Leads","caption":"…(a short draft caption, max 220 chars, 1-2 emojis, no hashtags)"}, … 30 days]}' },
  { id: 'post', ic: '⚡', l: 'Scroll-stopping post', d: 'Type a topic — hook, value, call to action → a draft for approval', max: 1200, json: true, topic: true,
    ask: 'Write ONE scroll-stopping social media post for GrayCo about the topic below. Structure: a hook (the first line, max 12 words, stops the scroll), the value (2-4 short lines that teach or show something useful), a clear call to action (call, message us or request a free inspection / estimate). Answer ONLY with JSON: {"hook":"…","value":"…","cta":"…","caption":"…(the full post: hook + value + call to action, max 600 characters, 1-3 emojis)","hashtags":"…(4-6 local hashtags)"}' },
  { id: 'convert', ic: '🎯', l: 'Turn followers into customers', d: 'Offers and lead paths: free inspection, estimate request, maintenance plans', max: 2200,
    ask: 'Show GrayCo how to turn followers into customers. Give: 5 offers that are not about price (free roof or storm inspection, free estimate request, a maintenance plan, a seasonal check-up, a priority list for storm season…) and who each is for; the lead path for each (post → message / form / call → the CRM lead → the follow-up); 6 post ideas that end in a call; reply scripts for a comment and for a direct message; and a 3-step follow-up for someone who asked but did not book.' }
];
function tool(id){ return TOOLS.filter(function(t){ return t.id === id; })[0] || null; }

/* ── GrayCo context: only the safe fields, never a customer / money field ── */
var CO_DEF = [['construction', 'GrayCo Construction Services', 'roofing, insurance restoration (storm, water, fire), residential remodeling, commercial construction'],
  ['mitigation', 'GrayCo Mitigation', 'water, fire and smoke mitigation, mold remediation, contents cleaning — 24/7 emergency response'],
  ['environmental', 'GrayCo Environmental', 'lead, asbestos and mold testing and abatement']];
var TRADE = [[/roof/i, 'roofing'], [/water|flood|leak/i, 'water damage'], [/fire|smoke/i, 'fire / smoke damage'], [/mold/i, 'mold'], [/asbest/i, 'asbestos'], [/\blead\b/i, 'lead'],
  [/storm|hail|wind|tree/i, 'storm damage'], [/kitchen/i, 'kitchen remodel'], [/bath/i, 'bathroom remodel'], [/siding/i, 'siding'], [/gutter/i, 'gutters'], [/window/i, 'windows'],
  [/deck|patio/i, 'deck / patio'], [/paint/i, 'painting'], [/floor/i, 'flooring'], [/drywall/i, 'drywall'], [/tenant|\bti\b|commercial/i, 'commercial build-out'], [/addition/i, 'addition']];
var CITY_OK = /^[A-Za-z][A-Za-z .'-]{1,28}$/;
function companies(){
  var list = []; try { list = W._gcCo && typeof W._gcCo.list === 'function' ? arr(W._gcCo.list()) : []; } catch (e) {}
  return CO_DEF.map(function(d){ var c = list.filter(function(x){ return x && x.id === d[0]; })[0]; var n = s(c && c.legal).replace(/,?\s*LLC\.?$/i, '') || d[1]; return { id: d[0], name: n, does: d[2] }; });
}
function jobType(p){
  var t = s(p && (p.type || p.jobType || p.projectType || p.leadType || p.category));
  var hit = TRADE.filter(function(x){ return x[0].test(t); })[0];
  if (hit) return hit[1];
  var k = ''; try { k = X.C.kindOf(p); } catch (e) {}
  return ({ Roofing: 'roofing', Insurance: 'insurance restoration', Commercial: 'commercial', Residential: 'residential remodel' })[k] || 'residential remodel';
}
function cityOf(p){
  var a = s(p && p.city); if (a && CITY_OK.test(a)) return a;
  var parts = s(p && (p.address || p.jobAddress)).split(',');
  var c = parts.length > 1 ? s(parts[1]).replace(/\b(TN|MS|AR)\b.*$/i, '').trim() : '';
  return CITY_OK.test(c) && !/\d/.test(c) ? c : '';
}
function recentJobs(){
  var l = []; try { l = arr(X.finishedJobs(240)); } catch (e) {}
  var seen = {}, out = [];
  l.forEach(function(p){ if (out.length >= 6) return; var t = jobType(p), c = cityOf(p), k = t + '|' + c; if (seen[k]) return; seen[k] = 1; out.push(t + (c ? ' in ' + c : '')); });
  return out;
}
function reviews(){
  var l = []; try { l = X.MK.all('reviews'); } catch (e) {}
  var r = l.map(function(x){ return +x.rating || +x.stars || 0; }).filter(function(n){ return n > 0 && n <= 5; });
  var c = {}; try { c = X.cfg() || {}; } catch (e) {}
  var n = +c.reviewCount || +c.googleReviews || r.length, avg = +c.reviewRating || +c.googleRating || (r.length ? r.reduce(function(a, b){ return a + b; }, 0) / r.length : 0);
  return n ? { n: n, avg: avg ? Math.round(avg * 10) / 10 : 0 } : null;
}
function areas(){ var a = ''; try { a = s(X.B && X.B.areas); } catch (e) {} return a || 'Bartlett, Memphis, Germantown, Collierville, Cordova, Arlington, Lakeland and DeSoto County'; }
function context(){
  var cos = companies(), rv = reviews(), jobs = recentJobs();
  var t = 'GrayCo facts (from the CRM — no customer data):\n' +
    '- Companies: ' + cos.map(function(c){ return c.name + ' (' + c.does + ')'; }).join('; ') + '.\n' +
    '- Based in Bartlett, TN; service area: ' + areas() + '.\n' +
    '- Licensed in Tennessee, Mississippi and Arkansas.\n' +
    (rv ? '- Reviews on file: ' + rv.n + (rv.avg ? ', average ' + rv.avg + ' stars' : '') + '.\n' : '') +
    (jobs.length ? '- Recently finished job types: ' + jobs.join('; ') + '.\n' : '');
  return clean(t);
}

/* ── the guard: never money / contact details / customer names in a prompt or an answer ── */
var MONEY = /(\$\s?\d[\d,]*(\.\d+)?\s*(k|m|million|thousand)?\b|\b\d[\d,]*(\.\d+)?\s?(dollars|usd)\b)/gi;
var EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
var PHONE = /(\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g;
function personNames(){
  var out = {}; try { arr(X.projects()).forEach(function(p){ ['client', 'customer', 'customerName', 'owner', 'homeowner', 'contact', 'contactName'].forEach(function(k){ var v = s(p && p[k]); if (v.length >= 4 && /\s/.test(v)) out[v] = 1; }); }); } catch (e) {}
  try { arr(X.customers && X.customers()).forEach(function(c){ var v = s(c && (c.name || c.fullName)); if (v.length >= 4 && /\s/.test(v)) out[v] = 1; }); } catch (e) {}
  return Object.keys(out);
}
function addrs(){ var out = []; try { arr(X.projects()).forEach(function(p){ var a = s(p && (p.address || p.jobAddress)); if (a) out.push(a); }); } catch (e) {} return out; }
/* "Add details" is typed by a person: a First Last pair that is not a place, a platform, a season or GrayCo's own word
   is taken for a person's name (the Marketing Manager's CRM copy has no customer names to compare with) */
var KNOWN = ('grayco construction services mitigation environmental llc bartlett memphis germantown collierville cordova arlington lakeland olive branch southaven ' +
  'horn lake desoto shelby fayette tipton county tennessee mississippi arkansas tn ms ar mid south google business profile facebook instagram tiktok linkedin nextdoor youtube ' +
  'angi yelp bbb lsa local service services ads ad meta reels reel stories story storm storms season spring summer fall autumn winter christmas halloween thanksgiving easter ' +
  'new year mother mother\'s father father\'s day days week weeks month months monday tuesday wednesday thursday friday saturday sunday january february march april may june july ' +
  'august september october november december free roof roofs roofing inspection inspections estimate estimates property properties manager managers general contractor contractors ' +
  'insurance home homes homeowner homeowners water fire smoke mold asbestos lead hail wind damage restoration remodel remodeling kitchen bath bathroom commercial residential ' +
  'emergency maintenance plan plans team crew our we the a an and or of for in on to with about how why what when focus make post posts video videos photo photos tip tips').split(/\s+/);
function namesOut(t){
  return String(t || '').replace(/\b([A-Z][a-z'’]+)\s+([A-Z][a-z'’]+(?:-[A-Z][a-z]+)?)\b/g, function(m, a, b){ return KNOWN.indexOf(low(a)) >= 0 || KNOWN.indexOf(low(b)) >= 0 ? m : 'a customer'; });
}
function clean(t){
  t = String(t == null ? '' : t).replace(MONEY, '[price]').replace(EMAIL, '[e-mail]').replace(PHONE, '[our phone]');
  try { t = X.C.scrub(t, addrs()); } catch (e) {}
  personNames().forEach(function(n){ if (t.indexOf(n) >= 0) t = t.split(n).join('a customer'); });
  return t;
}

/* ── the AI (the Marketing tab's writer: claude-proxy with the staff sign-in) ── */
var SYS = 'You are the marketing coach for GrayCo, a local family of contractors in the Memphis area (Bartlett, TN). You help the marketing manager plan and write. ' + RULES;
function monthName(){ try { var p = X.C.ctParts(Date.now()); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][p.mo - 1]; } catch (e) { return ''; } }
function buildPrompt(t, details){
  var ask = t.ask.replace('MONTH', monthName() || 'this month');
  var d = clean(namesOut(s(details).slice(0, 300)));
  return clean(context() + '\n' + (t.topic ? 'Topic: ' + (d || 'a seasonal tip') + '\n' : (d ? 'Extra details from the marketing manager: ' + d + '\n' : '')) + '\n' + ask + '\n\n' + RULES);
}
function jsonFrom(t){ var m = /\{[\s\S]*\}/.exec(s(t)); if (!m) return null; try { return JSON.parse(m[0]); } catch (e) { return null; } }
function run(id){
  var t = tool(id); if (!t || ST.busy) return;
  if (!X || typeof X.ai !== 'function') { say('The Marketing writer is not loaded yet — try again in a moment.', true); return; }
  var inp = D.querySelector('#gc-gmb-sheet [data-gmb-details]'); ST.details = s(inp && inp.value);
  if (t.topic && !ST.details) { say('Type what the post is about first.', true); return; }
  ST.busy = true; ST.out = ''; ST.json = null; ST.noteId = ''; ST.draftId = ''; ST.planDone = false; ST.msg = ''; paint();
  var prompt = ST.lastPrompt = buildPrompt(t, ST.details);
  Promise.resolve().then(function(){ return X.ai(SYS + '\n\n' + prompt, t.max); }).then(function(txt){
    if (ST.tool !== id) return;
    var out = clean(s(txt));
    if (t.json) { var j = jsonFrom(out); if (!j) throw new Error('the answer was not in the expected form — tap Run again'); ST.json = scrubJson(j); ST.out = asText(t, ST.json); }
    else ST.out = out.replace(/^```[a-z]*\n?|```$/g, '');
    if (!s(ST.out)) throw new Error('an empty answer — tap Run again');
  }).catch(function(e){
    var m = s(e && e.message || e);
    if (/not on the GrayCo staff list|403|auth/i.test(m)) m = 'The AI writer is not open to this sign-in yet (the server answered: ' + m.slice(0, 120) + '). Ask an admin.';
    say('Not written: ' + m, true);
  }).then(function(){ ST.busy = false; paint(); });
}
function scrubJson(j){ return JSON.parse(JSON.stringify(j), function(k, v){ return typeof v === 'string' ? clean(v) : v; }); }
function calDays(j){ return arr(j && j.days).filter(function(x){ return x && s(x.idea); }).slice(0, 31); }
function asText(t, j){
  if (t.id === 'calendar') return calDays(j).map(function(x, i){ return 'Day ' + (+x.day || i + 1) + ' — ' + s(x.idea) + '\n   Format: ' + s(x.format) + ' · Angle: ' + s(x.angle) + ' · Goal: ' + s(x.goal) + (s(x.caption) ? '\n   Caption: ' + s(x.caption) : ''); }).join('\n\n');
  if (t.id === 'post') return postCaption(j);
  return JSON.stringify(j, null, 2);
}
function postCaption(j){ var c = s(j && j.caption) || [s(j && j.hook), s(j && j.value), s(j && j.cta)].filter(Boolean).join('\n\n'); var h = s(j && j.hashtags); return c + (h && c.indexOf(h) < 0 ? '\n\n' + h : ''); }

/* ── save: notes (archive, never delete), a draft post, the 30-day plan as draft posts ── */
function saveNote(){
  var t = tool(ST.tool); if (!t || !s(ST.out)) return;
  if (ST.noteId) { say('Already in 📝 Marketing notes.'); return; }
  var r = X.MK.put('mknotes', { id: X.uid('mkn'), tool: t.id, title: t.l + (ST.details ? ' — ' + clean(namesOut(ST.details)).slice(0, 60) : ''), text: ST.out, details: clean(namesOut(ST.details)), archived: false, createdAt: X.nowIso(), createdBy: X.myName() });
  ST.noteId = r.id; say('Saved to 📝 Marketing notes.');
}
function saveDraft(){
  var t = tool(ST.tool); if (!t || t.id !== 'post' || !s(ST.out)) return;
  if (ST.draftId) { say('Already saved as a draft.'); return; }
  var r = X.MK.put('posts', { id: X.uid('post'), title: 'Post — ' + (clean(namesOut(ST.details)) || 'idea').slice(0, 50), kind: 'blank', caption: ST.out, networks: ['facebook', 'gbp'], photoRef: '', jobId: '', jobAddresses: [], scheduleAt: '', status: 'draft', createdAt: X.nowIso(), mktTool: 'post' });
  ST.draftId = r.id; say('Saved as a draft (nothing is posted). Open 📱 Social posts to check it and send it for approval.');
}
function dayIso(i){ var p = X.C.ctParts(Date.now()), d = new Date(Date.UTC(p.y, p.mo - 1, p.d + i)); return new Date(X.C.ctToMs(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), 11, 0)).toISOString(); }
function usePlan(){
  var days = calDays(ST.json); if (!days.length) return;
  if (ST.planDone) { say('Already added to the week plan as drafts.'); return; }
  var plan = X.uid('plan');
  days.forEach(function(x, i){
    var cap = s(x.caption) || s(x.idea);
    X.MK.put('posts', { id: X.uid('post'), title: '30-day plan · Day ' + (i + 1) + ' — ' + s(x.idea).slice(0, 60), kind: 'blank', caption: cap, networks: ['facebook', 'gbp'], photoRef: '', jobId: '', jobAddresses: [],
      scheduleAt: dayIso(i + 1), status: 'draft', createdAt: X.nowIso(), mktTool: 'calendar', mktPlan: plan, planDay: i + 1, planFormat: s(x.format), planAngle: s(x.angle), planGoal: s(x.goal) }, i < days.length - 1);
  });
  ST.planDone = true; say(days.length + ' draft posts are on the 🗓 Content calendar (one a day, 11 AM). Nothing posts — each one waits for you to send it for approval.');
}
function notes(archived){ var l = []; try { l = X.MK.all('mknotes'); } catch (e) {} return l.filter(function(n){ return !!n.archived === !!archived; }).sort(function(a, b){ return s(a.createdAt) < s(b.createdAt) ? 1 : -1; }); }

/* ── the sheet ── */
var CSS = '#gc-gmb-sheet{position:fixed;inset:0;z-index:100060;background:rgba(17,24,39,.45);display:flex;align-items:flex-end;justify-content:center;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif}' +
  '#gc-gmb-sheet .gmb-p{background:#fff;color:#1f2937;width:100%;max-width:760px;max-height:92vh;overflow-y:auto;border-radius:16px 16px 0 0;padding:16px;box-sizing:border-box;-webkit-overflow-scrolling:touch}' +
  '@media(min-width:800px){#gc-gmb-sheet{align-items:center}#gc-gmb-sheet .gmb-p{border-radius:16px;max-height:86vh}}' +
  '#gc-gmb-sheet h3{margin:0;font-size:17px}#gc-gmb-sheet .gmb-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin:0 0 8px}' +
  '#gc-gmb-sheet .gmb-x{background:#f3f4f6;border:none;border-radius:18px;width:36px;height:36px;font-size:16px;cursor:pointer;flex:none}' +
  '#gc-gmb-sheet input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px}' +
  '#gc-gmb-sheet label{display:block;font-size:12px;font-weight:700;color:#4b5563;margin:8px 0 4px}' +
  '#gc-gmb-sheet .gmb-out{white-space:pre-wrap;font-size:14px;line-height:1.5;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin:10px 0;max-height:52vh;overflow:auto;word-break:break-word}' +
  '#gc-gmb-sheet .gmb-row{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}' +
  '.gmb-b{background:#0f766e;color:#fff;border:none;border-radius:10px;padding:10px 14px;font:700 14px Inter,-apple-system,Segoe UI,Arial,sans-serif;cursor:pointer;min-height:40px}.gmb-b.o{background:#fff;color:#0f766e;border:1px solid #99d5cf}.gmb-b:disabled{opacity:.5;cursor:default}' +
  '#gc-gmb-sheet .gmb-msg{font-size:13px;border-radius:8px;padding:8px 10px;margin:8px 0;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}#gc-gmb-sheet .gmb-msg.bad{background:#fef2f2;color:#991b1b;border-color:#fecaca}' +
  '#gc-gmb-sheet .gmb-note{border:1px solid #e5e7eb;border-radius:10px;padding:10px;margin:8px 0}#gc-gmb-sheet .gmb-mut{font-size:12px;color:#6b7280}' +
  '.gmb-card{background:#fff;border:1px solid #cfe8e4;border-left:4px solid #0f766e;border-radius:12px;padding:14px 16px;margin:0 0 14px;color:#1f2937}' +
  '.gmb-card h2{font-size:16px;margin:0 0 4px;color:#134e4a}.gmb-card .gmb-mut{font-size:12px;color:#6b7280;margin:0 0 10px}' +
  '.gmb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}' +
  '.gmb-t{display:flex;gap:8px;align-items:flex-start;text-align:left;background:#f0fdfa;border:1px solid #cfe8e4;border-radius:10px;padding:10px 12px;cursor:pointer;font:inherit;color:#1f2937;min-height:64px}' +
  '.gmb-t:hover{border-color:#0f766e}.gmb-t .i{font-size:20px;line-height:1}.gmb-t b{display:block;font-size:14px}.gmb-t span{font-size:12px;color:#4b5563}' +
  '@media(max-width:480px){.gmb-grid{grid-template-columns:1fr}}';
function css(){ if (D.getElementById('gc-gmb-css')) return; var c = D.createElement('style'); c.id = 'gc-gmb-css'; c.textContent = CSS; (D.head || D.documentElement).appendChild(c); }
function say(m, bad){ ST.msg = m; ST.bad = !!bad; paint(); }
function sheet(){ var el = D.getElementById('gc-gmb-sheet'); if (!el) { el = D.createElement('div'); el.id = 'gc-gmb-sheet'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); D.body.appendChild(el); } return el; }
function close(){ var el = D.getElementById('gc-gmb-sheet'); if (el) el.remove(); ST.tool = ''; ST.notes = false; ST.msg = ''; }
function open(id){ if (!can()) return; css(); ST.tool = id; ST.notes = false; ST.out = ''; ST.json = null; ST.msg = ''; ST.details = ''; ST.noteId = ''; ST.draftId = ''; ST.planDone = false; paint(); var i = D.querySelector('#gc-gmb-sheet [data-gmb-details]'); if (i) try { i.focus(); } catch (e) {} }
function openNotes(){ if (!can()) return; css(); ST.tool = ''; ST.notes = true; ST.archived = false; ST.msg = ''; paint(); }
function msgHtml(){ return ST.msg ? '<div class="gmb-msg' + (ST.bad ? ' bad' : '') + '" role="status" data-gmb-msg>' + esc(ST.msg) + '</div>' : ''; }
function paint(){
  if (!ST.tool && !ST.notes) return;
  var el = sheet(), h = '<div class="gmb-p">';
  if (ST.notes) {
    var l = notes(ST.archived);
    h += '<div class="gmb-top"><div><h3>📝 Marketing notes' + (ST.archived ? ' — archived' : '') + '</h3><div class="gmb-mut">What the one-tap tools wrote and you kept. Archive hides a note; nothing is deleted.</div></div><button class="gmb-x" data-gmb="close" aria-label="Close">✕</button></div>' +
      '<div class="gmb-row"><button class="gmb-b o" data-gmb="arch-view">' + (ST.archived ? '← Current notes' : '🗄 Archived (' + notes(true).length + ')') + '</button></div>' + msgHtml() +
      (l.length ? l.slice(0, 60).map(function(n){ return '<div class="gmb-note" data-gmb-note="' + esc(n.id) + '"><b>' + esc(n.title) + '</b><div class="gmb-mut">' + esc(s(n.createdAt).slice(0, 10)) + (n.createdBy ? ' · ' + esc(n.createdBy) : '') + '</div>' +
        '<div class="gmb-out" style="max-height:180px">' + esc(n.text) + '</div><div class="gmb-row"><button class="gmb-b o" data-gmb="note-copy" data-id="' + esc(n.id) + '">📋 Copy</button>' +
        (n.archived ? '<button class="gmb-b o" data-gmb="note-unarch" data-id="' + esc(n.id) + '">↩ Back to notes</button>' : '<button class="gmb-b o" data-gmb="note-arch" data-id="' + esc(n.id) + '">🗄 Archive</button>') + '</div></div>'; }).join('')
        : '<div class="gmb-mut" style="margin:10px 0">' + (ST.archived ? 'No archived notes.' : 'No notes yet — run a tool and tap “Save to Marketing notes”.') + '</div>');
  } else {
    var t = tool(ST.tool);
    h += '<div class="gmb-top"><div><h3>' + t.ic + ' ' + esc(t.l) + '</h3><div class="gmb-mut">' + esc(t.d) + '. GrayCo’s facts from the CRM are filled in for you (no prices, no customer details).</div></div><button class="gmb-x" data-gmb="close" aria-label="Close">✕</button></div>' +
      '<label for="gc-gmb-details">' + (t.topic ? 'What is the post about?' : 'Add details (optional)') + '</label><input id="gc-gmb-details" data-gmb-details maxlength="300" value="' + esc(ST.details) + '" placeholder="' + (t.topic ? 'e.g. why a small roof leak turns into mold' : 'e.g. focus on storm season, or on property managers') + '">' +
      '<div class="gmb-row"><button class="gmb-b" data-gmb="run"' + (ST.busy ? ' disabled' : '') + '>' + (ST.busy ? 'Writing…' : (ST.out ? '↻ Run again' : '▶ Run')) + '</button></div>' + msgHtml();
    if (ST.out) {
      h += '<div class="gmb-out" data-gmb-out>' + esc(ST.out) + '</div><div class="gmb-row">' +
        '<button class="gmb-b o" data-gmb="copy">📋 Copy</button>' +
        '<button class="gmb-b o" data-gmb="note"' + (ST.noteId ? ' disabled' : '') + '>' + (ST.noteId ? '✓ In Marketing notes' : '📝 Save to Marketing notes') + '</button>' +
        (t.id === 'post' ? '<button class="gmb-b" data-gmb="draft"' + (ST.draftId ? ' disabled' : '') + '>' + (ST.draftId ? '✓ Draft saved' : '📝 Save as draft for approval') + '</button>' : '') +
        (t.id === 'calendar' && calDays(ST.json).length ? '<button class="gmb-b" data-gmb="plan"' + (ST.planDone ? ' disabled' : '') + '>' + (ST.planDone ? '✓ In the week plan as drafts' : '🗓 Use this in the week plan') + '</button>' : '') +
        '</div><div class="gmb-mut">Nothing posts or sends by itself — a draft waits for you to send it for approval.</div>';
    }
  }
  el.innerHTML = h + '</div>';
}
function copy(t){
  var done = function(ok){ say(ok ? 'Copied.' : 'Could not copy — select the text and copy it.', !ok); };
  try { if (X && X.copyText) { Promise.resolve(X.copyText(t)).then(function(r){ done(r !== false); }, function(){ done(false); }); return; } } catch (e) {}
  done(false);
}

/* ── the card on the 📣 Marketing home ── */
function cardHtml(){
  if (!can()) return '';
  var n = notes(false).length;
  return '<!--gmb--><div class="gmb-card" data-gmb-card><h2>🚀 One-tap marketing tools</h2><div class="gmb-mut">Tap one — GrayCo’s companies, trades, service area, reviews and recent job types are filled in for you. You read it, copy it or keep it; nothing posts by itself.</div>' +
    '<div class="gmb-grid">' + TOOLS.map(function(t, i){ return '<button type="button" class="gmb-t" data-gmb="open" data-gmb-tool="' + t.id + '"><span class="i">' + t.ic + '</span><span><b>' + (i + 1) + '. ' + esc(t.l) + '</b><span>' + esc(t.d) + '</span></span></button>'; }).join('') + '</div>' +
    '<div class="gmb-row" style="display:flex;gap:8px;margin-top:10px"><button type="button" class="gmb-b o" data-gmb="notes">📝 Marketing notes' + (n ? ' (' + n + ')' : '') + '</button></div></div><!--/gmb-->';
}
function wrapHome(){
  var V = X && X.VIEWS; if (!V || typeof V.home !== 'function' || V.home.__gmb) return false;
  var f = V.home;
  var w = function(){
    var h = String(f.apply(this, arguments) || '').replace(/<!--gmb-->[\s\S]*?<!--\/gmb-->/g, '');
    var c = ''; try { c = cardHtml(); } catch (e) { warn(e); }
    if (!c) return h;
    css();
    var at = -1, k = ['<!--/mko-->', '<!--/gql-->'];
    for (var i = 0; i < k.length && at < 0; i++) { var j = h.lastIndexOf(k[i]); if (j >= 0) at = j + k[i].length; }
    return at >= 0 ? h.slice(0, at) + c + h.slice(at) : c + h;
  };
  Object.keys(f).forEach(function(k){ try { w[k] = f[k]; } catch (e) {} });
  w.__gmb = true; V.home = w;
  try { if (X.UI && X.UI.root && X.UI.root.isConnected && X.UI.sec === 'home' && X.redrawSoon) X.redrawSoon(); } catch (e) {}
  return true;
}

D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-gmb]') : null; if (!b || !X) return;
  var a = b.getAttribute('data-gmb'), id = b.getAttribute('data-id');
  ev.preventDefault(); ev.stopPropagation();
  try {
    if (a === 'open') open(b.getAttribute('data-gmb-tool'));
    else if (a === 'notes') openNotes();
    else if (a === 'close') close();
    else if (!can()) return;
    else if (a === 'run') run(ST.tool);
    else if (a === 'copy') copy(ST.out);
    else if (a === 'note') saveNote();
    else if (a === 'draft') saveDraft();
    else if (a === 'plan') usePlan();
    else if (a === 'arch-view') { ST.archived = !ST.archived; ST.msg = ''; paint(); }
    else if (a === 'note-copy') { var n = X.MK.get('mknotes', id); if (n) copy(n.text); }
    else if (a === 'note-arch' || a === 'note-unarch') { X.MK.put('mknotes', { id: id, archived: a === 'note-arch', archivedAt: a === 'note-arch' ? X.nowIso() : '' }); say(a === 'note-arch' ? 'Archived — find it under 🗄 Archived.' : 'Back in your notes.'); }
  } catch (e) { warn(e); say('Something went wrong: ' + s(e && e.message || e).slice(0, 120), true); }
}, true);
D.addEventListener('click', function(ev){ var el = D.getElementById('gc-gmb-sheet'); if (el && ev.target === el) close(); }, false);
D.addEventListener('keydown', function(ev){ if (ev.key === 'Escape' && D.getElementById('gc-gmb-sheet')) close(); if (ev.key === 'Enter' && ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-gmb-details')) { ev.preventDefault(); run(ST.tool); } }, true);
D.addEventListener('input', function(ev){ if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-gmb-details')) ST.details = s(ev.target.value); }, true);

function boot(){ X = W._gcMktExt; if (!X || !X.VIEWS || !X.MK || (!X.VIEWS.socweek && tries < 60)) { if (tries++ < 240) nST(boot, 500); return; } wrapHome(); }
nST(boot, 0);
W._gcMktTools = { can: can, context: function(){ return X ? context() : ''; }, prompt: function(id, d){ var t = tool(id); return X && t ? buildPrompt(t, d) : ''; }, tools: TOOLS.map(function(t){ return t.id; }),
  open: open, notes: openNotes, close: close, clean: clean, state: function(){ return { tool: ST.tool, busy: ST.busy, out: ST.out, msg: ST.msg, noteId: ST.noteId, draftId: ST.draftId, planDone: ST.planDone, lastPrompt: ST.lastPrompt }; } };
try { console.log('[GC] 🚀 One-tap marketing tools ready (patch MKTBUTTONS)'); } catch (e) {}
})();
