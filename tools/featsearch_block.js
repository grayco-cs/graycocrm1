/* __GC_PATCH_FEATSEARCH__ — find a feature from the top search box; a one-button settings card is the button (tools/patch_FEATSEARCH.py).
   Owner 12/10: "I want to be able to search different features up here. I can't find team roles." · "Well actually, just make the entire
   bubble a button, and no Open button on the right. Just click it and it opens." · "The ones with multiple buttons can still have them."
   1. The top search box (#_masterSearch) gets a "Features & settings" group: every ⚙ Admin settings section and row, every Admin card
      (📟 On call, 📺 TVs, 🗄 Year-end archive …), every tab on this person's left menu and every item on this person's 💎 menu — matched
      by its title, its description and a few added words ("team roles" → 👥 Team roles / 👑 Owner 1 / Owner 2 / 🦺 Safety
      Coordinator; "phones" → 📱 Text alerts to cell phones …). Picking one opens it: its tab or page, then the card / row itself.
      Built at run time from what this person's screens show (the Admin settings list, the Admin cards once drawn, the left menu, the 💎
      menu), so a new card is found without touching this list. Gated by role like the screens themselves: the Admin settings and cards
      only when ⚙ Admin opens for this person (W._gcAdmCanOpen — by role, never by name); the left menu and 💎 items as this person sees them.
   2. A settings card with a colored left edge whose only control is one Open-style button (Open / See / Set / Go / Edit) becomes the
      button: pointer, hover / focus look, Enter / Space, role="button"; the lone button is hidden and the card presses it, so it opens
      exactly what it opened before. Cards with several controls (📺 TVs, 🗄 Year-end archive, 🏁 Team goals) keep them, on the right.
      The same for a ⚙ Admin settings row whose only control is its Open / Go › button.
   Reads only; writes nothing to the cloud; no timers that reach the cloud.
   Console: _gcFeatSearch.find('team roles'), .open(entry), .cards(), .scan() */
