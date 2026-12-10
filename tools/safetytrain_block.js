/* ============================================================================
   GrayCo — 🦺 RESTORATION SAFETY PROGRAM IN THE CRM (patch SAFETYTRAIN; owner 12/10: "new company training we need to add and if there's
   documents I need let's make them" + "Spanish", "show before entering", "how they get pushed on jobs", "control how each document deploys").
   The content, the papers, the job rules and the dates: /safety-core.js (window._gcSafetyCore — the server uses the same file).
   • 🎓 Training: "🦺 GrayCo Restoration Safety Program" (required for the restoration field roles, before the first restoration job; a part per
     section, a test, the employee acknowledgment signed in the app + the trainer's sign-off; yearly refreshers on respirators and bloodborne
     pathogens) and "📘 HST Study Guide" (optional, encouraged for technicians; the guide's 18 questions). Both PDFs are the course files.
     EN / ES button on each course (remembered per person on this computer).
   • The job: "🦺 Safety docs" — the rules (⚙ modes: every job / auto when the job matches / ask first / off; Block or Warn before work),
     required / done / missing, who signs; the job hazard assessment (versions kept, redo any time), the site emergency card, signs, the
     sub acknowledgment, the asbestos / lead / ozone marks; admin overrides with a reason (logged, never deleted).
   • 🦺 Safety (Training → 🦺 Safety program): Documents (every paper EN / ES, print), Rules (admins set the mode and Block / Warn), People
     (acknowledgments + trainer sign-off, hepatitis B 10-working-day offers, Appendix D), My papers (Appendix D, hepatitis B choice → the
     private medical store), Incidents (report; OSHA 300 / 300A / 301 for admins and the Office Manager), the Safety Coordinator seat.
   • Field ⏱ clock-in / start on a job: Block (with an admin override) or Warn for the papers marked "before work starts".
   Never: a customer message, a medical answer in the CRM's shared data, a new cloud timer, alert() / confirm().
   API: window._gcSafety = { open(tab), lang(), setLang(l), evalJob(p), paintJob(), jhaForm(pid), ecardForm(pid), paper(id, lang, ctx),
        startGuard(p, go), todo(), coordinator(), state() }
   ========================================================================== */
