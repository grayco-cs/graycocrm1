/* patch PLANSCOPE (owner 12/11: "a plans-to-bid assistant"): the bid site's staff job page → 📐 Scopes from plans.
   · 📐 Build scopes from plans → netlify/functions/planscope.js (op build; the reading runs in the background) → per-trade DRAFT scopes:
     inclusions, exclusions / by others, sheet & spec references, counts with their source (🔵 stated in a schedule / table, 🟡 added up,
     blank = not known — never a guessed number), the bid checklist. No prices, no labor, no material lists — ever.
   · staff edit the drafts here (one line per item, "(A-501)" at the end = its reference) → 💾 Save → "Publish to bid site" (the ONLY
     way a draft reaches a sub; it lands in the job's trade scopes, mode 'claude'). 🏠 "We also self-perform" is staff-only.
   · 📊 Bid coverage per trade (invited / viewed / bids / low–high / checklist; 0 bids red) · the alert preview · the auto draft (prices only
     for estimating roles — the server decides) · ⚙ settings for Owners / admins (trades our crews do, flag %s, scope rules).
   Loads when a person opens it; no timers, no pop-ups. Staff only (the server answers 401 / 403 to anyone else). */
import React, { useState } from 'react';
import { authToken } from './auth.js';
import { curLang } from './i18n.jsx';

const Ls = (en, es) => curLang() === 'es' ? es : en;
const C = { gold: '#D4A017', goldBg: '#fbf3d9', goldTx: '#8a6a07', text: '#22272b', mut: '#6b737b', line: '#e3e6ea', bg: '#f4f5f7', red: '#a5332a', redBg: '#fdeceb', grn: '#22743d', grnBg: '#e8f5ec', blu: '#2457b8', bluBg: '#e8f0fd', yel: '#8a6200', yelBg: '#fff6dd', white: '#fff' };
const pill = (bg, fg) => ({ display: 'inline-block', padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, marginRight: 4, background: bg, color: fg });
const btn = (p) => ({ border: `1px solid ${p ? C.gold : '#d5d9de'}`, borderRadius: 8, padding: '7px 12px', fontWeight: 600, background: p ? C.gold : C.white, color: p ? C.white : C.text, fontSize: 12.5, cursor: 'pointer', marginRight: 6, marginBottom: 6 });
const th = { fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '.8px', color: '#7a828a', textAlign: 'left', padding: '6px 8px', borderBottom: '1px solid #dfe2e6' };
const td = { padding: '7px 8px', borderBottom: '1px solid #f0f1f3', verticalAlign: 'top', fontSize: 13 };
const money = n => n == null || !isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString('en-US');
export const confBadge = c => c === 'stated' ? <span title={Ls('Stated in a schedule / table', 'Indicado en una tabla')}>🔵</span> : c === 'derived' ? <span title={Ls('Added up from stated items — check', 'Sumado — verificar')}>🟡</span> : <span style={{ color: C.mut }}>—</span>;

async function call(method, body, qs) {
  const tk = await authToken();
  const r = await fetch('/.netlify/functions/planscope' + (qs || ''), { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.error || ('The server answered ' + r.status));
  return j;
}
/* one line per item; "(ref)" at the end is the sheet / spec reference */
const linesOut = l => (l || []).map(x => x.text + (x.ref ? ' (' + x.ref + ')' : '')).join('\n');
const linesIn = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const m = /^(.*?)\s*\(([^()]{1,80})\)\s*$/.exec(x); return m ? { text: m[1], ref: m[2] } : { text: x, ref: '' }; });

