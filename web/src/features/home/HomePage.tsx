import { useEffect } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { Hero } from './Hero';
import { HowItWorks } from './HowItWorks';
import { DocumentTypes, Faq, FinalCta, Impact, PointsPreview, PrivacyBand, TrustStrip } from './Sections';

export function HomePage() {
  const { t } = useI18n();
  useEffect(() => { document.title = t.meta.title; }, [t]);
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
