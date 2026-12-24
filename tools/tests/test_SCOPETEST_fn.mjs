/* patch SCOPETEST: the owner's phone test page. No network call, no real data, nothing about the CRM, the real recorder word for word, served, linked nowhere.
   node tools/tests/test_SCOPETEST_fn.mjs [repo] */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const R = path.resolve(process.argv[2] || '.'), rd = f => fs.readFileSync(path.join(R, f), 'utf8'), H = rd('scope-test.html'); let ok = 0, bad = 0;
const t = (n, v, x) => { v ? ok++ : bad++; console.log((v ? '  ok ' : '  FAIL ') + n + (v || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const block = id => { const a = H.indexOf(`<script id="${id}">`), b = H.indexOf('</script>', a); return H.slice(a + `<script id="${id}">`.length, b).trim(); };
t('the recorder is the real one, word for word', block('scope-ui') === rd('tools/scopewalk_ui.js').trim());
t('the thinking part is the real one, word for word', block('scope-core') === rd('netlify/functions/_lib/scopewalk-core.js').trim());
t('made by its script, nothing by hand', /already patched/.test(execFileSync('python3', [path.join(R, 'tools/patch_SCOPETEST.py'), R], { encoding: 'utf8' })));
/* no network */
t('no way to call a server in the code', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|new Worker|serviceWorker|\bimport\s*\(/.test(H), (H.match(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|serviceWorker/g)));
t('no address of any site or server', !/https?:\/\/|\/\/[a-z0-9-]+\.[a-z]{2,}|supabase|netlify|grayco/i.test(H), H.match(/.{20}(https?:\/\/|supabase|netlify|grayco).{20}/i));
t('no file is loaded from anywhere', !/<(script|link|img|iframe|video|audio|source)[^>]+(src|href)=/i.test(H.replace(/<script id="scope-(ui|core)">[\s\S]*?<\/script>/g, '')));
const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(H); t('the page\'s own rule blocks the network', csp && /default-src 'none'/.test(csp[1]) && /connect-src 'none'/.test(csp[1]) && /form-action 'none'/.test(csp[1]) && !/https?:|\*/.test(csp[1]), csp && csp[1]);
t('that rule stands before any script', H.indexOf('Content-Security-Policy') < H.indexOf('<script'));
/* no data, nothing about the CRM */
t('no phone number, e-mail, money or long id', !/\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|[\w.]+@[\w-]+\.\w+|\$\d|\beyJ[\w-]{10,}/.test(H));
t('a made-up house', /Test house/.test(H) && /12 Sample Street/.test(H));
t('no word about how the CRM works', !/index\.html|gc_kv|gc_photos|customers|invoice|estimate|\bprice|approval|CLAUDE|_lib\/|docs\//i.test(H), H.match(/.{25}(index\.html|gc_kv|gc_photos|customers|invoice|estimate|\bprice|approval|_lib\/|docs\/).{25}/i));
t('its own store on the phone, not the CRM\'s', /box: 'scopetest'/.test(H));
t('not for search engines', /name="robots" content="noindex,nofollow"/.test(H));
/* served, linked nowhere */
const toml = rd('netlify.toml'); t('no rule hides it on the CRM address', !/from = "\/(\*|:splat|[^"]*scope-test[^"]*|\*\.html)"/.test(toml));
t('the site lets the page use camera and microphone', /Permissions-Policy: camera=\(self\), microphone=\(self\)/.test(rd('_headers')));
const files = execFileSync('git', ['-C', R, 'ls-files', '-co', '--exclude-standard', '*.html', '*.js', '*.webmanifest', '_redirects'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter(f => f && !/^(scope-test\.html|tools\/|docs\/)/.test(f) && fs.existsSync(path.join(R, f)));
const link = files.filter(f => rd(f).includes('scope-test')); t('no page links to it (' + files.length + ' files looked at)', files.length > 50 && !link.length, link);
console.log(`SCOPETEST_fn ${ok}/${ok + bad}`); process.exit(bad ? 1 : 0);
