/* __GC_PATCH_FIELDSIMPLE__ — GrayCo Field, simple for the PM on a phone (tools/patch_FIELDSIMPLE.py, owner 12/5).   (patch FIELDSIMPLE)
   "The phone app is meant to make everything easy for the PM; desktop is where you use tools."
   WHO: a PM / APM (by ROLE — window._gcRP.role(), never a name) on a phone (≤ 600 px). Admins and owners keep every tool; the
   office and every desk are not touched. Off on this device: localStorage gc_fieldsimple_off = '1'.
   🏠 HOME — Today on top, then 9 big buttons: ✏️ Update a job · 📸 Add photos · 🧾 Snap a receipt · 📐 New estimate · 📄 Add documents ·
     📅 New appointment · 🛠 Schedule crew / sub · 💬 Messages · 🎤 Speak (its sheet picks the job). ➕ More: 🧰 Work order · Daily log ·
     To-dos · Punch item · Follow-ups · Send a PDF estimate · Bid portal · My week numbers · Jobs missing info. "⚡ Needs you" only when
     something waits. Today's job cards: 🧭 Navigate · 📞 Call · Open job. (📋 Paste a text lives inside 📐 New estimate — patch PHONEEST.)
   🗂 JOB PAGE — 📞 Call · 🧭 Navigate on top; the job's info (customer, phone, e-mail, address, PM, stage, insurance / claim, notes) with
     ✏️ Edit job info (a phone form: the job through _gcAut.saveProject, the customer's contact through _gcAut.saveCustomer — an existing
     customer only, nothing new is made); 8 buttons by stage (✏️ Update · 📸 Photos · 🧾 Receipt · 📅 Schedule · 💬 Message ·
     📐 Estimate while bidding / 🔁 Change order once active · 📄 Documents · ☐ Punch / final, 🧰 Work orders on an account job) and
     🌐 Customer portal · ⚙️ Automations side by side (they open the existing screens — neither sends anything). Everything else is
     under ➕ More for this job. Computer-only for a PM (hidden on the phone): entering invoices, profit, sub agreements, the paperwork
     set-up table, 🖨 Print all, the product library, the schedule settings. Plain words: Add documents · Subs on this job ·
     Show to customer.
   📄 DOCUMENTS (job page, a PM or an admin on a phone): every paper on the job, wherever it was saved (patch FIELDPORTAL2's list + the
     sources added here: permits' cards, work orders' files, the job's own file lists, subs' COIs, photos the customer added in the
     portal), each with ⬇️ Download (the real file, its own name) and 🖨 Print; ⬇️ Download all = one ZIP (patch FIELDDOCS' ZIP).
     The file store's own reads (no public links). Sub cost papers stay where they are hidden today.
   👁 View as… never shows for anyone who is not an admin.  ADMIN on a phone: the 🏷 note / 👑 strip sit above the bottom bar.
   No timers that reach the cloud, no pop-up dialogs, nothing is sent to a customer. Console: _gcFieldSimple.state() */
(function(){
'use strict';
if (window.__GC_PATCH_FIELDSIMPLE__) return; window.__GC_PATCH_FIELDSIMPLE__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC FIELDSIMPLE]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function digits(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }
function nowIso(){ return new Date().toISOString(); }
var S = { paints: 0, homes: 0, jobs: 0, saves: [], docs: [], prints: 0, zips: 0, va: 0 };
function toast(m){
  try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {}
  var t = D.getElementById('gc-fs-toast'); if (!t) { t = D.createElement('div'); t.id = 'gc-fs-toast'; t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); D.body.appendChild(t); }
  t.textContent = m; t.style.display = 'block'; clearTimeout(t.__t); t.__t = later(function(){ t.style.display = 'none'; }, 3500);
}

/* ── who ── */
function off(){ try { return W.localStorage.getItem('gc_fieldsimple_off') === '1'; } catch (e) { return false; } }
function role(){ try { return W._gcRP && typeof W._gcRP.role === 'function' ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function pmRole(){ var r = role(); return (/project\s*manager|\bapm\b|assistant\s*p|\bpm\b/i.test(r) || !!(W._gcApmRole && W._gcApmRole(r))) && !/admin|owner|office/i.test(r); }   /* patch ESTPAYFIX: every PM-type role (Roofing PM, Senior PM, APM) */
var VWC = 0;   /* APPRLAG: the window's width, read once and again after a resize / turn (reading it after a change lays the page out) */
W.addEventListener('resize', function(){ VWC = 0; }); W.addEventListener('orientationchange', function(){ VWC = 0; });
function phone(){ if (!VWC) VWC = W.innerWidth || 0; var w = Math.min(VWC || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
function on(){ return !off() && phone() && pmRole(); }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var e = myEmail(), u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0]; return u ? s(u.name) : e; }
/* the network layer (patch FIELDSIMPLE_NET) learns the role for the next start of the app on this phone */
var ROLE_SAVED = '';
function saveRole(){
  var r = role(), em = myEmail(); if (!r || !em) return;
  var v = JSON.stringify({ email: em, pm: pmRole() }); if (v === ROLE_SAVED) return; ROLE_SAVED = v;
  try { W.localStorage.setItem('gc_fs_role', v); } catch (e) {}
}

/* ── the CRM's lists ── */
function A(){ return W._gcAut || null; }
function proj(pid){
  pid = s(pid); if (!pid) return null; var p = null;
  try { if (A() && A().proj) p = A().proj(pid); } catch (e) {}
  return p || arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null);
}
function custOf(p){ try { return A() && A().customerFor ? A().customerFor(p) : null; } catch (e) { return null; } }
function custPhone(p, c){ return s(p && (p.clientPhone || p.customerPhone || p.phone)) || s(c && (c.phone || c.mobile || c.cell)); }
function custEmail(p, c){ return s(p && (p.clientEmail || p.customerEmail || p.email)) || s(c && c.email); }
function telOf(v){ var d = digits(v); return d.length >= 10 ? d : ''; }
function fmtPhone(v){ var d = digits(v); return d.length === 10 ? '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6) : s(v); }
function mapUrl(a){ return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s(a)); }
function isAcct(p){ try { return !!(p && W._gcAcctJob && W._gcAcctJob.isAcct(p)); } catch (e) { return false; } }
function bidding(p){
  if (!p || p.contractSigned === true) return false;
  var st = low(p.stage || p.status);
  return !st || /bid|estimat|lead|prospect|proposal|quote|pending|new|site visit/.test(st);
}
var INS = [['carrier', 'Insurance company', ['insCarrier', 'carrier', 'insuranceCompany', 'insuranceCarrier', 'insuranceCo']], ['claim', 'Claim #', ['claimNumber', 'claimNo', 'claimId']],
  ['adjuster', 'Adjuster', ['adjuster', 'adjusterName']], ['adjPhone', 'Adjuster phone', ['adjusterPhone']], ['deductible', 'Deductible', ['deductible']]];
function INSV(){ var no = false; try { no = !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) {} return no ? INS.filter(function(f){ return f[0] !== 'deductible'; }) : INS; }   /* patch APMMARGIN: who sees no money sees no deductible */
function insKey(p, keys){ for (var i = 0; i < keys.length; i++) if (s(p && p[keys[i]])) return keys[i]; return keys[0]; }
function insVal(p, keys){ var k = insKey(p, keys); var v = p && p[k]; return v && typeof v === 'object' ? s(v.name || v.company) : s(v); }
function isIns(p){
  try { var v0 = window._gcInsRule ? window._gcInsRule.verdict(p) : null; if (v0 !== null) return v0; } catch (e) {}   /* patch CLAIMAUTO: the one rule */ 
  try { if (W._gcJobIsInsurance && W._gcJobIsInsurance(p)) return true; } catch (e) {}
  return /insur|claim|restor|water|fire|storm|mitig/i.test(s(p && (p.type || p.jobType))) || INS.some(function(f){ return !!insVal(p, f[2]); });
}

/* ═════ CSS ═════ */
function css(){
  if (D.getElementById('gc-fs-css')) return;
  var st = D.createElement('style'); st.id = 'gc-fs-css';
  var P = 'html.gc-fs-pm ';
  st.textContent = [
    /* Home */
    '.gc-pmf.gc-fs-home .gc-fs-q{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0 12px}',
    '.gc-pmf.gc-fs-home .gc-fs-q .gc-fs-t{min-height:84px}.gc-pmf.gc-fs-home .gc-fs-q .gc-fs-wide{grid-column:1 / -1;min-height:64px}',
    '.gc-fs-morebtn{display:block;width:100%;min-height:52px;margin:0 0 10px;border:1px dashed #b45309;border-radius:14px;background:#fff;color:#92400e;font:800 16px Inter,-apple-system,Arial,sans-serif;cursor:pointer}',
    '.gc-fs-morebtn[aria-expanded="true"]{background:#fffbeb}',
    '.gc-fs-more{display:none}.gc-fs-more.on{display:block}',
    '.gc-fs-more .gc-fs-mg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px}',
    '.gc-fs-more .gc-fs-mg>button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:56px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;color:#111827;font:700 14.5px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer;position:relative}',
    '.gc-fs-more .gc-fs-mg>button .e{font-size:20px}.gc-fs-more .gc-fs-mg>button small{display:none}.gc-fs-more .gc-ra-n{position:absolute;top:6px;right:8px;background:#b45309;color:#fff;border-radius:999px;font-size:12px;padding:1px 7px}',
    '.gc-fs-nums{display:none}.gc-fs-nums.on{display:block}',
    P + '#_gcJobPick .fh-tiles,' + P + '#_gcJobPick .gc-df-fwrap,' + P + '#gc-ep-field [data-ep-fa="certs"]{display:none!important}',
    P + '#_gcJobPick .fh-job .fp-row,' + P + '#_gcJobPick .fh-job .fh-lbl,' + P + '#_gcJobPick .fh-job .fh-g3,' + P + '#_gcJobPick .fh-job .fh-g4,' + P + '#_gcJobPick .fh-job .fh-g2{display:none!important}',
    '.gc-fs-jc{display:grid;grid-template-columns:1fr 1fr 1.2fr;gap:8px;margin:10px 0 2px}',
    '.gc-fs-jc>*{display:flex;align-items:center;justify-content:center;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px Inter,-apple-system,Arial,sans-serif;text-decoration:none;cursor:pointer;box-sizing:border-box}',
    '.gc-fs-jc>.pri{background:#b45309;border-color:#b45309;color:#fff}',
    /* the job page */
    P + '#_gcJobDash .gcfp-body>.gc-fs-job{order:-10!important}',
    P + '#_gcJobDash:not(.gc-fs-open) .gcfp-body>:not(.gc-fs-job):not(.gc-fs-show):not(.gcacct[data-field]):not(#bks-fjob){display:none!important}',   /* an account's work-order list and ✍️ Needs signing always show */
    P + '#_gcJobDash .gcu-dash,' + P + '#_gcJobDash:not(.gc-fs-active) [data-gcne="job"],' + P + '#_gcJobDash:not(.gc-fs-open) [data-gcne="job"],' + P + '#_gcJobDash .gcfp-grid>[data-fn="photo"],' + P + '#_gcJobDash .gcfp-grid>[data-fm="receipt"],' + P + '#_gcJobDash .gcfp-grid>[data-fp="sched"],' +
      P + '#_gcJobDash .gcfp-grid>[data-fm="est"],' + P + '#_gcJobDash .gcfp-grid>[data-fp="msg"],' + P + '#_gcJobDash .gcfp-grid>[data-fp="cust"],' + P + '#_gcJobDash .gcfp-grid>[data-fn="docs"],' +
      P + '#_gcJobDash .gcfp-grid>[data-fm="punch"],' + P + '#_gcJobDash .gcfp-grid>[data-fn="info"],' + P + '#_gcJobDash .gcja-bar,' + P + '#_gcJobDash .gcfp-low,' + P + '#_gcJobDash .gcji-cc,' +
      P + '#_gcJobDash .gcfp-grid>[data-fn="invoice"],' + P + '#_gcJobDash #gc-jd-f,' + P + '#_gcJobDash [data-gcef-a="prall"],' + P + '#_gcJobDash [data-gcch="lib"],' + P + '#gcch-lib,' +
      P + '#_gcJobDash .gcsy .r[data-fs-mode],' + P + '[data-fs-pc="1"]{display:none!important}',
    P + '#_gcJobDash.gc-fs-active .gcfp-grid>[data-fm="co"]{display:none!important}',
    '.gc-fs-job{display:block;margin:0 0 6px;font-family:Inter,-apple-system,Arial,sans-serif;color:#111827}',
    '.gc-fs-top2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 10px}',
    '.gc-fs-top2>a,.gc-fs-top2>button{display:flex;align-items:center;justify-content:center;gap:6px;min-height:54px;border-radius:14px;border:1px solid #15803d;background:#15803d;color:#fff;font:800 17px Inter,-apple-system,Arial,sans-serif;text-decoration:none;cursor:pointer;box-sizing:border-box}',
    '.gc-fs-top2>.nav{background:#fff;color:#15803d}.gc-fs-top2>.dis{opacity:.5;pointer-events:none}',
    '.gc-fs-info{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px 12px;margin:0 0 10px}',
    '.gc-fs-info .nm{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:18px;font-weight:800;margin:0 0 4px;overflow-wrap:anywhere}.gc-fs-info .nm .st{font-size:12.5px;font-weight:800;background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 9px}',
    '.gc-fs-info .r{display:flex;align-items:center;gap:8px;min-height:44px;border-top:1px solid #f1f5f9;font-size:15px;overflow-wrap:anywhere}.gc-fs-info .r:first-of-type{border-top:0}',
    '.gc-fs-info .r .k{flex:0 0 auto;font-size:18px;width:26px;text-align:center}.gc-fs-info .r .v{flex:1;min-width:0}.gc-fs-info .r a{color:#1d4ed8;font-weight:700;text-decoration:none}.gc-fs-info .r .v>a{display:flex;align-items:center;min-height:44px;width:100%}',   /* the phone / e-mail / address links: a whole 44 px row to tap */
    '.gc-fs-info .r .sm{flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:64px;padding:0 10px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827!important;font:700 14px Inter,Arial,sans-serif;text-decoration:none}',
    '.gc-fs-info .r .mut{color:#6b7280}.gc-fs-info .notes{white-space:pre-wrap;max-height:7.5em;overflow:hidden}.gc-fs-info .notes.all{max-height:none}',
    '.gc-fs-edit{display:block;width:100%;min-height:50px;margin:8px 0 0;border:1px solid #b45309;border-radius:12px;background:#fffbeb;color:#92400e;font:800 16px Inter,Arial,sans-serif;cursor:pointer}',
    '.gc-fs-jm{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 8px}',
    '.gc-fs-jm>button{display:flex;align-items:center;gap:8px;min-height:60px;padding:8px 12px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;color:#111827;font:800 15.5px Inter,-apple-system,Arial,sans-serif;text-align:left;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.04)}',
    '.gc-fs-jm>button .e{font-size:22px;flex:0 0 auto}.gc-fs-jm2>button{border-color:#93c5fd;background:#eff6ff}',
    '.gc-fs-jmore{display:block;width:100%;min-height:52px;margin:4px 0 10px;border:1px dashed #9ca3af;border-radius:14px;background:#fff;color:#374151;font:800 16px Inter,Arial,sans-serif;cursor:pointer}',
    /* my phone screens */
    '.gc-fs-sheet.top{z-index:2147483250}.gc-fs-sheet{position:fixed;inset:0;z-index:2147483200;background:rgba(17,24,39,.35);display:flex;justify-content:center;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}',
    /* FIELDSWEEP: on the admin's phone a sheet (☑ To-dos, 🧲 Leads, 📄 Documents …) stops above the bottom bar — the bar stays there and
       tappable and the sheet's last button is not under it, as for every other screen on the admin's phone (PHONEUI). A PM's sheets as before. */
    'html.gc-fs-ph:not(.gc-fs-pm) .gc-fs-sheet{bottom:var(--gc-fs-bar,72px)}',
    '.gc-fs-sheet *{box-sizing:border-box}.gc-fs-sheet .in{background:#fff;width:100%;max-width:560px;height:100%;display:flex;flex-direction:column}',
    '.gc-fs-sheet .hd{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;border-bottom:1px solid #e5e7eb}.gc-fs-sheet .hd h3{flex:1;min-width:0;margin:0;font-size:18px;overflow-wrap:anywhere}',
    '.gc-fs-sheet .x{min-width:48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}',
    '.gc-fs-sheet .bd{flex:1 1 auto;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:10px 14px 16px}',
    '.gc-fs-sheet .ft{flex:0 0 auto;display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:1px solid #e5e7eb;background:#fff}',
    '.gc-fs-sheet .ft button{flex:1;min-height:54px;border-radius:14px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 16px Inter,Arial,sans-serif;cursor:pointer}.gc-fs-sheet .ft .pri{background:#15803d;border-color:#15803d;color:#fff;flex:1.4}',
    '.gc-fs-sheet label{display:block;font-size:13px;font-weight:700;color:#374151;margin:10px 0 4px}',
    '.gc-fs-sheet input,.gc-fs-sheet select,.gc-fs-sheet textarea{width:100%;min-height:48px;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}',
    '.gc-fs-sheet textarea{min-height:110px;resize:vertical}.gc-fs-sheet .k{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#8a5a00;margin:16px 0 4px}',
    '.gc-fs-sheet .m{font-size:13px;color:#4b5563;margin:6px 0;overflow-wrap:anywhere}.gc-fs-sheet .st{display:none;padding:10px 12px;border-radius:12px;margin:8px 0;font-size:14px}.gc-fs-sheet .st.on{display:block}',
    '.gc-fs-sheet .st.ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}.gc-fs-sheet .st.warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e}',
    '.gc-fs-sheet .row{display:block;width:100%;min-height:56px;margin:0 0 8px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;color:#111827;text-align:left;font:700 15px Inter,Arial,sans-serif;cursor:pointer}.gc-fs-sheet .row small{display:block;font-weight:500;color:#4b5563;font-size:13px}',
    /* 📄 Documents */
    '.gc-fs-sheet .dacts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 6px}.gc-fs-sheet .dacts button{min-height:52px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 15px Inter,Arial,sans-serif;cursor:pointer}.gc-fs-sheet .dacts .pri{background:#b45309;border-color:#b45309;color:#fff}',
    '.gc-fs-sheet .doc{border:1px solid #e5e7eb;border-radius:12px;padding:8px 10px;margin:0 0 8px;background:#fff}.gc-fs-sheet .doc .t{display:block;width:100%;min-height:44px;border:0;background:none;padding:2px 0;text-align:left;font:700 15px Inter,Arial,sans-serif;color:#111827;overflow-wrap:anywhere;cursor:pointer}',
    '.gc-fs-sheet .doc .t small{display:block;font-weight:500;color:#4b5563;font-size:12.5px}.gc-fs-sheet .doc .b{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px}',
    '.gc-fs-sheet .doc .b button,.gc-fs-sheet .doc .b a{display:flex;align-items:center;justify-content:center;min-height:44px;border:1px solid #d1d5db;border-radius:10px;background:#fff;color:#111827;font:700 14px Inter,Arial,sans-serif;text-decoration:none;cursor:pointer}',
    '#gc-phest .fs2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}#gc-phest label.fsup{display:flex;align-items:center;justify-content:center;margin:0;text-align:center;padding:0 6px}',
    P + '#_todoMount .td2-row{flex-wrap:wrap;row-gap:6px}' + P + '#_todoMount .td2-strip{flex-wrap:wrap}' + P + '#_gcJobMsgOv textarea{font-size:16px}',
    '.gc-fs-sheet .lmp{display:grid;grid-template-columns:minmax(0,1fr) 72px auto;gap:6px;align-items:center;margin:0 0 6px}.gc-fs-sheet .lmp span{font-size:13px;color:#4b5563}',
    '.gc-fs-sheet .doc .b button:disabled{opacity:.45;cursor:default}.gc-fs-sheet .doc .vis{font-size:12px;font-weight:800;color:#166534}',
    '.gc-fs-sheet .doc .dt{display:flex;align-items:flex-start;gap:6px}.gc-fs-sheet .doc .dt .t{flex:1;min-width:0}.gc-fs-sheet label.ck{flex:0 0 44px;display:flex;align-items:center;justify-content:center;min-height:44px;margin:0}.gc-fs-sheet label.ck input{width:24px;height:24px;min-height:0;margin:0}',
    '.gc-fs-sheet .phs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.gc-fs-sheet .ph{min-width:0}.gc-fs-sheet .ph small{display:block;font-size:12px;color:#4b5563;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.gc-fs-sheet .ph .pt{position:relative;display:block;width:100%;aspect-ratio:1/1;min-height:44px;padding:0;border:2px solid #e5e7eb;border-radius:10px;background:#f3f4f6;overflow:hidden;cursor:pointer}.gc-fs-sheet .ph .pt img{width:100%;height:100%;object-fit:cover;display:block}',
    '.gc-fs-sheet .ph .pk{position:absolute;top:4px;right:4px;width:26px;height:26px;border-radius:50%;background:#fff;border:2px solid #9ca3af;color:transparent;font:900 15px/22px Arial;text-align:center}.gc-fs-sheet .ph.on .pt{border-color:#b45309}.gc-fs-sheet .ph.on .pk{background:#b45309;border-color:#b45309;color:#fff}.gc-fs-sheet .ph .pl{position:absolute;left:4px;bottom:4px;font-size:14px}',
    '.gc-fs-sheet .selbar{flex:1;display:flex;gap:6px;align-items:center}.gc-fs-sheet .selbar[hidden]{display:none}.gc-fs-sheet .selbar b{flex:0 0 auto;font-size:13px;padding:0 4px}.gc-fs-sheet .ft .selbar button{flex:1;min-width:44px;font-size:20px}.gc-fs-sheet .ft button:disabled{opacity:.45}',
    '.gc-fs-sheet label.rc{display:flex;align-items:flex-start;gap:10px;min-height:52px;margin:0 0 8px;padding:10px 12px;border:1px solid #e5e7eb;border-radius:12px;font-weight:600;cursor:pointer}.gc-fs-sheet label.rc input{width:22px;height:22px;min-height:0;flex:0 0 22px;margin:2px 0 0}.gc-fs-sheet label.rc small{display:block;font-weight:500;color:#4b5563;font-size:12.5px;overflow-wrap:anywhere}.gc-fs-sheet label.rc.off{opacity:.6}.gc-fs-sheet label.rc span{min-width:0}',
    '#gc-fs-print{position:fixed;inset:0;z-index:2147483300;background:#fff;display:flex;flex-direction:column}#gc-fs-print .pb{display:flex;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 8px;border-bottom:1px solid #e5e7eb}',
    '#gc-fs-print .pb button{flex:1;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font:800 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer}#gc-fs-print .pb .pri{background:#15803d;border-color:#15803d;color:#fff}',
    '#gc-fs-print iframe{flex:1;width:100%;border:0}',
    '@media print{body.gc-fs-printing>*:not(#gc-fs-print){display:none!important}body.gc-fs-printing #gc-fs-print .pb{display:none!important}body.gc-fs-printing #gc-fs-print{position:static}}',
    '#gc-fs-toast{display:none;position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;background:#111827;color:#fff;padding:10px 14px;border-radius:12px;font:600 14px Inter,Arial,sans-serif;max-width:calc(100vw - 32px)}',
    /* 👁 View as… — admins only */
    'html.gc-fs-nva [data-ra-a="viewas"],html.gc-fs-nva #gc-vas-hub,html.gc-fs-nva #gc-vas-ov,html.gc-fs-nva #gc-rp-va,html.gc-fs-nva [data-fs-va="1"]{display:none!important}',
    /* the admin on a phone: the 🏷 note and the 👑 strip above the bottom bar, not over it */
    'html._fieldmode.gc-fs-ph #gc-ls2-bar,html._fieldmode.gc-fs-ph #gc-nn-owners,html._fieldmode.gc-fs-ph #gc-nn-reassign{bottom:calc(var(--gc-fs-bar,140px) + 8px)!important}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}

/* ═════ 🏠 HOME ═════ */
var KIT = null, HS = { more: false, nums: false, inH: '', outH: '', k: '' };
var MAIN = [
  ['data-pmf-a="update"', '✏️', 'Update a job', 'Stage · note · photo · next step'],
  ['data-pmf-a="photo"', '📸', 'GrayCo Photos', 'Take photos, then pick or add the job'],
  ['data-pmf-a="receipt"', '🧾', 'Snap a receipt', 'Expense + photo on a job'],
  ['data-gcne="home"', '📐', 'New estimate', 'Notes · screenshot · file → our template'],   /* patch ESTANY */
  ['data-fs-a="docs"', '📄', 'Add documents', 'Scan or pick files for a job'],
  ['data-pmf-a="appt"', '📅', 'New appointment', 'Estimate · inspection · walkthrough'],
  ['data-pmf-a="work"', '🛠', 'Schedule crew / sub', 'A crew or sub on a job'],
  ['data-pmf-a="msgs"', '💬', 'Messages', 'Customers · subs · the team'],
  ['data-ra-a="speak"', '🎤', 'Speak', 'Say it — pick the job, it goes in the CRM'],
  ['data-pmf-a="bidportal"', '🏗', 'Bid portal', 'My bid jobs · due dates · edit']   /* PHONEBIDEDIT */
];
var DROP = /^(speak|paste|pastejob|certs|log|todo|sendest|bidportal|punch|appr|msgs|camera|receipt|sched|viewas)$/;
function tile(attr, ic, l, sm, cls){ return '<button type="button" class="gc-pmf-t gc-fs-t' + (cls ? ' ' + cls : '') + '" ' + attr + '><span class="e">' + ic + '</span><span class="l">' + esc(l) + '</span>' + (sm ? '<small>' + esc(sm) + '</small>' : '') + '</button>'; }
function mbtn(attr, ic, l, n){ return '<button type="button" class="gc-ra-qb" ' + attr + '><span class="e">' + ic + '</span><span class="l">' + esc(l) + '</span>' + (n ? '<b class="gc-ra-n">' + esc(n) + '</b>' : '') + '</button>'; }
function homeHtml(a, h){
  if (a !== 'pm' || !on() || typeof h !== 'string' || h.indexOf('data-pmf-app="pm"') < 0 || h.indexOf('data-fs="1"') >= 0) return h;
  var k = HS.more + '|' + HS.nums;
  if (h === HS.inH && k === HS.k) return HS.outH;
  var t = D.createElement('template'); t.innerHTML = h;
  var root = t.content.querySelector('.gc-pmf[data-pmf-app="pm"]'); if (!root) return h;
  var kids = Array.prototype.slice.call(root.children), today = [], needSec = null, need = null, ap = null, rl = null, nums = null, x = null, rest = [];
  kids.forEach(function(el, i){
    var tx = s(el.textContent);
    if (el.classList.contains('gc-pmf-today') || el.classList.contains('fh-empty') || (el.classList.contains('fh-sec') && i === 0)) today.push(el);
    else if (el.classList.contains('gc-pmf-q')) {}
    else if (el.classList.contains('gc-pmf-x')) x = el;
    else if (el.classList.contains('fh-sec') && /needs you/i.test(tx)) needSec = el;
    else if (el.classList.contains('gc-pmf-need')) need = el;
    else if (el.classList.contains('gc-pmf-ap')) ap = el;
    else if (el.classList.contains('gc-pmf-role')) rl = el;
    else if (el.classList.contains('fh-sec') && /this week/i.test(tx)) {}
    else if (el.classList.contains('gc-pmf-nums')) nums = el;
    else rest.push(el);
  });
  var cnt = function(sel){ var b = x && x.querySelector(sel + ' .gc-ra-n'); return b ? s(b.textContent) : ''; };
  var has = function(id){ return !!(x && x.querySelector('[data-ra-a="' + id + '"]')); };
  var fu = 0; try { fu = arr(W._gcPmField && W._gcPmField.followUps ? W._gcPmField.followUps().map(function(id){ return { id: id }; }) : []).length; } catch (e) {}
  var showBid = has('bidportal'); try { if (!showBid && KIT && KIT.shown) showBid = !!KIT.shown('bidportal'); } catch (e) {}
  var showSend = has('sendest') || !!(W._gcEstPdf && W._gcEstPdf.openSend);
  var more = mbtn('data-fs-a="wo"', '🧰', 'Work order') + mbtn('data-fs-a="log"', '📒', 'Daily log') + mbtn('data-vl-open=""', '🎤', 'Talk my daily log') + /* VOICELOG */ mbtn('data-ra-a="todo"', '☑', 'To-dos', cnt('[data-ra-a="todo"]')) +
    mbtn('data-ra-a="punch"', '☐', 'Punch item') + mbtn('data-pmf-a="fu"', '📞', 'Follow-ups', fu ? String(fu) : '') +
    (showSend ? mbtn('data-ra-a="sendest"', '📤', 'Send a PDF estimate') : '') + '' /* PHONEBIDEDIT: 🏗 Bid portal is a Home tile now */ +
    mbtn('data-fs-a="nums"', '📊', 'My week numbers') + mbtn('data-df-home="board"', '🧾', 'Jobs missing info');
  /* the role's own extra buttons (💧 Drying, 🛡 Claim info, 🧪 Lab results …) stay, under More */
  if (x) Array.prototype.forEach.call(x.querySelectorAll('button'), function(b){ var id = b.getAttribute('data-ra-a') || b.getAttribute('data-pmf-a') || ''; if (!id || DROP.test(id)) return; more += b.outerHTML; });
  var hot = need ? Array.prototype.slice.call(need.children) : [];   /* every "Needs you" item stays (⏰ bids due, 📞 follow-ups …) */
  var h2 = today.map(function(e){ return e.outerHTML; }).join('') +
    '<div class="gc-fs-q gc-pmf-q" data-fs-main="1">' + MAIN.map(function(m){ return tile(m[0], m[1], m[2], m[3], m[4]); }).join('') + '</div>' +
    '<button type="button" class="gc-fs-morebtn" data-fs-a="more" aria-expanded="' + HS.more + '">' + (HS.more ? '➖ Less' : '➕ More') + '</button>' +
    '<div class="gc-fs-more' + (HS.more ? ' on' : '') + '" data-fs-more="1"><div class="gc-fs-mg gc-pmf-x" data-app="pm">' + more + '</div>' +
      (nums ? '<div class="gc-fs-nums' + (HS.nums ? ' on' : '') + '"><div class="fh-sec"><span>📊 This week</span></div>' + nums.outerHTML + '</div>' : '') + '</div>' +
    (hot.length || ap || rl ? (needSec ? needSec.outerHTML : '<div class="fh-sec"><span>⚡ Needs you</span></div>') + (hot.length ? '<div class="gc-pmf-need">' + hot.map(function(b){ return b.outerHTML; }).join('') + '</div>' : '') + (ap ? ap.outerHTML : '') + (rl ? rl.outerHTML : '') : '') +
    rest.map(function(e){ return e.outerHTML; }).join('');
  root.innerHTML = h2; root.classList.add('gc-fs-home'); root.setAttribute('data-fs', '1');
  HS.inH = h; HS.k = k; HS.outH = t.innerHTML; S.homes++;
  return HS.outH;
}
/* FIELDSIMPLE2: this script now runs right after PMFIELD (the simple Home ~7 s sooner on a phone), so patches later on the page
   (✍️ BULKSIGN, 📄 FIELDDOCS …) wrap the Home over ours. We stay the OUTERMOST: a wrapper that is no longer on top passes through,
   and the new top is wrapped again (by identity — the others copy our marks onto their wrappers). */
var HOMEW = null;
function wrapHome(){
  var f = W._gcRaFieldTop; if (typeof f !== 'function' || f === HOMEW) return;
  var w = function(a, h0, kit){ if (kit) KIT = kit; var r = f.apply(this, arguments); if (W._gcRaFieldTop !== w) return r; try { return homeHtml(a, r); } catch (e) { warn(e); return r; } };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcFS = true; HOMEW = w; W._gcRaFieldTop = w;
}
/* the job cards on Home: 🧭 Navigate · 📞 Call · Open job */
function homeCards(){
  var pick = D.getElementById('_gcJobPick'); if (!pick) return;
  Array.prototype.forEach.call(pick.querySelectorAll('.fh-job[data-job]'), function(card){
    if (card.querySelector(':scope > .gc-fs-jc')) return;
    var pid = card.getAttribute('data-job'), p = proj(pid), c = p ? custOf(p) : null, ph = telOf(custPhone(p, c));
    var row = D.createElement('div'); row.className = 'gc-fs-jc';
    var nav = card.querySelector('a[data-fa="nav"]'), n;
    if (nav) { n = nav.cloneNode(false); n.className = 'gc-fs-nav'; n.textContent = '🧭 Navigate'; }
    else { n = D.createElement('a'); n.href = mapUrl(p && p.address); n.target = '_blank'; n.rel = 'noopener'; n.textContent = '🧭 Navigate'; }
    row.appendChild(n);
    var cl; if (ph) { cl = D.createElement('a'); cl.href = 'tel:' + ph; } else { cl = D.createElement('button'); cl.type = 'button'; cl.setAttribute('data-fa', 'call'); cl.setAttribute('data-pid', pid); }
    cl.className = 'gc-fs-call'; cl.textContent = '📞 Call'; row.appendChild(cl);
    var op = D.createElement('button'); op.type = 'button'; op.className = 'pri'; op.setAttribute('data-fa', 'open'); op.setAttribute('data-pid', pid); op.textContent = 'Open job ›'; row.appendChild(op);
    var a = card.querySelector('.fh-a'); if (a && a.nextSibling) card.insertBefore(row, a.nextSibling); else card.appendChild(row);
  });
}
/* 🧰 Work order from Home: my account jobs (patch ACCTJOB) → the job page, its ＋ Add work order open */
function woPick(){
  var me = low(myName());
  var L = arr(C().projects).filter(function(p){ return isAcct(p) && p.deleted !== true && p.archived !== true && (low(p.pm) === me || realAdmin()); });
  var h = L.length ? L.map(function(p){ return '<button type="button" class="row" data-fs-wo="' + esc(p.id) + '">🏢 ' + esc(p.name || p.client) + '<small>' + esc([p.client, p.address].filter(Boolean).join(' · ')) + '</small></button>'; }).join('')
    : '<div class="m">None of your jobs is an account yet. Open the job and, under ➕ More for this job, tap 🏢 Make this an account — then its work orders go here.</div>';
  var o = sheet('🧰 Work order — which account?', h, null);
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-fs-wo]'); if (!b) return;
    var pid = b.getAttribute('data-fs-wo'); closeSheet(); openJob(pid, function(dash){
      var box = dash.querySelector('.gcacct[data-field]'); if (!box) return;
      box.classList.add('gc-fs-show'); var nb = box.querySelector('[data-acct-a="new"]'); if (nb) nb.click();
      later(function(){ try { (dash.querySelector('.gcacct[data-field]') || box).scrollIntoView({ block: 'start' }); } catch (e2) {} }, 200);
    });
  });
}
function openJob(pid, then){
  try {
    if (W._gcField && typeof W._gcField.openJob === 'function') W._gcField.openJob(pid);
    else if (typeof W._gcOpenProject === 'function') W._gcOpenProject(pid);
    else { var b = D.querySelector('#_gcJobPick [data-fa="open"][data-pid="' + pid + '"]'); if (b) b.click(); }
  } catch (e) { warn(e); }
  if (!then) return;
  var t0 = Date.now();
  (function wait(){ var d = D.getElementById('_gcJobDash'); if (d && d.querySelector('.gcfp-body')) { then(d); return; } if (Date.now() - t0 < 6000) later(wait, 150); })();
}

