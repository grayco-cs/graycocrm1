// patch P3DLAYERS: the 🗂 Plan layers drawer — upload a plan set (PDF: every page a sheet) or a picture, put any sheet on any level
// (many can stack on one level), show / hide, opacity, lock, rename, reorder, archive (never purge), a discipline tag with a filter,
// align one sheet to another by two matching points on each, and set a sheet's scale from two points + a typed real length that a
// person confirms (never guessed). No alert / confirm / prompt.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useScene } from '@pascal-app/core';
import { layers, uploadPlan, patchSheet, move, archive, restore, toLevel, place, pictureUrl, guideOf } from './layersStore.js';
import * as L from './layers.mjs';
import { addLevelAbove } from '../apply.js';
import { parseFtIn, fmtFtIn } from './units.mjs';

export function useLevels() {
  const nodes = useScene((s) => s.nodes);
  return useMemo(() => Object.values(nodes || {}).filter((n) => n && n.type === 'level').sort((a, b) => (+a.level || 0) - (+b.level || 0)), [nodes]);
}
const lvName = (l, i) => (l && (l.name || ('Level ' + ((+l.level || i || 0) + 1)))) || 'Level';

export function LayersDrawer({ jobId }) {
  const model = layers.use(), ui = layers.useUi(), levels = useLevels();
  useTestHooks(jobId);
  const [lv, setLv] = useState('');
  useEffect(() => { if (!lv && levels[0]) setLv(levels[0].id); }, [levels.length]);
  if (!ui.open) return null;
  const list = L.filterByDisc(model, ui.disc).slice().reverse();   /* top of the stack first */
  const gone = model.sheets.filter((s) => s.archived);
  const onFile = async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    try { await uploadPlan(f, jobId, lv || (levels[0] && levels[0].id)); }
    catch (e) { layers.setUi({ busy: '', msg: String((e && e.message) || e) }); }
  };
  return (
    <aside className="p3e-drawer p3l-drawer" data-p3l-drawer aria-label="Plan layers">
      <div className="p3e-head">
        <b>🗂 Plan layers</b>
        <span className="p3d-sp" />
        <button type="button" className="p3d-btn" onClick={() => layers.setUi({ open: false, align: null, scale: null })} data-p3l-close>Close</button>
      </div>
      {ui.msg ? <div className="p3e-msg" role="status" data-p3l-msg>{ui.msg}</div> : null}
      <div className="p3e-body">
        <div className="p3l-up">
          <label className="p3e-f">Put new sheets on<select className="p3e-in" value={lv} onChange={(e) => setLv(e.target.value)} data-p3l-uplevel>{levels.map((l, i) => <option key={l.id} value={l.id}>{lvName(l, i)}</option>)}</select></label>
          <label className="p3d-btn pri p3l-file">📄 Upload plans (PDF or picture)<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp,.pdf" onChange={onFile} disabled={!!ui.busy} data-p3l-file hidden /></label>
        </div>
        {ui.busy ? <p className="p3e-mut" data-p3l-busy>{ui.busy}</p> : null}
        <div className="p3l-filter">
          <label className="p3e-f">Show<select className="p3e-in" value={ui.disc} onChange={(e) => layers.setUi({ disc: e.target.value })} data-p3l-filter><option value="All">All disciplines</option>{L.DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
          <span className="p3e-mut">{list.length} sheet{list.length === 1 ? '' : 's'}{ui.disc !== 'All' ? ' · ' + ui.disc : ''} · top of the stack first</span>
        </div>
        {ui.scale ? <ScaleTool st={ui.scale} model={model} /> : null}
        {ui.align ? <AlignTool st={ui.align} model={model} /> : null}
        {!list.length ? <p className="p3e-mut" data-p3l-empty>No sheets yet. Upload a plan set: every PDF page becomes a sheet you can put on any level.</p> : null}
        <ol className="p3l-list">
          {list.map((s) => <SheetRow key={s.id} s={s} levels={levels} n={model.sheets.filter((x) => !x.archived).length} />)}
        </ol>
        {gone.length ? <details className="p3l-arch" open={ui.showArchived} onToggle={(e) => layers.setUi({ showArchived: e.currentTarget.open })}><summary data-p3l-archsum>Archived ({gone.length}) — kept, never deleted</summary>
          {gone.map((s) => <div key={s.id} className="p3l-row arch" data-p3l-archived={s.id}><span>{s.name}</span><span className="p3d-sp" /><button type="button" className="p3d-btn" onClick={() => restore(s.id)} data-p3l-restore={s.id}>Restore</button></div>)}
        </details> : null}
      </div>
    </aside>
  );
}

