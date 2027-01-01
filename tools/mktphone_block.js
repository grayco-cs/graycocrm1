<script id="gc-patch-mktphone">
/* __GC_PATCH_MKTPHONE__ — 📣 THE MARKETING MANAGER'S PHONE APP (tools/patch_MKTPHONE.py; owner 12/28: "Make the marketing managers app on his phone very
   simple and his most used buttons … I want him to use all our features and have the ones he uses most"; "a button so he can qualify lsa and … a
   button that is a quick to a link for any other things he might need Facebook Google AdWords meta etc").
   WHO, by role: the marketing sign-in, an employee whose position is Marketing Manager, and an admin who opens Marketing — on a PHONE. A computer is
   unchanged. WHAT: Home (one thing to do now + six large buttons), bottom bar Home / Photos / Posts / Leads / More, ‹ Back always one step.
   Every other Marketing page opens inside it as it is (X.go(section)), so nothing is lost and nothing new is visible to anyone.
   Data: only the calls that were there (soc.js, mkt.js, the marketing document) + texts.js ?lsaleads / ?lsamark and soc.js mm_links.
   No signal: a photo, a post or a lead answer is kept on this phone and goes up when the app is open with signal (no cloud timer).
   His most used: counted on this phone; the rule is _gcMktHomeRule (at most one change a day, decided while Home is closed; a pin never moves); kept with
   the marketing document too (mmui), so a new phone has it. Off on this phone: localStorage gc_mktphone_off = '1'. Console: _gcMktPhone.state() */
