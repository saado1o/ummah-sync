import type { IncomingMessage, ServerResponse } from 'node:http';
import { createPakLlmClient, PakLlmError } from '../../src/lib/pakllm/client.js';

const FALLBACK_MODELS = {
  object: 'list',
  data: [
    { id: 'pak-llm-v1-genesis', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Fast / economy sovereign model' },
    { id: 'pak-llm-v2-azaadi', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Balanced Urdu & 34 regional languages model' },
    { id: 'pak-llm-v3-ummah', object: 'model', owned_by: 'SBF Consultancy (Pvt.) Ltd.', description: 'Flagship reasoning & verbatim Islamic/Shariah fidelity' },
  ],
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method Not Allowed' }));
    return;
  }

  const client = createPakLlmClient();
  if (!client.isConfigured()) {
    res.statusCode = 200;
    res.end(JSON.stringify({ ...FALLBACK_MODELS, source: 'catalog-fallback' }));
    return;
  }

  try {
    const models = await client.listModels();
    res.statusCode = 200;
    res.end(JSON.stringify(models));
  } catch (err) {
    const status = err instanceof PakLlmError ? err.status : 502;
    res.statusCode = status;
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to list Pak-LLM models' }));
  }
}
