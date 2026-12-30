import React from 'react';

/**
 * Official Ummah Sync Brand Logo — uses the exact favicon (/logo.png)
 * consistently across Navbar, Footer, Auth, Chat App, Legal Hub & Modals.
 */
export default function BrandLogo({ size = 34, rounded = 10, className = '' }) {
  return (
    <img
      src="/logo.png"
      alt="Ummah Sync"
      width={size}
      height={size}
      className={`brand-logo-img ${className}`.trim()}
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}
