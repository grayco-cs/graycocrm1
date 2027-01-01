/* ============================================================================
   patch SUBTRADES (owner 12/9) — the bid site's side of the master trade list and the service-area picker.
   · TradeChips: ONE grouped list (Site & civil · Structure · Exterior · Interior · MEP · Specialty & restoration · Suppliers — patch SITETRADES), English / Spanish names, from /trades-core.js and the
     server's trade-list (+ the trades the office added). "Other" typed text is saved on the sub; it waits in ✅ Approvals and is never a
     button for everyone until the office decides.
   · AreaPicker: service-area chips grouped by state (Memphis metro, Shelby, … Statewide TN / MS / AR) + "Will travel ___ miles from
     <city>" + anything else typed (the office reviews it). Required at sign-up.
   · FinishProfile: the required "Finish your profile" step for a sub approved from this release on whose description or service area is
     missing (the server also refuses the job list and bids with code finish_profile until it is done). Inline page, no popup; nothing is
     e-mailed or texted.
   ============================================================================ */
import React, { useEffect, useState } from 'react';
import '../../trades-core.js';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';
import { SpDesc, SpPrices, spDescErr, spRowsOut, spTermsOut, spBlankRow } from './SubPrice.jsx';

export const TC = () => (typeof window !== 'undefined' && window._gcTrades) || null;
const C = { navy: '#140665', gold: '#D4A017', goldDk: '#A07509', goldSoft: '#FFF4D6', border: '#EDE9E0', text: '#0F172A', text2: '#64748B', red: '#B91C1C', green: '#15803D', greenSoft: '#ECFDF5', surface: '#F5F3EE', font: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" };
const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 10px', fontSize: 14, border: `1px solid ${C.border}`, borderRadius: 8, background: '#fff', color: C.text, fontFamily: C.font };
const W = {
  en: { other: 'Other trade(s) not on the list — type them here (GrayCo reviews new ones)', areaOther: 'Somewhere else? Type it (GrayCo reviews new ones)', travel: 'Will travel', miles: 'miles from', milesPh: 'e.g. 60',
    areaNeed: 'Pick where you work (at least one area, or "Will travel").', milesNeed: 'You ticked "Will travel": type how many miles.', areaLabel: 'Service area — where you work', areaHint: 'Tap every area you cover.',
    finT: '✅ Finish your profile', finWhy: 'GrayCo approved your account. Tell us what your company does and where you work so your bids can be approved. It takes a minute.',
    finTrades: 'Your trade(s) — pick them on GrayCo\'s list', finLoose: 'Some of the trades you typed before are not on GrayCo\'s list: {t}. Pick the closest ones below (what you typed is kept).',
    finSave: 'Save', finSaving: 'Saving…', finPrices: 'Your prices are optional, but they help GrayCo send you the right jobs.', finNeed: 'Please fill in: {f}.', descW: 'what your company does', areaW: 'your service area', milesW: 'how many miles you travel',
    tradeW: 'at least one trade', inArea: '📍 In your service area', outArea: '📍 Outside your service area', inAreaS: '📍 in area', outAreaS: 'outside area' },
  es: { other: 'Otro(s) oficio(s) que no están en la lista — escríbalos aquí (GrayCo revisa los nuevos)', areaOther: '¿Otro lugar? Escríbalo (GrayCo revisa los nuevos)', travel: 'Viajo', miles: 'millas desde', milesPh: 'ej. 60',
    areaNeed: 'Escoja dónde trabaja (al menos un área, o "Viajo").', milesNeed: 'Marcó "Viajo": escriba cuántas millas.', areaLabel: 'Área de servicio — dónde trabaja', areaHint: 'Toque todas las áreas que cubre.',
    finT: '✅ Complete su perfil', finWhy: 'GrayCo aprobó su cuenta. Díganos qué hace su compañía y dónde trabaja para que sus ofertas puedan ser aprobadas. Toma un minuto.',
    finTrades: 'Su(s) oficio(s) — escójalos en la lista de GrayCo', finLoose: 'Algunos oficios que escribió antes no están en la lista de GrayCo: {t}. Escoja los más parecidos abajo (lo que escribió se guarda).',
    finSave: 'Guardar', finSaving: 'Guardando…', finPrices: 'Sus precios son opcionales, pero ayudan a GrayCo a enviarle los trabajos correctos.', finNeed: 'Por favor complete: {f}.', descW: 'qué hace su compañía', areaW: 'su área de servicio', milesW: 'cuántas millas viaja',
    tradeW: 'al menos un oficio', inArea: '📍 En su área de servicio', outArea: '📍 Fuera de su área de servicio', inAreaS: '📍 en su área', outAreaS: 'fuera de su área' }
};
export function stW() { return W[curLang() === 'es' ? 'es' : 'en']; }
const es = () => curLang() === 'es';

/* the server's list (master + what the office added) — once per page */
const LIST = {}, LISTP = {};   /* one fetch per kind (a supplier gets the supplier section first) */
export function useTradeList(kind) {
  const k = kind === 'supplier' ? 'supplier' : 'sub';
  const [v, setV] = useState(LIST[k] || null);
  useEffect(() => { let off = false; setV(LIST[k] || null);
    if (!LISTP[k]) LISTP[k] = api('trade-list', { kind: k }, { anonymous: true }).then(r => { if (r && Array.isArray(r.groups)) { LIST[k] = r; try { if (r.vocab) window._gcTradesVocab = r.vocab; } catch (e) { /* ignore */ } } return LIST[k]; }).catch(() => null);
    LISTP[k].then(x => { if (!off && x) setV(x); }); return () => { off = true; }; }, [k]);
  const T = TC();
  return { groups: (v && v.groups) || (T ? T.groups(null, k) : []), areas: (v && v.areas) || (T ? T.areaGroups(null) : []) };
}
const vocab = () => (typeof window !== 'undefined' && window._gcTradesVocab) || null;

/* ── the trade buttons, grouped ── */
export function TradeChips({ picked, onChange, kind }) {
  const { groups } = useTradeList(kind);
  const sp = es();
  return (
    <div data-su="trades" data-su-grouped="1" style={{ display: 'grid', gap: 10 }}>
      {groups.map(g => (
        <div key={g.id} data-su-group={g.id}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: g.supply ? C.goldDk : C.text2, marginBottom: 5 }}>{sp ? g.es : g.en}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {g.trades.map(tr => { const on = !!picked[tr.en];
              return <button key={tr.id} type="button" data-su-trade={tr.en} data-su-trade-id={tr.id} aria-pressed={on} className={on ? 'on' : undefined} onClick={() => onChange({ ...picked, [tr.en]: !on })}
                style={{ border: `1px solid ${on ? C.navy : C.border}`, background: on ? C.navy : '#fff', color: on ? '#fff' : C.text, borderRadius: 999, padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: C.font }}>{sp ? tr.es : tr.en}</button>; })}
          </div>
        </div>
      ))}
    </div>
  );
}
/* a profile's trades → the buttons that are ON (master names) + what stays typed (not on the list, or unsure) */
export function tradesPickedFrom(trades) {
  const T = TC(), picked = {}, other = [], loose = [];
  (Array.isArray(trades) ? trades : String(trades || '').split(',')).map(x => String(x || '').trim()).filter(Boolean).forEach(x => {
    const c = T ? T.canonOne(x, vocab()) : null;
    if (c && c.ids.length && (c.status === 'master' || c.status === 'approved' || (c.status === 'alias' && !c.review))) c.ids.forEach(id => { const l = T.label(id, 'en', vocab()); if (l) picked[l] = true; });
    else { other.push(x); if (!c || c.status !== 'master') loose.push(x); }
  });
  return { picked, other: other.join(', '), loose };
}
export function tradesOut(picked, other) {
  return Object.keys(picked || {}).filter(k => picked[k]).concat(String(other || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 30);
}

/* ── the service-area picker ── */
export function areaFrom(u) {
  const T = TC(); u = u || {};
  const ids = Array.isArray(u.serviceAreas) ? u.serviceAreas.slice() : [], c = T ? T.areaCanon(String(u.serviceArea || ''), vocab()) : { ids: [], unknown: [], travel: null };
  c.ids.forEach(x => { if (!ids.includes(x)) ids.push(x); });
  const tr = c.travel || {};
  return { ids, miles: u.travelMiles ? String(u.travelMiles) : (tr.miles ? String(tr.miles) : ''), from: u.travelFrom || tr.from || '', travel: !!(u.travelMiles || tr.miles), other: c.unknown.join(', ') };
}
/* patch MILESNEED: "Will travel" ticked and no miles typed: the message says exactly that */
export function milesMissing(a) { return !!(a && a.travel && !(parseInt(a.miles, 10) > 0) && !areaHas(a)); }
export function areaHas(a) { return !!(a && ((a.ids || []).length || (a.travel && parseInt(a.miles, 10) > 0) || String(a.other || '').trim())); }
export function areaOut(a, city) {
  const T = TC(), miles = a.travel ? parseInt(a.miles, 10) || 0 : 0, from = String(a.from || city || '').trim();
  const text = (a.ids || []).map(id => (T ? T.areaLabel(id, 'en', vocab()) : id)).concat(miles ? ['within ' + miles + ' miles of ' + (from || 'our city')] : []).concat(String(a.other || '').trim() ? [String(a.other).trim()] : []).join(', ').slice(0, 400);
  return { serviceAreas: (a.ids || []).slice(0, 40), travelMiles: miles || null, travelFrom: miles ? from.slice(0, 60) : '', serviceArea: text };
}
export function AreaPicker({ value, onChange, city, showErr, required }) {
  const L = stW(), { areas } = useTradeList(), sp = es(), a = value || { ids: [] }, err = showErr && !areaHas(a);
  const tog = id => onChange({ ...a, ids: (a.ids || []).includes(id) ? a.ids.filter(x => x !== id) : [...(a.ids || []), id] });
  return (
    <div data-su-areas="1" style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: C.text2, marginBottom: 4 }}>{L.areaLabel}{required ? <span style={{ color: C.red }}> *</span> : null}</label>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 6 }}>{L.areaHint}</div>
      <div style={{ display: 'grid', gap: 8, padding: 10, border: `1px solid ${err ? C.red : C.border}`, borderRadius: 10, background: '#fff' }}>
        {areas.map(g => (
          <div key={g.id} data-su-area-group={g.id}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: C.text2, marginBottom: 5 }}>{sp ? g.es : g.en}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {g.areas.map(x => { const on = (a.ids || []).includes(x.id);
                return <button key={x.id} type="button" data-su-area={x.id} aria-pressed={on} onClick={() => tog(x.id)}
                  style={{ border: `1px solid ${on ? C.navy : C.border}`, background: on ? C.navy : '#fff', color: on ? '#fff' : C.text, borderRadius: 999, padding: '5px 11px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: C.font }}>{sp ? x.es : x.en}</button>; })}
            </div>
          </div>
        ))}
        <div data-su-travel-row="1" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 13 }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}><input type="checkbox" data-su="travel" checked={!!a.travel} onChange={e => onChange({ ...a, travel: e.target.checked })} /> 🚚 {L.travel}</label>
          <input data-su="miles" type="number" min="1" max="2000" inputMode="numeric" placeholder={L.milesPh} value={a.miles || ''} onChange={e => onChange({ ...a, miles: e.target.value, travel: !!e.target.value })} style={{ ...inp, width: 80, ...(err && milesMissing(a) ? { borderColor: C.red } : {}) }} />
          <span>{L.miles}</span>
          <input data-su="travelFrom" placeholder={city || 'Memphis'} value={a.from || ''} onChange={e => onChange({ ...a, from: e.target.value })} style={{ ...inp, width: 150 }} />
        </div>
        <input data-su="area" placeholder={L.areaOther} value={a.other || ''} onChange={e => onChange({ ...a, other: e.target.value })} style={inp} />
      </div>
      {err && <div data-su-area-err="1" style={{ color: C.red, fontSize: 12, fontWeight: 600, marginTop: 4 }}>{milesMissing(a) ? L.milesNeed : L.areaNeed}</div>}
    </div>
  );
}