(function(W, D){
'use strict';
if (!W || !D || W.__GC_PATCH_MKTPHONE__) return; W.__GC_PATCH_MKTPHONE__ = true;

/* ── the "most used" rule (pure; tools/tests/test_MKTRULE.mjs) ── */
W._gcMktHomeRule = function(o){
  var cur = (o.cur || []).slice(), pins = o.pins || {}, taps = o.taps || {}, today = o.today, from = new Date(Date.parse(today + 'T12:00:00Z') - 30 * 864e5).toISOString().slice(0, 10), days = {}, all = 0;
  var n = function(k){ var t = taps[k] || {}, c = 0; Object.keys(t).forEach(function(d){ if (d > from && d <= today) c += +t[d] || 0; }); return c; };
  Object.keys(taps).forEach(function(k){ Object.keys(taps[k] || {}).forEach(function(d){ if (d > from && d <= today && +taps[k][d]) { days[d] = 1; all += +taps[k][d]; } }); });
  if (o.last === today || all < 20 || Object.keys(days).length < 5) return { cur: cur, changed: '' };   /* one change a day; first enough use */
  var best = '', worst = -1;
  (o.ok || Object.keys(taps)).forEach(function(k){ if (cur.indexOf(k) < 0 && n(k) >= 5 && (!best || n(k) > n(best))) best = k; });
  cur.forEach(function(k, i){ if (!pins[k] && (worst < 0 || n(k) < n(cur[worst]))) worst = i; });
  if (!best || worst < 0 || n(best) < n(cur[worst]) + 3) return { cur: cur, changed: '' };
  var out = cur[worst]; cur[worst] = best; return { cur: cur, changed: best, out: out };   /* the others stay where they are */
};

var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC MKTPHONE]', e && e.message || e); } catch (x) {} }
function jget(k, d){ try { var v = W.localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function jset(k, v){ try { W.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function X(){ return W._gcMktExt || null; }
function A(){ return W.__GC_AUTH__ || null; }
function email(){ try { return low(A() && A().email && A().email()); } catch (e) { return ''; } }
function online(){ return W.navigator.onLine !== false; }
function day(d){ return new Date(d || Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }); }
function plural(n, w){ return n + ' ' + w + (n === 1 ? '' : 's'); }

/* ── who, and on what ── */
var PHN = null;
function phone(){ if (PHN !== null) return PHN; try { if (W._gcDevice && W._gcDevice.phone) return (PHN = !!W._gcDevice.phone()); } catch (e) {} var c = W.screen || {}; return Math.min(+c.width || 9999, +c.height || 9999) <= 600; }
function isMM(){ try { return typeof W._gcIsMM === 'function' && !!W._gcIsMM(); } catch (e) { return false; } }
function admin(){ try { return !!(A() && A().isAdmin && A().isAdmin()); } catch (e) { return false; } }
function position(){   /* an employee whose position on the people list is Marketing Manager (the server asks the same) */
  try { var m = W._gcMeNow; if (!m || admin() || isMM()) return false; return /^marketing manager$/i.test(s(typeof W._gcRoleOf === 'function' ? W._gcRoleOf(m) : m.role)); } catch (e) { return false; } }
function who(){ if (!email()) return ''; if (isMM()) return 'mm'; if (admin()) return 'admin'; return position() ? 'pos' : ''; }
function him(){ var w = who(); return w === 'mm' || w === 'pos'; }
function on(){ var o = ''; try { o = W.localStorage.getItem('gc_mktphone_off'); } catch (e) {} return o !== '1' && phone() && !!who(); }

/* ── his own settings: the six buttons, pins, taps, pages he has opened ── */
var DEF6 = ['photo', 'post', 'jobs', 'photos', 'gleads', 'links'], ME = null, meKey = '';
function hash(t){ var h = 5381; for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0; return h.toString(36); }
function me(){ var k = 'gc_mp:' + email(); if (ME && meKey === k) return ME; meKey = k; ME = Object.assign({ cur: DEF6.slice(), pins: { gleads: 1, links: 1 }, taps: {}, last: '', seen: {}, tip: {}, at: '' }, jget(k, {})); if (arr(ME.cur).length !== 6) ME.cur = DEF6.slice(); return ME; }
function saveMe(share){ var m = me(); m.at = new Date().toISOString(); jset(meKey, m); if (share) shareMe(); }
/* a new phone: first take what the other phone saved, only then save from here */
function adopt(){ var x = X(), m = me(); if (m.synced || !x || !x.MK || !x.MK.lastPull) return false; var u = null; try { var r = x.MK.get('mmui', 'u' + hash(email())); u = r && JSON.parse(r.ui); } catch (e) {} m.synced = 1;
  if (u && arr(u.cur).length === 6) { if (!m.hand) { m.cur = u.cur; m.pins = u.pins || {}; m.last = u.last || ''; m.tip = u.tip || {}; } Object.keys(u.taps || {}).forEach(function(k){ var t = m.taps[k] = m.taps[k] || {}; Object.keys(u.taps[k] || {}).forEach(function(d){ t[d] = (t[d] || 0) + u.taps[k][d]; }); }); m.seen = Object.assign({}, u.seen, m.seen); }
  jset(meKey, m); return !!u; }
function shareMe(){ try { var x = X(), m = me(); adopt(); if (m.synced && x && x.MK) { m.shared = day(); jset(meKey, m); x.MK.put('mmui', { id: 'u' + hash(email()), ui: JSON.stringify({ cur: m.cur, pins: m.pins, taps: m.taps, last: m.last, seen: m.seen, tip: m.tip, at: m.at }) }, true); } } catch (e) { warn(e); } }
function fromCloud(){ try { var x = X(), r = x && x.MK && x.MK.get('mmui', 'u' + hash(email())), u = r && JSON.parse(r.ui); if (u && s(u.at) > s(me().at) && arr(u.cur).length === 6) { ME = Object.assign({}, ME, u); jset(meKey, ME); return true; } } catch (e) {} return false; }
function count(k){ var m = me(), t = m.taps[k] = m.taps[k] || {}, d = day(); t[d] = (t[d] || 0) + 1; m.seen[k] = 1; Object.keys(t).forEach(function(x){ if (x < day(Date.now() - 40 * 864e5)) delete t[x]; }); saveMe(m.shared !== d || !m.synced); }

/* ── every feature: one name, one line, everyday words; sec = the Marketing page as it is ── */
var G6 = [['p', 'Photos and jobs'], ['s', 'Posts and videos'], ['l', 'Leads, reviews and referrals'], ['a', 'Ads, print and events'], ['w', 'E-mail, website and Google'], ['m', 'My work, ideas and results']];
var F = {
  photo: { g: 'p', l: 'Take photos', d: 'Pick the job, the camera opens, the photo is on that job', w: 'camera picture snap upload', i: 'cam', p: 'photo' },
  photos: { g: 'p', l: 'All photos', d: 'Every job photo, active and completed', w: 'pictures gallery before after companycam', i: 'pics', sec: 'mmphotos', p: 'photos' },
  jobs: { g: 'p', l: 'Active jobs', d: 'Where our jobs are now, with directions', w: 'address map drive route site visit', i: 'pin', sec: 'mmactive', p: 'jobs' },
  mmjobs: { g: 'p', l: 'Jobs and notes', d: 'Every job with its notes and photos', w: 'project history finished', sec: 'mmjobs' },
  mmteam: { g: 'p', l: 'Team schedule', d: 'Where the team is this week and next', w: 'calendar crew who when', sec: 'mmteam' },
  media: { g: 'p', l: 'Media library', d: 'Pictures and videos ready for posts and ads', w: 'files upload images clips stock', sec: 'media' },
  subphotos: { g: 'p', l: 'Send photos for marketing', d: 'Send good job photos to the office for a post', w: 'submit', sec: 'photos' },
  post: { g: 's', l: 'Make a post', d: 'Picture, words, send for approval', w: 'facebook instagram write caption new share', i: 'pen', p: 'post' },
  posts: { g: 's', l: 'My posts', d: 'Sent back, waiting, scheduled and posted', w: 'drafts status approved', i: 'msg', p: 'posts' },
  socweek: { g: 's', l: 'Week plan', d: 'The three posts of the week in one place', w: 'monday wednesday friday schedule', sec: 'socweek' },
  social: { g: 's', l: 'Post builder', d: 'All post choices: before and after picture, tips, reviews', w: 'editor social', sec: 'social' },
  calendar: { g: 's', l: 'Content calendar', d: 'Every post, e-mail and event of the month', w: 'month schedule when', sec: 'calendar' },
  yearcal: { g: 's', l: 'Yearly calendar', d: 'What to push in each season', w: 'holiday spring storm plan', sec: 'yearcal' },
  reels: { g: 's', l: 'Before and after video', d: 'A short video from job photos', w: 'reel tiktok clip slideshow', sec: 'reels' },
  youtube: { g: 's', l: 'YouTube', d: 'Our newest videos', w: 'video channel', sec: 'youtube' },
  library: { g: 's', l: 'Ready-made ads and posts', d: 'Texts and pictures to copy, with a posting plan', w: 'ad library copy sample', sec: 'library' },
  autopilot: { g: 's', l: 'Automatic drafts', d: 'What the CRM drafts by itself each week for approval', w: 'autopilot robot auto', sec: 'autopilot' },
  gleads: { g: 'l', l: 'Google leads', d: 'Good lead or not a good lead, then rate it in Google', w: 'lsa local services qualify rate dispute calls phone', i: 'call', p: 'gleads' },
  myleads: { g: 'l', l: 'My leads', d: 'Every lead from posts, ads and the website, and what became of it', w: 'results won customers', i: 'chart', sec: 'myleads' },
  website: { g: 'l', l: 'Website leads', d: 'Leads from the website form and the form itself', w: 'contact form embed', sec: 'website' },
  reviews: { g: 'l', l: 'Answer reviews', d: 'New Google reviews with a reply ready to send', w: 'stars reply google rating', i: 'star', p: 'reviews' },
  revfull: { g: 'l', l: 'Reviews and requests', d: 'Ask for reviews and see all of them', w: 'pipeline ask', sec: 'reviews' },
  revtrack: { g: 'l', l: 'Review tracker', d: 'Which finished jobs were asked and who answered', w: 'per pm count', sec: 'revtrack' },
  refprog: { g: 'l', l: 'Referral program', d: 'Referral credit, gift codes and ready-made referral ads', w: 'friend reward gift', sec: 'refprog' },
  partners: { g: 'l', l: 'Referral partners', d: 'Realtors, insurance agents and property managers', w: 'realtor agent', sec: 'partners' },
  outreach: { g: 'l', l: 'HOA and property managers', d: 'Target list and introduction e-mails', w: 'community outreach', sec: 'outreach' },
  warrcheck: { g: 'l', l: 'Warranty check-ups', d: 'Customers to check in with', w: '', sec: 'warrcheck' },
  adshub: { g: 'a', l: 'Ads', d: 'Google and Facebook ads: results and changes', w: 'adwords spend campaign', sec: 'adshub' },
  adsrest: { g: 'a', l: 'Restoration ads', d: 'Water, fire and storm ads', w: 'water fire keywords', sec: 'adsrest' },
  ads: { g: 'a', l: 'Ad studio', d: 'Make an ad from our library', w: 'adwords generator', sec: 'ads' },
  tlinks: { g: 'a', l: 'QR codes and tracked links', d: 'A code or short link for a flyer, sign or truck, with its count', w: 'scan qr number', sec: 'links' },
  flyers: { g: 'a', l: 'Neighborhood flyers', d: 'A flyer or door hanger with a code', w: 'print hanger', sec: 'flyers' },
  neighbors: { g: 'a', l: 'Neighbors of a job', d: 'Door hangers and postcards around a finished job', w: 'postcard eddm canvass', sec: 'neighbors' },
  storm: { g: 'a', l: 'Storm response', d: 'Hail reports and what to send after a storm', w: 'hail wind weather', sec: 'storm' },
  printpack: { g: 'a', l: 'Print pack', d: 'Brochures, flyers and cards to print', w: 'brochure card printer', sec: 'printpack' },
  brand: { g: 'a', l: 'Logos and brand kit', d: 'Logos, colors, yard sign and truck sizes', w: 'logo color font sign', sec: 'brand' },
  coupons: { g: 'a', l: 'Coupons and sponsorships', d: 'Money-off codes for teams, trucks and shirts', w: 'discount sponsor', sec: 'coupons' },
  giveaway: { g: 'a', l: 'Monthly giveaway', d: 'This month\u2019s prize and who joined', w: 'contest winner free', sec: 'giveaway' },
  events: { g: 'a', l: 'Events and community', d: 'Checklists, photos and posts for an event', w: 'trunk treat booth show', sec: 'events' },
  events2: { g: 'a', l: 'Free roof check events', d: 'Pick a day and area, get the sign-up page and flyer', w: 'inspection booth neighborhood', sec: 'events2' },
  campaigns: { g: 'w', l: 'E-mail campaigns', d: 'Write an e-mail to customers, sent after approval', w: 'mail email send', sec: 'campaigns' },
  newsletter: { g: 'w', l: 'Newsletter and charity', d: 'This month\u2019s newsletter and the charity', w: 'mail news', sec: 'newsletter' },
  web: { g: 'w', l: 'Website editor', d: 'Change words and photos on our website', w: 'edit page site text', act: 'web' },
  webpages: { g: 'w', l: 'City pages and guides', d: 'Town pages, website tags and free guides', w: 'pixel tag seo', sec: 'webpages' },
  google: { g: 'w', l: 'Google checklist', d: 'Business Profile steps, review link and codes', w: 'maps profile seo', sec: 'google' },
  rankings: { g: 'w', l: 'Google rankings', d: 'Where our website shows on Google', w: 'seo search position', sec: 'rankings' },
  listings: { g: 'w', l: 'Listings', d: 'Our name, address and phone on 40 sites', w: 'yelp bing apple angi bbb', sec: 'listings' },
  links: { g: 'w', l: 'Quick links', d: 'Google, Facebook, Ads and the other sites, one tap', w: 'adwords meta login sign in tiktok analytics', i: 'link', p: 'links' },
  connect: { g: 'w', l: 'Connected accounts', d: 'Which accounts post by themselves after approval', w: 'connect facebook token login', sec: 'connect' },
  logins: { g: 'w', l: 'All sign-in pages', d: 'The long list of marketing sign-in pages', w: 'logins', sec: 'logins' },
  mytodo: { g: 'm', l: 'My to-dos', d: 'What is on my list today', w: 'tasks check list', i: 'check', sec: 'mytodo' },
  mmappr: { g: 'm', l: 'Approvals', d: 'Marketing waiting for an OK', w: 'approve pending', sec: 'mmappr' },
  approvals: { g: 'm', l: 'Approvals', d: 'Marketing waiting for an OK', w: 'approve pending', sec: 'approvals' },
  experiments: { g: 'm', l: 'Ideas and tests', d: 'Try an idea, see if it works, ask for a CRM feature', w: 'request feature experiment', sec: 'experiments' },
  ideas: { g: 'm', l: 'Ideas board', d: 'Marketing plays to start with one tap', w: 'inspiration play', sec: 'ideas' },
  coach: { g: 'm', l: 'Marketing coach', d: 'What to do this week', w: 'help advice', sec: 'coach' },
  decks: { g: 'm', l: 'Presentations', d: 'Slides for BNI, lunch and learns and new people', w: 'slides talk bni', sec: 'decks' },
  socreport: { g: 'm', l: 'Post results', d: 'What the posts brought', w: 'report likes reach numbers', sec: 'socreport' },
  mfreport: { g: 'm', l: 'Monthly report', d: 'The month in one page', w: 'owner report numbers', sec: 'mfreport' },
  dashboard: { g: 'm', l: 'Marketing numbers', d: 'Leads by source and what they cost', w: 'dashboard report cost', sec: 'dashboard' },
  agency: { g: 'm', l: 'Agency portal', d: 'What the marketing agency sees', w: 'partner company', sec: 'agency' },
  mktsettings: { g: 'm', l: 'Focus and approval steps', d: 'What we push first and who approves', w: 'settings stage', sec: 'mktsettings' },
  mkmeet: { g: 'm', l: 'Marketing meetings', d: 'The next one, its notes, and every day of the year', w: 'meeting 1st 15th schedule calendar notes', act: 'meet' },   /* patch MKTMEET */
  overview: { g: 'm', l: 'Marketing overview', d: 'The start page of the computer: message an admin, phone call lead, writing tools', w: 'home message admin call lead chat audience ad copy ai write tools', sec: 'home' },
  customers: { g: 'm', l: 'Customers', d: 'Names and how to reach them', w: 'phone email people', view: 'customers' },
  systems: { g: 'm', l: 'GrayCo systems', d: 'Every other GrayCo page and tool', w: 'apps launcher', view: 'systems' },
  field: { g: 'm', l: 'Messages and GrayCo app', d: 'Messages, time off, call in sick, running late, my schedule, time clock', w: 'clock hours chat text talk team certification certificates approvals availability vacation day off pto help how do i', act: 'field' }
};
function secs(){ var x = X(); return x ? arr(x.SECS).map(function(y){ return y.id; }) : []; }
/* a feature is his when its page is there for him today; a page another part adds later shows up by itself */
function has(k){
  var f = F[k], x = X(), w = who(); if (!f) return false;
  if (w === 'mm' && /^(dashboard|mfreport|approvals|warrcheck)$/.test(k)) return false;   /* the numbers pages and the warranty list (customers) stay with the admins, as before */
  if (k === 'subphotos') return !!x && w === 'pos';
  if (f.act === 'web') return !!W._gcWebEdit && w !== 'pos'; if (f.act === 'field') return him(); if (f.act === 'meet') return !!nextMeet();
  if (f.view) return w === 'mm';
  if (k === 'approvals' && secs().indexOf('mmappr') >= 0) return false;
  if (f.p) return true;
  if (f.sec === 'home') return !!x;
  return !!x && (secs().indexOf(f.sec) >= 0 || w === 'mm' && !!(x.VIEWS && x.VIEWS[f.sec]) && arr(W._gcMMTabs).some(function(t){ return t.sec === f.sec || arr(t.also).indexOf(f.sec) >= 0; })) && (   /* the menu of the computer has it: his, also while the page list is still filling */ x.full() || arr(x.PM_SECS).indexOf(f.sec) >= 0);
}
var new0 = {};
function extra(){ var known = {}, x = X(); Object.keys(F).forEach(function(k){ if (F[k].sec) known[F[k].sec] = 1; });
  arr(x && x.SECS).forEach(function(y){ if (known[y.id] || F['s_' + y.id]) return; new0[y.id] = new0[y.id] || Date.now(); if (who() === 'mm' && Date.now() - new0[y.id] < 5000) return;   /* a page his list drops again a moment later is not his */ F['s_' + y.id] = { g: 'm', l: y.l, d: y.d, w: '', sec: y.id }; }); }
function feats(){ extra(); return Object.keys(F).filter(has); }

/* ── small drawings (one line weight) ── */
var IC = { cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>', pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/>', pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  pics: '<rect x="3" y="6" width="14" height="13" rx="2"/><path d="M7 3h12a2 2 0 012 2v11"/><path d="M3 16l4-4 3 3 2-2 5 5"/>', call: '<path d="M5 4h4l2 5-2.5 1.6a11 11 0 005 5L15 13l5 2v4a1.6 1.6 0 01-1.8 1.6A16 16 0 013.4 5.8 1.6 1.6 0 015 4z"/>', link: '<path d="M10 14a4 4 0 005.7 0l3.2-3.2a4 4 0 00-5.7-5.7L12 6.3"/><path d="M14 10a4 4 0 00-5.7 0l-3.2 3.2a4 4 0 005.7 5.7l1.2-1.2"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', msg: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>', star: '<path d="M12 4l2.5 5.2 5.7.8-4.1 4 1 5.6L12 17l-5.1 2.6 1-5.6-4.1-4 5.7-.8z"/>', chart: '<path d="M4 20h16"/><path d="M7 16v-4M12 16V7M17 16v-7"/>', check: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>', dot: '<circle cx="12" cy="12" r="7"/>', lock: '<path d="M12 3v11M8 10l4 4 4-4"/><path d="M5 20h14"/>' };
function svg(i){ return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + (IC[i] || IC.dot) + '</svg>'; }

var css = D.createElement('style'); css.id = 'gc-mp-css';
css.textContent = [
'#gc-mp{position:fixed;inset:0;z-index:100050;display:flex;flex-direction:column;background:#f6f8fa;color:#0f172a;font:400 17px/1.4 Inter,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;-webkit-text-size-adjust:100%;overscroll-behavior:none}',
'#gc-mp *{box-sizing:border-box}#gc-mp button,#gc-mp a,#gc-mp label.t{-webkit-tap-highlight-color:transparent;touch-action:manipulation}',
'#gc-mp .hd{flex:none;display:flex;align-items:center;gap:6px;min-height:56px;padding:calc(4px + env(safe-area-inset-top,0px)) 12px 4px;background:#fff;border-bottom:1px solid #e2e8f0}',
'#gc-mp .hd h1{flex:1;min-width:0;margin:0;font-size:20px;line-height:1.2;font-weight:800;letter-spacing:-.01em;color:#0f172a;overflow-wrap:anywhere}#gc-mp .hd .sm{font-size:16px;font-weight:600;color:#475569}',
'#gc-mp .bk{flex:none;display:flex;align-items:center;gap:4px;min-height:48px;min-width:76px;padding:0 10px 0 2px;border:0;background:none;color:#15803d;font:700 17px Inter,Arial,sans-serif;cursor:pointer}#gc-mp .bk b{font-size:28px;line-height:1;font-weight:500;margin-top:-3px}',
'#gc-mp .hd .r{flex:none;min-height:48px;padding:0 12px;border:0;background:none;color:#15803d;font:700 17px Inter,Arial,sans-serif;cursor:pointer}',
'#gc-mp .bd{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:14px 14px 22px}',
'#gc-mp .ft{flex:none;display:flex;background:#fff;border-top:1px solid #e2e8f0;padding:0 2px env(safe-area-inset-bottom,0px)}#gc-mp .ft button{flex:1 1 0;min-width:0;min-height:60px;padding:6px 0 7px;border:0;background:none;color:#475569;font:600 16px/1.1 Inter,Arial,sans-serif;letter-spacing:-.02em;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;position:relative}',
'#gc-mp .ft svg{width:26px;height:26px}#gc-mp .ft button[aria-current=page]{color:#15803d;font-weight:800}',
'#gc-mp .n{position:absolute;min-width:24px;height:24px;padding:0 7px;border-radius:12px;background:#b91c1c;color:#fff;font:800 15px/24px Inter,Arial,sans-serif;text-align:center}#gc-mp .ft .n{top:3px;left:calc(50% + 6px)}',
'#gc-mp .g6{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}#gc-mp .t6{position:relative;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;gap:10px;min-height:112px;padding:14px;border:1px solid #dbe3ea;border-radius:18px;background:#fff;color:#0f172a;font:750 18px/1.2 Inter,Arial,sans-serif;text-align:left;cursor:pointer;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overflow-wrap:break-word}',
'#gc-mp .t6 svg{width:34px;height:34px;color:#15803d}#gc-mp .t6.a{background:#15803d;border-color:#15803d;color:#fff}#gc-mp .t6.a svg{color:#fff}#gc-mp .t6 .n{top:12px;right:12px}#gc-mp .t6:active,#gc-mp .row:active{background:#ecfdf3}#gc-mp .t6.a:active{background:#166534}',
'#gc-mp .now{display:flex;align-items:center;gap:10px;margin:0 0 14px;min-height:92px;padding:10px 12px 10px 14px;border-radius:16px;background:#fff7e6;border:1px solid #f3d9a4;font-size:17px;line-height:1.3}#gc-mp .now span{flex:1;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}#gc-mp .now.ok{background:none;border-color:transparent;padding:4px 2px;color:#475569}',
'#gc-mp .b{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:54px;padding:8px 14px;border:1px solid #cbd5e1;border-radius:14px;background:#fff;color:#0f172a;font:700 17px/1.2 Inter,Arial,sans-serif;text-align:center;text-decoration:none;cursor:pointer;overflow-wrap:anywhere}#gc-mp .b svg{width:24px;height:24px;flex:none}',
'#gc-mp .b.p{background:#15803d;border-color:#15803d;color:#fff}#gc-mp .b.s{width:auto;min-height:48px;flex:none}#gc-mp .b.l{border-color:transparent;background:none;color:#15803d}#gc-mp .b:disabled{opacity:.55}',
'#gc-mp .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#gc-mp .col{display:flex;flex-direction:column;gap:10px}',
'#gc-mp .c{background:#fff;border:1px solid #dbe3ea;border-radius:16px;padding:14px;margin:0 0 12px}#gc-mp .c h3,#gc-mp h2{margin:0 0 4px;font-size:18px;line-height:1.25;font-weight:800;color:#0f172a;overflow-wrap:anywhere}#gc-mp h2{margin:18px 2px 8px}#gc-mp h2:first-child{margin-top:2px}',
'#gc-mp .m{color:#475569;font-size:16px;line-height:1.35;overflow-wrap:anywhere}#gc-mp .m+.m{margin-top:2px}#gc-mp .due{display:inline-block;margin:0 0 6px;padding:3px 10px;border-radius:10px;background:#fef3c7;color:#7c2d12;font-weight:700;font-size:16px}#gc-mp .due.r{background:#fee2e2;color:#991b1b}#gc-mp .due.g{background:#dcfce7;color:#14532d}#gc-mp .due.n0{background:#e8eef3;color:#334155}',
'#gc-mp .list{background:#fff;border:1px solid #dbe3ea;border-radius:16px;overflow:hidden;margin:0 0 12px}#gc-mp .row{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:10px 12px 10px 14px;border:0;border-radius:0!important;border-top:1px solid #e8edf2;background:#fff;color:#0f172a;font:400 16px/1.3 Inter,Arial,sans-serif;text-align:left;text-decoration:none;cursor:pointer}#gc-mp .row:first-child{border-top:0}',
'#gc-mp .row .x{flex:1;min-width:0;overflow-wrap:anywhere}#gc-mp .row b{display:block;font-size:17px;font-weight:700}#gc-mp .row .m{font-size:16px}#gc-mp .row svg{width:26px;height:26px;color:#15803d;flex:none}#gc-mp .row img.th{width:58px;height:58px;border-radius:12px;object-fit:cover;background:#e2e8f0;flex:none}#gc-mp .ch{color:#94a3b8;font-size:26px;line-height:1;flex:none}',
'#gc-mp input.i,#gc-mp textarea.i,#gc-mp select.i{display:block;width:100%;min-height:52px;padding:10px 14px;border:1px solid #cbd5e1;border-radius:14px;background:#fff;color:#0f172a;font:400 17px/1.4 Inter,Arial,sans-serif;-webkit-appearance:none;appearance:none}#gc-mp textarea.i{min-height:168px;resize:vertical}#gc-mp .fl{display:block;margin:14px 2px 6px;font-weight:700;font-size:17px}',
'#gc-mp .lks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 12px}#gc-mp .lks>.row{border:1px solid #dbe3ea;border-radius:16px!important;min-height:66px;padding:8px 8px 8px 12px;gap:4px}#gc-mp .lks .m:empty{display:none}#gc-mp .lks .ch{font-size:20px}#gc-mp .lks>.c{grid-column:1/-1;margin:0}',
'#gc-mp .hide{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}#gc-mp .pic{display:block;width:100%;max-height:46vh;object-fit:cover;border-radius:16px;background:#e2e8f0}',
'#gc-mp .tg{min-height:48px;padding:0 14px;border-radius:24px;border:1px solid #cbd5e1;background:#fff;color:#334155;font:700 16px Inter,Arial,sans-serif;cursor:pointer}#gc-mp .tg[aria-pressed=true]{background:#dcfce7;border-color:#15803d;color:#14532d}#gc-mp .wrap{display:flex;flex-wrap:wrap;gap:8px}',
'#gc-mp .w{padding:10px 14px;border-radius:14px;background:#fff7e6;border:1px solid #f3d9a4;color:#5b3a06;font-size:16px;margin:0 0 12px}#gc-mp .w.r{background:#fef2f2;border-color:#fecaca;color:#7f1d1d}#gc-mp .w.g{background:#ecfdf3;border-color:#bbf7d0;color:#14532d}',
'#gc-mp .net{flex:none;padding:8px 14px;background:#fff7e6;color:#5b3a06;font-size:16px;border-bottom:1px solid #f3d9a4}',
'#gc-mp :focus-visible{outline:3px solid #86efac;outline-offset:2px}',
/* a Marketing page as it is, inside the phone app: my bar replaces its head */
'#gc-mp .host{margin:-14px -14px -22px}#gc-mp .host .gmt-head,#gc-mp .host .gmt-gold{display:none!important}#gc-mp .host .gmt{min-height:0;font-size:16px}#gc-mp .host .gmt-btn{min-height:48px;font-size:16px}#gc-mp .host input:not([type=checkbox]):not([type=radio]),#gc-mp .host select,#gc-mp .host textarea{font-size:16px;min-height:48px;max-width:100%}#gc-mp .host table{display:block;max-width:100%;overflow-x:auto}#gc-mp .host .gmt-muted{font-size:16px}',
/* a CRM page of his (Customers, GrayCo systems) between my two bars */
'#gc-mp [data-mm-noph] .lb-b{min-height:48px;font-size:16px}html.gc-mp-on #gc-ls2-play,html.gc-mp-un #gc-ls2-play{bottom:calc(74px + env(safe-area-inset-bottom,0px))!important}#gc-mp.un{background:none;pointer-events:none}#gc-mp.un .hd,#gc-mp.un .ft{pointer-events:auto}#gc-mp.un .bd{visibility:hidden}html.gc-mp-un #root{padding-top:56px!important;padding-bottom:70px!important}',
'html.gc-mp-on:not(.gc-mp-un) #root,html.gc-mp-on #gc-fh-tabs,html.gc-mp-on #_gcJobPick,html.gc-mp-on #_gcAppTabs,html.gc-mp-on #_gcAppHead,html.gc-mp-on #_gcDeskBtn,html.gc-mp-on #gc-hub-btn,html.gc-mp-on #gc-mobile-bottom-nav,html.gc-mp-on #_gcApprovalsBtn,html.gc-mp-on #_gcJobMsgFab,html.gc-mp-on #_gcAlertsBtn,html.gc-mp-on #_gcPmBell,html.gc-mp-on #_gcQAFab,html.gc-mp-on #_voiceBtn,html.gc-mp-on #_gcHelpBtn,html.gc-mp-on #_gcFieldHubBtn,html.gc-mp-on #_gcNavBk,html.gc-mp-on #gc-br-settings,html.gc-mp-on #_fmToggle{display:none!important}',
'html.gc-mp-on #gcuOv{z-index:100060!important}',
'html.gc-mp-on .gmt-toast{z-index:2147483100!important;bottom:calc(84px + env(safe-area-inset-bottom,0px))!important;font-size:16px!important;pointer-events:none;background:#14532d!important;max-width:86vw!important;width:max-content}',
'#gc-mp .host code{overflow-wrap:anywhere;word-break:break-word}#gc-mp .host .gmt-card{min-width:0;max-width:100%}#gc-mp .host textarea,#gc-mp .host input[type=file]{max-width:100%;min-width:0;box-sizing:border-box}',
'#gc-mp .host .gmt-btn.o{color:#0f172a}#gc-mp .host .mka-b>.gmt-btn{font-size:16px!important;padding:0 2px!important;letter-spacing:-.02em;min-height:50px!important;height:auto!important}#gc-mp .host [data-gmt-sec=mmactive] [style*="font-size:1"],#gc-mp .host [data-gmt-sec=mmphotos] [style*="font-size:1"]{font-size:16px!important}#gc-mp .host [data-gmt-sec=mmactive],#gc-mp .host [data-gmt-sec=mmphotos]{color:#0f172a}#gc-mp .host [data-gmt-sec=mmactive] .gmt-card>.gmt-row:first-child>h2,#gc-mp .host [data-gmt-sec=mmphotos] .gmt-card:not([data-mka-big])>.gmt-row:first-child>h2{display:none}',
'@media (max-width:350px){#gc-mp .bd{padding:12px 10px 18px}#gc-mp .g6{gap:9px}#gc-mp .t6{font-size:17px;padding:12px;min-height:100px}#gc-mp .ft button{letter-spacing:-.035em}#gc-mp .host{margin:-12px -10px -18px}}',
'@media (max-height:620px){#gc-mp .t6{min-height:92px}#gc-mp .t6 svg{width:28px;height:28px}}'
].join('\n');
(D.head || D.documentElement).appendChild(css);

/* ── the frame ── */
var R = [{ p: 'home' }], el = null, P = {}, dismissed = false, unView = '';
function top(){ return R[R.length - 1]; }
var TABS = [['home', 'Home', 'home'], ['photos', 'Photos', 'pics'], ['posts', 'Posts', 'msg'], ['gleads', 'Leads', 'call'], ['more', 'More', 'more']];
function tabOf(){ var t = R[1] && R[1].p; return TABS.some(function(x){ return x[0] === t; }) ? t : R.length === 1 ? 'home' : ''; }
function open(sec){
  if (!on()) return null;
  if (!el || !el.isConnected) {
    settle(); el = D.createElement('div'); el.id = 'gc-mp'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('data-gcnav-ignore', '1'); el.setAttribute('data-gc-pu-own', '1'); el.setAttribute('data-gc-sa', '0');   /* its own ‹ Back, its own bars */
    el.innerHTML = '<div class="hd"></div><div class="net" hidden></div><div class="bd" tabindex="-1"></div><div class="ft" role="navigation" aria-label="Marketing"></div>';
    el.addEventListener('click', function(ev){ if (ev.isTrusted && Date.now() < calm) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true); el.addEventListener('pointerdown', function(){ dn = Date.now(); }, true); ['pointerup', 'pointercancel'].forEach(function(n){ el.addEventListener(n, function(){ dn = 0; }, true); });
    el.addEventListener('click', click); el.addEventListener('change', change); el.addEventListener('input', input); hold(el);
    D.body.appendChild(el); D.documentElement.classList.add('gc-mp-on'); R = [{ p: 'home' }]; pushHist();
  }
  if (sec && sec !== 'home') { var k = Object.keys(F).filter(function(x){ return F[x].sec === sec; })[0]; extra(); k = k || (F['s_' + sec] ? 's_' + sec : ''); if (k && has(k)) return go(k, true); }
  draw(); run(); refresh(); return el;
}
function close(){ if (!el) return; commitAll(); leaveHost(); el.remove(); el = null; dismissed = true; D.documentElement.classList.remove('gc-mp-on', 'gc-mp-un'); R = [{ p: 'home' }];
  try { if (admin() && W.localStorage.getItem('grayco_view') === 'marketing' && W._setView) W._setView('dashboard'); } catch (e) {} }
/* drawn through Element.prototype's own setter: the typing guard of the big forms must not freeze these pages (what he types is kept in r and d) */
var IH = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
function put(n, h){ if (IH && IH.set) IH.set.call(n, h); else n.innerHTML = h; }
/* a second quick tap, or a tap in the moment the page changes by itself, never presses what has just moved there */
var calm = 0, dn = 0;
function still(ms){ calm = Math.max(calm, Date.now() + ms); }
function sig(bd){ return [].map.call(bd.querySelectorAll('[data-m],[data-job],[data-link]'), function(e){ return e.getAttribute('data-m') + e.getAttribute('data-k') + (e.getAttribute('data-job') || e.getAttribute('data-link') || ''); }).join(); }
function draw(keep){
  if (!el) return; if (!keep) still(280); var r = top(), p = P[r.p] || P.home, bd = el.querySelector('.bd'), hd = el.querySelector('.hd'), sy = bd.scrollTop;
  if (r.p !== 'host') leaveHost();
  var un = r.p === 'view'; el.classList.toggle('un', un); D.documentElement.classList.toggle('gc-mp-un', un);
  hd.innerHTML = r.p === 'home' ? '<h1>GrayCo <span class="sm">Marketing</span></h1>' + (who() === 'admin' ? '<button class="r" data-m="close">Close</button>' : '') :
    '<button class="bk" data-m="back" aria-label="Back"><b>‹</b>Back</button><h1>' + esc(title(r)) + '</h1>' + (p.right ? p.right(r) : '');
  el.querySelector('.net').hidden = online(); el.querySelector('.net').textContent = online() ? '' : 'No signal. What you make is kept on this phone.';
  if (r.p === 'host') { if (hostR !== r || !bd.querySelector('.host')) { leaveHost(); mountHost(r); } } else { var f = D.activeElement, fk = f && bd.contains(f) && f.id, a = fk ? f.selectionStart : 0; try { put(bd, p.draw(r) || ''); } catch (e) { warn(e); put(bd, '<div class="w r">This page did not open. Go back and try again.</div>'); } var nf = fk && D.getElementById(fk); if (nf) { nf.focus(); try { nf.setSelectionRange(a, a); } catch (e) {} } if (p.after) p.after(r, bd); pics(bd); }
  bd.scrollTop = keep ? sy : r.y || 0;
  bar();
}
function bar(){ if (!el) return; var t = tabOf(), n = { gleads: openLeads().length, posts: posts().back.length };
  el.querySelector('.ft').innerHTML = TABS.map(function(x){ return '<button data-m="tab" data-k="' + x[0] + '"' + (t === x[0] ? ' aria-current="page"' : '') + '>' + svg(x[2]) + x[1] + (n[x[0]] ? '<span class="n" aria-label="' + n[x[0]] + ' waiting">' + n[x[0]] + '</span>' : '') + '</button>'; }).join(''); }
function redraw(p){ if (el && Date.now() - dn < 1200) { later(function(){ redraw(p); }, 200); return; }   /* his finger is down: after it */
  var bd = el && top().p !== 'host' && el.querySelector('.bd'), was = bd ? sig(bd) : ''; redraw1(p); if (bd && el && sig(bd) !== was) still(420); }
function redraw1(p){ if (el && (!p || top().p === p) && top().p !== 'host') { var a = D.activeElement; if (a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.id) return; draw(true); } else if (el) bar(); }
function title(r){ return r.p === 'host' ? secTitle(r) : r.t || (P[r.p] && P[r.p].t) || ''; }
function to(r){ if (!el) return; top().y = el.querySelector('.bd').scrollTop; leaving(top()); R.push(r); if (R.length > 30) R.splice(1, 1); draw(); el.querySelector('.bd').focus({ preventScroll: true }); }
function leaving(r){ if (r.p === 'gleads') { commitAll(); L.stay = {}; } }
/* open a feature (counted: it is his tap) */
function go(k, quiet){
  var f = F[k]; if (!f) return el; if (!quiet) count(k); else { me().seen[k] = 1; }
  if (f.act === 'web') { try { W._gcWebEdit.open(); } catch (e) { warn(e); } return el; }
  if (f.act === 'meet') { var nm = nextMeet(); if (nm) try { W._gcMktMeet.open(nm.id); } catch (e) { warn(e); } return el; }
  if (f.act === 'field') { close(); try { if (W._gcJobPicker) W._gcJobPicker(); } catch (e) {} return null; }
  if (f.view) { to({ p: 'view', t: f.l, k: k }); unView = f.view; try { if (W._setView) W._setView(f.view); } catch (e) {} return el; }
  if (f.p && !(k === 'photos' || k === 'jobs')) { to({ p: f.p, k: k }); return el; }
  var x = X(); if ((k === 'photos' || k === 'jobs') && !(him() && x && x.VIEWS && x.VIEWS[f.sec])) { if (k === 'photos' && who() === 'admin') { try { W._gcPhotos.open(); return el; } catch (e) {} } to({ p: 'jobs', k: k, t: f.l }); return el; }
  to({ p: 'host', sec: f.sec, k: k }); return el;
}
function back(){
  if (!el) return false; var r = top();
  if (r.p === 'host') { var x = X(), h = el.querySelector('.host');
    var inner = h && (h.querySelector('[data-mka-big] [data-a="mka-big"][data-id=""]') || !r.ph && h.querySelector('[data-a="mka-ph"][data-id=""]')); if (inner) { inner.click(); return true; }
    if (x && x.UI.form && !r.form) { x.UI.form = null; x.UI.editing = false; x.draw(); return true; } }
  if (R.length < 2) return false;
  if (P[r.p] && P[r.p].back && P[r.p].back(r)) { draw(); return true; }
  leaving(r); R.pop(); if (r.p === 'view') { unView = ''; try { if (W._setView && isMM()) W._setView('marketing'); } catch (e) {} } if (r.p === 'host') leaveHost(true); draw(); return true;
}

/* ── the phone's own Back: one step, never out of the app from inside it ── */
function covered(){ var e = D.elementFromPoint(W.innerWidth / 2, W.innerHeight / 2); return !!(e && el && !el.contains(e) && !el.classList.contains('un')); }
function pushHist(){ try { if (!(history.state && history.state.gcMp)) history.pushState(Object.assign({}, history.state || {}, { gcNav: 1, gcMp: 1 }), '', location.href); } catch (e) {} }
W.addEventListener('popstate', function(ev){ if (!el || !el.isConnected || covered()) return; ev.stopImmediatePropagation(); if (!back() && who() === 'admin') { close(); return; } pushHist(); }, true);
D.addEventListener('pointerdown', function(){ if (el && el.isConnected) later(pushHist, 0); }, true);

/* ── a Marketing page inside the app ── */
var mount0 = null, host = null, hostR = null;
function secTitle(r){ var x = X(), sec = x && host ? x.UI.sec : r.sec, k = Object.keys(F).filter(function(y){ return F[y].sec === sec; })[0]; if (r.k && F[r.k] && F[r.k].sec === sec) k = r.k; return k ? F[k].l : (arr(x && x.SECS).filter(function(y){ return y.id === sec; })[0] || {}).l || 'Marketing'; }
function mountHost(r){
  var x = X(), bd = el.querySelector('.bd'); if (!x || !mount0) { put(bd, '<div class="m">Opening…</div>'); later(function(){ if (el && top() === r) draw(); }, 400); return; }
  put(bd, '<div class="host"></div>'); host = bd.firstChild; hostR = r; x.UI.sec = r.sec; x.UI.form = r.form || null; x.UI.editing = !!r.form; x.UI.overlay = false; x.UI.root = null;
  mount0(host); try { var st = W._gcMM && W._gcMM._ST; if (st && r.sec === 'mytodo') st.tasks = null; if (st && r.sec === 'mmappr') st.appr = null; } catch (e) {}
  x.go(r.sec, r.form || null); follow();
  if (r.k === 'photos') ['mka-big', 'mka-ph'].forEach(function(a){ var b = host && host.querySelector('[data-a="' + a + '"][data-id=""]'); if (b) b.click(); });   /* All photos is all photos, not the one job he looked at before */
  home0();
}
function leaveHost(){ hostR = null; if (!host) return; host = null; var x = X(), m = D.getElementById('gc-mk-mount'); if (el) { var h = el.querySelector('.host'); if (h) h.remove(); } if (x) { x.UI.form = null; x.UI.editing = false; x.UI.root = null; if (m && m.isConnected && !el) mount0(m); } }
/* he taps from one Marketing page to another inside it: that is a step, so Back returns to the page before */
var fT = 0;
function follow(){ var x = X(), r = top(); if (!el || !host || !x || r.p !== 'host') return; var sec = x.UI.sec;
  if (sec !== r.sec) { if (sec === 'home' && r.sec !== 'home' && R.length > 1) { x.UI.sec = r.sec; back(); return; } r.y = 0; R.push({ p: 'host', sec: sec, k: '', ph: r.sec === 'mmactive' }); hostR = top(); el.querySelector('.bd').scrollTop = 0; var k = Object.keys(F).filter(function(y){ return F[y].sec === sec; })[0]; if (k) me().seen[k] = 1; }
  var h1 = el.querySelector('.hd h1'), t = title(top()); if (h1 && h1.textContent !== t) h1.textContent = t; bar(); }
function wrap(){
  if (mount0 || !W._gcMkMount) return; mount0 = W._gcMkMount;
  W._gcMkMount = W._gcMktMount = function(m){ if (el && el.isConnected) return; if (on() && !dismissed && who() === 'admin' && !D.getElementById('gc-auth-gate')) later(function(){ if (W.localStorage.getItem('grayco_view') === 'marketing' && !dismissed) open(); }, 0); return mount0.apply(this, arguments); };
  var o0 = W._gcOpenMarketing, op = function(sec){ if (on()) { dismissed = false; return open(sec); } return o0.apply(this, arguments); };
  if (o0) W._gcOpenMarketing = op; if (W._gcMkt && W._gcMkt.open) W._gcMkt.open = op;
}
/* only his own tap moves the page: the app sets its last tab again by itself now and then, and that must not */
var tapEl = null, tapAt = 0; D.addEventListener('click', function(ev){ tapAt = Date.now(); tapEl = { h: host && host.contains(ev.target) ? host : null, i: !!(el && el.contains(ev.target)) }; }, true);
function home0(){ try { if (el && isMM() && !unView && /^mmt_/.test(W.localStorage.getItem('grayco_view') || '')) W.localStorage.setItem('grayco_view', 'marketing'); } catch (e) {} }   /* so the same button works the second time too */
/* the app draws his tab again on every change: while the phone app is open those calls do not move its page */
function wrapTabs(){
  var t = W._gcMMTabView; if (t && !t.__mp) { W._gcMMTabView = function(){ if (el && el.isConnected) return; return t.apply(this, arguments); }; W._gcMMTabView.__mp = 1; }
  var v = W._setView; if (v && !v.__mp) { W._setView = function(x){ if (el && el.isConnected && x !== unView) { var m = /^mmt_/.test(x) && arr(W._gcMMTabs).filter(function(y){ return y.id === x; })[0]; if (m) { var k = X(), tp = tapEl; if (tp && Date.now() - tapAt < 3000 && (host ? tp.h === host : !tp.i)) { if (host && k) { k.go(m.sec); later(follow, 0); } else open(m.sec); } later(home0, 0); return; } } if (!el && on() && dismissed && !D.getElementById('gc-auth-gate') && (x === 'marketing' || /^mmt_/.test(x))) { dismissed = false; var g = arr(W._gcMMTabs).filter(function(y){ return y.id === x; })[0]; open(g ? g.sec : ''); return; } return v.apply(this, arguments); }; Object.keys(v).forEach(function(k){ try { W._setView[k] = v[k]; } catch (e) {} }); W._setView.__mp = 1; }
}

/* ── kept on this phone until it is up: photos, posts, lead answers ── */
var Q = [], db = null, busy = false;
function idb(){ return new Promise(function(res){ if (db) return res(db); try { var q = W.indexedDB.open('gc_mktphone', 1); q.onupgradeneeded = function(){ q.result.createObjectStore('q', { keyPath: 'id' }); }; q.onsuccess = function(){ db = q.result; res(db); }; q.onerror = function(){ res(null); }; } catch (e) { res(null); } }); }
function qdo(mode, f){ return idb().then(function(d){ return d ? new Promise(function(res){ try { var t = d.transaction('q', mode), r = f(t.objectStore('q')); t.oncomplete = function(){ res(r && r.result !== undefined ? r.result : true); }; t.onerror = t.onabort = function(){ res(null); }; } catch (e) { res(null); } }) : null; }); }
function qload(){ return qdo('readonly', function(o){ return o.getAll(); }).then(function(l){ var have = {}; Q.forEach(function(x){ have[x.id] = 1; }); arr(l).forEach(function(x){ if (!have[x.id] && x.t !== 'dpic' && x.who === email()) Q.push(x); }); Q.sort(function(a, b){ return a.id < b.id ? -1 : 1; });
  Q.forEach(function(x){ if (x.t !== 'mark') return; var o = L.did[x.lead] || {}; L.did[x.lead] = x.v === 'rated' ? Object.assign({ v: x.was || '' }, o, { rated: 1 }) : Object.assign({}, o, { v: x.v, reason: x.reason || '' }); }); }); }   /* answers kept from the last start */
var qn = 0;
function qput(x){ x.id = x.id || Date.now().toString(36) + '_' + ('000' + (++qn)).slice(-4); x.who = email(); if (Q.indexOf(x) < 0) Q.push(x); return qdo('readwrite', function(o){ return o.put(x); }).then(function(ok){ x.kept = !!ok; return x; }); }
function qdel(x){ Q = Q.filter(function(y){ return y !== x; }); return qdo('readwrite', function(o){ return o.delete(x.id); }); }
function api(op, b){ return X().api('soc', Object.assign({ op: op }, b || {})); }
function texts(q, b){ return W.fetch('/.netlify/functions/texts?' + q, b ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b), keepalive: true } : { cache: 'no-store' }).then(function(r){ return r.json().then(function(j){ j.__status = r.status; return j; }, function(){ return { __status: r.status }; }); }, function(){ return { __status: 0 }; }); }
function dataUrl(b){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = rej; r.readAsDataURL(b); }); }
/* one thing up: true = done, false = later (no signal, the server is busy), text = it can not go like this */
function up(x){
  var net = function(j){ return !j || !j.__status || j.__status >= 500 || j.__status === 401 || j.__status === 429; };
  if (x.t === 'photo') return dataUrl(x.blob).then(function(d){ return api('mm_addphoto', { jobId: x.job, dataUrl: d }); }).then(function(j){ return j && j.ok ? true : net(j) ? false : s(j.error) || 'Not saved.'; });
  if (x.t === 'pic') return dataUrl(x.blob).then(function(d){ return X().storeDataUrl(d, 'post.jpg'); }).then(function(ref){ if (!ref) return online() ? 'The picture was not taken by the server. Choose it again.' : false; X().MK.put('posts', { id: x.post, photoRef: ref }); return true; }, function(){ return false; });
  if (x.t === 'send') { var p = X().MK.get('posts', x.post); if (!p || /^(waiting|approved|posted)$/.test(s(p.status))) return Promise.resolve(true); return Promise.resolve(X().sendForApproval('social_post', 'posts', x.post, x.again)).then(function(j){ return j && j.ok ? true : !j || !j.__status && !j.error ? false : net(j) && j.__status !== undefined ? false : s(j.error) || 'Not sent.'; }); }
  if (x.t === 'mark') return texts('lsamark=1', { leadId: x.lead, verdict: x.v, reason: x.reason || '', quiet: true }).then(function(j){ if (net(j)) return false; if (j.ok || j.already) { if (!j.ok) said(x.lead, j); else if (x.v !== 'rated') { L.did[x.lead] = Object.assign({}, L.did[x.lead], { up: 1 }); } return true; } return s(j.error) || 'Not saved.'; });
  return Promise.resolve(true);
}
function run(){
  if (busy || !X() || !email()) return Promise.resolve(); busy = true;
  return qload().then(function step(){
    var x = Q.filter(function(y){ return !y.err && !(y.hold > Date.now()) && !(y.t === 'send' && Q.some(function(z){ return z.t === 'pic' && z.post === y.post; })); })[0]; if (!x || !online()) return;   /* a post never goes without its picture */
    return up(x).then(function(r){ if (r === true) return qdel(x).then(function(){ if (x.t === 'photo') { seenPhoto(x.job); try { W._gcMktActive.fresh(); } catch (e) {} } redraw(); return step(); }); if (r === false) { if (online() && (x.tries = (x.tries || 0) + 1) < 4) later(run, 15000); return; } x.err = s(r).slice(0, 200); return qput(x).then(function(){ redraw(); return step(); }); });
  }).catch(warn).then(function(){ busy = false; redraw(); });
}
W.addEventListener('online', function(){ if (el) { draw(true); refresh(); } run(); }); W.addEventListener('offline', function(){ if (el && top().p !== 'host') draw(true); else if (el) { el.querySelector('.net').hidden = false; el.querySelector('.net').textContent = 'No signal. What you make is kept on this phone.'; } });
D.addEventListener('visibilitychange', function(){ if (D.hidden) commitAll(); else if (el) { run(); refresh(); } });
function kept(){ return Q.filter(function(x){ return x.t === 'photo' || x.t === 'send' || x.t === 'pic' && x.err; }); }
function small(f){ return new Promise(function(res, rej){ var u = URL.createObjectURL(f), im = new Image(); im.onload = function(){ var k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = D.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(function(b){ if (b) res(b); else rej(new Error('picture')); }, 'image/jpeg', .85); }; im.onerror = function(){ URL.revokeObjectURL(u); rej(new Error('picture')); }; im.src = u; }); }

/* ── what the pages show: asked when a page opens, kept for the next start ── */
var J = { list: null, at: 0, busy: 0 }, T = { list: null, at: 0 };
function jobsKey(){ return 'gc_mkt_cache:mpjobs:' + email(); }
function jobs(){
  if (who() === 'admin') { var x = X(), ph = {}; try { arr(W._gcPhotos && W._gcPhotos.records && W._gcPhotos.records()).forEach(function(r){ if (r && !r.deleted) ph[r.jobId] = (ph[r.jobId] || 0) + 1; }); } catch (e) {} return arr(x && x.projects()).map(function(p){ return { id: s(p.id), name: s(p.name || p.client), client: s(p.client), address: s(p.address || p.jobAddress), status: s(p.status), pct: +(p.percentComplete || p.pct) || 0, completedAt: s(p.completedAt || p.completionDate), n: ph[p.id] || 0 }; }); }
  if (!J.list) J.list = arr(jget(jobsKey(), [])); return J.list;
}
function loadJobs(){ if (!him() || J.busy || !X() || Date.now() - J.at < 60e3) return; J.busy = 1;
  api('mm_jobsfull', { slim: 1 }).then(function(j){ J.busy = 0; if (!j || !j.ok) { J.at = Date.now() - 45e3; J.no = !j || !j.__status ? '' : j.__status === 403 ? 'Job photos are not turned on for your sign-in yet. An admin turns them on: Admin, Team access, your name, Profile “Marketing Manager”.' : j.__status >= 400 ? 'The jobs did not come. Go back and open this page again in a minute.' : ''; if (J.no) redraw(); return; } J.no = ''; J.at = Date.now(); var ph = j.ph || {}, n = {}; arr(j.photos).forEach(function(p){ n[p.jobId] = (n[p.jobId] || 0) + 1; });
    J.list = arr(j.jobs).map(function(p){ return { id: p.id, name: s(p.name || p.client), client: s(p.client), address: s(p.address), status: s(p.status), pct: +p.pct || 0, completedAt: s(p.completedAt), n: ph[p.id] ? +ph[p.id][0] || 0 : n[p.id] || 0 }; }); jset(jobsKey(), J.list.slice(0, 600)); redraw(); }); }
function noJobs(){ return !online() ? 'The job list comes when there is signal.' : J.no ? esc(J.no) : him() && !J.at ? 'Getting the jobs…' : 'No active jobs right now.'; }
function seenPhoto(id){ arr(J.list).forEach(function(j){ if (j.id === id) j.n++; }); }
function active(j){ var t = low(j.status).replace(/[_-]/g, ' '); return !(j.completedAt && !/^active|in progress/.test(t)) && /^(active|in progress|started|approved|won|sold|scheduled|on hold)$/.test(t); }
function done(j){ return !active(j) && /complete|closed|done|finished|warranty|paid/.test(low(j.status)); }
function find(L, q){ q = low(q).split(/\s+/).filter(Boolean); return !q.length ? L : L.filter(function(j){ var t = low([j.name, j.client, j.address].join(' ')); return q.every(function(w){ return t.indexOf(w) >= 0; }); }); }
function loadTasks(){ if (!isMM()) { if (el && (T.w = (T.w || 0) + 1) < 15) later(loadTasks, 2000); return; }   /* the app can open before the sign-in is fully known */ if (Date.now() - T.at < 60e3) return; T.at = Date.now(); var again = function(){ T.at = 0; T.n = (T.n || 0) + 1; if (T.n < 6) later(loadTasks, 4000); }; api('mm_tasks').then(function(j){ if (!(j && j.ok)) return again(); T.n = 0; { T.list = arr(j.tasks || j.items || j.list); redraw(/^(home|gleads)$/.test(top().p) ? '' : 'home'); } }, again); }
/* Google leads without a phone number (the CRM's own card and rule: tools/lsasend_ui.js, his to-do LSANOPH_): on Home and on top of Google leads */
function noPh(){ return arr(T.list).filter(function(x){ return x && !x.done && /^LSANOPH_/.test(s(x.id)); }); }
function noPhCard(x){ if (W._gcLsaSend && W._gcLsaSend.mktCard) return W._gcLsaSend.mktCard(x); later(function(){ redraw('gleads'); }, 1500); return '<div class="m">One moment…</div>'; }   /* the card's own code can still be on its way */
function isNoPh(id){ return noPh().some(function(x){ return s(x.id) === 'LSANOPH_' + id; }); }
D.addEventListener('click', function(ev){ var b = ev.target && ev.target.closest && ev.target.closest('#gc-mp [data-ls2-badno],#gc-mp [data-ls2-unbad],#gc-mp [data-ls2-phgo]'); if (b) later(function(){ T.at = 0; }, 2500); }, true);
function posts(){ var l = []; try { l = X().MK.all('posts'); } catch (e) {} var o = { back: [], nopic: [], draft: [], wait: [], next: [], out: [] }; l.sort(function(a, b){ return s(b.at) > s(a.at) ? 1 : -1; }).forEach(function(p){ var t = s(p.status) || 'draft', q = Q.some(function(x){ return x.post === p.id; });
  if (q || t === 'waiting') o.wait.push(p); else if (t === 'rejected' || t === 'failed') o.back.push(p); else if (t === 'approved' || t === 'paused' || t === 'posting') o.next.push(p); else if (t === 'posted') o.out.push(p); else if (t === 'draft') (p.photoRef ? o.draft : o.nopic).push(p); }); return o; }
function reviews(){ var l = []; try { l = X().MK.all('reviews'); } catch (e) {} return l.filter(function(r){ return !/^(posted|approved)$/.test(s(r.replyStatus)) && s(r.date || r.at) >= day(Date.now() - 60 * 864e5); }).sort(function(a, b){ return s(b.date) > s(a.date) ? 1 : -1; }); }
function refresh(){ if (!X()) { later(function(){ if (el && X()) refresh(); }, 3000); return; } try { X().MK.pull(false); } catch (e) {} loadJobs(); loadTasks(); loadLeads(false); loadLinks(); }
/* a picture kept in the CRM */
var PU = {};
function img(ref, cls, alt){ if (!s(ref)) return ''; return '<img class="' + cls + '" data-pr="' + esc(ref) + '"' + (PU[ref] ? ' src="' + esc(PU[ref]) + '"' : '') + ' alt="' + esc(alt || '') + '" loading="lazy" decoding="async">'; }
function pics(b){ [].forEach.call(b.querySelectorAll('img[data-pr]:not([src])'), function(i){ var ref = i.getAttribute('data-pr'); X().fileUrl(ref).then(function(u){ PU[ref] = u; if (i.isConnected) i.src = u; }, function(){}); }); }
function toast(m, bad){ try { X().toast(m, bad); } catch (e) {} }

/* ═══ HOME ═══ */
function now(){   /* the one thing to do now */
  var p = posts(), soon = openLeads().filter(function(l){ var h = (Date.parse(l.dueAt) - Date.now()) / 36e5; return h > 0 && h < 12; })[0], r = reviews()[0];
  var bad = Q.filter(function(x){ return x.err && x.t === 'photo'; });
  if (bad.length) return [plural(bad.length, 'photo') + ' could not go up.', 'Look', 'p', 'waiting'];
  if (soon) return ['A Google lead needs your answer: ' + left(soon.dueAt).t + '.', 'Answer', 'k', 'gleads'];
  if (noPh().length) return [(noPh().length > 1 ? noPh().length + ' Google leads have' : 'A Google lead has') + ' no phone number.', 'Look', 'k', 'gleads'];
  if (p.back.length) return ['“' + (s(p.back[0].title) || 'A post') + '” was sent back' + (s(p.back[0].reason) ? ': ' + s(p.back[0].reason).slice(0, 90) : '.'), 'Fix it', 'post', p.back[0].id];
  if (p.nopic.length) return ['“' + (s(p.nopic[0].title) || 'A post') + '” needs a picture.', 'Add', 'post', p.nopic[0].id];
  if (r) return ['New review from ' + (s(r.author) || 'a customer') + ', ' + (+r.rating || 5) + ' stars.', 'Answer', 'k', 'reviews'];
  var j = jobs().filter(function(x){ return active(x) && x.pct >= 80 && !x.n; })[0]; if (j) return [j.name + ' is almost done and has no photos.', 'Go', 'job', j.id];
  var t = arr(T.list).filter(function(x){ return x && !x.done && s(x.due) && s(x.due).slice(0, 10) <= day(); })[0]; if (t) return ['To do today: ' + s(t.label).slice(0, 90), 'Open', 'k', 'mytodo'];
  return null;
}
function tip(){   /* one small "Try this" a week, for a page he never opened */
  var m = me(), d = new Date(day() + 'T12:00:00Z'), wk = new Date(d - ((d.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); if (m.tip.wk !== wk) { var c = ['reels', 'tlinks', 'socweek', 'media', 'neighbors', 'yearcal', 'refprog', 'flyers', 'rankings', 'events', 'coach', 'printpack', 'webpages', 'giveaway', 'partners', 'decks', 'experiments'].filter(function(k){ return has(k) && !m.seen[k]; }); m.tip = { wk: wk, k: c[0] || '' }; if (X()) saveMe(); }
  var k = m.tip.k; return k && !m.tip.off && !m.seen[k] && has(k) ? '<div class="c" style="margin:14px 0 0;display:flex;align-items:center;gap:8px;padding:8px 8px 8px 14px"><button class="row" style="border:0;padding:4px 0;min-height:48px" data-m="go" data-k="' + k + '"><span class="x"><b>Try this: ' + esc(F[k].l) + '</b><span class="m">' + esc(F[k].d) + '</span></span></button><button class="b s l" data-m="tipoff" aria-label="Close this">✕</button></div>' : '';
}
function badge(k){ return k === 'gleads' ? openLeads().length + noPh().length : k === 'reviews' ? reviews().length : k === 'posts' ? posts().back.length : 0; }
/* once per start, before Home is drawn */
function settle(){ fromCloud(); var m = me(), r = W._gcMktHomeRule({ cur: m.cur, pins: m.pins, taps: m.taps, last: m.last, today: day(), ok: Object.keys(m.taps).filter(function(k){ return F[k] && !(who() === 'mm' && /^(dashboard|mfreport|approvals|warrcheck)$/.test(k)); }) });   /* what he tapped he has; the list of pages can still be filling when the app opens */ if (r.changed) { m.cur = r.cur; m.last = day(); saveMe(true); } }
/* patch MKTMEET: the next marketing meeting, on Home in its last week; the rest of the year is under More */
function nextMeet(){ try { return W._gcMktMeet ? W._gcMktMeet.next() : null; } catch (e) { return null; } }
function meetRow(){ var x = nextMeet(); return !x || x.date > day(Date.now() + 7 * 864e5) ? '' : '<div class="c" data-gc-mkm-home style="margin:0 0 14px;padding:4px 14px"><button class="row" style="border:0;min-height:48px" data-gc-mkm="' + esc(x.id) + '"><span class="x"><b>Marketing meeting</b><span class="m">' + esc(W._gcMktMeet.when(x)) + '</span></span><span class="ch">›</span></button></div>'; }
P.home = { draw: function(){
  var n = now(), w = kept().filter(function(x){ return !x.err; }).length, m = me();
  return (n ? '<div class="now"><span>' + esc(n[0]) + '</span><button class="b p s" data-m="now" data-w="' + n[2] + '" data-k="' + esc(n[3]) + '">' + esc(n[1]) + '</button></div>' : '<div class="now ok"><span>' + esc(hello()) + '</span></div>') + meetRow() +
    '<div class="g6">' + m.cur.filter(function(k){ return F[k]; }).map(function(k, i){ var b = badge(k); return '<button class="t6' + (i ? '' : ' a') + '" data-m="go" data-k="' + k + '" data-tile>' + svg(F[k].i || 'dot') + '<span>' + esc(F[k].l) + '</span>' + (b ? '<span class="n">' + b + '</span>' : '') + '</button>'; }).join('') + '</div>' + (w ? '<button class="w b" style="justify-content:flex-start;text-align:left;font-weight:600;margin:14px 0 0" data-m="p" data-k="waiting">' + plural(w, 'thing') + ' kept on this phone' + (online() ? ', going up now' : ' until there is signal') + '</button>' : '') + tip() +
    '<button class="b l" style="margin-top:8px" data-m="p" data-k="edit">Change buttons</button>';
} };
function hello(){ var h = +new Date().toLocaleString('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hourCycle: 'h23' }); return 'Good ' + (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening') + '. Nothing is waiting for you.'; }
P.edit = { t: 'Change buttons', draw: function(){ var m = me();
  return '<div class="m" style="margin:0 2px 12px">Keep = this button never moves. The others change by themselves to what you use most, one a day at most.</div><div class="list">' + m.cur.map(function(k, i){ return '<div class="row" style="cursor:default"><span class="x"><b>' + esc((F[k] || {}).l) + '</b></span><button class="tg" data-m="pin" data-k="' + k + '" aria-pressed="' + !!m.pins[k] + '">' + (m.pins[k] ? '✓ Keep' : 'Keep') + '</button><button class="b s" data-m="swap" data-i="' + i + '">Swap</button></div>'; }).join('') + '</div>'; } };
P.swap = { t: 'Pick a button', draw: function(r){ return search('Find a feature', r) + groups(r.q, 'swapto', me().cur); } };

/* ═══ MORE ═══ */
function search(ph, r){ return '<input class="i" id="gc-mp-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="' + esc(ph) + '" aria-label="' + esc(ph) + '" value="' + esc(r.q || '') + '" style="margin-bottom:12px">'; }
function groups(q, act, skip){ q = low(q).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w && !/^(the|a|my|to|for|of|and|i|want|see|show)$/.test(w); });
  var L = feats().filter(function(k){ if (arr(skip).indexOf(k) >= 0) return false; var t = low([F[k].l, F[k].d, F[k].w].join(' ')); return q.every(function(w){ return t.indexOf(w.length > 4 ? w.replace(/(ies|es|s|ing)$/, '') : w) >= 0; }); });
  return G6.map(function(g){ var l = L.filter(function(k){ return F[k].g === g[0]; }); return l.length ? '<h2>' + g[1] + '</h2><div class="list">' + l.map(function(k){ return '<button class="row" data-m="' + act + '" data-k="' + k + '"><span class="x"><b>' + esc(F[k].l) + '</b><span class="m">' + esc(F[k].d) + '</span></span><span class="ch">›</span></button>'; }).join('') + '</div>' : ''; }).join('') || '<div class="c m">Nothing with that word. Try another one, like photos, ads or reviews.</div>'; }
P.more = { t: 'More', draw: function(r){ return search('What are you looking for?', r) + groups(r.q, 'go'); } };
P.view = { draw: function(){ return ''; } };

/* ═══ TAKE PHOTOS / ACTIVE JOBS ═══ */
var LAST = { job: '', n: 0 };
P.photo = { t: 'Take photos', draw: function(r){
  if (r.job) return shot(r);
  var all = jobs(), A1 = all.filter(active), last = arr(jget('gc_mp_last:' + email(), [])), L = find(r.q ? A1.concat(all.filter(done)) : A1, r.q);
  L = L.slice().sort(function(a, b){ var x = last.indexOf(a.id), y = last.indexOf(b.id); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y) || (a.name < b.name ? -1 : 1); }); var all0 = L.length; L = L.slice(0, 60);
  return '<div class="m" style="margin:0 2px 10px">Which job? Tap it and the camera opens.</div>' + search('Find a job or address', r) + (L.length ? '<div class="list">' + L.map(function(j){ return '<label class="row t" data-job="' + esc(j.id) + '">' + svg('cam') + '<span class="x"><b>' + esc(j.name) + '</b><span class="m">' + esc(j.address || 'No address yet') + '</span></span><input class="hide" type="file" accept="image/*" capture="environment" data-c="shot" data-job="' + esc(j.id) + '"></label>'; }).join('') + '</div>' + more60(L.length, all0) : '<div class="c m">' + (all.length ? 'No job with that name.' : noJobs()) + '</div>') + '<button class="b l" data-m="go" data-k="photos">Team, trucks or an event? Add them in All photos</button>';
} };
function shot(r){ var j = jobs().filter(function(x){ return x.id === r.job; })[0] || { name: 'this job', id: r.job }, mine = Q.filter(function(x){ return x.t === 'photo' && x.job === r.job; }), w = mine.filter(function(x){ return !x.err; }).length, bad = mine.filter(function(x){ return x.err; }), ok = Math.max(0, (r.n || 0) - w - bad.length);
  return '<h2>' + esc(j.name) + '</h2>' + (s(j.address) ? '<div class="m" style="margin:0 2px 12px">' + esc(j.address) + '</div>' : '') +
    (ok ? '<div class="w g">' + plural(ok, 'photo') + ' saved on this job.</div>' : '') + (r.busy ? '<div class="w">Getting the picture ready…</div>' : w ? '<div class="w">' + (online() ? 'Saving ' + plural(w, 'photo') + '…' : plural(w, 'photo') + (w === 1 ? ' is' : ' are') + ' kept on this phone. ' + (w === 1 ? 'It goes' : 'They go') + ' up when you open this app with signal.') + '</div>' : '') +
    bad.map(function(x){ return '<div class="w r">Not saved: ' + esc(x.err) + '</div>'; }).join('') + (r.err ? '<div class="w r">' + esc(r.err) + '</div>' : '') +
    '<div class="col"><label class="b p t">' + svg('cam') + (r.n ? 'Take another' : 'Take a photo') + '<input class="hide" type="file" accept="image/*" capture="environment" data-c="shot" data-job="' + esc(r.job) + '"></label><label class="b t">' + svg('pics') + 'Choose from my phone<input class="hide" type="file" accept="image/*" multiple data-c="shot" data-job="' + esc(r.job) + '"></label>' +
    (ok || j.n ? '<button class="b" data-m="seejob" data-k="' + esc(r.job) + '">' + svg('pics') + 'See this job\u2019s photos</button>' : '') + (j.address ? '<a class="b" target="_blank" rel="noopener" href="' + dir(j.address) + '">' + svg('pin') + 'Directions</a>' : '') + '<button class="b l" data-m="home">Done</button></div>'; }
