/* __GC_PATCH_PHONESIMPLE__ — the phone Home tiles open simple full-screen pages (tools/patch_PHONESIMPLE.py, owner 12/9).
   Owner: "So many lags on the app still. It's hard for my pms. Make these buttons easy not like pop ups and easy to use simple on the app."
   Owner (bottom bar): "This should have more open at the bottom. That white banner goes up too high, and center the Home lower and
   more in line so I can see more info on the screen — it's blocked."
   WHO: anyone in GrayCo Field on a PHONE (patch DEVMODE's _gcDevice.phone(), else a screen ≤ 600 px). Computers / tablets unchanged.
   Off on this device: localStorage gc_phonesimple_off = '1'.
   One page at a time (#gc-ps-page): ‹ Back at the top, big rows, the bottom bar stays under it (a bar tap closes the page).
   • ✏️ Update job: pick the job (Recent first, then all my jobs, a search box) → the one-screen update (patch PMFIELD's: stage, % done,
     note, photo, next step) → Save → "✓ Saved" on Home.
   • 📸 Photo to a job: the camera opens at once → pick the job (Recent / search) → saved (GrayCo Photos' own capture, the
     customer-can-see choice on the same screen) → "✓ Saved".
   • 🧾 Snap a receipt: the expense screen (patch LEJOBS' job list, PAYBACK's "I paid with my own card", the receipt reader, the PO box —
     all kept) as a white page, the camera first, the photo on top; its own Save.
   • 🏗 Bid portal: the open bids by due date → tap = the bid's page (📞 Call · 🧭 Navigate · 📅 New appointment · Full lead ›).
   • 🧲 Leads (the list): Open › = the lead's simple page (not the desk's Leads screen).
   • 📅 New appointment / 🛠 Schedule work / 📅 My Schedule / ☑ To-dos: their pages as before (already full-screen); a save shows
     "✓ Saved" on the page; 🗑 Cancel asks with a second tap on the page (no pop-up dialog).
   • The bottom bar: one compact row (Home in line with the others, the 💎 Menu a tab in the same row — no row of its own).
   Saves go through the existing writers only (patch PMFIELD's schedule / job saves, GrayCo Photos' capture, the Field's Log Expense).
   No pop-up dialogs, no timers that reach the cloud. Console: _gcPhoneSimple.state() */
(function(W, D){
'use strict';
if (!W || !D || W.__GC_PATCH_PHONESIMPLE__) return; W.__GC_PATCH_PHONESIMPLE__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC PHONESIMPLE]', e && e.message || e); } catch (x) {} }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { W.localStorage.setItem(k, v); } catch (e) {} }
function C(){ return W._crm || {}; }
var H = D.documentElement;
var S = { pages: 0, opened: {}, saved: 0, last: '' };

/* ── who ── */
function off(){ return lsGet('gc_phonesimple_off') === '1'; }
var PHN = null;
function phone(){
  if (PHN !== null) return PHN;
  try { if (W._gcDevice && W._gcDevice.phone) { PHN = !!W._gcDevice.phone(); return PHN; } } catch (e) {}
  var sc = W.screen || {}, w = Math.min(+sc.width || 9999, +sc.height || 9999);
  return w > 0 && w <= 600;
}
function field(){ return H.classList.contains('_fieldmode'); }
function on(){ return !off() && phone() && field(); }
function PM(){ return W._gcPmField || null; }
function seesAll(){ try { return !!(PM() && PM().seesAll && PM().seesAll()); } catch (e) { return false; } }
function myJobs(){
  var L = [];
  try { if (PM() && PM().myJobs) L = arr(PM().myJobs()); else if (typeof W._gcFPJobs === 'function') L = arr(W._gcFPJobs()); } catch (e) { warn(e); }
  return L;
}
function loaded(){ try { return !W._gcDataLoaded || !!W._gcDataLoaded(); } catch (e) { return true; } }
function proj(pid){ return arr(C().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function allLeads(){ var l = []; try { l = typeof W._gcLaLeads === 'function' ? arr(W._gcLaLeads()) : []; } catch (e) {} var c = arr(C().leads); return c.length > l.length ? c : l; }
function leadById(id){ return allLeads().filter(function(l){ return s(l.id) === s(id); })[0] || null; }
function leadOk(l){ try { return typeof W._gcAppLeadOk !== 'function' || !!W._gcAppLeadOk(l); } catch (e) { return true; } }
function digits(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }
function mapUrl(a){ return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s(a)); }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} }

/* ── recent jobs (this phone) ── */
function recentIds(){ try { var v = JSON.parse(lsGet('gc_ps_recent') || '[]'); return Array.isArray(v) ? v.map(s).filter(Boolean) : []; } catch (e) { return []; } }
function touchRecent(pid){ var L = recentIds().filter(function(x){ return x !== s(pid); }); L.unshift(s(pid)); lsSet('gc_ps_recent', JSON.stringify(L.slice(0, 8))); }

