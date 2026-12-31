import React from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import SeoHead from './SeoHead';

const LandingLayout = () => {
  return (
    <div className="landing-layout">
      <SeoHead />
      <Navbar />
      <main className="landing-main">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export default LandingLayout;
