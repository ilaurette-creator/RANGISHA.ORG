import { PrivacyArt } from '@/illustrations/PrivacyArt';
import { Reveal } from '@/motion/Reveal';
import { PageBand } from '@/features/shared/PageBand';

const RETENTION: [string, string][] = [
  ['Photos of a document that was returned', '30 days after the return'],
  ['Photos of a rejected submission', '7 days'],
  ['Documents nobody claims', '90 days on Rangisha, then sent to the office that issued them; photos deleted 30 days later'],
  ['Your lost report', 'Active for 6 months (you can renew it); details deleted 30 days after it closes'],
  ['Answers you give to prove ownership', '30 days after the case closes'],
  ['Your account', 'Deleted after 2 years without use, after an SMS warning'],
  ['Activity records (who did what, never document details)', '5 years, for accountability'],
  ['Backups', 'Deleted data disappears from backups within 35 days'],
];

export function PrivacyPage() {
  return (
    <>
      <PageBand eyebrow="Privacy notice" title="How Rangisha protects your data" art={<PrivacyArt />}
                lead="Summary of the privacy notice (version 2026-12). Rangisha follows Rwanda's law on the protection of personal data and privacy." />
      <div className="container page narrow prose">
        <Reveal as="section">
          <h2>What we collect</h2>
          <ul>
            <li><strong>Your phone number</strong>, to sign you in and send you updates by SMS.</li>
            <li><strong>Details of the document</strong>: its type, the name on it, and optionally its number and the date of birth.</li>
            <li><strong>Photos</strong> of documents that finders hand in.</li>
            <li><strong>When and where</strong> a document was lost or found, at district level.</li>
          </ul>
        </Reveal>
        <Reveal as="section">
          <h2>How we protect it</h2>
          <ul>
            <li>Everything is stored in a data centre in Rwanda.</li>
            <li>Numbers and dates of birth are kept as one-way secure codes for matching, plus an encrypted copy that only trained reviewers can open.</li>
            <li>Photos are scanned for viruses, cleaned of hidden data such as GPS location, and kept in private storage. A reviewer can open one for 60 seconds, must give a reason, and every view is recorded.</li>
            <li>Nothing about you or your document is ever shown publicly. Finders and owners never see each other&apos;s details.</li>
            <li>We never sell or share your data for advertising.</li>
          </ul>
        </Reveal>
        <Reveal as="section" id="retention">
          <h2>How long we keep it</h2>
          <table className="table">
            <thead><tr><th scope="col">Data</th><th scope="col">Kept for</th></tr></thead>
            <tbody>{RETENTION.map(([a, b]) => <tr key={a}><td>{a}</td><td>{b}</td></tr>)}</tbody>
          </table>
        </Reveal>
        <Reveal as="section">
          <h2>Your rights</h2>
          <p>You can ask to see, correct or delete your data, and you can close your reports at any time from My Rangisha. You can also complain to the National Cyber Security Authority (NCSA), which supervises personal data protection in Rwanda.</p>
        </Reveal>
      </div>
    </>
  );
}
