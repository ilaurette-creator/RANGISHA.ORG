import { ButtonLink } from '@/components/ui/Button';
import { SearchArt } from '@/illustrations/SmallArt';
import { useI18n } from '@/i18n/I18nProvider';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="container page narrow center success">
      <SearchArt className="notfound-art" />
      <h1 className="page-title">{t.notFound.title}</h1>
      <p className="lead">{t.notFound.lead}</p>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}><ButtonLink to="/" arrow>{t.notFound.home}</ButtonLink></div>
    </div>
  );
}
