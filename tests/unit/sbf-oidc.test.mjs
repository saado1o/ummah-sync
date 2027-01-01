import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  DEFAULT_SBF_ISSUER,
  generateCodeVerifier,
  computeS256Challenge,
  createAuthTransaction,
  buildAuthorizationUrl,
  validateCallbackParams,
  signCookiePayload,
  verifyCookiePayload,
  serializeCookie,
  verifyIdToken,
  buildLogoutUrl,
  sanitizeReturnPath,
  readSessionFromRequest,
  exchangeAuthorizationCode,
  logoutSbfSession,
  SESSION_COOKIE_NAME,
} from '../../src/lib/auth/sbfOidc.ts';

test('PKCE S256 generates high-entropy code_verifier and valid SHA-256 base64url challenge', () => {
  const v1 = generateCodeVerifier();
  const v2 = generateCodeVerifier();
  assert.notEqual(v1, v2);
  assert.ok(v1.length >= 43 && v1.length <= 128);

  const expected = crypto.createHash('sha256').update(v1, 'ascii').digest('base64url');
  assert.equal(computeS256Challenge(v1), expected);
  assert.throws(() => computeS256Challenge('too-short'), /between 43 and 128/);
});

test('Authorization URL enforces OAuth 2.1 code + PKCE S256 + state + nonce + signup hint', () => {
  const config = {
    issuer: DEFAULT_SBF_ISSUER,
    clientId: 'ummah-sync-web',
    clientSecret: 'test-secret',
    redirectUri: 'https://ummah-sync.space/api/auth/callback',
    scopes: 'openid profile email',
    sessionSecret: 'session-secret-key',
  };

  const { tx, codeChallenge } = createAuthTransaction('signup', '/app');
  const authUrl = new URL(buildAuthorizationUrl(config, tx, codeChallenge));

  assert.equal(authUrl.origin, 'https://auth.git-pub.space');
  assert.equal(authUrl.pathname, '/oauth2/authorize');
  assert.equal(authUrl.searchParams.get('response_type'), 'code');
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(authUrl.searchParams.get('code_challenge'), codeChallenge);
  assert.equal(authUrl.searchParams.get('state'), tx.state);
  assert.equal(authUrl.searchParams.get('nonce'), tx.nonce);
  assert.equal(authUrl.searchParams.get('screen_hint'), 'signup');
});

test('Callback validation enforces RFC 9207 issuer, state, expiration, and rejects invalid callbacks', () => {
  const { tx } = createAuthTransaction('signin', '/app');

  // Valid callback
  const valid = validateCallbackParams({
    code: 'auth_code_12345',
    state: tx.state,
    iss: 'https://auth.git-pub.space',
    expectedIssuer: DEFAULT_SBF_ISSUER,
    tx,
  });
  assert.equal(valid.ok, true);

  // Wrong issuer (RFC 9207 mix-up attack)
  const wrongIss = validateCallbackParams({
    code: 'auth_code_12345',
    state: tx.state,
    iss: 'https://evil.example.com',
    expectedIssuer: DEFAULT_SBF_ISSUER,
    tx,
  });
  assert.equal(wrongIss.ok, false);
  if (!wrongIss.ok) assert.equal(wrongIss.code, 'invalid_issuer');

  // Mismatched state (CSRF)
  const wrongState = validateCallbackParams({
    code: 'auth_code_12345',
    state: 'forged-state',
    iss: 'https://auth.git-pub.space',
    expectedIssuer: DEFAULT_SBF_ISSUER,
    tx,
  });
  assert.equal(wrongState.ok, false);
  if (!wrongState.ok) assert.equal(wrongState.code, 'invalid_state');

  // User cancelled sign-in
  const denied = validateCallbackParams({
    error: 'access_denied',
    expectedIssuer: DEFAULT_SBF_ISSUER,
    tx,
  });
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.code, 'access_denied');

  // Open redirect prevention
  assert.equal(sanitizeReturnPath('https://evil.com/phish'), '/app');
  assert.equal(sanitizeReturnPath('//evil.com'), '/app');
  assert.equal(sanitizeReturnPath('/admin'), '/admin');
});

