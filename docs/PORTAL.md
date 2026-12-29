# The GrayCo customer portal

Every job has its own customer page. The customer opens it from a link (no password needed for the link), or signs in at portal.grayco-cs.com. Nothing to download.

## One-time setup (do this once)

1. Open Supabase. Go to **SQL Editor → New query**.
2. Paste all of `docs/portal-setup.sql`. Click **Run**.
3. The grid at the bottom must say **OK** on every line.

Sign-in: e-mail (or mobile number) + password. The starter password is the customer's first name; every invite e-mail and text says so: "Your password is your first name: <First> (the first time, we send you a 6-digit code and you pick your own password)". The public sign-in page does not say it. **The starter password opens nothing by itself** (patch FIRSTCODE, 12/24): it sends the "Forgot password" code to the e-mail or mobile on the job (never to another one, 5 tries per login in 15 minutes, a code lives 10 minutes, the answer never says what was right), and the code opens the step where they **set their own password** (8 or more characters, not their first name) before anything else opens — the server enforces it; the personal link needs no code; setting or resetting a password ends every other open sign-in of that login; the first set-up puts a 🔔 in the CRM for the job's PM and the office; ⚙ Admin settings → 🌐 Portal health lists the logins first set up with only the starter password. A customer who never changed it is asked at their next sign-in (owner 12/13). Emergency line on every customer page and text: (901) 582-8255 (the office (901) 585-0944 is for questions and scheduling).

That's it. These are already set on Netlify and are used as they are:
`SUPABASE_SERVICE_KEY`, `COMPANYCAM_TOKEN`, `RESEND_API_KEY`.

Optional on Netlify:
- `PORTAL_MAIL_OFF = 1` stops every portal e-mail (for a quiet week or a test).
- `PORTAL_BASE_URL` only if the links should use another web address.

## What happens by itself

- **A new job gets its link.** It does not matter how the job was made: + New Project, a lead turned into a job, or a CompanyCam project that became a job. Opening an older job makes its link too.
- **The link is e-mailed to the customer** when a new job is made — automatically, with no approval — **only from January 8, 2027** (when data-entry mode ends; until then nothing goes). It goes once, never twice, and waits for 7 AM in the quiet hours. Switch: Admin → ⚡ Automations → "New-job portal link e-mail" (owner 12/16: the go-live leaves it OFF; the welcome text carries the link). The job card shows "Sent by e-mail".
- **No e-mail on file?** No e-mail goes out. The Office to-do list gets "Send portal link to (customer)". Open the job and tap **Text it** or **Copy link**.
- **Texting by itself** is built as a switch that stays off. It turns on only after texting (A2P 10DLC registration) is set up with a texting company.
- **New papers in the portal (owner 12/13).** Papers the CRM makes show by themselves: a proposal once its send is approved, invoices, signed papers, the schedule, change orders the customer must sign, and papers the CRM generates. Files people **upload** for the customer wait for the PM: each one makes a card on ✅ Approvals ("Put in the customer portal") and shows only after it is approved. A ✕ on Approvals keeps a paper out.
- **"Something new in your portal" e-mails are OFF** (owner 12/13) — the PM tells the customer. The weekly customer update is OFF too.
- **Final invoice.** When a job has a final invoice that is not paid, it shows in the portal right away. The customer gets one e-mail with the link. Then a friendly reminder every 15 days until it is paid. It stops by itself when paid.
- **No e-mail on file for the final invoice?** An Office to-do: "Send the final invoice by hand".

## The office switch

On any job: **Customer portal → More → For every job**.
"E-mail the portal link to the customer when a job is made" — ON by default. Turn it off and no new customer gets the automatic e-mail. Turn it on again any time.

## How PMs use it (phone or desk)

Open the job. The **Customer portal** card is at the top.

