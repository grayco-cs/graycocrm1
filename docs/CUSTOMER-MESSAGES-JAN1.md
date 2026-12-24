# Automatic customer messages from January 4

Every message the CRM sends a customer by itself once we go live (9 AM, January 4, 2027, Central time).

> **Owner 12/24, new customers only.** Automatic texts and e-mails go only to people who were first added on or after January 4, 2027.
> It goes by the person (phone, e-mail or address), not by the job: a customer from before with a new job stays "from before", and an
> unknown date counts as from before. Customers from before see everything on their portal page only. Nothing that was waiting, held or
> approved before January 4 is sent, ever; it is archived with the reason and the office gets one list. What a person sends by hand,
> sign-in codes a customer asks for, STOP / HELP and emergency replies always go. The rule is in `netlify/functions/_lib/newcust.js`.

> **Owner 12/16 — go-live scope (GOLIVESCOPE).** At the start the go-live turns ON the company's own staff / internal automations,
> everything to subs, and customer portal publishing. For customers, **only the 👋 welcome text (+ e-mail) with the portal link goes by
> itself** — a trial. Every other automatic customer e-mail or text below is switched **OFF** at go-live (lead texts, text auto-answers,
> appointment confirmations / reminders / new-time / cancelled notices, estimate follow-ups, invoice e-mails, final-invoice and past-due
> reminders, the new-job portal link e-mail, "we need from you", thank-you). Customer updates go in the portal, or staff send them by hand.
> An admin can still turn any of them on in Admin → ⚡ Automations. The list below is what each one does *when it is on*.

## How each customer is reached

Each customer has one setting, "How they want to hear from us." The choices are **Portal** (the default), **Text**, **E-mail**, or **Text + E-mail**. It sits next to their contact info on the customer page and on the job's Customer card. Owners, the office and the customer's PM can change it, and the CRM records who changed it and when. A new lead can also set it by text: the first text asks them to reply PORTAL, TEXT or EMAIL.

- **Portal customers get almost no texts or e-mails.** This covers anyone who chose Portal, and anyone with no setting who is *active on the portal*. They get a post in their portal plus a notification from the portal app.
- **Active on the portal** means they signed in during the last 30 days, or they turned on the portal app's notifications.
- **Everyone else gets their setting.** "Text" means a short text with their portal link. "E-mail" means the e-mail as it goes today.
- **No setting and not active:** invoices and other money papers go by e-mail. Short nudges (estimate follow-ups, "we need from you", thank-you) go by text.
- **These still go by text or e-mail to Portal customers, because they are important:**
  - appointment confirmations and the day-before reminder
  - emergency replies
  - the **final** past-due notice (the last step only)
  - "your PM is <name>, calling shortly"
  - sign-in or password resets the customer asked for

## The messages

| # | Message | When it goes | Approval? | How it goes |
|---|---|---|---|---|
| 1 | First text to a new website or Google lead. It now also asks "Reply PORTAL, TEXT, or EMAIL." | Right away | No | Text (a lead has no portal yet) |
| 2 | "A project manager will reach out shortly" | When the lead is marked good or given a PM | No | Text |
| 3 | Automatic answers to customers' texts | When they text us | No | Text |
| 4 | Welcome text and e-mail, with their portal link and their PM | First appointment, or first job in Estimating | No | Text and e-mail |
| 5 | Appointment confirmation, and a reminder at 4 PM the day before | When an appointment is set or changed | No | Text (important) |
| 6 | Estimate follow-up | 3 and 7 days after the estimate is sent, while still unsigned | No | Portal rule |
| 7 | Invoice | Each new customer invoice | Yes | Portal rule; e-mail when no setting |
| 8 | Final invoice, then a reminder every 15 days until paid | When the final invoice is made | First e-mail and first reminder: yes. Later reminders reuse the approved wording and go by themselves | Portal rule; e-mail when no setting |
| 9 | Past-due reminders (deposit, draw and change-order invoices). Residential and insurance jobs: 7, 15 and 30 days late. Commercial jobs: 30, 60 and 90 days late. | Each morning after 7 AM | Yes, and the office approves | Earlier steps: portal rule. Final step (day 30, or day 90 for commercial): e-mail or text, even to Portal customers. At 45 days the PM gets a "call them" To-Do. |
| 10 | "We need from you" (insurance and adjuster paperwork only) | Day 3, then day 7 | Day 3: yes. Day 7 goes by itself | Portal rule; text when no setting |
| 11 | Thank-you with a Google review link | When the job is fully paid | Yes, always a person | Portal rule; text when no setting |
| 12 | Portal invite | When a new job is made, and only if they have never signed in | Yes | Their setting (a text invite if they prefer text); e-mail when no setting |
| 13 | Weekly update | Fridays | Yes | Portal only |
| 14 | Portal app notifications held overnight | 7 AM | No | Portal app only |
| 15 | Payment receipt | When we record a payment | No | E-mail (this new rule does not change it) |

"Portal rule" means: a portal post plus an app notification if they chose Portal or are active on the portal. Otherwise it follows their setting.

## Rules that always apply

- Nothing goes between 7 PM and 7 AM. It waits until 7 AM.
- Nothing goes about anything dated before January 4, and nothing to a customer from before (portal only).
- If someone turned a customer's e-mail or texts off (🔕), they stay off.
- **January:** every automatic message waits as a card on ✅ Approvals, and a person sends it or dismisses it.
- **From February 1:** a card nobody acts on goes by itself after 24 hours, on weekdays from 8 AM to 6 PM. The thank-you never goes by itself.

## Turned off at go-live (the portal shows these instead)

- "Something new in your portal" e-mails
- Monthly statements
- The one-year note
- The warranty check-up offer