/* ═════ my phone screens: one column, big targets, ‹ Back + Save at the thumb ═════ */
function closeSheet(id){ var o = D.getElementById(id || 'gc-fs-sh'); if (o) o.remove(); }
function sheet(title, html, foot, id){
  css(); id = id || 'gc-fs-sh'; closeSheet(id);
  var o = D.createElement('div'); o.id = id; o.className = 'gc-fs-sheet' + (id === 'gc-fs-sh' ? '' : ' top'); o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', title);
  o.innerHTML = '<div class="in"><div class="hd"><h3>' + esc(title) + '</h3><button type="button" class="x" data-fs-x aria-label="Close">✕</button></div><div class="bd">' + html + '</div>' +
    '<div class="ft"><button type="button" data-fs-x>‹ Back</button>' + (foot || '') + '</div></div>';
  o.addEventListener('click', function(e){ var x = e.target === o || (e.target.closest && e.target.closest('[data-fs-x]')); if (x && (e.target === o || e.target.closest('.gc-fs-sheet') === o)) { e.preventDefault(); o.remove(); } });
  D.body.appendChild(o);
  return o;
}
function stat(o, html, cls){ var b = o.querySelector('[data-fs-st]'); if (!b) return; b.className = 'st on ' + (cls || ''); b.innerHTML = html; try { b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }

/* ═════ 🗂 THE JOB PAGE ═════ */
function dashPid(dash){
  var cj = W._gcCurrentJob && s(W._gcCurrentJob.id);
  var e = dash.querySelector('.gcfp-body [data-pid]') || dash.querySelector('[data-pid]'), pid = e ? s(e.getAttribute('data-pid')) : '';
  return pid || cj || '';
}
function infoSig(p, c){ return JSON.stringify([p.id, p.client, custPhone(p, c), custEmail(p, c), p.address, p.pm, p.stage, p.status, p.notes, INSV().map(function(f){ return insVal(p, f[2]); }), isAcct(p), bidding(p), p.name]); }
function jobHtml(p, c){
  var pid = s(p.id), ph = custPhone(p, c), tel = telOf(ph), em = custEmail(p, c), ad = s(p.address || p.jobAddress), stg = s(p.stage || p.status);
  var r = function(k, v){ return '<div class="r"><span class="k">' + k + '</span>' + v + '</div>'; };
  var ins = isIns(p) ? INSV().map(function(f){ var v = insVal(p, f[2]); return v ? esc(f[1]) + ': <b>' + esc(f[0] === 'adjPhone' ? fmtPhone(v) : v) + '</b>' : ''; }).filter(Boolean) : [];
  var notes = s(p.notes);
  var h = '<div class="gc-fs-job" data-fs-pid="' + esc(pid) + '">' +
    '<div class="gc-fs-top2"><a class="call' + (tel ? '' : ' dis') + '" data-fs-call="1" href="' + (tel ? 'tel:' + tel : '#') + '">📞 Call</a><a class="nav' + (ad ? '' : ' dis') + '" href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener">🧭 Navigate</a></div>' +
    '<div class="gc-fs-info" data-fs-info="1"><div class="nm"><span data-fs-v="client">' + esc(s(p.client) || 'No customer name yet') + '</span>' + (stg ? '<span class="st" data-fs-v="stage">' + esc(stg) + '</span>' : '') + '</div>' +
      r('📞', tel ? '<span class="v"><a href="tel:' + tel + '" data-fs-v="phone">' + esc(fmtPhone(ph)) + '</a></span><a class="sm" href="sms:' + tel + '">💬 Text</a>' : '<span class="v mut" data-fs-v="phone">No phone yet</span>') +
      r('✉️', em ? '<span class="v"><a href="mailto:' + esc(em) + '" data-fs-v="email">' + esc(em) + '</a></span>' : '<span class="v mut" data-fs-v="email">No e-mail yet</span>') +
      r('📍', ad ? '<span class="v"><a href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener" data-fs-v="address">' + esc(ad) + '</a></span>' : '<span class="v mut" data-fs-v="address">No address yet</span>') +
      (W._gcJobLoc ? W._gcJobLoc.rowHtml(p) : '') +   /* patch JOBLOC */
      r('👷', '<span class="v">PM: <b data-fs-v="pm">' + esc(s(p.pm) || '—') + '</b></span>') +
      (ins.length ? r('🛡', '<span class="v" data-fs-v="ins">' + ins.join(' · ') + '</span>') : '') +
      (notes ? r('📝', '<span class="v notes" data-fs-v="notes" data-fs-j="notes">' + esc(notes) + '</span>') : '') +
      '<button type="button" class="gc-fs-edit" data-fs-j="edit">✏️ Edit job info</button></div>';
  var acct = isAcct(p), bid = bidding(p);
  var B = [['update', '✏️', 'Update'], ['photos', '📸', 'Photos'], ['receipt', '🧾', 'Receipt'], ['sched', '📅', 'Schedule'], ['msg', '💬', 'Message'],
    bid ? ['est', '📐', 'Estimate'] : ['co', '🔁', 'Change order'], ['docs', '📄', 'Documents'], acct ? ['wo', '🧰', 'Work orders'] : ['punch', '☐', 'Punch / final']];
  if (INSV().length < INS.length) B = B.filter(function(x){ return x[0] !== 'est'; });   /* patch APMMARGIN */
  h += '<div class="gc-fs-jm" data-fs-main="1">' + B.map(function(b){ return '<button type="button" data-fs-j="' + b[0] + '"><span class="e">' + b[1] + '</span><span>' + esc(b[2]) + '</span></button>'; }).join('') + '</div>' +
    '<div class="gc-fs-jm gc-fs-jm2"><button type="button" data-fs-j="portal"><span class="e">🌐</span><span>Customer portal</span></button><button type="button" data-fs-j="auto"><span class="e">⚙️</span><span>Automations</span></button></div>' +
    (W._gcVoiceLog ? W._gcVoiceLog.btn(p) : '') + /* VOICELOG */ '<button type="button" class="gc-fs-jmore" data-fs-j="more" aria-expanded="false">➕ More for this job</button>' + (W._gcTheirPortal ? W._gcTheirPortal.btn(p) : '') /* patch THEIRPORTAL: first under More */ + '</div>';
  return h;
}
function jobPaint(){
  var dash = D.getElementById('_gcJobDash'); if (!dash) return;
  var body = dash.querySelector('.gcfp-body'); if (!body) return;
  var pid = dashPid(dash), p = proj(pid); if (!p) return;
  var c = custOf(p), sig = infoSig(p, c), box = body.querySelector(':scope > .gc-fs-job');
  if (!box || box.__sig !== sig) {
    var tmp = D.createElement('div'); tmp.innerHTML = jobHtml(p, c); var nb = tmp.firstChild; nb.__sig = sig;
    if (box) box.replaceWith(nb); else body.insertBefore(nb, body.firstChild);
    S.jobs++;
  }
  dash.classList.toggle('gc-fs-active', !bidding(p));
  var acct = dash.querySelector('.gcacct[data-field]'); if (acct && !acct.classList.contains('gc-fs-show')) acct.classList.add('gc-fs-show');   /* an account's running list of work orders IS the job — always on view */
  /* the schedule settings (📌 Strict / 〰 Relaxed dates) — on the computer */
  Array.prototype.forEach.call(dash.querySelectorAll('.gcsy .r'), function(r){ if (r.querySelector('[data-sy="mode"]')) r.setAttribute('data-fs-mode', '1'); });
}
function jobTap(a, b){
  var dash = D.getElementById('_gcJobDash'), pid = dash ? dashPid(dash) : '', p = proj(pid);
  var q = function(sel){ return dash ? dash.querySelector(sel) : null; };
  var hit = function(sel){ var e = q(sel); if (e) { e.click(); return true; } return false; };
  var T = function(id){ try { if (W._gcFieldTools && W._gcFieldTools.run) { W._gcFieldTools.run(id, p); return true; } } catch (e) { warn(e); } return false; };
  if (!p) { toast('Open the job again.'); return; }
  if (a === 'more') { var o = !dash.classList.contains('gc-fs-open'); dash.classList.toggle('gc-fs-open', o); b.setAttribute('aria-expanded', String(o)); b.textContent = o ? '➖ Less for this job' : '➕ More for this job'; if (o) later(function(){ try { b.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }, 50); return; }
  if (a === 'notes') { b.classList.toggle('all'); return; }
  if (a === 'edit') return editSheet(p);
  if (a === 'update') { if (W._gcPmField && W._gcPmField.update) return W._gcPmField.update(pid); return hit('[data-fn="progress"]'); }
  if (a === 'photos') return filesSheet(pid, 'photos');
  if (a === 'receipt') { if (hit('.gcfp-grid>[data-fm="receipt"]')) return; if (typeof W._gcFieldLogExpense === 'function') { W._gcFieldLogExpense(p); return; } return; }
  if (a === 'sched') { if (hit('.gcfp-grid>[data-fp="sched"]')) return; return T('sched'); }
  if (a === 'msg') { if (hit('.gcfp-grid>[data-fp="msg"]')) return; return T('msg'); }
  if (a === 'est') { if (W._gcJobEst && W._gcJobEst.want(pid)) { W._gcJobEst.open(pid); return; }   /* JOBEST: the job's estimates & signed contracts */
    if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) { W._gcFieldDocs.newEstimate(pid); return; } return hit('.gcfp-grid>[data-fm="est"]') || T('est'); }
  if (a === 'co') { if (on()) return coSheet(p);   /* FIELDSIMPLE2: the phone change order */
    if (hit('.gcfp-grid>[data-fm="co"]')) return; return T('co'); }
  if (a === 'punch') { if (hit('.gcfp-grid>[data-fm="punch"]')) return; return T('punch'); }
  if (a === 'docs') return filesSheet(pid, 'docs');
  if (a === 'wo') { var box = q('.gcacct[data-field]'); if (!box) { toast('The work orders are loading — tap again.'); return; } box.classList.add('gc-fs-show'); try { box.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} return; }
  if (a === 'portal') { if (hit('.gcfp-grid>[data-fp="cust"]')) return; if (W._gcFP && W._gcFP.cust) { W._gcFP.cust(pid); return; } toast('The customer portal is not on this phone yet.'); return; }
  if (a === 'auto') { if (W._gcJA && W._gcJA.open) { W._gcJA.open(pid); return; } toast('Automations are not on this phone yet.'); return; }
}

/* ✏️ Edit job info — the job's own fields and the customer's contact details */
function editSheet(p){
  var c = custOf(p), pid = s(p.id), ins = isIns(p);
  var f = function(id, l, v, type, extra){ return '<label for="gcfs-' + id + '">' + esc(l) + '</label><input id="gcfs-' + id + '" data-fs-f="' + id + '" type="' + (type || 'text') + '" value="' + esc(v) + '"' + (extra || '') + '>'; };
  var init = { client: s(p.client), phone: custPhone(p, c), email: custEmail(p, c), address: s(p.address), name: s(p.name), notes: s(p.notes) };
  INS.forEach(function(x){ init[x[0]] = insVal(p, x[2]); });
  var h = '<div class="m">Job: <b>' + esc(p.name) + '</b>' + (c ? ' · customer record: <b>' + esc(c.name) + '</b> (their contact details are changed too)' : '') + '</div>' +
    '<div class="k">Customer</div>' + f('client', 'Customer name', init.client, 'text', ' autocomplete="name"') + f('phone', 'Phone', init.phone, 'tel', ' inputmode="tel" autocomplete="tel"') + f('email', 'E-mail', init.email, 'email', ' inputmode="email" autocomplete="email"') +
    '<div class="k">Job</div>' + f('address', 'Job address', init.address, 'text', ' autocomplete="street-address"') + f('name', 'Job name', init.name) +
    (ins ? '<div class="k">Insurance / claim</div>' + INSV().map(function(x){ return f(x[0], x[1], init[x[0]], x[0] === 'adjPhone' ? 'tel' : 'text'); }).join('') : '') +
    '<label for="gcfs-notes">Notes</label><textarea id="gcfs-notes" data-fs-f="notes" rows="5">' + esc(init.notes) + '</textarea>' +
    '<div class="m">PM: <b>' + esc(s(p.pm) || '—') + '</b> · Stage: <b>' + esc(s(p.stage || p.status) || '—') + '</b> (✏️ Update changes the stage)</div>' +
    '<div class="st" data-fs-st role="status"></div>';
  var o = sheet('✏️ Edit job info', h, '<button type="button" class="pri" data-fs-save>💾 Save</button>');
  o.setAttribute('data-fs-edit', pid);
  o.querySelector('[data-fs-save]').addEventListener('click', function(){
    var v = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-fs-f]'), function(e){ v[e.getAttribute('data-fs-f')] = s(e.value); });
    if (v.email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.email)) { stat(o, 'That e-mail does not look right.', 'warn'); return; }
    if (v.phone && digits(v.phone).length < 10) { stat(o, 'The phone needs 10 digits.', 'warn'); return; }
    var ch = {}; Object.keys(v).forEach(function(k){ if (v[k] !== s(init[k])) ch[k] = v[k]; });
    if (!Object.keys(ch).length) { stat(o, 'Nothing changed.', 'ok'); return; }
    var Au = A(); if (!Au || typeof Au.saveProject !== 'function') { stat(o, 'Saving is not ready on this phone yet — try again in a moment.', 'warn'); return; }
    var btn = o.querySelector('[data-fs-save]'); btn.disabled = true; btn.textContent = 'Saving…';
    Promise.resolve(Au.saveProject(pid, function(q){
      if ('client' in ch) q.client = ch.client;
      if ('phone' in ch) q.clientPhone = ch.phone;
      if ('email' in ch) q.clientEmail = low(ch.email);
      if ('address' in ch) q.address = ch.address;
      if ('name' in ch && ch.name) q.name = ch.name;
      if ('notes' in ch) q.notes = ch.notes;
      INS.forEach(function(x){ if (x[0] in ch) q[insKey(q, x[2])] = ch[x[0]]; });
      q.infoEditedAt = nowIso(); q.infoEditedBy = myName();
    })).then(function(saved){
      var cs = null;
      /* the customer's own record: an existing one only (patch CUSTALL / CUSTRACE keep the list whole — nothing new is made here) */
      if (c && s(c.id) && Au.saveCustomer && ('client' in ch || 'phone' in ch || 'email' in ch)) {
        try { cs = Au.saveCustomer(c.id, function(q){ if ('client' in ch && ch.client) q.name = ch.client; if ('phone' in ch) q.phone = ch.phone; if ('email' in ch) q.email = low(ch.email); }); } catch (e) { warn(e); }
      }
      S.saves.push({ at: nowIso(), pid: pid, keys: Object.keys(ch), cust: cs ? s(cs.id) : '' });
      btn.disabled = false; btn.textContent = '💾 Save';
      if (!saved) { stat(o, 'Not saved — the job was not found on this phone. Pull to refresh and try again.', 'warn'); return; }
      stat(o, '✓ Saved' + (cs ? ' — the job and ' + esc(cs.name) + '\'s contact details' : ' on the job') + '.', 'ok');
      later(function(){ if (D.body.contains(o)) o.remove(); try { jobPaint(); } catch (e) {} }, 700);
    }, function(e){ btn.disabled = false; btn.textContent = '💾 Save'; stat(o, 'Not saved — ' + esc(s(e && e.message) || 'try again') + '.', 'warn'); });
  });
  return o;
}

