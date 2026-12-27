import React, { useEffect, useState, useCallback, useRef } from 'react';

const STATUS_META = {
  online: {
    color: 'var(--success)',
    bg: 'var(--success-bg)',
    border: 'var(--success-border)',
    label: 'API Online',
    shortLabel: 'Online',
  },
  waking: {
    color: 'var(--warning)',
    bg: 'var(--warning-bg)',
    border: 'var(--warning-border)',
    label: 'Server Waking…',
    shortLabel: 'Waking',
  },
  offline: {
    color: 'var(--danger)',
    bg: 'var(--danger-bg)',
    border: 'var(--danger-border)',
    label: 'API Offline',
    shortLabel: 'Offline',
  },
};

export default function HealthPill({ apiUrl }) {
  const [status, setStatus] = useState('waking');
  const mountedRef = useRef(true);

  const checkHealth = useCallback(async () => {
    const controller = new AbortController();
    const wakingTimer = setTimeout(() => {
      if (mountedRef.current) setStatus('waking');
    }, 2200);
    const timeoutTimer = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(`${apiUrl}/api/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      setStatus(res.ok ? 'online' : 'offline');
    } catch {
      if (!mountedRef.current) return;
      setStatus('offline');
    } finally {
      clearTimeout(wakingTimer);
      clearTimeout(timeoutTimer);
    }
  }, [apiUrl]);

  useEffect(() => {
    mountedRef.current = true;
    checkHealth();
    const interval = setInterval(checkHealth, 45000);
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [checkHealth]);

  const meta = STATUS_META[status];

  return (
    <button
      type="button"
      onClick={checkHealth}
      className="health-pill"
      style={{
        background: meta.bg,
        borderColor: meta.border,
        color: meta.color,
      }}
      title="Backend health status (GET /api/health) — click to re-check"
      aria-label={`Backend status: ${meta.label}. Click to re-check.`}
    >
      <span
        className="health-dot"
        style={{
          background: meta.color,
          boxShadow: status === 'online' ? `0 0 0 3px ${meta.bg}` : 'none',
        }}
        aria-hidden="true"
      />
      <span className="health-label-full">{meta.label}</span>
      <span className="health-label-short">{meta.shortLabel}</span>
    </button>
  );
}
