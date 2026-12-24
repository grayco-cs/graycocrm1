/* owner 12/23, a screenshot of his Messages: "why am I getting these messages, they are for who gets assigned the lead, this is clogging up my messages".
   Assignment notices, plan questions and bid-site requests that NAME somebody else, whose lead / job is gone, all landed on Owner 1's "For you".
   Made-up people. node tools/tests/test_NOTMINE.mjs <dir with index.html> */
import { pathToFileURL } from 'url';
import path from 'path';
const H = await import(pathToFileURL(process.env.GC_HARNESS || process.cwd() + '/tools/tests/lib/wN/harness_demo.mjs').href);
const build = path.resolve(process.argv[2] || '.'); let bad = 0; const ok = (m, c, i) => { console.log((c ? '✓ ' : '✗ ') + m + (c ? '' : ' — ' + JSON.stringify(i).slice(0, 600))); if (!c) bad++; };
const AD = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].role === 'admin'), EST = Object.keys(H.ACCOUNTS).find(e => H.ACCOUNTS[e].id === 'u-pm'), en = H.ACCOUNTS[EST].name;
const to = [{ id: 'nm2', e: EST, n: en, why: 'mention' }], men = [{ id: 'nm2', e: EST, n: en }], ago = h => new Date(Date.now() - h * 36e5).toISOString();
H.resetCloud();
H.cset('users', [{ id: 'nm1', name: H.ACCOUNTS[AD].name, email: AD, role: 'Admin', active: true }, { id: 'nm2', name: en, email: EST, role: 'Project Manager', active: true }]);
H.cset('projects', [{ id: 'PRJnm1', name: 'Some job', client: 'Made Up', pm: en, status: 'active', address: '1 Test St' }]);
H.cset('gc_job_messages', JSON.stringify([
  { id: 'NM_ASG1', pid: 'LEADgone1', authorId: 'job-assign', authorName: 'Job assignments', text: '📌 @' + en + ' — you are the Estimator on the lead “Made Up Buildout”', tags: ['nm2'], mentions: men, notify: to, source: 'job-assign', at: ago(9) },
  { id: 'NM_ASG2', pid: '', authorId: 'job-assign', authorName: 'Job assignments', text: '📌 @' + en + ' — you are the Project Manager on the job “Gone”', tags: ['nm2'], mentions: men, notify: to, source: 'job-assign', at: ago(8) },
  { id: 'NM_PLAN', pid: 'planroom', authorId: 'planpick', authorName: '📐 Plan pickup', text: '📐 Which lead are these plans for? Wall panels', tags: ['nm2'], mentions: men, notify: to, source: 'planpick', at: ago(7) },
  { id: 'NM_BID', pid: 'bidgone', authorId: 'bidsite', authorName: 'Made Up Subs (bid site)', text: '📩 @' + en + ' — Made Up Subs asked for plans', tags: ['nm2'], mentions: men, notify: to, at: ago(6) },
  { id: 'NM_LOST', pid: '', authorId: 'subreply', authorName: 'Nobody Knows Roofing', text: 'Is the job still on for Monday?', notify: [], at: ago(5) },
  { id: 'NM_ME', pid: '', authorId: 'nm2', authorName: en, text: '@' + H.ACCOUNTS[AD].name + ' can you call me', tags: ['nm1'], notify: [{ id: 'nm1', e: AD, n: H.ACCOUNTS[AD].name, why: 'mention' }], at: ago(4) },
  { id: 'NM_SELF', pid: 'PRJnm1', authorId: 'job-assign', authorName: 'Job assignments', text: '📌 @' + H.ACCOUNTS[AD].name + ' — you are the Estimator on “Some job” · no bid due date yet · assigned by ' + H.ACCOUNTS[AD].name + ' (text). Open: x', tags: ['nm1'], notify: [{ id: 'nm1', e: AD, n: H.ACCOUNTS[AD].name, why: 'mention' }], source: 'job-assign', at: ago(3.5) },
  { id: 'NM_GIVEN', pid: 'PRJnm1', authorId: 'job-assign', authorName: 'Job assignments', by: 'other.admin@example.com', text: '📌 @' + H.ACCOUNTS[AD].name + ' — you are the Estimator on “Some job” · assigned by Other Admin. Open: x', tags: ['nm1'], notify: [{ id: 'nm1', e: AD, n: H.ACCOUNTS[AD].name, why: 'mention' }], source: 'job-assign', at: ago(3.4) },
  { id: 'NM_LEFT', pid: 'LEADgone2', authorId: 'bidsite', authorName: 'Other Subs (bid site)', text: '📩 @Gone Person — Other Subs asked for plans', tags: ['nm9'], notify: [{ id: 'nm9', e: 'gone@example.com', n: 'Gone Person', why: 'mention' }], at: ago(3) }]));
const look = c => c.ev(() => ({ me: window._gcJobMsgForMe().map(x => x.m.id).sort(), n: window._gcJobMsgForMeCount(), uns: (window._gcMsgUnsorted() || []).map(m => m.id).sort() }));
const up = async (nm, e) => { const c = await H.computer(nm, { build }); await H.signIn(c, e, 25000); await H.waitFor(c, () => window._gcJobMsgForMe && window._gcMsgOwn && window._gcMsgUnsorted && (window._crm && window._crm.users || []).length >= 2 && window._gcJobMsgForMe().length ? 1 : 0, null, 40000).catch(() => 0); await H.sleep(1500); return c; };
const a = await up('nm-ad', AD), x = await look(a);
ok('Owner 1: no assignment notices, plan questions or bid-site requests that name somebody else', !x.me.some(i => /NM_(ASG|PLAN|BID)/.test(i)), x);
ok('Owner 1: still gets what names him, what nobody else has, and what named a person who is gone', ['NM_LEFT', 'NM_LOST', 'NM_ME'].every(i => x.me.includes(i)), x);
ok('he assigned it to himself: no message; another admin gave it to him: one message', !x.me.includes('NM_SELF') && x.me.includes('NM_GIVEN'), x);
ok('the count is the same number', x.n === 4, x);
ok('📥 Unsorted has no assignment notices (nothing to file); plan and bid-site questions can still be filed there', !x.uns.some(i => /ASG/.test(i)) && x.uns.includes('NM_BID') && x.uns.includes('NM_LOST'), x);
await a.close(); const b = await up('nm-es', EST), y = await look(b);
ok('the person it names still has every one of his', ['NM_ASG1', 'NM_ASG2', 'NM_PLAN', 'NM_BID'].every(i => y.me.includes(i)), y);
await b.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
