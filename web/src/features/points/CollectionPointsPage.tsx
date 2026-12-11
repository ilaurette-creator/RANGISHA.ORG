import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/endpoints';
import { Icon } from '@/components/ui/Icon';
import { Empty, Loading } from '@/components/ui/States';
import { StationArt } from '@/illustrations/StationArt';
import { DISTRICTS, PROVINCES, districtName } from '@/lib/reference';
import { Reveal } from '@/motion/Reveal';
import { PageBand } from '@/features/shared/PageBand';
import { useI18n } from '@/i18n/I18nProvider';

export function CollectionPointsPage() {
  const { t } = useI18n();
  const P = t.points;
  const [province, setProvince] = useState(0);
  const [query, setQuery] = useState('');
  const { data, isLoading } = useQuery({ queryKey: ['points', 0], queryFn: () => api.collectionPoints() });
  const q = query.trim().toLowerCase();
  const list = (data ?? []).filter((p) => {
    const d = DISTRICTS.find((x) => x.id === p.districtId);
    return (!province || d?.provinceId === province)
      && (!q || p.name.toLowerCase().includes(q) || (d?.name.toLowerCase().includes(q) ?? false) || p.address.toLowerCase().includes(q));
  });
  return (
    <>
      <PageBand eyebrow={P.eyebrow} title={P.title} art={<StationArt />} lead={P.lead} />
      <div className="container page">
        <div className="filters">
          <label className="search">
            <Icon name="search" />
            <span className="sr-only">{P.search}</span>
            <input className="input" placeholder={P.search} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="chips" role="group" aria-label={P.province}>
            {[{ id: 0 }, ...PROVINCES].map((p) => (
              <button key={p.id} className="chip" aria-pressed={province === p.id} onClick={() => setProvince(p.id)}>{t.provinces[p.id]}</button>
            ))}
          </div>
        </div>
        {import.meta.env.VITE_USE_MOCK_API !== 'false' && <p className="demo-note" style={{ marginBottom: 16 }}><Icon name="info" size={16} /> {P.demo}</p>}
        {isLoading ? <Loading /> : list.length ? (
          <ul className="points-grid">
            {list.map((p, i) => (
              <Reveal as="li" key={p.id} delay={(i % 3) * 70} className="card card--lift point-card">
                <span className={`point-row__icon${p.type === 'POLICE_STATION' ? ' point-row__icon--blue' : ''}`}>
                  <Icon name={p.type === 'POLICE_STATION' ? 'building' : 'landmark'} />
                </span>
                <h3>{p.name}</h3>
                <span className="badge badge--neutral">{t.pointType[p.type]}</span>
                <p className="small"><Icon name="pin" size={15} /> {p.address}, {districtName(p.districtId)}</p>
                <p className="small"><Icon name="clock" size={15} /> {p.hours}</p>
              </Reveal>
            ))}
          </ul>
        ) : <Empty title={P.emptyTitle}>{P.empty}</Empty>}
      </div>
    </>
  );
}