(function(){
if (window._gcFeatSearch) return;
var W = window, D = document;
function s(v){ return v == null ? '' : String(v); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function clean(t){ return s(t).replace(/\s+/g, ' ').trim(); }
/* a title without its leading icon(s) / counts: "▦ Products (3141)" → "Products" */
function bare(t){ return clean(t).replace(/^[^A-Za-z0-9]+/, '').replace(/\s*\(\d[\d,]*\)\s*$/, '').trim(); }
function iconOf(t){ var m = /^([^A-Za-z0-9\s]+)\s*/.exec(clean(t)); return m ? m[1] : ''; }
function canAdmin(){ try { return !!(W._gcAdmCanOpen && W._gcAdmCanOpen()); } catch (e) { return false; } }
function view(){ try { return W._gcAdm && W._gcAdm.state ? s(W._gcAdm.state().view) : ''; } catch (e) { return ''; } }
function who(){ var e = ''; try { e = low(W._crm && W._crm.user && W._crm.user.email); } catch (x) {} var v = ''; try { v = W._gcVAS && W._gcVAS.active && W._gcVAS.active() ? 'vas' : ''; } catch (x) {} return e + '|' + v; }
function later(f, ms){ return setTimeout(f, ms); }   /* local waits only — nothing here reaches the cloud */

/* ── the words people use for a feature (added to its title and description) ── */
var SYN = [
  [/^away\b/, 'away vacation out of office out of town auto reply auto replies autoreply auto-reply automatic reply holiday time off cover covering gmail google notifications'],   /* patch FINDAWAY */
  [/^payroll settings/, 'paid through pay schedule paydays payday pay days last day paid'],   /* patch FINDALL */
  [/^phone notifications/, 'push notifications notification alerts phone bell'],
  [/^connect google/, 'google gmail connect reconnect link email e-mail account calendar drive sign in'],
  [/^my email/, 'email e-mail emails mail gmail inbox'],
  [/^quick add|^(?:job )?expenses/, 'receipt receipts expense expenses cost scan'],
  [/^timesheets?|^time clock/, 'hours time clock timesheet timesheets'],
  [/^team roles/, 'team roles roles owner 1 owner 2 owners owner seats seat safety coordinator senior pm apm assistant pm job teams titles who does what positions'],
  [/^team & positions|^positions\b/, 'roles positions permissions access what each role can do job titles team roles'],
  [/^owner 1 \/ owner 2|^safety coordinator/, 'team roles roles owners owner seats seat'],
  [/owners & executives/, 'owners executives general manager gm roles admins'],
  [/team & sign-in/, 'employees staff people team users roles sign in login permissions'],
  [/team access/, 'sign in login logins passwords accounts users access permissions'],
  [/show \/ hide tabs|tabs per person/, 'permissions tabs menu access hide per person'],
  [/^employees/, 'employees staff people team users add employee hire roles'],
  [/view the crm as/, 'view as impersonate see what they see permissions'],
  [/text alerts to cell phones/, 'phones phone cell mobile sms texts text alerts notifications'],
  [/call order/, 'phones phone calls ring order who answers'],
  [/local text numbers/, 'phones phone numbers sms twilio'],
  [/^tvs\b|office tv|lobby/, 'tv tvs television screens lobby scoreboard office tv front room back office'],
  [/on call/, 'on call oncall after hours emergency paging rotation pager'],
  [/year-end archive/, 'archive year end yearly download closed jobs records'],
  [/schedule templates/, 'schedule calendar templates template'],
  [/templates/, 'templates template'],
  [/vehicles/, 'trucks fleet cars gas cards mileage vehicles'],
  [/e-mail & chat history/, 'email emails mail gmail chat history messages routing'],
  [/customer features by job type/, 'automation automations defaults job type features portal customer'],
  [/sub availability/, 'subs busy days conflicts double booked availability schedule'],
  [/company goal|team goals/, 'goal goals revenue target tv'],
  [/maintenance plans/, 'maintenance care plans subscription'],
  [/permit/, 'permits inspections city templates'],
  [/who gets alerts|notifications/, 'alerts notifications who gets'],
  [/pay structures|payroll/, 'pay payroll wages salary'],
  [/integrations/, 'integrations connect apps companycam quickbooks twilio google'],
  [/password/, 'password sign in login'],
  [/automations/, 'automations automatic auto'],
  [/backups/, 'backup backups restore export import data']
];
function synFor(t){ var x = low(bare(t)), out = []; SYN.forEach(function(p){ if (p[0].test(x)) out.push(p[1]); }); return out.join(' '); }

/* ── where features come from ───────────────────────────────────────────────── */
/* 1. ⚙ Admin settings (the hub): its sections and their rows — the list this person's own hub draws */
var EXTRA = [   /* the seats inside 👥 Team roles (the section draws them; the search goes straight to them) */
  { sec: 'pmg', ic: '👑', t: 'Owner 1 / Owner 2 seats', d: 'Who is Owner 1 and Owner 2 (owner texts and calls) — in 👥 Team roles', find: /owner 1 \/ owner 2/i },
  { sec: 'pmg', ic: '🦺', t: 'Safety Coordinator seat', d: 'Who gets the safety alerts — in 👥 Team roles', find: /safety coordinator/i },
  { sec: 'pmg', ic: '⭐', t: 'Senior PM', d: 'The company’s lead PM — in 👥 Team roles', find: /senior pm/i }
];
function hubEntries(){
  if (!canAdmin() || !W._gcAdm || typeof W._gcAdm.sections !== 'function') return [];
  var out = [], secs = []; try { secs = arr(W._gcAdm.sections()); } catch (e) { return []; }
  secs.forEach(function(x){
    if (!x || !x.id) return;
    out.push({ kind: 'sec', sec: x.id, ic: x.ic || '⚙', t: x.title, d: x.d || '', where: '⚙ Admin → Admin settings' });
    arr(x.rows).forEach(function(r, i){ if (!r || !r.t || !r.have) return; out.push({ kind: 'row', sec: x.id, i: i, ic: x.ic || '⚙', t: r.t, d: [r.d, r.w].filter(Boolean).join(' · '), where: '⚙ Admin settings → ' + x.title }); });
  });
  var have = {}; secs.forEach(function(x){ if (x) have[x.id] = x; });
  EXTRA.forEach(function(e){ if (have[e.sec]) out.push({ kind: 'sec', sec: e.sec, ic: e.ic, t: e.t, d: e.d, find: e.find, where: '⚙ Admin settings → ' + have[e.sec].title }); });
  return out;
}
/* 2. the cards drawn on a page (⚙ Admin's 📟 On call, 📺 TVs …): what this person's pages showed, by their own titles (a new card is
      found once its page was drawn), plus the cards ⚙ Admin is known to draw (only when ⚙ Admin opens for this person). */
var SEED = [
  ['🎯 Company goal', 'set the yearly revenue goal'], ['🏁 Team goals', 'this month, on the 📺 office TV'], ['📺 TVs', 'back office and front room screens'],
  ['📟 On call', 'after-hours emergency paging (the rotation)'], ['🚚 Vehicles & gas', 'trucks, gas cards, mileage, oil / registration / insurance reminders'],
  ['📋 Permit & inspection templates', 'per city'], ['🗓 Sub availability', 'subs mark their busy days in the sub portal'],
  ['⚡ Customer features by job type', 'what every new job starts with — e-mails, documents, portal, alerts — by job type'],
  ['🗓 Schedule templates', 'picked by a person when making a job’s schedule'], ['🗄 Year-end archive', 'one file per year of every job closed that year'],
  ['💬 E-mail & chat history', 'every e-mail with a customer, adjuster, sub or GC lands on its job'], ['🛠 Maintenance plans', 'the plans offered in the customer portal']
];
var CARDS = {};   /* title → { t, d, view } */
function cardEntries(){
  var out = [], adm = canAdmin();
  Object.keys(CARDS).forEach(function(k){ var c = CARDS[k]; if (c.view === 'admin' && !adm) return; out.push({ kind: 'card', t: c.t, d: c.d, view: c.view, ic: iconOf(c.t), where: c.view === 'admin' ? '⚙ Admin' : 'the ' + c.view + ' page' }); });
  if (adm) SEED.forEach(function(x){ if (!CARDS[x[0]]) out.push({ kind: 'card', t: x[0], d: x[1], view: 'admin', ic: iconOf(x[0]), where: '⚙ Admin' }); });
  return out;
}
/* 3. the left menu: the tabs this person's menu shows */
function navButtons(){
  var nav = D.querySelector('aside nav') || D.querySelector('aside'); if (!nav) return [];
  return Array.prototype.filter.call(nav.querySelectorAll('button'), function(b){ return b.offsetParent !== null && !b.closest('#gc-navsearch-wrap') && bare(b.textContent).length > 1; });
}
function tabEntries(){ return navButtons().map(function(b){ var t = clean(b.textContent).replace(/\s*\(\d[\d,]*\)\s*$/, ''); return { kind: 'tab', t: bare(t), ic: iconOf(t), d: '', where: 'Left menu' }; }); }
/* __GC_PATCH_SEARCHHIDE__: the pages kept out of the menu (patch MENUTIDY) that this person may open */
var HID = { quickadd: ['⚡', 'Quick Add'], payments: ['💳', 'Payments'], forms: ['📄', 'Forms & Docs'], mastercrm: ['🏗', 'Large Job CRMs'], scopes: ['📋', 'Scopes'], sitebook: ['📒', 'Site Book'] };
function hiddenEntries(){ var T = W._gcTidy; if (!T || typeof T.off !== 'function') return []; return Object.keys(HID).filter(function(id){ return T.off(id) && (typeof W._gcViewAllowed !== 'function' || !!W._gcViewAllowed(id)); }).map(function(id){ return { kind: 'page', id: id, t: HID[id][1], ic: HID[id][0], d: '', where: 'Page' }; }); }
/* 4. the 💎 menu: the items this person's own menu lists (read from the menu itself — its rules decide who sees what) */
var HUB = { who: null, items: [] };
function readHub(p){ if (!p) return []; return Array.prototype.map.call(p.querySelectorAll('.gc-hub-item'), function(el){ var l = clean(el.getAttribute('data-label') || '') || bare(el.textContent); var ic = ''; var i = el.querySelector('.gc-hub-icon'); if (i) ic = clean(i.textContent); else ic = iconOf(clean(el.textContent)); return { label: l, ic: ic }; })
  .filter(function(x){ return x.label && !/^sign out/i.test(x.label); }); }
function hubItems(){
  var w = who(); if (HUB.who === w && HUB.items.length) return HUB.items;
  var p = D.querySelector('.gc-hub-panel');
  if (p && p.isConnected) { HUB.items = readHub(p); HUB.who = w; return HUB.items; }
  if (typeof W._gcToggleHub !== 'function' || typeof W._gcCloseHub !== 'function') return [];
  try { W._gcToggleHub(); p = D.querySelector('.gc-hub-panel'); HUB.items = readHub(p); HUB.who = w; } catch (e) {}   /* drawn and taken down in the same moment: never on screen */
  try { W._gcCloseHub(); } catch (e) {}
  return HUB.items;
}
D.addEventListener('gc-hub-open', function(e){ var p = e && e.detail && e.detail.panel; later(function(){ if (p && p.isConnected) { HUB.items = readHub(p); HUB.who = who(); } }, 450); });
function diamondEntries(){ return hubItems().map(function(x){ return { kind: 'hub', t: x.label, ic: x.ic || '💎', d: '', where: '💎 menu' }; }); }

/* patch FINDAWAY: 5. windows that open from a small button somewhere: found by their own name and opened directly */
function actEntries(){
  var out = [], adm = false; try { adm = !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) {}
  if (W._gcAway && W._gcAway.open) out.push({ kind: 'act', act: 'away', ic: adm ? '🏖' : '🔔', t: adm ? 'Away & phone notifications' : 'Phone notifications', d: adm ? 'Out of office: who covers, the Gmail auto-reply, notifications' : 'Notifications on this phone', where: '💎 menu' });
  if (adm && W._gcConnectGoogleCal) out.push({ kind: 'act', act: 'google', ic: '🔗', t: 'Connect Google (Gmail)', d: 'Link your own Gmail to the CRM', where: '🏖 Away' });
  if (W._gcMyEmail && W._gcMyEmail.open) { var can = true; try { can = typeof W._gcMyEmail.can !== 'function' || !!W._gcMyEmail.can(); } catch (e) { can = false; } if (can) out.push({ kind: 'act', act: 'mail', ic: '✉', t: 'My email', d: 'Your Gmail in the CRM', where: '💎 menu' }); }
  if (W._gcBestTimes && W._gcBestTimes.can && W._gcBestTimes.can()) out.push({ kind: 'act', act: 'besttime', ic: '📣', t: 'Best times to post', d: 'When to post on Facebook, Instagram and Google, from our own numbers', where: '📣 Marketing' });   /* patch BESTTIME */
  if (W._gcEstBring && W._gcEstBring.can && W._gcEstBring.can()) out.push({ kind: 'act', act: 'estpdf', ic: '📐', t: 'Add a PDF or text (new estimate)', d: 'Import, upload or paste an estimate or a scope; it is read into our estimate', where: '📐 Estimates' });   /* patch ESTPASTE */
  if (W._gcMktMeet && W._gcMktMeet.next()) out.push({ kind: 'act', act: 'mktmeet', ic: '📣', t: 'Marketing meetings', d: 'The 1st and 15th: the next one, its notes, every day of the year', where: '📅 Schedule' });   /* patch MKTMEET */
  if (W._gcQDraw && W._gcQDraw.can()) out.push({ kind: 'act', act: 'qdraw', ic: '🎉', t: 'Customer drawing', d: 'Every quarter: the prize, who is in, draw the winner (giveaway, contest, promotion)', where: '📣 Marketing' });   /* patch QDRAW */
  return out;
}
/* patch FINDALL: 6. the pages inside a page, read from the page's own list (its own rule says who sees them) */
function onMenu(re){ return navButtons().some(function(b){ return re.test(bare(b.textContent)); }); }
function partEntries(){
  var out = [], P = W.__GC_PAY, put = function(kind, part, t, d, where){ out.push({ kind: 'part', page: kind, part: part, ic: iconOf(t) || '▸', t: bare(t), d: d || '', where: where }); };
  try { if (onMenu(/^GrayCo Systems/i) && W._gcSys && W._gcSys.tileList) arr(W._gcSys.tileList()).forEach(function(x){ put('systems', x.k, x.ic + ' ' + x.b, x.d, '🧭 GrayCo Systems'); }); } catch (e) {}
  try { if (P && P.canSee && P.canSee() && W._gcOpenPayrollTab) [['adp', '🏦 ADP hand-off', 'payroll file for ADP, server payroll drafts'], ['subrun', '🧾 Sub check run', 'pay subs, sub checks, print checks'], ['run', '💵 Run Payroll', 'paychecks, hours'], ['approvals', '✅ Payroll approvals', 'approve payroll'],
    ['employees', '👥 Payroll employees', 'pay rate, salary, direct deposit'], ['withholding', '🏛 Withholding & Taxes', 'payroll tax, w-4'], ['settings', '⚙ Payroll settings', 'paid through, pay schedule, paydays']].concat(P.isAdmin && P.isAdmin() ? (W._gcF941Render ? [['f941', '🧾 Form 941', 'quarterly payroll tax']] : []).concat(W._gcMsTaxRender ? [['mstax', '🏛 MS contractor tax', 'Mississippi']] : []) : [])
      .forEach(function(x){ put('payroll', x[0], x[1], x[2], '💵 Payroll'); }); } catch (e) {}
  try { if (onMenu(/^Accounting/i) && W._gcAcctUI && W._gcAcctUI.nav) W._gcAcctUI.nav().forEach(function(n){ if (n[0] !== 'home') put('acct', n[0], n[0] === 'tools' ? '🧰 Accounting tools' : n[0] === 'match' ? '✅ Match (bank and bills)' : n[1], { pnl: 'P&L, income statement', in: 'deposits, customer payments', out: 'bills, checks', match: 'bank statement, duplicates, wrong job' }[n[0]] || '', '📊 Accounting'); }); } catch (e) {}
  try { if (onMenu(/^Marketing/i) && W._gcMkt && W._gcMkt.secs) W._gcMkt.secs().forEach(function(x){ put('mkt', x.id, x.ic + ' ' + (/^(dashboard|google|approvals)$/.test(x.id) ? 'Marketing: ' : '') + x.l, x.d, '📣 Marketing'); }); } catch (e) {}
  if (W._gcTrain && W._gcTrain.open) put('train', '', '🎓 Training', 'guides, videos, how to, certificates', '💎 menu');
  return out;
}
function openPart(x){
  if (x.page === 'systems') { W._gcSys.tileOpen(x.part); return; }
  if (x.page === 'payroll') { W._gcOpenPayrollTab(x.part); return; }
  if (x.page === 'mkt') { W._gcMkt.open(x.part); return; }
  if (x.page === 'train') { W._gcTrain.open(); return; }
  if (x.page === 'acct') { W._setView('taxcenter'); waitFor(function(){ return D.getElementById('gck-root') && W._gcAcctUI.go(x.part) ? 1 : 0; }, 10000, function(v){ if (!v) note(x.t + ' did not open.'); }); }
}
/* estimates: from this computer's own copy, read when the box is used (at most once in 5 minutes); admins and the office */
var EST = { at: 0, l: [] };
function readEst(){ if (!canAdmin() || Date.now() - EST.at < 3e5 || typeof W.idbGet !== 'function') return; EST.at = Date.now();
  try { Promise.resolve(W.idbGet('estimates')).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = []; } } EST.l = arr(v).filter(function(e){ return e && e.id && !e.deleted && !e.archived && !(W._gcIsTombstoned && W._gcIsTombstoned('estimates', e.id)); }); }, function(){}); } catch (e) {} }
