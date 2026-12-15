/* ============================================================================
   patch TRADELIC (owner 12/10) — the bid site's side of "a licensed trade needs the license".
   Electrical, HVAC and "Plumbing — new construction" need the sub's state contractor license: the license number AND the license file
   (PDF or photo). "Plumbing — general (service & repair)" needs none. An expired license counts as missing. The server refuses the
   sign-up / the profile change without it (subportal.js → _lib/tradelic.js); this only asks for it in the right place:
   · LicBox: on the sign-up, right under the trades — one row per licensed trade picked: number, state, expiration date, the file. The
     file is read the moment it is picked (the same reader as the COI — signup-doc-read, want 'lic'): the number / expiration date it
     finds fill the boxes ("Read from the paper"). A second trade can use the same license ("Same license as …").
   · licErr(): what is still missing (said inline, never a pop-up); licUpload(): each file goes up before Create account
     (signup-lic-upload → a signed upload) → the list the server checks (profile.licenses).
   · LicDocFields: My Documents → License: the number and the trades it covers.
   ============================================================================ */
import React from 'react';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';
import { TC } from './SubTrades.jsx';

const C = { border: '#EDE9E0', text: '#0F172A', text2: '#475569', red: '#B91C1C', green: '#15803D', amber: '#92400E', amberSoft: '#FFFBEB', surface: '#F5F3EE' };
const W = {
  en: { head: 'License (needed before you can be awarded)', why: 'You can sign up now. Before GrayCo can award you {t} work, we need your state contractor license — the number and the file (PDF or photo). Add it here or later in My Documents.',
    num: 'License number', st: 'State', exp: 'Expiration date', file: 'License file (PDF or photo)', reading: 'Reading {f}…', readOk: 'Read from the paper', expires: 'expires', notRead: 'We could not read the number / date on {f} — type them.',
    same: 'Same license as {t}', chosen: 'chosen', change: 'Change file', expired: 'This license expired on {d} — upload your current one.',
    needNum: 'Type the license number for {t}.', needFile: 'Upload the license file (PDF or photo) for {t}.', needCur: 'The license for {t} has expired — upload your current one.',
    badType: 'The license must be a PDF or a photo.', upFail: 'The license file did not upload. Check the internet connection and try again.', covers: 'Trades this license covers', coversHint: 'Electrical, HVAC and new-construction Plumbing need a license on file.',
    prof: 'To add {t} you need your state contractor license on file. Upload it in My Documents → License (the file and its number), then add the trade.' },
  es: { head: 'Licencia (necesaria antes de adjudicarle trabajo)', why: 'Puede registrarse ahora. Antes de que GrayCo le adjudique trabajo de {t}, necesitamos su licencia estatal de contratista — el número y el archivo (PDF o foto). Agréguela aquí o después en Mis Documentos.',
    num: 'Número de licencia', st: 'Estado', exp: 'Fecha de vencimiento', file: 'Archivo de la licencia (PDF o foto)', reading: 'Leyendo {f}…', readOk: 'Leído del documento', expires: 'vence', notRead: 'No pudimos leer el número / la fecha en {f} — escríbalos.',
    same: 'La misma licencia que {t}', chosen: 'escogido', change: 'Cambiar archivo', expired: 'Esta licencia venció el {d} — suba la vigente.',
    needNum: 'Escriba el número de licencia para {t}.', needFile: 'Suba el archivo de la licencia (PDF o foto) para {t}.', needCur: 'La licencia para {t} está vencida — suba la vigente.',
    badType: 'La licencia debe ser un PDF o una foto.', upFail: 'El archivo de la licencia no se subió. Revise el internet e intente otra vez.', covers: 'Oficios que cubre esta licencia', coversHint: 'Electricidad, HVAC y Plomería — construcción nueva necesitan una licencia en archivo.',
    prof: 'Para agregar {t} necesita su licencia estatal de contratista en archivo. Súbala en Mis Documentos → Licencia (el archivo y su número) y luego agregue el oficio.' }
};
export function licW() { return W[curLang() === 'es' ? 'es' : 'en']; }
const F = (s, o) => String(s || '').replace(/\{(\w)\}/g, (m, k) => (o && o[k] != null ? o[k] : ''));
const vocab = () => (typeof window !== 'undefined' && window._gcTradesVocab) || null;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const mdY = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; };
const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', fontSize: 14, border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: C.text, fontFamily: 'inherit' };
const ACCEPT = 'application/pdf,image/*,.heic,.heif';