/* ═════ 📄 DOCUMENTS · 📸 PHOTOS — select one or many → ⬇️ Download (a ZIP for several) · 🖨 Print · ✉️ E-mail · 💬 Text ═════
   Documents: every paper on the job + the photos that are papers (receipts, permits, invoices, COIs … by the photo's own tag) —
   Photos: every other job photo. One record, one place: nothing is copied. E-mail / Text: a sheet (who, subject, message) and
   nothing goes until Send is tapped; the server (_lib/jobshare.js) checks every file again. */
function FD(){ return W._gcFieldDocs || null; }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(W.localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
/* the server's rules (netlify/functions/_lib/jobshare.js — keep the same) */
var SUBCOST = /\bsub(?:contractor)?s?['’]?\s*(?:[a-z]+\s+){0,2}(?:bill|invoice|agreement|contract|quote|bid|price|pricing|cost|costs|pay|payment|draw|statement|lien)s?\b|\b(?:bill|invoice|quote|bid|statement)s?\s+from\s+(?:the\s+)?(?:sub|vendor)|\bprofit\b|\bmargin\b|\bjob\s*cost|\bcost\s*(?:sheet|report|breakdown)|\bw-?9\b|\bpayroll\b|\bsub[-\s]?costs?\b|\bour\s+cost\b/i;
var CUSTPRICE = /\b(?:estimate|proposal|contract|agreement|invoice|change\s*order|quote|bid|price|pricing|draw|pay\s*app|statement|sov|schedule\s+of\s+values)s?\b/i;
var SUBFACING = /\bsub(?:contractor)?s?\b|\bscope\s+(?:for|of\s+work\s+for)\b|\bwork\s*order\b|\bsub[-\s]?facing\b|\bfor\s+(?:the\s+)?(?:subs?|crew|trades?)\b|\bplans?\b|\bdrawings?\b|\bspecs?\b|\bspecifications?\b|\bselections?\b|\bpermit\b|\bcoi\b|\bcertificate of insurance\b/i;
var DOC_PHOTO = /receipt|invoice|bill\b|permit|contract|agreement|coi\b|certificate|insurance\s*cert|inspection|report|delivery|ticket|packing\s*slip|document|paper|scan|statement|lien|w-?9|warranty|plan\b|drawing|estimate|proposal|change\s*order/i;
function photoIsDoc(r){ return DOC_PHOTO.test([r && r.tag, r && r.category, r && r.cat, r && r.kind, r && r.docType].concat(Array.isArray(r && r.labels) ? r.labels : []).map(s).join(' ')); }
function photoCust(r){ try { if (W._gcPhotos && W._gcPhotos.sharedOf) return !!W._gcPhotos.sharedOf(r); } catch (e) {} if (!r) return false; if (r.source === 'sub') return r.shared === true && !!s(r.custOkBy); return r.shared === true || (r.shared == null && s(r.tag) !== 'Damage'); }
function photoSubs(r){ try { if (W._gcPhotos && W._gcPhotos.subsOf) return !!W._gcPhotos.subsOf(r); } catch (e) {} return !!r && r.hideSubs !== true; }
function itText(it){ var d = it.d || {}; return [it.t, it.sub, it.name, d.name, d.fileName, d.cat, d.category, d.kind, d.source, d.tag].concat(Array.isArray(d.labels) ? d.labels : []).map(s).join(' '); }
function rulesOf(it){
  var d = it.d || {}, t = itText(it);
  var subCost = it.subCost === true || d.type === 'sub' || (it.k === 'exp' && /sub/i.test(s(d.cat))) || !!s(d.subInvId) || /sub[-_ ]?(inv|bill|pdf)/i.test(s(d.source)) || SUBCOST.test(t) || (!!s(d.subName || d.subId) && /invoice|bill|quote|bid|price|statement/i.test(t));
  var price = !subCost && (/^(est|inv|co)$/.test(it.k) || CUSTPRICE.test(t));
  var subFacing = it.subFacing === true || /^(permit|wo|coi)$/.test(it.k) || d.subFacing === true || low(d.audience) === 'sub' || SUBFACING.test(t);
  return { subCost: subCost, price: price, subFacing: subFacing, custOk: it.custOk !== false, subOk: it.subOk !== false };
}
function blockFor(aud, it){
  var c = rulesOf(it);
  var cu = c.subCost ? 'a sub-cost paper never goes to a customer' : !c.custOk ? 'kept from the customer' : '';
  var su = c.price && !c.subFacing ? 'the customer\'s price — not for a sub' : !c.subOk ? 'hidden from subs' : '';
  return aud === 'customer' ? cu : aud === 'sub' ? su : (cu || su);
}
function sendable(it){ return !!(it.file && !it.big && it.k !== 'plan' && it.k !== 'link' && it.k !== 'paper'); }
/* the job's photos (GrayCo Photos), as they are stored — split: papers → Documents, the rest → Photos */
/* GrayCo Photos reads its list when its screen is open: on a tap here, bring it up to date first (one read, at most every 60 s) */
var PHR = { at: 0, p: null };
function photosReady(){
  if (!W._gcPhotos || typeof W._gcPhotos.sync !== 'function') return Promise.resolve();
  if (PHR.p && Date.now() - PHR.at < 60000) return PHR.p;
  PHR.at = Date.now();
  PHR.p = Promise.race([Promise.resolve().then(function(){ return W._gcPhotos.sync(); }).catch(function(){}), new Promise(function(r){ later(r, 6000); })]);
  return PHR.p;
}
function photoRecs(pid){
  var L = []; try { L = arr(W._gcPhotos && W._gcPhotos.records ? W._gcPhotos.records() : []); } catch (e) {}
  var seen = {};
  return L.filter(function(r){ if (r.deleted === true || r.source === 'ccflag' || s(r.jobId) !== s(pid) || !s(r.ref) || seen[r.id]) return false; seen[r.id] = 1; return true; });
}
function photoItem(r, asDoc){
  var cu = r.source === 'customer';
  return { k: cu ? 'cphoto' : 'photo', id: s(r.id), key: (cu ? 'cphoto:' : 'photo:') + s(r.id), g: asDoc ? 'photos' : 'photos', t: (cu ? '📱 From the customer' : (s(r.tag) || 'Photo')) + (s(r.note) ? ' — ' + s(r.note).slice(0, 60) : ''),
    sub: [s(r.by), hereDay(r.at)].filter(Boolean).join(' · '), at: s(r.at), ref: s(r.ref), thumb: s(r.thumbRef || r.ref), file: true, photo: true, shown: photoCust(r), custOk: photoCust(r), subOk: photoSubs(r),
    name: (s(r.fileName) || ((s(r.tag) || 'photo') + ' ' + s(r.at).slice(0, 10) + ' ' + s(r.id).slice(-4) + '.jpg')).replace(/[\\/:*?"<>|]+/g, '-'), d: { name: s(r.fileName), type: 'image/jpeg', tag: s(r.tag), labels: r.labels, source: s(r.source) } };
}
function jobSubs(p){
  var pid = s(p.id), ids = {}, out = [], SUBS = arr(C().subs).concat(arr(C().vendors));
  arr(C().schedule).forEach(function(x){ if (!x || x.deleted === true || s(x.pid || x.projectId || x.jobId) !== pid) return;
    [x.subId, x.vendorId].forEach(function(v){ if (s(v)) ids[s(v)] = 1; });
    [x.vendor, x.sub, x.subName, x.assignee].forEach(function(n){ if (!s(n)) return; var sb = SUBS.filter(function(z){ return low(z.name) === low(n) || low(z.company) === low(n); })[0]; if (sb) ids[s(sb.id)] = 1; }); });
  arr(p.subs).forEach(function(x){ if (s(x.id || x.subId)) ids[s(x.id || x.subId)] = 1; });
  Object.keys(ids).forEach(function(id){ var z = SUBS.filter(function(x){ return s(x.id) === id; })[0]; if (z) out.push(z); });
  return out;
}
function loadItems(pid, kind){
  if (kind === 'photos') return photosReady().then(function(){ return photoRecs(pid).filter(function(r){ return !photoIsDoc(r); }).map(function(r){ return photoItem(r, false); }).sort(function(a, b){ return a.at < b.at ? 1 : -1; }); });
  return FD() && FD().items ? Promise.resolve(FD().items(pid)).then(function(l){ return arr(l); }) : Promise.resolve([]);
}
var FSV = { o: null, pid: '', kind: '', items: [], sel: {} };
function selected(){ return FSV.items.filter(function(it){ return FSV.sel[it.key]; }); }
function filesSheet(pid, kind){
  var p = proj(pid); if (!p) return null;
  var docs = kind !== 'photos';
  var canAdd = docs && !!(W._gcPostDoc && (!W._gcPostDoc.canPost || W._gcPostDoc.canPost()));
  var top = docs ? (canAdd ? '<button type="button" class="pri" data-fs-d="add">＋ Add documents</button>' : '') + '<button type="button" data-fs-d="zip">⬇️ Download all</button>' + (W._gcCloseout ? '<button type="button" data-gccl-open="' + esc(pid) + '">📦 Closeout</button>' : '')   /* CLOSEOUT */
    : '<button type="button" class="pri" data-fs-d="cam">📷 Take photos</button><button type="button" data-fs-d="zip">⬇️ Download all</button>';
  var o = sheet((docs ? '📄 Documents — ' : '📸 Photos — ') + s(p.name), '<div class="dacts">' + top + '</div><div class="st" data-fs-st role="status"></div><div data-fs-docs><div class="m">' + (docs ? 'Loading every paper on this job…' : 'Loading the job\'s photos…') + '</div></div>' + (docs && W._gcOnePlan ? W._gcOnePlan.slot({ project: s(pid) }) : '') /* patch ONEPLAN */ + '<div data-fs-log></div>',
    '<span class="selbar" data-fs-selbar hidden><b data-fs-seln>0</b><button type="button" data-fs-d="sdl">⬇️</button><button type="button" data-fs-d="spr">🖨</button><button type="button" data-fs-d="smail">✉️</button><button type="button" data-fs-d="stext">💬</button></span>');
  o.setAttribute('data-fs-files', kind); o.setAttribute('data-fs-pid', s(pid));
  FSV = { o: o, pid: s(pid), kind: kind, items: [], sel: {} };
  var box = o.querySelector('[data-fs-docs]');
  loadItems(pid, kind).then(function(L){
    if (FSV.o !== o) return; FSV.items = L; o.__items = L; if (!D.body.contains(o)) return;
    box.innerHTML = docs ? docsHtml(L) : photosHtml(L); lazyThumbs(o); logPaint(o, p);
  }, function(e){ warn(e); box.innerHTML = '<div class="m">Could not load — try again with a signal.</div>'; });
  o.addEventListener('change', function(e){ var ck = e.target.closest && e.target.closest('[data-fs-ck]'); if (!ck) return; FSV.sel[ck.getAttribute('data-fs-ck')] = ck.checked; selPaint(o); });
  o.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('[data-fs-d]'); if (!b || b.disabled || b.closest('.gc-fs-sheet') !== o) return;
    var a = b.getAttribute('data-fs-d'), row = b.closest('[data-fs-key]'), key = row ? row.getAttribute('data-fs-key') : '', it = FSV.items.filter(function(x){ return x.key === key; })[0];
    if (a === 'add') { o.remove(); W._gcPostDoc.open({ pid: s(pid), field: true }); return; }
    if (a === 'cam') { o.remove(); if (W._gcPhotos && W._gcPhotos.open) W._gcPhotos.open(s(pid), { camera: true }); return; }   /* patch ROLEDAY: "Take photos" = the camera, not the gallery */
    if (a === 'zip') return zipOf(o, p, FSV.items.filter(function(x){ return x.file && !x.big; }), 'all');
    if (a === 'ptap' && it) { var c = row.querySelector('[data-fs-ck]'); c.checked = !c.checked; FSV.sel[key] = c.checked; row.classList.toggle('on', c.checked); selPaint(o); return; }
    if (a === 'sdl') { var L = selected(); if (L.length === 1) return dlDoc(o, L[0]); return zipOf(o, p, L.filter(function(x){ return x.file && !x.big; }), 'sel'); }
    if (a === 'spr') return printDoc(o, selected(), p);
    if (a === 'smail' || a === 'stext') return shareSheet(a === 'smail' ? 'mail' : 'text', selected(), p);
    if (!it) return;
    if (a === 'view') return viewDoc(it, p, o);
    if (a === 'dl') return dlDoc(o, it);
    if (a === 'print') return printDoc(o, [it], p);
    if (a === 'mail' || a === 'text') return shareSheet(a, [it], p);
  });
  return o;
}
function docsHtml(L){
  var groups = (FD() && FD().groups) || [['other', 'Documents']], by = {};
  L.forEach(function(it){ (by[it.g] = by[it.g] || []).push(it); });
  var h = '<div class="m">' + L.length + ' paper' + (L.length === 1 ? '' : 's') + ' on this job · 👁 ' + L.filter(function(x){ return x.shown; }).length + ' in the customer portal · tick several to send them together</div>';
  groups.forEach(function(g){
    var l = by[g[0]] || []; if (!l.length) return;
    h += '<div class="k">' + esc(g[1]) + ' (' + l.length + ')</div>' + l.map(function(it){
      var dl = it.file || it.big, pr = it.file && !it.big, sd = sendable(it);
      return '<div class="doc" data-fs-key="' + esc(it.key) + '"><div class="dt"><label class="ck"><input type="checkbox" data-fs-ck="' + esc(it.key) + '"' + (sd || dl ? '' : ' disabled') + ' aria-label="Select ' + esc(it.t) + '"></label>' +
        '<button type="button" class="t" data-fs-d="view">' + esc(it.t) + '<small>' + esc([it.sub, it.at ? hereDay(it.at) : ''].filter(Boolean).join(' · ')) + (it.shown ? ' · <span class="vis">👁 Customer sees it</span>' : '') + '</small></button></div>' +
        '<div class="b">' + (it.url && !dl ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">🔗 Open</a>' : '<button type="button" data-fs-d="dl"' + (dl ? '' : ' disabled') + '>⬇️ Download</button>') +
        '<button type="button" data-fs-d="print"' + (pr || it.k === 'paper' ? '' : ' disabled') + '>🖨 Print</button>' +
        '<button type="button" data-fs-d="mail"' + (sd ? '' : ' disabled') + '>✉️ E-mail</button><button type="button" data-fs-d="text"' + (sd ? '' : ' disabled') + '>💬 Text</button>' + (W._gcDocEdit ? W._gcDocEdit.rowBtn(it, 'data-gcde-fs', 'grid-column:1/-1') : '') + '</div></div>';   /* DOCEDIT: ✏️ Edit (an estimate / invoice / change order / pay app: its own editor) */
    }).join('');
  });
  if (!L.length) h += '<div class="m">No papers on this job yet — ＋ Add documents puts the first one here.</div>';
  return h;
}
function photosHtml(L){
  if (!L.length) return '<div class="m">No photos on this job yet — 📷 Take photos.</div>';
  return '<div class="m">' + L.length + ' photo' + (L.length === 1 ? '' : 's') + ' · tap to select one or many, then ⬇️ 🖨 ✉️ 💬 below</div><div class="phs">' + L.map(function(it){
    return '<div class="ph" data-fs-key="' + esc(it.key) + '"><button type="button" class="pt" data-fs-d="ptap" aria-label="Select ' + esc(it.t) + '"><img alt="" data-fs-thumb="' + esc(it.thumb) + '"><span class="pk">✓</span>' + (it.custOk ? '' : '<span class="pl">🔒</span>') + '</button>' +
      '<input type="checkbox" data-fs-ck="' + esc(it.key) + '" hidden><small>' + esc(it.t) + '</small></div>';
  }).join('') + '</div>';
}
/* thumbnails: only those on screen, the small copy (thumbRef), never the full pictures up front */
function lazyThumbs(o){
  var imgs = o.querySelectorAll('img[data-fs-thumb]'); if (!imgs.length) return;
  var load = function(img){ if (img.__l) return; img.__l = 1; var ref = img.getAttribute('data-fs-thumb'); if (typeof W._gcFileBlob !== 'function' || !ref) return;
    Promise.resolve(W._gcFileBlob(ref)).then(function(b){ if (!b) return; var u = URL.createObjectURL(b); img.src = u; o.__urls = (o.__urls || []).concat([u]); }, function(){}); };
  if (!('IntersectionObserver' in W)) { Array.prototype.slice.call(imgs, 0, 12).forEach(load); return; }
  var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } }); }, { root: o.querySelector('.bd'), rootMargin: '120px' });
  Array.prototype.forEach.call(imgs, function(i){ io.observe(i); });
  o.__io = io;
}
function selPaint(o){
  var n = selected().length, bar = o.querySelector('[data-fs-selbar]'); if (!bar) return;
  bar.hidden = !n; var c = bar.querySelector('[data-fs-seln]'); if (c) c.textContent = n + ' picked';
  var L = selected(), any = function(f){ return L.some(f); };
  bar.querySelector('[data-fs-d="smail"]').disabled = bar.querySelector('[data-fs-d="stext"]').disabled = !L.length || any(function(x){ return !sendable(x); });
  bar.querySelector('[data-fs-d="spr"]').disabled = !L.length || any(function(x){ return !x.file || x.big; }) || (L.length > 1 && any(function(x){ return !x.photo; }));
}
function logPaint(o, p){
  var q = proj(p.id) || p, seen = {}, L = arr(q.shareLog).concat(arr(S.shares).filter(function(x){ return x.pid === s(p.id); })).filter(function(x){ if (seen[x.id]) return false; seen[x.id] = 1; return true; }).slice(-8).reverse(), box = o.querySelector('[data-fs-log]'); if (!box) return;
  box.innerHTML = L.length ? '<div class="k">Sent from here</div>' + L.map(function(x){ return '<div class="m">' + (x.via === 'text' ? '💬 ' : '✉️ ') + esc(x.at && !isNaN(new Date(x.at)) ? new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') + ' · ' + esc(x.by) + ' → ' + esc(x.toName || x.to) + ' (' + esc(x.audience) + '): ' + esc(arr(x.docs).map(function(d){ return d.name; }).join(', ')) + '</div>'; }).join('') : '';
}
function blobOf(it){ var F = FD(); if (F && F.blobOf) return F.blobOf(it); if (it.ref && typeof W._gcFileBlob === 'function') return Promise.resolve(W._gcFileBlob(it.ref)); return Promise.reject(new Error('the file store is not on this phone')); }
function saveBlob(b, n){ var F = FD(); if (F && F.saveBlob) return F.saveBlob(b, n); var u = URL.createObjectURL(b), a = D.createElement('a'); a.href = u; a.download = n; a.style.display = 'none'; D.body.appendChild(a); a.click(); later(function(){ a.remove(); URL.revokeObjectURL(u); }, 60000); }
/* patch PLANOPEN: the tab is opened with the tap (a phone blocks one opened later), the address follows */
function openPlan(o, it){
  var w = null; try { w = W.open('', '_blank'); if (w) w.opener = null; } catch (e) {} stat(o, 'Opening ' + esc(it.name || it.t) + '…');
  W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ action: 'sign', id: it.id }) }).then(function(r){ return r.json(); }).then(function(r){
    if (!r || !r.ok || !r.url) throw new Error((r && r.error) || 'no link'); if (w && !w.closed) w.location.href = r.url; else FD().saveUrl(r.url, it.name); stat(o, '✓ ' + esc(it.name || it.t) + ' is open in its own tab.', 'ok');
  }).catch(function(e){ try { if (w) w.close(); } catch (x) {} stat(o, 'Could not open ' + esc(it.name || it.t) + (W.navigator.onLine === false ? ' — no signal. Try again when you have one.' : ' — ' + esc(s(e && e.message))), 'warn'); });
}
function viewDoc(it, p, o){
  if (it.big && o) return openPlan(o, it);
  if (it.url && !it.ref && !(it.d && /^data:/.test(s(it.d.data)))) { try { W.open(it.url, '_blank', 'noopener'); } catch (e) {} return; }
  if (it.k === 'paper' && W._gcDocLib && W._gcDocLib.open) { W._gcDocLib.open(it.id, s(p.id)); return; }
  var nm = it.name || it.t, ty = s(it.d && (it.d.type || it.d.mime));
  if (it.ref && W._gcViewer) { W._gcViewer.open({ ref: it.ref, name: nm, type: ty }); return; }
  if (it.d && /^data:/.test(s(it.d.data)) && W._gcViewer) { W._gcViewer.open({ data: it.d.data, name: nm, type: ty }); return; }
  if (it.k === 'inv' && typeof W._gcInvoiceEditor === 'function') { W._gcInvoiceEditor(it.id); return; }
  toast(it.t + (it.file ? '' : ' — no file to open yet'));
}
function dlDoc(o, it){
  var F = FD();
  if (it.big) { if (F && F.planUrl) { stat(o, 'Getting the plan set…'); F.planUrl(it).then(function(u){ F.saveUrl(u, it.name); stat(o, '✓ ' + esc(it.name) + ' is downloading (a big file).', 'ok'); }, function(e){ stat(o, 'Could not get ' + esc(it.name) + ' — ' + esc(s(e && e.message)), 'warn'); }); } return; }
  stat(o, 'Getting ' + esc(it.name) + '…');
  blobOf(it).then(function(b){ saveBlob(b, it.name); S.docs.push({ dl: it.name, at: nowIso() }); stat(o, '✓ Downloaded ' + esc(it.name), 'ok'); }, function(e){ stat(o, 'Could not get ' + esc(it.name) + ' — ' + esc(s(e && e.message)) + '. Try again with a signal.', 'warn'); });
}
function printDoc(o, L, p){
  L = arr(L); if (!L.length) return; var it = L[0];
  if (L.length === 1 && it.k === 'paper' && !it.file) { if (W._gcDocLib && W._gcDocLib.open) W._gcDocLib.open(it.id, s(p.id)); return; }
  if (L.length > 1 && L.some(function(x){ return !x.photo; })) { stat(o, 'Print papers one at a time (🖨 on each) — several photos print together.', 'warn'); return; }
  stat(o, 'Getting ' + (L.length > 1 ? L.length + ' photos' : esc(it.name)) + ' ready to print…');
  Promise.all(L.map(blobOf)).then(function(bs){
    var b = bs[0], ty = s(b.type) || s(it.d && it.d.type), nm = L.length > 1 ? s(p.name) + ' — photos' : (it.name || 'document'), urls = bs.map(function(x){ return URL.createObjectURL(x); });
    var img = L.length > 1 || /^image\//.test(ty) || /\.(jpe?g|png|gif|webp)$/i.test(nm);
    var v = D.getElementById('gc-fs-print'); if (v) v.remove();
    v = D.createElement('div'); v.id = 'gc-fs-print'; v.setAttribute('data-gc-keep', '1'); v.setAttribute('data-gcnav-ignore', '1'); v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Print ' + nm);
    var files = []; try { files = bs.map(function(x, i){ return new File([x], L[i].name || 'file', { type: x.type || 'application/octet-stream' }); }); } catch (e) {}
    var share = false; try { share = !!(files.length && W.navigator.share && W.navigator.canShare && W.navigator.canShare({ files: files })); } catch (e) {}
    v.innerHTML = '<div class="pb"><button type="button" data-fs-p="x">‹ Back</button><button type="button" class="pri" data-fs-p="print">🖨 Print</button>' + (share ? '<button type="button" data-fs-p="share">📤 Share / print</button>' : '') + '</div>';
    var fr = D.createElement('iframe'); fr.title = nm; fr.setAttribute('data-fs-print-frame', '1');
    if (img) fr.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(nm) + '</title><style>@page{margin:10mm}html,body{margin:0}img{display:block;max-width:100%;max-height:96vh;margin:0 auto 8mm;page-break-inside:avoid}</style></head><body>' + urls.map(function(u){ return '<img src="' + u + '" alt="">'; }).join('') + '</body></html>';
    else fr.src = urls[0];
    v.appendChild(fr); D.body.appendChild(v);
    var go = function(){
      S.prints++;
      try { if (fr.contentWindow && typeof fr.contentWindow.print === 'function') { fr.contentWindow.focus(); fr.contentWindow.print(); return; } } catch (e) {}
      D.body.classList.add('gc-fs-printing'); try { W.print(); } catch (e) {} later(function(){ D.body.classList.remove('gc-fs-printing'); }, 1000);
    };
    v.addEventListener('click', function(e){
      var t = e.target.closest && e.target.closest('[data-fs-p]'); if (!t) return; var a = t.getAttribute('data-fs-p');
      if (a === 'x') { v.remove(); later(function(){ urls.forEach(function(u){ try { URL.revokeObjectURL(u); } catch (x) {} }); }, 1000); return; }
      if (a === 'print') go();
      if (a === 'share') { try { W.navigator.share({ files: files, title: nm }).catch(function(){}); } catch (x) {} }
    });
    stat(o, '🖨 ' + esc(nm) + ' — the print view is open.', 'ok');
    var fired = false, fire = function(){ if (fired) return; fired = true; go(); };
    fr.addEventListener('load', function(){ later(fire, img ? 300 : 600); });
    later(fire, 2500);
  }, function(e){ stat(o, 'Could not get the file — ' + esc(s(e && e.message)), 'warn'); });
}
function zipOf(o, p, L, what){
  var F = FD(); if (!F || !F.zipTo) { stat(o, 'The ZIP maker is not on this phone yet — reload.', 'warn'); return; }
  if (!L.length) { stat(o, 'No files to put in a ZIP yet.', 'warn'); return; }
  var groups = F.groups || [], gi = function(g){ var i = groups.map(function(x){ return x[0]; }).indexOf(g); return i < 0 ? groups.length : i; };
  var entries = L.map(function(it){ var i = gi(it.g), gl = it.photo && FSV.kind === 'photos' ? 'Photos' : (groups[i] ? groups[i][1] : 'Other'); return { name: (it.photo && FSV.kind === 'photos' ? '' : ('0' + (i + 1)).slice(-2) + ' ') + gl.replace(/\//g, '-') + '/' + it.name, it: it, get: function(){ return blobOf(it); } }; });
  var base = (s(p.autoPO || p.po) ? s(p.autoPO || p.po) + ' ' : '') + s(p.name || 'Job') + (FSV.kind === 'photos' ? ' — photos' : ' — documents');
  stat(o, 'Making the ZIP of ' + L.length + ' file' + (L.length === 1 ? '' : 's') + '…');
  F.zipTo(entries, base.replace(/[\\/:*?"<>|]+/g, '-') + '.zip', function(n, t){ stat(o, 'Adding ' + n + ' of ' + t + '…'); }).then(function(z){
    S.zips++; S.lastZip = { names: z.names.slice(), what: what };
    var big = FSV.items.filter(function(x){ return x.big; }).length;
    stat(o, '✓ ZIP saved — ' + z.names.length + ' file' + (z.names.length === 1 ? '' : 's') + (z.skipped && z.skipped.length ? ' · not included: ' + esc(z.skipped.join(', ')) : '') + (big && what === 'all' ? ' · big plan sets download one by one (⬇️ on each)' : ''), 'ok');
  }, function(e){ if (e && e.name === 'AbortError') { stat(o, 'Not saved.'); return; } stat(o, 'The ZIP could not be made (' + esc(s(e && e.message)) + ').', 'warn'); });
}
/* ✉️ E-mail / 💬 Text — who gets it (the customer · a sub on this job · typed), the words, then Send (a tap — never by itself) */
function shareSheet(via, L, p){
  L = arr(L).filter(sendable); if (!L.length) { toast('Pick files that have a stored file.'); return null; }
  var mail = via === 'mail', c = custOf(p), cEm = custEmail(p, c), cPh = telOf(custPhone(p, c)), subs = jobSubs(p);
  var cBlock = L.map(function(it){ var w = blockFor('customer', it); return w ? it.name + ': ' + w : ''; }).filter(Boolean);
  var sBlock = L.map(function(it){ var w = blockFor('sub', it); return w ? it.name + ': ' + w : ''; }).filter(Boolean);
  var notIn = !mail ? L.filter(function(it){ return !it.shown; }) : [];
  var opt = function(v, label, sub, dis){ return '<label class="rc' + (dis ? ' off' : '') + '"><input type="radio" name="gcfs-to" value="' + esc(v) + '"' + (dis ? ' disabled' : '') + '><span><b>' + label + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></label>'; };
  var cAddr = mail ? cEm : (cPh ? fmtPhone(cPh) : '');
  var cWhy = cBlock.length ? '🚫 ' + esc(cBlock.join(' · ')) : !cAddr ? 'No ' + (mail ? 'e-mail' : 'mobile') + ' on file — ✏️ Edit job info adds it' : (notIn.length ? '⚠ Not in their portal yet: ' + esc(notIn.map(function(x){ return x.name; }).join(', ')) + ' — tap 👁 Show to customer first' : esc(cAddr));
  var h = '<div class="m">' + L.length + ' file' + (L.length === 1 ? '' : 's') + ': ' + esc(L.map(function(x){ return x.name; }).join(', ')) + '</div><div class="k">Send to</div>' +
    opt('cust', '👤 ' + esc(s(p.client) || 'The customer'), cWhy, !!cBlock.length || !cAddr || !!notIn.length) +
    subs.map(function(z){ var a = mail ? s(z.email || z.contactEmail) : telOf(z.phone || z.cell || z.contactPhone); return opt('sub:' + s(z.id), '🔧 ' + esc(z.company || z.name), sBlock.length ? '🚫 ' + esc(sBlock.join(' · ')) : a ? esc(mail ? a : fmtPhone(a)) : 'No ' + (mail ? 'e-mail' : 'mobile') + ' on file', !!sBlock.length || !a); }).join('') +
    opt('typed', '✏️ Type ' + (mail ? 'an address' : 'a number'), 'Someone else', false) +
    '<div data-fs-typed hidden><input data-fs-f="to" type="' + (mail ? 'email' : 'tel') + '" inputmode="' + (mail ? 'email' : 'tel') + '" placeholder="' + (mail ? 'name@example.com' : '(901) 555-0123') + '" aria-label="' + (mail ? 'E-mail address' : 'Phone number') + '">' +
      '<label class="rc"><input type="checkbox" data-fs-f="custside"><span><b>This is the customer\'s side</b><small>Family, their agent — the customer\'s rules apply; otherwise both rules do</small></span></label></div>' +
    (mail ? '<label for="gcfs-subj">Subject</label><input id="gcfs-subj" data-fs-f="subject" value="' + esc('Documents — ' + s(p.name)) + '">' : '') +
    '<label for="gcfs-msg">Message</label><textarea id="gcfs-msg" data-fs-f="msg" rows="4">' + esc(mail ? 'Hi,\n\nHere ' + (L.length === 1 ? 'is ' + L[0].name : 'are the files') + ' for ' + s(p.name) + '.\n\nThank you,\n' + myName() : 'Here ' + (L.length === 1 ? 'is ' + L[0].name : 'are the files') + ' for ' + s(p.name) + ':') + '</textarea>' +
    '<div class="m">' + (mail ? 'From your own GrayCo e-mail; PDFs and photos go attached. ' : 'From GrayCo\'s texting number, with a secure link (the customer\'s portal · a link that runs out for a sub). ') + 'Nothing goes until you tap Send.</div>' +
    '<div class="st" data-fs-st role="status"></div>';
  var o = sheet((mail ? '✉️ E-mail' : '💬 Text') + ' — ' + s(p.name), h, '<button type="button" class="pri" data-fs-send disabled>' + (mail ? '✉️ Send e-mail' : '💬 Send text') + '</button>', 'gc-fs-sh2');
  o.setAttribute('data-fs-share', via);
  try { if (W._gcDocEdit) W._gcDocEdit.decorateShare(o, L, p); } catch (e) { warn(e); }   /* DOCEDIT: ✏️ Edit before sending */
  var pick = function(){ var r = o.querySelector('input[name="gcfs-to"]:checked'); return r ? r.value : ''; };
  var paint = function(){ var v = pick(); o.querySelector('[data-fs-typed]').hidden = v !== 'typed'; o.querySelector('[data-fs-send]').disabled = !v; };
  o.addEventListener('change', paint); paint();
  o.querySelector('[data-fs-send]').addEventListener('click', function(){
    var v = pick(), to = '', aud = '', name = '';
    if (v === 'cust') { to = mail ? cEm : cPh; aud = 'customer'; name = s(p.client); }
    else if (/^sub:/.test(v)) { var z = subs.filter(function(x){ return 'sub:' + s(x.id) === v; })[0]; to = z ? (mail ? s(z.email || z.contactEmail) : telOf(z.phone || z.cell || z.contactPhone)) : ''; aud = 'sub'; name = s(z && (z.company || z.name)); }
    else if (v === 'typed') { to = s(o.querySelector('[data-fs-f="to"]').value); aud = o.querySelector('[data-fs-f="custside"]').checked ? 'customer' : 'other'; name = to; }
    if (!to) { stat(o, 'Who gets it?', 'warn'); return; }
    if (mail && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) { stat(o, 'That e-mail does not look right.', 'warn'); return; }
    if (!mail && digits(to).length !== 10) { stat(o, 'A 10-digit number, please.', 'warn'); return; }
    var bad = L.map(function(it){ var w = blockFor(aud, it); return w ? it.name + ': ' + w : ''; }).filter(Boolean);
    if (bad.length) { stat(o, '🚫 Not sent — ' + esc(bad.join('; ')), 'warn'); return; }
    var msg = s(o.querySelector('[data-fs-f="msg"]').value), subj = mail ? s(o.querySelector('[data-fs-f="subject"]').value) : '';
    var items = L.map(function(it){ return { k: it.k, id: it.id, ref: s(it.ref), name: it.name }; });
    var btn = o.querySelector('[data-fs-send]'); btn.disabled = true; btn.textContent = 'Sending…';
    var url = mail ? '/.netlify/functions/send-email' : '/.netlify/functions/texts?share=1';
    var body = mail ? { mode: 'jobshare', pid: s(p.id), to: to, audience: aud, items: items, subject: subj, message: msg } : { pid: s(p.id), to: to, audience: aud, items: items, text: msg };
    W.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify(body) })
      .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }).then(function(j){ j.__status = r.status; return j; }); }, function(e){ return { ok: false, error: s(e && e.message) || 'no signal' }; })
      .then(function(j){
        btn.disabled = false; btn.textContent = mail ? '✉️ Send e-mail' : '💬 Send text';
        if (!j || !j.ok) { stat(o, 'Not sent — ' + esc(s(j && (j.error || j.message)) || 'try again'), 'warn'); return; }
        var entry = { id: s(j.share && j.share.id) || ('sh_' + Date.now().toString(36)), pid: s(p.id), at: nowIso(), via: mail ? 'email' : 'text', by: myName(), to: mail ? low(to) : fmtPhone(to), toName: name, audience: s(j.audience) || aud, docs: items.map(function(x){ return { k: x.k, id: x.id, name: x.name }; }) };
        S.shares = (S.shares || []).concat([entry]);
        /* on the job (never trimmed): the CRM's own stamped job write, sent to the cloud at once */
        try { var cur = proj(p.id) || p, l0 = arr(cur.shareLog); if (!l0.some(function(x){ return x.id === entry.id; })) {
          if (typeof W._gcxPatchJob === 'function') W._gcxPatchJob(s(p.id), { shareLog: l0.concat([entry]) }, 'documents sent');
          else if (A() && A().saveProject) A().saveProject(s(p.id), function(q){ var l = arr(q.shareLog); if (l.some(function(x){ return x.id === entry.id; })) return false; q.shareLog = l.concat([entry]); }); } } catch (e) { warn(e); }
        try { if (FSV.o && D.body.contains(FSV.o)) logPaint(FSV.o, proj(p.id) || p); } catch (e) {}
        stat(o, '✓ ' + (mail ? 'E-mailed' : 'Texted') + ' to ' + esc(name || to) + (j.held ? ' — it goes at 7:00 AM (quiet hours)' : '') + '. It is logged on the job.', 'ok');
        btn.disabled = true; btn.textContent = '✓ Sent';
      });
  });
  return o;
}
/* the places the CRM keeps a job's files that patch FIELDPORTAL2's list does not read (its hook) */
function sha(v){ var m = /^sb:/.test(s(v)) ? s(v) : ''; return m; }
W._gcJobPapersMore = function(p, have){
  if (typeof p !== 'object') p = proj(p) || { id: s(p) };
  var pid = s(p && p.id), out = [], seenRef = {};
  arr(have).forEach(function(x){ if (x && s(x.ref)) seenRef[s(x.ref)] = 1; });
  var add = function(it){ if (!it) return; if (it.ref && seenRef[it.ref]) return; if (it.ref) seenRef[it.ref] = 1; out.push(it); };
  var fileIt = function(k, id, g, f, sub, at, shown){
    var ref = sha(f.ref || f.fileRef || f.url), data = /^data:/.test(s(f.data || f.dataUrl)) ? s(f.data || f.dataUrl) : '', url = /^https:\/\//.test(s(f.url || f.link)) ? s(f.url || f.link) : '';
    if (!ref && !data && !url) return null;
    return { k: k, id: s(id), g: g, t: s(f.name || f.fileName || f.title) || 'Document', sub: sub, at: s(at || f.at || f.uploadedAt || f.addedAt || f.date), shown: !!shown, ref: ref, url: ref || data ? '' : url, data: data ? 'data' : '', d: { name: s(f.name || f.fileName), type: s(f.type || f.mime), data: data, cat: s(f.cat || f.category) } };
  };
  /* the job's own file lists (older uploads kept on the job) */
  arr(p.files).forEach(function(f, i){ add(fileIt('jfile', 'f' + (f.id || i), 'files', f, 'On the job' + (s(f.cat) ? ' · ' + s(f.cat) : ''), '', f.portalShare === true)); });
  arr(p.documents).forEach(function(f, i){ add(fileIt('jdoc', 'd' + (f.id || i), 'files', f, 'On the job', '', f.portalShare === true)); });
  /* 🏛 permits: the permit card each one carries (patch PERMIT) */
  arr(p.permits).forEach(function(r, i){ if (r.deleted === true) return; arr([r.card].concat(arr(r.cards))).forEach(function(cd, j){ add(fileIt('permit', s(r.id || i) + ':' + j, 'permit', Object.assign({ name: 'Permit ' + s(r.number || r.type) + ' — ' + s(cd.name) }, cd), 'Permit' + (r.archived ? ' (archived)' : ''), cd.at, r.portal !== false)); }); });
  /* 🧰 work orders' files (patch ACCTJOB) */
  arr(p.workOrders).forEach(function(w){ arr(w.files).forEach(function(f, j){ add(fileIt('wo', s(w.id) + ':' + j, 'files', f, 'Work order ' + s(w.id) + ' · ' + s(w.title), f.at, false)); }); });
  /* 📷 the job photos that are papers (a receipt, a permit, an invoice, a COI, an inspection report … by the photo's own tag) —
     the rest stay in 📸 Photos; the same record, never a copy */
  var phs = photosReady().then(function(){ try { photoRecs(pid).filter(photoIsDoc).forEach(function(r){ var it = photoItem(r, true); it.g = /receipt/i.test(s(r.tag) + ' ' + arr(r.labels).join(' ')) ? 'money' : ''; it.sub = (r.source === 'customer' ? 'Added in the customer portal' : 'Photo of a paper') + (it.sub ? ' · ' + it.sub : ''); add(it); }); } catch (e) { warn(e); } });
  /* 🧾 receipts snapped on the job (expenses) */
  arr(C().expenses).forEach(function(x){ if (!x || x.deleted === true || x.archived === true || s(x.pid || x.projectId || x.jobId) !== pid) return;
    var ref = sha(x.receiptRef || x.receipt), data = /^data:/.test(s(x.receipt)) ? s(x.receipt) : ''; if (!ref && !data) return;
    var nm = s(x.receiptName) || ('Receipt ' + (s(x.vendor) || '') + ' ' + s(x.date || x.at).slice(0, 10)).trim() + (/png/.test(data.slice(0, 30)) ? '.png' : /pdf/.test(data.slice(0, 30)) ? '.pdf' : '.jpg');
    add({ k: 'exp', id: s(x.id), g: 'money', t: '🧾 Receipt — ' + (s(x.vendor) || s(x.desc) || 'expense'), sub: [s(x.cat || x.category), s(x.by)].filter(Boolean).join(' · '), at: s(x.date || x.at), shown: false, ref: ref, file: true, d: { name: nm, type: /png/.test(data.slice(0, 30)) ? 'image/png' : /pdf/.test(data.slice(0, 30)) ? 'application/pdf' : 'image/jpeg', data: data, cat: s(x.cat || x.category) } }); });
  /* 🛡 the COIs of the subs working this job (their certificate, never their W-9 / agreement / prices) */
  var subs = {}; arr(C().schedule).forEach(function(x){ if (x && x.deleted !== true && s(x.pid || x.projectId || x.jobId) === pid) [x.subId, x.vendorId].forEach(function(v){ if (s(v)) subs[s(v)] = 1; }); [x.vendor, x.sub, x.subName, x.assignee].forEach(function(n){ var sb = arr(C().subs).filter(function(z){ return low(z.name) === low(n) || low(z.company) === low(n); })[0]; if (sb) subs[s(sb.id)] = 1; }); });
  arr(p.subs).concat(arr(p.subIds).map(function(id){ return { id: id }; })).forEach(function(x){ if (s(x.id || x.subId)) subs[s(x.id || x.subId)] = 1; });
  var ids = Object.keys(subs);
  var coi = !ids.length ? Promise.resolve(null) : Promise.resolve(W.idbGet ? W.idbGet('gc_sub_docs') : null).then(function(v){ return v; }, function(){ return null; }).then(function(v){
    if (!v || typeof v !== 'object') { try { v = JSON.parse(W.localStorage.getItem('gc_sub_docs') || 'null'); } catch (e) { v = null; } }
    if (!v || typeof v !== 'object') return;
    ids.forEach(function(id){ var d = v[id] && v[id].coi, sb = arr(C().subs).filter(function(z){ return s(z.id) === id; })[0]; if (!d || typeof d !== 'object') return;
      add(fileIt('coi', id, 'files', Object.assign({ name: 'COI — ' + s(sb && (sb.company || sb.name) || id) + (s(d.name) ? ' (' + s(d.name) + ')' : '') }, d, { name: 'COI — ' + s(sb && (sb.company || sb.name) || id) + (/\.\w{2,4}$/.test(s(d.name)) ? s(d.name).replace(/^.*(\.\w{2,4})$/, '$1') : '.pdf') }), 'Sub certificate of insurance' + (s(d.expires) ? ' · expires ' + s(d.expires).slice(0, 10) : ''), d.at || d.uploadedAt, false)); });
  }, function(){});
  return Promise.all([coi, phs]).then(function(){ return out; }, function(){ return out; });
};

