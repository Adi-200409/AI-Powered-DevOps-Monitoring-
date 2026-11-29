import React from 'react';

export function Skeleton({ className = '', style = {}, width, height, rounded = 'var(--radius-sm)' }) {
  return (
    <div
      className={`ds-skeleton ${className}`}
      style={{
        width: width || '100%',
        height: height || '1rem',
        borderRadius: rounded,
        ...style
      }}
    />
  );
}

export function MetricSkeleton() {
  return (
    <div className="ds-kpi-card" style={{ cursor: 'default' }}>
      <div className="ds-kpi-header">
        <Skeleton width="40%" height="12px" />
        <Skeleton width="32px" height="32px" rounded="var(--radius-sm)" />
      </div>
      <Skeleton width="60%" height="28px" style={{ margin: '0.25rem 0' }} />
      <Skeleton width="50%" height="10px" />
    </div>
  );
}

export function TableRowSkeleton({ columns = 5 }) {
  return (
    <tr>
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} style={{ padding: '0.85rem 1rem' }}>
          <Skeleton width={i === 0 ? '50px' : i === 1 ? '80%' : '60%'} height="14px" />
        </td>
      ))}
    </tr>
  );
}
