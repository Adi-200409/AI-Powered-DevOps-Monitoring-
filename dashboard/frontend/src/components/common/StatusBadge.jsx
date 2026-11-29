import React from 'react';

export default function StatusBadge({ status, label, pulse = false, size = 'md' }) {
  const norm = String(status || 'unknown').toLowerCase();
  
  let badgeClass = 'ds-badge-neutral';
  if (norm === 'healthy' || norm === 'up' || norm === 'ok' || norm === 'active' || norm === 'delivered' || norm === 'success') {
    badgeClass = 'ds-badge-success';
  } else if (norm === 'warning' || norm === 'degraded' || norm === 'warn' || norm === 'reconnecting') {
    badgeClass = 'ds-badge-warning';
  } else if (norm === 'critical' || norm === 'down' || norm === 'error' || norm === 'failed') {
    badgeClass = 'ds-badge-danger';
  } else if (norm === 'ai' || norm === 'triage' || norm === 'copilot') {
    badgeClass = 'ds-badge-purple';
  }

  const rawLabel = label || norm;
  const displayLabel = String(rawLabel).charAt(0).toUpperCase() + String(rawLabel).slice(1).toLowerCase();

  return (
    <span className={`ds-badge ${badgeClass} ${size === 'sm' ? 'ds-badge-sm' : ''}`} title={displayLabel}>
      {pulse ? <span className="ds-live-pulse" /> : <span className="ds-badge-dot" />}
      <span>{displayLabel}</span>
    </span>
  );
}
