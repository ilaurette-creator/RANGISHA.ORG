import { useRef } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { HillsBack, HillsFront, HillsMid } from '@/illustrations/Hills';
import { PhoneArt } from '@/illustrations/Phone';
import { SpecimenCard } from '@/illustrations/SpecimenCard';
import { Sun } from '@/illustrations/Sun';
import { useScrollFrame } from '@/motion/hooks';
import { Reveal } from '@/motion/Reveal';

/** The hills move at different speeds as you scroll (parallax), and the art floats. */
export function Hero() {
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
          <Reveal><span className="eyebrow">Free · Private · Nationwide</span></Reveal>
          <Reveal delay={80}>
            <h1 id="hero-title">Lost your ID? <br />Found someone&apos;s? <span className="highlight">Rangisha</span> brings it home.</h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="lead">Report a lost document or hand in one you found. Trained reviewers check every match, and documents
              are returned safely at partner police stations and sector offices.</p>
          </Reveal>
          <Reveal delay={240} className="hero__ctas">
            <ButtonLink to="/report-lost" arrow><Icon name="search" size={19} /> I lost a document</ButtonLink>
            <ButtonLink to="/report-found" variant="green" arrow><Icon name="heartHand" size={19} /> I found a document</ButtonLink>
          </Reveal>
          <Reveal delay={320} className="hero__meta">
            <span><Icon name="lock" size={18} /> Your details are never public</span>
            <span><Icon name="phone" size={18} /> Works with MTN and Airtel</span>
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
          <div className="art-bubble"><strong>SMS · Rangisha</strong>A document that may be yours has been found. Sign in to Rangisha to continue.</div>
        </div>
      </div>
    </section>
  );
}
