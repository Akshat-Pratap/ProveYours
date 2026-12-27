import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function ProfilePage({ apiUrl, currentUser, setCurrentUser, onLogout }) {
  const [form, setForm] = useState({
    name: currentUser.name || '',
    phone: currentUser.phone || '',
    college: currentUser.college || '',
    job_preference: currentUser.job_preference || '',
    new_password: '',
  });
  const [msg, setMsg] = useState('');
  const [isError, setIsError] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setMsg('Saving...');
    setIsError(false);
    setSaving(true);
    const token = localStorage.getItem('proveyours_token');

    try {
      const res = await fetch(`${apiUrl}/api/update_profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(form),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setCurrentUser(data.user);
        setMsg('Profile saved successfully.');
        setIsError(false);
        setForm((prev) => ({ ...prev, new_password: '' }));
        setTimeout(() => setMsg(''), 3000);
      } else {
        setMsg(data.detail || 'Could not save profile.');
        setIsError(true);
      }
    } catch {
      setMsg('Network error.');
      setIsError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-scroll">
      <motion.div
        style={{ maxWidth: 740, margin: '0 auto', width: '100%' }}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      >
        <div style={{ marginBottom: 24 }}>
          <div className="eyebrow" style={{ marginBottom: 6 }}>Settings</div>
          <h1 style={{ fontSize: 'clamp(1.65rem, 3vw, 2.05rem)', fontWeight: 700, letterSpacing: '-0.03em' }}>
            Your <span className="gradient-text">Profile</span>
          </h1>
        </div>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="glass-card" style={{ padding: 26 }}>
            <div className="eyebrow" style={{ color: 'var(--accent)', marginBottom: 18 }}>
              Personal Information
            </div>
            <div className="two-col-grid" style={{ gap: 16 }}>
              {[
                ['Full Name', 'name', 'text', 'John Smith', true],
                ['Phone Number', 'phone', 'tel', '+91 9876543210', false],
                ['University / College', 'college', 'text', 'MIT', true],
                ['Target Role', 'job_preference', 'text', 'Senior SWE', true],
              ].map(([label, key, type, ph, req]) => (
                <div key={key}>
                  <label className="field-label" htmlFor={`profile-${key}`}>{label}</label>
                  <input
                    id={`profile-${key}`}
                    className="input-field"
                    type={type}
                    placeholder={ph}
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    required={req}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 16 }}>
              <label className="field-label" htmlFor="profile-email">Email (Non-editable)</label>
              <input id="profile-email" className="input-field" value={currentUser.email} disabled />
            </div>
          </div>

          <div className="glass-card" style={{ padding: 26 }}>
            <div className="eyebrow" style={{ color: 'var(--accent)', marginBottom: 18 }}>
              Security
            </div>
            <label className="field-label" htmlFor="profile-password">
              New Password <span style={{ color: 'var(--ink-subtle)', fontWeight: 400 }}>(optional)</span>
            </label>
            <input
              id="profile-password"
              className="input-field"
              type="password"
              placeholder="Leave blank to keep current"
              value={form.new_password}
              onChange={(e) => setForm({ ...form, new_password: e.target.value })}
              style={{ maxWidth: 380 }}
              autoComplete="new-password"
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ minHeight: 24 }}>
              <AnimatePresence>
                {msg && (
                  <motion.span
                    key="profile-msg"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    style={{
                      color: isError ? 'var(--danger)' : 'var(--success)',
                      fontWeight: 600,
                      fontSize: '0.88rem',
                    }}
                    role="status"
                  >
                    {msg}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <motion.button
              type="submit"
              disabled={saving}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              className="btn btn-primary"
              style={{ padding: '12px 28px' }}
            >
              {saving ? 'Saving…' : 'Save Changes →'}
            </motion.button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
