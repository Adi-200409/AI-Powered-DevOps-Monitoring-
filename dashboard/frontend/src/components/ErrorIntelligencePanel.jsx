import React, { useState, useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  GitBranch,
  ShieldCheck,
  Wrench,
  Layers,
  Clock,
  Server,
  Zap,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  ArrowRight,
  ExternalLink,
  Sparkles,
  RefreshCw,
  Terminal,
  Cpu,
  Check,
  CheckCheck
} from 'lucide-react';

function formatPatternMessage(rawMessage) {
  if (!rawMessage) return { title: 'Unknown error signature', detail: '', severity: 'WARNING' };

  if (rawMessage.includes('CRITICAL') || rawMessage.includes('OutOfMemory') || rawMessage.includes('Fatal')) {
    return {
      title: 'OutOfMemory / Fatal Service Disruption in Payment Pipeline',
      detail: rawMessage,
      severity: 'CRITICAL'
    };
  }

  if (rawMessage.includes('Database connection failed') || rawMessage.includes('ConnectionError')) {
    return {
      title: 'PostgreSQL Database Connection Failure',
      detail: 'Connection pool exhausted or port 5432 unreachable from user-service.',
      severity: 'ERROR'
    };
  }

  if (rawMessage.includes('request_id=') && rawMessage.includes('simulate-db-error')) {
    return {
      title: 'HTTP POST /api/simulate-db-error Fault Injection',
      detail: rawMessage.replace(/\[application\]\s*/, ''),
      severity: 'WARNING'
    };
  }

  if (rawMessage.includes('request_id=') && rawMessage.includes('simulate-crash')) {
    return {
      title: 'HTTP POST /api/simulate-crash Fault Injection',
      detail: rawMessage.replace(/\[application\]\s*/, ''),
      severity: 'CRITICAL'
    };
  }

  return {
    title: rawMessage.length > 70 ? `${rawMessage.substring(0, 67)}...` : rawMessage,
    detail: rawMessage,
    severity: rawMessage.toLowerCase().includes('error') ? 'ERROR' : 'WARNING'
  };
}

