import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/endpoints';
import { ButtonLink } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { PrivacyArt } from '@/illustrations/PrivacyArt';
import { StationArt } from '@/illustrations/StationArt';
import { SpecimenCard } from '@/illustrations/SpecimenCard';
import { CountUp } from '@/motion/CountUp';
import { Reveal } from '@/motion/Reveal';
import { DOCUMENT_TYPES, districtName } from '@/lib/reference';

export function TrustStrip() {
  const items: { icon: IconName; tone: string; title: string; text: string }[] = [
    { icon: 'building', tone: 'blue', title: 'Safe handover points', text: 'Documents are kept and returned at partner police stations and sector offices.' },
    { icon: 'shield', tone: 'green', title: 'Checked by people', text: 'Trained reviewers verify every match. Nothing is handed over automatically.' },
    { icon: 'heartHand', tone: 'yellow', title: 'Always free', text: 'No fees and no rewards. Never pay anyone to get your document back.' },
  ];
  return (
    <section className="trust" aria-label="Why Rangisha">
      <div className="container trust__grid">
        {items.map((it, i) => (
          <Reveal key={it.title} delay={i * 110} className="trust__item">
            <span className={`trust__icon trust__icon--${it.tone}`}><Icon name={it.icon} size={24} /></span>
            <div><h3>{it.title}</h3><p>{it.text}</p></div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function DocumentTypes() {
  return (
    <section className="section section--tint" aria-labelledby="docs-title">
      <div className="container">
        <div className="section__head section__head--center">
          <Reveal><span className="eyebrow">What we help with</span></Reveal>
          <Reveal delay={80}><h2 id="docs-title">The documents people lose most</h2></Reveal>
        </div>
        <ul className="docs">
          {DOCUMENT_TYPES.map((d, i) => (
            <Reveal as="li" key={d.code} delay={(i % 4) * 80} className="card card--lift doc-tile">
              <span className="doc-tile__icon"><Icon name={d.icon} size={26} /></span>
              <h3>{d.name}</h3>
              <p>{d.blurb}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PrivacyBand() {
  const promises: [string, string][] = [
    ['Nothing about you is public', 'No list of found documents, no names, no photos on the website. Ever.'],
    ['Numbers are locked away', 'Document numbers and dates of birth are stored as secure codes and encrypted copies.'],
    ['Photos are seen by reviewers only', 'For 60 seconds at a time, with a reason, and every view is logged.'],
    ['We delete what we no longer need', 'Photos are deleted 30 days after a document is returned.'],
  ];
  return (
    <section className="section privacy-band" aria-labelledby="privacy-title">
      <div className="container privacy-grid">
        <Reveal direction="zoom"><PrivacyArt className="privacy-art" /></Reveal>
        <div>
          <Reveal><span className="eyebrow">Private by design</span></Reveal>
          <Reveal delay={80}><h2 id="privacy-title">Your identity stays yours</h2></Reveal>
          <Reveal delay={140}><p className="lead">A lost ID in the wrong hands can be used for fraud. Rangisha is built so that even we see as little as possible.</p></Reveal>
          <ul className="promises">
            {promises.map(([t, d], i) => (
              <Reveal as="li" key={t} delay={180 + i * 90} direction="right" className="promise">
                <Icon name="checkCircle" size={22} />
                <div><strong>{t}</strong><span>{d}</span></div>
              </Reveal>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Impact() {
  const { data } = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const tiles = [
    { value: data?.documentsReturned ?? 0, label: 'documents returned' },
    { value: data?.collectionPoints ?? 0, label: 'collection points' },
    { value: data?.districtsCovered ?? 0, label: 'districts covered' },
    { value: data?.medianDaysToReturn ?? 0, label: 'days to return (median)' },
  ];
  return (
    <section className="section" aria-labelledby="impact-title">
      <div className="container">
        <div className="section__head">
          <Reveal><span className="eyebrow">Impact</span></Reveal>
          <Reveal delay={80}><h2 id="impact-title">Documents going home</h2></Reveal>
          {data?.sample && <Reveal delay={120}><span className="demo-note"><Icon name="info" size={16} /> Sample figures for the demo</span></Reveal>}
        </div>
        <div className="impact">
          {tiles.map((t, i) => (
            <Reveal key={t.label} delay={i * 100} className="card impact__tile">
              <div className="impact__value">{data ? <CountUp value={t.value} /> : '–'}</div>
              <div className="impact__label">{t.label}</div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PointsPreview() {
  const { data } = useQuery({ queryKey: ['points', 0], queryFn: () => api.collectionPoints() });
  return (
    <section className="section section--tint" aria-labelledby="points-title">
      <div className="container points-band">
        <Reveal direction="left"><StationArt className="points-band__art" /></Reveal>
        <div>
          <Reveal><span className="eyebrow">Collection points</span></Reveal>
          <Reveal delay={80}><h2 id="points-title">Hand in and collect close to home</h2></Reveal>
          <Reveal delay={140}><p className="lead">Partner police stations and sector offices keep documents safe and check identity at handover.</p></Reveal>
          <ul className="point-list">
            {(data ?? []).slice(0, 3).map((p, i) => (
              <Reveal as="li" key={p.id} delay={200 + i * 90} className="point-row">
                <span className={`point-row__icon${p.type === 'POLICE_STATION' ? ' point-row__icon--blue' : ''}`}>
                  <Icon name={p.type === 'POLICE_STATION' ? 'building' : 'landmark'} />
                </span>
                <div><strong>{p.name}</strong><span>{districtName(p.districtId)} · {p.hours}</span></div>
              </Reveal>
            ))}
          </ul>
          <Reveal delay={420}><ButtonLink to="/collection-points" variant="outline" arrow>See all collection points</ButtonLink></Reveal>
        </div>
      </div>
    </section>
  );
}

const FAQ: [string, string][] = [
  ['Does Rangisha cost anything?', 'No. Reporting, handing in and collecting are free. There are no rewards either: if anyone asks you for money to return a document, refuse and tell the police.'],
  ['Can I see a list of found documents?', 'No, on purpose. A public list would help fraudsters. Rangisha compares reports in private and tells you by SMS when a reviewer has confirmed a possible match.'],
  ['What happens to the photos I upload?', 'They are checked for viruses, cleaned of hidden data like GPS location, and stored in a private store in Rwanda. Only trained reviewers can open them, and they are deleted 30 days after the document is returned.'],
  ['How do you know it is really my document?', 'You answer questions only the owner would know, a second reviewer approves, and the collection point checks your pickup code and identity before handing it over.'],
  ['What if nobody claims a document I handed in?', 'After 90 days it is sent back to the office that issued it (for example NIDA for national IDs), so the owner can still recover it there.'],
  ['I do not have a smartphone. Can I still use Rangisha?', 'Yes. You can report at any partner collection point and they will help you. Updates come by ordinary SMS.'],
];

export function Faq() {
  return (
    <section className="section" id="faq" aria-labelledby="faq-title">
      <div className="container narrow">
        <div className="section__head section__head--center">
          <Reveal><span className="eyebrow">Questions</span></Reveal>
          <Reveal delay={80}><h2 id="faq-title">Questions people ask</h2></Reveal>
        </div>
        <div className="faq">
          {FAQ.map(([q, a], i) => (
            <Reveal key={q} delay={i * 60}>
              <details><summary>{q}</summary><div>{a}</div></details>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="section" style={{ paddingTop: 0 }} aria-labelledby="cta-title">
      <div className="container">
        <Reveal direction="zoom" className="cta-band">
          <div>
            <h2 id="cta-title">Every document has an owner waiting for it.</h2>
            <p>It takes two minutes to report a loss or hand in a find. Let&apos;s bring it home.</p>
            <div className="cta-band__actions">
              <ButtonLink to="/report-lost" arrow>I lost a document</ButtonLink>
              <ButtonLink to="/report-found" variant="green" arrow>I found a document</ButtonLink>
            </div>
          </div>
          <SpecimenCard className="cta-band__art" />
        </Reveal>
      </div>
    </section>
  );
}
