import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCheck,
  Clock,
  Code,
  Copy,
  FileCode,
  History,
  Play,
  RotateCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench
} from 'lucide-react';
import StatusBadge from './common/StatusBadge';
import EmptyState from './common/EmptyState';

function parseRemediationSteps(solutionText) {
  if (!solutionText) return [];
  return String(solutionText)
    .split(/\n|(?=\d+\.\s)/)
    .map((line) => line.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean);
}

export default function AiTriagePanel({
  incidents = [],
  activeIncident,
  selectedIncidentId,
  onSelectIncident
}) {
  const incidentList = useMemo(() => (Array.isArray(incidents) ? incidents : []), [incidents]);

  const incident = useMemo(() => {
    if (activeIncident && activeIncident.id) return activeIncident;
    if (selectedIncidentId) {
      const found = incidentList.find((item) => item && item.id === selectedIncidentId);
      if (found) return found;
    }
    return incidentList[0] || null;
  }, [activeIncident, incidentList, selectedIncidentId]);

  const [feedSearch, setFeedSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [workbenchTab, setWorkbenchTab] = useState('rca');
  const [auditFilter, setAuditFilter] = useState('ALL');
  const [selectedRunbook, setSelectedRunbook] = useState('restart_service');
  const [dispatching, setDispatching] = useState(false);
  const [remediationError, setRemediationError] = useState(null);
  const [cooldowns, setCooldowns] = useState({});
  const [copiedSolution, setCopiedSolution] = useState(false);

  useEffect(() => {
    fetch('/api/settings/auto-remediation')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.cooldowns) setCooldowns(data.cooldowns);
      })
      .catch(() => {});
  }, [incident?.id]);

  const filteredFeed = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return incidentList.filter((item) => {
      const level = String(item.level || 'ERROR').toUpperCase();
      if (severityFilter !== 'ALL' && level !== severityFilter) return false;
      if (!q) return true;
      return (
        String(item.error_message || '').toLowerCase().includes(q) ||
        String(item.container || '').toLowerCase().includes(q) ||
        String(item.id || '').toLowerCase().includes(q)
      );
    });
  }, [incidentList, feedSearch, severityFilter]);

  const auditList = useMemo(() => {
    return incidentList.filter((item) => {
      const isRemediated = Boolean(item.resolution_state || item.remediation_status === 'dispatched');
      if (auditFilter === 'REMEDIATED') return isRemediated;
      if (auditFilter === 'OPEN') return !isRemediated;
      return true;
    });
  }, [incidentList, auditFilter]);

  const handleDispatchRemediation = async () => {
    if (!incident || dispatching) return;
    setDispatching(true);
    setRemediationError(null);
    toast.loading(`Dispatching ${selectedRunbook}...`, { id: 'remediate-run' });

    try {
      const res = await fetch(`/api/incidents/${encodeURIComponent(incident.id)}/remediate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runbook: selectedRunbook, approved: true })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.detail || `Remediation failed (HTTP ${res.status})`);
      }
      toast.success('Remediation Dispatched', {
        id: 'remediate-run',
        description: `Runbook "${selectedRunbook}" dispatched for ${incident.container || 'target'}.`
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Remediation request failed';
      setRemediationError(msg);
      toast.error('Remediation Not Executed', { id: 'remediate-run', description: msg });
    } finally {
      setDispatching(false);
    }
  };

  if (!incident) {
    return (
      <div className="clean-workbench-empty">
        <EmptyState
          icon={Sparkles}
          title="No Incidents Detected"
          description="The AI Diagnostic Troubleshooter will automatically analyze root causes, mask secrets in code traces, and suggest remediation steps as soon as an error is captured."
        />
      </div>
    );
  }

  const aiDiag = incident.ai_diagnosis || {};
  const codeCtx = incident.code_context || {};
  const container = incident.container || 'application';
  const containerCooldown = cooldowns[container] || { in_cooldown: false, remaining_seconds: 0 };
  const solutionText = aiDiag.suggested_solution || aiDiag.ai_recommendation || 'Review the stack trace and service logs for the failing dependency.';
  const steps = parseRemediationSteps(solutionText);
  const confidence = Number.isFinite(Number(aiDiag.confidence)) ? Number(aiDiag.confidence) : null;
  const isCrit = String(incident.level || '').toUpperCase() === 'CRITICAL';

  return (
    <div className="clean-ai-page">
      <div className="clean-ai-grid">
        {/* LEFT PANE: Live Incident Feed */}
        <aside className="clean-ai-feed-pane">
          <div className="clean-feed-header">
            <div className="clean-feed-title-row">
              <span className="clean-feed-title">
                <Activity size={15} color="#2563eb" />
                <span>Detected Incidents</span>
              </span>
              <span className="clean-feed-count">{filteredFeed.length}</span>
            </div>

            <div className="clean-feed-search">
              <Search size={13} className="clean-feed-search-icon" />
              <input
                type="text"
                placeholder="Filter by service or error..."
                value={feedSearch}
                onChange={(e) => setFeedSearch(e.target.value)}
              />
            </div>

            <div className="clean-feed-filter-pills">
              {['ALL', 'CRITICAL', 'ERROR'].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  className={`clean-filter-pill ${severityFilter === sev ? 'is-active' : ''}`}
                  onClick={() => setSeverityFilter(sev)}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>

          <div className="clean-feed-list">
            {filteredFeed.length === 0 ? (
              <div className="clean-feed-empty">
                <AlertTriangle size={18} />
                <span>No incidents match your filter.</span>
              </div>
            ) : (
              filteredFeed.map((item) => {
                const isSelected = item.id === incident.id;
                const sevUpper = String(item.level || 'ERROR').toUpperCase();
                const sevClass = sevUpper === 'CRITICAL' ? 'clean-sev-critical' : 'clean-sev-warning';
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    className={`clean-feed-item ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectIncident?.(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectIncident?.(item.id);
                      }
                    }}
                  >
                    <div className="clean-feed-item-top">
                      <span className={`clean-badge-sev ${sevClass}`}>{sevUpper}</span>
                      <span className="clean-feed-container-tag">{item.container || 'app'}</span>
                      {item.resolution_state && (
                        <span className="clean-feed-status-badge is-resolved">{item.resolution_state}</span>
                      )}
                    </div>
                    <div className="clean-feed-error-msg">{item.error_message || 'Application error'}</div>
                    <div className="clean-feed-item-bottom">
                      <span className="clean-feed-id">{item.id}</span>
                      <span>{item.timestamp ? String(item.timestamp).slice(11, 19) : 'Recent'}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE: AI Diagnostic Workbench */}
        <section className="clean-ai-workbench-pane">
          {/* Active Incident Hero Banner */}
          <div className="clean-incident-header-card">
            <div className="clean-incident-meta-left">
              <div className="clean-meta-title-group">
                <div className="clean-meta-id-row">
                  <StatusBadge
                    status={isCrit ? 'critical' : 'warning'}
                    label={incident.level || 'ERROR'}
                    size="sm"
                  />
                  <span className="clean-meta-incident-id">{incident.id}</span>
                </div>
                <div style={{ fontSize: '14.5px', fontWeight: 600, color: 'var(--clean-text-title)', lineHeight: 1.4 }}>
                  {incident.error_message || 'Incident Diagnostic Report'}
                </div>
                <div className="clean-meta-container-row">
                  <span className="clean-hero-meta-item">
                    <Server size={12} />
                    <code>{container}</code>
                  </span>
                  {codeCtx.potential_code_location && (
                    <span className="clean-hero-meta-item">
                      <FileCode size={12} />
                      <code>{codeCtx.potential_code_location}</code>
                    </span>
                  )}
                  <span className="clean-hero-meta-item">
                    <Clock size={12} />
                    <span>{incident.timestamp || 'Recent'}</span>
                  </span>
                </div>
              </div>
            </div>

            {confidence !== null && (
              <div className="clean-incident-meta-right">
                <div className="clean-confidence-ring-card">
                  <span className="clean-confidence-pct">{confidence.toFixed(0)}%</span>
                  <div className="clean-confidence-details">
                    <span className="clean-confidence-label">AI Confidence</span>
                    <span className="clean-confidence-status">
                      {confidence >= 80 ? 'High Certainty' : 'Review Recommended'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Segmented Workbench Tabs */}
          <div className="clean-workbench-tabs">
            <button
              type="button"
              className={`clean-workbench-tab ${workbenchTab === 'rca' ? 'is-active' : ''}`}
              onClick={() => setWorkbenchTab('rca')}
            >
              <Bot size={14} />
              <span>Root Cause &amp; Code</span>
            </button>
            <button
              type="button"
              className={`clean-workbench-tab ${workbenchTab === 'remediation' ? 'is-active' : ''}`}
              onClick={() => setWorkbenchTab('remediation')}
            >
              <Wrench size={14} />
              <span>Remediation</span>
            </button>
            <button
              type="button"
              className={`clean-workbench-tab ${workbenchTab === 'audit' ? 'is-active' : ''}`}
              onClick={() => setWorkbenchTab('audit')}
            >
              <History size={14} />
              <span>Audit ({auditList.length})</span>
            </button>
          </div>

          {/* TAB 1: ROOT CAUSE & CODE CONTEXT */}
          {workbenchTab === 'rca' && (
            <>
              <div className="clean-rca-card">
                <div className="clean-card-title-row">
                  <div className="clean-title-with-icon">
                    <Sparkles size={16} className="clean-icon-purple" />
                    <h3>Probable Root Cause</h3>
                  </div>
                  {aiDiag.recommended_action && (
                    <span className="clean-model-chip font-mono">{aiDiag.recommended_action}</span>
                  )}
                </div>
                <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.65, color: 'var(--clean-text-body)' }}>
                  {aiDiag.probable_root_cause || 'Root cause analysis pending or unavailable for this incident.'}
                </p>
              </div>

              <div className="clean-rca-card">
                <div className="clean-card-title-row">
                  <div className="clean-title-with-icon">
                    <ShieldCheck size={16} color="#10b981" />
                    <h3>Recommended Fix Steps</h3>
                  </div>
                  <button
                    type="button"
                    className="clean-btn-copy-small"
                    onClick={() => {
                      navigator.clipboard.writeText(solutionText);
                      setCopiedSolution(true);
                      toast.success('Remediation steps copied');
                      setTimeout(() => setCopiedSolution(false), 2000);
                    }}
                  >
                    {copiedSolution ? <CheckCheck size={12} color="#10b981" /> : <Copy size={12} />}
                    <span>{copiedSolution ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <div className="clean-remediation-steps-list">
                  {steps.map((step, idx) => (
                    <div key={idx} className="clean-step-item">
                      <span className="clean-step-badge font-mono">{idx + 1}</span>
                      <div className="clean-step-content">{step}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="clean-rca-card">
                <div className="clean-card-title-row">
                  <div className="clean-title-with-icon">
                    <FileCode size={16} color="#2563eb" />
                    <h3>Code Context &amp; Masked Stack Trace</h3>
                  </div>
                  {codeCtx.potential_code_location && (
                    <code className="ds-code">{codeCtx.potential_code_location}</code>
                  )}
                </div>
                {codeCtx.code_snippet ? (
                  <pre
                    style={{
                      margin: 0,
                      background: '#0f172a',
                      color: '#e2e8f0',
                      padding: '1rem',
                      borderRadius: '8px',
                      fontSize: '12px',
                      lineHeight: 1.55,
                      overflowX: 'auto'
                    }}
                  >
                    {codeCtx.code_snippet}
                  </pre>
                ) : (
                  <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--clean-text-muted)' }}>
                    No local source snippet extracted for this trace.
                  </p>
                )}
                {codeCtx.sanitized_trace && (
                  <details>
                    <summary style={{ cursor: 'pointer', fontSize: '12px', fontWeight: 600, color: 'var(--clean-text-muted)' }}>
                      View Secret-Masked Stack Trace
                    </summary>
                    <pre
                      style={{
                        marginTop: '0.65rem',
                        background: '#0f172a',
                        color: '#cbd5e1',
                        padding: '0.85rem',
                        borderRadius: '8px',
                        fontSize: '11.5px',
                        lineHeight: 1.5,
                        overflowX: 'auto'
                      }}
                    >
                      {codeCtx.sanitized_trace}
                    </pre>
                  </details>
                )}
              </div>
            </>
          )}

          {/* TAB 2: REMEDIATION RUNNER */}
          {workbenchTab === 'remediation' && (
            <div className="clean-remediation-card">
              <div className="clean-card-title-row">
                <div className="clean-title-with-icon">
                  <Terminal size={16} color="#2563eb" />
                  <h3>Approved Runbook Dispatch</h3>
                </div>
                <div className="clean-ai-pill-control">
                  <Clock size={12} />
                  <span className="font-mono" style={{ fontSize: '11px' }}>
                    {containerCooldown.in_cooldown ? `${containerCooldown.remaining_seconds}s Cooldown` : 'Cooldown: Clear'}
                  </span>
                </div>
              </div>

              <div className="clean-dispatch-controls-row">
                <div className="clean-runbook-select-group">
                  <label className="clean-runbook-label" htmlFor="remediation-runbook-select">
                    Allow-Listed Runbook:
                  </label>
                  <select
                    id="remediation-runbook-select"
                    className="clean-runbook-select font-mono"
                    value={selectedRunbook}
                    onChange={(e) => setSelectedRunbook(e.target.value)}
                    disabled={dispatching}
                  >
                    <option value="restart_service">restart_service (Restart &amp; Verify Health)</option>
                    <option value="rollback_deployment">rollback_deployment (Roll Back Deployment)</option>
                    <option value="scale_service">scale_service (Scale Service Capacity)</option>
                  </select>
                </div>

                <motion.button
                  type="button"
                  className="clean-btn-approve-pipeline"
                  onClick={handleDispatchRemediation}
                  disabled={dispatching || containerCooldown.in_cooldown}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  {dispatching ? (
                    <>
                      <RotateCw size={14} className="clean-spin" />
                      <span>Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <Play size={14} />
                      <span>Approve &amp; Dispatch</span>
                    </>
                  )}
                </motion.button>
              </div>

              {remediationError && (
                <div className="clean-cooldown-warning-banner">
                  <AlertTriangle size={15} color="#b45309" />
                  <span>{remediationError}</span>
                </div>
              )}

              {Array.isArray(incident.remediation_history) && incident.remediation_history.length > 0 && (
                <div>
                  <strong style={{ fontSize: '12px', color: 'var(--clean-text-muted)' }}>Dispatch History</strong>
                  <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem', fontSize: '12px' }}>
                    {incident.remediation_history.map((entry, idx) => (
                      <li key={idx}>
                        <code>{entry.runbook}</code> — {entry.status} ({entry.dispatched_at || 'recorded'})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: AUDIT HISTORY */}
          {workbenchTab === 'audit' && (
            <div className="clean-rca-card">
              <div className="clean-card-title-row">
                <div className="clean-title-with-icon">
                  <Code size={16} color="#2563eb" />
                  <h3>Incident Triage Audit Log</h3>
                </div>
                <div className="clean-feed-filter-pills" style={{ width: '240px' }}>
                  {['ALL', 'REMEDIATED', 'OPEN'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`clean-filter-pill ${auditFilter === f ? 'is-active' : ''}`}
                      onClick={() => setAuditFilter(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ds-table-wrap">
                <table className="ds-table">
                  <thead>
                    <tr>
                      <th>Severity</th>
                      <th>Target</th>
                      <th>Error</th>
                      <th>AI Action</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditList.map((row) => (
                      <tr key={row.id} onClick={() => onSelectIncident?.(row.id)} style={{ cursor: 'pointer' }}>
                        <td>
                          <StatusBadge
                            status={String(row.level || '').toUpperCase() === 'CRITICAL' ? 'critical' : 'warning'}
                            label={row.level || 'ERROR'}
                            size="sm"
                          />
                        </td>
                        <td><code className="ds-code">{row.container || 'app'}</code></td>
                        <td>{(row.error_message || '').slice(0, 70)}</td>
                        <td><code className="ds-code">{row.ai_diagnosis?.recommended_action || '—'}</code></td>
                        <td>{row.resolution_state || row.remediation_status || 'Open'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