/* the licensed trade ids among the trades picked */
export function licNeedIds(trades) { const T = TC(); return T && T.licNeed ? T.licNeed(trades || [], vocab()) : []; }
export function licName(id) { const T = TC(); return T ? T.label(id, curLang() === 'es' ? 'es' : 'en', vocab()) || id : id; }
/* the row a trade uses (its own, or the one it shares) */
function rowOf(lics, id) { const l = (lics || {})[id] || {}; return l.same && (lics || {})[l.same] ? lics[l.same] : l; }
function isPdfOrImg(f) { return !!f && (/^(application\/pdf|image\/)/i.test(f.type || '') || /\.(pdf|png|jpe?g|gif|webp|heic|heif|tiff?|bmp)$/i.test(f.name || '')); }

/* the payload the reader takes (a PDF ≤ 4 MB as is; a photo made smaller first) */
async function readPayload(f) {
  const isPdf = /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || ''), b64 = String(f.dataUrl || '').split(',')[1] || '';
  if (isPdf) return f.size > 4.2e6 ? null : { file: b64, mime: 'application/pdf' };
  if (f.size <= 3.2e6 && /^image\/(jpeg|png|webp|gif)$/i.test(f.type || '')) return { file: b64, mime: f.type };
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = f.dataUrl; });
    const sc = Math.min(1, 2200 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', 0.85); return u.length > 5.6e6 ? null : { file: u.split(',')[1], mime: 'image/jpeg' };
  } catch (e) { return null; }
}
/* read a license file (the COI reader, want 'lic') → the read (sealed) or null */
export async function licRead(f) {
  try { const pl = await readPayload(f); if (!pl) return null; const a = await api('signup-doc-read', { file: pl.file, mime: pl.mime, name: f.name, size: f.size, want: 'lic' }, { anonymous: true }); return a && a.ok && a.read ? a.read : null; }
  catch (e) { return null; }
}
function pickFile(e) {
  const f = e.target.files && e.target.files[0];
  return new Promise((res, rej) => { if (!f) { res(null); return; } if (f.size > 50 * 1024 * 1024) { rej(new Error('50 MB at most')); return; }
    const r = new FileReader(); r.onload = () => res({ name: f.name, size: f.size, type: f.type, dataUrl: r.result }); r.onerror = rej; r.readAsDataURL(f); });
}

/* what is still missing → '' when every licensed trade has a number + a file + not expired */
export function licErr(trades, lics) {
  const w = licW();
  for (const id of licNeedIds(trades)) {
    const l = rowOf(lics, id), n = licName(id);
    if (!l.file) return F(w.needFile, { t: n });
    if (!String(l.number || '').trim()) return F(w.needNum, { t: n });
    if (l.expires && l.expires < today()) return F(w.needCur, { t: n });
  }
  return '';
}
/* My Profile: a licensed trade being ADDED needs a valid license on file (the server says the same) → '' or the message */
export function licProfileErr(oldTrades, newTrades, docs) {
  const T = TC(); if (!T || !T.licMissing) return '';
  const had = licNeedIds(oldTrades || []), added = licNeedIds(newTrades || []).filter(id => had.indexOf(id) < 0); if (!added.length) return '';
  const miss = T.licMissing(added.map(id => T.label(id, 'en', vocab())), { items: (docs || []).filter(d => d && !d.fromCrm) }, today(), vocab());
  return miss.length ? F(licW().prof, { t: miss.map(licName).join(', ') }) : '';
}
/* each license file goes up before Create account → profile.licenses */
export async function licUpload(trades, lics) {
  const need = licNeedIds(trades), groups = {};
  need.forEach(id => { const k = (lics[id] || {}).same && lics[(lics[id] || {}).same] ? lics[id].same : id; (groups[k] = groups[k] || []).push(id); });
  const out = [];
  for (const k of Object.keys(groups)) {
    const l = lics[k] || {}, f = l.file; if (!f) continue;
    let up = l.up && l.up.name === f.name && l.up.size === f.size ? l.up : null;
    if (!up) {
      const u = await api('signup-lic-upload', { name: f.name, type: f.type, size: f.size, lang: curLang() }, { anonymous: true });
      const bin = atob(String(f.dataUrl || '').split(',')[1] || ''), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      let r; try { r = await fetch(u.url, { method: 'PUT', headers: { apikey: u.apikey, 'Content-Type': f.type || 'application/octet-stream', 'x-upsert': 'false' }, body: new Blob([bytes], { type: f.type || 'application/octet-stream' }) }); } catch (e) { r = null; }
      if (!r || !r.ok) throw new Error(licW().upFail);
      up = { name: f.name, size: f.size, path: u.path, ticket: u.ticket }; l.up = up;
    }
    out.push({ trades: groups[k], number: String(l.number || '').trim(), state: String(l.state || '').trim().toUpperCase().slice(0, 2), expires: l.expires || '', path: up.path, ticket: up.ticket, fileName: f.name, fileType: f.type, read: l.read || undefined });
  }
  return out;
}

