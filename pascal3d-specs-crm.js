/* patch P3DSPECS (CRM page): "🎨 Finishes → estimate" on a lead's / job's 📐 PlanBuilder, next to "⚡ Electrical → estimate".
   The 3D model's 🎨 Specs drawer saves a "Send to estimate" payload with the job's scene: wall area per finish (less openings),
   floor / ceiling area, base length, door and window counts — quantities and units only (the 3D page has no prices). This button
   reads it from the server (netlify/functions/pascal3d.js, op "specHandoff": the same staff rule as the 3D model) and puts it into
   the job's estimate as finish lines:
     · the estimate: the job's open (not submitted / won / signed) PlanBuilder estimate, else its newest open estimate, else a
       new draft "Finishes from 3D model" on the job;
     · each line: qty + unit from the model, cat = its trade (Paint, Flooring, Acoustic ceilings…); its PRICE comes from the
       estimate's own Rate Book (the row with the same name and unit), else 0 with "price needed" — never a made-up price. A price
       a person already typed on a line keeps (the line is matched by its key);
     · a line that left the model moves to the estimate's p3dsArchived list (archived, never purged).
   No alert / confirm / prompt: a short note shows next to the button. window._gcP3DS: btn(pid), pull(pid), lastNote() */
(function(){
  'use strict';
  var W = window, D = document;
  if (W._gcP3DS) return;
  var LOCKED = /submitted|won|lost|sent|signed|accepted|approved|awarded/i;
  function s(v){ return v == null ? '' : String(v).trim(); }
  function low(v){ return s(v).toLowerCase(); }
  function arr(v){ return Array.isArray(v) ? v.filter(function(x){ return x && typeof x === 'object'; }) : []; }
  function esc(v){ return s(v).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(v){ return low(v).replace(/[^a-z0-9"'./-]+/g, ' ').trim(); }
  function stamp(e){ var a = s(e && (e.updatedAt || e.updated || e.savedAt)), b = s(e && e.createdAt); return a > b ? a : b; }
  function token(){ try { var j = JSON.parse(localStorage.getItem('gc_auth_v1') || 'null'); return j && j.access_token ? j.access_token : ''; } catch (e) { return ''; } }
  function allowed(){ try { return !!(W._gcP3D && W._gcP3D.allowed && W._gcP3D.allowed()); } catch (e) { return false; } }
  var last = '';
  function note(pid, msg, kind){
    last = msg;
    var el = D.querySelector('[data-p3ds-note="' + (W.CSS && CSS.escape ? CSS.escape(pid) : pid) + '"]');
    if (el) { el.textContent = msg; el.setAttribute('data-kind', kind || 'ok'); el.style.display = 'inline'; }
    try { if (typeof W._gcToast === 'function') W._gcToast(msg); } catch (e) {}
  }

  function server(pid){
    var t = token(); if (!t) return Promise.resolve({ ok: false, error: 'Sign in to the CRM again.' });
    return fetch('/.netlify/functions/pascal3d', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify({ op: 'specHandoff', id: pid }) })
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j.status = r.status; if (!r.ok) j.ok = false; return j; }); }, function(){ return { ok: false, error: 'No connection — try again.' }; });
  }
  function jobOf(pid){ var c = W._crm || {}; return arr(c.projects).concat(arr(c.leads)).filter(function(x){ return s(x.id) === s(pid); })[0] || null; }
  function estimatesOf(pid){
    var L = arr(W._gcEstimatesState); if (!L.length) L = arr(W._crm && W._crm.estimates);
    return L.filter(function(e){ return !e.deleted && !e._deleted && (s(e.pid) === s(pid) || s(e.jobId) === s(pid) || s(e.leadId) === s(pid)); });
  }
  function pick(pid){
    var open = estimatesOf(pid).filter(function(e){ return !LOCKED.test(s(e.status)); });
    open.sort(function(a, b){ var pa = s(a.source) === 'planbuilder' || /^est_pb_/.test(s(a.id)) ? 1 : 0, pb = s(b.source) === 'planbuilder' || /^est_pb_/.test(s(b.id)) ? 1 : 0; return pb - pa || stamp(b).localeCompare(stamp(a)); });
    return open[0] || null;
  }
  function rateBook(){
    var PB = W._gcPBEST;
    if (PB && typeof PB.priceData === 'function') return Promise.resolve(PB.priceData()).then(function(d){ return arr(d && d.rateBook); }, function(){ return []; });
    try { return Promise.resolve(arr(JSON.parse(localStorage.getItem('__est__gc_rates_v3') || localStorage.getItem('gc_rates_v3') || '[]'))); } catch (e) { return Promise.resolve([]); }
  }
  function unitOf(u){ return low(u) === 'lf' ? 'LF' : s(u).toUpperCase() || 'EA'; }
  /** pure: the estimate's lines after taking in the handoff (tests use it) */
  function merge(est, h, book, at){
    var lines = arr(est.lines).slice(), archived = arr(est.p3dsArchived).slice(), keys = {};
    var res = { added: 0, updated: 0, archived: 0, priced: 0, needPrice: 0 };
    arr(h && h.lines).forEach(function(x){
      var key = s(x.key) || ('s:' + norm(x.desc)); keys[key] = 1;
      var unit = unitOf(x.unit), have = lines.filter(function(l){ return l.p3ds && l.p3ds.key === key; })[0];
      var rb = book.filter(function(r){ return norm(r.desc) === norm(x.desc) && (!s(r.unit) || norm(r.unit) === norm(unit) || norm(r.unit) === norm('per ' + unit)); })[0];
      if (have) { have.qty = +x.qty || 0; have.unit = 'per ' + unit; have.p3ds = { key: key, at: at, group: s(x.group) }; res.updated++; if (+have.cost > 0) res.priced++; else res.needPrice++; return; }
      var cost = rb ? +rb.cost || 0 : 0;
      lines.push({ desc: s(x.desc), cost: cost, qty: +x.qty || 0, cat: s(x.trade) || 'Finishes', type: 'material', mult: 'type', unit: 'per ' + unit, supplier: rb ? s(rb.supplier) || 'Rate Book' : '',
        notes: cost > 0 ? '' : 'price needed', p3ds: { key: key, at: at, group: s(x.group) } });
      res.added++; if (cost > 0) res.priced++; else res.needPrice++;
    });
    lines = lines.filter(function(l){ if (l.p3ds && !keys[l.p3ds.key]) { archived.push(Object.assign({}, l, { archivedAt: at, why: 'no longer in the 3D model' })); res.archived++; return false; } return true; });
    est.lines = lines; est.p3dsArchived = archived; est.p3dsAt = at; est.p3dsFrom = s(h && h.at);
    return res;
  }
  function pull(pid){
    pid = s(pid); if (!pid) return Promise.resolve({ ok: false });
    note(pid, 'Reading the 3D model…', 'mut');
    return server(pid).then(function(r){
      if (!r || !r.ok) { note(pid, (r && r.error) || 'The 3D model could not be read.', 'bad'); return { ok: false, error: r && r.error }; }
      var h = r.handoff;
      if (!h || !arr(h.lines).length) { note(pid, 'Nothing sent yet: in 🧊 3D model → 🎨 Specs → Qty, press "📤 Send to estimate" first.', 'bad'); return { ok: false, empty: true }; }
      var PB = W._gcPBEST, target = pick(pid), at = new Date().toISOString();
      var get = target && PB && PB._newestEst ? Promise.resolve(PB._newestEst(target.id)).then(function(x){ return x || target; }, function(){ return target; }) : Promise.resolve(target);
      return Promise.all([get, rateBook()]).then(function(v){
        var est = v[0], book = v[1], job = jobOf(pid), fresh = !est;
        if (fresh) {
          est = { id: 'est_p3ds_' + pid, _isDraft: false, name: 'Finishes from 3D model', status: 'Draft', date: at.slice(0, 10), createdAt: at, firstSavedAt: at, lines: [], versions: [], versionNo: 1,
            notes: 'Made from the job\'s 3D model (🎨 finish quantities). Prices come from the Rate Book; "price needed" where it has none.', address: s(job && job.address), po: s(job && (job.po || job.autoPO)), num: s(job && (job.po || job.autoPO)),
            scope: { text: '', inc: '', exc: '', notes: '' }, source: '3d-model', jobMult: 'mat', ovrMult: 1.5, useOvr: false };
          var isLead = arr(W._crm && W._crm.leads).some(function(x){ return s(x.id) === pid; }) && !arr(W._crm && W._crm.projects).some(function(x){ return s(x.id) === pid; });
          if (isLead) est.leadId = pid; else { est.pid = pid; est.jobId = pid; }
        } else est = JSON.parse(JSON.stringify(est));
        if (LOCKED.test(s(est.status))) { note(pid, 'The job\'s estimate is ' + s(est.status) + ' — not changed.', 'bad'); return { ok: false, locked: true }; }
        var res = merge(est, h, book, at);
        est.updatedAt = at; est.savedAt = at;
        var write = PB && PB._writeEst ? Promise.resolve(PB._writeEst(est)) : Promise.resolve();
        return write.then(function(){
          note(pid, '🎨 ' + (res.added + res.updated) + ' finish lines in "' + s(est.name) + '"' + (res.needPrice ? ' — ' + res.needPrice + ' need a price' : '') + (res.archived ? '; ' + res.archived + ' archived' : '') + '.', 'ok');
          return { ok: true, estimateId: est.id, fresh: fresh, res: res };
        });
      });
    });
  }
  W._gcP3DS = {
    pull: pull, merge: merge, pick: pick, lastNote: function(){ return last; },
    btn: function(pid){ pid = s(pid); if (!pid || !allowed()) return ''; return '<button type="button" class="mws-btn" data-p3ds-pull="' + esc(pid) + '" title="Put the 3D model\'s finish quantities into this job\'s estimate (prices from the Rate Book)">🎨 Finishes → estimate</button><span class="mws-sub" data-p3ds-note="' + esc(pid) + '" style="display:none"></span>'; }
  };
  D.addEventListener('click', function(ev){
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-p3ds-pull]') : null; if (!b) return;
    ev.preventDefault(); if (b.disabled) return; b.disabled = true;
    pull(b.getAttribute('data-p3ds-pull')).then(function(){ b.disabled = false; }, function(){ b.disabled = false; });
  });
})();
