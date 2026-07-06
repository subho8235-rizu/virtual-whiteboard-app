import React, { useState, useEffect } from 'react';
import { isFirebaseConfigured } from '../firebase';

/* ── Presence Avatar ──────────────────────────────────────── */
function PresenceAvatar({ name, color, isYou = false }) {
  const initials = isYou ? 'YOU' : (name || '?')[0].toUpperCase();
  return (
    <div style={{ position: 'relative', display: 'inline-block' }} title={isYou ? 'You' : name}>
      <div style={{
        width: 32, height: 32, borderRadius: '50%',
        background: color || '#00A8E8',
        border: '2px solid white',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: isYou ? 8 : 13, fontWeight: 900, color: 'white',
        boxShadow: `0 2px 8px ${color}55`,
        fontFamily: 'var(--font-sans)',
      }}>
        {initials}
      </div>
      {/* Online pulse dot */}
      <div style={{
        position: 'absolute', bottom: 0, right: 0,
        width: 9, height: 9, borderRadius: '50%',
        background: '#6BF0A0',
        border: '2px solid white',
        animation: 'presencePulse 2s ease-in-out infinite',
      }} />
    </div>
  );
}

/* ── Toggle Switch ────────────────────────────────────────── */
function Toggle({ on, onChange, disabled }) {
  return (
    <button
      onClick={() => !disabled && onChange(!on)}
      disabled={disabled}
      style={{
        width: 46, height: 26, borderRadius: 99,
        background: on ? 'linear-gradient(135deg, #00A8E8, #0077B6)' : '#E5E7EB',
        border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        position: 'relative', flexShrink: 0,
        transition: 'background 0.25s',
        boxShadow: on ? '0 2px 10px rgba(0,168,232,0.4)' : 'none',
      }}
    >
      <div style={{
        width: 20, height: 20, borderRadius: '50%',
        background: 'white',
        position: 'absolute', top: 3,
        left: on ? 23 : 3,
        transition: 'left 0.25s cubic-bezier(0.34,1.56,0.64,1)',
        boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
      }} />
    </button>
  );
}

