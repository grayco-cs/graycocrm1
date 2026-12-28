/* __GC_PATCH_MONEYFLASH__ (owner rule: superintendents, APMs, field people and marketing see no money) — the ONE place that decides whether the
   signed-in person may see money, loaded before the first screen is drawn. (12/24: an APM and a superintendent saw contract amounts while
   the page was still loading: the screens draw from line 15,000 of the page, the part that takes the money out, patch PMPOSTALL, stood at
   line 349,000, and until then nobody asked.)
     _gcSeesMoney.state()  'yes'   an admin / the office (the server's sign-in says so), or a role that sees prices which the server confirmed on this
                               device for this same e-mail
                       'no'    superintendent, APM, field, marketing, a position the CRM does not know or
                               nobody found in the list (then a line says "Ask an admin to set your position"); an admin's View as follows the role viewed
                       'wait'  not known yet: counts as no, but only the numbers are covered
   Until it is 'yes' an amount is never drawn: its place stays empty. For 'no' also after the page has loaded: the page slows down every watcher
   (one look per 120-250 ms, none while somebody scrolls, taps or moves the mouse), so PMPOSTALL came too late there as well, each time a screen
   was drawn. This watcher starts before that and is not slowed down: a new amount is covered at once and stays covered until PMPOSTALL has
   looked at it (it calls looked()): then it is a dash, or it is one they may see (a sub's bid). By role, never by name.
   No cloud call. The short local timer runs only while numbers are covered. */
