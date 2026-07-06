import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Excalidraw } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { doc, getDoc } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useRealtimeSync } from '../hooks/useRealtimeSync';
import { useYjsSync } from '../hooks/useYjsSync';
import ShareModal from './ShareModal';
import VersionHistory from './VersionHistory';

const LOCAL_KEY = 'local-boards';

/* ── Bell Icon ─────────────────────────────────────────────── */
function Bell({ size = 14, ring = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      style={{ animation: ring ? 'bellRing 0.8s ease' : 'none', transformOrigin: 'top center', display: 'block' }}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ── Pocket Logo Mark ─────────────────────────────────────── */
function PocketLogo({ size = 30 }) {
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0, border: '2px solid rgba(255,255,255,0.4)', boxShadow: '0 2px 10px rgba(0,0,0,0.15)' }}>
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '55%', background: '#00A8E8' }} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%', background: 'white' }} />
      <div style={{ position: 'absolute', top: '52%', left: 0, right: 0, height: '3px', background: '#E84040' }} />
      <span style={{ position: 'relative', zIndex: 1, fontSize: size * 0.36 }}>🔔</span>
    </div>
  );
}

/* ── Save Status Chip ─────────────────────────────────────── */
function SaveChip({ status }) {
  const [ring, setRing] = useState(false);
  useEffect(() => {
    if (status === 'saved') { setRing(true); setTimeout(() => setRing(false), 900); }
  }, [status]);

  const cfg = {
    idle:   { bg: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.65)', text: '● Synced' },
    saving: { bg: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)',  text: '↻ Saving…' },
    saved:  { bg: 'rgba(255,255,255,0.22)', color: '#A0F5C0',                text: '✓ Saved' },
    error:  { bg: 'rgba(232,64,64,0.22)',   color: '#FFB3B3',                text: '⚠ Failed' },
  }[status] || { bg: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.65)', text: '● Synced' };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '5px 12px', background: cfg.bg, borderRadius: 99, border: '1.5px solid rgba(255,255,255,0.2)', transition: 'all 0.3s' }}>
      <Bell size={12} ring={ring} />
      <span style={{ fontSize: 11, fontWeight: 700, color: cfg.color, letterSpacing: '0.01em', transition: 'color 0.3s', whiteSpace: 'nowrap' }}>{cfg.text}</span>
    </div>
  );
}

/* ── Collaborator Avatars (in header) ─────────────────────── */
function CollabAvatars({ collaborators, myColor }) {
  if (collaborators.length === 0) return null;
  const visible = collaborators.slice(0, 3);
  const extra = collaborators.length - 3;
  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      {visible.map((c, i) => (
        <div key={i} title={c.displayName || 'Guest'} style={{ width: 28, height: 28, borderRadius: '50%', background: c.color || '#6BCB77', border: '2px solid white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: 'white', marginLeft: i > 0 ? -8 : 0, boxShadow: '0 1px 6px rgba(0,0,0,0.2)', zIndex: 10 - i, position: 'relative' }}>
          {(c.displayName || '?')[0].toUpperCase()}
        </div>
      ))}
      {extra > 0 && (
        <div style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(255,255,255,0.25)', border: '2px solid white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, color: 'white', marginLeft: -8 }}>
          +{extra}
        </div>
      )}
      {/* Pulse indicator */}
      <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#6BF0A0', marginLeft: 8, animation: 'presencePulse 2s ease-in-out infinite', boxShadow: '0 0 6px #6BF0A0' }} />
    </div>
  );
}

/* ── Loading Screen ─────────────────────────────────────────── */
function Loader() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#F0F8FF', fontFamily: 'var(--font-sans)', gap: 20 }}>
      <div style={{ fontSize: 64, animation: 'float 2s ease-in-out infinite' }}>🔔</div>
      <div style={{ textAlign: 'center' }}>
        <h3 style={{ fontSize: 18, fontWeight: 900, color: '#00A8E8', marginBottom: 8 }}>Opening board…</h3>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
          {[0, 1, 2].map(i => <span key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: '#00A8E8', display: 'inline-block', animation: `bounce 1.4s ease-in-out ${i * 0.2}s infinite` }} />)}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   MAIN WHITEBOARD
