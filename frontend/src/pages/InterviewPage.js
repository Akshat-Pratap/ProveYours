import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function InterviewPage({ apiUrl, currentUser, setCurrentUser, setActiveTab, onLogout }) {
  const defaultMsg = {
    sender: 'ai',
    text: "Welcome to your ProveYours AI Mock Interview. I'm ready when you are. Please introduce yourself and let's begin.",
  };
  const [messages, setMessages] = useState([defaultMsg]);
  const [sessionId, setSessionId] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const chatEndRef = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    let stream = null;
    if (active) {
      navigator.mediaDevices
        ?.getUserMedia({ video: true, audio: false })
        .then((s) => {
          stream = s;
          if (videoRef.current) videoRef.current.srcObject = s;
        })
        .catch(() => {});
    } else {
      if (videoRef.current?.srcObject) {
        videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = null;
      }
      window.speechSynthesis?.cancel();
    }
    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  const send = async () => {
    if (!input.trim() || loading || !active) return;
    const msg = input;
    setMessages((prev) => [...prev, { sender: 'user', text: msg }]);
    setInput('');
    setLoading(true);
    const token = localStorage.getItem('proveyours_token');

    try {
      const payload = { user_message: msg };
      if (sessionId) payload.session_id = sessionId;

      const res = await fetch(`${apiUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        if (data.session_id) setSessionId(data.session_id);
        setMessages((prev) => [...prev, { sender: 'ai', text: data.reply }]);
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(data.reply);
          u.rate = 1.0;
          window.speechSynthesis.speak(u);
        }
      } else {
        const errorDetail = data.detail || (data.status === 'error' ? data.reply : 'Chat request failed');
        setMessages((prev) => [...prev, { sender: 'ai', text: `Error (${res.status}): ${errorDetail}` }]);
      }
    } catch {
      setMessages((prev) => [...prev, { sender: 'ai', text: 'Network error.' }]);
    } finally {
      setLoading(false);
    }
  };

  const startInterview = () => {
    setSessionId(null);
    setMessages([defaultMsg]);
    setActive(true);
  };

  const endInterview = async () => {
    setActive(false);
    window.speechSynthesis?.cancel();
    if (messages.length <= 1) {
      setMessages([defaultMsg]);
      setSessionId(null);
      return;
    }
    setAnalyzing(true);
    const token = localStorage.getItem('proveyours_token');
    try {
      const payload = {};
      if (sessionId) payload.session_id = sessionId;

      const res = await fetch(`${apiUrl}/api/analyze_interview`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setCurrentUser((prev) => ({ ...prev, reports: data.reports }));
        setShowReport(true);
        setMessages([defaultMsg]);
        setSessionId(null);
      } else {
        alert('Analysis failed: ' + (data.detail || 'The AI API might be busy. Try again soon.'));
      }
    } catch {
      alert('Network Error: Could not reach the analysis server.');
    } finally {
      setAnalyzing(false);
    }
  };

  const firstName = (currentUser.name || 'You').split(' ')[0];
  const userInitial = (currentUser.name || 'U')[0].toUpperCase();

  return (
    <div style={{ flex: 1, overflow: 'hidden', position: 'relative', display: 'flex' }}>
      {/* Modals */}
      <AnimatePresence>
        {(analyzing || showReport) && (
          <motion.div
            key="modal"
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="glass-card-strong"
              style={{ padding: 38, textAlign: 'center', maxWidth: 420, width: '100%' }}
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            >
              {analyzing ? (
                <>
                  <div className="indeterminate-track" style={{ marginBottom: 22 }}>
                    <div className="indeterminate-bar" />
                  </div>
                  <h2 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: 8 }}>Analyzing Performance</h2>
                  <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem' }}>
                    Generating your feedback report from this session…
                  </p>
                </>
              ) : (
                <>
                  <div
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: '50%',
                      background: 'var(--success-bg)',
                      color: 'var(--success)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 16,
                    }}
                  >
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: 8 }}>Report Generated</h2>
                  <p style={{ color: 'var(--ink-muted)', fontSize: '0.9rem', marginBottom: 24 }}>
                    Your performance has been analyzed and saved successfully.
                  </p>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-ghost" onClick={() => setShowReport(false)}>
                      Stay Here
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setShowReport(false);
                        setActiveTab('analytics');
                      }}
                    >
                      View Analytics →
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="interview-layout">
        {/* Session Setup Panel */}
        <div className="glass-card interview-side">
          <div className="eyebrow">Session Setup</div>

          <div
            style={{
              background: '#0f172a',
              height: 176,
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid var(--divider)',
            }}
          >
            {active ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
              />
            ) : (
              <div style={{ textAlign: 'center', color: '#94a3b8' }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6, marginBottom: 6 }} aria-hidden="true">
                  <path d="M23 7l-7 5 7 5V7z" />
                  <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                </svg>
                <div style={{ fontSize: '0.8rem' }}>Camera Off</div>
              </div>
            )}

            <div
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(15, 23, 42, 0.78)',
                padding: '4px 10px',
                borderRadius: 'var(--radius-pill)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: active ? '#34d399' : '#fb7185',
                }}
              />
              <span className="mono" style={{ fontSize: '0.64rem', color: '#f8fafc', fontWeight: 600, letterSpacing: '0.06em' }}>
                {active ? 'LIVE' : 'OFFLINE'}
              </span>
            </div>
          </div>

          <div className="grouped-list">
            <div className="grouped-row">
              <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>Role</span>
              <span style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.84rem', textAlign: 'right' }}>
                {currentUser.job_preference || 'General SWE'}
              </span>
            </div>
            <div className="grouped-row">
              <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>Level</span>
              <span style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.84rem' }}>Mid-Senior</span>
            </div>
            <div className="grouped-row">
              <span style={{ color: 'var(--ink-muted)', fontSize: '0.82rem' }}>Focus</span>
              <span style={{ fontWeight: 600, color: 'var(--ink-primary)', fontSize: '0.84rem' }}>DSA & System Design</span>
            </div>
          </div>

          <div className="alert-banner alert-info" style={{ fontSize: '0.79rem' }}>
            <span>Your answers are analyzed by AI when you end the session to build a detailed scorecard.</span>
          </div>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={active ? endInterview : startInterview}
            className={`btn ${active ? 'btn-danger' : 'btn-primary'}`}
            style={{ marginTop: 'auto', width: '100%' }}
          >
            {active ? 'End & Analyze' : 'Start Interview'}
          </motion.button>
        </div>

        {/* Chat Area */}
        <div className="glass-card interview-chat">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingBottom: 14, borderBottom: '1px solid var(--divider)', marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--ink-primary)', letterSpacing: '-0.02em' }}>
                Live Mock Interview
              </h2>
              <div style={{ color: 'var(--ink-muted)', fontSize: '0.8rem', marginTop: 2 }}>
                {currentUser.name} · AI Interviewer Session
              </div>
            </div>
            {active && (
              <div
                className="verdict-chip"
                style={{
                  color: 'var(--success)',
                  background: 'var(--success-bg)',
                  borderColor: 'var(--success-border)',
                }}
              >
                <span className="health-dot" style={{ background: 'var(--success)' }} />
                <span>In Progress</span>
              </div>
            )}
          </div>

          <div className="chat-stream" role="log" aria-live="polite" aria-label="Interview transcript">
            <AnimatePresence initial={false}>
              {messages.map((m, i) => {
                const isUser = m.sender === 'user';
                return (
                  <motion.div
                    key={`${i}-${m.sender}`}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    style={{
                      display: 'flex',
                      justifyContent: isUser ? 'flex-end' : 'flex-start',
                      gap: 10,
                      alignItems: 'flex-end',
                    }}
                  >
                    {!isUser && (
                      <div className="avatar" style={{ width: 32, height: 32, fontSize: '0.72rem' }}>
                        AI
                      </div>
                    )}
                    <div className={`chat-bubble ${isUser ? 'chat-bubble-user' : 'chat-bubble-ai'}`}>
                      <div
                        className="mono"
                        style={{
                          fontSize: '0.67rem',
                          opacity: 0.78,
                          marginBottom: 4,
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                        }}
                      >
                        {isUser ? firstName : 'AI Interviewer'}
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
                    </div>
                    {isUser && (
                      <div
                        className="avatar"
                        style={{
                          width: 32,
                          height: 32,
                          fontSize: '0.72rem',
                          background: 'var(--ink-secondary)',
                          boxShadow: 'none',
                        }}
                      >
                        {userInitial}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {loading && (
                <motion.div
                  key="typing-indicator"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}
                >
                  <div className="avatar" style={{ width: 32, height: 32, fontSize: '0.72rem' }}>
                    AI
                  </div>
                  <div
                    className="chat-bubble chat-bubble-ai"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '14px 18px' }}
                    aria-label="AI is typing"
                  >
                    {[0, 0.16, 0.32].map((delay, idx) => (
                      <motion.span
                        key={idx}
                        className="typing-dot"
                        animate={{ y: [0, -5, 0], opacity: [0.45, 1, 0.45] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay, ease: 'easeInOut' }}
                      />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div ref={chatEndRef} />
          </div>

          <div
            style={{
              display: 'flex',
              gap: 10,
              marginTop: 12,
              padding: '10px 10px 10px 16px',
              borderRadius: 'var(--radius-pill)',
              background: 'var(--input-bg)',
              border: '1px solid var(--input-border)',
              alignItems: 'center',
            }}
          >
            <label htmlFor="interview-input" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
              Your interview answer
            </label>
            <input
              id="interview-input"
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                color: 'var(--ink-primary)',
                fontSize: '0.94rem',
                outline: 'none',
                minWidth: 0,
              }}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder={active ? 'Type your answer… (Enter to send)' : "Click 'Start Interview' to begin"}
              disabled={!active}
            />
            <motion.button
              type="button"
              whileHover={!loading && active && input.trim() ? { scale: 1.03 } : undefined}
              whileTap={!loading && active && input.trim() ? { scale: 0.95 } : undefined}
              className="btn btn-primary btn-sm"
              style={{ padding: '10px 20px' }}
              onClick={send}
              disabled={loading || !active || !input.trim()}
            >
              Send
            </motion.button>
          </div>
        </div>
      </div>
    </div>
  );
}
