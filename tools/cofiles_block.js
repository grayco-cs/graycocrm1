/* patch COFILES (owner 12/11, on 📄 Post job files: "be able to add company files here too, this is a resume, some are contracts some are
   other documents" — the reader had filed Gabriela_Tostado_Resume.pdf to a job as a Permit; the owner undid it).
   • 🏢 Company files (not a job): a chip next to 🔎 Auto / the job chips (admins + the office — the ones who may file company papers).
     Files dropped / picked / scanned with it go to the CRM's 📁 Company documents library (gc-portal docs-add — the same store as the W-9,
     COI and licenses) under a category: Résumé / hiring · Company contract · Insurance / COI · Tax / W-9 · License / certification ·
     Policy / handbook · Other. The category is guessed from the name / the paper's words (the shared reader, _lib/cofiles.js inlined
     below) and can be set before (the pulldown under the chip) and changed after (the pulldown on the done card).
   • 🔎 Auto: the server reader (doc-post.js coRoute) recognises GrayCo's own papers — résumés / CVs / applications always, company-wide
     contracts, GrayCo's insurance / W-9 / licenses, handbooks — sure → filed in Company files by itself; not sure → the one question
     ("🏢 Company files · <category>" / "No — it is for a job"). A résumé is never matched to a job.
   • Who sees it: a résumé / hiring paper is 'hiring' — Admin / Owner and the Office Manager only (the server lists / opens it for no one
     else; never on any portal, never shared with GCs / subs / customers); a company contract, insurance, tax and Other: admins + the office.
   • ↩ Undo for 3 minutes (archived in the library — docs-remove keeps the record; nothing is ever deleted), the POSTED TODAY line
     ("→ Company files · Résumé / hiring"). No texts / e-mails, no alert / confirm / prompt, no timers that call the cloud.
   API: window._gcCoFiles = { guess, cats, on(), set(on, cat), file(list), state() } */
(function(W){
'use strict';
if (W.__GC_PATCH_COFILES__) return; W.__GC_PATCH_COFILES__ = true;
var D = document, UNDO_MS = 180000, FN = '/.netlify/functions/gc-portal';
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
/*__COFILES_GUESS__*/
var CF = W._gcCoFilesGuess;
var CO = { on: false, cat: '', log: [] };
var FOLDER = { hr: '👥 HR', legal: '⚖️ Legal & contracts', insurance: '🛡 Insurance', tax: '🧾 Tax', licenses: '🪪 Licenses', safety: '🦺 Safety', company: 'Company info' };
function s(v){ return v == null ? '' : String(v).trim(); }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function later(f, ms){ return ST.call(W, f, ms || 0); }
function lib(){ return W._gcCompanyLib || null; }
function canFile(){ try { var L = lib(); return !!(L && L.canFile && L.canFile()); } catch (e) { return false; } }
function PD(){ return W._gcPostDoc || {}; }
function cat(k){ return CF.cat(k) || CF.cat('other'); }
function note(m){ CO.log.push({ at: new Date().toISOString(), m: m }); if (CO.log.length > 40) CO.log.shift(); }

/* ── the library's server (the same calls 📁 Company documents makes) ── */
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function api(body){
  return token().then(function(t){ return W.fetch(FN, { method: 'POST', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); })
    .then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) { j = { error: 'The server answered ' + r.status + '.' }; } if (!r.ok || !j.ok) throw new Error(j.error || ('The server answered ' + r.status + '.')); return j; }); });
}
function storeFile(file, name){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file storage is not ready — reload the page.'));
  return Promise.resolve(W._gcStoreFile(file, { kind: 'doc', pid: '', name: name || file.name })).then(function(m){
    if (!m || !m.ref) throw new Error('The file could not be stored.');
    var up = typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : Promise.resolve();
    return up.then(function(){ return { ref: m.ref, type: m.type || file.type || '', size: m.size || file.size || 0 }; });
  });
}
/* the paper's words (doc-post 'text' — nothing is written) when the name says nothing */
function words(it){
  return W.fetch('/.netlify/functions/doc-post', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'text', items: [{ ref: it.ref, name: it.name, mime: it.type }] }) })
    .then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return {}; })
    .then(function(j){ var x = j && j.items && j.items[0]; return x && x.ok ? s(x.text) : ''; });
}

