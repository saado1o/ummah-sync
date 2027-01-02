import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  requirePost,
  sendJson,
  handleRouteError,
} from '../_lib/security.js';

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'turnstile-verify', 30)) return;

  try {
    const body = await readJsonBody(req, 16_384);
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token || token.length < 10 || token.length > 4096) {
      sendJson(res, 400, { verified: false, error: 'Missing or invalid security check token.' });
      return;
    }

    const secret = (process.env.TURNSTILE_SECRET_KEY || '').trim();
    if (!secret) {
      sendJson(res, 503, { verified: false, error: 'Bot protection is not configured on the server.' });
      return;
    }

    const forwarded = req.headers['x-forwarded-for'];
    const remoteip = (Array.isArray(forwarded) ? forwarded[0] : forwarded || '').split(',')[0].trim();

    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token);
    if (remoteip) form.set('remoteip', remoteip);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: controller.signal,
      });
      if (!upstream.ok) {
        sendJson(res, 502, { verified: false, error: 'Security verification service unavailable.' });
        return;
      }
      const data = (await upstream.json()) as {
        success?: boolean;
        hostname?: string;
        'error-codes'?: string[];
      };

      if (!data.success) {
        sendJson(res, 403, {
          verified: false,
          error: 'Security check could not be verified. Please try again.',
          codes: data['error-codes'] || [],
        });
        return;
      }

      sendJson(res, 200, { verified: true, hostname: data.hostname || '' });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    handleRouteError(res, 'Turnstile verification', err);
  }
}
