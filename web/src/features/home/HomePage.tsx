import { useEffect } from 'react';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import { DocumentTypes, Faq, FinalCta, Impact, PointsPreview, PrivacyBand, TrustStrip } from './Sections';

export function HomePage() {
  useEffect(() => { document.title = 'Rangisha: lost and found documents in Rwanda'; }, []);
  return (
    <>
      <Hero />
      <TrustStrip />
      <HowItWorks />
      <DocumentTypes />
      <PrivacyBand />
      <Impact />
      <PointsPreview />
      <Faq />
      <FinalCta />
    </>
  );
}
