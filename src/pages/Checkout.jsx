import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  CreditCard,
  Building2,
  Smartphone,
  Sparkles,
  Lock,
  ArrowRight,
  Clock,
} from 'lucide-react';

const PLANS = [
  {
    id: 'free',
    name: 'Personal',
    tagline: 'For families, friends & everyday chats',
    monthlyPkr: 0,
    annualPkr: 0,
    usdApprox: 'Free Forever',
    features: [
      'Unlimited private chats, voice & video calls',
      'Channels, Communities & Group Forum Topics',
      'Built-in Pak-LLM Personal AI Assistant',
      'App-Lock PIN & View-Once Privacy',
    ],
  },
  {
    id: 'starter',
    name: 'Business Starter',
    tagline: 'Essential tools for shops, mosques & teams',
    monthlyPkr: 1499,
    annualPkr: 14390,
    usdApprox: '~$5.40 / month',
    features: [
      'Verified Business Profile & Operating Hours',
      'Product & Service Catalog with In-Chat Cards',
      'Quick Replies (/), Greeting & Away Auto-Replies',
      'CRM Labels & Multi-Chat Broadcast Lists',
    ],
  },
  {
    id: 'pro_ai',
    name: 'Business Pro + Pak-LLM AI Agent',
    tagline: '24/7 custom-trained AI customer support',
    monthlyPkr: 3999,
    annualPkr: 38390,
    usdApprox: '~$14.40 / month',
    popular: true,
    features: [
      'Everything in Business Starter included',
      'Custom Pak-LLM AI Customer Support Agent',
      'Train on your FAQs, Policies & Product Catalog',
      'Bilingual English + Urdu Support & Live Sandbox',
      'Priority Support & Swich Auto-Invoicing',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise & Multi-Branch',
    tagline: 'For large organizations & institutions',
    monthlyPkr: 11999,
    annualPkr: 115190,
    usdApprox: '~$43 / month',
    features: [
      'Everything in Business Pro + Pak-LLM AI Agent',
      'Multi-agent seats & dedicated Pak-LLM SLA',
      'Compliance Audit Reports & Webhook Integration',
      'Dedicated SBF Consultancy Onboarding',
    ],
  },
];

const SWICH_METHODS = [
  { id: 'card', label: 'Visa / Mastercard', desc: 'Debit & Credit Cards via Swich', icon: CreditCard },
  { id: 'raast', label: 'RAAST / Bank Transfer', desc: 'Instant Pakistan Bank Transfer', icon: Building2 },
  { id: 'jazzcash', label: 'JazzCash Wallet', desc: 'Mobile Account Checkout', icon: Smartphone },
  { id: 'easypaisa', label: 'Easypaisa Wallet', desc: 'Mobile Account Checkout', icon: Smartphone },
];

export default function Checkout() {
  const [cycle, setCycle] = useState('monthly'); // monthly | annual
  const [selectedPlanId, setSelectedPlanId] = useState('pro_ai');
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const selectedPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[2];
  const amount = cycle === 'annual' ? selectedPlan.annualPkr : selectedPlan.monthlyPkr;

  const handleCheckout = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);

    if (selectedPlan.id === 'free') {
      setResult({
        status: 'free_active',
        message: 'Personal Ummah Sync is Free Forever! Open the app to start chatting immediately.',
      });
      return;
    }
    if (!agreed) {
      setError('Please agree to the Payment Terms and Refund Policy before continuing.');
      return;
    }
    if (!customerName.trim() || !customerEmail.trim()) {
      setError('Please enter your name/business name and billing email.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/swich/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan.id,
          cycle,
          paymentMethod,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not initialize Swich checkout.');
      } else if (data.status === 'ready' && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setResult(data);
      }
    } catch {
      setError('Network error while preparing Swich checkout. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="checkout-page" data-testid="swich-checkout-page">
      <div className="checkout-hero">
        <span className="pill-badge">
          <Sparkles size={14} /> Nominal Business Plans • Powered by Swich Payment Gateway
        </span>
        <h1>Business Suite &amp; Pak-LLM AI Agent Pricing</h1>
        <p>
          Personal messaging on Ummah Sync is free forever. Upgrade only when your business, mosque,
          or organization needs verified catalogs, broadcasts, and a 24/7 custom-trained Pak-LLM AI
          Customer Support Agent — priced fairly at nominal rates.
        </p>

        <div className="billing-cycle-toggle" role="group" aria-label="Billing cycle">
          <button
            type="button"
            className={cycle === 'monthly' ? 'active' : ''}
            onClick={() => setCycle('monthly')}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            className={cycle === 'annual' ? 'active' : ''}
            onClick={() => setCycle('annual')}
          >
            Annual Billing (Save 20%)
          </button>
        </div>
      </div>

      {/* PLAN CARDS */}
      <div className="pricing-grid">
        {PLANS.map((plan) => {
          const price = cycle === 'annual' ? plan.annualPkr : plan.monthlyPkr;
          const isSelected = selectedPlanId === plan.id;
          return (
            <div
              key={plan.id}
              data-testid={`plan-card-${plan.id}`}
              className={`pricing-card ${isSelected ? 'selected' : ''} ${plan.popular ? 'popular' : ''}`}
              onClick={() => setSelectedPlanId(plan.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setSelectedPlanId(plan.id);
              }}
            >
              {plan.popular && <span className="pricing-badge">Most Popular</span>}
              <h3>{plan.name}</h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>{plan.tagline}</p>
              <div className="pricing-price">
                {price === 0 ? 'PKR 0' : `PKR ${price.toLocaleString()}`}
                <small>{price === 0 ? '' : cycle === 'annual' ? ' / year' : ' / month'}</small>
              </div>
              <div className="pricing-usd">{plan.usdApprox}</div>
              <ul className="pricing-features">
                {plan.features.map((f) => (
                  <li key={f}>
                    <CheckCircle2 size={15} style={{ color: '#059669', flexShrink: 0, marginTop: 2 }} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className={isSelected ? 'btn-primary' : 'btn-secondary'}
                style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
              >
                {isSelected ? 'Selected Plan' : `Choose ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* SWICH CHECKOUT FORM & ORDER SUMMARY */}
      <div className="checkout-panel-grid">
        <form className="checkout-card" onSubmit={handleCheckout} data-testid="swich-checkout-form">
          <h2 style={{ fontSize: '1.35rem', color: 'var(--emerald-950)', marginBottom: '0.75rem' }}>
            Swich Secure Checkout
          </h2>

          <div className="swich-banner" data-testid="swich-partner-banner">
            <Clock size={20} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Payment Partner: Swich (Account Onboarding in Progress)</strong>
              <p style={{ margin: '4px 0 0', lineHeight: 1.5 }}>
                We are partnering with <strong>Swich</strong> to process secure Pakistani &amp;
                international payments (Visa/Mastercard, RAAST, JazzCash, Easypaisa). Live Swich
                merchant credentials are being finalized — submitting below reserves your plan with{' '}
                <strong>zero charge today</strong>.
              </p>
            </div>
          </div>

          <strong style={{ fontSize: '0.86rem', color: 'var(--ink-primary)' }}>
            1. Select Swich Payment Method
          </strong>
          <div className="swich-methods-grid">
            {SWICH_METHODS.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`swich-method-${m.id}`}
                  className={`swich-method-btn ${paymentMethod === m.id ? 'active' : ''}`}
                  onClick={() => setPaymentMethod(m.id)}
                >
                  <Icon size={18} style={{ color: '#059669', flexShrink: 0 }} />
                  <div>
                    <div>{m.label}</div>
                    <small style={{ fontWeight: 500, color: 'var(--ink-muted)', fontSize: '0.73rem' }}>
                      {m.desc}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>

          <strong style={{ fontSize: '0.86rem', color: 'var(--ink-primary)', display: 'block', marginBottom: 8 }}>
            2. Business &amp; Billing Details
          </strong>
          <div className="checkout-form-grid">
            <div className="checkout-field">
              <label htmlFor="checkout-name">Full Name or Business Name</label>
              <input
                id="checkout-name"
                data-testid="checkout-name-input"
                placeholder="e.g. Noor Halal Foods / SBF Desk"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required={selectedPlan.id !== 'free'}
              />
            </div>
            <div className="checkout-field">
              <label htmlFor="checkout-email">Billing Email Address</label>
              <input
                id="checkout-email"
                type="email"
                data-testid="checkout-email-input"
                placeholder="billing@yourbusiness.com"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                required={selectedPlan.id !== 'free'}
              />
            </div>
            <div className="checkout-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="checkout-phone">Mobile Number (for Swich / RAAST / Wallet receipt)</label>
              <input
                id="checkout-phone"
                data-testid="checkout-phone-input"
                placeholder="+92 300 1234567"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.84rem', marginBottom: 16, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              I agree to the{' '}
              <Link to="/legal/payment-terms" style={{ color: '#059669', fontWeight: 700 }}>
                Payment &amp; Billing Terms
              </Link>{' '}
              and{' '}
              <Link to="/legal/refund-policy" style={{ color: '#059669', fontWeight: 700 }}>
                Refund &amp; Cancellation Policy
              </Link>{' '}
              operated by SBF Consultancy (Pvt.) Ltd.
            </span>
          </label>

          {error && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fef2f2', color: '#991b1b', fontSize: '0.85rem', marginBottom: 12 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary"
            data-testid="swich-checkout-submit-btn"
            disabled={submitting}
            style={{ width: '100%', justifyContent: 'center', padding: '13px 18px', fontSize: '0.96rem' }}
          >
            <Lock size={16} />
            {submitting
              ? 'Preparing Swich Checkout…'
              : selectedPlan.id === 'free'
                ? 'Continue Free in Ummah Sync'
                : `Proceed with Swich (PKR ${amount.toLocaleString()})`}
            <ArrowRight size={16} />
          </button>

          {result && (
            <div className="checkout-result-box" data-testid="swich-checkout-result" role="status">
              <strong>
                {result.status === 'pending_gateway_activation'
                  ? `Order Reserved: ${result.orderRef}`
                  : 'Plan Ready'}
              </strong>
              <p style={{ marginTop: 6, lineHeight: 1.5 }}>{result.message}</p>
            </div>
          )}
        </form>

        {/* ORDER SUMMARY */}
        <div className="checkout-card">
          <h3 style={{ fontSize: '1.15rem', color: 'var(--emerald-950)', marginBottom: '0.75rem' }}>
            Order Summary
          </h3>
          <div className="checkout-summary-row">
            <span>Selected Plan</span>
            <strong>{selectedPlan.name}</strong>
          </div>
          <div className="checkout-summary-row">
            <span>Billing Cycle</span>
            <strong style={{ textTransform: 'capitalize' }}>{cycle}</strong>
          </div>
          <div className="checkout-summary-row">
            <span>Payment Gateway</span>
            <strong>Swich ({paymentMethod.toUpperCase()})</strong>
          </div>
          <div className="checkout-summary-row">
            <span>Merchant of Record</span>
            <strong>SBF Consultancy (Pvt.) Ltd.</strong>
          </div>
          <div className="checkout-summary-total">
            <span>Total Due</span>
            <span>PKR {amount.toLocaleString()}</span>
          </div>
          <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', marginTop: 8, lineHeight: 1.5 }}>
            <ShieldCheck size={14} style={{ display: 'inline', verticalAlign: 'middle', color: '#059669' }} />{' '}
            Ummah Sync never stores your full card number, CVV, or mobile wallet PIN. All transactions
            are encrypted and processed directly by Swich.
          </p>
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
            <Link to="/legal/payment-terms" style={{ color: '#059669', fontWeight: 600 }}>
              Read Payment &amp; Billing Terms →
            </Link>
            <Link to="/legal/refund-policy" style={{ color: '#059669', fontWeight: 600 }}>
              Read Refund &amp; Cancellation Policy →
            </Link>
            <Link to="/app" style={{ color: 'var(--emerald-950)', fontWeight: 700, marginTop: 4 }}>
              ← Back to Ummah Sync App
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
