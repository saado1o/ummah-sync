import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient } from '../../src/lib/pakllm/client.js';
import { applySecurityHeaders, sendJson, enforceRateLimit, handleRouteError } from '../_lib/security.js';

const FALLBACK_MODELS = {
  object: 'list',
  source: 'catalog-fallback',
  data: [
    { id: 'pak-llm-v1-genesis', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Fast / economy sovereign model' },
    { id: 'pak-llm-v2-azaadi', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Balanced Urdu & 34 regional languages model' },
    { id: 'pak-llm-v3-ummah', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Flagship reasoning & verbatim Islamic/Shariah fidelity' },
  ],
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  applySecurityHeaders(res);
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { error: 'Method Not Allowed' });
    return;
  }
  if (!enforceRateLimit(req, res, 'ai-models', 60)) return;

  const client = createPakLlmClient();
  if (!client.isConfigured()) {
    sendJson(res, 200, FALLBACK_MODELS);
    return;
  }

  try {
    const models = await client.listModels();
    sendJson(res, 200, models);
  } catch (err) {
    handleRouteError(res, 'Pak-LLM models', err);
  }
}
