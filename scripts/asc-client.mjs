import fs from 'node:fs';
import crypto from 'node:crypto';

const KEY_PATH = process.env.ASC_KEY_PATH || 'C:/e-learningproject/AuthKey_948GHRQ3NH.p8';
const KEY_ID = process.env.ASC_KEY_ID || '948GHRQ3NH';
const ISSUER_ID = process.env.ASC_ISSUER_ID || '8a515792-bf5b-424c-b39b-9c6a941c71bb';
const BASE = 'https://api.appstoreconnect.apple.com';

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

export function makeJwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: KEY_ID, typ: 'JWT' };
  const payload = { iss: ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = fs.readFileSync(KEY_PATH, 'utf8');
  const sig = crypto.sign('sha256', Buffer.from(signingInput), { key, dsaEncoding: 'ieee-p1363' });
  return `${signingInput}.${sig.toString('base64url')}`;
}

export async function asc(method, path, body, { raw = false, contentType = 'application/json' } = {}) {
  const url = path.startsWith('http') ? path : `${BASE}${path}`;
  const headers = { Authorization: `Bearer ${makeJwt()}` };
  let payload;
  if (raw) {
    headers['Content-Type'] = contentType;
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(url, { method, headers, body: payload });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = text; }
  if (!res.ok) {
    const err = new Error(`ASC ${method} ${path} -> ${res.status}: ${typeof data === 'string' ? data.slice(0, 500) : JSON.stringify(data).slice(0, 800)}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
