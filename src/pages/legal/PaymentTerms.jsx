import React from 'react';
import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'overview', label: '1. Overview & Merchant of Record' },
  { id: 'free-vs-paid', label: '2. Free Personal Use vs. Paid Business Plans' },
  { id: 'swich-gateway', label: '3. Swich Payment Gateway & Accepted Methods' },
  { id: 'billing-cycles', label: '4. Billing Cycles, Renewals & Receipts' },
  { id: 'taxes-currency', label: '5. Currency, Taxes & Pricing Updates' },
  { id: 'security', label: '6. Payment Security & Zero Card Storage' },
  { id: 'failed-payments', label: '7. Failed Payments & Grace Period' },
  { id: 'disputes', label: '8. Disputes, Chargebacks & Contact' },
];

export default function PaymentTerms() {
  return (
    <LegalLayout
      title="Payment & Billing Terms"
      subtitle="Clear, plain-language billing terms governing paid Ummah Sync Business Suite and Pak-LLM Business AI Agent subscriptions operated by SBF Consultancy (Pvt.) Ltd. through Swich."
      sections={SECTIONS}
    >
      <section id="overview">
        <h2>1. Overview &amp; Merchant of Record</h2>
        <p>
          All paid subscriptions and business add-ons on <strong>Ummah Sync</strong> (
          <code>https://ummah-sync.space</code>) are billed and operated by{' '}
          <strong>SBF Consultancy (Pvt.) Ltd.</strong> (Karachi, Sindh, Pakistan —{' '}
          <a href="https://sbf-consultancy.net" target="_blank" rel="noopener noreferrer">
            sbf-consultancy.net
          </a>
          ). By subscribing to a paid Business plan, you agree to these Payment &amp; Billing Terms
          alongside our <Link to="/legal/terms">Terms of Service</Link> and{' '}
          <Link to="/legal/refund-policy">Refund &amp; Cancellation Policy</Link>.
        </p>
      </section>

      <section id="free-vs-paid">
        <h2>2. Free Personal Use vs. Paid Business Plans</h2>
        <ul>
          <li>
            <strong>Personal Messaging Is Free Forever:</strong> Everyday private chats, voice
            notes, voice and video calls, Channels, Communities, and built-in Pak-LLM personal AI
            features are provided free of charge with zero advertisements.
          </li>
          <li>
            <strong>Nominal Paid Business Plans:</strong> Optional paid plans cover advanced
            business tools — including the Business &amp; Organization Suite (Catalog, Quick
            Replies, CRM Labels, Broadcast Lists) and the custom-trained{' '}
            <strong>Pak-LLM Business AI Customer Support Agent</strong> — priced at nominal,
            transparent monthly or annual rates shown on our{' '}
            <Link to="/checkout">Plans &amp; Swich Checkout</Link> page.
          </li>
        </ul>
      </section>

      <section id="swich-gateway">
        <h2>3. Swich Payment Gateway &amp; Accepted Methods</h2>
        <p>
          Online payments for Ummah Sync Business plans are processed through{' '}
          <strong>Swich</strong>, our licensed digital payment gateway partner in Pakistan.
          Supported payment methods include:
        </p>
        <ul>
          <li><strong>Debit &amp; Credit Cards:</strong> Visa and Mastercard (local &amp; international).</li>
          <li><strong>RAAST &amp; Bank Transfers:</strong> Instant Pakistan bank-to-bank payments.</li>
          <li><strong>Mobile Wallets:</strong> JazzCash and Easypaisa digital wallet checkout.</li>
        </ul>
        <p>
          During merchant account onboarding with Swich, checkout reservations carry{' '}
          <strong>zero charge</strong> until live gateway activation is confirmed to you by email.
        </p>
      </section>

      <section id="billing-cycles">
        <h2>4. Billing Cycles, Renewals &amp; Receipts</h2>
        <ul>
          <li>
            <strong>Monthly &amp; Annual Subscriptions:</strong> Paid plans are billed in advance
            on either a monthly (30-day) or annual (12-month, 20% discounted) cycle.
          </li>
          <li>
            <strong>Automatic Renewal &amp; Control:</strong> Subscriptions renew automatically at
            the end of each period unless cancelled before the renewal date. You may cancel anytime
            without hidden fees.
          </li>
          <li>
            <strong>Digital Invoices:</strong> Every completed Swich transaction generates an
            itemized digital receipt emailed to your registered billing address with your unique
            order reference (<code>US-SWICH-...</code>).
          </li>
        </ul>
      </section>

      <section id="taxes-currency">
        <h2>5. Currency, Taxes &amp; Pricing Updates</h2>
        <p>
          Prices are displayed in <strong>Pakistani Rupees (PKR)</strong> alongside approximate USD
          equivalents for clarity. Any applicable provincial or federal sales tax / withholding tax
          required under Pakistani law will be clearly itemized before you confirm payment. We will
          provide at least <strong>30 days&rsquo; advance notice</strong> by email before any change
          to recurring subscription pricing takes effect on your next renewal.
        </p>
      </section>

      <section id="security">
        <h2>6. Payment Security &amp; Zero Card Storage</h2>
        <p>
          Ummah Sync and SBF Consultancy (Pvt.) Ltd. <strong>never store</strong> your full credit
          or debit card number, CVV security code, bank password, or mobile wallet PIN on our
          servers. All sensitive payment credentials are entered directly on Swich&rsquo;s encrypted
          hosted payment infrastructure and verified via signed server-to-server notifications.
        </p>
      </section>

      <section id="failed-payments">
        <h2>7. Failed Payments &amp; Grace Period</h2>
        <p>
          If a scheduled renewal payment fails due to an expired card or insufficient wallet
          balance, we will notify you by email and provide a <strong>7-day grace period</strong> so
          your Business AI Agent and catalog stay online while you update your payment method. If
          unpaid after the grace period, your account gracefully returns to the Free Personal tier
          without deleting your chats.
        </p>
      </section>

      <section id="disputes">
        <h2>8. Disputes, Chargebacks &amp; Contact</h2>
        <p>
          If you notice an unrecognized charge or billing mistake, please contact our billing team
          first so we can resolve it promptly — usually within 2 business days:
        </p>
        <ul>
          <li><strong>Billing Support Email:</strong> support@ummah-sync.space</li>
          <li><strong>Operator:</strong> SBF Consultancy (Pvt.) Ltd., Karachi, Pakistan</li>
          <li><strong>Refund Rules:</strong> See our full <Link to="/legal/refund-policy">Refund &amp; Cancellation Policy</Link>.</li>
        </ul>
      </section>
    </LegalLayout>
  );
}
