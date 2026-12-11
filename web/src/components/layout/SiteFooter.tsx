import { Link } from 'react-router-dom';
import { LogoMark } from '@/illustrations/Logo';
import { useI18n } from '@/i18n/I18nProvider';

export function SiteFooter() {
  const { t } = useI18n();
  const f = t.footer;
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__about">
            <Link to="/" className="brand"><LogoMark /> Rangisha</Link>
            <p className="small">{f.about}</p>
          </div>
          <div>
            <h4>{f.help}</h4>
            <ul>
              <li><Link to="/report-lost">{f.reportLost}</Link></li>
              <li><Link to="/report-found">{f.handIn}</Link></li>
              <li><Link to="/my">{f.track}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{f.findUs}</h4>
            <ul>
              <li><Link to="/collection-points">{f.points}</Link></li>
              <li><Link to="/#faq">{f.faq}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{f.data}</h4>
            <ul>
              <li><Link to="/privacy">{f.privacy}</Link></li>
              <li><Link to="/privacy#retention">{f.retention}</Link></li>
            </ul>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span>{f.copyright(new Date().getFullYear())}</span>
          <span>{f.neverPay}</span>
        </div>
      </div>
    </footer>
  );
}
