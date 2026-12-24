/* patch AUTOTAKEOFF — the CRM page side of ⚡ Auto takeoff (index.html <script src="autotakeoff-ui.js">, tools/patch_AUTOTAKEOFF.py).

   window._gcAutoTakeoff = { paint(), open(jobId, opts), run(jobId, src, opts), open3d(jobId), view3d(jobId), testUpload(), state }
   window._gcOpen3D = open3d   (phase 1's "🧊 View 3D" calls either)

   · a "⚡ Auto takeoff" card in the open job's tools (next to 📐 Plan sets): status (Queued · Reading plans… with a progress bar · Ready ·
     Failed), ⚡ Run, 🧊 View 3D, ✎ Open in PlanBuilder, ⬆ Upload plans to test, 📋 Takeoff & materials (the panel).
   · the panel: per trade — the items (🔵 read from the plans · 🟡 measured / derived · ✎ manual · blank = a question), editable quantities
     (saved as method 'manual'; manual wins over a re-run), cross-check flags, the INTERNAL material list (unit price only through the
     pricing order: typed → Rate Book → Products → catalog → price list; otherwise "price needed"), ✅ Approve (Admin / estimator),
     📤 Share with suppliers (approved lists only), the 🧊 3D estimate with "Approve as tentative target", 👁 Show 3D model to subs
     (Off · Selected · All), ⚙ Assembly rules, 🎯 Accuracy.
   · the AUTOMATIC run: prime bids and Priority 8–10 only (GCAutoTakeoffCore.autoRunWanted) — the server queues them when plans land;
     a staff member's open CRM page reads the queue (one at a time, in a Web Worker, the page never freezes) when nothing else does.
   The reading uses PlanBuilder's own modules (planbuilder/js/autotakeoff-run.js). No alert / confirm / prompt. Never sends anything. */
(function(W, D){
'use strict';
var C = W.GCAutoTakeoffCore;
if (!C || W._gcAutoTakeoff) return;
var NST = W.__GC_NATIVE_SETTIMEOUT__ || W.setTimeout;
function s(v){ return v == null ? '' : String(v).trim(); }
function low(v){ return s(v).toLowerCase(); }
function arr(v){ return Array.isArray(v) ? v : []; }
function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(v){ return v == null || !isFinite(+v) ? '' : '$' + (+v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function n(v){ return v == null || v === '' || !isFinite(+v) ? '' : (+v).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function token(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.access_token) return x.access_token; } catch (e) {} try { return (JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).access_token || ''; } catch (e) { return ''; } }
function me(){ try { var x = W.__GC_AUTH__ && W.__GC_AUTH__.session && W.__GC_AUTH__.session(); if (x && x.email) return low(x.email); } catch (e) {} try { return low((JSON.parse(localStorage.getItem('gc_auth_v1') || 'null') || {}).email); } catch (e) { return ''; } }
function fn(body){
  var js = JSON.stringify(body), mb = js.length > 2e6 ? new Blob([js]).size / 1e6 : 0;   /* patch TICKKEEP: too large to send = said so, never a part of it */
  if (mb > 5.9) return Promise.resolve({ ok: false, code: 413, error: 'Not saved: this is too large to send (' + mb.toFixed(1) + ' MB, the limit is 5.9 MB). Nothing was cut and what was saved before is still there.' });
  return W.fetch('/.netlify/functions/autotakeoff', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: js, cache: 'no-store' })
    .then(function(r){ return r.json().catch(function(){ return { ok: false, error: 'HTTP ' + r.status }; }); }, function(){ return { ok: false, error: 'Cannot reach the server — check the connection.' }; });
}
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} var t = D.createElement('div'); t.setAttribute('data-gc-keep', '1'); t.setAttribute('role', 'status'); t.textContent = m;
  t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1000090;background:#1d1f23;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px Inter,Arial,sans-serif;max-width:92vw;box-shadow:0 8px 24px rgba(0,0,0,.3)'; D.body.appendChild(t); NST(function(){ t.remove(); }, 3800); }
function staffish(){ try { var r = low((W._gcRP && W._gcRP.role && W._gcRP.role()) || (typeof W._gcRoleOf === 'function' ? W._gcRoleOf() : '')); return !/^marketing|^customer|^sub\b/.test(r); } catch (e) { return true; } }

var TR = { framing: 'Framing', drywall: 'Drywall', insulation: 'Insulation', paint: 'Paint', flooring: 'Flooring', trim: 'Base & trim', doors: 'Doors', windows: 'Windows', ceilings: 'ACT ceilings', concrete: 'Concrete', plumbing: 'Plumbing', hvac: 'HVAC', electrical: 'Electrical', fire: 'Fire protection', site: 'Site', specialties: 'Specialties', casework: 'Casework & tops', stairs: 'Stairs & decks', gc: 'General conditions', metal: 'Metal building', masonry: 'CMU / masonry', eifs: 'EIFS' };   /* + ESTFIX5 */
var S = { rec: {}, can: {}, score: {}, busy: {}, prog: {}, open: null, tab: '', queueAt: 0 };
var RUNKEY = 'gc_autotakeoff_run';   /* a run in progress — a reloaded tab says so and offers to run it again (per device) */

/* ── the reading: PlanBuilder's own modules, loaded on demand ── */
var MODS = null;
function mods(){
  if (MODS) return MODS;
  var base = '/planbuilder/';
  MODS = Promise.all([import(base + 'js/autotakeoff-run.js'), import(base + 'js/automodel.js'), import(base + 'js/plandetails.js'), import(base + 'js/autotakeoff.js'), import(base + 'vendor/pdfjs/pdf.min.mjs')])
    .then(function(m){ m[4].GlobalWorkerOptions.workerSrc = base + 'vendor/pdfjs/pdf.worker.min.mjs'; return { run: m[0], model: m[1], det: m[2], at: m[3], lib: m[4] }; });
  MODS.catch(function(){ MODS = null; });
  return MODS;
}
function rates(){ try { var r = JSON.parse(localStorage.getItem('__est__gc_rates_v3') || localStorage.getItem('gc_rates_v3') || 'null'); if (Array.isArray(r)) return r; } catch (e) {} try { if (W._gcGetRates) return W._gcGetRates() || []; } catch (e) {} return []; }
function pricesNow(){   /* the pricing order's sources the page holds (the Rate Book; Products when the page has them) — never a made-up price */
  var rb = rates().map(function(r){ return { type: low(r.type || r.kind) === 'labor' ? 'labor' : 'material', desc: s(r.desc || r.name || r.item), cost: +(r.cost != null ? r.cost : r.price != null ? r.price : r.rate), unit: s(r.unit), cat: s(r.cat || r.category), hoursPer: +r.hoursPer || 0 }; }).filter(function(r){ return r.desc && r.cost > 0; });
  var pr = arr(W.products || W._gcProducts).map(function(p){ return { name: s(p.name || p.desc), cost: +(p.cost != null ? p.cost : p.price), unit: s(p.unit), store: s(p.store || p.vendor || p.supplier), date: s(p.priceDate || p.updatedAt || p.date || p.at).slice(0, 10) }; }).filter(function(p){ return p.name && p.cost > 0; });
  return { rateBook: rb, products: pr };   /* + ESTFIX6 (owner 12/14): only our own books — no past-job prices, no sent-proposal price book */
}
/* + ESTFIX6: the open lead's bid role (PRIMESUB: a person's choice, else the stamped role) — 'prime' | 'sub' | '' (unknown) */
function roleNow(){ try { var l = openProject(); var r = l ? (W._gcPrimeSub && W._gcPrimeSub.of ? W._gcPrimeSub.of(l) : l.bidRole) : ''; r = low(r); return r === 'prime' || r === 'sub' ? r : ''; } catch (e) { return ''; } }
function rulesNow(M, server){
  var g = { waste: (W.waste && typeof W.waste === 'object') ? W.waste : null, trimWaste: W.trimWaste };
  return M.at.mergeRules(M.at.DEFAULT_RULES, M.at.rulesFromCalculators(g), server || {});
}
function setProg(jobId, p){ S.prog[jobId] = p; var el = D.querySelector('[data-at-prog="' + jobId + '"]'); if (el) { el.querySelector('i').style.width = Math.round((p.f || 0) * 100) + '%'; el.querySelector('span').textContent = p.say || ''; } }
/** src: { file: File } | { url } | { bytes: Uint8Array } (+ id, name) · opts: { source, quiet } */
function run(jobId, src, opts){
  opts = opts || {}; jobId = C.cleanId(jobId);
  if (!jobId || S.busy[jobId]) return Promise.resolve({ ok: false, error: S.busy[jobId] ? 'Already reading this plan set.' : 'Which job?' });
  S.busy[jobId] = 1; setProg(jobId, { f: 0, say: 'Reading plans…' }); paint(true); rpaint();
  try { localStorage.setItem(RUNKEY, JSON.stringify({ jobId: jobId, at: Date.now(), name: s(src && src.name), id: s(src && src.id) })); } catch (e) {}
  fn({ action: 'status', jobId: jobId, state: 'reading', why: s(src && src.name) });
  var t0 = Date.now();
  return Promise.all([mods(), fn({ action: 'rules-get' }), fn({ action: 'gaps-list' }).catch(function(){ return {}; }), src.file ? src.file.arrayBuffer() : src.url ? W.fetch(src.url).then(function(r){ if (!r.ok) throw new Error('The plan file could not be downloaded (' + r.status + ').'); return r.arrayBuffer(); }) : Promise.resolve(src.bytes)])
    .then(function(all){
      var M = all[0], rules = rulesNow(M, all[1] && all[1].rules), types = arr(all[2] && all[2].types), bytes = new Uint8Array(all[3]);
      if (!bytes.length) throw new Error('The file is empty.');
      if (String.fromCharCode.apply(null, bytes.slice(0, 5)) !== '%PDF-') throw new Error('That is not a PDF plan set.');
      return M.run.runAutoTakeoff({ lib: M.lib, data: bytes, worker: true, rules: rules, prices: pricesNow(),
        meta: { jobId: jobId, planFiles: [s(src.id) || s(src.name) || 'upload'], by: me(), types: types, role: roleNow() },   /* + ESTFIX6: prime / sub decides the GC block */
        onPage: function(ph, i, k, sh){ setProg(jobId, { f: ph === 1 ? 0.35 * i / k : 0.35 + 0.6 * i / k, say: (ph === 1 ? 'Reading text ' : 'Reading drawings ') + i + ' / ' + k + (sh && sh.number ? ' · ' + sh.number : '') + (sh && sh.scan ? ' · scanned page — couldn\'t read lines' : '') }); } })
        .then(function(out){
          if (out.cancelled) throw new Error('Stopped.');
          setProg(jobId, { f: 0.96, say: 'Building the 3D model…' });
          var pm = M.model.projectFromSet(out.set, out.record, { jobId: jobId, name: s(opts.jobName) || 'Auto takeoff', jobName: s(opts.jobName) });
          var det = M.det.detailsOf(out.set, pm.project);
          if (pm.project) pm.project.autoDetails = { callouts: det.callouts.filter(function(c){ return c.detail; }).slice(0, 1500), details: det.details.slice(0, 800) };
          var scans = out.set.sheets.filter(function(x){ return x.scan; }).map(function(x){ return s(x.number) || 'page ' + x.i; });
          out.record.source = Object.assign({}, out.record.source, { ms: Date.now() - t0, scanned: scans.length });
          if (scans.length) out.record.flags = arr(out.record.flags).concat([{ kind: 'scan', text: scans.length + ' scanned page' + (scans.length > 1 ? 's' : '') + ' — couldn\'t read lines: ' + scans.slice(0, 20).join(', ') + (scans.length > 20 ? ' …' : '') + ' (their text is read only where the PDF has text; no quantities are taken from a picture).' }]);
          out.record.needsPricing = arr(out.record.needsPricing).map(function(n){ return Object.assign({}, n, { whereToFind: whereToFind(n) }); });
          var gaps = arr(out.record.gaps);
          /* patch WALLSTOP2: typed and confirmed amounts are in the new lists too: always with the takeoff as it is stored now (this page can be
             open since the morning), and once more when somebody types an amount in between */
          var saveRun = function(n){ return fn({ action: 'get', jobId: jobId }).then(function(g){
            if (!g || !g.ok) throw new Error('Could not read the saved takeoff, try again.');
            return fn({ action: 'save', jobId: jobId, record: M.at.keepLists(g.record, out.record, pricesNow()), source: s(opts.source) || 'page', lists: 1 });
          }).then(function(r){ return r && r.stale && n < 3 ? saveRun(n + 1) : r; }); };
          return saveRun(1).then(function(r){
            if (r.ok && gaps.length) fn({ action: 'gaps-merge', jobId: jobId, gaps: gaps, where: s(opts.jobName) || jobId });
            if (!r.ok) throw new Error(r.error || 'Could not save the takeoff.');
            S.rec[jobId] = r.record;
            return pm.project ? fn({ action: 'model-save', jobId: jobId, project: pm.project, model3d: Object.assign({}, pm.model3d, { flags: pm.model3d.flags }) }) : { ok: true };
          }).then(function(r2){ if (r2 && r2.model3d && S.rec[jobId]) S.rec[jobId].model3d = r2.model3d; return { ok: true, ms: Date.now() - t0, scans: scans }; });
        });
    })
    .catch(function(e){ fn({ action: 'status', jobId: jobId, state: 'failed', why: s(e && e.message).slice(0, 200) }); return { ok: false, error: s(e && e.message) || 'The plan set could not be read.' }; })
    .then(function(r){
      S.busy[jobId] = 0; try { localStorage.removeItem(RUNKEY); } catch (e) {}
      setProg(jobId, r.ok ? { f: 1, say: 'Ready' } : { f: 0, say: r.error });
      if (!opts.quiet) toast(r.ok ? '⚡ Auto takeoff ready (' + Math.round(r.ms / 1000) + ' s)' : '⚡ ' + r.error);
      return load(jobId, true).then(function(){ paint(true); rpaint(); return r; });
    });
}
/* patch LEADPAGE: a refusal (a role that may not see takeoffs) is remembered as false: no box, no asking again */
function load(jobId, force){
  if (!force && S.rec[jobId] !== undefined) return Promise.resolve(S.rec[jobId]);
  return fn({ action: 'get', jobId: jobId }).then(function(r){ if (r && r.code === 403) S.rec[jobId] = false; if (r && r.ok) { S.rec[jobId] = r.record; S.can = r.can || S.can; S.score = r.score || S.score; }
    if (S.rec[jobId] === undefined) { S.fail = S.fail || {}; S.fails = (S.fails || 0) + 1; S.fail[jobId] = Date.now() + Math.min(600e3, 60e3 * Math.pow(2, S.fails - 1)); } else S.fails = 0;   /* patch JOBCALM: no answer — not asked again at once */
    return S.rec[jobId]; });
}

/* ── 🔎 where to find a priced-needed item: our own data first (Vendors with a matching category, past purchases naming the
   brand, subs whose trades install it), then what the plans name (the manufacturer). Each option says where it came from. ── */
var TRADE_WORDS = { flooring: /floor|carpet|tile|lvt|vinyl/i, paint: /paint|coating|wallcover/i, drywall: /drywall|gypsum|gyp/i, framing: /lumber|framing|stud|steel stud/i, insulation: /insul/i,
  doors: /door|hardware|frame|millwork/i, windows: /window|glass|glazing|storefront/i, ceilings: /ceiling|act|acoustic/i, trim: /trim|base|millwork/i, plumbing: /plumb/i, hvac: /hvac|mechanical|heating|air/i,
  electrical: /electric|lighting/i, fire: /fire|sprinkler/i, specialties: /specialt|toilet|partition|accessor|signage|locker/i, casework: /casework|cabinet|millwork|countertop/i, concrete: /concrete|ready.?mix/i, site: /site|paving|landscap/i };
function crmData(){ return W._crm || {}; }
function whereToFind(n){
  var out = [], seen = {}, re = TRADE_WORDS[n.trade] || null, brand = n.brand && !/not specified/i.test(n.brand) ? low(n.brand) : '';
  function add(o){ var k = low(o.type + '|' + o.name); if (!o.name || seen[k]) return; seen[k] = 1; out.push(o); }
  arr(crmData().vendors).forEach(function(v){ if (!v || v.deleted || v.archived) return; var cat = [v.category, v.categories, v.trade, v.trades, v.type, v.notes].map(function(x){ return Array.isArray(x) ? x.join(' ') : s(x); }).join(' ');
    if ((re && re.test(cat)) || (brand && low(cat + ' ' + (v.company || v.name)).indexOf(brand) > -1)) add({ type: 'supplier', name: s(v.company || v.name), id: s(v.id), source: 'our suppliers list' }); });
  if (brand) arr(crmData().expenses).slice(-4000).forEach(function(x){ var t = low([x.desc, x.description, x.memo, x.notes].join(' ')); if (t.indexOf(brand) > -1 && s(x.vendor || x.payee)) add({ type: 'supplier', name: s(x.vendor || x.payee), source: 'past jobs' }); });
  arr(crmData().subs).forEach(function(b){ if (!b || b.deleted || b.archived) return; var tr = [b.trade, b.trades, b.category].map(function(x){ return Array.isArray(x) ? x.join(' ') : s(x); }).join(' '); if (re && re.test(tr)) add({ type: 'sub who installs it', name: s(b.company || b.name), id: s(b.id), source: 'our suppliers list' }); });
  arr(n.whereToFind).forEach(add);   /* the manufacturer the plans name (source 'spec') */
  return out.slice(0, 12);
}

/* ── where a job's plan sets are: 📐 Plan sets (bigplans) — a signed link for the newest stored PDF ── */
function planFilesOf(pid){
  var BP = W._gcBigPlans, st = BP && BP.state, d = st && st.data && st.data[pid];
  return arr(d && (d.files || d.list || d)).filter(function(f){ return f && f.state === 'stored' && /\.pdf$/i.test(s(f.name)); }).sort(function(a, b){ return s(b.uploadedAt).localeCompare(s(a.uploadedAt)); });
}
function signed(id){ return W.fetch('/.netlify/functions/bigplans', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() }, body: JSON.stringify({ action: 'sign', id: id }) }).then(function(r){ return r.json(); }).then(function(j){ return j && (j.url || j.signedUrl) || ''; }, function(){ return ''; }); }
function runNewest(jobId, opts){
  var f = planFilesOf(jobId)[0];
  if (!f) { pick(jobId, opts); return Promise.resolve({ ok: false, error: 'pick' }); }
  return signed(f.id).then(function(url){ if (!url) return { ok: false, error: 'The plan set link could not be made.' }; return run(jobId, { url: url, id: f.id, name: f.name }, opts); });
}
function pick(jobId, opts){
  var i = D.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,.pdf'; i.style.display = 'none'; D.body.appendChild(i);
  i.onchange = function(){ var f = i.files && i.files[0]; i.remove(); if (f) run(jobId, { file: f, name: f.name, id: 'upload:' + f.name + ':' + f.size }, opts); };
  i.click();
}
/* ⬆ Upload plans to test — the person's own "Test plans" sandbox (never a project, never on a portal) */
function testUpload(){ fn({ action: 'sandbox' }).then(function(r){ if (!r.ok) return toast(r.error || 'Not allowed.'); var j = r.jobId; S.sandbox = j; open(j, { title: '🧪 Test plans (sandbox — only you see it)' }); pick(j, { source: 'test upload', jobName: 'Test plans' }); }); }

