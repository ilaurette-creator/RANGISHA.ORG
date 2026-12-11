import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/endpoints';
import type { FoundSubmissionSummary, LostReportSummary, RecoverySummary } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Empty, Loading } from '@/components/ui/States';
import { formatDate, formatRange } from '@/lib/format';
import { districtName, docType } from '@/lib/reference';
import { FOUND_STATUS, LOST_STATUS, RECOVERY_STATUS } from '@/lib/status';
import { Reveal } from '@/motion/Reveal';
import { PageBand } from '@/features/shared/PageBand';
import { RecoveryForm } from './RecoveryForm';

const ACTIVE_RECOVERY = ['SUBMITTED', 'UNDER_REVIEW'];

export function MyRangishaPage() {
  const { user, signOut } = useAuth();
  const [tab, setTab] = useState<'lost' | 'found'>('lost');
  const lost = useQuery({
    queryKey: ['me', 'lost'], queryFn: api.myLostReports,
    // Poll gently while a reviewer is working on a recovery request.
    refetchInterval: (q) => (q.state.data?.some((l) => l.recovery && ACTIVE_RECOVERY.includes(l.recovery.status)) ? 4000 : false),
  });
  const found = useQuery({ queryKey: ['me', 'found'], queryFn: api.myFoundSubmissions });
  const news = lost.data?.filter((l) => l.status === 'POSSIBLE_MATCH' && !l.recovery).length ?? 0;

  return (
    <>
      <PageBand eyebrow="My Rangisha" title="Your reports"
                lead={<>Signed in as <strong>{user?.phoneMasked}</strong>. Only you can see this page.</>} />
      <div className="container page">
        {news > 0 && (
          <Reveal className="news">
            <span className="news__icon"><Icon name="sparkle" size={22} /></span>
            <div><strong>Good news!</strong> A reviewer has confirmed a possible match for {news === 1 ? 'one of your reports' : `${news} of your reports`}.</div>
          </Reveal>
        )}
        <div className="account-bar">
          <div className="tabs" role="tablist" aria-label="Your reports">
            <button role="tab" aria-selected={tab === 'lost'} onClick={() => setTab('lost')}>
              Lost ({lost.data?.length ?? '…'})
            </button>
            <button role="tab" className="tabs__found" aria-selected={tab === 'found'} onClick={() => setTab('found')}>
              Found ({found.data?.length ?? '…'})
            </button>
          </div>
          <div className="account-bar__actions">
            <ButtonLink to={tab === 'lost' ? '/report-lost' : '/report-found'} size="sm" variant={tab === 'lost' ? 'primary' : 'green'}>
              {tab === 'lost' ? 'Report a loss' : 'Hand in a find'}
            </ButtonLink>
            <Button size="sm" variant="ghost" onClick={signOut}><Icon name="logout" size={18} /> Sign out</Button>
          </div>
        </div>

        <div role="tabpanel" key={tab} className="report-list">
          {tab === 'lost' && (lost.isLoading ? <Loading /> : lost.error ? <Alert tone="bad">{lost.error.message}</Alert>
            : lost.data?.length ? lost.data.map((r, i) => <Reveal key={r.id} delay={i * 80}><LostCard report={r} /></Reveal>)
            : <Empty title="No lost reports">If you lose a document, report it here and we will look for it every day.</Empty>)}
          {tab === 'found' && (found.isLoading ? <Loading /> : found.error ? <Alert tone="bad">{found.error.message}</Alert>
            : found.data?.length ? found.data.map((f, i) => <Reveal key={f.id} delay={i * 80}><FoundCard sub={f} /></Reveal>)
            : <Empty title="Nothing handed in yet">Found a document? Hand it in and help someone get it back.</Empty>)}
        </div>
      </div>
    </>
  );
}

function StatusBadge({ tone, label }: { tone: string; label: string }) {
  return <span className={`badge badge--${tone}`}>{label}</span>;
}

