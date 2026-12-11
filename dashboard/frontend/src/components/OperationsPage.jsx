import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  FileCode,
  GitBranch,
  HardDrive,
  Layers,
  MessageSquare,
  Search,
  Server,
  Settings2,
  Shield,
  Sparkles,
  Workflow,
  Radio,
  Zap,
  Filter
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Cell,
  CartesianGrid
} from 'recharts';
import SreCopilotPage from './SreCopilotPage';
import LiveMonitoringPanel from './LiveMonitoringPanel';
import LogTerminal from './LogTerminal';
import SettingsPage from './SettingsPage';
import StatusBadge from './common/StatusBadge';
import EmptyState from './common/EmptyState';

const descriptions = {
  monitoring: 'Live host resource telemetry, cAdvisor container metrics, and historical trend analysis.',
  logs: 'Search, filter, inspect, and stream records returned by the application log collector.',
  incidents: 'Comprehensive incident registry, lifecycle status tracking, and direct diagnostic navigation.',
  copilot: 'Interactive SRE Copilot for incident Q&A, log queries, and step-by-step remediation guidance.',
  services: 'Health checks exposed by the application, PostgreSQL database, and monitoring API.',
  reporting: 'Service reliability metrics, SLA compliance, incident distribution, and log volume analytics.',
  settings: 'Configure local polling behavior and verify monitoring backend connectivity.'
};

function isHealthy(status) {
  return status === 'UP' || status === 'healthy';
}

function value(val, suffix = '') {
  return Number.isFinite(Number(val)) ? `${Number(val).toFixed(1)}${suffix}` : '—';
}

function MetricTile({ label, reading, detail, Icon }) {
  return (
    <article className="ds-kpi-card" style={{ cursor: 'default' }}>
      <div className="ds-kpi-header">
        <span className="ds-kpi-title">{label}</span>
        <div className="ds-kpi-icon-wrap is-blue">
          <Icon size={16} strokeWidth={2} />
        </div>
      </div>
      <div className="ds-kpi-value">{reading}</div>
      <div className="ds-kpi-footer">
        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{detail}</span>
      </div>
    </article>
  );
}

