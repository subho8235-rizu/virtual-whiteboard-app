import { useState, useRef, useEffect, useCallback } from 'react';
import { doc, updateDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';

const DEBOUNCE_MS = 3000;
const MAX_VERSIONS = 50;

/**
 * Saves Excalidraw state to Firestore with debouncing.
 * Falls back to localStorage if Firebase is not configured.
 */
export function useAutoSave(boardId, elements, appState) {
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const timerRef = useRef(null);
  const lastSavedRef = useRef(null);

  const saveToLocalStorage = useCallback((els, state) => {
    try {
      const data = { elements: els, appState: state, savedAt: new Date().toISOString() };
      localStorage.setItem(`board-${boardId}`, JSON.stringify(data));
      setSaveStatus('saved');
    } catch (e) {
      setSaveStatus('error');
    }
  }, [boardId]);

  const saveToFirestore = useCallback(async (els, state) => {
    if (!boardId || !db) return;
    setSaveStatus('saving');
    try {
      const boardRef = doc(db, 'boards', boardId);
      const elementsData = JSON.parse(JSON.stringify(els));
      const stateData = {
        viewBackgroundColor: state?.viewBackgroundColor,
        theme: state?.theme,
      };

      await updateDoc(boardRef, {
        elements: elementsData,
        appState: stateData,
        updatedAt: serverTimestamp(),
      });

      // Write version snapshot
      const versionsRef = collection(db, 'boards', boardId, 'versions');
      await addDoc(versionsRef, {
        elements: elementsData,
        createdAt: serverTimestamp(),
        elementCount: elementsData.length,
      });

      // Prune versions older than MAX_VERSIONS is handled server-side or via a Cloud Function
      setSaveStatus('saved');
      lastSavedRef.current = Date.now();
    } catch (err) {
      console.error('[AutoSave] Firestore error:', err);
      setSaveStatus('error');
    }
  }, [boardId]);

  useEffect(() => {
    if (!elements || elements.length === 0) return;
    setSaveStatus('saving');

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (isFirebaseConfigured && boardId) {
        saveToFirestore(elements, appState);
      } else {
        saveToLocalStorage(elements, appState);
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timerRef.current);
  }, [elements, appState, boardId, saveToFirestore, saveToLocalStorage]);

  return saveStatus;
}
