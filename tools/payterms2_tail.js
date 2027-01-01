/* __GC_PATCH_PAYTERMS2__ — patch PAYTERMS2 (owner 12/17): pay on completion with 15 / 30 days, each PM's own default, and the progress drag.
   "Invoicing can show in portal if it goes from 0-100 — sometimes some PMs don't have draw schedules, so that stuff can work in the portals
   still with or without draw schedules. Have a button on the estimate, in the app view when making it, to click Pay on completion with 15 and
   30 day. 15 is default unless the PM changes his default." · "Dragging progress does make invoices in portal if there's a schedule, or if it's
   pay on completion and it's dragged to 100%."
   • The estimate (📐 builder 📋 Terms + the phone's ⚡ Quick estimate): "📅 Draw schedule" | "✅ Pay on completion"; with Pay on completion
     "Due in: 15 days | 30 days". It saves to the estimate (drawPlan oncomp, payTerms net15 / net30, final on completion) and the job made from
     it (payOnCompletion, payTermsDays 15 / 30, no draws); the proposal says "Payment due in full upon completion …".
   • 💵 Default payment terms (each staff member's own: ⚙ Settings → 💵 Default payment terms, or ⚙ My default in the estimate): Draw schedule /
     Pay on completion and 15 / 30 days. A PM sets his own; an admin picks any staff member there. New estimates start from the creating
     person's default. Kept in gc_kv gc_pay_pref:<their sign-in e-mail> (patch PROPFIX's record) — by role and person record, never a name in code.
   • The progress drag (a person's own tap, a role that may edit the job, the 🤖 "Progress-slider auto-draw" switch — ON by default):
       – a valid draw schedule: dragging past a milestone makes that draw's invoice (several at once → one combined invoice);
       – pay on completion, or no schedule: only reaching 100% makes the final invoice, due on completion + the job's 15 / 30 days;
       – a past job (billed in the accounting system) is skipped; a job with no contract amount gets a note, never a pop-up.
     The invoice is SENT (a person's click needs no approval) with visibleAt = now + 2 minutes: the portal server shows it only from then on
     (onesource-core.js isCustomerInvoice). A note "🧾 Draw #2 · $X → customer portal in 2 min · ↩ Undo": Undo inside the window archives it
     (never deleted) and puts the % back. Dragging back never removes an invoice. No e-mail, no text from the drag.
   API: window._gcPayTerms2 = { core, owns(p), drag(p, pct), undo(invId), openDefaults(), panel(box), state() } */
