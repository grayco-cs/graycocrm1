/* ============================================================================
   GrayCo — 🧊 3D DESIGN on the customer's portal (patch PORTAL3D, owner 12/23: "3d designs should be in portal if there is one made … we need
   to be able to attach the pdf or attach the html so they can use the rendering … If there isn't one don't show the button").
   One place on the job: the 🏠 Portal card → 🧊. Add a design (an .html page, a PDF, a picture), use one that is already in the job's documents,
   show or take off the plan builder's model, and 👁 See it exactly as the customer does. Taking off never deletes the file.
   Rules and the customer's cut-down model: /design3d-core.js (the server uses the same file). An attached page runs only in the closed box of
   /design3d-view.js — never as the CRM. Nobody is texted, e-mailed or pushed by anything here. No timers.
   API: window._gcDesign3D = { open(pid), isOne(doc), on(doc), tick(pid, doc, on) } — copy of tools/portal3d_crm.js, word for word.
   ============================================================================ */
(function(W){
'use strict';
if (W.__GC_PATCH_PORTAL3D__) return; W.__GC_PATCH_PORTAL3D__ = 1;
var D = W.document, ID = 'gc-d3-sheet';
function s(v){ return v == null ? '' : String(v).trim(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function P(){ return W._gcPortal && W._gcPortal.d3 || null; }
function now(){ return new Date().toISOString(); }
var LOADED = {};
function lib(src, name){ if (W[name]) return Promise.resolve(W[name]); return LOADED[src] = LOADED[src] || new Promise(function(res, rej){ var e = D.createElement('script'); e.src = src; e.onload = function(){ W[name] ? res(W[name]) : rej(new Error(src)); }; e.onerror = function(){ delete LOADED[src]; rej(new Error('could not load')); }; D.head.appendChild(e); }); }
function core(){ return lib('/design3d-core.js', 'GCDesign3DCore'); }
function viewer(){ return lib('/design3d-view.js', 'GCDesign3D'); }

/* an .html page somebody attached — not one of the CRM's own papers (proposals, templates, estimates, material lists, completion packets) */
function htmlFile(d){ return !!d && (/html/i.test(s(d.type || d.mime)) || /\.html?$/i.test(s(d.name)) || /\.html?$/i.test(s(d.ref))); }
function made(d){ return !!(d.fromTemplate || d.completionPacket || d.estimateId || d.estId || d.materialList || d.scopeDoc || d.editHtml || d.sentForSignature || d.generated || d.content || /^(DOC_EST_|matlist)/i.test(s(d.id)) || /— Proposal\.html$/.test(s(d.name)) || (s(d.source) && !/upload|portal|drop|3d/i.test(s(d.source)))); }
function isOne(d){ return !!d && ((d.design3d && d.design3d.on === true) || (htmlFile(d) && !made(d))); }
function on(d){ return !!(d && d.design3d && d.design3d.on === true); }

function set(q, v){ q.design3d = Object.assign({}, q.design3d, { on: v, at: now(), by: P().me() }); q.portalShare = false; q.portalLive = false; q.hideFromSubs = true; }
/* put a document of the job on the portal as the 3D design, or take it off (the file stays) */
function mark(pid, d, v){
  var pr = Promise.resolve();
  if (v && !d.ref && /^data:/.test(s(d.data)) && typeof W._gcStoreFile === 'function') pr = W._gcStoreFile(d.data, { kind: 'doc', pid: pid, name: d.name }).then(function(m){ if (m && m.ref) d.ref = m.ref; });
  return pr.then(function(){
    if (v && !d.ref) throw new Error('its file is not in the CRM’s file storage');
    return P().saveDoc(d.id, function(q){ set(q, v); if (d.ref && !q.ref) q.ref = d.ref; });
  });
}
/* the tick boxes of 📄 What the customer sees: an attached page is a 3D design there too */
function tick(pid, d, v){ return mark(pid, d, v).then(function(){ P().toast(v ? 'The customer has a 3D design button now.' : 'Taken off the portal. The file is kept.'); return true; }); }

function plans(){ return Promise.resolve(W.idbGet ? W.idbGet('gc_pb_plans') : null).catch(function(){ return null; }).then(function(l){ l = arr(l); return l.length || !(W._gcPBEST && W._gcPBEST.plans) ? l : W._gcPBEST.plans().catch(function(){ return []; }); }); }
function idsOf(p){
  var L = arr(W._crm && W._crm.leads), pid = s(p.id), out = [pid], add = function(v){ v = s(v); if (v && out.indexOf(v) < 0) out.push(v); };
  ['leadId', 'fromLeadId', 'fromLead', 'convertedFrom'].forEach(function(k){ if (typeof p[k] !== 'object') add(p[k]); });
  L.forEach(function(l){ if (l && l.deleted !== true && ['projectId', 'pid', 'fromProjectId', 'convertedTo', 'jobId'].some(function(k){ return s(l[k]) === pid; })) add(l.id); });
  return out;
}
function who(e){ var u = arr(W._crm && W._crm.users).filter(function(x){ return x && s(x.email).toLowerCase() === s(e).toLowerCase(); })[0]; return s(u && u.name) || s(e).split('@')[0] || 'staff'; }
function day(v){ var t = Date.parse(v); return t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''; }
var B = 'min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #b9b4a8;background:#fff;color:#1d1d1f;font:700 14px Inter,-apple-system,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px';
var GOLDB = B.replace('1px solid #b9b4a8;background:#fff', '1px solid #D4A017;background:#D4A017');
function btn(a, id, label, gold){ return '<button type="button" data-d3a="' + a + '" data-id="' + esc(id) + '" style="' + (gold ? GOLDB : B) + '">' + label + '</button>'; }
function row(icon, name, sub, isOn, btns){
  return '<div data-d3row="1" style="border-top:1px solid #EFEAE0;padding:12px 0;display:flex;flex-direction:column;gap:8px"><div style="display:flex;gap:10px;align-items:center"><span style="font-size:20px" aria-hidden="true">' + icon + '</span><span style="flex:1;min-width:0"><b style="display:block;font-size:15px;overflow-wrap:anywhere">' + esc(name) + '</b><span style="font-size:13px;color:#5b5a56">' + esc(sub) + '</span></span>' +
    (isOn == null ? '' : '<span style="font-size:13px;font-weight:700;white-space:nowrap;color:' + (isOn ? '#1D5E2C' : '#6b6a66') + '">' + (isOn ? '✓ Customer sees it' : 'Not on the portal') + '</span>') + '</div><div style="display:flex;gap:8px;flex-wrap:wrap">' + btns + '</div></div>';
}
var ICON = { html: '🧊', pdf: '📄', image: '🖼' }, KIND = { html: 'They can turn it and use it', pdf: 'PDF', image: 'Picture' };

function open(pid, note){
  pid = s(pid); var A = P(); if (!A) return; var p = A.proj(pid); if (!p) return;
  if (!(W._gcPortalEd && W._gcPortalEd.can(pid))) { A.toast('Only the job’s PM, the office or an admin changes what the customer sees.', '#92400e'); return; }
  var sh = A.sheet(ID, '🧊 3D design'), C = null, S = { docs: [], pick: null, model: null, srv: null };
  sh.ov.setAttribute('data-gc-keep', '1'); sh.body.innerHTML = '<div style="padding:16px 0;color:#5b5a56">Looking…</div>';
  function msg(t, bad){ var m = sh.body.querySelector('#gc-d3-msg'); if (m) { m.textContent = t || ''; m.style.color = bad ? '#b91c1c' : '#5b5a56'; } }
  function load(){
    p = A.proj(pid) || p;
    return Promise.all([A.jobDocs(pid), plans(), S.srv ? S.srv : A.api({ action: 'design-state', projectId: pid }).then(function(r){ return r.ok ? r.data : { off: true }; })]).then(function(r){
      S.docs = r[0]; S.srv = r[2]; var ids = idsOf(p), gc = S.srv.off ? true : !!S.srv.gc, k = C.pick(p, r[1], ids, { gc: gc });
      S.pick = k; S.model = k.plan;
      if (k.why === 'auto' && !S.srv.off && S.srv.plan !== s(k.plan.id)) S.model = null;   /* the customer's page has the last word */
      paint();
    });
  }
  function paint(){
    var des = S.docs.filter(function(d){ return d.design3d; }).sort(function(a, b){ return s(a.design3d.at) < s(b.design3d.at) ? 1 : -1; }), any = des.some(on) || !!S.model;
    var cand = S.docs.filter(function(d){ return !d.design3d && !made(d) && (htmlFile(d) || (C.kindOf(d) && /\b3d\b|render/i.test(s(d.name) + ' ' + s(d.cat)))); }).slice(0, 12);
    var h = '<div style="font-size:14px;color:#5b5a56;margin-bottom:12px" data-d3-state="' + (any ? '1' : '0') + '">' + (S.srv.hidden ? 'Plans are turned off for this customer in the portal settings, so they do not see a 3D design.' : any ? 'The customer has a “3D design” button in their portal.' : 'Nothing here yet, so the customer sees no 3D design button.') + '</div>' +
      '<label style="' + GOLDB + ';width:100%;min-height:50px;box-sizing:border-box;font-size:16px">＋ Add 3D design<input type="file" id="gc-d3-up" data-bp-pick="1" accept=".html,.htm,.pdf,.png,.jpg,.jpeg,.webp,text/html,application/pdf,image/*" style="display:none"></label>' +
      '<div id="gc-d3-msg" role="status" style="font-size:13px;color:#5b5a56;margin:8px 0 10px">A 3D page (.html), a PDF or a picture, up to ' + C.MAX_MB + ' MB.</div>';
    h += des.map(function(d){ var k = C.kindOf(d); return row(ICON[k] || '📄', C.title(d), KIND[k] || '', on(d), btn('see', d.id, '👁 See it') + (on(d) ? btn('off', d.id, 'Take off the portal') : btn('on', d.id, 'Put on the portal', true))); }).join('');
    var x = S.pick && S.pick.last; if (x) { var auto = !C.personMade(x);
      h += row('📐', 'Plan builder 3D model', (auto ? 'Automatic draft. Look at it before a customer does.' : 'Saved by ' + who(x.by) + (day(x.updatedAt || x.savedAt) ? ' · ' + day(x.updatedAt || x.savedAt) : '')) + ' · No prices or notes go with it.', S.srv.off && S.pick.why === 'gc' ? null : !!S.model,
        btn('mseen', x.id, '👁 See it') + (S.model ? btn('moff', x.id, 'Take off the portal') : btn('mon', x.id, 'Put on the portal', true))); }
    if (cand.length) h += '<div style="font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px">ALREADY IN THIS JOB’S DOCUMENTS</div>' + cand.map(function(d){ var k = C.kindOf(d); return row(ICON[k] || '📄', d.name || 'File', s(d.cat), null, btn('see', d.id, '👁 See it') + btn('on', d.id, 'Use as the 3D design', true)); }).join('');
    sh.body.innerHTML = h; if (note) { msg(note.t, note.bad); note = null; }
    sh.body.querySelector('#gc-d3-up').onchange = function(){ var f = this.files && this.files[0]; this.value = ''; if (f) add(f); };
  }
  function add(f){
    var k = C.kindOf({ name: f.name, type: f.type }); if (!k) return msg('“' + f.name + '” is not a 3D page (.html), a PDF or a picture.', true);
    var big = C.tooBig(f.size); if (big) return msg(big, true);
    if (typeof W._gcStoreFile !== 'function') return msg('File storage is not ready. Try again in a moment.', true);
    msg('Saving “' + f.name + '”…');
    (k === 'html' ? f.text() : Promise.resolve('')).then(function(t){
      var miss = k === 'html' ? C.missingParts(t) : [];
      return W._gcStoreFile(f, { kind: 'doc', pid: pid, name: f.name }).then(function(m){
        if (!m || !m.ref) throw new Error('no reference'); var t0 = now();
        return A.addJobDoc({ id: 'd3_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pid: pid, name: f.name, cat: '3D design', type: m.type || f.type || '', size: m.size || f.size, ref: m.ref, hash: m.hash || '', uploaded: t0.slice(0, 10), uploadedAt: t0, by: A.me(),
          design3d: { on: true, at: t0, by: A.me() }, portalShare: false, hideFromSubs: true, source: '3d-design-upload', savedAt: t0, updatedAt: t0 });
      }).then(function(){
        note = miss.length ? { bad: true, t: 'Added, but this page needs files that did not come with it (' + miss.join(', ') + '). Tap See it. If parts are missing, save it again as one single file.' } : { t: 'Added. The customer has a 3D design button now.' };
        return load();
      });
    }).catch(function(e){ msg('Could not save “' + f.name + '” (' + (e && e.message || e) + ').', true); });
  }
  function see(d){ var k = C.kindOf(d); viewer().then(function(V){ V.open({ kind: k, title: C.title(d), load: function(){ return d.ref ? W._gcFileBlob(d.ref).then(function(b){ return { blob: b }; }) : W.fetch(d.data).then(function(r){ return r.blob(); }).then(function(b){ return { blob: b }; }); } }); }).catch(function(){ msg('The 3D window could not load. Check the internet and try again.', true); }); }
  function seeModel(x){ viewer().then(function(V){ V.open({ kind: 'model', title: '3D model', load: function(){ return Promise.resolve({ model: C.forCustomer(x.data) }); } }); }).catch(function(){ msg('The 3D window could not load. Check the internet and try again.', true); }); }
  sh.body.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-d3a]') : null; if (!b) return;
    var a = b.getAttribute('data-d3a'), id = b.getAttribute('data-id'), d = S.docs.filter(function(x){ return s(x.id) === id; })[0], x = S.pick && S.pick.last;
    if (a === 'see' && d) return see(d);
    if (a === 'mseen' && x) return seeModel(x);
    b.disabled = true;
    var go = (a === 'on' || a === 'off') && d ? mark(pid, d, a === 'on')
      : (a === 'mon' || a === 'moff') && x ? A.saveProject(pid, function(q){ q.design3dPlan = { mode: a === 'mon' ? 'on' : 'off', id: s(x.id), at: now(), by: A.me() }; }) : null;
    if (!go) { b.disabled = false; return; }
    go.then(function(){ note = { t: /on$/.test(a) ? 'The customer has a 3D design button now.' : 'Taken off the portal. The file is kept.' }; return load(); }).catch(function(er){ b.disabled = false; msg('Could not save it (' + (er && er.message || er) + ').', true); });
  });
  return core().then(function(c){ C = c; return load(); }).catch(function(){ sh.body.innerHTML = '<div role="status" style="padding:16px 0;color:#b91c1c">This could not load. Check the internet and open it again.</div>'; });
}

/* a 3D design opened from the job's documents turns here too (the plain file viewer never runs a page's scripts, so it was a blank page) */
function hook(){
  var V = W._gcViewer; if (!V || typeof V.open !== 'function' || V.open.__d3) return; var o0 = V.open;
  V.open = function(o){
    var ref = s(o && o.ref), d = ref && arr((W._crm && W._crm.projectDocs) || W._gcProjectDocs).filter(function(x){ return x && s(x.ref) === ref && x.design3d && htmlFile(x); })[0];
    if (!d) return o0.apply(V, arguments);
    viewer().then(function(G){ G.open({ kind: 'html', title: s(d.name).replace(/\.html?$/i, ''), load: function(){ return W._gcFileBlob(ref).then(function(b){ return { blob: b }; }); } }); }, function(){ o0.call(V, o); });
  };
  V.open.__d3 = true;
}
hook();
W._gcDesign3D = { open: open, isOne: isOne, on: on, tick: tick };
})(window);
