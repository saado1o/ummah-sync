import React from 'react';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'scope', label: '1. Scope & Cryptographic Reality' },
  { id: 'requirements', label: '2. Requirements for Valid Legal Requests' },
  { id: 'emergency', label: '3. Emergency Disclosures' },
  { id: 'notice', label: '4. User Notification & Contact' },
];

const LawEnforcement = () => {
  return (
    <LegalLayout
      title="Law Enforcement & Transparency Guidelines"
      subtitle="Operational guidelines explaining how SBF Consultancy (Pvt.) Ltd. handles legally binding judicial requests while preserving end-to-end cryptographic privacy."
      sections={SECTIONS}
    >
      <section id="scope">
        <h2>1. Scope &amp; Cryptographic Reality</h2>
        <p>
          Because private 1:1 chats, encrypted groups, Secret Chats, and private voice or video calls
          on <strong>Ummah Sync</strong> are end-to-end encrypted with client-side keys,{' '}
          <strong>SBF Consultancy (Pvt.) Ltd. does not possess the keys to decrypt them</strong> and
          cannot produce plaintext private chat content even in response to a legal order.
        </p>
        <p>
          Where legally compelled by a valid, binding court order from a competent judicial
          authority concerning suspects involved in severe criminal violations of our Terms of
          Service (such as CSAM, terrorism, or large-scale financial fraud), we may disclose only
          narrowly scoped non-encrypted account metadata (such as registration identifier or recent
          connection IP logs) or public Channel records.
        </p>
      </section>

      <section id="requirements">
        <h2>2. Requirements for Valid Legal Requests</h2>
        <ul>
          <li>
            Requests must originate from an official government or judicial email domain and include
            a signed court order, warrant, or mutual legal assistance treaty (MLAT) instrument.
          </li>
          <li>
            Requests must specify the exact account identifier (email, phone number, or Public
            Channel ID), legal basis, and narrowly tailored date range.
          </li>
          <li>
            Overbroad, bulk, or extra-judicial surveillance requests will be rejected.
          </li>
        </ul>
      </section>

      <section id="emergency">
        <h2>3. Emergency Disclosures</h2>
        <p>
          In verified emergencies involving imminent danger of death, serious physical injury, or
          child exploitation, authorized law enforcement may submit an emergency disclosure request
          clearly marked <code>[EMERGENCY REQUEST]</code> to{' '}
          <a href="mailto:saad@sbf-consultancy.net">saad@sbf-consultancy.net</a>.
        </p>
      </section>

      <section id="notice">
        <h2>4. User Notification &amp; Transparency</h2>
        <p>
          Unless legally prohibited by a valid non-disclosure order or where notification would
          create an immediate risk of harm, SBF Consultancy (Pvt.) Ltd. notifies affected users
          prior to disclosing any non-encrypted account metadata.
        </p>
      </section>
    </LegalLayout>
  );
};

export default LawEnforcement;
