import { useEffect, type ReactNode } from 'react';
import { Reveal } from '@/motion/Reveal';

export function PageBand({ eyebrow, title, lead, art, center }: { eyebrow: string; title: string; lead?: ReactNode; art?: ReactNode; center?: boolean }) {
  useEffect(() => { document.title = `${title} · Rangisha`; }, [title]);
  return (
    <div className="page-band">
      <div className={`container page-head${center ? ' page-head--center' : ''}`}>
        <Reveal><span className="eyebrow">{eyebrow}</span></Reveal>
        <Reveal delay={70}><h1 className="page-title">{title}</h1></Reveal>
        {lead && <Reveal delay={130}><p className="lead">{lead}</p></Reveal>}
      </div>
      {art && <div className="page-band__art" aria-hidden="true">{art}</div>}
    </div>
  );
}
