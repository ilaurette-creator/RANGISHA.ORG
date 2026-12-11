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
import { useI18n } from '@/i18n/I18nProvider';

const TRUST_LOOK: { icon: IconName; tone: string }[] = [
  { icon: 'building', tone: 'blue' }, { icon: 'shield', tone: 'green' }, { icon: 'heartHand', tone: 'yellow' },
];

export function TrustStrip() {
  const { t } = useI18n();
  const items = t.trust.items.map((it, i) => ({ ...it, ...TRUST_LOOK[i]! }));
  return (
    <section className="trust" aria-label={t.trust.label}>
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
  const { t } = useI18n();
  return (
    <section className="section section--tint" aria-labelledby="docs-title">
      <div className="container">
        <div className="section__head section__head--center">
          <Reveal><span className="eyebrow">{t.docsSection.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="docs-title">{t.docsSection.title}</h2></Reveal>
        </div>
        <ul className="docs">
          {DOCUMENT_TYPES.map((d, i) => (
            <Reveal as="li" key={d.code} delay={(i % 4) * 80} className="card card--lift doc-tile">
              <span className="doc-tile__icon"><Icon name={d.icon} size={26} /></span>
              <h3>{t.docs[d.code].name}</h3>
              <p>{t.docs[d.code].blurb}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PrivacyBand() {
  const { t } = useI18n();
  const p = t.privacyBand;
  const promises = p.promises;
  return (
    <section className="section privacy-band" aria-labelledby="privacy-title">
      <div className="container privacy-grid">
        <Reveal direction="zoom"><PrivacyArt className="privacy-art" /></Reveal>
        <div>
          <Reveal><span className="eyebrow">{p.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="privacy-title">{p.title}</h2></Reveal>
          <Reveal delay={140}><p className="lead">{p.lead}</p></Reveal>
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
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ['stats'], queryFn: api.stats });
  const values = [data?.documentsReturned, data?.collectionPoints, data?.districtsCovered, data?.medianDaysToReturn];
  const tiles = t.impact.labels.map((label, i) => ({ label, value: values[i] ?? 0 }));
  return (
    <section className="section" aria-labelledby="impact-title">
      <div className="container">
        <div className="section__head">
          <Reveal><span className="eyebrow">{t.impact.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="impact-title">{t.impact.title}</h2></Reveal>
          {data?.sample && <Reveal delay={120}><span className="demo-note"><Icon name="info" size={16} /> {t.impact.sample}</span></Reveal>}
        </div>
        <div className="impact">
          {tiles.map((tile, i) => (
            <Reveal key={i} delay={i * 100} className="card impact__tile">
              <div className="impact__value">{data ? <CountUp value={tile.value} /> : '–'}</div>
              <div className="impact__label">{tile.label}</div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PointsPreview() {
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ['points', 0], queryFn: () => api.collectionPoints() });
  return (
    <section className="section section--tint" aria-labelledby="points-title">
      <div className="container points-band">
        <Reveal direction="left"><StationArt className="points-band__art" /></Reveal>
        <div>
          <Reveal><span className="eyebrow">{t.pointsPreview.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="points-title">{t.pointsPreview.title}</h2></Reveal>
          <Reveal delay={140}><p className="lead">{t.pointsPreview.lead}</p></Reveal>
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
          <Reveal delay={420}><ButtonLink to="/collection-points" variant="outline" arrow>{t.pointsPreview.all}</ButtonLink></Reveal>
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  const { t } = useI18n();
  return (
    <section className="section" id="faq" aria-labelledby="faq-title">
      <div className="container narrow">
        <div className="section__head section__head--center">
          <Reveal><span className="eyebrow">{t.faq.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="faq-title">{t.faq.title}</h2></Reveal>
        </div>
        <div className="faq">
          {t.faq.items.map(([q, a], i) => (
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
  const { t } = useI18n();
  return (
    <section className="section" style={{ paddingTop: 0 }} aria-labelledby="cta-title">
      <div className="container">
        <Reveal direction="zoom" className="cta-band">
          <div>
            <h2 id="cta-title">{t.cta.title}</h2>
            <p>{t.cta.text}</p>
            <div className="cta-band__actions">
              <ButtonLink to="/report-lost" arrow>{t.nav.lost}</ButtonLink>
              <ButtonLink to="/report-found" variant="green" arrow>{t.nav.found}</ButtonLink>
            </div>
          </div>
          <SpecimenCard className="cta-band__art" />
        </Reveal>
      </div>
    </section>
  );
}
