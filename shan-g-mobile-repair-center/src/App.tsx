import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Smartphone, 
  Wrench, 
  Search, 
  MapPin, 
  Moon, 
  Sun, 
  Languages, 
  ChevronRight, 
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  LayoutDashboard,
  LogOut,
  User as UserIcon,
  Phone,
  Clock,
  Bell,
  X
} from 'lucide-react';
import { cn } from './lib/utils';
import ClientView from './views/ClientView';
import AdminDashboard from './views/AdminDashboard';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signOut, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, orderBy, limit, doc, getDoc, setDoc, getDocFromServer } from 'firebase/firestore';

// Connectivity Probe
async function testConnection(db: any) {
  const path = 'test/connection';
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error: any) {
    if (error.message?.includes('the client is offline')) {
      console.warn("Shan G. System: Laboratory Grid Offline.");
    } else {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }
}

export default function App() {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('theme') as 'light' | 'dark') || 'light';
    }
    return 'light';
  });
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [latestNotif, setLatestNotif] = useState<any>(null);

  useEffect(() => {
    testConnection(db);
  }, []);

  useEffect(() => {
    document.documentElement.className = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        // Super Admin Check
        if (u.email === 'zeeshandoes3d@gmail.com') {
          setIsAdmin(true);
          try {
            await setDoc(doc(db, 'admins', u.uid), {
              email: u.email,
              role: 'super_admin'
            }, { merge: true });
          } catch (e) {
            console.error("Super Admin Sync Failed", e);
          }
          return;
        }

        // Fetch settings to check assistantAdmins list
        let assistantAdmins = [];
        try {
          const settingsSnap = await getDoc(doc(db, 'config', 'admin_settings'));
          assistantAdmins = settingsSnap.exists() ? settingsSnap.data().assistantAdmins || [] : [];
        } catch (e) {
          handleFirestoreError(e, OperationType.GET, 'config/admin_settings');
        }

        if (assistantAdmins.includes(u.email)) {
          setIsAdmin(true);
          return;
        }

        // Regular Admin Check in Firestore collection (legacy or backup)
        let isAdminMember = false;
        try {
          const adminDoc = await getDoc(doc(db, 'admins', u.uid));
          isAdminMember = adminDoc.exists();
        } catch (e) {
          handleFirestoreError(e, OperationType.GET, `admins/${u.uid}`);
        }

        if (isAdminMember) {
          setIsAdmin(true);
        } else {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }
    const q = query(
      collection(db, 'notifications'), 
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const unsub = onSnapshot(q, (snap) => {
      const newNotifs = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      // Detection of a NEW notification for the toast
      if (notifications.length > 0 && newNotifs.length > notifications.length) {
        const newest = newNotifs[0];
        setLatestNotif(newest);
        setTimeout(() => setLatestNotif(null), 5000);
      }
      
      setNotifications(newNotifs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    });
    return () => unsub();
  }, [user, notifications.length]);

  const toggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');
  
  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    document.documentElement.dir = (lng === 'urdu') ? 'rtl' : 'ltr';
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      if (error.code === 'auth/cancelled-popup-request' || error.code === 'auth/popup-closed-by-user') {
        console.log("Login popup was closed or cancelled.");
      } else if (error.code === 'auth/unauthorized-domain') {
        alert("Domain Not Authorized: Please add this domain to your Firebase Console under Authentication > Settings > Authorized Domains.");
      } else {
        console.error("Login failed", error);
        alert(`Login failed: ${error.message}`);
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setShowAdmin(false);
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="min-h-screen flex flex-col font-sans bg-[#fdfdfd] text-slate-800 relative selection:bg-indigo-100">
      
      <header className="sticky top-0 z-[60] w-full bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4 cursor-pointer group" onClick={() => setShowAdmin(false)}>
            <div className="w-10 h-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center shadow-lg shadow-indigo-100 group-hover:rotate-6 transition-all duration-500">
               <Smartphone size={20} />
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-tight text-slate-900 leading-none">SHAN G.</span>
              <span className="text-[10px] font-bold tracking-[0.2em] text-indigo-500 uppercase mt-1 opacity-80">Tech Lab</span>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:gap-6">
            <div className="hidden lg:flex items-center gap-1 bg-slate-100/50 rounded-full p-1">
              {['roman', 'en', 'urdu'].map((lng) => (
                <button 
                  key={lng}
                  onClick={() => changeLanguage(lng)}
                  className={cn(
                    "px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all",
                    i18n.language === lng 
                      ? "bg-white text-indigo-600 shadow-sm" 
                      : "text-slate-500 hover:text-slate-900"
                  )}
                >
                  {lng === 'urdu' ? 'اردو' : lng.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="h-6 w-px bg-slate-200 hidden sm:block" />

            <div className="flex items-center gap-3">
              {user ? (
                <div className="flex items-center gap-2">
                   <button 
                    onClick={handleLogout}
                    className="p-2.5 rounded-lg text-slate-400 hover:bg-slate-50 hover:text-red-500 transition-all"
                    title="Sign Out"
                   >
                     <LogOut size={18} />
                   </button>
                    {isAdmin && (
                    <button 
                      onClick={() => setShowAdmin(!showAdmin)}
                      className={cn(
                        "px-4 py-2 rounded-lg font-bold text-xs transition-all shadow-sm flex items-center gap-2",
                        showAdmin 
                          ? "bg-slate-900 text-white" 
                          : "bg-indigo-600 text-white hover:bg-indigo-700"
                      )}
                    >
                      <LayoutDashboard size={16} />
                      <span className="hidden sm:inline">{showAdmin ? 'Dashboard' : 'Admin'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <button 
                  onClick={handleLogin}
                  className="soft-btn-primary !px-5 !py-2 !rounded-lg"
                >
                  <UserIcon size={16} /> Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center">
        <div className="w-full max-w-7xl px-6 py-12 lg:py-20">
          {!user && !showAdmin ? (
            <div className="text-center py-16 md:py-24 space-y-12 max-w-3xl mx-auto">
              <div className="space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-600 text-[10px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse" />
                  Premium Repair Service
                </div>
                
                <h1 className="text-5xl md:text-7xl font-bold tracking-tight text-slate-900 leading-[1.1]">
                  Expert Care for your <span className="text-indigo-600">Digital Life.</span>
                </h1>
                
                <p className="text-slate-500 text-base md:text-lg font-medium max-w-xl mx-auto leading-relaxed">
                  Fast, reliable, and professional smartphone repairs. Track your device in real-time from diagnostics to delivery.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center pt-4">
                <button 
                  onClick={handleLogin}
                  className="soft-btn-primary !px-8 !py-4 !text-base group"
                >
                  <UserIcon size={20} /> 
                  Get Started
                </button>
                <button 
                  className="soft-btn-secondary !px-8 !py-4 !text-base"
                >
                  View Services
                </button>
              </div>

              <div className="pt-20 grid grid-cols-2 md:grid-cols-4 gap-8 text-center md:text-left border-t border-slate-100">
                {[
                  { label: "Completion Rate", val: "99%", detail: "Successful repairs" },
                  { label: "Warranty", val: "90 Days", detail: "On all components" },
                  { label: "Turnaround", val: "24-48h", detail: "Express options" },
                  { label: "Security", val: "Encrypted", detail: "Data protection" }
                ].map((stat, i) => (
                  <div key={i} className="space-y-1">
                    <p className="label-micro">{stat.label}</p>
                    <p className="text-2xl font-bold text-slate-900">{stat.val}</p>
                    <p className="text-[10px] text-slate-500 font-medium">{stat.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (

            <AnimatePresence mode="wait">
              {showAdmin ? (
                <motion.div
                  key="admin"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="w-full"
                >
                  <AdminDashboard />
                </motion.div>
              ) : (
                <motion.div
                  key="client"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="w-full"
                >
                  <ClientView />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </main>

      <footer className="w-full bg-white border-t border-slate-100 py-20 px-6 mt-12">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-md">
                 <Smartphone size={18} />
              </div>
              <span className="text-xl font-bold tracking-tight text-slate-900">SHAN G.</span>
            </div>
            <p className="text-slate-500 text-sm leading-relaxed max-w-xs font-medium">
              Professional smartphone diagnostics and component-level repair services since 2018.
            </p>
          </div>
          
          <div className="space-y-6">
            <h5 className="label-micro text-indigo-600">Hours</h5>
            <div className="space-y-2">
               <p className="text-sm font-bold text-slate-700">Monday — Saturday</p>
               <p className="text-xs text-slate-500 font-medium tracking-wide">11:00 AM — 09:00 PM</p>
            </div>
          </div>

          <div className="space-y-6">
             <h5 className="label-micro text-indigo-600">Location</h5>
             <div className="flex items-start gap-4">
                <MapPin size={18} className="text-slate-400 shrink-0" />
                <p className="text-xs font-medium text-slate-600 leading-relaxed">
                  Shop #42, Blue Plaza<br />
                  Saddar, Karachi.
                </p>
             </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto pt-12 mt-12 border-t border-slate-50 text-center">
           <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">© 2026 SHAN G. TECH LAB • ALL RIGHTS RESERVED</p>
        </div>
      </footer>
    </div>
  );
}
