// test_MKTADDROLES.mjs <build-dir> — the check of patch MKTADDPHOTO: two Marketing Managers at once, an admin's old page saving over a slow line, who sees the pictures
// (the steps are in test_MKTADDPHOTO.mjs, WHO=roles).
process.env.WHO = 'roles'; await import('./test_MKTADDPHOTO.mjs');
