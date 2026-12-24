// The part of the made-up cloud that answers a save "only if it is still as I read it" (_lib/listsave.js): one row, no stamps kept here (test_LISTSAVE_fn.mjs and test_CCSAVE_fn.mjs test the condition itself).
// KV = the plain object of the test; sent = where the test writes down what was sent. → a Response, or null when it is another kind of request.
export function kvCond(KV, u, init, sent){
  const m = String((init && init.method) || 'GET').toUpperCase(), x = new URL(String(u)), ok = l => new Response(JSON.stringify(l), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (m === 'PATCH') { const k = (x.searchParams.get('key') || '').replace(/^eq\./, ''), b = JSON.parse(init.body); if (!(k in KV)) return ok([]); KV[k] = b.value; if (sent) sent(k, b.value, init.body); return ok([{ key: k }]); }
  if (m === 'POST') { const b = JSON.parse(init.body); if (Array.isArray(b)) return null; if (b.key in KV) return ok([]); KV[b.key] = b.value; if (sent) sent(b.key, b.value, init.body); return ok([{ key: b.key }]); }
  return null;
}
