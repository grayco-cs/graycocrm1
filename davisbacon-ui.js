/* davisbacon-ui.js — patch DAVIS (owner 12/23): Davis-Bacon / certified payroll in the staff CRM. Loaded by index.html (tools/patch_DAVISBACON.py)
   after davisbacon-core.js (window.GCDavis = the rules, shared with the portal and the server).

   1. ✏️ Edit Project → "Davis-Bacon (certified payroll)": On / Off (On by itself for public work; a person's pick always wins), contract no.,
      wage determination no., who we send it to, classifications with rate + fringe (a blank rate = "Needs info", never a guess).
      Admins, the office and PMs (by role).
   2. The job page (office / admins): "Davis-Bacon payroll" — every sub's weeks and where each stands, 👁 Check → the numbers, what looks wrong, the
      PDF, OK / Send back with a note. #davis=<packet> (the ✅ Approvals card) opens the same check.
   3. Files each signed PDF on the job (📁 category "Certified Payroll", never shown to the customer by itself; a corrected one archives the old).
      It is workers' pay: the documents list holds a stand-in address and _gcDavisBlob asks the server for the file (office / admins only). */
(function(){
'use strict';
var W = window, D = document;
if (W._gcDavis) return;
var C = W.GCDavis; if (!C) return;
var s = C.s, arr = C.arr;
function low(v){ return s(v).toLowerCase(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function crm(){ return W._crm || {}; }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} var e2 = ''; try { e2 = low(localStorage.getItem('grayco_user')); } catch (x) {} return arr(crm().users).filter(function(u){ return e2 && (low(u.email) === e2 || low(u.name) === e2); })[0] || {}; }
function isAdmin(){ var u = me(); return /^admin/i.test(s(u.role)) || low(u.payType) === 'owner'; }
function isOffice(){ try { if (typeof W._gcIsOfficeFull === 'function' && W._gcIsOfficeFull()) return true; } catch (e) {} return /^office/i.test(s(me().role)); }
function isPm(){ try { return !!(W._gcSubReview && W._gcSubReview.pmRole()); } catch (e) { return false; } }
function canSet(){ return isAdmin() || isOffice() || isPm(); }
function bpJobs(){ try { return (W._gcSys && W._gcSys.bp && W._gcSys.bp.jobs()) || []; } catch (e) { return []; } }
function ctxOf(p){ var K = crm(); return { bids: C.bidsOf(p, { bids: arr(K.bids), leads: arr(K.leads), jobs: arr(bpJobs()) }), customer: C.customerOf(p, K.customers) }; }
function stateOf(p){ return C.isOn(p, ctxOf(p)); }
function proj(pid){ return arr(crm().projects).filter(function(p){ return s(p.id) === s(pid); })[0] || null; }

/* ── 1. the setup in ✏️ Edit Project (React: e = jsx, re = the page's labelled field, z = the form's values, De = set them, R = input style) ── */
W._gcDavisField = function(e, re, z, De, R){
  try {
    if (!e || !z || !canSet()) return null;
    var st = stateOf(z), d = C.cfgOf(z), el = function(t, p, kids){ p = Object.assign({}, p || {}); if (kids !== undefined) p.children = kids; return Array.isArray(p.children) ? e.jsxs(t, p) : e.jsx(t, p); };
    var set = function(ch){ De(function(St){ var was = C.cfgOf(St); return Object.assign({}, St, { davisBacon: Object.assign({}, was, ch) }); }); };
    var pick = function(v){ set({ on: v, by: s(me().name) || s(me().email), at: new Date().toISOString() }); };
    var bt = function(on, v, txt){ return el('button', { type: 'button', 'data-db-on': v ? '1' : '0', 'aria-pressed': on ? 'true' : 'false', onClick: function(){ pick(v); }, style: { padding: '7px 16px', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, border: '1px solid ' + (on ? '#166534' : '#cbd5e1'), background: on ? '#166534' : '#fff', color: on ? '#fff' : '#334155' } }, txt); };
    var inp = function(k, v, on, ph, type){ return el('input', { 'data-db': k, style: Object.assign({}, R, { minWidth: 0 }), value: v == null ? '' : v, placeholder: ph || '', type: type || 'text', onChange: function(G){ on(G.target.value); } }); };
    var lab = function(l, kid){ return el('label', { style: { display: 'block', fontSize: 11, color: '#64748b', minWidth: 0 } }, [el('span', { style: { display: 'block', marginBottom: 3 } }, l), kid]); };
    var kids = [
      el('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } }, [
        el('b', { style: { fontSize: 13 } }, 'Davis-Bacon (certified payroll)'), bt(st.on, true, 'On'), bt(!st.on, false, 'Off'),
        el('span', { 'data-db-why': '1', style: { fontSize: 12, color: '#64748b' } }, (st.on ? 'On' : 'Off') + (st.by === 'auto' ? ' by itself — ' + st.why : ' — ' + st.why)) ])];
    if (st.on) {
      var cl = Array.isArray(d.classes) ? d.classes : [], need = C.needs(d), t = d.sendTo || {};
      var setC = function(i, k, v){ De(function(St){ var was = C.cfgOf(St), L = (Array.isArray(was.classes) ? was.classes : []).slice(); L[i] = Object.assign({}, L[i]); L[i][k] = v; return Object.assign({}, St, { davisBacon: Object.assign({}, was, { classes: L }) }); }); };
      kids.push(el('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 8, marginTop: 10 } }, [
        lab('Contract / procurement no.', inp('contractNo', d.contractNo, function(v){ set({ contractNo: v }); }, 'from the contract')),
        lab('Wage determination no.', inp('wdNo', d.wdNo, function(v){ set({ wdNo: v }); }, 'e.g. TN20260001')),
        lab('Project name on the forms', inp('project', d.project, function(v){ set({ project: v }); }, 'blank = the job address')),
        lab('First payroll week ending', inp('firstWeek', d.firstWeek, function(v){ set({ firstWeek: v ? C.weekEnd(v) : '' }); }, '', 'date')),
        lab('Send the payroll papers to (name)', inp('sendName', t.name, function(v){ set({ sendTo: Object.assign({}, t, { name: v }) }); }, 'agency, school or GC')),
        lab('Their e-mail', inp('sendEmail', t.email, function(v){ set({ sendTo: Object.assign({}, t, { email: v }) }); }, 'payroll@example.gov', 'email')) ]));
      kids.push(el('div', { style: { marginTop: 10, fontSize: 12, fontWeight: 700 } }, 'Work classifications (from the wage determination)'));
      cl.forEach(function(c, i){ c = c || {};
        kids.push(el('div', { 'data-db-class': String(i), style: { display: 'grid', gridTemplateColumns: 'minmax(120px,2fr) minmax(70px,1fr) minmax(70px,1fr) auto', gap: 6, marginTop: 6, alignItems: 'center' } }, [
          inp('cname', c.name, function(v){ setC(i, 'name', v); }, 'e.g. Laborer: common'), inp('crate', c.rate, function(v){ setC(i, 'rate', v); }, 'Rate — Needs info'), inp('cfringe', c.fringe, function(v){ setC(i, 'fringe', v); }, 'Fringe — Needs info'),
          el('button', { type: 'button', 'data-db-cdel': String(i), 'aria-label': 'Take this classification off', onClick: function(){ set({ classes: cl.filter(function(x, k){ return k !== i; }) }); }, style: { border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, padding: '7px 10px', cursor: 'pointer' } }, '✕') ])); });
      kids.push(el('button', { type: 'button', 'data-db-cadd': '1', onClick: function(){ set({ classes: cl.concat([{ name: '', rate: '', fringe: '' }]) }); }, style: { marginTop: 8, border: '1px solid #cbd5e1', background: '#fff', borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 12, fontWeight: 700 } }, '+ Add a classification'));
      if (need.length) kids.push(el('div', { 'data-db-need': '1', style: { marginTop: 8, fontSize: 12, color: '#92400E' } }, 'Needs info: ' + need.join(' · ')));
    }
    return el('div', { 'data-gc-davis-field': '1', style: { gridColumn: '1 / -1', border: '1px solid #e2e8f0', borderRadius: 10, padding: 10 } }, kids);
  } catch (x) { return null; }
};

W._gcDavis = { on: function(p){ return !!p && stateOf(p).on; }, stateOf: stateOf, canSet: canSet, proj: proj };
try { console.log('[GC] Davis-Bacon payroll papers (patch DAVIS): _gcDavis'); } catch (e) {}
})();
