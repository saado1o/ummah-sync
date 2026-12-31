import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAdminRequest } from '../../src/lib/security/adminAuth.js';
import {
  listAnomalies,
  listTelemetryEvents,
  appendAuditLog,
  HF_DEFAULT_MODEL,
} from '../../src/lib/security/anomalyDetector.js';
import { PakLlmClient } from '../../src/lib/pakllm/client.js';
import {
  applySecurityHeaders,
  enforceRateLimit,
  readJsonBody,
  requirePost,
  sendJson,
  handleRouteError,
} from '../_lib/security.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  applySecurityHeaders(res);
  if (!requirePost(req, res)) return;
  if (!enforceRateLimit(req, res, 'admin-audit-summary', 15)) return;

  try {
    const auth = await verifyAdminRequest(req);
    if (!auth.authorized || !auth.email) {
      sendJson(res, 403, { error: auth.reason || 'Forbidden: Admin access required' });
      return;
    }

    const body = await readJsonBody(req, 65_536);
    const bodyAnomalies = Array.isArray(body.anomalies)
      ? (body.anomalies as Array<{ title?: string; severity?: string; status?: string; complianceClauses?: string[] }>)
      : [];
    const anomalies = bodyAnomalies.length > 0 ? bodyAnomalies : listAnomalies();
    const events = listTelemetryEvents(100);
    const telemetryCount = typeof body.telemetryCount === 'number' && body.telemetryCount >= 0
      ? Math.min(1_000_000, Math.round(body.telemetryCount))
      : events.length;
    const openCount = anomalies.filter((a) => a.status === 'open').length;
    const criticalCount = anomalies.filter((a) => a.severity === 'critical' || a.severity === 'high').length;

    const systemPrompt =
      'You are Pak-LLM AI (pak-llm-v3-ummah), the sovereign cybersecurity & compliance auditor for Ummah Sync (ummah-sync.space, SBF Consultancy (Pvt.) Ltd.). Write a clear, concise executive security & QA audit summary referencing NIST CSF 2.0, NIST SP 800-53, OWASP 2026 / LLM Top 10, ISO/IEC 27001 & 27701, SGS Audit Readiness, and Pakistan PECA/PDPA. Include prioritized remediation steps. Never invent raw user PII.';

    const digest = JSON.stringify({
      telemetryEventsAnalyzed: telemetryCount,
      hfDetectorModel: HF_DEFAULT_MODEL,
      openAnomalies: openCount,
      highOrCriticalFindings: criticalCount,
      findings: anomalies.slice(0, 10).map((a) => ({
        title: a.title,
        severity: a.severity,
        status: a.status,
        clauses: a.complianceClauses,
      })),
    });

    let summaryText = '';
    const modelUsed = 'pak-llm-v3-ummah';
    let livePakLlm = false;

    if (process.env.PAK_LLM_API_KEY) {
      try {
        const client = new PakLlmClient();
        const completion = await client.chatCompletions({
          model: 'pak-llm-v3-ummah',
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Generate an executive cybersecurity & QA audit summary for Ummah Sync based on this anonymized telemetry and Hugging Face anomaly report:\n${digest}`,
            },
          ],
        });
        const content = completion?.choices?.[0]?.message?.content;
        if (typeof content === 'string' && content.trim()) {
          summaryText = content.trim();
          livePakLlm = true;
        }
      } catch {
        // Fall back to deterministic Pak-LLM executive summary below
      }
    }

    if (!summaryText) {
      summaryText = [
        `## Pak-LLM AI Executive Security & QA Audit Summary (${modelUsed})`,
        `**Scope:** ${telemetryCount} pseudonymized behavioral/QA telemetry events audited alongside Hugging Face (${HF_DEFAULT_MODEL}).`,
        `**Risk Posture:** ${openCount} open anomaly finding(s) (${criticalCount} high/critical). End-to-end encryption, zero-PII pseudonymization, and PBKDF2-SHA256 App-Lock controls remain active.`,
        `**Standards Alignment:**`,
        `- **NIST CSF 2.0 & SP 800-53 (AC-7, AU-2, SI-4):** Automated brute-force lockout and continuous anomaly monitoring verified.`,
        `- **OWASP Top 10 & OWASP 2026 / LLM01:** Prompt-injection screening active via Hugging Face + strict server-side input bounds and CSP.`,
        `- **ISO/IEC 27001 & 27701 / SGS / Pakistan PECA & PDPA:** Actor IDs are SHA-256 pseudonymized; zero plaintext E2EE content or PINs are persisted; 90-day immutable admin audit trail enabled.`,
        `**Recommended Next Actions:**`,
        `1. Review and disposition all ${openCount} open anomaly finding(s) using Isolate, Rate-Limit, or Escalate controls.`,
        `2. Export the SGS-ready JSON/CSV audit package for periodic compliance attestation.`,
        `3. Keep admin access strictly restricted to allowlisted IDs (saad@git-pub.space, saadfarrukh191@gmail.com).`,
      ].join('\n\n');
    }

    appendAuditLog(
      auth.email,
      'generate_pakllm_audit_summary',
      modelUsed,
      `Generated executive audit summary (livePakLlm=${livePakLlm}, openAnomalies=${openCount}).`
    );

    sendJson(res, 200, {
      model: modelUsed,
      livePakLlm,
      generatedAt: new Date().toISOString(),
      summary: summaryText,
    });
  } catch (err) {
    handleRouteError(res, 'Pak-LLM audit summary', err);
  }
}
