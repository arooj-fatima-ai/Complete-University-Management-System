import { useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { api } from './lib/api';
import type { User } from './types';
import { LoginPage, RegisterPage } from './components/LoginPage';
import { PublicHome } from './components/PublicHome';
import { Layout } from './components/Layout';
import { Dashboard } from './pages/Dashboard';
import { SectionRouter } from './pages/SectionRouter';
import { VerifyStudentCardPage } from './pages/StudentIdCardsPage';

function VerifyStudentCardRoute() { const { token = '' } = useParams(); return <VerifyStudentCardPage token={token}/>; }

function RequireAuth({ user, checking }: { user: User | null; checking: boolean }) {
  if (checking) return <div className="min-h-screen bg-[#F5F7F8] grid place-items-center"><div className="text-center"><div className="w-10 h-10 rounded-xl bg-[#287F83] text-white grid place-items-center font-bold mx-auto">NFC</div><p className="text-xs text-slate-400 mt-3">Loading your portal…</p></div></div>;
  return user ? <Outlet/> : <Navigate to="/login" replace/>;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  useEffect(() => { api.get('/auth/me').then(({ data }) => setUser(data.user)).catch(() => setUser(null)).finally(() => setChecking(false)); }, []);
  const logout = async () => { try { await api.post('/auth/logout'); } catch { /* clear local session view regardless */ } setUser(null); window.location.href = '/'; };
  return <Routes>
    <Route path="/" element={<PublicHome/>}/>
    <Route path="/login" element={user ? <Navigate to="/portal" replace/> : <LoginPage onLogin={setUser}/>}/>
    <Route path="/register" element={user ? <Navigate to="/portal" replace/> : <RegisterPage onLogin={setUser}/>}/>
    <Route path="/verify/:token" element={<VerifyStudentCardRoute/>}/>
    <Route element={<RequireAuth user={user} checking={checking}/> }>
      <Route path="/portal" element={<Layout user={user!} onLogout={logout}/> }>
        <Route index element={<Dashboard user={user!}/>}/>
        <Route path=":section" element={<SectionRouter user={user!}/>}/>
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}