function LostCard({ report }: { report: LostReportSummary }) {
  const info = docType(report.documentType);
  const [claiming, setClaiming] = useState(false);
  const qc = useQueryClient();
  const close = useMutation({ mutationFn: () => api.closeLostReport(report.id), onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }) });
  const st = LOST_STATUS[report.status];
  return (
    <article className={`card report${report.status === 'POSSIBLE_MATCH' ? ' report--match' : ''}`}>
      <header className="report__head">
        <span className="report__icon"><Icon name={info.icon} size={24} /></span>
        <div className="report__title">
          <h3>{info.name}{report.numberMasked && <span className="mono muted"> {report.numberMasked}</span>}</h3>
          <span className="small muted">Ref. <span className="mono">{report.reference}</span> · Lost {formatRange(report.lostFrom, report.lostTo)}{report.districtId ? `, ${districtName(report.districtId)}` : ''}</span>
        </div>
        <StatusBadge {...st} />
      </header>

      {report.match && !report.recovery && report.status === 'POSSIBLE_MATCH' && (
        <div className="match">
          <div className="match__body">
            <h4><Icon name="sparkle" size={18} /> A document that may be yours was found</h4>
            <p>Handed in on {formatDate(report.match.foundOn)}. It is kept safely at <strong>{report.match.collectionPoint.name}</strong>.</p>
            <p className="small muted">To protect owners, we don&apos;t show details or photos here. Prove it is yours and a reviewer will check.</p>
          </div>
          {!claiming && <Button onClick={() => setClaiming(true)} arrow>Request it back</Button>}
        </div>
      )}
      {claiming && report.match && !report.recovery && <RecoveryForm report={report} onCancel={() => setClaiming(false)} />}
      {report.recovery && <RecoveryStatusView r={report.recovery} />}

      {report.status === 'OPEN' && (
        <footer className="report__foot">
          <span className="small muted"><Icon name="clock" size={15} /> Searching every day · active until {formatDate(report.expiresAt)}</span>
          <Button size="sm" variant="ghost" loading={close.isPending} onClick={() => close.mutate()}>I found it myself: close report</Button>
        </footer>
      )}
    </article>
  );
}

function RecoveryStatusView({ r }: { r: RecoverySummary }) {
  const order = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'COMPLETED'];
  const idx = order.indexOf(r.status);
  const labels = ['Request sent', 'Reviewer is verifying', 'Approved: collect it', 'Collected'];
  return (
    <div className="recovery">
      <div className="recovery__head">
        <h4>Recovery request <span className="mono muted small">{r.reference}</span></h4>
        <StatusBadge {...RECOVERY_STATUS[r.status]} />
      </div>
      {idx >= 0 && (
        <ol className="timeline">
          {labels.map((l, i) => (
            <li key={l} className={`timeline__item${i < idx || r.status === 'COMPLETED' ? ' timeline__item--done' : i === idx ? ' timeline__item--current' : ''}`}>
              <span className="timeline__dot">{(i < idx || r.status === 'COMPLETED') && <Icon name="check" size={13} strokeWidth={3} />}</span>
              <span className="timeline__title">{l}</span>
            </li>
          ))}
        </ol>
      )}
      {r.status === 'APPROVED' && r.pickup && (
        <Alert tone="good" title="Your document is ready to collect">
          Go to <strong>{r.pickup.collectionPoint.name}</strong> ({r.pickup.collectionPoint.address}, {r.pickup.collectionPoint.hours}) before {formatDate(r.pickup.expiresAt)}.
          Bring an identity document if you have one. Your pickup code was sent by SMS to {r.pickup.codeSentTo}: only show it to the officer at the counter.
        </Alert>
      )}
      {r.status === 'INFO_REQUESTED' && <Alert tone="warn" title="The reviewer needs more information">{r.message}</Alert>}
      {r.status === 'REJECTED' && <Alert tone="bad" title="Not approved">{r.message ?? 'The answers did not match the document.'}</Alert>}
    </div>
  );
}

function FoundCard({ sub }: { sub: FoundSubmissionSummary }) {
  const info = docType(sub.documentType);
  const order = ['SUBMITTED', 'UNDER_REVIEW', 'AVAILABLE', 'MATCHED', 'RETURNED'];
  const idx = sub.status === 'RECOVERY_REQUESTED' ? 3 : order.indexOf(sub.status);
  const labels = ['Reported', 'Photos being checked', 'Looking for the owner', 'Owner found', 'Returned'];
  return (
    <article className="card report">
      <header className="report__head">
        <span className="report__icon report__icon--green"><Icon name={info.icon} size={24} /></span>
        <div className="report__title">
          <h3>{info.name}</h3>
          <span className="small muted">Ref. <span className="mono">{sub.reference}</span> · Found {formatDate(sub.foundOn)}, {districtName(sub.districtId)}</span>
        </div>
        <StatusBadge {...FOUND_STATUS[sub.status]} />
      </header>
      {idx >= 0 && (
        <ol className="timeline timeline--row">
          {labels.map((l, i) => (
            <li key={l} className={`timeline__item${i < idx || sub.status === 'RETURNED' ? ' timeline__item--done' : i === idx ? ' timeline__item--current' : ''}`}>
              <span className="timeline__dot">{(i < idx || sub.status === 'RETURNED') && <Icon name="check" size={13} strokeWidth={3} />}</span>
              <span className="timeline__title">{l}</span>
            </li>
          ))}
        </ol>
      )}
      <footer className="report__foot">
        <span className="small muted"><Icon name="building" size={15} /> {sub.handedIn ? 'Handed in at' : 'Hand it in at'} {sub.collectionPoint.name}</span>
        {!sub.handedIn && <span className="badge badge--warn">Not handed in yet</span>}
      </footer>
    </article>
  );
}
