import { useState, useEffect } from 'react';
import { auth, loginWithGoogle, loginAnonymously, db, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where, getDocs, setDoc, limit, updateDoc } from 'firebase/firestore';
import { User, Chat } from './types';
import Login from './components/Login';
import ChatList from './components/ChatList';
import ChatRoom from './components/ChatRoom';
import CallModal from './components/CallModal';
import { Phone, MessageSquare, User as UserIcon, LogOut, Copy, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [incomingCall, setIncomingCall] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;
    let userRef: any = null;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      
      if (user) {
        userRef = doc(db, 'users', user.uid);
        
        // Set online status
        try {
          await updateDoc(userRef, { status: 'online', lastSeen: new Date().toISOString() });
        } catch (error) {
          // If update fails, user might not exist yet, setupUser will handle it
          console.log("Initial status update failed, user might be new");
        }

        // Handle disconnect
        const handleDisconnect = async () => {
          if (userRef) {
            try {
              await updateDoc(userRef, { status: 'offline', lastSeen: new Date().toISOString() });
            } catch (e) {
              console.error("Disconnect update failed", e);
            }
          }
        };
        window.addEventListener('beforeunload', handleDisconnect);

        unsubSnapshot = onSnapshot(userRef, (docSnap) => {
          if (docSnap.exists()) {
            setUserData(docSnap.data() as User);
            setLoading(false);
          } else {
            setupUser(user);
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
          setLoading(false);
        });
      } else {
        setUserData(null);
        setLoading(false);
        if (unsubSnapshot) {
          unsubSnapshot();
          unsubSnapshot = null;
        }
      }
    });

    return () => {
      unsubscribe();
      if (unsubSnapshot) unsubSnapshot();
    };
  }, []);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const setupUser = async (user: FirebaseUser | { uid: string, displayName: string | null, photoURL: string | null }) => {
    try {
      console.log("Starting user setup for:", user.uid);
      
      // Generate unique number client-side for reliability
      let phoneNumber = "";
      let isUnique = false;
      let attempts = 0;
      
      while (!isUnique && attempts < 5) {
        attempts++;
        const randomDigits = Math.floor(100000000 + Math.random() * 900000000).toString();
        phoneNumber = `+032${randomDigits}`;
        
        const q = query(collection(db, 'users'), where('phoneNumber', '==', phoneNumber), limit(1));
        let snap;
        try {
          snap = await getDocs(q);
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, 'users');
          throw error;
        }
        if (snap.empty) {
          isUnique = true;
        }
      }

      if (!isUnique) throw new Error("No se pudo generar un número único");

      const newUserData = {
        uid: user.uid,
        displayName: user.displayName || `Usuario ${user.uid.substr(0, 4)}`,
        photoURL: user.photoURL || `https://picsum.photos/seed/${user.uid}/200/200`,
        phoneNumber,
        status: "online",
        lastSeen: new Date().toISOString(),
      };

      try {
        await setDoc(doc(db, 'users', user.uid), newUserData);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
      console.log("User setup complete in Firestore");
      setUserData(newUserData as User);
      setLoading(false);
    } catch (error) {
      console.error("Failed to setup user:", error);
      alert("Error al configurar tu cuenta. Por favor, intenta de nuevo.");
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    console.log("Login button clicked");
    try {
      await loginWithGoogle();
    } catch (error: any) {
      console.error("Login error:", error);
      if (error.code === 'auth/popup-blocked') {
        alert("El navegador bloqueó la ventana de inicio de sesión. Por favor, permite las ventanas emergentes o usa el botón de acceso rápido.");
      } else if (error.code === 'auth/unauthorized-domain') {
        alert("Este dominio no está autorizado en la consola de Firebase. Por favor, añade '" + window.location.hostname + "' a los dominios autorizados.");
      } else {
        alert("Error al iniciar sesión: " + error.message);
      }
    }
  };

  const handleDemoLogin = async () => {
    console.log("Demo login clicked");
    setLoading(true);
    try {
      await loginAnonymously();
      // onAuthStateChanged will handle the rest
    } catch (error: any) {
      console.error("Demo login error:", error);
      alert("Error en el acceso rápido: " + error.message);
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#0f172a]">
        <div className="animate-pulse flex flex-col items-center">
          <div className="w-16 h-16 bg-[#3b82f6] rounded-2xl mb-4 flex items-center justify-center rotate-12">
            <MessageSquare className="text-white w-8 h-8" />
          </div>
          <p className="text-blue-400 font-medium tracking-widest uppercase text-xs">Nexus Chat</p>
        </div>
      </div>
    );
  }

  if (!currentUser || !userData) {
    return <Login onLogin={handleLogin} onDemoLogin={handleDemoLogin} />;
  }

  return (
    <div className="h-screen w-screen bg-[#0f172a] flex overflow-hidden text-slate-200">
      {/* Sidebar */}
      <div className={`w-full md:w-[420px] bg-[#1e293b] border-r border-slate-800 flex flex-col ${activeChat ? 'hidden md:flex' : 'flex'}`}>
        <header className="h-[72px] bg-[#0f172a] px-5 flex items-center justify-between shrink-0 border-b border-slate-800/50">
          <div className="flex items-center gap-4">
            <div className="relative group">
              <img src={userData.photoURL} alt="Me" className="w-11 h-11 rounded-2xl object-cover border-2 border-slate-800 group-hover:border-blue-500/50 transition-all" referrerPolicy="no-referrer" />
              <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-green-500 border-2 border-[#0f172a] rounded-full shadow-[0_0_8px_rgba(34,197,94,0.4)]"></div>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-black text-white tracking-tight leading-tight">{userData.displayName}</span>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] text-blue-400 font-mono font-bold tracking-wider">{userData.phoneNumber}</span>
                <button 
                  onClick={() => copyToClipboard(userData.phoneNumber)}
                  className="p-1 hover:bg-slate-800 rounded transition-colors text-slate-500 hover:text-blue-400"
                  title="Copiar número"
                >
                  {copied ? <Check size={10} className="text-green-500" /> : <Copy size={10} />}
                </button>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => auth.signOut()} className="text-slate-500 hover:text-red-400 transition-all p-2.5 hover:bg-red-400/10 rounded-xl">
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <ChatList 
          currentUser={userData} 
          onSelectChat={(chat) => setActiveChat(chat)} 
          activeChatId={activeChat?.id}
        />
      </div>

      {/* Main Content */}
      <div className={`flex-1 bg-[#0f172a] relative ${!activeChat ? 'hidden md:flex items-center justify-center' : 'flex'}`}>
        {activeChat ? (
          <ChatRoom 
            chat={activeChat} 
            currentUser={userData} 
            onBack={() => setActiveChat(null)}
            onCall={() => setIsCallActive(true)}
          />
        ) : (
          <div className="flex flex-col items-center text-center p-8 max-w-md">
            <div className="w-24 h-24 bg-slate-800 rounded-3xl flex items-center justify-center mb-8 rotate-12 border border-slate-700 shadow-2xl">
              <MessageSquare size={48} className="text-blue-500" />
            </div>
            <h1 className="text-4xl font-black text-white mb-4 tracking-tight">NEXUS CHAT</h1>
            <p className="text-slate-400 text-sm leading-relaxed mb-8">
              Conexiones seguras, mensajes efímeros y llamadas de alta fidelidad. 
              Tu privacidad es nuestra prioridad.
            </p>
            <div className="flex items-center gap-3 px-4 py-2 bg-slate-800/50 rounded-full border border-slate-700/50 text-slate-500 text-[10px] uppercase tracking-widest">
              <div className="w-2 h-2 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.5)]"></div>
              Cifrado de grado militar activo
            </div>
          </div>
        )}
      </div>

      {/* Call UI */}
      <AnimatePresence>
        {isCallActive && (
          <CallModal 
            targetUser={activeChat?.otherUser} 
            onClose={() => setIsCallActive(false)} 
            isIncoming={false}
          />
        )}
        {incomingCall && (
          <CallModal 
            targetUser={incomingCall.fromUser} 
            onClose={() => setIncomingCall(null)} 
            isIncoming={true}
            offer={incomingCall.offer}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
