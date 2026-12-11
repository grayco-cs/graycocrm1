/* patch BIDKINDS (owner: "separate sections for Commercial bids and Residential bids … all residential jobs in their own section";
   "subs mark what types of work they do"; "residential bid jobs default to private (invite-only)").
   · A bid job is residential when its projectType is 'residential' (the field the CRM fill, 📂 Manage → Details and ✎ Edit Job Details →
     Bid type set); anything else — or nothing, every older job — is commercial (the server's _lib/bidkinds.js has the same rule).
   · The job list (staff and subs) shows 🏢 Commercial bids, then 🏠 Residential bids, each with its own empty line.
   · Sub sign-up / profile: "Types of work" chips (optional), shown to GrayCo staff on the sub lists and 👤 Profile.
   No popups; staff-only parts are gated by role in App.jsx. */
import React from 'react';
import { curLang } from './i18n.jsx';
import { FavStar, favGroupName } from './SuggestInv.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { line: '#EDE9E0', text: '#1C1917', text2: '#64748B', on: '#B45309', onBg: '#FFFBEB', onTx: '#92400E', teal: '#0F766E', tealBg: '#F0FDFA', tealLine: '#99F6E4' };

export const WORK_TYPES = [
  ['residential', 'Residential (single-family)', 'Residencial (unifamiliar)'],
  ['multifamily', 'Multi-family residential', 'Residencial multifamiliar'],
  ['commercial', 'Commercial', 'Comercial'],
  ['industrial', 'Industrial', 'Industrial'],
  ['government', 'Government / institutional', 'Gobierno / institucional'],
];
export function workTypeName(k) { const w = WORK_TYPES.find(x => x[0] === k); return w ? Ls(w[1], w[2]) : ''; }
export function cleanWorkTypes(v) { const got = new Set((Array.isArray(v) ? v : []).map(x => String(x || '').toLowerCase())); return WORK_TYPES.map(w => w[0]).filter(k => got.has(k)); }
export function isResidentialJob(j) { const t = String((j && j.projectType) || '').trim().toLowerCase(); return t === 'residential' || t === 'insurance'; }   // owner 12/11: insurance jobs go in Residential
export function splitKinds(jobs) { const out = { commercial: [], residential: [] }; (jobs || []).forEach(j => out[isResidentialJob(j) ? 'residential' : 'commercial'].push(j)); return out; }