/* the sign-up's license rows (one per licensed trade picked) */
export function LicBox({ trades, lics, setLics, defState }) {
  const w = licW(), need = licNeedIds(trades);
  if (!need.length) return null;
  const set = (id, patch) => setLics(p => ({ ...p, [id]: { ...(p[id] || {}), ...patch } }));
  const onPick = async (id, e) => {
    let f = null; try { f = await pickFile(e); } catch (err) { set(id, { err: err.message }); return; }
    if (!f) return;
    if (!isPdfOrImg(f)) { set(id, { err: w.badType, file: null }); e.target.value = ''; return; }
    const tok = Math.random().toString(36).slice(2);
    set(id, { file: f, err: '', rs: 'reading', tok, read: null, up: null });
    const r = await licRead(f), L = r && r.license ? r.license : null;
    setLics(p => {
      const cur = p[id] || {}; if (cur.tok !== tok) return p;
      const nx = { ...cur, rs: L && (L.number || L.expires) ? 'ok' : 'none', read: r || null };
      if (L && L.number && !String(cur.number || '').trim()) nx.number = L.number;
      if (L && L.expires && !cur.expTyped) nx.expires = L.expires;
      if (L && L.state && !String(cur.state || '').trim()) nx.state = L.state;
      return { ...p, [id]: nx };
    });
  };
  const small = { fontSize: 12.5, lineHeight: 1.45 };
  return (
    <div data-lic-box="1" role="group" aria-label={w.head} style={{ marginTop: 8, marginBottom: 14, padding: 12, border: '1px solid #FCD34D', borderRadius: 10, background: C.amberSoft }}>
      <div style={{ fontWeight: 800, fontSize: 14, color: C.amber }}>⚠ {w.head}</div>
      <div style={{ ...small, color: C.text2, margin: '2px 0 8px' }}>{F(w.why, { t: need.map(licName).join(', ') })}</div>
      {need.map((id, i) => {
        const l = lics[id] || {}, prev = need.slice(0, i).filter(x => (lics[x] || {}).file && !(lics[x] || {}).same);
        const shared = l.same && lics[l.same];
        return (
          <div key={id} data-lic-row={id} style={{ padding: '8px 0', borderTop: i ? `1px dashed ${C.border}` : 'none' }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>{licName(id)}</div>
            {prev.length > 0 && <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, minHeight: 36, cursor: 'pointer' }}>
              <input type="checkbox" data-lic-same={id} style={{ width: 18, height: 18 }} checked={!!shared} onChange={e => set(id, { same: e.target.checked ? prev[0] : '' })} />
              {F(w.same, { t: licName(prev[0]) })}</label>}
            {!shared && <>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) 64px minmax(0,1.3fr)', gap: 8 }}>
                <label style={{ ...small, color: C.text2 }}>{w.num} *<input style={inp} data-lic-num={id} value={l.number || ''} onChange={e => set(id, { number: e.target.value })} /></label>
                <label style={{ ...small, color: C.text2 }}>{w.st}<input style={inp} data-lic-st={id} maxLength={2} value={l.state != null ? l.state : (defState || '')} onChange={e => set(id, { state: e.target.value.toUpperCase() })} /></label>
                <label style={{ ...small, color: C.text2 }}>{w.exp}<input style={inp} type="date" data-lic-exp={id} value={l.expires || ''} onChange={e => set(id, { expires: e.target.value, expTyped: true })} /></label>
              </div>
              <div style={{ ...small, color: C.text2, marginTop: 6 }}>{w.file} *</div>
              {l.file ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span data-lic-file={id} style={{ fontSize: 13.5, fontWeight: 600, wordBreak: 'break-all' }}>📎 {l.file.name} <span style={{ color: C.green }}>✓ {w.chosen}</span></span>
                <label style={{ fontSize: 13, color: '#1D4ED8', textDecoration: 'underline', cursor: 'pointer', minHeight: 32, display: 'inline-flex', alignItems: 'center', position: 'relative' }}>{w.change}
                  <input type="file" accept={ACCEPT} data-lic-pick={id} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={e => onPick(id, e)} /></label>
              </div> : <input type="file" accept={ACCEPT} data-lic-pick={id} onChange={e => onPick(id, e)} />}
              {l.rs === 'reading' && <div data-lic-read={id} data-lic-state="reading" style={{ ...small, color: C.text2 }}>⏳ {F(w.reading, { f: l.file && l.file.name })}</div>}
              {l.rs === 'ok' && l.read && l.read.license && <div data-lic-read={id} data-lic-state="ok" style={{ ...small, color: C.green, fontWeight: 600 }}>{w.readOk}: {[l.read.license.state, l.read.license.number ? '#' + l.read.license.number : ''].filter(Boolean).join(' ')}{l.read.license.expires ? ' · ' + w.expires + ' ' + mdY(l.read.license.expires) : ''} ✓</div>}
              {l.rs === 'none' && <div data-lic-read={id} data-lic-state="none" style={{ ...small, color: C.amber, fontWeight: 600 }}>⚠ {F(w.notRead, { f: l.file && l.file.name })}</div>}
              {l.expires && l.expires < today() && <div data-lic-expired={id} role="alert" style={{ ...small, color: C.red, fontWeight: 700 }}>{F(w.expired, { d: mdY(l.expires) })}</div>}
              {l.err && <div role="alert" style={{ ...small, color: C.red, fontWeight: 600 }}>{l.err}</div>}
            </>}
          </div>
        );
      })}
    </div>
  );
}

