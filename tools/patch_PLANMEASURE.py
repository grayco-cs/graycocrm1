#!/usr/bin/env python3
"""patch PLANMEASURE: the bid site (subportal/index.html) loads the rebuilt app bundle that opens the new plan viewer
(📐 Open & measure → /planmeasure.js + /planmeasure-core.js). Only the module script's file name changes; every other line
of the page (legal, honeypot, the version check) stays exactly as it is. Idempotent: a second run prints "already patched"."""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'subportal', 'index.html')
NEW = 'index-BLVb0DB6.js'   # Messages on top, the project next to a message (BIDINBOX), miles (MILESNEED) — before: index-CWwUC21G.js; no "ask for plans" on a job whose bidding is closed (BIDSHUT) — before: index-DvSDckh2.js; a failed first load says so (BIDNOLOAD) — before: index-Bf-AdK5l.js; what GrayCo asks a sub to send (submittals) shows on My jobs — before: index-CjZP9KsX.js; PERSONWALL: "forgot password" goes only through GrayCo's server (the limit of messages per person), never claims an e-mail was sent — before: index-ClXmqFo8.js; INVITEMON: weekend invites say Mon 7:00 AM; PLANMARK: ✏️ Mark up next to 📐 Measure — before: index-DQqudzlN.js; FAILMAIL: anything a sub taps that fails shows ✉️ E-mail the job's estimator — before: index-C_mffr2F.js; SAVERETRY: what a sub sends is tried again on a dropped signal — before: index-BN0x_u60.js; STAFFDL: staff open every file on a job (quote / bid / message attachments); staff never get "message the estimator" — before: index-DWNFIset.js; feat-photoshare: 🧰 My jobs shows the photos + notes GrayCo picked when it awarded the job from 📷 Photos (on top of r270) — before: index-Bdv6AsWo.js; subportal-app `npm run build` (r270 CRAWL: a Google Drive plan link in the installed app opens in the app's own browser view, on top of r269) — before: index-BdGr56SD.js (patch_SUBSCHED.py); subportal-app `npm run build` (r267: BIDPATH PWTEXT / BIDPRICE / MSGWHO / SUB3 + FIELDWATCH, one build) — before: index-CbFfHKZv.js; subportal-app `npm run build` (r267 first build: BIDPATH + FIELDWATCH) — before: index-DskFqvJC.js; subportal-app `npm run build` (FIELDWATCH: the bid site tells 📡 Field watch its screen name and ROLE — never the job or the person) — before: index-CQwSdPQR.js; subportal-app `npm run build` (r265 SVRESEND: never "sent" when a resend was held; + BIDALTS + DLFIX / DLFIX-DRIVE) — before: index-3treQDzK.js; subportal-app `npm run build` (r265 BIDALTS: base bid + Alternates (optional) on the bid form, alternates on the staff bid card — rebuilt on top of DLFIX / DLFIX-DRIVE) — before: index-DnsepXRP.js; subportal-app `npm run build` (DLFIX: a failed download names the estimator / PM, 💬 Message them, Try again; LICAWARD: a missing license never blocks the sign-up / profile; EDGELIC: the papers License line covers a licensed trade; r242: + BIGUPLOAD/PLANSPLIT big plan uploads; PREVIEWFIX: 📄 Open on a phone → in-page viewer; PORTALOPEN: not-yet-approved subs bid; r240: + BIDNOTICE job mark, new trades) with patch PLANMEASURE + PLANDLHOT (plans never held for an unfinished profile, fresh links, browser ZIP) + approval gate, apology card

def main():
    if not os.path.exists(os.path.join(ROOT, 'subportal', 'assets', NEW)):
        sys.exit('missing subportal/assets/' + NEW + ' — run npm run build in subportal-app first')
    s = open(PAGE, encoding='utf-8').read()
    if ('./assets/' + NEW) in s:
        print('PLANMEASURE: already patched'); return
    pat = re.compile(r'(<script type="module" crossorigin src="\./assets/)(index-[A-Za-z0-9_-]+\.js)(">)')
    if len(pat.findall(s)) != 1:
        sys.exit('PLANMEASURE: expected exactly one bundle script in subportal/index.html')
    s = pat.sub(lambda m: m.group(1) + NEW + m.group(3), s)
    open(PAGE, 'w', encoding='utf-8').write(s)
    print('PLANMEASURE: patched subportal/index.html → ' + NEW)

if __name__ == '__main__':
    main()
