import React, { useEffect, useState } from 'react';
import { collection, getDocs, orderBy, query, limit } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';

export default function VersionHistory({ boardId, onRestore, onClose }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restoringId, setRestoringId] = useState(null);

  useEffect(() => {
    loadVersions();
  }, [boardId]);

  const loadVersions = async () => {
    if (!isFirebaseConfigured) {
      setLoading(false);
      return;
    }
    try {
      const q = query(
        collection(db, 'boards', boardId, 'versions'),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const snap = await getDocs(q);
      setVersions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = (v) => {
    setRestoringId(v.id);
    onRestore(v.elements || []);
  };

  const formatDate = (val) => {
    if (!val) return '—';
    const d = val.toDate ? val.toDate() : new Date(val);
    const diff = (Date.now() - d) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <>
      {/* Overlay */}
      <div style={s.overlay} onClick={onClose} />

      {/* Drawer */}
      <div style={s.drawer}>
        <div style={s.drawerHeader}>
          <h2 style={s.drawerTitle}>Version History</h2>
          <button style={s.closeBtn} onClick={onClose}>✕</button>
        </div>

        <div style={s.scrollArea}>
          {!isFirebaseConfigured && (
            <div style={s.notice}>
              <div style={{ fontSize: 22, marginBottom: 8 }}>🔒</div>
              <p>Version history requires Firebase. Add your <code>.env</code> credentials to enable it.</p>
            </div>
          )}

          {isFirebaseConfigured && loading && (
            <div style={s.notice}>
              <div style={s.spinner} />
            </div>
          )}

          {isFirebaseConfigured && !loading && versions.length === 0 && (
            <div style={s.notice}>
              <div style={{ fontSize: 22, marginBottom: 8 }}>📋</div>
              <p>No versions saved yet. Versions are created automatically every time you draw.</p>
            </div>
          )}

          {isFirebaseConfigured && versions.map((v, i) => (
            <div key={v.id} style={s.versionItem}>
              <div style={s.versionIcon}>{i === 0 ? '★' : '◌'}</div>
              <div style={{ flex: 1 }}>
                <div style={s.versionTime}>{formatDate(v.createdAt)}</div>
                <div style={s.versionMeta}>{v.elementCount ?? '?'} elements</div>
              </div>
              <button
                style={{ ...s.restoreBtn, ...(restoringId === v.id ? s.restoreBtnActive : {}) }}
                onClick={() => handleRestore(v)}
              >
                {restoringId === v.id ? 'Restoring…' : 'Restore'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

const s = {
  overlay: {
    position: 'absolute', inset: 0,
    background: 'rgba(0,0,0,0.25)',
    zIndex: 40,
  },
  drawer: {
    position: 'absolute', top: 0, right: 0, bottom: 0,
    width: 280,
    background: 'var(--bg-secondary)',
    borderLeft: '1px solid var(--border-color)',
    zIndex: 50,
    display: 'flex', flexDirection: 'column',
    boxShadow: '-10px 0 30px rgba(0,0,0,0.12)',
    animation: 'slideIn 0.2s ease',
  },
  drawerHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '16px 16px',
    borderBottom: '1px solid var(--border-color)',
    flexShrink: 0,
  },
  drawerTitle: { fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.01em' },
  closeBtn: {
    background: 'none', border: 'none', cursor: 'pointer',
    color: 'var(--text-muted)', fontSize: 14, padding: 4,
    borderRadius: 6, lineHeight: 1,
  },
  scrollArea: { flex: 1, overflowY: 'auto', padding: '8px 0' },
  notice: {
    padding: '40px 20px',
    textAlign: 'center',
    color: 'var(--text-muted)',
    fontSize: 13,
    lineHeight: 1.6,
    display: 'flex', flexDirection: 'column', alignItems: 'center',
  },
  versionItem: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '10px 16px',
    borderBottom: '1px solid var(--border-color)',
    transition: 'background 0.15s',
  },
  versionIcon: { fontSize: 14, color: 'var(--text-muted)', flexShrink: 0 },
  versionTime: { fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' },
  versionMeta: { fontSize: 11, color: 'var(--text-muted)', marginTop: 2 },
  restoreBtn: {
    padding: '4px 10px',
    background: 'var(--bg-tertiary)',
    border: '1px solid var(--border-color)',
    borderRadius: 6,
    fontSize: 11, fontWeight: 500,
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    fontFamily: 'var(--font-sans)',
    flexShrink: 0,
    transition: 'background 0.15s',
  },
  restoreBtnActive: { opacity: 0.6, cursor: 'not-allowed' },
  spinner: {
    width: 24, height: 24, borderRadius: '50%',
    border: '2px solid var(--border-color)',
    borderTopColor: 'var(--brand-500)',
    animation: 'spin 0.8s linear infinite',
  },
};
