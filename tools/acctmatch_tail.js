/*ACCTMATCH*/ /* __GC_PATCH_ACCTMATCH__ — ACCOUNTING: MANY RECEIPTS AT ONCE, EACH ONE ON ITS JOB, THE REST IN NEEDS A MATCH (owner 12/4:
   "needs a match doesn't work on accounting; when we enter a bunch of files into the CRM they should be uploaded into the CRM,
   matched if possible; we are sending in receipts etc for Home Depot right now").
   WHAT WAS WRONG
     · ⬆ Upload (the one button the office sees) took ONE file (no `multiple`, no photos); a drag-and-drop onto Accounting was not
       caught (the browser opened the file and left the CRM); 📥 Drop invoices & receipts was folded under More tools.
     · Needs a match never showed the dropped / e-mailed receipts and bills that need a job: they live in the money mailbox
       (patch MONEY's 📥 Needs a job), which was only read while the To-Do was on screen — on Accounting the list was always empty.
     · a pick from the one-tap job list could land on ANOTHER row with the same list (patch PICKLIGHT re-applies the value on a
       look-alike <select> after the panel redraws).
   NOW
     1. ⬆ Upload / drop anywhere on Accounting: many files at once (PDFs, photos, CSV / Excel). QuickBooks reports (CSV / Excel, a
        QuickBooks invoice PDF, a statement PDF) go through the QuickBooks upload as before, one after the other; every receipt /
        bill / invoice goes through patch BULKDROP's queue (kept first in the CRM's file store, read, placed — 3 at a time, no
        pop-up): on its job as a pending Expense (a supplier such as Home Depot — never a sub bill), attached to the QuickBooks /
        card line it pays, a sub's invoice to ✅ Approvals, or Needs a match. The same file twice (or one that came by e-mail)
        is skipped. Progress shows on the panel (n of N, what each became).
     2. NEEDS A MATCH lists them inline: each with the CRM's best job as ONE TAP (✓ Put on <job>), the other likely jobs, a pick
        list of every open job (and Overhead), 📄 the file, Not ours (set aside, kept). Opening the list reads the money mailbox
        (at most once a minute; no timer reaches the cloud).
   API: window._gcAcctMatch = { many(files), drop(files), rows(), n(), sig(), put(id, pid), pull(force), tick(), top(), isPic(f), state() } */
