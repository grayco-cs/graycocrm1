// patch P3DELEC: the ⚡ Electrical layer's screens — a drawer over the 3D model with Plan · Panels · Circuits · Schedule · Load calc ·
// Quantities. The plan is drawn from the model's own walls and rooms (Pascal's scene); panels and wall devices snap to a wall.
// No prices anywhere: quantities and units only. No alert / confirm / prompt: everything is on the page.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useScene } from '@pascal-app/core';
import { elec, useElec, useElecUi, geometry, snapToWall } from './store.js';
import * as N from './nec.mjs';

const COLORS = ['#0e7490', '#c2410c', '#7c3aed', '#15803d', '#be123c', '#b45309', '#db2777', '#0891b2', '#4d7c0f', '#9333ea'];
const ftIn = (m) => { const t = Math.round((m / N.FT) * 12); return Math.floor(t / 12) + "' " + (t % 12) + '"'; };
const fmt = (v) => Math.round(+v || 0).toLocaleString('en-US');
const ckColor = (model, id) => COLORS[Math.max(0, model.circuits.findIndex((c) => c.id === id)) % COLORS.length];
const ckName = (c) => (c.desc || 'Circuit') + ' — ' + N.breakerLabel(c);

export function useGeo() {
  const nodes = useScene((s) => s.nodes);
  return useMemo(() => geometry(nodes), [nodes]);
}

/* ================================================================== the drawer */
export function ElecDrawer() {
  const model = useElec(), ui = useElecUi(), geo = useGeo();
  useEffect(() => { if (!ui.levelId && geo.levels[0]) elec.setUi({ levelId: geo.levels[0].id }); }, [geo.levels.length]);
  useTestHooks(geo);
  if (!ui.open) return null;
  const warn = N.allWarnings(model, geo.rooms);
  const TABS = [['plan', 'Plan'], ['panels', 'Panels'], ['circuits', 'Circuits'], ['schedule', 'Schedule'], ['calc', 'Load calc'], ['qty', 'Quantities']];
  return (
    <aside className="p3e-drawer" data-p3e-drawer aria-label="Electrical">
      <div className="p3e-head">
        <b>⚡ Electrical</b>
        <label className="p3e-chk"><input type="checkbox" checked={ui.layer} onChange={(e) => elec.setUi({ layer: e.target.checked })} data-p3e-layer /> Show in 3D</label>
        <span className="p3d-sp" />
        <button type="button" className="p3d-btn" onClick={() => elec.setUi({ open: false })} data-p3e-close>Close</button>
      </div>
      <nav className="p3e-tabs" role="tablist">
        {TABS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={ui.tab === k} className={'p3e-tab' + (ui.tab === k ? ' on' : '')} onClick={() => elec.setUi({ tab: k })} data-p3e-tab={k}>{t}{k === 'circuits' && warn.some((w) => w.circuit && w.level === 'bad') ? ' ⚠' : ''}</button>)}
      </nav>
      {ui.msg ? <div className="p3e-msg" role="status" data-p3e-msg>{ui.msg}</div> : null}
      <div className="p3e-body">
        {ui.tab === 'plan' ? <PlanTab model={model} ui={ui} geo={geo} /> : null}
        {ui.tab === 'panels' ? <PanelsTab model={model} ui={ui} /> : null}
        {ui.tab === 'circuits' ? <CircuitsTab model={model} ui={ui} geo={geo} warn={warn} /> : null}
        {ui.tab === 'schedule' ? <ScheduleTab model={model} ui={ui} /> : null}
        {ui.tab === 'calc' ? <CalcTab model={model} geo={geo} /> : null}
        {ui.tab === 'qty' ? <QtyTab model={model} geo={geo} /> : null}
      </div>
    </aside>
  );
}