/* ═════ plain words (a PM on a phone) ═════ */
var WORDS = [[/Post job files/g, 'Add documents'], [/Sub portal/g, 'Subs on this job'], [/Put in portal/g, 'Show to customer']];
function words(root){
  if (!root) return;
  var it = D.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, L = [];
  while ((n = it.nextNode())) { var v = n.nodeValue; if (v && /Post job files|Sub portal|Put in portal/.test(v)) L.push(n); }
  L.forEach(function(n){ var v = n.nodeValue; WORDS.forEach(function(w){ v = v.replace(w[0], w[1]); }); n.nodeValue = v; });
}
/* computer-only papers on a PM's phone: the sub agreements */
function pcOnly(root){
  if (!root) return;
  Array.prototype.forEach.call(root.querySelectorAll('button,a,.gcef-row,[data-jk]'), function(e){ if (e.hasAttribute('data-fs-pc')) return; var t = s(e.textContent); if (t.length < 120 && /sub(contractor)?\s+agreement/i.test(t)) e.setAttribute('data-fs-pc', '1'); });
}
/* 👁 View as… — not for anyone who is not an admin */
function noViewAs(){
  var nva = !realAdmin(); D.documentElement.classList.toggle('gc-fs-nva', nva);
  if (!nva) return;
  Array.prototype.forEach.call(D.querySelectorAll('.gc-ra-sheet button,.gc-ra-sheet a,#gc-fh-tabs button,#_gcJobPick button,.gc-pu-panel button,[id*="hub"] button,[class*="menu"] button,[class*="menu"] a'), function(e){
    if (e.hasAttribute('data-fs-va')) return; if (/view as/i.test(s(e.textContent)) && s(e.textContent).length < 60) { e.setAttribute('data-fs-va', '1'); S.va++; }
  });
}
function guardViewAs(){
  var f = W._gcVASOpen; if (typeof f !== 'function' || f.__gcFS) return;
  var w = function(){ if (!realAdmin()) return null; return f.apply(this, arguments); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcFS = true; W._gcVASOpen = w;
}

/* ═════ clicks ═════ */
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var b = t.closest('[data-fs-a]');
  if (b && b.closest('#_gcJobPick,.gc-pmf')) {
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    var a = b.getAttribute('data-fs-a');
    if (a === 'more') { HS.more = !HS.more; var m = b.parentNode.querySelector('[data-fs-more]'); if (m) m.classList.toggle('on', HS.more); b.setAttribute('aria-expanded', String(HS.more)); b.textContent = HS.more ? '➖ Less' : '➕ More'; if (HS.more) later(function(){ try { b.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (x) {} }, 50); return; }
    if (a === 'nums') { HS.nums = !HS.nums; var n = b.closest('[data-fs-more]'), nb = n && n.querySelector('.gc-fs-nums'); if (nb) { nb.classList.toggle('on', HS.nums); if (HS.nums) try { nb.scrollIntoView({ block: 'nearest' }); } catch (x) {} } else toast('Your week numbers are loading — tap again in a moment.'); return; }
    if (a === 'docs') { if (W._gcPostDoc) W._gcPostDoc.open({ field: true }); else toast('Adding documents is not on this phone yet — reload.'); return; }
    if (a === 'wo') { woPick(); return; }
    if (a === 'log') { jobPick('📒 Daily log', function(pid){ logSheet(pid); }); return; }
    return;
  }
  var j = t.closest('#_gcJobDash [data-fs-j]');
  if (j) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); try { jobTap(j.getAttribute('data-fs-j'), j); } catch (x) { warn(x); } return; }
  /* 📒 Daily log on the PM's job page (➕ More for this job) → the phone log */
  var lgb = t.closest('#_gcJobDash .gcfp-grid>[data-fp="log"]');
  if (lgb && on()) { var dsl = D.getElementById('_gcJobDash'), lp = dsl ? dashPid(dsl) : ''; if (lp) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); logSheet(lp); return; } }
  /* 📄 Documents on a phone (a PM or an admin): the list with ⬇️ Download · 🖨 Print · ⬇️ Download all */
  var dc = t.closest('#_gcJobDash .gcfp-grid>[data-fn="docs"]');
  if (dc && phone() && !off() && FD() && FD().blobOf) { var dsh = D.getElementById('_gcJobDash'), dp = dsh ? dashPid(dsh) : ''; if (dp) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); filesSheet(dp, 'docs'); } }
}, true);

