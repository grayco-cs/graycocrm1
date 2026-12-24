/* ============================================================================
   GrayCo — patch PLANSCOPE: the database / file / AI / alert side of _lib/planscope.js (the rules live there, pure).
   netlify/functions/_lib/planscope-io.js

   Where things are (all staff only):
     sp_rows planscope:<job id>   { jobId, status: idle | running | draft | published | error, run (what was read, the cost counters),
                                    sheets, sections, schedules, drafts [the per-trade draft scopes], autoDraft, gc (General conditions
                                    inputs), alerts { <kind>|<due>: at }, ready { at, due } }
     sp_rows settings:planscope    ⚙ { selfPerform: [trades our crews do], lowPct, highPct, rules: { <trade>: { include, exclude, checklist } },
                                    gc: { cushionPct, cushionOn: 'gc' | 'job', items: [{ name, basis: month | lump, price }] } }
     gc_kv gc_planscope_alerts     the alert / schedule ledger (once per job per alert per due date)
   The bid site never serves the planscope collection or the settings row to a sub (subportal.js loadKey: collections + plans: / subdocs: only).
   Every outside call goes through _D (tests replace it).
   ========================================================================== */
'use strict';
const crypto = require('crypto');
const P = require('./planscope.js');
const { s, low, arr, obj, clip, LIMITS } = P;

function ATC(){ return require('../../../autotakeoff-core.js'); }   /* patch WALLSTOP */
function SP(){ return require('../subportal.js')._hub; }
function HUB(){ return require('../bid-hub.js')._test; }
function SA(){ return require('./smsalert.js'); }
function JA(){ return require('./jobassign.js'); }
function site(){ return (s(process.env.CRM_URL) || 'https://crm.grayco-cs.com').replace(/\/$/, ''); }
function bidsOrigin(){ try { return SP().PORTAL_ORIGIN; } catch (e) { return 'https://bids.grayco-cs.com'; } }
function sbUrl(){ return s(process.env.SUPABASE_URL || 'https://ieeonhpfahmwwecizdut.supabase.co').replace(/\/$/, ''); }
function svcH(){ const k = s(process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY); return { apikey: k, Authorization: 'Bearer ' + k }; }

