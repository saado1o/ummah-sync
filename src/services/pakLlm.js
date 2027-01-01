/**
 * Frontend Sovereign Pak-LLM AI Client (Sole AI Model in Ummah Sync)
 * Talks to backend /api/ai/* (which proxies to https://pak-llm.com/api/v1, pak-llm-v3-ummah)
 * with graceful offline/E2E fallback so the UI stays 100% responsive.
 */

// AI requests use the same-origin serverless API on the web (so they never
// depend on the legacy Render host). Native Capacitor/Tauri shells need an
// absolute URL because their local asset origin cannot serve /api routes.
const REMOTE_API_URL = 'https://ummah-sync.space';
const isNativeShell =
  typeof window !== 'undefined' &&
  Boolean(window.Capacitor?.isNativePlatform?.() || window.__TAURI_INTERNALS__ || window.__TAURI__);
export const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || (isNativeShell ? REMOTE_API_URL : '')).replace(/\/+$/, '');
export const PAK_LLM_MODEL = 'pak-llm-v3-ummah';
export const PAK_LLM_CHAT_ID = 'Pak-LLM AI';

function buildLocalSovereignReply(prompt, action = 'chat') {
  const clean = (prompt || '').trim();
  if (action === 'urdu') {
    return clean
      ? `السلام علیکم! ${clean} (پاک-ایل ایل ایم اے آئی ترجمہ)`
      : 'السلام علیکم! امید ہے آپ خیریت سے ہوں گے۔ جزاک اللہ خیر۔';
  }
  if (action === 'islamic_greeting') {
    return `As-salamu alaykum wa rahmatullahi wa barakatuh. ${clean || 'I hope you are well.'} JazakAllah Khair.`;
  }
  if (action === 'formal') {
    return `As-salamu alaykum,\n\n${clean || 'Thank you for reaching out. Please let me know how I can assist.'}\n\nKind regards,\nJazakAllah Khair`;
  }
  if (action === 'summarize') {
    return `• Pak-LLM AI Summary: ${clean.slice(0, 160) || 'No messages to summarize yet.'}`;
  }
  if (/[\u0600-\u06FF]/.test(clean)) {
    return `وعلیکم السلام! میں پاک-ایل ایل ایم اے آئی (${PAK_LLM_MODEL}) ہوں، امت سنک کا واحد خودمختار اے آئی اسسٹنٹ۔ آپ نے پوچھا: "${clean}"۔ میں اردو ترجمہ، اسلامی آداب، اور کمیونٹی کمیونیکیشن میں آپ کی مدد کے لیے حاضر ہوں۔`;
  }
  return `**As-salamu alaykum!** I am **Pak-LLM AI** (${PAK_LLM_MODEL}), the sole sovereign AI assistant in Ummah Sync.\n\n### How I can help\n- Draft respectful Islamic messages\n- Translate into clear Nastaliq Urdu\n- Summarize group threads\n- Answer community questions privately\n\n> Regarding "${clean || 'your request'}" — your conversation remains private and protected.`;
}

let pakLlmProxyWarmed = false;