/* ================================================================== Plan: place panels and devices, assign, see the runs */
function PlanTab({ model, ui, geo }) {
  const svgRef = useRef(null);
  const lv = ui.levelId || (geo.levels[0] && geo.levels[0].id) || null;
  const walls = geo.walls.filter((w) => !lv || !w.parentId || w.parentId === lv);
  const rooms = geo.rooms.filter((r) => !lv || !r.levelId || r.levelId === lv);
  const devs = model.devices.filter((d) => !lv || !d.levelId || d.levelId === lv);
  const pans = model.panels.filter((p) => !lv || !p.levelId || p.levelId === lv);
  const box = useMemo(() => {
    const xs = [], zs = [];
    walls.forEach((w) => { xs.push(w.start[0], w.end[0]); zs.push(w.start[1], w.end[1]); });
    rooms.forEach((r) => r.polygon.forEach(([x, z]) => { xs.push(x); zs.push(z); }));
    devs.concat(pans).forEach((d) => { xs.push(d.pos[0]); zs.push(d.pos[1]); });
    if (!xs.length) { xs.push(-5, 5); zs.push(-4, 4); }
    const pad = 1.2, x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad;
    return { x0, z0, w: Math.max(...xs) + pad - x0, h: Math.max(...zs) + pad - z0 };
  }, [walls, rooms, devs.length, pans.length]);

  const toModel = (ev) => {
    const svg = svgRef.current; if (!svg) return null;
    const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
    const m = svg.getScreenCTM(); if (!m) return null;
    const q = p.matrixTransform(m.inverse()); return [q.x, q.y];
  };
  const say = (msg) => elec.setUi({ msg });
  const onBg = (ev) => {
    const pt = toModel(ev); if (!pt) return;
    const tool = ui.tool;
    if (tool === 'select' || tool === 'assign') { elec.setUi({ selected: null }); return; }
    if (tool === 'panel') {
      const s = snapToWall(pt, lv, geo);
      if (!s || s.dist > 0.75) return say('Click on a wall (within 2 ft) to place the panel.');
      const f = ui.panelForm || {};
      const P = N.makePanel(Object.assign({}, f, { levelId: lv, wallId: s.wall.id, pos: s.pos }));
      elec.edit((m) => {
        m.panels.push(P);
        if (P.kind === 'sub' && f.fedFrom && N.byId(m.panels, f.fedFrom)) {
          const amps = N.FEEDER_AMPS.find((a) => a >= P.amps) || P.amps;
          const sysParent = N.systemOf(N.byId(m.panels, f.fedFrom));
          const c = N.makeCircuit(f.fedFrom, { desc: 'Feeder to ' + P.name, amps, poles: sysParent.phases === 3 && N.systemOf(P).phases === 3 ? 3 : 2, kind: 'feeder', feeds: P.id });
          m.circuits.push(c); P.fedFrom = { panelId: f.fedFrom, circuitId: c.id };
          m.panels[m.panels.length - 1] = P;
        }
      });
      elec.setUi({ tool: 'select', selected: { kind: 'panel', id: P.id }, panelForm: null, msg: P.name + ' placed on the wall.' });
      return;
    }
    const T = N.DEVICE_TYPES[tool]; if (!T) return;
    const room = N.roomAt(pt, lv, geo.rooms);
    let pos = pt, wallId = null;
    if (T.mount === 'wall') {
      const s = snapToWall(pt, lv, geo);
      if (!s || s.dist > 0.75) return say('Click on a wall (within 2 ft) to place a ' + T.label.toLowerCase() + '.');
      pos = s.pos; wallId = s.wall.id;
    }
    const r2 = N.roomAt(pos, lv, geo.rooms) || room;
    const H = model.settings.heights;
    let h = T.h;
    if (T.rec && T.volts === 120 && !T.dedicated) h = (r2 && (r2.kind === 'kitchen' || r2.kind === 'bath')) || tool === 'counter' ? H.counter : H.receptacle;
    if (T.group === 'Switches') h = H.switch;
    const d = N.makeDevice(tool, { levelId: lv, wallId, pos, h, room: r2 ? r2.name : '' });
    elec.edit((m) => { m.devices.push(d); });
    elec.setUi({ selected: { kind: 'device', id: d.id }, msg: T.label + ' placed' + (r2 ? ' in the ' + r2.name : '') + ' at ' + h + '".' });
  };
  const onItem = (ev, kind, id) => {
    if (ui.tool !== 'select' && ui.tool !== 'assign') return;
    ev.stopPropagation();
    if (ui.tool === 'assign' && kind === 'device') {
      const cid = ui.activeCircuit; if (!N.byId(model.circuits, cid)) return say('Pick a circuit first (Circuits tab).');
      elec.edit((m) => {
        const c = N.byId(m.circuits, cid), other = m.circuits.find((x) => x.id !== cid && x.deviceIds.includes(id));
        if (other) other.deviceIds = other.deviceIds.filter((x) => x !== id);
        if (c.deviceIds.includes(id)) c.deviceIds = c.deviceIds.filter((x) => x !== id); else c.deviceIds.push(id);
      });
      return;
    }
    elec.setUi({ selected: { kind, id } });
  };
  const placing = ui.tool !== 'select' && ui.tool !== 'assign';
  const sel = ui.selected;
  const active = N.byId(model.circuits, ui.activeCircuit);
  const r = Math.max(0.09, Math.min(box.w, box.h) / 70);

  return (
    <div className="p3e-plan">
      <div className="p3e-tools" role="toolbar" aria-label="Electrical tools">
        <button type="button" className={'p3e-tool' + (ui.tool === 'select' ? ' on' : '')} onClick={() => elec.setUi({ tool: 'select', msg: '' })} data-p3e-tool="select">👆 Select</button>
        {active ? <button type="button" className={'p3e-tool' + (ui.tool === 'assign' ? ' on' : '')} onClick={() => elec.setUi({ tool: 'assign', msg: 'Click devices to put them on ' + ckName(active) + ' (click again to take one off).' })} data-p3e-tool="assign">🔗 Assign to {active.desc || 'circuit'}</button> : null}
        {geo.levels.length > 1 ? (
          <select className="p3e-in" value={lv || ''} onChange={(e) => elec.setUi({ levelId: e.target.value })} aria-label="Level">{geo.levels.map((l) => <option key={l.id} value={l.id}>{l.name || 'Level ' + ((+l.level || 0) + 1)}</option>)}</select>
        ) : null}
      </div>
      <details className="p3e-palette" open>
        <summary>Place a device</summary>
        {N.DEVICE_GROUPS.map((g) => (
          <div key={g} className="p3e-grp"><span>{g}</span>
            {Object.entries(N.DEVICE_TYPES).filter(([, T]) => T.group === g).map(([k, T]) => (
              <button key={k} type="button" className={'p3e-chip' + (ui.tool === k ? ' on' : '')} title={T.label + ' — ' + T.va + ' VA, ' + T.volts + ' V'} onClick={() => elec.setUi({ tool: k, msg: (T.mount === 'wall' ? 'Click on a wall' : 'Click in a room') + ' to place a ' + T.label.toLowerCase() + '.' })} data-p3e-place={k}>{T.short} <small>{T.label}</small></button>
            ))}
          </div>
        ))}
      </details>
      <svg ref={svgRef} className={'p3e-svg' + (placing ? ' placing' : '')} viewBox={box.x0 + ' ' + box.z0 + ' ' + box.w + ' ' + box.h} preserveAspectRatio="xMidYMid meet" onClick={onBg} data-p3e-plan role="img" aria-label="Electrical plan">
        <rect x={box.x0} y={box.z0} width={box.w} height={box.h} fill="var(--p3e-paper)" />
        {rooms.map((rm) => {
          const c = rm.polygon.reduce((a, [x, z]) => [a[0] + x / rm.polygon.length, a[1] + z / rm.polygon.length], [0, 0]);
          return <g key={rm.id}><polygon points={rm.polygon.map((p) => p.join(',')).join(' ')} fill="var(--p3e-room)" stroke="none" /><text x={c[0]} y={c[1]} fontSize={r * 2.2} textAnchor="middle" fill="var(--p3e-mut)">{rm.name} · {fmt(rm.sqft)} sq ft</text></g>;
        })}
        {walls.map((w) => <line key={w.id} x1={w.start[0]} y1={w.start[1]} x2={w.end[0]} y2={w.end[1]} stroke="var(--p3e-wall)" strokeWidth={Math.max(+w.thickness || 0.1143, r * 0.8)} strokeLinecap="square" />)}
        {model.circuits.map((c) => {
          const run = N.runPath(model, c, geo); if (run.points.length < 2) return null;
          const pts = run.points.map((p) => p[0] + ',' + p[2]).join(' ');
          const mid = run.points[Math.floor(run.points.length / 2)];
          const on = ui.activeCircuit === c.id;
          return <g key={c.id} data-p3e-run={c.id}><polyline points={pts} fill="none" stroke={ckColor(model, c.id)} strokeWidth={on ? r * 0.55 : r * 0.3} strokeDasharray={r * 1.2 + ' ' + r * 0.6} opacity={on ? 1 : 0.75} /><text x={mid[0]} y={mid[2] - r} fontSize={r * 1.8} fill={ckColor(model, c.id)} fontWeight="700">{(c.desc || 'ckt')} {Math.round(N.feet(run.lengthM))} ft</text></g>;
        })}
        {pans.map((p) => {
          const on = sel && sel.kind === 'panel' && sel.id === p.id;
          return <g key={p.id} onClick={(e) => onItem(e, 'panel', p.id)} style={{ pointerEvents: placing ? 'none' : 'auto', cursor: 'pointer' }} data-p3e-panel={p.id}>
            <rect x={p.pos[0] - r * 2} y={p.pos[1] - r * 1.2} width={r * 4} height={r * 2.4} rx={r * 0.3} fill="#fde68a" stroke={on ? '#c2410c' : '#78350f'} strokeWidth={on ? r * 0.5 : r * 0.25} />
            <text x={p.pos[0]} y={p.pos[1] + r * 0.6} fontSize={r * 1.6} textAnchor="middle" fontWeight="800" fill="#78350f">{p.kind === 'sub' ? 'SUB' : 'MAIN'}</text>
          </g>;
        })}
        {devs.map((d) => {
          const T = N.DEVICE_TYPES[d.type], c = N.circuitOf(model, d.id), on = sel && sel.kind === 'device' && sel.id === d.id, inA = active && active.deviceIds.includes(d.id);
          return <g key={d.id} onClick={(e) => onItem(e, 'device', d.id)} style={{ pointerEvents: placing ? 'none' : 'auto', cursor: 'pointer' }} data-p3e-device={d.id}>
            {T.mount === 'ceiling' ? <circle cx={d.pos[0]} cy={d.pos[1]} r={r * 1.1} fill="#fff" stroke={c ? ckColor(model, c.id) : '#a8a29e'} strokeWidth={on || inA ? r * 0.55 : r * 0.3} />
              : <rect x={d.pos[0] - r} y={d.pos[1] - r} width={r * 2} height={r * 2} rx={r * 0.4} fill="#fff" stroke={c ? ckColor(model, c.id) : '#a8a29e'} strokeWidth={on || inA ? r * 0.55 : r * 0.3} />}
            <text x={d.pos[0]} y={d.pos[1] + r * 0.45} fontSize={r * (T.short.length > 3 ? 0.8 : 1.1)} textAnchor="middle" fontWeight="800" fill="#292524">{T.short}</text>
          </g>;
        })}
      </svg>
      <div className="p3e-legend">Plan of the model's walls and rooms · runs go up into the ceiling and back down to each device · <b>{walls.length}</b> walls, <b>{rooms.length}</b> rooms</div>
      {sel && sel.kind === 'device' && N.byId(model.devices, sel.id) ? <DeviceForm model={model} d={N.byId(model.devices, sel.id)} geo={geo} /> : null}
      {sel && sel.kind === 'panel' && N.byId(model.panels, sel.id) ? <PanelForm model={model} p={N.byId(model.panels, sel.id)} /> : null}
      <details className="p3e-sec">
        <summary>Standard heights (editable)</summary>
        <div className="p3e-row3">
          {[['receptacle', 'Receptacles'], ['switch', 'Switches'], ['counter', 'Counter receptacles']].map(([k, t]) => (
            <label key={k} className="p3e-f">{t} (in)<input className="p3e-in" type="number" min="0" max="120" value={model.settings.heights[k]} onChange={(e) => { const v = +e.target.value; elec.edit((m) => { m.settings.heights[k] = v; }); }} data-p3e-height={k} /></label>
          ))}
        </div>
      </details>
    </div>
  );
}