D.addEventListener('focusin', function(e){ var t = e.target; if (t && t.closest && t.closest('#_masterSearch')) readEst(); });
function estHits(q){
  if (!canAdmin() || !EST.l.length || q.length < 3 || !W._gcHit) return [];
  var C0 = W._gcCo; return EST.l.filter(function(e){ try { if (C0 && C0.filter() !== 'all' && !C0.pass(e, 'est')) return false; } catch (x) {} return W._gcHit([e.name, e.title, e.projectName, e.client, e.customer, e.address, e.num, e.number, e.estNum].filter(function(v){ return typeof v === 'string' || typeof v === 'number'; }).join(' '), q); }).slice(0, 6)
    .map(function(e){ return { type: 'estimate', group: 'Estimates', icon: '📐', label: s(e.name || e.title || e.projectName || e.client || 'Estimate'), detail: [s(e.client), s(e.address), e.status ? 'Status: ' + s(e.status) : ''].filter(Boolean), feat: { kind: 'est', id: e.id, t: 'The estimate' } }; });
}
var ACT = { qdraw: function(){ W._gcQDraw.open(); }, estpdf: function(){ W._gcEstBring.open(); }, away: function(){ W._gcAway.open(); }, google: function(){ W._gcConnectGoogleCal('away'); }, mail: function(){ W._gcMyEmail.open(); }, besttime: function(){ W._gcBestTimes.open(); }, mktmeet: function(){ W._gcMktMeet.open(W._gcMktMeet.next().id); } };
/* FINDALL: the words the left menu's own search knows for a tab ("billing" → Invoices) */
function aliasFor(x){ if (x.kind !== 'tab' && x.kind !== 'page') return ''; var t = low(bare(x.t)), h = arr(W._gcTabIndex).filter(function(i){ return low(i.label) === t || (i.id === 'todo' && /^to-?do/.test(t)); })[0]; return h ? arr(h.aliases).join(' ') : ''; }
function all(){
  var out = [], seen = {};
  [actEntries, hubEntries, cardEntries, tabEntries, partEntries, hiddenEntries, diamondEntries].forEach(function(f){ var l = []; try { l = f(); } catch (e) {} l.forEach(function(x){
    var k = low(bare(x.t)) + (x.find ? '|' + x.find : ''); if (!k || seen[k]) return; seen[k] = 1; x.syn = synFor(x.t) + ' ' + aliasFor(x); out.push(x); }); });
  return out;
}

