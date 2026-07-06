import { useState, useEffect, useRef, useCallback } from 'react';
import {
  doc, onSnapshot, updateDoc, setDoc, deleteDoc,
  collection, serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';

const SAVE_DEBOUNCE_MS = 2000;
const PRESENCE_INTERVAL_MS = 15000;
const PRESENCE_TTL_MS = 25000;

// Stable random color per session
const SESSION_COLORS = [
  '#E84040','#00A8E8','#FFD000','#6BCB77','#9B59FF',
  '#FF6B9D','#FF7043','#00C9C8','#F39C12','#8E44AD',
];

function getSessionColor(sid) {
  let h = 0;
  for (let i = 0; i < sid.length; i++) h = (h * 31 + sid.charCodeAt(i)) & 0xffffffff;
  return SESSION_COLORS[Math.abs(h) % SESSION_COLORS.length];
}

/**
 * useRealtimeSync
 *
 * Handles:
 * 1. Real-time element sync via Firestore onSnapshot (remote → local canvas)
 * 2. Debounced saves (local edits → Firestore)
 * 3. Presence tracking (who's online)
 * 4. isPublic toggle
 *
 * Returns null-safe values usable in local (non-Firebase) mode.
 */
export function useRealtimeSync({ boardId, userId, userName }) {
  const sessionId = useRef(Math.random().toString(36).slice(2) + Date.now().toString(36));
  const sessionColor = useRef(getSessionColor(sessionId.current));
  const saveTimer = useRef(null);

  const [saveStatus, setSaveStatus] = useState('idle');  // 'idle'|'saving'|'saved'|'error'
  const [remoteElements, setRemoteElements] = useState(null); // non-null = remote update
  const [collaborators, setCollaborators] = useState([]);
  const [isPublic, setIsPublicState] = useState(false);

  // ── Firestore: listen for remote element changes ──────────────────
  useEffect(() => {
    if (!isFirebaseConfigured || !boardId) return;

    const boardRef = doc(db, 'boards', boardId);
    const unsub = onSnapshot(boardRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();

      // Sync isPublic flag
      setIsPublicState(!!data.isPublic);

      // Only update canvas if the change came from a DIFFERENT session
      if (data.lastEditorSession && data.lastEditorSession !== sessionId.current) {
        setRemoteElements(data.elements || []);
      }
    }, (err) => {
      console.error('[RealtimeSync] onSnapshot error:', err);
    });

    return () => unsub();
  }, [boardId]);

  // ── Presence: write my presence every PRESENCE_INTERVAL_MS ───────
  useEffect(() => {
    if (!isFirebaseConfigured || !boardId) return;

    const presenceRef = doc(db, 'boards', boardId, 'presence', sessionId.current);

    const writePresence = () => {
      setDoc(presenceRef, {
        sessionId: sessionId.current,
        userId: userId || 'anon',
        displayName: userName || 'Guest',
        color: sessionColor.current,
        lastSeen: serverTimestamp(),
      }).catch(() => {});
    };

    writePresence();
    const interval = setInterval(writePresence, PRESENCE_INTERVAL_MS);

    return () => {
      clearInterval(interval);
      deleteDoc(presenceRef).catch(() => {});
    };
  }, [boardId, userId, userName]);

  // ── Presence: listen for other collaborators ──────────────────────
  useEffect(() => {
    if (!isFirebaseConfigured || !boardId) return;

    const presenceCol = collection(db, 'boards', boardId, 'presence');
    const unsub = onSnapshot(presenceCol, (snap) => {
      const now = Date.now();
      const others = snap.docs
        .filter(d => d.id !== sessionId.current)
        .filter(d => {
          const ms = d.data().lastSeen?.toMillis?.() || 0;
          return (now - ms) < PRESENCE_TTL_MS;
        })
        .map(d => d.data());
      setCollaborators(others);
    });

    return () => unsub();
  }, [boardId]);

  // ── Debounced save to Firestore ───────────────────────────────────
  const triggerSave = useCallback((elements, appState) => {
    if (!isFirebaseConfigured || !boardId) return;

    setSaveStatus('saving');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await updateDoc(doc(db, 'boards', boardId), {
          elements,
          appState: { viewBackgroundColor: appState?.viewBackgroundColor },
          lastEditorSession: sessionId.current,
          updatedAt: serverTimestamp(),
        });
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2500);
      } catch (err) {
        console.error('[RealtimeSync] save error:', err);
        setSaveStatus('error');
        setTimeout(() => setSaveStatus('idle'), 4000);
      }
    }, SAVE_DEBOUNCE_MS);
  }, [boardId]);

  // ── Toggle isPublic on Firestore ──────────────────────────────────
  const togglePublic = useCallback(async (newValue) => {
    if (!isFirebaseConfigured || !boardId) return;
    try {
      await updateDoc(doc(db, 'boards', boardId), { isPublic: newValue });
      setIsPublicState(newValue);
    } catch (err) {
      console.error('[RealtimeSync] togglePublic error:', err);
    }
  }, [boardId]);

  return {
    saveStatus,
    remoteElements,
    collaborators,
    isPublic,
    togglePublic,
    triggerSave,
    sessionColor: sessionColor.current,
  };
}