function DeviceForm({ model, d, geo }) {
  const T = N.DEVICE_TYPES[d.type], c = N.circuitOf(model, d.id), room = N.deviceRoom(d, geo.rooms);
  const set = (k, v) => elec.edit((m) => { const x = N.byId(m.devices, d.id); if (x) x[k] = v; });
  return (
    <section className="p3e-card" data-p3e-devform={d.id}>
      <h3>{T.label}</h3>
      <p className="p3e-mut">{room ? room.name : 'No room'} · {T.mount === 'ceiling' ? 'on the ceiling' : 'on a wall'}{c ? ' · on ' + ckName(c) : ' · not on a circuit'}</p>
      <div className="p3e-row3">
        {T.mount === 'wall' ? <label className="p3e-f">Height (in)<input className="p3e-in" type="number" value={d.h} onChange={(e) => set('h', +e.target.value)} data-p3e-f="h" /></label> : null}
        <label className="p3e-f">Load (VA)<input className="p3e-in" type="number" value={d.va} onChange={(e) => set('va', +e.target.value)} data-p3e-f="va" /></label>
        <label className="p3e-f">Volts<select className="p3e-in" value={d.volts} onChange={(e) => set('volts', +e.target.value)} data-p3e-f="volts">{[120, 208, 240, 277, 480].map((v) => <option key={v} value={v}>{v} V</option>)}</select></label>
      </div>
      <div className="p3e-row3">
        <label className="p3e-f">Circuit<select className="p3e-in" value={c ? c.id : ''} onChange={(e) => { const to = e.target.value; elec.edit((m) => { m.circuits.forEach((x) => { x.deviceIds = x.deviceIds.filter((i) => i !== d.id); }); const t = N.byId(m.circuits, to); if (t) t.deviceIds.push(d.id); }); }} data-p3e-f="circuit"><option value="">— none —</option>{model.circuits.filter((x) => x.kind !== 'feeder').map((x) => <option key={x.id} value={x.id}>{ckName(x)}</option>)}</select></label>
        <label className="p3e-f">Note<input className="p3e-in" value={d.label} onChange={(e) => set('label', e.target.value.slice(0, 60))} /></label>
      </div>
      <button type="button" className="p3d-btn" onClick={() => { elec.edit((m) => { m.devices = m.devices.filter((x) => x.id !== d.id); m.circuits.forEach((x) => { x.deviceIds = x.deviceIds.filter((i) => i !== d.id); }); }); elec.setUi({ selected: null }); }} data-p3e-del>Remove device</button>
    </section>
  );
}

