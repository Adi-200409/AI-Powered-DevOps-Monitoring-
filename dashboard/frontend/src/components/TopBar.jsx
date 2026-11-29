import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Menu,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Zap,
  Server,
  Activity
} from 'lucide-react';

export default function TopBar({
  pageTitle,
  activeNavTab = 'overview',
  onNavigate,
  isRefreshing,
  onRefresh,
  onSimulate,
  backendConnected = false,
  lastUpdated,
  activeAlertCount = 0,
  theme = 'light',
  onToggleTheme,
  onToggleSidebar
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const updatedAt = lastUpdated instanceof Date && !Number.isNaN(lastUpdated.getTime())
    ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'Live';

  const handleSimulateClick = (type = 'db_error') => {
    onSimulate?.(type);
    toast.warning('Fault Simulation Injected', {
      description: 'Simulating PostgreSQL connection drop. Telemetry daemon analyzing...'
    });
  };

  const handleRefreshClick = () => {
    onRefresh?.();
    toast.success('Telemetry Refreshed', {
      description: 'Synchronized live cluster metrics and incident state.'
    });
  };

  const navPages = [
    { id: 'overview', title: 'Overview Dashboard' },
    { id: 'monitoring', title: 'Live Metrics' },
    { id: 'logs', title: 'Log Explorer' },
    { id: 'services', title: 'Services & Apps' },
    { id: 'ai', title: 'AI Troubleshooter', badge: 'AI Copilot' },
    { id: 'incidents', title: 'Incident Registry' },
    { id: 'alerts', title: 'Alerts & Slack' },
    { id: 'cicd', title: 'CI/CD Pipelines' },
    { id: 'reporting', title: 'Reports & SLAs' },
    { id: 'settings', title: 'System Settings' }
  ];

  return (
    <header className="modern-topbar">
      {/* Left TopBar: Mobile Menu Toggle & Breadcrumbs */}
      <div className="modern-topbar-left">
        {onToggleSidebar && (
          <button
            type="button"
            className="ds-btn-icon modern-mobile-toggle"
            onClick={onToggleSidebar}
            aria-label="Toggle navigation"
            style={{ display: 'none' }}
          >
            <Menu size={17} />
          </button>
        )}

        <div className="modern-breadcrumb">
          <span className="modern-breadcrumb-env" title="Target Infrastructure">
            <span className="ds-live-pulse" />
            <span>AWS EC2 Cluster</span>
          </span>
          <span className="modern-breadcrumb-sep">/</span>
          
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="ds-btn ds-btn-ghost ds-btn-sm"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              style={{ fontWeight: 600, fontSize: '13px', padding: '0.25rem 0.5rem', gap: '0.35rem' }}
            >
              <span>{pageTitle || 'Overview Dashboard'}</span>
              <ChevronDown size={13} style={{ opacity: 0.7, transform: dropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <>
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 40 }}
                    onClick={() => setDropdownOpen(false)}
                  />
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.12 }}
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      width: '240px',
                      maxHeight: '380px',
                      overflowY: 'auto',
                      backgroundColor: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-default)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: 'var(--shadow-dropdown)',
                      padding: '4px',
                      zIndex: 50
                    }}
                  >
                    {navPages.map((page) => (
                      <button
                        key={page.id}
                        type="button"
                        className={`modern-nav-btn ${activeNavTab === page.id ? 'is-active' : ''}`}
                        onClick={() => {
                          onNavigate?.(page.id);
                          setDropdownOpen(false);
                        }}
                        style={{ padding: '0.45rem 0.65rem', fontSize: '12.5px' }}
                      >
                        <span>{page.title}</span>
                        {page.badge && (
                          <span className="ds-badge ds-badge-purple ds-badge-sm" style={{ marginLeft: 'auto', fontSize: '10px' }}>
                            {page.badge}
                          </span>
                        )}
                      </button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Right TopBar Actions: Telemetry Connection, Simulator, Refresh, Theme */}
      <div className="modern-topbar-right">
        {/* Quick shortcut to AI Troubleshooter */}
        <motion.button
          type="button"
          className={`ds-btn ds-btn-sm ${activeNavTab === 'ai' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          onClick={() => onNavigate?.('ai')}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          title="Open AI Diagnostic Copilot"
        >
          <Sparkles size={13} color={activeNavTab === 'ai' ? '#ffffff' : 'var(--color-purple)'} />
          <span>AI Troubleshooter</span>
        </motion.button>

        {/* Quick shortcut to Alerts */}
        <motion.button
          type="button"
          className={`ds-btn ds-btn-sm ${activeNavTab === 'alerts' ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
          onClick={() => onNavigate?.('alerts')}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          title="Open Live Incident Alerts"
        >
          <Bell size={13} />
          <span>Alerts</span>
          {activeAlertCount > 0 && (
            <span className="ds-badge ds-badge-danger" style={{ padding: '0 5px', fontSize: '10px', height: '16px' }}>
              {activeAlertCount}
            </span>
          )}
        </motion.button>

        {/* Backend Connectivity Status Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 9px',
            borderRadius: 'var(--radius-full)',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            fontSize: '11.5px',
            fontWeight: 500
          }}
          title={`Last update: ${updatedAt}`}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: backendConnected ? 'var(--color-success)' : 'var(--color-danger)'
            }}
          />
          <span style={{ color: backendConnected ? 'var(--color-success-text)' : 'var(--color-danger-text)' }}>
            {backendConnected ? 'Cluster Connected' : 'Connecting'}
          </span>
          <span style={{ color: 'var(--text-faint)', fontSize: '10.5px', fontFamily: 'var(--font-mono)' }}>
            {updatedAt}
          </span>
        </div>

        {/* Fault Simulator Trigger */}
        <motion.button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={() => handleSimulateClick('db_error')}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          title="Simulate PostgreSQL DB Connection Failure"
          style={{ color: 'var(--color-warning-text)' }}
        >
          <Zap size={13} color="var(--color-warning)" />
          <span>Inject Fault</span>
        </motion.button>

        {/* Telemetry Manual Refresh */}
        <motion.button
          type="button"
          className="ds-btn-icon"
          onClick={handleRefreshClick}
          disabled={isRefreshing}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          title="Synchronize Live Telemetry"
        >
          <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
        </motion.button>
      </div>
    </header>
  );
}