- **📣 Post to customer** — type a few words, take or pick photos, tap **Post**. The customer sees it at once.
- **📋 Copy link · 💬 Text it · ✉️ Email it** — one tap each.
- **👁 See what the customer sees** — opens the customer's page.
- **📄 Documents & Google Docs** —
  - **Upload PDF or Word** (25 MB each at most). Word files are a download for the customer.
  - Paste a **Google Docs link** (proposal, scope). The doc must be shared "Anyone with the link can view".
  - Turn any file **on or off** for the customer.
- **More** — the stage the customer sees (automatic is fine), **pause automatic e-mails** to this customer (payment reminders and new-paper notes), **turn the link off**, **new link**.

## What the customer sees

- The GrayCo logo, a call button (901-585-0944), their PM's name with Call and Text.
- **Where the job is**: Lead → Contacted → Appointment booked → Estimate sent → Contract signed + scheduled → In progress → Punch list → Final invoice → Closed.
- **Updates** from the PM, with photos.
- **Photos**: the job's GrayCo Photos and CompanyCam photos, newest first (small thumbnails that load as you scroll; tap one to see it big). Every photo is shown by default; a photo marked **Hide from customer / Internal only** (on the photo, ☑ Select, or **🔒 Hide all** on the job), a Damage photo nobody turned on, and a CompanyCam photo whose tag / description says insurance or adjuster never are. Subs follow their own rule (the sub portal is unchanged).
- **＋ Add photos**: the customer can add photos from the phone's camera or library (several at once, made smaller on the phone first). They go into the job's 📷 GrayCo Photos marked **From customer** — "Added by <name> (customer)" and the date — and show in the portal at once. Subs don't see them until you turn them on. One Office To-Do per job per day; nothing is e-mailed or texted.
- **Estimates**: on the job's 📝 Estimates card, **Customer sees: ◉ My PDF ○ Template version** (default My PDF; 📘 Make proposal switches it to Template; it can be switched until the estimate is sent or signed). The customer gets only that one: your PDF exactly as uploaded/made, or the GrayCo template proposal — on 📤 Send estimate, on "📨 Put proposal in customer portal + send" and in the portal. Your PDF always stays on the job.
- **Documents**, by themselves: proposals (made in the CRM or in Google Docs), the contract, approved change orders, invoices, the final invoice, warranty, welcome & FAQ packet, completion certificate, final inspection sign-off, lien waivers — as soon as they are on the job. Change orders, lien waivers, completion certificates, warranties and work authorizations made with **Create Document** are saved to the job and shown by themselves.
- **Warranty**: all roofs 5 years (residential, commercial and insurance roofs). Insurance / restoration 5 years. Everything else 1 year. It starts the day the job is complete.
- **Invoices & payments**: contract, approved change orders, each invoice paid or open (**📄 View invoice** shows it exactly as the CRM makes it — the CRM's own invoice design; **⬇️ Download PDF** saves that invoice as a PDF), every payment. **Pay now** on each open invoice: card or bank account (ACH) through the card processor (Stripe), when its keys are set in Netlify; the payment goes on the invoice by itself. Bank payments never have a fee. A card fee (up to 3%) is added ONLY if an admin turns it on in ⚙ Admin → 💳 Customer payments for the states where it is allowed (OFF by default); the customer sees the fee before paying. Without the processor keys: "Pay by check or call us". **Venmo is no longer offered** (owner 12/13); old Venmo payments stay on the records.
- **Their info** on file (name, address, phone, e-mail). To change it they call us.
- At the end (final invoice / closed): **Leave a Google review** and **Facebook** buttons.

## What is NEVER shown

Costs, margins, profit, commission, notes, internal notes, other jobs, pay, subcontractor papers (agreements, W-9, insurance certificates), bids, purchase orders, invoices still waiting for review, and the **insurance company's name** (it is replaced by "your insurance company"). Only a short, fixed list of things ever leaves the server.

## Turning a link off

Open the job → **Customer portal → More → Turn link off**. The old link stops at once. The customer sees "This link is not active — call GrayCo 901-585-0944".
**New link** makes a fresh one. Send the new one to the customer.

## Good to know

- A Google Doc preview only works if the doc is shared "Anyone with the link can view".
- CompanyCam photos come straight from CompanyCam. The "Open in CompanyCam" button may ask the customer to sign in, unless it is a CompanyCam share link.
- Links are long random codes. Nobody can guess one. Too many wrong tries from one place are blocked for a while.

## Sign-in tries (patch PORTALLIMIT, 12/24)
Tries are counted first, by the database (`slotTake` in portal-access.js, rows in gc_portal_lock), so many tries at the same moment do not slip through:
- job address + last 4 digits: 5 tries per address in 30 minutes;
- passwords, the starting one too: no limit on tries (owner 11/13); the starting password only sends a 6-digit code (limits below);
- Answer time (`_lib/evenpace.js`): every public page that sends a code or a link (portal, bid site, CRM "Forgot password") answers after the same 3.5 seconds, whether or not the person is on file.
- 6-digit codes: 5 tries per code. One person (the real mobile and e-mail, however spelled; both on one record count together; customers and subs alike) gets at most 3 codes in any hour and 5 in any 24 hours, all ways of asking together (`_lib/personwall.js`, rows `pw…` in gc_portal_lock). Then the office gets a To-Do, and the newest code, the portal link and their own password still work. The page never knows this count: its words are "If what you typed matches our records, a code is on its way". Apart from that, what was typed is counted the same way, whether it exists or not (`askState`), only to say "wait an hour" / "no more today".
- Every text and e-mail to somebody outside GrayCo passes the same count before it leaves (`wall` in _lib/mailguard.js): at most 8 a day to one person, codes and automatic messages together (3 automatic; 1 more only for an appointment; a sub 5). When the count cannot be read, automatic messages and codes wait. What a person types or presses Send on, and emergencies, always go; they are counted, so automatic ones stop sooner. A stopped message is never marked sent: the answer is 429 with `capped: true` and `retryAt`, and the message list says "not sent, daily limit reached".
- Automatic customer messages take turns: one a day, three a week. With `CUST_GROUP_MAIL=1` on Netlify the e-mails that wait for one address go together in one e-mail the next morning (off until the owner said yes). Without it they go one a day, and what waited 3 days and is still true goes on the job's portal page. An appointment notice that has to wait puts "Call <customer>" on the office To-Do at once.
At the limit the customer still gets in with their own link or with "Forgot password?".
"Sign in with your job address" keeps its two fields and then sends the 6-digit code to the e-mail or mobile on the job (patch FIRSTCODE 2). The page looks the same whether the address and digits were right or not. The device then stays signed in.
Sign-ins from before that (address + last 4 only) stay signed in, but a password change, a team change and a signature (contract, change order, waiver, selections, walkthrough, care plan, pay app approval, or a "no" to a paper) from them ask for a sign-in with a code first (`_lib/addrmark.js`). There is no saved card in the portal; paying opens the card company's own page.
Owners see "Who else can open this job" on the job's Subs & portal sheet, with End for each: resetting the customer's login does not end the sign-ins of people added to the household / team.

## GrayCo Care (maintenance plans) in the portal

Home → **🛠 Your maintenance plans**: before signing — the plans GrayCo picked for the property, Bronze / Silver / Gold, a Monthly / Yearly switch, the à la carte list, the agreement in plain words with "View the full agreement", and one **Sign & start** (auto-renew is a separate, unticked box). After signing — **Your GrayCo Care**: the tier, the next visit and a countdown, the PM, a visit timeline with photos and notes (shown once the update is approved), repairs found with **Approve quote**, the 🔧 Handyman Day with **📅 Book my Handyman Day** (what to do + "Will materials be on site?"), reports and letters, the Emergency Ready file, invoices with **Pay**, and **Refer a neighbor**. Priority customers see **🚨 Emergency? Call GrayCo now**. Nothing the customer asks for is sent anywhere by itself: it becomes a To-Do for the PM / office.
