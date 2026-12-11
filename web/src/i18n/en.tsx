import type { ReactNode } from 'react';
import type { DocumentTypeCode, FoundStatus, LostStatus, RecoveryStatus } from '@/api/types';

// English text for the citizen website. rw.tsx must have exactly the same keys (TypeScript checks it).
// Keep sentences short and plain: many people read this on a small phone screen.

const docs: Record<DocumentTypeCode, { name: string; blurb: string; numberLabel: string; numberHint: string }> = {
  NATIONAL_ID: { name: 'National ID', blurb: 'Indangamuntu, the 16-digit national identity card.', numberLabel: 'ID number', numberHint: '16 digits, printed on the front.' },
  PASSPORT: { name: 'Passport', blurb: 'Rwandan or foreign passports. Checked by two reviewers.', numberLabel: 'Passport number', numberHint: '6–9 letters and digits.' },
  DRIVING_LICENCE: { name: 'Driving licence', blurb: 'Issued by the Rwanda National Police.', numberLabel: 'Licence number', numberHint: 'As printed on the licence.' },
  HEALTH_INSURANCE: { name: 'Health insurance card', blurb: 'RSSB, Mutuelle de santé and private insurers.', numberLabel: 'Card number', numberHint: 'As printed on the card.' },
  BIRTH_CERTIFICATE: { name: 'Birth certificate', blurb: 'Issued by the civil registry at the sector.', numberLabel: 'Certificate number', numberHint: 'If there is one.' },
  STUDENT_CARD: { name: 'Student card', blurb: 'School and university cards.', numberLabel: 'Student number', numberHint: 'As printed on the card.' },
  WORK_ID: { name: 'Work ID card', blurb: 'Staff cards from employers.', numberLabel: 'Staff number', numberHint: 'As printed on the card.' },
  BANK_CARD: { name: 'Bank card', blurb: 'Only the last 4 digits, never the full card number.', numberLabel: 'Last 4 digits', numberHint: 'Only the last 4 digits. Never type the full card number.' },
  OTHER: { name: 'Other document', blurb: 'Certificates, permits and other personal documents.', numberLabel: 'Document number', numberHint: 'If there is one.' },
};

const lostStatus: Record<LostStatus, string> = {
  OPEN: 'Searching', POSSIBLE_MATCH: 'Possible match found', RECOVERY_REQUESTED: 'Recovery requested',
  RECOVERED: 'Returned to you', CLOSED: 'Closed', EXPIRED: 'Expired',
};
const foundStatus: Record<FoundStatus, string> = {
  SUBMITTED: 'Waiting for photos', UNDER_REVIEW: 'Being checked', AVAILABLE: 'Published for matching', MATCHED: 'Owner may be found',
  RECOVERY_REQUESTED: 'Owner is claiming it', RETURNED: 'Returned to owner', REJECTED: 'Not accepted', TRANSFERRED: 'Sent to issuing office',
};
const recoveryStatus: Record<RecoveryStatus, string> = {
  SUBMITTED: 'Submitted', UNDER_REVIEW: 'Being verified', INFO_REQUESTED: 'More information needed',
  APPROVED: 'Approved: ready to collect', REJECTED: 'Not approved', COMPLETED: 'Collected',
};