/* ── the queue runner: the automatic runs (Priority 8–10) the server queued, read here when nobody else has ── */
/* FWR296: the runner asks only when the server's own rule (autotakeoff-core canRun, by role) lets this person claim — an APM got a 403;
   role not known yet → wait; one refusal → stop for this page */
function queueMay(){
  if (S.qNo) return false;
  try {
    var m = W._gcMeNow || {}, a = W.__GC_SEC2 && typeof W.__GC_SEC2.access === 'function' ? W.__GC_SEC2.access() : null, r = '';
    try { r = typeof W._gcRoleOf === 'function' ? s(W._gcRoleOf(m)) : s(m.role); } catch (e) { r = s(m.role); }
    var adm = !!(a && a.known && a.admin), off = !!(a && a.known && (a.office || a.officeDb));
    if (!r && !adm && !off) return false;
    return !!(C && C.canRun && C.canRun({ ok: true, role: r || s(m.role), profile: s(m.profile), admin: adm, office: off }));
  } catch (e) { return false; }
}
function leadName(id){ var l = arr(crmData().leads).concat(arr(crmData().projects)).filter(function(x){ return x && C.cleanId(x.id) === id; })[0]; return l ? s(l.name || l.title) : ''; }
function queueTick(){
  if (S.qBusy || !token() || !staffish() || D.hidden || !queueMay()) return;
  if (Date.now() - S.queueAt < 120000) return; S.queueAt = Date.now();
  S.qBusy = 1;
  fn({ action: 'queue-claim' }).then(function(r){
    if (r && r.ok === false && r.code === 403) { S.qNo = 1; return; }
    var it = r && r.item; if (!it) return;
    var BP = W._gcBigPlans; var p = BP && BP.load ? Promise.resolve(BP.load(it.jobId)).catch(function(){}) : Promise.resolve();
    if (it.file && it.file.ref) return Promise.resolve().then(function(){ return W._gcFileUrl(it.file.ref); }).then(function(url){ return run(it.jobId, { url: url, id: it.file.ref, name: it.file.name }, { source: 'auto (' + it.reason + ')', quiet: true, jobName: leadName(it.jobId) }); }).catch(function(e){ return { ok: false, error: 'The plan file could not be opened: ' + s(e && e.message) }; }).then(function(x){ return fn({ action: 'queue-done', id: it.id, failed: !(x && x.ok), why: x && x.error }); });   /* patch AUTOP8: the lead's own file */
    return p.then(function(){ return runNewest(it.jobId, { source: 'auto (' + it.reason + ')', quiet: true }); }).then(function(x){ return fn({ action: 'queue-done', id: it.id, failed: !(x && x.ok), why: x && x.error }); });
  }).then(function(){ S.qBusy = 0; }, function(){ S.qBusy = 0; });
}
/* a job that became a prime bid / Priority 8+ after its plans landed: queue it (the server re-checks the rule) */
function wantCheck(pid, lead){
  var key = 'w' + pid; if (S.busy[key]) return; S.busy[key] = 1;
  var w = C.autoRunWanted(lead, function(l){ return W._gcPrimeSub && W._gcPrimeSub.of ? W._gcPrimeSub.of(l) : l.bidRole; });
  if (!w.run) return;
  var rec = S.rec[pid], files = planFilesOf(pid).map(function(f){ return f.id; });
  if (!files.length || (rec && rec.planFiles && files.every(function(id){ return rec.planFiles.indexOf(id) > -1; }))) return;
  fn({ action: 'queue-add', jobId: pid, planFiles: files });
}

/* ── the card in the job's tools ── */
function openProject(){ var op = W._gcOpenProject; return op && op.id ? op : null; }
function jobPage(){ return [].some.call(D.querySelectorAll('main button'), function(b){ return /^\s*←\s*All Projects\s*$/.test(b.textContent || ''); }); }
function statusOf(jobId){
  var r = S.rec[jobId], st = r && r.status, p = S.prog[jobId];
  if (S.busy[jobId]) return { k: 'reading', say: (p && p.say) || 'Reading plans…' };
  if (st && st.state === 'reading' && Date.now() - Date.parse(st.at) < 30 * 60e3) return { k: 'reading', say: 'Reading plans… (another screen)' };
  if (st && st.state === 'queued') return { k: 'queued', say: 'Queued — ' + s(st.why) };
  if (st && st.state === 'failed') return { k: 'failed', say: 'Could not read: ' + s(st.why) };
  if (r && r.trades && Object.keys(r.trades).length) return { k: 'ready', say: 'Ready · ' + new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) };
  return { k: 'none', say: 'Not run yet' };
}
var CSS = '#gc-at-card{margin:8px 0;background:#fff;border:1px solid #e2e5e8;border-radius:12px;padding:10px 12px;font:13px Inter,-apple-system,Arial,sans-serif;color:#1f2328}'
 + '#gc-at-card .h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#gc-at-card .h b{font-size:14px}#gc-at-card .st{font-size:12px;color:#4b5563}'
 + '#gc-at-card .st.ready{color:#1f7a5a}#gc-at-card .st.failed{color:#b42318}#gc-at-card .st.queued{color:#8a5a00}'
 + '.gc-at-btn{border:1px solid #d5d9dd;background:#fff;color:#1f2328;border-radius:8px;padding:6px 10px;font:600 12.5px Inter,Arial,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:5px}'
 + '.gc-at-btn.pri{background:#1f7a5a;border-color:#1f7a5a;color:#fff}.gc-at-btn:disabled{opacity:.55;cursor:default}.gc-at-btn.warn{border-color:#d6a100;color:#7a5600}'
 + '#gc-at-card .btns{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.gc-at-prog{height:6px;background:#eef0f2;border-radius:99px;overflow:hidden;margin-top:6px}.gc-at-prog i{display:block;height:100%;background:linear-gradient(90deg,#1f7a5a,#2fbf8a);transition:width .25s}'
 + '#gc-at-card .note{font-size:11.5px;color:#6b7280;margin-top:6px}'
 /* the panel (full screen sheet, light — the CRM's own look; the 3D viewer is dark) */
 + '#gc-at-panel{position:fixed;inset:0;z-index:1000050;background:rgba(15,16,18,.45);display:flex;justify-content:flex-end}#gc-at-panel .sh{background:#f7f8f9;width:min(1100px,100%);height:100%;overflow:auto;box-shadow:-10px 0 40px rgba(0,0,0,.25);font:13px Inter,-apple-system,Arial,sans-serif;color:#1f2328}'
 + '#gc-at-panel .top{position:sticky;top:0;z-index:2;background:#fff;border-bottom:1px solid #e5e7eb;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}#gc-at-panel .top h2{margin:0;font-size:16px;flex:1;min-width:200px}'
 + '#gc-at-panel .tabs{display:flex;gap:4px;flex-wrap:wrap;padding:10px 16px 0}#gc-at-panel .tabs button{border:1px solid #d5d9dd;background:#fff;border-radius:999px;padding:5px 11px;font:600 12px Inter,Arial,sans-serif;cursor:pointer}#gc-at-panel .tabs button.on{background:#1f7a5a;color:#fff;border-color:#1f7a5a}'
 + '#gc-at-panel .tabs button .b{font-weight:700;color:#b0279f;margin-left:4px}#gc-at-panel .tabs button.on .b{color:#ffd6f6}'
 + '#gc-at-panel .body{padding:12px 16px 40px;display:grid;gap:12px}#gc-at-panel .box{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px}'
 + '#gc-at-panel .gc-pk{display:flex;flex-wrap:wrap;gap:6px 14px;padding:9px 0;border-bottom:1px solid #f0f1f3;align-items:flex-start}#gc-at-panel .gc-pk .l{flex:1 1 260px;min-width:0;font-size:13.5px}#gc-at-panel .gc-pk .r{flex:1 1 240px;min-width:0;display:grid;gap:4px;justify-items:start}#gc-at-panel .gc-pk input{width:100%;max-width:340px;box-sizing:border-box;border:1px solid #cfd4d9;border-radius:8px;padding:8px 10px;font:16px Inter,Arial,sans-serif;background:#fff;color:#1f2328}#gc-at-panel .gc-pk.op input[data-mat]{border-color:#d6a100;background:#fffaf0}#gc-at-panel .gc-pk input[data-mprice]{width:130px}'
 + '#gc-at-panel h3{margin:0 0 8px;font-size:14px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}#gc-at-panel h3 .tag{font-size:11px;font-weight:700;border-radius:99px;padding:2px 8px}'
 + '.tag.int{background:#fdecea;color:#9b1c1c}.tag.dr{background:#fff4d6;color:#7a5600}.tag.ok{background:#e3f5ec;color:#16613f}'
 + '#gc-at-panel table{width:100%;border-collapse:collapse;font-size:12.5px}#gc-at-panel th{text-align:left;font-size:11px;color:#6b7280;font-weight:700;border-bottom:1px solid #e5e7eb;padding:5px 6px}#gc-at-panel td{border-bottom:1px solid #f0f1f3;padding:5px 6px;vertical-align:top}'
 + '#gc-at-panel td.q input{width:90px;border:1px solid #d5d9dd;border-radius:6px;padding:3px 6px;font:inherit}#gc-at-panel .cf{white-space:nowrap;font-weight:600}#gc-at-panel .mk{font-size:13px}#gc-at-panel .unr{margin-top:8px;padding:10px 12px;border-radius:8px;background:#fff4e5;border:1px solid #f0b46a;color:#7a4300;font-weight:700}#gc-at-panel .cf.n{color:#b0279f}#gc-at-panel .need{color:#b0279f;font-weight:700}'
 + '#gc-at-panel .fl{margin:0;padding-left:18px;font-size:12px;color:#8a4b00}#gc-at-panel .muted{color:#6b7280;font-size:12px}#gc-at-panel .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}'
 + '#gc-at-panel .rules{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}#gc-at-panel .rules label{display:grid;gap:3px;font-size:12px;color:#4b5563}#gc-at-panel .rules input{border:1px solid #d5d9dd;border-radius:6px;padding:5px 7px;font:inherit}'
 + '#gc-at-panel .big{font-size:22px;font-weight:800}#gc-at-3d{position:fixed;inset:0;z-index:1000060;background:#0e0f12}#gc-at-3d iframe{border:0;width:100%;height:100%}#gc-at-3d .x{position:absolute;top:calc(6px + env(safe-area-inset-top,0px));right:12px;z-index:2;border:1px solid rgba(255,255,255,.18);background:rgba(24,25,29,.8);color:#eee;border-radius:10px;padding:6px 12px;cursor:pointer;font:600 13px Inter,Arial,sans-serif}'
 + '@media (max-width:640px){#gc-at-panel .sh{width:100%}#gc-at-panel td.q input{width:70px}#gc-at-panel .tabs{flex-wrap:nowrap;overflow-x:auto;-webkit-overflow-scrolling:touch}#gc-at-panel .tabs button{flex:none}#gc-at-panel .top .tag.int{display:none}#gc-at-panel .body{grid-template-columns:minmax(0,1fr);padding:12px 10px 40px}#gc-at-panel .box{overflow-x:auto;-webkit-overflow-scrolling:touch}#gc-at-panel td{min-width:52px}#gc-at-panel td:first-child{min-width:150px}}';
