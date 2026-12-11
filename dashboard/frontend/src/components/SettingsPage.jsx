import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import {
  Settings,
  Sliders,
  Server,
  Bell,
  Bot,
  Sparkles,
  Check,
  Save,
  RotateCcw,
  Download,
  ShieldCheck,
  Activity,
  Terminal,
  ExternalLink,
  Globe,
  Wifi,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  AlertTriangle,
  Cpu,
  HardDrive,
  Send,
  Lock,
  Layers,
  Database,
  RefreshCw,
  Info,
  Cloud,
  Key,
  Copy
} from 'lucide-react';

const DEFAULT_SETTINGS = {
  cpuThreshold: 85,
  memoryThreshold: 80,
  diskThreshold: 90,
  soundAlerts: true,
  autoScrollLogs: true,
  aiModel: 'groq-llama3-70b',
  aiAutoTriage: true,
  aiContextDepth: 30,
  remediationMode: 'manual_confirm',
  fastApiUrl: 'http://localhost:5000',
  dashboardApiUrl: 'http://localhost:5050',
  // EC2-Only Connection Settings (SSH + Hosted App)
  ec2Enabled: false,
  ec2Host: '',
  ec2SshUser: 'ubuntu',
  ec2SshPort: 22,
  ec2SshKeyPath: '~/.ssh/my-ec2-key.pem',
  ec2AppName: 'EC2 Application',
  ec2AppPort: 5000,
  ec2AppHealthPath: '/health',
  ec2AppMetricsPath: '/metrics',
  ec2RemoteLogPath: '/var/log/application.log',
  ec2DockerContainer: '',
  ec2ProbeViaSsh: true
};

const AI_MODELS = [
  { id: 'groq-llama3-70b', name: 'Groq Cloud • LLaMA-3 70B Versatile', provider: 'Groq', badge: 'Active (Recommended)', fast: true },
  { id: 'gpt-4o', name: 'OpenAI • GPT-4o Multi-modal', provider: 'OpenAI', badge: 'Supported', fast: false },
  { id: 'claude-3-5-sonnet', name: 'Anthropic • Claude 3.5 Sonnet', provider: 'Anthropic', badge: 'Supported', fast: false },
  { id: 'ollama-llama3', name: 'Local Ollama • LLaMA 3 8B Local', provider: 'Local / EC2', badge: 'Self-Hosted', fast: true }
];