(function(W){
'use strict';
if (W.__GC_PATCH_SAFETYTRAIN__) return; W.__GC_PATCH_SAFETYTRAIN__ = true;
var D = W.document, C = function(){ return W._gcSafetyCore || null; };
var ST = W.__GC_NATIVE_SETTIMEOUT__ || W.__GC_RAW_SETTIMEOUT__ || W.setTimeout;
function later(f, ms){ return ST.call(W, f, ms || 0); }
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x != null; }) : []; }
function obj(v){ return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nowIso(){ return new Date().toISOString(); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function uid(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function warn(e){ try { console.warn('[GC SAFETY]', e && e.message || e); } catch (x) {} }
function slug(v){ return low(v).replace(/[^a-z0-9@]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80); }
function toast(m, bad){ try { var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.textContent = m; t.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483300;background:' + (bad ? '#7f1d1d' : '#14532d') + ';color:#fff;padding:10px 16px;border-radius:10px;font:600 13px/1.3 Inter,Arial,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:90vw'; D.body.appendChild(t); later(function(){ t.remove(); }, 3200); } catch (e) {} }
function crm(){ return W._crm || {}; }
function users(){ return arr(crm().users).filter(function(u){ return u && u.active !== false && !u.departed; }); }
function myEmail(){ try { var e = W.__GC_AUTH__ && W.__GC_AUTH__.email && W.__GC_AUTH__.email(); if (e) return low(e); } catch (x) {} try { return low((W._gcMeNow || {}).email); } catch (x) { return ''; } }
function meU(){ var e = myEmail(); return users().filter(function(u){ return low(u.email) === e; })[0] || W._gcMeNow || { email: e }; }
function myName(){ return s(meU().name) || myEmail() || 'Staff'; }
function admin(){ try { if (W.__GC_AUTH__ && W.__GC_AUTH__.isAdmin && W.__GC_AUTH__.isAdmin()) return true; } catch (e) {} var u = meU(); return /^admin$|owner/i.test(s(u.role)) || low(u.payType) === 'owner'; }
function priv(){ if (admin()) return true; try { var a = W.__GC_SEC2 && W.__GC_SEC2.access(); return !!(a && a.known && a.payroll); } catch (e) { return false; } }
function isCoord(){ return !!(COORD.email && COORD.email === myEmail()); }
function sb(k){ try { return Promise.resolve(W._ehSb ? W._ehSb(k) : null).then(function(v){ if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) {} } return v; }, function(){ return null; }); } catch (e) { return Promise.resolve(null); } }
function put(k, v){ try { var f = W._supaUpsertNow || W._supaUpsert; return Promise.resolve(f ? f(k, v) : null); } catch (e) { return Promise.resolve(null); } }
function lsGet(k, d){ try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function fnPost(name, body){ return W.fetch('/.netlify/functions/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function(r){ return r.json().catch(function(){ return { ok: false }; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; }); }
function texts(method, q, body){ return W.fetch('/.netlify/functions/texts?' + q, method === 'GET' ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(function(r){ return r.json().catch(function(){ return {}; }); }, function(){ return { ok: false, error: 'No signal — try again.' }; }); }

/* ── language: EN / ES per person (this computer) ── */
function lkey(){ return 'gc_lang_' + slug(myEmail() || 'me'); }
function lang(){ var v = lsGet(lkey(), null); if (v === 'es' || v === 'en') return v; try { return localStorage.getItem('gc_lang') === 'es' ? 'es' : 'en'; } catch (e) { return 'en'; } }
function setLang(l){ lsSet(lkey(), l === 'es' ? 'es' : 'en'); register(); try { if (W._gcTrain && W._gcTrain.render) W._gcTrain.render(); } catch (e) {} paintJob(true); if (HUB.el) hubPaint(); var j2 = D.getElementById('gcsf-jha'); if (j2) jhaForm(j2.getAttribute('data-pid'), { redo: !!j2.getAttribute('data-redo'), full: !!j2.getAttribute('data-full') }); }
function t(o){ return C() ? C().L(o, lang()) : s(o && o.en); }
function tr(en, es){ return lang() === 'es' ? es : en; }
function langBtn(a){ return '<button type="button" class="gcsf-lang" data-sf="lang"' + (a ? ' ' + a : '') + ' aria-label="' + tr('Cambiar a español', 'Switch to English') + '">' + tr('🌐 ES', '🌐 EN') + '</button>'; }

/* ── the courses → 🎓 Training (patch RESTOTRAIN's list; part ids never change, so a tick stays put in either language) ── */
function register(){
  var K = C(); if (!K) return; var X = Array.isArray(W.__GC_TRAIN_EXTRA__) ? W.__GC_TRAIN_EXTRA__ : (W.__GC_TRAIN_EXTRA__ = []);
  K.courses(lang()).forEach(function(c){ var i = -1; X.forEach(function(x, k){ if (x && x.id === c.id) i = k; }); if (i >= 0) X[i] = c; else X.push(c); });
}
register();
function TP(){ try { return W._gcTrain && W._gcTrain._p ? W._gcTrain._p() : null; } catch (e) { return null; } }
function doneRec(key){ var p = TP(); var r = p && p.done && p.done[key]; return r && typeof r === 'object' ? r : r === true ? { on: true } : null; }
function isOn(r){ return !!(r && r.on !== false); }

/* the course card's extras (patch TRAIN modCard hooks) */
function courseTop(m){
  var K = C(); if (!K) return ''; var h = '<div class="gcsf-ct"><img src="' + esc(logoSrc()) + '" alt="GrayCo" style="height:34px;width:auto;margin-right:6px">' + langBtn('data-sf-m="' + esc(m.id) + '"');
  arr(m.files).forEach(function(f){ h += '<a class="gctr-btn" style="text-decoration:none;display:inline-block" href="' + esc(f.url) + '" target="_blank" rel="noopener">📄 ' + esc(f.name) + '</a>'; });
  if (arr(m.encouraged).length) h += '<span class="gcsf-tag">⭐ ' + esc(t(K.UI.encouraged)) + '</span>';
  if (m.gate === 'restoration') h += '<span class="gcsf-tag">🦺 ' + esc(t(K.UI.beforeFirst)) + '</span>';
  return h + '<button type="button" class="gctr-btn" data-sf="hub">🦺 ' + tr('Safety program', 'Programa de seguridad') + '</button></div>';
}
function partExtra(m, p, key, dn, r){
  var K = C(); if (!K) return ''; var h = '';
  if (p.refresh && dn && r && r.at) { var due = K.refreshDue(r.refreshedAt || r.at, p.refresh); if (due && due <= today()) h += '<div class="gcsf-warn">⏰ ' + esc(t(K.UI.refresher)) + ' (' + esc(due) + ') <button type="button" class="gctr-btn pri" data-sf="refresh" data-k="' + esc(key) + '">' + esc(t(K.UI.refreshed)) + '</button></div>';
    else if (due) h += '<div class="gctr-when">' + tr('Yearly refresher due ', 'Repaso anual el ') + esc(due) + '</div>'; }
  if (p.ack) {
    var sg = obj(r && r.sig), trn = obj(r && r.trainer);
    if (dn && sg.name) h += '<div class="gcsf-ok">✍ ' + esc(t(K.UI.signed)) + ': <b>' + esc(sg.name) + '</b> · ' + esc(s(sg.at).slice(0, 10)) + '<br>' + esc(t(K.UI.trainer)) + ': ' + (trn.name ? '✍ <b>' + esc(trn.name) + '</b> · ' + esc(s(trn.at).slice(0, 10)) : '<i>' + esc(t(K.UI.waitingTrainer)) + '</i>') + '</div>';
    else {
      var left = m.parts.filter(function(x){ return !x.ack && !isOn(doneRec(m.id + '|' + x.id)); }).length;
      h += '<div class="gcsf-sign"><div class="gctr-when">' + esc(t(K.UI.typeName)) + '</div>' + (left ? '<div class="gcsf-warn">' + tr('Finish the other parts first (' + left + ' left).', 'Primero termine las otras partes (faltan ' + left + ').') + '</div>' : '')
        + '<label>' + esc(t(K.UI.name)) + ' <input data-sf-ackname="' + esc(key) + '" value="' + esc(myName()) + '" autocomplete="name"></label> <button type="button" class="gctr-btn pri" data-sf="ack" data-k="' + esc(key) + '"' + (left ? ' disabled' : '') + '>' + esc(t(K.UI.sign)) + '</button></div>';
    }
  }
  return h;
}
function trainDecor(tb){ try { css(); var hd = tb.querySelector('.gctr-head > div:last-child'); if (hd && !hd.querySelector('[data-sf="hub"]')) { hd.insertAdjacentHTML('afterbegin', langBtn() + '<button type="button" class="gctr-btn pri" data-sf="hub">🦺 ' + tr('Safety program', 'Programa de seguridad') + '</button>'); } } catch (e) { warn(e); } }

/* ── shared state: the company setting, the people list, the coordinator, training progress of others ── */
var CFG_K = 'gc_safety_cfg', PPL_K = 'gc_safety_people', MISS = {};
var CFG = lsGet('gc_safety_cfg_cache', { rules: {}, log: [] }), PPL = lsGet('gc_safety_people_cache', { people: {} }), COORD = lsGet('gc_safety_coord_cache', { email: '', name: '', set: false });
var TRAIN = {};   /* email → { known, done, ack, bbp, trainer } */
function pull(){ return Promise.all([sb(CFG_K), sb(PPL_K), sb('gc_safety_miss')]).then(function(r){ MISS = obj(obj(r[2]).jobs); if (obj(r[0]).rules) { CFG = r[0]; lsSet('gc_safety_cfg_cache', CFG); } if (obj(r[1]).people) { PPL = r[1]; lsSet('gc_safety_people_cache', PPL); } }, warn); }
function pullCoord(){ return texts('GET', 'safetyrole=1').then(function(j){ if (j && j.ok) { COORD = { email: low(obj(j.holder).email), name: s(obj(j.holder).name), set: !!j.holder, id: s(obj(j.saved).id) }; lsSet('gc_safety_coord_cache', COORD); } return COORD; }); }
function saveKv(k, mut, cacheK, setter){ return sb(k).then(function(cur){ cur = obj(cur); var n = mut(JSON.parse(JSON.stringify(cur))) || cur; n.updatedAt = nowIso(); setter(n); lsSet(cacheK, n); return put(k, n); }); }
function saveCfg(mut){ return saveKv(CFG_K, function(c){ c.rules = obj(c.rules); c.log = arr(c.log); return mut(c) || c; }, 'gc_safety_cfg_cache', function(n){ CFG = n; }); }
function savePpl(mut){ return saveKv(PPL_K, function(c){ c.people = obj(c.people); return mut(c) || c; }, 'gc_safety_people_cache', function(n){ PPL = n; }); }
var PROG = 'b:safety-program';
function trainOf(email){
  email = low(email); if (!email) return Promise.resolve({});
  if (email === myEmail() && TP()) { var p = TP(); TRAIN[email] = summarize(p.done); return Promise.resolve(TRAIN[email]); }
  return sb('gc_train_p_' + slug(email)).then(function(v){ TRAIN[email] = summarize(obj(v).done, !!v); return TRAIN[email]; });
}
function summarize(done, known){
  done = obj(done); var K = C(), prog = K ? K.PROGRAM : { parts: [] }, on = function(id){ var r = done[PROG + '|' + id]; return !!(r && (r === true || r.on !== false)); };
  var ack = obj(done[PROG + '|ack']);
  return { known: known !== false, done: prog.parts.every(function(p){ return on(p.id); }), ack: on('ack') && !!obj(ack.sig).name, bbp: on('bbp'), resp: on('resp'), trainer: obj(ack.trainer), sig: obj(ack.sig), at: s(ack.at) };
}

/* ── the job ── */
function projects(){ return arr(crm().projects); }
function proj(pid){ return projects().filter(function(p){ return p && s(p.id) === s(pid); })[0] || null; }
function saveJob(pid, mut){
  var S = W._setProjects, at = nowIso(); if (typeof S !== 'function') return false;
  try { S(function(prev){ return Array.isArray(prev) ? prev.map(function(x){ if (!x || s(x.id) !== s(pid)) return x; var n = Object.assign({}, x); n.safety = JSON.parse(JSON.stringify(obj(x.safety))); mut(n.safety, n); n.updatedAt = at; return n; }) : prev; }); } catch (e) { warn(e); return false; }
  later(function(){ try { if (W._supaUpsertNow && Array.isArray(crm().projects)) W._supaUpsertNow('projects', crm().projects); } catch (e) {} paintJob(true); if (HUB.el) hubPaint(); }, 400);
  return true;
}
var CREW_F = ['pm', 'projectManager', 'superintendent', 'super', 'supervisor', 'foreman', 'crewLead', 'mitTech', 'tech', 'techs', 'crew', 'crewNames', 'team', 'assigned', 'assignees'];
var LEAD_F = ['pm', 'projectManager', 'apm', 'assistantPm', 'assistantPM', 'crewLead', 'foreman', 'superintendent', 'supervisor'];   /* owner 12/10: the job's PM (or APM / job lead) does the job's safety paperwork */
function names(v){ var out = []; (Array.isArray(v) ? v : [v]).forEach(function(x){ var n = s(x && typeof x === 'object' ? (x.email || x.name) : x); if (n) n.split(/\s*[,;&\/]\s*|\s+and\s+/i).forEach(function(q){ q = s(q); if (q && out.indexOf(q) < 0) out.push(q); }); }); return out; }
function userBy(n){ var k = low(n); return users().filter(function(u){ return low(u.name) === k || low(u.email) === k; })[0] || null; }
function crewOf(p){
  var out = [], seen = {}, add = function(n){ var u = userBy(n), e = low(u && u.email), k = e || low(n); if (!k || seen[k]) return; seen[k] = 1; out.push({ name: s(u && u.name) || n, email: e }); };
  CREW_F.forEach(function(f){ names(p[f]).forEach(add); });
  arr(crm().schedule).forEach(function(x){ if (!x || x.deleted || s(x.pid || x.projectId || x.jobId) !== s(p.id)) return; [x.assignee, x.who, x.crew, x.people].concat(arr(x.assignees)).forEach(function(v){ names(v).forEach(add); }); });
  return out;
}
function leadOf(p){ for (var i = 0; i < LEAD_F.length; i++) { var n = names(p[LEAD_F[i]])[0]; if (n) { var u = userBy(n); return { name: s(u && u.name) || n, email: low(u && u.email) }; } } return { name: '', email: '' }; }
/* supers: the superintendent OR an APM (owner 12/10: "APMs are also supers"), by role key — the role or role2 "Also works as" */
var SUPER_F = ['fieldLead', 'jobLead', 'superintendent', 'super', 'supervisor', 'apm', 'assistantPm', 'assistantPM', 'foreman', 'crewLead'];
function roleKeys(u){ var out = []; [s(u && u.role), s(u && u.role2)].forEach(function(r){ r = low(r); if (!r) return; if (/assistant|\bapm\b/.test(r)) out.push('apm'); else if (/super/.test(r)) out.push('super'); }); return out; }
function isSuperU(u){ return roleKeys(u).length > 0; }
function supersOf(p){
  var lead = names(p.fieldLead || p.jobLead)[0], lu = lead && userBy(lead); if (lu && isSuperU(lu)) return [{ name: s(lu.name), email: low(lu.email) }];
  var out = [], seen = {}; SUPER_F.concat(CREW_F).forEach(function(f){ names(p[f]).forEach(function(n){ var u = userBy(n); if (!u || !isSuperU(u) || seen[low(u.email)]) return; seen[low(u.email)] = 1; out.push({ name: s(u.name), email: low(u.email) }); }); });
  return out;
}
function fillers(p, r){ var f = r.fill || 'pm', sup = supersOf(p); if ((f === 'super' || f === 'superpm') && sup.length) return sup; if (f === 'super') return []; return [leadOf(p)]; }   /* owner: no super / APM → the daily check is not due; it never falls to the PM */
function SBk(){ try { return W._gcRP && W._gcRP.site ? W._gcRP.site() : null; } catch (e) { return null; } }
function dailyOf(p){ var sb = SBk(), td = today(), K = C(); if (!sb || !K) return { known: false }; var g = function(d){ try { return obj(obj(sb.logGet(p.id, d)).safetyCheck); } catch (e) { return {}; } };
  var pv = K.prevWorkday(td), st = s(p.startDate || p.start || p.startedAt).slice(0, 10); return { known: true, today: g(td), prev: g(pv), prevExpected: !!st && st <= pv }; }
function workStarted(p){ var K = C(); if (!K || !K.isWorkday(today())) return false; try { var sb = SBk(); if (sb && sb.logGet(p.id, today())) return true; } catch (e) {} try { var cl = W._gcFieldDay ? W._gcFieldDay(p.id) : null; if (cl && cl.started) return true; } catch (e) {} return false; }
function subsOf(p){ return arr(p.subs).filter(function(x){ return x && !/reject|declin|remov/i.test(s(x.status)); }).map(function(x){ return s(typeof x === 'object' ? (x.name || x.company) : x); }).filter(Boolean); }
function companyOf(p){ try { if (W._gcCo && W._gcCo.ofJob) return s(W._gcCo.ofJob(p)); } catch (e) {} return s(p.companyId) || 'construction'; }
function kindsOf(p){ try { var E = W._gcEnvCompCore; return E && E.detectKinds ? arr(E.detectKinds(p, { company: companyOf })) : []; } catch (e) { return []; } }
function subRecs(){ return arr(crm().subs).concat(arr(crm().vendors)).filter(function(x){ return x && x.id; }); }
function subByName(n){ var k = low(n); return subRecs().filter(function(x){ return low(x.name || x.company) === k; })[0] || null; }
function subAckMap(){ var m = {}; subRecs().forEach(function(x){ var a = obj(x.safetyAck); if (a.at) m[low(x.name || x.company)] = a; }); return m; }
function extraOf(p){ return { company: companyOf(p), kinds: kindsOf(p), crew: crewOf(p), subs: subsOf(p), supers: supersOf(p), subAck: subAckMap() }; }
function evalJob(p){ var K = C(); if (!K || !p) return null; var E = K.evaluate(p, extraOf(p), { train: TRAIN, people: obj(PPL.people), today: today(), cfg: CFG, daily: dailyOf(p), miss: MISS });
  /* the daily check only shows once the work day has started (the daily log is open / 7 am) — no timer */
  E.rows.forEach(function(r){ r.fillers = fillers(p, r); if (r.id === 'daily' && r.status === 'missing' && !workStarted(p)) { r.status = 'later'; } });
  E.missing = E.rows.filter(function(r){ return r.status === 'missing'; }).length; E.ok = !E.missing; return E; }
function dailyForm(pid){
  var K = C(), p = proj(pid), sb = SBk(); if (!K || !p) return; var cur = {}; try { cur = obj(obj(sb && sb.logGet(pid, today())).safetyCheck); } catch (e) {}
  var inner = '<div class="m">' + esc(s(p.name)) + ' · ' + today() + ' — ' + tr('saved as the "Safety" section of today\'s daily log.', 'se guarda como la sección "Seguridad" del registro diario de hoy.') + '</div>'
    + K.DAILY.map(function(d){ return '<h4>' + esc(t(d[1])) + '</h4>' + d[2].map(function(o){ return '<label style="display:inline-block;margin-right:14px"><input type="radio" name="gcsf-d-' + d[0] + '" value="' + o[0] + '"' + (cur[d[0]] === o[0] ? ' checked' : '') + '> ' + esc(t(o[1])) + '</label>'; }).join(''); }).join('')
    + '<h4>' + tr('Notes (optional)', 'Notas (opcional)') + '</h4><textarea data-d="note">' + esc(s(cur.note)) + '</textarea><label>' + tr('Type your full name to sign', 'Escriba su nombre completo para firmar') + ' <input data-d="signer" value="' + esc(myName()) + '"></label>'
    + '<div class="m">' + tr('Incident or near miss? Report it in 🦺 → Incidents (the PM is copied).', '¿Incidente o casi-accidente? Repórtelo en 🦺 → Incidentes (se copia al PM).') + '</div>';
  var ov = modal('🗓 ' + tr('Daily safety check', 'Revisión diaria de seguridad'), inner, { id: 'gcsf-daily', acts: '<button type="button" data-sf="paper" data-id="signin">🖨 ' + tr('Sign-in sheet', 'Hoja de asistencia') + '</button><button type="button" class="pri" data-sfd="save">✍ ' + tr('Save to the daily log', 'Guardar en el registro diario') + '</button>' });
  ov.setAttribute('data-pid', pid);
  ov.querySelector('[data-sfd]').onclick = function(){
    var o = {}; K.DAILY.forEach(function(d){ var x = ov.querySelector('input[name="gcsf-d-' + d[0] + '"]:checked'); if (x) o[d[0]] = x.value; });
    o.note = s(ov.querySelector('[data-d="note"]').value); var nm = s(ov.querySelector('[data-d="signer"]').value);
    if (K.DAILY.some(function(d){ return !o[d[0]]; })) { errIn(ov, tr('Answer all four.', 'Conteste las cuatro.')); return; } if (nm.length < 3) { errIn(ov, tr('Type your full name to sign.', 'Escriba su nombre completo para firmar.')); return; }
    o.sig = { name: nm, email: myEmail(), at: nowIso() }; o.at = nowIso();
    var okd = false; try { if (sb) { var lg = sb.logStart(pid, today()); if (lg && lg.signedAt) { errIn(ov, tr('Today\'s daily log is already signed.', 'El registro de hoy ya está firmado.')); return; } if (lg) { sb.logSet(pid, lg.id, { safetyCheck: o }); okd = true; } } } catch (e) { warn(e); }
    if (!okd) saveJob(pid, function(S){ S.daily = obj(S.daily); S.daily[today()] = o; });
    ov.remove(); toast(tr('🗓 Daily safety check saved in today\'s daily log.', '🗓 Revisión diaria guardada en el registro de hoy.')); paintJob(true);
  };
}
/* inside the daily log (patch SITEBOOK hook): the Safety section */
W._gcSafetyLogHtml = function(p, lg){ var K = C(); if (!K || !p || K.jobScope(p) !== 'com') return ''; var c = obj(lg && lg.safetyCheck);
  return '<div class="lb">🦺 Safety</div><div class="m">' + (c.sig ? K.DAILY.map(function(d){ var o = d[2].filter(function(x){ return x[0] === c[d[0]]; })[0]; return esc(t(d[1])) + ' <b>' + esc(o ? t(o[1]) : '—') + '</b>'; }).join(' · ') + ' — ✍ ' + esc(c.sig.name) : tr('Daily safety check not done yet.', 'Revisión diaria sin hacer.')) + (lg && lg.signedAt ? '' : ' <button type="button" class="gc-rp-btn" data-sf="daily" data-pid="' + esc(p.id) + '">🗓 ' + tr('Daily safety check', 'Revisión diaria') + '</button>') + '</div>'; };

/* ── the look (no navy) ── */
function css(){
  if (D.getElementById('gcsf-css')) return; var st = D.createElement('style'); st.id = 'gcsf-css'; st.setAttribute('data-gc-keep', '1');
  st.textContent = '.gcsf{border:1px solid #d6d3d1;border-radius:12px;background:#fff;margin:10px 0;padding:10px 12px;font:13.5px/1.4 Inter,Arial,sans-serif;color:#1c1917}'
    + '.gcsf h3{margin:0 0 6px;font-size:15px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gcsf .chip{display:inline-block;border-radius:999px;padding:1px 8px;font:700 11.5px Arial;border:1px solid}'
    + '.gcsf .ok{background:#dcfce7;color:#166534;border-color:#86efac}.gcsf .miss{background:#fee2e2;color:#991b1b;border-color:#fca5a5}.gcsf .ask{background:#fef3c7;color:#92400e;border-color:#fcd34d}.gcsf .chk{background:#e0f2fe;color:#075985;border-color:#7dd3fc}'
    + '.gcsf table{width:100%;border-collapse:collapse}.gcsf td:first-child{min-width:220px}.gcsf .chip{white-space:normal}.gcsf td:last-child{min-width:110px}.gcsf td,.gcsf th{border-top:1px solid #e7e5e4;padding:6px 5px;vertical-align:top;text-align:left;font-size:13px}.gcsf th{font-size:11.5px;color:#57534e;text-transform:uppercase;letter-spacing:.03em}'
    + '.gcsf button,.gcsf-m button,.gcsf-lang,.gcsf-ct button{border:1px solid #a8a29e;background:#fafaf9;color:#1c1917;border-radius:8px;padding:4px 9px;font:600 12.5px Arial;cursor:pointer;min-height:30px;margin:2px 3px 2px 0}'
    + '.gcsf button.pri,.gcsf-m button.pri{background:#b45309;border-color:#b45309;color:#fff}.gcsf .ppl{font-size:12px;color:#44403c}.gcsf .ppl b{font-weight:700}.gcsf .why{color:#991b1b}.gcsf .m{color:#57534e;font-size:12px}'
    + '.gcsf-ov{position:fixed;inset:0;background:rgba(28,25,23,.45);z-index:2147483100;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 10px}'
    + '.gcsf-m{background:#fff;border-radius:14px;max-width:880px;width:100%;padding:14px 16px;font:13.5px/1.45 Inter,Arial,sans-serif;color:#1c1917;box-shadow:0 18px 50px rgba(0,0,0,.3)}'
    + '.gcsf-m h2{margin:0 0 8px;font-size:18px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gcsf-m h4{margin:12px 0 4px;font-size:14px;border-bottom:1px solid #e7e5e4;padding-bottom:3px}'
    + '.gcsf-m label{display:block;margin:3px 0}.gcsf-m .row{display:flex;gap:8px;align-items:flex-start;padding:3px 0}.gcsf-m input[type=text],.gcsf-m input:not([type]),.gcsf-m input[type=number],.gcsf-m input[type=date],.gcsf-m input[type=time],.gcsf-m select,.gcsf-m textarea{border:1px solid #d6d3d1;border-radius:7px;padding:6px;font:14px Arial;max-width:100%;box-sizing:border-box}'
    + '.gcsf-m textarea{width:100%;min-height:60px}.gcsf-m .acts{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;margin-top:10px;position:sticky;bottom:0;background:#fff;padding-top:6px}'
    + '.gcsf-m table{width:100%;border-collapse:collapse}.gcsf-m td,.gcsf-m th{border-top:1px solid #e7e5e4;padding:6px 5px;vertical-align:top;text-align:left;font-size:13px}.gcsf-m th{font-size:11.5px;color:#57534e}'
    + '.gcsf-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.gcsf-tabs button[aria-pressed=true]{background:#b45309;color:#fff;border-color:#b45309}'
    + '.gcsf-warn{background:#fef3c7;border:1px solid #fcd34d;color:#78350f;border-radius:8px;padding:6px 8px;margin:6px 0}.gcsf-bad{background:#fee2e2;border:1px solid #fca5a5;color:#7f1d1d;border-radius:8px;padding:6px 8px;margin:6px 0}'
    + '.gcsf-ok{background:#f0fdf4;border:1px solid #86efac;color:#14532d;border-radius:8px;padding:6px 8px;margin:6px 0}.gcsf-sign{margin:6px 0}.gcsf-sign input{border:1px solid #d6d3d1;border-radius:7px;padding:6px;font:14px Arial}'
    + '.gcsf-ct{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:4px 0 8px}.gcsf-tag{display:inline-block;background:#fef3c7;color:#78350f;border-radius:999px;padding:2px 9px;font:700 11.5px Arial}'
    + '.gcsf-chip{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font:700 11px Arial;vertical-align:middle;white-space:nowrap}'
    + '#gcsf-hub select{max-width:150px;font-size:12.5px;padding:4px}#gcsf-hub td:first-child{min-width:190px;max-width:260px}'
    + '.gcsf-err{color:#991b1b;font-weight:700;font-size:12.5px;margin-top:4px}'
    + '@media (max-width:640px){.gcsf-m{padding:10px}.gcsf td,.gcsf th,.gcsf-m td,.gcsf-m th{font-size:12px}.gcsf-hide-s{display:none}}';
  (D.head || D.documentElement).appendChild(st);
}
function modal(title, inner, opt){
  css(); opt = opt || {}; var old = D.getElementById(opt.id || 'gcsf-modal'); if (old) old.remove();
  var ov = D.createElement('div'); ov.className = 'gcsf-ov'; ov.id = opt.id || 'gcsf-modal'; ov.setAttribute('data-gc-keep', '1');
  ov.innerHTML = '<div class="gcsf-m" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><h2>' + esc(title) + (opt.lang !== false ? ' ' + langBtn() : '') + '</h2><div data-body>' + inner + '</div><div class="gcsf-err" data-err></div><div class="acts">' + (opt.acts || '') + '<button type="button" data-sf="x">' + tr('Close', 'Cerrar') + '</button></div></div>';
  ov.addEventListener('click', function(e){ if (e.target === ov) ov.remove(); });
  D.body.appendChild(ov); return ov;
}
function errIn(ov, m){ var e = ov && ov.querySelector('[data-err]'); if (e) e.textContent = m || ''; }
function logoSrc(){ try { return s(W.GC_LOGO_PRINT || W.GC_LOGO_B64) || '/grayco-logo.jpg'; } catch (e) { return '/grayco-logo.jpg'; } }
function brand(ctx){ ctx = Object.assign({}, ctx || {}); try { if (!ctx.head && typeof W._gcDocHeader === 'function') ctx.head = W._gcDocHeader({}); } catch (e) {} ctx.logo = ctx.logo || logoSrc(); return ctx; }
function openPaper(id, lng, ctx){ var K = C(); if (!K) return; var h = K.paper(id, lng || lang(), brand(ctx)); if (!h) return; try { if (W._gcOpenDocHTML) { W._gcOpenDocHTML(h); return; } } catch (e) {} var w = W.open('', '_blank'); if (w) { w.document.write(h); w.document.close(); } }
function coordName(){ return COORD.set ? COORD.name || COORD.email : ''; }

/* ═════ the job's 🦺 Safety docs panel ═════ */
var DOC_BTNS = { jha: ['jha', '📋', 'Job hazard assessment', 'Evaluación de peligros'], ecard: ['ecard', '🚑', 'Site emergency card', 'Tarjeta de emergencia'], sign_ozone: ['sign_ozone', '🪧', 'Ozone sign', 'Letrero de ozono'], sign_lead: ['sign_lead', '🪧', 'Lead sign', 'Letrero de plomo'],
  sub_ack: ['sub_ack', '✍', 'Sub acknowledgment', 'Acuse del subcontratista'], hepb: ['hepb', '💉', 'Hepatitis B offer', 'Oferta hepatitis B'], renovate_right: ['', '📗', 'Renovate Right (staff hand it over — ☣️ card)', 'Renovate Right (lo entrega el personal — tarjeta ☣️)'], asb_test: ['', '🧪', 'Asbestos test before disturbing', 'Prueba de asbesto antes de tocar'], signin: ['signin', '🖨', 'Sign-in sheet', 'Hoja de asistencia'], daily: ['', '🗓', 'Daily safety check (daily log)', 'Revisión diaria de seguridad (registro diario)'], chemlist: ['chemlist', '🧪', 'Chemical / SDS list for the job', 'Lista de químicos / SDS del trabajo'] };
var RN = { jha: ['Job hazard assessment (JHA)', 'Evaluación de peligros (JHA)'], ecard: ['Site emergency card', 'Tarjeta de emergencia'], subs: ['Sub safety acknowledgment', 'Acuse de seguridad del subcontratista'], chem: ['Chemical / SDS list for the job', 'Lista de químicos / SDS'], daily: ['Daily safety check (daily log)', 'Revisión diaria de seguridad'],
  train: ['Restoration Safety Program training', 'Capacitación del Programa de Seguridad'], lead: ['Lead RRP items (pre-1978)', 'Requisitos de plomo RRP (antes de 1978)'], asb: ['Asbestos test prompt (pre-1981 / suspect)', 'Prueba de asbesto (antes de 1981 / sospechoso)'], bbp: ['Bloodborne pathogens + hepatitis B offer', 'Patógenos de la sangre + oferta de hepatitis B'],
  mold: ['Mold PPE level on the JHA', 'Nivel de EPP para moho'], fire: ['Fire / smoke PPE level on the JHA', 'Nivel de EPP de fuego / humo'], ozone: ['Ozone "do not enter" sign', 'Letrero de ozono "no entrar"'], incident: ['Incident / near-miss report + review', 'Reporte de incidente + revisión'] };
function rn(id){ var x = RN[id]; return x ? tr(x[0], x[1]) : id; }
function statusChip(st){ var K = C(); return st === 'done' ? '<span class="chip ok">✅ ' + tr('Done', 'Listo') + '</span>' : st === 'ask' ? '<span class="chip ask">⏳ ' + tr('Waiting for approval', 'Esperando aprobación') + '</span>' : st === 'check' ? '<span class="chip chk">☑ ' + tr('Check the ☣️ card', 'Revise la tarjeta ☣️') + '</span>' : st === 'nobody' ? '<span class="chip chk">' + tr('Nobody assigned yet', 'Nadie asignado aún') + '</span>' : st === 'notdue' ? '<span class="chip chk">' + tr('Not due (no super / APM)', 'No aplica (sin superintendente / APM)') + '</span>' : st === 'later' ? '<span class="chip chk">' + tr('After the work day starts', 'Cuando empiece el día') + '</span>' : st === 'optional' ? '<span class="chip chk">' + tr('Optional — open / print', 'Opcional — abrir / imprimir') + '</span>' : '<span class="chip miss">⚠ ' + tr('Missing', 'Falta') + '</span>'; }
function amPm(p){ var l = leadOf(p), me = myEmail(); return !!((l.email && l.email === me) || (l.name && low(l.name) === low(myName()))); }
function canApprove(p, r){ var to = r.askTo || 'pm'; return admin() || (to === 'pm' && amPm(p)) || (to === 'coord' && isCoord()); }
function panelHtml(p, E){
  var K = C(), f = E.facts, lead = leadOf(p), ad = admin() || isCoord();
  var facts = [f.scope === 'com' ? tr('COMMERCIAL', 'COMERCIAL') : tr('RESIDENTIAL', 'RESIDENCIAL') + (f.scopeSet ? '' : tr(' (not set on the job — treated as residential)', ' (sin marcar — se trata como residencial)')), f.resto ? tr('restoration', 'restauración') : '', f.cat3 ? 'Cat 3' : '', f.mold ? tr('mold', 'moho') : '', f.fire ? tr('fire', 'fuego') : '', f.odor ? tr('odor / ozone', 'olor / ozono') : '', f.year ? tr('built ', 'construido ') + f.year : tr('year built unknown', 'año desconocido'), f.subs.length ? f.subs.length + ' sub' + (f.subs.length > 1 ? 's' : '') : ''].filter(Boolean).join(' · ');
  var h = '<h3>🦺 ' + tr('Safety docs', 'Documentos de seguridad') + ' ' + (E.missing ? '<span class="gcsf-chip">' + chipHtml(E.missing) + '</span>' : f.scope === 'res' ? '<span class="chip chk">🏠 ' + tr('Residential — every paper optional (there if you need it)', 'Residencial — todo opcional (si lo necesita)') + '</span>' : '<span class="chip ok">✅ ' + tr('all done', 'todo listo') + '</span>') + (E.block.length ? '<span class="chip miss">⛔ ' + tr('blocks clock-in', 'bloquea la entrada') + '</span>' : '') + langBtn() + '<button type="button" data-sf="hub">' + tr('🦺 Safety program', '🦺 Programa') + '</button></h3>'
    + '<div class="m">' + esc(facts) + ' · ' + tr('Job PM: ', 'PM del trabajo: ') + '<b>' + esc(lead.name || tr('not set', 'sin asignar')) + '</b> · ' + tr('Nothing here is ever sent to the customer.', 'Nada de esto se envía al cliente.') + '</div>';
  h += '<table><tr><th>' + tr('When', 'Cuándo') + '</th><th>' + tr('Documents', 'Documentos') + '</th><th class="gcsf-hide-s">' + tr('Who signs', 'Quién firma') + '</th><th>' + tr('Status', 'Estado') + '</th></tr>';
  E.rows.forEach(function(r){
    var docs = r.docs.map(function(d){
      if (/^course:/.test(d)) return '<button type="button" data-sf="train">🎓 ' + tr('Restoration Safety Program', 'Programa de Seguridad') + (/#bbp/.test(d) ? tr(' — part 6', ' — parte 6') : '') + '</button>';
      if (/^jha:/.test(d)) return '<button type="button" data-sf="jha">📋 ' + tr('PPE level on the JHA', 'Nivel de EPP en la evaluación') + '</button>';
      var b = DOC_BTNS[d]; if (!b) return esc(d);
      if (d === 'jha') return '<button type="button" class="pri" data-sf="jha">📋 ' + tr(C().latest(obj(p.safety).jha) ? 'Open / redo' : 'Fill in', C().latest(obj(p.safety).jha) ? 'Abrir / repetir' : 'Llenar') + ' — ' + tr(b[2], b[3]) + '</button>';
      if (d === 'ecard') return '<button type="button" class="pri" data-sf="ecard">🚑 ' + tr(b[2], b[3]) + '</button>';
      if (d === 'sign_ozone' || d === 'sign_lead') return '<button type="button" data-sf="paper" data-id="' + d + '">' + b[1] + ' ' + tr(b[2], b[3]) + ' (EN/ES)</button>' + (d === 'sign_ozone' ? '<button type="button" data-sf="mark" data-k="ozone">' + tr('✓ Posted', '✓ Puesto') + '</button>' : '');
      if (d === 'daily') return '<button type="button" class="pri" data-sf="daily">🗓 ' + tr('Daily safety check (in the daily log)', 'Revisión diaria (en el registro diario)') + '</button>';
      if (d === 'chemlist') return '<button type="button" data-sf="paper" data-id="chemlist">🧪 ' + tr('Chemical / SDS list', 'Lista de químicos / SDS') + '</button><button type="button" data-sf="mark" data-k="chem">' + tr('✓ List done for this job', '✓ Lista lista para este trabajo') + '</button>';
      if (d === 'signin') return '<button type="button" data-sf="paper" data-id="signin">🖨 ' + tr('Sign-in sheet (EN/ES)', 'Hoja de asistencia (EN/ES)') + '</button><button type="button" data-sf="mark" data-k="signin">' + tr('✓ Toolbox talk held', '✓ Charla realizada') + '</button>';
      if (d === 'incident') return '<button type="button" data-sf="hub" data-tab="inc">🚑 ' + tr('Incident report / review', 'Reporte / revisión de incidente') + '</button>';
      if (d === 'sub_ack') return '<button type="button" data-sf="paper" data-id="sub_ack">✍ ' + tr(b[2], b[3]) + ' (EN/ES)</button>';
      if (d === 'hepb') return '<button type="button" data-sf="hub" data-tab="people">💉 ' + tr(b[2], b[3]) + '</button>';
      if (d === 'renovate_right') return '<span class="m">📗 ' + tr(b[2], b[3]) + '</span> <button type="button" data-sf="mark" data-k="lead">' + tr('✓ Lead items done', '✓ Requisitos de plomo listos') + '</button>';
      if (d === 'asb_test') return '<button type="button" data-sf="mark" data-k="asb">🧪 ' + tr('Record: tested / not disturbing', 'Anotar: probado / no se toca') + '</button>';
      return '';
    }).join(' ');
    var ppl = r.people.length ? '<div class="ppl">' + r.people.map(function(x){ return (x.ok ? '✅ ' : r.optional ? '○ ' : '⚠ ') + '<b>' + esc(x.name) + '</b>' + (x.why ? ' — <span class="' + (r.optional ? 'm' : 'why') + '">' + esc(x.why) + '</span>' : '') + (r.id === 'subs' && !x.ok ? ' <button type="button" data-sf="subsign" data-n="' + esc(x.name) + '">' + tr('✍ Record signed', '✍ Anotar firmado') + '</button>' : ''); }).join('<br>') + '</div>' : '';
    var who = t(K.WHO[r.who]) + (r.who === 'lead' && lead.name ? ': ' + esc(lead.name) : '');
    var mode = '<div class="m">' + esc(t(K.MODE_T[r.mode])) + ' · ' + esc(t(K.SCOPE_T[r.scope] || K.SCOPE_T.both)) + (r.since && r.status === 'missing' ? ' · ' + tr('missing since ', 'falta desde ') + r.since : '') + (r.optional ? ' · ' + tr('optional on residential', 'opcional en residencial') : r.rule.before ? ' · ' + (r.gate === 'block' ? tr('⛔ Block before work', '⛔ Bloquear antes de trabajar') : tr('Warn before work', 'Avisar antes de trabajar')) : '') + (obj(obj(p.safety).over)[r.id] ? ' · ' + tr('override', 'cambio') + ': ' + esc(obj(p.safety.over[r.id]).why) : '') + '</div>';
    var askB = r.status === 'ask' && canApprove(p, r) ? '<br><button type="button" class="pri" data-sf="approve" data-r="' + r.id + '">✅ ' + tr('Approve', 'Aprobar') + '</button><button type="button" data-sf="deny" data-r="' + r.id + '">✗ ' + tr('No', 'No') + '</button>' : '';
    h += '<tr data-rule="' + r.id + '"><td><b>' + esc(rn(r.id)) + '</b><div class="m">' + esc(t(r.rule.t)) + '</div>' + mode + (r.note ? '<div class="m">' + esc(r.note) + '</div>' : '') + '</td><td>' + docs + ppl + '</td><td class="gcsf-hide-s">' + who + '</td><td>' + statusChip(r.status) + askB + (admin() ? '<br><button type="button" data-sf="over" data-r="' + r.id + '">⚙ ' + tr('Override', 'Cambiar') + '</button>' : '') + '</td></tr>';
  });
  if (!E.rows.length) h += '<tr><td colspan="4" class="m">' + tr('No safety papers needed for this job right now.', 'Este trabajo no necesita documentos de seguridad por ahora.') + '</td></tr>';
  h += '</table>';
  if (admin()) { var off = K.RULES.filter(function(r){ return !E.rows.some(function(x){ return x.id === r.id; }) && obj(obj(p.safety).over)[r.id]; }); if (off.length) h += '<div class="m">⚙ ' + tr('Overridden off on this job: ', 'Apagado en este trabajo: ') + off.map(function(r){ return esc(t(r.t)) + ' (' + esc(p.safety.over[r.id].why) + ')'; }).join(' · ') + '</div>'; }
  return h;
}
var LAST = { pid: '', h: '' };
function openPid(){ try { var op = W._gcOpenProject; return op && op.id ? s(op.id) : ''; } catch (e) { return ''; } }
function findBack(){ var m = D.querySelector('main'); if (!m) return null; var bs = m.getElementsByTagName('button'); for (var i = 0; i < bs.length && i < 80; i++) if (/^\s*←\s*All Projects\s*$/.test(bs[i].textContent || '')) return bs[i]; return null; }
var LOADED = {};
function paintJob(force){
  try {
    if (D.hidden || !C()) return; var pid = openPid(), p = pid ? proj(pid) : null, cur = D.getElementById('gcsf-job');
    if (!p) { if (cur) cur.remove(); return; }
    var E0 = evalJob(p); if (!E0 || !E0.rows.length && !E0.facts.field) { if (cur) cur.remove(); return; }
    /* opening the panel = the rules check: load the crew's training once per job open (no timer) */
    if (LOADED[pid] !== true && LOADED[pid] !== 'busy') { LOADED[pid] = 'busy'; Promise.all(E0.facts.crew.map(function(c){ return trainOf(c.email); })).then(function(){ LOADED[pid] = true; stampAssigned(p); checkJob(proj(pid) || p); paintJob(true); }, function(){ LOADED[pid] = true; }); }
    var back = findBack(); if (!back || typeof W._gcJobBox !== 'function') return; var box = W._gcJobBox(back); if (!box) return; css();
    var h = panelHtml(p, E0);
    if (!force && cur && cur.__h === h && box.contains(cur)) return;
    var a = D.activeElement; if (cur && a && cur.contains(a) && /SELECT|INPUT|TEXTAREA/.test(a.tagName)) return;
    if (!cur) { cur = D.createElement('div'); cur.id = 'gcsf-job'; cur.className = 'gcsf'; cur.setAttribute('data-gc-keep', '1'); cur.setAttribute('role', 'region'); cur.setAttribute('aria-label', 'Safety docs'); }
    cur.setAttribute('data-pid', pid); cur.__h = h; cur.innerHTML = h;
    if (!box.contains(cur)) { var ec = D.getElementById('gc-ec'); if (ec && ec.parentElement === box) box.insertBefore(cur, ec.nextSibling); else box.insertBefore(cur, box.firstChild); }
  } catch (e) { W.__gcSfErr = String(e && e.stack || e); }
}
/* the rules check (panel open / job save; the server's nightly sweep does the same): keep when each paper went missing;
   more than 2 work days missing, or a ⛔ Block overridden → one escalation to the Safety Coordinator (the owners while none is set) */
function checkJob(p){
  try {
    var K = C(); if (!K || !p || K.jobScope(p) !== 'com') return; var E = evalJob(p); if (!E) return; var S = obj(p.safety), ms = obj(S.missSince), esc0 = obj(S.esc), td = today(), ch = {}, any = false, out = [];
    E.rows.forEach(function(r){ if (r.status === 'missing' && !ms[r.id]) { ch[r.id] = td; any = true; } if (r.status !== 'missing' && ms[r.id]) { ch[r.id] = null; any = true; } /* owner 12/10: no escalations for missing papers */ });
    if (!any && !out.length) return;
    saveJob(p.id, function(S2){ var m = obj(S2.missSince); Object.keys(ch).forEach(function(k){ if (ch[k]) m[k] = ch[k]; else delete m[k]; }); S2.missSince = m; if (out.length) { S2.esc = obj(S2.esc); out.forEach(function(r){ S2.esc[r.id + '@' + r.since] = td; }); } });
    if (out.length) escalate(p, 'stale', out.map(function(r){ return t(r.rule.t).split(':')[0] + ' (' + tr('missing since ', 'falta desde ') + r.since + ')'; }));
  } catch (e) { warn(e); }
}
/* escalations are To-Do lines only (owner 12/10: no texts / e-mails / digests for missing safety papers) — kept on the job: S.esc (stale) and S.overLog (overrides) */
function escalate(){ return null; }
/* the rules check on job save (owner 12/10): the CRM's own save of 'projects' → the commercial jobs changed in the last 10 minutes (one-shot, no timer) */
var SEEN = {}, SAVEQ = false;
function onSave(){ if (SAVEQ) return; SAVEQ = true; later(function(){ SAVEQ = false; try { var cut = Date.now() - 6e5; projects().forEach(function(p){ if (!p || !p.id) return; var u = s(p.updatedAt); if (SEEN[p.id] === u) return; SEEN[p.id] = u; if (Date.parse(u) > cut) checkJob(p); }); } catch (e) { warn(e); } }, 1500); }
function hookSave(){ ['_supaUpsertNow', '_supaUpsert'].forEach(function(k){ try { var f = W[k]; if (typeof f !== 'function' || f.__gcsf) return; var g = function(key){ var r = f.apply(this, arguments); if (key === 'projects') onSave(); return r; }; try { Object.keys(f).forEach(function(x){ g[x] = f[x]; }); } catch (e) {} g.__gcsf = true; W[k] = g; } catch (e) {} }); }
hookSave();   /* the flag is copied by the outer stale-gate wrapper, so this wraps once; the heartbeat re-checks in case the function is replaced */
W._gcSafetyCheckJob = function(pid){ var p = proj(pid); if (p) checkJob(p); };
/* Cat 3 / trauma: the first day each person is on it starts their 10-working-day hepatitis B clock (kept on the job) */
function stampAssigned(p){
  var E = evalJob(p); if (!E || !E.facts.cat3) return; var have = obj(obj(p.safety).bbpAssigned), add = {};
  E.facts.crew.forEach(function(c){ if (c.email && !have[c.email]) add[c.email] = today(); });
  if (Object.keys(add).length) saveJob(p.id, function(S){ S.bbpAssigned = Object.assign({}, obj(S.bbpAssigned), add); });
}
/* the small amber chip on the job's row / card in the Projects list (owner 12/10: "⚠ 1 safety doc" — no popups, bars or sounds) */
var CHIPC = {};
function chipFor(p){ var k = s(p.updatedAt) + '|' + s(CFG.updatedAt) + '|' + today(); var c = CHIPC[p.id]; if (c && c.k === k) return c.n; var E = null; try { E = evalJob(p); } catch (e) {} var n = E ? E.missing : 0; CHIPC[p.id] = { k: k, n: n }; return n; }
function chipHtml(n){ return n ? '⚠ ' + n + tr(' safety doc' + (n > 1 ? 's' : ''), n > 1 ? ' docs de seguridad' : ' doc de seguridad') : ''; }
/* the sub list: a small mark when the sub signed the safety acknowledgment in the last 12 months (optional — never a chip or To-Do) */
function paintSubMarks(){ try { var hs = D.querySelectorAll('[data-gcsb-row]'); if (!hs.length) return; var td = today(), K = C(); Array.prototype.forEach.call(hs, function(h){ var id = h.getAttribute('data-gcsb-row'), r = subRecs().filter(function(x){ return s(x.id) === s(id); })[0], a = obj(r && r.safetyAck), okA = !!(a.at && K.addMonths(a.at.slice(0, 10), 12) > td);
    var cur = h.nextElementSibling && h.nextElementSibling.getAttribute && h.nextElementSibling.getAttribute('data-gcsf-sub') ? h.nextElementSibling : null;
    if (!okA) { if (cur) cur.remove(); return; } if (!cur) { cur = D.createElement('span'); cur.setAttribute('data-gcsf-sub', id); cur.style.cssText = 'margin-left:4px;font:700 11px Arial;color:#166534'; h.insertAdjacentElement('afterend', cur); }
    var tx = '🦺✓'; if (cur.textContent !== tx) { cur.textContent = tx; cur.title = tr('Safety acknowledgment signed ', 'Acuse de seguridad firmado ') + a.at.slice(0, 10) + (a.signer ? ' — ' + a.signer : ''); } }); } catch (e) {} }
function paintChips(){
  try { if (D.hidden || !C()) return; var els = D.querySelectorAll('[data-co-job]'); if (!els.length) return; css();
    Array.prototype.forEach.call(els, function(el){ if (el.closest('#gcsf-job')) return; var pid = el.getAttribute('data-co-job'), p = proj(pid); var host = el.parentElement; if (!p || !host) return;
      var n = chipFor(p), cur = host.querySelector(':scope > .gcsf-chip'); var h = chipHtml(n);
      if (!n) { if (cur) cur.remove(); return; }
      if (!cur) { cur = D.createElement('span'); cur.className = 'gcsf-chip'; cur.setAttribute('data-gcsf-chip', pid); cur.setAttribute('role', 'status'); el.insertAdjacentElement('afterend', cur); }
      if (cur.textContent !== h) { cur.textContent = h; cur.title = tr('Missing safety papers — open the job → 🦺 Safety docs', 'Faltan documentos de seguridad — abra el trabajo → 🦺'); } });
  } catch (e) { W.__gcSfErr = String(e && e.stack || e); }
}
try { if (typeof W.__GC_BEAT === 'function') W.__GC_BEAT('safety docs (SAFETYTRAIN)', function(){ hookSave(); paintJob(false); paintChips(); paintSubMarks(); }); } catch (e) { warn(e); }

/* ═════ the job hazard assessment ═════ */
function jhaForm(pid, opt){
  var K = C(), p = proj(pid); if (!K || !p) return; opt = opt || {};
  var quick = K.jobScope(p) === 'res' && !opt.full && !(K.latest(obj(p.safety).jha) || {}).full;
  var S = obj(p.safety), last = K.latest(S.jha), a = obj(last && last.a), view = last && !opt.redo, n = arr(S.jha).filter(function(x){ return x && !x.void; }).length;
  /* prefill everything the CRM already knows (owner 12/10): the PM only ticks / changes and signs */
  if (!last) { var F0 = (evalJob(p) || {}).facts || {}; a = { year: F0.year || '', cat: F0.cat3 ? '3' : '', mold: !!F0.mold, soot: !!F0.fire, ozone: !!F0.odor, occ: /occupied|tenant|resident/i.test(s(p.notes)) }; }
  var item = function(i){ var v = a[i[0]], k = i[2] || 'check', id = 'gcsf-j-' + i[0], dis = view ? ' disabled' : '';
    if (k === 'check') return '<label class="row"><input type="checkbox" data-j="' + i[0] + '"' + (v ? ' checked' : '') + dis + '> <span>' + esc(t(i[1])) + '</span></label>';
    if (k === 'cat') return '<div class="row"><span>' + esc(t(i[1])) + ':</span> ' + ['1', '2', '3'].map(function(c){ return '<label style="display:inline"><input type="radio" name="gcsf-cat" data-j="cat" value="' + c + '"' + (s(v) === c ? ' checked' : '') + dis + '> ' + c + '</label>'; }).join(' ') + '</div>';
    return '<label for="' + id + '">' + esc(t(i[1])) + '</label><input id="' + id + '" data-j="' + i[0] + '" type="' + (k === 'num' || k === 'year' ? 'number' : 'text') + '" value="' + esc(v || '') + '"' + dis + (k === 'year' ? ' min="1700" max="2100" placeholder="' + tr('blank = unknown', 'vacío = no se sabe') + '"' : '') + '>'; };
  var crewN = crewOf(p).map(function(c){ return c.name; }).join(', '), subN = subsOf(p).join(', '), contact = [s(p.client), s(p.clientPhone || p.phone), s(p.contactName || p.siteContact)].filter(Boolean).join(' · ');
  var known = '<div class="gcsf-ok" style="font-size:12.5px">' + tr('From the job: ', 'Del trabajo: ') + [esc(s(p.address)), esc(s(p.type || p.jobType || p.lossType)), (a.year ? tr('built ', 'construido ') + esc(a.year) : ''), (a.cat ? tr('water Cat ', 'agua Cat ') + esc(a.cat) : ''), (a.mold ? tr('mold', 'moho') : ''), contact ? tr('contact: ', 'contacto: ') + esc(contact) : '', crewN ? tr('crew: ', 'cuadrilla: ') + esc(crewN) : '', subN ? tr('subs: ', 'subcontratistas: ') + esc(subN) : ''].filter(Boolean).join(' · ') + '</div>';
  var inner = known + '<div class="m">' + esc(s(p.name)) + ' — ' + esc(s(p.address)) + (last ? ' · v' + n + ' · ' + esc(s(obj(last.sig).name)) + ' · ' + esc(s(last.at).slice(0, 16).replace('T', ' ')) : '') + '</div>'
    + (view ? '<div class="gcsf-ok">✍ ' + tr('Signed by the job lead. To change anything, redo it — every version is kept in the job file.', 'Firmada por el líder del trabajo. Para cambiar algo, repítala — cada versión se guarda en el expediente del trabajo.') + '</div>' : '<div class="gcsf-warn">' + tr('Walk the loss before any crew starts work. Redo it if conditions change (new water, collapse, lead or asbestos found).', 'Recorra el daño antes de que empiece cualquier cuadrilla. Repítala si cambian las condiciones (agua nueva, derrumbe, se encuentra plomo o asbesto).') + '</div>');
  if (quick) inner += '<div class="m">🏠 ' + tr('Residential — quick version: the key hazard checks only. ', 'Residencial — versión rápida: solo los peligros clave. ') + (view ? '' : '<button type="button" data-sfj="full">' + tr('Use the full form', 'Usar el formulario completo') + '</button>') + '</div>';
  K.JHA.forEach(function(g){ var its = quick ? g.items.filter(function(i){ return K.JHA_QUICK.indexOf(i[0]) >= 0; }) : g.items; if (its.length) inner += '<h4>' + esc(t(g.t)) + '</h4>' + its.map(item).join(''); });
  inner += '<h4>' + tr('Controls chosen (remove the hazard, substitute, engineering, administrative, then PPE)', 'Controles escogidos (eliminar, sustituir, ingeniería, administrativos y al final EPP)') + '</h4><textarea data-j="controls"' + (view ? ' disabled' : '') + '>' + esc(s(last && last.controls)) + '</textarea>'
    + '<h4>' + tr('PPE level for this job', 'Nivel de EPP para este trabajo') + '</h4><select data-j="ppe"' + (view ? ' disabled' : '') + '><option value="">—</option>' + K.PPE_LEVELS.map(function(x){ return '<option value="' + x[0] + '"' + (s(last && last.ppe) === x[0] ? ' selected' : '') + '>' + esc(t(x[1])) + '</option>'; }).join('') + '</select> <input data-j="ppeNote" placeholder="' + tr('extra PPE (optional)', 'EPP adicional (opcional)') + '" value="' + esc(s(last && last.ppeNote)) + '"' + (view ? ' disabled' : '') + '>'
    + (view ? '' : '<h4>' + tr('Job lead signature', 'Firma del líder del trabajo') + '</h4><label>' + tr('Type your full name to sign', 'Escriba su nombre completo para firmar') + ' <input data-j="signer" value="' + esc(myName()) + '"></label>');
  var acts = '<button type="button" data-sfj="print" data-l="en">🖨 EN</button><button type="button" data-sfj="print" data-l="es">🖨 ES</button>' + (view ? '<button type="button" class="pri" data-sfj="redo">↻ ' + tr('Redo (new version)', 'Repetir (nueva versión)') + '</button>' : '<button type="button" class="pri" data-sfj="save">✍ ' + tr('Sign and save to the job file', 'Firmar y guardar en el expediente') + '</button>');
  var ov = modal('📋 ' + t({ en: 'Job Hazard Assessment', es: 'Evaluación de Peligros del Trabajo' }) + (quick ? tr(' — quick (residential)', ' — rápida (residencial)') : ''), inner, { id: 'gcsf-jha', acts: acts });
  ov.querySelector('[data-body]').addEventListener('click', function(e){ var b = e.target.closest('[data-sfj="full"]'); if (b) jhaForm(pid, { redo: true, full: true }); });
  ov.setAttribute('data-pid', pid); if (opt.redo) ov.setAttribute('data-redo', '1'); if (opt.full) ov.setAttribute('data-full', '1');
  var read = function(){ var o = { a: {} }; Array.prototype.forEach.call(ov.querySelectorAll('[data-j]'), function(el){ var k = el.getAttribute('data-j'); if (el.type === 'radio') { if (el.checked) o.a.cat = el.value; return; } var v = el.type === 'checkbox' ? el.checked : s(el.value); if (k === 'controls' || k === 'ppe' || k === 'ppeNote' || k === 'signer') o[k] = v; else o.a[k] = v; }); return o; };
  ov.querySelector('.acts').addEventListener('click', function(e){
    var b = e.target.closest('[data-sfj]'); if (!b) return; var k = b.getAttribute('data-sfj');
    if (k === 'print') { var o = view ? last : Object.assign(read(), { at: nowIso(), sig: {} }); openPaper('jha', b.getAttribute('data-l'), { job: { name: p.name, address: p.address }, jha: o }); return; }
    if (k === 'redo') { jhaForm(pid, { redo: true }); return; }
    var o2 = read(); if (!o2.ppe) { errIn(ov, tr('Pick the PPE level.', 'Escoja el nivel de EPP.')); return; } if (!o2.controls) { errIn(ov, tr('Write the controls chosen.', 'Escriba los controles escogidos.')); return; } if (s(o2.signer).length < 3) { errIn(ov, tr('Type your full name to sign.', 'Escriba su nombre completo para firmar.')); return; }
    var rec = { id: uid('JHA'), v: n + 1, at: nowIso(), a: o2.a, controls: o2.controls, ppe: o2.ppe, ppeNote: o2.ppeNote, lang: lang(), full: !quick, sig: { name: o2.signer, email: myEmail(), at: nowIso() } };
    if (saveJob(pid, function(S){ S.jha = arr(S.jha).concat([rec]); })) { ov.remove(); toast(tr('📋 Job hazard assessment v' + rec.v + ' signed and saved in the job file.', '📋 Evaluación v' + rec.v + ' firmada y guardada en el expediente.')); }
    else errIn(ov, tr('Could not save — try again.', 'No se pudo guardar — intente de nuevo.'));
  });
  return ov;
}
function ecardForm(pid){
  var p = proj(pid); if (!p) return; var e = obj(obj(p.safety).ecard), lead = leadOf(p);
  var f = function(k, en, es, v){ return '<label>' + tr(en, es) + '<br><input data-e="' + k + '" style="width:100%" value="' + esc(v != null ? v : s(e[k])) + '"></label>'; };
  var inner = '<div class="m">' + tr('At the start of each job the crew knows the site address, two ways out, the meeting point and the nearest hospital.', 'Al empezar cada trabajo la cuadrilla sabe la dirección, dos salidas, el punto de reunión y el hospital más cercano.') + '</div>'
    + f('address', 'Site address', 'Dirección de la obra', s(e.address) || s(p.address)) + f('exit1', 'Exit 1', 'Salida 1') + f('exit2', 'Exit 2', 'Salida 2') + f('meet', 'Meeting point', 'Punto de reunión') + f('hospital', 'Nearest hospital', 'Hospital más cercano') + f('hospitalAddr', 'Hospital address / phone', 'Dirección / teléfono del hospital') + f('lead', 'Job lead (cell)', 'Líder del trabajo (celular)', s(e.lead) || lead.name);
  var ov = modal('🚑 ' + tr('Site emergency card', 'Tarjeta de emergencia de la obra'), inner, { id: 'gcsf-ecard', acts: '<button type="button" data-sfe="print" data-l="en">🖨 EN</button><button type="button" data-sfe="print" data-l="es">🖨 ES</button><button type="button" class="pri" data-sfe="save">' + tr('Save', 'Guardar') + '</button>' });
  var read = function(){ var o = {}; Array.prototype.forEach.call(ov.querySelectorAll('[data-e]'), function(el){ o[el.getAttribute('data-e')] = s(el.value); }); return o; };
  ov.querySelector('.acts').addEventListener('click', function(ev){ var b = ev.target.closest('[data-sfe]'); if (!b) return;
    if (b.getAttribute('data-sfe') === 'print') { openPaper('ecard', b.getAttribute('data-l'), { job: { name: p.name, address: p.address }, ecard: read(), coordinator: coordName() }); return; }
    var o = read(); if (!o.address || !o.exit1 || !o.exit2 || !o.meet || !o.hospital) { errIn(ov, tr('Fill in the address, both exits, the meeting point and the hospital.', 'Llene la dirección, las dos salidas, el punto de reunión y el hospital.')); return; }
    o.at = nowIso(); o.by = myName(); saveJob(pid, function(S){ S.ecard = o; S.ecardLog = arr(S.ecardLog).concat([o]); }); ov.remove(); toast(tr('🚑 Site emergency card saved.', '🚑 Tarjeta de emergencia guardada.')); });
}

/* ═════ field ⏱ clock-in / start on a job: Block or Warn ═════ */
function startGuard(p, go){
  try {
    var E = evalJob(p); if (!E) return false;
    var miss = E.rows.filter(function(r){ return r.status === 'missing' && r.rule.before; }); if (!miss.length) return false;
    var block = miss.filter(function(r){ return r.gate === 'block'; }), ov2 = obj(obj(p.safety).startOk)[today()];
    var list = miss.map(function(r){ return '• ' + t(r.rule.t); }).join('\n');
    if (!block.length || ov2) return false;   /* Warn: nothing pops up — the amber chip on the job and one To-Do line (owner 12/10) */
    var ov = modal('⛔ ' + tr('Safety papers first', 'Primero los documentos de seguridad'), '<div class="gcsf-bad" style="white-space:pre-line">' + esc(tr('These must be signed before work starts on this job:\n', 'Esto se firma antes de empezar en este trabajo:\n') + list) + '</div>'
      + (admin() ? '<label>' + tr('Admin override — reason', 'Cambio de administrador — razón') + '<br><input data-sfo-why style="width:100%"></label>' : '<div class="m">' + tr('An admin can let you start with a reason.', 'Un administrador puede dejarle empezar con una razón.') + '</div>'),
      { id: 'gcsf-block', acts: '<button type="button" class="pri" data-sfb="jha">📋 ' + tr('Fill in now', 'Llenar ahora') + '</button>' + (admin() ? '<button type="button" data-sfb="ok">' + tr('Override and start', 'Cambiar y empezar') + '</button>' : '') });
    ov.querySelector('.acts').addEventListener('click', function(e){ var b = e.target.closest('[data-sfb]'); if (!b) return;
      if (b.getAttribute('data-sfb') === 'jha') { ov.remove(); if (block.some(function(r){ return r.id === 'jha'; })) jhaForm(p.id); else ecardForm(p.id); return; }
      var why = s((ov.querySelector('[data-sfo-why]') || {}).value); if (why.length < 3) { errIn(ov, tr('Write the reason.', 'Escriba la razón.')); return; }
      var rec = { at: nowIso(), by: myName(), why: why, rules: block.map(function(r){ return r.id; }) };
      saveJob(p.id, function(S){ S.startOk = Object.assign({}, obj(S.startOk)); S.startOk[today()] = rec; S.overLog = arr(S.overLog).concat([Object.assign({ kind: 'start' }, rec)]); });
      escalate(p, 'override', block.map(function(r){ return t(r.rule.t).split(':')[0] + ' — ' + tr('Block overridden by ', 'bloqueo pasado por ') + myName() + ': ' + why; }));
      ov.remove(); try { go(p); } catch (x) { warn(x); } });
    return true;
  } catch (e) { warn(e); return false; }
}

/* ═════ 🦺 Safety (the hub) ═════ */
var HUB = { el: null, tab: 'docs', med: null, inc: null };
function open(tab){ if (tab) HUB.tab = tab; later(function(){ var m = D.querySelector('#gcsf-hub .gcsf-m'); if (m) m.style.maxWidth = '1320px'; }, 0); pull().then(function(){ if (HUB.el) hubPaint(); }); if (!COORD.at) { COORD.at = 1; pullCoord().then(function(){ if (HUB.el) hubPaint(); }); } HUB.el = modal('🦺 ' + tr('Restoration Safety Program', 'Programa de Seguridad en Restauración'), '', { id: 'gcsf-hub' }); hubPaint(); return HUB.el; }
var TABS = [['docs', '📄', 'Documents', 'Documentos'], ['rules', '⚙', 'Rules', 'Reglas'], ['people', '👥', 'People', 'Personal'], ['mine', '✍', 'My papers', 'Mis documentos'], ['inc', '🚑', 'Incidents', 'Incidentes'], ['coord', '🦺', 'Safety Coordinator', 'Coordinador de Seguridad']];
function hubPaint(){
  var ov = D.getElementById('gcsf-hub'); if (!ov) { HUB.el = null; return; } HUB.el = ov; var K = C(); if (!K) return;
  var hd = ov.querySelector('h2'); if (hd) hd.innerHTML = '🦺 ' + esc(tr('Restoration Safety Program', 'Programa de Seguridad en Restauración')) + ' ' + langBtn();
  var h = '<div class="gcsf-tabs" role="group">' + TABS.filter(function(x){ return x[0] !== 'people' || admin() || isCoord() || priv(); }).map(function(x){ return '<button type="button" data-sf="tab" data-tab="' + x[0] + '" aria-pressed="' + (HUB.tab === x[0]) + '">' + x[1] + ' ' + tr(x[2], x[3]) + '</button>'; }).join('') + '</div>';
  h += '<div class="m">' + tr('Safety Coordinator: ', 'Coordinador de Seguridad: ') + '<b>' + (COORD.set ? esc(coordName()) : tr('not set — the owners get safety alerts until an owner picks one', 'sin asignar — los dueños reciben las alertas hasta que un dueño escoja uno')) + '</b></div>';
  try { h += ({ docs: tabDocs, rules: tabRules, people: tabPeople, mine: tabMine, inc: tabInc, coord: tabCoord }[HUB.tab] || tabDocs)(); } catch (e) { warn(e); h += '<div class="gcsf-bad">' + esc(e.message) + '</div>'; }
  ov.querySelector('[data-body]').innerHTML = h;
}
function tabDocs(){
  var K = C(), h = '<h4>' + tr('Every safety paper — English and Spanish', 'Todos los documentos de seguridad — inglés y español') + '</h4><table><tr><th>' + tr('Paper', 'Documento') + '</th><th>' + tr('Open / print', 'Abrir / imprimir') + '</th><th class="gcsf-hide-s">' + tr('Kept', 'Se guarda') + '</th></tr>';
  var keep = { jha: tr('on the job (every version)', 'en el trabajo (cada versión)'), ecard: tr('on the job', 'en el trabajo'), hepb: tr('private medical store (owner / admins / Office Manager)', 'registro médico privado'), resp_quest: tr('answers go to the provider; only the clearance is kept (private)', 'las respuestas van al profesional; solo se guarda la autorización (privado)'), fit: tr('private medical store (ENVCOMP fit test, 12-month reminder)', 'registro médico privado (prueba de ajuste, aviso a los 12 meses)'), apx_d: tr('the person\'s safety record', 'registro de seguridad de la persona'), incident: tr('the job + private store; 5 years+, never deleted', 'el trabajo + registro privado; 5 años+, nunca se borra'), osha300: tr('admins / Office Manager only', 'solo administradores / Gerente de Oficina'), osha300a: tr('admins / Office Manager only', 'solo administradores / Gerente de Oficina'), ack: tr('🎓 Training record', 'registro de 🎓 Capacitación'), sub_ack: tr('on the job', 'en el trabajo'), chemlist: tr('🧪 Materials & SDS', '🧪 Materiales y SDS') };
  K.PAPERS.forEach(function(x){ if (x.who === 'priv' && !priv()) return; h += '<tr><td>' + esc(t(x.title)) + '</td><td><button type="button" data-sf="paper" data-id="' + x.id + '" data-l="en">EN</button><button type="button" data-sf="paper" data-id="' + x.id + '" data-l="es">ES</button></td><td class="gcsf-hide-s m">' + esc(keep[x.id] || tr('company papers', 'documentos de la empresa')) + '</td></tr>'; });
  h += '</table><h4>' + tr('Reference documents (the owner\'s PDFs)', 'Documentos de referencia (PDF del dueño)') + '</h4>' + Object.keys(K.FILES).map(function(k){ return '<a class="gctr-btn" style="display:inline-block;margin:2px" href="' + esc(K.FILES[k].url) + '" target="_blank" rel="noopener">📄 ' + esc(t(K.FILES[k].name)) + '</a>'; }).join(' ');
  h += '<div class="m" style="margin-top:6px">' + tr('Also here: 🧪 Materials & SDS (the SDS library, on any phone), 📁 Company documents → Safety, and the fit test / medical clearance in 🛡 Compliance → medical (private).', 'También: 🧪 Materiales y SDS (la biblioteca de SDS, en cualquier teléfono), 📁 Documentos de la empresa → Seguridad, y la prueba de ajuste / autorización médica en 🛡 Cumplimiento → médico (privado).') + '</div>';
  return h;
}
function tabRules(){
  var K = C(), ad = admin(), h = '<h4>' + tr('How each paper is added to jobs', 'Cómo se agrega cada documento a los trabajos') + '</h4><div class="m">' + tr('Checked when a job is opened, created or saved (type, year built, water category, mold, fire / odor, crew, subs) and in the nightly sweep — never on a new timer. Commercial / residential comes from the job\'s Commercial box; a job without it counts as residential. Residential: every paper is optional unless an admin sets it here. Customers never get anything.', 'Se revisa al abrir, crear o guardar un trabajo y en la revisión nocturna — nunca con un reloj nuevo. Comercial / residencial sale de la casilla Comercial del trabajo; sin ella cuenta como residencial. Los clientes nunca reciben nada.') + '</div>';
  var gsel = function(r, k, v){
    if (true) { var o = [['opt', tr('Optional', 'Opcional')], ['warn', r.before ? tr('Warn', 'Avisar') : tr('Required', 'Obligatorio')]].concat(r.before ? [['block', tr('⛔ Block (admin override)', '⛔ Bloquear (cambio de admin)')]] : []);
      if (!ad) return esc((o.filter(function(x){ return x[0] === v; })[0] || o[0])[1]); return '<select data-sf-g' + k + '="' + r.id + '" aria-label="' + k + '">' + o.map(function(x){ return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('') + '</select>'; }
    if (!r.before) return '<span class="m">—</span>'; if (!ad) return v === 'block' ? tr('⛔ Block', '⛔ Bloquear') : tr('Warn', 'Avisar'); return '<select data-sf-g' + k + '="' + r.id + '" aria-label="' + k + '"><option value="warn"' + (v === 'warn' ? ' selected' : '') + '>' + tr('Warn', 'Avisar') + '</option><option value="block"' + (v === 'block' ? ' selected' : '') + '>' + tr('⛔ Block (admin override)', '⛔ Bloquear (cambio de admin)') + '</option></select>'; };
  h += '<div style="overflow-x:auto"><table><tr><th>' + tr('Rule → documents', 'Regla → documentos') + '</th><th>' + tr('Mode', 'Modo') + '</th><th>' + tr('Applies to', 'Aplica a') + '</th><th>' + tr('Before work — commercial', 'Antes — comercial') + '</th><th>' + tr('Residential', 'Residencial') + '</th><th>' + tr('Who fills it — commercial', 'Quién lo llena — comercial') + '</th><th>' + tr('Who fills it — residential', 'Quién lo llena — residencial') + '</th><th>' + tr('Who signs', 'Quién firma') + '</th><th>' + tr('"Ask first" goes to', '"Preguntar" va a') + '</th></tr>';
  var fsel = function(r, k){ var v = K.fillOf(r, CFG, k); if (!ad) return esc(t(K.FILL_T[v])); return '<select data-sf-f' + k + '="' + r.id + '" aria-label="fill ' + k + '">' + K.FILLS.map(function(x){ return '<option value="' + x + '"' + (x === v ? ' selected' : '') + '>' + esc(t(K.FILL_T[x])) + '</option>'; }).join('') + '</select>'; };
  K.RULES.forEach(function(r){
    var m = K.modeOf(r, CFG, {}), sc = K.scopeOf(r, CFG), at = K.askToOf(r, CFG);
    var mSel = ad ? '<select data-sf-mode="' + r.id + '">' + K.MODES.map(function(x){ return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + esc(t(K.MODE_T[x])) + '</option>'; }).join('') + '</select>' : esc(t(K.MODE_T[m]));
    var sSel = sc === 'person' ? '<span class="m">' + esc(t(K.SCOPE_T.person)) + '</span>' : ad ? '<select data-sf-scope="' + r.id + '">' + K.SCOPES.map(function(x){ return '<option value="' + x + '"' + (x === sc ? ' selected' : '') + '>' + esc(t(K.SCOPE_T[x])) + '</option>'; }).join('') + '</select>' : esc(t(K.SCOPE_T[sc]));
    var aSel = ad ? '<select data-sf-askto="' + r.id + '">' + K.ASK_TO.map(function(x){ return '<option value="' + x + '"' + (x === at ? ' selected' : '') + '>' + esc(t(K.ASK_T[x])) + '</option>'; }).join('') + '</select>' : esc(t(K.ASK_T[at]));
    var resNote = '';
    h += '<tr data-rule="' + r.id + '"><td><b title="' + esc(t(r.t)) + '">' + esc(rn(r.id)) + '</b><div class="m">' + r.docs.map(function(d){ return esc(/^course:/.test(d) ? tr('🎓 Restoration Safety Program', '🎓 Programa de Seguridad') : /^jha:/.test(d) ? tr('PPE level on the JHA', 'nivel de EPP en la evaluación') : DOC_BTNS[d] && K.paperTitle(d, lang()) === d ? tr(DOC_BTNS[d][2], DOC_BTNS[d][3]) : K.paperTitle(d, lang())); }).join(' · ') + '</div></td><td>' + mSel + '</td><td>' + sSel + '</td><td>' + gsel(r, 'com', K.gateOf(r, CFG, 'com')) + '</td><td>' + gsel(r, 'res', K.gateOf(r, CFG, 'res')) + resNote + '</td><td>' + fsel(r, 'com') + '</td><td>' + fsel(r, 'res') + '</td><td>' + esc(t(K.WHO[r.who])) + '</td><td>' + aSel + '</td></tr>';
  });
  h += '</table></div>' + (ad ? '<div class="acts" style="position:static"><button type="button" class="pri" data-sf="saverules">' + tr('Save rules', 'Guardar reglas') + '</button></div>' : '<div class="m">' + tr('Admins change the rules.', 'Los administradores cambian las reglas.') + '</div>');
  h += '<h4>' + tr('Who does what', 'Quién hace qué') + '</h4><ul><li>' + tr('The job\'s PM (or APM / job lead) fills in the JHA, the emergency card, incident reports and the OSHA 301 details, adds the job\'s chemicals / SDS, and makes sure the assigned techs and subs sign. The PM gets the to-dos.', 'El PM del trabajo (o APM / líder) llena la evaluación, la tarjeta de emergencia, los reportes de incidentes y los detalles OSHA 301, agrega los químicos / SDS del trabajo y se asegura de que los técnicos y subcontratistas firmen. El PM recibe los pendientes.') + '</li>'
    + '<li>' + tr('The Safety Coordinator only gets: an FYI on serious incidents (8 h / 24 h OSHA reports), an escalation when a ⛔ Block is overridden or a PM leaves a paper missing more than 2 work days, and the yearly 300A reminder. Medical papers stay owner / admin only.', 'El Coordinador de Seguridad solo recibe: un aviso de incidentes graves (reportes a OSHA de 8 h / 24 h), un aviso cuando se pasa por alto un ⛔ Bloqueo o un PM deja un documento faltante más de 2 días hábiles, y el recordatorio anual del 300A. Los documentos médicos son solo para dueños / administradores.') + '</li>'
    + '<li>' + tr('Hepatitis B and respirator records are per person — commercial / residential does not change them.', 'Hepatitis B y respiradores son por persona — comercial / residencial no los cambia.') + '</li>'
    + '<li>' + tr('Job hazard assessment: signed by the PM — no further approval. Incident report: reviewed by the Safety Coordinator (the owners while none is set).', 'Evaluación de peligros: la firma el PM — sin otra aprobación. Reporte de incidente: lo revisa el Coordinador de Seguridad (los dueños mientras no haya uno).') + '</li></ul>';
  var log = arr(CFG.log).slice(-8).reverse(); if (log.length) h += '<h4>' + tr('Changes (kept)', 'Cambios (se guardan)') + '</h4><div class="m">' + log.map(function(x){ return esc(s(x.at).slice(0, 16).replace('T', ' ') + ' · ' + x.by + ' · ' + x.what); }).join('<br>') + '</div>';
  return h;
}
function staffRows(){ return users().filter(function(u){ return /@/.test(s(u.email)); }); }
function tabPeople(){
  var K = C(), P = obj(PPL.people), h = '<h4>' + tr('Restoration Safety Program — acknowledgment and trainer sign-off', 'Programa de Seguridad — acuse y firma del instructor') + '</h4>';
  var rows = staffRows(); rows.forEach(function(u){ if (!TRAIN[low(u.email)]) { TRAIN[low(u.email)] = { known: false }; trainOf(u.email).then(function(){ hubPaint(); }); } });
  h += '<table><tr><th>' + tr('Person', 'Persona') + '</th><th>' + tr('Training', 'Capacitación') + '</th><th>' + tr('Employee signed', 'Firmó el empleado') + '</th><th>' + tr('Trainer', 'Instructor') + '</th></tr>' + rows.map(function(u){ var x = obj(TRAIN[low(u.email)]);
    return '<tr><td>' + esc(u.name || u.email) + '<div class="m">' + esc(u.role || '') + '</div></td><td>' + (!x.known ? '…' : x.done ? '✅' : '⚠ ' + tr('not finished', 'sin terminar')) + '</td><td>' + (obj(x.sig).name ? '✍ ' + esc(x.sig.name) + ' · ' + esc(s(x.sig.at).slice(0, 10)) : '—') + '</td><td>' + (obj(x.trainer).name ? '✍ ' + esc(x.trainer.name) + ' · ' + esc(s(x.trainer.at).slice(0, 10)) : obj(x.sig).name && (admin() || isCoord()) ? '<button type="button" class="pri" data-sf="trainsign" data-e="' + esc(low(u.email)) + '">✍ ' + tr('Sign as trainer', 'Firmar como instructor') + '</button>' : '—') + '</td></tr>'; }).join('') + '</table>';
  h += '<h4>' + tr('Hepatitis B — offer within 10 working days of assignment to Category 3 / trauma work', 'Hepatitis B — ofrecer dentro de 10 días hábiles de la asignación a Categoría 3 / trauma') + '</h4><div class="m">' + tr('The offer date is kept here; the worker\'s answer (accept / decline) goes to the private medical store only. Working days = Monday–Friday (holidays are not skipped).', 'Aquí se guarda la fecha de la oferta; la respuesta del trabajador va solo al registro médico privado. Días hábiles = lunes a viernes (no se saltan los feriados).') + '</div>';
  var asg = {}; projects().forEach(function(p){ var b = obj(obj(p.safety).bbpAssigned); Object.keys(b).forEach(function(e){ if (!asg[e] || b[e] < asg[e].d) asg[e] = { d: b[e], job: s(p.name) }; }); });
  var em = Object.keys(asg);
  h += em.length ? '<table><tr><th>' + tr('Person', 'Persona') + '</th><th>' + tr('Assigned', 'Asignado') + '</th><th>' + tr('Offer by', 'Ofrecer antes de') + '</th><th>' + tr('Offered', 'Ofrecida') + '</th></tr>' + em.map(function(e){ var u = userBy(e) || { name: e }, due = K.hepbDue(asg[e].d), off = s(obj(P[e]).hepbOfferedAt).slice(0, 10), late = !off && due < today();
    return '<tr><td>' + esc(u.name) + '</td><td>' + esc(asg[e].d) + '<div class="m">' + esc(asg[e].job) + '</div></td><td>' + (late ? '<b style="color:#991b1b">' + esc(due) + ' — ' + tr('LATE', 'TARDE') + '</b>' : esc(due)) + '</td><td>' + (off ? '✅ ' + esc(off) : (admin() || isCoord() || priv() ? '<button type="button" class="pri" data-sf="hepboffer" data-e="' + esc(e) + '">' + tr('Mark offered today', 'Marcar ofrecida hoy') + '</button>' : '—')) + '</td></tr>'; }).join('') + '</table>' : '<div class="m">' + tr('Nobody has been put on a Category 3 / trauma job yet.', 'Todavía nadie ha sido asignado a un trabajo de Categoría 3 / trauma.') + '</div>';
  h += '<h4>' + tr('Appendix D (voluntary N95) receipts', 'Recibos del Apéndice D (N95 voluntario)') + '</h4><div class="m">' + (Object.keys(P).filter(function(e){ return obj(P[e].apxD).name; }).map(function(e){ return '✍ ' + esc(P[e].apxD.name) + ' · ' + esc(s(P[e].apxD.at).slice(0, 10)); }).join('<br>') || tr('None signed yet.', 'Ninguno firmado.')) + '</div>';
  h += '<h4>' + tr('Training sign-in sheet', 'Hoja de asistencia') + '</h4><button type="button" data-sf="paper" data-id="signin" data-l="en">🖨 EN</button><button type="button" data-sf="paper" data-id="signin" data-l="es">🖨 ES</button>';
  return h;
}
function tabMine(){
  var me = obj(obj(PPL.people)[myEmail()]), ad = obj(me.apxD), h = '<h4>' + tr('Voluntary respirator use — OSHA Appendix D', 'Uso voluntario de respirador — Apéndice D de OSHA') + '</h4>';
  h += '<div class="m">' + tr('Only if you wear an N95 or other respirator when one is not required. The English text is the one that counts; the Spanish is a translation.', 'Solo si usa una N95 u otro respirador cuando no es obligatorio. El texto en inglés es el que cuenta; el español es una traducción.') + '</div><button type="button" data-sf="paper" data-id="apx_d">📄 ' + tr('Read Appendix D', 'Leer el Apéndice D') + '</button> ';
  h += ad.name ? '<div class="gcsf-ok">✍ ' + esc(ad.name) + ' · ' + esc(s(ad.at).slice(0, 10)) + '</div>' : '<div class="gcsf-sign"><label>' + tr('Your full name', 'Su nombre completo') + ' <input data-sf-apxname value="' + esc(myName()) + '"></label> <button type="button" class="pri" data-sf="apxsign">✍ ' + tr('I received and read Appendix D', 'Recibí y leí el Apéndice D') + '</button></div>';
  h += '<h4>' + tr('Hepatitis B vaccine — your choice (confidential)', 'Vacuna contra la hepatitis B — su decisión (confidencial)') + '</h4><div class="m">' + tr('For sewage, trauma and biohazard work. Free to you. Your choice goes to the private medical store (only you, the admins and the Office Manager) — never your personnel file. You can change your mind later.', 'Para trabajos de aguas negras, trauma y riesgo biológico. Gratis. Su decisión va al registro médico privado (solo usted, los administradores y la Gerente de Oficina) — nunca a su expediente de personal. Puede cambiar de opinión después.') + '</div>'
    + '<button type="button" data-sf="paper" data-id="hepb">📄 ' + tr('Read the form', 'Leer el formulario') + '</button><div class="gcsf-sign"><label><input type="radio" name="gcsf-hb" value="accept"> ' + tr('A. I accept the vaccine', 'A. Acepto la vacuna') + '</label><label><input type="radio" name="gcsf-hb" value="decline"> ' + tr('B. I decline (I have read the mandatory statement on the form)', 'B. La rechazo (leí la declaración obligatoria del formulario)') + '</label><label>' + tr('Your full name', 'Su nombre completo') + ' <input data-sf-hbname value="' + esc(myName()) + '"></label> <button type="button" class="pri" data-sf="hbsign">✍ ' + tr('Sign', 'Firmar') + '</button></div>';
  h += '<h4>' + tr('Respirator medical evaluation', 'Evaluación médica para respirador') + '</h4><button type="button" data-sf="paper" data-id="resp_quest">📄 ' + tr('How to send the OSHA questionnaire', 'Cómo enviar el cuestionario de OSHA') + '</button><div class="m">' + tr('Your answers go straight to the health care provider — the CRM never stores them.', 'Sus respuestas van directo al profesional de salud — el CRM nunca las guarda.') + '</div>';
  return h;
}
function tabInc(){
  var K = C(), h = '<h4>' + tr('Report an injury, exposure or near miss', 'Reportar una lesión, exposición o casi-accidente') + '</h4><div class="gcsf-warn">' + tr('Call 911 first in an emergency. Death, hospital admission, amputation or loss of an eye: call the Safety Coordinator right away — the CRM also puts a notice and a To-Do line in front of the Safety Coordinator and the owners (in the CRM only — never a text or e-mail).', 'En una emergencia llame primero al 911. Muerte, hospitalización, amputación o pérdida de un ojo: llame de inmediato al Coordinador de Seguridad — el CRM también deja un aviso y un pendiente al Coordinador y a los dueños (solo en el CRM — nunca mensaje de texto ni correo).') + '</div>';
  var J = projects().filter(function(p){ return p && !/complete|closed|cancel|lost|archiv/i.test(s(p.status)); }).slice(0, 300);
  h += '<label>' + tr('Job', 'Trabajo') + '<br><select data-i="pid"><option value="">—</option>' + J.map(function(p){ return '<option value="' + esc(p.id) + '"' + (openPid() === s(p.id) ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>'
    + '<label>' + tr('Type', 'Tipo') + '<br><select data-i="type">' + [['Injury', 'Lesión'], ['Illness', 'Enfermedad'], ['Exposure', 'Exposición'], ['Near miss', 'Casi-accidente'], ['Property damage', 'Daño a la propiedad']].map(function(x){ return '<option value="' + x[0] + '">' + tr(x[0], x[1]) + '</option>'; }).join('') + '</select></label>'
    + '<label>' + tr('Date / time', 'Fecha / hora') + '<br><input type="date" data-i="date" value="' + today() + '"> <input type="time" data-i="time"></label>'
    + '<label>' + tr('Who was hurt (staff)', 'Quién se lastimó (personal)') + '<br><select data-i="injured"><option value="">—</option>' + staffRows().map(function(u){ return '<option value="' + esc(low(u.email)) + '">' + esc(u.name || u.email) + '</option>'; }).join('') + '</select></label>'
    + '<label>' + tr('What happened', 'Qué pasó') + '<br><textarea data-i="what"></textarea></label>'
    + '<div><b>' + tr('Severe event?', '¿Evento grave?') + '</b> ' + K.SEVERE.map(function(x){ return '<label style="display:inline-block;margin-right:10px"><input type="checkbox" data-sv="' + x[0] + '"> ' + esc(t(x[1])) + '</label>'; }).join('') + '</div>'
    + '<details><summary>' + tr('OSHA details (body part, treatment, outcome) — confidential', 'Detalles OSHA (parte del cuerpo, tratamiento, resultado) — confidencial') + '</summary><label>' + tr('Body part / injury', 'Parte del cuerpo / lesión') + '<br><input data-i="body" style="width:100%"></label><label>' + tr('Treatment', 'Tratamiento') + '<br><input data-i="treat" style="width:100%"></label>'
    + K.OUTCOMES.map(function(x){ return '<label><input type="checkbox" data-oc="' + x[0] + '"> ' + esc(t(x[1])) + '</label>'; }).join('') + '<label>' + tr('Days away / restricted', 'Días sin trabajar / restringido') + ' <input type="number" data-i="daysAway" style="width:70px"> <input type="number" data-i="daysRestricted" style="width:70px"></label><label><input type="checkbox" data-i="privacy"> ' + tr('Privacy case (no name on the 300 log)', 'Caso de privacidad (sin nombre en el registro 300)') + '</label></details>'
    + '<div class="acts" style="position:static"><button type="button" data-sf="paper" data-id="incident">🖨 ' + tr('Blank form', 'Formulario en blanco') + '</button><button type="button" class="pri" data-sf="incsave">🚑 ' + tr('Report', 'Reportar') + '</button></div>';
  var all = []; projects().forEach(function(p){ arr(p.incidents).forEach(function(x){ all.push({ p: p, x: x }); }); });
  all.sort(function(a, b){ return s(b.x.at).localeCompare(s(a.x.at)); });
  h += '<h4>' + tr('Reported (from the jobs and the field app)', 'Reportados (de los trabajos y la app de campo)') + '</h4>' + (all.length ? '<table><tr><th>' + tr('When', 'Cuándo') + '</th><th>' + tr('Job', 'Trabajo') + '</th><th>' + tr('What', 'Qué') + '</th><th>' + tr('Review', 'Revisión') + '</th></tr>' + all.slice(0, 40).map(function(o){ var x = o.x, rv = obj(x.review);
    return '<tr><td>' + esc(s(x.date || x.at).slice(0, 10)) + '</td><td>' + esc(o.p.name) + '</td><td>' + esc(x.type) + (x.severeAlert ? ' ⛑' : '') + ': ' + esc(x.what) + '</td><td>' + (rv.by ? '✅ ' + esc(rv.by) : (isCoord() || (!COORD.set && admin()) ? '<button type="button" data-sf="increview" data-pid="' + esc(o.p.id) + '" data-id="' + esc(x.id) + '">' + tr('✓ Reviewed', '✓ Revisado') + '</button>' : '<span class="m">' + tr('waiting', 'pendiente') + '</span>')) + '</td></tr>'; }).join('') + '</table>' : '<div class="m">' + tr('None reported.', 'Ninguno reportado.') + '</div>');
  if (priv()) {
    var pw = K.postWindow(today());
    h += '<h4>' + tr('OSHA logs (admins / Office Manager)', 'Registros OSHA (administradores / Gerente de Oficina)') + '</h4>' + (pw.phase !== 'off' ? '<div class="gcsf-warn">📌 ' + tr('OSHA 300A for ' + pw.year + ': an owner certifies it and it is posted at the office ' + pw.from + ' to ' + pw.to + '.', 'OSHA 300A de ' + pw.year + ': un dueño lo certifica y se publica del ' + pw.from + ' al ' + pw.to + '.') + '</div>' : '')
      + '<label>' + tr('Year', 'Año') + ' <input type="number" data-i="year" value="' + (new Date().getFullYear()) + '" style="width:80px"></label> <button type="button" data-sf="osha" data-id="osha300">📒 OSHA 300</button><button type="button" data-sf="osha" data-id="osha300a">📊 OSHA 300A</button><div class="m">' + tr('Built from the confidential cases in the private medical store. Kept at least 5 years — archived, never deleted.', 'Se arman con los casos confidenciales del registro médico privado. Se guardan por lo menos 5 años — se archivan, nunca se borran.') + '</div>';
  }
  return h;
}
function tabCoord(){
  return '<h4>' + tr('The Safety Coordinator seat', 'El puesto de Coordinador de Seguridad') + '</h4><div class="m">' + tr('An owner picks the Safety Coordinator in ⚙ Admin settings → 👥 Team roles. Until then the owners get every safety alert and review incident reports.', 'Un dueño escoge al Coordinador de Seguridad en ⚙ Configuración → 👥 Funciones del equipo. Mientras tanto los dueños reciben las alertas y revisan los reportes de incidentes.') + '</div>' + (admin() ? roleBox() : '');
}

/* ── 👥 Team roles: the Safety Coordinator seat (by role — the server keeps it, never a name in the code) ── */
function roleBox(){
  var opts = staffRows().map(function(u){ return '<option value="' + esc(low(u.email)) + '"' + (COORD.email === low(u.email) ? ' selected' : '') + '>' + esc(u.name || u.email) + '</option>'; }).join('');
  return '<div id="gcsf-role" class="gcsf" style="margin:6px 0"><b>🦺 Safety Coordinator</b> <select data-sf-coord><option value="">' + tr('Not set (owners get safety alerts)', 'Sin asignar (los dueños reciben las alertas)') + '</option>' + opts + '</select> <button type="button" class="pri" data-sf="savecoord">' + tr('Save', 'Guardar') + '</button><div class="m">' + tr('Now: ', 'Ahora: ') + '<b>' + (COORD.set ? esc(coordName()) : tr('not set yet', 'sin asignar')) + '</b></div></div>';
}
W._gcSafetyRoleHtml = function(){ if (!admin()) return ''; if (!COORD.at) { COORD.at = 1; pullCoord().then(function(){ var el = D.getElementById('gcsf-role'); if (el) el.outerHTML = roleBox(); }); } css(); return '<h4 style="margin:16px 0 6px">🦺 Safety Coordinator</h4>' + roleBox(); };

/* ═════ the clicks ═════ */
D.addEventListener('click', function(e){
  var b = e.target && e.target.closest ? e.target.closest('[data-sf]') : null; if (!b) return;
  var a = b.getAttribute('data-sf'), K = C(); if (!K) return;
  e.preventDefault(); e.stopPropagation();
  var ov = b.closest('.gcsf-ov'), job = b.closest('#gcsf-job'), pid = job ? job.getAttribute('data-pid') : openPid(), p = pid ? proj(pid) : null;
  if (a === 'x') { if (ov) ov.remove(); if (ov && ov.id === 'gcsf-hub') HUB.el = null; return; }
  if (a === 'lang') { setLang(lang() === 'es' ? 'en' : 'es'); return; }
  if (a === 'hub') { open(b.getAttribute('data-tab') || HUB.tab); return; }
  if (a === 'tab') { HUB.tab = b.getAttribute('data-tab'); hubPaint(); return; }
  if (a === 'train') { try { W._gcTrain.open(); } catch (x) {} return; }
  if (a === 'jha') { if (p) jhaForm(p.id); return; }
  if (a === 'ecard') { if (p) ecardForm(p.id); return; }
  if (a === 'daily') { var dp = b.getAttribute('data-pid') || (p && p.id); if (dp) dailyForm(dp); return; }
  if (a === 'paper') { var id = b.getAttribute('data-id'), ctx = { job: p ? { name: p.name, address: p.address } : {}, coordinator: coordName(), person: myName(), date: today(), trainer: myName(), course: tr('GrayCo Restoration Safety Program', 'Programa de Seguridad en Restauración de GrayCo') };
    if (id === 'chemlist' || id === 'label') { try { var ms = W._gcSds && W._gcSds.list ? arr(W._gcSds.list()) : []; ctx.materials = ms.map(function(m){ return { name: s(m.name), use: s(m.use || m.for || m.purpose), hazards: s(m.hazards), sds: !!s(m.sds || m.sdsUrl), signal: s(m.signal), ppe: s(m.ppe), dont: arr(m.donts || m.dont).join('; ') || s(m.dont), maker: s(m.maker || m.brand) }; }); ctx.material = ctx.materials[0] || {}; } catch (x) {} }
    if (id === 'osha300' || id === 'osha300a') { oshaPrint(id); return; }
    if (id === 'apx_d') ctx.sig = obj(obj(obj(PPL.people)[myEmail()]).apxD);
    if (id === 'ack') { var r0 = doneRec(PROG + '|ack'); ctx.sig = obj(r0 && r0.sig); ctx.trainer = obj(r0 && r0.trainer); }
    if (id === 'sub_ack' && p) ctx.sub = subsOf(p).join(', ');
    openPaper(id, b.getAttribute('data-l') || lang(), ctx); return; }
  if (a === 'mark' && p) { var k = b.getAttribute('data-k');
    if (k === 'asb') { var o = modal('🧪 ' + tr('Asbestos — before disturbing', 'Asbesto — antes de tocar'), '<label>' + tr('What was done (accredited inspector, result, or "not disturbing suspect materials")', 'Qué se hizo (inspector acreditado, resultado, o "no se tocan materiales sospechosos")') + '<br><textarea data-n></textarea></label>', { id: 'gcsf-asb', acts: '<button type="button" class="pri" data-sfa="1">' + tr('Save', 'Guardar') + '</button>' });
      o.querySelector('[data-sfa]').onclick = function(){ var n = s(o.querySelector('[data-n]').value); if (n.length < 3) { errIn(o, tr('Write what was done.', 'Escriba qué se hizo.')); return; } saveJob(p.id, function(S){ S.marks = obj(S.marks); S.marks.asb = { at: nowIso(), by: myName(), note: n }; }); o.remove(); }; return; }
    saveJob(p.id, function(S){ S.marks = obj(S.marks); S.marks[k] = { at: nowIso(), by: myName() }; }); return; }
  if (a === 'subsign' && p) { var n0 = b.getAttribute('data-n'), o2 = modal('✍ ' + tr('Sub acknowledgment signed', 'Acuse del subcontratista firmado'), '<div class="m">' + esc(n0) + '</div><label>' + tr('Signed by (name and title)', 'Firmado por (nombre y puesto)') + '<br><input data-n style="width:100%"></label><div class="m">' + tr('Once a year per sub — kept on the sub record. Record the paper copy the sub signed (print it EN or ES from the panel). Nothing is sent to anyone.', 'Una vez al año por subcontratista — se guarda en su registro. Anote la copia en papel que firmó el subcontratista. No se envía nada.') + '</div>', { id: 'gcsf-subs', acts: '<button type="button" class="pri" data-sfs="1">' + tr('Save', 'Guardar') + '</button>' });
    o2.querySelector('[data-sfs]').onclick = function(){ var v = s(o2.querySelector('[data-n]').value); if (v.length < 3) { errIn(o2, tr('Who signed?', '¿Quién firmó?')); return; } var sr = subByName(n0), rec = { at: nowIso(), signer: v, by: myName(), year: new Date().getFullYear() };
      if (sr && W._gcSubHub && W._gcSubHub.changeSub) { try { W._gcSubHub.changeSub(sr.id, function(q){ q.safetyAck = rec; q.safetyAckLog = arr(q.safetyAckLog).concat([rec]); }); } catch (e) { warn(e); } later(function(){ paintJob(true); }, 600); }
      else saveJob(p.id, function(S){ S.subAck = obj(S.subAck); S.subAck[low(n0)] = rec; });   /* a sub not in the subs list: kept on the job */
      o2.remove(); }; return; }
  if ((a === 'approve' || a === 'deny') && p) { var rid = b.getAttribute('data-r'), rw = (evalJob(p) || { rows: [] }).rows.filter(function(x){ return x.id === rid; })[0]; if (!rw || !canApprove(p, rw)) return; saveJob(p.id, function(S){ S.ask = obj(S.ask); S.ask[rid] = { state: a === 'approve' ? 'approved' : 'denied', by: myName(), at: nowIso() }; S.overLog = arr(S.overLog).concat([{ kind: 'ask', rule: rid, state: a, by: myName(), at: nowIso() }]); }); return; }
  if (a === 'over' && p && admin()) { var rid2 = b.getAttribute('data-r'), r = K.RULES.filter(function(x){ return x.id === rid2; })[0];
    var o3 = modal('⚙ ' + tr('Override on this job', 'Cambio en este trabajo'), '<div><b>' + esc(t(r.t)) + '</b></div><label>' + tr('Mode on this job', 'Modo en este trabajo') + '<br><select data-m><option value="">' + tr('Company setting', 'Configuración de la empresa') + '</option>' + K.MODES.map(function(x){ return '<option value="' + x + '">' + esc(t(K.MODE_T[x])) + '</option>'; }).join('') + '</select></label><label>' + tr('Reason (required, kept)', 'Razón (obligatoria, se guarda)') + '<br><input data-w style="width:100%"></label>', { id: 'gcsf-over', acts: '<button type="button" class="pri" data-sfo="1">' + tr('Save', 'Guardar') + '</button>' });
    o3.querySelector('[data-sfo]').onclick = function(){ var m = s(o3.querySelector('[data-m]').value), w = s(o3.querySelector('[data-w]').value); if (w.length < 3) { errIn(o3, tr('Write the reason.', 'Escriba la razón.')); return; }
      saveJob(p.id, function(S){ S.over = obj(S.over); if (m) S.over[rid2] = { mode: m, why: w, by: myName(), at: nowIso() }; else delete S.over[rid2]; S.overLog = arr(S.overLog).concat([{ kind: 'override', rule: rid2, mode: m || 'company', why: w, by: myName(), at: nowIso() }]); }); o3.remove(); }; return; }
  if (a === 'saverules' && admin()) { var ch = {}, ov2 = b.closest('.gcsf-m'); Array.prototype.forEach.call(ov2.querySelectorAll('[data-sf-mode]'), function(el){ ch[el.getAttribute('data-sf-mode')] = { mode: el.value }; });
    [['data-sf-scope', 'scope'], ['data-sf-gcom', 'gateCom'], ['data-sf-gres', 'gateRes'], ['data-sf-askto', 'askTo'], ['data-sf-fcom', 'fillCom'], ['data-sf-fres', 'fillRes']].forEach(function(q){ Array.prototype.forEach.call(ov2.querySelectorAll('[' + q[0] + ']'), function(el){ ch[el.getAttribute(q[0])][q[1]] = el.value; }); });
    saveCfg(function(c){ var what = []; Object.keys(ch).forEach(function(id){ var prev = obj(c.rules[id]); var diff = Object.keys(ch[id]).filter(function(k){ return prev[k] !== ch[id][k]; }); if (diff.length) what.push(id + ': ' + diff.map(function(k){ return k + '=' + ch[id][k]; }).join(' ')); c.rules[id] = Object.assign({}, prev, ch[id]); }); if (what.length) c.log = c.log.concat([{ at: nowIso(), by: myName(), what: what.join(', ') }]); return c; }).then(function(){ toast(tr('⚙ Safety rules saved.', '⚙ Reglas guardadas.')); hubPaint(); paintJob(true); }); return; }
  if (a === 'ack') { var key = b.getAttribute('data-k'), nm = s((D.querySelector('[data-sf-ackname="' + key + '"]') || {}).value); if (nm.length < 3) { toast(tr('Type your full name to sign.', 'Escriba su nombre completo para firmar.'), true); return; }
    try { W._gcTrain.tick(key, true, { sig: { name: nm, email: myEmail(), at: nowIso(), lang: lang() } }); W._gcTrain.render(); } catch (x) { warn(x); } toast(tr('✍ Signed. Your trainer signs next.', '✍ Firmado. Ahora firma su instructor.')); return; }
  if (a === 'refresh') { var key2 = b.getAttribute('data-k'), r2 = doneRec(key2) || {}; try { W._gcTrain.tick(key2, true, Object.assign({}, r2, { refreshedAt: nowIso(), refreshes: arr(r2.refreshes).concat([nowIso()]) })); W._gcTrain.render(); } catch (x) { warn(x); } return; }
  if (a === 'trainsign' && (admin() || isCoord())) { var em = b.getAttribute('data-e'); b.disabled = true;
    sb('gc_train_p_' + slug(em)).then(function(cur){ cur = obj(cur); cur.done = obj(cur.done); var k3 = PROG + '|ack', r3 = obj(cur.done[k3]); if (!obj(r3.sig).name) { toast(tr('The employee has not signed yet.', 'El empleado no ha firmado.'), true); return; }
      cur.done[k3] = Object.assign({}, r3, { at: nowIso(), trainer: { name: myName(), email: myEmail(), at: nowIso() } }); cur.updatedAt = nowIso(); return put('gc_train_p_' + slug(em), cur).then(function(){ TRAIN[em] = summarize(cur.done); hubPaint(); toast(tr('✍ Trainer sign-off saved.', '✍ Firma del instructor guardada.')); }); }); return; }
  if (a === 'hepboffer') { var e2 = b.getAttribute('data-e'); savePpl(function(c){ c.people[e2] = Object.assign({}, obj(c.people[e2]), { hepbOfferedAt: nowIso(), hepbOfferedBy: myName() }); return c; }).then(hubPaint); return; }
  if (a === 'apxsign') { var nm2 = s((D.querySelector('[data-sf-apxname]') || {}).value); if (nm2.length < 3) return; savePpl(function(c){ var me = myEmail(); c.people[me] = Object.assign({}, obj(c.people[me]), { apxD: { name: nm2, at: nowIso(), lang: lang() } }); return c; }).then(function(){ toast(tr('✍ Appendix D receipt signed.', '✍ Recibo del Apéndice D firmado.')); hubPaint(); }); return; }
  if (a === 'hbsign') { var pick = D.querySelector('input[name="gcsf-hb"]:checked'), nm3 = s((D.querySelector('[data-sf-hbname]') || {}).value); if (!pick || nm3.length < 3) { toast(tr('Pick A or B and type your name.', 'Escoja A o B y escriba su nombre.'), true); return; }
    var rec = { type: 'hepb', date: today(), provider: '', result: pick.value === 'accept' ? 'accepted — wants the vaccine' : 'declined (signed the 29 CFR 1910.1030 Appendix A statement)', summary: (pick.value === 'decline' ? K.HEPB_DECL.en + '\n' : 'Accepted the hepatitis B vaccination series at no cost.\n') + 'Signed: ' + nm3 + ' · ' + nowIso() + ' · shown in ' + (lang() === 'es' ? 'Spanish (translation) with the English text' : 'English') };
    b.disabled = true; fnPost('envcomp', { op: 'add', email: myEmail(), cat: 'visit', rec: rec }).then(function(j){ b.disabled = false; if (j && j.ok) toast(tr('✍ Saved in your private medical record.', '✍ Guardado en su registro médico privado.')); else toast(s(j && j.error) || tr('Could not save — try again.', 'No se pudo guardar.'), true); }); return; }
  if (a === 'incsave') { var m0 = b.closest('.gcsf-m'), v = function(k){ var el = m0.querySelector('[data-i="' + k + '"]'); return el ? (el.type === 'checkbox' ? el.checked : s(el.value)) : ''; };
    var pid2 = v('pid'), jp = proj(pid2), what = v('what'); if (!jp || !what) { errIn(m0.parentElement, tr('Pick the job and describe what happened.', 'Escoja el trabajo y describa qué pasó.')); return; }
    var sv = {}, oc = {}; Array.prototype.forEach.call(m0.querySelectorAll('[data-sv]'), function(el){ if (el.checked) sv[el.getAttribute('data-sv')] = true; }); Array.prototype.forEach.call(m0.querySelectorAll('[data-oc]'), function(el){ if (el.checked) oc[el.getAttribute('data-oc')] = true; });
    oc.daysAway = +v('daysAway') || 0; oc.daysRestricted = +v('daysRestricted') || 0; var sev = K.severe(sv), inj = v('injured'), iu = userBy(inj);
    var jobRec = { id: uid('IN'), type: v('type'), what: what, date: v('date'), time: v('time'), who: iu ? s(iu.name) : '', at: nowIso(), by: myName(), updatedAt: nowIso(), severeAlert: !!sev, via: 'desk' };
    saveJob(jp.id, function(S, q){ q.incidents = arr(q.incidents).concat([jobRec]); });
    b.disabled = true;
    fnPost('envcomp', { op: 'incident', pid: jp.id, job: s(jp.name), email: inj, name: iu ? s(iu.name) : '', rec: { refId: jobRec.id, type: jobRec.type, date: jobRec.date, time: jobRec.time, what: what, body: v('body'), treat: v('treat'), outcome: oc, severe: sv, privacy: !!v('privacy'), where: s(jp.address) } })
      .then(function(j){ b.disabled = false; toast(j && j.ok ? (sev ? tr('🚑 Reported. The Safety Coordinator / owners were alerted — report to OSHA within ' + sev.hours + ' hours.', '🚑 Reportado. Se avisó al Coordinador / dueños — reporte a OSHA dentro de ' + sev.hours + ' horas.') : tr('🚑 Reported.', '🚑 Reportado.')) : tr('Saved on the job; the confidential part did not save — try again.', 'Guardado en el trabajo; la parte confidencial no se guardó.'), !(j && j.ok)); hubPaint(); }); return; }
  if (a === 'increview') { var pr = b.getAttribute('data-pid'), iid = b.getAttribute('data-id'); saveJob(pr, function(S, q){ q.incidents = arr(q.incidents).map(function(x){ return x && x.id === iid ? Object.assign({}, x, { review: { by: myName(), at: nowIso() } }) : x; }); }); return; }
  if (a === 'osha') { oshaPrint(b.getAttribute('data-id')); return; }
  if (a === 'savecoord' && admin()) { var sel = D.querySelector('[data-sf-coord]'), e3 = s(sel && sel.value); b.disabled = true;
    texts('POST', 'safetyrole=1', { email: e3 }).then(function(j){ b.disabled = false; if (!j || !j.ok) { toast(s(j && j.error) || tr('Could not save — try again.', 'No se pudo guardar.'), true); return; } COORD = { email: low(obj(j.holder).email), name: s(obj(j.holder).name), set: !!j.holder, at: 1 }; lsSet('gc_safety_coord_cache', COORD); var el = D.getElementById('gcsf-role'); if (el) el.outerHTML = roleBox(); toast(COORD.set ? 'Safety Coordinator = ' + coordName() : tr('Safety Coordinator cleared — owners get safety alerts.', 'Sin coordinador — los dueños reciben las alertas.')); }); return; }
}, true);
function oshaPrint(id){
  if (!priv()) return; var yEl = D.querySelector('#gcsf-hub [data-i="year"]'), y = +(yEl && yEl.value) || new Date().getFullYear() - 1;
  fnPost('envcomp', { op: 'incidents' }).then(function(j){ if (!j || !j.ok) { toast(s(j && j.error) || 'Could not read the cases.', true); return; } openPaper(id, lang(), { cases: arr(j.cases), year: y }); });
}

/* ── the To-Do: what each person must do (built when the To-Do is built — no timer) ── */
W._gcTodoExt = arr(W._gcTodoExt);
function todo(){
  /* owner 12/10 (final): the PM gets at most ONE line per commercial job, only while the JHA is missing; the super / APM gets the daily
     check line on a work day once it has started (no super / APM → not due, never the PM's). Nothing else: no escalations, no optional
     papers, no training lines (the Training tab keeps those). A serious incident reaches the Safety Coordinator from the server. */
  var K = C(); if (!K) return []; var out = [], me = myEmail(), mn = low(myName());
  var isMe = function(x){ return (x.email && x.email === me) || (!x.email && x.name && low(x.name) === mn); };
  projects().forEach(function(p){
    if (!p || !p.id || K.jobScope(p) !== 'com') return; var E; try { E = evalJob(p); } catch (e) { return; } if (!E || !E.rows.length) return;
    E.rows.forEach(function(r){
      if (r.status !== 'missing') return;
      if (r.id === 'jha' && arr(r.fillers).some(isMe)) out.push({ key: 'sf:' + p.id, cat: 'jobs', thing: 'safety|' + p.id, prio: 'low', due: today(), title: '⚠ 1 safety doc — ' + s(p.name), sub: rn('jha') + tr(' (prefilled — tick, change, sign)', ' (prellenada — marque, cambie, firme)'), who: [myName()], vis: 'who', act: { l: '📋 ' + tr('Open', 'Abrir'), f: function(){ try { if (W._navToJob) W._navToJob(p.id); } catch (e) {} jhaForm(p.id); } } });
      if (r.id === 'daily' && arr(r.fillers).some(isMe)) out.push({ key: 'sfd:' + p.id + ':' + today(), cat: 'jobs', thing: 'safetyd|' + p.id, prio: 'low', due: today(), title: '🗓 ' + tr('Daily safety check — ', 'Revisión diaria — ') + s(p.name), sub: tr('4 taps + sign, in today\'s daily log', '4 toques + firma, en el registro de hoy'), who: [myName()], vis: 'who', act: { l: '🗓', f: function(){ dailyForm(p.id); } } });
    });
  });
  var seen = {}; return out.filter(function(x){ if (seen[x.key]) return false; seen[x.key] = 1; return true; });
}
W._gcTodoExt.push(function(){ try { return todo(); } catch (e) { warn(e); return []; } });

/* start: one read of the setting, the people list and the seat (no timers) */
later(function(){ pull(); pullCoord(); }, 4000);

function mount(pid, host){ var p = proj(pid); if (!p || !host) return null; css(); var E = evalJob(p); var el = D.getElementById('gcsf-job'); if (el) el.remove(); el = D.createElement('div'); el.id = 'gcsf-job'; el.className = 'gcsf'; el.setAttribute('data-gc-keep', '1'); el.setAttribute('data-pid', pid); el.innerHTML = panelHtml(p, E); host.appendChild(el); return el; }
W._gcSafety = { open: open, mount: mount, brand: brand, paintChips: paintChips, lang: lang, setLang: setLang, evalJob: evalJob, paintJob: function(){ paintJob(true); }, jhaForm: jhaForm, ecardForm: ecardForm, paper: openPaper, startGuard: startGuard, todo: todo, courseTop: courseTop, partExtra: partExtra, trainDecor: trainDecor,
  coordinator: function(){ return COORD; }, crewOf: crewOf, register: register, trainOf: trainOf,
  state: function(){ return { core: !!C(), lang: lang(), coord: COORD, cfg: CFG, panel: !!D.getElementById('gcsf-job'), hub: !!D.getElementById('gcsf-hub'), err: W.__gcSfErr || '' }; } };
try { console.log('[GC] 🦺 Restoration Safety Program: courses, job safety docs, papers EN/ES (patch SAFETYTRAIN) — _gcSafety.state()'); } catch (e) {}
})(window);