function more60(n, all){ return all > n ? '<div class="m" style="margin:0 2px 12px">The first ' + n + ' of ' + all + '. Type a name or a street to find the others.</div>' : ''; }
function dir(a){ return 'https://www.google.com/maps/dir/?api=1&amp;destination=' + encodeURIComponent(a); }
function shots(job, files){
  var L = [].slice.call(files || []), r = top(); if (!L.length) return; var last = arr(jget('gc_mp_last:' + email(), [])).filter(function(x){ return x !== job; }); last.unshift(job); jset('gc_mp_last:' + email(), last.slice(0, 8));
  if (r.p !== 'photo' || r.job !== job) { to({ p: 'photo', job: job, n: 0 }); r = top(); } r.busy = 1; r.err = ''; draw(true);
  if (who() === 'admin') { Promise.resolve(W._gcPhotos.capture(job, L, '', {})).then(function(){ r.n = (r.n || 0) + L.length; }, function(e){ r.err = 'Not saved. ' + s(e && e.message); }).then(function(){ r.busy = 0; if (top() === r) draw(true); }); return; }
  L.reduce(function(p, f){ return p.then(function(){ return small(f).then(function(b){ return qput({ t: 'photo', job: job, blob: b }); }).then(function(x){ r.n = (r.n || 0) + 1; if (!x.kept && !online()) r.err = 'This phone could not keep the photo. Do not close the app until there is signal.'; }, function(){ r.err = 'One picture could not be read. Take it again.'; }); }); }, Promise.resolve()).then(function(){ r.busy = 0; if (top() === r) draw(true); return run(); });
}
P.waiting = { t: 'Kept on this phone', draw: function(){ var l = kept(); return '<div class="m" style="margin:0 2px 12px">' + (l.length ? 'These go up by themselves when the app is open and there is signal.' : 'Everything is up. Nothing is waiting.') + '</div>' + l.map(function(x){ var j = x.t === 'photo' && jobs().filter(function(y){ return y.id === x.job; })[0], p = x.post && X().MK.get('posts', x.post);
    return '<div class="c"><h3>' + esc(x.t === 'photo' ? 'Photo for ' + (j ? j.name : 'a job') : 'Post: ' + s(p && p.title)) + '</h3><div class="m">' + esc(x.err ? 'It did not go: ' + x.err : 'Waiting for signal') + '</div>' + (x.err ? '<div class="col" style="margin-top:10px"><button class="b p" data-m="retry" data-k="' + x.id + '">Try again</button>' + (x.t === 'photo' ? '<button class="b" data-m="p" data-k="rejob" data-q="' + x.id + '">Put it on another job</button>' : '<button class="b" data-m="now" data-w="post" data-k="' + esc(x.post) + '">Open the post</button>') + '</div>' : '') + '</div>'; }).join('') + (l.length ? '<button class="b p" data-m="send">Send now</button>' : ''); } };
