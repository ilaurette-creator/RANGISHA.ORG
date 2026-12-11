import type { ReactNode } from 'react';
import type { DocumentTypeCode, FoundStatus, LostStatus, RecoveryStatus } from '@/api/types';
import type { Messages } from './en';

// Kinyarwanda text for the citizen website. Same keys as en.tsx (TypeScript checks it).
// DRAFT: must be reviewed by a native Kinyarwanda speaker before launch (see web/README.md).
// "Icyangombwa / ibyangombwa" is used for "document(s)", as on Irembo and in everyday speech,
// so verbs agree with the cy- class (cyatakaye, cyabonetse, icyawe) whatever the document type.

const docs: Record<DocumentTypeCode, { name: string; blurb: string; numberLabel: string; numberHint: string }> = {
  NATIONAL_ID: { name: 'Indangamuntu', blurb: 'Ikarita ndangamuntu ifite nimero y’imibare 16.', numberLabel: 'Nimero y’indangamuntu', numberHint: 'Imibare 16 yanditse imbere ku ikarita.' },
  PASSPORT: { name: 'Pasiporo', blurb: 'Pasiporo z’u Rwanda cyangwa iz’ibindi bihugu. Zigenzurwa n’abagenzuzi babiri.', numberLabel: 'Nimero ya pasiporo', numberHint: 'Inyuguti n’imibare biri hagati ya 6 na 9.' },
  DRIVING_LICENCE: { name: 'Uruhushya rwo gutwara', blurb: 'Uruhushya rwo gutwara ibinyabiziga rutangwa na Polisi y’u Rwanda.', numberLabel: 'Nimero y’uruhushya', numberHint: 'Uko yanditse ku ruhushya.' },
  HEALTH_INSURANCE: { name: 'Ikarita y’ubwishingizi', blurb: 'Ubwishingizi bw’indwara: RSSB, Mituweli n’ibindi bigo by’ubwishingizi.', numberLabel: 'Nimero y’ikarita', numberHint: 'Uko yanditse ku ikarita.' },
  BIRTH_CERTIFICATE: { name: 'Icyemezo cy’amavuko', blurb: 'Gitangwa n’ushinzwe irangamimerere ku murenge.', numberLabel: 'Nimero y’icyemezo', numberHint: 'Niba ihari.' },
  STUDENT_CARD: { name: 'Ikarita y’umunyeshuri', blurb: 'Amakarita y’amashuri na kaminuza.', numberLabel: 'Nimero y’umunyeshuri', numberHint: 'Uko yanditse ku ikarita.' },
  WORK_ID: { name: 'Ikarita y’akazi', blurb: 'Amakarita atangwa n’abakoresha ku bakozi babo.', numberLabel: 'Nimero y’umukozi', numberHint: 'Uko yanditse ku ikarita.' },
  BANK_CARD: { name: 'Ikarita ya banki', blurb: 'Imibare 4 ya nyuma gusa, ntabwo ari nimero yose y’ikarita.', numberLabel: 'Imibare 4 ya nyuma', numberHint: 'Imibare 4 ya nyuma gusa. Ntuzigere wandika nimero yose y’ikarita.' },
  OTHER: { name: 'Ikindi cyangombwa', blurb: 'Impamyabumenyi, impushya n’ibindi byangombwa bwite.', numberLabel: 'Nimero y’icyangombwa', numberHint: 'Niba ihari.' },
};

const lostStatus: Record<LostStatus, string> = {
  OPEN: 'Turacyashakisha', POSSIBLE_MATCH: 'Gishobora kuba cyabonetse', RECOVERY_REQUESTED: 'Wasabye kugisubizwa',
  RECOVERED: 'Wagisubijwe', CLOSED: 'Byafunzwe', EXPIRED: 'Igihe cyarangiye',
};
const foundStatus: Record<FoundStatus, string> = {
  SUBMITTED: 'Hategerejwe amafoto', UNDER_REVIEW: 'Kiri kugenzurwa', AVAILABLE: 'Turashaka nyiracyo', MATCHED: 'Nyiracyo ashobora kuba yabonetse',
  RECOVERY_REQUESTED: 'Nyiracyo arimo kugisaba', RETURNED: 'Cyasubijwe nyiracyo', REJECTED: 'Nticyemewe', TRANSFERRED: 'Cyoherejwe ku biro byagitanze',
};
const recoveryStatus: Record<RecoveryStatus, string> = {
  SUBMITTED: 'Byoherejwe', UNDER_REVIEW: 'Biri kugenzurwa', INFO_REQUESTED: 'Hakenewe andi makuru',
  APPROVED: 'Byemejwe: ushobora kugifata', REJECTED: 'Ntibyemejwe', COMPLETED: 'Wagifashe',
};

