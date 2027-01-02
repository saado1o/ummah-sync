import React from 'react';
import { Link } from 'react-router-dom';
import LegalLayout from './LegalLayout';

const SECTIONS = [
  { id: 'commitment', label: '1. Our Fair Refund Commitment' },
  { id: 'cancellation', label: '2. How to Cancel Anytime' },
  { id: 'refund-window', label: '3. 7-Day First-Time Satisfaction Refund' },
  { id: 'billing-errors', label: '4. Duplicate Charges & Billing Errors' },
  { id: 'non-refundable', label: '5. When Refunds Do Not Apply' },
  { id: 'timelines', label: '6. Refund Processing Timelines via Swich' },
  { id: 'how-to-request', label: '7. How to Request a Refund' },
];

export default function RefundPolicy() {
  return (
    <LegalLayout
      title="Refund & Cancellation Policy"
      subtitle="Straightforward, transparent rules for cancelling your Ummah Sync Business subscription or requesting a refund through SBF Consultancy (Pvt.) Ltd. and Swich."
      sections={SECTIONS}
    >
      <section id="commitment">
        <h2>1. Our Fair Refund Commitment</h2>
        <p>
          At <strong>SBF Consultancy (Pvt.) Ltd.</strong>, we believe paying for business tools
          should always feel fair and risk-free. This Refund &amp; Cancellation Policy explains how
          cancellations, refunds, and billing adjustments work for paid{' '}
          <strong>Ummah Sync Business Suite</strong> and{' '}
          <strong>Pak-LLM Business AI Agent</strong> subscriptions processed via{' '}
          <strong>Swich</strong>.
        </p>
      </section>

      <section id="cancellation">
        <h2>2. How to Cancel Anytime</h2>
        <ul>
          <li>
            You can cancel your monthly or annual Business subscription at any time before your next
            renewal date with zero cancellation penalty.
          </li>
          <li>
            When you cancel, you keep full access to your Business Suite, Product Catalog, and
            Pak-LLM AI Customer Agent until the end of the billing period you already paid for.
          </li>
          <li>
            After the paid period ends, your account automatically moves to the{' '}
            <strong>Free Personal</strong> tier — your personal messages and contacts remain safe.
          </li>
        </ul>
      </section>

      <section id="refund-window">
        <h2>3. 7-Day First-Time Satisfaction Refund</h2>
        <p>
          If you subscribe to a paid Ummah Sync Business plan for the first time and decide within{' '}
          <strong>7 calendar days</strong> of your initial payment that it is not the right fit for
          your business or organization, you are eligible for a <strong>100% full refund</strong>{' '}
          back to your original Swich payment method (Card, RAAST bank account, JazzCash, or
          Easypaisa).
        </p>
      </section>

      <section id="billing-errors">
        <h2>4. Duplicate Charges &amp; Billing Errors</h2>
        <p>
          If you were accidentally billed twice, charged after cancelling on time, or experienced a
          verified Swich gateway technical error, we will issue a <strong>full refund</strong> of
          the erroneous charge regardless of the 7-day window.
        </p>
      </section>

      <section id="non-refundable">
        <h2>5. When Refunds Do Not Apply</h2>
        <ul>
          <li>Partial unused days in the middle of a recurring monthly renewal cycle (unless required by applicable consumer protection law).</li>
          <li>Accounts suspended or terminated due to verified fraud, spam abuse, or violation of our <Link to="/legal/acceptable-use">Acceptable Use Policy</Link>.</li>
          <li>Custom one-time enterprise consultancy engagements already delivered by SBF Consultancy (Pvt.) Ltd.</li>
        </ul>
      </section>

      <section id="timelines">
        <h2>6. Refund Processing Timelines via Swich</h2>
        <p>
          Once our billing team approves your refund request, we initiate the reversal immediately
          through <strong>Swich</strong>:
        </p>
        <ul>
          <li><strong>JazzCash / Easypaisa Wallets:</strong> Typically 2–4 business days.</li>
          <li><strong>RAAST / Local Bank Transfers:</strong> Typically 3–5 business days.</li>
          <li><strong>Visa / Mastercard Debit &amp; Credit Cards:</strong> Typically 5–10 business days depending on your issuing bank.</li>
        </ul>
      </section>

      <section id="how-to-request">
        <h2>7. How to Request a Refund</h2>
        <p>
          Email <strong>support@ummah-sync.space</strong> (or use our{' '}
          <Link to="/contact">Contact Us</Link> page) with:
        </p>
        <ol>
          <li>Your registered account email address.</li>
          <li>Your Swich order reference number (<code>US-SWICH-...</code>).</li>
          <li>A brief note explaining your refund request.</li>
        </ol>
        <p>
          Our team responds within <strong>2 business days</strong>. Also review our{' '}
          <Link to="/legal/payment-terms">Payment &amp; Billing Terms</Link> and{' '}
          <Link to="/checkout">Plans &amp; Swich Checkout</Link> page.
        </p>
      </section>
    </LegalLayout>
  );
}
