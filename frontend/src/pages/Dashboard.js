import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import AnimatedCounter from '../components/AnimatedCounter';
import VerdictChip from '../components/VerdictChip';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 360, damping: 28 },
  },
};

export default function Dashboard({ apiUrl, currentUser, setCurrentUser, setActiveTab, onLogout }) {
  const [resumeFile, setResumeFile] = useState(null);
  const [githubUsername, setGithubUsername] = useState(currentUser.latest_audit?.github_username || '');
  const [isOwnGithub, setIsOwnGithub] = useState(currentUser.latest_audit?.is_own_github || false);
  const [expandedClaim, setExpandedClaim] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const isIncomplete = !currentUser.phone || !currentUser.college || !currentUser.job_preference;

  const handleResume = async (e) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    setResumeFile(file.name);
    setIsParsing(true);
    setUploadError('');

    const fd = new FormData();
    fd.append('file', file);
    if (githubUsername.trim()) fd.append('github_username', githubUsername.trim());
    fd.append('is_own_github', isOwnGithub ? 'true' : 'false');
    const token = localStorage.getItem('proveyours_token');

    try {
      const res = await fetch(`${apiUrl}/api/upload_resume`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok && data.blueprint) {
        setCurrentUser((prev) => ({
          ...prev,
          blueprint: data.blueprint,
          latest_audit: {
            audit_id: data.audit_id,
            score: data.score,
            summary: data.summary,
            github_username: data.github_username,
            is_own_github: data.is_own_github,
            github_status: data.github_status,
            github_warning: data.github_warning,
            claims: data.claims || [],
            evidence: data.evidence || [],
            audits: data.audits || [],
            interview_plan: data.interview_plan || [],
          },
        }));
      } else {
        setUploadError(data.detail || 'Failed to process resume');
      }
    } catch {
      setUploadError('Network error uploading resume.');
    } finally {
      setIsParsing(false);
      e.target.value = '';
    }
  };

  const audit = currentUser.latest_audit;
  const evById = {};
  (audit?.evidence || []).forEach((ev) => {
    evById[ev.id] = ev;
  });

  const isVerifiedAudit = Boolean(audit && audit.github_status === 'verified' && typeof audit.score === 'number');
  const firstName = (currentUser.name || 'User').split(' ')[0];
  const initials = (currentUser.name || 'U')
    .split(' ')
    .map((x) => x[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const stats = [
    {
      label: 'Interviews Completed',
      content: <AnimatedCounter value={currentUser.reports?.length || 0} />,
      isNumeric: true,
      color: 'var(--accent)',
      bg: 'var(--accent-soft)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      label: 'Profile Status',
      content: isIncomplete ? 'Incomplete' : 'Complete',
      isNumeric: false,
      color: isIncomplete ? 'var(--warning)' : 'var(--success)',
      bg: isIncomplete ? 'var(--warning-bg)' : 'var(--success-bg)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      label: 'Audit Score',
      content: isVerifiedAudit ? (
        <AnimatedCounter value={audit.score} suffix="% Match" />
      ) : audit ? (
        'Unverified'
      ) : currentUser.blueprint ? (
        'Uploaded'
      ) : (
        'Pending'
      ),
      isNumeric: isVerifiedAudit,
      color: isVerifiedAudit ? 'var(--info)' : 'var(--warning)',
      bg: isVerifiedAudit ? 'var(--info-bg)' : 'var(--warning-bg)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
    },
    {
      label: 'Account Status',
      content: 'Active',
      isNumeric: false,
      color: 'var(--purple)',
      bg: 'var(--purple-bg)',
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      ),
    },
  ];

  return (
    <div className="page-scroll">
      <motion.div
        className="page-container"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {/* Header */}
        <motion.div variants={itemVariants} style={{ marginBottom: 24 }}>
          <div className="eyebrow" style={{ marginBottom: 6 }}>Welcome back</div>
          <h1 style={{ fontSize: 'clamp(1.65rem, 3vw, 2.2rem)', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.2 }}>
            {firstName}, <span className="gradient-text">ready to level up?</span>
          </h1>
        </motion.div>

        {/* Incomplete Profile Banner */}
        {isIncomplete && (
          <motion.div
            variants={itemVariants}
            className="alert-banner alert-warning"
            style={{ marginBottom: 22, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, padding: '14px 18px', borderRadius: 'var(--radius-md)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 220 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-hidden="true">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Complete your profile</div>
                <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>Add your college and job preferences to personalize your mock interviews.</div>
              </div>
            </div>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              className="btn btn-primary btn-sm"
              onClick={() => setActiveTab('profile')}
            >
              Complete Profile →
            </motion.button>
          </motion.div>
        )}

        {/* Stats Grid (District inspired icon-top tiles) */}
        <motion.div variants={itemVariants} className="stats-grid">
          {stats.map((s) => (
            <motion.div
              key={s.label}
              className="glass-card stat-tile"
              whileHover={{ y: -4, boxShadow: 'var(--shadow-card-hover)' }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            >
              <div className="stat-icon-badge" style={{ color: s.color, background: s.bg }}>
                {s.icon}
              </div>
              <div>
                <div
                  style={{
                    fontSize: 'clamp(1.25rem, 2vw, 1.55rem)',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    fontFamily: s.isNumeric ? 'var(--font-mono)' : 'var(--font-sans)',
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2,
                  }}
                >
                  {s.content}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-muted)', marginTop: 4, fontWeight: 500 }}>
                  {s.label}
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Main Split: Profile Card + Resume Audit Card */}
        <motion.div variants={itemVariants} className="dashboard-split">
          <div className="glass-card" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div className="avatar" style={{ width: 62, height: 62, fontSize: '1.35rem' }}>
                {initials}
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: '1.22rem', fontWeight: 700, color: 'var(--ink-primary)', letterSpacing: '-0.02em' }}>
                  {currentUser.name}
                </h2>
                <div style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem', marginTop: 2 }}>
                  {currentUser.job_preference || 'No role set'}
                </div>
                <div className="mono" style={{ color: 'var(--accent)', fontSize: '0.78rem', marginTop: 3, wordBreak: 'break-all' }}>
                  {currentUser.email}
                </div>
              </div>
            </div>

            <div className="grouped-list">
              <div className="grouped-row">
                <span style={{ color: 'var(--ink-muted)', fontSize: '0.84rem', fontWeight: 500 }}>College / University</span>
                <span style={{ color: 'var(--ink-primary)', fontWeight: 600, textAlign: 'right' }}>{currentUser.college || '—'}</span>
              </div>
              <div className="grouped-row">
                <span style={{ color: 'var(--ink-muted)', fontSize: '0.84rem', fontWeight: 500 }}>Phone</span>
                <span className="mono" style={{ color: 'var(--ink-primary)', fontWeight: 500, fontSize: '0.86rem', textAlign: 'right' }}>{currentUser.phone || '—'}</span>
              </div>
              <div className="grouped-row">
                <span style={{ color: 'var(--ink-muted)', fontSize: '0.84rem', fontWeight: 500 }}>GitHub Handle</span>
                <span className="mono" style={{ color: 'var(--ink-primary)', fontWeight: 500, fontSize: '0.86rem', textAlign: 'right' }}>{audit?.github_username || '—'}</span>
              </div>
            </div>

            <div style={{ marginTop: 'auto' }}>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.98 }}
                className="btn btn-ghost"
                style={{ width: '100%' }}
                onClick={() => setActiveTab('profile')}
              >
                Edit Profile →
              </motion.button>
            </div>
          </div>

          <div className="glass-card" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="eyebrow">Verification & Resume Audit</div>

            <div>
              <label className="field-label" htmlFor="dash-github">GitHub Username (Optional)</label>
              <input
                id="dash-github"
                className="input-field"
                style={{ padding: '10px 14px', fontSize: '0.88rem' }}
                placeholder="e.g. octocat (leave blank to skip)"
                value={githubUsername}
                onChange={(e) => setGithubUsername(e.target.value)}
                disabled={isParsing}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '0.84rem', color: 'var(--ink-secondary)', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={isOwnGithub}
                onChange={(e) => setIsOwnGithub(e.target.checked)}
                disabled={isParsing}
                style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
              />
              <span>This is my own GitHub account</span>
            </label>

            <div
              className="glass-inset"
              style={{
                borderStyle: 'dashed',
                borderWidth: 2,
                borderColor: isParsing ? 'var(--accent)' : uploadError ? 'var(--danger-border)' : 'var(--input-border)',
                padding: '22px 18px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                flex: 1,
              }}
            >
              {uploadError && (
                <div className="alert-banner alert-danger" style={{ width: '100%', textAlign: 'left', fontSize: '0.8rem' }} role="alert">
                  <span>{uploadError}</span>
                </div>
              )}

              {isParsing ? (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 4px' }} role="status" aria-live="polite">
                  <div className="indeterminate-track">
                    <div className="indeterminate-bar" />
                  </div>
                  <div style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '0.92rem' }}>
                    Running verification audit…
                  </div>
                  <div style={{ color: 'var(--ink-muted)', fontSize: '0.8rem' }}>
                    This may take a moment while we analyze your PDF and available public GitHub evidence.
                  </div>
                </div>
              ) : resumeFile || audit ? (
                <>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      background: 'var(--success-bg)',
                      color: 'var(--success)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ color: 'var(--success)', fontWeight: 700, fontSize: '0.94rem' }}>
                      {audit?.github_status === 'verified' ? 'Audit Complete' : 'Resume Ready (Unverified)'}
                    </div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: '0.79rem', marginTop: 2 }}>
                      {resumeFile || 'Audit on file'}
                    </div>
                  </div>
                  <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', marginTop: 4 }}>
                    <span>Re-upload PDF</span>
                    <input type="file" accept=".pdf" onChange={handleResume} style={{ display: 'none' }} />
                  </label>
                </>
              ) : (
                <label style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, width: '100%' }}>
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 14,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.95rem' }}>Upload Resume PDF</div>
                    <div style={{ color: 'var(--ink-muted)', fontSize: '0.79rem', marginTop: 2 }}>PDF format · Max 5 MB</div>
                  </div>
                  <span className="btn btn-primary btn-sm" style={{ marginTop: 4 }}>Choose File & Audit</span>
                  <input type="file" accept=".pdf" onChange={handleResume} style={{ display: 'none' }} />
                </label>
              )}
            </div>
          </div>
        </motion.div>

        {/* Claims vs Evidence Table */}
        {audit && audit.claims?.length > 0 && (
          <motion.section variants={itemVariants} className="glass-card" style={{ padding: 26, marginTop: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
              <div>
                <div className="eyebrow" style={{ color: 'var(--accent)' }}>Verification Audit</div>
                <h2 style={{ fontSize: '1.28rem', fontWeight: 700, marginTop: 4, letterSpacing: '-0.02em' }}>
                  Claims vs. Public GitHub Evidence
                </h2>
              </div>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                className="btn btn-primary btn-sm"
                onClick={() => setActiveTab('interview')}
              >
                Start Targeted Interview →
              </motion.button>
            </div>

            {audit.github_warning && (
              <div className="alert-banner alert-warning" style={{ marginBottom: 12 }}>
                <span>{audit.github_warning} (Resume-only mode active: claims labeled unverified).</span>
              </div>
            )}

            <div className="alert-banner alert-info" style={{ marginBottom: 18, fontSize: '0.8rem' }}>
              <span>Note: Absence of public evidence is not proof of absence, and private or proprietary work is not visible on public GitHub.</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {audit.claims.map((c) => {
                const a = (audit.audits || []).find((x) => x.claim_id === c.id) || {
                  verdict: 'unverified',
                  evidence_ids: [],
                  rationale: '',
                };
                const isExp = expandedClaim === c.id;
                const matchedEvs = (a.evidence_ids || []).map((eid) => evById[eid]).filter(Boolean);

                return (
                  <div key={c.id} className="claim-row">
                    <div
                      className="claim-header"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 5, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--accent)' }}>
                            {c.id}
                          </span>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              color: 'var(--ink-secondary)',
                              background: 'var(--glass-inset-hover)',
                              padding: '2px 8px',
                              borderRadius: 'var(--radius-pill)',
                            }}
                          >
                            {c.claim_type}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.92rem', fontWeight: 500, color: 'var(--ink-primary)', lineHeight: 1.45 }}>
                          {c.claim_text}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                        <VerdictChip verdict={a.verdict} />
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '5px 12px', fontSize: '0.76rem' }}
                          onClick={() => setExpandedClaim(isExp ? null : c.id)}
                          aria-expanded={isExp}
                        >
                          {isExp ? 'Hide' : 'Details'}
                          <motion.span
                            animate={{ rotate: isExp ? 180 : 0 }}
                            transition={{ duration: 0.2 }}
                            style={{ display: 'inline-flex', alignItems: 'center' }}
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="6 9 12 15 18 9" />
                            </svg>
                          </motion.span>
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {isExp && (
                        <motion.div
                          key="details"
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                          style={{ overflow: 'hidden' }}
                        >
                          <div
                            style={{
                              marginTop: 14,
                              paddingTop: 14,
                              borderTop: '1px solid var(--divider)',
                              fontSize: '0.84rem',
                              color: 'var(--ink-secondary)',
                              lineHeight: 1.55,
                            }}
                          >
                            <div style={{ marginBottom: 10 }}>
                              <strong style={{ color: 'var(--ink-primary)' }}>Rationale:</strong>{' '}
                              {a.rationale || 'No additional rationale.'}
                            </div>

                            {matchedEvs.length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <strong style={{ color: 'var(--ink-primary)' }}>Linked GitHub Evidence:</strong>
                                {matchedEvs.map((ev) => (
                                  <div
                                    key={ev.id}
                                    style={{
                                      background: 'var(--accent-soft)',
                                      border: '1px solid var(--info-border)',
                                      borderRadius: 'var(--radius-sm)',
                                      padding: '10px 14px',
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                                      <span className="mono" style={{ color: 'var(--accent)', fontWeight: 600, fontSize: '0.82rem' }}>
                                        {ev.id}: {ev.repo_name}
                                      </span>
                                      <a
                                        href={ev.source_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ color: 'var(--success)', fontSize: '0.8rem', fontWeight: 600, textDecoration: 'none' }}
                                      >
                                        Open on GitHub ↗
                                      </a>
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{ev.summary}</div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.8rem', color: 'var(--ink-subtle)', fontStyle: 'italic' }}>
                                No public GitHub repository evidence linked to this claim.
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.section>
        )}

        {/* Recent Interviews */}
        {currentUser.reports?.length > 0 && (
          <motion.section variants={itemVariants} style={{ marginTop: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div className="eyebrow">Recent Interviews</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveTab('analytics')}>
                View All →
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
              {currentUser.reports.slice(0, 3).map((r) => (
                <motion.button
                  key={r.id}
                  type="button"
                  whileHover={{ y: -3, boxShadow: 'var(--shadow-card-hover)' }}
                  whileTap={{ scale: 0.98 }}
                  className="glass-card"
                  style={{ padding: 20, cursor: 'pointer', textAlign: 'left', width: '100%' }}
                  onClick={() => setActiveTab('analytics')}
                >
                  <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.96rem', marginBottom: 8 }}>
                    {r.title}
                  </div>
                  {typeof r.content !== 'string' && r.content?.overall_score !== undefined && (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                      <span className="mono" style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--accent)' }}>
                        {r.content.overall_score}
                      </span>
                      <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>/100</span>
                    </div>
                  )}
                </motion.button>
              ))}
            </div>
          </motion.section>
        )}
      </motion.div>
    </div>
  );
}