/* ═════ 📒 Daily log on a phone — the Site Book's own daily log (patch RP's SB: the same record, the same cloud list gc_sitebook),
   one column: weather · crew · work done · problems · deliveries · inspections · safety · 💾 Save at the thumb ═════ */
function myJobsList(){
  var me = low(myName()), em = myEmail(), L = [];
  try { if (W._gcField && typeof W._gcField.jobs === 'function') L = arr(W._gcField.jobs()); } catch (e) {}
  if (!L.length) L = arr(C().projects).filter(function(p){ return low(p.pm) === me || low(p.pmName) === me || (em && low(p.pmEmail) === em); });
  var seen = {}; return L.filter(function(p){ if (!p || p.deleted === true || p.archived === true || seen[p.id] || /lost|cancel|dead|closed/i.test(s(p.status))) return false; seen[p.id] = 1; return true; }).slice(0, 80);
}
function jobPick(title, then){
  var L = myJobsList();
  var o = sheet(title, L.length ? '<div class="m">Which job?</div>' + L.map(function(p){ return '<button type="button" class="row" data-fs-pj="' + esc(p.id) + '">' + esc(p.name || p.client) + '<small>' + esc([p.client !== p.name ? p.client : '', p.address, p.status].filter(Boolean).join(' · ')) + '</small></button>'; }).join('') : '<div class="m">No jobs of yours yet.</div>', null);
  o.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-fs-pj]'); if (!b) return; var pid = b.getAttribute('data-fs-pj'); o.remove(); then(pid); });
  return o;
}
function SBk(){ try { return W._gcRP && W._gcRP.site ? W._gcRP.site() : null; } catch (e) { return null; } }
function ymdLocal(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function logSheet(pid, day){
  var p = proj(pid), sb = SBk(); if (!p) return null;
  if (!sb || typeof sb.logStart !== 'function') { toast('The daily log is not on this phone yet — reload.'); return null; }
  day = day || ymdLocal();
  var lg = sb.logGet(pid, day), fresh = !lg;
  if (!lg) lg = sb.logStart(pid, day);   /* starts filled in: the crew on the schedule, deliveries, inspections, yesterday's open issues, today's photos */
  if (!lg) { toast('Could not start the log — reload.'); return null; }
  var ro = !!lg.signedAt, dis = ro ? ' disabled' : '';
  var ta = function(k, l, ph){ return '<label for="gcfs-l' + k + '">' + l + '</label><textarea id="gcfs-l' + k + '" data-fs-l="' + k + '" rows="3" placeholder="' + esc(ph || '') + '"' + dis + '>' + esc(lg[k]) + '</textarea>'; };
  var mp = arr(lg.manpower);
  var h = '<div class="m">' + esc(p.name) + ' · ' + esc(day) + (ro ? ' · ✓ signed — read only' : fresh ? ' · started from today\'s schedule and photos' : '') + '</div>' +
    '<label for="gcfs-lday">Day</label><input id="gcfs-lday" type="date" data-fs-l="day" value="' + esc(day) + '">' +
    '<label for="gcfs-lweather">Weather</label><input id="gcfs-lweather" data-fs-l="weather" value="' + esc(lg.weather) + '" placeholder="Clear 72°F"' + dis + '>' +
    '<div class="k">Crew on site</div>' + mp.map(function(m, i){ return '<div class="lmp"><input data-fs-mp="c' + i + '" value="' + esc(m.company) + '" aria-label="Company"' + dis + '><input data-fs-mp="h' + i + '" type="number" inputmode="numeric" min="0" value="' + esc(m.headcount) + '" aria-label="People"' + dis + '><span>people</span></div>'; }).join('') +
    (ro ? '' : '<div class="lmp"><input data-fs-mp="cnew" placeholder="＋ company / crew" aria-label="Add a company"><input data-fs-mp="hnew" type="number" inputmode="numeric" min="0" placeholder="0" aria-label="People"><span>people</span></div>') +
    ta('work', 'Work done today', 'Framing on the back wall, drywall delivered…') + ta('delays', 'Problems / delays', 'Anything holding the job up') +
    ta('deliveries', 'Deliveries') + ta('visitors', 'Visitors & inspections') + ta('safety', 'Safety') +
    '<div class="m">📸 Photos today: ' + arr(lg.photos).length + ' (from GrayCo Photos)</div>' +
    (ro ? '' : '<label class="rc"><input type="checkbox" data-fs-l="portal"' + (lg.portalWanted ? ' checked' : '') + '><span><b>Post a progress update to the customer portal</b><small>The PM approves it first — nothing goes to the customer by itself</small></span></label>') +
    '<div class="st" data-fs-st role="status"></div>';
  var o = sheet('📒 Daily log', h, ro ? '' : '<button type="button" class="pri" data-fs-lsave>💾 Save log</button>');
  o.setAttribute('data-fs-log', pid);
  o.addEventListener('change', function(e){ if (e.target && e.target.getAttribute('data-fs-l') === 'day' && s(e.target.value)) { o.remove(); logSheet(pid, s(e.target.value)); } });
  var sv = o.querySelector('[data-fs-lsave]');
  if (sv) sv.addEventListener('click', function(){
    var g = function(k){ var e = o.querySelector('[data-fs-l="' + k + '"]'); return e ? (e.type === 'checkbox' ? e.checked : s(e.value)) : undefined; };
    var mg = function(k){ var e = o.querySelector('[data-fs-mp="' + k + '"]'); return e ? s(e.value) : ''; };
    var men = mp.map(function(m, i){ return Object.assign({}, m, { company: mg('c' + i) || m.company, headcount: +mg('h' + i) || 0, hours: (+mg('h' + i) || 0) * 8 }); });
    if (mg('cnew')) men.push({ id: 'MP' + Date.now().toString(36), company: mg('cnew'), headcount: +mg('hnew') || 0, hours: (+mg('hnew') || 0) * 8 });
    var f = { weather: g('weather'), work: g('work'), delays: g('delays'), deliveries: g('deliveries'), visitors: g('visitors'), safety: g('safety'), portalWanted: !!g('portal'), manpower: men };
    try { sb.logSet(pid, lg.id, f); S.logs = (S.logs || 0) + 1; stat(o, '✓ Saved on ' + esc(p.name) + ' for ' + esc(day) + '.', 'ok'); sv.textContent = '✓ Saved'; later(function(){ if (sv) sv.textContent = '💾 Save log'; }, 2500); }
    catch (e) { warn(e); stat(o, 'Not saved — ' + esc(s(e && e.message)), 'warn'); }
  });
  return o;
}
/* ═════ 📐 New estimate (from Home, no job yet): 📋 Paste their text · 🖼 Add a screenshot → the customer's boxes → the estimate.
   The job (and the customer, matched first — patch CUSTALL) is made when Save / Send is tapped, through patch FIELDPASTE's own
   paths (the same phone / e-mail / address → that job, lead or customer is used; nothing doubled). Only estimate templates show. ═════ */
var EST_SKIP = /change\s*order|warranty|notice|lien|cancel|waiver|work\s*order|completion|certificate/i;
function estNew(o){
  Array.prototype.forEach.call(o.querySelectorAll('[data-pe-tpl]'), function(b){ if (!b.__fsT) { b.__fsT = 1; if (EST_SKIP.test(b.textContent) && b.getAttribute('aria-pressed') !== 'true') b.hidden = true; } });
  if (o.querySelector('[data-fs-new]')) return;
  var job = o.querySelector('[data-pe-f="job"]'); if (!job || !W._gcFieldPaste || !W._gcFieldPaste.canMake || !W._gcFieldPaste.canMake()) return;
  var sec = job.closest('.sec'); if (!sec) return;
  var f = function(id, l, type, im){ return '<label for="gcfs-n' + id + '">' + l + '</label><input id="gcfs-n' + id + '" data-fs-n="' + id + '" type="' + (type || 'text') + '"' + (im ? ' inputmode="' + im + '"' : '') + ' autocomplete="off">'; };
  sec.insertAdjacentHTML('beforebegin', '<div class="sec" data-fs-new><div class="h">Who is it for?</div><div class="m">A new customer: paste their text or add a screenshot — the boxes fill in. A job you already have: pick it below.</div>' +
    '<label for="gcfs-ntext">📋 Paste their text</label><textarea id="gcfs-ntext" data-fs-n="text" rows="3" placeholder="Paste the customer\'s text message or e-mail here"></textarea>' +
    '<div class="fs2"><button type="button" class="save" data-fs-n="read">🔎 Read it</button><label class="save fsup">🖼 Add a screenshot<input type="file" accept="image/*" data-fs-n="shot" hidden></label></div>' +
    '<div class="st" data-fs-nst role="status"></div>' +
    f('name', 'Customer name') + f('phone', 'Phone', 'tel', 'tel') + f('email', 'E-mail', 'email', 'email') + f('address', 'Job address') + '</div>');
  var lb = sec.querySelector('label'); if (lb) lb.textContent = 'Or a job you already have';
  var nst = function(t, cls){ var b = o.querySelector('[data-fs-nst]'); if (b) { b.className = 'st on ' + (cls || ''); b.textContent = t; } };
  var typed = {};
  o.addEventListener('input', function(e){ var k = e.target && e.target.getAttribute && e.target.getAttribute('data-fs-n'); if (k && k !== 'text') typed[k] = true; });
  var fill = function(r){
    ['name', 'phone', 'email', 'address'].forEach(function(k){ var i = o.querySelector('[data-fs-n="' + k + '"]'); if (i && s(r[k]) && !(typed[k] && s(i.value))) i.value = s(r[k]); });
    var sc = o.querySelector('[data-pe-f="scope"]'); if (sc && s(r.scope) && !s(sc.value)) sc.value = s(r.scope);
    o.__fsType = s(r.type);
    var miss = ['name', 'phone', 'address'].filter(function(k){ return !s((o.querySelector('[data-fs-n="' + k + '"]') || {}).value); });
    nst(miss.length ? 'Not in the text: ' + miss.join(', ') + ' — type it if you have it.' : '✓ Read — check the boxes, then the prices.', miss.length ? '' : 'ok');
    S.estReads = (S.estReads || 0) + 1;
  };
  var read = function(){
    var text = s(o.querySelector('[data-fs-n="text"]').value); if (!text) { nst('Paste the text in the box first.', 'warn'); return; }
    nst('Reading…'); var FP = W._gcFieldPaste;
    Promise.resolve(FP.readFull ? FP.readFull(text) : FP.read(text)).then(fill, function(e){ nst('Could not read it — type the boxes.', 'warn'); warn(e); });
  };
  o.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-fs-n="read"]'); if (b) { e.preventDefault(); read(); } });
  o.querySelector('[data-fs-n="shot"]').addEventListener('change', function(e){
    var file = e.target.files && e.target.files[0]; if (!file) return;
    nst('Reading the screenshot…');
    var fr = new FileReader();
    fr.onload = function(){
      var nm = /png/i.test(file.type) ? 'screenshot.png' : 'screenshot.jpg';
      var get = typeof W._gcTextFor === 'function' ? W._gcTextFor : typeof W._gcServerText === 'function' ? W._gcServerText : null;
      if (!get) { nst('Screenshots cannot be read on this phone yet — paste the text.', 'warn'); return; }
      Promise.resolve(get(String(fr.result), nm)).then(function(t){
        t = s(t); if (!t) { nst('No words found in that picture — paste the text instead.', 'warn'); return; }
        var box = o.querySelector('[data-fs-n="text"]'); box.value = (s(box.value) ? s(box.value) + '\n\n' : '') + t; read();
      }, function(){ nst('Could not read the screenshot — paste the text.', 'warn'); });
    };
    fr.readAsDataURL(file); e.target.value = '';
  });
}
/* the paste box goes in as the sheet opens (not a frame later) */
function wrapEst(){
  var PE = W._gcPhoneEst; if (!PE || typeof PE.open !== 'function' || PE.open.__gcFS) return;
  var orig = PE.open;
  PE.open = function(ctx){ var o = orig.apply(this, arguments); try { if (o && on()) estNew(o); } catch (e) { warn(e); } return o; };
  Object.keys(orig).forEach(function(k){ PE.open[k] = orig[k]; }); PE.open.__gcFS = true;
}
function estFields(o){ var g = function(k){ return s((o.querySelector('[data-fs-n="' + k + '"]') || {}).value); }; return { name: g('name'), phone: g('phone'), email: g('email').toLowerCase(), address: g('address'), type: s(o.__fsType), scope: s((o.querySelector('[data-pe-f="scope"]') || {}).value), from: {} }; }
function waitProj(pid, ms){ var t0 = Date.now(); return new Promise(function(res){ (function go(){ if (arr(C().projects).some(function(x){ return s(x.id) === s(pid); })) return res(true); if (Date.now() - t0 > (ms || 8000)) return res(false); later(go, 150); })(); }); }
/* the job for this estimate: one already in the CRM for this customer, else a new one (and the customer, matched first) */
function estJob(o){
  var FP = W._gcFieldPaste, f = estFields(o), text = s((o.querySelector('[data-fs-n="text"]') || {}).value) || [f.name, f.phone, f.email, f.address, f.scope].filter(Boolean).join('\n');
  var M = arr(FP.matches(f)), strong = function(m){ return m.why.indexOf('phone') >= 0 || m.why.indexOf('e-mail') >= 0; };
  var mj = M.filter(function(m){ return m.kind === 'job'; })[0], ml = M.filter(function(m){ return m.kind === 'lead' && strong(m); })[0], mc = M.filter(function(m){ return m.kind === 'customer' && strong(m); })[0];
  var step;
  if (mj) step = FP.addTo(mj, f, text).then(function(r){ return r && r.ok ? { ok: true, id: mj.id, existing: true, name: mj.name } : r; });
  else if (mc) step = FP.addTo(mc, Object.assign({ kind: 'job' }, f), text);
  else step = (ml ? FP.addTo(ml, f, text) : Promise.resolve(null)).then(function(){ return FP.create(f, text, 'job'); });
  return step.then(function(r){
    if (!r || !r.ok) throw new Error(s(r && r.error) || 'the job was not made');
    var pid = s(r.id);
    /* the customer: the CRM's customer list makes / links it from the job (patch CUSTALL — matched first, never a second one) */
    S.estJobs = (S.estJobs || []).concat([{ pid: pid, existing: !!(r.existing || mj), lead: !!ml, cust: !!mc }]);
    return waitProj(pid).then(function(){ return { pid: pid, name: s(r.name) || s((proj(pid) || {}).name), existing: !!(r.existing || mj) }; });
  });
}
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('#gc-phest [data-pe="send"],#gc-phest [data-pe="save"]') : null; if (!b) return;
  var o = D.getElementById('gc-phest'), sel = o && o.querySelector('[data-pe-f="job"]');
  if (!o || !o.querySelector('[data-fs-new]') || !sel || s(sel.value) || o.__fsMaking) return;
  var f = estFields(o); if (!f.name && !f.phone && !f.address) return;   /* nothing typed: the estimate's own rules (pick the job / a draft) */
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  o.__fsMaking = true; var nst = o.querySelector('[data-fs-nst]'); if (nst) { nst.className = 'st on'; nst.textContent = 'Making the job for ' + (f.name || f.address || f.phone) + '…'; }
  estJob(o).then(function(j){
    o.__fsMaking = false; if (!D.body.contains(o)) return;
    if (!sel.querySelector('option[value="' + j.pid.replace(/"/g, '') + '"]')) { var op = D.createElement('option'); op.value = j.pid; op.textContent = j.name || j.pid; sel.appendChild(op); }
    sel.value = j.pid; sel.dispatchEvent(new Event('change', { bubbles: true }));
    if (nst) { nst.className = 'st on ok'; nst.textContent = (j.existing ? '✓ Using the job already in the CRM: ' : '✓ New job: ') + (j.name || j.pid) + ' — nobody was contacted.'; }
    b.click();
  }, function(x){ o.__fsMaking = false; if (nst) { nst.className = 'st on warn'; nst.textContent = 'Not saved — ' + s(x && x.message); } });
}, true);

/* ═════ the screens behind the PM's buttons, fitted to a phone (390 px): text at least 12 px, every tap target at least 44 px,
   one column on the change order form, its 💾 Save kept at the thumb. Only on a PM / APM phone; each screen once per change. ═════ */
var FITSEL = '#_gcJobPick,#_todoMount,#gc-sys-bp,#_gcJobMsgOv,#gc-addco-overlay,#gcja-job,.gc-ra-sheet,.gc-pmf-sheet,.gc-fh-sheet,#gc-df-ov,#gcpd-sheet,#_gcLogExpOv,#gcpe,#gc-estpdf-prof,.gcji-page,#gc-phest,#_gcMicOv,#gc-fh-tabs';
var FITW = new WeakMap(), FITD = new WeakSet();
/* two passes: READ every element first (one layout for all), then WRITE — a read after a write would lay the page out again
   for every element (measured: ~7 s of a slowed phone on a big Home before this) */
