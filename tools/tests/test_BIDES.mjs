// test_BIDES.mjs <build-dir> [shots-dir] — patch BIDES (owner 12/8: "When I do español shouldn't all wording be in español?") in the browser:
// the BUILT bid site (subportal/) on qaa_world's in-memory Supabase with the real subportal.js behind it; a fake translator (no AI is
// called). Made-up people, companies and jobs; nothing leaves this computer, nobody is contacted.
//   1. a sub with Español on: every screen (sign-in, sign-up, job list, job detail with bid form / Q&A / addenda / messages, My Bids,
//      My Work, My Documents) shows no English word (an allowlist of names, codes and units), dates 16/12/2026, "Vence", the role,
//      the trade chips (GrayCo's list and a free-typed one), the scope in Spanish with "Original (English)"
//   2. the free text is translated ONCE: a reload asks the translator nothing; the cache rows are there
//   3. never sent: the bid price, internal notes, e-mail / phone, a ReproConnect plan room's words (that job's scope stays English)
//   4. a supplier and GrayCo staff in Spanish: job list + job detail
//   5. the translator off → English text, no error; English mode unchanged; phone width
import path from 'path'; import fs from 'fs'; import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const W = await import('./qaa_world.mjs');
const { DB, ACC, STORE, putRow, rowsOf } = W;
const BUILD = path.resolve(process.argv[2] || '.'), SHOTS = process.argv[3] || ''; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const ok = (n, c, i) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (i !== undefined && !c ? '  ' + JSON.stringify(i).slice(0, 1500) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { let v; try { v = await f(); } catch (e) { v = null; } if (v) return v; await sleep(250); } return null; };
const ago = h => new Date(Date.now() - h * 3600e3).toISOString(), DAY = n => { const d = new Date(Date.now() + n * 864e5); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const esDate = ymd => ymd.slice(8, 10) + '/' + ymd.slice(5, 7) + '/' + ymd.slice(0, 4);
W.install();
process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
const F = W.fns(BUILD);

/* ── the fake translator: records every request; Spanish for the texts it knows, a Spanish stand-in for the rest ── */
const AI = []; let AI_ON = true;
const KNOWN = {
  'The Project consists of a new 2-story clinic.\nThe scope of work includes framing, roofing and final clean.': 'El proyecto consiste en una clínica nueva de 2 pisos.\nEl alcance del trabajo incluye armazón, techos y limpieza final.',
};
const base = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  if (u.host === 'api.anthropic.com') {
    const body = JSON.parse(init.body); AI.push(body);
    if (!AI_ON) return { ok: false, status: 529, json: async () => ({ type: 'error' }), text: async () => '' };
    const txt = body.messages[0].content[0].text, items = JSON.parse(txt.slice(txt.indexOf('\n') + 1));
    const out = items.map(it => ({ i: it.i, t: (KNOWN[it.text] || ('Texto traducido ' + (it.text.match(/⟦\d+⟧/g) || []).join(' '))).trim() }));
    return { ok: true, status: 200, json: async () => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'translations', input: { items: out } }] }), text: async () => '' };
  }
  return base(url, init);
};
const aiText = () => AI.map(b => JSON.stringify(b)).join('\n');