function DraftCard({ d, onChange, canEdit }) {
  const set = (k, v) => onChange(Object.assign({}, d, { [k]: v }));
  const ta = { width: '100%', minHeight: 70, border: `1px solid ${C.line}`, borderRadius: 8, padding: 8, fontSize: 12.5, fontFamily: 'inherit', boxSizing: 'border-box' };
  return (
    <div data-ps-draft={d.trade} style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, marginBottom: 10, background: d.skip ? C.bg : C.white }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div><b style={{ fontSize: 14 }}>{d.trade}</b> {d.selfPerform && <span data-ps-self="1" style={pill(C.goldBg, C.goldTx)}>🏠 {Ls('We also self-perform', 'También lo hacemos nosotros')}</span>}
          <span style={pill(d.status === 'published' ? C.grnBg : C.yelBg, d.status === 'published' ? C.grn : C.yel)}>{d.status === 'published' ? Ls('Published', 'Publicado') : Ls('Draft', 'Borrador')}</span></div>
        {canEdit && <label style={{ fontSize: 12, color: C.mut }}><input type="checkbox" checked={!d.skip} onChange={e => set('skip', !e.target.checked)} /> {Ls('Publish this trade', 'Publicar esta especialidad')}</label>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 10 }}>
        <div><div style={{ fontWeight: 700, fontSize: 12 }}>{Ls('Includes', 'Incluye')}</div>
          {canEdit ? <textarea data-ps-inc={d.trade} style={ta} value={linesOut(d.inclusions)} onChange={e => set('inclusions', linesIn(e.target.value))} /> : <ul>{(d.inclusions || []).map((x, i) => <li key={i}>{x.text} <span style={{ color: C.blu, fontSize: 11 }}>{x.ref}</span></li>)}</ul>}</div>
        <div><div style={{ fontWeight: 700, fontSize: 12 }}>{Ls('Excludes / by others', 'Excluye / por otros')}</div>
          {canEdit ? <textarea style={ta} value={linesOut(d.exclusions)} onChange={e => set('exclusions', linesIn(e.target.value))} /> : <ul>{(d.exclusions || []).map((x, i) => <li key={i}>{x.text}</li>)}</ul>}</div>
      </div>
      <div style={{ fontWeight: 700, fontSize: 12, marginTop: 8 }}>{Ls('Counts the plans state', 'Cantidades indicadas en los planos')} <span style={{ fontWeight: 400, color: C.mut }}>🔵 {Ls('stated', 'indicado')} · 🟡 {Ls('added up — check', 'sumado — verificar')} · — {Ls('not known', 'no se sabe')}</span></div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}><thead><tr><th style={th}></th><th style={th}>{Ls('Item', 'Concepto')}</th><th style={th}>{Ls('Count', 'Cantidad')}</th><th style={th}>{Ls('Source', 'Fuente')}</th></tr></thead>
        <tbody>{(d.counts || []).length === 0 && <tr><td style={td} colSpan={4}><span style={{ color: C.mut }}>{Ls('None stated.', 'Ninguna indicada.')}</span></td></tr>}
          {(d.counts || []).map((c, i) => <tr key={i} data-ps-count={c.item}><td style={td}>{confBadge(c.conf)}</td><td style={td}>{c.item}</td><td style={td}>{c.qty == null ? '' : c.qty + (c.unit ? ' ' + c.unit : '')}</td><td style={{ ...td, color: C.blu, fontSize: 11.5 }}>{c.source}{c.conf === 'derived' && c.quote ? <div style={{ color: C.mut }}>{c.quote}</div> : null}</td></tr>)}</tbody></table>
      <div style={{ marginTop: 8, fontSize: 12 }}><b>{Ls('References', 'Referencias')}:</b> {(d.refs || []).map(r => r.ref).join(' · ') || '—'}</div>
      <div style={{ fontWeight: 700, fontSize: 12, marginTop: 8 }}>{Ls('The bid must cover', 'La oferta debe cubrir')}</div>
      {canEdit ? <textarea style={{ ...ta, minHeight: 56 }} value={(d.checklist || []).map(c => c.text).join('\n')} onChange={e => set('checklist', e.target.value.split('\n').map(x => x.trim()).filter(Boolean).map(text => ({ text })))} />
        : <div style={{ fontSize: 12 }}>{(d.checklist || []).map(c => '☐ ' + c.text).join(' · ')}</div>}
    </div>
  );
}