/* ════════════════════════════════════════════════════════
   SHARE MODAL
════════════════════════════════════════════════════════ */
export default function ShareModal({
  boardId, boardName,
  isPublic, onTogglePublic,
  collaborators = [],
  myColor = '#00A8E8',
  isP2P = false,
  onClose,
}) {
  const [copied, setCopied] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [visible, setVisible] = useState(false);
  const url = window.location.href;

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: url });
      document.body.appendChild(ta); ta.select(); document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleTogglePublic = async (newVal) => {
    setToggling(true);
    await onTogglePublic(newVal);
    setToggling(false);
  };

  return (
    <>
      <div style={{ ...s.overlay, opacity: visible ? 1 : 0 }} onClick={onClose} />

      <div style={{
        ...s.modal,
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0) scale(1)' : 'translateY(20px) scale(0.95)',
      }}>
        {/* ── Header ── */}
        <div style={s.header}>
          <div style={s.headerBell}>📡</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={s.title}>Share Board</h2>
            <p style={s.subtitle} title={boardName}>"{boardName}"</p>
          </div>

          {/* P2P badge — shown when in WebRTC mode */}
          {isP2P && (
            <div
              style={s.p2pBadge}
              title="Real-time peer-to-peer via WebRTC — no server needed"
            >
              🌐 P2P
            </div>
          )}

          <button style={s.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* ── Body ── */}
        <div style={s.body}>

          {/* ── Board Link ── */}
          <section style={s.section}>
            <div style={s.sectionLabel}>🔗 Board Link</div>
            <div style={s.linkRow}>
              <div style={s.linkBox}>{url}</div>
              <button
                style={{ ...s.copyBtn, ...(copied ? s.copiedBtn : {}) }}
                onClick={copyLink}
              >
                {copied ? '✓ Copied!' : 'Copy'}
              </button>
            </div>
          </section>

          {/* ── Access Level ── */}
          <section style={s.section}>
            <div style={s.sectionLabel}>🔒 Access</div>

            {isP2P ? (
              /* P2P mode: always open to anyone with the URL via WebRTC */
              <div style={s.p2pAccessBox}>
                <span style={{ fontSize: 24, flexShrink: 0 }}>🤝</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1A2E', marginBottom: 3, letterSpacing: '-0.01em' }}>
                    🌍 Anyone with the link can join
                  </div>
                  <div style={{ fontSize: 11, color: '#6B7280', fontWeight: 600 }}>
                    Real-time WebRTC · no login required · end-to-end synced
                  </div>
                </div>
              </div>
            ) : (
              /* Firebase mode: owner-controlled public/private toggle */
              <>
                <div style={s.accessRow}>
                  <div style={{ flex: 1 }}>
                    <div style={s.accessTitle}>
                      {isPublic ? '🌍 Anyone with the link' : '🔐 Private — only you'}
                    </div>
                    <div style={s.accessDesc}>
                      {isPublic
                        ? 'Anyone can open and edit this board in real-time'
                        : 'Only you can open this board'}
                    </div>
                  </div>
                  <Toggle on={isPublic} onChange={handleTogglePublic} disabled={toggling} />
                </div>

                {isPublic && (
                  <div style={s.ruleWarning}>
                    <span>⚙️</span>
                    <span>
                      Paste this into your <strong>Firestore Rules</strong> for public access:<br />
                      <code style={{ fontSize: 10, color: '#0077B6' }}>
                        allow read: if resource.data.isPublic == true || request.auth.uid == resource.data.uid;
                      </code>
                    </span>
                  </div>
                )}
              </>
            )}
          </section>

          {/* ── Live Collaborators ── */}
          <section style={s.section}>
            <div style={s.sectionLabel}>
              👥 On this board now
              <span style={s.onlineCount}>{collaborators.length + 1} online</span>
            </div>

            <div style={s.presenceList}>
              {/* You */}
              <div style={s.presenceRow}>
                <PresenceAvatar name="You" color={myColor} isYou />
                <div style={s.presenceInfo}>
                  <div style={s.presenceName}>You (this session)</div>
                  <div style={s.presenceStatus}>● Active now</div>
                </div>
              </div>

              {collaborators.map((c, i) => (
                <div key={i} style={{ ...s.presenceRow, animationDelay: `${i * 80}ms` }} className="share-collab">
                  <PresenceAvatar name={c.displayName} color={c.color} />
                  <div style={s.presenceInfo}>
                    <div style={s.presenceName}>{c.displayName || 'Guest'}</div>
                    <div style={s.presenceStatus}>● Active now</div>
                  </div>
                </div>
              ))}

              {collaborators.length === 0 && (
                <div style={s.emptyPresence}>
                  <span style={{ fontSize: 24 }}>🚀</span>
                  <span>Share the link above to invite collaborators!</span>
                </div>
              )}
            </div>
          </section>

        </div>
      </div>

      <style>{`
        @keyframes float { 0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)} }
        @keyframes presencePulse { 0%,100%{opacity:0.6;transform:scale(0.9)}50%{opacity:1;transform:scale(1.1)} }
        @keyframes shareCollabIn { from{opacity:0;transform:translateX(-10px)} to{opacity:1;transform:translateX(0)} }
        .share-collab { animation: shareCollabIn 0.3s ease both; }
      `}</style>
    </>
  );
}

