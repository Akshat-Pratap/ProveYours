import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import VerdictChip from '../components/VerdictChip';

function SkillBar({ label, score, delay = 0 }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: '0.88rem' }}>
        <span style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>{label}</span>
        <span className="mono" style={{ color: 'var(--accent)', fontWeight: 700 }}>{safeScore}%</span>
      </div>
      <div className="bar-track">
        <motion.div
          className="bar-fill"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: safeScore / 100 }}
          transition={{ duration: 0.95, delay, ease: [0.16, 1, 0.3, 1] }}
          style={{ width: '100%', transformOrigin: 'left center' }}
        />
      </div>
    </div>
  );
}

function ScoreRing({ score }) {
  const safeScore = Math.max(0, Math.min(100, Number(score) || 0));
  const r = 54;
  const circ = 2 * Math.PI * r;
  const targetOffset = circ - (safeScore / 100) * circ;
  const color = safeScore >= 80 ? 'var(--success)' : safeScore >= 60 ? 'var(--accent)' : 'var(--warning)';

  return (
    <svg width="144" height="144" viewBox="0 0 144 144" role="img" aria-label={`Overall score ${safeScore} out of 100`}>
      <circle cx="72" cy="72" r={r} fill="none" stroke="var(--track-bg)" strokeWidth="12" />
      <motion.circle
        cx="72"
        cy="72"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="12"
        strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: targetOffset }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        style={{ transform: 'rotate(-90deg)', transformOrigin: '72px 72px' }}
      />
      <text x="72" y="69" textAnchor="middle" fill="var(--ink-primary)" fontSize="30" fontWeight="700" fontFamily="var(--font-mono)">
        {safeScore}
      </text>
      <text x="72" y="89" textAnchor="middle" fill="var(--ink-muted)" fontSize="12" fontFamily="var(--font-sans)">
        out of 100
      </text>
    </svg>
  );
}