export const en = {
  meta: { title: 'Rangisha: lost and found documents in Rwanda', description: 'Rangisha helps return lost identity documents in Rwanda, safely and for free, through partner police stations and sector offices.' },
  common: {
    back: 'Back', continue: 'Continue', cancel: 'Cancel', optional: '(optional)', loading: 'Loading…',
    notGiven: 'Not given', notSure: 'Not sure', backHome: 'Back to home', ref: 'Ref.',
    stepOf: (n: number, total: number) => `Step ${n} of ${total}`, done: '(done)', progress: 'Progress',
    skip: 'Skip to content',
  },
  language: { label: 'Language', short: { rw: 'RW', en: 'EN' }, name: { rw: 'Kinyarwanda', en: 'English' } },
  nav: {
    main: 'Main', home: 'Rangisha home', openMenu: 'Open menu', closeMenu: 'Close menu',
    lost: 'I lost a document', found: 'I found a document', points: 'Collection points', privacy: 'Privacy',
    signIn: 'Sign in', my: 'My Rangisha',
  },
  footer: {
    about: 'Helping lost documents find their way home, through partner police stations and sector offices across Rwanda. Free for everyone.',
    help: 'Get help', reportLost: 'Report a lost document', handIn: 'Hand in a found document', track: 'Track my reports',
    findUs: 'Find us', points: 'Collection points', faq: 'Questions and answers',
    data: 'Your data', privacy: 'Privacy notice', retention: 'How long we keep data',
    copyright: (year: number) => `© ${year} Rangisha. Data stays in Rwanda.`,
    neverPay: 'Never pay anyone to get your document back. Rangisha is free.',
  },
  hero: {
    eyebrow: 'Free · Private · Nationwide',
    title: <>Lost your ID? <br />Found someone&apos;s? <span className="highlight">Rangisha</span> brings it home.</>,
    lead: 'Report a lost document or hand in one you found. Trained reviewers check every match, and documents are returned safely at partner police stations and sector offices.',
    private: 'Your details are never public', operators: 'Works with MTN and Airtel',
    smsTitle: 'SMS · Rangisha', sms: 'A document that may be yours has been found. Sign in to Rangisha to continue.',
  },
  how: {
    eyebrow: 'How it works', title: 'Five simple steps, whichever side you are on',
    lead: 'Rangisha stays between the owner and the finder, so nobody has to share a phone number or meet a stranger.',
    tabs: 'Choose your situation', tabLost: 'I lost a document', tabFound: 'I found one',
    ctaLost: 'Report a lost document', ctaFound: 'Hand in a found document', stepSr: (n: number) => `Step ${n}: `,
    lost: [
      { title: 'Sign in with your phone', text: 'Enter your MTN or Airtel number and the code we send by SMS. No password to remember.' },
      { title: 'Describe what you lost', text: 'The type of document, the name on it and roughly when and where you lost it.', note: 'The number is turned into a secure code. Nobody can read it back from Rangisha.' },
      { title: 'We search for you, every day', text: 'Each new find is compared with your report. A trained reviewer checks every possible match by hand.' },
      { title: 'Prove it is yours', text: 'You get an SMS. Answer a few questions only the owner would know, and a second reviewer approves.' },
      { title: 'Collect it with your pickup code', text: 'Go to the police station or sector office named in your SMS, show the code and an ID check. Done.' },
    ] as { title: string; text: string; note?: string }[],
    found: [
      { title: 'Sign in with your phone', text: 'Only a phone number and an SMS code: it takes a minute.' },
      { title: 'Tell us what you found', text: 'The type of document, the name on it, and where and when you found it.' },
      { title: 'Add two photos', text: 'Front and back. They are checked for viruses, stripped of location data and stored privately.', note: 'Only trained reviewers can see the photos, for 60 seconds at a time.' },
      { title: 'Hand it in nearby', text: 'Drop it at the police station or sector office you chose. They log it in safe custody.' },
      { title: 'The owner gets it back', text: 'We tell you when it is returned. Thank you: you just saved someone weeks of paperwork.' },
    ] as { title: string; text: string; note?: string }[],
  },
  trust: {
    label: 'Why Rangisha',
    items: [
      { title: 'Safe handover points', text: 'Documents are kept and returned at partner police stations and sector offices.' },
      { title: 'Checked by people', text: 'Trained reviewers verify every match. Nothing is handed over automatically.' },
      { title: 'Always free', text: 'No fees and no rewards. Never pay anyone to get your document back.' },
    ],
  },
  docsSection: { eyebrow: 'What we help with', title: 'The documents people lose most' },
  privacyBand: {
    eyebrow: 'Private by design', title: 'Your identity stays yours',
    lead: 'A lost ID in the wrong hands can be used for fraud. Rangisha is built so that even we see as little as possible.',
    promises: [
      ['Nothing about you is public', 'No list of found documents, no names, no photos on the website. Ever.'],
      ['Numbers are locked away', 'Document numbers and dates of birth are stored as secure codes and encrypted copies.'],
      ['Photos are seen by reviewers only', 'For 60 seconds at a time, with a reason, and every view is logged.'],
      ['We delete what we no longer need', 'Photos are deleted 30 days after a document is returned.'],
    ] as [string, string][],
  },
  impact: {
    eyebrow: 'Impact', title: 'Documents going home', sample: 'Sample figures for the demo',
    labels: ['documents returned', 'collection points', 'districts covered', 'days to return (median)'],
  },
  pointsPreview: {
    eyebrow: 'Collection points', title: 'Hand in and collect close to home',
    lead: 'Partner police stations and sector offices keep documents safe and check identity at handover.',
    all: 'See all collection points',
  },
  faq: {
    eyebrow: 'Questions', title: 'Questions people ask',
    items: [
      ['Does Rangisha cost anything?', 'No. Reporting, handing in and collecting are free. There are no rewards either: if anyone asks you for money to return a document, refuse and tell the police.'],
      ['Can I see a list of found documents?', 'No, on purpose. A public list would help fraudsters. Rangisha compares reports in private and tells you by SMS when a reviewer has confirmed a possible match.'],
      ['What happens to the photos I upload?', 'They are checked for viruses, cleaned of hidden data like GPS location, and stored in a private store in Rwanda. Only trained reviewers can open them, and they are deleted 30 days after the document is returned.'],
      ['How do you know it is really my document?', 'You answer questions only the owner would know, a second reviewer approves, and the collection point checks your pickup code and identity before handing it over.'],
      ['What if nobody claims a document I handed in?', 'After 90 days it is sent back to the office that issued it (for example NIDA for national IDs), so the owner can still recover it there.'],
      ['I do not have a smartphone. Can I still use Rangisha?', 'Yes. You can report at any partner collection point and they will help you. Updates come by ordinary SMS.'],
    ] as [string, string][],
  },
  cta: { title: 'Every document has an owner waiting for it.', text: 'It takes two minutes to report a loss or hand in a find. Let’s bring it home.' },

  docs,
  provinces: { 0: 'All', 1: 'Kigali City', 2: 'Southern Province', 3: 'Western Province', 4: 'Northern Province', 5: 'Eastern Province' } as Record<number, string>,
  status: { lost: lostStatus, found: foundStatus, recovery: recoveryStatus },
  pointType: { POLICE_STATION: 'Police station', SECTOR_OFFICE: 'Sector office' },

  /** Validation problems. Codes come from lib/validation.ts (and the API's field errors); some carry a value after a colon. */
  problems: {
    NUMBER_FULL_CARD: () => 'Please type only the last 4 digits. Never share a full card number.',
    NUMBER_LAST4: () => 'Type the last 4 digits only.',
    NUMBER_CHARS: () => 'Use letters and digits only.',
    NUMBER_PATTERN: (type: string) => {
      const d = docs[type as DocumentTypeCode] ?? docs.OTHER;
      return `That doesn't look like a ${d.name.toLowerCase()} number. ${d.numberHint}`;
    },
    NAME_REQUIRED: () => 'Type the name as written on the document.',
    NAME_DIGITS: () => 'Names should not contain digits.',
    NAME_TWO_WORDS: () => 'Type at least two names (for example, family name and first name).',
    NAME_TOO_LONG: () => 'That name is too long.',
    DOB_FUTURE: () => 'The date of birth cannot be in the future.',
    DOB_YEAR: () => 'Please check the year.',
    DOB_REQUIRED: () => 'Enter the date of birth on the document.',
    DATE_REQUIRED: () => 'Choose a date.',
    DATE_FUTURE: () => 'This date cannot be in the future.',
    DATE_TOO_OLD: (months: string) => `Rangisha only handles documents from the last ${months} months.`,
    DATE_ORDER: () => 'This must be on or after the first date.',
    TEXT_TOO_LONG: (max: string) => `Keep it under ${max} characters.`,
    TEXT_NUMBERS: () => 'Please don’t type document or phone numbers here.',
    DOC_TYPE_REQUIRED: () => 'Choose the type of document.',
    DISTRICT_REQUIRED: () => 'Choose the district where you found it.',
    POINT_REQUIRED: () => 'Choose where you will hand it in.',
    PHOTO_FRONT_REQUIRED: () => 'A photo of the front is needed so a reviewer can check the document.',
    PHOTO_TYPE: () => 'Choose a photo (JPEG, PNG, WebP or HEIC).',
    PHOTO_TOO_LARGE: () => 'This photo is larger than 8 MB. Try again with a smaller one.',
    PHOTO_TOO_SMALL: () => 'This file is too small to be a clear photo.',
    PHONE_INVALID: () => 'Enter a Rwandan MTN or Airtel number, like 078 123 4567.',
    CONSENT_REQUIRED: () => 'Please accept the privacy notice to continue.',
    CODE_FORMAT: () => 'Type the 6-digit code from the SMS.',
    LAST4_EXACT: () => 'Type exactly 4 characters.',
  },
  /** API error codes. Unknown codes show the server's own message (it receives Accept-Language). */
  apiErrors: {
    NETWORK: 'No connection. Check your internet and try again.',
    VALIDATION: 'Please correct the highlighted fields.',
    UNAUTHORIZED: 'Please sign in again.',
    TOO_MANY_CODES: 'Too many codes requested. Wait 10 minutes and try again.',
    CODE_EXPIRED: 'This code has expired. Request a new one.',
    TOO_MANY_ATTEMPTS: 'Too many wrong codes. Request a new one.',
    WRONG_CODE: 'That code is not right. Check the SMS and try again.',
    ALREADY_REPORTED: 'You already have an active report for this document.',
    ALREADY_REQUESTED: 'You have already asked to recover this document.',
    INVALID_STATE: 'This can no longer be changed here.',
    NOT_FOUND: 'We could not find this. It may have been closed.',
    FILE_TOO_LARGE: 'The photo is larger than 8 MB.',
    UNSUPPORTED_TYPE: 'Only JPEG, PNG, WebP or HEIC photos are accepted.',
    SIDE_EXISTS: 'A photo of this side has already been uploaded.',
    ERROR: 'Something went wrong. Please try again.',
  } as Record<string, string>,

  fields: {
    docTypeLegend: 'Which document is it?',
    holderName: 'Name on the document',
    holderHintLost: 'Exactly as written on it, in any order. We compare names in private.',
    holderHintFound: 'Copy it exactly as written, including all names.',
    dob: 'Date of birth on the document', dobHint: 'Helps us tell apart people with similar names.',
    chooseDistrict: 'Choose a district', notSureDistrict: 'I am not sure',
  },

  signIn: {
    title: 'Sign in with your phone', codeTitle: 'Enter your code',
    reasons: {
      '/report-lost': 'Sign in to report a lost document. We will text you when there is news.',
      '/report-found': 'Sign in to hand in a found document. It takes about two minutes.',
      '/my': 'Sign in to see your reports and messages.',
    } as Record<string, string>,
    defaultReason: 'No password needed: we send you a code by SMS.',
    sentTo: (phone: string) => <>We sent a 6-digit code by SMS to <strong>{phone}</strong>.</>,
    phone: 'Mobile number', phoneHint: 'MTN (078, 079) or Airtel (072, 073)',
    consent: (link: (text: string) => ReactNode) => <>I have read the {link('privacy notice')}. Rangisha may use my number to send me updates about my reports.</>,
    sendCode: 'Send me a code', code: '6-digit code', submit: 'Sign in', changeNumber: 'Change number',
    resendIn: (s: number) => `Resend code in ${s}s`, resend: 'Resend code',
    safety: 'Rangisha will never call you to ask for this code. Don’t share it with anyone.',
    smsLanguage: 'Your SMS messages will be in English.',
  },

  lost: {
    eyebrow: 'I lost a document', title: 'Report a lost document',
    lead: 'Tell us what you lost. We compare it in private with every document handed in, and text you when a reviewer confirms a possible match.',
    steps: ['Document', 'Details', 'When and where', 'Check and send'],
    aboutTitle: 'About the document', whenTitle: 'When and where did you lose it?',
    whenHint: 'Not sure of the exact day? Give the range of days when it could have happened.',
    from: 'From', to: 'To', district: 'District', districtHint: 'Where you think you lost it. Leave it if you are not sure.',
    circumstances: 'Anything that could help?',
    circumstancesHint: 'For example: “in a moto between Nyabugogo and Kimironko”. Please don’t type any numbers here.',
    checkTitle: 'Check and send',
    review: { document: 'Document', name: 'Name on it', dob: 'Date of birth', lost: 'Lost', district: 'District' },
    moreDetailTitle: 'Matching works best with more detail',
    moreDetail: 'Adding the number or the date of birth makes it much easier to find your document. You can go back and add them.',
    activeFor: 'Your report stays active for 6 months. We will text you before it expires so you can renew it.',
    send: 'Send my report',
    tip1Title: 'Also tell the issuing office', tip1: 'For a lost national ID, you can still apply for a replacement at your sector. If your document is found, we will let you know.',
    tip2Title: 'Never pay for a return', tip2: 'Rangisha is free. If someone asks for money to give back your document, refuse and tell the police.',
    successTitle: 'We are searching for it',
    successLead: (ref: ReactNode) => <>Your report {ref} is active. We compare it with every document handed in, every day.</>,
    success: [
      'We will send you an SMS as soon as a reviewer confirms a possible match.',
      'No one else can see your report, not even finders.',
    ],
    activeUntil: (date: string) => `It stays active until ${date}, and you can renew it.`,
    seeReports: 'See my reports',
  },

  found: {
    eyebrow: 'I found a document', title: 'Hand in a found document',
    lead: 'Thank you for helping. Tell us about the document, add two photos, and hand it in at a collection point near you.',
    steps: ['Document', 'Details', 'Where', 'Photos', 'Hand in'],
    detailsTitle: 'What does the document say?', whereTitle: 'Where and when did you find it?',
    date: 'Date found', district: 'District', where: 'Where exactly?',
    whereHint: 'For example: “on a bench at the Kimironko bus park”. No numbers, please.',
    photosTitle: 'Photos of the document', photosHint: 'Lay it flat in good light. Make sure all the text is readable and nothing is covered.',
    photosPrivateTitle: 'Your photos stay private',
    photosPrivate: 'They are checked for viruses, cleaned of hidden data such as GPS location, and stored in Rwanda. Only trained reviewers can open them.',
    handInTitle: 'Where will you hand it in?',
    handInHint: (district: string | null) => `Choose a partner police station or sector office${district ? ` in or near ${district}` : ''}.`,
    pointLegend: 'Collection point', noPointInDistrict: 'No collection point in this district yet, so here are all of them.',
    review: { document: 'Document', name: 'Name on it', found: 'Found', photos: 'Photos', handIn: 'Hand in at' },
    photosValue: (back: boolean): string => (back ? 'Front and back' : 'Front'),
    saving: 'Saving your report…', uploadingFront: 'Uploading the front photo securely…', uploadingBack: 'Uploading the back photo securely…',
    send: 'Send and get my reference',
    tip1Title: 'Keep the document safe', tip1: 'Don’t post photos of it on social media, and don’t give it to someone who says it is theirs. Hand it in so the owner can prove it.',
    tip2Title: 'No rewards, no fees', tip2: 'Rangisha never asks finders or owners for money. Thank you for doing the right thing.',
    successTitle: 'Thank you! One last step',
    successLead: (ref: ReactNode) => <>Your reference is {ref}. Please hand the document in at:</>,
    success: [
      'Show your reference so they can log it in safe custody.',
      'A reviewer will check your photos, usually within a day.',
      'We will text you when the owner gets it back.',
    ],
    seeSubmissions: 'See my submissions',
  },

  photo: { front: 'Front', back: 'Back', optional: '(optional)', tap: 'Tap to take or choose a photo', change: 'Change', preview: (side: string) => `${side} preview` },

  my: {
    eyebrow: 'My Rangisha', title: 'Your reports',
    signedInAs: (phone: string) => <>Signed in as <strong>{phone}</strong>. Only you can see this page.</>,
    news: (n: number) => <><strong>Good news!</strong> A reviewer has confirmed a possible match for {n === 1 ? 'one of your reports' : `${n} of your reports`}.</>,
    tabs: 'Your reports', tabLost: (n: string) => `Lost (${n})`, tabFound: (n: string) => `Found (${n})`,
    reportLoss: 'Report a loss', handInFind: 'Hand in a find', signOut: 'Sign out',
    emptyLostTitle: 'No lost reports', emptyLost: 'If you lose a document, report it here and we will look for it every day.',
    emptyFoundTitle: 'Nothing handed in yet', emptyFound: 'Found a document? Hand it in and help someone get it back.',
    lostOn: (range: string) => `Lost ${range}`, foundOn: (date: string, district: string) => `Found ${date}, ${district}`,
    matchTitle: 'A document that may be yours was found',
    matchText: (date: string, place: string) => <>Handed in on {date}. It is kept safely at <strong>{place}</strong>.</>,
    matchPrivacy: 'To protect owners, we don’t show details or photos here. Prove it is yours and a reviewer will check.',
    requestBack: 'Request it back',
    searching: (date: string) => `Searching every day · active until ${date}`,
    close: 'I found it myself: close report',
    recoveryTitle: 'Recovery request',
    recoverySteps: ['Request sent', 'Reviewer is verifying', 'Approved: collect it', 'Collected'],
    readyTitle: 'Your document is ready to collect',
    ready: (p: { name: string; address: string; hours: string; until: string; phone: string }) => <>
      Go to <strong>{p.name}</strong> ({p.address}, {p.hours}) before {p.until}. Bring an identity document if you have one.
      Your pickup code was sent by SMS to {p.phone}: only show it to the officer at the counter.
    </>,
    infoTitle: 'The reviewer needs more information', rejectedTitle: 'Not approved', rejected: 'The answers did not match the document.',
    foundSteps: ['Reported', 'Photos being checked', 'Looking for the owner', 'Owner found', 'Returned'],
    handedInAt: (place: string) => `Handed in at ${place}`, handInAt: (place: string) => `Hand it in at ${place}`,
    notHandedIn: 'Not handed in yet',
  },

  recovery: {
    title: 'Prove it is yours',
    lead: 'A reviewer compares your answers with the document. Wrong answers are recorded, so please answer carefully.',
    dob: 'Date of birth on the document', last4: 'Last 4 characters of the number',
    detail: 'Something only the owner would know',
    detailHint: 'For example: the place of issue, a mark on the card, or what was in the same wallet.',
    send: 'Send my request',
  },

  points: {
    eyebrow: 'Collection points', title: 'Where to hand in and collect',
    lead: 'Partner police stations and sector offices keep found documents safe and check identity before giving them back.',
    search: 'Search by name or district', province: 'Province', demo: 'Demo list: partner agreements are still being set up',
    emptyTitle: 'No collection point found', empty: 'Try another search or province.',
  },

  privacy: {
    eyebrow: 'Privacy notice', title: 'How Rangisha protects your data',
    lead: 'Summary of the privacy notice (version 2026-12). Rangisha follows Rwanda’s law on the protection of personal data and privacy.',
    collectTitle: 'What we collect',
    collect: [
      <><strong>Your phone number</strong>, to sign you in and send you updates by SMS.</>,
      <><strong>Details of the document</strong>: its type, the name on it, and optionally its number and the date of birth.</>,
      <><strong>Photos</strong> of documents that finders hand in.</>,
      <><strong>When and where</strong> a document was lost or found, at district level.</>,
      <><strong>Your language</strong> (Kinyarwanda or English), so we text you in the language you chose.</>,
    ],
    protectTitle: 'How we protect it',
    protect: [
      'Everything is stored in a data centre in Rwanda.',
      'Numbers and dates of birth are kept as one-way secure codes for matching, plus an encrypted copy that only trained reviewers can open.',
      'Photos are scanned for viruses, cleaned of hidden data such as GPS location, and kept in private storage. A reviewer can open one for 60 seconds, must give a reason, and every view is recorded.',
      'Nothing about you or your document is ever shown publicly. Finders and owners never see each other’s details.',
      'We never sell or share your data for advertising.',
    ],
    keepTitle: 'How long we keep it', colData: 'Data', colKept: 'Kept for',
    retention: [
      ['Photos of a document that was returned', '30 days after the return'],
      ['Photos of a rejected submission', '7 days'],
      ['Documents nobody claims', '90 days on Rangisha, then sent to the office that issued them; photos deleted 30 days later'],
      ['Your lost report', 'Active for 6 months (you can renew it); details deleted 30 days after it closes'],
      ['Answers you give to prove ownership', '30 days after the case closes'],
      ['Your account', 'Deleted after 2 years without use, after an SMS warning'],
      ['Activity records (who did what, never document details)', '5 years, for accountability'],
      ['Backups', 'Deleted data disappears from backups within 35 days'],
    ] as [string, string][],
    rightsTitle: 'Your rights',
    rights: 'You can ask to see, correct or delete your data, and you can close your reports at any time from My Rangisha. You can also complain to the National Cyber Security Authority (NCSA), which supervises personal data protection in Rwanda.',
  },

  notFound: { title: 'This page got lost too', lead: 'We couldn’t find the page you were looking for.', home: 'Go to the home page' },
};

export type Messages = typeof en;
