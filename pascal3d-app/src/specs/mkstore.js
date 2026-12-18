// patch P3DLAYERS: one small store per GrayCo layer that is saved inside the job's scene (the same pattern as the ⚡ Electrical
// store): load() takes the saved value (or none for an older scene), edit() changes it and asks the page to save.
import { useSyncExternalStore } from 'react';

export function makeStore(normalize, uiStart) {
  let model = normalize(null);
  let ui = Object.assign({}, uiStart || {});
  const subs = new Set();
  let onEdit = null;
  const emit = () => subs.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
  const st = {
    get: () => model,
    ui: () => ui,
    load(m) { model = normalize(m); emit(); },
    edit(fn) {
      const next = JSON.parse(JSON.stringify(model));
      const r = fn(next);
      model = normalize(r && typeof r === 'object' && r.v ? r : next);
      emit();
      if (onEdit) onEdit(model);
    },
    setUi(patch) { ui = Object.assign({}, ui, typeof patch === 'function' ? patch(ui) : patch); emit(); },
    onEdit(f) { onEdit = f; },
    subscribe(f) { subs.add(f); return () => subs.delete(f); },
  };
  st.use = () => useSyncExternalStore(st.subscribe, st.get, st.get);
  st.useUi = () => useSyncExternalStore(st.subscribe, st.ui, st.ui);
  return st;
}