══════════════════════════════════════════════════ */
export default function Whiteboard({ theme, toggleTheme, user }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [excalidrawAPI, setExcalidrawAPI] = useState(null);
  const [elements, setElements] = useState([]);
  const [appState, setAppState] = useState({});
  const [initialData, setInitialData] = useState(null);
  const [boardName, setBoardName] = useState('Untitled Board');
  const [editingName, setEditingName] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [loading, setLoading] = useState(true);
  const [canvasVisible, setCanvasVisible] = useState(false);
  const [showHints, setShowHints] = useState(false);

  // ── Real-time sync ────────────────────────────────────────────────
  // Firebase mode when configured, otherwise Yjs P2P WebRTC mode
  const syncArgs = { boardId: id, userId: user?.uid, userName: user?.displayName || user?.email };

  const firebaseSync = useRealtimeSync(syncArgs);
  const yjsSync      = useYjsSync(syncArgs);

  const {
    saveStatus,
    remoteElements,
    collaborators,
    isPublic,
    togglePublic,
    triggerSave,
    sessionColor,
    isP2P = false,
  } = isFirebaseConfigured ? firebaseSync : yjsSync;

  // ── Apply remote changes to Excalidraw canvas ─────────────────────
  useEffect(() => {
    if (remoteElements !== null && excalidrawAPI) {
      excalidrawAPI.updateScene({ elements: remoteElements });
    }
  }, [remoteElements, excalidrawAPI]);

  // ── Canvas entrance animation ─────────────────────────────────────
  useEffect(() => {
    if (!loading && initialData) {
      setTimeout(() => setCanvasVisible(true), 80);
      setTimeout(() => setShowHints(true), 1000);
      setTimeout(() => setShowHints(false), 5500);
    }
  }, [loading, initialData]);

  // ── Load board data ───────────────────────────────────────────────
  useEffect(() => {
    if (!isFirebaseConfigured) { loadLocal(); return; }
    if (user) { loadFirestore(user.uid); return; }
    navigate('/login');
  }, [id, user]);

  const loadLocal = () => {
    try {
      const boards = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      const b = boards.find(b => b.id === id);
      setBoardName(b?.name || 'Untitled Board');
      setInitialData({ elements: b?.elements || [], appState: b?.appState || {} });
      setElements(b?.elements || []);
    } catch { setInitialData({ elements: [], appState: {} }); }
    finally { setLoading(false); }
  };

  const loadFirestore = async (uid) => {
    try {
      const snap = await getDoc(doc(db, 'boards', id));
      if (!snap.exists()) { navigate('/'); return; }
      // Allow access if owner or board is public
      const data = snap.data();
      if (data.uid !== uid && !data.isPublic) { navigate('/'); return; }
      setBoardName(data.name || 'Untitled Board');
      setInitialData({ elements: data.elements || [], appState: data.appState || {} });
      setElements(data.elements || []);
      setAppState(data.appState || {});
    } catch { setInitialData({ elements: [], appState: {} }); }
    finally { setLoading(false); }
  };

  // ── onChange: save locally + trigger Firestore sync ──────────────
  const handleChange = useCallback((els, state) => {
    setElements(els); setAppState(state);

    // Always persist to localStorage immediately
    if (!isFirebaseConfigured) {
      try {
        const boards = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
        localStorage.setItem(LOCAL_KEY, JSON.stringify(
          boards.map(b => b.id === id ? { ...b, elements: els, appState: state, updatedAt: new Date().toISOString() } : b)
        ));
      } catch { /* silent */ }
    } else {
      // Debounced Firestore save via useRealtimeSync
      triggerSave(els, state);
    }
  }, [id, triggerSave]);

  // ── Rename board ──────────────────────────────────────────────────
  const saveName = async (name) => {
    setEditingName(false);
    if (!name?.trim()) return;
    setBoardName(name);
    if (!isFirebaseConfigured) {
      const boards = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      localStorage.setItem(LOCAL_KEY, JSON.stringify(boards.map(b => b.id === id ? { ...b, name } : b)));
      return;
    }
    try {
      const { updateDoc, doc: fDoc, serverTimestamp } = await import('firebase/firestore');
      await updateDoc(fDoc(db, 'boards', id), { name, updatedAt: serverTimestamp() });
    } catch { /* silent */ }
  };

  const elementCount = elements.filter(e => !e.isDeleted).length;

  if (loading || !initialData) return <Loader />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', fontFamily: 'var(--font-sans)', background: 'var(--bg-base)' }}>

      {/* ══════════════ DORAEMON HEADER ══════════════ */}
      <header style={h.bar}>
        {/* Wavy bottom edge */}
        <svg style={{ position: 'absolute', bottom: -10, left: 0, width: '100%', height: 10, display: 'block', pointerEvents: 'none' }} viewBox="0 0 1440 10" preserveAspectRatio="none">
          <path d="M0,0 Q360,10 720,5 T1440,0 L1440,10 L0,10 Z" fill="#00A8E8" opacity="0.25" />
        </svg>

        {/* LEFT */}
        <div style={h.left}>
          <Link to="/" style={h.backBtn} className="dora-back" title="Dashboard">
            <svg width="14" height="14" fill="none" stroke="white" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6" /></svg>
          </Link>

          <PocketLogo size={32} />
          <div style={h.sep} />

          {editingName ? (
            <input
              style={h.nameInput}
              defaultValue={boardName}
              onBlur={e => saveName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setEditingName(false); }}
              autoFocus
            />
          ) : (
            <button style={h.nameBtn} className="dora-name" onClick={() => setEditingName(true)}>
              {boardName} <span style={{ opacity: 0.5, fontSize: 12 }}>✎</span>
            </button>
          )}

          <div style={h.countBadge}>
            <span style={{ fontWeight: 900, color: 'white', fontSize: 12 }}>{elementCount}</span>
            <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: 600 }}>{elementCount === 1 ? 'item' : 'items'}</span>
          </div>
        </div>

        {/* CENTER */}
        <div style={h.center}>
          <SaveChip status={isFirebaseConfigured ? saveStatus : 'idle'} />
          {collaborators.length > 0 && (
            <CollabAvatars collaborators={collaborators} myColor={sessionColor} />
          )}
        </div>

        {/* RIGHT */}
        <div style={h.right}>
          {/* History */}
          <button
            style={{ ...h.btn, ...(showHistory ? h.btnActive : {}) }}
            className="dora-btn"
            onClick={() => setShowHistory(v => !v)}
          >
            <Bell size={13} />
            <span>History</span>
          </button>

          {/* Theme */}
          <button style={h.iconBtn} className="dora-btn" onClick={toggleTheme}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>

          {/* Share ← THE MAIN BUTTON */}
          <button style={h.shareBtn} className="dora-share" onClick={() => setShowShare(true)}>
            <svg width="13" height="13" fill="none" stroke="white" strokeWidth="2.5" viewBox="0 0 24 24">
              <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>Share{collaborators.length > 0 ? ` · ${collaborators.length + 1} online` : ''}</span>
          </button>
        </div>
      </header>

      {/* ══════════════ CANVAS ══════════════ */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', paddingTop: 4 }}>
        <div style={{ position: 'absolute', inset: 0, opacity: canvasVisible ? 1 : 0, transform: canvasVisible ? 'scale(1)' : 'scale(0.98)', transition: 'opacity 0.5s ease, transform 0.55s cubic-bezier(0.22,1,0.36,1)' }}>
          <Excalidraw
            excalidrawAPI={api => setExcalidrawAPI(api)}
            theme={theme}
            initialData={initialData}
            onChange={handleChange}
          />
        </div>

        {/* Keyboard hint */}
        <div style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', background: 'rgba(0,120,180,0.85)', backdropFilter: 'blur(8px)', border: '2px solid rgba(255,255,255,0.3)', borderRadius: 99, padding: '6px 18px', zIndex: 20, transition: 'opacity 0.4s', opacity: showHints ? 1 : 0, pointerEvents: 'none', whiteSpace: 'nowrap' }}>
          <span style={{ fontSize: 12, color: 'white', fontWeight: 700 }}>
            💡 Space+Drag to pan · Ctrl+Scroll to zoom · Ctrl+Z to undo
          </span>
        </div>

        {/* History Drawer */}
        {showHistory && (
          <VersionHistory
            boardId={id}
            onRestore={els => { excalidrawAPI?.updateScene({ elements: els }); setShowHistory(false); }}
            onClose={() => setShowHistory(false)}
          />
        )}
      </div>

      {/* ══════════════ SHARE MODAL ══════════════ */}
      {showShare && (
        <ShareModal
          boardId={id}
          boardName={boardName}
          isPublic={isPublic}
          onTogglePublic={togglePublic}
          collaborators={collaborators}
          myColor={sessionColor}
          isP2P={isP2P}
          onClose={() => setShowShare(false)}
        />
      )}

      <style>{`
        @keyframes float       { 0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)} }
        @keyframes bounce      { 0%,80%,100%{transform:scale(0)}40%{transform:scale(1)} }
        @keyframes bellRing    { 0%,100%{transform:rotate(0)}15%{transform:rotate(18deg)}30%{transform:rotate(-16deg)}45%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}75%{transform:rotate(4deg)} }
        @keyframes presencePulse { 0%,100%{opacity:0.6;transform:scale(0.9)}50%{opacity:1;transform:scale(1.1)} }
        @keyframes headerDrop  { from{opacity:0;transform:translateY(-30px)} to{opacity:1;transform:translateY(0)} }
        header { animation: headerDrop 0.5s cubic-bezier(0.34,1.56,0.64,1); }
        .dora-back:hover  { background: rgba(255,255,255,0.28) !important; transform: scale(1.08) !important; }
        .dora-back        { transition: background 0.15s, transform 0.15s !important; }
        .dora-name:hover  { background: rgba(255,255,255,0.2) !important; }
        .dora-name        { transition: background 0.15s !important; }
        .dora-btn:hover   { background: rgba(255,255,255,0.28) !important; transform: translateY(-2px) scale(1.03) !important; box-shadow: 0 4px 14px rgba(0,0,0,0.18) !important; }
        .dora-btn         { transition: all 0.15s !important; }
        .dora-share:hover { background: #c0392b !important; transform: translateY(-2px) scale(1.04) !important; box-shadow: 0 6px 22px rgba(232,64,64,0.5) !important; }
        .dora-share       { transition: all 0.18s !important; }
      `}</style>
    </div>
  );
}

