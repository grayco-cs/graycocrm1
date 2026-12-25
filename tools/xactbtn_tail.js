/* __GC_PATCH_XACTBTN__ ═══════════════════════════════════════════════════════════════════════════════════════
   GrayCo — OPEN + IMPORT buttons for Xactimate (🛡 Insurance) and MICA (💧 Mitigation).   (patch XACTBTN)

   Owner: "all insurance jobs are bid with xactimate make sure i can add xactimate button in insurance tab and MICA button
   in mitigation" — chose "Open + import": one button opens the program online in a new tab, the one next to it brings the
   finished estimate back into the CRM.

   WHERE (painted into the claims app of patch BB — every view: the board, the claim page full and easy, the Projects job's
   "🛡 Claim" tab, the 💧 Mitigation tab and its drying-job pages, the full-screen phone view):
     • 🛡 Insurance board header and every claim page:  "Open Xactimate ↗"  +  "⬇ Import from Xactimate"
     • 💧 Mitigation board header and every mitigation job (a claim with mitigation scope / drying work):
                                                       "Open MICA ↗"       +  "⬇ Import from MICA"
   IMPORT:
     • Xactimate: the PDF or ESX goes through patch BB's own importer (_gcClaims.importPdf / importEsx) for that claim; the
       estimate version is tagged program "Xactimate". On a board header the claim is picked first in a list (no prompt()).
     • MICA: MICA writes Xactimate-format files. An estimate (ESX / PDF) goes to the same importer, tagged program "MICA"
       (side GrayCo — we write the mitigation estimate). A drying / moisture report PDF goes to the claim's documents as a
       "Drying report" (kind dryreport → BB_KIND 'mitigation', the Mitigation / moisture group). A PDF picked as an estimate
       whose name says drying / moisture is filed as a drying report too.
   LINKS: gc_kv "gc_integration_settings".launchLinks { xactimate, mica } — edited by an Admin only (⚙ Admin settings →
     📐 Xactimate & MICA links, and the same box on the claims app's ⚙ Integrations screen). Defaults www.xactimate.com /
     www.xactware.com. Only https links. No credentials anywhere — the program's own sign-in page asks for them.
   WHO: staff whose role is Admin / Insurance / Mitigation / Estimator (patch RP's role, 👁 View as followed; a second role
     of Estimator counts). Never by a name. The customer and sub portals are other pages and never load this.
   No pop-ups (no alert / confirm / prompt), no timers that reach the cloud, nothing is sent by this patch.
   Console: _gcXactBtn.state()
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════ */
(function(W, D){
'use strict';
if (W.__GC_PATCH_XACTBTN__) return; W.__GC_PATCH_XACTBTN__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function warn(e){ try { console.warn('[GC XACTBTN]', e && e.message || e); } catch (x) {} }
function G(){ return W._gcClaims && W._gcClaims.settings ? W._gcClaims : null; }

var DEFAULTS = { xactimate: 'https://www.xactimate.com', mica: 'https://www.xactware.com' };
var PROG = {
  xact: { k: 'xactimate', name: 'Xactimate', accept: '.pdf,.esx,.dxf,.skx,.sfz,.zip,application/pdf,*/*' },
  mica: { k: 'mica', name: 'MICA', accept: '.pdf,.esx,application/pdf' }
};
var DRY_RX = /dry(ing)?[\s_-]*(log|report|out)|moisture|psychrometric|atmospheric|readings?\b|monitoring/i;

/* ── who ─────────────────────────────────────────────────────────────────────────────────────────────── */
var OK_ROLE = /^(admin|owner|insurance|mitigation|estimator|senior estimator)\b/i;
function me(){ var m = W._gcMeNow; if (m) return m; try { var e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); return arr(W._crm && W._crm.users).filter(function(u){ return u && low(u.email) === e; })[0] || null; } catch (e) { return null; } }
function signedIn(){ try { var A = W.__GC_AUTH__; return !!(A && A.email && A.email()); } catch (e) { return false; } }
function onPortal(){ try { return /portal|\/bid\b|sub-?portal/i.test(W.location.pathname) || D.documentElement.classList.contains('gc-portal'); } catch (e) { return false; } }
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function viewingAs(){ try { return !!(W._gcRP && W._gcRP.viewAs && W._gcRP.viewAs()); } catch (e) { return false; } }
function effRole(){
  var r = '';
  try { if (W._gcRP && typeof W._gcRP.role === 'function') r = s(W._gcRP.role()); } catch (e) {}
  if (!r) { if (realAdmin()) return 'Admin'; var m = me() || {}; r = s(m.role) || s(m.profile); }
  return r;
}
function roleAllowed(role, role2){ return OK_ROLE.test(s(role)) || /^estimator$/i.test(s(role2)); }
function allowed(){
  if (!signedIn() || onPortal()) return false;
  var r2 = '';
  try { if (!viewingAs() && typeof W._gcRole2Of === 'function') r2 = s(W._gcRole2Of(me())); } catch (e) {}
  return roleAllowed(effRole(), r2);
}
function isAdmin(){ return realAdmin() && !viewingAs(); }

/* ── the links (gc_integration_settings.launchLinks) ─────────────────────────────────────────────────── */
function goodUrl(u){ u = s(u); return /^https:\/\/[^\s"'<>]+$/i.test(u) && u.length < 400 ? u : ''; }
function links(){
  var st = {}; try { st = G() ? G().settings() : {}; } catch (e) {}
  var L = (st && st.launchLinks) || {};
  return { xactimate: goodUrl(L.xactimate) || DEFAULTS.xactimate, mica: goodUrl(L.mica) || DEFAULTS.mica };
}
function saveLinks(x, m){
  if (!isAdmin()) return Promise.reject(new Error('Only an Admin can change these links.'));
  var g = G(); if (!g || !g.saveSettings) return Promise.reject(new Error('The insurance module is not loaded yet.'));
  var a = s(x), b = s(m);
  if (a && !goodUrl(a)) return Promise.reject(new Error('The Xactimate link must start with https://'));
  if (b && !goodUrl(b)) return Promise.reject(new Error('The MICA link must start with https://'));
  var cur = JSON.parse(JSON.stringify(g.settings() || {}));
  cur.launchLinks = { xactimate: a || DEFAULTS.xactimate, mica: b || DEFAULTS.mica, updatedAt: nowIso(), by: s((me() || {}).name) };
  return Promise.resolve(g.saveSettings(cur)).then(function(){ refreshHrefs(); return cur.launchLinks; });
}
function refreshHrefs(){
  var L = links();
  Array.prototype.forEach.call(D.querySelectorAll('a[data-gcxb-open]'), function(a){ var u = L[PROG[a.getAttribute('data-gcxb-open')].k]; if (a.getAttribute('href') !== u) a.setAttribute('href', u); });
}

/* ── the claims app: which app owns a root, and what it shows ────────────────────────────────────────── */
function apps(){ try { return arr(G()._test.apps()); } catch (e) { return []; } }
function appOf(root){ var r = null; apps().forEach(function(a){ if (a && a.root === root && !a.dead) r = a; }); return r; }
function isMit(c){ try { var f = G().mit && G().mit.isMit; return !!(c && (f ? f(c) : c.scope === 'mitigation' || c.scope === 'both')); } catch (e) { return false; } }
function curClaim(A){ try { return A.cur ? A.cur() : null; } catch (e) { return null; } }
/* what goes in this app's header: { where: 'board'|'claim', progs: ['xact'] / ['mica'] / ['xact','mica'], claimId } */
function plan(A){
  if (!A || !A.S) return null;
  var sc = s(A.S.screen), mode = A.opts && A.opts.mode === 'mitigation' ? 'mit' : 'ins';
  if (!(A.opts && A.opts.projectId) && (sc === 'board' || sc === 'mitboard')) return { where: 'board', progs: [mode === 'mit' ? 'mica' : 'xact'], claimId: '', mode: mode };
  if (sc === 'new' || sc === 'settings' || sc === 'approvals' || sc === 'mailmatch' || sc.indexOf('ins4') === 0) return null;
  var c = curClaim(A); if (!c) return null;
  var p = mode === 'mit' ? ['mica', 'xact'] : (isMit(c) ? ['xact', 'mica'] : ['xact']);
  return { where: 'claim', progs: p, claimId: s(c.id), mode: mode };
}
function groupHtml(k, where){
  var P = PROG[k], url = links()[P.k];
  return '<span class="gcxb" data-gcxb="' + k + '" data-gcxb-where="' + where + '">' +
    '<a class="gcbb-btn dk sm gcxb-open" data-gcxb-open="' + k + '" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" title="Opens ' + P.name + ' in a new tab — sign in there">Open ' + P.name + ' ↗</a>' +
    '<button type="button" class="gcbb-btn sm gcxb-imp" data-gcxb-imp="' + k + '" title="Bring the finished ' + P.name + ' estimate' + (k === 'mica' ? ' or drying report' : '') + ' into the CRM">⬇ Import from ' + P.name + '</button></span>';
}
function paintRoot(root, A0){
  var A = A0 || appOf(root), hd = root.querySelector('.gcbb-hd');
  var old = root.querySelectorAll('.gcxb');
  var pl = A && hd && allowed() ? plan(A) : null;
  var key = pl ? pl.where + '|' + pl.progs.join(',') + '|' + pl.claimId : '';
  if (!pl) { Array.prototype.forEach.call(old, function(n){ n.remove(); }); return; }
  var have = hd.querySelector('.gcxb-wrap');
  if (have && have.getAttribute('data-k') === key && old.length === pl.progs.length) return;
  Array.prototype.forEach.call(old, function(n){ if (!have || !have.contains(n)) n.remove(); });
  if (have) have.remove();
  var w = D.createElement('span'); w.className = 'gcxb-wrap'; w.setAttribute('data-k', key); w.setAttribute('data-claim', pl.claimId);
  w.innerHTML = '<button type="button" class="gcbb-btn sm gcxb-m" aria-expanded="false" aria-label="' + pl.progs.map(function(k){ return PROG[k].name; }).join(', ') + '">' + (pl.where === 'claim' ? 'More' : pl.progs.map(function(k){ return PROG[k].name; }).join(', ')) + ' ▾</button>' + pl.progs.map(function(k){ return groupHtml(k, pl.where); }).join('');
  var mb = w.querySelector('.gcxb-m'), fold = function(){ w.classList.toggle('open', !!A.S.gcxbOpen); mb.setAttribute('aria-expanded', String(!!A.S.gcxbOpen)); }; mb.onclick = function(e){ e.stopPropagation(); A.S.gcxbOpen = !A.S.gcxbOpen; fold(); }; fold();   /* patch INSPLAIN: one button on a phone */
  var before = hd.querySelector('[data-a="settings"]') || hd.querySelector('[data-a="mitall"]') || hd.querySelector('[data-a="close"]');
  if (before && before.parentNode === hd) hd.insertBefore(w, before); else hd.appendChild(w);
}
var PAINTING = false;
function paint(){
  if (PAINTING) return; PAINTING = true;
  try {
    css();
    Array.prototype.forEach.call(D.querySelectorAll('[data-gcbb]'), function(r){ try { paintRoot(r); } catch (e) { warn(e); } });
    paintSettingsScreen();
  } catch (e) { warn(e); }
  PAINTING = false;
}
/* patch BB's App.render calls this right after it repaints (the hook patch_XACTBTN.py adds) — no page watcher, no polling */
W._gcbbAfterRender = function(A){ try { if (!A || !A.root || PAINTING) return; css(); paintRoot(A.root, A); paintSettingsRoot(A.root, A); } catch (e) { warn(e); } };

/* ── styles (the claims app's own buttons; only the spacing is new) ──────────────────────────────────── */
function css(){
  if (D.getElementById('gcxb-css')) return;
  var st = D.createElement('style'); st.id = 'gcxb-css';
  st.textContent = '.gcxb-m{display:none!important}@media (max-width:700px){.gcxb-m{display:inline-flex!important;min-height:44px}.gcxb-wrap:not(.open)>.gcxb{display:none}}.gcxb-wrap{display:inline-flex;gap:8px;flex-wrap:wrap;align-items:center}.gcxb{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap}' +
    '.gcxb a.gcbb-btn{text-decoration:none}.gcbb-hd .gcxb .gcxb-imp{background:#fff;color:var(--brand,#241968);border-color:#fff}' +
    '.gcxb-ov{position:fixed;inset:0;z-index:2147483200;background:rgba(15,12,40,.45);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px;min-height:0}' +
    '.gcxb-ov .gcxb-sh{width:100%;max-width:560px;background:var(--card,#fff);border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:16px}' +
    '.gcxb-sh h3{display:flex;align-items:center;gap:8px;font-size:18px}.gcxb-sh h3 .x{margin-left:auto}' +
    '.gcxb-sh p{color:var(--muted);font-size:14px;margin:8px 0}.gcxb-list{display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow:auto;margin-top:8px}' +
    '.gcxb-row{display:flex;flex-direction:column;align-items:flex-start;text-align:left;padding:10px 12px;border:1px solid var(--line,#E4E6EE);border-radius:10px;background:#fff}' +
    '.gcxb-row:hover,.gcxb-row:focus-visible{border-color:var(--gold,#F2A51A)}.gcxb-row span{font-size:13px;color:var(--muted)}' +
    '.gcxb-kind{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.gcxb-kind label{display:flex;gap:6px;align-items:center;padding:8px 10px;border:1px solid var(--line,#E4E6EE);border-radius:10px;font-weight:700;cursor:pointer}' +
    '.gcxb-kind label.on{border-color:var(--gold,#F2A51A);background:#FFF7E6}.gcxb-msg{margin-top:8px;font-weight:700}.gcxb-msg.bad{color:var(--bad,#C2312F)}.gcxb-msg.ok{color:var(--ok,#1F7A4D)}' +
    '.gcxb-set label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:700;color:var(--muted,#5B5F75);margin:8px 0}' +
    '.gcxb-set input{min-height:38px;border:1px solid #D5D7E3;border-radius:8px;padding:6px 10px;font:inherit;color:inherit;width:100%;box-sizing:border-box}' +
    '.gcxb-set .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}.gcxb-set small{display:block;color:var(--muted,#5B5F75);font-weight:400}';
  (D.head || D.documentElement).appendChild(st);
}

/* ── busy / toast: the claims app's own strip ───────────────────────────────────────────────────────── */
function busy(msg){
  var b = D.getElementById('gcbb-busy');
  if (!msg) { if (b) b.remove(); return; }
  if (!b) { b = D.createElement('div'); b.id = 'gcbb-busy'; b.className = 'gcbb-busy'; b.setAttribute('role', 'status'); D.body.appendChild(b); }
  b.textContent = msg;
}
function toast(msg, ms){ busy(msg); later(function(){ var b = D.getElementById('gcbb-busy'); if (b && b.textContent === msg) busy(''); }, ms || 3200); }

/* ── a file chooser (inside the click that asked for it) ────────────────────────────────────────────── */
var CHOOSER = null;   /* tests: replace with function(accept) → Promise<File|null> */
function chooseFile(accept){
  if (CHOOSER) return Promise.resolve(CHOOSER(accept));
  return new Promise(function(res){
    var i = D.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none'; i.setAttribute('data-gcxb-file', '1');
    i.addEventListener('change', function(){ var f = i.files && i.files[0]; i.remove(); res(f || null); });
    D.body.appendChild(i); i.click();
  });
}
function isEsx(f){ return /\.(esx|zip)$/i.test(s(f && f.name)) || /zip/i.test(s(f && f.type)); }
function isPdf(f){ return /\.pdf$/i.test(s(f && f.name)) || /pdf/i.test(s(f && f.type)); }

/* ── IMPORT: route to patch BB's importer / the claim's documents ────────────────────────────────────── */
function tagEstimate(claimId, estId, program){
  var g = G(); if (!g || !g.update) return Promise.resolve();
  return g.update(claimId, function(c){
    arr(c.estimates).forEach(function(e){ if (e && e.id === estId) { e.program = program; e.updatedAt = nowIso(); if (program === 'MICA' && !/mica/i.test(s(e.label))) e.label = 'MICA — ' + (s(e.label) || 'Mitigation estimate'); } });
    arr(c.docs).forEach(function(d){ if (d && d.estimateId === estId && !d.program) { d.program = program; d.updatedAt = nowIso(); } });
  }, true);
}
function importEstimate(claimId, file, program){
  var g = G(); if (!g) return Promise.reject(new Error('The insurance module is not loaded yet.'));
  if (!g.get(claimId)) return Promise.reject(new Error('That claim was not found.'));
  var side = program === 'MICA' ? 'grayco' : undefined;
  var p;
  if (isEsx(file)) { busy('Reading the ' + program + ' ESX…'); p = g.importEsx(claimId, file, side); }
  else if (isPdf(file)) p = g.importPdf(claimId, file, busy, side);
  else return Promise.reject(new Error('Pick the ' + program + ' estimate as an ESX or a PDF.'));
  return p.then(function(est){ return tagEstimate(claimId, est.id, program).then(function(){ return est; }); });
}
function importDrying(claimId, file){
  var g = G(); if (!g) return Promise.reject(new Error('The insurance module is not loaded yet.'));
  var c = g.get(claimId); if (!c) return Promise.reject(new Error('That claim was not found.'));
  if (!isPdf(file)) return Promise.reject(new Error('Pick the MICA drying / moisture report as a PDF.'));
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('File storage is not ready — try again in a moment.'));
  busy('Saving the drying report to the claim…');
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: c.projectId, name: file.name })).then(function(m){
    return g.doc(claimId, { kind: 'dryreport', name: file.name, ref: (m && m.ref) || '', type: file.type || 'application/pdf', size: file.size, program: 'MICA', source: 'MICA' });
  });
}
/* kind: 'estimate' | 'dry' ; returns a promise of { kind, est|doc } */
function runImport(prog, claimId, file, kind){
  var program = PROG[prog].name;
  if (!file) return Promise.resolve(null);
  if (prog === 'xact' && W._gcXactIn && G() && G()._test.importer && !G()._test.importer()) return W._gcXactIn.take([file], { A: apps().filter(function(a){ return a && !a.dead && a.root && a.root.isConnected; })[0], claimId: claimId });   /* patch XACTIN */
  if (prog === 'mica' && (kind === 'dry' || (isPdf(file) && DRY_RX.test(s(file.name))))) {   /* a PDF named "drying / moisture …" is the report */
    return importDrying(claimId, file).then(function(d){ busy(''); toast('📄 Drying report saved to the claim’s documents (Mitigation / moisture)'); afterImport(claimId, 'dry'); return { kind: 'dry', doc: d }; });
  }
  return importEstimate(claimId, file, program).then(function(est){
    busy(''); toast(program + ' estimate v' + est.version + ' imported' + (est.totals && est.totals.rcv ? ' — RCV $' + Number(est.totals.rcv).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''));
    afterImport(claimId, 'estimate', est); return { kind: 'estimate', est: est };
  });
}
/* show the result where the person is: the claim's Estimate / Documents (full view); easy view stays */
function afterImport(claimId, kind, est){
  apps().forEach(function(A){
    try {
      if (!A || A.dead || !A.root.isConnected) return;
      var c = curClaim(A);
      if (A.S.screen === 'board' && !(A.opts && A.opts.projectId)) return;
      if (!c || s(c.id) !== s(claimId)) return;
      if (!A.S.easy) { A.S.tab = kind === 'dry' ? 'docs' : 'estimate'; if (est) A.S.estV = est.id; }
      A.render(true);
    } catch (e) { warn(e); }
  });
}
function failMsg(e){ busy(''); var m = s(e && e.message || e) || 'The import did not work.'; toast('✕ ' + m, 6000); return m; }

