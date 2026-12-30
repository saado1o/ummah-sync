import React from 'react';
import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'acceptance', label: '1. Acceptance & Operator Identity' },
  { id: 'eligibility', label: '2. Eligibility & Age Requirements' },
  { id: 'account', label: '3. Account Registration & Security' },
  { id: 'services', label: '4. Messaging, Channels, Communities & Calls' },
  { id: 'pak-llm', label: '5. Pak-LLM AI Integration Terms' },
  { id: 'conduct', label: '6. Acceptable Use & Anti-Scraping' },
  { id: 'privacy-e2ee', label: '7. Privacy, E2EE & Backups' },
  { id: 'ip', label: '8. Intellectual Property & Licenses' },
  { id: 'termination', label: '9. Suspension & Termination' },
  { id: 'disclaimers', label: '10. Disclaimers & Liability' },
  { id: 'governing-law', label: '11. Governing Law & Disputes' },
  { id: 'changes', label: '12. Updates & Contact' },
];

const TermsOfService = () => {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="These Terms of Service form a legally binding agreement between you and SBF Consultancy (Pvt.) Ltd. governing your access to Ummah Sync (ummah-sync.space) and all associated mobile, desktop, and web applications."
      sections={SECTIONS}
    >
      <section id="acceptance">
        <h2>1. Acceptance &amp; Operator Identity</h2>
        <p>
          Welcome to <strong>Ummah Sync</strong> (<strong>https://ummah-sync.space</strong>), a
          secure communal messaging, voice/video calling, Broadcast Channels, Communities, and
          sovereign AI collaboration platform developed and operated by{' '}
          <strong>SBF Consultancy (Pvt.) Ltd.</strong>, headquartered in Karachi, Sindh, Pakistan (
          <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
            https://sbf-consultancy.net
          </a>
          ) (&ldquo;SBF Consultancy,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;).
        </p>
        <p>
          By creating an account, downloading our iOS, Android, Windows PC, or macOS applications, or
          accessing <code>ummah-sync.space</code>, you agree to be bound by these Terms of Service
          (&ldquo;Terms&rdquo;) and all incorporated policies, including our{' '}
          <Link to="/legal/privacy">Privacy Policy</Link>,{' '}
          <Link to="/legal/acceptable-use">Acceptable Use &amp; Moderation Policy</Link>,{' '}
          <Link to="/legal/ai-policy">Pak-LLM AI Policy</Link>, and{' '}
          <Link to="/legal/cookies">Cookie Policy</Link>. If you do not agree, do not use Ummah Sync.
        </p>
      </section>

      <section id="eligibility">
        <h2>2. Eligibility &amp; Age Requirements</h2>
        <ul>
          <li>
            <strong>Minimum Age:</strong> You must be at least <strong>13 years old</strong> (or the
            minimum age of digital consent in your country, such as <strong>16 years old</strong> in
            the European Economic Area and United Kingdom, or <strong>18 years old</strong> where
            mandated by regional law) to register and use Ummah Sync.
          </li>
          <li>
            <strong>Parental Authorization:</strong> Where you are under the age of legal majority in
            your jurisdiction, your parent or legal guardian must review and agree to these Terms on
            your behalf.
          </li>
          <li>
            <strong>Organizational Use:</strong> If you administer a Masjid Channel, Madrasa
            Community, or corporate workspace on behalf of an organization, you represent that you
            hold authority to bind that organization to these Terms.
          </li>
        </ul>
      </section>

      <section id="account">
        <h2>3. Account Registration &amp; Security</h2>
        <p>
          To use Ummah Sync, you must provide accurate registration details (Email, Phone Number with
          PIN, or federated Google Sign-In) and maintain the security of your device, password, PIN,
          and optional Two-Step Verification (2FA) credentials.
        </p>
        <ul>
          <li>
            <strong>Device Key Custody:</strong> End-to-End Encryption (E2EE) private keys are
            generated and stored locally on your device. Losing your device without an active
            encrypted backup may prevent recovery of older E2EE message history.
          </li>
          <li>
            <strong>Unauthorized Access:</strong> You are responsible for all activity under your
            account. Notify us immediately at{' '}
            <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a> if you suspect
            unauthorized access.
          </li>
        </ul>
      </section>

      <section id="services">
        <h2>4. Messaging, Channels, Communities &amp; Calls</h2>
        <p>Ummah Sync provides multiple communication modes, each with clear privacy boundaries:</p>
        <ul>
          <li>
            <strong>Private 1:1 &amp; Group Chats:</strong> Protected by client-side E2EE with
            verifiable 60-digit Safety Numbers, replies, reactions, polls, voice notes, and file
            sharing.
          </li>
          <li>
            <strong>Secret Chats:</strong> Device-bound encrypted chats supporting configurable
            self-destruct timers (5 seconds to 24 hours).
          </li>
          <li>
            <strong>Broadcast Channels:</strong> One-way public or private feeds (ideal for Masjids,
            scholars, charities, and organizations). Public Channels are discoverable and subject to
            platform safety moderation.
          </li>
          <li>
            <strong>Communities:</strong> Umbrella hubs organizing multiple sub-groups and an
            admin-controlled Announcements channel. Community admins are responsible for moderating
            their spaces in accordance with our{' '}
            <Link to="/legal/acceptable-use">Acceptable Use Policy</Link>.
          </li>
          <li>
            <strong>WebRTC Voice &amp; Video Calls:</strong> Peer-to-peer encrypted real-time audio,
            video, and screen sharing. Ummah Sync is not a replacement for emergency telephone
            services (e.g., 911, 112, 15, 1122) and does not support emergency calling.
          </li>
        </ul>
      </section>

      <section id="pak-llm">
        <h2>5. Pak-LLM AI Integration Terms</h2>
        <p>
          Ummah Sync uses <strong>Pak-LLM AI</strong> (<code>pak-llm-v3-ummah</code>) as its sole
          integrated AI assistant. Interactions with Pak-LLM AI are strictly opt-in (via the
          dedicated Pak-LLM AI chat, <code>@Pak-LLM</code> mentions, or quick-compose buttons). AI
          outputs are provided for productivity, language translation, and communication drafting —
          they do <strong>not</strong> constitute formal religious verdicts (<em>Fatwa</em>), legal
          counsel, or medical advice. Full terms are set forth in our{' '}
          <Link to="/legal/ai-policy">Pak-LLM AI Usage, Ethics &amp; Privacy Policy</Link>.
        </p>
      </section>

      <section id="conduct">
        <h2>6. Acceptable Use, Anti-Automation &amp; Anti-Scraping</h2>
        <p>You agree that you will NOT use Ummah Sync to:</p>
        <ol>
          <li>
            Send spam, unsolicited bulk commercial messages, phishing links, pyramid schemes, or
            fraudulent charity/Zakat solicitations.
          </li>
          <li>
            Distribute Child Sexual Abuse Material (CSAM), promote terrorism or violent extremism,
            incite hatred or sectarian violence, or traffic illegal goods/services.
          </li>
          <li>
            Impersonate any individual, Islamic scholar, Masjid, government official, or SBF
            Consultancy (Pvt.) Ltd. representative.
          </li>
          <li>
            <strong>Unauthorized Scraping &amp; AI Harvesting:</strong> Use bots, crawlers,
            automated scripts, or unofficial scrapers to extract user profiles, phone numbers,
            public Channel posts, or messages for dataset harvesting or third-party AI/ML training.
          </li>
          <li>
            Reverse-engineer, probe, overload, or disrupt our Rust/Axum signaling gateways,
            WebAssembly modules, Firebase databases, or other users&apos; devices.
          </li>
        </ol>
      </section>

      <section id="privacy-e2ee">
        <h2>7. Privacy, E2EE &amp; Backups</h2>
        <p>
          Our handling of personal data is detailed in our{' '}
          <Link to="/legal/privacy">Privacy Policy</Link>. You retain ownership of all messages,
          voice notes, media, and content you transmit. You grant SBF Consultancy (Pvt.) Ltd. only
          the limited, non-exclusive, worldwide technical license necessary to transmit, store
          (encrypted), and display your content to your chosen recipients or public Channel
          subscribers.
        </p>
      </section>

      <section id="ip">
        <h2>8. Intellectual Property &amp; Licenses</h2>
        <p>
          All trademarks, logos (&ldquo;Ummah Sync,&rdquo; &ldquo;SBF Consultancy (Pvt.) Ltd.&rdquo;),
          UI designs, Rust WebAssembly and Tauri modules, and backend software are the proprietary
          intellectual property of <strong>SBF Consultancy (Pvt.) Ltd.</strong> Subject to these
          Terms, we grant you a limited, revocable, non-exclusive, non-transferable license to use
          the Ummah Sync apps solely for lawful personal or authorized organizational communication.
        </p>
      </section>

      <section id="termination">
        <h2>9. Account Suspension, Moderation &amp; Termination</h2>
        <p>
          You may delete your account and export/erase your data at any time via Settings. We may
          suspend or terminate accounts, Public Channels, or Communities that violate these Terms or
          applicable law. Severe account restrictions are subject to human moderator review and an
          appeal process via{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>.
        </p>
      </section>

      <section id="disclaimers">
        <h2>10. Disclaimers &amp; Limitation of Liability</h2>
        <p>
          UMMAH SYNC IS PROVIDED ON AN &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE&rdquo; BASIS
          WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING MERCHANTABILITY, FITNESS FOR
          A PARTICULAR PURPOSE, OR UNINTERRUPTED AVAILABILITY. TO THE MAXIMUM EXTENT PERMITTED BY
          APPLICABLE LAW, SBF CONSULTANCY (PVT.) LTD. SHALL NOT BE LIABLE FOR INDIRECT, INCIDENTAL,
          SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR LOSS OF DATA, ARISING FROM YOUR USE OF THE
          SERVICE. NOTHING IN THESE TERMS EXCLUDES LIABILITY THAT CANNOT BE EXCLUDED UNDER MANDATORY
          CONSUMER LAW (SUCH AS EEA/UK STATUTORY RIGHTS).
        </p>
      </section>

      <section id="governing-law">
        <h2>11. Governing Law &amp; Dispute Resolution</h2>
        <p>
          These Terms are governed by the laws of the Islamic Republic of Pakistan, without regard
          to conflict-of-law principles, except where mandatory consumer protection laws of your
          country of residence (including the EEA and UK) apply. Before initiating formal legal
          proceedings, both parties agree to attempt good-faith amicable resolution (<em>Sulh</em>)
          for 30 days by contacting{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>.
        </p>
      </section>

      <section id="changes">
        <h2>12. Updates &amp; Contact Information</h2>
        <p>
          We may update these Terms to reflect new features, Rust security upgrades, or regulatory
          requirements. Material changes will be announced at least 14 days in advance via in-app
          notice and on <code>https://ummah-sync.space/legal/terms</code>.
        </p>
        <p>
          <strong>SBF Consultancy (Pvt.) Ltd.</strong> — Legal &amp; Compliance Office
          <br />
          Karachi, Sindh, Pakistan | Website:{' '}
          <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
            https://sbf-consultancy.net
          </a>{' '}
          | Email: <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>
        </p>
      </section>
    </LegalLayout>
  );
};

export default TermsOfService;