P.rejob = { t: 'Which job?', draw: function(r){ return search('Find a job or address', r) + '<div class="list">' + find(jobs().filter(function(j){ return active(j) || done(j); }), r.q).slice(0, 40).map(function(j){ return '<button class="row" data-m="rejob" data-k="' + esc(j.id) + '"><span class="x"><b>' + esc(j.name) + '</b><span class="m">' + esc(j.address) + '</span></span></button>'; }).join('') + '</div>'; } };
P.jobs = { t: 'Active jobs', draw: function(r){ var L = find(r.q ? jobs().filter(function(j){ return active(j) || done(j); }) : jobs().filter(active), r.q), all0 = L.length; L = L.slice(0, 80);
  return search('Find a job or address', r) + (L.length ? L.map(function(j){ return '<div class="c" data-job="' + esc(j.id) + '"><h3>' + esc(j.name) + '</h3><div class="m">' + esc(j.address || 'No address yet') + '</div><div class="m">' + (j.n ? plural(j.n, 'photo') : 'No photos yet') + '</div><div class="two" style="margin-top:10px">' + (j.address ? '<a class="b" target="_blank" rel="noopener" href="' + dir(j.address) + '">Directions</a>' : '<span></span>') + '<button class="b" data-m="job" data-k="' + esc(j.id) + '">Take photos</button></div></div>'; }).join('') + more60(L.length, all0) : '<div class="c m">' + (online() ? 'No job here yet.' : 'The job list comes when there is signal.') + '</div>'); } };

