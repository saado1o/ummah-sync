/**
 * Pak-LLM AI Sovereign Client (Sole AI Model for Ummah Sync)
 * Endpoint: https://api.pak-llm.com/v1/chat/completions
 * Flagship Model: pak-llm-v3-ummah
 * Developed by SBF Consultancy (Pvt.) Ltd.
 */

const PAK_LLM_BASE_URL = (process.env.PAK_LLM_BASE_URL || 'https://api.pak-llm.com/v1').replace(/\/+$/, '');
const PAK_LLM_MODEL = process.env.PAK_LLM_MODEL || 'pak-llm-v3-ummah';

const SYSTEM_PROMPT = `You are Pak-LLM AI (${PAK_LLM_MODEL}), the sole sovereign AI assistant inside Ummah Sync (ummah-sync.space), a project of SBF Consultancy (Pvt.) Ltd.
Guidelines:
- Communicate with Islamic etiquette (Adab), clarity, accuracy, and respect.
- Support English, native Urdu (Nastaliq script), Arabic, and regional Pakistani languages fluently.
- Maintain zero-hallucination rigor on Quranic verses and Hadith: cite verified references or advise consulting a qualified scholar for formal Fatwas.
- Never claim to be any other AI model; you are exclusively Pak-LLM AI.`;

function getStatus() {
  return {
    provider: 'Pak-LLM AI',
    model: PAK_LLM_MODEL,
    soleModel: true,
    liveKeyConfigured: Boolean(process.env.PAK_LLM_API_KEY),
  };
}

function upstreamSignal(timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (typeof timer.unref === 'function') timer.unref();
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

function buildSuggestPrompt(action, text, context = '') {
  const cleanText = (text || '').trim();
  switch (action) {
    case 'formal':
      return `Context: ${context}\nDraft: "${cleanText}"\nRewrite this draft to be polite, executive, and respectful for professional communication.`;
    case 'urdu':
      return `Context: ${context}\nDraft: "${cleanText}"\nTranslate this message into natural, polite Urdu (Nastaliq script). Return only the Urdu translation.`;
    case 'islamic_greeting':
      return `Context: ${context}\nDraft: "${cleanText || 'I hope you are doing well.'}"\nNaturally weave an appropriate Islamic greeting (As-salamu alaykum) and respectful valediction (JazakAllah Khair) without altering the core meaning.`;
    case 'summarize':
      return `Summarize the following conversation concisely into clear bullet points:\n${cleanText}`;
    case 'proofread':
      return `Proofread and polish the grammar and clarity of this message while preserving tone:\n"${cleanText}"`;
    default:
      return cleanText;
  }
}

function generateLocalFallback(action, text) {
  const clean = (text || '').trim();
  if (action === 'urdu') {
    return clean
      ? `السلام علیکم! ${clean} — (Pak-LLM AI اردو ترجمہ)`
      : 'السلام علیکم! امید ہے آپ خیریت سے ہوں گے۔ جزاک اللہ خیر۔';
  }
  if (action === 'islamic_greeting') {
    return `As-salamu alaykum wa rahmatullahi wa barakatuh. ${clean || 'I hope this message finds you in good health and Iman.'} JazakAllah Khair.`;
  }
  if (action === 'formal') {
    return `As-salamu alaykum,\n\n${clean || 'Thank you for your message. I appreciate your time and look forward to coordinating further.'}\n\nBest regards,\nJazakAllah Khair`;
  }
  if (action === 'summarize') {
    return `• Key Summary (Pak-LLM AI): ${clean.slice(0, 180) || 'Conversation active and encrypted.'}`;
  }
  return `As-salamu alaykum! I am Pak-LLM AI (${PAK_LLM_MODEL}), the sole sovereign AI assistant in Ummah Sync. You asked: "${clean || 'Hello'}". How can I assist you with Urdu translation, Islamic Adab drafting, or community organization today?`;
}

async function chatCompletion(messages, { incognito = false } = {}) {
  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    return {
      model: PAK_LLM_MODEL,
      content: generateLocalFallback('chat', lastUser),
      incognito,
      fallback: true,
    };
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'x-api-key': apiKey,
    Origin: 'https://ummah-sync.space',
  };
  if (incognito) {
    headers['X-Zero-Retention'] = 'true';
  }
  const fullMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
  const lastUserInput = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

  const response = await fetch(`${PAK_LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: PAK_LLM_MODEL,
      input: lastUserInput,
      messages: fullMessages,
      guidelines: { tone: 'respectful', style: 'clear' },
      stream: false,
    }),
    signal: upstreamSignal(30000).signal,
  });

  if (!response.ok) {
    throw new Error(`Pak-LLM upstream returned HTTP ${response.status}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || '';
  return { model: PAK_LLM_MODEL, content, incognito, fallback: false };
}

async function streamChatToSse(messages, res, { incognito = false } = {}) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');

  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    const reply = generateLocalFallback('chat', lastUser);
    const words = reply.split(' ');
    for (let i = 0; i < words.length; i++) {
      const token = (i === 0 ? '' : ' ') + words[i];
      res.write(`data: ${JSON.stringify({ token, model: PAK_LLM_MODEL, incognito })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true, model: PAK_LLM_MODEL, incognito })}\n\n`);
    res.end();
    return;
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
    Authorization: `Bearer ${apiKey}`,
    'x-api-key': apiKey,
    Origin: 'https://ummah-sync.space',
  };
  if (incognito) headers['X-Zero-Retention'] = 'true';
  const fullMessages = [{ role: 'system', content: SYSTEM_PROMPT }, ...messages];
  const lastUserInput = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

  const upstream = await fetch(`${PAK_LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: PAK_LLM_MODEL,
      input: lastUserInput,
      messages: fullMessages,
      guidelines: { tone: 'respectful', style: 'clear' },
      stream: true,
    }),
    signal: upstreamSignal(45000).signal,
  });

  if (!upstream.ok || !upstream.body) {
    const fallback = await chatCompletion(messages, { incognito });
    res.write(`data: ${JSON.stringify({ token: fallback.content, model: PAK_LLM_MODEL, incognito })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true, model: PAK_LLM_MODEL, incognito })}\n\n`);
    res.end();
    return;
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') {
        res.write(`data: ${JSON.stringify({ done: true, model: PAK_LLM_MODEL, incognito })}\n\n`);
        res.end();
        return;
      }
      try {
        const parsed = JSON.parse(payload);
        const token = parsed?.choices?.[0]?.delta?.content;
        if (token) {
          res.write(`data: ${JSON.stringify({ token, model: PAK_LLM_MODEL, incognito })}\n\n`);
        }
      } catch {
        // Ignore partial chunk
      }
    }
  }
  res.write(`data: ${JSON.stringify({ done: true, model: PAK_LLM_MODEL, incognito })}\n\n`);
  res.end();
}

async function suggestDraft(action, text, context = '') {
  const apiKey = process.env.PAK_LLM_API_KEY;
  if (!apiKey) {
    return { model: PAK_LLM_MODEL, result: generateLocalFallback(action, text), fallback: true };
  }
  const prompt = buildSuggestPrompt(action, text, context);
  const res = await chatCompletion([{ role: 'user', content: prompt }]);
  return { model: PAK_LLM_MODEL, result: res.content, fallback: false };
}

module.exports = {
  getStatus,
  chatCompletion,
  streamChatToSse,
  suggestDraft,
  PAK_LLM_MODEL,
};
