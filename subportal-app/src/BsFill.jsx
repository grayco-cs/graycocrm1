/* patch BSFILL (owner 12/8, on the bid site's ＋ New job form: "Manually entering this but I assume all info will be automatically put into
   here soon … make sure no duplicate info"). GrayCo staff only (the form is staff only; the server answers staff only).
   As the title or the address is typed (4+ characters): "Matches in the CRM" — open leads, CRM jobs, estimates (server: subportal action
   crm-match, rules in netlify/functions/_lib/bsfill.js) and jobs already on the bid site. "Use this" fills every field the CRM has and
   links the CRM record, so the save is that lead / job and its PO (never a second CRM job). A job already on the portal → "Already on the
   portal — open it" (no second post; the server refuses one too). No match → the form works as before. One column, no popups. */
import React, { useEffect, useRef, useState } from 'react';
import { api } from './auth.js';

const KIND = { lead: 'CRM lead', project: 'CRM job', estimate: 'Estimate' };
const low = v => String(v == null ? '' : v).trim().toLowerCase();

/* a CRM person ({ name, email }) → the bid site's staff account id */
export function staffIdOf(users, p) {
  if (!p) return '';
  const st = (users || []).filter(u => u && u.role === 'admin');
  const u = st.find(x => p.email && low(x.email) === low(p.email)) || st.find(x => p.name && low(x.name) === low(p.name));
  return u ? u.id : '';
}

/* the form after "Use this": only the fields the CRM has; everything else stays as typed */
export function applyFill(form, fill, users) {
  const f = fill || {}, out = { ...form };
  ['title', 'address', 'bidDueDate', 'bidDueTime', 'visibility', 'grayCoRole', 'scope', 'specifications', 'ourDue', 'ourDueTime', 'questionsDue', 'ownerGc', 'projectType', 'startDate', 'duration']
    .forEach(k => { if (f[k] !== undefined && f[k] !== '') out[k] = f[k]; });
  if (f.siteWalk) out.siteWalk = { ...f.siteWalk };
  if (f.requirements) out.requirements = { ...(form.requirements || {}), ...f.requirements };
  if (Array.isArray(f.plansLinks) && f.plansLinks.length) { const have = new Set((form.plansLinks || []).map(l => l.url)); out.plansLinks = [...(form.plansLinks || []), ...f.plansLinks.filter(l => !have.has(l.url))]; }
  const est = staffIdOf(users, f.estimator); if (est) { out.estimatorId = est; }
  const pm = staffIdOf(users, f.pm); if (pm) out.pmId = pm;
  return out;
}

