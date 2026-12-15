// test_PLANTAKEOFF_fn.mjs — patch PLANTAKEOFF (owner 12/15: "Google Drive links should be pdfs in this portal … measurement and keeps notes for
// their own takeoffs … download their plans with their takeoff notes or without" · material list / notes · "download any scope we have made").
// Server side, with a stubbed fetch (an in-memory sp_rows + file store, a made-up Google; made-up keys, ids and people — no network):
//   1. _lib/drivepdf.js: which links (never staff-only / plan room / bid board), PDF via alt=media, Docs via export, a folder's files,
//      the same version not copied twice, a newer Drive version re-copied (old archived), the public download + Google's virus-scan page,
//      refused → link kept + staff log, link taken off → copies hidden at once and archived, staff 🗑 → not copied back.
//   2. the hand-off: signed background run (bad signature 403), a sub's load hands off / runs inline time-boxed.
//   3. takeoffs: the sub's material list + job notes saved with their takeoff (another sub never gets it), scale kept.
//   5. SUBTKVIEW (owner 12/15): GrayCo staff see each sub's takeoff + list in the CRM, read only, by role (admin / exec / office / estimator / the job's PM);
//      a PM not on the job, a sub, another sub: no. The portal says nothing about who sees a takeoff.
//   4. scope pack: the sub's own scopes as PDFs + files (no bid form, no staff-only file, no $).
import { createRequire } from 'module'; import path from 'path'; import crypto from 'crypto'; import fs from 'fs'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 500) : '')); } };
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
process.env.SUPABASE_URL = 'https://db.example.invalid'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'; delete process.env.SUPABASE_SERVICE_KEY;
delete process.env.URL; delete process.env.DEPLOY_PRIME_URL;
const pdf = t => Buffer.from('%PDF-1.4\n% ' + t + '\n%%EOF\n', 'latin1');

/* ── the stubs ── */
const DB = new Map(), STORE = new Map(); let G = {}, CALLS = [], PUBLIC = {}, BG = [], SA_ON = true;
const put = (collection, id, data, extra) => DB.set(collection + '/' + id, Object.assign({ key: collection + '/' + id, collection, id, job_id: null, user_id: null, email: null, data }, extra || {}));
const row = (c, id) => { const r = DB.get(c + '/' + id); return r ? r.data : null; };
function claimOf(body){ const a = new URLSearchParams(body).get('assertion').split('.')[1]; return JSON.parse(Buffer.from(a.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); }
const R = (code, body, hdr) => { const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)); const h = Object.assign({ 'content-type': Buffer.isBuffer(body) ? 'application/pdf' : 'application/json' }, hdr || {});
  return { ok: code < 300, status: code, headers: { get: k => h[k.toLowerCase()] || null }, json: async () => JSON.parse(buf.toString()), text: async () => buf.toString(), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length) }; };
globalThis.fetch = async (u, o = {}) => {
  const s = String(u), url = new URL(s); CALLS.push(s);
  if (s.startsWith('https://oauth2.googleapis.com/token')) { const c = claimOf(o.body); if (!SA_ON) return R(401, { error: 'nope' }); return R(200, { access_token: c.sub ? 'W' : 'D', expires_in: 3600 }); }
  if (url.host === 'www.googleapis.com') {
    const m = url.pathname.match(/\/drive\/v3\/files(?:\/([A-Za-z0-9_-]+))?(\/export)?$/);
    if (!m[1]) { const q = url.searchParams.get('q'), par = /'([^']+)' in parents/.exec(q)[1]; return R(200, { files: Object.values(G).filter(f => f.parent === par).map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: f.body ? String(f.body.length) : undefined })) }); }
    const f = G[m[1]]; if (!f || !f.sa) return R(404, { error: { message: 'File not found' } });
    if (m[2]) return f.mimeType.startsWith('application/vnd.google-apps.') && f.mimeType !== 'application/vnd.google-apps.folder' ? R(200, pdf('export ' + f.name + ' ' + f.modifiedTime)) : R(403, {});
    if (url.searchParams.get('alt') === 'media') return R(200, f.body);
    return R(200, { id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: f.body ? String(f.body.length) : undefined });
  }
  if (url.host === 'drive.google.com' || url.host === 'drive.usercontent.google.com' || url.host === 'docs.google.com') { const k = url.host + url.pathname + '?' + url.searchParams.toString(); for (const p in PUBLIC) if (k.indexOf(p) > -1) return PUBLIC[p](url); return R(404, 'no'); }
  if (url.host === 'site.example.invalid') { BG.push(JSON.parse(o.body)); return R(202, ''); }
  if (url.pathname.startsWith('/storage/v1/object/')) { const p = decodeURIComponent(url.pathname.replace('/storage/v1/object/subportal-files/', '')); if ((o.method || 'GET') === 'POST') { STORE.set(p, Buffer.from(o.body)); return R(200, {}); } return STORE.has(p) ? R(200, STORE.get(p)) : R(404, {}); }
  if (!url.pathname.endsWith('/sp_rows')) return R(200, []);
  if ((o.method || 'GET') === 'POST') { JSON.parse(o.body).forEach(r => DB.set(r.key, r)); return R(201, []); }
  if (o.method === 'DELETE') return R(204, '');
  const f = [...url.searchParams.entries()].filter(([k]) => ['key', 'collection', 'user_id', 'job_id', 'email', 'id'].includes(k));
  const rows = [...DB.values()].filter(r => f.every(([k, v]) => v.startsWith('eq.') ? String(r[k]) === v.slice(3) : v.startsWith('in.(') ? v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, '')).includes(String(r[k])) : true));
  return R(200, rows);
};
process.env.GDRIVE_SA_JSON = JSON.stringify({ client_email: 'drive-sa@x.test', private_key: PEM });
delete process.env.GOOGLE_SA_EMAIL; delete process.env.GOOGLE_SA_KEY;
const DP = require(ROOT + '/netlify/functions/_lib/drivepdf.js');
const DO = require(ROOT + '/netlify/functions/_lib/driveopen.js');
const SPF = require(ROOT + '/netlify/functions/subportal.js'), HUB = SPF._hub, PM = SPF._pm;
const clearTok = () => { for (const k in DO._tok) delete DO._tok[k]; };

