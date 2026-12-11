import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Cpu,
  HardDrive,
  Database,
  Network,
  Sun,
  Moon,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  TrendingUp,
  Clock,
  Layers,
  Activity
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import { MetricSkeleton } from './common/Skeleton';
import EmptyState from './common/EmptyState';
import StatusBadge from './common/StatusBadge';

export default function OverviewPage({
  systemStatus,
  metrics,
  metricsHistory = [],
  incidents = [],
  backendConnected = true,
  isRefreshing = false,
  onRefresh,
  onSimulate,
  onNavigate,
  theme = 'light',
  onToggleTheme
}) {
  const cpuPercent = Number.isFinite(metrics?.cpu?.percent) ? metrics.cpu.percent : null;
  const memPercent = Number.isFinite(metrics?.memory?.percent) ? metrics.memory.percent : null;
  const diskPercent = Number.isFinite(metrics?.disk?.percent) ? metrics.disk.percent : null;
  const rxRate = metrics?.network?.bytes_received_per_second;
  const txRate = metrics?.network?.bytes_sent_per_second;
  const totalNetBps = Number.isFinite(rxRate) || Number.isFinite(txRate)
    ? (Number(rxRate) || 0) + (Number(txRate) || 0)
    : null;
  const netDisplay = totalNetBps !== null
    ? totalNetBps >= 1024 * 1024
      ? `${(totalNetBps / (1024 * 1024)).toFixed(2)} MB/s`
      : `${(totalNetBps / 1024).toFixed(1)} KB/s`
    : '—';

  const handleRefreshClick = () => {
    onRefresh?.();
    toast.success('Telemetry Refreshed', {
      description: 'Host and container metrics synchronized successfully.'
    });
  };

  const kpiItems = [
    {
      id: 'cpu',
      title: 'CPU Utilization',
      value: cpuPercent !== null ? `${cpuPercent.toFixed(1)}%` : '—',
      subtext: metrics?.cpu?.cores ? `${metrics.cpu.cores} vCPUs allocated` : 'Awaiting sample',
      detail: cpuPercent === null ? 'Collector unavailable' : cpuPercent > 80 ? 'Elevated load' : 'Nominal operating range',
      icon: Cpu,
      wrapClass: 'is-blue',
      level: cpuPercent !== null && cpuPercent > 80 ? 'warning' : 'healthy'
    },
    {
      id: 'mem',
      title: 'Memory Consumption',
      value: memPercent !== null ? `${memPercent.toFixed(1)}%` : '—',
      subtext: metrics?.memory?.used_gb != null ? `${metrics.memory.used_gb} GB of ${metrics.memory.total_gb} GB used` : 'Awaiting sample',
      detail: memPercent === null ? 'Collector unavailable' : memPercent > 85 ? 'Memory saturation' : 'Buffer headroom available',
      icon: HardDrive,
      wrapClass: 'is-green',
      level: memPercent !== null && memPercent > 85 ? 'warning' : 'healthy'
    },
    {
      id: 'disk',
      title: 'Disk Storage',
      value: diskPercent !== null ? `${diskPercent.toFixed(1)}%` : '—',
      subtext: metrics?.disk?.used_gb != null ? `${metrics.disk.used_gb} GB of ${metrics.disk.total_gb} GB` : 'Awaiting sample',
      detail: metrics?.ec2?.enabled ? `EC2 Root (${metrics.ec2.host})` : 'Local root filesystem',
      icon: Database,
      wrapClass: 'is-amber',
      level: diskPercent !== null && diskPercent > 90 ? 'critical' : 'healthy'
    },
    {
      id: 'net',
      title: 'Network Throughput',
      value: netDisplay,
      subtext: metrics?.ec2?.enabled ? `EC2 ${metrics.ec2.host} Rx+Tx` : 'Host Rx+Tx throughput',
      detail: totalNetBps !== null ? 'Live interface rate' : 'Collecting baseline sample',
      icon: Network,
      wrapClass: 'is-purple',
      level: 'healthy'
    }
  ];

  // Real telemetry data points from metricsHistory
  const performanceData = useMemo(() => {
    if (Array.isArray(metricsHistory) && metricsHistory.length >= 2) {
      const step = Math.max(1, Math.floor(metricsHistory.length / 8));
      const points = [];
      for (let i = 0; i < metricsHistory.length; i += step) {
        const item = metricsHistory[i];
        if (item) {
          const timeStr = item.sampled_at
            ? new Date(item.sampled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : `${i}m`;
          points.push({
            time: timeStr,
            cpu: Math.round(item.cpu_percent || 0),
            memory: Math.round(item.memory_percent || 0)
          });
        }
      }
      if (points.length >= 2) return points;
    }
    const safeCpu = cpuPercent ?? 0;
    const safeMem = memPercent ?? 0;
    return [
      { time: 'Now', cpu: Math.round(safeCpu), memory: Math.round(safeMem) }
    ];
  }, [metricsHistory, cpuPercent, memPercent]);

  // Real disk data points from metricsHistory
  const diskData = useMemo(() => {
    if (Array.isArray(metricsHistory) && metricsHistory.length >= 2) {
      const step = Math.max(1, Math.floor(metricsHistory.length / 8));
      const points = [];
      for (let i = 0; i < metricsHistory.length; i += step) {
        const item = metricsHistory[i];
        if (item) {
          const timeStr = item.sampled_at
            ? new Date(item.sampled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : `${i}m`;
          points.push({
            time: timeStr,
            disk: Math.round(item.disk_percent || diskPercent || 0)
          });
        }
      }
      if (points.length >= 2) return points;
    }
    return [
      { time: 'Now', disk: Math.round(diskPercent ?? 0) }
    ];
  }, [metricsHistory, diskPercent]);

  // Real live incidents only
  const displayAlerts = useMemo(() => {
    if (Array.isArray(incidents) && incidents.length > 0) {
      return incidents.slice(0, 4).map((inc) => {
        const isCrit = (inc.level || '').toUpperCase() === 'CRITICAL';
        return {
          id: inc.id,
          text: inc.error_message ? inc.error_message.slice(0, 60) : 'Service incident recorded',
          time: inc.timestamp ? inc.timestamp.replace('T', ' ').slice(11, 16) : 'Recent',
          level: isCrit ? 'critical' : 'warning',
          container: inc.container || 'user-service'
        };
      });
    }
    return [];
  }, [incidents]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
      {/* Page Header / Welcome Banner */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
              System Overview
            </h1>
            <StatusBadge
              status={backendConnected ? 'healthy' : 'critical'}
              label={backendConnected ? 'Cluster Active' : 'Connecting'}
              pulse={backendConnected}
            />
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: 'var(--text-muted)' }}>
            Real-time infrastructure health, compute utilization, and automated incident triage.
          </p>
        </div>

        {/* Quick Action Button Group */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <motion.button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => onNavigate?.('monitoring')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <span>Live Telemetry</span>
            <ArrowRight size={13} />
          </motion.button>
          
          <motion.button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => onNavigate?.('ai')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            style={{ display: 'flex', alignItems: 'center', gap: '5px' }}
          >
            <Sparkles size={13} />
            <span>AI Copilot</span>
          </motion.button>
        </div>
      </div>

      {/* Row 1: KPI Cards Grid */}
      <div className="ds-kpi-grid">
        {isRefreshing && !metrics ? (
          <>
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
            <MetricSkeleton />
          </>
        ) : (
          kpiItems.map((kpi, idx) => {
            const Icon = kpi.icon;
            return (
              <motion.div
                key={kpi.id}
                className="ds-kpi-card"
                onClick={() => onNavigate?.('monitoring')}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.99 }}
              >
                <div className="ds-kpi-header">
                  <span className="ds-kpi-title">{kpi.title}</span>
                  <div className={`ds-kpi-icon-wrap ${kpi.wrapClass}`}>
                    <Icon size={16} strokeWidth={2} />
                  </div>
                </div>

                <div className="ds-kpi-value">{kpi.value}</div>

                <div className="ds-kpi-footer">
                  <span>{kpi.subtext}</span>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Row 3: Recent Alerts, Quick Operations, Core Services */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
        {/* Recent Incident Alerts */}
        <div className="ds-card">
          <div className="ds-card-header">
            <div>
              <h3 className="ds-card-title">
                <AlertTriangle size={15} color="var(--color-danger)" />
                <span>Recent Alerts</span>
              </h3>
            </div>
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-sm"
              onClick={() => onNavigate?.('incidents')}
            >
              <span>View All</span>
              <ArrowRight size={12} />
            </button>
          </div>

          <div className="ds-card-body" style={{ padding: '0.5rem' }}>
            {displayAlerts.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {displayAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    onClick={() => onNavigate?.('incidents')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      transition: 'background-color 0.12s ease'
                    }}
                    className="modern-nav-btn"
                  >
                    <StatusBadge status={alert.level} size="sm" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {alert.text}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-faint)' }}>
                        {alert.container} · {alert.time}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CheckCircle2}
                title="All systems operational"
                description="Zero active service degradation incidents detected."
                style={{ padding: '2rem 1rem' }}
              />
            )}
          </div>
        </div>

        {/* Quick Operational Actions */}
        <div className="ds-card">
          <div className="ds-card-header">
            <h3 className="ds-card-title">
              <Layers size={15} color="var(--accent-primary)" />
              <span>Operations Runbooks</span>
            </h3>
          </div>

          <div className="ds-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <motion.button
              type="button"
              className="ds-btn ds-btn-secondary"
              onClick={() => onNavigate?.('monitoring')}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              style={{ justifyContent: 'space-between', padding: '0.65rem 0.85rem' }}
            >
              <span>Inspect Telemetry Charts</span>
              <ArrowRight size={14} />
            </motion.button>

            <motion.button
              type="button"
              className="ds-btn ds-btn-secondary"
              onClick={() => onNavigate?.('ai')}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              style={{ justifyContent: 'space-between', padding: '0.65rem 0.85rem' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={14} color="var(--color-purple)" />
                <span>AI Root Cause Assistant</span>
              </span>
              <ArrowRight size={14} />
            </motion.button>

            <motion.button
              type="button"
              className="ds-btn ds-btn-secondary"
              onClick={() => onNavigate?.('logs')}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              style={{ justifyContent: 'space-between', padding: '0.65rem 0.85rem' }}
            >
              <span>Query Application Logs</span>
              <ArrowRight size={14} />
            </motion.button>

            <motion.button
              type="button"
              className="ds-btn ds-btn-secondary"
              onClick={() => onNavigate?.('settings')}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.98 }}
              style={{ justifyContent: 'space-between', padding: '0.65rem 0.85rem' }}
            >
              <span>Configure Polling & Alerts</span>
              <ArrowRight size={14} />
            </motion.button>
          </div>
        </div>

        {/* Core Infrastructure Status */}
        <div className="ds-card">
          <div className="ds-card-header">
            <h3 className="ds-card-title">
              <ShieldCheck size={15} color="var(--color-success)" />
              <span>Active Cluster Services</span>
            </h3>
            <span className="ds-live-pulse" />
          </div>

          <div className="ds-card-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {[
              {
                name: 'Web Application (user-service)',
                port: '5000',
                desc: 'FastAPI microservice endpoints',
                status: systemStatus?.status === 'UP' ? 'healthy' : 'critical',
                label: systemStatus?.status === 'UP' ? 'Healthy' : 'Degraded'
              },
              {
                name: 'PostgreSQL Database',
                port: '5432',
                desc: 'Self-hosted devops-postgres',
                status: systemStatus?.dependencies?.postgresql?.status === 'UP' ? 'healthy' : 'warning',
                label: systemStatus?.dependencies?.postgresql?.status === 'UP' ? 'Connected' : 'Standby'
              },
              {
                name: 'DevOps Ops Hub',
                port: '5050',
                desc: 'devops-dashboard & Telemetry API',
                status: backendConnected ? 'healthy' : 'critical',
                label: backendConnected ? 'Online' : 'Offline'
              }
            ].map((srv) => (
              <div
                key={srv.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.45rem 0.5rem',
                  borderBottom: '1px solid var(--border-subtle)'
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)' }}>
                    {srv.name} <code className="ds-code">:{srv.port}</code>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-faint)' }}>
                    {srv.desc}
                  </div>
                </div>
                <StatusBadge status={srv.status} label={srv.label} size="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
