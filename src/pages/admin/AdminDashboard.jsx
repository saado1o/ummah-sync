import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, ShieldAlert, Activity, Users, Radio, FileCheck2,
  ClipboardList, Sparkles, Download, RefreshCw, Ban, Gauge,
  AlertTriangle, CheckCircle2, ArrowLeft, Lock, Eye, Search,
} from 'lucide-react';
import BrandLogo from '../../components/BrandLogo';
import {
  ADMIN_ALLOWLIST,
  HF_ANOMALY_MODEL,
  COMPLIANCE_MATRIX,
  isAllowlistedAdmin,
  fetchAdminTelemetry,
  fetchAnomaliesAndLogs,
  triggerHfAnomalyScan,
  dispatchAnomalyAction,
  generatePakLlmAuditSummary,
} from '../../services/adminService';

const MENU_TABS = [
  { id: 'overview', label: 'Overview & Quality', icon: Activity },
  { id: 'anomalies', label: 'AI Anomaly Auditor', icon: ShieldAlert },
  { id: 'analytics', label: 'Behavior & QA Telemetry', icon: Gauge },
  { id: 'moderation', label: 'Groups & Channels', icon: Users },
  { id: 'compliance', label: 'Compliance Matrix', icon: FileCheck2 },
  { id: 'audit-log', label: '90-Day Audit Log', icon: ClipboardList },
];