/* ── 1. which links ── */
const job = { id: 'J1', title: 'Made-up Clinic', status: 'open', visibility: 'public', postedBy: 'est@grayco-cs.com', plans: [], plansLinks: [
  { id: 'l1', url: 'https://drive.google.com/file/d/PDF1aaaaaaaaaa/view', label: 'Arch plans' },
  { id: 'l2', url: 'https://docs.google.com/document/d/DOC2bbbbbbbbbb/edit', label: 'Spec book' },
  { id: 'l3', url: 'https://drive.google.com/drive/folders/FOLD3ccccccccc', label: 'MEP set' },
  { id: 'l4', url: 'https://drive.google.com/drive/folders/PRIV4ddddddddd', label: 'Our takeoff', staffOnly: true, subsVisible: false, vis: 'staff' },
  { id: 'l5', url: 'https://app.buildingconnected.com/goto/123', label: 'Plan room' },
  { id: 'l6', url: 'https://drive.google.com/file/d/HID6eeeeeeeeee/view', label: 'Plans (hidden)', subsVisible: false }] };
const tg = DP.targets(job).map(t => t.fid);
ok(tg.join(',') === 'PDF1aaaaaaaaaa,DOC2bbbbbbbbbb,FOLD3ccccccccc', 'only the Drive links subs may see (never staff-only, a plan room or a hidden link)', tg);
ok(DP.kindOf('https://docs.google.com/spreadsheets/d/X/edit') === 'spreadsheets' && DP.kindOf('https://drive.google.com/drive/u/0/folders/abc') === 'folder' && DP.pdfName('Spec book') === 'Spec book.pdf' && DP.pdfName('a.docx') === 'a.pdf', 'link kinds / PDF names');

G = {
  PDF1aaaaaaaaaa: { id: 'PDF1aaaaaaaaaa', name: 'A-Arch Set.pdf', mimeType: 'application/pdf', modifiedTime: '2026-12-01T10:00:00Z', body: pdf('arch v1'), sa: true },
  DOC2bbbbbbbbbb: { id: 'DOC2bbbbbbbbbb', name: 'Spec book', mimeType: 'application/vnd.google-apps.document', modifiedTime: '2026-12-02T10:00:00Z', sa: true },
  FOLD3ccccccccc: { id: 'FOLD3ccccccccc', name: 'MEP', mimeType: 'application/vnd.google-apps.folder', sa: true },
  M1: { id: 'M1ffffffffff', parent: 'FOLD3ccccccccc', name: 'M-101.pdf', mimeType: 'application/pdf', modifiedTime: '2026-12-03T10:00:00Z', body: pdf('m101'), sa: true },
  M2: { id: 'M2gggggggggg', parent: 'FOLD3ccccccccc', name: 'notes.txt', mimeType: 'text/plain', modifiedTime: '2026-12-03T10:00:00Z', body: Buffer.from('x'), sa: true },
  SUB: { id: 'SUBhhhhhhhhh', parent: 'FOLD3ccccccccc', name: 'Electrical', mimeType: 'application/vnd.google-apps.folder', sa: true },
  E1: { id: 'E1iiiiiiiiii', parent: 'SUBhhhhhhhhh', name: 'E-201 Panel schedule', mimeType: 'application/vnd.google-apps.spreadsheet', modifiedTime: '2026-12-04T10:00:00Z', sa: true },
  PRIV4ddddddddd: { id: 'PRIV4ddddddddd', name: 'Ours', mimeType: 'application/pdf', modifiedTime: '2026-12-01T10:00:00Z', body: pdf('secret'), sa: true } };
