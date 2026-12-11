import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useScrollProgress } from '@/motion/hooks';
import { Reveal } from '@/motion/Reveal';
import { useInView } from '@/motion/hooks';
import { ButtonLink } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';

export function HowItWorks() {
  const { t } = useI18n();
  const h = t.how;
  const [track, setTrack] = useState<'lost' | 'found'>('lost');
  const journey = useScrollProgress<HTMLOListElement>();
  const steps = track === 'lost' ? h.lost : h.found;
  return (
    <section className="section" id="how-it-works" aria-labelledby="how-title">
      <div className="container how">
        <div className="how__intro">
          <Reveal><span className="eyebrow">{h.eyebrow}</span></Reveal>
          <Reveal delay={80}><h2 id="how-title">{h.title}</h2></Reveal>
          <Reveal delay={140}><p className="lead">{h.lead}</p></Reveal>
          <Reveal delay={200}>
            <div className="tabs" role="tablist" aria-label={h.tabs}>
              <button role="tab" aria-selected={track === 'lost'} aria-controls="journey" onClick={() => setTrack('lost')}>{h.tabLost}</button>
              <button role="tab" className="tabs__found" aria-selected={track === 'found'} aria-controls="journey" onClick={() => setTrack('found')}>{h.tabFound}</button>
            </div>
          </Reveal>
          <Reveal delay={260}>
            <ButtonLink to={track === 'lost' ? '/report-lost' : '/report-found'} variant={track === 'lost' ? 'primary' : 'green'} arrow>
              {track === 'lost' ? h.ctaLost : h.ctaFound}
            </ButtonLink>
          </Reveal>
        </div>

        <ol id="journey" role="tabpanel" ref={journey} key={track} className={`journey journey--${track}`}>
          <span className="journey__track" aria-hidden="true" />
          <span className="journey__fill" aria-hidden="true" />
          {steps.map((s, i) => <Step key={s.title} index={i} srLabel={h.stepSr(i + 1)} {...s} />)}
        </ol>
      </div>
    </section>
  );
}

function Step({ index, title, text, note, srLabel }: { index: number; title: string; text: string; note?: string; srLabel: string }) {
  const [ref, visible] = useInView<HTMLLIElement>({ rootMargin: '0px 0px -30% 0px', threshold: 0.2 });
  return (
    <li ref={ref} className={`step reveal${visible ? ' is-visible' : ''}`}>
      <span className="step__num" aria-hidden="true">{index + 1}</span>
      <h3><span className="sr-only">{srLabel}</span>{title}</h3>
      <p>{text}</p>
      {note && <p className="step__note"><Icon name="lock" size={16} /> {note}</p>}
    </li>
  );
}
