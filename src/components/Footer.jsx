import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Globe, Linkedin, Github, FileCode, Map, ExternalLink } from 'lucide-react';

const Footer = () => {
  return (
    <footer className="landing-footer">
      <div className="footer-container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="footer-logo">
              <ShieldCheck size={28} className="logo-icon" />
              <span>ummah-sync</span>
            </Link>
            <p className="footer-tagline">
              Empowering the Ummah with private, end-to-end encrypted, and Shariah-compliant communication.
            </p>
            <div className="footer-project-notice">
              <p>
                <strong>This is a project of <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">SBF Consultancy</a></strong>.
              </p>
            </div>
            <div className="social-links">
              <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer" title="SBF Consultancy Official Website">
                <Globe size={20} />
              </a>
              <a href="https://linkedin.com/in/saad-bin-farrukh/" target="_blank" rel="noopener noreferrer" title="LinkedIn Profile">
                <Linkedin size={20} />
              </a>
              <a href="https://github.com/saad-bin-farrukh" target="_blank" rel="noopener noreferrer" title="GitHub Profile">
                <Github size={20} />
              </a>
            </div>
          </div>

          <div className="footer-nav">
            <h4>Application</h4>
            <Link to="/">Home</Link>
            <Link to="/features">Features</Link>
            <Link to="/tech">Tech Stack</Link>
            <Link to="/app">Messaging App</Link>
            <Link to="/sitemap">Sitemap Page</Link>
          </div>

          <div className="footer-nav">
            <h4>Sitemap & SEO</h4>
            <Link to="/sitemap">HTML Sitemap</Link>
            <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer">
              XML Sitemap <ExternalLink size={14} style={{ display: 'inline', marginLeft: '4px', verticalAlign: 'middle' }} />
            </a>
            <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
              LLMs.txt (GEO Index)
            </a>
            <Link to="/contact">Contact SBF</Link>
            <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
              SBF Consultancy <ExternalLink size={14} style={{ display: 'inline', marginLeft: '4px', verticalAlign: 'middle' }} />
            </a>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            This is a project of <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">SBF Consultancy</a> (<a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">sbf-consultancy.net</a>). © {new Date().getFullYear()} ummah-sync. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
