/*DOCSUPER*/ /* ── patch DOCSUPER (owner 12/11: "archive the old documents and always use the most recent or signed documents if i add documents that
   are the same again, signed is very important always have on their portal the documents they already signed and show documents needing
   signature, sometimes people dont use portal so when i get new documents in i post all the job files at once" + "certified payroll stuff
   can be shown to customers, other payroll shouldn't, and other money-paying-to-subs documents, no sub scopes with prices etc allowed in
   portals"). The rules: /docsuper-core.js (window.GCDocSuper — the portal server uses the same file).
   · The preview: "🔁 Same document, more than one version" — each group ("3 versions of “Key Dates Schedule” → keeping …"), the files
     of the drop AND the ones already on the job; under each file what happens to it (✓ kept / 🗄 archived / ✅ signed — stays / 🆕 newer —
     stays beside the signed one); "Keep:" per group (automatic, one of them, or keep all — not versions). Nothing is saved before Import.
   · Import: an older version is ARCHIVED (docArchived + supersededBy / supersededByName / archivedAt / archivedBy) — kept in the job's
     files, off every portal (docver-core.js treats it as replaced), never deleted; a signed paper is never archived. The ones already on
     the job are archived once the kept version is saved (if it was not saved, nothing of that group is archived).
   · The job's Files & Docs: "🗄 Archived versions (N) · Show archived" — each with its line and ↩ Restore (admins, the office, PMs).
   · Money papers: certified payroll → the portal box ON ("Certified payroll — OK for the customer's portal"), category Certified
     Payroll; sub money paperwork → the box off and locked ("Sub money paperwork — never shown to customers"; the portal server refuses
     it too); other payroll / tax stays off as before. A folder that says "not for any portal" still wins.
   Nothing is sent to anyone (no e-mail, no text). ── */
function DSC(){ return W.GCDocSuper && typeof W.GCDocSuper.plan === 'function' ? W.GCDocSuper : null; }
if (CATS.indexOf('Certified Payroll') < 0) CATS.splice(Math.max(0, CATS.indexOf('Other')), 0, 'Certified Payroll');
var DS_SN = null;   /* patch SCOPERULE: the sub / supplier names (Subs + Vendors), read again when the lists change */
function dsSubNames(){ var C = DSC(), c = W._crm || {}, k = (c.subs ? c.subs.length : 0) + ':' + (c.vendors ? c.vendors.length : 0);
  if (!C || !C.subNameList) return []; if (!DS_SN || DS_SN.k !== k || DS_SN.c !== c.subs) { try { DS_SN = { k: k, c: c.subs, n: C.subNameList(c) }; } catch (e) { DS_SN = { k: k, c: c.subs, n: [] }; } } return DS_SN.n; }