/* ── POSTED TODAY (the sheet's own list, this device) ── */
function todayKey(){ return 'gc_postjobfiles_' + new Date().toISOString().slice(0, 10); }
function today(name, where){
  try { var l = JSON.parse(localStorage.getItem(todayKey()) || '[]'); l.unshift({ at: new Date().toISOString(), name: name, where: where }); localStorage.setItem(todayKey(), JSON.stringify(l.slice(0, 40))); } catch (e) {}
  var host = D.querySelector('#gcpd-sheet [data-gcpd-today]'); if (!host) return;
  var l2 = []; try { l2 = JSON.parse(localStorage.getItem(todayKey()) || '[]'); } catch (e) { l2 = []; }
  host.innerHTML = l2.length ? '<div style="font-weight:800;font-size:12px;color:#8A5A00;margin:12px 0 4px">POSTED TODAY</div>' + l2.slice(0, 12).map(function(x){ return '<div class="gcpd-mut" data-gcpd-todayrow>' + esc(s(x.at).slice(11, 16)) + ' · ' + esc(x.name) + ' → ' + esc(x.where) + '</div>'; }).join('') : '';
}

/* ── styles (no navy) ── */
function css(){
  if (D.getElementById('gccf-css')) return;
  var st = D.createElement('style'); st.id = 'gccf-css';
  st.textContent = '.gccf-chip{min-height:40px;max-width:100%;border:1px solid #C9C2B2;border-radius:999px;background:#fff;color:#14202E;font:600 13px Inter,-apple-system,sans-serif;padding:0 12px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.gccf-chip.on{background:#FFF8E6;border-color:#D4A017;color:#5A3B00;box-shadow:inset 0 0 0 1px #D4A017}' +
    '.gccf-bar{border:1px solid #E8D9A8;background:#FFFCF2;border-radius:10px;padding:8px 10px;margin:6px 0 4px;font-size:12.5px;color:#4A3B12}' +
    '.gccf-bar label{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-weight:700}.gccf-bar select,.gccf-card select{min-height:40px;border:1px solid #C9C2B2;border-radius:8px;padding:0 8px;font-size:15px;font-family:inherit;max-width:100%;box-sizing:border-box;background:#fff}' +
    '.gccf-priv{color:#7A4A00;font-size:12px;margin-top:4px}.gccf-card .gcpd-row{align-items:center}' +
    '.gccf-pick{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}';
  D.head.appendChild(st);
}
function catOptions(sel, withGuess){
  return (withGuess ? '<option value=""' + (!sel ? ' selected' : '') + '>🔎 Guess from each file</option>' : '') +
    CF.CATS.map(function(c){ return '<option value="' + c.key + '"' + (sel === c.key ? ' selected' : '') + '>' + esc(c.label) + '</option>'; }).join('');
}
function privacy(c){
  return c.access === 'hiring' ? '🔒 Private — only Admin / Owner and the Office Manager see it. Never on a portal, never sent.'
    : c.access === 'office' ? '🔒 Admins + the office only. Never on a portal.' : 'Everyone on the staff can open it in 📁 Company documents. Never on a portal.';
}

