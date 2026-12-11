/* netlify/functions/_lib/cofiles.js — patch COFILES (owner 12/11, on the 📄 Post job files sheet: "be able to add company files here too,
   this is a resume, some are contracts some are other documents" — after the reader filed Gabriela_Tostado_Resume.pdf to a job as a Permit).
   ONE classifier for GrayCo's own (not-a-job) papers, used by the server (doc-post.js read) and, the same source inlined by
   tools/patch_COFILES.py, by the page (window._gcCoFilesGuess). Pure: no requires, no network.
     guess(fileName, text) → null | { cat, label, sure, why }
       cat: resume | contract | insurance | tax | license | policy  ('other' is only ever picked by a person)
       sure: true → filed by itself (↩ Undo); false → one "not sure" question. A résumé / application is ALWAYS sure — never a job.
     CATS: [{ key, label, folder, kind, access }] — where each lands in 📁 Company documents (gc-portal docs-add):
       access 'hiring' = Admin / Owner + the Office Manager only (never staff, never any portal); 'office' = admins + the office.
     route(match, co) → the doc-post match turned into a company answer (certain, or the one question)
     hireOk({ admin, email, role, profile }) → may this sign-in see résumés / hiring papers */
(function(root){
'use strict';
function s(v){ return v == null ? '' : String(v).trim(); }
var CATS = [
  { key: 'resume', label: 'Résumé / hiring', folder: 'hr', kind: 'hr', access: 'hiring' },
  { key: 'contract', label: 'Company contract', folder: 'legal', kind: 'legal', access: 'office' },
  { key: 'insurance', label: 'Insurance / COI', folder: 'insurance', kind: 'other', access: 'office' },   /* never kind 'coi': that one e-mails GCs */
  { key: 'tax', label: 'Tax / W-9', folder: 'tax', kind: 'other', access: 'office' },
  { key: 'license', label: 'License / certification', folder: 'licenses', kind: 'license', access: 'all' },
  { key: 'policy', label: 'Policy / handbook', folder: 'safety', kind: 'safety', access: 'all' },
  { key: 'other', label: 'Other', folder: 'company', kind: 'other', access: 'office' }];
function cat(k){ for (var i = 0; i < CATS.length; i++) if (CATS[i].key === k) return CATS[i]; return null; }
function norm(t){ return ' ' + String(t == null ? '' : t).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\.[a-z0-9]{1,5}$/i, '').toLowerCase()
  .replace(/[éè]/g, 'e').replace(/[^a-z0-9]+/g, ' ').trim() + ' '; }
var GC = /\bgray ?co\b/;
var SUBISH = /\bsubs?\b|\bsub ?contract\w*|\bholder\b|\bfor gray ?co\b|\bto gray ?co\b/;
var JOBISH = /\bchange order\b|\bwork order\b|\blien\b|\bproposal\b|\bestimate\b|\bbid\b|\bpermit\b|\binvoice\b|\bpay app\w*|\bscope of work\b|\bsubmittal\b|\bpunch ?list\b|\bschedule of values\b|\bplan ?sets?\b|\bfloor ?plans?\b|\bdrawings?\b/;
var R_RESUME = /\bresumes?\b|\bcurriculum vitae\b|\bcv\b|\bcover letter\b|\b(?:job|employment) application\b|\bapplication for employment\b|\bemployment app\b|\bapplicant\b|\boffer letter\b|\bemployment (?:agreement|contract|offer)\b|\bi ?9\b(?=.*\b(?:form|employment|eligibility)\b)|\bw ?4\b(?=.*\bform\b)/;
var R_CONTRACT_SURE = /\b(?:vendor|supplier|service provider|software|saas|subscription|equipment|vehicle|truck|fleet|office|building|warehouse|yard|shop) (?:lease|rental|agreement|contract)\b|\blease agreement\b|\bnon ?disclosure\b|\bnda\b|\bconfidentiality agreement\b|\bmaster (?:service|services|subcontract) agreement\b|\bmsa\b|\bpartnership agreement\b|\boperating agreement\b|\bconsulting agreement\b|\bloan agreement\b|\bfinancing agreement\b|\bline of credit\b|\bcompany contract\b|\bteaming agreement\b|\bmarketing agreement\b|\badvertising agreement\b/;
var R_CONTRACT_MAYBE = /\b(?:service|services|maintenance|purchase|rental|lease) (?:agreement|contract)\b|\blease\b/;
var R_INS = /\bcoi\b|\binsurance\b|\bpolicy declarations?\b|\bdec page\b|\bdeclarations page\b|\bumbrella\b|\bworkers comp\w*|\bgeneral liability\b|\bsurety\b|\bbond(?:ing)? (?:letter|capacity)\b|\bbuilders risk\b/;
var R_TAX = /\bw ?9\b|\btaxpayer\b|\bein (?:letter|confirmation)\b|\bcp ?575\b|\b1099s?\b|\b94[01]\b|\btax return\b|\bsales tax (?:certificate|exemption|permit)\b|\bresale certificate\b/;
var R_LIC = /\blicen[cs]es?\b|\blicensed\b|\bcertificat(?:e|ion)s?\b|\bcertified\b|\baccredit\w*|\bosha ?(?:10|30)\b|\brrp\b/;
var R_LIC_NOT = /\bdriver\w*|\boccupancy\b|\bcompletion\b|\bsubstantial\b|\bpayment\b|\bpayroll\b|\binsurance\b|\binsured\b|\blien\b|\binspection\b|\bwarrant\w*|\bclearance\b/;
var R_POLICY = /\bhandbook\b|\bpolicies\b|\bpolicy manual\b|\bcompany policy\b|\bcode of conduct\b|\bsafety (?:program|manual|policy)\b|\bemployee manual\b|\bstandard operating\b|\bsops?\b|\bhazard communication\b|\bdrug (?:free|testing) (?:policy|program)\b|\bpto policy\b|\bvehicle policy\b/;
/* a résumé's own words: these headings together (an invoice / permit / contract does not carry them) */
var TX_RESUME = [/\b(?:work|professional|relevant|employment) (?:experience|history)\b/, /\beducation\b/, /\bskills\b/, /\breferences(?: available)?\b/,
  /\bobjective\b|\bprofessional summary\b|\bsummary of qualifications\b|\bcareer summary\b/, /\bcurriculum vitae\b|\bresume\b/, /\bcertifications?\b/, /\b(?:19|20)\d\d ?(?:to|present|current)\b/];
var TX_APP = /\bapplication for employment\b|\bemployment application\b|\bposition (?:applied|desired) for\b|\bdate available to start\b|\bpre ?employment\b/;
var TX_JOBPAPER = /\bpermit (?:no|number)\b|\binvoice (?:no|number)\b|\bamount due\b|\blien waiver\b|\bchange order\b|\bapplication (?:and certificate )?for payment\b|\bcontract sum\b|\bscope of work\b/;
/* patch DOCNAMES (owner 12/11): a file named by the standard (docname-core.js) is read exactly first — "Company - Résumé - <name> - <date>"
   → that company category, sure; "<PO> <job> - <type> - …" → a job paper, never a company file */
function dnc(){ try { return typeof module !== 'undefined' && module.exports ? require('../../../docname-core.js') : root.GCDocName || null; } catch (e) { return null; } }
function guess(fileName, text){
  var dn = dnc(), sd = null; try { sd = dn ? dn.parse(fileName) : null; } catch (e) { sd = null; }
  if (sd && !sd.company) return null;
  if (sd && sd.company) { var sc = cat(sd.coCat) || cat('other'); return { cat: sc.key, label: sc.label, sure: true, why: 'the standard file name (Company - ' + sd.type + ')' }; }
  var n = norm(fileName), gc = GC.test(n);
  var R = [
    ['resume', R_RESUME.test(n), true, 'a résumé / hiring paper (file name)'],
    ['policy', R_POLICY.test(n) && !JOBISH.test(n), true, 'a company policy / handbook (file name)'],
    ['contract', R_CONTRACT_SURE.test(n) && !JOBISH.test(n) && !/\bsub ?contract(?:or)? agreement\b/.test(n), true, 'a company-wide contract / agreement (file name)'],
    ['tax', R_TAX.test(n) && gc && !SUBISH.test(n), true, 'GrayCo’s own tax paper (file name)'],
    ['insurance', R_INS.test(n) && gc && !SUBISH.test(n), true, 'GrayCo’s own insurance (file name)'],
    ['license', R_LIC.test(n) && !R_LIC_NOT.test(n) && (gc || /\b(?:contractor|business|company) licen[cs]e\b/.test(n)), true, 'a GrayCo license / certification (file name)'],
    ['contract', R_CONTRACT_MAYBE.test(n) && !JOBISH.test(n) && !SUBISH.test(n), false, 'reads like a company contract (file name)'],
    ['insurance', R_INS.test(n) && !SUBISH.test(n) && !/\bclaim\b|\bloss\b|\badjuster\b/.test(n), false, 'reads like an insurance paper (file name)'],
    ['license', R_LIC.test(n) && !R_LIC_NOT.test(n), false, 'reads like a license / certification (file name)']];
  for (var i = 0; i < R.length; i++) if (R[i][1]) { var c = cat(R[i][0]); return { cat: c.key, label: c.label, sure: R[i][2], why: R[i][3] }; }
  var t = text ? norm(String(text).slice(0, 20000)) : '';
  if (!t) return null;
  var hits = 0; for (var j = 0; j < TX_RESUME.length; j++) if (TX_RESUME[j].test(t)) hits++;
  var jobPaper = TX_JOBPAPER.test(t);
  if (TX_APP.test(t) && !jobPaper) return { cat: 'resume', label: cat('resume').label, sure: true, why: 'a job application (its words)' };
  if (hits >= 3 && !jobPaper) return { cat: 'resume', label: cat('resume').label, sure: true, why: 'a résumé (experience, education, skills…)' };
  if (hits >= 3) return { cat: 'resume', label: cat('resume').label, sure: false, why: 'reads like a résumé (its words)' };   /* never guessed into a job: the person answers */
  if (/\bemployee handbook\b|\bcompany policies\b|\bcode of conduct\b/.test(t) && !jobPaper) return { cat: 'policy', label: cat('policy').label, sure: false, why: 'reads like a company policy (its words)' };
  return null;
}
/* the doc-post match → the company answer. A sure one: certain, no job, nothing posted to any portal. Not sure: the ONE question
   (kind 'kind' so the existing sheet asks it; an answer co_<cat> comes back as b.kind and is read as sure). */
function route(M, co){
  if (!M || !co) return M;
  var c = cat(co.cat) || cat('other');
  M.company = { cat: c.key, label: c.label, sure: !!co.sure, why: s(co.why), access: c.access };
  if (co.sure) {
    M.job = { pid: '', certain: false, why: 'a company paper — not a job', candidates: [] };
    M.sub = { id: '', name: '', certain: false, why: '', candidates: [] };
    M.kind = 'company'; M.label = 'Company file · ' + c.label; M.audience = 'office'; M.noJob = true;
    M.dest = { job: false, sub: false, subs: false, customer: false }; M.needsSign = false; M.certain = true; M.question = null;
    return M;
  }
  var no = M.kind && M.kind !== 'company' ? M.kind : 'other';
  M.certain = false;
  M.question = { ask: 'This looks like a company paper (' + c.label + ') — not for a job. File it in 🏢 Company files?', kind: 'kind', company: true,
    choices: [{ id: 'co_' + c.key, label: '🏢 Company files · ' + c.label }, { id: c.key === 'other' ? 'co_contract' : 'co_other', label: '🏢 Company files · ' + (c.key === 'other' ? 'Company contract' : 'Other') }, { id: no, label: 'No — it is for a job' }] };
  return M;
}
/* résumés / hiring papers: Admin / Owner and the Office Manager (the office sign-in, or an Office Manager role / profile) */
function hireOk(w){
  w = w || {};
  if (w.admin === true) return true;
  if (/^office@grayco-cs\.com$/i.test(s(w.email))) return true;
  return /\boffice\s*manager\b|^(admin|administrator|owner)\b/i.test(s(w.role)) || /\boffice\s*manager\b/i.test(s(w.profile));
}
var API = { guess: guess, route: route, hireOk: hireOk, CATS: CATS, cat: cat, norm: norm };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else root._gcCoFilesGuess = API;
})(typeof window !== 'undefined' ? window : this);