function Pill({ children, tone, styles }) {
  const c = tone === 'warn' ? ['#FEF3C7', '#92400E'] : tone === 'ok' ? [styles.greenSoft, styles.green] : [styles.surface, styles.text2];
  return <span style={{ background: c[0], color: c[1], borderRadius: 999, padding: '1px 8px', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</span>;
}

/* the list under Title / Address */
export function CrmMatches({ title, address, linked, styles, onUse, onOpen, onMe }) {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const q = [String(title || '').trim(), String(address || '').trim()];
  const ready = q[0].length >= 4 || q[1].length >= 4;
  useEffect(() => {
    if (!ready) { setRes(null); return undefined; }
    const n = ++seq.current;
    const tm = setTimeout(() => {
      setBusy(true);
      api('crm-match', { title: q[0], address: q[1] }).then(r => { if (n !== seq.current) return; setRes(r); if (onMe && r && r.me) onMe(r.me); })
        .catch(() => { if (n === seq.current) setRes({ crm: [], portal: [], err: true }); })
        .finally(() => { if (n === seq.current) setBusy(false); });
    }, 450);
    return () => clearTimeout(tm);
  }, [q[0], q[1]]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return null;
  const crm = (res && res.crm) || [], portal = ((res && res.portal) || []).filter(p => !crm.some(c => c.onPortal && c.onPortal.id === p.id));
  if (!busy && !crm.length && !portal.length) return null;   /* nothing matches: the form works as before */
  const card = { border: `1px solid ${styles.border}`, borderRadius: 10, padding: '10px 12px', background: '#fff', display: 'grid', gap: 6 };
  const btn = { border: `1px solid ${styles.accent}`, background: styles.accentSoft, color: '#5B4300', borderRadius: 8, padding: '8px 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer', minHeight: 40, width: '100%', fontFamily: styles.fontBody };
  const btn2 = { ...btn, border: `1px solid ${styles.border}`, background: '#fff', color: styles.text };
  return (
    <div data-bsfill="matches" style={{ background: styles.surface, border: `1px dashed ${styles.border}`, borderRadius: 12, padding: '12px 14px', marginBottom: 16 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: styles.text2, marginBottom: 8 }}>🔎 Matches in the CRM {busy && <span style={{ fontWeight: 400 }}>· looking…</span>}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
        {portal.map(p => (
          <div key={'p' + p.id} data-bsfill-portal={p.id} style={card}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}><Pill tone="warn" styles={styles}>{p.draft ? 'Bid site · draft' : 'On the bid portal'}</Pill>{p.po ? <Pill styles={styles}>PO {p.po}</Pill> : null}</div>
            <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{p.title}</div>
            {p.address ? <div style={{ fontSize: 12, color: styles.text2, overflowWrap: 'anywhere' }}>{p.address}</div> : null}
            <button type="button" data-bsfill-open={p.id} style={btn2} onClick={() => onOpen(p.id)}>Already on the portal — open it</button>
          </div>
        ))}
        {crm.map(c => {
          const on = linked && ((c.link.pid && c.link.pid === linked.pid) || (c.link.leadId && c.link.leadId === linked.leadId && !c.link.pid) || (c.link.estId && c.link.estId === linked.estId));
          return (
            <div key={c.kind + c.id} data-bsfill-cand={c.kind + ':' + c.id} style={card}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <Pill styles={styles}>{KIND[c.kind] || c.kind}</Pill>{c.po ? <Pill styles={styles}>PO {c.po}</Pill> : null}{c.why ? <span style={{ fontSize: 11, color: styles.text3 }}>{c.why}</span> : null}
              </div>
              <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{c.title || '(no name)'}</div>
              {c.address ? <div style={{ fontSize: 12, color: styles.text2, overflowWrap: 'anywhere' }}>{c.address}</div> : null}
              {c.onPortal
                ? <button type="button" data-bsfill-open={c.onPortal.id} style={btn2} onClick={() => onOpen(c.onPortal.id)}>Already on the portal — open it</button>
                : on ? <Pill tone="ok" styles={styles}>✓ Using this — the save updates this CRM record</Pill>
                  : <button type="button" data-bsfill-use={c.kind + ':' + c.id} style={btn} onClick={() => onUse(c)}>Use this</button>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* what came from the CRM that the plain form has no box for — shown (and editable) only after "Use this" */
export function CrmExtras({ form, setForm, files, setFiles, link, pmPending, styles, inputStyle, onUnlink }) {
  if (!link) return null;
  const w = form.siteWalk || {}, rq = form.requirements || {};
  const set = (k, v) => setForm({ ...form, [k]: v });
  const lab = { fontSize: 12, fontWeight: 600, color: styles.text2, display: 'block', marginBottom: 4 };
  const box = { marginBottom: 10 };
  return (
    <div data-bsfill="linked" style={{ background: '#FAF8F4', border: `1px solid ${styles.border}`, borderRadius: 12, padding: '14px 16px', marginBottom: 16, display: 'grid', gridTemplateColumns: '1fr', gap: 4 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
        <b style={{ fontSize: 13 }}>🔗 Linked to the {KIND[link.kind] || 'CRM record'}: {link.title}</b>
        <button type="button" data-bsfill-unlink="1" onClick={onUnlink} style={{ border: 'none', background: 'transparent', color: styles.red, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Unlink</button>
      </div>
      <div style={{ fontSize: 12, color: styles.text2, marginBottom: 8 }}>Saving updates this CRM record and keeps its PO — it never makes a second CRM job.</div>
      {pmPending ? <div data-bsfill-pmpending="1" style={{ fontSize: 12, background: '#FEF3C7', color: '#92400E', borderRadius: 8, padding: '6px 9px', marginBottom: 8 }}>PM: {pmPending} — waiting for Owner approval</div> : null}
      <div style={box}><label style={lab}>Our bid due (staff only)</label>
        <input style={inputStyle} type="date" data-bsfill-f="ourDue" value={form.ourDue || ''} onChange={e => set('ourDue', e.target.value)} />
        <input style={{ ...inputStyle, marginTop: 6 }} type="time" data-bsfill-f="ourDueTime" value={form.ourDueTime || ''} onChange={e => set('ourDueTime', e.target.value)} /></div>
      <div style={box}><label style={lab}>Sub bid due time</label><input style={inputStyle} type="time" data-bsfill-f="bidDueTime" value={form.bidDueTime || ''} onChange={e => set('bidDueTime', e.target.value)} /></div>
      <div style={box}><label style={lab}>Questions due by</label><input style={inputStyle} type="date" data-bsfill-f="questionsDue" value={form.questionsDue || ''} onChange={e => set('questionsDue', e.target.value)} /></div>
      <div style={box}><label style={lab}>Site walk / pre-bid</label>
        <input style={inputStyle} type="date" data-bsfill-f="walkDate" value={w.date || ''} onChange={e => set('siteWalk', { ...w, date: e.target.value })} />
        <input style={{ ...inputStyle, marginTop: 6 }} type="time" data-bsfill-f="walkTime" value={w.time || ''} onChange={e => set('siteWalk', { ...w, time: e.target.value })} />
        <input style={{ ...inputStyle, marginTop: 6 }} placeholder="Where" data-bsfill-f="walkLocation" value={w.location || ''} onChange={e => set('siteWalk', { ...w, location: e.target.value })} />
        <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}><input type="checkbox" data-bsfill-f="walkMandatory" checked={w.mandatory === true} onChange={e => set('siteWalk', { ...w, mandatory: e.target.checked })} /> Mandatory</label></div>
      <div style={box}><label style={lab}>Owner / GC we bid to (staff only)</label><input style={inputStyle} data-bsfill-f="ownerGc" value={form.ownerGc || ''} onChange={e => set('ownerGc', e.target.value)} /></div>
      <div style={box}><label style={lab}>Project type</label>
        <select style={inputStyle} data-bsfill-f="projectType" value={form.projectType || ''} onChange={e => set('projectType', e.target.value)}>
          {[['', '—'], ['commercial', 'Commercial'], ['multifamily', 'Multifamily'], ['residential', 'Residential'], ['insurance', 'Insurance']].map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}
        </select></div>
      <div style={box}><label style={lab}>Requirements</label>
        {[['bond', 'Bond'], ['prevailingWage', 'Prevailing wage / Davis-Bacon'], ['certifiedPayroll', 'Certified payroll']].map(r => (
          <label key={r[0]} style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', marginBottom: 2 }}><input type="checkbox" data-bsfill-rq={r[0]} checked={rq[r[0]] === true} onChange={e => set('requirements', { ...rq, [r[0]]: e.target.checked })} /> {r[1]}</label>))}</div>
      {(form.plansLinks || []).length ? <div style={box}><label style={lab}>Plan room / plan links</label>
        {(form.plansLinks || []).map((l, i) => <div key={l.url} data-bsfill-link={i} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, overflowWrap: 'anywhere' }}>🔗 <span style={{ flex: 1 }}>{l.label}: {l.url}</span>
          <button type="button" aria-label="Remove" onClick={() => set('plansLinks', form.plansLinks.filter(x => x.url !== l.url))} style={{ border: 'none', background: 'transparent', color: styles.red, cursor: 'pointer' }}>✕</button></div>)}</div> : null}
      {files.length ? <div style={box}><label style={lab}>Plans / files in the CRM — ticked ones are copied here on save</label>
        {files.map(f => <label key={f.ref} data-bsfill-file={f.name} style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', marginBottom: 2, overflowWrap: 'anywhere' }}>
          <input type="checkbox" checked={f.on !== false} onChange={e => setFiles(files.map(x => x.ref === f.ref ? { ...x, on: e.target.checked } : x))} /> {f.name}
          {f.category === 'bidform' || f.vis === 'staff' ? <Pill tone="warn" styles={styles}>🔒 Staff only</Pill> : null}</label>)}</div> : null}
    </div>
  );
}