G.M1ffffffffff = G.M1; G.M2gggggggggg = G.M2; G.SUBhhhhhhhhh = G.SUB; G.E1iiiiiiiiii = G.E1;
put('jobs', 'J1', job, { job_id: 'J1' });
put('plans', 'J1', { items: [{ name: 'Site.pdf', type: 'application/pdf', fileRef: 'staff/plans/J1/site.pdf', category: 'Plans' }] }, { job_id: 'J1' });
let r = await DP.ensure(job, { budgetMs: 20000 });
let items = row('plans', 'J1').items, dItems = items.filter(i => i.drive);
ok(r.ok && r.copied === 4 && dItems.length === 4, 'Drive → 4 PDF copies (PDF, Doc export, folder PDF, sub-folder Sheet export; the .txt skipped)', { r, names: items.map(i => i.name) });
const arch = dItems.find(i => i.drive.id === 'PDF1aaaaaaaaaa');
ok(arch && arch.type === 'application/pdf' && arch.category === 'Plans' && /^staff\/drive\/J1\//.test(arch.fileRef) && STORE.get(arch.fileRef).toString().includes('arch v1'), 'the PDF is stored in the bid site\'s own file store like an uploaded plan', arch);
ok(arch.drive.src === job.plansLinks[0].url && arch.drive.modifiedTime === '2026-12-01T10:00:00Z' && arch.drive.via === 'drive', 'marked with its source link + Drive modifiedTime');
ok(dItems.some(i => i.name === 'Spec book.pdf') && dItems.some(i => i.name === 'E-201 Panel schedule.pdf' && i.category === 'Plans / Electrical'), 'Docs / Sheets exported to PDF (named .pdf, sub-folder kept as the category)');
ok(!CALLS.some(c => c.indexOf('PRIV4') > -1), 'the staff-only Drive link is never read');
ok(items.some(i => i.name === 'Site.pdf'), 'the uploaded plans stay on the list');
const st1 = row('drivepdf', 'J1');
ok(st1 && st1.links.PDF1aaaaaaaaaa.state === 'copied' && !st1.lease, 'the job\'s drivepdf row (staff only) says copied, lease released', st1 && st1.links);
// subs see the copies (subPlans), also through takeoffs' file check
const sub = HUB.subPlans(items, job).map(i => i.name);
ok(sub.includes('A-Arch Set.pdf') && sub.includes('M-101.pdf') && sub.includes('Site.pdf'), 'a sub\'s plan list has the PDF copies', sub);
// same version → nothing downloaded again
CALLS = []; r = await DP.ensure(job, { force: true, budgetMs: 20000 });
ok(r.copied === 0 && !CALLS.some(c => /alt=media|\/export/.test(c)), 'the same Drive version is not downloaded again', CALLS.filter(c => /alt=media|export/.test(c)));
// newer version → re-copied under the same name, the old one archived
G.PDF1aaaaaaaaaa.modifiedTime = '2026-12-10T10:00:00Z'; G.PDF1aaaaaaaaaa.body = pdf('arch v2');
r = await DP.ensure(job, { force: true, budgetMs: 20000 });
items = row('plans', 'J1').items; const arch2 = items.find(i => i.drive && i.drive.id === 'PDF1aaaaaaaaaa');
ok(r.copied === 1 && arch2.name === 'A-Arch Set.pdf' && STORE.get(arch2.fileRef).toString().includes('arch v2') && items.filter(i => i.drive && i.drive.id === 'PDF1aaaaaaaaaa').length === 1, 'a newer Drive version → copied again, same name (the sub\'s takeoff stays on it)', r);
ok(row('drivepdf', 'J1').archive.some(a => a.item.fileRef === arch.fileRef && /newer/.test(a.why)) && STORE.has(arch.fileRef), 'the older copy is archived (its file kept), never deleted');
// not due right after a check; due again after 6 h
ok(!DP.due(job, row('drivepdf', 'J1'), Date.now()) && DP.due(job, row('drivepdf', 'J1'), Date.now() + 7 * 3600e3), 'checked again only after 6 hours (a sub\'s load)');

/* ── public fallback + refused ── */
SA_ON = false; clearTok();
const job2 = { id: 'J2', title: 'Made-up Shop', status: 'open', visibility: 'public', postedBy: 'est@grayco-cs.com', plansLinks: [
  { url: 'https://drive.google.com/file/d/PUB7jjjjjjjjjj/view?usp=sharing', label: 'Big set' },
  { url: 'https://docs.google.com/presentation/d/PUB8kkkkkkkkkk/edit', label: 'Phasing' },
  { url: 'https://drive.google.com/file/d/RES9llllllllll/view', label: 'Locked plans' }] };
put('jobs', 'J2', job2, { job_id: 'J2' });
const scanPage = '<html><body><form id="download-form" action="https://drive.usercontent.google.com/download" method="get"><input type="submit" value="Download anyway"><input type="hidden" name="id" value="PUB7jjjjjjjjjj"><input type="hidden" name="export" value="download"><input type="hidden" name="confirm" value="t"><input type="hidden" name="uuid" value="u-123"></form></body></html>';
PUBLIC = {
  'drive.google.com/uc?export=download&id=PUB7jjjjjjjjjj': () => R(200, scanPage, { 'content-type': 'text/html; charset=utf-8' }),
  'drive.usercontent.google.com/download?id=PUB7jjjjjjjjjj&export=download&confirm=t&uuid=u-123': () => R(200, pdf('big public set'), { 'content-disposition': 'attachment; filename="Big Set Rev3.pdf"' }),
  'docs.google.com/presentation/d/PUB8kkkkkkkkkk/export': () => R(200, pdf('slides')),
  'drive.google.com/uc?export=download&id=RES9llllllllll': () => R(200, '<html>ServiceLogin accounts.google.com</html>', { 'content-type': 'text/html' }) };
r = await DP.ensure(job2, { budgetMs: 20000 });
const it2 = (row('plans', 'J2') || { items: [] }).items;
ok(it2.some(i => i.name === 'Big Set Rev3.pdf' && i.drive.via === 'public' && STORE.get(i.fileRef).toString().includes('big public set')), 'no Google access → the public download, through Google\'s virus-scan page (file name from Google)', it2.map(i => i.name));
ok(it2.some(i => i.name === 'Phasing.pdf'), 'a public Slides deck → /export PDF');
ok(r.refused.length === 1 && r.refused[0].label === 'Locked plans' && /restricted/.test(r.refused[0].why), 'Google refuses → the link is left as it is, reported', r.refused);
const j2 = row('jobs', 'J2');
ok(j2.log && j2.log.some(l => /Locked plans/.test(l.what) && /not copied/.test(l.what)), 'and written once in the job\'s staff history', j2.log);
ok(!(row('jobs', 'J2').log || []).some(l => /Big set/.test(l.what) && /⚠/.test(l.what)), 'copied links are not logged as problems');
r = await DP.ensure(job2, { force: true, budgetMs: 20000 });
ok(row('jobs', 'J2').log.filter(l => /Locked plans/.test(l.what)).length === 1, 'the same refusal is not logged twice');
SA_ON = true; clearTok();

/* ── link taken off / hidden → copies hidden at once, archived on the next run ── */
const job3 = Object.assign({}, job, { plansLinks: job.plansLinks.filter(l => l.id !== 'l3').concat([]) });
job3.plansLinks = job3.plansLinks.map(l => l.id === 'l2' ? Object.assign({}, l, { subsVisible: false }) : l);
const vis3 = HUB.subPlans(row('plans', 'J1').items, job3).map(i => i.name);
ok(!vis3.includes('M-101.pdf') && !vis3.includes('Spec book.pdf') && vis3.includes('A-Arch Set.pdf'), 'link taken off / hidden from subs → its PDF copies are hidden from subs at once', vis3);
r = await DP.ensure(job3, { budgetMs: 20000 });
items = row('plans', 'J1').items;
ok(!items.some(i => i.drive && /M-101|Spec book/.test(i.name)) && row('drivepdf', 'J1').archive.some(a => a.item.name === 'M-101.pdf' && /taken off/.test(a.why)), 'and moved to the archive (not deleted) on the next run', r);
// staff 🗑 a copy (bid-hub) → that version is not copied back
const stX = row('drivepdf', 'J1'); stX.archive.push({ item: items.find(i => i.drive && i.drive.id === 'PDF1aaaaaaaaaa'), at: 'x', dismissed: true }); put('drivepdf', 'J1', stX, { job_id: 'J1' });
put('plans', 'J1', { items: items.filter(i => !(i.drive && i.drive.id === 'PDF1aaaaaaaaaa')) }, { job_id: 'J1' });
r = await DP.ensure(job3, { force: true, budgetMs: 20000 });
ok(!row('plans', 'J1').items.some(i => i.drive && i.drive.id === 'PDF1aaaaaaaaaa'), 'a copy staff took off is not copied back (same version)');
G.PDF1aaaaaaaaaa.modifiedTime = '2026-12-12T10:00:00Z';
r = await DP.ensure(job3, { force: true, budgetMs: 20000 });
ok(row('plans', 'J1').items.some(i => i.drive && i.drive.id === 'PDF1aaaaaaaaaa'), '… a newer Drive version is');
// lease: another run while one works → skipped
put('drivepdf', 'J1', Object.assign(row('drivepdf', 'J1'), { lease: Date.now() + 60000 }), { job_id: 'J1' });
r = await DP.ensure(job3, { budgetMs: 2000 }); ok(r.busy === true, 'a run already working on the job → the second one does nothing');
put('drivepdf', 'J1', Object.assign(row('drivepdf', 'J1'), { lease: 0 }), { job_id: 'J1' });

/* ── 2. hand-off ── */
process.env.URL = 'https://site.example.invalid'; BG = [];
for (const k in DP._kicked) delete DP._kicked[k]; for (const k in DP._quiet) delete DP._quiet[k];
const job4 = { id: 'J4', title: 'Made-up Lab', plansLinks: [{ url: 'https://drive.google.com/file/d/NEW1mmmmmmmmmm/view', label: 'Plans' }] };
let lz = await DP.lazy([job4, job3], 3000);
ok(BG.length === 1 && BG[0].ids.join() === 'J4' && DP.signOk(BG[0].ids, BG[0].ts, BG[0].sig), 'a sub\'s load: the job with no copy yet is handed to the background run, signed (the up-to-date one is not)', { BG, lz });
lz = await DP.lazy([job4], 3000); ok(BG.length === 1, 'not handed off again within 10 minutes');
ok(!DP.signOk(['J4'], BG[0].ts, 'bad') && !DP.signOk(['J9'], BG[0].ts, BG[0].sig), 'a wrong / reused signature is refused');
const BGF = require(ROOT + '/netlify/functions/drivepdf-background.js');
ok((await BGF.handler({ body: JSON.stringify({ ids: ['J4'], ts: Date.now(), sig: 'x' }) })).statusCode === 403, 'the background function refuses an unsigned start');
G.NEW1mmmmmmmmmm = { id: 'NEW1mmmmmmmmmm', name: 'Lab.pdf', mimeType: 'application/pdf', modifiedTime: '2026-12-05T00:00:00Z', body: pdf('lab'), sa: true };
put('jobs', 'J4', job4, { job_id: 'J4' });
const ts = Date.now();
ok((await BGF.handler({ body: JSON.stringify({ ids: ['J4'], ts, sig: DP.sign(['J4'], ts) }) })).statusCode === 200 && row('plans', 'J4').items.some(i => i.name === 'Lab.pdf'), 'a signed background run copies the job\'s Drive PDF');
// no hand-off (no site address) → inline, and the page never waits past the limit
delete process.env.URL; for (const k in DP._kicked) delete DP._kicked[k]; for (const k in DP._quiet) delete DP._quiet[k];
const job5 = { id: 'J5', plansLinks: [{ url: 'https://drive.google.com/file/d/SLOWnnnnnnnnnn/view', label: 'Plans' }] };
const f0 = globalThis.fetch; globalThis.fetch = async (u, o) => String(u).indexOf('googleapis.com/drive') > -1 ? new Promise(() => {}) : f0(u, o);
const t0 = Date.now(); await DP.lazy([job5], 800); ok(Date.now() - t0 < 2000, 'Google slow → the sub\'s page waits at most the limit (' + (Date.now() - t0) + ' ms)');
globalThis.fetch = f0;
const BH = fs.readFileSync(ROOT + '/netlify/functions/bid-hub.js', 'utf8'), SPT = fs.readFileSync(ROOT + '/netlify/functions/subportal.js', 'utf8');
ok((BH.match(/drivepdf\.js'\)\.onPosted\(job\)/g) || []).length === 2 && (BH.match(/await driveOpen\(job, who\)/g) || []).length === 2, 'bid-hub: 📢 post and 🔗 plan link added start the copy (next to the Drive opening)');
ok(/DPF\(\)\.lazy\(jl, 3000\)/.test(SPT) && /DPF\(\)\.lazy\(\[sc\.jobs\[parts\[1\]\]\.data\], 3000\)/.test(SPT), 'subportal: a sub loading jobs / a job\'s plans starts a missing copy (≤ 3 s)');
ok(/a Drive copy made while this list was open is never dropped/.test(SPT), 'a staff save of the plan list keeps the Drive copies');

/* ── 3. takeoffs: material list + notes, private ── */
put('jobs', 'J1', job3, { job_id: 'J1' });
const subA = { email: 'a@sub.test', isSub: true, approved: true, isAdmin: false, profile: { id: 'subA', email: 'a@sub.test', role: 'sub', trades: ['Flooring'] } };
const subB = { email: 'b@sub.test', isSub: true, approved: true, isAdmin: false, profile: { id: 'subB', email: 'b@sub.test', role: 'sub', trades: ['Flooring'] } };
const staff = { email: 'est@grayco.test', isAdmin: true, isSub: false, approved: true, profile: null, staff: { role: 'admin' } };
const fileA = { name: 'A-Arch Set.pdf', type: 'application/pdf' }, fileS = { name: 'Site.pdf', type: 'application/pdf' };
const docA = { pages: { 1: { ppf: 18, label: '1/4"=1\'', src: 'sheet', ok: true } }, items: [
  { id: 'm1', page: 1, type: 'area', pts: [[0, 0], [360, 0], [360, 180], [0, 180]], name: 'LVP – unit 2 living', ppf: 18, scale: '1/4"=1\'' },
  { id: 'm2', page: 1, type: 'highlight', pts: [[10, 10], [50, 50]], text: 'Check with GC' }],
  matList: { dirty: true, rows: [{ id: 'r1', item: 'LVP – unit 2 living', qty: 200, unit: 'SF', waste: 10, notes: 'match sample', src: { file: 'A-Arch Set.pdf', page: 1, mid: 'm1', label: 'A1' } }], notes: 'Ask about transitions\nSecond line' } };
r = await PM.takeoffsAct(subA, { op: 'put', jobId: 'J1', file: fileA, doc: docA });
ok(r.ok && r.saved === 2, 'sub A saves a takeoff (an area + a highlight) on a Drive PDF copy', r);
await PM.takeoffsAct(subA, { op: 'put', jobId: 'J1', file: fileS, doc: { pages: {}, items: [{ id: 'n1', page: 1, type: 'note', pts: [[5, 5]], text: 'Gate code at office' }] } });
let g = await PM.takeoffsAct(subA, { op: 'get', jobId: 'J1', file: fileA });
ok(g.doc.items.find(i => i.id === 'm1').ppf === 18 && g.doc.items.find(i => i.id === 'm1').scale === '1/4"=1\'' && g.doc.pages[1].ok === true && g.doc.items.find(i => i.id === 'm2').text === 'Check with GC', 'the scale each measurement used, the confirmed sheet scale and the highlight text are kept');
ok(g.doc.matList && g.doc.matList.rows.length === 1 && g.doc.matList.rows[0].waste === 10 && g.doc.matList.notes === 'Ask about transitions\nSecond line', 'their material list (waste %) and job notes come back with their takeoff', g.doc.matList);
ok(g.doc.jobDocs.length === 1 && g.doc.jobDocs[0].file.name === 'Site.pdf' && g.doc.jobDocs[0].items[0].text === 'Gate code at office', 'their notes on the job\'s other plan files come too (for "my notes only")');
ok(!DB.get('takeoffs/subA:J1:' + require(ROOT + '/netlify/functions/_lib/takeoffs.js').fileKey('A-Arch Set.pdf')).data.matList, 'the list is its own record, not inside the takeoff');
// a save without a list change never overwrites the list
await PM.takeoffsAct(subA, { op: 'put', jobId: 'J1', file: fileA, doc: { pages: docA.pages, items: docA.items, matList: { rows: [], notes: '' } } });
g = await PM.takeoffsAct(subA, { op: 'get', jobId: 'J1', file: fileA });
ok(g.doc.matList.rows.length === 1, 'a save from another open plan (list not changed there) leaves the list alone');
const gB = await PM.takeoffsAct(subB, { op: 'get', jobId: 'J1', file: fileA });
ok(gB.doc === null, 'sub B gets nothing of sub A\'s (no takeoff, no list, no notes)', gB);
const gS = await PM.takeoffsAct(staff, { op: 'get', jobId: 'J1', file: fileA, sub: 'subA' });
ok(gS.doc && gS.doc.items.length === 2 && gS.doc.matList === undefined && gS.doc.jobDocs === undefined, 'the bid site\'s staff look at sub A\'s takeoff stays takeoff-only, read-only (the list is shown in the CRM\'s 📐 Their takeoff)');
let err = ''; try { await PM.takeoffsAct(staff, { op: 'put', jobId: 'J1', file: fileA, sub: 'subA', doc: docA }); } catch (e) { err = e.message; }
ok(/read-only/.test(err), 'and can not save over it');
ok(!SPT.match(/'matlists'/g).some(() => false) && !/COLLECTIONS = \[[^\]]*matlists/.test(SPT) && !/KEYED = \[[^\]]*matlists/.test(SPT), 'material lists are not a loadable key (only takeoffs reads them, for their owner)');
const TK = require(ROOT + '/netlify/functions/_lib/takeoffs.js');
const cl = TK.cleanList({ rows: [{ item: 'x', qty: '12.5', unit: 'sf', waste: 250 }, { item: '', qty: 0 }], notes: 'a\u0000b\nc' });
ok(cl.rows.length === 1 && cl.rows[0].qty === 12.5 && cl.rows[0].unit === 'SF' && cl.rows[0].waste === 100 && cl.notes === 'a b\nc', 'the list is cleaned (numbers, units, waste ≤ 100 %, empty rows out, line breaks kept)', cl);

/* ── 4. scope pack ── */
const jobS = { id: 'JS', title: 'Made-up School', status: 'open', visibility: 'public', scope: 'Furnish and install flooring. Budget $40,000 not to exceed.',
  tradeScopes: [{ id: 't1', trade: 'Flooring', scope: 'LVP in units @ $3.50/sf', files: [{ name: 'Flooring scope.pdf', fileRef: 'staff/s/floor.pdf' }, { name: 'Bid form.pdf', fileRef: 'staff/s/bf.pdf', category: 'bidform', vis: 'staff' }] },
    { id: 't2', trade: 'Paint', scope: 'Paint all walls', files: [] }, { id: 't3', trade: 'Electrical', scope: 'Panels', files: [{ name: 'E scope.pdf', fileRef: 'staff/s/e.pdf' }] }],
  scopeDocs: [{ name: 'Scope narrative.pdf', fileRef: 'staff/s/narr.pdf' }, { name: 'Internal estimate.pdf', fileRef: 'staff/s/est.pdf', vis: 'staff', staffOnly: true }] };
put('jobs', 'JS', jobS, { job_id: 'JS' });
const sp = await PM.scopePack(subA, { jobId: 'JS' }, {});
ok(sp.ok && sp.trades.map(t => t.trade).join() === 'Flooring', 'a flooring sub gets their own trade\'s scope only', sp.trades.map(t => t.trade));
ok(!JSON.stringify(sp).includes('$') && !/40,000|3\.50/.test(JSON.stringify(sp)), 'no price anywhere in the scope pack');
ok(!JSON.stringify(sp).includes('bf.pdf') && !JSON.stringify(sp).includes('est.pdf') && sp.docs.some(d => d.name === 'Scope narrative.pdf') && sp.trades[0].files.some(f => f.name === 'Flooring scope.pdf'), 'scope files + scope documents, never a bid form or a staff-only file');
const pdfAll = Buffer.from(sp.pdfs[0].pdf, 'base64').toString('latin1');
ok(sp.pdfs[0].label === 'all' && pdfAll.startsWith('%PDF-1.4') && pdfAll.includes('Flooring') && pdfAll.includes('Job scope') && !pdfAll.includes('Paint'), 'the scopes as one PDF (job scope + their trade)');
const spS = await PM.scopePack(Object.assign({}, subB, { profile: Object.assign({}, subB.profile, { trades: [] }) }), { jobId: 'JS' }, {});
ok(spS.trades.length === 3 && spS.pdfs.length === 4 && spS.pdfs.slice(1).map(p => p.label).join() === 'Flooring,Paint,Electrical', 'a sub with no trade given: every trade\'s scope, all in one + one PDF per trade');
let e2 = ''; try { await PM.scopePack(subA, { jobId: 'NOPE' }, {}); } catch (e) { e2 = String(e.status); }
ok(e2 === '404', 'a job the sub can not see → 404');
ok(/action === 'scope-pack'/.test(SPT) && fs.readFileSync(ROOT + '/subportal/index.html', 'utf8').includes('/scopedl.js') && fs.readFileSync(ROOT + '/netlify.toml', 'utf8').includes('bids.grayco-cs.com/scopedl.js'), 'wired: the scope-pack action, /scopedl.js on the bid site');

/* ── GrayCo's takeoff / estimate data is internal (owner 12/15) ── */
const jobT = { id: 'JT', title: 'Made-up Gym', status: 'open', visibility: 'public', scope: 'Furnish and install LVP flooring 1,250 SF and rubber base.\nQty: 12 transitions',
  autotakeoff: { lines: [{ item: 'LVP', qty: 1250 }] }, autoTakeoff: { x: 1 }, takeoffMaterials: [{ item: 'LVP', qty: 1250 }], internalMaterials: [1], estimateLines: [{ item: 'LVP', qty: 1250, unit: 'SF' }], pbPlanId: 'pb_1', aiTakeoff: { a: 1 },
  tradeScopes: [{ id: 't1', trade: 'Flooring', scope: 'LVP 5/8" pad, 1,250 SF per plan', autoTakeoff: { q: 1250 }, files: [{ name: 'Flooring scope.pdf', fileRef: 'staff/s/fs.pdf' }, { name: 'GrayCo takeoff - flooring.pdf', fileRef: 'staff/s/to.pdf' }, { name: 'PlanBuilder material list.pdf', fileRef: 'staff/s/pb.pdf' }] }] };
put('jobs', 'JT', jobT, { job_id: 'JT' });
const spT = await PM.scopePack(subA, { jobId: 'JT' }, {}), spTxt = JSON.stringify(spT) + spT.pdfs.map(p => Buffer.from(p.pdf, 'base64').toString('latin1')).join('');
ok(!/1,?250|Qty: 12|autotakeoff|takeoffMaterials|estimateLines|pb_1/i.test(spTxt) && /LVP flooring/.test(spTxt) && /5\/8" pad/.test(spTxt), 'scope pack: the scope text without GrayCo\'s quantities / takeoff / estimate data', spT.jobScope + ' | ' + spT.trades[0].text);
ok(spT.trades[0].files.map(f => f.name).join() === 'Flooring scope.pdf', 'scope pack: never a GrayCo takeoff / PlanBuilder / material-list file', spT.trades[0].files);
const vT = JSON.stringify(HUB.subJobView(jobT, ['Flooring']));
ok(!/autotakeoff|autoTakeoff|takeoffMaterials|internalMaterials|estimateLines|pbPlanId|aiTakeoff/.test(vT), 'a sub\'s job view never carries GrayCo takeoff / estimate fields', vT.slice(0, 300));
const freshSub = { email: 'c@sub.test', isSub: true, approved: true, isAdmin: false, profile: { id: 'subC', email: 'c@sub.test', role: 'sub', trades: ['Flooring'] } };
put('plans', 'JT', { items: [{ name: 'T.pdf', type: 'application/pdf', fileRef: 'staff/plans/JT/t.pdf' }] }, { job_id: 'JT' });
const gC = await PM.takeoffsAct(freshSub, { op: 'get', jobId: 'JT', file: { name: 'T.pdf', type: 'application/pdf' } });
ok(gC.doc === null, 'a sub\'s takeoff tools start empty — nothing pre-filled from GrayCo\'s takeoff (no measurements, no material list)', gC);

/* ── 5. SUBTKVIEW: the subs' takeoffs in the CRM (staff by role, read only) ── */
const KV5 = { users: [{ email: 'pm.on@grayco.test', name: 'Made-up PM One', role: 'Project Manager', active: true }, { email: 'pm.off@grayco.test', name: 'Made-up PM Two', role: 'Project Manager', active: true },
  { email: 'super@grayco.test', name: 'Made-up Super', role: 'Superintendent', active: true }], projects: [], leads: [] };
const f5 = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => { const url = new URL(String(u)); if (url.pathname.endsWith('/gc_kv')) { const want = /in\.\((.*)\)/.exec(decodeURIComponent(url.search))[1].split(',').map(x => x.replace(/"/g, ''));
  return R(200, want.filter(k => KV5[k]).map(k => ({ key: k, value: KV5[k], updated_at: '2026-12-15T00:00:00Z' }))); } return f5(u, o); };
put('users', 'subA', { id: 'subA', role: 'sub', email: 'a@sub.test', company: 'Made-up Floors LLC', name: 'Ann Example' });
put('users', 'subB', { id: 'subB', role: 'sub', email: 'b@sub.test', company: 'Other Floors Co' });
const BHM = require(ROOT + '/netlify/functions/bid-hub.js'), may = BHM._test.mayTakeoffs;
const jobPm = Object.assign({}, job3, { pmEmail: 'pm.on@grayco.test' });
const roles = { admin: { email: 'own@grayco.test', admin: true }, exec: { email: 'ex@grayco.test', tier: 'executive' }, office: { email: 'office@grayco.test', office: true }, est: { email: 'est@grayco.test', estimator: true },
  pmOn: { email: 'pm.on@grayco.test', role: 'staff' }, pmOff: { email: 'pm.off@grayco.test', role: 'staff' }, sup: { email: 'super@grayco.test', role: 'staff', pmEmail: 'super@grayco.test' } };
const seen = {}; for (const k in roles) seen[k] = await may(roles[k], jobPm);
ok(seen.admin && seen.exec && seen.office && seen.est, 'Owners / admins, Executives, the office and estimators see the subs\' takeoffs', seen);
ok(seen.pmOn === true, 'the job\'s own PM (role + the job\'s PM assignment) sees them', seen);
ok(seen.pmOff === false && seen.sup === false, 'a PM not on the job, a superintendent: no', seen);
ok(/if \(q\.subtakeoffs\)[\s\S]{0,400}mayTakeoffs\(who, jt\)[\s\S]{0,300}tkStaffView/.test(BH) && /const who = await whoIs\(event\); if \(!who\.ok\)/.test(BH), 'bid-hub ?subtakeoffs= checks the role before reading (bid-hub answers GrayCo staff sign-ins only — a sub\'s sign-in is refused)');
ok(!/subtakeoffs|tkStaffView/.test(SPT.replace(/async function tkStaffView[\s\S]*?\n}\n/, '').replace(/exports\._hub\.tkStaffView = tkStaffView;/, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'the bid site (subs, other subs) has no way to call it: no subportal action reads another person\'s takeoff list');
const vl = await HUB.tkStaffView('J1');
ok(vl.ok && vl.subs.length === 1 && vl.subs[0].id === 'subA' && vl.subs[0].company === 'Made-up Floors LLC' && vl.subs[0].items === 3 && vl.subs[0].rows === 1 && vl.subs[0].notes === true, 'the job\'s list: the subs who measured / kept a list (company, counts)', vl.subs);
const vs = await HUB.tkStaffView('J1', 'subA'), vsTxt = JSON.stringify(vs);
ok(vs.readOnly && vs.docs.length === 2 && vs.docs.find(d => d.file.name === 'A-Arch Set.pdf').items.find(i => i.id === 'm1').scale === '1/4"=1\'' && vs.docs.find(d => d.file.name === 'A-Arch Set.pdf').pages[1].label === '1/4"=1\'', 'one sub: every plan file\'s measurements with labels and the scale used', vs.docs.map(d => d.file.name));
ok(/Check with GC/.test(vsTxt) && /Gate code at office/.test(vsTxt) && vs.matList.notes === 'Ask about transitions\nSecond line' && vs.matList.rows[0].waste === 10 && vs.matList.rows[0].qty === 200, 'highlights / text notes, job notes and the material list (with waste %)');
ok(!/"gc"|crm\./.test(JSON.stringify(vl.subs.map(x => x.id))) && (await HUB.tkStaffView('J1', 'subB')).docs.length === 0, 'only that sub\'s own rows (another sub\'s view is empty here; GrayCo\'s own takeoffs never listed)');
let e5 = ''; try { await HUB.tkStaffView('J1', 'gc'); } catch (e) { e5 = String(e.status); } ok(e5 === '400', 'GrayCo\'s own takeoff is not a "sub" here');
const before5 = JSON.stringify([...DB.entries()]); await HUB.tkStaffView('J1'); await HUB.tkStaffView('J1', 'subA');
ok(JSON.stringify([...DB.entries()]) === before5 && !/upsertRows|staffLog|audit/.test((SPT.match(/async function tkStaffView[\s\S]*?\n}\n/) || [''])[0]), 'viewing writes nothing (no stamp, no log the sub could see)');
const C5 = require(ROOT + '/planmeasure-core.js'), lp = C5.listPdf(vs.matList, { title: 'Made-up Floors LLC — material list', job: 'X' }), np = C5.notesPdf(vs.docs, vs.matList, { title: 'Made-up Floors LLC — plan notes' });
ok(lp.startsWith('%PDF-1.4') && lp.includes('Made-up Floors LLC - material list') && /220/.test(lp) && np.includes('Made-up Floors LLC - plan notes') && np.includes('Check with GC') && C5.listCsv(vs.matList).includes('"220"') && C5.notesCsv(vs.docs).includes('Gate code at office'), 'staff downloads: notes PDF / CSV and material list PDF / CSV (waste added: 200 SF + 10 % = 220)');
const UIJS = fs.readFileSync(ROOT + '/subtakeoff-ui.js', 'utf8'), IDX = fs.readFileSync(ROOT + '/index.html', 'utf8');
ok(IDX.includes('<script src="subtakeoff-ui.js"></script>') && IDX.includes('<script src="planmeasure-core.js"></script>') && /W\._gcSubTk\.paint\(box, UI\.jobId\)/.test(IDX) && /subtakeoffs=/.test(UIJS) && !/method: 'POST'|op: '/.test(UIJS), 'CRM: 📐 Their takeoff on 📊 All bids, GET only (no save)');
const PMJS = fs.readFileSync(ROOT + '/planmeasure.js', 'utf8'), SDL = fs.readFileSync(ROOT + '/scopedl.js', 'utf8');
ok(!/Only you|never see|Only you and GrayCo|Solo usted|nunca ve|listPriv/.test(PMJS.replace(/\/\*[\s\S]*?\*\//g, '')) && !/Only you|never see/.test(SDL), 'the portal says nothing about who sees a takeoff / list / notes (no "Only you", no "never see")');
globalThis.fetch = f5;

/* ── rules ── */
const NEW = ['netlify/functions/_lib/drivepdf.js', 'netlify/functions/drivepdf-background.js', 'scopedl.js', 'subtakeoff-ui.js', 'planmeasure.js', 'planmeasure-core.js'].map(f => fs.readFileSync(ROOT + '/' + f, 'utf8')).join('\n');
ok(!/\b(alert|confirm|prompt)\s*\(/.test(NEW.replace(/\/\*[\s\S]*?\*\//g, '')) && !/setInterval\s*\(/.test(NEW), 'no alert / confirm / prompt, no interval timers');
ok(!/claude-|sonnet|opus|haiku/i.test(NEW) && !/BEGIN (RSA )?PRIVATE KEY/.test(NEW), 'no model names, no keys in the files');
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' PLANTAKEOFF_fn ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
