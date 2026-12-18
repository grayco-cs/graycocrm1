// patch P3DSPECS: the 🎨 Specs drawer — Building (levels with exact floor-to-floor heights and elevations in ft/in, a column grid
// A/B/C × 1/2/3 with columns, storefront / curtain wall, steel stud and CMU wall types, flat / low-slope roofs), Finishes (the
// finish library of this model: PT-1 defined once), Edit (a spec on any wall side, room part, floor, ceiling, door or window),
// Schedules (room finish / door / window: print or save as PDF, CSV), Qty (quantities to the estimate — never a price) and
// Read (proposals read from the plan sets, the bid job's specs and the job's trade scopes, for staff to apply one by one or all;
// undo). The hex drives the 3D colour; no hex → a neutral swatch and "color not set". No alert / confirm / prompt.
import { useEffect, useMemo, useState } from 'react';
import { useScene } from '@pascal-app/core';
import * as S from './model.mjs';
import { parseFtIn, fmtFtIn } from './units.mjs';
import {
  specs, sync3d, geoNow, levelsNow, gridNow, makeGrid, glazing, assemblyIds, wallType, roof, addLevel, setLevelHeight, setElevation,
  saveFinish, archiveFinish, saveSpec, colorNow, faceColorNow, editSpecs,
} from './specsStore.js';
import { Read } from './ReadPanel.jsx';   /* patch P3DSPECREAD */

const TABS = [['building', '🏢 Building'], ['finishes', '🎨 Finishes'], ['edit', '✏️ Edit'], ['schedules', '📋 Schedules'], ['qty', '🔢 Qty'], ['read', '📖 Read specs']];
export const say = (msg) => specs.setUi({ msg: msg || '' });

export function useGeo() {
  const nodes = useScene((s) => s.nodes);
  return useMemo(() => geoNow(), [nodes]);
}
function useLevelRows() {
  const nodes = useScene((s) => s.nodes);
  return useMemo(() => S.levelTable(levelsNow()), [nodes]);
}
export const Swatch = ({ rec }) => { const c = S.colorOf(rec); return <span className="p3s-sw" style={{ background: c.hex }} title={c.set ? c.hex : 'color not set'} />; };
const NoColor = () => <span className="p3l-badge warn" data-p3s-nocolor>color not set</span>;

export function SpecsDrawer({ jobId }) {
  const model = specs.use(), ui = specs.useUi();
  useTestHooks();
  useFirstSync();
  if (!ui.open) return null;
  return (
    <aside className="p3e-drawer p3s-drawer" data-p3s-drawer aria-label="Specs">
      <div className="p3e-head">
        <b>🎨 Specs</b>
        <span className="p3d-sp" />
        <button type="button" className="p3d-btn" onClick={() => specs.setUi({ open: false })} data-p3s-close>Close</button>
      </div>
      <div className="p3e-tabs" role="tablist">
        {TABS.map(([k, t]) => <button key={k} type="button" role="tab" className={'p3e-tab' + (ui.tab === k ? ' on' : '')} onClick={() => specs.setUi({ tab: k, msg: '' })} data-p3s-tab={k}>{t}</button>)}
      </div>
      {ui.msg ? <div className="p3e-msg" role="status" data-p3s-msg>{ui.msg}</div> : null}
      <div className="p3e-body">
        {ui.tab === 'building' ? <Building /> : null}
        {ui.tab === 'finishes' ? <Finishes model={model} /> : null}
        {ui.tab === 'edit' ? <Edit model={model} ui={ui} /> : null}
        {ui.tab === 'schedules' ? <Schedules model={model} /> : null}
        {ui.tab === 'qty' ? <Qty model={model} /> : null}
        {ui.tab === 'read' ? <Read model={model} ui={ui} jobId={jobId} /> : null}
      </div>
    </aside>
  );
}

/* the saved specs are put on the model once it is drawn (nothing is written when the scene already shows them) */
function useFirstSync() {
  useEffect(() => {
    let done = false;
    const tryNow = () => {
      if (done) return;
      const m = specs.get(); if (!Object.keys(m.specs).length && !Object.keys(m.finishes).length) { done = true; return; }
      if (!Object.values(useScene.getState().nodes || {}).some((n) => n && n.type === 'wall')) return;
      done = true; sync3d(m);
    };
    tryNow();
    const off = useScene.subscribe(() => tryNow());
    return () => { done = true; off(); };
  }, []);
}