/* ── Header Styles ────────────────────────────────────────── */
const h = {
  bar: {
    height: 58, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0 16px',
    background: 'linear-gradient(135deg, #00A8E8 0%, #0099CC 55%, #0077B6 100%)',
    flexShrink: 0, zIndex: 20, gap: 12, position: 'relative',
    boxShadow: '0 4px 20px rgba(0,168,232,0.3)',
  },
  left:   { display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  center: { display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 },
  right:  { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 },
  backBtn: {
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    width: 32, height: 32, borderRadius: 10,
    background: 'rgba(255,255,255,0.18)', border: '2px solid rgba(255,255,255,0.25)',
    color: 'white', textDecoration: 'none', flexShrink: 0,
  },
  sep: { width: 1, height: 22, background: 'rgba(255,255,255,0.25)', flexShrink: 0 },
  nameBtn: {
    background: 'rgba(255,255,255,0.15)', border: '2px solid rgba(255,255,255,0.2)',
    borderRadius: 10, display: 'flex', alignItems: 'center', gap: 5,
    padding: '5px 10px', cursor: 'pointer', fontFamily: 'var(--font-sans)',
    maxWidth: 240, fontSize: 14, fontWeight: 800, color: 'white', letterSpacing: '-0.01em',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
  nameInput: {
    fontSize: 14, fontWeight: 800, color: '#003F5C', background: 'white',
    border: '3px solid rgba(255,255,255,0.8)', borderRadius: 10, padding: '5px 12px',
    fontFamily: 'var(--font-sans)', outline: 'none', width: 240,
    boxShadow: '0 0 0 4px rgba(255,255,255,0.25)', letterSpacing: '-0.01em',
  },
  countBadge: {
    display: 'flex', alignItems: 'center', gap: 4,
    padding: '3px 10px', background: 'rgba(255,255,255,0.15)',
    border: '2px solid rgba(255,255,255,0.2)', borderRadius: 99, flexShrink: 0,
  },
  btn: {
    display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px',
    background: 'rgba(255,255,255,0.15)', border: '2px solid rgba(255,255,255,0.2)',
    borderRadius: 10, color: 'white', fontSize: 12, fontWeight: 700,
    cursor: 'pointer', fontFamily: 'var(--font-sans)',
  },
  btnActive: { background: 'rgba(255,208,0,0.3)', borderColor: 'rgba(255,208,0,0.6)' },
  iconBtn: {
    width: 34, height: 34, borderRadius: 10,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'rgba(255,255,255,0.15)', border: '2px solid rgba(255,255,255,0.2)',
    color: 'white', fontSize: 15, cursor: 'pointer',
  },
  shareBtn: {
    display: 'flex', alignItems: 'center', gap: 7, padding: '6px 16px',
    background: '#E84040', border: '2px solid rgba(255,255,255,0.2)',
    borderRadius: 10, color: 'white', fontSize: 12, fontWeight: 800,
    cursor: 'pointer', fontFamily: 'var(--font-sans)',
    boxShadow: '0 4px 14px rgba(232,64,64,0.4)', letterSpacing: '0.01em',
    whiteSpace: 'nowrap',
  },
};
