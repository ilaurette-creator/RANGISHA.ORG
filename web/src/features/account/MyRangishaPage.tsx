import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/endpoints';
import type { FoundSubmissionSummary, LostReportSummary, RecoverySummary } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { Alert } from '@/components/ui/Alert';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Empty, Loading } from '@/components/ui/States';
import { useI18n } from '@/i18n/I18nProvider';
import { districtName, docType } from '@/lib/reference';
import { FOUND_STATUS, LOST_STATUS, RECOVERY_STATUS, type Tone } from '@/lib/status';
import { Reveal } from '@/motion/Reveal';
import { PageBand } from '@/features/shared/PageBand';
import { RecoveryForm } from './RecoveryForm';

const ACTIVE_RECOVERY = ['SUBMITTED', 'UNDER_REVIEW'];

export function MyRangishaPage() {
  const { user, signOut } = useAuth();
  const { t, errorText } = useI18n();
  const M = t.my;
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
      <PageBand eyebrow={M.eyebrow} title={M.title} lead={M.signedInAs(user?.phoneMasked ?? '')} />
      <div className="container page">
        {news > 0 && (
          <Reveal className="news">
            <span className="news__icon"><Icon name="sparkle" size={22} /></span>
            <div>{M.news(news)}</div>
          </Reveal>
        )}
        <div className="account-bar">
          <div className="tabs" role="tablist" aria-label={M.tabs}>
            <button role="tab" aria-selected={tab === 'lost'} onClick={() => setTab('lost')}>
              {M.tabLost(String(lost.data?.length ?? '…'))}
            </button>
            <button role="tab" className="tabs__found" aria-selected={tab === 'found'} onClick={() => setTab('found')}>
              {M.tabFound(String(found.data?.length ?? '…'))}
            </button>
          </div>
          <div className="account-bar__actions">
            <ButtonLink to={tab === 'lost' ? '/report-lost' : '/report-found'} size="sm" variant={tab === 'lost' ? 'primary' : 'green'}>
              {tab === 'lost' ? M.reportLoss : M.handInFind}
            </ButtonLink>
            <Button size="sm" variant="ghost" onClick={signOut}><Icon name="logout" size={18} /> {M.signOut}</Button>
          </div>
        </div>

        <div role="tabpanel" key={tab} className="report-list">
          {tab === 'lost' && (lost.isLoading ? <Loading /> : lost.error ? <Alert tone="bad">{errorText(lost.error)}</Alert>
            : lost.data?.length ? lost.data.map((r, i) => <Reveal key={r.id} delay={i * 80}><LostCard report={r} /></Reveal>)
            : <Empty title={M.emptyLostTitle}>{M.emptyLost}</Empty>)}
          {tab === 'found' && (found.isLoading ? <Loading /> : found.error ? <Alert tone="bad">{errorText(found.error)}</Alert>
            : found.data?.length ? found.data.map((f, i) => <Reveal key={f.id} delay={i * 80}><FoundCard sub={f} /></Reveal>)
            : <Empty title={M.emptyFoundTitle}>{M.emptyFound}</Empty>)}
        </div>
      </div>
    </>
  );
}

function StatusBadge({ tone, label }: { tone: Tone; label: string }) {
  return <span className={`badge badge--${tone}`}>{label}</span>;
}