/* ── one file → 📁 Company documents ── */
function newCard(name){
  var host = D.querySelector('#gcpd-sheet [data-gcpd-cards]') || D.body;
  var c = D.createElement('div'); c.className = 'gcpd-card gccf-card'; c.setAttribute('data-gcpd-card', ''); c.setAttribute('data-cofiles-card', '');
  c.innerHTML = '<b>' + esc(name) + '</b><div class="gcpd-mut" data-st>Saving…</div>'; host.appendChild(c); return c;
}
function stt(card, t){ var e = card.querySelector('[data-st]'); if (e) e.textContent = t; }
function fileCompany(card, it, key, why){
  var c = cat(key);
  css(); card.classList.add('gccf-card');
  if (!canFile()) return refuse(card, it, c);
  card.className = 'gcpd-card gccf-card'; card.innerHTML = '<b>' + esc(it.name) + '</b><div class="gcpd-mut" data-st>Filing in 🏢 Company files…</div>';
  var getRef = it.ref ? Promise.resolve({ ref: it.ref, type: it.type, size: it.size }) : storeFile(it.file, it.name);
  return getRef.then(function(m){
    it.ref = m.ref; it.type = m.type || it.type || ''; it.size = m.size || it.size || 0;
    return api({ action: 'docs-add', kind: c.kind, folder: c.folder, title: s(it.name).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').slice(0, 120) || c.label,
      ref: it.ref, name: it.name, type: it.type, access: c.access, shareGc: false, sendToGcs: false, from: 'post-files', cocat: c.key });
  }).then(function(j){
    var doc = j.doc || {}; note({ filed: it.name, cat: c.key, id: doc.id });
    try { if (lib() && lib().refresh) lib().refresh(); } catch (e) {}
    done(card, it, c, doc, why);
    return { id: doc.id, cat: c.key };
  }).catch(function(e){ card.className = 'gcpd-card err gccf-card'; card.innerHTML = '<b>' + esc(it.name) + '</b><div class="gcpd-mut" data-st>Could not file it in Company files (' + esc(e && e.message || e) + ').</div>'; note({ err: it.name }); });
}
function refuse(card, it, c){
  card.className = 'gcpd-card q gccf-card';
  card.innerHTML = '<b>' + esc(it.name) + '</b><div style="margin:6px 0;font-weight:700" data-cofiles-refused>🏢 This looks like a company paper (' + esc(c.label) + ') — it was NOT put on a job.</div>' +
    '<div class="gcpd-mut">Company files are filed by an admin or the office — hand it to them (or the Office Manager) to file.</div>';
  today(it.name, 'not filed — company paper (' + c.label + ') for the office');
  note({ refused: it.name, cat: c.key });
  return Promise.resolve(null);
}
function done(card, it, c, doc, why){
  var line = function(cc){ return '✅ Company files · ' + cc.label + ' → 📁 Company documents › ' + (FOLDER[cc.folder] || cc.folder); };
  card.className = 'gcpd-card ok gccf-card'; card.setAttribute('data-cofiles-done', s(doc.id));
  card.innerHTML = '<div data-gcpd-line data-cofiles-line>' + esc(line(c)) + '</div>' +
    '<div class="gccf-priv" data-cofiles-priv>' + esc(privacy(c)) + '</div>' +
    '<div class="gcpd-mut">' + esc(it.name) + (why ? ' · ' + esc(why) : '') + '</div>' +
    '<div class="gcpd-row"><label class="gcpd-mut" style="display:flex;align-items:center;gap:6px">Category <select data-cofiles-cat>' + catOptions(c.key, false) + '</select></label>' +
    '<button type="button" class="gcpd-btn" data-cofiles-undo>↩ Undo (3 min)</button><button type="button" class="gcpd-btn" data-cofiles-open>📁 Open</button></div>';
  today(it.name, 'Company files · ' + c.label);
  var cur = c, ub = card.querySelector('[data-cofiles-undo]'), gone = false;
  later(function(){ gone = true; if (ub && ub.parentNode) ub.remove(); }, UNDO_MS);   /* the 3 minutes: only hides the button (no cloud call) */
  card.querySelector('[data-cofiles-open]').onclick = function(){ try { var sh = D.getElementById('gcpd-sheet'); if (sh) sh.remove(); W._gcOpenCompanyDocuments(cur.folder); } catch (e) {} };
  var sel = card.querySelector('[data-cofiles-cat]');
  sel.onchange = function(){
    var nc = cat(sel.value); if (nc.key === cur.key) return; sel.disabled = true;
    api({ action: 'docs-flags', id: doc.id, cat: nc.key }).then(function(){
      cur = nc; sel.disabled = false; note({ moved: it.name, cat: nc.key });
      var l = card.querySelector('[data-cofiles-line]'); if (l) l.textContent = line(nc);
      var p = card.querySelector('[data-cofiles-priv]'); if (p) p.textContent = privacy(nc);
      today(it.name, 'Company files · ' + nc.label);
      try { if (lib() && lib().refresh) lib().refresh(); } catch (e) {}
    }, function(e){ sel.disabled = false; sel.value = cur.key; var p = card.querySelector('[data-cofiles-priv]'); if (p) p.textContent = 'Could not change it (' + (e && e.message || e) + ').'; });
  };
  ub.onclick = function(){
    if (gone) return; ub.disabled = true;
    api({ action: 'docs-remove', id: doc.id }).then(function(){
      card.className = 'gcpd-card gccf-card';
      card.innerHTML = '<div data-gcpd-undone data-cofiles-undone>↩ Undone — ' + esc(it.name) + ' is archived in Company documents (kept, never deleted). Nothing was sent.</div>';
      today(it.name, 'undone'); note({ undone: it.name });
      try { if (lib() && lib().refresh) lib().refresh(); } catch (e) {}
    }, function(e){ ub.disabled = false; var p = card.querySelector('[data-cofiles-priv]'); if (p) p.textContent = 'Could not undo (' + (e && e.message || e) + ') — try again.'; });
  };
}
/* no category known: ask which (before filing) */
function askCat(card, it){
  card.className = 'gcpd-card q gccf-card';
  card.innerHTML = '<b>' + esc(it.name) + '</b><div style="margin:6px 0;font-weight:700" data-cofiles-ask>Which kind of company file is this?</div><div class="gccf-pick">' +
    CF.CATS.map(function(c){ return '<button type="button" class="gcpd-btn" data-cofiles-a="' + c.key + '">' + esc(c.label) + '</button>'; }).join('') + '</div>';
  return new Promise(function(res){
    Array.prototype.forEach.call(card.querySelectorAll('[data-cofiles-a]'), function(b){ b.onclick = function(){ res(fileCompany(card, it, b.getAttribute('data-cofiles-a'), 'you picked it')); }; });
  });
}
function oneCompany(it){
  var card = newCard(it.name);
  if (!canFile()) return refuse(card, it, cat(CO.cat || 'other'));
  if (CO.cat) return fileCompany(card, it, CO.cat, 'you picked the category');
  var g = CF.guess(it.name, '');
  if (g) return fileCompany(card, it, g.cat, g.why);
  stt(card, 'Reading…');
  return storeFile(it.file, it.name).then(function(m){
    it.ref = m.ref; it.type = m.type; it.size = m.size;
    return words(it).then(function(t){ var g2 = t ? CF.guess(it.name, t) : null; return g2 ? fileCompany(card, it, g2.cat, g2.why) : askCat(card, it); });
  }).catch(function(e){ card.className = 'gcpd-card err gccf-card'; stt(card, 'Could not save it (' + (e && e.message || e) + ').'); });
}
/* 📷 Scan a paper in company mode: the pages become ONE PDF (jsPDF, when the page has it); otherwise each photo is its own file */
function scanPdf(list){
  var J = W.jspdf && W.jspdf.jsPDF; if (!J || !list.length) return Promise.resolve(null);
  var rd = function(f){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = rej; r.readAsDataURL(f); }); };
  var sz = function(u){ return new Promise(function(res){ var i = new Image(); i.onload = function(){ res({ w: i.naturalWidth || 1, h: i.naturalHeight || 1 }); }; i.onerror = function(){ res({ w: 850, h: 1100 }); }; i.src = u; }); };
  var pdf = new J({ unit: 'pt', format: 'letter' });
  return list.reduce(function(p, f, i){ return p.then(function(){ return rd(f).then(function(u){ return sz(u).then(function(z){ var r = Math.min(612 / z.w, 792 / z.h); if (i) pdf.addPage(); pdf.addImage(u, /png/i.test(f.type) ? 'PNG' : 'JPEG', (612 - z.w * r) / 2, (792 - z.h * r) / 2, z.w * r, z.h * r); }); }); }); }, Promise.resolve())
    .then(function(){ var name = 'Scan ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + '.pdf', b = pdf.output('blob'), f; try { f = new File([b], name, { type: 'application/pdf' }); } catch (e) { f = b; f.name = name; } return f; }, function(){ return null; });
}
function companyFiles(list, scan){
  list = (list || []).filter(function(f){ return f && f.size !== 0; }); if (!list.length) return Promise.resolve([]);
  var go = function(fl){ return Promise.all(fl.map(function(f){ return oneCompany({ file: f, name: f.name || 'paper.pdf', type: f.type || '', size: f.size || 0 }); })); };
  if (scan) return scanPdf(list).then(function(f){ return go(f ? [f] : list); });
  return go(list);
}

/* ── 🔎 Auto: the server's company answer (doc-post coRoute) → filed here, never on a job ── */
function hookDU(){
  var DU = W._gcDocUnify; if (!DU) return false; if (DU.__cofiles) return true;
  var orig = DU.mismatch;
  DU.mismatch = function(card, it, m){
    if (m && m.company && m.certain) {
      if (it && it.quiet) { card.className = 'gcpd-card q'; stt(card, '🏢 Looks like a company paper (' + m.company.label + ') — left where it is; file it from 📁 Company documents.'); return Promise.resolve(null); }
      return fileCompany(card, it, m.company.cat, m.company.why);
    }
    return typeof orig === 'function' ? orig.apply(this, arguments) : null;
  };
  var ch = DU.chooser;
  if (typeof ch === 'function') DU.chooser = function(sh){ var r = ch.apply(this, arguments); try { CO.on = false; CO.cat = ''; decorate(sh); } catch (e) {} return r; };
  DU.__cofiles = true; return true;
}

/* ── the chip next to 🔎 Auto / the job chips, and the category pulldown ── */
var LABEL_ON = '🏢 Company files (not a job)';
function chipHtml(){ return '<button type="button" class="gccf-chip' + (CO.on ? ' on' : '') + '" data-cofiles-chip aria-pressed="' + CO.on + '">🏢 Company files (not a job)</button>'; }
function paintCo(sh, wrap){
  if (!wrap || !wrap.isConnected) return;
  var hd = wrap.querySelector('.gcdu-hd'), chips = wrap.querySelector('.gcdu-chips');
  var b0 = hd && hd.querySelector('[data-gcdu-change]');   /* the phone's job-first chooser has no header button: the chip sits in its chips row only */
  if (hd && b0 && !hd.querySelector('[data-cofiles-chip]')) { var t = D.createElement('span'); t.innerHTML = chipHtml(); hd.insertBefore(t.firstChild, b0); }
  if (chips && !chips.querySelector('[data-cofiles-chip]')) { var t2 = D.createElement('span'); t2.innerHTML = chipHtml(); var a0 = chips.querySelector('[data-gcdu-pick=""]'); chips.insertBefore(t2.firstChild, a0 ? a0.nextSibling : chips.firstChild); }
  Array.prototype.forEach.call(wrap.querySelectorAll('[data-cofiles-chip]'), function(b){ if (b.classList.contains('on') !== CO.on) b.classList.toggle('on', CO.on); b.setAttribute('aria-pressed', String(CO.on)); });
  if (CO.on && chips) Array.prototype.forEach.call(chips.querySelectorAll('.gcdu-chip.on'), function(b){ b.classList.remove('on'); });
  var cur = wrap.querySelector('[data-gcdu-cur]');
  if (cur && CO.on && cur.textContent !== LABEL_ON) cur.textContent = LABEL_ON;
  var bar = sh.body.querySelector('[data-cofiles-bar]');
  if (CO.on && !bar) {
    bar = D.createElement('div'); bar.className = 'gccf-bar'; bar.setAttribute('data-cofiles-bar', '');
    bar.innerHTML = '<label>Category <select data-cofiles-pre>' + catOptions(CO.cat, true) + '</select></label>' +
      '<div class="gcpd-mut" style="margin-top:4px">These go to 📁 Company documents — never to a job, never to a portal. Résumés / hiring papers: Admin / Owner and the Office Manager only.</div>';
    wrap.parentNode.insertBefore(bar, wrap.nextSibling);
    bar.querySelector('[data-cofiles-pre]').onchange = function(e){ CO.cat = s(e.target.value); };
  }
  if (!CO.on && bar) bar.remove();
}
function decorate(sh){
  if (!sh || !sh.body || !canFile()) return;
  css();
  var wrap = sh.body.querySelector('[data-gcdu-chooser]'); if (!wrap) return;
  paintCo(sh, wrap);
  if (wrap.__cofObs) return;
  try { wrap.__cofObs = new MutationObserver(function(){ paintCo(sh, wrap); }); wrap.__cofObs.observe(wrap, { childList: true, subtree: true }); } catch (e) {}
  wrap.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-cofiles-chip]') : null;
    if (b) { e.preventDefault(); e.stopPropagation(); set(!CO.on || !b.closest('.gcdu-hd') ? true : false); return; }
    if (e.target.closest && e.target.closest('[data-gcdu-pick],[data-gcdu-hit]') && CO.on) { CO.on = false; CO.cat = ''; }
  }, true);
  wrap.addEventListener('click', function(){ paintCo(sh, wrap); });   /* after the chooser re-drew itself (its own handlers run first): the chip at once */
}
function set(on, c){
  CO.on = !!on; if (c !== undefined) CO.cat = CF.cat(c) ? c : ''; if (!CO.on) CO.cat = '';
  var sh = D.getElementById('gcpd-sheet'); if (!sh) return CO.on;
  var body = sh.querySelector('.gcpd-bd'), wrap = body && body.querySelector('[data-gcdu-chooser]');
  if (CO.on) { try { if (PD()._ctx) PD()._ctx({ pid: '', picked: false }); } catch (e) {} var cx = body && body.querySelector('[data-gcpd-ctx]'); if (cx) cx.remove(); var pk = wrap && wrap.querySelector('[data-gcdu-pk]'); if (pk && wrap.querySelector('[data-gcdu-change]')) pk.hidden = true; }
  else if (wrap) { var cur = wrap.querySelector('[data-gcdu-cur]'); if (cur && cur.textContent === LABEL_ON) cur.textContent = '🔎 Auto — read each file (each file finds its own job)'; }
  if (body && wrap) { paintCo({ body: body }, wrap); var bar = body.querySelector('[data-cofiles-bar] select'); if (bar) bar.value = CO.cat; }
  return CO.on;
}
/* company mode: the sheet's own 📁 Pick files / 📷 Scan / drop box hand their files here (before the job reader sees them) */
D.addEventListener('change', function(e){
  var t = e.target; if (!CO.on || !t || !t.matches || !t.matches('#gcpd-sheet [data-gcpd-file], #gcpd-sheet [data-gcpd-cam]')) return;
  e.stopImmediatePropagation(); e.stopPropagation();
  var fl = Array.prototype.slice.call(t.files || []); try { t.value = ''; } catch (x) {}
  companyFiles(fl, t.hasAttribute('data-gcpd-cam'));
}, true);
D.addEventListener('drop', function(e){
  if (!CO.on) return; var dz = e.target && e.target.closest ? e.target.closest('#gcpd-sheet [data-gcpd-drop]') : null; if (!dz) return;
  e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation(); dz.classList.remove('on');
  companyFiles(Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []));
}, true);

if (!hookDU()) { try { D.addEventListener('DOMContentLoaded', hookDU); W.addEventListener('load', hookDU); } catch (e) {} }
W._gcCoFiles = { guess: CF.guess, cats: function(){ return CF.CATS.slice(); }, on: function(){ return CO.on; }, set: set, file: companyFiles, hook: hookDU,
  state: function(){ return { on: CO.on, cat: CO.cat, canFile: canFile(), hooked: !!(W._gcDocUnify && W._gcDocUnify.__cofiles), log: CO.log.slice() }; } };
try { console.log('[GC] 🏢 Company files on 📄 Post job files (patch COFILES) — _gcCoFiles.state()'); } catch (e) {}
})(window);