function dsMoney(o){ var C = DSC(); return C ? C.moneyClass(o.name, o.path, '', { subs: dsSubNames() }) : ''; }   /* patch SCOPERULE: + the sub names */
function dsScope(o){ var C = DSC(); try { return C && C.scopeFor ? C.scopeFor(o.name, o.path, '', { subs: dsSubNames() }) : { k: '', sub: '' }; } catch (e) { return { k: '', sub: '' }; } }
function dsUnscope(p){ return s(p).replace(/\bscopes?\s+of\s+(?:the\s+)?work\b|\bscopes?\b|\bsow\b|statement\s+of\s+work/gi, ' '); }
function dsRowMoney(r, k){
  if (k === 'certpay') { r.certPay = true; r.cat = pick('Certified Payroll'); if (r.portalRule !== 'never' && r.portalRule !== 'readme' && r.portalRule !== 'subs') { r.portal = true; r.portalWhy = ''; r.portalNote = ''; } }
  else if (k === 'subscope') {   /* patch SCOPERULE: a scope that names a sub (or sits in a Sub Portal folder) → the job's subs, never the customer, not internal */
    var sc = dsScope(r); r.scopeSubs = true; r.scopeSub = sc.sub || ''; r.portal = false; r.portalWhy = ''; r.subs = true;
    if (r.portalRule !== 'subs') r.portalNote = (sc.sub ? 'Names ' + sc.sub : 'A sub’s scope') + ' — the job’s subs see it, never the customer';
  }
  else if (k === 'submoney' && r.portalRule === 'subs') { r.subSideMoney = true; r.portal = false; }   /* patch DOCSHARE: a sub-folder paper still goes to the subs — only the customer is blocked */
  else if (k === 'submoney') { r.subMoney = true; r.portal = false; r.portalWhy = r.portalWhy || 'sub money paperwork'; r.portalNote = ''; }
}
function dsAfter(){ if (!S) return; S.rows.forEach(function(r){ if (r.certPay && !r.catHand) r.cat = pick('Certified Payroll'); }); }
function dsRowSigned(r){ var C = DSC(); return !!(r.bs && r.bs.signed === 'signed' && !r.bs.photo) || /signed/i.test(s(r.cat)) || !!(C && C.signedName(r.name)); }
function dsDocSigned(d){
  if (d.signed === true || /signed/i.test(s(d.cat))) return true;
  try { var V = W.GCDocVer, rq = W._gcDocVer && W._gcDocVer.reqsNow ? W._gcDocVer.reqsNow() : []; return !!(V && V.signOf(d, rq).signed); } catch (e) { return false; }
}
function dsRowOk(r, dups){ return r.pid && r.pid !== '__skip' && r.pid !== '__co' && r.status !== 'big' && !isPhoto(r.name, r.type) && !(dups && dups[dupKey(r.pid, r.name, r.size)]); }
/* the plan over the drop + the job's own files (not deleted, not archived) */
function dsPlan(all, dups){
  var C = DSC(); if (!C || !S) return [];
  var rows = S.rows.filter(function(r){ return dsRowOk(r, dups); }), pids = {}, items = [], jw = {};
  rows.forEach(function(r, i){ pids[r.pid] = 1; items.push({ id: 'row:' + r.id, pid: String(r.pid), name: r.name, path: r.path, mtime: r.mtime || 0, order: i + 1, signed: dsRowSigned(r) }); });
  arr(all).forEach(function(d){ if (!d || d.deleted === true || d.docArchived === true || !pids[String(d.pid)] || isPhoto(d.name, d.type) || s(d.source) === 'portal-signature') return;
    items.push({ id: 'd:' + d.id, pid: String(d.pid), name: s(d.name), path: s(d.zipPath), mtime: s(d.uploadedAt || d.savedAt), existing: true, signed: dsDocSigned(d) }); });
  Object.keys(pids).forEach(function(pid){ jw[pid] = C.jobWords(proj(pid)); });
  var G = C.plan(items, { jobWords: jw, pick: S.dsPick || {} }), SR = W.GCSignedRep;   /* patch DOCTRUTH */
  if (SR && SR.ident) G.forEach(function(g){ if (g.chosen) return; g.members.forEach(function(m){ if (m.status === 'archive' && !m.sup && g.members.some(function(x){ return x.signed && SR.ident(x.name).key === SR.ident(m.name).key; })) m.status = 'twin'; }); });
  return G;
}
function dsIndex(groups){ var h = {}; arr(groups).forEach(function(g){ g.members.forEach(function(m){ h[m.id] = { m: m, g: g }; }); }); return h; }
function dsShort(n){ n = s(n); return n.length > 70 ? n.slice(0, 67) + '…' : n; }
var DS_ST = { win: ['win', '✓ the version kept'], kept: ['kept', '✅ signed — stays on the portal'], beside: ['beside', '🆕 newer version — stays beside the signed one (to be signed)'], keep: ['keep', 'kept (not a version)'], twin: ['sg', '✍ the signed copy takes its place'] };
function dsChip(m, g){
  if (m.status === 'archive') return '<span class="tag ds arch" data-ds-st="archive">🗄 ' + (g.lone ? 'says SUPERSEDED — archived' : 'older version — archived, superseded by “' + esc(dsShort(g.winName)) + '”') + '</span>';
  var x = DS_ST[m.status]; return x ? '<span class="tag ds ' + x[0] + '" data-ds-st="' + m.status + '">' + esc(x[1]) + '</span>' : '';
}
function dsTag(r){ var x = S && S.dsIx && S.dsIx['row:' + r.id]; return x ? ' ' + dsChip(x.m, x.g) : ''; }
function dsHtml(){
  var C = DSC(); if (!C || !S) return '';
  dsCss(); S.ds = dsPlan(S.dsDocs, S.dups); S.dsIx = dsIndex(S.ds);
  if (!S.ds.length) return '';
  var h = '<div class="dsbox" data-ds="groups"><b>🔁 Same document, more than one version (' + S.ds.length + ')</b><div class="mut">The kept version goes on the job as usual. Older versions are archived — kept in the job’s files (🗄 Show archived), off the customer’s portal, never deleted. A signed copy is never archived.</div>';
  S.ds.forEach(function(g){
    var pk = (S.dsPick || {})[g.sig] || '';
    h += '<div class="dsg" data-ds-g="' + esc(g.sig) + '"><div class="dsl">' + esc(C.say(g)) + (S.ds.some(function(x){ return x.pid !== g.pid; }) ? ' <span class="mut">· ' + esc(bsName(g.pid)) + '</span>' : '') + '</div><ul>';
    g.members.forEach(function(m){ h += '<li data-ds-m="' + esc(m.id) + '"><span class="dsn">' + esc(m.name) + '</span> ' + (m.existing ? '<span class="tag ds on">already on the job</span> ' : '') + (m.signed ? '<span class="tag ds sg">✅ signed</span> ' : '') + (m.sup ? '<span class="tag ds sp">SUPERSEDED in the name</span> ' : '') + dsChip(m, g) + '</li>'; });
    h += '</ul><label class="dsk">Keep: <select data-ds-pick="' + esc(g.sig) + '">' + (g.lone
      ? '<option value=""' + (!pk ? ' selected' : '') + '>Archive it (it says SUPERSEDED)</option><option value="__all"' + (pk === '__all' ? ' selected' : '') + '>Keep it as a current paper</option>'
      : '<option value=""' + (!pk ? ' selected' : '') + '>Automatic — signed, else the newest</option>' + g.members.map(function(m){ return '<option value="' + esc(m.id) + '"' + (pk === m.id ? ' selected' : '') + '>Keep “' + esc(dsShort(m.name)) + '”</option>'; }).join('') + '<option value="__all"' + (pk === '__all' ? ' selected' : '') + '>Keep all — they are not versions</option>') + '</select></label></div>';
  });
  return h + '</div>';
}
function dsWire(L){
  L.querySelectorAll('[data-ds-pick]').forEach(function(sel){ sel.onchange = function(){ S.dsPick = S.dsPick || {}; if (sel.value) S.dsPick[sel.getAttribute('data-ds-pick')] = sel.value; else delete S.dsPick[sel.getAttribute('data-ds-pick')]; paint(); }; });
}
function dsCount(groups){ var n = 0; arr(groups).forEach(function(g){ g.members.forEach(function(m){ if (m.status === 'archive') n++; }); }); return n; }
function dsFoot(F){
  try { var n = dsCount(S && S.ds); if (!n) return; var d = F.querySelector('[data-bs="preview"]'); var t = ' · 🗄 ' + n + ' older version' + (n === 1 ? '' : 's') + ' archived (kept on the job, off the portal)';
    if (d) d.textContent += t; else { var f = F.querySelector('.foot'); if (f) { var e = D.createElement('div'); e.className = 'mut'; e.setAttribute('data-ds', 'foot'); e.textContent = t.slice(3); f.insertBefore(e, f.firstChild); } } } catch (e) { warn(e); }
}
/* the import: the plan again over the job's files as they are now; the kept version of each group gets its record id up front */
function dsPrep(all, dups){
  var g = dsPlan(all, dups), ix = dsIndex(g), wins = {};
  S.rows.forEach(function(r){ r.dsSt = null; r.dsId = ''; });
  g.forEach(function(x){ if (x.win && /^row:/.test(x.win)) { var r = rowById(x.win.slice(4)); if (r) { r.dsId = 'zdoc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); wins[x.sig] = r; } } });
  S.rows.forEach(function(r){ var x = ix['row:' + r.id]; if (x) r.dsSt = { status: x.m.status, g: x.g }; });
  return { groups: g, wins: wins, saved: {}, arch: {}, at: nowIso(), by: myName() };
}
function dsWinDoc(run, gr){ if (!gr.win) return ''; if (/^d:/.test(gr.win)) return gr.win.slice(2); var r = run.wins[gr.sig]; return r && run.saved[r.dsId] ? r.dsId : ''; }
function dsStamp(rec, r, ent, run){
  var C = DSC(); if (!rec) return rec;
  if (r.certPay) rec.certPayroll = true;
  if (r.scopeSubs && !r.subMoney) {   /* patch SCOPERULE */
    rec.scopeFor = 'subs'; rec.portalShare = false; rec.portalLive = false; rec.shareSubs = true; rec.hideFromCustomer = true; delete rec.internal; delete rec.portalNever; delete rec.portalLiveAt; delete rec.portalLiveBy;
    if (r.scopeSub) { rec.scopeSub = r.scopeSub; var sb = (W._crm && Array.isArray(W._crm.subs) ? W._crm.subs : []).filter(function(x){ return x && C && C.subNamed(s(x.company || x.name), [r.scopeSub]); }); if (sb.length === 1 && sb[0].id != null) rec.subOnly = String(sb[0].id); }
    rec.portalOffWhy = (r.scopeSub ? 'Names ' + r.scopeSub : 'A sub’s scope') + ' — the sub portal only, never shown to customers';
  }
  if (r.subSideMoney && !r.subMoney) { rec.subSideMoney = true; rec.portalShare = false; rec.portalLive = false; rec.hideFromCustomer = true; rec.portalOffWhy = 'Sub money paperwork — sub portal only, never shown to customers'; delete rec.portalLiveAt; delete rec.portalLiveBy; }   /* patch DOCSHARE */
  if (r.subMoney) { rec.subMoney = true; rec.portalShare = false; rec.portalLive = false; rec.internal = true; rec.portalNever = true; rec.portalOffWhy = 'Sub money paperwork — never shown to customers'; delete rec.portalLiveAt; delete rec.portalLiveBy; }
  if (r.dsId) { rec.id = r.dsId; if (run) run.saved[r.dsId] = 1; }
  var st = r.dsSt;
  if (C && st && st.status === 'archive') {
    var g = st.g, to = '', toName = '';
    if (g.win) { to = /^d:/.test(g.win) ? g.win.slice(2) : ((run && run.wins[g.sig] && run.wins[g.sig].dsId) || ''); toName = g.winName; }
    Object.assign(rec, C.archive(rec, { to: to, toName: toName, at: run ? run.at : nowIso(), by: run ? run.by : myName(), why: g.lone ? 'marked SUPERSEDED' : 'superseded' }));
    rec.archivedHow = 'ZIP import'; if (run) run.arch[r.id] = rec.id; if (ent) ent.archived = toName ? 'superseded by ' + toName : 'marked SUPERSEDED';
  }
  return rec;
}
/* after the files are saved: the job's own older versions are archived (only when the kept one is there); a kept one that was not saved
   (a duplicate, a failure) → that group's new files stay current */
async function dsFinish(run){
  var out = { archived: 0, back: 0, log: [] }; if (!run || !run.groups.length) return out;
  var C = DSC(), all = await docsNow(), ids = {}, byId = {}; all.forEach(function(d){ if (d && d.id) byId[d.id] = d; });
  var next = all.slice(), idx = {}; next.forEach(function(d, i){ if (d && d.id) idx[d.id] = i; });
  run.groups.forEach(function(g){
    if (g.all) return;
    var wid = dsWinDoc(run, g), lost = !g.lone && !wid;
    g.members.forEach(function(m){
      if (m.status !== 'archive') return;
      if (/^d:/.test(m.id)) {
        var id = m.id.slice(2), d = byId[id]; if (!d || lost || d.docArchived === true || dsDocSigned(d)) return;
        next[idx[id]] = Object.assign(C.archive(d, { to: wid, toName: g.winName, at: run.at, by: run.by, why: 'superseded' }), { archivedHow: 'ZIP import' }); ids[id] = 1; out.archived++;
      } else {
        var r = rowById(m.id.slice(4)); if (!r) return;
        var nd = byId[run.arch[r.id]];
        if (!nd || nd.docArchived !== true) return;
        if (lost) { next[idx[nd.id]] = C.restore(nd, { at: run.at, by: run.by }); ids[nd.id] = 1; out.back++; } else out.archived++;
      }
    });
    out.log.push({ pid: g.pid, label: g.label, kept: g.winName, keptId: wid, said: C.say(g), archived: g.members.filter(function(m){ return m.status === 'archive'; }).map(function(m){ return m.name; }), lost: lost });
  });
  if (Object.keys(ids).length) await rcSave(next, ids);
  return out;
}
function dsDone(o){
  if (!o || (!o.archived && !o.back)) return '';
  return '<div class="bssum" data-ds="done">🗄 ' + o.archived + ' older version' + (o.archived === 1 ? '' : 's') + ' archived — kept in the job’s files (Files & Docs → 🗄 Show archived), off the customer’s portal, never deleted.' + (o.back ? '<br>' + o.back + ' file' + (o.back === 1 ? '' : 's') + ' kept as current: the version to keep was not saved.' : '') + '</div>';
}
/* the job's Files & Docs: 🗄 Archived versions — Show archived / ↩ Restore (admins, the office, PMs) */
var DSA = { pid: '', open: false, sig: '' };
function dsCss(){
  if (D.getElementById('gcds-css')) return;
  var cs = D.createElement('style'); cs.id = 'gcds-css';
  cs.textContent = '.gczi .dsbox{border:1px solid #fde68a;background:#fffbeb;border-radius:12px;padding:10px 12px;margin:10px 0;font-size:13.5px;color:#1f2937}.gczi .dsg{border-top:1px solid #fde68a;padding:8px 0 4px;margin-top:8px}.gczi .dsl{font-weight:700;overflow-wrap:anywhere}.gczi .dsg ul{margin:4px 0;padding-left:18px}.gczi .dsg li{margin:3px 0;overflow-wrap:anywhere}.gczi .dsk{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-weight:600}.gczi .dsk select{flex:1 1 220px}' +
    '.gczi .tag.ds{font-weight:600}.gczi .tag.ds.arch{background:#f1f5f9;color:#475569}.gczi .tag.ds.win{background:#dcfce7;color:#166534}.gczi .tag.ds.kept,.gczi .tag.ds.sg{background:#dcfce7;color:#166534}.gczi .tag.ds.beside{background:#fef3c7;color:#92400e}.gczi .tag.ds.sp{background:#fee2e2;color:#991b1b}.gczi .tag.ds.on{background:#e0f2fe;color:#075985}.gczi .why.cp{color:#166534}' +
    '#gcds-arch{margin:0 0 10px;font:13px Inter,Arial,sans-serif;color:#1f2937}#gcds-arch .mut{color:#64748b}#gcds-arch .dsab{border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font:700 13px Inter,Arial,sans-serif;min-height:36px;cursor:pointer;color:#0f172a}#gcds-arch .dsar{display:flex;gap:8px;align-items:flex-start;border-top:1px solid #e2e8f0;padding:6px 0}#gcds-arch .dsat{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}#gcds-arch .dsat small{display:block;color:#64748b}#gcds-arch .dsrs{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:4px 10px;min-height:34px;font:600 13px Inter,Arial,sans-serif;cursor:pointer;color:#0f172a}';
  D.head.appendChild(cs);
}
function dsArchList(pid){ return arr(crm().projectDocs || W._gcProjectDocs).filter(function(d){ return d && String(d.pid) === String(pid) && d.docArchived === true && d.deleted !== true; }); }
function dsArchDraw(host, pid){
  var C = DSC(), L = dsArchList(pid);
  var h = '<div class="pdh" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="dsab" data-dsa-toggle aria-expanded="' + (DSA.open ? 'true' : 'false') + '">' + (DSA.open ? '▾ Hide archived' : '▸ Show archived') + ' (' + L.length + ')</button><span class="mut">🗄 older versions — kept, off the customer’s portal</span></div>';
  if (DSA.open) {
    if (!L.length) h += '<div class="mut" style="padding:6px 0">No archived versions on this job.</div>';
    L.forEach(function(d){ h += '<div class="dsar" data-dsa-id="' + esc(d.id) + '"><div class="dsat"><b>' + (W.GCOpen ? W.GCOpen.link(d, s(d.name)) : esc(d.name)) /* patch OPENPDF */ + '</b><small>' + esc(C ? C.archLine(d) : '🗄 Archived') + (d.archivedBy ? ' · by ' + esc(d.archivedBy) : '') + '</small></div><button type="button" class="dsrs" data-dsa-restore="' + esc(d.id) + '">↩ Restore</button></div>'; });
  }
  host.innerHTML = h;
}
function dsRestore(id){
  var C = DSC(); if (!C || !canImport()) return Promise.resolve(0);
  return docsNow().then(function(all){
    var ids = {}, at = nowIso(), next = all.map(function(d){ if (!d || d.id !== id) return d; ids[d.id] = 1; return C.restore(d, { at: at, by: myName() }); });
    return rcSave(next, ids);
  }).then(function(n){ toast(n ? '↩ Restored — it is a current paper again (back on the portal if it was shared).' : 'Nothing to restore.'); DSA.sig = ''; dsPaint(); return n; });
}
function dsPaint(){
  try {
    var host = D.getElementById('gcds-arch'), j = W._gcOpenProject && W._gcOpenProject.id ? proj(W._gcOpenProject.id) : null, tab = '';
    try { tab = sessionStorage.getItem('grayco_subtab') || ''; } catch (e) {}
    var b = [].slice.call(D.querySelectorAll('main button')).filter(function(x){ return /^Files & Docs \(/.test(s(x.textContent)); })[0], st = b ? b.parentElement : null;
    if (!st || !j || tab !== 'projfiles' || D.hidden || !canImport() || !DSC()) { if (host) host.remove(); return; }
    var L = dsArchList(j.id);
    if (!L.length && !DSA.open) { if (host) host.remove(); return; }
    if (DSA.pid !== String(j.id)) { DSA = { pid: String(j.id), open: false, sig: '' }; }
    dsCss();
    if (!host) {
      host = D.createElement('div'); host.id = 'gcds-arch'; host.setAttribute('data-gc-keep', '1');
      host.addEventListener('click', function(e){
        var t = e.target.closest ? e.target : null; if (!t) return;
        if (t.closest('[data-dsa-toggle]')) { DSA.open = !DSA.open; DSA.sig = ''; dsPaint(); }
        else if (t.closest('[data-dsa-restore]')) { var bt = t.closest('[data-dsa-restore]'); bt.disabled = true; dsRestore(bt.getAttribute('data-dsa-restore')); }
      });
    }
    var n = st.nextElementSibling, after = st; while (n && n !== host && n.getAttribute && n.getAttribute('data-gc-keep') === '1') { after = n; n = n.nextElementSibling; }
    if (n !== host) after.parentElement.insertBefore(host, after.nextSibling);
    var sig = j.id + '|' + DSA.open + '|' + L.map(function(d){ return d.id + ':' + s(d.archivedAt); }).join(',');
    if (sig !== DSA.sig || !host.firstChild) { DSA.sig = sig; dsArchDraw(host, j.id); }
  } catch (e) { warn(e); }
}
/*DOCSUPER-END*/
