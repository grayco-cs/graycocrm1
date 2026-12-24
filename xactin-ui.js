/* ============================================================================
   GrayCo CRM — XACTIMATE FILES INTO A CLAIM.   /xactin-ui.js   (patch XACTIN)
   One way in for every estimate file (PDF, Excel / CSV, ESX), wherever it is dropped, picked or e-mailed:
     read here with /xactread-core.js (no key) → the right claim by claim number, address and name → a new version, or a new claim and job
     filled from the file. Nothing is asked when everything is clear; what is not clear is asked on one sheet.
   A report style nobody has looked at yet, or a file whose totals do not agree, is shown beside its page ONCE ("Looks right"); no money on the
   claim changes before that tap. A scan goes to the second reader (xactimate-import-background) only when a person asks for it.
   Staff with claim access only. Money only for people who may see it. Nothing is sent to anyone.
   ========================================================================== */
(function(W, D){
'use strict';
if (W._gcXactIn) return;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function warn(e){ try { console.warn('[xactin]', e && e.message || e); } catch (x) {} }
function nowIso(){ return new Date().toISOString(); }
function m$(v){ return '$' + num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function G(){ return W._gcClaims && W._gcClaims.core ? W._gcClaims : null; }
function B4(){ return W._gcIns4b || {}; }
function RD(){ return W.GCXactRead || null; }
function crm(){ return W._crm || {}; }
function projects(){ return arr(crm().projects).filter(function(p){ return p && !p.deleted; }); }
function proj(id){ return projects().filter(function(p){ return s(p.id) === s(id); })[0] || null; }
function myName(){ try { var e = low(W.__GC_AUTH__ && W.__GC_AUTH__.email()), u = arr(crm().users).filter(function(x){ return x && e && low(x.email) === e; })[0]; return s(u && u.name) || (e ? e.split('@')[0] : 'Me'); } catch (x) { return 'Me'; } }
function role(){ try { return s(W._gcRP && W._gcRP.role && W._gcRP.role()); } catch (e) { return ''; } }
function canMoney(){ try { return !!W._gcIns4.core.canMoney(); } catch (e) { return false; } }
function allowed(){ try { return W._gcXactBtn && W._gcXactBtn.allowed ? !!W._gcXactBtn.allowed() : false; } catch (e) { return false; } }
function titleOf(c){ try { return G().ext.claimTitle(c); } catch (e) { return s(c && (c.title || c.insured)) || 'Claim ' + s(c && c.claimNumber); } }

/* ══ 1. READING ══════════════════════════════════════════════════════════════════════════════════ */
/* the reader's answer → the CRM's estimate (same shape as before, plus rooms with sizes, pages, checks) */
function toEst(R, meta){ return RD().toEstimate(R, Object.assign({ id: 'EST' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), by: myName(), importedAt: nowIso() }, meta || {})); }
/* a File / Blob / bytes → { ok, R, est(meta) , why, kind } */
function read(file, name){
  var X = RD(); if (!X) return Promise.resolve({ ok: false, kind: 'unreadable', why: 'The estimate reader is still loading. Try again in a moment.' });
  name = s(name || (file && file.name)); if (/\.(dxf|skx|sfz)$/i.test(name)) return X.sketch(file, { name: name }).then(function(k){ return { ok: false, kind: 'sketch', why: k.say, R: { source: k.type, fileName: name }, sk: k }; });   /* patch XACTSKETCH */
  return X.read(file, { name: s(name || (file && file.name)) }).then(function(R){
    /* a PDF this reader cannot open by itself (locked for printing, damaged): the browser's PDF library may */
    if (!R.ok && (R.kind === 'locked' || R.kind === 'unreadable') && R.source === 'pdf' && B4().pdfjs) return Promise.all([B4().pdfjs(), file.arrayBuffer ? file.arrayBuffer() : file]).then(function(a){ return a[0] && !a[0].__gcLocal ? X.read(a[1], { name: s(name || (file && file.name)), pdfjs: a[0] }) : R; }).catch(function(){ return R; });
    return R;
  }).then(function(R){ var k = X.sketchOf(R); return { ok: !!R.ok, R: R, kind: k ? 'sketch' : R.kind, why: k ? k.say : R.message, sk: k, est: R.ok ? toEst(R, { fileName: s(name || (file && file.name)) }) : null }; });
}
/* report styles a person has said "Looks right" to: kept with the claims settings, for everyone */
function layouts(){ try { return G().settings().xactLayouts || {}; } catch (e) { return {}; } }
function layKey(l){ return RD().layKey(l); }
function known(R){ return !!layouts()[layKey(R.layout)]; }
function clear(R){ return !!R.ok && known(R) && !!R.verified; }
function learn(R){ if (!R.verified || known(R)) return Promise.resolve(); var o = G().settings(), l = Object.assign({}, o.xactLayouts || {}); l[layKey(R.layout)] = { at: nowIso(), by: myName(), file: s(R.fileName).slice(0, 80) }; o.xactLayouts = l; return Promise.resolve(G().saveSettings(o)).catch(warn); }

/* ══ 2. WHOSE CLAIM IS IT ════════════════════════════════════════════════════════════════════════ */
function cn(v){ return low(v).replace(/[^a-z0-9]/g, '').replace(/^0+/, ''); }
var DIR = { north: 'n', south: 's', east: 'e', west: 'w' };
/* "120 N. Demo Street, Memphis TN 38104" → { no: '120', st: 'demo', zip: '38104' } */
function addr(a){ var t = low(a).replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim(), m = /^(\d+[a-z]?)\s+(.*)$/.exec(t); if (!m) return null; var w = m[2].split(' ').filter(function(x){ return !DIR[x] && !/^[nsew]$/.test(x); }), z = /\b(\d{5})(?:-\d{4})?\b/.exec(m[2]); return { no: m[1], st: w[0] || '', zip: z ? z[1] : '' }; }
function sameAddr(a, b){ a = addr(a); b = addr(b); return !!(a && b && a.st && a.no === b.no && a.st === b.st && (!a.zip || !b.zip || a.zip === b.zip)); }
var CO = /\b(llc|inc|corp|company|church|apartments?|properties|hoa|association|school|management|trust)\b/;
function names(n){ return low(n).replace(/\b(mr|mrs|ms|dr|and|jr|sr|the|estate of)\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(function(x){ return x.length > 1; }); }
/* "Person, Test" = "Test Person" = "Test & Ann Person" */
function sameName(a, b){ var x = names(a), y = names(b); if (!x.length || !y.length) return false; if (CO.test(low(a)) || CO.test(low(b))) return x.join('') === y.join(''); var hit = x.filter(function(w){ return y.indexOf(w) >= 0; }).length; return hit >= Math.min(2, x.length, y.length) && hit >= 1 && (x.length > 1 && y.length > 1 ? hit >= 2 : hit === 1); }
/* → { claim, by } when sure · { ask: [ { claim, why } ] } when it might be · { job } / { lead } a job or lead of ours without a claim · {} new */
function find(h){
  h = h || {}; var list = arr(G().listAll()), no = cn(h.claimNumber), maybe = [], other = [];
  if (no) { var m = list.filter(function(c){ return cn(c.claimNumber) === no || cn((proj(c.projectId) || {}).claimNumber) === no; }); if (m.length === 1) return { claim: m[0], by: 'the claim number' }; if (m.length > 1) return { ask: m.map(function(c){ return { claim: c, why: 'the same claim number' }; }) }; }
  list.forEach(function(c){
    var p = proj(c.projectId) || {}, A = sameAddr(h.lossAddress, c.address || p.address), N = sameName(h.insured, c.insured || p.client); if (!A && !N) return;
    if (no && cn(c.claimNumber)) { if (A) other.push({ claim: c, why: 'the same address, but claim number ' + s(c.claimNumber) }); return; }   /* another loss at the same house is another claim */
    maybe.push({ claim: c, both: A && N, why: A && N ? 'the address and the name' : A ? 'the same address' : 'the same name' });
  });
  var both = maybe.filter(function(x){ return x.both; }); if (both.length === 1) return { claim: both[0].claim, by: 'the address and the name' };
  if (maybe.length) return { ask: maybe.concat(other).slice(0, 6) };
  var has = {}; list.forEach(function(c){ has[s(c.projectId)] = 1; });
  var job = projects().filter(function(p){ return !has[s(p.id)] && ((no && cn(p.claimNumber) === no) || sameAddr(h.lossAddress, p.address)) && !/closed|complete|lost|cancel/i.test(s(p.status)); });
  var lead = []; try { lead = arr(B4().insLeads ? B4().insLeads() : []).filter(function(l){ return (no && cn(l.claimNumber) === no) || sameAddr(h.lossAddress, l.address); }); } catch (e) { warn(e); }
  return { ask: other.length ? other : null, job: job.length === 1 ? job[0] : null, lead: !job.length && lead.length === 1 ? lead[0] : null };
}

/* ══ 3. PUTTING IT ON THE CLAIM ══════════════════════════════════════════════════════════════════ */
function put(claimId, it, side){
  if (it.r.ok && (it.q || it.eid)) it.r.est.id = it.q ? it.q.id : it.eid;
  if (it.r.ok && side && !it.r.est.label) { var c0 = G().get(claimId), k = c0 ? arr(c0.estimates).filter(function(e){ return e && !e.deleted && e.side === side; }).length : 0; it.r.est.label = sideName(side) + (k ? ' ' + (k + 1) : ''); }   /* the same names the server gives */
  var r = { ok: it.r.ok, est: it.r.est, why: it.r.why, kind: it.r.R && it.r.R.source === 'pdf' ? 'pdf' : 'esx' };
  return B4().importRead(claimId, it.file, r, side || '').then(function(x){ return it.q ? G().update(it.q.claimId, function(c){ arr(c.estIn).forEach(function(q){ if (q.id === it.q.id) { q.status = it.r.ok ? 'done' : 'no'; q.updatedAt = nowIso(); q.doneBy = myName(); } }); }).then(function(){ return x; }) : x; });
}
function undoVersion(claimId, estId){ return G().update(claimId, function(c){ arr(c.estimates).forEach(function(e){ if (e && e.id === estId) { e.deleted = true; e.deletedBy = myName(); e.updatedAt = nowIso(); } }); }); }
function sideName(x){ return x === 'grayco' ? 'Our estimate' : x === 'carrier' ? 'Adjuster’s estimate' : 'Estimate'; }
function said(x, c){ if (x.sketch) return x.duplicate ? 'That sketch is already on the claim.' : x.sketch.open ? 'Floor plan added to ' + titleOf(c) + '.' : 'Kept on ' + titleOf(c) + '. ' + s(x.sketch.say); return x.duplicate ? 'That file is already on the claim (version ' + x.version + ').' : x.stored ? 'Kept in the claim’s documents.' : sideName(x.est.side) + ' added to ' + titleOf(c) + ' as version ' + x.est.version + '.'; }
function sideOfFile(it, c){ var x = ''; try { x = G().cmp.detectSide(it.r.est, c || {}); } catch (e) {} return x; }

/* ══ 3b. A SKETCH FILE (patch XACTSKETCH, owner 12/24: "If there is a sketch itself download from Xactimate when it's in our CRM it should transfer too")
   DXF or a PDF with only the floor plan → claim.sketches, where the server's plan maker finds it (_lib/insplan.js draws it, this page never does).
   ESX / SKX that only Xactimate opens → kept on the claim the same way, open: false, with one line what works. Never opened by force. Nothing is sent to anyone.
   claim.sketches = [{ id, type, open, ref, name, size, at, updatedAt, by, via, proof: 'number'|'address'|'person'|'mail', claimNumber, lossAddress, estId, say }] */
function proofOf(k, c, other){ var a = c.address || (proj(c.projectId) || {}).address; return k.claimNumber && cn(k.claimNumber) === cn(c.claimNumber) ? 'number' : k.lossAddress && sameAddr(k.lossAddress, a) ? 'address' : other || 'person'; }
function newer(l){ return arr(l).filter(function(x){ return x && !x.deleted; }).sort(function(a, b){ return s(a.at) < s(b.at) ? -1 : 1; }); }
function addSketch(claimId, e, doc){
  var had = null; return G().update(claimId, function(c){
    had = arr(c.sketches).filter(function(x){ return x && !x.deleted && (x.id === e.id || (x.ref && x.ref === e.ref)); })[0] || null; if (had) return;
    c.sketches = arr(c.sketches).concat([e]); if (doc && !arr(c.docs).some(function(d){ return d && !d.deleted && d.ref === e.ref; })) c.docs = arr(c.docs).concat([{ id: 'D' + e.id, at: e.at, by: e.by, kind: 'other', name: e.name, ref: e.ref, type: 'application/octet-stream', size: e.size, internal: true, sketch: e.id }]);
  }).then(function(c){ if (!c) throw new Error('The claim was not found.'); return had ? { sketch: had, duplicate: true } : { sketch: e }; });
}
function putSketch(claimId, it, proof){
  var k = it.r.sk, c = G().get(claimId); if (!c) return Promise.reject(new Error('The claim was not found.')); if (typeof W._gcStoreFile !== 'function') return Promise.reject(new Error('The file storage is not ready. Try again in a moment.'));
  return Promise.resolve(it.ref ? { ref: it.ref } : W._gcStoreFile(it.file, { kind: 'doc', pid: c.projectId, name: it.file.name })).then(function(m){
    if (!m || !m.ref) throw new Error('The file could not be stored. Try again.'); var at = nowIso();
    return addSketch(claimId, { id: it.eid ? 'SK-' + s(it.eid).replace(/^EST-/, '') : 'SK' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: k.type, open: !!k.open, ref: m.ref, name: it.file.name, size: it.file.size, at: at, updatedAt: at, by: myName(), via: it.via || 'upload', proof: proofOf(k, c, proof), claimNumber: s(k.claimNumber), lossAddress: s(k.lossAddress), estId: s(it.estId), say: s(k.say) }, true);
  }).then(function(x){ if (!it.q) return x; return G().update(it.q.claimId, function(c){ arr(c.estIn).forEach(function(q){ if (q.id === it.q.id) { q.status = 'done'; q.updatedAt = nowIso(); q.doneBy = myName(); } }); }).then(function(){ return x; }); });
}
/* a ZIP → the files in it that we know; what we do not know stays in the ZIP, which is kept with the claim's papers when it is dropped there */
function openZips(files){
  var X = RD(); if (!X || !X.unpack) return Promise.resolve({ files: files, left: [] }); var out = [], left = [];
  return files.reduce(function(p, f){ return p.then(function(){ if (!/\.zip$/i.test(s(f.name))) { out.push(f); return; } return X.unpack(f, { name: f.name }).catch(function(){ return null; }).then(function(z){ if (!z || !z.files.length) { out.push(f); return; } z.files.forEach(function(q){ var n = new File([q.d], q.name, { type: /\.pdf$/i.test(q.name) ? 'application/pdf' : '' }); n.__zip = f.name; out.push(n); }); left = left.concat(z.left); }); }); }, Promise.resolve()).then(function(){ return { files: out, left: left }; });
}
/* An estimate or a sketch that lies in the job's or the lead's own Files goes on its claim by the server (_lib/sketchin.js), whoever put it there. The page only leaves
   a mark for it: one small row, gc_skm_…, no file is opened here. It looks at the lists this computer has in memory, right after one of them was saved or came
   in (index.html, UPHASH block → _gcXactIn.changed(key)); no timer, nothing is read from the cloud for it. A mark that is there already changes nothing. */
var MK = { t: 0, done: {}, n: 0 };
function cloud(){ var g = function(k){ try { return s(W.localStorage.getItem(k)); } catch (e) { return ''; } }; return { u: g('grayco_sb_url').replace(/\/$/, ''), k: g('grayco_sb_key') }; }
function changed(key){ if (!/^(leads|projectDocs|gc_claims|projects)(__chunk\d+)?$/.test(s(key))) return; clearTimeout(MK.t); MK.t = setTimeout(function(){ marks().catch(warn); }, 4000); }
function marks(){
  var X = RD(), g = G(), I = W._gcInsAuto || {}; if (!X || !X.filesDue || !g || !cloud().u || !cloud().k) return Promise.resolve(0);
  var docs = arr(W._gcProjectDocs).length ? W._gcProjectDocs : arr(crm().projectDocs), L = X.filesDue({ claims: g.listAll(), docs: docs, leads: arr(crm().leads) }).filter(function(d){ return !MK.done[d.key]; }).slice(0, 20); if (!L.length) return Promise.resolve(0);
  var at = nowIso(), rows = L.map(function(d){
    var src = low(d.f.source), v = { open: true, at: at, f: { ref: s(d.f.ref), name: s(d.f.name).slice(0, 160), size: num(d.f.size), type: s(d.f.type), at: s(d.f.uploadedAt || d.f.uploaded || at) }, via: d.via, by: s(d.f.by) || myName(), claims: d.claims.map(function(c){ return s(c.id); }) };
    if (/portal/.test(src) || /customer|portal/i.test(s(d.f.by))) v.cust = true;
    var seeds = d.claims.filter(function(c){ return c.auto && I.real; }).map(function(c){ return I.real(c, 'GrayCo CRM'); }); if (seeds.length) v.seeds = seeds;   /* a claim that is only on the screen so far: the server saves it, but only if the file is an estimate or a sketch */
    return { key: d.key, value: v, updated_at: at };
  }), c = cloud();
  return W.fetch(c.u + '/rest/v1/gc_kv?on_conflict=key', { method: 'POST', headers: { apikey: c.k, Authorization: 'Bearer ' + c.k, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(rows) }).then(function(r){
    if (!r || !r.ok || r.type === 'default') return 0;   /* held back by this computer (a phone without a tap, an old page): the next change tries again, or another computer does it */
    L.forEach(function(d){ MK.done[d.key] = 1; }); MK.n += L.length; return L.length;
  });
}
/* the newest sketch is one nobody can open and no floor plan came after it: one line on the claim until it is read or somebody says so */
function lockedSketch(c){ var l = newer(c && c.sketches), x = l[l.length - 1]; return x && !x.open && !x.seen ? x : null; }

/* ══ 4. THE ONE DOOR: files from a drop, a picker, the mail or the folder ═════════════════════════
   ctx { A (the claims app that is open), claimId } — on a claim, a clear file goes straight in; else one sheet with one card per file */
var OPEN = null;
function say(A, t, ms){ try { if (A && A.toast) return A.toast(t, ms || 4000); } catch (e) {} try { if (W._gcToast) W._gcToast(t); } catch (e) {} }
function take(files, ctx){
  ctx = ctx || {}; files = arr(Array.prototype.slice.call(files || [])); var A = ctx.A, X = {}; if (!files.length || !G()) return Promise.resolve(null);
  var key = files.map(function(f){ return f.name + ':' + f.size; }).join('|'); if (take.key === key && Date.now() - take.at < 4000) return Promise.resolve(null); take.key = key; take.at = Date.now();
  if (A && A.busy) A.busy('Reading ' + (files.length === 1 ? files[0].name : files.length + ' files') + '…');
  return openZips(files).then(function(z){ if (z.files.length !== files.length && ctx.ids) ctx = Object.assign({}, ctx, { ids: z.files.map(function(f){ return ctx.ids[files.indexOf(f)] || ''; }) }); files = z.files; if (z.left.length) say(A, z.left.length + ' other file' + (z.left.length === 1 ? ' stays' : 's stay') + ' in the ZIP: ' + z.left.slice(0, 3).join(', '), 7000); return files; }).then(function(){ return files.reduce(function(p, f){ return p.then(function(l){ return read(f).catch(function(e){ return { ok: false, kind: 'unreadable', why: s(e && e.message) || 'The file could not be read.' }; }).then(function(r){ l.push({ file: f, r: r, via: f.__zip ? 'zip' : ctx.ids ? 'mail' : ctx.quiet ? 'folder' : 'upload' }); return l; }); }); }, Promise.resolve([])); }).then(function(items){
    if (A && A.busy) A.busy('');
    var c = ctx.claimId ? G().get(ctx.claimId) : null;
    items.forEach(function(it, i){
      it.eid = arr(ctx.ids)[i] || ''; it.after = ctx.after;   /* came by e-mail: the same id the server would give it, and the e-mail goes on that claim too */
      if (it.r.sk) { var k = it.r.sk; it.found = c ? (cn(k.claimNumber) && cn(c.claimNumber) && cn(k.claimNumber) !== cn(c.claimNumber) ? { here: c, clash: true, other: find(k).claim } : { claim: c, by: 'the open claim' }) : k.claimNumber || k.lossAddress ? find(k) : {}; it.to = it.found.claim ? it.found.claim.id : ''; it.side = ''; it.look = false; return; }
      it.found = !it.r.ok ? {} : c ? (cn(it.r.est.header.claimNumber) && cn(c.claimNumber) && cn(it.r.est.header.claimNumber) !== cn(c.claimNumber) ? { here: c, clash: true, other: find(it.r.est.header).claim } : { claim: c, by: 'the open claim' }) : find(it.r.est.header);
      it.side = it.r.ok ? sideOfFile(it, it.found.claim || c) : ''; if (ctx.side) { it.side = it.side && it.side !== ctx.side ? '' : ctx.side; it.odd = !it.side; }   /* put in our slot but written by them: ask */
      it.to = it.found.claim ? it.found.claim.id : ''; it.look = it.r.ok && !clear(it.r.R);
    });
    /* a sketch that names nobody, dropped together with the estimate of one claim: it is that claim's */
    var with1 = items.filter(function(it){ return it.r.ok && it.found.claim && !it.found.clash; }).reduce(function(l, it){ return l.indexOf(it.found.claim.id) < 0 ? l.concat(it.found.claim.id) : l; }, []);
    items.forEach(function(it){ if (it.r.sk && !it.found.claim && !it.found.ask && !it.found.clash && with1.length === 1 && !items.some(function(x){ return x.r.ok && !x.found.claim; })) { it.found = { claim: G().get(with1[0]), by: 'the estimate beside it' }; it.to = with1[0]; } });
    if (ctx.ask) items.forEach(function(it){ it.look = it.look || it.r.ok; it.side = ''; });   /* sent by someone who is not the adjuster: a person looks and says whose it is */
    var sure = items.filter(function(it){ return it.r.ok && it.found.claim && !it.look && it.side; }).concat(ctx.ask ? [] : items.filter(function(it){ return it.r.sk && it.found.claim; })), rest = items.filter(function(it){ return sure.indexOf(it) < 0; }), out = [];
    return sure.reduce(function(p, it){ return p.then(function(){ if (it.r.sk) { var mate = out.filter(function(y){ return y.done && y.done.est && y.to === it.to; })[0]; it.estId = mate ? mate.done.est.id : ''; } return (it.r.sk ? putSketch(it.to, it, ctx.ids ? 'mail' : 'person') : put(it.to, it, it.side)).then(function(x){ it.done = x; out.push(it); return it.after ? it.after(it.to) : null; }); }); }, Promise.resolve()).then(function(){
      if (sure.length) { var one = sure[sure.length - 1], cc = G().get(one.to); say(A, sure.length === 1 ? said(one.done, cc) : sure.length + ' files added to their claims.' + sure.filter(function(q){ return q.done && q.done.sketch && !q.done.sketch.open; }).slice(0, 1).map(function(q){ return ' ' + q.file.name + ': ' + q.done.sketch.say; }).join(''), sure.length === 1 && one.done.sketch && !one.done.sketch.open ? 9000 : 0); if (A) { show(A, one); A.render(true); } }
      if (rest.length && !ctx.quiet) sheet(A, rest, c); return { done: out, asked: rest };
    });
  }).catch(function(e){ if (A && A.busy) A.busy(''); if (A && A.fail) A.fail(e); else warn(e); return null; });
}
function show(A, it){ try { if (A && it.done && it.done.est && W._gcXactCmpUI && (A.S.screen === 'claim' || A.S.screen === 'compare' || A.S.screen === 'board') && W._gcXactCmpUI.openIf(A, it.to, it.done.est.id)) return; if (!it.done || !it.done.est || (A.opts && A.opts.projectId && A.S.screen !== 'claim')) return; A.S.screen = 'claim'; A.S.claimId = it.to; if (!A.S.easy) { A.S.tab = 'xa4'; A.S.estV = it.done.est.id; } } catch (e) { warn(e); } }

/* ══ 5. THE SHEET ════════════════════════════════════════════════════════════════════════════════ */
function css(){
  if (D.getElementById('gc-xin-css')) return; var st = D.createElement('style'); st.id = 'gc-xin-css';
  st.textContent = '.xin-ov{position:fixed;inset:0;z-index:1000070;background:rgba(20,18,16,.6);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:20px 12px;font-family:Inter,Arial,sans-serif;color:#1f1d1a}' +
    '.xin{background:#fff;border-radius:14px;width:100%;max-width:980px;padding:18px;box-sizing:border-box}.xin h2{margin:0;font-size:20px;line-height:1.25}.xin h3{margin:0 0 6px;font-size:15px}.xin p{margin:4px 0;font-size:14px;line-height:1.45;color:#57534e}' +
    '.xin .hd{display:flex;gap:10px;align-items:flex-start}.xin .hd .x{margin-left:auto}.xin-f{border:1px solid #ddd8cf;border-radius:12px;padding:14px;margin-top:12px}.xin-f.done{background:#f3f8f3;border-color:#b9d4bd}.xin-f.bad{background:#fbf6ec;border-color:#e3cf9f}' +
    '.xin-t{font-weight:700;font-size:15px;overflow-wrap:anywhere}.xin-b{min-height:44px;box-sizing:border-box;border:1px solid #cfc9be;background:#fff;color:#1f1d1a;border-radius:9px;padding:0 16px;font:700 14px Inter,Arial,sans-serif;cursor:pointer}.xin-b.go{background:#F2A51A;border-color:#F2A51A}.xin-b:disabled{opacity:.5;cursor:default}.xin-b:focus-visible,.xin input:focus-visible,.xin select:focus-visible{outline:3px solid #1f1d1a;outline-offset:1px}' +
    '.xin-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.xin-form{display:grid;grid-template-columns:1fr 1fr;gap:8px 12px;margin-top:10px}.xin-form label,.xin-sel{font-size:13px;font-weight:600;color:#57534e;display:block}.xin-form .w{grid-column:1/-1}' +
    '.xin input,.xin select{width:100%;box-sizing:border-box;min-height:44px;border:1px solid #cfc9be;border-radius:9px;padding:6px 10px;font:16px Inter,Arial,sans-serif;color:#1f1d1a;background:#fff;margin-top:3px}.xin input.miss{border-color:#b3261e;background:#fdf3f2}.xin-err{color:#b3261e;font-weight:600;font-size:14px;margin-top:8px}' +
    '.xin-pick{display:flex;flex-direction:column;gap:6px;margin-top:8px}.xin-pick label{display:flex;gap:10px;align-items:flex-start;border:1px solid #ddd8cf;border-radius:9px;padding:10px 12px;cursor:pointer;font-size:14px;min-height:24px}.xin-pick label.on{border-color:#c98a0c;background:#fdf6e7}.xin-pick input{width:18px;height:18px;min-height:0;margin:1px 0 0;flex:none}.xin-pick small{display:block;color:#57534e;font-size:13px}' +
    '.xin-look{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin-top:10px}.xin-page{border:1px solid #ddd8cf;border-radius:9px;background:#f5f3ef;overflow:auto;max-height:520px;min-height:200px}.xin-page canvas{display:block;width:100%;height:auto}.xin-page.big canvas{width:190%}.xin-pg{display:flex;gap:6px;align-items:center;margin-bottom:6px;font-size:13px}.xin-pg .xin-b{min-width:44px;padding:0 10px}' +
    '.xin table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}.xin th{font-size:13px;color:#57534e;text-align:left;font-weight:600;border-bottom:1px solid #ddd8cf;padding:5px 6px}.xin td{padding:5px 6px;border-bottom:1px solid #eeeae3}.xin .r{text-align:right;white-space:nowrap}.xin tfoot td{font-weight:700;border-top:2px solid #1f1d1a;border-bottom:0}.xin-ck{font-size:14px;margin:6px 0 0;padding-left:18px}' +
    '.xin-tbl{max-height:470px;overflow:auto}.xin-drop{position:fixed;inset:0;z-index:1000069;background:rgba(242,165,26,.16);border:4px dashed #c98a0c;box-sizing:border-box;display:flex;align-items:center;justify-content:center;pointer-events:none}.xin-drop b{background:#1f1d1a;color:#fff;border-radius:12px;padding:16px 22px;font:700 18px Inter,Arial,sans-serif;text-align:center;max-width:80vw}' +
    '.xin-bar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:#fdf6e7;border-bottom:1px solid #e3cf9f;padding:10px 16px;font:14px/1.4 Inter,Arial,sans-serif;color:#1f1d1a}.xin-bar span{flex:1;min-width:200px}.xin-bar .xin-b{min-height:44px}' +
    '@media(max-width:720px){.xin-ov{padding:0}.xin{border-radius:0;min-height:100vh;padding:14px 12px 90px}.xin-form{grid-template-columns:1fr}.xin-look{grid-template-columns:1fr}.xin-page{max-height:320px}.xin-tbl{max-height:none}}';
  (D.head || D.documentElement).appendChild(st);
}
function facts(it){ var h = it.r.est.header, e = it.r.est, n = e.lines.length, r = e.rooms.length || Object.keys(e.lines.reduce(function(o, l){ o[l.room] = 1; return o; }, {})).length; return [h.insured, h.claimNumber ? 'Claim ' + h.claimNumber : 'no claim number in the file', h.lossAddress, n + ' line' + (n === 1 ? '' : 's') + ' in ' + r + ' room' + (r === 1 ? '' : 's'), canMoney() && e.totals.rcv ? m$(e.totals.rcv) + ' total' : ''].filter(Boolean).join(' · '); }
function close(){ if (OPEN) { OPEN.ov.remove(); var A = OPEN.A; OPEN = null; if (A && A.render) A.render(true); } }
function sheet(A, items, here){
  css(); if (OPEN) OPEN.ov.remove();
  var ov = D.createElement('div'); ov.className = 'xin-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Estimate files'); ov.setAttribute('data-gc-keep', '1');
  var S = OPEN = { ov: ov, A: A, items: items, here: here || null };
  items.forEach(function(it, i){ it.i = i; if (!it.r.ok) return; var h = Object.assign({}, it.r.R && it.r.R.header, it.r.est.header), f = it.found; it.mode = f.claim ? 'claim' : f.clash ? '' : f.ask ? '' : 'new'; it.f = { customer: s(h.insured) || s(f.job && f.job.client) || s(f.lead && (f.lead.name || f.lead.customer)), phone: s(h.insuredPhone) || s(f.job && f.job.clientPhone) || s(f.lead && f.lead.phone), email: s(h.insuredEmail) || s(f.job && f.job.clientEmail) || s(f.lead && f.lead.email), address: s(h.lossAddress) || s(f.job && f.job.address) || s(f.lead && f.lead.address), claimNumber: s(h.claimNumber), carrier: s(h.carrier) || (it.side === 'carrier' ? s(h.company) : ''), lossDate: s(h.dateOfLoss), adjName: s(h.adjusterName) || (it.side === 'carrier' ? s(h.estimator) : ''), adjEmail: s(h.adjusterEmail) || (it.side === 'carrier' ? s(h.estimatorEmail) : ''), adjPhone: s(h.adjusterPhone) || (it.side === 'carrier' ? s(h.estimatorPhone) : ''), loss: lossOf(h.typeOfLoss) }; });
  ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onInput); ov.addEventListener('keydown', function(e){ if (e.key === 'Escape') close(); });
  D.body.appendChild(ov); draw(); var f1 = ov.querySelector('.xin-f button,.xin-f input,.xin-f select'); if (f1) try { f1.focus({ preventScroll: true }); } catch (e) {} return ov;
}
function lossOf(t){ t = low(t); return /water|flood|pipe|leak/.test(t) ? 'water' : /fire|smoke/.test(t) ? 'fire' : /hail/.test(t) ? 'hail' : /wind|tornado/.test(t) ? 'wind' : /storm|tree/.test(t) ? 'storm' : /mold/.test(t) ? 'mold' : ''; }
function draw(){
  var S = OPEN; if (!S) return; var left = S.items.filter(function(x){ return !x.done; }).length;
  S.ov.innerHTML = '<div class="xin"><div class="hd"><div><h2>' + (left ? (S.items.length === 1 ? 'Check this estimate' : left + ' files need a look') : 'All done') + '</h2></div><button class="xin-b x" data-x="close">Close</button></div>' + S.items.map(card).join('') + '</div>';
  S.items.forEach(function(it){ if (!it.done && it.look && it.r.ok) page(it); });
}
function card(it){
  if (it.done) return '<div class="xin-f done" data-i="' + it.i + '"><div class="xin-t">' + esc(it.file.name) + '</div><p>' + esc(it.said) + '</p><div class="xin-row">' + (it.to ? '<button class="xin-b go" data-x="open">Open the claim</button>' : '') + '</div></div>';
  var S = OPEN, h = '<div class="xin-f' + (it.r.ok ? '' : ' bad') + '" data-i="' + it.i + '"><div class="xin-t">' + esc(it.file.name) + '</div>';
  if (!it.r.ok) return h + '<p>' + esc(it.r.sk && it.r.sk.open ? 'This is a floor plan from Xactimate.' + (it.r.sk.claimNumber || it.r.sk.lossAddress ? ' It says ' + [it.r.sk.claimNumber && 'claim ' + it.r.sk.claimNumber, it.r.sk.lossAddress].filter(Boolean).join(', ') + '.' : ' It does not say whose it is.') : it.r.why) + '</p>' + pickHtml(it, it.r.sk && it.r.sk.open ? 'Which claim is it for?' : 'Keep it with which claim?') + (it.err ? '<div class="xin-err" role="alert">' + esc(it.err) + '</div>' : '') + '<div class="xin-row">' + (it.r.kind === 'scan' ? '<button class="xin-b go" data-x="scan">Read the scan (about a minute)</button>' : '') + '<button class="xin-b' + (it.r.sk ? ' go' : '') + '" data-x="keep"' + (it.busy ? ' disabled' : '') + '>' + (it.r.sk && it.r.sk.open ? 'Add it to the claim' : it.r.sk ? 'Keep it on the claim' : 'Keep it in the claim’s documents') + '</button><button class="xin-b" data-x="skip">Skip this file</button></div></div>';
  h += '<p>' + esc(facts(it)) + '</p>';
  if (it.look) return h + lookHtml(it) + '</div>';
  if (!it.side || it.askSide) h += '<h3 style="margin-top:12px">Whose estimate is it?</h3><div class="xin-pick">' + [['carrier', 'The adjuster’s (the insurance company)'], ['final', 'Ours, final'], ['grayco', 'Ours, draft']].map(function(o){ var on = o[0] === 'final' ? it.side === 'grayco' && it.fin : it.side === o[0] && !(o[0] === 'grayco' && it.fin); return '<label class="' + (on ? 'on' : '') + '"><input type="radio" name="side' + it.i + '" data-k="side" value="' + o[0] + '"' + (on ? ' checked' : '') + '><span>' + o[1] + '</span></label>'; }).join('') + '</div>';
  if (it.found.claim) h += '<p>It goes on <b>' + esc(titleOf(it.found.claim)) + '</b>' + (it.found.by === 'the open claim' ? '' : ', found by ' + esc(it.found.by)) + '.</p>';
  else h += pickHtml(it, it.found.clash ? 'The file says claim ' + s(it.r.est.header.claimNumber) + ', but ' + titleOf(S.here) + ' is claim ' + s(S.here.claimNumber) + '. Where does it go?' : it.found.ask ? 'Which claim is it?' : 'No claim has this number or address yet.');
  if (it.mode === 'new') h += formHtml(it);
  return h + (it.err ? '<div class="xin-err" role="alert">' + esc(it.err) + '</div>' : '') + '<div class="xin-row"><button class="xin-b go" data-x="save"' + (it.busy ? ' disabled' : '') + '>' + (it.busy ? 'Saving…' : it.mode === 'new' ? 'Make the claim' + (it.found.job ? '' : ' and the job') : 'Add it to the claim') + '</button><button class="xin-b" data-x="skip">Skip this file</button></div></div>';
}
function pickHtml(it, q){
  var S = OPEN, L = [], seen = {}, add = function(c, why){ if (c && !seen[c.id]) { seen[c.id] = 1; L.push([c.id, titleOf(c), why]); } };
  if (it.found && it.found.claim && !it.r.ok) add(it.found.claim, ''); if (S.here) add(S.here, 'the claim that is open'); if (it.found.other) add(it.found.other, 'claim ' + s(it.found.other.claimNumber)); arr(it.found.ask).forEach(function(x){ add(x.claim, x.why); });
  if (it.to && !seen[it.to]) add(G().get(it.to), 'picked');
  if (it.to && it.mode !== 'new') it.mode = 'claim';
  var opts = arr(G().visible ? G().visible() : G().list()).filter(function(c){ return !seen[c.id]; }).sort(function(a, b){ return low(titleOf(a)) < low(titleOf(b)) ? -1 : 1; });
  return '<h3 style="margin-top:12px">' + esc(q) + '</h3><div class="xin-pick">' + L.map(function(x){ var on = it.mode === 'claim' && it.to === x[0]; return '<label class="' + (on ? 'on' : '') + '"><input type="radio" name="to' + it.i + '" data-k="to" value="' + esc(x[0]) + '"' + (on ? ' checked' : '') + '><span><b>' + esc(x[1]) + '</b>' + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</span></label>'; }).join('') +
    (it.r.ok ? '<label class="' + (it.mode === 'new' ? 'on' : '') + '"><input type="radio" name="to' + it.i + '" data-k="to" value="__new"' + (it.mode === 'new' ? ' checked' : '') + '><span><b>Make a new claim from this file</b>' + (it.found.job ? '<small>on our job ' + esc(s(it.found.job.name)) + ', which has the same address</small>' : it.found.lead ? '<small>from our lead ' + esc(s(it.found.lead.name || it.found.lead.customer)) + '</small>' : '') + '</span></label>' : '') +
    (opts.length ? '<div class="xin-sel">Another claim<select data-k="pick"><option value="">Pick a claim</option>' + opts.map(function(c){ return '<option value="' + esc(c.id) + '">' + esc(titleOf(c)) + (c.claimNumber ? ' · ' + esc(c.claimNumber) : '') + '</option>'; }).join('') + '</select></div>' : '') + '</div>';
}
var LOSS = [['', 'Not said in the file'], ['water', 'Water'], ['fire', 'Fire'], ['storm', 'Storm'], ['wind', 'Wind'], ['hail', 'Hail'], ['mold', 'Mold']];
function formHtml(it){
  var f = it.f, inp = function(k, l, t, w){ var miss = it.err && ((k === 'customer' && !s(f.customer)) || (/^(phone|email)$/.test(k) && !s(f.phone) && !s(f.email))); return '<label class="' + (w ? 'w' : '') + '">' + l + '<input data-f="' + k + '" type="' + (t || 'text') + '" class="' + (miss ? 'miss' : '') + '" value="' + esc(f[k]) + '"></label>'; };
  return '<div class="xin-form">' + inp('customer', 'Customer') + inp('phone', 'Phone', 'tel') + inp('email', 'E-mail', 'email') + inp('claimNumber', 'Claim number') + inp('address', 'Loss address', 'text', true) + inp('carrier', 'Insurance company (staff only)') + inp('lossDate', 'Date of loss', 'date') +
    '<label>Kind of loss<select data-f="loss">' + LOSS.map(function(o){ return '<option value="' + o[0] + '"' + (f.loss === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' + inp('adjName', 'Adjuster') + inp('adjEmail', 'Adjuster’s e-mail', 'email') + inp('adjPhone', 'Adjuster’s phone', 'tel') + '</div>';
}
/* the first file of a report style, or one whose totals do not agree: the page beside what was read */
function lookHtml(it){
  var e = it.r.est, R = it.r.R, M = canMoney(), by = {}, order = [], bad = arr(R.checks).filter(function(c){ return !c.ok; }), good = arr(R.checks).filter(function(c){ return c.ok; }).length;
  e.lines.forEach(function(l){ if (!by[l.room]) { by[l.room] = { n: 0, t: 0 }; order.push(l.room); } by[l.room].n++; by[l.room].t += l.rcv; });
  return '<p><b>' + (known(R) ? 'Some numbers in this file do not agree. Please compare it with the page.' : 'First file in this layout. Compare it with the page once; after that these go in by themselves.') + '</b> Nothing on the claim changes until you say so.</p>' +
    '<div class="xin-look"><div>' + (R.source === 'pdf' ? '<div class="xin-pg"><button class="xin-b" data-x="prev" aria-label="Page before">‹</button><span data-pg></span><button class="xin-b" data-x="next" aria-label="Next page">›</button><button class="xin-b" data-x="big">Bigger</button></div><div class="xin-page"><p style="padding:12px">Loading the page…</p></div>' : '<div class="xin-tbl"><table><thead><tr><th>Line in the file</th><th class="r">Quantity</th>' + (M ? '<th class="r">Total</th>' : '') + '</tr></thead><tbody>' + e.lines.slice(0, 60).map(function(l){ return '<tr><td>' + esc(l.desc) + '</td><td class="r">' + l.qty + ' ' + esc(l.unit) + '</td>' + (M ? '<td class="r">' + m$(l.rcv) + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>' + (e.lines.length > 60 ? '<p>and ' + (e.lines.length - 60) + ' more</p>' : '') + '</div>') + '</div>' +
    '<div><h3>What was read</h3><div class="xin-tbl"><table><thead><tr><th>Room</th><th class="r">Lines</th>' + (M ? '<th class="r">Total</th>' : '') + '</tr></thead><tbody>' + order.map(function(r){ return '<tr><td>' + esc(r) + '</td><td class="r">' + by[r].n + '</td>' + (M ? '<td class="r">' + m$(by[r].t) + '</td>' : '') + '</tr>'; }).join('') + '</tbody><tfoot><tr><td>Whole estimate</td><td class="r">' + e.lines.length + '</td>' + (M ? '<td class="r">' + m$(e.totals.rcv) + '</td>' : '') + '</tr></tfoot></table></div>' +
    (bad.length ? '<ul class="xin-ck">' + bad.slice(0, 5).map(function(c){ return '<li>' + esc(M ? c.text : 'A total does not agree') + (c.page ? ' (page ' + c.page + ')' : '') + '</li>'; }).join('') + '</ul>' : '<p>' + (R.verified ? good + ' printed total' + (good === 1 ? '' : 's') + ' checked against the lines: all agree.' : 'The file prints no totals to check against.') + '</p>') + '</div></div>' +
    '<div class="xin-row"><button class="xin-b go" data-x="right">Looks right</button><button class="xin-b" data-x="wrong">Something is wrong</button><button class="xin-b" data-x="skip">Skip this file</button></div>';
}
function page(it){
  if (it.r.R.source !== 'pdf') return; var S = OPEN, el = S.ov.querySelector('.xin-f[data-i="' + it.i + '"]'), box = el && el.querySelector('.xin-page'), lab = el && el.querySelector('[data-pg]'); if (!box) return;
  if (!it.pg) { var cnt = {}; it.r.est.lines.forEach(function(l){ if (l.page) cnt[l.page] = (cnt[l.page] || 0) + 1; }); it.pg = +Object.keys(cnt).sort(function(a, b){ return cnt[b] - cnt[a] || a - b; })[0] || 1; }
  var n = it.r.R.pages || 1; it.pg = Math.max(1, Math.min(n, it.pg)); lab.textContent = 'Page ' + it.pg + ' of ' + n; box.classList.toggle('big', !!it.big);
  it.doc = it.doc || Promise.all([B4().pdfjs ? B4().pdfjs() : Promise.reject(new Error('no viewer')), it.file.arrayBuffer()]).then(function(a){ if (a[0].__gcLocal) throw new Error('no viewer'); return a[0].getDocument({ data: new Uint8Array(a[1]) }).promise; });
  var want = it.pg; it.doc.then(function(d){ return d.getPage(want); }).then(function(p){ var v = p.getViewport({ scale: 1.6 }), cv = D.createElement('canvas'); cv.width = v.width; cv.height = v.height; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Page ' + want + ' of the file'); return p.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise.then(function(){ if (it.pg === want && box.isConnected) { box.innerHTML = ''; box.appendChild(cv); } }); })
    .catch(function(){ if (box.isConnected) { box.innerHTML = '<p style="padding:12px">The page cannot be shown here. </p>'; var a = D.createElement('a'); a.textContent = 'Open the file beside this window'; a.target = '_blank'; a.rel = 'noopener'; a.style.cssText = 'margin:0 12px;font-weight:700;color:#7a4b00'; a.href = URL.createObjectURL(it.file); box.appendChild(a); } });
}
function itemOf(t){ var f = t.closest && t.closest('.xin-f'); return f ? OPEN.items[+f.getAttribute('data-i')] : null; }
function onInput(e){ var t = e.target, it = itemOf(t), k = t.getAttribute && t.getAttribute('data-f'); if (it && k) it.f[k] = t.value; }
function onChange(e){
  var t = e.target, it = itemOf(t), k = t.getAttribute && t.getAttribute('data-k'); if (!it) return; if (t.getAttribute('data-f')) { it.f[t.getAttribute('data-f')] = t.value; return; } if (!k) return;
  it.err = ''; if (k === 'side') { it.fin = t.value === 'final'; it.side = it.fin ? 'grayco' : t.value; it.askSide = true; } else if (t.value === '__new') { it.mode = 'new'; it.to = ''; } else if (t.value) { it.mode = 'claim'; it.to = t.value; } draw();
}
function onClick(e){
  if (e.target === OPEN.ov) return; var b = e.target.closest && e.target.closest('[data-x]'); if (!b) return; var a = b.getAttribute('data-x'), it = itemOf(b);
  if (a === 'close') return close(); if (!it) return;
  if (a === 'prev' || a === 'next') { it.pg += a === 'next' ? 1 : -1; return page(it); }
  if (a === 'big') { it.big = !it.big; return page(it); }
  if (a === 'skip') { it.done = { skipped: true }; it.said = 'Skipped. Nothing was saved.'; it.to = ''; return after(); }
  if (a === 'open') { var A = OPEN.A, id = it.to; OPEN.ov.remove(); OPEN = null; if (A && A.S) { show(A, it); A.S.screen = 'claim'; A.S.claimId = id; A.render(true); } else W._gcClaims.open({ claimId: id }); return; }
  if (a === 'right') { it.look = false; it.said1 = true; learn(it.r.R); return it.found.claim && it.side ? save(it) : draw(); }
  if (a === 'wrong') { it.look = false; it.r = { ok: false, kind: 'wrong', why: 'These numbers are not used. The file can still be kept with the claim.', R: it.r.R }; return draw(); }
  if (a === 'keep') return keep(it); if (a === 'scan') return scan(it); if (a === 'save') return save(it);
}
function after(){ var S = OPEN; if (!S) return; draw(); var A = S.A; if (A && A.render && S.items.every(function(x){ return x.done; })) { var one = S.items.filter(function(x){ return x.done && !x.done.skipped; }); if (one.length === 1 && S.items.length === 1) { S.ov.remove(); OPEN = null; show(A, one[0]); say(A, one[0].said); } A.render(true); } }
function finish(it, p){ it.busy = true; it.err = ''; draw(); return p.then(function(x){ it.busy = false; it.done = x; it.said = said(x, G().get(it.to)); if (it.fin && x && x.est && W._gcClaimWay) W._gcClaimWay.setFinal(it.to, x.est.id).catch(warn);   /* patch CLAIMWAY: our final one, picked at the upload */ if (it.after) Promise.resolve(it.after(it.to)).catch(warn); after(); return x; }, function(e){ it.busy = false; it.err = s(e && e.message) || 'It could not be saved. Try again.'; draw(); }); }
function save(it){
  if (it.busy) return; if (!it.side) { it.err = 'Is it the adjuster’s estimate or ours?'; return draw(); }
  if (it.mode === 'claim' && (it.to || it.found.claim)) { it.to = it.to || it.found.claim.id; return finish(it, put(it.to, it, it.side)); }
  if (it.mode !== 'new') { it.err = 'Pick the claim, or make a new one.'; return draw(); }
  var f = it.f; if (!s(f.customer)) { it.err = 'Who is the customer?'; return draw(); } if (!s(f.phone) && !s(f.email)) { it.err = 'Add a phone number or an e-mail for the customer. The file has none.'; return draw(); }
  var o = Object.assign({}, f, it.found.job ? { projectId: it.found.job.id } : {}, it.found.lead ? { leadId: it.found.lead.id } : {});
  if (/^insurance$/i.test(role())) o.pm = myName();   /* the insurance project manager who makes it has it */
  return finish(it, B4().quickCreate(o).then(function(c){ it.to = c.id; if (it.found.lead && B4().markLead) B4().markLead(it.found.lead.id, c.projectId); return put(c.id, it, it.side); }));
}
function keep(it){ var id = it.to || (OPEN.here && OPEN.here.id); if (!id) { it.err = 'Pick the claim to keep it with.'; return draw(); } it.to = id; if (it.r.sk) return finish(it, putSketch(id, it, 'person')); return finish(it, put(id, { file: it.file, r: { ok: false, why: it.r.why, R: it.r.R } })); }
/* a scan has no words: the second reader, only when it is set up and only when asked */
function scan(it){
  var id = it.to || (OPEN.here && OPEN.here.id); if (!id) { it.err = 'Pick the claim first.'; return draw(); } it.to = id; it.busy = true; it.err = ''; if (OPEN.A && OPEN.A.busy) OPEN.A.busy('Reading the scan. This takes about a minute…');
  return G().importPdf(id, it.file, function(){}, it.side || 'auto', { scan: true }).then(function(est){ if (OPEN && OPEN.A && OPEN.A.busy) OPEN.A.busy(''); it.busy = false; it.done = { est: est }; it.said = said(it.done, G().get(id)) + ' It came from a scan: compare the totals with the paper.'; after(); }, function(e){ if (OPEN && OPEN.A && OPEN.A.busy) OPEN.A.busy(''); it.busy = false; it.err = /not set|api.?key/i.test(s(e && e.message)) ? 'Scans cannot be read yet: that reader is not switched on. Ask the adjuster for the original PDF.' : s(e && e.message) || 'The scan could not be read.'; draw(); });
}

/* ══ 6. DROP A FILE ANYWHERE on the Insurance tab, a claim or the claim part of a job ════════════ */
var EST = /\.(pdf|xlsx|csv|esx|zip|dxf|skx|sfz)$/i, HINT = null;
function appAt(t){ var r = t && t.closest && t.closest('[data-gcbb]'), l = []; if (!r) return null; try { l = G()._test.apps(); } catch (e) {} return l.filter(function(a){ return a && a.root === r && !a.dead; })[0] || null; }
function ctxOf(A){ var c = null; try { c = A.S.screen === 'claim' || A.S.screen === 'compare' || (A.opts && A.opts.projectId) ? A.cur() : null; } catch (e) {} return { A: A, claimId: c ? c.id : '' }; }
function hasFiles(e){ var t = e.dataTransfer && e.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') >= 0; }
function hint(A){ var x = ctxOf(A), c = x.claimId && G().get(x.claimId); if (HINT) return; css(); HINT = D.createElement('div'); HINT.className = 'xin-drop'; HINT.innerHTML = '<b>' + (c ? 'Drop the estimate on ' + esc(titleOf(c)) : 'Drop estimate files here. Each one finds its claim.') + '</b>'; D.body.appendChild(HINT); }
function unhint(){ if (HINT) { HINT.remove(); HINT = null; } }
function mine(e){ if (!hasFiles(e) || !G() || !allowed()) return null; if (e.target.closest && e.target.closest('input[type=file],[data-ph-drop],.drop,.dropzone')) return null; return appAt(e.target); }
D.addEventListener('dragover', function(e){ var A = mine(e); if (!A) return unhint(); e.preventDefault(); hint(A); }, false);
D.addEventListener('dragleave', function(e){ if (!e.relatedTarget) unhint(); }, false);
D.addEventListener('drop', function(e){ var A = mine(e); unhint(); if (!A || e.defaultPrevented) return; var fs = Array.prototype.slice.call(e.dataTransfer.files || []), est = fs.filter(function(f){ return EST.test(f.name); }); e.preventDefault(); if (!est.length) return say(A, 'Drop the estimate as a PDF, an Excel file or an ESX, or the sketch as a DXF.'); if (est.length < fs.length) say(A, (fs.length - est.length) + ' other file(s) left out: only estimates go in here.'); var sl = e.target.closest && e.target.closest('[data-xside]'); take(est, Object.assign(ctxOf(A), sl ? { side: sl.getAttribute('data-xside') } : {})); }, false);

/* ══ 7. WHAT WAITS: an estimate from the mail that needs one look; a claim just archived (undo) ═══ */
function waiting(A){
  var l = [], c = ctxOf(A).claimId; try { (c ? [G().get(c)] : arr(G().visible ? G().visible() : G().list())).forEach(function(x){ arr(x && x.estIn).forEach(function(q){ if (q && q.status === 'wait') l.push(Object.assign({ claimId: x.id, claim: titleOf(x) }, q)); }); }); } catch (e) { warn(e); } return l;
}
function bytes(ref){ return Promise.resolve(typeof W._gcFileBlob === 'function' ? W._gcFileBlob(ref) : Promise.resolve(W._gcFileUrl(ref)).then(function(u){ return W.fetch(u); }).then(function(r){ return r.blob(); })); }
function lookAt(A){
  var l = waiting(A); if (!l.length) return; if (A.busy) A.busy('Opening ' + (l.length === 1 ? l[0].name : l.length + ' files') + '…');
  return l.slice(0, 8).reduce(function(p, q){ return p.then(function(o){ return bytes(q.ref).then(function(b){ var f = new File([b], q.name, { type: q.type || b.type }); return read(f).then(function(r){ var c = G().get(q.claimId); var ot = q.pick ? arr(G().listAll()).filter(function(y){ return (s(y.projectId) && s(y.projectId) === s(c && c.projectId)) || (s(y.leadId) && s(y.leadId) === s(c && c.leadId)); }) : [];   /* two claims on one job: the person says which */
    if (ot.length > 1) { o.push({ file: f, r: r, q: q, found: { ask: ot.map(function(y){ return { claim: y, why: s(y.claimNumber) ? 'claim ' + s(y.claimNumber) : 'no claim number yet' }; }) }, to: '', side: q.side, look: r.ok && !clear(r.R) }); return o; }
    o.push({ file: f, r: r, q: q, found: { claim: c, by: q.via === 'files' ? 'the job’s Files' : 'the e-mail from ' + (q.from || 'claims@') }, to: q.claimId, side: q.side, look: r.ok && !clear(r.R) }); return o; }); }, function(){ o.push({ file: { name: q.name, size: 0 }, r: { ok: false, kind: 'gone', why: 'The file could not be opened just now. Try again in a minute.' }, q: q, found: { claim: G().get(q.claimId) }, to: q.claimId }); return o; }); }); }, Promise.resolve([]))
    .then(function(items){ if (A.busy) A.busy(''); sheet(A, items, G().get(l[0].claimId)); });
}
var SET = {};
function from2(l){ var f = l.filter(function(q){ return q.via === 'files'; }).length; return !f ? 'came by e-mail' : f === l.length ? (f === 1 ? 'is in the Files' : 'are in the Files') : 'came in'; }
function bars(A){
  if (!A || !A.root || !A.S || !allowed()) return; var hd = A.root.querySelector('.gcbb-hd'); if (!hd) return; Array.prototype.forEach.call(A.root.querySelectorAll('.xin-bar'), function(n){ n.remove(); });
  var add = function(html){ css(); var d = D.createElement('div'); d.className = 'xin-bar'; d.innerHTML = html; hd.parentNode.insertBefore(d, hd.nextSibling); return d; }, u = A.S.undo;
  if (A.S.screen === 'board' || A.S.screen === 'settings') try { folderBar(A, add); } catch (e) { warn(e); }
  if (u) { var b = add('<span><b>' + esc(u.name) + '</b> is archived. Nothing was deleted.</span><button class="xin-b">Undo</button><button class="xin-b">Close</button>'), bs = b.querySelectorAll('button'); bs[0].onclick = function(){ A.S.undo = null; G().update(u.id, function(c){ c.deleted = false; c.restoredAt = nowIso(); c.restoredBy = myName(); }).then(function(){ A.S.screen = 'claim'; A.S.claimId = u.id; A.render(true); }); }; bs[1].onclick = function(){ A.S.undo = null; b.remove(); }; }
  var lk = A.S.screen === 'claim' ? lockedSketch(G().get(ctxOf(A).claimId)) : null; if (lk) add('<span><b>' + esc(lk.name) + '</b> is kept on the claim. ' + esc(lk.say) + '</span><button class="xin-b">OK</button>').querySelector('button').onclick = function(){ G().update(ctxOf(A).claimId, function(c){ arr(c.sketches).forEach(function(x){ if (x.id === lk.id) { x.seen = nowIso(); x.updatedAt = nowIso(); } }); }).then(function(){ A.render(true); }); };
  if (A.S.screen === 'claim' && G().settle) { var oc = G().get(ctxOf(A).claimId); arr(oc && oc.estimates).forEach(function(x){ if (x && x.server && x.via === 'files' && !x.settled && !x.deleted && !SET[x.id]) { SET[x.id] = 1; Promise.resolve(G().settle(oc.id, x.id)).then(function(){ A.render(true); }).catch(warn); } }); }   /* filed out of the Files by the server: the page does its own part once, as for an e-mail */
  if (A.S.screen !== 'board' && A.S.screen !== 'claim') return; var w = waiting(A); if (!w.length) return;
  add('<span><b>' + (w.length === 1 ? (w[0].sketch ? 'A sketch ' + from2(w) : 'An estimate ' + from2(w)) : w.length + ' estimates ' + from2(w)) + '</b> ' + esc(w.length === 1 ? 'for ' + w[0].claim + ': ' + w[0].name : 'and need a look') + '. ' + (w.length === 1 && w[0].sketch ? esc(w[0].why) : 'Its numbers are not used yet.') + '</span><button class="xin-b go">Look at ' + (w.length === 1 ? 'it' : 'them') + '</button>').querySelector('button').onclick = function(){ lookAt(A); };
}

/* ══ 8. MY XACTIMATE FOLDER ════════════════════════════════════════════════════════════════════════
   Chrome / Edge on a computer: the person picks the folder Xactimate saves its PDFs to, once. While the CRM is open, this computer looks into that
   folder (nothing goes to the cloud for that) and a new estimate goes to its claim by itself; one that is not clear waits in a bar on the Insurance
   tab. Only PDF, Excel, CSV and ESX in that one folder, only reading, only for the person who picked it. */
var FEXT = /\.(pdf|xlsx|csv|esx|dxf|skx|sfz)$/i, FO = { rec: null, on: false, need: false, busy: false, wait: [], t: null }, NOFOLD = 'gc_xin_nofolder';
function me(){ try { return low(W.__GC_AUTH__ && W.__GC_AUTH__.email()); } catch (e) { return ''; } }
function canFold(){ return typeof W.showDirectoryPicker === 'function' && !!W.indexedDB; }
function idb(rec){ return new Promise(function(res){ try { var q = W.indexedDB.open('gc_xactfolder', 1); q.onupgradeneeded = function(){ q.result.createObjectStore('kv'); }; q.onerror = function(){ res(null); };
  q.onblocked = function(){ res(null); }; q.onsuccess = function(){ try { var d = q.result, tx = d.transaction('kv', rec === undefined ? 'readonly' : 'readwrite'), st = tx.objectStore('kv'), g = null; if (rec === undefined) g = st.get('dir'); else if (rec === null) st.delete('dir'); else st.put(rec, 'dir'); tx.oncomplete = function(){ d.close(); res(g ? g.result || null : true); }; tx.onerror = tx.onabort = function(){ d.close(); res(null); }; } catch (e) { try { d.close(); } catch (x) {} res(null); } }; } catch (e) { res(null); } }); }
function fkey(f){ return f.name + '|' + f.size + '|' + f.lastModified; }
function filesIn(dir){ var out = [], it = dir.values(); return (function next(){ return it.next().then(function(x){ if (x.done || out.length >= 1500) return out; var h = x.value; if (h.kind !== 'file' || !FEXT.test(h.name) || /^[~.]/.test(h.name)) return next(); return h.getFile().then(function(f){ out.push(f); }, function(){}).then(next); }); })(); }
function redraw(){ try { G()._test.apps().forEach(bars); } catch (e) {} }
function pickFolder(){
  return W.showDirectoryPicker({ id: 'xactimate', mode: 'read' }).then(function(dir){ return filesIn(dir).then(function(fs){
    var seen = {}, day = Date.now() - 864e5, fresh = 0; fs.forEach(function(f){ if (f.lastModified < day) seen[fkey(f)] = 1; else fresh++; });   /* what lay there before stays there; what was saved since yesterday comes in */
    FO.rec = { dir: dir, name: dir.name, by: me(), at: nowIso(), seen: seen }; FO.on = true; FO.need = false; try { W.localStorage.removeItem(NOFOLD); } catch (e) {}
    return idb(FO.rec).then(function(){ say(app(), 'New estimates in "' + dir.name + '" come in by themselves now.'); redraw(); look(); });
  }); }).catch(function(e){ if (e && e.name !== 'AbortError') { warn(e); say(app(), 'The folder could not be opened. Pick another one.'); } });
}
function app(){ try { var l = G()._test.apps().filter(function(a){ return a && !a.dead; }); return l[l.length - 1] || null; } catch (e) { return null; } }
function allowFolder(){ return FO.rec.dir.requestPermission({ mode: 'read' }).then(function(p){ FO.on = p === 'granted'; FO.need = !FO.on; redraw(); if (FO.on) look(); }).catch(warn); }
function stopFolder(){ FO.rec = null; FO.on = FO.need = false; FO.wait = []; return idb(null).then(redraw); }
function look(){
  if (!FO.on || !FO.rec || FO.busy || FO.rec.by !== me() || !allowed() || !G() || !RD() || !G().listAll().length && !projects().length) return Promise.resolve(); FO.busy = true;
  return filesIn(FO.rec.dir).then(function(fs){
    var n = fs.filter(function(f){ return !FO.rec.seen[fkey(f)] && Date.now() - f.lastModified > 4000; }).slice(0, 10); if (!n.length) return null;   /* four seconds: Xactimate may still be writing it */
    return take(n, { quiet: true, A: null }).then(function(x){ if (!x) return; n.forEach(function(f){ FO.rec.seen[fkey(f)] = 1; });
      x.asked.forEach(function(it){ if (it.r.ok || it.r.sk || it.r.kind === 'scan' || /\.esx$/i.test(it.file.name)) FO.wait.push(it.file); });   /* a letter or a photo report in that folder is left alone */
      return idb(FO.rec).then(function(){ if (x.done.length) { var A = app(); if (A && A.S.screen !== 'new') A.render(true); } redraw(); }); });
  }).catch(function(e){ if (e && /NotAllowed|NotFound/.test(e.name)) { FO.on = false; FO.need = true; redraw(); } else warn(e); }).then(function(){ FO.busy = false; });
}
function startFolder(){ if (!canFold()) return; idb().then(function(rec){ if (!rec || !rec.dir || rec.by !== me()) return; FO.rec = rec; return rec.dir.queryPermission({ mode: 'read' }).then(function(p){ FO.on = p === 'granted'; FO.need = !FO.on; redraw(); }); }).catch(warn); if (!FO.t) FO.t = setInterval(function(){ if (!D.hidden) look(); }, 20000);   /* this computer's own folder, never the cloud */ }
function folderBar(A, add){
  if (!canFold() || (A.opts && A.opts.projectId)) return; var no = ''; try { no = W.localStorage.getItem(NOFOLD); } catch (e) {} var b, bs;
  if (FO.wait.length) { b = add('<span><b>' + (FO.wait.length === 1 ? 'A new estimate' : FO.wait.length + ' new estimates') + '</b> in your folder ' + (FO.wait.length === 1 ? 'needs' : 'need') + ' one look: ' + esc(FO.wait.slice(0, 3).map(function(f){ return f.name; }).join(', ')) + '.</span><button class="xin-b go">Look at ' + (FO.wait.length === 1 ? 'it' : 'them') + '</button>'); b.querySelector('button').onclick = function(){ var l = FO.wait; FO.wait = []; take(l, { A: A }); }; }
  if (FO.need && FO.rec) { b = add('<span>The browser asks again before the CRM may read your folder <b>' + esc(FO.rec.name) + '</b>.</span><button class="xin-b go">Allow</button>'); b.querySelector('button').onclick = allowFolder; }
  else if (A.S.screen === 'settings') { b = add(FO.rec ? '<span>New estimates saved in your folder <b>' + esc(FO.rec.name) + '</b> come in by themselves while the CRM is open on this computer.</span><button class="xin-b">Pick another folder</button><button class="xin-b">Stop</button>' : '<span><b>My Xactimate folder.</b> Save your estimates to one folder and they come in by themselves while the CRM is open on this computer.</span><button class="xin-b go">Pick the folder</button>'); bs = b.querySelectorAll('button'); bs[0].onclick = pickFolder; if (bs[1]) bs[1].onclick = stopFolder; }
  else if (!FO.rec && !no && A.S.screen === 'board') { b = add('<span><b>No more uploading:</b> save your Xactimate PDFs to one folder and they go to their claims by themselves.</span><button class="xin-b go">Pick the folder</button><button class="xin-b">Not now</button>'); bs = b.querySelectorAll('button'); bs[0].onclick = pickFolder; bs[1].onclick = function(){ try { W.localStorage.setItem(NOFOLD, '1'); } catch (e) {} b.remove(); say(A, 'You find it later under Integrations.'); }; }
}
setTimeout(startFolder, 6000);

var AR0 = W._gcbbAfterRender; W._gcbbAfterRender = function(A){ if (AR0) AR0.apply(this, arguments); try { bars(A); changed('gc_claims'); } catch (e) { warn(e); } };
try { G() && G()._test.apps().forEach(bars); } catch (e) {}

W._gcXactIn = { read: read, changed: changed, marks: marks, putSketch: putSketch, addSketch: addSketch, proofOf: proofOf, toEst: toEst, take: take, find: find, known: known, clear: clear, learn: learn, layouts: layouts, ctxOf: ctxOf, undo: undoVersion, close: close, sameAddr: sameAddr, sameName: sameName, waiting: waiting, bytes: bytes, state: function(){ return OPEN; }, folder: { state: FO, look: look, start: startFolder, stop: stopFolder } };
})(window, document);