(function(W, D){
'use strict';
if (W._gcSeesMoney) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
/* the positions the CRM itself offers (⚙ Admin → 👤 Employees → Role, 🧩 Team & positions): the ones whose powers hold estimates and prices. Any other title is not guessed */
var YES = /^(admin|administrator|owner|owner ?\/ ?admin|admin ?\/ ?owner|office( manager| admin)?|book ?keeper|((senior|sr\.?|lead|insurance( restoration)?|roofing|environmental|mitigation|residential|commercial) )*(project manager|p\.?m\.?|estimator)|roofing manager|insurance( restoration)?( manager)?|mitigation( manager)?)$/i,
  NO = /super|foreman|(^|[^a-z])a\.?p\.?m\.?([^a-z]|$)|(^|[^a-z])ass(is)?t(ant)?\.?\s*(p\.?\s*m|project)|field|crew|\btech|labor|helper|install|apprentice|marketing/i,
  SALES = /\bsales|canvass/i, SALES_SEES = true;   /* owner 12/24: sales see dollar amounts (false would hide them). Owner 12/24: the Marketing Manager sees customers' phones and e-mails, no amounts: only amounts are covered here */
var
  PROF = { apm: 'APM', 'super': 'Superintendent', field: 'Field Supervisor', marketing: 'Marketing', office: 'Office', pm: 'PM', estimator: 'Estimator', insurance: 'Insurance', mitigation: 'Mitigation' };
/* a role's words: 'yes' / 'no' / '' = nobody knows this role */
function kind(r){ r = s(r).replace(/\s+/g, ' '); if (!r) return ''; if (NO.test(r)) return 'no'; if (YES.test(r)) return 'yes';
  if (/[\/,&+]/.test(r) && (r.split(/\s*[\/,&+]\s*/).filter(function(x){ return !SALES.test(x); }).map(function(x){ return YES.test(x) ? 1 : 0; }).sort()[0])) return 'yes';   /* Project Manager / Estimator: every part */
  if (SALES.test(r)) return SALES_SEES ? 'yes' : 'no';
  try { var g = W.__GC_ROLES__ ? s(W.__GC_ROLES__.gateText(r)) : r; if (g && g !== r) return NO.test(g) ? 'no' : YES.test(g) ? 'yes' : ''; } catch (e) {} return ''; }   /* a role an admin made: the built-in one it works like */
/* "the server said on this device: this e-mail's role sees prices" (nothing else is kept) */
var KEY = 'gc_money_ok', okFor = null;
function okd(em){ if (okFor === null) { try { okFor = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { okFor = {}; } } return okFor[em] === 1; }
function keep(em, on){ if (okd(em) === on) return; if (on) okFor[em] = 1; else delete okFor[em]; try { localStorage.setItem(KEY, JSON.stringify(okFor)); } catch (e) {} }
/* whose sign-in it is, for the amounts and for the sign-in itself (findAppUser): the record whose link (signInEmail) and e-mail both match; then a link, or an
   e-mail on a record without a link; an e-mail whose link is another address only when nobody else fits. Two people still fit (an address given to
   somebody new, the old link left behind): u is the one the sign-in list names, if it does, and nobody sees amounts by it */
function low2(u){ return low(u.signInEmail); }
function pick(l, em, name){
  var seen = {}; l = (Array.isArray(l) ? l : []).filter(function(u){ if (!em || !u || u.active === false || u.departed === true || (low(u.email) !== em && low2(u) !== em)) return false; if (u.id && seen[u.id]) return false; if (u.id) seen[u.id] = 1; return true; });
  var c = l.filter(function(u){ return low2(u) === em && low(u.email) === em; }); if (!c.length) c = l.filter(function(u){ return low2(u) === em || !low2(u); }); if (!c.length) c = l;
  var r = c.filter(function(u){ return !/^(grayco )?office$/i.test(s(u.name)); }); if (r.length) c = r;
  var two = c.some(function(u){ return low(u.name) !== low(c[0].name); }); return { u: two ? c.filter(function(u){ return low(name) && low(u.name) === low(name); })[0] || null : c[0] || null, two: two, names: c.map(function(u){ return s(u.name); }).filter(function(n, i, a){ return a.indexOf(n) === i; }) };
}
/* the record the CRM opens as (at the sign-in, and when the list came too late for that) → null: nobody fits. Two people share the address: the one the sign-in
   list names, but never an admin's record for a sign-in that is no admin; else signed in with no role */
function opens(l, em, name, adm){ em = low(em); var x = pick(l, em, name), u = x.u; if (x.two && !adm && (!u || /admin|owner/i.test(s(u.role)) || low(u.payType) === 'owner')) return nobody(em, name); return u; }
function nobody(em, name){ return { id: 'si_' + low(em).replace(/[^a-z0-9]/g, ''), name: s(name) || low(em).split('@')[0], email: low(em), role: '', active: true, __gcUnlisted: true }; }
/* addresses two people who work here both fit → [{ email, names }] (🧮 Data check, and a line for the admins) */
function shared(l){ var out = [], done = {}; (Array.isArray(l) ? l : []).forEach(function(u){ if (!u || u.active === false || u.departed === true) return; [low(u.email), low2(u)].forEach(function(em){ if (!em || done[em]) return; done[em] = 1; var x = pick(l, em); if (x.two) out.push({ email: em, names: x.names }); }); }); return out; }
function one1(l, em){ var x = pick(l, em); return x.two ? { role: '', email: em } : x.u; }
function rec(em){ var l = []; try { l = (W._crm && W._crm.users) || []; } catch (e) {} return one1(l, em) || one1([W._gcMeNow], em); }
function rk(u){ return u ? s(u.role) + '|' + s(u.payType) : ''; }
/* the people list as the server has just sent it (the sign-in reads it, and every download of the lists): says it before the whole download is through */
var HEARD = '', HU = null, HL = '', TWO = '';
function heard(L){ try { if (typeof L === 'string') L = JSON.parse(L); var A = W.__GC_AUTH__, em = low(A && A.email && A.email()); if (!em || !Array.isArray(L) || !L.length) return;
  TWO = A.isAdmin && A.isAdmin() ? shared(L).map(function(x){ return 'Two people share one sign-in address: ' + x.names.join(' and ') + ' (' + x.email + '). Correct it on Employees.'; })[0] || '' : '';
  HEARD = em; HU = one1(L, em); HL = rk(rec(em)); if (HU) keep(em, low(HU.payType) === 'owner' || kind(HU.role) === 'yes'); check(); } catch (e) {} }
var ROLE = '', ASK = false;
function state(){
  try {
    ROLE = ''; ASK = false; var A = W.__GC_AUTH__; if (!A) return 'wait'; var em = low(A.email && A.email());
    if (A.isAdmin && A.isAdmin()) { var va = ''; try { va = s(sessionStorage.getItem('gc_rp_viewas:' + em)); } catch (e) {} ROLE = va || 'Admin'; return kind(va) === 'no' ? 'no' : 'yes'; }
    if (A.marketing && A.marketing()) { ROLE = 'Marketing'; return 'no'; }
    if (!em) return 'wait';
    var w = A.who ? A.who() || {} : {}; if (w.profile && PROF[w.profile]) { ROLE = PROF[w.profile]; return kind(ROLE); } if (low(w.role) === 'office') { ROLE = 'Office'; return 'yes'; }
    /* the server's word goes before this device's own list, until that list has moved on as well */
    var u = rec(em), pulled = !!W.__gcPulledOkAt || HEARD === em; if (HEARD === em && HU) { var h = rk(u); if (!HL && h) HL = h; if (h !== rk(HU) && h === HL) u = HU; else HU = null; }
    if (!u) { if (!pulled) return okd(em) ? 'yes' : 'wait'; keep(em, false); ASK = true; return 'no'; }
    ROLE = s(u.role); var k = low(u.payType) === 'owner' ? 'yes' : kind(ROLE);
    if (k === 'yes') { if (pulled) keep(em, true); return okd(em) ? 'yes' : 'wait'; }
    if (k === 'no' || pulled) { keep(em, false); ASK = k !== 'no'; return 'no'; }
    return 'wait';
  } catch (e) { return 'wait'; }
}
/* ── the cover: the amount's own place stays, the number is not drawn ── */
var RX = /\$\s?-?\d|USD\s?-?\d/, HALF = /\$\s?-?$|^\s*-?\d/, FLD = 'input[type=number],input[inputmode=decimal]', MARK = 'data-gc-mw', HOLD = 'data-gc-mb', ON = false, T = null, N = 0;
try { var st = D.createElement('style'); st.id = 'gc-moneyflash-css'; st.textContent = '[' + MARK + '],[' + HOLD + ']{visibility:hidden!important}html[data-gc-money=wait] [' + MARK + ']{font-size:0!important}html[data-gc-money=wait] [' + MARK + ']::after{content:"Loading…";visibility:visible;font-size:12px;font-weight:400;color:#6b7280}html[data-gc-money] main canvas{visibility:hidden!important}'; (D.head || D.documentElement).appendChild(st); } catch (e) {}
function one(t){ var p = t.parentElement; if (p && p.tagName === 'OPTION') p = p.closest('select'); if (p && !/^(SCRIPT|STYLE|TEXTAREA|HEAD|BODY|HTML)$/.test(p.tagName) && !p.hasAttribute(MARK)) { var v = t.nodeValue || ''; if (RX.test(v)) p.setAttribute(MARK, ''); else if (HALF.test(v)) half(p); } }
/* an amount drawn in two pieces ("$" and "27,311"): the smallest short part around both */
function half(p){ for (var i = 0; p && i < 3 && !/^(BODY|HTML|MAIN|TABLE|TBODY|TR)$/.test(p.tagName); i++, p = p.parentElement) { var x = p.textContent != null ? p.textContent : ''; if (x.length > 60) return; if (RX.test(x)) { p.setAttribute(MARK, ''); return; } } }
function scan(e){ if (e.nodeType === 3) return one(e); if (e.nodeType !== 1 || /^(SCRIPT|STYLE|LINK|META)$/.test(e.tagName) || (!e.firstChild && e.tagName !== 'INPUT')) return; if (e.matches) { if (e.matches(FLD)) e.setAttribute(MARK, ''); [].forEach.call(e.querySelectorAll(FLD), function(i){ i.setAttribute(MARK, ''); }); }   /* a number to fill in (Edit Project: Contract $): hidden until the rule has looked at the form */ var w = D.createTreeWalker(e, NodeFilter.SHOW_TEXT, null), n; while ((n = w.nextNode())) one(n); }
/* the phone's job page: the buttons these roles may not open (Customer portal, Change order, Enter invoice …) are not drawn before PMPOSTALL has said which stay */
var DASH = '#_gcJobDash,#_gcFieldHomeOv', BTN = /portal|change orders?|invoice|estimate|proposal|payment|financials|got a check|contract|💰/i;
function btns(e){ if (e.nodeType !== 1 || !e.matches || !D.getElementById || !(D.getElementById('_gcJobDash') || D.getElementById('_gcFieldHomeOv'))) return; var l = e.closest(DASH) ? e.closest('button,a,[role=button]') ? [e.closest('button,a,[role=button]')] : e.querySelectorAll('button,a,[role=button]') : e.querySelectorAll('#_gcJobDash button,#_gcJobDash a,#_gcFieldHomeOv button,#_gcFieldHomeOv a');
  [].forEach.call(l, function(b){ var t = b.textContent || ''; if (t.length < 60 && BTN.test(t) && !/\bsubs?\b/i.test(t)) b.setAttribute(HOLD, ''); }); }
function added(l){ for (var i = 0; l && i < l.length; i++) for (var k = 0; k < l[i].addedNodes.length; k++) btns(l[i].addedNodes[k]); }
function looked(){ if (ON) return; try { if (W._gcClaimMoney) W._gcClaimMoney.clean(); } catch (e) {}   /* the claims screens have their own cleaner (patch CLAIMMONEY), equally slowed down */
  [].forEach.call(D.querySelectorAll('[' + MARK + ']'), function(e){ e.removeAttribute(MARK); }); [].forEach.call(D.querySelectorAll('[' + HOLD + ']'), function(e){ e.removeAttribute(HOLD); }); }
function lift(){ ON = false; D.documentElement.removeAttribute('data-gc-money'); looked(); if (state() === 'no') try { W._gcPMPostAll.paint(); } catch (e) {}   /* same moment: no frame in between */
  try { if (state() === 'no' && D.querySelector('#_gcJobPick [data-fa="fp-cust"]')) W._gcField.render(); } catch (e) {} }   /* __GC_PATCH_HOMETILE__: the phone home drawn before this was known */
function check(l){
  var k0 = state(), P = W._gcPMPostAll;
  line(k0 === 'no' && ASK && P ? 'Amounts are hidden. Ask an admin to set your position.' : k0 === 'yes' && P ? TWO : '');
  if (k0 === 'yes') { if (ON) lift(); return; }
  if (k0 === 'no' && P) { if (ON) lift(); else added(l); if (!ON && l && !(P.allow && P.allow())) marks(l); return; }
  if (D.documentElement.getAttribute('data-gc-money') !== k0) D.documentElement.setAttribute('data-gc-money', k0);   /* 'wait' says Loading…, so nobody reads an empty number as zero; 'no' stays empty */
  if (!ON) { ON = true; N = 0; scan(D.documentElement); btns(D.documentElement); again(); return; }
  marks(l); added(l);
}
/* a position nobody has set: say it once, never "Loading…" for ever */
var SHUT = false, LINE = '';
function line(txt){
  if (!txt && !LINE) return; LINE = txt; var b = D.getElementById && D.getElementById('gc-money-ask'); if (b && txt && b.firstChild.textContent !== txt) { b.remove(); b = null; } if (!txt || SHUT) { if (b) b.remove(); return; } if (b || !D.body || !D.getElementById) return;
  b = D.createElement('div'); b.id = 'gc-money-ask'; b.setAttribute('role', 'status'); b.style.cssText = 'position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9000;max-width:min(360px,calc(100vw - 24px));background:#fffbeb;color:#78350f;border:1px solid #fcd34d;border-radius:10px;padding:8px 8px 8px 12px;font:600 13px/1.4 Arial,sans-serif;display:flex;gap:8px;align-items:center;box-shadow:0 2px 10px rgba(0,0,0,.12)';
  var t = D.createElement('span'), x = D.createElement('button'); t.textContent = txt; x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close'); x.style.cssText = 'border:0;background:none;color:inherit;font-size:16px;min-width:44px;min-height:44px;cursor:pointer'; x.onclick = function(){ SHUT = true; b.remove(); };
  b.appendChild(t); b.appendChild(x); D.body.appendChild(b);
}
function marks(l){
  for (var i = 0; l && i < l.length; i++) { if (l[i].type === 'characterData') one(l[i].target); else for (var k = 0; k < l[i].addedNodes.length; k++) scan(l[i].addedNodes[k]); }
}
function again(){ if (T) return; T = W.setTimeout(function(){ T = null; check(); if (ON) again(); }, N++ < 100 ? 200 : 2000); }
var ST = W.setTimeout, MO = W.MutationObserver; try { if (!W.__GC_NATIVE_MO__) W.__GC_NATIVE_MO__ = MO; } catch (e) {}   /* before the page's governors make every later watcher wait */
try { new MO(check).observe(D.documentElement, { childList: true, subtree: true, characterData: true }); } catch (e) {}
/* ── a shared computer: who was signed in before is not read any more, from the sign-out until the page has opened again as the next person ── */
var OUT = false, NEXT = '', WAS = '', LEFT = null, ME = W._gcMeNow;
function gone(v){ return OUT || !!(NEXT && v && (v === LEFT || (LEFT && LEFT.id && v.id === LEFT.id) || !pick([v], NEXT).u)); }
var who = { out: function(em){ if (ME && !gone(ME)) LEFT = ME; OUT = true; WAS = WAS || low(em); HEARD = ''; HU = null; who.name(''); check(); },
  before: function(){ return WAS; },   /* who this page was open for, whatever another window did since */
  in: function(em, before){ before = WAS || low(before); if (ME && !gone(ME)) LEFT = ME; OUT = false; NEXT = before && before !== low(em) ? low(em) : ''; if (!NEXT) { LEFT = null; WAS = ''; if (ME && ME.name) who.name(ME.name); } check(); },
  stale: function(){ return !!(ME && gone(ME)); },
  name: function(v){ try { localStorage.setItem('grayco_user', v); } catch (e) {} } };
try { Object.defineProperty(W, '_gcMeNow', { configurable: true, enumerable: true, get: function(){ return gone(ME) ? null : ME; }, set: function(v){ ME = v; } }); } catch (e) {}
check();
W._gcSeesMoney = { who: who, pick: pick, opens: opens, nobody: nobody, shared: shared, ask: function(){ state(); return ASK; }, state: state, no: function(){ return state() === 'no'; }, yes: function(){ return state() === 'yes'; }, role: function(){ state(); return ROLE; }, kind: kind, check: function(){ check(); }, looked: looked, heard: heard, soon: function(f){ ST.call(W, f, 300); }, covered: function(){ return ON; } };
})(window, document);