test('verifyIdToken validates RS256 JWKS signature, iss, aud, exp, and nonce', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const kid = 'sbf-key-test-1';
  const jwksMap = new Map([[kid, publicKey]]);

  const signJwt = (payload) => {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${body}`, 'utf8'), privateKey).toString('base64url');
    return `${header}.${body}.${sig}`;
  };

  const now = Math.floor(Date.now() / 1000);
  const validToken = signJwt({
    sub: 'sbf-user-42',
    iss: 'https://auth.git-pub.space',
    aud: 'ummah-sync-web',
    exp: now + 3600,
    iat: now,
    nonce: 'nonce-abc-123',
    email: 'saad@git-pub.space',
    name: 'Saad Bin Farrukh',
  });

  const claims = await verifyIdToken(validToken, {
    issuer: 'https://auth.git-pub.space',
    clientId: 'ummah-sync-web',
    expectedNonce: 'nonce-abc-123',
    jwksMap,
    nowSeconds: now,
  });
  assert.equal(claims.sub, 'sbf-user-42');
  assert.equal(claims.email, 'saad@git-pub.space');

  // Reject wrong nonce
  await assert.rejects(
    () =>
      verifyIdToken(validToken, {
        issuer: 'https://auth.git-pub.space',
        clientId: 'ummah-sync-web',
        expectedNonce: 'different-nonce',
        jwksMap,
        nowSeconds: now,
      }),
    /nonce mismatch/i
  );

  // Reject expired token
  const expiredToken = signJwt({
    sub: 'sbf-user-42',
    iss: 'https://auth.git-pub.space',
    aud: 'ummah-sync-web',
    exp: now - 10,
    nonce: 'nonce-abc-123',
  });
  await assert.rejects(
    () =>
      verifyIdToken(expiredToken, {
        issuer: 'https://auth.git-pub.space',
        clientId: 'ummah-sync-web',
        expectedNonce: 'nonce-abc-123',
        jwksMap,
        nowSeconds: now,
      }),
    /expired/i
  );
});

test('BFF HttpOnly Secure SameSite=Lax cookie round-trip, tamper rejection, and logout URL', () => {
  const secret = 'super-secret-hmac-key';
  const session = {
    uid: 'sbf-user-99',
    sub: 'sbf-user-99',
    email: 'member@git-pub.space',
    displayName: 'SBF Member',
    issuer: DEFAULT_SBF_ISSUER,
    issuedAt: Date.now(),
    expiresAt: Date.now() + 3600_000,
  };

  const signed = signCookiePayload(session, secret);
  const setCookie = serializeCookie(SESSION_COOKIE_NAME, signed, { maxAge: 3600, httpOnly: true, secure: true, sameSite: 'Lax' });
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);

  const verified = verifyCookiePayload(signed, secret);
  assert.equal(verified?.email, 'member@git-pub.space');
  assert.equal(verifyCookiePayload(`${signed}tampered`, secret), null);

  const hydrated = readSessionFromRequest(
    { headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}` } },
    {
      issuer: DEFAULT_SBF_ISSUER,
      clientId: 'ummah-sync-web',
      clientSecret: '',
      redirectUri: 'https://ummah-sync.space/api/auth/callback',
      scopes: 'openid profile email',
      sessionSecret: secret,
    }
  );
  assert.equal(hydrated?.email, 'member@git-pub.space');

  const logoutUrl = new URL(
    buildLogoutUrl(
      {
        issuer: DEFAULT_SBF_ISSUER,
        clientId: 'ummah-sync-web',
        clientSecret: '',
        redirectUri: 'https://ummah-sync.space/api/auth/callback',
        scopes: 'openid profile email',
        sessionSecret: secret,
      },
      'https://ummah-sync.space/app',
      'id-token-hint-xyz'
    )
  );
  assert.equal(logoutUrl.origin, 'https://auth.git-pub.space');
  assert.equal(logoutUrl.pathname, '/oauth2/logout');
  assert.equal(logoutUrl.searchParams.get('post_logout_redirect_uri'), 'https://ummah-sync.space/app');
});