/* ── the world (made up) ── */
const OWN = 'owner@grayco-cs.com', SUBE = 'sub@demoroof.test', SUPE = 'sales@demosupply.test';
W.H.resetCloud(); W.H.cset('schedule', []); W.H.cset('subs', []); W.H.cset('vendors', []); W.H.cset('leads', []); W.H.cset('projects', []); W.H.cset('estimates', []);
W.H.cset('users', [{ id: 'u1', name: 'Demo Owner', email: OWN, role: 'Admin', payType: 'owner', active: true }]);
DB.gc_staff.push({ email: OWN, name: 'Demo Owner', role: 'admin', active: true });
putRow('users', 'st_own', { id: 'st_own', email: OWN, name: 'Demo Owner', role: 'admin', approved: true, company: 'GrayCo Construction Services', phone: '901-555-0199', authUserId: 'auth-own' }, { user_id: 'st_own', email: OWN });
ACC[OWN] = { pw: 'Own-Pass-1', id: 'auth-own' };
putRow('users', 'u_sub', { id: 'u_sub', role: 'sub', approved: true, email: SUBE, name: 'Demo Sub', company: 'Demo Roofing LLC', phone: '901-555-0142', trades: ['Roofing'], lang: 'es', authUserId: 'auth-sub', emailVerifiedAt: ago(500), createdAt: ago(900) }, { user_id: 'u_sub', email: SUBE });
ACC[SUBE] = { pw: 'Sub-Pass-1', id: 'auth-sub' };
putRow('users', 'u_sup', { id: 'u_sup', role: 'supplier', approved: true, email: SUPE, name: 'Demo Supplier', company: 'Demo Supply Co', authUserId: 'auth-sup', lang: 'es', emailVerifiedAt: ago(500) }, { user_id: 'u_sup', email: SUPE });
ACC[SUPE] = { pw: 'Sup-Pass-1', id: 'auth-sup' };
const far = DAY(300);
putRow('subdocs', 'u_sub', { items: [{ id: 'd1', type: 'w9', label: 'W-9', fileName: 'w9.pdf', uploadedAt: ago(100) }, { id: 'd2', type: 'insurance_general', label: 'GL', fileName: 'gl.pdf', expirationDate: far, uploadedAt: ago(100) },
  { id: 'd3', type: 'insurance_workers_comp', label: 'WC', fileName: 'wc.pdf', expirationDate: far, uploadedAt: ago(100) }] }, { user_id: 'u_sub' });
