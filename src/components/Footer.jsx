import React from 'react';
import { Link } from 'react-router-dom';
import {
  Globe,
  Linkedin,
  Github,
  ExternalLink,
  Code2,
  UserCheck,
  Share2,
} from 'lucide-react';
import BrandLogo from './BrandLogo';

const SBF_SOCIALS = [
  {
    name: 'SBF Consultancy Website',
    href: 'https://sbf-consultancy.net',
    icon: Globe,
    label: 'sbf-consultancy.net',
  },
  {
    name: 'LinkedIn',
    href: 'https://linkedin.com/in/saad-bin-farrukh/',
    icon: Linkedin,
    label: 'LinkedIn',
  },
  {
    name: 'GitHub',
    href: 'https://github.com/saad-bin-farrukh',
    icon: Github,
    label: 'GitHub',
  },
  {
    name: 'X (Twitter)',
    href: 'https://x.com/sbf_consultancy',
    icon: Share2,
    label: 'X / Twitter',
  },
  {
    name: 'Git-Pub Sovereign Forge',
    href: 'https://git-pub.space',
    icon: Code2,
    label: 'Git-Pub',
  },
  {
    name: 'Principal Dossier',
    href: 'https://saad.sbf-consultancy.net',
    icon: UserCheck,
    label: 'Leadership',
  },
];

const Footer = () => {
  return (
    <footer className="landing-footer" role="contentinfo">
      <div className="footer-container">
        <div className="footer-grid footer-grid-5">
          {/* Brand & SBF Consultancy (Pvt.) Ltd. Attribution */}
          <div className="footer-brand">
            <Link to="/" className="footer-logo">
              <BrandLogo size={32} rounded={9} />
              <span>Ummah Sync</span>
            </Link>
            <p className="footer-tagline">
              Private, ad-free messaging built for families, mosques, and communities — with{' '}
              <strong>Pak-LLM AI</strong> built right in at{' '}
              <a href="https://ummah-sync.space" rel="noopener noreferrer">
                ummah-sync.space
              </a>
              .
            </p>
            <div className="footer-project-notice" data-testid="sbf-attribution">
              <p>
                <strong>
                  This is a project of{' '}
                  <a
                    href="https://sbf-consultancy.net"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    SBF Consultancy (Pvt.) Ltd.
                  </a>
                </strong>
              </p>
              <p style={{ fontSize: '0.82rem', marginTop: '0.35rem', opacity: 0.9 }}>
                Official Website:{' '}
                <a
                  href="https://sbf-consultancy.net"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  sbf-consultancy.net
                </a>
              </p>
            </div>
            <div className="social-links" aria-label="SBF Consultancy (Pvt.) Ltd. Social Media">
              {SBF_SOCIALS.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.name}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={item.name}
                    aria-label={item.name}
                    className="social-pill"
                  >
                    <Icon size={17} />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Product */}
          <div className="footer-nav">
            <h4>Explore</h4>
            <Link to="/">Home</Link>
            <Link to="/features">Features</Link>
            <Link to="/checkout">Business &amp; Pricing</Link>
            <Link to="/security">Privacy &amp; Safety</Link>
            <Link to="/tech">How It Works</Link>
            <Link to="/app">Open Web App</Link>
          </div>

          {/* Apps & Platforms */}
          <div className="footer-nav">
            <h4>Download Apps</h4>
            <Link to="/download">All Devices</Link>
            <Link to="/download#ios">iPhone &amp; iPad (iOS)</Link>
            <Link to="/download#android">Android Phones</Link>
            <Link to="/download#windows">Windows PC</Link>
            <Link to="/download#macos">Mac Computers</Link>
          </div>

          {/* Legal & Policies */}
          <div className="footer-nav">
            <h4>Legal &amp; Policies</h4>
            <Link to="/legal">Legal Hub</Link>
            <Link to="/legal/terms">Terms of Service</Link>
            <Link to="/legal/privacy">Privacy Policy</Link>
            <Link to="/legal/cookies">Cookie Policy</Link>
            <Link to="/legal/acceptable-use">Acceptable Use</Link>
            <Link to="/legal/ai-policy">Pak-LLM AI Policy</Link>
            <Link to="/legal/payment-terms">Payment &amp; Billing Terms</Link>
            <Link to="/legal/refund-policy">Refund &amp; Cancellation Policy</Link>
            <Link to="/legal/intellectual-property">IP &amp; DMCA</Link>
            <Link to="/legal/law-enforcement">Law Enforcement</Link>
          </div>

          {/* Support & SBF */}
          <div className="footer-nav">
            <h4>Help &amp; About</h4>
            <Link to="/faq">Help Center &amp; FAQ</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/sitemap">All Pages</Link>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer">
              Site Index <ExternalLink size={12} style={{ display: 'inline', marginLeft: 3 }} />
            </a>
            <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
              SBF Consultancy (Pvt.) Ltd.{' '}
              <ExternalLink size={12} style={{ display: 'inline', marginLeft: 3 }} />
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            This is a project of{' '}
            <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
              SBF Consultancy (Pvt.) Ltd.
            </a>{' '}
            (
            <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
              sbf-consultancy.net
            </a>
            ). © {new Date().getFullYear()} Ummah Sync (ummah-sync.space). All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
