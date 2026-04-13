import { useState, useEffect, useRef } from 'react';
import { User } from '../types';
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { motion } from 'motion/react';
import { io } from 'socket.io-client';

interface CallModalProps {
  targetUser?: User;
  onClose: () => void;
  isIncoming: boolean;
  offer?: any;
}

export default function CallModal({ targetUser, onClose, isIncoming, offer }: CallModalProps) {
  const [status, setStatus] = useState(isIncoming ? 'Llamada entrante...' : 'Llamando...');
  const [isMuted, setIsMuted] = useState(false);
  const socketRef = useRef<any>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    socketRef.current = io();
    
    // WebRTC Setup
    const setupWebRTC = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        localStreamRef.current = stream;

        const pc = new RTCPeerConnection({
          iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
        });
        peerConnectionRef.current = pc;

        stream.getTracks().forEach(track => pc.addTrack(track, stream));

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            socketRef.current.emit('ice-candidate', { to: targetUser?.uid, candidate: event.candidate });
          }
        };

        pc.ontrack = (event) => {
          const remoteAudio = new Audio();
          remoteAudio.srcObject = event.streams[0];
          remoteAudio.play();
        };

        if (!isIncoming) {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current.emit('call-user', { to: targetUser?.uid, offer, from: socketRef.current.id, fromName: 'User' });
        } else if (offer) {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socketRef.current.emit('answer-call', { to: targetUser?.uid, answer });
        }
      } catch (err) {
        console.error("WebRTC Error:", err);
        setStatus('Error al acceder al micrófono');
      }
    };

    setupWebRTC();

    socketRef.current.on('incoming-call', async ({ offer, from }: any) => {
      if (isIncoming && peerConnectionRef.current) {
        // This is handled by the initial setup if 'offer' prop is present
      }
    });

    socketRef.current.on('call-answered', async ({ answer }: any) => {
      if (peerConnectionRef.current && peerConnectionRef.current.signalingState === 'have-local-offer') {
        await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        setStatus('En llamada');
      }
    });

    socketRef.current.on('ice-candidate', async ({ candidate }: any) => {
      if (peerConnectionRef.current && peerConnectionRef.current.remoteDescription) {
        try {
          await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (e) {
          console.error("Error adding ice candidate", e);
        }
      }
    });

    return () => {
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      peerConnectionRef.current?.close();
      socketRef.current.disconnect();
    };
  }, [targetUser, isIncoming, offer]);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm"
    >
      <div className="bg-[#111b21] w-full max-w-sm rounded-2xl overflow-hidden flex flex-col items-center p-10 text-white">
        <div className="relative mb-8">
          <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-[#25d366] animate-pulse">
            <img src={targetUser?.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
          <div className="absolute -bottom-2 -right-2 bg-[#25d366] p-2 rounded-full">
            <Phone size={20} />
          </div>
        </div>

        <h2 className="text-2xl font-bold mb-1">{targetUser?.displayName}</h2>
        <p className="text-gray-400 text-sm mb-12">{status}</p>

        <div className="flex items-center gap-8">
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className={`p-4 rounded-full transition-colors ${isMuted ? 'bg-white text-black' : 'bg-gray-700 text-white'}`}
          >
            {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          
          <button 
            onClick={onClose}
            className="p-6 bg-red-500 hover:bg-red-600 rounded-full text-white shadow-lg shadow-red-500/20 transition-transform active:scale-90"
          >
            <PhoneOff size={32} />
          </button>

          <button className="p-4 bg-gray-700 rounded-full text-white">
            <VideoOff size={24} />
          </button>
        </div>

        <div className="mt-12 text-[10px] text-gray-500 uppercase tracking-widest flex items-center gap-2">
          <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping"></div>
          Cifrado de extremo a extremo
        </div>
      </div>
    </motion.div>
  );
}
