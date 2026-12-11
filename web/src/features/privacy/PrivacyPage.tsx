import { PrivacyArt } from '@/illustrations/PrivacyArt';
import { Reveal } from '@/motion/Reveal';
import { PageBand } from '@/features/shared/PageBand';
import { useI18n } from '@/i18n/I18nProvider';

export function PrivacyPage() {
  const { t } = useI18n();
  const P = t.privacy;
  return (
    <>
      <PageBand eyebrow={P.eyebrow} title={P.title} art={<PrivacyArt />} lead={P.lead} />
      <div className="container page narrow prose">
        <Reveal as="section">
          <h2>{P.collectTitle}</h2>
          <ul>{P.collect.map((item, i) => <li key={i}>{item}</li>)}</ul>
        </Reveal>
        <Reveal as="section">
          <h2>{P.protectTitle}</h2>
          <ul>{P.protect.map((item) => <li key={item}>{item}</li>)}</ul>
        </Reveal>
        <Reveal as="section" id="retention">
          <h2>{P.keepTitle}</h2>
          <table className="table">
            <thead><tr><th scope="col">{P.colData}</th><th scope="col">{P.colKept}</th></tr></thead>
            <tbody>{P.retention.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
          </table>
        </Reveal>
        <Reveal as="section">
          <h2>{P.rightsTitle}</h2>
          <p>{P.rights}</p>
        </Reveal>
      </div>
    </>
  );
}