/* ═══ POSTS ═══ */
function canPost(){ var x = X(); return !!x && x.full(); }
function when(iso){ var t = Date.parse(iso); if (!isFinite(t)) return ''; return new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(':00', ''); }
function postRow(p, sub){ return '<button class="row" data-m="now" data-w="post" data-k="' + esc(p.id) + '">' + (p.photoRef ? img(p.photoRef, 'th') : '<span style="width:58px;height:58px;border-radius:12px;background:#e8eef3;display:flex;align-items:center;justify-content:center;flex:none">' + svg('pics') + '</span>') + '<span class="x"><b>' + esc(p.title || 'Post') + '</b><span class="m">' + esc(sub) + '</span></span><span class="ch">›</span></button>'; }
P.posts = { t: 'Posts', draw: function(){ if (!canPost()) return noPost(); var o = posts(), sec = function(t, l, f){ return l.length ? '<h2>' + t + '</h2><div class="list">' + l.map(function(p){ return postRow(p, f(p)); }).join('') + '</div>' : ''; };
  return '<button class="b p" data-m="go" data-k="post" style="margin-bottom:8px">' + svg('pen') + 'Make a post</button>' + sec('Sent back to you', o.back, function(p){ return s(p.reason) || s(p.lastError) || 'Look at it and send it again'; }) + sec('Needs a picture', o.nopic, function(){ return 'Add a picture, then send it'; }) + sec('Not sent yet', o.draft, function(){ return 'Finish it and send it for approval'; }) +
    sec('Waiting for approval', o.wait, function(p){ return Q.some(function(x){ return x.post === p.id; }) ? 'Kept on this phone until there is signal' : p.scheduleAt ? 'Planned for ' + when(p.scheduleAt) : 'With the approver'; }) + sec('Going out next', o.next.slice().sort(function(a, b){ return s(a.scheduleAt) < s(b.scheduleAt) ? -1 : 1; }), function(p){ return p.status === 'paused' ? 'Paused' : 'Approved, ' + when(p.scheduleAt); }) + sec('Posted', o.out.slice(0, 10), function(p){ return when(p.postedAt); }) +
    '<div class="two" style="margin-top:6px"><button class="b" data-m="go" data-k="socweek">Week plan</button><button class="b" data-m="go" data-k="calendar">Calendar</button></div>'; } };