/* ═════ CSS ═════ */
function css(){
  if (D.getElementById('gc-ps-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ps-css';
  var P = '#gc-ps-page';
  st.textContent = [
    /* the page: full width, white, under the status bar, above the bottom bar */
    P + '{position:fixed!important;left:0!important;right:0!important;top:0!important;bottom:var(--gc-ps-bar,64px)!important;z-index:2147483210!important;background:#fff!important;display:block!important;padding:0!important;margin:0!important;font:16px/1.35 Inter,-apple-system,Arial,sans-serif;color:#111827;contain:layout paint}',
    P + ' *{box-sizing:border-box}',
    P + '>.in{display:flex!important;flex-direction:column!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;border-radius:0!important;box-shadow:none!important;background:#fff!important;padding:0!important}',
    P + '>.in>.hd{flex:0 0 auto;display:flex!important;align-items:center;gap:6px;padding:calc(6px + env(safe-area-inset-top,0px)) 12px 6px 4px!important;border-bottom:1px solid #e5e7eb!important;background:#fff!important;position:static!important}',
    P + '>.in>.hd>b{flex:1;min-width:0;font-size:18px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    P + ' .gc-ps-back{flex:0 0 auto;min-height:48px;min-width:88px;padding:0 12px;border:0;background:transparent;color:#1d4ed8;font:800 18px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}',
    P + '>.in>.bd{flex:1 1 auto;overflow-y:auto!important;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:12px 14px 28px!important;background:#fff}',
    P + ' .k{font-size:12.5px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#6b7280;margin:14px 2px 6px}',
    P + ' .row{display:flex;align-items:center;gap:10px;width:100%;min-height:60px;margin:0 0 8px;padding:10px 14px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;color:#111827;text-align:left;font:700 16px Inter,-apple-system,Arial,sans-serif;cursor:pointer;text-decoration:none}',
    P + ' .row .tx{flex:1;min-width:0}' + P + ' .row small{display:block;font-weight:500;font-size:13.5px;color:#4b5563;overflow-wrap:anywhere}' + P + ' .row .go{flex:0 0 auto;font-size:22px;color:#9ca3af}',
    P + ' .row .chip{flex:0 0 auto;font-size:12.5px;font-weight:800;border-radius:999px;padding:3px 9px;background:#fef3c7;color:#92400e}' + P + ' .row .chip.r{background:#fee2e2;color:#991b1b}',
    P + ' input[type=search],' + P + ' input[type=text],' + P + ' textarea{width:100%;min-height:50px;border:1px solid #d1d5db;border-radius:12px;padding:10px 14px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}',
    P + ' .big{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:64px;margin:0 0 10px;border:1px solid #d1d5db;border-radius:16px;background:#fff;color:#111827;font:800 18px Inter,-apple-system,Arial,sans-serif;cursor:pointer;text-decoration:none;position:relative;overflow:hidden}',
    P + ' .big.pri{background:#15803d;border-color:#15803d;color:#fff}' + P + ' .big input[type=file]{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}',
    P + ' .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}' + P + ' .two .big{margin:0 0 10px}',
    P + ' .m{font-size:14px;color:#4b5563;margin:6px 2px;overflow-wrap:anywhere}' + P + ' .empty{padding:18px 6px;color:#4b5563;font-size:15px;text-align:center}',
    P + ' .thumbs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0 0 8px}' + P + ' .thumbs img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;border:1px solid #e5e7eb;display:block}',
    P + ' .seg{display:flex;gap:8px;margin:0 0 8px}' + P + ' .seg button{flex:1;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px Inter,Arial,sans-serif;cursor:pointer}' + P + ' .seg button[aria-pressed="true"]{background:#ecfdf5;border-color:#15803d;color:#065f46}',
    P + ' .info{border:1px solid #e5e7eb;border-radius:14px;padding:4px 14px;margin:0 0 12px}' + P + ' .info .r{display:flex;gap:10px;align-items:flex-start;min-height:46px;padding:10px 0;border-top:1px solid #f1f5f9;font-size:15.5px;overflow-wrap:anywhere}' + P + ' .info .r:first-child{border-top:0}' + P + ' .info .r .kk{flex:0 0 96px;color:#6b7280;font-size:13.5px;font-weight:700;padding-top:2px}' + P + ' .info .r .vv{flex:1;min-width:0;white-space:pre-wrap}',
    P + ' .nm{font-size:21px;font-weight:800;margin:4px 2px 10px;overflow-wrap:anywhere}',
    P + ' .row[hidden]{display:none!important}',
    P + ' .phb{position:relative;padding:0;border:0;background:transparent;cursor:pointer;min-height:44px}' + P + ' .phb i{position:absolute;right:5px;top:5px;width:24px;height:24px;border-radius:12px;background:#15803d;color:#fff;font:800 14px/24px Inter,Arial,sans-serif;text-align:center}' + P + ' .phb[aria-pressed="false"] img{opacity:.35}' + P + ' .phb[aria-pressed="false"] i{visibility:hidden}',   /* patch HOMEPHOTOS */
    '#gc-ps-wait{display:block;width:calc(100% - 24px);min-height:52px;margin:10px 12px 0;padding:8px 14px;border:1px solid #f59e0b;border-radius:14px;background:#fffbeb;color:#92400e;font:800 16px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}',
    /* "✓ Saved" (inline, at the top of Home or the page) */
    '#gc-ps-saved{display:flex;align-items:center;gap:10px;margin:8px 0 10px;padding:12px 14px;border-radius:14px;background:#ecfdf5;border:1px solid #86efac;color:#065f46;font:800 16px Inter,-apple-system,Arial,sans-serif}',
    '#gc-ps-saved small{display:block;font-weight:600;font-size:13.5px;color:#047857}',
    /* a page of ours has its own ‹ Back on top — no second floating one */
    'html.gc-ps-open #gc-fs-tback{display:none!important}',
    '.gc-fs-sheet.gc-ps-fsb .hd{padding-left:4px!important}.gc-fs-sheet.gc-ps-fsb .hd > .x{display:none!important}',
    '.gc-fs-sheet .hd > .gc-ps-back{flex:0 0 auto;min-height:48px;min-width:88px;padding:0 12px;border:0;background:transparent;color:#1d4ed8;font:800 18px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}',
    /* 🗑 Cancel on the schedule page: the second tap */
    '.gc-pmf-sheet [data-pmf-a="cancel"].gc-ps-arm{background:#dc2626!important;border-color:#dc2626!important;color:#fff!important}',
    /* 🧾 Snap a receipt: the Field's expense screen as a white page, the photo first */
    '#_gcLogExpOv.gc-ps-exp{display:block!important;inset:auto!important;left:0!important;right:0!important;top:0!important;bottom:var(--gc-ps-bar,64px)!important;padding:0!important;background:#fff!important;overflow-y:auto!important;z-index:2147483210!important;color:#111827!important}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-exphd{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:6px;padding:calc(6px + env(safe-area-inset-top,0px)) 12px 6px 4px;border-bottom:1px solid #e5e7eb;background:#fff}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-exphd b{flex:1;min-width:0;font:800 18px Inter,-apple-system,Arial,sans-serif;color:#111827}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-exphd .gc-ps-back{flex:0 0 auto;min-height:48px;min-width:88px;padding:0 12px;border:0;background:transparent;color:#1d4ed8;font:800 18px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-expcard{max-width:none!important;width:100%!important;min-height:calc(100% - 62px);margin:0!important;border-radius:0!important;background:#fff!important;color:#111827!important;padding:12px 14px 28px!important;box-shadow:none!important}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-expcard label,#_gcLogExpOv.gc-ps-exp .gc-ps-expcard [style*="color:#9fb3c8"],#_gcLogExpOv.gc-ps-exp .gc-ps-expcard [style*="color:#7089a6"]{color:#374151!important;font-size:13.5px!important;font-weight:700}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-expcard input:not([type=checkbox]),#_gcLogExpOv.gc-ps-exp .gc-ps-expcard select{min-height:50px!important;font-size:16px!important;border:1px solid #d1d5db!important;border-radius:12px!important;background:#fff!important;color:#111827!important}',
    '#_gcLogExpOv.gc-ps-exp .gc-ps-hide{display:none!important}',
    '#_gcLogExpOv.gc-ps-exp #_lePhoto{display:block;width:100%;min-height:64px!important;padding:10px!important;border:2px dashed #15803d!important;border-radius:16px!important;background:#f0fdf4!important;color:#065f46!important;font:700 15px Inter,Arial,sans-serif!important}',
    '#_gcLogExpOv.gc-ps-exp #_leSave{min-height:58px!important;border-radius:14px!important;font-size:18px!important;background:#15803d!important}',
    '#_gcLogExpOv.gc-ps-exp #_leMsg{font-size:15px!important;font-weight:700}',
    '#_gcLogExpOv.gc-ps-exp #_lePayMeRow{min-height:52px;padding:6px 0;justify-content:flex-start!important;text-align:left;font-size:15px!important;font-weight:700;color:#111827}',
    '#_gcLogExpOv.gc-ps-exp #_lePayMe{-webkit-appearance:checkbox!important;appearance:auto!important;width:26px!important;height:26px!important;min-height:0!important;flex:0 0 26px!important;margin:0!important;accent-color:#15803d}',
    '#_gcLogExpOv.gc-ps-exp .gc-pu-bar ~ .gc-ps-exphd{display:none!important}',
    /* the update / schedule pages: a tick box you can see, a photo button you can see */
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) .gc-pmf-sheet input[type=checkbox]{-webkit-appearance:checkbox!important;appearance:auto!important;width:24px!important;height:24px!important;min-height:0!important;flex:0 0 24px;margin:0 8px 0 0!important;accent-color:#15803d;vertical-align:middle}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) .gc-pmf-sheet label.chk{display:flex!important;align-items:center;min-height:48px}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) .gc-pmf-sheet input[type=file]::file-selector-button{min-height:40px;padding:0 14px;margin-right:10px;border:0;border-radius:10px;background:#15803d;color:#fff;font:800 15px Inter,Arial,sans-serif}',
    '#_gcLogExpOv.gc-ps-exp #_lePhoto::file-selector-button{min-height:44px;padding:0 16px;margin-right:12px;border:0;border-radius:12px;background:#15803d;color:#fff;font:800 16px Inter,Arial,sans-serif}',
    /* the bottom bar: one compact row — 🏠 Home in line, the 💎 Menu a tab of the same row, no white band above */
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs{flex-wrap:nowrap!important;align-items:stretch!important;row-gap:0!important;padding:2px 2px calc(2px + env(safe-area-inset-bottom,0px))!important;min-height:0!important;height:auto!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button{flex:1 1 auto!important;width:auto!important;min-width:0!important;max-width:none!important;top:0!important;margin:0!important;padding:5px 0 4px!important;min-height:54px!important;justify-content:center!important;gap:2px!important;font-size:11.5px!important;line-height:1.15!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button>.e,html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button .c{font-size:22px!important;line-height:1!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button[data-t="home"]{top:0!important;width:auto!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button[data-t="home"]>.e{width:auto!important;height:auto!important;border:0!important;border-radius:0!important;box-shadow:none!important;background:none!important;color:inherit!important;font-size:22px!important;display:inline-block!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-fh-tabs>button.ap>.c{width:auto!important;height:auto!important;border:0!important;box-shadow:none!important;background:none!important;color:inherit!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock{order:99!important;flex:1 1 auto!important;width:auto!important;min-width:0!important;height:auto!important;margin:0!important;padding:0!important;display:flex!important;align-items:stretch!important;justify-content:center!important;gap:0!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock>.gc-pu-dk{flex:1 1 auto;display:flex!important;flex-direction:column-reverse!important;align-items:center!important;justify-content:center!important;gap:2px!important;min-width:0;padding:5px 0 4px!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock>.gc-pu-dk:empty{display:none!important}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock .gc-pu-l{white-space:nowrap;font:700 11.5px -apple-system,Inter,Arial,sans-serif!important;color:#6b7280!important;line-height:1.15}',
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock #_gcFieldHubBtn{width:24px!important;height:24px!important;min-width:24px!important;min-height:24px!important;border-radius:12px!important;font-size:13px!important;line-height:24px!important;margin:0!important}',
    /* (a phone's 44 px tap-size rule can make it 44 tall: the extra overlaps the row, it does not grow it) */
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #gc-pu-dock #_gcFieldHubBtn[style*="min-height: 44px"]{margin:-10px 0 -10px!important;background-clip:content-box!important;padding:10px 10px!important;width:44px!important;border-radius:22px!important}',
    /* the page above it scrolls clear of the bar */
    'html._fieldmode.gc-phone-nodesk:not(.gc-ps-off) #_gcJobPick.gc-fh .fh-wrap{padding-bottom:calc(var(--gc-ps-bar,64px) + 16px)!important}'
  ].join('\n');
  (D.head || H).appendChild(st);
}
/* the bar's real height (one read, when a page opens / the bar is first made compact): the pages stop on it, Home scrolls clear of it.
   patch FIELDSIMPLE / PHONEUI keep their own (--gc-fs-bar / --gc-pu-tabs) — they get the new height too, so nothing waits on their next read */
var BARH = 0;
function fitBar(){
  try {
    var tb = D.getElementById('gc-fh-tabs'); if (!tb || !tb.getClientRects().length) return BARH;
    var h = Math.round(tb.getBoundingClientRect().height); if (h < 30 || h === BARH) return BARH;
    BARH = h; var v = h + 'px'; H.style.setProperty('--gc-ps-bar', v);
    if (H.style.getPropertyValue('--gc-fs-bar')) H.style.setProperty('--gc-fs-bar', v);
    if (H.style.getPropertyValue('--gc-pu-tabs')) H.style.setProperty('--gc-pu-tabs', v);
  } catch (e) {}
  return BARH;
}
function barMark(){ try { H.classList.toggle('gc-ps-off', off()); if (!off() && phone()) css(); } catch (e) {} }

/* ═════ the page ═════ */
var PG = { back: null };
function closePage(){
  var o = D.getElementById('gc-ps-page'); if (o) o.remove();
  PG.back = null; H.classList.remove('gc-ps-open');
}
function page(key, title, html, back){
  css();
  closePage();
  var o = D.createElement('div'); o.id = 'gc-ps-page';
  o.className = 'gc-ra-sheet gc-pu-sheet gc-ps-pg';   /* (a sheet to the app's own close-all; drawn as a page already) */
  o.setAttribute('data-ps', key); o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1');
  o.innerHTML = '<div class="in" role="region" aria-label="' + esc(title) + '"><div class="hd"><button type="button" class="gc-ps-back" data-ps-back aria-label="Back">‹ Back</button><b>' + esc(title) + '</b></div><div class="bd">' + html + '</div></div>';
  D.body.appendChild(o);
  H.classList.add('gc-ps-open'); fitBar();
  PG.back = back || null; S.pages++; S.opened[key] = (S.opened[key] || 0) + 1; S.last = key;
  return o;
}
function body(){ var o = D.getElementById('gc-ps-page'); return o ? o.querySelector('.bd') : null; }

/* "✓ Saved" — inline at the top of the page in front (or Home); gone with the next tap */
function saved(msg, sub){
  css();
  var old = D.getElementById('gc-ps-saved'); if (old) old.remove();
  var host = null;
  var pg = Array.prototype.filter.call(D.querySelectorAll('.gc-pmf-sheet .bd, #gc-ps-page .bd'), function(b){ return b.isConnected && b.getClientRects().length; });
  if (pg.length) host = pg[pg.length - 1];
  if (!host) host = D.querySelector('#_gcJobPick.gc-fh .fh-wrap');
  if (!host) { toast(msg); return; }
  var d = D.createElement('div'); d.id = 'gc-ps-saved'; d.setAttribute('role', 'status');
  d.innerHTML = '<span style="font-size:22px">✓</span><span>' + esc(msg) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>';
  host.insertBefore(d, host.firstChild);
  try { if (host.scrollTop) host.scrollTop = 0; else if (host.closest('#_gcJobPick')) { var sc = host.closest('#_gcJobPick'); if (sc.scrollTop) sc.scrollTop = 0; } } catch (e) {}
  S.saved++;
}

/* ═════ the job picker (Recent · all my jobs · search) ═════ */
function jobRows(J){
  var rec = recentIds(), byId = {}; J.forEach(function(p){ byId[s(p.id)] = p; });
  var R = rec.map(function(id){ return byId[id]; }).filter(Boolean);
  if (R.length < 3) J.slice().sort(function(a, b){ return s(b.updatedAt) < s(a.updatedAt) ? -1 : s(b.updatedAt) > s(a.updatedAt) ? 1 : 0; }).forEach(function(p){ if (R.length < 3 && R.indexOf(p) < 0) R.push(p); });
  var row = function(p){ var hay = low([p.name, p.client, p.address, p.po, p.autoPO].join(' ')); return '<button type="button" class="row" data-ps-job="' + esc(p.id) + '" data-q="' + esc(hay) + '"><span class="tx">' + esc(s(p.name) || s(p.address) || 'Job') + '<small>' + esc([p.address, p.client, p.status].filter(Boolean).join(' · ')) + '</small></span><span class="go">›</span></button>'; };
  return '<input type="search" data-ps-q placeholder="🔍 Search my jobs (name, customer, address)" autocomplete="off" enterkeyhint="search">' +
    (R.length && J.length > 3 ? '<div class="k" data-ps-rec>Recent</div><div data-ps-rec>' + R.map(row).join('') + '</div>' : '') +
    '<div class="k">' + (J.length > 3 ? 'All my jobs (' + J.length + ')' : 'My jobs') + '</div><div data-ps-all>' + J.slice(0, 400).map(row).join('') + '</div>' +
    '<div class="empty" data-ps-none hidden>No job matches.</div>';
}
function filterRows(o, q){
  q = low(q); var any = false;
  Array.prototype.forEach.call(o.querySelectorAll('[data-ps-rec]'), function(e){ e.hidden = !!q; });
  Array.prototype.forEach.call(o.querySelectorAll('[data-ps-all] [data-q]'), function(b){ var hit = !q || b.getAttribute('data-q').indexOf(q) >= 0; b.hidden = !hit; if (hit) any = true; });
  var n = o.querySelector('[data-ps-none]'); if (n) n.hidden = any;
}
function noJobs(){ return loaded() ? '<div class="empty">No open job for you yet.</div>' : '<div class="empty">⏳ Your jobs are still loading. <button type="button" class="big" data-ps-retry>Try again</button></div>'; }

/* ═════ ✏️ Update job ═════ */
function updateFlow(){
  var J = myJobs();
  var o = page('update', '✏️ Update job — which job?', J.length ? jobRows(J) : noJobs());
  o.__pick = function(pid){
    touchRecent(pid);
    var P = PM(); if (!P || !P.update) { toast('Update job is not on this phone yet — reload.'); return; }
    closePage(); P.update(pid);   /* patch PMFIELD's one screen: stage · % · note · photo · next step · Save */
  };
  o.__retry = updateFlow;
  return o;
}

/* ═════ 📸 GrayCo Photos — the camera first, then which job (patch HOMEPHOTOS, owner 12/23) ═════
   Every photo is kept on the phone the moment it is taken (W._gcPhotos.hold); it leaves only once it is on a job. */
var PH = { items: [], cust: true };
function holdBox(){ try { return (W._gcPhotos && W._gcPhotos.hold) || null; } catch (e) { return null; } }
function whoAmI(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function heldAll(){ var H0 = holdBox(); if (!H0) return Promise.resolve([]); return H0.all().then(function(L){ var m = whoAmI(); return arr(L).filter(function(x){ return x && x.blob && (!x.who || !m || x.who === m); }).sort(function(a, b){ return a.at - b.at; }); }, function(){ return []; }); }
function heldItem(x, on){ var f = x.blob; try { f = new File([x.blob], x.name || 'photo.jpg', { type: x.type || 'image/jpeg', lastModified: x.lm || x.at }); } catch (e) {} return { k: x.k, f: f, on: on !== false, kept: true, rec: x }; }
function keep(it){
  var H0 = holdBox(); if (!H0) return Promise.resolve(false);
  var put = function(f){ return f.arrayBuffer().then(function(b){ return H0.put({ k: it.k, who: whoAmI(), at: Date.now(), name: s(it.f.name) || 'photo.jpg', type: s(f.type) || 'image/jpeg', lm: +it.f.lastModified || Date.now(), blob: new Blob([b], { type: s(f.type) || 'image/jpeg' }) }); }); };
  return put(it.f).catch(function(){ return W._gcPhoneFile ? W._gcPhoneFile.shrink(it.f).then(put) : Promise.reject(new Error('no room')); })   /* a full phone: a smaller copy */
    .then(function(){ it.kept = true; return true; }, function(e){ warn(e); it.kept = false; return false; });
}
function phReset(){ PH.items.forEach(function(x){ if (x.u) try { URL.revokeObjectURL(x.u); } catch (e) {} }); PH.items = []; PH.cust = true; }
function phPage(){ var o = D.getElementById('gc-ps-page'); return o && o.getAttribute('data-ps') === 'photo' ? o : null; }
function photoFlow(opt){
  var wait = !!(opt && opt.wait); phReset();
  var o = page('photo', '📸 GrayCo Photos',
    '<label class="big pri">📷 Take a photo<input type="file" accept="image/*" capture="environment" data-ps-cam></label>' +
    '<label class="big">🖼 Pick from my photos<input type="file" accept="image/*" multiple data-ps-lib></label>' +
    '<div class="m">Take the photos first, then pick the job or type in a new one.</div><div data-ps-held></div>' +
    '<button type="button" class="big" data-ps-gallery style="min-height:52px;font-size:16px;margin-top:14px">All job photos ›</button>', paintWait);
  o.__pick = photoSave;
  if (!wait) try { o.querySelector('[data-ps-cam]').click(); } catch (e) {}   /* in the tap itself: the camera opens at once */
  heldAll().then(function(L){
    if (phPage() !== o) return;
    var w = L.filter(function(x){ return !x.away; }), aw = L.length - w.length, h = o.querySelector('[data-ps-held]');
    if (wait && w.length && !PH.items.length) { PH.items = w.map(function(x){ return heldItem(x); }); photoStep(o); return; }
    if (h) h.innerHTML = (w.length ? '<button type="button" class="big" data-ps-wait>📸 ' + w.length + ' photo' + (w.length === 1 ? '' : 's') + ' waiting for a job ›</button>' : '') + (aw ? '<button type="button" class="big" data-ps-unaway style="min-height:48px;font-size:15px">Show ' + aw + ' put away</button>' : '');
  });
  return o;
}
function photoPick(files){
  var L = Array.prototype.slice.call(files || []).filter(function(f){ return f && (!f.type || /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name || '')); });
  if (!L.length) return;
  var o = phPage(); if (!o) return;
  var N = L.map(function(f, i){ return { k: 'hold:' + Date.now().toString(36) + '_' + i + '_' + Math.random().toString(36).slice(2, 7), f: f, on: true, kept: null }; });
  PH.items = PH.items.concat(N); photoStep(o);
  PH.busy = N.reduce(function(pr, it){ return pr.then(function(){ return keep(it); }); }, PH.busy || Promise.resolve()).then(function(){
    var bad = PH.items.filter(function(x){ return x.kept === false; }).length, e = phPage() && phPage().querySelector('[data-ps-nokeep]');
    if (e) { e.hidden = !bad; if (bad) e.textContent = '⚠ This phone is full: ' + (bad === 1 ? 'one photo is' : bad + ' photos are') + ' only on this page. Pick the job now, before you leave it.'; }
  });
}
function phOn(){ return PH.items.filter(function(x){ return x.on; }); }
function photoStep(o){
  var J = myJobs(), t = o.querySelector('.hd b'), bd = o.querySelector('.bd'); if (t) t.textContent = '📸 Which job?';
  var th = PH.items.map(function(x, i){ if (!x.u) try { x.u = URL.createObjectURL(x.f); } catch (e) {} return '<button type="button" class="phb" data-ps-ph="' + i + '" aria-pressed="' + x.on + '" aria-label="Photo ' + (i + 1) + '">' + (x.u ? '<img alt="" src="' + esc(x.u) + '">' : '📷') + '<i>✓</i></button>'; }).join('');
  bd.innerHTML = '<div class="thumbs">' + th + '</div><div class="m" data-ps-n></div><div class="m" data-ps-nokeep role="status" hidden style="color:#92400e;font-weight:700"></div>' +
    '<label class="big" style="min-height:52px;font-size:16px">＋ Add another photo<input type="file" accept="image/*" multiple data-ps-lib></label>' +
    '<div class="k">Can the customer see them in their portal?</div><div class="seg" data-ps-cust><button type="button" data-v="1" aria-pressed="' + PH.cust + '">👁 Yes</button><button type="button" data-v="0" aria-pressed="' + !PH.cust + '">🔒 No, staff only</button></div>' +
    '<button type="button" class="big pri" data-ps-newjob>＋ New job</button>' + apptRows() + '<div class="k">Or one that is already in</div>' + (J.length ? jobRows(J).replace('Search my jobs (', 'Search jobs and leads (') : noJobs()) + leadRows() +
    '<button type="button" class="big" data-ps-away style="min-height:48px;font-size:15px;margin-top:14px;color:#6b7280">Not needed: put the ticked photos away</button>';
  o.setAttribute('data-ps-step', 'job'); phCount(o);
}
function phCount(o){ var n = phOn().length, e = o.querySelector('[data-ps-n]'); if (e) e.innerHTML = '<b>' + n + ' photo' + (n === 1 ? '' : 's') + '</b>' + (PH.items.length > 1 ? ' ticked. Tap a photo to leave it for another job.' : ''); }
function phDrop(items){ var H0 = holdBox(); PH.items = PH.items.filter(function(x){ return items.indexOf(x) < 0; }); return Promise.resolve(PH.busy).then(function(){ return Promise.all(items.map(function(x){ return H0 ? H0.drop(x.k).catch(function(){}) : null; })); }).then(paintWait); }
/* the ticked photos → GrayCo Photos on this job (its own queue: no signal is fine); off the waiting list only once they are in it */
function photoTo(pid, tag){
  var L = phOn(); if (!L.length) return Promise.resolve({ added: [], dup: 0 });
  return Promise.resolve(W._gcPhotos.capture(String(pid), L.map(function(x){ return x.f; }), tag, { customer: PH.cust })).then(function(r){
    if (((r && r.added && r.added.length) || 0) + ((r && r.dup) || 0) < 1) throw new Error('the photos did not open');
    return phDrop(L).then(function(){ return r; });
  });
}
function photoSave(pid){
  var o = phPage(), L = phOn(); if (!o || !L.length) { if (o) toast('Tick a photo first.'); return; }
  var p = proj(pid), J = myJobs();
  if (!seesAll() && !J.some(function(q){ return s(q.id) === s(pid); })) { toast('That job is not one of yours.'); return; }
  if (!W._gcPhotos || typeof W._gcPhotos.capture !== 'function') { toast('GrayCo Photos is not on this phone yet — reload.'); return; }
  touchRecent(pid);
  var bd = o.querySelector('.bd');
  bd.innerHTML = '<div class="empty">Saving ' + L.length + ' photo' + (L.length === 1 ? '' : 's') + '…</div>';
  photoTo(pid, 'During').then(function(r){
    var n = (r && r.added && r.added.length) || 0, dup = (r && r.dup) || 0, left = PH.items.length;
    if (!D.getElementById('gc-ps-page') || D.getElementById('gc-ps-page') !== o) return;
    var nm = p ? s(p.name) : 'the job';
    bd.innerHTML = '<div id="gc-ps-saved" role="status"><span style="font-size:22px">✓</span><span>Saved — ' + esc(n + ' photo' + (n === 1 ? '' : 's') + ' on ' + nm) + '<small>' + esc(dup ? dup + ' was already there — not added twice. ' : '') + 'They upload on their own.</small></span></div>' +
      (left ? '<button type="button" class="big pri" data-ps-wait>📸 ' + left + ' more waiting for a job ›</button>' : '') +
      '<label class="big' + (left ? '' : ' pri') + '">📷 Take another<input type="file" accept="image/*" capture="environment" data-ps-cam></label><button type="button" class="big" data-ps-home>‹ Home</button>';
    var t = o.querySelector('.hd b'); if (t) t.textContent = '📸 Saved'; S.saved++;
  }, function(e){ warn(e); photoStep(o); toast('Not saved — ' + (e && e.message || 'try again') + '. The photos are still here.'); });
}
/* what is already in: the jobs, the leads without a job, the appointments on neither. own = this person may read it (a PM never reads another PM's) */
function inCrm(){
  var J = myJobs(), all = seesAll(), mineJ = {}, me = {}, out = [], jobOf = {}, L = {}, A = []; J.forEach(function(p){ mineJ[s(p.id)] = 1; });
  try { me = W._gcPmTrack ? W._gcPmTrack.me() : {}; } catch (e) {}
  var priv = all && me.priv !== false, n = low(me.name), em = whoAmI(), named = function(v){ v = low(v && typeof v === 'object' ? v.email || v.name : v); return !!v && (v === n || v === em); };
  arr(C().projects).forEach(function(p){
    if (!p || p.deleted || p.archived || /^(lost|cancell?ed|dead|declined)$/i.test(s(p.status))) return;
    [p.leadId, p.fromLeadId, p.convertedFrom].forEach(function(k){ if (s(k)) jobOf[s(k)] = s(p.id); });
    out.push({ k: 'job', id: s(p.id), name: s(p.name) || s(p.client), who: s(p.client), phone: digits(p.clientPhone || p.phone), email: low(p.clientEmail || p.email), addr: s(p.address || p.jobAddress), own: all || !!mineJ[s(p.id)] });
  });
  var byJob = {}; out.forEach(function(x){ byJob[x.id] = x; });
  allLeads().forEach(function(l){
    if (!l || !s(l.id) || l.deleted || l.archived || s(l.mergedInto) || /lost|dead/i.test(s(l.stage)) || !leadOk(l)) return;
    var pid = jobOf[s(l.id)] || [l.projectId, l.pid, l.jobId, l.convertedTo, l.convertedPid].map(s).filter(function(x){ return byJob[x]; })[0], ph = digits(l.phone || l.clientPhone), e = low(l.email || l.clientEmail);
    if (pid) { var j = byJob[pid]; if (j) { jobOf[s(l.id)] = pid; j.phone = j.phone || ph; j.email = j.email || e; j.addr = j.addr || s(l.address || l.jobAddress); } return; }
    var nm = s(l.client || l.contactName || l.customer || l.name);
    out.push(L[s(l.id)] = { k: 'lead', id: s(l.id), leadId: s(l.id), name: nm || s(l.name), who: nm, phone: ph, email: e, addr: s(l.address || l.jobAddress), type: s(l.type), own: priv || [l.pm, l.pmEmail, l.createdBy, l.addedBy, l.assignedTo, l.apptFor].some(named) });
  });
  arr(C().schedule).forEach(function(r){
    if (!r || !s(r.id) || r.deleted || /cancel/i.test(s(r.status)) || !(s(r.apptKind) || r.type === 'appointment' || r.source === 'sendpm' || (!s(r.vendor) && /^(estimate|site visit|consult)/i.test(s(r.type) + ' ' + s(r.title))))) return;
    var pid = s(r.pid) && byJob[s(r.pid)] ? s(r.pid) : jobOf[s(r.leadId)] || '', l = L[s(r.leadId)], mine = [r.assignee, r.who, r.by, r.createdBy].some(named), day = s(r.date).slice(0, 10), when = day + (s(r.time) ? ' ' + s(r.time) : '');
    var x = pid ? byJob[pid] : l; if (x) { if (l && mine) l.own = true; if (!x.day || Math.abs(Date.parse(day) - Date.now()) < Math.abs(Date.parse(x.day) - Date.now())) { x.day = day; x.when = when; } }
    else out.push(x = { k: 'appt', id: s(r.id), rec: r, name: s(r.customer) || s(r.title), who: s(r.customer), phone: digits(r.phone), email: low(r.email), addr: s(r.address), day: day, when: when, own: priv || mine });
    if (mine) A.push({ x: x, day: day, when: when });
  });
  out.appts = A; return out;
}
function addrOf(a){ var m = low(a).replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').match(/^\s*(\d+)\s+(?:(?:n|s|e|w|north|south|east|west)\s+)?([a-z0-9]{3,})(?:\s+([a-z0-9]+))?/), sf = /^(st|street|rd|road|ave|avenue|dr|drive|ln|lane|cv|cove|ct|court|blvd|cir|circle|pl|place|way|hwy|pkwy)$/; return m ? { n: m[1], a: m[2], b: m[3] && !sf.test(m[3]) ? m[3] : '' } : null; }
/* v = { name, phone, email, address } → { list: his to pick (at most 4), strong: the same phone / e-mail / address, hid: one he may not read } */
function matchOf(IN, v){
  var ph = digits(v.phone), em = low(v.email), a = addrOf(v.address), nm = low(v.name), out = [], hid = false; if (ph.length !== 10) ph = ''; if (!/^\S+@\S+\.\S+$/.test(em)) em = '';
  IN.forEach(function(x){
    var b = a && addrOf(x.addr), why = ph && x.phone === ph ? 'the same phone' : em && x.email === em ? 'the same e-mail' : b && a.n === b.n && a.a === b.a && (!a.b || !b.b || a.b === b.b) ? 'the same address' : '';
    if (why && !x.own) { hid = true; return; }
    if (x.own && (why || (nm.length >= 3 && low(x.name + ' ' + x.who).indexOf(nm) >= 0))) out.push({ x: x, why: why });
  });
  out.sort(function(p, q){ return (q.why ? 2 : 0) + (q.x.k === 'job' ? 1 : 0) - (p.why ? 2 : 0) - (p.x.k === 'job' ? 1 : 0); });
  return { list: out.slice(0, 4), strong: out.some(function(m){ return m.why; }), hid: hid };
}
/* the CRM's typed-text guard refills an empty box for 15 minutes: never one customer's phone or e-mail into another's form */
function noDrafts(){ PH.draft = null; try { if (W._gcClearDrafts) W._gcClearDrafts(); } catch (e) { warn(e); } }
function kindTx(x){ return x.k === 'job' ? 'job' : x.k === 'appt' || x.when ? 'appointment ' + s(x.when) : 'lead'; }
function srcRow(x, sub){ return '<button type="button" class="row" ' + (x.k === 'job' ? 'data-ps-job="' + esc(x.id) + '"' : 'data-ps-from="' + esc(x.k + ':' + x.id) + '"') + ' data-q="' + esc(low([x.name, x.who, x.addr, x.phone].join(' '))) + '"><span class="tx">' + esc(x.name || x.addr || 'Customer') + '<small>' + esc([sub, x.addr].filter(Boolean).join(' · ')) + '</small></span><span class="go">›</span></button>'; }
/* his appointments from yesterday to tomorrow, nearest first: he is standing there */
function apptRows(){
  PH.src = inCrm(); var near = PH.src.appts.map(function(r){ return { r: r, d: Math.abs(Date.parse(r.day + 'T12:00:00') - Date.now()) }; }).filter(function(q){ return q.d < 36 * 36e5 && (q.r.x.k !== 'job' || q.r.x.own); }).sort(function(a, b){ return a.d - b.d; }), seen = {};
  near = near.filter(function(q){ var k = q.r.x.k + q.r.x.id; if (seen[k]) return false; return seen[k] = true; }).slice(0, 5);
  return near.length ? '<div class="k">My appointments</div>' + near.map(function(q){ return srcRow(q.r.x, '📅 ' + q.r.when); }).join('') : '';
}
function leadRows(){ var L = PH.src.filter(function(x){ return x.k === 'lead' && x.own; }).slice(0, 200); return L.length ? '<div class="k">Leads</div><div data-ps-all>' + L.map(function(x){ return srcRow(x, kindTx(x)); }).join('') + '</div>' : ''; }
/* ＋ New job: the Field's ＋ Add job (the same maker), the short form: name, address, phone, e-mail, type of job, notes. from = a lead / appointment that fills it */
function photoNew(from){
  var o = phPage(), F = W._gcField, IN = PH.src || inCrm(), pick = null, none = false; if (!o || !phOn().length) { toast('Tick a photo first.'); return; }
  if (!F || !F.addJob) { toast('＋ Add job is not on this phone yet — reload.'); return; }
  var ID = { client: 'name', address: 'addr', phone: 'phone', email: 'email', type: 'type', scope: 'scope' }, f, g = function(k){ return f.querySelector('#gc-aj-' + ID[k]); }, val = function(k){ return s(g(k).value); };
  function vals(){ return { name: val('client'), phone: val('phone'), email: val('email'), address: val('address') }; }
  function say(m){ var e = f.querySelector('#gc-aj-err'); e.hidden = !m; e.textContent = m || ''; }
  function paint(){
    var bx = f.querySelector('#gc-aj-has'), M = pick ? null : matchOf(IN, vals()), h = '';
    if (pick) h = '<b>✓ ' + esc((pick.k === 'appt' || pick.when ? 'The appointment' : 'The lead') + ' already in: ' + (pick.who || pick.name)) + '</b><button type="button" data-aj-none>Not this one</button>';
    else if (M.list.length && !none) h = '<b>Already in the CRM? Tap it, the photos go there.</b>' + M.list.map(function(m){ return '<button type="button" data-aj-is="' + esc(m.x.k + ':' + m.x.id) + '">' + esc(m.x.name) + '<small>' + esc([kindTx(m.x), m.x.addr, m.why].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') + (M.strong ? '<button type="button" data-aj-none>None of these: a new job</button>' : '');
    if (M && M.hid) h += '<div data-aj-hid>This may already be in the CRM. Ask the office.</div>';
    if (bx.__h !== h) { bx.__h = h; bx.innerHTML = h; } bx.hidden = !h; f.__open = !!(M && M.strong && !none);
  }
  function use(x){
    noDrafts(); if (x.k === 'job') { f.remove(); photoSave(x.id); return; }
    pick = x; if (x.who) g('client').value = x.who; if (x.phone) g('phone').value = x.phone; if (x.email) g('email').value = x.email; if (x.addr) g('address').value = x.addr;
    if (x.type) Array.prototype.some.call(g('type').options, function(q){ if (q.value && low(q.value).indexOf(low(x.type).split(/[\s–-]/)[0]) === 0) { g('type').value = q.value; return true; } return false; });
    say(''); paint();
  }
  F.addJob({ photos: phOn().map(function(x){ return x.u; }),
    wire: function(sheet){
      f = sheet; if (!from && PH.draft) Object.keys(ID).forEach(function(k){ g(k).value = s(PH.draft[k]); });
      f.addEventListener('input', function(e){ var i = e.target; if (/gc-aj-(name|phone|email|addr)/.test(i.id)) { var at = i.closest('.row') || i; at.insertAdjacentElement('afterend', f.querySelector('#gc-aj-has')); none = false; paint(); } say(''); PH.draft = {}; Object.keys(ID).forEach(function(k){ PH.draft[k] = val(k); }); });
      f.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-aj-is],[data-aj-none]'); if (!b) return; e.stopPropagation(); if (b.hasAttribute('data-aj-none')) { pick = null; none = true; say(''); paint(); return; } var k = b.getAttribute('data-aj-is'), x = IN.filter(function(q){ return q.k + ':' + q.id === k; })[0]; if (x) use(x); });
      if (from) { var x = IN.filter(function(q){ return q.k + ':' + q.id === from; })[0]; if (x) use(x); }
    },
    ready: function(d){
      var no = [!d.client && 'the name', !d.address && 'the address', !(digits(d.phone).length >= 10 || /^\S+@\S+\.\S+$/.test(d.email)) && 'a phone or e-mail'].filter(Boolean);
      if (no.length) { say('Still needed: ' + no.join(', ') + '.'); return false; }
      paint(); if (f.__open) { say('Tap the one that is already in, or “None of these”.'); return false; }
      d.type = d.type || 'Other'; if (pick && pick.leadId) d.leadId = pick.leadId; return true;
    },
    save: function(p){
      var mine = seesAll() || !p.__existing || myJobs().some(function(q){ return s(q.id) === s(p.id); }); if (mine) touchRecent(p.id);
      return photoTo(p.id, 'Before').then(function(){
        noDrafts(); var P = PM(); if (pick && pick.k === 'appt' && P && P.saveSched) P.saveSched([Object.assign({}, pick.rec, { pid: s(p.id), updatedAt: new Date().toISOString() })]);   /* the appointment is the job's now */
        closePage(); if (mine) try { W._gcPhotos.open(p.id); } catch (e) { warn(e); }
        return mine;
      });
    } });
}
function photoAway(on){
  var H0 = holdBox(), L = on ? phOn() : []; if (!H0) return;
  if (on) { Promise.resolve(PH.busy).then(function(){ return heldAll(); }).then(function(A){ var ks = L.map(function(x){ return x.k; }); return Promise.all(A.filter(function(x){ return ks.indexOf(x.k) >= 0; }).map(function(x){ return H0.put(Object.assign({}, x, { away: true })); })); }).then(function(){ PH.items = PH.items.filter(function(x){ return L.indexOf(x) < 0; }); paintWait(); var o = phPage(); if (o) { if (PH.items.length) photoStep(o); else closePage(); } }); return; }
  heldAll().then(function(A){ return Promise.all(A.filter(function(x){ return x.away; }).map(function(x){ return H0.put(Object.assign({}, x, { away: false })); })); }).then(function(){ paintWait(); photoFlow({ wait: true }); });
}
/* 📸 N photos waiting for a job: a line at the top of Home until they are on one */
function paintWait(){
  return heldAll().then(function(L){
    var el = D.querySelector('#_gcJobPick.gc-fh'), b = D.getElementById('gc-ps-wait'), n = L.filter(function(x){ return !x.away; }).length;
    if (!n || !el) { if (b) b.remove(); return n; }
    css();
    if (!b) { b = D.createElement('button'); b.type = 'button'; b.id = 'gc-ps-wait'; b.setAttribute('data-gc-keep', '1'); b.setAttribute('data-ps-wait', ''); }
    var tx = '📸 ' + n + ' photo' + (n === 1 ? '' : 's') + ' waiting for a job ›'; if (b.textContent !== tx) b.textContent = tx;
    var tp = el.querySelector(':scope > .fh-top'); if (b.parentNode !== el) { if (tp) tp.insertAdjacentElement('afterend', b); else el.insertBefore(b, el.firstChild); }
    return n;
  });
}
[1500, 5000, 12000].forEach(function(ms){ later(paintWait, ms); });
W.addEventListener('pointerup', function(){ later(paintWait, 700); }, { capture: true, passive: true });

/* ═════ 🧾 Snap a receipt — the Field's own expense screen, as a page, camera first ═════ */
function receiptFlow(){
  if (typeof W._gcFieldLogExpense !== 'function') { toast('The receipt reader is not on this phone yet.'); return; }
  closePage();
  try { W._gcFieldLogExpense(); } catch (e) { warn(e); }
  var ov = D.getElementById('_gcLogExpOv'); if (!ov) return;
  css(); ov.classList.add('gc-ps-exp'); ov.setAttribute('data-gc-keep', '1');
  var card = ov.firstElementChild; if (!card) return;
  card.classList.add('gc-ps-expcard');
  var x = ov.querySelector('#_leX'); if (x && x.parentNode && x.parentNode.parentNode === card) x.parentNode.classList.add('gc-ps-hide');
  var hd = D.createElement('div'); hd.className = 'gc-ps-exphd'; hd.innerHTML = '<button type="button" class="gc-ps-back" data-ps-expback aria-label="Back">‹ Back</button><b>🧾 Snap a receipt</b>';
  ov.insertBefore(hd, card);
  /* the photo on top: camera → amount / job (the receipt reader fills them) → Save */
  var ph = ov.querySelector('#_lePhoto'), pv = ov.querySelector('#_lePhotoPrev'), lb = ph && ph.previousElementSibling;
  var top = card.querySelector('.gc-ps-hide') ? card.querySelector('.gc-ps-hide').nextSibling : card.firstChild;
  if (ph && ph.parentNode === card) {
    if (lb && lb.tagName === 'LABEL') { lb.textContent = '📷 Receipt photo'; card.insertBefore(lb, top); }
    card.insertBefore(ph, top); if (pv && pv.parentNode === card) card.insertBefore(pv, top);
    try { ph.click(); } catch (e) {}   /* in the tap itself: the camera opens at once */
  }
  S.pages++; S.opened.receipt = (S.opened.receipt || 0) + 1; S.last = 'receipt';
  fitBar();
  return ov;
}
function receiptWatch(ov){
  var t0 = Date.now();
  (function tick(){
    later(function(){
      var msg = ov.querySelector('#_leMsg'), m = msg ? s(msg.textContent) : '';
      if (!ov.isConnected) { if (/✅|saved|sent/i.test(ov.__psMsg || '')) saved('Saved — the receipt is on the job', ov.__psMsg.replace(/^✅\s*/, '')); return; }
      if (m) ov.__psMsg = m;
      if (Date.now() - t0 < 20000) tick();
    }, 300);
  })();
}

/* ═════ 🏗 Bid portal — the open bids by due date ═════ */
function bidDue(l){ return s(l.bidDue || l.bidDueDate || l.dueDate).slice(0, 10); }
function openLeadRec(l){ return l && !l.deleted && !l.archived && !l.mergedInto && !l.converted && !/^(won|lost|dead|converted|closed|declined|junk|archived)/i.test(s(l.stage || l.status)); }
function bids(){
  return allLeads().filter(function(l){ return openLeadRec(l) && leadOk(l) && (bidDue(l) || /bid/i.test(s(l.stage) + ' ' + s(l.status) + ' ' + s(l.leadKind) + ' ' + s(l.type))); })
    .sort(function(a, b){ var x = bidDue(a) || '9999', y = bidDue(b) || '9999'; return x < y ? -1 : x > y ? 1 : 0; });
}
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function md(y){ try { return new Date(y + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (e) { return y; } }
function leadName(l){ return s(l.client || l.contactName || l.contact || l.name) || 'A lead'; }
function BPX(){ try { return W._gcSys && W._gcSys.bp ? W._gcSys.bp : null; } catch (e) { return null; } }
function cnt(v){ return Array.isArray(v) ? v.length : (+v || 0); }
function bpJobs(){
  var X = BPX(), L = []; try { L = X ? arr(X.jobs()) : []; } catch (e) {}
  return L.filter(function(j){ return !j.deleted && !j.archived && !/^(closed|won|lost|awarded)$/i.test(s(j.status)) && j.visibility !== 'draft'; })
    .sort(function(a, b){ var x = s(a.due) || '9999', y = s(b.due) || '9999'; return x < y ? -1 : x > y ? 1 : 0; });
}
var BPW = { at: 0 };
function bidFlow(){
  var X = BPX(), t = today(), J0 = bpJobs(), JM = J0.filter(bpMine), J = (BPV.all || !X) ? J0 : JM, L = X ? [] : bids();   /* PHONEBIDEDIT: my bid jobs first */
  var rows = J.slice(0, 200).map(function(j){
    var d = s(j.due).slice(0, 10), late = d && d < t, nb = cnt(j.bids), ni = cnt(j.invited);
    return '<button type="button" class="row" data-ps-bp="' + esc(j.id) + '" data-q="' + esc(low([j.title, j.address, j.po, j.trades].join(' '))) + '"><span class="tx">' + esc(s(j.title) || s(j.address) || 'Bid job') + '<small>' + esc([s(j.address), ni ? ni + ' invited' : '', nb ? nb + ' sub bid' + (nb === 1 ? '' : 's') : ''].filter(Boolean).join(' · ')) + '</small></span>' +
      (d ? '<span class="chip' + (late ? ' r' : '') + '">Due ' + esc(md(d)) + '</span>' : '') + '<span class="go">›</span></button>';
  }).concat(L.slice(0, 200).map(function(l){
    var d = bidDue(l), late = d && d < t;
    return '<button type="button" class="row" data-ps-lead="' + esc(l.id) + '" data-q="' + esc(low([leadName(l), l.name, l.address].join(' '))) + '"><span class="tx">' + esc(s(l.name) || leadName(l)) + '<small>' + esc(s(l.address)) + '</small></span>' + (d ? '<span class="chip' + (late ? ' r' : '') + '">Due ' + esc(md(d)) + '</span>' : '') + '<span class="go">›</span></button>';
  })).join('');
  var n = J.length + L.length, wait = X && !rows && !(X.at && X.at());
  var sw = X ? '<div class="two" role="tablist" aria-label="Which bid jobs" style="margin:0 0 10px"><button type="button" class="big' + (BPV.all ? '' : ' pri') + '" data-ps-bpmine="1" role="tab" aria-selected="' + !BPV.all + '" style="min-height:52px;font-size:16px;margin:0">👤 My bid jobs (' + JM.length + ')</button><button type="button" class="big' + (BPV.all ? ' pri' : '') + '" data-ps-bpall="1" role="tab" aria-selected="' + !!BPV.all + '" style="min-height:52px;font-size:16px;margin:0">All open (' + J0.length + ')</button></div>' : '';
  var o = page('bids', '🏗 Bid portal', sw + '<input type="search" data-ps-q placeholder="🔍 Search bid jobs" autocomplete="off"><div class="k">' + (X && !BPV.all ? 'Bid jobs I am on' : 'Open bid jobs') + ' (' + n + ') — soonest due first</div><div data-ps-all>' + rows + '</div>' +
    (n ? '<div class="empty" data-ps-none hidden>No bid job matches.</div>' : '<div class="empty">' + (wait ? '⏳ Getting the bid jobs…' : X && !BPV.all ? 'No open bid jobs with you on them — tap All open to see every bid job.' : 'No open bid jobs right now.') + '</div>') +
    '<button type="button" class="big" data-ps-fullbp style="margin-top:14px">🏗 The full Bid portal (invites · sub bids) ›</button>');
  /* the bid jobs come from the bid portal (patch SYS's own list, kept a minute): asked for on this tap, the page fills when they come */
  if (X && X.load) {
    var at0 = 0; try { at0 = +X.at() || 0; } catch (e) {}
    try { X.load(); } catch (e) { warn(e); }
    var t0 = Date.now();
    (function tick(){ later(function(){
      var cur = D.getElementById('gc-ps-page'); if (cur !== o) return;
      var at = 0; try { at = +X.at() || 0; } catch (e) {}
      if (at && at !== at0) { var bd = o.querySelector('.bd'), st = bd ? bd.scrollTop : 0, q = o.querySelector('[data-ps-q]'), qv = q ? q.value : '', qon = !!q && D.activeElement === q; var n2 = bidFlow(); var q2 = n2 && n2.querySelector('[data-ps-q]'); if (q2 && qv) { q2.value = qv; filterRows(n2, qv); } if (q2 && qon) { try { q2.focus({ preventScroll: true }); q2.setSelectionRange(qv.length, qv.length); } catch (e) {} }   /* patch TYPECALM */ if (st && n2) n2.querySelector('.bd').scrollTop = st; return; }
      if (Date.now() - t0 < 12000) tick();
    }, 300); })();
  }
  return o;
}
function bpPage(id){
  var j = bpJobs().filter(function(x){ return s(x.id) === s(id); })[0]; if (!j) { toast('That bid job is not on this phone yet.'); return null; }
  var ad = s(j.address), d = s(j.due).slice(0, 10), od = s(j.ourDue).slice(0, 10);
  var r = function(k, v){ return v ? '<div class="r"><span class="kk">' + esc(k) + '</span><span class="vv">' + v + '</span></div>' : ''; };
  var tr = Array.isArray(j.trades) ? j.trades.map(function(x){ return typeof x === 'object' ? s(x.trade || x.name) : s(x); }).filter(Boolean).join(', ') : s(j.trades);
  var h = '<div class="nm">' + esc(s(j.title) || 'Bid job') + '</div>' +
    (ad ? '<a class="big" href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener">🧭 Navigate</a>' : '') +
    '<div class="info">' + r('Subs due', esc(d ? md(d) + (j.dueTime ? ' · ' + s(j.dueTime) : '') : '')) + r('Our bid due', esc(od ? md(od) + (j.ourDueTime ? ' · ' + s(j.ourDueTime) : '') : '')) +
      r('Address', esc(ad)) + r('PO', esc(s(j.po))) + r('Trades', esc(tr)) + r('Invited', esc(cnt(j.invited) ? String(cnt(j.invited)) : '')) + r('Sub bids', esc(cnt(j.bids) ? String(cnt(j.bids)) : '')) +
      r('Status', esc([s(j.status), s(j.visibility)].filter(Boolean).join(' · '))) + r('Posted by', esc(s(j.postedByName || j.postedBy))) + '</div>' +
    (bpCanEdit(j) ? '<button type="button" class="big pri" data-ps-bpedit="' + esc(j.id) + '">✏️ Edit this bid job</button>' : '') +   /* PHONEBIDEDIT */
    (j.leadId && leadById(j.leadId) ? '<button type="button" class="big" data-ps-lead="' + esc(j.leadId) + '">🧲 The lead ›</button>' : '') +
    '<button type="button" class="big" data-ps-fullbp>🏗 Invites · sub bids in the full Bid portal ›</button>';
  return page('bid', '🏗 ' + (s(j.title) || 'Bid job'), h, bidFlow);
}

/* ═════ PHONEBIDEDIT: my bid jobs · ✏️ edit a bid job ═════ */
var BPV = { all: false };
function bpEm(){ try { var A = W.__GC_AUTH__; var e = A && A.email && A.email(); if (e) return low(e); } catch (e) {} return ''; }
function bpNm(){ var em = bpEm(); if (!em) return ''; var u = arr(C().users).filter(function(x){ return low(x.email) === em; })[0]; return low(u && u.name); }
function bpMe(){ try { var st = W._gcSys && W._gcSys.state ? W._gcSys.state() : null; return (st && st.me) || {}; } catch (e) { return {}; } }
function bpAllRole(){ var m = bpMe(); return !!(m.canInvite || m.admin || m.estimator || m.office); }
function bpMine(j){
  var em = bpEm(), nm = bpNm(); if (!em && !nm) return false;
  var eq = function(v){ v = low(v).trim(); return !!v && (v === em || (!!nm && v === nm)); };
  if ([j.postedBy, j.pmEmail, j.pmName, j.postedByName].some(eq)) return true;
  var l = j.crmLeadId ? leadById(j.crmLeadId) : null;
  if (l && [l.pm, l.estimator, l.apm, l.assistantPm, l.pmEmail, l.estimatorEmail, l.apmEmail].some(eq)) return true;
  var p = j.crmProjectId ? proj(j.crmProjectId) : null;
  if (p && [p.pm, p.apm, p.assistantPm, p.estimator, p.pmEmail, p.apmEmail].some(eq)) return true;
  return false;
}
function bpCanEdit(j){ return bpAllRole() || bpMine(j); }
function bpJob(id){ return bpJobs().filter(function(x){ return s(x.id) === s(id); })[0] || null; }
function bpEdit(id){
  var j = bpJob(id); if (!j) { toast('That bid job is not on this phone yet.'); return null; }
  var f = function(k, lab, v, type, hint){ return '<label class="bpe" style="display:block;margin:0 0 12px"><span style="display:block;font-weight:800;font-size:14px;margin:0 2px 6px;color:#374151">' + esc(lab) + (hint ? ' <small style="font-weight:600;color:#6b7280">' + esc(hint) + '</small>' : '') + '</span>' +
    (type === 'ta' ? '<textarea data-bpe="' + k + '" rows="4">' + esc(v) + '</textarea>' : '<input type="' + (type || 'text') + '" data-bpe="' + k + '" value="' + esc(v) + '" style="width:100%;min-height:50px;border:1px solid #d1d5db;border-radius:12px;padding:10px 14px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff">') + '</label>'; };
  var tr = Array.isArray(j.trades) ? j.trades.map(function(x){ return typeof x === 'object' ? s(x.trade || x.name) : s(x); }).filter(Boolean).join(', ') : s(j.trades);
  var h = f('title', 'Job name', s(j.title)) + f('address', 'Site address', s(j.address), 'text', '(subs see it)') +
    '<div class="two">' + f('due', 'Subs due', s(j.due).slice(0, 10), 'date') + f('dueTime', 'Time', s(j.dueTime), 'time') + '</div>' +
    '<div class="two">' + f('ourDue', 'Our bid due', s(j.ourDue).slice(0, 10), 'date', '(staff only)') + f('ourDueTime', 'Time', s(j.ourDueTime), 'time') + '</div>' +
    f('trades', 'Trades', tr, 'ta', '(comma between trades)') +
    '<div class="m" data-bpe-msg style="color:#b91c1c;font-weight:700;margin:0 2px 10px"></div>' +
    '<button type="button" class="big pri" data-ps-bpsave="' + esc(j.id) + '">💾 Save</button>' +
    '<p class="m" style="color:#6b7280;font-size:14px;margin:4px 2px 0">A change subs see (the due date, the address) sends the invited subs an update — the same as 📂 Manage on a computer. Plans, addenda and invites: 🏗 the full Bid portal.</p>';
  return page('bidedit', '✏️ Edit bid job', h, function(){ return bpPage(id); });
}
function bpSave(btn){
  var id = btn.getAttribute('data-ps-bpsave'), o = D.getElementById('gc-ps-page'), j = bpJob(id); if (!o || !j) return;
  var v = function(k){ var e = o.querySelector('[data-bpe="' + k + '"]'); return e ? s(e.value).trim() : ''; };
  var say = function(m){ var e = o.querySelector('[data-bpe-msg]'); if (e) e.textContent = m; };
  var tr0 = Array.isArray(j.trades) ? j.trades.map(function(x){ return typeof x === 'object' ? s(x.trade || x.name) : s(x); }).filter(Boolean).join(', ') : s(j.trades);
  var split = function(t){ return t.split(/[,\n;]/).map(function(x){ return x.trim(); }).filter(Boolean); };
  if (!v('title')) { say('Give the job a name.'); return; }
  var body = { op: 'details', jobId: id }, n = 0;
  if (v('title') !== s(j.title).trim()) { body.title = v('title'); n++; }
  if (v('address') !== s(j.address).trim()) { body.address = v('address'); n++; }
  if (v('due') !== s(j.due).slice(0, 10) || v('dueTime') !== s(j.dueTime)) { body.due = v('due'); body.dueTime = v('dueTime'); n++; }
  if (v('ourDue') !== s(j.ourDue).slice(0, 10) || v('ourDueTime') !== s(j.ourDueTime)) { body.ourDue = v('ourDue'); body.ourDueTime = v('ourDueTime'); n++; }
  if (split(v('trades')).join('|').toLowerCase() !== split(tr0).join('|').toLowerCase()) { body.trades = split(v('trades')); n++; }
  if (!n) { toast('Nothing changed.'); bpPage(id); return; }
  if ((body.due !== undefined || body.ourDue !== undefined) && v('due') && v('ourDue') && v('ourDue') < v('due')) { say('Our bid due (' + md(v('ourDue')) + ') is before the subs\' due date (' + md(v('due')) + ') — check the dates.'); return; }
  var F = W._gcSys && W._gcSys.fn; if (!F) { say('The bid portal is not on this phone yet — try again in a moment.'); return; }
  btn.disabled = true; btn.textContent = '⏳ Saving…'; say('');
  F('bid-hub', body).then(function(r){
    ['title', 'address', 'due', 'dueTime', 'ourDue', 'ourDueTime'].forEach(function(k){ if (body[k] !== undefined) j[k] = body[k]; });
    if (r && r.due !== undefined) j.due = r.due; if (r && r.dueTime !== undefined) j.dueTime = r.dueTime; if (r && r.trades) j.trades = r.trades.join(', ');
    var nt = (r && r.notice) || {};
    toast('✓ Saved' + (nt.status === 'waiting' ? ' — the subs\' update waits in ✅ Approvals' : nt.sent ? ' — the invited subs were told' : ''));
    try { var X = BPX(); if (X && X.load) X.load(true); } catch (e) {}
    bpPage(id);
  }, function(e){ btn.disabled = false; btn.textContent = '💾 Save'; say(s(e && e.message) || 'Not saved — try again.'); });
}

/* ═════ a lead / a bid — its own simple page ═════ */
function leadPage(id, from){
  var l = leadById(id);
  if (!l) { toast('That lead is not on this phone yet.'); return null; }
  var ph = digits(l.phone || l.clientPhone || l.contactPhone || l.cell), em = s(l.email || l.clientEmail || l.contactEmail), ad = s(l.address || l.jobAddress || l.siteAddress);
  var r = function(k, v){ return v ? '<div class="r"><span class="kk">' + esc(k) + '</span><span class="vv">' + v + '</span></div>' : ''; };
  var due = bidDue(l), fu = s(l.nextAt || l.followUpDate || l.followUpAt || l.followUp).slice(0, 10);
  var h = '<div class="nm">' + esc(leadName(l)) + '</div>' +
    '<div class="two">' + (ph ? '<a class="big pri" href="tel:' + esc(ph) + '">📞 Call</a>' : '<span class="big" style="opacity:.5">📞 No phone</span>') + (ad ? '<a class="big" href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener">🧭 Navigate</a>' : '<span class="big" style="opacity:.5">🧭 No address</span>') + '</div>' +
    '<div class="info">' + r('Job', esc(s(l.name) !== leadName(l) ? s(l.name) : '')) + r('Stage', esc(s(l.stage || l.status))) + r('PM', esc(s(l.pm || l.assignedTo))) + r('GC', esc(s(l.gc || l.gcName || l.company))) +
      r('Bid due', esc(due ? md(due) + (l.bidDueTime || l.dueTime ? ' · ' + s(l.bidDueTime || l.dueTime) : '') : '')) + r('Follow up', esc(fu ? md(fu) : '')) +
      r('Phone', ph ? '<a href="tel:' + esc(ph) + '">' + esc(s(l.phone || l.clientPhone || l.contactPhone || l.cell)) + '</a>' : '') + r('E-mail', em ? '<a href="mailto:' + esc(em) + '">' + esc(em) + '</a>' : '') +
      r('Address', esc(ad)) + r('Source', esc(s(l.source || l.leadSource))) + r('Notes', esc(s(l.notes || l.description).slice(0, 1200))) + '</div>' +
    '<button type="button" class="big" data-ps-appt="' + esc(l.id) + '">📅 New appointment</button>' +
    '<button type="button" class="big" data-ps-fulllead="' + esc(l.id) + '">📋 The full lead ›</button>';
  var o = page('lead', (from === 'bids' ? '🏗 ' : '🧲 ') + leadName(l), h, from === 'bids' ? bidFlow : null);
  return o;
}

/* ═════ the taps ═════ */
function stop(ev){ ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); }
function homeTile(t){
  var b = t.closest('#_gcJobPick.gc-fh .gc-pmf-t[data-pmf-a]'); if (!b) return t.closest('#_gcJobPick.gc-fh [data-ra-a="bidportal"]') ? 'bidportal' : '';   /* PHONEBIDEDIT: the estimator's Home tile too */
  var a = b.getAttribute('data-pmf-a');
  return /^(update|photo|receipt|bidportal)$/.test(a) ? a : '';
}
function go(a){
  if (a === 'update') return updateFlow();
  if (a === 'photo') return photoFlow();
  if (a === 'receipt') return receiptFlow();
  if (a === 'bidportal') return bidFlow();
}
/* a save on patch PMFIELD's pages (new appointment / schedule work / update): "✓ Saved" once it is saved */
function watchSave(b, kind){
  var P = PM(), s0 = 0; try { s0 = +(P && P.state ? P.state().saves : 0) || 0; } catch (e) {}
  var sh = b.closest('.gc-pmf-sheet'), err = sh && sh.querySelector('[data-f="err"]'), e0 = err ? s(err.textContent) : '', t0 = Date.now();
  var pid = b.getAttribute('data-pid'), p = pid ? proj(pid) : null;
  (function tick(){
    later(function(){
      var n = 0; try { n = +(P && P.state ? P.state().saves : 0) || 0; } catch (e) {}
      if (kind === 'update') {
        if (sh && !sh.isConnected) { saved('Saved — ' + (p ? s(p.name) : 'the job') + ' updated'); return; }
      } else if (n > s0) { later(function(){ saved(kind === 'work' ? 'Saved — on the schedule' : 'Saved — on your schedule', ((W.navigator && W.navigator.onLine === false) || (W.__gcSyncBackoff && W.__gcSyncBackoff.failStreak > 0)) ? 'No signal: it is on this phone and goes to the office by itself.' : 'The office sees it on the Desk.');/* patch SAYSENT */ }, 50); return; }
      if (err && s(err.textContent) && s(err.textContent) !== e0 && !/saving/i.test(s(b.textContent))) return;   /* it said why (inline) */
      if (Date.now() - t0 < 15000) tick();
    }, 200);
  })();
}
/* the phone's other list pages (☑ To-dos, 🧲 Leads … patch FIELDSIMPLE's) get the same ‹ Back at the top (their own close) */
function fsBack(){
  Array.prototype.forEach.call(D.querySelectorAll('.gc-fs-sheet:not([data-ps-fs])'), function(o){
    o.setAttribute('data-ps-fs', '1');
    var hd = o.querySelector('.in > .hd'); if (!hd || hd.querySelector('.gc-ps-back')) return;
    var b = D.createElement('button'); b.type = 'button'; b.className = 'gc-ps-back'; b.setAttribute('data-fs-x', ''); b.setAttribute('aria-label', 'Back'); b.textContent = '‹ Back';
    hd.insertBefore(b, hd.firstChild); o.classList.add('gc-ps-fsb');
  });
}
function onClick(ev){
  if (!on()) return;
  var t = ev.target; if (!t || !t.closest) return;
  var sv = D.getElementById('gc-ps-saved'); if (sv && !sv.contains(t)) sv.remove();
  var pg = t.closest('#gc-ps-page');
  if (pg) {
    if (t.closest('[data-ps-back]')) { stop(ev); var bk = PG.back; closePage(); if (bk) bk(); return; }
    if (t.closest('[data-ps-home]')) { stop(ev); closePage(); return; }
    if (t.closest('[data-ps-newjob]')) { stop(ev); photoNew(); return; }   /* patch HOMEPHOTOS */
    var fr = t.closest('[data-ps-from]'); if (fr) { stop(ev); photoNew(fr.getAttribute('data-ps-from')); return; }
    if (t.closest('[data-ps-wait]')) { stop(ev); photoFlow({ wait: true }); return; }
    if (t.closest('[data-ps-away]')) { stop(ev); photoAway(true); return; }
    if (t.closest('[data-ps-unaway]')) { stop(ev); photoAway(false); return; }
    if (t.closest('[data-ps-gallery]')) { stop(ev); closePage(); try { W._gcPhotos.open(); } catch (e) { warn(e); } return; }
    var pb = t.closest('[data-ps-ph]'); if (pb) { stop(ev); var pi = PH.items[+pb.getAttribute('data-ps-ph')]; if (pi) { pi.on = !pi.on; pb.setAttribute('aria-pressed', String(pi.on)); phCount(pg); } return; }
    if (t.closest('[data-ps-retry]')) { stop(ev); if (pg.__retry) pg.__retry(); else closePage(); return; }
    var jb = t.closest('[data-ps-job]'); if (jb) { stop(ev); if (pg.__pick) pg.__pick(jb.getAttribute('data-ps-job')); return; }
    var cs = t.closest('[data-ps-cust] button'); if (cs) { stop(ev); Array.prototype.forEach.call(cs.parentNode.children, function(x){ x.setAttribute('aria-pressed', String(x === cs)); }); PH.cust = cs.getAttribute('data-v') === '1'; return; }
    var bj = t.closest('[data-ps-bp]'); if (bj) { stop(ev); bpPage(bj.getAttribute('data-ps-bp')); return; }
    var be = t.closest('[data-ps-bpedit]'); if (be) { stop(ev); bpEdit(be.getAttribute('data-ps-bpedit')); return; }   /* PHONEBIDEDIT */
    var bs = t.closest('[data-ps-bpsave]'); if (bs) { stop(ev); if (!bs.disabled) bpSave(bs); return; }
    if (t.closest('[data-ps-bpmine]')) { stop(ev); BPV.all = false; bidFlow(); return; }
    if (t.closest('[data-ps-bpall]')) { stop(ev); BPV.all = true; bidFlow(); return; }
    var ld = t.closest('[data-ps-lead]'); if (ld) { stop(ev); leadPage(ld.getAttribute('data-ps-lead'), /^bid/.test(pg.getAttribute('data-ps')) ? 'bids' : 'leads'); return; }
    var ap = t.closest('[data-ps-appt]'); if (ap) { stop(ev); var lid = ap.getAttribute('data-ps-appt'); closePage(); try { if (PM() && PM().appt) PM().appt({ leadId: lid }); } catch (e) { warn(e); } return; }
    var fl = t.closest('[data-ps-fulllead]'); if (fl) { stop(ev); var id = fl.getAttribute('data-ps-fulllead'); closePage(); try { var sh0 = D.getElementById('gc-fs-sh'); if (sh0) sh0.remove(); if (typeof W._gcOpenLead === 'function') W._gcOpenLead(id); } catch (e) { warn(e); } return; }
    if (t.closest('[data-ps-fullbp]')) { stop(ev); closePage(); try { if (W._gcRA && W._gcRA.run) W._gcRA.run('bidportal'); } catch (e) { warn(e); } return; }
    return;
  }
  /* the bottom bar while a page of ours is open: the page goes (the tab does its own thing) */
  if (t.closest('#gc-fh-tabs')) { if (D.getElementById('gc-ps-page')) closePage(); var rx = D.querySelector('#_gcLogExpOv.gc-ps-exp'); if (rx) rx.remove(); return; }
  /* 🧾 the receipt page */
  var xo = t.closest('#_gcLogExpOv.gc-ps-exp');
  if (xo) {
    if (t.closest('[data-ps-expback]')) { stop(ev); xo.remove(); return; }
    if (t.closest('#_leSave') && !xo.__psWatch) { xo.__psWatch = 1; receiptWatch(xo); }
    return;
  }
  if (t.closest('#gc-ps-wait')) { stop(ev); photoFlow({ wait: true }); return; }   /* patch HOMEPHOTOS */
  /* 🏠 the Home tiles */
  var a = homeTile(t); if (a) { stop(ev); try { go(a); } catch (e) { warn(e); toast('That did not open — tap again.'); } return; }
  /* 🧲 Leads list: Open › = the lead's own simple page */
  var lo = t.closest('#gc-fs-sh[data-fs-leads] [data-fs-ldo]');
  if (lo) { var r0 = lo.closest('[data-fs-ld]'); if (r0) { stop(ev); leadPage(r0.getAttribute('data-fs-ld'), 'leads'); } return; }
  /* 🗑 Cancel on a schedule page: a second tap, no pop-up dialog */
  var cb = t.closest('.gc-pmf-sheet [data-pmf-a="cancel"]');
  if (cb) {
    if (typeof W._gcSheet === 'function') return;   /* patch CANCELONCE: the "Cancel it?" sheet asks, once */
    if (!cb.classList.contains('gc-ps-arm')) { stop(ev); cb.classList.add('gc-ps-arm'); cb.setAttribute('data-ps-was', cb.textContent); cb.textContent = '🗑 Tap again to take it off the schedule for everyone'; return; }
    var oc = W.confirm; W.confirm = function(){ return true; }; later(function(){ if (W.confirm !== oc) W.confirm = oc; }, 0);   /* the second tap is the yes */
    return;
  }
  var sb = t.closest('.gc-pmf-sheet [data-pmf-a="save"], .gc-pmf-sheet [data-pmf-a="usave"]');
  if (sb && !sb.disabled) { var sh = sb.closest('.gc-pmf-sheet'), k = sb.getAttribute('data-pmf-a') === 'usave' ? 'update' : ((sh && sh.querySelector('.gc-pmf-f')) ? sh.querySelector('.gc-pmf-f').getAttribute('data-kind') : 'appt'); watchSave(sb, k); }
}
function onInput(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var pg = t.closest('#gc-ps-page'); if (!pg) return;
  if (t.hasAttribute('data-ps-q')) filterRows(pg, t.value);
}
function onChange(ev){
  var t = ev.target; if (!t || !t.closest) return;
  var pg = t.closest('#gc-ps-page'); if (!pg) return;
  if ((t.hasAttribute('data-ps-cam') || t.hasAttribute('data-ps-lib')) && pg.getAttribute('data-ps') === 'photo') {
    photoPick(t.files);   /* patch HOMEPHOTOS: kept on the phone at once */
  }
}
W.addEventListener('click', onClick, true);
/* (patch FIELDSIMPLE takes its own taps first and stops them: the look after its list page opens comes from the finger lifting) */
W.addEventListener('pointerup', function(){ if (!on()) return; [0, 80, 250, 600].forEach(function(ms){ later(fsBack, ms); }); }, { capture: true, passive: true });
D.addEventListener('input', onInput, true);
D.addEventListener('change', onChange, true);
barMark();
W.addEventListener('load', function(){ barMark(); if (on()) fitBar(); });

W._gcPhoneSimple = {
  state: function(){ return { on: on(), phone: phone(), page: (D.getElementById('gc-ps-page') || { getAttribute: function(){ return ''; } }).getAttribute('data-ps'), pages: S.pages, opened: S.opened, saved: S.saved, last: S.last, bar: on() && !H.classList.contains('gc-ps-off'), barH: BARH }; },
  open: function(a){ return go(a); }, page: page, waiting: paintWait,   /* patch HOMEPHOTOS */ lead: function(id){ return leadPage(id, 'leads'); }, close: closePage, bar: barMark
};
try { console.log('[GC] 📱 Phone pages: the Home tiles open simple full-screen pages, a compact bottom bar (patch PHONESIMPLE) — _gcPhoneSimple.state()'); } catch (e) {}
})(typeof window !== 'undefined' ? window : null, typeof document !== 'undefined' ? document : null);
