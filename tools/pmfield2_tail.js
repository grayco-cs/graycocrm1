/* __GC_PATCH_PMFIELD2__ (owner 12/13: "Make sure the field view is still very easy to use and it's all the PMs need to get jobs done the
   traditional way. If PMs never need to be on desktop, I want that.")  — window._gcPmJob
   WHO: a PM / APM on a phone (patch FIELDSIMPLE's own rule: window._gcFieldSimple.on() — by ROLE, never a name). Admins, the office and
   every desk are not touched. Off on this device: localStorage gc_pmjob_off = '1'.
   WHAT (one job at a time, big buttons, plain words — each screen opens the CRM's EXISTING screen / save for that job):
   • 🏠 Home: "🧰 My jobs — what's next" — each of my open jobs with the one thing it needs next (tap → that job's page).
   • 🗂 The job page (patch FIELDSIMPLE's): "▶ Next up" above the 8 buttons — the next 3 things this job needs (approvals waiting,
     materials to approve, estimate to make / send, contract to sign, nothing scheduled, today's log, change orders waiting on a
     signature, open RFIs, over budget, punch left, closeout papers, the next draw) — and "This job" under them: one row each for
     💲 Budget · 🔁 Change orders · 🔨 Subs & materials · 💵 Invoices & draws · ❓ RFIs & submittals · ☐ Punch & closeout · 📐 Estimate & plans.
     Each row opens ONE phone screen: the list (no tables) + the actions, each one tap.
   • Re-used, not re-made: ✅ Approvals = the bottom bar's own Approvals tab (whatever it opens — a unified inbox can replace it, or set
     window._gcPmJob.inbox = function(pid){…}); change order = patch FIELDSIMPLE2's phone form; sign on the phone / punch item /
     materials request / final walkthrough = patch FIELD's tools; schedule work / appointment = patch PMFIELD's forms; draw request =
     patch X12's draft invoice (it waits in ✅ Approvals before a customer sees it); pay apps = patch AUTO8's builder; closeout papers =
     patch CLOSEOUT; warranty = patch WARRANTY; cost codes = patch COSTCODES (when it is on this build — else "not turned on yet");
     submittals = patch SUBMITTALS (when on this build); PlanBuilder plans = patch PBEST's plan list (read only: rooms of lines, quantities).
   • RFIs: kept on the job (project.rfis — the job's own save, so every phone and the desk see the same list; archived, never purged).
   MONEY: a PM's phone never shows profit, costs or a sub's price (patch FIELDSIMPLE's rule): 💲 Budget shows % used per cost code and the
     warning, not dollars; subs show name / trade / status only. Customer-side amounts (change orders, invoices, the contract) are shown —
     staff only, nothing here reaches a portal.
   No timers, no pop-up dialogs, nothing sent to anyone (no texts / e-mails / notices). */
