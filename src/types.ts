export interface User {
  uid: string;
  displayName: string;
  photoURL: string;
  phoneNumber: string;
  status: 'online' | 'offline';
  lastSeen: string;
}

export interface Message {
  id: string;
  senderId: string;
  text?: string;
  imageUrl?: string;
  audioUrl?: string;
  timestamp: any; // Firestore Timestamp
  expiresAt: any; // Firestore Timestamp
  type?: 'text' | 'image' | 'audio' | 'call';
  viewOnce?: boolean;
  viewedBy?: string[];
}

export interface Chat {
  id: string;
  participants: string[];
  lastMessage?: {
    text: string;
    senderId: string;
    timestamp: any;
  };
  updatedAt: any;
  otherUser?: User; // Joined client-side
}
