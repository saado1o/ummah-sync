/**
 * Unified Server-Side Pak-LLM Sovereign AI Client (https://pak-llm.com)
 * Server-only module — NEVER import in browser/client bundles.
 * Sends Authorization: Bearer <PAK_LLM_API_KEY>, Content-Type: application/json,
 * and Origin: https://ummah-sync.space.
 */

export type PakLlmModelId =
  | 'pak-llm-v1-genesis'
  | 'pak-llm-v2-azaadi'
  | 'pak-llm-v3-ummah';

export type PakLlmRole = 'system' | 'user' | 'assistant' | 'tool';

export interface PakLlmChatMessage {
  role: PakLlmRole;
  content: string;
}

export interface PakLlmModelInfo {
  id: PakLlmModelId | string;
  object?: string;
  owned_by?: string;
  description?: string;
}

export interface PakLlmModelsResponse {
  object?: string;
  data: PakLlmModelInfo[];
}

export interface ChatCompletionGuidelines {
  tone?: string;
  style?: string;
}

export interface ChatCompletionRequest {
  model?: PakLlmModelId;
  messages?: PakLlmChatMessage[];
  input?: string;
  guidelines?: ChatCompletionGuidelines;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  incognito?: boolean;
}

export interface ChatCompletionResponse {
  id?: string;
  model: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string };
    finish_reason?: string;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

export interface VoiceTranscribeRequest {
  audio?: string;
  audioBase64?: string;
  audioUrl?: string;
  language?: string;
  format?: 'text' | 'json' | 'srt' | 'vtt' | string;
  mimeType?: string;
}

export interface VoiceSynthesizeRequest {
  text: string;
  language?: string;
  voice?: string;
  speed?: number;
  format?: 'mp3' | 'wav' | 'opus';
}

export interface VoiceTurnRequest {
  audioBase64?: string;
  text?: string;
  language?: string;
  model?: PakLlmModelId;
  sessionId?: string;
}

export interface VideoChatRequest {
  prompt?: string;
  messages?: PakLlmChatMessage[];
  avatarId?: string;
  language?: string;
  model?: PakLlmModelId;
}

export type SearchVertical = 'all' | 'ai' | 'news' | 'academic' | 'pakistan';

export interface SuperSearchRequest {
  query: string;
  vertical?: SearchVertical;
  region?: string;
  model?: PakLlmModelId;
  privateMode?: boolean;
}

export interface RagQueryRequest {
  query: string;
  topK?: number;
  includeSearchKnowledge?: boolean;
  namespace?: string;
}

export interface CallCenterTurnRequest {
  sessionId: string;
  transcript: string;
  language?: string;
  callerContext?: Record<string, unknown>;
}

export interface KycSessionRequest {
  userId: string;
  documentType?: string;
  locale?: string;
}

export interface KycDocumentRequest {
  sessionId: string;
  frontImageBase64: string;
  backImageBase64?: string;
}

export interface KycInterviewRequest {
  sessionId: string;
  responseText?: string;
  frameBase64?: string;
}

export interface InterviewSessionRequest {
  candidateName: string;
  roleTitle: string;
  language?: string;
}

export interface InterviewTurnRequest {
  sessionId: string;
  answer: string;
}

export interface PakLlmClientConfig {
  baseUrl?: string;
  apiKey?: string;
  origin?: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

export class PakLlmError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly retryable: boolean;

  constructor(message: string, status: number, code = 'PAK_LLM_ERROR', details?: unknown) {
    super(message);
    this.name = 'PakLlmError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryable = status === 429 || (status >= 500 && status <= 599) || status === 408;
  }
}

// Pak-LLM's production API is served at https://pak-llm.com/api/v1 and rejects
// browser-origin headers other than its own domain. Server-to-server requests
// therefore use the pak-llm.com origin (https://api.pak-llm.com currently has
// an invalid TLS certificate and is unusable).
const DEFAULT_ORIGIN = 'https://pak-llm.com';
const DEFAULT_BASE_URL = 'https://pak-llm.com/api/v1';
const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_BASE_RETRY_DELAY_MS = 350;

export class PakLlmClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly origin: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(config: PakLlmClientConfig = {}) {
    if (typeof window !== 'undefined') {
      throw new Error('PakLlmClient is server-only and must never be instantiated in the browser.');
    }
    let baseUrl = (config.baseUrl ?? process.env.PAK_LLM_BASE_URL ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
    // Accept the bare API host as well as the versioned base URL.
    if (/^https:\/\/api\.pak-llm\.com$/i.test(baseUrl)) baseUrl = `${baseUrl}/v1`;
    this.baseUrl = baseUrl;
    this.apiKey = config.apiKey ?? process.env.PAK_LLM_API_KEY ?? '';
    this.origin = config.origin ?? process.env.PAK_LLM_ORIGIN ?? DEFAULT_ORIGIN;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = config.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.baseRetryDelayMs = config.baseRetryDelayMs ?? DEFAULT_BASE_RETRY_DELAY_MS;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch;
  }

