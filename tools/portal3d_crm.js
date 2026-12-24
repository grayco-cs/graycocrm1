/* ============================================================================
   GrayCo — 🧊 3D DESIGN on the customer's portal (patch PORTAL3D, owner 12/23: "3d designs should be in portal if there is one made … we need
   to be able to attach the pdf or attach the html so they can use the rendering … If there isn't one don't show the button").
   One place on the job: the 🏠 Portal card → 🧊. Add a design (an .html page, a PDF, a picture), use one that is already in the job's documents,
   show or take off the plan builder's model, and 👁 See it exactly as the customer does. Taking off never deletes the file.
   patch ROOMDESIGN: "Let the customer choose" (off until staff turn it on): which parts they may choose, lock it, what they sent (every version is
   kept), "See what they picked" and "Use these choices" (opens the plan with them as a new look; ours stays).
   Rules and the customer's cut-down model: /design3d-core.js (the server uses the same file). An attached page runs only in the closed box of
   /design3d-view.js — never as the CRM. Nobody is texted, e-mailed or pushed by anything here. No timers.
   API: window._gcDesign3D = { open(pid), isOne(doc), on(doc), tick(pid, doc, on), pages } (pages: PlanBuilder's customer pages, patch ATTICPLAN) — copy of tools/portal3d_crm.js, word for word.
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
function isOne(d){ return !!d && d.archived !== true && ((d.design3d && d.design3d.on === true) || (htmlFile(d) && !made(d))); }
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

/* patch ROOMDESIGN: what a customer may choose, in plain words (the same groups as planbuilder/js/roomchoices.js) */
var GR = [['style', 'Whole styles'], ['cab', 'Cabinets and handles'], ['counter', 'Counters'], ['tile', 'Backsplash and tile'], ['floor', 'Floor'], ['paint', 'Wall color'], ['metal', 'Metal, faucets and lights'], ['fix', 'Sink, vanity, tub, toilet, mirror, shower glass'], ['app', 'Appliances and hood'], ['own', 'Their own colors, pictures and products']];
function hasRoom(x){ return !!x && arr(x.data && x.data.levels).some(function(l){ return arr(l && l.runs).length || arr(l && l.items).some(function(i){ return /^rd-(van|ped|tub|shower|wc)/.test(s(i && i.productId)); }); }); }
function when(v){ var t = Date.parse(v); return t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; }
function planUrl(x, pid, id){ return '/planbuilder/?plan=' + encodeURIComponent(s(x.id)) + '&job=' + encodeURIComponent(pid) + '&view=split&choice=' + encodeURIComponent(id); }