(function(){
'use strict';
if (window.__GC_PATCH_PAYTERMS2__) return; window.__GC_PATCH_PAYTERMS2__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s%]/g, '')); return isFinite(n) ? n : 0; }
function r2(v){ return Math.round((+v || 0) * 100) / 100; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n){ n = r2(n); return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n === Math.round(n) ? 0 : 2, maximumFractionDigits: 2 }); }
function ymd(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function plus(day, n){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s(day)); var d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : new Date(); d.setDate(d.getDate() + n); return ymd(d); }
function warn(e){ try { console.warn('[GC PAYTERMS2]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
var WIN_MS = 2 * 60e3;   /* the slip-of-the-finger window before the customer portal shows it */

/* ══ the rule (pure: no page, no network) ══ */
function deadInv(r){ return !r || r.deleted === true || r.archived === true || r._pmDenied === true || /void|deleted|declined|denied|cancel|rejected/.test(low(r.status)); }
function contractOf(p){ return r2(num(p && (p.contract || p.contractAmount || p.contractAmt))); }
function billedOf(pid, invs){ return r2(arr(invs).filter(function(r){ return s(r.pid) === s(pid) && low(r.type) === 'client' && s(r.drawType) !== 'change_order' && !deadInv(r); }).reduce(function(a, r){ return a + num(r.amt != null ? r.amt : r.amount); }, 0)); }
function validDraws(ds){ var raw = s(ds).split('/').map(function(x){ return parseFloat(String(x).replace('%', '').trim()); }).filter(function(n){ return !isNaN(n) && n > 0; });
  var sum = raw.reduce(function(a, b){ return a + b; }, 0); return { ok: raw.length > 0 && Math.abs(sum - 100) < 0.51, raw: raw }; }
function legacyMs(ds){ var v = validDraws(ds); if (!v.ok) return []; var tot = v.raw.reduce(function(a, b){ return a + b; }, 0), cum = 0;
  return v.raw.map(function(sh, i){ cum += sh; return { n: i + 1, share: sh, at: Math.round(cum / tot * 100) }; }); }
/* how this job is billed by a drag */
function kindOf(p){
  if (!p) return 'skip';
  if (p.drawMode === 'insurance') return 'skip';   /* the carrier's payments, no percentages */
  if (s(p.billBy) === 'payapps' || (s(p.billBy) !== 'schedule' && (arr(p.payApps).some(function(a){ return a && !a.removed; }) || arr(p.sov).length))) return 'skip';   /* pay applications: the contract wins (patch PAYAPPINV: unless a person said the schedule bills) */
  var dp = p.drawPlan, k = s(dp && dp.key);
  if (p.payOnCompletion === true || k === 'oncomp') return 'oncomp';
  if (p.drawMode === 'plan' && k && k !== 'ins') return 'plan';
  if (validDraws(p.drawSchedule).ok) return 'legacy';
  return 'none';
}
function daysOf(p, def){ var n = Math.round(num(p && p.payTermsDays)); return n > 0 ? n : def; }
/* what a move from → to creates: { what: none | nocontract | plan | draw | final, amt, label, drawType, nums, due, days } */
function plan(p, from, to, invs, today, cos){
  from = num(from); to = num(to); today = s(today) || ymd(new Date());
  var k = kindOf(p), out = { what: 'none', kind: k };
  if (k === 'skip' || !(to > from)) return out;   /* dragging back never makes (or removes) an invoice */
  var contract = contractOf(p), TB = W._gcMoneyStrip && W._gcMoneyStrip.core.toBill, tb = TB && contract > 0 ? TB(p, invs, cos) : { base: contract, billed: billedOf(p.id, invs) }, base = tb.base, billed = tb.billed;   /* patch FINALLEFT: + the approved change orders */
  if (k === 'plan') { if (!contract && !num(p.drawPlan && p.drawPlan.total)) return Object.assign(out, { what: 'nocontract' }); return Object.assign(out, { what: 'plan' }); }
  if (k === 'oncomp' || k === 'none') {
    if (to < 100) return out;
    if (!contract) return Object.assign(out, { what: 'nocontract' });
    var rem = r2(base - billed); if (rem <= 0.01) return out;
    var dd = daysOf(p, 15);
    return Object.assign(out, { what: 'final', amt: rem, label: 'Final invoice', drawType: billed > 0 ? 'Final' : 'Final (100%)', due: plus(today, dd), days: dd,
      desc: (k === 'oncomp' ? 'Final invoice — payment in full on completion' : 'Final invoice') + (billed > 0 ? ' (balance due)' : '') + ' — ' + s(p.name) });
  }
  /* legacy: the job's draw schedule ("25/50/25") */
  var ms = legacyMs(p.drawSchedule), sur = ms.filter(function(m){ return to >= m.at; });
  if (!sur.length) return out;
  var crossed = ms.some(function(m){ return m.at > from && m.at <= to; });
  if (!contract) return crossed ? Object.assign(out, { what: 'nocontract' }) : out;
  var d2 = daysOf(p, 30);
  if (!(base > 0.01)) return out;
  if (to >= 100 && billed <= 0.01) return Object.assign(out, { what: 'final', amt: base, label: 'Final invoice', drawType: 'Final (100%)', due: plus(today, d2), days: d2, desc: 'Final invoice — ' + s(p.name) + ' (' + (base !== contract ? 'contract with approved change orders' : 'full contract') + ')' });
  var top = sur[sur.length - 1], target = r2(base * top.at / 100), amt = r2(target - billed);
  if (amt <= 0.01) return out;
  var donePct = billed / base * 100;
  var nums = sur.filter(function(m){ return m.at > donePct + 0.01; }).map(function(m){ return m.n; }); if (!nums.length) nums = [top.n];
  var fin = top.at >= 100;
  return Object.assign(out, { what: 'draw', amt: amt, nums: nums, isFinal: fin, label: fin ? 'Final invoice' : 'Draw #' + nums.join(' + #'), drawType: fin ? 'Final' : 'Draw ' + top.n + ' (' + top.at + '%)',
    due: plus(today, d2), days: d2, desc: (fin ? 'Final draw' : 'Draw ' + nums.join(' + ')) + ' at ' + to + '% complete — ' + s(p.name) });
}
var core = { kindOf: kindOf, plan: plan, billedOf: billedOf, legacyMs: legacyMs, validDraws: validDraws, deadInv: deadInv, WIN_MS: WIN_MS };

/* ══ who: a person's own tap, a role that may edit the job ══ */
var lastInput = 0;
['pointerdown', 'touchstart', 'mousedown', 'keydown', 'click', 'change', 'input'].forEach(function(t){ try { D.addEventListener(t, function(e){ if (e && e.isTrusted) lastInput = Date.now(); }, true); } catch (e) {} });
function byPerson(){ return Date.now() - lastInput < 8000; }
function meUser(){ try { var u = typeof W._gcMeUser === 'function' && W._gcMeUser(); if (u) return u; } catch (e) {} return {}; }
function meEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myName(){ var n = s(meUser().name); if (n) return n; var m = meEmail(); var u = arr(C().users).filter(function(x){ return x && low(x.email) === m; })[0]; return u ? s(u.name) : m; }
function isAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function seesAll(){ try { if (typeof W._gcProjSeesAll === 'function') return !!W._gcProjSeesAll(); } catch (e) {} return isAdmin(); }
function roleTxt(){ var r = ''; try { r = W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) {} return r + ' ' + s(meUser().role); }
function ownJob(p){ try { if (typeof W._gcProjScope === 'function') return arr(W._gcProjScope([p])).length > 0; } catch (e) {} return false; }
/* the job page's own rule (patch JOBINFO canEdit): admins / the office every job; a PM / APM his own jobs */
function canEdit(p){ if (!p) return false; try { if (W._gcJobInfo && typeof W._gcJobInfo.canEdit === 'function') return !!W._gcJobInfo.canEdit(p.id); } catch (e) {} return seesAll() || (/project manager|\bapm\b|assistant p/i.test(roleTxt()) && ownJob(p)); }
function gateOn(){ try { if (typeof W._gcAutoOn === 'function') return !!W._gcAutoOn('progress_autodraw'); } catch (e) {} return true; }
function pastJob(p){ try { return !!(W._gcInvLink && W._gcInvLink.isPastJob && W._gcInvLink.isPastJob(p)); } catch (e) { return false; } }
/* this move is a person's drag that the drag rule bills (the old slider path, the stage path and the 1-day grace stand down) */
function owns(p){ if (!p || p.importedHistory || p.noAutomations) return false; if (!gateOn() || !byPerson() || !canEdit(p) || pastJob(p)) return false; return kindOf(p) !== 'skip'; }

/* ══ the note with ↩ Undo ══ */
function css(){
  if (D.getElementById('gcpt2-css')) return;
  var st = D.createElement('style'); st.id = 'gcpt2-css';
  st.textContent = '#gcpt2-toast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);width:min(94vw,560px);box-sizing:border-box;z-index:2147483002;display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fff;border:1px solid #d1d5db;border-left:4px solid #059669;color:#111827;border-radius:12px;padding:10px 12px;box-shadow:0 8px 28px rgba(0,0,0,.18);font:600 14px/1.35 system-ui,-apple-system,sans-serif}' +
    '#gcpt2-toast span{flex:1 1 220px}#gcpt2-toast button{min-height:40px;padding:0 12px;border-radius:9px;border:1px solid #d1d5db;background:#fff;color:#111827;font:700 14px system-ui,-apple-system,sans-serif;cursor:pointer}#gcpt2-toast button[data-pt2t="undo"]{border-color:#059669;color:#065f46;background:#ecfdf5}' +
    '.gcpt2-terms,.gcpt2-due{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.gcpt2-terms button,.gcpt2-due button{flex:1 1 140px;min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #d1d5db;background:#fff;color:#111827;font:700 14px system-ui,-apple-system,sans-serif;cursor:pointer}' +
    '.gcpt2-due button{flex:0 1 110px}.gcpt2-due span{font:600 13px system-ui,-apple-system,sans-serif;color:#374151}.gcpt2-terms button[aria-pressed="true"],.gcpt2-due button[aria-pressed="true"]{background:#ecfdf5;border-color:#059669;color:#065f46}' +
    '.gcpt2-note{font:500 12.5px/1.4 system-ui,-apple-system,sans-serif;color:#4b5563;margin:2px 0 6px}.gcpt2-my{background:none;border:0;padding:4px 0;color:#065f46;font:600 13px system-ui,-apple-system,sans-serif;text-decoration:underline;cursor:pointer}' +
    '.gcpt2-def{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin:10px 0;color:#111827;font:14px system-ui,-apple-system,sans-serif}.gcpt2-def h4{margin:0 0 6px;font-size:15px}.gcpt2-def label{display:block;font-weight:600;font-size:13px;margin:6px 0 4px}.gcpt2-def select{width:100%;min-height:44px;border:1px solid #d1d5db;border-radius:10px;padding:0 10px;font-size:15px;background:#fff;color:#111827}' +
    '.gcpt2-def .act{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}.gcpt2-def .act button{min-height:44px;padding:0 16px;border-radius:10px;border:1px solid #059669;background:#059669;color:#fff;font:700 14px system-ui,-apple-system,sans-serif;cursor:pointer}.gcpt2-def [data-pt2-msg]{font-size:13px;color:#065f46}' +
    '#gcpt2-ov{position:fixed;inset:0;z-index:2147483001;background:rgba(17,24,39,.35);display:flex;align-items:flex-start;justify-content:center;padding:40px 12px;overflow:auto}#gcpt2-ov .in{background:#f9fafb;border-radius:14px;width:100%;max-width:480px;padding:8px 14px 14px;box-shadow:0 12px 40px rgba(0,0,0,.25)}#gcpt2-ov .top{display:flex;justify-content:flex-end}#gcpt2-ov .top button{min-height:40px;border:0;background:none;font-size:20px;cursor:pointer;color:#374151}';
  D.head.appendChild(st);
}
function note(t){
  try { if (W._gcStageNote && typeof W._gcStageNote.alert === 'function') return W._gcStageNote.alert(t); } catch (e) {}
  try { if (typeof W._gcToast === 'function') return W._gcToast(t); } catch (e) {}
  try { console.log('[GC] ' + t); } catch (e) {}
}
function undoToast(inv, label){
  try {
    css(); var el = D.getElementById('gcpt2-toast');
    if (!el) { el = D.createElement('div'); el.id = 'gcpt2-toast'; el.setAttribute('role', 'status'); el.setAttribute('data-gc-keep', '1'); D.body.appendChild(el);
      el.addEventListener('click', function(e){ var b = e.target && e.target.closest && e.target.closest('[data-pt2t]'); if (!b) return; e.preventDefault(); e.stopPropagation();
        if (b.getAttribute('data-pt2t') === 'undo') undo(b.getAttribute('data-inv')); el.style.display = 'none'; }); }
    el.innerHTML = '<span>🧾 ' + esc(label) + ' · ' + esc(money(inv.amt)) + ' → ' + (goesNow() ? 'goes to the customer by itself' : 'waits for the PM’s OK in Approvals') + '</span><button type="button" data-pt2t="undo" data-inv="' + esc(inv.id) + '">↩ Undo</button><button type="button" data-pt2t="x" aria-label="Close">✕</button>';
    el.setAttribute('data-inv', s(inv.id)); el.style.display = 'flex';
    clearTimeout(el.__t); el.__t = later(function(){ el.style.display = 'none'; }, Math.max(1000, Date.parse(inv.visibleAt) - Date.now()));   /* the note only — nothing is sent or read */
  } catch (e) { warn(e); }
}

/* ══ the drag ══ */
var UNDO = {}, STATS = { drags: 0, made: 0, undone: 0, notes: [] };
function setInvs(f){
  if (typeof W._setInvoices === 'function') W._setInvoices(function(l){ return f(Array.isArray(l) ? l : []); });
  else if (typeof W._gcApplySync === 'function') W._gcApplySync('invoices', f(arr(C().invoices)));
  try { if (W._crm && Array.isArray(W._crm.invoices)) W._crm.invoices = f(W._crm.invoices); } catch (e) {}
}
function invById(id){ return arr(C().invoices).filter(function(x){ return x && s(x.id) === s(id); })[0] || null; }
/* patch INVRULE: until the one date (acctans-core.js send) an invoice the CRM makes waits on its card; moving the bar is not the OK */
function goesNow(){ try { return !!W.GCAcctAns.send.on(); } catch (e) { return false; } }
function visibleFields(now, p, from, to){
  return { status: 'sent', sentDate: ymd(new Date(now)), visibleAt: new Date(now + WIN_MS).toISOString(),
    byDrag: { by: myName(), email: meEmail(), from: from, to: to, at: new Date(now).toISOString() }, updatedAt: new Date(now).toISOString() };
}
function drag(p, val){
  if (!owns(p)) return false;
  STATS.drags++;
  var to = Math.max(0, Math.min(100, Math.round(num(val)))), from = num(p.pct), now = Date.now(), today = ymd(new Date(now));
  var pl = plan(p, from, to, C().invoices, today, C().changeOrders), inv = null, label = '';
  if (pl.what === 'nocontract') { var t = s(p.name || 'This job') + ' is at ' + to + '%, but it has no contract amount — no invoice was made. Add the contract amount on the job.'; STATS.notes.push(t); note(t); return true; }
  if (pl.what === 'plan') {
    var PT = W._gcPropTerms; if (!PT || typeof PT.makeDrawInvoice !== 'function') return true;
    var before = {}; arr(C().invoices).forEach(function(x){ if (x && x.id) before[s(x.id)] = JSON.parse(JSON.stringify(x)); });
    var mk = null; try { mk = PT.makeDrawInvoice(Object.assign({}, p, { pct: to }), to, 'milestone'); } catch (e) { warn(e); }
    if (!mk) { try { if (PT.pastDue && PT.pastDue(p)) note(s(p.name) + ' — a payment is past due, so the next draw waits until it is paid.'); } catch (e) {} return true; }
    var vf = visibleFields(now, p, from, to), ids = arr(mk.drawIds), ds = []; try { ds = PT.drawsOf(p.drawPlan.key, contractOf(p) || num(p.drawPlan.total), p); } catch (e) {}
    var last = ds.length ? s(ds[ds.length - 1].id) : '', fin = to >= 100 && ids.indexOf(last) >= 0 && ids.length === 1;
    label = fin ? 'Final invoice' : 'Draw #' + ids.map(function(id){ return s(id).replace(/^d/, ''); }).join(' + #');
    UNDO[s(mk.id)] = { pid: s(p.id), from: from, prev: before[s(mk.id)] || null };
    setInvs(function(l){ return l.map(function(x){ return x && s(x.id) === s(mk.id) ? Object.assign({}, x, vf, { createdBy: x.createdBy || 'draw-plan', why: 'progress drag' }) : x; }); });
    inv = Object.assign({}, mk, vf);
  } else if (pl.what === 'draw' || pl.what === 'final') {
    label = pl.label;
    inv = Object.assign({ id: 'INV' + now + 'G' + Math.random().toString(36).slice(2, 5), pid: p.id, type: 'client', drawType: pl.drawType, desc: pl.desc, amt: pl.amt, date: today, created: today, createdAt: new Date(now).toISOString(),
      due: pl.due, dueDate: pl.due, terms: 'Net ' + pl.days, payTerms: 'net' + pl.days, termsStamp: 'drag', client: s(p.client || p.customer), customer: s(p.client || p.customer), project: s(p.name),
      po: s(p.autoPO || p.po), autoPO: s(p.autoPO || p.po), isFinal: pl.what === 'final' || !!pl.isFinal, createdBy: 'progress drag', drawNums: pl.nums || undefined }, visibleFields(now, p, from, to));
    UNDO[s(inv.id)] = { pid: s(p.id), from: from, prev: null };
    setInvs(function(l){ return l.some(function(x){ return x && s(x.id) === s(inv.id); }) ? l : l.concat([inv]); });
  } else return true;
  STATS.made++;
  undoToast(inv, label);
  return true;
}
function setPct(pid, pct){
  if (typeof W._gcxPatchJob === 'function') return Promise.resolve(W._gcxPatchJob(s(pid), { pct: pct }, 'undo progress drag')).catch(warn);
  if (typeof W._setProjects === 'function') W._setProjects(function(l){ var u = (l || []).map(function(p){ return p && s(p.id) === s(pid) ? Object.assign({}, p, { pct: pct }) : p; }); try { if (W._gcApplySync) W._gcApplySync('projects', u); } catch (e) {} return u; });
  return Promise.resolve(true);
}
function undo(invId){
  var u = UNDO[s(invId)], iv = invById(invId);
  if (!u || !iv) return false;
  if (Date.now() >= Date.parse(iv.visibleAt || 0)) { note('That invoice is already in the customer portal — it stays. Void it from Invoices if it is wrong.'); return false; }
  var at = new Date().toISOString();
  setInvs(function(l){ return l.map(function(x){ if (!x || s(x.id) !== s(invId)) return x;
    if (u.prev) return Object.assign({}, u.prev, { updatedAt: at });   /* it was an open draft before the drag: back to that draft */
    return Object.assign({}, x, { status: 'void', archived: true, voidedAt: at, voidedBy: myName(), voidReason: '↩ Undo right after the progress drag (never shown to the customer)', updatedAt: at }); }); });
  delete UNDO[s(invId)]; STATS.undone++;
  setPct(u.pid, u.from);
  note('↩ Undone — the invoice is archived (never shown to the customer) and the job is back at ' + u.from + '%.');
  return true;
}

/* ══ 💵 Default payment terms (a staff member's own; an admin picks anyone) ══ */
function PT(){ return W._gcPropTerms || null; }
function staff(){ return arr(C().users).filter(function(u){ return u && s(u.email) && u.active !== false && !u.deleted; }).sort(function(a, b){ return s(a.name) < s(b.name) ? -1 : 1; }); }
function canSet(){ var P = PT(); try { return !!(P && P.canPref && P.canPref()); } catch (e) { return false; } }
function panelHtml(who, v){
  var adm = isAdmin(), me = meEmail(), tm = v && v.terms === 'oncomp' ? 'oncomp' : 'draw', du = v && num(v.due) === 30 ? 30 : 15;
  var L = staff(); if (!L.some(function(u){ return low(u.email) === me; }) && me) L.unshift({ name: myName() || me, email: me });
  return '<h4>💵 Default payment terms</h4>' +
    (adm ? '<label for="gcpt2-who">Staff member</label><select id="gcpt2-who" data-pt2-who>' + L.map(function(u){ return '<option value="' + esc(low(u.email)) + '"' + (low(u.email) === who ? ' selected' : '') + '>' + esc(s(u.name) || u.email) + (low(u.email) === me ? ' (me)' : '') + (u.role ? ' — ' + esc(u.role) : '') + '</option>'; }).join('') + '</select>' : '') +
    '<div class="gcpt2-terms" role="group" aria-label="Default payment terms"><button type="button" data-pt2-t="draw" aria-pressed="' + (tm === 'draw') + '">📅 Draw schedule</button><button type="button" data-pt2-t="oncomp" aria-pressed="' + (tm === 'oncomp') + '">✅ Pay on completion</button></div>' +
    '<div class="gcpt2-due" role="group" aria-label="Due in"><span>Pay on completion due in:</span><button type="button" data-pt2-d="15" aria-pressed="' + (du === 15) + '">15 days</button><button type="button" data-pt2-d="30" aria-pressed="' + (du === 30) + '">30 days</button></div>' +
    '<div class="gcpt2-note">New estimates by ' + (who === me ? 'you' : 'this person') + ' start with this; each estimate can still be changed. GrayCo default: Draw schedule (the template\'s), pay on completion due in 15 days.</div>' +
    '<div class="act"><button type="button" data-pt2-save>Save default</button><span data-pt2-msg role="status"></span></div>';
}
function panel(box){
  if (!box || !canSet()) return false;
  css(); box.classList.add('gcpt2-def'); box.setAttribute('data-pt2-def', '1');
  var st = { who: meEmail(), v: null };
  var paint = function(){ box.innerHTML = panelHtml(st.who, st.v); };
  var load = function(){ var P = PT(); var me = meEmail(); var pr = st.who === me && P.myPref ? Promise.resolve(P.myPref()) : (P.prefFor ? P.prefFor(st.who) : Promise.resolve(null));
    if (st.who === me && P.loadPref) pr = P.loadPref().then(function(v){ return v || P.myPref(); }, function(){ return P.myPref(); });
    return pr.then(function(v){ st.v = v ? { terms: v.terms || 'draw', due: v.due || 15, pay: v.pay, days: v.days, final: v.final } : { terms: 'draw', due: 15 }; paint(); }); };
  st.v = { terms: 'draw', due: 15 }; paint(); load();
  box.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-pt2-t],[data-pt2-d],[data-pt2-save]') : null; if (!b || !box.contains(b)) return; e.preventDefault();
    if (b.hasAttribute('data-pt2-t')) { st.v.terms = b.getAttribute('data-pt2-t'); paint(); return; }
    if (b.hasAttribute('data-pt2-d')) { st.v.due = +b.getAttribute('data-pt2-d') === 30 ? 30 : 15; paint(); return; }
    var P = PT(); if (!P || !P.savePrefFor) return;
    var v = Object.assign({}, st.v.terms === 'oncomp' ? {} : { pay: st.v.pay, days: st.v.days, final: st.v.final }, { terms: st.v.terms, due: st.v.due });
    b.disabled = true;
    P.savePrefFor(st.who, v).then(function(ok){ b.disabled = false; var m = box.querySelector('[data-pt2-msg]'); if (m) m.textContent = ok ? '✓ Saved — ' + (st.v.terms === 'oncomp' ? 'Pay on completion, due in ' + st.v.due + ' days' : 'Draw schedule') + '.' : 'Not saved — check the connection and tap again.'; });
  });
  box.addEventListener('change', function(e){ if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-pt2-who')) { st.who = low(e.target.value); load(); } });
  return true;
}
function openDefaults(){
  if (!canSet()) { note('Payment terms defaults are for the people who write estimates.'); return false; }
  css(); var old = D.getElementById('gcpt2-ov'); if (old) old.remove();
  var o = D.createElement('div'); o.id = 'gcpt2-ov'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1');
  o.innerHTML = '<div class="in" role="dialog" aria-label="Default payment terms"><div class="top"><button type="button" data-pt2-x aria-label="Close">✕</button></div><div data-pt2-box></div></div>';
  o.addEventListener('click', function(e){ if (e.target === o || (e.target.closest && e.target.closest('[data-pt2-x]'))) o.remove(); });
  D.body.appendChild(o); panel(o.querySelector('[data-pt2-box]')); return true;
}
D.addEventListener('click', function(e){ var b = e.target && e.target.closest ? e.target.closest('[data-pt2-open]') : null; if (!b) return; e.preventDefault(); e.stopPropagation(); openDefaults(); }, true);
/* ⚙ Settings (patch FIELDPORTAL): a 💵 Default payment terms section for the people who write estimates */
function wrapSettings(){
  var F = W._gcFP; if (!F || typeof F.settings !== 'function' || F.settings.__gcPT2) return !!(F && F.settings && F.settings.__gcPT2);
  var f = F.settings, w = function(o){ var r = f.apply(this, arguments); try { var set = o && o.querySelector && o.querySelector('.gcfp-set'); if (set && !set.querySelector('[data-pt2-def]') && canSet()) { var sec = D.createElement('section'); sec.className = 'gcfp-sec'; sec.setAttribute('data-sec', 'payterms'); set.insertBefore(sec, set.children[1] || null); panel(sec); } } catch (e) { warn(e); } return r; };
  w.__gcPT2 = true; F.settings = w; return true;
}
[0, 1500, 6000, 15000].forEach(function(ms){ later(wrapSettings, ms); });   /* local retries until the Settings patch is there — nothing is fetched */
css();

W._gcPayTerms2 = { core: core, owns: owns, drag: drag, undo: undo, openDefaults: openDefaults, panel: panel, byPerson: byPerson, canEdit: canEdit,
  state: function(){ return JSON.parse(JSON.stringify({ stats: STATS, undo: UNDO, settings: !!(W._gcFP && W._gcFP.settings && W._gcFP.settings.__gcPT2) })); } };
try { console.log('[GC] 💵 Pay on completion 15 / 30, each PM\'s default, the progress drag → the customer portal in 2 min (patch PAYTERMS2) — _gcPayTerms2.state()'); } catch (e) {}
})();
