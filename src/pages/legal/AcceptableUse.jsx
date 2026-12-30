import React from 'react';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'adab', label: '1. Islamic Digital Ethics (Adab) & Safety' },
  { id: 'prohibited', label: '2. Zero-Tolerance Prohibited Content' },
  { id: 'channels', label: '3. Public Channels & Communities Standards' },
  { id: 'moderation', label: '4. Hybrid Moderation & EU DSA Guidance' },
  { id: 'reporting', label: '5. Reporting Abuse & Appeals Process' },
];

const AcceptableUse = () => {
  return (
    <LegalLayout
      title="Acceptable Use, Safety & Moderation Policy"
      subtitle="Community guidelines combining Islamic decorum (Adab), zero-tolerance abuse prevention, and transparent hybrid moderation aligned with the EU Digital Services Act (DSA)."
      sections={SECTIONS}
    >
      <section id="adab">
        <h2>1. Islamic Digital Ethics (Adab) &amp; Safety</h2>
        <p>
          Ummah Sync was built by <strong>SBF Consultancy (Pvt.) Ltd.</strong> to foster dignified,
          truthful, and respectful communication across families, Masjids, Madrasas, and Muslim
          enterprises worldwide. All users are expected to uphold honesty, respect for others&apos;
          privacy, and lawful conduct in public spaces.
        </p>
      </section>

      <section id="prohibited">
        <h2>2. Zero-Tolerance Prohibited Content &amp; Behavior</h2>
        <p>The following are strictly prohibited anywhere on Ummah Sync:</p>
        <ul>
          <li>
            <strong>Child Sexual Abuse Material (CSAM) &amp; Exploitation:</strong> Absolute zero
            tolerance. Violating accounts are permanently terminated and reported to appropriate
            child-protection authorities.
          </li>
          <li>
            <strong>Terrorism, Violent Extremism &amp; Incitement:</strong> Promoting, recruiting
            for, or coordinating violence, hate crimes, or terrorist organizations on Public
            Channels, Communities, or chats.
          </li>
          <li>
            <strong>Fraud, Scams &amp; Fake Charity Solicitations:</strong> Phishing, financial
            impersonation, unauthorized crypto/investment scams, or deceptive Zakat/Sadaqah
            collection.
          </li>
          <li>
            <strong>Illegal Goods &amp; Services:</strong> Trafficking illicit drugs, unregistered
            firearms, malware, stolen credentials, or counterfeit documents.
          </li>
          <li>
            <strong>Harassment, Doxxing &amp; Non-Consensual Content:</strong> Threats, stalking,
            blackmail, or sharing private personal information without consent.
          </li>
          <li>
            <strong>Spam &amp; Automated Abuse:</strong> Bulk unsolicited messaging, account
            farming, or automated scraping of public Channels or directories.
          </li>
        </ul>
      </section>

      <section id="channels">
        <h2>3. Public Channels &amp; Communities Standards</h2>
        <p>
          While private 1:1 chats and Secret Chats are end-to-end encrypted,{' '}
          <strong>Public Broadcast Channels</strong> and <strong>Public Communities</strong> are
          discoverable spaces subject to platform safety guidelines. Channel administrators must
          accurately represent their Masjid, organization, or identity and remove abusive replies or
          spam promptly.
        </p>
      </section>

      <section id="moderation">
        <h2>4. Hybrid Moderation &amp; EU Digital Services Act (DSA) User Guidance</h2>
        <p>
          In accordance with international safety standards and the EU Digital Services Act (DSA),
          Ummah Sync employs a transparent hybrid moderation framework for public areas:
        </p>
        <ol>
          <li>
            <strong>User-Initiated Reports:</strong> Any user can report a Public Channel,
            Community, or abusive message directly in-app or by email.
          </li>
          <li>
            <strong>Automated Safety Filtering:</strong> Public search and public Channel metadata
            are screened for known spam signatures, phishing URLs, and illegal content hashes.
          </li>
          <li>
            <strong>Mandatory Human Review for Severe Actions:</strong> While automated systems may
            rate-limit obvious spam bursts, permanent account terminations or Public Channel
            removals require review and approval by a human safety moderator at SBF Consultancy
            (Pvt.) Ltd.
          </li>
        </ol>
      </section>

      <section id="reporting">
        <h2>5. Reporting Abuse &amp; Appeals Process</h2>
        <p>
          To report abuse or appeal a moderation decision, email{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a> with the subject
          line <code>[ABUSE REPORT]</code> or <code>[MODERATION APPEAL]</code> along with relevant
          Channel IDs or context. Human reviewers respond to urgent safety reports within 24 hours
          and appeals within 7 business days.
        </p>
      </section>
    </LegalLayout>
  );
};

export default AcceptableUse;