function css(){ if (D.getElementById('gc-at-css')) return; var st = D.createElement('style'); st.id = 'gc-at-css'; st.textContent = CSS; D.head.appendChild(st); }
function cardHtml(jobId){
  var st = statusOf(jobId), r = S.rec[jobId], m3 = r && r.model3d, p = S.prog[jobId] || { f: 0 };
  var lead = openProject();
  var w = C.autoRunWanted(lead, function(l){ return W._gcPrimeSub && W._gcPrimeSub.of ? W._gcPrimeSub.of(l) : l.bidRole; });
  var t = r && r.targetEstimate, tOk = C.targetOk(t);
  var blank = 0, need = 0, appr = 0, tot = 0; if (r && r.trades) Object.keys(r.trades).forEach(function(k){ var x = r.trades[k]; tot++; blank += +x.blank || 0; need += +x.priceNeeded || 0; if (x.approvedForEstimate) appr++; });
  return '<div class="h"><b>⚡ Auto takeoff</b><span class="st ' + st.k + '">' + esc(st.say) + '</span>' + (tOk ? '<span class="tag ok" style="font-size:11px;font-weight:700;border-radius:99px;padding:2px 8px;background:#e3f5ec;color:#16613f">🎯 Target ' + money(t.total) + '</span>' : '') + '</div>'
    + (st.k === 'reading' ? '<div class="gc-at-prog" data-at-prog="' + esc(jobId) + '"><i style="width:' + Math.round((p.f || 0) * 100) + '%"></i></div><div class="note" data-at-prog-say><span></span></div>' : '')
    + (r && tot ? '<div class="note">' + tot + ' trades · ' + appr + ' approved · ' + blank + ' blank (questions) · ' + need + ' material' + (need === 1 ? '' : 's') + ' need a price · internal only</div>' : '')
    + '<div class="btns"><button class="gc-at-btn pri" data-at="run"' + (S.busy[jobId] ? ' disabled' : '') + '>⚡ ' + (r && tot ? 'Run again' : 'Run auto takeoff') + '</button>'
    + (r && tot ? '<button class="gc-at-btn" data-at="panel">📋 Takeoff & materials</button>' : '')
    + (m3 && m3.ref ? '<button class="gc-at-btn" data-at="3d">🧊 View 3D</button><button class="gc-at-btn" data-at="pb">✎ Open in PlanBuilder</button>' : '')
    + '<button class="gc-at-btn" data-at="test">⬆ Upload plans to test</button></div>'
    + '<div class="note">' + (w.run ? 'Runs by itself when plans land (' + esc(w.why) + ').' : 'Automatic runs are for prime bids and Priority 8–10 — ' + esc(w.why.replace(/ — run it by hand.*$/, '')) + '. Run it by hand any time.') + '</div>';
}
var SIG = '';
function paint(force){
  try {
    css();
    var op = openProject(), pid = op ? C.cleanId(op.id) : '', el = D.getElementById('gc-at-card');
    if (!pid || !jobPage() || !staffish()) { if (el) el.remove(); return; }
    if (S.rec[pid] === undefined && !S.busy['l' + pid] && Date.now() >= ((S.fail || {})[pid] || 0)) { S.busy['l' + pid] = 1; load(pid).then(function(){ S.busy['l' + pid] = 0; paint(true); wantCheck(pid, op); }); }
    var bp = D.getElementById('gc-bp-card');
    if (!el) { el = D.createElement('div'); el.id = 'gc-at-card'; el.setAttribute('data-gc-keep', '1'); }
    if (bp && bp.parentNode) { if (el.previousElementSibling !== bp) bp.parentNode.insertBefore(el, bp.nextSibling); }
    else { var back = null; [].forEach.call(D.querySelectorAll('main button'), function(b){ if (!back && /^\s*←\s*All Projects\s*$/.test(b.textContent || '')) back = b; }); var jb = back && typeof W._gcJobBox === 'function' ? W._gcJobBox(back) : null; if (jb && el.parentNode !== jb) jb.appendChild(el); else if (!jb && !el.parentNode) return; }
    var html = cardHtml(pid);
    if (force || el.__html !== html || el.getAttribute('data-pid') !== pid) { el.innerHTML = html; el.__html = html; el.setAttribute('data-pid', pid); wire(el, pid); var pr = S.prog[pid]; if (pr) setProg(pid, pr); }
  } catch (e) { try { console.warn('[GC AUTOTAKEOFF]', e && e.message); } catch (x) {} }
}
function wire(el, pid){
  el.onclick = function(e){
    var b = e.target.closest('[data-at]'); if (!b) return; var a = b.getAttribute('data-at');
    if (a === 'run') { var op = openProject(); runNewest(pid, { source: 'by hand', jobName: op && (op.name || op.title) }); }
    if (a === 'panel') open(pid);
    if (a === '3d') open3d(pid);
    if (a === 'pb') W.open(C.viewUrl(pid, 'edit'), '_blank', 'noopener');
    if (a === 'test') testUpload();
  };
}

/* ── 🧊 View 3D: PlanBuilder's trade-layer viewer, full screen (an iframe — PlanBuilder's own page and sign-in) ── */
function open3d(jobId){
  jobId = C.cleanId(jobId); if (!jobId) return;
  var url = C.viewUrl(jobId, '3d'), o = D.getElementById('gc-at-3d'); if (o) o.remove();
  o = D.createElement('div'); o.id = 'gc-at-3d'; o.setAttribute('data-gc-keep', '1'); o.setAttribute('data-gc-pu-own', '1');   /* + PBSWEEP: its own full-screen page on a phone (the CRM's page header covered its ✕) */
  o.innerHTML = '<button class="x" aria-label="Close 3D">✕ Close</button><iframe title="3D model" src="' + esc(url) + '" allow="fullscreen"></iframe>';
  D.body.appendChild(o); css();
  o.querySelector('.x').onclick = function(){ o.remove(); };
  return o;
}
D.addEventListener('keydown', function(e){ if (e.key !== 'Escape') return; var o = D.getElementById('gc-at-3d'); if (o) { o.remove(); return; } var p = D.getElementById('gc-at-panel'); if (p) p.remove(); });

/* ── the panel ── */
function conf(i, r, k){ if (r && i.qty != null && C.wallNote(r, k, i)) return '<span class="cf">🟠 ' + C.OLD_SRC + '</span>'; if (C.unproven(i)) return '<span class="cf">🟡 not proven</span>'; if (i.confidence === 'yellow' && C.twoWays(i)) return '<span class="cf">🟢 two ways agree</span>';   /* patch WALLSTOP2 */
  return i.confidence === 'blue' ? '<span class="cf">🔵 plans</span>' : i.confidence === 'yellow' ? '<span class="cf">🟡 measured</span>' : i.confidence === 'manual' ? '<span class="cf">✎ manual</span>' : '<span class="cf n">blank</span>'; }
/* + ESTFIX5: ✅ sure (stated with its source / entered by staff / price approved) · ⚠ guessed or missing — the owner reviews only ⚠ */
function mark(x){ if (C.unproven(x)) return '<span class="mk wn" title="' + esc(C.notProvenOf(x)) + '">⚠</span>'; if (x && x.method === 'manual' && x.qty != null) return '<span class="mk ok" title="entered by staff">✅</span>'; return x && x.mark === '✅' ? '<span class="mk ok" title="' + esc(x.markWhy || 'sure') + '">✅</span>' : '<span class="mk wn" title="' + esc((x && x.markWhy) || 'check') + '">⚠</span>'; }
/* + ESTFIX6 (owner 12/14): how each scope line is priced — material from your own books (Rate Book / Products / price list, source +
   date, in the material list below) · labor / install → 🔎 Sub needed (no number; request sub quotes) · GC → scope only, staff price it.
   Nothing is ever suggested from another job's estimate or proposal. */
function scopeLinesHtml(jobId, k){
  var t = S.rec[jobId].trades[k], L = arr(t.scopePrices); if (!L.length) return '';
  var subs = L.filter(function(x){ return x.state === 'sub'; }).length;
  var rows = L.map(function(x){
    return '<tr><td>' + mark(x) + '</td><td>' + esc(x.item) + (x.qty != null ? ' <span class="muted">' + n(x.qty) + ' ' + esc(x.unit) + '</span>' : '') + '</td><td>'
      + (x.state === 'sub' ? '<span class="need">🔎 Sub needed</span>' : x.state === 'gc' ? '<span class="need">Scope only — staff price</span>' : '<span class="muted">material — see the material list (your books, with source + date)</span>') + '</td></tr>'; }).join('');
  return '<div class="box"><h3>Scope lines — how each is priced <span class="tag int">INTERNAL — staff only</span></h3>'
    + '<div class="muted">Material: only your Rate Book / Products / price list (or a price saved from the 🔍 web price search). Labor / install: never priced here — a sub\'s quote fills it.</div>'
    + '<table style="margin-top:8px"><thead><tr><th></th><th>Scope line</th><th>Priced by</th></tr></thead><tbody>' + rows + '</tbody></table>'
    + (subs ? '<div class="row" style="margin-top:8px"><button class="gc-at-btn" data-p="subreq" data-t="' + k + '">📢 Request sub quotes (' + subs + ')</button><span class="muted">opens 📢 Put on bid portal → ✉️ Invite subs for this job</span></div>' : '') + '</div>';
}
function wallSay(r, k, i){ var x = C.lineNote(r, k, i), has = i.qty != null && i.qty !== ''; return x ? '<div class="need" data-wall="1" style="font-size:12px;white-space:normal">⚠ ' + esc(x) + (x === C.NOT_PROVEN || x === C.NOT_COUNTED || (has && x === C.WALLS_OLD) ? ' <label style="display:inline-flex;align-items:center;gap:6px;min-height:32px;color:#23262b;font-weight:600;white-space:nowrap"><input type="checkbox" data-okq="' + esc(i.id) + '" style="width:18px;height:18px">' + (x === C.NOT_COUNTED ? 'I counted it, it is right' : 'I measured it, it is right') + '</label>' : '') + '</div>' : ''; }   /* patch WALLSTOP + WALLSTOP2 */
/* the box at the top: which sheets could not be read for sure and why, or a takeoff made before the check */
function wallBox(r){
  var st = C.wallsState(r); if (C.wallsTyped(r)) { var W0 = C.wallsSafe(r).trades; if (!Object.keys(W0).some(function(k){ return W0[k].measure; })) return ''; } if (C.wallsTyped(r)) return '<div class="unr" data-walls="typed"><b>The wall amounts here were typed by hand and are kept.</b><br>Only the material list still comes from the old reading: ⚡ Run again.</div>';
  if (st === 'old') return '<div class="unr" data-walls="old" role="alert"><b>Walls: ' + esc(C.WALLS_OLD) + '</b><br>⚡ Run again checks the sheets with the new reader.</div>';
  if (st !== 'unsure') return '';
  return '<div class="unr" data-walls="unsure" role="alert">' + arr(r.wallsRead.levels).filter(function(L){ return L && L.sure === false; }).map(function(L){ return '<b>Walls not sure on ' + esc(L.sheet || L.level) + (L.level && L.sheet ? ' (' + esc(L.level) + ')' : '') + '.</b> No amount from these walls or their outline is given. Measure, then type the amounts.<br><span style="font-weight:400">' + esc(arr(L.why).join('; ')) + '</span>'; }).join('<br>') + '</div>';
}
/* patch TICKKEEP: the plans were read again and say something else than the person did: his number stays, he decides */
function newerHtml(k, i){ if (i.method === 'manual' && i.gone && !i.newer) return '<div class="need" data-gone="' + esc(i.id) + '" style="font-size:12px;white-space:normal;margin-top:4px">Not on the new plans. Yours: ' + n(i.qty) + '.<div class="row" style="margin-top:4px"><button class="gc-at-btn" data-p="savequ" data-t="' + k + '" data-id="' + esc(i.id) + '" data-nq="keep">Keep mine</button></div></div>';
  return i.method === 'manual' && i.newer ? '<div class="need" data-newer="' + esc(i.id) + '" style="font-size:12px;white-space:normal;margin-top:4px">New plans say ' + n(i.newer.qty) + (i.newer.ref ? ' (' + esc(i.newer.ref) + ')' : '') + '. Yours: ' + n(i.qty) + '.<div class="row" style="margin-top:4px">'
  + ['keep|Keep mine', 'new|Use new'].map(function(z){ z = z.split('|'); return '<button class="gc-at-btn" data-p="savequ" data-t="' + k + '" data-id="' + esc(i.id) + '" data-v="' + esc(i.newer.qty) + '" data-nq="' + z[0] + '">' + z[1] + '</button>'; }).join('') + '</div></div>' : ''; }
/* patch MATONLY (owner 12/24): material only. Each measured line, then its material: blank until the plans or a person name it, typed right here (a list of your
   Rate Book and Products names helps), once for every room with the same blank. The list to buy follows after Save, with prices to type where there is none. */
