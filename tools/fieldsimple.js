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
function pmRole(){ var r = role(); return /project\s*manager|\bapm\b|assistant\s*p/i.test(r) && !/admin|owner|office/i.test(r); }
function phone(){ var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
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
function insKey(p, keys){ for (var i = 0; i < keys.length; i++) if (s(p && p[keys[i]])) return keys[i]; return keys[0]; }
function insVal(p, keys){ var k = insKey(p, keys); var v = p && p[k]; return v && typeof v === 'object' ? s(v.name || v.company) : s(v); }
function isIns(p){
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
    P + '.gcu-sx{flex-wrap:wrap!important;overflow-x:visible!important}' + P + '#_todoMount .td2-row{flex-wrap:wrap;row-gap:6px}' + P + '#_todoMount .td2-strip{flex-wrap:wrap}' + P + '#_gcJobMsgOv textarea{font-size:16px}',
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
  ['data-pmf-a="photo"', '📸', 'Add photos', 'The camera — pick the job'],
  ['data-pmf-a="receipt"', '🧾', 'Snap a receipt', 'Expense + photo on a job'],
  ['data-gcne="home"', '📐', 'New estimate', 'Paste their text or pick a template'],
  ['data-fs-a="docs"', '📄', 'Add documents', 'Scan or pick files for a job'],
  ['data-pmf-a="appt"', '📅', 'New appointment', 'Estimate · inspection · walkthrough'],
  ['data-pmf-a="work"', '🛠', 'Schedule crew / sub', 'A crew or sub on a job'],
  ['data-pmf-a="msgs"', '💬', 'Messages', 'Customers · subs · the team'],
  ['data-ra-a="speak"', '🎤', 'Speak', 'Say it — pick the job, it goes in the CRM', 'gc-fs-wide']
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
  var more = mbtn('data-fs-a="wo"', '🧰', 'Work order') + mbtn('data-fs-a="log"', '📒', 'Daily log') + mbtn('data-ra-a="todo"', '☑', 'To-dos', cnt('[data-ra-a="todo"]')) +
    mbtn('data-ra-a="punch"', '☐', 'Punch item') + mbtn('data-pmf-a="fu"', '📞', 'Follow-ups', fu ? String(fu) : '') +
    (showSend ? mbtn('data-ra-a="sendest"', '📤', 'Send a PDF estimate') : '') + (showBid ? mbtn('data-pmf-a="bidportal"', '🏗', 'Bid portal') : '') +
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
function wrapHome(){
  var f = W._gcRaFieldTop; if (typeof f !== 'function' || f.__gcFS) return;
  var w = function(a, h0, kit){ if (kit) KIT = kit; var r = f.apply(this, arguments); try { return homeHtml(a, r); } catch (e) { warn(e); return r; } };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcFS = true; W._gcRaFieldTop = w;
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
function infoSig(p, c){ return JSON.stringify([p.id, p.client, custPhone(p, c), custEmail(p, c), p.address, p.pm, p.stage, p.status, p.notes, INS.map(function(f){ return insVal(p, f[2]); }), isAcct(p), bidding(p), p.name]); }
function jobHtml(p, c){
  var pid = s(p.id), ph = custPhone(p, c), tel = telOf(ph), em = custEmail(p, c), ad = s(p.address || p.jobAddress), stg = s(p.stage || p.status);
  var r = function(k, v){ return '<div class="r"><span class="k">' + k + '</span>' + v + '</div>'; };
  var ins = isIns(p) ? INS.map(function(f){ var v = insVal(p, f[2]); return v ? esc(f[1]) + ': <b>' + esc(f[0] === 'adjPhone' ? fmtPhone(v) : v) + '</b>' : ''; }).filter(Boolean) : [];
  var notes = s(p.notes);
  var h = '<div class="gc-fs-job" data-fs-pid="' + esc(pid) + '">' +
    '<div class="gc-fs-top2"><a class="call' + (tel ? '' : ' dis') + '" data-fs-call="1" href="' + (tel ? 'tel:' + tel : '#') + '">📞 Call</a><a class="nav' + (ad ? '' : ' dis') + '" href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener">🧭 Navigate</a></div>' +
    '<div class="gc-fs-info" data-fs-info="1"><div class="nm"><span data-fs-v="client">' + esc(s(p.client) || 'No customer name yet') + '</span>' + (stg ? '<span class="st" data-fs-v="stage">' + esc(stg) + '</span>' : '') + '</div>' +
      r('📞', tel ? '<span class="v"><a href="tel:' + tel + '" data-fs-v="phone">' + esc(fmtPhone(ph)) + '</a></span><a class="sm" href="sms:' + tel + '">💬 Text</a>' : '<span class="v mut" data-fs-v="phone">No phone yet</span>') +
      r('✉️', em ? '<span class="v"><a href="mailto:' + esc(em) + '" data-fs-v="email">' + esc(em) + '</a></span>' : '<span class="v mut" data-fs-v="email">No e-mail yet</span>') +
      r('📍', ad ? '<span class="v"><a href="' + esc(mapUrl(ad)) + '" target="_blank" rel="noopener" data-fs-v="address">' + esc(ad) + '</a></span>' : '<span class="v mut" data-fs-v="address">No address yet</span>') +
      r('👷', '<span class="v">PM: <b data-fs-v="pm">' + esc(s(p.pm) || '—') + '</b></span>') +
      (ins.length ? r('🛡', '<span class="v" data-fs-v="ins">' + ins.join(' · ') + '</span>') : '') +
      (notes ? r('📝', '<span class="v notes" data-fs-v="notes" data-fs-j="notes">' + esc(notes) + '</span>') : '') +
      '<button type="button" class="gc-fs-edit" data-fs-j="edit">✏️ Edit job info</button></div>';
  var acct = isAcct(p), bid = bidding(p);
  var B = [['update', '✏️', 'Update'], ['photos', '📸', 'Photos'], ['receipt', '🧾', 'Receipt'], ['sched', '📅', 'Schedule'], ['msg', '💬', 'Message'],
    bid ? ['est', '📐', 'Estimate'] : ['co', '🔁', 'Change order'], ['docs', '📄', 'Documents'], acct ? ['wo', '🧰', 'Work orders'] : ['punch', '☐', 'Punch / final']];
  h += '<div class="gc-fs-jm" data-fs-main="1">' + B.map(function(b){ return '<button type="button" data-fs-j="' + b[0] + '"><span class="e">' + b[1] + '</span><span>' + esc(b[2]) + '</span></button>'; }).join('') + '</div>' +
    '<div class="gc-fs-jm gc-fs-jm2"><button type="button" data-fs-j="portal"><span class="e">🌐</span><span>Customer portal</span></button><button type="button" data-fs-j="auto"><span class="e">⚙️</span><span>Automations</span></button></div>' +
    '<button type="button" class="gc-fs-jmore" data-fs-j="more" aria-expanded="false">➕ More for this job</button></div>';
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
  if (a === 'est') { if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) { W._gcFieldDocs.newEstimate(pid); return; } return hit('.gcfp-grid>[data-fm="est"]') || T('est'); }
  if (a === 'co') { if (hit('.gcfp-grid>[data-fm="co"]')) return; return T('co'); }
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
    (ins ? '<div class="k">Insurance / claim</div>' + INS.map(function(x){ return f(x[0], x[1], init[x[0]], x[0] === 'adjPhone' ? 'tel' : 'text'); }).join('') : '') +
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
    sub: [s(r.by), s(r.at).slice(0, 10)].filter(Boolean).join(' · '), at: s(r.at), ref: s(r.ref), thumb: s(r.thumbRef || r.ref), file: true, photo: true, shown: photoCust(r), custOk: photoCust(r), subOk: photoSubs(r),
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
  var top = docs ? (canAdd ? '<button type="button" class="pri" data-fs-d="add">＋ Add documents</button>' : '') + '<button type="button" data-fs-d="zip">⬇️ Download all</button>'
    : '<button type="button" class="pri" data-fs-d="cam">📷 Take photos</button><button type="button" data-fs-d="zip">⬇️ Download all</button>';
  var o = sheet((docs ? '📄 Documents — ' : '📸 Photos — ') + s(p.name), '<div class="dacts">' + top + '</div><div class="st" data-fs-st role="status"></div><div data-fs-docs><div class="m">' + (docs ? 'Loading every paper on this job…' : 'Loading the job\'s photos…') + '</div></div><div data-fs-log></div>',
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
    if (a === 'cam') { o.remove(); if (W._gcPhotos && W._gcPhotos.open) W._gcPhotos.open(s(pid)); return; }
    if (a === 'zip') return zipOf(o, p, FSV.items.filter(function(x){ return x.file && !x.big; }), 'all');
    if (a === 'ptap' && it) { var c = row.querySelector('[data-fs-ck]'); c.checked = !c.checked; FSV.sel[key] = c.checked; row.classList.toggle('on', c.checked); selPaint(o); return; }
    if (a === 'sdl') { var L = selected(); if (L.length === 1) return dlDoc(o, L[0]); return zipOf(o, p, L.filter(function(x){ return x.file && !x.big; }), 'sel'); }
    if (a === 'spr') return printDoc(o, selected(), p);
    if (a === 'smail' || a === 'stext') return shareSheet(a === 'smail' ? 'mail' : 'text', selected(), p);
    if (!it) return;
    if (a === 'view') return viewDoc(it, p);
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
        '<button type="button" class="t" data-fs-d="view">' + esc(it.t) + '<small>' + esc([it.sub, it.at ? s(it.at).slice(0, 10) : ''].filter(Boolean).join(' · ')) + (it.shown ? ' · <span class="vis">👁 Customer sees it</span>' : '') + '</small></button></div>' +
        '<div class="b">' + (it.url && !dl ? '<a href="' + esc(it.url) + '" target="_blank" rel="noopener">🔗 Open</a>' : '<button type="button" data-fs-d="dl"' + (dl ? '' : ' disabled') + '>⬇️ Download</button>') +
        '<button type="button" data-fs-d="print"' + (pr || it.k === 'paper' ? '' : ' disabled') + '>🖨 Print</button>' +
        '<button type="button" data-fs-d="mail"' + (sd ? '' : ' disabled') + '>✉️ E-mail</button><button type="button" data-fs-d="text"' + (sd ? '' : ' disabled') + '>💬 Text</button></div></div>';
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
  box.innerHTML = L.length ? '<div class="k">Sent from here</div>' + L.map(function(x){ return '<div class="m">' + (x.via === 'text' ? '💬 ' : '✉️ ') + esc(s(x.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(x.by) + ' → ' + esc(x.toName || x.to) + ' (' + esc(x.audience) + '): ' + esc(arr(x.docs).map(function(d){ return d.name; }).join(', ')) + '</div>'; }).join('') : '';
}
function blobOf(it){ var F = FD(); if (F && F.blobOf) return F.blobOf(it); if (it.ref && typeof W._gcFileBlob === 'function') return Promise.resolve(W._gcFileBlob(it.ref)); return Promise.reject(new Error('the file store is not on this phone')); }
function saveBlob(b, n){ var F = FD(); if (F && F.saveBlob) return F.saveBlob(b, n); var u = URL.createObjectURL(b), a = D.createElement('a'); a.href = u; a.download = n; a.style.display = 'none'; D.body.appendChild(a); a.click(); later(function(){ a.remove(); URL.revokeObjectURL(u); }, 60000); }
function viewDoc(it, p){
  if (it.url && !it.file) { try { W.open(it.url, '_blank', 'noopener'); } catch (e) {} return; }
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
    if (!pm) return;
    try { homeCards(); } catch (e) { warn(e); }
    try { jobPaint(); } catch (e) { warn(e); }
    try { wrapEst(); var pe = D.getElementById('gc-phest'); if (pe) estNew(pe); } catch (e) { warn(e); }
    try { fit(); } catch (e) { warn(e); }
    var dash = D.getElementById('_gcJobDash'); if (dash) { words(dash); pcOnly(dash); }
    var pick = D.getElementById('_gcJobPick'); if (pick) words(pick);
    Array.prototype.forEach.call(D.querySelectorAll('.gc-ra-sheet,.gcfp-sheet,._gcSheetOv'), function(o){ words(o); pcOnly(o); });
  } catch (e) { warn(e); }
}
var qAt = 0;
function kick(){ if (queued && Date.now() - qAt < 500) return; queued = true; qAt = Date.now(); later(paint, 30); }   /* a plain timer (an animation frame can be held back by the page) — local work only */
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
  more: W._gcJobPapersMore, state: function(){ return { on: on(), role: role(), phone: phone(), admin: realAdmin(), homes: S.homes, jobs: S.jobs, paints: S.paints, saves: S.saves.slice(-10), docs: S.docs.slice(-10), prints: S.prints, zips: S.zips, lastZip: S.lastZip, shares: (S.shares || []).slice(-10), va: S.va, more: HS.more, fits: S.fits || 0, mo: S.mo, logs: S.logs || 0, estReads: S.estReads || 0, estJobs: (S.estJobs || []).slice(-5) }; } };
try { console.log('[GC] 📱 GrayCo Field, simple for PMs on a phone: Home · job page · Documents (patch FIELDSIMPLE) — _gcFieldSimple.state()'); } catch (e) {}
})();
