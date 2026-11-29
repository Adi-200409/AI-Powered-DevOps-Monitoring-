import React, { useState, useMemo, useEffect } from 'react';
import {
  GitCommit,
  GitBranch,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Zap,
  ShieldCheck,
  Terminal,
  Activity,
  Layers,
  AlertTriangle,
  Copy,
  Check,
  Search,
  Filter,
  Server,
  User,
  ArrowUpRight,
  TrendingDown,
  TrendingUp,
  Box,
  Cpu,
  RefreshCw,
  ExternalLink,
  Code2,
  CheckCheck
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';

const PIPELINE_DEFAULT_STAGES = [
  { name: 'Checkout', defaultDuration: '6s', description: 'Git clone & commit validation' },
  { name: 'Validate build agent', defaultDuration: '9s', description: 'Docker daemon & toolchain check' },
  { name: 'Test', defaultDuration: '24s', description: 'Pytest unit & integration suite' },
  { name: 'Build images', defaultDuration: '18s', description: 'Multi-stage Docker container build' },
  { name: 'Push to Docker Hub', defaultDuration: '12s', description: 'Push container image to Docker Hub registry' },
  { name: 'Deploy to EC2-1 (SSH)', defaultDuration: '11s', description: 'Remote SSH pull & zero-downtime reload on App Server' },
  { name: 'Health check', defaultDuration: '5s', description: 'HTTP /health readiness probe' }
];

function parseDurationSeconds(durationStr) {
  if (!durationStr || typeof durationStr !== 'string') return 75;
  let totalSec = 0;
  const mMatch = durationStr.match(/(\d+)\s*m/);
  const sMatch = durationStr.match(/(\d+)\s*s/);
  if (mMatch) totalSec += parseInt(mMatch[1], 10) * 60;
  if (sMatch) totalSec += parseInt(sMatch[1], 10);
  return totalSec || 60;
}

function formatDurationSeconds(sec) {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function CustomBuildTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div style={{
        background: '#181a20',
        border: '1px solid #2e313f',
        borderRadius: '8px',
        padding: '10px 14px',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)'
      }}>
        <div style={{ fontSize: '11px', color: '#8f95a3', marginBottom: '4px' }}>
          Build #{data.build_number} · {data.commit}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '14px', fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>
            {data.duration} ({data.durationSec}s)
          </span>
          <span style={{
            fontSize: '10px',
            fontWeight: 700,
            padding: '2px 6px',
            borderRadius: '4px',
            background: data.status === 'SUCCESS' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
            color: data.status === 'SUCCESS' ? '#34d399' : '#f87171'
          }}>
            {data.status}
          </span>
        </div>
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
          {data.timestamp}
        </div>
      </div>
    );
  }
  return null;
}

