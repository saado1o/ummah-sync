import React from 'react';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'pledge', label: '1. Our Zero-Ad-Cookie Promise' },
  { id: 'technologies', label: '2. Essential Browser Storage We Use' },
  { id: 'managing', label: '3. How to Manage Your Storage' },
  { id: 'updates', label: '4. Policy Updates' },
];

const CookiePolicy = () => {
  return (
    <LegalLayout
      title="Cookie & Local Storage Policy"
      subtitle="Ummah Sync uses only essential browser storage needed to keep you signed in and protect your privacy — never advertising or tracking cookies."
      sections={SECTIONS}
    >
      <section id="pledge">
        <h2>1. Our Zero-Ad-Cookie Promise</h2>
        <div className="legal-callout">
          <strong>Zero Advertising or Tracking Cookies:</strong> Ummah Sync (
          <code>ummah-sync.space</code>) does <strong>not</strong> place third-party advertising
          cookies, marketing trackers, or cross-site profiling tools on your browser or apps.
        </div>
        <p>
          We use only essential device storage required to keep your account signed in, store your
          personal privacy keys locally on your device, and remember your display preferences.
        </p>
      </section>

      <section id="technologies">
        <h2>2. Essential Browser Storage We Use</h2>
        <table className="legal-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Purpose</th>
              <th>Duration</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Account Session</strong></td>
              <td>Keeps you securely signed in so you do not have to re-enter your password every time</td>
              <td>Until you sign out</td>
            </tr>
            <tr>
              <td><strong>Device Privacy Keys</strong></td>
              <td>Stores your personal encryption keys on your own device so private chats stay locked</td>
              <td>Stored locally on your device</td>
            </tr>
            <tr>
              <td><strong>Display Preferences</strong></td>
              <td>Remembers your Light/Dark theme, wallpaper, PIN lock, and permission choices</td>
              <td>Until cleared in browser settings</td>
            </tr>
            <tr>
              <td><strong>Offline App Cache</strong></td>
              <td>Helps pages and recent screens load quickly even on slow or interrupted connections</td>
              <td>Updated automatically</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section id="managing">
        <h2>3. How to Manage Your Storage</h2>
        <p>
          You can clear cookies and site data anytime in your browser settings. Please note that
          clearing essential site data will sign you out of Ummah Sync Web and reset your local
          device preferences.
        </p>
      </section>

      <section id="updates">
        <h2>4. Policy Updates</h2>
        <p>
          Any updates to this policy will be posted on{' '}
          <code>https://ummah-sync.space/legal/cookies</code> by{' '}
          <strong>SBF Consultancy (Pvt.) Ltd.</strong>
        </p>
      </section>
    </LegalLayout>
  );
};

export default CookiePolicy;
