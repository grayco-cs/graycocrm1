// Stand-in for the old session folder's seed13.mjs (mockFns): the offline harness (lib/wN/harness_N.mjs) already answers every
// Netlify function with its default (or a test's onFn), so a computer needs nothing more here.
export async function mockFns(c, email){ return c; }