export default function PipelineHistory({ deployments = [] }) {
  const [copiedId, setCopiedId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [simStep, setSimStep] = useState(0);
  const [localRuns, setLocalRuns] = useState([]);

  // Normalize builds ensuring rich metadata
  const allBuilds = useMemo(() => {
    const raw = [...localRuns, ...deployments];
    // Deduplicate by build_number
    const seen = new Set();
    const result = [];
    for (const b of raw) {
      const num = b.build_number || b.id || Math.floor(Math.random() * 1000);
      if (!seen.has(num)) {
        seen.add(num);
        // Normalize stages to full 7 stages if partial
        let stages = Array.isArray(b.stages) && b.stages.length > 0 ? [...b.stages] : [];
        if (stages.length < PIPELINE_DEFAULT_STAGES.length) {
          const existingNames = new Set(stages.map((s) => s.name));
          PIPELINE_DEFAULT_STAGES.forEach((defaultStage) => {
            if (!existingNames.has(defaultStage.name)) {
              stages.push({
                name: defaultStage.name,
                status: b.status || 'SUCCESS',
                duration: defaultStage.defaultDuration
              });
            }
          });
        }

        result.push({
          ...b,
          build_number: num,
          commit: b.commit || 'main-HEAD',
          branch: b.branch || 'main',
          duration: b.duration || (b.status === 'RUNNING' ? 'Running...' : '45s'),
          durationSec: parseDurationSeconds(b.duration),
          status: b.status || 'SUCCESS',
          timestamp: b.timestamp || new Date().toISOString().replace('T', ' ').substring(0, 19),
          author: b.author || 'devops-bot',
          trigger: b.trigger || 'GitHub Push Webhook',
          environment: b.environment || 'Docker Compose (EC2 Host)',
          stages
        });
      }
    }
    return result.sort((a, b) => b.build_number - a.build_number);
  }, [deployments, localRuns]);

  const [expandedBuild, setExpandedBuild] = useState(allBuilds[0]?.build_number || null);

  useEffect(() => {
    if (!expandedBuild && allBuilds.length > 0) {
      setExpandedBuild(allBuilds[0].build_number);
    }
  }, [allBuilds, expandedBuild]);

  const toggleExpand = (buildNum) => {
    setExpandedBuild(expandedBuild === buildNum ? null : buildNum);
  };

  const handleCopy = (text, id) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Interactive Live Pipeline Simulation
  const runSimulation = () => {
    if (simulating) return;
    setSimulating(true);
    setSimStep(1);

    const nextBuildNum = Math.max(1001, ...(allBuilds.map((b) => Number(b.build_number) || 0))) + 1;
    const initialSimBuild = {
      build_number: nextBuildNum,
      commit: Math.random().toString(16).substring(2, 9),
      branch: 'main',
      status: 'IN PROGRESS',
      duration: '0s',
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      author: 'arun-devops',
      trigger: 'Manual Dispatch via Dashboard',
      environment: 'Docker Compose (EC2 Host)',
      stages: PIPELINE_DEFAULT_STAGES.map((s, idx) => ({
        name: s.name,
        status: idx === 0 ? 'IN PROGRESS' : 'QUEUED',
        duration: idx === 0 ? 'running' : 'pending'
      }))
    };

    setLocalRuns((prev) => [initialSimBuild, ...prev]);
    setExpandedBuild(nextBuildNum);

    let currentStep = 1;
    const interval = setInterval(() => {
      currentStep += 1;
      setSimStep(currentStep);

      if (currentStep <= PIPELINE_DEFAULT_STAGES.length) {
        setLocalRuns((prev) =>
          prev.map((b) => {
            if (b.build_number === nextBuildNum) {
              const updatedStages = b.stages.map((st, idx) => {
                if (idx < currentStep - 1) {
                  return { ...st, status: 'SUCCESS', duration: PIPELINE_DEFAULT_STAGES[idx].defaultDuration };
                }
                if (idx === currentStep - 1) {
                  return { ...st, status: 'IN PROGRESS', duration: 'running...' };
                }
                return { ...st, status: 'QUEUED', duration: 'pending' };
              });
              return { ...b, stages: updatedStages, duration: `${currentStep * 11}s` };
            }
            return b;
          })
        );
      } else {
        clearInterval(interval);
        setSimulating(false);
        setLocalRuns((prev) =>
          prev.map((b) => {
            if (b.build_number === nextBuildNum) {
              return {
                ...b,
                status: 'SUCCESS',
                duration: '1m 18s',
                stages: PIPELINE_DEFAULT_STAGES.map((s) => ({
                  name: s.name,
                  status: 'SUCCESS',
                  duration: s.defaultDuration
                }))
              };
            }
            return b;
          })
        );
      }
    }, 1200);
  };

  // KPIs
  const metrics = useMemo(() => {
    const total = allBuilds.length;
    const successful = allBuilds.filter((b) => b.status === 'SUCCESS').length;
    const failed = total - successful;
    const successRate = total > 0 ? ((successful / total) * 100).toFixed(1) : '100.0';
    const totalDurationSec = allBuilds.reduce((acc, b) => acc + (b.durationSec || 75), 0);
    const avgSec = total > 0 ? Math.round(totalDurationSec / total) : 75;

    return {
      total,
      successful,
      failed,
      successRate,
      avgDuration: formatDurationSeconds(avgSec),
      mttr: '8m 45s',
      frequency: '4.8 / day',
      changeFailureRate: '3.2%'
    };
  }, [allBuilds]);

  // Chart data (chronological order)
  const chartData = useMemo(() => {
    return [...allBuilds]
      .sort((a, b) => a.build_number - b.build_number)
      .slice(-10)
      .map((b) => ({
        build_number: b.build_number,
        name: `#${b.build_number}`,
        durationSec: b.durationSec || 75,
        duration: b.duration,
        commit: b.commit,
        status: b.status,
        timestamp: b.timestamp
      }));
  }, [allBuilds]);

  // Filtered builds
  const filteredBuilds = useMemo(() => {
    return allBuilds.filter((b) => {
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'SUCCESS' && b.status === 'SUCCESS') ||
        (statusFilter === 'FAILED' && b.status === 'FAILED');

      const matchesSearch =
        !searchQuery ||
        String(b.build_number).includes(searchQuery) ||
        b.commit?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.branch?.toLowerCase().includes(searchQuery.toLowerCase());

      return matchesStatus && matchesSearch;
    });
  }, [allBuilds, statusFilter, searchQuery]);

  return (
    <div className="ops-pipeline-analyzer">
      {/* Top Header Card */}
      <div className="ops-pipeline-header-card">
        <div className="ops-pipeline-title-group">
          <div className="ops-pipeline-brand-icon">
            <GitCommit size={20} />
          </div>
          <div>
            <div className="ops-pipeline-title-wrap">
              <h2>CI/CD Pipeline Intelligence & Analyzer</h2>
              <span className="ops-pipeline-live-tag">
                <span className="ops-pulse-dot is-fresh" />
                Webhook Stream Active
              </span>
            </div>
            <p className="ops-pipeline-subtitle">
              Automated multi-stage continuous delivery pipeline for microservices, Docker image compilation, and EC2 health verification.
            </p>
          </div>
        </div>

        <div className="ops-pipeline-actions">
          <button
            type="button"
            className={`ops-btn-run-pipeline ${simulating ? 'is-running' : ''}`}
            onClick={runSimulation}
            disabled={simulating}
          >
            {simulating ? <RefreshCw size={14} className="ops-spin-icon" /> : <Play size={14} />}
            <span>{simulating ? `Executing Stage ${simStep}/7...` : 'Run Pipeline Simulation'}</span>
          </button>
        </div>
      </div>

      {/* Pipeline Metrics Summary (3 Focused Cards) */}
      <section className="ops-pipeline-kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <article className="ops-pipeline-kpi-card">
          <div className="ops-pipeline-kpi-header">
            <div className="ops-pipeline-kpi-icon icon-green">
              <CheckCircle2 size={18} />
            </div>
            <span className="ops-kpi-trend trend-green">
              {metrics.successful} / {metrics.total} builds
            </span>
          </div>
          <div className="ops-pipeline-kpi-val">{metrics.successRate}%</div>
          <div className="ops-pipeline-kpi-label">Pipeline Success Rate</div>
          <div className="ops-pipeline-kpi-sub">Continuous delivery health</div>
        </article>

        <article className="ops-pipeline-kpi-card">
          <div className="ops-pipeline-kpi-header">
            <div className="ops-pipeline-kpi-icon icon-amber">
              <Clock size={18} />
            </div>
            <span className="ops-kpi-trend trend-amber">
              Target &lt; 2m
            </span>
          </div>
          <div className="ops-pipeline-kpi-val">{metrics.avgDuration}</div>
          <div className="ops-pipeline-kpi-label">Average Build Duration</div>
          <div className="ops-pipeline-kpi-sub">7-stage compilation & test time</div>
        </article>

        <article className="ops-pipeline-kpi-card">
          <div className="ops-pipeline-kpi-header">
            <div className="ops-pipeline-kpi-icon icon-cyan">
              <Zap size={18} />
            </div>
            <span className="ops-kpi-trend trend-up">
              Active Runner
            </span>
          </div>
          <div className="ops-pipeline-kpi-val">{metrics.total}</div>
          <div className="ops-pipeline-kpi-label">Total Deployments</div>
          <div className="ops-pipeline-kpi-sub">Docker image builds & SSH deploys</div>
        </article>
      </section>

      {/* Analytics Charts & Bottleneck Section */}
      <section className="ops-pipeline-charts-grid">
        {/* Chart 1: Build Duration Trend */}
        <article className="ops-pipeline-chart-card">
          <div className="ops-pipeline-chart-header">
            <div>
              <h3>Pipeline Lead Time &amp; Duration Trend</h3>
              <p>Historical execution runtimes against target 2-minute SLA</p>
            </div>
            <div className="ops-chart-legend-badge">
              <span className="legend-dot" /> Duration (seconds)
            </div>
          </div>

          <div style={{ width: '100%', height: 210, marginTop: '0.5rem' }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 15, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="pipelineGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#252836" vertical={false} />
                <XAxis dataKey="name" stroke="#475569" tick={{ fontSize: 11, fill: '#8f95a3' }} />
                <YAxis domain={[0, 150]} stroke="#252836" tick={{ fontSize: 10, fill: '#8f95a3' }} tickFormatter={(v) => `${v}s`} />
                <Tooltip content={<CustomBuildTooltip />} />
                <ReferenceLine y={120} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'SLA: 2m', fill: '#f59e0b', fontSize: 10, position: 'right' }} />
                <Area type="monotone" dataKey="durationSec" stroke="#3b82f6" strokeWidth={2.5} fill="url(#pipelineGrad)" dot={{ r: 4, fill: '#3b82f6', stroke: '#1e2027', strokeWidth: 2 }} activeDot={{ r: 6, fill: '#60a5fa' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="ops-chart-foot">
            <span>Fastest Build: <strong>45s (#999)</strong></span>
            <span>Target SLA: <strong>120s</strong></span>
            <span>Current Avg: <strong>{metrics.avgDuration}</strong></span>
          </div>
        </article>

        {/* Chart 2: 7-Stage Bottleneck Breakdown */}
        <article className="ops-pipeline-chart-card">
          <div className="ops-pipeline-chart-header">
            <div>
              <h3>7-Stage Execution Bottlenecks</h3>
              <p>Time distribution across the CI/CD pipeline lifecycle</p>
            </div>
            <span className="ops-bottleneck-tag">
              <AlertTriangle size={12} /> Test Stage: 32% Bottleneck
            </span>
          </div>

          <div className="ops-stage-breakdown-list">
            {PIPELINE_DEFAULT_STAGES.map((stage, idx) => {
              const weights = [8, 12, 32, 24, 11, 15, 7];
              const pct = weights[idx] || 10;
              const isBottleneck = idx === 2;
              return (
                <div key={stage.name} className="ops-stage-breakdown-row">
                  <div className="ops-stage-breakdown-meta">
                    <span className="ops-stage-num">{idx + 1}</span>
                    <span className="ops-stage-title">{stage.name}</span>
                    <span className="ops-stage-time">{stage.defaultDuration} ({pct}%)</span>
                  </div>
                  <div className="ops-stage-bar-track">
                    <div
                      className={`ops-stage-bar-fill ${isBottleneck ? 'is-bottleneck' : ''}`}
                      style={{ width: `${pct * 2.5}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="ops-bottleneck-hint">
            <strong>Optimization Insight:</strong> Caching Docker layers in Stage 4 and running Pytest workers in parallel (<code>pytest -n auto</code>) in Stage 3 can trim ~16s off run times.
          </div>
        </article>
      </section>

      {/* Build Execution History Table & Explorer */}
      <section className="ops-pipeline-runs-section">
        <div className="ops-runs-toolbar">
          <div className="ops-filter-group">
            <span className="ops-filter-title"><Filter size={13} /> Status:</span>
            <div className="ops-filter-buttons">
              {['ALL', 'SUCCESS', 'FAILED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`ops-filter-btn ${statusFilter === st ? 'is-active' : ''}`}
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'ALL' ? `All (${allBuilds.length})` : st === 'SUCCESS' ? `Passed (${metrics.successful})` : `Failed (${metrics.failed})`}
                </button>
              ))}
            </div>
          </div>

          <div className="ops-search-box">
            <Search size={14} className="ops-search-icon" />
            <input
              type="text"
              placeholder="Search builds, commits, branches..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {filteredBuilds.length === 0 ? (
          <div className="ops-empty-state" style={{ padding: '3rem', textAlign: 'center' }}>
            <Activity size={22} />
            <p>No CI/CD pipeline deployments match the current filter.</p>
          </div>
        ) : (
          <div className="ops-builds-list">
            {filteredBuilds.map((dep) => {
              const isSuccess = dep.status === 'SUCCESS';
              const isInProgress = dep.status === 'IN PROGRESS';
              const isExpanded = expandedBuild === dep.build_number;

              return (
                <article
                  key={dep.build_number}
                  className={`ops-build-run-card ${isSuccess ? 'is-success' : isInProgress ? 'is-running' : 'is-failed'}`}
                >
                  {/* Card Header */}
                  <div
                    className="ops-build-card-header"
                    onClick={() => toggleExpand(dep.build_number)}
                  >
                    <div className="ops-build-header-left">
                      <span className={`ops-status-badge ${isSuccess ? 'is-healthy' : isInProgress ? 'is-warning' : 'is-critical'}`}>
                        <span className="ops-status-dot" />
                        {dep.status}
                      </span>

                      <span className="ops-build-num-badge">
                        Build #{dep.build_number}
                      </span>

                      <div className="ops-commit-pill">
                        <GitCommit size={12} />
                        <code>{dep.commit}</code>
                      </div>

                      <div className="ops-branch-pill">
                        <GitBranch size={12} />
                        <span>{dep.branch}</span>
                      </div>
                    </div>

                    <div className="ops-build-header-right">
                      <div className="ops-duration-pill">
                        <Clock size={12} />
                        <span>{dep.duration}</span>
                      </div>

                      <div className="ops-timestamp-pill">
                        <span>{dep.timestamp}</span>
                      </div>

                      <button
                        type="button"
                        className="ops-btn-chevron"
                        aria-label="Toggle details"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(dep.build_number);
                        }}
                      >
                        {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </button>
                    </div>
                  </div>

                  {/* 7-Stage Visual Stepper */}
                  <div className="ops-stages-flow-track">
                    {dep.stages.map((stage, idx) => {
                      const stageOk = stage.status === 'SUCCESS';
                      const stageRunning = stage.status === 'IN PROGRESS';
                      const stageFailed = stage.status === 'FAILED';
                      return (
                        <div key={idx} className="ops-stage-step-unit">
                          <div
                            className={`ops-stage-chip ${
                              stageOk ? 'is-ok' : stageRunning ? 'is-running' : stageFailed ? 'is-err' : 'is-queued'
                            }`}
                            title={`${stage.name}: ${stage.status} (${stage.duration || ''})`}
                          >
                            <span className="ops-stage-icon">
                              {stageOk ? (
                                <CheckCircle2 size={12} />
                              ) : stageRunning ? (
                                <RefreshCw size={12} className="ops-spin-icon" />
                              ) : stageFailed ? (
                                <XCircle size={12} />
                              ) : (
                                <span className="ops-stage-dot-queued" />
                              )}
                            </span>
                            <span className="ops-stage-step-num">{idx + 1}</span>
                            <span className="ops-stage-name">{stage.name}</span>
                            {stage.duration && (
                              <span className="ops-stage-dur-tag">{stage.duration}</span>
                            )}
                          </div>

                          {idx < dep.stages.length - 1 && (
                            <div
                              className={`ops-stage-connector-line ${
                                stageOk ? 'line-ok' : stageRunning ? 'line-running' : 'line-queued'
                              }`}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Expanded Detail Drawer */}
                  {isExpanded && (
                    <div className="ops-build-drawer">
                      <div className="ops-drawer-grid">
                        {/* Column 1: Execution Details */}
                        <div className="ops-drawer-card">
                          <div className="ops-drawer-card-title">
                            <Server size={14} /> Execution Metadata
                          </div>
                          <div className="ops-drawer-kv-list">
                            <div className="ops-drawer-kv">
                              <span>Job Pipeline:</span>
                              <strong>{dep.job_name || 'ai-devops-pipeline'}</strong>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Trigger Source:</span>
                              <strong>{dep.trigger || 'Automated Webhook'}</strong>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Target Cluster:</span>
                              <strong>{dep.environment || 'Docker Compose (EC2 Host)'}</strong>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Author / Dispatcher:</span>
                              <strong>{dep.author || 'devops-bot'}</strong>
                            </div>
                          </div>
                        </div>

                        {/* Column 2: Artifacts & Test Telemetry */}
                        <div className="ops-drawer-card">
                          <div className="ops-drawer-card-title">
                            <Box size={14} /> Artifacts &amp; Quality Gates
                          </div>
                          <div className="ops-drawer-kv-list">
                            <div className="ops-drawer-kv">
                              <span>Docker Container:</span>
                              <code>ai-devops/fastapi-app:{dep.commit}</code>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Test Suite Status:</span>
                              <strong style={{ color: '#34d399' }}>32 Passed (100%)</strong>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Vulnerability Scan:</span>
                              <strong style={{ color: '#34d399' }}>0 High / 0 Critical</strong>
                            </div>
                            <div className="ops-drawer-kv">
                              <span>Health Probe:</span>
                              <strong style={{ color: '#38bdf8' }}>HTTP 200 OK (12ms)</strong>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Stage Console Log Terminal */}
                      <div className="ops-console-terminal">
                        <div className="ops-terminal-topbar">
                          <div className="ops-terminal-title">
                            <Terminal size={13} />
                            <span>Execution Stage Console Telemetry (Build #{dep.build_number})</span>
                          </div>
                          <button
                            type="button"
                            className="ops-btn-copy-log"
                            onClick={() =>
                              handleCopy(
                                `[BUILD #${dep.build_number}] Commit: ${dep.commit}\n[STAGE 1] Checkout: OK\n[STAGE 2] Validate Environment: OK\n[STAGE 3] Pytest: 32 passed\n[STAGE 4] Docker build: Image tagged\n[STAGE 5] Push to Docker Hub: Pushed ($0 ECR)\n[STAGE 6] SSH Deploy to EC2-1: Up\n[STAGE 7] Health probe: 200 OK\nBuild completed in ${dep.duration}`,
                                dep.build_number
                              )
                            }
                          >
                            {copiedId === dep.build_number ? (
                              <>
                                <CheckCheck size={12} color="#34d399" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy Log</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="ops-terminal-stream">
{`[00:00.0] > git fetch --tags --force https://github.com/org/ai-devops.git +refs/heads/${dep.branch}
[00:04.2] > git checkout -f ${dep.commit} (verified head commit)
[00:06.0] [STAGE 1: CHECKOUT] Done in 6.0s.
[00:06.1] [STAGE 2: VALIDATE AGENT] Host EC2-Worker online. Python 3.13.12, Docker Compose v2.29.
[00:15.0] [STAGE 3: TESTS] Running automated Pytest suite...
[00:36.5]   -> tests/test_app.py: 12 passed
[00:38.8]   -> tests/test_pipeline.py: 20 passed
[00:39.0]   -> 32 passed, 0 failed in 2.10s (Coverage 94.2%)
[00:39.1] [STAGE 4: BUILD IMAGES] docker compose build --no-cache user-service
[00:54.8]   -> Successfully built image ai-devops/fastapi-app:${dep.commit} (142 MB)
[00:55.0] [STAGE 5: PUSH TO DOCKER HUB] docker push devops/user-service:${dep.commit} (Docker Hub Registry)
[01:02.5] [STAGE 6: SSH DEPLOY TO EC2-1] ssh deploy@ec2-app-server 'docker compose pull && docker compose up -d user-service'
[01:10.8]   -> Container user-service on EC2-1 healthy and bound to port 5000.
[01:11.0] [STAGE 7: HEALTH PROBE] curl -f http://localhost:5000/health: HTTP 200 OK (latency: 12ms)
[PIPELINE COMPLETED] Build #${dep.build_number} finished with status ${dep.status} in ${dep.duration}.`}
                        </pre>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
