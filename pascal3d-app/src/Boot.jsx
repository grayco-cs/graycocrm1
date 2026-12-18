// patch PASCAL3D: the light first screen — who is signed in, can this browser draw 3D, is this person allowed — before the 3D
// editor (the big download) is fetched. Someone refused never downloads it.
import { lazy, Suspense, useEffect, useState } from 'react';
import { api, session } from './api.js';
import { About } from './About.jsx';

const EditorHost = lazy(() => import('./EditorHost.jsx'));

function params() {
  try { const q = new URLSearchParams(location.search); return { id: (q.get('id') || '').trim(), name: (q.get('name') || '').trim().slice(0, 160) }; } catch (e) { return { id: '', name: '' }; }
}
export function can3D() {
  const gpu = typeof navigator !== 'undefined' && !!navigator.gpu;
  let gl = false;
  try { const c = document.createElement('canvas'); gl = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { gl = false; }
  return { gpu, gl, ok: gpu || gl };
}
export const isPhone = () => { try { return matchMedia('(max-width: 760px)').matches || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600); } catch (e) { return false; } };
const inCrm = () => { try { return window.parent !== window && !!window.parent._crm; } catch (e) { return false; } };
export function close() {
  try { if (window.parent !== window) { window.parent.postMessage({ gcPascal3d: 'close' }, location.origin); return; } } catch (e) { /* ignore */ }
  location.href = '/';
}

function Msg({ title, children, kind }) {
  return <div className="p3d-msg" data-p3d-msg={kind || 'info'}><div className="p3d-card"><h1>{title}</h1>{children}</div></div>;
}

export function Boot() {
  const { id, name } = params();
  const [st, setSt] = useState({ phase: 'check' });
  const [save, setSave] = useState({ kind: 'mut', text: 'Opening…' });
  const [about, setAbout] = useState(false);
  const [jobName, setJobName] = useState(name);

  useEffect(() => {
    let off = false;
    (async () => {
      if (!id) return setSt({ phase: 'noid' });
      if (!session()) return setSt({ phase: 'signin' });
      const g = can3D(); window.__p3dGfx = g;
      if (!g.ok) return setSt({ phase: 'no3d' });
      const r = await api('load', { id });
      if (off) return;
      if (r.status === 401 || r.status === 403) return setSt({ phase: 'refused', why: r.error || 'Not allowed.' });
      if (!r.ok) return setSt({ phase: 'error', why: r.error || 'The model could not be opened.' });
      if (!name && r.name) setJobName(r.name);
      setSt({ phase: 'open', loaded: r });
    })();
    return () => { off = true; };
  }, []);

  const phone = isPhone();
  return (
    <div className="p3d-shell">
      <div className="p3d-bar">
        <b>🧊 3D model</b>
        <span className="p3d-job" data-p3d-job>{jobName || id}</span>
        <span className="p3d-sp" />
        {st.phase === 'open' ? <span className={'p3d-pill ' + save.kind} data-p3d-save={save.kind} role="status" aria-live="polite">{save.text}</span> : null}
        {st.phase === 'open' ? <button type="button" className="p3d-btn" onClick={() => window.dispatchEvent(new CustomEvent('p3d:layers'))} data-p3d-layers title="Plan sets and pictures under the model: layers on any level, opacity, lock, align, scale">🗂 Layers</button> : null}
        {st.phase === 'open' ? <button type="button" className="p3d-btn" onClick={() => window.dispatchEvent(new CustomEvent('p3d:specs'))} data-p3d-specs title="Building (levels, grid, storefront, wall types, roofs), finish specs, schedules, quantities and reading the specs from the plans">🎨 Specs</button> : null}
        {st.phase === 'open' ? <button type="button" className="p3d-btn" onClick={() => window.dispatchEvent(new CustomEvent('p3d:elec'))} data-p3d-elec title="Panels, devices, circuits, panel schedule, load calc and quantities">⚡ Electrical</button> : null}
        <button type="button" className="p3d-btn" onClick={() => setAbout(true)} data-p3d-about>About</button>
        <button type="button" className="p3d-btn" onClick={close} data-p3d-close>{inCrm() ? 'Close' : 'Back to the CRM'}</button>
      </div>
      {st.phase === 'open' && phone ? <div className="p3d-note" data-p3d-phone>On a phone you can look around the model. Drawing and editing work best on a computer.</div> : null}
      <div className="p3d-stage">
        {st.phase === 'check' ? <Msg title="Opening the 3D model…"><p>Checking your sign-in.</p></Msg> : null}
        {st.phase === 'noid' ? <Msg title="Which job?" kind="noid"><p>Open the 3D model from a lead's or job's 📐 PlanBuilder in the CRM.</p></Msg> : null}
        {st.phase === 'signin' ? <Msg title="Sign in to the CRM first" kind="signin"><p>The 3D model uses your GrayCo CRM sign-in. Sign in to the CRM, then open it again from the job's PlanBuilder.</p><a className="p3d-btn pri" href="/">Open the CRM</a></Msg> : null}
        {st.phase === 'refused' ? <Msg title="Not available for this sign-in" kind="refused"><p data-p3d-why>{st.why}</p></Msg> : null}
        {st.phase === 'no3d' ? <Msg title="This browser can't show 3D" kind="no3d"><p>The 3D model needs WebGPU or WebGL, which this browser or computer has turned off or does not have. Try an up-to-date Chrome, Edge or Safari, or turn on hardware acceleration in the browser's settings.</p></Msg> : null}
        {st.phase === 'error' ? <Msg title="The 3D model could not be opened" kind="error"><p>{st.why}</p><button type="button" className="p3d-btn pri" onClick={() => location.reload()}>Try again</button></Msg> : null}
        {st.phase === 'open' ? (
          <Suspense fallback={<Msg title="Loading the 3D editor…"><p>The first time takes a few seconds.</p></Msg>}>
            <EditorHost id={id} name={jobName || id} loaded={st.loaded} onStatus={setSave} onName={setJobName} phone={phone} />
          </Suspense>
        ) : null}
      </div>
      {about ? <About onClose={() => setAbout(false)} /> : null}
    </div>
  );
}
