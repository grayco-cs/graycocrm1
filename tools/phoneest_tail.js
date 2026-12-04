/* __GC_PATCH_PHONEEST__ — GrayCo Field: a SIMPLE phone estimate for the PM (owner 12/4).
   "the estimate on phone needs to NOT have Estimate Builder; it needs to be basic and easy and just be our templates for the PM to edit
   and send on the portal. It's too busy right now. The phone app is meant to make everything easy for the PM; desktop is where you use tools."
   • Who: a PM / APM (by ROLE — window._gcRP.role(), never a name) on a PHONE (the screen's / window's width ≤ 600 px). Everyone else, and
     every desk, keeps what they had (📐 Estimate picker, the full 📐 Estimate Builder).
   • Where: every phone 📐 Estimate door ends here — a job's 📐 Estimate (the job card / job page tile, patch FIELD's tool registry and
     FIELDMORE), FIELDDOCS' 📐 New estimate (job page row + Field home tile), PMFIELD's Quick estimate, a lead's 📐 Estimate.
   • The sheet (light, big touch targets, nothing heavy on open — a few small lists read from memory):
       1. a template — GrayCo's proposal templates (patch PORTALTPL _gcEstTpl.list(): "GrayCo — Residential", Commercial, Mitigation …,
          + the GrayCo standard); the job's own one is picked (_gcEstTpl.forEst — by role and the job's type);
       2. the template's lines / scope as plain rows: description + amount, ＋ add a line, ✕ remove; a scope wording box; the total adds up
          as you type. A template's own lines and amounts are used when it carries them — else one empty row (a price is never made up).
          A Mississippi job: the prices include the 3.5% MS contractor's tax, shown with its amount (window._gcProposalMs);
       3. payment terms: the PM's own default (patch PROPFIX, _gcPropTerms.myPref) or GrayCo's default for the template (_gcPropTerms.payOf);
       4. 📤 Send to customer's portal (patch ESTFLOW _gcEstFlow.post(pid, id, { portalOnly }) — in the portal to review and sign; NOTHING is
          e-mailed or texted) and 💾 Save draft. A small note says the full builder (takeoffs, materials, AI) is on the desktop.
   • The saved estimate is a normal CRM estimate, the fields the builder writes (pid, lines with qty / unit / cost / charge / mult, totalCharge,
     proposalTemplate, payTerms, propTerms, scope, MS settings / msInLines), so the desk opens and edits it in the builder at the same prices,
     📄 Paperwork and portal signing work, and the signed total becomes the contract (CONTRACTAMT). A draft (estinHold) is never processed
     or posted by itself. Reopening 📐 Estimate on the job resumes its phone draft.
   No timers that reach the cloud, no pop-up dialogs. API: window._gcPhoneEst = { want(), open(ctx), close(), state() } */
