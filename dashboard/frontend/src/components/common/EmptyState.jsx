import React from 'react';
import { motion } from 'framer-motion';

export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
  style = {}
}) {
  return (
    <div className={`ds-empty-state ${className}`} style={style}>
      {Icon && (
        <div className="ds-empty-icon">
          <Icon size={24} strokeWidth={1.75} />
        </div>
      )}
      {title && <h3 className="ds-empty-title">{title}</h3>}
      {description && <p className="ds-empty-desc">{description}</p>}
      {actionLabel && typeof onAction === 'function' && (
        <motion.button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={onAction}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
        >
          {actionLabel}
        </motion.button>
      )}
    </div>
  );
}
