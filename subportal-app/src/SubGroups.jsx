/* patch SUBGROUPS2 — 👥 Sub groups on the bid site's staff side (owner 12/11: "make sure we have the right subs and make the right groups for it,
   and then we'll do auto inviting soon"; then: "build auto-invite now but DEFAULT OFF, with a switch staff (Admin only) can turn on").
   · Groups: saved filters (trade × kind × area, ⭐ / 🏠 preferred, papers OK, ⛔ never) — members worked out live; the default set is made in
     one tap; each group shows its members and "who would be invited" on a sample job (or a real open job).
   · Subs: every sub (CRM + bid-site accounts, joined by the existing link logic) with trades, kinds, area, crews, status, papers, ⭐ / 🏠, bids.
   · Clean up: missing / unknown / messy trades, no kind of work, no service area, duplicates, papers — a suggestion is only shown; a person
     taps to apply it. Archive, never purge; a merge keeps both records (each keeps its history).
   · Auto-invite: an Admin switch (default OFF), approval on ✅ Approvals (default ON), per group (default OFF). While OFF nothing is sent.
   · GroupInvite (on a job's ✉️ Invite subs): "👥 Invite a group" ticks the group's members in the existing picker — the person reviews and
     sends as today. Nothing is sent from here.
   Staff only: the server answers 403 to anyone but an Admin / estimator / office (by role). No popups (no alert / confirm / prompt). */
import React, { useEffect, useMemo, useState } from 'react';
import { api } from './auth.js';
import { curLang } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { teal: '#0D9488', tealDk: '#115E59', tealBg: '#F0FDFA', gold: '#D4A017', goldBg: '#FFFBEB', text: '#1F2937', text2: '#64748B', line: '#E2E8F0', green: '#166534', greenBg: '#DCFCE7', red: '#B91C1C', redBg: '#FEE2E2', amber: '#92400E', amberBg: '#FEF3C7', white: '#fff', slate: '#334155', bg: '#F8FAFC' };
const KIND_EMO = { residential: '🏠', multifamily: '🏢', commercial: '🏬', industrial: '🏭', insurance: '🌀' };
const ST = ['tn', 'ms', 'ar'];

const pill = (on, x) => ({ border: `1px solid ${on ? C.teal : C.line}`, background: on ? C.tealBg : C.white, color: on ? C.tealDk : C.text, borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 700, cursor: 'pointer', ...(x || {}) });
const btn = (kind, x) => ({ border: `1px solid ${kind === 'go' ? C.teal : kind === 'warn' ? C.red : C.line}`, background: kind === 'go' ? C.teal : C.white, color: kind === 'go' ? C.white : kind === 'warn' ? C.red : C.text, borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', ...(x || {}) });
const card = { background: C.white, border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, marginBottom: 10 };
const tag = (bg, fg) => ({ display: 'inline-block', background: bg, color: fg, borderRadius: 6, padding: '1px 6px', fontSize: 11, fontWeight: 700, marginRight: 4, whiteSpace: 'nowrap' });

function statusTag(st) {
  if (st === 'approved') return <span style={tag(C.greenBg, C.green)}>{Ls('approved', 'aprobado')}</span>;
  if (st === 'pending') return <span style={tag(C.amberBg, C.amber)}>{Ls('pending', 'pendiente')}</span>;
  if (st === 'dnu') return <span style={tag(C.redBg, C.red)}>⛔ {Ls('do not use', 'no usar')}</span>;
  return <span style={tag('#F1F5F9', C.text2)}>{Ls('archived', 'archivado')}</span>;
}
function ruleText(r, D) {
  if (!r) return Ls('Hand-picked group (CRM)', 'Grupo elegido a mano (CRM)');
  const tr = (D.trades.find(t => t.id === r.trade) || {}).en || r.trade;
  const k = r.kinds.length ? r.kinds.map(x => (D.kinds.find(y => y.id === x) || {}).en || x).join(' / ') : Ls('any kind', 'cualquier tipo');
  const a = [].concat(r.states.map(x => x.toUpperCase()), r.areas.map(x => (D.areas.find(y => y.id === x) || {}).en || x)).join(' / ') || Ls('anywhere', 'cualquier lugar');
  const extra = [r.radiusMi ? Ls('within ', 'a ') + r.radiusMi + ' mi' : '', r.preferredOnly ? (r.preferredOnly === 'residential' ? '🏠' : '⭐') + Ls(' preferred only', ' solo preferidos') : '', r.papersOk ? Ls('papers OK', 'papeles OK') : ''].filter(Boolean);
  return [tr, k, a].concat(extra).join(' · ');
}
function papersText(p) {
  if (!p) return '';
  const b = []; if (!p.w9) b.push('W-9'); if (!p.coi) b.push('COI'); else if (p.coiExp && p.coiExp < new Date().toISOString().slice(0, 10)) b.push(Ls('COI expired', 'COI vencido'));
  if ((p.licMissing || []).length) b.push(Ls('license', 'licencia'));
  return b.length ? '⚠ ' + b.join(', ') : '✅';
}
function areaText(a) { if (!a) return '—'; if (a.any) return Ls('anywhere', 'cualquier lugar'); return (a.states || []).map(x => x.toUpperCase()).join(' / ') + (a.zip ? ' · ' + a.zip : '') || '—'; }

/* inline "are you sure" — no confirm() */
function Confirm({ label, yes, onYes, kind, data }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" style={btn(kind)} data-sg={data} onClick={() => setAsk(true)}>{label}</button>;
  return <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}><span style={{ fontSize: 12, color: C.text2 }}>{Ls('Sure?', '¿Seguro?')}</span>
    <button type="button" style={btn('go')} data-sg-yes={data} onClick={() => { setAsk(false); onYes(); }}>✓ {yes || Ls('Yes', 'Sí')}</button>
    <button type="button" style={btn()} onClick={() => setAsk(false)}>✕</button></span>;
}
function Switch({ on, onChange, disabled, label, sub, data }) {
  return <label data-sg-switch={data} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 0', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 }}>
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => !disabled && onChange(!on)}
      style={{ flex: '0 0 auto', width: 44, height: 24, borderRadius: 999, border: 'none', background: on ? C.teal : '#CBD5E1', position: 'relative', cursor: disabled ? 'default' : 'pointer', marginTop: 2 }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 18, height: 18, borderRadius: 999, background: C.white, transition: 'left .15s' }} />
    </button>
    <span><b style={{ fontSize: 14 }}>{label}</b> <span style={tag(on ? C.greenBg : '#F1F5F9', on ? C.green : C.text2)}>{on ? 'ON' : 'OFF'}</span>{sub && <span style={{ display: 'block', fontSize: 12, color: C.text2, marginTop: 2 }}>{sub}</span>}</span>
  </label>;
}

