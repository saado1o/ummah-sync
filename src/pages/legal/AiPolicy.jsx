import React from 'react';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'sole-model', label: '1. Pak-LLM AI — Sole Sovereign Model' },
  { id: 'opt-in', label: '2. Explicit Opt-In & Zero Passive Scanning' },
  { id: 'incognito', label: '3. Incognito AI & Zero-Retention Mode' },
  { id: 'islamic-guardrails', label: '4. Shariah Adab & Textual Integrity Guardrails' },
  { id: 'limitations', label: '5. Non-Fatwa & Professional Advice Disclaimer' },
];

const AiPolicy = () => {
  return (
    <LegalLayout
      title="Pak-LLM AI Usage, Ethics & Privacy Policy"
      subtitle="Transparent governance of Pak-LLM AI (pak-llm-v3-ummah), the exclusive sovereign AI model powering Ummah Sync — engineered for privacy, Nastaliq Urdu fluency, and Islamic decorum."
      sections={SECTIONS}
    >
      <section id="sole-model">
        <h2>1. Pak-LLM AI — Sole Sovereign AI Model</h2>
        <p>
          Ummah Sync integrates <strong>exclusively</strong> with <strong>Pak-LLM AI</strong> (
          <a href="https://pak-llm.com" target="_blank" rel="noopener noreferrer">
            pak-llm.com
          </a>
          , flagship model <code>pak-llm-v3-ummah</code>), developed by{' '}
          <strong>SBF Consultancy (Pvt.) Ltd.</strong> No third-party consumer AI models (such as
          Google Gemini, OpenAI, or Meta AI) are used to process your Ummah Sync requests.
        </p>
      </section>

      <section id="opt-in">
        <h2>2. Explicit Opt-In &amp; Zero Passive Scanning</h2>
        <div className="legal-callout">
          <strong>Your Private Chats Stay Private:</strong> Pak-LLM AI <strong>never</strong> reads,
          monitors, or indexes your private end-to-end encrypted conversations. AI processing occurs{' '}
          <strong>only</strong> when you take an explicit action:
        </div>
        <ul>
          <li>Messaging the dedicated <strong>Pak-LLM AI</strong> chat thread directly.</li>
          <li>
            Typing <code>@Pak-LLM &lt;your question&gt;</code> inside a 1:1, Group, or Community
            chat (only that explicit prompt message is transmitted).
          </li>
          <li>
            Clicking a Quick-Compose action (<em>Adab &amp; Greeting</em>, <em>Urdu</em>,{' '}
            <em>Formal</em>, or <em>Summarize</em>) on your current draft.
          </li>
        </ul>
      </section>

      <section id="incognito">
        <h2>3. Incognito AI &amp; Zero-Retention Processing</h2>
        <p>
          Inside the Pak-LLM AI chat, you can toggle <strong>Incognito AI Mode</strong> at any time.
          When active:
        </p>
        <ul>
          <li>
            Prompts are sent with <code>X-Zero-Retention: true</code> to the Pak-LLM sovereign
            gateway.
          </li>
          <li>No conversation transcript is persisted to Firestore or local backups.</li>
          <li>
            <strong>Zero Model Training on User Chats:</strong> Neither standard nor Incognito
            Ummah Sync conversations are used to train third-party models.
          </li>
        </ul>
      </section>

      <section id="islamic-guardrails">
        <h2>4. Shariah Adab &amp; Textual Integrity Guardrails</h2>
        <p>
          <code>pak-llm-v3-ummah</code> is specifically tuned for respectful Islamic etiquette (
          <em>Adab</em>), native Urdu Nastaliq &amp; regional Pakistani languages, and zero-hallucination
          discipline regarding sacred texts (Quran and authentic Hadith). Whenever citing verses or
          traditions, Pak-LLM AI is instructed to provide verified references or explicitly state
          when scholarly verification is required.
        </p>
      </section>

      <section id="limitations">
        <h2>5. Non-Fatwa &amp; Professional Advice Disclaimer</h2>
        <p>
          Pak-LLM AI is an informational and productivity assistant. Its outputs do{' '}
          <strong>not</strong> constitute an authoritative Islamic legal ruling (<em>Fatwa</em>),
          statutory legal advice, medical diagnosis, or financial certification. For binding
          religious jurisprudence, always consult a qualified Mufti or recognized Islamic scholar.
        </p>
      </section>
    </LegalLayout>
  );
};

export default AiPolicy;