/* ------------------------------------------------------------------ Building */
function Building() {
  const rows = useLevelRows(), geo = useGeo();
  const [newh, setNewh] = useState('12\'-0"');
  const [gx, setGx] = useState(''), [gz, setGz] = useState(''), [cols, setCols] = useState(true);
  const [gw, setGw] = useState(''), [aw, setAw] = useState(''), [asm, setAsm] = useState('steel-stud-358-gwb'), [rl, setRl] = useState('');
  const grid = gridNow(); const asmIds = assemblyIds();
  const commitH = (id, v) => { const h = parseFtIn(v); say(h ? setLevelHeight(id, h) : 'Type feet and inches, e.g. 14\'-0".'); };
  const commitE = (i, v) => { const e = parseFtIn(v); say(e != null ? setElevation(i, e) : 'Type feet and inches, e.g. 26\'-0".'); };
  const enter = (fn) => (e) => { if (e.key === 'Enter') { e.preventDefault(); fn(e.currentTarget.value); } };
  return (
    <div className="p3s-sec">
      <h3>Levels — exact floor-to-floor heights</h3>
      <table className="p3s-tbl">
        <thead><tr><th>Level</th><th>Floor to floor</th><th>Elevation</th><th>Set elevation</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id + ':' + r.height}>
              <td>{r.name}</td>
              <td><input className="p3e-in p3s-ft" defaultValue={fmtFtIn(r.height)} onKeyDown={enter((v) => commitH(r.id, v))} onBlur={(e) => { if (e.currentTarget.value !== fmtFtIn(r.height)) commitH(r.id, e.currentTarget.value); }} data-p3s-lvh={r.id} aria-label={'Floor-to-floor height of ' + r.name} /></td>
              <td data-p3s-elev>{fmtFtIn(r.elev)}</td>
              <td>{i ? <input className="p3e-in p3s-ft" placeholder={fmtFtIn(r.elev)} onKeyDown={enter((v) => commitE(i, v))} data-p3s-setelev={r.id} aria-label={'Elevation of ' + r.name} /> : <span className="p3e-mut">datum</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="p3l-line">
        <label className="p3e-f">New level on top, floor to floor<input className="p3e-in" value={newh} onChange={(e) => setNewh(e.target.value)} data-p3s-newh /></label>
        <button type="button" className="p3d-btn" onClick={() => { const h = parseFtIn(newh); say(h ? addLevel(h) : 'Type feet and inches.'); }} data-p3s-addlevel>➕ Add level</button>
      </div>
      <h3>Column grid</h3>
      <p className="p3e-mut">Bays left to right (numbered lines 1, 2, 3…) and top to bottom (lettered lines A, B, C…, no I or O). E.g. "3 @ 30'" or "30', 30', 25'-6"". It starts at the corner of the drawn walls.</p>
      <div className="p3l-line">
        <label className="p3e-f">Bays across (1, 2, 3…)<input className="p3e-in" value={gx} onChange={(e) => setGx(e.target.value)} placeholder={'3 @ 30\''} data-p3s-gx /></label>
        <label className="p3e-f">Bays down (A, B, C…)<input className="p3e-in" value={gz} onChange={(e) => setGz(e.target.value)} placeholder={'2 @ 25\''} data-p3s-gz /></label>
      </div>
      <div className="p3l-line">
        <label className="p3s-chk"><input type="checkbox" checked={cols} onChange={(e) => setCols(e.target.checked)} data-p3s-gcols /> 12" square columns at the crossings</label>
        <button type="button" className="p3d-btn pri" onClick={() => say(makeGrid(S.bays(gx, parseFtIn), S.bays(gz, parseFtIn), cols))} data-p3s-mkgrid>Make grid</button>
      </div>
      <p className="p3e-mut" data-p3s-gridsum>{grid.lines.length ? 'Grid lines: ' + grid.lines.map((l) => l.label).join(', ') + ' · ' + grid.columns + ' columns' : 'No grid yet.'}</p>
      <h3>Storefront / curtain wall</h3>
      <div className="p3l-line">
        <label className="p3e-f">Wall<select className="p3e-in" value={gw} onChange={(e) => setGw(e.target.value)} data-p3s-glzwall><option value="">Pick a wall…</option>{geo.walls.map((w, i) => <option key={w.id} value={w.id}>{'Wall ' + (i + 1) + ' · ' + fmtFtIn(Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]))}</option>)}</select></label>
        {Object.keys(S.GLAZING_PRESETS).map((k) => <button key={k} type="button" className="p3d-btn" title={S.GLAZING_PRESETS[k].label} onClick={() => say(glazing(gw, k))} data-p3s-glz={k}>{k === 'storefront' ? '🪟 Storefront' : '🏙 Curtain wall'}</button>)}
      </div>
      <h3>Wall type (US commercial assemblies)</h3>
      <div className="p3l-line">
        <label className="p3e-f">Wall<select className="p3e-in" value={aw} onChange={(e) => setAw(e.target.value)} data-p3s-asmwall><option value="">Pick a wall…</option>{geo.walls.map((w, i) => <option key={w.id} value={w.id}>{'Wall ' + (i + 1)}</option>)}</select></label>
        <label className="p3e-f">Type<select className="p3e-in" value={asm} onChange={(e) => setAsm(e.target.value)} data-p3s-asm>{S.COMMERCIAL_WALLS.filter((c) => asmIds.includes(c[0])).map((c) => <option key={c[0]} value={c[0]}>{c[1]}</option>)}</select></label>
        <button type="button" className="p3d-btn" onClick={() => say(wallType(aw, asm))} data-p3s-asmapply>Set wall type</button>
      </div>
      <h3>Roof</h3>
      <div className="p3l-line">
        <label className="p3e-f">Over<select className="p3e-in" value={rl} onChange={(e) => setRl(e.target.value)} data-p3s-rooflv><option value="">The top storey</option>{rows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        {Object.keys(S.ROOF_PRESETS).map((k) => <button key={k} type="button" className="p3d-btn" onClick={() => say(roof(rl, k))} data-p3s-roof={k}>{S.ROOF_PRESETS[k].label}</button>)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ Finishes (the library of this model) */
const LF = [['tag', 'Tag (e.g. PT-1)'], ['manufacturer', 'Manufacturer'], ['product', 'Product'], ['colorName', 'Color name'], ['colorCode', 'Color code'], ['hex', 'Hex (optional, e.g. #F2F0EB)'], ['sheen', 'Finish / sheen'], ['csi', 'CSI section'], ['notes', 'Notes']];
function Finishes({ model }) {
  const [f, setF] = useState({});
  const used = S.usedTags(model);
  const list = Object.values(model.finishes).sort((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true }));
  const add = () => { const e = saveFinish(f); say(e || ('Saved ' + S.normTag(f.tag) + '.')); if (!e) setF({}); };
  return (
    <div className="p3s-sec">
      <p className="p3e-mut">Define a finish once (PT-1, CPT-1, ACT-1…) and use its tag on any surface. GrayCo has no paint-brand colour list: type the colour name and code from the plans; add a hex only when you have it.</p>
      <div className="p3s-form">
        {LF.map(([k, t]) => k === 'sheen'
          ? <label key={k} className="p3e-f">{t}<select className="p3e-in" value={f[k] || ''} onChange={(e) => setF(Object.assign({}, f, { [k]: e.target.value }))} data-p3s-lf={k}>{S.SHEENS.map((x) => <option key={x} value={x}>{x || '—'}</option>)}</select></label>
          : <label key={k} className="p3e-f">{t}<input className="p3e-in" value={f[k] || ''} onChange={(e) => setF(Object.assign({}, f, { [k]: e.target.value }))} data-p3s-lf={k} /></label>)}
      </div>
      <button type="button" className="p3d-btn pri" onClick={add} data-p3s-addfin>➕ Add / update finish</button>
      <ul className="p3s-fins">
        {list.map((x) => (
          <li key={x.tag} className={'p3s-fin' + (x.archived ? ' arch' : '')} data-p3s-fin={x.tag}>
            <Swatch rec={x} />
            <div className="p3s-fintxt"><b>{x.tag}</b> {[x.manufacturer, x.product].filter(Boolean).join(' ')} <span className="p3e-mut">{[x.colorName, x.colorCode, x.sheen, x.csi].filter(Boolean).join(' · ')}</span>
              {x.src ? <div className="p3e-mut p3s-src">{(x.src.conf === 'derived' ? '🟡 ' : '🔵 ') + [x.src.file, x.src.sheet, x.src.page ? 'p. ' + x.src.page : ''].filter(Boolean).join(' · ')}</div> : null}
            </div>
            {S.validHex(x.hex) ? null : <NoColor />}
            <input className="p3e-in p3s-hex" key={x.hex || ''} defaultValue={x.hex || ''} placeholder="#hex" onKeyDown={(e) => { if (e.key === 'Enter') { const h = e.currentTarget.value.trim(); if (h && !S.validHex(h)) { say('A hex is 6 digits, e.g. #F2F0EB.'); return; } saveFinish(Object.assign({}, x, { hex: h })); say('Colour updated everywhere ' + x.tag + ' is used.'); } }} data-p3s-hex={x.tag} aria-label={'Hex for ' + x.tag} />
            <span className="p3e-mut">{used[x.tag] || 0} use{used[x.tag] === 1 ? '' : 's'}</span>
            <button type="button" className="p3d-btn" onClick={() => archiveFinish(x.tag, !x.archived)} data-p3s-archfin={x.tag}>{x.archived ? 'Restore' : 'Archive'}</button>
          </li>
        ))}
      </ul>
      {!list.length ? <p className="p3e-mut">No finishes yet.</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Edit: a spec on one surface */
function elements(geo, model) {
  const out = [];
  geo.rooms.forEach((r) => out.push(['room:' + r.id, '🏠 ' + ([r.number, r.name].filter(Boolean).join(' ') || 'Room')]));
  geo.walls.forEach((w, i) => out.push(['wall:' + w.id, '🧱 Wall ' + (i + 1) + ' · ' + fmtFtIn(Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]))]));
  geo.openings.forEach((o, i) => { const s = model.specs[o.kind + ':' + o.id] || {}; out.push([o.kind + ':' + o.id, (o.kind === 'door' ? '🚪 Door ' : '🪟 Window ') + (s.mark || '#' + (i + 1)) + ' · ' + fmtFtIn(o.width) + ' x ' + fmtFtIn(o.height)]); });
  geo.ceilings.forEach((c, i) => out.push(['ceiling:' + c.id, '⬜ Ceiling ' + (i + 1)]));
  geo.slabs.forEach((s, i) => out.push(['slab:' + s.id, '▭ Floor slab ' + (i + 1)]));
  return out;
}
const partsOf = (el) => (/^room:/.test(el) ? S.ROOM_PARTS : /^wall:/.test(el) ? ['a', 'b'] : []);
const keyOf = (el, part) => (part && partsOf(el).includes(part) ? el + ':' + part : el);
function fieldsFor(el, part) {
  const base = ['tag', 'manufacturer', 'product', 'colorName', 'colorCode', 'hex', 'sheen', 'csi', 'notes'];
  if (/^(door|window):/.test(el)) return ['mark', 'size', 'type', 'material', 'frame', 'hardware'].concat(base);
  if (/^room:/.test(el) && part === 'ceiling') return base.concat(['height']);
  return base;
}
const FL = { tag: 'Finish tag', manufacturer: 'Manufacturer', product: 'Product', colorName: 'Color name', colorCode: 'Color code', hex: 'Hex (optional)', sheen: 'Finish / sheen', csi: 'CSI section', notes: 'Notes', mark: 'Mark', size: 'Size', type: 'Type', material: 'Material', frame: 'Frame', hardware: 'Hardware', height: 'Ceiling height' };
function Edit({ model, ui }) {
  const geo = useGeo();
  const els = elements(geo, model);
  const el = ui.el && els.some((x) => x[0] === ui.el) ? ui.el : (els[0] && els[0][0]) || '';
  const parts = partsOf(el); const part = parts.includes(ui.part) ? ui.part : parts[0] || '';
  const key = keyOf(el, part);
  const [f, setF] = useState({});
  useEffect(() => { setF(Object.assign({}, model.specs[key] || {})); }, [key]);
  const eff = S.effective(Object.assign({}, model, { specs: Object.assign({}, model.specs, { [key]: f }) }), key);
  const lib = f.tag && model.finishes[S.normTag(f.tag) || f.tag];
  const keys = Object.keys(model.specs).sort();
  const name = (k) => { const [kind, id, p] = k.split(':'); const e = els.find((x) => x[0] === kind + ':' + id); return (e ? e[1] : k) + (p ? ' — ' + (S.PART_LABEL[p] || p) : ''); };
  return (
    <div className="p3s-sec">
      <div className="p3l-line">
        <label className="p3e-f">Surface<select className="p3e-in" value={el} onChange={(e) => specs.setUi({ el: e.target.value, part: '' })} data-p3s-el>{els.map((x) => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select></label>
        {parts.length ? <label className="p3e-f">Part<select className="p3e-in" value={part} onChange={(e) => specs.setUi({ part: e.target.value })} data-p3s-part>{parts.map((p) => <option key={p} value={p}>{S.PART_LABEL[p] || p}</option>)}</select></label> : null}
      </div>
      <div className="p3s-form">
        {fieldsFor(el, part).map((k) => k === 'sheen'
          ? <label key={k} className="p3e-f">{FL[k]}<select className="p3e-in" value={f[k] || ''} onChange={(e) => setF(Object.assign({}, f, { [k]: e.target.value }))} data-p3s-f={k}>{S.SHEENS.map((x) => <option key={x} value={x}>{x || '—'}</option>)}</select></label>
          : <label key={k} className="p3e-f">{FL[k]}<input className="p3e-in" value={f[k] || ''} onChange={(e) => setF(Object.assign({}, f, { [k]: e.target.value }))} placeholder={lib && lib[k] ? lib[k] : ''} data-p3s-f={k} /></label>)}
      </div>
      <div className="p3l-line">
        <span className="p3s-now"><Swatch rec={eff} /> {eff && eff.tag ? S.finishLabel(eff) : 'No finish yet'} {eff && !S.colorOf(eff).set ? <NoColor /> : null}</span>
        <span className="p3d-sp" />
        <button type="button" className="p3d-btn pri" onClick={() => { saveSpec(key, f); say('Saved — the 3D model shows it.'); }} data-p3s-save>Save spec</button>
      </div>
      {f.tag && !lib ? <p className="p3e-mut">{S.normTag(f.tag) || f.tag} is not in the finish library yet — add it under 🎨 Finishes to fill in its details once.</p> : null}
      <h3>Specs in this model ({keys.length})</h3>
      <ul className="p3s-fins">
        {keys.map((k) => { const r = S.effective(model, k); return <li key={k} className="p3s-fin" data-p3s-speckey={k}><Swatch rec={r} /><div className="p3s-fintxt">{name(k)} <b>{(r && r.tag) || ''}</b> <span className="p3e-mut">{r ? [r.colorName, r.colorCode].filter(Boolean).join(' ') : ''}</span></div>{r && !S.colorOf(r).set ? <NoColor /> : null}<button type="button" className="p3d-btn" onClick={() => { const [kind, id, p] = k.split(':'); specs.setUi({ el: kind + ':' + id, part: p || '' }); }}>Edit</button></li>; })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Schedules */
function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  const href = a.href; setTimeout(() => URL.revokeObjectURL(href), 60000);   /* freed after the browser has saved it (a local timer, no network) */
}
function SchedTable({ kind, title, sch }) {
  return (
    <section className="p3s-sched" data-p3s-sched={kind}>
      <div className="p3l-line"><h3>{title}</h3><span className="p3d-sp" /><button type="button" className="p3d-btn" onClick={() => download(kind + '-schedule.csv', S.csv(sch))} data-p3s-csv={kind}>⬇ CSV</button></div>
      <div className="p3s-scroll"><table className="p3s-tbl">
        <thead><tr>{sch.cols.map((c) => <th key={c[0]}>{c[1]}</th>)}</tr></thead>
        <tbody>{sch.rows.map((r) => <tr key={r.id} data-p3s-srow={r.id} className={r.missing ? 'p3s-miss' : ''}>{sch.cols.map((c) => <td key={c[0]}>{r[c[0]]}</td>)}</tr>)}</tbody>
      </table></div>
      {!sch.rows.length ? <p className="p3e-mut">Nothing to list yet.</p> : null}
    </section>
  );
}
function Schedules({ model }) {
  const geo = useGeo();
  const rs = S.roomSchedule(model, geo), ds = S.openingSchedule(model, geo, 'door'), ws = S.openingSchedule(model, geo, 'window');
  return (
    <div className="p3s-sec p3s-print">
      <div className="p3l-line"><span className="p3e-mut">Built from the model's specs — change a spec and the schedules follow.</span><span className="p3d-sp" /><button type="button" className="p3d-btn pri" onClick={() => window.print()} data-p3s-print>🖨 Print / save as PDF</button></div>
      <SchedTable kind="room" title="Room Finish Schedule" sch={rs} />
      <SchedTable kind="door" title="Door Schedule" sch={ds} />
      <SchedTable kind="window" title="Window Schedule" sch={ws} />
      <h3>Finish legend</h3>
      <ul className="p3s-fins">{rs.legend.map((l) => <li key={l.tag} className="p3s-fin"><Swatch rec={{ hex: l.hex }} /><div className="p3s-fintxt"><b>{l.tag}</b> {[l.manufacturer, l.product].filter(Boolean).join(' ')} <span className="p3e-mut">{[l.color, l.sheen, l.csi].filter(Boolean).join(' · ')}</span></div>{l.colorSet ? null : <NoColor />}</li>)}</ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Quantities → estimate */
function Qty({ model }) {
  const geo = useGeo();
  const q = S.quantities(model, geo);
  return (
    <div className="p3s-sec">
      <p className="p3e-mut">Wall area per finish (less doors and windows), floor and ceiling area, base length, door and window counts. Quantities and units only — prices come from the estimate's Rate Book in the CRM.</p>
      <table className="p3s-tbl">
        <thead><tr><th>Group</th><th>Item</th><th className="r">Qty</th><th>Unit</th></tr></thead>
        <tbody>{q.lines.map((l) => <tr key={l.key} data-p3s-qline={l.key}><td>{l.group}</td><td>{l.desc}</td><td className="r">{l.qty}</td><td>{l.unit}</td></tr>)}</tbody>
      </table>
      {!q.lines.length ? <p className="p3e-mut">No quantities yet: give rooms and surfaces their specs first.</p> : null}
      <div className="p3l-line">
        <button type="button" className="p3d-btn pri" disabled={!q.lines.length} onClick={() => { editSpecs((m) => { m.handoff = S.handoff(m, geoNow(), new Date().toISOString()); }); say('Sent: in the CRM press "🎨 Finishes → estimate" on the job\'s PlanBuilder.'); }} data-p3s-send>📤 Send to estimate</button>
        {model.handoff ? <span className="p3e-mut" data-p3s-sent>Last sent {String(model.handoff.at || '').slice(0, 16).replace('T', ' ')} · {(model.handoff.lines || []).length} lines</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ hooks for the automated check and for support */
function useTestHooks() {
  useEffect(() => {
    window.__p3dSpecs = {
      model: () => specs.get(),
      ui: () => specs.ui(),
      levels: () => S.levelTable(levelsNow()),
      grid: () => gridNow(),
      assemblies: () => assemblyIds(),
      geo: () => geoNow(),
      node: (id) => { const n = (useScene.getState().nodes || {})[id]; return n ? JSON.parse(JSON.stringify(n)) : null; },
      color: (key) => colorNow(key),
      faceColor: (room, dir) => faceColorNow(room, dir),
      quantities: () => S.quantities(specs.get(), geoNow()),
      review: () => specs.get().review,
      sync: () => sync3d(),
    };
  }, []);
}
