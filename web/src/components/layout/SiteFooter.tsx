import { Link } from 'react-router-dom';
import { LogoMark } from '@/illustrations/Logo';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div className="site-footer__about">
            <Link to="/" className="brand"><LogoMark /> Rangisha</Link>
            <p className="small">Helping lost documents find their way home, through partner police stations and sector offices across Rwanda. Free for everyone.</p>
          </div>
          <div>
            <h4>Get help</h4>
            <ul>
              <li><Link to="/report-lost">Report a lost document</Link></li>
              <li><Link to="/report-found">Hand in a found document</Link></li>
              <li><Link to="/my">Track my reports</Link></li>
            </ul>
          </div>
          <div>
            <h4>Find us</h4>
            <ul>
              <li><Link to="/collection-points">Collection points</Link></li>
              <li><Link to="/#faq">Questions and answers</Link></li>
            </ul>
          </div>
          <div>
            <h4>Your data</h4>
            <ul>
              <li><Link to="/privacy">Privacy notice</Link></li>
              <li><Link to="/privacy#retention">How long we keep data</Link></li>
            </ul>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span>© {new Date().getFullYear()} Rangisha. Data stays in Rwanda.</span>
          <span>Never pay anyone to get your document back. Rangisha is free.</span>
        </div>
      </div>
    </footer>
  );
}
