import { MessageSquare } from 'lucide-react';
import { motion } from 'motion/react';

interface LoginProps {
  onLogin: () => void;
  onDemoLogin: () => void;
}

export default function Login({ onLogin, onDemoLogin }: LoginProps) {
  return (
    <div className="h-screen w-screen bg-[#0f172a] flex flex-col items-center justify-center p-4 overflow-hidden relative">
      {/* Background Decorative Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[120px] rounded-full"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full"></div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-[#1e293b]/50 backdrop-blur-xl p-12 rounded-[2.5rem] border border-slate-800 shadow-2xl max-w-md w-full text-center relative z-10"
      >
        <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-3xl mx-auto mb-8 flex items-center justify-center shadow-[0_0_30px_rgba(59,130,246,0.3)] rotate-12">
          <MessageSquare className="text-white w-12 h-12" />
        </div>
        
        <h1 className="text-4xl font-black text-white mb-3 tracking-tight">NEXUS</h1>
        <p className="text-slate-400 mb-10 text-sm font-medium">Conecta con el futuro de la mensajería</p>
        
        <div className="space-y-4">
          <button 
            onClick={onLogin}
            className="w-full bg-white hover:bg-slate-100 text-slate-900 font-bold py-4 px-8 rounded-2xl transition-all flex items-center justify-center gap-4 shadow-lg active:scale-95 group"
          >
            <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5 group-hover:scale-110 transition-transform" />
            Acceder con Google
          </button>

          <button 
            onClick={onDemoLogin}
            className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium py-3 px-8 rounded-2xl transition-all flex items-center justify-center gap-2 border border-slate-700 active:scale-95"
          >
            Acceso Rápido (Demo)
          </button>
        </div>
        
        <div className="mt-12 pt-8 border-t border-slate-800/50">
          <p className="text-[10px] text-slate-500 uppercase tracking-[0.3em] font-bold">
            Protocolo de Cifrado Nexus-X
          </p>
        </div>
      </motion.div>
    </div>
  );
}