function LostCard({ report }: { report: LostReportSummary }) {
  const { t, formatDate, formatRange } = useI18n();
  const M = t.my;
  const info = docType(report.documentType);
  const [claiming, setClaiming] = useState(false);
  const qc = useQueryClient();
  const close = useMutation({ mutationFn: () => api.closeLostReport(report.id), onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }) });
  const st = { tone: LOST_STATUS[report.status], label: t.status.lost[report.status] };
  return (
    <article className={`card report${report.status === 'POSSIBLE_MATCH' ? ' report--match' : ''}`}>
      <header className="report__head">
        <span className="report__icon"><Icon name={info.icon} size={24} /></span>
        <div className="report__title">
          <h3>{t.docs[info.code].name}{report.numberMasked && <span className="mono muted"> {report.numberMasked}</span>}</h3>
          <span className="small muted">{t.common.ref} <span className="mono">{report.reference}</span> · {M.lostOn(formatRange(report.lostFrom, report.lostTo))}{report.districtId ? `, ${districtName(report.districtId)}` : ''}</span>
        </div>
        <StatusBadge {...st} />
      </header>

      {report.match && !report.recovery && report.status === 'POSSIBLE_MATCH' && (
        <div className="match">
          <div className="match__body">
            <h4><Icon name="sparkle" size={18} /> {M.matchTitle}</h4>
            <p>{M.matchText(formatDate(report.match.foundOn), report.match.collectionPoint.name)}</p>
            <p className="small muted">{M.matchPrivacy}</p>
          </div>
          {!claiming && <Button onClick={() => setClaiming(true)} arrow>{M.requestBack}</Button>}
        </div>
      )}
      {claiming && report.match && !report.recovery && <RecoveryForm report={report} onCancel={() => setClaiming(false)} />}
      {report.recovery && <RecoveryStatusView r={report.recovery} />}

      {report.status === 'OPEN' && (
        <footer className="report__foot">
          <span className="small muted"><Icon name="clock" size={15} /> {M.searching(formatDate(report.expiresAt))}</span>
          <Button size="sm" variant="ghost" loading={close.isPending} onClick={() => close.mutate()}>{M.close}</Button>
        </footer>
      )}
    </article>
  );
}

function RecoveryStatusView({ r }: { r: RecoverySummary }) {
  const order = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'COMPLETED'];
  const idx = order.indexOf(r.status);
  const { t, formatDate } = useI18n();
  const M = t.my;
  const labels = M.recoverySteps;
  return (
    <div className="recovery">
      <div className="recovery__head">
        <h4>{M.recoveryTitle} <span className="mono muted small">{r.reference}</span></h4>
        <StatusBadge tone={RECOVERY_STATUS[r.status]} label={t.status.recovery[r.status]} />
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
        <Alert tone="good" title={M.readyTitle}>
          {M.ready({ ...r.pickup.collectionPoint, until: formatDate(r.pickup.expiresAt), phone: r.pickup.codeSentTo })}
        </Alert>
      )}
      {r.status === 'INFO_REQUESTED' && <Alert tone="warn" title={M.infoTitle}>{r.message}</Alert>}
      {r.status === 'REJECTED' && <Alert tone="bad" title={M.rejectedTitle}>{r.message ?? M.rejected}</Alert>}
    </div>
  );
}

function FoundCard({ sub }: { sub: FoundSubmissionSummary }) {
  const { t, formatDate } = useI18n();
  const M = t.my;
  const info = docType(sub.documentType);
  const order = ['SUBMITTED', 'UNDER_REVIEW', 'AVAILABLE', 'MATCHED', 'RETURNED'];
  const idx = sub.status === 'RECOVERY_REQUESTED' ? 3 : order.indexOf(sub.status);
  const labels = M.foundSteps;
  return (
    <article className="card report">
      <header className="report__head">
        <span className="report__icon report__icon--green"><Icon name={info.icon} size={24} /></span>
        <div className="report__title">
          <h3>{t.docs[info.code].name}</h3>
          <span className="small muted">{t.common.ref} <span className="mono">{sub.reference}</span> · {M.foundOn(formatDate(sub.foundOn), districtName(sub.districtId))}</span>
        </div>
        <StatusBadge tone={FOUND_STATUS[sub.status]} label={t.status.found[sub.status]} />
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
        <span className="small muted"><Icon name="building" size={15} /> {sub.handedIn ? M.handedInAt(sub.collectionPoint.name) : M.handInAt(sub.collectionPoint.name)}</span>
        {!sub.handedIn && <span className="badge badge--warn">{M.notHandedIn}</span>}
      </footer>
    </article>
  );
}
