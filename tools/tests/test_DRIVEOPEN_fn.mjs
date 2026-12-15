// test_DRIVEOPEN_fn.mjs [worktree] — patch DRIVEOPEN (owner 12/15: "All Google Drive links let's everyone have access ... don't make me say").
// _lib/driveopen.js with a stubbed Google (no real call, made-up keys and ids): Drive service account first, else Workspace as the owner;
// only "anyone / reader / not discoverable"; never a file owned outside GrayCo; never a staff-only (🔒) or plan-room link.
import { createRequire } from 'module'; import path from 'path'; import crypto from 'crypto';
const require = createRequire(import.meta.url);
const WT = path.resolve(process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), '../..'));
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
let pass = 0, fail = 0; const ok = (c, m, i) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (i !== undefined ? '  ' + JSON.stringify(i).slice(0, 400) : '')); } };
// Google stub. files: id → { owner, open, driveSa: can the plans service account see it }
let FILES = {}, LOG = [], DENY_WS = false;
function claimOf(body){ const a = new URLSearchParams(body).get('assertion').split('.')[1]; return JSON.parse(Buffer.from(a.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString()); }
global.fetch = async (url, init) => { const u = String(url); init = init || {};
  const J = (status, j) => ({ ok: status < 300, status, json: async () => j });
  if (u.startsWith('https://oauth2.googleapis.com/token')) { const c = claimOf(init.body); if (c.sub && DENY_WS) return J(401, { error: 'unauthorized_client' }); return J(200, { access_token: (c.iss === 'drive-sa@x.test' ? 'D' : 'W:' + (c.sub || '')), expires_in: 3600 }); }
  const auth = init.headers.Authorization.slice(7), m = u.match(/files\/([A-Za-z0-9_-]+)(\/permissions)?/), f = FILES[m[1]];
  const can = f && (auth === 'D' ? f.driveSa : auth.startsWith('W:') && (auth.slice(2) === f.owner || (f.viewers || []).includes(auth.slice(2))));
  if (!can) return J(404, { error: { message: 'File not found' } });
  if (m[2]) { const b = JSON.parse(init.body); LOG.push({ id: m[1], as: auth, b, q: u.split('?')[1] }); if (auth !== 'D' && auth.slice(2) !== f.owner) return J(403, {}); f.open = true; return J(200, { id: 'anyoneWithLink' }); }
  return J(200, { id: m[1], owners: [{ emailAddress: f.owner }], permissions: f.open ? [{ type: 'anyone', role: 'reader' }] : [{ type: 'user', role: 'owner' }] }); };
process.env.GDRIVE_SA_JSON = JSON.stringify({ client_email: 'drive-sa@x.test', private_key: PEM });
process.env.GOOGLE_SA_EMAIL = 'ws-sa@x.test'; process.env.GOOGLE_SA_KEY = PEM;
const DO = require(path.join(WT, 'netlify/functions/_lib/driveopen.js'));
const reset = f => { FILES = f; LOG = []; DENY_WS = false; for (const k in DO._tok) delete DO._tok[k]; };
ok(DO.fileIdOf('https://drive.google.com/drive/folders/FOLDER123abc?usp=sharing') === 'FOLDER123abc', 'folder id read from a Drive link');
ok(DO.fileIdOf('https://docs.google.com/document/d/DOC456defgh/edit') === 'DOC456defgh', 'Docs id read');
ok(DO.fileIdOf('https://drive.google.com/open?id=OPEN789ijklm') === 'OPEN789ijklm', '?id= form read');
ok(DO.fileIdOf('https://app.buildingconnected.com/x') === null && DO.fileIdOf('http://drive.google.com/file/d/AAAAAAAAAAAA/view') === null, 'not Drive / not https → null');
reset({ PLANS1aaaaaa: { owner: 'pm@grayco-cs.com', driveSa: true } });
let r = await DO.open('https://drive.google.com/drive/folders/PLANS1aaaaaa', ['pm@grayco-cs.com']);
ok(r.ok && r.opened && r.via === 'drive', 'a file the plans service account can see → opened by it', r);
ok(LOG.length === 1 && LOG[0].b.type === 'anyone' && LOG[0].b.role === 'reader' && LOG[0].b.allowFileDiscovery === false && /sendNotificationEmail=false/.test(LOG[0].q), 'only anyone / reader / not discoverable, no Google e-mail', LOG);
r = await DO.open('https://drive.google.com/drive/folders/PLANS1aaaaaa', []); ok(r.ok && r.already && LOG.length === 1, 'already open → nothing changed', r);
reset({ MINE2bbbbbbb: { owner: 'owner@grayco-cs.com', viewers: ['est@grayco-cs.com'] } });
r = await DO.open('https://drive.google.com/file/d/MINE2bbbbbbb/view', ['est@grayco-cs.com']);
ok(r.ok && r.opened && r.via === 'workspace' && LOG.length === 1 && LOG[0].as === 'W:owner@grayco-cs.com', 'in a GrayCo person\'s own Drive → opened acting as its owner', { r, LOG });
reset({ GC3ccccccccc: { owner: 'someone@othergc.com', viewers: ['est@grayco-cs.com'] } });
r = await DO.open('https://drive.google.com/file/d/GC3ccccccccc/view', ['est@grayco-cs.com']);
ok(!r.ok && /outside/.test(r.why) && LOG.length === 0, 'a file owned outside GrayCo is never touched', r);
reset({ X4dddddddddd: { owner: 'owner@grayco-cs.com' } }); DENY_WS = true;
r = await DO.open('https://drive.google.com/file/d/X4dddddddddd/view', ['owner@grayco-cs.com']);
ok(!r.ok && r.why === 'no access' && LOG.length === 0, 'Workspace scope not granted → still restricted, reported', r);
reset({ OK5eeeeeeeee: { owner: 'pm@grayco-cs.com', driveSa: true }, PRIV6fffffff: { owner: 'pm@grayco-cs.com', driveSa: true } });
const job = { id: 'j1', postedBy: 'pm@grayco-cs.com', plansLinks: [
  { url: 'https://drive.google.com/drive/folders/OK5eeeeeeeee', label: 'Plans' },
  { url: 'https://drive.google.com/drive/folders/PRIV6fffffff', label: 'Our takeoff', vis: 'staff', staffOnly: true, subsVisible: false },
  { url: 'https://app.buildingconnected.com/goto/1', label: 'BC' }] };
const out = await DO.openJob(job, { email: 'pm@grayco-cs.com' });
ok(out.length === 1 && out[0].opened && FILES.PRIV6fffffff.open !== true, 'a job: only the Drive links subs see are opened (a hidden / staff link stays closed)', out);
reset({ S1aaaaaaaaaa: { owner: 'pm@grayco-cs.com', driveSa: true }, S2bbbbbbbbbb: { owner: 'pm@grayco-cs.com', driveSa: true }, S3cccccccccc: { owner: 'pm@grayco-cs.com', driveSa: true } });
for (const k in DO._seen) delete DO._seen[k];
const jobsS = [{ postedBy: 'pm@grayco-cs.com', plansLinks: [{ url: 'https://drive.google.com/drive/folders/S1aaaaaaaaaa', label: 'Plans' }, { url: 'https://drive.google.com/drive/folders/S3cccccccccc', label: 'Ours', staffOnly: true, subsVisible: false }] },
  { postedBy: 'pm@grayco-cs.com', plansLinks: [{ url: 'https://drive.google.com/file/d/S2bbbbbbbbbb/view', label: 'Specs' }, { url: 'https://drive.google.com/drive/folders/S1aaaaaaaaaa', label: 'Plans again' }] }];
let sw = await DO.sweep(jobsS, 4000);
ok(FILES.S1aaaaaaaaaa.open && FILES.S2bbbbbbbbbb.open && !FILES.S3cccccccccc.open && LOG.length === 2, 'a sub loading their jobs: every Drive link they may see is opened once (a staff-only one stays closed)', { sw, LOG });
LOG = []; sw = await DO.sweep(jobsS, 4000);
ok(sw.length === 0 && LOG.length === 0, 'the next load: nothing asked again (remembered)');
global.fetch0 = global.fetch; global.fetch = () => new Promise(() => {}); for (const k in DO._seen) delete DO._seen[k]; for (const k in DO._tok) delete DO._tok[k];
const t0 = Date.now(); await DO.sweep(jobsS, 300); ok(Date.now() - t0 < 1500, 'Google slow → the sub\'s page does not wait past the limit'); global.fetch = global.fetch0;
const SPF = require('fs').readFileSync(path.join(WT, 'netlify/functions/subportal.js'), 'utf8');
ok(/patch DRIVEOPEN2/.test(SPF) && /driveopen\.js'\)\.sweep\(/.test(SPF), 'the portal runs it when a sub loads their jobs');
const PA = require('fs').readFileSync(path.join(WT, 'netlify/functions/portal-access.js'), 'utf8');
ok(/patch DRIVEOPEN3/.test(PA) && /driveopen\.js'\)\.sweep\(ids\.map/.test(PA), 'portal.grayco-cs.com (📋 Jobs to bid) runs it too');
const BH = require('fs').readFileSync(path.join(WT, 'netlify/functions/bid-hub.js'), 'utf8');
ok((BH.match(/await driveOpen\(job, who\)/g) || []).length === 2, 'bid-hub opens them on 📢 post and on a plan link added in 📂 Manage');
console.log('\n' + (fail ? 'FAIL' : 'PASS') + ' DRIVEOPEN ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