(function(W, D){
'use strict';
if (W.__gcPmJob) return; W.__gcPmJob = 1;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function usd(n){ n = num(n); return (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
function warn(e){ try { console.warn('[GC PMFIELD2]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
function FS(){ return W._gcFieldSimple || null; }
function FLD(){ return W._gcField || null; }
function PMF(){ return W._gcPmField || null; }
function TL(){ return W._gcFieldTools || null; }
function pad(n){ return (n < 10 ? '0' : '') + n; }
function ymdOf(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function today(){ return ymdOf(new Date()); }
function addDays(n){ var d = new Date(); d.setDate(d.getDate() + n); return ymdOf(d); }
function ymd(v){ var t = s(v); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''; }
function nowIso(){ return new Date().toISOString(); }
function lsGet(k){ try { return W.localStorage.getItem(k); } catch (e) { return null; } }
var ST = { paints: 0, opens: [], saves: [], acts: [] };

/* ── who ── */
function off(){ return lsGet('gc_pmjob_off') === '1'; }
function on(){ try { return !off() && !!(FS() && FS().on && FS().on()); } catch (e) { return false; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function vas(){ try { return !!(W._gcVAS && W._gcVAS.active()); } catch (e) { return false; } }
/* dollars of cost / budget: never on a PM's phone (patch FIELDSIMPLE: profit and sub costs stay off it); the real admin only */
function costMoney(){ try { if (FS() && FS().noProfit && FS().noProfit()) return false; } catch (e) {} return realAdmin() && !vas(); }
function myName(){ try { var p = PMF() && PMF().state(); if (p && p.me) return s(p.me); } catch (e) {} try { var e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); var u = arr(C().users).filter(function(x){ return e && low(x.email) === e; })[0]; if (u) return s(u.name); return e; } catch (e2) { return ''; } }

/* ── the CRM's lists ── */
function proj(pid){ pid = s(pid); if (!pid) return null; try { if (W._gcAut && W._gcAut.proj) { var p = W._gcAut.proj(pid); if (p) return p; } } catch (e) {} return arr(C().projects).filter(function(x){ return s(x.id) === pid; })[0] || null; }
function pidOf(x){ return s(x && (x.pid || x.projectId || x.jobId)); }
function live(x){ return x && x.deleted !== true && x._deleted !== true && x.archived !== true && !x.removed; }
function myJobs(){ var L = []; try { L = arr(PMF() && PMF().myJobs ? PMF().myJobs() : []); } catch (e) {} if (!L.length) try { L = arr(FLD() && FLD().jobs()); } catch (e) {} return L.filter(function(p){ return live(p) && !/(complete|closed|lost|cancel|archiv|dead|void)/i.test(s(p.status)); }); }
function cosOf(pid){ var seen = {}; return arr(C().changeOrders).concat(arr(C().cos)).filter(function(c){ if (pidOf(c) !== pid || !live(c)) return false; var k = s(c.id) || JSON.stringify(c); if (seen[k]) return false; seen[k] = 1; return true; }); }
var CO_DONE = /approv|signed|accept|void|declin|reject|cancel|done|complete/i;
function noCo(){ try { return !!(W._gcNoCustMoney && W._gcNoCustMoney()); } catch (e) { return false; } }
var usd0 = usd;
function coWaiting(c){ return !CO_DONE.test(s(c.status)) && !(c.needPrice && !(+c.amt)); }
function coPriceless(c){ return !!c.needPrice && !(+c.amt) && !CO_DONE.test(s(c.status)); }   /* patch APMCO */
function invsOf(pid){ return arr(C().invoices).filter(function(i){ return pidOf(i) === pid && live(i) && !/^(sub|supplier|vendor|bill|mpo)$/.test(low(i.type)) /* patch SUPPLIEROWED */ && !/void|cancel/i.test(s(i.status)); }); }
var PLOAD = 0;
function punchAll(){ var P2 = W._gcPunch2; if (P2 && P2.reload && !PLOAD) { PLOAD = 1; try { Promise.resolve(P2.reload()).then(function(){ repaintSoon(); }, function(){}); } catch (e) {} }   /* patch PUNCH2's list (the device store), read once */
  var L = []; try { L = P2 && P2.list ? arr(P2.list()) : []; } catch (e) {} return L.length ? L : arr(C().punch); }
function punchOf(pid){ return punchAll().concat(arr(C().punchlist)).filter(function(x){ return pidOf(x) === pid && live(x); }); }
function punchOpen(x){ return !x.done && !/^(done|complete|completed|closed|fixed)$/i.test(s(x.status)); }
function rfisOf(p){ return arr(p && p.rfis).filter(live); }
function rfiOpen(r){ return !/^(answered|closed)$/i.test(s(r.status)); }
function matsOf(p){ return arr(p && p.materialRequests).filter(live); }
function subsOf(p){ return arr(p && p.subs).filter(function(r){ return live(r) && !/^(declined|removed|lost|not selected)$/i.test(s(r.status)); }); }
function estsOf(pid){ var seen = {}, out = []; arr(W._gcEstimatesState).concat(arr(C().estimates)).forEach(function(e){ if (!live(e) || pidOf(e) !== pid) return; var k = s(e.id); if (k && seen[k]) return; if (k) seen[k] = 1; out.push(e); }); return out; }
function schedOf(pid, a, b){ return arr(C().schedule).filter(function(x){ if (pidOf(x) !== pid || !live(x)) return false; var d = ymd(x.date || x.start || x.startDate), e = ymd(x.endDate) || d; return d && e >= a && d <= b; }); }
function signedJob(p){ return !!p && (p.contractSigned === true || /^signed$/i.test(s(p.contractStatus || p.signatureStatus))); }   /* patch FIELDSIMPLE's bidding() rule */
function bidding(p){ if (!p || signedJob(p)) return false; var st = low(p.stage || p.status); return !st || /bid|estimat|lead|prospect|proposal|quote|pending|new|site visit/.test(st); }
function finished(p){ try { if (W._gcCloseout && W._gcCloseout.finished) return !!W._gcCloseout.finished(p); } catch (e) {} return /complete|closed|done|finished/i.test(s(p.status || p.stage)); }
var APL = null;   /* patch HOMEAPPR: the approvals while Home is being drawn (every job asks) */
function apprList(){ if (APL) return APL; try { return arr(FLD() && FLD().approvals ? FLD().approvals() : []); } catch (e) { return []; } }
function apprFor(p){ var L = apprList(), n = low(p.name), po = low(p.autoPO || p.po); return L.filter(function(x){ var t = low(x.title + ' ' + x.sub); return (n && t.indexOf(n) >= 0) || (po && po.length > 3 && t.indexOf(po) >= 0); }); }
function dayOf(pid){ try { return FLD() && FLD().day ? FLD().day(pid) || {} : {}; } catch (e) { return {}; } }
function ccOn(){ return !!(W._gcCostCodes && typeof W._gcCostCodes.report === 'function'); }
function ccRep(p){ if (!ccOn()) return null; try { if (W._gcCostCodes.canJob && !W._gcCostCodes.canJob(p)) return null; var r = W._gcCostCodes.report(p.id); if (r && !r.flag && !(r.total && num(r.total.budget) > 0)) return null; return r; } catch (e) { warn(e); return null; } }   /* no sold-estimate budget yet → "No budget" (never a false "On budget") */
function nextInv(pid){ try { return W._gcX12 && W._gcX12.nextInvoice ? W._gcX12.nextInvoice(pid) : null; } catch (e) { return null; } }
function pct(p){ var v = p.pct != null && s(p.pct) !== '' ? p.pct : p.progress; return v != null && s(v) !== '' ? Math.max(0, Math.min(100, num(v))) : null; }

/* ═════ ▶ what this job needs next (most urgent first) ═════ */
function nexts(p){ var L = nextsAll(p); return noCo() ? L.filter(function(x){ return !MONEY_K.test(x.k); }) : L; }
var MONEY_K = /^(cc|co|coprice|inv|draw|est|send|sign)$/;   /* patch APMJOBSCREENS: not for an Assistant PM / superintendent */
function noScreen(k){ return noCo() && /^(cc|inv)$/.test(k); }
function nextsAll(p){
  var pid = s(p.id), t = today(), out = [];
  var add = function(k, ic, tx, sub, tone, go){ out.push({ k: k, ic: ic, t: tx, sub: sub || '', tone: tone || 'b', go: go }); };
  var ap = apprFor(p).filter(function(x){ return !/^mat:/.test(s(x.id)); }); if (ap.length) add('appr', '✅', ap.length + ' approval' + (ap.length === 1 ? '' : 's') + ' waiting on you', s(ap[0].title), 'r', 'appr');
  var mp = matsOf(p).filter(function(m){ return /pending_pm/.test(s(m.status)); }); if (mp.length) add('mat', '📦', 'Approve materials (' + mp.length + ')', s(mp[0].item) + (mp[0].neededBy ? ' — by ' + dt(mp[0].neededBy) : ''), 'r', 'mat:' + s(mp[0].id));
  if (bidding(p)) {
    var es = estsOf(pid);
    if (!es.length) add('est', '📐', 'Make the estimate', 'Template, paste their text, or upload a paper', 'o', 'est');
    else if (!es.some(function(e){ return /sent|submitted|won|signed|accepted|approved/i.test(s(e.status)); })) add('send', '📤', 'Send the estimate', s(es[0].name || es[0].title) || 'Estimate', 'o', 'sheet:est');
    else add('sign', '✍️', 'Get the contract signed', 'The estimate is out — follow up and get it signed', 'o', 'sheet:est');
  } else if (!finished(p)) {
    var wk = schedOf(pid, t, addDays(7)); if (!wk.length) add('work', '🛠', 'Schedule the next work', 'Nothing on this job in the next 7 days', 'o', 'work');
    var tw = schedOf(pid, t, t), dy = dayOf(pid); if (tw.length && !dy.started && !dy.ended) add('log', '📒', 'Today\'s daily log', s(tw[0].title || tw[0].task) || 'Work today', 'b', 'log');
    var cn = cosOf(pid).filter(coPriceless); if (cn.length) add('coprice', '💲', cn.length + ' change order' + (cn.length === 1 ? ' needs' : 's need') + ' a price', s(cn[0].desc), 'r', cn.length === 1 ? 'coprice:' + s(cn[0].id) : 'sheet:co');   /* patch APMCO */
    var cw = cosOf(pid).filter(coWaiting); if (cw.length) add('co', '🔁', cw.length + ' change order' + (cw.length === 1 ? '' : 's') + ' waiting on a signature', s(cw[0].desc || cw[0].title), 'o', 'sheet:co');
    var ro = rfisOf(p).filter(rfiOpen); if (ro.length) { var late = ro.filter(function(r){ return ymd(r.due) && ymd(r.due) < t; }).length; add('rfi', '❓', ro.length + ' open RFI' + (ro.length === 1 ? '' : 's') + (late ? ' (' + late + ' late)' : ''), s(ro[0].subject), late ? 'r' : 'b', 'sheet:rfi'); }
    var rep = ccRep(p); if (rep && rep.flag === 'red') add('cc', '💲', 'Over budget on ' + (rep.reds || 1) + ' cost code' + (rep.reds === 1 ? '' : 's'), 'Tap to see which', 'r', 'sheet:cc');
    var po = punchOf(pid).filter(punchOpen), pc = pct(p); if (po.length && (pc == null || pc >= 80 || /punch|final|walk/i.test(s(p.stage || p.status)))) add('punch', '☐', po.length + ' punch item' + (po.length === 1 ? '' : 's') + ' left', s(po[0].item || po[0].text || po[0].title), 'b', 'sheet:punch');
    var ni = nextInv(pid); if (ni && pc != null && pc > 0 && !invsOf(pid).some(function(i){ return /draft/i.test(s(i.status)); })) add('draw', '💵', 'Ask for the next draw', s(ni.desc) + ' — ' + usd(ni.amt), 'b', 'sheet:inv');
  } else {
    add('close', '📦', 'Send the closeout papers', 'Warranty · lien waivers · O&M — what is on file, what is missing', 'b', 'closeout');
    var pf = punchOf(pid).filter(punchOpen); if (pf.length) add('punch', '☐', pf.length + ' punch item' + (pf.length === 1 ? '' : 's') + ' still open', '', 'o', 'sheet:punch');
  }
  return out;
}

/* ═════ the rows of "This job" ═════ */
function rows(p){ var L = rowsAll(p); return noCo() ? L.filter(function(x){ return x.k === 'est' || !MONEY_K.test(x.k); }).map(function(x){ return x.k === 'est' ? { k: 'est', ic: '📐', l: 'Plans', sub: 'PlanBuilder plans of this job', tone: '' } : x; }) : L; }
function rowsAll(p){
  var pid = s(p.id), R = [];
  var rep = ccRep(p);
  R.push({ k: 'cc', ic: '💲', l: 'Budget', sub: !ccOn() ? 'Cost codes are not turned on yet' : !rep ? 'No budget for this job yet' : rep.flag === 'red' ? 'Over budget on ' + rep.reds + ' code' + (rep.reds === 1 ? '' : 's') : rep.flag === 'amber' ? 'Watch ' + rep.ambers + ' code' + (rep.ambers === 1 ? '' : 's') : 'On budget' + (rep.total && rep.total.pctUsed != null ? ' · ' + rep.total.pctUsed + '% used' : ''), tone: rep ? (rep.flag === 'red' ? 'r' : rep.flag === 'amber' ? 'o' : 'g') : '' });
  var cs = cosOf(pid), cw = cs.filter(coWaiting).length;
  R.push({ k: 'co', ic: '🔁', l: 'Change orders', sub: cs.length ? cs.length + ' on this job' + (cw ? ' · ' + cw + ' waiting on a signature' : '') : 'None yet', tone: cw ? 'o' : '' });
  var sb = subsOf(p), mt = matsOf(p), mp = mt.filter(function(m){ return /pending_pm/.test(s(m.status)); }).length;
  R.push({ k: 'subs', ic: '🔨', l: 'Subs & materials', sub: (sb.length ? sb.length + ' sub' + (sb.length === 1 ? '' : 's') : 'No subs yet') + (mt.length ? ' · ' + mt.length + ' material request' + (mt.length === 1 ? '' : 's') : '') + (mp ? ' · ' + mp + ' to approve' : ''), tone: mp ? 'r' : '' });
  var iv = invsOf(pid), un = iv.filter(function(i){ return !/paid/i.test(s(i.status)); }).length;
  R.push({ k: 'inv', ic: '💵', l: 'Invoices & draws', sub: iv.length ? iv.length + ' invoice' + (iv.length === 1 ? '' : 's') + (un ? ' · ' + un + ' not paid yet' : ' · all paid') : 'Nothing billed yet', tone: '' });
  var rf = rfisOf(p), ro = rf.filter(rfiOpen).length, rl = rf.filter(function(r){ return rfiOpen(r) && ymd(r.due) && ymd(r.due) < today(); }).length;
  R.push({ k: 'rfi', ic: '❓', l: 'RFIs & submittals', sub: (rf.length ? rf.length + ' RFI' + (rf.length === 1 ? '' : 's') + (ro ? ' · ' + ro + ' open' : ' · all answered') : 'No RFIs') + (W._gcSubmittals ? ' · submittals' : ''), tone: rl ? 'r' : ro ? 'o' : '' });
  var pu = punchOf(pid), po = pu.filter(punchOpen).length;
  R.push({ k: 'punch', ic: '☐', l: 'Punch & closeout', sub: (pu.length ? po + ' open · ' + (pu.length - po) + ' done' : 'No punch items') + (finished(p) ? ' · ready for closeout' : ''), tone: po && finished(p) ? 'o' : '' });
  var es = estsOf(pid);
  R.push({ k: 'est', ic: '📐', l: 'Estimate & plans', sub: es.length ? es.length + ' estimate' + (es.length === 1 ? '' : 's') + ' · ' + (s(es[0].status) || 'draft') : 'No estimate yet', tone: '' });
  return R;
}

/* ═════ look ═════ */
function css(){
  if (D.getElementById('gc-pj-css')) return;
  var st = D.createElement('style'); st.id = 'gc-pj-css';
  st.textContent = [
    '.gc-pj-box{margin:12px 0;font-family:Inter,-apple-system,sans-serif;color:#111827}',
    '.gc-pj-h{display:flex;align-items:center;gap:8px;margin:14px 2px 8px;font:800 12px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#4b5563}',
    '.gc-pj-h .x{margin-left:auto;text-transform:none;letter-spacing:0;font-weight:700;color:#2563eb;background:none;border:0;font-size:13px;cursor:pointer;padding:6px 2px}',
    '.gc-pj-n{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;text-align:left;background:#fff;border:1px solid #e5e7eb;border-left:5px solid #2563eb;border-radius:14px;padding:13px 12px;margin:0 0 8px;min-height:60px;cursor:pointer;font-family:inherit;color:#111827}',
    '.gc-pj-n.r{border-left-color:#dc2626}.gc-pj-n.o{border-left-color:#d97706}.gc-pj-n.g{border-left-color:#16a34a}',
    '.gc-pj-n .e{font-size:24px;line-height:1;width:30px;text-align:center;flex:none}.gc-pj-n .t{flex:1;min-width:0}.gc-pj-n b{display:block;font-size:15.5px;line-height:1.25}',
    '.gc-pj-n small{display:block;color:#6b7280;font-size:12.5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gc-pj-n .go{color:#9ca3af;font-size:20px;flex:none}',
    '.gc-pj-none{background:#f0fdf4;border:1px solid #bbf7d0;color:#166534;border-radius:14px;padding:12px;font:600 14px Inter,sans-serif}',
    '.gc-pj-rows{background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden}',
    '.gc-pj-r{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:#fff;border:0;border-bottom:1px solid #f1f5f9;padding:13px 12px;min-height:58px;cursor:pointer;font-family:inherit;color:#111827}',
    '.gc-pj-r:last-child{border-bottom:0}.gc-pj-r .e{font-size:22px;width:28px;text-align:center;flex:none}.gc-pj-r .t{flex:1;min-width:0}.gc-pj-r b{display:block;font-size:15.5px}',
    '.gc-pj-r small{display:block;color:#6b7280;font-size:12.5px;margin-top:2px}.gc-pj-r .d{width:10px;height:10px;border-radius:50%;flex:none;background:transparent}',
    '.gc-pj-r .d.r{background:#dc2626}.gc-pj-r .d.o{background:#d97706}.gc-pj-r .d.g{background:#16a34a}.gc-pj-r .go{color:#9ca3af;font-size:20px}',
    '.gc-pj-hj{display:block;width:100%;box-sizing:border-box;text-align:left;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px;margin:0 0 8px;cursor:pointer;font-family:inherit;color:#111827}',
    '.gc-pj-hj b{display:block;font-size:15.5px}.gc-pj-hj .a{display:flex;align-items:center;gap:8px;margin-top:6px;font:600 13.5px Inter,sans-serif}.gc-pj-hj .a i{font-style:normal;width:8px;height:8px;border-radius:50%;background:#2563eb;flex:none}',
    '.gc-pj-hj .a i.r{background:#dc2626}.gc-pj-hj .a i.o{background:#d97706}.gc-pj-hj .a i.g{background:#16a34a}.gc-pj-hj small{color:#6b7280;font-size:12px}',
    /* the phone screen */
    '.gc-pj-sh{position:fixed;left:0;right:0;top:0;bottom:var(--gc-pu-tabs,0px);z-index:100090;background:#f8fafc;display:flex;flex-direction:column;font-family:Inter,-apple-system,sans-serif;color:#111827}',
    '.gc-pj-sh .hd{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top,0px) + 10px) 14px 10px;background:#fff;border-bottom:1px solid #e5e7eb}',
    '.gc-pj-sh .hd .bk{background:#f3f4f6;border:0;border-radius:10px;min-height:40px;padding:0 12px;font:700 14px Inter,sans-serif;color:#111827;cursor:pointer}',
    '.gc-pj-sh .hd h3{flex:1;margin:0;font:800 17px Inter,sans-serif;line-height:1.2;min-width:0}.gc-pj-sh .hd h3 small{display:block;font:500 12.5px Inter,sans-serif;color:#6b7280;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.gc-pj-sh .bd{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 14px 20px}',
    '.gc-pj-sh .ft{display:flex;flex-wrap:wrap;gap:8px;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1px solid #e5e7eb}',
    '.gc-pj-b{flex:1 1 45%;min-height:50px;border-radius:12px;border:1px solid #d1d5db;background:#fff;color:#111827;font:800 14.5px Inter,sans-serif;cursor:pointer;padding:8px 10px}',
    '.gc-pj-b.pri{background:#2563eb;border-color:#2563eb;color:#fff}.gc-pj-b.full{flex-basis:100%}.gc-pj-b[disabled]{opacity:.55}',
    '.gc-pj-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:12px;margin:0 0 10px}',
    '.gc-pj-card b{font-size:15px}.gc-pj-card .m{color:#6b7280;font-size:12.5px;margin-top:3px;line-height:1.35}.gc-pj-card .top{display:flex;align-items:flex-start;gap:8px}.gc-pj-card .top .t{flex:1;min-width:0}',
    '.gc-pj-chip{display:inline-block;border-radius:999px;padding:3px 9px;font:800 11.5px Inter,sans-serif;background:#f3f4f6;color:#374151;white-space:nowrap}',
    '.gc-pj-chip.r{background:#fee2e2;color:#991b1b}.gc-pj-chip.o{background:#fef3c7;color:#92400e}.gc-pj-chip.g{background:#dcfce7;color:#166534}.gc-pj-chip.b{background:#dbeafe;color:#1e40af}',
    '.gc-pj-amt{font:800 15px Inter,sans-serif;white-space:nowrap}',
    '.gc-pj-sec{margin:16px 2px 8px;font:800 11.5px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#6b7280}',
    '.gc-pj-big{display:flex;gap:8px;margin:0 0 10px}.gc-pj-big>div{flex:1;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px;text-align:center}.gc-pj-big b{display:block;font-size:19px}.gc-pj-big span{color:#6b7280;font-size:11.5px}',
    '.gc-pj-bar{height:8px;background:#f1f5f9;border-radius:6px;overflow:hidden;margin-top:8px}.gc-pj-bar i{display:block;height:100%;background:#16a34a}.gc-pj-bar i.o{background:#d97706}.gc-pj-bar i.r{background:#dc2626}',
    '.gc-pj-empty{color:#6b7280;font-size:13.5px;padding:8px 2px;line-height:1.4}',
    '.gc-pj-sm{display:inline-flex;align-items:center;gap:4px;min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #d1d5db;background:#fff;font:700 13.5px Inter,sans-serif;color:#111827;text-decoration:none;cursor:pointer;margin:8px 8px 0 0}',
    '.gc-pj-sm.pri{background:#2563eb;color:#fff;border-color:#2563eb}',
    '.gc-pj-co [data-pmco-card],.gc-pj-co [data-pmco-card] div,.gc-pj-co [data-pmco-card] li{font-size:14px!important;line-height:1.45}.gc-pj-co [data-pmco-banner]{font-size:16px!important}.gc-pj-co [data-pmco-paidnote]{font-size:13px!important;color:#4b5563!important}.gc-pj-co [data-pmco-list],.gc-pj-co [data-pmco-papers]{columns:1!important}.gc-pj-co [data-pmco]{min-height:48px;flex:1 1 100%;font-size:16px!important}',   /* patch CLOSEPHONE */
    '.gc-pj-f label{display:block;font:700 13px Inter,sans-serif;margin:12px 2px 5px;color:#374151}.gc-pj-f input,.gc-pj-f textarea,.gc-pj-f select{width:100%;box-sizing:border-box;font:16px Inter,sans-serif;padding:11px 12px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827}',
    '.gc-pj-f .note{color:#6b7280;font-size:12.5px;margin:8px 2px;line-height:1.4}.gc-pj-st{display:none;margin:10px 2px;font:600 13.5px Inter,sans-serif;color:#166534}.gc-pj-st.on{display:block}.gc-pj-st.warn{color:#b45309}',
    '@media (min-width:700px){.gc-pj-sh{left:auto;width:480px;box-shadow:-8px 0 30px rgba(15,23,42,.18)}}',
    '.gc-pj-desk{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;margin:12px 0}.gc-pj-desk .gc-pj-h{margin:0 0 8px}',
    '.gc-pj-mv{position:fixed;left:16px;bottom:calc(var(--gc-pu-tabs,0px) + 16px);z-index:100080;background:#fff;color:#111827;border:1px solid #e5e7eb;border-left:4px solid #2563eb;box-shadow:0 6px 18px rgba(15,23,42,.15);border-radius:12px;padding:10px 12px;font:13.5px Inter,sans-serif;max-width:min(420px,calc(100% - 32px));display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.gc-pj-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--gc-pu-tabs,0px) + 16px);z-index:100099;background:#fff;color:#111827;border:1px solid #e5e7eb;box-shadow:0 6px 20px rgba(15,23,42,.18);padding:10px 14px;border-radius:12px;font:600 13.5px Inter,sans-serif;max-width:calc(100% - 32px)}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}
function toast(m){ try { css(); var t = D.createElement('div'); t.className = 'gc-pj-toast'; t.setAttribute('role', 'status'); t.textContent = m; D.body.appendChild(t); setTimeout(function(){ try { t.remove(); } catch (e) {} }, 3500); } catch (e) {} }
function nHtml(x, pid){ return '<button type="button" class="gc-pj-n ' + esc(x.tone) + '" data-pj="' + esc(x.go) + '" data-pid="' + esc(pid) + '" data-pj-k="' + esc(x.k) + '"><span class="e">' + x.ic + '</span><span class="t"><b>' + esc(x.t) + '</b>' + (x.sub ? '<small>' + esc(x.sub) + '</small>' : '') + '</span><span class="go">›</span></button>'; }
function nextHtml(p){
  var L = nexts(p), pid = s(p.id), ex = OPEN_ALL[pid];
  return '<div class="gc-pj-box gc-pj-next" data-pj-next="' + esc(pid) + '"><div class="gc-pj-h">▶ Next up' + (L.length > 3 ? '<button type="button" class="x" data-pj="more" data-pid="' + esc(pid) + '">' + (ex ? 'Show less' : 'All ' + L.length + ' ›') + '</button>' : '') + '</div>' +
    (L.length ? (ex ? L : L.slice(0, 3)).map(function(x){ return nHtml(x, pid); }).join('') : '<div class="gc-pj-none">✓ Nothing waiting on this job right now.</div>') + '</div>';
}
function rowsHtml(p){
  var pid = s(p.id);
  return '<div class="gc-pj-box gc-pj-this" data-pj-this="' + esc(pid) + '"><div class="gc-pj-h">🗂 This job</div><div class="gc-pj-rows">' + rows(p).map(function(r){
    return '<button type="button" class="gc-pj-r" data-pj="sheet:' + r.k + '" data-pid="' + esc(pid) + '"><span class="e">' + r.ic + '</span><span class="t"><b>' + esc(r.l) + '</b><small>' + esc(r.sub) + '</small></span><span class="d ' + esc(r.tone) + '"></span><span class="go">›</span></button>'; }).join('') + '</div></div>';
}
function homeHtml(){
  var J = myJobs(), L; APL = apprList();
  try { L = J.map(function(p){ var n = nexts(p); return { p: p, n: n, w: n.length ? ({ r: 0, o: 1, b: 2, g: 3 })[n[0].tone] : 9 }; }).sort(function(a, b){ return a.w - b.w; }); } finally { APL = null; }
  var shown = L.slice(0, 4);
  return '<div class="gc-pj-box gc-pj-home" data-pj-home="1"><div class="fh-sec gc-pj-h"><span>🧰 My jobs — what\'s next</span>' + (L.length > shown.length ? '<button type="button" class="x" data-fa="alljobs">All ' + L.length + ' ›</button>' : '') + '</div>' +
    (shown.length ? shown.map(function(x){ var a = x.n[0];
      return '<button type="button" class="gc-pj-hj" data-fa="open" data-pid="' + esc(x.p.id) + '"><b>' + esc(x.p.name || x.p.address) + '</b>' +
        (a ? '<span class="a"><i class="' + esc(a.tone) + '"></i>' + a.ic + ' ' + esc(a.t) + (x.n.length > 1 ? ' <small>+' + (x.n.length - 1) + ' more</small>' : '') + '</span>' : '<span class="a"><i class="g"></i>✓ Nothing waiting</span>') + '</button>'; }).join('')
      : '<div class="gc-pj-empty">' + (W._gcDataLoaded && !W._gcDataLoaded() ? '⏳ Loading your jobs…' : 'No open jobs for you right now.') + '</div>') + '</div>';
}

/* ═════ paint: after patch FIELDSIMPLE's own look at the page (its hook — no timer, no observer of our own) ═════ */
var OPEN_ALL = {};
function refs(p){ var c = C(); var ap = 0; try { ap = typeof W._gcApprovalCount === 'function' ? +W._gcApprovalCount() || 0 : 0; } catch (e) {} return [p, c.projects, c.changeOrders, c.invoices, c.punch, c.schedule, c.estimates, W._gcEstimatesState, ap, today(), !!W._gcCostCodes, !!W._gcSubmittals, OPEN_ALL[s(p && p.id)] ? 1 : 0, noCo()]; }
function sameRefs(a, b){ if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
function paintJob(force){
  var box = D.querySelector('#_gcJobDash .gc-fs-job[data-fs-pid]'); if (!box) return;
  var pid = s(box.getAttribute('data-fs-pid')), p = proj(pid); if (!p) return;
  var R = refs(p), nx = box.querySelector(':scope > .gc-pj-next'), th = box.querySelector(':scope > .gc-pj-this');
  if (!force && nx && th && sameRefs(box.__pjRefs, R)) return;
  box.__pjRefs = R; css(); ST.paints++;
  var t = D.createElement('div'); t.innerHTML = nextHtml(p) + rowsHtml(p);
  var nNew = t.firstChild, tNew = t.lastChild;
  if (nx) nx.replaceWith(nNew); else { var main = box.querySelector(':scope > [data-fs-main="1"]'); box.insertBefore(nNew, main || null); }
  if (th) th.replaceWith(tNew); else { var j2 = box.querySelector(':scope > .gc-fs-jm2'); if (j2 && j2.nextSibling) box.insertBefore(tNew, j2.nextSibling); else box.appendChild(tNew); }
}
function paintHome(force){
  var root = D.querySelector('#_gcJobPick .gc-pmf'); if (!root) return;
  var c = C(), R = [c.projects, c.changeOrders, c.invoices, c.punch, c.schedule, c.estimates, today(), noCo()], ex = root.querySelector('.gc-pj-home');
  if (!force && ex && sameRefs(root.__pjRefs, R)) return;
  root.__pjRefs = R; css();
  var t = D.createElement('div'); t.innerHTML = homeHtml(); var nb = t.firstChild;
  if (ex) { ex.replaceWith(nb); return; }
  var at = null; Array.prototype.some.call(root.children, function(el){ if (el.classList.contains('fh-sec') && /my jobs|my active jobs/i.test(el.textContent || '')) { at = el; return true; } return false; });
  root.insertBefore(nb, at);
}
function paint(){ if (!on()) return; try { paintJob(); } catch (e) { warn(e); } try { paintHome(); } catch (e) { warn(e); } }

/* ═════ the phone screens ═════ */
function closeSheet(){ var o = D.getElementById('gc-pj-sh'); if (o) o.remove(); }
function payAppWins(p){ try { return !!(W._gcPayApps && W._gcPayTerms && /pay app/.test(s(W._gcPayTerms.contractWins(p)))); } catch (e) { return false; } }   /* patch PAYAPPINV: billed with pay applications: the schedule never bills it a second time */
function frame(title, sub, body, foot){
  css(); closeSheet();
  var o = D.createElement('div'); o.id = 'gc-pj-sh'; o.className = 'gc-pj-sh'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', title);
  o.innerHTML = '<div class="hd"><button type="button" class="bk" data-pj-x>‹ Back</button><h3>' + esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</h3></div><div class="bd">' + body + '</div>' + (foot ? '<div class="ft">' + foot + '</div>' : '');
  D.body.appendChild(o);
  if (o.querySelector('[data-pap-host]') && W._gcPayApps) try { W._gcPayApps.paint(); } catch (e) { warn(e); }   /* patch PAYAPPINV */
  if (o.querySelector('[data-pmco-pid]')) try { W._gcPmCloseout.paint(false); } catch (e) { warn(e); }   /* patch CLOSENOW: the closeout card with the page, not a second later */
  return o;
}
function btn(go, label, pid, cls, extra){ return '<button type="button" class="gc-pj-b ' + (cls || '') + '" data-pj="' + esc(go) + '" data-pid="' + esc(pid) + '"' + (extra || '') + '>' + label + '</button>'; }
function chip(t, tone){ return '<span class="gc-pj-chip ' + (tone || '') + '">' + esc(t) + '</span>'; }
function statTone(st){ st = low(st); return /paid|approv|signed|accept|answered|done|won|complete/.test(st) ? 'g' : /overdue|late|declin|reject/.test(st) ? 'r' : /sent|submitted|pending|wait|open|draft|review/.test(st) ? 'o' : ''; }
function dt(v){ var d = ymd(v), x = s(v); if (!d) return ''; try { return new Date(/T\d\d:\d\d/.test(x) && !/T00:00:00(\.0+)?Z$/.test(x) && Date.parse(x) ? x : d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch (e) { return d; } }
function digits(v){ return s(v).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); }

function posOf(pid, extra){ var L = []; try { L = arr(W._gcEstin && W._gcEstin.pos ? W._gcEstin.pos(pid) : []); } catch (e) {} arr(extra).forEach(function(x){ if (!L.some(function(y){ return s(y.id) === s(x.id); })) L.push(x); }); return L.filter(live); }
function posHtml(pid, extra){
  var L = posOf(pid, extra); if (!L.length) return '';
  return '<div class="gc-pj-sec">Supplier orders (' + L.length + ')</div>' + L.map(function(po){ var st = s(po.status) === 'waiting' ? 'Waiting in Approvals' : s(po.status) === 'needs-supplier' ? 'Needs a supplier e-mail' : s(po.status) || 'draft';
    return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(po.poNo) + ' · ' + esc(po.supplier) + '</b><div class="m">' + arr(po.items).slice(0, 4).map(function(i){ return esc(i.desc) + ' — ' + esc(i.qty) + ' ' + esc(i.unit); }).join('<br>') + (arr(po.items).length > 4 ? '<br>+ ' + (arr(po.items).length - 4) + ' more' : '') + '</div></div>' + chip(st, /approv|sent/i.test(st) ? 'g' : 'o') + '</div></div>'; }).join('');
}
var SHEETS = {
  /* 💲 Budget (patch COSTCODES' report when it is on this build) */
  cc: function(p){
    var pid = s(p.id), rep = ccRep(p), money = costMoney(), h = '';
    if (!ccOn()) h = '<div class="gc-pj-card"><b>Cost codes are not turned on yet</b><div class="m">When the cost-codes update is on, this shows each cost code of the job — on budget, getting close, or over — from the sold estimate, approved change orders, awarded subs and receipts.</div></div>';
    else if (!rep) h = '<div class="gc-pj-card"><b>No budget for this job yet</b><div class="m">The budget comes from the sold estimate. Once the estimate is marked sold, the cost codes show here.</div></div>';
    else {
      var t = rep.total || {}, tone = rep.flag === 'red' ? 'r' : rep.flag === 'amber' ? 'o' : 'g', pu = t.pctUsed;
      h += '<div class="gc-pj-card"><div class="top"><div class="t"><b style="font-size:18px">' + (rep.flag === 'red' ? '🔴 Over budget' : rep.flag === 'amber' ? '🟠 Getting close' : '🟢 On budget') + '</b><div class="m">' + (pu != null ? pu + '% of the budget used' : 'No budget amounts yet') + (rep.pct != null ? ' · job ' + rep.pct + '% complete' : '') + '</div></div></div>' +
        (pu != null ? '<div class="gc-pj-bar"><i class="' + (tone === 'g' ? '' : tone) + '" style="width:' + Math.min(100, Math.max(2, pu)) + '%"></i></div>' : '') + '</div>';
      if (money) h += '<div class="gc-pj-big"><div><b>' + usd(t.budget) + '</b><span>Budget</span></div><div><b>' + usd(t.exposure) + '</b><span>Spent + owed</span></div><div><b>' + usd(t.remaining) + '</b><span>Left</span></div></div>';
      var codes = arr(rep.codes).filter(function(b){ return b.code; });
      var flagged = codes.filter(function(b){ return b.flag; }), okc = codes.filter(function(b){ return !b.flag; });
      var line = function(b){ var tn = b.flag === 'red' ? 'r' : b.flag === 'amber' ? 'o' : 'g'; return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(b.code) + ' · ' + esc(b.name) + '</b><div class="m">' + (b.pctUsed != null ? b.pctUsed + '% used' : 'no budget') + (b.why ? ' — ' + esc(b.why) : '') + (money ? '<br>' + usd(b.exposure) + ' of ' + usd(b.budget) : '') + '</div></div>' + chip(b.flag === 'red' ? 'Over' : b.flag === 'amber' ? 'Watch' : 'OK', tn) + '</div>' + (b.pctUsed != null ? '<div class="gc-pj-bar"><i class="' + (tn === 'g' ? '' : tn) + '" style="width:' + Math.min(100, Math.max(2, b.pctUsed)) + '%"></i></div>' : '') + '</div>'; };
      h += flagged.length ? '<div class="gc-pj-sec">Needs a look (' + flagged.length + ')</div>' + flagged.map(line).join('') : '<div class="gc-pj-none">✓ No cost code is over budget or close to it.</div>';
      if (okc.length) h += '<div class="gc-pj-sec">On budget (' + okc.length + ')</div>' + okc.map(line).join('');
      if (arr(rep.notes).length) h += '<div class="gc-pj-sec">To fix</div>' + arr(rep.notes).map(function(n){ return '<div class="gc-pj-card"><div class="m">' + esc(n) + '</div></div>'; }).join('');
      if (!money) h += '<div class="gc-pj-empty">Dollar amounts stay on the office computer — the phone shows how much of each budget is used.</div>';
    }
    return frame('💲 Budget', p.name, h, money && ccOn() ? btn('ccfull', '📊 Full cost report', pid, 'full') : '');
  },
  /* 🔁 Change orders */
  co: function(p){
    var usd = function(n){ return noCo() ? '' : usd0(n); };   /* patch COSEND: an APM sees no amounts */
    var pid = s(p.id), L = cosOf(pid).sort(function(a, b){ return s(b.date || b.createdAt) < s(a.date || a.createdAt) ? -1 : 1; }), wait = L.filter(coWaiting);
    var tot = L.filter(function(c){ return /approv|signed|accept/i.test(s(c.status)); }).reduce(function(a, c){ return a + num(c.amt != null ? c.amt : c.amount); }, 0);
    var h = (L.length ? '<div class="gc-pj-big"><div><b>' + L.length + '</b><span>Change orders</span></div><div><b>' + wait.length + '</b><span>Waiting to sign</span></div>' + (noCo() ? '' : '<div><b>' + usd(tot) + '</b><span>Approved</span></div>') + '</div>' : '') +
      (L.length ? L.map(function(c){ var st = s(c.status) || 'pending', ph = W._gcCoWaits && W._gcCoWaits(c);
        return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + (s(c.num || c.coNum || c.number) ? esc(c.num || c.coNum || c.number) + ' · ' : '') + esc(s(c.desc || c.description || c.title) || 'Change order') + '</b><div class="m">' + esc([dt(c.date || c.createdAt), s(c.by)].filter(Boolean).join(' · ')) + '</div></div><span class="gc-pj-amt">' + usd(c.amt != null ? c.amt : c.amount) + '</span></div><div style="margin-top:6px">' + (coPriceless(c) ? chip('Price needed', 'r') : chip(st, statTone(st))) + (ph ? ' ' + chip('Not with the customer yet', 'o') : '') + '</div>' +
          (ph ? '<button type="button" class="gc-pj-sm" data-pj="coproof:' + esc(c.id) + '" data-pid="' + esc(pid) + '">📷 ' + (s(c.proofReason) || s(c.reason) ? 'Add a photo' : 'Say why and add a photo') + ' to send it</button>' : '') +
          (coPriceless(c) && !noCo() ? '<button type="button" class="gc-pj-sm pri" data-pj="coprice:' + esc(c.id) + '" data-pid="' + esc(pid) + '">💲 Put in the price</button>' : '') +   /* patch APMCO */
          (coWaiting(c) ? '<button type="button" class="gc-pj-sm pri" data-pj="cosign" data-pid="' + esc(pid) + '">✍️ Sign it on the phone</button>' : '') + '</div>'; }).join('') : '<div class="gc-pj-empty">No change orders on this job yet.</div>') +
      '<div class="gc-pj-empty">A change order needs the customer\'s signature before the work — sign it with them on the phone, or it goes to their portal after ✅ Approvals.</div>';
    return frame('🔁 Change orders', p.name, h, btn('co', '＋ New change order', pid, 'pri full'));
  },
  /* 🔨 Subs & materials */
  subs: function(p, extraPo){
    var pid = s(p.id), S0 = subsOf(p), M = matsOf(p).sort(function(a, b){ return s(b.at) < s(a.at) ? -1 : 1; }), dir = arr(C().subs);
    var phoneOf = function(r){ var d = dir.filter(function(x){ return (s(r.subId) && s(x.id) === s(r.subId)) || (s(r.name) && low(x.name || x.company) === low(r.name)); })[0]; return digits(s(r.phone) || s(d && (d.phone || d.cell || d.mobile))); };
    var h = '<div class="gc-pj-sec">Subs on this job (' + S0.length + ')</div>' + (S0.length ? S0.map(function(r){ var ph = phoneOf(r);
        return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(s(r.name || r.company) || 'Sub') + '</b><div class="m">' + esc(s(r.trade) || 'Trade not set') + '</div></div>' + chip(s(r.status) || 'invited', statTone(r.status)) + '</div>' +
          (ph.length >= 10 ? '<a class="gc-pj-sm" href="tel:' + esc(ph) + '">📞 Call</a><a class="gc-pj-sm" href="sms:' + esc(ph) + '">💬 Text</a>' : '') +
          '<button type="button" class="gc-pj-sm" data-pj="work" data-pid="' + esc(pid) + '">🛠 Schedule</button></div>'; }).join('') : '<div class="gc-pj-empty">No subs on this job yet.</div>') +
      '<div class="gc-pj-sec">Materials (' + M.length + ')</div>' + (M.length ? M.map(function(m){ var st = /pending_pm/.test(s(m.status)) ? 'Waiting for you' : s(m.status).replace(/_/g, ' ') || 'asked';
        return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(m.item) + (m.qty ? ' × ' + esc(m.qty) : '') + '</b><div class="m">' + esc([m.neededBy ? 'needed by ' + dt(m.neededBy) : '', s(m.by)].filter(Boolean).join(' · ')) + (m.note ? '<br>' + esc(m.note) : '') + '</div></div>' + chip(st, /pending_pm/.test(s(m.status)) ? 'r' : statTone(m.status)) + '</div>' +
          (/pending_pm/.test(s(m.status)) ? '<button type="button" class="gc-pj-sm pri" data-pj="mat:' + esc(m.id) + '" data-pid="' + esc(pid) + '">Approve / don\'t approve</button>' : '') + '</div>'; }).join('') : '<div class="gc-pj-empty">No material requests yet.</div>') +
      posHtml(pid, extraPo) +
      '<div class="gc-pj-empty">Prices and sub contract amounts stay on the office computer.</div>';
    return frame('🔨 Subs & materials', p.name, h, btn('sheet:order', '🚚 Order from the estimate', pid, 'pri full') + btn('work', '🛠 Schedule a sub / crew', pid) + btn('matadd', '📦 Ask for materials', pid));
  },
  /* 💵 Invoices & draws */
  inv: function(p, extra){
    var pid = s(p.id), L0 = invsOf(pid), L = L0.concat(arr(extra).filter(function(x){ return !L0.some(function(y){ return s(y.id) === s(x.id); }); })).sort(function(a, b){ return s(b.date) < s(a.date) ? -1 : 1; }), ni = nextInv(pid), pa = arr(p.payApps).filter(function(x){ return x && x.id && !x.removed; });
    var drafts = L.filter(function(i){ return /draft/i.test(s(i.status)); }), billed = L.filter(function(i){ return !/draft/i.test(s(i.status)); }).reduce(function(a, i){ return a + num(i.amt != null ? i.amt : i.amount); }, 0), paid = L.filter(function(i){ return /paid/i.test(s(i.status)); }).reduce(function(a, i){ return a + num(i.amt != null ? i.amt : i.amount); }, 0);
    var h = '<div class="gc-pj-big"><div><b>' + (ni ? usd(ni.contract) : usd(p.contract)) + '</b><span>Contract + COs</span></div><div><b>' + usd(billed) + '</b><span>Billed</span></div><div><b>' + usd(paid) + '</b><span>Paid</span></div></div>' +
      (drafts.length ? '<div class="gc-pj-card"><b>🕓 ' + drafts.length + ' draft invoice' + (drafts.length === 1 ? '' : 's') + ' waiting in ✅ Approvals</b><div class="m">' + esc(s(drafts[0].desc)) + ' — ' + usd(drafts[0].amt != null ? drafts[0].amt : drafts[0].amount) + '</div></div>' : '') +
      (ni && !drafts.length && !payAppWins(p) ? '<div class="gc-pj-card"><b>Next draw: ' + esc(ni.desc) + '</b><div class="m">' + usd(ni.amt) + ' from the payment schedule</div><button type="button" class="gc-pj-sm pri" data-pj="draw" data-pid="' + esc(pid) + '">💵 Ask for this draw</button></div>' : '') +
      '<div class="gc-pj-sec">Invoices (' + L.length + ')</div>' + (L.length ? L.map(function(i){ var st = s(i.status) || 'draft';
        return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + (s(i.num || i.number || i.invNum) ? '#' + esc(i.num || i.number || i.invNum) + ' · ' : '') + esc(s(i.desc || i.description) || 'Invoice') + '</b><div class="m">' + esc([dt(i.date), i.due ? 'due ' + dt(i.due) : ''].filter(Boolean).join(' · ')) + '</div></div><span class="gc-pj-amt">' + usd(i.amt != null ? i.amt : i.amount) + '</span></div><div style="margin-top:6px">' + chip(st, statTone(st)) + '</div></div>'; }).join('') : '<div class="gc-pj-empty">Nothing billed on this job yet.</div>') +
      '<div data-pap-host="' + esc(pid) + '"></div>' + (pa.length || (W._gcPayApps && W._gcPayApps.show(p)) ? '<div class="gc-pj-sec">Pay applications (' + pa.length + ')</div>' + pa.map(function(a){ var sd = W._gcPayApps ? W._gcPayApps.stand(p, a) : { t: s(a.status) || 'draft', k: a.status }; return '<div class="gc-pj-card"><div class="top"><div class="t"><b>Pay app #' + esc(a.n) + '</b><div class="m">' + esc(a.periodTo ? 'period to ' + dt(a.periodTo) : '') + '</div></div>' + chip(sd.t, statTone(sd.k)) + '</div></div>'; }).join('') +
        ((W._gcPayApps && W._gcPayApps.show(p)) ? '<button type="button" class="gc-pj-sm" data-pj="payapp" data-pid="' + esc(pid) + '">🏗 Pay app builder (easier on a tablet)</button>' : '') : '') +
      '<div class="gc-pj-empty">A draw you ask for is a draft — it goes through ✅ Approvals before the customer sees it.</div>';
    return frame('💵 Invoices & draws', p.name, h, payAppWins(p) ? '' : btn('draw', '💵 Ask for a draw', pid, 'pri full'));
  },
  /* ❓ RFIs & submittals */
  rfi: function(p){
    var pid = s(p.id), L = rfisOf(p).sort(function(a, b){ var x = rfiOpen(a) ? 0 : 1, y = rfiOpen(b) ? 0 : 1; return (x - y) || (s(b.at) < s(a.at) ? -1 : 1); }), t = today();
    var h = '<div class="gc-pj-sec">RFIs (' + L.length + ')</div>' + (L.length ? L.map(function(r){ var late = rfiOpen(r) && ymd(r.due) && ymd(r.due) < t, st = rfiOpen(r) ? (late ? 'Late' : 'Open') : (low(r.status) === 'closed' ? 'Closed' : 'Answered');
        return '<button type="button" class="gc-pj-card" style="display:block;width:100%;text-align:left;font-family:inherit;color:inherit;cursor:pointer" data-pj="rfiview:' + esc(r.id) + '" data-pid="' + esc(pid) + '"><div class="top"><div class="t"><b>' + (s(r.n) ? esc(r.n) + ' · ' : '') + esc(r.subject) + '</b><div class="m">' + esc([r.to ? 'to ' + s(r.to) : '', r.due ? 'answer by ' + dt(r.due) : '', s(r.by)].filter(Boolean).join(' · ')) + '</div></div>' + chip(st, late ? 'r' : rfiOpen(r) ? 'o' : 'g') + '</div></button>'; }).join('') : '<div class="gc-pj-empty">No RFIs on this job.</div>') +
      '<div class="gc-pj-sec">Submittals</div>' + (W._gcSubmittals && W._gcSubmittals.open ? '<button type="button" class="gc-pj-sm" data-pj="submittals" data-pid="' + esc(pid) + '">📑 Open the submittal log</button>' : '<div class="gc-pj-empty">The submittal log is not on this build yet.</div>');
    return frame('❓ RFIs & submittals', p.name, h, btn('rfinew', '＋ New RFI', pid, 'pri full'));
  },
  /* ☐ Punch & closeout */
  punch: function(p){
    /* patch CLOSEPHONE: the closeout card; only who may close the job out (its PM, an admin, the office) — it names money */
    var CO = W._gcPmCloseout, mayCo = false; try { var cm = CO && CO.me(); mayCo = !!cm && (cm.admin || cm.office || CO.core.closerPm(cm, p)); } catch (e) {}
    var co = mayCo ? '<div class="gc-pj-sec">Close out the job</div><span class="gc-pj-co" data-pmco-pid="' + esc(p.id) + '" style="display:block"></span>' : '', coUp = finished(p) || +p.pct >= 100;
    var pid = s(p.id), L = punchOf(pid), O = L.filter(punchOpen), Dn = L.filter(function(x){ return !punchOpen(x); });
    var item = function(x, open){ return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(s(x.item || x.text || x.title) || 'Punch item') + '</b><div class="m">' + esc([s(x.assignee), dt(x.date)].filter(Boolean).join(' · ')) + '</div></div>' +
      (W._gcPunch2 && W._gcPunch2.done && s(x.id) ? '<button type="button" class="gc-pj-sm' + (open ? ' pri' : '') + '" style="margin:0" data-pj="pdone:' + esc(x.id) + '" data-on="' + (open ? '1' : '0') + '" data-pid="' + esc(pid) + '">' + (open ? '✓ Done' : '↺ Reopen') + '</button>' : chip(open ? 'Open' : 'Done', open ? 'o' : 'g')) + '</div></div>'; };
    var h = '<div class="gc-pj-sec">Open (' + O.length + ')</div>' + (O.length ? O.map(function(x){ return item(x, true); }).join('') : '<div class="gc-pj-empty">No open punch items.</div>') +
      (Dn.length ? '<div class="gc-pj-sec">Done (' + Dn.length + ')</div>' + Dn.map(function(x){ return item(x, false); }).join('') : '') +
      '<div class="gc-pj-sec">Finish the job</div><div class="gc-pj-card"><button type="button" class="gc-pj-sm" data-pj="walk" data-pid="' + esc(pid) + '">🏁 Final walkthrough</button>' +
      (W._gcCloseout ? '<button type="button" class="gc-pj-sm" data-pj="closeout" data-pid="' + esc(pid) + '">📦 Closeout papers</button>' : '') + (W._gcWarranty && W._gcWarranty.open ? '<button type="button" class="gc-pj-sm" data-pj="warranty" data-pid="' + esc(pid) + '">🛡 Warranty</button>' : '') + '</div>';
    return frame('☐ Punch & closeout', p.name, coUp ? co + h : h + co, btn('punchadd', '＋ Punch item', pid, 'pri full'));
  },
  /* 📐 Estimate & plans (PlanBuilder's plans: read only) */
  est: function(p){
    var pid = s(p.id), E = estsOf(pid);
    if (noCo()) { var o1 = frame('📐 Plans', p.name, '<div data-pj-plans="' + esc(pid) + '"><div class="gc-pj-empty">⏳ Looking for PlanBuilder plans…</div></div>'); plansInto(o1, pid); return o1; }
    var h = '<div class="gc-pj-sec">Estimates (' + E.length + ')</div>' + (E.length ? E.map(function(e){ var st = s(e.status) || 'draft', tot = e.total != null ? e.total : e.grandTotal != null ? e.grandTotal : e.amount != null ? e.amount : e.totalCharge;   /* patch PJDAY */
        return '<div class="gc-pj-card"><div class="top"><div class="t"><b>' + esc(s(e.name || e.title) || 'Estimate') + '</b><div class="m">' + esc([dt(e.updatedAt || e.date || e.createdAt), s(e.source) === 'planbuilder' ? 'from PlanBuilder' : ''].filter(Boolean).join(' · ')) + '</div></div>' + (tot != null && s(tot) !== '' ? '<span class="gc-pj-amt">' + usd(tot) + '</span>' : '') + '</div><div style="margin-top:6px">' + chip(st, statTone(st)) + '</div>' +
          (W._gcEstPdf && W._gcEstPdf.openSend && s(e.id) ? '<button type="button" class="gc-pj-sm" data-pj="sendest:' + esc(e.id) + '" data-pid="' + esc(pid) + '">📤 Send to the customer</button>' : '') + '</div>'; }).join('') : '<div class="gc-pj-empty">No estimate on this job yet.</div>') +
      '<div class="gc-pj-sec">Plans & takeoff</div><div data-pj-plans="' + esc(pid) + '"><div class="gc-pj-empty">⏳ Looking for PlanBuilder plans…</div></div>' +
      (signedJob(p) ? '' : '<div class="gc-pj-empty">Getting it signed: ✍️ Sign on the phone with the customer, or send it — the proposal waits in ✅ Approvals before the customer sees it.</div>');
    var o = frame('📐 Estimate & plans', p.name, h, btn('est', '📐 New estimate', pid, 'pri') + btn('cosign', '✍️ Sign on the phone', pid));
    plansInto(o, pid);
    return o;
  }
};
/* 🚚 Order from the estimate — the sold estimate's material lines → one supplier PO DRAFT (patch ESTIN's own PO: gc_supplier_pos + the
   supplier_po card in ✅ Approvals). No prices on the phone, none in the supplier's e-mail; a blank quantity stays blank until typed. */
SHEETS.order = function(p){
  var pid = s(p.id), E = W._gcEstin, ol = null;
  try { ol = E && E.orderLines ? E.orderLines(pid) : null; } catch (e) { warn(e); }
  if (!ol) return frame('🚚 Order materials', p.name, '<div class="gc-pj-empty">Ordering is still loading — try again in a moment.</div>', btn('sheet:subs', '‹ Back', pid, 'full'));
  if (!ol.signed) return frame('🚚 Order materials', p.name, '<div class="gc-pj-card"><b>Nothing is ordered before the contract is signed</b><div class="m">Once the estimate or the job\'s contract is signed, its materials can be ordered here.</div></div>', btn('sheet:subs', '‹ Back', pid, 'full'));
  if (!ol.lines.length) return frame('🚚 Order materials', p.name, '<div class="gc-pj-card"><b>No material lines on the sold estimate</b><div class="m">' + esc(ol.est ? ol.est.name : '') + '</div></div>', btn('sheet:subs', '‹ Back', pid, 'full'));
  var SUP = []; try { SUP = arr(E.suppliers()); } catch (e) {}
  var pre = ol.supplier || '';
  var h = '<div class="gc-pj-card"><div class="m">From <b>' + esc(ol.est.name) + '</b>. Tick what to order and type how many. Prices stay in the office.</div></div><div class="gc-pj-f">' +
    ol.lines.map(function(l){ return '<div class="gc-pj-card" data-ol="' + l.i + '" style="display:flex;align-items:center;gap:10px"><input type="checkbox" data-ol-on aria-label="Order ' + esc(l.desc) + '" style="width:26px;height:26px;flex:none;-webkit-appearance:checkbox;appearance:auto;accent-color:#2563eb;padding:0;margin:0"><div style="flex:1;min-width:0"><b>' + esc(l.desc) + '</b><div class="m">' + esc([l.cat, l.sup].filter(Boolean).join(' · ')) + '</div></div>' +
      '<input data-ol-q inputmode="decimal" placeholder="enter qty" oninput="var c=this.parentNode.querySelector(\'[data-ol-on]\');if(c&&this.value.trim())c.checked=true" value="' + esc(l.qty) + '" style="width:92px;flex:none"><span class="m" style="width:36px;flex:none">' + esc(l.unit) + '</span></div>'; }).join('') +
    '<label for="gc-pj-sup">Supplier</label><select id="gc-pj-sup" data-ol-sup><option value="">— pick the supplier —</option>' + SUP.map(function(v){ return '<option value="' + esc(v.id || v.name) + '"' + (low(v.name) === low(pre) ? ' selected' : '') + '>' + esc(v.name) + (v.email ? '' : ' (no order e-mail yet)') + '</option>'; }).join('') + '</select>' +
    '<div class="note">This makes a PO DRAFT. It waits in ✅ Approvals — nothing goes to the supplier until it is approved, and the supplier sees items and quantities only.</div><div class="gc-pj-st" role="status"></div></div>';
  var o = frame('🚚 Order materials', p.name, h, btn('sheet:subs', '‹ Back', pid) + '<button type="button" class="gc-pj-b pri" data-pj-po>🚚 Make the PO draft</button>');
  o.querySelector('[data-pj-po]').addEventListener('click', function(){
    var picks = [], noQty = 0;
    Array.prototype.forEach.call(o.querySelectorAll('[data-ol]'), function(r){ if (!r.querySelector('[data-ol-on]').checked) return; var q = s(r.querySelector('[data-ol-q]').value); if (!(num(q) > 0)) { noQty++; return; } picks.push({ i: +r.getAttribute('data-ol'), qty: num(q) }); });
    if (noQty) { stat(o, 'Enter the quantity for ' + noQty + ' ticked item' + (noQty === 1 ? '' : 's') + '.', true); return; }
    if (!picks.length) { stat(o, 'Tick at least one item.', true); return; }
    var sv = s(o.querySelector('[data-ol-sup]').value); if (!sv) { stat(o, 'Pick the supplier.', true); return; }
    var b = this; b.disabled = true; b.textContent = 'Saving…';
    Promise.resolve(E.phonePO(pid, { estimateId: ol.est.id, picks: picks, supplier: sv, by: myName() })).then(function(r){
      if (!r || !r.ok) { b.disabled = false; b.textContent = '🚚 Make the PO draft'; stat(o, (r && r.error) || 'Not saved — try again.', true); return; }
      ST.saves.push('po'); toast('🚚 PO ' + r.po.poNo + ' draft made — it waits in ✅ Approvals.'); SHEETS.subs(proj(pid) || p, [r.po]); repaintSoon();
    }, function(e){ warn(e); b.disabled = false; b.textContent = '🚚 Make the PO draft'; stat(o, 'Not saved — try again.', true); });
  });
  return o;
};
/* PlanBuilder's plans for the job — names, rooms, quantities (no costs on the phone) */
function plansInto(o, pid){
  var box = o.querySelector('[data-pj-plans]'); if (!box) return;
  var PB = W._gcPBEST;
  var paint1 = function(L){
    if (!D.body.contains(box)) return;
    L = arr(L).filter(function(x){ return s(x.pid || (x.crmJob && x.crmJob.pid)) === pid && !x.archived && !x.deleted; });
    box.innerHTML = L.length ? L.map(function(pl){
      var lines = arr(pl.est && pl.est.lines).filter(function(l){ return s(l.part) !== 'lab' && s(l.type) !== 'labor'; }), seen = {}, rooms = [];
      lines.forEach(function(l){ var r = s(l.room); if (r && !seen[r]) { seen[r] = 1; rooms.push(r); } });
      return '<div class="gc-pj-card"><div class="top"><div class="t"><b>📐 ' + esc(s(pl.name) || 'Plan') + '</b><div class="m">' + esc([dt(pl.updatedAt || pl.savedAt), s(pl.by), lines.length + ' item' + (lines.length === 1 ? '' : 's'), rooms.length ? rooms.length + ' room' + (rooms.length === 1 ? '' : 's') : ''].filter(Boolean).join(' · ')) + '</div></div>' +
        (pl.est && pl.est.total != null && !noCo() ? '<span class="gc-pj-amt">' + usd(pl.est.total) + '</span>' : '') + '</div>' +
        (lines.length ? '<div class="m" style="margin-top:8px;line-height:1.55">' + lines.slice(0, 8).map(function(l){ return '• ' + esc(s(l.desc).replace(/ \(material\)$/, '')) + (l.qty != null && s(l.qty) !== '' ? ' — ' + esc(l.qty) + ' ' + esc(l.unit) : ''); }).join('<br>') + (lines.length > 8 ? '<br>+ ' + (lines.length - 8) + ' more' : '') + '</div>' : '') +
        '<button type="button" class="gc-pj-sm" data-pj="pbopen:' + esc(pl.id) + '" data-pid="' + esc(pid) + '">Open in PlanBuilder (computer / tablet)</button></div>'; }).join('')
      : '<div class="gc-pj-empty">No PlanBuilder plan on this job.</div>';
  };
  if (!PB || typeof PB.plans !== 'function') { paint1([]); return; }
  try { Promise.resolve(PB.plans()).then(paint1, function(){ paint1([]); }); } catch (e) { paint1([]); }
}

/* ═════ forms ═════ */
function stat(o, t, warnIt){ var b = o.querySelector('.gc-pj-st'); if (!b) return; b.className = 'gc-pj-st on' + (warnIt ? ' warn' : ''); b.textContent = t; }
function saveJob(pid, fn){ try { if (W._gcAut && typeof W._gcAut.saveProject === 'function') return Promise.resolve(W._gcAut.saveProject(pid, fn)); } catch (e) { return Promise.reject(e); } return Promise.reject(new Error('not ready')); }
function rfiNew(p){
  var pid = s(p.id), n = rfisOf(p).length + arr(p.rfis).filter(function(r){ return r && !live(r); }).length + 1;
  var o = frame('＋ New RFI', p.name, '<div class="gc-pj-f">' +
    '<label for="gc-pj-rs">Subject</label><input id="gc-pj-rs" data-f="subject" placeholder="e.g. Header size over the kitchen opening">' +
    '<label for="gc-pj-rq">Question</label><textarea id="gc-pj-rq" data-f="question" rows="4" placeholder="What do you need answered?"></textarea>' +
    '<label for="gc-pj-rt">Who answers it</label><input id="gc-pj-rt" data-f="to" placeholder="Architect, engineer, owner, GC…">' +
    '<label for="gc-pj-rd">Answer needed by</label><input id="gc-pj-rd" data-f="due" type="date">' +
    '<div class="note">Saved on the job (RFI-' + n + '). Nothing is sent — send it the way you always do, then log the answer here.</div><div class="gc-pj-st" role="status"></div></div>',
    btn('sheet:rfi', '‹ Cancel', pid) + '<button type="button" class="gc-pj-b pri" data-pj-save>💾 Save RFI</button>');
  o.querySelector('[data-pj-save]').addEventListener('click', function(){
    var v = {}; Array.prototype.forEach.call(o.querySelectorAll('[data-f]'), function(e){ v[e.getAttribute('data-f')] = s(e.value); });
    if (!v.subject) { stat(o, 'Type the subject.', true); return; }
    var b = this; b.disabled = true; b.textContent = 'Saving…';
    var r = { id: 'RFI' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: 'RFI-' + n, subject: v.subject, question: v.question, to: v.to, due: v.due, status: 'open', by: myName(), at: nowIso(), updatedAt: nowIso() };
    saveJob(pid, function(q){ q.rfis = arr(q.rfis).concat([r]); }).then(function(){ ST.saves.push('rfi'); toast('❓ ' + r.n + ' saved on the job.'); SHEETS.rfi(proj(pid) || p); repaintSoon(); }, function(e){ warn(e); b.disabled = false; b.textContent = '💾 Save RFI'; stat(o, 'Not saved — try again in a moment.', true); });
  });
  return o;
}
function rfiView(p, id){
  var pid = s(p.id), r = rfisOf(p).filter(function(x){ return s(x.id) === s(id); })[0]; if (!r) { toast('That RFI is gone.'); return SHEETS.rfi(p); }
  var open = rfiOpen(r);
  var o = frame((s(r.n) ? s(r.n) + ' · ' : '') + s(r.subject), p.name, '<div class="gc-pj-card"><div class="m">' + esc([r.to ? 'To ' + s(r.to) : '', r.due ? 'answer by ' + dt(r.due) : '', s(r.by) ? 'asked by ' + s(r.by) : '', dt(r.at)].filter(Boolean).join(' · ')) + '</div>' +
      (r.question ? '<div style="margin-top:8px;white-space:pre-wrap;font-size:14.5px">' + esc(r.question) + '</div>' : '') + '</div>' +
    '<div class="gc-pj-f"><label for="gc-pj-ra">Answer</label><textarea id="gc-pj-ra" rows="5" placeholder="Type the answer you got">' + esc(r.answer) + '</textarea>' + (r.answeredAt ? '<div class="note">Answered ' + esc(dt(r.answeredAt)) + (r.answeredBy ? ' · logged by ' + esc(r.answeredBy) : '') + '</div>' : '') + '<div class="gc-pj-st" role="status"></div></div>',
    btn('sheet:rfi', '‹ All RFIs', pid) + '<button type="button" class="gc-pj-b pri" data-pj-ans>' + (open ? '✓ Save answer' : '💾 Save') + '</button>' + (open ? '' : '<button type="button" class="gc-pj-b full" data-pj-reopen>↺ Reopen</button>'));
  var put = function(fn, msg){ return saveJob(pid, function(q){ q.rfis = arr(q.rfis).map(function(x){ return x && s(x.id) === s(id) ? fn(Object.assign({}, x)) : x; }); }).then(function(){ ST.saves.push('rfi-upd'); toast(msg); SHEETS.rfi(proj(pid) || p); repaintSoon(); }, function(e){ warn(e); stat(o, 'Not saved — try again in a moment.', true); }); };
  o.querySelector('[data-pj-ans]').addEventListener('click', function(){ var a = s(o.querySelector('#gc-pj-ra').value); if (!a) { stat(o, 'Type the answer.', true); return; } this.disabled = true; put(function(x){ x.answer = a; x.status = 'answered'; x.answeredAt = x.answeredAt || nowIso(); x.answeredBy = x.answeredBy || myName(); x.updatedAt = nowIso(); return x; }, '✓ Answer saved.'); });
  var ro = o.querySelector('[data-pj-reopen]'); if (ro) ro.addEventListener('click', function(){ this.disabled = true; put(function(x){ x.status = 'open'; x.reopenedAt = nowIso(); x.updatedAt = nowIso(); return x; }, '↺ RFI reopened.'); });
  return o;
}
function drawSheet(p){
  var pid = s(p.id), ni = nextInv(pid);
  var due = (function(){ var d = new Date(); d.setDate(d.getDate() + 14); return ymdOf(d); })();
  var o = frame('💵 Ask for a draw', p.name, '<div class="gc-pj-f">' +
    (ni ? '<div class="gc-pj-card"><div class="m">Contract with change orders ' + usd(ni.contract) + ' · billed so far ' + usd(ni.billed) + '</div></div>' : '<div class="gc-pj-card"><div class="m">Nothing left on the payment schedule — type the amount if this draw is for something else.</div></div>') +
    '<label for="gc-pj-da">Amount ($)</label><input id="gc-pj-da" data-f="amt" inputmode="decimal" placeholder="enter value" value="' + esc(ni ? ni.amt : '') + '">' +
    '<label for="gc-pj-dd">What it is for</label><input id="gc-pj-dd" data-f="desc" value="' + esc(ni ? s(ni.desc) + ' — ' + s(p.name) : '') + '">' +
    '<label for="gc-pj-du">Due</label><input id="gc-pj-du" data-f="due" type="date" value="' + esc(due) + '">' +
    '<div class="note">This makes a DRAFT invoice. It goes through ✅ Approvals before the customer sees it — nothing is sent now.</div><div class="gc-pj-st" role="status"></div></div>',
    btn('sheet:inv', '‹ Cancel', pid) + '<button type="button" class="gc-pj-b pri" data-pj-save>💾 Make the draft</button>');
  o.querySelector('[data-pj-save]').addEventListener('click', async function(){
    var amt = num(o.querySelector('[data-f="amt"]').value), desc = s(o.querySelector('[data-f="desc"]').value), du = s(o.querySelector('[data-f="due"]').value);
    if (!(amt > 0)) { stat(o, 'Enter the amount.', true); return; }
    if (!desc) { stat(o, 'Say what the draw is for.', true); return; }
    var X = W._gcX12; if (!X || typeof X.draftInvoice !== 'function') { stat(o, 'Invoices are still loading — try again in a moment.', true); return; }
    if (o.__made || (W._gcInvVoid && !(await W._gcInvVoid.fresh({ pid: pid, type: 'client', drawType: desc.split(' — ')[0], amt: amt })))) return; if (o.__made) return; o.__made = 1;   /* patch INVVOID: two taps are one, and an equal one is asked about */
    var inv = null; try { inv = X.draftInvoice(pid, { amt: amt, desc: desc, due: du, source: 'phone-draw' }); } catch (e) { warn(e); }
    if (!inv) { o.__made = 0; stat(o, 'Not saved — try again in a moment.', true); return; }
    ST.saves.push('draw'); toast('💵 Draft invoice made — it waits in ✅ Approvals.'); SHEETS.inv(proj(pid) || p, [inv]); repaintSoon();
  });
  return o;
}

/* ═════ taps ═════ */
function approvals(pid){
  try { if (typeof API.inbox === 'function') { API.inbox(pid); return; } } catch (e) { warn(e); }   /* a unified inbox can plug in here */
  try { if (W._gcInbox && typeof W._gcInbox.open === 'function') { var jp = proj(pid); W._gcInbox.open('', jp ? { job: { pid: s(jp.id), name: s(jp.name), keys: [], ids: [] } } : null); return; } } catch (e) { warn(e); }   /* patch APPRINBOX's one inbox (#inbox); patch EXPJOB: only this job's */
  var t = D.querySelector('#gc-fh-tabs [data-t="appr"]'); if (t) { t.click(); return; }
  try { if (typeof W._gcOpenPmApprovals === 'function') { W._gcOpenPmApprovals(); return; } if (typeof W._gcOpenApprovals === 'function') { W._gcOpenApprovals(); return; } } catch (e) { warn(e); }
  toast('✅ Approvals is not on this phone yet.');
}
function tool(id, pid){ try { if (TL() && TL().run(id, pid)) return true; } catch (e) { warn(e); } toast('That is not on this phone yet.'); return false; }
var repT = 0;
function repaintSoon(){ if (repT) return; repT = setTimeout(function(){ repT = 0; try { paintJob(true); paintHome(true); } catch (e) { warn(e); } try { deskPaint(); } catch (e) { warn(e); } }, 400); }
function run(go, pid, el){
  var p = proj(pid); ST.acts.push(go);
  if (go === 'more') { OPEN_ALL[pid] = !OPEN_ALL[pid]; paintJob(true); return; }
  if (!p) { toast('Open the job again.'); return; }
  var m = /^([a-z]+):(.*)$/.exec(go), k = m ? m[1] : go, arg = m ? m[2] : '';
  if (k === 'sheet' && noScreen(arg) || k === 'draw' && noCo()) { toast('The job\'s PM has that screen.'); return; }
  if (k === 'sheet') { if (SHEETS[arg]) { ST.opens.push(arg); SHEETS[arg](p); } return; }
  if (k === 'rfinew') return rfiNew(p);
  if (k === 'rfiview') return rfiView(p, arg);
  if (k === 'draw') return drawSheet(p);
  if (k === 'rfimove') { if (el) { el.disabled = true; el.textContent = 'Moving…'; } moveLegacy(pid).then(function(n){ toast(n ? '❓ ' + n + ' old RFI' + (n === 1 ? '' : 's') + ' moved to the job.' : 'Nothing to move.'); var mv = D.getElementById('gc-pj-mv'); if (mv) mv.remove(); repaintSoon(); }, function(e){ warn(e); toast('Not moved — try again.'); }); return; }
  if (k === 'coprice') { if (W._gcCoPrice) W._gcCoPrice(arg, function(){ if (D.getElementById('gc-pj-sh')) SHEETS.co(p); repaintSoon(); }); return; }   /* patch APMCO */
  if (k === 'coproof') { try { W._gcCoProof.open(arg, function(){ SHEETS.co(p); }); } catch (e) { warn(e); toast('Not on this phone yet.'); } return; }   /* patch COSEND */
  if (k === 'pdone') { var ok = false; try { ok = W._gcPunch2.done(arg, el && el.getAttribute('data-on') === '1'); } catch (e) { warn(e); } toast(ok ? (el && el.getAttribute('data-on') === '1' ? '✓ Marked done.' : '↺ Reopened.') : 'Not saved — try again.'); SHEETS.punch(p); repaintSoon(); return; }
  /* the rest open another screen of the CRM: this one closes first */
  closeSheet();
  if (k === 'appr') return approvals(pid);
  if (k === 'mat') { try { if (FLD() && FLD().matSheet) { FLD().matSheet(arg); return; } } catch (e) { warn(e); } return approvals(pid); }
  if (k === 'est') { try { if (W._gcFieldDocs && W._gcFieldDocs.newEstimate) { W._gcFieldDocs.newEstimate(pid); return; } } catch (e) { warn(e); } return tool('est', pid); }
  if (k === 'sendest') { try { W._gcEstPdf.openSend(arg); } catch (e) { warn(e); toast('Could not open the estimate.'); } return; }
  if (k === 'work') { try { PMF().work({ pid: pid }); } catch (e) { warn(e); toast('The schedule is still loading.'); } return; }
  if (k === 'log') { try { if (FS() && FS().log) { FS().log(pid); return; } } catch (e) { warn(e); } return tool('voice', pid); }
  if (k === 'co') { try { if (FS() && FS().co) { FS().co(pid); return; } } catch (e) { warn(e); } return tool('co', pid); }
  if (k === 'cosign') return tool('sign', pid);
  if (k === 'matadd') return tool('mat', pid);
  if (k === 'punchadd') return tool('punch', pid);
  if (k === 'walk') return tool('walk', pid);
  if (k === 'closeout') { try { W._gcCloseout.open(pid); } catch (e) { warn(e); toast('Closeout is not on this phone yet.'); } return; }
  if (k === 'warranty') { try { W._gcWarranty.open(pid); } catch (e) { warn(e); } return; }
  if (k === 'payapp') { try { W._gcA8.payApp.open(pid); } catch (e) { warn(e); toast('The pay app builder is not on this phone yet.'); } return; }
  if (k === 'ccfull') { try { W._gcCostCodes.open(pid); } catch (e) { warn(e); } return; }
  if (k === 'submittals') { try { W._gcSubmittals.open(pid); } catch (e) { warn(e); } return; }
  if (k === 'pbopen') { try { W._gcPBEST.openPlan(arg, pid); } catch (e) { warn(e); } return; }
}
D.addEventListener('click', function(e){
  var t = e.target; if (!t || !t.closest) return;
  var sh = D.getElementById('gc-pj-sh');
  if (sh && t.closest('#gc-pj-sh [data-pj-x]')) { e.preventDefault(); closeSheet(); return; }
  var b = t.closest('[data-pj]'); if (!b || !(b.closest('#gc-pj-sh') || b.closest('.gc-pj-box'))) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  try { run(b.getAttribute('data-pj'), s(b.getAttribute('data-pid')), b); } catch (x) { warn(x); toast('That did not open — try again.'); }
}, true);
D.addEventListener('keydown', function(e){ if (e.key === 'Escape' && D.getElementById('gc-pj-sh')) closeSheet(); }, true);
/* a bottom-bar tab goes where it says: this screen closes */
D.addEventListener('click', function(e){ try { if (e.target && e.target.closest && e.target.closest('#gc-fh-tabs [data-t]')) closeSheet(); } catch (x) {} }, true);

/* ═════ the desk: the job's RFIs on the job screen (the same list as the phone) ═════ */
function deskPid(){ var ov = D.getElementById('_gcJobDash'); if (!ov) return ''; return s(ov.getAttribute('data-gcfp') || (W._gcCurrentJob && W._gcCurrentJob.id)); }
function deskHtml(p){
  var pid = s(p.id), L = rfisOf(p), t = today(), mv = legacyFor(pid);
  return '<div class="gc-pj-box gc-pj-desk" data-pj-desk="' + esc(pid) + '"><div class="gc-pj-h">❓ RFIs (' + L.length + ')<button type="button" class="x" data-pj="rfinew" data-pid="' + esc(pid) + '">＋ New RFI</button></div>' +
    (L.length ? L.slice().sort(function(a, b){ return (rfiOpen(a) ? 0 : 1) - (rfiOpen(b) ? 0 : 1); }).slice(0, 8).map(function(r){ var late = rfiOpen(r) && ymd(r.due) && ymd(r.due) < t;
      return '<button type="button" class="gc-pj-r" data-pj="rfiview:' + esc(r.id) + '" data-pid="' + esc(pid) + '" style="min-height:44px;padding:8px 4px"><span class="t"><b style="font-size:14px">' + (s(r.n) ? esc(r.n) + ' · ' : '') + esc(r.subject) + '</b><small>' + esc([r.to ? 'to ' + s(r.to) : '', r.due ? 'answer by ' + dt(r.due) : ''].filter(Boolean).join(' · ')) + '</small></span>' + chip(rfiOpen(r) ? (late ? 'Late' : 'Open') : 'Answered', late ? 'r' : rfiOpen(r) ? 'o' : 'g') + '</button>'; }).join('') + (L.length > 8 ? '<button type="button" class="gc-pj-sm" data-pj="sheet:rfi" data-pid="' + esc(pid) + '">All ' + L.length + ' RFIs</button>' : '')
      : '<div class="gc-pj-empty">No RFIs on this job.</div>') +
    (mv.length ? '<button type="button" class="gc-pj-sm pri" data-pj="rfimove" data-pid="' + esc(pid) + '">Move ' + mv.length + ' old RFI' + (mv.length === 1 ? '' : 's') + ' from this computer to the job</button>' : '') + '</div>';
}
function deskPaint(){
  if (on()) return;
  var ov = D.getElementById('_gcJobDash'); if (!ov || ov.children.length < 2) return;
  var pid = deskPid(), p = proj(pid); if (!p) return;
  var body = ov.children[1], cur = body.querySelector(':scope > .gc-pj-desk'), sig = JSON.stringify([pid, arr(p.rfis).length, p.updatedAt, legacyFor(pid).length, arr(p.rfis).map(function(r){ return s(r.status); }).join()]);
  if (cur && cur.__sig === sig && cur.getAttribute('data-pj-desk') === pid) return;
  css(); var t = D.createElement('div'); t.innerHTML = deskHtml(p); var nb = t.firstChild; nb.__sig = sig;
  if (cur) cur.replaceWith(nb); else body.appendChild(nb);
}
function wrapDash(){
  var f = W._gcJobDashboard; if (typeof f !== 'function' || f.__gcPJ) return false;
  var w = function(){ var r = f.apply(this, arguments); try { deskPaint(); } catch (e) { warn(e); } setTimeout(function(){ try { deskPaint(); } catch (e) {} }, 400); return r; };
  try { Object.keys(f).forEach(function(k){ if (!(k in w)) w[k] = f[k]; }); } catch (e) {}
  w.__gcPJ = true; W._gcJobDashboard = w; return true;
}
/* the old 🗂 project hub kept RFIs in ONE browser (localStorage gc_hub_<job>_rfis). A person moves them to the job — one tap, never by
   itself; the old copy is kept (marked moved), nothing is deleted. */
function legacyAll(){
  var out = {}; try { for (var i = 0; i < W.localStorage.length; i++) { var k = W.localStorage.key(i), m = /^gc_hub_(.+)_rfis$/.exec(k || ''); if (!m || lsGet(k + '_moved')) continue; var L = []; try { L = arr(JSON.parse(lsGet(k) || '[]')); } catch (e) {} if (L.length) out[m[1]] = L; } } catch (e) {}
  return out;
}
function legacyFor(pid){ var all = legacyAll(), L = arr(all[s(pid)]), p = proj(pid); if (!p) return []; var have = {}; arr(p.rfis).forEach(function(r){ if (r && r.legacyId) have[s(r.legacyId)] = 1; }); return L.filter(function(r){ return !have[s(r.id)]; }); }
function staffNow(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()) && !vas(); } catch (e) { return false; } }
function moveLegacy(pid){
  var L = legacyFor(pid), p = proj(pid); if (!p || !L.length) return Promise.resolve(0);
  var base = rfisOf(p).length + arr(p.rfis).filter(function(r){ return r && !live(r); }).length, at = nowIso(), who = myName();
  var M = L.map(function(r, i){ var st = low(r.status); return { id: 'RFI' + Date.now().toString(36) + i + Math.random().toString(36).slice(2, 4), legacyId: s(r.id), n: 'RFI-' + (base + i + 1), subject: s(r.subject) || 'RFI', question: s(r.desc), to: '', from: s(r.from), due: '',
    status: /answer|closed|resolved/.test(st) ? (st === 'closed' ? 'closed' : 'answered') : 'open', answer: s(r.response), by: s(r.from) || who, at: s(r.date) || at, movedFrom: 'old project hub (this computer)', movedBy: who, movedAt: at, updatedAt: at }; });
  return saveJob(pid, function(q){ var have = {}; arr(q.rfis).forEach(function(r){ if (r && r.legacyId) have[s(r.legacyId)] = 1; }); q.rfis = arr(q.rfis).concat(M.filter(function(r){ return !have[r.legacyId]; })); })
    .then(function(){ try { W.localStorage.setItem('gc_hub_' + pid + '_rfis_moved', at); } catch (e) {} ST.saves.push('rfi-move'); return M.length; });
}
function legacyOffer(){
  if (!staffNow() || lsGet('gc_pj_rfimove_never') || D.getElementById('gc-pj-mv')) return;
  var all = legacyAll(), pids = Object.keys(all).filter(function(pid){ return legacyFor(pid).length; }); if (!pids.length) return;
  var n = pids.reduce(function(a, pid){ return a + legacyFor(pid).length; }, 0);
  css(); var b = D.createElement('div'); b.id = 'gc-pj-mv'; b.className = 'gc-pj-mv'; b.setAttribute('role', 'status'); b.setAttribute('data-gc-keep', '1');
  b.innerHTML = '<span style="flex:1;min-width:180px">This computer still has <b>' + n + ' old RFI' + (n === 1 ? '' : 's') + '</b> from the old project hub (' + pids.length + ' job' + (pids.length === 1 ? '' : 's') + ').</span><button type="button" class="gc-pj-sm pri" style="margin:0" data-mv-go>Move ' + n + ' old RFI' + (n === 1 ? '' : 's') + ' to the job' + (pids.length === 1 ? '' : 's') + '</button><button type="button" class="gc-pj-sm" style="margin:0" data-mv-no>Not now</button><button type="button" class="gc-pj-sm" style="margin:0" data-mv-never>Don\'t ask again</button>';
  D.body.appendChild(b);
  b.addEventListener('click', function(e){ var t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-mv-no]')) { b.remove(); return; }
    if (t.closest('[data-mv-never]')) { try { W.localStorage.setItem('gc_pj_rfimove_never', nowIso()); } catch (x) {} b.remove(); return; }
    if (t.closest('[data-mv-go]')) { t.disabled = true; t.textContent = 'Moving…';
      pids.reduce(function(pr, pid){ return pr.then(function(sum){ return moveLegacy(pid).then(function(k){ return sum + k; }, function(){ return sum; }); }); }, Promise.resolve(0))
        .then(function(k){ b.remove(); toast(k ? '❓ ' + k + ' old RFI' + (k === 1 ? '' : 's') + ' moved to the job' + (pids.length === 1 ? '' : 's') + '.' : 'Nothing moved — try again.'); repaintSoon(); }); } });
}
/* after the CRM has opened: hook the job screen, offer the move once (local reads only — nothing reaches the cloud until a person taps) */
function boot(n){ wrapDash(); try { if (W._crm && arr(W._crm.projects).length) { legacyOffer(); return; } } catch (e) {} if (n < 6) setTimeout(function(){ boot(n + 1); }, 5000); }
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', function(){ boot(0); }); else boot(0);

var API = W._gcPmJob = { paint: paint, on: on, nexts: function(pid){ var p = proj(pid); return p ? nexts(p).map(function(x){ return x.k; }) : []; }, rows: function(pid){ var p = proj(pid); return p ? rows(p) : []; },
  open: function(k, pid){ var p = proj(pid); return p && SHEETS[k] && !noScreen(k) ? SHEETS[k](p) : null; }, close: closeSheet, inbox: null, costMoney: costMoney,
  legacy: function(pid){ return pid ? legacyFor(pid).length : Object.keys(legacyAll()).length; }, move: moveLegacy, deskPaint: deskPaint,
  state: function(){ return { on: on(), paints: ST.paints, opens: ST.opens.slice(-10), saves: ST.saves.slice(-10), acts: ST.acts.slice(-10), cc: ccOn(), submittals: !!W._gcSubmittals }; } };
try { console.log('[GC] 🧰 PM job hub on the phone: Next up · This job · My jobs what\'s next (patch PMFIELD2) — _gcPmJob.state()'); } catch (e) {}
})(window, document);