export function CoverageTable({ rows, money: showMoney }) {
  return (
    <table data-ps-coverage="1" style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={th}>{Ls('Trade', 'Especialidad')}</th><th style={th}>{Ls('Invited', 'Invitados')}</th><th style={th}>{Ls('Viewed', 'Vieron')}</th><th style={th}>{Ls('Bids', 'Ofertas')}</th>{showMoney && <th style={th}>{Ls('Low – high', 'Baja – alta')}</th>}<th style={th}>{Ls('Checklist', 'Lista')}</th></tr></thead>
      <tbody>{(rows || []).map(r => (
        <tr key={r.trade} data-ps-cov={r.trade} style={r.red ? { background: C.redBg } : null}>
          <td style={{ ...td, fontWeight: 700 }}>{r.trade} {r.selfPerform && <span style={pill(C.goldBg, C.goldTx)}>🏠</span>}</td>
          <td style={td}>{r.invited}</td><td style={td}>{r.viewed}</td>
          <td style={{ ...td, fontWeight: 700, color: r.red ? C.red : r.bids === 1 ? C.yel : C.grn }}>{r.red ? '❌ 0' : r.bids === 1 ? '⚠ 1' : r.bids}</td>
          {showMoney && <td style={td}>{r.low == null ? '—' : money(r.low) + (r.high !== r.low ? ' – ' + money(r.high) : '')}</td>}
          <td style={td}>{r.checklist && r.checklist.total ? r.checklist.covered + ' / ' + r.checklist.total + (r.checklist.company ? <span style={{ color: C.mut, fontSize: 11 }}> {r.checklist.company}</span> : '') : '—'}</td>
        </tr>))}</tbody>
    </table>
  );
}

