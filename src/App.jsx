import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, isFirebaseConfigured } from './firebase';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import Whiteboard from './components/Whiteboard';
import './index.css';

export default function App() {
  const [theme, setTheme] = useState('light');
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(!isFirebaseConfigured); // if no firebase, skip auth check

  useEffect(() => {
    const saved = localStorage.getItem('theme');
    if (saved) {
      setTheme(saved);
      document.documentElement.setAttribute('data-theme', saved);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthChecked(true);
    });
    return () => unsub();
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  };

  // While waiting for Firebase to confirm auth state, show nothing (< 1 second typically)
  if (isFirebaseConfigured && !authChecked) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-primary)' }}>
        <div style={{ width: 28, height: 28, borderRadius: '50%', border: '3px solid #e5e7eb', borderTopColor: '#3b82f6' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } } div { animation: spin 0.7s linear infinite; }`}</style>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        {/* Login page – only needed when Firebase is configured */}
        <Route path="/login" element={
          isFirebaseConfigured && !user
            ? <Auth />
            : <Navigate to="/" />
        } />

        {/* Dashboard – redirect to login only if Firebase is configured and user is not signed in */}
        <Route path="/" element={
          isFirebaseConfigured && !user
            ? <Navigate to="/login" />
            : <Dashboard user={user} theme={theme} toggleTheme={toggleTheme} />
        } />

        {/* Individual board */}
        <Route path="/board/:id" element={
          isFirebaseConfigured && !user
            ? <Navigate to="/login" />
            : <Whiteboard theme={theme} toggleTheme={toggleTheme} user={user} />
        } />

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}
