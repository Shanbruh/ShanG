import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { 
  TrendingUp, 
  Users, 
  CheckCircle, 
  Clock, 
  MoreVertical, 
  Search, 
  Filter,
  DollarSign,
  Smartphone,
  AlertCircle,
  Check,
  Send,
  Loader2,
  Settings as SettingsIcon,
  X,
  Package,
  ArrowRight,
  Bell
} from 'lucide-react';
import { cn } from '../lib/utils';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, query, orderBy, onSnapshot, updateDoc, doc, Timestamp, addDoc, setDoc } from 'firebase/firestore';
import type { RepairJob, JobStatus } from '../types';

export default function AdminDashboard() {
  const { t } = useTranslation();
  const [jobs, setJobs] = useState<RepairJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<JobStatus | 'all'>('all');
  const [statJobsToday, setStatJobsToday] = useState(0);
  const [statRevenue, setStatRevenue] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState({
    easyPaisaNumber: '0300-1234567',
    jazzCashNumber: '0300-1234567',
    dailyLimit: 20,
    assistantAdmins: [] as string[]
  });
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);

  useEffect(() => {
    setCurrentUserEmail(auth.currentUser?.email || null);
    // Fetch Settings
    const unsubSettings = onSnapshot(doc(db, 'config', 'admin_settings'), (snap) => {
      if (snap.exists()) {
        setSettings(snap.data() as any);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'config/admin_settings');
    });

    const q = query(collection(db, 'repair_jobs'), orderBy('createdAt', 'desc'));
    const unsubJobs = onSnapshot(q, (snapshot) => {
      const jobList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as RepairJob));
      setJobs(jobList);
      setLoading(false);

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const todayJobs = jobList.filter(j => {
        const d = j.createdAt instanceof Timestamp ? j.createdAt.toDate() : new Date(j.createdAt as any);
        return d >= today;
      });

      setStatJobsToday(todayJobs.length);
      setStatRevenue(jobList.reduce((acc, j) => acc + (j.amount || 0), 0));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'repair_jobs');
    });

    return () => {
      unsubSettings();
      unsubJobs();
    };
  }, []);

  const saveSettings = async () => {
    const path = 'config/admin_settings';
    try {
      await setDoc(doc(db, 'config', 'admin_settings'), settings);
      setShowSettings(false);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  };

  const sendNotification = async (userId: string, jobId: string, status: string) => {
    if (!userId || userId === 'guest') return;
    
    let message = "";
    switch(status) {
      case 'diagnosing': message = `Aapka phone check (Diagnose) hona shuru ho gaya hai.`; break;
      case 'repaired': message = `Mubarak ho! Aapka phone theek (Repaired) ho gaya hai.`; break;
      case 'not_repaired': message = `Afsos, aapka phone theek nahi ho saka.`; break;
    }

    if (message) {
      const path = 'notifications';
      try {
        await addDoc(collection(db, 'notifications'), {
          userId,
          jobId,
          message,
          status,
          read: false,
          createdAt: Timestamp.now()
        });
      } catch (e) {
        handleFirestoreError(e, OperationType.CREATE, path);
      }
    }
  };

  const updateStatus = async (jobId: string, status: JobStatus, userId: string, manualJobId: string) => {
    const path = `repair_jobs/${jobId}`;
    try {
      await updateDoc(doc(db, 'repair_jobs', jobId), { 
        status, 
        updatedAt: Timestamp.now() 
      });
      
      await sendNotification(userId, manualJobId, status);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, path);
    }
  };

  const verifyPayment = async (jobId: string) => {
    const path = `repair_jobs/${jobId}`;
    try {
      await updateDoc(doc(db, 'repair_jobs', jobId), { 
        paymentVerified: true, 
        updatedAt: Timestamp.now() 
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, path);
    }
  };

  const filteredJobs = filter === 'all' ? jobs : jobs.filter(j => j.status === filter);

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 soft-card p-6 bg-white/80 backdrop-blur-md">
        <div className="space-y-1">
          <div className="flex gap-2">
             <span className="label-micro !text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded shadow-sm">Dashboard</span>
             <span className="label-micro !text-slate-400">HQ Mode</span>
          </div>
          <h2 className="text-display text-2xl font-bold">
            Repair <span className="text-indigo-600">Operations</span>
          </h2>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-100/50 rounded-xl p-1 shrink-0">
             {['all', 'received', 'diagnosing', 'repaired'].map(f => (
               <button 
                key={f}
                onClick={() => setFilter(f as any)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all",
                  filter === f ? "bg-white text-indigo-600 shadow-sm" : "text-slate-400 hover:text-slate-900"
                )}
               >
                 {f}
               </button>
             ))}
          </div>
          <button 
            onClick={() => setShowSettings(true)}
            className="p-2.5 rounded-xl border border-slate-100 text-slate-400 hover:bg-slate-50 hover:text-slate-900 transition-all shrink-0"
            title="Settings"
          >
            <SettingsIcon size={18} />
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard title="Revenue" value={`Rs.${statRevenue.toLocaleString()}`} icon={DollarSign} color="text-emerald-500" />
        <StatCard title="Today's Intake" value={statJobsToday} icon={TrendingUp} color="text-indigo-500" />
        <StatCard title="In Progress" value={jobs.filter(j => j.status === 'diagnosing').length} icon={Clock} color="text-amber-500" />
        <StatCard title="Done" value={jobs.filter(j => j.status === 'repaired').length} icon={CheckCircle} color="text-indigo-600" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Queue */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between px-2 pt-2">
            <h3 className="label-micro !text-slate-400 flex items-center gap-2">
               Active Queue ({filteredJobs.length})
            </h3>
          </div>

          <div className="space-y-3">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 gap-4 soft-card">
                <Loader2 size={24} className="animate-spin text-slate-300" />
                <p className="label-micro animate-pulse">Syncing jobs...</p>
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="py-16 text-center soft-card">
                <p className="label-micro !text-slate-300">No repair jobs found</p>
              </div>
            ) : (
              filteredJobs.map(job => (
                <div key={job.id} className="soft-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group bg-white hover:bg-slate-50/50">
                  <div className="flex gap-4">
                    <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400 border border-slate-100 group-hover:bg-white group-hover:text-indigo-500 transition-all">
                      <Smartphone size={18} />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded shadow-sm">{job.jobId}</span>
                        <StatusBadge status={job.status} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 tracking-tight">{job.deviceModel}</h4>
                      <p className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">{job.customerName}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-6 justify-between sm:justify-end">
                    <div className="text-right sm:pr-4 sm:border-r border-slate-100">
                       <span className="label-micro !text-[8px] !text-slate-300 block mb-0.5">EST. VALUE</span>
                       <span className="text-sm font-bold text-slate-900 tabular-nums">Rs.{job.amount?.toLocaleString() || 0}</span>
                    </div>
                    
                    <div className="flex gap-2">
                      <button 
                        onClick={() => updateStatus(job.id, 'diagnosing', job.userId, job.jobId)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white hover:text-amber-500 hover:shadow-sm border border-transparent hover:border-amber-100 transition-all"
                        title="Start Diagnosis"
                      >
                        <Clock size={16} />
                      </button>
                      <button 
                        onClick={() => updateStatus(job.id, 'repaired', job.userId, job.jobId)}
                        className="p-2 rounded-lg text-slate-400 hover:bg-white hover:text-indigo-600 hover:shadow-sm border border-transparent hover:border-indigo-100 transition-all"
                        title="Mark Finished"
                      >
                        <Check size={16} />
                      </button>
                      
                      {job.status === 'repaired' && !job.paymentVerified && (
                        <button 
                          onClick={() => verifyPayment(job.id)}
                          className="px-3 py-2 bg-indigo-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-700 transition-all ml-2 shadow-lg shadow-indigo-100"
                        >
                          Verify
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* System Pane */}
        <div className="lg:col-span-4 space-y-4">
           <div className="soft-card p-6 space-y-8 sticky top-24 bg-white/80 backdrop-blur-sm">
              <h4 className="label-micro border-b border-slate-100 pb-3 text-indigo-600">System Parameters</h4>
              
              <div className="grid grid-cols-2 gap-3">
                 <SidebarStat label="Efficiency" value="High" color="text-emerald-500" />
                 <SidebarStat label="Cloud Link" value="Active" color="text-indigo-500" />
              </div>
              
              <div className="pt-6 border-t border-slate-100 space-y-4">
                 <div>
                   <span className="label-micro !text-slate-400 block mb-1">Local Time</span>
                   <p className="text-2xl font-bold font-display text-slate-900 tracking-tight tabular-nums">{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                 </div>

                 <div className="p-4 bg-slate-50 rounded-2xl space-y-2 border border-slate-100">
                    <div className="flex items-center gap-2 text-indigo-600 mb-1">
                       <Bell size={14} className="animate-bounce" />
                       <span className="label-micro !text-indigo-600">Notice</span>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed font-medium">
                      All diagnostic logs are being backed up. Check 15 Pro stock.
                    </p>
                 </div>
              </div>
           </div>
        </div>
      </div>

      {/* Settings Panel */}
      {showSettings && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setShowSettings(false)} />
          <motion.div 
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 border border-slate-100"
          >
            <div className="flex justify-between items-start mb-8 border-b border-slate-100 pb-4">
               <div>
                  <h3 className="text-display text-xl font-bold">Preferences</h3>
                  <p className="label-micro !text-slate-400">Update system settings</p>
               </div>
               <button onClick={() => setShowSettings(false)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-50 transition-all">
                <X size={18} />
              </button>
            </div>
            
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="label-micro !text-indigo-600">EasyPaisa</label>
                  <input 
                    type="text" 
                    value={settings.easyPaisaNumber}
                    onChange={(e) => setSettings({ ...settings, easyPaisaNumber: e.target.value })}
                    className="w-full soft-input"
                  />
                </div>
                <div className="space-y-2">
                  <label className="label-micro !text-indigo-600">JazzCash</label>
                  <input 
                    type="text" 
                    value={settings.jazzCashNumber}
                    onChange={(e) => setSettings({ ...settings, jazzCashNumber: e.target.value })}
                    className="w-full soft-input"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="label-micro !text-slate-400">Max Daily Jobs</label>
                <input 
                  type="number" 
                  value={settings.dailyLimit}
                  onChange={(e) => setSettings({ ...settings, dailyLimit: parseInt(e.target.value) })}
                  className="w-full soft-input !text-xl font-bold"
                />
              </div>

              {currentUserEmail === 'zeeshandoes3d@gmail.com' && (
                <div className="space-y-4 pt-6 border-t border-slate-100">
                  <label className="label-micro !text-indigo-600">Manage Assistants</label>
                  <div className="flex gap-2">
                    <input 
                      type="email" 
                      placeholder="Email"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className="flex-1 soft-input !py-2.5"
                    />
                    <button 
                      onClick={() => {
                        if (newAdminEmail && (settings.assistantAdmins?.length || 0) < 2) {
                          setSettings({
                            ...settings,
                            assistantAdmins: [...(settings.assistantAdmins || []), newAdminEmail]
                          });
                          setNewAdminEmail('');
                        }
                      }}
                      disabled={(settings.assistantAdmins?.length || 0) >= 2}
                      className="soft-btn-primary !p-0 w-12 h-11"
                    >
                      <Check size={18} />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {settings.assistantAdmins?.map(email => (
                      <div key={email} className="flex justify-between items-center bg-slate-50 px-4 py-2 rounded-xl border border-slate-100">
                        <span className="text-xs font-medium text-slate-600 truncate pr-4">{email}</span>
                        <button 
                          onClick={() => setSettings({
                            ...settings,
                            assistantAdmins: settings.assistantAdmins.filter(e => e !== email)
                          })}
                          className="text-slate-300 hover:text-red-500 transition-colors"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              
              <button 
                onClick={saveSettings}
                className="soft-btn-primary w-full h-14 mt-4"
              >
                Apply Changes <Send size={18} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );

}

function StatCard({ title, value, icon: Icon, color }: any) {
  return (
    <div className="soft-card p-6 flex items-start justify-between">
      <div className="space-y-2">
        <span className="label-micro !text-slate-400 block">{title}</span>
        <h3 className="text-2xl font-bold font-display text-slate-900 tabular-nums leading-none">{value}</h3>
      </div>
      <div className={cn("p-2 rounded-lg bg-slate-50", color)}>
        <Icon size={20} />
      </div>
    </div>
  );
}

function SidebarStat({ label, value, color }: { label: string, value: string, color?: string }) {
  return (
    <div className="flex flex-col gap-1 p-3 bg-slate-50/50 rounded-xl border border-slate-100">
      <span className="label-micro !text-slate-400 !text-[8px]">{label}</span>
      <span className={cn("text-xs font-bold", color || "text-slate-900")}>{value}</span>
    </div>
  );
}

function StatusBadge({ status }: { status: JobStatus }) {
  const styles = {
    received: "bg-blue-50 text-blue-600 border-blue-100",
    diagnosing: "bg-amber-50 text-amber-600 border-amber-100",
    repaired: "bg-indigo-50 text-indigo-600 border-indigo-100",
    not_repaired: "bg-rose-50 text-rose-600 border-rose-100",
    closed: "bg-slate-100 text-slate-500 border-slate-200"
  };
  
  return (
    <span className={cn("text-[8px] font-bold uppercase px-2 py-0.5 rounded-full border shadow-sm", styles[status])}>
      {status.replace('_', ' ')}
    </span>
  );
}
