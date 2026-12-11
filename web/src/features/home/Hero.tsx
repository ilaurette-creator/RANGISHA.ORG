import { useRef } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { HillsBack, HillsFront, HillsMid } from '@/illustrations/Hills';
import { PhoneArt } from '@/illustrations/Phone';
import { SpecimenCard } from '@/illustrations/SpecimenCard';
import { Sun } from '@/illustrations/Sun';
import { useScrollFrame } from '@/motion/hooks';
import { Reveal } from '@/motion/Reveal';
import { useI18n } from '@/i18n/I18nProvider';

/** The hills move at different speeds as you scroll (parallax), and the art floats. */
export function Hero() {
  const { t } = useI18n();
  const h = t.hero;
  const back = useRef<HTMLDivElement>(null);
  const mid = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const sun = useRef<HTMLDivElement>(null);
  useScrollFrame((y) => {
    if (y > 1200) return;                                  // hero is off screen: do nothing
    back.current?.style.setProperty('transform', `translate3d(0, ${y * 0.18}px, 0)`);
    mid.current?.style.setProperty('transform', `translate3d(0, ${y * 0.09}px, 0)`);
    art.current?.style.setProperty('transform', `translate3d(0, ${y * -0.06}px, 0)`);
    sun.current?.style.setProperty('transform', `translate3d(0, ${y * 0.3}px, 0)`);
  });

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__sky" aria-hidden="true">
        <div ref={sun}><Sun className="hero__sun" rayClassName="hero__sun-rays" /></div>
      </div>
      <div className="hero__hills" aria-hidden="true">
        <div className="hero__layer" ref={back} style={{ bottom: 70 }}><HillsBack /></div>
        <div className="hero__layer" ref={mid} style={{ bottom: 26 }}><HillsMid /></div>
        <div style={{ position: 'relative' }}><HillsFront /></div>
      </div>

      <div className="container hero__inner">
        <div>
          <Reveal><span className="eyebrow">{h.eyebrow}</span></Reveal>
          <Reveal delay={80}>
            <h1 id="hero-title">{h.title}</h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="lead">{h.lead}</p>
          </Reveal>
          <Reveal delay={240} className="hero__ctas">
            <ButtonLink to="/report-lost" arrow><Icon name="search" size={19} /> {t.nav.lost}</ButtonLink>
            <ButtonLink to="/report-found" variant="green" arrow><Icon name="heartHand" size={19} /> {t.nav.found}</ButtonLink>
          </Reveal>
          <Reveal delay={320} className="hero__meta">
            <span><Icon name="lock" size={18} /> {h.private}</span>
            <span><Icon name="phone" size={18} /> {h.operators}</span>
          </Reveal>
        </div>

        <div className="hero__art" ref={art} aria-hidden="true">
          <PhoneArt className="art-phone" />
          <SpecimenCard className="art-card" />
          <SpecimenCard className="art-card art-card--2" variant="green" />
          <div className="art-pin">
            <svg viewBox="0 0 56 70"><path d="M28 68S6 42 6 26a22 22 0 0 1 44 0c0 16-22 42-22 42z" fill="#1e6b43" /><circle cx="28" cy="26" r="9" fill="#fad201" /></svg>
            <span className="art-pin__ping" />
          </div>
          <div className="art-bubble"><strong>{h.smsTitle}</strong>{h.sms}</div>
        </div>
      </div>
    </section>
  );
}
