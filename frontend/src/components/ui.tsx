import { AnimatePresence, motion } from 'framer-motion';
import { X, Search, Plus, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6"><div><h1 className="text-[22px] font-bold tracking-tight text-slate-800">{title}</h1>{subtitle && <p className="text-[13px] text-slate-500 mt-1">{subtitle}</p>}</div>{action}</div>;
}

export function StatCard({ label, value, icon: Icon, helper, tone = 'teal' }: { label: string; value: string | number; icon: any; helper?: string; tone?: 'teal' | 'blue' | 'amber' | 'green' }) {
  const tones = { teal: 'bg-[#E8F3F2] text-[#287F83]', blue: 'bg-blue-50 text-blue-600', amber: 'bg-amber-50 text-amber-600', green: 'bg-emerald-50 text-emerald-600' };
  return <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card p-5"><div className="flex justify-between items-start gap-3"><div><p className="text-[12px] text-slate-500 font-medium">{label}</p><p className="text-[27px] font-bold text-slate-800 mt-2 tracking-tight">{value ?? '—'}</p>{helper && <p className="text-[11px] text-slate-400 mt-1">{helper}</p>}</div><div className={`w-10 h-10 rounded-xl grid place-items-center ${tones[tone]}`}><Icon size={19}/></div></div></motion.div>;
}

export function EmptyState({ title = 'No records found', description = 'Try adjusting your search or create a new record.', icon: Icon = Search }: { title?: string; description?: string; icon?: any }) {
  return <div className="py-14 text-center"><div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 grid place-items-center mb-3"><Icon size={21}/></div><p className="text-sm font-semibold text-slate-700">{title}</p><p className="text-xs text-slate-400 mt-1">{description}</p></div>;
}

export function Modal({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return <AnimatePresence>{open && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><motion.div className={`modal-panel ${wide ? 'max-w-3xl' : ''}`} initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: .18 }}><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h3 className="font-bold text-slate-800 text-sm">{title}</h3><button className="text-slate-400 hover:text-slate-700" onClick={onClose} aria-label="Close dialog"><X size={18}/></button></div><div className="p-5">{children}</div></motion.div></motion.div>}</AnimatePresence>;
}

export function Toast({ toast, onClose }: { toast: { type: 'success' | 'error' | 'info'; message: string } | null; onClose: () => void }) {
  if (!toast) return null;
  const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;
  const color = toast.type === 'success' ? 'text-emerald-600 bg-emerald-50 border-emerald-100' : toast.type === 'error' ? 'text-rose-600 bg-rose-50 border-rose-100' : 'text-blue-600 bg-blue-50 border-blue-100';
  return <div className={`fixed z-[100] bottom-5 right-5 max-w-sm flex items-center gap-3 border rounded-xl px-4 py-3 shadow-lg bg-white ${color}`}><Icon size={18}/><p className="text-xs font-semibold flex-1">{toast.message}</p><button onClick={onClose}><X size={15}/></button></div>;
}

export function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`btn-primary disabled:opacity-50 disabled:cursor-not-allowed ${props.className ?? ''}`}>{children ?? <><Plus size={15}/> Add new</>}</button>;
}
