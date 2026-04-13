import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, where, onSnapshot, getDocs, doc, getDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { User, Chat } from '../types';
import { Search, Plus, MessageCircle } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface ChatListProps {
  currentUser: User;
  onSelectChat: (chat: Chat) => void;
  activeChatId?: string;
}

export default function ChatList({ currentUser, onSelectChat, activeChatId }: ChatListProps) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<User[]>([]);

  useEffect(() => {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const chatList: Chat[] = [];
      for (const chatDoc of snapshot.docs) {
        const data = chatDoc.data();
        const otherUserId = data.participants.find((id: string) => id !== currentUser.uid);
        
        // Fetch other user data
        try {
          const userSnap = await getDoc(doc(db, 'users', otherUserId));
          const otherUser = userSnap.exists() ? userSnap.data() as User : undefined;

          chatList.push({
            id: chatDoc.id,
            ...data,
            otherUser,
          } as Chat);
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${otherUserId}`);
        }
      }
      // Sort by updatedAt
      chatList.sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
      setChats(chatList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'chats');
    });

    return unsubscribe;
  }, [currentUser.uid]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      // Search by phone number
      const q = query(
        collection(db, 'users'),
        where('phoneNumber', '==', searchQuery.trim())
      );
      const snap = await getDocs(q);
      const results = snap.docs
        .map(d => d.data() as User)
        .filter(u => u.uid !== currentUser.uid);
      setSearchResults(results);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  };

  const startNewChat = async (targetUser: User) => {
    // Check if chat already exists
    const existing = chats.find(c => c.participants.includes(targetUser.uid));
    if (existing) {
      onSelectChat(existing);
      setIsSearching(false);
      setSearchQuery('');
      return;
    }

    try {
      const newChat = {
        participants: [currentUser.uid, targetUser.uid],
        updatedAt: serverTimestamp(),
      };
      const docRef = await addDoc(collection(db, 'chats'), newChat);
      onSelectChat({ id: docRef.id, ...newChat, otherUser: targetUser } as Chat);
      setIsSearching(false);
      setSearchQuery('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'chats');
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#1e293b]">
      {/* Search Bar */}
      <div className="p-5 bg-[#1e293b] flex flex-col gap-3 border-b border-slate-800/50">
        <form onSubmit={handleSearch} className="relative group">
          <input 
            type="text" 
            placeholder="Buscar ID Nexus (+032...)" 
            className="w-full bg-[#0f172a] border border-slate-700 rounded-2xl py-2.5 pl-11 pr-4 text-sm text-slate-200 focus:outline-none focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/5 transition-all placeholder:text-slate-600"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <Search className="absolute left-4 top-3 text-slate-600 group-focus-within:text-blue-500 transition-colors" size={16} />
        </form>
        {isSearching && (
          <div className="bg-[#1e293b] border border-slate-700 rounded-2xl shadow-2xl absolute top-24 left-4 right-4 z-50 p-3 max-h-[300px] overflow-y-auto backdrop-blur-xl">
            <div className="flex justify-between items-center mb-3 px-2">
              <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">Resultados</span>
              <button onClick={() => setIsSearching(false)} className="text-xs text-slate-400 hover:text-white">Cerrar</button>
            </div>
            {searchResults.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-6">No se encontraron usuarios</p>
            ) : (
              searchResults.map(user => (
                <button 
                  key={user.uid}
                  onClick={() => startNewChat(user)}
                  className="w-full flex items-center gap-3 p-3 hover:bg-slate-800 rounded-xl transition-all mb-1 group"
                >
                  <img src={user.photoURL} alt="" className="w-10 h-10 rounded-lg object-cover" referrerPolicy="no-referrer" />
                  <div className="text-left flex-1">
                    <p className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors">{user.displayName}</p>
                    <p className="text-[10px] text-slate-500 font-mono">{user.phoneNumber}</p>
                  </div>
                  <Plus size={16} className="text-slate-600 group-hover:text-blue-400" />
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Chats List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {chats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-600 p-8 text-center">
            <div className="w-16 h-16 bg-slate-800/50 rounded-2xl flex items-center justify-center mb-4 border border-slate-700/30">
              <MessageCircle size={32} className="opacity-20" />
            </div>
            <p className="text-xs font-medium max-w-[200px] leading-relaxed">Tu lista de contactos está vacía. Busca un ID Nexus para empezar.</p>
          </div>
        ) : (
          chats.map(chat => (
            <button 
              key={chat.id}
              onClick={() => onSelectChat(chat)}
              className={`w-full flex items-center gap-4 p-4 border-b border-slate-800/50 hover:bg-slate-800/50 transition-all group ${activeChatId === chat.id ? 'bg-slate-800/80 border-l-4 border-l-blue-500' : ''}`}
            >
              <div className="relative shrink-0">
                <img src={chat.otherUser?.photoURL} alt="" className="w-12 h-12 rounded-xl object-cover border border-slate-700" referrerPolicy="no-referrer" />
                {chat.otherUser?.status === 'online' && (
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-[#1e293b] rounded-full"></div>
                )}
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="flex justify-between items-baseline mb-1">
                  <h3 className="text-sm font-bold text-slate-200 truncate group-hover:text-white transition-colors">{chat.otherUser?.displayName}</h3>
                  {chat.updatedAt && (
                    <span className="text-[9px] font-bold text-slate-500 uppercase">
                      {format(chat.updatedAt.toDate(), 'HH:mm', { locale: es })}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 truncate font-medium">
                  {chat.lastMessage?.text || 'Inicia una conversación segura'}
                </p>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