function open(pid, note){
  pid = s(pid); var A = P(); if (!A) return; var p = A.proj(pid); if (!p) return;
  if (!(W._gcPortalEd && W._gcPortalEd.can(pid))) { A.toast('Only the job’s PM, the office or an admin changes what the customer sees.', '#92400e'); return; }
  var sh = A.sheet(ID, '🧊 3D design'), C = null, S = { docs: [], all: [], pick: null, model: null, srv: null, plan: null, got: null };
  sh.ov.setAttribute('data-gc-keep', '1'); sh.body.innerHTML = '<div style="padding:16px 0;color:#5b5a56">Looking…</div>';
  function msg(t, bad){ var m = sh.body.querySelector('#gc-d3-msg'); if (m) { m.textContent = t || ''; m.style.color = bad ? '#b91c1c' : '#5b5a56'; } }
  function load(){
    p = A.proj(pid) || p;
    return Promise.all([docsAll(p), plans(), S.srv ? S.srv : A.api({ action: 'design-state', projectId: pid }).then(function(r){ return r.ok ? r.data : { off: true }; })]).then(function(r){
      S.docs = r[0]; S.srv = r[2]; var ids = idsOf(p); S.all = arr(r[1]).filter(function(q){ return q && !q.archived && s(q.pid) && ids.indexOf(s(q.pid)) >= 0; }).sort(function(a, b){ return s(b.updatedAt).localeCompare(s(a.updatedAt)); }); var gc = S.srv.off ? true : !!S.srv.gc, k = C.pick(p, r[1], ids, { gc: gc, pages: C.pagesOn(S.docs) });
      S.pick = k; S.model = k.plan;
      if (k.why === 'auto' && !S.srv.off && S.srv.plan !== s(k.plan.id)) S.model = null;   /* the customer's page has the last word */
      var ch = p.design3dPlan && p.design3dPlan.choose; S.plan = (ch && C.plansOf(r[1], ids).filter(function(x){ return s(x.id) === s(ch.planId); })[0]) || k.last; if (!hasRoom(S.plan)) S.plan = null;
      if (S.plan && ch && !S.got && !S.srv.off) A.api({ action: 'design-picks', projectId: pid, planId: s(S.plan.id) }).then(function(q){ S.got = q.ok ? q.data : { off: true }; choosing(); });
      paint();
    });
  }
  /* patch ROOMDESIGN: "Let the customer choose" */
  function choosing(){
    var box = sh.body.querySelector('#gc-d3-ch'), x = S.plan; if (!box || !x) return; var ch = (p.design3dPlan && p.design3dPlan.choose) || {}, on1 = !!C.chooseOf(p), al = arr(ch.allow), chk = function(id, t, v, big){ return '<label style="display:flex;gap:10px;align-items:center;min-height:' + (big ? 48 : 40) + 'px;font-size:' + (big ? 16 : 14) + 'px;' + (big ? 'font-weight:700;' : '') + 'cursor:pointer"><input type="checkbox" data-d3c="' + id + '"' + (v ? ' checked' : '') + ' style="width:20px;height:20px;accent-color:#D4A017;flex:none">' + esc(t) + '</label>'; };
    var h = '<div style="font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px">CUSTOMER CHOICES</div>' + chk('on', 'Let the customer choose', on1, true) + '<div style="font-size:13px;color:#5b5a56;margin:0 0 6px">They open their room in 3D, pick styles and colors, and send you what they like. Walls and sizes stay as you drew them. No prices show.</div>';
    if (on1) { h += '<details' + (S.dopen ? ' open' : '') + ' style="border-top:1px solid #EFEAE0;padding:6px 0"><summary style="min-height:40px;display:flex;align-items:center;cursor:pointer;font-weight:700;font-size:14px">What they may choose ▾</summary>' + GR.map(function(g){ return chk(g[0], g[1], !al.length || al.indexOf(g[0]) >= 0); }).join('') + '</details>' + chk('lock', 'Lock their choices (they can look, not change)', ch.locked === true); }
    var G = S.got, L = G && !G.off ? arr(G.sent).slice().reverse() : []; if (L.length) h += L.map(function(q){ return row('🎨', (q.name || 'Their choices') + ' · version ' + q.v, 'Sent ' + when(q.at) + (q.used ? ' · On the plan since ' + when(q.used.at) + ' (' + s(q.used.by) + ')' : ''), null, btn('csee', q.id, '👁 See what they picked') + btn('cuse', q.id, 'Use these choices', !q.used)); }).join(''); else if (on1) h += '<div style="font-size:13px;color:#5b5a56;padding:8px 0">' + (G ? G.off ? 'What they sent could not load. Open this again in a minute.' : 'Nothing sent yet.' : 'Looking for what they sent…') + '</div>';
    box.innerHTML = h; var dt = box.querySelector('details'); if (dt) dt.ontoggle = function(){ S.dopen = dt.open; };
    box.querySelectorAll('[data-d3c]').forEach(function(i){ i.onchange = function(){ var k = i.getAttribute('data-d3c'), v = i.checked; box.querySelectorAll('input').forEach(function(z){ z.disabled = true; });
      A.saveProject(pid, function(q){ var d = Object.assign({}, q.design3dPlan), c = Object.assign({ allow: [] }, d.choose, { planId: s(x.id), at: now(), by: A.me() }); if (k === 'on') { c.on = v; if (v && d.mode === 'off') { d.mode = 'on'; d.id = s(x.id); d.at = now(); d.by = A.me(); } } else if (k === 'lock') c.locked = v; else { var a = arr(c.allow).length ? arr(c.allow) : GR.map(function(g){ return g[0]; }); a = a.filter(function(g){ return g !== k; }); if (v) a.push(k); c.allow = a.length ? a : ['style']; } d.choose = c; q.design3dPlan = d; })
        .then(function(){ p = A.proj(pid) || p; if (k === 'on') { note = { t: v ? 'The customer can pick colors and styles in their portal now.' : 'Choosing is off. What they sent is kept.' }; return load(); } choosing(); }, function(er){ msg('Could not save it (' + (er && er.message || er) + ').', true); choosing(); }); }; });
  }
  function seePicks(q){ var x = S.plan, G = S.got; viewer().then(function(V){ V.open({ kind: 'model', title: 'What the customer picked', id: s(x.id),
    load: function(){ return Promise.resolve({ model: C.forCustomer(x.data, { runs: true }), choose: { allow: arr(q.allow), pics: arr(G.pics), extra: arr(G.extra), url: G.url || {} }, review: { sent: q, say: G.say || {}, title: (q.name || 'Their choices') + ', version ' + q.v, sub: 'Sent ' + when(q.at) + '. Nothing here is priced yet.', use: true, mayCatalog: /^(admin|office|estimator)$/.test(role()) } }); },
    act: function(op, d){ if (op === 'use') { W.open(planUrl(x, pid, q.id), '_blank'); return Promise.resolve({ ok: true, say: 'The plan opened in a new tab with their choices as a new look. Yours is kept.' }); } if (op !== 'own') return Promise.resolve({ ok: false });
      return A.api({ action: 'design-picks', projectId: pid, op: 'own', own: d.own, state: d.state, note: d.note }).then(function(r){ if (r.ok) (G.say = G.say || {})[d.own] = { state: d.state, note: d.note }; return r.ok ? { ok: true } : { ok: false, error: r.error || r.data && r.data.error }; }); } }); }).catch(function(){ msg('The 3D window could not load. Check the internet and try again.', true); }); }
  function paint(){
    var des = C.onePerPlan(S.docs.filter(function(d){ return d.design3d && d.archived !== true; })), any = des.some(on) || !!S.model;
    var cand = S.docs.filter(function(d){ return !d.design3d && d.archived !== true && !made(d) && (htmlFile(d) || (C.kindOf(d) && /\b3d\b|render/i.test(s(d.name) + ' ' + s(d.cat)))); }).slice(0, 12);
    var h = '<div style="font-size:14px;color:#5b5a56;margin-bottom:12px" data-d3-state="' + (any ? '1' : '0') + '">' + (S.srv.hidden ? 'Plans are turned off for this customer in the portal settings, so they do not see a 3D design.' : any ? 'The customer has a “3D design” button in their portal.' : 'Nothing here yet, so the customer sees no 3D design button.') + '</div>' +
      '<label style="' + GOLDB + ';width:100%;min-height:50px;box-sizing:border-box;font-size:16px">＋ Add 3D design<input type="file" id="gc-d3-up" data-bp-pick="1" accept=".html,.htm,.pdf,.png,.jpg,.jpeg,.webp,text/html,application/pdf,image/*" style="display:none"></label>' +
      '<div id="gc-d3-msg" role="status" style="font-size:13px;color:#5b5a56;margin:8px 0 10px">A 3D page (.html), a PDF or a picture, up to ' + C.MAX_MB + ' MB.</div>';
    h += des.map(function(d){ var k = C.kindOf(d); return row(ICON[k] || '📄', C.title(d), KIND[k] || '', on(d), btn('see', d.id, '👁 See it') + (on(d) ? btn('off', d.id, 'Take off the portal') : btn('on', d.id, 'Put on the portal', true))); }).join('');
    var x = S.pick && S.pick.why !== 'page' && S.pick.last; if (x) { var auto = !C.personMade(x);
      h += row('📐', 'Plan builder 3D model', (auto ? 'Automatic draft. Look at it before a customer does.' : 'Saved by ' + who(x.by) + (day(x.updatedAt || x.savedAt) ? ' · ' + day(x.updatedAt || x.savedAt) : '')) + ' · No prices or notes go with it.', S.srv.off && S.pick.why === 'gc' ? null : !!S.model,
        (role() ? '<a data-d3send href="/planbuilder/?plan=' + encodeURIComponent(s(x.id)) + '&amp;job=' + encodeURIComponent(pid) + '&amp;send=1" target="_blank" rel="opener" style="' + GOLDB + ';text-decoration:none">Send to customer</a>' : '') + btn('mseen', x.id, '👁 See it') + (S.model ? btn('moff', x.id, 'Take off the portal') : btn('mon', x.id, 'Put on the portal'))); }
    if (S.plan) h += '<div id="gc-d3-ch"></div>';
    if (S.all.length > 1) h += '<div data-d3-plans="1" style="font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px">PLANS ON THIS JOB (' + S.all.length + ')</div>' + S.all.map(function(q){ return row('📐', q.name || 'Plan', (q.by ? 'Saved by ' + who(q.by) + ' · ' : '') + day(q.updatedAt || q.savedAt), null, '<button type="button" data-pb-openplan-id="' + esc(q.id) + '" data-pb-pid="' + esc(pid) + '" style="' + B + '">Open plan</button>'); }).join('');   /* patch PLANHASJOB */
    if (cand.length) h += '<div style="font-weight:800;font-size:13px;color:#8A5A00;margin:14px 0 2px">ALREADY IN THIS JOB’S DOCUMENTS</div>' + cand.map(function(d){ var k = C.kindOf(d); return row(ICON[k] || '📄', d.name || 'File', s(d.cat), null, btn('see', d.id, '👁 See it') + btn('on', d.id, 'Use as the 3D design', true)); }).join('');
    sh.body.innerHTML = h; choosing(); if (note) { msg(note.t, note.bad); note = null; }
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
    var cq = /^c(see|use)$/.test(a) && S.got && arr(S.got.sent).filter(function(z){ return z.id === id; })[0]; if (cq) { if (a === 'csee') seePicks(cq); else { W.open(planUrl(S.plan, pid, cq.id), '_blank'); msg('The plan opened in a new tab with their choices as a new look. Yours is kept.'); } return; }
    b.disabled = true;
    var go = (a === 'on' || a === 'off') && d ? mark(pid, d, a === 'on')
      : (a === 'mon' || a === 'moff') && x ? A.saveProject(pid, function(q){ q.design3dPlan = Object.assign({}, q.design3dPlan, { mode: a === 'mon' ? 'on' : 'off', id: s(x.id), at: now(), by: A.me() }); }) : null;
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
/* ── patch ATTICPLAN (owner 12/24): "Make customer page" in PlanBuilder. The page is a document of the job (or the lead) with design3d
   { on, at, by, title, planId }; one per plan: a new one takes over the earlier one's on / off and the earlier one is archived, never deleted.
   Saving: whoever may plan (admin, office, estimator, PM, APM — walkRole). On the portal: whoever may change that job's portal, never an APM. */
function home(id){   /* a plan tied to a lead that is a job now belongs to the job */
  id = s(id); var p = P() && P().proj(id); if (p) return { pid: s(p.id), p: p, name: s(p.name || p.po) || 'this job', place: 'job', ids: idsOf(p) };
  var j = arr(W._crm && W._crm.projects).filter(function(x){ return x && x.deleted !== true && idsOf(x).indexOf(id) > 0; })[0]; if (j) return { pid: s(j.id), p: j, name: s(j.name || j.po) || 'this job', place: 'job', ids: idsOf(j) };
  var l = arr(W._crm && W._crm.leads).filter(function(x){ return x && x.deleted !== true && s(x.id) === id; })[0]; return l ? { pid: id, p: null, name: s(l.name) || 'this lead', place: 'lead', ids: [id] } : null;
}
function docsAll(p, ids){ return Promise.all((ids || idsOf(p)).map(function(i, n){ return P().jobDocs(i).then(function(l){ return n ? arr(l).filter(function(d){ return d.design3d && d.design3d.planId; }) : arr(l); }, function(){ return []; }); })).then(function(r){ return [].concat.apply([], r); }); }
function role(){ try { return s(W._gcPBEST && W._gcPBEST.walkRole && W._gcPBEST.walkRole()); } catch (e) { return ''; } }
function mayPortal(h){ return !!(h && h.place === 'job' && role() !== 'apm' && W._gcPortalEd && W._gcPortalEd.can(h.pid)); }
function pagesOf(h, planId){ return docsAll(h.p, h.ids).then(function(l){ return l.filter(function(d){ return d.design3d && s(d.design3d.planId) === s(planId) && d.archived !== true; }).sort(function(a, b){ return s(a.design3d.at) < s(b.design3d.at) ? 1 : -1; }); }); }
/* patch PBSIMPLE */
function linkFor(p){ var u = p && !p.portalOff ? s(p.portalUrl) : ''; if (!/^https:\/\/[^\s]+\/(?:portal\.html)?#t=[A-Za-z0-9_-]{43}$/.test(u)) return ''; try { return W._gcCustLink ? W._gcCustLink(u) : u; } catch (e) { return u; } }
function webLead(id){ var G = W._gcDesignLead, l = G && arr(W._crm && W._crm.leads).filter(function(x){ return x && s(x.id) === s(id); })[0]; try { return !!(l && G.of(l) && !(G.hidden && G.hidden(l))); } catch (e) { return false; } }
var NO = 'Only office staff, estimators, PMs and admins can save a page with a job.';
var CCF = '/.netlify/functions/companycam-webhook';   /* the staff-only reader of CompanyCam pictures, as GrayCo Photos uses it */
function img(b){ return !!b && b.size > 0 && /^image\//.test(b.type || ''); }
function outside(u){   /* a CompanyCam picture GrayCo has no copy of yet: from its own address, else through the CRM's server */
  function get(a, o){ return W.fetch(a, o).then(function(r){ if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function(b){ if (!img(b)) throw new Error('not a picture'); return b; }); }
  return get(u, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(function(){
    var m = D.createElement('i'); m.hidden = true; m.setAttribute('data-gc-cc-screen', 'photo'); D.body.appendChild(m);   /* CompanyCam is asked only while a screen of it is open: a person is picking this photo */
    var end = function(){ m.remove(); };
    return Promise.resolve(W._gcCCCheckStatus ? W._gcCCCheckStatus() : null).catch(function(){}).then(function(){ return get(CCF + '?proxy=img&url=' + encodeURIComponent(u), { headers: { 'x-gc-cc': '1' } }); }).then(function(b){ end(); return b; }, function(e){ end(); throw e; });
  });
}
function readPhotos(id){   /* GrayCo Photos and the CompanyCam list are read when that screen opens; here they are asked for (8 seconds at most) */
  var G = W._gcPhotos, cc = []; if (!G) return Promise.resolve([]);
  return new Promise(function(done){
    var fin = function(){ var l = []; try { l = arr(G.psJobPhotos && G.psJobPhotos(id)); } catch (e) {} done(l.concat(cc)); }; setTimeout(fin, 8000);
    Promise.all([G.pullPhotos ? Promise.resolve(G.pullPhotos()).catch(function(){}) : 0, G.ccPick ? Promise.resolve(G.ccPick(id)).then(function(l){ cc = arr(l); }, function(){}) : 0]).then(fin, fin);
  });
}
var pages = {
  ids: function(pid){ var h = home(pid); return h ? h.ids : [s(pid)]; },   /* a job and the lead it was */
  state: function(pid, planId){ var h = home(pid); if (!h) return Promise.resolve({ save: false, why: 'That job is not on this screen yet. Try again in a moment.' }); if (!role()) return Promise.resolve({ save: false, why: NO });
    return pagesOf(h, planId).then(function(l){ var on1 = l.some(on), d = l[0], ok = !on1 || mayPortal(h); return { place: h.place, pid: h.pid, name: h.name, save: ok, why: ok ? '' : 'This page is on the customer’s portal, so the job’s PM, the office or an admin changes it.', portal: mayPortal(h), doc: d ? { id: d.id, on: on1, at: s(d.design3d.at) } : null }; }).then(function(o){ var w = h.place === 'lead' && webLead(h.pid), ch = h.p && h.p.design3dPlan && h.p.design3dPlan.choose; o.link = !!linkFor(h.p); o.web = !!w && role() !== 'apm'; o.choose = !!(ch && ch.on && s(ch.planId) === s(planId)); o.can = { pdf: true, choose: true, link: true, web: true };   /* patch PBSIMPLE: what the one Send step asks */
        return pagesOf(h, s(planId) + ':pdf').then(function(l){ o.pdf = l.some(on); return o; }); }); },
  save: function(o){ var h = home(o && o.pid), A = P(), C; if (!h || !role()) return Promise.resolve({ ok: false, error: h ? NO : 'the job was not found' }); if (typeof W._gcStoreFile !== 'function') return Promise.resolve({ ok: false, error: 'file storage is not ready, try again in a moment' });
    return core().then(function(c){ C = c; return pagesOf(h, o.planId); }).then(function(old){
      var was = old.some(on), t = s(o.title).slice(0, 80) || '3D design', ty = s(o.file && o.type) || 'text/html', html = ty === 'text/html' && !o.file, nm = t.replace(/[^A-Za-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + (ty === 'application/pdf' ? '.pdf' : '.html'), b = new Blob([o.file || s(o.html)], { type: ty }), big = C.tooBig(b.size), f;
      if (was && !mayPortal(h)) return { ok: false, error: 'this page is on the customer’s portal, so the job’s PM, the office or an admin changes it' }; if (big) return { ok: false, error: big }; if (!/^(text\/html|application\/pdf)$/.test(ty) || !b.size) return { ok: false, error: 'that kind of file cannot go on the portal' }; if (html && !/^<!doctype html>/i.test(s(o.html))) return { ok: false, error: 'the page came out empty' };
      try { f = new File([b], nm, { type: ty }); } catch (e) { b.name = nm; f = b; }
      return W._gcStoreFile(f, { kind: 'doc', pid: h.pid, name: nm }).then(function(m){
        if (!m || !m.ref) throw new Error('the file was not stored'); var t0 = now(), id = 'd3_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        return A.addJobDoc({ id: id, pid: h.pid, name: nm, cat: '3D design', type: ty, size: b.size, ref: m.ref, hash: m.hash || '', uploaded: t0.slice(0, 10), uploadedAt: t0, by: A.me(), design3d: { on: was, at: t0, by: A.me(), title: t, planId: s(o.planId) }, portalShare: false, hideFromSubs: true, source: '3d-design-planbuilder', savedAt: t0, updatedAt: t0 })
          .then(function(){ return old.reduce(function(pr, d){ return pr.then(function(){ return A.saveDoc(d.id, function(q){ q.design3d = Object.assign({}, q.design3d, { on: false }); q.archived = true; q.archivedAt = t0; q.archivedBy = A.me(); q.replacedBy = id; q.portalShare = false; q.portalLive = false; }); }); }, Promise.resolve()); })
          .then(function(){ return { ok: true, id: id, on: was, place: h.place, archived: old.length }; });
      });
    }).catch(function(e){ return { ok: false, error: s(e && e.message || e) }; }); },
  put: function(pid, planId, v){ var h = home(pid); if (!mayPortal(h)) return Promise.resolve({ ok: false, error: 'only the job’s PM, the office or an admin changes what the customer sees' });
    return pagesOf(h, planId).then(function(l){ if (!l[0]) return { ok: false, error: 'save the page first' }; return mark(h.pid, l[0], v).then(function(){ return { ok: true, on: v }; }); }).catch(function(e){ return { ok: false, error: s(e && e.message || e) }; }); },
  /* patch PBSIMPLE: the rest of the Send step. The customer's own portal link (never made here: a portal and its welcome text have their own rules) */
  link: function(pid){ var h = home(pid); return mayPortal(h) ? linkFor(h.p) : ''; },
  /* the 3D choices they can pick (design3dPlan.choose, the same switch as in the 3D design sheet) */
  choose: function(pid, planId, v){ var h = home(pid), A = P(); if (!mayPortal(h)) return Promise.resolve({ ok: false, error: 'only the job’s PM, the office or an admin changes what the customer sees' }); var was = h.p.design3dPlan && h.p.design3dPlan.choose; if (!v && !(was && was.on)) return Promise.resolve({ ok: true, on: false });
    return A.saveProject(h.pid, function(q){ var d = Object.assign({}, q.design3dPlan), c = Object.assign({ allow: [] }, d.choose, { planId: s(planId), at: now(), by: A.me(), on: !!v }); if (v && d.mode === 'off') { d.mode = 'on'; d.id = s(planId); d.at = now(); d.by = A.me(); } d.choose = c; q.design3dPlan = d; }).then(function(){ return { ok: true, on: !!v }; }, function(e){ return { ok: false, error: s(e && e.message || e) }; }); },
  /* someone from the website design tool has no portal until an appointment is booked: finished pictures go to their own design page (design-lead.js) */
  web: function(o){ var h = home(o && o.pid); if (!h || h.place !== 'lead' || !webLead(h.pid) || !role() || role() === 'apm') return Promise.resolve({ ok: false, error: 'this person has no design page' }); var F = typeof W.__GC_AUTH_FETCH__ === 'function' ? W.__GC_AUTH_FETCH__ : W.fetch;
    return Promise.resolve(F.call(W, '/.netlify/functions/design-lead?share=1', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lead: h.pid, pictures: arr(o.pictures).slice(0, 4), title: s(o.title).slice(0, 80), id: s(o.id).slice(0, 40) }) })).then(function(r){ return r.text().then(function(t){ var j = {}; try { j = JSON.parse(t); } catch (e) {} return r.ok && j.ok !== false ? { ok: true } : { ok: false, error: s(j.error) || 'the CRM server answered ' + r.status }; }); }, function(){ return { ok: false, error: 'no internet' }; }); },
  /* the job's own pictures: GrayCo Photos (with CompanyCam) and pictures among its documents */
  photos: function(pid){ var h = home(pid), out = [], seen = {}; if (!h || !role()) return Promise.resolve([]); function add(x){ var k = x.ref || x.url; if (k && !seen[k]) { seen[k] = 1; out.push(x); } }
    return readPhotos(h.pid).then(function(l0){ try { l0.forEach(function(r){ if (r && r.deleted !== true && r.archived !== true && !/\.(mp4|mov|webm)$/i.test(s(r.ref))) add({ name: s(r.note || r.tag) || 'Job photo', ref: s(r.gRef || r.ref), thumb: s(r.gThumb || r.thumbRef || r.gRef || r.ref), url: s(r.fullUrl), turl: s(r.thumbUrl) }); }); } catch (e) {}
      return docsAll(h.p, h.ids.slice(0, 1)).then(function(l){ l.forEach(function(d){ if (d.archived !== true && d.ref && !d.design3d && (/^image\/(jpe?g|png|webp)/i.test(s(d.type)) || /\.(jpe?g|png|webp)$/i.test(s(d.name)))) add({ name: s(d.name) || 'Picture', ref: s(d.ref), thumb: s(d.thumbRef || d.ref) }); }); return out.slice(0, 80); }); }); },
  thumb: function(x){ return x.thumb && W._gcFileUrl ? Promise.resolve(W._gcFileUrl(x.thumb)) : Promise.resolve(x.turl || ''); },
  photo: function(x){ return x.ref ? pages.file(x.ref).catch(function(e){ if (!x.url) throw e; return outside(x.url); }) : outside(x.url); },
  /* patch ROOMDESIGN: what the customer sent for a plan, and that it is on the plan now */
  choices: function(pid, planId){ var h = home(pid), A = P(); if (!h || h.place !== 'job' || !role()) return Promise.resolve(null); return A.api({ action: 'design-picks', projectId: h.pid, planId: s(planId) }).then(function(r){ return r.ok ? r.data : null; }, function(){ return null; }); },
  used: function(pid, id){ var h = home(pid), A = P(); if (!h || !role()) return Promise.resolve({ ok: false }); return A.api({ action: 'design-picks', projectId: h.pid, op: 'used', id: s(id) }); },
  file: function(ref){ return Promise.resolve(W._gcFileBlob(ref)); },
  store: function(pid, blob, name){ var h = home(pid); if (!h || !role()) return Promise.resolve(null); var f; try { f = new File([blob], name, { type: blob.type || 'image/jpeg' }); } catch (e) { blob.name = name; f = blob; } return W._gcStoreFile(f, { kind: 'photo', pid: h.pid, name: name }); }
};
W._gcDesign3D = { open: open, isOne: isOne, on: on, tick: tick, pages: pages };
})(window);
