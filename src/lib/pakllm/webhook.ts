import crypto from 'node:crypto';

export type PakLlmWebhookEventType =
  | 'chat.completed'
  | 'voice.synthesized'
  | 'voice.transcribed'
  | 'voice.turn_completed'
  | 'search.completed'
  | 'rag.enriched'
  | 'workflow.completed';

export interface PakLlmWebhookEvent {
  id?: string;
  event?: PakLlmWebhookEventType | string;
  type?: PakLlmWebhookEventType | string;
  timestamp?: string | number;
  data?: Record<string, unknown>;
}

export interface WebhookProcessResult {
  received: true;
  eventId: string;
  eventType: string;
  duplicate: boolean;
  handled: boolean;
}

const SUPPORTED_EVENTS = new Set<string>([
  'chat.completed',
  'voice.synthesized',
  'voice.transcribed',
  'voice.turn_completed',
  'search.completed',
  'rag.enriched',
  'workflow.completed',
]);

// Bounded in-memory idempotency cache (fast-path within serverless/server lifetime)
const processedEventIds = new Map<string, number>();
const MAX_CACHE_SIZE = 2000;

/**
 * Verifies the `x-pakllm-signature-256` header using HMAC-SHA256 + timingSafeEqual.
 * Strips any optional `sha256=` prefix before constant-time comparison.
 */
export function verifyPakLlmSignature(
  rawBody: string | Buffer,
  signatureHeader: string | string[] | undefined,
  secret: string | undefined
): boolean {
  if (!secret || !signatureHeader) return false;
  const headerVal = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  const providedHex = headerVal.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function computePakLlmSignature(rawBody: string | Buffer, secret: string): string {
  return `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

export async function dispatchPakLlmWebhookEvent(
  event: PakLlmWebhookEvent,
  rawBody: string,
  persistFn?: (record: Record<string, unknown>) => Promise<void>
): Promise<WebhookProcessResult> {
  const eventType = String(event.type || event.event || 'unknown').slice(0, 100);
  const rawId = typeof event.id === 'string' || typeof event.id === 'number' ? String(event.id).slice(0, 128) : '';
  const eventId =
    rawId ||
    crypto.createHash('sha256').update(`${eventType}:${rawBody}`).digest('hex').slice(0, 24);

  if (processedEventIds.has(eventId)) {
    return { received: true, eventId, eventType, duplicate: true, handled: true };
  }

  // Bound the cache and drop entries older than 24h (replay window).
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [key, seenAt] of processedEventIds) {
    if (processedEventIds.size <= MAX_CACHE_SIZE && seenAt > cutoff) break;
    processedEventIds.delete(key);
  }
  processedEventIds.set(eventId, Date.now());

  const handled = SUPPORTED_EVENTS.has(eventType);

  if (persistFn) {
    await persistFn({
      eventId,
      eventType,
      handled,
      timestamp: event.timestamp ?? Date.now(),
      data: event.data ?? {},
      receivedAt: new Date().toISOString(),
    });
  }

  return { received: true, eventId, eventType, duplicate: false, handled };
}

export function clearWebhookIdempotencyCache(): void {
  processedEventIds.clear();
}