function noPost(){ return '<div class="c"><h3>Posts are not turned on for your sign-in yet</h3><div class="m">You can take photos, see every job and answer Google leads. An admin turns posts on: Admin, Team access, your name, Profile “Marketing Manager”.</div></div><button class="b p" data-m="go" data-k="subphotos">Send photos for a post</button>'; }
/* one post on one page: picture, words, where, send. d = what is on the screen (kept on this phone while he works) */
var d = null, dU = '';
/* a new post and a post he opened to change are kept apart: opening one never writes over the other */
function dkey(id){ return 'gc_mp_post:' + email() + (id ? ':' + id : ''); }
function dk(){ return dkey(d && d.ed ? d.id : ''); }
function dsave(){ if (d) jset(dk(), Object.assign({}, d, { busy: 0, err: '', blob: null })); }
/* a picture from this phone stays on this phone until the post is sent, also when the app was closed in between */
function pkeep(b){ var k = 'dpic:' + dk(); return b ? qdo('readwrite', function(o){ return o.put({ id: k, t: 'dpic', who: email(), blob: b }); }) : qdo('readwrite', function(o){ return o.delete(k); }); }
function pback(r){ var d0 = d; if (!d || !d.q || d.blob) return; qdo('readonly', function(o){ return o.get('dpic:' + dk()); }).then(function(x){ if (d !== d0 || d.blob) return; if (x && x.blob) { d.blob = x.blob; dU = URL.createObjectURL(x.blob); } else { d.q = ''; dsave(); r.err = 'The picture is not on this phone any more. Choose it again.'; } if (top() === r) draw(true); }); }
function nopic(){ if (d.q || d.blob) pkeep(null); d.ref = ''; d.refs = []; d.q = ''; d.blob = null; dU = ''; }
function fresh(){ var f = X().newPostForm('blank'); return { id: '', title: '', caption: '', ref: '', refs: [], job: '', addr: [], nets: { facebook: 1, instagram: 1, gbp: 1 }, at: f.schedule, src: 'blank' }; }
function fromPost(p){ var n = {}, f = X().newPostForm('blank'); arr(p.networks).forEach(function(k){ n[k] = 1; }); var t = Date.parse(p.scheduleAt); return { ed: 1, pat: s(p.at), id: p.id, title: s(p.title), caption: s(p.caption), ref: s(p.photoRef), refs: arr(p.photoRefs).length > 1 ? arr(p.photoRefs).map(s) : [], job: s(p.jobId), addr: arr(p.jobAddresses), nets: n, at: t > Date.now() ? local(t) : f.schedule, src: s(p.kind) || 'blank', st: s(p.status), why: s(p.reason) || s(p.lastError), old: p }; }
function local(t){ var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).forEach(function(x){ p[x.type] = x.value; }); return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute; }
function iso(v){ var t = Date.parse(v + ':00Z'); if (!isFinite(t)) return ''; for (var i = 5; i < 7; i++) if (local(t + i * 36e5) === v) return new Date(t + i * 36e5).toISOString(); return new Date(t + 6 * 36e5).toISOString(); }
var NET = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['gbp', 'Google']];
function netOff(k){ var st = X().UI.status, c = st && st.social && st.social[k]; if (!st || st.err || c == null) return false; return !(c === true || c.ok || c.ready || c.connected); }
P.post = { t: 'Make a post', draw: function(r){
  if (!canPost()) return noPost();
  if (r.sent) return '<div class="w g"><b>' + (r.sent === 'kept' ? 'Kept on this phone' : r.sent === 'saved' ? 'Saved for later' : 'Sent for approval') + '</b><br>' + (r.sent === 'kept' ? 'It goes for approval when you open this app with signal.' : r.sent === 'saved' ? 'You find it under Posts.' : 'Nobody outside sees it until it is approved. Then it goes out ' + esc(when(iso(r.at))) + '.') + '</div><div class="col"><button class="b p" data-m="home">Done</button><button class="b" data-m="again">Make another</button></div>';
  if (!d || !r.on && (r.id || d.ed)) {
    var p = r.id && X().MK.get('posts', r.id), w = p && jget(dkey(p.id), null); dU = '';
    d = p ? (w && w.pat === s(p.at) ? w : fromPost(p)) : jget(dkey(), null) || fresh();
    if (!p && d.id) { var p2 = X().MK.get('posts', d.id); if (!p2 || !/^(|draft|rejected)$/.test(s(p2.status))) d = fresh(); }
    d.refs = arr(d.refs); d.blob = null; if (!d.st || /^(draft|rejected|failed)$/.test(d.st)) { if (!(Date.parse(iso(d.at)) > Date.now())) d.at = X().newPostForm('blank').schedule; } pback(r);
    if (!d.ed && (s(d.caption) || d.ref || d.q)) r.cont = 1; }
  r.on = 1; r.id = d.id || r.id;
  var ro = /^(waiting|approved|posted|posting)$/.test(d.st) && !d.edit;
  if (ro) return (d.ref ? img(d.ref, 'pic') : '') + '<div class="c" style="margin-top:12px"><span class="due ' + (d.st === 'posted' ? 'g' : 'n0') + '">' + ({ waiting: 'Waiting for approval', approved: 'Approved', posted: 'Posted', posting: 'Going out now' })[d.st] + '</span><div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(d.caption) + '</div><div class="m" style="margin-top:8px">' + esc(NET.filter(function(n){ return d.nets[n[0]]; }).map(function(n){ return n[1]; }).join(', ')) + (d.old.scheduleAt ? ' · ' + esc(when(d.st === 'posted' ? d.old.postedAt : d.old.scheduleAt)) : '') + '</div></div>' + (/^(waiting|approved)$/.test(d.st) ? '<button class="b" data-m="pedit">Change it</button><div class="m" style="margin:8px 4px">After a change it needs approval again.</div>' : '');
  var has = d.ref || dU || d.q, set = d.refs.length > 1, g = X().C.guard(d.caption, d.addr), off = NET.filter(function(n){ return d.nets[n[0]] && netOff(n[0]); });
  return (d.st === 'rejected' || d.st === 'failed' ? '<div class="w"><b>Sent back.</b> ' + esc(d.why || 'Look at it and send it again.') + '</div>' : '') +
    (r.cont ? '<div class="w" style="display:flex;align-items:center;gap:10px"><span style="flex:1">You started this one before.</span><button class="b s" data-m="anew">New post</button></div>' : '') +
    (has ? (set ? '<div class="two">' + d.refs.map(function(x, i){ return img(x, 'pic', 'Picture ' + (i + 1)); }).join('') + '</div><div class="m" style="margin:6px 2px 0">Facebook and Instagram show all ' + d.refs.length + ' pictures. Google shows one.</div>' : dU ? '<img class="pic" src="' + dU + '" alt="The picture of this post">' : d.q ? '<div class="w">The picture is kept on this phone.</div>' : img(d.ref, 'pic', 'The picture of this post')) + '<div class="two" style="margin-top:10px">' + (d.job && picsOf(d.job).length > 1 ? (set ? '' : '<button class="b" data-m="ppics" data-add="1">Add a second photo</button>') + '<button class="b" data-m="ppics">' + (set ? 'Use one photo' : 'Another photo of this job') + '</button>' : '') + '<button class="b" data-m="nopic">' + (set ? 'Change the pictures' : 'Change the picture') + '</button></div>' :
      '<div class="col"><button class="b p" data-m="p" data-k="pickjob">' + svg('pics') + 'Use photos from a job</button><div class="two"><label class="b t">' + svg('cam') + 'Take one<input class="hide" type="file" accept="image/*" capture="environment" data-c="ppic"></label><label class="b t">' + svg('lock') + 'My phone<input class="hide" type="file" accept="image/*" data-c="ppic"></label></div></div>') +
    (r.err ? '<div class="w r" style="margin-top:12px">' + esc(r.err) + '</div>' : '') +
    '<label class="fl" for="gc-mp-cap">Words</label><textarea class="i" id="gc-mp-cap" placeholder="What is it about? A few words are enough.">' + esc(d.caption) + '</textarea>' +
    (g.length ? '<div class="w r" style="margin-top:8px">' + g.map(function(x){ return esc(x.l); }).join('<br>') + '<button class="b" style="margin-top:8px" data-m="scrub">Fix it for me</button></div>' : '') +
    '<button class="b" style="margin-top:8px" data-m="write"' + (r.busy ? ' disabled' : '') + '>' + svg('pen') + (r.busy === 'w' ? 'Writing…' : s(d.caption) ? 'Make the words better' : 'Write it for me') + '</button>' +
    '<span class="fl">Where</span><div class="wrap">' + NET.map(function(n){ return '<button class="tg" data-m="net" data-k="' + n[0] + '" aria-pressed="' + !!d.nets[n[0]] + '">' + (d.nets[n[0]] ? '✓ ' : '') + n[1] + '</button>'; }).join('') + '</div>' +
    (off.length ? '<div class="w" style="margin-top:8px">' + esc(off.map(function(n){ return n[1]; }).join(' and ')) + (off.length > 1 ? ' are' : ' is') + ' not connected yet. You can send the post; after approval it is posted by hand until an admin connects the account.<button class="b" style="margin-top:8px" data-m="go" data-k="connect">See connected accounts</button></div>' : '') +
    '<label class="fl" for="gc-mp-at">When</label><input class="i" id="gc-mp-at" type="datetime-local" value="' + esc(d.at) + '">' +
    '<div class="col" style="margin-top:18px"><button class="b p" data-m="psend"' + (r.busy ? ' disabled' : '') + '>' + (r.busy === 's' ? 'Sending…' : 'Send for approval') + '</button><div class="two"><button class="b" data-m="psave"' + (r.busy ? ' disabled' : '') + '>Save for later</button><button class="b" data-m="pmore">More choices</button></div></div>';
} };
/* the photos of every job at once (one look through the list, also with thousands of photos) */
function fine(q){ return q && s(q.tag) !== 'Damage'; }   /* damage photos never go on a post */
function picsOf(id){ return X().photosOf(id).filter(fine); }
var GENP = { id: 'gc_general', name: 'GrayCo in general', address: '' };   /* team, trucks, events: added in All photos */
function photosByJob(){ var m = {}, l = []; try { l = W._gcMMData ? W._gcMMData.photos() : arr(W._gcPhotos.records()).filter(function(q){ return q && q.deleted !== true && q.source !== 'ccflag' && s(q.ref) && s(q.tag) !== 'Damage'; }); } catch (e) {} l.filter(fine).forEach(function(q){ (m[s(q.jobId)] = m[s(q.jobId)] || []).push(q); }); Object.keys(m).forEach(function(k){ m[k].sort(function(a, b){ return s(a.at) < s(b.at) ? 1 : -1; }); }); return m; }
P.pickjob = { t: 'Which job?', draw: function(r){ var x = X(), PH = photosByJob(), L = x.projects().filter(function(p){ return s(p.id) !== GENP.id; }).concat([GENP]).map(function(p){ return { p: p, id: s(p.id), name: s(p.name || p.client), address: s(p.address), ph: PH[s(p.id)] || [] }; }).filter(function(j){ return j.ph.length; }).sort(function(a, b){ return s(b.ph[0].at) > s(a.ph[0].at) ? 1 : -1; });
  return search('Find a job or city', r) + (L.length ? '<div class="list">' + find(L, r.q).slice(0, 40).map(function(j){ return '<button class="row" data-m="pjob" data-k="' + esc(j.id) + '">' + img(best(j.ph).thumbRef || best(j.ph).ref, 'th') + '<span class="x"><b>' + esc(j.name) + '</b><span class="m">' + plural(j.ph.length, 'photo') + '</span></span><span class="ch">›</span></button>'; }).join('') + '</div>' : '<div class="c m">' + (online() ? 'No job has photos yet. You can take a new one instead.' : 'The jobs come when there is signal.') + '</div>'); } };
function best(l){ return l.filter(function(x){ return s(x.tag) === 'After'; })[0] || l[0]; }
P.pickpic = { t: 'Which photo?', draw: function(r){ return (r.add ? '<div class="m" style="margin:0 2px 10px">Tap the second photo.</div>' : '') + '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">' + picsOf(r.job).filter(function(x){ return !r.add || s(x.ref) !== d.ref; }).slice(0, 40).map(function(x){ return '<button data-m="ppick" data-k="' + esc(x.ref) + '" style="border:0;padding:0;background:none;text-align:left;font:600 16px Inter,Arial;color:#334155">' + img(x.thumbRef || x.ref, 'pic', x.tag || 'Job photo') + '<span style="display:block;padding:4px 2px">' + esc(x.tag || 'Photo') + '</span></button>'; }).join('') + '</div>'; } };
/* words that are true: "Before & after" only with two such photos, "finished" only when the job is */
function capOf(p, ba){ var c = X().C, t = c.jobCaption(p), end = false; try { end = c.isDone(p); } catch (e) {} return ba && end ? t : t.replace('\u2728 Before & after! Our crew just finished', end ? '\u2728 Our crew just finished' : '\u2728 Our crew is working on'); }
function tagOf(ref){ return s((picsOf(d.job).filter(function(x){ return s(x.ref) === ref; })[0] || {}).tag); }
function useJob(id, ref, add){ var x = X(), p = x.projects().filter(function(y){ return s(y.id) === id; })[0] || (id === GENP.id ? GENP : null), gen = p === GENP; if (!p) return; var b = best(picsOf(id)), was = d.job, had = d.ref, own = !s(d.caption) || d.auto === s(d.caption) || was && was !== id && !d.ed, ba = false; nopic(); d.job = id; d.ref = ref || (b && b.ref) || '';
  if (add && had && ref && had !== ref) { var l = [had, ref]; if (tagOf(had) === 'After' && tagOf(ref) === 'Before') l.reverse(); d.refs = l; ba = tagOf(l[0]) === 'Before' && tagOf(l[1]) === 'After'; d.ref = ba ? l[1] : l[0]; }
  d.addr = [s(p.address || p.jobAddress)].filter(Boolean); if (!d.ed || !d.title) d.title = gen ? 'GrayCo photo' : 'Job photo, ' + x.C.areaOf(p); if (!d.ed) d.src = 'job'; if (own) d.caption = d.auto = gen ? '' : capOf(p, ba); dsave(); }
function postPic(file){ var r = top(); r.err = ''; small(file).then(function(b){ if (dU) URL.revokeObjectURL(dU); dU = URL.createObjectURL(b); d.blob = b; d.ref = ''; d.refs = []; d.q = 1; d.title = d.title || 'Photo'; dsave(); pkeep(b); draw(true); }, function(){ r.err = 'That picture could not be read. Try another one.'; draw(true); }); }
function savePost(send, next){   /* next = he starts a new one: this one is put with his drafts first */
  var r = top(), x = X(), nets = NET.filter(function(n){ return d.nets[n[0]]; }).map(function(n){ return n[0]; }); r.err = '';
  if (d.q && !d.blob) r.err = 'One moment, the picture is still loading.'; else if (next) {} else if (!s(d.caption)) r.err = 'Write a few words first, or tap “Write it for me”.'; else if (!nets.length) r.err = 'Pick at least one place to post it.'; else if (send && nets.indexOf('instagram') >= 0 && !d.ref && !d.blob) r.err = 'Instagram needs a picture. Add one, or turn Instagram off.'; else if (send && x.C.guard(d.caption, d.addr).length) r.err = 'One thing to fix in the words first.'; else if (send && !(Date.parse(iso(d.at)) > Date.now() - 6e4)) r.err = 'That time has passed. Pick a later one under “When”.';
  if (r.err) { draw(true); el.querySelector('.bd .w.r').scrollIntoView({ block: 'center' }); return; }
  var id = d.id || x.uid('post'), old = x.MK.get('posts', id) || {}, again = old.status === 'rejected', blob = d.blob, at = d.at;
  var rec = { id: id, title: s(d.title) || s(d.caption).split(/[\n.!?]/)[0].slice(0, 60), kind: d.src, caption: s(d.caption), networks: nets, photoRef: d.ref || '', photoRefs: d.refs.length > 1 ? d.refs : [], jobId: d.job, jobAddresses: d.addr, scheduleAt: iso(d.at), status: 'draft', createdAt: old.createdAt || x.nowIso(), createdBy: old.createdBy || x.myName() };
  if (old.id) { if (old.versions && rec.caption !== s(old.caption)) rec.versions = null;   /* the words he changed are the words that go out, on every site */
    if (blob || rec.photoRef !== s(old.photoRef) || rec.photoRefs.join() !== (arr(old.photoRefs).length > 1 ? arr(old.photoRefs) : []).join()) { rec.thumbRef = rec.photoRef; if (old.videoRef) rec.videoRef = ''; } }   /* and the picture he chose is the one that goes out */
  r.busy = send ? 's' : 'v'; draw(true);
  var fin = function(how){ pkeep(null); try { W.localStorage.removeItem(dk()); } catch (e) {} d = null; dU = ''; r.busy = 0; r.on = r.cont = 0; r.id = ''; r.sent = next ? '' : how; r.at = at; if (top() === r) draw(); };
  var bad = function(e){ r.busy = 0; d.id = id; d.st = 'draft'; dsave(); r.err = e; draw(true); };
  var pic = !blob ? Promise.resolve(true) : online() ? x.storeDataUrl ? dataUrl(blob).then(function(u){ return x.storeDataUrl(u, 'post.jpg'); }).then(function(ref){ if (!ref) return false; rec.photoRef = ref; return true; }, function(){ return false; }) : Promise.resolve(false) : Promise.resolve(false);
  pic.then(function(ok){
    x.MK.put('posts', rec);
    if (!ok) return qput({ t: 'pic', post: id, blob: blob }).then(function(){ if (!send) return fin('saved'); return qput({ t: 'send', post: id, again: again }).then(function(){ fin('kept'); return run(); }); });
    if (!send) return fin('saved');
    if (!online()) return qput({ t: 'send', post: id, again: again }).then(function(){ fin('kept'); });
    return Promise.resolve(x.sendForApproval('social_post', 'posts', id, again)).then(function(j){ if (j && j.ok) return fin('sent'); if (!j || j.__status === 0 || j.__status >= 500) return qput({ t: 'send', post: id, again: again }).then(function(){ fin('kept'); }); bad(s(j.error) || 'Not sent. Try again.'); });
  }).catch(function(e){ warn(e); bad('Not saved. Try again.'); });
}
function write(){ var r = top(), x = X(), p = d.job && x.projects().filter(function(y){ return s(y.id) === d.job; })[0]; if (!online()) { r.err = 'The writer needs signal. Type a few words yourself, or wait.'; draw(true); return; } r.busy = 'w'; r.err = ''; draw(true);
  x.ai('Write ONE social media caption (Facebook / Instagram) for GrayCo. ' + (p ? 'A ' + x.C.kindOf(p) + ' job in ' + x.C.areaOf(p) + '. ' : '') + (s(d.caption) ? 'Use these words: ' + d.caption + '. ' : '') + 'Max 500 characters, 1 or 2 emojis, end with the phone ' + x.B.phone + ' and 3 local hashtags. No address, no customer name, no price. Answer with the caption only.', 500)
    .then(function(t){ if (!s(t)) throw 0; d.caption = x.C.scrub(s(t).replace(/^["“]|["”]$/g, ''), d.addr); dsave(); }, function(){ throw 0; }).then(null, function(){ r.err = 'The writer did not answer. Type a few words yourself, or try again.'; }).then(function(){ r.busy = 0; if (top() === r) draw(true); }); }