function fitRead(e){
  if (e.closest('.gc-fs-sheet,#gc-fs-print')) return true;
  var tag = e.tagName, cs = null, r = null, w = null;
  var txt = false; for (var c = e.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && /\S/.test(c.nodeValue)) { txt = true; break; }
  if (txt) { cs = getComputedStyle(e); if (parseFloat(cs.fontSize) < 12) w = { font: 1 }; }
  var inter = tag === 'BUTTON' || (tag === 'A' && e.hasAttribute('href')) || tag === 'SELECT' || (tag === 'INPUT' && !/^(hidden|checkbox|radio|file|range|color)$/i.test(e.type)) || e.getAttribute('role') === 'button';
  var box = tag === 'INPUT' && /^(checkbox|radio)$/i.test(e.type) && !e.closest('label');
  if (!inter && !box) return w || true;
  r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return w ? { font: 1, later: 1 } : false;   /* not drawn yet: again next time */
  w = w || {};
  if (box) { if (r.width < 44 || r.height < 44) w.box = 1; return w; }
  cs = cs || getComputedStyle(e);
  if (r.height < 44) { w.h = 1; if (cs.display === 'inline') w.flex = 1; }
  if (r.width < 44) w.w = 1;
  return w;
}
function fitWrite(e, w){
  if (w === true || !w) return;
  var st = e.style, imp = 'important';
  if (w.font) st.setProperty('font-size', '12px', imp);
  if (w.box) { st.setProperty('width', '44px', imp); st.setProperty('height', '44px', imp); st.setProperty('min-height', '44px', imp); st.setProperty('max-height', 'none', imp); st.setProperty('flex', '0 0 44px', imp); st.setProperty('margin', '0', imp); }
  if (w.h) { st.setProperty('min-height', '44px', imp); if (w.flex) { st.setProperty('display', 'inline-flex', imp); st.setProperty('align-items', 'center', imp); } }
  if (w.w) st.setProperty('min-width', '44px', imp);
}
function fitCo(o){
  /* the change order form: fields one under another, 💾 Save stuck at the bottom of the screen */
  Array.prototype.forEach.call(o.querySelectorAll('*'), function(e){
    if (e.closest('.gc-fs-sheet')) return;
    var cs = getComputedStyle(e);
    if (cs.display === 'grid' && cs.gridTemplateColumns.split(' ').length > 1) e.style.setProperty('grid-template-columns', '1fr', 'important');
    else if (cs.display === 'flex' && cs.flexDirection === 'row' && Array.prototype.filter.call(e.children, function(k){ return k.querySelector && k.querySelector('input:not([type=checkbox]):not([type=file]),select,textarea'); }).length >= 2) { e.style.setProperty('flex-direction', 'column', 'important'); Array.prototype.forEach.call(e.children, function(k){ k.style.setProperty('width', '100%', 'important'); k.style.setProperty('max-width', '100%', 'important'); }); }
  });
  var sv = Array.prototype.filter.call(o.querySelectorAll('button'), function(b){ return /save change order|^\s*💾/i.test(b.textContent); })[0];
  if (sv && sv.parentElement) { var f = sv.parentElement; f.style.setProperty('position', 'sticky', 'important'); f.style.setProperty('bottom', '0', 'important'); f.style.setProperty('background', '#fff', 'important'); f.style.setProperty('padding', '10px 0 calc(10px + env(safe-area-inset-bottom,0px))', 'important'); f.style.setProperty('z-index', '3', 'important'); }
}
function fit(){
  if (!on()) return;
  var todo = [], roots = [];
  Array.prototype.forEach.call(D.querySelectorAll(FITSEL), function(root){   /* 1. read */
    if (!root.offsetParent && getComputedStyle(root).position !== 'fixed') return;
    var all = root.getElementsByTagName('*'), n = 0;
    for (var i = 0; i < all.length && i < 6000; i++) { var el = all[i]; if (FITD.has(el)) continue; var w = fitRead(el); n++;
      if (w === false) continue; if (!(w && w.later)) FITD.add(el); if (w !== true) todo.push([el, w]); }   /* each element once (a redrawn one is a new element) */
    if (n) roots.push(root);
  });
  for (var k = 0; k < todo.length; k++) fitWrite(todo[k][0], todo[k][1]);   /* 2. write */
  roots.forEach(function(root){ if (root.id === 'gc-addco-overlay') { fitCo(root); FITW.set(root, 1); } S.fits = (S.fits || 0) + 1; });
}

/* ═════ FIELDSIMPLE2 (phase B, owner 12/5): real phone screens — ☑ To-dos · 💬 Job messages · 🔁 Change order — and the admin's
   phone (☰ More in groups, 🚗 Drive mode, ☑ To-dos / 🧲 Leads lists, ‹ Back at the thumb). Every screen reads and saves through the
   CRM's own paths (patch TD2's To-do, the job messages' own add, gcAddCO's own save); nothing new reaches the cloud on a timer. ═════ */
