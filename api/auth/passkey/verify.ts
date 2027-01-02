import {
  verifySbfPasskeyAssertion,
  SBF_PASSKEY_ISSUER,
  SBF_PASSKEY_PRODUCT_ID,
  STEPUP_COOKIE_NAME,
  STEPUP_MAX_AGE_SECONDS,
  type SbfPasskeyFeature,
  type SbfPasskeyPurpose,
} from '../../../src/lib/auth/sbfPasskey.js';
import {
  getSbfOidcConfig,
  signCookiePayload,
  serializeCookie,
  isSecureRequest,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  type SbfUserSession,
} from '../../../src/lib/auth/sbfOidc.js';

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const token = String(body.token || body.assertionToken || '').trim();
    const expectedFeature = String(body.expectedFeature || body.feature || 'member-login') as SbfPasskeyFeature;
    const expectedPurpose = String(body.expectedPurpose || body.purpose || 'login') as SbfPasskeyPurpose;
    const provider = String(body.provider || 'sbf-passkey');
    const remember = body.remember !== false;

    const result = await verifySbfPasskeyAssertion({
      token,
      expectedFeature,
      expectedPurpose,
      provider,
    });

    if (!result.ok || !result.claims) {
      return res.status(result.status).json({
        verified: false,
        code: result.code || 'verification_failed',
        error: result.error || 'SBF Passkey verification failed.',
      });
    }

    const config = getSbfOidcConfig();
    const secure = isSecureRequest(req);
    const cookiesToSet: string[] = [];

    if (expectedFeature === 'member-login' && expectedPurpose === 'login') {
      const now = Date.now();
      const session: SbfUserSession = {
        uid: `sbf-pk:${result.claims.sub}`,
        sub: result.claims.sub,
        email: result.claims.email,
        displayName: result.claims.displayName,
        emailVerified: true,
        issuer: SBF_PASSKEY_ISSUER,
        issuedAt: now,
        expiresAt: now + (remember ? SESSION_MAX_AGE_SECONDS : 60 * 60 * 12) * 1000,
      };
      const signed = signCookiePayload(session, config.sessionSecret);
      cookiesToSet.push(
        serializeCookie(SESSION_COOKIE_NAME, signed, {
          httpOnly: true,
          secure,
          sameSite: 'Lax',
          maxAge: remember ? SESSION_MAX_AGE_SECONDS : undefined,
        })
      );
    } else {
      const grant = {
        productId: SBF_PASSKEY_PRODUCT_ID,
        feature: result.claims.feature,
        purpose: result.claims.purpose,
        sub: result.claims.sub,
        aal: result.claims.aal,
        verifiedAt: result.claims.verifiedAt,
        expiresAt: Date.now() + STEPUP_MAX_AGE_SECONDS * 1000,
      };
      const signedGrant = signCookiePayload(grant, config.sessionSecret);
      cookiesToSet.push(
        serializeCookie(STEPUP_COOKIE_NAME, signedGrant, {
          httpOnly: true,
          secure,
          sameSite: 'Lax',
          maxAge: STEPUP_MAX_AGE_SECONDS,
        })
      );
    }

    if (cookiesToSet.length > 0) {
      res.setHeader('Set-Cookie', cookiesToSet);
    }

    return res.status(200).json({
      verified: true,
      productId: SBF_PASSKEY_PRODUCT_ID,
      feature: result.claims.feature,
      purpose: result.claims.purpose,
      provider: result.claims.provider,
      aal: result.claims.aal,
      user: {
        uid: `sbf-pk:${result.claims.sub}`,
        sub: result.claims.sub,
        email: result.claims.email,
        displayName: result.claims.displayName,
        provider: result.claims.provider,
      },
    });
  } catch {
    return res.status(400).json({ verified: false, error: 'Malformed passkey verification request.' });
  }
}
