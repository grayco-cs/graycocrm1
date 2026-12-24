/* patch PREVIEWFIX (field 12/14: a sub on an Android phone — "It will not do the preview"): the in-page viewer that 📄 Open uses on a
   phone (storage.js openFile → setPageViewer). A PDF or a picture opens in the 📐 plan viewer (/planmeasure.js) in "view" mode:
   pinch-zoom, page through the sheets (only the sheet on screen is drawn, at a phone-sized resolution until they zoom in), ⬇ Download,
   📐 Measure (switches the same file into the takeoff tools, saved like 📐 Open & measure). Nothing opens a new tab. */
import { api } from './auth.js';
import { loadViewer } from './Measure.jsx';

const lang = () => { try { return localStorage.getItem('gc_lang') === 'es' ? 'es' : 'en'; } catch (e) { return 'en'; } };
const typeOf = n => /\.pdf$/i.test(n) ? 'application/pdf' : /\.png$/i.test(n) ? 'image/png' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.gif$/i.test(n) ? 'image/gif' : /\.webp$/i.test(n) ? 'image/webp' : '';
let current = null;

/** link: a fresh signed link (or blob:), name: the file name, o: { dl: () => save the file, jobId } → true (handled). */
export function viewInPage(link, name, o) {
  o = o || {};
  const file = { name, type: typeOf(name), url: link };
  if (!file.type) return false;
  if (current) { try { current.close(); } catch (e) { /* gone */ } current = null; }
  const ln = lang();
  loadViewer().then(PM => {
    current = PM.open({ mode: 'view', file, lang: ln, readOnly: true,
      onDownload: () => o.dl && o.dl(),
      onMeasure: o.jobId ? () => measure(PM, file, o.jobId, ln) : null,
      onMark: o.jobId ? () => measure(PM, file, o.jobId, ln, 'mark') : null,   /* patch PLANMARK: ✏️ Mark up, straight to the pen */
      onClose: () => { current = null; } });
  }, () => { if (o.dl) o.dl(); });   /* the viewer could not load (no signal) → the file is saved instead of nothing happening */
  return true;
}

function measure(PM, file, jobId, ln, start) {
  if (current) { const c = current; current = null; try { c.close(); } catch (e) { /* gone */ } }
  const base = { jobId, file: { name: file.name, type: file.type } };
  const call = (op, extra) => api('takeoffs', { op, ...base, ...(extra || {}) });
  current = PM.open({ file, lang: ln, start,
    load: () => call('get').then(r => r.doc || null, () => null),
    save: doc => call('put', { doc }),
    onClose: () => { current = null; } });
}
