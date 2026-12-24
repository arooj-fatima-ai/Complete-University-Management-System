import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { api, messageFrom } from '../lib/api';
import type { User } from '../types';

export function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState('admin@nfciet.test');
  const [password, setPassword] = useState('NFCdemo@123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setLoading(true);
    try { const { data } = await api.post('/auth/login', { email, password }); onLogin(data.user); navigate('/'); }
    catch (err) { setError(messageFrom(err)); } finally { setLoading(false); }
  };
  return <div className="min-h-screen grid lg:grid-cols-[1fr_1fr] bg-white">
    <div className="hidden lg:flex flex-col justify-between p-12 bg-[#287F83] text-white relative overflow-hidden">
      <div className="absolute -right-28 -bottom-28 w-[520px] h-[520px] rounded-full border border-white/10"/><div className="absolute -right-12 -bottom-12 w-[360px] h-[360px] rounded-full border border-white/10"/>
      <Link to="/" className="flex items-center gap-3 text-white no-underline relative"><div className="w-11 h-11 rounded-xl bg-white text-[#287F83] grid place-items-center font-extrabold">NFC</div><div><p className="font-bold tracking-wide">NFC-IET</p><p className="text-xs text-white/70">University Management System</p></div></Link>
      <div className="relative max-w-xl"><p className="text-xs uppercase tracking-[.2em] text-white/60 mb-4">One connected campus</p><h1 className="text-4xl xl:text-5xl font-bold leading-[1.15]">A smarter way to manage university life.</h1><p className="text-white/75 text-sm leading-7 mt-6 max-w-md">A centralized workspace for admissions, academics, student services, faculty and administration.</p></div>
      <p className="text-xs text-white/60 relative">NFC Institute of Engineering and Technology · Multan</p>
    </div>
    <div className="flex items-center justify-center p-6 sm:p-10">
      <div className="w-full max-w-[420px]"><Link to="/" className="inline-flex items-center gap-2 text-xs text-slate-500 hover:text-[#287F83] mb-12"><ArrowLeft size={14}/> Back to website</Link>
        <div className="mb-8"><div className="lg:hidden w-12 h-12 rounded-xl bg-[#287F83] text-white grid place-items-center font-extrabold mb-5">NFC</div><h2 className="text-2xl font-bold text-slate-800">Welcome back</h2><p className="text-sm text-slate-500 mt-2">Sign in to your NFC-IET portal account.</p></div>
        <form onSubmit={submit} className="space-y-5">
          <label className="block"><span className="text-xs font-semibold text-slate-600">Email address</span><div className="relative mt-2"><Mail size={16} className="absolute left-3 top-3.5 text-slate-400"/><input className="input pl-10 py-3" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required/></div></label>
          <label className="block"><span className="text-xs font-semibold text-slate-600">Password</span><div className="relative mt-2"><LockKeyhole size={16} className="absolute left-3 top-3.5 text-slate-400"/><input className="input pl-10 pr-10 py-3" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/><button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-slate-400">{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></label>
          {error && <p className="text-xs text-rose-600 bg-rose-50 rounded-lg p-3">{error}</p>}
          <button disabled={loading} className="btn-primary w-full py-3">{loading ? 'Signing in…' : 'Sign in to portal'}</button>
        </form>
        <div className="mt-7 text-center text-xs text-slate-500">New applicant? <Link className="font-bold text-[#287F83]" to="/register">Create an account</Link></div>
        <div className="mt-10 p-4 bg-[#F5F8F8] rounded-xl border border-[#e6eeee]"><p className="text-[11px] text-slate-500 font-bold uppercase tracking-wider mb-2">Demo sign in</p><p className="text-xs text-slate-600">admin@nfciet.test</p><p className="text-xs text-slate-600">NFCdemo@123</p><p className="text-[10px] text-slate-400 mt-2">Demo accounts are for local evaluation only.</p></div>
      </div>
    </div>
  </div>;
}

