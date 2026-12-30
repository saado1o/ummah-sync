import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Printer, FileText, ArrowRight } from 'lucide-react';
import BrandLogo from '../../components/BrandLogo';

const LEGAL_NAV = [
  { title: 'Legal & Compliance Hub', path: '/legal' },
  { title: 'Terms of Service', path: '/legal/terms' },
  { title: 'Privacy Policy', path: '/legal/privacy' },
  { title: 'Cookie & Local Storage Policy', path: '/legal/cookies' },
  { title: 'Acceptable Use & Moderation', path: '/legal/acceptable-use' },
  { title: 'Pak-LLM AI Ethics & Privacy Policy', path: '/legal/ai-policy' },
  { title: 'Intellectual Property & DMCA', path: '/legal/intellectual-property' },
  { title: 'Law Enforcement Guidelines', path: '/legal/law-enforcement' },
];

const LegalLayout = ({
  title,
  subtitle,
  effectiveDate = 'December 30, 2026',
  lastUpdated = 'December 30, 2026',
  sections = [],
  children,
}) => {
  const location = useLocation();

  return (
    <div className="legal-page">
      <header className="legal-hero">
        <div className="container">
          <div className="legal-badge">
            <BrandLogo size={18} rounded={5} />
            <span>Ummah Sync Legal &amp; Governance — SBF Consultancy (Pvt.) Ltd.</span>
          </div>
          <h1>{title}</h1>
          {subtitle && <p className="legal-subtitle">{subtitle}</p>}
          <div className="legal-meta-bar">
            <span>
              <strong>Effective Date:</strong> {effectiveDate}
            </span>
            <span>
              <strong>Last Updated:</strong> {lastUpdated}
            </span>
            <span>
              <strong>Domain:</strong> ummah-sync.space
            </span>
            <button
              type="button"
              className="legal-print-btn"
              onClick={() => window.print()}
            >
              <Printer size={14} /> Print / Save PDF
            </button>
          </div>
        </div>
      </header>

      <div className="container legal-body-grid">
        <aside className="legal-sidebar" aria-label="Legal navigation and table of contents">
          {sections.length > 0 && (
            <div className="legal-toc-card">
              <h3>On This Page</h3>
              <ul>
                {sections.map((sec) => (
                  <li key={sec.id}>
                    <a href={`#${sec.id}`}>{sec.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="legal-toc-card">
            <h3>All Legal Policies</h3>
            <ul>
              {LEGAL_NAV.map((item) => (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    className={location.pathname === item.path ? 'active-legal-link' : ''}
                  >
                    <FileText size={14} />
                    <span>{item.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="legal-contact-card">
            <h4>Legal &amp; Privacy Desk</h4>
            <p>
              Operated by <strong>SBF Consultancy (Pvt.) Ltd.</strong>
            </p>
            <p>
              Email:{' '}
              <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>
            </p>
            <Link to="/contact" className="legal-contact-link">
              Contact Compliance <ArrowRight size={14} />
            </Link>
          </div>
        </aside>

        <article className="legal-article">{children}</article>
      </div>
    </div>
  );
};

export default LegalLayout;