const s = {
  overlay: {
    position: 'fixed', inset: 0,
    background: 'rgba(0,50,90,0.35)',
    backdropFilter: 'blur(6px)',
    zIndex: 100,
    transition: 'opacity 0.2s',
  },
  modal: {
    position: 'fixed', top: '50%', left: '50%',
    transform: 'translateX(-50%) translateY(-50%)',
    width: '90%', maxWidth: 440,
    background: 'white',
    borderRadius: 22,
    boxShadow: '0 24px 60px rgba(0,100,180,0.25), 0 0 0 1px rgba(0,168,232,0.1)',
    zIndex: 101,
    overflow: 'hidden',
    transition: 'opacity 0.25s cubic-bezier(0.22,1,0.36,1), transform 0.25s cubic-bezier(0.22,1,0.36,1)',
    fontFamily: 'var(--font-sans)',
  },
  header: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '18px 20px 16px',
    background: 'linear-gradient(135deg, #00A8E8, #0077B6)',
    borderBottom: '2px solid rgba(255,255,255,0.1)',
  },
  headerBell: {
    width: 40, height: 40, borderRadius: 12,
    background: 'rgba(255,255,255,0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 20, flexShrink: 0,
    border: '2px solid rgba(255,255,255,0.25)',
  },
  title: { fontSize: 17, fontWeight: 900, color: 'white', letterSpacing: '-0.02em' },
  subtitle: {
    fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 600,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  },
  closeBtn: {
    background: 'rgba(255,255,255,0.2)', border: 'none', cursor: 'pointer',
    color: 'white', width: 30, height: 30, borderRadius: 8,
    fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center',
    flexShrink: 0, fontFamily: 'var(--font-sans)',
  },
  /* P2P badge shown in header when in WebRTC mode */
  p2pBadge: {
    fontSize: 10, fontWeight: 800, color: 'white',
    background: 'rgba(107,240,160,0.3)',
    border: '1.5px solid rgba(107,240,160,0.6)',
    borderRadius: 8, padding: '3px 8px',
    letterSpacing: '0.04em', flexShrink: 0,
  },
  body: { padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: 16 },
  section: { display: 'flex', flexDirection: 'column', gap: 8 },
  sectionLabel: {
    fontSize: 11, fontWeight: 800, color: '#6B7280',
    textTransform: 'uppercase', letterSpacing: '0.06em',
    display: 'flex', alignItems: 'center', gap: 8,
  },
  onlineCount: {
    fontSize: 10, fontWeight: 700, color: 'white',
    background: '#6BF0A0', padding: '2px 8px', borderRadius: 99, marginLeft: 4,
  },
  linkRow: { display: 'flex', gap: 8, alignItems: 'center' },
  linkBox: {
    flex: 1, padding: '9px 12px',
    background: '#F0F8FF',
    border: '2px solid #BDE8FA',
    borderRadius: 10, fontSize: 11,
    color: '#0077B6', fontFamily: 'monospace',
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    fontWeight: 600,
  },
  copyBtn: {
    padding: '9px 16px',
    background: 'linear-gradient(135deg, #00A8E8, #0077B6)',
    border: 'none', borderRadius: 10,
    color: 'white', fontSize: 12, fontWeight: 800,
    cursor: 'pointer', flexShrink: 0,
    transition: 'all 0.2s',
    boxShadow: '0 3px 10px rgba(0,168,232,0.35)',
    fontFamily: 'var(--font-sans)',
  },
  copiedBtn: {
    background: 'linear-gradient(135deg, #6BCB77, #4D9A57)',
    boxShadow: '0 3px 10px rgba(107,203,119,0.35)',
  },
  /* P2P access info box */
  p2pAccessBox: {
    display: 'flex', alignItems: 'flex-start', gap: 12,
    padding: '12px 14px',
    background: 'linear-gradient(135deg, #F0FFF8, #E8F9F0)',
    border: '2px solid #6BF0A0',
    borderRadius: 12,
  },
  accessRow: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '12px 14px',
    background: '#F8FAFF',
    border: '2px solid #E5E7EB',
    borderRadius: 12,
  },
  accessTitle: { fontSize: 13, fontWeight: 800, color: '#1A1A2E', marginBottom: 3, letterSpacing: '-0.01em' },
  accessDesc: { fontSize: 11, color: '#6B7280', fontWeight: 600 },
  ruleWarning: {
    display: 'flex', gap: 8,
    padding: '10px 12px',
    background: '#FFFBEB',
    border: '2px solid #FCD34D',
    borderRadius: 10, fontSize: 11,
    color: '#92400E', lineHeight: 1.8, fontWeight: 600,
    alignItems: 'flex-start',
  },
  presenceList: { display: 'flex', flexDirection: 'column', gap: 8 },
  presenceRow: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '8px 10px',
    background: '#F8FAFF',
    border: '2px solid #E5E7EB',
    borderRadius: 12,
  },
  presenceInfo: { flex: 1, minWidth: 0 },
  presenceName: { fontSize: 13, fontWeight: 800, color: '#1A1A2E', letterSpacing: '-0.01em' },
  presenceStatus: { fontSize: 10, color: '#6BCB77', fontWeight: 700, marginTop: 1 },
  emptyPresence: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '14px',
    background: '#F8FAFF',
    border: '2px dashed #BDE8FA',
    borderRadius: 12, fontSize: 12,
    color: '#8AABB8', fontWeight: 600,
  },
};