/* ── matching ───────────────────────────────────────────────────────────────── */
var STOP = { the: 1, a: 1, an: 1, to: 1, of: 1, for: 1, and: 1, '&': 1, my: 1, in: 1, on: 0 };
function has(hay, tok, word){
  if (word) return new RegExp('(^|[^a-z0-9])' + tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(hay);
  if (hay.indexOf(tok) >= 0) return true;
  return tok.length > 3 && /s$/.test(tok) && hay.indexOf(tok.slice(0, -1)) >= 0;
}
function find(q){
  q = low(clean(q)); if (q.length < 2) return [];
  var toks = q.split(/\s+/).filter(function(t){ return t && !STOP[t]; }); if (!toks.length) return [];
  var short = q.length < 3, res = [];
  all().forEach(function(x){
    var T = low(bare(x.t)), S = low(x.syn), A = T + ' ' + S + ' ' + low(x.d) + ' ' + low(x.where);
    if (!toks.every(function(t){ return has(short ? T + ' ' + S : A, t, short); })) return;
    var sc = T === q ? 160 /* FINDALL: its whole name */ : T.indexOf(q) === 0 ? 120 : T.indexOf(q) >= 0 ? 100 : toks.every(function(t){ return has(T, t); }) ? 85 : (' ' + S + ' ').indexOf(' ' + q + ' ') >= 0 ? 75 : toks.every(function(t){ return has(T + ' ' + S, t); }) ? 60 : 30;
    sc += { act: 8, part: 5, sec: 6, card: 6, row: 4, tab: 3, hub: 2 }[x.kind] || 0;
    if (x.find) sc += 1;
    res.push({ x: x, sc: sc });
  });
  res.sort(function(a, b){ return b.sc - a.sc || a.x.t.length - b.x.t.length; });
  return res.map(function(r){ return r.x; });
}
/* the top search box: the feature hits go on top, under their own heading */
function merge(hits, q){
  hits = arr(hits); var f = []; try { f = find(q); } catch (e) { f = []; }
  var es = []; try { es = estHits(low(clean(q))); } catch (e) {}   /* FINDALL */
  if (es.length) { hits.forEach(function(h){ if (h && !h.group) h.group = 'Jobs, people & records'; }); hits = hits.concat(es); }
  if (!f.length) return hits;
  f = f.slice(0, hits.length ? 6 : 12).map(function(x){
    var d = clean(x.d); if (d.length > 150) d = d.slice(0, 147) + '…';
    return { type: 'feature', group: 'Features & settings', icon: x.ic || '⚙', label: bare(x.t), detail: [d, x.where].filter(Boolean), feat: x };
  });
  hits.forEach(function(h){ if (h && !h.group) h.group = 'Jobs, people & records'; });
  return f.concat(hits);
}

/* ── opening one ────────────────────────────────────────────────────────────── */
function waitFor(fn, ms, done){ var t0 = Date.now(); (function poll(){ var v = null; try { v = fn(); } catch (e) {} if (v || Date.now() - t0 > ms) { done(v || null); return; } later(poll, 120); })(); }
function flash(el){ if (!el) return; try { el.scrollIntoView({ block: 'center' }); } catch (e) {} el.classList.add('gcfs-flash'); later(function(){ el.classList.remove('gcfs-flash'); }, 1800); }
function note(t){ try { if (W._gcFoNote) { W._gcFoNote(t, 'warn'); return; } if (W.GC && W.GC.toast) { W.GC.toast(t, 'warn'); return; } } catch (e) {} }
function go(v){ if (view() !== v && typeof W._setView === 'function') { try { W.__GC_USER_NAV__ = true; later(function(){ W.__GC_USER_NAV__ = false; }, 1500); } catch (e) {} W._setView(v); } }
function cardEl(title){
  var m = D.querySelector('main'); if (!m) return null; var t = clean(title), hit = null;
  Array.prototype.some.call(m.querySelectorAll('div > span:first-child > b:first-child'), function(b){ if (clean(b.textContent) === t) { hit = b.parentElement.parentElement; return true; } return false; });
  return hit;
}
function open(x){
  if (!x) return false;
  later(function(){   /* after this click is over (the windows that close on a click outside would take it for one) */
    if (x.kind === 'sec' || x.kind === 'row') {
      if (!canAdmin() || !W._gcAdm) return;
      W._gcAdm.open(x.sec);
      waitFor(function(){ return D.querySelector('#gc-adm-hub [data-adm-open="' + x.sec + '"]'); }, 9000, function(box){
        if (!box) { note('Could not open ⚙ Admin settings right now.'); return; }
        if (x.kind === 'row') {
          var key = x.sec + ':' + x.i, b = box.querySelector('[data-adm-go="' + key + '"]'), row = box.querySelector('[data-adm-entry="' + key + '"]');
          if (b && !b.disabled) { b.click(); return; }
          flash(row); return;
        }
        if (x.find) {
          var pick = function(){ var bx = D.querySelector('#gc-adm-hub [data-adm-open="' + x.sec + '"]'), h = null; if (!bx) return null;
            Array.prototype.some.call(bx.querySelectorAll('h4,b,summary'), function(e){ if (x.find.test(e.textContent)) { h = e; return true; } return false; }); return h ? (h.closest('.gcsf') || h) : null; };
          waitFor(pick, 4000, function(h){ flash(h || box);
            later(function(){ if (h && h.isConnected) return; var h2 = pick(); if (h2) flash(h2); }, 900); });   /* the section draws itself again once its data is in */
          return; }
        flash(box);
      });
      return;
    }
    if (x.kind === 'card') {
      if (x.view === 'admin' && !canAdmin()) return;
      go(x.view);
      waitFor(function(){ return cardEl(x.t); }, 10000, function(c){
        if (!c) { note(bare(x.t) + ' is not on this page right now.'); return; }
        scan(); flash(c);
        if (c.classList.contains('gcfs-card')) activate(c); else { var f = c.querySelector('button,select,input'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {} }
      });
      return;
    }
    if (x.kind === 'act') { try { ACT[x.act](); } catch (e) { note('Could not open ' + x.t + ' right now.'); } return; }   /* FINDAWAY */
    if (x.kind === 'part') { try { openPart(x); } catch (e) { note('Could not open ' + x.t + ' right now.'); } return; }   /* FINDALL */
    if (x.kind === 'est') { try { if (W._gcEST3 && W._gcEST3.open) W._gcEST3.open(x.id); else W._gcOpenEstimateObj(x.id); } catch (e) { go('estimates'); } return; }
    if (x.kind === 'page') { if (typeof W._setView === 'function') W._setView(x.id); return; }   /* SEARCHHIDE */
    if (x.kind === 'tab') {
      var t = low(bare(x.t)), b = navButtons().filter(function(n){ return low(bare(n.textContent)) === t; })[0];
      if (b) { try { W.__GC_USER_NAV__ = true; later(function(){ W.__GC_USER_NAV__ = false; }, 1500); } catch (e) {} b.click(); }
      return;
    }
    if (x.kind === 'hub') {
      var p = D.querySelector('.gc-hub-panel'); if (!(p && p.isConnected) && typeof W._gcToggleHub === 'function') W._gcToggleHub();
      waitFor(function(){ var pp = D.querySelector('.gc-hub-panel'); if (!pp) return null; return Array.prototype.filter.call(pp.querySelectorAll('.gc-hub-item'), function(el){ return clean(el.getAttribute('data-label') || '') === x.t || bare(el.textContent) === bare(x.t); })[0] || null; }, 1500, function(it){
        if (it) it.click(); else { try { W._gcCloseHub && W._gcCloseHub(); } catch (e) {} note(bare(x.t) + ' is not on your 💎 menu right now.'); }
      });
    }
  }, 30);
  return true;
}

/* ── the cards: a one-button card is the button; several controls stay, on the right ── */
var OPENISH = /^(open|see|view|go|edit|set|manage|show)\b/i;
function controls(c){ return Array.prototype.filter.call(c.querySelectorAll('button,select,input,textarea,a[href],[contenteditable="true"]'), function(e){ return e.type !== 'hidden'; }); }
function css(){
  if (D.getElementById('gcfs-css')) return;
  var st = D.createElement('style'); st.id = 'gcfs-css';
  st.textContent =
    '.gcfs-card{cursor:pointer;transition:box-shadow .15s,transform .15s}' +
    '.gcfs-card:hover{box-shadow:0 3px 14px rgba(0,0,0,.14);transform:translateY(-1px)}' +
    '.gcfs-card:active{transform:none}' +
    '.gcfs-card:focus{outline:none}.gcfs-card:focus-visible{outline:3px solid #d4a017;outline-offset:2px}' +
    '.gcfs-card .gcfs-lone{display:none!important}' +
    '.gcfs-card::after{content:"\\203A";flex:0 0 auto;align-self:center;margin-left:auto;padding-left:12px;font-size:22px;line-height:1;font-weight:700;color:#94a3b8}' +
    '.gcfs-card:hover::after,.gcfs-card:focus-visible::after{color:#475569}' +
    '.gcfs-card>span:first-child,.gcfs-card>.tx{flex:1 1 auto;min-width:0}' +
    '.gc-adm-row.gcfs-card{border-radius:10px}.gc-adm-row.gcfs-card:hover{background:#f8fafc}' +
    '.gcfs-multi{flex-wrap:wrap!important;justify-content:space-between!important;align-items:center!important}' +
    '.gcfs-multi>span:first-child{flex:1 1 300px;min-width:0}' +
    '.gcfs-multi>:not(:first-child){margin-left:auto!important}' +
    '.gcfs-multi>span:not(:first-child),.gcfs-multi>div:not(:first-child){display:flex!important;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px}' +
    '.gcfs-flash{outline:3px solid #d4a017!important;outline-offset:3px;transition:outline-color .3s}';
  (D.head || D.documentElement).appendChild(st);
}
function single(c, ctl){
  c.classList.add('gcfs-card'); c.classList.remove('gcfs-multi');
  if (c.getAttribute('role') !== 'button') c.setAttribute('role', 'button');
  if (c.tabIndex < 0 || !c.hasAttribute('tabindex')) c.setAttribute('tabindex', '0');
  var t = c.querySelector('b,.t'), lbl = bare(t ? t.textContent : c.textContent).slice(0, 80);
  if (c.getAttribute('aria-label') !== lbl) c.setAttribute('aria-label', lbl);
  if (!ctl.classList.contains('gcfs-lone')) ctl.classList.add('gcfs-lone');
  c.__gcfsBtn = ctl;
}
function multi(c){
  if (c.classList.contains('gcfs-card')) { c.classList.remove('gcfs-card'); c.removeAttribute('role'); c.removeAttribute('tabindex'); c.removeAttribute('aria-label'); var l = c.querySelector('.gcfs-lone'); if (l) l.classList.remove('gcfs-lone'); }
  c.classList.add('gcfs-multi');
}
function classify(c, onlySingle){
  var ctl = controls(c);
  if (ctl.length === 1 && ctl[0].tagName === 'BUTTON' && !ctl[0].disabled && OPENISH.test(bare(ctl[0].textContent) || clean(ctl[0].textContent))) { single(c, ctl[0]); return 'single'; }
  if (onlySingle) { if (c.classList.contains('gcfs-card')) { c.classList.remove('gcfs-card'); c.removeAttribute('role'); c.removeAttribute('tabindex'); c.removeAttribute('aria-label'); var l = c.querySelector('.gcfs-lone'); if (l) l.classList.remove('gcfs-lone'); } return ''; }
  if (ctl.length >= 2) { multi(c); return 'multi'; }
  if (c.classList.contains('gcfs-card') && !(ctl.length === 1)) multi(c);
  return '';
}
function scan(){
  var m = D.querySelector('main'); if (!m) return;
  css();
  var v = view() || 'page';
  Array.prototype.forEach.call(m.querySelectorAll('div > span:first-child > b:first-child'), function(b){
    var c = b.parentElement && b.parentElement.parentElement; if (!c || c.tagName !== 'DIV' || c.closest('#gc-adm-top,#gc-adm-hub,.gc-hub-panel,#_masterSearch,table')) return;
    if (c.__gcfsNo && Date.now() - c.__gcfsNo < 4000) return;   /* not a card a moment ago: look again later (another patch may style it as one) */
    var cs = W.getComputedStyle(c);
    if (!(parseFloat(cs.borderLeftWidth) >= 3) || cs.display.indexOf('flex') < 0) { c.__gcfsNo = Date.now(); return; }
    classify(c);
    var t = clean(b.textContent), d = clean(b.parentElement.textContent).slice(t.length).replace(/^[\s·:—-]+/, '');
    if (t) CARDS[t] = { t: t, d: d.slice(0, 200), view: v };
  });
  var hub = D.getElementById('gc-adm-hub');
  if (hub) Array.prototype.forEach.call(hub.querySelectorAll('.gc-adm-row'), function(r){ classify(r, true); });
}
function activate(c){
  var b = c && c.__gcfsBtn; if (!b || !b.isConnected || !c.contains(b)) { classify(c, c.classList.contains('gc-adm-row')); b = c.__gcfsBtn; }
  if (!b || b.disabled) return;
  b.click();
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var c = t.closest('.gcfs-card'); if (!c) return;
  var ctl = t.closest('button,select,input,textarea,a,label,summary,[contenteditable="true"]');
  if (ctl && c.contains(ctl) && ctl !== c) return;   /* a click on a control inside the card is that control's own */
  try { var sel = W.getSelection && W.getSelection(); if (sel && String(sel).length && c.contains(sel.anchorNode)) return; } catch (x) {}
  activate(c);
}, false);
D.addEventListener('keydown', function(e){
  if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
  var c = e.target; if (!c || !c.classList || !c.classList.contains('gcfs-card')) return;
  e.preventDefault(); e.stopPropagation(); activate(c);
}, true);
/* the cards are drawn by many patches, at any time: look again shortly after the page changes (local only) */
var pend = 0;
function soon(){ if (pend || D.hidden) return; pend = later(function(){ pend = 0; try { scan(); } catch (e) {} }, 160); }
function watch(){
  if (!D.body) { later(watch, 300); return; }
  /* the browser's own page watcher (the page's governor would hold a watcher back 1.5-3 s while the mouse moves — the Open button
     would show for a moment); the callback only books one look 160 ms later */
  var C = W.MutationObserver; try { var pr = new C(function(){}), k = 0; while (pr && pr._n && k++ < 5) { C = pr._n.constructor; pr = pr._n; } } catch (e) {}
  try { new C(function(){ soon(); }).observe(D.body, { childList: true, subtree: true }); } catch (e) {}
  soon();
}
watch();

W._gcFeatSearch = { find: find, merge: merge, open: open, scan: scan, all: all,
  cards: function(){ return Object.keys(CARDS).map(function(k){ return CARDS[k]; }); }, hub: hubItems };
})();