/* My Documents → License: the number + the trades it covers */
export function LicDocFields({ value, onChange, userTrades }) {
  const w = licW(), T = TC(), ids = T && T.LIC_TRADES ? T.LIC_TRADES : ['electrical', 'hvac', 'plumbing-new'];
  const v = value || {}, picked = v.licTrades || licNeedIds(userTrades);
  const tog = id => onChange({ ...v, licTrades: picked.indexOf(id) > -1 ? picked.filter(x => x !== id) : picked.concat([id]) });
  return (
    <div data-lic-doc="1" style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) 64px', gap: 8 }}>
        <label style={{ fontSize: 13, color: C.text2 }}>{w.num} *<input style={inp} data-lic-doc-num="1" value={v.licNumber || ''} onChange={e => onChange({ ...v, licNumber: e.target.value, licTrades: picked })} /></label>
        <label style={{ fontSize: 13, color: C.text2 }}>{w.st}<input style={inp} data-lic-doc-st="1" maxLength={2} value={v.licState || ''} onChange={e => onChange({ ...v, licState: e.target.value.toUpperCase(), licTrades: picked })} /></label>
      </div>
      <div style={{ fontSize: 13, color: C.text2 }}>{w.covers}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
        {ids.map(id => <label key={id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, minHeight: 36, cursor: 'pointer' }}>
          <input type="checkbox" data-lic-doc-tr={id} style={{ width: 18, height: 18 }} checked={picked.indexOf(id) > -1} onChange={() => tog(id)} /> {licName(id)}</label>)}
      </div>
      <div style={{ fontSize: 12, color: C.text2 }}>{w.coversHint}</div>
    </div>
  );
}
