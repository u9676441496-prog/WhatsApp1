import { useState, useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, arrayUnion, deleteDoc } from 'firebase/firestore';
import { User, Chat, Message } from '../types';
import { Send, Phone, MoreVertical, ArrowLeft, Smile, Paperclip, Mic, Image as ImageIcon, Eye, EyeOff, Trash2, StopCircle } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { motion, AnimatePresence } from 'motion/react';

interface ChatRoomProps {
  chat: Chat;
  currentUser: User;
  onBack: () => void;
  onCall: () => void;
}

export default function ChatRoom({ chat, currentUser, onBack, onCall }: ChatRoomProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState<Message | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'chats', chat.id, 'messages'),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);
      
      // Notify for new messages from others
      const lastMsg = msgs[msgs.length - 1];
      if (lastMsg && lastMsg.senderId !== currentUser.uid && !lastMsg.viewedBy?.includes(currentUser.uid)) {
        if (Notification.permission === 'granted') {
          new Notification(`Nuevo mensaje de ${chat.otherUser?.displayName}`, {
            body: lastMsg.text || (lastMsg.type === 'image' ? '📷 Imagen' : '🎤 Audio'),
            icon: chat.otherUser?.photoURL
          });
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `chats/${chat.id}/messages`);
    });

    // Request notification permission
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }

    return unsubscribe;
  }, [chat.id, currentUser.uid]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e?: FormEvent, imageUrl?: string, audioUrl?: string) => {
    if (e) e.preventDefault();
    if (!inputText.trim() && !imageUrl && !audioUrl) return;

    const text = inputText;
    setInputText('');
    
    // Force viewOnce for images
    const viewOnceActive = imageUrl ? true : false;

    try {
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 60 * 60 * 1000); // 1 hour later

      const msgData: any = {
        senderId: currentUser.uid,
        timestamp: serverTimestamp(),
        expiresAt: expiresAt.toISOString(),
        type: imageUrl ? 'image' : (audioUrl ? 'audio' : 'text'),
        viewedBy: []
      };

      if (text) msgData.text = text;
      if (imageUrl) msgData.imageUrl = imageUrl;
      if (audioUrl) msgData.audioUrl = audioUrl;
      if (viewOnceActive) msgData.viewOnce = true;

      const messagesRef = collection(db, 'chats', chat.id, 'messages');
      try {
        await addDoc(messagesRef, msgData);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `chats/${chat.id}/messages`);
      }
      
      const chatRef = doc(db, 'chats', chat.id);
      try {
        await updateDoc(chatRef, {
          lastMessage: {
            text: imageUrl ? '📷 Imagen' : (audioUrl ? '🎤 Audio' : text),
            senderId: currentUser.uid,
            timestamp: serverTimestamp(),
            expiresAt: expiresAt.toISOString()
          },
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
      }
    } catch (error: any) {
      console.error("Failed to send message:", error);
      alert("Error al enviar el mensaje.");
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = (e) => {
          const base64Audio = e.target?.result as string;
          sendMessage(undefined, undefined, base64Audio);
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Error accessing microphone:", err);
      alert("No se pudo acceder al micrófono.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleImageUpload = (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        // Create canvas for compression
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Max dimensions for compression
        const MAX_WIDTH = 800;
        const MAX_HEIGHT = 800;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        // Compress to JPEG with 0.7 quality
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.7);
        sendMessage(undefined, compressedDataUrl);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const openViewOnce = (msg: Message) => {
    if (msg.senderId === currentUser.uid) return;
    setSelectedImage(msg);
  };

  const closeViewOnce = async () => {
    if (selectedImage && selectedImage.viewOnce) {
      try {
        await deleteDoc(doc(db, 'chats', chat.id, 'messages', selectedImage.id));
      } catch (e) {
        handleFirestoreError(e, OperationType.DELETE, `chats/${chat.id}/messages/${selectedImage.id}`);
      }
    }
    setSelectedImage(null);
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#0f172a] overflow-hidden">
      {/* Header */}
      <header className="h-[72px] bg-gradient-to-r from-[#1e293b] to-[#0f172a] px-6 flex items-center justify-between shrink-0 z-10 border-b border-white/5 shadow-2xl">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="md:hidden text-slate-400 hover:text-white transition-colors p-2 -ml-2">
            <ArrowLeft size={24} />
          </button>
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-500"></div>
            <img src={chat.otherUser?.photoURL} alt="" className="relative w-11 h-11 rounded-2xl object-cover border-2 border-slate-800 transition-all" referrerPolicy="no-referrer" />
            <div className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-2 border-[#1e293b] rounded-full shadow-lg ${chat.otherUser?.status === 'online' ? 'bg-green-500' : 'bg-slate-600'}`}></div>
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black text-white tracking-tight leading-tight">{chat.otherUser?.displayName}</span>
            <span className={`text-[10px] font-bold uppercase tracking-widest ${chat.otherUser?.status === 'online' ? 'text-green-400' : 'text-slate-500'}`}>
              {chat.otherUser?.status === 'online' ? 'En línea' : 'Desconectado'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-slate-500">
          <button onClick={onCall} className="p-2.5 hover:bg-white/5 rounded-xl hover:text-blue-400 transition-all">
            <Phone size={18} />
          </button>
          <button className="p-2.5 hover:bg-white/5 rounded-xl hover:text-white transition-all">
            <MoreVertical size={18} />
          </button>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 md:px-10 space-y-6 bg-[#0f172a] relative custom-scrollbar">
        <div className="absolute inset-0 opacity-[0.05] pointer-events-none bg-[radial-gradient(#3b82f6_1px,transparent_1px)] [background-size:32px_32px]"></div>
        
        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser.uid;
          const isViewOnceMsg = msg.viewOnce;

          return (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              key={msg.id} 
              className={`flex ${isMe ? 'justify-end' : 'justify-start'} relative z-10`}
            >
              <div 
                onClick={() => isViewOnceMsg && openViewOnce(msg)}
                className={`group max-w-[85%] md:max-w-[65%] p-1 rounded-3xl shadow-2xl relative cursor-pointer overflow-hidden transition-all hover:scale-[1.02] active:scale-95 ${
                  isMe 
                    ? 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-tr-none' 
                    : 'bg-[#1e293b] text-slate-200 border border-white/5 rounded-tl-none'
                }`}
              >
                {isViewOnceMsg && (
                  <div className="flex items-center gap-2 px-4 py-2.5 bg-black/20 backdrop-blur-md rounded-t-2xl mb-1 border-b border-white/5">
                    <Eye size={14} className="text-blue-400 animate-pulse" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-blue-100">Contenido Efímero</span>
                  </div>
                )}

                <div className="p-3">
                  {msg.imageUrl ? (
                    <div className="relative rounded-2xl overflow-hidden mb-2 aspect-square md:aspect-auto">
                      <img 
                        src={msg.imageUrl} 
                        alt="Shared" 
                        className={`max-w-full h-auto rounded-2xl transition-all duration-500 ${isViewOnceMsg && !isMe ? 'blur-2xl scale-110' : ''}`} 
                      />
                      {isViewOnceMsg && !isMe && (
                        <div className="absolute inset-0 bg-black/40 backdrop-blur-xl flex flex-col items-center justify-center opacity-100 transition-opacity">
                          <div className="w-12 h-12 bg-blue-500 rounded-full flex items-center justify-center shadow-[0_0_20px_rgba(59,130,246,0.5)] mb-3">
                            <Eye size={24} className="text-white" />
                          </div>
                          <span className="text-[10px] font-black text-white uppercase tracking-widest px-4 py-1.5 bg-black/40 rounded-full border border-white/10">Toca para ver</span>
                        </div>
                      )}
                    </div>
                  ) : msg.audioUrl ? (
                    <div className="flex items-center gap-3 p-2 bg-black/10 rounded-2xl">
                      <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center shrink-0">
                        <Mic size={18} className="text-white" />
                      </div>
                      <audio src={msg.audioUrl} controls className="h-8 w-48 custom-audio-player" />
                    </div>
                  ) : (
                    <p className="text-sm leading-relaxed pr-10">{msg.text}</p>
                  )}
                  
                  <div className="flex items-center justify-end gap-1 mt-1">
                    <span className={`text-[8px] font-black uppercase tracking-widest ${isMe ? 'text-blue-200' : 'text-slate-500'}`}>
                      {msg.timestamp ? format(msg.timestamp.toDate(), 'HH:mm') : '...'}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
        <div ref={scrollRef} />
      </div>

      {/* View Once Modal */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center p-6"
          >
            <div className="absolute top-8 right-8 flex items-center gap-4">
              <div className="flex flex-col items-end">
                <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Nexus Security</span>
                <span className="text-[8px] text-slate-500 uppercase tracking-widest">Este mensaje se borrará al cerrar</span>
              </div>
              <button 
                onClick={closeViewOnce}
                className="p-3 bg-white/10 hover:bg-white/20 rounded-2xl text-white transition-all active:scale-90"
              >
                <Trash2 size={24} />
              </button>
            </div>

            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="max-w-4xl w-full flex flex-col items-center"
            >
              {selectedImage.imageUrl ? (
                <img 
                  src={selectedImage.imageUrl} 
                  alt="View Once" 
                  className="max-w-full max-h-[70vh] rounded-3xl shadow-[0_0_50px_rgba(0,0,0,0.5)] border border-white/10"
                />
              ) : (
                <div className="bg-[#1e293b] p-10 rounded-3xl border border-white/10 shadow-2xl max-w-lg w-full">
                  <p className="text-xl text-white leading-relaxed text-center">{selectedImage.text}</p>
                </div>
              )}
              
              <div className="mt-12 flex flex-col items-center gap-4">
                <div className="flex items-center gap-3 px-6 py-3 bg-blue-500/10 rounded-full border border-blue-500/20">
                  <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                  <span className="text-xs font-bold text-blue-400 uppercase tracking-widest">Visualización Única Activa</span>
                </div>
                <button 
                  onClick={closeViewOnce}
                  className="px-10 py-4 bg-white text-black font-black rounded-2xl hover:bg-slate-200 transition-all active:scale-95 uppercase tracking-widest text-sm"
                >
                  Entendido, borrar ahora
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input Area */}
      <footer className="bg-[#1e293b] p-5 flex items-center gap-4 shrink-0 border-t border-white/5 relative">
        <input 
          type="file" 
          accept="image/*" 
          className="hidden" 
          ref={fileInputRef} 
          onChange={handleImageUpload}
        />
        
        <div className="flex items-center gap-1">
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="p-3 text-slate-400 hover:text-blue-400 transition-all hover:bg-white/5 rounded-2xl"
          >
            <ImageIcon size={22} />
          </button>
        </div>

        <form onSubmit={sendMessage} className="flex-1 relative group">
          <div className="absolute -inset-0.5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl blur opacity-0 group-focus-within:opacity-20 transition duration-500"></div>
          {isRecording ? (
            <div className="relative w-full bg-red-500/10 border border-red-500/20 rounded-2xl py-3.5 px-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-red-500 rounded-full animate-ping"></div>
                <span className="text-sm font-bold text-red-400 uppercase tracking-widest">Grabando {formatTime(recordingTime)}</span>
              </div>
              <button onClick={stopRecording} className="text-red-400 hover:text-red-300 transition-colors">
                <StopCircle size={20} />
              </button>
            </div>
          ) : (
            <input 
              type="text" 
              placeholder="Escribe un mensaje seguro..."
              className="relative w-full bg-[#0f172a] border border-white/10 rounded-2xl py-3.5 px-6 text-sm text-slate-200 focus:outline-none focus:border-blue-500/50 transition-all placeholder:text-slate-600"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
          )}
        </form>

        <AnimatePresence mode="wait">
          {inputText.trim() ? (
            <motion.button 
              key="send"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, rotate: 45 }}
              onClick={sendMessage} 
              className="p-4 bg-gradient-to-br from-blue-500 to-indigo-600 text-white rounded-2xl shadow-[0_0_20px_rgba(59,130,246,0.3)] hover:shadow-[0_0_30px_rgba(59,130,246,0.5)] transition-all active:scale-90 flex items-center justify-center"
            >
              <Send size={20} />
            </motion.button>
          ) : (
            <motion.button 
              key="mic"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              onClick={isRecording ? stopRecording : startRecording}
              className={`p-4 rounded-2xl transition-all flex items-center justify-center ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'}`}
            >
              {isRecording ? <StopCircle size={20} /> : <Mic size={20} />}
            </motion.button>
          )}
        </AnimatePresence>
      </footer>
    </div>
  );
}
