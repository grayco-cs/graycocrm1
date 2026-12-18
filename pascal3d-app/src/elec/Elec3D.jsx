// patch P3DELEC: the ⚡ Electrical layer inside the 3D scene (Pascal's viewerSceneSlot): each panel as a box on its wall, each
// device as a small box (wall) or disc (ceiling), each circuit's run as a line up into the ceiling and down to its devices.
// Shown while "Show in 3D" is on. Read-only here; editing is in the Electrical drawer.
import { useMemo } from 'react';
import * as THREE from 'three';
import { useElec, useElecUi } from './store.js';
import { useGeo } from './ElecPanel.jsx';
import * as N from './nec.mjs';

const COLORS = ['#0e7490', '#c2410c', '#7c3aed', '#15803d', '#be123c', '#b45309', '#db2777', '#0891b2', '#4d7c0f', '#9333ea'];
const GROUP_COLOR = { Receptacles: '#f5f5f4', Switches: '#e7e5e4', Lighting: '#fef9c3', 'Life safety': '#fecaca', 'Appliance points': '#fed7aa' };

function wallAngle(geo, wallId) {
  const w = geo.walls.find((x) => x.id === wallId); if (!w) return 0;
  return -Math.atan2(w.end[1] - w.start[1], w.end[0] - w.start[0]);
}
function Run({ points, color }) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const arr = []; for (let i = 1; i < points.length; i++) arr.push(...points[i - 1], ...points[i]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g;
  }, [points]);
  return <lineSegments geometry={geom} renderOrder={10}><lineBasicMaterial color={color} depthTest={false} transparent opacity={0.95} /></lineSegments>;
}

export function Elec3D() {
  const model = useElec(), ui = useElecUi(), geo = useGeo();
  if (!ui.layer) return null;
  return (
    <group name="grayco-electrical" userData={{ grayco: 'electrical' }}>
      {model.panels.map((p) => {
        const y = geo.base(p.levelId) + (+p.h || 60) * N.IN;
        return <mesh key={p.id} position={[p.pos[0], y, p.pos[1]]} rotation={[0, wallAngle(geo, p.wallId), 0]}>
          <boxGeometry args={[14.25 * N.IN, 30 * N.IN, 4 * N.IN]} /><meshStandardMaterial color={p.kind === 'sub' ? '#d6d3d1' : '#a8a29e'} metalness={0.3} roughness={0.6} />
        </mesh>;
      })}
      {model.devices.map((d) => {
        const T = N.DEVICE_TYPES[d.type], c = N.circuitOf(model, d.id);
        const col = c ? COLORS[model.circuits.indexOf(c) % COLORS.length] : GROUP_COLOR[T.group];
        if (T.mount === 'ceiling') {
          const y = geo.base(d.levelId) + geo.ceiling(d.levelId) - 0.02;
          return <mesh key={d.id} position={[d.pos[0], y, d.pos[1]]}><cylinderGeometry args={[T.light ? 0.1 : 0.07, T.light ? 0.1 : 0.07, 0.04, 20]} /><meshStandardMaterial color={col} emissive={T.light ? '#fde68a' : '#000000'} emissiveIntensity={T.light ? 0.4 : 0} /></mesh>;
        }
        const big = T.dedicated || T.volts === 240;
        return <mesh key={d.id} position={[d.pos[0], geo.base(d.levelId) + (+d.h || 0) * N.IN, d.pos[1]]} rotation={[0, wallAngle(geo, d.wallId), 0]}>
          <boxGeometry args={[big ? 6 * N.IN : 3 * N.IN, big ? 6 * N.IN : 4.5 * N.IN, 1.2 * N.IN]} /><meshStandardMaterial color={col} />
        </mesh>;
      })}
      {model.circuits.map((c, i) => {
        const run = N.runPath(model, c, geo); if (run.points.length < 2) return null;
        return <Run key={c.id + ':' + run.points.length + ':' + Math.round(run.lengthM * 100)} points={run.points} color={COLORS[i % COLORS.length]} />;
      })}
    </group>
  );
}