function SheetRow({ s, levels, n }) {
  const [name, setName] = useState(s.name);
  useEffect(() => { setName(s.name); }, [s.name]);
  const g = guideOf(s);
  const scaled = !!(s.scaleSet && s.scaleSet.realM);
  return (
    <li className={'p3l-row' + (s.locked ? ' locked' : '')} data-p3l-sheet={s.id}>
      <div className="p3l-line">
        <input type="checkbox" checked={s.visible !== false} onChange={(e) => patchSheet(s.id, { visible: e.target.checked })} title="Show / hide" data-p3l-vis={s.id} />
        <input className="p3e-in p3l-name" value={name} disabled={s.locked} onChange={(e) => setName(e.target.value)} onBlur={() => { if (name.trim() && name !== s.name) patchSheet(s.id, { name: name.trim() }); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} data-p3l-name={s.id} aria-label="Sheet name" />
        <button type="button" className={'p3d-btn' + (s.locked ? ' on' : '')} onClick={() => patchSheet(s.id, { locked: !s.locked })} title={s.locked ? 'Unlock' : 'Lock'} data-p3l-lock={s.id}>{s.locked ? '🔒' : '🔓'}</button>
      </div>
      {(s.no || s.title) ? <div className="p3l-lbl" data-p3l-label={s.id}>{[s.no, s.title].filter(Boolean).join(' · ')}</div> : null}
      <div className="p3l-line">
        <select className="p3e-in" value={s.disc} onChange={(e) => patchSheet(s.id, { disc: e.target.value })} data-p3l-disc={s.id} aria-label="Discipline">{L.DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}</select>
        <select className="p3e-in" value={s.levelId || ''} disabled={s.locked} onChange={(e) => toLevel(s.id, e.target.value)} data-p3l-level={s.id} aria-label="Level">{levels.map((l, i) => <option key={l.id} value={l.id}>{lvName(l, i)}</option>)}</select>
        <label className="p3l-op" title="Opacity">◐<input type="range" min="0" max="100" value={s.opacity} onChange={(e) => patchSheet(s.id, { opacity: +e.target.value })} data-p3l-op={s.id} /></label>
      </div>
      <div className="p3l-line">
        <button type="button" className="p3d-btn" onClick={() => move(s.id, +1)} disabled={s.order >= n - 1 || s.locked} title="Up the stack" data-p3l-up={s.id}>▲</button>
        <button type="button" className="p3d-btn" onClick={() => move(s.id, -1)} disabled={s.order <= 0 || s.locked} title="Down the stack" data-p3l-down={s.id}>▼</button>
        <button type="button" className="p3d-btn" disabled={s.locked || !g} onClick={() => layers.setUi({ scale: { id: s.id, pts: [], len: '' }, align: null })} data-p3l-scale={s.id}>📏 Scale</button>
        <button type="button" className="p3d-btn" disabled={s.locked || !g || n < 2} onClick={() => layers.setUi({ align: { id: s.id, ref: '', a: [], b: [] }, scale: null })} data-p3l-align={s.id}>📐 Align</button>
        <span className="p3d-sp" />
        <span className={'p3l-badge ' + (scaled ? 'ok' : 'warn')} data-p3l-scaled={scaled ? 'yes' : 'no'}>{scaled ? 'Scale ' + fmtFtIn(s.scaleSet.realM) : 'Scale not set'}</span>
        <button type="button" className="p3d-btn" disabled={s.locked} onClick={() => archive(s.id)} title="Archive (kept, never deleted)" data-p3l-archive={s.id}>Archive</button>
      </div>
    </li>
  );
}

/* a sheet picture you click on; points are in the picture's own pixels */
export function SheetPick({ sheet, pts, onPick, max, tag, color }) {
  const [url, setUrl] = useState('');
  const img = useRef(null);
  useEffect(() => { let off = false, u = ''; pictureUrl(sheet).then((x) => { u = x; if (!off) setUrl(x); }); return () => { off = true; if (u) URL.revokeObjectURL(u); }; }, [sheet.id]);
  const click = (e) => {
    const el = img.current; if (!el || pts.length >= (max || 2)) return;
    const r = el.getBoundingClientRect();
    const u = ((e.clientX - r.left) / r.width) * (sheet.w || el.naturalWidth), v = ((e.clientY - r.top) / r.height) * (sheet.h || el.naturalHeight);
    onPick([Math.round(u * 10) / 10, Math.round(v * 10) / 10]);
  };
  return (
    <div className="p3l-pick" data-p3l-pick={tag || sheet.id}>
      {url ? <img ref={img} src={url} alt={sheet.name} onClick={click} draggable={false} data-p3l-img={tag || sheet.id} /> : <div className="p3e-mut p3l-noimg">Picture not loaded on this computer yet.</div>}
      {pts.map((p, i) => <span key={i} className="p3l-pt" style={{ left: (p[0] / (sheet.w || 1)) * 100 + '%', top: (p[1] / (sheet.h || 1)) * 100 + '%', borderColor: color || '#c2410c' }}>{i + 1}</span>)}
    </div>
  );
}

function ScaleTool({ st, model }) {
  const s = model.sheets.find((x) => x.id === st.id); if (!s) return null;
  const g = guideOf(s);
  const realM = parseFtIn(st.len);
  const prev = g && st.pts.length === 2 && realM ? L.solveScale(g, s, st.pts[0], st.pts[1], realM) : null;
  const widthM = prev ? 10 * prev.scale : 0;
  const confirm = () => {
    if (!prev) return;
    const ok = place(s.id, prev, { scaleReference: L.scaleReference(s, st.pts[0], st.pts[1], realM), record: { scaleSet: { realM, pts: st.pts, at: new Date().toISOString() } } });
    layers.setUi({ scale: null, msg: ok ? 'Scale set on "' + s.name + '": the two points are ' + fmtFtIn(realM) + ' apart.' : 'Not changed.' });
  };
  return (
    <section className="p3l-tool" data-p3l-scaletool>
      <h3>📏 Set the scale of "{s.name}"</h3>
      <p className="p3e-mut">Click two points on the sheet whose real distance you know (a dimension string, a grid bay), type that length, check it, then confirm. The scale is never guessed.</p>
      <SheetPick sheet={s} pts={st.pts} tag="scale" onPick={(p) => layers.setUi({ scale: Object.assign({}, st, { pts: st.pts.concat([p]) }) })} />
      <div className="p3l-line">
        <label className="p3e-f">Real length (feet and inches)<input className="p3e-in" placeholder={'e.g. 24\'-0"'} value={st.len} onChange={(e) => layers.setUi({ scale: Object.assign({}, st, { len: e.target.value }) })} data-p3l-len /></label>
        <button type="button" className="p3d-btn" onClick={() => layers.setUi({ scale: Object.assign({}, st, { pts: [] }) })} data-p3l-clear>Clear points</button>
      </div>
      <p className="p3l-prev" data-p3l-preview>{st.pts.length < 2 ? 'Point ' + (st.pts.length + 1) + ' of 2: click the sheet.' : !realM ? 'Type the real length between the two points (like 24\'-0").' : 'The two points are ' + fmtFtIn(realM) + ' apart → the whole sheet is ' + fmtFtIn(widthM) + ' wide. Right?'}</p>
      <div className="p3l-line">
        <button type="button" className="p3d-btn pri" disabled={!prev} onClick={confirm} data-p3l-confirm>✓ Yes, set this scale</button>
        <button type="button" className="p3d-btn" onClick={() => layers.setUi({ scale: null })} data-p3l-cancel>Cancel</button>
      </div>
    </section>
  );
}

function AlignTool({ st, model }) {
  const b = model.sheets.find((x) => x.id === st.id); if (!b) return null;
  const others = model.sheets.filter((x) => !x.archived && x.id !== b.id);
  const a = others.find((x) => x.id === st.ref) || null;
  const gA = guideOf(a), gB = guideOf(b);
  const tr = a && gA && gB && st.a.length === 2 && st.b.length === 2 ? L.solveAlignToSheet(gA, a, st.a, gB, b, st.b) : null;
  const apply = () => {
    if (!tr) return;
    const ok = place(b.id, tr, { record: { alignedTo: a.id, alignedAt: new Date().toISOString() } });
    layers.setUi({ align: null, msg: ok ? '"' + b.name + '" now lines up with "' + a.name + '".' : 'Not changed.' });
  };
  return (
    <section className="p3l-tool" data-p3l-aligntool>
      <h3>📐 Line up "{b.name}"</h3>
      <label className="p3e-f">with the sheet<select className="p3e-in" value={st.ref} onChange={(e) => layers.setUi({ align: Object.assign({}, st, { ref: e.target.value, a: [] }) })} data-p3l-ref><option value="">— pick a sheet —</option>{others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      <p className="p3e-mut">Click the same two points (grid line crossings, building corners) on each sheet, in the same order.</p>
      <div className="p3l-two">
        <div><b>This sheet ({st.b.length}/2)</b><SheetPick sheet={b} pts={st.b} tag="alignB" onPick={(p) => layers.setUi({ align: Object.assign({}, st, { b: st.b.concat([p]) }) })} /></div>
        {a ? <div><b>{a.name} ({st.a.length}/2)</b><SheetPick sheet={a} pts={st.a} tag="alignA" color="#0e7490" onPick={(p) => layers.setUi({ align: Object.assign({}, st, { a: st.a.concat([p]) }) })} /></div> : <div className="p3e-mut">Pick the sheet to line up with.</div>}
      </div>
      <p className="p3l-prev" data-p3l-alignprev>{tr ? 'Ready: turned ' + Math.round((tr.rotation[1] * 180) / Math.PI * 10) / 10 + '°, sized × ' + (Math.round((tr.scale / ((gB && gB.scale) || 1)) * 1000) / 1000) + '.' : 'Two points on each sheet.'}</p>
      <div className="p3l-line">
        <button type="button" className="p3d-btn pri" disabled={!tr} onClick={apply} data-p3l-applyalign>✓ Line them up</button>
        <button type="button" className="p3d-btn" onClick={() => layers.setUi({ align: Object.assign({}, st, { a: [], b: [] }) })}>Clear points</button>
        <button type="button" className="p3d-btn" onClick={() => layers.setUi({ align: null })} data-p3l-cancelalign>Cancel</button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ hooks for the automated check and support */
function useTestHooks(jobId) {
  useEffect(() => {
    window.__p3dLayers = {
      model: () => layers.get(),
      ui: () => layers.ui(),
      open: () => layers.setUi({ open: true }),
      guide: (id) => { const s = layers.get().sheets.find((x) => x.id === id); const g = guideOf(s); return g ? { id: g.id, parentId: g.parentId, position: g.position, rotation: g.rotation, scale: g.scale, opacity: g.opacity, visible: g.visible, url: g.url, scaleReference: g.scaleReference } : null; },
      world: (id, u, v) => { const s = layers.get().sheets.find((x) => x.id === id); const g = guideOf(s); return g ? L.pixToWorld(g, s, u, v) : null; },
      /* where a picture pixel is on the screen (for a real mouse click in the test) */
      screen: (tag, u, v) => { const el = document.querySelector('[data-p3l-img="' + tag + '"]'); if (!el) return null; const r = el.getBoundingClientRect(); const id = tag === 'scale' ? (layers.ui().scale || {}).id : tag === 'alignB' ? (layers.ui().align || {}).id : tag === 'alignA' ? (layers.ui().align || {}).ref : tag; const s = layers.get().sheets.find((x) => x.id === id) || { w: el.naturalWidth, h: el.naturalHeight }; return { x: r.left + (u / s.w) * r.width, y: r.top + (v / s.h) * r.height }; },
      upload: (file, levelId) => uploadPlan(file, jobId, levelId),
      addLevel: (h) => addLevelAbove(h),
    };
  }, [jobId]);
}