  public isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    if (!this.apiKey) {
      throw new PakLlmError('PAK_LLM_API_KEY is not configured on the server.', 503, 'MISSING_API_KEY');
    }
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'x-api-key': this.apiKey,
      'Content-Type': 'application/json',
      Origin: this.origin,
      ...extra,
    };
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async requestRaw(
    path: string,
    options: {
      method?: 'GET' | 'POST';
      body?: unknown;
      headers?: Record<string, string>;
      timeoutMs?: number;
    } = {}
  ): Promise<Response> {
    const method = options.method ?? 'POST';
    let base = this.baseUrl;
    let normalizedPath = path.startsWith('/') ? path : `/${path}`;
    if (base.endsWith('/api/v1')) {
      if (normalizedPath.startsWith('/api/v1/')) {
        normalizedPath = normalizedPath.slice('/api/v1'.length);
      } else if (normalizedPath.startsWith('/api/')) {
        // Search / RAG live at origin/api/* rather than under /api/v1.
        base = base.slice(0, -'/api/v1'.length);
      }
    } else if (base.endsWith('/v1')) {
      if (normalizedPath.startsWith('/api/v1/')) {
        normalizedPath = normalizedPath.slice('/api/v1'.length);
      } else if (normalizedPath.startsWith('/api/')) {
        normalizedPath = normalizedPath.slice('/api'.length);
      }
    }
    const url = `${base}${normalizedPath}`;
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('Pak-LLM request timed out')), timeoutMs);

      try {
        const response = await this.fetchImpl(url, {
          method,
          headers: this.buildHeaders(options.headers),
          body: method === 'GET' ? undefined : JSON.stringify(options.body ?? {}),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (response.ok) {
          return response;
        }

        const retryable = response.status === 429 || (response.status >= 500 && response.status <= 599);
        const text = await response.text().catch(() => '');
        let parsed: unknown = text;
        try {
          parsed = text ? JSON.parse(text) : undefined;
        } catch {
          // keep raw text
        }

        const err = new PakLlmError(
          `Pak-LLM upstream error (${response.status}) on ${method} ${path}`,
          response.status,
          `UPSTREAM_${response.status}`,
          parsed
        );

        if (!retryable || attempt === this.maxRetries) {
          throw err;
        }

        const retryAfterHeader = response.headers.get('retry-after');
        const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : NaN;
        const backoff = Number.isFinite(retryAfterMs) && retryAfterMs > 0
          ? Math.min(retryAfterMs, 10_000)
          : this.baseRetryDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 100);
        await this.sleep(backoff);
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof PakLlmError) {
          if (!error.retryable || attempt === this.maxRetries) throw error;
          lastError = error;
        } else {
          const isAbort = error instanceof Error && error.name === 'AbortError';
          const normalized = new PakLlmError(
            isAbort ? `Pak-LLM request timed out after ${timeoutMs}ms` : `Network error calling Pak-LLM: ${String(error)}`,
            isAbort ? 408 : 502,
            isAbort ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR',
            error
          );
          if (attempt === this.maxRetries) throw normalized;
          lastError = normalized;
          await this.sleep(this.baseRetryDelayMs * Math.pow(2, attempt));
        }
      }
    }

    throw lastError instanceof PakLlmError
      ? lastError
      : new PakLlmError('Pak-LLM request failed after retries', 502, 'RETRY_EXHAUSTED', lastError);
  }

  private async requestJson<T>(
    path: string,
    options: { method?: 'GET' | 'POST'; body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {}
  ): Promise<T> {
    const res = await this.requestRaw(path, options);
    return (await res.json()) as T;
  }

  // 1. Models Catalog
  public listModels(): Promise<PakLlmModelsResponse> {
    return this.requestJson<PakLlmModelsResponse>('/api/v1/models', { method: 'GET' });
  }

  // 2. Chat Completions (standard, Pak-LLM v3.0 input+guidelines, & streaming)
  public chatCompletions(req: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const extraHeaders: Record<string, string> = {};
    if (req.incognito) extraHeaders['X-Zero-Retention'] = 'true';
    const resolvedMessages =
      Array.isArray(req.messages) && req.messages.length > 0
        ? req.messages
        : req.input
          ? [{ role: 'user' as const, content: req.input }]
          : [];
    const resolvedInput =
      req.input ?? [...resolvedMessages].reverse().find((m) => m.role === 'user')?.content;
    return this.requestJson<ChatCompletionResponse>('/api/v1/chat/completions', {
      method: 'POST',
      headers: extraHeaders,
      body: {
        model: req.model ?? 'pak-llm-v3-ummah',
        ...(resolvedInput !== undefined ? { input: resolvedInput } : {}),
        ...(resolvedMessages.length > 0 ? { messages: resolvedMessages } : {}),
        ...(req.guidelines !== undefined ? { guidelines: req.guidelines } : {}),
        stream: false,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        ...(req.max_tokens !== undefined ? { max_tokens: req.max_tokens } : {}),
      },
    });
  }

  public streamChatCompletions(req: ChatCompletionRequest): Promise<Response> {
    const extraHeaders: Record<string, string> = {};
    if (req.incognito) extraHeaders['X-Zero-Retention'] = 'true';
    const resolvedMessages =
      Array.isArray(req.messages) && req.messages.length > 0
        ? req.messages
        : req.input
          ? [{ role: 'user' as const, content: req.input }]
          : [];
    const resolvedInput =
      req.input ?? [...resolvedMessages].reverse().find((m) => m.role === 'user')?.content;
    return this.requestRaw('/api/v1/chat/completions', {
      method: 'POST',
      headers: extraHeaders,
      timeoutMs: 60_000,
      body: {
        model: req.model ?? 'pak-llm-v3-ummah',
        ...(resolvedInput !== undefined ? { input: resolvedInput } : {}),
        ...(resolvedMessages.length > 0 ? { messages: resolvedMessages } : {}),
        ...(req.guidelines !== undefined ? { guidelines: req.guidelines } : {}),
        stream: true,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        ...(req.max_tokens !== undefined ? { max_tokens: req.max_tokens } : {}),
      },
    });
  }

  // 3. Voice of Awam AI (34 regional languages + English)
  public listVoiceModels<T = Record<string, unknown>>(): Promise<T> {
    // Pak-LLM serves the voice catalog at /api/voice/models (while transcribe,
    // synthesize and turn live under /api/v1/voice/*).
    return this.requestJson<T>('/api/voice/models', { method: 'GET' });
  }

  public transcribeVoice<T = Record<string, unknown>>(req: VoiceTranscribeRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/voice/transcribe', { method: 'POST', body: req });
  }

  /** Pak-LLM's live web voice route (non-versioned); used as STT fallback. */
  public transcribeVoiceLegacy<T = Record<string, unknown>>(req: VoiceTranscribeRequest): Promise<T> {
    return this.requestJson<T>('/api/voice/transcribe', { method: 'POST', body: req });
  }

  public synthesizeVoice<T = Record<string, unknown>>(req: VoiceSynthesizeRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/voice/synthesize', { method: 'POST', body: req });
  }

  public voiceTurn<T = Record<string, unknown>>(req: VoiceTurnRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/voice/turn', {
      method: 'POST',
      body: { model: 'pak-llm-v2-azaadi', ...req },
    });
  }

  // 4. Video AI Avatar
  public videoChat<T = Record<string, unknown>>(req: VideoChatRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/video-chat', {
      method: 'POST',
      body: { model: 'pak-llm-v3-ummah', ...req },
    });
  }

  // 5. Pak-LLM Super Search & AI Overviews
  public searchQuery<T = Record<string, unknown>>(req: SuperSearchRequest): Promise<T> {
    return this.requestJson<T>('/api/search/query', {
      method: 'POST',
      body: {
        query: req.query,
        vertical: req.vertical ?? 'all',
        region: req.region ?? 'PK',
        ...(req.model ? { model: req.model } : {}),
        ...(req.privateMode !== undefined ? { privateMode: req.privateMode } : {}),
      },
    });
  }

  public searchSuggest<T = Record<string, unknown>>(q: string): Promise<T> {
    return this.requestJson<T>(`/api/search/suggest?q=${encodeURIComponent(q)}`, { method: 'GET' });
  }

  public searchPaa<T = Record<string, unknown>>(question: string): Promise<T> {
    return this.requestJson<T>('/api/search/paa', {
      method: 'POST',
      body: { question },
    });
  }

  // 6. Sovereign RAG Grounding
  public ragQuery<T = Record<string, unknown>>(req: RagQueryRequest): Promise<T> {
    return this.requestJson<T>('/api/rag/query', {
      method: 'POST',
      body: {
        query: req.query,
        topK: req.topK ?? 4,
        includeSearchKnowledge: req.includeSearchKnowledge ?? true,
        ...(req.namespace ? { namespace: req.namespace } : {}),
      },
    });
  }

  // 7. Enterprise Agents
  public callCenterTurn<T = Record<string, unknown>>(req: CallCenterTurnRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/call-center/turn', { method: 'POST', body: req });
  }

  public kycSession<T = Record<string, unknown>>(req: KycSessionRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/kyc/session', { method: 'POST', body: req });
  }

  public kycDocument<T = Record<string, unknown>>(req: KycDocumentRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/kyc/document', { method: 'POST', body: req });
  }

  public kycInterview<T = Record<string, unknown>>(req: KycInterviewRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/kyc/interview', { method: 'POST', body: req });
  }

  public interviewSession<T = Record<string, unknown>>(req: InterviewSessionRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/interview/session', { method: 'POST', body: req });
  }

  public interviewTurn<T = Record<string, unknown>>(req: InterviewTurnRequest): Promise<T> {
    return this.requestJson<T>('/api/v1/interview/turn', { method: 'POST', body: req });
  }
}

export function createPakLlmClient(config?: PakLlmClientConfig): PakLlmClient {
  return new PakLlmClient(config);
}

export default PakLlmClient;
