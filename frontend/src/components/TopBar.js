import React from 'react';
import BrandMark from './BrandMark';
import HealthPill from './HealthPill';
import ThemeToggle from './ThemeToggle';

const TITLES = {
  dashboard: 'Dashboard',
  interview: 'Mock Interview',
  profile: 'Profile',
  analytics: 'Analytics',
};

export default function TopBar({ activeTab, apiUrl, theme, onToggleTheme, onLogout }) {
  return (
    <header className="topbar-glass">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <span className="mobile-only" style={{ alignItems: 'center' }}>
          <BrandMark size={32} />
        </span>
        <span
          style={{
            fontSize: '1rem',
            fontWeight: 700,
            color: 'var(--ink-primary)',
            letterSpacing: '-0.015em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {TITLES[activeTab] || 'ProveYours'}
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <HealthPill apiUrl={apiUrl} />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        <button
          type="button"
          className="btn btn-ghost btn-sm mobile-only"
          style={{
            height: 36,
            padding: '0 10px',
            color: 'var(--danger)',
            borderColor: 'var(--danger-border)',
            background: 'var(--danger-bg)',
          }}
          onClick={onLogout}
          aria-label="Sign out"
          title="Sign out"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    </header>
  );
}