function matNames(){ var P = pricesNow(), o = {}; P.rateBook.filter(function(x){ return x.type !== 'labor'; }).forEach(function(x){ o[x.desc] = 1; }); P.products.forEach(function(x){ o[x.name] = 1; }); return Object.keys(o).sort().slice(0, 800); }
function matHtml(r, k, t, stop, foot){
  var can = S.can || {}, no$ = can.prices === false, L = arr(t.picks), done = {}, open = C.openPicks(t).length;
  var picks = L.map(function(p, i){ var like = L.filter(function(x){ return x.part === p.part && !x.material; }).length, first = !p.material && like > 1 && !done[p.part]; if (first) done[p.part] = 1;
    return '<div class="gc-pk' + (p.material ? '' : ' op') + '"><div class="l">' + esc(p.label) + (p.read ? ' <span class="need">Needs measuring</span>' : '') + (p.seen && p.seen.length ? '<div class="muted">' + p.seen.map(function(x){ return '<button class="gc-at-btn" data-p="pkuse" data-i="' + i + '" data-v="' + esc(x.material) + '">' + esc(x.sheet) + ' says ' + esc(x.material) + '</button>'; }).join(' ') + '</div>' : '') + '</div>'
      + '<div class="r"><input data-mat="' + esc(p.id) + '" list="gc-at-mats" placeholder="Pick the material" value="' + esc(p.material) + '" aria-label="Material for ' + esc(p.label) + '"><div class="muted">' + (p.by ? '✎ ' + esc(p.by) + (p.at ? ' · ' + esc(when(p.at)) : '') : p.sheet ? 'From sheet ' + esc(p.sheet) : '') + '</div>' + (first ? '<button class="gc-at-btn" data-p="pkall" data-i="' + i + '">Use for all ' + like + ' blank</button>' : '') + '</div></div>'; }).join('');
  var sum = 0, miss = open, buy = arr(t.materials).map(function(m){ var a = m.unitPrice == null ? null : Math.round(m.unitPrice * m.qty * 100) / 100; if (a == null) miss++; else sum += a; var id = esc(m.item + '|' + m.unit);
    return '<div class="gc-pk"><div class="l"><b>' + esc(m.item) + '</b><div class="muted">' + n(m.qty) + ' ' + esc(m.unit) + (m.basis ? ' · ' + esc(m.basis) : '') + '</div></div>' + (no$ ? '' : '<div class="r"><div class="row">$ <input data-mprice="' + id + '" inputmode="decimal" placeholder="Price per ' + esc(m.unit) + '" value="' + (m.unitPrice == null ? '' : m.unitPrice) + '" aria-label="Price for ' + esc(m.item) + '">' + (a == null ? '' : '<b>' + money(a) + '</b>') + '</div><div class="muted">'
      + (m.unitPrice != null ? esc(m.priceSource || '') : m.seenPrices ? 'Two prices: ' + m.seenPrices.map(function(x){ return money(x.price) + ' ' + esc(x.source); }).join(', ') : m.suggested ? 'Maybe ' + money(m.suggested.unitPrice) + ', ' + esc(m.suggested.source) + (can.approve ? ' <button class="gc-at-btn" data-p="papprove" data-t="' + k + '" data-i="' + arr(t.materials).indexOf(m) + '">Use it</button>' : '') : '') + '</div></div>') + '</div>'; }).join('');
  return '<div class="box" data-matonly="' + k + '"><h3>Materials' + (open ? ' <span class="tag dr">' + open + ' to pick</span>' : '') + '</h3><datalist id="gc-at-mats">' + matNames().map(function(x){ return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>'
    + (picks || '<div class="muted">Nothing to pick here.</div>') + '</div><div class="box"><h3>List to buy <span class="tag int">INTERNAL: never on the bid site, never to subs or customers</span></h3>'
    + (stop ? '<div class="need">Save this trade once: the list is made again.</div>' : buy || '<div class="muted">Comes when an amount is measured and its material is picked.</div>')
    + '<div class="row" style="margin-top:8px"><button class="gc-at-btn pri" data-p="savequ" data-t="' + k + '">✎ Save my changes</button>' + (no$ ? '<span class="muted" data-noprices="1">Amounts and materials only. Prices are with the PM and the office.</span>' : stop ? '' : '<span data-mtotal="1">' + (miss ? (sum ? 'So far <b>' + money(sum) + '</b> · ' : '') + '<span class="need">' + miss + ' price' + (miss > 1 ? 's' : '') + ' missing</span>' : arr(t.materials).length ? 'Total <b>' + money(sum) + '</b>' : '') + '</span>') + '<span class="muted">Labor: Sub needed</span><button class="gc-at-btn" data-p="subreq" data-t="' + k + '">📢 Request sub quotes</button></div>' + foot + '</div>';
}
function tradeHtml(jobId, k){
  var r = S.rec[jobId], t = r.trades[k], can = S.can || {}, ap = t.approved, ws = C.provenOnly(r).trades[k] || t, stop = ws.measure === true, wOld = stop && C.wallsSafe(r).trades[k].measure, nW = C.openLines(r, k).filter(function(i){ return i.qty != null; }).length;   /* patch WALLSTOP: an old takeoff's wall amounts are marked and never go on */
  var items = arr(t.items).map(function(i){
    return '<tr><td>' + mark(i) + ' ' + esc(i.item) + (i.alt ? '<div class="muted">' + i.alt.map(function(a){ return esc((a.method || a.room) + ': ' + (a.qty == null ? '?' : a.qty)); }).join(' · ') + '</div>' : '') + (i.manual ? '<div class="muted">' + (i.manual.used ? '✓ took the new plans: ' : i.manual.confirmed ? (C.notProvenOf(i) === C.NOT_COUNTED ? '✓ counted, right: ' : '✓ measured, right: ') : '✎ ') + esc(i.manual.by) + (s(i.manual.at) ? ' · ' + esc(when(i.manual.at)) : '') + (i.auto && !i.manual.confirmed && i.auto.qty != null ? ' · auto said ' + n(i.auto.qty) : '') + '</div>' : '') + newerHtml(k, i) + wallSay(r, k, i) + '</td>'
      + '<td class="q"><input inputmode="decimal" data-qty="' + esc(i.id) + '" value="' + (i.qty == null ? '' : esc(i.qty)) + '" placeholder="' + (i.measure ? 'measure' : '?') + '" aria-label="Quantity"></td><td>' + esc(i.unit) + '</td><td>' + conf(i, r, k) + '</td><td class="muted">' + esc(i.ref) + '</td><td class="muted">' + (i.measure && i.qty == null ? '' : esc(i.method)) + '</td></tr>';
  }).join('');
  /* + ROUND 5: a suggested price shows as a suggestion with its source and an Approve button (staff with the approve role) */
  var mats = arr(t.materials).map(function(m, mi){ if (stop && ws.materials[mi] && ws.materials[mi].measure) return '<tr><td>' + esc(m.item) + '</td><td colspan="5"><span class="need">' + (!wOld ? (nW ? 'Not proven: measure first' : 'Save this trade once: the list is made again') : C.wallsTyped(r) ? 'Run the takeoff again' : 'Measure the walls first') + '</span></td></tr>'; var sg = m.unitPrice == null && m.suggested; if (can.prices === false) return '<tr><td>' + esc(m.item) + '</td><td>' + n(m.qty) + '</td><td>' + esc(m.unit) + '</td></tr>'; return '<tr><td>' + esc(m.item) + '</td><td>' + n(m.qty) + '</td><td>' + esc(m.unit) + '</td><td>' + (sg ? '<span class="need">suggested ' + money(m.suggested.unitPrice) + '</span>' : m.unitPrice == null ? '<span class="need">Needs pricing</span>' : money(m.unitPrice)) + '</td><td>' + (m.unitPrice == null ? '' : money(m.unitPrice * m.qty)) + '</td><td class="muted">' + (sg ? 'suggested — source: ' + esc(m.suggested.source) + (can.approve ? ' <button class="gc-at-btn" data-p="papprove" data-t="' + k + '" data-i="' + mi + '">Approve</button>' : '') : esc(m.priceSource || '')) + '</td></tr>'; }).join('');
  var shared = r.supplierShare && r.supplierShare.trades && r.supplierShare.trades[k] && !r.supplierShare.trades[k].revoked;
  var foot = '<div class="row" style="margin-top:8px">' + (can.approve ? (ap ? '<button class="gc-at-btn" data-p="unapprove" data-t="' + k + '">↩ Take back approval</button>' : '<button class="gc-at-btn pri" data-p="approve" data-t="' + k + '"' + (mats && !stop ? '' : ' disabled') + '>✅ Approve this list</button>')
      + (ap ? (shared ? '<button class="gc-at-btn" data-p="unshare" data-t="' + k + '">✕ Stop sharing with suppliers</button>' : '<button class="gc-at-btn" data-p="share" data-t="' + k + '">📤 Share with suppliers</button>') : '') : '<span class="muted">An Admin or an estimator approves material lists.</span>') + '</div>';
  var chk = arr(t.items).filter(function(i){ return C.unproven(i) || (i.mark !== '✅' && i.method !== 'manual'); }).length;
  return '<div class="box"><h3>' + esc(TR[k] || k) + ' — quantities <span class="tag dr">' + arr(t.items).length + ' items · ' + (t.blank || 0) + ' blank · ⚠ ' + chk + ' to review</span></h3>'
    + '<table><thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Source</th><th>Sheet</th><th>How</th></tr></thead><tbody>' + items + '</tbody></table>'
    + '<div class="row" style="margin-top:8px"><button class="gc-at-btn" data-p="savequ" data-t="' + k + '">✎ Save my changes</button><span class="muted">Your amounts and ticks are kept with your name and the date; a new run never overwrites what you typed. The material list follows.</span></div>'
    + (arr(t.flags).length ? '<ul class="fl" style="margin-top:8px">' + t.flags.filter(function(f){ return !(can.prices === false && /^price/.test(f.kind)); }).map(function(f){ return '<li>⚑ ' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '') + '</div>'
    + scopeLinesHtml(jobId, k)
    + (t.matOnly ? matHtml(r, k, t, stop, foot) : '<div class="box"><h3>Material list <span class="tag int">INTERNAL — never on the bid site, never to subs or customers</span>' + (ap ? '<span class="tag ok">✅ Approved · ' + esc(ap.by) + '</span>' : '<span class="tag dr">Draft — awaiting approval</span>') + (shared ? '<span class="tag ok">📤 Shared with suppliers (quantities only)</span>' : '') + '</h3>'
    + (mats ? '<table><thead><tr><th>Material</th><th>Qty</th><th>Unit</th>' + (can.prices === false ? '' : '<th>Unit price</th><th>Amount</th><th>Price from</th>') + '</tr></thead><tbody>' + mats + '</tbody></table>' : '<div class="muted">' + (nW ? 'Waits for ' + nW + ' amount' + (nW === 1 ? '' : 's') + ' above: measure or tick ' + (nW === 1 ? 'it' : 'them') + ', then save.' : 'No material lines — the quantities it needs are blank (answer the questions) or this trade has no assembly rule yet.') + '</div>')
    + (can.prices === false ? '<div class="muted" data-noprices="1" style="margin-top:8px">Amounts and materials only. Prices are with the PM and the office.</div>' : '<div class="row" style="margin-top:8px">' + (t.total != null && !stop ? '<span>Total <b>' + money(t.total) + '</b></span>' : '<span class="muted">No total — ' + (t.priceNeeded || 0) + ' line' + (t.priceNeeded === 1 ? '' : 's') + ' need a price (nothing is made up).</span>') + (can.approve && t.priceSuggested ? '<button class="gc-at-btn" data-p="papprove" data-t="' + k + '">Approve all suggested (' + t.priceSuggested + ')</button>' : '') + (t.laborHours ? '<span class="muted">Labor ' + n(t.laborHours.hours) + ' h — ' + esc(t.laborHours.from) + '</span>' : '<span class="muted">Labor: none (only from the Rate Book)</span>') + '</div>')   /* patch TKNOMONEY: by role, the server sends none either */
    + foot + '</div>');
}
function estimateHtml(jobId){
  var r = S.rec[jobId], e = S.est && S.est[jobId], t = r.targetEstimate, ok = C.targetOk(t), can = S.can || {};
  if (!e) return '<div class="box"><h3>🧊 3D estimate</h3><div class="muted">Loading…</div></div>';
  if (e.noPrices) return '<div class="box"><h3>🧊 3D estimate <span class="tag int">INTERNAL</span></h3><div class="muted" data-noprices="1">Amounts and materials only. Prices are with the PM and the office.</div><table style="margin-top:8px"><thead><tr><th>Trade</th><th>Line</th><th>Qty</th></tr></thead><tbody>' + e.lines.map(function(l){ return '<tr><td>' + esc(TR[l.trade] || l.trade) + '</td><td>' + esc(l.item) + '</td><td>' + (l.need ? '<span class="need">' + esc(l.need) + '</span>' : n(l.qty) + ' ' + esc(l.unit)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  var rows = e.lines.map(function(l){ return '<tr><td>' + esc(TR[l.trade] || l.trade) + '</td><td>' + esc(l.item) + '</td><td>' + n(l.qty) + ' ' + esc(l.unit) + '</td><td>' + (l.need === 'needs measuring' ? '<span class="need">needs measuring</span>' : l.need === 'pick the material' ? '<span class="need">pick the material</span>' : l.unitPrice == null ? '<span class="need">price needed</span>' : money(l.unitPrice)) + '</td><td>' + (l.amount == null ? '' : money(l.amount)) + '</td><td class="muted">' + esc(l.priceSource || '') + '</td></tr>'; }).join('');
  return '<div class="box"><h3>🧊 3D estimate <span class="tag int">INTERNAL</span>' + (ok ? '<span class="tag ok">🎯 Tentative target ' + money(t.total) + ' · ' + esc(t.approvedBy) + '</span>' : t && t.superseded ? '<span class="tag dr">Target superseded (' + esc(t.superseded.why) + ')</span>' : '<span class="tag dr">Not approved — not used anywhere as a number</span>') + '</h3>'
    + '<div class="row"><span class="big">' + (e.total == null ? '—' : money(e.total)) + '</span><span class="muted">' + e.priced + ' priced line' + (e.priced === 1 ? '' : 's') + ' · ' + e.priceNeeded + ' “price needed” (not in the total) · labor not included</span></div>'
    + (t && t.stale ? '<div class="muted" style="color:#8a5a00">⚑ The takeoff changed after the target was approved (now ' + money(t.stale.newTotal) + ') — approve again to update it.</div>' : '')
    + '<table style="margin-top:8px"><thead><tr><th>Trade</th><th>Line</th><th>Qty</th><th>Unit price</th><th>Amount</th><th>Price from</th></tr></thead><tbody>' + rows + '</tbody></table>'
    + '<div class="row" style="margin-top:8px">' + (can.approve ? '<button class="gc-at-btn pri" data-p="target" data-total="' + esc(e.total) + '"' + (e.total > 0 ? '' : ' disabled') + '>🎯 Approve as tentative target</button>' + (ok ? '<button class="gc-at-btn" data-p="untarget">↩ Withdraw target</button>' : '') : '<span class="muted">An Admin or an estimator approves the target.</span>')
    + '<span class="muted">Used as the job\'s tentative estimate target until the real estimate is adopted (then it is marked superseded and kept).</span></div></div>';
}
function shareHtml(jobId){
  var r = S.rec[jobId], sh = C.subShareOf(r), can = S.can || {};
  var subs = arr(sh.subs).filter(function(x){ return !x.revoked; });
  return '<div class="box"><h3>👁 Show 3D model to subs <span class="tag ' + (sh.mode === 'off' ? 'dr' : 'ok') + '">' + (sh.mode === 'off' ? 'Off' : sh.mode === 'all' ? 'All subs bidding this job' : 'Selected subs only') + '</span></h3>'
    + '<div class="muted">View-only on the bid site: the building, the trade layers and the detail pins — never prices, labor, totals, the 3D estimate, material lists or questions. Nothing is sent; it just shows in their bid portal.</div>'
    + (can.approve ? '<div class="row" style="margin-top:8px"><button class="gc-at-btn' + (sh.mode === 'off' ? ' pri' : '') + '" data-p="s3" data-m="off">Off</button><button class="gc-at-btn' + (sh.mode === 'selected' ? ' pri' : '') + '" data-p="s3" data-m="selected">Selected subs only</button><button class="gc-at-btn' + (sh.mode === 'all' ? ' pri' : '') + '" data-p="s3" data-m="all">All subs bidding</button></div>'
      + '<div class="row" style="margin-top:8px"><input data-subem placeholder="Sub e-mail (invited / bidding)" style="flex:1;min-width:200px;border:1px solid #d5d9dd;border-radius:6px;padding:5px 7px;font:inherit"><button class="gc-at-btn" data-p="s3add">+ Add sub</button></div>' : '')
    + (subs.length ? '<table style="margin-top:8px"><thead><tr><th>Sub</th><th>Shared by</th><th>When</th><th></th></tr></thead><tbody>' + subs.map(function(x){ return '<tr><td>' + esc(x.name || x.email || x.id) + '</td><td>' + esc(x.by) + '</td><td>' + esc(s(x.at).slice(0, 10)) + '</td><td>' + (can.approve ? '<button class="gc-at-btn" data-p="s3rev" data-em="' + esc(x.email) + '" data-id="' + esc(x.id) + '">Revoke</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '')
    + '</div>';
}
function rulesHtml(){
  var R = S.rules || {}, can = S.can || {}, L = S.ruleLabels || {}, D0 = S.ruleDefaults || {};
  var rows = Object.keys(D0).map(function(t){ return Object.keys(D0[t]).map(function(k){ var v = R[t] && R[t][k] != null ? R[t][k] : ''; return '<label>' + esc((TR[t] || t) + ' — ' + ((L[t] && L[t][k]) || k)) + '<input data-rule="' + t + '.' + k + '" inputmode="decimal" value="' + esc(v) + '" placeholder="' + esc(D0[t][k]) + ' (default)"' + (can.rules ? '' : ' disabled') + '></label>'; }).join(''); }).join('');
  return '<div class="box"><h3>⚙ Assembly rules <span class="tag dr">company-wide</span></h3><div class="muted">Waste %, stud spacing, sheet size, coverage — what the Estimate Builder calculators don\'t already keep (their waste % settings are used first). Blank = the default shown.</div><div class="rules" style="margin-top:8px">' + rows + '</div>'
    + (can.rules ? '<div class="row" style="margin-top:8px"><button class="gc-at-btn pri" data-p="rules">Save rules</button></div>' : '<div class="muted" style="margin-top:6px">An Admin or an estimator changes these.</div>') + '</div>';
}
function accHtml(jobId){
  var a = S.acc && S.acc[jobId], sc = S.score || {};
  var say = Object.keys(sc).map(function(k){ return '<span class="tag ok" style="margin-right:4px">' + esc(sc[k].say) + ' (' + sc[k].jobs + ' job' + (sc[k].jobs > 1 ? 's' : '') + ')</span>'; }).join('');
  return '<div class="box"><h3>🎯 Accuracy — listed vs. bought</h3><div>' + (say || '<span class="muted">No score yet — it starts once a won job has supplier POs / itemized receipts.</span>') + '</div>'
    + (a ? '<table style="margin-top:8px"><thead><tr><th>Trade</th><th>Listed</th><th>Bought</th><th>Off by</th></tr></thead><tbody>' + Object.keys(a.accuracy || {}).map(function(k){ var x = a.accuracy[k]; return '<tr><td>' + esc(TR[k] || k) + '</td><td>' + n(x.listed) + ' ' + esc(x.unit || '') + '</td><td>' + n(x.bought) + '</td><td>' + (x.errPct == null ? '<span class="muted">' + esc(x.why || '') + '</span>' : n(x.errPct) + '%') + '</td></tr>'; }).join('') + '</tbody></table>'
      + (arr(a.missing).length ? '<ul class="fl">' + a.missing.map(function(m){ return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '') : '<div class="row" style="margin-top:8px"><button class="gc-at-btn" data-p="acc">Compare with what was bought</button></div>') + '</div>';
}
/* 📑 which PDF layers (CAD optional content) each sheet has, and where each level's walls came from */
function layersHtml(jobId){
  var P = S.rec[jobId].pdfLayers || {}, sh = arr(P.sheets), lv = arr(P.levels);
  var kind = function(n){ return /^[AI]-WALL(?!-(PATT|HTCH|PRHT|ANNO|IDEN|NPLT))/.test(n) ? 'wall' : /^A-(DOOR|GLAZ)|^A-COLS|^S-COLS/.test(n) ? 'plan' : /ANNO|TEXT|IDEN|DIMS|TTLB|STAMP|NOTE|SYMB/.test(n) ? 'note' : /HTCH|PATT/.test(n) ? 'hatch' : /GRID/.test(n) ? 'grid' : ''; };
  var chip = { wall: '🧱 wall', plan: '🚪 plan', note: '📝 notes', hatch: '▦ hatch', grid: '# grid' };
  return '<div class="box"><h3>📑 PDF layers <span class="tag int">INTERNAL</span></h3>'
    + '<div class="muted">CAD sets usually keep their layers (A-WALL, A-DOOR, S-COLS, M-DUCT…) in the PDF. Walls are read from the wall layers first; a sheet with no layers is read from its line weights. ' + (P.total ? '<b>This set has ' + P.total + ' layers</b>, on ' + sh.length + ' plan sheet' + (sh.length === 1 ? '' : 's') + ' we read.' : '<b>This set has no PDF layers</b> — every sheet is read from line weights.') + '</div>'
    + (lv.length ? '<table style="margin-top:8px"><thead><tr><th>Level</th><th>Walls from</th><th>Cross-check</th></tr></thead><tbody>' + lv.map(function(L){ var c = L.check; return '<tr><td><b>' + esc(L.level) + '</b><div class="muted">' + esc(L.sheet) + '</div></td><td>' + esc(L.wallsFrom) + '</td><td>' + (c ? (c.skipped ? '<span class="muted">' + esc(c.skipped) + '</span>' : (c.walls != null ? esc(c.walls) + ' walls on the layer · ' : '') + (c.confirmed != null ? esc(c.confirmed) + ' confirmed · ' : '') + '<span class="need">' + esc(c.doubtful || 0) + ' doubtful</span> plan lines (drawn faint, not counted)') : '<span class="muted">no other sheet of this level has layers</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '')
    + (sh.length ? '<table style="margin-top:8px"><thead><tr><th>Sheet</th><th>Layers (lines drawn)</th></tr></thead><tbody>' + sh.map(function(x){ return '<tr><td><b>' + esc(x.sheet) + '</b><div class="muted">' + esc(x.title) + '</div>' + (x.wallLines ? '<div class="muted">' + x.wallLines + ' wall lines</div>' : '') + '</td><td>' + arr(x.layers).slice(0, 24).map(function(l){ var k = kind(l.name); return '<span class="tag' + (k === 'wall' ? ' ok' : '') + '" style="margin:0 4px 4px 0;display:inline-block">' + esc(l.name) + ' <span class="muted">' + l.lines + (k ? ' · ' + chip[k] : '') + '</span></span>'; }).join('') + (arr(x.layers).length > 24 ? '<span class="muted">+' + (x.layers.length - 24) + ' more</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '')
    + '</div>';
}
function npHtml(jobId){
  var r = S.rec[jobId], L = arr(r.needsPricing), f = S.npf || 'open', NOW = C.npNow(r), SAFE = C.provenOnly(r).needsPricing;   /* patch WALLSTOP2: the amounts as the takeoff has them now */
  L = L.map(function(x){ return Object.assign({}, x, { whereToFind: whereToFind(x) }); }); r.needsPricing = L;   /* our lists change: where-to-find is worked out again each time it is shown */
  var list = L.map(function(x, i){ return { x: x, i: i }; }).filter(function(o){ return f === 'all' || (f === 'open' ? o.x.status !== 'priced' : o.x.stated); });
  var st = { new: '🆕 New', requested: '⏳ Requested', priced: '✅ Priced' };
  return '<div class="box"><h3>🔎 Needs pricing <span class="tag int">INTERNAL</span><span class="tag dr">' + L.filter(function(x){ return x.status !== 'priced'; }).length + ' open</span></h3>'
    + '<div class="muted">Brand / model only as the plans and schedules state them (🔵). Where they don\'t, it says so — find the basis of design. Where to find it: our suppliers / past purchases / subs first, then the manufacturer the plans name. Nothing is sent by itself.</div>'
    + '<div class="row" style="margin:8px 0">' + [['open', 'Open'], ['brand', 'Brand on the plans'], ['all', 'All']].map(function(b){ return '<button class="gc-at-btn' + (f === b[0] ? ' pri' : '') + '" data-p="npf" data-f="' + b[0] + '">' + b[1] + '</button>'; }).join('') + '</div>'
    + '<table><thead><tr><th>Item</th><th>Brand / model</th><th>Qty</th><th>Where to find it</th><th>Status</th><th></th></tr></thead><tbody>'
    + list.map(function(o){ var x = o.x; return '<tr><td><b>' + esc(x.item) + '</b><div class="muted">' + esc(TR[x.trade] || x.trade) + (x.specSection ? ' · spec ' + esc(x.specSection) : '') + (x.refs ? ' · ' + esc(x.refs) : '') + '</div>' + (x.description && x.description !== x.item ? '<div class="muted">' + esc(x.description) + '</div>' : '') + (x.chosenBy ? '<div class="muted">✎ chosen by staff — ' + esc(x.chosenBy) + ' (3D finish picker)</div>' : '') + (x.needsInfo ? '<div class="need">Needs info: ' + esc(x.needsInfo) + '</div>' : '') + '</td>'
      + '<td>' + (x.chosenBy && !/^brand not specified/.test(x.brand) ? '✎ <b>' + esc(x.brand) + '</b>' + (x.model ? '<div class="muted">' + esc(x.model) + '</div>' : '') : x.stated ? '🔵 <b>' + esc(x.brand) + '</b>' + (x.model ? '<div class="muted">' + esc(x.model) + '</div>' : '') + (x.orEqual ? '<div class="muted">or equal</div>' : '') : '<span class="need">' + esc(x.brand) + '</span>') + '</td>'
      + '<td>' + (NOW[o.i].qty == null ? '<span class="need">blank</span>' : n(NOW[o.i].qty)) + ' ' + esc(NOW[o.i].unit) + (NOW[o.i].qty != null && arr(SAFE)[o.i].qty == null ? '<div class="need">Not proven</div>' : '') + '</td>'
      + '<td>' + (arr(x.whereToFind).length ? arr(x.whereToFind).map(function(w){ return '<div>' + esc(w.name) + ' <span class="muted">· ' + esc(w.type) + ' · ' + esc(w.source) + '</span></div>'; }).join('') : '<span class="muted">nothing in our lists yet</span>') + '</td>'
      + '<td>' + esc(st[x.status] || x.status) + (x.rateRef ? '<div class="muted">' + esc(x.rateRef) + '</div>' : '') + '</td>'
      + '<td style="white-space:nowrap"><button class="gc-at-btn" data-p="npreq" data-i="' + o.i + '">✉️ Request price</button> <button class="gc-at-btn" data-p="npsub" data-i="' + o.i + '">👷 Find a sub</button> ' + (x.status !== 'priced' ? '<button class="gc-at-btn" data-p="nppriced" data-i="' + o.i + '">✅ Priced</button>' : '') + '</td></tr>'; }).join('')
    + '</tbody></table>' + (list.length ? '' : '<div class="muted" style="margin-top:8px">Nothing here.</div>') + '<div id="gc-at-npx"></div></div>';
}
function gapsHtml(){
  var G = S.gaps; if (!G) return '<div class="box"><h3>🧩 Build plan</h3><div class="muted">Loading…</div></div>';
  var can = S.can || {}, L = arr(G.list).slice().sort(function(a, b){ return (b.count || 0) - (a.count || 0) || s(a.what).localeCompare(s(b.what)); });
  var stc = { 'new': 'dr', 'needs build': 'dr', 'auto-built': 'ok', built: 'ok' };
  return '<div class="box"><h3>🧩 Build plan — missing from PlanBuilder <span class="tag int">staff</span><span class="tag dr">' + L.length + '</span></h3>'
    + '<div class="muted">Things plan sets had that PlanBuilder has no type for — most frequent first. Auto-built = the plans sized it, so a parametric object was made (saved for reuse). Needs build = not enough drawing. “Promote to catalog” makes it a first-class type (its price stays “price needed” until the Rate Book / catalog has one).</div>'
    + '<table style="margin-top:8px"><thead><tr><th>Jobs</th><th>What</th><th>Trade</th><th>Status</th><th>Auto-built / needs</th><th>Seen on</th><th></th></tr></thead><tbody>'
    + L.map(function(g){ return '<tr><td><b>' + (g.count || 0) + '</b></td><td>' + esc(g.what) + '<div class="muted">' + esc(g.text) + '</div></td><td>' + esc(TR[g.trade] || g.trade) + '</td><td><span class="tag ' + (stc[g.status] || 'dr') + '">' + esc(g.status) + '</span></td>'
      + '<td>' + (g.object ? '🔵 ' + esc(g.object.size) + ' · ' + esc(g.object.unit) + (g.autoFrom ? '<div class="muted">auto-built from ' + esc(g.autoFrom) + '</div>' : '') : '<span class="muted">needs ' + esc(g.needs || 'drawing') + '</span>') + '</td>'
      + '<td class="muted">' + esc(arr(g.sheets).slice(0, 3).join(', ')) + '</td><td>' + (can.approve && g.status !== 'built' ? '<button class="gc-at-btn" data-p="promote" data-k="' + esc(g.key) + '">⬆ Promote to catalog</button>' : '') + '</td></tr>'; }).join('')
    + '</tbody></table>' + (L.length ? '' : '<div class="muted" style="margin-top:8px">Nothing yet — gaps are recorded as plan sets are read.</div>') + '</div>';
}
function npRequest(jobId, i){
  var r = S.rec[jobId], x = arr(r.needsPricing)[i]; if (!x) return;
  var sups = arr(x.whereToFind).filter(function(w){ return w.type === 'supplier' || w.type === 'distributor' || w.type === 'manufacturer rep'; });
  var box = D.getElementById('gc-at-npx'); if (!box) return;
  box.innerHTML = '<div class="box" style="margin-top:10px;border-color:#1f7a5a"><b>✉️ Request a price — ' + esc(x.item) + '</b><div class="muted">Opens a draft in your own compose box. Nothing is sent until you press Send. Only the job\'s street goes to the supplier — never our prices.</div><div class="row" style="margin-top:8px">'
    + (sups.length ? sups.map(function(w, k){ return '<button class="gc-at-btn" data-p="npdraft" data-i="' + i + '" data-w="' + k + '">' + esc(w.name) + ' <span class="muted">(' + esc(w.source) + ')</span></button>'; }).join('') : '<span class="muted">No supplier for this in our lists — add one in Vendors, or use the manufacturer the plans name.</span>') + '</div></div>';
}
function npDraft(jobId, i, k){
  var r = S.rec[jobId], x = arr(r.needsPricing)[i], sups = arr(x && x.whereToFind).filter(function(w){ return w.type === 'supplier' || w.type === 'distributor' || w.type === 'manufacturer rep'; }), w = sups[k]; if (!w) return;
  var v = arr(crmData().vendors).filter(function(z){ return s(z.id) === s(w.id) || low(z.company || z.name) === low(w.name); })[0] || {};
  var op = openProject(), street = s(op && (op.address || op.street || op.siteAddress)).split(',')[0];
  var body = 'Hello ' + s(w.name) + ',\n\nCould you quote the following for a project at ' + (street || 'our job site') + '?\n\n• ' + x.item + (x.stated ? '\n   Brand / model (as specified): ' + x.brand + (x.model ? ' — ' + x.model : '') + (x.orEqual ? ' (or equal)' : '') : '\n   Brand not specified — please suggest a basis of design') + '\n   Quantity: ' + ((C.provenOnly(r).needsPricing[i] || {}).qty == null ? 'to be confirmed' : x.qty + ' ' + x.unit) + (x.refs ? '\n   Plan reference: ' + x.refs : '') + '\n\nPlease include lead time. Thank you,\nGrayCo';
  var ok = false;
  try { if (typeof W._gcCompose === 'function') { W._gcCompose({ to: s(v.email), subject: 'Price request — ' + x.item + ' — GrayCo', body: body, pid: op ? s(op.id) : '', about: 'supplier' }); ok = true; } } catch (e) {}
  if (!ok) { try { if (typeof W._gcGmail === 'function') { W._gcGmail({ to: s(v.email), subject: 'Price request — ' + x.item + ' — GrayCo', body: body }); ok = true; } } catch (e) {} }
  if (!ok) return toast('The compose box is not available on this screen.');
  fn({ action: 'np-status', jobId: jobId, index: i, status: 'requested', assignedTo: me() }).then(function(){ return load(jobId, true); }).then(rpaint);
}
function npSub(jobId, i){
  var r = S.rec[jobId], x = arr(r.needsPricing)[i], re = TRADE_WORDS[x && x.trade];
  var subs = arr(crmData().subs).filter(function(b){ var tr = [b.trade, b.trades, b.category].map(function(z){ return Array.isArray(z) ? z.join(' ') : s(z); }).join(' '); return b && !b.deleted && re && re.test(tr); });
  var groups = []; try { groups = W._gcSubGroups ? arr(W._gcSubGroups.list()).filter(function(g){ return re && re.test(s(g.name) + ' ' + s(g.trade)); }) : []; } catch (e) {}
  var box = D.getElementById('gc-at-npx'); if (!box) return;
  box.innerHTML = '<div class="box" style="margin-top:10px;border-color:#1f7a5a"><b>👷 Subs who install ' + esc(TR[x.trade] || x.trade) + '</b>' + (groups.length ? '<div class="muted">Sub groups: ' + groups.map(function(g){ return esc(g.name); }).join(', ') + '</div>' : '')
    + (subs.length ? '<ul style="margin:6px 0 0 18px;padding:0">' + subs.slice(0, 40).map(function(b){ return '<li>' + esc(b.company || b.name) + ' <span class="muted">' + esc([].concat(b.trades || b.trade || []).join(', ')) + '</span></li>'; }).join('') + '</ul>' : '<div class="muted">No sub in the CRM lists this trade yet.</div>') + '</div>';
}
/* patch AUTOP8: the written scope, trade by trade — copy it, or make it a scope in 📋 Scopes */
function scopeHtml(jobId){
  var x = C.scopeOf(S.rec[jobId] || {});
  if (!x.trades.length) return '<div class="box muted">Nothing was read from the plans yet.</div>';
  return '<div class="box" data-at-scope="1"><div class="row"><h3 style="flex:1;margin:0">📋 Scope from the plans</h3><button class="gc-at-btn" data-p="sccopy">Copy</button>' + (W._gcScopeSend && W._gcScopeSend.make ? '<button class="gc-at-btn pri" data-p="scmake">Save to Scopes</button>' : '') + '</div>'
    + x.trades.map(function(t){ return '<h3 style="margin:14px 0 4px">' + esc(t.name) + '</h3><table><tbody>' + t.lines.map(function(l){ return '<tr><td>' + esc(l.desc) + (l.ref ? ' <span class="muted">' + esc(l.ref) + '</span>' : '') + '</td><td style="text-align:right;white-space:nowrap">' + (l.show != null ? '<span class="need">' + esc(n(l.show)) + ' ' + esc(l.unit) + '<br>Not proven</span>' : l.qty == null ? '<span class="need">' + (l.measure ? 'Needs measuring' : 'Needs info') + '</span>' : '<b>' + esc(l.qty.toLocaleString('en-US')) + '</b> ' + esc(l.unit)) + '</td></tr>'; }).join('') + '</tbody></table>'; }).join('')
    + (x.ask.length ? '<h3 style="margin:14px 0 4px">To confirm</h3><ul class="fl">' + x.ask.map(function(q){ return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>' : '') + '</div>';
}
function saveErr(p, jobId){ var e = S.saveErr, b = e && e.of === jobId + '|' + S.tab && !p.querySelector('[data-saveerr]') && p.querySelector('[data-p="savequ"]:not([data-nq])'); if (b) (b.closest('.row') || b).insertAdjacentHTML('afterend', '<div class="need" data-saveerr role="alert" style="white-space:normal;margin-top:6px">' + esc(e.text) + '</div>'); }
function rpaint(){
  var p = D.getElementById('gc-at-panel'); if (!p) return; var jobId = p.getAttribute('data-job'), r = S.rec[jobId];
  var body = p.querySelector('.body'), tabs = p.querySelector('.tabs');
  if (!r || !r.trades || !Object.keys(r.trades).length) { tabs.innerHTML = ''; body.innerHTML = '<div class="box">' + (S.busy[jobId] ? '<b>Reading plans…</b><div class="gc-at-prog" data-at-prog="' + esc(jobId) + '"><i style="width:' + Math.round(((S.prog[jobId] || {}).f || 0) * 100) + '%"></i></div><div class="muted"><span>' + esc((S.prog[jobId] || {}).say || '') + '</span></div>' : 'No auto takeoff yet. <button class="gc-at-btn pri" data-p="pick">⬆ Choose a plan PDF</button>') + '</div>'; var pp = body.querySelector('[data-at-prog]'); if (pp) setProg(jobId, S.prog[jobId] || { f: 0 }); return; }
  var ks = Object.keys(r.trades); if (!S.tab || (S.tab.indexOf(':') < 0 && ks.indexOf(S.tab) < 0)) S.tab = ks[0];
  tabs.innerHTML = '<button data-tab=":scope" class="' + (S.tab === ':scope' ? 'on' : '') + '">📋 Scope</button>' + ks.map(function(k){ var t = r.trades[k]; return '<button data-tab="' + k + '" class="' + (S.tab === k ? 'on' : '') + '">' + esc(TR[k] || k) + (t.approvedForEstimate ? ' ✅' : '') + (t.blank ? '<span class="b">' + t.blank + '</span>' : '') + '</button>'; }).join('')
    + ((S.can || {}).prices === false ? '' : '<button data-tab=":np" class="' + (S.tab === ':np' ? 'on' : '') + '">🔎 Needs pricing <span class="b">' + arr(r.needsPricing).filter(function(x){ return x.status !== 'priced'; }).length + '</span></button>') + '<button data-tab=":gaps" class="' + (S.tab === ':gaps' ? 'on' : '') + '">🧩 Build plan</button>'
    + (r.pdfLayers ? '<button data-tab=":lay" class="' + (S.tab === ':lay' ? 'on' : '') + '">📑 PDF layers</button>' : '')
    + '<button data-tab=":est" class="' + (S.tab === ':est' ? 'on' : '') + '">🧊 3D estimate</button><button data-tab=":share" class="' + (S.tab === ':share' ? 'on' : '') + '">👁 Subs</button><button data-tab=":rules" class="' + (S.tab === ':rules' ? 'on' : '') + '">⚙ Rules</button><button data-tab=":acc" class="' + (S.tab === ':acc' ? 'on' : '') + '">🎯 Accuracy</button>';
  var flags = arr(r.flags).filter(function(f){ return f.kind !== 'unreadable' && f.kind !== 'gcAsk' && f.kind !== 'wallsNotSure'; }).map(function(f){ return '<li>⚑ ' + esc(f.text) + '</li>'; }).join('');
  /* + ESTFIX5: unreadable sheets in a banner (never a silent 0 trades) + the review count */
  var unr = arr(r.flags).filter(function(f){ return f.kind === 'unreadable'; }), rv = r.review || {};
  var banner = wallBox(r) + (unr.length ? '<div class="unr" role="alert">' + unr.map(function(f){ return esc(f.text); }).join('<br>') + '</div>' : '')
    + (r.facts && r.facts.gcAsk ? '<div class="row" style="margin-top:6px"><button class="gc-at-btn" data-p="gcprime">⚠ Are we the prime? Add GC items</button><span class="muted">No precon / mobilization / demob lines until the lead says GrayCo is the prime.</span></div>' : '')   /* + ESTFIX6 */
    + (function(){ var a = 0, b = 0; ks.forEach(function(k){ arr(r.trades[k].items).forEach(function(i){ if (!i || i.qty == null) return; if (i.method === 'manual') a++; else if (C.unproven(i)) b++; }); }); return a + b ? '<div class="row" style="margin-top:6px" data-cstop="1"><span class="tag ok">✅ ' + a + ' typed or ticked by a person</span><span class="tag dr">⚠ ' + b + ' to count or measure</span><span class="muted">Only what a person typed or ticked goes into estimates, orders and scopes.</span></div>' : ''; })();
  var head = '<div class="box"><div class="row"><span class="muted">Read ' + esc(s(r.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(r.source && r.source.sheets) + ' sheets · ' + esc(r.source && r.source.levels) + ' levels · ' + esc(arr(r.questions).length) + ' questions</span>'
    + (r.model3d && r.model3d.ref ? '<button class="gc-at-btn" data-p="3d">🧊 View 3D</button><button class="gc-at-btn" data-p="pb">✎ Open in PlanBuilder</button>' : '') + '<button class="gc-at-btn" data-p="rerun">⚡ Run again</button></div>'
    + '<div class="muted" style="margin-top:6px">🟡 read by the computer, wait for a person · ✎ entered by hand · <b style="color:#b0279f">blank</b> = not known → a question in PlanBuilder (never guessed)</div>' + banner + (flags ? '<ul class="fl" style="margin-top:6px">' + flags + '</ul>' : '') + '</div>';
  /* patch TICKKEEP: what somebody typed or ticked and has not saved yet stays when the page is painted again (a slow answer came in), as long as the number under it is still the same */
  var here = jobId + '|' + S.tab, kept = {}; if (body.getAttribute('data-of') === here) { body.querySelectorAll('[data-qty]').forEach(function(q){ if (q.value !== q.defaultValue) kept['q' + q.getAttribute('data-qty')] = [q.defaultValue, q.value]; }); body.querySelectorAll('[data-mat],[data-mprice]').forEach(function(q){ if (q.value !== q.defaultValue) kept['m' + (q.getAttribute('data-mat') || q.getAttribute('data-mprice'))] = [q.defaultValue, q.value]; }); body.querySelectorAll('[data-okq]').forEach(function(q){ var z = q.checked && q.closest('tr') && q.closest('tr').querySelector('[data-qty]'); if (z) kept['o' + q.getAttribute('data-okq')] = [z.defaultValue]; }); }
  var on = D.activeElement, at = on && body.contains(on) && on.getAttribute('data-qty'); body.setAttribute('data-of', here);
  body.innerHTML = head + (S.tab === ':scope' ? scopeHtml(jobId) : S.tab === ':np' ? npHtml(jobId) : S.tab === ':gaps' ? gapsHtml() : S.tab === ':lay' ? layersHtml(jobId) : S.tab === ':est' ? estimateHtml(jobId) : S.tab === ':share' ? shareHtml(jobId) : S.tab === ':rules' ? rulesHtml() : S.tab === ':acc' ? accHtml(jobId) : tradeHtml(jobId, S.tab));
  if (Object.keys(kept).length) body.querySelectorAll('[data-mat],[data-mprice]').forEach(function(q){ var z = kept['m' + (q.getAttribute('data-mat') || q.getAttribute('data-mprice'))]; if (z && z[0] === q.defaultValue) q.value = z[1]; });
  if (Object.keys(kept).length) body.querySelectorAll('[data-qty]').forEach(function(q){ var id = q.getAttribute('data-qty'), k = kept['q' + id], o = kept['o' + id] && q.closest('tr') && q.closest('tr').querySelector('[data-okq]'); if (k && k[0] === q.defaultValue) q.value = k[1]; if (o && kept['o' + id][0] === q.defaultValue) o.checked = true; });   /* a tick is for the number that stood there, never for a new one */
  saveErr(p, jobId);   /* a refused save stays said, also when the page is painted again */
  if (at) body.querySelectorAll('[data-qty]').forEach(function(q){ if (q.getAttribute('data-qty') === at) q.focus({ preventScroll: true }); });
}
function open(jobId, opts){
  opts = opts || {}; jobId = C.cleanId(jobId); if (!jobId) return null; css();
  var p = D.getElementById('gc-at-panel'); if (p) p.remove();
  p = D.createElement('div'); p.id = 'gc-at-panel'; p.setAttribute('data-gc-keep', '1'); p.setAttribute('data-job', jobId);
  var op = openProject(), title = opts.title || ('⚡ Auto takeoff — ' + s(op && C.cleanId(op.id) === jobId ? (op.name || op.title) : jobId));
  p.innerHTML = '<div class="sh" role="dialog" aria-label="Auto takeoff"><div class="top"><h2>' + esc(title) + '</h2><span class="tag int" style="font-size:11px;font-weight:700;border-radius:99px;padding:2px 8px">Internal — staff only</span><button class="gc-at-btn" data-p="close">✕ Close</button></div><div class="tabs"></div><div class="body"></div></div>';
  D.body.appendChild(p); if (opts.tab) S.tab = opts.tab;   /* patch AUTOP8 */
  p.addEventListener('click', function(e){ if (e.target === p) p.remove(); });
  p.querySelector('.sh').addEventListener('click', function(e){ onPanel(e, jobId, p); });
  load(jobId, true).then(function(){ rpaint(); });
  rpaint();
  return p;
}
function done(r, okMsg){ if (r && r.ok) { if (okMsg) toast(okMsg); } else toast((r && r.error) || 'That did not work.'); }
function onPanel(e, jobId, p){
  var b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; rpaint(); if (S.tab === ':est') fn({ action: 'estimate3d', jobId: jobId }).then(function(r){ (S.est = S.est || {})[jobId] = r.estimate; S.can = r.can || S.can; rpaint(); }); if (S.tab === ':rules') rulesLoad(); if (S.tab === ':gaps') fn({ action: 'gaps-list' }).then(function(x){ S.gaps = x.ok ? x : { list: [] }; S.can = x.can || S.can; rpaint(); }); return; }
  var a = b.dataset.p, r = S.rec[jobId]; if (!a) return;
  if (a === 'close') return p.remove();
  if (a === '3d') return open3d(jobId);
  if (a === 'pb') return W.open(C.viewUrl(jobId, 'edit'), '_blank', 'noopener');
  if (a === 'sccopy') { var tx = C.scopeOf(r || {}).text; return Promise.resolve(W.navigator.clipboard ? W.navigator.clipboard.writeText(tx) : Promise.reject()).then(function(){ toast('Scope copied'); }, function(){ toast('Could not copy — select the text instead.'); }); }   /* patch AUTOP8 */
  if (a === 'scmake') { b.disabled = true; var isJob = arr(crmData().projects).some(function(x){ return x && C.cleanId(x.id) === jobId; }), nm = leadName(jobId), ar = { title: 'Scope — ' + (nm || jobId), trade: 'All trades', text: C.scopeOf(r || {}).text, src: { kind: 'takeoff', id: jobId + '|' + s(r && r.at) } }; ar[isJob ? 'pid' : 'leadId'] = jobId; return Promise.resolve(W._gcScopeSend.make(ar)).then(function(d){ if (d) toast('📋 Saved in Scopes'); else b.disabled = false; }, function(e){ b.disabled = false; toast(s(e && e.message) || 'It was not saved.'); }); }
  if (a === 'pick') return pick(jobId, {});
  if (a === 'rerun') return runNewest(jobId, { source: 'by hand' });
  var after = function(x, msg){ done(x, msg); if (x && x.record) S.rec[jobId] = x.record; return load(jobId, true).then(rpaint).then(function(){ paint(true); }); };
  if (a === 'savequ') {
    var on = D.activeElement; if (on && on.blur && p.contains(on) && on.hasAttribute('data-qty')) on.blur();   /* the phone's keyboard closes; with the cursor left in a long list the phone stood still after the tap */
    var K = b.dataset.t, noList = false, qn = function(v){ v = s(v).replace(/[$, ]/g, ''); return v === '' ? null : +v; };
    /* patch MATONLY: only what THIS person changed (the box says something else than it was painted with) goes on top of the newest saved trade. When somebody else
       changed the same line in between, nothing is sent and it says so: never quietly over it. */
    var put = function(t){ var x = { n: 0, clash: [], emptied: [] }, nm = function(i, now, mine){ x.clash.push(s(i) + ' is now ' + (now == null || now === '' ? 'blank' : now) + ' (yours: ' + (mine == null || mine === '' ? 'blank' : mine) + ')'); };
      p.querySelectorAll('[data-qty]').forEach(function(inp){ if (inp.value === inp.defaultValue) return; var it = t.items.find(function(i){ return i.id === inp.getAttribute('data-qty'); }), q = qn(inp.value), was = qn(inp.defaultValue); if (q != null && !isFinite(q)) return; if (!it) { x.clash.push('a line you typed ' + q + ' in is not in the takeoff any more'); return; } if (q === it.qty) return;
        if (it.qty !== was) return nm(it.item, it.qty, q);
        x.n++; if (it.method !== 'manual') it.auto = { qty: it.qty, method: it.method, confidence: it.confidence }; it.qty = q; it.method = 'manual'; it.confidence = q == null ? null : 'manual'; });
      p.querySelectorAll('[data-okq]').forEach(function(c){ var it = c.checked && t.items.find(function(i){ return i.id === c.getAttribute('data-okq'); }); if (!it || it.method === 'manual' || it.qty == null) return;   /* patch WALLSTOP2: a person measured it and it is right: name and date are put on by the server */
        var z = c.closest('tr') && c.closest('tr').querySelector('[data-qty]'); if (z && qn(z.defaultValue) !== it.qty) return nm(it.item, it.qty, z.defaultValue);
        x.n++; it.auto = { qty: it.qty, method: it.method, confidence: it.confidence }; it.method = 'manual'; it.confidence = 'manual'; it.manual = { confirmed: true }; });
      if (b.dataset.nq) { var nl = t.items.find(function(i){ return i.id === b.dataset.id; }); if (nl && nl.gone) { delete nl.gone; nl.goneOk = 1; x.n++; } if (nl && nl.newer) { if (b.dataset.v != null && qn(b.dataset.v) !== nl.newer.qty) { nm(nl.item + ', new plans', nl.newer.qty, b.dataset.v); return x; } nl.auto = Object.assign({}, nl.auto, { qty: nl.newer.qty }); if (b.dataset.nq === 'new') { nl.qty = nl.newer.qty; nl.manual = { used: true }; } delete nl.newer; x.n++; } }   /* patch TICKKEEP: Keep mine / Use new */
      /* a material picked and a price typed go with the same Save; the server writes who and when */
      p.querySelectorAll('[data-mat]').forEach(function(q){ var tidy = function(v){ return s(v).replace(/\s+/g, ' ').trim(); }, v = tidy(q.value), was = tidy(q.defaultValue); if (v === was) return; var pk = arr(t.picks).find(function(y){ return y.id === q.getAttribute('data-mat'); }); if (!pk) { x.clash.push('the line you picked ' + (v || 'blank') + ' for is not in the takeoff any more'); return; } if (v === s(pk.material)) return; if (s(pk.material) !== was) return nm(pk.label || pk.part, pk.material, v);
        x.n++; pk.material = v; delete pk.sheet; if (v) { pk.by = S.me || 'you'; pk.status = 'picked'; } else { delete pk.by; pk.status = 'pick-material'; } });
      p.querySelectorAll('[data-mprice]').forEach(function(q){ if (q.value === q.defaultValue) return; var id = q.getAttribute('data-mprice'), m = arr(t.materials).find(function(y){ return y.item + '|' + y.unit === id; }), v = qn(q.value); if (!m || (v != null && !(v > 0)) || v === m.unitPrice) return; if (m.unitPrice !== qn(q.defaultValue)) return nm(m.item + ' price', m.unitPrice, v);
        x.n++; if (v == null) { m.unitPrice = null; delete m.typed; x.emptied.push(id); } else { m.unitPrice = v; m.typed = true; } });
      return x; };
    var stop = function(text){ S.saveErr = { of: jobId + '|' + K, text: text }; b.disabled = false; rpaint(); toast(text); }, sent = 0;
    var go = function(n){ var r1 = S.rec[jobId], t0 = r1 && r1.trades && r1.trades[K]; if (!t0) return stop('This trade is not in the takeoff any more. Look again.');
      var t = JSON.parse(JSON.stringify(t0)), x = put(t); if (x.clash.length) return stop('Not saved. Somebody changed this at the same time: ' + x.clash.join('; ') + '. Look again, then save.');
      if (!x.n && n > 1 && sent) return after({ ok: true }, '✎ Saved');   /* the first try did arrive, only its answer was lost */
      if (!x.n && !(arr(t.materials).length && !C.gate('list', t))) return toast('Nothing changed.');
      sent = x.n; b.disabled = true;   /* the material list follows the amounts at once (planbuilder's own rules) */
      return mods().then(function(M){ return M.at.repriceTrade(K, t, r1.rulesUsed || {}, (S.can || {}).prices ? pricesNow() : {}); }).catch(function(){ noList = true; return Object.assign({}, t, { madeFrom: '', approved: null }); }).then(function(t2){ return fn({ action: 'manual', jobId: jobId, trade: K, tradeRecord: t2, base: C.tradeVer(r1, K), emptied: x.emptied }); }).then(function(z){
        if (z && !z.ok && z.stale && n < 4) return load(jobId, true).then(function(){ return go(n + 1); });
        var er = p.querySelector('[data-saveerr]'); if (er) er.remove(); S.saveErr = z && z.ok ? null : { of: jobId + '|' + K, text: (z && z.error) || 'Not saved. Try again.' };   /* patch TICKKEEP: a save that was refused leaves what you typed on the screen and says why */
        if (!z || !z.ok) { b.disabled = false; saveErr(p, jobId); return done(z); }
        return after(z, noList ? 'Your amounts are saved. The material list could not be made: save this trade once more' : x.n ? '✎ Saved — ' + x.n + ' change' + (x.n > 1 ? 's' : '') + ' (approve the list again)' : 'The material list is made again'); }); };   /* patch COUNTSTOP: the old list never goes on with new amounts */
    return go(1);
  }
  if (a === 'pkuse' || a === 'pkall') { var PT = arr(r.trades[S.tab] && r.trades[S.tab].picks), pk0 = PT[+b.dataset.i], box = function(x){ return [].slice.call(p.querySelectorAll('[data-mat]')).find(function(q){ return q.getAttribute('data-mat') === x.id; }); }, q0 = pk0 && box(pk0); if (!q0) return;   /* patch MATONLY */
    if (a === 'pkuse') { q0.value = b.dataset.v; return; } if (!s(q0.value)) { q0.focus(); return toast('Pick the material in this line first.'); }
    PT.filter(function(x){ return x.part === pk0.part && !x.material; }).forEach(function(x){ var q = box(x); if (q && !s(q.value)) q.value = q0.value; }); return toast('Filled in. Tap Save my changes.'); }
  if (a === 'subreq') { try { if (W._gcEstFix6 && W._gcEstFix6.requestSubs) return W._gcEstFix6.requestSubs({ pid: jobId, trade: TR[b.dataset.t] || b.dataset.t }); if (W._gcBidPost && W._gcBidPost.open) return W._gcBidPost.open({ pid: jobId }); } catch (x) {} return toast('Open the job and use 📢 Put on bid portal.'); }   /* + ESTFIX6 */
  if (a === 'gcprime') { var op = openProject(), lid = op && (op.leadId || op.id); if (!(W._gcPrimeSub && W._gcPrimeSub.set) || !lid) return toast('Mark the lead 🏛 Prime on the lead first.'); return W._gcPrimeSub.set(lid, 'prime').then(function(ok){ if (ok) toast('🏛 Marked PRIME — ⚡ Run again to add the GC items'); }); }   /* + ESTFIX6 */   /* + ESTFIX5 */
  if (a === 'papprove') { var pb = { action: 'price-approve', jobId: jobId, trade: b.dataset.t }; if (b.dataset.i != null) pb.index = +b.dataset.i; return fn(pb).then(function(x){ return after(x, '✅ Price' + (x && x.approved > 1 ? 's' : '') + ' approved'); }); }
  if (a === 'approve' || a === 'unapprove') { var tr = r.trades[b.dataset.t]; return fn({ action: a, jobId: jobId, trade: b.dataset.t, sig: C.matSig(tr.materials) }).then(function(x){ return after(x, a === 'approve' ? '✅ Approved' : 'Approval taken back'); }); }
  if (a === 'share' || a === 'unshare') return fn({ action: a === 'share' ? 'share-suppliers' : 'unshare-suppliers', jobId: jobId, trade: b.dataset.t }).then(function(x){ return after(x, a === 'share' ? '📤 Suppliers can see the quantities (with the "do your own takeoff" notice)' : 'No longer shared'); });
  if (a === 'target') return fn({ action: 'target-approve', jobId: jobId, total: +b.dataset.total }).then(function(x){ return after(x, '🎯 Tentative target approved'); });
  if (a === 'untarget') return fn({ action: 'target-withdraw', jobId: jobId }).then(function(x){ return after(x, 'Target withdrawn'); });
  if (a === 's3') return fn({ action: 'share-subs3d', jobId: jobId, mode: b.dataset.m }).then(function(x){ return after(x, b.dataset.m === 'off' ? '3D hidden from subs' : '3D shown to ' + (b.dataset.m === 'all' ? 'every sub bidding' : 'the selected subs')); });
  if (a === 's3add') { var em = s((p.querySelector('[data-subem]') || {}).value); if (!/@/.test(em)) return toast('Type the sub\'s e-mail.'); var sh = C.subShareOf(r); return fn({ action: 'share-subs3d', jobId: jobId, mode: sh.mode === 'off' ? 'selected' : sh.mode, add: [{ email: em }] }).then(function(x){ return after(x, '3D shown to ' + em); }); }
  if (a === 's3rev') { var sh2 = C.subShareOf(r); return fn({ action: 'share-subs3d', jobId: jobId, mode: sh2.mode, revoke: [{ email: b.dataset.em, id: b.dataset.id }] }).then(function(x){ return after(x, 'Revoked (kept in the log)'); }); }
  if (a === 'npf') { S.npf = b.dataset.f; return rpaint(); }
  if (a === 'npreq') return npRequest(jobId, +b.dataset.i);
  if (a === 'npdraft') return npDraft(jobId, +b.dataset.i, +b.dataset.w);
  if (a === 'npsub') return npSub(jobId, +b.dataset.i);
  if (a === 'nppriced') { var ref = ''; try { var x0 = arr(r.needsPricing)[+b.dataset.i], hit = rates().filter(function(z){ var d = low(z.desc || z.name); return x0 && d && low(x0.item).indexOf(d.split(' ')[0]) > -1; })[0]; ref = hit ? 'Rate Book: ' + s(hit.desc || hit.name) : 'priced — add it to the Rate Book'; } catch (e) {} return fn({ action: 'np-status', jobId: jobId, index: +b.dataset.i, status: 'priced', rateRef: ref }).then(function(x){ return after(x, '✅ Marked priced'); }); }
  if (a === 'promote') return fn({ action: 'gaps-promote', key: b.dataset.k }).then(function(x){ done(x, '⬆ Promoted — it is a PlanBuilder type from the next run (price needed until the Rate Book has one)'); if (x.ok) { S.gaps = { list: x.list, types: arr(S.gaps && S.gaps.types).concat([x.type]) }; rpaint(); } });
  if (a === 'acc') return fn({ action: 'accuracy', jobId: jobId }).then(function(x){ (S.acc = S.acc || {})[jobId] = x; S.score = x.score || S.score; rpaint(); });
  if (a === 'rules') { var R = {}; p.querySelectorAll('[data-rule]').forEach(function(inp){ var k = inp.getAttribute('data-rule').split('.'), v = s(inp.value); if (v === '' || !isFinite(+v)) return; (R[k[0]] = R[k[0]] || {})[k[1]] = +v; }); return fn({ action: 'rules-save', rules: R }).then(function(x){ done(x, '⚙ Assembly rules saved — used on the next run'); if (x.ok) { S.rules = x.rules; rpaint(); } }); }
}
function rulesLoad(){ Promise.all([fn({ action: 'rules-get' }), mods()]).then(function(v){ S.rules = (v[0] && v[0].rules) || {}; S.can = Object.assign({}, S.can, v[0] && v[0].can); S.ruleDefaults = v[1].at.DEFAULT_RULES; S.ruleLabels = v[1].at.RULE_LABELS || {}; rpaint(); }).catch(function(){ toast('The rules could not be loaded.'); }); }

/* a run that a reload cut short */
function resumeNote(){ try { var x = JSON.parse(localStorage.getItem(RUNKEY) || 'null'); if (!x || Date.now() - x.at > 6 * 3600e3) return; localStorage.removeItem(RUNKEY); toast('⚡ The plan reading for ' + (x.name || 'a job') + ' was interrupted by a reload — it runs again from the job (⚡ Run again).'); fn({ action: 'status', jobId: x.jobId, state: 'failed', why: 'interrupted (page reloaded) — run again' }); } catch (e) {} }

/* ── the loop: repaint on navigation, read the queue now and then ── */
var timer = 0;
/* ── patch LEADPAGE (owner 12/23: "open up the leads … and have an entire 3d, material list and scope and preliminary estimate based off scope
   as a section for that lead fairly high up"; "make sure those … are known as auto takeoff and we have to review heavy"; "ready within 4 hours").
   One box on the lead page: what the computer read from the plans, marked as automatic until a person checked it. Staff only; money only for
   the roles the server gives prices to. tools/leadpage_block.js places it. ── */
var LTAB = {}, LAT = {};
var LCSS = '.gclp-at{background:#fffdf5;border-top:3px solid #f0b400!important}.gclp-at h4{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px!important;font-size:16px!important}.gclp-at .tg{font:700 12px Arial;border-radius:99px;padding:4px 10px}.gclp-at .tg.dr{background:#fff0c2;color:#6b4a00}.gclp-at .tg.ok{background:#dcf3e6;color:#14532d}.gclp-at .sub{font-size:13px;color:#555;margin:0 0 8px;line-height:1.4}'
 + '.gclp-3d{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:74px;border:0;border-radius:12px;background:linear-gradient(135deg,#23262b,#3d434b);color:#fff;font:700 16px Arial;cursor:pointer;margin:0 0 10px}.gclp-3d small{display:block;font:400 12px Arial;color:#d6dae0;margin-top:3px}.gclp-3d i{font-style:normal;font-size:28px}'
 + '.gclp-tabs{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;border:1px solid #cfc8ea;border-radius:10px;overflow:hidden;margin:0 0 8px}.gclp-tabs button{border:0;border-right:1px solid #e3dff3;background:#fff;color:#241968;font:700 14px Arial;min-height:44px;padding:4px;cursor:pointer}.gclp-tabs button:last-child{border-right:0}.gclp-tabs button.on{background:#ede9fe;box-shadow:inset 0 -3px 0 #5b21b6}'
 + '.gclp-body{border:1px solid #ebe8f5;border-radius:10px;background:#fff;max-height:250px;overflow:auto;-webkit-overflow-scrolling:touch;padding:2px 12px 10px}.gclp-body h5{margin:12px 0 2px;font:700 13px Arial;color:#241968;display:flex;justify-content:space-between;gap:8px}.gclp-l{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid #f3f1fa;font-size:13.5px;line-height:1.35}.gclp-l b{white-space:nowrap;text-align:right}.gclp-l small{display:block;color:#767676;font-size:11.5px}.gclp-l .nd{color:#a3269a;font-weight:700;white-space:nowrap}'
 + '.gclp-sum{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 0 4px;font-size:15px}.gclp-acts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}@media (max-width:480px){.gclp-acts{grid-template-columns:repeat(2,minmax(0,1fr))}}';
function when(t){ var d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function leadPlanFile(l){ var L = arr(l && l.files).concat(arr(l && l.docs)).filter(function(f){ return f && s(f.ref) && !f.deleted && !f.archived && (/\.pdf$/i.test(s(f.name)) || /pdf/i.test(s(f.type))) && (/^plans?$/i.test(s(f.kind)) || /plan|drawing|sheet|\bset\b/i.test(s(f.name))) && !/spec|manual|addend|invit|proposal|estimate|w-?9|\bcoi\b/i.test(s(f.name)); }); return L.sort(function(a, b){ return (+b.size || 0) - (+a.size || 0); })[0] || null; }
function leadHas(l){ return !!(leadPlanFile(l) || arr(l && l.plansLinks).length || planFilesOf(C.cleanId(l && l.id)).length); }
function qtyHtml(q, u, ms, show){ if (show != null) return '<span class="nd" title="' + esc(C.NOT_PROVEN) + '">' + esc(n(show)) + ' ' + esc(u) + '<small>Not proven</small></span>'; return q == null || q === '' ? '<span class="nd">' + (ms ? 'Needs measuring' : 'Needs info') + '</span>' : '<b>' + esc(n(q)) + ' ' + esc(u) + '</b>'; }
function leadHtml(l, bid){
  var id = C.cleanId(l && l.id), r = S.rec[id], st = statusOf(id), can = S.can || {}, has = leadHas(l), x = r && r.trades && Object.keys(r.trades).length ? r : null;
  if (!id || !staffish() || r === undefined && !S.busy[id] || r === false) return '';
  if (!x && !has && !bid && st.k === 'none') return '';
  var came = s(r && r.plansAt), by = came ? new Date(Date.parse(came) + 4 * 3600e3) : null, h = '', w = C.autoRunWanted(l, function(y){ return W._gcPrimeSub && W._gcPrimeSub.of ? W._gcPrimeSub.of(y) : y.bidRole; });
  if (st.k === 'reading' || st.k === 'queued') h = '<p class="sub"><b>⏳ The computer is reading the plans.</b> ' + (came ? 'Plans came ' + esc(when(came)) + '. ' : '') + (by && by > Date.now() ? 'Ready by ' + esc(when(by)) + ' or sooner.' : 'It shows here when it is ready.') + '</p>';
  else if (st.k === 'failed') h = '<p class="sub"><b>⚠ The plans could not be read.</b> ' + esc(s(r.status && r.status.why)) + ' Add the plan set as a PDF, or try again.</p>';
  if (!x) {
    if (!h) h = has ? '<p class="sub">Plans are on this lead. ' + (w.run ? 'The takeoff is made by itself within 4 hours.' : 'Priority 8–10 is made by itself. For this one, press the button.') + '</p>' : '<p class="sub">No plans yet. Add the plan set and the scope, material list, estimate and 3D model are made from it.</p>';
    return '<h4>⚡ Auto takeoff</h4>' + h + '<div class="gclp-acts">' + (st.k === 'reading' ? '' : has ? '<button type="button" class="b pri" data-lp="run">⚡ Make it now</button>' : '') + '<button type="button" class="b" data-lp="pick">⬆ Add plan PDF</button></div>';
  }
  var sc = C.scopeOf(x), money$ = !!can.prices, pe = money$ ? C.prelimEstimate(x) : null, tab = LTAB[id] || 'scope'; if (tab === 'est' && !pe) tab = 'scope';
  var rv = x.reviewed && s(x.reviewed.run) === s(x.at) ? x.reviewed : null, chk = 0, mats = [], ask = sc.ask.length, safe = C.provenOnly(x), ws = C.wallsState(x);
  Object.keys(x.trades).forEach(function(k){ arr(x.trades[k].items).forEach(function(i){ if (i && !i.info && i.method !== 'manual' && (C.unproven(i) || i.mark !== '✅')) chk++; }); var m = arr(safe.trades[k] && safe.trades[k].materials).filter(function(y){ return y && s(y.item); }); if (m.length) mats.push({ name: C.TRADE_NAME[k] || k, l: m }); });
  var body = tab === 'scope' ? sc.trades.map(function(t){ return '<h5>' + esc(t.name) + '</h5>' + t.lines.map(function(y){ return '<div class="gclp-l"><span>' + esc(y.desc) + (y.ref ? '<small>' + esc(y.ref) + '</small>' : '') + '</span>' + qtyHtml(y.qty, y.unit, y.measure, y.show) + '</div>'; }).join(''); }).join('') + (ask ? '<h5>To confirm</h5>' + sc.ask.map(function(q){ return '<div class="gclp-l"><span>❓ ' + esc(q) + '</span></div>'; }).join('') : '')
    : tab === 'mat' ? mats.map(function(t){ return '<h5>' + esc(t.name) + '</h5>' + t.l.map(function(m){ return '<div class="gclp-l"><span>' + esc(m.item) + '</span>' + qtyHtml(m.qty, m.unit, m.measure) + '</div>'; }).join(''); }).join('')
    : '<div class="gclp-sum"><span>Priced so far <b>' + (pe.total == null ? '—' : money(pe.total)) + '</b></span><span>' + (pe.priceNeeded ? '<span class="nd" style="color:#a3269a;font-weight:700">' + pe.priceNeeded + ' line' + (pe.priceNeeded === 1 ? '' : 's') + ' need a price</span>' : pe.held ? '' : '✅ every material has a price') + '</span></div>' + (pe.held ? '<p class="sub" data-held="' + pe.held + '" style="color:#7a4300"><b>' + pe.held + ' amount' + (pe.held === 1 ? ' waits' : 's wait') + ' for a person:</b> count or measure first, then the materials and prices come.</p>' : '')
      + '<p class="sub">Materials only, at our own Rate Book and Products prices. Labor comes from a sub.</p>'
      + pe.trades.map(function(t){ return '<h5><span>' + esc(t.name) + '</span><span>' + (t.total ? money(t.total) : '') + '</span></h5>' + t.lines.map(function(y){ return '<div class="gclp-l"><span>' + esc(y.item) + '<small>' + (y.qty == null ? '' : esc(n(y.qty)) + ' ' + esc(y.unit)) + (y.unitPrice != null ? ' × ' + money(y.unitPrice) + ' · ' + esc(y.from) : '') + '</small></span>' + (y.amount == null ? '<span class="nd">' + (y.measure ? 'Needs measuring' : 'Price needed') + '</span>' : '<b>' + money(y.amount) + '</b>') + '</div>'; }).join('') + '<div class="gclp-l"><span>Labor</span><span class="nd">Sub needed</span></div>'; }).join('');
  function tb(k, t){ return '<button type="button" role="tab" data-lp="tab" data-k="' + k + '" class="' + (tab === k ? 'on' : '') + '" aria-selected="' + (tab === k) + '">' + t + '</button>'; }
  return '<h4>⚡ Auto takeoff ' + (rv ? '<span class="tg ok">✅ Checked by ' + esc(s(rv.name) || 'staff') + ' · ' + esc(when(rv.at)) + '</span>' : '<span class="tg dr">⚠ Automatic: check every line before you use it</span>') + '</h4>'
    + h + '<p class="sub">Read from the plans ' + esc(when(x.at)) + '. ' + (chk ? '<b>' + chk + '</b> line' + (chk === 1 ? '' : 's') + ' to check' : 'Every line has a source') + (ask ? ' · <b>' + ask + '</b> question' + (ask === 1 ? '' : 's') : '') + '.</p>'
    + ((ws === 'unsure' || ws === 'old') && !C.wallsTyped(x) ? '<p class="sub" data-walls="' + ws + '" style="color:#a3269a"><b>⚠ ' + (ws === 'old' ? 'Walls: ' + esc(C.WALLS_OLD) + '</b>' : 'Walls not sure on ' + esc(arr(x.wallsRead.levels).filter(function(L){ return L && L.sure === false; }).map(function(L){ return s(L.sheet || L.level); }).join(', ')) + '.</b> Everything measured from these walls (drywall, paint, framing, siding, floors, ceilings, roof) needs measuring.') + '</p>' : '')   /* patch WALLSTOP */
    + (x.model3d && x.model3d.ref ? '<button type="button" class="gclp-3d" data-lp="3d"><i>🧊</i><span>Open the 3D model<small>Turn it, walk through it, hide or show trades</small></span></button>' : '')
    + '<div class="gclp-tabs" role="tablist">' + tb('scope', '📋 Scope') + tb('mat', '🧱 Materials') + (pe ? tb('est', '💲 Estimate') : '') + '</div><div class="gclp-body">' + (body || '<p class="sub">Nothing was read for this yet.</p>') + '</div>'
    + '<div class="gclp-acts">' + (rv ? '' : '<button type="button" class="b pri" data-lp="ok">✅ I checked it</button>') + '<button type="button" class="b" data-d="takeoff">✏️ Open and fix</button><button type="button" class="b" data-lp="run">⚡ Run again</button></div>';
}
function leadRun(l){
  var f = leadPlanFile(l), o = { source: 'by hand', jobName: s(l.name || l.title) };
  if (f && W._gcFileUrl) return Promise.resolve(W._gcFileUrl(f.ref)).then(function(u){ return run(l.id, { url: u, id: s(f.ref).slice(0, 80), name: f.name }, o); }).catch(function(){ toast('The plan file could not be opened. Add the PDF again.'); });
  return runNewest(C.cleanId(l.id), o);
}
/* draws the box (el = the section on the open lead) — asked again by the lead page block and by tick() */
function leadPaint(el, l, bid){
  if (!el || !l) return; var id = C.cleanId(l.id);
  if (!D.getElementById('gclp-atcss')) { var c = D.createElement('style'); c.id = 'gclp-atcss'; c.textContent = LCSS; D.head.appendChild(c); }
  var st = statusOf(id), old = Date.now() - (LAT[id] || 0) > (st.k === 'reading' || st.k === 'queued' ? 60000 : 600000);
  if (staffish() && token() && id && old && !S.busy['l' + id] && !S.busy[id]) { LAT[id] = Date.now(); S.busy['l' + id] = 1; load(id, true).then(function(){ if (S.rec[id] === undefined) S.rec[id] = null; }, function(){}).then(function(){ S.busy['l' + id] = 0; leadPaint(el, l, bid); if (S.rec[id] !== false && leadHas(l)) wantCheck(id, l); }); }
  var h = leadHtml(l, bid); if (el.__h === h) return; var b0 = el.querySelector('.gclp-body'), y = b0 ? b0.scrollTop : 0, k0 = el.__k; el.__h = h; el.__k = id + (LTAB[id] || ''); el.innerHTML = h; el.style.display = h ? '' : 'none';
  if (k0 === el.__k) { b0 = el.querySelector('.gclp-body'); if (b0) b0.scrollTop = y; }
  el.onclick = function(ev){
    var b = ev.target.closest('[data-lp]'); if (!b) return; var a = b.getAttribute('data-lp');
    if (a === 'tab') { LTAB[id] = b.getAttribute('data-k'); leadPaint(el, l, bid); }
    if (a === '3d') open3d(id);
    if (a === 'run') { leadRun(l); leadPaint(el, l, bid); }
    if (a === 'pick') pick(id, { source: 'by hand', jobName: s(l.name || l.title) });
    if (a === 'ok') { b.disabled = true; fn({ action: 'review', jobId: id }).then(function(r){ if (r && r.ok) { S.rec[id].reviewed = r.reviewed; toast('✅ Marked as checked'); } else { b.disabled = false; toast((r && r.error) || 'That did not save. Try again.'); } leadPaint(el, l, bid); }); }
  };
}
function leadTick(){ var el = D.querySelector('#gcl-drawer .gclp-at'); if (el && el.__lead) leadPaint(el, el.__lead, el.__bid); }
function tick(){ paint(); leadTick(); queueTick(); }
function start(){ resumeNote(); W.setInterval(tick, 1500); NST(tick, 600); }
if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();

W._gcAutoTakeoff = { paint: paint, open: open, run: run, runNewest: runNewest, lead: leadPaint, open3d: open3d, view3d: open3d, testUpload: testUpload, load: load, state: S, _test: { cardHtml: cardHtml, statusOf: statusOf, pricesNow: pricesNow } };
W._gcOpen3D = open3d;
})(window, document);
