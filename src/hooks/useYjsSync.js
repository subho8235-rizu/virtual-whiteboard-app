import { useState, useEffect, useRef, useCallback } from 'react';
import * as Y from 'yjs';
import { WebrtcProvider } from 'y-webrtc';

// ── Session identity (stable per tab) ──────────────────────────────────────
const SESSION_COLORS = [
  '#E84040', '#00A8E8', '#FFD000', '#6BCB77', '#9B59FF',
  '#FF6B9D', '#FF7043', '#00C9C8', '#F39C12', '#8E44AD',
];

function makeSessionId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getSessionColor(sid) {
  let h = 0;
  for (let i = 0; i < sid.length; i++) h = (h * 31 + sid.charCodeAt(i)) & 0xffffffff;
  return SESSION_COLORS[Math.abs(h) % SESSION_COLORS.length];
}

// Stable per-tab session
const SESSION_ID    = makeSessionId();
const SESSION_COLOR = getSessionColor(SESSION_ID);

// Public free signaling servers for y-webrtc
const SIGNALING_SERVERS = [
  'wss://signaling.yjs.dev',
  'wss://y-webrtc-signaling-eu.herokuapp.com',
  'wss://y-webrtc-signaling-us.herokuapp.com',
];

const LOCAL_KEY = 'local-boards';
const SAVE_DEBOUNCE_MS = 1500;

/**
 * useYjsSync
 *
 * Real-time P2P collaboration via Yjs + y-webrtc (WebRTC).
 * No Firebase / backend required — board ID is the room key.
 *
 * Returns same interface as useRealtimeSync so Whiteboard.jsx
 * can use either hook interchangeably.
 */
export function useYjsSync({ boardId, userId, userName }) {
  const ydocRef     = useRef(null);
  const providerRef = useRef(null);
  const saveTimer   = useRef(null);
  const ignoreRemote = useRef(false); // prevent echo on self-edit

  const [saveStatus,      setSaveStatus]      = useState('idle');
  const [remoteElements,  setRemoteElements]  = useState(null);
  const [collaborators,   setCollaborators]   = useState([]);
  const [isPublic,        setIsPublic]        = useState(true); // always "public" in P2P mode

  // ── Bootstrap Yjs doc + WebRTC provider ──────────────────────────────────
  useEffect(() => {
    if (!boardId) return;

    // Create shared Yjs document — room name = boardId
    const ydoc = new Y.Doc();
    ydocRef.current = ydoc;

    // Shared array that holds Excalidraw elements (serialized as JSON string)
    const yElements = ydoc.getArray('elements');

    // WebRTC provider (connects to free public signaling servers)
    let provider;
    try {
      provider = new WebrtcProvider(`whiteboard-room-${boardId}`, ydoc, {
        signaling: SIGNALING_SERVERS,
        // awareness carries presence data (cursor, name, color, etc.)
        maxConns: 20,
      });
      providerRef.current = provider;
    } catch (err) {
      console.warn('[YjsSync] WebRTC provider failed to start:', err);
      return;
    }

    // ── Set my own awareness fields ────────────────────────────────────
    provider.awareness.setLocalStateField('user', {
      sessionId:   SESSION_ID,
      userId:      userId || 'anon',
      displayName: userName || 'Guest',
      color:       SESSION_COLOR,
    });

    // ── Listen for collaborator presence changes ────────────────────────
    const onAwarenessChange = () => {
      const states = [...provider.awareness.getStates().entries()];
      const others = states
        .filter(([clientId]) => clientId !== ydoc.clientID)
        .map(([, state]) => state.user)
        .filter(Boolean);
      setCollaborators(others);
    };

    provider.awareness.on('change', onAwarenessChange);

    // ── Listen for remote element changes ──────────────────────────────
    const onYElementsChange = (_event, transaction) => {
      // Skip if we caused this change
      if (transaction.local) return;

      const raw = yElements.toArray();
      if (raw.length === 0) return;

      try {
        // Elements are stored as a single JSON string at index 0
        const elements = JSON.parse(raw[0]);
        ignoreRemote.current = true;
        setRemoteElements(elements);
        setTimeout(() => { ignoreRemote.current = false; }, 50);
      } catch { /* ignore malformed data */ }
    };

    yElements.observe(onYElementsChange);

    return () => {
      provider.awareness.off('change', onAwarenessChange);
      yElements.unobserve(onYElementsChange);
      provider.destroy();
      ydoc.destroy();
      ydocRef.current   = null;
      providerRef.current = null;
    };
  }, [boardId, userId, userName]);

  // ── Debounced save: write to Yjs (→ peers) + localStorage ───────────────
  const triggerSave = useCallback((elements, appState) => {
    if (!boardId) return;
    if (ignoreRemote.current) return; // don't echo remote changes back

    setSaveStatus('saving');
    clearTimeout(saveTimer.current);

    saveTimer.current = setTimeout(() => {
      try {
        // 1. Persist to localStorage (offline resilience)
        const boards = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
        localStorage.setItem(LOCAL_KEY, JSON.stringify(
          boards.map(b =>
            b.id === boardId
              ? { ...b, elements, appState, updatedAt: new Date().toISOString() }
              : b
          )
        ));

        // 2. Broadcast to Yjs peers
        if (ydocRef.current) {
          const yElements = ydocRef.current.getArray('elements');
          ydocRef.current.transact(() => {
            yElements.delete(0, yElements.length);
            yElements.push([JSON.stringify(elements)]);
          });
        }

        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2500);
      } catch (err) {
        console.error('[YjsSync] save error:', err);
        setSaveStatus('error');
        setTimeout(() => setSaveStatus('idle'), 4000);
      }
    }, SAVE_DEBOUNCE_MS);
  }, [boardId]);

  // ── togglePublic is a no-op in P2P mode (all rooms are "public" by URL) ──
  const togglePublic = useCallback(async () => {
    setIsPublic(v => !v); // local toggle only — cosmetic
  }, []);

  return {
    saveStatus,
    remoteElements,
    collaborators,
    isPublic,
    togglePublic,
    triggerSave,
    sessionColor: SESSION_COLOR,
    isP2P: true,
  };
}
