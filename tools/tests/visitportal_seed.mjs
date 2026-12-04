/* visitportal_seed.mjs — patch VISITPORTAL: the first visit, on top of custportal_world.mjs's made-up SAMPLE job (shared by
   test_VISITPORTAL_fn.mjs and test_VISITPORTAL.mjs). The SAMPLE job came from the lead LSAMPLE1: its first visit (an Estimate
   appointment, a 📝 Visit note, GrayCo Photos filed under the lead, the lead's own CompanyCam project, a report filed on the lead)
   happened before the job existed. Everything here is made up; nothing leaves this computer. */
import * as W from './custportal_world.mjs';
const S = W.S;
export const V = { lead: 'LSAMPLE1', otherLead: 'LOTHER1', leadCc: '990777', moreCc: '990555', otherCc: '990999' };
const day = d => '2026-10-' + String(d).padStart(2, '0');
function addPhotos(list){ W.put('gc_photos', (W.get('gc_photos') || []).concat(list)); }
export function seedVisit(){
  const out = W.seedSample({ crmDocs: false });
  const pics = W.pictures(8);
  const rec = (id, jobId, i, extra) => Object.assign({ id, jobId, ref: W.storeFile(Buffer.concat([pics[i].full, Buffer.from('v' + id)]), 'jpg', 'image/jpeg'),
    thumbRef: W.storeFile(Buffer.concat([pics[i].thumb, Buffer.from('vt' + id)]), 'jpg', 'image/jpeg'), tag: 'Before', note: 'first visit', by: S.pm.name, byKey: S.pm.email,
    at: day(3) + 'T15:0' + i + ':00.000Z', source: 'grayco', hash: W.sha('visit' + id) }, extra || {});
  addPhotos([
    rec('ph_visit_0', V.lead, 0),                                                         /* the first visit: shared by default */
    rec('ph_visit_1', V.lead, 1, { tag: 'During', note: 'gutters' }),
    rec('ph_visit_hidden', V.lead, 2, { shared: false, shareSet: true }),                  /* "🔒 Hide from customer" on the photo */
    rec('ph_visit_staff', V.lead, 3, { labels: ['🔒 Staff only'] }),                       /* a staff-only label */
    rec('ph_visit_internal', V.lead, 4, { internal: true, shared: true }),                 /* internal wins over "shared" */
    rec('ph_visit_sub', V.lead, 5, { source: 'sub', by: 'Rory (Ridgeline Framing LLC)' }), /* a sub's photo: never by itself */
    rec('ph_other_job', S.other, 6, { note: 'Other Person deck' }),                        /* another job's */
    rec('ph_other_lead', V.otherLead, 7, { note: 'Other Person lead' })                    /* another customer's lead */
  ]);
  /* the job came from the lead; the job has a second CompanyCam project (PHOTOLINK ccMoreIds); the other job has its own */
  const P = W.get('projects');
  const job = P.find(p => p.id === S.pid); job.fromLeadId = V.lead; job.ccMoreIds = [V.moreCc];
  const oth = P.find(p => p.id === S.other); oth.ccProjectId = V.otherCc; oth.leadId = V.otherLead;
  W.put('projects', P);
  const cc = (id, i, tag, note) => { const name = 'v' + id + '.jpg'; W.FILES['cc/' + name] = { bytes: pics[i].full, type: 'image/jpeg' }; W.FILES['cc/t_' + name] = { bytes: pics[i].thumb, type: 'image/jpeg' };
    return [id, Math.floor(Date.parse(day(3) + 'T16:00:00Z') / 1000) + i, W.CC_IMG + '/cc/' + name, W.CC_IMG + '/cc/t_' + name, -1, tag || '', note || '']; };
  W.put('ccidx:' + V.leadCc, { pid: V.leadCc, done: true, ph: [cc('888001', 0, 'Before', 'front slope'), cc('888002', 1, '', 'chimney flashing'), cc('888003', 2, 'Internal', 'crew only')], g: {} });
  W.put('ccidx:' + V.moreCc, { pid: V.moreCc, done: true, ph: [cc('555001', 3, '', 'back yard')], g: {} });
  W.put('ccidx:' + V.otherCc, { pid: V.otherCc, done: true, ph: [cc('999001', 4, '', 'other customer deck')], g: {} });
  W.put('leads', [
    { id: V.lead, name: 'Sample Customer — Roof', client: S.customer.name, address: S.customer.address, status: 'Won', ccamId: V.leadCc, pm: S.pm.name,
      notes: 'INTERNAL lead note — margin talk',
      visitNotes: [
        { id: 'VN1', at: day(3) + 'T16:30:00.000Z', by: S.pm.name, text: 'RAWNOTE gate code 4455, dog in yard, customer cheap',
          summary: 'AISUMMARY roof is shot', damage: 'Hail hits on the front slope; two cracked shingles by the chimney. Call 901-555-7777 about the $4,500 quote.',
          scope: [{ desc: 'Replace cracked shingles', qty: 2, unit: 'ea' }, { desc: 'Ridgeline Framing LLC to reframe the soffit', qty: 1, unit: 'ls' }],
          access: 'Gate code 4455', materials: 'GAF Timberline HDZ', measurements: { roof_squares: 28 }, customerRequests: 'wants it done before Thanksgiving' },
        { id: 'VN2', at: day(3) + 'T16:40:00.000Z', by: S.pm.name, damage: 'STAFFFIND rotten decking — price high', scope: [], staffOnly: true }] },
    { id: V.otherLead, name: 'Other Person — Deck', client: 'Other Person', address: '9 Elsewhere Rd, Bartlett, TN 38134', projectId: S.other,
      visitNotes: [{ id: 'VNO', at: day(2) + 'T15:00:00.000Z', by: S.pm.name, damage: 'OTHERFIND deck boards rotten' }] }]);
  /* the schedule: the Estimate visit on the lead (before the job existed); private / sub / meeting / future rows never count */
  W.put('schedule', (W.get('schedule') || []).concat([
    { id: 'scv1', pid: '', leadId: V.lead, type: 'appointment', apptKind: 'Estimate', title: 'Estimate — Sample Customer', date: day(3), time: '10:00 AM', assignee: S.pm.name, notes: 'INTERNAL bring ladder' },
    { id: 'scv1b', pid: '', leadId: V.lead, type: 'appointment', apptKind: 'Estimate', title: 'Estimate — Sample Customer', date: day(3), assignee: 'Carl Crew' },
    { id: 'scv2', pid: '', leadId: V.lead, type: 'appointment', apptKind: 'Site visit', title: 'Site visit — Sample', date: day(4), assignee: 'Avery Admin', private: true, internal: true, scope: 'personal' },
    { id: 'scv3', pid: S.pid, type: 'site visit', title: 'Ridgeline Framing LLC — measure', date: day(5), vendor: S.sub, subEntryId: 'SE1' },
    { id: 'scv4', pid: S.pid, type: 'appointment', apptKind: 'Meeting', title: 'Meeting — Sample', date: day(5), assignee: S.pm.name },
    { id: 'scv5', pid: S.pid, type: 'appointment', apptKind: 'Walkthrough', title: 'Walkthrough — Sample', date: '2026-12-20', assignee: S.pm.name },
    { id: 'scvO', pid: S.other, type: 'appointment', apptKind: 'Estimate', title: 'Estimate — Other', date: day(2), assignee: S.pm.name }]));
  /* the visit's reports: one filed on the lead, one on the job (no approval row for either); never: internal, supplier, a rejected one */
  const pdf = (id, pid, name, cat, extra) => Object.assign({ id, pid, name, cat, ref: W.storeFile(W.pdfOf(name.replace(/\.pdf$/, ''), ['First visit — 123 Sample St']), 'pdf', 'application/pdf'), type: 'application/pdf', uploadedAt: day(3) + 'T18:00:00.000Z' }, extra || {});
  const docs = W.get('projectDocs').concat([
    pdf('DV_LEADINSP', V.lead, 'Roof inspection report — Oct 3.pdf', 'Reports'),
    pdf('DV_MOIST', S.pid, 'Moisture map — kitchen.pdf', 'Reports'),
    pdf('DV_INTERNAL', S.pid, 'Inspection report — internal notes.pdf', 'Reports'),
    pdf('DV_STAFF', S.pid, 'Damage report.pdf', 'Reports', { staffOnly: true }),
    pdf('DV_SUPPLIER', S.pid, 'Supplier invoice — ABC Supply.pdf', 'Receipts'),
    pdf('DV_REJECTED', S.pid, 'Drying log — day 1.pdf', 'Reports'),
    pdf('DV_OTHER', S.other, 'Roof inspection report — Other.pdf', 'Reports'),
    pdf('DV_OTHERLEAD', V.otherLead, 'Damage assessment — Other.pdf', 'Reports')]);
  W.put('projectDocs', docs);
  W.put('gc_portal_gate', W.get('gc_portal_gate').concat([{ id: 'd:DV_REJECTED', pid: S.pid, st: 'rejected', at: day(4) + 'T12:00:00Z' }]));
  W.resetCaches(); W.RESEND.length = 0; W.CALLS.length = 0;
  return out;
}
export const SECRETS = ['RAWNOTE', 'AISUMMARY', 'Gate code', '4455', 'GAF Timberline', 'STAFFFIND', 'OTHERFIND', '901-555-7777', '$4,500', 'Ridgeline', 'INTERNAL', 'bring ladder', 'Thanksgiving', 'Avery', 'Other Person', 'pm.sample@', 'margin'];
export function leaks(obj){ const j = JSON.stringify(obj); return SECRETS.filter(w => j.toLowerCase().includes(w.toLowerCase())); }
