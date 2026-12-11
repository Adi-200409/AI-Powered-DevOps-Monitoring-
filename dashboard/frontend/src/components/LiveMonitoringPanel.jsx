import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Database,
  Network,
  Server
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import StatusBadge from './common/StatusBadge';

const RANGE_OPTIONS = [
  { label: '1 hour', seconds: 3600 },
  { label: '6 hours', seconds: 21600 },
  { label: '24 hours', seconds: 86400 },
  { label: '7 days', seconds: 604800 }
];

function formatNumber(number, suffix = '') {
  return number !== null && number !== undefined && Number.isFinite(Number(number))
    ? `${Number(number).toFixed(1)}${suffix}`
    : '—';
}

function formatBytesPerSecond(value) {
  if (!Number.isFinite(Number(value))) return '—';
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
  let amount = Number(value);
  let unitIndex = 0;
  while (amount >= 1024 && unitIndex < units.length - 1) {
    amount /= 1024;
    unitIndex += 1;
  }
  return `${amount.toFixed(unitIndex ? 1 : 0)} ${units[unitIndex]}`;
}

function timeAgo(sampledAt, now) {
  if (!sampledAt) return 'No sample timestamp';
  const age = Math.max(0, Math.floor((now - new Date(sampledAt).getTime()) / 1000));
  if (!Number.isFinite(age)) return 'Invalid sample timestamp';
  if (age < 5) return 'Updated just now';
  if (age < 60) return `Updated ${age}s ago`;
  return `Updated ${Math.floor(age / 60)}m ago`;
}

function StateBadge({ state, children }) {
  const normalized = String(state || 'unknown').toLowerCase();
  const label = children || (normalized.charAt(0).toUpperCase() + normalized.slice(1));
  return (
    <StatusBadge
      status={normalized}
      label={label}
      pulse={normalized === 'warning' || normalized === 'critical' || normalized === 'down'}
      size="sm"
    />
  );
}

function CustomResourceTooltip({ active, payload, unit = '%', threshold }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const val = payload[0].value;
    const isCrit = threshold?.critical && val >= threshold.critical;
    const isWarn = threshold?.warning && val >= threshold.warning;
    return (
      <div style={{
        background: 'var(--chart-tooltip-bg, #ffffff)',
        border: '1px solid var(--chart-tooltip-border, #e2e8f0)',
        borderRadius: '8px',
        padding: '8px 12px',
        boxShadow: 'var(--shadow-dropdown, 0 8px 24px rgba(0, 0, 0, 0.15))',
        color: 'var(--text-primary, #0f172a)'
      }}>
        <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', marginBottom: '4px' }}>
          {data.fullTime || 'Sample'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--text-primary, #0f172a)', fontFamily: 'var(--font-mono, monospace)' }}>
            {Number(val).toFixed(1)}{unit}
          </span>
          <span style={{
            fontSize: '10px',
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: '4px',
            background: isCrit ? 'var(--color-danger-bg)' : isWarn ? 'var(--color-warning-bg)' : 'var(--color-success-bg)',
            color: isCrit ? 'var(--color-danger-text)' : isWarn ? 'var(--color-warning-text)' : 'var(--color-success-text)'
          }}>
            {isCrit ? 'CRITICAL' : isWarn ? 'WARNING' : 'NORMAL'}
          </span>
        </div>
      </div>
    );
  }
  return null;
}

