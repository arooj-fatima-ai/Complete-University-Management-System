import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from 'recharts';
import { Activity, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardList, CreditCard, GraduationCap, Landmark, Users } from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader, StatCard, EmptyState } from '../components/ui';
import type { User } from '../types';

const money = (value: unknown) => typeof value === 'number' ? `Rs. ${value.toLocaleString()}` : '—';
const pretty = (value: string) => value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

export function Dashboard({ user }: { user: User }) {
  const [summary, setSummary] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const isStudent = user.role === 'STUDENT'; const isApplicant = user.role === 'APPLICANT';
  useEffect(() => {
    Promise.all([api.get('/dashboard/summary'), api.get('/resources/departments?limit=100').catch(() => ({ data: { data: [] } }))])
      .then(([response, deptResponse]) => { setSummary(response.data); setDepartments(deptResponse.data.data ?? []); })
      .catch(() => setSummary({}))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div><div className="mb-7"><div className="skeleton w-44 h-6"/><div className="skeleton w-64 h-3 mt-3"/></div><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{[1,2,3,4].map(i => <div className="card p-5" key={i}><div className="skeleton h-3 w-24"/><div className="skeleton h-8 w-20 mt-5"/></div>)}</div></div>;

  if (isStudent) {
    const student = summary?.student;
    return <div className="fade-up"><PageHeader title={`Welcome, ${user.fullName}`} subtitle="Here is a quick overview of your academic activity." action={<Link to="/portal/my-courses" className="btn-primary no-underline">My courses <ArrowRight size={14}/></Link>}/>
      <div className="card p-5 sm:p-6 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[.14em] font-bold text-[#287F83]">Student profile</p><h2 className="text-lg font-bold text-slate-800 mt-2">{student?.program?.name ?? 'Programme not assigned'}</h2><p className="text-xs text-slate-500 mt-1">{student?.department?.name ?? 'Department'} · {student?.studentNo ?? 'Registration pending'}</p></div><div className="rounded-lg bg-[#E8F3F2] text-[#287F83] px-3 py-2 text-xs font-bold self-start">Semester {student?.currentSemester ?? '—'}</div></div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><StatCard label="Enrolled courses" value={summary?.metrics?.courses ?? 0} icon={BookOpen}/><StatCard label="Current GPA" value={summary?.metrics?.gpa ?? '—'} icon={GraduationCap} tone="blue"/><StatCard label="CGPA" value={summary?.metrics?.cgpa ?? '—'} icon={Activity} tone="green"/><StatCard label="Outstanding challans" value={summary?.metrics?.outstanding ?? 0} icon={CreditCard} tone="amber"/></div>
      <div className="grid lg:grid-cols-3 gap-5 mt-5"><div className="card lg:col-span-2 p-5"><div className="flex justify-between items-center mb-4"><div><h3 className="text-sm font-bold text-slate-800">Recent announcements</h3><p className="text-[11px] text-slate-400 mt-1">Updates relevant to students</p></div><CalendarDays className="text-slate-300" size={18}/></div>{summary?.announcements?.length ? summary.announcements.map((item: any) => <div key={item.id} className="py-3 border-t border-slate-100"><p className="text-xs font-semibold text-slate-700">{item.title}</p><p className="text-[11px] text-slate-500 mt-1 leading-5">{item.body}</p></div>) : <EmptyState title="No announcements" description="New university announcements will appear here."/>}</div><div className="card p-5"><h3 className="text-sm font-bold text-slate-800">Quick links</h3><div className="mt-3 space-y-2">{[['my-attendance','Check attendance'],['my-results','View results'],['my-fees','Fee challans'],['documents','My documents']].map(([to,label]) => <Link key={to} to={`/portal/${to}`} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 hover:bg-[#E8F3F2] text-xs font-semibold text-slate-600 no-underline">{label}<ArrowRight size={14}/></Link>)}</div></div></div>
    </div>;
  }

  if (isApplicant) {
    const applications = summary?.applications ?? [];
    return <div className="fade-up"><PageHeader title={`Welcome, ${user.fullName}`} subtitle="Manage your admission application and review its progress." action={<Link to="/portal/admissions" className="btn-primary no-underline">Open admissions <ArrowRight size={14}/></Link>}/><div className="grid sm:grid-cols-3 gap-4"><StatCard label="Submitted applications" value={applications.length} icon={ClipboardList}/><StatCard label="Latest application" value={applications[0]?.applicationNo ?? '—'} icon={FileTextIcon} tone="blue"/><StatCard label="Application status" value={applications[0]?.status ? pretty(applications[0].status) : 'Not submitted'} icon={Activity} tone="amber"/></div><div className="card p-5 mt-5"><h3 className="text-sm font-bold text-slate-800 mb-4">Application tracking</h3>{applications.length ? applications.map((item: any) => <div key={item.id} className="py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"><div><p className="text-xs font-bold text-slate-700">{item.applicationNo}</p><p className="text-[11px] text-slate-500 mt-1">{item.program?.name} · {item.academicSession?.title}</p></div><Status value={item.status}/></div>) : <EmptyState title="No application submitted" description="Start an online application to track admission progress."/>}</div></div>;
  }

  if (user.role === 'ADMISSION_OFFICER') {
    const metrics = summary?.metrics ?? {};
    return <div className="fade-up"><PageHeader title={`Good day, ${user.fullName}`} subtitle="Review admission activity and keep applicant progress up to date." action={<Link to="/portal/admissions" className="btn-primary no-underline">Open applications <ArrowRight size={14}/></Link>}/>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><StatCard label="Applicants" value={metrics.applicants ?? 0} icon={Users}/><StatCard label="Applications" value={metrics.applications ?? 0} icon={ClipboardList}/><StatCard label="In progress" value={metrics.underReview ?? 0} icon={Activity} tone="amber"/><StatCard label="Admitted" value={metrics.admitted ?? 0} icon={CheckCircle2} tone="green"/></div>
      <div className="card mt-5 overflow-hidden"><div className="p-5"><h3 className="text-sm font-bold text-slate-800">Recent applications</h3><p className="text-[11px] text-slate-400 mt-1">Latest applicant submissions</p></div><div className="table-wrap"><table><thead><tr><th>Applicant</th><th>Application</th><th>Programme</th><th>Status</th></tr></thead><tbody>{(summary?.recentApplications ?? []).length ? summary.recentApplications.map((item: any) => <tr key={item.id}><td className="font-semibold text-slate-700">{item.applicant?.user?.fullName ?? 'Applicant'}</td><td>{item.applicationNo}</td><td>{item.program?.name ?? '—'}</td><td><Status value={item.status}/></td></tr>) : <tr><td colSpan={4}><EmptyState title="No applications yet" description="Submitted applications will appear here."/></td></tr>}</tbody></table></div></div>
    </div>;
  }

  if (['FACULTY', 'DEPARTMENT_HEAD'].includes(user.role)) {
    const metrics = summary?.metrics ?? {};
    const courses = summary?.courses ?? [];
    return <div className="fade-up"><PageHeader title={`Good day, ${user.fullName}`} subtitle={user.role === 'DEPARTMENT_HEAD' ? 'Department overview and academic activity.' : 'Your assigned teaching and academic activity.'} action={<Link to="/portal/attendance" className="btn-primary no-underline">Manage attendance <ArrowRight size={14}/></Link>}/>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><StatCard label="Courses" value={metrics.courses ?? 0} icon={BookOpen}/><StatCard label="Enrolled students" value={metrics.students ?? 0} icon={GraduationCap} tone="blue"/><StatCard label="Faculty members" value={metrics.faculty ?? 0} icon={Users}/><StatCard label="Attendance records" value={metrics.attendanceRecords ?? 0} icon={CheckCircle2} tone="green"/></div>
      <div className="card mt-5 overflow-hidden"><div className="p-5"><h3 className="text-sm font-bold text-slate-800">{user.role === 'DEPARTMENT_HEAD' ? 'Department courses' : 'Assigned courses'}</h3><p className="text-[11px] text-slate-400 mt-1">Course enrolment and teaching assignments</p></div><div className="table-wrap"><table><thead><tr><th>Course</th><th>Title</th><th>Credit hours</th><th>Students</th><th>Upcoming exams</th></tr></thead><tbody>{courses.length ? courses.map((course: any) => <tr key={course.id}><td className="font-semibold text-slate-700">{course.code}</td><td>{course.title}</td><td>{course.creditHours}</td><td>{course.registrations?.length ?? 0}</td><td>{course.examinations?.length ?? 0}</td></tr>) : <tr><td colSpan={5}><EmptyState title="No courses assigned" description="Course assignments will appear here when configured."/></td></tr>}</tbody></table></div></div>
    </div>;
  }

  if (user.role === 'ACCOUNTANT') {
    const metrics = summary?.metrics ?? {};
    return <div className="fade-up"><PageHeader title={`Good day, ${user.fullName}`} subtitle="Monitor fee collections and outstanding student balances." action={<Link to="/portal/challans" className="btn-primary no-underline">Manage challans <ArrowRight size={14}/></Link>}/>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><StatCard label="Fee challans" value={metrics.challans ?? 0} icon={CreditCard}/><StatCard label="Outstanding challans" value={metrics.unpaidChallans ?? 0} icon={Activity} tone="amber"/><StatCard label="Outstanding balance" value={money(Number(metrics.outstanding ?? 0))} icon={CreditCard} tone="blue"/><StatCard label="Recorded collections" value={money(Number(metrics.collected ?? 0))} icon={CheckCircle2} tone="green"/></div>
      <div className="grid sm:grid-cols-2 gap-4 mt-5"><Link to="/portal/payments" className="card p-5 no-underline hover:border-[#b6d9d7]"><h3 className="text-sm font-bold text-slate-800">Payment records</h3><p className="text-xs text-slate-500 mt-2">{metrics.payments ?? 0} payment records</p></Link><Link to="/portal/scholarships" className="card p-5 no-underline hover:border-[#b6d9d7]"><h3 className="text-sm font-bold text-slate-800">Scholarships & concessions</h3><p className="text-xs text-slate-500 mt-2">Manage approved student awards and fee concessions.</p></Link></div>
    </div>;
  }

  const metrics = summary?.metrics ?? {};
  const cards = [
    { label: 'Total students', value: metrics.students ?? 0, icon: GraduationCap, tone: 'teal' as const },
    { label: 'Faculty members', value: metrics.faculty ?? 0, icon: Users, tone: 'blue' as const },
    { label: 'Applicants', value: metrics.applicants ?? 0, icon: ClipboardList, tone: 'amber' as const },
    { label: 'Departments', value: metrics.departments ?? 0, icon: Landmark, tone: 'green' as const }
  ];
  const statusData = (summary?.admissionStatus ?? []).map((item: any) => ({ status: pretty(item.status), total: item._count.status }));
  const departmentMap = new Map(departments.map(item => [item.id, item.name]));
  const departmentData = (summary?.departmentCounts ?? []).map((item: any) => ({ department: departmentMap.get(item.departmentId) ?? 'Department', total: item._count.departmentId }));
  return <div className="fade-up"><PageHeader title={`Good day, ${user.fullName}`} subtitle="Here is what is happening across the university today." action={<span className="text-[11px] text-slate-400">Academic session overview</span>}/>
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">{cards.map((card, i) => <StatCard key={i} {...card}/>)}</div>
    <div className="grid xl:grid-cols-[1.25fr_.75fr] gap-5 mt-5"><div className="card p-5"><div className="flex items-center justify-between mb-5"><div><h3 className="text-sm font-bold text-slate-800">Admission activity</h3><p className="text-[11px] text-slate-400 mt-1">Applications grouped by current status</p></div><div className="w-9 h-9 rounded-lg bg-[#E8F3F2] text-[#287F83] grid place-items-center"><Activity size={17}/></div></div>{statusData.length ? <ResponsiveContainer width="100%" height={250}><BarChart data={statusData} margin={{ top: 5, right: 10, left: -20, bottom: 35 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf1f4"/><XAxis dataKey="status" tick={{ fontSize: 10, fill: '#94a3b8' }} angle={-24} textAnchor="end" interval={0}/><YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }}/><Tooltip cursor={{ fill: '#f3f8f7' }}/><Bar dataKey="total" fill="#287F83" radius={[5,5,0,0]} maxBarSize={42}/></BarChart></ResponsiveContainer> : <EmptyState title="No admission data yet" description="Application statistics will appear as applications are submitted."/>}</div>
      <div className="card p-5"><div className="flex items-center justify-between mb-4"><div><h3 className="text-sm font-bold text-slate-800">Student distribution</h3><p className="text-[11px] text-slate-400 mt-1">By academic department</p></div><Landmark size={17} className="text-slate-300"/></div>{departmentData.length ? <ResponsiveContainer width="100%" height={250}><AreaChart data={departmentData} margin={{ top: 8, right: 8, left: -22, bottom: 32 }}><defs><linearGradient id="studentFill" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#287F83" stopOpacity={.22}/><stop offset="95%" stopColor="#287F83" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf1f4"/><XAxis dataKey="department" tick={{ fontSize: 10, fill: '#94a3b8' }} angle={-18} textAnchor="end" interval={0}/><YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#94a3b8' }}/><Tooltip/><Area dataKey="total" type="monotone" stroke="#287F83" fill="url(#studentFill)" strokeWidth={2}/></AreaChart></ResponsiveContainer> : <EmptyState title="No student records" description="Department distribution will appear here."/>}</div>
    </div>
    <div className="card mt-5"><div className="p-5 flex items-center justify-between"><div><h3 className="text-sm font-bold text-slate-800">Recent admission applications</h3><p className="text-[11px] text-slate-400 mt-1">Latest submissions across the university</p></div><Link to="/portal/admissions" className="text-xs text-[#287F83] font-bold no-underline flex items-center gap-1">View all <ArrowRight size={13}/></Link></div><div className="table-wrap"><table><thead><tr><th>Applicant</th><th>Application ID</th><th>Programme</th><th>Status</th></tr></thead><tbody>{summary?.recentApplications?.length ? summary.recentApplications.map((item: any) => <tr key={item.id}><td className="font-semibold text-slate-700">{item.applicant?.user?.fullName ?? 'Applicant'}</td><td>{item.applicationNo}</td><td>{item.program?.name}</td><td><Status value={item.status}/></td></tr>) : <tr><td colSpan={4}><EmptyState title="No recent applications" description="New applications will be shown here."/></td></tr>}</tbody></table></div></div>
  </div>;
}

function FileTextIcon(props: any) { return <ClipboardList {...props}/>; }
export function Status({ value }: { value: string }) { const kind = ['APPROVED','ADMITTED','PAID','PRESENT','RESOLVED','PUBLISHED','ACTIVE'].includes(value) ? 'success' : ['REJECTED','ABSENT','OVERDUE','INACTIVE'].includes(value) ? 'danger' : ['SUBMITTED','UNDER_REVIEW','DOCUMENTS_REQUIRED','UNPAID','IN_PROGRESS'].includes(value) ? 'warning' : ''; return <span className={`status-pill ${kind}`}>{pretty(value)}</span>; }