/* ================================================================== Panels */
function PanelFields({ v, on, others }) {
  const sys = N.SYSTEMS[v.system] || N.SYSTEMS['120/240-1'];
  return (
    <>
      <div className="p3e-row3">
        <label className="p3e-f">Name<input className="p3e-in" value={v.name || ''} onChange={(e) => on({ name: e.target.value.slice(0, 40) })} data-p3e-pf="name" /></label>
        <label className="p3e-f">Amps<select className="p3e-in" value={v.amps} onChange={(e) => on({ amps: +e.target.value })} data-p3e-pf="amps">{N.PANEL_AMPS.map((a) => <option key={a} value={a}>{a} A</option>)}</select></label>
        <label className="p3e-f">Spaces<select className="p3e-in" value={v.spaces} onChange={(e) => on({ spaces: +e.target.value })} data-p3e-pf="spaces">{N.PANEL_SPACES.map((a) => <option key={a} value={a}>{a}</option>)}</select></label>
      </div>
      <div className="p3e-row3">
        <label className="p3e-f">Voltage / phase<select className="p3e-in" value={v.system} onChange={(e) => on({ system: e.target.value })} data-p3e-pf="system">{Object.entries(N.SYSTEMS).map(([k, s]) => <option key={k} value={k}>{s.label} ({s.use})</option>)}</select></label>
        <label className="p3e-f">Main<select className="p3e-in" value={v.main} onChange={(e) => on({ main: e.target.value })} data-p3e-pf="main"><option value="breaker">Main breaker</option><option value="lug">Main-lug only</option></select></label>
        {others ? <label className="p3e-f">Fed from<select className="p3e-in" value={v.fedFrom || ''} onChange={(e) => on({ fedFrom: e.target.value })} data-p3e-pf="fedFrom"><option value="">— pick a panel —</option>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label> : <span className="p3e-mut" style={{ alignSelf: 'end' }}>{sys.phases === 3 ? 'Legs A / B / C' : 'Legs A / B'}</span>}
      </div>
    </>
  );
}
function PanelForm({ model, p }) {
  const set = (patch) => elec.edit((m) => { const x = N.byId(m.panels, p.id); if (x) Object.assign(x, patch); });
  const feeder = model.circuits.find((c) => c.kind === 'feeder' && c.feeds === p.id);
  const parent = feeder && N.byId(model.panels, feeder.panelId);
  return (
    <section className="p3e-card" data-p3e-panelform={p.id}>
      <h3>{p.name}</h3>
      <p className="p3e-mut">{N.panelLabel(p)}{parent ? ' · fed from ' + parent.name + ' (' + N.breakerLabel(feeder) + ', ' + N.circuitWire(model, feeder).text + ')' : ''}</p>
      <PanelFields v={p} on={set} />
      <label className="p3e-f" style={{ maxWidth: 160 }}>Height to center (in)<input className="p3e-in" type="number" value={p.h} onChange={(e) => set({ h: +e.target.value })} /></label>
      <button type="button" className="p3d-btn" onClick={() => { elec.edit((m) => { m.panels = m.panels.filter((x) => x.id !== p.id); m.circuits = m.circuits.filter((c) => c.panelId !== p.id && !(c.kind === 'feeder' && c.feeds === p.id)); }); elec.setUi({ selected: null }); }}>Remove panel (its circuits too; devices stay)</button>
    </section>
  );
}
function PanelsTab({ model, ui }) {
  const [f, setF] = useState({ kind: 'main', name: 'Main panel', amps: 200, system: '120/240-1', main: 'breaker', spaces: 40, fedFrom: '' });
  const on = (patch) => setF((x) => Object.assign({}, x, patch));
  const start = () => {
    if (f.kind === 'sub' && !f.fedFrom) return elec.setUi({ msg: 'Pick the panel this subpanel is fed from.' });
    elec.setUi({ panelForm: Object.assign({}, f), tool: 'panel', tab: 'plan', msg: 'Click on a wall in the plan to place the ' + (f.kind === 'sub' ? 'subpanel' : 'main panel') + '.' });
  };
  return (
    <div>
      {model.panels.map((p) => {
        const s = N.schedule(model, p.id);
        return <section key={p.id} className="p3e-card" data-p3e-paneltile={p.id}>
          <h3>{p.name}</h3>
          <p className="p3e-mut">{N.panelLabel(p)} · {s.used} of {p.spaces} spaces used · {fmt(s.totalVA)} VA connected</p>
          {s.warnings.map((w, i) => <p key={i} className={'p3e-w ' + w.level}>{w.text}</p>)}
          <button type="button" className="p3d-btn" onClick={() => elec.setUi({ tab: 'plan', selected: { kind: 'panel', id: p.id } })}>Edit on the plan</button>
        </section>;
      })}
      <section className="p3e-card" data-p3e-newpanel>
        <h3>Add a panel</h3>
        <div className="p3e-seg">
          <button type="button" className={'p3e-tool' + (f.kind === 'main' ? ' on' : '')} onClick={() => on({ kind: 'main', name: 'Main panel' })} data-p3e-pkind="main">Main panel</button>
          <button type="button" className={'p3e-tool' + (f.kind === 'sub' ? ' on' : '')} onClick={() => on({ kind: 'sub', name: 'Subpanel', amps: 100, spaces: 24, main: 'lug' })} data-p3e-pkind="sub" disabled={!model.panels.length}>Subpanel</button>
        </div>
        <PanelFields v={f} on={on} others={f.kind === 'sub' ? model.panels : null} />
        <button type="button" className="p3d-btn pri" onClick={start} data-p3e-placepanel>Place it on a wall →</button>
      </section>
    </div>
  );
}