(function(){
'use strict';
if (window.__GC_PATCH_PHONEEST__) return; window.__GC_PATCH_PHONEEST__ = true;
var W = window, D = document;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ if (typeof v === 'number') return isFinite(v) ? v : 0; var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2(n){ return Math.round(num(n) * 100) / 100; }
function money(n){ return '$' + r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(), p = function(n){ return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function warn(e){ try { console.warn('[GC PHONEEST]', e && e.message || e); } catch (x) {} }
function C(){ return W._crm || {}; }
var SRC = 'phone-simple', S = { last: '', saves: 0, posts: [], open: null };

/* ── who / where ── */
function role(){ try { return W._gcRP && W._gcRP.role ? s(W._gcRP.role()) : ''; } catch (e) { return ''; } }
function pmRole(){ return /project\s*manager|\bapm\b|assistant\s*p/i.test(role()); }
function phoneWide(){ var w = Math.min(W.innerWidth || 9999, (W.screen && W.screen.width) || 9999); return w > 0 && w <= 600; }
function want(){ try { return phoneWide() && pmRole(); } catch (e) { return false; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function me(){ var m = myEmail(); return m ? arr(C().users).filter(function(u){ return low(u.email) === m; })[0] || null : null; }
function meName(){ var u = me(); return u ? s(u.name) : myEmail(); }

/* ── the CRM's lists ── */
function projects(){ return arr(C().projects); }
function proj(pid){ pid = s(pid); if (!pid) return null; return projects().filter(function(p){ return s(p.id) === pid; })[0] || (W._gcCurrentJob && s(W._gcCurrentJob.id) === pid ? W._gcCurrentJob : null); }
function leadById(id){ id = s(id); return id ? arr(C().leads).filter(function(l){ return s(l.id) === id; })[0] || null : null; }
function ests(){ var e = W._gcEstimatesState; if (!Array.isArray(e) || !e.length) e = C().estimates; return arr(e); }
function estById(id){ id = s(id); return ests().filter(function(e){ return s(e.id) === id; })[0] || null; }
function dead(p){ return !p || p.deleted === true || p._deleted === true || p.archived === true || /lost|cancel|dead|closed|complete/i.test(s(p.status)); }
function myJobs(){
  var L = [];
  try { if (W._gcField && typeof W._gcField.jobs === 'function') L = arr(W._gcField.jobs()); } catch (e) {}
  if (!L.length) { var n = low(meName()), m = myEmail(); L = projects().filter(function(p){ return low(p.pm) === n || low(p.pmName) === n || (m && low(p.pmEmail) === m); }); }
  var seen = {}; return L.filter(function(p){ if (!p || dead(p) || seen[p.id]) return false; seen[p.id] = 1; return true; }).slice(0, 60);
}
/* the job's phone draft (newest, not sent yet, not closed) — reopening 📐 Estimate resumes it */
function draftOf(pid){
  pid = s(pid); if (!pid) return null;
  return ests().filter(function(e){ return s(e.pid) === pid && s(e.source) === SRC && e.deleted !== true && e.archived !== true && !s(e.portalPostedAt) && !/won|signed|accept|lost|declin|dead|void|cancel/i.test(s(e.status)); })
    .sort(function(a, b){ return s(b.savedAt) < s(a.savedAt) ? -1 : 1; })[0] || null;
}

/* ── the templates (patch PORTALTPL) ── */
function T(){ return W._gcEstTpl || null; }
function tpls(){
  var L = []; try { L = T() && T().list ? arr(T().list()) : []; } catch (e) { warn(e); }
  return L.map(function(t){ return { id: s(t.id), name: s(t.name) || 'Template', t: t }; }).filter(function(x){ return x.id; }).concat([{ id: 'std', name: 'GrayCo standard proposal', t: null }]);
}
function tplDefault(pid){
  try { var t = T() && T().forEst ? T().forEst({ pid: pid, estimator: meName(), pm: meName(), by: meName(), createdAt: nowIso(), firstSavedAt: nowIso() }) : null; if (t && t.id) return s(t.id); } catch (e) { warn(e); }
  var L = tpls(); return L.length > 1 ? L[0].id : 'std';
}
/* a template's own lines / scope (only what it carries — no amount is made up) */
function tplLines(id){
  var x = tpls().filter(function(t){ return t.id === id; })[0], t = x && x.t; if (!t) return [];
  return arr(t.lines || t.scopeLines || t.items).map(function(l){ var a = l.charge != null ? l.charge : (l.amount != null ? l.amount : (l.price != null ? l.price : '')); return { desc: s(l.desc || l.text || l.d), amt: s(a) === '' ? '' : String(r2(a)) }; }).filter(function(r){ return r.desc || r.amt; });
}
function tplScope(id){ var x = tpls().filter(function(t){ return t.id === id; })[0], t = x && x.t; if (!t) return ''; return s((t.scope && typeof t.scope === 'object' ? t.scope.text : t.scope) || t.scopeText); }

/* ── payment terms (patch PROPTERMS / PROPFIX — reused) ── */
function P(){ return W._gcPropTerms || null; }
function payList(){ var L = P() && Array.isArray(P().PAY) ? P().PAY : [['receipt', 'Due on receipt', 0], ['net10', 'Net 10', 10], ['net15', 'Net 15', 15], ['net30', 'Net 30', 30], ['net45', 'Net 45', 45]]; return L.filter(function(x){ return x[0] !== 'custom'; }); }
function payLabel(k, d){ if (k === 'receipt' || (k === 'custom' && !d)) return 'Due on receipt'; var x = payList().filter(function(p){ return p[0] === k; })[0]; return x ? x[1] : 'Net ' + d; }
function myPay(){ try { var m = P() && P().myPref ? P().myPref() : null; return m && m.pay ? m : null; } catch (e) { return null; } }
function coPay(pid, tplId){ try { var o = P().payOf({ pid: pid, proposalTemplate: tplId, payTerms: null }, tplId); return { key: s(o.key), days: num(o.days) }; } catch (e) { return { key: 'net30', days: 30 }; } }
/* what the select starts on: the PM's own default, else GrayCo's for the template */
function payStart(pid, tplId){ var m = myPay(); if (m) return { key: s(m.pay), days: num(m.days), final: s(m.final), by: 'mine' }; var c = coPay(pid, tplId); return { key: c.key, days: c.days, final: '', by: 'default' }; }

/* ── Mississippi: the proposal's own test (window._gcProposalMs) ── */
function msOf(p){ try { return !!(p && W._gcProposalMs && W._gcProposalMs({ pid: s(p.id), address: s(p.address || p.jobAddress), msInLines: false }, 100).ms); } catch (e) { return false; } }
function msRate(){ try { return W._gcProposalMs({ msInLines: false, msTaxAdded: true }, 100).rate || 0.035; } catch (e) { return 0.035; } }

/* ══ the sheet ══ */
function css(){
  if (D.getElementById('gc-phest-css')) return;
  var st = D.createElement('style'); st.id = 'gc-phest-css';
  st.textContent = '#gc-phest{position:fixed;inset:0;z-index:2147483000;background:rgba(17,24,39,.35);display:flex;align-items:stretch;justify-content:center;font:15px Inter,-apple-system,Arial,sans-serif;color:#111827}' +
    '#gc-phest *{box-sizing:border-box}#gc-phest .in{background:#fff;width:100%;max-width:560px;height:100%;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px calc(24px + env(safe-area-inset-bottom,0px))}' +
    '#gc-phest .hd{position:sticky;top:0;z-index:2;background:#fff;display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 0 10px;border-bottom:1px solid #e5e7eb;margin-bottom:6px}' +
    '#gc-phest h3{margin:0;font-size:19px;flex:1;min-width:0}#gc-phest .job{font-size:13px;color:#4b5563;overflow-wrap:anywhere;font-weight:500}' +
    '#gc-phest .x{min-width:48px;min-height:48px;border:1px solid #d1d5db;border-radius:12px;background:#fff;font-size:20px;color:#111827;cursor:pointer}' +
    '#gc-phest .sec{padding:12px 0;border-bottom:1px solid #f1f5f9}#gc-phest .h{font-weight:800;font-size:15px;margin:0 0 8px}' +
    '#gc-phest label{display:block;font-size:13px;font-weight:600;color:#374151;margin:8px 0 4px}' +
    '#gc-phest input,#gc-phest select,#gc-phest textarea{width:100%;min-height:48px;border:1px solid #d1d5db;border-radius:12px;padding:10px 12px;font:16px Inter,-apple-system,Arial,sans-serif;color:#111827;background:#fff}' +
    '#gc-phest textarea{min-height:84px;resize:vertical}#gc-phest input:focus,#gc-phest select:focus,#gc-phest textarea:focus{outline:2px solid #b45309;outline-offset:1px}' +
    '#gc-phest .tpls{display:flex;flex-direction:column;gap:8px}#gc-phest .tpl{display:flex;align-items:center;gap:10px;min-height:52px;width:100%;text-align:left;border:1px solid #d1d5db;border-radius:12px;background:#fff;padding:10px 12px;font:600 15px Inter,Arial,sans-serif;color:#111827;cursor:pointer}' +
    '#gc-phest .tpl .dot{flex:0 0 20px;height:20px;border-radius:50%;border:2px solid #9ca3af}#gc-phest .tpl[aria-pressed="true"]{border-color:#b45309;background:#fffbeb}#gc-phest .tpl[aria-pressed="true"] .dot{border-color:#b45309;background:radial-gradient(#b45309 45%,#fff 50%)}' +
    '#gc-phest .row{display:grid;grid-template-columns:minmax(0,1fr) 112px 48px;gap:6px;margin:0 0 8px;align-items:start}#gc-phest .row input[data-pe-r="amt"]{text-align:right}' +
    '#gc-phest .del{min-height:48px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;color:#6b7280;font-size:18px;cursor:pointer}' +
    '#gc-phest .add{min-height:48px;width:100%;border:1px dashed #b45309;border-radius:12px;background:#fff;color:#92400e;font:700 15px Inter,Arial,sans-serif;cursor:pointer}' +
    '#gc-phest .tot{display:flex;justify-content:space-between;align-items:baseline;font-size:17px;font-weight:800;margin:12px 0 2px}#gc-phest .m{font-size:13px;color:#4b5563;margin:4px 0 0;overflow-wrap:anywhere}' +
    '#gc-phest .ms{font-size:13px;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;margin-top:6px}' +
    '#gc-phest .acts{display:flex;flex-direction:column;gap:10px;padding:14px 0 6px}#gc-phest .send{min-height:60px;border:0;border-radius:14px;background:#15803d;color:#fff;font:800 18px Inter,Arial,sans-serif;cursor:pointer}' +
    '#gc-phest .save{min-height:52px;border:1px solid #d1d5db;border-radius:14px;background:#fff;color:#111827;font:700 16px Inter,Arial,sans-serif;cursor:pointer}#gc-phest button:disabled{opacity:.55;cursor:default}' +
    '#gc-phest .st{display:none;font-size:14px;padding:10px 12px;border-radius:12px;margin:6px 0;overflow-wrap:anywhere}#gc-phest .st.on{display:block}#gc-phest .st.ok{background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}#gc-phest .st.warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e}' +
    '#gc-phest .note{font-size:12.5px;color:#6b7280;line-height:1.45;margin:8px 0 0}#gc-phest .more{min-height:44px;border:0;background:none;color:#92400e;font:600 14px Inter,Arial,sans-serif;text-decoration:underline;padding:6px 0;cursor:pointer;text-align:left}';
  (D.head || D.documentElement).appendChild(st);
}
function rowHtml(r){
  r = r || {};
  return '<div class="row" data-pe-row><input data-pe-r="desc" aria-label="Line description" placeholder="What (e.g. Tear off and re-roof)" value="' + esc(r.desc) + '">' +
    '<input data-pe-r="amt" aria-label="Amount" inputmode="decimal" placeholder="$ amount" value="' + esc(r.amt) + '">' +
    '<button type="button" class="del" data-pe="del" aria-label="Remove this line">✕</button></div>';
}
function close(){ var o = D.getElementById('gc-phest'); if (o) o.remove(); S.open = null; }
function open(ctx){
  ctx = ctx || {}; css(); close();
  var pid = s(ctx.pid), lead = ctx.lead || leadById(ctx.leadId);
  if (!pid && lead) { var lp = proj(lead.projectId || lead.pid || lead.convertedTo || lead.jobId); if (lp) pid = s(lp.id); }
  var p = proj(pid), dr = draftOf(pid);
  var tplId = dr ? (s(dr.proposalTemplate) || tplDefault(pid)) : tplDefault(pid);
  var rows = dr ? arr(dr.lines).map(function(l){ return { desc: s(l.desc), amt: l.unpriced === true ? '' : String(r2(l.charge != null ? l.charge : num(l.cost) * (num(l.qty) || 1))) }; }) : tplLines(tplId);
  if (!rows.length) rows = [{ desc: '', amt: '' }];
  var scope = dr ? s((dr.scope && dr.scope.text) || dr.scopeText) : tplScope(tplId);
  var pay = dr && dr.payTerms && dr.payTerms.key ? { key: s(dr.payTerms.key), days: num(dr.payTerms.days), final: s(dr.payTerms.final), by: s(dr.payTerms.by) || 'person' } : payStart(pid, tplId);
  var st = { pid: pid, leadId: s(lead && lead.id), tpl: tplId, payTouched: !!(dr && dr.payTerms && dr.payTerms._fe), pay: pay, id: dr ? s(dr.id) : '', busy: false };
  S.open = st;
  var jobs = pid ? [] : myJobs();
  var o = D.createElement('div'); o.id = 'gc-phest'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gcnav-ignore', '1'); o.setAttribute('data-gc-pu-own', '1'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Estimate');
  var head = p ? esc(p.name || 'Job') + (s(p.client) && s(p.client) !== s(p.name) ? ' · ' + esc(p.client) : '') : (lead ? esc(lead.client || lead.name) + ' · lead' : 'Pick the job');
  o.innerHTML = '<div class="in">' +
    '<div class="hd"><div style="flex:1;min-width:0"><h3>📐 Estimate</h3><div class="job" data-pe-job>' + head + (dr ? ' · your draft' : '') + '</div></div><button type="button" class="x" data-pe="x" aria-label="Close">✕</button></div>' +
    (pid ? '' : '<div class="sec"><label for="gcpe-job">Job</label><select id="gcpe-job" data-pe-f="job"><option value="">' + (lead ? 'No job yet — save a draft for this lead' : '— pick the job —') + '</option>' + jobs.map(function(j){ return '<option value="' + esc(j.id) + '">' + esc(j.name || j.client || j.id) + '</option>'; }).join('') + '</select></div>') +
    '<div class="sec"><div class="h">1 · Template</div><div class="tpls" role="radiogroup" aria-label="Template">' + tpls().map(function(t){ return '<button type="button" class="tpl" role="radio" data-pe-tpl="' + esc(t.id) + '" aria-pressed="' + (t.id === tplId) + '" aria-checked="' + (t.id === tplId) + '"><span class="dot"></span><span>' + esc(t.name) + '</span></button>'; }).join('') + '</div></div>' +
    '<div class="sec"><div class="h">2 · Scope &amp; prices</div><label for="gcpe-scope">Scope of work</label><textarea id="gcpe-scope" data-pe-f="scope" rows="3" placeholder="What GrayCo will do (tap 🎤 on the keyboard to talk)">' + esc(scope) + '</textarea>' +
    '<label>Lines</label><div data-pe-rows>' + rows.map(rowHtml).join('') + '</div><button type="button" class="add" data-pe="add">＋ Add a line</button>' +
    '<div class="tot"><span>Total</span><b data-pe-total>$0.00</b></div><div class="m" data-pe-unpriced></div><div class="ms" data-pe-ms style="display:none"></div></div>' +
    '<div class="sec"><div class="h">3 · Payment terms</div><label for="gcpe-pay">Payment terms</label><select id="gcpe-pay" data-pe-f="pay"></select><div class="m" data-pe-paynote></div></div>' +
    '<div class="st" data-pe-st role="status"></div>' +
    '<div class="acts"><button type="button" class="send" data-pe="send">📤 Send to customer\'s portal</button><button type="button" class="save" data-pe="save">💾 Save draft</button></div>' +
    '<div class="note">Goes in the customer\'s portal to review and sign — nothing is e-mailed or texted. Takeoffs, materials and the full 📐 Estimate Builder are on the desktop: this estimate opens there under 📐 Estimates.</div>' +
    '<button type="button" class="more" data-pe="other">📎 Upload a paper or ✍️ a signed contract instead</button>' +
    '</div>';
  D.body.appendChild(o);
  payPaint(o); totals(o);
  /* the PM's own default terms: read once when this phone has not got them yet (patch PROPFIX's record) — then the select follows */
  if (!myPay() && !dr && P() && typeof P().loadPref === 'function') { try { Promise.resolve(P().loadPref()).then(function(v){ if (v && S.open === st && !st.payTouched && D.body.contains(o)) { st.pay = payStart(st.pid, st.tpl); payPaint(o); } }, function(){}); } catch (e) {} }
  o.addEventListener('click', onClick);
  o.addEventListener('input', function(e){ if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-pe-r')) { totals(o); unwarn(o); } });
  o.addEventListener('change', function(e){
    var f = e.target && e.target.getAttribute && e.target.getAttribute('data-pe-f');
    if (f === 'pay') { st.payTouched = true; var v = s(e.target.value); st.pay = v === 'mine' ? Object.assign(payStart(st.pid, st.tpl), { by: 'mine' }) : { key: v, days: (payList().filter(function(x){ return x[0] === v; })[0] || [0, 0, 0])[2], final: '', by: 'person' }; payPaint(o); }
    if (f === 'job') { st.pid = s(e.target.value); var j = proj(st.pid); if (!st.payTouched) st.pay = payStart(st.pid, st.tpl); var jb = o.querySelector('[data-pe-job]'); if (jb) jb.textContent = j ? s(j.name) + (s(j.client) && s(j.client) !== s(j.name) ? ' · ' + s(j.client) : '') : 'Pick the job'; payPaint(o); totals(o); }
  });
  return o;
}
function payPaint(o){
  var st = S.open, sel = o.querySelector('[data-pe-f="pay"]'); if (!st || !sel) return;
  var m = myPay(), c = coPay(st.pid, st.tpl), cur = st.pay || {};
  var opts = (m ? [['mine', 'Your default — ' + payLabel(m.pay, m.days) + (m.final === 'completion' ? ' · final payment on completion' : '')]] : []).concat(payList().map(function(x){ return [x[0], x[1] + (x[0] === c.key && !m ? ' (GrayCo default)' : '')]; }));
  if (cur.key === 'custom') opts.push(['custom', payLabel('custom', cur.days)]);
  var v = cur.by === 'mine' && m ? 'mine' : s(cur.key);
  sel.innerHTML = opts.map(function(x){ return '<option value="' + esc(x[0]) + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
  var n = o.querySelector('[data-pe-paynote]'); if (n) n.textContent = cur.by === 'mine' ? 'Your own default (change it on the desktop proposal terms).' : cur.by === 'default' ? 'GrayCo\'s default for this template.' : 'Picked for this estimate.';
}
function rowsOf(o){
  return Array.prototype.map.call(o.querySelectorAll('[data-pe-row]'), function(r){ var d = r.querySelector('[data-pe-r="desc"]'), a = r.querySelector('[data-pe-r="amt"]'); var at = s(a && a.value); return { desc: s(d && d.value), amtText: at, amt: at === '' ? null : num(at) }; })
    .filter(function(r){ return r.desc || r.amtText; });
}
function totals(o){
  var st = S.open; if (!st) return 0;
  var R = rowsOf(o), tot = r2(R.reduce(function(a, r){ return a + (r.amt != null ? r.amt : 0); }, 0)), un = R.filter(function(r){ return r.amt == null; }).length;
  var t = o.querySelector('[data-pe-total]'); if (t) t.textContent = money(tot);
  var u = o.querySelector('[data-pe-unpriced]'); if (u) u.textContent = un ? un + ' line' + (un === 1 ? ' has' : 's have') + ' no amount yet — add it before sending.' : '';
  var ms = o.querySelector('[data-pe-ms]'), p = proj(st.pid);
  if (ms) { if (p && msOf(p)) { var inc = 0; try { inc = W._gcProposalMs({ pid: st.pid, msInLines: true, settings: { jobState: 'MS' }, lines: [] }, tot).included; } catch (e) {} ms.style.display = ''; ms.textContent = 'Mississippi job — these prices include the ' + (Math.round(msRate() * 1000) / 10) + '% MS contractor\'s tax (' + money(inc) + ' of the total). The proposal says so.'; } else ms.style.display = 'none'; }
  return tot;
}
function unwarn(o){ var b = o.querySelector('[data-pe-st].warn'); if (b) { b.className = 'st'; b.textContent = ''; } }   /* a hint about the lines goes once they change */
function status(o, html, cls){ var b = o.querySelector('[data-pe-st]'); if (!b) return; b.className = 'st on ' + (cls || ''); b.innerHTML = html; try { b.scrollIntoView({ block: 'nearest' }); } catch (e) {} }

/* ══ the estimate record (the builder's fields) ══ */
function build(o, mode){
  var st = S.open, p = proj(st.pid), lead = leadById(st.leadId), prev = st.id ? estById(st.id) : null, at = nowIso();
  var ms = !!(p && msOf(p)), rate = msRate();
  var scope = s((o.querySelector('[data-pe-f="scope"]') || {}).value);
  var lines = rowsOf(o).map(function(r, i){
    var L = { id: 'PL' + Date.now().toString(36) + i, desc: r.desc || 'Work item', cat: 'General', qty: 1, unit: 'LS', type: 'sub', mult: '1' };
    if (r.amt == null) { L.cost = 0; L.charge = 0; L.unpriced = true; return L; }
    L.unitPrice = r2(r.amt); L.charge = r2(r.amt);
    L.cost = ms ? Math.round(r.amt / (1 + rate) * 10000) / 10000 : r2(r.amt);   /* the builder adds the MS 3.5% to a line's cost: the same sell price on the desk */
    return L;
  });
  var total = r2(lines.reduce(function(a, l){ return a + (l.unpriced ? 0 : l.charge); }, 0));
  var pay = st.pay || payStart(st.pid, st.tpl), payTerms;
  if (st.payTouched || pay.by === 'mine') payTerms = { key: pay.key, days: pay.days, final: pay.final || '', _fe: true, by: pay.by === 'mine' ? 'mine' : 'person', at: at, label: payLabel(pay.key, pay.days) };
  else { var c = coPay(st.pid, st.tpl); payTerms = { key: c.key, days: c.days, label: payLabel(c.key, c.days), _fe: false, by: 'default' }; }
  var e = Object.assign({}, prev || {}, {
    id: st.id || ('EPH' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
    name: s(prev && prev.name) || s(p && p.name) || s(lead && (lead.client || lead.name)) || 'Estimate',
    pid: p ? s(p.id) : '', leadId: s(lead && lead.id) || s(prev && prev.leadId), client: s(p && p.client) || s(lead && (lead.client || lead.contact || lead.name)), address: s(p && (p.address || p.jobAddress)) || s(lead && lead.address),
    clientPhone: s(p && (p.clientPhone || p.phone)) || s(lead && lead.phone), po: s(p && (p.autoPO || p.po)), jobType: s(p && (p.type || p.jobType)) || s(lead && lead.type),
    estimator: s(prev && prev.estimator) || meName(), by: s(prev && prev.by) || meName(), pm: s(p && p.pm) || meName(), pmEmail: s(p && p.pmEmail) || myEmail(),
    status: s(prev && prev.status) || 'Draft', date: s(prev && prev.date) || today(), created: s(prev && prev.created) || today(), createdAt: s(prev && prev.createdAt) || at, firstSavedAt: s(prev && prev.firstSavedAt) || at,
    savedAt: at, updatedAt: at, _isDraft: false,
    lines: lines, totalCharge: total, quoteTotal: total, scope: { text: scope, inc: '', exc: '', notes: '' }, scopeText: scope,
    proposalTemplate: st.tpl || 'std', payTerms: payTerms, propTerms: (prev && prev.propTerms) || { v: 1, cust: '', custBy: 'rules', _fe: {}, add: [], at: at, by: meName() },
    jobState: ms ? 'MS' : '', msInLines: ms, settings: Object.assign({}, prev && prev.settings, { jobState: ms ? 'MS' : '', msContractorTax: rate * 100 }),
    source: SRC, phoneEst: true, estinHold: mode === 'draft', jobMult: 'mat', useOvr: false
  });
  if (!e.pid) delete e.pid;
  return e;
}
function manual(why){ try { W.__GC_MANUAL_SAVE__ = true; if (W._gcManualNow) W._gcManualNow(why); } catch (e) {} later(function(){ try { W.__GC_MANUAL_SAVE__ = false; } catch (e) {} }, 1500); }
function put(est){
  var rep = function(list){ var a = Array.isArray(list) ? list.slice() : [], i = -1; for (var k = 0; k < a.length; k++) if (a[k] && s(a[k].id) === s(est.id)) { i = k; break; } if (i >= 0) a[i] = est; else a.unshift(est); return a; };
  var done = false; manual('estimate (phone)');
  try { if (typeof W._gcSetEstimates === 'function') { W._gcSetEstimates(function(prev){ return rep(prev); }); done = true; } } catch (e) { warn(e); }
  try { if (W._crm && Array.isArray(W._crm.estimates)) W._crm.estimates = rep(W._crm.estimates); } catch (e) {}
  if (!done) { try { Promise.resolve(W.idbGet ? W.idbGet('estimates') : null).then(function(v){ var a = rep(arr(v)); try { W.idbSet('estimates', a); } catch (e) {} try { if (W._gcApplySync) W._gcApplySync('estimates', a); } catch (e) {} try { if (W._supaUpsert) W._supaUpsert('estimates', a); } catch (e) {} }); } catch (e) { warn(e); } }
  S.saves++; return est;
}
/* the record is on this page's list (the app's state draws a moment after the save) */
function seen(id, ms){
  var t0 = Date.now();
  return new Promise(function(res){ (function go(){ if (estById(id)) return res(true); if (Date.now() - t0 > (ms || 6000)) return res(false); later(go, 150); })(); });
}
function save(o, mode){
  var st = S.open; if (!st || st.busy) return null;
  var R = rowsOf(o);
  if (!R.length && !s((o.querySelector('[data-pe-f="scope"]') || {}).value)) { status(o, 'Type the scope or a line first.', 'warn'); return null; }
  var e = build(o, mode); put(e); st.id = e.id; return e;
}
function send(o){
  var st = S.open; if (!st || st.busy) return;
  var R = rowsOf(o), tot = totals(o);
  if (!st.pid) { status(o, 'Pick the job first — the proposal goes in that job\'s customer portal. (💾 Save draft keeps it meanwhile.)', 'warn'); return; }
  if (!R.length) { status(o, 'Add a line with its amount first.', 'warn'); return; }
  if (R.some(function(r){ return r.amt == null; })) { status(o, 'Every line needs its amount before it goes to the customer (or remove the line).', 'warn'); return; }
  if (!(tot > 0)) { status(o, 'The total is $0 — add the amounts first.', 'warn'); return; }
  var EF = W._gcEstFlow; if (!EF || typeof EF.post !== 'function') { status(o, 'The customer portal is not on this phone yet — 💾 Save draft and send it from the job\'s 📄 Paperwork.', 'warn'); return; }
  var e = save(o, 'send'); if (!e) return;
  st.busy = true; var b = o.querySelector('[data-pe="send"]'); if (b) { b.disabled = true; b.textContent = 'Sending to the portal…'; }
  var done = function(html, cls, label){ st.busy = false; if (b) { b.disabled = cls === 'ok'; b.textContent = label || '📤 Send to customer\'s portal'; } status(o, html, cls); };
  seen(e.id).then(function(){ return EF.post(st.pid, e.id, { portalOnly: true, force: true }); }).then(function(r){
    r = r || {}; S.posts.push({ at: nowIso(), pid: st.pid, est: e.id, ok: !!r.ok, why: s(r.why || r.error) });
    if (!r.ok) { done('Saved, but not in the portal yet — ' + esc(r.why || r.error || 'no answer') + '. It is on the job (📄 Paperwork → 📤 Put in portal).', 'warn'); return; }
    var cur = estById(e.id) || e; put(Object.assign({}, cur, { portalPostedAt: nowIso(), portalPostedBy: meName(), sentVia: 'portal', estinHold: false }));
    var p = proj(st.pid);
    done('✓ In ' + esc(s(p && p.client) || 'the customer') + '\'s portal to review and sign (' + esc(money(tot)) + '). Nothing was e-mailed or texted.', 'ok', '✓ Sent to the portal');
  }, function(x){ done('Saved, but the portal did not answer — ' + esc(s(x && x.message) || 'try again') + '.', 'warn'); });
}
function onClick(ev){
  var o = D.getElementById('gc-phest'); if (!o) return;
  var t = ev.target && ev.target.closest ? ev.target.closest('[data-pe],[data-pe-tpl]') : null; if (!t || !o.contains(t)) return;
  ev.preventDefault();
  var st = S.open, a = t.getAttribute('data-pe');
  if (t.hasAttribute('data-pe-tpl')) {
    var id = t.getAttribute('data-pe-tpl'); st.tpl = id;
    Array.prototype.forEach.call(o.querySelectorAll('[data-pe-tpl]'), function(x){ var on = x.getAttribute('data-pe-tpl') === id; x.setAttribute('aria-pressed', String(on)); x.setAttribute('aria-checked', String(on)); });
    if (!rowsOf(o).length) { var L = tplLines(id); if (L.length) o.querySelector('[data-pe-rows]').innerHTML = L.map(rowHtml).join(''); }   /* the PM's typing is never thrown away */
    var sc = o.querySelector('[data-pe-f="scope"]'); if (sc && !s(sc.value)) sc.value = tplScope(id);
    if (!st.payTouched && st.pay && st.pay.by !== 'mine') st.pay = payStart(st.pid, id);
    payPaint(o); totals(o); return;
  }
  if (a === 'x') { close(); return; }
  if (a === 'add') { var box = o.querySelector('[data-pe-rows]'); box.insertAdjacentHTML('beforeend', rowHtml({})); var ins = box.querySelectorAll('[data-pe-r="desc"]'); try { ins[ins.length - 1].focus(); } catch (e) {} return; }
  if (a === 'del') { var r = t.closest('[data-pe-row]'); if (r) r.remove(); if (!o.querySelector('[data-pe-row]')) o.querySelector('[data-pe-rows]').innerHTML = rowHtml({}); totals(o); unwarn(o); return; }
  if (a === 'save') { var e = save(o, 'draft'); if (e) status(o, '💾 Draft saved' + (e.pid ? ' on the job' : '') + ' — not in the customer\'s portal yet. 📐 Estimate on this job opens it again.', 'ok'); return; }
  if (a === 'send') { send(o); return; }
  if (a === 'other') { var c = { pid: st.pid, leadId: st.leadId, name: s((proj(st.pid) || {}).name), phonePicker: true }; close(); try { if (W._gcField && W._gcField.estimate) W._gcField.estimate(c); } catch (e) { warn(e); } }
}

W._gcPhoneEst = { want: want, open: open, close: close, build: build, tpls: tpls, payStart: payStart, draftOf: draftOf,
  state: function(){ return { want: want(), pm: pmRole(), phone: phoneWide(), role: role(), open: !!D.getElementById('gc-phest'), cur: S.open && { pid: S.open.pid, tpl: S.open.tpl, id: S.open.id, pay: S.open.pay }, saves: S.saves, posts: S.posts.slice(-10) }; } };
try { console.log('[GC] 📐 Simple phone estimate for PMs: template → lines → terms → portal (patch PHONEEST) — _gcPhoneEst.state()'); } catch (e) {}
})();
