import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, Bell, BookMarked, BookOpen, Bus, CalendarDays, ChevronDown, ClipboardCheck, ClipboardList,
  CreditCard, FileText, GraduationCap, Home, Landmark, Library, LogOut, Menu, MessageSquare, Search,
  Settings, ShieldCheck, Users, UserRound, UserCog, X
} from 'lucide-react';
import { api } from '../lib/api';
import type { Role, User } from '../types';
import { roleLabels } from '../types';

const admin = ['SUPER_ADMIN', 'UNIVERSITY_ADMIN'];
const navGroups = [
  { label: 'Workspace', items: [{ to: '', label: 'Dashboard', icon: Home, roles: ['*'] }] },
  { label: 'Admissions & people', items: [
    { to: 'approvals', label: 'Account approvals', icon: ShieldCheck, roles: admin },
    { to: 'admissions', label: 'Admissions', icon: ClipboardList, roles: [...admin, 'ADMISSION_OFFICER', 'APPLICANT'] },
    { to: 'admissionAssessments', label: 'Tests & interviews', icon: CalendarDays, roles: [...admin, 'ADMISSION_OFFICER'] },
    { to: 'meritLists', label: 'Merit lists', icon: GraduationCap, roles: [...admin, 'ADMISSION_OFFICER'] },
    { to: 'meritListEntries', label: 'Merit-list entries', icon: ClipboardList, roles: [...admin, 'ADMISSION_OFFICER'] },
    { to: 'students', label: 'Students', icon: GraduationCap, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'ACCOUNTANT'] },
    { to: 'faculty', label: 'Faculty', icon: Users, roles: [...admin, 'DEPARTMENT_HEAD'] },
    { to: 'users', label: 'Users & roles', icon: UserCog, roles: admin }
  ] },
  { label: 'Academics', items: [
    { to: 'departments', label: 'Departments', icon: Landmark, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT'] },
    { to: 'programs', label: 'Degree programmes', icon: GraduationCap, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT'] },
    { to: 'sessions', label: 'Academic sessions', icon: CalendarDays, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT', 'APPLICANT'] },
    { to: 'semesters', label: 'Semesters', icon: CalendarDays, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'] },
    { to: 'sections', label: 'Batches & sections', icon: Users, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'] },
    { to: 'courses', label: 'Courses', icon: BookOpen, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'] },
    { to: 'courseAssignments', label: 'Faculty course assignments', icon: Users, roles: [...admin, 'DEPARTMENT_HEAD'] },
    { to: 'courseAllocations', label: 'Course & section allocations', icon: ClipboardList, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY'] },
    { to: 'courseRegistrations', label: 'Course registration', icon: ClipboardList, roles: [...admin, 'DEPARTMENT_HEAD'] },
    { to: 'timetables', label: 'Class timetable', icon: CalendarDays, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY'] },
    { to: 'attendance', label: 'Attendance', icon: ClipboardCheck, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY'] },
    { to: 'examinations', label: 'Examinations', icon: FileText, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY'] },
    { to: 'marks', label: 'Marks entry', icon: ClipboardCheck, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY'] },
    { to: 'results', label: 'Results', icon: GraduationCap, roles: [...admin, 'DEPARTMENT_HEAD'] },
    { to: 'gradingScales', label: 'Grading scale', icon: Activity, roles: admin },
    { to: 'assignments', label: 'Assignments', icon: ClipboardList, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'] },
    { to: 'academicEvents', label: 'Academic calendar', icon: CalendarDays, roles: ['*'] }
  ] },
  { label: 'Campus services', items: [
    { to: 'feeStructures', label: 'Fee structures', icon: CreditCard, roles: [...admin, 'ACCOUNTANT'] },
    { to: 'challans', label: 'Fee challans', icon: CreditCard, roles: [...admin, 'ACCOUNTANT'] },
    { to: 'payments', label: 'Payment records', icon: CreditCard, roles: [...admin, 'ACCOUNTANT'] },
    { to: 'libraryBooks', label: 'Library catalogue', icon: Library, roles: [...admin, 'DEPARTMENT_HEAD', 'FACULTY', 'STUDENT'] },
    { to: 'bookIssues', label: 'Book issues & returns', icon: BookMarked, roles: admin },
    { to: 'hostels', label: 'Hostels', icon: Landmark, roles: admin },
    { to: 'hostelRooms', label: 'Hostel rooms', icon: Landmark, roles: admin },
    { to: 'hostelAllocations', label: 'Hostel allocations', icon: Users, roles: admin },
    { to: 'transportRoutes', label: 'Transport routes', icon: Bus, roles: [...admin, 'STUDENT'] },
    { to: 'vehicles', label: 'Campus vehicles', icon: Bus, roles: admin },
    { to: 'transportRegistrations', label: 'Transport registrations', icon: Bus, roles: admin },
    { to: 'scholarships', label: 'Scholarships & concessions', icon: CreditCard, roles: [...admin, 'ACCOUNTANT'] },
    { to: 'complaints', label: 'Complaints & requests', icon: MessageSquare, roles: [...admin, 'DEPARTMENT_HEAD', 'STUDENT'] },
    { to: 'documents', label: 'Documents', icon: FileText, roles: ['*'] },
    { to: 'announcements', label: 'Announcements', icon: Bell, roles: ['*'] },
    { to: 'auditLogs', label: 'Audit logs', icon: ShieldCheck, roles: admin }
  ] },
  { label: 'Student portal', items: [
    { to: 'profile', label: 'My profile', icon: UserRound, roles: ['STUDENT','FACULTY'] },
    { to: 'id-cards', label: 'Student ID card', icon: ShieldCheck, roles: ['STUDENT', ...admin] },
    { to: 'my-courses', label: 'My courses', icon: BookOpen, roles: ['STUDENT'] },
    { to: 'my-attendance', label: 'My attendance', icon: ClipboardCheck, roles: ['STUDENT'] },
    { to: 'my-results', label: 'My results', icon: GraduationCap, roles: ['STUDENT'] },
    { to: 'my-fees', label: 'My fee challans', icon: CreditCard, roles: ['STUDENT'] }
  ] }
];

type NotificationItem = { id: string; title: string; message: string; link?: string | null; isRead: boolean; createdAt: string };

export function Layout({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate(); const location = useLocation();
  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => {
    if (search.trim().length < 2) { setSearchResults([]); return; }
    const timer = window.setTimeout(() => api.get('/dashboard/search', { params: { q: search.trim() } }).then(({ data }) => setSearchResults(data.data ?? [])).catch(() => setSearchResults([])), 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => { const refresh = () => api.get('/dashboard/notifications').then(({ data }) => setNotifications(data.data)).catch(() => {}); void refresh(); const timer = window.setInterval(refresh, 20000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (notifOpen) api.get('/dashboard/notifications').then(({ data }) => setNotifications(data.data)).catch(() => setNotifications([])); }, [notifOpen]);
  const menu = navGroups.map(group => ({ ...group, items: group.items.filter(item => item.roles.includes('*') || item.roles.includes(user.role)) })).filter(group => group.items.length > 0);
  const unread = notifications.filter(item => !item.isRead).length;
  const markRead = async (item: NotificationItem) => { try { await api.patch(`/dashboard/notifications/${item.id}/read`); setNotifications(old => old.map(n => n.id === item.id ? { ...n, isRead: true } : n)); } catch { /* keep notification visible */ } };
  return <div className="app-shell">
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="sidebar-brand"><div className="brand-mark">NFC</div><div><p className="font-extrabold text-slate-800 text-sm tracking-tight">NFC-IET</p><p className="text-[10px] text-slate-400 mt-0.5">University Management System</p></div><button onClick={() => setMobileOpen(false)} className="ml-auto md:hidden text-slate-400"><X size={18}/></button></div>
      <div className="sidebar-nav">{menu.map(group => <div key={group.label}><p className="nav-caption">{group.label}</p>{group.items.map(item => <NavLink end={item.to === ''} key={item.to} to={`/portal/${item.to}`} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><item.icon size={17} strokeWidth={1.9}/><span>{item.label}</span></NavLink>)}</div>)}</div>
      <div className="p-4 border-t border-slate-100"><div className="flex items-center gap-3"><div className="w-9 h-9 rounded-full bg-[#E8F3F2] text-[#287F83] grid place-items-center font-bold text-xs">{user.fullName.split(' ').map(part => part[0]).slice(0,2).join('').toUpperCase()}</div><div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-700 truncate">{user.fullName}</p><p className="text-[10px] text-slate-400 truncate">{roleLabels[user.role]}</p></div><button title="Sign out" onClick={onLogout} className="text-slate-400 hover:text-rose-500"><LogOut size={16}/></button></div></div>
    </aside>
    {mobileOpen && <button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="fixed inset-0 bg-slate-900/25 z-20 md:hidden"/>}
    <div className="main-column">
      <header className="topbar"><div className="flex items-center gap-3 min-w-0"><button onClick={() => setMobileOpen(true)} className="mobile-menu text-slate-600"><Menu size={20}/></button><div><p className="text-[10px] text-slate-400 uppercase tracking-[.12em]">NFC Institute of Engineering and Technology</p><p className="text-xs font-semibold text-slate-700 mt-0.5">Multan, Pakistan</p></div></div>
        <div className="flex items-center gap-2 sm:gap-4"><div className="relative hidden lg:block"><div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 w-64"><Search size={14} className="text-slate-400 shrink-0"/><input aria-label="Search university records" className="w-full bg-transparent outline-none text-[11px] text-slate-700 placeholder:text-slate-400" placeholder="Search records…" value={search} onFocus={() => setSearchOpen(true)} onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSearchOpen(false); if (e.key === 'Enter' && searchResults[0]) { navigate(searchResults[0].to); setSearchOpen(false); setSearch(''); } }}/></div>{searchOpen && search.trim().length >= 2 && <div className="absolute top-11 right-0 w-80 max-h-80 overflow-y-auto bg-white border border-slate-100 shadow-xl rounded-xl z-50">{searchResults.length ? searchResults.map((hit, i) => <button key={`${hit.type}-${i}`} onClick={() => { navigate(hit.to); setSearchOpen(false); setSearch(''); }} className="w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-[#F5FAF9]"><p className="text-xs font-semibold text-slate-700">{hit.label}</p><p className="text-[10px] text-slate-400 mt-1">{hit.type} · {hit.detail}</p></button>) : <p className="p-4 text-xs text-slate-400">No matching records.</p>}</div>}</div>
          <div className="relative"><button onClick={() => { setNotifOpen(!notifOpen); setProfileOpen(false); }} className="relative w-9 h-9 rounded-lg hover:bg-slate-50 grid place-items-center text-slate-500"><Bell size={18}/>{unread > 0 && <span className="absolute top-1 right-1 min-w-2 h-2 px-1 bg-rose-500 rounded-full ring-2 ring-white text-[8px] text-white leading-none">{unread>9?'9+':unread}</span>}</button>{notifOpen && <div className="absolute right-0 top-12 w-[min(340px,90vw)] max-h-[75vh] bg-white border border-slate-100 shadow-xl rounded-xl z-50 overflow-y-auto"><div className="sticky top-0 bg-white px-4 py-3 border-b border-slate-100 flex justify-between"><p className="text-xs font-bold text-slate-700">Notification history</p><span className="text-[10px] text-slate-400">{unread} unread</span></div>{notifications.length ? notifications.map(item => <button key={item.id} onClick={async () => { await markRead(item); if (item.link) navigate(item.link); setNotifOpen(false); }} className={`w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 ${!item.isRead ? 'bg-[#F5FAF9]' : ''}`}><p className="text-xs font-semibold text-slate-700">{item.title}</p><p className="text-[11px] text-slate-500 mt-1">{item.message}</p><p className="text-[9px] text-slate-400 mt-1">{new Date(item.createdAt).toLocaleString()}</p></button>) : <p className="p-6 text-center text-xs text-slate-400">No notifications yet.</p>}</div>}</div>
          <div className="relative"><button onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }} className="flex items-center gap-2 rounded-lg hover:bg-slate-50 p-1.5"><div className="w-8 h-8 rounded-full bg-[#E8F3F2] text-[#287F83] grid place-items-center text-[11px] font-bold">{user.fullName.split(' ').map(part => part[0]).slice(0,2).join('').toUpperCase()}</div><div className="hidden sm:block text-left"><p className="text-[11px] font-bold text-slate-700 max-w-28 truncate">{user.fullName}</p><p className="text-[10px] text-slate-400">{roleLabels[user.role]}</p></div><ChevronDown size={14} className="text-slate-400"/></button>{profileOpen && <div className="absolute right-0 top-12 w-48 bg-white border border-slate-100 shadow-xl rounded-xl z-50 p-2"><div className="px-2 py-2"><p className="text-xs font-bold text-slate-700">{user.fullName}</p><p className="text-[10px] text-slate-400">{user.email}</p></div><button onClick={() => { setProfileOpen(false); onLogout(); }} className="w-full flex gap-2 items-center text-left text-xs text-rose-600 hover:bg-rose-50 rounded-lg px-2 py-2"><LogOut size={14}/> Sign out</button></div>}</div>
        </div></header>
      <main className="page-content"><Outlet/></main>
      <footer className="px-8 pb-5 text-[10px] text-slate-400 flex justify-between"><span>NFC-IET University Management System</span><span className="hide-mobile">Academic project · Local demonstration environment</span></footer>
    </div>
  </div>;
}
