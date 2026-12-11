import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Server,
  BarChart3,
  FileText,
  Bell,
  Settings,
  Activity,
  Sun,
  Moon,
  Sparkles,
  ShieldAlert,
  LineChart,
  X
} from 'lucide-react';

export default function Sidebar({
  activeTab = 'overview',
  onSelectTab,
  theme = 'light',
  onToggleTheme,
  isOpen = false,
  onClose,
  activeAlertCount = 0,
  systemStatus,
  metrics,
  ec2Config,
  backendConnected = false
}) {
  const isDashboard = activeTab === 'overview' || activeTab === 'dashboard';

  const userAppHealthy = systemStatus?.status === 'UP' || systemStatus?.status === 'healthy';
  const dbHealthy = systemStatus?.dependencies?.postgresql?.status === 'UP' || systemStatus?.details?.database === 'healthy';

  const navGroups = [
    {
      label: 'Observability',
      items: [
        { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, active: isDashboard },
        { id: 'monitoring', label: 'Live Metrics', icon: BarChart3, active: activeTab === 'monitoring' || activeTab === 'metrics' },
        { id: 'logs', label: 'Log Explorer', icon: FileText, active: activeTab === 'logs' },
        { id: 'services', label: 'Services & Apps', icon: Server, active: activeTab === 'services' }
      ]
    },
    {
      label: 'Incident Intelligence',
      items: [
        { id: 'copilot', label: 'SRE Copilot', icon: Sparkles, active: activeTab === 'copilot', badge: 'AI Copilot', badgeType: 'ai' },
        { id: 'incidents', label: 'Incident Registry', icon: ShieldAlert, active: activeTab === 'incidents', badge: activeAlertCount > 0 ? `${activeAlertCount}` : null, badgeType: 'alert' }
      ]
    },
    {
      label: 'Analytics & Config',
      items: [
        { id: 'reporting', label: 'Reports & SLAs', icon: LineChart, active: activeTab === 'reporting' },
        { id: 'settings', label: 'System Settings', icon: Settings, active: activeTab === 'settings' }
      ]
    }
  ];

  const ec2Connected = Boolean(metrics?.ec2?.connected || ec2Config?.status === 'CONNECTED');
  const activeServices = ec2Config?.active
    ? [
        { name: ec2Config.ec2_host || 'ec2-host', port: String(ec2Config.ssh_port || 22), status: ec2Connected ? 'Connected' : 'Pending', isUp: ec2Connected },
        { name: ec2Config.app_name || 'ec2-app', port: String(ec2Config.app_port || 5000), status: userAppHealthy ? 'Healthy' : 'Down', isUp: userAppHealthy },
        { name: 'devops-dashboard', port: '5050', status: backendConnected ? 'Healthy' : 'Connecting', isUp: backendConnected }
      ]
    : [
        { name: 'user-service', port: '5000', status: userAppHealthy ? 'Healthy' : 'Degraded', isUp: userAppHealthy },
        { name: 'devops-postgres', port: '5432', status: dbHealthy ? 'Healthy' : 'Standby', isUp: dbHealthy },
        { name: 'devops-dashboard', port: '5050', status: backendConnected ? 'Healthy' : 'Connecting', isUp: backendConnected }
      ];

  return (
    <>
      {/* Mobile Backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="modern-sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              backdropFilter: 'blur(4px)',
              zIndex: 45
            }}
          />
        )}
      </AnimatePresence>

      <aside className={`modern-sidebar ${isOpen ? 'is-mobile-open' : ''}`}>
        {/* Brand Header */}
        <div className="modern-brand">
          <div className="modern-brand-info">
            <div className="modern-brand-icon">
              <Activity size={18} strokeWidth={2.5} />
            </div>
            <div>
              <div className="modern-brand-title">DevOps Monitor</div>
              <div className="modern-brand-tagline">Telemetry & RCA</div>
            </div>
          </div>
          
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {/* Close button on mobile */}
            {onClose && (
              <button
                type="button"
                className="ds-btn-icon modern-mobile-close"
                onClick={onClose}
                aria-label="Close Navigation"
                style={{ display: 'none' }}
              >
                <X size={16} />
              </button>
            )}

            {/* Theme Toggle */}
            <motion.button
              type="button"
              className="ds-btn-icon"
              onClick={onToggleTheme}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            >
              {theme === 'light' ? <Sun size={15} /> : <Moon size={15} />}
            </motion.button>
          </div>
        </div>

        {/* Navigation Menu Groups */}
        <nav className="modern-nav-scroll">
          {navGroups.map((group) => (
            <div key={group.label} className="modern-nav-group">
              <div className="modern-nav-group-label">{group.label}</div>
              <div className="modern-nav-items">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      className={`modern-nav-btn ${item.active ? 'is-active' : ''}`}
                      onClick={() => onSelectTab?.(item.id)}
                      whileHover={{ x: 2 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.12 }}
                    >
                      <Icon size={16} strokeWidth={item.active ? 2.2 : 1.75} />
                      <span>{item.label}</span>
                      {item.badge && (
                        <span className={`modern-nav-badge ${item.badgeType === 'ai' ? 'badge-ai' : item.badgeType === 'alert' ? 'badge-alert' : ''}`}>
                          {item.badge}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar Footer with Live Active Service Status */}
        <div className="modern-sidebar-footer">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-faint)' }}>
              Active Cluster Services
            </span>
            <span className="ds-live-pulse" title="Telemetry collector active" />
          </div>

          <div className="modern-service-health-grid">
            {activeServices.map((srv) => (
              <div key={srv.name} className="modern-service-health-row">
                <span className="modern-service-health-name">
                  <span style={{
                    width: '5px',
                    height: '5px',
                    borderRadius: '50%',
                    backgroundColor: srv.isUp ? 'var(--color-success)' : 'var(--color-warning)'
                  }} />
                  <span>{srv.name}</span>
                  <span className="ds-code" style={{ fontSize: '10px', padding: '0 3px' }}>:{srv.port}</span>
                </span>
                <span style={{
                  color: srv.isUp ? 'var(--color-success)' : 'var(--color-warning)',
                  fontWeight: 500,
                  fontSize: '11px'
                }}>
                  {srv.status}
                </span>
              </div>
            ))}
          </div>

          <div style={{ fontSize: '10.5px', color: 'var(--text-faint)', textAlign: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)' }}>
            Enterprise Observability v2.4
          </div>
        </div>
      </aside>
    </>
  );
}