/* an optional module (phase 2 / another branch): a non-static require, so the bundle builds without it; absent → null */
function optReq(p){ try { return require(p); } catch (e) { return null; } }
const _D = {
  now: () => Date.now(),
  getRow: (c, id) => SP().getRow(c, id),
  putRow: (c, id, data, jobId, by) => SP().upsertRows([{ collection: c, id, job_id: jobId || null, data }], by || 'planscope'),
  listRows: f => SP().listRows(f),
  eq: (a, b) => SP().eq(a, b),
  jobRow: async id => { const r = await SP().getRow('jobs', s(id)); return r && r.data ? Object.assign({}, r.data) : null; },
  saveJob: (job, by) => { job.updatedAt = new Date().toISOString(); return SP().upsertRows([SP().rowFor('jobs', job)], by || 'planscope'); },
  plansOf: id => SP().plansOf(id),
  /* patch SCOPEACC: a short-lived signed link to one plan file (the review's "jump to the page") — staff only, nothing stored */
  sign: async ref => { const x = [{ fileRef: s(ref) }]; try { await SP().signAll(x); } catch (e) { return ''; } return /^https:\/\//.test(s(x[0].dataUrl)) ? s(x[0].dataUrl) : ''; },
  /* a plan file's bytes (the bid site's bucket; a CRM big plan set lives in crm-plans) — never more than LIMITS.fileBytes */
  fileBytes: async (ref, bucket) => {
    const b = bucket || 'subportal-files', u = sbUrl() + '/storage/v1/object/' + b + '/' + s(ref).split('/').map(encodeURIComponent).join('/');
    const r = await fetch(u, { headers: svcH() }); if (!r.ok) return null;
    const len = +((r.headers && r.headers.get && r.headers.get('content-length')) || 0); if (len > LIMITS.fileBytes) return { tooBig: len };
    const buf = Buffer.from(await r.arrayBuffer()); return buf.length > LIMITS.fileBytes ? { tooBig: buf.length } : buf;
  },
  pdfText: (buf) => require('./pdftext.js').text(buf, { maxChars: LIMITS.pages * LIMITS.pageChars }),
  scanText: async (buf) => { try { const r = await require('../doc-post.js')._t.textOf(buf, 'pdf', 'application/pdf'); return s(r && r.text); } catch (e) { return ''; } },   /* doc-post's existing reader (≤ 15 MB, its own caps) */
  ask: o => require('./ai.js').ask(o),
  aiReady: () => require('./ai.js').ready(),
  subBids: id => HUB().subBids(id),
  audience: job => HUB().audience(job),
  activity: id => SP().listRows([SP().eq('collection', 'activity'), SP().eq('job_id', id)]).then(l => l.map(r => r.data || {})).catch(() => []),
  people: () => SA()._D.people(),
  kvRead: keys => SP().kvRead(keys),
  kvCas: (k, f) => SA()._D.kvCas(k, f),
  index: () => JA().index(),
  post: msg => JA()._D.post(msg),
  owners: async pp => { try { const o = await SA().loadOwners(pp), O = require('./owners.js'), h1 = O.holder(o, 1), h2 = O.holder(o, 2); return { owner1: h1 ? low(h1.email) : '', owner2: h2 ? low(h2.email) : '' }; } catch (e) { return { owner1: '', owner2: '' }; } },
  text: async (email, body, link) => {   /* one staff text: their own cell; staffDirect holds it through their quiet hours (6 PM / 9 PM owners → 7 AM) */
    const S = SA(); let set = {}; try { set = await S.load(); } catch (e) { set = {}; }
    const row = obj(set.people)[email]; if (row && row.on === false) return { sent: 0, why: 'their texts are switched off' };
    const ph = await S.cellOf(email); if (!ph) return { sent: 0, why: 'no cell on their CRM record' };
    const r = await S.staffDirect(ph, body, { email, link, ctx: { type: 'planscope' } });
    return r && r.ok ? { sent: 1, held: !!r.held } : { sent: 0, why: s(r && (r.why || r.error)) || 'not sent' };
  },
  schedUpd: mutate => SP().schedKvUpd(mutate),
  handOff: o => require('../bid-inbox.js')._lib.handOffJson(o),   /* patch SPECMATS: the automatic read runs in the background */
  takeoff: async jobId => {   /* phase 2 (claude/autotakeoff): the module, else its gc_kv row; absent → null (never an error) */
    try { const T = optReq('./autotakeoff.js'); if (T && typeof T.autotakeoffFor === 'function') { const r = (await T.autotakeoffFor(jobId)) || null; return r && r.record ? Object.assign({}, r, { record: ATC().provenOnly(r.record) }) : r; } } catch (e) {}
    try { const k = 'gc_autotakeoff_' + s(jobId), v = obj(await SP().kvRead([k]))[k]; return v && typeof v === 'object' ? ATC().provenOnly(v) : null; } catch (e) { return null; }
  },
  /* phase 2's 3D model of the job (_lib/autotakeoff.js model3dFor, else the takeoff row's model3d); absent → null */
  model3d: async (jobId, tk) => {
    try { const T = optReq('./autotakeoff.js'); if (T && typeof T.model3dFor === 'function') { const m = await T.model3dFor(jobId); if (m && m.ok !== false && (s(m.url) || s(m.id) || (m.model3d && typeof m.model3d === 'object' && (s(m.model3d.url) || s(m.model3d.ref) || s(m.model3d.id))))) return m; } } catch (e) {}   /* only a wrapper that carries a real model (model3dFor answers { model3d: null, url: '' } when there is none) */
    return tk && tk.model3d ? tk.model3d : null;
  }
};
/* what a screen needs about the 3D model: ready or not, and where PlanBuilder opens it (never the model itself) */
/* phase 2's 3D estimate: targetEstimate { total, approvedBy, at, source:'3d' } — APPROVED (approvedBy + a total) → "Tentative target (3D, approved)",
   the job's working estimate number until a real estimate is adopted (then superseded); a 3D estimate not approved → "3D estimate — needs approval",
   no number anywhere; absent → null (nothing shown). money = may this person see estimate numbers. */
function targetOut(tk, ad, money){
  tk = obj(tk); const te = tk.targetEstimate && typeof tk.targetEstimate === 'object' ? tk.targetEstimate : null;
  const pending = !te && !!(tk.estimate3d || obj(tk.model3d).estimate);
  if (!te && !pending) return null;
  /* patch COUNTSTOP: a target from before the rule, or one taken back, is not a number anyone works with (the takeoff's gate says so) */
  const gone = te && s(te.approvedBy) && obj(ATC().gate('target', te)).superseded; if (gone && typeof gone === 'object' && !s(obj(ad).adoptedEstId)) return { approved: false, label: gone.why === 'withdrawn' ? '3D estimate — needs approval' : '3D estimate — approve it again', total: null };
  const ok = !!(te && s(te.approvedBy) && isFinite(+te.total) && +te.total > 0);
  if (!ok) return { approved: false, label: '3D estimate — needs approval', total: null };
  ad = obj(ad); const sup = s(ad.adoptedEstId) || s(te.supersededAt);
  return { approved: true, label: 'Tentative target (3D, approved)', total: money ? Math.round(+te.total * 100) / 100 : null, approvedBy: s(te.approvedBy), at: s(te.at), source: s(te.source) || '3d',
    superseded: !!sup, supersededBy: s(ad.adoptedName) || s(te.supersededEst) || '', working: !sup };
}
function m3dOut(m){ if (!m) return { ready: false, why: '3D not ready — plans not read yet' }; m = typeof m === 'object' ? m : {}; return { ready: true, at: s(m.at || m.builtAt), url: /^\/planbuilder\/|^https:\/\//.test(s(m.url || m.open)) ? s(m.url || m.open) : '', plan: s(m.plan || m.planId) }; }

/* ── settings ── */
async function settings(){
  let d = {}; try { const r = await _D.getRow('settings', P.SET_ID); d = obj(r && r.data); } catch (e) { d = {}; }
  return { selfPerform: arr(d.selfPerform).map(x => clip(x, 60)).filter(Boolean), lowPct: +d.lowPct > 0 ? +d.lowPct : 25, highPct: +d.highPct > 0 ? +d.highPct : 40,
    rules: obj(d.rules), gc: Object.assign({}, P.GC_DEFAULT, obj(d.gc)), by: s(d.by), at: s(d.at), specAuto: d.specAuto !== false };   /* patch SPECMATS: ⚙ the automatic materials read (on) */
}
function cleanRules(R){
  const out = {}; Object.keys(obj(R)).slice(0, 80).forEach(k => { const t = P.master(k); if (!t) return; const r = obj(R[k]);
    const l = v => arr(v).map(x => clip(P.scrub(x), 240)).filter(Boolean).slice(0, 40);
    out[t] = { include: l(r.include), exclude: l(r.exclude), checklist: l(r.checklist) }; });
  return out;
}
async function saveSettings(who, b){
  if (!who.admin) return { code: 403, error: 'Only an Owner / admin changes the plan-scope settings.' };
  const cur = await settings(), at = new Date(_D.now()).toISOString();
  const next = Object.assign({}, cur, { by: who.email, at });
  if (Array.isArray(b.selfPerform)) next.selfPerform = b.selfPerform.map(P.master).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 30);
  if (b.lowPct != null) next.lowPct = Math.max(5, Math.min(90, +b.lowPct || 25));
  if (b.highPct != null) next.highPct = Math.max(5, Math.min(300, +b.highPct || 40));
  if (b.rules) next.rules = cleanRules(b.rules);
  if (typeof b.specAuto === 'boolean') next.specAuto = b.specAuto;   /* patch SPECMATS */
  if (b.gc) { const g = obj(b.gc); next.gc = { cushionPct: Math.max(0, Math.min(50, isFinite(+g.cushionPct) ? +g.cushionPct : 10)), cushionOn: g.cushionOn === 'job' ? 'job' : 'gc',
    items: arr(g.items).map(x => ({ name: clip(x && x.name, 60), basis: x && x.basis === 'lump' ? 'lump' : 'month', price: x && x.price != null && +x.price > 0 ? Math.round(+x.price * 100) / 100 : null })).filter(x => x.name).slice(0, 40) }; }
  await _D.putRow('settings', P.SET_ID, next, null, who.email);
  return { ok: true, settings: next };
}

/* ── the planscope row ── */
async function rowOf(jobId){ try { const r = await _D.getRow(P.KIND, s(jobId)); return Object.assign({ jobId: s(jobId), status: 'idle', drafts: [] }, obj(r && r.data)); } catch (e) { return { jobId: s(jobId), status: 'idle', drafts: [] }; } }
async function saveRow(ps, by){ await _D.putRow(P.KIND, s(ps.jobId), ps, s(ps.jobId), by); return ps; }

/* ── who: the job's estimator (by the job's estimator field / its contacts), else the Owner 1 seat (owner 12/11: "for now Owner 1") ── */
async function estimatorOf(job, ix, pp){
  let e = ''; try { const W = JA().who, c = obj(job && job.contacts); e = W(ix, job && job.estimatorId) || W(ix, c.estEmail) || W(ix, c.estName) || W(ix, job && job.estimatorEmail); } catch (er) { e = ''; }
  if (e) return { email: e, why: 'estimator' };
  const o = await _D.owners(pp); return o.owner1 && ix.byEmail[o.owner1] ? { email: o.owner1, why: 'Owner 1 (no estimator on the job)' } : { email: '', why: 'no estimator and no Owner 1 seat' };
}

/* ════════════ A. build scopes from plans ════════════ */
function isPdf(f){ return /pdf/i.test(s(f && f.type)) || /\.pdf$/i.test(s(f && f.name)); }
function planFiles(items){
  const l = arr(items).filter(f => f && s(f.fileRef) && isPdf(f) && !/invitation|bid form|itb|solicitation/i.test(s(f.name)));
  const cur = l.filter(f => f.current !== false);
  return cur.sort((a, b) => (/spec/i.test(s(b.category)) - /spec/i.test(s(a.category))) || ((b.current === true) - (a.current === true))).slice(0, LIMITS.files);
}
/* patch SPECMATS: the published addenda's PDF files (the newest first, ≤ 4) — read like the plans, each line marked with its addendum */
function addendaFiles(job){
  const out = [];
  arr(job && job.addenda).filter(a => a && a.publishedAt).sort((a, b) => (Number(b.num) || 0) - (Number(a.num) || 0)).forEach(a => arr(a.files).forEach(f => {
    if (f && s(f.fileRef) && isPdf(f) && out.length < 4) out.push({ name: s(f.name) || ('Addendum ' + a.num + '.pdf'), fileRef: s(f.fileRef), type: s(f.type), category: 'Addendum', addendum: Number(a.num) || 0 }); }));
  return out;
}
function withAddenda(items, job){ const have = {}; arr(items).forEach(f => { have[s(f.fileRef)] = 1; }); return arr(items).concat(addendaFiles(job).filter(f => !have[f.fileRef])).slice(0, LIMITS.files + 4); }
/* the plan set a read covers (file + size) — a different set → specAuto reads again */
function planSig(items){ return crypto.createHash('sha1').update(arr(items).map(f => s(f.fileRef) + '|' + (Number(f.size) || 0)).sort().join('\n')).digest('hex').slice(0, 16); }
/* kicked by the 📐 button (planscope.js → bid-inbox-background, or inline when there is no background) */
/* opt.dry (patch ESTFIX6 — the admin 🧪 Accuracy check): read + rules + AI exactly as a build, but NOTHING is saved (the job's drafts and
   status stay as they are) — the drafts come back for scoring only */
async function build(jobId, opt){
  opt = opt || {}; const by = s(opt.by) || 'staff', t0 = _D.now(), dry = opt.dry === true;
  const job = await _D.jobRow(jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const set = await settings(), ps = dry ? { jobId: s(jobId), status: 'idle', drafts: [] } : await rowOf(jobId);
  /* patch SPECMATS: an AUTOMATIC re-read (new plans / an addendum — specAuto) on a job whose scopes were already drafted refreshes only the
     specified materials: the drafts, their status and the review stay exactly as staff left them */
  const keep = !dry && opt.auto === true && arr(ps.drafts).length > 0;
  if (keep) { const cur = await rowOf(jobId); cur.specRunning = new Date(t0).toISOString(); await saveRow(cur, by); }
  else { ps.status = 'running'; ps.startedAt = new Date(t0).toISOString(); ps.by = by; ps.why = '';
  if (!dry) await saveRow(ps, by); }
  /* patch ESTFIX6: the bid role (PRIMESUB on the job's CRM lead) — the GC block only when GrayCo is the prime */
  let role = ''; try { let lead = null; if (s(job.crmLeadId) && _D.kvRead) { const pp = await _D.kvRead(['leads']); const L = Array.isArray(pp && pp.leads) ? pp.leads : arr(obj(pp && pp.leads).v); lead = L.find(l => l && s(l.id) === s(job.crmLeadId)) || null; } role = P.roleOf(job, lead); } catch (e) { role = ''; }
  const run = { files: [], pages: 0, chars: 0, aiCalls: 0, scans: 0, bytes: 0, capped: false, limits: LIMITS };
  let specRead = null; const KEEP = { keep: true };
  try {
    const items = withAddenda(planFiles(await _D.plansOf(jobId)), job);   /* patch SPECMATS: + the published addenda's PDFs (≤ 4) */
    run.planSig = planSig(items);
    const files = [];
    for (const f of items) {
      if (run.bytes >= LIMITS.totalBytes) { run.files.push({ name: f.name, read: 'skipped', why: 'over the ' + Math.round(LIMITS.totalBytes / 1048576) + ' MB a run reads' }); run.capped = true; continue; }
      const buf = await _D.fileBytes(f.fileRef);
      if (!buf) { run.files.push({ name: f.name, read: 'skipped', why: 'file not found' }); continue; }
      if (buf.tooBig) { run.files.push({ name: f.name, read: 'skipped', why: 'over ' + Math.round(LIMITS.fileBytes / 1048576) + ' MB — upload the sheets / spec sections for the trades instead' }); run.capped = true; continue; }
      run.bytes += buf.length;
      let text = _D.pdfText(buf), via = 'text';
      /* patch ESTFIX5: garbled words (a font with no letter map) are as unreadable as a scan → the same OCR path (doc-post's existing
         reader); still nothing → the file is flagged "⚠ Unreadable plans — scan/OCR needed" on the review, never a silent 0 trades */
      const rd = require('./pdftext.js').readable(text);
      if (!s(text) || !rd.ok) {
        const why0 = !s(text) ? 'a scan (pictures of pages, no words)' : rd.why;
        if (run.scans < LIMITS.scans && buf.length < 15 * 1048576) { const t2 = await _D.scanText(buf); run.scans++; if (s(t2) && require('./pdftext.js').readable(t2).ok) { text = t2; via = 'scan'; } else text = ''; }
        else text = '';
        if (!s(text)) { run.unreadable = (run.unreadable || []).concat([{ name: s(f.name), why: why0 }]); run.files.push({ name: f.name, read: 'skipped', why: 'unreadable — ' + why0 + (run.scans >= LIMITS.scans ? ' (OCR: ' + LIMITS.scans + ' files per run)' : ' (OCR found no words)') + ' — scan/OCR needed' }); continue; }
      }
      let pages = s(text).split(/\f/).map(x => x.trim());
      if (run.pages + pages.length > LIMITS.pages) { pages = pages.slice(0, Math.max(0, LIMITS.pages - run.pages)); run.capped = true; }
      run.pages += pages.length;
      files.push(Object.assign({ name: s(f.name), category: s(f.category), pages }, f.addendum ? { addendum: f.addendum } : {}, via === 'scan' ? { ocr: true } : {}));   /* patch SCOPEACC: OCR words are cleaned + rated as a scan */
      run.files.push({ name: f.name, read: via, pages: pages.length });
    }
    const rule = P.ruleRead(files, { role }), sheetsBy = {}; rule.sheets.forEach(sh => { sheetsBy[sh.file + '#' + sh.page] = sh; });
    const ck = P.chunksOf(files, sheetsBy); run.chars = ck.chars; if (ck.capped) run.capped = true;
    const corpus = P.squash(files.map(f => f.pages.join('\n')).join('\n'));
    const ai = []; let aiWhy = '';
    if (ck.chunks.length && _D.aiReady()) {
      const list = P.masterList().join('; ');
      for (const c of ck.chunks) {
        const r = await _D.ask({ tool: P.TOOL, maxTokens: LIMITS.maxTokens, effort: 'low', timeoutMs: LIMITS.timeoutMs, content: [{ type: 'text', text: P.PROMPT.replace('{LIST}', list) + '\n\nJOB: ' + clip(job.title, 120) + '\n\n' + c }] });
        run.aiCalls++;
        if (r && r.ok && r.out && Array.isArray(r.out.trades)) r.out.trades.forEach(x => ai.push(x)); else aiWhy = s(r && r.why) || 'no answer';
      }
    } else if (ck.chunks.length) aiWhy = 'the AI reader is not set up (ANTHROPIC_API_KEY) — rules only';
    /* patch SPECMATS: the specified materials — the rules, then the AI lines whose words are in the documents */
    try { const SM = require('./specmats.js'); specRead = { at: new Date(_D.now()).toISOString(), lines: SM.merge(SM.ruleRead(files, sheetsBy), SM.fromAi(ai, files.map(f => f.pages.join('\n')).join('\n')), ps.specMats, P.latestAddendum(job)), planSig: run.planSig }; } catch (e) { specRead = null; console.error('[planscope] specmats', e && e.message); }
    if (keep) throw KEEP;
    const jobTrades = s(job.tradesSought).split(/\s*[,;]\s*/).filter(Boolean).concat(arr(job.tradeScopes).map(x => s(x && x.trade)));
    const old = {}; arr(ps.drafts).forEach(d => { if (d && d.editedBy) old[P.norm(d.trade)] = d; });   /* a draft staff edited is kept as they left it */
    ps.drafts = P.mergeDrafts(rule, ai, dry ? [] : jobTrades, set, corpus).map(d => !dry && old[P.norm(d.trade)] && old[P.norm(d.trade)].status !== 'published' ? Object.assign({}, old[P.norm(d.trade)], { selfPerform: d.selfPerform }) : d);
    ps.questions = arr(rule.questions).slice(0, 40); ps.role = role; ps.gcAsk = !role;   /* patch ESTFIX6 */
    const unr = arr(run.unreadable), UNR = require('../../../estfix-core.js').UNREADABLE, unrTxt = unr.length ? UNR + ': ' + unr.map(u => u.name).slice(0, 8).join(', ') + (unr.length > 8 ? ' …' : '') : '';
    Object.assign(ps, { status: files.length ? 'draft' : 'error', why: files.length ? [unrTxt, aiWhy].filter(Boolean).join(' · ') : (unrTxt || 'No plan / spec PDF with words on this job yet — upload the plans on the bid site (📐 Plans & specs).'), finishedAt: new Date(_D.now()).toISOString(),
      run, sheets: rule.sheets.slice(0, 400), index: rule.index, sections: rule.sections, schedules: rule.schedules, stated: arr(rule.stated).slice(0, 60), templates: arr(rule.templates), unreadable: unr.slice(0, 40) });   /* patch ESTFIX5 */
  } catch (e) { if (e !== KEEP) Object.assign(ps, { status: 'error', why: clip(e && e.message, 200) || 'failed', run, finishedAt: new Date(_D.now()).toISOString() }); }
  if (dry) return { ok: ps.status !== 'error', status: ps.status, why: ps.why, run: ps.run, drafts: ps.drafts, stated: arr(ps.stated), questions: arr(ps.questions), dry, specMats: specRead };
  /* patch SPECMATS: the latest row's staff edits / auto counters are kept (a person may have edited while the plans were read) */
  const cur = await rowOf(jobId), out = keep ? cur : Object.assign(ps, { specEdits: cur.specEdits, autoRuns: cur.autoRuns, autoAt: cur.autoAt });
  delete out.specRunning;
  if (specRead) { out.specMats = specRead; out.planSig = run.planSig; }
  out.specRun = { at: new Date(_D.now()).toISOString(), by, auto: opt.auto === true, files: run.files.length, pages: run.pages, aiCalls: run.aiCalls, lines: specRead ? specRead.lines.length : 0 };
  await saveRow(out, by);
  if (specRead) { try { await pushJob(jobId, out); } catch (e) { console.error('[planscope] specmats push', e && e.message); } }
  return { ok: out.status !== 'error', status: out.status, why: out.why, run: keep ? run : out.run, drafts: out.drafts, stated: arr(out.stated), questions: arr(out.questions), dry, specMats: arr(obj(out.specMats).lines).length };
}

/* ── staff edits / publish / picks / adopt ── */
async function saveDrafts(who, b){
  const ps = await rowOf(b.jobId), at = new Date(_D.now()).toISOString(), byId = {}; arr(ps.drafts).forEach(d => { byId[s(d.id)] = d; });
  ps.drafts = arr(b.drafts).slice(0, 40).map(x => P.cleanDraft(x, byId[s(x && x.id)], who.name || who.email, at));
  const set = await settings(); ps.drafts.forEach(d => { d.selfPerform = P.selfPerf(d.trade, set); });
  if (ps.status === 'idle') ps.status = 'draft';
  await saveRow(ps, who.email);
  return { ok: true, drafts: ps.drafts };
}
async function publishNow(who, b){
  const job = await _D.jobRow(b.jobId); if (!job) return { code: 404, error: 'No such bid job.' };
  const ps = await rowOf(b.jobId); if (!arr(ps.drafts).length) return { code: 409, error: 'Build the scopes from the plans first.' };
  const r = P.publish(job, ps, arr(b.ids).map(s), who.name || who.email, new Date(_D.now()).toISOString());
  if (r.err) return { code: 409, error: r.err };
  /* the bid-hub's own price rule on top (the same _noPrices a Claude / estimate scope always gets) */
  try { const np = require('../bid-inbox.js')._lib.portalApi()._noPrices; r.job.tradeScopes.forEach(x => { if (x.mode === 'claude') x.scope = np(x.scope); }); } catch (e) {}
  await _D.saveJob(r.job, who.email); await saveRow(r.ps, who.email);
  return { ok: true, published: r.published, tradeScopes: r.job.tradeScopes, tradesSought: r.job.tradesSought };
}

/* ════════════ patch SPECMATS: the specified materials — staff list, hide / edit, the copy on the job for the subs, the automatic read ════════════ */
function SM(){ return require('./specmats.js'); }
/* the job's copy (job.specMats) — only rewritten when it changed; the bid site's save never takes it from a page (subportal.js) */
async function pushJob(jobId, ps){
  const job = await _D.jobRow(jobId); if (!job) return { ok: false };
  const next = SM().forJob(ps.specMats, ps.specEdits, s(obj(ps.specMats).at));
  const had = obj(job.specMats), same = JSON.stringify(arr(had.trades)) === JSON.stringify(next.trades);
  if (same) return { ok: true, changed: false };
  if (!next.trades.length && !arr(had.trades).length) return { ok: true, changed: false };
  job.specMats = next; await _D.saveJob(job, 'specmats');
  return { ok: true, changed: true };
}
async function specView(jobId){
  const ps = await rowOf(jobId), sm = obj(ps.specMats);
  return { ok: true, at: s(sm.at), running: !!ps.specRunning || ps.status === 'running', run: ps.specRun || null, lines: SM().staffList(sm, ps.specEdits), auto: (await settings()).specAuto !== false };
}
/* b: { jobId, id, hidden?: bool, item?, spec?, ref?, subs?, trade?, reset?: true } — hide / show / edit one line; reset = back to the read */
async function specSave(who, b){
  const ps = await rowOf(b.jobId), id = s(b.id), line = arr(obj(ps.specMats).lines).find(l => l && l.id === id);
  if (!line) return { code: 404, error: 'That line is not on the list any more — read the plans again.' };
  const at = new Date(_D.now()).toISOString(), E = Object.assign({}, obj(ps.specEdits)), name = who.name || who.email;
  if (b.reset === true) delete E[id];
  else { const prev = obj(E[id]), e = SM().cleanEdit(b, name, at); const nx = Object.assign({}, prev, e); if (b.hidden === false) delete nx.hidden; E[id] = nx;
    E[id].log = arr(prev.log).concat([{ at, by: name, what: b.hidden === true ? 'hidden' : b.hidden === false ? 'shown' : 'edited' }]).slice(-20); }
  ps.specEdits = E; await saveRow(ps, who.email);
  let pushed = null; try { pushed = await pushJob(b.jobId, ps); } catch (e) { pushed = { ok: false, why: s(e && e.message) }; }
  return { ok: true, lines: SM().staffList(ps.specMats, ps.specEdits), pushed };
}
/* the automatic read (bid-alerts.js, the existing 10-minute run — no new schedule): a live bid job whose plan set / addenda changed since the
   last read gets ONE read in the background. Cost: ≤ 5 jobs looked at and ≤ 2 reads started per run, the job left alone for 5 minutes first
   (uploads settle), 30 minutes between reads of one job, ≤ 8 automatic reads per job (then the 📐 button), bidding jobs only. ⚙ specAuto:false stops it. */
const SPEC_KEY = 'gc_specmats_seen';
async function specAuto(src){
  src = src || {}; const t = _D.now(), at = new Date(t).toISOString(), out = { looked: 0, started: 0, list: [] };
  const set = await settings(); if (set.specAuto === false) return { off: true };
  let jobs = arr(src.jobs); if (!jobs.length) { try { jobs = (await _D.listRows([_D.eq('collection', 'jobs')])).map(r => r && r.data).filter(Boolean); } catch (e) { jobs = []; } }
  let seen = {}; try { let v = obj(await _D.kvRead([SPEC_KEY]))[SPEC_KEY]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = {}; } } seen = obj(obj(v).seen); } catch (e) { seen = {}; }
  const due = j => { const d = P.subDueAt(j); return !d || d > t - 864e5; };
  const cand = jobs.filter(j => liveJob(j) && due(j) && (arr(j.plans).length || arr(j.addenda).some(a => a && a.publishedAt && arr(a.files).length)) && s(seen[s(j.id)]) !== s(j.updatedAt) && (!j.updatedAt || t - Date.parse(j.updatedAt) > 5 * 60e3));
  const mark = {};
  for (const j of cand.slice(0, 5)) {
    out.looked++;
    const ps = await rowOf(j.id);
    if ((ps.status === 'running' && t - Date.parse(ps.startedAt || 0) < 15 * 60e3) || (ps.specRunning && t - Date.parse(ps.specRunning) < 15 * 60e3)) continue;
    let items = []; try { items = withAddenda(planFiles(await _D.plansOf(j.id)), j); } catch (e) { items = []; }
    /* a job whose plans were read BEFORE this feature (no plan-set mark yet): its current set becomes the mark without a read — it refreshes
       when its plans / addenda change (or 📐 Build). Only a bidding job never read at all is read now. */
    if (items.length && !s(ps.planSig) && (s(ps.finishedAt) || arr(ps.drafts).length)) { ps.planSig = planSig(items); ps.planSigBaseline = at; await saveRow(ps, 'specmats'); mark[s(j.id)] = s(j.updatedAt); out.list.push({ job: s(j.id), read: false, why: 'read before — refreshes on the next plan / addendum change' }); continue; }
    if (!items.length || planSig(items) === s(ps.planSig)) { mark[s(j.id)] = s(j.updatedAt); out.list.push({ job: s(j.id), read: false, why: items.length ? 'already read' : 'no plan PDF' }); continue; }
    if ((+ps.autoRuns || 0) >= 8) { mark[s(j.id)] = s(j.updatedAt); out.list.push({ job: s(j.id), read: false, why: 'automatic reads used up — 📐 to read again' }); continue; }
    if (ps.autoAt && t - Date.parse(ps.autoAt) < 30 * 60e3) continue;
    if (out.started >= 2) break;
    let bg = false; try { bg = await _D.handOff({ type: 'planscope.build', jobId: s(j.id), by: 'Plans read (automatic)', auto: true }); } catch (e) { bg = false; }
    if (!bg) { out.list.push({ job: s(j.id), read: false, why: 'no background reader' }); break; }
    ps.autoAt = at; ps.autoRuns = (+ps.autoRuns || 0) + 1; await saveRow(ps, 'specmats');
    mark[s(j.id)] = s(j.updatedAt); out.started++; out.list.push({ job: s(j.id), read: true });
  }
  if (Object.keys(mark).length) { try { await _D.kvCas(SPEC_KEY, v => { const st = obj(v); st.seen = Object.assign({}, obj(st.seen), mark); const ids = Object.keys(st.seen); if (ids.length > 600) ids.slice(0, ids.length - 600).forEach(k => delete st.seen[k]); return st; }); } catch (e) {} }
  return out;
}

/* ════════════ B / D. the view: coverage, auto draft, GC ════════════ */
async function context(jobId, opt){
  opt = opt || {};
  const job = opt.job || await _D.jobRow(jobId); if (!job) return null;
  const [ps, set, bids, aud, act, tk] = await Promise.all([rowOf(jobId), settings(), _D.subBids(jobId).catch(() => []), _D.audience(job).catch(() => []), _D.activity(jobId), _D.takeoff(jobId).catch(() => null)]);
  const trades = arr(ps.drafts).length ? ps.drafts : arr(job.tradeScopes).map(x => ({ trade: s(x.trade), checklist: [], counts: [], inclusions: [] })).concat(s(job.tradesSought).split(/\s*[,;]\s*/).filter(t => t && !arr(job.tradeScopes).some(x => P.tmatch(x.trade, t))).map(t => ({ trade: t, checklist: [], counts: [], inclusions: [] })));
  const cov = P.coverage(trades, { settings: set, audience: aud, activity: act, bids });
  const ad = P.autoDraft(trades, bids, set, ps.autoDraft, _D.now(), tk);
  let pp = {}; if (opt.people !== false) { try { pp = await _D.kvRead(['users', 'laborRates', 'leads']); } catch (e) { pp = {}; } }
  const leadsL = Array.isArray(pp.leads) ? pp.leads : arr(obj(pp.leads).v);
  const lead = opt.lead || (s(job.crmLeadId) ? leadsL.find(l => l && s(l.id) === s(job.crmLeadId)) || null : null);
  const role = P.roleOf(job, lead), ins = P.isInsurance(job, lead);
  const gc = ins ? { on: false, why: 'insurance job — estimated in Xactimate', total: 0 } : P.generalConditions(job, ps.gc, set, { users: arr(pp.users), laborRates: arr(pp.laborRates) }, ad.cost, role);
  if (ins) Object.assign(ad, { skip: 'xactimate', rows: [], cost: 0, link: site() + '/#insurance' + (lead && s(lead.claimId) ? '&claim=' + encodeURIComponent(s(lead.claimId)) : '') });
  /* the money shape: a SUB bid has no overhead, no profit / fee, no general conditions (by trade or by line item); prime / unknown keeps them */
  ad.tax = P.stateTax(job, lead);   /* MS contractor's tax by the job site's state (built in, shown as included); the license of that state */
  ad.role = role; ad.roleUnknown = !role; ad.markup = role !== 'sub' && !ins; ad.view = role === 'sub' ? (s(obj(ps.autoDraft).view) === 'lines' ? 'lines' : 'trade') : 'trade';
  return { job, ps, set, bids, trades, cov, ad, gc, tk, lead, role, ins };
}
/* what the screens get. money = may this person see sub prices (estimating roles) */
async function view(jobId, who){
  const c = await context(jobId); if (!c) return { code: 404, error: 'No such bid job.' };
  const money = !!(who && (who.admin || who.estimator || who.office || who.exec));
  const F = P.flags(c.trades, c.bids, c.set, c.job);
  const dueAt = P.ourDueAt(c.job), link = reviewLink(c.job);
  const rows = c.cov.map(r => money ? r : Object.assign({}, r, { low: null, high: null, checks: r.checks.map(x => Object.assign({}, x, { amount: null })) }));
  const bidsOut = money ? c.bids.map(b => ({ key: P.keyOf(b), trade: s(b.trade), company: s(b.company || b.sub), amount: b.amount, at: s(b.at), awarded: !!b.awarded, selected: !!b.selected, read: b.read ? { inclusions: arr(b.read.inclusions).slice(0, 20), exclusions: arr(b.read.exclusions).slice(0, 20) } : null })) : [];
  const canOffer = require('./psoffer.js').canOffer(who);   /* patch PSOFFER: 💲 Offer a price to a sub — an Owner / admin or an estimator */
  return { ok: true, money, canOffer, job: { id: s(c.job.id), title: s(c.job.title), due: s(c.job.bidDueDate), dueTime: s(c.job.bidDueTime), ourDue: s(c.job.ourDue), ourDueTime: s(c.job.ourDueTime), projectType: s(c.job.projectType), grayCoRole: s(c.job.grayCoRole) || 'gc', duration: s(c.job.duration), addenda: arr(c.job.addenda).filter(a => a && a.publishedAt).map(a => ({ num: a.num, at: a.publishedAt })) },
    ps: c.ps, settings: c.set, coverage: rows, flags: money ? F : { none: F.none, one: F.one.map(x => ({ trade: x.trade })), low: [], high: [], gap: [], addendum: [], yellow: F.yellow },
    autoDraft: money ? c.ad : null, gc: money ? c.gc : null, bids: bidsOut, takeoff: c.tk ? { at: s(c.tk.at), trades: Object.keys(obj(c.tk.trades)).map(k => ({ trade: k, approved: !!obj(c.tk.trades[k]).approved, total: money ? obj(c.tk.trades[k]).total : null })) } : null,
    role: c.role, insurance: c.ins, tax: c.ad.tax || null, crmLeadId: s(c.job.crmLeadId), model3d: money ? m3dOut(await _D.model3d(jobId, c.tk).catch(() => null)) : null, target: targetOut(c.tk, c.ps.autoDraft, money),
    review: { dueAt: dueAt ? new Date(dueAt).toISOString() : '', reviewDay: dueAt ? P.dayOf(dueAt - 3 * 864e5) : '', link },
    preview: { subdue: P.alertContent('subdue', c.job, F, c.ad, link), ourdue2d: P.alertContent('ourdue2d', c.job, F, c.ad, link) } };
}
async function pick(who, b){
  const ps = await rowOf(b.jobId), ad = Object.assign({ picks: {}, ours: {} }, obj(ps.autoDraft)), k = P.norm(b.trade);
  if (!k && !b.view) return { code: 400, error: 'Which trade?' };
  ad.picks = Object.assign({}, obj(ad.picks)); ad.ours = Object.assign({}, obj(ad.ours));
  if (b.choice != null) { const ch = s(b.choice); if (ch === '' || ch === 'auto') delete ad.picks[k]; else if (ch === 'ours' || /^sub:[\w:~.-]{3,200}$/.test(ch)) ad.picks[k] = ch; else return { code: 400, error: 'Pick ours or a sub bid.' }; }
  if (b.view === 'lines' || b.view === 'trade') ad.view = b.view;
  if (b.ours !== undefined) { if (b.ours === null || b.ours === '') delete ad.ours[k]; else if (+b.ours > 0) ad.ours[k] = Math.round(+b.ours * 100) / 100; }
  ad.pickLog = arr(ad.pickLog).concat([{ at: new Date(_D.now()).toISOString(), by: who.name || who.email, trade: s(b.trade), choice: s(b.choice), ours: b.ours }]).slice(-100);
  ps.autoDraft = ad; await saveRow(ps, who.email);
  return { ok: true };
}
async function gcSave(who, b){
  const ps = await rowOf(b.jobId), g = Object.assign({}, obj(ps.gc)), x = obj(b.gc);
  ['superMonthly', 'months'].forEach(k => { if (k in x) { if (x[k] === '' || x[k] == null) delete g[k]; else if (+x[k] > 0) g[k] = Math.round(+x[k] * 100) / 100; } });
  if ('superEmail' in x) g.superEmail = low(x.superEmail).slice(0, 120);
  if ('on' in x) { if (x.on === null) delete g.on; else g.on = !!x.on; }
  if (x.items && typeof x.items === 'object') { g.items = Object.assign({}, obj(g.items)); Object.keys(x.items).slice(0, 40).forEach(n => { const v = obj(x.items[n]), k = P.norm(n); g.items[k] = { price: +v.price > 0 ? Math.round(+v.price * 100) / 100 : null, off: v.off === true }; }); }
  ps.gc = g; await saveRow(ps, who.email); return { ok: true, gc: g };
}
async function adopt(who, b){
  const ps = await rowOf(b.jobId), ad = Object.assign({}, obj(ps.autoDraft));
  if (s(ad.adoptedEstId) && !b.again) return { code: 409, error: 'Already adopted into estimate ' + (s(ad.adoptedName) || s(ad.adoptedEstId)) + '.', estId: s(ad.adoptedEstId) };
  if (!/^[A-Za-z0-9_.-]{3,80}$/.test(s(b.estId))) return { code: 400, error: 'No estimate id.' };
  Object.assign(ad, { adoptedEstId: s(b.estId), adoptedName: clip(b.estName, 120), adoptedAt: new Date(_D.now()).toISOString(), adoptedBy: who.name || who.email, status: 'adopted' });
  /* the 3D tentative target (phase 2) is superseded by the real estimate: noted here and, when the record has one, on the record itself */
  let tk = null; try { tk = await _D.takeoff(b.jobId); } catch (e) { tk = null; }
  if (tk && tk.targetEstimate && typeof tk.targetEstimate === 'object') {
    ad.targetSuperseded = { at: ad.adoptedAt, by: ad.adoptedBy, estId: ad.adoptedEstId, total: +tk.targetEstimate.total || null };
    try { await _D.kvCas('gc_autotakeoff_' + s(b.jobId), cur => { if (!cur || !cur.targetEstimate || typeof cur.targetEstimate !== 'object') return undefined;
      return Object.assign({}, cur, { targetEstimate: Object.assign({}, cur.targetEstimate, { superseded: true, supersededAt: ad.adoptedAt, supersededBy: ad.adoptedBy, supersededEst: ad.adoptedName || ad.adoptedEstId }) }); }); } catch (e) {}
  }
  ps.autoDraft = ad; await saveRow(ps, who.email); return { ok: true, targetSuperseded: !!ad.targetSuperseded };
}
/* the lead / job rows: the tentative targets of several bid jobs at once (estimating roles see the number) */
async function targets(ids, who){
  const money = !!(who && (who.admin || who.estimator || who.office || who.exec)), out = {};
  await Promise.all(arr(ids).map(s).filter(x => /^[\w.:-]{1,80}$/.test(x)).slice(0, 60).map(async id => {
    let tk = null; try { tk = await _D.takeoff(id); } catch (e) { tk = null; } if (!tk) return;
    const ps = await rowOf(id), t = targetOut(tk, ps.autoDraft, money); if (t) out[id] = t; }));
  return { ok: true, targets: out };
}

/* ════════════ C. the sweep (bid-alerts.js, every 10 minutes): alerts, "Ready for review", the review-day schedule row ════════════ */
function reviewLink(job){ return site() + '/#bidreview=' + encodeURIComponent(s(job && job.id)); }
function liveJob(j){ return !!(j && s(j.id) && !(j.draft === true || low(j.status) === 'draft') && !/^(archived|deleted|closed|awarded|won|lost|cancell?ed)$/i.test(s(j.status)) && !s(j.archivedAt)); }
const SCHED_BY = 'Bid review', SCHED_SRC = 'planscope-review';
/* patch PHONEFIELD (owner 12/12): "jobs that are due on Mondays review them on Fridays" — the 📋 Review bid row goes on the previous
   WORK day (Mon–Fri, skipping the company's bank holidays, the same rules as payday: _lib/paydate.js), never a Saturday / Sunday. */
const PD = require('./paydate.js');
function reviewDay(dueDay){ const d = s(dueDay).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? PD.prevBizDay(d) : d; }
/* one-time, idempotent: a FUTURE review row still on a weekend / holiday (made by the old rule) moves to the work day before its due
   day (from the row's title "— due YYYY-MM-DD"), else to the work day before it. Past rows, archived rows and other sources: never touched. */
function redateRows(list, today, at){
  let ch = 0;
  list.forEach((x, i) => {
    if (!x || s(x.source) !== SCHED_SRC || x.archived === true || x.deleted === true) return;
    const d = s(x.date).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < today || PD.isBizDay(d)) return;
    const m = /— due (\d{4}-\d{2}-\d{2})/.exec(s(x.title)); let nd = m ? reviewDay(m[1]) : PD.adjust(d);
    if (nd < today) nd = today;   /* never into the past */
    if (nd === d) return;
    const nx = Object.assign({}, x, { date: nd, updatedAt: at, savedAt: at, redatedFrom: d, redatedWhy: 'review on the work day before the due day (not a weekend / holiday)' });
    nx.sig = JSON.stringify([nx.date, nx.title, nx.assigneeEmail, nx.link]);
    list[i] = nx; ch++;
  });
  return ch;
}
function schedId(jobId, email){ return 'SCH_bidreview_' + crypto.createHash('sha256').update(s(jobId) + '|' + low(email)).digest('hex').slice(0, 16); }
async function sweep(src, opts){
  src = src || {}; opts = opts || {};
  const t = _D.now(), at = new Date(t).toISOString(), out = { jobs: 0, alerts: 0, told: 0, texted: 0, ready: 0, sched: 0, list: [] };
  let jobs = arr(src.jobs); if (!jobs.length) { try { jobs = (await _D.listRows([_D.eq('collection', 'jobs')])).map(r => r && r.data).filter(Boolean); } catch (e) { jobs = []; } }
  jobs = jobs.filter(liveJob);
  const leads = {}; arr(src.leads).forEach(l => { if (l && s(l.id)) leads[s(l.id)] = l; });
  let pp = {}; try { pp = await _D.people(); } catch (e) { pp = {}; }
  const ix = opts.ix || await _D.index();
  const plan = [], want = [];
  for (const job of jobs) {
    const subAt = P.subDueAt(job), ourAt = P.ourDueAt(job, leads[s(job.crmLeadId)]);
    const subDue = subAt && t >= subAt && t - subAt < 3 * 864e5, our2 = ourAt && t >= ourAt - 2 * 864e5 && t < ourAt, our3 = ourAt && P.dayOf(t) >= P.dayOf(ourAt - 3 * 864e5) && t < ourAt;   /* the review day (3 days before, Central) from its first run */
    if (!subDue && !our2 && !our3 && !(ourAt && t < ourAt)) continue;
    out.jobs++;
    const est = await estimatorOf(job, ix, pp);
    if (ourAt && t < ourAt && est.email) want.push({ job, email: est.email, why: est.why, day: reviewDay(P.dayOf(ourAt)), due: P.dayOf(ourAt), dueAt: ourAt });   /* patch PHONEFIELD: the work day before the due day */
    if (!subDue && !our2 && !our3) continue;
    const c = await context(job.id, { job, people: false, lead: leads[s(job.crmLeadId)] || null }); if (!c) continue;
    if (our3) plan.push({ kind: 'ready', job, c, key: s(job.id) + '|ready|' + ourAt, dueAt: ourAt });
    [['subdue', subDue, subAt], ['ourdue2d', our2, ourAt]].forEach(x => { if (x[1] && est.email) plan.push({ kind: x[0], job, c, key: s(job.id) + '|' + x[0] + '|' + x[2], to: est.email, why: est.why }); });
  }
  /* claim them (a second run / computer never repeats one) */
  let mine = [];
  if (plan.length) await _D.kvCas(P.ALERT_KEY, v => { const st = obj(v); st.done = obj(st.done); mine = plan.filter(p => !st.done[p.key]); mine.forEach(p => { st.done[p.key] = at; });
    const cut = new Date(t - 90 * 864e5).toISOString(); Object.keys(st.done).forEach(k => { if (s(st.done[k]) < cut) delete st.done[k]; }); return mine.length ? st : undefined; });
  for (const p of mine) {
    if (p.kind === 'ready' && p.c.ins) { out.list.push({ job: p.job.id, ready: false, why: 'insurance — Xactimate' }); continue; }
    if (p.kind === 'ready') {   /* refresh the auto draft from the current bids + our prices, mark it Ready for review (it keeps updating after) */
      const ps = await rowOf(p.job.id); const ad = P.autoDraft(p.c.trades, p.c.bids, p.c.set, ps.autoDraft, t, p.c.tk);
      ps.autoDraft = Object.assign({}, obj(ps.autoDraft), { rows: ad.rows, cost: ad.cost, missing: ad.missing, takeoff: ad.takeoff, at, status: s(obj(ps.autoDraft).adoptedEstId) ? 'adopted' : 'ready', readyAt: at, readyFor: new Date(p.dueAt).toISOString() });
      await saveRow(ps, 'planscope'); out.ready++; out.list.push({ job: p.job.id, ready: true }); continue;
    }
    const F = P.flags(p.c.trades, p.c.bids, p.c.set, p.job), link = reviewLink(p.job), A = P.alertContent(p.kind, p.job, F, p.c.ad, link);
    const e = p.to, pe = ix.byEmail[e] || { name: e }, uid = s(ix.uid && ix.uid[e]), rec = { job: p.job.id, kind: p.kind, to: e, why: p.why };
    const msg = { id: 'M_PLANSCOPE_' + crypto.createHash('sha256').update(p.key + '|' + e).digest('hex').slice(0, 14), pid: s(p.job.crmLeadId) || ('bidjob:' + s(p.job.id)), bidJobId: s(p.job.id), authorId: 'planscope', authorName: 'Bid coverage',
      text: A.notice, tags: [uid || e], mentions: [{ id: uid, e, n: pe.name }], notify: [{ id: uid, e, n: pe.name, why: 'mention' }], at, source: 'planscope', link, kind: p.kind };
    try { rec.notice = !!(await _D.post(msg)); } catch (er) { rec.notice = false; }
    if (rec.notice) out.told++;
    let r = null; try { r = await _D.text(e, A.text, link); } catch (er) { r = { sent: 0, why: s(er && er.message) }; }
    rec.text = r && r.sent ? (r.held ? 'held for 7 AM' : 'sent') : (r && r.why) || 'not sent'; if (r && r.sent) out.texted++;
    rec.lines = A.lines; out.alerts++; out.list.push(rec);
  }
  /* 📋 Review bid: <job> — due <date> on the estimator's (else Owner 1's) 📅 schedule — one row per job + person (stable id), updated in place */
  let redate = false;   /* patch PHONEFIELD: the one-time weekend re-date pass runs (even with nothing due) until it has been done once */
  try { let v = obj(await _D.kvRead([P.ALERT_KEY]))[P.ALERT_KEY]; if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { v = {}; } } redate = !s(obj(v).redateWeekendV1); } catch (e) { redate = false; }
  if ((want.length || redate) && opts.schedule !== false) {
    try {
      const r = await _D.schedUpd(list => {
        list = arr(list).slice(); let ch = 0; const ids = {}; list.forEach((x, i) => { if (x && s(x.id)) ids[s(x.id)] = i; });
        want.forEach(w => {
          const id = schedId(w.job.id, w.email), name = s(ix.byEmail[w.email] && ix.byEmail[w.email].name) || w.email;
          const row = { id, pid: '', date: w.day, time: '08:00', endTime: '09:00', type: 'reminder', kind: 'deadline', todo: true, deadline: w.due, crew: false, system: true, title:   /* patch NOJOBFIX: a deadline / to-do on the bid, not a crew meeting */
            clip('📋 Review bid: ' + (s(w.job.title) || 'bid job') + ' — due ' + w.due, 160),
            notes: 'The auto estimate draft is ready for review (sub bids + our prices + markup). Open: ' + reviewLink(w.job) + ' — on your schedule as ' + w.why + '.', link: reviewLink(w.job), bidJobId: s(w.job.id),
            assignee: name, assigneeEmail: w.email, schedFor: name, notify: false, portal: false, internal: true, staffOnly: true, customerVisible: false, scope: 'company', source: SCHED_SRC, by: SCHED_BY };
          row.sig = JSON.stringify([row.date, row.title, row.assigneeEmail, row.link]);
          const i = id in ids ? ids[id] : -1, prev = i > -1 ? list[i] : null;
          if (prev && (prev.deleted === true || prev.archived === true) && s(prev.sig) === row.sig) return;   /* a person took it off */
          if (prev && (prev.deleted === true || prev.archived === true) && s(prev.title) === row.title && low(prev.assigneeEmail) === low(row.assigneeEmail)) return;   /* patch PHONEFIELD: same due, only the review-day rule moved it — still off */
          if (prev && s(prev.sig) === row.sig && s(prev.kind) === 'deadline') return;   /* patch NOJOBFIX: an old "meeting" row becomes the deadline once */
          const nx = Object.assign({}, prev || { createdAt: at, createdBy: SCHED_BY }, row, { updatedAt: at, savedAt: at });
          if (i > -1) list[i] = nx; else { ids[id] = list.length; list.push(nx); }
          ch++;
        });
        /* the estimator changed → the old person's row is archived (never purged) */
        list.forEach((x, i) => { if (!x || s(x.source) !== SCHED_SRC || x.archived === true) return; const live = want.find(w => s(w.job.id) === s(x.bidJobId)); if (live && schedId(live.job.id, live.email) !== s(x.id)) { list[i] = Object.assign({}, x, { archived: true, deleted: true, archivedAt: at, archivedBy: SCHED_BY, archivedWhy: 'the job\'s estimator changed' }); ch++; } });
        ch += redateRows(list, P.dayOf(t), at);   /* patch PHONEFIELD */
        out.sched = ch;
        return ch ? { list, check: l => want.every(w => arr(l).some(y => y && s(y.id) === schedId(w.job.id, w.email))), result: ch } : null;
      });
      if (r && r.ok === false) out.schedError = s(r.why || r.error) || 'not written';
      else if (redate) { try { await _D.kvCas(P.ALERT_KEY, v => { const st = obj(v); st.redateWeekendV1 = at; return st; }); out.redated = true; } catch (e) {} }
    } catch (e) { out.schedError = s(e && e.message); }
  }
  return out;
}

module.exports = { pushJob, specView, specSave, specAuto, addendaFiles, planSig, SPEC_KEY, _D, m3dOut, targetOut, targets, settings, saveSettings, rowOf, saveRow, build, saveDrafts, publishNow, context, view, pick, gcSave, adopt, sweep, estimatorOf, planFiles, reviewLink, schedId, SCHED_SRC, reviewDay, redateRows };
