import React from 'react';
import { motion } from 'framer-motion';
import BrandMark from './BrandMark';

const TABS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
      </svg>
    ),
  },
  {
    id: 'interview',
    label: 'Interview',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    id: 'profile',
    label: 'Profile',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
  },
];

function getInitials(name) {
  if (!name) return 'U';
  return name
    .split(' ')
    .map((x) => x[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function Sidebar({ activeTab, setActiveTab, currentUser, onLogout, isIncomplete }) {
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sidebar-glass" aria-label="Main navigation">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px', marginBottom: 28 }}>
          <BrandMark size={38} />
          <div style={{ minWidth: 0 }}>
            <div className="gradient-text" style={{ fontSize: '1.12rem', fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.15 }}>
              ProveYours
            </div>
            <div className="eyebrow" style={{ fontSize: '0.62rem', marginTop: 2 }}>
              Proof of Skill
            </div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`nav-item${isActive ? ' active' : ''}`}
                onClick={() => setActiveTab(t.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebarActivePill"
                    className="nav-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{t.icon}</span>
                <span>{t.label}</span>
                {t.id === 'profile' && isIncomplete && (
                  <span
                    style={{
                      marginLeft: 'auto',
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'var(--warning)',
                    }}
                    title="Profile incomplete"
                    aria-label="Profile incomplete"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid var(--divider)', paddingTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 6px' }}>
            <div className="avatar" style={{ width: 36, height: 36, fontSize: '0.82rem' }}>
              {getInitials(currentUser.name)}
            </div>
            <div style={{ minWidth: 0, overflow: 'hidden' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser.name}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-subtle)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {currentUser.email}
              </div>
            </div>
          </div>
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            className="btn btn-ghost btn-sm"
            style={{ width: '100%', color: 'var(--danger)', borderColor: 'var(--danger-border)', background: 'var(--danger-bg)' }}
            onClick={onLogout}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Sign Out</span>
          </motion.button>
        </div>
      </aside>

      {/* Mobile floating frosted bottom pill navigation (District inspired) */}
      <nav className="mobile-nav-wrap" aria-label="Mobile navigation">
        <div className="mobile-nav-pill">
          {TABS.map((t) => {
            const isActive = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`mobile-nav-btn${isActive ? ' active' : ''}`}
                onClick={() => setActiveTab(t.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobileActivePill"
                    className="mobile-nav-pill-bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
