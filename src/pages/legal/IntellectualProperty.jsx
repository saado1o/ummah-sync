import React from 'react';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'ownership', label: '1. Platform Intellectual Property' },
  { id: 'user-content', label: '2. User-Generated Content Rights' },
  { id: 'dmca', label: '3. Copyright / DMCA Takedown Procedure' },
  { id: 'counter-notice', label: '4. Counter-Notification Process' },
];

const IntellectualProperty = () => {
  return (
    <LegalLayout
      title="Intellectual Property & DMCA Policy"
      subtitle="Protecting the intellectual property of SBF Consultancy (Pvt.) Ltd., content creators, scholars, and copyright holders across Ummah Sync."
      sections={SECTIONS}
    >
      <section id="ownership">
        <h2>1. Platform Intellectual Property</h2>
        <p>
          &ldquo;Ummah Sync,&rdquo; the Ummah Sync logo, &ldquo;Pak-LLM,&rdquo; &ldquo;SBF
          Consultancy (Pvt.) Ltd.,&rdquo; our Rust WebAssembly cryptographic modules, Rust/Axum
          server architecture, Tauri desktop shells, and user interfaces are trademarks and
          copyrighted works owned exclusively by <strong>SBF Consultancy (Pvt.) Ltd.</strong> You
          may not use our trademarks in a manner that suggests endorsement without prior written
          permission.
        </p>
      </section>

      <section id="user-content">
        <h2>2. User-Generated Content Rights</h2>
        <p>
          Users, Masjids, and Channel creators retain full ownership of the lectures, PDFs, audio
          recitations, and messages they publish on Ummah Sync. You must not upload or broadcast
          copyrighted books, audio, or software in Public Channels without authorization from the
          rights holder.
        </p>
      </section>

      <section id="dmca">
        <h2>3. Copyright / DMCA Takedown Procedure</h2>
        <p>
          If you believe public content hosted on an Ummah Sync Channel infringes your copyright,
          please send a written notice to our Designated Copyright Agent at{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a> (Subject:{' '}
          <code>[DMCA TAKEDOWN]</code>) containing:
        </p>
        <ol>
          <li>Identification of the copyrighted work claimed to have been infringed.</li>
          <li>
            Exact identification of the allegedly infringing Public Channel name or URL on{' '}
            <code>ummah-sync.space</code>.
          </li>
          <li>Your full name, physical/electronic signature, and contact details.</li>
          <li>
            A good-faith statement that the disputed use is not authorized by the copyright owner,
            its agent, or the law, made under penalty of perjury.
          </li>
        </ol>
      </section>

      <section id="counter-notice">
        <h2>4. Counter-Notification Process</h2>
        <p>
          If your public content was removed due to mistake or misidentification, you may submit a
          written counter-notice to{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>. Repeat copyright
          infringers in Public Channels are subject to permanent Channel termination.
        </p>
      </section>
    </LegalLayout>
  );
};

export default IntellectualProperty;