/* the multi-select chips (sign-up, the sub's own profile, staff ✎ Edit) */
export function WorkTypeChips({ value, onChange, dataKey }) {
  const on = new Set(cleanWorkTypes(value));
  return (
    <div data-worktypes={dataKey || '1'} role="group" aria-label={Ls('Types of work', 'Tipos de trabajo')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {WORK_TYPES.map(([k]) => { const sel = on.has(k); return (
        <button key={k} type="button" data-worktype={k} aria-pressed={sel}
          onClick={() => { const n = new Set(on); if (sel) n.delete(k); else n.add(k); onChange(cleanWorkTypes(Array.from(n))); }}
          style={{ border: `1px solid ${sel ? C.on : C.line}`, background: sel ? C.onBg : '#fff', color: sel ? C.onTx : C.text, borderRadius: 999, padding: '6px 12px', cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
          {sel ? '✓ ' : ''}{workTypeName(k)}</button>); })}
    </div>
  );
}
/* read-only pills (staff lists / profile) */
export function WorkTypePills({ value }) {
  const l = cleanWorkTypes(value); if (!l.length) return null;
  return (
    <div data-worktype-pills="1" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
      {l.map(k => <span key={k} data-worktype-pill={k} style={{ background: C.tealBg, color: C.teal, border: `1px solid ${C.tealLine}`, borderRadius: 999, padding: '1px 8px', fontSize: 11, fontWeight: 700 }}>{workTypeName(k)}</span>)}
    </div>
  );
}

/* the Bid type picker on the staff job forms (Commercial / Residential); insurance counts as residential; any other stored type (multifamily) counts as commercial
   and is kept until staff pick one */
export function BidTypePick({ value, onChange }) {
  const res = isResidentialJob({ projectType: value }), other = !res && value && value !== 'commercial' ? String(value) : '';
  const btn = (k, l, sel) => (
    <button key={k} type="button" data-bidtype={k} aria-pressed={sel} onClick={() => onChange(k)}
      style={{ flex: 1, padding: '10px 12px', cursor: 'pointer', textAlign: 'left', border: `2px solid ${sel ? '#D4A017' : C.line}`, background: sel ? C.onBg : '#fff', borderRadius: 8, fontWeight: 700, fontSize: 13 }}>{l}</button>);
  return (
    <div data-bidtype-pick={res ? 'residential' : 'commercial'}>
      <div style={{ display: 'flex', gap: 8 }}>
        {btn('commercial', '🏢 ' + Ls('Commercial', 'Comercial') + (other ? ' · ' + other : ''), !res)}
        {btn('residential', '🏠 ' + Ls('Residential', 'Residencial') + (res && String(value).trim().toLowerCase() === 'insurance' ? ' · insurance' : ''), res)}
      </div>
      <div style={{ fontSize: 11, color: C.text2, marginTop: 4, lineHeight: 1.4 }}>{Ls('A residential job starts 🔒 private — invite subs, or switch it to 🌐 public.', 'Un trabajo residencial empieza 🔒 privado — invite subcontratistas, o cámbielo a 🌐 público.')}</div>
    </div>
  );
}

/* one section header of the job list */
export function KindHead({ kind, count }) {
  return (
    <h2 data-kind-head={kind} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 18, fontWeight: 700, margin: '18px 0 10px', color: C.text }}>
      {kind === 'residential' ? '🏠 ' + Ls('Residential bids', 'Ofertas residenciales') : '🏢 ' + Ls('Commercial bids', 'Ofertas comerciales')}
      <span style={{ fontSize: 13, fontWeight: 700, color: C.onTx, background: C.onBg, border: `1px solid ${C.line}`, borderRadius: 999, padding: '1px 9px' }}>{count}</span>
    </h2>
  );
}
export function KindEmpty({ kind }) {
  return (
    <div data-kind-empty={kind} style={{ padding: '18px 16px', border: `1px dashed ${C.line}`, borderRadius: 12, background: '#fff', color: C.text2, fontSize: 14 }}>
      {kind === 'residential' ? Ls('No residential bids right now', 'No hay ofertas residenciales por ahora') : Ls('No commercial bids right now', 'No hay ofertas comerciales por ahora')}
    </div>
  );
}

/* patch BIDKINDS (owner 12/11): the two preferred groups on a sub / supplier — ⭐ Commercial preferred and 🏠 Residential preferred (one, both
   or neither). fv = useFavs(). Staff who may star get the two toggles; other staff see the marks only. Never shown to a sub. */
export function PrefStars({ fv, u, showToast, labels }) {
  if (!fv || !u) return null;
  const one = g => fv.canStar
    ? <FavStar key={g} group={g} on={fv.isFav(u, g)} busy={fv.isBusy ? fv.isBusy(u, g) : false} name={u.company || u.email} onToggle={() => fv.toggle(u, showToast, g)} data={{ [g === 'residential' ? 'data-sub-star-res' : 'data-sub-star']: u.id }} />
    : (fv.isFav(u, g) ? <span key={g} data-sub-fav={g} title={favGroupName(g)}>{g === 'residential' ? '🏠' : '⭐'}</span> : null);
  return (
    <span data-prefstars={u.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
      {['commercial', 'residential'].map(g => labels
        ? <span key={g} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginRight: 8, fontSize: 12, fontWeight: 700, color: C.text2 }}>{one(g)}{favGroupName(g)}</span>
        : one(g))}
    </span>
  );
}
