import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Smartphone, 
  Battery, 
  Video, 
  Wifi, 
  Zap, 
  Volume2, 
  Camera, 
  Mic, 
  HardDrive,
  Wrench,
  ChevronRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CreditCard,
  QrCode,
  Check,
  MapPin,
  Search,
  X
} from 'lucide-react';
import { cn, generateJobId } from '../lib/utils';
import { diagnoseIssue } from '../lib/gemini';
import { db, auth, handleFirestoreError, OperationType } from '../lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, getDocs, onSnapshot, doc } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import type { DiagnosisResult, RepairJob, PricingTier, JobStatus } from '../types';

function StatusBadge({ status }: { status: JobStatus }) {
  const styles = {
    received: "bg-blue-50 text-blue-600 border-blue-100",
    diagnosing: "bg-amber-50 text-amber-600 border-amber-100",
    repaired: "bg-indigo-50 text-indigo-600 border-indigo-100",
    not_repaired: "bg-rose-50 text-rose-600 border-rose-100",
    closed: "bg-slate-100 text-slate-500 border-slate-200"
  };
  
  return (
    <span className={cn("text-[9px] font-bold uppercase px-3 py-1 rounded-full border shadow-sm", styles[status])}>
      {status.replace('_', ' ')}
    </span>
  );
}

const BRANDS = ['Apple', 'Samsung', 'Google', 'OnePlus', 'Xiaomi', 'Oppo', 'Vivo', 'Realme', 'Infinix'];
const PROBLEMS = [
  { id: 'screen', icon: Smartphone, label: 'Screen / Display', labelRoman: 'Screen ka masla' },
  { id: 'battery', icon: Battery, label: 'Battery / Charging', labelRoman: 'Battery ya Charging' },
  { id: 'camera', icon: Camera, label: 'Camera', labelRoman: 'Camera' },
  { id: 'sound', icon: Volume2, label: 'Sound / Mic', labelRoman: 'Awaz ya Mic' },
  { id: 'connectivity', icon: Wifi, label: 'Network / Wifi', labelRoman: 'Sim ya Wifi' },
  { id: 'performance', icon: Zap, label: 'Slow / Hanging', labelRoman: 'Phone slow hai' },
  { id: 'water', icon: Video, label: 'Water Damage', labelRoman: 'Pani mein gir gaya' },
  { id: 'other', icon: HardDrive, label: 'Other', labelRoman: 'Kuch aur' },
];