(function(W, D){
'use strict';
if (!D || W.__GC_PATCH_ACCTMATCH__) return; W.__GC_PATCH_ACCTMATCH__ = true;
var ST = function(f, ms){ return (W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout).call(W, f, ms || 0); };
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function num(v){ var n = parseFloat(s(v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return '$' + (Math.round(num(v) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects).filter(function(p){ return !p.deleted; }); }
function proj(pid){ return pid ? projects().filter(function(p){ return s(p.id) === s(pid); })[0] || null : null; }
function poOf(p){ return s(p && (p.autoPO || p.po)); }
function openJob(p){ return p && !p.archived && !/^(completed?|closed|lost|cancel+ed|dead|archived|void)$/i.test(s(p.status)); }
function me(){ try { if (typeof W._gcMeUser === 'function') { var u = W._gcMeUser(); if (u) return u; } } catch (e) {} return {}; }
function myName(){ var u = me(); return s(u.name) || s(u.email).split('@')[0] || 'office'; }
function viewingAs(){ try { return !!(W._gcVAS && W._gcVAS.active && W._gcVAS.active()); } catch (e) { return false; } }
/* who may drop and place: the money people (patch BULKDROP / MONEY's rule, by role) */
function moneyPerson(){ var u = me(); if (viewingAs()) return false; return /^(admin|office)/i.test(s(u.role)) || /office/i.test(s(u.profile)) || low(u.payType) === 'owner'; }
function AS(){ return W._gcAcctSimple || null; }
function onAcct(){ return !!D.getElementById('gck-root') && !!(AS() && AS().canUse && AS().canUse()); }

var M = { cur: [], msg: '', bad: false, sorting: 0, qbLeft: 0, lastSig: '', notes: {}, busy: {} };

/* ── the money mailbox (patch MONEY's 📥 Needs a job reads it): read when Accounting / Needs a match opens ── */
var pulledAt = 0;
function pull(force){
  var X = W._gcMoneyMail; if (!X || !X.pull || !X.state || !moneyPerson()) return;
  var st = X.state() || {}; if (st.loading) return;
  var last = Math.max(pulledAt, num(st.at));
  if (last && Date.now() - last < (force ? 10000 : 60000)) return;
  pulledAt = Date.now();
  try { Promise.resolve(X.pull()).then(function(){ LC.at = 0; redraw(); }, function(){}); } catch (e) {}
}

/* ── the files ── */
function isPic(f){ return /^image\//i.test(s(f && f.type)) || /\.(jpe?g|png|gif|webp|heic|heif|tiff?|bmp)$/i.test(s(f && f.name)); }
function isPdf(f){ return /pdf/i.test(s(f && f.type)) || /\.pdf$/i.test(s(f && f.name)); }
function isSheet(f){ return /\.(csv|tsv|xlsx?|txt)$/i.test(s(f && f.name)) || /csv|spreadsheet|excel/i.test(s(f && f.type)); }
function yieldNow(){ return new Promise(function(r){ ST(r, 0); }); }
/* a PDF QuickBooks / a supplier statement made (it has text) → the QuickBooks upload; a receipt / bill / scan → the drop queue */
function pdfKind(f){
  if (!(f.size < 6e6) || typeof W._gcPdfText !== 'function' || typeof f.arrayBuffer !== 'function') return Promise.resolve('drop');
  return f.arrayBuffer().then(function(b){ return W._gcPdfText(new Uint8Array(b)); }).then(function(t){
    var C = W._gcAcctSimpleCore; if (!C || !s(t)) return 'drop';
    var k = C.detect(t, { pdf: true }); return k === 'statement' || k === 'invoicepdf' ? 'qb' : 'drop';
  }, function(){ return 'drop'; });
}
function drop(files){
  files = Array.prototype.slice.call(files || []); if (!files.length) return Promise.resolve([]);
  var B = W._gcBulkDrop;
  if (!B || !B.add) { say('The receipt reader is not loaded on this screen yet — try again in a moment.', true); return Promise.resolve([]); }
  if (!moneyPerson()) { say('Dropping receipts and invoices is for admins and the office.', true); return Promise.resolve([]); }
  return Promise.resolve(B.add(files)).then(function(made){
    var b = s(arr(made)[0] && arr(made)[0].batch); if (b && M.cur.indexOf(b) < 0) M.cur.push(b);
    redraw(); return made;
  });
}
/* many files at once (the ⬆ Upload button with several files, a photo, or a drop on Accounting) */
function many(files){
  files = Array.prototype.slice.call(files || []).filter(Boolean); if (!files.length) return Promise.resolve();
  var qb = [], later = [], pics = [], pdfs = [];
  files.forEach(function(f){ if (isSheet(f)) qb.push(f); else if (isPdf(f)) pdfs.push(f); else pics.push(f); });
  if (!M.cur.length || !busyNow()) M.cur = [];
  M.msg = ''; M.sorting = pdfs.length; redraw();
  var go = pics.length ? drop(pics) : Promise.resolve();
  /* PDFs: one at a time (a short look at each one's text), the drop queue gets them in small groups so reading starts right away */
  return go.then(function(){
    return pdfs.reduce(function(p, f, i){ return p.then(function(){
      return pdfKind(f).then(function(k){ if (k === 'qb') qb.push(f); else later.push(f); M.sorting = pdfs.length - i - 1;
        if (later.length >= 5 || (i === pdfs.length - 1 && later.length)) { var g = later.splice(0); return drop(g).then(yieldNow); }
        return yieldNow(); });
    }); }, Promise.resolve());
  }).then(function(){
    M.sorting = 0; M.qbLeft = qb.length; redraw();
    var A = AS(); if (!qb.length || !A || !A.upload) return;
    /* QuickBooks reports: the QuickBooks upload, one after the other */
    return qb.reduce(function(p, f){ return p.then(function(){ return Promise.resolve(A.upload(f)).then(function(){ M.qbLeft--; }, function(){ M.qbLeft--; }); }); }, Promise.resolve());
  }).then(function(){ M.qbLeft = 0; redraw(); }, function(e){ M.sorting = 0; M.qbLeft = 0; say('Something went wrong while sorting the files (' + s(e && e.message) + ') — nothing was lost; try the rest again.', true); });
}

/* ── the progress of what was dropped here ── */
function myItems(){ var B = W._gcBulkDrop; if (!B || !B.items || !M.cur.length) return []; return B.items().filter(function(x){ return M.cur.indexOf(s(x.batch)) >= 0; }); }
function busyNow(){ return M.sorting > 0 || M.qbLeft > 0 || myItems().some(function(x){ return x.st !== 'placed'; }); }
var WORD = { attached: 'attached to the line it pays', subinv: 'sub invoice → ✅ Approvals', expense: 'on its job (expense)', needs: 'needs a match (below)', dup: 'already in the CRM — skipped', error: 'not taken' };
function top(){
  var L = myItems(), zone = '<div class="gam-zone" data-gam-do="pick" role="button" tabindex="0">📥 <b>Drop receipts &amp; invoices here</b> — PDFs and photos, as many as you like (or tap to pick). Each one is kept, read and put on its job; anything not certain waits below.</div>';
  if (!L.length && !M.sorting && !M.qbLeft && !M.msg) return '<div class="gas-card gam-card">' + zone + '</div>';
  var c = { attached: 0, subinv: 0, expense: 0, needs: 0, dup: 0, error: 0 }, left = 0;
  L.forEach(function(x){ if (x.st !== 'placed') { left++; return; } var k = x.out ? x.out.k : 'error'; c[k] = (c[k] || 0) + 1; });
  var done = L.length - left, parts = [];
  if (c.expense) parts.push(c.expense + ' put on their job' + (c.expense === 1 ? '' : 's') + ' (expense' + (c.expense === 1 ? '' : 's') + ')');
  if (c.attached) parts.push(c.attached + ' attached to the line' + (c.attached === 1 ? '' : 's') + ' they pay');
  if (c.subinv) parts.push(c.subinv + ' sub invoice' + (c.subinv === 1 ? '' : 's') + ' → ✅ Approvals');
  if (c.needs) parts.push(c.needs + (c.needs === 1 ? ' needs' : ' need') + ' a match (below)');
  if (c.dup) parts.push(c.dup + ' already in the CRM (skipped)');
  if (c.error) parts.push(c.error + ' not taken');
  var head = (L.length ? done + ' of ' + L.length + ' file' + (L.length === 1 ? '' : 's') + ' done' : 'Sorting the files') + (M.sorting ? ' · sorting ' + M.sorting + ' more…' : '') + (M.qbLeft ? ' · ' + M.qbLeft + ' QuickBooks file' + (M.qbLeft === 1 ? '' : 's') + ' to read…' : '') + (left ? ' · reading ' + left + '…' : '');
  var pct = L.length ? Math.round(done * 100 / L.length) : 0;
  var rows = L.map(function(x){
    var k = x.st === 'placed' ? (x.out ? x.out.k : 'error') : '', r = x.read || {};
    var what = r.vendor ? s(r.vendor) + (r.total ? ' · ' + money(r.total) : '') : '';
    var w = k ? (WORD[k] || k) + (x.out && x.out.why ? ' — ' + s(x.out.why) : '') : (s(x.note) || 'working…');
    return '<div class="gam-f k-' + esc(k || 'wip') + '"><b>' + esc(x.name) + '</b>' + (what ? ' · ' + esc(what) : '') + '<div class="gas-sub">' + esc(w) + '</div></div>';
  }).join('');
  return '<div class="gas-card gam-card" data-gam-top><div class="gas-h"><h2>📥 ' + esc(head) + '</h2>' + (!busyNow() ? '<button type="button" class="gas-a" data-gam-do="hide">Done</button>' : '') + '</div>' +
    (L.length ? '<div class="gam-bar"><i style="width:' + pct + '%"></i></div>' : '') +
    (parts.length ? '<div class="gas-msg good" data-gam-sum>' + esc(parts.join(' · ')) + '</div>' : '') +
    (M.msg ? '<div class="gas-msg' + (M.bad ? ' bad' : ' good') + '" data-gam-msg>' + esc(M.msg) + '</div>' : '') +
    (L.length ? '<details class="gas-msg" data-gam-each' + (M.each ? ' open' : '') + '><summary>Each file (' + L.length + ')</summary>' + rows + '</details>' : '') + zone + '</div>';
}

/* ── Needs a match: patch MONEY's 📥 Needs a job, inline ── */
/* read at most every 2 s (the screen asks often; a place / set-aside reads it again at once) */
var LC = { at: 0, v: [] };
function list(fresh){ if (!fresh && LC.at && Date.now() - LC.at < 2000) return LC.v; var v = []; try { v = W._gcMoney && W._gcMoney.needs ? arr(W._gcMoney.needs()) : []; } catch (e) { v = []; } LC.at = Date.now(); LC.v = v; return v; }
function key(it){ return s(it.k) + ':' + s(it.id); }
/*GCINVFIX*/ /* GrayCo's own invoice to a customer (vendor GrayCo, sent by a GrayCo person): never labelled or filed as a sub invoice / bill */
function isOwn(it){ try { return !!(it && (it.own || (it.rec && W._gcOwnPaper && W._gcOwnPaper(it.rec)))); } catch (e) { return false; } }
function ownView(it){
  if (!isOwn(it) || it.what === 'GrayCo invoice to a customer') return it;
  var r = (it.rec && it.rec.si && it.rec.si.read) || {};
  return Object.assign({}, it, { what: 'GrayCo invoice to a customer', who: s(r.customer || r.jobAddress) || 'sent by ' + (s(it.rec.si.fromName || it.rec.fromName) || s(it.rec.si.fromEmail || it.rec.from)), own: true,
    why: 'GrayCo\'s own invoice to a customer (a GrayCo person sent it) — pick its job; it is filed as a client invoice' });
}
function sugOf(it){
  var out = [], seen = {}, add = function(pid, why, conf){ pid = s(pid); var p = proj(pid); if (!p || seen[pid] || !openJob(p) && !it.rec) return; seen[pid] = 1; out.push({ pid: pid, name: s(p.name), why: s(why), conf: num(conf) }); };
  var si = it.rec && it.rec.si;
  try { var pr = si && W._gcMoney.poRule ? W._gcMoney.poRule(si) : ''; if (pr) add(pr, 'PO ' + s(si.read && si.read.po), 95); } catch (e) {}
  if (si && si.job && si.job.pid) add(si.job.pid, si.job.why, si.job.conf);
  if (it.sg && it.sg.pid) add(it.sg.pid, it.sg.why, it.sg.conf);
  arr(it.top).forEach(function(j){ if (num(j.conf) >= 30) add(j.pid, j.why, j.conf); });
  return out.slice(0, 3);
}
var OPT = { sig: '', html: '' };
function jobOpts(){
  var P = projects().filter(openJob), sig = P.length + '|' + (P[0] && P[0].id) + '|' + (P[P.length - 1] && P[P.length - 1].id);
  if (sig !== OPT.sig) { OPT.sig = sig; OPT.html = P.slice().sort(function(a, b){ return s(a.name).localeCompare(s(b.name)); }).map(function(p){ return '<option value="' + esc(p.id) + '">' + esc((poOf(p) ? 'PO ' + poOf(p) + ' · ' : '') + s(p.name) + (s(p.address) ? ' · ' + s(p.address).split(',')[0] : '')) + '</option>'; }).join(''); }
  return OPT.html;
}
var MAXROWS = 80;
function rows(){
  var L = list(); if (!L.length) return '';
  var html = L.slice(0, MAXROWS).map(function(it){
    var k = key(it); it = ownView(it);   /*GCINVFIX*/
    var sg = sugOf(it), f = it.rec && arr(it.rec.files)[0], sub = it.k === 'subinv' || it.k === 'client' || !!it.own;   /* a job is needed (no Overhead) */
    var title = s(it.what) + ': ' + s(it.who) + (it.amt ? ' · ' + money(it.amt) : '') + (s(it.at) ? ' · ' + s(it.at).slice(0, 10) : '') + (it.rec && it.rec.via === 'bulk drop' ? ' · dropped in' : it.rec ? ' · e-mailed' : '');
    var why = sg[0] ? s(it.why).replace(/\s+—\s+suggested: .*$/, '') : s(it.why);   /* the suggestion has its own line */
    var h = '<div class="gas-it gam-it" data-gam="' + esc(k) + '"><div class="t"><b>' + esc(title) + '</b><div class="gas-sub">' + esc(why) + (f && f.name ? ' <span class="gas-tag">' + esc(f.name) + '</span>' : '') + '</div>' +
      (sg[0] ? '<div class="gas-sub">Suggested: <b>' + esc(sg[0].name) + '</b>' + (sg[0].why ? ' — ' + esc(sg[0].why) : '') + '</div>' : '') + (M.notes[k] ? '<div class="gas-msg bad" style="padding:4px 0">' + esc(M.notes[k]) + '</div>' : '') + '</div>';
    if (M.busy[k]) return h + '<span class="gas-sub">Saving…</span></div>';
    h += sg.map(function(j, i){ return '<button type="button" class="gas-a' + (i === 0 ? ' go' : '') + '" data-gam-do="put" data-pid="' + esc(j.pid) + '">' + (i === 0 ? '✓ Put on ' : '') + esc(j.name) + '</button>'; }).join('');
    h += '<label class="gas-sub" style="margin:0">' + (sg.length ? 'Another job: ' : 'Pick the job: ') + '<select class="gas-pick" data-gam-pick="1"><option value="~' + esc(k) + '">Pick a job…</option>' + (sub ? '' : '<option value="__oh">Overhead — no job</option>') + jobOpts() + '</select></label>';
    if (f && f.ref) h += '<button type="button" class="gas-a" data-gam-do="file">📄 File</button>';
    if (it.k !== 'card') h += '<button type="button" class="gas-a" data-gam-do="skip" title="Set it aside — it is kept, not deleted">Not ours</button>';
    return h + '</div>';
  }).join('');
  if (L.length > MAXROWS) html += '<div class="gas-msg">' + (L.length - MAXROWS) + ' more — they show here as these are placed.</div>';
  return html;
}
function n(){ return list().length; }
function sig(){ var L = list(); return L.length + ':' + L.slice(0, 5).map(key).join(',') + '|' + JSON.stringify(myItems().map(function(x){ return [x.st, x.out && x.out.k]; })) + '|' + M.sorting + '|' + M.qbLeft + '|' + M.msg; }
function find(k){ return list(true).filter(function(it){ return key(it) === k; })[0] || null; }
/* one tap: put it on that job (a receipt / supplier bill → a pending Expense; a sub invoice → ▥ Invoices + ✅ Approvals; a card charge → its job) */
function put(k, pid){
  var it = find(k); if (!it) return { ok: false, error: 'That one is not waiting any more.' };
  var oh = pid === '__oh'; if (!oh && !proj(pid)) return { ok: false, error: 'Pick the job.' };
  if (M.busy[k]) return { ok: false, error: 'Already saving.' };
  var r = '', name = oh ? 'Overhead' : s(proj(pid).name), own = isOwn(it);   /*GCINVFIX*/
  if (own) it = ownView(it);
  try {
    if (own) { if (oh) return { ok: false, error: 'A GrayCo invoice to a customer needs its job.' }; r = W._gcMoney && W._gcMoney.place ? W._gcMoney.place(Object.assign({}, it, { k: 'client' }), pid, false) : ''; }   /*GCINVFIX: a client invoice, never a sub invoice */
    else if (it.k === 'subinv') { if (oh) return { ok: false, error: 'A sub invoice needs its job.' }; r = W._gcSubInv && W._gcSubInv.place && W._gcSubInv.place(it.id, { pid: pid }) ? 'ok' : ''; }
    else if (W._gcMoney && W._gcMoney.place) r = W._gcMoney.place(it, oh ? '' : pid, oh);
  } catch (e) { r = ''; }
  if (r === 'ok') {
    try { var po = it.rec && it.rec.si && it.rec.si.read && s(it.rec.si.read.po); if (po && !oh && W._gcMoney.learnPO) W._gcMoney.learnPO(po, pid); } catch (e) {}
    delete M.notes[k];
    say('✓ ' + s(it.what) + (own ? ' (' + s(it.who) + ')' : ' from ' + s(it.who)) /*GCINVFIX*/ + (it.amt ? ' (' + money(it.amt) + ')' : '') + ' put on ' + name + (own || it.k === 'client' ? ' — a client invoice on the job (▥ Invoices).' /*GCINVFIX*/ : it.k === 'subinv' ? ' — waiting in ✅ Approvals.' : it.k === 'card' ? '.' : ' — a pending expense on the job.'), false);
    return { ok: true };
  }
  return { ok: false, error: r === 'open' ? 'Opened it — finish there.' : 'The CRM is still loading — try again in a moment.' };
}
function skip(k){
  var it = find(k); if (!it) return;
  try {
    if (it.k === 'subinv' && W._gcSubInv && W._gcSubInv.dismiss) W._gcSubInv.dismiss(it.id, 'not ours (Needs a match)');
    else if (W._gcMoneyDone) { W._gcMoneyDone(it.id, { done: true, skip: true, why: 'not ours', at: new Date().toISOString(), by: myName() }); }
    try { var st = W._gcMoney.state && W._gcMoney.state(); if (st && st.done) st.done[it.id] = { done: true, skip: true }; } catch (e) {}
  } catch (e) {}
  say('Set aside (kept, not deleted): ' + s(it.what) + ' from ' + s(it.who) + '.', false);
}
function say(t, bad){ M.msg = s(t); M.bad = !!bad; LC.at = 0; redraw(true); }
/* the panel is drawn by patch ACCTSIMPLE (draw); never while a pick list is open or a job list has the focus */
function interacting(){ var a = D.activeElement; return !!(D.getElementById('_gcOnePicker') || (a && a.closest && a.closest('#gas-panel') && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName))); }
function redraw(force){ if (!force && interacting()) return; var A = AS(); if (A && A.draw) { M.lastSig = sig(); try { A.draw(); } catch (e) {} } }
function tick(){ if (!onAcct()) return; var g = sig(); if (g !== M.lastSig && !interacting()) redraw(); }

/* ── events ── */
D.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('[data-gam-do]') : null; if (!t) return;
  var d = t.getAttribute('data-gam-do');
  if (d === 'pick') { e.preventDefault(); var fi = D.getElementById('gas-file'); if (fi) fi.click(); return; }
  if (d === 'hide') { M.cur = []; M.msg = ''; redraw(true); return; }
  var row = t.closest('[data-gam]'); if (!row) return; var k = row.getAttribute('data-gam');
  if (d === 'put') { e.preventDefault(); var r = put(k, t.getAttribute('data-pid')); if (!r.ok) { M.notes[k] = r.error; redraw(true); } return; }
  if (d === 'skip') { skip(k); return; }
  if (d === 'file') { var it = find(k), f = it && it.rec && arr(it.rec.files)[0]; try { if (f && W._gcOpenRef) W._gcOpenRef(f.ref, f.name); } catch (x) {} }
}, true);
D.addEventListener('toggle', function(e){ var t = e.target; if (t && t.getAttribute && t.getAttribute('data-gam-each') != null) M.each = !!t.open; }, true);   /* "Each file" stays open while the files run */
D.addEventListener('keydown', function(e){ var t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute && t.getAttribute('data-gam-do') === 'pick') { e.preventDefault(); t.click(); } }, true);
D.addEventListener('change', function(e){
  var t = e.target; if (!t || !t.getAttribute || !t.getAttribute('data-gam-pick')) return;
  var v = s(t.value); if (!v || v.charAt(0) === '~') return;   /* the row's own "Pick a job…" (each list is its own: a pick never lands on another row) */
  var row = t.closest('[data-gam]'); if (!row) return; var k = row.getAttribute('data-gam');
  var r = put(k, v); if (!r.ok) { M.notes[k] = r.error; t.value = '~' + k; redraw(true); }
}, true);
/* a drop anywhere on Accounting (not inside another window): the files are taken here — the browser never opens them */
function dropSpot(e){ return onAcct() && moneyPerson() && !(e.target && e.target.closest && e.target.closest('.gc-bd-ov,.gc-money-ov,.gc-mm-ov,[role="dialog"]')) && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
['dragenter', 'dragover'].forEach(function(nm){ D.addEventListener(nm, function(e){ if (!dropSpot(e)) return; e.preventDefault(); try { e.dataTransfer.dropEffect = 'copy'; } catch (x) {} var pn = D.getElementById('gas-panel'); if (pn) pn.classList.add('gam-over'); }, true); });
D.addEventListener('dragleave', function(e){ if (e.target === D.documentElement || !e.relatedTarget) { var pn = D.getElementById('gas-panel'); if (pn) pn.classList.remove('gam-over'); } }, true);
D.addEventListener('drop', function(e){
  if (!dropSpot(e)) return; e.preventDefault(); e.stopPropagation();
  var pn = D.getElementById('gas-panel'); if (pn) pn.classList.remove('gam-over');
  var f = e.dataTransfer.files; if (f && f.length) { var A = AS(); if (A && A.open) try { A.open('needs'); } catch (x) {} many(f); }
}, true);

var css = D.createElement('style'); css.id = 'gam-css';
css.textContent = '.gam-zone{border:2px dashed #94a3b8;border-radius:10px;background:#f8fafc;padding:14px 12px;margin:10px 12px;font-size:13.5px;color:#334155;cursor:pointer;text-align:center;line-height:1.45}' +
  '.gam-zone:hover,#gas-panel.gam-over .gam-zone{background:#ecfdf5;border-color:#15803d}#gas-panel.gam-over{outline:3px dashed #15803d;outline-offset:2px}' +
  '.gam-bar{height:8px;background:#e2e8f0;border-radius:99px;overflow:hidden;margin:8px 12px}.gam-bar i{display:block;height:100%;background:#15803d;transition:width .3s}' +
  '.gam-f{padding:6px 0;border-top:1px solid #f1f5f9;font-size:12.5px}.gam-f.k-needs .gas-sub{color:#92400e}.gam-f.k-error .gas-sub{color:#b91c1c}.gam-card summary{cursor:pointer;font-weight:700}';
(D.head || D.documentElement).appendChild(css);
W._gcAcctMatch = { many: many, drop: drop, rows: rows, n: n, sig: sig, put: put, skip: skip, pull: pull, tick: tick, top: top, isPic: isPic, list: list, state: function(){ return M; } };
try { console.log('[GC] Accounting: many receipts at once → kept, read, on their jobs; the rest in Needs a match, one tap (patch ACCTMATCH)'); } catch (e) {}
})(window, typeof document !== 'undefined' ? document : null);