function SettingsBox({ settings, master, onSaved, showToast }) {
  const [sp, setSp] = useState((settings.selfPerform || []).join(', '));
  const [lo, setLo] = useState(settings.lowPct || 25), [hi, setHi] = useState(settings.highPct || 40);
  const [rules, setRules] = useState(Object.keys(settings.rules || {}).map(t => ({ trade: t, include: (settings.rules[t].include || []).join('\n'), exclude: (settings.rules[t].exclude || []).join('\n'), checklist: (settings.rules[t].checklist || []).join('\n') })));
  const [busy, setBusy] = useState(false);
  const ta = { width: '100%', minHeight: 44, border: `1px solid ${C.line}`, borderRadius: 6, padding: 6, fontSize: 12, fontFamily: 'inherit', boxSizing: 'border-box' };
  async function save() {
    setBusy(true);
    try { const R = {}; rules.forEach(r => { if (r.trade.trim()) R[r.trade.trim()] = { include: r.include.split('\n'), exclude: r.exclude.split('\n'), checklist: r.checklist.split('\n') }; });
      const j = await call('POST', { op: 'settings', selfPerform: sp.split(',').map(x => x.trim()).filter(Boolean), lowPct: +lo, highPct: +hi, rules: R }); onSaved(j.settings); showToast(Ls('Settings saved.', 'Ajustes guardados.')); }
    catch (e) { showToast(e.message, 'error'); } setBusy(false);
  }
  return (
    <div data-ps-settings="1" style={{ border: `1px solid ${C.line}`, borderRadius: 10, padding: 12, marginTop: 10, background: C.white }}>
      <b>⚙ {Ls('Plan-scope settings (Owners / admins)', 'Ajustes (dueños / admins)')}</b>
      <div style={{ fontSize: 12, marginTop: 6 }}>🏠 {Ls('Trades our crews do (still posted to subs — marked for staff only):', 'Especialidades que hacemos (se publican igual):')}</div>
      <input list="ps-master" value={sp} onChange={e => setSp(e.target.value)} style={{ ...ta, minHeight: 0 }} placeholder="Drywall, Paint" />
      <datalist id="ps-master">{(master || []).map(m => <option key={m} value={m} />)}</datalist>
      <div style={{ fontSize: 12, marginTop: 6 }}>📉 {Ls('Flag a bid this % below the others', 'Marcar oferta % abajo')} <input type="number" value={lo} onChange={e => setLo(e.target.value)} style={{ width: 60 }} /> · 📈 {Ls('above', 'arriba')} <input type="number" value={hi} onChange={e => setHi(e.target.value)} style={{ width: 60 }} /></div>
      <div style={{ fontSize: 12, marginTop: 8, fontWeight: 700 }}>{Ls('Scope rules (applied on top of every plan reading)', 'Reglas de alcance')}</div>
      {rules.map((r, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 1fr 1fr', gap: 6, marginTop: 6 }}>
        <input value={r.trade} onChange={e => setRules(rules.map((x, k) => k === i ? { ...x, trade: e.target.value } : x))} list="ps-master" placeholder={Ls('Trade', 'Especialidad')} />
        <textarea style={ta} placeholder={Ls('Always include', 'Siempre incluir')} value={r.include} onChange={e => setRules(rules.map((x, k) => k === i ? { ...x, include: e.target.value } : x))} />
        <textarea style={ta} placeholder={Ls('Always exclude', 'Siempre excluir')} value={r.exclude} onChange={e => setRules(rules.map((x, k) => k === i ? { ...x, exclude: e.target.value } : x))} />
        <textarea style={ta} placeholder={Ls('Checklist items', 'Lista')} value={r.checklist} onChange={e => setRules(rules.map((x, k) => k === i ? { ...x, checklist: e.target.value } : x))} /></div>)}
      <div style={{ marginTop: 8 }}><button type="button" style={btn(false)} onClick={() => setRules(rules.concat([{ trade: '', include: '', exclude: '', checklist: '' }]))}>＋ {Ls('Rule for a trade', 'Regla')}</button>
        <button type="button" style={btn(true)} disabled={busy} onClick={save}>💾 {Ls('Save settings', 'Guardar')}</button></div>
    </div>
  );
}

export function PlanScopeStaff({ job, setJobs, showToast, user }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(null);
  const [drafts, setDrafts] = useState(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [master, setMaster] = useState([]);
  const [showSet, setShowSet] = useState(false);
  const [tab, setTab] = useState('scopes');
  async function load() {
    setErr(''); setBusy('load');
    try { const j = await call('GET', null, '?job=' + encodeURIComponent(job.id)); setV(j); setDrafts(j.ps && j.ps.drafts ? j.ps.drafts : []); }
    catch (e) { setErr(e.message); } setBusy('');
  }
  async function build() {
    setBusy('build');
    try { const j = await call('POST', { op: 'build', jobId: job.id }); showToast(j.background ? Ls('📐 Reading the plans — tap ↻ Refresh in a minute.', '📐 Leyendo los planos — toque ↻ en un minuto.') : Ls('📐 Scopes drafted from the plans.', '📐 Alcances listos.')); await load(); }
    catch (e) { showToast(e.message, 'error'); } setBusy('');
  }
  async function save() {
    setBusy('save');
    try { const j = await call('POST', { op: 'save', jobId: job.id, drafts }); setDrafts(j.drafts); showToast(Ls('Draft saved — nothing sent to subs.', 'Borrador guardado — nada enviado.')); }
    catch (e) { showToast(e.message, 'error'); } setBusy('');
  }
  async function publish() {
    setBusy('publish');
    try { await call('POST', { op: 'save', jobId: job.id, drafts }); const j = await call('POST', { op: 'publish', jobId: job.id });
      setJobs(list => list.map(x => x.id === job.id ? Object.assign({}, x, { tradeScopes: j.tradeScopes, tradesSought: j.tradesSought, tradesPicked: true }) : x));
      showToast(Ls('Published to the bid site: ', 'Publicado: ') + j.published.join(', ')); await load(); }
    catch (e) { showToast(e.message, 'error'); } setBusy('');
  }
  const ps = v && v.ps, run = ps && ps.run, canEdit = true;
  const tabBtn = (k, label) => <button type="button" data-ps-tab={k} onClick={() => setTab(k)} style={{ ...btn(false), background: tab === k ? C.goldBg : C.white, borderColor: tab === k ? C.gold : '#d5d9de' }}>{label}</button>;
  return (
    <div data-ps-card="1" style={{ background: C.white, border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 16 }}>📐 {Ls('Scopes from plans · bid coverage', 'Alcances desde planos · cobertura')}</h3>
        {!open ? <button type="button" data-ps-open="1" style={btn(true)} onClick={() => { setOpen(true); load(); }}>📐 {Ls('Open', 'Abrir')}</button>
          : <span><button type="button" data-ps-build="1" style={btn(true)} disabled={!!busy} onClick={build}>{busy === 'build' ? '⏳' : '📐'} {Ls('Build scopes from plans', 'Crear alcances desde planos')}</button><button type="button" style={btn(false)} onClick={load} disabled={!!busy}>↻ {Ls('Refresh', 'Actualizar')}</button></span>}
      </div>
      {open && err && <div style={{ color: C.red, marginTop: 8 }}>{err}</div>}
      {open && v && <div>
        <div style={{ fontSize: 12, color: C.mut, margin: '8px 0' }}>
          {ps.status === 'running' ? '⏳ ' + Ls('Reading the plans…', 'Leyendo los planos…') : ps.status === 'error' ? '⚠ ' + (ps.why || 'failed') : ps.status === 'idle' ? Ls('Not read yet. Upload the plans / specs, then 📐 Build.', 'Aún no leído.') : ''}
          {run && <span data-ps-run="1"> {Ls('Read', 'Leído')}: {(run.files || []).filter(f => f.read !== 'skipped').length} {Ls('files', 'archivos')} · {run.pages} {Ls('pages', 'páginas')} · {run.aiCalls} {Ls('AI reads', 'lecturas IA')}{run.capped ? ' · ' + Ls('capped (big set — only the first part read)', 'limitado') : ''}{(run.files || []).filter(f => f.read === 'skipped').map(f => ' · ⏭ ' + f.name + ': ' + f.why).join('')}</span>}
          {ps.why && ps.status !== 'error' ? <div>ℹ {ps.why}</div> : null}
        </div>
        <div>{tabBtn('scopes', '📝 ' + Ls('Draft scopes', 'Borradores'))}{tabBtn('coverage', '📊 ' + Ls('Bid coverage', 'Cobertura'))}{tabBtn('alerts', '🔔 ' + Ls('Alert preview', 'Vista de alerta'))}{v.autoDraft && tabBtn('draft', '🧮 ' + Ls('Auto estimate draft', 'Borrador de estimado'))}</div>
        {tab === 'scopes' && <div>
          {(drafts || []).length === 0 ? <div style={{ color: C.mut, fontSize: 13 }}>{Ls('No drafts yet.', 'Sin borradores.')}</div> : (drafts || []).map((d, i) => <DraftCard key={d.id || i} d={d} canEdit={canEdit} onChange={nd => setDrafts(drafts.map((x, k) => k === i ? nd : x))} />)}
          {(drafts || []).length > 0 && <div style={{ marginTop: 6 }}><button type="button" style={btn(false)} disabled={!!busy} onClick={save}>💾 {Ls('Save draft', 'Guardar borrador')}</button>
            <button type="button" data-ps-publish="1" style={btn(true)} disabled={!!busy} onClick={publish}>📢 {Ls('Publish to bid site', 'Publicar en el sitio')}</button>
            <span style={{ fontSize: 11.5, color: C.mut }}>{Ls('Nothing goes to subs until you publish. Prices, labor and material lists are never in a scope.', 'Nada llega a los subs hasta publicar.')}</span></div>}
        </div>}
        {tab === 'coverage' && <CoverageTable rows={v.coverage} money={v.money} />}
        {tab === 'alerts' && <div data-ps-alert="1" style={{ fontSize: 13 }}>{['subdue', 'ourdue2d'].map(k => <div key={k} style={{ border: `1px solid ${C.line}`, borderLeft: `4px solid ${C.gold}`, borderRadius: 8, padding: 10, marginBottom: 8 }}>
          <b>{v.preview[k].title}</b><div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{v.preview[k].lines.join('\n')}</div><div style={{ fontSize: 11, color: C.mut, marginTop: 4 }}>📱 {v.preview[k].text}</div></div>)}
          <div style={{ fontSize: 11.5, color: C.mut }}>{Ls('Sent once to the job\'s estimator (else Owner 1) — a 🔔 CRM notice + a text (quiet hours hold it until 7 AM). Never to subs or customers.', 'Se envía una vez al estimador.')}</div></div>}
        {tab === 'draft' && v.autoDraft && <div style={{ fontSize: 13 }}>{v.autoDraft.skip === 'xactimate' ? <div>🛡 {Ls('Estimated in Xactimate', 'Se estima en Xactimate')}</div> : <div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody>{v.autoDraft.rows.map(r => <tr key={r.trade}><td style={{ ...td, fontWeight: 700 }}>{r.trade}</td><td style={td}>{r.status}{r.sub ? ' — ' + r.sub.company : ''}</td><td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{r.cost == null ? '—' : money(r.cost)}</td></tr>)}</tbody></table>
          {v.tax && v.tax.applies && <div data-ps-mstax="1" style={{ marginTop: 6, fontSize: 12.5 }}>🧾 {v.tax.label} — {Ls('job site in', 'obra en')} {v.tax.state}; {Ls('built into the CRM review total', 'incluido en el total de la revisión del CRM')}</div>}
          <Target3D v={v} Ls={Ls} />
          <div style={{ marginTop: 6 }}><View3D v={v} Ls={Ls} /></div>
          <div style={{ marginTop: 6 }}>{Ls('Open the full bid review (markup, general conditions, Adopt) in the CRM.', 'Abra la revisión completa en el CRM.')} <a href={v.review.link} target="_blank" rel="noopener noreferrer">📋 {Ls('Bid review', 'Revisión')}</a></div></div>}</div>}
        {v.settings && <div style={{ marginTop: 8 }}><button type="button" style={btn(false)} onClick={async () => { if (!showSet && !master.length) { try { const j = await call('GET', null, '?settings=1'); setMaster(j.master || []); } catch (e) {} } setShowSet(!showSet); }}>⚙ {Ls('Settings', 'Ajustes')}</button></div>}
        {showSet && <SettingsBox settings={v.settings} master={master} showToast={showToast} onSaved={st => setV(Object.assign({}, v, { settings: st }))} />}
      </div>}
    </div>
  );
}

/* 🧊 View 3D (staff only — this card is): phase 2's model of the job in PlanBuilder; no model yet → a disabled button that says why */
export function view3dHref(v) {
  const m = v && v.model3d; if (!m || !m.ready) return '';
  let origin = ''; try { origin = new URL(v.review.link).origin; } catch (e) { origin = ''; }
  const u = String(m.url || '');
  if (/^https:\/\//.test(u)) return u;
  if (u.charAt(0) === '/') return origin + u;
  return origin + '/planbuilder/?job=' + encodeURIComponent(v.job.id) + '&view=3d';
}
/* phase 2's 3D estimate: approved → the tentative target (the working number until a real estimate is adopted); not approved → no number */
function Target3D({ v, Ls }) {
  const T = v && v.target; if (!T) return null;
  if (!T.approved) return <div style={{ marginTop: 8 }}><span style={{ background: '#fff6dd', color: '#8a6200', borderRadius: 999, padding: '2px 8px', fontWeight: 600, fontSize: 11.5 }}>🧊 {Ls('3D estimate — needs approval', 'Estimado 3D — necesita aprobación')}</span></div>;
  return <div style={{ marginTop: 8, borderLeft: `4px solid ${T.superseded ? '#c9ced4' : C.blu}`, paddingLeft: 10 }}>
    <b>🧊 {Ls('Tentative target (3D, approved)', 'Meta tentativa (3D, aprobada)')}</b> <span style={{ fontWeight: 700, textDecoration: T.superseded ? 'line-through' : 'none' }}>{T.total != null ? '$' + Math.round(T.total).toLocaleString('en-US') : ''}</span>
    <div style={{ fontSize: 11.5, color: C.mut }}>{T.superseded ? Ls('Superseded by the adopted estimate', 'Reemplazada por el estimado adoptado') : Ls('Working estimate until a real estimate is adopted', 'Estimado de trabajo hasta adoptar uno real')} · {Ls('approved by', 'aprobada por')} {T.approvedBy}</div>
  </div>;
}
function View3D({ v, Ls }) {
  const href = view3dHref(v);
  if (!href) return <button type="button" disabled title={Ls('3D not ready — plans not read yet', '3D no listo — planos sin leer')} style={{ ...btn(false), opacity: 0.55, cursor: 'not-allowed' }}>🧊 {Ls('3D not ready — plans not read yet', '3D no listo — planos sin leer')}</button>;
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ ...btn(false), textDecoration: 'none', display: 'inline-block' }}>🧊 {Ls('View 3D', 'Ver en 3D')}</a>;
}

/* the sub's view of a published plan scope (mode 'claude'): the scope text's sections as the owner's mock — includes / excludes side by side,
   the counts the plans state, what the bid must cover. Any other scope text stays as typed. */
export function psSections(text) {
  const t = String(text || ''); if (!/^INCLUDES:|\nINCLUDES:|YOUR BID MUST COVER/.test(t)) return null;
  const out = { inc: [], exc: [], counts: [], refs: '', must: [] }; let cur = null;
  t.split('\n').forEach(l => { const x = l.trim(); if (!x) return;
    if (/^INCLUDES:/.test(x)) cur = 'inc'; else if (/^EXCLUDED/.test(x)) cur = 'exc'; else if (/^COUNTS STATED/.test(x)) cur = 'counts'; else if (/^YOUR BID MUST COVER/.test(x)) cur = 'must';
    else if (/^REFERENCES:/.test(x)) out.refs = x.replace(/^REFERENCES:\s*/, '');
    else if (cur) out[cur].push(x.replace(/^[•☐]\s*/, '')); });
  return out;
}
export function PsSubScope({ text, T }) {
  const sc = psSections(text); if (!sc) return null;
  const tx = x => T ? <T text={x} /> : x;
  const ref = x => { const m = /^(.*?)\s*\(([^()]{1,80})\)$/.exec(x); return m ? <span>{tx(m[1])} <span style={{ color: C.blu, fontSize: 11 }}>{m[2]}</span></span> : tx(x); };
  return (
    <div data-ps-subscope="1" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 14 }}>
        <div><b>{Ls('Includes', 'Incluye')}</b><ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{sc.inc.map((x, i) => <li key={i}>{ref(x)}</li>)}</ul></div>
        <div>{sc.exc.length > 0 && <div><b>{Ls('Excludes / by others', 'Excluye / por otros')}</b><ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{sc.exc.map((x, i) => <li key={i}>{ref(x)}</li>)}</ul></div>}
          {sc.counts.length > 0 && <div style={{ marginTop: 10 }}><b>{Ls('Stated counts', 'Cantidades indicadas')}</b><ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{sc.counts.map((x, i) => { const m = /^(.*?) — (.*)$/.exec(x); return <li key={i}>{m ? <span>{tx(m[1])} <span style={{ color: C.blu, fontSize: 11 }}>{m[2]}</span></span> : tx(x)}</li>; })}</ul></div>}</div>
      </div>
      {sc.must.length > 0 && <div style={{ marginTop: 12 }}><b>{Ls('Your bid must cover', 'Su oferta debe cubrir')}</b><div style={{ fontSize: 12.5 }}>{sc.must.map((x, i) => <span key={i}>☐ {tx(x)}{i < sc.must.length - 1 ? ' · ' : ''}</span>)}</div></div>}
      {sc.refs && <div style={{ fontSize: 11.5, color: C.mut, marginTop: 8 }}>{Ls('Sheets', 'Hojas')}: {sc.refs}</div>}
    </div>
  );
}