export default function AnalyticsPage({ currentUser }) {
  const [selected, setSelected] = useState(null);

  if (!currentUser.reports?.length) {
    return (
      <div className="page-scroll" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <motion.div
          className="glass-card"
          style={{ padding: 42, textAlign: 'center', maxWidth: 420 }}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 18,
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 16,
            }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="20" x2="18" y2="10" />
              <line x1="12" y1="20" x2="12" y2="4" />
              <line x1="6" y1="20" x2="6" y2="14" />
            </svg>
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 8 }}>
            No reports yet
          </h2>
          <p style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', lineHeight: 1.55 }}>
            Complete a mock interview and click &ldquo;End &amp; Analyze&rdquo; to generate your first AI performance report.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="page-scroll">
      <div className="page-container">
        <AnimatePresence mode="wait">
          {selected ? (
            <motion.div
              key={`report-${selected.id}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ marginBottom: 20 }}
                onClick={() => setSelected(null)}
              >
                ← Back to Reports
              </button>

              <div className="glass-card" style={{ padding: 'clamp(22px, 4vw, 34px)' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    borderBottom: '1px solid var(--divider)',
                    paddingBottom: 20,
                    marginBottom: 26,
                  }}
                >
                  <div>
                    <h2 style={{ fontSize: 'clamp(1.35rem, 2.5vw, 1.7rem)', fontWeight: 700, letterSpacing: '-0.02em' }}>
                      {selected.title}
                    </h2>
                    <div className="eyebrow" style={{ marginTop: 4 }}>AI-Generated Performance Report</div>
                  </div>
                  <VerdictChip verdict="supported" />
                </div>

                {typeof selected.content === 'string' ? (
                  <div style={{ color: 'var(--ink-primary)', lineHeight: 1.75, whiteSpace: 'pre-wrap', fontSize: '0.94rem' }}>
                    {selected.content.replace(/\*\*/g, '')}
                  </div>
                ) : (
                  <div>
                    <div className="scorecard-top">
                      <div
                        className="glass-inset"
                        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}
                      >
                        <div className="eyebrow" style={{ marginBottom: 14 }}>Overall Score</div>
                        <ScoreRing score={selected.content?.overall_score || 0} />
                        <div style={{ marginTop: 12, fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink-secondary)', textAlign: 'center' }}>
                          {selected.content?.overall_score >= 80
                            ? 'Excellent Performance'
                            : selected.content?.overall_score >= 60
                            ? 'Good Performance'
                            : 'Keep Practicing'}
                        </div>
                      </div>

                      <div className="glass-inset" style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                        <div className="eyebrow" style={{ marginBottom: 20 }}>Skill Breakdown</div>
                        <SkillBar label="Communication Skills" score={selected.content?.metrics?.communication} delay={0.1} />
                        <SkillBar label="Technical Depth" score={selected.content?.metrics?.technical_depth} delay={0.22} />
                        <SkillBar label="Confidence Signals" score={selected.content?.metrics?.confidence} delay={0.34} />
                      </div>
                    </div>

                    <div className="two-col-grid" style={{ marginBottom: 18 }}>
                      <div className="glass-inset" style={{ padding: 22, background: 'var(--accent-soft)', borderColor: 'var(--info-border)' }}>
                        <div style={{ color: 'var(--accent)', fontWeight: 700, marginBottom: 10, fontSize: '0.92rem' }}>
                          Executive Summary
                        </div>
                        <p style={{ color: 'var(--ink-primary)', lineHeight: 1.65, fontSize: '0.9rem' }}>
                          {selected.content?.overall_impression}
                        </p>
                      </div>

                      <div className="glass-inset" style={{ padding: 22, background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}>
                        <div style={{ color: 'var(--danger)', fontWeight: 700, marginBottom: 10, fontSize: '0.92rem' }}>
                          Areas for Improvement
                        </div>
                        <ul style={{ paddingLeft: 18, color: 'var(--ink-primary)', lineHeight: 1.75, fontSize: '0.88rem' }}>
                          {selected.content?.areas_for_improvement?.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="glass-inset" style={{ padding: 22 }}>
                      <div style={{ fontWeight: 700, marginBottom: 10, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                        Detailed Analysis
                      </div>
                      <p style={{ color: 'var(--ink-secondary)', lineHeight: 1.7, fontSize: '0.9rem' }}>
                        {selected.content?.detailed_analysis}
                      </p>
                    </div>

                    {selected.content?.claims_summary?.length > 0 && (
                      <div className="glass-inset" style={{ padding: 22, marginTop: 18 }}>
                        <div style={{ fontWeight: 700, marginBottom: 14, fontSize: '0.92rem', color: 'var(--ink-primary)' }}>
                          Claims Audit &amp; Interview Findings
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {selected.content.claims_summary.map((cs, idx) => (
                            <div
                              key={idx}
                              style={{
                                background: 'var(--glass-bg)',
                                border: '1px solid var(--divider)',
                                borderRadius: 'var(--radius-sm)',
                                padding: '12px 15px',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
                                <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                                  {cs.claim_id}: {cs.claim_text}
                                </span>
                                <VerdictChip verdict={cs.audit_verdict} />
                              </div>
                              <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
                                {cs.interview_findings}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="reports-list"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
            >
              <div style={{ marginBottom: 24 }}>
                <div className="eyebrow" style={{ marginBottom: 6 }}>Performance</div>
                <h1 style={{ fontSize: 'clamp(1.65rem, 3vw, 2.05rem)', fontWeight: 700, letterSpacing: '-0.03em' }}>
                  Interview <span className="gradient-text">Analytics</span>
                </h1>
                <div style={{ color: 'var(--ink-muted)', fontSize: '0.88rem', marginTop: 6 }}>
                  {currentUser.reports.length} report{currentUser.reports.length !== 1 ? 's' : ''} available
                </div>
              </div>

              <div className="reports-grid">
                {currentUser.reports.map((r, i) => {
                  const score = typeof r.content !== 'string' ? r.content?.overall_score : null;
                  const scoreColor =
                    score >= 80 ? 'var(--success)' : score >= 60 ? 'var(--accent)' : 'var(--warning)';
                  return (
                    <motion.button
                      key={r.id}
                      type="button"
                      className="glass-card"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05, type: 'spring', stiffness: 360, damping: 28 }}
                      whileHover={{ y: -5, boxShadow: 'var(--shadow-card-hover)' }}
                      whileTap={{ scale: 0.985 }}
                      style={{ padding: 24, cursor: 'pointer', textAlign: 'left', width: '100%' }}
                      onClick={() => setSelected(r)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <div className="stat-icon-badge" style={{ color: 'var(--accent)', background: 'var(--accent-soft)', width: 38, height: 38, borderRadius: 12 }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <line x1="18" y1="20" x2="18" y2="10" />
                            <line x1="12" y1="20" x2="12" y2="4" />
                            <line x1="6" y1="20" x2="6" y2="14" />
                          </svg>
                        </div>
                        <span
                          className="verdict-chip"
                          style={{
                            color: 'var(--success)',
                            background: 'var(--success-bg)',
                            borderColor: 'var(--success-border)',
                          }}
                        >
                          AI Graded
                        </span>
                      </div>

                      <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 10 }}>
                        {r.title}
                      </h3>

                      {score !== null && score !== undefined && (
                        <div style={{ marginBottom: 14 }}>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 10 }}>
                            <span className="mono" style={{ fontSize: '2rem', fontWeight: 700, color: scoreColor }}>
                              {score}
                            </span>
                            <span style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>/100 overall score</span>
                          </div>
                          {r.content?.metrics && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                              {[
                                ['Comm.', r.content.metrics.communication],
                                ['Tech.', r.content.metrics.technical_depth],
                                ['Conf.', r.content.metrics.confidence],
                              ].map(([label, val]) => (
                                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.76rem' }}>
                                  <span style={{ color: 'var(--ink-muted)', width: 38, flexShrink: 0, fontWeight: 500 }}>{label}</span>
                                  <div className="bar-track" style={{ height: 6 }}>
                                    <div className="bar-fill" style={{ width: `${Math.max(0, Math.min(100, val || 0))}%` }} />
                                  </div>
                                  <span className="mono" style={{ color: 'var(--ink-secondary)', width: 28, textAlign: 'right', fontWeight: 600 }}>
                                    {val || 0}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      <div style={{ color: 'var(--accent)', fontSize: '0.85rem', fontWeight: 600 }}>
                        View Full Report →
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
