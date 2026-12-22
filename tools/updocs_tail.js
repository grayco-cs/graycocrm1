/* __GC_PATCH_UPDOCS__ — 🧾 Receipt / 📄 Upload documents on the GrayCo Field 🏠 Home (tools/patch_UPDOCS.py, owner 12/14 on his iPhone:
   "Snap a receipt on this home page should also be upload documents and let me upload any document I need put what job it's for if it's
   a company documents etc and if it's multiple jobs or documents it should read and suggest which job it goes too. If we also just do 1 and
   don't put a project it should suggest what project before sending off. Can still send off without project if can't tell but that will be
   for office to approve where it goes").
   • The Home tile (patch PMFIELD's quick tiles) is ONE wide tile with two halves: 🧾 Receipt (the same W._gcFieldLogExpense as before,
     data-pmf-a="receipt", untouched) · 📄 Upload documents (this patch). Only for a role that may post documents (window._gcPostDoc.canPost —
     the role, never a name); anyone else keeps the plain 🧾 Snap a receipt tile.
   • 📄 Upload documents: 📷 Scan / 📁 Pick files — one or many (photo, PDF, any document). Each file is stored the CRM's way (_gcStoreFile)
     and READ by the CRM's existing reader (doc-post 'read': the paper's words → PO / job address / claim # / customer name → the job, the kind,
     and COFILES' company-paper answer). Before anything is sent each file shows "💡 Suggested: <job> — because <why>" with ✓ Use (one tap), or
     the job pulldown / 🏢 Company document / blank. Several files can go to several jobs ("✓ Use all suggestions").
     A file left blank that HAS a suggestion: the first Send stops once and points at it; Send again = the office decides.
   • Send: a job → that job's documents (projectDocs, the same store as 📄 Post job files; staff only — portalShare off, nothing goes to a
     customer or a sub; marked read so no reader posts it later). 🏢 Company document → 📁 Company documents (gc-portal docs-add, COFILES'
     categories / who sees it; for an admin or the office — anyone else's goes to the office queue). Blank → the office queue: a projectDocs
     record with no job (upReview: the CRM's best guess) and a ✅ Approvals card for the office and the admins (by ROLE): "📄 Where does this
     go?" — they pick the job or 🏢 Company, ✅ Approve (or 🗄 Archive — kept, never deleted).
   No alert / confirm / prompt, no texts / e-mails, no timers that call the cloud (the only calls are the ones a tap makes).
   API: window._gcUpDocs = { open(), tile(), can(), items(), review(id), state() } */
