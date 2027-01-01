import crypto from 'node:crypto';

export type PakLlmWebhookEventType =
  | 'chat.completed'
  | 'voice.synthesized'
  | 'voice.transcribed'
  | 'voice.turn_completed'
  | 'voice.call_ended'
  | 'video_ai.turn_completed'
  | 'video_ai.session_started'
  | 'video_ai.session_ended'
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
  'voice.call_ended',
  'video_ai.turn_completed',
  'video_ai.session_started',
  'video_ai.session_ended',
  'search.completed',
  'rag.enriched',
  'workflow.completed',
]);

// Bounded in-memory idempotency cache (fast-path within serverless/server lifetime)
const processedEventIds = new Map<string, number>();
const MAX_CACHE_SIZE = 2000;

/**
 * Verifies the `x-pakllm-signature-256` header using HMAC-SHA256 + timingSafeEqual.
 * Supports both timestamped signatures (`HMAC-SHA256(secret, timestamp + rawBody)`)
 * when `x-pakllm-timestamp` is provided and direct raw-body signatures, stripping
 * any optional `sha256=` prefix before constant-time comparison.
 */
export function verifyPakLlmSignature(
  rawBody: string | Buffer,
  signatureHeader: string | string[] | undefined,
  secret: string | undefined,
  timestampHeader?: string | string[] | undefined
): boolean {
  if (!secret || !signatureHeader) return false;
  const headerVal = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  const providedHex = headerVal.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const bodyText = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const tsVal = Array.isArray(timestampHeader) ? timestampHeader[0] : timestampHeader;
  // Pak-LLM signs the raw request body and sends x-pakllm-timestamp as event
  // metadata. Some older/receiver-side integrations also sign timestamp+body.
  // Accept both canonical formats while keeping constant-time comparison.
  const candidates = [bodyText];
  if (tsVal && String(tsVal).trim()) {
    candidates.push(`${String(tsVal).trim()}${bodyText}`);
  }

  const providedBuf = Buffer.from(providedHex, 'hex');
  for (const payload of candidates) {
    const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}

export function computePakLlmSignature(
  rawBody: string | Buffer,
  secret: string,
  timestamp?: string
): string {
  const payload = timestamp
    ? `${timestamp}${Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody}`
    : rawBody;
  return `sha256=${crypto.createHmac('sha256', secret).update(payload).digest('hex')}`;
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