test('verifyIdToken supports auth.git-pub.space HS256 (client_secret & IdP-internal oct JWKS over TLS)', async () => {
  const now = Math.floor(Date.now() / 1000);
  const makeHs256 = (payload, secret, kid = 'sbf-oidc-key-2026-12') => {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid })).toString('base64url');
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`, 'utf8').digest('base64url');
    return `${header}.${body}.${sig}`;
  };

  // Case 1: HS256 signed with client_secret
  const clientSecretToken = makeHs256(
    {
      sub: 'sbf-user-hs1',
      iss: 'https://auth.git-pub.space',
      aud: 'sbf-web-ummah-sync',
      exp: now + 3600,
      nonce: 'nonce-hs-1',
      email: 'saad@git-pub.space',
    },
    'my-client-secret'
  );
  const c1 = await verifyIdToken(clientSecretToken, {
    issuer: 'https://auth.git-pub.space',
    clientId: 'sbf-web-ummah-sync',
    clientSecret: 'my-client-secret',
    expectedNonce: 'nonce-hs-1',
    nowSeconds: now,
  });
  assert.equal(c1.email, 'saad@git-pub.space');

  // Case 2: HS256 signed with IdP-internal key (kty:"oct" kid in JWKS) received directly from TLS token endpoint
  const idpInternalToken = makeHs256(
    {
      sub: 'sbf-user-hs2',
      iss: 'https://auth.git-pub.space',
      aud: 'sbf-web-ummah-sync',
      exp: now + 3600,
      nonce: 'nonce-hs-2',
      email: 'saad@git-pub.space',
    },
    'idp-internal-master-key',
    'sbf-oidc-key-2026-12'
  );
  const c2 = await verifyIdToken(idpInternalToken, {
    issuer: 'https://auth.git-pub.space',
    clientId: 'sbf-web-ummah-sync',
    clientSecret: 'different-client-secret',
    expectedNonce: 'nonce-hs-2',
    receivedFromTlsTokenEndpoint: true,
    octKids: new Set(['sbf-oidc-key-2026-12']),
    nowSeconds: now,
  });
  assert.equal(c2.sub, 'sbf-user-hs2');

  // Reject HS256 token with a kid that is not published in JWKS oct metadata
  const unknownKid = makeHs256(
    {
      sub: 'sbf-user-hs3',
      iss: 'https://auth.git-pub.space',
      aud: 'sbf-web-ummah-sync',
      exp: now + 3600,
      nonce: 'nonce-hs-3',
    },
    'idp-internal-master-key',
    'attacker-kid'
  );
  await assert.rejects(
    () =>
      verifyIdToken(unknownKid, {
        issuer: 'https://auth.git-pub.space',
        clientId: 'sbf-web-ummah-sync',
        expectedNonce: 'nonce-hs-3',
        receivedFromTlsTokenEndpoint: true,
        octKids: new Set(['sbf-oidc-key-2026-12']),
        nowSeconds: now,
      }),
    /kid not recognized/i
  );
});

test('exchangeAuthorizationCode posts JSON to auth.git-pub.space token endpoint and parses token bundle', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(
      JSON.stringify({
        token_type: 'Bearer',
        access_token: 'access-token-123',
        id_token: 'id-token-456',
        refresh_token: 'refresh-789',
        expires_in: 900,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  try {
    const tokens = await exchangeAuthorizationCode(
      {
        issuer: 'https://auth.git-pub.space',
        clientId: 'sbf-web-ummah-sync',
        clientSecret: 'test-secret',
        redirectUri: 'https://ummah-sync.space/api/auth/sbf/callback',
        scopes: 'openid profile email',
        sessionSecret: 'x',
      },
      'code-abc',
      'a'.repeat(64)
    );
    assert.equal(tokens.access_token, 'access-token-123');
    assert.equal(tokens.id_token, 'id-token-456');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://auth.git-pub.space/oauth2/token');
    assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
    const sent = JSON.parse(calls[0].init.body);
    assert.equal(sent.grant_type, 'authorization_code');
    assert.equal(sent.code, 'code-abc');
    assert.equal(sent.client_id, 'sbf-web-ummah-sync');
    assert.equal(sent.client_secret, 'test-secret');
    assert.equal(sent.code_verifier, 'a'.repeat(64));
    assert.equal(sent.redirect_uri, 'https://ummah-sync.space/api/auth/sbf/callback');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('exchangeAuthorizationCode falls back to form encoding for standard OIDC providers', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) {
      return new Response(JSON.stringify({ detail: 'unsupported content type' }), { status: 415 });
    }
    return new Response(
      JSON.stringify({ access_token: 'at', id_token: 'it' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };
  try {
    const tokens = await exchangeAuthorizationCode(
      {
        issuer: 'https://auth.git-pub.space',
        clientId: 'sbf-web-ummah-sync',
        clientSecret: 'test-secret',
        redirectUri: 'https://ummah-sync.space/api/auth/sbf/callback',
        scopes: 'openid',
        sessionSecret: 'x',
      },
      'code-xyz',
      'b'.repeat(64)
    );
    assert.equal(tokens.access_token, 'at');
    assert.equal(calls.length, 2);
    assert.equal(calls[1].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('logoutSbfSession calls POST /oauth2/logout with Bearer token (JSON API, no browser redirect)', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ logged_out: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    await logoutSbfSession(
      {
        issuer: 'https://auth.git-pub.space',
        clientId: 'sbf-web-ummah-sync',
        clientSecret: 'test-secret',
        redirectUri: 'https://ummah-sync.space/api/auth/sbf/callback',
        scopes: 'openid',
        sessionSecret: 'x',
      },
      'access-token-abc'
    );
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://auth.git-pub.space/oauth2/logout');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer access-token-abc');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
