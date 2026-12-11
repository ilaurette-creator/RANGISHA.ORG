import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useScrollProgress } from '@/motion/hooks';
import { Reveal } from '@/motion/Reveal';
import { useInView } from '@/motion/hooks';
import { ButtonLink } from '@/components/ui/Button';

const LOST = [
  { title: 'Sign in with your phone', text: 'Enter your MTN or Airtel number and the code we send by SMS. No password to remember.' },
  { title: 'Describe what you lost', text: 'The type of document, the name on it and roughly when and where you lost it.', note: 'The number is turned into a secure code. Nobody can read it back from Rangisha.' },
  { title: 'We search for you, every day', text: 'Each new find is compared with your report. A trained reviewer checks every possible match by hand.' },
  { title: 'Prove it is yours', text: 'You get an SMS. Answer a few questions only the owner would know, and a second reviewer approves.' },
  { title: 'Collect it with your pickup code', text: 'Go to the police station or sector office named in your SMS, show the code and an ID check. Done.' },
];
const FOUND = [
  { title: 'Sign in with your phone', text: 'Only a phone number and an SMS code: it takes a minute.' },
  { title: 'Tell us what you found', text: 'The type of document, the name on it, and where and when you found it.' },
  { title: 'Add two photos', text: 'Front and back. They are checked for viruses, stripped of location data and stored privately.', note: 'Only trained reviewers can see the photos, for 60 seconds at a time.' },
  { title: 'Hand it in nearby', text: 'Drop it at the police station or sector office you chose. They log it in safe custody.' },
  { title: 'The owner gets it back', text: 'We tell you when it is returned. Thank you: you just saved someone weeks of paperwork.' },
];

export function HowItWorks() {
  const [track, setTrack] = useState<'lost' | 'found'>('lost');
  const journey = useScrollProgress<HTMLOListElement>();
  const steps = track === 'lost' ? LOST : FOUND;
  return (
    <section className="section" id="how-it-works" aria-labelledby="how-title">
      <div className="container how">
        <div className="how__intro">
          <Reveal><span className="eyebrow">How it works</span></Reveal>
          <Reveal delay={80}><h2 id="how-title">Five simple steps, whichever side you are on</h2></Reveal>
          <Reveal delay={140}><p className="lead">Rangisha stays between the owner and the finder, so nobody has to share a phone number or meet a stranger.</p></Reveal>
          <Reveal delay={200}>
            <div className="tabs" role="tablist" aria-label="Choose your situation">
              <button role="tab" aria-selected={track === 'lost'} aria-controls="journey" onClick={() => setTrack('lost')}>I lost a document</button>
              <button role="tab" className="tabs__found" aria-selected={track === 'found'} aria-controls="journey" onClick={() => setTrack('found')}>I found one</button>
            </div>
          </Reveal>
          <Reveal delay={260}>
            <ButtonLink to={track === 'lost' ? '/report-lost' : '/report-found'} variant={track === 'lost' ? 'primary' : 'green'} arrow>
              {track === 'lost' ? 'Report a lost document' : 'Hand in a found document'}
            </ButtonLink>
          </Reveal>
        </div>

        <ol id="journey" role="tabpanel" ref={journey} key={track} className={`journey journey--${track}`}>
          <span className="journey__track" aria-hidden="true" />
          <span className="journey__fill" aria-hidden="true" />
          {steps.map((s, i) => <Step key={s.title} index={i} {...s} />)}
        </ol>
      </div>
    </section>
  );
}

function Step({ index, title, text, note }: { index: number; title: string; text: string; note?: string }) {
  const [ref, visible] = useInView<HTMLLIElement>({ rootMargin: '0px 0px -30% 0px', threshold: 0.2 });
  return (
    <li ref={ref} className={`step reveal${visible ? ' is-visible' : ''}`}>
      <span className="step__num" aria-hidden="true">{index + 1}</span>
      <h3><span className="sr-only">Step {index + 1}: </span>{title}</h3>
      <p>{text}</p>
      {note && <p className="step__note"><Icon name="lock" size={16} /> {note}</p>}
    </li>
  );
}