/* ── the sheet: pick a claim (board) and, for MICA, what the file is ─────────────────────────────────── */
function closeSheet(){ var o = D.getElementById('gcxb-ov'); if (o) o.remove(); }
function claimList(prog){
  var g = G(); if (!g) return [];
  var l = []; try { l = arr(g.visible ? g.visible() : g.list()); } catch (e) { l = []; }
  if (prog === 'mica') l = l.filter(isMit);
  return l.slice().sort(function(a, b){ return s(a.updatedAt || a.createdAt) < s(b.updatedAt || b.createdAt) ? 1 : -1; });
}
function titleOf(c){ try { return G().ext.claimTitle(c); } catch (e) { return s(c.title) || s(c.insured) || 'Claim ' + s(c.claimNumber); } }
function openSheet(prog, claimId){
  closeSheet(); css();
  var P = PROG[prog], mica = prog === 'mica';
  var o = D.createElement('div'); o.id = 'gcxb-ov'; o.className = 'gcbb gcxb-ov'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Import from ' + P.name); o.setAttribute('data-gc-keep', '1');
  var S = { kind: 'estimate', q: '' };
  function rows(){
    var q = low(S.q), l = claimList(prog).filter(function(c){ return !q || low([titleOf(c), c.insured, c.address, c.claimNumber, c.carrier].join(' ')).indexOf(q) >= 0; });
    var own = !mica && !q && W._gcXactIn ? '<button type="button" class="gcxb-row" data-gcxb-claim=""><b>New claim, or let the file find it</b><span>By claim number and address. In doubt it asks you.</span></button>' : '';   /* the first estimate of a new customer: there is no claim to pick yet */
    if (!l.length && own) return own;
    if (!l.length) return '<div class="gcbb-empty">' + (q ? 'No claim matches “' + esc(S.q) + '”.' : mica ? 'No mitigation jobs yet — start one with “+ New mitigation job”.' : 'No claims yet — open one with “+ New claim”.') + '</div>';
    return own + l.slice(0, 80).map(function(c){ return '<button type="button" class="gcxb-row" data-gcxb-claim="' + esc(c.id) + '"><b>' + esc(titleOf(c)) + '</b><span>' + esc([c.claimNumber ? '#' + c.claimNumber : '', c.carrier, c.address, c.phase].filter(Boolean).join(' · ')) + '</span></button>'; }).join('');
  }
  function kindBox(){
    if (!mica) return '';
    return '<div class="gcxb-kind" role="radiogroup" aria-label="What is the MICA file">' +
      [['estimate', '📐 Estimate (ESX or PDF)'], ['dry', '💧 Drying / moisture report (PDF)']].map(function(k){ return '<label class="' + (S.kind === k[0] ? 'on' : '') + '"><input type="radio" name="gcxbkind" value="' + k[0] + '"' + (S.kind === k[0] ? ' checked' : '') + '> ' + k[1] + '</label>'; }).join('') + '</div>';
  }
  function draw(msg, cls){
    var c = claimId && G() ? G().get(claimId) : null;
    o.innerHTML = '<div class="gcxb-sh"><h3>⬇ Import from ' + esc(P.name) + '<button type="button" class="gcbb-btn sm x" data-gcxb-x aria-label="Close">✕</button></h3>' +
      (c ? '<p>Into <b>' + esc(titleOf(c)) + '</b>' + (c.claimNumber ? ' · #' + esc(c.claimNumber) : '') + '.</p>' : '<p>Which claim is this ' + esc(P.name) + ' file for?</p>') +
      (mica ? '<p>MICA saves Xactimate-format files: an estimate goes in as a new estimate version (tagged MICA); a drying or moisture report goes to the claim’s documents.</p>' : '<p>The estimate PDF or ESX from Xactimate — each import is a new version (supplements).</p>') +
      kindBox() +
      (c ? '<div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button type="button" class="gcbb-btn pri" data-gcxb-go>⬆ Choose the ' + (mica && S.kind === 'dry' ? 'report PDF' : 'file') + '</button></div>'
         : '<input class="gcbb-in" type="search" data-gcxb-q placeholder="Search claim, insured, address, claim #" aria-label="Search claims" value="' + esc(S.q) + '" style="width:100%;min-height:40px;border:1px solid #D5D7E3;border-radius:8px;padding:6px 10px;margin-top:6px"><div class="gcxb-list">' + rows() + '</div>') +
      (msg ? '<div class="gcxb-msg ' + (cls || '') + '" role="status">' + esc(msg) + '</div>' : '') + '</div>';
  }
  function go(cid){
    var kind = mica ? S.kind : 'estimate';
    var accept = mica && kind === 'dry' ? '.pdf,application/pdf' : P.accept;
    return chooseFile(accept).then(function(f){
      if (!f) return null;
      closeSheet();
      return runImport(prog, cid, f, kind).catch(function(e){ failMsg(e); return null; });
    });
  }
  o.addEventListener('click', function(ev){
    var t = ev.target;
    if (t === o || (t.closest && t.closest('[data-gcxb-x]'))) return closeSheet();
    var r = t.closest && t.closest('[data-gcxb-claim]'); if (r) return go(r.getAttribute('data-gcxb-claim'));
    if (t.closest && t.closest('[data-gcxb-go]')) return go(claimId);
  });
  o.addEventListener('change', function(ev){ var t = ev.target; if (t && t.name === 'gcxbkind') { S.kind = t.value; draw(); } });
  o.addEventListener('input', function(ev){ var t = ev.target; if (t && t.hasAttribute && t.hasAttribute('data-gcxb-q')) { S.q = t.value; var box = o.querySelector('.gcxb-list'); if (box) box.innerHTML = rows(); } });
  o.addEventListener('keydown', function(ev){ if (ev.key === 'Escape') closeSheet(); });
  draw(); D.body.appendChild(o);
  try { var f0 = o.querySelector('[data-gcxb-q]') || o.querySelector('[data-gcxb-go]'); if (f0) f0.focus(); } catch (e) {}
  return o;
}
/* the ⬇ button */
function onImport(btn){
  if (!allowed()) return;
  var prog = btn.getAttribute('data-gcxb-imp'), wrap = btn.closest('.gcxb-wrap'), cid = wrap ? s(wrap.getAttribute('data-claim')) : '';
  if (!cid || prog === 'mica') return openSheet(prog, cid);   /* board: pick the claim · MICA: estimate or drying report */
  return chooseFile(PROG[prog].accept).then(function(f){ return f ? runImport(prog, cid, f, 'estimate').catch(function(e){ failMsg(e); return null; }) : null; });
}
D.addEventListener('click', function(ev){
  var b = ev.target && ev.target.closest && ev.target.closest('[data-gcxb-imp]');
  if (b) { ev.preventDefault(); ev.stopPropagation(); onImport(b); return; }
  var a = ev.target && ev.target.closest && ev.target.closest('a[data-gcxb-open]');
  if (a) { var u = links()[PROG[a.getAttribute('data-gcxb-open')].k]; if (a.getAttribute('href') !== u) a.setAttribute('href', u); ev.stopPropagation(); }   /* the browser opens it in a new tab (target _blank, rel noopener) */
}, true);

