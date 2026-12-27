import React, { useState, useEffect, useCallback } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import './styles/theme.css';

import AmbientBackground from './components/AmbientBackground';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import InterviewPage from './pages/InterviewPage';
import ProfilePage from './pages/ProfilePage';
import AnalyticsPage from './pages/AnalyticsPage';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const THEME_STORAGE_KEY = 'proveyours_theme';

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('proveyours_token');
    setCurrentUser(null);
    setActiveTab('dashboard');
    window.speechSynthesis?.cancel();
  }, []);

  const isIncomplete = currentUser
    ? !currentUser.phone || !currentUser.college || !currentUser.job_preference
    : false;

  return (
    <MotionConfig reducedMotion="user">
      <AmbientBackground />

      <AnimatePresence mode="wait">
        {!currentUser ? (
          <motion.div
            key="auth-view"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
          >
            <LoginPage
              apiUrl={API_URL}
              onLogin={setCurrentUser}
              theme={theme}
              onToggleTheme={toggleTheme}
            />
          </motion.div>
        ) : (
          <motion.div
            key="app-shell"
            className="app-shell"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <Sidebar
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              currentUser={currentUser}
              onLogout={logout}
              isIncomplete={isIncomplete}
            />

            <div className="app-main-column">
              <TopBar
                activeTab={activeTab}
                apiUrl={API_URL}
                theme={theme}
                onToggleTheme={toggleTheme}
                onLogout={logout}
              />

              <main style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
                <AnimatePresence mode="wait">
                  {activeTab === 'dashboard' && (
                    <motion.div
                      key="tab-dashboard"
                      style={{ flex: 1, display: 'flex', minWidth: 0, overflow: 'hidden' }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <Dashboard
                        apiUrl={API_URL}
                        currentUser={currentUser}
                        setCurrentUser={setCurrentUser}
                        setActiveTab={setActiveTab}
                        onLogout={logout}
                      />
                    </motion.div>
                  )}

                  {activeTab === 'interview' && (
                    <motion.div
                      key="tab-interview"
                      style={{ flex: 1, display: 'flex', minWidth: 0, overflow: 'hidden' }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <InterviewPage
                        apiUrl={API_URL}
                        currentUser={currentUser}
                        setCurrentUser={setCurrentUser}
                        setActiveTab={setActiveTab}
                        onLogout={logout}
                      />
                    </motion.div>
                  )}

                  {activeTab === 'profile' && (
                    <motion.div
                      key="tab-profile"
                      style={{ flex: 1, display: 'flex', minWidth: 0, overflow: 'hidden' }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <ProfilePage
                        apiUrl={API_URL}
                        currentUser={currentUser}
                        setCurrentUser={setCurrentUser}
                        onLogout={logout}
                      />
                    </motion.div>
                  )}

                  {activeTab === 'analytics' && (
                    <motion.div
                      key="tab-analytics"
                      style={{ flex: 1, display: 'flex', minWidth: 0, overflow: 'hidden' }}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2 }}
                    >
                      <AnalyticsPage currentUser={currentUser} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </main>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