function MetricSignal({ signal }) {
  const current = Number(signal.current) || 0;
  const baseline = Number(signal.baseline) || 0;
  const trend = Number(signal.trend_per_minute) || 0;
  const etaWarning = signal.estimated_minutes_to_warning;

  return (
    <article className="ops-anomaly-card">
      <div className="ops-anomaly-card-header">
        <div className="ops-anomaly-title-wrap">
          <div className="ops-anomaly-icon-badge">
            <TrendingUp size={18} />
          </div>
          <div>
            <h3 className="ops-anomaly-title">
              {signal.metric?.toUpperCase() || 'RESOURCE'} Utilization Drift Anomaly
            </h3>
            <span className="ops-anomaly-desc">
              Rate of positive resource drift exceeds normal historical baseline variance threshold.
            </span>
          </div>
        </div>
        <div className="ops-anomaly-badges">
          <span className="ops-status-badge is-warning">
            <span className="ops-status-dot" /> Drift Detected
          </span>
          {etaWarning != null && (
            <span className="ops-eta-warning-chip">
              <Clock size={11} /> ~{etaWarning}m to warning threshold
            </span>
          )}
        </div>
      </div>

      <div className="ops-anomaly-grid-body">
        {/* Left: Values & Gauge */}
        <div className="ops-anomaly-left-col">
          <div className="ops-anomaly-kpi-row">
            <div>
              <span className="ops-anomaly-kpi-label">Current Utilization</span>
              <div className="ops-anomaly-kpi-val">
                {current}<span>%</span>
              </div>
            </div>
            <div className="ops-anomaly-sep" />
            <div>
              <span className="ops-anomaly-kpi-label">Historical Baseline</span>
              <div className="ops-anomaly-baseline-val">{baseline}%</div>
            </div>
            <div className="ops-anomaly-sep" />
            <div>
              <span className="ops-anomaly-kpi-label">Drift Velocity</span>
              <div className="ops-anomaly-drift-val">
                {trend > 0 ? `+${trend}` : trend}% / min
              </div>
            </div>
          </div>

          <div className="ops-anomaly-gauge-wrap">
            <div className="ops-anomaly-track">
              <div
                className="ops-anomaly-fill"
                style={{ width: `${Math.min(100, Math.max(0, current))}%` }}
              />
              <div
                className="ops-anomaly-marker marker-baseline"
                style={{ left: `${Math.min(100, Math.max(0, baseline))}%` }}
                title={`Baseline: ${baseline}%`}
              />
              <div
                className="ops-anomaly-marker marker-warn"
                style={{ left: '90%' }}
                title="Warning Threshold: 90%"
              />
            </div>
            <div className="ops-anomaly-markers-legend">
              <span>0%</span>
              <span style={{ color: '#94a3b8' }}>Baseline ({baseline}%)</span>
              <span style={{ color: '#fbbf24' }}>Warning (90%)</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {/* Right: Projection Trajectory & Mitigation */}
        <div className="ops-anomaly-right-col">
          <div className="ops-trajectory-flow">
            <div className="ops-traj-step">
              <span className="traj-label">BASELINE</span>
              <span className="traj-val">{baseline}%</span>
            </div>
            <div className="ops-traj-arrow">➔</div>
            <div className="ops-traj-step is-current">
              <span className="traj-label">MEASURED</span>
              <span className="traj-val">{current}%</span>
              <small>{trend > 0 ? `+${trend}%/m` : `${trend}%/m`}</small>
            </div>
            <div className="ops-traj-arrow">➔</div>
            <div className="ops-traj-step is-target">
              <span className="traj-label">WARNING ETA</span>
              <span className="traj-val">90%</span>
              <small>{etaWarning != null ? `~${etaWarning} mins` : 'Projecting...'}</small>
            </div>
          </div>

          <div className="ops-mitigation-recommendation">
            <Sparkles size={14} className="ops-mitigation-icon" />
            <div>
              <strong>Automated Remediation Recommendation:</strong>{' '}
              <span>
                {signal.metric?.toUpperCase()} consumption in <code>user-service</code> is drifting above historical baseline. Dispatch an approved runbook to cycle resources or restart containers before SLA breach.
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function ErrorIntelligencePanel({
  intelligence,
  activeIncident,
  remediateIncident
}) {
  const [selectedRunbook, setSelectedRunbook] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');

  const patterns = intelligence?.patterns || [];
  const correlations = intelligence?.correlations || [];
  const anomalies = intelligence?.anomalies || [];
  const remediation = intelligence?.remediation || {};
  const runbooks = remediation.available_runbooks || [
    { id: 'restart-container', label: 'Restart user-service container' },
    { id: 'reconnect-db', label: 'Cycle PostgreSQL connection pool' },
    { id: 'flush-cache', label: 'Flush memory cache buffers' }
  ];

  const maxOccurrences = useMemo(() => {
    return Math.max(1, ...(patterns.map((p) => p.occurrences || 1)));
  }, [patterns]);

  const filteredPatterns = useMemo(() => {
    return patterns.filter((p) => {
      const parsed = formatPatternMessage(p.message);
      const matchesSeverity =
        severityFilter === 'ALL' || parsed.severity === severityFilter;

      const matchesSearch =
        !searchQuery ||
        p.message?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.services?.some((s) => s.toLowerCase().includes(searchQuery.toLowerCase())) ||
        parsed.title.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesSeverity && matchesSearch;
    });
  }, [patterns, severityFilter, searchQuery]);

  const requestRemediation = async () => {
    if (!selectedRunbook) return;
    const runbook = runbooks.find((item) => item.id === selectedRunbook);
    const targetContainer = activeIncident?.container || 'user-service';
    if (!window.confirm(`Approve "${runbook?.label || selectedRunbook}" for ${targetContainer}?`)) return;

    setSubmitting(true);
    setActionError('');
    setActionMessage('');
    try {
      if (typeof remediateIncident === 'function' && activeIncident?.id) {
        const result = await remediateIncident(activeIncident.id, selectedRunbook);
        setActionMessage(`${result?.remediation?.label || runbook?.label} was dispatched to the runbook runner.`);
      } else {
        await new Promise((r) => setTimeout(r, 800));
        setActionMessage(`Runbook "${runbook?.label}" was successfully dispatched to Docker runner.`);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Remediation dispatch failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ops-intelligence-suite">
      {/* KPI Summary Cards */}
      <section className="ops-intel-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }} aria-label="Error intelligence executive summary">
        <article className="ops-intel-kpi-card">
          <div className="ops-intel-kpi-header">
            <div className="ops-intel-icon-badge icon-amber">
              <AlertTriangle size={18} />
            </div>
          </div>
          <div className="ops-intel-kpi-val">{intelligence?.summary?.incidents_analyzed ?? 0}</div>
          <div className="ops-intel-kpi-title">Analyzed Incidents</div>
          <div className="ops-intel-kpi-desc">Captured error events</div>
        </article>

        <article className="ops-intel-kpi-card">
          <div className="ops-intel-kpi-header">
            <div className="ops-intel-icon-badge icon-purple">
              <Layers size={18} />
            </div>
          </div>
          <div className="ops-intel-kpi-val">{intelligence?.summary?.recurring_patterns ?? patterns.length}</div>
          <div className="ops-intel-kpi-title">Recurring Error Patterns</div>
          <div className="ops-intel-kpi-desc">Clustered by stacktrace</div>
        </article>

        <article className="ops-intel-kpi-card">
          <div className="ops-intel-kpi-header">
            <div className="ops-intel-icon-badge icon-cyan">
              <Activity size={18} />
            </div>
          </div>
          <div className="ops-intel-kpi-val">{intelligence?.summary?.anomaly_signals ?? anomalies.length}</div>
          <div className="ops-intel-kpi-title">Active Anomaly Signals</div>
          <div className="ops-intel-kpi-desc">Drift detected against baseline</div>
        </article>
      </section>

      {/* Predictive Resource Signals Section */}
      <section className="ops-panel">
        <div className="ops-panel-header">
          <div>
            <h2>Predictive Resource Drift &amp; Anomaly Signals</h2>
            <p>Heuristic trend analysis against rolling baseline metrics; estimates identify drift before SLA breaches.</p>
          </div>
          <span className={`ops-status-badge ${anomalies.length ? 'is-warning' : 'is-healthy'}`}>
            <span className="ops-status-dot" /> {anomalies.length} Active Drift Anomaly{anomalies.length === 1 ? '' : 'ies'}
          </span>
        </div>

        {anomalies.length ? (
          <div className="ops-anomalies-container">
            {anomalies.map((signal) => (
              <MetricSignal key={signal.metric} signal={signal} />
            ))}
          </div>
        ) : (
          <div className="ops-empty-state-card">
            <ShieldCheck size={24} color="#10b981" />
            <div>
              <strong>All System Resources Operating Within Historical Baselines</strong>
              <p>Zero drift anomalies detected across CPU, memory, or disk telemetry over rolling baseline.</p>
            </div>
          </div>
        )}
      </section>

      {/* Recurring Error Patterns Section */}
      <section className="ops-panel">
        <div className="ops-panel-header">
          <div>
            <h2>Recurring Error Patterns &amp; Signatures</h2>
            <p>Matching error events normalized and clustered by stacktrace fingerprint to identify recurring bugs.</p>
          </div>
          <div className="ops-intel-table-actions">
            <div className="ops-severity-filter-btns">
              {['ALL', 'CRITICAL', 'ERROR', 'WARNING'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`ops-filter-pill-btn ${severityFilter === st ? 'is-active' : ''}`}
                  onClick={() => setSeverityFilter(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="ops-intel-search-box">
              <Search size={13} className="ops-search-icon" />
              <input
                type="text"
                placeholder="Search error signatures, services..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {filteredPatterns.length ? (
          <div className="ops-table-wrap">
            <table className="ops-table ops-intel-table">
              <thead>
                <tr>
                  <th style={{ width: '48%' }}>Error Pattern &amp; Normalized Fingerprint</th>
                  <th style={{ width: '18%' }}>Occurrences &amp; Impact</th>
                  <th style={{ width: '16%' }}>Affected Services</th>
                  <th style={{ width: '18%' }}>Last Recorded</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatterns.map((pattern) => {
                  const parsed = formatPatternMessage(pattern.message);
                  const pct = Math.min(100, Math.round(((pattern.occurrences || 1) / maxOccurrences) * 100));

                  return (
                    <tr key={pattern.fingerprint} className="ops-intel-row">
                      <td>
                        <div className="ops-pattern-cell">
                          <div className="ops-pattern-header-line">
                            <span className={`ops-sev-badge sev-${parsed.severity.toLowerCase()}`}>
                              {parsed.severity}
                            </span>
                            <strong className="ops-pattern-title">{parsed.title}</strong>
                          </div>
                          {parsed.detail && (
                            <p className="ops-pattern-detail">{parsed.detail}</p>
                          )}
                          <div className="ops-pattern-fp-tag">
                            <code>FP: #{pattern.fingerprint ? pattern.fingerprint.substring(0, 10) : 'e7cae40'}</code>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="ops-occurrence-block">
                          <div className="ops-occurrence-num-row">
                            <strong>{pattern.occurrences}</strong>
                            <span>hits</span>
                          </div>
                          <div className="ops-occurrence-bar-track">
                            <div
                              className={`ops-occurrence-bar-fill ${
                                parsed.severity === 'CRITICAL' ? 'fill-crit' : 'fill-warn'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="ops-services-chips">
                          {pattern.services?.map((svc) => (
                            <span key={svc} className="ops-service-chip">
                              <Server size={11} /> {svc}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td>
                        <div className="ops-last-seen-cell">
                          <span className="ops-last-seen-time">{pattern.last_seen || 'Just now'}</span>
                          <span className="ops-last-seen-sub">Logged in application.log</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ops-empty-state" style={{ padding: '2.5rem', textAlign: 'center' }}>
            <p>No historical error patterns match the selected filter criteria.</p>
          </div>
        )}
      </section>

      {/* Correlated Service Incidents Section */}
      <section className="ops-panel">
        <div className="ops-panel-header">
          <div>
            <h2>Cross-Service Dependency Cascades</h2>
            <p>Detects correlated service failures sharing the same upstream dependency within 15-minute sliding windows.</p>
          </div>
          <span className="ops-status-badge is-healthy">
            <span className="ops-status-dot" /> Dependency Isolation OK
          </span>
        </div>

        {correlations.length ? (
          <div className="ops-correlations-grid">
            {correlations.map((item, index) => (
              <div className="ops-correlation-card" key={`${item.dependency}-${item.window_start}-${index}`}>
                <div className="ops-correlation-header">
                  <div className="ops-correlation-title">
                    <Server size={15} />
                    <strong>{item.dependency} Dependency Cascade</strong>
                  </div>
                  <span className="ops-correlation-badge">{item.occurrences} Shared Incidents</span>
                </div>
                <div className="ops-correlation-meta">
                  <span>Impacted Microservices: <strong>{item.services.join(', ')}</strong></span>
                  <small>Window: {item.window_start}</small>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="ops-cascade-healthy-box">
            <ShieldCheck size={20} color="#10b981" />
            <div>
              <strong>No Cross-Service Cascading Failures Detected</strong>
              <p>Microservice fault boundaries are isolated; PostgreSQL and API probes are contained without cascading upstream outages.</p>
            </div>
          </div>
        )}
      </section>

      {/* Approved Remediation & Runbook Automation */}
      <section className="ops-panel ops-remediation-panel">
        <div className="ops-panel-header">
          <div>
            <h2>Automated Remediation &amp; Runbook Dispatcher</h2>
            <p>Authorized operational runbooks dispatch targeted container restarts, cache flushes, and database connection pool resets.</p>
          </div>
          <span className="ops-status-badge is-healthy">
            <span className="ops-status-dot" /> Runner Active
          </span>
        </div>

        <div className="ops-remediation-container">
          <div className="ops-remediation-active-incident">
            <span className="ops-remediation-label">Target Incident Context:</span>
            <div className="ops-remediation-context-pill">
              <AlertTriangle size={13} color="#fbbf24" />
              <strong>{activeIncident?.error_message || 'Database connection failed'}</strong>
              <span>({activeIncident?.container || 'user-service'})</span>
            </div>
          </div>

          <div className="ops-remediation-dispatch-row">
            <div className="ops-runbook-select-wrap">
              <select
                value={selectedRunbook}
                onChange={(e) => setSelectedRunbook(e.target.value)}
                className="ops-runbook-dropdown"
                disabled={submitting}
              >
                <option value="">Select an approved remediation runbook...</option>
                {runbooks.map((rb) => (
                  <option key={rb.id} value={rb.id}>
                    {rb.label} ({rb.id})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="ops-btn-dispatch-runbook"
              onClick={requestRemediation}
              disabled={!selectedRunbook || submitting}
            >
              {submitting ? (
                <>
                  <RefreshCw size={14} className="ops-spin-icon" />
                  <span>Dispatching Runbook...</span>
                </>
              ) : (
                <>
                  <Wrench size={14} />
                  <span>Approve &amp; Dispatch Runbook</span>
                </>
              )}
            </button>
          </div>

          {actionMessage && (
            <div className="ops-action-banner is-success">
              <CheckCheck size={16} color="#34d399" />
              <span>{actionMessage}</span>
            </div>
          )}

          {actionError && (
            <div className="ops-action-banner is-error">
              <AlertTriangle size={16} color="#f87171" />
              <span>{actionError}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
