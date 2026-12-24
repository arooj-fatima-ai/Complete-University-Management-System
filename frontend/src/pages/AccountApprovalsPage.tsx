import { useEffect, useState } from 'react';
import { Check, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { api, messageFrom } from '../lib/api';
import { EmptyState, PageHeader, Toast } from '../components/ui';

export function AccountApprovalsPage() {
  const [data, setData] = useState<any>({ data: [], departments: [], programs: [], sections: [] });
  const [status, setStatus] = useState('PENDING');
  const [values, setValues] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<any>(null);
  const [busy, setBusy] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const { data: result } = await api.get('/admin/registrations', { params: { status } });
      setData(result);
      setValues(old => {
        const next = { ...old };
        for (const request of result.data) {
          const details = request.details ?? {};
          next[request.id] ??= { programId: details.programId ?? '', studentNo: '', registrationNo: '', admissionDate: new Date().toISOString().slice(0, 10), sectionId: '', employeeNo: '', designation: 'Faculty / Teacher', departmentIds: details.departmentIds ?? [], reviewNote: '' };
        }
        return next;
      });
    } catch (error) { setToast({ type: 'error', message: messageFrom(error) }); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [status]);
  const set = (id: string, key: string, value: any) => setValues(old => ({ ...old, [id]: { ...old[id], [key]: value } }));
  const decide = async (request: any, decision: 'APPROVE' | 'REJECT') => {
    const form = values[request.id] ?? {};
    if (decision === 'APPROVE' && !window.confirm(`Approve ${request.user.fullName} as ${request.type.toLowerCase()}? This enables their account.`)) return;
    setBusy(request.id);
    try {
      const body: any = { decision, reviewNote: form.reviewNote };
      if (request.type === 'STUDENT') Object.assign(body, { programId: form.programId, studentNo: form.studentNo || form.registrationNo, registrationNo: form.registrationNo, admissionDate: new Date(`${form.admissionDate}T00:00:00.000Z`).toISOString(), sectionId: form.sectionId || null });
      if (request.type === 'FACULTY') Object.assign(body, { employeeNo: form.employeeNo, designation: form.designation, departmentIds: form.departmentIds });
      await api.patch(`/admin/registrations/${request.id}/decision`, body);
      setToast({ type: 'success', message: decision === 'APPROVE' ? 'Account approved and activated.' : 'Registration rejected.' });
      await load();
    } catch (error) { setToast({ type: 'error', message: messageFrom(error) }); }
    finally { setBusy(''); }
  };

  return <div className="fade-up">
    <PageHeader title="Account approvals" subtitle="Review student, faculty and applicant registrations before enabling portal access." action={<button className="btn-secondary" onClick={load}><RefreshCw size={14}/> Refresh</button>}/>
    <div className="flex flex-wrap gap-2 mb-5">{['PENDING', 'APPROVED', 'REJECTED'].map(value => <button key={value} onClick={() => setStatus(value)} className={`rounded-lg px-4 py-2 text-xs font-bold ${status === value ? 'bg-[#287F83] text-white' : 'bg-white border border-slate-200 text-slate-500'}`}>{value === 'PENDING' ? 'Pending review' : value === 'APPROVED' ? 'Approved' : 'Rejected'}</button>)}</div>
    {loading ? <div className="card p-7"><div className="skeleton h-5 w-48"/><div className="skeleton h-4 w-full mt-4"/></div> : data.data.length === 0 ? <div className="card"><EmptyState title={`No ${status.toLowerCase()} registrations`} description="New registrations will appear here for review." icon={Search}/></div> : <div className="space-y-4">{data.data.map((request: any) => {
      const details = request.details ?? {};
      const form = values[request.id] ?? {};
      const sections = data.sections.filter((section: any) => section.programId === form.programId && section.batchStartYear === Number(String(form.admissionDate).slice(0, 4)));
      return <article key={request.id} className="card overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-3"><div className="flex gap-4">{details.photoPath ? <img className="w-16 h-16 rounded-xl object-cover border border-slate-100" src={`/api/admin/registrations/${request.id}/photo`} alt="Applicant profile"/> : <div className="w-16 h-16 rounded-xl bg-[#E8F3F2] text-[#287F83] grid place-items-center"><ShieldCheck size={22}/></div>}<div><div className="flex items-center gap-2"><h2 className="font-bold text-slate-800">{request.user.fullName}</h2><span className="status-pill info">{request.type}</span><span className={`status-pill ${request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'danger' : 'warning'}`}>{request.status}</span></div><p className="text-xs text-slate-500 mt-1">{request.type === 'APPLICANT' ? request.status === 'APPROVED' ? `Account login: ${request.user.contactEmail ?? request.user.email}` : `Contact: ${request.user.contactEmail ?? 'not provided'}` : request.status === 'APPROVED' ? `Institutional login: ${request.user.email}` : request.user.contactEmail ? `Contact: ${request.user.contactEmail}` : 'No personal email requested'} · {details.phone ?? 'No phone supplied'}</p><p className="text-[10px] text-slate-400 mt-1">Submitted {new Date(request.createdAt).toLocaleString()}</p>{request.reviewNote && <p className="text-xs text-slate-600 mt-2">Review note: {request.reviewNote}</p>}</div></div>{request.status !== 'PENDING' && request.reviewer && <p className="text-[10px] text-slate-400">Reviewed by {request.reviewer.fullName}</p>}</div>
        {request.type === 'STUDENT' && <div className="p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4"><label className="text-xs text-slate-600">Approved programme<select disabled={request.status !== 'PENDING'} className="input mt-1" value={form.programId} onChange={e => set(request.id, 'programId', e.target.value)}><option value="">Select programme</option>{data.programs.map((program: any) => <option key={program.id} value={program.id}>{program.name} ({program.code})</option>)}</select></label><label className="text-xs text-slate-600">Student ID<input disabled={request.status !== 'PENDING'} className="input mt-1" value={form.studentNo} onChange={e => set(request.id, 'studentNo', e.target.value)} placeholder="Set official student ID"/></label><label className="text-xs text-slate-600">Registration number<input disabled={request.status !== 'PENDING'} className="input mt-1" value={form.registrationNo} onChange={e => set(request.id, 'registrationNo', e.target.value)} placeholder="Required for institutional email"/></label><label className="text-xs text-slate-600">Admission date<input disabled={request.status !== 'PENDING'} className="input mt-1" type="date" value={form.admissionDate} onChange={e => set(request.id, 'admissionDate', e.target.value)}/></label><label className="text-xs text-slate-600 sm:col-span-2">Batch and section<select disabled={request.status !== 'PENDING'} className="input mt-1" value={form.sectionId} onChange={e => set(request.id, 'sectionId', e.target.value)}><option value="">Assign section after programme/date</option>{sections.map((section: any) => <option key={section.id} value={section.id}>{section.batchStartYear}–{section.batchEndYear} · Section {section.name}</option>)}</select></label></div>}
        {request.type === 'FACULTY' && <div className="p-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-4"><label className="text-xs text-slate-600">Employee number<input disabled={request.status !== 'PENDING'} className="input mt-1" value={form.employeeNo} onChange={e => set(request.id, 'employeeNo', e.target.value)} placeholder="Set official employee number"/></label><label className="text-xs text-slate-600">Designation<input disabled={request.status !== 'PENDING'} className="input mt-1" value={form.designation} onChange={e => set(request.id, 'designation', e.target.value)}/></label><label className="text-xs text-slate-600 sm:col-span-2 lg:col-span-3">Approved teaching departments<select disabled={request.status !== 'PENDING'} multiple className="input mt-1 min-h-24" value={form.departmentIds} onChange={e => set(request.id, 'departmentIds', Array.from(e.target.selectedOptions).map(option => option.value))}>{data.departments.map((department: any) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label><div className="text-xs text-slate-500 sm:col-span-2 lg:col-span-3">{details.qualifications} · {details.specialization} · {details.experienceYears} years’ experience</div></div>}
        {request.type === 'APPLICANT' && <div className="px-5 pt-4 text-xs text-slate-500">Applicant access uses the contact email provided during registration.</div>}
        <div className="px-5 pb-5"><label className="text-xs text-slate-600">Review note<textarea disabled={request.status !== 'PENDING'} className="input mt-1 min-h-16" value={form.reviewNote} onChange={e => set(request.id, 'reviewNote', e.target.value)} maxLength={1000}/></label></div>
        {request.status === 'PENDING' && <div className="px-5 pb-5 flex justify-end gap-2"><button disabled={busy === request.id} className="btn-secondary text-rose-600" onClick={() => decide(request, 'REJECT')}><X size={14}/> Reject</button><button disabled={busy === request.id} className="btn-primary" onClick={() => decide(request, 'APPROVE')}><Check size={14}/>{busy === request.id ? 'Saving…' : 'Approve and activate'}</button></div>}
      </article>;
    })}</div>}
    <Toast toast={toast} onClose={() => setToast(null)}/>
  </div>;
}