export const rw: Messages = {
  meta: { title: 'Rangisha: ibyangombwa byatakaye n’ibyatoraguwe mu Rwanda', description: 'Rangisha ifasha gusubiza ba nyirabyo ibyangombwa byatakaye mu Rwanda, mu mutekano kandi ku buntu, binyuze kuri sitasiyo za Polisi n’ibiro by’imirenge dufatanya.' },
  common: {
    back: 'Subira inyuma', continue: 'Komeza', cancel: 'Reka', optional: '(si ngombwa)', loading: 'Biri gufunguka…',
    notGiven: 'Ntiyatanzwe', notSure: 'Simbizi neza', backHome: 'Subira ahabanza', ref: 'Nimero',
    stepOf: (n, total) => `Intambwe ya ${n} kuri ${total}`, done: '(byarangiye)', progress: 'Aho ugeze',
    skip: 'Jya ku bikubiyemo',
  },
  language: { label: 'Ururimi', short: { rw: 'RW', en: 'EN' }, name: { rw: 'Kinyarwanda', en: 'English' } },
  nav: {
    main: 'Ibikubiyemo', home: 'Ahabanza ha Rangisha', openMenu: 'Fungura urutonde', closeMenu: 'Funga urutonde',
    lost: 'Nabuze icyangombwa', found: 'Natoraguye icyangombwa', points: 'Aho bakirira', privacy: 'Ibanga',
    signIn: 'Injira', my: 'Rangisha yanjye',
  },
  footer: {
    about: 'Dufasha ibyangombwa byatakaye gusubira kuri ba nyirabyo, binyuze kuri sitasiyo za Polisi n’ibiro by’imirenge dufatanya mu Rwanda hose. Ni ubuntu kuri bose.',
    help: 'Ubufasha', reportLost: 'Menyekanisha icyangombwa wabuze', handIn: 'Tanga icyangombwa watoraguye', track: 'Kurikirana raporo zanjye',
    findUs: 'Aho dukorera', points: 'Aho bakirira ibyangombwa', faq: 'Ibibazo n’ibisubizo',
    data: 'Amakuru yawe', privacy: 'Itangazo ry’ibanga', retention: 'Igihe tubika amakuru',
    copyright: (year) => `© ${year} Rangisha. Amakuru abikwa mu Rwanda.`,
    neverPay: 'Ntuzigere wishyura umuntu ngo agusubize icyangombwa cyawe. Rangisha ni ubuntu.',
  },
  hero: {
    eyebrow: 'Ni ubuntu · Ni ibanga · Mu gihugu hose',
    title: <>Wabuze indangamuntu? <br />Watoraguye iy’undi? <span className="highlight">Rangisha</span> iyigeza kuri nyirayo.</>,
    lead: 'Menyekanisha icyangombwa wabuze cyangwa utange icyo watoraguye. Abagenzuzi babihuguriwe basuzuma buri cyangombwa gishobora kuba ari cyo, kandi ibyangombwa bisubizwa ba nyirabyo mu mutekano kuri sitasiyo za Polisi n’ibiro by’imirenge dufatanya.',
    private: 'Amakuru yawe ntajya ashyirwa ahagaragara', operators: 'Ikora kuri MTN na Airtel',
    smsTitle: 'SMS · Rangisha', sms: 'Icyangombwa gishobora kuba ari icyawe cyabonetse. Injira kuri Rangisha ukomeze.',
  },
  how: {
    eyebrow: 'Uko bikora', title: 'Intambwe eshanu zoroshye, uko waba uri kose',
    lead: 'Rangisha iba hagati ya nyir’icyangombwa n’uwagitoraguye, ku buryo nta n’umwe usabwa gutanga nimero ye ya telefoni cyangwa guhura n’uwo atazi.',
    tabs: 'Hitamo uko bimeze', tabLost: 'Nabuze icyangombwa', tabFound: 'Natoraguye icyangombwa',
    ctaLost: 'Menyekanisha icyangombwa wabuze', ctaFound: 'Tanga icyangombwa watoraguye', stepSr: (n) => `Intambwe ya ${n}: `,
    lost: [
      { title: 'Injira ukoresheje telefoni yawe', text: 'Andika nimero yawe ya MTN cyangwa Airtel n’umubare w’ibanga tukoherereza kuri SMS. Nta jambo ry’ibanga ugomba kwibuka.' },
      { title: 'Sobanura icyo wabuze', text: 'Ubwoko bw’icyangombwa, izina rikiriho, n’igihe n’aho wagitakarije uko ubyibuka.', note: 'Nimero ihindurwamo kode itekanye. Nta muntu ushobora kongera kuyisoma kuri Rangisha.' },
      { title: 'Tugushakira buri munsi', text: 'Buri cyangombwa gishya gitoraguwe kigereranywa na raporo yawe. Umugenzuzi wabihuguriwe asuzuma buri gihuye nayo.' },
      { title: 'Erekana ko ari icyawe', text: 'Uhabwa SMS. Usubiza ibibazo bike nyiracyo wenyine yamenya, hanyuma umugenzuzi wa kabiri akabyemeza.' },
      { title: 'Gifate ukoresheje kode yawe', text: 'Jya kuri sitasiyo ya Polisi cyangwa ku biro by’umurenge bivugwa muri SMS, werekane kode kandi bagenzure umwirondoro wawe. Birarangiye.' },
    ],
    found: [
      { title: 'Injira ukoresheje telefoni yawe', text: 'Ni nimero ya telefoni na kode ya SMS gusa: bifata umunota umwe.' },
      { title: 'Tubwire icyo watoraguye', text: 'Ubwoko bw’icyangombwa, izina rikiriho, n’aho n’igihe wagitoraguye.' },
      { title: 'Ongeraho amafoto abiri', text: 'Imbere n’inyuma. Asuzumwamo virusi, agakurwamo amakuru y’aho yafotorewe, kandi akabikwa mu ibanga.', note: 'Abagenzuzi babihuguriwe ni bo bonyine babona amafoto, mu masegonda 60 gusa buri gihe.' },
      { title: 'Gitange hafi yawe', text: 'Kigeze kuri sitasiyo ya Polisi cyangwa ku biro by’umurenge wahisemo. Bakibika ahantu hatekanye.' },
      { title: 'Nyiracyo arakibona', text: 'Tukumenyesha iyo cyasubijwe nyiracyo. Murakoze: murinze umuntu ibyumweru by’ingendo n’impapuro.' },
    ],
  },
  trust: {
    label: 'Impamvu wahitamo Rangisha',
    items: [
      { title: 'Aho gutanga no gufata hatekanye', text: 'Ibyangombwa bibikwa kandi bigasubizwa kuri sitasiyo za Polisi n’ibiro by’imirenge dufatanya.' },
      { title: 'Bigenzurwa n’abantu', text: 'Abagenzuzi babihuguriwe bemeza buri gihuye. Nta cyangombwa gitangwa mu buryo bwikora.' },
      { title: 'Ni ubuntu buri gihe', text: 'Nta kiguzi kandi nta gihembo. Ntuzigere wishyura umuntu ngo agusubize icyangombwa cyawe.' },
    ],
  },
  docsSection: { eyebrow: 'Ibyo dufasha', title: 'Ibyangombwa abantu bakunze gutakaza' },
  privacyBand: {
    eyebrow: 'Ibanga ryubakiyemo', title: 'Umwirondoro wawe ukomeza kuba uwawe',
    lead: 'Indangamuntu yatakaye ikagwa mu biganza bibi ishobora gukoreshwa mu buriganya. Rangisha yubatswe ku buryo natwe ubwacu tubona amakuru make ashoboka.',
    promises: [
      ['Nta makuru yawe ashyirwa ahagaragara', 'Nta rutonde rw’ibyangombwa byatoraguwe, nta mazina, nta mafoto ku rubuga. Nta na rimwe.'],
      ['Nimero zirabitswe neza', 'Nimero z’ibyangombwa n’amatariki y’amavuko bibikwa nka kode zitekanye na kopi zifunze (encrypted).'],
      ['Amafoto abonwa n’abagenzuzi gusa', 'Mu masegonda 60 gusa, bafite impamvu, kandi buri gihe bayarebye kirandikwa.'],
      ['Dusiba ibyo tutagikeneye', 'Amafoto asibwa nyuma y’iminsi 30 icyangombwa gisubijwe nyiracyo.'],
    ],
  },
  impact: {
    eyebrow: 'Umusaruro', title: 'Ibyangombwa bisubira kuri ba nyirabyo', sample: 'Imibare y’icyitegererezo',
    labels: ['ibyangombwa byasubijwe', 'aho bakirira ibyangombwa', 'uturere tugerwamo', 'iminsi bifata (ugereranyije)'],
  },
  pointsPreview: {
    eyebrow: 'Aho bakirira ibyangombwa', title: 'Tanga kandi ufate hafi y’iwawe',
    lead: 'Sitasiyo za Polisi n’ibiro by’imirenge dufatanya bibika ibyangombwa mu mutekano kandi bikagenzura umwirondoro mbere yo kubisubiza.',
    all: 'Reba aho bakirira hose',
  },
  faq: {
    eyebrow: 'Ibibazo', title: 'Ibibazo abantu bakunze kubaza',
    items: [
      ['Ese Rangisha irishyurwa?', 'Oya. Kumenyekanisha, gutanga no gufata icyangombwa ni ubuntu. Nta gihembo gihari: umuntu wese ugusabye amafaranga ngo agusubize icyangombwa, umwangire kandi ubimenyeshe Polisi.'],
      ['Nshobora kubona urutonde rw’ibyangombwa byatoraguwe?', 'Oya, ku bushake. Urutonde rugaragarira bose rwafasha abatekamutwe. Rangisha igereranya raporo mu ibanga, ikakumenyesha kuri SMS iyo umugenzuzi yemeje ko icyangombwa gishobora kuba ari icyawe.'],
      ['Amafoto nohereje bigenda bite?', 'Asuzumwamo virusi, agakurwamo amakuru yihishe nk’aho yafotorewe (GPS), kandi akabikwa ahantu h’ibanga mu Rwanda. Abagenzuzi babihuguriwe ni bo bonyine bayafungura, kandi asibwa nyuma y’iminsi 30 icyangombwa gisubijwe nyiracyo.'],
      ['Mumenya mute ko icyangombwa ari icyanjye koko?', 'Usubiza ibibazo nyiracyo wenyine yamenya, umugenzuzi wa kabiri akabyemeza, kandi aho ugifatira bagenzura kode yawe n’umwirondoro wawe mbere yo kukiguha.'],
      ['Bigenda bite niba nta muntu uje gufata icyangombwa natanze?', 'Nyuma y’iminsi 90 cyoherezwa ku biro byagitanze (urugero NIDA ku ndangamuntu), ku buryo nyiracyo agishobora kukibona ari ho.'],
      ['Nta telefoni igezweho mfite. Nshobora gukoresha Rangisha?', 'Yego. Ushobora kumenyekanisha ku biro byose dufatanya, bakagufasha. Amakuru akugeraho kuri SMS isanzwe.'],
    ],
  },
  cta: { title: 'Buri cyangombwa gifite nyiracyo ugitegereje.', text: 'Bifata iminota ibiri kumenyekanisha icyo wabuze cyangwa gutanga icyo watoraguye. Reka tugisubize nyiracyo.' },

  docs,
  provinces: { 0: 'Hose', 1: 'Umujyi wa Kigali', 2: 'Intara y’Amajyepfo', 3: 'Intara y’Iburengerazuba', 4: 'Intara y’Amajyaruguru', 5: 'Intara y’Iburasirazuba' },
  status: { lost: lostStatus, found: foundStatus, recovery: recoveryStatus },
  pointType: { POLICE_STATION: 'Sitasiyo ya Polisi', SECTOR_OFFICE: 'Ibiro by’umurenge' },

  problems: {
    NUMBER_FULL_CARD: () => 'Andika imibare 4 ya nyuma gusa. Ntuzigere utanga nimero yose y’ikarita.',
    NUMBER_LAST4: () => 'Andika imibare 4 ya nyuma gusa.',
    NUMBER_CHARS: () => 'Koresha inyuguti n’imibare gusa.',
    NUMBER_PATTERN: (type) => {
      const d = docs[type as DocumentTypeCode] ?? docs.OTHER;
      return `Iyi nimero ntisa n’iya ${d.name.toLowerCase()}. ${d.numberHint}`;
    },
    NAME_REQUIRED: () => 'Andika izina nk’uko ryanditse ku cyangombwa.',
    NAME_DIGITS: () => 'Amazina ntagomba kugira imibare.',
    NAME_TWO_WORDS: () => 'Andika nibura amazina abiri (urugero: izina ry’umuryango n’izina bwite).',
    NAME_TOO_LONG: () => 'Iri zina ni rirerire cyane.',
    DOB_FUTURE: () => 'Itariki y’amavuko ntishobora kuba iri imbere y’uyu munsi.',
    DOB_YEAR: () => 'Reba neza umwaka.',
    DOB_REQUIRED: () => 'Andika itariki y’amavuko iri ku cyangombwa.',
    DATE_REQUIRED: () => 'Hitamo itariki.',
    DATE_FUTURE: () => 'Iyi tariki ntishobora kuba iri imbere y’uyu munsi.',
    DATE_TOO_OLD: (months) => `Rangisha yakira gusa ibyangombwa byo mu mezi ${months} ashize.`,
    DATE_ORDER: () => 'Iyi tariki igomba kuba ingana cyangwa iri nyuma y’itariki ya mbere.',
    TEXT_TOO_LONG: (max) => `Ntiharenze inyuguti ${max}.`,
    TEXT_NUMBERS: () => 'Ntiwandike hano nimero z’ibyangombwa cyangwa iza telefoni.',
    DOC_TYPE_REQUIRED: () => 'Hitamo ubwoko bw’icyangombwa.',
    DISTRICT_REQUIRED: () => 'Hitamo akarere wagitoraguyemo.',
    POINT_REQUIRED: () => 'Hitamo aho uzagitanga.',
    PHOTO_FRONT_REQUIRED: () => 'Ifoto y’imbere irakenewe kugira ngo umugenzuzi asuzume icyangombwa.',
    PHOTO_TYPE: () => 'Hitamo ifoto (JPEG, PNG, WebP cyangwa HEIC).',
    PHOTO_TOO_LARGE: () => 'Iyi foto irengeje MB 8. Ongera ugerageze ukoresheje ntoya.',
    PHOTO_TOO_SMALL: () => 'Iyi dosiye ni ntoya cyane ku buryo itaba ifoto igaragara neza.',
    PHONE_INVALID: () => 'Andika nimero ya MTN cyangwa Airtel yo mu Rwanda, nka 078 123 4567.',
    CONSENT_REQUIRED: () => 'Emera itangazo ry’ibanga kugira ngo ukomeze.',
    CODE_FORMAT: () => 'Andika kode y’imibare 6 iri muri SMS.',
    LAST4_EXACT: () => 'Andika inyuguti cyangwa imibare 4 nyine.',
  },
  apiErrors: {
    NETWORK: 'Nta murandasi. Reba ko ufite interineti wongere ugerageze.',
    VALIDATION: 'Kosora ahagaragajwe.',
    UNAUTHORIZED: 'Ongera winjire.',
    TOO_MANY_CODES: 'Wasabye kode nyinshi cyane. Tegereza iminota 10 wongere ugerageze.',
    CODE_EXPIRED: 'Iyi kode yarengeje igihe. Saba indi.',
    TOO_MANY_ATTEMPTS: 'Wanditse kode zitari zo inshuro nyinshi. Saba indi.',
    WRONG_CODE: 'Iyo kode si yo. Reba neza SMS wongere ugerageze.',
    ALREADY_REPORTED: 'Usanzwe ufite raporo ikiri gukurikiranwa kuri iki cyangombwa.',
    ALREADY_REQUESTED: 'Wamaze gusaba gusubizwa iki cyangombwa.',
    INVALID_STATE: 'Ibi ntibigishobora guhindurirwa hano.',
    NOT_FOUND: 'Ntitwabibonye. Bishobora kuba byarafunzwe.',
    FILE_TOO_LARGE: 'Ifoto irengeje MB 8.',
    UNSUPPORTED_TYPE: 'Hemewe amafoto ya JPEG, PNG, WebP cyangwa HEIC gusa.',
    SIDE_EXISTS: 'Ifoto y’uru ruhande yamaze koherezwa.',
    ERROR: 'Habaye ikibazo. Ongera ugerageze.',
  },

  fields: {
    docTypeLegend: 'Ni ikihe cyangombwa?',
    holderName: 'Izina riri ku cyangombwa',
    holderHintLost: 'Uko ryanditseho, mu buryo ubwo ari bwo bwose. Amazina tuyagereranya mu ibanga.',
    holderHintFound: 'Ryandike uko ryanditseho neza, harimo amazina yose.',
    dob: 'Itariki y’amavuko iri ku cyangombwa', dobHint: 'Idufasha gutandukanya abantu bafite amazina asa.',
    chooseDistrict: 'Hitamo akarere', notSureDistrict: 'Simbizi neza',
  },

  signIn: {
    title: 'Injira ukoresheje telefoni yawe', codeTitle: 'Andika kode yawe',
    reasons: {
      '/report-lost': 'Injira kugira ngo umenyekanishe icyangombwa wabuze. Tuzakoherereza SMS nihagira amakuru mashya.',
      '/report-found': 'Injira kugira ngo utange icyangombwa watoraguye. Bifata nk’iminota ibiri.',
      '/my': 'Injira urebe raporo zawe n’ubutumwa bwawe.',
    },
    defaultReason: 'Nta jambo ry’ibanga rikenewe: tukoherereza kode kuri SMS.',
    sentTo: (phone) => <>Twohereje kode y’imibare 6 kuri SMS kuri <strong>{phone}</strong>.</>,
    phone: 'Nimero ya telefoni', phoneHint: 'MTN (078, 079) cyangwa Airtel (072, 073)',
    consent: (link: (text: string) => ReactNode) => <>Nasomye {link('itangazo ry’ibanga')}. Rangisha ishobora gukoresha nimero yanjye inyoherereza amakuru ku byo namenyekanishije.</>,
    sendCode: 'Nyoherereza kode', code: 'Kode y’imibare 6', submit: 'Injira', changeNumber: 'Hindura nimero',
    resendIn: (s) => `Ongera wohereze kode mu masegonda ${s}`, resend: 'Ongera unyoherereze kode',
    safety: 'Rangisha ntizigera iguhamagara ngo igusabe iyi kode. Ntuyibwire undi muntu.',
    smsLanguage: 'Ubutumwa bwa SMS buzaba mu Kinyarwanda.',
  },

  lost: {
    eyebrow: 'Nabuze icyangombwa', title: 'Menyekanisha icyangombwa wabuze',
    lead: 'Tubwire icyo wabuze. Tukigereranya mu ibanga na buri cyangombwa gitanzwe, tukakoherereza SMS iyo umugenzuzi yemeje ko gishobora kuba cyabonetse.',
    steps: ['Icyangombwa', 'Ibisobanuro', 'Igihe n’aho', 'Genzura wohereze'],
    aboutTitle: 'Ibyerekeye icyangombwa', whenTitle: 'Wakibuze ryari, kandi he?',
    whenHint: 'Ntuzi umunsi nyawo? Tanga iminsi gishobora kuba cyaratakariyemo.',
    from: 'Kuva', to: 'Kugeza', district: 'Akarere', districtHint: 'Aho utekereza ko wakibuze. Byihorere niba utabizi neza.',
    circumstances: 'Hari ikindi cyadufasha?',
    circumstancesHint: 'Urugero: “kuri moto hagati ya Nyabugogo na Kimironko”. Ntiwandike nimero hano.',
    checkTitle: 'Genzura wohereze',
    review: { document: 'Icyangombwa', name: 'Izina rikiriho', dob: 'Itariki y’amavuko', lost: 'Cyatakaye', district: 'Akarere' },
    moreDetailTitle: 'Guhuza bigenda neza iyo hari amakuru menshi',
    moreDetail: 'Kongeramo nimero cyangwa itariki y’amavuko byorohereza cyane kubona icyangombwa cyawe. Ushobora gusubira inyuma ukabyongeraho.',
    activeFor: 'Raporo yawe ikomeza gukurikiranwa amezi 6. Tuzakoherereza SMS mbere y’uko igihe cyayo kirangira kugira ngo uyongerere igihe.',
    send: 'Ohereza raporo yanjye',
    tip1Title: 'Menyesha n’ibiro byagitanze', tip1: 'Ku ndangamuntu yatakaye, ushobora gusaba indi ku murenge wawe. Nicyaboneka, tuzakumenyesha.',
    tip2Title: 'Ntuzigere wishyura', tip2: 'Rangisha ni ubuntu. Umuntu nagusaba amafaranga ngo agusubize icyangombwa cyawe, umwangire kandi ubimenyeshe Polisi.',
    successTitle: 'Turimo kugishakisha',
    successLead: (ref) => <>Raporo yawe {ref} iri gukurikiranwa. Tuyigereranya na buri cyangombwa gitanzwe, buri munsi.</>,
    success: [
      'Tuzakoherereza SMS umugenzuzi akimara kwemeza ko icyangombwa gishobora kuba cyabonetse.',
      'Nta wundi muntu ubona raporo yawe, habe n’abatoraguye ibyangombwa.',
    ],
    activeUntil: (date) => `Izakurikiranwa kugeza ku wa ${date}, kandi ushobora kuyongerera igihe.`,
    seeReports: 'Reba raporo zanjye',
  },

  found: {
    eyebrow: 'Natoraguye icyangombwa', title: 'Tanga icyangombwa watoraguye',
    lead: 'Murakoze kudufasha. Tubwire ibyerekeye icyangombwa, ongeraho amafoto abiri, hanyuma ugitange aho bakirira ibyangombwa hafi yawe.',
    steps: ['Icyangombwa', 'Ibisobanuro', 'Aho', 'Amafoto', 'Gutanga'],
    detailsTitle: 'Icyangombwa kivuga iki?', whereTitle: 'Wagitoraguye he, kandi ryari?',
    date: 'Itariki wagitoraguyeho', district: 'Akarere', where: 'Ni he neza?',
    whereHint: 'Urugero: “ku ntebe muri gare ya Kimironko”. Ntiwandike nimero.',
    photosTitle: 'Amafoto y’icyangombwa', photosHint: 'Kirambike hasi ahari urumuri ruhagije. Reba ko inyandiko zose zisomeka kandi ko nta kintu kizipfutse.',
    photosPrivateTitle: 'Amafoto yawe aguma mu ibanga',
    photosPrivate: 'Asuzumwamo virusi, agakurwamo amakuru yihishe nk’aho yafotorewe (GPS), kandi akabikwa mu Rwanda. Abagenzuzi babihuguriwe ni bo bonyine bayafungura.',
    handInTitle: 'Uzagitanga he?',
    handInHint: (district) => `Hitamo sitasiyo ya Polisi cyangwa ibiro by’umurenge dufatanya${district ? ` biri i ${district} cyangwa hafi yaho` : ''}.`,
    pointLegend: 'Aho bakirira', noPointInDistrict: 'Muri aka karere nta ho bakirira haraboneka, dore ahariho hose.',
    review: { document: 'Icyangombwa', name: 'Izina rikiriho', found: 'Cyatoraguwe', photos: 'Amafoto', handIn: 'Kizatangirwa' },
    photosValue: (back) => (back ? 'Imbere n’inyuma' : 'Imbere'),
    saving: 'Turabika raporo yawe…', uploadingFront: 'Turohereza ifoto y’imbere mu mutekano…', uploadingBack: 'Turohereza ifoto y’inyuma mu mutekano…',
    send: 'Ohereza uhabwe nimero',
    tip1Title: 'Bika icyangombwa neza', tip1: 'Ntugishyire ku mbuga nkoranyambaga, kandi ntukigire uwo uha ngo ni icye. Gitange kugira ngo nyiracyo abanze kwerekana ko ari icye.',
    tip2Title: 'Nta gihembo, nta kiguzi', tip2: 'Rangisha ntizigera isaba amafaranga abatoraguye cyangwa ba nyir’ibyangombwa. Murakoze gukora igikwiye.',
    successTitle: 'Murakoze! Hasigaye intambwe imwe',
    successLead: (ref) => <>Nimero yawe ni {ref}. Turakwinginze utange icyangombwa kuri:</>,
    success: [
      'Erekana nimero yawe kugira ngo bacyandike mu bibitswe neza.',
      'Umugenzuzi azasuzuma amafoto yawe, akenshi mu munsi umwe.',
      'Tuzakoherereza SMS nyiracyo nagisubizwa.',
    ],
    seeSubmissions: 'Reba ibyo natanze',
  },

  photo: { front: 'Imbere', back: 'Inyuma', optional: '(si ngombwa)', tap: 'Kanda ufotore cyangwa uhitemo ifoto', change: 'Hindura', preview: (side) => `Ifoto y’${side.toLowerCase()}` },

  my: {
    eyebrow: 'Rangisha yanjye', title: 'Raporo zawe',
    signedInAs: (phone) => <>Winjiye nka <strong>{phone}</strong>. Ni wowe wenyine ubona uru rupapuro.</>,
    news: (n) => <><strong>Inkuru nziza!</strong> Umugenzuzi yemeje ko icyangombwa gishobora kuba cyabonetse kuri {n === 1 ? 'imwe muri raporo zawe' : `raporo zawe ${n}`}.</>,
    tabs: 'Raporo zawe', tabLost: (n) => `Byatakaye (${n})`, tabFound: (n) => `Byatoraguwe (${n})`,
    reportLoss: 'Menyekanisha icyo wabuze', handInFind: 'Tanga icyo watoraguye', signOut: 'Sohoka',
    emptyLostTitle: 'Nta raporo y’icyatakaye', emptyLost: 'Niwabura icyangombwa, kimenyekanishe hano tuzagishakisha buri munsi.',
    emptyFoundTitle: 'Nta cyo uratanga', emptyFound: 'Watoraguye icyangombwa? Gitange ufashe umuntu kukibona.',
    lostOn: (range) => `Cyatakaye ${range}`, foundOn: (date, district) => `Cyatoraguwe ${date}, ${district}`,
    matchTitle: 'Icyangombwa gishobora kuba ari icyawe cyabonetse',
    matchText: (date, place) => <>Cyatanzwe ku wa {date}. Kibitswe neza kuri <strong>{place}</strong>.</>,
    matchPrivacy: 'Kugira ngo turinde ba nyir’ibyangombwa, ntitugaragaza hano ibisobanuro cyangwa amafoto. Erekana ko ari icyawe, umugenzuzi abisuzume.',
    requestBack: 'Saba kugisubizwa',
    searching: (date) => `Dushakisha buri munsi · kugeza ku wa ${date}`,
    close: 'Nakibonye ubwanjye: funga raporo',
    recoveryTitle: 'Gusaba gusubizwa',
    recoverySteps: ['Ubusabe bwoherejwe', 'Umugenzuzi arabigenzura', 'Byemejwe: jya kugifata', 'Wagifashe'],
    readyTitle: 'Icyangombwa cyawe kiteguye gufatwa',
    ready: (p) => <>
      Jya kuri <strong>{p.name}</strong> ({p.address}, {p.hours}) mbere y’itariki ya {p.until}. Witwaze ikindi cyangombwa kikuranga niba ugifite.
      Kode yo kugifata yoherejwe kuri SMS kuri {p.phone}: uyereke gusa umukozi uri ku biro.
    </>,
    infoTitle: 'Umugenzuzi akeneye andi makuru', rejectedTitle: 'Ntibyemejwe', rejected: 'Ibisubizo ntibihuye n’icyangombwa.',
    foundSteps: ['Cyamenyekanishijwe', 'Amafoto arasuzumwa', 'Turashaka nyiracyo', 'Nyiracyo yabonetse', 'Cyasubijwe'],
    handedInAt: (place) => `Cyatanzwe kuri ${place}`, handInAt: (place) => `Gitange kuri ${place}`,
    notHandedIn: 'Ntikiratangwa',
  },

  recovery: {
    title: 'Erekana ko ari icyawe',
    lead: 'Umugenzuzi agereranya ibisubizo byawe n’icyangombwa. Ibisubizo bitari byo birandikwa, bityo subiza witonze.',
    dob: 'Itariki y’amavuko iri ku cyangombwa', last4: 'Inyuguti cyangwa imibare 4 ya nyuma ya nimero',
    detail: 'Ikintu nyiracyo wenyine yamenya',
    detailHint: 'Urugero: aho cyatangiwe, ikimenyetso kiri ku ikarita, cyangwa ibyari mu gikapu kimwe na cyo.',
    send: 'Ohereza ubusabe bwanjye',
  },

  points: {
    eyebrow: 'Aho bakirira ibyangombwa', title: 'Aho watanga cyangwa wafatira icyangombwa',
    lead: 'Sitasiyo za Polisi n’ibiro by’imirenge dufatanya bibika neza ibyangombwa byatoraguwe kandi bigenzura umwirondoro mbere yo kubisubiza.',
    search: 'Shakisha ukoresheje izina cyangwa akarere', province: 'Intara', demo: 'Urutonde rw’igerageza: amasezerano y’ubufatanye aracyategurwa',
    emptyTitle: 'Nta ho bakirira habonetse', empty: 'Gerageza gushakisha ikindi cyangwa indi ntara.',
  },

  privacy: {
    eyebrow: 'Itangazo ry’ibanga', title: 'Uko Rangisha irinda amakuru yawe',
    lead: 'Incamake y’itangazo ry’ibanga (verisiyo ya 2026-12). Rangisha yubahiriza itegeko ry’u Rwanda rirengera amakuru bwite n’ibanga ry’umuntu.',
    collectTitle: 'Amakuru dukusanya',
    collect: [
      <><strong>Nimero yawe ya telefoni</strong>, kugira ngo winjire kandi tukoherereze amakuru kuri SMS.</>,
      <><strong>Ibisobanuro by’icyangombwa</strong>: ubwoko bwacyo, izina rikiriho, kandi niba ubishaka nimero yacyo n’itariki y’amavuko.</>,
      <><strong>Amafoto</strong> y’ibyangombwa abatoraguye batanga.</>,
      <><strong>Igihe n’aho</strong> icyangombwa cyatakariye cyangwa cyatoraguwe, ku rwego rw’akarere.</>,
      <><strong>Ururimi wahisemo</strong> (Ikinyarwanda cyangwa Icyongereza), kugira ngo tukoherereze SMS mu rurimi wahisemo.</>,
    ],
    protectTitle: 'Uko tuyarinda',
    protect: [
      'Byose bibikwa mu kigo cy’amakuru (data centre) kiri mu Rwanda.',
      'Nimero n’amatariki y’amavuko bibikwa nka kode zitekanye zidashobora gusubizwa inyuma, hamwe na kopi ifunze abagenzuzi babihuguriwe bonyine bashobora gufungura.',
      'Amafoto asuzumwamo virusi, agakurwamo amakuru yihishe nk’aho yafotorewe (GPS), kandi akabikwa ahantu h’ibanga. Umugenzuzi ashobora gufungura ifoto mu masegonda 60, agomba gutanga impamvu, kandi buri gihe yayirebye kirandikwa.',
      'Nta makuru yawe cyangwa ay’icyangombwa cyawe ashyirwa ahagaragara. Abatoraguye na ba nyir’ibyangombwa ntibabona amakuru ya bagenzi babo.',
      'Ntitugurisha amakuru yawe kandi ntituyatanga ngo akoreshwe mu kwamamaza.',
    ],
    keepTitle: 'Igihe tuyabika', colData: 'Amakuru', colKept: 'Igihe abikwa',
    retention: [
      ['Amafoto y’icyangombwa cyasubijwe nyiracyo', 'Iminsi 30 nyuma yo kugisubiza'],
      ['Amafoto y’icyangombwa kitemewe', 'Iminsi 7'],
      ['Ibyangombwa ntawe uje gufata', 'Iminsi 90 kuri Rangisha, hanyuma byoherezwa ku biro byabitanze; amafoto asibwa nyuma y’iminsi 30'],
      ['Raporo y’icyo wabuze', 'Ikurikiranwa amezi 6 (ushobora kuyongerera igihe); ibisobanuro bisibwa nyuma y’iminsi 30 ifunzwe'],
      ['Ibisubizo utanga werekana ko ari icyawe', 'Iminsi 30 nyuma y’uko dosiye ifunzwe'],
      ['Konti yawe', 'Isibwa nyuma y’imyaka 2 idakoreshwa, umaze kuburirwa kuri SMS'],
      ['Inyandiko z’ibikorwa (uwakoze iki, nta bisobanuro by’ibyangombwa)', 'Imyaka 5, kubera kubazwa inshingano'],
      ['Kopi z’ububiko (backups)', 'Amakuru yasibwe avamo mu minsi 35'],
    ],
    rightsTitle: 'Uburenganzira bwawe',
    rights: 'Ushobora gusaba kureba, gukosora cyangwa gusiba amakuru yawe, kandi ushobora gufunga raporo zawe igihe icyo ari cyo cyose muri Rangisha yanjye. Ushobora kandi kugeza ikirego ku Kigo cy’Igihugu gishinzwe Umutekano w’Ikoranabuhanga (NCSA), kigenzura irindwa ry’amakuru bwite mu Rwanda.',
  },

  notFound: { title: 'N’uru rupapuro rwatakaye', lead: 'Ntitwabonye urupapuro washakaga.', home: 'Jya ahabanza' },
};