function adminPh(){ return !off() && phone() && realAdmin() && !on() && !!D.getElementById('gc-fh-tabs'); }
function C2(){ return W._crm || {}; }
var B2 = { css: false, msgT: 0, coSaved: 0, tdDone: 0, tdAdds: 0, msgSent: 0, grouped: 0, drive: 0, tback: 0 };
function css2(){
  if (B2.css && D.getElementById('gc-fs2-css')) return; B2.css = true;
  var st = D.createElement('style'); st.id = 'gc-fs2-css';
  st.textContent = [
    /* the camera's strips (sections · photo tags): one row of equal buttons — no wrap, no sideways scroll */
    'html.gc-fs-ph .gcu-sx{display:grid!important;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:4px!important;overflow:hidden!important;flex-wrap:nowrap!important}',
    'html.gc-fs-ph .gcu-sx>button{min-width:0!important;min-height:44px;padding:0 4px!important;font-size:13px!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;justify-content:center}',
    /* ☑ To-dos */
    '.gc-fs-sheet .tdadd{display:flex;gap:8px;margin:0 0 10px}.gc-fs-sheet .tdadd input{flex:1}.gc-fs-sheet .tdadd button{flex:0 0 auto;min-width:88px;min-height:48px;border-radius:12px;border:1px solid #15803d;background:#15803d;color:#fff;font:800 16px Inter,Arial,sans-serif}',
    '.gc-fs-sheet .chips{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;margin:0 0 10px}.gc-fs-sheet .chips button{min-height:44px;border-radius:999px;border:1px solid #d1d5db;background:#fff;color:#111827;font:700 14px Inter,Arial,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}.gc-fs-sheet .chips button[aria-pressed=true]{background:#111827;border-color:#111827;color:#fff}',
    '.gc-fs-sheet .td{display:flex;align-items:stretch;gap:8px;margin:0 0 8px;border:1px solid #e5e7eb;border-radius:14px;background:#fff}.gc-fs-sheet .td.done{opacity:.55}.gc-fs-sheet .td.done .tx b{text-decoration:line-through}',
    '.gc-fs-sheet .td .ck{flex:0 0 56px;min-height:60px;border:0;border-right:1px solid #e5e7eb;border-radius:14px 0 0 14px;background:#f9fafb;font-size:24px;color:#15803d;cursor:pointer}',
    '.gc-fs-sheet .td .tx{flex:1;min-width:0;min-height:60px;border:0;background:none;text-align:left;padding:8px 10px 8px 2px;font:700 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer;overflow-wrap:anywhere}.gc-fs-sheet .td .tx small{display:block;font-weight:500;font-size:13px;color:#4b5563;margin-top:2px}',
    '.gc-fs-sheet .td .due{display:inline-block;font-size:12px;font-weight:800;border-radius:999px;padding:1px 8px;margin-right:4px;background:#f3f4f6;color:#374151}.gc-fs-sheet .td .due.over{background:#fee2e2;color:#991b1b}.gc-fs-sheet .td .due.today{background:#fef3c7;color:#92400e}',
    '.gc-fs-sheet .empty{padding:28px 10px;text-align:center;color:#4b5563;font-size:15px}',
    /* 💬 Job messages */
    '.gc-fs-sheet .msgs{display:flex;flex-direction:column;gap:8px}.gc-fs-sheet .bub{max-width:86%;padding:8px 12px;border-radius:16px;background:#f3f4f6;color:#111827;font-size:15px;line-height:1.35;overflow-wrap:anywhere;white-space:pre-wrap}',
    '.gc-fs-sheet .bub.me{align-self:flex-end;background:#dcfce7}.gc-fs-sheet .bub small{display:block;font-size:12px;color:#4b5563;margin-bottom:2px;white-space:normal}',
    '.gc-fs-sheet .ft.msg{flex-direction:column;gap:6px}.gc-fs-sheet .ft.msg .tags{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.gc-fs-sheet .ft.msg .tags::-webkit-scrollbar{display:none}',
    '.gc-fs-sheet .ft.msg .tags button{flex:0 0 auto;min-height:44px;min-width:44px;padding:0 12px;border-radius:999px;font:700 14px Inter,Arial,sans-serif;background:#fff;border:1px solid #d1d5db;color:#111827}',
    '.gc-fs-sheet .ft.msg .cmp{display:flex;gap:8px;align-items:flex-end}.gc-fs-sheet .ft.msg textarea{flex:1;min-height:52px;max-height:30vh;font-size:16px}.gc-fs-sheet .ft.msg .cmp button{flex:0 0 auto;min-width:92px;min-height:52px}',
    '.gc-fs-sheet .ft.msg .row2{display:flex;gap:8px}.gc-fs-sheet .ft.msg .row2 button{flex:1;min-height:48px}',
    /* 🔁 Change order */
    '.gc-fs-sheet .seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px}.gc-fs-sheet .seg button{min-height:48px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 15px Inter,Arial,sans-serif}.gc-fs-sheet .seg button[aria-pressed=true]{background:#111827;border-color:#111827;color:#fff}',
    '@media (max-width:600px){.gc-fs-sheet .seg[data-fs-coseg=reason]{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}}',   /* patch COSEG */
    '.gc-fs-sheet .amt{font-size:22px!important;font-weight:800}.gc-fs-sheet .sig{border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:4px 10px 10px;margin-top:10px}',
    /* 🧲 Leads */
    '.gc-fs-sheet .ld{border:1px solid #e5e7eb;border-radius:14px;padding:8px 10px;margin:0 0 8px;background:#fff}.gc-fs-sheet .ld b{display:block;font-size:16px;overflow-wrap:anywhere}.gc-fs-sheet .ld small{display:block;color:#4b5563;font-size:13px;margin:2px 0 6px;overflow-wrap:anywhere}',
    '.gc-fs-sheet .ld .b{display:grid;grid-template-columns:1fr 1fr;gap:6px}.gc-fs-sheet .ld .b a,.gc-fs-sheet .ld .b button{display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 15px Inter,Arial,sans-serif;text-decoration:none}',
    '.gc-fs-sheet .ld .b .pri{background:#15803d;border-color:#15803d;color:#fff}.gc-fs-sheet .ld .b .dis{opacity:.45;pointer-events:none}',
    /* the admin's phone: 🚗 Drive mode · ☑ To-dos / 🧲 Leads */
    '.gc-fs-drive{margin:0 0 12px;font-family:Inter,-apple-system,Arial,sans-serif}.gc-fs-drive .h{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#374151;margin:2px 2px 6px}',
    '.gc-fs-drive .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}.gc-fs-drive .g>*{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;min-height:72px;padding:8px 12px;border-radius:16px;border:1px solid #d1d5db;background:#fff;color:#111827;text-decoration:none;font:800 17px Inter,Arial,sans-serif;text-align:left;cursor:pointer;box-sizing:border-box;min-width:0}',
    '.gc-fs-drive .g>* small{display:block;font:500 13px Inter,Arial,sans-serif;color:#4b5563;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gc-fs-drive .g>.go{background:#15803d;border-color:#15803d;color:#fff}.gc-fs-drive .g>.go small{color:#dcfce7}.gc-fs-drive .g>.dis{opacity:.5}',
    '.gc-fs-drive .g2{margin-top:8px}',
    /* ☰ More in groups */
    '.gc-fh-sheet[data-fs-grouped] .gc-fs-grp{margin:4px 0 10px}.gc-fh-sheet[data-fs-grouped] .gc-fs-grp>.gc-fs-gh{font:800 12px Inter,Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#374151;margin:12px 4px 6px}',
    '.gc-fh-sheet[data-fs-grouped] .gc-fs-grp{display:flex;flex-direction:column;gap:6px}.gc-fh-sheet[data-fs-grouped] .gc-fs-grp>button{min-height:56px;width:100%;box-sizing:border-box;text-align:left;margin:0}',
    '.gc-fh-sheet[data-fs-grouped] .pick{padding-bottom:96px}',
    /* ‹ Back at the thumb */
    '#gc-fs-tback{position:fixed;left:12px;bottom:calc(var(--gc-fs-bar,72px) + 12px);z-index:2147483300;min-height:52px;min-width:104px;padding:0 18px;border-radius:999px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 17px Inter,-apple-system,Arial,sans-serif;box-shadow:0 6px 18px rgba(17,24,39,.18);cursor:pointer;display:none}',
    '#gc-fs-tback.on{display:block}',
    /* TBACKPAD */ '.gc-ra-sheet.gc-fs-tbpad .bd,html.gc-pu-app .gc-ra-sheet.gc-pu-sheet.gc-fs-tbpad .bd,.gc-fh-sheet.gc-fs-tbpad>.in{padding-bottom:calc(var(--gc-fs-bar,72px) + 76px + env(safe-area-inset-bottom,0px))!important;scroll-padding-bottom:calc(var(--gc-fs-bar,72px) + 76px)}',
    'html.gc-fs-cohide #gc-addco-overlay{display:none!important}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function dayOf(v){ return s(v).slice(0, 10); }
function hereDay(v){ v = s(v); if (!/T.*(Z|[+-]\d\d:?\d\d)$/.test(v)) return v.slice(0, 10); var d = new Date(v); return isNaN(d) ? v.slice(0, 10) : d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }   /* patch PHONEDAY: the day where the person is */
function niceDue(d){ d = dayOf(d); if (!d) return ''; var t = ymdLocal(); if (d < t) return 'over'; if (d === t) return 'today'; return 'later'; }
function shortDay(d){ try { return new Date(dayOf(d) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); } catch (e) { return dayOf(d); } }

/* ── ☑ To-dos: one big row each — ☐ tap = done (tap again = not done), the words = open its job / the full list ── */
var TDV = { f: 'now' };
function tdState(){ var T = W._gcTD2; if (!T || typeof T.state !== 'function') return null; try { return T.state(); } catch (e) { warn(e); return null; } }
/* APPRLAG: the To-Do number from its cached state — tdState() rebuilds the whole To-Do (200-750 ms on a phone) and the Drive-mode box
   is drawn again on every change on the page (My Approvals open over it: several times a second) */
function covered(){ try { var L = D.querySelectorAll('body > .gc-pu-page'); for (var i = 0; i < L.length; i++) { if (L[i].style.display !== 'none' && W.getComputedStyle(L[i]).display !== 'none') return true; } } catch (e) {} return false; }   /* the style only: no layout is forced */
function tdCounts(){ var T = W._gcTD2; if (!T) return null; if (typeof T.counts !== 'function') { var st = tdState(); return st && st.counts; } try { return T.counts(); } catch (e) { warn(e); return null; } }
function tdList(st){
  var L = arr(st && st.items), done = {};
  arr(st && st.doneToday).forEach(function(x){ if (x && x.key) done[x.key] = 1; });
  L = L.filter(function(x){ return x && x.key && s(x.title); });
  var rank = function(x){ var d = niceDue(x.due); return d === 'over' ? 0 : d === 'today' ? 1 : x.mine ? 2 : x.prio === 'high' ? 3 : d === 'later' ? 4 : 5; };
  L.sort(function(a, b){ return rank(a) - rank(b) || s(a.due).localeCompare(s(b.due)) || s(a.title).localeCompare(s(b.title)); });
  if (TDV.f === 'now') L = L.filter(function(x){ var d = niceDue(x.due); return d === 'over' || d === 'today' || x.mine; });
  else if (TDV.f === 'mine') L = L.filter(function(x){ return x.mine; });
  return L;
}
function tdRow(x){
  var d = niceDue(x.due), p = x.pid ? proj(x.pid) : null, bits = [];
  if (s(x.sub)) bits.push(esc(x.sub));
  if (p) bits.push('🏠 ' + esc(p.name || p.client || p.id));
  return '<div class="td' + (x.__done ? ' done' : '') + '" data-fs-td="' + esc(x.key) + '"><button type="button" class="ck" data-fs-tdck aria-label="' + (x.__done ? 'Not done' : 'Done') + '">' + (x.__done ? '✓' : '☐') + '</button>' +
    '<button type="button" class="tx" data-fs-tdgo>' + (d === 'over' || d === 'today' ? '<span class="due ' + d + '">' + (d === 'over' ? 'Overdue' : 'Today') + '</span>' : (d ? '<span class="due">' + esc(shortDay(x.due)) + '</span>' : '')) +
    '<b>' + esc(x.title) + '</b>' + (bits.length ? '<small>' + bits.join(' · ') + '</small>' : '') + '</button></div>';
}
var TDDONE = {};
function todoPaint(o){
  var st = tdState(), box = o.querySelector('[data-fs-tdl]'); if (!box) return;
  if (!st) { box.innerHTML = '<div class="empty">⏳ The to-do list is loading…</div>'; return; }
  var L = tdList(st), extra = Object.keys(TDDONE).map(function(k){ var x = Object.assign({}, TDDONE[k]); x.__done = true; return x; }).filter(function(x){ return !L.some(function(y){ return y.key === x.key; }); });
  L = L.map(function(x){ if (TDDONE[x.key]) x.__done = true; return x; }).concat(extra);
  var c = st.counts || {};
  Array.prototype.forEach.call(o.querySelectorAll('[data-fs-tdf]'), function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-fs-tdf') === TDV.f)); });
  var n = o.querySelector('[data-fs-tdn]'); if (n) n.textContent = (c.over ? c.over + ' overdue · ' : '') + (c.today ? c.today + ' due today · ' : '') + arr(st.items).length + ' open';
  box.innerHTML = L.length ? L.map(tdRow).join('') : '<div class="empty">' + (TDV.f === 'now' ? '🎉 Nothing due now. Tap <b>All</b> to see the rest.' : '🎉 Nothing here.') + '</div>';
}
function todoSheet(){
  css2(); TDDONE = {};
  var o = sheet('☑ To-dos',
    '<div class="tdadd"><input data-fs-tdin placeholder="Add a to-do — e.g. call the tile sub tomorrow" enterkeyhint="done"><button type="button" data-fs-tdadd>＋ Add</button></div>' +
    '<div class="chips"><button type="button" data-fs-tdf="now">Due now</button><button type="button" data-fs-tdf="mine">Mine</button><button type="button" data-fs-tdf="all">All</button></div>' +
    '<div class="m" data-fs-tdn></div><div class="st" data-fs-st></div><div data-fs-tdl></div>',
    '<button type="button" data-fs-tdfull>📋 Full list</button>', 'gc-fs-sh');
  o.setAttribute('data-fs-todo', '1');
  todoPaint(o);
  o.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var f = t.closest('[data-fs-tdf]'); if (f) { TDV.f = f.getAttribute('data-fs-tdf'); todoPaint(o); return; }
    if (t.closest('[data-fs-tdadd]')) { tdAdd(o); return; }
    if (t.closest('[data-fs-tdfull]')) { o.remove(); try { if (W._gcTD2 && W._gcTD2.openField) W._gcTD2.openField(); } catch (x) { warn(x); } return; }
    var row = t.closest('[data-fs-td]'); if (!row) return;
    var key = row.getAttribute('data-fs-td'), T = W._gcTD2;
    if (t.closest('[data-fs-tdck]')) {
      var was = !!TDDONE[key], it = tdList(tdState()).filter(function(x){ return x.key === key; })[0] || TDDONE[key];
      try { T.complete(key, !was); } catch (x) { warn(x); }
      if (was) delete TDDONE[key]; else if (it) { TDDONE[key] = it; B2.tdDone++; }
      todoPaint(o); return;
    }
    if (t.closest('[data-fs-tdgo]')) {
      var x2 = tdList(tdState()).filter(function(x){ return x.key === key; })[0] || TDDONE[key];
      if (x2 && x2.pid && proj(x2.pid) && typeof W._gcJobDashboard === 'function') { o.remove(); W._gcJobDashboard(x2.pid); return; }
      o.remove(); try { if (T && T.openField) T.openField(); } catch (x) { warn(x); }
    }
  });
  var inp = o.querySelector('[data-fs-tdin]'); if (inp) inp.addEventListener('keydown', function(e){ if (e.key === 'Enter') { e.preventDefault(); tdAdd(o); } });
  return o;
}
function tdAdd(o){
  var inp = o.querySelector('[data-fs-tdin]'), v = s(inp && inp.value); if (!v) { if (inp) inp.focus(); return; }
  var T = W._gcTD2, r = null; try { r = T && T.add ? T.add(v) : null; } catch (e) { warn(e); }
  if (r) { inp.value = ''; B2.tdAdds++; stat(o, '✅ Added: ' + esc(s(r.label || v).slice(0, 80)), 'ok'); TDV.f = 'all'; later(function(){ todoPaint(o); }, 50); }
  else stat(o, 'Could not add that one — try the 📋 Full list.', 'warn');
}

/* ── 💬 Job messages: the conversation as bubbles, the box and 📤 Send at the thumb, @ the team in one tap ── */
var MSGW = null, MSGFULL = false;
function jmAll(){ try { var a = JSON.parse(W.localStorage.getItem('gc_job_messages') || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function jmOf(pid){ return jmAll().filter(function(m){ return m && m.pid === pid; }).sort(function(a, b){ return s(a.at).localeCompare(s(b.at)); }); }
function jmMe(){ var u = {}; try { if (typeof W._gcMeUser === 'function') u = W._gcMeUser() || {}; } catch (e) {} if (!(u.name || u.email)) { try { u = (W.meUser && W.meUser()) || {}; } catch (e) {} } return u; }
function jmSeen(pid){ try { var o = JSON.parse(W.localStorage.getItem('gc_job_msg_seen') || '{}'); o[pid] = new Date().toISOString(); W.localStorage.setItem('gc_job_msg_seen', JSON.stringify(o)); try { if (W._gcApprShared) W._gcApprShared.seen(o); } catch (x) {} } catch (e) {} try { if (W._gcJM && W._gcJM.opened) W._gcJM.opened(pid); } catch (e) {} try { if (W._gcRefreshAlerts) W._gcRefreshAlerts(); } catch (e) {} }
function jmWhen(at){ try { var d = new Date(at); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return s(at); } }
function msgPaint(o, pid){
  var box = o.querySelector('[data-fs-msgs]'); if (!box) return;
  var me = jmMe(), mid = s(me.id || me.email || me.name), L = jmOf(pid);
  o.__n = L.length;
  box.innerHTML = L.length ? L.map(function(m){ var mine = s(m.authorId) === mid; return '<div class="bub' + (mine ? ' me' : '') + '"><small>' + esc(mine ? 'You' : (W._gcMsgWho ? W._gcMsgWho(m) : (m.authorName || 'Message'))) + ' · ' + esc(jmWhen(m.at)) + '</small>' + esc(m.text) + '</div>'; }).join('') :
    '<div class="empty">No messages on this job yet. Write the first one below — the team sees it on the job.</div>';
  var bd = o.querySelector('.bd'); if (bd) later(function(){ bd.scrollTop = bd.scrollHeight; }, 0);
}
function msgSheet(pid){
  css2(); var p = proj(pid) || { id: pid };
  var team = arr(C2().users).filter(function(u){ return u.active !== false && s(u.name) && !/^(grayco )?office$/i.test(s(u.name)); }).slice(0, 30);
  var o = sheet('💬 ' + s(p.name || p.client || 'Job messages'), '<div class="m">The team on this job sees these messages. Type @ and a name, or tap a name, to tell someone.</div><div class="msgs" data-fs-msgs></div><div class="st" data-fs-st></div>', '', 'gc-fs-sh');
  o.setAttribute('data-fs-msg', pid);
  var ft = o.querySelector('.ft'); ft.className = 'ft msg';
  ft.innerHTML = (team.length ? '<div class="tags">' + team.map(function(u){ return '<button type="button" data-fs-tag="' + esc(u.name) + '">@' + esc(s(u.name).split(' ')[0]) + '</button>'; }).join('') + '</div>' : '') +
    '<div class="cmp"><textarea data-fs-msgin rows="2" placeholder="Message the team about this job…"></textarea><button type="button" class="pri" data-fs-msgsend>📤 Send</button></div>' +
    '<div class="row2"><button type="button" data-fs-x>‹ Back</button><button type="button" data-fs-msgfull>📱 Text the customer…</button></div>';
  msgPaint(o, pid); jmSeen(pid);
  o.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var tg = t.closest('[data-fs-tag]'), inp = o.querySelector('[data-fs-msgin]');
    if (tg && inp) { var nm = '@' + tg.getAttribute('data-fs-tag') + ' '; if (inp.value.indexOf(nm.trim()) < 0) inp.value = (inp.value && !/\s$/.test(inp.value) ? inp.value + ' ' : inp.value) + nm; inp.focus(); return; }
    if (t.closest('[data-fs-msgsend]')) { msgSend(o, pid); return; }
    if (t.closest('[data-fs-msgfull]')) { o.remove(); MSGFULL = true; try { W._gcOpenJobMessages(pid); } catch (x) { warn(x); } finally { MSGFULL = false; } }
  });
  /* new messages the CRM's own pull brought in (it reads the cloud every 45 s): looked at here, on this phone only, while open */
  if (B2.msgT) clearInterval(B2.msgT);
  B2.msgT = (W.__GC_NATIVE_SETINTERVAL__ || W.setInterval).call(W, function(){ if (!o.isConnected) { clearInterval(B2.msgT); B2.msgT = 0; return; } if (jmOf(pid).length !== o.__n) { msgPaint(o, pid); jmSeen(pid); } }, 4000);
  return o;
}
function msgSend(o, pid){
  var inp = o.querySelector('[data-fs-msgin]'), v = s(inp && inp.value); if (!v) { if (inp) inp.focus(); return; }
  if (typeof W._gcJobMsgAdd !== 'function') { stat(o, 'Messages are not ready on this phone yet — try again in a moment.', 'warn'); return; }
  var tags = []; try { if (W._gcJM && W._gcJM.tagsFor) tags = W._gcJM.tagsFor(v) || []; } catch (e) {}
  var nm = null; try { nm = W._gcJobMsgAdd(pid, v, tags); } catch (e) { warn(e); }
  if (!nm) { stat(o, 'Not sent — try again.', 'warn'); return; }
  try { if (W._gcJM && W._gcJM.sent) W._gcJM.sent(nm, o); } catch (e) {}
  inp.value = ''; B2.msgSent++; msgPaint(o, pid); jmSeen(pid);
}
/* a job whose thread has a post from a sub (a bid-site question, a plan request, a sub-portal message — patch SUBFLOW's what()) opens
   the full thread: its ↩ Reply to the sub (the bid site and the sub portal) lives there, not in the phone thread */
function subPosts(pid){ try { return jmOf(pid).some(function(m){ return !!(m && ((m.sf && typeof m.sf === 'object') || s(m.planReqId) || (s(m.channel) === 'subportal' && s(m.dir) === 'in' && s(m.subId)))); }); } catch (e) { return false; } }
function wrapMsgs(){
  var f = W._gcOpenJobMessages; if (typeof f !== 'function' || f === MSGW) return;
  var w = function(pid){ if (!MSGFULL && !(W._gcMsgOne && W._gcMsgOne.on()) && W._gcOpenJobMessages === w && on() && pid && proj(pid) && !subPosts(s(pid))) { try { return msgSheet(s(pid)); } catch (e) { warn(e); } } return f.apply(this, arguments); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  MSGW = w; W._gcOpenJobMessages = w;
}

/* ── 🔁 Change order: one column, big boxes, 💾 Save at the thumb — saved by the CRM's own change-order save (gcAddCO) ── */
var COR = ['Owner request', 'Unforeseen', 'Code / inspection', 'Design change'];
/* patch COSEND: one button, camera or library (the phone asks) */
function coPick(t){ return '<div style="margin:10px 0 0"><label style="display:flex;align-items:center;justify-content:center;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-weight:700;font-size:16px;margin:0;cursor:pointer">📷 ' + t + '<input type="file" accept="image/*" multiple data-fs-coph style="position:absolute;width:1px;height:1px;opacity:0"></label></div>'; }
function coStore(o, files, pid){
  return Promise.all(Array.prototype.slice.call(files || []).map(function(f){ return W._gcStoreFile(f, { kind: 'photo', pid: pid, name: f.name }).then(function(m){ if (!m || !m.ref) throw new Error('no file'); return { ref: m.ref, name: m.name, src: 'upload', at: new Date().toISOString(), by: who(), _u: URL.createObjectURL(f) }; }); }));
}
function who(){ var u = jmMe(); if (s(u.name)) return s(u.name); try { return s(C2().user && C2().user.name) || 'GrayCo'; } catch (e) { return 'GrayCo'; } }
function coThumbs(o){   /* patch APMCO: also the photos that are saved already */
  var b = o.querySelector('[data-fs-cophl]'); if (!b) return; b.innerHTML = o.__ph.map(function(x, i){ return '<img alt="Photo" data-cph="' + i + '" src="' + esc(s(x._u || x.thumb || x.url)) + '" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #d1d5db;background:#EEF0F6">'; }).join('');
  o.__ph.forEach(function(x, i){ if (!(x._u || x.thumb || x.url) && x.ref && W._gcFileUrl) Promise.resolve(W._gcFileUrl(x.ref)).then(function(u){ var m = b.querySelector('[data-cph="' + i + '"]'); if (m && u) m.src = u; }, function(){}); });
}
function noUrl(l){ return arr(l).map(function(x){ var y = Object.assign({}, x); delete y._u; return y; }); }
/* patch APMCO: who sees no money (by role) writes no amount: his change order waits for the PM's price */
function coNoMoney(){ return INSV().length < INS.length; }
function coUnpriced(c){ return !!c && c.needPrice === true && !(+c.amt); }   /* patch APMCO2: on no signing list */
W._gcCoNoPrice = coUnpriced;
function coStorePut(fn){
  return Promise.resolve(W.idbGet ? W.idbGet('cos') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    var next = fn(arr(v)); return Promise.resolve(W.idbSet ? W.idbSet('cos', next) : null).then(function(){
      if (W._gcSetCOs) W._gcSetCOs(function(l){ return fn(arr(l)); });
      try { if (W._gcManualNow) W._gcManualNow('change order'); } catch (e) {} try { if (W._gcLivePush) W._gcLivePush('cos'); else if (W._supaUpsert) W._supaUpsert('cos', next); } catch (e) { warn(e); }
    }); });
}
function coAskPut(p, f){
  var me = who(), at = new Date().toISOString(), pm = s(p.pm), to = pm && pm.toLowerCase() !== me.toLowerCase() ? pm : '';
  var r = { id: 'CO' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase(), pid: s(p.id), po: s(p.po || p.autoPO), client: s(p.client), pm: pm, projName: s(p.name), date: s(f.date) || ymdLocal(), amt: '',
    desc: s(f.desc), reason: s(f.reason), notes: s(f.notes), status: 'draft', needPrice: true, proofReason: s(f.reason), proofPhotos: arr(f.photos), by: me, askedBy: me, askedAt: at, created: ymdLocal(), createdAt: at, updatedAt: at };
  if (r.proofReason && r.proofPhotos.length) { r.proofBy = me; r.proofAt = at; }
  if (f.portalRequestId) r.portalRequestId = s(f.portalRequestId);   /* patch APMCO2 */
  return coStorePut(function(l){ return l.some(function(c){ return c && c.id === r.id; }) ? l : l.concat([r]); }).then(function(){
    var t = { id: 'COPRICE_' + r.id, kind: 'co_price', coId: r.id, pid: r.pid, prio: 'high', label: 'Price needed: change order "' + r.desc.slice(0, 80) + '" — ' + (r.projName || r.client), note: (r.reason ? 'Why: ' + r.reason.slice(0, 200) + ' · ' : '') + 'from ' + me, assignees: to ? [to] : [], addedBy: me, addedAt: at, updatedAt: at, done: false };
    if (W._gcTD2 && W._gcTD2.addRec) W._gcTD2.addRec(t);
    B2.coAsked = (B2.coAsked || 0) + 1; return { co: r, to: to };
  });
}
/* the computer's "Add Change Order": true = he got this form instead */
W._gcCoAsk = function(pid, pre){ if (!coNoMoney()) return false; var p = proj(s(pid)); if (!p) return false; coSheet(p, null, pre); return true; };   /* pre (patch APMCO2): what a customer's request says already */
W._gcCoAsk.on = coNoMoney; W._gcCoAsk.put = coAskPut;
function coTodoDone(id){ try { if (W._gcTD2) W._gcTD2.complete('st:gc_office_tasks:COPRICE_' + id, true); } catch (e) { warn(e); } }
W._gcCoPrice = function(id, cb){
  if (coNoMoney()) return null;
  var c = arr(C2().changeOrders).concat(arr(C2().cos)).filter(function(x){ return x && s(x.id) === s(id) && x.deleted !== true; })[0], p = c && proj(s(c.pid));
  if (!p) { toast('This change order is not on this device yet. Open the job again.'); return null; }
  if (!coUnpriced(c)) { coTodoDone(s(c.id)); toast('This change order has its price.'); if (cb) cb(); return null; }
  var o = coSheet(p, c); o.__cb = cb; return o;
};
function coSheet(p, ed, pre){
  css2(); var pid = s(p.id), ask = !ed && coNoMoney();
  var o = sheet('🔁 Change order — ' + s(p.name || p.client || ''),
    '<div class="m">' + esc([p.po || p.autoPO, p.client].filter(Boolean).join(' · ')) + '</div>' + (ed ? '<div class="m">Written by ' + esc(s(ed.askedBy || ed.by)) + '. Put in the price.</div>' : '') +   /* patch APMCO */
    (ask ? '' : '<label>Amount ($) — use − for a credit</label><input class="amt" data-fs-co="amt" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off">') +
    '<label>What changed</label><textarea data-fs-co="desc" rows="3" placeholder="Describe the change in scope…"></textarea>' +
    '<label>Why</label><div class="seg" data-fs-coseg="reason">' + COR.map(function(r){ return '<button type="button" data-v="' + esc(r) + '" aria-pressed="false">' + esc(r.split(' /')[0]) + '</button>'; }).join('') + '</div>' +
    '<input data-fs-co="reason" placeholder="Or type the reason" style="margin-top:6px">' +
    '<label>Photo</label><div data-fs-cophl style="display:flex;gap:8px;flex-wrap:wrap"></div><div data-fs-cophbox>' + coPick('Add a photo') +   /* patch COSEND */
    '<div class="m" style="margin-top:4px">' + (ask ? 'The PM puts in the price and sends it to the customer.' : 'The customer gets it to sign once it has a photo. You can also save now and add one later.') + '</div></div>' +
    (ask || ed ? '' : '<label>Status</label><div class="seg" data-fs-coseg="status"><button type="button" data-v="pending" aria-pressed="true">Pending</button><button type="button" data-v="approved" aria-pressed="false">Approved</button><button type="button" data-v="denied" aria-pressed="false">Denied</button></div>') +
    '<label>Date</label><input data-fs-co="date" type="date" value="' + ymdLocal() + '">' +
    (ask ? '' : '<div class="sig" data-fs-cosig hidden><div class="k">Over $2,500 — two signatures</div><label>PM signature (type your full name)</label><input data-fs-co="sigpm" autocomplete="off"><label>Customer signature (type their full name)</label><input data-fs-co="sigcust" autocomplete="off"></div>') +
    '<label>Notes (optional)</label><textarea data-fs-co="notes" rows="2"></textarea>' +
    '<div class="st" data-fs-st></div>',
    '<button type="button" class="pri" data-fs-cosave>' + (ask ? '📤 Send to the PM' : '💾 Save') + '</button>', 'gc-fs-sh');
  o.setAttribute('data-fs-co-pid', pid); o.__ph = []; o.__up = Promise.resolve();
  if (pre) { o.__pre = pre; ['desc', 'notes', 'reason'].forEach(function(k){ var e = o.querySelector('[data-fs-co="' + k + '"]'); if (e && s(pre[k])) e.value = s(pre[k]); }); }   /* patch APMCO2 */
  if (ed) {   /* patch APMCO: what he wrote, to price */
    o.__ed = ed; ['desc', 'notes', 'reason', 'date'].forEach(function(k){ var e = o.querySelector('[data-fs-co="' + k + '"]'); if (e && s(ed[k])) e.value = s(ed[k]); });
    o.__ph = arr(ed.proofPhotos).slice(); coThumbs(o);
  }
  o.addEventListener('change', function(e){   /* patch COSEND */
    var i = e.target; if (!i.matches || !i.matches('[data-fs-coph]') || !i.files || !i.files.length) return; var fs = Array.prototype.slice.call(i.files), late = !!o.__co; i.value = '';
    if (late) stat(o, 'Saving the photo…', '');
    var up = coStore(o, fs, pid).then(function(l){
      if (late) return W._gcCoProof.add(o.__co.id, noUrl(l)).then(function(r){ coSaid(o, r === 'ok'); });
      o.__ph = o.__ph.concat(l); coThumbs(o);
    }).catch(function(x){ warn(x); if (late) coSaid(o, false); toast('The photo did not save. Try again.'); });
    if (!late) o.__up = o.__up.then(function(){ return up; });
  });
  var V = function(k){ var e = o.querySelector('[data-fs-co="' + k + '"]'); return e ? s(e.value) : ''; };
  var num = function(){ var v = V('amt').replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1').replace(/^−/, '-'); return parseFloat(v) || 0; };
  var sigPaint = function(){ var sg = o.querySelector('[data-fs-cosig]'); if (sg) sg.hidden = Math.abs(num()) <= 2500; };
  if (!ask) o.querySelector('[data-fs-co="amt"]').addEventListener('input', sigPaint);
  o.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var sb = t.closest('[data-fs-coseg] button');
    if (sb) { var seg = sb.parentNode; Array.prototype.forEach.call(seg.children, function(b){ b.setAttribute('aria-pressed', String(b === sb)); }); if (seg.getAttribute('data-fs-coseg') === 'reason') { var ri = o.querySelector('[data-fs-co="reason"]'); if (ri) ri.value = sb.getAttribute('data-v'); } return; }
    if (t.closest('[data-fs-cosave]') && !o.__busy) { o.__busy = true; o.__up.then(function(){ return ask || coNoMoney() ? coAskSave(o, p, V) : coSave(o, p, num(), V); }).then(function(){ o.__busy = false; }, function(x){ o.__busy = false; warn(x); }); }   /* patch COSEND: the photo first; two taps save once */
    if (t.closest('[data-fs-cowhy]')) W._gcCoProof.open(o.__co.id, function(){ coSaid(o, true); });
    if (t.closest('[data-fs-codoc]')) coDoc(o.__co);
  });
  return o;
}
/* patch APMCO */
function coSavedForm(o, foot){ var ft = o.querySelector('.ft'); if (ft) ft.innerHTML = '<button type="button" data-fs-x>‹ Back to the job</button>' + (foot || ''); Array.prototype.forEach.call(o.querySelectorAll('.bd input,.bd textarea,.bd .seg button'), function(e){ e.disabled = true; }); }
function coAskSave(o, p, V){
  if (o.__co) return; if (!V('desc')) return stat(o, 'Say what changed.', 'warn'); if (!V('reason')) return stat(o, 'Say why.', 'warn');
  return coAskPut(p, { desc: V('desc'), reason: V('reason'), notes: V('notes'), date: V('date'), photos: noUrl(o.__ph), portalRequestId: o.__pre && s(o.__pre.requestId) }).then(function(r){
    if (o.__pre && o.__pre.done) { try { o.__pre.done(r.co); } catch (e) { warn(e); } }   /* patch APMCO2 */
    o.__co = { id: r.co.id, pid: s(p.id) }; var bx = o.querySelector('[data-fs-cophbox]'); if (bx) bx.hidden = true; coSavedForm(o);
    stat(o, '✅ Sent to ' + (r.to ? esc(r.to) : 'the office') + '. The price goes in there, then the customer gets it to sign.' + (o.__ph.length ? '' : ' There is no photo with it yet: the customer needs one.'), 'ok');
  }, function(e){ warn(e); stat(o, 'Not saved — try again.', 'warn'); });
}
function coPriceSave(o, p, amt, V){
  var id = s(o.__ed.id), at = new Date().toISOString(), ph = noUrl(o.__ph), f = { amt: amt, desc: V('desc'), reason: V('reason'), notes: V('notes'), date: V('date') || s(o.__ed.date), status: 'pending', needPrice: false, pricedBy: who(), pricedAt: at, updatedAt: at, proofReason: V('reason'), proofPhotos: ph,
    sigPM: V('sigpm') ? { name: V('sigpm'), at: at } : null, sigCustomer: V('sigcust') ? { name: V('sigcust'), at: at } : null };
  if (f.proofReason && ph.length) { f.proofBy = who(); f.proofAt = at; }
  var same = function(c){ return c && s(c.id) === id; }, late = function(){ coTodoDone(id); coSavedForm(o); stat(o, 'This change order has its price already. Nothing was changed.', 'warn'); };   /* patch APMCO2: somebody else was first */
  return Promise.resolve(W.idbGet ? W.idbGet('cos') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } }
    if (arr(v).concat(arr(C2().changeOrders), arr(C2().cos)).filter(same).some(function(c){ return !coUnpriced(c); })) return false;
    return coStorePut(function(l){ return l.map(function(c){ return same(c) && coUnpriced(c) ? Object.assign({}, c, f) : c; }); }).then(function(){ return true; });
  }).then(function(put){
    if (!put) return late();
    o.__co = Object.assign({}, o.__ed, f); coSavedForm(o, '<button type="button" class="pri" data-fs-codoc>📄 Make the document</button>');
    coTodoDone(id); var ready = !!(f.proofReason && ph.length); coSaid(o, ready);
    if (ready && W._gcCoProof) Promise.resolve(W._gcCoProof.flag(o.__co)).catch(warn);
    if (o.__cb) o.__cb();
  }, function(e){ warn(e); stat(o, 'Not saved — try again.', 'warn'); });
}
/* patch COSEND: after Save, what happens with it now */
function coSaid(o, ready){
  var c = o.__co, m = '', bx = o.querySelector('[data-fs-cophbox]'); if (bx) bx.hidden = true; try { m = W._gcNoCustMoney && W._gcNoCustMoney() ? '' : ' — ' + esc(money(c.amt)); } catch (e) {}
  if (c.status !== 'pending') return stat(o, '✅ Change order saved' + m + (c.status === 'approved' ? ' (the job\'s contract value now includes it)' : '') + '. Tap 📄 Make the document for the paper to print or send.', 'ok');
  if (ready) return stat(o, '✅ Change order saved' + m + '. It goes to ✅ Approvals, then to the customer to sign.', 'ok');
  stat(o, '<div data-fs-cowait>✅ Saved' + m + '. The customer does not have it yet. ' + (c.reason ? 'Add a photo to send it to the customer.</div>' + coPick('Add a photo') : 'Say why and add a photo to send it to the customer.</div><button type="button" class="pri" data-fs-cowhy style="width:100%;min-height:48px;margin-top:10px">Say why and add a photo</button>'), 'warn');
}
function coSave(o, p, amt, V){
  var desc = V('desc'), status = (o.querySelector('[data-fs-coseg="status"] [aria-pressed="true"]') || {}).getAttribute ? o.querySelector('[data-fs-coseg="status"] [aria-pressed="true"]').getAttribute('data-v') : 'pending';
  if (!amt) return stat(o, 'Enter the amount (use − for a credit).', 'warn');
  if (!desc) return stat(o, 'Say what changed.', 'warn');
  if (Math.abs(amt) > 2500 && (!V('sigpm') || !V('sigcust'))) return stat(o, 'Over $2,500: type both names — yours and the customer\'s.', 'warn');
  if (o.__ed) return coPriceSave(o, p, amt, V);   /* patch APMCO */
  var A = W.gcAddCO; if (!A || typeof A.open !== 'function' || typeof A.save !== 'function') return stat(o, 'Change orders are not ready on this phone yet — reload and try again.', 'warn');
  var ov = D.getElementById('gc-addco-overlay'), oc = W.confirm;
  try {
    D.documentElement.classList.add('gc-fs-cohide');
    A.open(p.id, p.name || '', p.po || p.autoPO || '', p.client || '', p.pm || '');
    ov = D.getElementById('gc-addco-overlay');
    var set = function(id, v){ var e = D.getElementById(id); if (e) e.value = v; };
    set('gc-co-date', V('date') || ymdLocal()); set('gc-co-amt', String(amt)); set('gc-co-desc', desc); set('gc-co-status', status); set('gc-co-reason', V('reason')); set('gc-co-notes', V('notes'));
    if (!D.getElementById('gc-co-notes') && V('notes')) set('gc-co-reason', [V('reason'), V('notes')].filter(Boolean).join(' — '));
    set('gc-co-sigpm', V('sigpm')); set('gc-co-sigcust', V('sigcust'));
    try { if (A.updateThreshold) A.updateThreshold(); } catch (e) {}
    var noBox = function(){ return false; }; noBox.__gcxTomb = true; noBox.__gcRSL = true; W.confirm = noBox;   /* PORTFORM: never wrapped → always put back */   /* the CRM's "make the document now?" box — a button on this screen instead (no pop-ups on the phone) */
    var pf = { proofReason: V('reason'), proofPhotos: noUrl(o.__ph) }; if (pf.proofReason && pf.proofPhotos.length) { pf.proofBy = who(); pf.proofAt = new Date().toISOString(); }
    W._gcCOProof = { pid: p.id, fields: pf };   /* patch COSEND */
    var pr = A.save();
    var fin = function(){
      W._gcCOProof = null;   /* patch COSEND */
      later(function(){ if (W.confirm === noBox) W.confirm = oc; D.documentElement.classList.remove('gc-fs-cohide'); }, 900);
      var err = s((D.getElementById('gc-co-err') || {}).textContent);
      if (err && ov && ov.classList.contains('visible')) { try { A.close(); } catch (x) {} return stat(o, esc(err), 'warn'); }
      B2.coSaved++; o.__co = { id: s(W._gcCOSaved), pid: p.id, projName: p.name || '', po: p.po || p.autoPO || '', client: p.client || '', pm: p.pm || '', date: V('date') || ymdLocal(), amt: amt, desc: desc, reason: V('reason'), notes: V('notes'), status: status };
      var ft = o.querySelector('.ft'); if (ft) ft.innerHTML = '<button type="button" data-fs-x>‹ Back to the job</button><button type="button" class="pri" data-fs-codoc>📄 Make the document</button>';
      Array.prototype.forEach.call(o.querySelectorAll('.bd input,.bd textarea,.bd .seg button'), function(e){ e.disabled = true; });
      var done = !!(pf.proofReason && pf.proofPhotos.length); coSaid(o, done);
      if (done && W._gcCoProof) Promise.resolve(W._gcCoProof.flag(Object.assign({ id: o.__co.id, pid: p.id, desc: desc, amt: amt }, pf))).catch(warn);   /* an insurance job: the claim's list, as the proof window does */
    };
    if (pr && typeof pr.then === 'function') return pr.then(fin, function(e){ if (W.confirm === noBox) W.confirm = oc; D.documentElement.classList.remove('gc-fs-cohide'); warn(e); stat(o, 'Not saved — try again.', 'warn'); }); else fin();
  } catch (e) { if (W.confirm === noBox) W.confirm = oc; D.documentElement.classList.remove('gc-fs-cohide'); warn(e); stat(o, 'Not saved — try again.', 'warn'); }
}
function money(n){ var v = Math.abs(+n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return (n < 0 ? '−$' : '$') + v; }
function coDoc(c){
  if (coUnpriced(c)) { toast('Put in the price first.'); return; }   /* patch APMCO2 */
  if (!c || !W.gcDocLib) { toast('The document maker is not on this phone yet.'); return; }
  W._pendingCO = Object.assign({}, c);
  try { W.gcDocLib.open(c.pid); } catch (e) { warn(e); return; }
  later(function(){ try { W.gcDocLib.tab('client'); } catch (e) {} }, 300);
  later(function(){
    var b = Array.prototype.filter.call(D.querySelectorAll('button'), function(x){ return s(x.textContent) === '✨ Generate Filled' && x.closest && x.closest('.gc-dl-card') && /Change Order/.test(x.closest('.gc-dl-card').textContent); })[0];
    if (b) b.click(); later(function(){ W._pendingCO = null; }, 4000);
  }, 800);
  closeSheet('gc-fs-sh');
}

/* ── 🧲 Leads (the admin's phone): one big row each — 📞 Call · Open › ── */
var LDV = { f: 'open' };
function leadsOf(){
  var L = []; try { L = arr(C2().leads); } catch (e) {}
  L = L.filter(function(l){ return !l.archived && !l.mergedInto && !l.deleted && !/^(won|lost|dead|converted|closed)/i.test(s(l.stage || l.status)) && (typeof W._gcAppLeadOk !== 'function' || W._gcAppLeadOk(l)); });   /* APPLEADS */
  if (LDV.f === 'new') L = L.filter(function(l){ return /new/i.test(s(l.stage || l.status)) || !s(l.pm); });
  return L.sort(function(a, b){ return s(b.createdAt || b.created || b.date).localeCompare(s(a.createdAt || a.created || a.date)); });
}
function ago(v){ var t = Date.parse(v); if (!t) return ''; var h = Math.round((Date.now() - t) / 36e5); return h < 1 ? 'just now' : h < 24 ? h + ' h ago' : Math.round(h / 24) + ' d ago'; }
function leadsPaint(o){
  var L = leadsOf(), box = o.querySelector('[data-fs-ldl]'); if (!box) return;
  Array.prototype.forEach.call(o.querySelectorAll('[data-fs-ldf]'), function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-fs-ldf') === LDV.f)); });
  var n = o.querySelector('[data-fs-ldn]'); if (n) n.textContent = L.length + ' lead' + (L.length === 1 ? '' : 's');
  box.innerHTML = L.length ? L.slice(0, 80).map(function(l){
    var nm = s(l.client || l.name || l.contact || 'A lead'), ph = telOf(l.phone || l.clientPhone), bits = [s(l.stage || l.status), s(l.pm) ? 'PM ' + s(l.pm) : 'no PM yet', ago(l.createdAt || l.created)].filter(Boolean);
    return '<div class="ld" data-fs-ld="' + esc(l.id) + '"><b>' + esc(nm) + '</b><small>' + esc(bits.join(' · ')) + (s(l.address) ? '<br>📍 ' + esc(l.address) : '') + '</small>' +
      '<div class="b">' + (ph ? '<a href="tel:' + ph + '">📞 Call</a>' : '<a class="dis" aria-disabled="true">📞 No phone</a>') + '<button type="button" class="pri" data-fs-ldo>Open ›</button></div></div>';
  }).join('') + (L.length > 80 ? '<div class="m">' + (L.length - 80) + ' more in the full Leads list.</div>' : '') : '<div class="empty">🎉 No open leads here.</div>';
}
function leadsSheet(){
  css2();
  var o = sheet('🧲 Leads', '<div class="chips"><button type="button" data-fs-ldf="open">All open</button><button type="button" data-fs-ldf="new">New / no PM</button></div><div class="m" data-fs-ldn></div><div data-fs-ldl></div>',
    '<button type="button" data-fs-ldfull>📋 Full Leads</button>', 'gc-fs-sh');
  o.setAttribute('data-fs-leads', '1'); leadsPaint(o);
  o.addEventListener('click', function(e){
    var t = e.target; if (!t || !t.closest) return;
    var f = t.closest('[data-fs-ldf]'); if (f) { LDV.f = f.getAttribute('data-fs-ldf'); leadsPaint(o); return; }
    if (t.closest('[data-fs-ldfull]')) { o.remove(); try { W._gcOpenLead && W._gcOpenLead(''); } catch (x) { warn(x); } return; }
    var r = t.closest('[data-fs-ld]'); if (r && t.closest('[data-fs-ldo]')) { o.remove(); try { if (W._gcOpenLead) W._gcOpenLead(r.getAttribute('data-fs-ld')); } catch (x) { warn(x); } }
  });
  return o;
}

/* ── the admin's phone: 🚗 Drive mode (Next stop · Call · Voice note · Approvals) + ☑ To-dos / 🧲 Leads on Home ── */
function tmin(t){ var m = /(\d{1,2})(?::(\d\d))?\s*([ap])?/i.exec(s(t)); if (!m) return 24 * 60; var h = +m[1] % 12, mi = +(m[2] || 0); if (m[3] && /p/i.test(m[3])) h += 12; else if (!m[3] && +m[1] === 12) h = 12; return h * 60 + mi; }
function nextStop(){
  if (W._gcDriveMode && W._gcDriveMode.next) { try { return W._gcDriveMode.next(); } catch (e) { warn(e); return null; } }   /* patch STALEAPP: only my own stops and my plan, never a passed one */
  var t = ymdLocal(), now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
  var L = arr(C2().schedule).filter(function(x){ return dayOf(x.date || x.start) === t && !x.done && !x.deleted && !/cancel/i.test(s(x.status)) && (typeof W._gcAppSchedOk !== 'function' || W._gcAppSchedOk(x)) /* APPLEADS */; })
    .map(function(x){ return { x: x, m: tmin(x.time || x.startTime), p: proj(x.pid) }; }).sort(function(a, b){ return a.m - b.m; });
  var up = L.filter(function(r){ return r.m >= nm - 30; }); return up[0] || null;   /* patch STALEAPP: never the first stop of the day once it passed */
}
function driveHtml(){
  var ns = nextStop(), p = ns && ns.p, ad = s(p && (p.address || p.jobAddress)) || s(ns && ns.x.address), c = p ? custOf(p) : null, tel = p ? telOf(custPhone(p, c)) : '';
  var lab = ns ? [s(ns.x.time || ns.x.startTime), s((p && (p.name || p.client)) || ns.x.title)].filter(Boolean).join(' · ') : 'No more stops today — Plan tomorrow ›';   /* patch STALEAPP */
  var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0, ldn = leadsN();   /* APPRLAG */   /* patch STALEAPP: the counts kept between paints */
  var appr = 0; try { var bdg = D.getElementById('gc-fh-badge'); appr = bdg ? parseInt(bdg.textContent, 10) || 0 : 0; } catch (e) {}
  return '<div class="h">🚗 Drive mode<button type="button" class="gc-drv-x" data-fs-dr="hide" aria-label="Hide Drive mode">✕ Hide</button></div><div class="g">' +   /* patch STALEAPP */
    (ad ? '<a class="go" href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener" data-fs-dr="next">🧭 Next stop<small>' + esc(lab) + '</small></a>' : '<button type="button" class="dis" data-fs-dr="next">🧭 Next stop<small>' + esc(lab) + '</small></button>') +
    (tel ? '<a href="tel:' + tel + '" data-fs-dr="call">📞 Call<small>' + esc(s(p.client) || fmtPhone(tel)) + '</small></a>' : '<button type="button" class="dis" data-fs-dr="call">📞 Call<small>' + (ns ? 'No phone on the job' : 'No stop to call') + '</small></button>') +
    '<button type="button" data-ra-a="speak" data-fs-dr="voice">🎤 Voice note<small>Say it — it goes in the CRM</small></button>' +
    '<button type="button" data-fs-dr="appr">✅ Approvals<small>' + (appr ? appr + ' waiting' : 'Nothing waiting') + '</small></button></div>' +
    (realAdmin() ? (W._gcDriveMode && W._gcDriveMode.routeTile() ? '<div class="g g2">' + W._gcDriveMode.routeTile() + '</div>' : '')   /* patch HOMETILES: the admin's ☑ / 🧲 are tiles below */
      : '<div class="g g2"><button type="button" data-fs-dr="todo">☑ To-dos<small>' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button><button type="button" data-fs-dr="leads">🧲 Leads<small>' + ldn + ' open</small></button>' + (W._gcDriveMode ? W._gcDriveMode.routeTile() : '') + '</div>');
}
/* patch STALEAPP: Drive mode off (the default) — ☑ To-dos and 🧲 Leads stay on the admin Home as two small rows (✅ Approvals is in the bar) */
W._gcFsTodoDue = function(){ var tc = tdCountsM(); return tc ? (tc.over || 0) + (tc.today || 0) : 0; };   /* patch HOMETILES: the ☑ To-dos tile's count */
function offHtml(){ if (realAdmin()) return '';   /* patch HOMETILES (owner 12/14): no big ☑ To-dos / 🧲 Leads cards on the admin Home — ☑ To-dos is a tile, 📥 Leads is a tile */
  var tc = tdCountsM(), tdn = tc ? (tc.over || 0) + (tc.today || 0) : 0; return '<div class="g g2"><button type="button" data-fs-dr="todo">☑ To-dos<small>' + (tdn ? tdn + ' due now' : 'Big list') + '</small></button><button type="button" data-fs-dr="leads">🧲 Leads<small>' + leadsN() + ' open</small></button></div>'; }
/* patch STALEAPP (lag): the open-leads count is worked out again only when the leads list or the filter changed (it was every paint) */
var LDN = { l: null, n: 0, f: '', at: 0 };
function leadsN(){ var L = null; try { L = C2().leads; } catch (e) {} var len = Array.isArray(L) ? L.length : -1; if (LDN.l === L && LDN.len === len && LDN.f === LDV.f && Date.now() - LDN.at < 60000) return LDN.n; LDN.n = leadsOf().length; LDN.l = L; LDN.len = len; LDN.f = LDV.f; LDN.at = Date.now(); return LDN.n; }
/* patch STALEAPP (lag, the biggest Home cost in the profile): the To-Do counts (with the whole approval set) were worked out on every paint — now at most every 10 s, and at once when the approvals change */
var TDC = { at: 0, v: null };
function tdCountsM(){ var t = Date.now(); if (TDC.v && t - TDC.at < 10000 && t >= TDC.at) return TDC.v; TDC.v = tdCounts(); TDC.at = t; return TDC.v; }
W.addEventListener('gc-approvals-changed', function(){ TDC.at = 0; LDN.at = 0; });
function drivePh(){ return phone() && !off() && !!(W._gcDriveMode && W._gcDriveMode.on()); }
function adminHome(){
  var wrap = D.querySelector('#_gcJobPick.gc-fh .fh-wrap'); if (!wrap) return;
  if (wrap.querySelector(':scope > .gc-fs-drive') && covered()) return;   /* APPRLAG: a full-screen page is over the Home — drawn again when it closes */
  var dOn = !W._gcDriveMode || W._gcDriveMode.on(), box = wrap.querySelector(':scope > .gc-fs-drive'), h = dOn ? driveHtml() : (adminPh() ? offHtml() : '');   /* patch STALEAPP */
  if (!h) { if (box) box.remove(); return; }
  if (!box) { box = D.createElement('div'); box.className = 'gc-fs-drive'; box.setAttribute('data-fs-drive', '1'); wrap.insertBefore(box, wrap.firstChild); B2.drive++; }
  else if (box !== wrap.firstElementChild) wrap.insertBefore(box, wrap.firstChild);
  if (box.__h !== h) { box.innerHTML = h; box.__h = h; box.classList.toggle('gc-drv-off', !dOn); }
}
/* ☰ More in groups: People · Money · Tools · Settings — the same buttons (moved, so every tool and its tap stay), nothing removed */
var GRP = [['people', '👥 People', /^(m-team|m-train|oncall|calllead|callscript|mmmsg|gql)$/], ['money', '💵 Money', /^(m-money|m-reports|match|quickest|claims)$/],
  ['tools', '🧰 Tools', /^(search|m-forms|maint|gcrp|gcrp-list|m-help|tools)$/], ['settings', '⚙ Settings', /^(m-pause|m-jl|m-tk|settings|desk)$/]];
function moreGroup(){
  Array.prototype.forEach.call(D.querySelectorAll('.gc-fh-sheet[data-ra-more]:not([data-fs-grouped])'), function(o){
    var pick = o.querySelector('.pick'); if (!pick) return;
    var btns = Array.prototype.filter.call(pick.querySelectorAll('button'), function(b){ return !b.closest('.acts') && !b.hasAttribute('data-x'); });
    if (btns.length < 6) return;
    var box = {}; GRP.forEach(function(g){ var d = D.createElement('div'); d.className = 'gc-fs-grp'; d.setAttribute('data-fs-grp', g[0]); d.innerHTML = '<div class="gc-fs-gh">' + g[1] + '</div>'; box[g[0]] = d; });
    btns.forEach(function(b){
      var k = b.getAttribute('data-pmf-a') || b.getAttribute('data-ra-a') || b.getAttribute('data-m') || (b.getAttribute('data-gc-view') === 'desk' ? 'desk' : '');
      var g = GRP.filter(function(x){ return x[2].test(k); })[0]; (g ? box[g[0]] : box.tools).appendChild(b);
    });
    Array.prototype.forEach.call(pick.querySelectorAll('.gc-fm-k,.gc-pmf-less'), function(e){ if (!e.querySelector('button')) e.remove(); });
    GRP.forEach(function(g){ if (box[g[0]].children.length > 1) pick.appendChild(box[g[0]]); });
    o.setAttribute('data-fs-grouped', '1'); B2.grouped++;
  });
}
/* ‹ Back at the thumb (a phone): the top sheet's own Back, bottom-left above the bar — our own sheets have theirs at the bottom already */
function topSheet(){
  var L = Array.prototype.filter.call(D.querySelectorAll('.gc-fh-sheet,.gc-ra-sheet,.gc-pmf-sheet,.gcji-page,#_gcJobMsgOv,#gcja-job,#gc-df-ov,#gcpe'), function(o){ return o.getClientRects().length && !o.closest('.gc-fs-sheet'); });
  if (!L.length || D.querySelector('.gc-fs-sheet')) return null;
  L.sort(function(a, b){ return (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0); });
  var o = L[0], bk = o.querySelector('.gc-pu-back,[data-x],[data-ji-back],.gcji-back,[aria-label="Back"],[aria-label="Close"]');
  if (!bk) bk = Array.prototype.filter.call(o.querySelectorAll('button'), function(b){ return /^(‹\s*)?(back|close|done)$|^✕$/i.test(s(b.textContent)); })[0] || null;
  return bk && bk.getClientRects().length ? { o: o, b: bk } : null;
}
function thumbBack(){
  var tb = D.getElementById('gc-fs-tback');
  var ts = phone() && !off() && (on() || adminPh()) ? topSheet() : null;
  if (!ts) { if (tb) tb.classList.remove('on'); return; }
  if (!tb) { tb = D.createElement('button'); tb.type = 'button'; tb.id = 'gc-fs-tback'; tb.textContent = '‹ Back'; tb.setAttribute('aria-label', 'Back'); tb.setAttribute('data-gc-keep', '1');
    tb.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); var t2 = topSheet(); if (t2) { B2.tback++; t2.b.click(); } later(thumbBack, 120); }); D.body.appendChild(tb); }
  tb.classList.add('on');
  if (!ts.o.classList.contains('gc-fs-tbpad')) ts.o.classList.add('gc-fs-tbpad');   /* TBACKPAD */
}
function paintB(){
  css2(); wrapMsgs();
  if (adminPh() || drivePh()) { try { adminHome(); } catch (e) { warn(e); } }   /* patch STALEAPP: Drive mode for whoever turned it on */
  if (adminPh()) { try { moreGroup(); } catch (e) { warn(e); } }
  try { if (W._gcDriveMode && phone() && !off()) W._gcDriveMode.paint(); } catch (e) { warn(e); }   /* ☰ More → ⚙ Settings: 🚗 Drive mode on Home */
  try { thumbBack(); } catch (e) { warn(e); }
}
/* the taps: the admin's 🚗 row; ☑ To-dos (Home ➕ More, PM and admin) → the phone list. On the WINDOW, capturing: before the CRM's
   own button handler (patch RA's data-ra-a) */
