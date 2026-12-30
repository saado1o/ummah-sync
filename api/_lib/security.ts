import type { IncomingMessage, ServerResponse } from 'node:http';

export const ALLOWED_MODELS = new Set([
  'pak-llm-v1-genesis',
  'pak-llm-v2-azaadi',
  'pak-llm-v3-ummah',
]);
export const ALLOWED_ROLES = new Set(['system', 'user', 'assistant', 'tool']);
export const ALLOWED_VERTICALS = new Set(['all', 'ai', 'news', 'academic', 'pakistan']);

type RateBucket = { count: number; reset: number };
const globalStore = globalThis as unknown as { __ummahRateBuckets?: Map<string, RateBucket> };
const buckets: Map<string, RateBucket> = globalStore.__ummahRateBuckets || new Map();
globalStore.__ummahRateBuckets = buckets;

export function applySecurityHeaders(res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

export function enforceRateLimit(
  req: IncomingMessage,
  res: ServerResponse,
  bucketName: string,
  maxRequests = 40,
  windowMs = 60_000,
): boolean {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded || '')
    .split(',')[0]
    .trim() || (req.socket?.remoteAddress || 'unknown');
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [key, value] of buckets) {
      if (value.reset <= now) buckets.delete(key);
    }
  }
  const key = `${bucketName}:${ip}`;
  let bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    bucket = { count: 0, reset: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  res.setHeader('X-RateLimit-Limit', String(maxRequests));
  res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - bucket.count)));
  if (bucket.count > maxRequests) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.reset - now) / 1000))));
    sendJson(res, 429, { error: 'Too many requests. Please slow down and try again shortly.' });
    return false;
  }
  return true;
}

export class RequestError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
  }
}

export async function readJsonBody(
  req: IncomingMessage & { body?: unknown },
  maxBytes = 262_144,
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    const encoded = Buffer.byteLength(JSON.stringify(req.body));
    if (encoded > maxBytes) throw new RequestError('Payload too large', 413);
    return req.body as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
    total += buf.length;
    if (total > maxBytes) throw new RequestError('Payload too large', 413);
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new RequestError('JSON body must be an object');
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof RequestError) throw err;
    throw new RequestError('Malformed JSON body');
  }
}

export function requirePost(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method === 'POST') return true;
  res.setHeader('Allow', 'POST');
  sendJson(res, 405, { error: 'Method Not Allowed' });
  return false;
}

export function boundedString(value: unknown, maxLength: number, required = false): string {
  if (value === undefined || value === null) {
    if (required) throw new RequestError('A required text field is missing');
    return '';
  }
  if (typeof value !== 'string') throw new RequestError('Expected a text value');
  const trimmed = value.trim();
  if (required && !trimmed) throw new RequestError('A required text field is empty');
  if (value.length > maxLength) throw new RequestError(`Text field exceeds ${maxLength} characters`);
  return trimmed;
}

export function validateModel(value: unknown, required = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw new RequestError('Model is required');
    return undefined;
  }
  const model = String(value);
  if (!ALLOWED_MODELS.has(model)) throw new RequestError('Unsupported model');
  return model;
}

export function validateChatMessages(
  messages: unknown,
  prompt: unknown,
): Array<{ role: string; content: string }> {
  if (messages !== undefined && !Array.isArray(messages)) {
    throw new RequestError('messages must be an array');
  }
  const source = Array.isArray(messages) && messages.length > 0
    ? messages
    : [{ role: 'user', content: typeof prompt === 'string' ? prompt : '' }];
  if (source.length > 40) throw new RequestError('Too many messages (max 40)');
  let total = 0;
  const normalized: Array<{ role: string; content: string }> = [];
  for (const item of source) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new RequestError('Each message must be an object');
    }
    const record = item as Record<string, unknown>;
    if (!ALLOWED_ROLES.has(String(record.role))) throw new RequestError('Invalid message role');
    if (typeof record.content !== 'string') throw new RequestError('Message content must be a string');
    if (record.content.length > 8000) throw new RequestError('Message content exceeds 8000 characters');
    total += record.content.length;
    if (total > 60_000) throw new RequestError('Conversation is too long');
    normalized.push({ role: String(record.role), content: record.content });
  }
  if (!normalized.some((m) => m.content.trim())) throw new RequestError('At least one non-empty message is required');
  return normalized;
}

export function handleRouteError(res: ServerResponse, label: string, err: unknown): void {
  if (res.writableEnded) return;
  if (err instanceof RequestError) {
    sendJson(res, err.status, { error: err.message });
    return;
  }
  console.error(`[${label}] request failed`);
  sendJson(res, 502, { error: `${label} is temporarily unavailable` });
}
