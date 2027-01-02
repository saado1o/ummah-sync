import React from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Shield,
  Cookie,
  Scale,
  Sparkles,
  Copyright,
  Landmark,
  ArrowRight,
  Lock,
  CreditCard,
  RotateCcw,
} from 'lucide-react';
import LegalLayout from './LegalLayout';

const POLICIES = [
  {
    title: 'Terms of Service',
    path: '/legal/terms',
    icon: FileText,
    summary:
      'Your agreement with SBF Consultancy (Pvt.) Ltd. governing the use of Ummah Sync (ummah-sync.space), eligibility, Channels, Communities, Secret Chats, Pak-LLM AI, and dispute resolution.',
  },
  {
    title: 'Privacy Policy',
    path: '/legal/privacy',
    icon: Shield,
    summary:
      'How Ummah Sync minimizes data collection, enforces end-to-end encryption, guarantees zero ad-targeting, protects Pak-LLM AI prompts, and honors GDPR, UK GDPR, and Pakistan PDPA/PECA rights.',
  },
  {
    title: 'Cookie & Local Storage Policy',
    path: '/legal/cookies',
    icon: Cookie,
    summary:
      'Clear explanation of essential browser storage needed to keep you signed in and fast offline access — with zero advertising cookies.',
  },
  {
    title: 'Acceptable Use, Safety & Moderation Policy',
    path: '/legal/acceptable-use',
    icon: Scale,
    summary:
      'Shariah-aligned digital ethics (Adab), zero-tolerance prohibitions (CSAM, terrorism, violence, scams, spam), hybrid automated + human moderation, EU DSA user guidance, and appeal procedures.',
  },
  {
    title: 'Pak-LLM AI Usage, Ethics & Privacy Policy',
    path: '/legal/ai-policy',
    icon: Sparkles,
    summary:
      'Governance of Pak-LLM AI (pak-llm-v3-ummah) as the sole AI model in Ummah Sync: explicit @Pak-LLM opt-in, Incognito AI zero-retention mode, zero training on E2EE chats, and Islamic textual guardrails.',
  },
  {
    title: 'Intellectual Property & DMCA Policy',
    path: '/legal/intellectual-property',
    icon: Copyright,
    summary:
      'Ownership of Ummah Sync trademarks, software, apps, and copyright reporting procedures.',
  },
  {
    title: 'Law Enforcement & Transparency Guidelines',
    path: '/legal/law-enforcement',
    icon: Landmark,
    summary:
      'How SBF Consultancy (Pvt.) Ltd. evaluates legally binding judicial requests, what E2EE makes technically impossible to disclose, and user notification commitments.',
  },
  {
    title: 'Payment & Billing Terms',
    path: '/legal/payment-terms',
    icon: CreditCard,
    summary:
      'Transparent billing terms for paid Business Suite & Pak-LLM Business AI Agent plans processed via Swich Payment Gateway by SBF Consultancy (Pvt.) Ltd.',
  },
  {
    title: 'Refund & Cancellation Policy',
    path: '/legal/refund-policy',
    icon: RotateCcw,
    summary:
      'Anytime cancellation, 7-day first-time satisfaction refund, duplicate-charge protection, and Swich reversal timelines.',
  },
  {
    title: 'Security & Encryption Architecture',
    path: '/security',
    icon: Lock,
    summary:
      'Plain-language guide to our private encrypted chats, 60-digit Safety Numbers, Secret Chats, and App-Lock PIN protection.',
  },
];

const LegalHub = () => {
  return (
    <LegalLayout
      title="Ummah Sync Legal, Privacy & Governance Hub"
      subtitle="Transparent, plain-language legal documentation engineered for global privacy compliance and Islamic digital ethics (Adab). Ummah Sync is operated by SBF Consultancy (Pvt.) Ltd."
      sections={[
        { id: 'overview', label: '1. Governance Overview' },
        { id: 'documents', label: '2. Official Policy Suite' },
        { id: 'principles', label: '3. Core Privacy & Ethical Commitments' },
      ]}
    >
      <section id="overview">
        <h2>1. Governance Overview</h2>
        <p>
          <strong>Ummah Sync</strong> (accessible at{' '}
          <a href="https://ummah-sync.space">https://ummah-sync.space</a> and through our native
          Web/PWA, iOS, Android, Windows PC, and macOS applications) is an official communication
          platform developed and operated by <strong>SBF Consultancy (Pvt.) Ltd.</strong> (
          <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
            sbf-consultancy.net
          </a>
          ).
        </p>
        <div className="legal-callout">
          <strong>Amanah (Trust) Principle:</strong> Unlike ad-funded messaging ecosystems, Ummah
          Sync does not monetize your conversations, does not sell your contact graph, and never
          reads your end-to-end encrypted personal chats. Every policy below is designed to uphold
          both international privacy law (GDPR, UK GDPR, EU DSA, CCPA, Pakistan PECA/PDPA) and
          Islamic principles of confidentiality (<em>Sitr</em>) and trust (<em>Amanah</em>).
        </div>
      </section>

      <section id="documents">
        <h2>2. Official Policy Suite</h2>
        <div className="hub-grid">
          {POLICIES.map((p) => {
            const Icon = p.icon;
            return (
              <Link key={p.path} to={p.path} className="hub-card">
                <div className="hub-card-icon">
                  <Icon size={22} />
                </div>
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                <span className="hub-card-cta">
                  Read Full Policy <ArrowRight size={14} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section id="principles">
        <h2>3. Core Privacy &amp; Ethical Commitments</h2>
        <ul>
          <li>
            <strong>True End-to-End Encryption:</strong> Personal messages, Secret Chats, and calls
            are protected with client-side cryptographic keys that SBF Consultancy (Pvt.) Ltd. does
            not possess.
          </li>
          <li>
            <strong>Sole Sovereign AI Model:</strong> Ummah Sync integrates exclusively with{' '}
            <strong>Pak-LLM AI</strong> (<code>pak-llm-v3-ummah</code>) on an explicit opt-in basis
            (dedicated Pak-LLM chat or <code>@Pak-LLM</code> mentions), with Incognito zero-retention
            mode.
          </li>
          <li>
            <strong>Zero Advertising Trackers:</strong> We use strictly necessary cookies and local
            storage only — never third-party ad pixels or cross-site behavioral profiling.
          </li>
          <li>
            <strong>Multi-Platform Transparency:</strong> Identical legal and privacy protections
            apply across Web/PWA, iOS, Android, Windows PC, and macOS clients.
          </li>
        </ul>
      </section>
    </LegalLayout>
  );
};

export default LegalHub;