export function RegisterPage(_props: { onLogin: (user: User) => void }) {
  const [type,setType]=useState<'STUDENT'|'FACULTY'|'APPLICANT'>('APPLICANT');
  const [form,setForm]=useState<any>({fullName:'',email:'',phone:'',password:'',address:'',programId:'',guardianName:'',guardianPhone:'',dateOfBirth:'',departmentIds:[],qualifications:'',specialization:'',experienceYears:'0'});
  const [photo,setPhoto]=useState<File|null>(null);const [references,setReferences]=useState<any>({departments:[],programs:[]});
  const [error,setError]=useState('');const [loading,setLoading]=useState(false);const [submitted,setSubmitted]=useState(false);
  useEffect(()=>{api.get('/public/reference-data').then(({data})=>setReferences(data)).catch(()=>{});},[]);
  const update=(key:string,value:any)=>setForm((old:any)=>({...old,[key]:value}));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const body=new FormData();body.append('type',type);Object.entries(form).forEach(([key,value])=>{if(key==='departmentIds')body.append(key,JSON.stringify(value));else if(value!==undefined&&value!==null)body.append(key,String(value));});if(photo)body.append('photo',photo);
      await api.post('/registrations',body,{headers:{'Content-Type':'multipart/form-data'}});setSubmitted(true);
    } catch (err) { setError(messageFrom(err)); } finally { setLoading(false); }
  };
  if(submitted)return <div className="min-h-screen bg-[#F5F7F8] grid place-items-center p-5"><div className="card p-8 max-w-lg text-center"><div className="w-12 h-12 mx-auto rounded-full bg-[#E8F3F2] text-[#287F83] grid place-items-center text-xl font-bold">✓</div><h1 className="text-2xl font-bold text-slate-800 mt-4">Registration submitted</h1><p className="text-sm text-slate-500 leading-6 mt-3">Your {type==='STUDENT'?'student':type==='FACULTY'?'faculty':'applicant'} registration is pending administrator approval. {type==='APPLICANT'?'You can sign in with your contact email after approval.':'The university will assign and provide your institutional login email after approval.'}</p><Link className="btn-primary inline-flex mt-6" to="/login">Return to sign in</Link></div></div>;
  const field=(key:string,label:string,inputType='text',required=true)=><label key={key} className="block"><span className="text-xs font-semibold text-slate-600">{label}</span><input className="input mt-2 py-2.5" type={inputType} value={form[key]} onChange={event=>update(key,event.target.value)} required={required} autoComplete={key==='password'?'new-password':undefined}/></label>;
  return <div className="min-h-screen bg-[#F5F7F8] flex items-center justify-center p-4 sm:p-6"><div className="card p-6 sm:p-9 w-full max-w-2xl"><Link to="/" className="text-xs text-[#287F83] inline-flex gap-2 items-center mb-6"><ArrowLeft size={14}/> Back to website</Link><div className="mb-6"><p className="text-[11px] uppercase tracking-[.16em] text-[#287F83] font-bold">NFC-IET registration</p><h1 className="text-2xl font-bold text-slate-800 mt-2">Choose your account type</h1><p className="text-sm text-slate-500 mt-2">Student and faculty accounts are reviewed by the university before portal access is enabled.</p></div>
    <div className="grid grid-cols-3 gap-2 mb-6">{(['STUDENT','FACULTY','APPLICANT'] as const).map(option=><button type="button" key={option} onClick={()=>{setType(option);setError('');}} className={`rounded-lg border px-2 py-3 text-xs font-bold ${type===option?'border-[#287F83] bg-[#E8F3F2] text-[#287F83]':'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{option==='FACULTY'?'Faculty / Teacher':option==='STUDENT'?'Student':'Applicant'}</button>)}</div>
    <form onSubmit={submit} className="space-y-4"><div className="grid sm:grid-cols-2 gap-4">{field('fullName','Full name')}{type==='APPLICANT'&&field('email','Contact email','email')}{field('phone','Contact phone','tel')}{field('password','Password (minimum 8 characters)','password')}
      {type==='STUDENT'&&<><label className="block"><span className="text-xs font-semibold text-slate-600">Intended degree programme</span><select className="input mt-2 py-2.5" value={form.programId} onChange={e=>update('programId',e.target.value)} required><option value="">Select programme</option>{references.programs.map((program:any)=><option key={program.id} value={program.id}>{program.name} ({program.code})</option>)}</select></label>{field('dateOfBirth','Date of birth','date',false)}{field('guardianName','Guardian name','text',false)}{field('guardianPhone','Guardian phone','tel',false)}</>}
      {type==='FACULTY'&&<><label className="block sm:col-span-2"><span className="text-xs font-semibold text-slate-600">Departments you are associated with</span><select multiple className="input mt-2 min-h-28" value={form.departmentIds} onChange={e=>update('departmentIds',Array.from(e.target.selectedOptions).map(option=>option.value))} required>{references.departments.map((department:any)=><option key={department.id} value={department.id}>{department.name}</option>)}</select><span className="text-[10px] text-slate-400">Select every department where you may teach.</span></label>{field('qualifications','Qualifications')}{field('specialization','Specialization')}{field('experienceYears','Experience (years)','number')}</>}
      <label className="block sm:col-span-2"><span className="text-xs font-semibold text-slate-600">Address</span><textarea className="input mt-2 min-h-20" value={form.address} onChange={e=>update('address',e.target.value)} maxLength={300}/></label>
      {(type==='STUDENT'||type==='FACULTY')&&<label className="block sm:col-span-2"><span className="text-xs font-semibold text-slate-600">Profile photograph (JPG, up to 5 MB)</span><input className="input mt-2 py-2" type="file" accept="image/jpeg,.jpg,.jpeg" onChange={(e:ChangeEvent<HTMLInputElement>)=>setPhoto(e.target.files?.[0]??null)}/></label>}
    </div>{error&&<p className="text-xs text-rose-600 bg-rose-50 rounded-lg p-3">{error}</p>}<button className="btn-primary w-full py-3" disabled={loading}>{loading?'Submitting…':type==='APPLICANT'?'Create applicant account':'Submit for approval'}</button></form>
    <p className="text-xs text-center text-slate-500 mt-6">Already registered? <Link to="/login" className="text-[#287F83] font-bold">Sign in</Link></p>
  </div></div>;
}