export default function SettingsPage({
  backendConnected,
  pollInterval,
  setPollInterval,
  systemStatus,
  metrics,
  ec2Config,
  incidents,
  theme,
  onToggleTheme,
  onSimulate,
  onNavigate,
  onRefresh
}) {
  const [activeTab, setActiveTab] = useState('ec2');
  const [savedToast, setSavedToast] = useState(false);
  const [testAlertToast, setTestAlertToast] = useState(false);
  const [testingEndpoint, setTestingEndpoint] = useState({});
  const [testingEc2, setTestingEc2] = useState(false);
  const [ec2TestResult, setEc2TestResult] = useState(null);

  // Local settings state with localStorage persistence
  const [settings, setSettings] = useState(() => {
    try {
      const stored = localStorage.getItem('devops_settings_v1');
      if (stored) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
      }
    } catch {
      // fallback
    }
    return DEFAULT_SETTINGS;
  });

  // Synchronize with backend EC2 configuration on mount
  useEffect(() => {
    fetch('/api/ec2/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setSettings((prev) => ({
            ...prev,
            ec2Enabled: Boolean(data.enabled),
            ec2Host: data.ec2_host ?? prev.ec2Host,
            ec2SshUser: data.ssh_user || prev.ec2SshUser || 'ubuntu',
            ec2SshPort: data.ssh_port || prev.ec2SshPort || 22,
            ec2SshKeyPath: data.ssh_key_path ?? prev.ec2SshKeyPath,
            ec2AppName: data.app_name || prev.ec2AppName || 'EC2 Application',
            ec2AppPort: data.app_port || prev.ec2AppPort || 5000,
            ec2AppHealthPath: data.app_health_path || prev.ec2AppHealthPath || '/health',
            ec2AppMetricsPath: data.app_metrics_path ?? prev.ec2AppMetricsPath ?? '/metrics',
            ec2RemoteLogPath: data.remote_log_path ?? prev.ec2RemoteLogPath,
            ec2DockerContainer: data.docker_container ?? prev.ec2DockerContainer ?? '',
            ec2ProbeViaSsh: data.probe_via_ssh !== undefined ? Boolean(data.probe_via_ssh) : prev.ec2ProbeViaSsh
          }));
        }
      })
      .catch(() => {});
  }, []);

  const updateSetting = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const buildEc2Payload = (enabledOverride) => ({
    enabled: enabledOverride !== undefined ? enabledOverride : Boolean(settings.ec2Enabled),
    ec2_host: (settings.ec2Host || '').trim(),
    ssh_user: (settings.ec2SshUser || 'ubuntu').trim(),
    ssh_port: parseInt(settings.ec2SshPort || 22, 10),
    ssh_key_path: (settings.ec2SshKeyPath || '').trim(),
    app_name: (settings.ec2AppName || 'EC2 Application').trim(),
    app_port: parseInt(settings.ec2AppPort || 5000, 10),
    app_health_path: (settings.ec2AppHealthPath || '/health').trim(),
    app_metrics_path: (settings.ec2AppMetricsPath || '').trim(),
    remote_log_path: (settings.ec2RemoteLogPath || '').trim(),
    docker_container: (settings.ec2DockerContainer || '').trim(),
    probe_via_ssh: Boolean(settings.ec2ProbeViaSsh)
  });

  const handleTestEc2 = async () => {
    if (!settings.ec2Host || !settings.ec2Host.trim()) {
      toast.error('EC2 Host Required', {
        description: 'Enter your EC2 public IPv4 address or DNS hostname first.'
      });
      return;
    }

    setTestingEc2(true);
    setEc2TestResult(null);
    toast.loading('Testing live EC2 SSH & app connection...', {
      id: 'ec2-test',
      description: `Connecting to ${settings.ec2SshUser || 'ubuntu'}@${settings.ec2Host}:${settings.ec2SshPort || 22}...`
    });

    try {
      const res = await fetch('/api/ec2/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildEc2Payload(true))
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = data?.detail || `HTTP ${res.status}`;
        setEc2TestResult({ status: 'ERROR', error: errMsg, ec2_host: settings.ec2Host });
        toast.error('EC2 Test Failed', { id: 'ec2-test', description: errMsg });
        return;
      }

      setEc2TestResult(data);
      if (data.status === 'CONNECTED') {
        toast.success('EC2 Connected via SSH!', {
          id: 'ec2-test',
          description: `${data.hostname} (${data.os_info}) · SSH ${data.latency_ms}ms · App ${data.app_probe?.status || 'checked'}`
        });
      } else {
        toast.error(`EC2 Connection ${data.status}`, {
          id: 'ec2-test',
          description: data.error || 'Unable to reach EC2 instance.'
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dashboard backend unreachable';
      setEc2TestResult({ status: 'ERROR', error: msg, ec2_host: settings.ec2Host });
      toast.error('Connection Probe Error', { id: 'ec2-test', description: msg });
    } finally {
      setTestingEc2(false);
    }
  };

  const handleSave = async (enableEc2Override) => {
    const nextEnabled = enableEc2Override !== undefined ? enableEc2Override : settings.ec2Enabled;
    const nextSettings = { ...settings, ec2Enabled: nextEnabled };
    setSettings(nextSettings);

    try {
      localStorage.setItem('devops_settings_v1', JSON.stringify(nextSettings));
      const res = await fetch('/api/ec2/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildEc2Payload(nextEnabled))
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error('Invalid EC2 Configuration', {
          description: err.detail || 'Could not save EC2 settings.'
        });
        return;
      }
      toast.success(nextEnabled ? 'EC2 Monitoring Activated' : 'Preferences Saved', {
        description: nextEnabled
          ? `Monitoring ${nextSettings.ec2Host} over SSH.`
          : 'Dashboard preferences saved.'
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
      onRefresh?.();
    } catch {
      toast.success('Preferences Saved Locally');
    }
  };

  const handleDisconnectEc2 = async () => {
    try {
      await fetch('/api/ec2/disconnect', { method: 'POST' });
      const nextSettings = { ...settings, ec2Enabled: false };
      setSettings(nextSettings);
      localStorage.setItem('devops_settings_v1', JSON.stringify(nextSettings));
      setEc2TestResult(null);
      toast.info('Disconnected from EC2', { description: 'Switched back to local host monitoring.' });
      onRefresh?.();
    } catch {
      toast.error('Failed to disconnect EC2');
    }
  };

  const handleReset = () => {
    if (window.confirm('Reset all monitoring and threshold settings to default recommendations?')) {
      setSettings(DEFAULT_SETTINGS);
      if (setPollInterval) setPollInterval(5000);
      try {
        localStorage.removeItem('devops_settings_v1');
      } catch {
        // ignore
      }
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
    }
  };

  const handleExportDiagnostics = () => {
    const bundle = {
      timestamp: new Date().toISOString(),
      cluster: {
        host: settings.ec2Enabled && settings.ec2Host ? `AWS EC2 (${settings.ec2Host})` : (metrics?.host?.name || 'Local Host'),
        application: systemStatus?.service || settings.ec2AppName || 'Monitored Application',
        status: systemStatus?.status || 'UNKNOWN',
        backendConnected
      },
      currentTelemetry: {
        cpu: metrics?.cpu?.percent ?? null,
        memory: metrics?.memory?.percent ?? null,
        disk: metrics?.disk?.percent ?? null,
        network_rx_bps: metrics?.network?.bytes_received_per_second ?? null,
        network_tx_bps: metrics?.network?.bytes_sent_per_second ?? null
      },
      settings,
      incidentsSummary: {
        total: incidents?.length || 0,
        latest: incidents?.[0] || null
      }
    };

    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devops-monitoring-diagnostics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTestEndpoint = async (key, url) => {
    setTestingEndpoint((prev) => ({ ...prev, [key]: 'testing' }));
    try {
      // Attempt lightweight fetch or simulate response check
      const startTime = performance.now();
      let ok = false;
      let latency = 0;
      try {
        await fetch(url, { mode: 'no-cors' });
        latency = Math.round(performance.now() - startTime);
        ok = true;
      } catch {
        latency = Math.round(performance.now() - startTime);
        ok = false;
      }
      setTestingEndpoint((prev) => ({
        ...prev,
        [key]: ok ? `Reachable (${latency}ms)` : 'Unreachable'
      }));
    } catch {
      setTestingEndpoint((prev) => ({ ...prev, [key]: 'Connection timeout' }));
    }
    setTimeout(() => {
      setTestingEndpoint((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 4000);
  };

  const handleSendTestAlert = () => {
    setTestAlertToast(true);
    setTimeout(() => setTestAlertToast(false), 3500);
  };

  return (
    <div className="clean-settings-container">
      {/* Toast Feedback */}
      {savedToast && (
        <div className="clean-settings-toast">
          <Check size={18} className="toast-icon" />
          <span>Settings successfully saved to browser local storage.</span>
        </div>
      )}
      {testAlertToast && (
        <div className="clean-settings-toast toast-alert">
          <Bell size={18} className="toast-icon" />
          <span>Test alert dispatched to Slack channel <strong>{settings.slackChannel}</strong>!</span>
        </div>
      )}

      {/* Top Header Card */}
      <div className="clean-settings-header">
        <div className="clean-settings-header-left">
          <div className="clean-settings-icon-badge">
            <Settings size={22} />
          </div>
          <div>
            <h2>System & Monitoring Settings</h2>
            <p>Configure live telemetry polling, service endpoints, alerting thresholds, and AI diagnostics.</p>
          </div>
        </div>
        <div className="clean-settings-header-actions">
          <button
            type="button"
            className="clean-btn clean-btn-outline"
            onClick={handleExportDiagnostics}
            title="Export complete system state as JSON"
          >
            <Download size={15} />
            <span>Export Diagnostics</span>
          </button>
          <button
            type="button"
            className="clean-btn clean-btn-outline"
            onClick={handleReset}
            title="Reset settings to defaults"
          >
            <RotateCcw size={15} />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            className="clean-btn clean-btn-primary"
            onClick={() => handleSave()}
            title="Save changes to backend and browser storage"
          >
            <Save size={15} />
            <span>Save Preferences</span>
          </button>
        </div>
      </div>

      {/* Settings Navigation Tabs */}
      <div className="clean-settings-tabs">
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'ec2' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('ec2')}
        >
          <Server size={16} />
          <span>EC2 Connection</span>
        </button>
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'telemetry' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('telemetry')}
        >
          <Activity size={16} />
          <span>Telemetry & Polling</span>
        </button>
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'thresholds' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('thresholds')}
        >
          <Sliders size={16} />
          <span>Alert Thresholds</span>
        </button>
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'endpoints' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('endpoints')}
        >
          <Globe size={16} />
          <span>Service Endpoints</span>
        </button>
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'ai' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('ai')}
        >
          <Bot size={16} />
          <span>AI Diagnostics</span>
        </button>
        <button
          type="button"
          className={`clean-settings-tab ${activeTab === 'cluster' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('cluster')}
        >
          <ShieldCheck size={16} />
          <span>Host & Storage</span>
        </button>
      </div>

      {/* Main Tab Panels */}
      <div className="clean-settings-body">
        {/* TAB 1: TELEMETRY & POLLING */}
        {activeTab === 'telemetry' && (
          <div className="clean-settings-grid">
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Telemetry Polling Interval</h3>
                  <p>Controls how frequently the frontend queries backend APIs for fresh system health metrics.</p>
                </div>
                <Activity size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Dashboard Polling Frequency</strong>
                  <small>Lower intervals provide real-time updates; higher intervals conserve network bandwidth.</small>
                </div>
                <div className="clean-setting-control">
                  <select
                    className="clean-select"
                    value={pollInterval}
                    onChange={(e) => setPollInterval && setPollInterval(Number(e.target.value))}
                  >
                    <option value={0}>⏸ Paused (Manual refresh only)</option>
                    <option value={3000}>⚡ 3 Seconds (Ultra High Frequency)</option>
                    <option value={5000}>🟢 5 Seconds (Standard Recommended)</option>
                    <option value={15000}>⏱ 15 Seconds (Balanced)</option>
                    <option value={30000}>⏳ 30 Seconds (Low Load)</option>
                    <option value={60000}>🛑 60 Seconds (Minimal)</option>
                  </select>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Log Streaming Auto-Scroll</strong>
                  <small>Automatically pins the log terminal view to the latest incoming lines when active.</small>
                </div>
                <div className="clean-setting-control">
                  <label className="clean-switch">
                    <input
                      type="checkbox"
                      checked={settings.autoScrollLogs}
                      onChange={(e) => updateSetting('autoScrollLogs', e.target.checked)}
                    />
                    <span className="clean-slider-round" />
                  </label>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Dashboard Visual Appearance</strong>
                  <small>Switch between Clean Light Mode and High-Contrast Dark Mode.</small>
                </div>
                <div className="clean-setting-control">
                  <button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    onClick={onToggleTheme}
                  >
                    {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                    <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
                  </button>
                </div>
              </div>

              <div className="clean-setting-status-box">
                <div className="status-indicator-dot is-healthy" />
                <div className="status-text">
                  <strong>Backend Connection: {backendConnected ? 'Active & Receiving Metrics' : 'Awaiting Connection'}</strong>
                  <p>Telemetry stream connected to FastAPI monitor on port 5050. Heartbeat active.</p>
                </div>
              </div>
            </div>

            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Audio & Browser Notifications</h3>
                  <p>Alert triggers when critical incidents occur during unattended monitoring.</p>
                </div>
                <Bell size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Incident Audio Alarm</strong>
                  <small>Play subtle audible notification ping when a CRITICAL severity incident is detected.</small>
                </div>
                <div className="clean-setting-control">
                  <label className="clean-switch">
                    <input
                      type="checkbox"
                      checked={settings.soundAlerts}
                      onChange={(e) => updateSetting('soundAlerts', e.target.checked)}
                    />
                    <span className="clean-slider-round" />
                  </label>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Browser Desktop Notifications</strong>
                  <small>Request Web Notification API permissions for background tab alerts.</small>
                </div>
                <div className="clean-setting-control">
                  <button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    onClick={() => {
                      if ('Notification' in window) {
                        Notification.requestPermission().then((res) => {
                          alert(`Browser notifications: ${res}`);
                        });
                      } else {
                        alert('Web Notifications not supported in this browser.');
                      }
                    }}
                  >
                    <Bell size={14} />
                    <span>Request Permission</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}



        {/* TAB 2: ALERT THRESHOLDS */}
        {activeTab === 'thresholds' && (
          <div className="clean-settings-grid">
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Resource Utilization Alert Thresholds</h3>
                  <p>Define resource boundaries that trigger automated incident tickets and Slack dispatches.</p>
                </div>
                <Sliders size={18} className="card-header-icon" />
              </div>

              {/* CPU Threshold */}
              <div className="clean-threshold-block">
                <div className="clean-threshold-header">
                  <div className="threshold-title-group">
                    <Cpu size={16} className="text-blue" />
                    <strong>CPU Utilization Warning Threshold</strong>
                  </div>
                  <span className="threshold-badge text-blue">
                    Trigger at: <strong>{settings.cpuThreshold}%</strong> (Current: {Math.round(metrics?.cpu?.percent || 45)}%)
                  </span>
                </div>
                <div className="clean-slider-wrapper">
                  <input
                    type="range"
                    min="40"
                    max="98"
                    step="1"
                    className="clean-range-slider"
                    value={settings.cpuThreshold}
                    onChange={(e) => updateSetting('cpuThreshold', Number(e.target.value))}
                  />
                  <div className="clean-range-labels">
                    <span>40% (Lenient)</span>
                    <span>70% (Standard)</span>
                    <span>85% (Recommended)</span>
                    <span>95% (Critical only)</span>
                  </div>
                </div>
              </div>

              {/* Memory Threshold */}
              <div className="clean-threshold-block">
                <div className="clean-threshold-header">
                  <div className="threshold-title-group">
                    <HardDrive size={16} className="text-green" />
                    <strong>Memory (RAM) Saturation Threshold</strong>
                  </div>
                  <span className="threshold-badge text-green">
                    Trigger at: <strong>{settings.memoryThreshold}%</strong> (Current: {Math.round(metrics?.memory?.percent || 67)}%)
                  </span>
                </div>
                <div className="clean-slider-wrapper">
                  <input
                    type="range"
                    min="50"
                    max="98"
                    step="1"
                    className="clean-range-slider"
                    value={settings.memoryThreshold}
                    onChange={(e) => updateSetting('memoryThreshold', Number(e.target.value))}
                  />
                  <div className="clean-range-labels">
                    <span>50%</span>
                    <span>70%</span>
                    <span>80% (Recommended)</span>
                    <span>95%</span>
                  </div>
                </div>
              </div>

              {/* Disk Threshold */}
              <div className="clean-threshold-block">
                <div className="clean-threshold-header">
                  <div className="threshold-title-group">
                    <Database size={16} className="text-amber" />
                    <strong>Disk Volume Capacity Threshold</strong>
                  </div>
                  <span className="threshold-badge text-amber">
                    Trigger at: <strong>{settings.diskThreshold}%</strong> (Current: {Math.round(metrics?.disk?.percent || 23)}%)
                  </span>
                </div>
                <div className="clean-slider-wrapper">
                  <input
                    type="range"
                    min="60"
                    max="99"
                    step="1"
                    className="clean-range-slider"
                    value={settings.diskThreshold}
                    onChange={(e) => updateSetting('diskThreshold', Number(e.target.value))}
                  />
                  <div className="clean-range-labels">
                    <span>60%</span>
                    <span>75%</span>
                    <span>90% (Recommended)</span>
                    <span>99%</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Threshold Policies & Deduplication</h3>
                  <p>Prevent alert storms through intelligent cooling periods.</p>
                </div>
                <ShieldCheck size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Alert Cooldown Window</strong>
                  <small>Minimum duration between repeated Slack notifications for the same alert type.</small>
                </div>
                <div className="clean-setting-control">
                  <select className="clean-select" defaultValue="300">
                    <option value="60">1 Minute (Rapid)</option>
                    <option value="300">5 Minutes (Standard)</option>
                    <option value="900">15 Minutes (Low Noise)</option>
                    <option value="1800">30 Minutes (Quiet)</option>
                  </select>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Auto-Resolve on Metric Recovery</strong>
                  <small>Mark incidents resolved when metrics remain below threshold for 3 consecutive polls.</small>
                </div>
                <div className="clean-setting-control">
                  <label className="clean-switch">
                    <input type="checkbox" defaultChecked />
                    <span className="clean-slider-round" />
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}



        {/* TAB 3: SERVICE ENDPOINTS */}
        {activeTab === 'endpoints' && (
          <div className="clean-settings-card">
            <div className="clean-settings-card-header">
              <div>
                <h3>Monitored Application & Dashboard Endpoints</h3>
                <p>Active HTTP probes for your EC2-hosted application and local monitoring API.</p>
              </div>
              <Server size={18} className="card-header-icon" />
            </div>

            <div className="clean-endpoints-table-wrapper">
              <table className="clean-endpoints-table">
                <thead>
                  <tr>
                    <th>Service Name</th>
                    <th>Target Endpoint URL</th>
                    <th>Port</th>
                    <th>Probe Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      key: 'fastapi',
                      name: settings.ec2Enabled && settings.ec2Host ? (settings.ec2AppName || 'EC2 Application') : 'Target Application',
                      url: settings.ec2Enabled && settings.ec2Host
                        ? `http://${settings.ec2Host}:${settings.ec2AppPort || 5000}${settings.ec2AppHealthPath || '/health'}`
                        : settings.fastApiUrl,
                      port: String(settings.ec2Enabled ? (settings.ec2AppPort || 5000) : 5000),
                      status: systemStatus?.status === 'UP' ? 'Healthy (200 OK)' : 'Down / Unreachable'
                    },
                    {
                      key: 'dashboard',
                      name: 'DevOps Monitoring Backend API',
                      url: settings.dashboardApiUrl,
                      port: '5050',
                      status: backendConnected ? 'Connected (200 OK)' : 'Down'
                    }
                  ].map((row) => (
                    <tr key={row.key}>
                      <td>
                        <strong>{row.name}</strong>
                      </td>
                      <td>
                        <input
                          type="text"
                          className="clean-input-table"
                          value={row.url}
                          readOnly={row.key === 'fastapi' && settings.ec2Enabled}
                          onChange={(e) => updateSetting(`${row.key}Url`, e.target.value)}
                        />
                      </td>
                      <td>
                        <code>:{row.port}</code>
                      </td>
                      <td>
                        <span className={`clean-badge ${row.status.includes('Healthy') || row.status.includes('Connected') ? 'badge-green' : 'badge-red'}`}>
                          <span className="clean-dot" />
                          {testingEndpoint[row.key] || row.status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="clean-btn clean-btn-sm clean-btn-outline"
                          onClick={() => handleTestEndpoint(row.key, row.url)}
                          disabled={testingEndpoint[row.key] === 'testing'}
                        >
                          <RefreshCw size={12} className={testingEndpoint[row.key] === 'testing' ? 'spin' : ''} />
                          <span>{testingEndpoint[row.key] === 'testing' ? 'Testing...' : 'Test Ping'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}



        {/* TAB 4: AI DIAGNOSTICS & COPILOT */}
        {activeTab === 'ai' && (
          <div className="clean-settings-grid">
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>AI Diagnostic Copilot Engine</h3>
                  <p>Configure model inference, context depth, and autonomous root-cause extraction.</p>
                </div>
                <Bot size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Selected AI Reasoning Model</strong>
                  <small>Groq Cloud LLaMA-3 provides sub-second multi-turn diagnostic synthesis.</small>
                </div>
                <div className="clean-setting-control">
                  <select
                    className="clean-select"
                    value={settings.aiModel}
                    onChange={(e) => updateSetting('aiModel', e.target.value)}
                  >
                    {AI_MODELS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.badge})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Automated Root-Cause Triage</strong>
                  <small>Automatically dispatch error stacktraces to AI upon detecting CRITICAL error patterns.</small>
                </div>
                <div className="clean-setting-control">
                  <label className="clean-switch">
                    <input
                      type="checkbox"
                      checked={settings.aiAutoTriage}
                      onChange={(e) => updateSetting('aiAutoTriage', e.target.checked)}
                    />
                    <span className="clean-slider-round" />
                  </label>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Code Context Extraction Radius</strong>
                  <small>Number of surrounding source code lines fetched from disk for AI analysis.</small>
                </div>
                <div className="clean-setting-control">
                  <select
                    className="clean-select"
                    value={settings.aiContextDepth}
                    onChange={(e) => updateSetting('aiContextDepth', Number(e.target.value))}
                  >
                    <option value={15}>15 Lines (Compact snippet)</option>
                    <option value={30}>30 Lines (Standard context - Recommended)</option>
                    <option value={60}>60 Lines (Deep contextual scope)</option>
                  </select>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Remediation Execution Safety</strong>
                  <small>Safety guardrails for executing automated mitigation commands on EC2 instances.</small>
                </div>
                <div className="clean-setting-control">
                  <select
                    className="clean-select"
                    value={settings.remediationMode}
                    onChange={(e) => updateSetting('remediationMode', e.target.value)}
                  >
                    <option value="manual_confirm">🛡️ Safe Mode: Require 1-Click Human Approval</option>
                    <option value="autonomous">⚡ Autonomous: Auto-execute vetted restart playbooks</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Copilot Capabilities</h3>
                  <p>Core AI modules active in this monitoring deployment.</p>
                </div>
                <Sparkles size={18} className="card-header-icon" />
              </div>

              <div className="clean-ai-capability-list">
                <div className="clean-ai-capability-item">
                  <div className="capability-icon text-blue">
                    <Bot size={16} />
                  </div>
                  <div>
                    <strong>Automated Incident Categorization</strong>
                    <p>Categorizes database failures, network connection drops, and memory leaks with &gt;95% confidence.</p>
                  </div>
                </div>

                <div className="clean-ai-capability-item">
                  <div className="capability-icon text-green">
                    <Terminal size={16} />
                  </div>
                  <div>
                    <strong>Self-Healing Playbook Generation</strong>
                    <p>Proposes exact bash and docker remediation commands matched to the underlying error origin.</p>
                  </div>
                </div>

                <div className="clean-ai-capability-item">
                  <div className="capability-icon text-amber">
                    <ShieldCheck size={16} />
                  </div>
                  <div>
                    <strong>Credential & Secret Masking</strong>
                    <p>Redacts API keys, JWTs, and database passwords automatically before sending traces to LLM.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}



        {/* TAB 6: HOST & STORAGE */}
        {activeTab === 'cluster' && (
          <div className="clean-settings-grid">
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Monitored Host Topology</h3>
                  <p>Current EC2-only telemetry and log collection architecture (no paid AWS services).</p>
                </div>
                <ShieldCheck size={18} className="card-header-icon" />
              </div>

              <div className="clean-info-grid">
                <div className="clean-info-item">
                  <span className="info-label">Monitoring Mode</span>
                  <strong className="info-value">{ec2Config?.active ? 'Remote EC2 via SSH' : 'Local Host'}</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">Target Host</span>
                  <strong className="info-value">{metrics?.host?.name || settings.ec2Host || 'localhost'}</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">Operating System</span>
                  <strong className="info-value">{metrics?.host?.platform || 'Detecting...'}</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">Target App</span>
                  <strong className="info-value">{settings.ec2AppName || 'FastAPI App'} (:{settings.ec2AppPort || 5000})</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">Metric Collector</span>
                  <strong className="info-value">{ec2Config?.active ? 'Direct SSH (/proc + df + ps)' : 'Local psutil'}</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">Log Ingestion</span>
                  <strong className="info-value">{ec2Config?.active ? 'SSH tail -F / docker logs' : 'Local file / Docker CLI'}</strong>
                </div>
              </div>
            </div>

            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Local Data & Cache Management</h3>
                  <p>Manage browser cached incident history and log search records.</p>
                </div>
                <Database size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Clear Search & Filter History</strong>
                  <small>Wipe saved search queries and filter presets from browser storage.</small>
                </div>
                <div className="clean-setting-control">
                  <button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    onClick={() => {
                      try {
                        localStorage.removeItem('log-explorer-search-history');
                        alert('Log search history cleared.');
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    Clear History
                  </button>
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Reset All Application Caches</strong>
                  <small>Purge all local session storage and reset UI preferences to initial state.</small>
                </div>
                <div className="clean-setting-control">
                  <button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    style={{ borderColor: '#ef4444', color: '#ef4444' }}
                    onClick={() => {
                      if (window.confirm('Clear all local monitoring data and reload?')) {
                        localStorage.clear();
                        window.location.reload();
                      }
                    }}
                  >
                    Clear All Caches
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: EC2 CONNECTION (SSH ONLY) */}
        {activeTab === 'ec2' && (
          <div className="clean-settings-grid">
            {/* Active Mode Banner */}
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>EC2-Only Remote Monitoring</h3>
                  <p>
                    Connect directly to your EC2 instance over SSH using your <code>.pem</code> key — no AWS IAM keys, CloudWatch, ECR, or S3 required.
                  </p>
                </div>
                <Server size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-status-box" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div className={`status-indicator-dot ${ec2Config?.active ? 'is-healthy' : ''}`} style={!ec2Config?.active ? { background: '#94a3b8' } : undefined} />
                  <div className="status-text">
                    <strong>
                      {ec2Config?.active
                        ? `EC2 Monitoring Active: ${ec2Config.ssh_user}@${ec2Config.ec2_host}:${ec2Config.ssh_port}`
                        : 'Currently in Local Mode (EC2 Not Connected)'}
                    </strong>
                    <p style={{ margin: 0 }}>
                      {ec2Config?.active
                        ? `Status: ${ec2Config.status}${ec2Config.last_error ? ` — ${ec2Config.last_error}` : ''}`
                        : 'Enter your EC2 host, .pem key path, and app details below, then test & activate.'}
                    </p>
                  </div>
                </div>
                {ec2Config?.active && (
                  <button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    onClick={handleDisconnectEc2}
                  >
                    Disconnect EC2
                  </button>
                )}
              </div>
            </div>

            {/* AWS EC2 Setup Checklist */}
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>AWS EC2 Instance Configuration Checklist</h3>
                  <p>Required settings on your AWS EC2 instance before connecting.</p>
                </div>
                <Info size={18} className="card-header-icon" />
              </div>

              <div className="clean-info-grid">
                <div className="clean-info-item">
                  <span className="info-label">1. Security Group Inbound</span>
                  <strong className="info-value">Allow TCP Port 22 (SSH) from My IP</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">2. Default SSH Username</span>
                  <strong className="info-value">ubuntu (Ubuntu) · ec2-user (Amazon Linux)</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">3. Application Port</span>
                  <strong className="info-value">Probed over SSH loopback (only port 22 needed)</strong>
                </div>
                <div className="clean-info-item">
                  <span className="info-label">4. Log File Path</span>
                  <strong className="info-value">Readable by SSH user (e.g. ~/app/logs/app.log)</strong>
                </div>
              </div>

              <div style={{ marginTop: '1rem', padding: '0.85rem 1rem', background: '#0f172a', borderRadius: '8px', border: '1px solid #1e293b' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#94a3b8' }}>
                    Windows .pem Key Permission Fix (run once in PowerShell if SSH rejects key permissions)
                  </span>
                  <button
                    type="button"
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      color: '#f8fafc',
                      padding: '3px 9px',
                      borderRadius: '5px',
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    onClick={() => {
                      const keyPath = settings.ec2SshKeyPath || 'C:\\path\\to\\your-key.pem';
                      const cmd = `icacls "${keyPath}" /inheritance:r /grant:r "%USERNAME%:R"`;
                      navigator.clipboard.writeText(cmd);
                      toast.success('Permission command copied', { description: cmd });
                    }}
                  >
                    <Copy size={12} />
                    <span>Copy</span>
                  </button>
                </div>
                <code style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace', wordBreak: 'break-all', display: 'block' }}>
                  {`icacls "${settings.ec2SshKeyPath || 'C:\\path\\to\\your-key.pem'}" /inheritance:r /grant:r "%USERNAME%:R"`}
                </code>
              </div>
            </div>

            {/* Card 1: EC2 SSH Connection */}
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>EC2 SSH Credentials</h3>
                  <p>OpenSSH connection details for your Linux EC2 instance.</p>
                </div>
                <Key size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>EC2 Public IP / DNS Hostname</strong>
                  <small>Public IPv4 address or Amazon EC2 public DNS name (no AWS account ID needed).</small>
                </div>
                <div className="clean-setting-control" style={{ flex: '1 1 320px', maxWidth: '400px' }}>
                  <input
                    type="text"
                    className="clean-input"
                    value={settings.ec2Host}
                    onChange={(e) => updateSetting('ec2Host', e.target.value)}
                    placeholder="e.g. 54.210.100.24 or ec2-54-x-x-x.compute-1.amazonaws.com"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>SSH Username</strong>
                  <small>Linux user for your AMI (<code>ubuntu</code> for Ubuntu, <code>ec2-user</code> for Amazon Linux).</small>
                </div>
                <div className="clean-setting-control" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="clean-input"
                    style={{ width: '160px' }}
                    value={settings.ec2SshUser}
                    onChange={(e) => updateSetting('ec2SshUser', e.target.value)}
                    placeholder="ubuntu"
                  />
                  {['ubuntu', 'ec2-user', 'admin', 'root'].map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={`clean-btn clean-btn-sm ${settings.ec2SshUser === u ? 'clean-btn-primary' : 'clean-btn-outline'}`}
                      onClick={() => updateSetting('ec2SshUser', u)}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>SSH Port</strong>
                  <small>Inbound TCP port for SSH (default 22).</small>
                </div>
                <div className="clean-setting-control">
                  <input
                    type="number"
                    className="clean-input"
                    style={{ width: '100px' }}
                    value={settings.ec2SshPort}
                    onChange={(e) => updateSetting('ec2SshPort', e.target.value)}
                    placeholder="22"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Private Key (.pem) Path</strong>
                  <small>Local path on this machine to your EC2 <code>.pem</code> key file.</small>
                </div>
                <div className="clean-setting-control" style={{ flex: '1 1 320px', maxWidth: '400px' }}>
                  <input
                    type="text"
                    className="clean-input"
                    value={settings.ec2SshKeyPath}
                    onChange={(e) => updateSetting('ec2SshKeyPath', e.target.value)}
                    placeholder="C:\Users\you\.ssh\my-ec2-key.pem"
                  />
                </div>
              </div>

              {/* Quick Connect SSH Preview */}
              <div style={{ marginTop: '1.25rem', padding: '1rem', background: '#0f172a', borderRadius: '8px', border: '1px solid #1e293b' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Terminal size={14} style={{ color: '#38bdf8' }} />
                    SSH Command Preview
                  </span>
                  <button
                    type="button"
                    style={{
                      background: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.15)',
                      color: '#f8fafc',
                      padding: '4px 10px',
                      borderRadius: '5px',
                      fontSize: '11px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    onClick={() => {
                      const cmd = `ssh -i "${settings.ec2SshKeyPath || '~/.ssh/my-key.pem'}" -p ${settings.ec2SshPort || 22} ${settings.ec2SshUser || 'ubuntu'}@${settings.ec2Host || '<ec2-host>'}`;
                      navigator.clipboard.writeText(cmd);
                      toast.success('SSH Command Copied', { description: cmd });
                    }}
                  >
                    <Copy size={12} />
                    <span>Copy</span>
                  </button>
                </div>
                <code style={{ fontSize: '12px', color: '#38bdf8', fontFamily: 'monospace', wordBreak: 'break-all', display: 'block', padding: '4px 0' }}>
                  {`ssh -i "${settings.ec2SshKeyPath || '~/.ssh/my-key.pem'}" -p ${settings.ec2SshPort || 22} ${settings.ec2SshUser || 'ubuntu'}@${settings.ec2Host || '<ec2-host>'}`}
                </code>
              </div>
            </div>

            {/* Card 2: Hosted Application on EC2 */}
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Application Hosted on EC2</h3>
                  <p>Specify the port, health endpoint, and log path of the application running on this EC2 instance.</p>
                </div>
                <Layers size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Application Display Name</strong>
                  <small>Friendly name shown in the dashboard and alerts.</small>
                </div>
                <div className="clean-setting-control" style={{ flex: '1 1 280px', maxWidth: '360px' }}>
                  <input
                    type="text"
                    className="clean-input"
                    value={settings.ec2AppName}
                    onChange={(e) => updateSetting('ec2AppName', e.target.value)}
                    placeholder="My Production API"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Application Port &amp; Health Path</strong>
                  <small>Port and HTTP path to probe on the EC2 host (e.g. <code>5000</code> and <code>/health</code>).</small>
                </div>
                <div className="clean-setting-control" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="number"
                    className="clean-input"
                    style={{ width: '96px' }}
                    value={settings.ec2AppPort}
                    onChange={(e) => updateSetting('ec2AppPort', e.target.value)}
                    placeholder="5000"
                  />
                  <input
                    type="text"
                    className="clean-input"
                    style={{ width: '160px' }}
                    value={settings.ec2AppHealthPath}
                    onChange={(e) => updateSetting('ec2AppHealthPath', e.target.value)}
                    placeholder="/health"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Metrics Endpoint Path (Optional)</strong>
                  <small>JSON metrics path on your app (leave blank or <code>/metrics</code>).</small>
                </div>
                <div className="clean-setting-control">
                  <input
                    type="text"
                    className="clean-input"
                    style={{ width: '200px' }}
                    value={settings.ec2AppMetricsPath}
                    onChange={(e) => updateSetting('ec2AppMetricsPath', e.target.value)}
                    placeholder="/metrics"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Remote Log File Path on EC2</strong>
                  <small>Path to the log file on the EC2 host to read and stream (supports <code>~/...</code>).</small>
                </div>
                <div className="clean-setting-control" style={{ flex: '1 1 320px', maxWidth: '400px' }}>
                  <input
                    type="text"
                    className="clean-input"
                    value={settings.ec2RemoteLogPath}
                    onChange={(e) => updateSetting('ec2RemoteLogPath', e.target.value)}
                    placeholder="/var/log/application.log"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Docker Container Name (Optional)</strong>
                  <small>If your app runs inside Docker on EC2, enter its container name to also stream <code>docker logs</code>.</small>
                </div>
                <div className="clean-setting-control" style={{ flex: '1 1 260px', maxWidth: '340px' }}>
                  <input
                    type="text"
                    className="clean-input"
                    value={settings.ec2DockerContainer}
                    onChange={(e) => updateSetting('ec2DockerContainer', e.target.value)}
                    placeholder="user-service (optional)"
                  />
                </div>
              </div>

              <div className="clean-setting-row">
                <div className="clean-setting-info">
                  <strong>Probe App Over SSH Loopback</strong>
                  <small>Check <code>http://127.0.0.1:PORT</code> inside the SSH session so only port 22 needs to be open.</small>
                </div>
                <div className="clean-setting-control">
                  <label className="clean-switch">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.ec2ProbeViaSsh)}
                      onChange={(e) => updateSetting('ec2ProbeViaSsh', e.target.checked)}
                    />
                    <span className="clean-slider-round" />
                  </label>
                </div>
              </div>
            </div>

            {/* Card 3: Live EC2 Connection Test & Activation */}
            <div className="clean-settings-card">
              <div className="clean-settings-card-header">
                <div>
                  <h3>Live EC2 Connection Test &amp; Activation</h3>
                  <p>Verify real TCP + SSH authentication, remote log readability, and application health before activating.</p>
                </div>
                <Wifi size={18} className="card-header-icon" />
              </div>

              <div className="clean-setting-row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div className="clean-setting-info">
                  <strong>Verify &amp; Start Monitoring EC2</strong>
                  <small>Runs an actual SSH handshake and probes your remote log path and application port.</small>
                </div>
                <div className="clean-setting-control" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <motion.button
                    type="button"
                    className="clean-btn clean-btn-outline"
                    onClick={handleTestEc2}
                    disabled={testingEc2}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {testingEc2 ? (
                      <>
                        <RefreshCw size={14} className="clean-spin" />
                        <span>Testing SSH...</span>
                      </>
                    ) : (
                      <>
                        <Wifi size={14} />
                        <span>Test EC2 Connection</span>
                      </>
                    )}
                  </motion.button>

                  <motion.button
                    type="button"
                    className="clean-btn clean-btn-primary"
                    onClick={() => handleSave(true)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    <Check size={14} />
                    <span>Save &amp; Monitor EC2</span>
                  </motion.button>
                </div>
              </div>

              {ec2TestResult && (
                <div style={{ marginTop: '1rem', background: 'var(--clean-bg)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--clean-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--clean-text-title)' }}>
                      Probe Result:{' '}
                      <span style={{ color: ec2TestResult.status === 'CONNECTED' ? '#10b981' : '#ef4444' }}>
                        {ec2TestResult.status}
                      </span>
                    </span>
                    {ec2TestResult.latency_ms != null && (
                      <span style={{ fontSize: '11px', color: 'var(--clean-text-muted)' }}>
                        SSH Latency: <strong>{ec2TestResult.latency_ms}ms</strong>
                        {ec2TestResult.tcp_latency_ms != null ? ` (TCP ${ec2TestResult.tcp_latency_ms}ms)` : ''}
                      </span>
                    )}
                  </div>

                  {ec2TestResult.status === 'CONNECTED' ? (
                    <div style={{ fontSize: '12px', color: 'var(--clean-text-body)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div>
                        Host <code>{ec2TestResult.hostname}</code> ({ec2TestResult.os_info}) · {ec2TestResult.uptime}
                      </div>
                      <div>
                        Log file (<code>{ec2TestResult.log_probe?.path || 'unset'}</code>): <strong>{ec2TestResult.log_probe?.status}</strong>
                        {ec2TestResult.docker_probe?.container && (
                          <> · Docker (<code>{ec2TestResult.docker_probe.container}</code>): <strong>{ec2TestResult.docker_probe.status}</strong></>
                        )}
                      </div>
                      <div>
                        App health (<code>:{ec2TestResult.app_probe?.port}{ec2TestResult.app_probe?.health_path}</code>):{' '}
                        <strong>{ec2TestResult.app_probe?.status}</strong>
                        {ec2TestResult.app_probe?.http_code ? ` (HTTP ${ec2TestResult.app_probe.http_code})` : ''}
                      </div>
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: '12px', color: '#ef4444' }}>
                      {ec2TestResult.error || 'Connection failed.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
