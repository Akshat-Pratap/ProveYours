import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import BrandMark from '../components/BrandMark';
import HealthPill from '../components/HealthPill';
import ThemeToggle from '../components/ThemeToggle';

export default function LoginPage({ apiUrl, onLogin, theme, onToggleTheme }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [btnState, setBtnState] = useState('idle'); // idle | loading | success
  const [isSlow, setIsSlow] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const slowTimerRef = useRef(null);
  const transitionTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const switchMode = (next) => {
    if (btnState !== 'idle') return;
    setMode(next);
    setError('');
    setIsSlow(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (btnState !== 'idle') return;

    setError('');
    setIsSlow(false);
    setBtnState('loading');

    slowTimerRef.current = setTimeout(() => {
      setIsSlow(true);
    }, 3000);

    const ep = mode === 'login' ? '/api/login' : '/api/register';
    const payload = mode === 'login' ? { email: form.email, password: form.password } : form;

    try {
      const res = await fetch(`${apiUrl}${ep}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setIsSlow(false);

      if (res.ok) {
        if (data.token) {
          localStorage.setItem('proveyours_token', data.token);
        }
        setBtnState('success');
        transitionTimerRef.current = setTimeout(() => {
          onLogin(data.user);
        }, 450);
      } else {
        setBtnState('idle');
        setError(data.detail || 'Authentication failed');
        setShakeKey((k) => k + 1);
      }
    } catch {
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      setIsSlow(false);
      setBtnState('idle');
      setError('Network error. Is the backend running?');
      setShakeKey((k) => k + 1);
    }
  };

  const isBusy = btnState !== 'idle';

  return (
    <div className="auth-shell">
      <div className="auth-topbar">
        <HealthPill apiUrl={apiUrl} />
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>

      <motion.div
        className="glass-card-strong auth-card"
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 28, justifyContent: 'center' }}>
          <BrandMark size={46} />
          <div>
            <h1 className="gradient-text" style={{ fontSize: '1.65rem', fontWeight: 700, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
              ProveYours
            </h1>
            <div className="eyebrow" style={{ fontSize: '0.64rem', marginTop: 3 }}>
              Proof of Skill Platform
            </div>
          </div>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Authentication mode">
          <motion.span
            className="segmented-indicator"
            animate={{ x: mode === 'login' ? 0 : '100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            aria-hidden="true"
          />
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`segmented-btn${mode === 'login' ? ' active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`segmented-btn${mode === 'register' ? ' active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Register
          </button>
        </div>

        <motion.form
          key={shakeKey}
          onSubmit={submit}
          animate={shakeKey > 0 ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : { x: 0 }}
          transition={{ duration: 0.42 }}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <AnimatePresence initial={false}>
            {mode === 'register' && (
              <motion.div
                key="name-field"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                style={{ overflow: 'hidden' }}
              >
                <div style={{ paddingBottom: 2 }}>
                  <label className="field-label" htmlFor="auth-name">Full Name</label>
                  <input
                    id="auth-name"
                    className="input-field"
                    placeholder="John Smith"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                    disabled={isBusy}
                    autoComplete="name"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div>
            <label className="field-label" htmlFor="auth-email">Email Address</label>
            <input
              id="auth-email"
              className="input-field"
              type="email"
              placeholder="you@company.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              disabled={isBusy}
              autoComplete="email"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              className="input-field"
              type="password"
              placeholder="••••••••••"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              disabled={isBusy}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </div>

          <AnimatePresence>
            {error && (
              <motion.div
                key="auth-error"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="alert-banner alert-danger"
                role="alert"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {isSlow && btnState === 'loading' && (
              <motion.div
                key="auth-slow"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="alert-banner alert-info"
                role="status"
                aria-live="polite"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Waking the server (free tier, can take up to 60 seconds).</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
            <motion.button
              type="submit"
              className={`btn ${btnState === 'success' ? 'btn-success' : 'btn-primary'}`}
              disabled={isBusy}
              animate={{
                width: btnState === 'idle' ? '100%' : 50,
                height: 50,
                paddingLeft: btnState === 'idle' ? 20 : 0,
                paddingRight: btnState === 'idle' ? 20 : 0,
              }}
              whileHover={btnState === 'idle' ? { y: -2 } : undefined}
              whileTap={btnState === 'idle' ? { scale: 0.98 } : undefined}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              style={{
                borderRadius: 'var(--radius-pill)',
                fontSize: '0.95rem',
                overflow: 'hidden',
              }}
              aria-label={
                btnState === 'loading'
                  ? 'Authenticating'
                  : btnState === 'success'
                  ? 'Success'
                  : mode === 'login'
                  ? 'Access Dashboard'
                  : 'Create Account'
              }
            >
              <AnimatePresence mode="wait" initial={false}>
                {btnState === 'loading' ? (
                  <motion.span
                    key="spinner"
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.6 }}
                    className="spinner"
                  />
                ) : btnState === 'success' ? (
                  <motion.span
                    key="check"
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                    style={{ display: 'inline-flex', alignItems: 'center' }}
                  >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </motion.span>
                ) : (
                  <motion.span
                    key="label"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  >
                    <span>{mode === 'login' ? 'Access Dashboard' : 'Create Account'}</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </motion.form>

        <div style={{ textAlign: 'center', marginTop: 18, fontSize: '0.85rem', color: 'var(--ink-muted)' }}>
          {mode === 'login' ? "Don't have an account? " : 'Already registered? '}
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--accent)',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.85rem',
            }}
          >
            {mode === 'login' ? 'Create one' : 'Sign in'}
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            marginTop: 22,
            paddingTop: 18,
            borderTop: '1px solid var(--divider)',
            color: 'var(--ink-subtle)',
            fontSize: '0.73rem',
            textAlign: 'center',
            lineHeight: 1.45,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>Encrypted in transit (HTTPS). Passwords are hashed with Argon2id.</span>
        </div>
      </motion.div>
    </div>
  );
}
