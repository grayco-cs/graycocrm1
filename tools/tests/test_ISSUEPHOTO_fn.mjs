/* A customer reports an issue with a photo in the portal: the photo is on the message the PM reads, with a link that opens, not only on the ticket.
   Real code (portal-extra.js → portalsaid → portal-access.js), made-up job. run: TZ=America/Chicago node tools/tests/test_ISSUEPHOTO_fn.mjs */
import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const W = await import('./custportal_world.mjs'); W.setDay(); W.seedSample({ photos: 0, crmDocs: false }); W.resetCaches();
const PA = require(W.FNDIR + '/portal-access.js'); let bad = 0; const ok = (c, m, x) => { console.log((c ? 'ok   ' : 'FAIL ') + m + (c ? '' : '  ' + JSON.stringify(x).slice(0, 400))); if (!c) bad++; };
const tk = W.TABLES.gc_portal[0].token, png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const r = await W.handlerCall('portal-extra', { action: 'issue', text: 'Water stain by the vent, see photos', photos: [png] }, { 'x-portal-token': tk });
ok(r.status === 200, 'the issue is sent', r.data);
const m = (W.TABLES.gc_portal_msg || []).filter(x => /Water stain/.test(x.text))[0] || {}, f = (m.files || [])[0] || {};
ok(/^sb:crm-files\/tickets\/[0-9a-f]{64}\.png$/.test(f.ref || ''), 'the message has the photo', m);
const c = await PA.handler({ httpMethod: 'POST', headers: { 'x-portal-token': tk, 'x-nf-client-connection-ip': '1.1.1.1' }, body: JSON.stringify({ action: 'c-msgs' }) }), o = JSON.parse(c.body), mm = (o.messages || []).find(x => /Water stain/.test(x.text)) || {};
ok(/^https?:/.test(((mm.files || [])[0] || {}).url || ''), 'and its link opens', mm);
console.log(bad ? 'FAILED ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
