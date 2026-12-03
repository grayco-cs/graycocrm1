/* ═══ patch EDITMIX (__GC_PATCH_EDITMIX__) ═══ the ✏️ Edit Project form always edits the job in the header, by id.
   Owner 12/3: the job page header was one job (Head Start · PO O875) and the Edit Project form under it showed another one
   (the AutoMax "Commercial bid inquiry", PO Y768, bidding, Construction, PM Unassigned).
   Why: the form's open flag and its values belong to the Projects screen, not to the job — "Delete Project" (inside the form),
   "← All Projects" and every other way to another job kept the form open with the old job's values, under the new job's header.
   Save then wrote {...headerJob, ...oldForm} — the old job's values AND its id — over the header's job.
   Now:
     · the form remembers which job (id) and what the job looked like when it was opened;
     · another job on screen and nothing typed → the form re-binds to the job in the header; something typed → a small note
       ("This form holds another job's details"), the typed values stay on screen and Save is off for this job;
     · the job changed underneath (sync / another computer) → a small note with ↻ Reload the form; Save writes only the fields
       a person changed in the form, on top of the job as it is now (never the old copy of the rest), and never another id;
     · the job deleted / gone → a note, Save is off;
     · "Delete Project" closes the form.
   Console: window._gcEditMix.state() */
(function(){
'use strict';
var W = window;
if (W._gcEditMix) return;
function s(v){ return v == null ? '' : String(v); }
function js(v){ try { return JSON.stringify(v === undefined ? null : v); } catch (e) { return String(v); } }
var S = { base: null, refused: [], rebinds: 0, pend: '' };
function tomb(id){ try { return !!(W._gcIsTombstoned && W._gcIsTombstoned('projects', id)); } catch (e) { return false; } }
function inList(id){ try { var L = W._crm && W._crm.projects; if (!Array.isArray(L) || !L.length) return true; return L.some(function(p){ return p && p.id === id; }); } catch (e) { return true; } }
function stampOf(p){ return s(p && (p.updatedAt || p.savedAt || '')); }
/* the fields a person changed in the form (compared with the job when the form was opened) */
function delta(z){
  var b = S.base; if (!b || !z || b.id !== s(z.id)) return null;
  var out = {}; Object.keys(z).forEach(function(k){ if (k === 'id') return; if (js(z[k]) !== js(b.snap[k])) out[k] = z[k]; });
  return out;
}
function touched(z){ var d = delta(z); return d === null ? true : Object.keys(d).length > 0; }
function open(j){ if (!j) return; S.base = { id: s(j.id), snap: Object.assign({}, j), at: Date.now() }; S.pend = ''; }
function toast(m){ try { if (typeof W._gcToast === 'function') return W._gcToast(m); } catch (e) {} try { console.warn('[GC EDITMIX] ' + m); } catch (e) {} }
/* why the form may not be saved onto job j now ('' = fine) */
function why(j, z){
  if (!j || !z) return 'no job';
  if (s(z.id) && s(z.id) !== s(j.id)) return 'other';
  if (tomb(s(j.id))) return 'gone';
  return '';
}
/* Save: the values to write onto job j, or null (refused — the typed values stay in the form) */
function save(j, z){
  var w = why(j, z);
  if (w) {
    S.refused.push({ at: new Date().toISOString(), header: s(j && j.id), form: s(z && z.id), why: w }); S.refused = S.refused.slice(-20);
    toast(w === 'other' ? '⚠ Not saved — this form holds another job’s details (' + s(z.name || z.id).slice(0, 60) + '), not ' + s(j.name || j.id).slice(0, 60) + '. Your typing is still in the form.'
      : '⚠ Not saved — this job is no longer in the list (deleted). Your typing is still in the form.');
    return null;
  }
  var d = delta(z);
  var out;
  if (d === null) out = Object.assign({}, j, z);   /* no snapshot (opened before this build): the form's values, the header's job */
  else out = Object.assign({}, j, d);              /* only what was changed in the form, on the job as it is now */
  out.id = j.id;
  S.base = null;
  return out;
}
/* the note above the form (React element or null); re-binds an untouched form to the header's job */
function note(e, j, z, De, ke){
  try {
    if (!j || !z) return null;
    var w = why(j, z), st = { margin: '0 0 8px', padding: '8px 10px', borderRadius: 8, fontSize: 12, lineHeight: 1.4, background: '#fff7ed', border: '1px solid #fdba74', color: '#7c2d12', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' };
    var btn = { fontSize: 11, padding: '3px 9px', borderRadius: 6, border: '1px solid #fb923c', background: '#fff', color: '#7c2d12', cursor: 'pointer', fontWeight: 700 };
    var rebind = function(){ open(j); De(Object.assign({}, j)); };
    if (w === 'other') {
      if (!touched(z)) {
        var key = s(j.id) + '|' + s(z.id);
        if (S.pend !== key) { S.pend = key; S.rebinds++; setTimeout(function(){ if (S.pend === key) rebind(); }, 0); }
        return null;
      }
      return e.jsxs('div', { 'data-gc-editmix': 'other', style: st, children: [
        e.jsx('span', { children: '⚠ This form holds another job’s details (' + s(z.name || z.id).slice(0, 70) + (z.autoPO ? ' · PO ' + s(z.autoPO) : '') + ') — not ' + s(j.name || j.id).slice(0, 70) + '. Save is off for this job; your typing is kept.' }),
        e.jsx('button', { type: 'button', style: btn, onClick: rebind, children: '↻ Load this job into the form' }),
        e.jsx('button', { type: 'button', style: btn, onClick: function(){ S.base = null; ke(!1); }, children: 'Close' })] });
    }
    if (w === 'gone') return e.jsxs('div', { 'data-gc-editmix': 'gone', style: st, children: [e.jsx('span', { children: '⚠ This job was deleted — Save is off.' }), e.jsx('button', { type: 'button', style: btn, onClick: function(){ S.base = null; ke(!1); }, children: 'Close' })] });
    var b = S.base;
    if (b && b.id === s(j.id) && stampOf(j) !== stampOf(b.snap)) {
      return e.jsxs('div', { 'data-gc-editmix': 'changed', style: st, children: [
        e.jsx('span', { children: 'ℹ This job changed since you opened the form (another computer or a sync). Save keeps those changes and writes only what you changed here.' }),
        e.jsx('button', { type: 'button', style: btn, onClick: function(){ var d = delta(z) || {}; open(j); De(Object.assign({}, j, d)); }, children: '↻ Reload the form' })] });
    }
    if (!inList(s(j.id))) return e.jsx('div', { 'data-gc-editmix': 'missing', style: st, children: 'ℹ This job is not in the job list right now (still loading, or removed on another computer).' });
    return null;
  } catch (x) { return null; }
}
W._gcEditMix = { open: open, save: save, note: note, why: why, delta: delta, touched: touched, state: function(){ return { base: S.base && { id: S.base.id, at: S.base.at }, refused: S.refused.slice(), rebinds: S.rebinds }; } };
try { console.log('[GC] ✏️ Edit Project is bound to the job in the header (patch EDITMIX) — _gcEditMix'); } catch (e) {}
})();