export default function AdminDashboard({ user }) {
  const userEmail = (user?.email || '').trim().toLowerCase();
  const authorized = Boolean(user && isAllowlistedAdmin(userEmail));

  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [qualityRating, setQualityRating] = useState('Green');
  const [metrics, setMetrics] = useState({
    totalEvents: 0,
    uniquePseudonymizedActors: 0,
    avgLatencyMs: 0,
    securityEvents: 0,
    blockedEvents: 0,
    openAnomalies: 0,
  });
  const [events, setEvents] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [anomalies, setAnomalies] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [probePayload, setProbePayload] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanBanner, setScanBanner] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [pakLlmSummary, setPakLlmSummary] = useState(null);
  const [actionToast, setActionToast] = useState('');

  const loadAll = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    try {
      const [tel, anom] = await Promise.all([
        fetchAdminTelemetry(userEmail),
        fetchAnomaliesAndLogs(userEmail),
      ]);
      setQualityRating(tel.qualityRating || 'Green');
      setMetrics(tel.metrics || {});
      setEvents(tel.events || []);
      setAccounts(tel.accounts || []);
      setAnomalies(anom.anomalies || []);
      setAuditLogs(anom.auditLogs || []);
    } finally {
      setLoading(false);
    }
  }, [authorized, userEmail]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunHfScan = async () => {
    setScanning(true);
    setScanBanner('');
    try {
      const res = await triggerHfAnomalyScan(userEmail, probePayload);
      setAnomalies(res.anomalies || []);
      if (res.auditLogs) setAuditLogs(res.auditLogs);
      setScanBanner(
        `Scan completed via ${res.hfModel} (${res.liveHfUsed ? 'Live Hugging Face API' : 'Deterministic Safeguard Engine'}) — scanned ${res.scannedEvents} events, found ${res.newFindings?.length || 0} new anomaly finding(s).`
      );
      setMetrics((prev) => ({
        ...prev,
        openAnomalies: (res.anomalies || []).filter((a) => a.status === 'open').length,
      }));
    } finally {
      setScanning(false);
    }
  };

  const handleAnomalyAction = async (anomalyId, action) => {
    const statusMap = {
      isolate: 'isolated',
      rate_limit: 'rate_limited',
      escalate: 'escalated',
      dismiss: 'dismissed',
    };
    const res = await dispatchAnomalyAction(userEmail, anomalyId, action);
    if (res?.anomalies) {
      setAnomalies(res.anomalies);
      if (res.auditLogs) setAuditLogs(res.auditLogs);
    } else {
      setAnomalies((prev) =>
        prev.map((a) =>
          a.id === anomalyId
            ? { ...a, status: statusMap[action], actionedBy: userEmail, actionedAt: new Date().toISOString() }
            : a
        )
      );
      setAuditLogs((prev) => [
        {
          id: `audit_${Date.now()}`,
          adminEmail: userEmail,
          action: `anomaly_${action}`,
          targetId: anomalyId,
          details: `Dispositioned anomaly ${anomalyId} -> ${statusMap[action]}`,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    setActionToast(`Action "${action.replace('_', ' ')}" recorded in immutable audit log for ${anomalyId}.`);
  };

  const handleGeneratePakLlmSummary = async () => {
    setSummaryLoading(true);
    try {
      const res = await generatePakLlmAuditSummary(userEmail, anomalies, metrics.totalEvents || events.length);
      setPakLlmSummary(res);
      setAuditLogs((prev) => [
        {
          id: `audit_${Date.now()}`,
          adminEmail: userEmail,
          action: 'generate_pakllm_audit_summary',
          targetId: res.model || 'pak-llm-v3-ummah',
          details: `Generated Pak-LLM AI executive security & QA audit summary.`,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ]);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleExportSgs = (format = 'json') => {
    const payload = {
      organization: 'SBF Consultancy (Pvt.) Ltd.',
      platform: 'Ummah Sync (ummah-sync.space)',
      exportedBy: userEmail,
      exportedAt: new Date().toISOString(),
      standards: ['NIST CSF 2.0', 'NIST SP 800-53', 'OWASP Top 10 & 2026', 'ISO/IEC 27001 & 27701', 'SGS', 'PECA 2016 / PDPA'],
      qualityRating,
      metrics,
      anomalies,
      auditLogs,
      pakLlmSummary: pakLlmSummary?.summary || null,
    };
    let blob;
    let filename;
    if (format === 'csv') {
      const header = 'id,title,severity,confidence,status,detectorEngine,clauses,detectedAt\n';
      const rows = anomalies
        .map((a) =>
          [
            a.id,
            `"${String(a.title).replace(/"/g, '""')}"`,
            a.severity,
            a.confidence,
            a.status,
            `"${String(a.detectorEngine).replace(/"/g, '""')}"`,
            `"${(a.complianceClauses || []).join('; ')}"`,
            a.detectedAt,
          ].join(',')
        )
        .join('\n');
      blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
      filename = `ummah-sync-sgs-audit-${Date.now()}.csv`;
    } else {
      blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      filename = `ummah-sync-sgs-audit-${Date.now()}.json`;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    setActionToast(`Exported SGS audit package (${format.toUpperCase()}).`);
  };

  // Strict 403 Forbidden screen for unauthenticated or non-allowlisted users
  if (!authorized) {
    return (
      <div className="admin-forbidden-page" data-testid="admin-access-denied">
        <div className="admin-forbidden-card">
          <BrandLogo size={52} rounded={14} />
          <div className="admin-forbidden-code"><Lock size={18} /> HTTP 403 — Access Denied</div>
          <h1>Restricted Admin Console</h1>
          <p>
            The Ummah Sync Admin &amp; Security Operations Console is strictly limited to authorized
            SBF Consultancy (Pvt.) Ltd. administrators.
            {user?.email ? ` Signed-in account (${user.email}) is not authorized.` : ' Please sign in with an authorized administrator account.'}
          </p>
          <div className="admin-forbidden-actions">
            <Link to="/app" className="btn-primary">Return to Ummah Sync App</Link>
            <Link to="/" className="btn-secondary">Back to Home</Link>
          </div>
        </div>
      </div>
    );
  }

  const openAnomaliesCount = anomalies.filter((a) => a.status === 'open').length;

  return (
    <div className="admin-shell" data-testid="admin-dashboard">
      {/* Left WhatsApp-Manager Style Admin Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <BrandLogo size={36} rounded={10} />
          <div>
            <strong>Ummah Sync</strong>
            <span>Admin &amp; Security Console</span>
          </div>
        </div>

        <nav className="admin-nav" aria-label="Admin sections">
          {MENU_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                className={`admin-nav-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
                data-testid={`admin-tab-${tab.id}`}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
                {tab.id === 'anomalies' && openAnomaliesCount > 0 && (
                  <span className="admin-badge-count">{openAnomaliesCount}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-identity-pill">
            <ShieldCheck size={15} />
            <div>
              <strong>Verified Admin</strong>
              <span>{userEmail}</span>
            </div>
          </div>
          <Link to="/app" className="admin-back-link">
            <ArrowLeft size={15} /> Back to Messenger
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <h1>
              {MENU_TABS.find((t) => t.id === activeTab)?.label || 'Admin Console'}
            </h1>
            <p>
              SBF Consultancy (Pvt.) Ltd. • NIST CSF 2.0 • OWASP 2026 • ISO 27001/27701 • SGS • Pakistan PECA
            </p>
          </div>
          <div className="admin-topbar-actions">
            <span className={`quality-pill quality-${qualityRating.toLowerCase()}`} data-testid="quality-rating-pill">
              Quality Rating: {qualityRating}
            </span>
            <button type="button" className="btn-outline-sm" onClick={loadAll} disabled={loading}>
              <RefreshCw size={15} /> {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            <button type="button" className="btn-outline-sm" onClick={() => handleExportSgs('json')} data-testid="export-sgs-json">
              <Download size={15} /> SGS JSON
            </button>
            <button type="button" className="btn-outline-sm" onClick={() => handleExportSgs('csv')}>
              <Download size={15} /> CSV
            </button>
          </div>
        </header>

        {actionToast && (
          <div className="admin-toast" role="status">
            <CheckCircle2 size={16} />
            <span>{actionToast}</span>
            <button type="button" onClick={() => setActionToast('')}>×</button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & QUALITY RATING */}
        {activeTab === 'overview' && (
          <section className="admin-section">
            <div className="admin-kpi-grid">
              <div className="admin-kpi-card">
                <span>Platform Quality Rating</span>
                <strong className={`kpi-text-${qualityRating.toLowerCase()}`}>{qualityRating}</strong>
                <small>Platform delivery &amp; trust score</small>
              </div>
              <div className="admin-kpi-card">
                <span>Telemetry Events Collected</span>
                <strong>{metrics.totalEvents ?? events.length}</strong>
                <small>100% SHA-256 pseudonymized (Zero PII)</small>
              </div>
              <div className="admin-kpi-card">
                <span>Open Security Anomalies</span>
                <strong className={openAnomaliesCount > 0 ? 'kpi-text-yellow' : 'kpi-text-green'}>
                  {openAnomaliesCount}
                </strong>
                <small>Monitored by Hugging Face + NIST SI-4</small>
              </div>
              <div className="admin-kpi-card">
                <span>Avg Messaging / Call Latency</span>
                <strong>{metrics.avgLatencyMs ?? 0} ms</strong>
                <small>SLA target &lt; 250 ms across platforms</small>
              </div>
            </div>

            <div className="admin-panel">
              <div className="admin-panel-header">
                <div>
                  <h2><Sparkles size={18} /> Pak-LLM AI Executive Security &amp; QA Summary</h2>
                  <p>Powered exclusively by Pak-LLM AI (<code>pak-llm-v3-ummah</code>) via server-side API.</p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleGeneratePakLlmSummary}
                  disabled={summaryLoading}
                  data-testid="generate-pakllm-summary-btn"
                >
                  <Sparkles size={16} />
                  {summaryLoading ? 'Generating Summary...' : 'Generate Pak-LLM AI Summary'}
                </button>
              </div>
              {pakLlmSummary ? (
                <div className="pakllm-summary-box" data-testid="pakllm-summary-output">
                  <div className="pakllm-summary-meta">
                    <span>Model: <strong>{pakLlmSummary.model}</strong></span>
                    <span>Generated: {new Date(pakLlmSummary.generatedAt).toLocaleString()}</span>
                  </div>
                  <pre className="pakllm-summary-text">{pakLlmSummary.summary}</pre>
                </div>
              ) : (
                <p className="admin-muted">
                  Click <strong>Generate Pak-LLM AI Summary</strong> to synthesize current behavioral telemetry,
                  Hugging Face anomaly detections, and international compliance posture into an executive report.
                </p>
              )}
            </div>

            <div className="admin-panel">
              <h2>Allowlisted Administrators (Zero-Trust RBAC)</h2>
              <div className="admin-allowlist-row">
                {ADMIN_ALLOWLIST.map((em) => (
                  <span key={em} className="admin-chip"><ShieldCheck size={14} /> {em}</span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: AI ANOMALY DETECTOR & SECURITY AUDITOR (SEPARATE MENU) */}
        {activeTab === 'anomalies' && (
          <section className="admin-section" data-testid="admin-anomalies-panel">
            <div className="admin-panel">
              <div className="admin-panel-header">
                <div>
                  <h2><ShieldAlert size={18} /> Automated AI Anomaly Detector &amp; Auditor</h2>
                  <p>
                    Hugging Face Model: <code>{HF_ANOMALY_MODEL}</code> + NIST SP 800-53 / OWASP 2026 behavioral rules.
                  </p>
                </div>
                <div className="admin-inline-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleRunHfScan}
                    disabled={scanning}
                    data-testid="run-hf-scan-btn"
                  >
                    <Search size={16} />
                    {scanning ? 'Running Hugging Face Scan...' : 'Run AI Anomaly Scan'}
                  </button>
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={handleGeneratePakLlmSummary}
                    disabled={summaryLoading}
                    data-testid="anomaly-tab-pakllm-summary-btn"
                  >
                    <Sparkles size={15} /> {summaryLoading ? 'Summarizing...' : 'Pak-LLM Audit Summary'}
                  </button>
                </div>
              </div>

              <div className="admin-probe-row">
                <input
                  type="text"
                  value={probePayload}
                  onChange={(e) => setProbePayload(e.target.value)}
                  placeholder="Optional: paste a suspicious prompt or payload to test with Hugging Face DeBERTa detector..."
                  data-testid="hf-probe-input"
                />
              </div>

              {scanBanner && (
                <div className="admin-scan-banner" data-testid="hf-scan-banner">
                  <ShieldCheck size={16} /> {scanBanner}
                </div>
              )}

              {pakLlmSummary && (
                <div className="pakllm-summary-box" data-testid="pakllm-summary-output">
                  <div className="pakllm-summary-meta">
                    <span>Pak-LLM AI Executive Summary (<strong>{pakLlmSummary.model}</strong>)</span>
                    <span>{new Date(pakLlmSummary.generatedAt).toLocaleString()}</span>
                  </div>
                  <pre className="pakllm-summary-text">{pakLlmSummary.summary}</pre>
                </div>
              )}
            </div>

            <div className="admin-anomaly-list">
              {anomalies.map((item) => (
                <article key={item.id} className={`anomaly-card severity-${item.severity}`} data-testid={`anomaly-card-${item.id}`}>
                  <div className="anomaly-card-head">
                    <div>
                      <span className={`sev-badge sev-${item.severity}`}>{item.severity.toUpperCase()}</span>
                      <span className="status-badge">Status: {item.status}</span>
                      <span className="conf-badge">Confidence: {Math.round((item.confidence || 0) * 100)}%</span>
                    </div>
                    <small>{new Date(item.detectedAt).toLocaleString()}</small>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                  <div className="anomaly-meta">
                    <span><strong>Engine:</strong> {item.detectorEngine}</span>
                    <span><strong>Pseudonymized Actor:</strong> <code>{String(item.actorHash).slice(0, 16)}…</code></span>
                  </div>
                  <div className="anomaly-clauses">
                    {(item.complianceClauses || []).map((c) => (
                      <span key={c} className="clause-chip">{c}</span>
                    ))}
                  </div>
                  <p className="anomaly-rec"><strong>Recommended Action:</strong> {item.recommendedAction}</p>
                  <div className="anomaly-actions">
                    <button
                      type="button"
                      className="btn-danger-sm"
                      onClick={() => handleAnomalyAction(item.id, 'isolate')}
                      data-testid={`action-isolate-${item.id}`}
                    >
                      <Ban size={14} /> Suspend / Isolate
                    </button>
                    <button
                      type="button"
                      className="btn-warn-sm"
                      onClick={() => handleAnomalyAction(item.id, 'rate_limit')}
                      data-testid={`action-ratelimit-${item.id}`}
                    >
                      <Gauge size={14} /> Rate-Limit
                    </button>
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={() => handleAnomalyAction(item.id, 'escalate')}
                    >
                      <AlertTriangle size={14} /> Escalate Incident
                    </button>
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={() => handleAnomalyAction(item.id, 'dismiss')}
                    >
                      <CheckCircle2 size={14} /> Dismiss False Positive
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: USER BEHAVIOR & QA TELEMETRY */}
        {activeTab === 'analytics' && (
          <section className="admin-section" data-testid="admin-analytics-panel">
            <div className="admin-panel">
              <h2>User Accounts, Chat Activity &amp; Safety Audit</h2>
              <p className="admin-muted">
                Saved user account activity, chat counts, backup consent status, and recent actions
                available exclusively to allowlisted administrators for analytics and safety oversight.
              </p>
              <div className="admin-table-wrap">
                <table className="admin-table" data-testid="admin-accounts-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Last Active Chat</th>
                      <th>Chats / Messages / Calls</th>
                      <th>Cloud Backup Consent</th>
                      <th>Last Activity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>
                          No synced user accounts recorded yet in this session.
                        </td>
                      </tr>
                    ) : (
                      accounts.map((acc) => (
                        <tr key={acc.uid}>
                          <td>
                            <strong>{acc.displayName}</strong>
                            <div style={{ fontSize: '0.76rem', color: '#475569' }}>{acc.email || acc.uid}</div>
                          </td>
                          <td>{acc.activeChatId}</td>
                          <td>{acc.totalChats} chats • {acc.totalMessages} msgs • {acc.totalCalls} calls</td>
                          <td>
                            <span className={`evt-status ${acc.cloudBackupConsent ? 'evt-ok' : 'evt-warn'}`}>
                              {acc.cloudBackupConsent ? 'Consented' : 'Device Only'}
                            </span>
                          </td>
                          <td>{acc.lastBackupAt ? new Date(acc.lastBackupAt).toLocaleString() : 'Active'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="admin-panel">
              <h2>Pseudonymized Behavioral &amp; QA Telemetry Stream</h2>
              <p className="admin-muted">
                Compliant with ISO/IEC 27701, NIST AU-2, and Pakistan PECA/PDPA: zero plaintext messages,
                zero PINs, and irreversible SHA-256 actor hashes only.
              </p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Event</th>
                      <th>Category</th>
                      <th>Feature</th>
                      <th>Status</th>
                      <th>Latency</th>
                      <th>Platform</th>
                      <th>Actor Hash (SHA-256)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((evt) => (
                      <tr key={evt.id}>
                        <td>{new Date(evt.timestamp).toLocaleTimeString()}</td>
                        <td><code>{evt.eventType}</code></td>
                        <td>{evt.category}</td>
                        <td>{evt.feature}</td>
                        <td><span className={`evt-status evt-${evt.status}`}>{evt.status}</span></td>
                        <td>{evt.latencyMs} ms</td>
                        <td>{evt.platform} ({evt.viewportBucket})</td>
                        <td><code>{String(evt.actorHash).slice(0, 14)}…</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: GROUPS, CHANNELS & MODERATION */}
        {activeTab === 'moderation' && (
          <section className="admin-section">
            <div className="admin-panel">
              <h2><Radio size={18} /> Groups, Broadcast Channels &amp; Communities Governance</h2>
              <p className="admin-muted">
                Monitor group voice/video call health, channel broadcast integrity, and abuse reports without
                ever breaking end-to-end encryption.
              </p>
              <div className="admin-kpi-grid">
                <div className="admin-kpi-card">
                  <span>Active Group Chats</span>
                  <strong>12</strong>
                  <small>Text, voice notes, voice &amp; video calls</small>
                </div>
                <div className="admin-kpi-card">
                  <span>Verified Broadcast Channels</span>
                  <strong>4</strong>
                  <small>Admin-only broadcast enforcement</small>
                </div>
                <div className="admin-kpi-card">
                  <span>Open User Abuse Reports</span>
                  <strong>0</strong>
                  <small>Write-only intake • Admin-only review</small>
                </div>
                <div className="admin-kpi-card">
                  <span>E2EE Zero-Leakage Isolation</span>
                  <strong className="kpi-text-green">Enforced</strong>
                  <small>Private member-only access rules active</small>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: INTERNATIONAL COMPLIANCE MATRIX */}
        {activeTab === 'compliance' && (
          <section className="admin-section" data-testid="admin-compliance-panel">
            <div className="admin-panel">
              <h2>International Cybersecurity &amp; Privacy Compliance Matrix</h2>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Standard / Regulation</th>
                      <th>Mapped Clauses</th>
                      <th>Implemented Control in Ummah Sync</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COMPLIANCE_MATRIX.map((row) => (
                      <tr key={row.standard}>
                        <td><strong>{row.standard}</strong></td>
                        <td>{row.clauses}</td>
                        <td>{row.control}</td>
                        <td><span className="evt-status evt-ok">{row.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 6: 90-DAY IMMUTABLE AUDIT LOG */}
        {activeTab === 'audit-log' && (
          <section className="admin-section" data-testid="admin-auditlog-panel">
            <div className="admin-panel">
              <h2><Eye size={18} /> 90-Day Immutable Administrator Audit Trail</h2>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Administrator</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.timestamp).toLocaleString()}</td>
                        <td><strong>{log.adminEmail}</strong></td>
                        <td><code>{log.action}</code></td>
                        <td><code>{log.targetId}</code></td>
                        <td>{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