/* ── Admin: the two links ────────────────────────────────────────────────────────────────────────────── */
var BTNP = 'min-height:36px;border:0;background:#F2A51A;color:#1B1452;border-radius:8px;padding:0 14px;font-weight:800;cursor:pointer;font-family:inherit';
var BTN = 'min-height:36px;border:1px solid #CBD2E1;background:#fff;color:#241968;border-radius:8px;padding:0 12px;font-weight:700;cursor:pointer;font-family:inherit';
var SAID = { t: '', cls: '', at: 0 };
function renderLinks(box){
  css();
  if (!isAdmin()) { box.innerHTML = '<p>Only an Admin can change the Xactimate and MICA links.</p>'; return; }
  var L = links();
  box.classList.add('gcxb-set');
  box.innerHTML = '<p style="color:#55626F;margin:0 0 6px">The “Open Xactimate ↗” (🛡 Insurance) and “Open MICA ↗” (💧 Mitigation) buttons open these pages in a new tab. ' +
      'Put in the page you sign in at — the defaults are the companies’ home pages, not checked as the exact sign-in pages. No passwords are kept here; each person signs in on the program’s own page.</p>' +
    '<label>Xactimate — link to open<input type="url" data-gcxb-l="xactimate" value="' + esc(L.xactimate) + '" placeholder="' + DEFAULTS.xactimate + '"><small>Default ' + DEFAULTS.xactimate + '</small></label>' +
    '<label>MICA — link to open<input type="url" data-gcxb-l="mica" value="' + esc(L.mica) + '" placeholder="' + DEFAULTS.mica + '"><small>Default ' + DEFAULTS.mica + '</small></label>' +
    '<div class="row"><button type="button" data-gcxb-save style="' + BTNP + '">Save links</button><button type="button" data-gcxb-def style="' + BTN + '">Back to the defaults</button><span class="gcxb-msg" role="status"></span></div>';
  var msg = box.querySelector('.gcxb-msg');
  function say(t, cls){ SAID = { t: t, cls: cls || '', at: Date.now() }; msg.textContent = t; msg.className = 'gcxb-msg ' + (cls || ''); }
  if (SAID.t && Date.now() - SAID.at < 8000) { msg.textContent = SAID.t; msg.className = 'gcxb-msg ' + SAID.cls; }   /* the screen repainted after a save */
  box.querySelector('[data-gcxb-def]').onclick = function(){ box.querySelector('[data-gcxb-l="xactimate"]').value = DEFAULTS.xactimate; box.querySelector('[data-gcxb-l="mica"]').value = DEFAULTS.mica; say('Defaults filled in — press Save links.'); };
  box.querySelector('[data-gcxb-save]').onclick = function(){
    saveLinks(box.querySelector('[data-gcxb-l="xactimate"]').value, box.querySelector('[data-gcxb-l="mica"]').value).then(function(){ say('✓ Saved — the buttons use the new links', 'ok'); }, function(e){ say(s(e && e.message), 'bad'); });
  };
}
var SECTION = false;
function addSection(){
  if (SECTION || typeof W._gcAdmAddSection !== 'function') return SECTION;
  W._gcAdmAddSection({ id: 'xactlinks', after: 'integrations', ic: '📐', t: 'Xactimate & MICA links', d: 'The page the “Open Xactimate ↗” and “Open MICA ↗” buttons open (no passwords kept)', render: renderLinks,
    count: function(){ var L = links(); return L.xactimate === DEFAULTS.xactimate && L.mica === DEFAULTS.mica ? 'defaults' : 'custom links'; } });
  SECTION = true; return true;
}
/* the same box on the claims app's ⚙ Integrations screen (Admins) */
function paintSettingsScreen(){ Array.prototype.forEach.call(D.querySelectorAll('[data-gcbb]'), function(r){ paintSettingsRoot(r); }); }
function paintSettingsRoot(root, A0){
  {
    var A = A0 || appOf(root), on = !!(A && A.S && A.S.screen === 'settings' && isAdmin()), have = root.querySelector('.gcxb-setpanel');
    if (!on) { if (have) have.remove(); return; }
    if (have) return;
    var anchor = root.querySelector('.gcbb-setform'); if (!anchor) return;
    var p = D.createElement('div'); p.className = 'gcbb-panel gcxb-setpanel'; p.innerHTML = '<h3>📐 Xactimate &amp; MICA — link to open</h3><div class="gcxb-setbox"></div>';
    anchor.parentNode.insertBefore(p, anchor.nextSibling);
    renderLinks(p.querySelector('.gcxb-setbox'));
  }
}

/* ── start: repaint when the claims app repaints (no polling of the cloud) ───────────────────────────── */
function start(){
  addSection();
  paint();   /* apps already on screen (normally none yet: patch BB mounts them a moment later and the hook paints them) */
}
if (D.body) start(); else D.addEventListener('DOMContentLoaded', start);

W._gcXactBtn = {
  links: links, saveLinks: saveLinks, allowed: allowed, roleAllowed: roleAllowed, plan: plan, paint: paint, openSheet: openSheet,
  importEstimate: importEstimate, importDrying: importDrying, runImport: runImport, DEFAULTS: DEFAULTS, DRY_RX: DRY_RX,
  _test: { setChooser: function(f){ CHOOSER = f; } },
  state: function(){ return { allowed: allowed(), role: effRole(), admin: isAdmin(), links: links(), painted: D.querySelectorAll('.gcxb').length }; }
};
try { console.log('[GC] Xactimate / MICA buttons (patch XACTBTN): _gcXactBtn.state()'); } catch (e) {}
})(window, document);
