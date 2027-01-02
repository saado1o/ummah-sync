import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Download } from 'lucide-react';
import BrandLogo from './BrandLogo';

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { name: 'Features', path: '/features' },
    { name: 'Business & Pricing', path: '/checkout' },
    { name: 'Privacy & Safety', path: '/security' },
    { name: 'Download', path: '/download' },
    { name: 'Help & FAQ', path: '/faq' },
    { name: 'Legal', path: '/legal' },
    { name: 'Contact', path: '/contact' },
  ];

  const isActive = (path) =>
    path === '/legal'
      ? location.pathname.startsWith('/legal')
      : location.pathname === path;

  return (
    <nav className={`navbar ${isScrolled ? 'scrolled' : ''}`} aria-label="Main navigation">
      <div className="nav-container">
        <Link to="/" className="nav-logo" onClick={() => setIsMobileMenuOpen(false)}>
          <BrandLogo size={34} rounded={9} />
          <span>Ummah Sync</span>
        </Link>

        {/* Desktop Nav */}
        <div className="nav-links">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.path}
              className={`nav-link ${isActive(link.path) ? 'active' : ''}`}
            >
              {link.name}
            </Link>
          ))}
          <Link to="/download" className="nav-link-pill" title="Download iOS, Android, PC & Mac Apps">
            <Download size={15} /> Apps
          </Link>
          <Link to="/app" className="nav-cta">Open App</Link>
        </div>

        {/* Mobile menu button */}
        <button
          className="mobile-menu-btn"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          aria-label="Toggle Navigation Menu"
          aria-expanded={isMobileMenuOpen}
        >
          {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>

      {/* Mobile Nav */}
      <div className={`mobile-nav ${isMobileMenuOpen ? 'open' : ''}`}>
        <Link
          to="/"
          className={`mobile-nav-link ${location.pathname === '/' ? 'active' : ''}`}
          onClick={() => setIsMobileMenuOpen(false)}
        >
          Home
        </Link>
        {navLinks.map((link) => (
          <Link
            key={link.name}
            to={link.path}
            className={`mobile-nav-link ${isActive(link.path) ? 'active' : ''}`}
            onClick={() => setIsMobileMenuOpen(false)}
          >
            {link.name}
          </Link>
        ))}
        <Link to="/app" className="mobile-nav-cta" onClick={() => setIsMobileMenuOpen(false)}>
          Open App
        </Link>
      </div>
    </nav>
  );
};

export default Navbar;
