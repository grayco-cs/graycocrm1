// patch PASCAL3D: Pascal's editor for one lead / job. Loads the saved model (or starts one from the job's PlanBuilder plan, or an
// empty scene with the job's name), autosaves every change to /.netlify/functions/pascal3d (newest wins, the replaced copy is
// archived, the last 10 kept) and shows "All saved".
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadPlugin, useScene } from '@pascal-app/core';
import { builtinPlugin } from '@pascal-app/nodes';
import { configureViewer } from '@pascal-app/viewer';
import { Editor, applySceneGraphToEditor, useSidebarStore } from '@pascal-app/editor';
import { CATALOG_ITEMS } from '@pascal-app/editor/catalog';
import { api } from './api.js';
import { findPlan, planToScene } from './fromPlan.mjs';
import { applyPlan, addOneWall, wallsNow, levelIds } from './apply.js';

/* everything Pascal would fetch comes from our own site (or is not fetched at all) */
configureViewer({
  assetsBaseUrl: '/pascal3d/a',
  storageUrl: '',
  sfxBaseUrl: '/pascal3d/sfx',
  iconsBaseUrl: '/pascal3d/icons',
  decoders: { dracoPath: '/pascal3d/decoders/draco/', basisPath: '/pascal3d/decoders/basis/' },
});
/* Pascal's furniture catalog lives on Pascal's own storage and is not licensed for us to copy: only the built-in drawn pieces
   (kitchen cabinets and other tools) stay in the Items list */
for (let i = CATALOG_ITEMS.length - 1; i >= 0; i--) { const it = CATALOG_ITEMS[i]; if (!it.tool) CATALOG_ITEMS.splice(i, 1); }

let pluginP = null;
const ready = () => pluginP || (pluginP = Promise.resolve(loadPlugin(builtinPlugin)));

export default function EditorHost({ id, name, loaded, onStatus, phone }) {
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState('');
  const rev = useRef(+loaded.rev || 0);
  const q = useRef({ pending: null, busy: false, timer: 0 });
  const conv = useRef(null);
  const status = useRef({ kind: 'mut', text: 'Opening…' });
  const say = (kind, text) => { status.current = { kind, text }; onStatus({ kind, text }); };

  useEffect(() => { ready().then(() => setOk(true), (e) => setErr(String((e && e.message) || e))); }, []);
  /* on a phone the model gets the screen: Pascal's side panel starts folded away */
  useEffect(() => { if (phone) { try { useSidebarStore.getState().setIsCollapsed(true); } catch (e) { /* ignore */ } } }, [phone, ok]);

  const flush = useCallback(async () => {
    const Q = q.current;
    if (Q.busy || !Q.pending) return;
    const item = Q.pending; Q.pending = null; Q.busy = true;
    say('warn', 'Saving…');
    const r = await api('save', { id, scene: item.json, baseRev: rev.current, editedAt: item.at, name });
    Q.busy = false;
    if (r.ok) {
      rev.current = r.rev;
      if (!Q.pending) say('', '✓ All saved');
    } else if (r.status === 409) {
      const l = await api('load', { id });
      if (l.ok && l.scene) { rev.current = l.rev; try { applySceneGraphToEditor(JSON.parse(l.scene)); } catch (e) { /* ignore */ } }
      Q.pending = null;
      say('warn', 'A newer copy was opened');
      return;
    } else if (r.status === 401 || r.status === 403) {
      Q.pending = Q.pending || item;
      say('bad', 'Not saved — sign in to the CRM again');
      return;
    } else {
      Q.pending = Q.pending || item;
      say('bad', 'Not saved yet — trying again');
      clearTimeout(Q.timer); Q.timer = setTimeout(flush, 5000);
      return;
    }
    if (Q.pending) flush();
  }, [id, name]);

  /* Pascal's autosave hands over the whole scene graph (debounced) after every change */
  const handleSave = useCallback(async (graph) => {
    if (!graph || !graph.nodes) return;
    q.current.pending = { json: JSON.stringify(graph), at: new Date().toISOString(), count: Object.keys(graph.nodes).length };
    await flush();
  }, [flush]);

  const handleLoad = useCallback(async () => {
    if (!loaded.scene) return null;
    try { return JSON.parse(loaded.scene); } catch (e) { return null; }
  }, []);

  /* a new model: start it from the PlanBuilder plan once the editor's empty scene is there */
  useEffect(() => {
    if (!ok) return;
    if (loaded.scene) { say('', '✓ All saved'); return; }
    let n = 0, off = false;
    const t = setInterval(async () => {
      if (off) return;
      if (!levelIds().length && ++n < 150) return;
      clearInterval(t);
      let plan = null; try { plan = await findPlan(id); } catch (e) { plan = null; }
      const c = plan ? planToScene(plan) : null;
      if (c) {
        const done = applyPlan(c);
        conv.current = Object.assign({ from: 'plan', planName: c.name }, done);
        say('warn', 'Started from the PlanBuilder plan — saving…');
      } else {
        conv.current = { from: plan ? 'plan-not-usable' : 'empty' };
        say('mut', plan ? 'Empty model (the plan has no measured walls yet)' : 'Empty model — not saved until you draw');
      }
    }, 200);
    return () => { off = true; clearInterval(t); };
  }, [ok]);

  /* hooks for the automated check (tools/tests/test_PASCAL3D.mjs) and for support */
  useEffect(() => {
    window.__p3d = {
      rev: () => rev.current,
      status: () => status.current,
      saving: () => !!(q.current.busy || q.current.pending),
      conversion: () => conv.current,
      walls: () => wallsNow(),
      addWall: (a, b, h) => addOneWall(a, b, h),
      nodeCount: () => Object.keys(useScene.getState().nodes || {}).length,
    };
  }, []);

  if (err) return <div className="p3d-msg" data-p3d-msg="error"><div className="p3d-card"><h1>The 3D editor could not start</h1><p>{err}</p></div></div>;
  if (!ok) return <div className="p3d-msg"><div className="p3d-card"><h1>Loading the 3D editor…</h1></div></div>;
  return (
    <div style={{ position: 'absolute', inset: 0 }} data-p3d-editor>
      <Editor
        projectId={'gc-' + id}
        projectName={name}
        onLoad={handleLoad}
        onSave={handleSave}
        guardAgainstSceneWipe
        layoutVersion="v1"
      />
    </div>
  );
}