/* ================================================================== Circuits */
function CircuitsTab({ model, ui, geo, warn }) {
  const [f, setF] = useState({ panelId: '', desc: '', kind: 'general', amps: 20, poles: 1, protection: 'std' });
  const on = (patch) => setF((x) => Object.assign({}, x, patch));
  const pid = f.panelId || (model.panels[0] && model.panels[0].id) || '';
  const sys = N.systemOf(N.byId(model.panels, pid));
  const create = () => {
    if (!pid) return elec.setUi({ msg: 'Add a panel first (Panels tab).' });
    const c = N.makeCircuit(pid, Object.assign({}, f, { panelId: pid, desc: f.desc || (N.CIRCUIT_KINDS[f.kind].split(' (')[0]) }));
    elec.edit((m) => { m.circuits.push(c); });
    elec.setUi({ activeCircuit: c.id, msg: ckName(c) + ' made. Press "Assign devices", then click the devices on the plan.' });
    setF((x) => Object.assign({}, x, { desc: '' }));
  };
  const general = warn.filter((w) => !w.circuit && !w.panel);
  return (
    <div>
      {general.map((w, i) => <p key={i} className={'p3e-w ' + w.level} data-p3e-warn={w.code}>{w.text}</p>)}
      <section className="p3e-card" data-p3e-newckt>
        <h3>New circuit</h3>
        <div className="p3e-row3">
          <label className="p3e-f">Panel<select className="p3e-in" value={pid} onChange={(e) => on({ panelId: e.target.value })} data-p3e-cf="panel">{model.panels.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="p3e-f">Kind<select className="p3e-in" value={f.kind} onChange={(e) => { const k = e.target.value; on({ kind: k, amps: k === 'sa' || k === 'bath' || k === 'laundry' ? 20 : f.amps }); }} data-p3e-cf="kind">{Object.entries(N.CIRCUIT_KINDS).filter(([k]) => k !== 'feeder').map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label className="p3e-f">Description<input className="p3e-in" value={f.desc} placeholder="e.g. Kitchen counter 1" onChange={(e) => on({ desc: e.target.value.slice(0, 40) })} data-p3e-cf="desc" /></label>
        </div>
        <div className="p3e-row3">
          <label className="p3e-f">Breaker<select className="p3e-in" value={f.amps} onChange={(e) => on({ amps: +e.target.value })} data-p3e-cf="amps">{N.BREAKER_AMPS.map((a) => <option key={a} value={a}>{a} A</option>)}</select></label>
          <label className="p3e-f">Poles<select className="p3e-in" value={f.poles} onChange={(e) => on({ poles: +e.target.value })} data-p3e-cf="poles">{[1, 2].concat(sys.phases === 3 ? [3] : []).map((p) => <option key={p} value={p}>{p}-pole ({p === 1 ? sys.ln : sys.ll} V)</option>)}</select></label>
          <label className="p3e-f">Type<select className="p3e-in" value={f.protection} onChange={(e) => on({ protection: e.target.value })} data-p3e-cf="protection">{Object.entries(N.PROTECTION).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        </div>
        <p className="p3e-mut">Wire: {N.wireFor(f.amps)} AWG copper for {f.amps} A ({model.settings.occupancy === 'commercial' ? 'THHN in conduit' : 'NM-B'})</p>
        <button type="button" className="p3d-btn pri" onClick={create} data-p3e-mkckt>Make circuit</button>
      </section>
      {model.circuits.map((c) => <CircuitCard key={c.id} model={model} c={c} ui={ui} geo={geo} />)}
    </div>
  );
}
function CircuitCard({ model, c, ui, geo }) {
  const p = N.byId(model.panels, c.panelId), w = N.circuitWire(model, c), run = N.runPath(model, c, geo);
  const va = N.circuitVA(model, c), volts = N.circuitVolts(model, c), W = N.circuitWarnings(model, c, geo.rooms);
  const set = (patch) => elec.edit((m) => { const x = N.byId(m.circuits, c.id); if (x) Object.assign(x, patch); });
  const on = ui.activeCircuit === c.id;
  return (
    <section className={'p3e-card' + (on ? ' on' : '')} style={{ borderLeft: '5px solid ' + ckColor(model, c.id) }} data-p3e-ckt={c.id}>
      <h3>{c.desc || 'Circuit'} <small className="p3e-mut">· {p ? p.name : '—'}</small></h3>
      <p><b data-p3e-breaker>{N.breakerLabel(c)}</b> · <span data-p3e-wire>{w.text}</span></p>
      <p className="p3e-mut"><span data-p3e-len>{run.lengthM ? Math.round(N.feet(run.lengthM) * 10) / 10 + ' ft run' : 'no run yet'}</span> · {fmt(va)} VA · {(va / volts).toFixed(1)} A of {c.amps} A ({Math.round((va / (c.amps * volts)) * 100)} %)</p>
      {W.map((x, i) => <p key={i} className={'p3e-w ' + x.level} data-p3e-cwarn={x.code}>{x.text}</p>)}
      {c.kind !== 'feeder' ? (
        <>
          <ol className="p3e-devs">{c.deviceIds.map((id) => { const d = N.byId(model.devices, id); if (!d) return null; const rm = N.deviceRoom(d, geo.rooms); return <li key={id}>{N.DEVICE_TYPES[d.type].label}{rm ? ' · ' + rm.name : ''} · {d.va} VA <button type="button" className="p3e-x" aria-label="Take off this circuit" onClick={() => set({ deviceIds: c.deviceIds.filter((x) => x !== id) })}>✕</button></li>; })}</ol>
          <div className="p3e-row3">
            <label className="p3e-f">Breaker<select className="p3e-in" value={c.amps} onChange={(e) => set({ amps: +e.target.value })}>{N.BREAKER_AMPS.map((a) => <option key={a} value={a}>{a} A</option>)}</select></label>
            <label className="p3e-f">Poles<select className="p3e-in" value={c.poles} onChange={(e) => set({ poles: +e.target.value })}>{[1, 2].concat(N.systemOf(p).phases === 3 ? [3] : []).map((x) => <option key={x} value={x}>{x}-pole</option>)}</select></label>
            <label className="p3e-f">Type<select className="p3e-in" value={c.protection} onChange={(e) => set({ protection: e.target.value })} data-p3e-cset="protection">{Object.entries(N.PROTECTION).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          </div>
          <div className="p3e-btns">
            <button type="button" className={'p3d-btn' + (on && ui.tool === 'assign' ? ' pri' : '')} onClick={() => elec.setUi({ activeCircuit: c.id, tool: 'assign', tab: 'plan', msg: 'Click devices to put them on ' + ckName(c) + ' (click again to take one off).' })} data-p3e-assign={c.id}>🔗 Assign devices</button>
            <label className="p3e-chk"><input type="checkbox" checked={!!c.continuous} onChange={(e) => set({ continuous: e.target.checked })} /> Continuous load</label>
            <button type="button" className="p3d-btn" onClick={() => { elec.edit((m) => { m.circuits = m.circuits.filter((x) => x.id !== c.id); }); if (on) elec.setUi({ activeCircuit: null, tool: 'select' }); }} data-p3e-delckt={c.id}>Delete circuit</button>
          </div>
        </>
      ) : <p className="p3e-mut">Feeds {(N.byId(model.panels, c.feeds) || {}).name || 'a subpanel'} — its load is that panel's whole load.</p>}
    </section>
  );
}

/* ================================================================== Schedule (printable) */
function ScheduleTab({ model, ui }) {
  const [pid, setPid] = useState('');
  const id = pid || (model.panels[0] && model.panels[0].id) || '';
  if (!id) return <p className="p3e-mut">Add a panel first.</p>;
  const s = N.schedule(model, id), grid = N.scheduleGrid(s), p = s.panel, sys = N.systemOf(p);
  const cell = (side) => {
    if (!side.at) return <><td className="p3e-sp">{side.space}</td><td colSpan="5" className="p3e-mut">spare / space</td></>;
    const r = side.at.row, first = side.at.first;
    return <><td className="p3e-sp">{side.space}</td>{first ? <><td>{r.circuit.desc || 'Circuit'}</td><td>{r.circuit.amps}/{r.circuit.poles}P{r.circuit.protection !== 'std' ? ' ' + r.circuit.protection : ''}</td><td>{r.wire.awg} AWG</td><td className="num">{fmt(r.va / r.spaces.length)}</td><td>{r.legs[side.at.k]}</td></> : <><td className="p3e-mut" colSpan="3">↑ {r.circuit.desc || 'same breaker'}</td><td className="num">{fmt(r.va / r.spaces.length)}</td><td>{r.legs[side.at.k]}</td></>}</>;
  };
  return (
    <div>
      <div className="p3e-btns noprint">
        <select className="p3e-in" value={id} onChange={(e) => setPid(e.target.value)} aria-label="Panel">{model.panels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button type="button" className="p3d-btn" onClick={() => { document.body.classList.add('p3e-printing'); try { window.print(); } finally { setTimeout(() => document.body.classList.remove('p3e-printing'), 500); } }} data-p3e-print>🖨 Print / save as PDF</button>
      </div>
      <div className="p3e-printable" data-p3e-schedule={id}>
        <h2>Panel schedule — {p.name}</h2>
        <p className="p3e-mut">{N.panelLabel(p)} · {s.used} of {p.spaces} spaces · {fmt(s.totalVA)} VA connected</p>
        {s.warnings.map((w, i) => <p key={i} className={'p3e-w ' + w.level} data-p3e-swarn={w.code}>{w.text}</p>)}
        <table className="p3e-sched">
          <thead><tr><th>#</th><th>Circuit</th><th>Brkr</th><th>Wire</th><th>VA</th><th>Leg</th><th>#</th><th>Circuit</th><th>Brkr</th><th>Wire</th><th>VA</th><th>Leg</th></tr></thead>
          <tbody>{grid.map((g) => <tr key={g.row} data-p3e-row={g.row}>{cell(g.left)}{cell(g.right)}</tr>)}</tbody>
        </table>
        <table className="p3e-legs"><tbody><tr>{sys.legs.map((l) => <td key={l} data-p3e-leg={l}><b>Leg {l}</b>: {fmt(s.legs[l])} VA · {s.legAmps[l].toFixed(1)} A</td>)}<td>Imbalance {s.imbalancePct} %</td></tr></tbody></table>
        <p className="p3e-disc">{N.DISCLAIMER}</p>
      </div>
    </div>
  );
}

/* ================================================================== Load calc */
function CalcTab({ model, geo }) {
  const r = N.loadCalc(model, geo.rooms), occ = model.settings.occupancy;
  return (
    <div className="p3e-printable" data-p3e-calc>
      <p className="p3e-disc big" data-p3e-disclaimer>{N.DISCLAIMER}</p>
      <div className="p3e-row3 noprint">
        <label className="p3e-f">Building<select className="p3e-in" value={occ} onChange={(e) => elec.edit((m) => { m.settings.occupancy = e.target.value; })} data-p3e-occ><option value="residential">Residential (dwelling)</option><option value="commercial">Commercial</option></select></label>
        {occ !== 'commercial' ? <label className="p3e-f">Method<select className="p3e-in" value={model.settings.method} onChange={(e) => elec.edit((m) => { m.settings.method = e.target.value; })} data-p3e-method><option value="standard">NEC 220 standard</option><option value="optional">NEC 220.82 optional</option></select></label>
          : <label className="p3e-f">Equipment demand %<input className="p3e-in" type="number" min="0" max="100" value={model.settings.demandPct} onChange={(e) => elec.edit((m) => { m.settings.demandPct = +e.target.value; })} /></label>}
      </div>
      <h2>{r.title}</h2>
      {r.inputs ? <p className="p3e-mut">Living area from the model's rooms: <b data-p3e-sqft>{fmt(r.inputs.sqft)}</b> sq ft ({r.inputs.rooms.map((x) => x.name + ' ' + fmt(x.sqft)).join(', ') || 'no closed rooms drawn yet'}). Garages, porches and unfinished spaces are left out.</p> : null}
      <table className="p3e-calc"><thead><tr><th>NEC</th><th>Step</th><th className="num">VA</th></tr></thead>
        <tbody>{r.steps.map((s, i) => <tr key={i} className={s.demand ? 'dem' : ''}><td>{s.ref}</td><td>{s.what}</td><td className="num">{fmt(s.va)}</td></tr>)}</tbody>
        <tfoot><tr><td></td><td><b>Calculated load</b></td><td className="num"><b data-p3e-total>{fmt(r.totalVA)}</b></td></tr>
          <tr><td></td><td>{r.note}</td><td className="num"><b data-p3e-amps>{r.amps}</b> A</td></tr></tfoot></table>
      <p className="p3e-result" data-p3e-service>Suggested service and panel: <b>{r.service ? r.service + ' A' : 'over 400 A — engineered service'}</b></p>
      <p className="p3e-disc">{r.disclaimer} Not stamped engineering.</p>
    </div>
  );
}

/* ================================================================== Quantities + Send to estimate */
function QtyTab({ model, geo }) {
  const q = N.quantities(model, geo), h = model.handoff;
  const send = () => {
    const pay = N.handoff(model, geo, new Date().toISOString());
    elec.edit((m) => { m.handoff = pay; });
    elec.setUi({ msg: 'Sent: ' + pay.lines.length + ' lines saved with this model. In the CRM, open the job\'s 📐 PlanBuilder and press "⚡ Electrical → estimate" to add them to the job\'s estimate (prices come from its price book).' });
    try { if (window.parent !== window) window.parent.postMessage({ gcPascal3d: 'elec-handoff' }, location.origin); } catch (e) { /* ignore */ }
  };
  return (
    <div className="p3e-printable" data-p3e-qty>
      <p className="p3e-mut">Counts and lengths from what is drawn — nothing added. Wire = each circuit's measured run + the allowance. No prices here: the estimate's own price book prices them.</p>
      <label className="p3e-f noprint" style={{ maxWidth: 200 }}>Wire allowance %<input className="p3e-in" type="number" min="0" max="100" value={model.settings.allowancePct} onChange={(e) => elec.edit((m) => { m.settings.allowancePct = Math.max(0, +e.target.value || 0); })} data-p3e-allow /></label>
      <table className="p3e-calc"><thead><tr><th>Group</th><th>Item</th><th className="num">Qty</th><th>Unit</th></tr></thead>
        <tbody>{q.lines.map((l) => <tr key={l.key} data-p3e-qline={l.key}><td>{l.group}</td><td>{l.desc}</td><td className="num">{l.qty}</td><td>{l.unit}</td></tr>)}</tbody></table>
      {!q.lines.length ? <p className="p3e-mut">Nothing drawn yet.</p> : null}
      <div className="p3e-btns noprint">
        <button type="button" className="p3d-btn pri" onClick={send} disabled={!q.lines.length} data-p3e-send>📤 Send to estimate</button>
        {h ? <span className="p3e-mut" data-p3e-sent>Last sent {new Date(h.at).toLocaleString('en-US')} · {h.lines.length} lines</span> : null}
      </div>
    </div>
  );
}

/* ================================================================== hooks for the automated check and support */
function useTestHooks(geo) {
  const g = useRef(geo); g.current = geo;
  useEffect(() => {
    window.__p3dElec = {
      model: () => elec.get(),
      ui: () => elec.ui(),
      open: (tab) => elec.setUi({ open: true, tab: tab || 'plan' }),
      geo: () => ({ levels: g.current.levels.map((l) => l.id), walls: g.current.walls.map((w) => ({ id: w.id, start: w.start, end: w.end, level: w.parentId })), rooms: g.current.rooms.map((r) => ({ name: r.name, kind: r.kind, sqft: r.sqft, polygon: r.polygon })) }),
      planPoint: (x, z) => {
        const svg = document.querySelector('[data-p3e-plan]'); if (!svg) return null;
        const p = svg.createSVGPoint(); p.x = x; p.y = z; const m = svg.getScreenCTM(); if (!m) return null;
        const q = p.matrixTransform(m); return { x: q.x, y: q.y };
      },
      warnings: () => N.allWarnings(elec.get(), g.current.rooms),
      schedule: (pid) => { const s = N.schedule(elec.get(), pid); return { rows: s.rows.map((r) => ({ id: r.circuit.id, desc: r.circuit.desc, spaces: r.spaces, legs: r.legs, va: r.va, wire: r.wire })), legs: s.legs, used: s.used, free: s.free, warnings: s.warnings }; },
      calc: () => N.loadCalc(elec.get(), g.current.rooms),
      quantities: () => N.quantities(elec.get(), g.current),
      runs: () => elec.get().circuits.map((c) => ({ id: c.id, desc: c.desc, ft: N.feet(N.runPath(elec.get(), c, g.current).lengthM) })),
    };
  }, []);
}
