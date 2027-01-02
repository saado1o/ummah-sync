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
import PaymentTerms from './pages/legal/PaymentTerms';
import RefundPolicy from './pages/legal/RefundPolicy';
import Checkout from './pages/Checkout';
import DataDeletion from './pages/DataDeletion';
import { ChannelsDirectory, ChannelPreviewPage, DirectChatLinkPage } from './pages/PublicChannelPreview';
import Login from './components/auth/Login';
import ChatApp from './components/chat/ChatApp';
import AdminDashboard from './pages/admin/AdminDashboard';
import SeoHead from './components/SeoHead';
import { fetchSbfSession } from './services/sbfAuth';
import { warmPakLlmProxy } from './services/pakLlm';
import { auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';

function getLocalE2eUser() {
  if (typeof window === 'undefined') return null;
  const isLocalHost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (!isLocalHost && import.meta.env.VITE_E2E_MODE !== 'true') return null;
  const params = new URLSearchParams(window.location.search);
  const demoEmail = params.get('demoAdmin') || params.get('demoUser');
  if (!demoEmail) return null;
  return {
    uid: `e2e-${demoEmail.replace(/[^a-z0-9]/gi, '-')}`,
    email: demoEmail.trim().toLowerCase(),
    displayName: demoEmail.split('@')[0],
  };
}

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
  const [sbfUser, setSbfUser] = useState(null);
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [demoUser, setDemoUser] = useState(() => getLocalE2eUser());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Warm the Pak-LLM serverless function as early as possible so the first AI
    // prompt does not pay a full cold-start penalty.
    warmPakLlmProxy();
    let active = true;
    let sbfResolved = false;
    let firebaseResolved = false;
    const finish = (force = false) => {
      if (active && (force || (sbfResolved && firebaseResolved))) setLoading(false);
    };
    // Never leave the app stuck on the splash screen if one auth provider is slow
    // (e.g. Firebase SDK initialization on a throttled mobile network).
    const splashFallback = setTimeout(() => finish(true), 2500);

    fetchSbfSession()
      .then((sessionUser) => {
        if (active) setSbfUser(sessionUser);
      })
      .finally(() => {
        sbfResolved = true;
        finish();
      });

    const unsubscribe = onAuthStateChanged(
      auth,
      (currentUser) => {
        if (!active) return;
        setFirebaseUser(
          currentUser
            ? {
                uid: currentUser.uid,
                email: currentUser.email || '',
                displayName: currentUser.displayName || currentUser.email?.split('@')[0] || '',
                photoURL: currentUser.photoURL || '',
                phoneNumber: currentUser.phoneNumber || '',
                emailVerified: Boolean(currentUser.emailVerified),
                provider: 'firebase',
              }
            : null
        );
        firebaseResolved = true;
        finish();
      },
      () => {
        firebaseResolved = true;
        finish();
      }
    );

    return () => {
      active = false;
      clearTimeout(splashFallback);
      unsubscribe();
    };
  }, []);

  const handleLocalSignOut = () => {
    setDemoUser(null);
    setSbfUser(null);
    setFirebaseUser(null);
    if (auth.currentUser) {
      signOut(auth).catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="app-loading-screen">
        <BrandLogo size={72} rounded={18} />
      </div>
    );
  }

  const activeUser = demoUser || sbfUser || firebaseUser;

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
        <Route path="/legal/payment-terms" element={<PaymentTerms />} />
        <Route path="/legal/refund-policy" element={<RefundPolicy />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pricing" element={<Checkout />} />
        <Route path="/data-deletion" element={<DataDeletion />} />
        <Route path="/channels" element={<ChannelsDirectory />} />
        <Route path="/c/:slug" element={<ChannelPreviewPage />} />
        <Route path="/chat/:handle" element={<DirectChatLinkPage />} />
      </Route>

      <Route
        path="/app"
        element={
          <>
            <SeoHead />
            {activeUser ? (
              <ChatApp
                key={activeUser.uid || activeUser.sub || activeUser.email}
                user={activeUser}
                isDemo={Boolean(demoUser)}
                onDemoLogout={handleLocalSignOut}
              />
            ) : (
              <Login onDemoLogin={(u) => setDemoUser(u)} />
            )}
          </>
        }
      />

      <Route
        path="/admin"
        element={<AdminDashboard user={activeUser} />}
      />

      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

export default App;