/* ═══ GOOGLE LEADS ═══ */
var WHY = ['Spam / robocall', 'Wrong service (not something we do)', 'Outside our service area', 'Job seeker', 'Solicitation / sales call', 'Duplicate', 'No answer / fake number', 'Other'];   /* the reasons the CRM uses (tools/lsacheck_tail.js) */
var L = { list: null, at: 0, busy: 0, err: '', did: {}, note: {}, why: '', stay: {} }, GALL = 'https://ads.google.com/localservices/leads';
function lkey(){ return 'gc_mkt_cache:mpleads:' + email(); }
function leads(){ if (!L.list) { var c = jget(lkey(), null); L.list = c ? arr(c.l) : null; L.at0 = c ? c.at : 0; } return arr(L.list); }
function live(l){ return !l.merged && !l.dismissed; }
function verdict(l){ var x = L.did[l.id]; return x ? x.v : /good$/.test(l.check) ? 'good' : /bad$/.test(l.check) ? 'bad' : ''; }
function rated(l){ return !!s(l.rated) || !!(L.did[l.id] && L.did[l.id].rated); }
function openLeads(st){ var n = Date.now(); return leads().filter(function(l){ return live(l) && !rated(l) && !isNoPh(l.id) && (!verdict(l) || st && L.stay[l.id]); }).sort(function(a, b){ var x = Date.parse(a.dueAt) || 0, y = Date.parse(b.dueAt) || 0; return (x < n) - (y < n) || (x < n ? y - x : x - y); }); }
function toRate(){ return leads().filter(function(l){ return live(l) && verdict(l) && !rated(l); }).sort(function(a, b){ return !!L.did[b.id] - !!L.did[a.id] || (Date.parse(b.dueAt) || 0) - (Date.parse(a.dueAt) || 0); }); }
function left(iso){ var m = Math.round((Date.parse(iso) - Date.now()) / 6e4); if (!isFinite(m)) return { t: 'No time known', c: 'n0' }; if (m <= 0) return { t: 'Google’s 48 hours are over', c: 'n0' }; var h = Math.floor(m / 60); return { t: (h >= 48 ? '2 days' : h >= 24 ? '1 day ' + (h - 24) + ' h' : h ? h + ' h' + (h < 6 && m % 60 ? ' ' + m % 60 + ' min' : '') : m + ' min') + ' left', c: h < 12 ? 'r' : '' }; }
function loadLeads(force){ if (L.busy || !X() || (!force && Date.now() - L.at < 60e3)) return; L.busy = 1; texts('lsaleads=1&days=30').then(function(j){ L.busy = 0; if (j && j.ok) { L.at = L.at0 = Date.now(); L.err = ''; L.list = arr(j.items).map(function(x){ return { id: s(x.id), code: s(x.code), name: s(x.name), phone: s(x.phone), email: s(x.email), service: s(x.service), city: s(x.city), at: s(x.at), dueAt: s(x.dueAt), check: low(x.check), by: s(x.decidedBy || x.reasonBy), reason: s(x.reason), rated: s(x.rated), ratedBy: s(x.ratedBy), pm: s(x.pm), note: s(x.pmNote).replace(/,?\s*(?:about|for|at|around)?\s*\$•+/g, ''), about: s(x.about || x.info && x.info.transcript && x.info.transcript.summary), rec: !!x.hasRec || arr(x.info && x.info.recs).length > 0, link: /^https:\/\//.test(s(x.link)) ? s(x.link) : GALL, merged: s(x.merged), dismissed: !!x.dismissed }; }); jset(lkey(), { at: L.at, l: L.list.slice(0, 80) }); } else L.err = j && j.__status && j.__status !== 503 ? s(j.error) || 'The list did not come.' : 'net'; if (el) redraw(/^(home|gleads)$/.test(top().p) ? '' : '-'); }); }
/* an answer waits a few seconds on this phone (that is the Undo), then it is the CRM's one mark that everybody sees */
function answer(id, v, reason){ still(320); L.stay[id] = 1; L.why = ''; L.note[id] = ''; L.did[id] = { v: v, reason: reason || '', t: Date.now() }; qput({ t: 'mark', lead: id, v: v, reason: reason || '', hold: Date.now() + 8000 }); later(function(){ run(); }, 8100); draw(true); }
function pend(id){ return Q.filter(function(x){ return x.t === 'mark' && x.lead === id && x.v !== 'rated' && !x.err; })[0]; }
function undo(id){ still(320); var x = pend(id); if (x) { qdel(x); delete L.did[id]; } draw(true); }
function commitAll(){ var n = 0; Q.forEach(function(x){ if (x.hold) { x.hold = 0; n++; } }); if (n) run(); }
function setRated(id){ still(320); L.did[id] = Object.assign({ v: verdict(leads().filter(function(l){ return l.id === id; })[0] || {}) }, L.did[id], { rated: 1 }); Q.forEach(function(x){ if (x.lead === id) x.hold = 0; }); qput({ t: 'mark', lead: id, v: 'rated', was: L.did[id].v }).then(run); toast('Done. This lead is finished.'); draw(true); }
function said(id, j){ delete L.did[id]; L.note[id] = s(j.by) + ' already said: ' + (j.check === 'good' ? 'good lead' : 'not a good lead') + '. That answer stays.'; arr(L.list).forEach(function(l){ if (l.id === id) { l.check = j.check; l.by = s(j.by); l.reason = s(j.reason); } }); }
function leadCard(l){
  var v = verdict(l), did = L.did[l.id], t = left(l.dueAt), pd = pend(l.id), err = Q.filter(function(x){ return x.t === 'mark' && x.lead === l.id && x.err; })[0];
  var h = '<div class="c" data-lead="' + esc(l.id) + '">' + (v ? '<span class="due ' + (v === 'good' ? 'g' : 'n0') + '">' + (v === 'good' ? '✓ Good lead' : 'Not a good lead') + '</span>' : '<span class="due ' + t.c + '">' + t.t + '</span>') +
    '<h3>' + esc(l.name || 'Google caller') + '</h3><div class="m">' + esc([l.service || 'Service not known', l.city].filter(Boolean).join(' in ')) + '</div><div class="m">' + esc(when(l.at)) + '</div>' +
    (v && did ? '' : (l.about ? '<div class="m" style="margin-top:6px">The call: ' + esc(l.about) + '</div>' : '') + (l.note ? '<div class="m" style="margin-top:6px">' + esc((l.pm ? l.pm.split(' ')[0] : 'The office') + ' wrote: ' + l.note) + '</div>' : !v && l.pm ? '<div class="m" style="margin-top:6px">With ' + esc(l.pm) + ', no answer yet</div>' : '') + (l.phone || l.email ? '<div class="m" style="margin-top:4px">' + (l.phone ? '<a href="tel:' + esc(l.phone) + '" style="display:inline-block;padding:14px 12px 14px 0;color:#15803d;font-weight:700">' + esc(l.phone.replace(/^(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3')) + '</a>' : '') + (l.email ? '<a href="mailto:' + esc(l.email) + '" style="display:inline-block;padding:14px 0;color:#15803d">' + esc(l.email) + '</a>' : '') + '</div>' : ''));
  if (L.note[l.id]) h += '<div class="w" style="margin:8px 0 0">' + esc(L.note[l.id]) + '</div>'; if (err) h += '<div class="w r" style="margin:8px 0 0">Not saved: ' + esc(err.err) + '<button class="b" style="margin-top:8px" data-m="retry" data-k="' + err.id + '">Try again</button></div>';
  if (!v && L.why === l.id) return h + '<div class="fl">Why not?</div><div class="col">' + WHY.map(function(w){ return '<button class="b" data-m="lbad" data-k="' + esc(l.id) + '" data-w="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') + '<button class="b l" data-m="lwhy" data-k="">Go back</button></div></div>';
  if (!v) return h + '<div class="two" style="margin-top:10px"><button class="b p" data-m="lgood" data-k="' + esc(l.id) + '">Good lead</button><button class="b" data-m="lwhy" data-k="' + esc(l.id) + '">Not a good lead</button></div>' + (l.rec && W._gcLsaSend ? '<button type="button" class="b l" data-ls2-hear="' + esc(l.id) + '">▶ Hear the call</button>' : '') + '<a class="b l" data-m="lopen" data-k="' + esc(l.id) + '" href="' + esc(l.link) + '" target="_blank" rel="noopener">' + (l.rec && !W._gcLsaSend ? 'Listen in Google' : 'Open in Google') + '</a></div>';
  if (!did) h += '<div class="m" style="margin-top:6px">' + esc((l.by ? l.by + ' said: ' : 'Already answered: ') + (v === 'good' ? 'good lead' : 'not a good lead' + (l.reason ? ', ' + l.reason : ''))) + '</div>'; else if (did.reason) h += '<div class="m" style="margin-top:6px">' + esc(did.reason) + '</div>';
  if (pd && pd.hold > Date.now()) h += '<button class="b l" data-m="lundo" data-k="' + esc(l.id) + '">Undo</button>'; else if (pd) h += '<div class="m" style="margin-top:6px">Kept on this phone until there is signal.</div>';
  return h + '<div class="fl" style="margin-top:8px">Last step: rate it in Google too</div><a class="b p" data-m="lopen" data-k="' + esc(l.id) + '" href="' + esc(l.link) + '" target="_blank" rel="noopener">Open in Google</a><button class="b" style="margin-top:10px" data-m="lrated" data-k="' + esc(l.id) + '">Rated in Google</button></div>';
}
P.gleads = { t: 'Google leads', after: function(){ loadTasks(); if (!L.at) loadLeads(true); else loadLeads(false); }, draw: function(){
  var a = openLeads(true), b = toRate().filter(function(l){ return !L.stay[l.id]; }), old = !online() || L.err;
  return (old && L.at0 ? '<div class="w">No new list right now. This one is from ' + esc(when(L.at0)) + '. Your answers are kept and go up later.</div>' : old ? '<div class="w">' + (L.err && L.err !== 'net' ? esc(L.err) : 'No signal. The Google leads come when you have signal again.') + '<button class="b" style="margin-top:8px" data-m="lagain">Try again</button></div>' : '') +
    (L.list || old ? '' : '<div class="c m">Getting the leads…</div>') + noPh().map(function(x){ return '<div class="c" data-mm-noph="' + esc(x.id) + '"><h3>' + esc(x.label) + '</h3><div class="m">' + esc(x.note) + '</div>' + noPhCard(x) + '</div>'; }).join('') + a.map(leadCard).join('') + (L.list && !openLeads().length && !noPh().length ? '<div class="w g">Every Google lead has an answer.</div>' : '') +
    (b.length ? '<h2>Still to rate in Google</h2><div class="m" style="margin:0 2px 10px">Your answer is in the CRM. Google does not get it from us, so rate the lead there too.</div>' + b.slice(0, 20).map(leadCard).join('') : '') +
    '<div class="list" style="margin-top:16px">' + ['myleads', 'website'].filter(has).map(function(k){ return '<button class="row" data-m="go" data-k="' + k + '"><span class="x"><b>' + esc(F[k].l) + '</b><span class="m">' + esc(F[k].d) + '</span></span><span class="ch">›</span></button>'; }).join('') + '<a class="row" href="' + GALL + '" target="_blank" rel="noopener"><span class="x"><b>All leads in Google</b><span class="m">Local Services Ads, the leads page</span></span><span class="ch">›</span></a></div>';
} };

/* ═══ REVIEWS ═══ */
P.reviews = { t: 'Answer reviews', draw: function(r){ if (!canPost()) return '<div class="c"><h3>Reviews are not turned on for your sign-in yet</h3><div class="m">An admin turns them on: Admin, Team access, your name, Profile “Marketing Manager”.</div></div>';
  var x = X(), l = reviews(); r.txt = r.txt || jget('gc_mp_rv:' + email(), {}); return (r.msg ? '<div class="w g">' + r.msg + '</div>' : '') + (l.length ? '' : '<div class="w g">Every new review has an answer.</div>') + l.slice(0, 20).map(function(v){ var ok = who() === 'admin' || !!(W._gcMMReplyOk && W._gcMMReplyOk(v)), t = r.txt[v.id] != null ? r.txt[v.id] : s(v.replyDraft) || reply(v);
    return '<div class="c"><h3>' + esc(v.author || 'A customer') + '</h3><div class="m" aria-label="' + (+v.rating || 5) + ' stars" style="color:#b45309;font-size:20px;letter-spacing:2px">' + '★★★★★'.slice(0, +v.rating || 5) + '</div><div style="margin:6px 0 10px;overflow-wrap:anywhere">' + esc(v.text || 'Stars only, no words.') + '</div><label class="fl" for="gc-mp-rv-' + esc(v.id) + '">Your answer</label><textarea class="i" id="gc-mp-rv-' + esc(v.id) + '" data-rv="' + esc(v.id) + '" style="min-height:120px">' + esc(t) + '</textarea><button class="b p" style="margin-top:10px" data-m="rv" data-k="' + esc(v.id) + '" data-ok="' + (ok ? 1 : '') + '"' + (r.busy === v.id ? ' disabled' : '') + '>' + (r.busy === v.id ? 'One moment…' : ok ? 'Send the answer' : 'Save for an admin to approve') + '</button></div>'; }).join('') +
    '<button class="b" data-m="go" data-k="revfull">All reviews and requests</button>'; } };
function reply(v){ var f = s(v.author).split(/\s+/)[0] || 'there'; return (+v.rating || 0) >= 4 ? 'Thank you, ' + f + '! It was a pleasure working with you, and we are always here if you need anything. The GrayCo team' : 'Thank you for the feedback, ' + f + '. We are sorry we fell short. Please call our office at ' + X().B.phone + ' so we can make it right. The GrayCo team'; }
function sendReply(id, ok){ var r = top(), x = X(), t = s((D.getElementById('gc-mp-rv-' + id) || {}).value); if (!t) return; r.txt[id] = t; x.MK.put('reviews', { id: id, replyDraft: t }); jset('gc_mp_rv:' + email(), Object.assign({}, r.txt, (function(o){ o[id] = undefined; return o; })({}))); if (!ok) { x.MK.push(); r.msg = 'Saved. An admin approves it.' ; draw(); return; } if (!online()) { r.msg = 'The answer is kept on this phone. Send it when there is signal.'; draw(); return; }
  r.busy = id; draw(true); x.MK.push().then(function(){ return x.api('mkt', { op: 'review_reply', id: id, text: t }); }).then(function(j){ r.busy = 0; if (j && j.ok) { if (!j.posted) try { x.copyText(t); } catch (e) {} r.msg = j.posted ? 'The answer is on Google.' : 'Google is not connected yet, so the answer was copied. Paste it there.<a class="b p" style="margin-top:8px" target="_blank" rel="noopener" href="https://business.google.com/reviews">Open Google reviews</a>'; } else { r.msg = ''; toast('Not sent: ' + (s(j && j.error) || 'try again'), true); } x.MK.pull(true); draw(); }); }

/* ═══ QUICK LINKS (the CRM's one list: _gcGQL.all(), patches GQLINKS + MMTABS) ═══ */
var LG = [['google', 'Google'], ['meta', 'Facebook, Instagram, Meta'], ['web', 'Our own'], ['list', 'Other sites'], ['x', 'Added by us'], ['g2', 'More from Google']], G2 = { lsaleads: 1, kwp: 1, gmc: 1, gadsmgr: 1, gtag: 1 },   /* the ones hardly used come last */ K = { e: 0, form: '', msg: '', busy: 0, at: 0 };
function links(){ return W._gcGQL && W._gcGQL.all ? W._gcGQL.all() : []; }
function loadLinks(){ if (!X() || Date.now() - K.at < 60e3) return; K.at = Date.now(); api('mm_links').then(function(j){ if (j && j.ok) { W._gcGQL.keep(j.links); redraw('links'); } }); }
function lchange(c){ if (!online()) { K.msg = 'No signal. Change links when you have signal again.'; draw(true); return; } K.busy = 1; api('mm_links', { change: c }).then(function(j){ K.busy = 0; if (j && j.ok) { W._gcGQL.keep(j.links); K.form = ''; K.msg = ''; K.v = null; } else K.msg = s(j && j.error) || 'Not saved. Try again.'; if (el && top().p === 'links') draw(true); }); }
function lform(k, l, ask){ var v = K.v || {}; return '<div class="c">' + (ask ? '<h3>' + esc(l) + '</h3><div class="m">We do not have the address of our page yet. Open the page once, copy its address and paste it here.</div>' : '<label class="fl" style="margin-top:0" for="gc-mp-ln">Name</label><input class="i" id="gc-mp-ln" maxlength="40" value="' + esc(v.l != null ? v.l : l) + '">') +
  (k === '' || ask || v.url != null ? '<label class="fl" for="gc-mp-lu">Web address</label><input class="i" id="gc-mp-lu" type="url" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="https://" value="' + esc(v.url || '') + '">' : '') + (K.msg ? '<div class="w r" style="margin:10px 0 0">' + esc(K.msg) + '</div>' : '') +
  '<div class="two" style="margin-top:12px"><button class="b" data-m="lkno">Cancel</button><button class="b p" data-m="lksave" data-k="' + esc(k) + '" data-ask="' + (ask ? 1 : '') + '">Save</button></div></div>'; }
P.links = { t: 'Quick links', right: function(){ return '<button class="r" data-m="lked">' + (K.e ? 'Done' : 'Change') + '</button>'; }, draw: function(){
  var all = links(), h = '', star = all.filter(function(x){ return x.star && !x.hidden; }), row = function(x, i, l){
    if (K.form === 'k:' + x.k) return lform(x.k, x.l, !K.e && x.ask);
    if (!K.e) { var b = '<span class="x"><b>' + esc(x.l) + '</b><span class="m">' + esc(x.ask ? 'Add the address once' : x.act ? 'Here in the CRM' : x.soon ? 'Not set up yet' : '') + '</span></span><span class="ch">' + (x.act || x.ask ? '›' : '↗') + '</span>';
      return x.ask ? '<button class="row" data-m="lkask" data-k="' + esc(x.k) + '">' + b + '</button>' : x.act ? '<button class="row" data-m="go" data-k="web">' + b + '</button>' : '<a class="row" data-link="' + esc(x.k) + '" href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + b + '</a>'; }
    return '<div class="c" style="margin:0 0 8px' + (x.hidden ? ';opacity:.6' : '') + '"><h3>' + esc(x.l) + '</h3><div class="wrap" style="margin-top:8px"><button class="tg" data-m="lk" data-do="star" data-k="' + esc(x.k) + '" data-on="' + (x.star ? '' : 1) + '" aria-pressed="' + !!x.star + '">★ First</button><button class="tg" data-m="lkname" data-k="' + esc(x.k) + '">Rename</button>' + (i ? '<button class="tg" data-m="lkup" data-k="' + esc(x.k) + '" data-o="' + esc(l[i - 1].k) + '" aria-label="Move ' + esc(x.l) + ' up">Move up</button>' : '') + '<button class="tg" data-m="lk" data-do="hide" data-k="' + esc(x.k) + '" data-on="' + (x.hidden ? '' : 1) + '" aria-pressed="' + !!x.hidden + '">' + (x.hidden ? 'Show again' : 'Hide') + '</button></div></div>'; };
  if (K.msg && !K.form) h += '<div class="w r">' + esc(K.msg) + '</div>';
  if (K.form === 'new') h += '<h2>New link</h2>' + lform('', '', false); else if (K.e) h += '<button class="b p" data-m="lknew">Add a link</button><div class="m" style="margin:10px 2px">For everyone in marketing. Web addresses only, never a password or a key.</div>';
  if (!K.e && star.length) h += '<h2>First</h2><div class="lks">' + star.map(row).join('') + '</div>';
  LG.forEach(function(g){ var l = all.filter(function(x){ return (x.g === 'google' && G2[x.k] ? 'g2' : x.g) === g[0] && (K.e || !x.hidden && !x.star); }); if (l.length) h += '<h2>' + g[1] + '</h2>' + (K.e ? l.map(row).join('') : '<div class="lks">' + l.map(row).join('') + '</div>'); });
  return h ? h + (K.e || K.form ? '' : '<button class="b" data-m="lknew">Add a link</button>') : '<div class="c m">Getting the links…</div>'; }, back: function(){ if (K.form) { K.form = ''; K.msg = ''; K.v = null; return true; } if (K.e) { K.e = 0; return true; } return false; } };

P.host = { draw: function(){ return ''; } };

/* ── taps ── */
var pressT = 0, pressed = false;
function hold(e){ e.addEventListener('pointerdown', function(ev){ var t = ev.target.closest('[data-tile]'); pressed = false; clearTimeout(pressT); if (t) pressT = later(function(){ pressed = true; to({ p: 'edit' }); }, 600); }); ['pointerup', 'pointercancel', 'pointermove', 'scroll'].forEach(function(n){ e.addEventListener(n, function(ev){ if (n === 'pointermove' && Math.abs(ev.movementX) + Math.abs(ev.movementY) < 6) return; clearTimeout(pressT); }, true); }); e.addEventListener('contextmenu', function(ev){ if (ev.target.closest('[data-tile]')) ev.preventDefault(); }); }
var M = {
  back: function(){ back(); }, close: close, home: function(){ leaving(top()); R = [{ p: 'home' }]; draw(); },
  tab: function(b){ var k = b.getAttribute('data-k'); leaving(top()); if (k === 'home') return M.home(); if (top().p === k && R.length === 2) { el.querySelector('.bd').scrollTop = 0; if (k === 'gleads') loadLeads(true); return; } if (top().p === 'view') back(); R = [{ p: 'home' }]; if (k === 'more') { to({ p: 'more' }); return; } go(k); if (R[1]) R[1].p === 'host' && (R[1].tab = k); },
  go: function(b){ go(b.getAttribute('data-k')); }, p: function(b){ to({ p: b.getAttribute('data-k'), q0: b.getAttribute('data-q') }); }, job: function(b){ to({ p: 'photo', job: b.getAttribute('data-k'), n: 0 }); }, seejob: function(b){ var id = b.getAttribute('data-k'), x = X(); if (him() && x && x.VIEWS.mmphotos && W._gcMktActive && W._gcMktActive.one) { W._gcMktActive.one(id); to({ p: 'host', sec: 'mmphotos', k: '', ph: 1 }); } else try { W._gcPhotos.open(id); } catch (e) { warn(e); } },
  now: function(b){ var k = b.getAttribute('data-k'), w = b.getAttribute('data-w'); if (w === 'k') go(k); else if (w === 'p') to({ p: k }); else if (w === 'job') to({ p: 'photo', job: k, n: 0 }); else { count('posts'); to({ p: 'post', id: k, t: 'Post' }); } },
  tipoff: function(){ me().tip.off = 1; saveMe(); draw(true); }, pin: function(b){ var k = b.getAttribute('data-k'), p = me().pins; if (p[k]) delete p[k]; else p[k] = 1; me().hand = 1; saveMe(true); draw(true); }, swap: function(b){ to({ p: 'swap', i: +b.getAttribute('data-i') }); },
  swapto: function(b){ var m = me(), i = top().i, k = b.getAttribute('data-k'); delete m.pins[m.cur[i]]; m.cur[i] = k; m.pins[k] = 1; m.last = day(); m.hand = 1; saveMe(true); back(); },
  retry: function(b){ var x = Q.filter(function(y){ return y.id === b.getAttribute('data-k'); })[0]; if (x) { x.err = ''; qput(x).then(run); draw(true); } }, rejob: function(b){ var id = top().q0, x = Q.filter(function(y){ return y.id === id; })[0]; if (x) { x.job = b.getAttribute('data-k'); x.err = ''; qput(x).then(run); } back(); }, send: function(){ run(); },
  again: function(){ var r = top(); r.sent = ''; r.id = ''; r.on = 0; d = null; dU = ''; draw(); }, anew: function(){ savePost(false, true); }, pedit: function(){ d.edit = 1; draw(); }, nopic: function(){ nopic(); dsave(); draw(true); }, scrub: function(){ d.caption = X().C.scrub(d.caption, d.addr); dsave(); draw(true); }, write: write, net: function(b){ var k = b.getAttribute('data-k'); if (d.nets[k]) delete d.nets[k]; else d.nets[k] = 1; dsave(); draw(true); }, psend: function(){ savePost(true); }, psave: function(){ savePost(false); },
  pmore: function(){ var f = X().newPostForm(d.job ? 'job' : 'blank', { id: d.id, title: d.title || 'Post', caption: d.caption, photoRef: d.ref, jobId: d.job, jobAddresses: d.addr, nf: !!d.nets.facebook, ni: !!d.nets.instagram, ng: !!d.nets.gbp, schedule: d.at }); to({ p: 'host', sec: 'social', k: 'social', form: f }); },
  pjob: function(b){ useJob(b.getAttribute('data-k')); R.pop(); draw(); }, ppics: function(b){ to({ p: 'pickpic', job: d.job, add: b.getAttribute('data-add') ? 1 : 0 }); }, ppick: function(b){ useJob(d.job, b.getAttribute('data-k'), top().add); R.pop(); draw(); },
  lgood: function(b){ answer(b.getAttribute('data-k'), 'good'); }, lbad: function(b){ answer(b.getAttribute('data-k'), 'bad', b.getAttribute('data-w')); }, lwhy: function(b){ still(320); L.why = b.getAttribute('data-k'); draw(true); }, lundo: function(b){ undo(b.getAttribute('data-k')); }, lrated: function(b){ setRated(b.getAttribute('data-k')); }, lopen: function(b){ var id = b.getAttribute('data-k'); Q.forEach(function(x){ if (x.lead === id) x.hold = 0; }); later(run, 0); return true; }, lagain: function(){ loadLeads(true); },
  rv: function(b){ sendReply(b.getAttribute('data-k'), !!b.getAttribute('data-ok')); },
  lked: function(){ K.e = K.e ? 0 : 1; K.form = ''; K.msg = ''; draw(true); }, lknew: function(){ K.form = 'new'; K.v = { url: '' }; K.msg = ''; top().y = 0; draw(); }, lkno: function(){ K.form = ''; K.msg = ''; K.v = null; draw(true); }, lkask: function(b){ K.form = 'k:' + b.getAttribute('data-k'); K.v = { url: '' }; K.msg = ''; draw(true); }, lkname: function(b){ K.form = 'k:' + b.getAttribute('data-k'); K.v = {}; K.msg = ''; draw(true); },
  lksave: function(b){ var k = b.getAttribute('data-k'), n = D.getElementById('gc-mp-ln'), u = D.getElementById('gc-mp-lu'); K.v = { l: n ? n.value : null, url: u ? s(u.value) : null }; if (b.getAttribute('data-ask')) lchange({ do: 'url', k: k, url: s(u.value) }); else if (!k) lchange({ do: 'add', l: s(n.value), url: s(u.value) }); else lchange({ do: 'name', k: k, l: s(n.value) }); },
  lk: function(b){ lchange({ do: b.getAttribute('data-do'), k: b.getAttribute('data-k'), on: !!b.getAttribute('data-on') }); }, lkup: function(b){ var l = links().map(function(x){ return x.k; }), i = l.indexOf(b.getAttribute('data-k')), o = l.indexOf(b.getAttribute('data-o')); l.splice(i, 1); l.splice(o, 0, b.getAttribute('data-k')); lchange({ do: 'order', keys: l }); }
};
function click(ev){ var b = ev.target.closest('[data-m]'); if (!b) { if (host && host.contains(ev.target)) later(follow, 30); return; } if (pressed) { pressed = false; ev.preventDefault(); return; } var f = M[b.getAttribute('data-m')]; if (!f) return; if (f(b) !== true) ev.preventDefault(); }
function change(ev){ var t = ev.target, c = t.getAttribute && t.getAttribute('data-c'); if (c === 'shot') { if (t.files && t.files.length) { shots(t.getAttribute('data-job'), t.files); } } else if (c === 'ppic') { if (t.files && t.files[0]) postPic(t.files[0]); } else if (t.id === 'gc-mp-at' && d) { d.at = t.value; dsave(); } else if (host && host.contains(t)) { later(follow, 30); } }
W.addEventListener('change', function(ev){ var t = ev.target, k = el && host && t && t.getAttribute && host.contains(t) && t.getAttribute('data-mka-add'); if (!k || !t.files || !t.files.length) return; ev.stopImmediatePropagation(); shots(k, t.files); }, true);   /* Active jobs, Add photos: the same way up as Take photos (kept without signal) */
var iT = 0;
function input(ev){ var t = ev.target; if (t.id === 'gc-mp-q') { top().q = t.value; clearTimeout(iT); iT = later(function(){ if (el) draw(); }, 180); } else if (t.id === 'gc-mp-cap' && d) { d.caption = t.value; clearTimeout(iT); iT = later(dsave, 400); } else if (t.getAttribute('data-rv')) { top().txt[t.getAttribute('data-rv')] = t.value; jset('gc_mp_rv:' + email(), top().txt); } }

/* ── start: the marketing sign-in and the Marketing Manager position land on it; an admin gets it when he opens Marketing ── */
var n0 = 0, me0 = '', auto = false;
(function boot(){
  try {
    wrap(); wrapTabs();
    var e = email(); if (el && (!e || e !== me0)) { el.remove(); el = null; host = null; auto = false; D.documentElement.classList.remove('gc-mp-on', 'gc-mp-un'); }
    if (e !== me0) { me0 = e; ME = null; Q = []; J = { list: null, at: 0, busy: 0 }; T = { list: null, at: 0 }; L.list = null; L.did = {}; L.stay = {}; L.at = 0; auto = false; dismissed = false; d = null; }
    if (e && !auto && X() && D.body && on() && him()) { auto = true; X().MK.on(function(){ adopt(); if (el && /^(home|posts|reviews)$/.test(top().p)) redraw(top().p); }); open(); }
    if (el && !on()) close();
  } catch (x) { warn(x); }
  later(boot, ++n0 < 60 ? 250 : 1500);   /* this phone only: nothing is asked from the cloud here */
})();
W.addEventListener('gc-mm-data', function(){ if (el && /^(pickjob|pickpic)$/.test(top().p)) redraw(top().p); });
W._gcMktPhone = { meet: function(){ if (el && top().p === 'home') redraw('home'); } /* patch MKTMEET */, open: open, close: close, go: go, back: back, feats: function(){ return feats().map(function(k){ return { k: k, l: F[k].l, g: F[k].g, sec: F[k].sec || '' }; }); }, state: function(){ return { on: on(), who: who(), open: !!el, page: el ? top().p : '', sec: el && top().p === 'host' ? X().UI.sec : '', depth: R.length, cur: me().cur, pins: me().pins, queue: Q.length, leads: leads().length, calm: Math.max(0, calm - Date.now()) }; } };
})(window, document);
</script><!-- /MKTPHONE -->