/* ── the job card's 📍 flag (never hides a job) ── */
export function AreaFlag({ fit, short }) {
  const L = stW(); if (fit !== 'in' && fit !== 'out') return null;
  return <span data-area-fit={fit} style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, border: `1px solid ${fit === 'in' ? C.green : C.border}`, background: fit === 'in' ? C.greenSoft : C.surface, color: fit === 'in' ? C.green : C.text2 }}>{short ? (fit === 'in' ? L.inAreaS : L.outAreaS) : (fit === 'in' ? L.inArea : L.outArea)}</span>;
}

/* ── "Finish your profile" ── */
export function finishMissing(u) {
  if (!u || u.mustFinish !== true || u.approved !== true || (u.role !== 'sub' && u.role !== 'supplier')) return [];
  const T = TC(), out = [];
  if (!String(u.description || '').trim()) out.push('description');
  if (!(T ? T.hasArea(u, vocab()) : (String(u.serviceArea || '').trim() || (u.serviceAreas || []).length))) out.push('serviceArea');
  return out;
}
export function FinishProfile({ user, onDone, showToast }) {
  const L = stW(), kind = user.role === 'supplier' ? 'supplier' : 'sub';
  const start = tradesPickedFrom(user.trades);
  const [desc, setDesc] = useState(user.description || '');
  const [area, setArea] = useState(() => areaFrom(user));
  const [picked, setPicked] = useState(start.picked);
  const [other, setOther] = useState(start.other);
  const [rows, setRows] = useState(() => (Array.isArray(user.prices) && user.prices.length ? user.prices.map(r => ({ ...r, price: r.price == null ? '' : String(r.price) })) : [spBlankRow('', kind)]));
  const [terms, setTerms] = useState({ deliveryFee: user.deliveryFee == null ? '' : String(user.deliveryFee), minOrder: user.minOrder == null ? '' : String(user.minOrder) });
  const [showErr, setShowErr] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function save() {
    const miss = [];
    if (spDescErr(desc)) miss.push(L.descW);
    if (!areaHas(area)) miss.push(milesMissing(area) ? L.milesW : L.areaW);
    const trades = tradesOut(picked, other);
    if (!trades.length) miss.push(L.tradeW);
    if (miss.length) { setShowErr(true); setErr(L.finNeed.replace('{f}', miss.join(', '))); return; }
    setBusy(true); setErr('');
    const patch = { description: desc.trim(), trades, ...areaOut(area, user.businessCity), prices: spRowsOut(rows), ...(kind === 'supplier' ? spTermsOut(terms) : {}) };
    try {
      await api('save', { key: 'users', upsert: [{ ...user, ...patch }] });
      const me = await api('me');
      onDone((me && me.user) || { ...user, ...patch });
    } catch (e) { setErr((e && e.message) || 'Not saved — try again.'); if (showToast) showToast((e && e.message) || 'Not saved', 'error'); }
    setBusy(false);
  }
  return (
    <section id="finish-profile" data-finish-profile="1" style={{ maxWidth: 820, margin: '0 auto', background: '#fff', border: `2px solid ${C.gold}`, borderRadius: 14, padding: 20, fontFamily: C.font }}>
      <h2 style={{ margin: '0 0 6px', fontSize: 22, color: C.navy }}>{L.finT}</h2>
      <p style={{ margin: '0 0 16px', color: C.text2, fontSize: 14, lineHeight: 1.5 }}>{L.finWhy}</p>
      <SpDesc value={desc} onChange={v => { setDesc(v); setErr(''); }} kind={kind} showErr={showErr} />
      <AreaPicker value={area} onChange={v => { setArea(v); setErr(''); }} city={user.businessCity} showErr={showErr} required />
      <div style={{ marginBottom: 16 }}>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: C.text2, marginBottom: 6 }}>{L.finTrades} <span style={{ color: C.red }}>*</span></label>
        {start.loose.length > 0 && <div data-finish-loose="1" style={{ fontSize: 12, color: C.goldDk, background: C.goldSoft, borderRadius: 8, padding: '6px 10px', marginBottom: 8 }}>{L.finLoose.replace('{t}', start.loose.join(', '))}</div>}
        <TradeChips picked={picked} onChange={setPicked} kind={kind} />
        <input data-su="tradeOther" style={{ ...inp, marginTop: 8 }} placeholder={L.other} value={other} onChange={e => setOther(e.target.value)} />
      </div>
      <div style={{ fontSize: 13, color: C.text2, margin: '4px 0 8px' }}>{L.finPrices}</div>
      <SpPrices rows={rows} setRows={setRows} kind={kind} terms={terms} setTerms={setTerms} showErr={showErr} trades={tradesOut(picked, other)} />
      {err && <div data-finish-err="1" role="alert" style={{ color: C.red, fontWeight: 600, fontSize: 13, margin: '8px 0' }}>{err}</div>}
      <button type="button" data-finish-save="1" disabled={busy} onClick={save}
        style={{ marginTop: 8, width: '100%', minHeight: 48, border: 'none', borderRadius: 10, background: C.gold, color: C.navy, fontWeight: 800, fontSize: 16, cursor: 'pointer', fontFamily: C.font }}>{busy ? L.finSaving : L.finSave}</button>
    </section>
  );
}