function ResourceHistoryChart({ title, field, history = [], threshold, color, rangeSeconds }) {
  const cutoff = Date.now() - rangeSeconds * 1000;
  const historyList = Array.isArray(history) ? history : [];
  const points = historyList.filter((sample) => {
    const time = new Date(sample.sampled_at).getTime();
    return (
      Number.isFinite(time) &&
      time >= cutoff &&
      sample[field] !== null &&
      sample[field] !== undefined &&
      Number.isFinite(Number(sample[field]))
    );
  });

  const chartData = points.map((sample) => {
    const d = new Date(sample.sampled_at);
    return {
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      fullTime: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      value: Number(sample[field])
    };
  });

  return (
    <article className="ops-history-card">
      <div className="ops-history-card-heading">
        <div>
          <h3>{title}</h3>
          <span>{points.length} stored samples</span>
        </div>
        <div className="ops-history-legend">
          <span><i style={{ background: color }} />Utilization</span>
        </div>
      </div>
      {chartData.length < 2 ? (
        <div className="ops-chart-empty-state">
          <Activity size={17} />
          <span>{chartData.length ? 'Waiting for another persisted sample.' : 'No samples in this time range.'}</span>
        </div>
      ) : (
        <div style={{ width: '100%', height: 180, marginTop: '0.75rem' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
              <defs>
                <linearGradient id={`grad-${field}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={color} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={color} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid, #f1f5f9)" vertical={false} />
              <XAxis dataKey="time" stroke="var(--chart-axis, #94a3b8)" tick={{ fontSize: 10, fill: 'var(--chart-axis, #94a3b8)' }} minTickGap={25} />
              <YAxis domain={[0, 100]} stroke="var(--chart-axis, #94a3b8)" tick={{ fontSize: 10, fill: 'var(--chart-axis, #94a3b8)' }} tickFormatter={(v) => `${v}%`} />
              <Tooltip content={<CustomResourceTooltip threshold={threshold} unit="%" />} />
              {threshold?.warning && (
                <ReferenceLine
                  y={threshold.warning}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              )}
              {threshold?.critical && (
                <ReferenceLine
                  y={threshold.critical}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
              )}
              <Area
                type="monotone"
                dataKey="value"
                stroke={color}
                strokeWidth={2}
                fill={`url(#grad-${field})`}
                dot={false}
                activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="ops-history-card-foot">
        <span>Warn {threshold.warning}%</span>
        <span>Critical {threshold.critical}%</span>
        <span>{points[0] ? new Date(points[0].sampled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
        <span>{points.at(-1) ? new Date(points.at(-1).sampled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
      </div>
    </article>
  );
}

function CustomNetworkTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div style={{
        background: 'var(--chart-tooltip-bg, #ffffff)',
        border: '1px solid var(--chart-tooltip-border, #e2e8f0)',
        borderRadius: '8px',
        padding: '8px 12px',
        boxShadow: 'var(--shadow-dropdown, 0 8px 24px rgba(0, 0, 0, 0.15))',
        color: 'var(--text-primary, #0f172a)'
      }}>
        <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', marginBottom: '4px' }}>
          {data.fullTime || 'Sample'}
        </div>
        <div style={{ fontSize: '12px', color: '#0284c7', fontFamily: 'var(--font-mono, monospace)', fontWeight: 600 }}>
          Rx: {formatBytesPerSecond(data.received)}
        </div>
        <div style={{ fontSize: '12px', color: '#059669', fontFamily: 'var(--font-mono, monospace)', fontWeight: 600 }}>
          Tx: {formatBytesPerSecond(data.sent)}
        </div>
      </div>
    );
  }
  return null;
}

function NetworkHistoryChart({ history = [], rangeSeconds }) {
  const cutoff = Date.now() - rangeSeconds * 1000;
  const historyList = Array.isArray(history) ? history : [];
  const points = historyList.filter((sample) => {
    const time = new Date(sample.sampled_at).getTime();
    return (
      Number.isFinite(time) &&
      time >= cutoff &&
      ((sample.network_received_bytes_per_second !== null &&
        sample.network_received_bytes_per_second !== undefined &&
        Number.isFinite(Number(sample.network_received_bytes_per_second))) ||
        (sample.network_sent_bytes_per_second !== null &&
          sample.network_sent_bytes_per_second !== undefined &&
          Number.isFinite(Number(sample.network_sent_bytes_per_second))))
    );
  });

  const chartData = points.map((sample) => {
    const d = new Date(sample.sampled_at);
    return {
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      fullTime: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      received: Number(sample.network_received_bytes_per_second) || 0,
      sent: Number(sample.network_sent_bytes_per_second) || 0
    };
  });

  const maxRate = Math.max(
    1,
    ...chartData.flatMap((d) => [d.received, d.sent])
  );

  return (
    <article className="ops-history-card">
      <div className="ops-history-card-heading">
        <div>
          <h3>Network throughput</h3>
          <span>{points.length} stored samples</span>
        </div>
        <div className="ops-network-legend">
          <span><i className="received" style={{ background: '#38bdf8' }} />Received</span>
          <span><i className="sent" style={{ background: '#34d399' }} />Sent</span>
        </div>
      </div>
      {chartData.length < 2 ? (
        <div className="ops-chart-empty-state">
          <Network size={17} />
          <span>Waiting for two network samples in this range.</span>
        </div>
      ) : (
        <div style={{ width: '100%', height: 180, marginTop: '0.75rem' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
              <defs>
                <linearGradient id="grad-rx" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="grad-tx" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid, #f1f5f9)" vertical={false} />
              <XAxis dataKey="time" stroke="var(--chart-axis, #94a3b8)" tick={{ fontSize: 10, fill: 'var(--chart-axis, #94a3b8)' }} minTickGap={25} />
              <YAxis stroke="var(--chart-axis, #94a3b8)" tick={{ fontSize: 10, fill: 'var(--chart-axis, #94a3b8)' }} tickFormatter={(v) => formatBytesPerSecond(v)} />
              <Tooltip content={<CustomNetworkTooltip />} />
              <Area type="monotone" dataKey="received" stroke="#0284c7" strokeWidth={2} fill="url(#grad-rx)" dot={false} />
              <Area type="monotone" dataKey="sent" stroke="#059669" strokeWidth={2} fill="url(#grad-tx)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="ops-history-card-foot is-network-scale">
        <span>Peak {formatBytesPerSecond(maxRate)}</span>
        <span>0 B/s</span>
      </div>
    </article>
  );
}

function ServiceMetric({ label, value, detail, Icon, state }) {
  return (
    <div className="ops-service-metric">
      <span className="ops-service-icon"><Icon size={15} /></span>
      <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      {state && <StateBadge state={state} />}
    </div>
  );
}

export default function LiveMonitoringPanel({
  systemStatus,
  metrics,
  history = [],
  historyError,
  endpointStatus
}) {
  const [rangeSeconds, setRangeSeconds] = useState(3600);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const historyInRange = useMemo(() => {
    const cutoff = now - rangeSeconds * 1000;
    const historyList = Array.isArray(history) ? history : [];
    return historyList.filter((sample) => new Date(sample.sampled_at).getTime() >= cutoff);
  }, [history, now, rangeSeconds]);
  const thresholds = metrics?.thresholds || {};
  const service = metrics?.service || {};
  const database = systemStatus?.dependencies?.postgresql || { status: 'UNKNOWN' };
  const processes = metrics?.top_processes || [];
  const metricFresh = endpointStatus?.metrics && metrics?.sampled_at
    && now - new Date(metrics.sampled_at).getTime() < 30_000;

  return (
    <div className="ops-live-monitor">
      <div className="ops-live-toolbar">
        <div className="ops-live-toolbar-left">
          <div className="ops-live-freshness">
            <span className={`ops-freshness-indicator ${metricFresh ? 'is-fresh' : 'is-stale'}`} />
            <span className="ops-freshness-text">{timeAgo(metrics?.sampled_at, now)}</span>
          </div>
          <div className="ops-toolbar-sep" />
          <div className="ops-host-badge">
            <Server size={14} className="ops-host-icon" />
            <span className="ops-host-name">
              {metrics?.ec2?.enabled ? `EC2: ${metrics.ec2.host}` : (metrics?.host?.name || 'Local Host')}
            </span>
            <span className="ops-host-sep">·</span>
            <span className="ops-host-platform">{metrics?.host?.platform || 'Host Telemetry'}</span>
          </div>
        </div>

        <div className="ops-live-toolbar-right">
          <div className="ops-range-pill-group">
            <div className="ops-range-label">
              <Clock3 size={13} />
              <span>Time Window:</span>
            </div>
            <div className="ops-range-buttons">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.seconds}
                  type="button"
                  className={`ops-range-btn ${rangeSeconds === option.seconds ? 'is-active' : ''}`}
                  onClick={() => setRangeSeconds(option.seconds)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="ops-panel">
        <div className="ops-panel-header">
          <div><h2>Persisted resource history</h2><p>{historyInRange.length} samples in the selected window · collected at one-minute intervals · retained for up to 7 days</p></div>
          <StateBadge state={endpointStatus?.metricsHistory ? 'healthy' : 'unknown'}>
            {endpointStatus?.metricsHistory ? 'History available' : 'History unavailable'}
          </StateBadge>
        </div>
        {historyError && <div className="ops-data-notice"><AlertTriangle size={15} /><span>History request failed: {historyError}</span></div>}
        <div className="ops-history-grid">
          <ResourceHistoryChart title="CPU" field="cpu_percent" history={history} threshold={thresholds.cpu || { warning: 70, critical: 90 }} color="#347fbe" rangeSeconds={rangeSeconds} />
          <ResourceHistoryChart title="Memory" field="memory_percent" history={history} threshold={thresholds.memory || { warning: 80, critical: 90 }} color="#198c7b" rangeSeconds={rangeSeconds} />
          <ResourceHistoryChart title="Disk" field="disk_percent" history={history} threshold={thresholds.disk || { warning: 80, critical: 90 }} color="#8b6db0" rangeSeconds={rangeSeconds} />
          <NetworkHistoryChart history={history} rangeSeconds={rangeSeconds} />
        </div>
      </section>

      <div className="ops-live-columns">
        <section className="ops-panel">
          <div className="ops-panel-header"><div><h2>Traffic and application health</h2><p>Host data {timeAgo(metrics?.sampled_at, now)} · application data {timeAgo(service.sampled_at, now)} · health probe {timeAgo(systemStatus?.sampled_at, now)}</p></div></div>
          <div className="ops-service-metrics">
            <ServiceMetric label="Network received" value={formatBytesPerSecond(metrics?.network?.bytes_received_per_second)} detail="Host-wide receive rate" Icon={Network} />
            <ServiceMetric label="Network sent" value={formatBytesPerSecond(metrics?.network?.bytes_sent_per_second)} detail="Host-wide transmit rate" Icon={Network} />
            <ServiceMetric label="Request rate" value={`${formatNumber(service.requests_per_second)} req/s`} detail={`${service.requests_total ?? '—'} requests since process start`} Icon={Activity} state={service.status === 'UNAVAILABLE' ? 'unknown' : 'healthy'} />
            <ServiceMetric label="5xx error rate" value={service.status === 'UNAVAILABLE' ? '—' : `${formatNumber(service.error_rate_percent)}%`} detail={`${service.errors_total ?? '—'} server errors since process start`} Icon={AlertTriangle} state={service.error_rate_percent > 0 ? 'warning' : service.status === 'UNAVAILABLE' ? 'unknown' : 'healthy'} />
            <ServiceMetric label="p95 latency" value={service.status === 'UNAVAILABLE' ? '—' : `${formatNumber(service.latency_ms_p95)} ms`} detail={`Average ${service.latency_ms_avg ?? '—'} ms · ${service.window_seconds ?? '—'}s window`} Icon={Clock3} state={service.status === 'UNAVAILABLE' ? 'unknown' : 'healthy'} />
            <ServiceMetric label="Database probe" value={database.status || 'UNKNOWN'} detail={database.latency_ms != null ? `${database.latency_ms} ms · SELECT 1` : database.reason || database.error_type || 'Direct connectivity status'} Icon={Database} state={database.status || 'unknown'} />
          </div>
        </section>

        <section className="ops-panel">
          <div className="ops-panel-header"><div><h2>Monitored process</h2><p>Dashboard collector process on this host</p></div></div>
          <div className="ops-process-summary">
            <span>PID <strong>{metrics?.host?.process_id ?? '—'}</strong></span>
            <span>CPU <strong>{formatNumber(metrics?.process?.cpu_percent, '%')}</strong></span>
            <span>RSS <strong>{formatNumber(metrics?.process?.memory_mb, ' MB')}</strong></span>
            <span>Uptime <strong>{metrics?.uptime?.formatted || '—'}</strong></span>
          </div>
          <div className="ops-panel-subheading"><Server size={14} />Top host processes by memory</div>
          {processes.length ? (
            <div className="ops-table-wrap">
              <table className="ops-table">
                <thead><tr><th>Process</th><th>PID</th><th>Memory</th></tr></thead>
                <tbody>{processes.map((process) => (
                  <tr key={`${process.pid}-${process.name}`}><td>{process.name}</td><td className="ops-mono">{process.pid}</td><td>{formatNumber(process.memory_mb, ' MB')}</td></tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="ops-empty-state"><Server size={16} /><span>Process data is unavailable.</span></div>}
        </section>
      </div>
    </div>
  );
}
