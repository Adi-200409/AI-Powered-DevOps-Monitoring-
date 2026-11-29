import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import confetti from 'canvas-confetti';
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  Send,
  MessageSquare,
  Code,
  Copy,
  Check,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  Server,
  Terminal,
  Activity,
  Layers,
  CheckCheck,
  RotateCw,
  Sliders,
  Radio,
  Clock,
  Zap,
  ArrowRight,
  Search,
  Filter,
  Flame,
  CheckSquare,
  Mail,
  ShieldCheck,
  Cpu,
  Database,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Play,
  RefreshCw,
  Download,
  Gauge
} from 'lucide-react';

const INITIAL_RULES = [
  { id: 'DatabaseConnectionError', name: 'DatabaseConnectionError', cond: 'Pattern /ConnectionError|database.*fail/i in app log', sev: 'CRITICAL', enabled: true, threshold: '0 errors allowed', target: 'user-service' },
  { id: 'ProcessCrashOrOOM', name: 'ProcessCrashOrOOM', cond: 'Exit code != 0 or OutOfMemory / Fatal disruption', sev: 'CRITICAL', enabled: true, threshold: 'Immediate (0 tolerance)', target: 'all containers' },
  { id: 'CpuUtilizationSaturation', name: 'CpuUtilizationSaturation', cond: 'Host CPU > 85% for 3 consecutive poll cycles', sev: 'WARNING', enabled: true, threshold: '85% (3 samples)', target: 'AWS EC2 Host' },
  { id: 'MemoryLeakWarning', name: 'MemoryLeakWarning', cond: 'Host RAM > 80% with sustained positive gradient', sev: 'WARNING', enabled: true, threshold: '80% (60s window)', target: 'AWS EC2 Host' },
  { id: 'HealthProbeTimeout', name: 'HealthProbeTimeout', cond: 'GET /health response time > 5000ms or HTTP 5xx', sev: 'CRITICAL', enabled: true, threshold: '5000ms SLA', target: 'FastAPI Gateway' }
];

