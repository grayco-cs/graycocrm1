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
/* patch P3DELEC: the ⚡ Electrical layer — saved inside this job's scene as "gcElectrical" (same save, same version archive) */
import { elec } from './elec/store.js';
import { ElecDrawer } from './elec/ElecPanel.jsx';
import { Elec3D } from './elec/Elec3D.jsx';
/* patch P3DLAYERS: 🗂 Plan layers — saved inside the scene as "gcLayers"; each sheet is a Pascal guide underlay on a level */
import { layers, prefetch } from './specs/layersStore.js';
import { LayersDrawer } from './specs/LayersPanel.jsx';
/* patch P3DSPECS: 🎨 Specs — the finish library + spec records, saved inside the scene as "gcSpecs"; the colours go on Pascal's surfaces */
import { specs, sync3d } from './specs/specsStore.js';
import { SpecsDrawer } from './specs/SpecsPanel.jsx';

/* the scene as saved: Pascal's graph + GrayCo's layers (electrical, plan layers); an older scene simply has none of them */
const EXTRA = ['gcElectrical', 'gcLayers', 'gcSpecs'];
function splitScene(text) {
  let j = null; try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { j = null; }
  if (!j || typeof j !== 'object') return { graph: null, electrical: null, layers: null, specs: null };
  const graph = Object.assign({}, j); EXTRA.forEach((k) => { delete graph[k]; });
  return { graph, electrical: j.gcElectrical || null, layers: j.gcLayers || null, specs: j.gcSpecs || null };
}
function loadExtras(sp) { elec.load(sp.electrical); layers.load(sp.layers); specs.load(sp.specs); }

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
  const opened = useRef(null);
  if (!opened.current) { opened.current = splitScene(loaded.scene); loadExtras(opened.current); }
  const lastGraph = useRef(opened.current.graph);
  const withElec = (graph) => JSON.stringify(Object.assign({}, graph, { gcElectrical: elec.get(), gcLayers: layers.get(), gcSpecs: specs.get() }));

  /* the sheet pictures are put in this browser's store before the editor draws its underlays (one signed link each, once) */
  useEffect(() => { Promise.all([ready(), prefetch(layers.get(), id).catch(() => null)]).then(() => setOk(true), (e) => setErr(String((e && e.message) || e))); }, []);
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
      if (l.ok && l.scene) { rev.current = l.rev; try { const sp = splitScene(l.scene); lastGraph.current = sp.graph; applySceneGraphToEditor(sp.graph); loadExtras(sp); sync3d(); } catch (e) { /* ignore */ } }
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
    lastGraph.current = graph;
    q.current.pending = { json: withElec(graph), at: new Date().toISOString(), count: Object.keys(graph.nodes).length };
    await flush();
  }, [flush]);

  const handleLoad = useCallback(async () => opened.current.graph, []);

  /* an electrical / layers edit saves the scene too (Pascal's autosave only sees its own changes); a short pause gathers quick edits */
  useEffect(() => {
    let t = 0;
    const onEdit = () => {
      clearTimeout(t);
      say('warn', 'Saving…');
      t = setTimeout(() => {
        const s = useScene.getState();
        const graph = lastGraph.current || { nodes: s.nodes, rootNodeIds: s.rootNodeIds };
        if (!graph || !graph.nodes) return;
        q.current.pending = { json: withElec(graph), at: new Date().toISOString(), count: Object.keys(graph.nodes).length };
        flush();
      }, 500);
    };
    elec.onEdit(onEdit); layers.onEdit(onEdit); specs.onEdit(onEdit);
    /* one drawer at a time on the right */
    const toggle = () => { layers.setUi({ open: false }); specs.setUi({ open: false }); elec.setUi((u) => ({ open: !u.open })); };
    const toggleL = () => { elec.setUi({ open: false }); specs.setUi({ open: false }); layers.setUi((u) => ({ open: !u.open })); };
    const toggleS = () => { elec.setUi({ open: false }); layers.setUi({ open: false }); specs.setUi((u) => ({ open: !u.open })); };
    window.addEventListener('p3d:elec', toggle); window.addEventListener('p3d:layers', toggleL); window.addEventListener('p3d:specs', toggleS);
    return () => { elec.onEdit(null); layers.onEdit(null); specs.onEdit(null); clearTimeout(t); window.removeEventListener('p3d:elec', toggle); window.removeEventListener('p3d:layers', toggleL); window.removeEventListener('p3d:specs', toggleS); };
  }, [flush]);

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
        viewerSceneSlot={<Elec3D />}
      />
      <ElecDrawer />
      <LayersDrawer jobId={id} />
      <SpecsDrawer jobId={id} />
    </div>
  );
}
