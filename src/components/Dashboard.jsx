import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, addDoc, deleteDoc, doc, serverTimestamp, orderBy } from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { useNavigate } from 'react-router-dom';

const LOCAL_KEY = 'local-boards';

const CARD_GRADIENTS = [
  ['#00A8E8','#0077B6'],
  ['#E84040','#C0392B'],
  ['#FFD000','#FFA500'],
  ['#6BCB77','#4D9A57'],
  ['#9B59FF','#6C3FC3'],
  ['#FF6B9D','#C0397A'],
  ['#00C9C8','#008B8B'],
  ['#FF7043','#E64A19'],
];

function hashId(id='') {
  let h=0; for(let i=0;i<id.length;i++) h=(h*31+id.charCodeAt(i))&0xffffffff;
  return Math.abs(h);
}
function generateId() { return Math.random().toString(36).slice(2)+Date.now().toString(36); }
function getLocalBoards() { try{ return JSON.parse(localStorage.getItem(LOCAL_KEY)||'[]'); }catch{return[];} }
function formatDate(val) {
  if(!val) return 'Just now';
  const d=val.toDate?val.toDate():new Date(val), s=(Date.now()-d)/1000;
  if(s<60) return 'Just now';
  if(s<3600) return `${Math.floor(s/60)}m ago`;
  if(s<86400) return `${Math.floor(s/3600)}h ago`;
  return d.toLocaleDateString(undefined,{month:'short',day:'numeric'});
}

/* ── Doraemon Star Decoration ─────────────────────────────────── */
function StarField() {
  const stars = ['✦','✧','⭐','💫','⚡'];
  return (
    <>
      {[...Array(8)].map((_,i) => (
        <div key={i} style={{
          position:'absolute',
          top:`${[8,15,25,5,40,60,70,85][i]}%`,
          left:`${[5,20,8,85,90,12,80,50][i]}%`,
          fontSize:[10,8,12,8,10,7,9,11][i],
          color:'rgba(0,168,232,0.2)',
          animation:`float ${[3,4,5,3.5,4.5,6,4,5][i]}s ease-in-out infinite`,
          animationDelay:`${i*0.4}s`,
          pointerEvents:'none',
          userSelect:'none',
        }}>{stars[i%stars.length]}</div>
      ))}
    </>
  );
}