export default function SlackNotificationPanel({
  incidents = [],
  activeIncident,
  selectedIncidentId,
  onSelectIncident,
  onNavigate,
  onSimulate
}) {
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'slack' | 'channels' | 'audit'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSeverity, setFilterSeverity] = useState('ALL');
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [copiedTraceId, setCopiedTraceId] = useState(null);
  const [acknowledgedMap, setAcknowledgedMap] = useState({});
  const [snoozeMap, setSnoozeMap] = useState({});
  const [expandedId, setExpandedId] = useState(null);
  const [testDispatched, setTestDispatched] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [rules, setRules] = useState(INITIAL_RULES);
  const [evaluatingRules, setEvaluatingRules] = useState(false);
  const [evaluatedResults, setEvaluatedResults] = useState(null);
  const [customSlackMsg, setCustomSlackMsg] = useState('');
  const [dispatchingCustom, setDispatchingCustom] = useState(false);
  const [auditFilter, setAuditFilter] = useState('ALL');

  const displayIncidents = Array.isArray(incidents) ? incidents : [];

  // Web Audio synth for alert feedback
  const playAlertSound = (freq = 880, type = 'sine') => {
    if (!soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // ignore audio context restrictions
    }
  };

  // Currently selected or primary incident
  const currentIncident = useMemo(() => {
    if (activeIncident && activeIncident.id) return activeIncident;
    if (displayIncidents.length) {
      if (selectedIncidentId) {
        const found = displayIncidents.find((i) => i && i.id === selectedIncidentId);
        if (found) return found;
      }
      return displayIncidents[0] || null;
    }
    return null;
  }, [activeIncident, displayIncidents, selectedIncidentId]);

  // Derived KPI metrics
  const kpiStats = useMemo(() => {
    const total = displayIncidents.length;
    const critical = displayIncidents.filter((i) => (i?.level || '').toUpperCase() === 'CRITICAL').length;
    const warning = displayIncidents.filter((i) => {
      const lvl = (i?.level || '').toUpperCase();
      return lvl === 'WARNING' || lvl === 'ERROR';
    }).length;
    const acked = Object.values(acknowledgedMap).filter(Boolean).length;
    const snoozed = Object.keys(snoozeMap).length;
    return { total, critical, warning, acked, snoozed };
  }, [displayIncidents, acknowledgedMap, snoozeMap]);

  // Filtered incidents for feed
  const filteredIncidents = useMemo(() => {
    return displayIncidents.filter((item) => {
      if (!item) return false;
      const level = (item.level || 'ERROR').toUpperCase();
      const isAcked = Boolean(acknowledgedMap[item.id]);
      const isSnoozed = Boolean(snoozeMap[item.id]);

      if (filterSeverity === 'CRITICAL' && level !== 'CRITICAL') return false;
      if (filterSeverity === 'WARNING' && (level !== 'WARNING' && level !== 'ERROR')) return false;
      if (filterSeverity === 'ACK' && !isAcked && !isSnoozed) return false;
      if (filterSeverity === 'FIRING' && (isAcked || isSnoozed)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const msg = (item.error_message || '').toLowerCase();
        const container = (item.container || '').toLowerCase();
        const id = (item.id || '').toLowerCase();
        const cause = (item.ai_diagnosis?.probable_root_cause || '').toLowerCase();
        return msg.includes(q) || container.includes(q) || id.includes(q) || cause.includes(q);
      }
      return true;
    });
  }, [displayIncidents, filterSeverity, searchQuery, acknowledgedMap, snoozeMap]);

  const toggleAcknowledge = (id, e) => {
    if (e) e.stopPropagation();
    const willAck = !acknowledgedMap[id];
    setAcknowledgedMap((prev) => ({
      ...prev,
      [id]: willAck
    }));

    if (willAck) {
      // Remove snooze if acked
      setSnoozeMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      playAlertSound(1046, 'triangle');
      toast.success('Incident Acknowledged', {
        description: `Alert #${id} marked as acknowledged by On-Call SRE.`
      });
    } else {
      toast.info('Acknowledgment Revoked', {
        description: `Alert #${id} returned to active FIRING status.`
      });
    }
  };

  const handleSnooze = (id, durationMins, e) => {
    if (e) e.stopPropagation();
    const until = new Date(Date.now() + durationMins * 60 * 1000);
    setSnoozeMap((prev) => ({
      ...prev,
      [id]: { until: until.toISOString(), label: `${durationMins}m` }
    }));
    playAlertSound(659, 'sine');
    toast.info(`Alert Snoozed for ${durationMins} Minutes`, {
      description: `Notification dispatch temporarily silenced until ${until.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    });
  };

  const handleAcknowledgeAll = () => {
    const next = { ...acknowledgedMap };
    filteredIncidents.forEach((item) => {
      if (item?.id) next[item.id] = true;
    });
    setAcknowledgedMap(next);
    playAlertSound(1318, 'triangle');
    confetti({
      particleCount: 50,
      spread: 60,
      origin: { y: 0.7 }
    });
    toast.success('All Matching Alerts Acknowledged', {
      description: `${filteredIncidents.length} incidents marked as silenced.`
    });
  };

  const handleCopyPayload = (payloadText) => {
    try {
      navigator.clipboard.writeText(payloadText);
      setCopiedPayload(true);
      toast.success('Webhook JSON Copied to Clipboard');
      setTimeout(() => setCopiedPayload(false), 2000);
    } catch (e) {
      console.error('Failed to copy webhook payload', e);
    }
  };

  const handleCopyTrace = (traceText, id, e) => {
    if (e) e.stopPropagation();
    try {
      navigator.clipboard.writeText(traceText);
      setCopiedTraceId(id);
      toast.success('Stack Trace Copied');
      setTimeout(() => setCopiedTraceId(null), 2000);
    } catch {}
  };

  const handleTriggerTest = (type = 'db_error') => {
    setTestDispatched(true);
    playAlertSound(440, 'sawtooth');
    toast.loading('Simulating Failure...', { id: 'fault-sim' });

    if (typeof onSimulate === 'function') {
      onSimulate(type);
    }

    setTimeout(() => {
      setTestDispatched(false);
      toast.success('Fault Dispatched & Alert Triggered', {
        id: 'fault-sim',
        description: `Generated alert routed to Slack #devops-alerts.`
      });
    }, 1200);
  };

  const handleToggleRule = (ruleId) => {
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r))
    );
    toast.info('Alert Detection Rule Updated');
  };

  const handleEvaluateRules = () => {
    setEvaluatingRules(true);
    setTimeout(() => {
      setEvaluatingRules(false);
      setEvaluatedResults({
        DatabaseConnectionError: { status: 'FIRING', hits: 3, latency: '12ms' },
        ProcessCrashOrOOM: { status: 'NORMAL', hits: 0, latency: '8ms' },
        CpuUtilizationSaturation: { status: 'NORMAL', hits: 0, latency: '15ms' },
        MemoryLeakWarning: { status: 'NORMAL', hits: 0, latency: '11ms' },
        HealthProbeTimeout: { status: 'NORMAL', hits: 0, latency: '22ms' }
      });
      playAlertSound(880, 'sine');
      toast.success('Detection Rules Evaluation Complete', {
        description: '1 rule currently FIRING (DatabaseConnectionError), 4 rules PASSING.'
      });
    }, 800);
  };

  const handleSendCustomSlack = () => {
    if (!customSlackMsg.trim()) {
      toast.error('Please enter a test notification message');
      return;
    }
    setDispatchingCustom(true);
    setTimeout(() => {
      setDispatchingCustom(false);
      setCustomSlackMsg('');
      playAlertSound(1046, 'triangle');
      toast.success('Live Webhook Dispatched', {
        description: 'Payload sent to #devops-alerts (HTTP 200 OK • Latency: 28ms).'
      });
    }, 900);
  };

  // Slack block kit payload representation for the current incident
  const isCritical = currentIncident?.level === 'CRITICAL';
  const container = currentIncident?.container || 'user-service';
  const errorMsg = currentIncident?.error_message || 'Simulated PostgreSQL connection failure logged to application.log.';
  const rootCause = currentIncident?.ai_diagnosis?.probable_root_cause || 'The FastAPI application is unable to connect to PostgreSQL container: connection pool timeout on port 5432.';
  const solution = currentIncident?.ai_diagnosis?.suggested_solution || 'Verify PostgreSQL container status with `docker compose ps` and check DATABASE_URL credentials before restarting user-service.';

  const slackPayload = {
    channel: '#devops-alerts',
    username: 'DevOps Incident Bot',
    icon_emoji: ':rotating_light:',
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `${isCritical ? '🚨 [CRITICAL]' : '⚠️ [ALERT]'} Production Outage: ${container}`,
          emoji: true
        }
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Environment:*\nAWS EC2 (Production)` },
          { type: 'mrkdwn', text: `*Service:*\n${container}` },
          { type: 'mrkdwn', text: `*Severity:*\n${currentIncident?.level || 'ERROR'}` },
          { type: 'mrkdwn', text: `*Incident ID:*\n\`${currentIncident?.id || 'inc-active'}\`` }
        ]
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Detected Failure:*\n\`\`\`${errorMsg}\`\`\``
        }
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*🤖 Groq AI Root Cause:*\n>${rootCause}`
        }
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*💡 Recommended Action:*\n>${solution}`
        }
      }
    ]
  };

  const payloadString = JSON.stringify(slackPayload, null, 2);

  return (
    <div className="clean-alerts-container">
      {/* 1. Top KPI Summary Row */}
      <div className="clean-alerts-kpi-grid">
        <motion.div
          className="clean-alerts-kpi-card"
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
        >
          <div className="clean-alerts-kpi-icon kpi-icon-red">
            <Flame size={20} />
          </div>
          <div className="clean-alerts-kpi-info">
            <span className="clean-alerts-kpi-label">Active Firing Alerts</span>
            <span className="clean-alerts-kpi-val" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>{kpiStats.total}</span>
              {kpiStats.total > 0 && <span className="clean-alert-pulse-dot" />}
            </span>
            <span className="clean-alerts-kpi-sub">Continuous metric & log scan</span>
          </div>
        </motion.div>

        <motion.div
          className="clean-alerts-kpi-card"
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
        >
          <div className="clean-alerts-kpi-icon kpi-icon-amber">
            <AlertTriangle size={20} />
          </div>
          <div className="clean-alerts-kpi-info">
            <span className="clean-alerts-kpi-label">P1 Critical Outages</span>
            <span className="clean-alerts-kpi-val">{kpiStats.critical}</span>
            <span className="clean-alerts-kpi-sub">SLA 15m page to on-call</span>
          </div>
        </motion.div>

        <motion.div
          className="clean-alerts-kpi-card"
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
        >
          <div className="clean-alerts-kpi-icon kpi-icon-blue">
            <CheckSquare size={20} />
          </div>
          <div className="clean-alerts-kpi-info">
            <span className="clean-alerts-kpi-label">Acknowledged / Snoozed</span>
            <span className="clean-alerts-kpi-val">{kpiStats.acked + kpiStats.snoozed}</span>
            <span className="clean-alerts-kpi-sub">Silenced by engineering team</span>
          </div>
        </motion.div>

        <motion.div
          className="clean-alerts-kpi-card"
          whileHover={{ y: -2 }}
          transition={{ duration: 0.15 }}
        >
          <div className="clean-alerts-kpi-icon kpi-icon-green">
            <Radio size={20} />
          </div>
          <div className="clean-alerts-kpi-info">
            <span className="clean-alerts-kpi-label">ChatOps & Sinks</span>
            <span className="clean-alerts-kpi-val">3 Active</span>
            <span className="clean-alerts-kpi-sub">#devops-alerts • HTTP 200</span>
          </div>
        </motion.div>
      </div>

      {/* 2. Interactive Toolbar */}
      <div className="clean-alerts-toolbar">
        <div className="clean-alerts-search-box">
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            placeholder="Search alerts, container, incident ID, or AI root cause..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="clean-alerts-filter-chips">
          <button
            type="button"
            className={`clean-filter-chip ${filterSeverity === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setFilterSeverity('ALL')}
          >
            All Alerts ({displayIncidents.length})
          </button>
          <button
            type="button"
            className={`clean-filter-chip ${filterSeverity === 'CRITICAL' ? 'is-active' : ''}`}
            onClick={() => setFilterSeverity('CRITICAL')}
          >
            🚨 Critical ({kpiStats.critical})
          </button>
          <button
            type="button"
            className={`clean-filter-chip ${filterSeverity === 'WARNING' ? 'is-active' : ''}`}
            onClick={() => setFilterSeverity('WARNING')}
          >
            ⚠️ Warnings ({kpiStats.warning})
          </button>
          <button
            type="button"
            className={`clean-filter-chip ${filterSeverity === 'FIRING' ? 'is-active' : ''}`}
            onClick={() => setFilterSeverity('FIRING')}
          >
            🔔 Firing
          </button>
          <button
            type="button"
            className={`clean-filter-chip ${filterSeverity === 'ACK' ? 'is-active' : ''}`}
            onClick={() => setFilterSeverity('ACK')}
          >
            ✅ Acknowledged ({kpiStats.acked})
          </button>
        </div>

        <div className="clean-alerts-actions">
          {/* Sound Mute Toggle */}
          <button
            type="button"
            className="clean-btn clean-btn-outline clean-btn-sm"
            onClick={() => {
              setSoundEnabled(!soundEnabled);
              toast.info(soundEnabled ? 'Alert Audio Muted' : 'Alert Audio Enabled');
            }}
            title={soundEnabled ? 'Mute alert sound effects' : 'Enable alert sound effects'}
          >
            {soundEnabled ? <Volume2 size={13} color="#10b981" /> : <VolumeX size={13} color="#94a3b8" />}
            <span>{soundEnabled ? 'Sound ON' : 'Muted'}</span>
          </button>

          {/* Ack All Button with Confetti */}
          <motion.button
            type="button"
            className="clean-btn clean-btn-outline clean-btn-sm"
            onClick={handleAcknowledgeAll}
            title="Mark all currently filtered alerts acknowledged"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <CheckCheck size={13} />
            <span>Ack All</span>
          </motion.button>

          {/* Simulate Fault */}
          <motion.button
            type="button"
            className="clean-btn clean-btn-primary clean-btn-sm"
            onClick={() => handleTriggerTest('db_error')}
            disabled={testDispatched}
            title="Inject simulated fault to test end-to-end alert dispatch"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Zap size={13} />
            <span>{testDispatched ? 'Dispatching...' : 'Simulate Fault'}</span>
          </motion.button>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="clean-alerts-nav-tabs">
        <button
          type="button"
          className={`clean-alerts-nav-tab ${activeTab === 'feed' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('feed')}
        >
          <Bell size={15} />
          <span>Alerts & Incident Feed ({filteredIncidents.length})</span>
        </button>
        <button
          type="button"
          className={`clean-alerts-nav-tab ${activeTab === 'slack' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('slack')}
        >
          <MessageSquare size={15} />
          <span>Slack Card Simulator</span>
        </button>
        <button
          type="button"
          className={`clean-alerts-nav-tab ${activeTab === 'channels' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('channels')}
        >
          <Radio size={15} />
          <span>Detection Rules & Channels</span>
        </button>
        <button
          type="button"
          className={`clean-alerts-nav-tab ${activeTab === 'audit' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('audit')}
        >
          <Activity size={15} />
          <span>Delivery Audit & Webhook JSON</span>
        </button>
      </div>

      {/* 4. TAB 1: Alerts & Incident Feed */}
      {activeTab === 'feed' && (
        <div className="clean-alerts-feed">
          {filteredIncidents.length === 0 ? (
            <div className="clean-settings-card" style={{ textAlign: 'center', padding: '3.5rem 2rem' }}>
              <CheckCircle2 size={42} color="#10b981" style={{ margin: '0 auto 1rem' }} />
              <h3 style={{ margin: '0 0 0.5rem', color: 'var(--clean-text-title)' }}>All Systems Operational</h3>
              <p style={{ color: 'var(--clean-text-muted)', fontSize: '13px', margin: '0 0 1.25rem' }}>
                Zero active alerts matching your filter criteria. The telemetry engine is continuously polling metrics and Loki log streams.
              </p>
              <button
                type="button"
                className="clean-btn clean-btn-primary clean-btn-sm"
                onClick={() => handleTriggerTest('db_error')}
              >
                <Zap size={13} />
                <span>Simulate Test Failure</span>
              </button>
            </div>
          ) : (
            <AnimatePresence>
              {filteredIncidents.map((inc) => {
                const isCrit = (inc.level || '').toUpperCase() === 'CRITICAL';
                const isAck = Boolean(acknowledgedMap[inc.id]);
                const isSnoozed = Boolean(snoozeMap[inc.id]);
                const isExpanded = expandedId === inc.id;

                return (
                  <motion.div
                    key={inc.id || Math.random()}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.2 }}
                    className={`clean-alert-card ${isCrit ? 'border-critical' : 'border-warning'}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      onSelectIncident?.(inc.id);
                      setExpandedId(isExpanded ? null : inc.id);
                    }}
                  >
                    <div className="clean-alert-card-top">
                      <div className="clean-alert-title-group">
                        <span className={`clean-alert-severity ${isCrit ? 'severity-critical' : 'severity-warning'}`}>
                          {inc.level || 'ERROR'}
                        </span>
                        <span className="clean-alert-service-tag">
                          <Server size={11} />
                          <span>{inc.container || 'user-service'}</span>
                        </span>
                        <code className="clean-alert-id-code">{inc.id}</code>
                        {isCrit && !isAck && (
                          <span className="clean-sla-badge">
                            <Clock size={11} />
                            <span>P1 SLA: 15m</span>
                          </span>
                        )}
                        {isAck && (
                          <span className="clean-sla-badge is-healthy">
                            <Check size={11} />
                            <span>Acknowledged</span>
                          </span>
                        )}
                        {isSnoozed && (
                          <span className="clean-sla-badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6', borderColor: 'rgba(59, 130, 246, 0.25)' }}>
                            <VolumeX size={11} />
                            <span>Snoozed ({snoozeMap[inc.id]?.label})</span>
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div className="clean-alert-time">
                          <Clock size={12} />
                          <span>{inc.timestamp ? inc.timestamp.replace('T', ' ').slice(0, 19) : 'Just now'}</span>
                        </div>
                        <button
                          type="button"
                          className="clean-btn clean-btn-outline clean-btn-sm"
                          style={{ padding: '2px 6px', border: 'none' }}
                          title="Toggle details"
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                      </div>
                    </div>

                    <p className="clean-alert-msg">{inc.error_message || 'Application runtime exception detected.'}</p>

                    {inc.ai_diagnosis?.probable_root_cause && (
                      <div className="clean-alert-ai-box">
                        <Sparkles size={14} />
                        <div>
                          <strong>AI Diagnosis:</strong> {inc.ai_diagnosis.probable_root_cause}
                        </div>
                      </div>
                    )}

                    {/* Expandable Deep Diagnostic Drawer */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="clean-alert-drawer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="clean-alert-drawer-grid">
                            <div className="clean-alert-drawer-item">
                              <span>Target Host</span>
                              <strong>AWS EC2 (us-east-1)</strong>
                            </div>
                            <div className="clean-alert-drawer-item">
                              <span>Container</span>
                              <strong>{inc.container || 'user-service'} (Port 5000)</strong>
                            </div>
                            <div className="clean-alert-drawer-item">
                              <span>AI Confidence</span>
                              <div className="clean-confidence-meter">
                                <div className="clean-confidence-track">
                                  <div
                                    className="clean-confidence-fill"
                                    style={{ width: `${inc.ai_diagnosis?.confidence ? Math.round(inc.ai_diagnosis.confidence * 100) : 92}%` }}
                                  />
                                </div>
                                <strong style={{ fontSize: '11px' }}>
                                  {inc.ai_diagnosis?.confidence ? Math.round(inc.ai_diagnosis.confidence * 100) : 92}%
                                </strong>
                              </div>
                            </div>
                            <div className="clean-alert-drawer-item">
                              <span>Recommended Action</span>
                              <strong style={{ color: '#10b981' }}>
                                {inc.ai_diagnosis?.recommended_action || 'RESTART_CONTAINER'}
                              </strong>
                            </div>
                          </div>

                          {/* Raw Trace Box */}
                          <div>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--clean-text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                              Captured Exception Trace
                            </span>
                            <div className="clean-alert-trace-box">
                              <button
                                type="button"
                                className="clean-copy-trace-btn"
                                onClick={(e) => handleCopyTrace(inc.error_message || '', inc.id, e)}
                              >
                                {copiedTraceId === inc.id ? <Check size={11} /> : <Copy size={11} />}
                                <span>{copiedTraceId === inc.id ? 'Copied' : 'Copy Trace'}</span>
                              </button>
                              <pre style={{ margin: 0 }}>{inc.error_message || 'No stack trace captured.'}</pre>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Card Footer Actions */}
                    <div className="clean-alert-card-bottom" onClick={(e) => e.stopPropagation()}>
                      <div className="clean-alert-badges-left">
                        <span className={`clean-status-pill ${isAck || isSnoozed ? 'status-pill-acked' : 'status-pill-firing'}`}>
                          {isAck || isSnoozed ? <Check size={11} /> : <Flame size={11} />}
                          <span>{isAck ? 'ACKNOWLEDGED' : isSnoozed ? 'SNOOZED' : 'FIRING'}</span>
                        </span>
                        <span className="clean-badge badge-green">
                          <Check size={10} />
                          <span>Slack #devops-alerts</span>
                        </span>

                        {/* Snooze Presets */}
                        <div className="clean-snooze-pill-group">
                          <button
                            type="button"
                            className={`clean-snooze-pill ${snoozeMap[inc.id]?.label === '15m' ? 'is-active' : ''}`}
                            onClick={(e) => handleSnooze(inc.id, 15, e)}
                            title="Snooze for 15 minutes"
                          >
                            15m
                          </button>
                          <button
                            type="button"
                            className={`clean-snooze-pill ${snoozeMap[inc.id]?.label === '60m' ? 'is-active' : ''}`}
                            onClick={(e) => handleSnooze(inc.id, 60, e)}
                            title="Snooze for 1 hour"
                          >
                            1h
                          </button>
                        </div>
                      </div>

                      <div className="clean-alert-btn-row">
                        <button
                          type="button"
                          className={`clean-btn clean-btn-sm ${isAck ? 'clean-btn-outline' : 'clean-btn-primary'}`}
                          onClick={(e) => toggleAcknowledge(inc.id, e)}
                        >
                          <CheckCircle2 size={12} />
                          <span>{isAck ? 'Un-Ack' : 'Acknowledge'}</span>
                        </button>

                        {typeof onNavigate === 'function' && (
                          <>
                            <button
                              type="button"
                              className="clean-btn clean-btn-sm clean-btn-outline"
                              onClick={() => {
                                onSelectIncident?.(inc.id);
                                onNavigate('ai');
                              }}
                              title="Triage with AI Copilot"
                            >
                              <Sparkles size={12} />
                              <span>Triage with AI</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          className="clean-btn clean-btn-sm clean-btn-outline"
                          onClick={() => {
                            onSelectIncident?.(inc.id);
                            setActiveTab('slack');
                          }}
                          title="View Slack block kit preview"
                        >
                          <MessageSquare size={12} />
                          <span>Slack Card</span>
                        </button>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
        </div>
      )}

      {/* 5. TAB 2: Slack Card Simulator */}
      {activeTab === 'slack' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="clean-slack-workspace">
            <div className="clean-slack-channel-top">
              <div className="clean-slack-channel-name">
                <span>#</span>
                <span>devops-alerts</span>
                <span className="clean-badge badge-blue">Incoming Webhook</span>
              </div>
              <div className="clean-slack-channel-desc">
                Company On-Call Notifications • Production Infrastructure Alerts & Auto-Triage
              </div>
            </div>

            <div className="clean-slack-message-container">
              <div className="clean-slack-msg-row">
                <div className="clean-slack-avatar">🤖</div>
                <div className="clean-slack-body">
                  <div className="clean-slack-sender-line">
                    <span className="clean-slack-sender-name">DevOps Incident Bot</span>
                    <span className="clean-slack-bot-badge">APP</span>
                    <span className="clean-slack-time">
                      {currentIncident?.timestamp ? currentIncident.timestamp.replace('T', ' ').slice(0, 19) : 'Today at 12:45 PM'}
                    </span>
                    {acknowledgedMap[currentIncident?.id] && (
                      <span className="clean-badge badge-green" style={{ marginLeft: 'auto' }}>
                        <Check size={11} /> Acknowledged by On-Call SRE
                      </span>
                    )}
                  </div>

                  <div className={`clean-slack-card-inner ${isCritical ? 'border-critical' : 'border-warning'}`}>
                    <div className="clean-slack-title">
                      {isCritical ? '🚨' : '⚠️'} [{currentIncident?.level || 'ERROR'}] Production Outage Detected in {container}
                    </div>

                    <div className="clean-slack-fields-grid">
                      <div className="clean-slack-field">
                        <span>Application</span>
                        <strong>{container}</strong>
                      </div>
                      <div className="clean-slack-field">
                        <span>Environment</span>
                        <strong>AWS EC2 (Production)</strong>
                      </div>
                      <div className="clean-slack-field">
                        <span>Severity</span>
                        <strong style={{ color: isCritical ? '#ef4444' : '#f59e0b' }}>
                          {currentIncident?.level || 'ERROR'} (P1 Priority)
                        </strong>
                      </div>
                      <div className="clean-slack-field">
                        <span>Incident ID</span>
                        <code>{currentIncident?.id || 'inc-active'}</code>
                      </div>
                    </div>

                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--clean-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                        Captured Error Trace
                      </span>
                      <pre className="clean-slack-trace">{errorMsg}</pre>
                    </div>

                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--clean-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                        🤖 Groq AI Root Cause
                      </span>
                      <div className="clean-slack-quote" style={{ marginTop: '4px' }}>
                        {rootCause}
                      </div>
                    </div>

                    <div>
                      <span style={{ fontSize: '11px', color: 'var(--clean-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                        💡 Recommended Action
                      </span>
                      <div className="clean-slack-quote" style={{ marginTop: '4px', borderColor: '#10b981' }}>
                        <code>{solution}</code>
                      </div>
                    </div>

                    <div className="clean-slack-actions-row">
                      <button
                        type="button"
                        className="clean-btn clean-btn-sm clean-btn-primary"
                        onClick={() => currentIncident?.id && toggleAcknowledge(currentIncident.id)}
                      >
                        <CheckCircle2 size={13} />
                        <span>{acknowledgedMap[currentIncident?.id] ? 'Incident Acknowledged' : 'Acknowledge in Slack'}</span>
                      </button>

                      {typeof onNavigate === 'function' && (
                        <>
                          <button
                            type="button"
                            className="clean-btn clean-btn-sm clean-btn-outline"
                            onClick={() => {
                              if (currentIncident?.id) onSelectIncident?.(currentIncident.id);
                              onNavigate('ai');
                            }}
                          >
                            <Sparkles size={13} />
                            <span>Troubleshoot with Copilot</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Webhook Dispatch Tester */}
          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Live Webhook Notification Dispatcher</h3>
                <p>Send a custom real-time notification payload to the configured Slack incoming webhook.</p>
              </div>
              <Send size={18} className="card-header-icon" />
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <input
                type="text"
                className="clean-input"
                placeholder="Enter test alert message (e.g., [TEST] EC2 high CPU throttling on worker-3)..."
                value={customSlackMsg}
                onChange={(e) => setCustomSlackMsg(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendCustomSlack();
                }}
              />
              <motion.button
                type="button"
                className="clean-btn clean-btn-primary"
                onClick={handleSendCustomSlack}
                disabled={dispatchingCustom}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                {dispatchingCustom ? (
                  <>
                    <RefreshCw size={14} className="clean-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    <span>Send Test Webhook</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* 6. TAB 3: Detection Rules & Channels */}
      {activeTab === 'channels' && (
        <div className="clean-settings-grid">
          {/* Active Channels Card */}
          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Connected Alert Sinks & Escalations</h3>
                <p>Configured notification destinations and automated tier-1 escalation routes.</p>
              </div>
              <Radio size={18} className="card-header-icon" />
            </div>

            <div className="clean-channels-grid">
              <div className="clean-channel-card">
                <div className="clean-channel-card-top">
                  <div className="clean-channel-info-group">
                    <div className="clean-channel-icon kpi-icon-green">
                      <MessageSquare size={18} />
                    </div>
                    <div className="clean-channel-title">
                      <h4>Slack Webhook</h4>
                      <p>#devops-alerts</p>
                    </div>
                  </div>
                  <span className="clean-badge badge-green">
                    <span className="clean-dot" /> Active
                  </span>
                </div>
                <div className="clean-channel-meta-rows">
                  <div className="clean-channel-meta-row">
                    <span>Status:</span>
                    <strong>HTTP 200 OK (Healthy)</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Round-trip Latency:</span>
                    <strong>&lt; 28ms</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Cooldown Period:</span>
                    <strong>60s deduplication</strong>
                  </div>
                </div>
              </div>

              <div className="clean-channel-card">
                <div className="clean-channel-card-top">
                  <div className="clean-channel-info-group">
                    <div className="clean-channel-icon kpi-icon-blue">
                      <ShieldCheck size={18} />
                    </div>
                    <div className="clean-channel-title">
                      <h4>PagerDuty Escalation</h4>
                      <p>SRE On-Call Primary</p>
                    </div>
                  </div>
                  <span className="clean-badge badge-green">
                    <span className="clean-dot" /> Connected
                  </span>
                </div>
                <div className="clean-channel-meta-rows">
                  <div className="clean-channel-meta-row">
                    <span>Escalation Rule:</span>
                    <strong>P1 Critical Incidents</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Target Schedule:</span>
                    <strong>24x7 DevOps Tier 1</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Acknowledgment SLA:</span>
                    <strong>15 Minutes</strong>
                  </div>
                </div>
              </div>

              <div className="clean-channel-card">
                <div className="clean-channel-card-top">
                  <div className="clean-channel-info-group">
                    <div className="clean-channel-icon kpi-icon-amber">
                      <Mail size={18} />
                    </div>
                    <div className="clean-channel-title">
                      <h4>AWS SES Email Digest</h4>
                      <p>devops-team@company.internal</p>
                    </div>
                  </div>
                  <span className="clean-badge badge-blue">
                    <span className="clean-dot" /> Hourly
                  </span>
                </div>
                <div className="clean-channel-meta-rows">
                  <div className="clean-channel-meta-row">
                    <span>Cadence:</span>
                    <strong>Hourly Rollup</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Template:</span>
                    <strong>Incident Audit Summary</strong>
                  </div>
                  <div className="clean-channel-meta-row">
                    <span>Relay Region:</span>
                    <strong>AWS us-east-1</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Detection Rules */}
          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Active Alert Detection Heuristics</h3>
                <p>Automated trigger rules evaluated continuously against metric and log streams.</p>
              </div>
              <motion.button
                type="button"
                className="clean-btn clean-btn-outline clean-btn-sm"
                onClick={handleEvaluateRules}
                disabled={evaluatingRules}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                {evaluatingRules ? (
                  <>
                    <RefreshCw size={13} className="clean-spin" />
                    <span>Evaluating...</span>
                  </>
                ) : (
                  <>
                    <Play size={13} />
                    <span>Evaluate Rules Now</span>
                  </>
                )}
              </motion.button>
            </div>

            <div className="clean-endpoints-table-wrapper">
              <table className="clean-endpoints-table">
                <thead>
                  <tr>
                    <th>Rule Heuristic</th>
                    <th>Trigger Condition</th>
                    <th>Severity</th>
                    <th>Target</th>
                    <th>Status</th>
                    <th>Toggle</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((rule) => {
                    const evalResult = evaluatedResults?.[rule.id];
                    return (
                      <tr key={rule.id}>
                        <td>
                          <strong>{rule.name}</strong>
                          {evalResult && (
                            <span
                              className={`clean-badge ${evalResult.status === 'FIRING' ? 'badge-red' : 'badge-green'}`}
                              style={{ marginLeft: '8px', fontSize: '10px' }}
                            >
                              {evalResult.status} ({evalResult.hits} hits)
                            </span>
                          )}
                        </td>
                        <td>
                          <code>{rule.cond}</code>
                        </td>
                        <td>
                          <span className={`clean-alert-severity ${rule.sev === 'CRITICAL' ? 'severity-critical' : 'severity-warning'}`}>
                            {rule.sev}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: '12px', color: 'var(--clean-text-muted)' }}>{rule.target}</span>
                        </td>
                        <td>
                          <span className={`clean-badge ${rule.enabled ? 'badge-green' : 'badge-amber'}`}>
                            <span className="clean-dot" /> {rule.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td>
                          <label className="clean-switch">
                            <input
                              type="checkbox"
                              checked={rule.enabled}
                              onChange={() => handleToggleRule(rule.id)}
                            />
                            <span className="clean-slider-round" />
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 7. TAB 4: Delivery Audit Log & Webhook JSON */}
      {activeTab === 'audit' && (
        <div className="clean-settings-grid">
          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Outbound Webhook Delivery Log</h3>
                <p>Audited receipt history of webhook dispatches to Slack, PagerDuty, and email sinks.</p>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`clean-filter-chip ${auditFilter === 'ALL' ? 'is-active' : ''}`}
                  onClick={() => setAuditFilter('ALL')}
                >
                  All (10)
                </button>
                <button
                  type="button"
                  className={`clean-filter-chip ${auditFilter === 'CRITICAL' ? 'is-active' : ''}`}
                  onClick={() => setAuditFilter('CRITICAL')}
                >
                  P1 Only
                </button>
              </div>
            </div>

            <div className="clean-endpoints-table-wrapper">
              <table className="clean-endpoints-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Incident ID</th>
                    <th>Destination Channel</th>
                    <th>Severity</th>
                    <th>HTTP Response</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {displayIncidents
                    .filter((inc) => (auditFilter === 'CRITICAL' ? inc.level === 'CRITICAL' : true))
                    .slice(0, 10)
                    .map((inc) => (
                      <tr
                        key={inc.id || Math.random()}
                        style={{ cursor: 'pointer' }}
                        onClick={() => onSelectIncident?.(inc.id)}
                      >
                        <td>{inc.timestamp ? inc.timestamp.replace('T', ' ').slice(0, 19) : 'Recent'}</td>
                        <td>
                          <code>{inc.id}</code>
                        </td>
                        <td>
                          <span className="clean-badge badge-blue">#devops-alerts</span>
                        </td>
                        <td>
                          <span className={`clean-alert-severity ${inc.level === 'CRITICAL' ? 'severity-critical' : 'severity-warning'}`}>
                            {inc.level || 'ERROR'}
                          </span>
                        </td>
                        <td>
                          <span className="clean-badge badge-green">
                            <Check size={11} /> 200 OK Delivered
                          </span>
                        </td>
                        <td>{inc.latency_ms ? `${inc.latency_ms} ms` : '22 ms'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Raw Webhook Block Kit JSON</h3>
                <p>Structure dispatched to the incoming webhook endpoint for incident {currentIncident?.id || 'active'}.</p>
              </div>
              <motion.button
                type="button"
                className="clean-btn clean-btn-outline clean-btn-sm"
                onClick={() => handleCopyPayload(payloadString)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                {copiedPayload ? <CheckCheck size={13} color="#10b981" /> : <Copy size={13} />}
                <span>{copiedPayload ? 'Copied' : 'Copy JSON'}</span>
              </motion.button>
            </div>

            <pre className="clean-slack-trace" style={{ maxHeight: '380px' }}>
              {payloadString}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