function RuleForm({ D, init, onSave, onCancel }) {
  const [g, setG] = useState(() => init || { name: '', rule: { trade: '', kinds: [], states: [], areas: [], radiusMi: '', preferredOnly: false, papersOk: false } });
  const r = g.rule, set = p => setG({ ...g, rule: { ...r, ...p } });
  const tog = (k, v) => set({ [k]: r[k].indexOf(v) > -1 ? r[k].filter(x => x !== v) : r[k].concat([v]) });
  const auto = () => { const tr = (D.trades.find(t => t.id === r.trade) || {}).en || ''; const k = r.kinds.length ? (r.kinds.every(x => x === 'residential' || x === 'insurance') ? 'Residential/Insurance' : 'Commercial') : ''; const a = [].concat(r.states.map(x => x.toUpperCase()), r.areas.map(x => (D.areas.find(y => y.id === x) || {}).en)).join('/'); return [tr, k, a].filter(Boolean).join(' — '); };
  return <div style={{ ...card, background: C.bg }} data-sg-form="1">
    <div style={{ display: 'grid', gap: 8 }}>
      <input data-sg-name="1" value={g.name} placeholder={auto() || Ls('Group name', 'Nombre del grupo')} onChange={e => setG({ ...g, name: e.target.value })} style={{ padding: 8, border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 14 }} />
      <select data-sg-trade="1" value={r.trade} onChange={e => set({ trade: e.target.value })} style={{ padding: 8, border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 14 }}>
        <option value="">{Ls('Trade…', 'Oficio…')}</option>{D.trades.map(t => <option key={t.id} value={t.id}>{t.en}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{D.kinds.map(k => <button key={k.id} type="button" data-sg-kind={k.id} style={pill(r.kinds.indexOf(k.id) > -1)} onClick={() => tog('kinds', k.id)}>{KIND_EMO[k.id]} {k.en}</button>)}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{ST.map(x => <button key={x} type="button" data-sg-state={x} style={pill(r.states.indexOf(x) > -1)} onClick={() => tog('states', x)}>{x.toUpperCase()}</button>)}
        {D.areas.map(a => <button key={a.id} type="button" data-sg-area={a.id} style={pill(r.areas.indexOf(a.id) > -1)} onClick={() => tog('areas', a.id)}>📍 {a.en}</button>)}</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
        <label>{Ls('Within', 'A')} <input type="number" min="0" value={r.radiusMi || ''} onChange={e => set({ radiusMi: e.target.value })} style={{ width: 70, padding: 4, border: `1px solid ${C.line}`, borderRadius: 6 }} /> {Ls('mi of the job', 'mi del trabajo')}</label>
        <select value={r.preferredOnly || ''} onChange={e => set({ preferredOnly: e.target.value || false })} style={{ padding: 4, border: `1px solid ${C.line}`, borderRadius: 6 }}>
          <option value="">{Ls('Everyone', 'Todos')}</option><option value="commercial">⭐ {Ls('Commercial preferred only', 'Solo preferidos comerciales')}</option><option value="residential">🏠 {Ls('Residential preferred only', 'Solo preferidos residenciales')}</option>
        </select>
        <label><input type="checkbox" checked={!!r.papersOk} onChange={e => set({ papersOk: e.target.checked })} /> {Ls('Papers OK only (W-9, COI, license)', 'Solo con papeles OK (W-9, COI, licencia)')}</label>
      </div>
      <div style={{ fontSize: 12, color: C.text2 }}>⛔ {Ls('Do-not-use subs are never in a group.', 'Los subs ⛔ No usar nunca están en un grupo.')}</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" data-sg-save="1" style={btn('go')} disabled={!r.trade} onClick={() => onSave({ ...g, name: g.name.trim() || auto(), custom: true, rule: { ...r, radiusMi: parseInt(r.radiusMi, 10) || undefined } })}>💾 {Ls('Save group', 'Guardar grupo')}</button>
        <button type="button" style={btn()} onClick={onCancel}>{Ls('Cancel', 'Cancelar')}</button>
      </div>
    </div>
  </div>;
}

function SubRow({ x, extra }) {
  return <tr style={{ borderTop: `1px solid ${C.line}` }}>
    <td style={{ padding: '6px 4px', fontWeight: 700 }}>{x.company || x.name || '—'}{x.prefCom ? ' ⭐' : ''}{x.prefRes ? ' 🏠' : ''}<div style={{ fontWeight: 400, fontSize: 11, color: C.text2 }}>{x.inCrm ? 'CRM' : ''}{x.inCrm && x.onBidSite ? ' + ' : ''}{x.onBidSite ? Ls('bid site', 'sitio') : ''}</div></td>
    <td style={{ padding: '6px 4px' }}>{(x.tradeLabels || []).join(', ') || <i style={{ color: C.red }}>{Ls('no trade', 'sin oficio')}</i>}</td>
    <td style={{ padding: '6px 4px' }}>{(x.kinds || []).map(k => KIND_EMO[k]).join(' ') || '—'}</td>
    <td style={{ padding: '6px 4px' }}>{areaText(x.area)}</td>
    <td style={{ padding: '6px 4px' }}>{x.crews || '—'}</td>
    <td style={{ padding: '6px 4px' }}>{statusTag(x.status)}</td>
    <td style={{ padding: '6px 4px' }}>{papersText(x.papers)}</td>
    <td style={{ padding: '6px 4px', whiteSpace: 'nowrap' }}>{x.lastBidAt ? x.lastBidAt.slice(0, 10) : '—'}{x.bids ? ' · ' + x.winRate + '%' : ''}</td>
    {extra !== undefined && <td style={{ padding: '6px 4px' }}>{extra}</td>}
  </tr>;
}
function SubTable({ list, extraHead, extra }) {
  return <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
    <thead><tr style={{ textAlign: 'left', color: C.text2 }}><th>{Ls('Sub', 'Sub')}</th><th>{Ls('Trades', 'Oficios')}</th><th>{Ls('Kinds', 'Tipos')}</th><th>{Ls('Area', 'Zona')}</th><th>{Ls('Crews', 'Cuadrillas')}</th><th>{Ls('Status', 'Estado')}</th><th>{Ls('Papers', 'Papeles')}</th><th>{Ls('Last bid · wins', 'Última oferta · ganadas')}</th>{extraHead && <th>{extraHead}</th>}</tr></thead>
    <tbody>{list.map(x => <SubRow key={x.key} x={x} extra={extra ? extra(x) : undefined} />)}</tbody></table></div>;
}

function GroupCard({ g, D, byKey, canAdmin, canEdit, run, open, setOpen }) {
  const [pv, setPv] = useState(null), [jobId, setJobId] = useState('');
  const ms = g.members.map(k => byKey[k]).filter(Boolean);
  function loadPv(jid) { setPv('…'); api('sub-groups', { op: 'preview', id: g.id, jobId: jid || '' }).then(setPv).catch(e => setPv({ error: e.message })); }
  useEffect(() => { if (open && g.rule && pv === null) loadPv(''); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  return <div style={{ ...card, borderLeft: `4px solid ${g.autoInvite ? C.teal : C.line}` }} data-sg-group={g.id}>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <button type="button" onClick={() => setOpen(open ? '' : g.id)} data-sg-open={g.id} style={{ border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer', padding: 0, flex: '1 1 260px' }}>
        <div style={{ fontWeight: 800, fontSize: 14, color: C.text }}>{g.emoji ? g.emoji + ' ' : ''}{g.name} <span style={tag(C.tealBg, C.tealDk)}>{g.n} {Ls('members', 'miembros')}</span>{g.rule && <span style={tag(g.papersOkN ? C.greenBg : C.amberBg, g.papersOkN ? C.green : C.amber)}>{g.papersOkN} {Ls('papers OK', 'papeles OK')}</span>}{g.auto && <span style={tag('#F1F5F9', C.text2)}>{Ls('default', 'predeterminado')}</span>}</div>
        <div style={{ fontSize: 12, color: C.text2, marginTop: 2 }}>{ruleText(g.rule, D)}</div>
      </button>
      {g.rule && <Switch data={'g-' + g.id} on={g.autoInvite} disabled={!canAdmin} label={Ls('Auto-invite', 'Auto-invitar')} onChange={v => run({ op: 'groupauto', id: g.id, on: v }, v ? Ls('Auto-invite on for this group', 'Auto-invitar activado para este grupo') : Ls('Auto-invite off for this group', 'Auto-invitar desactivado'))} />}
      <span style={{ color: C.text2 }}>{open ? '▴' : '▾'}</span>
    </div>
    {open && <div style={{ marginTop: 10 }}>
      {g.rule && <div style={{ background: C.goldBg, border: `1px solid #FCD34D`, borderRadius: 8, padding: 10, marginBottom: 10 }} data-sg-preview="1">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
          <b style={{ fontSize: 13 }}>👀 {Ls('Who would be invited', 'A quién se invitaría')}</b>
          <select value={jobId} onChange={e => { setJobId(e.target.value); loadPv(e.target.value); }} style={{ padding: 4, border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 12, maxWidth: 260 }}>
            <option value="">{Ls('A sample job', 'Un trabajo de ejemplo')}</option>{D.jobs.map(j => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </div>
        {pv === '…' && <div style={{ fontSize: 12 }}>…</div>}
        {pv && pv.error && <div style={{ fontSize: 12, color: C.red }}>{pv.error}</div>}
        {pv && pv.job && <div style={{ fontSize: 12 }}>
          <div style={{ color: C.text2 }}>{pv.sample ? Ls('Sample: ', 'Ejemplo: ') : ''}<b>{pv.job.title}</b> · {pv.job.address || ''} · {pv.job.projectType || 'commercial'}{pv.private ? ' · 🔒 ' + (pv.preferredGroup === 'residential' ? Ls('only 🏠 Residential preferred', 'solo 🏠 preferidos residenciales') : Ls('only ⭐ Commercial preferred', 'solo ⭐ preferidos comerciales')) : ''}</div>
          {!pv.fits.ok && <div style={{ color: C.amber }}>⚠ {Ls('This group does not fit that job: ', 'Este grupo no encaja con ese trabajo: ')}{pv.fits.why.join(', ')}</div>}
          <div style={{ marginTop: 4 }}><b>{pv.would.length}</b> {Ls('would be invited', 'serían invitados')}: {pv.would.map(k => (byKey[k] || {}).company || k).join(' · ') || '—'}</div>
          {pv.skipped && <div style={{ color: C.text2, marginTop: 2 }}>{Ls('Left out', 'Fuera')}: {[['papers', Ls('papers missing', 'faltan papeles')], ['unapproved', Ls('not approved', 'no aprobados')], ['dnu', '⛔'], ['notPreferred', Ls('not preferred (private job)', 'no preferidos (privado)')], ['invited', Ls('already invited', 'ya invitados')]].filter(([k]) => pv.skipped[k]).map(([k, l]) => pv.skipped[k] + ' ' + l).join(' · ') || '—'}</div>}
          <div style={{ color: C.text2, marginTop: 4 }}>{Ls('A preview — nothing is sent.', 'Vista previa — no se envía nada.')}</div>
        </div>}
      </div>}
      <SubTable list={ms} />
      {canEdit && <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
        {g.archived ? <button type="button" style={btn()} onClick={() => run({ op: 'restore', id: g.id }, Ls('Group restored', 'Grupo restaurado'))}>↩ {Ls('Restore', 'Restaurar')}</button>
          : <Confirm data={'arch-' + g.id} label={'🗄 ' + Ls('Archive group', 'Archivar grupo')} yes={Ls('Archive', 'Archivar')} onYes={() => run({ op: 'archive', id: g.id }, Ls('Group archived (kept)', 'Grupo archivado (se guarda)'))} />}
      </div>}
    </div>}
  </div>;
}

function FixTrades({ x, row, D, run }) {
  const [sel, setSel] = useState([]), [pick, setPick] = useState('');
  const add = id => id && setSel(s => s.indexOf(id) > -1 ? s : s.concat([id]));
  const lab = id => (D.trades.find(t => t.id === id) || {}).en || id;
  return <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
    {(row.suggest || []).length > 0 && <span style={{ fontSize: 12, color: C.text2 }}>💡 {Ls('Suggestion', 'Sugerencia')}:</span>}
    {(row.suggest || []).map(id => <button key={id} type="button" data-sg-sug={id} style={pill(sel.indexOf(id) > -1, { borderStyle: 'dashed' })} onClick={() => setSel(s => s.indexOf(id) > -1 ? s.filter(y => y !== id) : s.concat([id]))}>{lab(id)}</button>)}
    <select value={pick} onChange={e => { add(e.target.value); setPick(''); }} style={{ padding: 4, border: `1px solid ${C.line}`, borderRadius: 6, fontSize: 12 }}><option value="">+ {Ls('trade', 'oficio')}</option>{D.trades.map(t => <option key={t.id} value={t.id}>{t.en}</option>)}</select>
    {sel.filter(id => (row.suggest || []).indexOf(id) < 0).map(id => <span key={id} style={pill(true)}>{lab(id)} <span style={{ cursor: 'pointer' }} onClick={() => setSel(s => s.filter(y => y !== id))}>✕</span></span>)}
    {sel.length > 0 && <Confirm kind="go" data={'fixt-' + x.key} label={'✓ ' + Ls('Set trades', 'Poner oficios')} yes={Ls('Set', 'Poner')} onYes={() => run({ op: 'fix', key: x.key, fix: { trades: sel } }, Ls('Trades set', 'Oficios puestos'))} />}
  </div>;
}
function FixChips({ x, opts, field, run, label }) {
  const [sel, setSel] = useState([]);
  return <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
    {opts.map(([id, l]) => <button key={id} type="button" style={pill(sel.indexOf(id) > -1)} onClick={() => setSel(s => s.indexOf(id) > -1 ? s.filter(y => y !== id) : s.concat([id]))}>{l}</button>)}
    {sel.length > 0 && <Confirm kind="go" data={'fix' + field + '-' + x.key} label={'✓ ' + label} onYes={() => run({ op: 'fix', key: x.key, fix: { [field]: sel } }, Ls('Saved', 'Guardado'))} />}
  </div>;
}

function Cleanup({ D, byKey, run, canEdit }) {
  const cl = D.cleanup, [sec, setSec] = useState('noTrade');
  const secs = [['noTrade', Ls('No trade', 'Sin oficio'), cl.noTrade], ['messyTrade', Ls('Messy / unknown trade text', 'Texto de oficio confuso'), cl.messyTrade], ['noKind', Ls('No kind of work', 'Sin tipo de trabajo'), cl.noKind],
    ['noArea', Ls('No service area', 'Sin zona de servicio'), cl.noArea], ['dupes', Ls('Possible duplicates', 'Posibles duplicados'), cl.dupes], ['papers', Ls('Papers missing / expired', 'Papeles faltan / vencidos'), cl.papers]];
  const rows = (secs.find(s => s[0] === sec) || [])[2] || [];
  const archBtn = x => canEdit && (x.archivedAt ? <button type="button" style={btn()} onClick={() => run({ op: 'subrestore', key: x.key }, Ls('Restored', 'Restaurado'))}>↩</button>
    : <Confirm data={'subarch-' + x.key} label={'🗄 ' + Ls('Archive', 'Archivar')} yes={Ls('Archive', 'Archivar')} onYes={() => run({ op: 'subarchive', key: x.key, why: 'cleanup: ' + sec }, Ls('Archived (kept, never deleted)', 'Archivado (se guarda)'))} />);
  return <div data-sg-cleanup="1">
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>{secs.map(([k, l, list]) => <button key={k} type="button" data-sg-sec={k} style={pill(sec === k)} onClick={() => setSec(k)}>{l} ({list.length})</button>)}</div>
    {!rows.length && <div style={{ ...card, color: C.text2 }}>✅ {Ls('Nothing here.', 'Nada aquí.')}</div>}
    {sec === 'dupes' ? rows.map((g, i) => <div key={i} style={card} data-sg-dupe={i}>
      <div style={{ fontSize: 12, color: C.text2, marginBottom: 6 }}>{Ls('Same ', 'Mismo ')}{g.by.map(b => ({ company: Ls('company name', 'nombre'), phone: Ls('phone', 'teléfono'), email: 'e-mail' }[b])).join(' + ')}</div>
      {g.keys.map((k, j) => { const x = byKey[k] || { key: k }; return <div key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0' }}>
        <b style={{ flex: '1 1 200px' }}>{x.company || x.name || k}</b><span style={{ fontSize: 12 }}>{(x.tradeLabels || []).join(', ')}</span>{statusTag(x.status)}
        {canEdit && j > 0 && <Confirm data={'merge-' + k} label={'🔗 ' + Ls('Same sub — count as ', 'Mismo sub — contar como ') + ((byKey[g.keys[0]] || {}).company || '')} yes={Ls('Merge', 'Unir')} onYes={() => run({ op: 'merge', key: k, into: g.keys[0] }, Ls('Counted as one (both records kept)', 'Contados como uno (se guardan ambos)'))} />}
      </div>; })}
    </div>) : rows.slice(0, 200).map(row => { const x = byKey[row.key]; if (!x) return null; return <div key={row.key} style={card} data-sg-row={row.key}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
        <b style={{ flex: '1 1 200px' }}>{x.company || x.name || '—'}</b>{statusTag(x.status)}<span style={{ fontSize: 12, color: C.text2 }}>{(x.tradesTyped || []).length ? Ls('typed: ', 'escrito: ') + x.tradesTyped.join(' | ') : ''}</span>{archBtn(x)}
      </div>
      {sec === 'messyTrade' && <div style={{ fontSize: 12, marginBottom: 6 }}>{row.messy.length ? <span>{Ls('Several trades in one box: ', 'Varios oficios en una casilla: ')}<i>{row.messy.join(' | ')}</i>. </span> : null}{row.unknown.length ? <span style={{ color: C.amber }}>{Ls('Not a known trade: ', 'No es un oficio conocido: ')}<i>{row.unknown.join(' | ')}</i></span> : null}{(x.tradeLabels || []).length ? <span style={{ color: C.text2 }}> {Ls('Reads as: ', 'Se lee como: ')}{x.tradeLabels.join(', ')}</span> : null}</div>}
      {canEdit && (sec === 'noTrade' || sec === 'messyTrade') && <FixTrades x={x} row={row} D={D} run={run} />}
      {canEdit && sec === 'noKind' && <FixChips x={x} field="kinds" run={run} label={Ls('Set kinds', 'Poner tipos')} opts={D.kinds.map(k => [k.id, KIND_EMO[k.id] + ' ' + k.en])} />}
      {canEdit && sec === 'noArea' && <FixChips x={x} field="states" run={run} label={Ls('Set states', 'Poner estados')} opts={ST.map(s => [s, s.toUpperCase()])} />}
      {sec === 'papers' && <div style={{ fontSize: 12, color: row.expired ? C.red : C.amber }}>⚠ {row.why.join(', ')} — {Ls('ask the sub to upload on My Documents (bid site) or file it on their CRM page.', 'pida al sub que suba en Mis documentos o archívelo en su página del CRM.')}</div>}
    </div>; })}
  </div>;
}

export function SubGroupsPanel({ showToast }) {
  const [D, setD] = useState(null), [err, setErr] = useState(''), [tab, setTab] = useState('groups'), [open, setOpen] = useState(''), [form, setForm] = useState(false), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [logs, setLogs] = useState(null), [showSug, setShowSug] = useState(false);
  function load() { api('sub-groups', { op: 'get' }).then(r => { setD(r); setErr(''); }).catch(e => setErr(e.message || 'Could not load')); }
  useEffect(load, []);
  async function run(body, ok) { setBusy(true); try { await api('sub-groups', body); if (ok) showToast(ok); load(); } catch (e) { showToast(e.message || Ls('Not saved', 'No guardado'), 'error'); } setBusy(false); }
  const byKey = useMemo(() => { const m = {}; (D ? D.subs : []).forEach(x => { m[x.key] = x; }); return m; }, [D]);
  if (err) return <div style={{ ...card, color: C.red }} data-sg-err="1">{err}</div>;
  if (!D) return <div style={card}>…</div>;
  const live = D.groups.filter(g => !g.archived), arch = D.groups.filter(g => g.archived);
  const subs = D.subs.filter(x => !q || [x.company, x.name].concat(x.tradeLabels || []).join(' ').toLowerCase().includes(q.toLowerCase()));
  const tabs = [['groups', '👥 ' + Ls('Groups', 'Grupos') + ' (' + live.length + ')'], ['subs', '🔨 ' + Ls('All subs', 'Todos los subs') + ' (' + D.subs.length + ')'], ['cleanup', '🧹 ' + Ls('Clean up', 'Limpiar')], ['gaps', '🕳 ' + Ls('Gaps', 'Huecos') + ' (' + D.gaps.filter(x => x.eligible < 3).length + ')'], ['auto', '⚙️ ' + Ls('Auto-invite', 'Auto-invitar') + (D.settings.autoInvite ? ' · ON' : ' · OFF')]];
  return <div data-sg-panel="1" style={{ maxWidth: 1100 }}>
    <h2 style={{ margin: '0 0 4px', fontSize: 20, color: C.text }}>👥 {Ls('Sub groups', 'Grupos de subs')}</h2>
    <div style={{ fontSize: 13, color: C.text2, marginBottom: 10 }}>{Ls('The right subs in the right groups — what ✉️ Invite subs and auto-invite use. Staff only; subs never see this.', 'Los subs correctos en los grupos correctos. Solo personal; los subs nunca lo ven.')}</div>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>{tabs.map(([k, l]) => <button key={k} type="button" data-sg-tab={k} style={pill(tab === k, { fontSize: 13, padding: '6px 12px' })} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'groups' && <div>
      {D.canEdit && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <button type="button" data-sg-new="1" style={btn('go')} onClick={() => setForm(!form)}>➕ {Ls('New group', 'Nuevo grupo')}</button>
        {D.suggested.length > 0 && <button type="button" data-sg-sugopen="1" style={btn()} onClick={() => setShowSug(!showSug)}>✨ {Ls('Default groups', 'Grupos predeterminados')} ({D.suggested.length})</button>}
      </div>}
      {form && <RuleForm D={D} onCancel={() => setForm(false)} onSave={g => { setForm(false); run({ op: 'save', group: g }, Ls('Group saved', 'Grupo guardado')); }} />}
      {showSug && <div style={{ ...card, background: C.bg }} data-sg-suggested="1">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}><b style={{ flex: 1 }}>{Ls('Trade × kind × state, where at least 2 approved subs fit', 'Oficio × tipo × estado, con al menos 2 subs aprobados')}</b>
          <Confirm kind="go" data="defaults" label={'✨ ' + Ls('Make all ', 'Crear los ') + D.suggested.length} yes={Ls('Make them', 'Crearlos')} onYes={() => run({ op: 'defaults' }, Ls('Default groups made (auto-invite off on each)', 'Grupos creados (auto-invitar apagado)'))} /></div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{D.suggested.map(g => <button key={g.id} type="button" style={pill(false)} disabled={busy} onClick={() => run({ op: 'defaults', ids: [g.id] }, Ls('Group made', 'Grupo creado'))}>➕ {g.name} ({g.n})</button>)}</div>
      </div>}
      {!live.length && <div style={{ ...card, color: C.text2 }}>{Ls('No groups yet — tap ✨ Default groups to make the trade × kind × state set in one go.', 'Aún no hay grupos — toque ✨ Grupos predeterminados.')}</div>}
      {live.map(g => <GroupCard key={g.id} g={g} D={D} byKey={byKey} canAdmin={D.canAdmin} canEdit={D.canEdit} run={run} open={open === g.id} setOpen={setOpen} />)}
      {arch.length > 0 && <details style={{ marginTop: 10 }}><summary style={{ cursor: 'pointer', color: C.text2, fontSize: 13 }}>🗄 {Ls('Archived groups', 'Grupos archivados')} ({arch.length})</summary>{arch.map(g => <GroupCard key={g.id} g={g} D={D} byKey={byKey} canAdmin={false} canEdit={D.canEdit} run={run} open={open === g.id} setOpen={setOpen} />)}</details>}
    </div>}
    {tab === 'subs' && <div><input value={q} onChange={e => setQ(e.target.value)} placeholder={Ls('Search company or trade', 'Buscar empresa u oficio')} style={{ padding: 8, border: `1px solid ${C.line}`, borderRadius: 6, width: '100%', maxWidth: 360, marginBottom: 8, fontSize: 14 }} /><div style={card}><SubTable list={subs} /></div></div>}
    {tab === 'cleanup' && <Cleanup D={D} byKey={byKey} run={run} canEdit={D.canEdit} />}
    {tab === 'gaps' && <div style={card} data-sg-gaps="1"><div style={{ fontSize: 13, color: C.text2, marginBottom: 8 }}>{Ls('Trade × kind × state with fewer than 3 eligible subs (approved, not ⛔, papers OK). "Any" counts them without the papers check.', 'Oficio × tipo × estado con menos de 3 subs elegibles.')}</div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}><thead><tr style={{ textAlign: 'left', color: C.text2 }}><th>{Ls('Trade', 'Oficio')}</th><th>{Ls('Kind', 'Tipo')}</th><th>{Ls('State', 'Estado')}</th><th>{Ls('Eligible', 'Elegibles')}</th><th>{Ls('Any', 'Todos')}</th></tr></thead>
        <tbody>{D.gaps.map((x, i) => <tr key={i} style={{ borderTop: `1px solid ${C.line}` }}><td style={{ padding: 4 }}>{x.label}</td><td>{x.kind}</td><td>{x.state}</td><td style={{ color: x.eligible ? C.amber : C.red, fontWeight: 700 }}>{x.eligible}</td><td>{x.any}</td></tr>)}</tbody></table></div>}
    {tab === 'auto' && <div data-sg-auto="1">
      <div style={card}>
        <Switch data="master" on={D.settings.autoInvite} disabled={!D.canAdmin || busy} label={Ls('Auto-invite subs from groups', 'Auto-invitar subs de los grupos')}
          sub={Ls('When a job goes on the bid site, the members of the groups that fit it (approved, papers OK, not ⛔, not invited yet) are invited through the same invite as today. Default OFF — while it is OFF nothing is ever sent.', 'Cuando un trabajo se publica, se invita a los miembros elegibles de los grupos que encajan. Apagado por defecto.')}
          onChange={v => run({ op: 'settings', autoInvite: v }, v ? Ls('Auto-invite ON', 'Auto-invitar ACTIVADO') : Ls('Auto-invite OFF', 'Auto-invitar APAGADO'))} />
        <Switch data="approval" on={D.settings.approval} disabled={!D.canAdmin || busy} label={Ls('Ask on ✅ Approvals first', 'Preguntar primero en ✅ Aprobaciones')}
          sub={Ls('ON: one "Auto-invite N subs to <job>" item waits on ✅ Approvals; nobody is invited until a person approves it. OFF: the invites go at once (evening invites still wait for 7 AM).', 'ACTIVADO: un elemento espera en ✅ Aprobaciones.')}
          onChange={v => run({ op: 'settings', approval: v }, Ls('Saved', 'Guardado'))} />
        <div style={{ fontSize: 12, color: C.text2, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>{Ls('Each group has its own Auto-invite switch (default OFF) on 👥 Groups. Each job can override it (✉️ Invite subs → Auto-invite on this job). A private or residential job invites only the ⭐ Commercial / 🏠 Residential preferred subs of those groups. The e-mail is the same as a manual invite.', 'Cada grupo tiene su interruptor (apagado). Cada trabajo puede cambiarlo.')}
          {!D.canAdmin && <div style={{ color: C.amber, marginTop: 4 }}>{Ls('Only an Admin turns these on or off.', 'Solo un Admin los activa o apaga.')}</div>}
          {D.settings.updatedAt && <div style={{ marginTop: 4 }}>{Ls('Last changed ', 'Cambiado ')}{String(D.settings.updatedAt).slice(0, 16).replace('T', ' ')} · {D.settings.updatedBy}</div>}</div>
      </div>
      <div style={card}><button type="button" style={btn()} onClick={() => api('sub-groups', { op: 'log' }).then(r => setLogs(r.log || [])).catch(() => setLogs([]))}>📜 {Ls('Auto-invite log', 'Registro')}</button>
        {logs && <div style={{ marginTop: 8, fontSize: 12 }}>{!logs.length ? <i>{Ls('Nothing yet.', 'Nada aún.')}</i> : logs.map((l, i) => <div key={i} style={{ borderTop: `1px solid ${C.line}`, padding: '4px 0' }}>{String(l.at).slice(0, 16).replace('T', ' ')} · <b>{l.what}</b>{l.jobTitle ? ' · ' + l.jobTitle : ''}{l.n != null ? ' · ' + l.n + Ls(' subs', ' subs') : ''}{l.why ? ' · ' + l.why : ''}{l.by ? ' · ' + l.by : ''}</div>)}</div>}</div>
    </div>}
  </div>;
}

/* ✉️ Invite subs → "👥 Invite a group": ticks the group's members in the existing picker (onPick); the person reviews and sends as today */
export function GroupInvite({ job, onPick, showToast }) {
  const [d, setD] = useState(null), [open, setOpen] = useState(false), [all, setAll] = useState(false);
  function load() { api('sub-groups', { op: 'forjob', jobId: job.id }).then(setD).catch(e => setD({ error: e.message || 'x', code: 403 })); }
  useEffect(() => { if (open && !d) load(); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  async function setAuto(v) { try { await api('sub-groups', { op: 'jobauto', jobId: job.id, value: v }); showToast(Ls('Saved', 'Guardado')); load(); } catch (e) { showToast(e.message, 'error'); } }
  const gl = d && d.groups ? d.groups.filter(g => all || g.fits) : [];
  return <div data-sg-invite="1" style={{ marginBottom: 10, border: `1px solid ${C.line}`, borderRadius: 8, background: open ? C.tealBg : C.white }}>
    <button type="button" data-sg-invite-open="1" onClick={() => setOpen(!open)} style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', padding: '10px 12px', cursor: 'pointer', fontWeight: 800, fontSize: 13, color: C.tealDk }}>
      👥 {Ls('Invite a group', 'Invitar a un grupo')} <span style={{ fontWeight: 500, color: C.text2, fontSize: 12 }}>— {Ls('ticks the group in the list below; you review and send', 'marca el grupo abajo; usted revisa y envía')}</span><span style={{ float: 'right' }}>{open ? '▴' : '▾'}</span>
    </button>
    {open && <div style={{ padding: '0 12px 12px' }}>
      {!d && <div style={{ fontSize: 12 }}>…</div>}
      {d && d.error && <div style={{ fontSize: 12, color: C.text2 }}>{d.error}</div>}
      {d && d.groups && <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
          {gl.map(g => <button key={g.id} type="button" data-sg-pick={g.name} disabled={!g.n} style={pill(false, { opacity: g.n ? 1 : 0.5 })} onClick={() => { onPick(g.members, g); showToast('👥 ' + g.name + ' — ' + g.members.length + Ls(' ticked. Review, then tap Invite.', ' marcados. Revise y toque Invitar.')); }}>
            {g.fits ? '' : '· '}{g.name} ({g.n}){g.rule && g.members.some(m => !m.papersOk) ? ' ⚠' : ''}</button>)}
          {!gl.length && <span style={{ fontSize: 12, color: C.text2 }}>{Ls('No group fits this job’s trades / kind / place.', 'Ningún grupo encaja con este trabajo.')}</span>}
          <button type="button" style={pill(all, { fontWeight: 500 })} onClick={() => setAll(!all)}>{all ? Ls('Only groups that fit', 'Solo los que encajan') : Ls('Show all groups', 'Ver todos los grupos')}</button>
        </div>
        <div style={{ fontSize: 12, color: C.text2, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }} data-sg-jobauto="1">
          {Ls('Auto-invite on this job:', 'Auto-invitar en este trabajo:')}
          {[['', Ls('Follow the groups', 'Seguir los grupos')], ['on', Ls('On', 'Sí')], ['off', Ls('Off', 'No')]].map(([v, l]) => <button key={v || 'x'} type="button" data-sg-jobauto-v={v || 'inherit'} style={pill((d.autoInvite || '') === v)} onClick={() => setAuto(v)}>{l}</button>)}
          {!d.master && <span>· {Ls('company switch is OFF — nothing is sent automatically', 'el interruptor general está APAGADO — no se envía nada')}</span>}
        </div>
        <div style={{ fontSize: 11, color: C.text2, marginTop: 4 }}>⚠ = {Ls('some members are missing papers for this trade', 'a algunos les faltan papeles para este oficio')}</div>
      </>}
    </div>}
  </div>;
}
export default SubGroupsPanel;