W.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest || off() || !phone()) return;
  var stop = function(){ e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); };
  var dr = t.closest('.gc-fs-drive [data-fs-dr]');
  if (dr && (adminPh() || drivePh())) {
    var k = dr.getAttribute('data-fs-dr');
    if (k === 'hide' || k === 'route' || (k === 'next' && dr.classList.contains('dis'))) { stop(); if (W._gcDriveMode) W._gcDriveMode.tap(k); return; }   /* patch STALEAPP: ✕ Hide · 🗺 Route · Plan tomorrow › */
    if (k === 'todo') { stop(); todoSheet(); return; }
    if (k === 'leads') { stop(); leadsSheet(); return; }
    if (k === 'appr') { stop(); var ab = D.querySelector('#gc-fh-tabs [data-t="appr"]'); if (ab) ab.click(); return; }
    if (dr.classList.contains('dis')) { stop(); toast(k === 'next' ? 'No more stops on today\'s schedule.' : 'No phone number for that stop.'); return; }
    return;   /* 🧭 / 📞 are links; 🎤 is the CRM's own Speak (data-ra-a="speak") */
  }
  var td = t.closest('#_gcJobPick [data-ra-a="todo"]');
  if (td && (on() || adminPh())) { stop(); todoSheet(); return; }
}, true);

/* ═════ keep it right: one look after the page changes (no timers) ═════ */
var queued = false;
function paint(){
  queued = false; S.paints++;
  try {
    css(); wrapHome(); guardViewAs(); saveRole();
    var pm = on(), html = D.documentElement;
    html.classList.toggle('gc-fs-pm', pm); html.classList.toggle('gc-fs-ph', phone());
    var tb = D.getElementById('gc-fh-tabs'); if (tb && phone()) { var hgt = tb.getBoundingClientRect().height; if (hgt > 20) { var v = Math.round(hgt) + 'px'; if (html.style.getPropertyValue('--gc-fs-bar') !== v) html.style.setProperty('--gc-fs-bar', v); } }
    noViewAs();
    try { paintB(); } catch (e) { warn(e); }   /* FIELDSIMPLE2 */
    if (!pm) return;
    try { homeCards(); } catch (e) { warn(e); }
    try { jobPaint(); } catch (e) { warn(e); }
    try { if (W._gcPmJob && W._gcPmJob.paint) W._gcPmJob.paint(); } catch (e) { warn(e); }   /* patch PMFIELD2: Next up · This job · My jobs what's next */
    try { wrapEst(); var pe = D.getElementById('gc-phest'); if (pe) estNew(pe); } catch (e) { warn(e); }
    try { fit(); } catch (e) { warn(e); }
    var dash = D.getElementById('_gcJobDash'); if (dash) { words(dash); pcOnly(dash); }
    var pick = D.getElementById('_gcJobPick'); if (pick) words(pick);
    Array.prototype.forEach.call(D.querySelectorAll('.gc-ra-sheet,.gcfp-sheet,._gcSheetOv'), function(o){ words(o); pcOnly(o); });
  } catch (e) { warn(e); }
}
var qAt = 0;
function kick(){ if (queued && Date.now() - qAt < 500) return; queued = true; qAt = Date.now(); later(paint, D.readyState === 'loading' ? 250 : 30); }   /* FIELDSIMPLE2: while the page is still being read, every new node would ask — one look per 0.25 s */   /* a plain timer (an animation frame can be held back by the page) — local work only */
/* the browser's own page watcher: the page's watcher governors hold callbacks back while someone is "busy" (typing holds them
   45 s), and the PM's job page must be drawn the moment it opens. The callback only queues one paint (coalesced, 30 ms). */
var MO = (function(){ try { var g = new W.MutationObserver(function(){}), n = g._n || g, K = n.constructor; while (K && Object.getPrototypeOf(K) && Object.getPrototypeOf(K) !== Function.prototype) K = Object.getPrototypeOf(K); try { if (g.disconnect) g.disconnect(); } catch (e) {} return typeof K === 'function' && K.prototype && K.prototype.observe ? K : W.MutationObserver; } catch (e) { return W.MutationObserver; } })();
try { new MO(function(ms){ for (var i = 0; i < ms.length; i++) { var t = ms[i].target; if (t && t.closest && t.closest('.gc-fs-sheet,#gc-fs-print')) continue; kick(); return; } }).observe(D.documentElement, { childList: true, subtree: true }); } catch (e) { warn(e); }
W.addEventListener('resize', kick);
/* a screen that was already on the page and is only shown by a tap (no new nodes): fit it after the tap (local work, nothing reaches the cloud) */
D.addEventListener('click', function(){ if (!on()) return; later(function(){ try { fit(); } catch (e) {} }, 350); later(function(){ try { fit(); } catch (e) {} }, 1200); }, true);
S.mo = MO === W.MutationObserver ? 'page' : 'native';
kick();

W._gcFieldSimple = { on: on, log: logSheet, fit: fit, pmRole: pmRole, noProfit: function(){ return on(); }, home: homeHtml, paint: paint, docs: function(pid){ return filesSheet(pid, 'docs'); }, photos: function(pid){ return filesSheet(pid, 'photos'); }, rules: { blockFor: blockFor, photoIsDoc: photoIsDoc }, edit: function(pid){ var p = proj(pid); return p ? editSheet(p) : null; },
  todos: todoSheet, messages: function(pid){ return msgSheet(s(pid)); }, co: function(pid){ var p = proj(pid); return p ? coSheet(p) : null; }, leads: leadsSheet, nextStop: nextStop,   /* FIELDSIMPLE2 */
  more: W._gcJobPapersMore, state: function(){ return { b2: B2, on: on(), role: role(), phone: phone(), admin: realAdmin(), homes: S.homes, jobs: S.jobs, paints: S.paints, saves: S.saves.slice(-10), docs: S.docs.slice(-10), prints: S.prints, zips: S.zips, lastZip: S.lastZip, shares: (S.shares || []).slice(-10), va: S.va, more: HS.more, fits: S.fits || 0, mo: S.mo, logs: S.logs || 0, estReads: S.estReads || 0, estJobs: (S.estJobs || []).slice(-5) }; } };
try { console.log('[GC] 📱 GrayCo Field, simple for PMs on a phone: Home · job page · Documents (patch FIELDSIMPLE) — _gcFieldSimple.state()'); } catch (e) {}
})();
