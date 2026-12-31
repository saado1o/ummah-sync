import React from 'react';
import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'principles', label: '1. Core Privacy Principles' },
  { id: 'data-collected', label: '2. Information We Collect vs. Never Collect' },
  { id: 'e2ee', label: '3. End-to-End Encryption & Secret Chats' },
  { id: 'pak-llm-privacy', label: '4. Pak-LLM AI Data Handling' },
  { id: 'legal-bases', label: '5. Legal Bases (GDPR & PECA/PDPA)' },
  { id: 'sharing', label: '6. When Information Is Shared' },
  { id: 'retention', label: '7. Data Retention & Deletion' },
  { id: 'rights', label: '8. Your Global Privacy Rights' },
  { id: 'children', label: '9. Children’s Privacy' },
  { id: 'dpo', label: '10. Data Protection Officer & Contact' },
];

const PrivacyPolicy = () => {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="Ummah Sync is engineered from the ground up for data minimization, cryptographic privacy, and zero commercial surveillance. Operated by SBF Consultancy (Pvt.) Ltd."
      sections={SECTIONS}
    >
      <section id="principles">
        <h2>1. Core Privacy Principles</h2>
        <p>
          At <strong>SBF Consultancy (Pvt.) Ltd.</strong>, we operate <strong>Ummah Sync</strong> (
          <code>ummah-sync.space</code>) under two foundational principles inspired by both Islamic
          ethics of privacy (<em>Sitr</em>) and modern data-protection engineering:
        </p>
        <ol>
          <li>
            <strong>We never use your chats, contacts, or voice notes for advertising.</strong> We do
            not sell, rent, or broker personal data to data brokers or ad networks.
          </li>
          <li>
            <strong>We store only the minimal data strictly required</strong> to deliver fast,
            reliable, end-to-end encrypted messaging across Web, iOS, Android, Windows PC, and macOS.
          </li>
        </ol>
      </section>

      <section id="data-collected">
        <h2>2. Information We Collect vs. Never Collect</h2>
        <table className="legal-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>What We Process</th>
              <th>Purpose &amp; Retention</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Account Identifiers</strong></td>
              <td>Email address or Phone Number, display name, optional profile photo, About bio</td>
              <td>Account creation, authentication, and letting contacts recognize you</td>
            </tr>
            <tr>
              <td><strong>Encrypted Messages &amp; Media</strong></td>
              <td>Private messages locked on your device before they are sent</td>
              <td>Relayed to intended recipients; server cannot decrypt private chat bodies</td>
            </tr>
            <tr>
              <td><strong>Public Channels &amp; Status</strong></td>
              <td>Public Channel posts, polls, and 24-hour Status updates</td>
              <td>Delivered to followers/contacts; Status expires automatically after 24 hours</td>
            </tr>
            <tr>
              <td><strong>Minimal Technical Metadata</strong></td>
              <td>Basic connection details used temporarily to prevent abuse and keep the service online</td>
              <td>Connecting voice and video calls, abuse prevention, and service reliability</td>
            </tr>
            <tr>
              <td><strong>Never Collected</strong></td>
              <td>Plaintext E2EE private keys, ad-tracking IDs, cross-app behavioral profiles</td>
              <td>Private keys remain exclusively on your device (IndexedDB / OS Keychain)</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section id="e2ee">
        <h2>3. End-to-End Encryption &amp; Secret Chats</h2>
        <p>
          Private 1:1 chats, encrypted groups, and Secret Chats are locked on your device before
          sending and unlocked only on your recipient&apos;s device. You can verify any
          contact&apos;s chat privacy using the 60-digit <strong>Security Number</strong> in chat
          info. Because SBF Consultancy (Pvt.) Ltd. never holds your personal keys, we cannot read
          your private messages or listen to your private voice and video calls.
        </p>
      </section>

      <section id="pak-llm-privacy">
        <h2>4. Pak-LLM AI Data Handling</h2>
        <p>
          Your private chats are <strong>never</strong> passively scanned by AI. A message is sent
          to our <strong>Pak-LLM AI</strong> assistant <strong>only</strong> when you explicitly
          message the dedicated Pak-LLM AI chat, type <code>@Pak-LLM</code>, or tap a quick-compose
          button. When <strong>Private AI Mode</strong> is enabled, your prompts are processed
          without being saved to your chat history or used for model training. See our{' '}
          <Link to="/legal/ai-policy">Pak-LLM AI Policy</Link> for full details.
        </p>
      </section>

      <section id="legal-bases">
        <h2>5. Legal Bases for Processing (GDPR, UK GDPR &amp; Pakistan PDPA/PECA)</h2>
        <ul>
          <li>
            <strong>Performance of a Contract (Art. 6(1)(b) GDPR):</strong> Operating your account,
            delivering messages, and connecting voice and video calls.
          </li>
          <li>
            <strong>Legitimate Interests (Art. 6(1)(f) GDPR):</strong> Preventing spam, DDoS attacks,
            and platform abuse while balancing against your fundamental privacy rights.
          </li>
          <li>
            <strong>Consent (Art. 6(1)(a) GDPR):</strong> Optional features such as Pak-LLM AI
            prompts, browser push notifications, camera/microphone permissions, and cloud backups.
          </li>
          <li>
            <strong>Legal Obligation (Art. 6(1)(c) GDPR):</strong> Complying with valid, binding
            judicial orders as strictly scoped in our{' '}
            <Link to="/legal/law-enforcement">Law Enforcement Guidelines</Link>.
          </li>
        </ul>
      </section>

      <section id="sharing">
        <h2>6. When Information Is Shared</h2>
        <p>We share limited operational data only with trusted, vetted service providers under strict confidentiality:</p>
        <ul>
          <li>
            <strong>Cloud Hosting &amp; Delivery Partners:</strong> Secure authentication, encrypted
            message delivery, and encrypted file storage.
          </li>
          <li>
            <strong>Pak-LLM AI Service (SBF Consultancy (Pvt.) Ltd.):</strong> Exclusively for
            prompts you explicitly choose to send to Pak-LLM AI.
          </li>
          <li>
            <strong>Valid Legal Orders:</strong> Only basic account metadata or public Channel
            records when required by a verified court order for serious unlawful activity, as
            detailed in our <Link to="/legal/law-enforcement">Transparency Guidelines</Link>.
          </li>
        </ul>
      </section>

      <section id="retention">
        <h2>7. Data Retention &amp; Deletion</h2>
        <ul>
          <li>
            <strong>Status Updates:</strong> Automatically expire after 24 hours.
          </li>
          <li>
            <strong>Disappearing / Secret Messages:</strong> Deleted automatically upon timer
            expiration (5 seconds to 24 hours).
          </li>
          <li>
            <strong>Account Deletion:</strong> You can delete your account in the app from{' '}
            <em>Settings &amp; Privacy → Delete Account &amp; Data</em>. Deletion permanently removes
            your profile and messages from active systems immediately (or after re-authentication for
            account security); user-owned backup snapshots are purged within 30 days. You may also
            email <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>.
          </li>
          <li>
            <strong>Abuse Reports:</strong> Reports you submit are retained only as long as needed to
            investigate and enforce our <Link to="/legal/acceptable-use">Acceptable Use Policy</Link>,
            then deleted or anonymized.
          </li>
        </ul>
        <p>
          <strong>Analytics:</strong> Ummah Sync does not initialize third-party advertising or
          analytics trackers in its native apps. Auth, database, storage, and encryption keys are
          generated on your device.
        </p>
      </section>

      <section id="rights">
        <h2>8. Your Global Privacy Rights</h2>
        <p>
          Regardless of your location (including EEA, UK, California, and Pakistan), you have the
          right to: <strong>Access</strong> your data, <strong>Rectify</strong> inaccurate profile
          information, <strong>Erase</strong> your account and backups (&ldquo;Right to be
          Forgotten&rdquo;), <strong>Export</strong> your chat data (Data Portability),{' '}
          <strong>Withdraw Consent</strong> for optional features (notifications, AI, backups), and{' '}
          <strong>Lodge a Complaint</strong> with your local supervisory data-protection authority.
        </p>
      </section>

      <section id="children">
        <h2>9. Children&apos;s Privacy</h2>
        <p>
          Ummah Sync does not knowingly collect personal information from children under 13 (or 16
          in the EEA/UK) without verifiable parental consent. If you believe a child has registered
          without authorization, contact{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a> for immediate
          removal.
        </p>
      </section>

      <section id="dpo">
        <h2>10. Data Protection Officer &amp; Contact</h2>
        <p>
          <strong>Data Controller:</strong> SBF Consultancy (Pvt.) Ltd. (
          <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
            https://sbf-consultancy.net
          </a>
          )
          <br />
          <strong>Data Protection Officer:</strong> Saad Bin Farrukh —{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a> | +92-345-3204802
        </p>
      </section>
    </LegalLayout>
  );
};

export default PrivacyPolicy;