(function(W, D){
'use strict';
if (W.__GC_PATCH_UPDOCS__) return; W.__GC_PATCH_UPDOCS__ = true;
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[GC UPDOCS]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
function rid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function crm(){ return W._crm || {}; }
function jobs(){ return arr(crm().projects).filter(function(p){ return p.id != null && p.deleted !== true && p.archived !== true; }); }
function proj(pid){ return jobs().filter(function(p){ return s(p.id) === s(pid); })[0] || null; }
function me(){ try { var u = W._gcMeUser && W._gcMeUser(); if (u && u.name) return s(u.name); } catch (e) {} try { return s(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function myEmail(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function PD(){ return W._gcPostDoc || null; }
function CF(){ return W._gcCoFilesGuess || null; }
var LOG = [];
function note(o){ LOG.push(Object.assign({ at: nowIso() }, o)); if (LOG.length > 40) LOG.shift(); }

/* ── who ── */
function can(){ try { var p = PD(); return !!(p && p.canPost && p.canPost()); } catch (e) { return false; } }
function coFile(){ try { var L = W._gcCompanyLib; return !!(L && L.canFile && L.canFile()); } catch (e) { return false; } }
/* the office queue's card: the office and the admins (by role; an admin's 👁 View as a PM does not see it) */
function realAdmin(){ try { return !!(W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()); } catch (e) { return false; } }
function rp(){ try { return W._gcRP && W._gcRP.status ? W._gcRP.status() : null; } catch (e) { return null; } }
function canReview(){
  if (!myEmail()) return false;
  var st = rp();
  if (st && st.admin && st.viewAs) return /^(office|admin)/i.test(s(st.viewAs));
  if (realAdmin()) return true;
  if (st && /^(office|admin)/i.test(s(st.role))) return true;
  var e = myEmail(), u = arr(crm().users).filter(function(x){ return low(x.email) === e; })[0];
  return !!(u && /office|admin|owner/i.test(s(u.role) + ' ' + s(u.profile)));
}

/* ── the job's documents: the same store 📄 Post job files writes (projectDocs) ── */
var CAT = { lien: 'Lien Waivers', sub_agreement: 'Sub Docs', change_order: 'Change Orders', work_order: 'Sub Docs', scope: 'Sub Docs', coi: 'Insurance Certs', w9: 'Sub Docs', plans: 'Plans/Drawings', addendum: 'Plans/Drawings', invoice: 'Invoices', pay_app: 'Invoices', permit: 'Permits', warranty: 'Warranty Docs', contract: 'Contracts', proposal: 'Contracts', receipt: 'Receipts', other: 'Other' };
function catOf(m){ try { if (m && W._gcDocClass && W._gcDocClass.cat) return W._gcDocClass.cat(m, CAT) || 'Other'; } catch (e) {} return CAT[m && m.kind] || 'Other'; }
function docsNow(){ var l = crm().projectDocs; if (Array.isArray(l)) return l; return Array.isArray(W._gcProjectDocs) ? W._gcProjectDocs : []; }
function allDocs(){ return Promise.resolve(W.idbGet ? W.idbGet('projectDocs') : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = null; } } var c = docsNow(); return Array.isArray(v) && v.length >= c.length ? v.slice() : c.slice(); }, function(){ return docsNow().slice(); }); }
function writeDocs(next, recs){
  var ids = {}; recs.forEach(function(r){ ids[s(r.id)] = r; });
  try { if (W.idbSet) W.idbSet('projectDocs', next); } catch (e) {}
  try { if (W._setProjectDocs) W._setProjectDocs(function(prev){ if (!Array.isArray(prev)) return next; var seen = {}; var out = prev.map(function(d){ if (d && ids[s(d.id)]) { seen[s(d.id)] = 1; return ids[s(d.id)]; } return d; }); recs.forEach(function(r){ if (!seen[s(r.id)]) out.push(r); }); return out; }); } catch (e) {}
  try { if (W._crm) W._crm.projectDocs = next; } catch (e) {}
  try { if (W._supaUpsert) W._supaUpsert('projectDocs', next); } catch (e) {}
}
function addDocs(recs){ return allDocs().then(function(all){ var have = {}; all.forEach(function(d){ if (d) have[s(d.id)] = 1; }); var add = recs.filter(function(r){ return !have[s(r.id)]; }); if (add.length) writeDocs(all.concat(add), add); return add.length; }); }
function setDoc(id, change){
  return allDocs().then(function(all){ var hit = null; var next = all.map(function(d){ if (d && s(d.id) === s(id)) { hit = Object.assign({}, d); change(hit); hit.updatedAt = nowIso(); hit.savedAt = hit.updatedAt; return hit; } return d; }); if (hit) writeDocs(next, [hit]); return hit; });
}

/* a slow line never holds the page (patch STATEQUIET): after ms go on with what there is */
function within(p, ms, v){ return new Promise(function(ok, no){ later(function(){ ok(v); }, ms); p.then(ok, no); }); }
/* ── the reader (doc-post 'read' — the same reader 📄 Post job files uses; nothing is written) ── */
function post(fn, body, auth){
  var go = function(h){ return W.fetch('/.netlify/functions/' + fn, { method: 'POST', cache: 'no-store', headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}), body: JSON.stringify(body) }); };
  var p = auth ? token().then(function(t){ return go({ Authorization: 'Bearer ' + t }); }) : go();
  return p.then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j = j || {}; if (!r.ok && j.ok == null) j.ok = false; return j; }); }, function(e){ return { ok: false, error: (e && e.message) || 'No connection.' }; });
}
function token(){
  var A = W.__GC_AUTH__;
  if (!A || typeof A.fresh !== 'function') return Promise.reject(new Error('Sign in to the CRM first.'));
  return Promise.resolve(A.fresh()).then(function(x){ if (!x || !x.access_token) throw new Error('Sign in to the CRM first.'); return x.access_token; });
}
function store(f, name){
  if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file storage is not ready — reload the page.'));
  return Promise.resolve(W._gcStoreFile(f, { kind: 'doc', pid: '', name: name })).then(function(m){
    if (!m || !m.ref) throw new Error('The file was not saved.');
    var up = typeof W._gcFilesUploadNow === 'function' ? Promise.resolve(W._gcFilesUploadNow()).catch(function(){}) : Promise.resolve();
    return within(up, 20000).then(function(){ return { ref: m.ref, type: m.type || f.type || '', size: m.size || f.size || 0 }; });
  });
}
/* the file name alone (no connection / nothing on the paper): a PO, the job's street address, the job or customer name in it */
function words(t){ return ' ' + low(t).replace(/\.[a-z0-9]{1,5}$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
function localGuess(name){
  var n = words(name), best = null, tie = false;
  jobs().forEach(function(p){
    var sc = 0, why = [];
    var po = low(p.autoPO || p.po).replace(/[^a-z0-9]/g, '');
    if (po.length >= 3 && /\d/.test(po) && (n.indexOf(' ' + po + ' ') > -1 || n.indexOf(' po ' + po + ' ') > -1 || n.replace(/ po (?=\d)/g, ' po').indexOf(' ' + po + ' ') > -1)) { sc += 10; why.push('PO ' + s(p.autoPO || p.po) + ' in the file name'); }
    var ad = words(p.address || p.jobAddress).trim().split(' ');
    if (ad.length >= 2 && /^\d{2,6}$/.test(ad[0]) && n.indexOf(' ' + ad[0] + ' ' + ad[1] + ' ') > -1) { sc += 8; why.push('the address ' + s(p.address || p.jobAddress) + ' in the file name'); }
    var jn = words(p.name).trim(); if (jn.length > 4 && n.indexOf(' ' + jn + ' ') > -1) { sc += 4; why.push('the job name in the file name'); }
    var cl = words(p.client || p.customer).trim().split(' ').filter(function(w){ return w.length > 3; }).pop();
    if (cl && n.indexOf(' ' + cl + ' ') > -1) { sc += 3; why.push('the customer name in the file name'); }
    if (!sc) return;
    if (!best || sc > best.sc) { best = { pid: s(p.id), sc: sc, why: why.join(' + ') }; tie = false; } else if (sc === best.sc) tie = true;
  });
  return best && !tie && best.sc >= 3 ? best : null;
}
function coCat(name, m){
  var c = m && m.company && m.company.cat; if (c) return c;
  try { var g = CF() && CF().guess(name, ''); if (g) return g.cat; } catch (e) {}
  return 'other';
}
function catInfo(k){ try { return (CF() && (CF().cat(k) || CF().cat('other'))) || { key: 'other', label: 'Other', folder: 'company', kind: 'other', access: 'office' }; } catch (e) { return { key: 'other', label: 'Other', folder: 'company', kind: 'other', access: 'office' }; } }
function catList(){ try { return CF() ? CF().CATS.slice() : [catInfo('other')]; } catch (e) { return [catInfo('other')]; } }
/* the reader's answer → one suggestion { dest: 'j:<pid>' | 'co', why, label } (or none) */
function suggest(it, r){
  var m = r && r.match, sg = null;
  if (m && m.company) { var c = catInfo(m.company.cat); sg = { dest: 'co', cat: c.key, why: s(m.company.why) || 'it reads like a company paper', label: '🏢 Company document · ' + c.label, sure: !!m.certain }; }
  else if (m && m.job && m.job.pid && m.job.certain && proj(m.job.pid)) sg = { dest: 'j:' + s(m.job.pid), why: s(m.job.why), label: s(proj(m.job.pid).name), sure: true };
  else if (m && m.job && arr(m.job.candidates).length) {
    var C = arr(m.job.candidates), c0 = C[0];
    if (proj(c0.pid) && (C.length === 1 || C[1].score < c0.score)) sg = { dest: 'j:' + s(c0.pid), why: 'the ' + (s(c0.why) || 'paper') + ' matches this job', label: s(proj(c0.pid).name), sure: false };
  }
  if (!sg) { var lg = localGuess(it.name); if (lg && proj(lg.pid)) sg = { dest: 'j:' + lg.pid, why: lg.why, label: s(proj(lg.pid).name), sure: false }; }
  if (!sg && !(m && m.job && m.job.pid)) { try { var g = CF() && CF().guess(it.name, ''); if (g) { var c2 = catInfo(g.cat); sg = { dest: 'co', cat: c2.key, why: g.why, label: '🏢 Company document · ' + c2.label, sure: !!g.sure }; } } catch (e) {} }
  return sg;
}
function kindLabel(m){ return m && m.kind && m.kind !== 'other' ? s(m.label) : ''; }

/* ── styles (no navy) ── */
function css(){
  if (D.getElementById('gc-ud-css')) return;
  var st = D.createElement('style'); st.id = 'gc-ud-css';
  st.textContent = [
    '.gc-pmf-q>.gc-ud-split{grid-column:span 2;display:grid;grid-template-columns:1fr 1fr;gap:0;padding:0;overflow:hidden;align-items:stretch;cursor:default}',
    '.gc-pmf-q:has(>.gc-ud-split)>button:last-child:nth-child(odd){grid-column:auto}.gc-pmf-q:has(>.gc-ud-split)>button:last-child:nth-child(even){grid-column:span 2}',
    '.gc-ud-split>button{display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px;min-height:84px;margin:0;border:0;background:#fff;padding:10px 12px;font:800 15px Inter,-apple-system,sans-serif;color:#111827;text-align:left;cursor:pointer}',
    '.gc-ud-split>button+button{border-left:1px solid #e5e7eb;background:#f0fdf4}.gc-ud-split>button .e{font-size:22px}.gc-ud-split>button small{font:600 12.5px Inter,-apple-system,sans-serif;color:#4b5563}',
    '#gc-ud-sheet{position:fixed;inset:0;z-index:100075;background:rgba(17,24,39,.5);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:calc(10px + env(safe-area-inset-top,0px)) 10px 20px}',
    '#gc-ud-sheet .in{background:#fff;color:#111827;width:100%;max-width:640px;border-radius:16px;padding:14px 14px 18px;font:15px/1.45 Inter,-apple-system,Arial,sans-serif;box-sizing:border-box}',
    '#gc-ud-sheet .hd{display:flex;align-items:center;gap:8px;margin:0 0 6px}#gc-ud-sheet .hd b{flex:1;font-size:18px}',
    '#gc-ud-sheet button,#gc-ud-sheet label.bt{min-height:44px;border:1px solid #d1d5db;border-radius:12px;background:#fff;color:#111827;font:700 15px Inter,-apple-system,Arial,sans-serif;padding:0 12px;cursor:pointer;box-sizing:border-box}',
    '#gc-ud-sheet .two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}#gc-ud-sheet label.bt{display:flex;align-items:center;justify-content:center;min-height:64px;text-align:center}',
    '#gc-ud-sheet label.bt.g,#gc-ud-sheet button.g{background:#15803d;border-color:#15803d;color:#fff}#gc-ud-sheet label.bt.a{background:#fffbeb;border-color:#b45309;color:#92400e}',
    '#gc-ud-sheet .mut{color:#4b5563;font-size:13px}#gc-ud-sheet .row{border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0;overflow-wrap:anywhere}',
    '#gc-ud-sheet .row.nudge{border-color:#b45309;box-shadow:0 0 0 2px #fde68a}#gc-ud-sheet .row.ok{border-color:#86efac;background:#f0fdf4}#gc-ud-sheet .row.q{border-color:#fcd34d;background:#fffbeb}#gc-ud-sheet .row.err{border-color:#fca5a5;background:#fef2f2}',
    '#gc-ud-sheet .nm{display:flex;gap:8px;align-items:flex-start}#gc-ud-sheet .nm b{flex:1;min-width:0}#gc-ud-sheet .nm button{min-height:36px;min-width:44px;padding:0 8px}',
    '#gc-ud-sheet .sg{margin:6px 0;padding:8px 10px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;display:flex;gap:8px;align-items:center;flex-wrap:wrap}#gc-ud-sheet .sg span{flex:1;min-width:180px}',
    '#gc-ud-sheet select{width:100%;min-height:44px;border:1px solid #d1d5db;border-radius:10px;padding:0 8px;font:16px Inter,-apple-system,Arial,sans-serif;background:#fff;color:#111827;box-sizing:border-box;margin-top:6px}',
    '#gc-ud-sheet .ft{position:sticky;bottom:0;background:#fff;padding-top:8px;margin-top:8px;border-top:1px solid #e5e7eb}#gc-ud-sheet .ft button.g{width:100%;min-height:52px;font-size:17px}#gc-ud-sheet .ft button:disabled{opacity:.5}',
    '#gc-ud-sheet .msg{margin:6px 0 0;font-weight:700;color:#92400e}#gc-ud-sheet .done{margin:6px 0 0;font-weight:700;color:#166534}'
  ].join('\n');
  (D.head || D.documentElement).appendChild(st);
}

/* ── the Home tile (patch PMFIELD calls it for its 🧾 tile) ── */
function tile(){
  if (!can()) return '';
  css();
  return '<span class="gc-pmf-t gc-ud-split" data-ud-tile>' +   /* a <span>: other patches add their tile at the grid's first </div> */
    '<button type="button" data-pmf-a="receipt"><span class="e">🧾</span><span class="l">Receipt</span><small>Snap a receipt · expense + photo</small></button>' +
    '<button type="button" data-ud-a="open"><span class="e">📄</span><span class="l">Upload documents</span><small>Any file · a job or the company</small></button></span>';
}

/* ── 📄 Upload documents ── */
var S = { rows: [], nudged: false, sending: false };
function jobOptions(sel){
  var n = low(me()), mine = function(p){ return [p.pm, p.apm, p.assistantPm, p.superintendent, p.estimator].some(function(v){ return n && low(v) === n; }); };
  var open = function(p){ return !/complete|closed|cancel|lost|dead/i.test(s(p.status || p.stage)); };
  var L = jobs().slice().sort(function(a, b){ return (mine(b) - mine(a)) || (open(b) - open(a)) || (s(a.name) < s(b.name) ? -1 : 1); }).slice(0, 500);
  return L.map(function(p){ var v = 'j:' + s(p.id); return '<option value="' + esc(v) + '"' + (sel === v ? ' selected' : '') + '>' + esc(s(p.name) + (s(p.autoPO || p.po) ? ' · PO ' + s(p.autoPO || p.po) : '') + (s(p.address) ? ' · ' + s(p.address) : '')) + '</option>'; }).join('');
}
function destSelect(sel){
  return '<select data-ud-dest aria-label="Where it goes"><option value=""' + (!sel ? ' selected' : '') + '>— No job — the office decides</option><option value="co"' + (sel === 'co' ? ' selected' : '') + '>🏢 Company document (not a job)</option>' + jobOptions(sel) + '</select>';
}
function catSelect(sel){ return '<select data-ud-cat aria-label="Company document category">' + catList().map(function(c){ return '<option value="' + esc(c.key) + '"' + (sel === c.key ? ' selected' : '') + '>' + esc('🏢 ' + c.label) + '</option>'; }).join('') + '</select>'; }
function sheetEl(){ return D.getElementById('gc-ud-sheet'); }
function open(){
  if (!can()) { toast('Uploading documents is for the office, the PMs and the admins.'); return null; }
  css();
  var old = sheetEl(); if (old) old.remove();
  S = { rows: [], nudged: false, sending: false };
  var ov = D.createElement('div'); ov.id = 'gc-ud-sheet'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1');
  ov.innerHTML = '<div class="in" role="dialog" aria-label="Upload documents"><div class="hd"><b>📄 Upload documents</b><button type="button" data-ud-x aria-label="Close">✕</button></div>' +
    '<div class="mut">Any file — photos, PDFs, Word, Excel, several at once. The CRM reads each one and suggests the job. Pick the job, 🏢 Company document, or leave it blank and the office decides. Staff only — nothing is sent to a customer or a sub.</div>' +
    '<div class="two"><label class="bt a">📷 Scan / photo<input type="file" accept="image/*" capture="environment" multiple data-ud-cam style="display:none"></label>' +
    '<label class="bt g">📁 Pick files<input type="file" multiple data-ud-file style="display:none"></label></div>' +
    '<div data-ud-all></div><div data-ud-rows></div>' +
    '<div class="ft"><div class="msg" data-ud-msg hidden></div><button type="button" class="g" data-ud-send disabled>Send</button><div class="mut" data-ud-sum style="margin-top:4px"></div></div></div>';
  D.body.appendChild(ov);
  var fi = ov.querySelector('[data-ud-file]'), cam = ov.querySelector('[data-ud-cam]');
  fi.onchange = function(){ var l = Array.prototype.slice.call(fi.files || []); fi.value = ''; add(l); };
  cam.onchange = function(){ var l = Array.prototype.slice.call(cam.files || []); cam.value = ''; add(l); };
  ov.querySelector('[data-ud-x]').onclick = function(){ ov.remove(); };
  ov.addEventListener('click', onSheet);
  ov.addEventListener('change', onSheetChange);
  paint();
  return ov;
}
function add(list){
  list = list.filter(function(f){ return f && f.size !== 0; });
  list.forEach(function(f){
    var it = { id: rid('ud'), file: f, name: f.name || ('file ' + (S.rows.length + 1)), type: f.type || '', size: f.size || 0, st: 'read', dest: '', cat: '', sg: null, m: null, read: null, res: null };
    S.rows.push(it); row(it); readOne(it);
  });
  paint();
}
function readOne(it){
  return store(it.file, it.name).then(function(meta){
    it.ref = meta.ref; it.type = meta.type || it.type; it.size = meta.size || it.size;
    return within(post('doc-post', { action: 'read', items: [{ ref: it.ref, name: it.name, mime: it.type }] }), 20000, null);
  }).then(function(j){
    var r = j && j.ok && j.items && j.items[0];
    if (r && r.ok) { it.m = r.match || null; it.read = r.read || null; }
    it.sg = suggest(it, r && r.ok ? r : null);
    it.st = 'ready'; row(it); paint(); note({ read: it.name, sg: it.sg && it.sg.dest });
  }, function(e){ it.st = 'err'; it.err = (e && e.message) || String(e); row(it); paint(); });
}
function rowEl(it){ var b = sheetEl(); return b ? b.querySelector('[data-ud-row="' + it.id + '"]') : null; }
function row(it){
  var host = sheetEl() && sheetEl().querySelector('[data-ud-rows]'); if (!host) return;
  var el = rowEl(it); if (!el) { el = D.createElement('div'); el.className = 'row'; el.setAttribute('data-ud-row', it.id); host.appendChild(el); }
  var h = '<div class="nm"><b>' + esc(it.name) + '</b>' + (it.st === 'ready' || it.st === 'err' ? '<button type="button" data-ud-rm aria-label="Take it off the list">✕</button>' : '') + '</div>';
  if (it.st === 'read') h += '<div class="mut" data-ud-st>Reading…</div>';
  else if (it.st === 'err') { el.className = 'row err'; h += '<div class="mut" data-ud-st>Could not save it (' + esc(it.err) + ').</div>'; }
  else if (it.st === 'sent') { el.className = 'row ok'; h += '<div class="done" data-ud-done>' + esc(it.res) + '</div>'; }
  else if (it.st === 'sending') h += '<div class="mut" data-ud-st>Sending…</div>';
  else {
    el.className = 'row' + (S.nudged && !it.dest && it.sg ? ' nudge' : '');
    var k = kindLabel(it.m);
    if (k) h += '<div class="mut" data-ud-kind>📄 Looks like: <b>' + esc(k) + '</b></div>';
    if (it.sg && it.dest !== it.sg.dest) h += '<div class="sg" data-ud-sg><span>💡 Suggested: <b>' + esc(it.sg.label) + '</b> — because ' + esc(it.sg.why) + '</span><button type="button" class="g" data-ud-use>✓ Use</button></div>';
    else if (it.sg && it.dest === it.sg.dest) h += '<div class="mut" data-ud-used>✓ Suggested — ' + esc(it.sg.why) + '</div>';
    else h += '<div class="mut" data-ud-nosg>No job found on it — pick one, or leave it blank for the office.</div>';
    h += destSelect(it.dest);
    if (it.dest === 'co') h += catSelect(it.cat || coCat(it.name, it.m)) + '<div class="mut">' + esc(coFile() ? 'Goes to 📁 Company documents — never a job, never a portal.' : 'The office files company documents — it goes to them in ✅ Approvals.') + '</div>';
  }
  el.innerHTML = h;
}
function paint(){
  var ov = sheetEl(); if (!ov) return;
  var R = S.rows.filter(function(r){ return r.st !== 'gone'; }), ready = R.filter(function(r){ return r.st === 'ready'; }), reading = R.some(function(r){ return r.st === 'read'; });
  var btn = ov.querySelector('[data-ud-send]'), sum = ov.querySelector('[data-ud-sum]');
  var nj = ready.filter(function(r){ return /^j:/.test(r.dest); }).length, nc = ready.filter(function(r){ return r.dest === 'co'; }).length, no = ready.length - nj - nc;
  btn.disabled = S.sending || reading || !ready.length;
  btn.textContent = reading ? 'Reading…' : ready.length ? 'Send ' + ready.length + ' file' + (ready.length === 1 ? '' : 's') : R.some(function(r){ return r.st === 'sent'; }) ? '✓ Sent — pick more files to send more' : 'Send';
  sum.textContent = ready.length ? [nj ? nj + ' to job' + (nj === 1 ? '' : 's') : '', nc ? nc + ' company' : '', no ? no + ' for the office to place' : ''].filter(Boolean).join(' · ') : (R.some(function(r){ return r.st === 'sent'; }) ? '' : 'Pick or scan files to start.');
  var open2 = ready.filter(function(r){ return r.sg && r.dest !== r.sg.dest; });
  var all = ov.querySelector('[data-ud-all]');
  all.innerHTML = open2.length > 1 ? '<button type="button" data-ud-useall style="width:100%;margin:4px 0">✓ Use all ' + open2.length + ' suggestions</button>' : '';
}
function byRow(t){ var el = t.closest('[data-ud-row]'); if (!el) return null; var id = el.getAttribute('data-ud-row'); return S.rows.filter(function(r){ return r.id === id; })[0] || null; }
function use(it){ if (!it || !it.sg) return; it.dest = it.sg.dest; if (it.sg.dest === 'co') it.cat = it.sg.cat || coCat(it.name, it.m); row(it); }
function onSheet(e){
  var t = e.target; if (!t || !t.closest) return;
  if (t.closest('[data-ud-use]')) { use(byRow(t)); msg(''); paint(); return; }
  if (t.closest('[data-ud-useall]')) { S.rows.forEach(function(r){ if (r.st === 'ready' && r.sg && r.dest !== r.sg.dest) use(r); }); msg(''); paint(); return; }
  if (t.closest('[data-ud-rm]')) { var it = byRow(t); if (it) { it.st = 'gone'; var el = rowEl(it); if (el) el.remove(); } paint(); return; }
  if (t.closest('[data-ud-send]')) { send(); return; }
}
function onSheetChange(e){
  var t = e.target; if (!t || !t.matches) return;
  var it = byRow(t); if (!it) return;
  if (t.matches('[data-ud-dest]')) { it.dest = s(t.value); if (it.dest === 'co' && !it.cat) it.cat = coCat(it.name, it.m); row(it); paint(); }
  if (t.matches('[data-ud-cat]')) it.cat = s(t.value);
}
function msg(t){ var m = sheetEl() && sheetEl().querySelector('[data-ud-msg]'); if (!m) return; m.textContent = t; m.hidden = !t; }
function send(){
  if (S.sending) return;
  var ready = S.rows.filter(function(r){ return r.st === 'ready'; }); if (!ready.length) return;
  var blankSg = ready.filter(function(r){ return !r.dest && r.sg; });
  if (blankSg.length && !S.nudged) {   /* "if we just do 1 and don't put a project it should suggest what project before sending off" — once */
    S.nudged = true; ready.forEach(row);
    msg('💡 ' + (blankSg.length === 1 ? 'This file has a suggested job' : blankSg.length + ' files have a suggested job') + ' — tap ✓ Use, or tap Send again and the office decides where ' + (blankSg.length === 1 ? 'it goes.' : 'they go.'));
    var el = rowEl(blankSg[0]); try { if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) {}
    return;
  }
  msg(''); S.sending = true; paint();
  var toJob = [], recs = [], at = nowIso(), by = me();
  ready.forEach(function(it){ it.st = 'sending'; row(it); });
  var base = function(it){ return { name: it.name, type: it.type || 'application/octet-stream', size: it.size || 0, ref: it.ref, uploaded: at.slice(0, 10), uploadedAt: at, by: by, source: 'upload-documents', savedAt: at, updatedAt: at,
    portalShare: false, shareSubs: false, docKind: (it.m && it.m.kind) || 'other', docRead: { at: at, by: by, via: 'upload-documents', kind: (it.m && it.m.kind) || 'other' } }; };
  var queueRec = function(it, why){ var g = it.sg || null;
    return Object.assign(base(it), { id: rid('pdoc_'), pid: '', projectId: '', cat: 'Unsorted', upReview: { status: 'waiting', at: at, by: by, why: why || '', kind: kindLabel(it.m), guess: g ? { dest: g.dest, label: g.label, why: g.why, cat: g.cat || '' } : null, asked: it.dest === 'co' ? { dest: 'co', cat: it.cat || coCat(it.name, it.m) } : null } }); };
  var coP = [];
  ready.forEach(function(it){
    if (/^j:/.test(it.dest)) {
      var p = proj(it.dest.slice(2)); if (!p) { recs.push(queueRec(it, 'the picked job is gone')); it.res = '📨 → ✅ Approvals — the office places it'; return; }
      var r = Object.assign(base(it), { id: rid('pdoc_'), pid: s(p.id), projectId: s(p.id), cat: catOf(it.m) });
      recs.push(r); toJob.push(it); it.res = '✅ → ' + s(p.name) + ' · Documents › ' + r.cat + ' (staff only)';
    } else if (it.dest === 'co' && coFile()) {
      var c = catInfo(it.cat || coCat(it.name, it.m));
      coP.push(post('gc-portal', { action: 'docs-add', kind: c.kind, folder: c.folder, title: s(it.name).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').slice(0, 120) || c.label, ref: it.ref, name: it.name, type: it.type, access: c.access, shareGc: false, sendToGcs: false, from: 'upload-documents', cocat: c.key }, true)
        .then(function(j){
          if (!j || !j.ok) throw new Error((j && j.error) || 'not saved');
          it.res = '✅ → 📁 Company documents · ' + c.label; it.coId = j.doc && j.doc.id;
          try { if (W._gcCompanyLib && W._gcCompanyLib.refresh) W._gcCompanyLib.refresh(); } catch (e) {}
        }).catch(function(e){ recs.push(queueRec(it, 'Company documents did not take it (' + ((e && e.message) || e) + ')')); it.res = '📨 → ✅ Approvals — the office files it (Company documents did not take it now)'; }));
    } else {
      recs.push(queueRec(it, it.dest === 'co' ? 'a company document — the office files those' : 'no job picked'));
      it.res = '📨 → ✅ Approvals: "Where does this go?" — the office ' + (it.dest === 'co' ? 'files it in Company documents' : 'picks the job') + (it.sg && it.dest !== 'co' ? ' (best guess: ' + it.sg.label + ')' : '');
    }
  });
  return Promise.all(coP).then(function(){ return recs.length ? addDocs(recs) : 0; }).then(function(){
    ready.forEach(function(it){ it.st = 'sent'; row(it); });
    S.sending = false; paint(); fresh();
    note({ sent: ready.length, jobs: toJob.length, queued: recs.filter(function(r){ return r.upReview; }).length });
    var nq = recs.filter(function(r){ return r.upReview; }).length;
    toast('✅ Sent ' + ready.length + ' file' + (ready.length === 1 ? '' : 's') + (nq ? ' — ' + nq + ' wait' + (nq === 1 ? 's' : '') + ' for the office in ✅ Approvals' : ''));
  }, function(e){ S.sending = false; ready.forEach(function(it){ it.st = 'ready'; row(it); }); paint(); msg('Not sent (' + ((e && e.message) || e) + ') — try again.'); });
}
function toast(t){
  var el = D.getElementById('gc-ud-toast'); if (!el) { el = D.createElement('div'); el.id = 'gc-ud-toast'; el.setAttribute('data-gcnav-ignore', '1'); el.setAttribute('role', 'status'); el.style.cssText = 'position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;background:#111827;color:#fff;padding:10px 14px;border-radius:12px;font:600 14px Inter,Arial,sans-serif;max-width:calc(100vw - 32px);display:none'; D.body.appendChild(el); }
  el.textContent = t; el.style.display = 'block'; clearTimeout(el.__t); el.__t = later(function(){ el.style.display = 'none'; }, 4000);
}

/* ── the office queue: ✅ Approvals "📄 Where does this go?" ── */
function items(){
  if (!canReview()) return [];
  return docsNow().filter(function(d){ return d && d.upReview && d.upReview.status === 'waiting' && !s(d.pid) && d.archived !== true && d.deleted !== true; }).map(function(d){ return d; });
}
function title(d){ return '📄 Where does this go? — ' + s(d.name); }
function sub(d){ var u = d.upReview || {}, g = u.guess; return (g ? 'CRM’s best guess: ' + s(g.label) + ' (' + s(g.why) + ')' : 'The CRM could not tell') + (u.asked && u.asked.dest === 'co' ? ' · marked a company document' : '') + ' · from ' + (s(u.by) || 'staff') + ' ' + s(u.at).slice(0, 10); }
function review(id){
  var d = docsNow().filter(function(x){ return x && s(x.id) === s(id); })[0];
  if (!d || !d.upReview) { toast('That document was already placed.'); return null; }
  css();
  var old = sheetEl(); if (old) old.remove();
  var u = d.upReview, g = u.guess || null, pre = (u.asked && u.asked.dest) || (g && g.dest) || '', preCat = (u.asked && u.asked.cat) || (g && g.cat) || coCat(d.name, null);
  var ov = D.createElement('div'); ov.id = 'gc-ud-sheet'; ov.setAttribute('data-gc-keep', '1'); ov.setAttribute('data-gcnav-ignore', '1'); ov.setAttribute('data-ud-review', s(d.id));
  ov.innerHTML = '<div class="in" role="dialog" aria-label="Where does this go?"><div class="hd"><b>📄 Where does this go?</b><button type="button" data-ud-x aria-label="Close">✕</button></div>' +
    '<div class="row"><div class="nm"><b>' + esc(d.name) + '</b></div><div class="mut">From ' + esc(u.by || 'staff') + ' · ' + esc(s(u.at).slice(0, 16).replace('T', ' ')) + (u.kind ? ' · looks like: ' + esc(u.kind) : '') + '</div>' +
    (d.ref ? '<button type="button" data-ud-view style="margin-top:6px">📄 Open the file</button>' : '') + '</div>' +
    (g ? '<div class="sg" data-ud-guess><span>💡 CRM’s best guess: <b>' + esc(g.label) + '</b> — because ' + esc(g.why) + '</span></div>' : '<div class="mut" data-ud-guess>The CRM could not tell which job — pick it.</div>') +
    '<div class="row" data-ud-pick>' + destSelect(pre).replace('— No job — the office decides', '— Pick where it goes —') + '<div data-ud-catbox>' + (pre === 'co' ? catSelect(preCat) : '') + '</div></div>' +
    '<div class="ft"><div class="msg" data-ud-msg hidden></div><button type="button" class="g" data-ud-approve>✅ Approve — file it there</button>' +
    '<button type="button" data-ud-archive style="width:100%;margin-top:8px">🗄 Archive — not needed (kept, never deleted)</button></div></div>';
  D.body.appendChild(ov);
  var sel = ov.querySelector('[data-ud-dest]'), box = ov.querySelector('[data-ud-catbox]');
  sel.onchange = function(){ box.innerHTML = sel.value === 'co' ? catSelect(preCat) : ''; };
  ov.querySelector('[data-ud-x]').onclick = function(){ ov.remove(); };
  var vb = ov.querySelector('[data-ud-view]');
  if (vb) vb.onclick = function(){ try { Promise.resolve(W._gcFileUrl ? W._gcFileUrl(d.ref) : null).then(function(x){ if (x) W.open(x, '_blank', 'noopener'); }, function(){ toast('The file is not reachable from here yet.'); }); } catch (e) { warn(e); } };
  var m2 = function(t){ var m = ov.querySelector('[data-ud-msg]'); m.textContent = t; m.hidden = !t; };
  var busy = false;
  ov.querySelector('[data-ud-approve]').onclick = function(){
    if (busy) return; var v = s(sel.value); if (!v) { m2('Pick a job or 🏢 Company document first.'); return; }
    busy = true; m2('');
    decide(d, v, box.querySelector('[data-ud-cat]') ? s(box.querySelector('[data-ud-cat]').value) : '').then(function(line){ busy = false; ov.querySelector('.in').innerHTML = '<div class="hd"><b>📄 Where does this go?</b><button type="button" data-ud-x2 aria-label="Close">✕</button></div><div class="row ok"><div class="done" data-ud-decided>' + esc(line) + '</div></div>'; ov.querySelector('[data-ud-x2]').onclick = function(){ ov.remove(); }; },
      function(e){ busy = false; m2('Not saved (' + ((e && e.message) || e) + ') — try again.'); });
  };
  ov.querySelector('[data-ud-archive]').onclick = function(){
    if (busy) return; busy = true;
    setDoc(d.id, function(q){ q.archived = true; q.archivedAt = nowIso(); q.archivedBy = me(); q.upReview = Object.assign({}, q.upReview, { status: 'archived', decidedBy: me(), decidedAt: nowIso() }); }).then(function(){
      busy = false; fresh(); hist(d, 'archived', 'Archived — not needed'); ov.querySelector('.in').innerHTML = '<div class="row ok"><div class="done" data-ud-decided>🗄 Archived — ' + esc(d.name) + ' is kept (never deleted).</div></div>'; later(function(){ ov.remove(); }, 1600); });
  };
  return ov;
}
function decide(d, v, cat){
  var at = nowIso(), by = me();
  if (/^j:/.test(v)) {
    var p = proj(v.slice(2)); if (!p) return Promise.reject(new Error('that job is not there'));
    return setDoc(d.id, function(q){ q.pid = s(p.id); q.projectId = s(p.id); q.cat = CAT[q.docKind] || 'Other'; q.upReview = Object.assign({}, q.upReview, { status: 'done', dest: v, decidedBy: by, decidedAt: at }); })
      .then(function(){ fresh(); hist(d, 'approved', '→ ' + s(p.name)); return '✅ Filed on ' + s(p.name) + ' · Documents (staff only).'; });
  }
  if (v === 'co') {
    if (!coFile()) return Promise.reject(new Error('company documents are filed by an admin or the office'));
    var c = catInfo(cat || coCat(d.name, null));
    return post('gc-portal', { action: 'docs-add', kind: c.kind, folder: c.folder, title: s(d.name).replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').slice(0, 120) || c.label, ref: d.ref, name: d.name, type: d.type, access: c.access, shareGc: false, sendToGcs: false, from: 'upload-documents', cocat: c.key }, true).then(function(j){
      if (!j || !j.ok) throw new Error((j && j.error) || 'not saved');
      try { if (W._gcCompanyLib && W._gcCompanyLib.refresh) W._gcCompanyLib.refresh(); } catch (e) {}
      return setDoc(d.id, function(q){ q.archived = true; q.archivedAt = at; q.movedTo = 'company'; q.companyDocId = s(j.doc && j.doc.id); q.upReview = Object.assign({}, q.upReview, { status: 'done', dest: 'co', cat: c.key, decidedBy: by, decidedAt: at }); });
    }).then(function(){ fresh(); hist(d, 'approved', '→ Company documents · ' + c.label); return '✅ Filed in 📁 Company documents · ' + c.label + '.'; });
  }
  return Promise.reject(new Error('pick where it goes'));
}
function hist(d, decision, why){ try { if (W._gcApprHist) W._gcApprHist.log({ key: 'updocs:' + s(d.id), src: 'updocs', kind: 'Where does this go?', title: title(d), decision: decision, note: why }); } catch (e) {} }

/* ✅ Approvals: the ONE approval set (badge, Home "Needs you", Field ✅ Approvals → Review) + the desk ✅ Approvals tab */
function setAdd(r){
  try {
    if (!r || !r.groups) return r;
    var L = items(); if (!L.length) return r;
    var g = r.groups.other = arr(r.groups.other), have = {}, n = 0; g.forEach(function(x){ have[s(x && x.id)] = 1; });
    L.forEach(function(d){ var id = 'updocs_' + s(d.id); if (have[id]) return; have[id] = 1; n++;
      g.push({ id: id, title: title(d), sub: sub(d), at: s(d.upReview.at), updocs: true, act: { l: '📍 Pick where it goes', f: function(){ review(d.id); } } }); });
    if (n) { r.total = (r.total || 0) + n; r.tip = (s(r.tip) ? s(r.tip) + ' · ' : '') + n + ' document' + (n === 1 ? '' : 's') + ' to place'; }
  } catch (e) { warn(e); }
  return r;
}
function rows(sc){
  if (sc && sc.kind && sc.kind !== 'admin' && sc.kind !== 'office') return [];
  return items().map(function(d){
    return { apdtSrc: function(){ return d; } /* patch OPENPDF: 🔍 Details */, key: 'updocs:' + s(d.id), id: s(d.id), src: 'updocs', group: 'updocs', kind: 'updocs', kindL: 'Where does this go?', icon: '📄', title: title(d), pid: '', job: '', pm: '', step: 'admin', waits: 'Admins or the office',
      since: Date.parse(d.upReview.at) || 0, clock: '', amount: 0, mine: true, escalated: false, chain: sub(d), approve: { l: '📍 Pick where it goes', f: function(){ review(d.id); } }, open: null,
      doc: d.ref ? { l: '📄 The file', f: function(){ try { Promise.resolve(W._gcFileUrl ? W._gcFileUrl(d.ref) : null).then(function(x){ if (x) W.open(x, '_blank', 'noopener'); }, function(){}); } catch (e) {} } } : null, edit: null, drop: 'updocs_' + s(d.id) };
  });
}
function wrapSet(){
  var f = W._gcApprovalSet; if (typeof f !== 'function' || f.__gcUpDocs) return;
  var w = function(){ return setAdd(f.apply(this, arguments)); };
  try { Object.keys(f).forEach(function(k){ w[k] = f[k]; }); } catch (e) {}
  w.__gcUpDocs = true; W._gcApprovalSet = w; fresh();
}
function fresh(){
  try { if (typeof W._gcApprovalSetFresh === 'function') W._gcApprovalSetFresh(); } catch (e) {}
  try { if (W._gcAPX && W._gcAPX.draw) W._gcAPX.draw(); } catch (e) {}
}
W._gcApxExtra = Array.isArray(W._gcApxExtra) ? W._gcApxExtra : []; W._gcApxExtra.push(rows);
wrapSet(); [3000, 8000, 20000, 45000].forEach(function(ms){ later(wrapSet, ms); });   /* local only: re-wraps after later patches build the set (no cloud call) */

/* the Home tile's 📄 half (patch PMFIELD's own click handler takes data-pmf-a; this one only data-ud-a) */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-ud-a="open"]') : null; if (!b) return;
  e.preventDefault(); e.stopPropagation(); open();
}, true);

W._gcUpDocs = { open: open, tile: tile, can: can, items: items, review: review, decide: decide, suggest: suggest, localGuess: localGuess,
  state: function(){ return { can: can(), canReview: canReview(), coFile: coFile(), rows: S.rows.map(function(r){ return { name: r.name, st: r.st, dest: r.dest, sg: r.sg, res: r.res }; }), waiting: items().length, log: LOG.slice() }; } };
try { console.log('[GC] 🧾 Receipt / 📄 Upload documents on the Field Home (patch UPDOCS) — _gcUpDocs.state()'); } catch (e) {}
})(window, document);