STORE.set('subportal-files/staff/j1/a101.pdf', W.PDF('A-101', 3000));
const DUE = DAY(8);
const SCOPE = 'The Project consists of a new 2-story clinic.\nThe scope of work includes framing, roofing and final clean.';
putRow('jobs', 'j1', { id: 'j1', title: 'Demo Clinic Norte', address: '100 Demo Ave, Memphis, TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DUE, bidDueTime: '14:00', grayCoRole: 'gc',
  tradesSought: 'Framing, Demolition, Concrete, Roofing, lockers, cabinets, demo, paint, Fluid-applied membrane', pmId: 'st_own', estimatorId: 'st_own', poNumber: 'Q482', postedAt: ago(30), postedBy: OWN, createdAt: ago(30),
  scope: SCOPE, notes: 'Call Demo Owner at 901-555-0199 or owner@grayco-cs.com with questions. Budget $250,000.', internalNotes: 'SECRET-STAFF-NOTE do not share', projectType: 'commercial',
  siteWalk: { date: DAY(3), time: '09:30', location: 'Main entrance', mandatory: true }, questionsDue: DAY(5), requirements: { bond: true, coi: true },
  tradeScopes: [{ id: 'ts1', trade: 'Roofing', scope: 'Install new TPO roof over the clinic wing.' }],
  addenda: [{ num: 1, date: DAY(-1), title: 'Addendum 1', text: 'Roof drains moved to the north side.', publishedAt: ago(20), files: [] }],
  plans: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', size: 3000, category: 'Plans' }], suppliersCanQuote: true, materialList: 'TPO membrane 60 mil, 40 squares' }, { job_id: 'j1' });
putRow('plans', 'j1', { items: [{ name: 'A-101 Floor Plan.pdf', type: 'application/pdf', fileRef: 'staff/j1/a101.pdf', category: 'Plans' }] }, { job_id: 'j1' });
putRow('jobs', 'j2', { id: 'j2', title: 'Demo Library Reroof', address: '9 Book St, Demo TN', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(12), grayCoRole: 'sub', tradesSought: 'Roofing', pmId: 'st_own', estimatorId: 'st_own',
  scope: 'REPRO-SCOPE remove existing roof down to deck and install a new roof system.', bidResultsSharing: 'full', createdAt: ago(60), postedAt: ago(60), postedBy: OWN,
  planRoom: { url: 'https://www.mrplanroom.com/projects/4821/details/demo-library', kind: 'repro', reader: 'plain', aiNote: 'www.mrplanroom.com asks that its pages not be fed to AI tools (robots.txt Content-Signal ai-input=no)', fields: { scope: 'remove existing roof down to deck and install a new roof system' } } }, { job_id: 'j2' });
putRow('users', 'u_pend', { id: 'u_pend', role: 'sub', approved: false, email: 'pending@demopaint.test', name: 'Demo Pending', company: 'Demo Paint LLC', trades: ['Paint'], lang: 'es', authUserId: 'auth-pend', emailVerifiedAt: ago(5), createdAt: ago(5) }, { user_id: 'u_pend', email: 'pending@demopaint.test' });
ACC['pending@demopaint.test'] = { pw: 'Pend-Pass-1', id: 'auth-pend' };
putRow('questions', 'q1', { id: 'q1', jobId: 'j1', userId: 'st_x', body: 'Is the roof insulation in the scope?', answer: 'Yes, tapered insulation is included.', answeredAt: ago(5), at: ago(8), visibility: 'public', num: 1 }, { job_id: 'j1', user_id: 'st_x' });
putRow('messages', 'm1', { id: 'm1', jobId: 'j1', senderId: 'st_own', senderRole: 'admin', senderName: 'Demo Owner', recipientSubId: 'u_sub', body: 'Please confirm you can start in March.', at: ago(4) }, { job_id: 'j1', user_id: 'u_sub' });
putRow('bids', 'b1', { id: 'b1', jobId: 'j2', userId: 'u_sub', userName: 'Demo Sub', userCompany: 'Demo Roofing LLC', userEmail: SUBE, amount: 48250, notes: 'BIDNOTE-PRICE-48250 includes tear-off', status: 'submitted', submittedAt: ago(10) }, { job_id: 'j2', user_id: 'u_sub' });

/* ── English words: the bid site's own English dictionary (minus words its Spanish uses too) + common words; names / codes allowed ── */
const SRC = fs.readFileSync(path.join(BUILD, 'subportal-app/src/App.jsx'), 'utf8');
const enBlock = SRC.slice(SRC.indexOf('\n  en: {'), SRC.indexOf('\n  es: {')), esBlock = SRC.slice(SRC.indexOf('\n  es: {'), SRC.indexOf('\n};', SRC.indexOf('\n  es: {')));
const strWords = b => (b.match(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`/g) || []).join(' ').match(/[A-Za-z][A-Za-z']+/g) || [];
const ES_W = new Set(strWords(esBlock).map(w => w.toLowerCase()));
const COMMON = 'the of and to in is are for with on at by from this that your you our we not be it as or an all no yes due plan plans bid bids job jobs open closed view new send save cancel edit delete back next more less days day left today overdue submit submitted sign log out in up password email phone name company trade trades scope notes question questions answer answers message messages upload download file files document documents add remove change update help close show hide here there when where what who how will can may must should please thank thanks welcome my me us one two three each every only also before after about over under into than then now just been was were has have had do does did done get got make made see seen take taken use used need needs want ready waiting pending approved approve deny denied private public status total amount price quote quotes include includes included exclude excludes excluded none other others first last start end date time week month year month apply request requested invite invited account settings profile work pay paid bill bills order orders schedule addendum addenda acknowledge acknowledged specs plan room link links clear review reviewed accept accepted reject rejected decline declined won lost draft'.split(' ');
const ALLOW = new Set(('grayco demo pdf zip dwg w coi gc po pm hvac tpo epdm mbe wbe ok ein dba tn ar ms bcb llc co inc ft sf sq lf ea id url ach ach usd am pm st ave dr rd tx gl wc ' +
  'english español es usa us memphis norte clinic library reroof book rosa tom owner supply roofing construction services subportal portal bids grayco-cs com test a b c x i ii iii e mail ' +
  'iphone android safari chrome app apps online web wifi e-mail ok sms texto ' +
  'stop ' +   /* STALE: the SMS opt-out keyword STOP stays in English in every language (carrier rule; SUBQUIET first-day text note) */
  // Spanish words that are also English words
  'no general total final original plan plans error material materials local real normal mismo idea area' ).split(/\s+/).filter(Boolean));
const EN = new Set(strWords(enBlock).concat(COMMON).map(w => w.toLowerCase().replace(/'s$/, '')).filter(w => w.length > 1 && !ES_W.has(w) && !ALLOW.has(w)));
const WORLD = ['Demo Clinic Norte', '100 Demo Ave, Memphis, TN', 'Demo Library Reroof', '9 Book St, Demo TN', 'A-101 Floor Plan.pdf', 'A-101 Floor Plan', 'Demo Owner', 'Demo Sub', 'Demo Roofing LLC', 'Demo Supplier', 'Demo Supply Co',
  'GrayCo Construction Services', 'Construction Services', SUBE, SUPE, OWN, 'Main entrance', 'TN #85034 BCB', 'bids.grayco-cs.com', 'portal.grayco-cs.com', 'Original (English)', 'English', 'w9.pdf', 'gl.pdf', 'wc.pdf', 'E-SIGN', 'Demo Pending', 'Demo Paint LLC', 'pending@demopaint.test', 'REPRO-SCOPE remove existing roof down to deck and install a new roof system.'];
function englishIn(text, extra){
  let t = String(text || '').replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, ' ');
  WORLD.concat(extra || []).forEach(w => { t = t.split(w).join(' '); });
  const hits = [];
  t.split('\n').forEach(line => {
    const ws = (line.match(/[A-Za-zÁÉÍÓÚÑáéíóúñü][A-Za-zÁÉÍÓÚÑáéíóúñü']*/g) || []).filter(w => EN.has(w.toLowerCase().replace(/'s$/, '')) && !/[áéíóúñü]/i.test(w));
    if (ws.length) hits.push(ws.join(',') + '  ⟵  ' + line.trim().slice(0, 140));
  });
  return hits;
}
async function screenText(p){
  return p.evaluate(() => {
    const ph = [...document.querySelectorAll('input[placeholder],textarea[placeholder]')].filter(e => e.offsetParent !== null).map(e => e.getAttribute('placeholder'));
    const opts = [...document.querySelectorAll('select')].filter(e => e.offsetParent !== null).map(s => [...s.options].map(o => o.textContent).join('\n'));
    const tips = [...document.querySelectorAll('button[title],a[title],[aria-label]')].filter(e => e.offsetParent !== null).map(e => e.getAttribute('title') || e.getAttribute('aria-label'));
    return [document.body.innerText].concat(ph, opts, tips).join('\n');
  });
}
const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: true }); };
async function noEnglish(p, name, extra){ const tx = await screenText(p); const h = englishIn(tx, extra); ok(name + ': no English words (es)', !h.length, h.slice(0, 25)); await shot(p, name.replace(/\W+/g, '_')); return tx; }

const PW = require(path.join(process.env.NODE_PATH || '/opt/node22/lib/node_modules', 'playwright')  /* MISSING FILE: the old scratch node_modules is gone */);
const errs = []; let dialogs = 0;
async function newPage(ctx, tag, lang){
  await ctx.addInitScript(l => { try { if (!sessionStorage.getItem('bides_set')) { localStorage.setItem('gc_lang', l); sessionStorage.setItem('bides_set', '1'); } } catch (e) {} }, lang || 'es');
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(tag + ': ' + String(e.message).slice(0, 200)));
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); });
  if (process.env.BIDES_DEBUG) p.on('response', async r => { try { const q = r.request().postData() || ''; if (/"action":"translate"/.test(q)) console.log('DBG translate', r.status(), (await r.text()).slice(0, 300)); } catch (e) {} });
  await p.goto('https://bids.test/');
  return p;
}
const openJob = async (p, title) => { await p.click(`text=${title}`); await p.waitForSelector('[data-bid-details], #bid-details, [data-docpills]', { timeout: 20000 }).catch(() => {}); await sleep(1500); };
const nav = async (p, id) => { await p.click(`[data-nav="${id}"]`); await sleep(1500); };

const browser = await PW.chromium.launch();
try {
  /* ── 1. sub, desktop, Español ── */
  const ctx = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const A = await newPage(ctx, 'sub', 'es');
  await A.waitForSelector('input[type=email]', { timeout: 30000 });
  await sleep(1200);
  await noEnglish(A, '1a sign-in');
  await W.bidsLogin(A, SUBE, 'Sub-Pass-1');
  await A.waitForSelector('[data-nav="jobs"]', { timeout: 30000 });
  await until(async () => (await A.$$('[data-tx="es"]')).length > 0, 15000);
  const list = await noEnglish(A, '1b job list');
  ok('1c the card: "Somos el GC", "Vence ' + esDate(DUE) + '", "1 plano", Spanish trade chips (list + free-typed), the scope in Spanish', /Somos el GC/.test(list) && list.includes('Vence ' + esDate(DUE)) && /1 plano\b/.test(list)
    && /Armazón/.test(list) && /Casilleros/.test(list) && /Gabinetes/.test(list) && /Demolición/.test(list) && /El proyecto consiste en una clínica nueva/.test(list), list.slice(0, 1500));
  ok('1d the ReproConnect job\'s scope stays English (never sent)', /REPRO-SCOPE remove existing roof/.test(list) && !/REPRO-SCOPE|remove existing roof|mrplanroom/.test(aiText()));
  await openJob(A, 'Demo Clinic Norte');
  { let calm = 0;   /* each piece shows in English until its Spanish arrives, and GrayCo's message panel loads after the scope: wait until nothing changes any more */
    await until(async () => { const b = await A.evaluate(() => document.body.innerText); calm = /El alcance del trabajo incluye/.test(b) && (b.match(/Texto traducido/g) || []).length >= 4 && !/Fluid-applied membrane|Please confirm you can start in March/.test(b) ? calm + 1 : 0; if (calm < 6) await sleep(400); return calm >= 6; }, 40000); }
  const det = await noEnglish(A, '1e job detail');
  ok('1f detail: scope, trade scope, addendum, Q&A answer, GrayCo message, the free-typed trade in Spanish; site walk date es', /El alcance del trabajo incluye armazón/.test(det) && !/Fluid-applied membrane/.test(det) && (det.match(/Texto traducido/g) || []).length >= 4 && det.includes(esDate(DAY(3))), det.slice(0, 2500));
  const tg = await A.$('[data-tx-toggle]');
  if (tg) await tg.click();
  await sleep(300);
  const orig = await A.evaluate(() => document.body.innerText);
  ok('1g "Original (English)" shows the English; again → Spanish', /The Project consists of a new 2-story clinic|The scope of work includes/.test(orig));
  if (tg) await A.click('[data-tx-toggle]');
  /* the request form, an empty bid → the error, the question box */
  const pr = await A.$('text=📩 Pedir planos / más información'); if (pr) { await pr.click(); await sleep(600); await noEnglish(A, '1e2 request plans form'); const c = await A.$('text=Cancelar'); if (c) await c.click(); }
  const sb = await A.$('[data-bid-form="1"] button:has-text("Enviar Oferta")'); if (sb) { await sb.click(); await sleep(800); await noEnglish(A, '1e3 bid form error'); }
  /* the job they bid on (results shared) */
  await A.click('[data-nav="jobs"]'); await sleep(800); await openJob(A, 'Demo Library Reroof'); await noEnglish(A, '1e4 job with my bid + results');
  /* STALE (patch SUBSIMPLE3): a sub has three areas — My bids is the switch on 📢 Bids; pay & agreements is a button on 🧰 My jobs */
  await nav(A, 'jobs'); await A.click('[data-bids-sw="myBids"]'); await sleep(1500); await noEnglish(A, '1h My Bids');
  await nav(A, 'myJobs'); await noEnglish(A, '1i0 My jobs');
  await A.click('[data-sj-pay]'); await sleep(1500); await noEnglish(A, '1i Pay & agreements');
  await nav(A, 'mySettings'); await noEnglish(A, '1j My Documents');
  /* 2. once */
  const n0 = AI.length, cached = rowsOf('xlate').length;
  await A.reload(); await A.waitForSelector('[data-nav="jobs"]', { timeout: 30000 });
  await until(async () => (await A.$$('[data-tx="es"]')).length > 0, 15000); await sleep(1500);
  ok('2a free text translated once and cached: a reload asks the translator nothing', AI.length === n0 && cached >= 6 && rowsOf('xlate').every(r => /^es_[0-9a-f]{40}$/.test(r.id)), { calls: AI.length - n0, cached });
  /* 3. never sent */
  const sent = aiText();
  ok('3a never sent: the bid price / bid notes, internal notes, e-mail, phone, dollar amounts, ReproConnect words', AI.length > 0 && !/48250|48,250|BIDNOTE|SECRET-STAFF-NOTE|owner@grayco|901-555|\$250|REPRO|mrplanroom/.test(sent), sent.slice(0, 600));
  const notesRow = rowsOf('xlate').map(r => (r.data || r).t || '').find(x => /Texto traducido/.test(x) && /owner@grayco-cs\.com/.test(x));
  ok('3b e-mail / phone / dollars are put back in the Spanish', !!notesRow && /901-555-0199/.test(notesRow) && /\$250,000/.test(notesRow) && !/⟦/.test(notesRow), notesRow || rowsOf('xlate').map(r => (r.data || r).t));
  await ctx.close();

  /* ── sign-up screen ── */
  const cx2 = await W.bidsCtx(browser, BUILD, F, 'phone');
  const S = await newPage(cx2, 'signup', 'es');
  await S.waitForSelector('input[type=email]', { timeout: 30000 });
  const reg = await S.$('text=Solicitar acceso');
  if (reg) { await reg.click(); await sleep(800); }
  await noEnglish(S, '1k sign-up');
  const back = await S.$('text=¿Ya tiene cuenta?'); if (back) { await back.click(); await sleep(500); }
  const fp = await S.$('text=¿Olvidó su contraseña?'); if (fp) { await fp.click(); await sleep(600); await noEnglish(S, '1l forgot password'); }
  await cx2.close();

  /* ── 4. supplier and staff in Spanish ── */
  const cx3 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const P = await newPage(cx3, 'supplier', 'es');
  await W.bidsLogin(P, SUPE, 'Sup-Pass-1'); await P.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  await noEnglish(P, '4a supplier job list');
  await openJob(P, 'Demo Clinic Norte'); await noEnglish(P, '4b supplier job detail');
  await nav(P, 'myQuotes'); await noEnglish(P, '4c supplier My Quotes');
  await nav(P, 'myWork'); await noEnglish(P, '4c2 supplier My Work');
  await nav(P, 'mySettings'); await noEnglish(P, '4c3 supplier My Documents');
  await cx3.close();
  const cx4 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const G = await newPage(cx4, 'staff', 'es');
  await W.bidsLogin(G, OWN, 'Own-Pass-1'); await G.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  await noEnglish(G, '4d staff job list');
  await openJob(G, 'Demo Clinic Norte'); await noEnglish(G, '4e staff job detail', ['Admin']);   /* the role word "Admin" is the same in the site's Spanish (Solo un Admin …) */
  const cx7 = await W.bidsCtx(browser, BUILD, F, 'phone');
  const N = await newPage(cx7, 'pending', 'es');
  await W.bidsLogin(N, 'pending@demopaint.test', 'Pend-Pass-1'); await sleep(3000);
  await noEnglish(N, '4f sub waiting for approval');
  await cx7.close();
  await cx4.close();

  /* ── 5. translator off; English mode ── */
  const fresh = 'Bring your own lift for the canopy work.';
  putRow('jobs', 'j3', { id: 'j3', title: 'Demo Canopy Job', status: 'open', visibility: 'public', draft: false, bidDueDate: DAY(20), grayCoRole: 'gc', tradesSought: 'Roofing', scope: fresh, pmId: 'st_own', estimatorId: 'st_own', createdAt: ago(1), postedAt: ago(1), postedBy: OWN }, { job_id: 'j3' });
  AI_ON = false;
  const cx5 = await W.bidsCtx(browser, BUILD, F, 'phone');
  const Q = await newPage(cx5, 'aioff', 'es');
  await W.bidsLogin(Q, SUBE, 'Sub-Pass-1'); await Q.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(3000);
  const off = await Q.evaluate(() => document.body.innerText);
  ok('5a translator off → that scope in English, the cached ones still Spanish, no error shown', off.includes(fresh) && /El proyecto consiste/.test(off) && !/error|no se pudo/i.test(off.replace(fresh, '')), off.slice(0, 800));
  const wide = await Q.evaluate(() => ({ w: document.documentElement.scrollWidth, v: window.innerWidth }));
  ok('5b phone: no sideways scroll', wide.w <= wide.v + 1, wide);
  await cx5.close();
  const cx6 = await W.bidsCtx(browser, BUILD, F, 'desktop');
  const E = await newPage(cx6, 'english', 'en');
  await W.bidsLogin(E, SUBE, 'Sub-Pass-1'); await E.waitForSelector('[data-nav="jobs"]', { timeout: 30000 }); await sleep(1500);
  const en = await E.evaluate(() => document.body.innerText);
  ok('5c English mode: English as before ("We\'re GC", "Due", the scope in English, no toggle)', /We're GC/.test(en) && /Due /.test(en) && en.includes('The Project consists of a new 2-story clinic.') && !(await E.$('[data-tx-toggle]')), en.slice(0, 600));
  await cx6.close();
  ok('6 no popups, no page errors', dialogs === 0 && !errs.length, { dialogs, errs });
} finally { await browser.close(); }
const pass = R.filter(Boolean).length;
console.log(`\n${pass}/${R.length} passed`);
process.exit(pass === R.length ? 0 : 1);
