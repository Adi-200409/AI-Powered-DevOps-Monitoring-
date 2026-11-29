import React, { useState } from 'react';
import './clean-theme.css';
import './modern-saas.css';
import { Toaster } from 'sonner';
import { useDevOpsData } from './hooks/useDevOpsData';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import OverviewPage from './components/OverviewPage';
import OperationsPage from './components/OperationsPage';
import { AlertTriangle, RefreshCw } from 'lucide-react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('DevOps Dashboard ErrorBoundary caught an exception:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ds-card" style={{ margin: '2rem', padding: '2rem', border: '1px solid var(--color-danger-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1rem' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--color-danger-bg)',
              color: 'var(--color-danger)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <AlertTriangle size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, color: 'var(--color-danger)', fontSize: '1.2rem', fontWeight: 600 }}>
                View Render Exception Caught
              </h2>
              <p style={{ margin: '0.25rem 0 0 0', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                An unexpected runtime error occurred while rendering this view. Your monitoring daemon and cluster connection remain intact.
              </p>
            </div>
          </div>

          <pre className="ds-pre" style={{ color: 'var(--color-danger-text)', background: 'var(--color-danger-bg)' }}>
            {this.state.error?.toString() || 'Unknown runtime error'}
          </pre>

          <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem' }}>
            <button
              type="button"
              className="ds-btn ds-btn-primary"
              onClick={() => {
                this.setState({ hasError: false, error: null });
                this.props.onReset?.();
              }}
            >
              Reset to Overview Dashboard
            </button>
            <button
              type="button"
              className="ds-btn ds-btn-secondary"
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              Retry Loading View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeNavTab, setActiveNavTab] = useState('overview');
  const [theme, setTheme] = useState('light');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  const {
    systemStatus,
    metrics,
    metricsHistory,
    metricsHistoryError,
    logs,
    incidents,
    errorIntelligence,
    deployments,
    selectedIncidentId,
    setSelectedIncidentId,
    activeIncident,
    backendConnected,
    endpointStatus,
    isRefreshing,
    lastUpdated,
    pollInterval,
    setPollInterval,
    cpuHistory,
    memoryHistory,
    fetchData,
    remediateIncident,
    triggerSimulation
  } = useDevOpsData();

  const handleNavigate = (tab) => {
    const target = (tab === 'notifications' || tab === 'notification')
      ? 'alerts'
      : (tab === 'dashboard' ? 'overview' : (tab === 'metrics' ? 'monitoring' : tab));
    setActiveNavTab(target);
    setSidebarOpen(false);
  };

  const handleSimulate = (type = 'db_error') => {
    triggerSimulation(type);
    handleNavigate('incidents');
  };

  const pageTitles = {
    overview: 'Overview Dashboard',
    dashboard: 'Overview Dashboard',
    monitoring: 'Live Metrics & Telemetry',
    metrics: 'Live Metrics & Telemetry',
    logs: 'Log Explorer & Streams',
    services: 'Services & Applications',
    ai: 'AI Diagnostic Troubleshooter',
    incidents: 'Incident Registry & Triage',
    alerts: 'Alerts & Slack Notifications',
    notifications: 'Alerts & Slack Notifications',
    cicd: 'CI/CD Pipelines & Jenkins',
    reporting: 'Reports, SLAs & Analytics',
    settings: 'System & Telemetry Settings'
  };

  const criticalIncidentCount = incidents.filter(
    (i) => (i?.level || '').toUpperCase() === 'CRITICAL'
  ).length;

  return (
    <div className="modern-app-container" data-theme={theme}>
      <Sidebar
        activeTab={activeNavTab}
        onSelectTab={handleNavigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeAlertCount={criticalIncidentCount || incidents.length}
        systemStatus={systemStatus}
        backendConnected={backendConnected}
      />

      <Toaster position="top-right" richColors theme={theme} closeButton />

      <main className="modern-main-content">
        <TopBar
          pageTitle={pageTitles[activeNavTab] || 'DevOps Operations'}
          activeNavTab={activeNavTab}
          onNavigate={handleNavigate}
          isRefreshing={isRefreshing}
          onRefresh={fetchData}
          onSimulate={handleSimulate}
          backendConnected={backendConnected}
          lastUpdated={lastUpdated}
          activeAlertCount={criticalIncidentCount || incidents.length}
          theme={theme}
          onToggleTheme={toggleTheme}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        />

        <div className="modern-page-body">
          <ErrorBoundary key={activeNavTab} onReset={() => handleNavigate('overview')}>
            {activeNavTab === 'overview' || activeNavTab === 'dashboard' ? (
              <OverviewPage
                systemStatus={systemStatus}
                metrics={metrics}
                metricsHistory={metricsHistory}
                incidents={incidents}
                backendConnected={backendConnected}
                isRefreshing={isRefreshing}
                onRefresh={fetchData}
                onSimulate={handleSimulate}
                onNavigate={handleNavigate}
                theme={theme}
                onToggleTheme={toggleTheme}
              />
            ) : (
              <OperationsPage
                activeTab={activeNavTab}
                onNavigate={handleNavigate}
                onSimulate={handleSimulate}
                theme={theme}
                onToggleTheme={toggleTheme}
                systemStatus={systemStatus}
                metrics={metrics}
                metricsHistory={metricsHistory}
                metricsHistoryError={metricsHistoryError}
                backendConnected={backendConnected}
                endpointStatus={endpointStatus}
                hasMetricHistory={cpuHistory.length > 0}
                logs={logs}
                incidents={incidents}
                errorIntelligence={errorIntelligence}
                deployments={deployments}
                selectedIncidentId={selectedIncidentId}
                activeIncident={activeIncident}
                onSelectIncident={setSelectedIncidentId}
                isRefreshing={isRefreshing}
                onRefresh={fetchData}
                remediateIncident={remediateIncident}
                pollInterval={pollInterval}
                setPollInterval={setPollInterval}
              />
            )}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
