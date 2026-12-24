import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowRight, CheckCircle2, ClipboardList, FileCheck2, RefreshCw, Trash2 } from 'lucide-react';
import { api, messageFrom } from '../lib/api';
import type { User } from '../types';
import { EmptyState, PageHeader, Toast } from '../components/ui';
import { Status } from './Dashboard';

const schema = z.object({
  programId: z.string().min(1, 'Choose a programme.'), academicSessionId: z.string().min(1, 'Choose an academic session.'),
  fullName: z.string().min(2, 'Enter your full name.'), phone: z.string().min(7, 'Enter a valid phone number.'), city: z.string().min(2, 'Enter your city.'),
  qualification: z.string().min(2, 'Enter your latest qualification.'), institution: z.string().min(2, 'Enter your institution.'), marks: z.coerce.number().min(0).max(1100), passingYear: z.coerce.number().min(1990).max(2035)
});
type ApplicationValues = z.infer<typeof schema>;
const statusOptions = ['SUBMITTED','UNDER_REVIEW','DOCUMENTS_REQUIRED','TEST_SCHEDULED','INTERVIEW_SCHEDULED','APPROVED','REJECTED','ADMITTED'];
const nice = (value: string) => value.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

export function AdmissionsPage({ user }: { user: User }) {
  const applicantMode = user.role === 'APPLICANT';
  const [applications,setApplications] = useState<any[]>([]); const [programs,setPrograms] = useState<any[]>([]); const [sessions,setSessions] = useState<any[]>([]);
  const [loading,setLoading] = useState(true); const [error,setError] = useState(''); const [toast,setToast] = useState<{type:'success'|'error'|'info';message:string}|null>(null); const [busy,setBusy] = useState<string|null>(null); const [conversionTargets,setConversionTargets]=useState<Record<string,string>>({});
  const form = useForm<ApplicationValues>({ resolver:zodResolver(schema), defaultValues:{programId:'',academicSessionId:'',fullName:user.fullName,phone:'',city:'Multan',qualification:'',institution:'',marks:0,passingYear:new Date().getFullYear()} });
  const load = async () => {
    setLoading(true); setError('');
    try {
      if (applicantMode) {
        const [apps,overview] = await Promise.all([api.get('/admissions/mine'),api.get('/public/overview')]);
        setApplications(apps.data.data ?? []); setPrograms(overview.data.programs ?? []); setSessions(overview.data.sessions ?? []);
      } else { const { data } = await api.get('/resources/applications',{params:{limit:100}}); setApplications(data.data ?? []); }
    } catch (err) { setError(messageFrom(err)); } finally { setLoading(false); }
  };
  useEffect(()=>{load();},[user.role]);
  const submit = async (values: ApplicationValues) => {
    setBusy('submit');
    try {
      await api.post('/admissions/apply',{ programId:values.programId, academicSessionId:values.academicSessionId, personalDetails:{fullName:values.fullName,phone:values.phone,city:values.city}, academicDetails:{qualification:values.qualification,institution:values.institution,marks:values.marks,passingYear:values.passingYear} });
      setToast({type:'success',message:'Your admission application has been submitted.'}); form.reset({...values}); await load();
    } catch(err) { setToast({type:'error',message:messageFrom(err)}); } finally { setBusy(null); }
  };
  const changeStatus = async (id:string,status:string) => {
    setBusy(id);
    try { await api.patch(`/admissions/${id}/status`,{status}); setToast({type:'success',message:`Application status changed to ${nice(status)}.`}); await load(); }
    catch(err) { setToast({type:'error',message:messageFrom(err)}); } finally { setBusy(null); }
  };
  const convert = async (id:string) => {
    const targetType=conversionTargets[id]??'STUDENT';
    if(targetType==='APPLICANT'){setToast({type:'info',message:'This account will remain an Applicant.'});return;}
    setBusy(id);
    try { await api.post(`/admissions/${id}/convert`,{targetType}); setToast({type:'success',message:targetType==='FACULTY'?'Applicant converted to a Faculty / Teacher account.':'Applicant converted to a Student account.'}); await load(); }
    catch(err) { setToast({type:'error',message:messageFrom(err)}); } finally { setBusy(null); }
  };
  const deleteApplication=async(app:any)=>{if(!window.confirm(`Permanently delete application ${app.applicationNo}? Its documents and assessments will also be deleted. The applicant account will remain.`))return;setBusy(app.id);try{await api.delete(`/admissions/${app.id}`);setToast({type:'success',message:`Application ${app.applicationNo} permanently deleted.`});await load();}catch(err){setToast({type:'error',message:messageFrom(err)});}finally{setBusy(null);}};

  if (applicantMode) return <div className="fade-up"><PageHeader title="Online admissions" subtitle="Submit your application and follow each stage of the admission process." action={<button className="btn-secondary" onClick={load}><RefreshCw size={14}/> Refresh</button>}/>
    <div className="grid lg:grid-cols-[.8fr_1.2fr] gap-5 items-start"><div className="card p-5"><div className="w-10 h-10 rounded-xl bg-[#E8F3F2] text-[#287F83] grid place-items-center"><ClipboardList size={19}/></div><h3 className="font-bold text-slate-800 mt-4">Application checklist</h3><div className="mt-4 space-y-3">{['Applicant details','Academic background','Programme selection','Application submission','Application review'].map((item,i)=><div key={item} className="flex items-center gap-3"><div className={`w-6 h-6 rounded-full grid place-items-center text-[10px] font-bold ${i===4?'bg-slate-100 text-slate-400':'bg-[#E8F3F2] text-[#287F83]'}`}>{i+1}</div><p className="text-xs text-slate-600">{item}</p></div>)}</div><p className="text-[10px] text-slate-400 leading-5 mt-6">Keep your academic information accurate. Required supporting documents can be uploaded through the Documents section when requested.</p></div>
    <div className="card p-5 sm:p-6"><div className="flex items-center justify-between mb-5"><div><h3 className="font-bold text-slate-800">New admission application</h3><p className="text-[11px] text-slate-400 mt-1">Complete the required fields below.</p></div><FileCheck2 size={18} className="text-[#287F83]"/></div>{error && <p className="text-xs text-rose-600 mb-3">{error}</p>}
      <form onSubmit={form.handleSubmit(submit)} className="space-y-4"><div className="grid sm:grid-cols-2 gap-4">{([['fullName','Full name','text'],['phone','Phone number','tel'],['city','City','text'],['qualification','Latest qualification','text'],['institution','Previous institution','text'],['marks','Obtained marks','number'],['passingYear','Passing year','number']] as const).map(([key,label,type])=><label key={key} className="block"><span className="text-xs font-semibold text-slate-600">{label}</span><input className="input mt-2" type={type} {...form.register(key as keyof ApplicationValues)}/>{form.formState.errors[key as keyof ApplicationValues] && <span className="text-[10px] text-rose-500">{String(form.formState.errors[key as keyof ApplicationValues]?.message)}</span>}</label>)}
      <label className="block"><span className="text-xs font-semibold text-slate-600">Degree programme</span><select className="input mt-2" {...form.register('programId')}><option value="">Select programme</option>{programs.map(item=><option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select>{form.formState.errors.programId && <span className="text-[10px] text-rose-500">{form.formState.errors.programId.message}</span>}</label>
      <label className="block"><span className="text-xs font-semibold text-slate-600">Academic session</span><select className="input mt-2" {...form.register('academicSessionId')}><option value="">Select session</option>{sessions.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select>{form.formState.errors.academicSessionId && <span className="text-[10px] text-rose-500">{form.formState.errors.academicSessionId.message}</span>}</label></div>
      <button disabled={busy==='submit' || !programs.length || !sessions.length} className="btn-primary w-full sm:w-auto">{busy==='submit'?'Submitting…':'Submit application'} <ArrowRight size={14}/></button></form>
    </div></div>
    <div className="card p-5 mt-5"><div className="flex justify-between items-center mb-4"><div><h3 className="text-sm font-bold text-slate-800">My applications</h3><p className="text-[11px] text-slate-400 mt-1">Track submitted applications and admission decisions.</p></div><span className="text-xs text-slate-400">{applications.length} total</span></div>{loading ? <p className="text-xs text-slate-400 py-5">Loading applications…</p> : applications.length ? applications.map(app=><div key={app.id} className="py-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3"><div><p className="text-xs font-bold text-slate-700">{app.applicationNo}</p><p className="text-[11px] text-slate-500 mt-1">{app.program?.name} · {app.academicSession?.title}</p><p className="text-[10px] text-slate-400 mt-1">Submitted {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : '—'}</p></div><Status value={app.status}/></div>) : <EmptyState title="No applications yet" description="Submit the form above to begin your admission process."/>}</div>
    <Toast toast={toast} onClose={()=>setToast(null)}/>
  </div>;

  return <div className="fade-up"><PageHeader title="Admission applications" subtitle="Review applications, update progress and convert admitted applicants into student records." action={<button className="btn-secondary" onClick={load}><RefreshCw size={14}/> Refresh</button>}/>
    <div className="grid sm:grid-cols-3 gap-4 mb-5"><div className="card p-4"><p className="text-[11px] text-slate-500">Total applications</p><p className="text-2xl font-bold text-slate-800 mt-2">{applications.length}</p></div><div className="card p-4"><p className="text-[11px] text-slate-500">Under review</p><p className="text-2xl font-bold text-slate-800 mt-2">{applications.filter(a=>['SUBMITTED','UNDER_REVIEW','DOCUMENTS_REQUIRED'].includes(a.status)).length}</p></div><div className="card p-4"><p className="text-[11px] text-slate-500">Admitted</p><p className="text-2xl font-bold text-slate-800 mt-2">{applications.filter(a=>a.status==='ADMITTED').length}</p></div></div>
    {error && <div className="text-xs text-rose-600 bg-rose-50 rounded-lg p-3 mb-4">{error}</div>}
    <div className="card overflow-hidden"><div className="p-5"><h3 className="text-sm font-bold text-slate-800">Application queue</h3><p className="text-[11px] text-slate-400 mt-1">Use the status control to update an application's progress.</p></div><div className="table-wrap"><table><thead><tr><th>Applicant</th><th>Application no.</th><th>Programme</th><th>Submitted</th><th>Current status</th><th>Update status</th><th>Action</th></tr></thead><tbody>
      {loading && [1,2,3].map(i => <tr key={i}><td colSpan={7}><div className="skeleton h-4 w-full" /></td></tr>)}
      {!loading && applications.map(app => <tr key={app.id}><td className="font-semibold text-slate-700">{app.applicant?.user?.fullName ?? 'Applicant'}</td><td>{app.applicationNo}</td><td>{app.program?.name}</td><td>{app.submittedAt ? new Date(app.submittedAt).toLocaleDateString() : '—'}</td><td><Status value={app.status}/></td><td><select className="input min-w-36 py-2" value={app.status} disabled={busy===app.id} onChange={e=>changeStatus(app.id,e.target.value)}>{statusOptions.map(status=><option key={status} value={status}>{nice(status)}</option>)}</select></td><td><div className="flex items-center gap-2">{['APPROVED','ADMITTED'].includes(app.status) && <><select aria-label={`Account type for ${app.applicationNo}`} className="input min-w-36 py-2" value={conversionTargets[app.id]??'STUDENT'} disabled={busy===app.id||app.applicant?.user?.role!=='APPLICANT'} onChange={e=>setConversionTargets(old=>({...old,[app.id]:e.target.value}))}><option value="STUDENT">Student</option><option value="FACULTY">Faculty / Teacher</option><option value="APPLICANT">Other: keep Applicant</option></select><button disabled={busy===app.id||app.applicant?.user?.role!=='APPLICANT'||conversionTargets[app.id]==='APPLICANT'} onClick={()=>convert(app.id)} className="text-[11px] text-[#287F83] font-bold hover:underline disabled:text-slate-300">{app.applicant?.user?.role==='STUDENT'?'Converted to Student':app.applicant?.user?.role==='FACULTY'?'Converted to Faculty':'Convert account'}</button></>}<button disabled={busy===app.id} title="Permanently delete application" onClick={()=>deleteApplication(app)} className="text-rose-500 hover:text-rose-700 disabled:opacity-40"><Trash2 size={15}/></button></div></td></tr>)}
      {!loading && applications.length === 0 && <tr><td colSpan={7}><EmptyState title="No applications in the queue" description="Applications submitted by applicants will appear here."/></td></tr>}
    </tbody></table></div></div>
    <Toast toast={toast} onClose={()=>setToast(null)}/>
  </div>;
}
