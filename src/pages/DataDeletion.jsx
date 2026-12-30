import React from 'react';
import { Link } from 'react-router-dom';

export default function DataDeletion() {
  return (
    <div className="legal-page">
      <header className="legal-hero">
        <div className="container">
          <div className="legal-badge">Account &amp; Data Deletion</div>
          <h1>Delete Your Ummah Sync Account &amp; Data</h1>
          <p className="legal-subtitle">
            Ummah Sync is operated by SBF Consultancy (Pvt.) Ltd. You can permanently delete your
            account and associated data at any time from inside the app, or by contacting us.
          </p>
        </div>
      </header>
      <article className="legal-article container">
        <section>
          <h2>Delete from inside the app (recommended)</h2>
          <ol>
            <li>Open Ummah Sync and sign in to your account.</li>
            <li>Open <strong>Settings &amp; Privacy</strong> (the gear icon in the sidebar or toolbar).</li>
            <li>Scroll to the bottom and tap <strong>Delete Account &amp; Data</strong>.</li>
            <li>Tap <strong>Delete Permanently</strong> to confirm. If asked, sign in again for security, then confirm.</li>
          </ol>
          <p>Your profile and messages are removed immediately and your sign-in account is deleted.</p>
        </section>
        <section>
          <h2>Request deletion by email</h2>
          <p>
            If you cannot access the app, email{' '}
            <a href="mailto:saad@sbf-consultancy.net?subject=Ummah%20Sync%20Account%20Deletion%20Request">
              saad@sbf-consultancy.net
            </a>{' '}
            from the email or phone number linked to your account with the subject
            &ldquo;Ummah Sync Account Deletion Request&rdquo;. We will verify ownership and delete the
            account within 30 days.
          </p>
        </section>
        <section>
          <h2>What is deleted</h2>
          <ul>
            <li>Your account credentials and sign-in identity (email address or phone-based ID).</li>
            <li>Your Ummah Sync profile (display name, about text, avatar and privacy settings).</li>
            <li>Your messages, voice notes, attachments, statuses, polls and reactions stored in Ummah Sync.</li>
            <li>Your blocked-user list and encrypted local identity keys on this device.</li>
          </ul>
        </section>
        <section>
          <h2>What may be kept, and for how long</h2>
          <ul>
            <li>
              Encrypted backup snapshots are purged within 30 days of deletion.
            </li>
            <li>
              Abuse reports and moderation records may be retained for up to 12 months where required
              to enforce our <Link to="/legal/acceptable-use">Acceptable Use Policy</Link> or meet legal obligations.
            </li>
            <li>
              Minimal billing, security or legal-hold records may be kept only as long as required by
              applicable law. Ummah Sync has no paid subscriptions or in-app purchases.
            </li>
          </ul>
        </section>
        <section>
          <h2>Contact</h2>
          <p>
            Data Controller: SBF Consultancy (Pvt.) Ltd. —{' '}
            <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>. See also our{' '}
            <Link to="/legal/privacy">Privacy Policy</Link> and{' '}
            <Link to="/legal/terms">Terms of Service</Link>.
          </p>
        </section>
      </article>
    </div>
  );
}
