import React from 'react';
import { motion } from 'framer-motion';

function getVerdictMeta(raw) {
  const k = (raw || '').toLowerCase().replace(/\s+/g, '_');

  if (k === 'supported') {
    return {
      label: 'Supported',
      color: 'var(--success)',
      bg: 'var(--success-bg)',
      border: 'var(--success-border)',
      icon: (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ),
    };
  }

  if (k === 'partial') {
    return {
      label: 'Partial',
      color: 'var(--info)',
      bg: 'var(--info-bg)',
      border: 'var(--info-border)',
      icon: (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" stroke="none" />
        </svg>
      ),
    };
  }

  if (k === 'contradicted') {
    return {
      label: 'Contradicted',
      color: 'var(--danger)',
      bg: 'var(--danger-bg)',
      border: 'var(--danger-border)',
      icon: (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      ),
    };
  }

  if (k === 'not_found') {
    return {
      label: 'Not found',
      color: 'var(--warning)',
      bg: 'var(--warning-bg)',
      border: 'var(--warning-border)',
      icon: (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="8.5" y1="11" x2="13.5" y2="11" />
        </svg>
      ),
    };
  }

  return {
    label: k === 'unverifiable' ? 'Unverifiable' : 'Unverified',
    color: 'var(--neutral)',
    bg: 'var(--neutral-bg)',
    border: 'var(--neutral-border)',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    ),
  };
}

export default function VerdictChip({ verdict, animatePop = true }) {
  const meta = getVerdictMeta(verdict);

  return (
    <motion.span
      className="verdict-chip"
      initial={animatePop ? { scale: 0.78, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      style={{
        color: meta.color,
        background: meta.bg,
        borderColor: meta.border,
      }}
    >
      {meta.icon}
      <span>{meta.label}</span>
    </motion.span>
  );
}
