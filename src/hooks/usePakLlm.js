import { useState, useCallback } from 'react';

/**
 * Frontend React Hook for Pak-LLM Sovereign AI Proxy Routes (/api/ai/*).
 * Never exposes PAK_LLM_API_KEY to the browser — all calls go through
 * authenticated server-side proxy endpoints on ummah-sync.space.
 */
export function usePakLlm(baseUrl = '') {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const postJson = useCallback(async (path, payload) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
      return data;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  const listModels = useCallback(async () => {
    const res = await fetch(`${baseUrl}/api/ai/models`);
    return res.json();
  }, [baseUrl]);

  const chat = useCallback((messages, { model = 'pak-llm-v3-ummah', incognito = false, temperature } = {}) => {
    return postJson('/api/ai/chat', { messages, model, incognito, temperature, stream: false });
  }, [postJson]);

  const superSearch = useCallback((query, { vertical = 'all', region = 'PK', privateMode = false } = {}) => {
    return postJson('/api/ai/search', { query, vertical, region, privateMode });
  }, [postJson]);

  const ragQuery = useCallback((query, { topK = 4, includeSearchKnowledge = true } = {}) => {
    return postJson('/api/ai/rag', { query, topK, includeSearchKnowledge });
  }, [postJson]);

  const voiceTurn = useCallback((payload) => {
    return postJson('/api/ai/voice', { action: 'turn', ...payload });
  }, [postJson]);

  return { loading, error, listModels, chat, superSearch, ragQuery, voiceTurn };
}

export default usePakLlm;
