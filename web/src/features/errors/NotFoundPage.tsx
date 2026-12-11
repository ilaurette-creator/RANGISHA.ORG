import { ButtonLink } from '@/components/ui/Button';
import { SearchArt } from '@/illustrations/SmallArt';

export function NotFoundPage() {
  return (
    <div className="container page narrow center success">
      <SearchArt className="notfound-art" />
      <h1 className="page-title">This page got lost too</h1>
      <p className="lead">We couldn&apos;t find the page you were looking for.</p>
      <div className="hero__ctas" style={{ justifyContent: 'center' }}><ButtonLink to="/" arrow>Go to the home page</ButtonLink></div>
    </div>
  );
}
