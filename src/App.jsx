import React, { useState, useEffect } from 'react';
import BrandLogo from './components/BrandLogo';
import { Routes, Route, Navigate } from 'react-router-dom';
import './index.css';

import LandingLayout from './components/LandingLayout';
import Home from './pages/Home';
import Features from './pages/Features';
import TechStack from './pages/TechStack';
import Contact from './pages/Contact';
import Sitemap from './pages/Sitemap';
import Security from './pages/Security';
import Faq from './pages/Faq';
import Download from './pages/Download';
import LegalHub from './pages/legal/LegalHub';
import TermsOfService from './pages/legal/TermsOfService';
import PrivacyPolicy from './pages/legal/PrivacyPolicy';
import CookiePolicy from './pages/legal/CookiePolicy';
import AcceptableUse from './pages/legal/AcceptableUse';
import AiPolicy from './pages/legal/AiPolicy';
import IntellectualProperty from './pages/legal/IntellectualProperty';
import LawEnforcement from './pages/legal/LawEnforcement';
import DataDeletion from './pages/DataDeletion';
import Login from './components/auth/Login';
import ChatApp from './components/chat/ChatApp';

import { auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';

function isNativeShell() {
  if (typeof window === 'undefined') return false;
  const protocol = window.location?.protocol;
  return Boolean(
    window.Capacitor?.isNativePlatform?.() ||
    window.__TAURI_INTERNALS__ ||
    protocol === 'capacitor:' ||
    protocol === 'tauri:' ||
    protocol === 'ionic:'
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [demoUser, setDemoUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="app-loading-screen">
        <BrandLogo size={72} rounded={18} />
      </div>
    );
  }

  const activeUser = demoUser || user;

  return (
    <Routes>
      <Route element={<LandingLayout />}>
        <Route path="/" element={isNativeShell() ? <Navigate to="/app" replace /> : <Home />} />
        <Route path="/features" element={<Features />} />
        <Route path="/tech" element={<TechStack />} />
        <Route path="/security" element={<Security />} />
        <Route path="/faq" element={<Faq />} />
        <Route path="/download" element={<Download />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/sitemap" element={<Sitemap />} />
        <Route path="/legal" element={<LegalHub />} />
        <Route path="/legal/terms" element={<TermsOfService />} />
        <Route path="/legal/privacy" element={<PrivacyPolicy />} />
        <Route path="/legal/cookies" element={<CookiePolicy />} />
        <Route path="/legal/acceptable-use" element={<AcceptableUse />} />
        <Route path="/legal/ai-policy" element={<AiPolicy />} />
        <Route path="/legal/intellectual-property" element={<IntellectualProperty />} />
        <Route path="/legal/law-enforcement" element={<LawEnforcement />} />
        <Route path="/data-deletion" element={<DataDeletion />} />
      </Route>

      <Route
        path="/app"
        element={
          activeUser ? (
            <ChatApp
              user={activeUser}
              isDemo={Boolean(demoUser)}
              onDemoLogout={() => setDemoUser(null)}
            />
          ) : (
            <Login onDemoLogin={(u) => setDemoUser(u)} />
          )
        }
      />

      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

export default App;
