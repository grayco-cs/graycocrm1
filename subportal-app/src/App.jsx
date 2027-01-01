import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Hammer, FileText, Upload, Download, Plus, X, Check, Clock,
  MapPin, DollarSign, Users, Link as LinkIcon, LogOut, Globe,
  Eye, EyeOff, AlertCircle, Briefcase, Send, Trash2, Edit3,
  ExternalLink, Calendar, Building2, Shield, UserCheck, UserX,
  Loader2, Sparkles, ChevronLeft, ChevronRight, Hash, Mail, Phone, FileSpreadsheet,
  ClipboardList, MessageSquare, TrendingUp, Settings
} from 'lucide-react';

// Records and files go through the portal's server function (it filters what each person sees)
import { sget as _sget, sset as _sset, sdel as _sdel, sloadMany, COLLECTIONS, openFile, isPdfFile, uploadDataUrl,
  saveGeneration, savesPending, setSaveErrorHandler, rememberLoaded, uploadBlob, lastSaveError, bigPrefetch, bigOk, expandBig, planTag } from './storage.js';
import { setPageViewer, setInfoHandler, openDriveLink } from './storage.js';   // patch PREVIEWFIX   // patch DLFIX-DRIVE: openDriveLink
import { onSiteFail, siteFailed, failSaid, failWho, failMailto } from './failmail.js';   // patch FAILMAIL
import { onApiFail } from './auth.js';
import { viewInPage } from './inview.js';   // patch PREVIEWFIX: 📄 Open on a phone → the in-page viewer
import { authToken, signIn as authSignIn, signUp as authSignUp, signOut as authSignOut, changePassword as authChangePw,
  checkPassword, reportError, getCurrentUser, inviteInfo as fetchInviteInfo, requestPasswordReset, takeRecoveryFromUrl, takeHandoffFromUrl, portalHandoffUrl, api, keepSignedIn, onSignedOut, hasSession } from './auth.js';
import { EMBEDDED, COMPANY as CFG_COMPANY, PORTAL_URL } from './config.js';
import logoUrl from './grayco-logo.png';
import MeasureTool, { MeasureFromPortal, canMeasure } from './Measure.jsx';   // patch MEASURE
import { BnStaff, BnBadge, BnSubBanner, BnBell } from './BidNotes.jsx';   // patch BIDNOTE
import { AltsEditor, AltsView, altsRows, altsOut, altsList } from './BidAlts.jsx';   // patch BIDALTS: base bid + alternates
import { CrmMatches, CrmExtras, applyFill, staffIdOf } from './BsFill.jsx';
import { SignupFix, sfShows } from './SignupFix.jsx';   // patch DENYREASON: what to fix after a denied sign-up + Send it back   // patch BSFILL: the new-job form fills from the CRM, never a second job
import { setCurLang, curLang, dloc, fmtDate, fmtDateTime, Tx, txOf, tradeName, tradeDict, projectTypeName, useTxStore, useStaticLang, statusName } from './i18n.jsx';   // patch BIDES: Spanish dates, lists and GrayCo's typed words
import { LicBox, licErr, licUpload, LicDocFields, licProfileErr, licNeedIds } from './TradeLic.jsx';   // patch TRADELIC: Electrical / HVAC / new-construction Plumbing need the license (number + file)
import { teRows, teApply, teBidsFor, teSuggest, teSplitTop } from './tradeEdit.js';
import { PlanScopeStaff, PsSubScope, psSections } from './PlanScope.jsx';
import { PsOfferCard, offersFor, offersLoose } from './PsOffer.jsx';   // patch PSOFFER: GrayCo's 💲 offer to THIS sub for one trade (Accept / Counter / Decline)   // patch PLANSCOPE: 📐 scopes from plans · coverage (staff) + the sub's sectioned scope view
import { psNoPlans, psMailto } from './plansSoon.js';   // patch PLANSSOON   // patch TRADEEDIT: the job page's trade scopes card (staff)
import { setFileJob, zipInBrowser, saveBlob } from './plandl.js';
import { onDownloadFail, setDownloadReporter, downloadFailed, retryOnce, dlContacts, dlMessage, dlDraft, dlWho, staffDlMessage } from './dlfail.js';   // patch DLFIX: a failed download names the estimator / PM, 💬 Message them, Try again   // patch PLANDL: fresh, named, typed plan downloads
import { TradeChips as StTradeChips, AreaPicker, areaHas, milesMissing, areaOut, areaFrom, tradesPickedFrom, tradesOut, FinishProfile, finishMissing, AreaFlag, TC as stTC, useTradeList } from './SubTrades.jsx';   // patch SUBTRADES: the master trade list, the service-area picker, "Finish your profile"
import { SpDesc, SpPrices, SpProfileCard, SpBanner, SpStaffBar, SpStaffBox, SpEstimateRefs, spFilter, spSignupErr, spRowsOut, spTermsOut, spBlankRow } from './SubPrice.jsx';   // patch SUBPRICE: what a sub does + their prices
import { WorkTypeChips, WorkTypePills, BidTypePick, KindHead, KindEmpty, splitKinds, isResidentialJob, cleanWorkTypes, PrefStars } from './BidKinds.jsx';   // patch BIDKINDS: commercial / residential bids, a sub's types of work
import { SubGroupsPanel, GroupInvite } from './SubGroups.jsx';   // patch SUBGROUPS2: 👥 Sub groups (staff) + 👥 Invite a group on ✉️ Invite subs
import { SuggestInv, FavStar, useFavs, favGroupOf, favGroupName } from './SuggestInv.jsx';
import { PendingDocs, PendingSaid } from './SubApprDocs.jsx';
import { InvTrades, TradeAmounts, tradeAmountsOut, splitApproved, NotApprovedGroup } from './InvOnce.jsx';   // patch INVONCE   // patch SUBAPPRDOCS
import { PwTextReset } from './PwText.jsx';   // patch BIDPATH PWTEXT: 📱 Text me a code to reset (never a lockout)
import { SubJobs, BidsSwitch, bidsTabs } from './SubJobs.jsx';   // patch SUBSIMPLE3: 📢 Bids · 🧰 My jobs · 👤 Profile
import { SubSubmittals } from './Submittals.jsx';   // patch SUBMITTALS: 📑 My submittals (this sub's own only)   // patch SUGGESTINV: 📨 Suggested invites (the CRM's list, one click sends through invite-send)
import '../../threadwho-core.js';   // patch NOUNKNOWN: window._gcThreadWho — who a thread is with (never "Unknown"), the same rules as the server and the CRM
import { BidInbox, inboxEntries, inboxWaiting } from './BidInbox.jsx';   // patch BIDINBOX: 💬 Messages — every bid job's questions, messages and plan requests in one list
import '../../invite-fit.js';   // patch BIDINVITE2: window._gcInviteFit — the same invitee / trade rules as the server and the CRM
/* patch BIDES: Ls('English', 'Español') — the words of a screen in the language picked (the T dictionary is for the shared ones) */
const Ls = (en, es) => curLang() === 'es' ? es : en;

/* ============================================================
   TRANSLATIONS — every visible string is keyed
   ============================================================ */
const T = {
  en: {
    brBidding: "✋ I'm bidding", brNot: '🚫 Not bidding', brYouBid: "✋ You said you're bidding", brYouNot: '🚫 You said you are not bidding', brAsk: 'Are you bidding this job? We remind you 3 days before it is due and on the due day.', brChange: 'Change', brOpen: 'Open', brDismiss: 'Dismiss', brSaved: 'Saved', brTitle: 'Reminders',   /* patch BIDREMIND2 */
    addEdit: '✎ Edit', addEditT: 'Edit addendum #', addEditSave: '💾 Save addendum #', addEditNotify: 'E-mail the subs about the update (waits on ✅ Approvals; held in data-entry mode)', addEditDone: 'Addendum #{n} updated', addEditSame: 'Nothing changed', addEditDue: 'Change the bid due date (optional) — now', addUpdated: 'Updated', addReack: 'Updated since you acknowledged — please acknowledge again', addHistory: 'History', addWas: 'Before the edit of', addRemoved: 'taken off', addStale: 'before the update', nowDue: 'Now due:',   /* patch ADDEDIT */
    addPost: 'Post addendum', addAsk: 'looks like an addendum — post it under Addenda (not with the plans):', addNum: 'Addendum #', addTitle: 'Title', addDate: 'Date', addText: 'What changed', addFiles: 'Files', addPick: '📎 Add files', addNewDue: 'New bid due date (optional)', addNotify: 'E-mail the subs who can see this job (it waits on ✅ Approvals; held in data-entry mode)', addSend: '📎 Post addendum #', addCancel: 'Cancel', addPlain: 'No — it is a plan sheet, put it with the plans', addNeed: 'Write what the addendum changes, or attach its files.', addDone: 'Addendum #{n} posted', addHeld: ' — e-mail held (data-entry mode)', addWaits: ' — e-mail waits on ✅ Approvals', badType: 'can not go on a bid job — use PDF, pictures, Word / Excel / PowerPoint, Outlook e-mail (.msg / .eml), text, DWG / DXF or a ZIP', tooBig: 'is over 50 MB — add a 🔗 plan link (Drive / Dropbox) for it instead',   /* patch SUBFLOW */
    addenda: 'Addenda', addendumN: 'Addendum #', acknowledge: 'Acknowledge addendum #', acknowledged: 'Acknowledged', dueChangedTo: 'Bid due date changed to', wasDue: 'was',
    ackBy: 'Acknowledged by', notAckYet: 'Not acknowledged yet', updatesFromGrayCo: 'Updates from GrayCo', currentSet: 'CURRENT', versionL: 'Version', docPlans: 'Plans', docSpecs: 'Specs', docRoom: 'Plan room', bidDocs: 'Bid documents', planLinks: 'Plan room links', openLink: 'Open link',
    questions: 'Questions', askQuestion: 'Ask GrayCo a question', questionsDue: 'Questions due by', yourQuestion: 'Your question', answerFromGrayCo: "GrayCo's answer", sendQuestion: 'Send question',
    noQuestions: 'No questions yet.', answerPrivately: 'Answer privately', answerAll: 'Answer to all bidders', approveNotice: 'Approve & e-mail all bidders', noticeSent: 'E-mailed to all bidders',
    noticeWaiting: 'Answer to all bidders — waiting for approval before it is e-mailed', attachPlan: 'Attach a photo or a marked-up plan page', waitingAnswer: 'Waiting for GrayCo\'s answer',
    publicQ: 'Shared with all bidders', privateQ: 'Private', askedBy: 'Asked by', qaHint: 'Answers GrayCo shares with all bidders show here for everyone, without the name of who asked.', questionSent: 'Question sent to GrayCo.',
    appName: 'GrayCo Bids', appTag: 'bids.grayco-cs.com — jobs to bid', portalCard: 'Your awarded jobs, scopes, messages, photos and pay are in your GrayCo Portal:', portalOpen: 'Open portal.grayco-cs.com',
    bidsOff: 'Your access to the GrayCo bid site was turned off. Your GrayCo Portal still works. Questions? Call 901-585-0944.', licenses: 'GrayCo Construction Services · TN #85034 BCB · AR #0486990627 · MS #27769',
    companyName: 'GrayCo',
    companyTag: 'Construction Services',
    login: 'Log In', logout: 'Log Out', register: 'Request Access',
    username: 'Username', password: 'Password', email: 'Email',
    reconnecting: 'Reconnecting to GrayCo…', reconnectNote: 'We can\'t reach GrayCo right now. You are still signed in — this page keeps trying by itself. Need it now? Call GrayCo 901-585-0944.', retryNow: 'Try again now', signInEnded: 'Your sign-in has ended. Please sign in again.',   // patch SUBSESS
    fullName: 'Full Name',
    phone: 'Phone', trades: 'Trades (comma separated)',
    submit: 'Submit', cancel: 'Cancel', save: 'Save', edit: 'Edit', delete: 'Delete',
    confirm: 'Confirm', back: 'Back', view: 'View', close: 'Close',
    needAccount: "Don't have an account?", haveAccount: 'Already have an account?',
    accountPending: 'Your account is pending approval. A GrayCo team member will review your request.',
    svTitle: 'Check your e-mail to confirm', svCheck: 'We sent you a link — tap it to confirm your e-mail (it works for 24 hours). Then log in here; GrayCo reviews your account.', svResend: 'Resend link', svResent: 'Sent — check your e-mail (and the spam folder).',
    invalidLogin: 'That e-mail and password do not match. Tap the eye to check the password, or use "Forgot password?" below.',
    pwTip: 'Tap the eye to check it. You will sign in with this password.',
    sendReset: 'E-mail me a reset link',
    requestSubmitted: 'Request submitted! You will be notified when approved.',
    // Nav
    jobs: 'Open Jobs', myBids: 'My Bids', allBids: 'All Bids',
    pendingSubs: 'Pending Approvals', approvedSubs: 'Approved Subs',
    addJob: 'Add Job', adminLinks: 'Plan Rooms & Links',
    settings: 'Settings',
    // Job fields
    projectTitle: 'Project Title', address: 'Project Address',
    bidDueDate: 'Bid Due Date', scope: 'Scope of Work',
    specifications: 'Specifications', notes: 'Notes',
    plans: 'Plans & Documents', uploadPlans: 'Upload Plans (PDF)', zipAll: '⬇ All plans (ZIP)', zipBusy: 'Making the ZIP…', pastDueClosed: 'The bid due date has passed — GrayCo is not taking new bids or changes. Call GrayCo if you need more time.',   /* patch SUBFLOW */
    analyzeWithAI: 'Auto-Fill from Plans (AI)',
    analyzing: 'Analyzing plans with AI…',
    downloadPlans: 'Download Plans',
    // Bid
    enterBid: 'Submit Bid', bidAmount: 'Base bid ($)',
    bidAttachments: 'Other bid files (optional)',
    bidAttachmentsHint: 'A breakdown, photos, an exclusions letter…',
    bidScope: 'Scope Included in Bid', bidNotes: 'Bid Notes',
    bidSubmitted: 'Bid submitted successfully.',
    bidInc: 'Inclusions (what your price includes)', bidExc: 'Exclusions (what it does not include)',   /* patch BIDSITEOK */
    bidAmountNeed: 'Enter your bid amount — numbers only, like 48,250 or 48250.00.', bidNotSent: 'Your bid was NOT sent. Check your connection and tap Submit again — what you typed is still here.',
    docsNeed: 'Missing:', bidSending: 'Sending…',
    yourBid: 'Your Bid', noBidsYet: 'No bids submitted yet.',
    // Status
    open: 'Open', closed: 'Closed', awarded: 'Awarded',
    pending: 'Pending', approved: 'Approved',
    daysLeft: 'days left', dueToday: 'Due Today', overdue: 'Overdue',
    // Admin links
    addLink: 'Add Link', linkTitle: 'Title', linkUrl: 'URL', linkCategory: 'Category',
    linkNotes: 'Notes', adminOnly: 'Admin Only — not visible to subcontractors',
    // Empty states
    noJobs: 'No open jobs at this time. Check back soon.',
    noJobsAdmin: 'No jobs yet. Click "Add Job" to create your first.',
    noPending: 'No pending approval requests.',
    noLinks: 'No links saved. Add plan room URLs and other resources.',
    // AI feature
    aiHelpText: 'Upload PDF plans first, then click "Auto-Fill from Plans" to read the address, scope, and key specifications automatically.',
    aiSuccess: 'Plan analysis complete. Review and edit the auto-filled fields below.',
    aiError: 'Could not analyze plans. Please fill the fields manually.',
    // Misc
    role: 'Role', admin: 'Admin', sub: 'Subcontractor',
    createdBy: 'Posted by', createdOn: 'Posted',
    bidsReceived: 'Bids Received', viewBids: 'View Bids',
    welcome: 'Welcome', selectLanguage: 'Language',
    confirmDelete: 'Are you sure you want to delete this?',
    fileTooLarge: 'File is too large.',
    approve: 'Approve', deny: 'Deny',
    bid: 'Bid', bids: 'Bids',
    chooseFile: 'Choose plan files (PDF, ZIP, DWG, images)…',
    projectManager: 'Project Manager',
    msgUsPortal: 'Message us on the portal',
    estimator: 'Estimator',
    // Estimating
    estimating: 'Estimating', estimateBuilder: 'Estimate Builder',
    acceptBid: 'Accept Bid', accepted: 'Accepted', rejected: 'Rejected',
    rejectBid: 'Reject', unacceptBid: 'Un-accept',
    bidAccepted: 'Bid accepted and added to estimate.',
    addToEstimate: 'Add to Estimate',
    lineItems: 'Line Items', tradeOrCategory: 'Trade / Category',
    direct: 'Direct Cost', directTotal: 'Total Direct Cost',
    overhead: 'Overhead', overheadPct: 'Overhead %',
    profit: 'Profit', profitPct: 'Profit %',
    contingency: 'Contingency', contingencyPct: 'Contingency %',
    bond: 'Bond', bondPct: 'Bond %',
    tax: 'Tax', taxPct: 'Tax %',
    finalEstimate: 'Final Estimate', grandTotal: 'Grand Total',
    margin: 'Margin', markup: 'Markup',
    copyEstimate: 'Copy Estimate', copyForGDrive: 'Copy for Google Drive',
    copyTSV: 'Copy as Spreadsheet (TSV)',
    copySummary: 'Copy Summary',
    exportCSV: 'Export CSV',
    estimateNumber: 'Estimate #',
    addLineItem: 'Add Line Item', addManualItem: '+ Add Manual Line',
    deleteItem: 'Remove',
    qty: 'Qty', unit: 'Unit', unitPrice: 'Unit Price', extended: 'Extended',
    descrip: 'Description',
    noEstimates: 'No estimates yet. Open a job and accept bids to start building one.',
    noBidsAcceptedYet: 'No bids have been accepted on this job yet.',
    estimateNotes: 'Estimate Notes',
    estimateStatus: 'Status',
    statusDraft: 'Draft', statusFinal: 'Final', statusSent: 'Sent',
    markFinal: 'Mark Final', markDraft: 'Mark Draft',
    copiedToClipboard: 'Copied to clipboard.',
    summary: 'Summary',
    bidNumber: 'Bid', subTotal: 'Subtotal',
    // Visibility, invites, won jobs, tracking
    visibility: 'Visibility', public: 'Public', private: 'Private', bidFormLines: 'Price each line GrayCo asks for', biddingClosed: 'Bidding is closed on this job — GrayCo is not taking new bids or changes.', dTitle: 'Bid details', dProjectType: 'Project type', dOwnerGc: 'Bidding to', dSiteWalk: 'Site walk / pre-bid', dMandatory: 'mandatory', dStart: 'Start / duration', dRequirements: 'Requirements', dAlternates: 'Alternates', dUnitPrices: 'Unit prices requested', dContacts: 'Contacts', dEstimator: 'Estimator', dInstructions: 'How to bid', reqBond: 'Bond', reqPrevailing: 'Prevailing wage / Davis-Bacon', reqPayroll: 'Certified payroll', reqCoi: 'COI', reqLicenses: 'Licenses', dueEdit: 'Bid due', dueSave: 'Save', noDue: 'No due date', yourTrade: 'Your trade', tradeScopeFiles: 'Scope files for this trade', attachHintAll: 'Any file: PDF, Word, Excel, pictures, DWG, ZIP — any size (big files go up in pieces and pick up where they stopped).', scopeWord: 'scope', specsWord: 'Specs', visToPublic: 'Click to make it public — every approved sub will see it', visToPrivate: 'Click to make it private — invited subs only', visConfirmPublic: 'Make this job PUBLIC? Every approved sub will see it and can bid.',
    publicHint: 'All approved subs can see this job.',
    privateHint: 'Only invited subs can see this job.',
    inviteSubs: 'Invite Subs', inviteByEmail: 'Invite by Email',
    inviteLink: 'Invite Link', copyInviteLink: 'Copy Invite Link',
    invitedSubs: 'Invited Subs', enterEmails: 'Enter emails (comma or newline separated)',
    inviteSent: 'Invite added — copy the link to share.',
    activity: 'Activity', activityLog: 'Activity Log',
    viewedAt: 'viewed', downloadedAt: 'downloaded',
    lastActivity: 'Last Activity', noActivity: 'No activity yet.',
    markWon: 'Mark Won', markLost: 'Mark Lost', wonJob: 'WON', lostJob: 'LOST',
    noPlansYet: 'No plans yet.', requestPlans: "Request plans — I'm interested in bidding", plansNoneYet: 'GrayCo is getting the plans ready — they will show right here. You don\'t need to ask; use the button only if you want a note when they are posted or need something else.', plansSoon: '📐 Plans coming soon', noPlansStaff: 'No plans uploaded yet — add plans (subs see "Plans coming soon").', plansNotePh: 'Note for GrayCo (optional) — e.g. your trade or what you need',
    spReqBtn: '📄 Request plans', spReqd: 'Requested — the estimator will add plans here', spPlanQ: 'Plans & scope questions', spEst: 'Estimator', spOffice: 'the GrayCo office',   /* patch SUBPLANS */
    prBtn: '📩 Request plans / more info', prSmall: '📩 Request more info', prTitle: 'Request plans / more info', prWhat: 'What do you need?', prPlans: 'Plans', prSpecs: 'Specs', prSitewalk: 'Site walk / access', prOther: 'Other',
    prNotePh: 'Note for GrayCo (optional) — e.g. which sheets, your trade, best time for a walk', prFrom: 'From (your profile)', prSend: 'Send request', prCancel: 'Cancel', prPickOne: 'Tick what you need.', prOtherNote: 'Write what you need.',
    prSent: 'Request sent — the job\'s PM / estimator will get back to you.', prOpen: 'Request sent {d}', prWaiting: 'GrayCo\'s PM / estimator has it — you will hear back here and by e-mail.', prPosted: 'Plans are now posted — see them below.',
    prAnswered: 'GrayCo answered', prSentNote: 'GrayCo sent what you asked for', prAgain: '📩 Ask for something else', prAdminTitle: '📩 Plan / info requests', prAdminNone: 'No requests yet.', prAdminOpen: 'open', prAdminClosed: 'closed', prAdminHow: 'Answer them in the CRM: 🏗 Bid portal → 📂 Manage → 💬 Q&A. Adding plans or a plan link here closes them and tells each sub.',
    plansAsked: 'Request sent — we will e-mail you when the plans are ready.', plansAskedNote: 'Plans requested — we will e-mail you as soon as they are here.', plansReadyNote: 'The plans are ready (we e-mailed you).',
    plansRequestedBy: 'Plans requested by {n} sub(s)', plansAllTold: 'all told', uploadPlansZip: 'Upload plans, specs or scopes', plansUploading: 'Uploading…', plansZipHint: 'Any file — PDF, Word, Excel, PowerPoint, pictures, DWG, or a ZIP (unpacked; folders become categories; a ZIP over 50 MB is kept as one file) — any size: big plan sets go up in pieces, with a progress bar, and pick up where they stopped. Each file is sorted by trade: a scope goes on its trade, a sheet like E-101 is linked to Electrical.',
    plansUploaded: '{n} plan file(s) added.', plansTold: '{n} sub(s) e-mailed that the plans are ready.', plansSkipped: 'left out',
    acctTypeQ: 'I am signing up as', acctSub: 'Subcontractor (labor)', acctSupplier: 'Supplier / vendor (materials)', supplierL: 'Supplier',
    materialsTap: 'Materials you supply — tap all that fit', myQuotes: 'My Quotes', approvedSuppliers: 'Suppliers', materialList: 'Materials to quote',
    suppliersCanQuote: 'Suppliers can quote (materials)', suppliersHint: 'Approved suppliers see this job, its plans and the material list below, and send a material quote. They never see labor scopes or bids.',
    /* patch BIDSITE3 */ bidMail: 'Bid site e-mails', bidMailHint: 'The e-mails the bid site sends to subs and suppliers. Each one has its own switch. They go out in data-entry mode too (they are not customer e-mails); never a price.', bidMailSaved: 'Saved', inviteAs: 'Inviting a', inviteSub: 'Subcontractor', inviteSupplier: 'Supplier', inviteMailed: 'Invite e-mailed', inviteNotMailed: 'Invite added (the invite e-mail is switched off) — copy the link to share.', inviteSend: 'Invite', inviteCompany: 'Company name (type to search)', inviteHint2: 'They get the e-mail "GrayCo invited you to bid" at once, with their sign-in link (or a sign-up link that approves them for this job).', mailedL: 'e-mailed', showSupMat: 'Show supplier materials to subs while bidding', showSupMatHint: 'Subs then see the suppliers\' materials, specs and quantities on this job (never a price). Once the job is WON they see them anyway.', supMat: 'Supplier materials (no prices)', specL: 'Spec / model', mqDocs: 'Your files, specs and quotes', mqDocsHint: 'Attach your quote PDF, spec sheets or cut sheets — any file up to 50 MB.', matListSub: 'Materials for this job', reqMat: 'Request more materials', reqItem: 'Material', reqQty: 'Quantity', reqUnit: 'Unit', reqReason: 'Why is it needed?', reqSend: 'Send the request', reqSent: 'Request sent to the job\'s PM', reqMine: 'Your material requests', reqStatus: { pending: 'Waiting for the PM', approved: 'Approved', declined: 'Declined' }, reqNone: 'No requests yet.',
    mqTitle: 'Material quote', mqEnter: 'Send a material quote', mqDesc: 'Item', mqQty: 'Qty', mqUnit: 'Unit', mqPrice: 'Unit price', mqAddLine: '+ Add a line',
    mqLead: 'Lead time', mqValid: 'Valid until', mqNotes: 'Notes', mqTax: 'Tax', mqFreight: 'Freight / delivery', mqSubtotal: 'Subtotal', mqTotal: 'Total',
    mqSubmit: 'Send quote', mqUpdate: 'Update quote', mqSent: 'Quote sent to GrayCo.', mqNeedLine: 'Add at least one item with a description.',
    mqStatus: { submitted: 'Sent — GrayCo is reviewing', accepted: 'Accepted', declined: 'Not selected', partial: 'Partly accepted' }, mqClosed: 'This job is not taking material quotes right now.',
    mqAdminTitle: 'Material quotes (suppliers)', mqNone: 'No material quotes yet.', mqAccept: 'Accept', mqDecline: 'Decline', mqReopen: 'Undo', mqNoJobs: 'No jobs are open for material quotes right now.',
    supWorkTitle: 'My orders & bills with GrayCo', supNotLinked: 'GrayCo has not linked your account to its vendor record yet. Once it does, your purchase orders and bills show here.',
    supPos: 'Purchase orders', supBills: 'Bills', supJobs: 'Jobs', supOpen: 'Open bills', supPaidYr: 'Paid this year', supNoPos: 'No purchase orders yet.', supNoBills: 'No bills on file yet.',
    supDocsNote: 'Suppliers: a W-9 helps GrayCo pay you. Insurance certificates are not needed for material quotes.', crmVendor: 'CRM vendor (POs, bills)', likelyMatch: 'Likely match', linkIt: 'Link it',
    selectPerson: '— Select —', subsVisOn: 'Visible to subs', subsVisOff: 'Hidden from subs', subsVisHint: 'Subs and suppliers see this only when ticked. The invitation to bid, the solicitation and bid forms start hidden; plans, specs, addenda and scopes start shown.',
    draftBadge: 'Draft', draftHint: 'From the CRM Lead Inbox. Subcontractors cannot see it until you publish it.', publishDraft: 'Publish to bid portal', draftPublished: 'Published — subs can see it now.', draftNeedsDue: 'Add a bid due date first (Edit Job Details).',
    won: 'Won', lost: 'Lost',
    planArchive: 'Plan Archive', archivedPlans: 'Archived plans (won jobs)',
    permanent: 'PERMANENT',
    emailBidToOffice: 'Email Bid to Office',
    bidEmailPrepared: 'Bid email opened in your mail app.',
    signupWithInvite: 'You were invited to bid on:',
    // Bid results sharing
    bidResults: 'Bid Results',
    resultsSharing: 'Bid Results Sharing',
    resultsPrivate: 'Private', resultsPrivateHint: 'Subs never see how their bid ranked.',
    resultsRanks: 'Share Placement Only', resultsRanksHint: "Subs see their own place (e.g. '3rd'). No total count, no other amounts, no other names.",
    resultsFull: 'Share Placement + All Amounts', resultsFullHint: "Subs see their place (e.g. '2nd of 7') and the full ranked list of bid amounts. Company names still hidden.",
    yourPlacement: 'Your bid placement:',
    place: 'place', placeOf: 'of', totalBids: 'total bids',
    winningBid: 'Winning bid:',
    // Sub stats
    myStats: 'My Bid Stats', portalActivity: 'Your activity on the GrayCo portal',
    statsBidsSubmitted: 'Bids Submitted', statsBidsAccepted: 'Bids Accepted',
    statsBidsPending: 'Bids Pending', statsJobsWon: 'Jobs Won',
    statsWinRate: 'Win Rate', statsTotalValue: 'Total Won Value',
    statsNoData: 'Submit your first bid to start building your history.',
    // GrayCo's role on this project + trades sought
    grayCoRole: "GrayCo's Role on This Project",
    roleGC: 'General Contractor', roleSub: 'Subcontractor',
    roleGCHint: 'GrayCo is the GC — soliciting bids from all trades needed to build it out.',
    roleSubHint: "GrayCo is bidding as a sub — soliciting bids from other subs to help fulfill our scope.",
    tradesSought: 'Trades / Scope We Need Bids For',
    tradesSoughtHint: 'Example: "Drywall, framing, insulation" or "Roofing only — underlayment, sheet metal, cap sheet"',
    ourRoleOnJob: 'Our Role on This Project',
    weAreBidding: 'We are bidding:',
    // Trade-specific scopes
    tradeScopes: 'Trade-Specific Scopes',
    tradeScopesHint: 'Break scope out by trade when bidding several trades on one job. Optional — you can just use the master Scope field above if simpler.',
    addTradeScope: '+ Add Trade Scope',
    tradeName: 'Trade',
    tradeScopeText: 'Scope for this trade',
    removeTradeScope: 'Remove',
    tradeNamePlaceholder: 'e.g. Drywall, Framing, Roofing',
    tradeScopePlaceholder: 'What this trade covers on this specific project…',
    // Takeoff / measure tool
    measure: 'Measure & mark up',   // patch PLANMEASURE / PLANMARK
    takeoff: 'Takeoff',
    setScale: 'Set Scale',
    measureLine: 'Line', measureRect: 'Rectangle', measurePoly: 'Area (Polygon)',
    undo: 'Undo',
    clearAll: 'Clear All',
    scaleNotSet: 'Scale not set yet. Click "Set Scale", pick two points on a known dimension, then type its real length.',
    scaleSetPrompt: 'What is the real distance between those two points? (e.g. 10 or 10ft or 10\'6")',
    measurements: 'Measurements',
    noMeasurements: 'No measurements yet. Pick a tool and start clicking.',
    closeTakeoff: 'Close',
    takeoffMode: 'Mode',
    scaleSet: 'Scale set:',
    perPixel: 'per pixel',
    zoomIn: 'Zoom In', zoomOut: 'Zoom Out', zoomReset: 'Reset Zoom',
    prevPage: 'Prev', nextPage: 'Next', pageOf: 'of',
    layer: 'Layer', layers: 'Layers', addLayer: '+ Add Layer',
    label: 'Label', rename: 'Rename',
    shareWithGrayCo: 'Share with GrayCo',
    finishPolygon: 'Double-click or press Enter to close the shape',
    subTakeoffs: 'Subcontractor Takeoffs',
    noSubTakeoffs: 'No sub has shared takeoffs on this job yet.',
    viewTakeoff: 'View', readOnlyBanner: 'Read-only — viewing takeoffs shared by',
    // In-portal messaging (per-job thread)
    messages: 'Messages',
    messagesHint: 'Messages here go to the job’s PM, estimator and the office by e-mail, and they answer you right here.',
    typeMessage: 'Type a message…',
    sendMessage: 'Send',
    noMessages: 'No messages yet. Ask a question, request a walkthrough, or clarify scope.',
    messageFrom: 'from',
    unread: 'unread',
    graycoTeam: 'GrayCo Team',
    // Password change
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    passwordUpdated: 'Password updated. You\'re all set.',
    passwordMismatch: 'New passwords don\'t match.',
    passwordTooShort: 'Password must be at least 8 characters.',
    wrongCurrent: 'Current password is incorrect.',
    mustChangeTitle: 'Set your password',
    mustChangeHint: 'You\'re logged in with the default password. Please set a new one before continuing.',
    // Soft prompt after login when user still has default password
    suggestChangeTitle: 'Would you like to change your password?',
    suggestChangeHint: 'You\'re using a default password. For better security, pick your own. You can also keep the default for now and change it later from the header.',
    keepDefaultForNow: 'Keep default for now',
    suggestStrongPassword: '✨ Suggest a Strong Password',
    suggestedPasswordUsed: 'Suggested password filled in — write it down before saving.',
    // Expanded sub registration fields
    signupCompanyInfo: 'Company Information',
    signupContactInfo: 'Primary Contact',
    signupBusinessDetails: 'Business Details',
    signupOptionalInfo: 'Optional but Helpful',
    signupDocsInfo: 'Company Documents',
    openPlans: 'Open plans', linkNeed: 'Paste the share link.', linkBad: 'That is not a link.', linkAdded: 'Plan link added — subs see "Open plans ↗".', driveBig: 'Upload big file to Google Drive', linkOr: 'Or paste a Drive / Dropbox link', linkBig: 'Or paste a Drive / Dropbox link', linkLabelPh: 'Name (e.g. Full plan set)', linkAddBtn: 'Add plan link',
    svTitle: '✉️ Confirm your sign-up', svBody: 'We sent a link to {e} — tap it to confirm (it works for 24 hours). If you gave a cell number, GrayCo also texted you a 6-digit code.', svCodeLbl: 'Got the GrayCo text? Type the code:', svCodeBtn: 'Confirm with the code', svCodeNeed: 'Type the 6 digits from the text.', svCodeBad: 'That code is not right or has run out. Tap Resend for a new one, or use the link in the e-mail.', svDone: 'Confirmed — sign in.', svResend: 'Resend link', svResendBoth: 'Resend link + code', svSent: 'Sent — check your e-mail (and the spam folder).', svSentBoth: 'Sent — check your e-mail and your texts.',   /* patch LATECODE */
    lateBid: 'Late bid', lateBidOk: 'The bid due date has passed. Because you saved this job or started your bid before then (✋ I’m bidding, a draft, a question or request), you can still send or change your bid — GrayCo sees it marked ⏰ Late bid.', pastDueTab: '⏰ Past due', openTab: 'Open', jobNotFound: 'That job was not found.',   /* patch LATEBID */
    noDueDate: 'No due date', archivedJobs: 'Archived', showArchived: 'Show archived', hideArchived: 'Hide archived', archivedBadge: 'Archived',
    ppLater: 'I have it — will send later', ppUpload: 'Upload', ppExemptS: 'Exempt (sole proprietor)', ppLicOpt: 'License (optional)', cellPhone: 'Cell phone', crewSize: 'Crew size', tradesTap: 'Your trade(s) — tap all that fit', tradeOther: 'Other trade(s) — type them here', optional: 'optional',
    ppT: 'Your papers — optional', ppWhy: 'Upload these now for faster approval — a PDF or a phone photo is fine. With your W-9, general liability and workers’ comp on file, GrayCo can approve you and you can bid right away. No files handy? Tick “I have it — will send later”.',
    ppW9: 'W-9', ppGl: 'General liability certificate (COI)', ppWc: 'Workers’ comp certificate (COI)', ppExp: 'Expiration date', ppExempt: 'Exempt / sole proprietor — upload the TN workers’ comp exemption form instead',
    ppLic: 'Licenses', ppLicState: 'State', ppLicType: 'Type', ppLicNum: 'Number', ppLicAdd: '+ Add another license', ppExpNeed: 'Add the expiration date for: ', ppSaved: 'Your papers were uploaded.',
    /* patch COIREAD */ ppUpEx: 'Upload exemption', ppUpExHint: 'A state workers’ comp exemption (TN Construction Services Provider, AR / MS) or a sole-proprietor exemption', ppReading: 'Reading {f}…', ppReadOk: 'Read from your file', ppExpires: 'expires', ppChange: 'Change file', ppChosen: 'chosen',
    ppNoExp: 'We couldn’t find the expiration date on {f} — type it here.', ppNoRead: 'We couldn’t read {f} automatically — type the expiration date here.', ppBig: '{f} is too big to read here — type the expiration date.', ppNoType: 'We can’t read this kind of file automatically — type the expiration date.',
    ppBlankOk: 'Can’t find it? Leave it blank — GrayCo will check the paper.', ppFixIt: 'Wrong? Fix it here — your file is what GrayCo checks.', ppInsurer: 'Insurance company', ppPolicy: 'Policy number', ppExNum: 'Exemption number', ppState: 'State',
    ppMoved: '{f} is a workers’ comp exemption, not a general liability certificate — we put it under Workers’ comp. Pick your general liability certificate here, or choose “I have it — will send later”.',
    ppAsCoi: '{f} is a workers’ comp insurance certificate — we put it under 📎 Upload.', ppAsEx: '{f} is a workers’ comp exemption — we put it under 📎 Upload exemption.',
    ppAlso: 'Also on {f} — filled in for you', ppUndo: 'Not this — undo', ppExKind: { tn_csp: 'Construction Services Provider exemption', sole_prop: 'sole-proprietor exemption', non_coverage: 'certificate of non-coverage', exempt: 'exemption' },
    signupDocsHint: 'You can upload these now to speed things up, or add them later from My Documents. Note: W-9, General Liability, and Workers Comp are all REQUIRED before you can submit any bids.',
    legalCompanyName: 'Legal Company Name',
    legalCompanyNameHint: 'The exact name that appears on your W-9 and insurance certificates.',
    dbaName: 'DBA / Trade Name',
    dbaNameHint: 'If you do business under a different name, list it here.',
    businessAddress: 'Business Address',
    businessCity: 'City', businessState: 'State', businessZip: 'ZIP',
    website: 'Website',
    yearsInBusiness: 'Years in Business',
    numEmployees: 'Number of Employees',
    unionAffiliation: 'Union Affiliation',
    serviceArea: 'Service Area',
    serviceAreaHint: 'Cities, counties, or states where you take work.',
    licenseNumbers: 'License Numbers',
    licenseNumbersHint: 'e.g. "TN GC #12345, MS Electrical #67890" — separate multiple with commas.',
    einTaxId: 'EIN / Tax ID (last 4 digits only)',
    einTaxIdHint: 'For our records — never displayed to anyone else. Full EIN goes on your W-9.',
    contactTitle: 'Your Title / Role',
    tradesPerformed: 'Trades You Perform',
    tradesPerformedHint: 'Select all that apply. This helps us match you to relevant projects.',
    // Duplicate warning
    possibleDuplicate: 'Possible Match Found',
    possibleDuplicateHint: 'A company with similar info is already in our system:',
    continueAnyway: 'Yes, this is a NEW company — continue',
    imAlreadyRegistered: 'That\'s us — I already have an account',
    // Signup completion
    signupComplete: 'Account created! You can bid on public jobs immediately. Complete your documents to unlock all features.',
    // Scope/spec attachments
    scopeAttachments: 'Scope Documents',
    specAttachments: 'Specification Documents',
    attachDoc: 'Attach Document',
    orTypeScope: 'Or type scope below:',
    orTypeSpecs: 'Or type specifications below:',
    attachHint: 'Upload PDF, Word, or other reference documents.',
    // PO / project reference (for CRM handoff — see docs/CRM-INTEGRATION.md)
    poNumber: 'PO Number', poNumberHint: 'Filled in for you from the CRM when the job is saved: the CRM job\'s PO, or a new one the CRM\'s way. Nobody types one.',
    /* patch BIDPO */ poFromCrm: 'from the CRM', poFromCrmJob: 'from the CRM job', poAssigned: 'assigned the CRM\'s way — no CRM job yet; the CRM job made from it keeps this PO', poBidSite: 'given on the bid site — not linked to a CRM job',
    poPending: 'comes from the CRM when the job is saved', poAmbiguous: 'More than one CRM job could be this one — pick it so the PO is right:', poLinkTo: 'Link to CRM job', poChangeLink: 'Change link',
    poNoneOfThese: 'None of these — give it its own PO', poMatchAgain: 'Match again', poSearch: 'Search CRM jobs (name, address, PO)', poLinked: 'Linked to the CRM job', poPick: 'Use this one',
    poLinkedToast: 'Linked — PO', poHow: { link: 'linked', bidJobId: 'linked in the CRM', po: 'same PO', lead: 'made from its lead', address: 'same address', 'address+title': 'same address and title', 'title+city': 'same title and city' },
    swTitle: 'Site walk / pre-bid', swDate: 'Date', swTime: 'Time', swMandatory: 'Mandatory', swLocation: 'Location / notes', swFromCrm: 'From the CRM — saved here when you save', swNotice: 'Subs who can see this job get an update on the bid site; the e-mail waits for approval in the CRM.',
    projectId: 'CRM Project ID', projectIdHint: 'Optional. Fill in only if this bid ties to a project that already exists in the CRM.',
    projectRef: 'Project Ref',
    pmContact: 'PM Contact',
    callPM: 'Call', emailPM: 'Email',
    teamMembers: 'Team', editTeam: 'Edit Team Contact Info',
    title_field: 'Title', updateContact: 'Update Contact Info',
    contactSaved: 'Contact info saved.',
    bidsEmailedTo: 'Send bids and questions to:',
    selectPM: 'Select project manager…',
    callAboutJob: 'Call about this job',
    mySettings: 'My Documents',
    myWork: 'My Work & Pay',
    pendingBanner: 'Waiting for GrayCo approval. Your account is waiting for GrayCo to approve it. Meanwhile, upload your W-9 and insurance certificates here — it speeds up approval. Questions? Call 901-585-0944.',
    forgotPassword: 'Forgot password?',
    resetSent: 'If that e-mail has an account, a link to choose a new password is on its way. We send only a few a day, so use the newest one you got (check spam too). Nothing after 5 minutes? Call 901-585-0944.',
    loginEmail: 'Email',
    mwIntro: 'Your work with GrayCo, straight from our books: jobs you are on, invoices we have received from you and where each one stands, and what we have on file for your insurance and taxes.',
    mwNotLinked: 'Your company is not connected to GrayCo\'s records yet. Once the office links your account, your jobs, payments and 1099 information will show here. Call 901-585-0944 if you have already worked with us.',
    mwJobs: 'Jobs with GrayCo', mwNoJobs: 'No jobs on file with you yet.', mwSched: '📅 When I\'m working here (GrayCo Portal)',
    mwScopes: 'Scopes of work sent to you', mwAgreements: 'Subcontract agreements', mwAgrSigned: 'Signed', mwAgrNew: 'new',
    mwPay: 'Invoices & payments', mwNoPay: 'No invoices from you on file yet.',
    mwWaiting: 'Waiting for approval', mwApproved: 'Approved, not yet paid', mwPaidYear: 'Paid this year', mwPaidAll: 'Paid all time',
    mwInsurance: 'Insurance & papers on file', mwOkToPay: 'Everything GrayCo needs to pay you is on file.',
    mwNotOkToPay: 'Something GrayCo needs before paying you is missing or expired. Upload it under My Documents.',
    mwTax: '1099 information', mw1099Note: 'Totals of the payments GrayCo has recorded for your invoices, by year. GrayCo sends a 1099-NEC for each year that totals $600 or more. Your official 1099 comes from GrayCo by January 31.',
    mwRefresh: 'Refresh',
    companyDocs: 'Company Documents',
    uploadDoc: 'Upload Document', docType: 'Document Type',
    docLabel: 'Label / Description', expirationDate: 'Expiration Date (if any)',
    docExpired: 'EXPIRED', docExpiringSoon: 'Expires Soon', docRejected: 'REJECTED', docRejectedWhy: 'Rejected: {r} — please upload a new one',
    docCurrent: 'Current', docNoExp: 'No Expiration',
    docW9: 'W-9 Form', docInsGL: 'General Liability Insurance',
    docInsWC: 'Workers Comp Insurance', docInsAuto: 'Auto Insurance',
    docLicense: 'Contractor License', docOther: 'Other',
    docsRequired: 'Required to bid:',
    docsBidBlocked: 'You can send your bid now — GrayCo can approve it once your documents are current. Please update them in "My Documents".',   /* patch PLANDLHOT */
    docsMissing: 'Missing or expired required documents',
    viewSubDocs: 'View Documents', subDocuments: 'Subcontractor Documents',
    noDocsYet: 'No documents uploaded yet.',
    allCurrent: 'All documents are current.',
    daysUntilExp: 'days until expiration',
    /* patch BIDES */ weGC: "We're GC", weSub: "We're a Sub", poShort: "PO", dueOn: "Due", planOne: "plan", planMany: "plans",
    /* patch BIDES */ grayCoIsThe: "GrayCo is the", downloadBtn: "Download", openPdf: "Open", dlPdf: "⬇ Download",   /* patch PDFOPEN */
    /* patch BIDES */ andWord: "&",
    /* patch BIDES */ notesSaved: "Notes saved — subs see them now.", igRecent: "Recent invitees", igNoTrade: "No trade on file", igDnuNote: "in this group marked Do not use — not invited", igBlockedNote: "in this group are not subs (permit office / rental vendor) — not invited", igAlready: "already invited to this job", igNeedName: "Give the group a name.", igNoneSel: "Pick someone first.", igDeleted: "Group deleted (kept in the archive).", igInvited: "invited", igSuppliers: "suppliers", igSubs: "subs", igPick: "Pick several", igPickHint: "all subs, this job’s trades, ⭐ Preferred, recent invitees, your groups", igAllSup: "All suppliers", igAll: "All subs", igJobTrades: "This job’s trades", igPreferred: "Preferred", igClear: "Clear", igEdit: "Rename / edit", igEditHint: "Tick / untick below to add or remove, then", igDelete: "Delete group", igSearch: "Search name, e-mail, trade", igAnyTrade: "Every trade", igNoRecent: "Nobody invited to another bid job in the last 90 days.", igNobody: "Nobody with an e-mail here yet.", igInvitedL: "Invited", igSelected: "selected", igSaveAs: "Save as group", igInvite: "Invite", igConfirm: "Invite {n} {who}?", igConfirm2: "They each get the e-mail now.", igYes: "Yes, send", igDone: "Done", igSending: "Sending…", igSkipped: "Do not use — not sent", igFailed: "not sent (try again)", invRemoved: "Invite removed — the link no longer works.", invCleaned: "invites removed", invCleanBtn: "Remove invites that don’t match this job’s trades", invKeptNoTrade: "kept (no trade on file)", invCleanNone: "Every invite fits this job’s trades.", invCleanQ: "Remove {n} invites?", invCleanHint: "Their links stop working; the records are kept.", invRemove: "remove", no: "No", invArchivedN: "removed", invRemoveQ: "Remove?", invRemoveT: "Remove this invite (the link stops working)", ipAlready: "already invited / bid in on this job", ipBadMail: "Type a full e-mail address.", ipNoneNew: "Nobody new to add.", ipPickOrMail: "Pick someone from the list, or type a full e-mail address.", ipTypeFirst: "Type a company, person, trade or e-mail.", ipSkipped: "already invited — not sent again", ipFailed: "not sent", ipInvited: "invited", ipOnJob: "bid in — on the job", ipPicked: "on the list", ipNoMail: "no e-mail — add one", ipAdd: "Add", ipNoMailHint: "Used for this invite. To keep it, add it on the sub's card in the CRM's Subs.", ipPlaceholder: "Company, person, trade or e-mail", ipAddMail: "Add", ipLoading: "Loading the CRM's subs…", ipNoHit: "No sub matches — keep typing, or type their e-mail.", ipPeople: "people", ipTick: "tick who", ipCan: "to invite", ipSite: "Bid site", ipAllOf: "Invite all", ipSubsWord: "subs", ipWhoTrade: "Who would be invited —", ipTickWho: "tick who to invite", ipNoneTrade: "No subs with this trade in the CRM or on the bid site.", ipAddMailFor: "add an e-mail", ipAddTicked: "Add the ticked", ipAllCo: "All at this company", ipToInvite: "To invite", ipTapInvite: "tap Invite to e-mail them", ipCoOpt: "Company (optional)", ipRemove: "Remove",
  },
  es: {
    brBidding: '✋ Voy a ofertar', brNot: '🚫 No voy a ofertar', brYouBid: '✋ Usted dijo que va a ofertar', brYouNot: '🚫 Usted dijo que no va a ofertar', brAsk: '¿Va a ofertar este trabajo? Le recordamos 3 días antes de la fecha límite y el mismo día.', brChange: 'Cambiar', brOpen: 'Abrir', brDismiss: 'Descartar', brSaved: 'Guardado', brTitle: 'Recordatorios',   /* patch BIDREMIND2 */
    addEdit: '✎ Editar', addEditT: 'Editar adenda #', addEditSave: '💾 Guardar adenda #', addEditNotify: 'Enviar correo a los subcontratistas sobre el cambio (espera en ✅ Aprobaciones)', addEditDone: 'Adenda #{n} actualizada', addEditSame: 'No cambió nada', addEditDue: 'Cambiar la fecha límite (opcional) — ahora', addUpdated: 'Actualizada', addReack: 'Actualizada después de su confirmación — confirme otra vez', addHistory: 'Historial', addWas: 'Antes del cambio del', addRemoved: 'quitado', addStale: 'antes del cambio', nowDue: 'Ahora vence:',   /* patch ADDEDIT */
    addPost: 'Publicar adenda', addAsk: 'parece una adenda — publíquela en Adendas (no con los planos):', addNum: 'Adenda #', addTitle: 'Título', addDate: 'Fecha', addText: 'Qué cambió', addFiles: 'Archivos', addPick: '📎 Agregar archivos', addNewDue: 'Nueva fecha límite (opcional)', addNotify: 'Enviar correo a los subcontratistas que ven este trabajo (espera en ✅ Aprobaciones)', addSend: '📎 Publicar adenda #', addCancel: 'Cancelar', addPlain: 'No — es una hoja de planos, póngala con los planos', addNeed: 'Escriba qué cambia la adenda o adjunte sus archivos.', addDone: 'Adenda #{n} publicada', addHeld: ' — correo retenido (modo de captura)', addWaits: ' — el correo espera en ✅ Aprobaciones', badType: 'no se puede subir a un trabajo — use PDF, fotos, Word / Excel / PowerPoint, correo de Outlook (.msg / .eml), texto, DWG / DXF o un ZIP', tooBig: 'pesa más de 50 MB — agregue un 🔗 enlace (Drive / Dropbox)',   /* patch SUBFLOW */
    addenda: 'Adendas', addendumN: 'Adenda #', acknowledge: 'Acuso recibo de la adenda #', acknowledged: 'Recibo confirmado', dueChangedTo: 'La fecha límite cambió a', wasDue: 'antes',
    ackBy: 'Recibo confirmado por', notAckYet: 'Sin confirmar todavía', updatesFromGrayCo: 'Novedades de GrayCo', currentSet: 'VIGENTE', versionL: 'Versión', docPlans: 'Planos', docSpecs: 'Especificaciones', docRoom: 'Sala de planos', bidDocs: 'Documentos de licitación', planLinks: 'Enlaces a planos', openLink: 'Abrir enlace',
    questions: 'Preguntas', askQuestion: 'Hágale una pregunta a GrayCo', questionsDue: 'Preguntas hasta el', yourQuestion: 'Su pregunta', answerFromGrayCo: 'Respuesta de GrayCo', sendQuestion: 'Enviar pregunta',
    noQuestions: 'Todavía no hay preguntas.', answerPrivately: 'Responder en privado', answerAll: 'Responder a todos los licitantes', approveNotice: 'Aprobar y enviar a todos', noticeSent: 'Enviado a todos los licitantes',
    noticeWaiting: 'Respuesta para todos — esperando aprobación antes de enviarla', attachPlan: 'Adjuntar una foto o una página del plano marcada', waitingAnswer: 'Esperando la respuesta de GrayCo',
    publicQ: 'Compartida con todos los licitantes', privateQ: 'Privada', askedBy: 'Preguntó', qaHint: 'Las respuestas que GrayCo comparte con todos los licitantes aparecen aquí para todos, sin el nombre de quien preguntó.', questionSent: 'Pregunta enviada a GrayCo.',
    appName: 'Licitaciones GrayCo', appTag: 'bids.grayco-cs.com — trabajos para licitar', portalCard: 'Sus trabajos adjudicados, alcances, mensajes, fotos y pagos están en su Portal GrayCo:', portalOpen: 'Abrir portal.grayco-cs.com',
    bidsOff: 'Su acceso al sitio de licitaciones de GrayCo fue apagado. Su Portal GrayCo sigue funcionando. ¿Preguntas? Llame al 901-585-0944.', licenses: 'GrayCo Construction Services · TN #85034 BCB · AR #0486990627 · MS #27769',
    companyName: 'GrayCo',
    companyTag: 'Servicios de Construcción',
    login: 'Iniciar Sesión', logout: 'Cerrar Sesión', register: 'Solicitar Acceso',
    username: 'Usuario', password: 'Contraseña', email: 'Correo Electrónico',
    reconnecting: 'Reconectando con GrayCo…', reconnectNote: 'No podemos comunicarnos con GrayCo ahora. Usted sigue con su sesión iniciada — esta página lo sigue intentando sola. ¿Lo necesita ya? Llame a GrayCo 901-585-0944.', retryNow: 'Intentar ahora', signInEnded: 'Su sesión terminó. Inicie sesión otra vez.',   // patch SUBSESS
    fullName: 'Nombre Completo',
    phone: 'Teléfono', trades: 'Especialidades (separadas por coma)',
    submit: 'Enviar', cancel: 'Cancelar', save: 'Guardar', edit: 'Editar', delete: 'Eliminar',
    confirm: 'Confirmar', back: 'Atrás', view: 'Ver', close: 'Cerrar',
    needAccount: '¿No tiene cuenta?', haveAccount: '¿Ya tiene cuenta?',
    accountPending: 'Su cuenta está pendiente de aprobación. Un miembro del equipo de GrayCo revisará su solicitud.',
    svTitle: 'Revise su correo para confirmar', svCheck: 'Le enviamos un enlace — tóquelo para confirmar su correo (sirve por 24 horas). Luego entre aquí; GrayCo revisa su cuenta.', svResend: 'Reenviar el enlace', svResent: 'Enviado — revise su correo (y la carpeta de spam).',
    invalidLogin: 'El correo y la contraseña no coinciden. Toque el ojo para revisar la contraseña, o use "¿Olvidó su contraseña?" abajo.',
    pwTip: 'Toque el ojo para revisarla. Iniciará sesión con esta contraseña.',
    sendReset: 'Envíenme un enlace para cambiarla',
    requestSubmitted: '¡Solicitud enviada! Le notificaremos cuando sea aprobada.',
    jobs: 'Trabajos Abiertos', myBids: 'Mis Ofertas', allBids: 'Todas las Ofertas',
    pendingSubs: 'Aprobaciones Pendientes', approvedSubs: 'Subcontratistas Aprobados',
    addJob: 'Agregar Trabajo', adminLinks: 'Planos y Enlaces',
    settings: 'Configuración',
    projectTitle: 'Título del Proyecto', address: 'Dirección del Proyecto',
    bidDueDate: 'Fecha Límite de Oferta', scope: 'Alcance del Trabajo',
    specifications: 'Especificaciones', notes: 'Notas',
    plans: 'Planos y Documentos', uploadPlans: 'Subir Planos (PDF)', zipAll: '⬇ Todos los planos (ZIP)', zipBusy: 'Preparando el ZIP…', pastDueClosed: 'La fecha límite ya pasó — GrayCo no recibe ofertas ni cambios nuevos. Llame a GrayCo si necesita más tiempo.',   /* patch SUBFLOW */
    analyzeWithAI: 'Auto-Llenar desde los Planos (IA)',
    analyzing: 'Analizando los planos con IA…',
    downloadPlans: 'Descargar Planos',
    enterBid: 'Enviar Oferta', bidAmount: 'Oferta base ($)',
    bidAttachments: 'Otros archivos de la oferta (opcional)',
    bidAttachmentsHint: 'Un desglose, fotos, una carta de exclusiones…',
    bidScope: 'Alcance Incluido en la Oferta', bidNotes: 'Notas de la Oferta',
    bidSubmitted: 'Oferta enviada con éxito.',
    bidInc: 'Inclusiones (lo que incluye su precio)', bidExc: 'Exclusiones (lo que no incluye)',   /* patch BIDSITEOK */
    bidAmountNeed: 'Escriba el monto de su oferta — solo números, como 48,250 o 48250.00.', bidNotSent: 'Su oferta NO se envió. Revise su conexión y toque Enviar otra vez — lo que escribió sigue aquí.',
    docsNeed: 'Falta:', bidSending: 'Enviando…',
    yourBid: 'Su Oferta', noBidsYet: 'Aún no se han enviado ofertas.',
    open: 'Abierto', closed: 'Cerrado', awarded: 'Adjudicado',
    pending: 'Pendiente', approved: 'Aprobado',
    daysLeft: 'días restantes', dueToday: 'Vence Hoy', overdue: 'Vencido',
    addLink: 'Agregar Enlace', linkTitle: 'Título', linkUrl: 'URL', linkCategory: 'Categoría',
    linkNotes: 'Notas', adminOnly: 'Solo Administradores — no visible para subcontratistas',
    noJobs: 'No hay trabajos abiertos en este momento. Vuelva pronto.',
    noJobsAdmin: 'Aún no hay trabajos. Haga clic en "Agregar Trabajo" para crear el primero.',
    noPending: 'No hay solicitudes de aprobación pendientes.',
    noLinks: 'No hay enlaces guardados. Agregue URLs de planos y otros recursos.',
    aiHelpText: 'Suba primero los planos en PDF, luego haga clic en "Auto-Llenar desde los Planos" para leer automáticamente la dirección, el alcance y las especificaciones clave.',
    aiSuccess: 'Análisis de planos completo. Revise y edite los campos auto-llenados a continuación.',
    aiError: 'No se pudieron analizar los planos. Por favor complete los campos manualmente.',
    role: 'Rol', admin: 'Administrador', sub: 'Subcontratista',
    createdBy: 'Publicado por', createdOn: 'Publicado',
    bidsReceived: 'Ofertas Recibidas', viewBids: 'Ver Ofertas',
    welcome: 'Bienvenido', selectLanguage: 'Idioma',
    confirmDelete: '¿Está seguro de que desea eliminar esto?',
    fileTooLarge: 'El archivo es demasiado grande.',
    approve: 'Aprobar', deny: 'Rechazar',
    bid: 'Oferta', bids: 'Ofertas',
    chooseFile: 'Elegir archivos de planos (PDF, ZIP, DWG, imágenes)…',
    projectManager: 'Gerente de Proyecto',
    msgUsPortal: 'Escríbanos en el portal',
    estimator: 'Estimador',
    // Estimating
    estimating: 'Estimación', estimateBuilder: 'Constructor de Estimación',
    acceptBid: 'Aceptar Oferta', accepted: 'Aceptada', rejected: 'Rechazada',
    rejectBid: 'Rechazar', unacceptBid: 'Cancelar Aceptación',
    bidAccepted: 'Oferta aceptada y agregada a la estimación.',
    addToEstimate: 'Agregar a Estimación',
    lineItems: 'Partidas', tradeOrCategory: 'Especialidad / Categoría',
    direct: 'Costo Directo', directTotal: 'Costo Directo Total',
    overhead: 'Gastos Generales', overheadPct: 'Gastos Generales %',
    profit: 'Utilidad', profitPct: 'Utilidad %',
    contingency: 'Contingencia', contingencyPct: 'Contingencia %',
    bond: 'Fianza', bondPct: 'Fianza %',
    tax: 'Impuesto', taxPct: 'Impuesto %',
    finalEstimate: 'Estimación Final', grandTotal: 'Total General',
    margin: 'Margen', markup: 'Recargo',
    copyEstimate: 'Copiar Estimación', copyForGDrive: 'Copiar para Google Drive',
    copyTSV: 'Copiar como Hoja de Cálculo (TSV)',
    copySummary: 'Copiar Resumen',
    exportCSV: 'Exportar CSV',
    estimateNumber: 'Estimación #',
    addLineItem: 'Agregar Partida', addManualItem: '+ Agregar Manual',
    deleteItem: 'Eliminar',
    qty: 'Cant.', unit: 'Unidad', unitPrice: 'Precio Unit.', extended: 'Extendido',
    descrip: 'Descripción',
    noEstimates: 'Aún no hay estimaciones. Abra un trabajo y acepte ofertas para comenzar.',
    noBidsAcceptedYet: 'Aún no se han aceptado ofertas en este trabajo.',
    estimateNotes: 'Notas de Estimación',
    estimateStatus: 'Estado',
    statusDraft: 'Borrador', statusFinal: 'Final', statusSent: 'Enviada',
    markFinal: 'Marcar Final', markDraft: 'Marcar Borrador',
    copiedToClipboard: 'Copiado al portapapeles.',
    summary: 'Resumen',
    bidNumber: 'Oferta', subTotal: 'Subtotal',
    // Visibility, invites, won jobs, tracking
    visibility: 'Visibilidad', public: 'Público', private: 'Privado', bidFormLines: 'Ponga precio a cada línea que pide GrayCo', biddingClosed: 'Las ofertas están cerradas — GrayCo no recibe ofertas ni cambios nuevos.', dTitle: 'Detalles de la oferta', dProjectType: 'Tipo de proyecto', dOwnerGc: 'Ofertamos a', dSiteWalk: 'Visita / reunión previa', dMandatory: 'obligatoria', dStart: 'Inicio / duración', dRequirements: 'Requisitos', dAlternates: 'Alternativas', dUnitPrices: 'Precios unitarios', dContacts: 'Contactos', dEstimator: 'Estimador', dInstructions: 'Cómo ofertar', reqBond: 'Fianza', reqPrevailing: 'Salario prevaleciente / Davis-Bacon', reqPayroll: 'Nómina certificada', reqCoi: 'COI', reqLicenses: 'Licencias', dueEdit: 'Fecha límite', dueSave: 'Guardar', noDue: 'Sin fecha límite', yourTrade: 'Su oficio', tradeScopeFiles: 'Archivos del alcance de este oficio', attachHintAll: 'Cualquier archivo: PDF, Word, Excel, fotos, DWG, ZIP — de cualquier tamaño (los grandes suben por partes y siguen donde quedaron).', scopeWord: 'alcance', specsWord: 'Especificaciones', visToPublic: 'Clic para hacerlo público — todos los subcontratistas aprobados lo verán', visToPrivate: 'Clic para hacerlo privado — solo los invitados', visConfirmPublic: '¿Hacer este trabajo PÚBLICO? Todos los subcontratistas aprobados lo verán y podrán licitar.',
    publicHint: 'Todos los subcontratistas aprobados pueden ver este trabajo.',
    privateHint: 'Solo los subcontratistas invitados pueden ver este trabajo.',
    inviteSubs: 'Invitar Subs', inviteByEmail: 'Invitar por Email',
    inviteLink: 'Enlace de Invitación', copyInviteLink: 'Copiar Enlace',
    invitedSubs: 'Subs Invitados', enterEmails: 'Ingrese correos (separados por coma o línea nueva)',
    inviteSent: 'Invitación agregada — copie el enlace para compartir.',
    activity: 'Actividad', activityLog: 'Registro de Actividad',
    viewedAt: 'vio', downloadedAt: 'descargó',
    lastActivity: 'Última Actividad', noActivity: 'Sin actividad aún.',
    markWon: 'Marcar Ganado', markLost: 'Marcar Perdido', wonJob: 'GANADO', lostJob: 'PERDIDO',
    noPlansYet: 'Todavía no hay planos.', requestPlans: 'Pedir planos — quiero cotizar', plansNoneYet: 'GrayCo está preparando los planos — aparecerán aquí mismo. No necesita pedirlos; use el botón solo si quiere un aviso cuando estén publicados o necesita otra cosa.', plansSoon: '📐 Planos próximamente', noPlansStaff: 'Todavía no se han subido planos — agregue los planos (los subs ven "Planos próximamente").', plansNotePh: 'Nota para GrayCo (opcional) — por ejemplo su oficio o lo que necesita',
    spReqBtn: '📄 Pedir planos', spReqd: 'Pedido — el estimador pondrá los planos aquí', spPlanQ: 'Preguntas de planos y alcance', spEst: 'Estimador', spOffice: 'la oficina de GrayCo',   /* patch SUBPLANS */
    prBtn: '📩 Pedir planos / más información', prSmall: '📩 Pedir más información', prTitle: 'Pedir planos / más información', prWhat: '¿Qué necesita?', prPlans: 'Planos', prSpecs: 'Especificaciones', prSitewalk: 'Visita al sitio / acceso', prOther: 'Otro',
    prNotePh: 'Nota para GrayCo (opcional) — p. ej. qué hojas, su oficio, mejor hora para la visita', prFrom: 'De (su perfil)', prSend: 'Enviar pedido', prCancel: 'Cancelar', prPickOne: 'Marque lo que necesita.', prOtherNote: 'Escriba lo que necesita.',
    prSent: 'Pedido enviado — el gerente / estimador del trabajo le responderá.', prOpen: 'Pedido enviado {d}', prWaiting: 'El gerente / estimador de GrayCo lo tiene — le responderán aquí y por correo.', prPosted: 'Los planos ya están publicados — véalos abajo.',
    prAnswered: 'GrayCo contestó', prSentNote: 'GrayCo le envió lo que pidió', prAgain: '📩 Pedir otra cosa', prAdminTitle: '📩 Pedidos de planos / información', prAdminNone: 'Aún no hay pedidos.', prAdminOpen: 'abierto', prAdminClosed: 'cerrado', prAdminHow: 'Contéstelos en el CRM: 🏗 Bid portal → 📂 Manage → 💬 Q&A. Subir planos o un enlace aquí los cierra y avisa a cada subcontratista.',
    plansAsked: 'Pedido enviado — le avisaremos por correo cuando estén los planos.', plansAskedNote: 'Planos pedidos — le avisaremos por correo en cuanto estén.', plansReadyNote: 'Los planos ya están (le enviamos un correo).',
    plansRequestedBy: 'Planos pedidos por {n} subcontratista(s)', plansAllTold: 'todos avisados', uploadPlansZip: 'Subir planos, especificaciones o alcances', plansUploading: 'Subiendo…', plansZipHint: 'Cualquier archivo — PDF, Word, Excel, PowerPoint, fotos, DWG o un ZIP (se separa; las carpetas son categorías; un ZIP de más de 50 MB queda como un archivo) — de cualquier tamaño: los planos grandes suben por partes y siguen donde quedaron. Cada archivo se ordena por oficio.',
    plansUploaded: '{n} plano(s) agregados.', plansTold: '{n} subcontratista(s) avisados.', plansSkipped: 'no incluidos',
    acctTypeQ: 'Me registro como', acctSub: 'Subcontratista (mano de obra)', acctSupplier: 'Proveedor (materiales)', supplierL: 'Proveedor',
    materialsTap: 'Materiales que suministra — toque todos los que apliquen', myQuotes: 'Mis cotizaciones', approvedSuppliers: 'Proveedores', materialList: 'Materiales a cotizar',
    suppliersCanQuote: 'Los proveedores pueden cotizar (materiales)', suppliersHint: 'Los proveedores aprobados ven este trabajo, sus planos y la lista de materiales, y envían una cotización. Nunca ven alcances ni ofertas de mano de obra.',
    /* patch BIDSITE3 */ bidMail: 'Correos del sitio', bidMailHint: 'Los correos que el sitio envía a subcontratistas y proveedores. Cada uno tiene su interruptor. Salen también en modo de captura de datos (no son correos a clientes); nunca un precio.', bidMailSaved: 'Guardado', inviteAs: 'Invitar a un', inviteSub: 'Subcontratista', inviteSupplier: 'Proveedor', inviteMailed: 'Invitación enviada por correo', inviteNotMailed: 'Invitación agregada (el correo de invitación está apagado) — copie el enlace.', inviteSend: 'Invitar', inviteCompany: 'Empresa (escriba para buscar)', inviteHint2: 'Recibe al instante el correo "GrayCo le invitó a ofertar" con su enlace para entrar (o para crear su cuenta, aprobada para este trabajo).', mailedL: 'enviado', showSupMat: 'Mostrar a los subs los materiales de los proveedores durante la licitación', showSupMatHint: 'Los subs verán los materiales, especificaciones y cantidades de los proveedores (nunca un precio). Cuando el trabajo se GANA los ven de todos modos.', supMat: 'Materiales de proveedores (sin precios)', specL: 'Especificación / modelo', mqDocs: 'Sus archivos, especificaciones y cotizaciones', mqDocsHint: 'Adjunte su cotización en PDF u hojas técnicas — cualquier archivo de hasta 50 MB.', matListSub: 'Materiales de este trabajo', reqMat: 'Pedir más materiales', reqItem: 'Material', reqQty: 'Cantidad', reqUnit: 'Unidad', reqReason: '¿Por qué se necesita?', reqSend: 'Enviar la solicitud', reqSent: 'Solicitud enviada al PM del trabajo', reqMine: 'Sus solicitudes de materiales', reqStatus: { pending: 'Esperando al PM', approved: 'Aprobada', declined: 'Rechazada' }, reqNone: 'Sin solicitudes todavía.',
    mqTitle: 'Cotización de materiales', mqEnter: 'Enviar una cotización de materiales', mqDesc: 'Artículo', mqQty: 'Cant.', mqUnit: 'Unidad', mqPrice: 'Precio unitario', mqAddLine: '+ Agregar línea',
    mqLead: 'Tiempo de entrega', mqValid: 'Válida hasta', mqNotes: 'Notas', mqTax: 'Impuesto', mqFreight: 'Flete / entrega', mqSubtotal: 'Subtotal', mqTotal: 'Total',
    mqSubmit: 'Enviar cotización', mqUpdate: 'Actualizar cotización', mqSent: 'Cotización enviada a GrayCo.', mqNeedLine: 'Agregue al menos un artículo con descripción.',
    mqStatus: { submitted: 'Enviada — GrayCo la está revisando', accepted: 'Aceptada', declined: 'No seleccionada', partial: 'Aceptada en parte' }, mqClosed: 'Este trabajo no recibe cotizaciones de materiales ahora.',
    mqAdminTitle: 'Cotizaciones de materiales (proveedores)', mqNone: 'Aún no hay cotizaciones.', mqAccept: 'Aceptar', mqDecline: 'Rechazar', mqReopen: 'Deshacer', mqNoJobs: 'No hay trabajos abiertos para cotizar materiales ahora.',
    supWorkTitle: 'Mis pedidos y facturas con GrayCo', supNotLinked: 'GrayCo aún no ha vinculado su cuenta a su registro de proveedor. Cuando lo haga, sus órdenes de compra y facturas aparecerán aquí.',
    supPos: 'Órdenes de compra', supBills: 'Facturas', supJobs: 'Trabajos', supOpen: 'Facturas abiertas', supPaidYr: 'Pagado este año', supNoPos: 'Aún no hay órdenes de compra.', supNoBills: 'Aún no hay facturas.',
    supDocsNote: 'Proveedores: un W-9 ayuda a GrayCo a pagarle. No se necesitan certificados de seguro para cotizar materiales.', crmVendor: 'Proveedor en el CRM (órdenes, facturas)', likelyMatch: 'Posible coincidencia', linkIt: 'Vincular',
    selectPerson: '— Elegir —', subsVisOn: 'Visible para subs', subsVisOff: 'Oculto para subs', subsVisHint: 'Los subs y proveedores lo ven solo si está marcado. La invitación a licitar, la convocatoria y los formularios de oferta empiezan ocultos; planos, especificaciones, adendas y alcances, visibles.',
    draftBadge: 'Borrador', draftHint: 'Del buzón de oportunidades del CRM. Los subcontratistas no lo ven hasta que usted lo publique.', publishDraft: 'Publicar en el portal de licitaciones', draftPublished: 'Publicado — los subcontratistas ya lo ven.', draftNeedsDue: 'Primero ponga la fecha límite (Editar trabajo).',
    won: 'Ganado', lost: 'Perdido',
    planArchive: 'Archivo de Planos', archivedPlans: 'Planos archivados (trabajos ganados)',
    permanent: 'PERMANENTE',
    emailBidToOffice: 'Enviar Oferta a la Oficina',
    bidEmailPrepared: 'Correo de oferta abierto en su aplicación de correo.',
    signupWithInvite: 'Fue invitado a ofertar en:',
    bidResults: 'Resultados de Ofertas',
    resultsSharing: 'Compartir Resultados',
    resultsPrivate: 'Privado', resultsPrivateHint: 'Los subs nunca ven cómo se clasificó su oferta.',
    resultsRanks: 'Solo Posición', resultsRanksHint: "Los subs ven solo su lugar (ej. '3er'). Sin conteo total, sin otros montos, sin otros nombres.",
    resultsFull: 'Posición + Montos', resultsFullHint: "Los subs ven su lugar (ej. '2 de 7') y la lista ordenada completa de montos. Nombres de compañías siguen ocultos.",
    yourPlacement: 'Su posición:',
    place: 'lugar', placeOf: 'de', totalBids: 'ofertas totales',
    winningBid: 'Oferta ganadora:',
    myStats: 'Mis Estadísticas', portalActivity: 'Su actividad en el portal de GrayCo',
    statsBidsSubmitted: 'Ofertas Enviadas', statsBidsAccepted: 'Ofertas Aceptadas',
    statsBidsPending: 'Ofertas Pendientes', statsJobsWon: 'Trabajos Ganados',
    statsWinRate: 'Tasa de Éxito', statsTotalValue: 'Valor Total Ganado',
    statsNoData: 'Envíe su primera oferta para comenzar su historial.',
    grayCoRole: 'Rol de GrayCo en Este Proyecto',
    roleGC: 'Contratista General', roleSub: 'Subcontratista',
    roleGCHint: 'GrayCo es el GC — solicitando ofertas de todas las especialidades necesarias.',
    roleSubHint: 'GrayCo está ofertando como sub — solicitando ofertas de otros subs.',
    tradesSought: 'Especialidades / Alcance Que Buscamos',
    tradesSoughtHint: 'Ejemplo: "Tabla roca, estructura, aislamiento" o "Solo techado — impermeabilizante, lámina, cubierta"',
    ourRoleOnJob: 'Nuestro Rol en Este Proyecto',
    weAreBidding: 'Estamos ofertando:',
    tradeScopes: 'Alcances por Especialidad',
    tradeScopesHint: 'Divida el alcance por especialidad si oferta varias en un trabajo. Opcional.',
    addTradeScope: '+ Agregar Alcance',
    tradeName: 'Especialidad',
    tradeScopeText: 'Alcance para esta especialidad',
    removeTradeScope: 'Eliminar',
    tradeNamePlaceholder: 'ej. Tabla Roca, Estructura, Techado',
    tradeScopePlaceholder: 'Qué cubre esta especialidad en este proyecto…',
    measure: 'Medir y marcar', takeoff: 'Medición',
    setScale: 'Configurar Escala',
    undo: 'Deshacer', clearAll: 'Borrar Todo',
    scaleNotSet: 'Escala no configurada. Haga clic en "Configurar Escala", elija dos puntos y escriba la distancia real.',
    scaleSetPrompt: '¿Cuál es la distancia real entre esos dos puntos? (ej. 10 o 10ft)',
    measurements: 'Mediciones', noMeasurements: 'Sin mediciones aún.',
    closeTakeoff: 'Cerrar', takeoffMode: 'Modo',
    scaleSet: 'Escala:', perPixel: 'por píxel',
    // Takeoff extras (multi-page, zoom, layers, sharing)
    measureLine: 'Línea', measureRect: 'Rectángulo', measurePoly: 'Área (Polígono)',
    zoomIn: 'Acercar', zoomOut: 'Alejar', zoomReset: 'Restablecer Zoom',
    prevPage: 'Anterior', nextPage: 'Siguiente', pageOf: 'de',
    layer: 'Capa', layers: 'Capas', addLayer: '+ Agregar Capa',
    label: 'Etiqueta', rename: 'Renombrar',
    shareWithGrayCo: 'Compartir con GrayCo',
    finishPolygon: 'Doble clic o presione Enter para cerrar la forma',
    subTakeoffs: 'Mediciones de Subcontratistas',
    noSubTakeoffs: 'Ningún sub ha compartido mediciones en este trabajo aún.',
    viewTakeoff: 'Ver', readOnlyBanner: 'Solo lectura — viendo mediciones compartidas por',
    messages: 'Mensajes',
    messagesHint: 'Los mensajes llegan por correo al PM, al estimador y a la oficina del trabajo, y le contestan aquí mismo.',
    typeMessage: 'Escriba un mensaje…',
    sendMessage: 'Enviar',
    noMessages: 'Aún no hay mensajes. Pregunte, pida una visita o aclare el alcance.',
    messageFrom: 'de', unread: 'no leído',
    graycoTeam: 'Equipo GrayCo',
    changePassword: 'Cambiar Contraseña',
    currentPassword: 'Contraseña Actual',
    newPassword: 'Nueva Contraseña',
    confirmPassword: 'Confirmar Nueva Contraseña',
    passwordUpdated: 'Contraseña actualizada.',
    passwordMismatch: 'Las contraseñas no coinciden.',
    passwordTooShort: 'La contraseña debe tener al menos 8 caracteres.',
    wrongCurrent: 'La contraseña actual es incorrecta.',
    mustChangeTitle: 'Establezca su contraseña',
    mustChangeHint: 'Inició sesión con la contraseña predeterminada. Establezca una nueva antes de continuar.',
    suggestChangeTitle: '¿Desea cambiar su contraseña?',
    suggestChangeHint: 'Está usando la contraseña predeterminada. Para mayor seguridad, elija la suya. También puede mantener la predeterminada por ahora y cambiarla luego desde el encabezado.',
    keepDefaultForNow: 'Mantener por ahora',
    suggestStrongPassword: '✨ Sugerir Contraseña Fuerte',
    suggestedPasswordUsed: 'Contraseña sugerida completada — anótela antes de guardar.',
    signupCompanyInfo: 'Información de la Compañía',
    signupContactInfo: 'Contacto Principal',
    signupBusinessDetails: 'Detalles del Negocio',
    signupOptionalInfo: 'Opcional pero Útil',
    signupDocsInfo: 'Documentos de la Compañía',
    openPlans: 'Abrir planos', linkNeed: 'Pegue el enlace.', linkBad: 'Eso no es un enlace.', linkAdded: 'Enlace agregado — los subcontratistas ven "Abrir planos ↗".', driveBig: 'Subir archivo grande a Google Drive', linkOr: 'O pegue un enlace de Drive / Dropbox', linkBig: 'O pegue un enlace de Drive / Dropbox', linkLabelPh: 'Nombre (p. ej. Juego completo)', linkAddBtn: 'Agregar enlace',
    svTitle: '✉️ Confirme su registro', svBody: 'Le enviamos un enlace a {e} — tóquelo para confirmar (sirve por 24 horas). Si dio un número de celular, GrayCo también le mandó un código de 6 dígitos por texto.', svCodeLbl: '¿Recibió el texto de GrayCo? Escriba el código:', svCodeBtn: 'Confirmar con el código', svCodeNeed: 'Escriba los 6 dígitos del texto.', svCodeBad: 'Ese código no es correcto o ya venció. Toque Reenviar para uno nuevo, o use el enlace del correo.', svDone: 'Confirmado — inicie sesión.', svResend: 'Reenviar el enlace', svResendBoth: 'Reenviar enlace + código', svSent: 'Enviado — revise su correo (y la carpeta de spam).', svSentBoth: 'Enviado — revise su correo y sus textos.',   /* patch LATECODE */
    lateBid: 'Oferta tardía', lateBidOk: 'La fecha límite ya pasó. Como usted guardó este trabajo o empezó su oferta antes (✋ Voy a ofertar, un borrador, una pregunta o solicitud), todavía puede enviar o cambiar su oferta — GrayCo la ve marcada ⏰ Oferta tardía.', pastDueTab: '⏰ Vencidos', openTab: 'Abiertos', jobNotFound: 'No se encontró ese trabajo.',   /* patch LATEBID */
    noDueDate: 'Sin fecha límite', archivedJobs: 'Archivados', showArchived: 'Ver archivados', hideArchived: 'Ocultar archivados', archivedBadge: 'Archivado',
    ppLater: 'Lo tengo — lo envío después', ppUpload: 'Subir', ppExemptS: 'Exento (propietario único)', ppLicOpt: 'Licencia (opcional)', cellPhone: 'Celular', crewSize: 'Cuadrilla', tradesTap: 'Su(s) oficio(s) — toque todos los que hace', tradeOther: 'Otro(s) oficio(s) — escríbalos aquí', optional: 'opcional',
    ppT: 'Sus documentos — opcional', ppWhy: 'Súbalos ahora para una aprobación más rápida. Con el W-9, el seguro de responsabilidad general y el de compensación de trabajadores, GrayCo puede aprobarlo y usted puede licitar de inmediato. También puede agregarlos después en Mis Documentos.',
    ppW9: 'W-9', ppGl: 'Certificado de responsabilidad general (COI)', ppWc: 'Certificado de compensación de trabajadores (COI)', ppExp: 'Fecha de vencimiento', ppExempt: 'Exento / propietario único — suba el formulario de exención de TN',
    ppLic: 'Licencias', ppLicState: 'Estado', ppLicType: 'Tipo', ppLicNum: 'Número', ppLicAdd: '+ Agregar otra licencia', ppExpNeed: 'Agregue la fecha de vencimiento de: ', ppSaved: 'Sus documentos se subieron.',
    /* patch COIREAD */ ppUpEx: 'Subir exención', ppUpExHint: 'Una exención estatal de compensación al trabajador (TN Construction Services Provider, AR / MS) o de propietario único', ppReading: 'Leyendo {f}…', ppReadOk: 'Leído de su archivo', ppExpires: 'vence', ppChange: 'Cambiar archivo', ppChosen: 'elegido',
    ppNoExp: 'No encontramos la fecha de vencimiento en {f} — escríbala aquí.', ppNoRead: 'No pudimos leer {f} automáticamente — escriba la fecha de vencimiento aquí.', ppBig: '{f} es muy grande para leerlo aquí — escriba la fecha de vencimiento.', ppNoType: 'No podemos leer este tipo de archivo automáticamente — escriba la fecha de vencimiento.',
    ppBlankOk: '¿No la encuentra? Déjela en blanco — GrayCo revisará el documento.', ppFixIt: '¿Algo mal? Corríjalo aquí — GrayCo revisa su archivo.', ppInsurer: 'Compañía de seguros', ppPolicy: 'Número de póliza', ppExNum: 'Número de exención', ppState: 'Estado',
    ppMoved: '{f} es una exención de compensación al trabajador, no un certificado de responsabilidad general — lo pusimos en Compensación al trabajador. Elija aquí su certificado de responsabilidad general, o “Lo tengo — lo envío después”.',
    ppAsCoi: '{f} es un certificado de seguro de compensación al trabajador — lo pusimos en 📎 Subir.', ppAsEx: '{f} es una exención de compensación al trabajador — la pusimos en 📎 Subir exención.',
    ppAlso: 'También en {f} — lo llenamos por usted', ppUndo: 'No es esto — deshacer', ppExKind: { tn_csp: 'exención Construction Services Provider', sole_prop: 'exención de propietario único', non_coverage: 'certificado de no cobertura', exempt: 'exención' },
    signupDocsHint: 'Puede subirlos ahora o después desde Mis Documentos. Nota: W-9, Responsabilidad General y Compensación Laboral son REQUERIDOS antes de ofertar.',
    legalCompanyName: 'Razón Social',
    legalCompanyNameHint: 'El nombre exacto que aparece en su W-9 y certificados de seguro.',
    dbaName: 'Nombre Comercial (DBA)',
    dbaNameHint: 'Si opera bajo otro nombre, indíquelo aquí.',
    businessAddress: 'Dirección Comercial',
    businessCity: 'Ciudad', businessState: 'Estado', businessZip: 'Código Postal',
    website: 'Sitio Web',
    yearsInBusiness: 'Años en el Negocio',
    numEmployees: 'Número de Empleados',
    unionAffiliation: 'Afiliación Sindical',
    serviceArea: 'Área de Servicio',
    serviceAreaHint: 'Ciudades, condados o estados donde trabaja.',
    licenseNumbers: 'Números de Licencia',
    licenseNumbersHint: 'ej. "TN GC #12345, MS Electrical #67890"',
    einTaxId: 'EIN / ID Fiscal (últimos 4 dígitos)',
    einTaxIdHint: 'Para nuestros registros — nunca se muestra a terceros.',
    contactTitle: 'Su Título / Rol',
    tradesPerformed: 'Especialidades que Realiza',
    tradesPerformedHint: 'Seleccione todas las que apliquen.',
    possibleDuplicate: 'Posible Coincidencia Encontrada',
    possibleDuplicateHint: 'Una compañía con información similar ya está en nuestro sistema:',
    continueAnyway: 'Sí, es una compañía NUEVA — continuar',
    imAlreadyRegistered: 'Somos nosotros — ya tengo cuenta',
    signupComplete: '¡Cuenta creada! Puede ofertar en trabajos públicos inmediatamente. Complete sus documentos para desbloquear todas las funciones.',
    // Scope/spec attachments
    scopeAttachments: 'Documentos de Alcance',
    specAttachments: 'Documentos de Especificaciones',
    attachDoc: 'Adjuntar Documento',
    orTypeScope: 'O escriba el alcance abajo:',
    orTypeSpecs: 'O escriba las especificaciones abajo:',
    attachHint: 'Suba PDF, Word u otros documentos de referencia.',
    poNumber: 'Número de PO', poNumberHint: 'Se llena desde el CRM al guardar el trabajo: el PO del trabajo en el CRM, o uno nuevo como lo hace el CRM. Nadie lo escribe.',
    /* patch BIDPO */ poFromCrm: 'del CRM', poFromCrmJob: 'del trabajo en el CRM', poAssigned: 'asignado como lo hace el CRM — aún no hay trabajo en el CRM; el trabajo que se cree conserva este PO', poBidSite: 'dado en el sitio de ofertas — sin vínculo a un trabajo del CRM',
    poPending: 'viene del CRM al guardar el trabajo', poAmbiguous: 'Más de un trabajo del CRM podría ser este — escoja cuál para que el PO sea el correcto:', poLinkTo: 'Vincular a trabajo del CRM', poChangeLink: 'Cambiar vínculo',
    poNoneOfThese: 'Ninguno — darle su propio PO', poMatchAgain: 'Buscar de nuevo', poSearch: 'Buscar trabajos del CRM (nombre, dirección, PO)', poLinked: 'Vinculado al trabajo del CRM', poPick: 'Usar este',
    poLinkedToast: 'Vinculado — PO', poHow: { link: 'vinculado', bidJobId: 'vinculado en el CRM', po: 'mismo PO', lead: 'creado de su lead', address: 'misma dirección', 'address+title': 'misma dirección y título', 'title+city': 'mismo título y ciudad' },
    swTitle: 'Visita al sitio / pre-oferta', swDate: 'Fecha', swTime: 'Hora', swMandatory: 'Obligatoria', swLocation: 'Lugar / notas', swFromCrm: 'Del CRM — se guarda aquí al guardar', swNotice: 'Los subcontratistas que ven este trabajo reciben un aviso en el sitio; el correo espera aprobación en el CRM.',
    projectId: 'ID de Proyecto CRM', projectIdHint: 'Opcional. Complete solo si esta oferta se vincula a un proyecto ya existente en el CRM.',
    projectRef: 'Ref Proyecto',
    pmContact: 'Contacto del Gerente',
    callPM: 'Llamar', emailPM: 'Email',
    teamMembers: 'Equipo', editTeam: 'Editar Información de Contacto del Equipo',
    title_field: 'Cargo', updateContact: 'Actualizar Información de Contacto',
    contactSaved: 'Información de contacto guardada.',
    bidsEmailedTo: 'Envíe ofertas y preguntas a:',
    selectPM: 'Seleccionar gerente de proyecto…',
    callAboutJob: 'Llamar sobre este trabajo',
    mySettings: 'Mis Documentos',
    myWork: 'Mi Trabajo y Pagos',
    pendingBanner: 'Esperando la aprobación de GrayCo. Su cuenta está esperando la aprobación de GrayCo. Mientras tanto, suba aquí su W-9 y certificados de seguro — así se aprueba más rápido. ¿Preguntas? Llame al 901-585-0944.',
    forgotPassword: '¿Olvidó su contraseña?',
    resetSent: 'Si ese correo tiene una cuenta, va en camino un enlace para elegir una nueva contraseña. Solo enviamos unos pocos al día: use el más nuevo (revise también el spam). ¿Nada en 5 minutos? Llame al 901-585-0944.',
    loginEmail: 'Correo electrónico',
    mwIntro: 'Su trabajo con GrayCo, tomado de nuestros registros: los trabajos en los que está, las facturas que hemos recibido de usted y su estado, y lo que tenemos archivado de su seguro e impuestos.',
    mwNotLinked: 'Su compañía todavía no está conectada a los registros de GrayCo. Cuando la oficina vincule su cuenta, aquí verá sus trabajos, pagos e información del 1099. Llame al 901-585-0944 si ya ha trabajado con nosotros.',
    mwJobs: 'Trabajos con GrayCo', mwNoJobs: 'Todavía no hay trabajos registrados con usted.', mwSched: '📅 Cuándo trabajo aquí (Portal GrayCo)',
    mwScopes: 'Alcances de trabajo enviados', mwAgreements: 'Contratos de subcontratista', mwAgrSigned: 'Firmado', mwAgrNew: 'nuevo',
    mwPay: 'Facturas y pagos', mwNoPay: 'Todavía no hay facturas suyas registradas.',
    mwWaiting: 'Esperando aprobación', mwApproved: 'Aprobado, sin pagar', mwPaidYear: 'Pagado este año', mwPaidAll: 'Pagado en total',
    mwInsurance: 'Seguros y documentos archivados', mwOkToPay: 'GrayCo tiene todo lo necesario para pagarle.',
    mwNotOkToPay: 'Falta o venció algo que GrayCo necesita antes de pagarle. Súbalo en Mis Documentos.',
    mwTax: 'Información del 1099', mw1099Note: 'Totales de los pagos que GrayCo ha registrado por sus facturas, por año. GrayCo envía un 1099-NEC por cada año que sume $600 o más. Su 1099 oficial llega de GrayCo antes del 31 de enero.',
    mwRefresh: 'Actualizar',
    companyDocs: 'Documentos de la Compañía',
    uploadDoc: 'Subir Documento', docType: 'Tipo de Documento',
    docLabel: 'Etiqueta / Descripción', expirationDate: 'Fecha de Vencimiento (si aplica)',
    docExpired: 'VENCIDO', docExpiringSoon: 'Vence Pronto', docRejected: 'RECHAZADO', docRejectedWhy: 'Rechazado: {r} — por favor suba uno nuevo',
    docCurrent: 'Vigente', docNoExp: 'Sin Vencimiento',
    docW9: 'Formulario W-9', docInsGL: 'Seguro de Responsabilidad General',
    docInsWC: 'Seguro de Compensación Laboral', docInsAuto: 'Seguro de Auto',
    docLicense: 'Licencia de Contratista', docOther: 'Otro',
    docsRequired: 'Requerido para ofertar:',
    docsBidBlocked: 'Puede enviar su oferta ya — GrayCo puede aprobarla cuando sus documentos estén vigentes. Por favor actualícelos en "Mis Documentos".',
    docsMissing: 'Documentos requeridos faltantes o vencidos',
    viewSubDocs: 'Ver Documentos', subDocuments: 'Documentos del Subcontratista',
    noDocsYet: 'Aún no hay documentos subidos.',
    allCurrent: 'Todos los documentos están vigentes.',
    daysUntilExp: 'días hasta el vencimiento',
    /* patch BIDES */ weGC: "Somos el GC", weSub: "Somos sub", poShort: "OC", dueOn: "Vence", planOne: "plano", planMany: "planos",
    /* patch BIDES */ grayCoIsThe: "GrayCo es el", downloadBtn: "Descargar", openPdf: "Abrir", dlPdf: "⬇ Descargar",   /* patch PDFOPEN */
    /* patch BIDES */ andWord: "y",
    /* patch BIDES */ notesSaved: "Notas guardadas — los subs ya las ven.", igRecent: "Invitados recientes", igNoTrade: "Sin oficio registrado", igDnuNote: "en este grupo marcados No usar — no invitados", igBlockedNote: "en este grupo no son subs (oficina de permisos / renta de equipo) — no invitados", igAlready: "ya invitados a este trabajo", igNeedName: "Póngale nombre al grupo.", igNoneSel: "Primero elija a alguien.", igDeleted: "Grupo eliminado (guardado en el archivo).", igInvited: "invitados", igSuppliers: "proveedores", igSubs: "subs", igPick: "Elegir varios", igPickHint: "todos los subs, los oficios de este trabajo, ⭐ Preferidos, invitados recientes, sus grupos", igAllSup: "Todos los proveedores", igAll: "Todos los subs", igJobTrades: "Oficios de este trabajo", igPreferred: "Preferidos", igClear: "Limpiar", igEdit: "Renombrar / editar", igEditHint: "Marque / desmarque abajo para agregar o quitar, luego", igDelete: "Eliminar grupo", igSearch: "Buscar nombre, e-mail, oficio", igAnyTrade: "Todos los oficios", igNoRecent: "Nadie invitado a otro trabajo en los últimos 90 días.", igNobody: "Todavía no hay nadie con e-mail aquí.", igInvitedL: "Invitado", igSelected: "seleccionados", igSaveAs: "Guardar como grupo", igInvite: "Invitar", igConfirm: "¿Invitar a {n} {who}?", igConfirm2: "Cada uno recibe el e-mail ahora.", igYes: "Sí, enviar", igDone: "Listo", igSending: "Enviando…", igSkipped: "No usar — no enviado", igFailed: "no enviado (intente de nuevo)", invRemoved: "Invitación eliminada — el enlace ya no funciona.", invCleaned: "invitaciones eliminadas", invCleanBtn: "Quitar invitaciones que no coinciden con los oficios de este trabajo", invKeptNoTrade: "conservadas (sin oficio registrado)", invCleanNone: "Todas las invitaciones coinciden con los oficios de este trabajo.", invCleanQ: "¿Quitar {n} invitaciones?", invCleanHint: "Sus enlaces dejan de funcionar; los registros se guardan.", invRemove: "quitar", no: "No", invArchivedN: "eliminadas", invRemoveQ: "¿Quitar?", invRemoveT: "Quitar esta invitación (el enlace deja de funcionar)", ipAlready: "ya invitado / ya ofertó en este trabajo", ipBadMail: "Escriba un e-mail completo.", ipNoneNew: "No hay nadie nuevo que agregar.", ipPickOrMail: "Elija a alguien de la lista o escriba un e-mail completo.", ipTypeFirst: "Escriba una compañía, persona, oficio o e-mail.", ipSkipped: "ya invitado — no se envió de nuevo", ipFailed: "no enviado", ipInvited: "invitado", ipOnJob: "ya ofertó — en el trabajo", ipPicked: "en la lista", ipNoMail: "sin e-mail — agregue uno", ipAdd: "Agregar", ipNoMailHint: "Se usa para esta invitación. Para guardarlo, agréguelo en la ficha del sub en Subs del CRM.", ipPlaceholder: "Compañía, persona, oficio o e-mail", ipAddMail: "Agregar", ipLoading: "Cargando los subs del CRM…", ipNoHit: "Ningún sub coincide — siga escribiendo o escriba su e-mail.", ipPeople: "personas", ipTick: "marque a quién", ipCan: "invitar", ipSite: "Sitio de licitaciones", ipAllOf: "Invitar a todos los de", ipSubsWord: "(subs)", ipWhoTrade: "A quiénes se invitaría —", ipTickWho: "marque a quién invitar", ipNoneTrade: "No hay subs de este oficio en el CRM ni en el sitio de licitaciones.", ipAddMailFor: "agregue un e-mail", ipAddTicked: "Agregar los marcados", ipAllCo: "Todos en esta compañía", ipToInvite: "Por invitar", ipTapInvite: "toque Invitar para enviarles el e-mail", ipCoOpt: "Compañía (opcional)", ipRemove: "Quitar",
  }
};

/* ============================================================
   STORAGE — window.storage wrappers (shared across users)
   ============================================================ */
// Storage now backed by Supabase (see storage.js). Same interface for App code.
const sget = _sget;
const sset = _sset;
const sdel = _sdel;

// Largest file the portal stores (the bucket's limit)
const MAX_FILE = 50 * 1024 * 1024;

// Record ids: unique across everyone using the portal at the same moment
function newId(prefix) {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return prefix + '_' + Date.now().toString(36) + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

/* ============================================================
   PLAN STORAGE — stored per-job to bypass the 5MB-per-key limit.
   jobs[] in main storage holds only plan METADATA (name/size/type).
   The actual PDF binary lives under 'plans:{jobId}'.
   This lets the portal hold 100+ jobs, each with up to ~5 MB of plans.
   ============================================================ */
async function savePlansFor(jobId, plans) {
  // Only save if there are plans with actual binary data
  const withData = (plans || []).filter(p => p.dataUrl || p.fileRef);   /* patch BIGUPLOAD: a big plan uploaded in pieces has its fileRef already */
  if (withData.length === 0) { await sdel(`plans:${jobId}`); return; }
  await sset(`plans:${jobId}`, withData);
}
async function loadPlansFor(jobId) {
  return (await sget(`plans:${jobId}`)) || [];
}
async function deletePlansFor(jobId) {
  await sdel(`plans:${jobId}`);
}
function stripPlanBinaries(plans) {
  /* patch BIDVIS: only the file itself (a picked "data:" copy) is left out — the plan's category, trades, version and the admin's
     "Visible to subs" tick stay on the job (they were dropped here, so the tick never reached the server) */
  return (plans || []).map(p => { const { dataUrl, ...rest } = p || {}; return rest; });
}

/* ============================================================
   VISIBILITY, INVITES, ACTIVITY HELPERS
   ============================================================ */
// Determine if a given sub user can see a given job
function canSeeJob(job, user, invites) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (!job) return false;
  if (job.draft === true || job.status === 'draft') return false;   // Lead Inbox drafts: GrayCo staff only
  // Default to public if the field is missing (backward-compat)
  const visibility = job.visibility || 'public';
  if (visibility === 'public') return true;
  // Private: only invited users (by email match, case-insensitive) can see it
  const email = (user.email || '').toLowerCase();
  return invites.some(inv => !inv.archivedAt && inv.jobId === job.id && (inv.email || '').toLowerCase() === email);   /* patch BIDINVITE2: a removed invite shows nothing */
}

// patch BIDPO: no longer used — the PO is the CRM's (the server matches / assigns it the CRM's way). Kept for reference.
// eslint-disable-next-line no-unused-vars
function generatePO(jobs) {
  const year = new Date().getFullYear();
  const thisYearJobs = (jobs || []).filter(j => {
    try { return new Date(j.createdAt).getFullYear() === year; } catch { return false; }
  });
  // Also look at existing POs this year to avoid collisions if some were typed manually
  const existingNums = thisYearJobs
    .map(j => (j.poNumber || '').match(new RegExp(`^PO-${year}-(\\d+)$`)))
    .filter(Boolean)
    .map(m => parseInt(m[1], 10));
  const maxExisting = existingNums.length ? Math.max(...existingNums) : 0;
  const next = Math.max(maxExisting, thisYearJobs.length) + 1;
  return `PO-${year}-${String(next).padStart(4, '0')}`;
}

// Generate a random token for invite links
function makeToken() {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// Build an invite URL a sub can visit to sign up pre-linked to the job
function inviteUrl(jobId, token) {
  const base = (typeof window !== 'undefined' && window.location)
    ? `${window.location.origin}${window.location.pathname}` : '';
  return `${base}?invite=${token}&job=${jobId}`;
}

/* ============================================================
   SUBCONTRACTOR DOCUMENTS — W9, insurance, etc.
   Stored per-user under 'subdocs:{userId}' to keep jobs/users keys tiny.
   ============================================================ */
const DOC_TYPES = [
  { id: 'w9', required: true, expires: false, color: '#1E40AF' },
  { id: 'insurance_general', required: true, expires: true, color: '#B91C1C' },
  { id: 'insurance_workers_comp', required: true, expires: true, color: '#B91C1C' },
  { id: 'insurance_auto', required: false, expires: true, color: '#CA8A04' },
  { id: 'license', required: false, expires: true, color: '#15803D' },
  { id: 'other', required: false, expires: false, color: '#64748B' },
];
const REQUIRED_DOC_TYPES = DOC_TYPES.filter(d => d.required).map(d => d.id);

function docTypeLabel(typeId, t) {
  const map = {
    w9: t.docW9, insurance_general: t.docInsGL, insurance_workers_comp: t.docInsWC,
    insurance_auto: t.docInsAuto, license: t.docLicense, other: t.docOther,
  };
  return map[typeId] || typeId;
}
function docStatus(doc) {
  if (doc.rejected) return { kind: 'rejected', reason: doc.rejected.reason || '' };   // patch SUBDOCDENY: GrayCo denied it (kept; not on file)
  // Returns { label, color, days } — 'expired', 'expiring' (<30d), 'current', 'no_expiration'
  if (!doc.expirationDate) return { kind: 'no_exp' };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(doc.expirationDate);
  const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
  if (days < 0) return { kind: 'expired', days };
  if (days <= 30) return { kind: 'expiring', days };
  return { kind: 'current', days };
}
function hasCurrentRequired(userId, subDocsIndex) {
  // subDocsIndex is a map { userId -> docs[] }
  const docs = subDocsIndex[userId] || [];
  for (const typeId of REQUIRED_DOC_TYPES) {
    const doc = docs.find(d => d.type === typeId && !d.rejected);   // patch SUBDOCDENY: a denied paper is not on file
    if (!doc) return { ok: false, missing: typeId };
    const st = docStatus(doc);
    if (st.kind === 'expired') return { ok: false, expired: typeId };
  }
  return { ok: true };
}
/* patch BIDSITEOK: every required paper that is missing / expired (the bid form names them all, before and after Submit) */
function missingPapers(userId, subDocsIndex, t) {
  const docs = subDocsIndex[userId] || [], out = [];
  for (const typeId of REQUIRED_DOC_TYPES) {
    const have = docs.filter(d => d.type === typeId && !d.rejected);
    if (!have.length) out.push(docTypeLabel(typeId, t));
    else if (!have.some(d => docStatus(d).kind !== 'expired')) out.push(docTypeLabel(typeId, t) + ' (' + (t === T.es ? 'vencido' : 'expired') + ')');
  }
  return out;
}
/* patch BIDSITEOK: "48,250" / "$12,500.00" / "12500" → a number (an iPhone number box gave '' for those) */
function parseMoney(v) {
  const x = String(v == null ? '' : v).replace(/[$,\s]/g, '');
  if (!/^\d*\.?\d+$/.test(x)) return NaN;
  return Math.round(parseFloat(x) * 100) / 100;
}
async function saveSubDocs(userId, docs) {   /* patch BIDSITEOK: a save that did not go throws (no "saved" when it was not) */
  const ok = await sset(`subdocs:${userId}`, docs);
  if (!ok) throw new Error(lastSaveError(`subdocs:${userId}`) || Ls('Not saved. Try again.', 'No se guardó. Intente de nuevo.'));
}
async function loadSubDocs(userId) {
  return (await sget(`subdocs:${userId}`)) || [];
}

/* patch SIGNUPPAPERS: W-9, GL COI, WC COI (or the TN exemption), licenses at sign-up — optional */
function readPicked(f) {
  return new Promise((res, rej) => {
    if (!f) { res(null); return; }
    if (f.size > MAX_FILE) { rej(new Error('50 MB at most')); return; }
    const r = new FileReader(); r.onload = () => res({ name: f.name, size: f.size, type: f.type, dataUrl: r.result }); r.onerror = rej; r.readAsDataURL(f);
  });
}
/* patch COIREAD: what the reader found for one paper row (k: 'gl' | 'wc') — the policy line, or the exemption */
function ppMain(read, k, exempt) {
  if (!read) return null;
  if (exempt) return read.exempt || null;
  return (read.policies || []).find(p => p && p.kind === k) || null;
}
function ppDocRead(p, k, exempt) {   /* the read kept on the paper + what the sub typed / changed */
  const r = p[k + 'Read']; if (!r) return undefined;
  const m = ppMain(r, k, exempt) || {}, typed = [];
  if ((p[k + 'Exp'] || '') !== (m.expires || '')) typed.push('exp');
  if (p[k + 'Ins'] != null && p[k + 'Ins'] !== (exempt ? (m.state || '') : (m.insurer || ''))) typed.push(exempt ? 'state' : 'insurer');
  if (p[k + 'Pol'] != null && p[k + 'Pol'] !== (exempt ? (m.number || '') : (m.policyNumber || ''))) typed.push(exempt ? 'number' : 'policy');
  return { ...r, typed };
}
function signupDocs(p, t) {
  /* each paper: '' (not answered), 'later' (says they have it — not on file), 'upload' (a file), and for WC 'exempt' (sole proprietor) / 'exemptup' (an exemption certificate)
     patch COIREAD: a COI is never held back for its date — the date read from the paper, or typed, or (not found) blank and marked for GrayCo to check */
  const docs = [], missingExp = [], now = new Date().toISOString(), claimed = { w9: false, gl: false, wc: false, wcExempt: false };
  const mk = (type, file, extra) => ({ id: newId('d'), type, label: '', fileName: file.name, fileSize: file.size, fileType: file.type, dataUrl: file.dataUrl, expirationDate: null, uploadedAt: now, atSignup: true, ...extra });
  const ins = (k, exempt) => { const o = {}; const r = ppDocRead(p, k, exempt); if (r) o.docRead = r; if (!p[k + 'Exp']) o.expUnknown = true;
    const iv = p[k + 'Ins'], pv = p[k + 'Pol']; if (!exempt) { if (iv) o.insurer = iv; if (pv) o.policyNumber = pv; } else { if (iv) o.exState = iv; if (pv) o.exNumber = pv; } return o; };
  if (p.w9c === 'later' || (p.w9c === 'upload' && !p.w9)) claimed.w9 = true; else if (p.w9c === 'upload') docs.push(mk('w9', p.w9, { label: 'W-9' }));
  if (p.glc === 'later' || (p.glc === 'upload' && !p.gl)) claimed.gl = true;
  else if (p.glc === 'upload') docs.push(mk('insurance_general', p.gl, { label: 'General liability COI', expirationDate: p.glExp || null, ...ins('gl', false) }));
  if (p.wcc === 'later' || (p.wcc === 'upload' && !p.wc)) claimed.wc = true;
  else if (p.wcc === 'upload') docs.push(mk('insurance_workers_comp', p.wc, { label: 'Workers\' comp COI', expirationDate: p.wcExp || null, ...ins('wc', false) }));
  else if (p.wcc === 'exempt' || p.wcc === 'exemptup') {
    claimed.wcExempt = true;
    if (p.wc) { const ex = ppMain(p.wcRead, 'wc', true); const o = ins('wc', true); delete o.expUnknown;   /* an exemption may have no end date */
      docs.push(mk('insurance_workers_comp', p.wc, { label: p.wcc === 'exempt' ? 'Workers\' comp exemption (sole proprietor)' : ['Workers\' comp exemption', (p.wcIns || (ex && ex.state) || '').toUpperCase(), ex && ex.kind === 'tn_csp' ? '(Construction Services Provider)' : ''].filter(Boolean).join(' '), wcExempt: true, expirationDate: p.wcExp || null, ...o })); }
  }
  (p.lics || []).slice(0, 1).forEach(l => { if (l.file) docs.push(mk('license', l.file, { label: ['License', (l.state || '').toUpperCase(), l.type, l.number].filter(Boolean).join(' '), licState: (l.state || '').toUpperCase().slice(0, 2), licType: l.type, licNumber: l.number, expirationDate: null })); });
  return { docs, missingExp, claimed };
}
const SU_TRADES = ['Drywall', 'Paint', 'Framing', 'Flooring', 'Tile', 'Roofing', 'TPO Roofing', 'EPDM Roofing', 'Metal Roofing', 'Siding', 'Electrical', 'Plumbing', 'HVAC', 'Concrete', 'Masonry', 'Insulation', 'Cabinets', 'Windows & Doors', 'Demolition', 'Landscaping', 'Cleaning', 'Metal stairs'];
/* patch TRADESPELL */
const TRADE_TYPOS = [[/\bcocnrete\b/gi, 'concrete'], [/\bconcret\b/gi, 'concrete'], [/\bconrete\b/gi, 'concrete'], [/\bmasonary\b/gi, 'masonry'], [/\bmasonery\b/gi, 'masonry'], [/\bdrywal\b/gi, 'drywall'], [/\broffing\b/gi, 'roofing'], [/\bplumming\b/gi, 'plumbing'], [/\belectical\b/gi, 'electrical'], [/\bcarpentary\b/gi, 'carpentry'], [/\bpaintng\b/gi, 'painting'], [/\bflooing\b/gi, 'flooring']];
function tradeSpell(x){ let v = String(x == null ? '' : x); TRADE_TYPOS.forEach(function(p){ v = v.replace(p[0], function(m){ return m[0] === m[0].toUpperCase() ? p[1][0].toUpperCase() + p[1].slice(1) : p[1]; }); }); return v; }
/* patch SUBTRADES: ONE grouped master list (/trades-core.js) — was GrayCo's list + every word a sub ever typed */
function TradeChips({ picked, onChange, kind }) { return <StTradeChips picked={picked} onChange={onChange} kind={kind} />; }
const ACCEPT_DOCS = 'application/pdf,image/*,.heic,.heif,.doc,.docx,.rtf,.odt,.txt,.pages';
/* patch PLANREQ-B (owner 11/12: "make sure I can add all types of files"): every common type on a bid job — 50 MB each, bigger → a 🔗 link */
function bpIsPdf(d) { return !!d && (/pdf/i.test(String(d.type || '')) || /\.pdf$/i.test(String(d.name || d.fileName || ''))); }   /* patch BIDPDF2 */
/* patch BIDPDF3 (owner 12/10: "If they put their PDF in they don't have to type in the prices, exclusions etc. It's only required if no PDF."):
   a PDF bid may have no typed amount — "📎 See PDF" in its place (never $0, never a guess), listed after the priced bids */
function bpPriced(b) { const n = Number(b && b.amount); return !!b && b.amount != null && b.amount !== '' && isFinite(n) && n > 0; }
function bpPdfOf(b) { return ((b && b.docs) || []).find(bpIsPdf) || null; }
function bpUsd(b) { return bpPriced(b) ? '$' + Number(b.amount).toLocaleString() : Ls('📎 See PDF', '📎 Ver PDF'); }
function BpSeePdf({ b, style }) {
  const f = bpPdfOf(b);
  const st = { fontSize: 14, fontWeight: 700, color: styles.accent, textDecoration: 'none', ...(style || {}) };
  if (!f) return <span data-bid-seepdf={b && b.id} style={{ ...st, color: styles.text2 }}>{Ls('no amount yet', 'sin monto aún')}</span>;
  return f.dataUrl ? <a data-bid-seepdf={b.id} href={f.dataUrl} target="_blank" rel="noopener" download={f.name} style={st}>📎 {Ls('See PDF', 'Ver PDF')}</a>
    : <span data-bid-seepdf={b.id} style={st}>📎 {Ls('See PDF', 'Ver PDF')}</span>;
}
const ACCEPT_ALL = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.heic,.heif,.tif,.tiff,.bmp,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.ppt,.pptx,.txt,.rtf,.dwg,.dxf,.dwf,.zip,.msg,.eml,.odt,.ods,.pages,application/pdf,image/*';   /* patch SUBFLOW: + .msg / .eml / .odt / .ods / .pages (an addendum is often an e-mail) */
/* patch NOTESCLEAN: the lines the CRM Lead Inbox wrote that subs must never see (who the GC / owner is, the draft note) */
function cleanNotes(n) { return String(n || '').split('\n').filter(l => !/^\s*(from grayco construction services\b|draft from the crm lead inbox|gc:|owner:|bid #:|general contractor:)/i.test(l)).join('\n').replace(/^\s+|\s+$/g, ''); }
const ALL_RE = /\.(pdf|png|jpe?g|gif|webp|heic|heif|tiff?|bmp|docx?|xlsx?|xlsm|csv|pptx?|txt|rtf|dwg|dxf|dwf|zip|msg|eml|odt|ods|pages)$/i;
/* patch SUBFLOW: "Addendum 2.pdf" / "ADD-01 …" / "Addendum #3" → its number (0: an addendum, no number); null: not an addendum (the server's addendumNum) */
function addendumNum(n) { const w = String(n || '').replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/_+/g, ' '); const m = /\baddend(?:um|a)\b\s*(?:no\.?|number|#)?\s*0*(\d{1,2})\b/i.exec(w) || /(?:^|[^A-Za-z])add\s*[-#.]?\s*0*(\d{1,2})(?:\b|[^0-9])/i.exec(w); if (m) return parseInt(m[1], 10); return /\baddend(?:um|a)\b/i.test(w) ? 0 : null; }
/* patch COIREAD: the file as the reader takes it — a PDF as is (4 MB at most here), a photo made smaller first; null + why when it can't go */
function ppLoadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
async function ppPayload(f) {
  const isPdf = /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
  const isImg = /^image\//i.test(f.type || '') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name || '');
  if (!isPdf && !isImg) return { skip: 'type' };
  const b64 = String(f.dataUrl || '').split(',')[1] || '';
  if (isPdf) return f.size > 4.2e6 ? { skip: 'big' } : { file: b64, mime: 'application/pdf' };
  if (f.size <= 3.2e6 && /^image\/(jpeg|png|webp|gif)$/i.test(f.type || '')) return { file: b64, mime: f.type };
  try {
    const img = await ppLoadImg(f.dataUrl), sc = Math.min(1, 2200 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const u = c.toDataURL('image/jpeg', 0.85); if (u.length > 5.6e6) return { skip: 'big' };
    return { file: u.split(',')[1], mime: 'image/jpeg' };
  } catch (e) { return { skip: 'type' }; }
}
const ppDay = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; };
const ppF = (s, f) => String(s || '').split('{f}').join(f || '');
function SignupPapers({ t, papers, setPapers, w9Only, reads }) {
  const [pickErr, setPickErr] = useState(null);
  /* patch COIREAD: read a COI / an exemption the moment it is picked (k: the row; want: gl | wc | wcx) */
  const readDoc = (k, v, want) => {
    const tok = Math.random().toString(36).slice(2);
    setPapers(p => ({ ...p, [k + 'Rs']: 'reading', [k + 'Tok']: tok, [k + 'Read']: null, [k + 'Note']: '', [k + 'Ins']: null, [k + 'Pol']: null }));
    const job = (async () => {
      let r = null, why = '';
      try {
        const pl = await ppPayload(v);
        if (pl.skip) why = pl.skip;
        else { const a = await api('signup-doc-read', { file: pl.file, mime: pl.mime, name: v.name, size: v.size, want }, { anonymous: true }); if (a && a.ok && a.read) r = a.read; else why = a && a.big ? 'big' : 'fail'; }
      } catch (e) { why = 'fail'; }
      setPapers(p => (p[k + 'Tok'] !== tok ? p : ppApply(p, k, v, r, why, want, t)));
    })();
    if (reads && reads.current) { reads.current.add(job); job.finally(() => reads.current.delete(job)); }
  };
  const pick = async (key, e, i) => {
    const f = e.target.files && e.target.files[0];
    let v = null;
    try {
      v = await readPicked(f);
      if (i == null) setPapers(p => ({ ...p, [key]: v, ...(key === 'wc' ? { wcFrom: '' } : {}), ...(key === 'gl' ? { glFrom: '' } : {}) }));
      else setPapers(p => ({ ...p, lics: p.lics.map((l, j) => j === i ? { ...l, file: v } : l) }));
    } catch (err) { setPickErr({ k: key, msg: (f && f.name) + ': ' + err.message }); e.target.value = ''; return; }   /* patch SUBUX: said inline, not a browser pop-up */
    setPickErr(null);
    if (v && (key === 'gl' || key === 'wc')) readDoc(key, v, key === 'gl' ? 'gl' : (papers.wcc === 'upload' ? 'wc' : 'wcx'));
  };
  const setLic = (k, v) => setPapers(p => ({ ...p, lics: p.lics.map((l, j) => j === 0 ? { ...l, [k]: v } : l) }));
  const small = { fontSize: 12.5, lineHeight: 1.45 };
  const Row = ({ k, label, exp, exempt }) => {
    const c = papers[k + 'c'], file = papers[k], rs = papers[k + 'Rs'], rd = papers[k + 'Read'];
    const exMode = k === 'wc' && (c === 'exempt' || c === 'exemptup');
    const m = ppMain(rd, k, exMode);
    const opt = (v, txt, hint) => (
      <label title={hint || undefined} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, minHeight: 40, cursor: 'pointer' }}>
        <input type="radio" style={{ width: 20, height: 20 }} name={'pp_' + k} data-pp={k + '_' + v} checked={c === v} onChange={() => setPapers(p => {
          const n = { ...p, [k + 'c']: v };
          if (k === 'wc' && p.wc && p.wcRead && (v === 'upload') !== (p.wcc === 'upload')) n.wcExp = (ppMain(p.wcRead, 'wc', v !== 'upload') || {}).expires || (p.wcExpSrc === 'typed' ? p.wcExp : '');
          return n;
        })} /> {txt}
      </label>);
    const fileBox = (
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        {file ? <>
          <span data-pp-file={k} style={{ fontSize: 13.5, fontWeight: 600, wordBreak: 'break-all' }}>📎 {file.name} <span style={{ color: styles.green }}>✓ {t.ppChosen}</span></span>
          <label style={{ fontSize: 13, color: styles.blue, textDecoration: 'underline', cursor: 'pointer', minHeight: 32, display: 'inline-flex', alignItems: 'center' }}>{t.ppChange}
            <input type="file" accept={ACCEPT_DOCS} data-pp={k} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={e => pick(k, e)} /></label>
        </> : <input type="file" accept={ACCEPT_DOCS} data-pp={k} onChange={e => pick(k, e)} />}
      </div>);
    const readLine = () => {
      if (!file) return null;
      if (papers[k + 'From']) {
        const src = papers[k + 'From'] === 'gl' ? papers.gl : papers.wc;
        return <div data-pp-also={k} style={{ ...small, color: styles.green, fontWeight: 600 }}>✓ {ppF(t.ppAlso, (src || file).name)}: {k === 'wc' ? 'WC' : 'GL'} {t.ppExpires} {ppDay(papers[k + 'Exp'])}{' '}
          <button type="button" data-pp-undo={k} onClick={() => setPapers(p => ({ ...p, [k + 'c']: p[k + 'FromPrev'] || '', [k]: null, [k + 'Read']: null, [k + 'Exp']: '', [k + 'From']: '', [k + 'Rs']: '' }))} style={{ border: 0, background: 'none', color: styles.blue, textDecoration: 'underline', cursor: 'pointer', fontSize: 12.5, padding: 0 }}>{t.ppUndo}</button></div>;
      }
      if (rs === 'reading') return <div data-pp-read={k} data-pp-state="reading" style={{ ...small, color: styles.text2 }}>⏳ {ppF(t.ppReading, file.name)}</div>;
      if (m && m.expires && papers[k + 'Exp'] === m.expires) {
        const what = exMode ? [(m.state || ''), (t.ppExKind || {})[m.kind] || '', m.number ? '#' + m.number : ''].filter(Boolean).join(' ') : (k === 'wc' ? 'WC' : 'GL');
        return <div data-pp-read={k} data-pp-state="ok" style={{ ...small, color: styles.green, fontWeight: 600 }}>{t.ppReadOk}: {what} {t.ppExpires} {ppDay(m.expires)} ✓</div>;
      }
      if (rs === 'done' || rs === 'fail') {
        const why = papers[k + 'Why'];
        const msg = why === 'big' ? ppF(t.ppBig, file.name) : why === 'type' ? t.ppNoType : (rd ? ppF(t.ppNoExp, file.name) : ppF(t.ppNoRead, file.name));
        if (papers[k + 'Exp'] && papers[k + 'ExpSrc'] === 'typed') return null;
        if (exMode && rd && m && !m.expires && (m.number || m.state)) return <div data-pp-read={k} data-pp-state="ok" style={{ ...small, color: styles.green, fontWeight: 600 }}>{t.ppReadOk}: {[(m.state || ''), (t.ppExKind || {})[m.kind] || '', m.number ? '#' + m.number : ''].filter(Boolean).join(' ')} ✓</div>;
        return <div data-pp-read={k} data-pp-state="noexp" role="status" style={{ ...small, color: '#92400E', fontWeight: 600 }}>⚠ {msg}</div>;
      }
      return null;
    };
    const showExp = exp && file && (c === 'upload' || c === 'exemptup' || c === 'exempt');
    const details = rd && m && !papers[k + 'From'] && (m.insurer || m.policyNumber || m.number || m.state);
    return (
      <div data-pp-row={k} style={{ padding: '8px 0', borderTop: `1px dashed ${styles.border}` }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{label}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          {opt('later', t.ppLater)}{opt('upload', '📎 ' + t.ppUpload)}{exempt && opt('exemptup', '📎 ' + t.ppUpEx, t.ppUpExHint)}{exempt && opt('exempt', t.ppExemptS)}
        </div>
        {exempt && c === 'exemptup' && <div style={{ ...small, color: styles.text2, marginTop: 2 }}>{t.ppUpExHint}</div>}
        {papers[k + 'Note'] && <div data-pp-note={k} role="status" style={{ ...small, color: '#92400E', fontWeight: 600, marginTop: 4 }}>{papers[k + 'Note']}</div>}
        {(c === 'upload' || c === 'exempt' || c === 'exemptup') && <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 6, marginTop: 6 }}>
          {fileBox}
          {pickErr && pickErr.k === k && <div data-pp-err={k} role="alert" style={{ color: styles.red, fontSize: 13, fontWeight: 600 }}>{pickErr.msg}</div>}
          {readLine()}
          {(showExp || (exp && c === 'upload')) && <label style={{ ...small, color: styles.text2, maxWidth: 260 }}>{t.ppExp}
            <input style={{ ...inputStyle, ...(file && (rs === 'done' || rs === 'fail') && !papers[k + 'Exp'] && !exMode ? { borderColor: '#D97706', boxShadow: '0 0 0 2px #FDE68A' } : {}) }} type="date" title={t.ppExp} aria-label={t.ppExp} data-pp={k + 'e'} value={papers[k + 'Exp']}
              onChange={e => { const v = e.target.value; setPapers(p => ({ ...p, [k + 'Exp']: v, [k + 'ExpSrc']: 'typed' })); }} /></label>}
          {file && (rs === 'done' || rs === 'fail') && !papers[k + 'Exp'] && !exMode && <div style={{ ...small, color: styles.text2 }}>{t.ppBlankOk}</div>}
          {details && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            <label style={{ ...small, color: styles.text2 }}>{exMode ? t.ppState : t.ppInsurer}
              <input style={inputStyle} data-pp={k + 'ins'} value={papers[k + 'Ins'] != null ? papers[k + 'Ins'] : (exMode ? (m.state || '') : (m.insurer || ''))} onChange={e => { const v = e.target.value; setPapers(p => ({ ...p, [k + 'Ins']: v })); }} /></label>
            <label style={{ ...small, color: styles.text2 }}>{exMode ? t.ppExNum : t.ppPolicy}
              <input style={inputStyle} data-pp={k + 'pol'} value={papers[k + 'Pol'] != null ? papers[k + 'Pol'] : (exMode ? (m.number || '') : (m.policyNumber || ''))} onChange={e => { const v = e.target.value; setPapers(p => ({ ...p, [k + 'Pol']: v })); }} /></label>
          </div>}
          {details && <div style={{ ...small, color: styles.text2 }}>{t.ppFixIt}</div>}
        </div>}
      </div>
    );
  };
  const l = papers.lics[0] || {};
  return (
    <div data-signup-papers="1" style={{ marginTop: 16, padding: 14, border: `1px solid ${styles.border}`, borderRadius: 10, background: styles.surface }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: styles.text, marginBottom: 4 }}>📎 {t.ppT}</div>
      <div style={{ fontSize: 12, color: styles.text2, lineHeight: 1.5, marginBottom: 8 }}>{t.ppWhy}</div>
      {Row({ k: 'w9', label: t.ppW9 })}
      {!w9Only && Row({ k: 'gl', label: t.ppGl, exp: true })}
      {!w9Only && Row({ k: 'wc', label: t.ppWc, exp: true, exempt: true })}
      {!w9Only && <div data-pp-row="lic" style={{ padding: '8px 0', borderTop: `1px dashed ${styles.border}` }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{t.ppLicOpt || t.ppLic}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '64px 1fr 1fr', gap: 8 }}>
          <input style={inputStyle} placeholder={t.ppLicState} maxLength={2} value={l.state || ''} onChange={e => setLic('state', e.target.value)} />
          <input style={inputStyle} placeholder={t.ppLicType} value={l.type || ''} onChange={e => setLic('type', e.target.value)} />
          <input style={inputStyle} placeholder={t.ppLicNum} value={l.number || ''} onChange={e => setLic('number', e.target.value)} />
        </div>
        <input type="file" accept={ACCEPT_DOCS} style={{ marginTop: 6 }} data-pp="lic" onChange={e => pick('lic', e, 0)} />
        {pickErr && pickErr.k === 'lic' && <div data-pp-err="lic" role="alert" style={{ color: styles.red, fontSize: 13, fontWeight: 600 }}>{pickErr.msg}</div>}
      </div>}
    </div>
  );
}
/* patch COIREAD: put what was read on the rows — never over a date the sub typed; an exemption picked as GL goes to WC; a GL
   certificate that also lists workers' comp fills WC too (when WC was not answered or "will send later") */
function ppApply(p, k, v, r, why, want, T_) {
  const n = { ...p, [k + 'Rs']: r ? 'done' : 'fail', [k + 'Read']: r, [k + 'Why']: why || '' };
  const setExp = (key, val) => { if (!(n[key + 'Exp'] && n[key + 'ExpSrc'] === 'typed')) { n[key + 'Exp'] = val || ''; n[key + 'ExpSrc'] = val ? 'read' : ''; } };
  if (!r) return n;
  T_ = T_ || {};
  const pol = kind => (r.policies || []).find(x => x && x.kind === kind) || null;
  if (k === 'gl' && r.kind === 'wc_exempt') {   /* an exemption picked as the GL certificate */
    const ex = r.exempt || {};
    Object.assign(n, { glc: '', gl: null, glRead: null, glRs: '', glExp: '', glExpSrc: '', glNote: ppF(T_.ppMoved, v.name),
      wcc: 'exemptup', wc: v, wcRead: r, wcRs: 'done', wcWhy: '', wcExp: ex.expires || '', wcExpSrc: ex.expires ? 'read' : '', wcFrom: '', wcIns: null, wcPol: null, wcNote: '' });
    return n;
  }
  if (k === 'wc' && r.kind === 'wc_exempt' && n.wcc === 'upload') { n.wcc = 'exemptup'; n.wcNote = ppF(T_.ppAsEx, v.name); }
  if (k === 'wc' && r.kind === 'coi' && pol('wc') && n.wcc !== 'upload') { n.wcc = 'upload'; n.wcNote = ppF(T_.ppAsCoi, v.name); }
  const exMode = k === 'wc' && (n.wcc === 'exempt' || n.wcc === 'exemptup');
  const m = ppMain(r, k, exMode);
  setExp(k, m && m.expires);
  /* the same certificate also lists the other coverage → that row too */
  const o = k === 'gl' ? 'wc' : 'gl', op = pol(o);
  if (op && op.expires && (n[o + 'c'] === '' || n[o + 'c'] === 'later') && !n[o]) {
    Object.assign(n, { [o + 'c']: 'upload', [o]: v, [o + 'Read']: r, [o + 'Rs']: 'done', [o + 'Why']: '', [o + 'Exp']: op.expires, [o + 'ExpSrc']: 'read', [o + 'From']: k, [o + 'FromPrev']: n[o + 'c'], [o + 'Ins']: null, [o + 'Pol']: null, [o + 'Note']: '' });
  }
  return n;
}

/* ============================================================
   COMPANY CONFIG — central place to update office contact
   ============================================================ */
const COMPANY = {
  name: 'GrayCo Construction Services, LLC',
  city: 'Bartlett, TN',
  officeEmail: 'office@grayco-cs.com',
  bidsEmail: 'office@grayco-cs.com',
};

/* ============================================================
   STYLES
   ============================================================ */
const styles = {
  // Color tokens — navy matches the GrayCo logo exactly
  navy: '#140665',
  navy2: '#1F0F7D',
  navyDeep: '#0A0338',  // near-black for headings on dark
  cream: '#FBFAF7',     // slightly warmer cream
  card: '#FFFFFF',
  surface: '#F5F3EE',   // subtle surface color for grouped panels
  accent: '#D4A017',     // GrayCo gold
  accentDk: '#A07509',   // dark gold for hover
  accentSoft: '#FFF4D6', // soft gold wash
  blue: '#1E3A8A',
  green: '#15803D',
  greenSoft: '#DCFCE7',
  red: '#B91C1C',
  redSoft: '#FEE2E2',
  border: '#EDE9E0',     // softer border
  borderDk: '#94A3B8',
  text: '#0F172A',
  text2: '#64748B',      // slightly lighter secondary text
  text3: '#94A3B8',      // tertiary metadata
  // Typography — Inter is more modern than IBM Plex for body
  fontDisplay: "'Oswald', 'Arial Narrow', sans-serif",
  fontBody: "'Inter', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  // Elevation
  shadowSm: '0 1px 2px rgba(20, 6, 101, 0.04)',
  shadowMd: '0 4px 12px rgba(20, 6, 101, 0.06), 0 1px 3px rgba(20, 6, 101, 0.04)',
  shadowLg: '0 10px 30px rgba(20, 6, 101, 0.08), 0 4px 8px rgba(20, 6, 101, 0.04)',
  // Radii
  radius: 12,
  radiusLg: 16,
  radiusFull: 999,
};

const fontImport = `
@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap');
* { box-sizing: border-box; }
body, html { margin: 0; padding: 0; font-feature-settings: 'cv02', 'cv03', 'cv04', 'cv11'; -webkit-font-smoothing: antialiased; }
input, textarea, select, button { font-family: inherit; }
input:focus, textarea:focus, select:focus { outline: 2px solid ${styles.accent}; outline-offset: 1px; border-color: ${styles.accent}; }
@media (max-width: 760px) { .gc-jobgrid { grid-template-columns: minmax(0, 1fr) !important; } }
.btn-primary:hover { background: ${styles.accentDk} !important; transform: translateY(-1px); box-shadow: ${styles.shadowMd}; }
.btn-secondary:hover { background: ${styles.navy2} !important; transform: translateY(-1px); box-shadow: ${styles.shadowMd}; }
.btn-ghost:hover { background: ${styles.surface} !important; border-color: ${styles.borderDk} !important; }
.btn-danger:hover { background: #991B1B !important; transform: translateY(-1px); }
.btn-success:hover { background: #14532D !important; transform: translateY(-1px); }
.card-hover { transition: all 200ms ease; }
.card-hover:hover { border-color: ${styles.accent}; box-shadow: ${styles.shadowLg}; transform: translateY(-2px); }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.fade-in { animation: fadeIn 0.3s cubic-bezier(0.16, 1, 0.3, 1); }
@keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
@media (max-width: 720px) {
  .nav-tabs { flex-wrap: wrap !important; gap: 4px !important; }
  .nav-tabs button { flex-direction: column !important; gap: 2px !important; padding: 6px 8px !important; min-width: 60px; }
  .nav-tab-label { display: block !important; font-size: 11px !important; line-height: 1.2; max-width: 84px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }   /* patch SUBSIMPLE: a short word under each icon on a phone */
  .main-pad { padding: 20px 16px !important; }
  header > div { padding-left: 16px !important; padding-right: 16px !important; flex-wrap: wrap; }
}
`;

/* ============================================================
   REUSABLE UI
   ============================================================ */
/* patch PLANDLHOT (owner 12/14): 🙏 Resend invites — apology. Admins only (the server checks the role); lists the subs / suppliers invited in the
   last 7 days per job, shows the message, and sends nothing until Send is pressed (once per person per job, ever). Hidden when nothing is waiting. */
function ApologyCard({ showToast }) {
  const [d, setD] = useState(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const load = () => api('apology-invites', { op: 'list' }).then(setD, () => setD(null));
  useEffect(() => { load(); }, []);   // eslint-disable-line
  /* patch BIDINBOX (owner 12/28: "be able to delete this notice"): ✕ / Delete this notice — gone for every Admin and for good; Undo for some seconds */
  const [gone, setGone] = useState(false), [err, setErr] = useState('');
  const del = async on => { if (busy) return; setBusy(true); setErr(''); const was = d; if (on) setD({ ...d, deleted: true });
    try { const r = await api('apology-invites', { op: on ? 'delete' : 'undo' }); setD(r); setGone(on); if (on) setTimeout(() => setGone(false), 9000); }
    catch (e) { setD(was); setErr(on ? Ls('Not deleted: it could not be saved. Tap again when you have signal.', 'No se borró: no se pudo guardar. Intente de nuevo con señal.') : Ls('Could not bring it back. Tap again.', 'No se pudo recuperar. Intente de nuevo.')); }
    setBusy(false); };
  if (d && d.deleted && gone) return <div data-apology-gone="1" role="status" style={{ fontSize: 14, color: styles.text2, padding: '8px 0 16px' }}>{Ls('Deleted.', 'Borrado.')} <button type="button" data-apology-undo="1" disabled={busy} onClick={() => del(false)} style={{ background: 'none', border: 0, padding: '8px 6px', color: styles.accentDk, fontWeight: 700, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', textDecoration: 'underline' }}>{Ls('Undo', 'Deshacer')}</button>{err && <span role="alert" style={{ color: '#B91C1C' }}> {err}</span>}</div>;
  if (!d || !d.ok || d.deleted || (!d.waiting && !d.failed)) return null;
  return <div data-apology="1" style={{ position: 'relative', border: '2px solid #F59E0B', background: '#FFFBEB', borderRadius: 12, padding: 16, paddingRight: 52, marginBottom: 16 }}>
    <button type="button" data-apology-x="1" aria-label={Ls('Delete this notice', 'Borrar este aviso')} title={Ls('Delete this notice', 'Borrar este aviso')} disabled={busy} onClick={() => del(true)} style={{ position: 'absolute', top: 6, right: 6, width: 44, height: 44, border: 0, background: 'none', fontSize: 20, color: '#78350F', cursor: 'pointer' }}>✕</button>
    {err && <div role="alert" data-apology-err="1" style={{ fontSize: 14, color: '#B91C1C', marginBottom: 6 }}>{err}</div>}
    <div style={{ fontWeight: 800, fontSize: 16, marginBottom: 4 }}>🙏 Resend invites — apology</div>
    <div style={{ fontSize: 13, color: '#78350F', marginBottom: 8 }}>{d.waiting} people invited in the last {d.days} days still get it — {d.jobs.map(j => `${j.job} (${j.waiting})`).join(' · ')}. Never to staff or customers; texts wait for 7 AM; each person once per job.</div>
    <div data-apology-preview="1" style={{ fontSize: 13, background: '#fff', border: '1px solid #FCD34D', borderRadius: 8, padding: 10, whiteSpace: 'pre-wrap', marginBottom: 8 }}>{d.preview}</div>
    {open && <div data-apology-list="1" style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', marginBottom: 8 }}>{d.people.map(p => <div key={p.email + p.jobId}>{p.sent ? '✓ ' : p.failed ? '✕ ' : '• '}{p.company || p.email} — {p.job}</div>)}</div>}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {d.waiting > 0 && <Btn size="sm" data-apology-send="1" disabled={busy} onClick={async () => { setBusy(true); try { const r = await api('apology-invites', { op: 'send' }); showToast(`Sent ${r.sent} · waiting for 7 AM ${r.queued} · portal only ${r.skipped}${r.failed ? ' · failed ' + r.failed : ''}`); await load(); } catch (e) { showToast(e.message, 'error'); } setBusy(false); }}>{busy ? 'Sending…' : `Send to ${d.waiting}`}</Btn>}
      {d.failed > 0 && <Btn size="sm" variant="ghost" data-apology-retry="1" disabled={busy} onClick={async () => { setBusy(true); try { const r = await api('apology-invites', { op: 'retry' }); showToast(`Sent ${r.sent} · waiting for 7 AM ${r.queued}${r.failed ? ' · failed again ' + r.failed : ''}`); await load(); } catch (e) { showToast(e.message, 'error'); } setBusy(false); }}>{`Retry failed (${d.failed})`}</Btn>}
      <Btn size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? 'Hide list' : 'Who gets it'}</Btn>
      <Btn size="sm" variant="ghost" data-apology-del="1" disabled={busy} onClick={() => del(true)}>{Ls('Delete this notice', 'Borrar este aviso')}</Btn>
    </div>
  </div>;
}
/* patch PLANDLHOT: "Finish your profile" is a dismissible banner (was a full-page wall that also hid jobs and plans); the form opens in place */
function FinBanner({ user, showToast, onDone }) {
  const es = savedLang() === 'es';
  const [hide, setHide] = useState(() => { try { return sessionStorage.getItem('gcFinHide') === '1'; } catch (e) { return false; } });
  const [open, setOpen] = useState(false);
  if (open) return <div data-fin-open="1" style={{ padding: '16px 16px 0' }}><FinishProfile user={user} showToast={showToast} onDone={u2 => { setOpen(false); onDone(u2); }} />
    <div style={{ textAlign: 'center', marginTop: 8 }}><button type="button" onClick={() => setOpen(false)} style={{ border: 'none', background: 'none', color: '#475569', fontWeight: 600, cursor: 'pointer' }}>{es ? 'Más tarde' : 'Later'}</button></div></div>;
  if (hide) return null;
  return <div data-fin-banner="1" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#FEF3C7', borderBottom: '1px solid #F59E0B', padding: '10px 16px', fontSize: 14, color: '#78350F' }}>
    <span style={{ flex: '1 1 240px' }}>✅ {es ? 'Complete su perfil y sus papeles para que su oferta pueda ser aprobada. Puede ver trabajos, descargar planos y licitar ya.' : 'Finish your profile and papers so your bid can be approved. You can see jobs, download plans and bid right now.'}</span>
    <button type="button" data-fin-go="1" onClick={() => setOpen(true)} style={{ border: 'none', borderRadius: 8, background: '#B45309', color: '#fff', fontWeight: 700, padding: '8px 12px', cursor: 'pointer' }}>{es ? 'Completar perfil' : 'Finish profile'}</button>
    <button type="button" data-fin-x="1" aria-label="Close" onClick={() => { setHide(true); try { sessionStorage.setItem('gcFinHide', '1'); } catch (e) { /* private mode */ } }} style={{ border: 'none', background: 'none', fontSize: 18, cursor: 'pointer', color: '#78350F' }}>✕</button>
  </div>;
}
/* patch PDFOPEN: a PDF gets 📄 Open (inline in the browser) + ⬇ Download (served as an attachment); any other file keeps its own button */
function PdfBtns({ t, f, url, onUse, children }) {
  if (!url || !isPdfFile(f)) return children;
  return <span data-pdfbtns="1" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
    <Btn size="sm" icon={FileText} data-pdf-open="1" onClick={() => { openFile(url, f.name || f.fileName); if (onUse) onUse(); }}>{t.openPdf}</Btn>
    <Btn size="sm" variant="ghost" data-pdf-save="1" onClick={() => { openFile(url, f.name || f.fileName, { download: true }); if (onUse) onUse(); }}>{t.dlPdf}</Btn>
  </span>;
}
const Btn = ({ variant = 'primary', children, icon: Icon, size = 'md', style, ...props }) => {
  const base = {
    display: 'inline-flex', alignItems: 'center', gap: 8, justifyContent: 'center',
    border: 'none', cursor: 'pointer', fontWeight: 600,
    fontFamily: styles.fontBody, transition: 'all 180ms cubic-bezier(0.16, 1, 0.3, 1)',
    borderRadius: 10, letterSpacing: '-0.005em',
  };
  const sizes = {
    sm: { padding: '7px 14px', fontSize: 13 },
    md: { padding: '11px 20px', fontSize: 14 },
    lg: { padding: '14px 26px', fontSize: 15 },
  };
  const variants = {
    primary: { background: styles.accent, color: styles.navy, boxShadow: styles.shadowSm },
    secondary: { background: styles.navy, color: '#fff', boxShadow: styles.shadowSm },
    ghost: { background: '#fff', color: styles.text, border: `1px solid ${styles.border}` },
    danger: { background: styles.red, color: '#fff', boxShadow: styles.shadowSm },
    success: { background: styles.green, color: '#fff', boxShadow: styles.shadowSm },
  };
  const cls = `btn-${variant}`;
  return (
    <button className={cls} style={{ ...base, ...sizes[size], ...variants[variant], ...(props.disabled ? { opacity: 0.6, cursor: 'default' } : {}), ...style }} {...props}>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} />} {children}
    </button>
  );
};

const Field = ({ label, children, required }) => (
  <div style={{ marginBottom: 16 }}>
    <label style={{
      display: 'block', fontSize: 12, fontWeight: 600, color: styles.text2,
      letterSpacing: '-0.005em', marginBottom: 6,
    }}>
      {label} {required && <span style={{ color: styles.red }}>*</span>}
    </label>
    {children}
  </div>
);

const inputStyle = {
  width: '100%', padding: '11px 14px', fontSize: 14,
  border: `1px solid ${styles.border}`, borderRadius: 10,
  background: '#fff', color: styles.text, fontFamily: styles.fontBody,
  transition: 'border-color 150ms, box-shadow 150ms',
};

const Badge = ({ children, color = styles.navy, bg }) => (
  <span style={{
    display: 'inline-flex', alignItems: 'center', padding: '4px 10px', fontSize: 11, fontWeight: 600,
    color, background: bg || `${color}12`, borderRadius: styles.radiusFull,
    letterSpacing: '-0.005em', gap: 4,
    border: `1px solid ${color}20`,
  }}>{children}</span>
);

const Card = ({ children, hover, style = {}, onClick, ...rest }) => (
  <div {...rest} className={hover ? 'card-hover' : ''} onClick={onClick} style={{
    background: styles.card, border: `1px solid ${styles.border}`,
    borderRadius: styles.radius, padding: 22,
    boxShadow: styles.shadowSm,
    cursor: onClick ? 'pointer' : 'default', ...style,
  }}>{children}</div>
);

/* ============================================================
   GRAYCO LOGO — real uploaded logo embedded as base64
   Source: client-supplied logo, navy #140665 on transparent
   ============================================================ */
const LOGO_B64 = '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';

function GrayCoLogo({ size = 'md', variant = 'navy', style = {} }) {
  // variant: 'navy' (default, for white/light backgrounds) or 'white' (inverted for dark backgrounds)
  const sizes = {
    xs: 32, sm: 48, md: 64, lg: 96, xl: 160, xxl: 220,
  };
  const s = sizes[size] || sizes.md;
  const filter = variant === 'white' ? 'brightness(0) invert(1)' : 'none';
  return (
    <img
      src={`data:image/png;base64,${LOGO_B64}`}
      alt="GrayCo Construction Services"
      style={{
        height: s, width: 'auto', display: 'block',
        filter, ...style,
      }}
    />
  );
}

/* ============================================================
   CHANGE PASSWORD MODAL — three modes:
   - 'voluntary': opened via Change Password button in header, dismissible
   - 'suggestion': soft prompt after login when user still has default password, dismissible
   - 'forced': blocking, no dismiss (not currently used but supported for future use)
   ============================================================ */
/* patch SUBUX (no browser pop-ups, staff included): a button that asks "Sure?" inline — [Yes] [Cancel] next to it — before it acts */
function AskInline({ q, yes, onYes, onNo }) {
  return (
    <span data-ask-inline="1" role="alert" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, fontWeight: 600, color: styles.text }}>
      {q}
      <Btn size="sm" variant="danger" data-ask-yes="1" onClick={onYes}>{yes || Ls('Yes', 'Sí')}</Btn>
      <Btn size="sm" variant="ghost" data-ask-no="1" onClick={onNo}>{Ls('Cancel', 'Cancelar')}</Btn>
    </span>);
}
function AskBtn({ q, yes, onYes, children, ...rest }) {
  const [asking, setAsking] = useState(false);
  if (asking) return <AskInline q={q} yes={yes} onYes={() => { setAsking(false); onYes(); }} onNo={() => setAsking(false)} />;
  return <Btn {...rest} onClick={() => setAsking(true)}>{children}</Btn>;
}
/* patch OWNANS (owner 12/9): a password GrayCo gave (staff set it — 🔐 Sub portal accounts → temporary password) is changed at the
   first sign-in: this full-page step, before anything else. No pop-up, no "Keep it for now", no other screen until it is saved; it
   comes back after a reload until it is. The flag (profile suggestPasswordChange) is set only by staff; a password the sub made
   (sign-up, invite link, "Forgot password") never has it. */
function SetOwnPasswordStep({ user, onDone, onSignOut }) {
  const [next, setNext] = React.useState('');
  const [again, setAgain] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  async function save() {
    setErr('');
    if (next.length < 8) { setErr(Ls('Use at least 8 characters.', 'Use 8 caracteres o más.')); return; }
    if (next !== again) { setErr(Ls('The two passwords do not match.', 'Las dos contraseñas no son iguales.')); return; }
    setBusy(true);
    if (await checkPassword(user.email, next)) { setBusy(false); setErr(Ls('Pick a password that is not the one GrayCo gave you.', 'Escoja una contraseña distinta a la que GrayCo le dio.')); return; }
    const r = await authChangePw(next);
    if (r.error) { setBusy(false); setErr(Ls('The password was not saved: ', 'No se guardó la contraseña: ') + r.error); return; }
    setBusy(false);
    onDone();
  }
  return (
    <div data-setpw-step="1" style={{ minHeight: '100vh', background: styles.cream, fontFamily: styles.fontBody, color: styles.text, padding: '32px 16px', boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 440, margin: '0 auto', background: '#fff', borderRadius: styles.radiusLg, padding: 24, boxShadow: styles.shadowSm, borderTop: `4px solid ${styles.accent}` }}>
        <GrayCoLogo size="sm" style={{ marginBottom: 14 }} />
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 6px', color: styles.text }}>{Ls('Set your own password', 'Cree su propia contraseña')}</h2>
        <p style={{ fontSize: 14, color: styles.text2, lineHeight: 1.5, margin: '0 0 16px' }}>{Ls('You signed in with a password GrayCo gave you. Before you go on, pick your own — 8 or more characters. You will use it from now on, here and on portal.grayco-cs.com.', 'Entró con una contraseña que GrayCo le dio. Antes de seguir, escoja la suya — 8 caracteres o más. La usará de ahora en adelante, aquí y en portal.grayco-cs.com.')}</p>
        <Field label={Ls('New password', 'Contraseña nueva')}>
          <input type="password" data-setpw-new="1" style={inputStyle} value={next} onChange={e => setNext(e.target.value)} autoFocus autoComplete="new-password" />
        </Field>
        <Field label={Ls('Type it again', 'Escríbala otra vez')}>
          <input type="password" data-setpw-again="1" style={inputStyle} value={again} onChange={e => setAgain(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') save(); }} autoComplete="new-password" />
        </Field>
        {err && <div role="alert" data-setpw-err="1" style={{ color: styles.red, fontSize: 13, fontWeight: 600, margin: '4px 0 10px' }}>{err}</div>}
        <Btn icon={Check} data-setpw-save="1" onClick={save} disabled={busy} style={{ width: '100%', justifyContent: 'center' }}>{busy ? Ls('Saving…', 'Guardando…') : Ls('Save and continue', 'Guardar y seguir')}</Btn>
        <div style={{ marginTop: 14, textAlign: 'center' }}>
          <button type="button" data-setpw-signout="1" onClick={onSignOut} style={{ background: 'transparent', border: 'none', color: styles.text2, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>{Ls('Sign out', 'Salir')}</button>
        </div>
      </div>
    </div>
  );
}
function ChangePasswordModal({ t, user, onPasswordChanged, onClose, mode = 'voluntary', showToast }) {
  // mode: 'voluntary' (from header button) | 'suggestion' (soft prompt on default password) | 'forced' (blocking)
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    if (next.length < 8) { showToast(t.passwordTooShort, 'error'); return; }
    if (next !== confirm) { showToast(t.passwordMismatch, 'error'); return; }
    setBusy(true);
    // Check the current password first (not needed when arriving from a "forgot password" e-mail)
    if (mode !== 'recovery' && !(await checkPassword(user.email, current))) {
      setBusy(false);
      showToast(t.wrongCurrent, 'error');
      return;
    }
    const result = await authChangePw(next);
    if (result.error) {
      setBusy(false);
      showToast(Ls('Password update failed: ', 'No se pudo cambiar la contraseña: ') + result.error, 'error');
      return;
    }
    onPasswordChanged(next);   // parent updates user state (suggestPasswordChange flag cleared server-side by authChangePw)
    showToast(t.passwordUpdated);
    setTimeout(() => onClose(), 300);
  }

  // Generate a strong readable password: 4 words + 2 digits + a symbol
  // Avoids ambiguous chars, easy-ish to type on mobile
  function generateStrong() {
    const words = ['River', 'Steel', 'Cobalt', 'Falcon', 'Anvil', 'Quartz', 'Timber', 'Slate',
                   'Cedar', 'Ember', 'Ridge', 'Onyx', 'Iron', 'Bison', 'Hawk', 'Forge',
                   'Basalt', 'Meadow', 'Copper', 'Willow', 'Granite', 'Vector', 'Beacon'];
    const symbols = '!@#$%&*';
    const w1 = words[Math.floor(Math.random() * words.length)];
    const w2 = words[Math.floor(Math.random() * words.length)];
    const digits = Math.floor(10 + Math.random() * 90);
    const sym = symbols[Math.floor(Math.random() * symbols.length)];
    const pw = `${w1}-${w2}-${digits}${sym}`;
    setNext(pw);
    setConfirm(pw);
    showToast(t.suggestedPasswordUsed);
  }

  const title = mode === 'forced' ? t.mustChangeTitle
              : mode === 'suggestion' ? t.suggestChangeTitle
              : mode === 'recovery' ? Ls('Choose a new password', 'Elija una contraseña nueva')
              : t.changePassword;
  const hint = mode === 'forced' ? t.mustChangeHint
             : mode === 'suggestion' ? t.suggestChangeHint
             : null;
  const canDismiss = mode !== 'forced';
  /* patch SUBUX: Escape closes it (like a tap outside) */
  React.useEffect(() => { if (!canDismiss) return undefined; const k = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [canDismiss, onClose]);

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.85)',
      zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }} onClick={canDismiss ? onClose : undefined}>
      <div style={{
        background: '#fff', borderRadius: styles.radiusLg, padding: 28,
        maxWidth: 460, width: '100%', boxShadow: styles.shadowLg,
      }} onClick={e => e.stopPropagation()}>
        <h2 style={{
          fontFamily: styles.fontBody, fontSize: 20, fontWeight: 700,
          letterSpacing: '-0.02em', color: styles.navy, marginBottom: 6, marginTop: 0,
        }}>{title}</h2>
        {hint && (
          <div style={{ fontSize: 13, color: styles.text2, marginBottom: 18, lineHeight: 1.5 }}>
            {hint}
          </div>
        )}
        {mode !== 'recovery' && (
          <Field label={t.currentPassword}>
            <input type="password" style={inputStyle} value={current}
              onChange={e => setCurrent(e.target.value)}
              autoFocus autoComplete="current-password" />
          </Field>
        )}
        <Field label={t.newPassword}>
          <input type="password" style={inputStyle} value={next}
            onChange={e => setNext(e.target.value)}
            autoComplete="new-password" />
          <button type="button" onClick={generateStrong} style={{
            marginTop: 6, background: 'transparent', border: 'none',
            color: styles.accentDk, cursor: 'pointer', fontSize: 12,
            fontWeight: 600, padding: 0,
          }}>{t.suggestStrongPassword}</button>
        </Field>
        <Field label={t.confirmPassword}>
          <input type="password" style={inputStyle} value={confirm}
            onChange={e => setConfirm(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            autoComplete="new-password" />
        </Field>
        <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          {mode === 'suggestion' && (
            <Btn variant="ghost" onClick={onClose} disabled={busy}>{t.keepDefaultForNow}</Btn>
          )}
          {(mode === 'voluntary' || mode === 'recovery') && (
            <Btn variant="ghost" onClick={onClose} disabled={busy}>{t.cancel}</Btn>
          )}
          <Btn icon={Check} onClick={submit} disabled={busy}>{t.changePassword}</Btn>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   MAIN APP
   ============================================================ */
/* 33.151: a customer's portal link opened on the bid site goes to the GrayCo Portal (the code stays after the #) */
(function(){ try { const m = /(?:^#|&)t=([A-Za-z0-9_-]{43})(?:&|$)/.exec(window.location.hash || ''); if (m && !EMBEDDED) window.location.replace(PORTAL_URL + '/#t=' + m[1]); } catch (e) { /* ignore */ } })();
/* patch SUBPRICE: the banner's "Not now" is kept on the profile (spBannerOffAt) and on this device */
function spBannerHidden(){ try { return localStorage.getItem('gc_sp_banner_off') === '1'; } catch (e) { return false; } }
function spBannerHide(){ try { localStorage.setItem('gc_sp_banner_off', '1'); } catch (e) { /* ignore */ } }
function savedLang(){ try { const v = localStorage.getItem('gc_lang'); return v === 'es' ? 'es' : 'en'; } catch (e) { return 'en'; } }

/* patch MEASURE: bids.grayco-cs.com/#measure=<ticket> — a CRM job's plan opened from portal.grayco-cs.com (no bid-site sign-in) */
export default function App() {
  const m = typeof location !== 'undefined' && /^#measure=([A-Za-z0-9_.-]+)/.exec(location.hash || '');
  if (m) return <MeasureFromPortal ticket={m[1]} lang={savedLang()} />;
  return <BidApp />;
}
function BidApp() {
  const [lang, setLangRaw] = useState(savedLang);
  const setLang = (l) => { setLangRaw(l); try { localStorage.setItem('gc_lang', l); } catch (e) { /* ignore */ } };
  const [users, setUsers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [bids, setBids] = useState([]);
  const [links, setLinks] = useState([]);
  const [estimates, setEstimates] = useState([]);
  const [activity, setActivity] = useState([]);   // {id, jobId, userId, kind: 'view'|'download', at, planName?}
  const [invites, setInvites] = useState([]);     // {id, jobId, email, token, createdAt, createdBy, usedBy?}
  const [messages, setMessages] = useState([]);   // {id, jobId, senderId, senderName, senderCompany, senderRole, body, at, readBy: []}
  const [questions, setQuestions] = useState([]); // 33.151 pre-bid Q&A: {id, jobId, body, attachments, at, answer, visibility, num}
  const [mquotes, setMquotes] = useState([]);     // patch SUPPLIER: material quotes {id, jobId, userId, lines, total, status}
  const [planReqs, setPlanReqs] = useState([]), [inbox, setInbox] = useState(null), inboxKeep = useRef({});   // patch BIDINBOX: 💬 Messages (staff; null = this person has none)
  const takeInbox = data => { setPlanReqs(prev => data.planreqs || prev); setInbox(prev => !data.bidinbox ? null : data.bidinbox.err && prev && !prev.err ? prev : data.bidinbox.err ? { off: [], crm: {}, jobs: [], err: true } : data.bidinbox); };
  const [acks, setAcks] = useState([]);           // patch SYS2: {id, jobId, num, userId, at} — "I acknowledge addendum #n"
  const [subDocs, setSubDocs] = useState({});  // { userId: docs[] }
  const [docOpen, setDocOpen] = useState('');   // patch DENYNOTE: the paper type 📷 Upload a clearer copy opens
  const [user, setUser] = useState(null);
  const [impersonatedFrom, setImpersonatedFrom] = useState(null);  // holds real admin user when previewing as sub
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [view, setView] = useState(() => { try { return new URLSearchParams(window.location.search).get('view') === 'subgroups' ? 'subgroups' : 'jobs'; } catch (e) { return 'jobs'; } });   /* patch SUBGROUPS2: the CRM's 👷 Subs → 👥 Sub groups link */
  const [activeJob, setActiveJob] = useState(null);
  const rcPapers = usePaperState();   /* patch SUBUX: the server's papers check (DeniedPapers loads it) for "Your next steps" */
  /* patch BIDPOST: the open job follows the job list (plans just uploaded, a plan link just added show at once) */
  useEffect(() => { setActiveJob(prev => prev ? (jobs.find(j => j.id === prev.id) || prev) : prev); }, [jobs]);
  /* patch BIDREMIND2: a reminder e-mail's link (?open=<job id>) opens that job once the list is loaded */
  const openWanted = useRef((() => { try { return new URLSearchParams(window.location.search).get('open') || ''; } catch (e) { return ''; } })());
  /* patch BIDINBOX: 💬 Messages — made from what the page already loaded */
  const hasInbox = !!user && user.role === 'admin' && !impersonatedFrom && !!inbox;
  const inboxList = useMemo(() => hasInbox ? inboxEntries({ jobs, users, questions, messages, planreqs: planReqs, box: inbox }) : [], [hasInbox, jobs, users, questions, messages, planReqs, inbox]);
  const inboxN = inboxWaiting(inboxList).length;
  const inboxReload = async keys => { const { data } = await api('load', { keys }); rememberLoaded(keys, data); if (data.jobs) setJobs(data.jobs); if (data.messages) setMessages(data.messages); if (data.planreqs) setPlanReqs(data.planreqs); if (data.bidinbox) takeInbox(data); };
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [toast, setToast] = useState(null);
  const t = T[lang];
  setCurLang(lang);   /* patch BIDES: dates, lists and typed words follow the language picked */
  useStaticLang(lang);

  const showToast = (msg, kind = 'success') => {
    if (kind === 'error' && failSaid(msg)) return;   /* patch FAILMAIL: the bar with ✉️ already says it */
    setToast({ msg, kind });
    setTimeout(() => setToast(null), kind === 'error' ? 10000 : 3500);
  };
  /* patch BIDREMIND2 · LATEBID (after loading / showToast exist) */
  /* patch SUBAUTO: the expiry e-mail's link (?go=docs&paper=<type>) opens My Documents on that paper once they are signed in */
  const docsWanted = useRef((() => { try { const q = new URLSearchParams(window.location.search); return q.get('go') === 'docs' ? (q.get('paper') || 'insurance_general') : ''; } catch (e) { return ''; } })());
  useEffect(() => { const ty = docsWanted.current; if (!ty || !user || loading || user.role === 'admin') return; docsWanted.current = ''; setDocOpen(/^(w9|insurance_general|insurance_workers_comp|license)$/.test(ty) ? ty : 'insurance_general'); setActiveJob(null); setView('mySettings'); }, [user, loading]);
  useEffect(() => { try { if (window._gcFieldWatch) window._gcFieldWatch.set({ app: 'bids', role: !user ? 'signed-out' : (user.role === 'sub' ? 'sub' : (window.__gcBidOwner === true ? 'owner' : 'staff')), view: activeJob ? 'job' : String(view || 'jobs') }); } catch (e) { /* ignore */ } }, [user, view, activeJob]);   /* patch FIELDWATCH: the screen name and the ROLE only (never the job, never the person) */
  useEffect(() => { const id = openWanted.current; if (!id) return; const j = jobs.find(x => x.id === id); if (j) { openWanted.current = ''; setActiveJob(j); }
    else if (!loading && user) { openWanted.current = ''; showToast(t.jobNotFound, 'error'); } }, [jobs, loading, user]);   /* patch LATEBID: a job they may not see (a past-due one they never had) → "not found" */

  // Load everything this person may see (the server filters it), after sign-in.
  async function loadAll(u) {
    const subKey = u.role === 'admin' ? 'subdocs:*' : `subdocs:${u.id}`;
    const data = await sloadMany([...COLLECTIONS, ...(u.role === 'admin' ? ['planreqs', 'bidinbox'] : []), subKey]);   /* patch BIDINBOX */
    if (u.role === 'admin') takeInbox(data);
    setUsers(data.users || []);
    setJobs(data.jobs || []);
    setBids(data.bids || []);
    setLinks(data.links || []);
    setEstimates(data.estimates || []);
    setActivity(data.activity || []);
    setInvites(data.invites || []);
    setMessages(data.messages || []);
    setQuestions(data.questions || []);
    setAcks(data.acks || []);
    setMquotes(data.mquotes || []);
    setSubDocs(u.role === 'admin' ? (data[subKey] || {}) : { [u.id]: data[subKey] || [] });
    const fresh = (data.users || []).find(x => x.id === u.id);
    if (fresh) setUser(prev => (prev && prev.id === fresh.id ? { ...prev, ...fresh } : prev));
  }

  /* patch BIDNOLOAD: the first load failed (weak signal, a busy minute) → "The jobs did not load" + Try again; read again by itself when
     the signal is back or the page is looked at (and with the page's own minute refresh) */
  const [loadFail, setLoadFail] = useState(false);
  useEffect(() => {
    if (!loadFail || !user) return;
    const again = () => { if (!document.hidden) loadAll(user).then(() => setLoadFail(false)).catch(() => { /* the button stays */ }); };
    window.addEventListener('online', again); document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadFail, user && user.id]);

  async function startSession(u) {
    keepSignedIn();   // patch SUBSESS: renew the sign-in before it runs out, and whenever the page comes back
    setLoading(true);
    try {
      setUser(u);
      setView(prev => (u.role === 'sub' && !u.approved && !u.mayBid) ? 'mySettings' : (prev === 'subgroups' && u.role !== 'sub' ? 'subgroups' : 'jobs'));   /* patch SUBGROUPS2: keep ?view=subgroups through sign-in */
      setActiveJob(null);
      setLoadFail(false);
      await loadAll(u);
    } catch (e) {
      console.error('Load failed:', e);
      setLoadFail(true);   /* patch BIDNOLOAD: the lists never came: say that, never "No open jobs at this time" */
      showToast(e.message || Ls('Could not load the portal.', 'No se pudo cargar el portal.'), 'error');
    } finally {
      setLoading(false);
    }
  }

  /* patch SUBSESS: opening the page with a saved sign-in. No signal / a GrayCo hiccup → "Reconnecting…" (still signed in,
     tried again every 15 s, when back online and when the page is shown) — never the sign-in screen. */
  const [reconnect, setReconnect] = useState(false);
  const restoring = useRef(false);
  async function restore(rec) {
    if (restoring.current) return;
    restoring.current = true;
    try {
      const restored = await getCurrentUser();
      setReconnect(false);
      if (restored) {
        await startSession(restored);
        if (rec && rec.recovery) setShowChangePassword('recovery');
        return;
      }
    } catch (e) {
      if (e && e.transient && hasSession()) { keepSignedIn(); setReconnect(true); setLoading(false); return; }
      console.warn('session restore failed', e);
    } finally { restoring.current = false; }
    setLoading(false);
  }
  useEffect(() => {
    onApiFail(siteFailed);   /* patch FAILMAIL */
    setSaveErrorHandler((msg, key, e) => { if (!(e && (e.status || e.offline))) siteFailed({ call: 'save', key, message: msg }); showToast(msg, 'error'); });
    setPageViewer(viewInPage); setInfoHandler(msg => showToast(msg));   /* patch PREVIEWFIX */
    setDownloadReporter(reportError);   /* patch DLFIX: each failed download → the bid-site error log / digest, kind 'download' */
    (async () => {
      let rec = null;
      try {
        /* patch SUBREVIEW: opened from the GrayCo Portal, already signed in (one-time #gch=) */
        const ho = await takeHandoffFromUrl();
        if (ho && ho.error) showToast(ho.error, 'error');
      } catch (e) { console.warn('portal handoff failed', e); }
      try {
        // Back from a "forgot password" e-mail?
        rec = await takeRecoveryFromUrl();
        if (rec && rec.error) showToast(rec.error, 'error');
      } catch (e) {
        console.warn('recovery link failed', e);
      }
      await restore(rec);
    })();
    // The sign-in really ended (refused, or Log Out in another tab): back to the sign-in screen.
    const off = onSignedOut(() => { setReconnect(false); setUser(prev => { if (prev) showToast(T[savedLang()].signInEnded, 'error'); return null; }); setImpersonatedFrom(null); setView('jobs'); setActiveJob(null); });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!reconnect) return;
    const again = () => { if (!document.hidden) restore(); };
    const iv = setInterval(again, 15e3);
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(iv); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconnect]);

  // New bids, messages and jobs from other people show up within a minute.
  useEffect(() => {
    if (!user || loading) return;
    let ticking = false;   /* patch BIDPATH LOADRETRY: a slow minute's load is never doubled by the next tick */
    const tick = async () => {
      if (document.hidden || savesPending() || ticking) return;
      const gen = saveGeneration();
      ticking = true;
      try {
        const subKey = user.role === 'admin' ? 'subdocs:*' : `subdocs:${user.id}`;
        const keys = [...COLLECTIONS, ...(user.role === 'admin' ? ['planreqs', 'bidinbox'] : []), subKey];   /* patch BIDINBOX */
        const { data } = await api('load', { keys });
        if (saveGeneration() !== gen || savesPending()) return;   // something was saved meanwhile; next time
        await sloadManyApply(keys, data);
      } catch (e) { /* quiet: next tick */ } finally { ticking = false; }
    };
    async function sloadManyApply(keys, data) {
      rememberLoaded(keys, data); setLoadFail(false);   /* patch BIDNOLOAD */
      if (user.role === 'admin') takeInbox(data);   /* patch BIDINBOX */
      setUsers(data.users || []);
      setJobs(data.jobs || []);
      setBids(data.bids || []);
      setLinks(data.links || []);
      setEstimates(data.estimates || []);
      setActivity(data.activity || []);
      setInvites(data.invites || []);
      setMessages(data.messages || []);
      setQuestions(data.questions || []);
      setAcks(data.acks || []);
      setMquotes(data.mquotes || []);
      const subKey = keys[keys.length - 1];
      setSubDocs(user.role === 'admin' ? (data[subKey] || {}) : { [user.id]: data[subKey] || [] });
      setActiveJob(prev => prev ? ((data.jobs || []).find(j => j.id === prev.id) || prev) : prev);
    }
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user && user.id, loading]);

  // Persist whenever data changes — wrapped in try/catch so storage errors never crash the app
  useEffect(() => {
    if (loading || !user) return;
    sset('users', users).catch(e => console.warn('users save failed', e));
  }, [users, loading]);
  useEffect(() => {
    if (loading || !user) return;
    (async () => {
      try {
        for (const job of jobs) {
          if (job.plans && job.plans.some(p => (p.dataUrl && p.dataUrl.startsWith('data:')) || (p.fileRef && !p.dataUrl))) {   /* patch BIGUPLOAD */
            await savePlansFor(job.id, job.plans);
          }
        }
        const jobsLite = jobs.map(j => ({ ...j, plans: stripPlanBinaries(j.plans) }));
        await sset('jobs', jobsLite);
      } catch (e) {
        console.error('Job persistence failed:', e);
      }
    })();
  }, [jobs, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('bids', bids).catch(e => console.warn('bids save failed', e));
  }, [bids, loading]);
  useEffect(() => {   /* patch SUPPLIER */
    if (loading || !user) return;
    sset('mquotes', mquotes).catch(e => console.warn('quotes save failed', e));
  }, [mquotes, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('links', links).catch(e => console.warn('links save failed', e));
  }, [links, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('estimates', estimates).catch(e => console.warn('estimates save failed', e));
  }, [estimates, loading]);
  useEffect(() => {
    if (loading || !user) return;
    // Cap activity log at 5000 entries to keep storage size reasonable
    const capped = activity.slice(-5000);
    sset('activity', capped).catch(e => console.warn('activity save failed', e));
  }, [activity, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('invites', invites).catch(e => console.warn('invites save failed', e));
  }, [invites, loading]);

  useEffect(() => {
    if (loading || !user) return;
    // Cap messages at 10000 entries globally
    const capped = messages.slice(-10000);
    sset('messages', capped).catch(e => console.warn('messages save failed', e));
  }, [messages, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('questions', questions).catch(e => console.warn('questions save failed', e));
  }, [questions, loading]);
  useEffect(() => {
    if (loading || !user) return;
    sset('acks', acks).catch(e => console.warn('acks save failed', e));
  }, [acks, loading]);

  // Persist login session so page refreshes don't log people out.
  // patch SUBSESS: the sign-in is kept by src/auth.js (browser key gc_auth_v1; there is no Supabase client library and no
  // "persistSession" option here): renewed before it runs out, kept through no-signal / server hiccups, one tab renews at a
  // time. No idle timeout, ever. Only Log Out (or Supabase refusing the refresh token twice) signs a sub out.

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh', background: styles.cream,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        fontFamily: styles.fontBody, gap: 24,
      }}>
        <style>{fontImport}</style>
        <GrayCoLogo size="lg" variant="navy" />
        <Loader2 size={28} className="spin" color={styles.accent} />
      </div>
    );
  }

  // patch SUBSESS: signed in, but GrayCo cannot be reached right now
  if (!user && reconnect) {
    return (
      <div data-gc-reconnect="1" style={{
        minHeight: '100vh', background: styles.cream,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        fontFamily: styles.fontBody, gap: 18, padding: 24, textAlign: 'center',
      }}>
        <style>{fontImport}</style>
        <GrayCoLogo size="lg" variant="navy" />
        <Loader2 size={24} className="spin" color={styles.accent} />
        <div style={{ fontWeight: 600, fontSize: 18, color: styles.navy }}>{t.reconnecting}</div>
        <div style={{ maxWidth: 420, color: styles.text2, fontSize: 14 }}>{t.reconnectNote}</div>
        <Btn variant="primary" onClick={() => restore()}>{t.retryNow}</Btn>
      </div>
    );
  }

  /* the toast — signed in or not (patch PORTALTAPS: on the sign-in screen "Forgot password? → Send the link" said nothing, the toast was only drawn for a signed-in user) */
  const toastEl = toast && (
          <div className="fade-in" onClick={() => setToast(null)} style={{
            position: 'fixed', bottom: 24, right: 24, zIndex: 1000,
            background: toast.kind === 'error' ? styles.red : styles.green,
            color: '#fff', padding: '14px 20px', borderRadius: styles.radius,
            boxShadow: styles.shadowLg, fontWeight: 600,
            display: 'flex', alignItems: 'flex-start', gap: 10, maxWidth: 480,
            cursor: 'pointer', lineHeight: 1.4, letterSpacing: '-0.01em',
          }}>
            <span style={{ flexShrink: 0, paddingTop: 1 }}>
              {toast.kind === 'error' ? <AlertCircle size={18} /> : <Check size={18} />}
            </span>
            <span style={{ wordBreak: 'break-word' }}>{toast.msg}</span>
            <span style={{ flexShrink: 0, opacity: 0.7, fontSize: 11, paddingLeft: 6 }}>✕</span>
          </div>
  );

  // ============ AUTH SCREENS ============
  if (!user) {
    return (
      <>
        <style>{fontImport}</style>
        <AuthScreen
          t={t} lang={lang} setLang={setLang}
          mode={authMode} setMode={setAuthMode}
          onLogin={(u) => startSession(u)}
          showToast={showToast}
        />
        {toastEl}
        <FailMailBar clearToast={() => setToast(null)} user={user} users={users} activeJob={activeJob} />
        <DlFailBar t={t} user={user} jobs={jobs} users={users} activeJob={activeJob} setActiveJob={setActiveJob} setView={setView} />
      </>
    );
  }

  // patch OWNANS: GrayCo's password → "Set your own password" first (never while an admin previews as a sub)
  if (user.suggestPasswordChange === true && !impersonatedFrom) {
    return (
      <>
        <style>{fontImport}</style>
        <SetOwnPasswordStep user={user}
          onDone={() => {
            setUsers(users.map(u => u.id === user.id ? { ...u, suggestPasswordChange: false } : u));
            setUser({ ...user, suggestPasswordChange: false });
            showToast(t.passwordUpdated);
          }}
          onSignOut={async () => { await authSignOut(); setUser(null); setImpersonatedFrom(null); setView('jobs'); setActiveJob(null); }} />
        {toastEl}
        <FailMailBar clearToast={() => setToast(null)} user={user} users={users} activeJob={activeJob} />
        <DlFailBar t={t} user={user} jobs={jobs} users={users} activeJob={activeJob} setActiveJob={setActiveJob} setView={setView} />
      </>
    );
  }

  // ============ MAIN SHELL ============
  const isAdmin = user.role === 'admin';

  const isSupplier = user.role === 'supplier';   /* patch SUPPLIER */
  const pendingApproval = (user.role === 'sub' || isSupplier) && !user.approved && !user.mayBid;   /* patch PORTALOPEN: a not-yet-approved sub bids now; award waits for approval */
  const finishGate = false;   /* patch PLANDLHOT (owner 12/14: "Let everyone download the plans"): no full-page wall — FinBanner below (jobs, plans and bids stay open) */
  /* patch SUBUX: the "Your next steps" card (Open Jobs / My Documents) and where its buttons go */
  const rcHere = user.role === 'sub' && !impersonatedFrom && !finishGate && !activeJob && (view === 'jobs' || view === 'mySettings');
  const rcOn = rcHere && rcShowing(user, subDocs[user.id], rcPapers);
  const rcGo = (what, ty) => {
    setActiveJob(null);
    if (what === 'doc') { setDocOpen(ty); setView('mySettings'); setTimeout(() => { try { const el = document.querySelector('[data-doc-type="1"]'); if (el) el.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0); } catch (e) { /* ignore */ } }, 250); return; }
    if (view === 'jobs' && document.querySelector('[data-tradeneed]')) { try { document.querySelector('[data-tradeneed]').scrollIntoView({ block: 'start' }); } catch (e) { /* ignore */ } return; }
    setView('mySettings'); setTimeout(() => { try { const b = document.querySelector('[data-cp-edit="1"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); } } catch (e) { /* ignore */ } }, 250);
  };   /* patch SUBTRADES: approved from this release on + no description / service area → "Finish your profile" first */
  const navTabs = pendingApproval ? [
    { id: 'mySettings', label: t.mySettings, icon: Settings },
  ] : isAdmin ? [
    { id: 'jobs', label: t.jobs, icon: Briefcase },
    ...(hasInbox ? [{ id: 'inbox', label: '💬 ' + Ls('Messages', 'Mensajes'), icon: MessageSquare, n: inboxN }] : []),   /* patch BIDINBOX: always up top, with how many wait */
    { id: 'addJob', label: t.addJob, icon: Plus },
    { id: 'allBids', label: t.allBids, icon: ClipboardList },
    { id: 'estimating', label: t.estimating, icon: TrendingUp },
    { id: 'archive', label: t.planArchive, icon: Building2 },
    { id: 'pending', label: t.pendingSubs, icon: UserCheck },
    { id: 'subs', label: t.approvedSubs, icon: Users },
    { id: 'subgroups', label: '👥 ' + (curLang() === 'es' ? 'Grupos de subs' : 'Sub groups'), icon: Users },   /* patch SUBGROUPS2 */
    { id: 'suppliers', label: t.approvedSuppliers, icon: Building2 },
    { id: 'team', label: t.teamMembers, icon: Shield },
    { id: 'links', label: t.adminLinks, icon: LinkIcon },
    { id: 'bidmail', label: '📧 ' + t.bidMail, icon: Mail },   /* patch BIDSITE3 */
  ] : isSupplier ? [
    { id: 'jobs', label: t.jobs, icon: Briefcase },
    { id: 'myQuotes', label: t.myQuotes, icon: FileText },
    { id: 'myWork', label: t.myWork, icon: DollarSign },
    { id: 'mySettings', label: t.mySettings, icon: Settings },
  ] : bidsTabs(true).map((x, i) => ({ ...x, icon: [Briefcase, DollarSign, Settings][i] }));   /* patch SUBSIMPLE3: a sub sees three areas (My bids, My work, Settings were tabs) */

  return (
    <>
      <style>{fontImport}</style>
      <div style={{
        minHeight: '100vh', background: styles.cream,
        fontFamily: styles.fontBody, color: styles.text,
        display: 'flex', flexDirection: 'column',
      }}>
        {/* HEADER */}
        <header style={{
          background: '#fff', color: styles.text,
          borderBottom: `1px solid ${styles.border}`,
          boxShadow: styles.shadowSm,
        }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '18px 28px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <GrayCoLogo size={isAdmin ? "sm" : "md"} variant="navy" />
              <div style={{
                paddingLeft: 20, borderLeft: `1px solid ${styles.border}`,
                display: 'flex', flexDirection: 'column', gap: 2,
              }}>
                <div style={{
                  fontFamily: styles.fontBody, fontSize: 15, fontWeight: 700,
                  color: styles.navy, letterSpacing: '-0.02em',
                  lineHeight: 1.1,
                }}>{t.appName}</div>
                <div style={{ fontSize: 11, color: styles.text3, letterSpacing: '-0.005em' }}>
                  {t.appTag}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              {user.role === 'sub' && !impersonatedFrom && <BnBell jobs={jobs} lang={lang} onOpen={j => { setView('jobs'); setActiveJob(j); }} />}   {/* patch BIDNOTE */}
              <LangToggle lang={lang} setLang={(l) => { setLang(l); if (user && user.role === 'sub' && !impersonatedFrom && user.lang !== l) { setUsers(users.map(u => u.id === user.id ? { ...u, lang: l } : u)); setUser({ ...user, lang: l }); } }} />
              {(user.role === 'sub' || user.role === 'supplier') && a2hsAvailable() && (   /* patch A2HS: always here (outside the installed app) */
                <button type="button" id="bids-a2-btn" onClick={a2hsOpen} aria-label={A2T[lang === 'es' ? 'es' : 'en'].btn} title={A2T[lang === 'es' ? 'es' : 'en'].btn}
                  style={{ minHeight: 40, padding: '0 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', background: '#fff', color: styles.navy, border: `1px solid ${styles.navy}`, borderRadius: styles.radiusFull, fontFamily: styles.fontBody }}>
                  📲 {A2T[lang === 'es' ? 'es' : 'en'].btn}
                </button>
              )}
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: '-0.01em' }}>{user.name}</div>
                <div style={{ fontSize: 11, color: styles.text2 }}>
                  {user.company} · {isAdmin ? t.admin : isSupplier ? t.supplierL : t.sub}
                </div>
              </div>
              {isAdmin && !impersonatedFrom && (
                <Btn variant="ghost" size="sm" icon={Eye}
                  onClick={() => {
                    const demoSub = users.find(u => u.role === 'sub' && u.approved);
                    if (!demoSub) {
                      showToast(Ls('There is no approved subcontractor to preview yet.', 'Todavía no hay un subcontratista aprobado para ver.'), 'error');
                      return;
                    }
                    setImpersonatedFrom(user);
                    setUser(demoSub);
                    setView('jobs');
                    setActiveJob(null);
                    showToast(t === T.es ? `Viendo el portal como ${demoSub.name}.` : `Previewing portal as ${demoSub.name}.`);
                  }}>
                  {t === T.es ? 'Ver como sub' : 'View as Sub'}
                </Btn>
              )}
              {!impersonatedFrom && !EMBEDDED && (
                <Btn variant="ghost" size="sm" icon={Settings}
                  onClick={() => setShowChangePassword(true)}>
                  {t.changePassword}
                </Btn>
              )}
              {!EMBEDDED && (
                <Btn variant="ghost" size="sm" icon={LogOut}
                  onClick={async () => { await authSignOut(); setUser(null); setImpersonatedFrom(null); setView('jobs'); setActiveJob(null); }}>
                  {t.logout}
                </Btn>
              )}
            </div>
          </div>

          {/* Change Password modal — voluntary from header OR soft suggestion when default password */}
          {showChangePassword && !impersonatedFrom && (   /* patch OWNANS: no "suggestion" pop-up any more — the step above */
            <ChangePasswordModal
              t={t} user={user}
              mode={showChangePassword === 'recovery' ? 'recovery' : 'voluntary'}
              showToast={showToast}
              onPasswordChanged={(newPw) => {
                // Update both the users list AND the current user state atomically
                setUsers(users.map(u => u.id === user.id ? { ...u, suggestPasswordChange: false } : u));
                setUser({ ...user, suggestPasswordChange: false });
              }}
              onClose={() => {
                setShowChangePassword(false);
                // If they dismissed a suggestion prompt, mark the flag off so we don't nag them again this session
                if (user.suggestPasswordChange) {
                  setUsers(users.map(u => u.id === user.id ? { ...u, suggestPasswordChange: false } : u));
                  setUser({ ...user, suggestPasswordChange: false });
                }
              }}
            />
          )}

          {/* NAV TABS — pill style */}
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 28px 14px' }}>
            <div className="nav-tabs" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {navTabs.map(tab => {
                const active = view === tab.id || (tab.alias || []).includes(view);   /* patch SUBSIMPLE3 */
                const Icon = tab.icon;
                return (
                  <button key={tab.id} type="button" role="tab" aria-selected={active} data-nav={tab.id}
                    onClick={() => { if (tab.id === 'inbox') inboxKeep.current = {}; setView(tab.id); setActiveJob(null); setDocOpen(''); }}
                    style={{
                      background: active ? styles.navy : 'transparent',
                      color: active ? '#fff' : styles.text2,
                      border: 'none', cursor: 'pointer',
                      padding: '9px 16px', display: 'flex', alignItems: 'center', gap: 8,
                      fontFamily: styles.fontBody, fontWeight: 600, fontSize: 13,
                      borderRadius: styles.radiusFull,
                      transition: 'all 150ms', letterSpacing: '-0.01em',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.background = styles.surface; }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent'; }}>
                    <Icon size={15} />
                    <span className="nav-tab-label">{tab.label}</span>
                    {tab.n > 0 && <span data-nav-n={tab.n} aria-label={tab.n + ' ' + Ls('to answer', 'por responder')} style={{ background: '#B91C1C', color: '#fff', borderRadius: 999, padding: '1px 7px', fontSize: 12, fontWeight: 800, lineHeight: 1.4 }}>{tab.n}</span>}   {/* patch BIDINBOX */}
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* IMPERSONATION BANNER — shows when an admin is viewing as a sub */}
        {impersonatedFrom && (
          <div style={{
            background: styles.accent, color: styles.navy,
            padding: '10px 28px', fontSize: 13, fontWeight: 600,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            gap: 12, flexWrap: 'wrap', letterSpacing: '-0.01em',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Eye size={16} />
              <span>{Ls('Previewing as subcontractor', 'Viendo como subcontratista')} <strong>{user.name}</strong> ({user.company})</span>
            </div>
            <button onClick={() => {
              setUser(impersonatedFrom);
              setImpersonatedFrom(null);
              setView('jobs');
              setActiveJob(null);
              showToast(Ls('Returned to admin view.', 'De vuelta a la vista de administrador.'));
            }} style={{
              background: styles.navy, color: '#fff', border: 'none',
              padding: '6px 14px', borderRadius: styles.radiusFull,
              fontFamily: 'inherit', fontWeight: 600, fontSize: 12,
              cursor: 'pointer', letterSpacing: '-0.01em',
            }}>{Ls('← Return to Admin View', '← Volver a la vista de administrador')}</button>
          </div>
        )}

        {sfShows(user) && !impersonatedFrom && <SignupFix user={user} showToast={showToast} goDoc={ty => rcGo('doc', ty)} goProfile={() => rcGo('profile')}
          onDone={u => setUser(prev => (prev ? { ...prev, ...u } : prev))} />}
        {pendingApproval && !(sfShows(user) && !impersonatedFrom) && (
          <div id="bids-waiting" style={{
            background: styles.accentSoft, color: styles.navy, padding: '12px 28px', fontSize: 13,
            fontWeight: 600, borderBottom: `1px solid ${styles.border}`, lineHeight: 1.5,
          }}>
            <div style={{ maxWidth: 1280, margin: '0 auto' }}>{user.bidsRevoked ? t.bidsOff : t.pendingBanner}</div>
          </div>
        )}
        {user.role === 'sub' && !user.approved && user.mayBid && !impersonatedFrom && (   /* patch PORTALOPEN */
          <div id="bids-maybid" data-maybid="1" style={{ background: '#ECFDF5', color: '#065F46', padding: '10px 28px', fontSize: 13, fontWeight: 600, borderBottom: '1px solid #A7F3D0', lineHeight: 1.5 }}>
            <div style={{ maxWidth: 1280, margin: '0 auto' }}>{lang === 'es' ? '✅ Ya puede ver sus trabajos, abrir y medir los planos y mandar su oferta. GrayCo aprueba su cuenta (y sus papeles) antes de adjudicar una oferta.' : '✅ You can see your jobs, open and measure the plans and send your bid now. GrayCo approves your account (and papers) before a bid is awarded.'}</div>
          </div>
        )}
        {user.role === 'sub' && !EMBEDDED && !pendingApproval && user.approved && (   /* patch SUBUX: not while GrayCo has not approved them yet */
          <div id="portal-card" style={{ background: styles.navy, color: '#fff', padding: '10px 28px', fontSize: 13, lineHeight: 1.5 }}>
            <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>{t.portalCard}</span>
              <a href={PORTAL_URL + '/'} data-portal-handoff="1" onClick={async (e) => { e.preventDefault(); window.location.href = await portalHandoffUrl(PORTAL_URL + '/'); }} style={{ color: styles.accent, fontWeight: 700, display: 'inline-block', padding: '10px 0' }}>{t.portalOpen}</a>{/* patch SUBREVIEW: opens the portal already signed in */}
            </div>
          </div>
        )}

        {user.role === 'sub' && !impersonatedFrom && <DeniedPapers t={t} docsKey={(subDocs[user.id] || []).map(d => d.id + (d.rejected ? 'x' : '')).join(',')} showToast={showToast}
          quietMissing={rcOn} quietWarn={rcHere}
          onBidSent={() => { api('load', { keys: ['bids'] }).then(r => { if (r && r.data && Array.isArray(r.data.bids)) { rememberLoaded(['bids'], r.data); setBids(r.data.bids); } }).catch(() => {}); }}
          onUpload={ty => { setDocOpen(ty); setActiveJob(null); setView('mySettings'); try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }} />}   {/* patch DENYNOTE */}
        {(user.role === 'sub' || user.role === 'supplier') && !impersonatedFrom && <DocExpiry lang={lang} docsKey={(subDocs[user.id] || []).map(d => d.id + (d.rejected ? 'x' : '')).join(',')}
          onUpload={ty => { setDocOpen(ty); setActiveJob(null); setView('mySettings'); try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }} />}   {/* patch SUBAUTO */}
        {!impersonatedFrom && <BidsA2hs lang={lang} user={user} />}   {/* patch A2HS */}
        {!impersonatedFrom && finishMissing(user).length > 0 && <FinBanner user={user} showToast={showToast} onDone={u2 => { setUser(u2); setUsers(users.map(x => x.id === u2.id ? { ...x, ...u2 } : x)); showToast(Ls('Thanks — your profile is finished.', 'Gracias — su perfil está completo.')); }} />}   {/* patch PLANDLHOT */}
        {/* MAIN CONTENT */}
        <main className="main-pad" style={{ flex: 1, maxWidth: 1280, margin: '0 auto', padding: '40px 28px', width: '100%' }}>
          {loadFail ? (
            <LoadFail retry={() => loadAll(user).then(() => setLoadFail(false))} />
          ) : finishGate ? (
            <FinishProfile user={user} showToast={showToast} onDone={u2 => { setUser(u2); setUsers(users.map(x => x.id === u2.id ? { ...x, ...u2 } : x)); showToast(Ls('Thanks — your profile is finished.', 'Gracias — su perfil está completo.')); try { window.location.reload(); } catch (e) { /* ignore */ } }} />
          ) : activeJob ? (
            <JobDetail t={t} job={activeJob} user={user} bids={bids} setBids={setBids}
              onBack={() => setActiveJob(null)} backLabel={view === 'inbox' ? Ls('← Back to messages', '← Volver a los mensajes') : ''} showToast={showToast}
              jobs={jobs} setJobs={setJobs} users={users} subDocs={subDocs}
              estimates={estimates} setEstimates={setEstimates}
              activity={activity} setActivity={setActivity}
              invites={invites} setInvites={setInvites}
              messages={messages} setMessages={setMessages}
              questions={questions} setQuestions={setQuestions}
              acks={acks} setAcks={setAcks}
              mquotes={mquotes} setMquotes={setMquotes}
              setView={v => { setActiveJob(null); setView(v); }} />   /* patch BIDSITEOK: "My Documents" from a job's bid form opened nothing (the job stayed on screen) */
          ) : (
            <>
              {isAdmin && view === 'jobs' && <ApologyCard showToast={showToast} />}   {/* patch PLANDLHOT */}
              {view === 'inbox' && hasInbox && <BidInbox t={t} entries={inboxList} jobs={jobs} users={users} invites={invites} user={user} box={inbox} keep={inboxKeep} setBox={setInbox} reload={inboxReload} loadPlans={loadPlansFor}
                needLabel={k => prLabel(t, k)} allRe={ALL_RE} showToast={showToast} onWhole={j => { setActiveJob(j); setTimeout(() => window.scrollTo(0, 0), 0); }}
                put={(col, rec) => { const f = l => l.some(x => x.id === rec.id) ? l.map(x => x.id === rec.id ? { ...x, ...rec } : x) : [...l, rec]; (col === 'questions' ? setQuestions : col === 'messages' ? setMessages : setPlanReqs)(f); }} />}   {/* patch BIDINBOX */}
              {rcHere && <ReadyChecklist key={'rc-' + user.id} t={t} user={user} docs={subDocs[user.id]} pending={pendingApproval} onGo={rcGo} />}   {/* patch SUBUX */}
              {view === 'jobs' && user && (user.role === 'sub' || user.role === 'supplier') && !(user.trades || []).filter(Boolean).length && !impersonatedFrom &&
                <TradeNeed t={t} showToast={showToast} onSave={tr => { setUsers(users.map(u => u.id === user.id ? { ...u, trades: tr } : u)); setUser({ ...user, trades: tr }); }} />}   {/* patch TRADENEED */}
              {view === 'jobs' && user && (user.role === 'sub' || user.role === 'supplier') && !impersonatedFrom && !spBannerHidden() && !rcOn &&
                <SpBanner user={user} onGo={() => { setView('mySettings'); setTimeout(() => { try { const el = document.getElementById('sp-profile'); if (el) { el.scrollIntoView({ block: 'start' }); const b = el.querySelector('[data-sp-edit]'); if (b) b.click(); } } catch (e) { /* ignore */ } }, 400); }}
                  onDismiss={() => { const at = new Date().toISOString(); spBannerHide(); setUsers(users.map(u => u.id === user.id ? { ...u, spBannerOffAt: at } : u)); setUser({ ...user, spBannerOffAt: at }); }} />}   {/* patch SUBPRICE: one-time, dismissible */}
              {view === 'subgroups' && isAdmin && <SubGroupsPanel showToast={showToast} />}   {/* patch SUBGROUPS2: the server answers only an Admin / estimator / office */}
              {user && user.role === 'sub' && !isAdmin && (view === 'jobs' || view === 'myBids') && <BidsSwitch view={view} setView={v => { setActiveJob(null); setView(v); }} />}   {/* patch SUBSIMPLE3 */}
              {(view === 'jobs' || (view === 'subgroups' && !isAdmin)) && <JobList t={t} jobs={jobs} user={user} users={users}
                invites={invites} onOpen={setActiveJob} bids={bids} />}
              {view === 'myJobs' && !isSupplier && <SubJobs setView={v => { setActiveJob(null); setView(v); }} />}   {/* patch SUBSIMPLE3 */}
              {view === 'myBids' && <MyBids t={t} bids={bids} jobs={jobs} user={user}
                onOpen={setActiveJob} />}
              {view === 'myWork' && (isSupplier ? <SupplierWork t={t} user={user} /> : <MyWork t={t} user={user} asAdmin={!!impersonatedFrom} />)}
              {view === 'myQuotes' && <MyQuotes t={t} mquotes={mquotes} jobs={jobs} user={user} onOpen={setActiveJob} />}
              {view === 'bidmail' && isAdmin && <BidMailPanel t={t} showToast={showToast} />}
              {view === 'suppliers' && <ApprovedSuppliers t={t} users={users} setUsers={setUsers} subDocs={subDocs} showToast={showToast} />}
              {view === 'mySettings' && <SubSettings key={'ss-' + docOpen} openType={docOpen} t={t} user={user}
                onSaveProfile={patch => {
                  setUsers(users.map(u => u.id === user.id ? { ...u, ...patch } : u));
                  setUser({ ...user, ...patch });
                }}
                subDocs={subDocs} setSubDocs={setSubDocs}
                bids={bids} jobs={jobs} showToast={showToast} />}
              {view === 'addJob' && <AddJob t={t} jobs={jobs} setJobs={setJobs}
                user={user} users={users} showToast={showToast} setView={setView} onOpen={setActiveJob} />}
              {view === 'allBids' && <AllBids t={t} bids={bids} jobs={jobs}
                users={users} onOpen={setActiveJob} />}
              {view === 'estimating' && <EstimatingTab t={t} estimates={estimates}
                setEstimates={setEstimates} jobs={jobs} bids={bids} users={users}
                onOpen={setActiveJob} showToast={showToast} />}
              {view === 'archive' && <PlanArchive t={t} jobs={jobs}
                onOpen={setActiveJob} />}
              {view === 'pending' && <PendingSubs t={t} users={users} setUsers={setUsers}
                subDocs={subDocs} showToast={showToast} />}   {/* patch SUBAPPRDOCS: their files + what they told us */}
              {view === 'subs' && <ApprovedSubs t={t} users={users} setUsers={setUsers}
                subDocs={subDocs} showToast={showToast} bids={bids} jobs={jobs} />}
              {view === 'team' && <TeamPage t={t} users={users} setUsers={setUsers}
                showToast={showToast} />}
              {view === 'links' && <AdminLinks t={t} links={links} setLinks={setLinks}
                showToast={showToast} />}
            </>
          )}
        </main>

        {/* LANGUAGE TOGGLE FOOTER */}
        <footer style={{
          borderTop: `1px solid ${styles.border}`, background: '#fff',
          padding: '16px 24px',
        }}>
          <div style={{ maxWidth: 1280, margin: '0 auto',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <GrayCoLogo size="xs" variant="navy" />
              <div style={{
                fontSize: 12, color: styles.text2, paddingLeft: 14,
                borderLeft: `1px solid ${styles.border}`,
                display: 'flex', flexDirection: 'column', gap: 3,
              }}>
                <div>© {new Date().getFullYear()} GrayCo Construction Services, LLC</div>
                <div>{t.licenses}</div>
                <div style={{ lineHeight: 1.5 }}>
                  {/* patch SUBUX: bids and questions are sent right here (it said to e-mail them) */}
                  {(user.role === 'sub' || user.role === 'supplier') ? (t === T.es ? 'Envíe su oferta y sus preguntas aquí, en cada trabajo — le llegan al Gerente de Proyecto. ¿Ayuda? ' : 'Send your bid and your questions right here on each job — they go to the job\'s Project Manager. Help? ')
                    : <>{t.bidsEmailedTo}{' '}<span style={{ color: styles.text }}>{t === T.es ? 'el Gerente de Proyecto del trabajo' : 'the Project Manager listed on the job'}</span>{' '}{t === T.es ? 'y' : 'and'}{' '}</>}
                  <a href={`mailto:${COMPANY.officeEmail}`} style={{
                    color: styles.accent, textDecoration: 'none', fontWeight: 600,
                  }}>
                    {COMPANY.officeEmail}
                  </a>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Globe size={16} color={styles.text2} />
              <span style={{ fontSize: 12, color: styles.text2, marginRight: 6 }}>{t.selectLanguage}:</span>
              <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')} style={{
                padding: '7px 16px', fontSize: 13, fontWeight: 600,
                background: lang === 'en' ? styles.navy : 'transparent',
                color: lang === 'en' ? '#fff' : styles.text,
                border: `1px solid ${lang === 'en' ? styles.navy : styles.border}`,
                borderRadius: styles.radiusFull, cursor: 'pointer', letterSpacing: '-0.01em',
              }}>English</button>
              <button type="button" aria-pressed={lang === 'es'} onClick={() => setLang('es')} style={{
                padding: '7px 16px', fontSize: 13, fontWeight: 600,
                background: lang === 'es' ? styles.navy : 'transparent',
                color: lang === 'es' ? '#fff' : styles.text,
                border: `1px solid ${lang === 'es' ? styles.navy : styles.border}`,
                borderRadius: styles.radiusFull, cursor: 'pointer', letterSpacing: '-0.01em',
              }}>Español</button>
            </div>
          </div>
        </footer>

        {/* TOAST */}
        {toastEl}
        <FailMailBar clearToast={() => setToast(null)} user={user} users={users} activeJob={activeJob} />
        <DlFailBar t={t} user={user} jobs={jobs} users={users} activeJob={activeJob} setActiveJob={setActiveJob} setView={setView} />
      </div>
    </>
  );
}

/* ============================================================
   AUTH SCREEN
   ============================================================ */
/* English / Español — a clear toggle, remembered on this device */
/* patch A2HS (owner 11/26: "make sure they know they can share to their home screen and then its like an app … and how to do it"):
   signed-in subs / suppliers on bids.grayco-cs.com —
   · on a phone, a card "📲 Add GrayCo Bids to your home screen" → Show me how · Not now (30 days);
   · always (outside the installed app): 📲 in the header and "📲 Add to home screen" in My Settings → the same steps for both phones
     (iPhone: Safari → Share □↑ → Add to Home Screen → Add; Android: Chrome ⋮ → Install app / Add to Home screen).
   The site has a manifest ("GrayCo Bids", the GrayCo icons) and no service worker. Not inside the CRM (EMBEDDED). */
const A2T = {
  en: { card: '📲 Add GrayCo Bids to your home screen', why: 'Then it opens with one tap, like an app — jobs to bid, plans and your bids.', how: 'Show me how', not: 'Not now',
    title: '📲 Use GrayCo Bids like an app', sub: 'Add it to your phone’s home screen — then it opens with one tap, like an app. Nothing to download from a store.',
    install: '📲 Install now', yours: 'Your phone', ok: 'Got it', btn: 'Add to home screen', note: 'Then open GrayCo Bids from your home screen and sign in once.',
    inApp: 'You are in another app’s browser: tap its ⋯ menu → Open in Safari first.',
    i1: <>Open this page in <b>Safari</b>.</>, i2: <>Tap <b>Share</b> □↑ (at the bottom of Safari; on iPad at the top).</>, i3: <>Scroll down and tap <b>Add to Home Screen</b>.</>, i4: <>Tap <b>Add</b> (top right). Done!</>,
    a1: <>Open this page in <b>Chrome</b>.</>, a2: <>Tap the <b>⋮</b> menu (top right).</>, a3: <>Tap <b>Install app</b> (or <b>Add to Home screen</b>).</>, a4: <>Tap <b>Install</b>. Done!</> },
  es: { card: '📲 Agregue GrayCo Bids a su pantalla de inicio', why: 'Así abre con un toque, como una app — trabajos para licitar, planos y sus ofertas.', how: 'Muéstreme cómo', not: 'Ahora no',
    title: '📲 Use GrayCo Bids como una app', sub: 'Agréguelo a la pantalla de inicio de su teléfono — y abre con un toque, como una app. No hay que bajar nada de una tienda.',
    install: '📲 Instalar ahora', yours: 'Su teléfono', ok: 'Entendido', btn: 'Agregar a la pantalla de inicio', note: 'Luego abra GrayCo Bids desde su pantalla de inicio y entre una vez.',
    inApp: 'Está en el navegador de otra app: toque su menú ⋯ → Abrir en Safari primero.',
    i1: <>Abra esta página en <b>Safari</b>.</>, i2: <>Toque <b>Compartir</b> □↑ (abajo en Safari; en iPad arriba).</>, i3: <>Baje y toque <b>Agregar a inicio</b>.</>, i4: <>Toque <b>Agregar</b> (arriba a la derecha). ¡Listo!</>,
    a1: <>Abra esta página en <b>Chrome</b>.</>, a2: <>Toque el menú <b>⋮</b> (arriba a la derecha).</>, a3: <>Toque <b>Instalar app</b> (o <b>Agregar a la pantalla principal</b>).</>, a4: <>Toque <b>Instalar</b>. ¡Listo!</> },
};
const A2_KEY = 'gc_bids_a2hs_dismiss', A2_DAYS = 30;
const A2_UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
const A2_IOS = /iphone|ipad|ipod/i.test(A2_UA) || (/Macintosh/.test(A2_UA) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
const A2_ANDROID = /android/i.test(A2_UA);
const A2_IOS_OTHER = A2_IOS && /crios|fxios|edgios|opios|gsa\/|fban|fbav|instagram|line\/|snapchat|twitter|linkedinapp|; wv\)/i.test(A2_UA);
let a2Bip = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', e => { try { e.preventDefault(); } catch (x) { /* ignore */ } a2Bip = e; window.dispatchEvent(new Event('gc-bids-bip')); });
function a2Standalone() { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; } catch (e) { return false; } }
function a2Dismissed() { try { const v = Number(localStorage.getItem(A2_KEY)) || 0; return v && Date.now() - v < A2_DAYS * 864e5; } catch (e) { return false; } }
function a2hsOpen() { try { window.dispatchEvent(new Event('gc-bids-a2hs')); } catch (e) { /* ignore */ } }
function a2hsAvailable() { return !EMBEDDED && !a2Standalone(); }
function A2Phone({ L, kind }) {
  const me = kind === 'ios' ? A2_IOS : A2_ANDROID;
  const steps = kind === 'ios' ? [L.i1, L.i2, L.i3, L.i4] : [L.a1, L.a2, L.a3, L.a4];
  return (
    <div id={'bids-a2-' + kind} style={{ marginTop: 12, border: me ? `2px solid ${styles.accent}` : `1px solid ${styles.border}`, borderRadius: 14, padding: '6px 12px 8px' }}>
      <div style={{ fontWeight: 700, fontSize: 16, margin: '6px 0 2px', display: 'flex', gap: 8, alignItems: 'center' }}>
        {kind === 'ios' ? '🍎 iPhone / iPad' : '🤖 Android'}
        {me && <span style={{ fontSize: 12, background: styles.accent, color: styles.navy, borderRadius: 999, padding: '2px 8px' }}>{L.yours}</span>}
      </div>
      {steps.map((st, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderTop: i ? `1px solid ${styles.border}` : 'none', fontSize: 15, lineHeight: 1.35 }}>
          <span style={{ flex: 'none', width: 26, height: 26, borderRadius: 13, background: styles.navy, color: '#fff', fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
          <span>{st}</span>
        </div>
      ))}
    </div>
  );
}
function BidsA2hs({ lang, user }) {
  const L = A2T[lang === 'es' ? 'es' : 'en'];
  const who = user && (user.role === 'sub' || user.role === 'supplier');
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState(false);
  const [, bump] = useState(0);
  useEffect(() => {
    const o = () => { setCard(false); setOpen(true); };
    const b = () => bump(n => n + 1);
    window.addEventListener('gc-bids-a2hs', o); window.addEventListener('gc-bids-bip', b);
    return () => { window.removeEventListener('gc-bids-a2hs', o); window.removeEventListener('gc-bids-bip', b); };
  }, []);
  useEffect(() => {
    if (!who || !a2hsAvailable() || a2Dismissed() || !(A2_IOS || A2_ANDROID || a2Bip)) return undefined;
    const tm = setTimeout(() => setCard(true), 2500);
    return () => clearTimeout(tm);
  }, [who]);
  if (!a2hsAvailable()) return null;
  const not = () => { try { localStorage.setItem(A2_KEY, String(Date.now())); } catch (e) { /* ignore */ } setCard(false); };
  const install = () => { const e = a2Bip; a2Bip = null; setOpen(false); try { if (e) e.prompt(); } catch (x) { /* ignore */ } };
  const font = { fontFamily: styles.fontBody };
  return (
    <>
      {card && who && !open && (
        <div id="bids-a2-card" role="dialog" aria-label={L.card} style={{ ...font, position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 9000, maxWidth: 520, margin: '0 auto', background: styles.navy, color: '#fff', borderRadius: 18, padding: 16, boxShadow: '0 12px 36px rgba(0,0,0,.35)' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <img src="./portal-icon-192.png" alt="" width="52" height="52" style={{ borderRadius: 12, flex: 'none' }} />
            <div><div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>{L.card}</div><div style={{ fontSize: 14, marginTop: 4, color: '#D7DBF0', lineHeight: 1.35 }}>{L.why}</div></div>
          </div>
          <button type="button" id="bids-a2-how" onClick={() => { setCard(false); setOpen(true); }} style={{ ...font, display: 'block', width: '100%', minHeight: 52, marginTop: 14, border: 'none', borderRadius: 12, background: styles.accent, color: styles.navy, fontWeight: 700, fontSize: 17, cursor: 'pointer' }}>{L.how}</button>
          <button type="button" id="bids-a2-not" onClick={not} style={{ ...font, display: 'block', width: '100%', minHeight: 44, marginTop: 6, border: 'none', background: 'transparent', color: '#D7DBF0', fontWeight: 600, fontSize: 15, cursor: 'pointer' }}>{L.not}</button>
        </div>
      )}
      {open && (
        <div id="bids-a2-sheet" role="dialog" aria-label={L.title} onClick={e => { if (e.target === e.currentTarget) setOpen(false); }}
          style={{ ...font, position: 'fixed', inset: 0, zIndex: 9001, background: 'rgba(20,6,101,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ background: '#fff', color: styles.text, width: '100%', maxWidth: 520, borderRadius: '20px 20px 0 0', padding: '20px 18px calc(24px + env(safe-area-inset-bottom, 0px))', maxHeight: '92vh', overflow: 'auto', boxSizing: 'border-box' }}>
            <div style={{ fontSize: 19, fontWeight: 700 }}>{L.title}</div>
            <div style={{ fontSize: 14, color: styles.text2, margin: '4px 0 6px' }}>{L.sub}</div>
            {a2Bip && <button type="button" id="bids-a2-install" onClick={install} style={{ ...font, display: 'block', width: '100%', minHeight: 50, marginTop: 8, border: 'none', borderRadius: 12, background: styles.accent, color: styles.navy, fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>{L.install}</button>}
            {A2_IOS_OTHER && <div style={{ marginTop: 10, padding: '10px 12px', background: styles.accentSoft || '#FCF0CF', borderRadius: 10, fontSize: 14 }}>{L.inApp}</div>}
            {A2_ANDROID ? <><A2Phone L={L} kind="android" /><A2Phone L={L} kind="ios" /></> : <><A2Phone L={L} kind="ios" /><A2Phone L={L} kind="android" /></>}
            <div style={{ marginTop: 12, padding: '10px 12px', background: styles.accentSoft || '#FCF0CF', borderRadius: 10, fontSize: 14 }}>{L.note}</div>
            <button type="button" id="bids-a2-ok" onClick={() => setOpen(false)} style={{ ...font, display: 'block', width: '100%', minHeight: 48, marginTop: 14, border: 'none', borderRadius: 12, background: styles.navy, color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>{L.ok}</button>
          </div>
        </div>
      )}
    </>
  );
}

function LangToggle({ lang, setLang }) {
  const b = (l, label) => (
    <button type="button" data-lang={l} onClick={() => setLang(l)} aria-pressed={lang === l} style={{
      minHeight: 40, padding: '0 14px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
      background: lang === l ? styles.navy : '#fff', color: lang === l ? '#fff' : styles.navy,
      border: `1px solid ${styles.navy}`, borderRadius: styles.radiusFull, fontFamily: styles.fontBody,
    }}>{label}</button>
  );
  return <div className="lang-toggle" style={{ display: 'flex', gap: 6 }}>{b('en', 'English')}{b('es', 'Español')}</div>;
}

function AuthScreen({ t, lang, setLang, mode, setMode, onLogin, showToast }) {
  // An invite link (?invite=…&job=…): invited subs are approved right away and pre-linked to the job
  const [inviteInfo, setInviteInfo] = useState(null);
  /* patch INVITEMODE: the person picked Log In / Request Access / Forgot password here — the invite's answer (it comes back late on a slow
     phone, and again after every Log Out while ?invite= is in the address) never switches the form back to Request Access under them */
  const modePicked = useRef(false);
  /* patch LATECODE: after a sign-up that must confirm — the e-mail link, or the 6-digit code GrayCo texted to the cell they typed */
  const [svWait, setSvWait] = useState(null);   // { email, cell }
  const [svCode, setSvCode] = useState('');
  const [svMsg, setSvMsg] = useState('');
  const [svBusy, setSvBusy] = useState(false);
  /* patch REDFIX: the papers picked at sign-up stay here until this person is signed in — confirmed by the texted code OR by the
     e-mail link and then "Sign in" (that path used to drop them: the GL certificate they uploaded was never saved) */
  const heldPapers = useRef(null);   // { email, docs }
  async function saveHeldPapers(user, email) {
    const h = heldPapers.current;
    if (!user || !h || !(h.docs || []).length || String(email || '').trim().toLowerCase() !== h.email) return;
    try {
      let have = []; try { have = await loadSubDocs(user.id); } catch (e) { have = []; }
      const ids = {}; (have || []).forEach(d => { if (d && d.id) ids[d.id] = 1; });
      await saveSubDocs(user.id, (have || []).concat(h.docs.filter(d => !ids[d.id])));
      heldPapers.current = null; showToast(t.ppSaved);
    } catch (e) { /* kept for the next sign-in here; they can also add them in My Documents */ }
  }
  const inviteParams = (() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const token = p.get('invite'); const jobId = p.get('job');
      return token && jobId ? { token, jobId } : null;
    } catch { return null; }
  })();
  useEffect(() => { if (form.acctType === 'supplier') setMode('register'); /* patch SUPPLIER: ?as=supplier → the supplier sign-up */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!inviteParams) return;
    fetchInviteInfo(inviteParams.token, inviteParams.jobId).then(info => {
      if (!info || !info.ok) return;
      setInviteInfo({ invite: { email: info.email }, job: { title: info.jobTitle }, trades: Array.isArray(info.trades) ? info.trades : [] });   /* patch INVONCE */
      if (info.email) setForm(f => ({ ...f, email: f.email || info.email }));
      if (!modePicked.current) setMode('register');   /* patch INVITEMODE */
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [form, setForm] = useState({
    /* patch SUPPLIER: a subcontractor or a supplier (materials) account; ?as=supplier opens the supplier sign-up */
    acctType: (() => { try { return new URLSearchParams(window.location.search).get('as') === 'supplier' ? 'supplier' : 'sub'; } catch (e) { return 'sub'; } })(),
    // Login
    username: '', password: '',
    // Contact
    email: '',
    name: '', phone: '', contactTitle: '',
    // Company identity
    company: '', dbaName: '',
    // Address (used for duplicate detection)
    businessAddress: '', businessCity: '', businessState: '', businessZip: '',
    // Business details
    website: '', yearsInBusiness: '', numEmployees: '', unionAffiliation: '',
    serviceArea: '', licenseNumbers: '', einLast4: '',
    // Trades performed (freeform for now, could be multi-select later)
    trades: '',
  });
  /* patch SUBPRICE: what the company does (required) + their prices (optional) */
  const [spDesc, setSpDesc] = useState('');
  const [suArea, setSuArea] = useState({ ids: [], miles: '', from: '', travel: false, other: '' });   /* patch SUBTRADES: the service-area picker (required) */
  const [spRows, setSpRows] = useState(() => [spBlankRow('', 'sub')]);
  const [spTerms, setSpTerms] = useState({ deliveryFee: '', minOrder: '' });
  const [spShowErr, setSpShowErr] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(null);  // { matches: [{company, dbaName, reasons}] } or null
  const [papers, setPapers] = useState({ w9c: '', w9: null, glc: '', gl: null, glExp: '', wcc: '', wc: null, wcExp: '', lics: [{ state: '', type: '', number: '', exp: '', file: null }] });   /* patch SIGNUPPAPERS */
  const ppReads = useRef(new Set());   /* patch COIREAD: the papers being read right now (Request Access waits for them, 25 s at most) */
  const [lics, setLics] = useState({});   /* patch TRADELIC: { <trade id>: { number, state, expires, file, read, same } } */
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [verifyNote, setVerifyNote] = useState(null);   /* patch PORTALTAPS: "check your e-mail to confirm" after Request Access */
  const [verifyResent, setVerifyResent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [badPw, setBadPw] = useState(false);   /* patch SELFRESET: a wrong password offers "E-mail me a reset link" right there */
  const [wrongN, setWrongN] = useState(0);   /* patch BIDPATH PWTEXT: wrong passwords this visit — after 3 the text-reset button is big */
  /* patch SUBREACCT: the sign-up's e-mail already has an account → [Reset password] [Request a new account] (inline, no popup);
     the request's answer is shown here (the request's own id + key stay in this browser) */
  const RA_KEY = 'gc_reacct_v1';
  const [exists, setExists] = useState('');        // the e-mail that already has an account
  const [reacct, setReacct] = useState(false);     // filling the form as "Request a new account"
  const [resetNote, setResetNote] = useState(null); // { ok, msg }
  const [raStatus, setRaStatus] = useState(null);   // { status, message }
  function raLoad() { try { const j = JSON.parse(localStorage.getItem(RA_KEY) || 'null'); return j && j.id && j.key ? j : null; } catch (e) { return null; } }
  function raForget() { try { localStorage.removeItem(RA_KEY); } catch (e) { /* ignore */ } setRaStatus(null); }
  useEffect(() => {
    const ra = raLoad(); if (!ra) return;
    api('reacct-status', { requestId: ra.id, key: ra.key }, { anonymous: true }).then(r => { if (r && r.ok) setRaStatus({ status: r.status, message: r.message || '' }); else raForget(); }, () => { /* offline: try on the next visit */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function resetFromExists() {
    setResetNote(null); setBusy(true);
    const r = await requestPasswordReset(exists);
    setBusy(false);
    setResetNote(r.error ? { ok: false, msg: r.error } : { ok: true, msg: t.resetSent });
  }

  async function handleLogin() {
    setError('');
    if (!form.username.trim() || !form.password) { setError(t.invalidLogin); return; }
    setBusy(true);
    const result = await authSignIn(form.username.trim(), form.password);
    setBusy(false);
    if (result.error === 'invalid') { setError(t.invalidLogin); setBadPw(true); setWrongN(n => n + 1); return; }
    /* patch SUBUX: "not confirmed yet" said 'Tap "Resend link"' with no such button — now the confirm screen (the texted code + Resend) */
    if (result.error === 'unconfirmed' || /Check your e-mail|not confirmed/i.test(String(result.message || ''))) {
      setForm({ ...form, email: form.username.trim() }); setSvMsg(''); setSvWait({ email: form.username.trim().toLowerCase(), cell: true }); return; }
    if (result.error) { setError(result.message || (Ls('Sign in failed: ', 'No se pudo iniciar sesión: ') + result.error)); return; }
    await saveHeldPapers(result.user, form.username);   /* patch REDFIX */
    onLogin(result.user);
  }

  async function handleForgot() {
    setError('');
    if (!form.username.includes('@')) { setError(Ls('Please enter your e-mail address.', 'Escriba su dirección de e-mail.')); return; }
    setBusy(true);
    const r = await requestPasswordReset(form.username);
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    showToast(t.resetSent);
    setMode('login');
  }

  async function handleRegister(force = false) {
    setError('');
    /* patch SUBREORDER (owner): an e-mail that already has an account gets "already has an account" → [Reset password] [Request a new
       account] FIRST — before the required fields, the password, the service area or any other check on this form */
    const emailNow = String(form.email || '').trim();
    if (!reacct && !force && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailNow) && exists !== emailNow.toLowerCase()) {
      setBusy(true);
      try { await api('register', { email: emailNow, check: true }, { anonymous: true }); }
      catch (e) { if (e.code === 'exists') { setBusy(false); setExists(emailNow.toLowerCase()); setResetNote(null); return; } }   /* offline / too many tries: the form's own checks and the server still answer */
      setBusy(false);
    } else if (!reacct && exists && exists === emailNow.toLowerCase()) { return; }   /* the choice is already showing for this e-mail */
    // Basic required fields
    const tradesList = Object.keys(form.tradesPicked || {}).filter(k => form.tradesPicked[k]).concat(form.trades.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)).slice(0, 30);
    if (!form.password || !form.name || !form.email || !form.company || !form.phone || !form.businessCity || !form.businessState || !tradesList.length) {
      setError(Ls('Please fill all required fields (marked with *).', 'Llene todos los campos requeridos (marcados con *).')); return;
    }
    if (!form.email.includes('@')) {
      setError(Ls('Please enter a valid email address.', 'Escriba una dirección de e-mail válida.')); return;
    }
    if (form.password.length < 8) {
      setError(Ls('Password must be at least 8 characters.', 'La contraseña debe tener al menos 8 caracteres.')); return;
    }
    /* patch SUBREORDER: a "Request a new account" carries the contact (name, phone, company, city, trades) for the owner to approve —
       the company description, prices and service area stay on the account it replaces, so they are not asked for here */
    if (!reacct) { setSpShowErr(true); const spE = spSignupErr(spDesc, spRows, spTerms, form.acctType); if (spE) { setError(spE); return; } }   /* patch SUBPRICE */
    if (!reacct && !areaHas(suArea)) { setSpShowErr(true); setError(milesMissing(suArea) ? Ls('You ticked "Will travel": type how many miles.', 'Marcó "Viajo": escriba cuántas millas.') : Ls('Pick where you work (at least one service area, or "Will travel").', 'Escoja dónde trabaja (al menos un área de servicio, o "Viajo").')); return; }   /* patch SUBTRADES: required */
    /* patch EDGELIC (owner 12/15: an electrician typed the license in the 📎 papers "License" line, not the License-required box → blocked):
       a licensed trade with no file in the box uses the papers line's license (number, state, expiration, file) */
    let licsNow = lics;
    { const pl = (papers.lics && papers.lics[0]) || {}; if (!reacct && form.acctType !== 'supplier' && pl.file && String(pl.number || '').trim()) {
        const add = {}; licNeedIds(tradesList).forEach(id => { const r = lics[id] || {}; const sh = r.same && lics[r.same] ? lics[r.same] : r; if (!sh.file) add[id] = { ...r, same: '', file: pl.file, number: String(pl.number).trim(), state: pl.state || r.state || '', expires: pl.exp || r.expires || '' }; });
        if (Object.keys(add).length) { licsNow = { ...lics, ...add }; setLics(licsNow); } } }
    if (false) { const le = licErr(tradesList, licsNow); if (le) {   /* patch LICAWARD: a missing license never blocks the sign-up */ setError(le); try { const el = document.querySelector('[data-lic-box]'); if (el) el.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } return; } }   /* patch TRADELIC: the license for Electrical / HVAC / new-construction Plumbing */
    /* patch COIREAD: a paper still being read is waited for (25 s at most); a COI never holds the sign-up back for its date — read from the
       paper, typed next to it, or (not found) left blank for GrayCo to check. "I have it — will send later" never blocks. */
    let papersNow = papers;
    if (ppReads.current.size) { setBusy(true); await Promise.race([Promise.all(Array.from(ppReads.current)), new Promise(r => setTimeout(r, 25000))]); setBusy(false);
      papersNow = await new Promise(res => setPapers(p => { res(p); return p; })); }
    const papersDocs = signupDocs(papersNow, t);   /* patch SIGNUPPAPERS */
    let licenses = [];   /* patch TRADELIC: each license file goes up first; the server checks it (no license → no account) */
    if (!reacct && form.acctType !== 'supplier') {
      setBusy(true);
      try { licenses = await licUpload(tradesList, licsNow); } catch (e) { licenses = []; }   /* patch LICAWARD: a failed license upload never blocks the sign-up (they can add it in My Documents) */
      setBusy(false);
    }
    const profileData = {
      name: form.name, phone: form.phone, company: form.company,
      businessCity: form.businessCity, businessState: form.businessState,
      numEmployees: form.numEmployees, ...areaOut(suArea, form.businessCity),   /* patch SUBTRADES */
      trades: tradesList, lang, papersClaimed: papersDocs.claimed, licenses,   /* patch TRADELIC */
      ...(form.acctType !== 'supplier' && cleanWorkTypes(form.workTypes).length ? { workTypes: cleanWorkTypes(form.workTypes) } : {}),   /* patch BIDKINDS */
      acctType: form.acctType === 'supplier' ? 'supplier' : 'sub',   /* patch SUPPLIER */
      spForm: true, description: spDesc, prices: spRowsOut(spRows).map(r => form.acctType === 'supplier' ? { ...r, trade: '' } : r),   /* patch SUBPRICE */
      ...(form.acctType === 'supplier' ? spTermsOut(spTerms) : {}),
    };
    setBusy(true);
    if (reacct) {   /* patch SUBREACCT: no account yet — a request an owner approves */
      try {
        const rr = await api('reacct-request', { email: form.email, password: form.password, profile: profileData }, { anonymous: true });
        try { localStorage.setItem(RA_KEY, JSON.stringify({ id: rr.requestId, key: rr.key, email: String(form.email || '').trim().toLowerCase() })); } catch (e) { /* this browser cannot keep it: GrayCo still decides */ }
        setRaStatus({ status: 'pending', message: '' }); setReacct(false); setExists(''); setResetNote(null);
        setForm(f => ({ ...f, password: '' })); setMode('login');
      } catch (e) { setError(e.message || Ls('The request did not go through. Try again.', 'La solicitud no se envió. Intente otra vez.')); }
      setBusy(false);
      return;
    }
    let result;
    try {
      result = await authSignUp(form.email, form.password, profileData, {
        invite: inviteParams?.token, job: inviteParams?.jobId, force,
      });
    } catch (e) {
      setBusy(false);
      if (e.code === 'exists') { setExists(String(form.email || '').trim().toLowerCase()); setResetNote(null); return; }   /* patch SUBREACCT */
      setError(e.message || Ls('Sign up failed.', 'No se pudo registrar.'));
      return;
    }
    setBusy(false);
    // Possible duplicate company — the server returns only names and why they matched
    if (result.duplicates && result.duplicates.length) {
      setDuplicateWarning({ matches: result.duplicates.map((m, i) => ({ user: { id: 'd' + i, company: m.company, dbaName: m.dbaName }, reasons: m.reasons })) });
      return;
    }
    setDuplicateWarning(null);
    /* patch PORTALTAPS (SIGNUPVERIFY on the bid site): no more "Account created!" — LATECODE's confirm screen (link or texted code) */
    if (result.verify) {   /* SIGNUPVERIFY · patch LATECODE: confirm first — the e-mail link or the code texted to their cell */
      setSvWait({ email: String(form.email || '').trim().toLowerCase(), cell: String(form.phone || '').replace(/\D/g, '').length >= 10, docs: papersDocs.docs });
      heldPapers.current = { email: String(form.email || '').trim().toLowerCase(), docs: papersDocs.docs };   /* patch REDFIX */   /* patch BIDSITEOK: the papers they picked are saved once confirmed (were dropped) */
      setSvCode(''); setSvMsg('');
      return;
    }
    // Signed up: sign straight in
    const login = await authSignIn(form.email, form.password);
    if (login.user && papersDocs.docs.length) {   /* patch SIGNUPPAPERS: saved as their My Documents (the bid-papers check reads these) */
      /* patch TRADELIC: the license(s) the server already saved at sign-up stay (added to, never written over) */
      try { let have = []; if (licenses.length) { try { have = (await loadSubDocs(login.user.id)) || []; } catch (e) { have = []; } } await saveSubDocs(login.user.id, have.concat(papersDocs.docs)); showToast(t.ppSaved); } catch (e) { /* they can add them in My Documents */ }
    }
    if (login.user) {
      showToast(result.approved ? t.signupComplete : t.accountPending);
      onLogin(login.user);
      return;
    }
    showToast(t.signupComplete);
    setMode('login');
    setForm({ ...form, username: form.email, password: '' });
  }
  /* patch LATECODE */
  async function svConfirmCode() {
    const code = svCode.replace(/\D/g, '');
    if (code.length !== 6) { setSvMsg(t.svCodeNeed); return; }
    setSvBusy(true); setSvMsg('');
    try {
      const r = await api('signup-confirm-code', { email: svWait.email, code }, { anonymous: true });
      setSvBusy(false);
      if (!r || !r.ok) { setSvMsg(t.svCodeBad); return; }
      const login = await authSignIn(form.email, form.password);
      if (login.user) await saveHeldPapers(login.user, svWait.email);   /* patch BIDSITEOK → REDFIX: the papers picked at sign-up → My Documents */
      if (login.user) { showToast(r.approved ? t.signupComplete : t.accountPending); onLogin(login.user); return; }
      setSvWait(null); showToast(t.svDone); setMode('login'); setForm({ ...form, username: form.email, password: '' });
    } catch (e) { setSvBusy(false); setSvMsg((e && e.message) || t.svCodeBad); }
  }
  async function svResend() {
    setSvBusy(true);
    try { const j = await api('signup-resend', { email: svWait.email }, { anonymous: true }); setSvMsg(j && j.sent === false ? (j.message || t.svCodeBad) : (svWait.cell ? t.svSentBoth : t.svSent)); }   /* patch SVRESEND: never "sent" when it was held */
    catch (e) { setSvMsg((e && e.message) || t.svCodeBad); }
    setTimeout(() => setSvBusy(false), 60000);
  }
  if (svWait) return (
    <div id="sv-wait" style={{ minHeight: '100vh', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: styles.fontBody, padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 440, border: `1px solid ${styles.border}`, borderRadius: 12, padding: 20, lineHeight: 1.5 }}>
        <div style={{ fontWeight: 800, fontSize: 20, marginBottom: 8 }}>{t.svTitle}</div>
        <div style={{ fontSize: 14, marginBottom: 6 }}>{t.svBody.replace('{e}', svWait.email)}</div>
        {svWait.cell && <>
          <div style={{ fontSize: 14, margin: '12px 0 6px', fontWeight: 700 }}>{t.svCodeLbl}</div>
          <input id="sv-code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={svCode} onChange={e => setSvCode(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') svConfirmCode(); }} placeholder="123456" style={{ ...inputStyle, fontSize: 22, letterSpacing: 4, textAlign: 'center' }} />
          <Btn data-sv-confirm="1" onClick={svConfirmCode} disabled={svBusy} style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>{t.svCodeBtn}</Btn>
        </>}
        {svMsg && <div id="sv-msg" style={{ fontSize: 13, marginTop: 10, color: styles.text2 }}>{svMsg}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <Btn variant="secondary" data-sv-resend="1" onClick={svResend} disabled={svBusy}>{svWait.cell ? t.svResendBoth : t.svResend}</Btn>
          <Btn variant="ghost" onClick={() => { setSvWait(null); setMode('login'); setForm({ ...form, username: form.email, password: '' }); }}>{t.login}</Btn>
        </div>
      </div>
    </div>
  );

  return (
    <div style={{
      minHeight: '100vh', background: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: styles.fontBody, padding: 20, position: 'relative',
    }}>
      {/* Gold accent bar at top */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 5,
        background: `linear-gradient(90deg, ${styles.accent}, ${styles.accentDk})`,
      }} />

      <div style={{ position: 'absolute', top: 14, right: 14 }}><LangToggle lang={lang} setLang={setLang} /></div>
      <div style={{ width: '100%', maxWidth: 460 }}>
        {/* Logo — on plain white, nothing behind it */}
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          marginBottom: 28,
        }}>
          <GrayCoLogo size="xxl" variant="navy" style={{ marginBottom: 8 }} />
          <div style={{
            fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600,
            color: styles.navy, letterSpacing: '0.22em', textTransform: 'uppercase',
            marginTop: 6, paddingTop: 14,
            borderTop: `3px solid ${styles.accent}`,
            paddingLeft: 28, paddingRight: 28, textAlign: 'center',
          }}>{t.appName}</div>
        </div>

        {/* Card */}
        <Card style={{ padding: 32, boxShadow: '0 4px 24px rgba(20, 6, 101, 0.08)' }}>
          {inviteInfo && (
            <div style={{
              background: '#FFFBEB', border: `2px solid ${styles.accent}`, borderRadius: 6,
              padding: 14, marginBottom: 20, fontSize: 13, color: styles.text, lineHeight: 1.5,
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: styles.accent, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                {t.signupWithInvite}
              </div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 17, fontWeight: 600, color: styles.navy, textTransform: 'uppercase' }}>
                {inviteInfo.job?.title || Ls('GrayCo project', 'Proyecto de GrayCo')}
              </div>
              {(inviteInfo.trades || []).length > 0 && <div style={{ marginTop: 8 }}><InvTrades trades={inviteInfo.trades} compact /></div>}   {/* patch INVONCE: every trade this invite is for */}
              {inviteInfo.invite.email && (
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 4 }}>
                  Invited email: <strong>{inviteInfo.invite.email}</strong> — use this email when signing up.
                </div>
              )}
            </div>
          )}
          {raStatus && (   /* patch SUBREACCT: the answer to "Request a new account" — portal-first */
            <div data-reacct-status={raStatus.status} role="status" style={{ background: raStatus.status === 'denied' ? '#FEE2E2' : raStatus.status === 'approved' ? '#ECFDF5' : '#FFFBEB', color: raStatus.status === 'denied' ? styles.red : raStatus.status === 'approved' ? '#065F46' : styles.text,
              border: `1px solid ${raStatus.status === 'denied' ? '#FCA5A5' : raStatus.status === 'approved' ? '#6EE7B7' : styles.accent}`, borderRadius: 6, padding: '12px 14px', marginBottom: 18, fontSize: 13, lineHeight: 1.5 }}>
              {raStatus.status === 'approved' ? (<><div style={{ fontWeight: 800 }}>✅ {Ls('Your new account is ready', 'Su cuenta nueva está lista')}</div><div>{Ls('Tap the link in the e-mail GrayCo sent you to confirm it, then sign in with the e-mail and the password you chose. Your jobs, bids and papers are still on it.', 'Toque el enlace del correo que le envió GrayCo para confirmarla y luego entre con su e-mail y la contraseña que eligió. Sus trabajos, licitaciones y papeles siguen en ella.')}</div></>)
                : raStatus.status === 'denied' ? (<div style={{ fontWeight: 700 }}>{Ls('Request not approved — call the office 901-585-0944.', 'Solicitud no aprobada — llame a la oficina 901-585-0944.')}</div>)
                : raStatus.status === 'closed' ? (<div data-reacct-closed="1" style={{ fontWeight: 700 }}>{Ls('GrayCo already fixed your account — sign in with your e-mail (if the password does not work, call the office 901-585-0944).', 'GrayCo ya arregló su cuenta — entre con su e-mail (si la contraseña no funciona, llame a la oficina 901-585-0944).')}</div>)   /* patch APPRDONE: closed — already done another way (a temporary password, …) */
                : (<><div style={{ fontWeight: 800 }}>⏳ {Ls('Your new-account request is waiting for GrayCo', 'Su solicitud de cuenta nueva espera a GrayCo')}</div><div>{Ls('An owner looks at it (usually the same day). Come back to this page to see the answer.', 'Un dueño la revisa (normalmente el mismo día). Vuelva a esta página para ver la respuesta.')}</div></>)}
              {raStatus.status !== 'pending' && (
                <button type="button" data-reacct-ok="1" onClick={raForget} style={{ marginTop: 8, padding: '6px 12px', borderRadius: 6, border: '1px solid currentColor', background: '#fff', color: 'inherit', fontWeight: 700, cursor: 'pointer', fontFamily: styles.fontBody }}>{Ls('OK', 'Entendido')}</button>
              )}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, marginBottom: 24, borderBottom: `1px solid ${styles.border}` }}>
            <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { modePicked.current = true; setMode('login'); setError(''); }} style={{
              flex: 1, padding: '12px 0', background: 'transparent', border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: 14, color: mode === 'login' ? styles.accent : styles.text2,
              borderBottom: `3px solid ${mode === 'login' ? styles.accent : 'transparent'}`,
              marginBottom: -1, fontFamily: styles.fontBody,
            }}>{t.login}</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { modePicked.current = true; setMode('register'); setError(''); }} style={{
              flex: 1, padding: '12px 0', background: 'transparent', border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: 14, color: mode === 'register' ? styles.accent : styles.text2,
              borderBottom: `3px solid ${mode === 'register' ? styles.accent : 'transparent'}`,
              marginBottom: -1, fontFamily: styles.fontBody,
            }}>{t.register}</button>
          </div>

          {mode === 'forgot' ? (
            <>
              <div style={{ fontSize: 13, color: styles.text2, marginBottom: 14, lineHeight: 1.5 }}>
                {Ls('Enter the e-mail you sign in with. We will send a link to choose a new password.', 'Escriba el e-mail con el que entra. Le enviaremos un enlace para elegir una contraseña nueva.')}
              </div>
              <Field label={t.loginEmail} required>
                <input style={inputStyle} type="email" autoComplete="email" value={form.username}
                  onChange={e => setForm({ ...form, username: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && handleForgot()} />
              </Field>
            </>
          ) : mode === 'login' ? (
            <>
              <Field label={t.loginEmail} required>
                <input style={inputStyle} type="email" autoComplete="email" value={form.username}
                  onChange={e => setForm({ ...form, username: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()} />
              </Field>
              <Field label={t.password} required>
                <div style={{ position: 'relative' }}>
                  <input style={{ ...inputStyle, paddingRight: 40 }} type={showPw ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()} />
                  <button type="button" aria-label={showPw ? (t === T.es ? 'Ocultar contraseña' : 'Hide password') : (t === T.es ? 'Mostrar contraseña' : 'Show password')} aria-pressed={showPw} onClick={() => setShowPw(!showPw)} style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', cursor: 'pointer', padding: 6,
                    color: styles.text2,
                  }}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
              </Field>
            </>
          ) : (
            <>
              {/* patch SUPPLIER: which kind of account */}
              <Field label={t.acctTypeQ + ' *'}>
                <div data-acct-type={form.acctType} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[['sub', '🔨 ' + t.acctSub], ['supplier', '🧱 ' + t.acctSupplier]].map(([k, l]) => (
                    <button key={k} type="button" data-acct={k} aria-pressed={form.acctType === k} onClick={() => setForm({ ...form, acctType: k })}
                      style={{ flex: '1 1 160px', padding: '10px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13, fontFamily: styles.fontBody,
                        border: `2px solid ${form.acctType === k ? styles.accent : styles.border}`, background: form.acctType === k ? '#FFFBEB' : '#fff', color: styles.text }}>{l}</button>))}
                </div>
              </Field>
              {/* patch SIGNUPPAPERS (owner 11/12: "just what I need: their trades and some basic stuff") — one short screen */}
              <div data-signup-short="1" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Field label={t.legalCompanyName + ' *'}><input style={inputStyle} data-su="company" value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} /></Field>
                <Field label={t.fullName + ' *'}><input style={inputStyle} data-su="name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <Field label={t.email + ' *'}><input style={inputStyle} type="email" data-su="email" value={form.email} onChange={e => { setForm({ ...form, email: e.target.value }); if (exists) { setExists(''); setReacct(false); setResetNote(null); } }} /></Field>
                <Field label={(t.cellPhone || t.phone) + ' *'}><input style={inputStyle} type="tel" data-su="phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></Field>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 70px 1fr', gap: 12 }}>
                <Field label={t.businessCity + ' *'}><input style={inputStyle} data-su="city" value={form.businessCity} onChange={e => setForm({ ...form, businessCity: e.target.value })} /></Field>
                <Field label={t.businessState + ' *'}><input style={inputStyle} data-su="state" maxLength={2} value={form.businessState} onChange={e => setForm({ ...form, businessState: e.target.value.toUpperCase() })} /></Field>
                <Field label={t.crewSize || Ls('Crew size', 'Tamaño de la cuadrilla')}><input style={inputStyle} type="number" min="1" data-su="crew" value={form.numEmployees} onChange={e => setForm({ ...form, numEmployees: e.target.value })} /></Field>
              </div>
              <Field label={(form.acctType === 'supplier' ? t.materialsTap : (t.tradesTap || Ls('Your trade(s) — tap all that fit', 'Su(s) oficio(s) — toque todos los que apliquen'))) + ' *'}>
                <TradeChips picked={form.tradesPicked || {}} kind={form.acctType} onChange={tp => setForm({ ...form, tradesPicked: tp })} />
                <input style={{ ...inputStyle, marginTop: 6 }} data-su="tradeOther" placeholder={t.tradeOther || 'Other trade(s) — type them here'} value={form.trades} onChange={e => setForm({ ...form, trades: e.target.value })} />
              </Field>
              {form.acctType !== 'supplier' && <Field label={Ls('Types of work you do', 'Tipos de trabajo que hace') + ' (' + (t.optional || Ls('optional', 'opcional')) + ')'}>   {/* patch BIDKINDS: optional */}
                <WorkTypeChips dataKey="signup" value={form.workTypes || []} onChange={v => setForm({ ...form, workTypes: v })} /></Field>}
              {form.acctType !== 'supplier' && !reacct && <LicBox lics={lics} setLics={setLics} defState={form.businessState}
                trades={Object.keys(form.tradesPicked || {}).filter(k => form.tradesPicked[k]).concat(String(form.trades || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean))} />}   {/* patch TRADELIC */}
              <AreaPicker value={suArea} onChange={v => { setSuArea(v); if (error) setError(''); }} city={form.businessCity} showErr={spShowErr} required />   {/* patch SUBTRADES: required, a picker */}
              {/* patch SUBPRICE (owner 12/9): what the company does (required) + their prices (optional) */}
              <SpDesc value={spDesc} onChange={v => { setSpDesc(v); if (error) setError(''); }} kind={form.acctType} showErr={spShowErr} />
              <SpPrices rows={spRows} setRows={setSpRows} kind={form.acctType} showErr={spShowErr} terms={spTerms} setTerms={setSpTerms}
                trades={Object.keys(form.tradesPicked || {}).filter(k => form.tradesPicked[k]).concat(String(form.trades || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean))} />
              <Field label={t.password + ' *'}>
                {/* patch SUPW (owner 11/20: a sub signed up, then "password doesn't match") — show/hide + no phone strong-password swap */}
                <div style={{ position: 'relative' }}>
                  <input style={{ ...inputStyle, paddingRight: 40 }} type={showPw ? 'text' : 'password'} data-su="pw" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                    value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
                  <button type="button" data-su-eye="pw" aria-label={t === T.es ? 'Mostrar contraseña' : 'Show password'} onClick={() => setShowPw(!showPw)} style={{
                    position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                    background: 'transparent', border: 'none', cursor: 'pointer', padding: 6,
                    color: styles.text2,
                  }}>{showPw ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                <div style={{ fontSize: 12, color: styles.text2, marginTop: 4 }}>{t.pwTip || Ls('Tap the eye to check it. You will sign in with this password.', 'Toque el ojo para revisarla. Entrará con esta contraseña.')}</div>
              </Field>

              {/* patch SIGNUPPAPERS: the papers, optional — for faster approval */}
              <SignupPapers t={t} papers={papers} setPapers={setPapers} w9Only={form.acctType === 'supplier'} reads={ppReads} />
            </>
          )}

          {verifyNote && (
            <div data-verify-note="1" role="status" style={{ background: '#ECFDF5', color: '#065F46', padding: '12px 14px', borderRadius: 6, fontSize: 13, marginBottom: 16, lineHeight: 1.45, fontWeight: 500 }}>
              <div style={{ fontWeight: 800, marginBottom: 4 }}>✉️ {t.svTitle}</div>
              <div>{verifyNote.msg}</div>
              <button type="button" data-verify-resend="1" disabled={verifyResent} onClick={async () => { setVerifyResent(true); let j = null; try { j = await api('signup-resend', { email: verifyNote.email }, { anonymous: true }); } catch (e) { /* the same answer either way */ } showToast(j && j.sent === false ? (j.message || t.svResent) : t.svResent); setTimeout(() => setVerifyResent(false), 60000); }}
                style={{ marginTop: 8, padding: '8px 12px', borderRadius: 6, border: '1px solid #065F46', background: '#fff', color: '#065F46', fontWeight: 700, cursor: 'pointer', fontFamily: styles.fontBody }}>{t.svResend}</button>
            </div>
          )}
          {error && (
            <div style={{
              background: '#FEE2E2', color: styles.red, padding: '10px 14px',
              borderRadius: 6, fontSize: 13, marginBottom: 16,
              display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500,
            }}>
              <AlertCircle size={16} /> {error}
            </div>
          )}
          {mode === 'register' && exists && !reacct && (   /* patch SUBREACCT: inline, no popup */
            <div data-reacct-exists="1" role="status" style={{ background: '#FFFBEB', border: `1px solid ${styles.accent}`, borderRadius: 6, padding: '12px 14px', marginBottom: 16, fontSize: 13, lineHeight: 1.5, color: styles.text }}>
              <div style={{ fontWeight: 800, marginBottom: 8 }}>{Ls('This e-mail already has an account.', 'Este e-mail ya tiene una cuenta.')}</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" data-reacct-reset="1" disabled={busy} onClick={resetFromExists} style={{ flex: '1 1 160px', minHeight: 44, padding: '8px 12px', borderRadius: 6, border: 'none', background: styles.accent, color: '#fff', fontWeight: 800, cursor: 'pointer', fontFamily: styles.fontBody }}>{Ls('Reset password', 'Cambiar la contraseña')}</button>
                <button type="button" data-reacct-start="1" disabled={busy} onClick={() => { setReacct(true); setError(''); setResetNote(null); }} style={{ flex: '1 1 160px', minHeight: 44, padding: '8px 12px', borderRadius: 6, border: `1px solid ${styles.accentDk}`, background: '#fff', color: styles.accentDk, fontWeight: 800, cursor: 'pointer', fontFamily: styles.fontBody }}>{Ls('Request a new account', 'Pedir una cuenta nueva')}</button>
              </div>
              {resetNote && <div data-reacct-resetnote={resetNote.ok ? 'ok' : 'err'} style={{ marginTop: 8, color: resetNote.ok ? '#065F46' : styles.red, fontWeight: 600 }}>{resetNote.msg}</div>}
            </div>
          )}
          {mode === 'register' && reacct && (
            <div data-reacct-mode="1" role="status" style={{ background: '#EFF6FF', border: '1px solid #93C5FD', borderRadius: 6, padding: '12px 14px', marginBottom: 16, fontSize: 13, lineHeight: 1.5, color: styles.text }}>
              <div style={{ fontWeight: 800 }}>{Ls('Request a new account for ', 'Pedir una cuenta nueva para ')}{exists || form.email}</div>
              <div>{Ls('Check the form above and tap "Send request". A GrayCo owner approves it; then your old sign-in is retired and you sign in with the password you chose here. Your jobs, bids and papers stay on your account.', 'Revise el formulario y toque "Enviar solicitud". Un dueño de GrayCo la aprueba; luego su acceso viejo se retira y usted entra con la contraseña que eligió aquí. Sus trabajos, licitaciones y papeles siguen en su cuenta.')}</div>
              <button type="button" data-reacct-cancel="1" onClick={() => setReacct(false)} style={{ marginTop: 6, background: 'transparent', border: 'none', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0, fontFamily: styles.fontBody }}>{Ls('← Back', '← Volver')}</button>
            </div>
          )}
          {mode === 'login' && (
            <PwTextReset email={form.username} wrong={wrongN} onSignedIn={async (u) => { await saveHeldPapers(u, form.username); onLogin(u); }} />
          )}
          {mode === 'login' && badPw && form.username.includes('@') && (
            <button type="button" data-selfreset="1" disabled={busy} onClick={() => { setBadPw(false); handleForgot(); }} style={{
              width: '100%', padding: '12px 14px', marginBottom: 16, borderRadius: 8, border: 'none', cursor: 'pointer',
              background: styles.accent, color: '#fff', fontWeight: 800, fontSize: 14, fontFamily: styles.fontBody,
            }}>📧 {t.sendReset || Ls('E-mail me a reset link', 'Envíeme un enlace por e-mail')}</button>
          )}

          <Btn size="lg" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}
            onClick={mode === 'login' ? handleLogin : mode === 'forgot' ? handleForgot : () => handleRegister(false)}>
            {busy ? <Loader2 size={16} className="spin" /> : null}
            {mode === 'login' ? t.login : mode === 'forgot' ? Ls('Send the link', 'Enviar el enlace') : reacct ? Ls('Send request', 'Enviar solicitud') : t.register}
          </Btn>
          {mode !== 'register' && (
            <div style={{ textAlign: 'center', marginTop: 14 }}>
              <button type="button" onClick={() => { modePicked.current = true; setError(''); setMode(mode === 'forgot' ? 'login' : 'forgot'); }} style={{
                background: 'transparent', border: 'none', color: styles.accentDk, cursor: 'pointer',
                fontSize: 13, fontWeight: 600, padding: 4,
              }}>{mode === 'forgot' ? '← ' + t.login : t.forgotPassword}</button>
            </div>
          )}
        </Card>
        <div id="auth-licenses" style={{ textAlign: 'center', fontSize: 12, color: styles.text2, marginTop: 18 }}>{t.licenses}</div>

        {/* Duplicate warning modal — surfaced when signup detects a possible match */}
        {duplicateWarning && (
          <div style={{
            position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.85)',
            zIndex: 3500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
          }} onClick={() => setDuplicateWarning(null)}>
            <div style={{
              background: '#fff', borderRadius: styles.radiusLg, padding: 28,
              maxWidth: 520, width: '100%', boxShadow: styles.shadowLg,
            }} onClick={e => e.stopPropagation()}>
              <h2 style={{
                fontFamily: styles.fontBody, fontSize: 20, fontWeight: 700,
                letterSpacing: '-0.02em', color: styles.navy, marginBottom: 6, marginTop: 0,
              }}>⚠️ {t.possibleDuplicate}</h2>
              <div style={{ fontSize: 13, color: styles.text2, marginBottom: 14, lineHeight: 1.5 }}>
                {t.possibleDuplicateHint}
              </div>
              <div style={{
                background: styles.surface, borderRadius: 8, padding: 14,
                marginBottom: 16, maxHeight: 220, overflow: 'auto',
              }}>
                {duplicateWarning.matches.map((m, i) => (
                  <div key={m.user.id} style={{
                    padding: '8px 0',
                    borderBottom: i < duplicateWarning.matches.length - 1 ? `1px solid ${styles.border}` : 'none',
                  }}>
                    <div style={{ fontWeight: 700, color: styles.navy, fontSize: 14 }}>{m.user.company}</div>
                    {m.user.dbaName && <div style={{ fontSize: 12, color: styles.text2 }}>DBA: {m.user.dbaName}</div>}
                    {m.user.businessAddress && (
                      <div style={{ fontSize: 12, color: styles.text2 }}>
                        {m.user.businessAddress}
                        {m.user.businessCity && `, ${m.user.businessCity}`}
                        {m.user.businessState && `, ${m.user.businessState}`}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: styles.text3, marginTop: 3 }}>
                      Matched on: {m.reasons.join(', ')}
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <Btn variant="ghost" onClick={() => {
                  setDuplicateWarning(null);
                  setMode('login');
                }}>{t.imAlreadyRegistered}</Btn>
                <Btn onClick={() => handleRegister(true)}>{t.continueAnyway}</Btn>
              </div>
            </div>
          </div>
        )}

        {/* Language toggle on auth screen */}
        <div style={{ marginTop: 20, textAlign: 'center' }}>
          <button onClick={() => setLang(lang === 'en' ? 'es' : 'en')} style={{
            background: 'transparent', color: styles.text2, border: 'none',
            cursor: 'pointer', fontSize: 13, padding: 8, fontWeight: 500,
            display: 'inline-flex', alignItems: 'center', gap: 6,
          }}>
            <Globe size={14} /> {lang === 'en' ? 'Español' : 'English'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   JOB LIST (subs and admins)
   ============================================================ */
/* patch BIDREMIND2 (owner 11/23: "on jobs people click yes to bidding on or if they open a project at all send follow up notifications and
   emails when its within 3 days of being due and the day its being due"): a sub's ✋ I'm bidding / 🚫 Not bidding on a job, and the 🔔 bid-due
   reminders (the same ones e-mailed by the morning run, netlify/functions/_lib/bidmail.js dueReminders) on top of the job list. */
const BRS = { v: { notes: [], intents: {} }, subs: new Set(), at: 0 };
function brSet(v) { BRS.v = v; BRS.subs.forEach(f => f(v)); }
function brLoad(force) { if (!force && Date.now() - BRS.at < 30000) return Promise.resolve(BRS.v); BRS.at = Date.now(); return api('my-bidstate', {}).then(r => { brSet({ notes: (r && r.notes) || [], intents: (r && r.intents) || {}, intentInfo: (r && r.intentInfo) || {} }); return BRS.v; }).catch(() => BRS.v); }
function useBidState(on) { const [v, setV] = useState(BRS.v); useEffect(() => { BRS.subs.add(setV); if (on) brLoad(); return () => { BRS.subs.delete(setV); }; }, [on]); return v; }
function BidReminders({ t, user, jobs, onOpen }) {
  const st = useBidState(user.role !== 'admin');
  const list = (st.notes || []).filter(n => !n.readAt && (!n.jobId || (jobs || []).some(j => j.id === n.jobId)));   /* patch SUBQUIET: every sub notice lands here — job-less ones (papers, payment) too */
  if (user.role === 'admin' || !list.length) return null;
  async function dismiss(n) { try { await api('notes-read', { ids: [n.id] }); brSet({ ...BRS.v, notes: BRS.v.notes.map(x => x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x) }); } catch (e) { /* stays */ } }
  return (
    <div data-bidreminders="1" style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontWeight: 700 }}>🔔 {t.brTitle}</div>
      {list.map(n => (
        <div key={n.id} data-bidreminder={n.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '10px 12px', borderRadius: 8, background: '#FFFBEB', borderLeft: '4px solid #D97706' }}>
          <div style={{ flex: '1 1 200px' }}><b>{n.title}</b><div style={{ fontSize: 13, color: styles.text2 }}>{n.body}</div></div>
          {(n.jobId || n.link) && <Btn size="sm" data-bidreminder-open={n.id} onClick={() => { const j = n.jobId && jobs.find(x => x.id === n.jobId); if (j) onOpen(j); else if (n.link) { try { const u = new URL(n.link, window.location.origin); if (u.origin === window.location.origin) window.location.assign(u.pathname + u.search); } catch (e) { /* stays */ } } }}>{t.brOpen}</Btn>}
          <Btn size="sm" variant="ghost" data-bidreminder-x={n.id} onClick={() => dismiss(n)}>{t.brDismiss}</Btn>
        </div>
      ))}
    </div>
  );
}
/* patch INVONCE (owner: "people that view it and especially download it to say if they are bidding or not"): at the top of the job —
   "Are you bidding this?" [Yes, I'm bidding] [No, not this one] [Not sure yet]; "No" takes an optional reason, "Yes" an optional expected-by
   date. Changeable any time; it never blocks the plans. Only their own answer is ever shown. */
const BI_REASONS = [['busy', 'Too busy', 'Muy ocupado'], ['far', 'Too far', 'Muy lejos'], ['trade', 'Not my trade', 'No es mi oficio'], ['big', 'Too big', 'Muy grande'], ['other', 'Other', 'Otro']];
function BidIntent({ t, job, showToast }) {
  const st = useBidState(true);
  const info = (st.intentInfo || {})[job.id] || {};
  const v = info.intent || (st.intents || {})[job.id] || '';
  const [edit, setEdit] = useState(false);
  const [exp, setExp] = useState('');
  const note = (st.notes || []).find(n => n.jobId === job.id && !n.readAt && n.kind !== 'bid_intent');
  async function set(x, extra) {
    try { const r = await api('bid-intent', { jobId: job.id, intent: x, ...(extra || {}) });
      const ni = { intent: x, reason: r && r.reason, expectedBy: r && r.expectedBy };
      brSet({ ...BRS.v, intents: { ...BRS.v.intents, [job.id]: x }, intentInfo: { ...(BRS.v.intentInfo || {}), [job.id]: ni } }); setEdit(false); showToast(t.brSaved);
    } catch (e) { showToast(e.message, 'error'); } }
  const chip = { fontSize: 13, padding: '6px 10px', borderRadius: 999, border: `1px solid ${styles.border}`, background: '#fff', cursor: 'pointer', color: styles.text };
  const said = v === 'yes' ? Ls("✋ You're bidding this", '✋ Usted va a ofertar') + (info.expectedBy ? Ls(' · expected by ', ' · para el ') + info.expectedBy : '')
    : v === 'no' ? Ls('🚫 Not bidding this one', '🚫 No va a ofertar este') + (info.reason ? ' · ' + ((BI_REASONS.find(r => r[0] === info.reason) || [])[T.es === t ? 2 : 1] || '') : '')
    : v === 'maybe' ? Ls('🤔 Not sure yet', '🤔 Todavía no sabe') : '';
  return (
    <div data-bidintent={job.id} style={{ marginBottom: 18, padding: 12, borderRadius: 10, border: `1px solid ${styles.border}`, background: styles.surface }}>
      {note && <div data-bidreminder-job={job.id} style={{ fontWeight: 700, color: '#B45309', marginBottom: 8 }}>🔔 {note.title} — {note.body}</div>}
      {v && !edit ? <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <b data-bidintent-is={v}>{said}</b>
          <Btn size="sm" variant="ghost" data-bidintent-change={job.id} onClick={() => setEdit(true)}>{t.brChange}</Btn>
          {v === 'yes' && !info.expectedBy && <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13 }}>{Ls('Expected by (optional)', 'Para cuándo (opcional)')}
            <input type="date" data-bidintent-date={job.id} value={exp} onChange={e => setExp(e.target.value)} style={{ padding: 4, borderRadius: 6, border: `1px solid ${styles.border}` }} />
            {exp && <Btn size="sm" data-bidintent-datesave={job.id} onClick={() => set('yes', { expectedBy: exp })}>{Ls('Save', 'Guardar')}</Btn>}</span>}
          {v === 'no' && !info.reason && <span data-bidintent-reasons={job.id} style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>{Ls('Why not? (optional)', '¿Por qué no? (opcional)')}
            {BI_REASONS.map(r => <button key={r[0]} type="button" data-bidintent-reason={r[0]} style={chip} onClick={() => set('no', { reason: r[0] })}>{T.es === t ? r[2] : r[1]}</button>)}</span>}
        </div>
        : <><div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>{Ls('Are you bidding this?', '¿Va a ofertar este trabajo?')}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Btn size="sm" data-bidintent-yes={job.id} onClick={() => set('yes')}>{Ls("Yes, I'm bidding", 'Sí, voy a ofertar')}</Btn>
            <Btn size="sm" variant="ghost" data-bidintent-no={job.id} onClick={() => set('no')}>{Ls('No, not this one', 'No, este no')}</Btn>
            <Btn size="sm" variant="ghost" data-bidintent-maybe={job.id} onClick={() => set('maybe')}>{Ls('Not sure yet', 'Todavía no sé')}</Btn>
          </div>
          <div style={{ fontSize: 12, color: styles.text2, marginTop: 6 }}>{Ls('The plans stay open either way. You can change this later.', 'Los planos siguen abiertos. Puede cambiar esto después.')}</div></>}
    </div>
  );
}

function JobList({ t, jobs, user, users, invites, onOpen, bids }) {
  // Admins see everything. Subs see:
  //  - all open PUBLIC jobs
  //  - PRIVATE jobs they were invited to (by email match)
  //  - jobs they already bid on (so they can find them later even if status changes)
  const bidJobIds = new Set(bids.filter(b => b.userId === user.id || b.coworker).map(b => b.jobId));   /* patch SUBCO: + a coworker's bid (same company) */
  /* patch BIDPOST: archived jobs (deleted in the CRM, auto-added ones cleaned up, taken off the bid portal) are hidden — 🗄 Archived */
  /* patch JOBFILT (owner: "have private public and open closed jobs filter") · patch PORTALONLY (owner 12/11: "feels confusing … ONLY PORTAL
     JOBS SHOW HERE", "201 private jobs and I should only have like 5"): GrayCo staff see ONLY jobs that were ever on the bid portal (the
     server's everOnPortal — a person put it up / made it on the bid site, or a sub did something on it; no field = on the portal). One
     status choice: Open · Closed · 🗄 Archived (default Open; archived jobs are ONLY under 🗄 Archived, never under Open / Closed), then
     who sees it (All · 🔒 Private · 🌐 Public) with counts that follow the status. Picks kept on this device. Only the jobs already
     loaded — no new reads. Nothing stored changes (hidden, never deleted). Subs' lists are unchanged. */
  const isAdm = user.role === 'admin';
  const pjobs = isAdm ? jobs.filter(j => !(j && j.everOnPortal === false)) : jobs;
  const [jfVis, setJfVis] = useState(() => jfLoad('vis'));
  const [jfSt, setJfSt] = useState(() => jfLoad('st'));
  const jfVisOk = (j, v) => v === 'all' || jfVisOf(j) === v;
  const jfStOk = (j, v) => v === 'archived' ? isArchivedJob(j) : !isArchivedJob(j) && (v === 'closed') === jfClosed(j);
  const showArch = isAdm && jfSt === 'archived';
  const visibleJobs = isAdm
    ? pjobs.filter(j => jfStOk(j, jfSt) && jfVisOk(j, jfVis))
    : jobs.filter(j => {
        if (isArchivedJob(j)) return false;
        if (bidJobIds.has(j.id)) return true;  // always show jobs they've bid on
        if (j.status === 'closed' || j.status === 'won' || j.status === 'lost') return false;
        return canSeeJob(j, user, invites);
      });

  const tabSt = on => ({ border: `1px solid ${on ? '#B45309' : styles.border}`, background: on ? '#FFFBEB' : '#fff', color: on ? '#92400E' : '#1C1917', borderRadius: 999, padding: '7px 16px', cursor: 'pointer', fontWeight: 700, fontSize: 14 });
  const chipSt = on => ({ border: `1px solid ${on ? '#B45309' : styles.border}`, background: on ? '#FFFBEB' : 'transparent', color: on ? '#92400E' : styles.text2, borderRadius: 999, padding: '3px 10px', cursor: 'pointer', fontWeight: 600, fontSize: 12 });
  const archBtn = isAdm && (
    <div data-jobfilt="1" style={{ margin: '0 0 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <div role="group" aria-label={Ls('Status', 'Estado')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[['open', Ls('Open', 'Abiertos')], ['closed', Ls('Closed', 'Cerrados')], ['archived', '🗄 ' + t.archivedJobs]].map(([v, l]) =>
          <button key={v} type="button" data-jf-st={v} data-jobtab={v} data-archived-toggle={v === 'archived' ? '1' : undefined} aria-pressed={jfSt === v}
            onClick={() => { setJfSt(v); jfSave('st', v); }} style={tabSt(jfSt === v)}>
            {l} ({pjobs.filter(j => jfStOk(j, v)).length})</button>)}
      </div>
      <div role="group" aria-label={Ls('Who sees it', 'Quién lo ve')} style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginLeft: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: styles.text2, marginRight: 2 }}>{Ls('Who sees it:', 'Quién lo ve:')}</span>
        {[['all', Ls('All', 'Todos')], ['private', '🔒 ' + t.private], ['public', '🌐 ' + t.public]].map(([v, l]) =>
          <button key={v} type="button" data-jf-vis={v} aria-pressed={jfVis === v} onClick={() => { setJfVis(v); jfSave('vis', v); }} style={chipSt(jfVis === v)}>
            {l} ({pjobs.filter(j => jfStOk(j, jfSt) && jfVisOk(j, v)).length})</button>)}
      </div>
    </div>
  );
  /* patch BIDINBOX: the number in the header is what the list shows — "3 of 9" when 🔒 Private / 🌐 Public hides some */
  const allSt = isAdm ? pjobs.filter(j => jfStOk(j, jfSt)).length : visibleJobs.length, headN = visibleJobs.length < allSt ? `${visibleJobs.length} ${Ls('of', 'de')} ${allSt}` : visibleJobs.length;
  if (visibleJobs.length === 0) {
    return <div>{isAdm && <SectionHeader icon={Briefcase} title={showArch ? `${t.jobs} — ${t.archivedJobs}` : t.jobs} count={headN} />}{archBtn}<EmptyState icon={Briefcase}
      message={user.role === 'admin' ? t.noJobsAdmin : t.noJobs} /></div>;
  }

  return (
    <div>
      <SectionHeader icon={Briefcase} title={showArch ? `${t.jobs} — ${t.archivedJobs}` : t.jobs} count={headN} />
      {archBtn}
      <BidReminders t={t} user={user} jobs={visibleJobs} onOpen={onOpen} />
      {/* patch BIDKINDS: 🏢 Commercial bids, then 🏠 Residential bids — each its own grid and empty line */}
      {(() => { const sp = splitKinds(visibleJobs); return ['commercial', 'residential'].map(kind => (
        <section key={kind} data-kind-section={kind}>
          <KindHead kind={kind} count={sp[kind].length} />
          {sp[kind].length === 0 ? <KindEmpty kind={kind} /> :
          <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
            {sp[kind].map(job => {
              const myBidExists = bids.some(b => b.jobId === job.id && b.userId === user.id);
              const jobBids = bids.filter(b => b.jobId === job.id);
              return <JobCard key={job.id} t={t} job={job} user={user} users={users}
                onClick={() => onOpen(job)} myBidExists={myBidExists} bidCount={jobBids.length} />;
            })}
          </div>}
        </section>)); })()}
    </div>
  );
}

/* patch BIDEST: the people who can be a job's PM / estimator (GrayCo staff on the bid site), the Senior Estimator (the CRM's
   Admin → 🧮 Senior Estimator setting, marked by the server), and a commercial bid job (type commercial or not set) */
/* patch PICKROLES (owner 12/10: "All APMs can estimate, so can PMs. If you're just an estimator you can only estimate."): kind 'est' / 'pm' →
   the people the CRM's roles allow there (the server marks each GrayCo person pick: { est, pm } — _lib/pickroles.js); pickOnly people
   (picked by the CRM's roles, no bid-site profile) are only for these pickers */
function staffPick(users, kind) { const a = (users || []).filter(u => u && u.role === 'admin'); return kind && a.some(u => u.pick) ? a.filter(u => !u.pick || u.pick[kind]) : a.filter(u => !u.pickOnly); }
function seniorEstimatorOf(users) { return staffPick(users, 'est').find(u => u.seniorEstimator) || null; }
function commercialJob(j) { const v = String((j && j.projectType) || '').toLowerCase(); return !v || v === 'commercial'; }
/* ✎ Edit Job Details: a PM / estimator id that is not one of the people in the list is no pick at all (the select used to SHOW the
   first person while the form held '' — "Please select an Estimator." with an estimator on screen); a commercial job with none → the Senior Estimator */
function pickOrDefault(id, users, job, isEst) {
  const list = staffPick(users, isEst ? 'est' : 'pm');   /* patch PICKROLES */
  if (id && list.some(u => u.id === id)) return id;
  if (isEst && commercialJob(job)) { const se = seniorEstimatorOf(users); if (se) return se.id; }
  return '';
}
/* patch BIDVIS: the same default as netlify/functions/_lib/subvis.js — the invitation to bid / solicitation / bid form / a bid board's
   page start HIDDEN from subs; plans, specs, addenda and GrayCo's scopes start shown. An admin's "Visible to subs" tick wins. */
const SV_HIDE = /\b(solicitations?|invitations?(\s+(to|for)\s+bids?)?|invite\s+to\s+bid|itb|ifb|rfp|rfq|rfb|bid\s*forms?|proposal\s*forms?|forms?\s+of\s+(bid|proposal)|notices?\s+(to|of)\s+(bidders|contractors|bid|solicitation)|notice\s*&\s*documents|bid\s+notices?|advertisement(\s+for\s+bids)?|legal\s+notices?|instructions?\s+to\s+bidders|bid\s+bonds?|bidders?'?\s+(list|registration)|bid\s+tabulations?|bid\s+invite)\b/i;
const SV_PLAN = /\b(plans?|drawings?|sheets?|blueprints?|addend\w*|specs?|specifications?|project\s+manual|scopes?)\b/i;
const SV_HOST = /(^|\.)(buildingconnected\.com|sam\.gov|bidnetdirect\.com|bonfirehub\.com|demandstar\.com|publicpurchase\.com|planetbids\.com|ionwave\.net|bidsync\.com|periscopeholdings\.com)$/i;
function svSolicitation(item, kind) {
  if (!item || kind === 'scope' || kind === 'addendum') return false;
  const clean = a => a.map(x => String(x == null ? '' : x).trim()).join(' ').replace(/[_\-.]+/g, ' ');
  const text = clean([item.name, item.label, item.category, item.title]), own = clean([item.name, item.label, item.title]);
  if (SV_HIDE.test(text) && !SV_PLAN.test(own)) return true;
  if (kind === 'link' && !SV_PLAN.test(own)) { let h = ''; try { h = new URL(item.url).host; } catch (e) {}
    if (/^(government|buildingconnected|bid\s*board)$/i.test(String(item.board || '').trim()) || SV_HOST.test(h)) return true; }
  return false;
}
/* patch NOLINKS: the same rule as _lib/subvis.js planSetLink — the only link a sub sees is GrayCo's own plan set */
function svPlanSet(l) {
  if (!l || !l.url || String(l.board || '').trim()) return false;
  const own = [l.name, l.label, l.title].map(x => String(x == null ? '' : x).trim()).join(' ').replace(/[_\-.]+/g, ' ');
  let h = ''; try { h = new URL(l.url).host; } catch (e) {}
  if (/(^|\.)(drive\.google\.com|docs\.google\.com|dropbox\.com)$/i.test(h)) return true;   /* patch DRIVEPLANS (owner 11/25) */
  if (/\b(plan\s*-?\s*rooms?|planrooms?|bid\s*rooms?|bid\s*boards?|solicitations?|bidding\s+documents?|bid\s+documents?|documents?\s+for\s+bid)\b/i.test(own) || svSolicitation(l, 'link') || SV_HOST.test(h)) return false;
  return SV_PLAN.test(own);
}
function subsVisible(item, kind) { return item && item.subsVisible === true ? true : item && item.subsVisible === false ? false : !svSolicitation(item, kind); }
function VisToggle({ t, item, kind, onChange }) {
  const on = subsVisible(item, kind);
  return (
    <label data-subvis={on ? 'on' : 'off'} title={t.subsVisHint} onClick={e => e.stopPropagation()}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap',
        padding: '4px 8px', borderRadius: 999, border: `1px solid ${on ? styles.green : styles.border}`, color: on ? styles.green : styles.text2, background: '#fff' }}>
      <input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} style={{ margin: 0 }} />
      {on ? t.subsVisOn : t.subsVisOff}
    </label>
  );
}

/*DOCPILLS*/ /* Olympus-style document buttons: PLANS · SPECS · ADDENDUM #n · PLAN ROOM */
function isPlanFileLink(u) {
  let x; try { x = new URL(String(u || '')); } catch (e) { return false; }
  if (!/^https?:$/.test(x.protocol)) return false;
  if (/(^|\.)(drive\.google\.com|docs\.google\.com|dropbox\.com|dropboxusercontent\.com)$/i.test(x.host)) return true;
  return /\.pdf$/i.test(x.pathname);
}
function docGroups(job) {
  const plans = [], specs = [], add = {}, out = [];
  (job.plans || []).forEach(f => {
    const k = ((f.category || '') + ' ' + (f.name || '')).toLowerCase();
    const m = k.match(/addend\w*[\s_#-]*(?:no\.?\s*)?(\d+)/);
    if (m) (add[m[1]] = add[m[1]] || { num: Number(m[1]), files: [], plan: [] }).plan.push(f);
    else if (/\bspec|specification|project manual|\bmanual\b/.test(k)) specs.push(f);
    else plans.push(f);
  });
  (job.addenda || []).filter(a => a.publishedAt).forEach(a => { const g = (add[a.num] = add[a.num] || { num: Number(a.num), files: [], plan: [] }); g.files.push(...(a.files || [])); });
  if (plans.length) out.push({ key: 'plans', kind: 'plans', files: plans });
  if (specs.length) out.push({ key: 'specs', kind: 'specs', files: specs });
  Object.values(add).sort((a, b) => a.num - b.num).forEach(g => out.push({ key: 'add' + g.num, kind: 'addendum', num: g.num, files: g.plan, addFiles: g.files }));
  /* patch PLANSONLY (owner 12/1): "Open plans" is ONLY a Google Drive / Dropbox plan link or a PDF — never an invitation, plan room, bid board or
     bid-documents link (those are GrayCo-only and listed under the job's links for staff, never as Open plans) */
  (job.plansLinks || []).forEach((l, i) => l && l.url && isPlanFileLink(l.url) && out.push({ key: 'link' + i, kind: 'link', url: l.url, label: l.label }));
  return out;
}
function DocPills({ t, job, onPick, compact }) {
  const gs = docGroups(job);
  if (!gs.length) return null;
  const label = g => g.kind === 'plans' ? t.docPlans : g.kind === 'specs' ? t.docSpecs : g.kind === 'addendum' ? (t.addendumN || 'Addendum #') + g.num : (t.openPlans || g.label || t.docRoom);
  const pill = { display: 'inline-flex', alignItems: 'center', gap: 7, padding: compact ? '7px 13px' : '10px 18px', borderRadius: 999, border: 'none', cursor: 'pointer',
    background: styles.navyDeep, color: styles.accent, fontFamily: styles.fontDisplay, fontWeight: 600, fontSize: compact ? 11 : 12.5, letterSpacing: '0.08em',
    textTransform: 'uppercase', textDecoration: 'none', boxShadow: '0 4px 12px rgba(10,3,56,.18)', transition: 'transform .15s ease, box-shadow .15s ease' };
  const hov = e => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 8px 18px rgba(10,3,56,.26)'; };
  const out = e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = pill.boxShadow; };
  return (
    <div data-docpills="1" style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 10, margin: compact ? '0 0 12px' : '0 0 20px' }}>
      {gs.map(g => g.kind === 'link'
        ? <a key={g.key} data-pill="link" href={g.url} target="_blank" rel="noopener noreferrer" style={pill} onMouseEnter={hov} onMouseLeave={out} onClick={e => { e.stopPropagation(); openDriveLink(e, g.url, g.label, job && job.id); }}>🔗 {label(g)} ↗</a>
        : <button key={g.key} type="button" data-pill={g.kind === 'addendum' ? 'add' + g.num : g.kind} style={pill} onMouseEnter={hov} onMouseLeave={out}
            title={(g.files.length + (g.addFiles ? g.addFiles.length : 0)) + (t === T.es ? ' archivo(s)' : ' file(s)')}
            onClick={e => { if (onPick) { e.stopPropagation(); onPick(g); } }}>
            <Download size={compact ? 12 : 14} /> {label(g)}
          </button>)}
    </div>
  );
}

/* patch BIDPOST: a missing / bad due date says "No due date" (it said "NaN days left · Due Invalid Date"); a YYYY-MM-DD date is that day here */
function parseDue(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : (v ? new Date(v) : null);
  return d && !isNaN(d.getTime()) ? d : null;
}
function dueInfo(v, t) {
  const d = parseDue(v);
  if (!d) return { ok: false, text: t.noDueDate || 'No due date', color: styles.text2, date: '' };
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const days = Math.round((d - today) / 864e5);
  if (days < 0) return { ok: true, days, text: t.overdue, color: styles.red, date: fmtDate(d) };
  if (days === 0) return { ok: true, days, text: t.dueToday, color: styles.accent, date: fmtDate(d) };
  return { ok: true, days, text: `${days} ${t.daysLeft}`, color: days <= 3 ? styles.accent : styles.text2, date: fmtDate(d) };
}
function isArchivedJob(j) { return !!j && (j.status === 'archived' || !!j.archivedAt); }
/* patch JOBFILT: the staff list's two filters — kept per device (try/catch: a blocked storage just means the default) */
const JF_KEY = { vis: 'gc_jobfilt_vis', st: 'gc_jobfilt_st' };
function jfLoad(k) { let v = ''; try { v = localStorage.getItem(JF_KEY[k]) || ''; } catch (e) { /* the default */ }
  return k === 'vis' ? (/^(private|public)$/.test(v) ? v : 'all') : (/^(closed|archived)$/.test(v) ? v : 'open'); }   /* patch PORTALONLY: Open · Closed · 🗄 Archived (an old 'all' → Open) */
function jfSave(k, v) { try { localStorage.setItem(JF_KEY[k], v); } catch (e) { /* this device only */ } }
function jfVisOf(j) { return j && j.visibility === 'private' ? 'private' : 'public'; }   /* no field = public (canSeeJob's rule) */
function jfClosed(j) { return /^(closed|won|lost|awarded)$/i.test(String((j && j.status) || '')) || !!(j && j.biddingClosed) || jobPastDue(j); }
/* patch LATEBID: past the sub due date — the server's rule (bid due date + time, Central; no time = the end of that day) */
function jobPastDue(j) {
  const d = String((j && j.bidDueDate) || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const tm = /^\d{2}:\d{2}$/.test(String(j.bidDueTime || '')) ? j.bidDueTime + ':00' : '23:59:59';
  let off = '-06:00';
  try { const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', timeZoneName: 'shortOffset' }).formatToParts(new Date(d + 'T18:00:00Z')).find(x => x.type === 'timeZoneName'); const m = /GMT([+-])(\d{1,2})/.exec(p ? p.value : ''); if (m) off = m[1] + ('0' + m[2]).slice(-2) + ':00'; } catch (e) { /* the default */ }
  const at = Date.parse(d + 'T' + tm + off); return !!at && Date.now() > at;
}

/* patch PLANREQ-T (owner 11/12: "need to put what trades we are bidding on some places"): the job's trades as chips; a sub's own trades
   are highlighted ("Your trade: Drywall") */
function tradeList(v){ return teSplitTop(v, ',;/\n'); }   /* patch TRADEEDIT: never split inside ( ) */
function tradeMine(trade, mine){ const a = String(trade).toLowerCase(); try { const T = stTC(); if (T && T.same([trade], mine || [], window._gcTradesVocab)) return true; } catch (e) { /* ignore */ }   /* patch SUBTRADES: the same master trade */
  return (mine || []).some(m => { const b = String(m || '').toLowerCase().trim(); return b && (a.indexOf(b) > -1 || b.indexOf(a) > -1); }); }
function JobTrades({ t, job, user, max }) {
  useTxStore();   // patch BIDES: re-draw when a free-typed trade's Spanish arrives
  const list = tradeList(job.tradesSought); if (!list.length) return job.areaFit ? <div style={{ marginTop: 4 }}><AreaFlag fit={job.areaFit} short /></div> : null;   /* patch SUBTRADES */
  const mine = user && user.role === 'sub' ? (user.trades || []) : [];
  const hit = list.filter(x => tradeMine(x, mine)), shown = max ? list.slice(0, max) : list;
  return (
    <div data-trade-chips="1" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', marginTop: 4 }}>
      {hit.length > 0 && <span data-your-trade="1" style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: styles.green, padding: '2px 8px', borderRadius: 999 }}>✓ {t.yourTrade || 'Your trade'}: {hit.map(x => tradeName(x, job.id)).join(', ')}</span>}
      {shown.map(x => <span key={x} data-trade-chip={x} style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, border: `1px solid ${tradeMine(x, mine) ? styles.green : styles.border}`, background: tradeMine(x, mine) ? '#ECFDF5' : '#fff', color: styles.text }}>{tradeName(x, job.id)}</span>)}
      {max && list.length > max && <span style={{ fontSize: 11, color: styles.text2 }}>+{list.length - max}</span>}
      <AreaFlag fit={job.areaFit} short />   {/* patch SUBTRADES: 📍 in / outside their service area — flagged, never hidden */}
    </div>);
}
/* patch BIDPO (owner 11/19: "Should auto-fill in POs, match or use the job's PO. Always have the same PO throughout, but shouldn't have to
   enter one here."): the PO is the CRM's — the server matches / assigns it (netlify/functions/_lib/bidpo.js); here it is only shown, and an
   admin can 🔗 link the job to a CRM job when the server is not sure (or change the link). */
const PO_KEYS = ['poNumber', 'poSource', 'crmProjectId', 'crmProjectName', '_po', 'crmLeadId', 'crmEstId', 'crmLinkedVia', 'pmPending'];   /* + patch BSFILL: the CRM link the save made */
function mergePo(setJobs, fresh) {
  const by = {}; (fresh || []).forEach(f => { if (f && f.id) by[f.id] = f; });
  setJobs(js => js.map(j => { const f = by[j.id]; if (!f) return j; const o = { ...j }; PO_KEYS.forEach(k => { if (f[k] === undefined) delete o[k]; else o[k] = f[k]; }); if (o._crmLink) { delete o._crmLink; delete o._pmName; if (f.pmId !== undefined) o.pmId = f.pmId; } return o; }));
}
/* after a save: the server's PO for these jobs (it was matched / assigned when the save reached the server) */
async function refreshPo(setJobs, ids) {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  await wait(400);
  for (let i = 0; i < 80 && savesPending(); i++) await wait(250);
  try { const { data } = await api('load', { keys: ['jobs'] }); mergePo(setJobs, ((data && data.jobs) || []).filter(j => !ids || ids.includes(j.id))); } catch (e) { /* the next refresh brings it */ }
}
function poNote(t, job) {
  const info = job._po || {}, src = job.poSource || info.source;
  const nm = String(job.crmProjectName || '').replace(job.poNumber ? job.poNumber + ' · ' : /^$/, '');   /* the label is "PO · name" — the PO is already in the box */
  if (src === 'crm') return t.poFromCrm + (nm ? ' · ' + nm : '') + (info.how && t.poHow && t.poHow[info.how] ? ' (' + t.poHow[info.how] + ')' : '');
  if (src === 'assigned') return t.poAssigned;
  if (src === 'bid-site') return t.poBidSite;
  return job.poNumber ? t.poFromCrm : t.poPending;
}
function PoBox({ t, job, isAdmin, setJobs, showToast }) {
  const info = job._po || {};
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cands, setCands] = useState(null);
  const [busy, setBusy] = useState(false);
  const amb = info.state === 'ambiguous';
  const list = cands || (amb ? (info.cands || []) : []);
  async function search(v) {
    setBusy(true);
    try { const r = await api('po-cands', { jobId: job.id, q: v }); setCands(r.cands || []); } catch (e) { showToast(e.message || Ls('Could not load the CRM jobs.', 'No se pudieron cargar los trabajos del CRM.'), 'error'); }
    setBusy(false);
  }
  async function link(pid) {
    setBusy(true);
    try {
      const r = await api('po-link', { jobId: job.id, projectId: pid });
      if (r && r.job) mergePo(setJobs, [r.job]);
      setOpen(false); setCands(null);
      showToast(`${t.poLinkedToast} ${(r && r.job && r.job.poNumber) || '—'}`);
    } catch (e) { showToast(e.message || Ls('Could not link.', 'No se pudo vincular.'), 'error'); }
    setBusy(false);
  }
  const small = { fontSize: 11, color: styles.text3, marginTop: 4, lineHeight: 1.4 };
  const linkBtn = { fontSize: 12, padding: '5px 10px', borderRadius: 6, border: `1px solid ${styles.border}`, background: '#fff', cursor: 'pointer', fontFamily: styles.fontBody };
  return (
    <div data-po-box="1">
      <input style={{ ...inputStyle, background: styles.surface, color: styles.text, fontWeight: 700, cursor: 'default' }} readOnly aria-readonly="true" tabIndex={-1}
        data-po-input="1" value={job.poNumber || ''} placeholder="—" />
      <div data-po-note="1" style={small}>{poNote(t, job)}</div>
      {isAdmin && amb && <div data-po-ambiguous="1" style={{ ...small, color: styles.accentDk, fontWeight: 700 }}>{t.poAmbiguous}</div>}
      {isAdmin && (amb || open) && (
        <div data-po-picker="1" style={{ marginTop: 6, display: 'grid', gap: 6 }}>
          {list.map(c => (
            <button type="button" key={c.pid} data-po-cand={c.pid} disabled={busy} onClick={() => link(c.pid)}
              style={{ ...linkBtn, textAlign: 'left', display: 'flex', justifyContent: 'space-between', gap: 8, opacity: c.open === false ? 0.7 : 1 }}>
              <span><b>{c.po ? 'PO ' + c.po : '—'}</b> · {c.name}{c.address ? ' — ' + c.address : ''}{c.status ? ' · ' + c.status : ''}</span>
              <span style={{ color: styles.accentDk, fontWeight: 700, whiteSpace: 'nowrap' }}>{t.poPick}</span>
            </button>))}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <input style={{ ...inputStyle, flex: 1, minWidth: 160, padding: '6px 8px' }} data-po-search="1" value={q} placeholder={t.poSearch}
              onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search(q); } }} />
            <button type="button" style={linkBtn} disabled={busy} onClick={() => search(q)}>🔎</button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" style={linkBtn} data-po-none="1" disabled={busy} onClick={() => link('__none')}>{t.poNoneOfThese}</button>
            {(job.crmProjectId || job.poNoMatch) && <button type="button" style={linkBtn} data-po-again="1" disabled={busy} onClick={() => link('')}>{t.poMatchAgain}</button>}
          </div>
        </div>)}
      {isAdmin && !amb && (
        <button type="button" data-po-change="1" style={{ ...linkBtn, marginTop: 6 }} disabled={busy}
          onClick={() => { const nx = !open; setOpen(nx); if (nx && !cands) search(''); }}>🔗 {job.crmProjectId ? t.poChangeLink : t.poLinkTo}</button>)}
    </div>);
}
/* patch BIDCONTACT (owner 12/9: "changed it, still says the old one"): Bid details → Contacts is built from the job's CURRENT people (pmId /
   estimatorId → the staff list), never the text saved when it was posted. A saved name that is not the current person is dropped. While the
   job is bid the server sends a sub no PM at all (the estimator only). */
function liveContacts(job, users) {
  const c0 = job.contacts || {}, U = users || [], low = v => String(v || '').trim().toLowerCase();
  const one = (id, name, phone, email) => {
    const u = id ? U.find(x => x.id === id) : null;
    if (u) return { n: u.name || '', p: u.phone || ((low(name) && low(name) === low(u.name)) || (low(email) && low(email) === low(u.email)) ? phone || '' : ''), e: u.email || '' };   /* patch CONTACTPHONE: no phone on the person → the one saved on the job for that same person */
    if (id || !name) return { n: '', p: '', e: '' };   /* assigned to someone the list does not have → nothing stale */
    return { n: name, p: phone || '', e: email || '' };
  };
  const pmSet = !!(job.pmId || job.pmName || job.pmEmail);
  let pm = one(job.pmId, c0.pmName, c0.pmPhone, c0.pmEmail);
  if (!job.pmId && pmSet && pm.n && low(job.pmName) !== low(pm.n) && low(job.pmEmail) !== low(pm.e)) pm = { n: job.pmName || '', p: '', e: job.pmEmail || '' };   /* the job's PM changed */
  if (!pmSet) pm = { n: '', p: '', e: '' };   /* no PM on the job (a sub's view while bidding) */
  const es = one(job.estimatorId, c0.estName, c0.estPhone, c0.estEmail);
  return { pmName: pm.n, pmPhone: pm.p, pmEmail: pm.e, estName: es.n, estPhone: es.p, estEmail: es.e };
}
/* patch CONTACTPHONE (owner 12/10: "phone numbers should be here"): the job page's PROJECT CONTACTS block and the job cards show the same
   phone as Bid details — the person's own, else the phone saved on the job for that same person (the server fills a staff member's work
   phone from the CRM people list). */
function withPhone(person, phone) { return person && !person.phone && !person.msgOnly && phone ? { ...person, phone } : person; }   /* CONTACTPHONE2: never onto an admin (msgOnly) */
function BidDetails({ t, job, users }) {
  useTxStore();
  const w = job.siteWalk || {}, r = job.requirements || {}, c = liveContacts(job, users);
  const X = v => txOf(v, job.id) || v;   /* patch BIDES: GrayCo's typed words in Spanish when Español is on */
  const req = [r.bond && t.reqBond, r.prevailingWage && t.reqPrevailing, r.certifiedPayroll && t.reqPayroll, r.coi && (t.reqCoi + ([r.coiGl && 'GL ' + r.coiGl, r.coiWc && 'WC ' + r.coiWc, r.coiAuto && 'Auto ' + r.coiAuto].filter(Boolean).length ? ' (' + [r.coiGl && 'GL ' + r.coiGl, r.coiWc && 'WC ' + r.coiWc, r.coiAuto && 'Auto ' + r.coiAuto].filter(Boolean).join(', ') + ')' : '')),
    r.licenses && (t.reqLicenses + (r.licensesText ? ': ' + X(r.licensesText) : '')), r.mbeWbe && ('MBE / WBE' + (r.mbeWbeText ? ': ' + X(r.mbeWbeText) : ''))].filter(Boolean);
  const rows = [
    job.projectType && [t.dProjectType, projectTypeName(job.projectType)],
    job.ownerGc && [t.dOwnerGc, job.ownerGc],
    w.date && [t.dSiteWalk, fmtDate(w.date) + (w.time ? ' ' + w.time : '') + (w.location ? ' — ' + X(w.location) : '') + (w.mandatory ? ' (' + t.dMandatory + ')' : '')],
    job.questionsDue && [t.questionsDue, fmtDate(job.questionsDue)],
    (job.startDate || job.duration) && [t.dStart, [job.startDate && fmtDate(job.startDate), job.duration && X(job.duration)].filter(Boolean).join(' · ')],
    req.length && [t.dRequirements, req.join(' · ')],
    (job.alternates || []).length && [t.dAlternates, (job.alternates || []).map(X).join(' · ')],
    (job.unitPrices || []).length && [t.dUnitPrices, (job.unitPrices || []).map(X).join(' · ')],
    (c.pmName || c.estName) && [t.dContacts, (c.pmName && c.estName && c.pmName.toLowerCase() === c.estName.toLowerCase())   /* patch PLANREQ-J: one person doing both → once */
      ? 'PM ' + (t.andWord || '&') + ' ' + t.dEstimator.toLowerCase() + ' ' + c.pmName + [c.pmPhone || c.estPhone, c.pmEmail || c.estEmail].filter(Boolean).map(x => ' · ' + x).join('')
      : [c.pmName && ('PM ' + c.pmName + [c.pmPhone, c.pmEmail].filter(Boolean).map(x => ' · ' + x).join('')), c.estName && (t.dEstimator + ' ' + c.estName + [c.estPhone, c.estEmail].filter(Boolean).map(x => ' · ' + x).join(''))].filter(Boolean).join(' | ')]
  ].filter(Boolean);
  if (!rows.length && !job.bidInstructions) return null;
  return (
    <Card style={{ marginBottom: 16 }}>
      <h3 style={sectionTitleStyle} id="bid-details"><ClipboardList size={18} /> {t.dTitle}</h3>
      <div data-bid-details="1" style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, max-content) 1fr', gap: '6px 14px', fontSize: 14 }}>
        {rows.map(r => <React.Fragment key={r[0]}><div style={{ color: styles.text2, fontWeight: 700 }}>{r[0]}</div><div data-detail={r[0]}>{r[1]}</div></React.Fragment>)}
      </div>
      {job.bidInstructions && <div style={{ marginTop: 10 }}><div style={{ color: styles.text2, fontWeight: 700, fontSize: 14 }}>{t.dInstructions}</div><div data-detail-instructions="1" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 14 }}><Tx text={job.bidInstructions} jobId={job.id} /></div></div>}
    </Card>);
}
function JobCard({ t, job, user, users, onClick, myBidExists, bidCount }) {
  const di = dueInfo(job.bidDueDate, t);
  const dueText = di.text, dueColor = di.color;
  const lc = liveContacts(job, users);
  const pm = withPhone(users?.find(u => u.id === job.pmId), lc.pmPhone);
  const estimator = withPhone(users?.find(u => u.id === job.estimatorId), lc.estPhone);

  function ContactRow({ person, role }) {
    if (!person) return null;
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10, fontSize: 12,
        padding: '6px 0',
      }}>
        <div style={{
          width: 28, height: 28, borderRadius: styles.radiusFull,
          background: styles.accentSoft, display: 'flex', alignItems: 'center',
          justifyContent: 'center', flexShrink: 0,
        }}>
          <Shield size={13} color={styles.accent} strokeWidth={2.2} />
        </div>
        <div style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>
          <div style={{ fontWeight: 600, color: styles.text, letterSpacing: '-0.01em' }}>{person.name}</div>
          <div style={{ color: styles.text2, fontSize: 11, letterSpacing: '-0.005em' }}>
            {role}
          </div>
        </div>
        {person.phone && (
          <a href={`tel:${person.phone.replace(/\D/g, '')}`}
            onClick={e => e.stopPropagation()}
            style={{
              fontSize: 12, fontWeight: 600, color: styles.accent,
              textDecoration: 'none', whiteSpace: 'nowrap',
              padding: '5px 10px', background: '#fff',
              borderRadius: styles.radiusFull, flexShrink: 0,
              boxShadow: styles.shadowSm, letterSpacing: '-0.01em',
            }}>
            📞 {person.phone}
          </a>
        )}
      </div>
    );
  }

  return (
    <Card hover onClick={onClick}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 14, flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {job.status === 'won' && <Badge color={styles.green}>★ {t.wonJob}</Badge>}
          {job.status === 'lost' && <Badge color={styles.text2}>{t.lostJob}</Badge>}
          {(!job.status || job.status === 'open') && <Badge color={styles.green}>● {t.open}</Badge>}
          {job.status === 'closed' && <Badge color={styles.text2}>{t.closed}</Badge>}
          {(job.draft === true || job.status === 'draft') && <Badge color={styles.accent}>📝 {t.draftBadge}</Badge>}
          {(job.visibility === 'private') && <Badge color={styles.blue}>🔒 {t.private}</Badge>}
          {isArchivedJob(job) && <Badge color={styles.text2}>🗄 {t.archivedBadge}</Badge>}
        </div>
        {myBidExists && <Badge color={styles.blue}>✓ {t.yourBid}</Badge>}
      </div>

      <h3 style={{
        fontFamily: styles.fontBody, fontSize: 18, fontWeight: 700,
        margin: '4px 0 12px', letterSpacing: '-0.02em', color: styles.text,
        lineHeight: 1.25,
      }}>{job.title}</h3>

      {job.address && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: styles.text2, marginBottom: 8, letterSpacing: '-0.01em' }}>
          <MapPin size={14} /> {job.address}
        </div>
      )}

      {(job.poNumber || job.projectId) && (
        <div style={{
          display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10,
        }}>
          {job.poNumber && (
            <span style={{
              fontSize: 11, color: styles.text2, fontWeight: 600,
              background: styles.surface, padding: '3px 9px',
              borderRadius: styles.radiusFull, letterSpacing: '-0.005em',
            }}>{t.poShort} {job.poNumber}</span>
          )}
          {job.projectId && (
            <span style={{
              fontSize: 11, color: styles.text2, fontWeight: 600,
              background: styles.surface, padding: '3px 9px',
              borderRadius: styles.radiusFull, letterSpacing: '-0.005em',
            }}>{t.projectRef} {job.projectId}</span>
          )}
        </div>
      )}

      <InvTrades job={job} compact />   {/* patch INVONCE: the trades THEY were invited for */}
      {/* Role + trades sought — quick context for subs scanning the list */}
      {(job.grayCoRole || job.tradesSought) && (
        <div style={{
          background: '#FFFBEB', padding: '8px 12px', borderRadius: 8,
          marginBottom: 10, fontSize: 12, color: styles.text, lineHeight: 1.5,
          border: `1px solid ${styles.accentSoft}`,
        }}>
          <span style={{ fontWeight: 700, color: styles.accentDk }}>
            {job.grayCoRole === 'sub' ? '🔨 ' + t.weSub : '🏗️ ' + t.weGC}
          </span>
          {job.tradesSought && <JobTrades t={t} job={job} user={user} max={6} />}
        </div>
      )}

      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontSize: 12, color: dueColor, fontWeight: 600, marginBottom: 16,
        background: dueColor === styles.red ? styles.redSoft : (dueColor === styles.accent ? styles.accentSoft : styles.surface),
        padding: '5px 10px', borderRadius: styles.radiusFull, letterSpacing: '-0.01em',
      }}>
        <Clock size={12} /> {dueText}{di.ok ? ` · ${t.dueOn} ${di.date}` : ''}
      </div>

      {(pm || estimator) && (
        <div style={{
          background: styles.surface, padding: '10px 14px', borderRadius: 10,
          marginBottom: 14,
        }}>
          <ContactRow person={pm} role={t.projectManager} />
          {pm && estimator && estimator.id !== pm.id && (
            <div style={{ borderTop: `1px solid ${styles.border}`, margin: '4px -14px' }} />
          )}
          {(!pm || !estimator || estimator.id !== pm.id) && (
            <ContactRow person={estimator} role={t.estimator} />
          )}
        </div>
      )}

      {job.scope && (
        <div style={{
          fontSize: 13, color: styles.text2, lineHeight: 1.55, marginBottom: 14,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
          overflow: 'hidden', letterSpacing: '-0.01em',
        }}>
          <Tx text={job.scope} jobId={job.id} noToggle />
        </div>
      )}

      <DocPills t={t} job={job} compact />
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        paddingTop: 14, borderTop: `1px solid ${styles.border}`,
        fontSize: 12, color: styles.text2, letterSpacing: '-0.01em',
      }}>
        <span>
          {user.role !== 'admin' && psNoPlans(job) ? <PlansSoonMail job={job} users={users} compact /> : <>{job.plans?.length || 0} {job.plans?.length === 1 ? t.planOne : t.planMany}</>}
          {user.role === 'admin' && ` · ${bidCount} ${bidCount === 1 ? t.bid : t.bids}`}
          {user.role === 'admin' && psNoPlans(job) && <span data-plans-soon-staff="card" style={{ color: styles.text3 || styles.text2 }}>{' · ' + Ls('Subs see: Plans coming soon', 'Los subcontratistas ven: Planos próximamente')}</span>}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: styles.accent, fontWeight: 600 }}>
          {t.view} <ChevronRight size={14} />
        </span>
      </div>
    </Card>
  );
}

/* ============================================================
   PLANS REQUESTS (owner request 21 Oct 2026): a sub asks for the plans of a job that has none yet; GrayCo sees
   who asked and uploads a ZIP or a PDF (a ZIP is unpacked on the server, folders kept as categories); everyone
   who asked gets "Plans are ready" by e-mail.
   ============================================================ */
/* patch BIDPOST (owner: "can I add a decent size plan set to it as a public bid?"): a single file up to 50 MB, a ZIP (unpacked, 250 MB),
   and over 50 MB a 🔗 plan link (Google Drive / Dropbox share link) — or, when Google Drive is set up (netlify/functions/gdrive.js), the big
   file goes straight to the job's Drive folder and its view link is added. Subs see a link as "Open plans ↗". */
async function driveCall(body) {
  const tk = await authToken();
  const r = await fetch('/.netlify/functions/gdrive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.error || ('Google Drive answered ' + r.status));
  return j;
}
function PlanLinkBox({ t, job, showToast, onLink }) {
  const [url, setUrl] = useState(''), [label, setLabel] = useState(''), [drive, setDrive] = useState(null), [busy, setBusy] = useState('');
  const bigRef = useRef(null);
  useEffect(() => { let off = false; driveCall({ action: 'status' }).then(r => { if (!off) setDrive(!!(r && r.configured)); }).catch(() => { if (!off) setDrive(false); }); return () => { off = true; }; }, []);
  function add(u, l) {
    let v = String(u || '').trim(); if (!v) { showToast(t.linkNeed || 'Paste the share link.', 'error'); return false; }
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    if (!/^https:\/\/[^\s"<>]{4,1500}$/i.test(v)) { showToast(t.linkBad || 'That is not a link.', 'error'); return false; }
    onLink({ id: newId('pl'), url: v, label: String(l || '').trim() || (/drive\.google|docs\.google/i.test(v) ? 'Plans (Google Drive)' : /dropbox/i.test(v) ? 'Plans (Dropbox)' : 'Plans'), at: new Date().toISOString() });
    showToast(t.linkAdded || 'Plan link added — subs see "Open plans ↗".');
    return true;
  }
  async function big(f) {
    if (!f) return;
    setBusy(f.name);
    try {
      const st = await driveCall({ action: 'upload-start', pid: job.crmProjectId || job.id, job: job.title, name: f.name, type: f.type || 'application/pdf', size: f.size });
      const put = await fetch(st.uploadUrl, { method: 'PUT', headers: { 'Content-Type': f.type || 'application/pdf' }, body: f });
      const meta = await put.json().catch(() => ({}));
      if (!put.ok || !meta.id) throw new Error('The upload to Google Drive did not finish (' + put.status + ').');
      const done = await driveCall({ action: 'upload-done', fileId: meta.id });
      add(done.link, f.name);
    } catch (e) { showToast(e.message, 'error'); }
    setBusy('');
    if (bigRef.current) bigRef.current.value = '';
  }
  return (
    <div data-planlink-box="1" style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${styles.border}` }}>
      {drive && <div style={{ marginBottom: 8 }}>
        <input ref={bigRef} type="file" accept={ACCEPT_ALL} style={{ display: 'none' }} data-plans="bigfile" onChange={e => big((e.target.files || [])[0])} />
        <Btn data-plans="drive" disabled={!!busy} onClick={() => bigRef.current && bigRef.current.click()}>{busy ? (t.plansUploading + ' ' + busy) : '☁ ' + (t.driveBig || 'Upload big file to Google Drive')}</Btn>
      </div>}
      <div style={{ fontSize: 12, fontWeight: 700, color: styles.text2, marginBottom: 6 }} data-plans="linkhint">{drive ? (t.linkOr || 'Or paste a Drive / Dropbox link') : (t.linkBig || 'Or paste a Drive / Dropbox link')}</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <input style={{ ...inputStyle, flex: '2 1 220px' }} data-plans="linkurl" placeholder={Ls('https://drive.google.com/…  or  https://www.dropbox.com/…', 'https://drive.google.com/…  o  https://www.dropbox.com/…')} value={url} onChange={e => setUrl(e.target.value)} />
        <input style={{ ...inputStyle, flex: '1 1 140px' }} data-plans="linklabel" placeholder={t.linkLabelPh || 'Name (e.g. Full plan set)'} value={label} onChange={e => setLabel(e.target.value)} />
        <Btn data-plans="linkadd" onClick={() => { if (add(url, label)) { setUrl(''); setLabel(''); } }}>🔗 {t.linkAddBtn || 'Add plan link'}</Btn>
      </div>
    </div>
  );
}
/* patch PLANREQ (owner 11/12): "📩 Request plans / more info" — what they need (Plans · Specs · Site walk / access · Other) + a note; their
   company / name / phone / e-mail come from their profile. The job's PM + estimator get an e-mail, a CRM message and a To-Do (subportal.js
   request-plans). One open request per sub per job. A big button on a job with no plans (no files, no 🔗 link); a small link otherwise. */
const PR_KEYS = ['plans', 'specs', 'sitewalk', 'other'];
function prLabel(t, k){ return { plans: t.prPlans, specs: t.prSpecs, sitewalk: t.prSitewalk, other: t.prOther }[k] || k; }
/* patch SUBFLOW (owner 11/23: "trying to put addendum here it won't let me … when I put an addendum it should put it under Addendums on the
   bid portal"): 📎 Post addendum — the CRM's 📎 Addenda tab on the bid site (the same server code, bid-hub op addendum): the next number (or the
   one the file says), title, date, what changed, files, a new bid due date, and "e-mail the subs who can see this job" (it waits on ✅ Approvals;
   held in data-entry mode). Published at once — subs see it under Addenda and acknowledge it. */
function AddendumPost({ t, job, showToast, prefill, onClose, setJobs, onPlain }) {
  const nextNum = Math.max(0, ...(job.addenda || []).map(a => Number(a && a.num) || 0)) + 1;
  const [open, setOpen] = useState(false);
  const [num, setNum] = useState(nextNum);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [due, setDue] = useState('');
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null);
  const used = (job.addenda || []).map(a => Number(a && a.num) || 0);
  useEffect(() => {
    if (!prefill) return;
    const n = prefill.num && used.indexOf(prefill.num) < 0 ? prefill.num : nextNum;
    setNum(n); setFiles(prefill.files.map(f => ({ name: f.name, size: f.size, type: f.type, fileRef: f.fileRef })));
    setTitle(prefill.files.length === 1 ? prefill.files[0].name.replace(/\.[A-Za-z0-9]{1,5}$/, '') : ''); setOpen(true); setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill && prefill.at]);
  async function pick(list) {
    setBusy(true); setErr('');
    try {
      const out = [];
      list = await expandBig(list, m => showToast(m));   /* patch PLANSPLIT */
      bigPrefetch(list);   /* patch BIGUPLOAD: the big ones start now, two at a time */
      for (const f of list) {
        if (!ALL_RE.test(f.name)) { setErr(f.name + ' ' + t.badType); continue; }
        if (f.size > 50 * 1024 * 1024 && !bigOk()) { setErr(f.name + ' ' + t.tooBig); continue; }   /* patch BIGUPLOAD: staff — any size */
        out.push({ name: f.name, size: f.size, type: f.type || 'application/octet-stream', fileRef: await uploadBlob(f, f.name) });
      }
      setFiles(fs => fs.concat(out));
    } catch (e) { setErr(e.message); }
    setBusy(false); if (ref.current) ref.current.value = '';
  }
  function close() { setOpen(false); setFiles([]); setTitle(''); setText(''); setDue(''); setErr(''); if (onClose) onClose(); }
  async function post() {
    if (!text.trim() && !title.trim() && !files.length) { setErr(t.addNeed); return; }
    setBusy(true); setErr('');
    try {
      const r = await api('addendum-post', { op: 'addendum', jobId: job.id, num, title, date, text, files, newDue: due, notify });
      const { data } = await api('load', { keys: ['jobs'] });
      const fresh = ((data && data.jobs) || []).find(x => x.id === job.id);   /* the server's copy (never save a stale one over it) */
      if (fresh) setJobs(js => js.map(j => j.id === job.id ? { ...j, ...fresh } : j));
      showToast(t.addDone.replace('{n}', r.num) + (r.notice && r.notice.status === 'held' ? t.addHeld : r.notice && r.notice.status === 'waiting' ? t.addWaits : ''));
      close();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const inp = { width: '100%', boxSizing: 'border-box', padding: 8, borderRadius: 6, border: `1px solid ${styles.border}`, fontFamily: 'inherit', fontSize: 15 };
  if (!open) return <div style={{ marginBottom: 10 }}><Btn size="sm" data-addpost="open" onClick={() => { setNum(nextNum); setOpen(true); }}>📎 {t.addPost}</Btn></div>;
  return (
    <div data-addpost="form" style={{ marginBottom: 14, padding: 12, borderRadius: 8, background: '#FFFBEB', border: `1px solid ${styles.accent}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {prefill && <div data-addpost="ask" style={{ fontWeight: 700 }}>📎 {prefill.files.map(f => f.name).join(', ')} {t.addAsk}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ flex: '0 0 110px' }}>{t.addNum}<input data-addpost="num" type="number" min="1" max="99" value={num} onChange={e => setNum(parseInt(e.target.value, 10) || nextNum)} style={inp} /></label>
        <label style={{ flex: '1 1 160px' }}>{t.addDate}<input data-addpost="date" type="date" value={date} onChange={e => setDate(e.target.value)} style={inp} /></label>
      </div>
      <label>{t.addTitle}<input data-addpost="title" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} style={inp} /></label>
      <label>{t.addText}<textarea data-addpost="text" rows={3} value={text} maxLength={8000} onChange={e => setText(e.target.value)} style={inp} /></label>
      <div>{t.addFiles}: {files.length ? files.map((f, i) => <span key={i} data-addpost="file" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', margin: '2px 6px 2px 0', padding: '2px 8px', borderRadius: 999, background: '#fff', border: `1px solid ${styles.border}`, fontSize: 13 }}>📄 {f.name}<button type="button" aria-label="remove" onClick={() => setFiles(files.filter((x, j) => j !== i))} style={{ border: 0, background: 'none', cursor: 'pointer' }}>✕</button></span>) : '—'}
        <input ref={ref} type="file" multiple accept={ACCEPT_ALL} style={{ display: 'none' }} data-addpost="pick" onChange={e => pick(Array.from(e.target.files || []))} />
        <Btn size="sm" variant="ghost" disabled={busy} onClick={() => ref.current && ref.current.click()}>{t.addPick}</Btn></div>
      <label>{t.addNewDue}<input data-addpost="due" type="date" value={due} onChange={e => setDue(e.target.value)} style={inp} /></label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13 }}><input data-addpost="notify" type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} style={{ marginTop: 3 }} />{t.addNotify}</label>
      {err && <div role="alert" data-addpost="err" style={{ color: '#B91C1C', fontSize: 13 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn data-addpost="send" disabled={busy} onClick={post}>{t.addSend}{num}</Btn>
        <Btn variant="ghost" disabled={busy} onClick={close}>{t.addCancel}</Btn>
        {prefill && onPlain && <Btn variant="ghost" size="sm" data-addpost="plain" disabled={busy} onClick={async () => { const fs = files.slice(); close(); for (const f of fs) await onPlain(f); }}>{t.addPlain}</Btn>}
      </div>
    </div>
  );
}

/* patch ADDEDIT (owner 11/23: "I need to be able to edit an addendum there too"): ✎ Edit on a posted addendum (admin) — title, date, what
   changed, files (add / take off), the bid due date; the e-mail about the update only when ticked (it waits on ✅ Approvals). The server
   (bid-hub op addendumedit) keeps the old version in the addendum's history and asks the subs to acknowledge it again. */
function AddendumEdit({ t, job, a, showToast, setJobs, onClose }) {
  const [title, setTitle] = useState(a.title || '');
  const [date, setDate] = useState(a.date || '');
  const [text, setText] = useState(a.text || '');
  const [files, setFiles] = useState((a.files || []).map(f => ({ name: f.name, size: f.size, type: f.type, fileRef: f.fileRef })));
  const [due, setDue] = useState('');
  const [notify, setNotify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null);
  async function pick(list) {
    setBusy(true); setErr('');
    try {
      const out = [];
      list = await expandBig(list, m => showToast(m));   /* patch PLANSPLIT */
      bigPrefetch(list);   /* patch BIGUPLOAD: the big ones start now, two at a time */
      for (const f of list) {
        if (!ALL_RE.test(f.name)) { setErr(f.name + ' ' + t.badType); continue; }
        if (f.size > 50 * 1024 * 1024 && !bigOk()) { setErr(f.name + ' ' + t.tooBig); continue; }   /* patch BIGUPLOAD: staff — any size */
        out.push({ name: f.name, size: f.size, type: f.type || 'application/octet-stream', fileRef: await uploadBlob(f, f.name) });
      }
      setFiles(fs => fs.concat(out));
    } catch (e) { setErr(e.message); }
    setBusy(false); if (ref.current) ref.current.value = '';
  }
  async function save() {
    if (!text.trim() && !title.trim() && !files.length) { setErr(t.addNeed); return; }
    setBusy(true); setErr('');
    try {
      const r = await api('addendum-edit', { jobId: job.id, num: a.num, title, date, text, files, newDue: due, notify });
      const { data } = await api('load', { keys: ['jobs'] });
      const fresh = ((data && data.jobs) || []).find(x => x.id === job.id);   /* the server's copy (never save a stale one over it) */
      if (fresh) setJobs(js => js.map(j => j.id === job.id ? { ...j, ...fresh } : j));
      showToast(r.unchanged ? t.addEditSame : t.addEditDone.replace('{n}', a.num) + (r.notice && r.notice.status === 'held' ? t.addHeld : r.notice && r.notice.status === 'waiting' ? t.addWaits : ''));
      onClose();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const inp = { width: '100%', boxSizing: 'border-box', padding: 8, borderRadius: 6, border: `1px solid ${styles.border}`, fontFamily: 'inherit', fontSize: 15 };
  return (
    <div data-addedit="form" style={{ marginTop: 10, padding: 12, borderRadius: 8, background: '#FFFBEB', border: `1px solid ${styles.accent}`, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontWeight: 700 }}>{t.addEditT}{a.num}</div>
      <label>{t.addDate}<input data-addedit="date" type="date" value={date} onChange={e => setDate(e.target.value)} style={inp} /></label>
      <label>{t.addTitle}<input data-addedit="title" value={title} maxLength={200} onChange={e => setTitle(e.target.value)} style={inp} /></label>
      <label>{t.addText}<textarea data-addedit="text" rows={3} value={text} maxLength={8000} onChange={e => setText(e.target.value)} style={inp} /></label>
      <div>{t.addFiles}: {files.length ? files.map((f, i) => <span key={i} data-addedit="file" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', margin: '2px 6px 2px 0', padding: '2px 8px', borderRadius: 999, background: '#fff', border: `1px solid ${styles.border}`, fontSize: 13 }}>📄 {f.name}<button type="button" aria-label="remove" data-addedit="rmfile" onClick={() => setFiles(files.filter((x, j) => j !== i))} style={{ border: 0, background: 'none', cursor: 'pointer' }}>✕</button></span>) : '—'}
        <input ref={ref} type="file" multiple accept={ACCEPT_ALL} style={{ display: 'none' }} data-addedit="pick" onChange={e => pick(Array.from(e.target.files || []))} />
        <Btn size="sm" variant="ghost" disabled={busy} onClick={() => ref.current && ref.current.click()}>{t.addPick}</Btn></div>
      <label>{t.addEditDue} {job.bidDueDate || '—'}{job.bidDueTime ? ' ' + job.bidDueTime : ''}<input data-addedit="due" type="date" value={due} onChange={e => setDue(e.target.value)} style={inp} /></label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13 }}><input data-addedit="notify" type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} style={{ marginTop: 3 }} />{t.addEditNotify}</label>
      {err && <div role="alert" data-addedit="err" style={{ color: '#B91C1C', fontSize: 13 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn data-addedit="save" disabled={busy} onClick={save}>{t.addEditSave}{a.num}</Btn>
        <Btn variant="ghost" disabled={busy} onClick={onClose}>{t.addCancel}</Btn>
      </div>
    </div>
  );
}

/* patch PLANSSOON (owner 12/11): no plan files and no plan links → subs: "Plans coming soon — e-mail the estimator" + ✉️ (estimator → PM → bids@) */
function PlansSoonMail({ job, users, compact }) {
  const href = psMailto(job, users);
  if (compact) return (<span data-plans-soon-card="1" style={{ color: '#92400E', fontWeight: 600 }}>📐 {Ls('Plans coming soon — e-mail the estimator', 'Planos próximamente — escriba al estimador')}{' '}
    <a href={href} data-plans-soon-mail="card" onClick={e => e.stopPropagation()} aria-label={Ls('E-mail the estimator', 'Escribir al estimador')} style={{ textDecoration: 'none' }}>✉️</a></span>);
  return (<div data-plans-soon-line="1" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
    <span style={{ fontWeight: 700, fontSize: 15 }}>📐 {Ls("Plans coming soon — if you're interested, e-mail the estimator", 'Planos próximamente — si le interesa, escriba al estimador')}</span>
    <a href={href} data-plans-soon-mail="page" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, background: styles.accent, color: styles.navy, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>✉️ {Ls('E-mail the estimator', 'Escribir al estimador')}</a>
  </div>);
}
function PlansSoonStaffNote() { return <div data-plans-soon-staff="1" style={{ fontSize: 12, color: styles.text3 || styles.text2, marginTop: 4 }}>{Ls('Subs see: Plans coming soon', 'Los subcontratistas ven: Planos próximamente')}</div>; }
function pc0(job) { return !!(job && job.planContact); }
function PlanContactLine({ t, pc }) {   /* patch SUBPLANS */
  return (<div data-plancontact={pc.role === 'office' ? 'office' : 'estimator'} style={{ fontSize: 13, color: styles.text2, marginBottom: 6 }}>{t.spPlanQ}: <b style={{ color: styles.text }}>{pc.role === 'office' ? t.spOffice : t.spEst + ' ' + (pc.name || '')}</b>
    {pc.phone ? <> · <a href={`tel:${String(pc.phone).replace(/[^\d+]/g, '')}`} style={{ color: styles.accentDk || styles.primary, fontWeight: 700 }}>📞 {pc.phone}</a></> : null}</div>);
}
function PlansRequests({ t, job, user, isAdmin, showToast, onAdded, onLink, onAddendum, users }) {
  const [reqs, setReqs] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(false);
  const [err, setErr] = useState('');
  const hasPlans = (job.plans || []).length > 0 || (job.plansLinks || []).length > 0;
  const [needs, setNeeds] = useState(() => ({ plans: false, specs: false, sitewalk: false, other: false }));   /* patch BIDPLANS: no plans → "Plans coming soon"; asking is optional, nothing pre-ticked */
  const fileRef = useRef(null);
  useEffect(() => {
    let off = false;
    api('load', { keys: ['planreqs'] }).then(r => { if (!off) setReqs(((r && r.data && r.data.planreqs) || []).filter(q => q.jobId === job.id)); }).catch(() => { if (!off) setReqs([]); });
    return () => { off = true; };
  }, [job.id]);
  async function askPlans() {   /* patch SUBPLANS: no plans → one tap asks the estimator for them */
    setErr(''); setBusy(true);
    try { const r = await api('request-plans', { jobId: job.id, needs: ['plans'], note: '' }); setReqs([...(reqs || []).filter(q => q.jobId !== job.id), r.request || { jobId: job.id, status: 'open', needs: ['plans'] }]); showToast(t.spReqd); }
    catch (e) { setErr(e.message); showToast(e.message, 'error'); }
    setBusy(false);
  }
  async function ask() {
    const picked = PR_KEYS.filter(k => needs[k]);
    setErr('');
    if (!picked.length) { setErr(t.prPickOne); return; }
    if (picked.length === 1 && picked[0] === 'other' && !note.trim()) { setErr(t.prOtherNote); return; }
    setBusy(true);
    try { const r = await api('request-plans', { jobId: job.id, needs: picked, note }); setReqs([...(reqs || []).filter(q => q.jobId !== job.id), r.request || { jobId: job.id, status: 'open', needs: picked }]); setForm(false); setNote(''); showToast(t.prSent); }
    catch (e) { setErr(e.message); showToast(e.message, 'error'); }
    setBusy(false);
  }
  async function upload(files) {
    if (!files || !files.length) return;
    setBusy(true);
    try {
      let added = [], scoped = [], skipped = [], told = 0, adds = [];
      files = await expandBig(files, m => showToast(m));   /* patch PLANSPLIT: big plans → loadable parts */
      bigPrefetch(files);   /* patch BIGUPLOAD */
      for (const f of files) {
        if (!ALL_RE.test(f.name)) { skipped.push(f.name + ' ' + t.badType); continue; }   /* patch SUBFLOW: say why (was only the name) */
        if (f.size > 50 * 1024 * 1024 && !bigOk()) { skipped.push(f.name + ' ' + t.tooBig); continue; }   /* patch BIGUPLOAD */
        const path = await uploadBlob(f, f.name);
        const r = await api('plans-import', { jobId: job.id, fileRef: path, name: f.name, size: f.size, planSet: planTag(f) });
        adds = adds.concat(r.addenda || []);   /* patch SUBFLOW: a file named as an addendum is not filed with the plans — the 📎 Post addendum box opens with it */
        added = added.concat(r.added || []); scoped = scoped.concat(r.scoped || []); skipped = skipped.concat((r.skipped || []).map(x => x.name + ' (' + x.why + ')')); told += r.notified || 0;
      }
      if (added.length || scoped.length) onAdded(added, scoped);
      if (adds.length && onAddendum) onAddendum(adds);
      if (adds.length && !added.length && !scoped.length && !skipped.length) { setBusy(false); if (fileRef.current) fileRef.current.value = ''; return; }
      const where = added.concat(scoped).filter(x => (x.trades || []).length || x.kind !== 'plans').slice(0, 4).map(x => x.name + ' → ' + (x.kind === 'scope' ? (x.trades || []).join(', ') + ' ' + t.scopeWord : x.kind === 'specs' ? t.specsWord + ((x.trades || []).length ? ' (' + x.trades.join(', ') + ')' : '') : t.plans + ' (' + (x.trades || []).join(', ') + ')'));
      showToast(t.plansUploaded.replace('{n}', added.length + scoped.length) + (where.length ? ' · ' + where.join(' · ') : '') + (told ? ' ' + t.plansTold.replace('{n}', told) : '') + (skipped.length ? ' — ' + t.plansSkipped + ': ' + skipped.slice(0, 4).join(', ') : ''), skipped.length && !added.length ? 'error' : undefined);
      if (added.length) api('load', { keys: ['planreqs'] }).then(r => setReqs(((r && r.data && r.data.planreqs) || []).filter(q => q.jobId === job.id))).catch(() => {});
    } catch (e) { showToast(e.message, 'error'); }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  }
  if (isAdmin) {
    const list = reqs || [], open = list.filter(q => q.status !== 'closed' && !q.closedAt && !q.notifiedAt);
    return (
      <div id="plans-admin" style={{ marginBottom: 12, padding: 12, borderRadius: 8, background: open.length ? '#FFFBEB' : styles.cream, border: `1px solid ${open.length ? styles.accent : styles.border}` }}>
        {list.length > 0 && <div data-plans="count" style={{ fontWeight: 700, marginBottom: 6 }}>{t.prAdminTitle} — {open.length} {t.prAdminOpen}{list.length > open.length ? ' · ' + (list.length - open.length) + ' ' + t.prAdminClosed : ''}</div>}
        {list.length > 0 && <div data-planreq-admin="1" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 8 }}>{list.map(q => {
          const isOpen = q.status !== 'closed' && !q.closedAt && !q.notifiedAt;
          return <div key={q.id || q.userId} data-planreq={q.id} style={{ fontSize: 12, color: styles.text2 }}><b style={{ color: styles.text }}>{q.company || q.name || q.email}</b>{' · '}{(q.needs && q.needs.length ? q.needs : ['plans']).map(k => prLabel(t, k)).join(', ')}{q.note ? ' — “' + q.note + '”' : ''}{' · '}{[q.name, q.phone, q.email].filter(Boolean).join(' · ')} <span style={{ fontWeight: 700, color: isOpen ? '#92400e' : styles.green }}>{isOpen ? t.prAdminOpen : t.prAdminClosed}</span></div>; })}
          <div style={{ fontSize: 11, color: styles.text2 }}>{t.prAdminHow}</div></div>}
        <input ref={fileRef} type="file" multiple accept={ACCEPT_ALL} style={{ display: 'none' }} data-plans="file"
          onChange={e => upload(Array.from(e.target.files || []))} />
        <Btn data-plans="upload" disabled={busy} onClick={() => fileRef.current && fileRef.current.click()}>{busy ? t.plansUploading : '⬆ ' + t.uploadPlansZip}</Btn>
        <div style={{ fontSize: 11, color: styles.text2, marginTop: 6 }}>{t.plansZipHint}</div>
        {onLink && <PlanLinkBox t={t} job={job} showToast={showToast} onLink={onLink} />}
        {psNoPlans(job) && <PlansSoonStaffNote />}
      </div>
    );
  }
  if (reqs === null) return null;
  const mine = reqs.find(q => q.jobId === job.id);
  const mineOpen = !!mine && mine.status !== 'closed' && !mine.closedAt && !mine.notifiedAt;
  const when = v => { try { return v ? new Date(v).toLocaleDateString(dloc()) : ''; } catch (e) { return ''; } };
  const formBox = form && (
    <div data-planreq-form="1" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontWeight: 700 }}>{t.prWhat}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{PR_KEYS.map(k => (
        <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 36, padding: '4px 10px', border: `1px solid ${needs[k] ? styles.accent : styles.border}`, borderRadius: 999, background: needs[k] ? '#FFF7D6' : '#fff', cursor: 'pointer', fontSize: 14 }}>
          <input type="checkbox" data-planreq-need={k} checked={!!needs[k]} onChange={e => setNeeds({ ...needs, [k]: e.target.checked })} /> {prLabel(t, k)}</label>))}</div>
      <textarea data-plans="note" value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={1000} placeholder={t.prNotePh}
        style={{ width: '100%', boxSizing: 'border-box', padding: 8, borderRadius: 6, border: `1px solid ${styles.border}`, fontFamily: 'inherit', fontSize: 14 }} />
      <div data-planreq-from="1" style={{ fontSize: 12, color: styles.text2 }}>{t.prFrom}: <b>{user.company || user.name}</b>{[user.name, user.phone, user.email].filter(Boolean).map(x => ' · ' + x).join('')}</div>
      {err && <div role="alert" data-planreq-err="1" style={{ color: '#B91C1C', fontSize: 13 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn data-plans="ask" disabled={busy} onClick={ask}>📩 {t.prSend}</Btn>
        <Btn variant="ghost" disabled={busy} onClick={() => { setForm(false); setErr(''); }}>{t.prCancel}</Btn>
      </div>
    </div>);
  const status = mine && (mineOpen ? (
    <div data-plans="asked" style={{ fontWeight: 600 }}>✓ {t.prOpen.replace('{d}', when(mine.at))}: {(mine.needs || ['plans']).map(k => prLabel(t, k)).join(', ')}<div style={{ fontWeight: 400, fontSize: 13, color: styles.text2 }}>{t.prWaiting}</div></div>
  ) : mine.closedHow === 'answered' ? (
    <div data-plans="answered" style={{ fontSize: 14 }}><b>💬 {t.prAnswered}:</b> <span style={{ whiteSpace: 'pre-wrap' }}>{mine.reply}</span></div>
  ) : mine.closedHow === 'sent' ? (
    <div data-plans="sent" style={{ fontSize: 14 }}><b>✅ {t.prSentNote}</b>{mine.sentNote ? ': ' + mine.sentNote : '.'}</div>
  ) : hasPlans ? <div data-plans="ready" style={{ fontWeight: 600, color: styles.green }}>✅ {t.prPosted}</div> : null);
  const shut = !!job.biddingClosed || /^(closed|won|lost|awarded)$/i.test(String(job.status || ''));   /* patch BIDSHUT: bidding is closed → the server takes no request, so there is no button for one */
  if (shut && !hasPlans) return status ? <div id="plans-request" data-planreq-shut="1" style={{ marginBottom: 12 }}>{status}</div> : null;
  if (hasPlans) {   /* the job has plans: a small link (or their request's status) */
    return (
      <div id="plans-request" data-planreq-small="1" style={{ marginBottom: 10 }}>
        {status && <div style={{ marginBottom: 6, padding: 10, borderRadius: 8, background: styles.cream, border: `1px solid ${styles.border}` }}>{status}</div>}
        {pc0(job) && <PlanContactLine t={t} pc={job.planContact} />}
        {!shut && !mineOpen && !form && <button type="button" data-planreq-open="small" onClick={() => setForm(true)} style={{ background: 'none', border: 0, padding: '6px 0', color: styles.accentDk || styles.primary, fontWeight: 700, cursor: 'pointer', fontSize: 14, textDecoration: 'underline' }}>{mine ? t.prAgain : t.prSmall}</button>}
        {formBox}
      </div>);
  }
  const pc = job.planContact;   /* patch SUBPLANS: who to ask about plans / scope — the estimator, else the office line (never an Owner / Admin) */
  const planLine = pc ? <div style={{ marginTop: 8 }}><PlanContactLine t={t} pc={pc} /></div> : null;
  return (
    <div id="plans-request" data-planreq-big="1" data-plans-soon="1" style={{ marginBottom: 12, padding: 12, borderRadius: 8, background: '#FFFBEB', border: `1px solid ${styles.accent}` }}>
      {!mineOpen && <PlansSoonMail job={job} users={users} />}
      {mineOpen && (mine.needs || ['plans']).indexOf('plans') > -1 ? <div data-plans="asked" data-spreq="open" style={{ fontWeight: 600 }}>✓ {t.spReqd}</div> : status}
      {err && !form && <div role="alert" data-planreq-err="1" style={{ color: '#B91C1C', fontSize: 13 }}>{err}</div>}
      {!mineOpen && !form && <>
        <div style={{ fontSize: 13, margin: status ? '8px 0' : '0 0 8px' }}>{t.plansNoneYet}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Btn variant="ghost" size="sm" data-spreq="btn" disabled={busy} onClick={askPlans}>{t.spReqBtn}</Btn>
          <button type="button" data-planreq-open="big" onClick={() => setForm(true)} style={{ background: 'none', border: 0, padding: '6px 0', color: styles.accentDk || styles.primary, fontWeight: 700, cursor: 'pointer', fontSize: 14, textDecoration: 'underline' }}>{mine ? t.prAgain : t.prSmall}</button>
        </div>
      </>}
      {formBox}
      {planLine}
    </div>
  );
}

/* ============================================================
   JOB DETAIL — view, download plans, submit bid
   ============================================================ */
function JobDetail({ t, job, user, bids, setBids, onBack, backLabel, showToast, jobs, setJobs, users, subDocs, estimates, setEstimates, activity, setActivity, invites, setInvites, messages, setMessages, questions, setQuestions, acks, setAcks, mquotes, setMquotes, setView }) {
  const isAdmin = user.role === 'admin';
  const [notesEdit, setNotesEdit] = useState(null);   /* patch NOTESCLEAN */
  const isSupplier = user.role === 'supplier';   /* patch SUPPLIER */
  const myBid = bids.find(b => b.jobId === job.id && b.userId === user.id);
  /* patch AUTOTAKEOFF: "🧊 3D model" — only when GrayCo shared the job's model with this sub (the server decides; a probe sends no model) */
  const [has3d, setHas3d] = useState(false);
  useEffect(() => { let live = true; setHas3d(false); if (isAdmin || isSupplier || user.role !== 'sub' || !user.approved) return undefined;
    api('shared-model3d', { jobId: job.id, probe: true }).then(r => { if (live && r && r.ok && r.shared) setHas3d(true); }).catch(() => {}); return () => { live = false; }; }, [job.id, isAdmin, isSupplier, user.role, user.approved]);
  /* patch BIDSHOW: the same bid posted twice (same lead / exact PO — the server names the twins, staff only) → one list of its bids */
  const jobBids = bids.filter(b => onBidJob(b, job));
  const dueI = dueInfo(job.bidDueDate, t);

  // Bid form starts from existing bid if there is one, otherwise blank.
  // If the sub navigates away mid-typing, their draft is loaded from storage on mount.
  const draftKey = `bid-draft:${job.id}:${user.id}`;
  const [tradeAmts, setTradeAmts] = useState(() => (myBid && Array.isArray(myBid.tradeAmounts) ? myBid.tradeAmounts : []));   /* patch INVONCE: a price per invited trade */
  const [bidForm, setBidForm] = useState(() => {
    if (myBid) return { amount: myBid.amount == null ? '' : String(myBid.amount), scope: myBid.scope || '', notes: myBid.notes || '', inclusions: myBid.inclusions || '', exclusions: myBid.exclusions || '' };
    return { amount: '', scope: '', notes: '', inclusions: '', exclusions: '' };
  });
  const [bidErr, setBidErr] = useState('');   /* patch BIDSITEOK: why a bid did not go — said in the form, nothing typed is lost */
  const [bidErrMail, setBidErrMail] = useState(false);   /* patch BIDBLOCK: a save that failed for any reason but papers → "e-mail your bid instead" */
  const [wcEx, setWcEx] = useState(!!(myBid && myBid.wcExempt));   /* patch BIDBLOCK: "I'm exempt / sole proprietor, no employees" */
  const srvPapers = usePaperState();
  const [bidBusy, setBidBusy] = useState(false);
  /* patch BIDPDF2 (owner 12/10): "📎 Your bid (PDF)" — required; one or more PDFs, stored like every bid file (docs). No PDF → the estimator reviews it first */
  const [bidPdfs, setBidPdfs] = useState(() => (myBid?.docs || []).filter(bpIsPdf));
  const [bidDocs, setBidDocs] = useState(() => (myBid?.docs || []).filter(d => !bpIsPdf(d)));
  const setBidPdfsOnly = (list) => { const ok = (list || []).filter(bpIsPdf); if (ok.length < (list || []).length) showToast(Ls('Only PDF files go in “Your bid (PDF)”.', 'Solo archivos PDF en “Su oferta (PDF)”.'), 'error'); setBidPdfs(ok); if (ok.length) { setBidMiss([]); setBidErr(e => /^(No PDF attached|Sin PDF adjunto)/.test(e || '') ? '' : e); } };   /* patch BIDPDF3: a PDF → nothing is missing any more */
  const [bidMiss, setBidMiss] = useState([]);   /* patch BIDPDF3: no PDF → the empty required boxes, marked in the form */
  const hasBidPdf = bidPdfs.length > 0;
  const [bidLines, setBidLines] = useState(() => { const m = {}; ((myBid && myBid.lines) || []).forEach(l => { m[l.id] = { amount: l.amount == null ? '' : String(l.amount), note: l.note || '' }; }); return m; });   /* patch PLANREQ-E: the bid form's line items */
  const [altRows, setAltRows] = useState(() => altsRows(myBid && myBid.alternates));   /* patch BIDALTS: the alternates of their bid (kept on edit / resubmit) */
  // Load draft on mount (for subs only, no draft needed for admins on their own job)
  useEffect(() => {
    if (myBid || user.role !== 'sub') return;
    (async () => {
      try {
        const saved = await sget(draftKey);
        if (saved && (saved.amount || saved.scope || saved.notes || saved.inclusions || saved.exclusions)) {
          setBidForm({ amount: '', scope: '', notes: '', inclusions: '', exclusions: '', ...saved });
        }
      } catch (e) { /* ignore */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);
  // Save draft on any bid form change (debounced by React batching)
  useEffect(() => {
    if (myBid || user.role !== 'sub') return;
    if (!bidForm.amount && !bidForm.scope && !bidForm.notes && !bidForm.inclusions && !bidForm.exclusions) return;
    sset(draftKey, bidForm).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bidForm]);

  const [fullPlans, setFullPlans] = useState(null);  // plans with binary data, lazy-loaded
  const [takeoffPlan, setTakeoffPlan] = useState(null);  // currently-open takeoff modal
  /* patch MEASURE: the totals of their saved takeoffs on this job (📐 Attach my takeoff to the bid) */
  const [tkSum, setTkSum] = useState(null);
  /* patch PLANMEASURE: GrayCo staff open a sub's own takeoff on this bid — read-only ({ sub, name, plans, plan }) */
  const [tkView, setTkView] = useState(null);
  const openSubTk = (b) => {
    api('takeoffs', { op: 'job', jobId: job.id, sub: b.userId }).then(r => {
      const plans = (r.plans || []).filter(p => p.file && p.file.name);
      if (!plans.length) { showToast(Ls('This sub has no saved takeoff on this job.', 'Este sub no tiene medición guardada en este trabajo.'), 'error'); return; }
      setTkView({ sub: b.userId, name: b.userCompany || b.userName || '', plans, plan: plans.length === 1 ? plans[0].file.name : null });
    }, e => showToast(e.message || 'Error', 'error'));
  };
  const [attachTk, setAttachTk] = useState(null);
  useEffect(() => { if (user.role !== 'sub' || tkSum) return; api('takeoffs', { op: 'job', jobId: job.id }).then(r => setTkSum(r.totals || []), () => setTkSum([])); }, [job.id, tkSum]); // eslint-disable-line

  /* patch PLANDL: files opened on this job get a fresh link from the server each click (storage.js openFile) */
  useEffect(() => { setFileJob(job.id); return () => setFileJob(''); }, [job.id]);
  // Lazy-load the plan binaries when the job is opened (not in the list)
  useEffect(() => {
    (async () => {
      try {
        const p = await loadPlansFor(job.id);
        setFullPlans(p);
      } catch (e) {
        console.warn('plan load failed', e);
        setFullPlans([]);
      }
    })();
  }, [job.id]);

  /* patch SUBFLOW: ⬇ All plans (ZIP) · the 📎 Post addendum box (prefilled by an addendum-named upload) */
  const [zipBusy, setZipBusy] = useState(false);
  const [addPrefill, setAddPrefill] = useState(null);
  const [editAdd, setEditAdd] = useState(null);   /* patch ADDEDIT: the addendum being edited (its number) */
  async function zipAll() {
    let w = null; try { w = window.open('', '_blank'); } catch (e) { w = null; }
    setZipBusy(true);
    try {
      const r = await retryOnce(() => api('plans-zip', { jobId: job.id }));   /* patch DLFIX: one quiet retry */
      if (r && Array.isArray(r.list)) {   /* patch PLANDLHOT: a big plan set — the ZIP is built here, straight from the file store */
        if (w) { try { w.close(); } catch (e) { /* gone */ } }
        const blob = await zipInBrowser(r.list);
        if (!blob) throw new Error(t === T.es ? 'Falta el archivo — pregunte a GrayCo.' : 'File missing — ask GrayCo.');
        saveBlob(blob, r.name || 'GrayCo plans.zip');
      } else if (w) { try { w.location = r.url; } catch (e) { openFile(r.url, r.name); } } else openFile(r.url, r.name);
      logDownload('All plans (ZIP)');
    } catch (e) { if (w) { try { w.close(); } catch (x) {} } if (!downloadFailed({ name: t === T.es ? 'Todos los planos (ZIP)' : 'All plans (ZIP)', jobId: job.id, status: (e && e.status) || 0, reason: (e && e.message) || 'zip', call: 'plans-zip', retry: zipAll })) showToast((e && e.message) || (t === T.es ? 'No se pudo hacer el ZIP' : 'Could not make the ZIP'), 'error'); }   /* patch DLFIX */
    setZipBusy(false);
  }

  async function downloadPlan(plan, dl) {   /* patch PDFOPEN: dl → ⬇ Download (saved as a file), else 📄 Open */
    // Find the hydrated plan (with dataUrl) by filename match
    let dataUrl = plan.dataUrl, fileRef = plan.fileRef;
    if ((!dataUrl || !fileRef) && fullPlans) {
      const hydrated = fullPlans.find(p => p.name === plan.name);
      dataUrl = dataUrl || hydrated?.dataUrl; fileRef = fileRef || hydrated?.fileRef;
    }
    /* patch PLANDL: a stored plan gets a fresh link each click (openFile → file-url); a missing one says so */
    if (!dataUrl && !fileRef) { if (!downloadFailed({ name: plan.name, jobId: job.id, status: 410, reason: 'no file on the plan', call: 'plan' })) showToast(t === T.es ? 'Falta el archivo — pregunte a GrayCo.' : 'File missing — ask GrayCo.', 'error'); return; }   /* patch DLFIX */
    openFile(dataUrl, plan.name, { download: !!dl, fileRef: fileRef || undefined, jobId: job.id });
    logDownload(plan.name);  // track for admin activity view
  }

  /* patch BIDSITEOK (owner 12/3: "some subs say it doesnt work"): the bid is SAVED before "submitted" is said. Before: the toast said
     "Bid submitted successfully" and the form emptied even when the server refused it (papers missing, bidding closed, no signal) —
     the sub thought it went. Now: the reason is said in the form, what they typed stays, and the amount takes "48,250" / "$12,500.00"
     (an iPhone number box gave an empty amount for those). */
  async function submitBid() {
    if (bidBusy) return;
    setBidErr(''); setBidErrMail(false);
    if (user.role === 'sub') {
      /* patch DENYNOTE: no early stop here — the server decides (a valid W-9 / COI / WC for THIS job), keeps what they typed as a draft
         and says why; the words come back below */
    }
    const amount = parseMoney(bidForm.amount);
    /* patch BIDPDF3: with the bid PDF every box is optional; no PDF → Bid Amount, Scope Included and Exclusions (said in the form, no pop-up) */
    if (hasBidPdf) {
      setBidMiss([]);
      if (String(bidForm.amount || '').trim() && !(amount > 0)) { setBidErr(t.bidAmountNeed); return; }
    } else {
      const miss = [];
      if (!(amount > 0)) miss.push('amount');
      if (!String(bidForm.scope || '').trim()) miss.push('scope');
      if (!String(bidForm.exclusions || '').trim()) miss.push('exclusions');
      setBidMiss(miss);
      if (miss.length) {
        const nm = { amount: Ls('Bid Amount', 'Monto de la Oferta'), scope: Ls('Scope Included', 'Alcance Incluido'), exclusions: Ls('Exclusions', 'Exclusiones') };
        const l = miss.map(k => nm[k]);
        setBidErr(Ls('No PDF attached — fill in ', 'Sin PDF adjunto — llene ') + (l.length > 1 ? l.slice(0, -1).join(', ') + Ls(' and ', ' y ') + l[l.length - 1] : l[0]) + Ls(' (or attach your bid PDF).', ' (o adjunte el PDF de su oferta).'));
        return;
      }
    }
    const altO = altsOut(altRows);   /* patch BIDALTS: a half-filled alternate is said in the form (never guessed) */
    if (altO.err) { setBidErr(altO.err); return; }
    const newBid = {
      ...(myBid || {}),
      alternates: altO.list,   /* patch BIDALTS */
      id: myBid ? myBid.id : newId('b'),
      jobId: job.id, userId: user.id,
      userName: user.name, userCompany: user.company,
      userEmail: user.email, userPhone: user.phone,
      amount: amount > 0 ? amount : null,   /* patch BIDPDF3: a PDF bid may leave it blank */
      scope: bidForm.scope, notes: bidForm.notes, inclusions: bidForm.inclusions || '', exclusions: bidForm.exclusions || '',
      docs: [...bidPdfs, ...bidDocs], lines: (job.bidForm || []).map(x => ({ id: x.id, amount: (bidLines[x.id] || {}).amount === '' || (bidLines[x.id] || {}).amount == null ? null : parseMoney((bidLines[x.id] || {}).amount), note: (bidLines[x.id] || {}).note || '' })),
      submittedAt: new Date().toISOString(),
      ...(tradeAmts.length ? { tradeAmounts: tradeAmountsOut(tradeAmts) } : {}),   /* patch INVONCE */
      ...(wcEx ? { wcExempt: true } : {}),
      ...((attachTk ?? !!(myBid && myBid.takeoff)) ? { attachTakeoff: true } : (myBid && myBid.takeoff ? { attachTakeoff: false } : {})),   // patch MEASURE
    };
    ['_rank', '_total', '_amounts', 'accept', 'partial', 'acceptedAmount', 'reviewState'].forEach(k => { delete newBid[k]; });
    const next = myBid ? bids.map(b => b.id === myBid.id ? newBid : b) : [...bids, newBid];
    setBidBusy(true);
    const saved = await sset('bids', next);
    setBidBusy(false);
    if (!saved) { const m = lastSaveError('bids') || t.bidNotSent; setBidErr(m); setBidErrMail(!/can't go through until GrayCo has a valid/.test(m)); try { window.dispatchEvent(new Event('gc-papers-refresh')); } catch (e) { /* ignore */ } return; }   /* patch DENYNOTE: the banner shows the draft waiting */
    setBids(bidPdfs.length ? next : next.map(b => b.id === newBid.id && b.reviewState !== 'included' ? { ...b, reviewState: 'under_review' } : b));   /* patch BIDPDF2: no PDF → "Under review" at once */
    setBidMiss([]);
    setBidForm({ amount: amount > 0 ? String(amount) : '', scope: bidForm.scope || '', notes: bidForm.notes || '', inclusions: bidForm.inclusions || '', exclusions: bidForm.exclusions || '' });
    showToast(t.bidSubmitted);
    // Clean up the draft — bid is now the real thing
    sdel(draftKey).catch(() => {});
  }

  const [visAsk, setVisAsk] = useState(false);   /* patch SUBUX: "make it public?" asked inline */
  async function deleteJob() {
    await deletePlansFor(job.id);  // clean up the plans key too
    setJobs(jobs.filter(j => j.id !== job.id));
    setBids(bids.filter(b => b.jobId !== job.id));
    onBack();
    showToast(Ls('Job deleted', 'Trabajo eliminado'));
  }

  function toggleStatus() {
    setJobs(jobs.map(j => j.id === job.id ? { ...j, status: j.status === 'closed' ? 'open' : 'closed' } : j));
  }

  // Log a "view" event when a sub opens a job (once per session per job)
  useEffect(() => {
    if (user.role !== 'sub') return;
    try {
      const alreadyLoggedThisSession = activity.some(a =>
        a.jobId === job.id && a.userId === user.id && a.kind === 'view' &&
        (Date.now() - new Date(a.at).getTime()) < 15 * 60 * 1000  // within 15 min
      );
      if (!alreadyLoggedThisSession) {
        setActivity(prev => [...prev, {
          id: newId('a'),
          jobId: job.id, userId: user.id, userName: user.name,
          userCompany: user.company, kind: 'view', at: new Date().toISOString(),
        }]);
      }
    } catch (e) { console.warn('view logging failed', e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  /*DOCPILLS*/ function pickDocs(g) {
    const files = g.files || [], extra = (g.addFiles || []).filter(f => f && f.dataUrl);
    if (!files.length && !extra.length) { const el = document.querySelector(`[data-addendum="${g.num}"]`) || document.getElementById('bid-addenda'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (files.length && fullPlans === null) { showToast(t === T.es ? 'Los planos aún están cargando — intente de nuevo en un momento.' : 'Plans are still loading — try again in a moment.', 'error'); return; }
    let i = 0;
    /* patch DLFIX: one file opens inside the tap; several are SAVED one after another (each "open" made a new tab after a timer — iOS Safari and
       Chrome blocked every one after the first as a pop-up, so the sub got nothing) */
    if (files.length + extra.length === 1) { if (files.length) downloadPlan(files[0]); else { openFile(extra[0].dataUrl, extra[0].name); logDownload(extra[0].name); } return; }
    files.forEach(f => setTimeout(() => downloadPlan(f, true), 450 * i++));
    extra.forEach(f => setTimeout(() => { openFile(f.dataUrl, f.name, { download: true }); logDownload(f.name); }, 450 * i++));
  }

  function logDownload(planName) {
    if (user.role !== 'sub') return;
    try {
      setActivity(prev => [...prev, {
        id: newId('a'),
        jobId: job.id, userId: user.id, userName: user.name,
        userCompany: user.company, kind: 'download',
        planName, at: new Date().toISOString(),
      }]);
    } catch (e) { console.warn('download logging failed', e); }
  }

  function markWon() {
    setJobs(jobs.map(j => j.id === job.id ? { ...j, status: 'won', wonAt: new Date().toISOString() } : j));
    showToast(Ls('Marked WON. Plans are now archived permanently.', 'Marcado GANADO. Los planos quedan archivados para siempre.'));
  }
  function markLost() {
    setJobs(jobs.map(j => j.id === job.id ? { ...j, status: 'lost', lostAt: new Date().toISOString() } : j));
    showToast(Ls('Marked LOST.', 'Marcado PERDIDO.'));
  }
  function reopenJob() {
    setJobs(jobs.map(j => j.id === job.id ? { ...j, status: 'open' } : j));
    showToast(Ls('Job reopened.', 'Trabajo reabierto.'));
  }

  /* patch BIDVIS: an admin's "Visible to subs" tick on a plan file, spec / scope file or plan-room link (kept on the job) */
  function setVis(field, item, v) {
    setJobs(jobs.map(j => j.id === job.id ? { ...j, [field]: (j[field] || []).map(x => x === item || (x && item && ((x.id && x.id === item.id) || (!x.id && x.name && x.name === item.name && x.url === item.url))) ? { ...x, subsVisible: !!v } : x) } : j));
    showToast(v ? t.subsVisOn + ' ✓' : t.subsVisOff);
  }

  // ---- EDIT JOB ----
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  function startEdit() {
    setEditForm({
      title: job.title || '',
      address: job.address || '',
      bidDueDate: job.bidDueDate || '',
      pmId: pickOrDefault(job.pmId, users, job, false),
      estimatorId: pickOrDefault(job.estimatorId, users, job, true),   /* patch BIDEST */
      /* patch BIDPO: no PO / CRM id typed here; the site walk + questions deadline (the CRM's site walk when the bid site has none) */
      ...(() => { const w = (job.siteWalk && job.siteWalk.date) ? job.siteWalk : ((job._po && job._po.crmSiteWalk) || {});
        return { swDate: w.date || '', swTime: w.time || '', swMandatory: !!w.mandatory, swLocation: w.location || '', swFromCrm: !(job.siteWalk && job.siteWalk.date) && !!w.date }; })(),
      questionsDue: job.questionsDue || '',
      visibility: job.visibility || 'public',
      projectType: job.projectType || '',   /* patch BIDKINDS: Bid type */
      bidResultsSharing: job.bidResultsSharing || 'private',
      grayCoRole: job.grayCoRole || 'gc',
      tradesSought: job.tradesSought || '',
      suppliersCanQuote: job.suppliersCanQuote !== false, materialList: job.materialList || '',   /* patch SUPPLIER · SUPVIS: on unless un-ticked */
      showSupplierMaterials: job.showSupplierMaterials === true,   /* patch BIDSITE3 */
      tradeScopes: job.tradeScopes || [],
      scope: job.scope || '',
      specifications: job.specifications || '',
      notes: cleanNotes(job.notes),   /* patch NOTESCLEAN: no GC / owner / "From GrayCo" lines to carry over */
    });
    setEditing(true);
  }
  function saveEdit() {
    if (!editForm.title.trim()) { showToast(Ls('Project title is required.', 'El título del proyecto es obligatorio.'), 'error'); return; }
    if (!editForm.bidDueDate) { showToast(Ls('Bid due date is required.', 'La fecha límite es obligatoria.'), 'error'); return; }
    if (!editForm.pmId) { showToast(Ls('Please select a Project Manager.', 'Elija un Gerente de Proyecto.'), 'error'); return; }
    if (!editForm.estimatorId) { showToast(Ls('Please select an Estimator.', 'Elija un Estimador.'), 'error'); return; }
    setJobs(jobs.map(j => j.id === job.id ? {
      ...j,
      title: editForm.title.trim(),
      address: editForm.address.trim(),
      bidDueDate: editForm.bidDueDate,
      pmId: editForm.pmId,
      estimatorId: editForm.estimatorId, _estAuto: false,   /* patch BIDEST: picked here = the job's own estimator */
      siteWalk: editForm.swDate
        ? { ...(job.siteWalk || {}), date: editForm.swDate, time: editForm.swTime || '', mandatory: !!editForm.swMandatory, location: (editForm.swLocation || '').trim() || editForm.address.trim() }
        : ((job.siteWalk && job.siteWalk.date) ? { ...job.siteWalk, date: '', time: '', location: '', mandatory: false } : job.siteWalk),
      questionsDue: editForm.questionsDue || '',
      _detailsSave: true,   /* the server tells subs about a changed site walk / questions deadline (approval first for the e-mail) */
      visibility: editForm.visibility,
      ...(editForm.projectType !== (job.projectType || '') ? { projectType: editForm.projectType } : {}),   /* patch BIDKINDS: Bid type (only when changed) */
      bidResultsSharing: editForm.bidResultsSharing,
      grayCoRole: editForm.grayCoRole,
      tradesSought: editForm.tradesSought,
      ...(String(editForm.tradesSought || '') !== String(job.tradesSought || '') ? { tradesPicked: true } : {}),   /* patch TRADEEDIT: trades typed by a person = picked */
      suppliersCanQuote: !!editForm.suppliersCanQuote, materialList: editForm.materialList || '', showSupplierMaterials: !!editForm.showSupplierMaterials,
      tradeScopes: editForm.tradeScopes,
      scope: editForm.scope,
      specifications: editForm.specifications,
      notes: editForm.notes,
      ...(editForm.notes !== (job.notes || '') ? { notesEditedAt: new Date().toISOString(), notesEditedBy: user.name } : {}),   /* patch NOTESCLEAN: typed notes are kept (the CRM's refresh never rewrites them) */
      updatedAt: new Date().toISOString(),
      updatedBy: user.name,
    } : j));
    setEditing(false);
    showToast(Ls('Job updated.', 'Trabajo actualizado.'));
    refreshPo(setJobs, [job.id]);   /* patch BIDPO: the PO the server matched (a changed address can find the CRM job) */
  }
  function cancelEdit() { setEditing(false); }

  // Email the bid to office@grayco-cs.com using the user's mail client
  function emailBidToOffice() {
    if (!myBid) { showToast(t === T.es ? 'Primero envíe su oferta en el portal y luego por e-mail.' : 'Submit your bid on the portal first, then email.', 'error'); return; }
    const pm = users.find(u => u.id === job.pmId);
    const estimator = users.find(u => u.id === job.estimatorId);
    // Route TO the PM (primary), CC office and estimator so nothing gets missed
    const to = pm?.email || 'office@grayco-cs.com';
    const ccList = ['office@grayco-cs.com'];
    if (estimator?.email && estimator.id !== pm?.id && !ccList.includes(estimator.email)) {
      ccList.push(estimator.email);
    }
    const cc = ccList.join(',');
    const subject = `Bid Submission — ${job.title}${job.address ? ' — ' + job.address : ''} ${bpPriced(myBid) ? ' — $' + Number(myBid.amount).toLocaleString() : ''}`;
    const lines = [
      `Subcontractor Portal — Bid Submission`,
      ``,
      `Project: ${job.title}`,
      job.address ? `Address: ${job.address}` : '',
      job.poNumber ? `PO: ${job.poNumber}` : '',   /* patch BIDPO */
      `Bid Due: ${dueInfo(job.bidDueDate, t).ok ? dueInfo(job.bidDueDate, t).date : (t.noDueDate || 'No due date')}`,
      pm ? `Project Manager: ${pm.name}${pm.phone ? ' • ' + pm.phone : ''}` : '',
      estimator && estimator.id !== pm?.id ? `Estimator: ${estimator.name}${estimator.phone ? ' • ' + estimator.phone : ''}` : '',
      ``,
      `Company:  ${user.company}`,
      `Contact:  ${user.name}`,
      `Email:    ${user.email}`,
      user.phone ? `Phone:    ${user.phone}` : '',
      ``,
      bpPriced(myBid) ? `Bid Amount: $${Number(myBid.amount).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}` : `Bid Amount: see the attached bid PDF`,   /* patch BIDPDF3 */
      ``,
      myBid.scope ? `Scope included:\n${myBid.scope}\n` : '',
      myBid.notes ? `Notes / exclusions:\n${myBid.notes}\n` : '',
      `--`,
      `Submitted via GrayCo Subcontractor Portal on ${new Date(myBid.submittedAt).toLocaleString(dloc())}`,
      `Job Reference ID: ${job.id}`,
    ].filter(Boolean).join('\n');
    const url = `mailto:${to}?cc=${encodeURIComponent(cc)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines)}`;
    window.location.href = url;
    showToast(t.bidEmailPrepared);
  }

  // Invite a sub by email — creates an invite record and returns the URL
  function addInvite(email) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) return null;
    // Don't create duplicates for the same email+job
    const existing = invites.find(i => !i.archivedAt && i.jobId === job.id && (i.email || '').toLowerCase() === clean);
    if (existing) return existing;
    const inv = {
      id: newId('i'),
      jobId: job.id, email: clean, token: makeToken(),
      createdAt: new Date().toISOString(),
      createdBy: user.id, createdByName: user.name,
    };
    setInvites(prev => [...prev, inv]);
    return inv;
  }

  // Helper: get or create the estimate for this job
  function ensureEstimate() {
    let est = estimates.find(e => e.jobId === job.id);
    if (est) return est;
    est = {
      id: newId('e'),
      jobId: job.id,
      number: 'EST-' + new Date().getFullYear() + '-' + String(estimates.length + 1).padStart(3, '0'),
      lineItems: [],
      marginPct: 15,   // flat margin — quick-pick from the standard rates
      notes: '',
      status: 'draft',
      createdBy: user.id,
      createdByName: user.name,
      createdAt: new Date().toISOString(),
    };
    setEstimates([est, ...estimates]);
    return est;
  }

  /* patch BIDMANUAL: Accept → the part picker when the bid has several parts (lines / one PDF per scope), else all of it; the server
     decides and e-mails; the estimate line follows the ACCEPTED amount (a price typed over it in the estimate stays) */
  const [bmPick, setBmPick] = useState(null);
  const [bmDecl, setBmDecl] = useState(null);
  const [bmAdd, setBmAdd] = useState(false);
  const [bmNoteM, setBmNoteM] = useState({});
  const [bmCan, setBmCan] = useState(true);
  const [paperHold, setPaperHold] = useState({});   /* patch PLANDLHOT: bidId → what still stops approval */
  useEffect(() => { if (!isAdmin) return; let on = true; api('bid-paperhold', { jobId: job.id }).then(r => { if (on) setPaperHold((r && r.holds) || {}); }).catch(() => {}); return () => { on = false; }; }, [job.id, bids.length]);
  useEffect(() => { if (!isAdmin) return; let on = true; api('bid-perm', { jobId: job.id }).then(r => { if (on) setBmCan(!!r.can); }).catch(() => {}); return () => { on = false; }; }, [job.id]);
  function bmPut(rec) { setBids(list => list.some(b => b.id === rec.id) ? list.map(b => b.id === rec.id ? rec : b) : [...list, rec]); }
  function bmSyncEst(bid) {
    const est0 = estimates.find(e => e.jobId === job.id);
    if (!bid.accepted) { if (est0) setEstimates(prev => prev.map(e => e.id === est0.id ? { ...e, lineItems: e.lineItems.filter(li => li.bidId !== bid.id) } : e)); return; }
    const est = ensureEstimate(), amt = bid.partial ? Number(bid.acceptedAmount) || 0 : Number(bid.amount) || 0;
    const acc = bid.partial && bid.accept ? (bid.accept.parts || []).filter(p => p.state === 'accepted').map(p => p.label).join(', ') : '';
    const desc = (acc ? 'Accepted part: ' + acc + ' — ' : '') + (bid.scope || `Awarded to ${bid.userCompany}`);
    setEstimates(prev => {
      const has = prev.find(e => e.id === est.id), base = has || est, li = base.lineItems.find(x => x.bidId === bid.id);
      const typed = li && li.bidAmount != null && Number(li.unitPrice) !== Number(li.bidAmount);   /* a price a person typed over the bid stays */
      const lineItems = li ? base.lineItems.map(x => x.bidId === bid.id ? (typed ? { ...x, bidAmount: amt } : { ...x, unitPrice: amt, bidAmount: amt, description: desc }) : x)
        : [...base.lineItems, { id: newId('li'), bidId: bid.id, category: (bid.userCompany || 'Subcontractor'), description: desc, qty: 1, unit: 'LS', unitPrice: amt, bidAmount: amt, notes: bid.notes || '', source: 'bid' }];
      const updated = { ...base, lineItems };
      return has ? prev.map(e => e.id === est.id ? updated : e) : [updated, ...prev];
    });
  }
  function bmDone(b, r) { if (r && r.record) { bmPut(r.record); bmSyncEst(r.record); } setBmPick(null); setBmDecl(null); setBmNoteM(n => ({ ...n, [b.id]: bmNote(r) })); showToast((r && r.summary && r.summary.label) || 'Saved'); }
  async function bmAct(b, body) { try { bmDone(b, await api('bid-parts', { kind: 'bids', id: b.id, ...body })); } catch (e) { setBmNoteM(n => ({ ...n, [b.id]: e.message || Ls('Not saved', 'No se guardó') })); showToast(e.message || Ls('Not saved', 'No se guardó'), 'error'); } }
  function acceptBid(bid) { setBmDecl(null); if (bmMulti(bid)) setBmPick(bmPick === bid.id ? null : bid.id); else bmAct(bid, { accept: '*' }); }
  function unacceptBid(bid) { bmAct(bid, { reopen: '*' }); }
  function rejectBid(bid) { setBmPick(null); setBmDecl(bmDecl === bid.id ? null : bid.id); }
  function unrejectBid(bid) { bmAct(bid, { reopen: '*' }); }

  function acceptBidOld(bid) {
    try {
      // Mark the bid accepted, clear any rejection
      setBids(bids.map(b => b.id === bid.id ? {
        ...b, accepted: true, rejected: false,
        acceptedAt: new Date().toISOString(),
        acceptedBy: user.name, acceptedById: user.id,
      } : b));
      // Add a line item to the job's estimate
      const est = ensureEstimate();
      const newItem = {
        id: newId('li'),
        bidId: bid.id,
        category: (bid.userCompany || 'Subcontractor'),
        description: bid.scope || `Awarded to ${bid.userCompany}`,
        qty: 1, unit: 'LS', unitPrice: bid.amount,
        notes: bid.notes || '',
        source: 'bid',
      };
      const updated = { ...est, lineItems: [...est.lineItems, newItem] };
      setEstimates(prev => {
        const exists = prev.find(e => e.id === est.id);
        return exists ? prev.map(e => e.id === est.id ? updated : e) : [updated, ...prev];
      });
      showToast(t.bidAccepted);
    } catch (err) {
      console.error('acceptBid failed', err);
      showToast(Ls('Could not accept bid: ', 'No se pudo aceptar la oferta: ') + (err?.message || Ls('unknown error', 'error desconocido')), 'error');
    }
  }

  function unacceptBidOld(bid) {
    setBids(bids.map(b => b.id === bid.id ? {
      ...b, accepted: false, acceptedAt: null, acceptedBy: null, acceptedById: null,
    } : b));
    // Remove any line items from the estimate that originated from this bid
    setEstimates(prev => prev.map(e => e.jobId === job.id
      ? { ...e, lineItems: e.lineItems.filter(li => li.bidId !== bid.id) }
      : e
    ));
    showToast(Ls('Bid un-accepted.', 'Oferta ya no aceptada.'));
  }

  function rejectBidOld(bid) {
    setBids(bids.map(b => b.id === bid.id ? {
      ...b, rejected: true, accepted: false,
      rejectedAt: new Date().toISOString(),
      rejectedBy: user.name, rejectedById: user.id,
    } : b));
  }

  function unrejectBidOld(bid) {
    setBids(bids.map(b => b.id === bid.id ? {
      ...b, rejected: false, rejectedAt: null, rejectedBy: null, rejectedById: null,
    } : b));
  }

  return (
    <div className="fade-in">
      <Btn variant="ghost" size="sm" icon={ChevronLeft} onClick={onBack} style={{ marginBottom: 20 }}>
        {backLabel ? backLabel.slice(2) : t.back}
      </Btn>
      <div data-bn-job={job.id} />   {/* patch BIDNOTICE: 📣 notices / Notice to bidders mount (bidnotice-ui.js) */}
      {user.role === 'sub' && <BnSubBanner job={job} lang={t === T.es ? 'es' : 'en'} showToast={showToast} />}   {/* patch BIDNOTE: GrayCo's notes on their bid + Reply + Update my bid */}

      {/* EDIT JOB PANEL — shown as an overlay card when editing */}
      {editing && (
        <Card style={{
          marginBottom: 20,
          border: `2px solid ${styles.accent}`,
          background: '#FFFBEB',
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            marginBottom: 18, paddingBottom: 14, borderBottom: `1px solid ${styles.border}`,
          }}>
            <h2 style={{
              fontFamily: styles.fontBody, fontSize: 20, fontWeight: 700,
              letterSpacing: '-0.02em', color: styles.navy, margin: 0,
              display: 'flex', alignItems: 'center', gap: 10,
            }}>
              <Edit3 size={20} /> {Ls('Edit Job Details', 'Editar detalles del trabajo')}
            </h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <Btn size="sm" variant="ghost" onClick={cancelEdit}>{t.cancel}</Btn>
              <Btn size="sm" icon={Check} onClick={saveEdit}>{Ls('Save Changes', 'Guardar cambios')}</Btn>
            </div>
          </div>

          <Field label={t.projectTitle} required>
            <input style={inputStyle} value={editForm.title}
              onChange={e => setEditForm({ ...editForm, title: e.target.value })} />
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
            <Field label={t.address}>
              <input style={inputStyle} value={editForm.address}
                onChange={e => setEditForm({ ...editForm, address: e.target.value })} />
            </Field>
            <Field label={t.bidDueDate} required>
              <input style={inputStyle} type="date" value={editForm.bidDueDate}
                onChange={e => setEditForm({ ...editForm, bidDueDate: e.target.value })} />
            </Field>
          </div>
          <Field label={t.poNumber}>
            <PoBox t={t} job={job} isAdmin={isAdmin} setJobs={setJobs} showToast={showToast} />
          </Field>
          <div data-sitewalk-edit="1" style={{ border: `1px solid ${styles.border}`, borderRadius: 8, padding: '10px 12px', marginBottom: 14, background: '#fff' }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{t.swTitle}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, alignItems: 'end' }}>
              <label style={{ fontSize: 12, color: styles.text2 }}>{t.swDate}
                <input style={inputStyle} type="date" data-sw="date" value={editForm.swDate}
                  onChange={e => setEditForm({ ...editForm, swDate: e.target.value, swFromCrm: false })} /></label>
              <label style={{ fontSize: 12, color: styles.text2 }}>{t.swTime}
                <input style={inputStyle} type="time" data-sw="time" value={editForm.swTime}
                  onChange={e => setEditForm({ ...editForm, swTime: e.target.value, swFromCrm: false })} /></label>
              <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center', paddingBottom: 10 }}>
                <input type="checkbox" data-sw="mandatory" checked={!!editForm.swMandatory}
                  onChange={e => setEditForm({ ...editForm, swMandatory: e.target.checked, swFromCrm: false })} /> {t.swMandatory}</label>
            </div>
            <label style={{ fontSize: 12, color: styles.text2, display: 'block', marginTop: 8 }}>{t.swLocation}
              <input style={inputStyle} data-sw="location" value={editForm.swLocation} placeholder={editForm.address || ''}
                onChange={e => setEditForm({ ...editForm, swLocation: e.target.value, swFromCrm: false })} /></label>
            <label style={{ fontSize: 12, color: styles.text2, display: 'block', marginTop: 8 }}>{t.questionsDue}
              <input style={{ ...inputStyle, maxWidth: 200 }} type="date" data-sw="questionsDue" value={editForm.questionsDue}
                onChange={e => setEditForm({ ...editForm, questionsDue: e.target.value })} /></label>
            {editForm.swFromCrm && <div data-sw-from-crm="1" style={{ fontSize: 11, color: styles.accentDk, marginTop: 6 }}>{t.swFromCrm}</div>}
            <div style={{ fontSize: 11, color: styles.text3, marginTop: 6, lineHeight: 1.4 }}>{t.swNotice}</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <Field label={t.projectManager} required>
              <select style={inputStyle} value={editForm.pmId} data-edit-pm="1"
                onChange={e => setEditForm({ ...editForm, pmId: e.target.value })}>
                {!editForm.pmId && <option value="">{t.selectPerson}</option>}
                {staffPick(users, 'pm').map(u => (
                  <option key={u.id} value={u.id}>{u.name}{u.title ? ` — ${u.title}` : ''}</option>
                ))}
              </select>
            </Field>
            <Field label={t.estimator} required>
              <select style={inputStyle} value={editForm.estimatorId} data-edit-est="1"
                onChange={e => setEditForm({ ...editForm, estimatorId: e.target.value })}>
                {!editForm.estimatorId && <option value="">{t.selectPerson}</option>}
                {staffPick(users, 'est').map(u => (
                  <option key={u.id} value={u.id}>{u.name}{u.title ? ` — ${u.title}` : ''}</option>
                ))}
              </select>
            </Field>
          </div>
          {/* patch SUPPLIER: open the job for MATERIAL quotes from approved suppliers */}
          <div data-supplier-edit="1" style={{ border: `1px solid ${styles.border}`, borderRadius: 8, padding: '10px 12px', marginBottom: 14, background: '#fff' }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
              <input type="checkbox" data-sq="on" checked={!!editForm.suppliersCanQuote} onChange={e => setEditForm({ ...editForm, suppliersCanQuote: e.target.checked })} /> 🧱 {t.suppliersCanQuote}
            </label>
            <div style={{ fontSize: 11, color: styles.text3 || styles.text2, margin: '4px 0 8px', lineHeight: 1.4 }}>{t.suppliersHint}</div>
            {editForm.suppliersCanQuote && <label style={{ fontSize: 12, color: styles.text2, display: 'block' }}>{t.materialList}
              <textarea style={{ ...inputStyle, minHeight: 90, fontFamily: styles.fontBody }} data-sq="list" value={editForm.materialList}
                placeholder="e.g. 4 RTUs 10-ton, curbs, duct per M-101…" onChange={e => setEditForm({ ...editForm, materialList: e.target.value })} /></label>}
            {/* patch BIDSITE3 E: subs see the suppliers' materials (no prices) while bidding — always once WON */}
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, fontSize: 13, cursor: 'pointer', marginTop: 8 }}>
              <input type="checkbox" data-ssm="on" checked={!!editForm.showSupplierMaterials} onChange={e => setEditForm({ ...editForm, showSupplierMaterials: e.target.checked })} /> 👀 {t.showSupMat}
            </label>
            <div style={{ fontSize: 11, color: styles.text3 || styles.text2, margin: '4px 0 0', lineHeight: 1.4 }}>{t.showSupMatHint}</div>
          </div>
          <Field label={Ls('Bid type', 'Tipo de oferta')}>   {/* patch BIDKINDS: switching to residential picks 🔒 private below (staff can pick 🌐 Public) */}
            <BidTypePick value={editForm.projectType || ''} onChange={k => setEditForm({ ...editForm, projectType: k, ...(k === 'residential' && !isResidentialJob(job) ? { visibility: 'private' } : {}) })} />
          </Field>
          <Field label={t.visibility} required>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setEditForm({ ...editForm, visibility: 'public' })}
                style={{
                  flex: 1, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${editForm.visibility === 'public' ? styles.accent : styles.border}`,
                  background: editForm.visibility === 'public' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🌐 {t.public}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 2 }}>{t.publicHint}</div>
              </button>
              <button type="button" onClick={() => setEditForm({ ...editForm, visibility: 'private' })}
                style={{
                  flex: 1, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${editForm.visibility === 'private' ? styles.accent : styles.border}`,
                  background: editForm.visibility === 'private' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🔒 {t.private}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 2 }}>{t.privateHint}</div>
              </button>
            </div>
          </Field>
          <Field label={t.grayCoRole}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setEditForm({ ...editForm, grayCoRole: 'gc' })}
                style={{
                  flex: 1, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${editForm.grayCoRole === 'gc' ? styles.accent : styles.border}`,
                  background: editForm.grayCoRole === 'gc' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🏗️ {t.roleGC}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 2 }}>{t.roleGCHint}</div>
              </button>
              <button type="button" onClick={() => setEditForm({ ...editForm, grayCoRole: 'sub' })}
                style={{
                  flex: 1, padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${editForm.grayCoRole === 'sub' ? styles.accent : styles.border}`,
                  background: editForm.grayCoRole === 'sub' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🔨 {t.roleSub}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 2 }}>{t.roleSubHint}</div>
              </button>
            </div>
          </Field>
          <Field label={t.tradesSought}>
            <input style={inputStyle} value={editForm.tradesSought}
              placeholder="e.g. Drywall, framing, insulation"
              onChange={e => setEditForm({ ...editForm, tradesSought: e.target.value })} />
            <div style={{ fontSize: 11, color: styles.text3, marginTop: 4, lineHeight: 1.4 }}>{t.tradesSoughtHint}</div>
          </Field>
          <Field label={t.resultsSharing}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {[
                { id: 'private', label: `🔒 ${t.resultsPrivate}`, hint: t.resultsPrivateHint },
                { id: 'ranks', label: `📊 ${t.resultsRanks}`, hint: t.resultsRanksHint },
                { id: 'full', label: `📋 ${t.resultsFull}`, hint: t.resultsFullHint },
              ].map(opt => (
                <button key={opt.id} type="button"
                  onClick={() => setEditForm({ ...editForm, bidResultsSharing: opt.id })}
                  style={{
                    padding: '10px 12px', cursor: 'pointer', textAlign: 'left',
                    border: `2px solid ${editForm.bidResultsSharing === opt.id ? styles.accent : styles.border}`,
                    background: editForm.bidResultsSharing === opt.id ? '#FFFBEB' : '#fff',
                    borderRadius: 8, fontFamily: styles.fontBody,
                  }}>
                  <div style={{ fontWeight: 700, fontSize: 12 }}>{opt.label}</div>
                  <div style={{ fontSize: 10.5, color: styles.text2, marginTop: 3, lineHeight: 1.4 }}>{opt.hint}</div>
                </button>
              ))}
            </div>
          </Field>
          <Field label={t.scope}>
            <textarea style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} value={editForm.scope}
              onChange={e => setEditForm({ ...editForm, scope: e.target.value })} />
          </Field>
          <Field label={t.specifications}>
            <textarea style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} value={editForm.specifications}
              onChange={e => setEditForm({ ...editForm, specifications: e.target.value })} />
          </Field>
          <TradeScopesEditor t={t}
            tradeScopes={editForm.tradeScopes}
            setTradeScopes={ts => setEditForm({ ...editForm, tradeScopes: ts })} showToast={showToast} />
          <Field label={t.notes}>
            <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }} value={editForm.notes}
              onChange={e => setEditForm({ ...editForm, notes: e.target.value })} />
          </Field>

          <div style={{
            marginTop: 8, padding: 12, background: styles.surface, borderRadius: 8,
            fontSize: 12, color: styles.text2, lineHeight: 1.5,
          }}>
            <strong>{Ls('Note:', 'Nota:')}</strong> {Ls('Plans, scope/spec documents, bids, and activity history are managed separately — they aren\'t overwritten by this edit. Close this panel to see them.', 'Los planos, documentos de alcance / especificaciones, ofertas e historial se manejan aparte — esta edición no los cambia. Cierre este panel para verlos.')}
          </div>
        </Card>
      )}

      <div className="gc-jobgrid" style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 24, alignItems: 'start' }}>   {/* patch PLANREQ: one column on a phone (was 668 px wide at 390) */}
        {/* MAIN PANEL */}
        <div>
          <div style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
            <Badge color={job.status === 'closed' ? styles.text2 : styles.green}>
              {job.status === 'closed' ? t.closed : t.open}
            </Badge>
          </div>
          <h1 style={{
            fontFamily: styles.fontDisplay, fontSize: 36, fontWeight: 700,
            margin: '0 0 16px', textTransform: 'uppercase', letterSpacing: '0.02em', lineHeight: 1.1,
          }}>{job.title}</h1>
          {!isAdmin && !myBid && job.status !== 'closed' && !job.biddingClosed && !job.pastDue && <BidIntent t={t} job={job} showToast={showToast} />}

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 24, color: styles.text2, fontSize: 14 }}>
            {job.address && <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><MapPin size={16} /> {job.address}</div>}
            {job.poNumber && <div data-po-header="1" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Hash size={16} /> {t.poShort} {job.poNumber}{isAdmin && job.poSource === 'crm' && <span style={{ fontSize: 11, color: styles.text3 }}>· {t.poFromCrm}</span>}</div>}   {/* patch BIDPO */}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Calendar size={16} /> {dueI.ok ? `${t.dueOn} ${dueI.date}` : dueI.text}</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <Users size={16} /> {jobBids.length} {jobBids.length === 1 ? t.bid : t.bids}
            </div>
          </div>

          <DocPills t={t} job={job} onPick={pickDocs} />

          {/* OUR ROLE — big prominent banner showing GC vs Sub + trades sought */}
          {(job.grayCoRole || job.tradesSought) && (
            <Card style={{
              marginBottom: 12,
              background: '#FFFBEB',
              border: `2px solid ${styles.accent}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 10, background: styles.accent,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 22, flexShrink: 0,
                }}>
                  {job.grayCoRole === 'sub' ? '🔨' : '🏗️'}
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{
                    fontSize: 11, fontWeight: 700, color: styles.accentDk,
                    letterSpacing: '0.05em', textTransform: 'uppercase',
                  }}>{t.ourRoleOnJob}</div>
                  <div style={{
                    fontFamily: styles.fontBody, fontSize: 18, fontWeight: 700,
                    color: styles.navy, letterSpacing: '-0.02em', marginTop: 2,
                  }}>
                    {t.grayCoIsThe} {job.grayCoRole === 'sub' ? t.roleSub : t.roleGC}
                  </div>
                  {job.tradesSought && (
                    <div data-we-bid="1" style={{ fontSize: 13, color: styles.text, marginTop: 8, lineHeight: 1.5 }}>
                      <strong style={{ color: styles.text2 }}>{t.weAreBidding}</strong>
                      <JobTrades t={t} job={job} user={user} />
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* PROJECT CONTACTS — PM + Estimator, prominent so subs can reach out */}
          {(() => {
            const lc = liveContacts(job, users);   /* patch CONTACTPHONE */
            const pm = withPhone(users.find(u => u.id === job.pmId), lc.pmPhone);
            /* patch BIDCONTACT: while bidding the server leaves the PM out — the estimator is the contact, else GrayCo's office */
            const estimator = withPhone(users.find(u => u.id === job.estimatorId), lc.estPhone) || (job.contactOffice && !pm ? { id: 'office', name: 'GrayCo Construction Services', title: t === T.es ? 'Oficina' : 'Office', phone: '901-585-0944', email: 'office@grayco-cs.com' } : null);
            const samePerson = pm && estimator && pm.id === estimator.id;
            if (!pm && !estimator) return null;

            function ContactBlock({ person, role, isFirst }) {
              if (!person) return null;
              return (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap',
                  paddingTop: isFirst ? 0 : 14,
                  paddingBottom: isFirst ? 14 : 0,
                  borderBottom: isFirst ? `1px solid ${styles.border}` : 'none',
                }}>
                  {/* BIDLOGO (owner 11/19): GrayCo's logo, clean — no colored box behind it */}
                  <img src={logoUrl} alt="GrayCo" style={{ width: 72, height: 'auto', flexShrink: 0, display: 'block' }} />
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <div style={{
                      fontSize: 11, color: styles.text2, letterSpacing: '0.1em',
                      textTransform: 'uppercase', fontWeight: 600, marginBottom: 3,
                    }}>{role}</div>
                    <div style={{ fontFamily: styles.fontDisplay, fontSize: 20, fontWeight: 700, lineHeight: 1.1, color: styles.navy }}>
                      {person.name}
                    </div>
                    {person.title && <div style={{ fontSize: 12, color: styles.text2, marginTop: 2 }}>{person.title}</div>}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {person.phone && (
                      <a href={`tel:${person.phone.replace(/\D/g, '')}`} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '10px 14px', background: styles.accent, color: styles.navy,
                        borderRadius: 6, textDecoration: 'none', fontWeight: 700, fontSize: 14,
                        fontFamily: styles.fontBody,
                      }}>
                        <Phone size={14} /> {person.phone}
                      </a>
                    )}
                    {person.msgOnly && !person.phone && !isAdmin && !isSupplier && (   /* patch CONTACTPHONE2: an admin's phone never goes to a sub — the job's message thread instead */
                      <button type="button" data-msg-us="1" onClick={() => { const el = document.getElementById('job-messages'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => { const d = document.querySelector('[data-msg="draft"]'); if (d) d.focus({ preventScroll: true }); }, 400); }} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '10px 14px', background: styles.accent, color: styles.navy, border: 'none', cursor: 'pointer',
                        borderRadius: 6, fontWeight: 700, fontSize: 14, fontFamily: styles.fontBody,
                      }}>
                        💬 {t.msgUsPortal}
                      </button>
                    )}
                    {person.email && (
                      <a href={`mailto:${person.email}`} style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '10px 14px', background: 'transparent', color: styles.navy,
                        borderRadius: 6, textDecoration: 'none', fontWeight: 600, fontSize: 13,
                        border: `1.5px solid ${styles.border}`,
                      }}>
                        <Mail size={14} /> <span data-contact-email="1">{person.email}</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <Card style={{
                marginBottom: 16, background: '#fff', color: styles.text,
              }}>
                {samePerson ? (
                  <ContactBlock person={withPhone(pm, estimator.phone)} role={`${t.projectManager} & ${t.estimator}`} isFirst={false} />
                ) : (
                  <>
                    <ContactBlock person={pm} role={t.projectManager} isFirst={true} />
                    <ContactBlock person={estimator} role={estimator && estimator.id === 'office' ? estimator.title : t.estimator} isFirst={false} />
                  </>
                )}
              </Card>
            );
          })()}

          {(job.scope || (job.scopeDocs && job.scopeDocs.length > 0)) && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle}><ClipboardList size={18} /> {t.scope}</h3>
              {job.scopeDocs && job.scopeDocs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: job.scope ? 14 : 0 }}>
                  {job.scopeDocs.map(doc => {
                    const sizeMB = doc.size / (1024 * 1024);
                    const sizeLabel = sizeMB >= 1 ? `${sizeMB.toFixed(1)} MB` : `${(doc.size / 1024).toFixed(0)} KB`;
                    return (
                      <div key={doc.id} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '10px 12px', border: `1px solid ${styles.border}`,
                        borderRadius: 6, background: styles.cream,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                          <FileText size={18} color={styles.accent} style={{ flexShrink: 0 }} />
                          <div style={{ overflow: 'hidden' }}>
                            <div style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{doc.name}</div>
                            <div style={{ fontSize: 11, color: styles.text2 }}>{sizeLabel}</div>
                          </div>
                        </div>
                        {isAdmin && <VisToggle t={t} item={doc} kind="scope" onChange={v => setVis('scopeDocs', doc, v)} />}
                        <PdfBtns t={t} f={doc} url={doc.dataUrl} onUse={() => logDownload(doc.name)}>{/* patch PDFOPEN */}
                        <Btn size="sm" icon={Download} onClick={() => {
                          openFile(doc.dataUrl, doc.name);
                          logDownload(doc.name);
                        }}>{t.downloadBtn}</Btn></PdfBtns>
                      </div>
                    );
                  })}
                </div>
              )}
              {job.scope && (
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, color: styles.text }}><Tx text={job.scope} jobId={job.id} /></div>
              )}
            </Card>
          )}

          {(job.specifications || (job.specDocs && job.specDocs.length > 0)) && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle}><FileText size={18} /> {t.specifications}</h3>
              {job.specDocs && job.specDocs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: job.specifications ? 14 : 0 }}>
                  {job.specDocs.map(doc => {
                    const sizeMB = doc.size / (1024 * 1024);
                    const sizeLabel = sizeMB >= 1 ? `${sizeMB.toFixed(1)} MB` : `${(doc.size / 1024).toFixed(0)} KB`;
                    return (
                      <div key={doc.id} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '10px 12px', border: `1px solid ${styles.border}`,
                        borderRadius: 6, background: styles.cream,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                          <FileText size={18} color={styles.accent} style={{ flexShrink: 0 }} />
                          <div style={{ overflow: 'hidden' }}>
                            <div style={{ fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{doc.name}</div>
                            <div style={{ fontSize: 11, color: styles.text2 }}>{sizeLabel}</div>
                          </div>
                        </div>
                        {isAdmin && <VisToggle t={t} item={doc} kind="spec" onChange={v => setVis('specDocs', doc, v)} />}
                        <PdfBtns t={t} f={doc} url={doc.dataUrl} onUse={() => logDownload(doc.name)}>{/* patch PDFOPEN */}
                        <Btn size="sm" icon={Download} onClick={() => {
                          openFile(doc.dataUrl, doc.name);
                          logDownload(doc.name);
                        }}>{t.downloadBtn}</Btn></PdfBtns>
                      </div>
                    );
                  })}
                </div>
              )}
              {job.specifications && (
                <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, color: styles.text }}><Tx text={job.specifications} jobId={job.id} /></div>
              )}
            </Card>
          )}

          {/* patch PLANREQ-E: what GrayCo filled in on 📂 Manage → 📝 Details (never internal notes / the RSVP list — the server leaves them out) */}
          <BidDetails t={t} job={job} users={users} />

          {/* patch TRADEEDIT: staff who can edit the job add / rename / remove / reorder trades and write each scope right here */}
          {isAdmin && <TradeScopesStaff t={t} job={job} bids={jobBids} user={user} setJobs={setJobs} showToast={showToast} />}
          {isAdmin && <PlanScopeStaff job={job} user={user} setJobs={setJobs} showToast={showToast} />}   {/* patch PLANSCOPE */}
          {!isAdmin && offersLoose(job).length > 0 && <Card style={{ marginBottom: 16 }}>{offersLoose(job).map(o => <div key={o.id}><b>🔨 {tradeName(o.trade, job.id)}</b><PsOfferCard job={job} o={o} scopeText="" setJobs={setJobs} showToast={showToast} /></div>)}</Card>}   {/* patch PSOFFER: an offer for a trade with no scope card */}
          {/* Trade-specific scopes (optional) — one card per trade */}
          {!isAdmin && job.tradeScopes && job.tradeScopes.length > 0 && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle}><Briefcase size={18} /> {t.tradeScopes}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {job.tradeScopes.map((ts, idx) => (
                  <div key={ts.id || idx} style={{
                    border: `1px solid ${styles.border}`, borderRadius: 10, padding: 14,
                    background: styles.surface,
                  }}>
                    <div style={{
                      display: 'inline-block', padding: '4px 10px',
                      background: styles.accent, color: styles.navy,
                      fontSize: 12, fontWeight: 700, borderRadius: styles.radiusFull,
                      letterSpacing: '-0.01em', marginBottom: 8,
                    }}>
                      🔨 {ts.trade ? tradeName(ts.trade, job.id) : `${t.tradeName} ${idx + 1}`}
                    </div>
                    {ts.closed && <span data-ts-closed={ts.trade || ''} style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, color: styles.text2 }}>🔒 {Ls('Closed for new bids', 'Cerrado a ofertas nuevas')}</span>}   {/* patch TRADEEDIT */}
                    {ts.scope && psSections(ts.scope) && <PsSubScope text={ts.scope} T={({ text }) => <Tx text={text} jobId={job.id} />} />}   {/* patch PLANSCOPE: a scope drafted from the plans, in sections */}
                    {ts.scope && !psSections(ts.scope) && (
                      <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: 14, color: styles.text }}>
                        <Tx text={ts.scope} jobId={job.id} />
                      </div>
                    )}
                    {offersFor(job, ts.trade).map(o => <PsOfferCard key={o.id} job={job} o={o} scopeText={ts.scope} setJobs={setJobs} showToast={showToast} />)}   {/* patch PSOFFER */}
                    {/* patch PLANREQ-C: the trade's scope files (sorted here by trade when uploaded) */}
                    {(ts.files || []).length > 0 && <div data-tradefiles={ts.trade || ''} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: ts.scope ? 10 : 0 }}>
                      {(ts.files || []).map((f, i) => (
                        <div key={f.fileRef || i} data-scopefile={f.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 12px', background: styles.cream, borderRadius: 6, border: `1px solid ${styles.border}`, fontSize: 13 }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><FileText size={16} color={styles.accent} style={{ flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span></span>
                          {f.dataUrl && <PdfBtns t={t} f={f} url={f.dataUrl}>{/* patch PDFOPEN */}<Btn size="sm" icon={Download} onClick={() => openFile(f.dataUrl, f.name)}>{t.downloadPlans}</Btn></PdfBtns>}
                        </div>))}
                    </div>}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* patch SYS2: numbered addenda — a sub acknowledges each one; GrayCo sees who did */}
          {(isAdmin || (job.addenda && job.addenda.filter(a => a.publishedAt).length > 0)) && (
            <Card style={{ marginBottom: 16 }} >
              <h3 style={sectionTitleStyle} id="bid-addenda"><ClipboardList size={18} /> {t.addenda}</h3>
              {isAdmin && <AddendumPost t={t} job={job} showToast={showToast} prefill={addPrefill} onClose={() => setAddPrefill(null)} setJobs={setJobs}
                onPlain={async f => { try { const r = await api('plans-import', { jobId: job.id, fileRef: f.fileRef, name: f.name, size: f.size, asPlan: true }); if ((r.added || []).length) setJobs(js => js.map(j => j.id === job.id ? { ...j, plans: [...(j.plans || []), ...r.added] } : j)); showToast(t.plansUploaded.replace('{n}', (r.added || []).length)); } catch (e) { showToast(e.message, 'error'); } }} />}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(job.addenda || []).filter(a => a.publishedAt).slice().sort((a, b) => b.num - a.num).map(a => {
                  const mineAck0 = (acks || []).find(k => k.jobId === job.id && Number(k.num) === Number(a.num) && k.userId === user.id);
                  const staleAck = k => !!(k && a.updatedAt && String(k.at || '') < String(a.updatedAt));   /* patch ADDEDIT: acknowledged before the edit */
                  const mineAck = staleAck(mineAck0) ? null : mineAck0;
                  const allAcks = (acks || []).filter(k => k.jobId === job.id && Number(k.num) === Number(a.num));
                  return (
                    <div key={a.num} data-addendum={a.num} style={{ border: `1px solid ${styles.border}`, borderRadius: 10, padding: 14, background: styles.surface }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{t.addendumN}{a.num}{a.title ? <> — <Tx text={a.title} jobId={job.id} noToggle /></> : ''}</div>
                        <div style={{ fontSize: 12, color: styles.text2, display: 'flex', gap: 8, alignItems: 'center' }}>{a.date ? new Date(a.date + 'T12:00:00').toLocaleDateString(dloc()) : ''}
                          {isAdmin && editAdd !== a.num && <Btn size="sm" variant="ghost" data-addedit-open={a.num} onClick={() => setEditAdd(a.num)}>{t.addEdit}</Btn>}</div>
                      </div>
                      {a.updatedAt && <div data-addupd={a.num} style={{ marginTop: 4, fontSize: 12, fontWeight: 700, color: styles.accent }}>✎ {t.addUpdated} {new Date(a.updatedAt).toLocaleDateString(dloc())}</div>}
                      {a.dueTo && <div style={{ marginTop: 6, fontSize: 13, fontWeight: 700, color: styles.red }}>⏰ {t.dueChangedTo} {a.dueTo}{a.dueFrom ? ` (${t.wasDue} ${a.dueFrom})` : ''}</div>}
                      {a.dueTo && job.bidDueDate && a.dueTo !== job.bidDueDate + (job.bidDueTime ? ' ' + job.bidDueTime : '') && <div data-nowdue={a.num} style={{ marginTop: 2, fontSize: 13, fontWeight: 700, color: styles.green }}>📅 {t.nowDue} {fmtDate(job.bidDueDate)}{job.bidDueTime ? ' ' + job.bidDueTime : ''}</div>}
                      {a.text && <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: 14, marginTop: 8 }}><Tx text={a.text} jobId={job.id} /></div>}
                      {(a.files || []).length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 8 }}>
                          {a.files.map((f, i) => (
                            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <a href={f.dataUrl} target="_blank" rel="noopener" data-add-open={i} onClick={e => { e.preventDefault(); openFile(f.dataUrl, f.name, { fileRef: f.fileRef || undefined, jobId: job.id }); logDownload(f.name); }}   /* patch PLANDLHOT: a fresh link (the page's ran out after an hour) */
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: styles.accent, fontWeight: 600, textDecoration: 'none' }}>
                              <FileText size={14} /> {f.name}
                            </a>
                            {/* patch PDFOPEN: the name opens the PDF; ⬇ saves it */}
                            {isPdfFile(f) && f.dataUrl && <a href="#" data-add-save={i} onClick={e => { e.preventDefault(); openFile(f.dataUrl, f.name, { download: true }); logDownload(f.name); }}
                              style={{ fontSize: 12, color: styles.text2, fontWeight: 600, textDecoration: 'none' }}>{t.dlPdf}</a>}
                            </span>
                          ))}
                        </div>
                      )}
                      {!isAdmin && (
                        <div style={{ marginTop: 10 }}>
                          {mineAck
                            ? <Badge color={styles.green}>✓ {t.acknowledged} {new Date(mineAck.at).toLocaleDateString(dloc())}</Badge>
                            : <>{mineAck0 && <div data-reack={a.num} style={{ fontSize: 13, color: styles.red, fontWeight: 600, marginBottom: 6 }}>{t.addReack}</div>}
                              <Btn size="sm" data-ack={a.num} onClick={() => setAcks([...(acks || []).filter(k => k.id !== `${job.id}__a${a.num}__${user.id}`), { id: `${job.id}__a${a.num}__${user.id}`, jobId: job.id, num: a.num, userId: user.id, at: new Date().toISOString() }])}>✍️ {t.acknowledge}{a.num}</Btn></>}
                        </div>
                      )}
                      {isAdmin && (
                        <div style={{ marginTop: 8, fontSize: 12, color: styles.text2 }}>
                          {allAcks.length ? `${t.ackBy}: ${allAcks.map(k => (k.userCompany || k.userName) + (staleAck(k) ? ' (' + t.addStale + ')' : '')).join(', ')}` : t.notAckYet}
                        </div>
                      )}
                      {isAdmin && editAdd === a.num && <AddendumEdit t={t} job={job} a={a} showToast={showToast} setJobs={setJobs} onClose={() => setEditAdd(null)} />}
                      {isAdmin && (a.history || []).length > 0 && (
                        <details data-addhist={a.num} style={{ marginTop: 8, fontSize: 12, color: styles.text2 }}>
                          <summary style={{ cursor: 'pointer' }}>{t.addHistory} ({a.history.length})</summary>
                          {a.history.slice().reverse().map((h, i) => (
                            <div key={i} style={{ borderTop: `1px solid ${styles.border}`, paddingTop: 6, marginTop: 6 }}>
                              <div><b>{t.addWas} {new Date(h.replacedAt).toLocaleString(dloc())}</b> · {h.replacedByName || h.replacedBy} · {(h.changed || []).join(' · ')}</div>
                              {h.title && <div>{h.title}</div>}
                              {h.dueTo && <div>⏰ {h.dueTo}</div>}
                              {h.text && <div style={{ whiteSpace: 'pre-wrap' }}>{h.text}</div>}
                              {(h.files || []).length > 0 && <div>📎 {h.files.map(f => f.name + ((a.files || []).some(x => (x.fileRef || x.name) === (f.fileRef || f.name)) ? '' : ' (' + t.addRemoved + ')')).join(', ')}</div>}
                            </div>
                          ))}
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* patch SYS2: updates GrayCo posted for this job (they are in Messages too) */}
          {!isAdmin && (messages || []).some(m => m.jobId === job.id && m.kind === 'update') && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle} id="bid-updates"><MessageSquare size={18} /> {t.updatesFromGrayCo}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(messages || []).filter(m => m.jobId === job.id && m.kind === 'update').slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).map(m => (
                  <div key={m.id} data-update={m.postId || m.id} style={{ border: `1px solid ${styles.border}`, borderRadius: 8, padding: 12, background: styles.cream }}>
                    <div style={{ fontSize: 12, color: styles.text2, marginBottom: 4 }}>{m.senderName} · {new Date(m.at).toLocaleString(dloc())}</div>
                    <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 14 }}><Tx text={m.body} jobId={job.id} /></div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* patch NOTESCLEAN (owner 11/23: "take this out and let me edit notes too, but take out they are GC"): no GC / owner / "From
              GrayCo" lines; an admin edits the notes right here */}
          {(cleanNotes(job.notes) || isAdmin) && (
            <Card style={{ marginBottom: 16 }} data-notes-card="1">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ ...sectionTitleStyle, marginBottom: 0 }}><MessageSquare size={18} /> {t.notes}</h3>
                {isAdmin && notesEdit === null && <Btn size="sm" variant="secondary" data-notes-edit="1" onClick={() => setNotesEdit(cleanNotes(job.notes))}>✎ {t.editNotes || Ls('Edit notes', 'Editar notas')}</Btn>}
              </div>
              {notesEdit === null
                ? (cleanNotes(job.notes) ? <div data-notes-text="1" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, color: styles.text, marginTop: 10 }}><Tx text={cleanNotes(job.notes)} jobId={job.id} /></div>
                  : <div style={{ color: styles.text2, fontSize: 13, marginTop: 10 }}>{t.noNotes || Ls('No notes yet — subs see what you write here.', 'Todavía no hay notas — los subs ven lo que escriba aquí.')}</div>)
                : <div style={{ marginTop: 10 }}>
                    <textarea data-notes-input="1" style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', minHeight: 90, resize: 'vertical' }} value={notesEdit} onChange={e => setNotesEdit(e.target.value)} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <Btn size="sm" data-notes-save="1" onClick={() => { const v = notesEdit; setJobs(jobs.map(j => j.id === job.id ? { ...j, notes: v, notesEditedAt: new Date().toISOString(), notesEditedBy: user.name, updatedAt: new Date().toISOString(), updatedBy: user.name } : j)); setNotesEdit(null); showToast(t.notesSaved || 'Notes saved — subs see them now.'); }}>{t.save || Ls('Save', 'Guardar')}</Btn>
                      <Btn size="sm" variant="ghost" onClick={() => setNotesEdit(null)}>{t.cancel || Ls('Cancel', 'Cancelar')}</Btn>
                    </div>
                  </div>}
            </Card>
          )}

          {/* PLANS */}
          <Card style={{ marginBottom: 16 }}>
            <h3 style={sectionTitleStyle}><FileText size={18} /> {t.plans}</h3>
            {has3d && <div data-model3d="1" style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Btn size="sm" onClick={() => { window.open('model3d.html?job=' + encodeURIComponent(job.id), '_blank', 'noopener'); }}>🧊 {Ls('3D model', 'Modelo 3D')}</Btn>
              <span style={{ fontSize: 12, color: styles.text2 }}>{Ls('Model for reference — bid from the plans and specs.', 'Modelo de referencia — cotice con los planos y especificaciones.')}</span>
            </div>}
            {/* patch SUBFLOW: every plan file in one ZIP (the server builds it) — a phone opened only the first of several files */}
            {(job.plans || []).length > 1 && (
              <div style={{ margin: '0 0 10px' }}>
                <Btn size="sm" icon={Download} data-zip="1" disabled={zipBusy} onClick={zipAll}>{zipBusy ? t.zipBusy : t.zipAll}</Btn>
              </div>
            )}
            <PlansRequests t={t} job={job} user={user} users={users} isAdmin={isAdmin} showToast={showToast} onAddendum={files => { setAddPrefill({ files, num: (files.find(f => f.num) || {}).num || 0, at: Date.now() }); setTimeout(() => { const el = document.getElementById('bid-addenda'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); }}
              onAdded={(added, scoped) => { loadPlansFor(job.id).then(setFullPlans).catch(() => {});
                /* patch PLANREQ-C: files sorted into a trade's scope changed the job on the server — take the server's copy (never save a stale one over it) */
                if ((scoped || []).length) api('load', { keys: ['jobs'] }).then(r => { const fresh = ((r && r.data && r.data.jobs) || []).find(x => x.id === job.id); if (fresh) setJobs(js => js.map(j => j.id === job.id ? { ...j, ...fresh } : j)); }).catch(() => {});
                else setJobs(jobs.map(j => j.id === job.id ? { ...j, plans: [...(j.plans || []), ...added] } : j)); }}
              onLink={(link) => { setJobs(jobs.map(j => j.id === job.id ? { ...j, plansLinks: [...(j.plansLinks || []), link] } : j)); }} />
            {(!job.plans || job.plans.length === 0) ? (
              (isAdmin ? <div data-noplans-line="1" style={{ color: (job.plansLinks || []).length ? styles.text2 : '#92400E', fontSize: 13, fontWeight: (job.plansLinks || []).length ? 400 : 700 }}>{(job.plansLinks || []).length ? t.noPlansYet : '📐 ' + t.noPlansStaff}</div> : null)   /* patch BIDPLANS: staff are told plainly; a sub sees "📐 Plans coming soon" in the box above */
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {job.plans.map((plan, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '12px 14px', border: `1px solid ${styles.border}`,
                    borderRadius: 6, background: styles.cream,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <FileText size={20} color={styles.accent} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{plan.name}{plan.current && <span data-current="1" style={{ marginLeft: 8, fontSize: 10, fontWeight: 800, background: styles.green, color: '#fff', padding: '2px 7px', borderRadius: 999 }}>{t.currentSet}</span>}</div>
                        {(plan.version || plan.date) && <div style={{ fontSize: 11, color: styles.text2 }}>{plan.version ? `${t.versionL} ${plan.version}` : ''}{plan.version && plan.date ? ' · ' : ''}{plan.date ? new Date(plan.date + 'T12:00:00').toLocaleDateString(dloc()) : ''}</div>}
                        {plan.category && <div style={{ fontSize: 11, color: styles.accentDk || styles.text2, fontWeight: 700, textTransform: 'uppercase' }}>{plan.category}{(plan.trades || []).length ? ' · ' + plan.trades.join(', ') : ''}</div>}
                        <div style={{ fontSize: 12, color: styles.text2 }}>{(plan.size / 1024).toFixed(0)} KB</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {isAdmin && <VisToggle t={t} item={plan} kind="plan" onChange={v => setVis('plans', plan, v)} />}
                      {/* Takeoff button — only shown for PDF plans */}
                      {canMeasure(plan) && user.role !== 'supplier' && (
                        <Btn size="sm" variant="ghost" data-plan-measure={i} onClick={() => {
                          // Pull the plan with its dataUrl (hydrated version)
                          const hydrated = (fullPlans || []).find(p => p.name === plan.name) || plan;
                          if (!hydrated.dataUrl) {
                            showToast(t === T.es ? 'El plano aún no ha cargado. Intente de nuevo en un momento.' : 'Plan not yet loaded. Try again in a moment.', 'error');
                            return;
                          }
                          /* patch PLANDLHOT: the viewer gets a FRESH link (the page's own one ran out an hour after the job opened → "could not load") */
                          if (hydrated.fileRef) { api('file-url', { jobId: job.id, fileRef: hydrated.fileRef }).then(r => setTakeoffPlan({ ...hydrated, dataUrl: (r && r.file && r.file.url) || hydrated.dataUrl }),
                            e => { if (e && e.status && e.status !== 404) showToast(e.message, 'error'); else setTakeoffPlan(hydrated); }); return; }
                          setTakeoffPlan(hydrated);
                        }}>
                          📐 {t.measure}
                        </Btn>
                      )}
                      {isPdfFile(plan) ? <>
                        {/* patch PDFOPEN: a PDF — 📄 Open in the browser (data-plan-dl kept: the open link) + ⬇ Download */}
                        <Btn size="sm" icon={FileText} data-plan-dl={i} data-plan-open={i} onClick={() => downloadPlan(plan)}>{t.openPdf}</Btn>
                        <Btn size="sm" variant="ghost" data-plan-save={i} onClick={() => downloadPlan(plan, true)}>{t.dlPdf}</Btn>
                      </> : <Btn size="sm" icon={Download} data-plan-dl={i} onClick={() => downloadPlan(plan)}>
                        {t.downloadPlans}
                      </Btn>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* patch SYS2: plan-room links (a plan room or a shared folder) */}
          {job.plansLinks && job.plansLinks.length > 0 && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle} id="bid-planlinks"><FileText size={18} /> {isAdmin ? t.planLinks : t.docPlans}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {job.plansLinks.map((l, i) => (
                  <div key={l.id || i} data-planlink={i} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" data-planlink-a={i} onClick={e => { if (!isAdmin) openDriveLink(e, l.url, l.label, job.id); }} style={{ display: 'flex', gap: 8, alignItems: 'center', color: styles.accent, fontWeight: 600, textDecoration: 'none', fontSize: 14 }}>
                    🔗 {t.openPlans || 'Open plans'} ↗ — {l.label || t.openLink}{l.version ? ` · ${t.versionL} ${l.version}` : ''}{l.date ? ` · ${new Date(l.date + 'T12:00:00').toLocaleDateString(dloc())}` : ''}
                  </a>
                  {isAdmin && <span data-linkvis={i} style={{ fontSize: 12, fontWeight: 600, color: '#6b7280' }}>{svPlanSet(l) ? Ls('👁 Subs see this plan set', '👁 Los subs ven este juego de planos') : Ls('🔒 GrayCo only — subs never see plan-room links', '🔒 Solo GrayCo — los subs nunca ven los enlaces de plan room')}</span>}   {/* patch NOLINKS */}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* patch PLANMEASURE: a sub's takeoff, read-only for GrayCo — pick the plan file when there are several */}
          {tkView && !tkView.plan && (
            <div data-tkview-pick="1" style={{ position: 'fixed', inset: 0, zIndex: 2990, background: 'rgba(15,23,42,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
              <Card style={{ maxWidth: 440, width: '100%' }}>
                <h3 style={sectionTitleStyle}>📐 {Ls('Takeoff by', 'Medición de')} {tkView.name}</h3>
                {tkView.plans.map(p => <div key={p.file.name} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: `1px solid ${styles.border}` }}>
                  <span style={{ flex: 1, fontSize: 14 }}>{p.file.name}<span style={{ color: styles.text2, fontSize: 12 }}>{(p.totals || []).slice(0, 3).map(r => ` · ${r.name} ${Number(r.qty).toLocaleString('en-US')} ${r.unit}`).join('')}</span></span>
                  <Btn size="sm" data-tkview-open={p.file.name} onClick={() => setTkView({ ...tkView, plan: p.file.name })}>{Ls('Open', 'Abrir')}</Btn></div>)}
                <div style={{ marginTop: 10 }}><Btn size="sm" variant="ghost" onClick={() => setTkView(null)}>{Ls('Close', 'Cerrar')}</Btn></div>
              </Card>
            </div>
          )}
          {tkView && tkView.plan && (() => {
            const pl = (fullPlans || []).find(p => p.name === tkView.plan) || (job.plans || []).find(p => p.name === tkView.plan) || { name: tkView.plan };
            return <MeasureTool file={{ name: tkView.plan, type: pl.type || '', url: pl.dataUrl || pl.url || '' }} jobId={job.id} sub={tkView.sub} readOnly staff
              ownerLabel={Ls('takeoff by ', 'medición de ') + tkView.name} lang={t === T.es ? 'es' : 'en'} onClose={() => setTkView(null)} />;
          })()}

          {/* TAKEOFF MODAL */}
          {takeoffPlan && (
            <MeasureTool file={{ name: takeoffPlan.name, type: takeoffPlan.type || '', url: takeoffPlan.dataUrl }} jobId={job.id} staff={isAdmin}
              lang={t === T.es ? 'es' : 'en'} onClose={() => { setTakeoffPlan(null); setTkSum(null); }} />
          )}

          {/* patch SUPPLIER: the material list (suppliers + admins) and the suppliers' quotes (admins) */}
          {(isAdmin || isSupplier) && job.suppliersCanQuote !== false && job.materialList && (
            <Card style={{ marginBottom: 16 }}>
              <h3 style={sectionTitleStyle}><ClipboardList size={18} /> {t.materialList}</h3>
              <div data-material-list="1" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}><Tx text={job.materialList} jobId={job.id} /></div>
            </Card>
          )}
          {!isAdmin && !isSupplier && <SubMaterials t={t} job={job} user={user} bids={bids} showToast={showToast} />}
          {isAdmin && (job.suppliersCanQuote !== false || (mquotes || []).some(q => onBidJob(q, job))) && (
            <MaterialQuotesAdmin t={t} job={job} mquotes={mquotes} setMquotes={setMquotes} showToast={showToast} />
          )}

          {/* ADMIN: VIEW BIDS */}
          {isAdmin && (jobBids.length > 0 || bmCan) && (
            <Card data-bids-admin="1">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <h3 style={sectionTitleStyle}><DollarSign size={18} /> {t.bidsReceived} ({jobBids.length})</h3>
                {bmCan && !bmAdd && <Btn size="sm" variant="ghost" data-bm-addbtn="bids" onClick={() => setBmAdd(true)}>{Ls('＋ Add a bid we got outside the portal', '＋ Agregar una oferta recibida fuera del portal')}</Btn>}
              </div>
              {bmAdd && <BmAddForm kind="bids" job={job} showToast={showToast} onCancel={() => setBmAdd(false)} onSaved={r => { if (r.record) { bmPut(r.record); setBmNoteM(n => ({ ...n, [r.record.id]: bmNote(r) })); } setBmAdd(false); showToast(Ls('Bid saved', 'Oferta guardada')); }} />}
              {!jobBids.length && !bmAdd && <div style={{ fontSize: 13, color: styles.text2 }}>{Ls('No bids yet.', 'Todavía no hay ofertas.')}</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {jobBids.slice().sort((a, b) => rankAmt(a) - rankAmt(b)).map((b, idx) => (
                  <div key={b.id} data-bid-row={b.id} style={{
                    border: `2px solid ${b.accepted ? styles.green : (b.rejected ? '#FCA5A5' : styles.border)}`,
                    borderRadius: 6, padding: 14,
                    background: b.accepted ? '#F0FDF4' : (b.rejected ? '#FEF2F2' : styles.cream),
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, alignItems: 'start', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ flex: 1, minWidth: 180 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                          {/* Placement rank — always visible to admins */}
                          <span style={{
                            fontFamily: styles.fontDisplay, fontSize: 11, fontWeight: 700,
                            background: idx === 0 ? styles.accent : styles.text3, color: idx === 0 ? styles.navy : '#fff',
                            padding: '3px 8px', borderRadius: styles.radiusFull, letterSpacing: '0.03em',
                          }}>
                            {curLang() === 'es' ? `${idx + 1}.º` : idx === 0 ? '1ST' : idx === 1 ? '2ND' : idx === 2 ? '3RD' : `${idx + 1}TH`}
                          </span>
                          <div style={{ fontWeight: 700, fontSize: 15 }}>{b.userCompany}</div>
                          <BidSrc b={b} job={job} />   {/* patch BIDSHOW: Portal · E-mail · Entered by <name> (+ the twin job it is on) */}
                          {b.accepted && !b.partial && <Badge color={styles.green}>✓ {t.accepted}</Badge>}
                          {b.partial && <span data-bid-partial={b.id}><Badge color={styles.green}>✂ {bmLabel(b)}</Badge></span>}
                          {b.rejected && <Badge color={styles.red}>{t.rejected}</Badge>}
                          {b.pdfReview && b.pdfReview.state === 'pending_review' && <span data-bid-held={b.id}><Badge color="#B45309">⏳ {Ls('Needs estimator OK (no PDF)', 'Falta el OK del estimador (sin PDF)')}</Badge></span>}
                          {b.pdfReview && b.pdfReview.state === 'not_included' && <span data-bid-held={b.id}><Badge color={styles.red}>✖ {Ls('Not included (no PDF)', 'No incluida (sin PDF)')}</Badge></span>}
                          {b.late && <span data-latebid={b.id} title={b.lateChangedAt ? Ls('Changed after the due date', 'Cambiada después de la fecha límite') : Ls('Sent after the due date', 'Enviada después de la fecha límite')}><Badge color="#B45309">⏰ {t.lateBid}</Badge></span>}
                        </div>
                        <div style={{ fontSize: 12, color: styles.text2 }}>{b.userName} • {new Date(b.submittedAt).toLocaleString(dloc())}</div>
                      </div>
                      <div style={{
                        fontFamily: styles.fontDisplay, fontSize: 22, fontWeight: 700, color: styles.accent,
                      }}>{b.partial ? <span data-bid-acc={b.id}>${(Number(b.acceptedAmount) || 0).toLocaleString()} <span style={{ fontSize: 13, color: styles.text2, fontWeight: 500 }}>{Ls('of', 'de')} ${(Number(b.amount) || 0).toLocaleString()}</span></span> : b.amountUnread ? <span data-bid-noamt={b.id} style={{ fontSize: 14, color: '#B45309' }}>{b.docs && b.docs.length ? Ls('❓ amount not found — open the file', '❓ monto no encontrado — abra el archivo') : Ls('❓ amount not stated', '❓ monto no indicado')}</span> : b.source !== 'email' && !bpPriced(b) ? <BpSeePdf b={b} /> : <span>{'$' + (Number(b.amount) || 0).toLocaleString()}{b.basis ? <span data-bid-basis={b.id} style={{ fontSize: 13, color: styles.text2, fontWeight: 600 }}> {b.basis}</span> : null}</span>}</div>
                    </div>
                    <BmManualTag kind="bids" rec={b} onRecord={bmPut} />
                    {b.source === 'manual' && <MbTools rec={b} job={job} users={users} me={user.name || user.email} canEnter={bmCan} onPut={bmPut} onGone={rec => setBids(list => list.filter(x => x.id !== rec.id))} showToast={showToast} noTag />}   {/* patch MANUALBID: ✎ Edit / 🗄 Withdraw / History */}
                    {b.trade && b.source === 'manual' && <div style={{ fontSize: 12, color: styles.text2, marginTop: 4 }}>{Ls('Trade', 'Oficio')}: {tradeDict(b.trade) || b.trade}{b.validUntil ? Ls(' · valid until ', ' · válida hasta ') + b.validUntil : ''}</div>}
                    {b.source === 'email' && <div data-bid-email={b.id} style={{ fontSize: 12, marginTop: 4, color: styles.text2 }}>{emailBidTag(b)}{b.amountUnread ? Ls(' · the amount was not found in the e-mail — open the file', ' · no se encontró el monto en el e-mail — abra el archivo') : ''}</div>}   {/* patch BIDSITEOK */}
                    {b.source === 'email' && b.quote && <MqQuote b={b} onPut={bmPut} showToast={showToast} job={job} jobs={jobs} canMove={bmCan} onMoved={rec => setBids(list => list.filter(x => !(x.source === 'email' && (x.emailBidId === rec.emailBidId || x.id === rec.id))))} />}   {/* patch MAILQUOTE */}   {/* patch MAILQUOTE2: + ↔ Move to another job */}
                    {b.inclusions && <div data-bid-inc={b.id} style={{ fontSize: 13, marginTop: 4, color: styles.text2 }}><strong>{Ls('Included:', 'Incluye:')}</strong> {b.inclusions}</div>}
                    {b.exclusions && <div style={{ fontSize: 13, marginTop: 4, color: styles.text2 }}><strong>{Ls('Excluded:', 'Excluye:')}</strong> {b.exclusions}</div>}
                    <AltsView bid={b} />   {/* patch BIDALTS: the alternates, base ± each (staff) */}
                    <BmPartsList rec={b} />
                    {bmPick === b.id && <BmPicker kind="bids" rec={b} onCancel={() => setBmPick(null)} onDone={r => bmDone(b, r)} />}
                    {bmDecl === b.id && <BmDecline kind="bids" rec={b} onCancel={() => setBmDecl(null)} onDone={r => bmDone(b, r)} />}
                    {bmNoteM[b.id] && <div data-bm-note={b.id} style={{ fontSize: 12, color: styles.text2, marginTop: 6 }}>{bmNoteM[b.id]}</div>}
                    {b.scope && !(b.source === 'email' && b.quote) && <div style={{ fontSize: 13, marginTop: 8 }}><strong>{Ls('Scope:', 'Alcance:')}</strong> {b.scope}</div>}
                    {b.notes && <div style={{ fontSize: 13, marginTop: 4, color: styles.text2 }}><strong>{Ls('Notes:', 'Notas:')}</strong> {b.notes}</div>}
                    {(b.takeoff || []).length > 0 && <div data-bid-tk={b.id} style={{ fontSize: 13, marginTop: 4, color: styles.text2 }}><strong>{Ls('📐 Takeoff:', '📐 Medición:')}</strong> {b.takeoff.map(r => `${r.name} ${Number(r.qty).toLocaleString('en-US')} ${r.unit}`).join(' · ')}</div>}
                    {isAdmin && b.userId && b.source !== 'manual' && b.source !== 'email' && <div style={{ marginTop: 4 }}><Btn size="sm" variant="ghost" data-bid-tkview={b.id} onClick={() => openSubTk(b)}>📐 {Ls('View takeoff (read-only)', 'Ver medición (solo lectura)')}</Btn></div>}   {/* patch PLANMEASURE */}
                    {b.docs && b.docs.length > 0 && (
                      <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: styles.text2, letterSpacing: '-0.005em' }}>
                          {Ls('Attached bid documents:', 'Documentos adjuntos a la oferta:')}
                        </div>
                        {b.docs.map(doc => (
                          <a key={doc.id} href={doc.dataUrl} download={doc.name} target="_blank" rel="noopener"
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: 6,
                              fontSize: 12, color: styles.accent, textDecoration: 'none',
                              fontWeight: 600, padding: '4px 8px', background: '#fff',
                              borderRadius: 4, border: `1px solid ${styles.border}`,
                              width: 'fit-content',
                            }}>
                            <FileText size={12} /> {doc.name}
                          </a>
                        ))}
                      </div>
                    )}

                    <BnStaff bid={b} job={job} me={String(user.email || '').toLowerCase()} />   {/* patch BIDNOTE: 💬 Comment / ask the sub */}
                    {/* Audit trail — who accepted or rejected this bid, and when */}
                    {b.accepted && b.acceptedBy && (
                      <div style={{
                        marginTop: 10, fontSize: 12, color: '#065F46',
                        background: '#DCFCE7', padding: '6px 10px', borderRadius: 6,
                        display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600,
                      }}>
                        <Check size={13} /> {Ls('Accepted by', 'Aceptada por')} {b.acceptedBy} · {new Date(b.acceptedAt).toLocaleString(dloc())}
                      </div>
                    )}
                    {b.rejected && b.rejectedBy && (
                      <div style={{
                        marginTop: 10, fontSize: 12, color: '#991B1B',
                        background: '#FEE2E2', padding: '6px 10px', borderRadius: 6,
                        display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600,
                      }}>
                        <X size={13} /> {Ls('Rejected by', 'Rechazada por')} {b.rejectedBy} · {new Date(b.rejectedAt).toLocaleString(dloc())}
                      </div>
                    )}

                    {paperHold[b.id] && !b.accepted && !b.rejected && <div data-paperhold={b.id} style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: '#FEF3C7', border: '1px solid #F59E0B', fontSize: 13, color: '#78350F', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 220px' }}>⚠ {Ls('Paperwork missing: ', 'Faltan papeles: ')}{paperHold[b.id].join(', ')} — {Ls('this bid cannot be approved until it is on file.', 'esta oferta no se puede aprobar hasta tenerlos.')}</span>
                      <Btn size="sm" variant="ghost" data-paperask={b.id} onClick={async () => { try { const r = await api('bid-papers-ask', { bidId: b.id }); showToast(r.nothing ? Ls('Their papers are complete now.', 'Sus papeles ya están completos.') : r.already ? Ls('Already asked today.', 'Ya se pidió hoy.') : Ls('Papers requested', 'Papeles solicitados') + (r.mailed ? ' — ' + Ls('e-mailed', 'por correo') : '') + (r.texted ? ' · ' + Ls('texted', 'por texto') : '')); } catch (e) { showToast(e.message, 'error'); } }}>📨 {Ls('Request papers', 'Pedir papeles')}</Btn>
                    </div>}   {/* patch PLANDLHOT (owner 12/14): bids go in without papers; approval waits for them */}
                    {bmCan && <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {b.partial && <Btn size="sm" variant="success" data-bid-more={b.id} onClick={() => setBmPick(bmPick === b.id ? null : b.id)}>{Ls('Accept more / change', 'Aceptar más / cambiar')}</Btn>}
                      {!b.accepted && !b.rejected && !(b.pdfReview && /^(pending_review|not_included)$/.test(b.pdfReview.state)) && (   /* patch BIDPDF2: the estimator decides first (✅ Approvals) */
                        <>
                          <Btn size="sm" variant="success" icon={Check} onClick={() => acceptBid(b)}>
                            {t.acceptBid}
                          </Btn>
                          <Btn size="sm" variant="ghost" onClick={() => rejectBid(b)}>
                            {t.rejectBid}
                          </Btn>
                        </>
                      )}
                      {b.accepted && (
                        <Btn size="sm" variant="ghost" onClick={() => unacceptBid(b)}>
                          {t.unacceptBid}
                        </Btn>
                      )}
                      {b.rejected && (
                        <Btn size="sm" variant="ghost" onClick={() => unrejectBid(b)}>
                          {t.unacceptBid}
                        </Btn>
                      )}
                    </div>}
                  </div>
                ))}
              </div>
              {jobBids.some(b => b.accepted) && (
                <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${styles.border}`, display: 'flex', gap: 8 }}>
                  <Btn size="md" icon={TrendingUp} onClick={() => setView('estimating')}>
                    {Ls('Open Estimate Builder →', 'Abrir el creador de estimados →')}
                  </Btn>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* SIDEBAR — Bid form (subs) or Admin actions */}
        <div style={{ position: 'sticky', top: 20 }}>
          {isSupplier ? (
            <SupplierQuoteForm t={t} job={job} user={user} mquotes={mquotes} setMquotes={setMquotes} showToast={showToast} />
          ) : !isAdmin ? (
            <>
            {job.lateBid && !job.biddingClosed && <Card style={{ marginBottom: 12 }}><div data-bidlate="1" style={{ fontWeight: 700, color: '#B45309' }}>⏰ {t.lateBidOk}</div></Card>}
            {job.biddingClosed && <Card style={{ marginBottom: 12 }}><div data-bidding-closed="1" data-pastdue={job.pastDue ? '1' : undefined} style={{ fontWeight: 700 }}>⏸ {job.pastDue ? t.pastDueClosed : t.biddingClosed}</div></Card>}
            {!job.biddingClosed && <Card data-bid-form="1">
              <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
                <Send size={18} /> {myBid ? `${t.yourBid}` : t.enterBid}
              </h3>
              {(() => {
                const miss = Array.isArray(srvPapers) ? srvPapers.filter(p => !p.warn).map(p => (p.key === 'w9' ? t.docW9 : p.key === 'wc' ? t.docInsWC : t.docInsGL) + (p.state === 'expired' ? ' (' + (t === T.es ? 'vencido' : 'expired') + ')' : ''))
                  : missingPapers(user.id, subDocs, t).filter(x => x.indexOf(t.docInsWC) !== 0);   /* patch BIDBLOCK */
                if (!miss.length) return null;
                return (
                  <div data-papers-missing="1" style={{
                    background: '#FEE2E2', border: '1px solid #FCA5A5', padding: 12,
                    borderRadius: 6, marginBottom: 14, fontSize: 12, color: styles.red,
                    lineHeight: 1.5,
                  }}>
                    <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', gap: 6, alignItems: 'center' }}>
                      <AlertCircle size={14} /> {t.docsMissing}
                    </div>
                    <div style={{ color: '#7F1D1D', marginBottom: 8 }}>{t.docsBidBlocked}</div>
                    <div style={{ color: '#7F1D1D', marginBottom: 8, fontWeight: 600 }}>{t.docsNeed} {miss.join(', ')}</div>
                    <Btn size="sm" icon={Settings} onClick={() => setView('mySettings')}>
                      {t.mySettings}
                    </Btn>
                  </div>
                );
              })()}
              {myBid && (
                <div data-bid-submitted={myBid.id} style={{
                  background: '#DBEAFE', padding: '8px 12px', borderRadius: 4,
                  fontSize: 12, color: styles.blue, marginBottom: 12, fontWeight: 600,
                }}>
                  ${(Number(myBid.amount) || 0).toLocaleString()} {t === T.es ? 'enviada el' : 'submitted'} {new Date(myBid.submittedAt).toLocaleDateString(dloc())}
                  {myBid.reviewState && <BpReview state={myBid.reviewState} />}
                  {altsList(myBid).length > 0 && <span data-mybid-alts={altsList(myBid).length}> · {altsList(myBid).length} {t === T.es ? (altsList(myBid).length === 1 ? 'alternativa' : 'alternativas') : (altsList(myBid).length === 1 ? 'alternate' : 'alternates')}</span>}
                </div>
              )}
              {!isAdmin && jobBids.filter(b => b.coworker).map(b => (   /* patch SUBCO: a coworker at the same company bid this job — read-only here */
                <div key={'co' + b.id} data-bid-coworker={b.id} style={{ background: '#F5F3FF', border: '1px solid #DDD6FE', padding: '8px 12px', borderRadius: 6, fontSize: 12, color: styles.text, marginBottom: 12, overflowWrap: 'anywhere' }}>
                  👥 {Ls('Your company — ' + b.coworker + ' sent a bid', 'Su compañía — ' + b.coworker + ' envió una oferta')}: <b>${(Number(b.amount) || 0).toLocaleString()}</b> · {new Date(b.submittedAt).toLocaleDateString(dloc())}
                  <span style={{ color: styles.text2 }}> · {Ls('only they can change it', 'solo esa persona puede cambiarla')}</span>
                </div>
              ))}
              {myBid && myBid.accept && myBid.accept.state !== 'open' && (   /* patch BIDMANUAL: which parts GrayCo accepted */
                <div data-mybid-parts={myBid.id} style={{ background: '#F0FDF4', border: '1px solid #86EFAC', padding: '8px 12px', borderRadius: 6, marginBottom: 12, fontSize: 12 }}>
                  <b style={{ color: styles.green }}>{myBid.partial ? (t === T.es ? 'GrayCo aceptó parte de su oferta' : 'GrayCo accepted part of your bid') + ': $' + (Number(myBid.acceptedAmount) || 0).toLocaleString() + (t === T.es ? ' de $' : ' of $') + (Number(myBid.amount) || 0).toLocaleString() : myBid.accepted ? '✓ ' + t.accepted : t.rejected}</b>
                  <BmPartsList rec={myBid} />
                </div>
              )}
              {/* patch BIDPDF3: the bid PDF first — it decides which boxes are required */}
              <div data-bid-pdf="1">
                <AttachmentList t={t} label={<>{Ls('📎 Your bid (PDF)', '📎 Su oferta (PDF)')} <span style={{ color: styles.red }}>*</span></>} hint={Ls('One or more PDFs of your bid (50 MB each at most).', 'Uno o más PDF de su oferta (máximo 50 MB cada uno).')}
                  btnLabel={Ls('Add PDF', 'Agregar PDF')} accept="application/pdf,.pdf" docs={bidPdfs} setDocs={setBidPdfsOnly} showToast={showToast} />
                {bidPdfs.length === 0 && <div data-bid-nopdf="1" style={{ marginTop: -8, marginBottom: 12, fontSize: 12, color: '#92400E', background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 6, padding: '6px 10px', lineHeight: 1.45 }}>
                  {Ls('No PDF attached — the estimator will review before your bid is counted.', 'Sin PDF adjunto — el estimador la revisará antes de contar su oferta.')}</div>}
                {bidPdfs.length > 0 && <div data-bid-pdfcovers="1" style={{ marginTop: -8, marginBottom: 12, fontSize: 12, color: '#166534', background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: 6, padding: '6px 10px', lineHeight: 1.45 }}>
                  {Ls('Your PDF covers it — typing these is optional.', 'Su PDF lo cubre — escribir estos datos es opcional.')}</div>}   {/* patch BIDPDF3 */}
              </div>
              <Field label={t.bidAmount} required={!hasBidPdf}>
                <input style={{ ...inputStyle, ...(!hasBidPdf && bidMiss.includes('amount') ? { borderColor: styles.red, boxShadow: '0 0 0 1px ' + styles.red } : {}) }} type="text" inputMode="decimal" autoComplete="off" data-bid-amount="1" data-miss={!hasBidPdf && bidMiss.includes('amount') ? '1' : undefined}
                  placeholder={hasBidPdf ? Ls('optional — in your PDF', 'opcional — en su PDF') : '0.00'}
                  value={bidForm.amount}
                  onChange={e => { setBidErr(''); setBidMiss(m => m.filter(k => k !== 'amount')); setBidForm({ ...bidForm, amount: e.target.value }); }} />
              </Field>
              <AltsEditor rows={altRows} onChange={r => { setBidErr(''); setAltRows(r); }} inputStyle={inputStyle} disabled={bidBusy} />   {/* patch BIDALTS */}
              <InvTrades job={job} />
              <TradeAmounts job={job} value={tradeAmts} onChange={setTradeAmts} inputStyle={inputStyle} />   {/* patch INVONCE */}
              {(job.bidForm || []).length > 0 && (
                <div data-bidform-lines="1" style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: styles.text2, marginBottom: 6 }}>{t.bidFormLines}</div>
                  {(job.bidForm || []).map(x => (
                    <div key={x.id} data-bidline={x.id} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 140px', fontSize: 13 }}>{x.item}{x.trade ? <span style={{ color: styles.text2 }}> · {tradeDict(x.trade) || x.trade}</span> : null}{x.unit ? <span style={{ color: styles.text2 }}> ({x.unit})</span> : null}</span>
                      <input type="text" inputMode="decimal" placeholder="$" data-bidline-amount={x.id} value={(bidLines[x.id] || {}).amount || ''} onChange={e => setBidLines({ ...bidLines, [x.id]: { ...(bidLines[x.id] || {}), amount: e.target.value } })} style={{ ...inputStyle, width: 110, padding: '6px 8px' }} />
                    </div>))}
                </div>)}
              <Field label={t.bidScope} required={!hasBidPdf}>
                <textarea style={{ ...inputStyle, minHeight: 80, resize: 'vertical', ...(!hasBidPdf && bidMiss.includes('scope') ? { borderColor: styles.red, boxShadow: '0 0 0 1px ' + styles.red } : {}) }} data-bid-scope="1" data-miss={!hasBidPdf && bidMiss.includes('scope') ? '1' : undefined}
                  value={bidForm.scope}
                  onChange={e => { setBidMiss(m => m.filter(k => k !== 'scope')); setBidForm({ ...bidForm, scope: e.target.value }); }} />
              </Field>
              <Field label={t.bidInc}>
                <textarea style={{ ...inputStyle, minHeight: 56, resize: 'vertical' }} data-bid-inclusions="1"
                  value={bidForm.inclusions || ''}
                  onChange={e => setBidForm({ ...bidForm, inclusions: e.target.value })} />
              </Field>
              <Field label={t.bidExc} required={!hasBidPdf}>
                <textarea style={{ ...inputStyle, minHeight: 56, resize: 'vertical', ...(!hasBidPdf && bidMiss.includes('exclusions') ? { borderColor: styles.red, boxShadow: '0 0 0 1px ' + styles.red } : {}) }} data-bid-exclusions="1" data-miss={!hasBidPdf && bidMiss.includes('exclusions') ? '1' : undefined}
                  value={bidForm.exclusions || ''}
                  onChange={e => { setBidMiss(m => m.filter(k => k !== 'exclusions')); setBidForm({ ...bidForm, exclusions: e.target.value }); }} />
              </Field>
              <Field label={t.bidNotes}>
                <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }} data-bid-notes="1"
                  value={bidForm.notes}
                  onChange={e => setBidForm({ ...bidForm, notes: e.target.value })} />
              </Field>
              {(tkSum || []).length > 0 && (
                <div data-bid-takeoff="1" style={{ border: `1px solid ${styles.border}`, borderRadius: 8, padding: 10, marginBottom: 12, background: styles.cream }}>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>
                    <input type="checkbox" data-bid-attachtk="1" checked={attachTk ?? !!(myBid && myBid.takeoff)} onChange={e => setAttachTk(e.target.checked)} />
                    📐 {t === T.es ? 'Adjuntar mi medición a la oferta' : 'Attach my takeoff to this bid'}
                  </label>
                  <div style={{ fontSize: 12, color: styles.text2, marginTop: 4 }}>{tkSum.slice(0, 8).map(r => `${r.name}: ${r.qty.toLocaleString('en-US')} ${r.unit}`).join(' · ')}{tkSum.length > 8 ? ' …' : ''}</div>
                </div>)}
              <AttachmentList t={t} label={t.bidAttachments} hint={t.bidAttachmentsHint}
                docs={bidDocs} setDocs={setBidDocs} showToast={showToast} />
              {user.role === 'sub' && (wcEx || (Array.isArray(srvPapers) ? srvPapers.some(p => p.key === 'wc') : missingPapers(user.id, subDocs, t).some(x => x.indexOf(t.docInsWC) === 0))) && (
                <div data-bid-wc="1" style={{ background: '#FFFBEB', border: '1px solid #FCD34D', padding: '8px 12px', borderRadius: 6, fontSize: 13, marginBottom: 10, lineHeight: 1.45 }}>
                  <label style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer', fontWeight: 600, minHeight: 40 }}>
                    <input type="checkbox" data-bid-wcexempt="1" checked={wcEx} onChange={e => { setWcEx(e.target.checked); setBidErr(''); }} style={{ width: 22, height: 22, flex: '0 0 22px' }} />
                    {t === T.es ? 'Estoy exento de compensación de trabajadores (dueño único, sin empleados)' : 'I\'m exempt from workers\' comp (sole proprietor, no employees)'}
                  </label>
                  <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', color: '#92400E', fontSize: 12 }}>
                    {t === T.es ? 'Si tiene su exención, súbala en Mis Documentos.' : 'If you have an exemption certificate, upload it in My Documents.'}
                    <Btn size="sm" variant="secondary" data-bid-wcup="1" onClick={() => setView('mySettings')}>{t === T.es ? '📷 Subir exención' : '📷 Upload exemption'}</Btn>
                  </div>
                </div>)}
              {bidErr && <div data-bid-err="1" role="alert" style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', color: '#7F1D1D', padding: '8px 12px', borderRadius: 6, fontSize: 13, marginBottom: 10, lineHeight: 1.45 }}>{bidErr}
                {bidErrMail && <div data-bid-err-mail="1" style={{ marginTop: 6, fontWeight: 600 }}>{t === T.es ? 'Si sigue sin pasar, envíe su oferta por correo a ' : 'If it still won\'t go, e-mail your bid to '}<a data-bid-err-mailto="1" href={failMailto({ job, users, user, es: t === T.es, bid: true })} style={{ color: '#7F1D1D' }}>{failWho(job, users).role === 'office' ? 'bids@grayco-cs.com' : failWho(job, users).name + ' (' + failWho(job, users).email + ')'}</a>{t === T.es ? ' en su lugar.' : ' instead.'}</div>}
                {/* patch BIDPATH (12/9 rule): during bidding a failure names the estimator to ask */}
                <div data-bid-err-who="1" style={{ marginTop: 6 }}>{t === T.es ? '¿Preguntas? ' + dlWho(dlContacts(job, users), true) + ' · GrayCo 901-585-0944' : 'Questions? ' + dlWho(dlContacts(job, users), false) + ' · GrayCo 901-585-0944'}</div></div>}
              {myBid && myBid.reviewState === 'not_included' ? null : <Btn size="lg" icon={Send} style={{ width: '100%', justifyContent: 'center' }} data-bid-submit="1" disabled={bidBusy}
                onClick={submitBid}>
                {bidBusy ? t.bidSending : myBid ? (t === T.es ? 'Actualizar Oferta' : 'Update Bid') : t.enterBid}
              </Btn>}
              {myBid && (
                <Btn size="md" variant="ghost" icon={Mail}
                  onClick={emailBidToOffice}
                  style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}>
                  {t.emailBidToOffice}
                </Btn>
              )}
            </Card>}

            {/* BID PLACEMENT / RESULTS — shown to subs when admin has enabled sharing on this job */}
            {myBid && job.bidResultsSharing && job.bidResultsSharing !== 'private' && (
              (() => {
                // The server sends a sub only their place (and, for "full", the amounts without names)
                const sortedBids = myBid._total != null
                  ? (myBid._amounts
                      ? myBid._amounts.map((x, i) => ({ id: x.mine ? myBid.id : 'other' + i, amount: x.amount, accepted: x.accepted, userCompany: x.mine ? myBid.userCompany : '' }))
                      : Array.from({ length: myBid._total }, (_, i) => ({ id: i + 1 === myBid._rank ? myBid.id : 'other' + i, amount: 0 })))
                  : jobBids.slice().sort((a, b) => rankAmt(a) - rankAmt(b));
                const myRank = sortedBids.findIndex(b => b.id === myBid.id) + 1;
                const winning = sortedBids.find(b => b.accepted) || sortedBids[0];
                const sharing = job.bidResultsSharing;
                return (
                  <Card style={{ marginTop: 12, borderTop: `3px solid ${styles.accent}` }}>
                    <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
                      <TrendingUp size={18} /> {t.bidResults}
                    </h3>
                    <div style={{
                      background: styles.surface, padding: '14px 16px', borderRadius: 10,
                    }}>
                      <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600, letterSpacing: '-0.005em', marginBottom: 4 }}>
                        {t.yourPlacement}
                      </div>
                      <div style={{
                        fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: styles.navy,
                        display: 'flex', alignItems: 'baseline', gap: 6,
                      }}>
                        {t === T.es ? `${myRank}.º` : myRank === 1 ? '1st' : myRank === 2 ? '2nd' : myRank === 3 ? '3rd' : `${myRank}th`}
                        {sharing === 'full' && (
                          <span style={{ fontSize: 13, color: styles.text2, fontWeight: 500 }}>
                            {t.placeOf} {sortedBids.length} {t.totalBids}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: styles.text2, marginTop: 4 }}>
                        {t === T.es ? 'Su oferta:' : 'Your bid:'} <strong>{bpPriced(myBid) ? '$' + Number(myBid.amount).toLocaleString() : Ls('in your PDF', 'en su PDF')}</strong>
                      </div>
                    </div>

                    {/* Full-amounts list — competitor names stay hidden even here */}
                    {sharing === 'full' && (
                      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{
                          fontSize: 11, fontWeight: 600, color: styles.text2,
                          letterSpacing: '-0.005em', marginBottom: 4,
                        }}>
                          {t === T.es ? 'Todos los montos ofertados (de menor a mayor):' : 'All bid amounts (low to high):'}
                        </div>
                        {sortedBids.map((b, i) => {
                          const isMe = b.id === myBid.id;
                          return (
                            <div key={b.id} style={{
                              display: 'flex', justifyContent: 'space-between',
                              padding: '6px 10px', fontSize: 12, borderRadius: 4,
                              background: isMe ? '#FFFBEB' : 'transparent',
                              fontWeight: isMe ? 600 : 400,
                            }}>
                              <span>{i + 1}. {isMe ? `${b.userCompany} (${t === T.es ? 'usted' : 'you'})` : `${t === T.es ? 'Oferta' : 'Bid'} #${i + 1}`}</span>
                              <span>{b.amount == null ? Ls('in a PDF', 'en un PDF') : '$' + Number(b.amount).toLocaleString()}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div style={{
                      fontSize: 11, color: styles.text3, marginTop: 10, lineHeight: 1.5,
                      fontStyle: 'italic',
                    }}>
                      {sharing === 'full'
                        ? (t === T.es ? 'Los nombres de las otras compañías son confidenciales.' : 'Competitor company names are kept confidential.')
                        : (t === T.es ? 'Los demás detalles de las ofertas son confidenciales.' : 'Other bid details are kept confidential.')}
                    </div>
                  </Card>
                );
              })()
            )}
            {/* 33.151: pre-bid questions (RFI) */}
            <QuestionsPanel t={t} job={job} user={user} users={users} isAdmin={false} questions={questions || []} setQuestions={setQuestions}
              jobs={jobs} setJobs={setJobs} showToast={showToast} />
            {/* Sub messaging with the GrayCo team */}
            <MessagesPanel t={t} job={job} user={user} users={users}
              messages={messages} setMessages={setMessages}
              isAdmin={false} showToast={showToast} />
            </>
          ) : (
            <>
            <Card>
              <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
                <Settings size={18} /> {Ls('Admin Actions', 'Acciones de administrador')}
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {job.status !== 'won' && job.status !== 'lost' && (
                  <>
                    <Btn variant="success" icon={Check} onClick={markWon}
                      style={{ justifyContent: 'center' }}>
                      {t.markWon}
                    </Btn>
                    <Btn variant="ghost" onClick={markLost} style={{ justifyContent: 'center' }}>
                      {t.markLost}
                    </Btn>
                  </>
                )}
                {(job.status === 'won' || job.status === 'lost') && (
                  <>
                    <div style={{
                      padding: '10px 12px', borderRadius: 6, textAlign: 'center',
                      background: job.status === 'won' ? '#D1FAE5' : '#F3F4F6',
                      color: job.status === 'won' ? '#065F46' : styles.text2,
                      fontWeight: 700, fontFamily: styles.fontDisplay, letterSpacing: '0.1em',
                    }}>
                      {job.status === 'won' ? `★ ${t.wonJob}` : t.lostJob}
                      {job.status === 'won' && (
                        <div style={{ fontSize: 10, fontWeight: 500, marginTop: 4, letterSpacing: '0.05em' }}>
                          {Ls('Plans archived permanently', 'Planos archivados para siempre')}
                        </div>
                      )}
                    </div>
                    <Btn variant="ghost" onClick={reopenJob} style={{ justifyContent: 'center' }}>
                      {Ls('Reopen', 'Reabrir')}
                    </Btn>
                  </>
                )}
                <Btn variant={job.status === 'closed' ? 'success' : 'secondary'}
                  onClick={toggleStatus} style={{ justifyContent: 'center' }}>
                  {job.status === 'closed' ? Ls('Reopen to Bids', 'Reabrir a ofertas') : Ls('Close to New Bids', 'Cerrar a ofertas nuevas')}
                </Btn>
                <Btn variant="ghost" icon={Edit3} onClick={startEdit} style={{ justifyContent: 'center' }}>
                  {Ls('Edit Job Details', 'Editar detalles del trabajo')}
                </Btn>
                <AskBtn variant="danger" icon={Trash2} data-job-del="1" q={Ls('Delete this job and its plans?', '¿Eliminar este trabajo y sus planos?')} yes={Ls('Yes, delete', 'Sí, eliminar')} onYes={deleteJob} style={{ justifyContent: 'center' }}>
                  {Ls('Delete Job', 'Eliminar trabajo')}
                </AskBtn>
              </div>
              <div style={{
                marginTop: 16, padding: 12, background: styles.cream, borderRadius: 6,
                fontSize: 12, color: styles.text2, lineHeight: 1.6,
              }}>
                <div><strong>{t.createdBy}:</strong> {job.createdByName}</div>
                {/* patch PLANREQ-D (owner 11/12: "also need to edit when bid is due"): in place; a changed date on a job subs see → an automatic update (server) */}
                <div data-due-edit="1" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0' }}><strong>{t.dueEdit}:</strong>
                  <input type="date" data-due-date="1" defaultValue={(job.bidDueDate || '').slice(0, 10)} key={'d' + job.bidDueDate} style={{ ...inputStyle, width: 150, padding: '4px 6px', fontSize: 12 }} />
                  <input type="time" data-due-time="1" defaultValue={job.bidDueTime || ''} key={'t' + job.bidDueTime} style={{ ...inputStyle, width: 105, padding: '4px 6px', fontSize: 12 }} />
                  <Btn size="sm" data-due-save="1" onClick={e => { const box = e.currentTarget.closest('[data-due-edit]'); const d = box.querySelector('[data-due-date]').value, tm = box.querySelector('[data-due-time]').value;
                    if (!d && job.visibility !== 'private' && !(job.draft === true || job.status === 'draft')) { showToast(t.draftNeedsDue, 'error'); return; }
                    setJobs(jobs.map(j => j.id === job.id ? { ...j, bidDueDate: d, bidDueTime: d ? tm : '', updatedAt: new Date().toISOString() } : j)); showToast('⏰ ' + t.dueEdit + ': ' + (d ? d + (tm ? ' ' + tm : '') : t.noDue)); }}>{t.dueSave}</Btn>
                </div>
                <div><strong>{t.createdOn}:</strong> {new Date(job.createdAt).toLocaleDateString(dloc())}</div>
                <div data-bidtype-show={isResidentialJob(job) ? 'residential' : 'commercial'}><strong>{Ls('Bid type', 'Tipo de oferta')}:</strong> {isResidentialJob(job) ? '🏠 ' + Ls('Residential', 'Residencial') : '🏢 ' + Ls('Commercial', 'Comercial')} <span style={{ color: styles.text3 }}>({Ls('change it in ✎ Edit Job Details', 'cámbielo en ✎ Editar detalles')})</span></div>   {/* patch BIDKINDS */}
                <div><strong>{t.visibility}:</strong> {(job.draft === true || job.status === 'draft') ? `📝 ${t.draftBadge}` : (
                  /* patch PLANREQ-A (owner 11/12: "need to click private/public"): one click — going public asks first (every approved sub sees it) */
                  <button type="button" data-vis-toggle={job.visibility === 'private' ? 'public' : 'private'} title={job.visibility === 'private' ? t.visToPublic : t.visToPrivate}
                    onClick={() => {
                      const toPub = job.visibility === 'private';
                      if (toPub && !job.bidDueDate) { showToast(t.draftNeedsDue, 'error'); return; }
                      if (toPub && !visAsk) { setVisAsk(true); return; }   /* patch SUBUX: asked inline (below), not a browser pop-up */
                      setVisAsk(false);
                      setJobs(jobs.map(j => j.id === job.id ? { ...j, visibility: toPub ? 'public' : 'private', updatedAt: new Date().toISOString() } : j));
                      showToast(toPub ? '🌐 ' + t.public : '🔒 ' + t.private);
                    }}
                    style={{ cursor: 'pointer', border: `1px solid ${styles.border}`, background: '#fff', borderRadius: 999, padding: '2px 10px', fontWeight: 700, fontSize: 12 }}>
                    {job.visibility === 'private' ? `🔒 ${t.private} ⇄` : `🌐 ${t.public} ⇄`}</button>)}
                  {visAsk && job.visibility === 'private' && <div data-vis-ask="1" style={{ marginTop: 6 }}><AskInline q={t.visConfirmPublic} yes={Ls('Yes, make it public', 'Sí, hacerlo público')}
                    onYes={() => { setVisAsk(false); setJobs(jobs.map(j => j.id === job.id ? { ...j, visibility: 'public', updatedAt: new Date().toISOString() } : j)); showToast('🌐 ' + t.public); }} onNo={() => setVisAsk(false)} /></div>}</div>
              </div>
              {(job.draft === true || job.status === 'draft') && (
                <div id="draft-panel" style={{ marginTop: 12, padding: 12, border: `2px solid ${styles.accent}`, borderRadius: 8, background: '#FFFBEB', fontSize: 13, lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>📝 {t.draftBadge}</div>
                  <div style={{ marginBottom: 10 }}>{t.draftHint}</div>
                  <Btn data-act="publish" onClick={() => {
                    if (!job.bidDueDate) { showToast(t.draftNeedsDue, 'error'); return; }
                    setJobs(jobs.map(j => j.id === job.id ? { ...j, _publish: true, status: 'open', visibility: isResidentialJob(j) ? 'private' : 'public', draft: false, publishedAt: new Date().toISOString(), publishedBy: user.email, updatedAt: new Date().toISOString() } : j));
                    showToast(t.draftPublished);
                  }} style={{ justifyContent: 'center', width: '100%' }}>{t.publishDraft}</Btn>
                </div>
              )}
            </Card>

            {/* Invite panel — for private jobs, or optional add invites to public ones */}
            <InvitePanel t={t} job={job} invites={invites} addInvite={addInvite}
              setInvites={setInvites} showToast={showToast} users={users} />

            {/* 33.151: pre-bid questions — answer privately or to all bidders */}
            <QuestionsPanel t={t} job={job} user={user} isAdmin={true} questions={questions || []} setQuestions={setQuestions}
              jobs={jobs} setJobs={setJobs} showToast={showToast} />

            {/* In-portal messages — admin sees every sub's thread on this job */}
            <MessagesPanel t={t} job={job} user={user} users={users}
              messages={messages} setMessages={setMessages}
              isAdmin={true} showToast={showToast} onLink={setView ? () => setView('subs') : null} />   {/* patch NOUNKNOWN: ➕ Link to… → 🔨 Subcontractors (the bid site's own list) */}

            {/* Activity log */}
            <ActivityPanel t={t} job={job} activity={activity} bids={bids} users={users} me={user.name || user.email} canEnter={bmCan} onPut={bmPut} onGone={rec => setBids(list => list.filter(b => b.id !== rec.id))} showToast={showToast} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   QUESTIONS (pre-bid Q&A / RFI) — 33.151
   A sub asks (with a photo or a marked-up plan page). They see their own questions and every answered question
   GrayCo shared with all bidders (numbered Q1, Q2…), never who asked. GrayCo answers privately or to all bidders;
   an answer to all bidders is e-mailed to every invited / bidding sub only after someone approves it.
   ============================================================ */
/* patch BIDPATH MSGWHO (owner 12/16): the sender sees who answers — "Sent — Dana Demo (estimator) will answer"; no one named → GrayCo's office */
function sentWho(job, users, es) {
  const n = dlContacts(job, users) || {};
  const who = n.est ? n.est + (es ? ' (estimador)' : ' (estimator)') : n.pm ? n.pm + (es ? ' (gerente de proyecto)' : ' (project manager)') : (es ? 'la oficina de GrayCo' : "GrayCo's office");
  return es ? 'Enviado — ' + who + ' le responderá.' : 'Sent — ' + who + ' will answer.';
}
function QuestionsPanel({ t, job, user, users, isAdmin, questions, setQuestions, jobs, setJobs, showToast }) {
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]);
  const [drafts, setDrafts] = useState({});
  const mine = questions.filter(q => q.jobId === job.id);
  const list = mine.slice().sort((a, b) => (a.num || 999) - (b.num || 999) || String(a.at).localeCompare(String(b.at)));
  function pick(e) {
    const fs = Array.from(e.target.files || []).slice(0, 3);
    Promise.all(fs.map(f => new Promise((res) => { const r = new FileReader(); r.onload = () => res({ name: f.name, type: f.type, dataUrl: r.result }); r.readAsDataURL(f); })))
      .then(setFiles);
  }
  function ask() {
    if (!body.trim()) return;
    setQuestions([...questions, { id: newId('q'), jobId: job.id, body: body.trim(), attachments: files, at: new Date().toISOString(), mine: true, userId: user.id, answer: '', visibility: 'private' }]);
    setBody(''); setFiles([]);
    showToast(isAdmin ? t.questionSent : sentWho(job, users, t === T.es));   /* patch BIDPATH MSGWHO */
  }
  function answer(q, visibility) {
    const a = (drafts[q.id] != null ? drafts[q.id] : q.answer || '').trim();
    if (!a) return;
    setQuestions(questions.map(x => x.id === q.id ? { ...x, answer: a, visibility } : x));
  }
  function approve(q) { setQuestions(questions.map(x => x.id === q.id ? { ...x, noticeStatus: 'approve' } : x)); }
  function setDue(v) { setJobs(jobs.map(j => j.id === job.id ? { ...j, questionsDue: v } : j)); }
  return (
    <Card style={{ marginTop: 20 }}>
      <div id="bid-questions" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, fontFamily: styles.fontDisplay, fontSize: 18 }}><MessageSquare size={18} /> {t.questions}</h3>
        {isAdmin ? (
          <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}>{t.questionsDue}
            <input type="date" data-q="due" value={job.questionsDue || ''} onChange={e => setDue(e.target.value)} style={{ ...inputStyle, width: 170, padding: '6px 8px' }} /></label>
        ) : (job.questionsDue ? <Badge color={styles.accentDk}>{t.questionsDue} {new Date(job.questionsDue + 'T12:00:00').toLocaleDateString(dloc())}</Badge> : null)}
      </div>
      {!isAdmin && <p style={{ fontSize: 12, color: styles.text2, margin: '8px 0 12px' }}>{t.qaHint}</p>}
      {list.length === 0 && <div style={{ fontSize: 13, color: styles.text2, padding: '10px 0' }}>{t.noQuestions}</div>}
      {list.map(q => (
        <div key={q.id} data-question={q.id} style={{ borderTop: `1px solid ${styles.border}`, padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {q.num ? <Badge color={styles.navy}>Q{q.num}</Badge> : null}
            <Badge color={q.visibility === 'public' ? styles.green : styles.text2}>{q.visibility === 'public' ? t.publicQ : t.privateQ}</Badge>
            <span style={{ fontSize: 12, color: styles.text3 }}>{new Date(q.at).toLocaleDateString(dloc())}</span>
            {isAdmin && <span style={{ fontSize: 12, color: styles.text2 }}>{t.askedBy}: <b>{q.userCompany}</b> ({q.userName})</span>}
            {!isAdmin && (q.userId === user.id || q.mine) && <span style={{ fontSize: 12, color: styles.text2 }}>{t.yourQuestion}</span>}
          </div>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}><Tx text={q.body} jobId={job.id} /></div>
          {(q.attachments || []).filter(a => a.dataUrl).map((a, i) => <a key={i} href={a.dataUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12 }}>📎 {a.name}</a>)}
          {q.answer ? (
            <div style={{ background: styles.surface, borderRadius: 8, padding: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: styles.navy }}>{t.answerFromGrayCo}{q.answeredAt ? ' · ' + new Date(q.answeredAt).toLocaleDateString(dloc()) : ''}</div>
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 14 }}><Tx text={q.answer} jobId={job.id} /></div>
            </div>
          ) : (!isAdmin && <div style={{ fontSize: 12, color: styles.accentDk }}>{t.waitingAnswer}</div>)}
          {isAdmin && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea data-q="answer" rows={2} value={drafts[q.id] != null ? drafts[q.id] : (q.answer || '')} onChange={e => setDrafts({ ...drafts, [q.id]: e.target.value })} style={{ ...inputStyle, minHeight: 60 }} />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Btn variant="ghost" size="sm" data-q="private" onClick={() => answer(q, 'private')}>{t.answerPrivately}</Btn>
                <Btn variant="primary" size="sm" data-q="public" onClick={() => answer(q, 'public')}>{t.answerAll}</Btn>
                {q.noticeStatus === 'waiting' && <Btn variant="success" size="sm" data-q="approve" onClick={() => approve(q)}>{t.approveNotice}</Btn>}
                {q.noticeStatus === 'waiting' && <span style={{ fontSize: 12, color: styles.accentDk }}>{t.noticeWaiting}</span>}
                {q.noticeStatus === 'sent' && <span style={{ fontSize: 12, color: styles.green }}>{t.noticeSent}</span>}
              </div>
            </div>
          )}
        </div>
      ))}
      {!isAdmin && (
        <div style={{ borderTop: `1px solid ${styles.border}`, paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>{t.askQuestion}</label>
          <textarea data-q="ask" rows={3} value={body} onChange={e => setBody(e.target.value)} style={{ ...inputStyle, minHeight: 72 }} />
          <label style={{ fontSize: 12, color: styles.text2 }}>📎 {t.attachPlan} <input data-q="file" type="file" accept="image/*,application/pdf" multiple onChange={pick} /></label>
          <div><Btn variant="primary" data-q="send" onClick={ask} disabled={!body.trim()}>{t.sendQuestion}</Btn></div>
        </div>
      )}
    </Card>
  );
}

/* ============================================================
   ATTACHMENT LIST — reusable file attach + list widget
   Used for job Scope Documents and Specification Documents
   ============================================================ */
/* patch BIDPDF2: the sub's bid status when it had no PDF — no e-mail or text, only this */
function BpReview({ state }) {
  const m = { under_review: ['⏳ ' + Ls('Under review', 'En revisión'), '#92400E', '#FEF3C7'], included: ['✓ ' + Ls('Included', 'Incluida'), '#065F46', '#DCFCE7'], not_included: ['✖ ' + Ls('Not included', 'No incluida'), '#991B1B', '#FEE2E2'] }[state];
  if (!m) return null;
  return <div data-bid-review={state} style={{ marginTop: 6 }}><span style={{ display: 'inline-block', fontSize: 12, fontWeight: 700, color: m[1], background: m[2], borderRadius: 999, padding: '2px 10px' }}>{m[0]}</span>
    {state === 'under_review' && <span style={{ fontWeight: 500, marginLeft: 6, color: styles.text2 }}>{Ls('No PDF — the estimator reviews it before it is counted.', 'Sin PDF — el estimador la revisa antes de contarla.')}</span>}</div>;
}
function AttachmentList({ t, label, hint, docs, setDocs, accept, showToast, btnLabel }) {
  const fileRef = useRef();

  async function handleFiles(e) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    // Files go to the private bucket: 50 MB each at most
    const MAX = MAX_FILE;
    const newDocs = [];
    let skipped = 0;
    for (const f of files) {
      try {
        if (f.size > MAX) { skipped++; continue; }
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = () => rej(new Error('Read failed'));
          r.readAsDataURL(f);
        });
        newDocs.push({ id: newId('a'),
          name: f.name, size: f.size, type: f.type, dataUrl });
      } catch (err) {
        console.warn('Could not attach', f.name, err);
      }
    }
    if (newDocs.length) setDocs([...docs, ...newDocs]);
    if (e.target) e.target.value = '';
    if (skipped > 0) showToast(t === T.es ? `${skipped} archivo(s) muy grande(s) (máximo 50 MB cada uno).` : `${skipped} file(s) too large (50 MB each at most).`, 'error');
  }

  function downloadDoc(doc) {
    openFile(doc.dataUrl, doc.name);
  }

  function removeDoc(id) {
    setDocs(docs.filter(d => d.id !== id));
  }

  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 }}>
        <label style={{
          display: 'block', fontSize: 12, fontWeight: 600, color: styles.text2,
          textTransform: 'uppercase', letterSpacing: '0.05em',
        }}>{label}</label>
        <span style={{ fontSize: 11, color: styles.text2 }}>{docs.length} {t === T.es ? (docs.length !== 1 ? 'archivos' : 'archivo') : 'file' + (docs.length !== 1 ? 's' : '')}</span>
      </div>
      <input ref={fileRef} type="file"
        accept={accept || ACCEPT_ALL}
        multiple onChange={handleFiles} style={{ display: 'none' }} />
      <Btn variant="ghost" size="sm" icon={Upload} onClick={() => fileRef.current.click()}>
        {btnLabel || t.attachDoc}
      </Btn>
      {hint && <div style={{ fontSize: 11, color: styles.text2, marginTop: 4 }}>{hint}</div>}
      {docs.length > 0 && (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {docs.map(doc => {
            const sizeMB = doc.size / (1024 * 1024);
            const sizeLabel = sizeMB >= 1 ? `${sizeMB.toFixed(1)} MB` : `${(doc.size / 1024).toFixed(0)} KB`;
            return (
              <div key={doc.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 12px', background: styles.cream, borderRadius: 4,
                fontSize: 13, border: `1px solid ${styles.border}`,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
                  <FileText size={16} color={styles.accent} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {doc.name}
                  </span>
                  <span style={{ color: styles.text2, flexShrink: 0 }}>({sizeLabel})</span>
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" onClick={() => downloadDoc(doc)} title="Download" aria-label={Ls('Download', 'Descargar')}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: styles.text2, padding: 4, minWidth: 40, minHeight: 40 }}>
                    <Download size={16} />
                  </button>
                  <button type="button" onClick={() => removeDoc(doc.id)} title="Remove" aria-label={Ls('Remove', 'Quitar')}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: styles.red, padding: 4, minWidth: 40, minHeight: 40 }}>
                    <X size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   TRADE SCOPES EDITOR — reusable in AddJob and Edit
   Lets user add/remove/edit per-trade scope entries.
   Each entry: { id, trade, scope }
   ============================================================ */
function TradeScopesEditor({ t, tradeScopes, setTradeScopes, showToast }) {
  function addOne() {
    setTradeScopes([...tradeScopes, {
      id: newId('ts'),
      trade: '', scope: '',
    }]);
  }
  function update(id, patch) {
    setTradeScopes(tradeScopes.map(ts => ts.id === id ? { ...ts, ...patch } : ts));
  }
  function remove(id) {
    setTradeScopes(tradeScopes.filter(ts => ts.id !== id));
  }
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{
        fontSize: 12, fontWeight: 600, color: styles.text2,
        letterSpacing: '-0.005em', marginBottom: 4,
      }}>{t.tradeScopes}</div>
      <div style={{ fontSize: 11, color: styles.text3, marginBottom: 10, lineHeight: 1.5 }}>
        {t.tradeScopesHint}
      </div>
      {tradeScopes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 10 }}>
          {tradeScopes.map((ts, idx) => (
            <div key={ts.id} style={{
              border: `1px solid ${styles.border}`, borderRadius: styles.radius,
              padding: 12, background: '#fff',
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                marginBottom: 8,
              }}>
                <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600 }}>
                  Trade #{idx + 1}
                </div>
                <button onClick={() => remove(ts.id)} style={{
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  color: styles.red, padding: 2,
                }}><Trash2 size={14} /></button>
              </div>
              <input style={{ ...inputStyle, padding: '8px 12px', marginBottom: 8, fontWeight: 600 }}
                placeholder={t.tradeNamePlaceholder} value={ts.trade}
                onChange={e => update(ts.id, { trade: e.target.value })} />
              <textarea style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }}
                placeholder={t.tradeScopePlaceholder} value={ts.scope}
                onChange={e => update(ts.id, { scope: e.target.value })} />
              {/* patch PLANREQ-B (owner 11/12: "I have scopes I can't add in scopes"): each trade's scope takes files too, any type */}
              <div data-tradescope-files={ts.trade || idx} style={{ marginTop: 8 }}>
                <AttachmentList t={t} label={t.tradeScopeFiles || Ls('Scope files for this trade', 'Archivos del alcance de este oficio')} hint={t.attachHintAll} docs={ts.files || []} setDocs={d => update(ts.id, { files: d })} accept={ACCEPT_ALL} showToast={showToast} />
              </div>
            </div>
          ))}
        </div>
      )}
      <Btn variant="ghost" size="sm" icon={Plus} onClick={addOne}>
        {t.addTradeScope}
      </Btn>
    </div>
  );
}

/* ============================================================
   patch TRADEEDIT (owner 12/11: "need to be able to add trades here and edit stuff") — the job page's TRADE-SPECIFIC SCOPES card
   for GrayCo staff who can edit the job (the same people as ✎ Edit Job Details: isAdmin). Each trade: click its scope to edit it
   inline (Ctrl/Cmd+Enter saves, Esc cancels), ✏️ rename, 🗑 remove (inline "Remove Framing? Yes / No" — a trade with bids is kept,
   closed for new bids; its bids are never touched), ↑ ↓ or drag ⠿ to reorder; ＋ Add a trade (the bid site's standard trade list
   with type-ahead, or a new trade typed). Saved through the same job save as ✎ Edit Job Details (tradesSought + tradeScopes +
   tradesPicked) and logged in the job's log; the rules are in tradeEdit.js. Subs see only trades with a scope (unchanged).
   ============================================================ */
function TradeScopesStaff({ t, job, bids, user, setJobs, showToast }) {
  const rows = teRows(job);
  const [edit, setEdit] = useState(null);        // { id, kind: 'scope' | 'rename', val }
  const [ask, setAsk] = useState(null);          // the row id asked "Remove …?"
  const [adding, setAdding] = useState(false);
  const [add, setAdd] = useState({ trade: '', scope: '' });
  const [sug, setSug] = useState(false);
  const [hi, setHi] = useState(-1);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  const { groups } = useTradeList('sub');
  const es = curLang() === 'es';
  const me = user.name || user.email || 'GrayCo';
  const name = r => (r.trade ? tradeName(r.trade, job.id) : t.tradeName);
  function run(op, okMsg) {
    const r = teApply(job, op, { by: me, bids });
    if (r.err) { showToast(r.err, 'error'); return false; }
    if (!r.job) return true;   /* nothing changed */
    setJobs(list => list.map(j => j.id === job.id ? r.job : j));
    if (okMsg) showToast(okMsg);
    return true;
  }
  const saveEdit = () => { if (!edit) return; const ok = edit.kind === 'scope' ? run({ kind: 'scope', id: edit.id, scope: edit.val }, Ls('Scope saved.', 'Alcance guardado.')) : run({ kind: 'rename', id: edit.id, to: edit.val }, Ls('Trade renamed.', 'Especialidad renombrada.')); if (ok) setEdit(null); };
  const list = adding ? teSuggest(groups, add.trade, job, es ? 'es' : 'en') : [];
  const exact = list.some(x => x.en.toLowerCase() === add.trade.trim().toLowerCase() || x.es.toLowerCase() === add.trade.trim().toLowerCase());
  const pick = x => { setAdd(a => ({ ...a, trade: x.en })); setSug(false); setHi(-1); };
  const doAdd = () => { if (run({ kind: 'add', trade: add.trade, scope: add.scope }, Ls('Trade added.', 'Especialidad agregada.'))) { setAdd({ trade: '', scope: '' }); setAdding(false); setSug(false); } };
  const iconBtn = { background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 8, padding: '4px 8px', fontSize: 13, cursor: 'pointer', color: styles.text, lineHeight: 1.2, fontFamily: styles.fontBody };
  const keysScope = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveEdit(); } else if (e.key === 'Escape') { e.preventDefault(); setEdit(null); } };
  return (
    <Card style={{ marginBottom: 16 }}>
      <div data-ts-card="staff" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h3 style={sectionTitleStyle}><Briefcase size={18} /> {t.tradeScopes}</h3>
        <span style={{ fontSize: 12, color: styles.text3 }}>{Ls('Click a scope to edit it · subs see only trades with a scope', 'Haga clic en un alcance para editarlo · los subs solo ven especialidades con alcance')}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {rows.length === 0 && <div data-ts-none="1" style={{ fontSize: 13, color: styles.text3 }}>{Ls('No trades on this job yet.', 'Este trabajo aún no tiene especialidades.')}</div>}
        {rows.map((r, idx) => {
          const ed = edit && edit.id === r.id ? edit : null, nb = teBidsFor(bids, r).length;
          return (
            <div key={r.id} data-ts-row={r.trade} onDragOver={e => { if (drag && drag !== r.id) { e.preventDefault(); setOver(r.id); } }} onDragLeave={() => setOver(o => o === r.id ? null : o)}
              onDrop={e => { e.preventDefault(); if (drag && drag !== r.id) run({ kind: 'move', id: drag, to: idx }); setDrag(null); setOver(null); }}
              style={{ border: `1px solid ${over === r.id ? styles.accent : styles.border}`, borderRadius: 10, padding: 14, background: r.closed ? '#F1F5F9' : styles.surface, opacity: drag === r.id ? 0.5 : 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <span data-ts-handle={r.trade} draggable onDragStart={e => { setDrag(r.id); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.id); } catch (x) { /* ignore */ } }} onDragEnd={() => { setDrag(null); setOver(null); }}
                  title={Ls('Drag to reorder', 'Arrastre para reordenar')} style={{ cursor: 'grab', color: styles.text3, fontSize: 16, userSelect: 'none', padding: '0 2px' }}>⠿</span>
                {ed && ed.kind === 'rename' ? (
                  <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input data-ts-rename={r.trade} autoFocus value={ed.val} maxLength={60} onChange={e => setEdit({ ...ed, val: e.target.value })}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveEdit(); } else if (e.key === 'Escape') setEdit(null); }} style={{ ...inputStyle, padding: '6px 10px', width: 220, fontWeight: 600 }} />
                    <Btn size="sm" data-ts-rename-save="1" onClick={saveEdit}>{Ls('Save', 'Guardar')}</Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setEdit(null)}>{Ls('Cancel', 'Cancelar')}</Btn>
                  </span>
                ) : (
                  <span style={{ display: 'inline-block', padding: '4px 10px', background: r.closed ? '#CBD5E1' : styles.accent, color: styles.navy, fontSize: 12, fontWeight: 700, borderRadius: styles.radiusFull, letterSpacing: '-0.01em' }}>🔨 {name(r)}</span>
                )}
                {r.closed && <span data-ts-closed={r.trade} style={{ fontSize: 12, fontWeight: 600, color: styles.text2 }}>🔒 {Ls('Closed for new bids', 'Cerrado a ofertas nuevas')}{nb ? ' · ' + nb + ' ' + (nb === 1 ? Ls('bid', 'oferta') : Ls('bids', 'ofertas')) : ''}</span>}
                <span style={{ flex: 1 }} />
                {!ed && <span style={{ display: 'inline-flex', gap: 4 }}>
                  <button type="button" data-ts-up={r.trade} disabled={idx === 0} title={Ls('Move up', 'Subir')} onClick={() => run({ kind: 'move', id: r.id, to: idx - 1 })} style={{ ...iconBtn, opacity: idx === 0 ? 0.35 : 1, cursor: idx === 0 ? 'default' : 'pointer' }}>↑</button>
                  <button type="button" data-ts-down={r.trade} disabled={idx === rows.length - 1} title={Ls('Move down', 'Bajar')} onClick={() => run({ kind: 'move', id: r.id, to: idx + 1 })} style={{ ...iconBtn, opacity: idx === rows.length - 1 ? 0.35 : 1, cursor: idx === rows.length - 1 ? 'default' : 'pointer' }}>↓</button>
                  <button type="button" data-ts-ren={r.trade} title={Ls('Rename', 'Renombrar')} onClick={() => { setAsk(null); setEdit({ id: r.id, kind: 'rename', val: r.trade || '' }); }} style={iconBtn}>✏️</button>
                  {r.closed
                    ? <button type="button" data-ts-reopen={r.trade} title={Ls('Open for bids again', 'Abrir a ofertas otra vez')} onClick={() => run({ kind: 'reopen', id: r.id }, Ls('Open for bids again.', 'Abierto a ofertas otra vez.'))} style={iconBtn}>🔓 {Ls('Reopen', 'Reabrir')}</button>
                    : <button type="button" data-ts-del={r.trade} title={Ls('Remove', 'Quitar')} onClick={() => { setEdit(null); setAsk(r.id); }} style={iconBtn}>🗑</button>}
                </span>}
              </div>
              {ask === r.id && (
                <div data-ts-ask={r.trade} role="alert" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, fontWeight: 600, color: styles.text, background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 8, padding: '8px 10px', marginBottom: 8 }}>
                  {nb
                    ? <span>{Ls(`${name(r)} has ${nb} bid${nb === 1 ? '' : 's'} — it stays on the job, closed for new bids (the bids are kept). Close it?`, `${name(r)} tiene ${nb} oferta${nb === 1 ? '' : 's'} — se queda en el trabajo, cerrada a ofertas nuevas (las ofertas se guardan). ¿Cerrarla?`)}</span>
                    : <span>{Ls(`Remove ${name(r)}?`, `¿Quitar ${name(r)}?`)}{r.scope ? <span style={{ fontWeight: 400, color: styles.text2 }}> {Ls('(its scope is kept in the job’s log)', '(su alcance se guarda en el registro del trabajo)')}</span> : null}</span>}
                  <Btn size="sm" variant="danger" data-ts-yes="1" onClick={() => { if (run({ kind: 'remove', id: r.id }, nb ? Ls('Closed for new bids — bids kept.', 'Cerrada a ofertas nuevas — ofertas guardadas.') : Ls('Trade removed.', 'Especialidad quitada.'))) setAsk(null); }}>{nb ? Ls('Yes, close it', 'Sí, cerrar') : Ls('Yes', 'Sí')}</Btn>
                  <Btn size="sm" variant="ghost" data-ts-no="1" onClick={() => setAsk(null)}>{Ls('No', 'No')}</Btn>
                </div>
              )}
              {ed && ed.kind === 'scope' ? (
                <div data-ts-editing={r.trade}>
                  <textarea autoFocus data-ts-scope-input={r.trade} value={ed.val} onChange={e => setEdit({ ...ed, val: e.target.value })} onKeyDown={keysScope}
                    placeholder={Ls(`What the ${r.trade || 'trade'} sub should price — included work, exclusions, notes…`, `Lo que el sub de ${name(r)} debe cotizar — trabajo incluido, exclusiones, notas…`)}
                    style={{ ...inputStyle, minHeight: 110, resize: 'vertical', lineHeight: 1.5 }} />
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                    <Btn size="sm" icon={Check} data-ts-save="1" onClick={saveEdit}>{Ls('Save', 'Guardar')}</Btn>
                    <Btn size="sm" variant="ghost" data-ts-cancel="1" onClick={() => setEdit(null)}>{Ls('Cancel', 'Cancelar')}</Btn>
                    <span style={{ fontSize: 11, color: styles.text3 }}>{Ls('Ctrl/⌘ + Enter saves · Esc cancels', 'Ctrl/⌘ + Enter guarda · Esc cancela')}</span>
                  </div>
                </div>
              ) : (
                <div data-ts-scope={r.trade} role="button" tabIndex={0} title={Ls('Click to edit the scope', 'Haga clic para editar el alcance')}
                  onClick={() => { setAsk(null); setEdit({ id: r.id, kind: 'scope', val: r.scope || '' }); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAsk(null); setEdit({ id: r.id, kind: 'scope', val: r.scope || '' }); } }}
                  style={{ cursor: 'text', borderRadius: 6, padding: '4px 6px', margin: '0 -6px', whiteSpace: 'pre-wrap', lineHeight: 1.55, fontSize: 14, color: r.scope ? styles.text : styles.text3, fontStyle: r.scope ? 'normal' : 'italic' }}>
                  {r.scope ? <Tx text={r.scope} jobId={job.id} /> : Ls('Add scope for subs…', 'Agregar alcance para los subs…')}
                </div>
              )}
              {(r.files || []).length > 0 && <div data-tradefiles={r.trade || ''} style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                {(r.files || []).map((f, i) => (
                  <div key={f.fileRef || i} data-scopefile={f.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 12px', background: styles.cream, borderRadius: 6, border: `1px solid ${styles.border}`, fontSize: 13 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><FileText size={16} color={styles.accent} style={{ flexShrink: 0 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span></span>
                    {f.dataUrl && <PdfBtns t={t} f={f} url={f.dataUrl}><Btn size="sm" icon={Download} onClick={() => openFile(f.dataUrl, f.name)}>{t.downloadPlans}</Btn></PdfBtns>}
                  </div>))}
              </div>}
            </div>
          );
        })}
        <div data-ts-add="1">
          {!adding ? (
            <Btn size="sm" variant="ghost" data-ts-add-open="1" onClick={() => { setAdding(true); setSug(true); setEdit(null); setAsk(null); }}>＋ {Ls('Add a trade', 'Agregar una especialidad')}</Btn>
          ) : (
            <div data-ts-add-box="1" style={{ border: `1px dashed ${styles.accent}`, borderRadius: 10, padding: 14, background: '#FFFBEB' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: styles.text2, marginBottom: 4 }}>{Ls('Trade', 'Especialidad')}</div>
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <input data-ts-add-trade="1" autoFocus value={add.trade} maxLength={60} autoComplete="off"
                  placeholder={Ls('Start typing — Framing, Roofing, Electrical… or a new trade', 'Empiece a escribir — Estructura, Techos, Eléctrico… o una nueva')}
                  onChange={e => { setAdd({ ...add, trade: e.target.value }); setSug(true); setHi(-1); }} onFocus={() => setSug(true)} onBlur={() => setTimeout(() => setSug(false), 150)}
                  onKeyDown={e => {
                    if (e.key === 'ArrowDown') { e.preventDefault(); setSug(true); setHi(h => Math.min(list.length - 1, h + 1)); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(-1, h - 1)); }
                    else if (e.key === 'Enter') { e.preventDefault(); if (sug && hi >= 0 && list[hi]) pick(list[hi]); else doAdd(); }
                    else if (e.key === 'Escape') setSug(false);
                  }}
                  style={{ ...inputStyle, padding: '9px 12px', fontWeight: 600 }} />
                {sug && (list.length > 0 || add.trade.trim()) && (
                  <div role="listbox" data-ts-sugs="1" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', marginTop: 4, background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 10, boxShadow: styles.shadowMd, maxHeight: 260, overflowY: 'auto' }}>
                    {list.map((x, i) => (
                      <button key={x.id || x.en} type="button" role="option" aria-selected={i === hi} data-ts-sug={x.en} onMouseDown={e => { e.preventDefault(); pick(x); }}
                        style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', background: i === hi ? styles.accentSoft : '#fff', padding: '8px 12px', fontSize: 14, cursor: 'pointer', color: styles.text, fontFamily: styles.fontBody }}>
                        {es ? x.es : x.en}{es && x.es !== x.en ? <span style={{ color: styles.text3, fontSize: 12 }}> · {x.en}</span> : null}
                      </button>))}
                    {add.trade.trim() && !exact && <div data-ts-sug-new="1" style={{ padding: '8px 12px', fontSize: 13, color: styles.text2, borderTop: list.length ? `1px solid ${styles.border}` : 'none' }}>＋ {Ls(`“${add.trade.trim()}” — add as a new trade`, `“${add.trade.trim()}” — agregar como especialidad nueva`)}</div>}
                  </div>
                )}
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: styles.text2, marginBottom: 4 }}>{Ls('Scope for subs (optional)', 'Alcance para los subs (opcional)')}</div>
              <textarea data-ts-add-scope="1" value={add.scope} onChange={e => setAdd({ ...add, scope: e.target.value })}
                onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doAdd(); } }}
                placeholder={Ls('What this trade should price — you can add it later', 'Lo que esta especialidad debe cotizar — puede agregarlo después')} style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }} />
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <Btn size="sm" icon={Plus} data-ts-add-go="1" disabled={!add.trade.trim()} onClick={doAdd}>{Ls('Add', 'Agregar')}</Btn>
                <Btn size="sm" variant="ghost" data-ts-add-cancel="1" onClick={() => { setAdding(false); setAdd({ trade: '', scope: '' }); setSug(false); }}>{Ls('Cancel', 'Cancelar')}</Btn>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ============================================================
   ADD JOB — with AI plan analysis
   ============================================================ */
function AddJob({ t, jobs, setJobs, user, users, showToast, setView, onOpen }) {
  const [form, setForm] = useState({
    title: '', address: '', bidDueDate: '', pmId: staffPick(users, 'pm').some(u => u.id === user.id) ? user.id : '', estimatorId: (seniorEstimatorOf(users) || (staffPick(users, 'est').some(u => u.id === user.id) ? user : {})).id || '',   /* patch PICKROLES */   /* patch BIDEST: a new (commercial) bid job → the Senior Estimator */
   
    visibility: 'public', bidResultsSharing: 'private',
    grayCoRole: 'gc', tradesSought: '',
    scope: '', specifications: '', notes: '',
    tradeScopes: [],
  });
  const [plans, setPlans] = useState([]);
  const [scopeDocs, setScopeDocs] = useState([]);   // attached PDFs/docs for scope
  const [specDocs, setSpecDocs] = useState([]);     // attached PDFs/docs for specs
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const fileRef = useRef();
  /* patch BSFILL: "Matches in the CRM" → Use this (link + fill), Already on the portal → open it */
  const [link, setLink] = useState(null);          // { kind, id, title, pid, leadId, estId, crmPm, pmPending }
  const [crmFiles, setCrmFiles] = useState([]);    // the linked record's CRM files (ticked → copied on save)
  const [me, setMe] = useState({ owner: false });
  const [dup, setDup] = useState(null);            // the job this one would duplicate { id, title }
  const [tradesSugg, setTradesSugg] = useState([]);
  const [saving, setSaving] = useState(false);
  const isStaff = user && user.role === 'admin';
  /* patch BIDKINDS: a residential job starts 🔒 private (picked here, or filled from the CRM); staff can still pick 🌐 Public */
  useEffect(() => { if (isResidentialJob(form)) setForm(f => f.visibility === 'private' ? f : { ...f, visibility: 'private' }); }, [form.projectType]);   // eslint-disable-line react-hooks/exhaustive-deps
  function openJob(id) {
    const j = (jobs || []).find(x => x.id === id);
    if (j && onOpen) { onOpen(j); return; }
    showToast(Ls('That job is on the bid portal — find it in the jobs list.', 'Ese trabajo ya está en el portal — búsquelo en la lista de trabajos.'), 'error');
    setView('jobs');
  }
  function useCrm(c) {
    const f = c.fill || {};
    setForm(fm => applyFill(fm, f, users));
    setLink({ kind: c.kind, id: c.id, title: c.title, pid: c.link.pid, leadId: c.link.leadId, estId: c.link.estId, crmPm: f.pm || null, pmPending: f.pmPending ? f.pmPending.name : '' });
    setCrmFiles((c.files || []).map(x => ({ ...x, on: true })));
    setTradesSugg(f.tradesSuggested || []);
    setDup(null);
    showToast(Ls('Filled from the CRM — check it, then Save.', 'Llenado desde el CRM — revíselo y luego Guarde.'));
  }
  function unlink() { setLink(null); setCrmFiles([]); setTradesSugg([]); }
  const crmPmId = link ? staffIdOf(users, link.crmPm) : '';
  const pmPick = (users || []).find(u => u.id === form.pmId);
  const pmWaits = !!(link && !me.owner && form.pmId && form.pmId !== crmPmId);   /* the PORTFORM rule: not an Owner → waits for an Owner */

  async function handleFiles(e) {
    let files = Array.from(e.target.files);
    if (files.length === 0) return;
    files = await expandBig(files, m => showToast(m));   /* patch PLANSPLIT */
    // Plans go to the private bucket: 50 MB each at most
    const MAX_PROTOTYPE_SIZE = MAX_FILE;
    const newPlans = [];
    let skippedTooBig = 0;
    let skippedFailed = 0;
    bigPrefetch(files);   /* patch BIGUPLOAD: staff — a big plan goes up now in pieces (resumable), the job keeps its fileRef */
    for (const f of files) {
      try {
        if (bigOk() && f.size > 45 * 1024 * 1024) { try { newPlans.push(await window.GCBigUpload.bid(f)); } catch (err) { showToast(f.name + ': ' + err.message, 'error'); } continue; }
        if (f.size > MAX_PROTOTYPE_SIZE) {
          skippedTooBig++;
          continue;
        }
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = () => rej(new Error('FileReader failed'));
          r.readAsDataURL(f);
        });
        newPlans.push({ name: f.name, size: f.size, type: f.type, dataUrl });
      } catch (err) {
        console.warn('Could not read file', f.name, err);
        skippedFailed++;
      }
    }
    // Always commit the files that DID read successfully
    if (newPlans.length > 0) {
      setPlans([...plans, ...newPlans]);
    }
    // Reset the input so the same file can be re-selected if the user wants
    if (e.target) e.target.value = '';
    // Tell the user what happened, but never crash
    if (skippedTooBig > 0) {
      showToast(Ls(`${skippedTooBig} file(s) too large (50 MB each at most).`, `${skippedTooBig} archivo(s) muy grande(s) (máximo 50 MB cada uno).`), 'error');
    }
    if (skippedFailed > 0) {
      showToast(Ls(`${skippedFailed} file(s) could not be read.`, `No se pudo leer ${skippedFailed} archivo(s).`), 'error');
    }
    if (newPlans.length > 0 && skippedTooBig === 0 && skippedFailed === 0) {
      showToast(`Added ${newPlans.length} plan${newPlans.length === 1 ? '' : 's'}.`);
    }
  }

  async function analyzePlans() {
    if (plans.length === 0) { showToast(Ls('Upload plans first', 'Primero suba los planos'), 'error'); return; }
    setAnalyzing(true); setAiResult(null);
    try {
      // Use the first PDF for analysis (most projects = single PDF set)
      const pdf = plans.find(p => p.type === 'application/pdf') || plans[0];
      // The plan is uploaded once (saving the job later reuses it), then read on the server
      const fileRef = await uploadDataUrl(pdf.dataUrl, pdf.name);
      const parsed = await api('ai-plans', { fileRef });

      setForm(f => ({
        ...f,
        title: parsed.title || f.title,
        address: parsed.address || f.address,
        scope: parsed.scope || f.scope,
        specifications: parsed.specifications || f.specifications,
        notes: parsed.notes || f.notes,
      }));
      setAiResult('success');
      showToast(t.aiSuccess);
    } catch (e) {
      console.error(e);
      setAiResult('error');
      showToast(e.message || t.aiError, 'error');
    } finally {
      setAnalyzing(false);
    }
  }

  async function save() {
    if (saving) return;
    /* patch BSFILL: never a second job — the server's own test first (the save refuses one as well) */
    if (isStaff && String(form.title || '').trim()) {
      setSaving(true);
      try { const r = await api('crm-match', { title: form.title, address: form.address, check: true, link: link ? { pid: link.pid, leadId: link.leadId, estId: link.estId } : null }); if (r && r.dup) { setDup(r.dup); setSaving(false); return; } } catch (e) { /* the save still checks */ }
      setSaving(false);
    }
    try {
      if (!form.title) { showToast(Ls('Project title is required.', 'El título del proyecto es obligatorio.'), 'error'); return; }
      if (!form.bidDueDate) { showToast(Ls('Bid due date is required.', 'La fecha límite es obligatoria.'), 'error'); return; }
      if (!form.pmId) { showToast(Ls('Please select a Project Manager.', 'Elija un Gerente de Proyecto.'), 'error'); return; }
      if (!form.estimatorId) { showToast(Ls('Please select an Estimator.', 'Elija un Estimador.'), 'error'); return; }
      /* patch BIDPO: no PO typed or made up here — the server gives the job the CRM job's PO (same address / title + city), or a new
         one the CRM's way; it shows as soon as the save is through */
      const job = {
        id: newId('j'),
        ...form,
        plans, scopeDocs, specDocs, status: 'open',
        ...(isResidentialJob(form) && form.visibility === 'public' ? { _resPublic: true } : {}),   /* patch BIDKINDS: staff picked 🌐 Public for a residential job */
        createdBy: user.id, createdByName: user.name,
        createdAt: new Date().toISOString(),
      };
      /* patch BSFILL: the CRM record it is (the server links it — the same lead / job / PO); the extra details only when they came from it */
      ['ourDue', 'ourDueTime', 'questionsDue', 'siteWalk', 'ownerGc', 'projectType', 'requirements', 'plansLinks', 'startDate', 'duration', 'bidDueTime'].forEach(k => { if (job[k] === '' || job[k] == null) delete job[k]; });
      if (link) {
        job._crmLink = { pid: link.pid || '', leadId: link.leadId || '', estId: link.estId || '' };
        job.crmLinkedVia = 'bid-site';
        if (pmWaits) { job.pmPending = { id: form.pmId, name: (pmPick && pmPick.name) || '', by: user.email || '', at: new Date().toISOString(), via: 'bid-site' }; job.pmId = crmPmId; job._pmName = (pmPick && pmPick.name) || ''; }
      }
      const refs = link ? crmFiles.filter(f => f.on !== false).map(f => f.ref) : [];
      setJobs([job, ...jobs]);
      showToast(link ? Ls('Job added and linked to the CRM — its PO comes from the CRM in a moment.', 'Trabajo agregado y vinculado al CRM — su OC llega del CRM en un momento.') : Ls('Job added. The PO comes from the CRM in a moment.', 'Trabajo agregado. La OC llega del CRM en un momento.'));
      (async () => {
        if (refs.length) {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          await wait(300); for (let i = 0; i < 80 && savesPending(); i++) await wait(250);
          try { const r = await api('crm-files', { jobId: job.id, refs }); if (r && r.files) showToast(r.files + Ls(' file(s) from the CRM added to the job.', ' archivo(s) del CRM agregado(s) al trabajo.')); } catch (e) { showToast(Ls('The CRM files were not copied: ', 'No se copiaron los archivos del CRM: ') + (e.message || Ls('try again from the job', 'intente de nuevo desde el trabajo')), 'error'); }
        }
        refreshPo(setJobs, [job.id]);
      })();
      setView('jobs');
    } catch (err) {
      console.error('Save failed:', err);
      showToast(Ls('Could not save job: ', 'No se pudo guardar el trabajo: ') + (err?.message || Ls('unknown error', 'error desconocido')), 'error');
    }
  }

  return (
    <div className="fade-in">
      <SectionHeader icon={Plus} title={t.addJob} />

      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
          <FileText size={18} /> {t.uploadPlans}
        </h3>
        <input ref={fileRef} type="file" accept={ACCEPT_ALL + ',.rvt,.skp,application/zip'} multiple onChange={handleFiles}
          style={{ display: 'none' }} />
        <Btn variant="ghost" icon={Upload} onClick={() => fileRef.current.click()}>
          {t.chooseFile}
        </Btn>

        {plans.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {plans.map((p, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 12px', background: styles.cream, borderRadius: 4,
                fontSize: 13, border: `1px solid ${styles.border}`,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={16} color={styles.accent} />
                  {p.name} <span style={{ color: styles.text2 }}>({(p.size / 1024).toFixed(0)} KB)</span>
                </span>
                <button onClick={() => setPlans(plans.filter((_, j) => j !== i))} style={{
                  background: 'transparent', border: 'none', cursor: 'pointer', color: styles.red,
                  padding: 4,
                }}><X size={16} /></button>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Btn variant="success" icon={Sparkles} onClick={analyzePlans}
            disabled={analyzing || plans.length === 0}
            style={{ opacity: (analyzing || plans.length === 0) ? 0.5 : 1 }}>
            {analyzing ? (
              <><Loader2 size={16} className="spin" /> {t.analyzing}</>
            ) : t.analyzeWithAI}
          </Btn>
          <span style={{ fontSize: 12, color: styles.text2, flex: '1 1 200px', minWidth: 200 }}>
            {t.aiHelpText}
          </span>
        </div>
      </Card>

      <Card>
        <Field label={t.projectTitle} required>
          <input style={inputStyle} value={form.title}
            onChange={e => setForm({ ...form, title: e.target.value })} />
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
          <Field label={t.address}>
            <input style={inputStyle} value={form.address}
              onChange={e => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label={t.bidDueDate} required>
            <input style={inputStyle} type="date" value={form.bidDueDate}
              onChange={e => setForm({ ...form, bidDueDate: e.target.value })} />
          </Field>
        </div>
        {/* patch BSFILL: Matches in the CRM (staff only) + what came from it */}
        {isStaff && <CrmMatches title={form.title} address={form.address} linked={link} styles={styles} onUse={useCrm} onOpen={openJob} onMe={setMe} />}
        {dup && <div data-bsfill-dup={dup.id} style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', borderRadius: 10, padding: '10px 12px', marginBottom: 16, display: 'grid', gap: 8 }}>
          <div>{Ls('Already on the portal:', 'Ya está en el portal:')} <b>{dup.title}</b>. {Ls('It is not posted a second time.', 'No se publica dos veces.')}</div>
          <button type="button" data-bsfill-dupopen={dup.id} onClick={() => openJob(dup.id)} style={{ border: `1px solid ${styles.accent}`, background: '#fff', borderRadius: 8, padding: '8px 12px', fontWeight: 700, cursor: 'pointer', minHeight: 40 }}>{Ls('Already on the portal — open it', 'Ya está en el portal — ábralo')}</button>
        </div>}
        {isStaff && <CrmExtras form={form} setForm={setForm} files={crmFiles} setFiles={setCrmFiles} link={link} styles={styles} inputStyle={inputStyle} onUnlink={unlink}
          pmPending={pmWaits ? ((pmPick && pmPick.name) || Ls('the PM picked', 'el PM elegido')) : (link && link.pmPending) || ''} />}
        {/* CRM linking — PO auto-generates here if empty; CRM merges on this identifier */}
        <div style={{
          background: styles.surface, padding: '14px 16px', borderRadius: styles.radius,
          marginBottom: 16, border: `1px dashed ${styles.border}`,
        }}>
          <div style={{
            fontSize: 11, fontWeight: 600, color: styles.text2,
            letterSpacing: '-0.005em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <Building2 size={13} color={styles.text2} strokeWidth={2} />
            {Ls('CRM Link — the PO is the CRM\'s', 'Vínculo con el CRM — la OC es la del CRM')}
          </div>
          <div data-po-add-note="1" style={{ fontSize: 12, color: styles.text2, lineHeight: 1.5 }}>{t.poNumber}: {t.poNumberHint}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Field label={t.projectManager} required>
            <select style={inputStyle} value={form.pmId}
              onChange={e => setForm({ ...form, pmId: e.target.value })}>
              <option value="">{t.selectPM}</option>
              {staffPick(users, 'pm').map(u => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.title ? ` — ${u.title}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t.estimator} required>
            <select style={inputStyle} value={form.estimatorId}
              onChange={e => setForm({ ...form, estimatorId: e.target.value })}>
              <option value="">{Ls('Select estimator…', 'Elija el estimador…')}</option>
              {staffPick(users, 'est').map(u => (
                <option key={u.id} value={u.id}>
                  {u.name}{u.title ? ` — ${u.title}` : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={Ls('Bid type', 'Tipo de oferta')}>   {/* patch BIDKINDS */}
          <BidTypePick value={form.projectType || ''} onChange={k => setForm({ ...form, projectType: k })} />
        </Field>
        <Field label={t.visibility} required>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => setForm({ ...form, visibility: 'public' })}
              style={{
                flex: 1, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${form.visibility === 'public' ? styles.accent : styles.border}`,
                background: form.visibility === 'public' ? '#FFFBEB' : '#fff',
                borderRadius: 6, fontFamily: styles.fontBody,
              }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>
                🌐 {t.public}
              </div>
              <div style={{ fontSize: 11, color: styles.text2 }}>{t.publicHint}</div>
            </button>
            <button type="button" onClick={() => setForm({ ...form, visibility: 'private' })}
              style={{
                flex: 1, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                border: `2px solid ${form.visibility === 'private' ? styles.accent : styles.border}`,
                background: form.visibility === 'private' ? '#FFFBEB' : '#fff',
                borderRadius: 6, fontFamily: styles.fontBody,
              }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>
                🔒 {t.private}
              </div>
              <div style={{ fontSize: 11, color: styles.text2 }}>{t.privateHint}</div>
            </button>
          </div>
        </Field>

        {/* GrayCo's role on this project — GC vs Sub — and what trades we need bids for */}
        <div style={{
          background: '#FAF8F4', padding: '16px 18px', borderRadius: 12,
          marginBottom: 16, border: `1px solid ${styles.border}`,
        }}>
          <div style={{
            fontSize: 11, fontWeight: 600, color: styles.text2,
            letterSpacing: '-0.005em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <Briefcase size={13} color={styles.text2} strokeWidth={2} />
            {t.grayCoRole}
          </div>
          <Field label={''}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => setForm({ ...form, grayCoRole: 'gc' })}
                style={{
                  flex: 1, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${form.grayCoRole === 'gc' ? styles.accent : styles.border}`,
                  background: form.grayCoRole === 'gc' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🏗️ {t.roleGC}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 3, lineHeight: 1.4 }}>{t.roleGCHint}</div>
              </button>
              <button type="button" onClick={() => setForm({ ...form, grayCoRole: 'sub' })}
                style={{
                  flex: 1, padding: '12px 14px', cursor: 'pointer', textAlign: 'left',
                  border: `2px solid ${form.grayCoRole === 'sub' ? styles.accent : styles.border}`,
                  background: form.grayCoRole === 'sub' ? '#FFFBEB' : '#fff',
                  borderRadius: 8, fontFamily: styles.fontBody,
                }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🔨 {t.roleSub}</div>
                <div style={{ fontSize: 11, color: styles.text2, marginTop: 3, lineHeight: 1.4 }}>{t.roleSubHint}</div>
              </button>
            </div>
          </Field>
          <Field label={t.tradesSought}>
            <input style={inputStyle} value={form.tradesSought}
              placeholder="e.g. Drywall, framing, insulation"
              onChange={e => setForm({ ...form, tradesSought: e.target.value })} />
            <div style={{ fontSize: 11, color: styles.text3, marginTop: 4, lineHeight: 1.4 }}>{t.tradesSoughtHint}</div>
            {tradesSugg.length > 0 && <div data-bsfill-trades="1" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              <span style={{ fontSize: 11, color: styles.text2 }}>{Ls('💡 From the CRM (tap to add):', '💡 Del CRM (toque para agregar):')}</span>
              {tradesSugg.filter(tr => !teSplitTop(String(form.tradesSought || '').toLowerCase()).includes(tr.toLowerCase())).map(tr => (
                <button key={tr} type="button" data-bsfill-trade={tr} onClick={() => setForm(fm => ({ ...fm, tradesSought: [fm.tradesSought, tr].filter(x => String(x || '').trim()).join(', ') }))}
                  style={{ border: `1px dashed ${styles.borderDk}`, background: '#fff', borderRadius: 999, padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}>＋ {tr}</button>))}
            </div>}
          </Field>
        </div>

        <AttachmentList t={t} label={t.scopeAttachments} hint={t.attachHint}
          docs={scopeDocs} setDocs={setScopeDocs} showToast={showToast} />
        <Field label={t.orTypeScope}>
          <textarea style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }}
            value={form.scope} onChange={e => setForm({ ...form, scope: e.target.value })} />
        </Field>

        <AttachmentList t={t} label={t.specAttachments} hint={t.attachHint}
          docs={specDocs} setDocs={setSpecDocs} showToast={showToast} />
        <Field label={t.orTypeSpecs}>
          <textarea style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }}
            value={form.specifications} onChange={e => setForm({ ...form, specifications: e.target.value })} />
        </Field>

        {/* Trade-specific scopes — optional break-out when bidding multiple trades */}
        <TradeScopesEditor t={t}
          tradeScopes={form.tradeScopes}
          setTradeScopes={ts => setForm({ ...form, tradeScopes: ts })} />

        <Field label={t.notes}>
          <textarea style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }}
            value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
        </Field>

        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <Btn size="lg" icon={Check} onClick={save}>{t.save}</Btn>
          <Btn variant="ghost" size="lg" onClick={() => setView('jobs')}>{t.cancel}</Btn>
        </div>
      </Card>
    </div>
  );
}

/* ============================================================
   MY BIDS (sub view)
   ============================================================ */
function MyBids({ t, bids, jobs, user, onOpen }) {
  const myBids = bids.filter(b => b.userId === user.id);
  if (myBids.length === 0) {
    return <EmptyState icon={FileText} message={t.noBidsYet} />;
  }
  return (
    <div>
      <SectionHeader icon={FileText} title={t.myBids} count={myBids.length} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {myBids.map(b => {
          const job = jobs.find(j => j.id === b.jobId);
          if (!job) return null;
          return (
            <Card key={b.id} hover onClick={() => onOpen(job)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600, marginBottom: 4 }}>
                    {job.title}
                  </div>
                  <div style={{ fontSize: 13, color: styles.text2 }}>
                    {job.address && <>{job.address} • </>}
                    {t === T.es ? 'Enviada' : 'Submitted'} {new Date(b.submittedAt).toLocaleDateString(dloc())}
                    {b.partial ? <span data-mybids-partial={b.id} style={{ color: styles.green, fontWeight: 700 }}> • {t === T.es ? 'Aceptada en parte' : 'Partly accepted'}: ${(Number(b.acceptedAmount) || 0).toLocaleString()}</span> : b.accepted ? <span style={{ color: styles.green, fontWeight: 700 }}> • ✓ {t.accepted}</span> : null}
                  </div>
                </div>
                <div style={{
                  fontFamily: styles.fontDisplay, fontSize: 24, fontWeight: 700, color: styles.accent,
                }}>{bpPriced(b) ? '$' + Number(b.amount).toLocaleString() : <BpSeePdf b={b} style={{ fontSize: 16 }} />}</div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}


/* ============================================================
   patch SUPPLIER — suppliers (materials): their quote form, their quotes, their POs / bills; the admin's quotes card and list
   ============================================================ */
const usd2 = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function SupplierQuoteForm({ t, job, user, mquotes, setMquotes, showToast }) {
  const mine = (mquotes || []).find(q => q.jobId === job.id && q.userId === user.id);
  const blank = () => ({ id: newId('l'), desc: '', spec: '', qty: '', unit: '', unitPrice: '' });
  const [lines, setLines] = useState(() => mine && mine.lines && mine.lines.length ? mine.lines.map(l => ({ ...l, spec: l.spec || '', qty: String(l.qty), unitPrice: String(l.unitPrice) })) : [blank()]);
  const [docs, setDocs] = useState(() => (mine && mine.docs) || []);   /* patch BIDSITE3 D: their own files, specs and quotes */
  const [f, setF] = useState(() => ({ leadTime: (mine && mine.leadTime) || '', validUntil: (mine && mine.validUntil) || '', notes: (mine && mine.notes) || '', tax: mine && mine.tax ? String(mine.tax) : '', freight: mine && mine.freight ? String(mine.freight) : '' }));
  const decided = mine && mine.status && mine.status !== 'submitted';
  const open = job.quotable !== false && !decided;
  const n = v => Number(String(v).replace(/[^0-9.\-]/g, '')) || 0;
  const sub = lines.reduce((a, l) => a + n(l.qty) * n(l.unitPrice), 0);
  const total = sub + n(f.tax) + n(f.freight);
  const setL = (id, k, v) => setLines(ls => ls.map(l => l.id === id ? { ...l, [k]: v } : l));
  const [mqBusy, setMqBusy] = useState(false);
  async function send() {   /* patch BIDSITEOK: saved first, then "sent" (a refused save is said, nothing typed is lost) */
    if (mqBusy) return;
    const ok = lines.filter(l => String(l.desc).trim());
    if (!ok.length) { showToast(t.mqNeedLine, 'error'); return; }
    const now = new Date().toISOString();
    const q = { ...(mine || {}), id: mine ? mine.id : newId('mq'), jobId: job.id, userId: user.id, userCompany: user.company, userName: user.name,
      docs: docs,
      lines: ok.map(l => ({ id: l.id, desc: String(l.desc).trim(), spec: String(l.spec || '').trim(), qty: n(l.qty), unit: String(l.unit || '').trim(), unitPrice: n(l.unitPrice), total: Math.round(n(l.qty) * n(l.unitPrice) * 100) / 100 })),
      subtotal: Math.round(sub * 100) / 100, tax: n(f.tax), freight: n(f.freight), total: Math.round(total * 100) / 100,
      leadTime: f.leadTime, validUntil: f.validUntil, notes: f.notes, status: 'submitted', submittedAt: (mine && mine.submittedAt) || now, updatedAt: now };
    const next = [...(mquotes || []).filter(x => x.id !== q.id), q];
    setMqBusy(true);
    const saved = await sset('mquotes', next);
    setMqBusy(false);
    if (!saved) return;   /* the save's own message is shown */
    setMquotes(next);
    showToast(t.mqSent);
  }
  const cell = { ...inputStyle, padding: '7px 8px', fontSize: 13, marginBottom: 0 };
  return (
    <Card data-mq-form="1">
      <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}><Send size={18} /> {mine ? t.mqTitle : t.mqEnter}</h3>
      {mine && <div data-mq-status={mine.status || 'submitted'} style={{ fontSize: 12, fontWeight: 700, marginBottom: 10, color: mine.status === 'accepted' || mine.status === 'partial' ? styles.green : mine.status === 'declined' ? styles.red : styles.text2 }}>
        {(t.mqStatus || {})[mine.status || 'submitted']}{mine.status === 'partial' && mine.accept ? ' (' + mine.accept.accepted + '/' + mine.accept.of + ' · ' + usd2(mine.acceptedTotal) + ')' : ''}{mine.gcNote ? ' — ' + mine.gcNote : ''}</div>}
      {mine && mine.accept && mine.accept.state !== 'open' && <BmPartsList rec={mine} />}
      {!open && !mine && <div style={{ fontSize: 13, color: styles.text2 }}>{t.mqClosed}</div>}
      {(open || mine) && <>
        <div style={{ display: 'grid', gap: 6 }}>
          {lines.map((l, i) => (
            <div key={l.id} data-mq-line={i} style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 4, paddingBottom: 6, borderBottom: `1px dashed ${styles.border}` }}>
              <input style={cell} disabled={!open} data-mq="desc" placeholder={t.mqDesc} value={l.desc} onChange={e => setL(l.id, 'desc', e.target.value)} />
              <input style={cell} disabled={!open} data-mq="spec" placeholder={t.specL} value={l.spec || ''} onChange={e => setL(l.id, 'spec', e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.3fr auto', gap: 4, alignItems: 'center' }}>
                <input style={cell} disabled={!open} data-mq="qty" inputMode="decimal" placeholder={t.mqQty} value={l.qty} onChange={e => setL(l.id, 'qty', e.target.value)} />
                <input style={cell} disabled={!open} data-mq="unit" placeholder={t.mqUnit} value={l.unit} onChange={e => setL(l.id, 'unit', e.target.value)} />
                <input style={cell} disabled={!open} data-mq="price" inputMode="decimal" placeholder={t.mqPrice} value={l.unitPrice} onChange={e => setL(l.id, 'unitPrice', e.target.value)} />
                {open && lines.length > 1 ? <button type="button" aria-label="Remove" onClick={() => setLines(ls => ls.filter(x => x.id !== l.id))} style={{ border: 'none', background: 'transparent', color: styles.red, cursor: 'pointer' }}><X size={14} /></button> : <span />}
              </div>
            </div>
          ))}
        </div>
        {open && <button type="button" data-mq="add" onClick={() => setLines(ls => [...ls, blank()])} style={{ border: 'none', background: 'transparent', color: styles.accentDk || styles.accent, fontWeight: 700, cursor: 'pointer', padding: '8px 0' }}>{t.mqAddLine}</button>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6 }}>
          <label style={{ fontSize: 11, color: styles.text2 }}>{t.mqTax}<input style={cell} disabled={!open} data-mq="tax" inputMode="decimal" value={f.tax} onChange={e => setF({ ...f, tax: e.target.value })} /></label>
          <label style={{ fontSize: 11, color: styles.text2 }}>{t.mqFreight}<input style={cell} disabled={!open} data-mq="freight" inputMode="decimal" value={f.freight} onChange={e => setF({ ...f, freight: e.target.value })} /></label>
          <label style={{ fontSize: 11, color: styles.text2 }}>{t.mqLead}<input style={cell} disabled={!open} data-mq="lead" value={f.leadTime} placeholder="e.g. 3 weeks" onChange={e => setF({ ...f, leadTime: e.target.value })} /></label>
          <label style={{ fontSize: 11, color: styles.text2 }}>{t.mqValid}<input style={cell} disabled={!open} type="date" data-mq="valid" value={f.validUntil} onChange={e => setF({ ...f, validUntil: e.target.value })} /></label>
        </div>
        <label style={{ fontSize: 11, color: styles.text2, display: 'block', marginTop: 6 }}>{t.mqNotes}<textarea style={{ ...cell, minHeight: 60 }} disabled={!open} data-mq="notes" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
        <div data-mq-docs="1" style={{ marginTop: 8 }}>{open ? <AttachmentList t={t} label={t.mqDocs} hint={t.mqDocsHint} docs={docs} setDocs={setDocs} accept={ACCEPT_ALL} showToast={showToast} />
          : docs.length ? <div style={{ fontSize: 12 }}>{docs.map(d => <div key={d.id || d.name}>📎 {d.name}</div>)}</div> : null}</div>
        <div data-mq-total="1" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16, margin: '10px 0' }}><span>{t.mqTotal}</span><span>{usd2(total)}</span></div>
        {open && <Btn icon={Send} data-mq-send="1" disabled={mqBusy} onClick={send} style={{ width: '100%' }}>{mine ? t.mqUpdate : t.mqSubmit}</Btn>}
      </>}
    </Card>
  );
}
function MaterialQuotesAdmin({ t, job, mquotes, setMquotes, showToast }) {
  const qs = (mquotes || []).filter(q => onBidJob(q, job)).sort((a, b) => (Number(a.total) || 0) - (Number(b.total) || 0));
  const [openId, setOpenId] = useState(null);
  /* patch BIDMANUAL: Accept → the inline part picker; Decline with a reason; ＋ Add a quote we got outside the portal; who may (bid-perm) */
  const [pick, setPick] = useState(null);
  const [decl, setDecl] = useState(null);
  const [add, setAdd] = useState(false);
  const [note, setNote] = useState({});
  const [can, setCan] = useState(true);
  useEffect(() => { let on = true; api('bid-perm', { jobId: job.id }).then(r => { if (on) setCan(!!r.can); }).catch(() => {}); return () => { on = false; }; }, [job.id]);
  const put = rec => setMquotes(list => (list || []).some(x => x.id === rec.id) ? list.map(x => x.id === rec.id ? rec : x) : [...(list || []), rec]);
  function done(q, r) { if (r && r.record) put(r.record); setPick(null); setDecl(null); setNote(n => ({ ...n, [q.id]: bmNote(r) })); showToast((r && r.summary && r.summary.label) || 'Saved'); }
  async function act(q, body) { try { done(q, await api('bid-parts', { kind: 'mquotes', id: q.id, ...body })); } catch (e) { setNote(n => ({ ...n, [q.id]: e.message || Ls('Not saved', 'No se guardó') })); showToast(e.message || Ls('Not saved', 'No se guardó'), 'error'); } }
  return (
    <Card style={{ marginBottom: 16 }} data-mq-admin="1">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h3 style={sectionTitleStyle}><Building2 size={18} /> {t.mqAdminTitle} ({qs.length})</h3>
        {can && !add && <Btn size="sm" variant="ghost" data-bm-addbtn="mquotes" onClick={() => setAdd(true)}>{Ls('＋ Add a bid we got outside the portal', '＋ Agregar una oferta recibida fuera del portal')}</Btn>}
      </div>
      {add && <BmAddForm kind="mquotes" job={job} showToast={showToast} onCancel={() => setAdd(false)} onSaved={r => { if (r.record) put(r.record); setAdd(false); if (r.record) setNote(n => ({ ...n, [r.record.id]: bmNote(r) })); showToast(Ls('Quote saved', 'Cotización guardada')); }} />}
      {!qs.length ? <div style={{ fontSize: 13, color: styles.text2 }}>{t.mqNone}</div> : qs.map(q => {
        const st = q.status || 'submitted', lab = bmLabel(q), ps = (q.accept && q.accept.parts) || [], psBy = {}; ps.forEach(p => { psBy[p.key] = p; });
        return (
        <div key={q.id} data-mq-row={q.id} data-mq-st={st} style={{ border: `1px solid ${st === 'partial' ? '#86EFAC' : styles.border}`, borderRadius: 8, padding: 10, marginBottom: 8, background: styles.cream }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ cursor: 'pointer' }} onClick={() => setOpenId(openId === q.id ? null : q.id)}>
              <BidSrc b={q} job={job} />   {/* patch BIDSHOW */}
              <div style={{ fontWeight: 700 }}>{q.userCompany} <span style={{ fontWeight: 400, color: styles.text2, fontSize: 12 }}>· {q.userName}{q.leadTime ? ' · ' + t.mqLead + ': ' + q.leadTime : ''}{q.validUntil ? ' · ' + t.mqValid + ' ' + q.validUntil : ''}</span></div>
              <div data-mq-label={q.id} style={{ fontSize: 12, color: st === 'accepted' || st === 'partial' ? styles.green : st === 'declined' ? styles.red : styles.text2, fontWeight: 700 }}>{lab || (t.mqStatus || {})[st]} · {(q.lines || []).length} line(s)</div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <b style={{ fontSize: 16 }}>{st === 'partial' ? <span data-mq-acctotal={q.id}>{usd2(q.acceptedTotal)} <span style={{ fontWeight: 400, fontSize: 12, color: styles.text2 }}>of {usd2(q.total)}</span></span> : usd2(q.total)}</b>
              {can && (st === 'submitted' ? <>
                <Btn size="sm" variant="success" data-mq-accept={q.id} onClick={() => { setDecl(null); if (bmMulti(q)) setPick(pick === q.id ? null : q.id); else act(q, { accept: '*' }); }}>{t.mqAccept}</Btn>
                <Btn size="sm" variant="ghost" data-mq-decline={q.id} onClick={() => { setPick(null); setDecl(decl === q.id ? null : q.id); }}>{t.mqDecline}</Btn>
              </> : <>
                {st === 'partial' && <Btn size="sm" variant="success" data-mq-more={q.id} onClick={() => setPick(pick === q.id ? null : q.id)}>{Ls('Accept more / change', 'Aceptar más / cambiar')}</Btn>}
                <Btn size="sm" variant="ghost" data-mq-undo={q.id} onClick={() => act(q, { reopen: '*' })}>{t.mqReopen}</Btn>
              </>)}
            </div>
          </div>
          <BmManualTag kind="mquotes" rec={q} onRecord={put} />
          {pick === q.id && <BmPicker kind="mquotes" rec={q} onCancel={() => setPick(null)} onDone={r => done(q, r)} />}
          {decl === q.id && <BmDecline kind="mquotes" rec={q} onCancel={() => setDecl(null)} onDone={r => done(q, r)} />}
          {note[q.id] && <div data-bm-note={q.id} style={{ fontSize: 12, color: styles.text2, marginTop: 6 }}>{note[q.id]}</div>}
          {(openId === q.id || st === 'partial') && (
            <table style={{ width: '100%', fontSize: 12, marginTop: 8, borderCollapse: 'collapse' }}>
              <tbody>
                {(q.lines || []).map((l, i) => { const p = psBy['l:' + (l.id || String(i + 1))]; return <tr key={l.id || i} data-mq-line-state={p ? p.state : 'open'}><td style={{ padding: '3px 4px', color: p && p.state === 'declined' ? styles.text3 : undefined }}>{p && p.state === 'accepted' ? <b style={{ color: styles.green }}>✓ </b> : p && p.state === 'declined' ? <b style={{ color: styles.red }}>✕ </b> : null}{l.desc}{l.spec ? <span style={{ color: styles.text2 }}> · {l.spec}</span> : null}{p && p.reason ? <span style={{ color: styles.text2 }}> — {p.reason}</span> : null}</td><td style={{ textAlign: 'right' }}>{l.qty} {l.unit}</td><td style={{ textAlign: 'right' }}>{usd2(l.unitPrice)}</td><td style={{ textAlign: 'right', fontWeight: 700 }}>{usd2(l.total)}</td></tr>; })}
                {Number(q.tax) > 0 && <tr><td colSpan={3}>{t.mqTax}</td><td style={{ textAlign: 'right' }}>{usd2(q.tax)}</td></tr>}
                {Number(q.freight) > 0 && <tr><td colSpan={3}>{t.mqFreight}</td><td style={{ textAlign: 'right' }}>{usd2(q.freight)}</td></tr>}
              </tbody>
            </table>
          )}
          {openId === q.id && q.notes && <div style={{ fontSize: 12, marginTop: 6, whiteSpace: 'pre-wrap' }}>{q.notes}</div>}
          {openId === q.id && (q.inclusions || q.exclusions) && <div style={{ fontSize: 12, marginTop: 6 }}>{q.inclusions ? <div><b>{Ls('Included:', 'Incluye:')}</b> {q.inclusions}</div> : null}{q.exclusions ? <div><b>{Ls('Excluded:', 'Excluye:')}</b> {q.exclusions}</div> : null}</div>}
          {(q.docs || []).length > 0 && <div data-mq-files={q.id} style={{ fontSize: 12, marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>{q.docs.map(d => <a key={d.id || d.name} href="#" onClick={e => { e.preventDefault(); openFile(d.dataUrl, d.name); }} style={{ color: styles.accentDk || styles.accent }}>📎 {d.name}</a>)}</div>}
        </div>); })}
    </Card>
  );
}
/* ============================================================
   patch BIDMANUAL (owner 12/1) — accept PART of a bid / quote (inline picker, no popups) and bids we got outside the portal
   "if they send in multiple quotes be able to accept some part of the quote and not all when we accept, also be able to manually
   add bids here we got off portal … if they aren't in the portal then send invite to email to sign up in portal"
   The parts, the decision, the e-mails, the PO and the invite are the server's (subportal.js bid-parts / bid-manual / bid-invite,
   _lib/bidparts.js); this only shows them and asks.
   ============================================================ */
const bmUsd = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bmNum = v => Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')) || 0;
const BM_STATE = { accepted: { c: '#15803D', l: '✓ Accepted' }, declined: { c: '#B91C1C', l: '✕ Declined' }, open: { c: '#64748B', l: 'Open' } };
/* more than one part to pick from? (several priced lines, or several files) */
function bmMulti(r) {
  if (r && r.accept && Array.isArray(r.accept.parts)) return r.accept.parts.length > 1;
  const priced = (r.lines || []).filter(l => l && (Number(l.total) || Number(l.amount) || Number(l.unitPrice)));
  return priced.length > 1 || (!priced.length && (r.docs || []).length > 1) || (priced.length === 1 && Number(r.amount) > (Number(priced[0].total) || Number(priced[0].amount) || 0) + 0.009);
}
/* the status line a person reads: "Partly accepted (2 of 3 · $X of $Y)" */
function bmLabel(r) { return r && r.accept && r.accept.state && r.accept.state !== 'open' ? r.accept.label : ''; }
function BmPartsList({ rec }) {
  const ps = (rec && rec.accept && rec.accept.parts) || [];
  if (!ps.length || !rec.accept || rec.accept.state === 'open' && !ps.some(p => p.state !== 'open')) return null;
  return (
    <div data-bm-parts={rec.id} style={{ marginTop: 6, fontSize: 12, display: 'grid', gap: 2 }}>
      {ps.map(p => <div key={p.key} data-bm-part={p.key} data-bm-state={p.state} style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <span style={{ color: BM_STATE[p.state].c, fontWeight: 600 }}>{p.state === 'accepted' ? '✓' : p.state === 'declined' ? '✕' : '○'} {p.label}{p.reason ? <span style={{ color: styles.text2, fontWeight: 400 }}> — {p.reason}</span> : null}</span>
        <span>{p.amount != null ? bmUsd(p.amount) : '—'}</span></div>)}
    </div>
  );
}
/* the inline picker: each part with qty / unit / price and a checkbox; the rest open or declined with a reason */
function BmPicker({ kind, rec, onDone, onCancel }) {
  const [parts, setParts] = useState(null);
  const [sel, setSel] = useState({});
  const [amt, setAmt] = useState({});
  const [rest, setRest] = useState('open');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    api('bid-parts', { kind, id: rec.id, preview: true }).then(r => {
      if (!on) return;
      const ps = r.parts || [], s0 = {}, a0 = {};
      ps.forEach(p => { if (p.state === 'accepted') s0[p.key] = true; if (p.kind === 'file' && p.amount != null) a0[p.key] = String(p.amount); });
      setParts(ps); setSel(s0); setAmt(a0);
    }).catch(e => { if (on) setErr(e.message || Ls('Could not load the parts.', 'No se pudieron cargar las partes.')); });
    return () => { on = false; };
  }, [rec.id]);
  const picked = (parts || []).filter(p => sel[p.key]);
  const sum = picked.reduce((a, p) => a + (p.kind === 'file' ? bmNum(amt[p.key]) : (Number(p.amount) || 0)), 0);
  async function go() {
    setErr('');
    const accept = picked.map(p => p.key);
    const decline = rest === 'decline' ? parts.filter(p => !sel[p.key] && p.state !== 'declined').map(p => p.key) : [];
    const reopen = rest === 'open' ? parts.filter(p => !sel[p.key] && p.state === 'accepted').map(p => p.key) : [];
    if (!accept.length && !decline.length && !reopen.length) { setErr(Ls('Tick at least one part to accept.', 'Marque al menos una parte para aceptar.')); return; }
    if (decline.length && !reason.trim()) { setErr(Ls('Say why the rest is declined.', 'Diga por qué se rechaza el resto.')); return; }
    const missing = picked.find(p => p.kind === 'file' && !(bmNum(amt[p.key]) > 0));
    if (missing) { setErr(Ls('Enter the amount for "', 'Escriba el monto de "') + missing.label + '".'); return; }
    const amounts = {}; picked.forEach(p => { if (p.kind === 'file') amounts[p.key] = bmNum(amt[p.key]); });
    setBusy(true);
    try { onDone(await api('bid-parts', { kind, id: rec.id, accept, decline, reopen, amounts, reason: reason.trim() })); }
    catch (e) { setErr(e.message || Ls('Not saved.', 'No se guardó.')); }
    setBusy(false);
  }
  const cell = { ...inputStyle, padding: '6px 8px', fontSize: 13, marginBottom: 0 };
  return (
    <div data-bm-picker={rec.id} style={{ marginTop: 10, border: `2px solid ${styles.green}`, borderRadius: 10, padding: 12, background: '#fff' }}>
      <div style={{ fontWeight: 700, marginBottom: 2 }}>Accept which parts?</div>
      <div style={{ fontSize: 12, color: styles.text2, marginBottom: 8 }}>Tick what you accept. The rest stays open (accept it later) or is declined with a reason.
        {parts && parts.length > 1 && <button type="button" data-bm-all="1" onClick={() => { const a = {}; parts.forEach(p => { a[p.key] = true; }); setSel(a); }} style={{ marginLeft: 8, border: 'none', background: 'transparent', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{Ls('Tick all', 'Marcar todo')}</button>}</div>
      {!parts ? <div style={{ fontSize: 13 }}>{err || Ls('Loading the parts…', 'Cargando las partes…')}</div> : <>
        <div style={{ display: 'grid', gap: 4 }}>
          {parts.map(p => (
            <label key={p.key} data-bm-row={p.key} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', gap: 8, alignItems: 'center', padding: '6px 4px', borderBottom: `1px dashed ${styles.border}`, cursor: 'pointer' }}>
              <input type="checkbox" data-bm-check={p.key} checked={!!sel[p.key]} onChange={e => setSel({ ...sel, [p.key]: e.target.checked })} />
              <span style={{ fontSize: 13 }}>
                <b>{p.kind === 'file' ? '📎 ' : ''}{p.label}</b>
                {p.qty != null ? <span style={{ color: styles.text2 }}> · {p.qty} {p.unit}{p.price != null ? ' × ' + bmUsd(p.price) : ''}</span> : null}
                {p.state !== 'open' ? <span style={{ marginLeft: 6, fontSize: 11, color: BM_STATE[p.state].c, fontWeight: 700 }}>{BM_STATE[p.state].l}</span> : null}
              </span>
              {p.kind === 'file'
                ? <input style={{ ...cell, width: 120 }} inputMode="decimal" data-bm-amount={p.key} placeholder="$ this part" value={amt[p.key] || ''} onClick={e => e.preventDefault()} onChange={e => setAmt({ ...amt, [p.key]: e.target.value })} />
                : <b style={{ fontSize: 13 }}>{bmUsd(p.amount)}</b>}
            </label>))}
        </div>
        {parts.some(p => p.kind === 'file') && <div style={{ fontSize: 11, color: styles.text2, marginTop: 4 }}>{Ls('These files have no itemized prices — enter the amount of each part you accept (from its PDF).', 'Estos archivos no tienen precios por partida — escriba el monto de cada parte que acepta (de su PDF).')}</div>}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '10px 0 6px', fontSize: 13 }}>
          <b>{Ls('The rest:', 'El resto:')}</b>
          <label style={{ cursor: 'pointer' }}><input type="radio" name={'bmrest' + rec.id} data-bm-rest="open" checked={rest === 'open'} onChange={() => setRest('open')} /> {Ls('Leave open — accept later', 'Dejar abierto — aceptar después')}</label>
          <label style={{ cursor: 'pointer' }}><input type="radio" name={'bmrest' + rec.id} data-bm-rest="decline" checked={rest === 'decline'} onChange={() => setRest('decline')} /> {Ls('Decline with a reason', 'Rechazar con un motivo')}</label>
        </div>
        {rest === 'decline' && <input style={cell} data-bm-reason="1" placeholder="Why (kept with the bid; the sender sees it)" value={reason} onChange={e => setReason(e.target.value)} />}
        {kind === 'mquotes' && <div style={{ fontSize: 11, color: styles.text2, marginTop: 6 }}>{Ls('Tax and freight follow the accepted lines (prorated). The accepted lines go on a draft PO for the CRM job.', 'El impuesto y el flete siguen a las líneas aceptadas (prorrateados). Las líneas aceptadas van a una OC borrador del trabajo del CRM.')}</div>}
        {err && <div data-bm-err="1" style={{ color: styles.red, fontSize: 12, marginTop: 6 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
          <Btn size="sm" variant="success" icon={Check} disabled={busy} data-bm-go="1" onClick={go}>{busy ? 'Saving…' : 'Accept ' + picked.length + ' selected (' + bmUsd(sum) + ')'}</Btn>
          <Btn size="sm" variant="ghost" onClick={onCancel}>{Ls('Cancel', 'Cancelar')}</Btn>
        </div>
      </>}
    </div>
  );
}
/* Decline the whole bid / quote — inline, with a reason */
function BmDecline({ kind, rec, onDone, onCancel }) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    if (!reason.trim()) { setErr(Ls('Say why (kept with the bid).', 'Diga por qué (se guarda con la oferta).')); return; }
    setBusy(true);
    try { onDone(await api('bid-parts', { kind, id: rec.id, decline: '*', reason: reason.trim() })); } catch (e) { setErr(e.message || Ls('Not saved.', 'No se guardó.')); }
    setBusy(false);
  }
  return (
    <div data-bm-decline={rec.id} style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <input style={{ ...inputStyle, padding: '6px 8px', fontSize: 13, marginBottom: 0, flex: '1 1 220px' }} data-bm-decline-reason="1" placeholder="Why declined (kept with the bid)" value={reason} onChange={e => setReason(e.target.value)} />
      <Btn size="sm" variant="danger" disabled={busy} onClick={go}>{Ls('Decline', 'Rechazar')}</Btn>
      <Btn size="sm" variant="ghost" onClick={onCancel}>{Ls('Cancel', 'Cancelar')}</Btn>
      {err && <span style={{ color: styles.red, fontSize: 12 }}>{err}</span>}
    </div>
  );
}
/* "entered by GrayCo (not from portal)" + the invite to the portal */
function BmManualTag({ kind, rec, onRecord }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!rec || rec.source !== 'manual') return null;
  const inv = rec.invite || null;
  async function invite() {
    setBusy(true); setMsg('');
    try { const r = await api('bid-invite', { kind, id: rec.id }); if (r.record) onRecord(r.record); setMsg(bmInviteText(r.invite)); }
    catch (e) { setMsg(e.message || Ls('Not sent.', 'No se envió.')); }
    setBusy(false);
  }
  const by = rec.enteredBy && (rec.enteredBy.name || rec.enteredBy.email);
  return (
    <div data-bm-manual={rec.id} style={{ marginTop: 6, fontSize: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', borderRadius: 999, padding: '2px 9px', fontWeight: 700 }}>{Ls('✍ Entered by GrayCo (not from portal)', '✍ Ingresada por GrayCo (no desde el portal)')}</span>
      <span style={{ color: styles.text2 }}>{by ? by + ' · ' : ''}received {rec.receivedAt || ''}{rec.receivedVia ? ' by ' + rec.receivedVia : ''}</span>
      {rec.userId ? <span data-bm-onportal="1" style={{ color: styles.green, fontWeight: 600 }}>{Ls('✓ On the GrayCo portal — it is on their account', '✓ En el portal de GrayCo — está en su cuenta')}</span>
        : <span data-bm-notportal="1" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <span style={{ color: '#B45309', fontWeight: 600 }}>{Ls('Not on the GrayCo portal', 'No está en el portal de GrayCo')}</span>
          <Btn size="sm" variant="ghost" disabled={busy || !(rec.contactEmail || rec.userEmail)} data-bm-invite={rec.id} onClick={invite}>{Ls('📨 Invite to sign up', '📨 Invitar a registrarse')}</Btn>
        </span>}
      {(msg || (inv && !rec.userId)) && <span data-bm-invite-state={inv ? inv.state : ''} style={{ color: inv && inv.state === 'sent' ? styles.green : '#B45309' }}>{msg || bmInviteText(inv)}</span>}
    </div>
  );
}
function bmInviteText(i) {
  if (!i) return '';
  if (i.state === 'sent') return Ls('📨 Invite sent to ', '📨 Invitación enviada a ') + (i.to || Ls('them', 'ellos')) + (i.at ? ' · ' + new Date(i.at).toLocaleDateString(dloc()) : '');
  return i.why || i.state;
}
/* ＋ Add a bid we got outside the portal */
function BmAddForm({ kind, job, onSaved, onCancel, showToast }) {
  const [f, setF] = useState({ company: '', contact: '', email: '', phone: '', trade: '', amount: '', inclusions: '', exclusions: '', validUntil: '', leadTime: '', receivedAt: new Date().toISOString().slice(0, 10), via: 'email', notes: '' });
  const [lines, setLines] = useState([]);
  const [docs, setDocs] = useState([]);
  const [acct, setAcct] = useState(null);
  const [invite, setInvite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [trades, setTrades] = useState(['Plumbing', 'HVAC', 'Electrical', 'Roofing', 'Framing', 'Drywall', 'Painting', 'Flooring', 'Concrete', 'Siding', 'Windows & doors', 'Other']);
  useEffect(() => { api('bid-perm', { jobId: job.id }).then(r => { if (r.trades && r.trades.length) setTrades(r.trades); }).catch(() => {}); }, [job.id]);
  async function check(next) {
    const x = next || f;
    if (!x.email.trim() && !x.company.trim()) { setAcct(null); return; }
    try { setAcct(await api('bid-acct', { email: x.email.trim(), company: x.company.trim(), phone: x.phone.trim() })); } catch (e) { setAcct(null); }
  }
  const set = (k, v) => setF({ ...f, [k]: v });
  const lineSum = lines.reduce((a, l) => a + bmNum(l.qty || 1) * bmNum(l.unitPrice), 0);
  async function save() {
    setErr('');
    if (!f.company.trim()) { setErr(Ls('Enter the company.', 'Escriba la compañía.')); return; }
    if (!(bmNum(f.amount) > 0) && !lineSum) { setErr(Ls('Enter the amount (or its lines).', 'Escriba el monto (o sus líneas).')); return; }
    setBusy(true);
    try {
      const up = [];
      for (const d of docs) up.push(d.dataUrl && String(d.dataUrl).startsWith('data:') ? { id: d.id, name: d.name, type: d.type, size: d.size, fileRef: await uploadDataUrl(d.dataUrl, d.name) } : d);
      const r = await api('bid-manual', { kind, jobId: job.id, ...f, amount: f.amount ? bmNum(f.amount) : '', lines: lines.filter(l => String(l.desc).trim()).map(l => ({ desc: l.desc, qty: bmNum(l.qty || 1), unit: l.unit, unitPrice: bmNum(l.unitPrice) })), docs: up, invite: !!invite });
      onSaved(r);
    } catch (e) { setErr(e.message || Ls('Not saved.', 'No se guardó.')); }
    setBusy(false);
  }
  const cell = { ...inputStyle, padding: '8px 10px', fontSize: 13, marginBottom: 0 };
  const lab = { fontSize: 11, color: styles.text2, fontWeight: 600, display: 'grid', gap: 3 };
  const showInvite = acct && !acct.onPortal && !acct.customer && /@/.test(f.email);
  return (
    <div data-bm-add={kind} style={{ border: `2px solid ${styles.accent}`, borderRadius: 10, padding: 14, margin: '8px 0 14px', background: '#FFFDF5' }}>
      <div style={{ fontWeight: 700, marginBottom: 2 }}>{kind === 'mquotes' ? Ls('Add a material quote we got outside the portal', 'Agregar una cotización de materiales recibida fuera del portal') : Ls('Add a bid we got outside the portal', 'Agregar una oferta recibida fuera del portal')}</div>
      <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10 }}>It is kept with the portal {kind === 'mquotes' ? 'quotes' : 'bids'} — it compares, accepts (in part too) and goes into the estimate the same way, tagged "entered by GrayCo".</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
        <label style={lab}>{Ls('Company *', 'Compañía *')}<input style={cell} data-bm-f="company" value={f.company} onChange={e => set('company', e.target.value)} onBlur={() => check()} /></label>
        <label style={lab}>{Ls('Contact name', 'Nombre del contacto')}<input style={cell} data-bm-f="contact" value={f.contact} onChange={e => set('contact', e.target.value)} /></label>
        <label style={lab}>{'E-mail'}<input style={cell} data-bm-f="email" type="email" value={f.email} onChange={e => set('email', e.target.value)} onBlur={() => check()} /></label>
        <label style={lab}>{Ls('Phone', 'Teléfono')}<input style={cell} data-bm-f="phone" value={f.phone} onChange={e => set('phone', e.target.value)} onBlur={() => check()} /></label>
        <label style={lab}>{Ls('Trade', 'Oficio')}<select style={cell} data-bm-f="trade" value={f.trade} onChange={e => set('trade', e.target.value)}><option value="">{Ls('— pick —', '— elija —')}</option>{trades.map(x => <option key={x} value={x}>{x}</option>)}</select></label>
        <label style={lab}>Amount ($){lines.length ? ' — lines: ' + bmUsd(lineSum) : ''}<input style={cell} data-bm-f="amount" inputMode="decimal" value={f.amount} onChange={e => set('amount', e.target.value)} /></label>
        <label style={lab}>{Ls('Valid until', 'Válida hasta')}<input style={cell} data-bm-f="validUntil" type="date" value={f.validUntil} onChange={e => set('validUntil', e.target.value)} /></label>
        <label style={lab}>{Ls('Lead time', 'Tiempo de entrega')}<input style={cell} data-bm-f="leadTime" placeholder="e.g. 3 weeks" value={f.leadTime} onChange={e => set('leadTime', e.target.value)} /></label>
        <label style={lab}>{Ls('Received', 'Recibida')}<input style={cell} data-bm-f="receivedAt" type="date" value={f.receivedAt} onChange={e => set('receivedAt', e.target.value)} /></label>
        <label style={lab}>{Ls('How received', 'Cómo se recibió')}<select style={cell} data-bm-f="via" value={f.via} onChange={e => set('via', e.target.value)}><option value="email">{'E-mail'}</option><option value="paper">{Ls('Paper', 'Papel')}</option><option value="phone">{Ls('Phone', 'Teléfono')}</option><option value="text">{Ls('Text', 'Texto')}</option><option value="in person">{Ls('In person', 'En persona')}</option></select></label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8, marginTop: 8 }}>
        <label style={lab}>{Ls('What\'s included', 'Qué incluye')}<textarea style={{ ...cell, minHeight: 54 }} data-bm-f="inclusions" value={f.inclusions} onChange={e => set('inclusions', e.target.value)} /></label>
        <label style={lab}>{Ls('What\'s excluded', 'Qué excluye')}<textarea style={{ ...cell, minHeight: 54 }} data-bm-f="exclusions" value={f.exclusions} onChange={e => set('exclusions', e.target.value)} /></label>
      </div>
      <div style={{ marginTop: 8 }}>
        <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600 }}>{Ls('Lines (optional — so parts can be accepted)', 'Líneas (opcional — para aceptar por partes)')}</div>
        {lines.map((l, i) => (
          <div key={l.id} data-bm-line={i} style={{ display: 'grid', gridTemplateColumns: '2fr 0.7fr 0.7fr 1fr auto', gap: 4, marginTop: 4 }}>
            <input style={cell} placeholder="What" data-bm-l="desc" value={l.desc} onChange={e => setLines(ls => ls.map(x => x.id === l.id ? { ...x, desc: e.target.value } : x))} />
            <input style={cell} placeholder="Qty" inputMode="decimal" data-bm-l="qty" value={l.qty} onChange={e => setLines(ls => ls.map(x => x.id === l.id ? { ...x, qty: e.target.value } : x))} />
            <input style={cell} placeholder="Unit" data-bm-l="unit" value={l.unit} onChange={e => setLines(ls => ls.map(x => x.id === l.id ? { ...x, unit: e.target.value } : x))} />
            <input style={cell} placeholder="$ each" inputMode="decimal" data-bm-l="price" value={l.unitPrice} onChange={e => setLines(ls => ls.map(x => x.id === l.id ? { ...x, unitPrice: e.target.value } : x))} />
            <button type="button" aria-label="Remove line" onClick={() => setLines(ls => ls.filter(x => x.id !== l.id))} style={{ border: 'none', background: 'transparent', color: styles.red, cursor: 'pointer' }}><X size={14} /></button>
          </div>))}
        <button type="button" data-bm-addline="1" onClick={() => setLines(ls => [...ls, { id: newId('ml'), desc: '', qty: '1', unit: '', unitPrice: '' }])} style={{ border: 'none', background: 'transparent', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: '6px 0' }}>{Ls('＋ Add a line', '＋ Agregar una línea')}</button>
      </div>
      <AttachmentList t={{ attachDoc: Ls('Upload the bid PDF(s)', 'Subir el PDF de la oferta') }} label="The bid PDF(s)" docs={docs} setDocs={setDocs} accept={ACCEPT_ALL} showToast={showToast} />
      {acct && (acct.onPortal
        ? <div data-bm-acct="on" style={{ fontSize: 13, color: styles.green, fontWeight: 600, marginBottom: 8 }}>✓ On the GrayCo portal as {acct.company || acct.email} (matched by {acct.why}) — the bid goes on their account.</div>
        : acct.customer ? <div data-bm-acct="customer" style={{ fontSize: 13, color: styles.red, marginBottom: 8 }}>{Ls('That e-mail is a customer\'s — no portal invite goes to a customer.', 'Ese e-mail es de un cliente — a los clientes no se les invita al portal.')}</div>
        : <div data-bm-acct="off" style={{ fontSize: 13, marginBottom: 8, background: '#FFF7ED', border: '1px solid #FDBA74', borderRadius: 8, padding: '8px 10px' }}>
            <b style={{ color: '#B45309' }}>{Ls('Not on the GrayCo portal', 'No está en el portal de GrayCo')}</b>{acct.maybe ? <span style={{ color: styles.text2 }}> (maybe {acct.maybe.company}? — {acct.maybe.why})</span> : null}
            {showInvite ? <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, cursor: 'pointer' }}>
              <input type="checkbox" data-bm-invite-on="1" checked={invite} onChange={e => setInvite(e.target.checked)} />
              <span>📨 Invite to sign up — e-mail {f.email.trim()} the bid-site sign-up link for this job (their sign-up gets this {kind === 'mquotes' ? 'quote' : 'bid'})</span>
            </label> : <div style={{ fontSize: 12, color: styles.text2, marginTop: 4 }}>{Ls('Add their e-mail to invite them to sign up.', 'Agregue su e-mail para invitarlos a registrarse.')}</div>}
          </div>)}
      {err && <div data-bm-err="1" style={{ color: styles.red, fontSize: 12, marginBottom: 6 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn size="sm" icon={Check} disabled={busy} data-bm-save="1" onClick={save}>{busy ? 'Saving…' : 'Save ' + (kind === 'mquotes' ? 'quote' : 'bid')}</Btn>
        <Btn size="sm" variant="ghost" onClick={onCancel}>{Ls('Cancel', 'Cancelar')}</Btn>
      </div>
    </div>
  );
}
/* what a save / accept answered, said inline under the card (no popups) */
function bmNote(r) {
  const bits = [];
  if (r && r.summary && r.summary.label) bits.push(r.summary.label);
  if (r && r.mail) bits.push(r.mail.sent ? '✉️ the sender was e-mailed (only the accepted parts)' : r.mail.skipped ? '✉️ not e-mailed: ' + r.mail.skipped : '');
  if (r && r.po) bits.push(r.po.poNo ? (r.po.cancelled ? 'draft PO ' + r.po.poNo + ' cancelled (nothing accepted)' : r.po.locked ? 'PO ' + r.po.poNo + ': ' + r.po.why : 'draft PO ' + r.po.poNo + ' on the CRM job (' + (r.po.items || 0) + ' line(s))') : r.po.why ? 'PO: ' + r.po.why : '');
  if (r && r.invite) bits.push(bmInviteText(r.invite));
  if (r && r.account && r.account.onPortal) bits.push('on the portal as ' + (r.account.company || r.account.email));
  return bits.filter(Boolean).join(' · ');
}
/* patch BIDSITE3 E/F: what a sub sees of a job's materials — the material list (no prices), the suppliers' materials once WON or when an
   admin ticked "Show supplier materials to subs while bidding" (no supplier, no price), and "Request more materials" (item, qty, why) →
   the job's PM in the CRM (✅ Approvals); the PM's answer shows here */
function SubMaterials({ t, job, user, bids, showToast }) {
  const [reqs, setReqs] = useState(null);
  const [f, setF] = useState({ item: '', qty: '', unit: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const myBid = (bids || []).find(b => b.jobId === job.id && b.userId === user.id);
  const canReq = !!user.approved && (myBid || (job.status !== 'closed' && job.status !== 'lost'));
  useEffect(() => { let on = true; if (!user.approved) return; api('matreq', { op: 'list' }).then(r => { if (on) setReqs((r.requests || []).filter(q => q.jobId === job.id)); }).catch(() => { if (on) setReqs([]); }); return () => { on = false; }; }, [job.id]);
  async function send() {
    if (!f.item.trim() || !(Number(f.qty) > 0) || !f.reason.trim()) { showToast(t.reqItem + ', ' + t.reqQty + ', ' + t.reqReason, 'error'); return; }
    setBusy(true);
    try { const r = await api('matreq', { op: 'add', jobId: job.id, item: f.item, qty: Number(f.qty), unit: f.unit, reason: f.reason }); setReqs([r.request, ...(reqs || [])]); setF({ item: '', qty: '', unit: '', reason: '' }); showToast(t.reqSent); }
    catch (e) { showToast(e.message || Ls('Not sent', 'No se envió'), 'error'); }
    setBusy(false);
  }
  const sm = job.supplierMaterials || [];
  if (!job.materialList && !sm.length && !canReq) return null;
  const cell = { ...inputStyle, padding: '7px 8px', fontSize: 13, marginBottom: 0 };
  return (
    <Card style={{ marginBottom: 16 }} data-sub-materials="1">
      <h3 style={sectionTitleStyle}><ClipboardList size={18} /> {t.matListSub}</h3>
      {job.materialList && <div data-material-list="1" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, marginBottom: 10 }}>{job.materialList}</div>}
      {sm.length > 0 && <div data-sup-materials="1" style={{ marginBottom: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{t.supMat}</div>
        {sm.map((q, i) => <table key={i} style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse', marginBottom: 6 }}><tbody>
          {q.lines.map((l, k) => <tr key={k} style={{ borderBottom: `1px dashed ${styles.border}` }}><td style={{ padding: '3px 4px' }}>{l.desc}{l.spec ? <span style={{ color: styles.text2 }}> · {l.spec}</span> : null}</td><td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{l.qty} {l.unit}</td></tr>)}
          {q.leadTime ? <tr><td colSpan={2} style={{ color: styles.text2, padding: '3px 4px' }}>{t.mqLead}: {q.leadTime}</td></tr> : null}
        </tbody></table>)}
      </div>}
      {canReq && <div data-req-form="1" style={{ borderTop: `1px solid ${styles.border}`, paddingTop: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>🧱 {t.reqMat}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 6 }}>
          <input style={cell} data-req="item" placeholder={t.reqItem} value={f.item} onChange={e => setF({ ...f, item: e.target.value })} />
          <input style={cell} data-req="qty" inputMode="decimal" placeholder={t.reqQty} value={f.qty} onChange={e => setF({ ...f, qty: e.target.value })} />
          <input style={cell} data-req="unit" placeholder={t.reqUnit} value={f.unit} onChange={e => setF({ ...f, unit: e.target.value })} />
        </div>
        <textarea style={{ ...cell, minHeight: 50, marginTop: 6, width: '100%' }} data-req="reason" placeholder={t.reqReason} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} />
        <Btn size="sm" icon={Send} onClick={send} disabled={busy} style={{ marginTop: 6 }} data-req-send="1">{t.reqSend}</Btn>
      </div>}
      {reqs && reqs.length > 0 && <div data-req-list="1" style={{ marginTop: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 4 }}>{t.reqMine}</div>
        {reqs.map(q => <div key={q.id} data-req-row={q.id} data-req-status={q.status} style={{ fontSize: 12, padding: '5px 0', borderBottom: `1px dashed ${styles.border}` }}>
          <b>{q.qty} {q.unit} {q.item}</b> — <span style={{ color: q.status === 'approved' ? styles.green : q.status === 'declined' ? styles.red : styles.text2, fontWeight: 700 }}>{(t.reqStatus || {})[q.status] || q.status}</span>
          {q.answer && q.status !== 'pending' ? <div style={{ color: styles.text2 }}>↩ {q.answer}</div> : null}
        </div>)}
      </div>}
    </Card>
  );
}
/* patch BIDSITE3 C: Admin → 📧 Bid site e-mails — one switch per e-mail */
function BidMailPanel({ t, showToast }) {
  const [st, setSt] = useState(null);
  useEffect(() => { api('bidmail-cfg', { op: 'get' }).then(setSt).catch(e => showToast(e.message, 'error')); }, []);
  async function flip(k, v) {
    const sw = { ...(st.switches || {}), [k]: v };
    setSt({ ...st, switches: sw });
    try { const r = await api('bidmail-cfg', { op: 'set', switches: sw }); setSt(r); showToast(t.bidMailSaved); } catch (e) { showToast(e.message, 'error'); }
  }
  return (
    <div>
      <SectionHeader icon={Mail} title={t.bidMail} />
      <Card data-bidmail="1">
        <div style={{ fontSize: 13, color: styles.text2, marginBottom: 12, lineHeight: 1.5 }}>{t.bidMailHint}</div>
        {!st ? <div>…</div> : (st.list || []).map(x => (
          <label key={x.k} data-bidmail-row={x.k} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 0', borderBottom: `1px solid ${styles.border}`, cursor: 'pointer' }}>
            <input type="checkbox" data-bidmail-sw={x.k} checked={!!(st.switches || {})[x.k]} onChange={e => flip(x.k, e.target.checked)} style={{ marginTop: 3 }} />
            <span><b>{x.l}</b> <span style={{ fontSize: 11, color: (st.switches || {})[x.k] ? styles.green : styles.text2, fontWeight: 700 }}>{(st.switches || {})[x.k] ? 'ON' : 'OFF'}</span><br /><span style={{ fontSize: 12, color: styles.text2 }}>{x.d}</span></span>
          </label>
        ))}
      </Card>
    </div>
  );
}
function MyQuotes({ t, mquotes, jobs, user, onOpen }) {
  const mine = (mquotes || []).filter(q => q.userId === user.id);
  if (!mine.length) return <EmptyState icon={FileText} message={jobs.length ? t.mqNone : t.mqNoJobs} />;
  return (
    <div>
      <SectionHeader icon={FileText} title={t.myQuotes} count={mine.length} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {mine.map(q => { const job = jobs.find(j => j.id === q.jobId); return (
          <Card key={q.id} hover onClick={() => job && onOpen(job)}>
            <div data-myquote={q.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
              <div><div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600 }}>{job ? job.title : q.jobId}</div>
                <div style={{ fontSize: 13, color: styles.text2 }}>{(t.mqStatus || {})[q.status || 'submitted']}{q.status === 'partial' ? ' · ' + usd2(q.acceptedTotal) : ''} · {new Date(q.submittedAt || q.updatedAt || Date.now()).toLocaleDateString(dloc())}</div></div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 22, fontWeight: 700, color: styles.accent }}>{usd2(q.total)}</div>
            </div>
          </Card>); })}
      </div>
    </div>
  );
}
function SupplierWork({ t, user, asAdmin = false }) {
  const [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => { api('my-work', asAdmin ? { userId: user.id } : {}).then(setData).catch(e => setError(e.message)); }, [user.id]);
  if (error) return <Card><div style={{ color: styles.red }}>{error}</div></Card>;
  if (!data) return <Card><Loader2 size={18} className="spin" /></Card>;
  const day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString(dloc()) : '—';
  return (
    <div data-supplier-work="1">
      <SectionHeader icon={DollarSign} title={t.supWorkTitle} />
      {!data.linked ? <Card><div data-sw-unlinked="1" style={{ fontSize: 14, lineHeight: 1.5 }}>{t.supNotLinked}</div></Card> : <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 16 }}>
          <Card><div style={{ fontSize: 12, color: styles.text2 }}>{t.supOpen}</div><div style={{ fontSize: 22, fontWeight: 800 }}>{usd2(data.totals.open)}</div></Card>
          <Card><div style={{ fontSize: 12, color: styles.text2 }}>{t.supPaidYr}</div><div style={{ fontSize: 22, fontWeight: 800 }}>{usd2(data.totals.paidThisYear)}</div></Card>
          <Card><div style={{ fontSize: 12, color: styles.text2 }}>{t.supJobs}</div><div style={{ fontSize: 14, fontWeight: 700 }}>{data.jobs.join(' · ') || '—'}</div></Card>
        </div>
        <Card style={{ marginBottom: 16 }}>
          <h3 style={sectionTitleStyle}><FileText size={18} /> {t.supPos}</h3>
          {!data.pos.length ? <div style={{ color: styles.text2, fontSize: 13 }}>{t.supNoPos}</div> : data.pos.map(po => (
            <div key={po.id} data-sw-po={po.poNo} style={{ borderTop: `1px solid ${styles.border}`, padding: '8px 0' }}>
              <div style={{ fontWeight: 700 }}>PO {po.poNo} · {po.job} <span style={{ fontWeight: 400, color: styles.text2, fontSize: 12 }}>{po.status} · {day(po.sentAt)}</span></div>
              <div style={{ fontSize: 12, color: styles.text2 }}>{po.items.map(i => `${i.qty} ${i.unit} ${i.desc}`.trim()).join(' · ')}</div>
            </div>))}
        </Card>
        <Card>
          <h3 style={sectionTitleStyle}><DollarSign size={18} /> {t.supBills}</h3>
          {!data.bills.length ? <div style={{ color: styles.text2, fontSize: 13 }}>{t.supNoBills}</div> : data.bills.map(b => (
            <div key={b.id} data-sw-bill={b.number || b.id} style={{ borderTop: `1px solid ${styles.border}`, padding: '8px 0', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div><b>{b.number ? '#' + b.number : '—'}</b> · {b.job || '—'}{b.po ? ' · ' + Ls('PO', 'OC') + ' ' + b.po : ''}<div style={{ fontSize: 12, color: styles.text2 }}>{b.state === 'paid' ? Ls('Paid ', 'Pagada ') + day(b.paidDate) + (b.checkNo ? Ls(' · check ', ' · cheque ') + b.checkNo : '') : Ls('Open · due ', 'Abierta · vence ') + day(b.due)}</div></div>
              <b>{usd2(b.amount)}</b>
            </div>))}
        </Card>
      </>}
    </div>
  );
}
/* patch MOVESUP (owner 11/23: "be able to move people to a supplier if I click their profile, also have their profile with phone number etc
   up top where that docs button is and be able to move them to supplier there"): 👤 Profile on each approved sub / supplier card — the
   contact, phone, e-mail, company, address, trades, license, website, when they joined — and ↔ Move to supplier / back to subs (asked
   inline first; the server keeps who / when). */
function ProfileBox({ u, users, setUsers, showToast, to, fv }) {
  const [open, setOpen] = useState(false), [ask, setAsk] = useState(false);
  /* patch SUBEDIT: ✎ Edit the company and what they do */
  const [ed, setEd] = useState(null);
  function startEdit() {
    const pf = tradesPickedFrom(Array.isArray(u.trades) ? u.trades.filter(Boolean) : []);   /* patch SUBTRADES: on the master list; the rest stays typed */
    setEd({ company: u.company || '', dbaName: u.dbaName || '', name: u.name || '', contactTitle: u.contactTitle || '', phone: u.phone || '',
      businessAddress: u.businessAddress || '', businessCity: u.businessCity || '', businessState: u.businessState || '', businessZip: u.businessZip || '',
      website: u.website || '', licenseNumbers: u.licenseNumbers || u.license || '', picked: pf.picked, other: pf.other, workTypes: cleanWorkTypes(u.workTypes) });   /* patch BIDKINDS */
  }
  function saveEdit() {
    const trades = Object.keys(ed.picked).filter(k => ed.picked[k]).concat(ed.other.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 30);
    if (!ed.company.trim()) { showToast(Ls('The company name is needed.', 'Se necesita el nombre de la compañía.'), 'error'); return; }
    const patch = { company: ed.company.trim(), dbaName: ed.dbaName.trim(), name: ed.name.trim(), contactTitle: ed.contactTitle.trim(), phone: ed.phone.trim(),
      businessAddress: ed.businessAddress.trim(), businessCity: ed.businessCity.trim(), businessState: ed.businessState.trim().toUpperCase().slice(0, 2), businessZip: ed.businessZip.trim(),
      website: ed.website.trim(), licenseNumbers: ed.licenseNumbers.trim(), trades, workTypes: cleanWorkTypes(ed.workTypes) };   /* patch BIDKINDS */
    setUsers(users.map(x => x.id === u.id ? { ...x, ...patch } : x));
    setEd(null); showToast('Saved — ' + patch.company + '.');
  }
  const inp = (k, ph, w) => <input data-subedit-f={k} placeholder={ph} value={ed[k]} onChange={e => setEd({ ...ed, [k]: e.target.value })} style={{ ...inputStyle, width: w || '100%', boxSizing: 'border-box', marginBottom: 6 }} />;
  const tel = String(u.phone || '').replace(/[^\d+]/g, '');
  const addr = [u.businessAddress, [u.businessCity, u.businessState].filter(Boolean).join(', '), u.businessZip].filter(Boolean).join(' ');
  const row = (k, v) => v ? <div style={{ display: 'flex', gap: 8, fontSize: 13, padding: '3px 0' }}><span style={{ color: styles.text2, minWidth: 92 }}>{k}</span><span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{v}</span></div> : null;
  function move() {
    setUsers(users.map(x => x.id === u.id ? { ...x, role: to, _moveTo: to } : x));
    setAsk(false); setOpen(false);
    showToast(to === 'supplier' ? (u.company || u.name) + Ls(' moved to Suppliers.', ' pasó a Proveedores.') : (u.company || u.name) + Ls(' moved to Subcontractors.', ' pasó a Subcontratistas.'));
  }
  return (
    <>
      <Btn size="sm" variant="secondary" data-profile-open={u.id} onClick={() => setOpen(!open)}>👤 {open ? Ls('Hide profile', 'Ocultar perfil') : Ls('Profile', 'Perfil')}</Btn>
      {open && <div data-profile={u.id} data-profile-box={u.id} style={{ flexBasis: '100%', marginTop: 4, padding: 10, border: `1px solid ${styles.border}`, borderRadius: 8, background: styles.cream }}>
        {ed ? <div data-subedit={u.id}>
          {inp('company', Ls('Company name', 'Nombre de la compañía'))}{inp('dbaName', Ls('DBA (optional)', 'DBA (opcional)'))}
          <div style={{ display: 'flex', gap: 6 }}>{inp('name', Ls('Contact name', 'Nombre del contacto'))}{inp('contactTitle', 'Title')}</div>
          {inp('phone', Ls('Phone', 'Teléfono'))}
          {inp('businessAddress', Ls('Street address', 'Dirección'))}
          <div style={{ display: 'flex', gap: 6 }}>{inp('businessCity', 'City')}{inp('businessState', 'ST', 70)}{inp('businessZip', 'ZIP', 100)}</div>
          {inp('website', 'Website')}{inp('licenseNumbers', Ls('License number(s)', 'Número(s) de licencia'))}
          <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0' }}>{Ls('What they do', 'Qué hacen')}</div>
          <TradeChips picked={ed.picked} onChange={pk => setEd({ ...ed, picked: pk })} />
          {inp('other', 'Other trade(s) — type them, comma between')}
          <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0' }}>{Ls('Types of work', 'Tipos de trabajo')}</div>   {/* patch BIDKINDS */}
          <div style={{ marginBottom: 6 }}><WorkTypeChips dataKey={'staff-' + u.id} value={ed.workTypes} onChange={v => setEd({ ...ed, workTypes: v })} /></div>
          <div style={{ display: 'flex', gap: 6 }}><Btn size="sm" data-subedit-save={u.id} onClick={saveEdit}>{Ls('Save', 'Guardar')}</Btn><Btn size="sm" variant="ghost" onClick={() => setEd(null)}>{Ls('Cancel', 'Cancelar')}</Btn></div>
        </div> : <>
        {row('Contact', [u.name, u.contactTitle].filter(Boolean).join(' · '))}
        {row(Ls('Phone', 'Teléfono'), tel ? <a href={'tel:' + tel} style={{ color: styles.accentDk, fontWeight: 700 }}>{u.phone}</a> : '')}
        {row('E-mail', u.email ? <a href={'mailto:' + u.email} style={{ color: styles.accentDk }}>{u.email}</a> : '')}
        {row('Company', [u.company, u.dbaName && 'DBA ' + u.dbaName].filter(Boolean).join(' · '))}
        {row('Address', addr)}
        {row('Trades', (u.trades || []).join(', '))}
        {fv && <div data-profile-pref={u.id} style={{ display: 'flex', gap: 8, fontSize: 13, padding: '3px 0', alignItems: 'center' }}><span style={{ color: styles.text2, minWidth: 92 }}>{Ls('Preferred', 'Preferido')}</span><PrefStars fv={fv} u={u} showToast={showToast} labels /></div>}   {/* patch BIDKINDS: ⭐ Commercial / 🏠 Residential preferred */}
        {row(Ls('Types of work', 'Tipos de trabajo'), cleanWorkTypes(u.workTypes).length ? <WorkTypePills value={u.workTypes} /> : '')}   {/* patch BIDKINDS */}
        {row('License', u.licenseNumbers || u.license)}
        {u.role === 'sub' && row(Ls('Reminder texts', 'Textos'), <span data-profile-schedtexts={u.id}>{u.schedTextsOn === true ? Ls('📱 On — they asked for schedule reminder texts', '📱 Activado') : Ls('Off (their choice — default)', 'Apagado (predeterminado)')}</span>)}   {/* patch SCHEDPLUS: staff see the sub's own choice (only the sub changes it) */}
        {row('Website', u.website)}
        {row('Joined', u.createdAt ? new Date(u.createdAt).toLocaleDateString(dloc()) : '')}
        <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Btn size="sm" variant="secondary" data-subedit-open={u.id} onClick={startEdit}>{Ls('✎ Edit', '✎ Editar')}</Btn>
          {!ask ? <Btn size="sm" variant="ghost" data-move={to} onClick={() => setAsk(true)}>{to === 'supplier' ? Ls('🧱 Move to supplier', '🧱 Pasar a proveedor') : Ls('🔨 Move to subcontractor', '🔨 Pasar a subcontratista')}</Btn>
            : <div data-move-ask={to} style={{ fontSize: 13 }}>
                {to === 'supplier' ? Ls('Move ' + (u.company || u.name) + ' to Suppliers? They will see the jobs open for material quotes and send quotes, not labor bids.', '¿Pasar a ' + (u.company || u.name) + ' a Proveedores? Verán los trabajos abiertos para cotizar materiales y enviarán cotizaciones, no ofertas de mano de obra.') : Ls('Move ' + (u.company || u.name) + ' back to Subcontractors? They will see jobs to bid on for their trades.', '¿Regresar a ' + (u.company || u.name) + ' a Subcontratistas? Verán los trabajos para ofertar de sus oficios.')}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><Btn size="sm" data-move-yes={to} onClick={move}>{Ls('Yes, move', 'Sí, pasar')}</Btn><Btn size="sm" variant="ghost" onClick={() => setAsk(false)}>{Ls('Cancel', 'Cancelar')}</Btn></div>
              </div>}
        </div>
        </>}
      </div>}
    </>
  );
}
function ApprovedSuppliers({ t, users, setUsers, subDocs, showToast }) {
  const [spF, setSpF] = useState({ q: '', trade: '', has: false });   /* patch SUBPRICE */
  const listAll = users.filter(u => u.role === 'supplier' && u.approved), list = spFilter(listAll, spF);
  const fv = useFavs();   /* patch BIDKINDS: a supplier can be in either preferred group too (👤 Profile) */
  const [vendors, setVendors] = useState(null), [work, setWork] = useState(null);
  useEffect(() => { api('crm-vendors').then(r => setVendors(r.vendors || [])).catch(() => setVendors([])); }, []);
  function link(id, vid) { setUsers(users.map(u => u.id === id ? { ...u, crmVendorId: vid || null } : u)); showToast(vid ? Ls('Linked to the CRM vendor.', 'Vinculado al proveedor del CRM.') : Ls('CRM link removed.', 'Vínculo con el CRM quitado.')); }
  function revoke(id) { setUsers(users.map(u => u.id === id ? { ...u, approved: false } : u)); showToast(Ls('Access revoked', 'Acceso quitado')); }
  if (work) return (<div><Btn variant="ghost" size="sm" icon={ChevronLeft} onClick={() => setWork(null)} style={{ marginBottom: 20 }}>{t.back}</Btn><SupplierWork t={t} user={work} asAdmin /></div>);
  if (!listAll.length) return <EmptyState icon={Building2} message="No approved suppliers yet." />;
  return (
    <div>
      <SectionHeader icon={Building2} title={t.approvedSuppliers} count={list.length} />
      <SpStaffBar users={listAll} f={spF} setF={setSpF} />
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
        {list.map(u => {
          /* a likely match by e-mail or tax ID (last 4) — staff confirm it; never linked by itself */
          const hit = !u.crmVendorId && (vendors || []).find(v => (v.email && v.email === String(u.email || '').toLowerCase()) || (v.taxLast4 && u.einLast4 && v.taxLast4 === String(u.einLast4)));
          const w9 = ((subDocs || {})[u.id] || []).some(d => d.type === 'w9');
          return (
            <Card key={u.id}>
              <div data-supplier-card={u.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600 }}>{u.company}</div>
                <Badge color={w9 ? styles.green : styles.text2}>{w9 ? '✓ W-9' : 'No W-9'}</Badge>
              </div>
              <div style={{ fontSize: 14, marginTop: 4 }}>{u.name}</div>
              <div style={{ fontSize: 12, color: styles.text2, marginTop: 6, marginBottom: 8 }}>{u.email}{u.phone ? ' · ' + u.phone : ''}</div>
              {u.trades?.length > 0 && <div style={{ marginTop: 8, display: 'flex', gap: 4, flexWrap: 'wrap' }}>{u.trades.map(tr => <Badge key={tr} color={styles.blue}>{tradeSpell(tr)}</Badge>)}</div>}
              <SpStaffBox u={u} />   {/* patch SUBPRICE */}
              <Field label={t.crmVendor}>
                <select style={{ ...inputStyle, marginTop: 4 }} data-crm-vendor={u.id} value={u.crmVendorId || ''} onChange={e => link(u.id, e.target.value)}>
                  <option value="">{vendors === null ? Ls('Loading…', 'Cargando…') : Ls('Not linked — pick the CRM vendor', 'Sin vincular — elija el proveedor del CRM')}</option>
                  {(vendors || []).map(v => <option key={v.id} value={v.id}>{v.name}{v.cat ? ' · ' + v.cat : ''}{v.email ? ' · ' + v.email : ''}</option>)}
                </select>
              </Field>
              {hit && <div data-vendor-match={hit.id} style={{ fontSize: 12, color: styles.text2, marginTop: -8, marginBottom: 10 }}>{t.likelyMatch}: <strong>{hit.name}</strong>{' '}
                <button type="button" onClick={() => link(u.id, hit.id)} style={{ background: 'transparent', border: 'none', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{t.linkIt}</button></div>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <ProfileBox u={u} users={users} setUsers={setUsers} showToast={showToast} to="sub" fv={fv} />   {/* SUBEDIT: next to the buttons */}
                <Btn size="sm" variant="ghost" icon={DollarSign} onClick={() => setWork(u)}>{t.supPos} &amp; {t.supBills}</Btn>
                <AskBtn size="sm" variant="ghost" q={Ls('Revoke access for this supplier?', '¿Quitar el acceso a este proveedor?')} yes={Ls('Yes, revoke', 'Sí, quitar')} onYes={() => revoke(u.id)}>{Ls('Revoke', 'Quitar acceso')}</AskBtn>
              </div>
            </Card>);
        })}
      </div>
    </div>
  );
}

/* ============================================================
   ALL BIDS (admin view)
   ============================================================ */
function AllBids({ t, bids, jobs, users, onOpen }) {
  if (bids.length === 0) {
    return <EmptyState icon={ClipboardList} message={t.noBidsYet} />;
  }
  // Group by job
  const grouped = {};
  bids.forEach(b => {
    if (!grouped[b.jobId]) grouped[b.jobId] = [];
    grouped[b.jobId].push(b);
  });
  return (
    <div>
      <SectionHeader icon={ClipboardList} title={t.allBids} count={bids.length} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {Object.entries(grouped).map(([jobId, jobBids]) => {
          const job = jobs.find(j => j.id === jobId);
          if (!job) return null;
          const sorted = [...jobBids].sort((a, b) => rankAmt(a) - rankAmt(b));   /* patch BIDPDF3: no amount yet → after the priced bids */
          const low = sorted[0];
          return (
            <Card key={jobId}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 12 }}>
                <div>
                  <h3 style={{
                    fontFamily: styles.fontDisplay, fontSize: 20, fontWeight: 600,
                    margin: 0, textTransform: 'uppercase',
                  }}>{job.title}</h3>
                  <div style={{ fontSize: 13, color: styles.text2, marginTop: 4 }}>
                    {jobBids.length} {jobBids.length === 1 ? t.bid : t.bids} • Low: {bpUsd(low)} ({low.userCompany})
                  </div>
                </div>
                <Btn size="sm" variant="ghost" onClick={() => onOpen(job)}>{t.view}</Btn>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {sorted.map((b, i) => (
                  <div key={b.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 12px',
                    background: i === 0 ? '#FEF3C7' : styles.cream,
                    border: `1px solid ${i === 0 ? '#FCD34D' : styles.border}`,
                    borderRadius: 4, fontSize: 13,
                  }}>
                    <div>
                      <strong>{b.userCompany}</strong>
                      <span style={{ color: styles.text2 }}> • {b.userName}</span>
                      {i === 0 && <Badge color={styles.accent} bg="#FCD34D">{Ls('LOW', 'MÁS BAJA')}</Badge>}
                    </div>
                    <div style={{ fontWeight: 700, fontFamily: styles.fontDisplay, fontSize: 17 }}>
                      {bpPriced(b) ? '$' + Number(b.amount).toLocaleString() : <BpSeePdf b={b} />}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   PENDING SUBS (admin)
   ============================================================ */
function PendingSubs({ t, users, setUsers, subDocs, showToast }) {
  const pending = users.filter(u => (u.role === 'sub' || u.role === 'supplier') && !u.approved);   /* patch SUPPLIER: suppliers are approved here too */
  if (pending.length === 0) {
    return <EmptyState icon={UserCheck} message={t.noPending} />;
  }
  function approve(id) {
    setUsers(users.map(u => u.id === id ? { ...u, approved: true } : u));
    showToast((users.find(u => u.id === id) || {}).role === 'supplier' ? Ls('Supplier approved', 'Proveedor aprobado') : Ls('Subcontractor approved', 'Subcontratista aprobado'));
  }
  function deny(id) {
    setUsers(users.filter(u => u.id !== id));
    /* patch SUBSEC: a denied sign-up is out of BOTH sites for good (the server cuts every session / link; only an admin's Restore lets them back) */
    showToast(Ls("Removed — signed out of the bid site and GrayCo Portal; can't log back in.", 'Quitado — salió del sitio de ofertas y del GrayCo Portal; no puede volver a entrar.'));
  }
  return (
    <div>
      <SectionHeader icon={UserCheck} title={t.pendingSubs} count={pending.length} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {pending.map(u => (
          <Card key={u.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600 }}>{u.company}{u.role === 'supplier' && <span data-pending-supplier="1" style={{ marginLeft: 8 }}><Badge color={styles.accentDk || styles.accent}>🧱 {t.supplierL}</Badge></span>}</div>
                <div style={{ fontSize: 14, marginTop: 4 }}>{u.name}</div>
                {u.prevRemoved && u.prevRemoved.at && (   /* patch SUBSEC: this e-mail / phone / company was removed before — never approved by itself; only an admin approves it */
                  <div data-prev-removed={u.id} style={{ marginTop: 6, padding: '6px 10px', borderRadius: 8, background: '#fdecea', color: '#b42318', fontSize: 13, fontWeight: 600 }}>
                    ⚠ {Ls('Previously removed', 'Quitado antes')} — {String(u.prevRemoved.at).slice(0, 10)}{Array.isArray(u.prevRemoved.match) && u.prevRemoved.match.length ? ' (' + Ls('same ', 'mismo ') + u.prevRemoved.match.join(', ') + ')' : ''}
                    <div style={{ fontWeight: 400, marginTop: 2 }}>{Ls('Only an admin can approve this one.', 'Solo un administrador puede aprobarla.')}</div>
                  </div>
                )}
                <div style={{ fontSize: 13, color: styles.text2, marginTop: 6 }}>
                  <Mail size={12} style={{ verticalAlign: 'middle' }} /> {u.email}
                  {u.phone && <> • <Phone size={12} style={{ verticalAlign: 'middle' }} /> {u.phone}</>}
                </div>
                {u.trades?.length > 0 && (
                  <div style={{ marginTop: 8, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {u.trades.map(tr => <Badge key={tr} color={styles.blue}>{tradeSpell(tr)}</Badge>)}
                  </div>
                )}
                <WorkTypePills value={u.workTypes} />   {/* patch BIDKINDS */}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Btn variant="success" icon={Check} onClick={() => approve(u.id)}>{t.approve}</Btn>
                <AskBtn variant="danger" icon={X} data-deny={u.id} q={Ls('Deny this request?', '¿Rechazar esta solicitud?')} yes={Ls('Yes, deny', 'Sí, rechazar')} onYes={() => deny(u.id)}>{t.deny}</AskBtn>
              </div>
            </div>
            <PendingDocs u={u} docs={(subDocs || {})[u.id] || []} />   {/* patch SUBAPPRDOCS: 📎 every file they uploaded (in-page viewer) */}
            <PendingSaid u={u} docs={(subDocs || {})[u.id] || []} />   {/* patch SUBAPPRDOCS: 💬 every sign-up answer / note, read-only */}
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   APPROVED SUBS (admin)
   ============================================================ */
function ApprovedSubs({ t, users, setUsers, subDocs, showToast }) {
  const [spF, setSpF] = useState({ q: '', trade: '', has: false });   /* patch SUBPRICE: trade / has prices / search */
  const fv = useFavs();   /* patch SUGGESTINV: ⭐ favorites (the CRM's ⭐ Preferred flag) — star / unstar, "⭐ Favorites" shows only them */
  const [favOnly, setFavOnly] = useState('');   /* patch BIDKINDS: '' | 'commercial' | 'residential' — show only that preferred group */
  const approvedAll = users.filter(u => u.role === 'sub' && u.approved), approved = spFilter(approvedAll, spF).filter(u => !favOnly || fv.isFav(u, favOnly));
  const [viewingDocs, setViewingDocs] = useState(null);  // user whose docs we're viewing
  const [viewingWork, setViewingWork] = useState(null);  // user whose CRM work & pay we're viewing
  const [crmSubs, setCrmSubs] = useState(null);          // the CRM's subcontractor list, for linking
  useEffect(() => {
    api('crm-subs', { withPending: true }).then(r => setCrmSubs(r.subs || [])).catch(() => setCrmSubs([]));
  }, []);
  function linkCrm(id, crmSubId) {
    setUsers(users.map(u => u.id === id ? { ...u, crmSubId: crmSubId || null } : u));
    showToast(crmSubId ? Ls('Linked to the CRM record.', 'Vinculado al registro del CRM.') : Ls('CRM link removed.', 'Vínculo con el CRM quitado.'));
  }

  if (viewingWork) {
    return (
      <div>
        <Btn variant="ghost" size="sm" icon={ChevronLeft} onClick={() => setViewingWork(null)} style={{ marginBottom: 20 }}>
          {t.back}
        </Btn>
        <MyWork t={t} user={viewingWork} asAdmin />
      </div>
    );
  }

  if (approvedAll.length === 0) {
    return <EmptyState icon={Users} message="No approved subcontractors yet." />;
  }
  function revoke(id) {
    setUsers(users.map(u => u.id === id ? { ...u, approved: false } : u));
    showToast(Ls('Access revoked', 'Acceso quitado'));
  }
  function downloadDoc(doc) {
    openFile(doc.dataUrl, doc.fileName);
  }

  if (viewingDocs) {
    const u = viewingDocs;
    const docs = subDocs?.[u.id] || [];
    return (
      <div>
        <Btn variant="ghost" size="sm" icon={ChevronLeft} onClick={() => setViewingDocs(null)} style={{ marginBottom: 20 }}>
          {t.back}
        </Btn>
        <SectionHeader icon={FileText} title={`${t.subDocuments}: ${u.company}`} count={docs.length} />
        {docs.length === 0 ? (
          <EmptyState icon={FileText} message={t.noDocsYet} />
        ) : (
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
            {docs.map(doc => {
              const st = docStatus(doc);
              let badgeColor = styles.text2, badgeLabel = t.docNoExp;
              if (st.kind === 'expired') { badgeColor = styles.red; badgeLabel = t.docExpired; }
              else if (st.kind === 'rejected') { badgeColor = styles.red; badgeLabel = t.docRejected; }
              else if (st.kind === 'expiring') { badgeColor = '#CA8A04'; badgeLabel = `${t.docExpiringSoon} (${st.days}d)`; }
              else if (st.kind === 'current') { badgeColor = styles.green; badgeLabel = t.docCurrent; }
              return (
                <Card key={doc.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <Badge color={DOC_TYPES.find(d => d.id === doc.type)?.color || styles.navy}>
                      {docTypeLabel(doc.type, t)}
                    </Badge>
                    <Badge color={badgeColor}>{badgeLabel}</Badge>
                  </div>
                  <div style={{ fontFamily: styles.fontDisplay, fontSize: 15, fontWeight: 600, marginBottom: 4 }}>
                    {doc.label}
                  </div>
                  <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10 }}>
                    {doc.fromCrm && <span data-doc-crm="1" style={{ fontWeight: 700, color: styles.green }}>{Ls('✓ On file with GrayCo •', '✓ En archivo con GrayCo •')} </span>}{doc.fileName}{doc.fileSize ? <> • {(doc.fileSize / 1024).toFixed(0)} KB</> : null}
                    {doc.expirationDate && <> • {t === T.es ? 'Vence' : 'Expires'} {new Date(String(doc.expirationDate).length === 10 ? doc.expirationDate + 'T12:00:00' : doc.expirationDate).toLocaleDateString(dloc())}</>}   {/* patch SUBUX: a plain date read as UTC showed the day before in Memphis */}
                  </div>
                  {st.kind === 'rejected' && <div style={{ fontSize: 13, color: styles.red, fontWeight: 600, marginBottom: 10 }}>{/\b(upload|enter)\b/i.test(st.reason) ? t.docRejectedWhy.split(':')[0] + ': ' + st.reason : t.docRejectedWhy.replace('{r}', st.reason)}</div>}
                  <Btn size="sm" icon={Download} onClick={() => downloadDoc(doc)}>{Ls('View File', 'Ver archivo')}</Btn>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <SectionHeader icon={Users} title={t.approvedSubs} count={approved.length} />
      <SpStaffBar users={approvedAll} f={spF} setF={setSpF} />
      <div style={{ margin: '0 0 10px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>{[['commercial', '⭐ ' + Ls('Commercial preferred', 'Preferido comercial')], ['residential', '🏠 ' + Ls('Residential preferred', 'Preferido residencial')]].map(([g, l]) => <button key={g} type="button" data-fav-only={g === 'commercial' ? '1' : 'res'} aria-pressed={favOnly === g} onClick={() => setFavOnly(favOnly === g ? '' : g)} style={{ border: `1px solid ${favOnly === g ? '#D4A017' : '#E2E8F0'}`, background: favOnly === g ? '#FFFBEB' : '#fff', color: '#1F2937', borderRadius: 999, padding: '5px 12px', fontWeight: 700, fontSize: 12.5, minHeight: 34, cursor: 'pointer' }}>{l} ({approvedAll.filter(u => fv.isFav(u, g)).length})</button>)}</div>   {/* patch SUGGESTINV · BIDKINDS: the two preferred groups */}
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
        {approved.map(u => {
          const check = hasCurrentRequired(u.id, subDocs || {});
          const docCount = (subDocs?.[u.id] || []).length;
          return (
            <Card key={u.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}><PrefStars fv={fv} u={u} showToast={showToast} /><div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600 }}>{u.company}</div></div>   {/* patch SUGGESTINV: ☆ / ⭐ */}
                {check.ok
                  ? <Badge color={styles.green}>✓ {Ls('Docs', 'Documentos')}</Badge>
                  : <Badge color={styles.red}>! {Ls('Docs', 'Documentos')}</Badge>}
              </div>
              <div style={{ fontSize: 14, marginTop: 4 }}>{u.name}</div>
              <div style={{ fontSize: 12, color: styles.text2, marginTop: 6, marginBottom: 8 }}>{u.email}{u.phone ? ' · ' + u.phone : ''}</div>
              {u.trades?.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {u.trades.map(tr => <Badge key={tr} color={styles.blue}>{tradeSpell(tr)}</Badge>)}
                </div>
              )}
              <WorkTypePills value={u.workTypes} />   {/* patch BIDKINDS */}
              {(() => { try { const T = stTC(); const miss = T && T.licMissing ? T.licMissing(u.trades || [], { items: subDocs?.[u.id] || [], papersCrm: u.papersCrm || [] }, undefined, window._gcTradesVocab || null) : [];   /* patch TRADELIC: ⚠ License needed (not auto-invited to those trades) */
                return miss.length ? <div data-sub-lic={u.id} style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: '#92400E', background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 999, padding: '2px 9px', display: 'inline-block' }}>⚠ {Ls('License needed', 'Falta licencia')}: {T.licLabel(miss, curLang() === 'es' ? 'es' : 'en', window._gcTradesVocab || null)}</div> : null; } catch (e) { return null; } })()}
              <SpStaffBox u={u} />   {/* patch SUBPRICE */}
              <Field label="CRM record (jobs, pay, 1099)">
                <select style={{ ...inputStyle, marginTop: 4 }} value={u.crmSubId || ''}
                  onChange={e => linkCrm(u.id, e.target.value)}>
                  <option value="">{crmSubs === null ? Ls('Loading…', 'Cargando…') : Ls('Not linked — pick the CRM record', 'Sin vincular — elija el registro del CRM')}</option>
                  {(crmSubs || []).map(c => (
                    <option key={c.id} value={c.id}>{c.name}{c.trade ? ' · ' + c.trade : ''}{c.email ? ' · ' + c.email : ''}</option>
                  ))}
                </select>
              </Field>
              {!u.crmSubId && (() => {
                // A likely match (same e-mail or company name) — staff confirm it; it is never linked by itself
                const norm = v => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                const hit = (crmSubs || []).find(c => (c.email && c.email === (u.email || '').toLowerCase()) ||
                  (norm(c.name) && [u.company, u.dbaName].some(n => n && norm(n) === norm(c.name))));
                return hit ? (
                  <div style={{ fontSize: 12, color: styles.text2, marginTop: -8, marginBottom: 10 }}>
                    Likely match: <strong>{hit.name}</strong>{' '}
                    <button type="button" onClick={() => linkCrm(u.id, hit.id)} style={{
                      background: 'transparent', border: 'none', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0,
                    }}>{Ls('Link it', 'Vincular')}</button>
                  </div>
                ) : null;
              })()}
              <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                <Btn size="sm" variant="ghost" icon={FileText} onClick={() => setViewingDocs(u)}>
                  {t.viewSubDocs} ({docCount})
                </Btn>
                <ProfileBox u={u} users={users} setUsers={setUsers} showToast={showToast} to="supplier" fv={fv} />   {/* SUBEDIT: next to the docs button */}
                <Btn size="sm" variant="ghost" icon={DollarSign} onClick={() => setViewingWork(u)}>
                  Work &amp; pay
                </Btn>
                <AskBtn variant="ghost" size="sm" q={Ls('Revoke access for this subcontractor?', '¿Quitar el acceso a este subcontratista?')} yes={Ls('Yes, revoke', 'Sí, quitar')} onYes={() => revoke(u.id)}>
                  {Ls('Revoke', 'Quitar acceso')}
                </AskBtn>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   MY WORK & PAY (subs; GrayCo can open it from Approved Subs)
   Read-only, straight from the CRM: jobs, invoices / payments,
   1099 totals and the insurance GrayCo has on file.
   ============================================================ */
function MyWork({ t, user, asAdmin = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true); setError('');
    try { setData(await api('my-work', asAdmin ? { userId: user.id } : {})); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user.id]);

  const usd = n => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString(dloc()) : '—';
  const stateColor = { paid: styles.green, approved: styles.blue, received: '#CA8A04', declined: styles.red };
  const statCard = {
    background: '#fff', border: `1px solid ${styles.border}`, borderRadius: styles.radius,
    padding: '14px 16px', boxShadow: styles.shadowSm,
  };
  const expiry = (label, date, days, carrier, exempt) => {
    let color = styles.text2, note = Ls('Not on file', 'No está en archivo');
    if (exempt) { color = styles.green; note = Ls('Exempt', 'Exento'); }
    else if (date) {
      if (days < 0) { color = styles.red; note = Ls('Expired ', 'Venció el ') + day(date); }
      else if (days <= 30) { color = '#CA8A04'; note = Ls('Expires ', 'Vence el ') + day(date) + ` (${days} ${Ls('d', 'd')})`; }
      else { color = styles.green; note = Ls('Good through ', 'Vigente hasta el ') + day(date); }
    }
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: `1px solid ${styles.border}`, fontSize: 13, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600 }}>{label}{carrier ? <span style={{ fontWeight: 400, color: styles.text2 }}> · {carrier}</span> : null}</span>
        <span style={{ color, fontWeight: 600 }}>{note}</span>
      </div>
    );
  };
  const yesNo = (label, ok) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${styles.border}`, fontSize: 13 }}>
      <span style={{ fontWeight: 600 }}>{label}</span>
      <span style={{ color: ok ? styles.green : styles.text3, fontWeight: 600 }}>{ok ? Ls('✓ On file', '✓ En archivo') : Ls('Not on file', 'No está en archivo')}</span>
    </div>
  );

  return (
    <div className="fade-in">
      <SectionHeader icon={DollarSign} title={asAdmin ? `${t.myWork}: ${user.company}` : t.myWork} />
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'start', marginBottom: 18, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 13, color: styles.text2, lineHeight: 1.5, maxWidth: 720 }}>{t.mwIntro}</div>
        <Btn size="sm" variant="ghost" onClick={load} disabled={busy}>
          {busy ? <Loader2 size={14} className="spin" /> : null} {t.mwRefresh}
        </Btn>
      </div>

      {error && <Card style={{ color: styles.red, marginBottom: 16 }}><AlertCircle size={16} style={{ verticalAlign: 'middle' }} /> {error}</Card>}
      {!data && !error && <div style={{ textAlign: 'center', padding: 40 }}><Loader2 size={24} className="spin" color={styles.accent} /></div>}
      {data && !data.linked && <EmptyState icon={DollarSign} message={t.mwNotLinked} />}

      {data && data.linked && (
        <>
          {asAdmin && (
            <div style={{ fontSize: 12, color: styles.text2, marginBottom: 12 }}>
              CRM record: <strong>{data.crm.name}</strong>
            </div>
          )}
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', marginBottom: 18 }}>
            {[[t.mwWaiting, data.totals.waitingApproval], [t.mwApproved, data.totals.approvedUnpaid],
              [t.mwPaidYear, data.totals.paidThisYear], [t.mwPaidAll, data.totals.paidAllTime]].map(([label, v]) => (
              <div key={label} style={statCard}>
                <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600 }}>{label}</div>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 22, fontWeight: 700, color: styles.navy, marginTop: 4 }}>{usd(v)}</div>
              </div>
            ))}
          </div>

          {!asAdmin && <SubSubmittals cardStyle={{ background: '#fff', border: `1px solid ${styles.border}`, borderRadius: styles.radius, padding: 20, boxShadow: styles.shadowSm, marginBottom: 16 }} titleStyle={sectionTitleStyle} />}   {/* patch SUBMITTALS */}
          <Card style={{ marginBottom: 16 }}>
            <h3 style={sectionTitleStyle}><DollarSign size={18} /> {t.mwPay}</h3>
            {data.invoices.length === 0 ? (
              <div style={{ fontSize: 13, color: styles.text2 }}>{t.mwNoPay}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.invoices.map(iv => (
                  <div key={iv.id} style={{ border: `1px solid ${styles.border}`, borderRadius: 10, padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 700, fontSize: 14, minWidth: 0, overflowWrap: 'anywhere' }}>
                        {iv.job || Ls('Job', 'Trabajo')}{iv.number ? ` · #${iv.number}` : ''}{iv.po ? ` · ${iv.po}` : ''}
                      </div>
                      <div style={{ fontFamily: styles.fontDisplay, fontWeight: 700, fontSize: 16 }}>{usd(iv.amount)}</div>
                    </div>
                    {iv.desc && <div style={{ fontSize: 12, color: styles.text2, marginTop: 2 }}>{iv.desc}</div>}
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 6, flexWrap: 'wrap', fontSize: 12, color: styles.text2 }}>
                      <Badge color={stateColor[iv.state] || styles.text2}>{curLang() === 'es' ? ({ paid: 'Pagada', declined: 'No aprobada — llame a la oficina', void: 'Anulada', approved: 'Aprobada — programada para pago', received: 'Recibida — esperando aprobación' })[iv.state] || iv.label : iv.label}</Badge>
                      <span>{Ls('Received', 'Recibida')} {day(iv.received)}</span>
                      {iv.payDate && <span>· {Ls('Pay date', 'Fecha de pago')} {day(iv.payDate)}</span>}
                      {iv.paidDate && <span>· {Ls('Paid', 'Pagada')} {day(iv.paidDate)}{iv.checkNo ? ` · ${Ls('Check', 'Cheque')} #${iv.checkNo}` : ''}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card style={{ marginBottom: 16 }}>
            <h3 style={sectionTitleStyle}><Briefcase size={18} /> {t.mwJobs}</h3>
            {data.jobs.length === 0 ? (
              <div style={{ fontSize: 13, color: styles.text2 }}>{t.mwNoJobs}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {data.jobs.map(j => (
                  <div key={j.id} style={{ border: `1px solid ${styles.border}`, borderRadius: 10, padding: '10px 12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{j.job}{j.trade ? <span style={{ fontWeight: 400, color: styles.text2 }}> · {j.trade}</span> : null}</div>
                      <Badge color={j.status === 'Awarded' || j.status === 'In Progress' ? styles.green : j.status === 'Rejected' ? styles.red : styles.blue}>{statusName(j.status)}</Badge>
                    </div>
                    <div style={{ fontSize: 12, color: styles.text2, marginTop: 4, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {j.address && <span><MapPin size={11} style={{ verticalAlign: 'middle' }} /> {j.address}</span>}
                      {j.po && <span><Hash size={11} style={{ verticalAlign: 'middle' }} /> {j.po}</span>}
                      {j.amount > 0 && <span>Amount {usd(j.amount)}</span>}
                      {(j.start || j.end) && <span><Calendar size={11} style={{ verticalAlign: 'middle' }} /> {day(j.start)} – {day(j.end)}</span>}
                    </div>
                    {j.pm && j.pm.name && (
                      <div style={{ fontSize: 12, marginTop: 4 }}>
                        PM: <strong>{j.pm.name}</strong>
                        {j.pm.phone && <> · <a href={`tel:${j.pm.phone}`} style={{ color: styles.navy }}>{j.pm.phone}</a></>}
                      </div>
                    )}
                    {j.scope && <div style={{ fontSize: 12, color: styles.text, marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{j.scope}</div>}
                    {/* patch SUBSCHED: an awarded job → "📅 Enter my schedule" in the GrayCo Portal (it goes on GrayCo's schedule by itself) */}
                    {j.pid && /award|progress/i.test(j.status || '') && (
                      <a data-subsched={j.pid} href={PORTAL_URL + '/#job=' + encodeURIComponent(j.pid)} style={{ display: 'inline-block', marginTop: 8, fontSize: 13, fontWeight: 700, color: styles.navy, background: styles.accentSoft, border: `1px solid ${styles.accent}`, borderRadius: 8, padding: '6px 10px', textDecoration: 'none' }}>{t.mwSched}</a>
                    )}
                  </div>
                ))}
              </div>
            )}
            {data.scopes.length > 0 && (
              <>
                <h4 style={{ margin: '16px 0 8px', fontSize: 13 }}>{t.mwScopes}</h4>
                {data.scopes.map(sc => (
                  <details key={sc.id} style={{ border: `1px solid ${styles.border}`, borderRadius: 10, padding: '8px 12px', marginBottom: 6 }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>{sc.job || Ls('Scope of work', 'Alcance del trabajo')}{sc.sent ? ` · ${Ls('sent', 'enviado')} ${day(sc.sent)}` : ''}{sc.status ? ` · ${sc.status}` : ''}</summary>
                    <div style={{ whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.5, marginTop: 8 }}>{sc.body}</div>
                  </details>
                ))}
              </>
            )}
            {data.agreements.length > 0 && (
              <>
                <h4 style={{ margin: '16px 0 8px', fontSize: 13 }}>{t.mwAgreements}</h4>
                {data.agreements.map(a => (
                  <details key={a.id} style={{ border: `1px solid ${styles.border}`, borderRadius: 10, padding: '8px 12px', marginBottom: 6 }}>
                    <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>{a.job} · {usd(a.amount)}{a.date ? ` · ${day(a.date)}` : ''}{a.version > 1 ? ` · v${a.version}${a.isNew ? ` (${t.mwAgrNew})` : ''}` : ''}{a.signed ? <span data-agr-signed="1"> · ✓ {t.mwAgrSigned}{typeof a.signed === 'string' ? ` ${day(a.signed)}` : ''}</span> : null}</summary>
                    {a.scope && <div style={{ whiteSpace: 'pre-wrap', fontSize: 12, lineHeight: 1.5, marginTop: 8 }}>{a.scope}</div>}
                    {a.terms && <div style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: styles.text2, lineHeight: 1.5, marginTop: 8 }}>{a.terms}</div>}
                  </details>
                ))}
              </>
            )}
          </Card>

          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
            <Card>
              <h3 style={sectionTitleStyle}><Shield size={18} /> {t.mwInsurance}</h3>
              <div style={{
                padding: '10px 12px', borderRadius: 8, fontSize: 13, fontWeight: 600, marginBottom: 8,
                background: data.compliance.okToPay ? styles.greenSoft : styles.redSoft,
                color: data.compliance.okToPay ? styles.green : styles.red,
              }}>{data.compliance.okToPay ? t.mwOkToPay : t.mwNotOkToPay}</div>
              {expiry(Ls('General liability (COI)', 'Responsabilidad general (COI)'), data.compliance.glExp, data.compliance.glDays, data.compliance.glCarrier)}
              {expiry(Ls("Workers' comp", 'Compensación de trabajadores'), data.compliance.wcExp, data.compliance.wcDays, data.compliance.wcCarrier, data.compliance.wcExempt)}
              {data.compliance.autoExp && expiry('Auto', data.compliance.autoExp, Math.ceil((new Date(data.compliance.autoExp + 'T12:00:00') - Date.now()) / 864e5), data.compliance.autoCarrier)}
              {yesNo('W-9', data.compliance.w9)}
              {yesNo(Ls('Subcontract agreement', 'Contrato de subcontratista'), data.compliance.subAgreement)}
              {yesNo(Ls('Lien waiver', 'Renuncia de gravamen (lien waiver)'), data.compliance.lienWaiver)}
            </Card>
            <Card>
              <h3 style={sectionTitleStyle}><FileText size={18} /> {t.mwTax}</h3>
              <div style={{ fontSize: 12, color: styles.text2, lineHeight: 1.5, marginBottom: 10 }}>{t.mw1099Note}</div>
              {Object.keys(data.tax.paidByYear).length === 0 ? (
                <div style={{ fontSize: 13, color: styles.text2 }}>{t.mwNoPay}</div>
              ) : Object.keys(data.tax.paidByYear).sort().reverse().map(y => (
                <div key={y} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: `1px solid ${styles.border}`, fontSize: 13 }}>
                  <span style={{ fontWeight: 600 }}>{y}</span>
                  <span>
                    {usd(data.tax.paidByYear[y])}{' '}
                    <span style={{ color: data.tax.paidByYear[y] >= data.tax.threshold ? styles.navy : styles.text3, fontWeight: 600 }}>
                      {data.tax.paidByYear[y] >= data.tax.threshold ? '· 1099-NEC' : Ls('· under $600', '· menos de $600')}
                    </span>
                  </span>
                </div>
              ))}
              <div style={{ fontSize: 12, marginTop: 10 }}>
                {Ls('W-9 on file:', 'W-9 en archivo:')} <strong>{data.tax.w9OnFile ? Ls('Yes', 'Sí') : 'No'}</strong>
                {data.tax.taxIdLast4 && <> · {Ls('Tax ID ending', 'Número de impuestos termina en')} <strong>{data.tax.taxIdLast4}</strong></>}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================
   ADMIN LINKS (plan rooms, etc.)
   ============================================================ */
function AdminLinks({ t, links, setLinks, showToast }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: '', url: '', category: '', notes: '' });

  function save() {
    if (!form.title || !form.url) { showToast(Ls('Title and URL required', 'Se necesitan el título y el URL'), 'error'); return; }
    let url = form.url;
    if (!url.startsWith('http')) url = 'https://' + url;
    setLinks([{ id: newId('l'), ...form, url, createdAt: new Date().toISOString() }, ...links]);
    setForm({ title: '', url: '', category: '', notes: '' });
    setAdding(false);
    showToast(Ls('Link saved', 'Enlace guardado'));
  }

  const [rmAsk, setRmAsk] = useState('');   /* patch SUBUX: asked inline */
  function remove(id) {
    setRmAsk('');
    setLinks(links.filter(l => l.id !== id));
  }

  // Group by category
  const grouped = {};
  links.forEach(l => {
    const cat = l.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(l);
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <SectionHeader icon={LinkIcon} title={t.adminLinks} count={links.length} noMargin />
        {!adding && <Btn icon={Plus} onClick={() => setAdding(true)}>{t.addLink}</Btn>}
      </div>

      <div style={{
        background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 6,
        padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#92400E',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <Shield size={16} /> {t.adminOnly}
      </div>

      {adding && (
        <Card style={{ marginBottom: 16 }}>
          <Field label={t.linkTitle} required>
            <input style={inputStyle} value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. BuildingConnected - Tractor Supply Jackson" />
          </Field>
          <Field label={t.linkUrl} required>
            <input style={inputStyle} value={form.url}
              onChange={e => setForm({ ...form, url: e.target.value })}
              placeholder="https://..." />
          </Field>
          <Field label={t.linkCategory}>
            <input style={inputStyle} value={form.category}
              onChange={e => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Plan Rooms, Bid Boards, Vendors, Suppliers" />
          </Field>
          <Field label={t.linkNotes}>
            <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }}
              value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn icon={Check} onClick={save}>{t.save}</Btn>
            <Btn variant="ghost" onClick={() => { setAdding(false); setForm({ title: '', url: '', category: '', notes: '' }); }}>
              {t.cancel}
            </Btn>
          </div>
        </Card>
      )}

      {links.length === 0 && !adding ? (
        <EmptyState icon={LinkIcon} message={t.noLinks} />
      ) : (
        Object.entries(grouped).map(([cat, items]) => (
          <div key={cat} style={{ marginBottom: 24 }}>
            <h3 style={{
              fontFamily: styles.fontDisplay, fontSize: 16, fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '0.06em',
              color: styles.text2, margin: '0 0 10px',
              borderBottom: `2px solid ${styles.accent}`, paddingBottom: 6, display: 'inline-block',
            }}>{cat}</h3>
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
              {items.map(l => (
                <Card key={l.id} style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8 }}>
                    <a href={l.url} target="_blank" rel="noreferrer" style={{
                      color: styles.text, textDecoration: 'none', fontWeight: 600, fontSize: 14,
                      display: 'flex', alignItems: 'center', gap: 6, flex: 1,
                    }}>
                      <ExternalLink size={14} color={styles.accent} /> {l.title}
                    </a>
                    {rmAsk !== l.id && <button type="button" aria-label={Ls('Delete link', 'Eliminar enlace')} onClick={() => setRmAsk(l.id)} style={{
                      background: 'transparent', border: 'none', cursor: 'pointer',
                      color: styles.text2, padding: 4, minWidth: 36, minHeight: 36,
                    }}><Trash2 size={14} /></button>}
                  </div>
                  {rmAsk === l.id && <div style={{ marginTop: 6 }}><AskInline q={Ls('Delete this link?', '¿Eliminar este enlace?')} yes={Ls('Yes, delete', 'Sí, eliminar')} onYes={() => remove(l.id)} onNo={() => setRmAsk('')} /></div>}
                  <div style={{ fontSize: 11, color: styles.text2, marginTop: 4, wordBreak: 'break-all' }}>{l.url}</div>
                  {l.notes && <div style={{ fontSize: 12, color: styles.text2, marginTop: 6 }}>{l.notes}</div>}
                </Card>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

/* ============================================================
   SUB SETTINGS — W9, insurance, and other documents
   ============================================================ */
/* Company profile — what GrayCo has on file for this subcontractor; they keep it current. */
/* patch TRADENEED: an account with no trade picks one here (the sign-up's chips) — shown until they do */
/* patch SUBUX (owner 12/9: "I had a lot of new subs sign up today. Make sure they can use every aspect of this easily"): a new sub's
   "what to do next" on Open Jobs and My Documents — ① Trades · ② W-9 · ③ Insurance (COI) → "✅ You're ready to bid". Each open step has
   ONE button that goes straight to it. The papers follow the server's check (the CRM's papers count; workers' comp only when GrayCo
   requires it — otherwise an optional line), falling back to the sub's own My Documents until it loads. A COI / WC expiring within 30
   days shows here too ("upload the new one"). Portal-first: nothing is e-mailed. While open, the red "missing" cards above stay quiet
   (this card says the same thing, once). */
const RC_DAYS = 30;
function rcKey(id) { return 'gc_bids_ready_ok_' + id; }
function rcSeen(id) { try { return localStorage.getItem(rcKey(id)) === '1'; } catch (e) { return false; } }
function rcState(user, docs, papers) {
  const today = new Date().toISOString().slice(0, 10);
  const mine = (docs || []).filter(d => d && !d.rejected);
  const local = ty => mine.some(d => d.type === ty && (!d.expirationDate || String(d.expirationDate).slice(0, 10) >= today));
  const srv = Array.isArray(papers) ? papers : null;
  const has = (key, ty) => srv ? !srv.some(p => p.key === key && !p.warn) : local(ty);
  const wc = srv ? srv.find(p => p.key === 'wc') : null;
  const st = { trades: (user.trades || []).filter(Boolean).length > 0, w9: has('w9', 'w9'), glOk: has('coi', 'insurance_general'), coi: has('coi', 'insurance_general') && !(wc && !wc.warn), wcOptional: !!(wc && wc.warn), wcNeed: !!(wc && !wc.warn) };
  st.done = [st.trades, st.w9, st.coi].filter(Boolean).length;
  st.ready = st.done === 3;
  const soonTo = new Date(Date.now() + RC_DAYS * 864e5).toISOString().slice(0, 10);
  st.soon = ['insurance_general', 'insurance_workers_comp'].map(ty => {
    const exps = mine.filter(d => d.type === ty && d.expirationDate).map(d => String(d.expirationDate).slice(0, 10)).sort();
    const best = exps[exps.length - 1];
    return best && best >= today && best <= soonTo ? { type: ty, exp: best } : null;
  }).filter(Boolean);
  return st;
}
function rcShowing(user, docs, papers) {   /* the card is up and some step is still open (BidApp quiets the duplicate "missing" cards) */
  if (!user || user.role !== 'sub') return false;
  return !rcState(user, docs, papers).ready;
}
function ReadyChecklist({ t, user, docs, pending, onGo }) {
  const papers = usePaperState();
  const [seen, setSeen] = useState(() => rcSeen(user.id));
  if (!user || user.role !== 'sub') return null;
  const es = t === T.es;
  const st = rcState(user, docs, papers);
  const day = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString(dloc()); } catch (e) { return d; } };
  const soon = st.soon.map(x => (
    <div key={x.type} data-ready-expiring={x.type} role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 8, padding: '10px 12px', marginTop: 10, fontSize: 14, color: '#92400E', fontWeight: 600 }}>
      <span style={{ flex: '1 1 220px' }}>⏰ {(x.type === 'insurance_general' ? (es ? 'Su COI de responsabilidad general' : 'Your general liability COI') : (es ? 'Su certificado de compensación de trabajadores' : 'Your workers\' comp certificate')) + (es ? ' vence el ' : ' expires ') + day(x.exp) + (es ? ' — suba el nuevo antes para que sus ofertas sigan pasando.' : ' — upload the new one before then so your bids keep going through.')}</span>
      <Btn size="sm" data-ready-go={'renew-' + x.type} onClick={() => onGo('doc', x.type)} style={{ minHeight: 44 }}>📷 {es ? 'Subir el nuevo' : 'Upload the new one'}</Btn>
    </div>));
  if (st.ready && (seen || pending)) {
    if (pending) return (
      <div data-ready="waiting" role="status" style={{ background: styles.greenSoft, border: `1px solid ${styles.green}`, borderRadius: 10, padding: '12px 14px', marginBottom: 16, fontSize: 14, color: '#065F46', lineHeight: 1.45 }}>
        <b>✓ {es ? 'Oficios · W-9 · Seguro — todo listo.' : 'Trades · W-9 · Insurance — all done.'}</b> {es ? 'Podrá ver y licitar trabajos en cuanto GrayCo apruebe su cuenta. No tiene que hacer nada más.' : 'You can see and bid jobs as soon as GrayCo approves your account. Nothing else to do.'}
        {soon}
      </div>);
    return soon.length ? <div data-ready="expiring" style={{ marginBottom: 16 }}>{soon}</div> : null;
  }
  if (st.ready) return (
    <div data-ready="ready" role="status" style={{ background: styles.greenSoft, border: `1px solid ${styles.green}`, borderRadius: 10, padding: '14px 16px', marginBottom: 16, color: '#065F46', lineHeight: 1.45 }}>
      <div style={{ fontWeight: 800, fontSize: 17 }}>✅ {es ? '¡Listo para licitar!' : 'You\'re ready to bid'}</div>
      <div style={{ fontSize: 14, marginTop: 4 }}>{es ? 'Oficios ✓ · W-9 ✓ · Seguro ✓. Abra un trabajo abajo, vea los planos y toque "Enviar oferta". Las preguntas van en "Pregúntele a GrayCo" dentro del trabajo.' : 'Trades ✓ · W-9 ✓ · Insurance ✓. Open a job below, look at the plans and tap "Submit Bid". Questions go in "Ask GrayCo a question" on the job.'}</div>
      {st.wcOptional && <div data-ready-wc="1" style={{ fontSize: 13, marginTop: 6 }}>{es ? 'Compensación de trabajadores: solo si tiene empleados — súbala, o su exención, en Mis Documentos (opcional).' : 'Workers\' comp: only if you have employees — upload it, or your exemption, in My Documents (optional).'}</div>}
      {soon}
      <button type="button" data-ready-ok="1" onClick={() => { try { localStorage.setItem(rcKey(user.id), '1'); } catch (e) { /* ignore */ } setSeen(true); }}
        style={{ marginTop: 10, minHeight: 44, padding: '8px 18px', borderRadius: 8, border: `1px solid ${styles.green}`, background: '#fff', color: '#065F46', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: styles.fontBody }}>{es ? 'Entendido' : 'Got it'}</button>
    </div>);
  const rows = [
    { k: 'trades', ok: st.trades, label: es ? 'Sus oficios' : 'Your trades', why: es ? 'Así le mostramos los trabajos de su oficio.' : 'So we show you the jobs for your work.', btn: es ? 'Escoger oficios' : 'Pick my trades', go: () => onGo('trades') },
    { k: 'w9', ok: st.w9, label: 'W-9', why: es ? 'Una foto con el teléfono o un PDF sirve.' : 'A phone photo or a PDF is fine.', btn: es ? '📷 Subir W-9' : '📷 Upload W-9', go: () => onGo('doc', 'w9') },
    { k: 'coi', ok: st.coi, label: es ? 'Seguro (COI de responsabilidad general)' : 'Insurance (general liability COI)' + (st.wcNeed ? ' + workers\' comp' : ''),
      why: es ? 'El certificado de su agente de seguros — con la fecha de vencimiento.' : 'The certificate from your insurance agent — with its expiration date.', btn: es ? '📷 Subir COI' : '📷 Upload COI',
      go: () => onGo('doc', st.glOk && st.wcNeed ? 'insurance_workers_comp' : 'insurance_general') },
  ];
  return (
    <div data-ready="steps" data-ready-done={st.done} style={{ background: '#fff', border: `2px solid ${styles.accent}`, borderRadius: 12, padding: '14px 16px', marginBottom: 16, lineHeight: 1.45 }}>
      <div style={{ fontWeight: 800, fontSize: 17, color: styles.text }}>{es ? 'Sus próximos pasos' : 'Your next steps'} <span style={{ fontWeight: 600, fontSize: 14, color: styles.text2 }}>· {st.done} {es ? 'de 3 listos' : 'of 3 done'}</span></div>
      <div style={{ fontSize: 14, color: styles.text2, marginTop: 2 }}>{pending
        ? (es ? 'GrayCo está revisando su cuenta. Mientras tanto, termine estos pasos — así puede licitar en cuanto lo aprueben.' : 'GrayCo is reviewing your account. Meanwhile, finish these steps — then you can bid as soon as you are approved.')
        : (es ? 'Termine estos 3 pasos para que GrayCo pueda aprobar sus ofertas.' : 'Finish these 3 steps so GrayCo can approve your bids.')}</div>
      <div style={{ marginTop: 10 }}>
        {rows.map((r, i) => (
          <div key={r.k} data-ready-step={r.k} data-ready-ok={r.ok ? '1' : '0'} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '10px 0', borderTop: i ? `1px solid ${styles.border}` : 'none' }}>
            <span aria-hidden="true" style={{ width: 30, height: 30, flex: '0 0 30px', borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15,
              background: r.ok ? styles.green : '#fff', color: r.ok ? '#fff' : styles.text2, border: `2px solid ${r.ok ? styles.green : styles.border}` }}>{r.ok ? '✓' : i + 1}</span>
            <div style={{ flex: '1 1 180px' }}>
              <div style={{ fontWeight: 700, fontSize: 15, color: r.ok ? '#065F46' : styles.text }}>{r.label}{r.ok ? (es ? ' — listo' : ' — done') : ''}</div>
              {!r.ok && <div style={{ fontSize: 13, color: styles.text2 }}>{r.why}</div>}
            </div>
            {!r.ok && <Btn size="sm" data-ready-go={r.k} onClick={r.go} style={{ minHeight: 44 }}>{r.btn}</Btn>}
          </div>
        ))}
      </div>
      {st.wcOptional && <div data-ready-wc="1" style={{ fontSize: 13, color: styles.text2, marginTop: 6 }}>{es ? 'Compensación de trabajadores: solo si tiene empleados — súbala, o su exención, en Mis Documentos (opcional).' : 'Workers\' comp: only if you have employees — upload it, or your exemption, in My Documents (optional).'}</div>}
      {soon}
    </div>
  );
}
function TradeNeed({ t, onSave, showToast }) {
  const es = t === T.es;
  const [picked, setPicked] = useState({});
  const [other, setOther] = useState('');
  const list = Object.keys(picked).filter(k => picked[k]).concat(other.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)).slice(0, 30);
  return (
    <Card style={{ marginBottom: 16, border: '2px solid ' + styles.accent }} data-tradeneed="1">
      <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>🧰 {es ? 'Escoja su(s) oficio(s)' : 'Pick your trade(s)'}</h3>
      <div style={{ fontSize: 14, color: styles.text2, marginBottom: 10 }}>{es ? 'Así le mostramos los trabajos que piden su oficio. Toque todos los que hace.' : 'So we show you the jobs that need your work. Tap all that fit.'}</div>
      <TradeChips picked={picked} onChange={setPicked} />
      <input style={{ ...inputStyle, marginTop: 8 }} data-tn="other" placeholder={t.tradeOther || 'Other trade(s) — type them here'} value={other} onChange={e => setOther(e.target.value)} />
      <div style={{ marginTop: 10 }}>
        <Btn data-tn="save" onClick={() => { if (!list.length) { showToast(es ? 'Escoja al menos un oficio.' : 'Pick at least one trade.', 'error'); return; } onSave(list); showToast(es ? 'Guardado — reabra la lista para ver sus trabajos.' : 'Saved — reload to see the jobs for your trade.'); }}>{es ? 'Guardar mis oficios' : 'Save my trades'}</Btn>
      </div>
    </Card>
  );
}
/* patch SCHEDPLUS (owner 12/11: "if we turn it on but default it off on their profiles on bid portal"): the sub's own switch for
   schedule reminder texts — OFF until the sub turns it on. GrayCo texts the day before (5 PM) and about an hour before the start only when
   GrayCo's switch for this sub is also on; never 6 PM–7 AM. Saved on the profile (schedTextsOn); GrayCo staff see it. */
function SchedTextsCard({ user, onSave, showToast }) {
  const on = user.schedTextsOn === true;
  return (
    <Card style={{ marginBottom: 16 }} data-sched-texts="1">
      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
        <input type="checkbox" data-sched-texts-on="1" checked={on} style={{ marginTop: 3, width: 18, height: 18 }}
          onChange={e => { const v = !!e.target.checked; onSave({ schedTextsOn: v }); showToast(v ? Ls('Schedule reminder texts are on.', 'Los recordatorios por texto están activados.') : Ls('Schedule reminder texts are off.', 'Los recordatorios por texto están desactivados.')); }} />
        <span>
          <b>📱 {Ls('Text me schedule reminders', 'Envíenme recordatorios del horario por texto')}</b>
          <span style={{ display: 'block', fontSize: 13, color: styles.text2, marginTop: 2 }}>
            {Ls('Off unless you turn it on. When on, GrayCo texts the phone on your profile the afternoon before your first day on a job and about an hour before you start — never between 6 PM and 7 AM. Reply STOP any time.',
              'Apagado a menos que lo active. Si está activado, GrayCo le envía un texto al teléfono de su perfil la tarde antes de su primer día en un trabajo y una hora antes de empezar — nunca entre las 6 PM y las 7 AM. Responda STOP cuando quiera.')}
          </span>
        </span>
      </label>
    </Card>
  );
}

function CompanyProfileCard({ t, user, onSave, showToast, docs }) {
  const fields = ['name', 'phone', 'contactTitle', 'company', 'dbaName', 'businessAddress', 'businessCity',
    'businessState', 'businessZip', 'website', 'serviceArea', 'licenseNumbers', 'yearsInBusiness', 'numEmployees'];
  const fromUser = () => {
    const f = {};
    fields.forEach(k => { f[k] = user[k] == null ? '' : String(user[k]); });
    f.trades = (user.trades || []).join(', ');
    return f;
  };
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(fromUser);
  const [cpTr, setCpTr] = useState(() => tradesPickedFrom(user.trades));   /* patch SUBTRADES */
  const [cpArea, setCpArea] = useState(() => areaFrom(user));
  const [cpWt, setCpWt] = useState(() => cleanWorkTypes(user.workTypes));   /* patch BIDKINDS */
  const set = k => e => setForm({ ...form, [k]: e.target.value });
  function save() {
    if (!form.name.trim() || !form.company.trim()) { showToast(Ls('Name and company are required.', 'El nombre y la compañía son obligatorios.'), 'error'); return; }
    /* patch LICAWARD (owner 12/15): adding a licensed trade is never blocked here — GrayCo cannot AWARD that trade's bid until the license is on file */   /* patch TRADELIC: adding a licensed trade needs the license on file (the server checks it too) */
    onSave({
      ...form,
      businessState: form.businessState.toUpperCase().slice(0, 2),
      yearsInBusiness: form.yearsInBusiness ? parseInt(form.yearsInBusiness, 10) || null : null,
      numEmployees: form.numEmployees ? parseInt(form.numEmployees, 10) || null : null,
      trades: tradesOut(cpTr.picked, cpTr.other), ...areaOut(cpArea, form.businessCity),   /* patch SUBTRADES */
      ...(user.role === 'sub' ? { workTypes: cleanWorkTypes(cpWt) } : {}),   /* patch BIDKINDS */
    });
    setOpen(false);
    showToast(t.contactSaved || 'Saved.');
  }
  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}><Building2 size={18} /> {user.company}</h3>
          <div style={{ fontSize: 13, color: styles.text2, lineHeight: 1.6 }}>
            {user.name}{user.contactTitle ? ` · ${user.contactTitle}` : ''} · {user.email}{user.phone ? ` · ${user.phone}` : ''}
            {user.businessAddress && <><br />{user.businessAddress}{user.businessCity ? `, ${user.businessCity}` : ''}{user.businessState ? `, ${user.businessState}` : ''} {user.businessZip || ''}</>}
            {user.trades?.length > 0 && <><br />{t === T.es ? 'Oficios' : 'Trades'}: {user.trades.map(x => tradeDict(x) || x).join(', ')}</>}
          </div>
          {user.role === 'sub' && <WorkTypePills value={user.workTypes} />}   {/* patch BIDKINDS */}
        </div>
        {!open && <Btn size="sm" variant="ghost" icon={Edit3} data-cp-edit="1" onClick={() => { setForm(fromUser()); setCpTr(tradesPickedFrom(user.trades)); setCpArea(areaFrom(user)); setCpWt(cleanWorkTypes(user.workTypes)); setOpen(true); }}>{t === T.es ? 'Editar perfil' : 'Edit profile'}</Btn>}
      </div>
      {open && (
        <div style={{ marginTop: 14 }}>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <Field label={t.fullName + ' *'}><input style={inputStyle} value={form.name} onChange={set('name')} /></Field>
            <Field label={t.phone}><input style={inputStyle} type="tel" value={form.phone} onChange={set('phone')} /></Field>
            <Field label={t.contactTitle}><input style={inputStyle} value={form.contactTitle} onChange={set('contactTitle')} /></Field>
            <Field label={t.legalCompanyName + ' *'}><input style={inputStyle} value={form.company} onChange={set('company')} /></Field>
            <Field label={t.dbaName}><input style={inputStyle} value={form.dbaName} onChange={set('dbaName')} /></Field>
            <Field label={t.website}><input style={inputStyle} value={form.website} onChange={set('website')} /></Field>
            <Field label={t.businessAddress}><input style={inputStyle} value={form.businessAddress} onChange={set('businessAddress')} /></Field>
            <Field label={t.businessCity}><input style={inputStyle} value={form.businessCity} onChange={set('businessCity')} /></Field>
            <Field label={t.businessState}><input style={inputStyle} maxLength={2} value={form.businessState} onChange={set('businessState')} /></Field>
            <Field label={t.businessZip}><input style={inputStyle} maxLength={10} value={form.businessZip} onChange={set('businessZip')} /></Field>

            <Field label={t.licenseNumbers}><input style={inputStyle} value={form.licenseNumbers} onChange={set('licenseNumbers')} /></Field>
            <Field label={t.yearsInBusiness}><input style={inputStyle} type="number" min="0" value={form.yearsInBusiness} onChange={set('yearsInBusiness')} /></Field>
            <Field label={t.numEmployees}><input style={inputStyle} type="number" min="0" value={form.numEmployees} onChange={set('numEmployees')} /></Field>
          </div>
          {/* patch SUBTRADES: the trades on the master list + the service-area picker */}
          <div data-cp-trades="1" style={{ margin: '12px 0' }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: styles.text2, marginBottom: 6 }}>{t.tradesPerformed}</div>
            <TradeChips picked={cpTr.picked} kind={user.role === 'supplier' ? 'supplier' : 'sub'} onChange={pk => setCpTr({ ...cpTr, picked: pk })} />
            <input style={{ ...inputStyle, marginTop: 6 }} data-cp="tradeOther" placeholder={t.tradeOther || 'Other trade(s) — type them here'} value={cpTr.other} onChange={e => setCpTr({ ...cpTr, other: e.target.value })} />
          </div>
          {user.role === 'sub' && <div data-cp-worktypes="1" style={{ margin: '12px 0' }}>   {/* patch BIDKINDS: optional */}
            <div style={{ fontSize: 12, fontWeight: 600, color: styles.text2, marginBottom: 6 }}>{Ls('Types of work you do (optional)', 'Tipos de trabajo que hace (opcional)')}</div>
            <WorkTypeChips dataKey="profile" value={cpWt} onChange={setCpWt} /></div>}
          <AreaPicker value={cpArea} onChange={setCpArea} city={form.businessCity} />
          <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10 }}>{Ls('To change the e-mail you sign in with, call GrayCo at 901-585-0944.', 'Para cambiar el e-mail con el que entra, llame a GrayCo al 901-585-0944.')}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn size="sm" icon={Check} onClick={save}>{t.save}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setOpen(false)}>{t.cancel}</Btn>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ============================================================
   patch DENYNOTE (owner 12/3) — a COI / W-9 GrayCo denied (✕ Deny on ✅ Approvals in the CRM, wherever the file came from): a banner
   at the top (not a popup) until a newer one is sent — 📷 Upload a clearer copy (My Documents, that paper) or ✍ Enter it by hand (a short
   form, inline; GrayCo confirms it before it counts; the tax ID is never shown back in full). Server: subportal.js 'paper-notes' /
   'paper-typed' → netlify/functions/_lib/denynote.js. Loads once when the page opens and again after a document is saved — no timer.
   ============================================================ */
const DN_CLASS_ES = { 'Individual / sole proprietor': 'Persona / dueño único', 'C corporation': 'Corporación C', 'S corporation': 'Corporación S', 'Partnership': 'Sociedad', 'Trust / estate': 'Fideicomiso / sucesión', 'LLC — C corporation': 'LLC — corporación C', 'LLC — S corporation': 'LLC — corporación S', 'LLC — partnership': 'LLC — sociedad', 'LLC — single member': 'LLC — un solo miembro', 'Other': 'Otra' };   /* patch BIDES: shown in Spanish, the English value is what is saved */
const DN_CLASSES = ['Individual / sole proprietor', 'C corporation', 'S corporation', 'Partnership', 'Trust / estate', 'LLC — C corporation', 'LLC — S corporation', 'LLC — partnership', 'LLC — single member', 'Other'];
const DN_W = {
  en: { head: '⚠ GrayCo couldn\'t accept your {p} ({f}, {d})', up: '📷 Upload a clearer copy', type: '✍ Enter it by hand', ok: '✓ GrayCo has the {p} you typed in{m} — they will check it.', note: 'GrayCo checks what you type before it counts.',
    insurer: 'Insurance company', glPolicy: 'General liability policy #', glEach: 'General liability — each occurrence ($)', glAgg: 'General liability — aggregate ($)', wcPolicy: 'Workers\' comp policy # (if any)', wcEach: 'Workers\' comp — each accident ($)',
    autoPolicy: 'Auto policy # (if any)', autoCsl: 'Auto — combined single limit ($)', eff: 'Effective date', exp: 'Expiration date', agent: 'Agent name', agentPhone: 'Agent phone', holder: 'Is GrayCo listed as certificate holder / additional insured?', yes: 'Yes', no: 'No', pick: '— pick one —',
    legalName: 'Legal name (as on your tax return)', businessName: 'Business name / DBA (if different)', taxClass: 'Tax classification', address: 'Address, city, state, ZIP', tinType: 'Tax ID type', tin: 'Tax ID number (9 digits)', tinWhy: 'Kept private — GrayCo shows only the last 4.',
    signName: 'Type your full name to sign', signDate: 'Date', send: 'Send to GrayCo', cancel: 'Cancel', sending: 'Sending…',
    pMissing: '⚠ Your {p} is missing — GrayCo can\'t approve your bids until it\'s updated (you can still bid).', pExpired: '⚠ Your {p} expired {d} — GrayCo can\'t approve your bids until it\'s updated (you can still bid).', pDenied: '⚠ GrayCo couldn\'t accept your {p} — GrayCo can\'t approve your bids until it\'s updated (you can still bid).',
    wait: '⏳ Your bid for {j} is kept as a draft — it can\'t go through until GrayCo has a valid {p} on file.', ready: '✓ Your papers are on file — your bid for {j} is ready to send.', sendBid: '📨 Send my bid', pUp: '📷 Upload it', sent: '✓ Your bid for {j} was sent to GrayCo.',
    pWarn: 'ℹ No current workers\' comp on file — your bids still go through. If you have employees, upload your WC certificate; if you\'re exempt (sole proprietor, no employees), upload your exemption or tick "I\'m exempt" on the bid form.' },
  es: { head: '⚠ GrayCo no pudo aceptar su {p} ({f}, {d})', up: '📷 Subir una copia más clara', type: '✍ Escribirlo a mano', ok: '✓ GrayCo recibió el {p} que escribió{m} — lo van a revisar.', note: 'GrayCo revisa lo que escriba antes de que cuente.',
    insurer: 'Compañía de seguros', glPolicy: 'Póliza de responsabilidad general #', glEach: 'Responsabilidad general — por ocurrencia ($)', glAgg: 'Responsabilidad general — agregado ($)', wcPolicy: 'Póliza de compensación # (si tiene)', wcEach: 'Compensación — por accidente ($)',
    autoPolicy: 'Póliza de auto # (si tiene)', autoCsl: 'Auto — límite combinado ($)', eff: 'Fecha de inicio', exp: 'Fecha de vencimiento', agent: 'Nombre del agente', agentPhone: 'Teléfono del agente', holder: '¿GrayCo aparece como titular del certificado / asegurado adicional?', yes: 'Sí', no: 'No', pick: '— escoja —',
    legalName: 'Nombre legal (como en su declaración de impuestos)', businessName: 'Nombre del negocio / DBA (si es diferente)', taxClass: 'Clasificación de impuestos', address: 'Dirección, ciudad, estado, código postal', tinType: 'Tipo de número de impuestos', tin: 'Número de impuestos (9 dígitos)', tinWhy: 'Privado — GrayCo muestra solo los últimos 4.',
    signName: 'Escriba su nombre completo para firmar', signDate: 'Fecha', send: 'Enviar a GrayCo', cancel: 'Cancelar', sending: 'Enviando…',
    pMissing: '⚠ Falta su {p} — GrayCo no puede aprobar sus ofertas hasta que lo actualice (puede licitar igual).', pExpired: '⚠ Su {p} venció el {d} — GrayCo no puede aprobar sus ofertas hasta que lo actualice (puede licitar igual).', pDenied: '⚠ GrayCo no pudo aceptar su {p} — GrayCo no puede aprobar sus ofertas hasta que lo actualice (puede licitar igual).',
    wait: '⏳ Su oferta para {j} está guardada como borrador — no puede pasar hasta que GrayCo tenga un {p} válido.', ready: '✓ Sus documentos están en archivo — su oferta para {j} está lista.', sendBid: '📨 Enviar mi oferta', pUp: '📷 Subirlo', sent: '✓ Su oferta para {j} se envió a GrayCo.',
    pWarn: 'ℹ No tenemos compensación de trabajadores vigente — sus ofertas sí pasan. Si tiene empleados, suba su certificado; si está exento (dueño único, sin empleados), suba su exención o marque "Estoy exento" en la oferta.' },
};
function dnDate(v) { if (!v) return ''; const d = new Date(String(v).length === 10 ? v + 'T12:00:00' : v); return isNaN(d) ? '' : d.toLocaleDateString(dloc()); }
function DnForm({ W, paper, onDone, onCancel }) {
  const today = new Date().toISOString().slice(0, 10);
  const [v, setV] = useState(paper === 'w9' ? { tinType: 'ein', signDate: today } : {});
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = k => e => setV({ ...v, [k]: e.target.value });
  const inp = (k, extra) => <Field label={W[k]}><input data-dn-f={k} style={inputStyle} value={v[k] || ''} onChange={set(k)} autoComplete="off" {...(extra || {})} /></Field>;
  const sel = (k, opts) => <Field label={W[k]}><select data-dn-f={k} style={inputStyle} value={v[k] || ''} onChange={set(k)}>{opts.map(o => <option key={o[0]} value={o[0]}>{o[1]}</option>)}</select></Field>;
  async function send() {
    setErr(''); setBusy(true);
    try { const r = await api('paper-typed', { ...v, paper }); setV({}); onDone(r); }
    catch (e) { setErr((e && e.message) || Ls('Try again.', 'Intente de nuevo.')); setBusy(false); }
  }
  return (
    <div data-dn-form={paper} style={{ marginTop: 10 }}>
      <div style={{ fontSize: 13, color: styles.text2, marginBottom: 8 }}>{W.note}</div>
      {paper === 'w9' ? <>
        {inp('legalName', { maxLength: 120 })}{inp('businessName', { maxLength: 120 })}
        {sel('taxClass', [['', W.pick]].concat(DN_CLASSES.map(c => [c, curLang() === 'es' ? DN_CLASS_ES[c] || c : c])))}
        {inp('address', { maxLength: 200 })}
        {sel('tinType', [['ein', 'EIN'], ['ssn', 'SSN']])}
        {inp('tin', { type: 'password', inputMode: 'numeric', maxLength: 11, 'data-dn-tin': '1' })}
        <div style={{ fontSize: 12, color: styles.text2, margin: '-6px 0 10px' }}>{W.tinWhy}</div>
        {inp('signName', { maxLength: 80 })}{inp('signDate', { type: 'date' })}
      </> : <>
        {inp('insurer', { maxLength: 100 })}{inp('glPolicy', { maxLength: 60 })}{inp('glEach', { inputMode: 'decimal' })}{inp('glAgg', { inputMode: 'decimal' })}
        {inp('wcPolicy', { maxLength: 60 })}{inp('wcEach', { inputMode: 'decimal' })}{inp('autoPolicy', { maxLength: 60 })}{inp('autoCsl', { inputMode: 'decimal' })}
        {inp('eff', { type: 'date' })}{inp('exp', { type: 'date' })}{inp('agent', { maxLength: 80 })}{inp('agentPhone', { type: 'tel', maxLength: 30 })}
        {sel('holder', [['', W.pick], ['yes', W.yes], ['no', W.no]])}
      </>}
      {err && <div data-dn-err="1" role="alert" style={{ color: styles.red, fontWeight: 600, fontSize: 13, marginBottom: 8 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn data-dn-send={paper} onClick={send} disabled={busy}>{busy ? W.sending : W.send}</Btn>
        <Btn variant="ghost" onClick={onCancel}>{W.cancel}</Btn>
      </div>
    </div>
  );
}
/* patch BIDBLOCK: the server's papers check (the CRM's papers counted too; WC a warning unless GrayCo requires it) — the bid form follows it,
   not its own older list (which said "missing" for papers GrayCo has in the CRM, and required WC from everyone) */
function pwPublish(papers) { try { window.__gcPapers = papers; window.dispatchEvent(new Event('gc-papers-state')); } catch (e) { /* ignore */ } }
function usePaperState() {
  const [p, setP] = useState(() => { try { return window.__gcPapers || null; } catch (e) { return null; } });
  useEffect(() => { const f = () => { try { setP(window.__gcPapers || null); } catch (e) { /* ignore */ } }; window.addEventListener('gc-papers-state', f); return () => window.removeEventListener('gc-papers-state', f); }, []);
  return p;
}
function DeniedPapers({ t, docsKey, onUpload, showToast, onBidSent, quietMissing, quietWarn }) {
  /* patch SUBUX: on Open Jobs / My Documents "Your next steps" says what is missing once; the optional workers'-comp note lives there and in My Documents */
  const shown = p => !(p.state === 'missing' && (quietMissing || (quietWarn && p.warn)));
  const W = DN_W[t === T.es ? 'es' : 'en'];
  const [d, setD] = useState({ notices: [], waiting: [], papers: [], bidsWaiting: [] });
  const [open, setOpen] = useState('');
  const [n, setN] = useState(0);
  const [busy, setBusy] = useState('');
  useEffect(() => { let off = false; api('paper-notes', {}).then(r => { if (!off && r) { setD({ notices: r.notices || [], waiting: r.waiting || [], papers: r.papers || [], bidsWaiting: r.bidsWaiting || [] }); pwPublish(r.papers || []); } }).catch(() => {}); return () => { off = true; }; }, [docsKey, n]);
  useEffect(() => { const f = () => setN(x => x + 1); window.addEventListener('gc-papers-refresh', f); return () => window.removeEventListener('gc-papers-refresh', f); }, []);   /* a bid refused for papers: show it now (no timer) */
  if (!d.notices.length && !d.waiting.length && !d.papers.filter(shown).length && !d.bidsWaiting.length) return null;
  const pw = p => p === 'w9' ? 'W-9' : 'COI';
  const docType = k => k === 'w9' ? 'w9' : k === 'wc' ? 'insurance_workers_comp' : 'insurance_general';
  const pname = k => k === 'w9' ? 'W-9' : k === 'wc' ? (t === T.es ? 'compensación de trabajadores' : 'workers\' comp') : 'COI';
  const plist = P => { const a = P.map(p => pname(p.key)).filter((x, i, l) => l.indexOf(x) === i); return a.join(t === T.es ? ' y ' : ' and '); };
  async function sendBid(w) {
    setBusy(w.jobId);
    try { await api('paperwait-send', { jobId: w.jobId }); showToast(W.sent.replace('{j}', w.job)); setN(n + 1); if (onBidSent) onBidSent(); }
    catch (e) { showToast((e && e.message) || Ls('Try again.', 'Intente de nuevo.'), 'error'); setN(n + 1); }
    setBusy('');
  }
  return (
    <div id="bids-denied" data-denied-banner="1" style={{ background: '#FFF5F5', borderBottom: `2px solid ${styles.red}`, padding: '12px 16px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {d.notices.map(x => (
          <div key={x.key} data-denied={x.key} data-paper-kind={x.paper} role="alert" style={{ background: '#fff', border: `1px solid #FCA5A5`, borderRadius: styles.radius, padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, color: styles.red, fontSize: 15, lineHeight: 1.35 }}>{W.head.replace('{p}', pw(x.paper)).replace('{f}', x.file).replace('{d}', dnDate(x.date))}:</div>
            <div data-dn-reason="1" style={{ fontSize: 14, color: styles.text, margin: '4px 0 10px', lineHeight: 1.45 }}>{x.reason}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn data-dn-up={x.paper} onClick={() => onUpload(x.paper === 'w9' ? 'w9' : 'insurance_general')}>{W.up}</Btn>
              <Btn variant="secondary" data-dn-type={x.paper} onClick={() => setOpen(open === x.key ? '' : x.key)}>{W.type}</Btn>
            </div>
            {open === x.key && <DnForm W={W} paper={x.paper} onCancel={() => setOpen('')}
              onDone={r => { setOpen(''); showToast(W.ok.replace('{p}', pw(x.paper)).replace('{m}', r && r.tinMasked ? ' (' + r.tinMasked + ')' : '')); setN(n + 1); }} />}
          </div>
        ))}
        {d.papers.filter(shown).map(p => (   /* patch SUBUX: "Your next steps" says it once */
          <div key={'p' + p.key} data-paper-need={p.key} data-paper-state={p.state} role={p.warn ? undefined : 'alert'} style={{ background: p.warn ? '#FFFBEB' : '#fff', border: `1px solid ${p.warn ? '#FCD34D' : '#FCA5A5'}`, borderRadius: styles.radius, padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, color: p.warn ? '#92400E' : styles.red, fontSize: p.warn ? 14 : 15, lineHeight: 1.35 }} data-paper-warn={p.warn ? '1' : undefined}>{p.warn ? W.pWarn : (p.state === 'missing' ? W.pMissing : p.state === 'denied' ? W.pDenied : W.pExpired).replace('{p}', pname(p.key)).replace('{d}', dnDate(p.exp))}</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
              <Btn data-dn-up={'need-' + p.key} onClick={() => onUpload(docType(p.key))}>{W.pUp}</Btn>
              <Btn variant="secondary" data-dn-type={'need-' + p.key} onClick={() => setOpen(open === 'need-' + p.key ? '' : 'need-' + p.key)}>{W.type}</Btn>
            </div>
            {open === 'need-' + p.key && <DnForm W={W} paper={p.key === 'w9' ? 'w9' : 'coi'} onCancel={() => setOpen('')}
              onDone={r => { setOpen(''); showToast(W.ok.replace('{p}', p.key === 'w9' ? 'W-9' : 'COI').replace('{m}', r && r.tinMasked ? ' (' + r.tinMasked + ')' : '')); setN(n + 1); }} />}
          </div>
        ))}
        {d.bidsWaiting.map(w => (
          <div key={'bw' + w.jobId} data-bid-waiting={w.jobId} style={{ background: w.canSend ? styles.greenSoft : '#fff', border: `1px solid ${w.canSend ? styles.green : '#FCA5A5'}`, borderRadius: styles.radius, padding: '12px 14px' }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: w.canSend ? styles.green : styles.text, lineHeight: 1.4 }}>{w.canSend ? W.ready.replace('{j}', w.job) : W.wait.replace('{j}', w.job).replace('{p}', plist(w.papers))}</div>
            {w.canSend && <div style={{ marginTop: 8 }}><Btn data-bid-send={w.jobId} disabled={busy === w.jobId} onClick={() => sendBid(w)}>{busy === w.jobId ? W.sending : W.sendBid}</Btn></div>}
          </div>
        ))}
        {d.waiting.map((w, i) => (
          <div key={'w' + i} data-dn-typed={w.paper} style={{ background: styles.greenSoft, color: styles.green, border: `1px solid ${styles.green}`, borderRadius: styles.radius, padding: '10px 14px', fontSize: 14, fontWeight: 600 }}>
            {W.ok.replace('{p}', pw(w.paper)).replace('{m}', w.tinMasked ? ' (' + w.tinMasked + ')' : '')}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   patch SUBAUTO (owner 12/9) — "Your insurance expires on <date> — upload the new one": a banner at the top (not a popup) for each
   paper (insurance, workers' comp, license, W-9) that runs out within 30 days or has run out, with an Upload button (My Documents, that
   paper). It stays until GrayCo approves a newer one; a new one waiting for GrayCo says so. An expired paper the bids check already
   shows above (DeniedPapers) is not shown twice. Server: subportal.js 'doc-expiry' → netlify/functions/_lib/subauto.js. Loads when the
   page opens and after a document is saved — no timer.
   ============================================================ */
const DX_W = {
  en: { coi: 'insurance', wc: 'workers’ comp insurance', license: 'contractor license', w9: 'W-9',
    soon: 'Your {p} expires on {d} — upload the new one', late: 'Your {p} expired on {d} — upload the new one', today: 'Your {p} expires today — upload the new one',
    wait: 'GrayCo has your new {p} — they are checking it. Your {p} on file expires on {d}.', up: 'Upload' },
  es: { coi: 'seguro', wc: 'seguro de compensación al trabajador', license: 'licencia de contratista', w9: 'W-9',
    soon: 'Su {p} vence el {d} — suba el nuevo', late: 'Su {p} venció el {d} — suba el nuevo', today: 'Su {p} vence hoy — suba el nuevo',
    wait: 'GrayCo recibió su nuevo {p} — lo están revisando. Su {p} en archivo vence el {d}.', up: 'Subir' },
};
function dxDate(v, es) { if (!v) return ''; const d = new Date(String(v).slice(0, 10) + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString(es ? 'es-US' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' }); }
function DocExpiry({ lang, docsKey, onUpload }) {
  const es = lang === 'es', W = DX_W[es ? 'es' : 'en'];
  const [items, setItems] = useState([]);
  const papers = usePaperState();
  useEffect(() => { let off = false; api('doc-expiry', {}).then(r => { if (!off && r && Array.isArray(r.items)) setItems(r.items); }).catch(() => {}); return () => { off = true; }; }, [docsKey]);
  const shown = items.filter(x => !(x.state === 'expired' && Array.isArray(papers) && papers.some(p => p && p.key === x.paper && p.state === 'expired')));
  if (!shown.length) return null;
  return (
    <div id="bids-doc-expiry" data-doc-expiry="1" style={{ background: '#FFFBEB', borderBottom: '2px solid #F59E0B', padding: '12px 16px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {shown.map(x => {
          const p = W[x.paper] || x.paper, d = dxDate(x.exp, es);
          const line = (x.state === 'pending' ? W.wait : x.state === 'expired' ? W.late : x.days === 0 ? W.today : W.soon).split('{p}').join(p).replace('{d}', d);
          return (
            <div key={x.paper} data-doc-exp={x.paper} data-doc-state={x.state} role={x.state === 'expired' ? 'alert' : undefined}
              style={{ background: '#fff', border: `1px solid ${x.state === 'expired' ? '#FCA5A5' : '#FCD34D'}`, borderRadius: styles.radius, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 240px', fontWeight: 700, fontSize: 15, lineHeight: 1.35, color: x.state === 'expired' ? styles.red : x.state === 'pending' ? styles.text : '#92400E' }}>{line}</div>
              {x.state !== 'pending' && <Btn data-doc-up={x.type} style={{ color: '#1f2937' }} onClick={() => onUpload(x.type)}>{W.up}</Btn>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SubSettings({ t, user, subDocs, setSubDocs, bids, jobs, showToast, onSaveProfile, openType }) {
  const docs = subDocs[user.id] || [];
  const [adding, setAdding] = useState(!!openType);   // patch DENYNOTE: 📷 Upload a clearer copy opens the upload for that paper
  const [form, setForm] = useState({
    type: openType || 'w9', label: '', expirationDate: '', file: null,
  });
  const fileRef = useRef();

  async function handleFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > MAX_FILE) {
      showToast(t.fileTooLarge + Ls(' (50 MB at most)', ' (máximo 50 MB)'), 'error'); return;
    }
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result); r.onerror = rej;
      r.readAsDataURL(f);
    });
    setForm(fm => ({ ...fm, file: { name: f.name, size: f.size, type: f.type, dataUrl } }));   /* patch BIDSITEOK: what was typed while the file was read stays */
  }

  async function saveDoc() {
    if (!form.file) { showToast('Choose a file', 'error'); return; }
    const typeMeta = DOC_TYPES.find(d => d.id === form.type);
    if (typeMeta?.expires && !form.expirationDate) {
      showToast(Ls('This document type requires an expiration date.', 'Este tipo de documento necesita fecha de vencimiento.'), 'error'); return;
    }
    if (form.type === 'license' && !String(form.licNumber || '').trim()) { showToast(Ls('Type the license number.', 'Escriba el número de licencia.'), 'error'); return; }   /* patch TRADELIC */
    const newDoc = {
      id: newId('d'),
      type: form.type,
      label: form.label || docTypeLabel(form.type, t),
      fileName: form.file.name,
      fileSize: form.file.size,
      fileType: form.file.type,
      dataUrl: form.file.dataUrl,
      expirationDate: form.expirationDate || null,
      uploadedAt: new Date().toISOString(),
      ...(form.type === 'license' ? { licNumber: String(form.licNumber || '').trim(), licState: String(form.licState || '').trim().toUpperCase().slice(0, 2), licTrades: form.licTrades || [] } : {}),   /* patch TRADELIC: the number + the trades it covers */
    };
    // Remove any existing doc of the same required type (replace it)
    const typeIsRequired = DOC_TYPES.find(d => d.id === form.type)?.required;
    const newDocs = typeIsRequired
      ? [...docs.filter(d => d.type !== form.type), newDoc]
      : [...docs, newDoc];
    try { await saveSubDocs(user.id, newDocs); } catch (e) { showToast((e && e.message) || Ls('Not saved. Try again.', 'No se guardó. Intente de nuevo.'), 'error'); return; }   /* patch BIDSITEOK: never "saved" when it was not */
    setSubDocs({ ...subDocs, [user.id]: newDocs });
    setAdding(false);
    setForm({ type: 'w9', label: '', expirationDate: '', file: null });
    showToast(Ls('Document saved.', 'Documento guardado.'));
  }

  const [delAsk, setDelAsk] = useState('');   /* patch SUBUX: delete asks inline ("Delete it? Yes · Keep"), no browser pop-up */
  async function removeDoc(id) {
    setDelAsk('');
    const newDocs = docs.filter(d => d.id !== id);
    try { await saveSubDocs(user.id, newDocs); } catch (e) { showToast((e && e.message) || Ls('Not saved. Try again.', 'No se guardó. Intente de nuevo.'), 'error'); return; }
    setSubDocs({ ...subDocs, [user.id]: newDocs });
    showToast(Ls('Document removed.', 'Documento eliminado.'));
  }

  function downloadDoc(doc) {
    openFile(doc.dataUrl, doc.fileName);
  }

  const check = hasCurrentRequired(user.id, subDocs);
  /* patch SUBUX: the status box follows the server's papers check (as the bid does): EVERY paper that stops a bid is named (it named only the
     first), and workers' comp is "only if you have employees" unless GrayCo requires it (it said "required" while bids went through) */
  const ssPapers = usePaperState();
  const ssLbl = k => docTypeLabel(k === 'w9' ? 'w9' : k === 'coi' ? 'insurance_general' : 'insurance_workers_comp', t);
  const ssBad = Array.isArray(ssPapers)
    ? ssPapers.filter(p => !p.warn).map(p => ssLbl(p.key) + (p.state === 'expired' ? ' (' + Ls('expired', 'vencido') + ')' : p.state === 'denied' ? ' (' + Ls('not accepted — upload a clearer copy', 'no aceptado — suba una copia más clara') + ')' : ''))
    : missingPapers(user.id, subDocs, t).filter(x => x.indexOf(docTypeLabel('insurance_workers_comp', t)) !== 0);
  const ssWcReq = Array.isArray(ssPapers) && ssPapers.some(p => p.key === 'wc' && !p.warn);

  // Compute portal stats for this sub — bids, acceptance, wins
  const myBids = (bids || []).filter(b => b.userId === user.id);
  const acceptedBids = myBids.filter(b => b.accepted);
  const pendingBids = myBids.filter(b => !b.accepted && !b.rejected);
  // Jobs the sub won = jobs where their accepted bid is on a job with status 'won'
  const wonJobs = acceptedBids.filter(b => {
    const j = (jobs || []).find(x => x.id === b.jobId);
    return j && j.status === 'won';
  });
  const winRate = myBids.length ? Math.round((acceptedBids.length / myBids.length) * 100) : 0;
  const totalWonValue = wonJobs.reduce((s, b) => s + (b.amount || 0), 0);

  const statCardStyle = {
    background: '#fff', border: `1px solid ${styles.border}`, borderRadius: styles.radius,
    padding: '14px 16px', boxShadow: styles.shadowSm,
  };

  return (
    <div>
      <SectionHeader icon={Settings} title={t.mySettings} count={docs.length} />
      {(user.role === 'sub' || user.role === 'supplier') && onSaveProfile && <CompanyProfileCard t={t} user={user} onSave={onSaveProfile} showToast={showToast} docs={docs} />}
      {(user.role === 'sub' || user.role === 'supplier') && onSaveProfile && <SpProfileCard user={user} onSave={onSaveProfile} showToast={showToast} />}   {/* patch SUBPRICE */}
      {user.role === 'sub' && onSaveProfile && <SchedTextsCard user={user} onSave={onSaveProfile} showToast={showToast} />}   {/* patch SCHEDPLUS */}
      {(user.role === 'sub' || user.role === 'supplier') && a2hsAvailable() && (   /* patch A2HS: the permanent link in My Settings */
        <div id="bids-a2-settings" style={{ marginBottom: 18, padding: '12px 14px', border: `1px dashed ${styles.border}`, borderRadius: styles.radius, background: '#fff', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', fontSize: 14 }}>
          <span>{A2T[t === T.es ? 'es' : 'en'].why}</span>
          <Btn size="sm" variant="secondary" onClick={a2hsOpen}>📲 {A2T[t === T.es ? 'es' : 'en'].btn}</Btn>
        </div>
      )}

      {/* PORTAL STATS — sub's bid history at a glance */}
      <Card style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <TrendingUp size={18} color={styles.accent} />
          <h3 style={{
            fontFamily: styles.fontBody, fontSize: 17, fontWeight: 700,
            letterSpacing: '-0.02em', color: styles.text, margin: 0,
          }}>{t.myStats}</h3>
          <span style={{ fontSize: 11, color: styles.text3 }}>· {t.portalActivity}</span>
        </div>

        {myBids.length === 0 ? (
          <div style={{
            padding: 20, textAlign: 'center', color: styles.text2, fontSize: 13,
            background: styles.surface, borderRadius: styles.radius,
          }}>{t.statsNoData}</div>
        ) : (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10,
          }}>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: styles.text2, letterSpacing: '-0.005em' }}>{t.statsBidsSubmitted}</div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: styles.navy, marginTop: 4 }}>
                {myBids.length}
              </div>
            </div>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: styles.text2, letterSpacing: '-0.005em' }}>{t.statsJobsWon}</div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: '#065F46', marginTop: 4 }}>
                {wonJobs.length}
              </div>
            </div>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: styles.text2, letterSpacing: '-0.005em' }}>{t.statsBidsPending}</div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: styles.accent, marginTop: 4 }}>
                {pendingBids.length}
              </div>
            </div>
            <div style={statCardStyle}>
              <div style={{ fontSize: 11, color: styles.text2, letterSpacing: '-0.005em' }}>{t.statsWinRate}</div>
              <div style={{ fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: styles.navy, marginTop: 4 }}>
                {winRate}%
              </div>
            </div>
            {totalWonValue > 0 && (
              <div style={{ ...statCardStyle, gridColumn: 'span 2' }}>
                <div style={{ fontSize: 11, color: styles.text2, letterSpacing: '-0.005em' }}>{t.statsTotalValue}</div>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 26, fontWeight: 700, color: '#065F46', marginTop: 4 }}>
                  ${totalWonValue.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 0})}
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Status banner — patch SUPPLIER: a supplier needs no COI; a W-9 helps */}
      {user.role === 'supplier' ? (
        <div data-supplier-docs="1" style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 6, padding: '12px 16px', marginBottom: 16, fontSize: 13, color: '#1E3A8A' }}>
          {t.supDocsNote}
        </div>
      ) : !ssBad.length ? (
        <div data-docs-ok="1" style={{
          background: '#D1FAE5', border: '1px solid #6EE7B7', borderRadius: 6,
          padding: '12px 16px', marginBottom: 16, fontSize: 13, color: '#065F46',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <Check size={16} /> <strong>{t.allCurrent}</strong>
        </div>
      ) : (
        <div style={{
          background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: 6,
          padding: '12px 16px', marginBottom: 16, fontSize: 13, color: styles.red,
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <AlertCircle size={16} style={{ flex: '0 0 16px' }} /> <span data-docs-missing="1"><strong>{Ls('Needed before GrayCo can approve your bids:', 'Falta para que GrayCo apruebe sus ofertas:')}</strong> {ssBad.join(', ')}</span>
        </div>
      )}

      {/* Required types guide */}
      {user.role !== 'supplier' && <div style={{
        background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 6,
        padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#92400E',
      }}>
        <strong>{t.docsRequired}</strong> {(ssWcReq ? REQUIRED_DOC_TYPES : ['w9', 'insurance_general']).map(typeId => docTypeLabel(typeId, t)).join(', ')}
        {!ssWcReq && <span data-docs-wcnote="1"> · {Ls('Workers\' comp: only if you have employees (or upload your exemption).', 'Compensación de trabajadores: solo si tiene empleados (o suba su exención).')}</span>}
      </div>}

      {!adding && (
        <Btn icon={Plus} data-doc-add="1" onClick={() => setAdding(true)} style={{ marginBottom: 16 }}>
          {t.uploadDoc}
        </Btn>
      )}

      {adding && (
        <Card style={{ marginBottom: 16 }}>
          <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
            <Upload size={18} /> {t.uploadDoc}
          </h3>
          <Field label={t.docType} required>
            <select style={inputStyle} value={form.type} data-doc-type="1"
              onChange={e => setForm({ ...form, type: e.target.value })}>
              {DOC_TYPES.map(d => (
                <option key={d.id} value={d.id}>
                  {docTypeLabel(d.id, t)}{d.required ? ' ★' : ''}
                </option>
              ))}
            </select>
          </Field>
          {form.type === 'license' && <LicDocFields value={form} onChange={v => setForm(f => ({ ...f, licNumber: v.licNumber, licState: v.licState, licTrades: v.licTrades }))} userTrades={user.trades} />}   {/* patch TRADELIC */}
          {form.type === 'other' && (
            <Field label={t.docLabel}>
              <input style={inputStyle} value={form.label}
                onChange={e => setForm({ ...form, label: e.target.value })}
                placeholder="e.g. Business tax license" />
            </Field>
          )}
          {DOC_TYPES.find(d => d.id === form.type)?.expires && (
            <Field label={t.expirationDate} required>
              <input style={inputStyle} type="date" value={form.expirationDate} data-doc-exp="1"
                onChange={e => setForm({ ...form, expirationDate: e.target.value })} />
            </Field>
          )}
          <Field label="File (PDF or image)">
            <input ref={fileRef} type="file" data-doc-file="1"
              accept="application/pdf,image/*"
              onChange={handleFile}
              style={{ fontSize: 13 }} />
            {form.file && (
              <div data-doc-picked="1" style={{ fontSize: 12, color: styles.text2, marginTop: 6 }}>
                ✓ {form.file.name} ({(form.file.size / 1024).toFixed(0)} KB)
              </div>
            )}
          </Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <Btn icon={Check} data-doc-save="1" onClick={saveDoc}>{t.save}</Btn>
            <Btn variant="ghost" onClick={() => { setAdding(false); setForm({ type: 'w9', label: '', expirationDate: '', file: null }); }}>
              {t.cancel}
            </Btn>
          </div>
        </Card>
      )}

      {docs.length === 0 ? (
        <EmptyState icon={FileText} message={t.noDocsYet} />
      ) : (
        <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {docs.map(doc => {
            const st = docStatus(doc);
            let badgeColor = styles.text2, badgeLabel = t.docNoExp;
            if (st.kind === 'expired') { badgeColor = styles.red; badgeLabel = t.docExpired; }
            else if (st.kind === 'rejected') { badgeColor = styles.red; badgeLabel = t.docRejected; }
            else if (st.kind === 'expiring') { badgeColor = '#CA8A04'; badgeLabel = `${t.docExpiringSoon} (${st.days}d)`; }
            else if (st.kind === 'current') { badgeColor = styles.green; badgeLabel = t.docCurrent; }
            return (
              <Card key={doc.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                  <Badge color={DOC_TYPES.find(d => d.id === doc.type)?.color || styles.navy}>
                    {docTypeLabel(doc.type, t)}
                  </Badge>
                  <Badge color={badgeColor}>{badgeLabel}</Badge>
                </div>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 15, fontWeight: 600, marginBottom: 4 }}>
                  {doc.label}
                </div>
                <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10 }}>
                  {doc.fromCrm && <span data-doc-crm="1" style={{ fontWeight: 700, color: styles.green }}>{Ls('✓ On file with GrayCo •', '✓ En archivo con GrayCo •')} </span>}{doc.fileName}{doc.fileSize ? <> • {(doc.fileSize / 1024).toFixed(0)} KB</> : null}
                  {doc.expirationDate && <> • {t === T.es ? 'Vence' : 'Expires'} {new Date(String(doc.expirationDate).length === 10 ? doc.expirationDate + 'T12:00:00' : doc.expirationDate).toLocaleDateString(dloc())}</>}   {/* patch SUBUX: a plain date read as UTC showed the day before in Memphis */}
                </div>
                {st.kind === 'rejected' && <div style={{ fontSize: 13, color: styles.red, fontWeight: 600, marginBottom: 10 }}>{/\b(upload|enter)\b/i.test(st.reason) ? t.docRejectedWhy.split(':')[0] + ': ' + st.reason : t.docRejectedWhy.replace('{r}', st.reason)}</div>}
                <div style={{ display: 'flex', gap: 6 }}>
                  {doc.dataUrl && <Btn size="sm" icon={Download} onClick={() => downloadDoc(doc)}>{Ls('View', 'Ver')}</Btn>}
                  {!doc.fromCrm && delAsk !== doc.id && <Btn size="sm" variant="ghost" icon={Trash2} data-doc-del={doc.id} onClick={() => setDelAsk(doc.id)}>{t.delete}</Btn>}
                  {!doc.fromCrm && delAsk === doc.id && <span data-doc-delask={doc.id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, fontWeight: 600 }}>{Ls('Delete it?', '¿Eliminarlo?')}
                    <Btn size="sm" variant="danger" data-doc-delyes={doc.id} onClick={() => removeDoc(doc.id)}>{Ls('Yes, delete', 'Sí, eliminar')}</Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setDelAsk('')}>{Ls('Keep it', 'Conservar')}</Btn></span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   TEAM PAGE — admins edit phone numbers and titles for PMs
   ============================================================ */
function TeamPage({ t, users, setUsers, showToast }) {
  const admins = users.filter(u => u.role === 'admin' && !u.pickOnly);   /* patch PICKROLES: a pick-only person has no bid-site profile to edit */
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ phone: '', title: '' });

  function startEdit(u) {
    setEditing(u.id);
    setForm({ phone: u.phone || '', title: u.title || '' });
  }
  function save() {
    setUsers(users.map(u => u.id === editing ? { ...u, ...form } : u));
    setEditing(null);
    showToast(t.contactSaved);
  }

  return (
    <div>
      <SectionHeader icon={Shield} title={t.teamMembers} count={admins.length} />
      <div style={{
        background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 6,
        padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#92400E',
      }}>
        {Ls('These contact details show on every job so subcontractors can call the right PM.', 'Estos datos de contacto salen en cada trabajo para que los subcontratistas llamen al PM correcto.')}
        {Ls('Update phone numbers and titles here. To add or remove a GrayCo person, use the CRM: 💎 → Team access.', 'Actualice teléfonos y puestos aquí. Para agregar o quitar a alguien de GrayCo, use el CRM: 💎 → Team access.')}
      </div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
        {admins.map(u => (
          <Card key={u.id}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{
                width: 44, height: 44, background: styles.accent, borderRadius: 6,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontFamily: styles.fontDisplay, fontSize: 20, fontWeight: 700, color: styles.navy,
              }}>
                {u.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600 }}>{u.name}</div>
                <div style={{ fontSize: 12, color: styles.text2 }}>{u.title || 'Admin'}</div>
              </div>
            </div>

            {editing === u.id ? (
              <>
                <Field label={t.title_field}>
                  <input style={inputStyle} value={form.title}
                    onChange={e => setForm({ ...form, title: e.target.value })}
                    placeholder="Project Manager" />
                </Field>
                <Field label={t.phone}>
                  <input style={inputStyle} value={form.phone}
                    onChange={e => setForm({ ...form, phone: e.target.value })}
                    placeholder="901-555-0100" />
                </Field>

                <div style={{ display: 'flex', gap: 8 }}>
                  <Btn size="sm" icon={Check} onClick={save}>{t.save}</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setEditing(null)}>{t.cancel}</Btn>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: styles.text2 }}>
                    <Phone size={13} /> {u.phone || <em style={{ color: styles.red }}>{Ls('No phone set', 'Sin teléfono')}</em>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: styles.text2 }}>
                    <Mail size={13} /> {u.email}
                  </div>
                </div>
                <Btn size="sm" variant="ghost" icon={Edit3} onClick={() => startEdit(u)}>
                  {t.updateContact}
                </Btn>
              </>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   INVITE PANEL — admin invites subs by email; generates a shareable link
   ============================================================ */
/* ═══ patch INVGROUPS (owner 11/23 "have we this where I can invite all subs, or recent invitees too, or if I have a special group of who I
   usually invite let them be group 1"): 👥 Pick several on ✉️ Invite Subs — every sub / supplier we know with an e-mail (portal accounts +
   the CRM's sub list), grouped by trade, ⭐ Preferred first, ⛔ Do not use never listed or sent; quick picks (All subs · This job's trades ·
   ⭐ Preferred · 🕘 Recent invitees) like the staff CRM's ✉️ Invite subs picker; 💾 saved groups (server-side, every admin sees them;
   delete = archive). Sends only on the admin's click, after one inline "Invite N?" step, in chunks of ≤100 through invite-send. */
const IG_CHUNK = 100, IG_RECENT_DAYS = 90;
const igOkMail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function igTrades(v) { return (Array.isArray(v) ? v : String(v || '').split(/\s*[,;\/]\s*/)).map(x => String(x || '').trim()).filter(Boolean); }
/* patch BIDINVITE2 (owner 12/4): whole trades (the CRM's canonical list, /invite-fit.js) — never a loose substring either way; and nobody who is
   a permit / government office or a rental / service vendor (dumpster, porta-john, equipment) is offered or bulk-invited */
const IVF = () => (typeof window !== 'undefined' && window._gcInviteFit) || null;
/* patch INVONCE: "Invite all <trade>" lists only subs whose listed trade IS that trade (the master list / its aliases) */
function igStrict(trades, wanted) { const F = IVF(); return F && F.strictHit ? F.strictHit(trades, wanted) : igTradeHit(trades, wanted); }
function igTradeHit(trades, wanted) { const F = IVF(); return F ? F.tradeHit(trades, wanted) : trades.some(tr => tradeMine(tr, wanted)); }
/* patch TRADELIC: a sub's trades minus the licensed ones (Electrical / HVAC / new-construction Plumbing) it has no license on file for */
function igLicFree(x) { const T = stTC(), need = (x && x.licNeeded) || []; if (!need.length || !T) return (x && x.trades) || []; return (x.trades || []).filter(tr => !T.canonOne(tr, window._gcTradesVocab || null).ids.some(id => need.indexOf(id) > -1)); }
function ivBlocked(x) { const F = IVF(); return (x && x.noInvite) || (F ? F.blocked(x) : ''); }
const invLive = i => !!i && !i.archivedAt;   /* a removed (archived) invite is no invite */
function igNextName(groups) { let n = 1; const used = new Set(groups.map(g => String(g.name).toLowerCase())); while (used.has('group ' + n)) n++; return 'Group ' + n; }
function InviteBulk({ t, job, invites, setInvites, users, showToast, crmDir, loadDir }) {
  const [open, setOpen] = useState(false);
  /* patch BIDKINDS (owner 12/11): this job's preferred group — ⭐ Commercial preferred, or 🏠 Residential preferred on a residential job */
  const grp = favGroupOf(job), fvB = useFavs();
  const gf = x => !!x && x.flag !== 'dnu' && (grp === 'residential' ? x.flagRes === 'preferred' : x.flag === 'preferred');
  const isPrivate = job.visibility === 'private' && !(job.draft === true || job.status === 'draft');
  useEffect(() => { if (isPrivate) loadDir(); }, [isPrivate]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState('');
  const [trade, setTrade] = useState('');
  const [view, setView] = useState('');          /* '' (everyone) | 'recent' — the recent view lists newest first */
  const [kind, setKind] = useState('sub');       /* 🔨 subs / 🧱 suppliers */
  const [sel, setSel] = useState({});            /* email → entry */
  const [confirmN, setConfirmN] = useState(false);
  const [prog, setProg] = useState(null);        /* { done, total, mailed, skipped, failed, end } */
  const [groups, setGroups] = useState(null);
  const [naming, setNaming] = useState(null);    /* the "Save as group" name box */
  const [edit, setEdit] = useState(null);        /* { id, name } while editing a saved group */
  const [note, setNote] = useState('');
  function loadGroups() { api('invite-groups', { op: 'get' }).then(r => setGroups(r.groups || [])).catch(e => { setGroups([]); showToast(e.message || Ls('Could not load the groups.', 'No se pudieron cargar los grupos.'), 'error'); }); }
  function toggleOpen() { if (!open) { loadDir(); if (groups === null) loadGroups(); } setOpen(!open); }
  const invitedHere = React.useMemo(() => { const m = {}; invites.forEach(i => { if (invLive(i) && i.jobId === job.id && i.email) m[String(i.email).toLowerCase()] = i; }); return m; }, [invites, job.id]);
  const recent = React.useMemo(() => {   /* invited to OTHER bid jobs in the last 90 days, newest first */
    const cut = Date.now() - IG_RECENT_DAYS * 864e5, m = {};
    invites.filter(invLive).forEach(i => { const e = String(i.email || '').toLowerCase(), at = Date.parse(i.createdAt || i.mailedAt || '') || 0;
      if (!igOkMail(e) || i.jobId === job.id || at < cut) return; if (!m[e] || m[e].at < at) m[e] = { at, inv: i }; });
    return m;
  }, [invites, job.id]);
  /* everyone, one row per e-mail; a CRM ⛔ Do-not-use flag on that e-mail wins */
  const pool = React.useMemo(() => {
    const m = {};
    const put = (e, x) => { e = String(e || '').toLowerCase().trim(); if (!igOkMail(e)) return; const o = m[e] || (m[e] = { email: e, name: '', company: '', trades: [], kind: 'sub', flag: '' });
      if (!o.company && x.company) o.company = x.company; if (!o.name && x.name) o.name = x.name;
      igTrades(x.trades).forEach(tr => { if (!o.trades.some(y => y.toLowerCase() === tr.toLowerCase())) o.trades.push(tr); });
      if (x.kind === 'supplier') o.kind = 'supplier'; if (x.flag === 'dnu' || (x.flag === 'preferred' && o.flag !== 'dnu')) o.flag = x.flag;
      if (x.flagRes === 'preferred') o.flagRes = 'preferred';   /* patch BIDKINDS */
      if (!o.blocked) o.blocked = ivBlocked({ email: e, name: x.name, company: x.company, trades: igTrades(x.trades), noInvite: x.noInvite });   /* patch BIDINVITE2 */
      if (Array.isArray(x.licNeeded) && x.licNeeded.length) { o.licNeeded = x.licNeeded; o.licText = x.licNeededText || ''; } };   /* patch TRADELIC: ⚠ License needed */
    (users || []).forEach(u => { if (u && (u.role === 'sub' || u.role === 'supplier')) { put(u.email, { name: u.name, company: u.company, trades: Array.isArray(u.trades) ? u.trades : u.trade, kind: u.role, flag: fvB.isFav(u) ? 'preferred' : '', flagRes: fvB.isFav(u, 'residential') ? 'preferred' : '' });   /* patch BIDKINDS: + the bid-site stars */
      try { const T = stTC(), o = m[String(u.email || '').toLowerCase().trim()]; if (T && o) { const f = T.areaFit(job, u, window._gcTradesVocab); if (f === 'in' || !o.area) o.area = f; } } catch (e) { /* ignore */ } } });   /* patch SUBTRADES: 📍 their service area vs the job */
    (crmDir || []).forEach(c => put(c.email, { name: c.name, company: c.company || c.name, trades: c.trade, flag: c.flag, flagRes: c.flagRes, noInvite: c.noInvite, licNeeded: c.licNeeded, licNeededText: c.licNeededText }));
    (crmDir || []).forEach(c => { const o = m[String(c.email || '').toLowerCase().trim()]; if (o && c.area && c.area !== 'unknown' && o.area !== 'in') o.area = c.area; });
    Object.keys(recent).forEach(e => { const i = recent[e].inv; put(e, { company: i.company, kind: i.as === 'supplier' ? 'supplier' : 'sub' }); });
    (groups || []).forEach(g => (g.members || []).forEach(x => put(x.email, { name: x.name, company: x.company })));
    return m;
  }, [users, crmDir, recent, groups, fvB.loaded, fvB.n, fvB.nRes]);   // eslint-disable-line react-hooks/exhaustive-deps
  const label = x => x.company || x.name || x.email;
  const usable = x => x.flag !== 'dnu' && !x.blocked && !invitedHere[x.email];
  const ofKind = React.useMemo(() => Object.values(pool).filter(x => x.flag !== 'dnu' && !x.blocked && x.kind === kind), [pool, kind]);   /* patch BIDINVITE2: no permit office / rental vendor */
  const allTrades = React.useMemo(() => { const m = {}; ofKind.forEach(x => x.trades.forEach(tr => { m[tr.toLowerCase()] = m[tr.toLowerCase()] || tr; })); return Object.values(m).sort((a, b) => a.localeCompare(b)); }, [ofKind]);
  /* patch SITETRADES: the trade filter is the ONE master list (/trades-core.js), grouped (Site & civil · Structure · …); a typed trade that maps to no master trade stays under "Other (typed)" */
  const tradeGroups = React.useMemo(() => { const T = stTC(); if (!T) return null; const V = window._gcTradesVocab || null;
    const G = T.groups(V, kind === 'supplier' ? 'supplier' : 'sub').map(g => ({ id: g.id, label: curLang() === 'es' ? g.es : g.en, trades: g.trades.map(x => x.en) }));
    const other = allTrades.filter(tr => !T.canonOne(tr, V).ids.length);
    return other.length ? G.concat([{ id: 'typed', label: curLang() === 'es' ? 'Otros (escritos)' : 'Other (typed)', trades: other }]) : G; }, [allTrades, kind]);
  const jobTrades = tradeList(job.tradesSought || job.trades);
  const shown = React.useMemo(() => {
    const s = q.trim().toLowerCase();
    let l = ofKind.filter(x => (!s || [x.company, x.name, x.email, x.trades.join(' ')].join(' ').toLowerCase().includes(s)) && (!trade || igTradeHit(x.trades, [trade])));
    if (view === 'recent') return l.filter(x => recent[x.email]).sort((a, b) => recent[b.email].at - recent[a.email].at);
    const ar = x => (x.area === 'in' ? 0 : x.area === 'out' ? 2 : 1);   /* patch SUBTRADES: in their service area first, outside last — nobody dropped */
    return l.sort((a, b) => (gf(a) ? 0 : 1) - (gf(b) ? 0 : 1) || ar(a) - ar(b) || label(a).localeCompare(label(b)));   /* patch BIDKINDS: this job's preferred group first */
  }, [ofKind, q, trade, view, recent, grp]);   // eslint-disable-line react-hooks/exhaustive-deps
  const byTrade = React.useMemo(() => {   /* grouped by trade (its first trade); ⭐ Preferred first inside each */
    if (view === 'recent') return [['🕘 ' + (t.igRecent || 'Recent invitees'), shown]];
    const m = {}; shown.forEach(x => { const k = x.trades[0] || ''; (m[k] = m[k] || []).push(x); });
    return Object.keys(m).sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1) || a.localeCompare(b)).map(k => [k || (t.igNoTrade || 'No trade on file'), m[k]]);
  }, [shown, view]);
  const selList = Object.values(sel).filter(usable);
  function pickMany(list, how) {
    const m = {}; list.filter(usable).forEach(x => { m[x.email] = x; }); setSel(m); setConfirmN(false); setProg(null); setNote(how || '');
  }
  function quick(k) {
    setQ(''); setTrade(''); setEdit(null);
    if (k === 'recent') { setView('recent'); pickMany(ofKind.filter(x => recent[x.email]), ''); return; }
    setView('');
    if (k === 'all') pickMany(ofKind);
    else if (k === 'trades') pickMany(ofKind.filter(x => igTradeHit(igLicFree(x), jobTrades)));   /* patch TRADELIC: not for a licensed trade without the license on file (tick them by hand if you must) */
    else if (k === 'preferred') pickMany(ofKind.filter(gf));   /* patch BIDKINDS: this job's group */
  }
  function toggle(x) { if (!usable(x)) return; setConfirmN(false); setSel(p => { const n = { ...p }; if (n[x.email]) delete n[x.email]; else n[x.email] = x; return n; }); }
  function memberNote(g) {
    const ms = (g.members || []).map(x => pool[String(x.email).toLowerCase()]).filter(Boolean);
    const dnu = ms.filter(x => x.flag === 'dnu').length, done = ms.filter(x => x.flag !== 'dnu' && invitedHere[x.email]).length, bl = ms.filter(x => x.flag !== 'dnu' && x.blocked).length;
    return [dnu ? '⛔ ' + dnu + ' ' + (t.igDnuNote || 'in this group marked Do not use — not invited') : '', bl ? '🚫 ' + bl + ' ' + (t.igBlockedNote || 'in this group are not subs (permit office / rental vendor) — not invited') : '', done ? done + ' ' + (t.igAlready || 'already invited to this job') : ''].filter(Boolean).join(' · ');
  }
  function chip(g) {
    setView(''); setQ(''); setTrade(''); setEdit(null);
    const ms = (g.members || []).map(x => pool[String(x.email).toLowerCase()]).filter(Boolean);
    if (ms.some(x => x.kind !== kind) && !ms.some(x => x.kind === kind)) setKind(ms[0].kind);
    pickMany(ms, memberNote(g));
  }
  function editGroup(g) { chip(g); setEdit({ id: g.id, name: g.name }); setNaming(null); }
  async function saveGroup(id, name) {
    const nm = String(name || '').trim(); if (!nm) { showToast(t.igNeedName || 'Give the group a name.', 'error'); return; }
    const members = Object.values(sel).filter(x => x.flag !== 'dnu' && !x.blocked).map(x => ({ email: x.email, name: x.name, company: x.company }));
    if (!members.length) { showToast(t.igNoneSel || 'Pick someone first.', 'error'); return; }
    try { const r = await api('invite-groups', { op: 'save', group: { id: id || '', name: nm, members } }); setGroups(r.groups || []); setNaming(null); setEdit(null); showToast('💾 ' + nm + ' — ' + members.length); }
    catch (e) { showToast(e.message || Ls('Could not save the group.', 'No se pudo guardar el grupo.'), 'error'); }
  }
  async function delGroup(id) {
    try { const r = await api('invite-groups', { op: 'archive', id }); setGroups(r.groups || []); setEdit(null); setSel({}); setNote(''); showToast(t.igDeleted || 'Group deleted (kept in the archive).'); }
    catch (e) { showToast(e.message || Ls('Could not delete the group.', 'No se pudo eliminar el grupo.'), 'error'); }
  }
  async function send() {
    const list = selList.slice(); if (!list.length) return;
    setConfirmN(false);
    const st = { done: 0, total: list.length, mailed: 0, skipped: 0, failed: 0, end: false }; setProg({ ...st });
    const parts = [];
    ['sub', 'supplier'].forEach(k => { const l = list.filter(x => x.kind === k); for (let i = 0; i < l.length; i += IG_CHUNK) parts.push([k, l.slice(i, i + IG_CHUNK)]); });
    const got = [];
    for (const [k, part] of parts) {
      try {
        const r = await api('invite-send', { jobId: job.id, emails: part.map(x => x.email), as: k, skipDnu: true });
        (r.invites || []).forEach(g => got.push(g)); st.mailed += r.mailed || 0; st.queued = (st.queued || 0) + (r.queued || 0); st.skipped += (r.skippedDnu || 0) + (r.skippedBlocked || 0) + ((r.licSkipped || []).length);
        if (r.licSkippedMsg || r.licWarnMsg) showToast([r.licSkippedMsg, r.licWarnMsg].filter(Boolean).join(' '), 'error');   /* patch TRADELIC */
      } catch (e) { st.failed += part.length; showToast(e.message || Ls('Could not send some invites.', 'No se pudieron enviar algunas invitaciones.'), 'error'); }
      st.done += part.length; setProg({ ...st });
    }
    if (got.length) setInvites(prev => { const next = [...prev.filter(i => !got.some(g => g.id === i.id)), ...got]; try { rememberLoaded(['invites'], { invites: next }); } catch (e) {} return next; });
    st.end = true; setProg({ ...st }); setSel({}); setNote('');
    showToast('✉️ ' + got.length + ' ' + (t.igInvited || 'invited') + (st.mailed ? ' · ' + st.mailed + ' ' + (t.mailedL || 'e-mailed') : '') + invQueuedNote(st.queued));
  }
  const who = kind === 'supplier' ? (t.igSuppliers || 'suppliers') : (t.igSubs || 'subs');
  const pill = (on, extra) => ({ border: `1px solid ${on ? styles.accent : styles.border}`, background: on ? '#FFFBEB' : '#fff', borderRadius: 999, padding: '5px 10px', cursor: 'pointer', fontWeight: 700, fontSize: 12, ...(extra || {}) });
  const n = selList.length, busy = prog && !prog.end;
  return (
    <>
    {/* patch BIDKINDS: a private job → one tap picks this job's preferred group and asks the usual "Invite N?" (the same invite-send and e-mail as today) */}
    {isPrivate && (() => { const gl = Object.values(pool).filter(x => gf(x) && usable(x)); return (
      <button type="button" data-ig-group={grp} disabled={!gl.length || busy} onClick={() => { setOpen(true); setView(''); setQ(''); setTrade(''); setEdit(null); pickMany(gl, ''); setConfirmN(true); }}
        style={{ display: 'block', width: '100%', textAlign: 'left', marginBottom: 8, padding: '10px 12px', borderRadius: 8, cursor: gl.length ? 'pointer' : 'default', fontWeight: 800, fontSize: 14,
          border: `2px solid ${grp === 'residential' ? '#0D9488' : '#D4A017'}`, background: grp === 'residential' ? '#F0FDFA' : '#FFFBEB', color: '#1C1917', opacity: gl.length ? 1 : 0.6 }}>
        ✉️ {Ls('Invite ', 'Invitar a ')}{favGroupName(grp)} ({crmDir === null ? '…' : gl.length})
        <span style={{ display: 'block', fontWeight: 500, fontSize: 12, color: styles.text2, marginTop: 2 }}>{gl.length ? Ls('Picks them all — you confirm before anything is sent.', 'Los marca a todos — usted confirma antes de enviar.') : Ls('Nobody in this group yet — star subs on Approved Subs (👤 Profile).', 'Nadie en este grupo — márquelos en Subcontratistas Aprobados (👤 Perfil).')}</span>
      </button>); })()}
    {/* patch SUBGROUPS2: 👥 Invite a group — ticks its members here (the same pickMany as every quick pick); the person reviews and taps Invite as today */}
    <GroupInvite job={job} showToast={showToast} onPick={(ms) => { if (!open) { loadDir(); if (groups === null) loadGroups(); } setOpen(true); setView(''); setQ(''); setTrade(''); setEdit(null); setKind('sub');
      pickMany(ms.map(m => { const e = String(m.email || '').toLowerCase(); return pool[e] || { email: e, name: m.name || '', company: m.company || '', trades: m.trades || [], kind: 'sub', flag: '' }; }), ''); }} />
    <div data-ig="1" style={{ marginBottom: 12, border: `1px solid ${styles.border}`, borderRadius: 8, background: open ? styles.cream : '#fff' }}>
      <button type="button" data-ig-open="1" onClick={toggleOpen} style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none', padding: '10px 12px', cursor: 'pointer', fontWeight: 800, fontSize: 13, color: styles.navy }}>
        👥 {t.igPick || 'Pick several'} <span style={{ fontWeight: 500, color: styles.text2, fontSize: 12 }}>— {t.igPickHint || 'all subs, this job’s trades, ⭐ Preferred, recent invitees, your groups'}</span> <span style={{ float: 'right' }}>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div style={{ padding: '0 12px 12px' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            {[['sub', '🔨 ' + (t.inviteSub || 'Subcontractor')], ['supplier', '🧱 ' + (t.inviteSupplier || 'Supplier')]].map(([k, l]) => (
              <button key={k} type="button" data-ig-kind={k} onClick={() => { setKind(k); setTrade(''); setView(''); }} style={pill(kind === k)}>{l}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <button type="button" data-ig-quick="all" onClick={() => quick('all')} style={pill(false)}>{kind === 'supplier' ? (t.igAllSup || 'All suppliers') : (t.igAll || 'All subs')}</button>
            <button type="button" data-ig-quick="trades" onClick={() => quick('trades')} disabled={!jobTrades.length} title={jobTrades.join(', ')} style={pill(false, jobTrades.length ? null : { opacity: 0.5, cursor: 'default' })}>{t.igJobTrades || 'This job’s trades'}</button>
            <button type="button" data-ig-quick="preferred" onClick={() => quick('preferred')} style={pill(false)}>{favGroupName(grp)}</button>
            <button type="button" data-ig-quick="recent" onClick={() => quick('recent')} style={pill(view === 'recent')}>🕘 {t.igRecent || 'Recent invitees'}</button>
            {n > 0 && <button type="button" data-ig-clear="1" onClick={() => { setSel({}); setNote(''); setConfirmN(false); }} style={pill(false, { fontWeight: 500 })}>✕ {t.igClear || 'Clear'}</button>}
          </div>
          {groups && groups.length > 0 && (
            <div data-ig-groups="1" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: styles.text2 }}>💾</span>
              {groups.map(g => (
                <span key={g.id} style={{ display: 'inline-flex', alignItems: 'center', border: `1px solid ${edit && edit.id === g.id ? styles.accent : styles.navy}`, borderRadius: 999, overflow: 'hidden', maxWidth: '100%' }}>
                  <button type="button" data-ig-chip={g.name} onClick={() => chip(g)} style={{ border: 'none', background: '#EEF2FF', padding: '5px 9px', cursor: 'pointer', fontWeight: 700, fontSize: 12, color: styles.navy, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>{g.name} · {(g.members || []).length}</button>
                  <button type="button" data-ig-edit={g.name} title={t.igEdit || 'Rename / edit'} onClick={() => editGroup(g)} style={{ border: 'none', borderLeft: `1px solid ${styles.border}`, background: '#fff', padding: '5px 8px', cursor: 'pointer', fontSize: 12 }}>✎</button>
                </span>
              ))}
            </div>
          )}
          {edit && (
            <div data-ig-editing="1" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8, padding: 8, background: '#FFFBEB', border: `1px solid ${styles.accent}`, borderRadius: 6, fontSize: 12 }}>
              <span>✎ {t.igEditHint || 'Tick / untick below to add or remove, then'}</span>
              <input data-ig-rename="1" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} style={{ ...inputStyle, padding: '6px 8px', fontSize: 16, width: 'auto', flex: '1 1 120px', minWidth: 0 }} />
              <button type="button" data-ig-update="1" onClick={() => saveGroup(edit.id, edit.name)} style={pill(true)}>💾 {t.igSaveChanges || Ls('Save', 'Guardar')}</button>
              <button type="button" data-ig-del="1" onClick={() => delGroup(edit.id)} style={pill(false, { color: styles.red })}>🗑 {t.igDelete || 'Delete group'}</button>
              <button type="button" onClick={() => setEdit(null)} style={pill(false, { fontWeight: 500 })}>{t.cancel || Ls('Cancel', 'Cancelar')}</button>
            </div>
          )}
          <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
            <input data-ig-q="1" value={q} onChange={e => { setQ(e.target.value); }} placeholder={t.igSearch || 'Search name, e-mail, trade'} style={{ ...inputStyle, padding: '7px 10px', fontSize: 16, flex: '2 1 160px', width: 'auto', minWidth: 0 }} />
            <select data-ig-trade="1" value={trade} onChange={e => { setTrade(e.target.value); if (view === 'recent') setView(''); }} style={{ ...inputStyle, padding: '7px 8px', fontSize: 14, flex: '1 1 120px', width: 'auto', minWidth: 0 }}>
              <option value="">{t.igAnyTrade || 'Every trade'}</option>
              {tradeGroups ? tradeGroups.map(g => <optgroup key={g.id} label={g.label} data-ig-tgroup={g.id}>{g.trades.map(tr => <option key={tr} value={tr}>{tr}</option>)}</optgroup>) : allTrades.map(tr => <option key={tr} value={tr}>{tr}</option>)}
            </select>
          </div>
          {note && <div data-ig-note="1" style={{ fontSize: 12, color: styles.red, marginBottom: 6 }}>{note}</div>}
          <div data-ig-list="1" style={{ maxHeight: 320, overflowY: 'auto', background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 6 }}>
            {shown.length === 0 ? (
              <div style={{ padding: 10, fontSize: 12, color: styles.text2, fontStyle: 'italic' }}>{view === 'recent' ? (t.igNoRecent || 'Nobody invited to another bid job in the last 90 days.') : (t.igNobody || 'Nobody with an e-mail here yet.')}</div>
            ) : byTrade.map(([tr, list]) => (
              <div key={tr}>
                <div style={{ padding: '5px 10px', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em', color: styles.text2, background: styles.surface, position: 'sticky', top: 0 }}>{tr} · {list.length}</div>
                {list.map(x => { const inv = invitedHere[x.email], on = !!inv || !!sel[x.email];
                  return (
                    <label key={x.email} data-ig-row={x.email} data-ig-invited={inv ? '1' : undefined} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '7px 10px', borderTop: `1px solid ${styles.border}`, cursor: inv ? 'default' : 'pointer', opacity: inv ? 0.5 : 1, fontSize: 13 }}>
                      <input type="checkbox" data-ig-check={x.email} checked={on} disabled={!!inv} onChange={() => toggle(x)} style={{ width: 18, height: 18, flex: '0 0 auto' }} />
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>{gf(x) ? (grp === 'residential' ? '🏠 ' : '⭐ ') : ''}{label(x)}</strong> <AreaFlag fit={x.area} short />
                        {x.licNeeded && x.licNeeded.length > 0 && <span data-ig-lic={x.email} title={Ls('No license on file for ', 'Sin licencia en archivo para ') + (x.licText || '') + Ls(' — not auto-picked; you may still invite them.', ' — no se escoge solo; aún puede invitarlo.')} style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: '#92400E', background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 999, padding: '1px 7px' }}>⚠ {Ls('License needed', 'Falta licencia')}{x.licText ? ': ' + x.licText : ''}</span>}
                        <span style={{ color: styles.text2, fontSize: 12 }}> · {x.email}{x.trades.length > 1 ? ' · ' + x.trades.join(', ') : ''}{view === 'recent' && recent[x.email] ? ' · 🕘 ' + new Date(recent[x.email].at).toLocaleDateString(dloc()) : ''}</span>
                      </span>
                      {inv && <span style={{ fontSize: 11, color: styles.green, fontWeight: 700, flex: '0 0 auto' }}>{t.igInvitedL || 'Invited'}</span>}
                    </label>
                  ); })}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
            <span data-ig-count={n} style={{ fontSize: 13, fontWeight: 800 }}>{n} {t.igSelected || 'selected'}</span>
            <span style={{ flex: 1 }} />
            {!edit && n > 0 && (naming === null
              ? <button type="button" data-ig-save="1" onClick={() => setNaming(igNextName(groups || []))} style={pill(false)}>💾 {t.igSaveAs || 'Save as group'}</button>
              : <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input data-ig-name="1" value={naming} onChange={e => setNaming(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveGroup('', naming)} style={{ ...inputStyle, padding: '6px 8px', fontSize: 16, width: 140 }} />
                  <button type="button" data-ig-save-ok="1" onClick={() => saveGroup('', naming)} style={pill(true)}>💾</button>
                  <button type="button" onClick={() => setNaming(null)} style={pill(false, { fontWeight: 500 })}>✕</button>
                </span>)}
            <button type="button" data-ig-send="1" disabled={!n || busy} onClick={() => setConfirmN(true)} style={{ background: n && !busy ? styles.navy : styles.borderDk, color: '#fff', border: 'none', borderRadius: 999, padding: '7px 14px', fontWeight: 800, fontSize: 13, cursor: n && !busy ? 'pointer' : 'default' }}>✉️ {t.igInvite || 'Invite'} {n}</button>
          </div>
          {confirmN && n > 0 && (
            <div data-ig-confirm="1" style={{ marginTop: 8, padding: 10, background: '#FFFBEB', border: `1px solid ${styles.accent}`, borderRadius: 6, fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ flex: '1 1 200px' }}><strong>{(t.igConfirm || 'Invite {n} {who}?').replace('{n}', n).replace('{who}', n === 1 ? who.replace(/s$/, '') : who)}</strong> {t.igConfirm2 || 'They each get the e-mail now.'}</span>
              <button type="button" data-ig-yes="1" onClick={send} style={{ background: styles.green, color: '#fff', border: 'none', borderRadius: 999, padding: '7px 14px', fontWeight: 800, cursor: 'pointer' }}>{t.igYes || 'Yes, send'}</button>
              <button type="button" data-ig-cancel="1" onClick={() => setConfirmN(false)} style={pill(false)}>{t.cancel || Ls('Cancel', 'Cancelar')}</button>
            </div>
          )}
          {prog && (
            <div data-ig-progress={prog.end ? 'done' : 'sending'} style={{ marginTop: 8, fontSize: 12, color: prog.failed ? styles.red : styles.text2 }}>
              {prog.end ? '✓ ' : '⏳ '}{prog.end ? (t.igDone || 'Done') : (t.igSending || 'Sending…')} {prog.done} / {prog.total}
              {prog.mailed ? ' · ✉ ' + prog.mailed + ' ' + (t.mailedL || 'e-mailed') : ''}{prog.skipped ? ' · ⛔ ' + prog.skipped + ' ' + (t.igSkipped || 'Do not use — not sent') : ''}{prog.failed ? ' · ' + prog.failed + ' ' + (t.igFailed || 'not sent (try again)') : ''}
            </div>
          )}
        </div>
      )}
    </div>
    </>
  );
}

/* patch INVITEHOLD: " · ⏰ 2 go at 7:00 AM" — invites made 6 PM – 7 AM Central wait for the morning */
function invQueuedNote(n) { return n ? ' · ⏰ ' + n + ' ' + Ls('go the next work morning, 7:00 AM', 'salen la próxima mañana hábil, 7:00 AM') : ''; }
/* patch INVITEHOLD: "7:00 AM" when this invite's e-mail waits for the morning (the server clears sendsAt when it goes) */
function invHeldAt(inv) {
  const at = Date.parse((inv && inv.sendsAt) || ''); if (!isFinite(at) || at < Date.now() - 3 * 3600e3) return '';
  try { return new Date(at).toLocaleString('en-US', Object.assign({ timeZone: 'America/Chicago', hour: 'numeric', minute: '2-digit' }, at - Date.now() > 14 * 3600e3 ? { weekday: 'short' } : {})); } catch (e) { return '7:00 AM'; }   /* INVITEMON: a weekend invite says "Mon 7:00 AM" */
}
function InvitePanel({ t, job, invites, addInvite, setInvites, showToast, users }) {
  const [email, setEmail] = useState('');
  /* patch INVCO (owner 11/23 "make sure i can enter the companies name on this invite subs spot"): a company-name box — type part of a
     name, pick a sub/supplier we already know (portal accounts + the CRM's sub list) and its e-mail fills in; a new company keeps its name */
  const [company, setCompany] = useState('');
  const [crmDir, setCrmDir] = useState(null);
  const [coOpen, setCoOpen] = useState(false);
  function loadDir() { if (crmDir === null) { setCrmDir([]); api('crm-subs').then(r => setCrmDir(r.subs || [])).catch(() => {}); } }
  const dir = React.useMemo(() => {
    const out = [], seen = new Set();
    (users || []).forEach(u => { if (!u || !(u.role === 'sub' || u.role === 'supplier')) return; const e = String(u.email || '').toLowerCase(); const n = String(u.company || u.name || '').trim(); if (!n && !e) return;
      const k = n.toLowerCase() + '|' + e; if (seen.has(k)) return; seen.add(k); out.push({ name: n || e, email: e, trade: Array.isArray(u.trades) ? u.trades.join(', ') : String(u.trade || ''), as: u.role === 'supplier' ? 'supplier' : 'sub' }); });
    (crmDir || []).forEach(c => { const e = String(c.email || '').toLowerCase(); const n = String(c.company || c.name || '').trim(); if (!n) return;
      const k = n.toLowerCase() + '|' + e; if (seen.has(k)) return; seen.add(k); out.push({ name: n, email: e, trade: c.trade || '', flag: c.flag || '', noInvite: c.noInvite || '' }); });
    return out;
  }, [users, crmDir]);
  const coHits = React.useMemo(() => {
    const q = company.trim().toLowerCase(); if (q.length < 2) return [];
    return dir.filter(d => d.flag !== 'dnu' && !ivBlocked({ email: d.email, name: d.name, company: d.name, trade: d.trade, noInvite: d.noInvite }) && (d.name.toLowerCase().includes(q) || d.email.includes(q))).sort((a, b) => (a.name.toLowerCase().startsWith(q) ? 0 : 1) - (b.name.toLowerCase().startsWith(q) ? 0 : 1) || a.name.localeCompare(b.name)).slice(0, 8);
  }, [company, dir]);
  function pickCo(d) { setCompany(d.name); if (d.email) setEmail(d.email); if (d.as) setAsWho(d.as); setCoOpen(false); }
  const [asWho, setAsWho] = useState('sub');   /* patch BIDSITE3: a sub or a supplier */
  const [busy, setBusy] = useState(false);
  const jobInvitesAll = invites.filter(i => i.jobId === job.id && invLive(i));   /* patch BIDINVITE2: a removed invite is archived — off this list */
  const { ok: jobInvites, no: jobNotApproved } = splitApproved(jobInvitesAll);   /* patch INVONCE: not approved in the portal → "Not approved (N)", no Copy Link */
  const jobArchived = invites.filter(i => i.jobId === job.id && !invLive(i)).length;
  const [rmAsk, setRmAsk] = useState('');        /* patch BIDINVITE2: the inline "Remove? Yes / No" (was a blocking confirm) */
  const [rmBusy, setRmBusy] = useState('');
  const [clean, setClean] = useState(null);      /* patch BIDINVITE2: 🧹 { busy, list, kept, done, err } */
  /* patch SUBBLOCK (owner 12/10: "remove him from everything forever"): ⛔ on an invite row — Owners / Executives / the office (the server
     says who, by role); an inline panel: exactly this e-mail, "Also block everyone @domain" (ticked unless public mail), an optional reason */
  const [sbk, setSbk] = useState(null);          /* { canBlock, canUnblock } */
  const [blkAsk, setBlkAsk] = useState(null);    /* { id, email, dom, why, busy, err } */
  React.useEffect(() => { let on = true; api('sub-block', { op: 'list' }).then(r => { if (on) setSbk({ canBlock: !!r.canBlock, canUnblock: !!r.canUnblock }); }).catch(() => {}); return () => { on = false; }; }, []);
  const SB_PUBLIC = /^(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|live|msn|aol|icloud|me|mac|comcast|att|sbcglobal|bellsouth|verizon|charter|cox|earthlink|frontier|windstream|centurylink|spectrum|protonmail|proton|pm|gmx|mail|zoho|yandex|aim|juno|netzero|optonline|roadrunner|rr|twc|q|embarqmail|prodigy|fastmail|hey|tutanota|duck)\./;
  function sbDom(e) { const d = String(e || '').toLowerCase().split('@')[1] || ''; return d && !SB_PUBLIC.test(d) && !/(^|\.)grayco-cs\.com$/.test(d) ? d : ''; }
  async function blockGo() {
    const a = blkAsk; if (!a || a.busy) return;
    setBlkAsk({ ...a, busy: true, err: '' });
    try {
      const r = await api('sub-block', { op: 'block', email: a.email, domain: !!(a.dom && sbDom(a.email)), reason: (a.why || '').trim().slice(0, 300), company: a.company || '' });
      const d = r.block && r.block.domain, e0 = String(a.email).toLowerCase(), at = new Date().toISOString();
      setInvites(prev => { const next = prev.map(i => { const ie = String(i.email || '').toLowerCase(); return !i.archivedAt && (ie === e0 || (d && ie.split('@')[1] === d)) ? { ...i, archivedAt: at, archivedWhy: '⛔ blocked sub' } : i; }); try { rememberLoaded(['invites'], { invites: next }); } catch (e) {} return next; });
      setBlkAsk(null);
      const ap = r.applied || {};
      showToast('⛔ ' + Ls('Blocked', 'Bloqueado') + ': ' + a.email + (d ? ' + @' + d : '') + (ap.invites ? ' — ' + ap.invites + ' ' + Ls('invites removed', 'invitaciones quitadas') : ''));
    } catch (e) { setBlkAsk({ ...a, busy: false, err: e.message || Ls('Could not block.', 'No se pudo bloquear.') }); }
  }

  /* patch BIDSITE3 (owner 11/20): Invite → the server makes the invite and e-mails it at once ("GrayCo invited you to bid: <project>") */
  async function addOne() {
    const list = email.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
    if (!list.length) { showToast(Ls('Invalid email', 'E-mail no válido'), 'error'); return; }
    setBusy(true);
    try {
      const r = await api('invite-send', { jobId: job.id, emails: list, as: asWho, company: list.length === 1 ? company.trim().slice(0, 120) : '' });   /* patch INVCO */
      const got = r.invites || [];
      setInvites(prev => { const next = [...prev.filter(i => !got.some(g => g.id === i.id)), ...got]; try { rememberLoaded(['invites'], { invites: next }); } catch (e) {} return next; });
      setEmail(''); setCompany('');
      showToast(r.mailed ? t.inviteMailed + ' (' + r.mailed + ')' + invQueuedNote(r.queued) : (r.queued ? '✉️' + invQueuedNote(r.queued) : t.inviteNotMailed));   /* patch INVITEHOLD */
      if (r.licWarnMsg) showToast(r.licWarnMsg, 'error');   /* patch TRADELIC: invited by hand without a license on file — said, not blocked */
      if (r.approved && r.approved.length) showToast(Ls('Approved in the portal by your manual invite: ', 'Aprobado en el portal por su invitación manual: ') + r.approved.join(', '));   /* patch INVONCE */
      if (r.addedOnly && r.addedOnly.length) showToast(Ls('Already invited — the trade was added, no new message', 'Ya invitado — se agregó el oficio, sin mensaje nuevo'));   /* patch INVONCE */
    } catch (e) { showToast(e.message || Ls('Could not send the invite.', 'No se pudo enviar la invitación.'), 'error'); }
    setBusy(false);
  }

  function copyLink(inv) {
    const url = inviteUrl(inv.jobId, inv.token);
    try {
      navigator.clipboard.writeText(url);
      showToast(Ls('Invite link copied — paste into your email/text to the sub.', 'Enlace de invitación copiado — péguelo en su e-mail o texto al sub.'));
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
      showToast(Ls('Invite link copied.', 'Enlace de invitación copiado.'));
    }
  }

  /* patch BIDINVITE2 (owner 12/4): ✕ asks inline; Yes ARCHIVES the invite on the server (the link and the sub's view of the job stop; the
     record is kept, never purged) */
  function archivedHere(list) { const m = {}; (list || []).forEach(x => { if (x && x.id) m[x.id] = x; }); setInvites(prev => { const next = prev.map(i => m[i.id] ? { ...i, ...m[i.id] } : i); try { rememberLoaded(['invites'], { invites: next }); } catch (e) {} return next; }); }
  /* patch INVITEHOLD (owner 12/10: "when i invite people after 6pm on bid site send that invite 7 am the next day not at 10 pm"): an invite
     made 6 PM – 7 AM Central waits for 7:00 AM — the row says ⏰ Sends 7:00 AM, with Send now (admins; the server sends it once) */
  const [nowBusy, setNowBusy] = useState('');
  async function sendInviteNow(id) {
    setNowBusy(id);
    try { const r = await api('invite-sendnow', { id }); archivedHere([{ ...(r.invite || { id }), sendsAt: (r.invite && r.invite.sendsAt) || '' }]); showToast(r.sent ? Ls('✉ Invite sent now.', '✉ Invitación enviada ahora.') : (r.already ? Ls('Nothing was waiting — it already went.', 'No había nada pendiente — ya se envió.') : Ls('Not sent.', 'No se envió.'))); }
    catch (e) { showToast(e.message || Ls('Could not send it.', 'No se pudo enviar.'), 'error'); }
    setNowBusy('');
  }
  async function removeInvite(id) {
    setRmBusy(id);
    try { const r = await api('invite-archive', { id, why: Ls('removed on the bid site', 'eliminada en el sitio de licitaciones') }); archivedHere([r.invite]); setRmAsk(''); showToast(t.invRemoved || 'Invite removed — the link no longer works.'); }
    catch (e) { showToast(e.message || Ls('Could not remove the invite.', 'No se pudo quitar la invitación.'), 'error'); }
    setRmBusy('');
  }
  async function cleanAsk() {
    setClean({ busy: true });
    try { const r = await api('invite-clean', { jobId: job.id, dry: true }); setClean({ list: r.remove || [], kept: r.keptNoTrade || 0, trades: r.jobTrades || [] }); }
    catch (e) { setClean({ err: e.message || Ls('Could not check the invites.', 'No se pudieron revisar las invitaciones.') }); }
  }
  async function cleanGo() {
    setClean(c => ({ ...c, busy: true }));
    try { const r = await api('invite-clean', { jobId: job.id });
      archivedHere((r.remove || []).map(x => ({ id: x.id, archivedAt: new Date().toISOString(), archivedWhy: 'cleanup: ' + x.whyText })));
      setClean({ done: r.removed || 0, kept: r.keptNoTrade || 0 }); showToast('🧹 ' + (r.removed || 0) + ' ' + (t.invCleaned || 'invites removed'));
    } catch (e) { setClean(c => ({ ...c, busy: false, err: e.message || 'Could not remove them.' })); }
  }

  return (
    <Card style={{ marginTop: 12 }}>
      <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
        <Mail size={18} /> {t.inviteSubs}
      </h3>
      <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10, lineHeight: 1.5 }}>
        {t.inviteHint2}
      </div>
      <SuggestInv job={job} setInvites={setInvites} showToast={showToast} />   {/* patch SUGGESTINV: 📨 Suggested invites */}
      <InvitePick t={t} job={job} invites={invites} setInvites={setInvites} users={users} showToast={showToast} />   {/* patch INVITEPICK: one search box (company / person / trade / e-mail) */}
      {/* patch INVGROUPS: 👥 Pick several — bulk invite + saved groups */}
      <InviteBulk t={t} job={job} invites={invites} setInvites={setInvites} users={users} showToast={showToast} crmDir={crmDir} loadDir={loadDir} />

      {/* patch BIDINVITE2: 🧹 Remove invites that don't match this job's trades — a list first, inline Yes / No, archived with a log line */}
      {jobInvites.length > 0 && (
        <div data-inv-clean="1" style={{ marginBottom: 8, fontSize: 12 }}>
          {!clean || clean.done != null ? (
            <button type="button" data-inv-clean-ask="1" onClick={cleanAsk} style={{ background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 999, padding: '5px 10px', cursor: 'pointer', fontWeight: 700, fontSize: 12 }}>🧹 {t.invCleanBtn || 'Remove invites that don’t match this job’s trades'}</button>
          ) : null}
          {clean && clean.done != null && <span data-inv-clean-done={clean.done} style={{ marginLeft: 8, color: styles.green, fontWeight: 700 }}>✓ {clean.done} {t.invCleaned || 'invites removed'}{clean.kept ? ' · ' + clean.kept + ' ' + (t.invKeptNoTrade || 'kept (no trade on file)') : ''}</span>}
          {clean && clean.busy && <span style={{ marginLeft: 8, color: styles.text2 }}>⏳</span>}
          {clean && clean.err && <div style={{ color: styles.red, marginTop: 4 }}>{clean.err}</div>}
          {clean && clean.list && !clean.busy && clean.done == null && (
            <div data-inv-clean-list={clean.list.length} style={{ marginTop: 6, padding: 10, background: '#FFFBEB', border: `1px solid ${styles.accent}`, borderRadius: 6 }}>
              {clean.list.length === 0 ? <span>{t.invCleanNone || 'Every invite fits this job’s trades.'}{clean.kept ? ' ' + clean.kept + ' ' + (t.invKeptNoTrade || 'kept (no trade on file)') : ''} <button type="button" onClick={() => setClean(null)} style={{ marginLeft: 6, background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: 700 }}>OK</button></span> : (<>
                <div style={{ fontWeight: 800, marginBottom: 4 }}>{(t.invCleanQ || 'Remove {n} invites?').replace('{n}', clean.list.length)} <span style={{ fontWeight: 500, color: styles.text2 }}>{t.invCleanHint || 'Their links stop working; the records are kept.'}</span></div>
                {clean.list.map(x => <div key={x.id} data-inv-clean-row={x.email}>• <strong>{x.company || x.email}</strong> <span style={{ color: styles.text2 }}>{x.email} — {x.whyText}{x.trades && x.trades.length ? ' (' + x.trades.join(', ') + ')' : ''}</span></div>)}
                {clean.kept ? <div style={{ color: styles.text2, marginTop: 4 }}>{clean.kept} {t.invKeptNoTrade || 'kept (no trade on file)'}</div> : null}
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <button type="button" data-inv-clean-yes="1" onClick={cleanGo} style={{ background: styles.red, color: '#fff', border: 'none', borderRadius: 999, padding: '6px 12px', fontWeight: 800, cursor: 'pointer' }}>{t.yes || Ls('Yes', 'Sí')}, {t.invRemove || 'remove'} {clean.list.length}</button>
                  <button type="button" data-inv-clean-no="1" onClick={() => setClean(null)} style={{ background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 999, padding: '6px 12px', fontWeight: 700, cursor: 'pointer' }}>{t.no || 'No'}</button>
                </div></>)}
            </div>
          )}
        </div>
      )}
      {jobInvites.length === 0 ? (
        <div data-inv-none="1" style={{ fontSize: 12, color: styles.text2, fontStyle: 'italic' }}>
          {Ls('No invites yet.', 'Todavía no hay invitaciones.')}{jobArchived ? ' (' + jobArchived + ' ' + (t.invArchivedN || 'removed') + ')' : ''}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {jobInvites.map(inv => (<React.Fragment key={inv.id}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6,
              padding: '8px 10px', background: styles.cream, borderRadius: 4,
              fontSize: 12, border: `1px solid ${styles.border}`,
            }}>
              <div data-invite-row={inv.email} style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {inv.company ? <><strong>{inv.company}</strong> · </> : null}<strong>{inv.email}</strong>{inv.as === 'supplier' ? ' · 🧱' : ''}{inv.mailedAt ? <span style={{ color: styles.green }}> · ✉ {t.mailedL}</span> : ''}{inv.usedAt ? ' · ✓' : ''}
              </div>
              {invHeldAt(inv) ? <span data-invite-held={inv.email} data-invite-grouped={inv.sendsWhy === 'grouped' ? '1' : undefined} title={inv.sendsWhy === 'grouped' ? Ls('Subs get at most 3 GrayCo e-mails a day — the rest go together in one grouped e-mail', 'Los subs reciben como máximo 3 correos de GrayCo al día — el resto va junto en un solo correo') : Ls('Invites made after 6 PM go at 7:00 AM Central', 'Las invitaciones después de las 6 PM salen a las 7:00 AM (hora central)')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 700, color: styles.accentDk, background: styles.accentSoft, borderRadius: 999, padding: '3px 8px', whiteSpace: 'nowrap' }}>
                {inv.sendsWhy === 'grouped' ? <>📦 {Ls('Grouped — sends', 'Agrupada — sale')} {invHeldAt(inv)} {Ls('(3-a-day limit)', '(límite de 3 al día)')}</> : <>⏰ {Ls('Sends', 'Sale')} {invHeldAt(inv)}</>}   {/* patch BIDPATH SUB3 */}
                <button type="button" data-invite-now={inv.email} disabled={nowBusy === inv.id} onClick={() => sendInviteNow(inv.id)} style={{ background: styles.green, color: '#fff', border: 'none', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>{nowBusy === inv.id ? '…' : Ls('Send now', 'Enviar ahora')}</button>
              </span> : null}
              <button onClick={() => copyLink(inv)} data-invite-copy={inv.email} title="Copy invite link" style={{
                background: '#fff', color: styles.text, border: `1px solid ${styles.border}`, cursor: 'pointer',   /* patch INVONCE: staff UI — no navy */
                padding: '5px 10px', borderRadius: 4, fontSize: 11, fontWeight: 600,
              }}>{Ls('Copy Link', 'Copiar enlace')}</button>
              {rmAsk === inv.id ? (
                <span data-invite-rm-ask={inv.email} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', fontWeight: 700 }}>{t.invRemoveQ || 'Remove?'}
                  <button type="button" data-invite-rm-yes={inv.email} disabled={rmBusy === inv.id} onClick={() => removeInvite(inv.id)} style={{ background: styles.red, color: '#fff', border: 'none', borderRadius: 4, padding: '4px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>{t.yes || Ls('Yes', 'Sí')}</button>
                  <button type="button" data-invite-rm-no={inv.email} onClick={() => setRmAsk('')} style={{ background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 4, padding: '4px 8px', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>{t.no || 'No'}</button>
                </span>
              ) : (
                <button data-invite-rm={inv.email} title={t.invRemoveT || 'Remove this invite (the link stops working)'} onClick={() => setRmAsk(inv.id)} style={{
                  background: 'transparent', border: 'none', cursor: 'pointer', color: styles.red, padding: 2,
                }}><X size={14} /></button>
              )}
              {sbk && sbk.canBlock ? (
                <button type="button" data-invite-block={inv.email} title={Ls('Block this sub (forever)', 'Bloquear a este sub (para siempre)')} onClick={() => setBlkAsk({ id: inv.id, email: inv.email, company: inv.company || '', dom: !!sbDom(inv.email), why: '' })} style={{
                  background: '#fff', border: `1px solid ${styles.red}`, color: styles.red, borderRadius: 4, padding: '4px 7px', fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap',
                }}>⛔ {Ls('Block', 'Bloquear')}</button>
              ) : null}
            </div>
            {blkAsk && blkAsk.id === inv.id ? (
              <div data-invite-block-ask={inv.email} style={{ border: `1px solid #fecaca`, borderLeft: `4px solid ${styles.red}`, background: '#fef2f2', borderRadius: 6, padding: '10px 12px', fontSize: 12.5, lineHeight: 1.5 }}>
                <div style={{ fontWeight: 800, color: styles.red, fontSize: 14 }}>⛔ {Ls('Block this sub forever?', '¿Bloquear a este sub para siempre?')}</div>
                <div style={{ wordBreak: 'break-all' }}>{inv.company ? <strong>{inv.company} · </strong> : null}<strong>{inv.email}</strong></div>
                {sbDom(inv.email) ? (
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '6px 0', cursor: 'pointer' }}>
                    <input type="checkbox" data-invite-block-dom={inv.email} checked={!!blkAsk.dom} onChange={e => setBlkAsk({ ...blkAsk, dom: e.target.checked })} style={{ width: 16, height: 16 }} />
                    <span>{Ls('Also block everyone', 'Bloquear también a todos')} <strong>@{sbDom(inv.email)}</strong></span>
                  </label>
                ) : <div style={{ color: styles.text2, margin: '4px 0' }}>{Ls('Public mail domain — only this one address is blocked.', 'Dominio de correo público — solo se bloquea esta dirección.')}</div>}
                <textarea value={blkAsk.why} maxLength={300} placeholder={Ls('Reason (optional)', 'Motivo (opcional)')} onChange={e => setBlkAsk({ ...blkAsk, why: e.target.value })} style={{ width: '100%', boxSizing: 'border-box', minHeight: 44, border: `1px solid ${styles.border}`, borderRadius: 4, padding: 6, fontSize: 12 }} />
                <div style={{ color: styles.text2, marginTop: 4 }}>{Ls('Off every open bid job, never invited again, no sign-in, no e-mail or text from GrayCo. Their past bids, invoices and papers stay on past jobs. An Owner can unblock.', 'Fuera de todo trabajo abierto, nunca invitado otra vez, sin acceso, sin correos ni textos de GrayCo. Sus ofertas, facturas y papeles pasados se quedan. Un dueño puede desbloquear.')}</div>
                {blkAsk.err ? <div style={{ color: styles.red, fontWeight: 700, marginTop: 4 }}>{blkAsk.err}</div> : null}
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button type="button" data-invite-block-yes={inv.email} disabled={!!blkAsk.busy} onClick={blockGo} style={{ background: styles.red, color: '#fff', border: 'none', borderRadius: 999, padding: '7px 14px', fontWeight: 800, cursor: 'pointer' }}>{blkAsk.busy ? '⏳' : '⛔ ' + Ls('Block forever', 'Bloquear para siempre')}</button>
                  <button type="button" data-invite-block-no={inv.email} onClick={() => setBlkAsk(null)} style={{ background: '#fff', border: `1px solid ${styles.border}`, borderRadius: 999, padding: '7px 14px', fontWeight: 700, cursor: 'pointer' }}>{Ls('Cancel', 'Cancelar')}</button>
                </div>
              </div>
            ) : null}
          </React.Fragment>))}
        </div>
      )}
      <NotApprovedGroup list={jobNotApproved} api={api} showToast={showToast} onApproved={inv => archivedHere([{ ...inv, notApproved: undefined }])} />   {/* patch INVONCE */}
    </Card>
  );
}

/* ============================================================
   patch INVITEPICK (owner 12/3: "invite subs i should be able to type companies here or names of companies pms sub names etc")
   ✉ Invite subs: one box — type a company, a person (a sub's PM / estimator / owner), a trade or an e-mail. Suggestions come from the
   CRM's Subs (⭐ Preferred first, ⛔ Do not use never shown — the same list as MANUALBID's "sub not listed" picker, subportal.js crm-subs,
   now with each sub's contacts; staff who may work the job only) and the bid-site accounts. Tap a person → on the "To invite" list; a
   company with several people → tick who (or all at the company); "Invite all <trade> subs" chips for the job's trades list who would
   be invited, with ticks. Already invited / bid in → marked, never invited twice. No e-mail → "add one" (used for this invite; the CRM's
   Subs list is written only by the CRM). Sending is unchanged: invite-send, one person per call (same e-mail, same rules). Inline, no popups.
   ============================================================ */
const ipLow = v => String(v || '').trim().toLowerCase();
const ipMail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ipLow(e)) && ipLow(e).length <= 200;
const ipTyped = q => { const l = String(q || '').split(/[\s,;]+/).map(ipLow).filter(Boolean); return l.length && l.every(ipMail) ? Array.from(new Set(l)) : []; };
function InvitePick({ t, job, invites, setInvites, users, showToast }) {
  const [asWho, setAsWho] = useState('sub');
  const [q, setQ] = useState('');
  const [dir, setDir] = useState(null);          /* { subs, onJob } once loaded */
  const [denied, setDenied] = useState('');
  const [box, setBox] = useState(null);          /* { kind: 'co', key } | { kind: 'trade', trade } */
  const [ticks, setTicks] = useState(null);      /* email → true in the open box (null = its default) */
  const [tray, setTray] = useState([]);          /* [{ email, name, company, kind, raw }] */
  const [nm, setNm] = useState({});              /* person key → the e-mail being typed for a sub with none */
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [favOnly, setFavOnly] = useState(false);   /* patch SUGGESTINV: ⭐ Favorites — every starred sub (the ⭐ Preferred flag), no typing */
  const asked = useRef(false);
  function load() {
    if (asked.current) return; asked.current = true;
    api('crm-subs', { contacts: true, jobId: job.id }).then(r => setDir({ subs: r.subs || [], onJob: (r.onJob || []).map(ipLow) }))
      .catch(e => setDenied(e.message || Ls('Could not load the sub list — type the e-mail instead.', 'No se pudo cargar la lista de subs — escriba el e-mail.')));
  }
  const invitedHere = React.useMemo(() => { const m = {}; invites.forEach(i => { if (invLive(i) && i.jobId === job.id && i.email) m[ipLow(i.email)] = i; }); return m; }, [invites, job.id]);
  const onJob = React.useMemo(() => new Set(dir ? dir.onJob : []), [dir]);
  /* companies → people (CRM Subs first, then bid-site accounts not already among them) */
  const { cos, byMail } = React.useMemo(() => {
    const out = [], by = {};
    if (!dir) return { cos: out, byMail: by };
    dir.subs.forEach(c => {
      const company = c.company || c.name || '';
      const ppl = (c.contacts && c.contacts.length) ? c.contacts : [{ name: c.company && c.name !== c.company ? c.name : '', email: c.email || '', role: '' }];
      const co = { key: 'c:' + c.id, company, trades: (c.trades && c.trades.length) ? c.trades : igTrades(c.trade), flag: isResidentialJob(job) ? (c.flag === 'dnu' ? 'dnu' : c.flagRes || '') : (c.flag || ''), src: 'crm', kind: 'sub', people: [] };   /* patch BIDKINDS: 'preferred' = this job's group */
      ppl.forEach((p, i) => { const e = ipLow(p.email); const pp = { key: co.key + ':' + i, name: p.name || '', role: p.role || '', email: ipMail(e) && !by[e] ? e : '', co, foreign: !!p.foreign };   /* patch INVONCE */
        if (ipMail(e) && by[e]) return; if (pp.email) by[pp.email] = pp; co.people.push(pp); });
      if (co.people.length) out.push(co);
    });
    (users || []).forEach(u => {
      if (!u || !(u.role === 'sub' || u.role === 'supplier')) return; const e = ipLow(u.email); if (!ipMail(e)) return;
      if (by[e]) { by[e].onSite = true; return; }
      if (ivBlocked({ email: e, name: u.name, company: u.company, dbaName: u.dbaName, trades: Array.isArray(u.trades) ? u.trades : igTrades(u.trade) })) return;   /* patch BIDINVITE2 */
      const co = { key: 'u:' + u.id, company: u.company || u.name || e, trades: igTrades(Array.isArray(u.trades) ? u.trades : u.trade), flag: '', src: 'site', kind: u.role, people: [] };
      const pp = { key: co.key + ':0', name: u.name && u.name !== co.company ? u.name : '', role: '', email: e, co, onSite: true }; co.people.push(pp); by[e] = pp; out.push(co);
    });
    return { cos: out, byMail: by };
  }, [dir, users]);
  const inTray = e => tray.some(x => x.email === e);
  const stateOf = p => !p.email ? 'nomail' : invitedHere[p.email] ? 'invited' : onJob.has(p.email) ? 'onjob' : inTray(p.email) ? 'picked' : 'ok';
  const kindOf = co => co.src === 'site' ? (co.kind === 'supplier' ? 'supplier' : 'sub') : asWho;
  const ql = q.trim().toLowerCase();
  const typed = ipTyped(q);
  /* patch BIDKINDS: on a residential job, the subs who marked "Residential (single-family)" on their profile come first (🏠) */
  const resJob = isResidentialJob(job);
  const resMail = React.useMemo(() => new Set((users || []).filter(u => u && u.role === 'sub' && cleanWorkTypes(u.workTypes).includes('residential')).map(u => ipLow(u.email))), [users]);
  const resCo = co => resJob && co.people.some(p => p.email && resMail.has(p.email));
  const hits = React.useMemo(() => {
    if (!dir || (ql.length < 2 && !favOnly)) return [];
    const res = [];
    cos.forEach(co => {
      if (favOnly && co.flag !== 'preferred') return;
      if (ql.length < 2) { res.push({ co, p: co.people.length === 1 ? co.people[0] : null, r: 0 }); if (co.people.length > 1) co.people.forEach(p => res.push({ co, p, under: true, r: 0 })); return; }
      const cn = co.company.toLowerCase();
      if (cn.includes(ql) || co.trades.some(x => String(x).toLowerCase().includes(ql))) { const r0 = cn.startsWith(ql) ? 0 : cn.includes(ql) ? 1 : 2; res.push({ co, p: co.people.length === 1 ? co.people[0] : null, r: r0 });
        if (co.people.length > 1) co.people.forEach(p => res.push({ co, p, under: true, r: r0 }));   /* patch SUBCO: "<Company> — 2 people" (all) + each person under it (just that one) */
        return; }
      co.people.forEach(p => { if ((p.name + ' ' + p.email + ' ' + p.role).toLowerCase().includes(ql)) res.push({ co, p, r: p.name.toLowerCase().startsWith(ql) ? 0 : 1 }); });
    });
    return res.sort((a, b) => (a.co.flag === 'preferred' ? 0 : 1) - (b.co.flag === 'preferred' ? 0 : 1) || (resCo(a.co) ? 0 : 1) - (resCo(b.co) ? 0 : 1) || a.r - b.r || a.co.company.localeCompare(b.co.company) || (a.under ? 1 : 0) - (b.under ? 1 : 0)).slice(0, favOnly && ql.length < 2 ? 80 : 24);
  }, [dir, cos, ql, favOnly, resMail, resJob]);   // eslint-disable-line react-hooks/exhaustive-deps
  function add(list) {
    const fresh = list.filter(p => p.email && stateOf(p) === 'ok');
    if (!fresh.length) return 0;
    setTray(tr => tr.concat(fresh.filter(p => !tr.some(x => x.email === p.email)).map(p => ({ email: p.email, name: p.name || '', company: p.co ? p.co.company : '', kind: p.co ? kindOf(p.co) : asWho }))));
    setMsg(''); return fresh.length;
  }
  function addTyped() {
    if (!typed.length) return;
    const skip = typed.filter(e => invitedHere[e] || onJob.has(e));
    const go = typed.filter(e => !skip.includes(e) && !inTray(e));
    setTray(tr => tr.concat(go.map(e => { const p = byMail[e]; return p ? { email: e, name: p.name, company: p.co.company, kind: kindOf(p.co) } : { email: e, name: '', company: '', kind: asWho, raw: true }; })));
    setQ(''); setMsg(skip.length ? skip.join(', ') + ' — ' + (t.ipAlready || 'already invited / bid in on this job') : '');
  }
  function tapHit(h) {
    if (h.p) { const st = stateOf(h.p); if (st === 'ok') { add([h.p]); setQ(''); } else if (st === 'nomail') setNm(m => ({ ...m, [h.p.key]: m[h.p.key] || '' })); return; }
    const n = add(h.co.people); setQ(''); if (!n) setMsg(t.ipNoneNew || 'Nobody new to add.');   /* patch SUBCO: the company row = all its people (each person row under it = just that one) */
  }
  function addNoMail(p) {
    const e = ipLow(nm[p.key]);
    if (!ipMail(e)) { setMsg(t.ipBadMail || 'Type a full e-mail address.'); return; }
    if (invitedHere[e] || onJob.has(e)) { setMsg(e + ' — ' + (t.ipAlready || 'already invited / bid in on this job')); return; }
    if (!inTray(e)) setTray(tr => tr.concat([{ email: e, name: p.name || '', company: p.co.company, kind: kindOf(p.co), typedFor: true }]));
    setNm(m => { const n = { ...m }; delete n[p.key]; return n; }); setMsg(''); setQ('');
  }
  /* the open box: a company's people, or everyone of a trade */
  const boxRows = React.useMemo(() => {
    if (!box || !dir) return [];
    if (box.kind === 'co') { const co = cos.find(c => c.key === box.key); return co ? co.people : []; }
    const rows = [];
    cos.filter(co => igStrict(co.trades, [box.trade])).sort((a, b) => (a.flag === 'preferred' ? 0 : 1) - (b.flag === 'preferred' ? 0 : 1) || a.company.localeCompare(b.company)).forEach(co => co.people.forEach(p => rows.push(p)));
    return rows;
  }, [box, dir, cos]);
  /* patch INVONCE: "Maybe (not listed as <trade>)" — the company name says the trade, but its listed trades do not: shown apart, never ticked */
  const maybeRows = React.useMemo(() => {
    if (!box || box.kind !== 'trade' || !dir) return [];
    const w = String(box.trade || '').toLowerCase().replace(/ing\b/, '').trim(); if (w.length < 3) return [];
    const rows = []; cos.filter(co => !igStrict(co.trades, [box.trade]) && co.company.toLowerCase().indexOf(w) > -1).forEach(co => co.people.forEach(p => rows.push(p)));
    return rows;
  }, [box, dir, cos]);
  const [maybeOpen, setMaybeOpen] = useState(false);
  const defTicks = React.useMemo(() => {   /* a trade: the first person at each company who can be invited; a company: nobody yet */
    const m = {}; if (!box || box.kind !== 'trade') return m;
    const seen = {}; boxRows.forEach(p => { if (stateOf(p) === 'ok' && !seen[p.co.key]) { seen[p.co.key] = 1; m[p.email] = true; } });
    return m;
  }, [box, boxRows, invitedHere, onJob]);
  const tk = ticks || defTicks;
  const ticked = boxRows.concat(maybeRows).filter(p => p.email && tk[p.email] && stateOf(p) === 'ok');   /* patch INVONCE: + a Maybe row ticked by hand */
  function boxAdd(all) { const n = add(all ? boxRows : ticked); setBox(null); setTicks(null); if (!n) setMsg(t.ipNoneNew || 'Nobody new to add.'); }
  async function send() {
    const list = tray.slice();
    typed.forEach(e => { if (!list.some(x => x.email === e)) { const p = byMail[e]; list.push(p ? { email: e, name: p.name, company: p.co.company, kind: kindOf(p.co) } : { email: e, name: '', company: '', kind: asWho, raw: true }); } });
    if (!list.length) { const m = q.trim() ? (t.ipPickOrMail || 'Pick someone from the list, or type a full e-mail address.') : (t.ipTypeFirst || 'Type a company, person, trade or e-mail.'); setMsg(m); showToast(m, 'error'); return; }
    const skip = list.filter(x => invitedHere[x.email] || onJob.has(x.email)), go = list.filter(x => !skip.includes(x));
    if (!go.length) { setMsg(skip.map(x => x.email).join(', ') + ' — ' + (t.ipAlready || 'already invited / bid in on this job')); return; }
    setBusy(true); setMsg('');
    const got = [], lw = []; let mailed = 0, failed = 0, err = '', queued = 0;   /* patch TRADELIC: lw — ⚠ License needed warnings */
    for (const x of go) {
      try { const r = await api('invite-send', { jobId: job.id, emails: [x.email], as: x.kind === 'supplier' ? 'supplier' : 'sub', company: String(x.company || '').trim().slice(0, 120) }); (r.invites || []).forEach(g => got.push(g)); mailed += r.mailed || 0; queued += r.queued || 0; if (r.licWarnMsg) lw.push(r.licWarnMsg); }
      catch (e) { failed++; err = e.message || Ls('Could not send the invite.', 'No se pudo enviar la invitación.'); }
    }
    if (got.length) setInvites(prev => { const next = [...prev.filter(i => !got.some(g => g.id === i.id)), ...got]; try { rememberLoaded(['invites'], { invites: next }); } catch (e) {} return next; });
    const done = new Set(got.map(g => ipLow(g.email)));
    setTray(tr => tr.filter(x => !done.has(x.email)));
    if (typed.length && typed.every(e => done.has(e) || invitedHere[e] || onJob.has(e))) setQ('');
    setMsg([got.length ? '✉ ' + got.length + ' ' + (t.igInvited || 'invited') : '', skip.length ? skip.length + ' ' + (t.ipSkipped || 'already invited — not sent again') : '', failed ? '⚠ ' + failed + ' ' + (t.ipFailed || 'not sent') + ' — ' + err : ''].filter(Boolean).join(' · '));
    if (failed) showToast(err, 'error'); else showToast(mailed ? t.inviteMailed + ' (' + mailed + ')' + invQueuedNote(queued) : (queued ? '✉️' + invQueuedNote(queued) : t.inviteNotMailed));   /* patch INVITEHOLD */
    if (lw.length) setMsg(m => [m, lw.join(' ')].filter(Boolean).join(' · '));   /* patch TRADELIC */
    setBusy(false);
  }
  const jobTrades = mbJobTrades(job, true);   /* patch TRADEEDIT: a trade closed for new bids gets no "Invite all" chip */
  const pill = on => ({ border: `1px solid ${on ? styles.accent : styles.border}`, background: on ? '#FFFBEB' : '#fff', borderRadius: 999, padding: '5px 10px', cursor: 'pointer', fontWeight: 700, fontSize: 12, color: styles.text, maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'left' });
  const small = { fontSize: 12, color: styles.text2 };
  const wrap = { overflowWrap: 'anywhere', wordBreak: 'break-word', minWidth: 0 };
  const badge = st => st === 'invited' ? <span data-ip-mark="invited" style={{ color: styles.green, fontWeight: 700 }}>✓ {t.ipInvited || 'invited'}</span>
    : st === 'onjob' ? <span data-ip-mark="onjob" style={{ color: styles.green, fontWeight: 700 }}>✓ {t.ipOnJob || 'bid in — on the job'}</span>
    : st === 'picked' ? <span data-ip-mark="picked" style={{ color: styles.accentDk, fontWeight: 700 }}>✓ {t.ipPicked || 'on the list'}</span> : null;
  const person = (p, withCo) => (
    <span style={wrap}>
      {withCo && <b>{p.co.flag === 'preferred' ? (isResidentialJob(job) ? '🏠 ' : '⭐ ') : ''}{p.co.company}</b>}
      {p.name ? <span>{withCo ? ' · ' : ''}{p.name}{p.role ? <span style={{ color: styles.text2 }}> ({p.role})</span> : null}</span> : null}
      {withCo && p.co.trades.length ? <span style={{ color: styles.text2 }}> · {p.co.trades.slice(0, 3).join(', ')}</span> : null}
      <span style={{ color: styles.text2 }}> · {p.email ? '📧 ' + p.email : '📵 ' + (t.ipNoMail || 'no e-mail — add one')}</span>
    </span>
  );
  const noMailBox = p => nm[p.key] !== undefined && (
    <div data-ip-nomailbox={p.key} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 6px 0' }}>
      <input data-ip-nomail={p.key} type="email" autoComplete="off" value={nm[p.key]} placeholder={(p.name || p.co.company) + ' — e-mail'} onChange={e => setNm(m => ({ ...m, [p.key]: e.target.value }))}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addNoMail(p); } }} style={{ ...inputStyle, padding: '7px 10px', fontSize: 16, flex: '1 1 180px', width: 'auto', minWidth: 0 }} />
      <button type="button" data-ip-nomail-add={p.key} onClick={() => addNoMail(p)} style={pill(true)}>＋ {t.ipAdd || 'Add'}</button>
      <span style={{ ...small, flexBasis: '100%' }}>{t.ipNoMailHint || 'Used for this invite. To keep it, add it on the sub\'s card in the CRM\'s Subs.'}</span>
    </div>
  );
  return (
    <div data-ip="1" style={{ marginBottom: 12, minWidth: 0 }}>
      <div data-invite-as={asWho} style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 8, fontSize: 12, flexWrap: 'wrap' }}>
        <span style={{ color: styles.text2 }}>{t.inviteAs}</span>
        {[['sub', '🔨 ' + t.inviteSub], ['supplier', '🧱 ' + t.inviteSupplier]].map(([k, l]) => (
          <button key={k} type="button" data-invite-pick={k} onClick={() => setAsWho(k)} style={pill(asWho === k)}>{l}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
        <input style={{ ...inputStyle, flex: '1 1 200px', width: 'auto', minWidth: 0, fontSize: 16 }} type="text" data-invite-email="1" data-ip-q="1" autoComplete="off"
          placeholder={t.ipPlaceholder || 'Company, person, trade or e-mail'} value={q}
          onFocus={load} onChange={e => { setQ(e.target.value); setMsg(''); load(); }}
          onKeyDown={e => { if (e.key !== 'Enter') return; e.preventDefault(); if (typed.length) addTyped(); else if (hits.length === 1) tapHit(hits[0]); }} />
        <button type="button" data-ip-fav="1" aria-pressed={favOnly} onClick={() => { setFavOnly(!favOnly); load(); }} title={Ls('Show every ⭐ favorite sub', 'Ver todos los subs ⭐ favoritos')} style={{ border: `1px solid ${favOnly ? '#D4A017' : styles.border}`, background: favOnly ? '#FFFBEB' : '#fff', color: '#1F2937', borderRadius: 999, padding: '0 12px', fontWeight: 700, fontSize: 13, minHeight: 40, cursor: 'pointer' }}>{favGroupName(favGroupOf(job))}</button>
        <Btn size="md" icon={Send} onClick={send} disabled={busy} data-invite-send="1">{busy ? '…' : (t.inviteSend || 'Invite') + (tray.length ? ' (' + (tray.length + typed.filter(e => !inTray(e)).length) + ')' : '')}</Btn>
      </div>
      {denied && <div data-ip-denied="1" style={{ ...small, color: '#B45309', marginBottom: 6 }}>{denied}</div>}
      {!denied && (ql.length >= 2 || favOnly) && (
        <div data-ip-hits="1" style={{ border: `1px solid ${styles.border}`, borderRadius: 8, background: '#fff', marginBottom: 8, overflow: 'hidden' }}>
          {typed.length > 0 && <button type="button" data-ip-addmail="1" onClick={addTyped} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', borderBottom: `1px solid ${styles.border}`, background: '#FFFBEB', cursor: 'pointer', fontSize: 13, ...wrap }}>
            ＋ {t.ipAddMail || 'Add'} <b>{typed.join(', ')}</b></button>}
          {!dir && <div style={{ ...small, padding: '8px 10px' }}>{t.ipLoading || 'Loading the CRM\'s subs…'}</div>}
          {dir && !hits.length && !typed.length && <div data-ip-nohit="1" style={{ ...small, padding: '8px 10px' }}>{t.ipNoHit || 'No sub matches — keep typing, or type their e-mail.'}</div>}
          {hits.map(h => {
            const st = h.p ? stateOf(h.p) : '', multi = !h.p;
            const usable = multi ? h.co.people.filter(p => stateOf(p) === 'ok').length : 0;
            return (
              <div key={h.co.key + (h.p ? '|' + h.p.key : '')} data-ip-under={h.under ? '1' : undefined} style={{ borderBottom: `1px solid ${styles.border}`, paddingLeft: h.under ? 22 : 0 }}>
                <button type="button" data-ip-hit={h.p ? h.p.key : h.co.key} data-ip-state={multi ? 'company' : st} onClick={() => tapHit(h)}
                  style={{ display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', textAlign: 'left', padding: '8px 10px', border: 'none', background: st === 'invited' || st === 'onjob' ? styles.cream : '#fff', cursor: st === 'invited' || st === 'onjob' ? 'default' : 'pointer', fontSize: 13 }}>
                  {multi ? <span style={wrap}><b>{h.co.flag === 'preferred' ? (isResidentialJob(job) ? '🏠 ' : '⭐ ') : ''}{h.co.company} — {h.co.people.length} {t.ipPeople || 'people'}</b><span style={{ color: styles.text2 }}>{h.co.trades.length ? ' · ' + h.co.trades.slice(0, 3).join(', ') : ''} · {Ls('everyone at this company', 'todos en esta compañía')}</span></span> : h.under ? <span style={wrap}>↳ {person(h.p, false)}</span> : person(h.p, true)}
                  <span style={{ fontSize: 11, flexShrink: 0 }}>{resCo(h.co) ? <span data-ip-res="1" title={Ls('Does residential work', 'Hace trabajo residencial')}>🏠 </span> : null}{badge(st) || (multi ? <span style={{ color: styles.text2 }}>{usable} {t.ipCan || 'to invite'}</span> : <span style={{ color: styles.text2 }}>{h.co.src === 'crm' ? Ls('CRM Subs', 'Subs del CRM') : (t.ipSite || 'Bid site')}</span>)}</span>
                </button>
                {multi ? <div style={{ padding: '0 10px 6px' }}><button type="button" data-ip-tickwho={h.co.key} onClick={() => { setBox({ kind: 'co', key: h.co.key }); setTicks(null); }} style={pill(false)}>{t.ipTick || 'tick who'} ▸</button></div> : null}
                {h.p && noMailBox(h.p) ? <div style={{ padding: '0 10px' }}>{noMailBox(h.p)}</div> : null}
              </div>
            );
          })}
        </div>
      )}
      {jobTrades.length > 0 && !denied && (
        <div data-ip-trades="1" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, alignItems: 'center' }}>
          {jobTrades.map(tr => <button key={tr} type="button" data-ip-trade={tr} onClick={() => { load(); setBox(box && box.kind === 'trade' && box.trade === tr ? null : { kind: 'trade', trade: tr }); setTicks(null); }} style={pill(box && box.kind === 'trade' && box.trade === tr)}>{(t.ipAllOf || 'Invite all') + ' ' + tradeName(tr) + ' ' + (t.ipSubsWord || 'subs')}</button>)}
        </div>
      )}
      {box && (
        <div data-ip-box={box.kind === 'trade' ? 'trade:' + box.trade : box.key} style={{ border: `2px solid ${styles.accent}`, borderRadius: 8, padding: 10, marginBottom: 8, background: '#FFFDF5', minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, ...wrap }}>{box.kind === 'trade' ? (t.ipWhoTrade || 'Who would be invited —') + ' ' + box.trade : ((cos.find(c => c.key === box.key) || {}).company || '') + ' — ' + (t.ipTickWho || 'tick who to invite')}</div>
          {!dir ? <div style={small}>{t.ipLoading || 'Loading the CRM\'s subs…'}</div> : !boxRows.length ? <div data-ip-empty="1" style={small}>{t.ipNoneTrade || 'No subs with this trade in the CRM or on the bid site.'}</div> : (
            <div style={{ display: 'grid', gap: 2, maxHeight: 340, overflowY: 'auto' }}>
              {boxRows.map(p => { const st = stateOf(p); return (
                <div key={p.key} data-ip-row={p.email || p.key} data-ip-state={st} style={{ fontSize: 13, padding: '4px 0', borderBottom: `1px dashed ${styles.border}` }}>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: st === 'ok' ? 'pointer' : 'default' }}>
                    <input type="checkbox" data-ip-tick={p.email || p.key} disabled={st !== 'ok'} checked={st === 'ok' ? !!tk[p.email] : st !== 'nomail'}
                      onChange={() => setTicks({ ...tk, [p.email]: !tk[p.email] })} style={{ marginTop: 3, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0 }}>{person(p, box.kind === 'trade')} {badge(st)}{p.foreign ? <span data-ip-foreign={p.email} style={{ marginLeft: 6, background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', borderRadius: 999, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>⚠ {Ls('Contact may not belong to this company', 'Puede que este contacto no sea de esta empresa')}</span> : null}</span>
                  </label>
                  {st === 'nomail' && (nm[p.key] === undefined ? <button type="button" data-ip-nomail-open={p.key} onClick={() => setNm(m => ({ ...m, [p.key]: '' }))} style={{ border: 'none', background: 'transparent', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: '2px 0 0 24px', fontSize: 12 }}>＋ {t.ipAddMailFor || 'add an e-mail'}</button> : <div style={{ paddingLeft: 24 }}>{noMailBox(p)}</div>)}
                </div>); })}
            </div>
          )}
          {maybeRows.length > 0 && <div data-ip-maybe={maybeRows.length} style={{ marginTop: 6, border: `1px dashed ${styles.border}`, borderRadius: 6 }}>
            <button type="button" data-ip-maybe-toggle="1" onClick={() => setMaybeOpen(!maybeOpen)} style={{ background: 'transparent', border: 'none', padding: '6px 8px', fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>{maybeOpen ? '▾' : '▸'} {Ls('Maybe (not listed as', 'Quizás (no figura como')} {box.trade}) ({maybeRows.length})</button>
            {maybeOpen && maybeRows.map(p => { const st = stateOf(p); return <label key={p.key} data-ip-maybe-row={p.email || p.key} style={{ display: 'flex', gap: 8, padding: '3px 8px', fontSize: 13 }}>
              <input type="checkbox" disabled={st !== 'ok'} checked={st === 'ok' ? !!(ticks && ticks[p.email]) : false} onChange={() => setTicks({ ...tk, [p.email]: !tk[p.email] })} /> <span>{person(p, true)} <span style={{ color: styles.text2 }}>· {(p.co.trades || []).join(', ') || Ls('no trade on file', 'sin oficio')}</span></span></label>; })}
          </div>}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" data-ip-boxadd="1" disabled={!ticked.length} onClick={() => boxAdd(false)} style={{ ...pill(true), opacity: ticked.length ? 1 : 0.5 }}>＋ {(t.ipAddTicked || 'Add the ticked') + ' (' + ticked.length + ')'}</button>
            {box.kind === 'co' && <button type="button" data-ip-coall="1" onClick={() => boxAdd(true)} style={pill(false)}>{t.ipAllCo || 'All at this company'}</button>}
            <button type="button" data-ip-boxclose="1" onClick={() => { setBox(null); setTicks(null); }} style={{ ...pill(false), fontWeight: 500 }}>{t.cancel || Ls('Cancel', 'Cancelar')}</button>
          </div>
        </div>
      )}
      {tray.length > 0 && (
        <div data-ip-tray="1" style={{ border: `1px solid ${styles.border}`, borderRadius: 8, padding: 8, marginBottom: 8, background: styles.cream }}>
          <div style={{ ...small, fontWeight: 700, marginBottom: 4 }}>{t.ipToInvite || 'To invite'} ({tray.length}) — {t.ipTapInvite || 'tap Invite to e-mail them'}</div>
          {tray.map(x => (
            <div key={x.email} data-ip-sel={x.email} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', fontSize: 13, padding: '3px 0' }}>
              <span style={{ flex: '1 1 200px', ...wrap }}>{x.company ? <b>{x.company}</b> : null}{x.name ? (x.company ? ' · ' : '') + x.name : ''}{x.company || x.name ? ' · ' : ''}📧 {x.email}{x.kind === 'supplier' ? ' · 🧱' : ''}</span>
              {x.raw && <input data-ip-selco={x.email} value={x.company} placeholder={t.ipCoOpt || 'Company (optional)'} onChange={e => { const v = e.target.value; setTray(tr => tr.map(y => y.email === x.email ? { ...y, company: v } : y)); }} style={{ ...inputStyle, padding: '5px 8px', fontSize: 16, flex: '1 1 140px', width: 'auto', minWidth: 0 }} />}
              <button type="button" data-ip-unsel={x.email} onClick={() => setTray(tr => tr.filter(y => y.email !== x.email))} title={t.ipRemove || 'Remove'} style={{ border: 'none', background: 'transparent', color: styles.red, cursor: 'pointer', padding: 2 }}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
      {msg && <div data-ip-msg="1" style={{ ...small, color: styles.text, marginBottom: 6, ...wrap }}>{msg}</div>}
    </div>
  );
}

/* ============================================================
   ACTIVITY PANEL — shows who's viewed / downloaded this job's plans
   ============================================================ */
/* ============================================================
   MESSAGES PANEL — per-job conversation thread
   Admin sees ALL threads on the job (grouped by sub). Sub sees only their own.
   
   Data model per message:
   {
     id, jobId, senderId, senderName, senderCompany, senderRole,
     recipientSubId,   // for admin→sub messages: which sub thread this belongs to
     body, at, readBy: [userId, ...]
   }
   
   When sub sends: recipientSubId = null (their user id is the thread key)
   When admin sends: recipientSubId = target sub's user id
   Thread key: message.senderRole === 'sub' ? message.senderId : message.recipientSubId
   
   Future CRM integration: messages carry `graycoRecipients` (PM + Estimator + office
   ids) so the CRM can route them to the right person's alert queue.
   ============================================================ */
/* patch NOUNKNOWN (owner 12/10: "Unknown · 1 msg · 15h ago" — "No one should be unknown"): a staff thread's name, best first —
   the account on the staff list, else what the server worked out (threadWho: the account even when unconfirmed / deleted, a CRM
   contact on its phone / e-mail), else the sender's own company / name, else the phone / e-mail, else "Sub portal message". */
function spThreadWho(key, thread, users) {
  const TW = (typeof window !== 'undefined' && window._gcThreadWho) || null;
  const good = v => (TW ? TW.goodName(v) : String(v || '').trim());
  const u = (users || []).find(x => x && x.id === key);
  const un = u ? (good(u.company) || good(u.name)) : '';
  if (un) return { label: un, matched: true, note: '' };
  const w = (thread || []).map(m => m && m.threadWho).filter(x => x && x.label).pop();
  if (w) return { label: w.label, matched: !!w.matched, note: w.note || '' };
  if (TW) { const r = TW.resolve({ id: key, phone: u && u.phone, email: u && u.email, name: (thread || []).filter(m => m && m.senderRole !== 'admin' && m.senderId === key).map(m => good(m.senderCompany) || good(m.senderName)).filter(Boolean).pop(), channel: 'subportal' }, TW.index({}));
    return { label: r.label, matched: false, note: '' }; }
  return { label: 'Sub portal message', matched: false, note: '' };
}
/* patch DLFIX (owner 12/16): the bar a failed plan / file download shows (after its one quiet retry) — "We couldn't download this file.
   Please message <estimator> (estimator) and <PM> (project manager) for the plans or any questions." with 💬 Message them (the job's own
   message thread, prefilled with the file name — sent only when the sub presses Send; it reaches GrayCo like every bid-site message) and
   Try again. Only GrayCo staff names the sub's job view already carries; nobody set → "message GrayCo". Nothing is e-mailed or texted. */
/* patch FAILMAIL (owner 12/22): something a sub tapped failed → what it said + ✉️ E-mail the job's estimator */
function FailMailBar({ clearToast, user, users, activeJob }) {
  const [f, setF] = useState(null), sub = !!(user && user.role === 'sub');
  useEffect(() => { if (!sub) return undefined; onSiteFail(i => { setF(i); if (clearToast) clearToast(); return true; });   /* no green "sent" behind it */
    return () => onSiteFail(null); }, [sub]);
  useEffect(() => { setF(null); }, [activeJob && activeJob.id]);
  if (!f || !sub) return null;
  const es = curLang() === 'es', w = failWho(activeJob, users);
  return (
    <div role="alert" data-failmail="1" style={{ position: 'fixed', left: 16, right: 16, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', zIndex: 9400, maxWidth: 560, margin: '0 auto',
      background: '#fff', border: '2px solid ' + styles.red, borderRadius: 10, boxShadow: styles.shadowLg, padding: '12px 14px', fontSize: 14, lineHeight: 1.45, color: styles.text || '#111' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <span style={{ color: styles.red, flexShrink: 0, paddingTop: 1 }}><AlertCircle size={18} /></span>
        <div style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}><div style={{ fontWeight: 700 }}>{es ? 'Eso no pasó.' : "That didn't go through."}</div><div data-failmail-msg="1">{f.msg}</div>
          <div style={{ marginTop: 4 }}>{es ? 'Si sigue pasando, escriba a ' : 'If it keeps happening, e-mail '}<b>{w.name}{w.role === 'estimator' ? (es ? ' (estimador)' : ' (estimator)') : ''}</b>{w.name !== w.email ? <span style={{ userSelect: 'all' }}> · {w.email}</span> : ''}</div></div>
        <button type="button" aria-label={es ? 'Cerrar' : 'Close'} data-failmail-x="1" onClick={() => setF(null)} style={{ background: 'none', border: 0, fontSize: 18, cursor: 'pointer', padding: 2, minWidth: 40, minHeight: 40, color: styles.text2 }}>✕</button>
      </div>
      <a href={failMailto({ job: activeJob, users, user, what: f.msg, es })} data-failmail-go="1" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, padding: '9px 14px', marginTop: 10, boxSizing: 'border-box', borderRadius: 6, fontWeight: 700, fontSize: 14, textDecoration: 'none', background: styles.accent, color: styles.navy }}>✉️ {es ? 'E-mail a ' : 'E-mail '}{w.name}</a>
    </div>
  );
}
function DlFailBar({ t, user, jobs, users, activeJob, setActiveJob, setView }) {   /* patch STAFFDL: + user (staff get the staff line) */
  const [f, setF] = useState(null);
  useEffect(() => { onDownloadFail(info => { setF({ ...info, at: Date.now() }); }); return () => onDownloadFail(null); }, []);
  if (!f) return null;
  const es = curLang() === 'es';
  const job = (activeJob && activeJob.id === f.jobId ? activeJob : null) || (jobs || []).find(j => j && j.id === f.jobId) || activeJob || null;
  const staff = !!(user && user.role === 'admin');   /* patch STAFFDL: GrayCo staff (by role) — never "message the estimator / PM" */
  const names = dlContacts(job, users, user && user.name);
  const msg = staff ? staffDlMessage(f, es) : f.drive
    ? (es ? 'Este archivo es un enlace de Google Drive que todavía no está compartido — envíe un mensaje a ' + dlWho(names, true) + ' para los planos.'
          : "This file is a Google Drive link that isn't shared yet — message " + dlWho(names, false) + ' for the plans.')
    : dlMessage(names, es);
  const to = dlWho(names, es);
  function messageThem() {
    const detail = { jobId: job ? job.id : f.jobId, text: dlDraft(f.name, es), to };
    const go = () => {
      window.dispatchEvent(new CustomEvent('gc-dl-msg', { detail }));
      const d = document.querySelector('[data-msg="draft"]');
      if (d) { const box = document.getElementById('job-messages'); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => { try { d.focus({ preventScroll: true }); } catch (e) { /* gone */ } }, 350); return true; }
      /* no message thread on this view → the page's own way to reach GrayCo (📄 Request plans / Ask GrayCo a question) */
      const alt = document.querySelector('#plans-request, [data-msg-us], [data-ask-q]');
      if (alt) { alt.scrollIntoView({ behavior: 'smooth', block: 'center' }); return true; }
      return false;
    };
    setF(null);
    if (job && (!activeJob || activeJob.id !== job.id) && setActiveJob) { if (setView) setView('jobs'); setActiveJob(job); setTimeout(go, 500); } else go();
  }
  function tryAgain() { const r = f.retry; setF(null); if (typeof r === 'function') r(); }
  const btn = { padding: '9px 14px', borderRadius: 6, fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', minHeight: 40 };
  return (
    <div role="alert" data-dlfail="1" data-dlfail-drive={f.drive ? '1' : undefined} style={{
      position: 'fixed', left: 16, right: 16, bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', zIndex: 9500, maxWidth: 560, margin: '0 auto',
      background: '#fff', border: '2px solid ' + styles.red, borderRadius: 10, boxShadow: styles.shadowLg, padding: '12px 14px',
      fontSize: 14, lineHeight: 1.45, color: styles.text || '#111',
    }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <span style={{ color: styles.red, flexShrink: 0, paddingTop: 1 }}><AlertCircle size={18} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          {f.name && <div data-dlfail-file="1" style={{ fontWeight: 700, wordBreak: 'break-word', marginBottom: 2 }}>{f.name}</div>}
          <div data-dlfail-msg="1">{msg}</div>
        </div>
        <button type="button" aria-label={es ? 'Cerrar' : 'Close'} data-dlfail-x="1" onClick={() => setF(null)} style={{ background: 'none', border: 0, fontSize: 18, cursor: 'pointer', padding: 2, color: styles.text2 }}>✕</button>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        {!staff && <button type="button" data-dlfail-msgbtn="1" onClick={messageThem} style={{ ...btn, background: styles.accent, color: styles.navy, border: 'none' }}>💬 {es ? 'Enviarles un mensaje' : 'Message them'}</button>}
        {!staff && <a data-dlfail-mail="1" href={failMailto({ job, users, user, file: f.name, what: msg, es })} style={{ ...btn, display: 'inline-flex', alignItems: 'center', boxSizing: 'border-box', textDecoration: 'none', background: '#fff', color: styles.text || '#111', border: '1px solid ' + styles.border }}>✉️ {es ? 'E-mail a ' : 'E-mail '}{failWho(job, users).name}</a>}
        {typeof f.retry === 'function' && <button type="button" data-dlfail-retry="1" onClick={tryAgain} style={{ ...btn, background: '#fff', color: styles.text || '#111', border: '1px solid ' + styles.border }}>↻ {es ? 'Intentar otra vez' : 'Try again'}</button>}
      </div>
    </div>
  );
}

function MessagesPanel({ t, job, user, users, messages, setMessages, isAdmin, showToast, onLink }) {
  const jobMessages = messages.filter(m => m.jobId === job.id);

  // Mark messages read by this user on mount and on new message
  React.useEffect(() => {
    const toMark = jobMessages.filter(m => !(m.readBy || []).includes(user.id));
    if (toMark.length === 0) return;
    const ids = new Set(toMark.map(m => m.id));
    setMessages(prev => prev.map(m => ids.has(m.id) ? { ...m, readBy: [...(m.readBy || []), user.id] } : m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobMessages.length]);

  const [draft, setDraft] = React.useState('');
  const [activeSubThread, setActiveSubThread] = React.useState(null);  // admin: which sub thread to view
  const [dlTo, setDlTo] = React.useState('');   /* patch DLFIX: "To: <estimator> and <PM>" over a 💬 Message them draft */
  React.useEffect(() => {   /* patch DLFIX: 💬 Message them on a failed download → this job's thread, prefilled (sent only when they press Send) */
    if (isAdmin) return undefined;
    const on = ev => { const d = ev && ev.detail; if (!d || d.jobId !== job.id) return; setDraft(d.text || ''); setDlTo(d.to || ''); };
    window.addEventListener('gc-dl-msg', on);
    return () => window.removeEventListener('gc-dl-msg', on);
  }, [job.id, isAdmin]);

  // Group messages by sub thread key
  function threadKeyOf(m) {
    return m.senderRole === 'sub' ? m.senderId : m.recipientSubId;
  }

  const threads = {};
  jobMessages.forEach(m => {
    const key = threadKeyOf(m);
    if (!key) return;
    if (!threads[key]) threads[key] = [];
    threads[key].push(m);
  });
  Object.values(threads).forEach(arr => arr.sort((a, b) => new Date(a.at) - new Date(b.at)));

  const subThreadKeys = Object.keys(threads).sort((a, b) => {
    const lastA = threads[a][threads[a].length - 1].at;
    const lastB = threads[b][threads[b].length - 1].at;
    return new Date(lastB) - new Date(lastA);
  });

  // Sub's own thread
  const myThread = threads[user.id] || [];

  // Determine assigned GrayCo team for this job (for CRM routing metadata)
  const pm = users.find(u => u.id === job.pmId);
  const est = users.find(u => u.id === job.estimatorId);
  const office = users.find(u => (u.email || '').toLowerCase() === 'office@grayco-cs.com');
  const graycoRecipients = [pm, est, office].filter(Boolean).map(u => ({ id: u.id, name: u.name, role: u.title || 'Admin' }));

  function send() {
    if (!draft.trim()) return;
    const targetSubId = isAdmin ? activeSubThread : null;
    if (isAdmin && !targetSubId) {
      showToast(Ls('Pick a sub thread first.', 'Primero elija la conversación de un sub.'), 'error');
      return;
    }
    const newMsg = {
      id: newId('msg'),
      jobId: job.id,
      senderId: user.id,
      senderName: user.name,
      senderCompany: user.company,
      senderRole: user.role,
      recipientSubId: targetSubId,
      body: draft.trim(),
      at: new Date().toISOString(),
      readBy: [user.id],
      // CRM routing metadata: which GrayCo team members should be alerted
      graycoRecipients: user.role === 'sub' ? graycoRecipients : null,
    };
    setMessages([...messages, newMsg]);
    setDlTo(''); setDraft('');
    if (!isAdmin && showToast) showToast(sentWho(job, users, t === T.es));   /* patch BIDPATH MSGWHO */
  }

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    const es = t === T.es;   /* patch BIDES */
    if (s < 60) return es ? 'ahora mismo' : 'just now';
    if (s < 3600) return es ? `hace ${Math.floor(s / 60)} min` : `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return es ? `hace ${Math.floor(s / 3600)} h` : `${Math.floor(s / 3600)}h ago`;
    if (s < 604800) return es ? `hace ${Math.floor(s / 86400)} d` : `${Math.floor(s / 86400)}d ago`;
    return new Date(iso).toLocaleDateString(dloc());
  }

  function MessageBubble({ m, showSender = true }) {
    const isMine = m.senderId === user.id;
    return (
      <div style={{
        display: 'flex', flexDirection: 'column',
        alignItems: isMine ? 'flex-end' : 'flex-start',
        marginBottom: 8,
      }}>
        {showSender && (
          <div style={{
            fontSize: 10, color: styles.text3, fontWeight: 600,
            marginBottom: 3, letterSpacing: '-0.005em',
          }}>
            {isMine ? (t === T.es ? 'Usted' : 'You') : (m.senderRole === 'sub' ? m.senderCompany : `${m.senderName} · ${t.graycoTeam}`)}
            {' · '}{timeAgo(m.at)}
          </div>
        )}
        <div style={{
          maxWidth: '80%', padding: '9px 13px', borderRadius: 12,
          background: isMine ? styles.accent : styles.surface,
          color: isMine ? styles.navy : styles.text,
          fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap',
          border: isMine ? 'none' : `1px solid ${styles.border}`,
        }}>{!isMine && m.senderRole !== 'sub' ? <Tx text={m.body} jobId={job.id} /> : m.body}</div>
      </div>
    );
  }

  return (
    <Card style={{ marginTop: 12 }} id={isAdmin ? undefined : 'job-messages'}>
      <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
        <MessageSquare size={18} /> {t.messages}
        {jobMessages.length > 0 && (
          <span style={{
            marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: styles.text2,
            background: styles.surface, padding: '3px 10px', borderRadius: styles.radiusFull,
          }}>{jobMessages.length}</span>
        )}
      </h3>
      <div style={{ fontSize: 11, color: styles.text3, marginBottom: 12, lineHeight: 1.5 }}>
        {t.messagesHint}
      </div>

      {isAdmin ? (
        // ADMIN VIEW: list of sub threads on the left, active thread on the right
        <div>
          {subThreadKeys.length === 0 ? (
            <div style={{ fontSize: 12, color: styles.text2, fontStyle: 'italic', padding: 8 }}>
              {t.noMessages}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 12, minHeight: 200 }}>
              {/* Thread list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, borderRight: `1px solid ${styles.border}`, paddingRight: 8 }}>
                {subThreadKeys.map(key => {
                  const thread = threads[key];
                  const lastMsg = thread[thread.length - 1];
                  const who = spThreadWho(key, thread, users);   /* patch NOUNKNOWN */
                  const unread = thread.filter(m => !(m.readBy || []).includes(user.id) && m.senderId !== user.id).length;
                  return (
                    <button key={key} onClick={() => setActiveSubThread(key)}
                      style={{
                        textAlign: 'left', padding: '8px 10px', cursor: 'pointer',
                        border: `2px solid ${activeSubThread === key ? styles.accent : 'transparent'}`,
                        background: activeSubThread === key ? '#FFFBEB' : '#fff',
                        borderRadius: 6, fontFamily: styles.fontBody,
                      }}>
                      <div style={{ fontWeight: 700, fontSize: 12, letterSpacing: '-0.01em' }}>
                        <span data-tw-label={who.matched ? 'matched' : 'other'}>{who.label}</span>
                        {unread > 0 && (
                          <span style={{
                            marginLeft: 6, background: styles.red, color: '#fff',
                            fontSize: 10, padding: '1px 6px', borderRadius: 999, fontWeight: 700,
                          }}>{unread}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 10, color: styles.text3, marginTop: 2 }}>
                        {thread.length} msg · {timeAgo(lastMsg.at)}
                      </div>
                    </button>
                  );
                })}
              </div>
              {/* Active thread */}
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {activeSubThread ? (
                  <>
                    {(() => { const w = spThreadWho(activeSubThread, threads[activeSubThread], users); return (   /* patch NOUNKNOWN: who this is, and ➕ Link to… when not a known contact */
                      <div data-tw-head="1" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8, fontSize: 12 }}>
                        <b style={{ fontSize: 13 }}>{w.label}</b>
                        {w.note && <span style={{ color: styles.text3 }}>· {w.note}</span>}
                        {!w.matched && onLink && <button type="button" data-tw-link="1" onClick={() => onLink(activeSubThread)}
                          style={{ marginLeft: 'auto', padding: '3px 9px', fontSize: 11, fontWeight: 600, border: `1px solid ${styles.border}`, borderRadius: 999, background: '#fff', cursor: 'pointer', fontFamily: 'inherit' }}>
                          ➕ {Ls('Link to…', 'Vincular a…')}</button>}
                      </div>); })()}
                    <div style={{ maxHeight: 300, overflow: 'auto', paddingRight: 4, marginBottom: 10 }}>
                      {threads[activeSubThread].map(m => <MessageBubble key={m.id} m={m} />)}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <textarea style={{
                        ...inputStyle, minHeight: 44, resize: 'vertical', flex: 1,
                        fontFamily: 'inherit', fontSize: 13,
                      }}
                        placeholder={t.typeMessage} value={draft}
                        onChange={e => setDraft(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
                      <Btn icon={Send} onClick={send} disabled={!draft.trim()}>{t.sendMessage}</Btn>
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: styles.text2, fontStyle: 'italic', padding: 20, textAlign: 'center' }}>
                    {Ls('Select a sub on the left to view their conversation.', 'Elija un sub a la izquierda para ver su conversación.')}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        // SUB VIEW: just their own thread with the GrayCo team
        <div>
          <div style={{ maxHeight: 300, overflow: 'auto', paddingRight: 4, marginBottom: 10 }}>
            {myThread.length === 0 ? (
              <div style={{ fontSize: 12, color: styles.text2, fontStyle: 'italic', padding: 12, textAlign: 'center' }}>
                {t.noMessages}
              </div>
            ) : (
              myThread.map(m => <MessageBubble key={m.id} m={m} />)
            )}
          </div>
          {dlTo && <div data-dl-msgto="1" style={{ fontSize: 12, color: styles.text2, marginBottom: 4 }}>{(curLang() === 'es' ? 'Para: ' : 'To: ') + dlTo}</div>}
          <div style={{ display: 'flex', gap: 6 }}>
            <textarea style={{
              ...inputStyle, minHeight: 44, resize: 'vertical', flex: 1,
              fontFamily: 'inherit', fontSize: 13,
            }}
              placeholder={t.typeMessage} value={draft} data-msg="draft" data-dl-to={dlTo || undefined}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
            <Btn icon={Send} data-msg="send" onClick={send} disabled={!draft.trim()}>{t.sendMessage}</Btn>
          </div>
        </div>
      )}
    </Card>
  );
}

/* ============================================================
   patch MANUALBID (owner 12/3) — "neded to be able to add manuel bids here so i can estimate better, make sure it works together"
   The ACTIVITY card of each sub: ＋ Enter bid (a bid that came by e-mail / phone / PDF), and ＋ a sub not listed (pick a CRM sub or a portal
   account, or type a new name + trade). Saved by the server exactly like a portal bid (subportal.js bid-manual: source 'manual', enteredBy) —
   it shows on the card and in Bids received (ranked), accepts, goes into the estimate and the CRM's 📨 Bids / 🏆 Award like any bid.
   ✎ Edit keeps every change (history), 🗄 Withdraw archives it (kept, ↩ Restore). Nothing here e-mails or texts the sub; inline, no popups.
   ============================================================ */
const MB_VIA = () => [['email', 'E-mail'], ['phone', Ls('Phone', 'Teléfono')], ['paper', Ls('Paper / PDF', 'Papel / PDF')], ['text', Ls('Text', 'Texto')], ['in person', Ls('In person', 'En persona')]];
const mbDay = iso => { const d = String(iso || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };
function mbJobTrades(job, openOnly) {
  const a = Array.isArray(job && job.tradesSought) ? job.tradesSought.map(x => (x && typeof x === 'object' ? x.trade : x)) : teSplitTop(job && job.tradesSought);
  const b = (Array.isArray(job && job.tradeScopes) ? job.tradeScopes : []).filter(x => !(openOnly && x && x.closed)).map(x => x && x.trade);   /* patch TRADEEDIT: openOnly → no closed trades */
  return a.concat(b).map(x => String(x || '').trim()).filter((x, i, l) => x && l.indexOf(x) === i);
}
/* the form: mode 'card' (a sub on the Activity list: their portal account), 'other' (pick / type), 'edit' (a manual bid) */
function MbForm({ job, mode, sub, rec, users, me, onSaved, onCancel, showToast }) {
  const r0 = rec || {};
  const [f, setF] = useState({
    company: mode === 'card' ? (sub.company || sub.name || '') : (r0.userCompany || ''), contact: mode === 'card' ? (sub.name || '') : (r0.contactName || ''),
    email: r0.contactEmail || '', phone: r0.contactPhone || '', trade: r0.trade || (sub && sub.trade) || '', amount: r0.amount != null && r0.amount !== '' ? String(r0.amount) : '',
    inclusions: r0.inclusions || '', exclusions: r0.exclusions || '', notes: r0.notes || '', receivedAt: r0.receivedAt || new Date().toISOString().slice(0, 10), via: r0.receivedVia || 'email',
  });
  const [docs, setDocs] = useState(r0.docs || []);
  const [pick, setPick] = useState(null);           // { kind: 'portal' | 'crm', id, label }
  const [q, setQ] = useState('');
  const [dir, setDir] = useState(null);             // the CRM's subs (staff only)
  const [trades, setTrades] = useState(mbJobTrades(job));
  const [invite, setInvite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    let on = true;
    api('bid-perm', { jobId: job.id }).then(r => { if (on && r.trades) setTrades(tt => tt.concat(r.trades).filter((x, i, l) => x && l.indexOf(x) === i)); }).catch(() => {});
    if (mode === 'other') api('crm-subs').then(r => { if (on) setDir(r.subs || []); }).catch(() => { if (on) setDir([]); });
    return () => { on = false; };
  }, [job.id]);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const portalSubs = (users || []).filter(u => u && u.role === 'sub');
  const ql = q.trim().toLowerCase();
  const hits = mode !== 'other' || ql.length < 2 || pick ? [] : portalSubs.filter(u => ((u.company || '') + ' ' + (u.name || '')).toLowerCase().includes(ql)).slice(0, 6).map(u => ({ key: 'p:' + u.id, kind: 'portal', id: u.id, company: u.company || u.name, name: u.name, trade: (u.trades || [])[0] || '', tag: Ls('On the bid site', 'En el sitio de licitaciones') }))
    .concat((dir || []).filter(c => c.flag !== 'dnu' && ((c.company || '') + ' ' + (c.name || '') + ' ' + (c.trade || '')).toLowerCase().includes(ql)).slice(0, 8).map(c => ({ key: 'c:' + c.id, kind: 'crm', id: c.id, company: c.company || c.name, name: c.company && c.name !== c.company ? c.name : '', trade: c.trade || '', email: c.email, phone: c.phone, tag: (c.flag === 'preferred' ? '⭐ ' : '') + Ls('CRM Subs', 'Subs del CRM') })));
  function choose(h) {
    setPick({ kind: h.kind, id: h.id, label: h.company });
    setQ(h.company);
    setF(x => ({ ...x, company: h.company, contact: x.contact || h.name || '', trade: x.trade || h.trade || '', email: h.kind === 'crm' ? (h.email || '') : '', phone: h.kind === 'crm' ? (h.phone || '') : '' }));
  }
  async function save() {
    setErr('');
    const company = mode === 'other' ? (pick ? f.company : q.trim()) : f.company.trim();
    if (!company) { setErr(Ls('Pick the company, or type a new one.', 'Elija la compañía o escriba una nueva.')); return; }
    if (mode === 'other' && !pick && !f.trade.trim()) { setErr(Ls('A new company needs its trade.', 'Una compañía nueva necesita su oficio.')); return; }
    if (!(bmNum(f.amount) > 0)) { setErr(Ls('Enter the bid amount.', 'Escriba el monto de la oferta.')); return; }
    setBusy(true);
    try {
      const up = [];
      for (const d of docs) up.push(d.dataUrl && String(d.dataUrl).startsWith('data:') ? { id: d.id, name: d.name, type: d.type, size: d.size, fileRef: await uploadDataUrl(d.dataUrl, d.name) } : d);
      const body = { kind: 'bids', company, contact: f.contact.trim(), email: f.email.trim(), phone: f.phone.trim(), trade: f.trade.trim(), amount: bmNum(f.amount), inclusions: f.inclusions, exclusions: f.exclusions, notes: f.notes, receivedAt: f.receivedAt, via: f.via, docs: up };
      let r;
      if (mode === 'edit') r = await api('bid-manual-edit', { ...body, id: r0.id });
      else r = await api('bid-manual', { ...body, jobId: job.id, invite: mode === 'other' && !pick && invite,
        ...(mode === 'card' ? { userId: sub.userId } : pick && pick.kind === 'portal' ? { userId: pick.id } : pick && pick.kind === 'crm' ? { crmSubId: pick.id } : {}) });
      onSaved(r);
    } catch (e) { setErr(e.message || Ls('Not saved.', 'No se guardó.')); }
    setBusy(false);
  }
  const cell = { ...inputStyle, padding: '8px 10px', fontSize: 13, marginBottom: 0, width: '100%', boxSizing: 'border-box' };
  const lab = { fontSize: 11, color: styles.text2, fontWeight: 600, display: 'grid', gap: 3, minWidth: 0 };
  const tid = 'mbtr-' + (mode === 'edit' ? r0.id : mode === 'card' ? sub.userId : 'other');
  const linked = mode === 'edit' && !!r0.userId;
  return (
    <div data-mb-form={mode === 'edit' ? 'edit:' + r0.id : mode === 'card' ? 'card:' + sub.userId : 'other'} style={{ border: `2px solid ${styles.accent}`, borderRadius: 10, padding: 12, margin: '8px 0', background: '#FFFDF5' }}>
      <div style={{ fontWeight: 700, marginBottom: 2 }}>{mode === 'edit' ? Ls('✎ Change this bid', '✎ Cambiar esta oferta') : mode === 'card' ? Ls('＋ Enter the bid ', '＋ Anotar la oferta que nos mandó ') + (sub.company || sub.name) + Ls(' sent us', '') : Ls('＋ Enter a bid from a sub not listed', '＋ Anotar una oferta de un sub que no está en la lista')}</div>
      <div style={{ fontSize: 12, color: styles.text2, marginBottom: 8 }}>{mode === 'edit' ? '' + Ls('Every change is kept in the bid\'s history.', 'Cada cambio se guarda en el historial de la oferta.') + '' : Ls('A bid that came by e-mail, phone or PDF. It is kept with the portal bids — ranked, accepted, put in the estimate and awarded the same way — tagged "entered by GrayCo". The sub is not e-mailed or texted.', 'Una oferta que llegó por e-mail, teléfono o PDF. Se guarda con las ofertas del portal — se ordena, se acepta, entra al estimado y se adjudica igual — marcada "anotada por GrayCo". Al sub no se le manda e-mail ni texto.')}</div>
      {mode === 'other' && <div style={{ marginBottom: 8 }}>
        <label style={lab}>{Ls("Company * — pick from the CRM's subs / the bid site, or type a new one", 'Compañía * — elija de los subs del CRM / el sitio de licitaciones, o escriba una nueva')}
          <input style={cell} data-mb-f="company" value={q} placeholder={Ls('Start typing a company name', 'Empiece a escribir el nombre de una compañía')} onChange={e => { setQ(e.target.value); setPick(null); set('company', e.target.value); }} />
        </label>
        {pick && <div data-mb-picked={pick.kind} style={{ fontSize: 12, color: styles.green, fontWeight: 600, marginTop: 4 }}>✓ {pick.kind === 'portal' ? Ls('On the bid site — the bid goes on their account', 'En el sitio de licitaciones — la oferta va en su cuenta') : Ls('From the CRM\'s Subs', 'De los Subs del CRM')} <button type="button" onClick={() => setPick(null)} style={{ border: 'none', background: 'transparent', color: styles.accentDk, cursor: 'pointer', fontWeight: 700 }}>{Ls('change', 'cambiar')}</button></div>}
        {!pick && q.trim().length > 1 && <div style={{ fontSize: 11, color: styles.text2, marginTop: 4 }}>{dir === null ? Ls('Loading the CRM\'s subs…', 'Cargando los subs del CRM…') : hits.length ? Ls('Tap one, or keep typing for a new company:', 'Toque una o siga escribiendo para una compañía nueva:') : Ls('Not in the list — saved as a new company (add its trade).', 'No está en la lista — se guarda como compañía nueva (agregue su oficio).')}</div>}
        {hits.length > 0 && <div data-mb-hits="1" style={{ display: 'grid', gap: 4, marginTop: 4 }}>
          {hits.map(h => <button type="button" key={h.key} data-mb-hit={h.key} onClick={() => choose(h)} style={{ textAlign: 'left', border: `1px solid ${styles.border}`, borderRadius: 8, background: '#fff', padding: '7px 10px', cursor: 'pointer', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span><b>{h.company}</b>{h.name ? <span style={{ color: styles.text2 }}> · {h.name}</span> : null}{h.trade ? <span style={{ color: styles.text2 }}> · {h.trade}</span> : null}</span>
            <span style={{ fontSize: 11, color: styles.text2 }}>{h.tag}</span></button>)}
        </div>}
      </div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
        {mode === 'edit' && !linked && <label style={lab}>{Ls('Company *', 'Compañía *')}<input style={cell} data-mb-f="company" value={f.company} onChange={e => set('company', e.target.value)} /></label>}
        <label style={lab}>{Ls('Trade / scope', 'Oficio / alcance')}{mode === 'other' && !pick ? ' *' : ''}<input style={cell} data-mb-f="trade" list={tid} value={f.trade} placeholder={Ls('e.g. Plumbing', 'p. ej. Plomería')} onChange={e => set('trade', e.target.value)} /><datalist id={tid}>{trades.map(x => <option key={x} value={x} />)}</datalist></label>
        <label style={lab}>{Ls('Amount ($) *', 'Monto ($) *')}<input style={cell} data-mb-f="amount" inputMode="decimal" value={f.amount} placeholder="0.00" onChange={e => set('amount', e.target.value)} /></label>
        <label style={lab}>{Ls('Received', 'Recibida')}<input style={cell} data-mb-f="receivedAt" type="date" value={f.receivedAt} onChange={e => set('receivedAt', e.target.value)} /></label>
        <label style={lab}>{Ls('How it came', 'Cómo llegó')}<select style={cell} data-mb-f="via" value={f.via} onChange={e => set('via', e.target.value)}>{MB_VIA().map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        {mode !== 'card' && !linked && !(pick && pick.kind === 'portal') && <>
          <label style={lab}>{Ls('Contact name', 'Nombre del contacto')}<input style={cell} data-mb-f="contact" value={f.contact} onChange={e => set('contact', e.target.value)} /></label>
          <label style={lab}>{Ls('E-mail (optional)', 'E-mail (opcional)')}<input style={cell} data-mb-f="email" type="email" value={f.email} onChange={e => set('email', e.target.value)} /></label>
          <label style={lab}>{Ls('Phone (optional)', 'Teléfono (opcional)')}<input style={cell} data-mb-f="phone" value={f.phone} onChange={e => set('phone', e.target.value)} /></label>
        </>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginTop: 8 }}>
        <label style={lab}>{Ls('What\'s included', 'Qué incluye')}<textarea style={{ ...cell, minHeight: 48 }} data-mb-f="inclusions" value={f.inclusions} onChange={e => set('inclusions', e.target.value)} /></label>
        <label style={lab}>{Ls('What\'s excluded', 'Qué excluye')}<textarea style={{ ...cell, minHeight: 48 }} data-mb-f="exclusions" value={f.exclusions} onChange={e => set('exclusions', e.target.value)} /></label>
        <label style={lab}>{Ls('Notes', 'Notas')}<textarea style={{ ...cell, minHeight: 48 }} data-mb-f="notes" value={f.notes} onChange={e => set('notes', e.target.value)} /></label>
      </div>
      <AttachmentList t={{ attachDoc: Ls('Attach the bid PDF', 'Adjuntar el PDF de la oferta') }} label={Ls('The bid PDF (optional)', 'El PDF de la oferta (opcional)')} docs={docs} setDocs={setDocs} accept={ACCEPT_ALL} showToast={showToast} />
      {mode === 'other' && !pick && /@/.test(f.email) && <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, margin: '4px 0 8px', cursor: 'pointer' }}>
        <input type="checkbox" data-mb-invite="1" checked={invite} onChange={e => setInvite(e.target.checked)} />
        <span>{Ls('📨 Also e-mail them a bid-site sign-up invite (off unless you tick it)', '📨 También enviarles por e-mail una invitación al sitio de licitaciones (solo si lo marca)')}</span></label>}
      <div style={{ fontSize: 11, color: styles.text2, marginBottom: 6 }}>{Ls('Entered by', 'Anotada por')} {mode === 'edit' && r0.enteredBy ? (r0.enteredBy.name || r0.enteredBy.email) : (me || Ls('you', 'usted'))}{mode === 'edit' ? Ls(' · changed by ', ' · cambiado por ') + (me || Ls('you', 'usted')) : ''}</div>
      {err && <div data-mb-err="1" style={{ color: styles.red, fontSize: 12, marginBottom: 6 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Btn size="sm" variant="success" icon={Check} disabled={busy} data-mb-save="1" onClick={save}>{busy ? Ls('Saving…', 'Guardando…') : mode === 'edit' ? Ls('Save changes', 'Guardar cambios') : Ls('Save bid', 'Guardar oferta')}</Btn>
        <Btn size="sm" variant="ghost" onClick={onCancel}>{Ls('Cancel', 'Cancelar')}</Btn>
      </div>
    </div>
  );
}
/* a manual bid's tools: who entered it, ✎ Edit, 🗄 Withdraw (inline reason), History */
function MbTools({ rec, job, users, me, canEnter, onPut, onGone, showToast, noTag }) {
  const [mode, setMode] = useState('');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!rec || rec.source !== 'manual') return null;
  const hist = (rec.history || []).slice().reverse();
  async function withdraw() {
    setBusy(true); setErr('');
    try { const r = await api('bid-manual-withdraw', { kind: 'bids', id: rec.id, reason: why.trim() }); onGone(r.record || rec); showToast(Ls('Bid withdrawn — kept under Withdrawn bids', 'Oferta retirada — guardada en Ofertas retiradas')); setMode(''); }
    catch (e) { setErr(e.message || Ls('Not saved.', 'No se guardó.')); }
    setBusy(false);
  }
  const by = rec.enteredBy && (rec.enteredBy.name || rec.enteredBy.email);
  const fmt = v => v == null ? '—' : Array.isArray(v) ? (v.join(', ') || '—') : typeof v === 'number' ? bmUsd(v) : String(v).slice(0, 80);
  return (
    <div data-mb-tools={rec.id} style={{ marginTop: 6, fontSize: 12 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {!noTag && <span data-mb-tag={rec.id} style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', borderRadius: 999, padding: '1px 8px', fontWeight: 700 }}>{Ls('✍ Entered by GrayCo', '✍ Anotada por GrayCo')}</span>}
        {!noTag && <span style={{ color: styles.text2 }}>{by ? by + ' · ' : ''}received {rec.receivedAt || ''}{rec.receivedVia ? ' by ' + rec.receivedVia : ''}{rec.editedAt ? ' · edited' : ''}</span>}
        {canEnter && mode === '' && <>
          <button type="button" data-mb-edit={rec.id} onClick={() => { setErr(''); setMode('edit'); }} style={{ border: 'none', background: 'transparent', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{Ls('✎ Edit', '✎ Editar')}</button>
          <button type="button" data-mb-withdraw={rec.id} onClick={() => { setErr(''); setMode('withdraw'); }} style={{ border: 'none', background: 'transparent', color: styles.red, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{Ls('🗄 Withdraw', '🗄 Retirar')}</button>
        </>}
      </div>
      {mode === 'edit' && <MbForm job={job} mode="edit" rec={rec} users={users} me={me} showToast={showToast} onCancel={() => setMode('')}
        onSaved={r => { if (r.record) onPut(r.record); setMode(''); showToast(r.unchanged ? Ls('Nothing changed', 'Nada cambió') : Ls('Bid changed — kept in its history', 'Oferta cambiada — guardada en su historial')); }} />}
      {mode === 'withdraw' && <div data-mb-wd={rec.id} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
        <input style={{ ...inputStyle, padding: '6px 8px', fontSize: 13, marginBottom: 0, flex: '1 1 200px' }} data-mb-why="1" placeholder="Why (optional — kept with the bid)" value={why} onChange={e => setWhy(e.target.value)} />
        <Btn size="sm" variant="danger" disabled={busy} data-mb-wdgo="1" onClick={withdraw}>{Ls('Withdraw (kept, not deleted)', 'Retirar (se guarda, no se borra)')}</Btn>
        <Btn size="sm" variant="ghost" onClick={() => setMode('')}>{Ls('Cancel', 'Cancelar')}</Btn>
      </div>}
      {err && <div data-mb-err="1" style={{ color: styles.red, marginTop: 4 }}>{err}</div>}
      {hist.length > 0 && <details data-mb-hist={rec.id} style={{ marginTop: 4 }}>
        <summary style={{ cursor: 'pointer', color: styles.text2, fontWeight: 600 }}>{Ls('History', 'Historial')} ({hist.length} {hist.length === 1 ? Ls('change', 'cambio') : Ls('changes', 'cambios')})</summary>
        <div style={{ display: 'grid', gap: 3, marginTop: 4 }}>
          {hist.map((h, i) => <div key={i} data-mb-histrow={i} style={{ color: styles.text2 }}>
            <b style={{ color: styles.text }}>{new Date(h.at).toLocaleString(dloc())}</b> · {h.name || h.by}: {Object.keys(h.changes || {}).map(k => k === 'withdrawn' ? (h.changes[k].to ? 'withdrawn' : 'restored') : k + ' ' + fmt(h.changes[k].from) + ' → ' + fmt(h.changes[k].to)).join('; ')}{h.why ? ' (' + h.why + ')' : ''}
          </div>)}
        </div>
      </details>}
    </div>
  );
}
/* the job's withdrawn manual bids — kept for good; ↩ Restore puts one back everywhere */
function MbWithdrawn({ job, canEnter, onPut, showToast }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  function load() { if (list !== null) return; setList([]); api('bid-manual-gone', { jobId: job.id }).then(r => setList(r.bids || [])).catch(e => setErr(e.message || Ls('Could not load.', 'No se pudo cargar.'))); }
  async function restore(b) {
    try { const r = await api('bid-manual-withdraw', { kind: 'bids', id: b.id, undo: true }); setList(l => (l || []).filter(x => x.id !== b.id)); if (r.record) onPut(r.record); showToast(Ls('Bid restored', 'Oferta restaurada')); }
    catch (e) { setErr(e.message || Ls('Not restored.', 'No se restauró.')); }
  }
  if (!canEnter) return null;
  return (
    <details data-mb-gone="1" onToggle={e => { if (e.currentTarget.open) load(); }} style={{ fontSize: 12, marginBottom: 8 }}>
      <summary style={{ cursor: 'pointer', color: styles.text2, fontWeight: 600, padding: '4px 0' }}>{Ls('Withdrawn bids (kept)', 'Ofertas retiradas (guardadas)')}</summary>
      {!list || !list.length ? <div style={{ color: styles.text2, padding: 4 }}>{list && !err ? 'None.' : ''}</div>
        : list.map(b => <div key={b.id} data-mb-gonerow={b.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '4px 0', borderBottom: `1px dashed ${styles.border}` }}>
          <b>{b.userCompany}</b><span>{bmUsd(b.amount)}</span><span style={{ color: styles.text2 }}>{b.trade || ''} · withdrawn {mbDay(b.withdrawnAt)}{b.withdrawnWhy ? ' — ' + b.withdrawnWhy : ''}</span>
          <button type="button" data-mb-restore={b.id} onClick={() => restore(b)} style={{ border: 'none', background: 'transparent', color: styles.accentDk, fontWeight: 700, cursor: 'pointer', padding: 0 }}>{Ls('↩ Restore', '↩ Restaurar')}</button>
        </div>)}
      {err && <div style={{ color: styles.red }}>{err}</div>}
    </details>
  );
}

/* patch BIDSITEOK: a bid that came by e-mail to bids@ — sent by the sub, or forwarded by GrayCo staff */
function rankAmt(b) { const n = Number(b && b.amount); return b && !b.amountUnread && n > 0 ? n : Number.MAX_SAFE_INTEGER; }   /* no amount read → last, never 1ST */
/* ── patch MAILQUOTE (owner 12/3: "also be able to read basic emails quote when they just type things in like this") — an e-mailed bid as read
   by the server (netlify/functions/_lib/mailquote.js): the priced lines with their scope, the total (stated / added up / from the file), the
   basis ("per building" — never multiplied), counts, exclusions, alternates, the original e-mail behind a toggle; GrayCo staff correct the
   amount / basis / trade inline (logged who / when). Staff only — e-mailed bids never load for a sub. */
function mqUsd(n) { return n == null || !isFinite(Number(n)) ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
function mqChip(b) {
  const amt = b.amountUnread ? (b.docs && b.docs.length ? Ls('❓ Amount not found — check the attachment', '❓ Monto no encontrado — revise el adjunto') : Ls('❓ amount not stated', '❓ monto no indicado')) : '$' + (Number(b.amount) || 0).toLocaleString() + (b.basis ? ' ' + b.basis : '');
  return '✓ Bid ' + amt + ((b.tradeText || b.trade) ? ' · ' + (b.tradeText || b.trade) : '') + (b.check && !b.amountUnread ? Ls(' · ❓ check amount', ' · ❓ revisar monto') : '');
}
/* patch MAILQUOTE2 (owner 12/10: "this is for belltower not this job"): ↔ Move to another job — on every e-mailed bid card, for staff who manage
   bids (admin / estimator / office / the job's PM — the server checks the role, bid-perm here hides it from the rest). The move is kept on the
   e-mail's record (who / when / from → to); "Needs a job" sends it back to the CRM's Leads → 📨 Sub bids to be picked. Nothing is deleted. */
function MqMove({ b, job, jobs, onMoved, showToast }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const list = (jobs || []).filter(j => j && j.id && j.id !== (job && job.id) && !j.deleted && !j.deletedAt && !/^(deleted|archived)$/i.test(j.status || '')).sort((a, c) => String(a.title || '').localeCompare(String(c.title || '')));
  async function go() {
    setBusy(true);
    try { const r = await api('email-bid-move', { id: b.id, jobId: to === '__none' ? '' : to }); setOpen(false); showToast(r && r.to ? Ls('Moved to ', 'Movida a ') + (r.toTitle || r.to) : Ls('Moved to Needs a job (CRM → Leads → 📨 Sub bids)', 'Movida a "Necesita un trabajo"')); if (onMoved) onMoved(b); }
    catch (e) { showToast(e.message || Ls('Not moved', 'No se movió')); }
    setBusy(false);
  }
  if (!open) return <button type="button" data-mq-move={b.id} onClick={() => setOpen(true)} style={{ marginTop: 6, marginLeft: 6, fontSize: 12, padding: '6px 10px', border: `1px solid ${styles.border}`, borderRadius: 6, background: '#fff', cursor: 'pointer' }}>{Ls('↔ Move to another job', '↔ Mover a otro trabajo')}</button>;
  return (
    <div data-mq-moveform={b.id} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
      <select data-mq-moveto aria-label={Ls('Move to', 'Mover a')} value={to} onChange={e => setTo(e.target.value)} style={{ maxWidth: '100%', padding: 6, border: `1px solid ${styles.border}`, borderRadius: 6, fontSize: 16 }}>
        <option value="">{Ls('Pick the job it is for…', 'Elija el trabajo…')}</option>
        <option value="__none">{Ls('⚠ Not sure — Needs a job', '⚠ No sé — Necesita un trabajo')}</option>
        {list.map(j => <option key={j.id} value={j.id}>{(j.title || j.id) + (j.poNumber || j.po ? ' (PO ' + (j.poNumber || j.po) + ')' : '')}</option>)}
      </select>
      <button type="button" data-mq-movego disabled={busy || !to} onClick={go} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: styles.accent, fontWeight: 700, cursor: 'pointer' }}>{Ls('Move', 'Mover')}</button>
      <button type="button" onClick={() => setOpen(false)} style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${styles.border}`, background: '#fff', cursor: 'pointer' }}>{Ls('Cancel', 'Cancelar')}</button>
      <span style={{ color: styles.text2, fontSize: 12 }}>{Ls('The move is kept on the bid (who / when / from → to).', 'El cambio queda registrado en la oferta.')}</span>
    </div>
  );
}
function MqQuote({ b, onPut, showToast, job, jobs, canMove, onMoved }) {
  const q = b.quote || {};
  const [ed, setEd] = useState(null);
  const [busy, setBusy] = useState(false);
  const items = (q.items || []).filter(i => !i.otherJob);
  const other = (q.items || []).filter(i => i.otherJob);
  const src = { stated: q.totalLabel ? 'stated: “' + q.totalLabel + '”' : Ls('stated total', 'total indicado'), summed: Ls('summed — the lines added up', 'sumado — las líneas sumadas'), single: Ls('the one price in the e-mail', 'el único precio en el e-mail'), file: Ls('read from the attached file', 'leído del archivo adjunto'), edited: Ls('set by GrayCo', 'puesto por GrayCo') }[q.totalSource] || '';
  const fl = q.file && q.file.lines && q.file.lines.length ? q.file.lines : null;
  async function save() {
    setBusy(true);
    try { const r = await api('email-bid-quote', { id: b.id, amount: ed.amount, basis: ed.basis, trade: ed.trade }); if (r && r.record) onPut(r.record); setEd(null); showToast('Saved'); }
    catch (e) { showToast(e.message || Ls('Not saved', 'No se guardó')); }
    setBusy(false);
  }
  const cell = { padding: '3px 6px', borderBottom: `1px dashed ${styles.border}`, verticalAlign: 'top' };
  return (
    <div data-mq={b.id} style={{ marginTop: 8, fontSize: 13 }}>
      {(b.staffNotes || []).map((n, k) => <div key={k} data-mq-note={b.id} style={{ background: '#FEF9C3', border: '1px solid #FDE68A', borderRadius: 6, padding: '4px 8px', marginBottom: 4 }}><strong>📝 Note from {(n.by && (n.by.name || n.by.email)) || 'GrayCo'}:</strong> <span style={{ whiteSpace: 'pre-wrap' }}>{n.text}</span></div>)}
      {(q.check || q.mismatch) && <div data-mq-check={b.id} style={{ color: '#B45309', fontWeight: 700, marginBottom: 4 }}>{q.check ? (q.notFound ? '❓ ' + q.notFound : Ls('❓ check amount', '❓ revisar monto') + (q.checkWhy ? ' — ' + q.checkWhy : '')) : ''}{q.mismatch ? (q.check ? ' · ' : '') + '⚠ ' + q.mismatchText + Ls(' (the stated total is kept)', ' (se guarda el total indicado)') : ''}</div>}
      {q.basis && <div data-mq-basis={b.id} style={{ color: styles.text2 }}><strong>{Ls('Basis:', 'Base:')}</strong> {mqUsd(b.amount)} {q.basis} — not the whole-job number{(q.quantities || []).length ? ' · ' + q.quantities.map(x => x.text).join(' · ') : ''}</div>}
      {!q.basis && (q.quantities || []).length > 0 && <div style={{ color: styles.text2 }}><strong>{Ls('Counts in the e-mail:', 'Cuenta en el e-mail:')}</strong> {q.quantities.map(x => x.text).join(' · ')}</div>}
      {items.length > 0 && <table data-mq-items={b.id} style={{ width: '100%', borderCollapse: 'collapse', marginTop: 4 }}><tbody>
        {items.map(i => <tr key={i.id} data-mq-item={i.id}><td style={cell}><strong>{i.label}</strong>{i.trade ? <span style={{ color: styles.text2 }}> · {i.trade}</span> : null}{i.spec ? <span style={{ color: styles.text2 }}> · {i.spec}</span> : null}{(i.scope || []).length ? <div style={{ color: styles.text2 }}>{i.scope.join(' · ')}</div> : null}</td><td style={{ ...cell, textAlign: 'right', whiteSpace: 'nowrap' }}>{mqUsd(i.amount)}</td></tr>)}
        <tr><td style={{ ...cell, fontWeight: 700 }}>Total{q.basis ? ' ' + q.basis : ''}{src ? <span style={{ color: styles.text2, fontWeight: 400 }}> ({src})</span> : null}</td><td style={{ ...cell, textAlign: 'right', fontWeight: 700 }}>{b.amountUnread ? '❓' : mqUsd(b.amount)}</td></tr>
      </tbody></table>}
      {items.length === 0 && src && !b.amountUnread && <div style={{ color: styles.text2 }}>Amount: {src}</div>}
      {other.length > 0 && <div data-mq-other={b.id} style={{ color: styles.text2, marginTop: 4 }}>Also in this e-mail, for other jobs (not counted here): {other.map(i => i.label + ' ' + mqUsd(i.amount)).join(' · ')}</div>}
      {fl && <details data-mq-file={b.id} style={{ marginTop: 4 }}><summary>📄 {q.file.file || Ls('The file', 'El archivo')} — {fl.length} {fl.length === 1 ? Ls('line', 'línea') : Ls('lines', 'líneas')}{q.file.total != null ? ' · total ' + mqUsd(q.file.total) : ''}</summary>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody>{fl.map((l, k) => <tr key={k}><td style={cell}>{l.desc}</td><td style={cell}>{[l.qty, l.unit].filter(Boolean).join(' ')}</td><td style={{ ...cell, textAlign: 'right' }}>{l.unitPrice != null ? mqUsd(l.unitPrice) : ''}</td><td style={{ ...cell, textAlign: 'right' }}>{l.amount != null ? mqUsd(l.amount) : ''}</td></tr>)}</tbody></table></details>}
      {q.fileReadState === 'queued' && b.amountUnread && <div style={{ color: styles.text2 }}>{Ls('📄 The attached file is being read…', '📄 Se está leyendo el archivo adjunto…')}</div>}
      {(q.alternates || []).length > 0 && <div style={{ color: styles.text2, marginTop: 4 }}><strong>{Ls('Alternates / options:', 'Alternativas / opciones:')}</strong> {q.alternates.map(a => (a.kind === 'deduct' ? '− ' : a.kind === 'add' ? '+ ' : '') + a.label + ' ' + mqUsd(a.amount) + (a.basis ? ' ' + a.basis : '')).join(' · ')}</div>}
      {(q.notes || []).length > 0 && <div style={{ color: styles.text2, marginTop: 4 }}><strong>{Ls('Notes:', 'Notas:')}</strong> {q.notes.join(' · ')}</div>}
      {q.bidder && q.bidder.phone && <div style={{ color: styles.text2, marginTop: 4 }}>{[q.bidder.name, q.bidder.company, q.bidder.phone].filter(Boolean).join(' · ')}</div>}
      {b.scope && <div style={{ marginTop: 6 }}><strong>{Ls('Scope:', 'Alcance:')}</strong> <span style={{ whiteSpace: 'pre-wrap' }}>{b.scope}</span></div>}
      {b.emailText && <details data-mq-orig={b.id} style={{ marginTop: 4 }}><summary>{Ls('✉ Original e-mail', '✉ E-mail original')}</summary><div style={{ whiteSpace: 'pre-wrap', color: styles.text2, fontSize: 12 }}>{b.emailText}</div></details>}
      {(q.log || []).length > 0 && <div data-mq-log={b.id} style={{ color: styles.text2, fontSize: 12, marginTop: 4 }}>✎ {q.log.map(l => (l.byName || l.by) + ' ' + new Date(l.at).toLocaleString(dloc()) + ': ' + Object.keys(l.changes || {}).map(k => k + ' ' + (l.changes[k][0] == null || l.changes[k][0] === '' ? '—' : l.changes[k][0]) + ' → ' + (l.changes[k][1] == null || l.changes[k][1] === '' ? '—' : l.changes[k][1])).join(', ')).join(' · ')}</div>}
      {!ed && canMove && job && <MqMove b={b} job={job} jobs={jobs} onMoved={onMoved} showToast={showToast} />}
      {!ed && <button type="button" data-mq-edit={b.id} onClick={() => setEd({ amount: b.amountUnread ? '' : String(b.amount), basis: b.basis || '', trade: b.trade || '' })} style={{ marginTop: 6, fontSize: 12, padding: '6px 10px', border: `1px solid ${styles.border}`, borderRadius: 6, background: '#fff', cursor: 'pointer' }}>{Ls('✎ Fix amount / basis / trade', '✎ Corregir monto / base / oficio')}</button>}
      {ed && <div data-mq-form={b.id} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
        <input data-mq-amt aria-label="Amount" inputMode="decimal" value={ed.amount} onChange={e => setEd({ ...ed, amount: e.target.value })} placeholder="Amount" style={{ width: 120, padding: 6, border: `1px solid ${styles.border}`, borderRadius: 6, fontSize: 16 }} />
        <input data-mq-basis-in aria-label="Basis" value={ed.basis} onChange={e => setEd({ ...ed, basis: e.target.value })} placeholder="e.g. per building" style={{ width: 140, padding: 6, border: `1px solid ${styles.border}`, borderRadius: 6, fontSize: 16 }} />
        <input data-mq-trade aria-label={Ls('Trade', 'Oficio')} value={ed.trade} onChange={e => setEd({ ...ed, trade: e.target.value })} placeholder={Ls('Trade', 'Oficio')} style={{ width: 130, padding: 6, border: `1px solid ${styles.border}`, borderRadius: 6, fontSize: 16 }} />
        <button type="button" data-mq-save disabled={busy} onClick={save} style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: styles.accent, fontWeight: 700, cursor: 'pointer' }}>{Ls('Save', 'Guardar')}</button>
        <button type="button" onClick={() => setEd(null)} style={{ padding: '6px 10px', borderRadius: 6, border: `1px solid ${styles.border}`, background: '#fff', cursor: 'pointer' }}>{Ls('Cancel', 'Cancelar')}</button>
      </div>}
    </div>
  );
}
/* patch BIDSHOW: is this bid / quote on this bid job — or on its twin (the same bid posted twice: same lead / exact PO; job.sameBid, staff only) */
function onBidJob(b, job) { if (!b || !job) return false; if (b.jobId === job.id) return true; return (job.sameBid || []).some(x => x && x.id === b.jobId); }
function bidSrcText(b) {
  if (!b) return '';
  if (b.source === 'email' || b.viaEmail || /^em_/.test(String(b.id || ''))) return Ls('E-mail', 'E-mail');
  if (b.manual || b.source === 'manual') { const e = b.enteredBy || {}; return Ls('Entered by ', 'Anotada por ') + (e.name || e.email || 'GrayCo'); }
  return Ls('Portal', 'Portal');
}
function BidSrc({ b, job }) {
  const tw = job && b && b.jobId !== job.id ? (job.sameBid || []).find(x => x && x.id === b.jobId) : null;
  return (
    <span data-bid-src={b.id} style={{ fontSize: 11, fontWeight: 700, color: '#4B5563', background: '#F3F4F6', border: '1px solid #E5E7EB', borderRadius: 999, padding: '2px 8px', marginRight: 6, display: 'inline-block' }}>
      {bidSrcText(b)}{tw ? <span data-bid-twin={b.id}>{Ls(' · on the other posting: ', ' · en la otra publicación: ') + (tw.title || tw.id) + (/^(archived|deleted)$/i.test(tw.status || '') ? Ls(' (deleted)', ' (eliminada)') : '')}</span> : null}
    </span>
  );
}
function emailBidTag(b) { const f = b && b.fwdBy; return f ? Ls('✉ forwarded by ', '✉ reenviado por ') + (f.name || f.email) : '✉ e-mailed'; }
/* patch INVONCE: the staff card's bid-intent badge — "Bidding" (green, + expected date) · "Not bidding" (gray, + reason) · "No answer" */
const BI_WHY = { busy: 'busy', far: 'too far', trade: 'not my trade', big: 'too big', other: 'other' };
function BiBadge({ x }) {
  const i = x && x.intent;
  const st = i === 'yes' ? { color: '#065F46', background: '#DCFCE7' } : i === 'no' ? { color: '#334155', background: '#E2E8F0' } : { color: '#92400E', background: '#FEF3C7' };
  const txt = i === 'yes' ? Ls('Bidding', 'Oferta') + (x.expectedBy ? ' · ' + Ls('by ', 'para ') + x.expectedBy : '') : i === 'no' ? Ls('Not bidding', 'No oferta') + (x.reason ? ' · ' + (BI_WHY[x.reason] || '') : '') : i === 'maybe' ? Ls('Not sure yet', 'No sabe aún') : Ls('No answer', 'Sin respuesta');
  return <span data-bi-badge={i || 'none'} style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, ...st }}>{txt}</span>;
}
function ActivityPanel({ t, job, activity, bids, users, me, canEnter, onPut, onGone, showToast }) {   /* patch MANUALBID: + enter / edit / withdraw bids here */
  const [mbOpen, setMbOpen] = useState('');   /* 'card:<userId>' | 'other' */
  /* patch INVONCE: each sub's "Are you bidding?" answer (staff only — the server gives it to GrayCo staff alone); read once when the panel opens */
  const [bint, setBint] = useState({});
  useEffect(() => { let off = false; api('load', { keys: ['intents'] }).then(r => { if (off) return; const m = {}; ((r && r.data && r.data.intents) || []).forEach(x => { if (x && x.jobId === job.id) m[x.userId] = x; }); setBint(m); }).catch(() => {}); return () => { off = true; }; }, [job.id]);
  const jobActivity = activity.filter(a => a.jobId === job.id)
    .sort((a, b) => new Date(b.at) - new Date(a.at));

  // Group by sub (userId) for a per-sub summary
  const bySub = {};
  jobActivity.forEach(a => {
    if (!bySub[a.userId]) {
      bySub[a.userId] = {
        userId: a.userId,
        userName: a.userName,
        userCompany: a.userCompany,
        views: 0, downloads: 0,
        downloadedPlans: new Set(),
        firstAt: a.at, lastAt: a.at,
      };
    }
    const b = bySub[a.userId];
    if (a.kind === 'view') b.views++;
    if (a.kind === 'download') { b.downloads++; if (a.planName) b.downloadedPlans.add(a.planName); }
    if (a.kind === 'paperwait') b.paperwait = a.done ? null : a;   /* patch DENYNOTE: a bid kept back until the sub's papers are valid */
    if (new Date(a.at) > new Date(b.lastAt)) b.lastAt = a.at;
    if (new Date(a.at) < new Date(b.firstAt)) b.firstAt = a.at;
  });

  /* patch MANUALBID: every bid on the job — a sub can have more than one (one per trade); a bid with no activity (entered by GrayCo for a
     sub not on the list, or a portal sub who never opened the page) gets its own card */
  const bidsByCard = {};
  const jobBidsAll = (bids || []).filter(b => onBidJob(b, job) && !b.withdrawn);   /* patch BIDSHOW: + the twin job's bids */
  jobBidsAll.forEach(b => { const k = b.userId && bySub[b.userId] ? b.userId : b.userId ? b.userId : 'm:' + b.id; (bidsByCard[k] = bidsByCard[k] || []).push(b); });
  Object.keys(bidsByCard).forEach(k => { if (bySub[k]) return; const b0 = bidsByCard[k][0];
    bySub[k] = { userId: k, userName: b0.contactName || b0.userName || '', userCompany: b0.userCompany, views: 0, downloads: 0, downloadedPlans: new Set(), firstAt: b0.submittedAt || b0.enteredAt, lastAt: b0.submittedAt || b0.enteredAt || new Date().toISOString(), noActivity: true, onPortal: !!b0.userId }; });

  // Sort subs by most recent activity — patch INVONCE: "Not bidding" subs drop to the bottom
  const subSummaries = Object.values(bySub).sort((a, b) => ((bint[a.userId] || {}).intent === 'no') - ((bint[b.userId] || {}).intent === 'no') || new Date(b.lastAt) - new Date(a.lastAt));
  const biCount = { yes: 0, no: 0, none: 0 }; subSummaries.forEach(x => { const i = (bint[x.userId] || {}).intent; if (i === 'yes') biCount.yes++; else if (i === 'no') biCount.no++; else biCount.none++; });

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    const es = t === T.es;   /* patch BIDES */
    if (s < 60) return es ? 'ahora mismo' : 'just now';
    if (s < 3600) return es ? `hace ${Math.floor(s / 60)} min` : `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return es ? `hace ${Math.floor(s / 3600)} h` : `${Math.floor(s / 3600)}h ago`;
    if (s < 604800) return es ? `hace ${Math.floor(s / 86400)} d` : `${Math.floor(s / 86400)}d ago`;
    return new Date(iso).toLocaleDateString(dloc());
  }

  return (
    <Card style={{ marginTop: 12 }}>
      <h3 style={{ ...sectionTitleStyle, marginTop: 0 }}>
        <Eye size={18} /> {t.activity}
        {subSummaries.length > 0 && (
          <span style={{
            marginLeft: 'auto', fontSize: 11, fontWeight: 600, color: styles.text2,
            background: styles.surface, padding: '3px 10px', borderRadius: styles.radiusFull,
          }}>{subSummaries.length} {subSummaries.length === 1 ? 'sub' : 'subs'} engaged</span>
        )}
      </h3>

      {/* patch MANUALBID: ＋ a bid from a sub not on this list (a CRM sub, a portal account, or a new name + trade) */}
      {canEnter && mbOpen !== 'other' && (
        <div style={{ marginBottom: 10 }}>
          <Btn size="sm" variant="ghost" icon={Plus} data-mb-other="1" onClick={() => setMbOpen('other')}>{Ls('Enter a bid from a sub not listed', 'Anotar una oferta de un sub que no está en la lista')}</Btn>
        </div>
      )}
      {canEnter && mbOpen === 'other' && <MbForm job={job} mode="other" users={users} me={me} showToast={showToast} onCancel={() => setMbOpen('')}
        onSaved={r => { if (r.record) onPut(r.record); setMbOpen(''); showToast(Ls('Bid saved — entered by GrayCo', 'Oferta guardada — anotada por GrayCo')); }} />}

      {subSummaries.length === 0 ? (
        <div style={{ fontSize: 12, color: styles.text2, fontStyle: 'italic' }}>
          {t.noActivity}
        </div>
      ) : (
        <>
          <div data-bi-summary="1" style={{ fontSize: 13, fontWeight: 600, color: styles.text, marginBottom: 8 }}>{Ls('Bidding', 'Ofertan')} {biCount.yes} · {Ls('Not bidding', 'No ofertan')} {biCount.no} · {Ls('No answer', 'Sin respuesta')} {biCount.none}</div>
          {/* PER-SUB SUMMARY */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {subSummaries.map(s => {
              const cb = (bidsByCard[s.userId] || []).slice().sort((a, b) => (Number(a.amount) || 0) - (Number(b.amount) || 0));
              const bid = cb[0];
              const open = mbOpen === 'card:' + s.userId;
              return (
                <div key={s.userId} data-mb-card={s.userId} style={{
                  padding: 12, borderRadius: styles.radius, background: '#fff',
                  border: `1px solid ${bid ? '#86EFAC' : styles.border}`,
                  boxShadow: styles.shadowSm,
                }}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                    gap: 10, marginBottom: 6, flexWrap: 'wrap',
                  }}>
                    <div style={{ flex: 1, minWidth: 140 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, color: styles.text, letterSpacing: '-0.01em' }}>
                        {s.userCompany || s.userName}
                      </div>
                      <div style={{ fontSize: 11, color: styles.text2, marginTop: 2 }}>
                        {s.userName}{s.noActivity ? (s.onPortal ? Ls(' · has not opened this job on the bid site', ' · no ha abierto este trabajo en el sitio') : Ls(' · not on the bid site', ' · no está en el sitio de licitaciones')) : ''}
                      </div>
                    </div>
                    {bid ? (
                      <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {cb.map(b => <span key={b.id} data-mb-bid={b.id} style={{
                          fontSize: 11, fontWeight: 700, color: '#065F46',
                          background: '#DCFCE7', padding: '3px 10px',
                          borderRadius: styles.radiusFull,
                        }}>{mqChip(b)}{b.source === 'manual' ? ' ✍' : ''}{b.source === 'email' ? ' · ' + emailBidTag(b) : ''}</span>)}
                        {cb.map(b => <BnBadge key={'bn' + b.id} jobId={job.id} bidId={b.id} />)}   {/* patch BIDNOTE */}
                      </span>
                    ) : (
                      <span data-mb-nobid={s.userId} style={{
                        fontSize: 11, fontWeight: 600, color: styles.text2,
                        background: styles.surface, padding: '3px 10px',
                        borderRadius: styles.radiusFull,
                      }}>{Ls('No bid yet', 'Sin oferta todavía')}</span>
                    )}
                  </div>
                  {s.paperwait && !bid && <div data-pw-wait={s.userId} style={{ fontSize: 12, fontWeight: 600, color: '#92400E', background: '#FEF3C7', borderRadius: styles.radius, padding: '6px 10px', marginBottom: 6 }}>
                    ⏳ {Ls('Bid waiting on papers', 'Oferta esperando papeles')} ({s.paperwait.why || Ls('papers', 'papeles')}){/* patch DENYNOTE */}
                  </div>}
                  {!s.noActivity && <div style={{
                    display: 'flex', gap: 12, fontSize: 12, color: styles.text2,
                    flexWrap: 'wrap', alignItems: 'center',
                  }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Eye size={12} />
                      <strong style={{ color: styles.text }}>{s.views}</strong>
                      {s.views === 1 ? Ls(' view', ' vista') : Ls(' views', ' vistas')}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Download size={12} color={styles.accent} />
                      <strong style={{ color: styles.text }}>{s.downloads}</strong>
                      {s.downloads === 1 ? Ls(' download', ' descarga') : Ls(' downloads', ' descargas')}
                      {s.downloadedPlans.size > 0 && (
                        <span style={{ color: styles.text3 }}> ({s.downloadedPlans.size} {Ls('unique', 'distintos')})</span>
                      )}
                    </span>
                    <BiBadge x={bint[s.userId]} />
                    <span style={{ marginLeft: 'auto', color: styles.text3, fontSize: 11 }}>
                      {Ls('last:', 'última:')} {timeAgo(s.lastAt)}
                    </span>
                  </div>}
                  {cb.filter(b => b.source === 'manual').map(b => <MbTools key={b.id} rec={b} job={job} users={users} me={me} canEnter={canEnter} onPut={onPut} onGone={onGone} showToast={showToast} />)}
                  {canEnter && !open && !String(s.userId).startsWith('m:') && (
                    <button type="button" data-mb-enter={s.userId} onClick={() => setMbOpen('card:' + s.userId)} style={{ marginTop: 8, border: `1px dashed ${styles.accent}`, background: '#FFFDF5', color: styles.accentDk, fontWeight: 700, borderRadius: 8, padding: '6px 12px', cursor: 'pointer', fontSize: 12 }}>
                      ＋ {bid ? Ls('Enter another bid', 'Anotar otra oferta') : Ls('Enter bid', 'Anotar oferta')}
                    </button>
                  )}
                  {open && <MbForm job={job} mode="card" sub={{ userId: s.userId, company: s.userCompany, name: s.userName, trade: (((users || []).find(u => u && u.id === s.userId) || {}).trades || [])[0] || '' }} users={users} me={me} showToast={showToast} onCancel={() => setMbOpen('')}
                    onSaved={r => { if (r.record) onPut(r.record); setMbOpen(''); showToast(Ls('Bid saved — entered by GrayCo', 'Oferta guardada — anotada por GrayCo')); }} />}
                </div>
              );
            })}
          </div>

          {/* RAW EVENT LOG — collapsed by default via details/summary */}
          {jobActivity.length > 0 && <details style={{ fontSize: 12 }}>
            <summary style={{
              cursor: 'pointer', color: styles.text2, fontWeight: 600,
              padding: '6px 0', letterSpacing: '-0.005em',
            }}>
              {Ls('View raw event log', 'Ver el registro de eventos')} ({jobActivity.length} {Ls('events', 'eventos')})
            </summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 240, overflow: 'auto', marginTop: 8 }}>
              {jobActivity.slice(0, 100).map(a => (
                <div key={a.id} style={{
                  fontSize: 11, padding: '5px 9px', borderRadius: 4,
                  background: styles.cream, border: `1px solid ${styles.border}`,
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  {a.kind === 'view' ? <Eye size={11} color={styles.text2} /> : <Download size={11} color={styles.accent} />}
                  <div style={{ flex: 1, lineHeight: 1.3 }}>
                    <span style={{ fontWeight: 600 }}>{a.userCompany || a.userName}</span>
                    <span style={{ color: styles.text2 }}>
                      {' '}{a.kind === 'paperwait' ? (a.done ? Ls('sent a bid that was waiting on papers', 'envió una oferta que esperaba papeles') : Ls('bid waiting on papers (', 'oferta esperando papeles (') + (a.why || '') + ')') : a.kind === 'view' ? t.viewedAt : `${t.downloadedAt} ${a.planName || ''}`}
                    </span>
                  </div>
                  <span style={{ color: styles.text3, fontSize: 10 }}>{new Date(a.at).toLocaleString(dloc())}</span>
                </div>
              ))}
            </div>
          </details>}
        </>
      )}
      <MbWithdrawn job={job} canEnter={canEnter} onPut={onPut} showToast={showToast} />
    </Card>
  );
}

/* ============================================================
   PLAN ARCHIVE — permanent record of plans from WON jobs
   ============================================================ */
function PlanArchive({ t, jobs, onOpen }) {
  const wonJobs = jobs.filter(j => j.status === 'won');
  if (wonJobs.length === 0) {
    return <EmptyState icon={Building2}
      message="No won jobs yet. Mark a job as WON to archive its plans here." />;
  }
  return (
    <div>
      <SectionHeader icon={Building2} title={t.planArchive} count={wonJobs.length} />
      <div style={{
        background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 6,
        padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#92400E',
      }}>
        <strong>{t.archivedPlans}</strong> — these plans are kept permanently for reference.
      </div>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))' }}>
        {wonJobs.map(job => (
          <Card key={job.id} hover onClick={() => onOpen(job)}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              <Badge color={styles.green}>★ {t.wonJob}</Badge>
              <Badge color={styles.accent}>{t.permanent}</Badge>
            </div>
            <h3 style={{
              fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600,
              margin: '4px 0 6px', textTransform: 'uppercase',
            }}>{job.title}</h3>
            {job.address && <div style={{ fontSize: 12, color: styles.text2, marginBottom: 8 }}>
              <MapPin size={12} style={{ verticalAlign: 'middle' }} /> {job.address}
            </div>}
            <div style={{ fontSize: 12, color: styles.text2 }}>
              {job.plans?.length || 0} plan file{(job.plans?.length || 0) !== 1 ? 's' : ''}
              {job.wonAt && <> • Won {new Date(job.wonAt).toLocaleDateString(dloc())}</>}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   ESTIMATING TAB — list of all estimates, with builder per-job
   ============================================================ */
function EstimatingTab({ t, estimates, setEstimates, jobs, bids, users, onOpen, showToast }) {
  const [openEstId, setOpenEstId] = useState(null);
  const openEst = estimates.find(e => e.id === openEstId);

  if (openEst) {
    const job = jobs.find(j => j.id === openEst.jobId);
    return (
      <EstimateBuilder
        t={t} estimate={openEst} job={job} bids={bids} users={users}
        estimates={estimates} setEstimates={setEstimates}
        onBack={() => setOpenEstId(null)}
        onJumpToJob={() => job && onOpen(job)}
        showToast={showToast}
      />
    );
  }

  if (estimates.length === 0) {
    return <EmptyState icon={TrendingUp} message={t.noEstimates} />;
  }

  return (
    <div>
      <SectionHeader icon={TrendingUp} title={t.estimating} count={estimates.length} />
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))' }}>
        {estimates.map(est => {
          const job = jobs.find(j => j.id === est.jobId);
          const totals = computeEstimateTotals(est);
          return (
            <Card key={est.id} hover onClick={() => setOpenEstId(est.id)}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: 8 }}>
                <Badge color={est.status === 'final' ? styles.green : (est.status === 'sent' ? styles.blue : styles.text2)}>
                  {est.status === 'final' ? t.statusFinal : est.status === 'sent' ? t.statusSent : t.statusDraft}
                </Badge>
                <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600 }}>
                  {est.number}
                </div>
              </div>
              <h3 style={{
                fontFamily: styles.fontDisplay, fontSize: 18, fontWeight: 600,
                margin: '4px 0 6px', textTransform: 'uppercase',
              }}>
                {job ? job.title : Ls('Job removed', 'Trabajo eliminado')}
              </h3>
              {job?.address && (
                <div style={{ fontSize: 12, color: styles.text2, marginBottom: 10 }}>{job.address}</div>
              )}
              <div style={{
                background: styles.cream, padding: '10px 12px', borderRadius: 4,
                marginTop: 10, marginBottom: 6,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: styles.text2 }}>
                  <span>{est.lineItems.length} line item{est.lineItems.length !== 1 ? 's' : ''}</span>
                  <span>Direct: ${totals.direct.toLocaleString(undefined, {minimumFractionDigits:0, maximumFractionDigits:0})} • {totals.marginPct.toFixed(0)}% margin</span>
                </div>
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                  marginTop: 8, paddingTop: 8, borderTop: `1px solid ${styles.border}`,
                }}>
                  <span style={{ fontSize: 11, color: styles.text2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    {t.grandTotal}
                  </span>
                  <span style={{ fontFamily: styles.fontDisplay, fontSize: 22, fontWeight: 700, color: styles.accent }}>
                    ${totals.grand.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
                  </span>
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================
   ESTIMATE COMPUTATION — flat margin model
   Grand Total = Direct Cost / (1 - margin%)
   So a $100k direct cost at 20% margin = $125,000 (margin = $25k = 20% of $125k).
   Also compute markup% for reference: (grand - direct) / direct.
   Backward-compat: if the estimate still has old overheadPct/profitPct fields,
   fold them into a single computed margin so old data still displays right.
   ============================================================ */
function computeEstimateTotals(est) {
  const direct = (est.lineItems || []).reduce((s, li) => s + (Number(li.qty) || 0) * (Number(li.unitPrice) || 0), 0);
  let marginPct = Number(est.marginPct);
  if (isNaN(marginPct)) {
    // Legacy migration: derive an effective margin from old fields
    const oh = Number(est.overheadPct) || 0;
    const p = Number(est.profitPct) || 0;
    const c = Number(est.contingencyPct) || 0;
    const b = Number(est.bondPct) || 0;
    const t = Number(est.taxPct) || 0;
    const step1 = direct * (1 + oh / 100);
    const step2 = step1 * (1 + p / 100);
    const step3 = step2 * (1 + c / 100);
    const step4 = step3 * (1 + b / 100);
    const step5 = step4 * (1 + t / 100);
    marginPct = step5 > 0 ? ((step5 - direct) / step5) * 100 : 0;
  }
  const grand = marginPct >= 100 ? direct * 999 : direct / (1 - marginPct / 100);
  const marginDollars = grand - direct;
  const markup = direct > 0 ? (marginDollars / direct) * 100 : 0;
  return { direct, grand, marginPct, marginDollars, markup };
}

/* Standard margin quick-picks — GrayCo defaults */
const MARGIN_PRESETS = [10, 15, 18, 20, 25, 30, 33];

/* ============================================================
   ESTIMATE BUILDER — line items + markups + copy/export
   ============================================================ */
function EstimateBuilder({ t, estimate, job, bids, users, estimates, setEstimates, onBack, onJumpToJob, showToast }) {
  const totals = computeEstimateTotals(estimate);
  const acceptedBids = bids.filter(b => b.jobId === estimate.jobId && b.accepted);

  function patch(updates) {
    setEstimates(estimates.map(e => e.id === estimate.id ? { ...e, ...updates } : e));
  }

  function updateItem(itemId, updates) {
    patch({
      lineItems: estimate.lineItems.map(li => li.id === itemId ? { ...li, ...updates } : li),
    });
  }

  function deleteItem(itemId) {
    patch({ lineItems: estimate.lineItems.filter(li => li.id !== itemId) });
  }

  function addManualItem() {
    patch({
      lineItems: [...estimate.lineItems, {
        id: newId('li'),
        category: '', description: '',
        qty: 1, unit: 'LS', unitPrice: 0,
        notes: '', source: 'manual',
      }],
    });
  }

  function deleteEstimate() {
    setEstimates(estimates.filter(e => e.id !== estimate.id));
    onBack();
    showToast(Ls('Estimate deleted.', 'Estimado eliminado.'));
  }

  // Build copy/export strings
  function buildSummaryText() {
    const lines = [];
    lines.push(`GRAYCO CONSTRUCTION SERVICES, LLC`);
    lines.push(`ESTIMATE ${estimate.number}`);
    if (job) {
      lines.push('');
      lines.push(`Project: ${job.title}`);
      if (job.address) lines.push(`Address: ${job.address}`);
      const pm = users.find(u => u.id === job.pmId);
      const est = users.find(u => u.id === job.estimatorId);
      if (pm) lines.push(`Project Manager: ${pm.name}${pm.phone ? ' • ' + pm.phone : ''}`);
      if (est && est.id !== pm?.id) lines.push(`Estimator: ${est.name}${est.phone ? ' • ' + est.phone : ''}`);
    }
    lines.push('');
    lines.push('LINE ITEMS:');
    estimate.lineItems.forEach((li, i) => {
      const ext = (Number(li.qty) || 0) * (Number(li.unitPrice) || 0);
      lines.push(`  ${i + 1}. ${li.category}${li.description ? ' — ' + li.description : ''}`);
      lines.push(`     ${li.qty} ${li.unit} @ $${(Number(li.unitPrice) || 0).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})} = $${ext.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}`);
    });
    lines.push('');
    lines.push(`Direct Cost:  $${totals.direct.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}`);
    lines.push(`Margin ${totals.marginPct.toFixed(1)}%: $${totals.marginDollars.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}`);
    lines.push('');
    lines.push(`GRAND TOTAL:  $${totals.grand.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}`);
    lines.push(`(Equivalent markup: ${totals.markup.toFixed(1)}%)`);
    if (estimate.notes) {
      lines.push('');
      lines.push(Ls('Notes:', 'Notas:'));
      lines.push(estimate.notes);
    }
    return lines.join('\n');
  }

  function buildTSV() {
    // Tab-separated lines that paste cleanly into Google Sheets / Excel
    const rows = [];
    rows.push(['Estimate', estimate.number].join('\t'));
    if (job) {
      rows.push(['Project', job.title].join('\t'));
      if (job.address) rows.push(['Address', job.address].join('\t'));
    }
    rows.push('');
    rows.push(['#', 'Category', 'Description', 'Qty', 'Unit', Ls('Unit Price', 'Precio unitario'), 'Extended'].join('\t'));
    estimate.lineItems.forEach((li, i) => {
      const ext = (Number(li.qty) || 0) * (Number(li.unitPrice) || 0);
      rows.push([
        i + 1,
        li.category || '',
        li.description || '',
        li.qty || 0,
        li.unit || '',
        (Number(li.unitPrice) || 0).toFixed(2),
        ext.toFixed(2),
      ].join('\t'));
    });
    rows.push('');
    rows.push(['', '', '', '', '', Ls('Direct Cost', 'Costo directo'), totals.direct.toFixed(2)].join('\t'));
    rows.push(['', '', '', '', '', `Margin ${totals.marginPct.toFixed(1)}%`, totals.marginDollars.toFixed(2)].join('\t'));
    rows.push(['', '', '', '', '', 'GRAND TOTAL', totals.grand.toFixed(2)].join('\t'));
    return rows.join('\n');
  }

  function buildCSV() {
    // CSV with proper quoting
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = [];
    rows.push(['#', 'Category', 'Description', 'Qty', 'Unit', Ls('Unit Price', 'Precio unitario'), 'Extended'].map(esc).join(','));
    estimate.lineItems.forEach((li, i) => {
      const ext = (Number(li.qty) || 0) * (Number(li.unitPrice) || 0);
      rows.push([
        i + 1, li.category || '', li.description || '',
        li.qty || 0, li.unit || '',
        (Number(li.unitPrice) || 0).toFixed(2), ext.toFixed(2),
      ].map(esc).join(','));
    });
    rows.push(['', '', '', '', '', Ls('Direct Cost', 'Costo directo'), totals.direct.toFixed(2)].map(esc).join(','));
    rows.push(['', '', '', '', '', `Margin ${totals.marginPct.toFixed(1)}%`, totals.marginDollars.toFixed(2)].map(esc).join(','));
    rows.push(['', '', '', '', '', 'GRAND TOTAL', totals.grand.toFixed(2)].map(esc).join(','));
    return rows.join('\n');
  }

  // CRM-ready JSON payload. Structured so the CRM's estimator can consume it
  // directly when we build the import endpoint on the CRM side.
  function buildCRMPayload() {
    const pm = job && users.find(u => u.id === job.pmId);
    const est = job && users.find(u => u.id === job.estimatorId);
    const acceptedBidsList = bids.filter(b => b.jobId === estimate.jobId && b.accepted).map(b => ({
      bidId: b.id, company: b.userCompany, contact: b.userName,
      email: b.userEmail || null,
      amount: b.partial ? b.acceptedAmount : b.amount, bidAmount: b.amount, acceptedParts: b.partial && b.accept ? (b.accept.parts || []).filter(p => p.state === 'accepted').map(p => p.label) : undefined, scope: b.scope || '', notes: b.notes || '',   /* patch BIDMANUAL: the accepted part only */
      submittedAt: b.submittedAt,
    }));
    return {
      source: 'grayco-bid-portal',
      exportedAt: new Date().toISOString(),
      estimate: {
        id: estimate.id,
        number: estimate.number,
        status: estimate.status,
        marginPct: totals.marginPct,
        directCost: Number(totals.direct.toFixed(2)),
        marginDollars: Number(totals.marginDollars.toFixed(2)),
        grandTotal: Number(totals.grand.toFixed(2)),
        markupPct: Number(totals.markup.toFixed(2)),
        notes: estimate.notes || '',
        createdBy: estimate.createdByName,
        createdAt: estimate.createdAt,
      },
      job: job ? {
        id: job.id, title: job.title, address: job.address || '',
        poNumber: job.poNumber || null,              // CRM merges on this identifier
        poAutoGenerated: job.poSource === 'assigned',  // patch BIDPO: assigned the CRM's way (no CRM job yet); poSource 'crm' = the CRM job's own PO
        poSource: job.poSource || '',
        crmProjectId: job.crmProjectId || null,
        projectId: job.projectId || null,             // secondary reference; may be blank
        bidDueDate: job.bidDueDate,
        grayCoRole: job.grayCoRole || 'gc',           // 'gc' or 'sub' — GrayCo's role on this project
        tradesSought: job.tradesSought || '',         // what trades we're soliciting bids for
        projectManager: pm ? { id: pm.id, name: pm.name, email: pm.email, phone: pm.phone } : null,
        estimator: est ? { id: est.id, name: est.name, email: est.email, phone: est.phone } : null,
        scope: job.scope || '',
        specifications: job.specifications || '',
        tradeScopes: job.tradeScopes || [],
        notes: job.notes || '',
      } : null,
      lineItems: estimate.lineItems.map((li, i) => ({
        seq: i + 1,
        bidId: li.bidId || null,   // links back to a portal bid if from an accepted bid
        source: li.source,         // 'bid' or 'manual'
        category: li.category || '',
        description: li.description || '',
        qty: Number(li.qty) || 0,
        unit: li.unit || '',
        unitPrice: Number(li.unitPrice) || 0,
        extended: (Number(li.qty) || 0) * (Number(li.unitPrice) || 0),
      })),
      acceptedBids: acceptedBidsList,
    };
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(t.copiedToClipboard);
    } catch (e) {
      // Fallback for older browsers
      try {
        const ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta);
        ta.select(); document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(t.copiedToClipboard);
      } catch (e2) {
        console.error(e2);
        showToast(Ls('Copy failed. Try selecting the text manually.', 'No se pudo copiar. Seleccione el texto a mano.'), 'error');
      }
    }
  }

  function downloadCSV() {
    const csv = buildCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${estimate.number}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  function downloadJSON() {
    const payload = buildCRMPayload();
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${estimate.number}.json`;
    a.click(); URL.revokeObjectURL(url);
  }

  async function copyJSONForCRM() {
    // Copies the CRM-ready JSON payload to clipboard so we can paste it into the CRM
    // once the estimator's import endpoint is built. Same payload shape now = no rework later.
    const payload = buildCRMPayload();
    const json = JSON.stringify(payload, null, 2);
    await copyText(json);
  }

  return (
    <div className="fade-in">
      <Btn variant="ghost" size="sm" icon={ChevronLeft} onClick={onBack} style={{ marginBottom: 16 }}>
        {t.back}
      </Btn>

      {/* HEADER */}
      <div style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
          <Badge color={estimate.status === 'final' ? styles.green : (estimate.status === 'sent' ? styles.blue : styles.text2)}>
            {estimate.status === 'final' ? t.statusFinal : estimate.status === 'sent' ? t.statusSent : t.statusDraft}
          </Badge>
          <span style={{ fontSize: 12, color: styles.text2, fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            {estimate.number}
          </span>
        </div>
        <h1 style={{
          fontFamily: styles.fontDisplay, fontSize: 32, fontWeight: 700,
          margin: 0, textTransform: 'uppercase', letterSpacing: '0.02em', lineHeight: 1.1,
        }}>
          {job ? job.title : Ls('Job removed', 'Trabajo eliminado')}
        </h1>
        {job?.address && (
          <div style={{ fontSize: 13, color: styles.text2, marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={14} /> {job.address}
            {job && (
              <Btn variant="ghost" size="sm" onClick={onJumpToJob} style={{ marginLeft: 12 }}>
                {Ls('Open Job →', 'Abrir trabajo →')}
              </Btn>
            )}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 20, alignItems: 'start' }}>

        {/* LEFT — line items table */}
        <div>
          <SpEstimateRefs job={job} users={users} />   {/* patch SUBPRICE: the subs' prices as a reference (source + date) — never filled in */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ ...sectionTitleStyle, margin: 0 }}>
                <ClipboardList size={18} /> {t.lineItems}
              </h3>
              <div style={{ fontSize: 12, color: styles.text2 }}>
                {acceptedBids.length} accepted bid{acceptedBids.length !== 1 ? 's' : ''}
              </div>
            </div>

            {estimate.lineItems.length === 0 ? (
              <div style={{
                padding: 28, textAlign: 'center', color: styles.text2,
                background: styles.cream, borderRadius: 6, fontSize: 14,
              }}>
                {t.noBidsAcceptedYet}<br />
                <Btn size="sm" variant="ghost" onClick={addManualItem} style={{ marginTop: 12 }}>
                  {t.addManualItem}
                </Btn>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {estimate.lineItems.map((li, idx) => {
                  const ext = (Number(li.qty) || 0) * (Number(li.unitPrice) || 0);
                  return (
                    <div key={li.id} style={{
                      border: `1px solid ${styles.border}`, borderRadius: 6, padding: 12,
                      background: li.source === 'bid' ? '#F0FDF4' : styles.card,
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 8, marginBottom: 8 }}>
                        <div style={{ fontSize: 11, color: styles.text2, fontWeight: 600 }}>
                          #{idx + 1} {li.source === 'bid' ? Ls('• from accepted bid', '• de la oferta aceptada') : '• manual'}
                        </div>
                        <button onClick={() => deleteItem(li.id)} style={{
                          background: 'transparent', border: 'none', cursor: 'pointer', color: styles.red, padding: 2,
                        }}><Trash2 size={14} /></button>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                        <input style={{ ...inputStyle, padding: '6px 10px' }}
                          placeholder={t.tradeOrCategory}
                          value={li.category}
                          onChange={e => updateItem(li.id, { category: e.target.value })} />
                        <input style={{ ...inputStyle, padding: '6px 10px' }}
                          placeholder={t.descrip}
                          value={li.description}
                          onChange={e => updateItem(li.id, { description: e.target.value })} />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '80px 90px 1fr 1fr', gap: 8, alignItems: 'center' }}>
                        <input style={{ ...inputStyle, padding: '6px 10px' }} type="number" step="0.01"
                          placeholder={t.qty} value={li.qty}
                          onChange={e => updateItem(li.id, { qty: e.target.value })} />
                        <input style={{ ...inputStyle, padding: '6px 10px' }}
                          placeholder={t.unit} value={li.unit}
                          onChange={e => updateItem(li.id, { unit: e.target.value })} />
                        <input style={{ ...inputStyle, padding: '6px 10px' }} type="number" step="0.01"
                          placeholder={t.unitPrice} value={li.unitPrice}
                          onChange={e => updateItem(li.id, { unitPrice: e.target.value })} />
                        <div style={{
                          padding: '7px 10px', background: styles.cream, borderRadius: 4, textAlign: 'right',
                          fontFamily: styles.fontDisplay, fontWeight: 700, fontSize: 14,
                        }}>
                          ${ext.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <Btn variant="ghost" size="sm" icon={Plus} onClick={addManualItem} style={{ marginTop: 14 }}>
              {t.addManualItem}
            </Btn>
          </Card>

          {/* NOTES */}
          <Card style={{ marginTop: 14 }}>
            <h3 style={{ ...sectionTitleStyle, margin: '0 0 10px' }}>
              <MessageSquare size={18} /> {t.estimateNotes}
            </h3>
            <textarea style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }}
              value={estimate.notes || ''}
              onChange={e => patch({ notes: e.target.value })} />
          </Card>

          {/* COPY/EXPORT BUTTONS */}
          <Card style={{ marginTop: 14 }}>
            <h3 style={{ ...sectionTitleStyle, margin: '0 0 12px' }}>
              <Download size={18} /> {t.copyEstimate}
            </h3>

            {/* Send-to-CRM section — coming feature but ready to feed CRM today */}
            <div style={{
              background: styles.navy, color: '#fff', padding: '14px 16px',
              borderRadius: 6, marginBottom: 14,
            }}>
              <div style={{
                fontSize: 11, fontWeight: 700, color: styles.accent,
                textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6,
              }}>
                {Ls('Send to GrayCo CRM Estimator', 'Enviar al Estimador del CRM de GrayCo')}
              </div>
              <div style={{ fontSize: 12, color: '#C4B5D7', marginBottom: 12, lineHeight: 1.5 }}>
                The CRM's estimator tab will accept this payload directly (once the CRM import is wired up).
                {Ls('For now, copy or download the JSON — the shape won\'t change, so nothing has to be redone later.', 'Por ahora, copie o descargue el JSON — el formato no cambia, así que no habrá que rehacer nada.')}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Btn size="sm" icon={ClipboardList} onClick={copyJSONForCRM}
                  style={{ background: styles.accent, color: styles.navy }}>
                  {Ls('Copy CRM Payload', 'Copiar datos para el CRM')}
                </Btn>
                <Btn size="sm" variant="ghost" icon={Download} onClick={downloadJSON}
                  style={{ background: 'transparent', color: '#fff', border: `1.5px solid ${styles.navy2}` }}>
                  {Ls('Download .json', 'Descargar .json')}
                </Btn>
              </div>
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: styles.text2, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
              {Ls('Or copy to Google Drive / spreadsheet:', 'O copie a Google Drive / hoja de cálculo:')}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Btn icon={ClipboardList} onClick={() => copyText(buildSummaryText())}>
                {t.copySummary}
              </Btn>
              <Btn icon={FileSpreadsheet} variant="secondary" onClick={() => copyText(buildTSV())}>
                {t.copyTSV}
              </Btn>
              <Btn icon={Download} variant="ghost" onClick={downloadCSV}>
                {t.exportCSV}
              </Btn>
            </div>
            <div style={{ fontSize: 11, color: styles.text2, marginTop: 10, lineHeight: 1.5 }}>
              <strong>{t.copyTSV}:</strong> {Ls('opens cleanly in Google Sheets — paste into your estimate template and the columns line up.', 'se abre bien en Google Sheets — péguelo en su plantilla de estimado y las columnas coinciden.')}<br />
              <strong>{t.copySummary}:</strong> plain-text version for emails or Google Doc estimate templates.
            </div>
          </Card>
        </div>

        {/* RIGHT — margin picker + totals (sticky) */}
        <div style={{ position: 'sticky', top: 20 }}>
          <Card>
            <h3 style={{ ...sectionTitleStyle, margin: '0 0 12px' }}>
              <DollarSign size={18} /> {t.summary}
            </h3>

            <SummaryRow label={t.directTotal} value={totals.direct} bold />

            {/* Margin quick-picks */}
            <div style={{ marginTop: 16 }}>
              <div style={{
                fontSize: 11, fontWeight: 600, color: styles.text2,
                textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8,
              }}>
                {t.margin} %
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 8 }}>
                {MARGIN_PRESETS.map(pct => {
                  const active = Number(estimate.marginPct) === pct;
                  return (
                    <button key={pct} type="button"
                      onClick={() => patch({ marginPct: pct })}
                      style={{
                        padding: '10px 4px', cursor: 'pointer', fontFamily: styles.fontDisplay,
                        fontSize: 15, fontWeight: 700,
                        border: `2px solid ${active ? styles.accent : styles.border}`,
                        background: active ? styles.accent : '#fff',
                        color: active ? styles.navy : styles.text,
                        borderRadius: 6,
                      }}>
                      {pct}%
                    </button>
                  );
                })}
              </div>
              {/* Custom margin input for anything off the preset list */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: styles.text2 }}>{Ls('Custom:', 'Personalizado:')}</span>
                <input style={{ ...inputStyle, padding: '6px 10px', fontSize: 13, textAlign: 'right', flex: 1 }}
                  type="number" step="0.1" min="0" max="99"
                  value={estimate.marginPct || 0}
                  onChange={e => patch({ marginPct: Number(e.target.value) || 0 })} />
                <span style={{ fontSize: 13, color: styles.text2, fontWeight: 600 }}>%</span>
              </div>
            </div>

            {/* Margin dollars row */}
            <div style={{ marginTop: 14, padding: '10px 12px', background: styles.cream, borderRadius: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: styles.text2 }}>
                <span>{t.margin} ${' '}({totals.marginPct.toFixed(1)}%)</span>
                <span style={{ fontFamily: styles.fontDisplay, fontWeight: 700, color: styles.text }}>
                  ${totals.marginDollars.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: styles.text2, marginTop: 4 }}>
                <span>{Ls('Equivalent markup', 'Margen equivalente')}</span>
                <span style={{ fontWeight: 600 }}>{totals.markup.toFixed(1)}%</span>
              </div>
            </div>

            {/* Grand Total */}
            <div style={{
              marginTop: 14, padding: '16px 18px', background: styles.navy, borderRadius: 6,
            }}>
              <div style={{
                fontSize: 11, color: styles.accent, letterSpacing: '0.1em',
                textTransform: 'uppercase', fontWeight: 600,
              }}>{t.grandTotal}</div>
              <div style={{
                fontFamily: styles.fontDisplay, fontSize: 32, fontWeight: 700, color: '#fff',
                marginTop: 4, letterSpacing: '-0.01em',
              }}>
                ${totals.grand.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
              </div>
              <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 6 }}>
                Direct + {totals.marginPct.toFixed(1)}% margin
              </div>
            </div>

            {/* Status toggle + delete */}
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${styles.border}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <select style={inputStyle} value={estimate.status}
                onChange={e => patch({ status: e.target.value })}>
                <option value="draft">{t.statusDraft}</option>
                <option value="final">{t.statusFinal}</option>
                <option value="sent">{t.statusSent}</option>
              </select>
              <AskBtn variant="danger" size="sm" icon={Trash2} q={Ls('Delete this estimate? This will not un-accept any bids.', '¿Eliminar este estimado? No des-acepta ninguna oferta.')} yes={Ls('Yes, delete', 'Sí, eliminar')} onYes={deleteEstimate}>
                {Ls('Delete Estimate', 'Eliminar estimado')}
              </AskBtn>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Helpers for the summary panel
function SummaryRow({ label, value, bold }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', padding: '8px 0',
      fontSize: 13, fontWeight: bold ? 700 : 500,
      borderBottom: `1px solid ${styles.border}`,
    }}>
      <span>{label}</span>
      <span style={{ fontFamily: styles.fontDisplay, fontWeight: 700 }}>
        ${value.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
      </span>
    </div>
  );
}
function PctRow({ label, value, dollar, onChange }) {
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '1fr 70px 90px',
      alignItems: 'center', gap: 6, padding: '8px 0', fontSize: 13,
      borderBottom: `1px solid ${styles.border}`,
    }}>
      <span style={{ color: styles.text2 }}>{label}</span>
      <input style={{ ...inputStyle, padding: '5px 8px', fontSize: 13, textAlign: 'right' }}
        type="number" step="0.01" min="0"
        value={value || 0}
        onChange={e => onChange(Number(e.target.value) || 0)} />
      <span style={{ fontFamily: styles.fontDisplay, fontWeight: 700, textAlign: 'right' }}>
        ${(dollar || 0).toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}
      </span>
    </div>
  );
}

/* ============================================================
   SHARED UI HELPERS
   ============================================================ */
const sectionTitleStyle = {
  fontFamily: styles.fontDisplay, fontSize: 16, fontWeight: 600,
  textTransform: 'uppercase', letterSpacing: '0.05em',
  margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: 8,
  color: styles.navy,
};

function SectionHeader({ icon: Icon, title, count, noMargin }) {
  return (
    <div style={{ marginBottom: noMargin ? 0 : 28, display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{
        width: 40, height: 40, background: styles.accentSoft, borderRadius: 12,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={20} color={styles.accent} strokeWidth={2.2} />
      </div>
      <h1 style={{
        fontFamily: styles.fontBody, fontSize: 26, fontWeight: 700,
        margin: 0, letterSpacing: '-0.03em', color: styles.text,
      }}>{title}</h1>
      {count !== undefined && (
        <span style={{
          fontSize: 13, fontWeight: 600, color: styles.text2,
          background: styles.surface, padding: '4px 10px',
          borderRadius: styles.radiusFull, letterSpacing: '-0.01em',
        }}>{count}</span>
      )}
    </div>
  );
}

/* patch BIDNOLOAD */
function LoadFail({ retry }) {
  const [busy, setBusy] = useState(false), [still, setStill] = useState(false);
  return (
    <div id="bids-noload" role="status" style={{ textAlign: 'center', padding: '48px 20px', background: '#fff', border: `1px solid ${styles.border}`, borderRadius: styles.radiusLg }}>
      <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 8 }}>{Ls('The jobs did not load.', 'Los trabajos no cargaron.')}</div>
      <div style={{ fontSize: 15, color: styles.text2, marginBottom: 20, lineHeight: 1.5 }}>{still ? Ls('Still no answer. Check your signal, wait a moment and try again, or call GrayCo 901-585-0944.', 'Todavía no hay respuesta. Revise su señal, espere un momento e intente otra vez, o llame a GrayCo al 901-585-0944.')
        : Ls('Your signal may be weak. You are still signed in and nothing you sent is lost.', 'Su señal puede estar débil. Su sesión sigue abierta y nada de lo que envió se perdió.')}</div>
      <Btn disabled={busy} onClick={() => { setBusy(true); Promise.resolve(retry()).catch(() => { setStill(true); setBusy(false); }); }}>{busy ? Ls('Loading…', 'Cargando…') : Ls('Try again', 'Intentar otra vez')}</Btn>
    </div>
  );
}

function EmptyState({ icon: Icon, message }) {
  return (
    <div style={{
      textAlign: 'center', padding: '80px 20px', color: styles.text2,
      background: '#fff', border: `1px solid ${styles.border}`, borderRadius: styles.radiusLg,
    }}>
      <div style={{
        width: 64, height: 64, background: styles.surface, borderRadius: styles.radiusFull,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20,
      }}>
        <Icon size={28} color={styles.text3} strokeWidth={1.8} />
      </div>
      <div style={{ fontSize: 15, marginBottom: 24, maxWidth: 400, marginInline: 'auto', lineHeight: 1.5 }}>{message}</div>
      <div style={{ opacity: 0.5 }}>
        <GrayCoLogo size="xs" variant="navy" />
      </div>
    </div>
  );
}