export default function ClientView() {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<'welcome' | 'device' | 'problem' | 'followup' | 'diagnosing' | 'result' | 'summary' | 'tracking'>('welcome');
  const [device, setDevice] = useState({ brand: '', model: '' });
  const [problem, setProblem] = useState<typeof PROBLEMS[0] | null>(null);
  const [answers, setAnswers] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [diagnosis, setDiagnosis] = useState<{ possible_issues: DiagnosisResult[] } | null>(null);
  const [pricingTier, setPricingTier] = useState<PricingTier>('normal');
  const [job, setJob] = useState<RepairJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [trackingId, setTrackingId] = useState('');
  const [shopSettings, setShopSettings] = useState({
    easyPaisaNumber: '0300-1234567',
    jazzCashNumber: '0300-1234567'
  });

  const scrollRef = React.useRef<HTMLDivElement>(null);
  const resultRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (step !== 'welcome' && step !== 'diagnosing' && scrollRef.current) {
      scrollRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [step]);

  React.useEffect(() => {
    const unsub = onSnapshot(doc(db, 'config', 'admin_settings'), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setShopSettings({
          easyPaisaNumber: data.easyPaisaNumber,
          jazzCashNumber: data.jazzCashNumber
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'config/admin_settings');
    });
    return () => unsub();
  }, []);

  React.useEffect(() => {
    if (step === 'result' && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [step]);

  const handleStart = () => {
    setStep('device');
  };

  const handleDeviceNext = () => {
    if (device.brand && device.model) setStep('problem');
  };

  const handleProblemSelect = (p: typeof PROBLEMS[0]) => {
    setProblem(p);
    setStep('followup');
  };

  const runDiagnosis = async () => {
    setStep('diagnosing');
    const result = await diagnoseIssue(
      `${device.brand} ${device.model}`,
      problem?.label || 'Unknown',
      answers,
      images[0] // Pass first image for analysis
    );
    setDiagnosis(result);
    setStep('result');
  };

  const calculateEstimate = () => {
    if (!problem) return 0;
    const isPremium = ['Apple', 'Samsung', 'Google'].includes(device.brand);
    const isUltraPremium = device.model.toLowerCase().includes('ultra') || 
                          device.model.toLowerCase().includes('iphone') || 
                          device.model.toLowerCase().includes('fold');

    const basePrices: Record<string, number> = {
      'screen': isPremium ? (isUltraPremium ? 25000 : 12000) : 6500,
      'battery': isPremium ? 5500 : 3000,
      'camera': isPremium ? 15000 : 4500,
      'sound': isPremium ? 3500 : 2000,
      'connectivity': isPremium ? 4500 : 2500,
      'performance': isPremium ? 3000 : 1500,
      'water': isPremium ? 12000 : 5000,
      'other': 3500
    };
    return basePrices[problem.id] || 3500;
  };

  const handleCreateJob = async () => {
    setLoading(true);
    const jobId = generateJobId();
    const currentUser = auth.currentUser;
    if (!currentUser) {
      alert("Please login first");
      setLoading(false);
      return;
    }

    const finalAmount = calculateEstimate();
    
    const jobData: Partial<RepairJob> = {
      jobId,
      userId: currentUser.uid,
      customerName: currentUser.displayName || 'Guest User',
      customerPhone: '', 
      status: 'received',
      brand: device.brand,
      deviceModel: device.model,
      problemCategory: problem?.label || '',
      followUpAnswers: { details: answers, images: images },
      diagnosis: diagnosis!,
      pricingTier,
      amount: finalAmount,
      paymentVerified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const docRef = await addDoc(collection(db, 'repair_jobs'), jobData);
      setJob({ id: docRef.id, ...jobData } as RepairJob);
      setStep('summary');
    } catch (e: any) {
      handleFirestoreError(e, OperationType.CREATE, 'repair_jobs');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={scrollRef} className="w-full max-w-4xl mx-auto space-y-6 pb-12 transition-all duration-500">
      <AnimatePresence mode="wait">
        {step === 'welcome' && (
          <motion.div 
            key="welcome"
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
            className="flex flex-col md:flex-row items-center gap-12 py-10 md:py-16"
          >
            <div className="flex-1 space-y-6 text-center md:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                <span className="label-micro !text-indigo-600">Lab Diagnostic Node Active</span>
              </div>
              
              <div className="space-y-3">
                <h1 className="text-display text-4xl md:text-6xl font-bold">
                  Track. Repair. <span className="text-indigo-600">Restore.</span>
                </h1>
                <p className="text-slate-500 text-sm md:text-base font-medium max-w-sm mx-auto md:mx-0 leading-relaxed">
                  Start your device diagnostic journey here. Our AI-assisted lab will identify the issue in seconds.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 justify-center md:justify-start pt-4">
                <button onClick={handleStart} className="soft-btn-primary">
                   Start Diagnosis <ChevronRight size={18} />
                </button>
                <button onClick={() => setStep('tracking')} className="soft-btn-secondary">
                  Tracking
                </button>
              </div>
            </div>

            <div className="flex-1 hidden md:block">
               <div className="soft-card p-12 bg-slate-50/30 flex items-center justify-center relative overflow-hidden group">
                  <div className="absolute inset-0 bg-gradient-to-tr from-indigo-500/5 to-transparent pointer-events-none" />
                  <Smartphone size={80} className="text-slate-200 group-hover:scale-105 group-hover:text-indigo-200 transition-all duration-700" />
               </div>
            </div>
          </motion.div>
        )}

        {step === 'device' && (
          <motion.div 
            key="device"
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
            className="space-y-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <button onClick={() => setStep('welcome')} className="text-slate-400 hover:text-slate-900 flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider transition-colors">
                <ArrowLeft size={16} /> Cancel
              </button>
              <span className="label-micro tracking-widest text-slate-300">Section 01/04</span>
            </div>
            
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Select your Brand</h2>
            
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
              {BRANDS.map(b => (
                <button 
                  key={b}
                  onClick={() => setDevice(prev => ({ ...prev, brand: b }))}
                  className={cn(
                    "py-6 soft-card soft-card-hover flex flex-col items-center justify-center gap-3",
                    device.brand === b ? "border-indigo-500/50 bg-indigo-50/30 shadow-indigo-100/50" : "bg-white"
                  )}
                >
                  <span className={cn(
                    "font-bold uppercase tracking-widest text-[10px]",
                    device.brand === b ? "text-indigo-600" : "text-slate-500"
                  )}>{b}</span>
                </button>
              ))}
            </div>

            {device.brand && (
              <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="pt-6 space-y-4 max-w-md mx-auto md:mx-0">
                <div className="space-y-2">
                  <label className="label-micro">Model Name</label>
                  <input 
                    type="text"
                    value={device.model}
                    onChange={(e) => setDevice(prev => ({ ...prev, model: e.target.value }))}
                    placeholder="e.g. S23 Ultra, iPhone 15 Pro..."
                    className="w-full soft-input"
                  />
                </div>
                <button 
                  onClick={handleDeviceNext}
                  disabled={!device.model}
                  className="soft-btn-primary w-full disabled:opacity-50"
                >
                  Next Step <ChevronRight size={18} />
                </button>
              </motion.div>
            )}
          </motion.div>
        )}

        {step === 'problem' && (
          <motion.div 
            key="problem"
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
            className="space-y-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <button onClick={() => setStep('device')} className="text-slate-400 hover:text-slate-900 flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider transition-colors">
                <ArrowLeft size={16} /> Back
              </button>
              <span className="label-micro tracking-widest text-slate-300">Section 02/04</span>
            </div>
            
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Main Symptom</h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {PROBLEMS.map(p => {
                const Icon = p.icon;
                return (
                  <button 
                    key={p.id}
                    onClick={() => handleProblemSelect(p)}
                    className="p-6 soft-card soft-card-hover flex flex-col items-center text-center gap-4 group"
                  >
                    <div className="w-12 h-12 rounded-xl bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-indigo-600 group-hover:bg-indigo-50 transition-colors">
                      <Icon size={24} />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-slate-900 tracking-tight block">
                        {i18n.language === 'roman' ? p.labelRoman : p.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {step === 'followup' && (
          <motion.div 
            key="followup"
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
            className="space-y-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <button onClick={() => setStep('problem')} className="text-slate-400 hover:text-slate-900 flex items-center gap-2 font-bold text-[10px] uppercase tracking-wider transition-colors">
                <ArrowLeft size={16} /> Back
              </button>
              <span className="label-micro tracking-widest text-slate-300">Section 03/04</span>
            </div>
            
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="soft-card p-10 space-y-8">
                <div className="space-y-4">
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Tell us more</h2>
                  
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-slate-500 leading-relaxed uppercase tracking-wider">
                      Issue Description
                    </p>
                    <textarea 
                      rows={4}
                      value={answers}
                      onChange={(e) => setAnswers(e.target.value)}
                      placeholder="e.g. Screen is flickering since last night..."
                      className="w-full soft-input h-32 resize-none pt-4"
                    />
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-medium text-slate-500 leading-relaxed uppercase tracking-wider">
                      Visual Uplink (Optional)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {images.map((img, idx) => (
                        <div key={idx} className="relative aspect-square rounded-xl overflow-hidden group">
                          <img src={img} alt="upload" className="w-full h-full object-cover" />
                          <button 
                            onClick={() => setImages(prev => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 p-1 bg-white/80 backdrop-blur rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <X size={12} className="text-rose-500" />
                          </button>
                        </div>
                      ))}
                      {images.length < 4 && (
                        <label className="aspect-square rounded-xl border-2 border-dashed border-slate-100 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-slate-50 transition-colors">
                          <Camera size={24} className="text-slate-300" />
                          <span className="text-[10px] font-bold text-slate-400">Add Photo</span>
                          <input 
                            type="file" 
                            accept="image/*" 
                            className="hidden" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onloadend = () => setImages(prev => [...prev, reader.result as string]);
                                reader.readAsDataURL(file);
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                <button 
                  onClick={runDiagnosis}
                  disabled={!answers.trim() && images.length === 0}
                  className="soft-btn-primary w-full disabled:opacity-50 py-4"
                >
                  Analyze via AI <Zap size={18} />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {step === 'diagnosing' && (
          <motion.div 
            key="diagnosing"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center py-20 text-center space-y-8"
          >
            <div className="w-12 h-12 rounded-full border-4 border-slate-50 border-t-indigo-500 animate-spin shadow-xl shadow-indigo-100" />
            <div className="space-y-3">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">AI Lab at Work</h2>
              <p className="label-micro !text-indigo-600 animate-pulse">Running advanced heuristics...</p>
            </div>
            <div className="max-w-xs w-full mt-6 space-y-2">
               <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                 <motion.div 
                  initial={{ width: 0 }} animate={{ width: "100%" }}
                  transition={{ duration: 3 }}
                  className="h-full bg-indigo-600" 
                 />
               </div>
            </div>
          </motion.div>
        )}

        {step === 'result' && diagnosis && (
          <motion.div 
            key="result"
            ref={resultRef}
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="w-full space-y-10 pb-20"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
               <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-3 tracking-tight">
                 <CheckCircle2 size={24} className="text-indigo-600" /> Results
               </h2>
               <span className="label-micro tracking-widest text-slate-300">Section 04/04</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {diagnosis.possible_issues.map((issue, idx) => (
                <div key={idx} className="soft-card p-6 space-y-4">
                  <div className="flex justify-between items-start">
                    <span className="label-micro !text-indigo-600">Issue {idx+1}</span>
                    <span className="text-lg font-bold text-slate-900">{issue.percentage}%</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 leading-tight">{issue.name}</h4>
                  <div className="w-full bg-slate-50 h-1.5 rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${issue.percentage}%` }} className="h-full bg-indigo-600" />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="soft-card p-8 bg-slate-50/50 border-none">
                <h3 className="text-sm font-bold text-slate-900 mb-6 flex items-center gap-2">
                  <AlertCircle size={18} className="text-amber-500" />
                  Observations
                </h3>
                <ul className="space-y-4">
                  {diagnosis.possible_issues[0].technical_notes?.map((note, i) => (
                    <li key={i} className="text-sm font-medium text-slate-600 flex items-start gap-4 leading-relaxed">
                       <span className="w-1.5 h-1.5 bg-indigo-300 rounded-full mt-2 shrink-0" />
                       {note}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="soft-card p-8 bg-white border-indigo-50 shadow-xl shadow-indigo-100 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-6 opacity-5">
                   <QrCode size={80} className="text-indigo-600" />
                </div>
                <h3 className="label-micro !text-indigo-600 mb-8">Estimated Starting Price</h3>
                <div className="flex items-baseline gap-2 mb-10">
                   <span className="text-slate-400 font-bold text-lg">PKR</span>
                   <span className="text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {calculateEstimate().toLocaleString()}
                   </span>
                   <span className="text-slate-400 font-bold">±</span>
                </div>
                <button 
                  onClick={handleCreateJob}
                  disabled={loading}
                  className="soft-btn-primary w-full h-14 !text-base"
                >
                  {loading ? <Loader2 className="animate-spin" size={20} /> : "Book Service Appointment"}
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {step === 'summary' && job && (
          <motion.div 
            key="summary"
            initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
            className="max-w-md mx-auto space-y-8"
          >
            <div className="text-center space-y-4">
              <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center mx-auto shadow-xl shadow-indigo-100">
                <Check size={24} />
              </div>
              <div className="space-y-1">
                <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Success!</h2>
                <p className="text-slate-500 font-medium text-sm">Your repair job is logged.</p>
              </div>
            </div>

            <div className="soft-card p-10 space-y-8 bg-slate-50/50 relative overflow-hidden">
              <div className="flex justify-between items-center pb-6 border-b border-white/50">
                <div className="space-y-1">
                  <span className="label-micro">Tracking ID</span>
                  <p className="text-3xl font-bold text-indigo-600 tracking-tight">{job.jobId}</p>
                </div>
                <StatusBadge status={job.status} />
              </div>

              <div className="grid grid-cols-2 gap-8">
                <div className="space-y-1">
                  <span className="label-micro">Device</span>
                  <p className="text-sm font-bold text-slate-900">{job.deviceModel}</p>
                </div>
                <div className="space-y-1">
                  <span className="label-micro">Estimation</span>
                  <p className="text-sm font-bold text-slate-900">Rs {job.amount?.toLocaleString()}</p>
                </div>
              </div>

              <div className="pt-8 border-t border-white/50 text-center">
                 <p className="text-xs font-medium text-slate-400 leading-relaxed">
                   Please show this Tracking ID when you visit the lab.
                 </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
               <button onClick={() => setStep('tracking')} className="soft-btn-secondary">
                  Track
               </button>
               <button onClick={() => setStep('welcome')} className="soft-btn-primary">
                  Home
               </button>
            </div>
          </motion.div>
        )}

        {step === 'tracking' && (
          <motion.div 
            key="tracking"
            initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
            className="max-w-xl mx-auto space-y-10"
          >
            <div className="space-y-4">
              <button 
                onClick={() => { setStep('welcome'); setJob(null); setTrackingId(''); }} 
                className="flex items-center gap-2 text-slate-400 hover:text-slate-900 font-bold text-[10px] uppercase tracking-wider transition-colors"
              >
                <ArrowLeft size={16} /> Back to home
              </button>
              
              <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Tracking</h2>
              <p className="text-slate-500 text-sm font-medium">Enter your Tracking ID to check status.</p>
            </div>
            
            <div className="flex gap-3">
              <input 
                type="text"
                placeholder="ID: XPR-0000..."
                value={trackingId}
                onChange={(e) => setTrackingId(e.target.value.toUpperCase())}
                className="flex-1 soft-input !text-lg font-bold tracking-tight"
              />
              <button 
                onClick={async () => {
                   setLoading(true);
                   try {
                      const q = query(collection(db, 'repair_jobs'), where('jobId', '==', trackingId));
                      const snap = await getDocs(q);
                      if (!snap.empty) {
                        const data = snap.docs[0].data();
                        setJob({ id: snap.docs[0].id, ...data } as RepairJob);
                      } else {
                        alert("Tracking ID not found.");
                      }
                   } catch (error: any) {
                      handleFirestoreError(error, OperationType.GET, 'repair_jobs');
                   }
                   setLoading(false);
                }}
                className="w-16 h-16 soft-btn-primary !p-0 shadow-xl shadow-indigo-100"
              >
                {loading ? <Loader2 className="animate-spin" size={24} /> : <Search size={24} />}
              </button>
            </div>

            {job && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="soft-card p-10 space-y-10">
                  <div className="flex justify-between items-start pb-8 border-b border-slate-100">
                    <div className="space-y-1">
                      <span className="label-micro">Live Status</span>
                      <p className="text-3xl font-bold text-indigo-600 tracking-tight leading-none">{job.jobId}</p>
                    </div>
                    <StatusBadge status={job.status} />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-8">
                    <div className="space-y-1">
                      <span className="label-micro">Device</span>
                      <p className="text-base font-bold text-slate-800">{job.deviceModel}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="label-micro">Estimated Amount</span>
                      <p className="text-base font-bold text-slate-800">Rs {job.amount?.toLocaleString()}</p>
                    </div>
                  </div>

                  {job.status === 'repaired' && !job.paymentVerified && (
                    <div className="pt-10 border-t border-slate-100 space-y-8">
                       <div className="space-y-2">
                        <h4 className="text-sm font-bold text-slate-900">Payment Required</h4>
                        <p className="text-xs text-slate-500 font-medium">Please complete payment to finalize pickup.</p>
                       </div>
                       
                       <div className="bg-slate-50 p-8 rounded-3xl flex flex-col md:flex-row items-center gap-10">
                         <div className="p-4 bg-white rounded-2xl shadow-sm">
                            <img 
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=REPAIR-${job.jobId}`} 
                              alt="QR" 
                              className="w-32 h-32 opacity-90"
                            />
                         </div>
                         <div className="text-center md:text-left space-y-6">
                            <div className="space-y-1">
                               <span className="label-micro">Account Number</span>
                               <p className="text-2xl font-bold text-slate-900 tracking-tight">{shopSettings.easyPaisaNumber}</p>
                            </div>
                            <div className="flex gap-2 justify-center md:justify-start">
                               <span className="px-3 py-1 bg-white text-[10px] font-bold text-slate-400 rounded-lg shadow-sm border border-slate-100">EasyPaisa</span>
                               <span className="px-3 py-1 bg-white text-[10px] font-bold text-slate-400 rounded-lg shadow-sm border border-slate-100">JazzCash</span>
                            </div>
                         </div>
                       </div>
                    </div>
                  )}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

}
