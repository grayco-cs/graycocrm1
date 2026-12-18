// patch P3DSPECREAD: 📖 Read specs — asks the server (op "specRead", staff only by role) to read this job's plan sets (the 🗂 Layers
// uploads), its bid job's files and trade scopes, and shows each proposal with its source (file, sheet / page, line) and 🔵 stated /
// 🟡 derived; conflicts and unmatched rooms / tags / doors are flagged, never guessed. Apply one / apply all / skip / undo: applied
// values go into the spec records and the 3D colours follow. Nothing here has a price.
import { api } from '../api.js';
import { layers } from './layersStore.js';
import { specs, geoNow, applyProposals, applyAll, skip, undo, editSpecs } from './specsStore.js';
import { useGeo, say } from './SpecsPanel.jsx';

/* ------------------------------------------------------------------ Read specs → review → apply */
const VLABEL = { manufacturer: 'Mfr', product: 'Product', colorName: 'Color', colorCode: 'Code', hex: 'Hex', sheen: 'Sheen', csi: 'CSI', floor: 'Floor', base: 'Base', wallN: 'N', wallS: 'S', wallE: 'E', wallW: 'W', ceiling: 'Ceiling', height: 'Clg ht', number: 'No.', mark: 'Mark', size: 'Size', type: 'Type', material: 'Material', frame: 'Frame', hardware: 'Hardware', tag: 'Finish' };
function srcText(s) { return [s.file, s.sheet, s.page ? 'p. ' + s.page : ''].filter(Boolean).join(' · ') + (s.line ? ' — "' + s.line + '"' : ''); }
async function runRead(jobId) {
  const geo = geoNow(); const m = specs.get();
  const model = {
    rooms: geo.rooms.map((r) => ({ id: r.id, name: r.name, number: r.number })),
    doors: geo.openings.filter((o) => o.kind === 'door').map((o) => ({ id: o.id, mark: (m.specs['door:' + o.id] || {}).mark || '' })),
    windows: geo.openings.filter((o) => o.kind === 'window').map((o) => ({ id: o.id, mark: (m.specs['window:' + o.id] || {}).mark || '' })),
  };
  const uploads = layers.get().uploads.map((u) => u.id);
  specs.setUi({ busy: 'Reading the plan sets, the bid job\'s specs and the trade scopes…', msg: '' });
  const r = await api('specRead', { id: jobId, uploads, model });
  if (!r.ok) { specs.setUi({ busy: '', msg: r.error || 'The specs could not be read.' }); return; }
  specs.setUi({ skipped: {}, undo: [] });
  editSpecs((x) => { x.review = { at: new Date().toISOString(), ai: r.ai || '', read: r.read || [], proposals: r.proposals || [], flags: r.flags || [], applied: {} }; });
  specs.setUi({ busy: '', msg: (r.proposals || []).length + ' proposals, ' + (r.flags || []).length + ' to check — nothing is applied until you say so.' });
}
function targetName(t, geo, model) {
  const [kind, id] = t.split(':');
  if (kind === 'finish') return 'Finish ' + id;
  if (kind === 'room') { const r = geo.rooms.find((x) => x.id === id); return 'Room ' + (r ? [r.number, r.name].filter(Boolean).join(' ') : id); }
  if (kind === 'door' || kind === 'window') return (kind === 'door' ? 'Door ' : 'Window ') + ((model.specs[t] || {}).mark || id);
  if (t === 'default:wall') return 'Walls with no finish (general note)';
  return t;
}
export function Read({ model, ui, jobId }) {
  const geo = useGeo();
  const rv = model.review; const sk = ui.skipped || {};
  return (
    <div className="p3s-sec">
      <p className="p3e-mut">Reads the finish legends and tags, keynotes and general notes, Part 2 spec sections, room finish and door schedules from this job's plan sets (🗂 Layers uploads) and its bid job's files, plus the job's trade scopes. 🔵 stated in a document · 🟡 derived from a note. Conflicts and rooms or tags that do not match are flagged, never guessed. Staff only; no prices.</p>
      <div className="p3l-line">
        <button type="button" className="p3d-btn pri" disabled={!!ui.busy} onClick={() => runRead(jobId)} data-p3s-run>📖 Read specs</button>
        <button type="button" className="p3d-btn" disabled={!rv || !rv.proposals || !rv.proposals.length} onClick={() => { const n = applyAll(); say(n ? 'Applied ' + n + '.' : 'Nothing left to apply.'); }} data-p3s-applyall>✅ Apply all</button>
        <button type="button" className="p3d-btn" disabled={!(ui.undo || []).length} onClick={() => { say(undo() ? 'Undone.' : 'Nothing to undo.'); }} data-p3s-undo>↶ Undo</button>
      </div>
      {ui.busy ? <p className="p3e-mut" data-p3s-busy>{ui.busy}</p> : null}
      {rv ? <p className="p3e-mut" data-p3s-ai>{rv.ai}</p> : null}
      {rv && rv.flags && rv.flags.length ? <div className="p3s-flags"><h3>To check ({rv.flags.length})</h3>
        {rv.flags.map((f, i) => <div key={i} className="p3s-flag" data-p3s-flag={f.kind}>⚠️ {flagText(f)}</div>)}</div> : null}
      {rv && rv.proposals ? <ol className="p3s-props">
        {rv.proposals.map((p) => {
          const done = (rv.applied || {})[p.target], off = sk[p.target];
          return (
            <li key={p.target} className={'p3s-prop' + (done ? ' done' : '') + (off ? ' off' : '')} data-p3s-prop={p.target} data-conf={p.conf}>
              <div><b>{p.conf === 'derived' ? '🟡 derived' : '🔵 stated'} · {targetName(p.target, geo, model)}</b> {p.values && p.values.hex ? <span className="p3s-sw" style={{ background: p.values.hex }} /> : null}</div>
              <div className="p3s-vals">{Object.keys(p.values || {}).map((k) => <span key={k}><i>{VLABEL[k] || k}</i> {p.values[k]}</span>)}</div>
              {(p.src || []).slice(0, 3).map((s, i) => <div key={i} className="p3e-mut p3s-src">{srcText(s)}</div>)}
              <div className="p3l-line">
                {done ? <span className="p3l-badge ok">applied</span> : off ? <button type="button" className="p3d-btn" onClick={() => skip(p.target, false)} data-p3s-unskip={p.target}>Skipped — undo skip</button>
                  : <><button type="button" className="p3d-btn pri" onClick={() => { applyProposals([p.target]); say('Applied ' + targetName(p.target, geo, model) + '.'); }} data-p3s-apply={p.target}>Apply</button><button type="button" className="p3d-btn" onClick={() => skip(p.target)} data-p3s-skip={p.target}>Skip</button></>}
              </div>
            </li>
          );
        })}
      </ol> : null}
    </div>
  );
}
function flagText(f) {
  if (f.kind === 'conflict') return 'conflict: ' + f.tag + ' ' + (VLABEL[f.field] || f.field) + ' — ' + (f.values || []).map((v) => v.v + ' (' + srcText(v.src || {}) + ')').join(' vs ') + '. Left as it is; pick one by typing it.';
  if (f.kind === 'unmatched-row') return 'unmatched: "' + f.text + '" has no match in the model' + (f.src ? ' (' + srcText(f.src) + ')' : '') + '.';
  if (f.kind === 'unmatched-tag') return 'unmatched tag: ' + f.tag + ' is used but not defined in any document read' + (f.src ? ' (' + srcText(f.src) + ')' : '') + '.';
  if (f.kind === 'unmatched-model') return 'unmatched in the model: ' + (f.text || f.target) + '.';
  return f.kind + ': ' + (f.text || '');
}

