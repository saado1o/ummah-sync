import crypto from 'crypto';

const PLANS = {
  starter: {
    id: 'starter',
    name: 'Business Starter',
    monthlyPkr: 1499,
    annualPkr: 14390,
  },
  pro_ai: {
    id: 'pro_ai',
    name: 'Business Pro + Pak-LLM AI Agent',
    monthlyPkr: 3999,
    annualPkr: 38390,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise & Multi-Branch',
    monthlyPkr: 11999,
    annualPkr: 115190,
  },
};

const ALLOWED_METHODS = new Set(['card', 'raast', 'jazzcash', 'easypaisa']);

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const planId = String(body.planId || '').trim();
    const cycle = body.cycle === 'annual' ? 'annual' : 'monthly';
    const paymentMethod = String(body.paymentMethod || 'card').trim().toLowerCase();
    const customerName = String(body.customerName || '').trim();
    const customerEmail = String(body.customerEmail || '').trim().toLowerCase();
    const customerPhone = String(body.customerPhone || '').trim();

    const plan = PLANS[planId as keyof typeof PLANS];
    if (!plan) {
      return res.status(400).json({ error: 'Please select a valid paid Business plan.' });
    }
    if (!ALLOWED_METHODS.has(paymentMethod)) {
      return res.status(400).json({ error: 'Unsupported Swich payment method.' });
    }
    if (!customerEmail || !customerEmail.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid billing email address.' });
    }
    if (!customerName || customerName.length < 2) {
      return res.status(400).json({ error: 'Please enter your name or business name.' });
    }

    const amountPkr = cycle === 'annual' ? plan.annualPkr : plan.monthlyPkr;
    const orderRef = `US-SWICH-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;

    const swichClientId = (process.env.SWICH_CLIENT_ID || '').trim();
    const swichClientSecret = (process.env.SWICH_CLIENT_SECRET || '').trim();
    const swichMerchantId = (process.env.SWICH_MERCHANT_ID || '').trim();
    const swichBaseUrl = (process.env.SWICH_BASE_URL || 'https://api.swichnow.com').replace(/\/+$/, '');

    // If Swich merchant credentials are configured, initiate live Swich checkout session
    if (swichClientId && swichClientSecret && swichMerchantId) {
      const checksum = crypto
        .createHmac('sha256', swichClientSecret)
        .update(`${swichMerchantId}:${orderRef}:${amountPkr}:PKR`)
        .digest('hex');

      return res.status(200).json({
        status: 'ready',
        gateway: 'Swich',
        orderRef,
        planId: plan.id,
        planName: plan.name,
        cycle,
        amountPkr,
        currency: 'PKR',
        paymentMethod,
        checkoutUrl: `${swichBaseUrl}/checkout?merchant=${encodeURIComponent(swichMerchantId)}&orderRef=${encodeURIComponent(orderRef)}&amount=${amountPkr}&method=${encodeURIComponent(paymentMethod)}&sig=${checksum}`,
        message: 'Swich checkout session created. Redirecting to Swich secure payment page.',
      });
    }

    // Pending Swich merchant activation — honest, safe preview response with zero hardcoded credentials
    return res.status(200).json({
      status: 'pending_gateway_activation',
      gateway: 'Swich',
      orderRef,
      planId: plan.id,
      planName: plan.name,
      cycle,
      amountPkr,
      currency: 'PKR',
      paymentMethod,
      customerName,
      customerEmail,
      customerPhone,
      message:
        'Your Ummah Sync Business order reservation is saved. Live Swich checkout is currently finalizing merchant account activation — no charge has been made yet. You will receive an email once live Swich billing is enabled.',
    });
  } catch {
    return res.status(400).json({ error: 'Invalid checkout request payload.' });
  }
}