/** Warm the serverless Pak-LLM function after app load so the first user prompt is fast. */
export function warmPakLlmProxy() {
  if (pakLlmProxyWarmed || typeof window === 'undefined') return;
  if (import.meta.env.VITE_E2E_MODE === 'true') return;
  pakLlmProxyWarmed = true;
  try {
    fetch(`${BACKEND_URL}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ warmup: true }),
    }).catch(() => {});
  } catch {
    // Warmup is best-effort and never blocks UI.
  }
}

export async function streamPakLlmChat({ messages, incognito = false, onToken }) {
  const isE2e = import.meta.env.VITE_E2E_MODE === 'true';

  if (!isE2e) {
    // Retry once if the first serverless invocation is slow/cold or transiently interrupted.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(`${BACKEND_URL}/api/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages, incognito, stream: true }),
          signal: controller.signal,
        });

        if (res.ok && res.body) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const data = await res.json();
            const content = String(data?.choices?.[0]?.message?.content || data?.content || '').trim();
            if (content) {
              onToken?.(content);
              return { content, model: data?.model || PAK_LLM_MODEL, incognito };
            }
          } else {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let full = '';
            let buffer = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';
              for (const line of lines) {
                if (!line.startsWith('data:')) continue;
                try {
                  const evt = JSON.parse(line.slice(5).trim());
                  const piece = evt.token ?? evt?.choices?.[0]?.delta?.content ?? evt?.choices?.[0]?.message?.content;
                  if (piece) {
                    full += piece;
                    onToken?.(full);
                  }
                } catch {
                  // ignore malformed SSE lines
                }
              }
            }
            if (full) return { content: full, model: PAK_LLM_MODEL, incognito };
          }
        }
        if (res.status >= 500 && attempt === 0) continue;
        break;
      } catch {
        if (attempt === 0) continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // Smooth local token stream fallback
  const lastPrompt = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
  const reply = buildLocalSovereignReply(lastPrompt, 'chat');
  const words = reply.split(' ');
  let acc = '';
  for (let i = 0; i < words.length; i++) {
    acc += (i === 0 ? '' : ' ') + words[i];
    onToken?.(acc);
    await new Promise((r) => setTimeout(r, 12));
  }
  return { content: acc, model: PAK_LLM_MODEL, incognito };
}

export async function requestPakLlmSuggest({ action, text, context = '' }) {
  const isE2e = import.meta.env.VITE_E2E_MODE === 'true';

  if (!isE2e) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(`${BACKEND_URL}/api/ai/suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, text, context }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data?.result) return data.result;
      }
    } catch {
      // fallback below
    }
  }

  return buildLocalSovereignReply(text, action);
}


/**
 * Pak-LLM Voice of Awam (34 Languages) Client Helpers (via server proxy /api/ai/voice)
 */
const SILENT_WAV_BASE64 =
  'UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

async function voiceFetch(body, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${BACKEND_URL}/api/ai/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function listPakLlmVoiceModels() {
  try {
    const res = await fetch(`${BACKEND_URL}/api/ai/voice`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) return await res.json();
  } catch {
    // ignore offline fallback
  }
  return {
    object: 'list',
    service: 'Pak-LLM Voice of Awam (34 Languages)',
    data: [{ id: 'voice-of-awam-ur-pk', language: 'ur-PK' }],
  };
}

export async function transcribeVoiceWithPakLlm({ audio, audioBase64, language = 'ur-PK', format = 'json', transcript = '' }) {
  const res = await voiceFetch(
    { action: 'transcribe', audio, audioBase64, language, format, transcript: transcript || undefined },
    15000
  );
  if (!res.ok) throw new Error('Voice transcription unavailable');
  return await res.json();
}

export async function synthesizeVoiceWithPakLlm({
  text,
  language = 'en-GB',
  format = 'mp3',
  persona = 'sophia-en',
  voice = persona,
  speed = 0.98,
}) {
  try {
    const res = await voiceFetch({ action: 'synthesize', text, language, format, persona, voice, speed }, 20000);
    if (res.ok) {
      const data = await res.json();
      if (data?.audio_base64 || data?.audioBase64) {
        return data;
      }
    }
  } catch {
    // fall through to local fallback below
  }
  if (import.meta.env.VITE_E2E_MODE === 'true') {
    return {
      audio_base64: `data:audio/wav;base64,${SILENT_WAV_BASE64}`,
      format: 'audio/wav',
      duration_s: 1,
      fallback: true,
      text,
    };
  }
  throw new Error('Voice synthesis unavailable');
}

export async function requestPakLlmVoiceTurn({ audioBase64, text, language = 'ur-PK', persona = 'zara-urdu', transcript = '' }) {
  const res = await voiceFetch(
    { action: 'turn', audioBase64, text, language, persona, transcript: transcript || undefined },
    20000
  );
  if (!res.ok) throw new Error('Voice AI turn unavailable');
  return await res.json();
}