function IncidentTable({ incidents, selectedId, onSelect, onNavigate }) {
  return incidents.length ? (
    <div className="ds-table-wrap">
      <table className="ds-table">
        <thead>
          <tr>
            <th>Severity</th>
            <th>Incident Summary</th>
            <th>Service Target</th>
            <th>Timestamp</th>
            <th>Resolution</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((incident) => {
            const isCrit = String(incident.level || '').toUpperCase() === 'CRITICAL';
            const isSelected = selectedId === incident.id;
            return (
              <React.Fragment key={incident.id}>
                <tr
                  className={isSelected ? 'is-selected' : ''}
                  style={{ cursor: 'pointer' }}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(incident.id);
                    }
                  }}
                  onClick={() => onSelect(incident.id)}
                >
                  <td>
                    <StatusBadge
                      status={isCrit ? 'critical' : 'warning'}
                      label={incident.level || 'ERROR'}
                      size="sm"
                    />
                  </td>
                  <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                    {incident.error_message || 'Incident details unavailable'}
                  </td>
                  <td>
                    <code className="ds-code">{incident.container || '—'}</code>
                  </td>
                  <td style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>
                    {incident.timestamp || '—'}
                  </td>
                  <td>
                    <StatusBadge
                      status={incident.resolution_state ? 'healthy' : 'neutral'}
                      label={incident.resolution_state || 'Open'}
                      size="sm"
                    />
                  </td>
                </tr>
                {isSelected && (
                  <tr>
                    <td colSpan={5} style={{ padding: '1rem 1.25rem', backgroundColor: 'var(--bg-surface-subtle)', borderBottom: '1px solid var(--border-default)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                          <Sparkles size={15} color="var(--color-purple)" />
                          <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                            {incident.id}
                          </strong>
                          <span className="ds-badge ds-badge-neutral" style={{ fontSize: '11px' }}>
                            {incident.occurrence_count || 1} occurrence(s)
                          </span>
                          {incident.ai_diagnosis?.confidence != null && (
                            <span className="ds-badge ds-badge-purple" style={{ fontSize: '11px' }}>
                              {Number(incident.ai_diagnosis.confidence).toFixed(1)}% AI Confidence
                            </span>
                          )}
                          <code className="ds-code" style={{ fontSize: '11px' }}>
                            {incident.code_context?.potential_code_location || (incident.code_context?.file ? `${incident.code_context.file}:${incident.code_context.line || 0}` : 'General Exception')}
                          </code>
                        </div>

                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="ds-btn ds-btn-primary ds-btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate?.('copilot');
                            }}
                          >
                            <Sparkles size={13} />
                            <span>Ask SRE Copilot</span>
                            <ArrowRight size={12} />
                          </button>
                          <button
                            type="button"
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelect(incident.id);
                            }}
                          >
                            Close
                          </button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                        <div style={{ padding: '0.8rem 0.95rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                          <strong style={{ fontSize: '11.5px', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                            AI Root Cause Analysis
                          </strong>
                          <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                            {incident.ai_diagnosis?.probable_root_cause || 'Root cause analysis unavailable.'}
                          </p>
                        </div>
                        <div style={{ padding: '0.8rem 0.95rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                          <strong style={{ fontSize: '11.5px', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                            Suggested Remediation ({incident.ai_diagnosis?.recommended_action || 'INSPECT'})
                          </strong>
                          <p style={{ margin: 0, fontSize: '12.5px', lineHeight: 1.5, color: 'var(--text-primary)' }}>
                            {incident.ai_diagnosis?.suggested_solution || incident.ai_diagnosis?.ai_recommendation || 'Review logs and service health.'}
                          </p>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  ) : (
    <EmptyState
      icon={CheckCircle2}
      title="No incidents match filter"
      description="Zero active service degradation records in this view."
    />
  );
}

function IncidentSelectorBar({ incidents, selectedId, onSelect, currentTabTitle, icon: Icon = Workflow }) {
  if (!incidents || !incidents.length) return null;
  const currentId = selectedId || incidents[0]?.id;
  const currentIndex = incidents.findIndex((i) => i.id === currentId);

  return (
    <div className="ds-card" style={{ padding: '0.75rem 1.25rem', marginBottom: '1.25rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Icon size={16} color="var(--color-purple)" />
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)' }}>
            Active Incident for {currentTabTitle}:
          </span>
          <select
            className="ds-select"
            value={currentId}
            onChange={(e) => onSelect(e.target.value)}
            style={{ fontWeight: 500, maxWidth: '420px' }}
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} — {inc.error_message?.slice(0, 45) || 'Incident'} ({inc.timestamp || 'N/A'})
              </option>
            ))}
          </select>
        </div>
        <span style={{ fontSize: '12px', color: 'var(--text-faint)' }}>
          Incident {currentIndex >= 0 ? currentIndex + 1 : 1} of {incidents.length} recorded
        </span>
      </div>
    </div>
  );
}

function IncidentsView({
  incidents,
  selectedIncidentId,
  onSelectIncident,
  onNavigate
}) {
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedId, setInspectedId] = useState(null);

  const inspectedIncident = incidents.find((inc) => inc.id === inspectedId) || null;

  const filtered = incidents.filter((inc) => {
    const matchesSev = filterSeverity === 'ALL' || String(inc.level).toUpperCase() === filterSeverity;
    const matchesQuery =
      !searchQuery ||
      inc.id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inc.error_message?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inc.container?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSev && matchesQuery;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section className="ds-card">
        <div className="ds-card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h2 className="ds-card-title">
              <Shield size={16} color="var(--accent-primary)" />
              <span>Incident Registry & Lifecycle</span>
            </h2>
            <p className="ds-card-subtitle">
              Select any recorded incident to review metadata and jump directly to root cause or AI copilot.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div className="ds-search-box">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search incidents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '180px' }}
              />
            </div>

            <select
              className="ds-select"
              value={filterSeverity}
              onChange={(e) => setFilterSeverity(e.target.value)}
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical Only</option>
              <option value="ERROR">Error Only</option>
              <option value="WARNING">Warning Only</option>
            </select>

            <span className="ds-badge ds-badge-neutral" style={{ fontSize: '11px' }}>
              {filtered.length} of {incidents.length}
            </span>
          </div>
        </div>

        <div className="ds-card-body" style={{ padding: 0 }}>
          <IncidentTable
            incidents={filtered}
            selectedId={inspectedId}
            onNavigate={onNavigate}
            onSelect={(id) => {
              setInspectedId((prev) => (prev === id ? null : id));
              onSelectIncident?.(id);
            }}
          />
        </div>
      </section>
    </div>
  );
}

function CustomBarTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: 'var(--chart-tooltip-bg)',
        border: '1px solid var(--chart-tooltip-border)',
        borderRadius: '8px',
        padding: '6px 10px',
        boxShadow: 'var(--shadow-dropdown)',
        color: 'var(--text-primary)'
      }}>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{payload[0].payload.name}</div>
        <div style={{ fontSize: '13px', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
          {payload[0].value} records
        </div>
      </div>
    );
  }
  return null;
}

function ReportingView({ metrics, incidents, logs, errorIntelligence, systemStatus }) {
  const healthy = systemStatus?.status === 'UP' || systemStatus?.status === 'healthy';
  const totalIncidents = incidents?.length || 0;
  const criticalCount = incidents?.filter((i) => String(i.level).toUpperCase() === 'CRITICAL').length || 0;
  const errorCount = totalIncidents - criticalCount;
  const totalLogs = logs?.lines?.length || 0;
  const logSummary = logs?.summary || { info: 0, warning: 0, error: 0, total: totalLogs };
  const requestsTotal = metrics?.service?.requests_total ?? 0;
  const requestErrors = metrics?.service?.errors_total ?? 0;
  const successRate = requestsTotal > 0 ? (((requestsTotal - requestErrors) / requestsTotal) * 100).toFixed(1) : (healthy ? '100.0' : '0.0');

  const incidentChartData = [
    { name: 'Critical', count: criticalCount, color: '#ef4444' },
    { name: 'Warnings', count: errorCount, color: '#f59e0b' },
    { name: 'Recurring', count: errorIntelligence?.summary?.recurring_patterns || 0, color: '#8b5cf6' }
  ];

  const logChartData = [
    { name: 'Info', count: logSummary.info, color: '#10b981' },
    { name: 'Warning', count: logSummary.warning, color: '#f59e0b' },
    { name: 'Error', count: logSummary.error, color: '#ef4444' }
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <section className="ds-kpi-grid">
        <MetricTile label="Service Availability" reading={healthy ? '100%' : 'Degraded'} detail={healthy ? 'All probes responding' : 'Health checks failing'} Icon={CheckCircle2} />
        <MetricTile label="Request Success Rate" reading={requestsTotal > 0 ? `${successRate}%` : '—'} detail={`${requestsTotal} requests measured`} Icon={Activity} />
        <MetricTile label="Total Incidents Logged" reading={totalIncidents} detail={`${criticalCount} Critical · ${errorCount} Warning`} Icon={AlertTriangle} />
        <MetricTile label="AI Triage Engine" reading={totalIncidents > 0 ? 'Active' : 'Standby'} detail="Groq LPU hardware accelerated" Icon={Sparkles} />
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
        <section className="ds-card">
          <div className="ds-card-header">
            <div>
              <h2 className="ds-card-title">Incident Severity Distribution</h2>
              <p className="ds-card-subtitle">Frequency distribution across recorded system failures.</p>
            </div>
          </div>
          <div className="ds-card-body" style={{ height: 200, padding: '1rem 0.5rem 0.5rem 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incidentChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--chart-axis)" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} />
                <YAxis stroke="var(--chart-axis)" tick={{ fontSize: 10, fill: 'var(--chart-axis)' }} allowDecimals={false} />
                <RechartsTooltip content={<CustomBarTooltip />} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {incidentChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="ds-card-footer">
            <span style={{ fontSize: '12px' }}>Critical: <strong style={{ color: 'var(--color-danger)' }}>{criticalCount}</strong></span>
            <span style={{ fontSize: '12px' }}>Warnings: <strong style={{ color: 'var(--color-warning)' }}>{errorCount}</strong></span>
            <span style={{ fontSize: '12px' }}>Recurring: <strong style={{ color: 'var(--color-purple)' }}>{errorIntelligence?.summary?.recurring_patterns || 0}</strong></span>
          </div>
        </section>

        <section className="ds-card">
          <div className="ds-card-header">
            <div>
              <h2 className="ds-card-title">Telemetry Log Volume Breakdown</h2>
              <p className="ds-card-subtitle">Log distribution captured across microservices.</p>
            </div>
          </div>
          <div className="ds-card-body" style={{ height: 200, padding: '1rem 0.5rem 0.5rem 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={logChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--chart-axis)" tick={{ fontSize: 11, fill: 'var(--chart-axis)' }} />
                <YAxis stroke="var(--chart-axis)" tick={{ fontSize: 10, fill: 'var(--chart-axis)' }} allowDecimals={false} />
                <RechartsTooltip content={<CustomBarTooltip />} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {logChartData.map((entry, index) => (
                    <Cell key={`log-cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="ds-card-footer">
            <span style={{ fontSize: '12px' }}>Info: <strong style={{ color: 'var(--color-success)' }}>{logSummary.info}</strong></span>
            <span style={{ fontSize: '12px' }}>Warning: <strong style={{ color: 'var(--color-warning)' }}>{logSummary.warning}</strong></span>
            <span style={{ fontSize: '12px' }}>Error: <strong style={{ color: 'var(--color-danger)' }}>{logSummary.error}</strong></span>
          </div>
        </section>
      </div>
    </div>
  );
}

function ServiceTable({ systemStatus, backendConnected, ec2Config, metrics }) {
  const database = systemStatus?.dependencies?.postgresql || { status: 'UNKNOWN' };
  const userAppHealthy = systemStatus?.status === 'UP' || systemStatus?.status === 'healthy';
  const dbHealthy = database.status === 'UP' || systemStatus?.details?.database === 'healthy';
  const ec2Active = Boolean(ec2Config?.active);
  const ec2Connected = Boolean(metrics?.ec2?.connected || ec2Config?.status === 'CONNECTED');

  const rows = ec2Active
    ? [
        {
          name: 'Target EC2 Host (SSH)',
          zone: 'AWS EC2 Instance',
          probe: `SSH :${ec2Config.ssh_port || 22} (${ec2Config.ssh_user || 'ubuntu'})`,
          state: ec2Connected ? 'UP' : 'DOWN',
          result: ec2Connected
            ? `${metrics?.host?.platform || 'Linux'} · Uptime ${metrics?.uptime?.formatted || '—'}`
            : (metrics?.ec2?.error || ec2Config?.last_error || 'Awaiting SSH handshake'),
          endpoint: ec2Config.ec2_host
        },
        {
          name: ec2Config.app_name || 'EC2 Hosted Application',
          zone: 'EC2 Application Process',
          probe: `HTTP ${ec2Config.app_health_path || '/health'} (:${ec2Config.app_port || 5000})`,
          state: userAppHealthy ? 'UP' : 'DOWN',
          result: systemStatus?.http_code
            ? `HTTP ${systemStatus.http_code}${systemStatus.latency_ms != null ? ` · ${systemStatus.latency_ms} ms` : ''}${systemStatus.via ? ` (${systemStatus.via})` : ''}`
            : (systemStatus?.details?.error || 'Unreachable'),
          endpoint: `http://${ec2Config.ec2_host}:${ec2Config.app_port || 5000}${ec2Config.app_health_path || '/health'}`
        },
        {
          name: 'Remote EC2 Log Stream',
          zone: 'EC2 SSH Log Tailer',
          probe: ec2Config.docker_container ? `Docker (${ec2Config.docker_container})` : 'File Tail (SSH)',
          state: ec2Connected ? 'UP' : 'UNKNOWN',
          result: ec2Config.remote_log_path || ec2Config.docker_container || 'No log path configured',
          endpoint: ec2Config.remote_log_path || ec2Config.docker_container || '—'
        },
        {
          name: 'Monitoring Dashboard API',
          zone: 'Local Ops Control Plane',
          probe: 'FastAPI + React SPA (:5050)',
          state: backendConnected ? 'UP' : 'DOWN',
          result: backendConnected ? 'Live REST & SSE stream active' : 'Unavailable',
          endpoint: 'http://localhost:5050'
        },
        {
          name: 'Groq AI Triage Engine',
          zone: 'External LLM Inference',
          probe: 'Groq API (LLaMA 3.3 70B)',
          state: 'UP',
          result: 'Root-cause analysis & secret masking ready',
          endpoint: 'https://api.groq.com'
        }
      ]
    : [
        {
          name: 'Web Application (user-service)',
          zone: 'Local Host',
          probe: 'HTTP /health (:5000)',
          state: userAppHealthy ? 'UP' : 'DOWN',
          result: systemStatus?.http_code ? `HTTP ${systemStatus.http_code}${systemStatus.latency_ms != null ? ` · ${systemStatus.latency_ms} ms` : ''}` : (userAppHealthy ? 'HTTP 200 (Active)' : 'Connection refused'),
          endpoint: 'http://localhost:5000'
        },
        {
          name: 'Database (devops-postgres)',
          zone: 'Local Host',
          probe: 'Direct PostgreSQL SELECT 1 (:5432)',
          state: dbHealthy ? 'UP' : 'DOWN',
          result: dbHealthy ? `Connected${database.latency_ms != null ? ` · ${database.latency_ms} ms` : ''}` : (database.reason || 'Standby / Down'),
          endpoint: 'localhost:5432'
        },
        {
          name: 'Monitoring Dashboard API',
          zone: 'Local Ops Control Plane',
          probe: 'FastAPI + React Dashboard (:5050)',
          state: backendConnected ? 'UP' : 'DOWN',
          result: backendConnected ? 'Live REST & SSE active' : 'Unavailable',
          endpoint: 'http://localhost:5050'
        },
        {
          name: 'Groq AI Triage Engine',
          zone: 'External LLM Inference',
          probe: 'Groq API (Llama 3.3 70B Versatile)',
          state: 'UP',
          result: 'Sub-second RCA reasoning engine ready',
          endpoint: 'https://api.groq.com'
        }
      ];

  return (
    <div className="ds-card">
      <div className="ds-card-header">
        <div>
          <h2 className="ds-card-title">
            <Server size={16} color="var(--accent-primary)" />
            <span>{ec2Active ? `EC2 Monitored Services (${ec2Config.ec2_host})` : 'Monitored Services Fleet'}</span>
          </h2>
          <p className="ds-card-subtitle">
            {ec2Active
              ? 'Direct EC2-only monitoring via SSH (.pem) and application health/log probes.'
              : 'Local host services. Connect an EC2 instance in System Settings → EC2 Connection to monitor a remote app.'}
          </p>
        </div>
        <StatusBadge status={ec2Active ? (ec2Connected ? 'healthy' : 'warning') : 'healthy'} label={ec2Active ? 'EC2-Only Mode' : 'Local Mode'} />
      </div>
      <div className="ds-card-body" style={{ padding: 0 }}>
        <table className="ds-table">
          <thead>
            <tr>
              <th>Service / Component</th>
              <th>Host Topology Zone</th>
              <th>Probe &amp; Port</th>
              <th>Latest Result</th>
              <th>Endpoint / URI</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{row.name}</td>
                <td>
                  <span className="ds-badge ds-badge-neutral" style={{ fontSize: '11px' }}>{row.zone}</span>
                </td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{row.probe}</td>
                <td style={{ fontSize: '12.5px' }}>{row.result}</td>
                <td>
                  <code className="ds-code">{row.endpoint}</code>
                </td>
                <td>
                  <StatusBadge
                    status={row.state === 'UP' ? 'healthy' : row.state === 'UNKNOWN' ? 'neutral' : 'critical'}
                    label={row.state === 'UP' ? 'Healthy' : row.state === 'UNKNOWN' ? 'Unknown' : 'Down'}
                    size="sm"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function OperationsPage({
  activeTab,
  onNavigate,
  theme,
  onToggleTheme,
  systemStatus,
  metrics,
  ec2Config,
  metricsHistory,
  metricsHistoryError,
  backendConnected,
  endpointStatus,
  hasMetricHistory,
  logs,
  incidents,
  errorIntelligence,
  selectedIncidentId,
  activeIncident,
  onSelectIncident,
  isRefreshing,
  onRefresh,
  remediateIncident,
  pollInterval,
  setPollInterval
}) {
  const titles = {
    monitoring: 'Live Metrics & Telemetry',
    logs: 'Log Explorer & Tracing',
    incidents: 'Incident Registry & Triage',
    ai: 'AI Diagnostic Troubleshooter',
    services: 'Services & Applications',
    reporting: 'Reports, SLAs & Analytics',
    settings: 'System Settings & Telemetry'
  };

  const title = titles[activeTab] || 'Operations';
  const sourceKey = {
    monitoring: 'metrics',
    reporting: 'metrics',
    logs: 'logs',
    incidents: 'incidents',
    ai: 'incidents',
    copilot: 'incidents',
    services: 'systemStatus',
    alerts: 'incidents',
    notifications: 'incidents'
  }[activeTab];

  const pageSourceStatus = sourceKey ? endpointStatus?.[sourceKey] : false;
  const sourceLabel = pageSourceStatus
    ? 'Live API Stream'
    : hasMetricHistory && sourceKey === 'metrics'
      ? 'Realtime Telemetry'
      : backendConnected
        ? 'Live Monitoring Connected'
        : 'Connecting to API...';

  let content;
  if (activeTab === 'monitoring') {
    content = (
      <LiveMonitoringPanel
        systemStatus={systemStatus}
        metrics={metrics}
        history={metricsHistory}
        historyError={metricsHistoryError}
        endpointStatus={endpointStatus}
      />
    );
  } else if (activeTab === 'logs') {
    content = <LogTerminal logs={logs} isRefreshing={isRefreshing} onRefresh={onRefresh} onNavigate={onNavigate} />;
  } else if (activeTab === 'incidents') {
    content = (
      <IncidentsView
        incidents={incidents}
        selectedIncidentId={selectedIncidentId}
        onSelectIncident={onSelectIncident}
        activeIncident={activeIncident}
        onNavigate={onNavigate}
      />
    );
  } else if (activeTab === 'copilot') {
    content = (
      <SreCopilotPage
        incidents={incidents}
        activeIncident={activeIncident}
        selectedIncidentId={selectedIncidentId}
        onSelectIncident={onSelectIncident}
      />
    );
  } else if (activeTab === 'reporting') {
    content = (
      <ReportingView
        metrics={metrics}
        incidents={incidents}
        logs={logs}
        errorIntelligence={errorIntelligence}
        systemStatus={systemStatus}
      />
    );
  } else if (activeTab === 'services') {
    content = <ServiceTable systemStatus={systemStatus} backendConnected={backendConnected} ec2Config={ec2Config} metrics={metrics} />;
  } else if (activeTab === 'settings') {
    content = (
      <SettingsPage
        backendConnected={backendConnected}
        pollInterval={pollInterval}
        setPollInterval={setPollInterval}
        systemStatus={systemStatus}
        metrics={metrics}
        ec2Config={ec2Config}
        incidents={incidents}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onNavigate={onNavigate}
        onRefresh={onRefresh}
      />
    );
  } else {
    content = <ServiceTable systemStatus={systemStatus} backendConnected={backendConnected} ec2Config={ec2Config} metrics={metrics} />;
  }

  return (
    <motion.div
      key={activeTab}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}
    >
      {/* Page Header */}
      {activeTab !== 'settings' && (
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <div>
            <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
              {title}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: 'var(--text-muted)' }}>
              {descriptions[activeTab] || 'Operational monitoring workspace.'}
            </p>
          </div>
          <StatusBadge
            status={pageSourceStatus || backendConnected ? 'healthy' : 'warning'}
            label={sourceLabel}
            pulse={pageSourceStatus || backendConnected}
          />
        </div>
      )}

      {/* Main Module Content */}
      <div className="ops-module-content">
        {content}
      </div>
    </motion.div>
  );
}