export default function Dashboard({ user, theme, toggleTheme }) {
  const [boards, setBoards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!isFirebaseConfigured) { setBoards(getLocalBoards()); setLoading(false); return; }
    if (!user) { navigate('/login'); return; }
    loadBoards(user.uid);
  }, [user]);

  const loadBoards = async (uid) => {
    try {
      const q = query(collection(db,'boards'), where('uid','==',uid), orderBy('updatedAt','desc'));
      setBoards((await getDocs(q)).docs.map(d=>({id:d.id,...d.data()})));
    } catch(e){console.error(e);}
    finally { setLoading(false); }
  };

  const createBoard = async () => {
    setCreating(true);
    if (!isFirebaseConfigured) {
      const board={id:generateId(),name:'Untitled Board',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),elements:[]};
      const updated=[board,...getLocalBoards()];
      localStorage.setItem(LOCAL_KEY,JSON.stringify(updated));
      setBoards(updated); setCreating(false);
      navigate(`/board/${board.id}`); return;
    }
    try {
      const ref=await addDoc(collection(db,'boards'),{uid:user.uid,name:'Untitled Board',elements:[],appState:{},createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
      navigate(`/board/${ref.id}`);
    } finally { setCreating(false); }
  };

  const deleteBoard = async (e, boardId) => {
    e.stopPropagation();
    if (!window.confirm('Delete this board forever? 🗑️')) return;
    if (!isFirebaseConfigured) {
      const updated=getLocalBoards().filter(b=>b.id!==boardId);
      localStorage.setItem(LOCAL_KEY,JSON.stringify(updated));
      setBoards(updated); return;
    }
    await deleteDoc(doc(db,'boards',boardId));
    setBoards(p=>p.filter(b=>b.id!==boardId));
  };

  const filtered = boards.filter(b=>(b.name||'').toLowerCase().includes(search.toLowerCase()));

  return (
    <div style={d.page}>
      <StarField />

      {/* ══════ SIDEBAR ══════ */}
      <aside style={d.sidebar}>
        {/* Header */}
        <div style={d.sidebarTop}>
          {/* Doraemon-style logo: blue circle + white face + red line */}
          <div style={d.logoCircle}>
            <div style={{ position:'absolute', top:0, left:0, right:0, height:'55%', background:'#00A8E8', borderRadius:'50% 50% 0 0' }} />
            <div style={{ position:'absolute', bottom:0, left:0, right:0, height:'45%', background:'white', borderRadius:'0 0 50% 50%' }} />
            <div style={{ position:'absolute', top:'51%', left:0, right:0, height:'3px', background:'#E84040' }} />
            <span style={{ position:'relative', zIndex:1, fontSize:16 }}>🔔</span>
          </div>
          <div>
            <div style={d.logoText}>Sketchspace</div>
            <div style={d.logoSub}>by Doraemon's pocket ✨</div>
          </div>
        </div>

        {/* New Board Button */}
        <button style={{ ...d.newBtn, ...(creating?d.newBtnDis:{}) }} onClick={createBoard} disabled={creating}>
          <span style={{ fontSize:20, lineHeight:1 }}>{creating?'…':'+'}</span>
          <span>{creating?'Creating…':'New Board'}</span>
        </button>

        {/* Nav */}
        <nav style={{ marginTop:8 }}>
          {[
            {icon:'📋', label:'All Boards',    active:true},
            {icon:'⭐', label:'Favorites',      active:false},
            {icon:'👥', label:'Shared',         active:false},
            {icon:'🗑️', label:'Trash',          active:false},
          ].map(n=>(
            <div key={n.label} style={{...d.navItem,...(n.active?d.navActive:{})}}>
              <span style={{fontSize:15}}>{n.icon}</span>
              <span style={{flex:1}}>{n.label}</span>
              {!n.active&&<span style={d.badge}>Soon</span>}
            </div>
          ))}
        </nav>

        <div style={{flex:1}}/>

        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          style={d.themeToggleBtn}
        >
          <span style={{fontSize:16}}>{theme === 'dark' ? '☀️' : '🌙'}</span>
          <span style={{fontSize:11, fontWeight:700, color:'rgba(255,255,255,0.85)'}}>
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </span>
        </button>

        {/* Pocket divider */}
        <div style={d.pocketDivider}>
          <div style={d.pocketOval} />
          <span style={d.pocketText}>4D Pocket</span>
        </div>

        {/* User */}
        <div style={d.userRow}>
          <div style={d.avatar}>
            {user?.photoURL
              ? <img src={user.photoURL} alt="" style={{width:'100%',height:'100%',borderRadius:'50%',objectFit:'cover'}}/>
              : <span style={{fontSize:13,fontWeight:900,color:'white'}}>{(user?.email?.[0]||'?').toUpperCase()}</span>
            }
          </div>
          <div style={{flex:1,minWidth:0}}>
            <div style={d.userName}>{user?.displayName||user?.email||'Local Explorer'}</div>
            <div style={d.userPlan}>🎒 Free Plan</div>
          </div>
          {isFirebaseConfigured&&(
            <button style={d.logoutBtn} onClick={()=>signOut(auth)} title="Sign out">
              <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            </button>
          )}
        </div>
      </aside>

      {/* ══════ MAIN ══════ */}
      <main style={d.main}>
        {/* Header */}
        <div style={d.mainHeader}>
          <div>
            <h1 style={d.heading}>
              My Boards
              <span style={{fontSize:22, marginLeft:8}}>📚</span>
            </h1>
            <p style={d.subheading}>{boards.length} board{boards.length!==1?'s':''} · Auto-saved to your pocket</p>
          </div>
          <div style={d.searchBox}>
            <span style={{fontSize:14}}>🔍</span>
            <input style={d.searchInput} placeholder="Search boards…" value={search} onChange={e=>setSearch(e.target.value)} />
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div style={d.center}>
            <div style={{width:36,height:36,borderRadius:'50%',border:'3px solid var(--dora-border)',borderTopColor:'var(--dora-blue)',animation:'spin 0.8s linear infinite'}}/>
          </div>
        ) : filtered.length===0&&!search ? (
          <EmptyState onCreate={createBoard} creating={creating}/>
        ) : filtered.length===0 ? (
          <div style={d.center}><p style={{color:'var(--text-secondary)',fontSize:14}}>No boards match "{search}" 🔍</p></div>
        ) : (
          <div style={d.grid}>
            {filtered.map((board,i) => {
              const g=CARD_GRADIENTS[hashId(board.id)%CARD_GRADIENTS.length];
              const hov=hoveredId===board.id;
              return (
                <div
                  key={board.id}
                  style={{...d.card,...(hov?d.cardHov:{}), animationDelay:`${i*45}ms`}}
                  className="db-card"
                  onClick={()=>navigate(`/board/${board.id}`)}
                  onMouseEnter={()=>setHoveredId(board.id)}
                  onMouseLeave={()=>setHoveredId(null)}
                >
                  {/* Thumbnail */}
                  <div style={{...d.thumb, background:`linear-gradient(135deg,${g[0]},${g[1]})`}}>
                    {/* Dot pattern */}
                    <div style={{position:'absolute',inset:0,backgroundImage:'radial-gradient(rgba(255,255,255,0.2) 1.5px,transparent 1.5px)',backgroundSize:'16px 16px'}}/>
                    <span style={{position:'relative',fontSize:38,filter:'drop-shadow(0 2px 6px rgba(0,0,0,0.2))'}}>{['📋','📝','🎨','💡','🗂️','✏️'][hashId(board.id)%6]}</span>
                    {hov&&<div style={d.thumbHover}>Open Board →</div>}
                  </div>
                  {/* Body */}
                  <div style={d.cardBody}>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6}}>
                      <h3 style={d.cardTitle}>{board.name||'Untitled'}</h3>
                      <button style={{...d.delBtn,...(hov?{opacity:1}:{})}} onClick={e=>deleteBoard(e,board.id)}>✕</button>
                    </div>
                    <div style={d.cardMeta}>
                      <span style={{width:7,height:7,borderRadius:'50%',background:g[0],flexShrink:0,display:'inline-block'}}/>
                      {board.elements?.length||0} items · {formatDate(board.updatedAt)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <style>{`
        @keyframes spin  { to{transform:rotate(360deg)} }
        @keyframes float { 0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)} }
        @keyframes pop   { from{opacity:0;transform:translateY(20px) scale(0.95)} to{opacity:1;transform:translateY(0) scale(1)} }
        .db-card { animation: pop 0.45s cubic-bezier(0.22,1,0.36,1) both; }
        .db-card:hover { transform: translateY(-6px) scale(1.02) !important; }
        .db-card { transition: transform 0.2s cubic-bezier(0.22,1,0.36,1), box-shadow 0.2s, border-color 0.2s !important; }
      `}</style>
    </div>
  );
}

function EmptyState({ onCreate, creating }) {
  return (
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',height:'55vh',gap:20,textAlign:'center'}}>
      <div style={{fontSize:80,animation:'float 3s ease-in-out infinite'}}>🎒</div>
      <div>
        <h2 style={{fontSize:22,fontWeight:900,color:'var(--dora-blue)',marginBottom:8,letterSpacing:'-0.02em'}}>The pocket is empty!</h2>
        <p style={{color:'var(--text-secondary)',fontSize:14,maxWidth:300,lineHeight:1.7}}>Create your first board and pull out something amazing from Doraemon's pocket.</p>
      </div>
      <button onClick={onCreate} disabled={creating} style={{padding:'12px 28px',background:'linear-gradient(135deg,#00A8E8,#0077B6)',border:'none',borderRadius:12,color:'white',fontSize:15,fontWeight:800,cursor:'pointer',boxShadow:'0 8px 25px rgba(0,168,232,0.4)',letterSpacing:'-0.01em'}}>
        {creating?'Creating…':'+ New Board'}
      </button>
    </div>
  );
}

const d = {
  page:       { display:'flex', height:'100vh', overflow:'hidden', background:'var(--bg-base)', fontFamily:'var(--font-sans)', position:'relative' },
  sidebar:    { width:240, flexShrink:0, background:'linear-gradient(180deg, #00A8E8 0%, #0077B6 100%)', display:'flex', flexDirection:'column', padding:'20px 14px', gap:6, boxShadow:'4px 0 20px rgba(0,168,232,0.25)', position:'relative', zIndex:1 },
  sidebarTop: { display:'flex', alignItems:'center', gap:10, padding:'4px 6px', marginBottom:16 },
  logoCircle: { width:40, height:40, borderRadius:'50%', position:'relative', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 4px 14px rgba(0,0,0,0.2)', overflow:'hidden', flexShrink:0, border:'3px solid white' },
  logoText: { fontSize:15, fontWeight:900, color:'white', letterSpacing:'-0.02em' },
  logoSub: { fontSize:9, color:'rgba(255,255,255,0.65)', fontWeight:600, marginTop:1 },
  newBtn: { display:'flex', alignItems:'center', gap:10, padding:'11px 14px', background:'white', border:'none', borderRadius:14, color:'#0077B6', fontSize:14, fontWeight:900, cursor:'pointer', boxShadow:'0 4px 16px rgba(0,0,0,0.15)', transition:'transform 0.15s, box-shadow 0.15s', marginBottom:8, letterSpacing:'-0.01em' },
  newBtnDis: { opacity:0.7, cursor:'not-allowed' },
  navItem: { display:'flex', alignItems:'center', gap:10, padding:'9px 10px', borderRadius:12, fontSize:13, fontWeight:700, color:'rgba(255,255,255,0.75)', cursor:'pointer', transition:'background 0.15s', userSelect:'none' },
  navActive: { background:'rgba(255,255,255,0.2)', color:'white' },
  badge: { fontSize:8, fontWeight:800, background:'rgba(255,255,255,0.2)', color:'rgba(255,255,255,0.7)', padding:'2px 6px', borderRadius:4, textTransform:'uppercase', letterSpacing:'0.05em' },
  pocketDivider: { display:'flex', alignItems:'center', gap:8, margin:'12px 4px' },
  pocketOval: { width:28, height:16, borderRadius:'50%', background:'rgba(0,0,0,0.2)', border:'2px solid rgba(255,255,255,0.2)' },
  pocketText: { fontSize:10, color:'rgba(255,255,255,0.5)', fontWeight:700, letterSpacing:'0.05em', textTransform:'uppercase' },
  userRow: { display:'flex', alignItems:'center', gap:10, padding:'12px 8px', background:'rgba(255,255,255,0.12)', borderRadius:14, border:'2px solid rgba(255,255,255,0.15)', marginTop:8 },
  avatar: { width:34, height:34, borderRadius:'50%', background:'rgba(255,255,255,0.3)', border:'2px solid white', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 },
  userName: { fontSize:12, fontWeight:800, color:'white', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' },
  userPlan: { fontSize:10, color:'rgba(255,255,255,0.65)', fontWeight:600, marginTop:1 },
  logoutBtn: { background:'rgba(255,255,255,0.15)', border:'none', cursor:'pointer', color:'rgba(255,255,255,0.7)', padding:6, borderRadius:8, display:'flex', alignItems:'center', flexShrink:0 },
  main: { flex:1, overflowY:'auto', padding:'32px 36px', position:'relative' },
  mainHeader: { display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:32, gap:16, flexWrap:'wrap' },
  heading: { fontSize:28, fontWeight:900, color:'var(--dora-black)', letterSpacing:'-0.04em', marginBottom:4, display:'flex', alignItems:'center' },
  subheading: { fontSize:13, color:'var(--text-secondary)', fontWeight:600 },
  searchBox: { display:'flex', alignItems:'center', gap:8, background:'var(--bg-card)', border:'2px solid var(--dora-border)', borderRadius:12, padding:'8px 14px', minWidth:200, boxShadow:'var(--shadow-sm)' },
  searchInput: { background:'none', border:'none', outline:'none', color:'var(--text-primary)', fontSize:13, fontFamily:'var(--font-sans)', fontWeight:600, width:'100%' },
  grid: { display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(220px, 1fr))', gap:16 },
  card: { background:'var(--bg-card)', border:'2px solid var(--dora-border)', borderRadius:18, overflow:'hidden', cursor:'pointer', boxShadow:'var(--shadow-sm)' },
  cardHov: { boxShadow:'0 12px 36px rgba(0,168,232,0.25)', borderColor:'var(--dora-blue)' },
  thumb: { height:135, display:'flex', alignItems:'center', justifyContent:'center', position:'relative', overflow:'hidden' },
  thumbHover: { position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(0,0,0,0.35)', backdropFilter:'blur(3px)', color:'white', fontSize:14, fontWeight:800, animation:'pop 0.15s ease' },
  cardBody: { padding:'12px 14px 14px' },
  cardTitle: { fontSize:13, fontWeight:800, color:'var(--dora-black)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', letterSpacing:'-0.01em' },
  cardMeta: { fontSize:11, color:'var(--text-muted)', marginTop:5, display:'flex', alignItems:'center', gap:6, fontWeight:600 },
  delBtn: { background:'rgba(232,64,64,0.1)', border:'1px solid rgba(232,64,64,0.2)', borderRadius:6, color:'#E84040', width:22, height:22, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', fontSize:10, fontWeight:700, opacity:0, transition:'opacity 0.15s', flexShrink:0 },
  center: { display:'flex', alignItems:'center', justifyContent:'center', height:'50vh' },
  themeToggleBtn: { display:'flex', alignItems:'center', gap:8, padding:'9px 12px', background:'rgba(255,255,255,0.12)', border:'1.5px solid rgba(255,255,255,0.2)', borderRadius:12, cursor:'pointer', width:'100%', textAlign:'left', marginBottom:6 },
};
