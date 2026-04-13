import express from "express";
import { createServer as createViteServer } from "vite";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import admin from "firebase-admin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(fs.readFileSync(path.join(__dirname, "firebase-applet-config.json"), "utf8"));

// Initialize Firebase Admin
try {
  if (!admin.apps.length) {
    admin.initializeApp({
      projectId: firebaseConfig.projectId,
    });
  }
} catch (e) {
  console.error("Firebase Admin initialization failed.", e);
}

const db = admin.apps.length ? admin.firestore() : null;

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  app.use(express.json());

  // Background Task: Cleanup expired messages every 5 minutes
  setInterval(async () => {
    if (!db) return;
    try {
      const now = new Date().toISOString();
      const chats = await db.collection("chats").get();
      
      for (const chatDoc of chats.docs) {
        const chatData = chatDoc.data();
        
        // 1. Delete expired messages in subcollection
        const expiredMessages = await chatDoc.ref.collection("messages")
          .where("expiresAt", "<=", now)
          .get();
        
        if (!expiredMessages.empty) {
          const batch = db.batch();
          expiredMessages.forEach(doc => batch.delete(doc.ref));
          await batch.commit();
          console.log(`Deleted ${expiredMessages.size} expired messages in chat ${chatDoc.id}`);
        }

        // 2. Clear lastMessage preview if it has expired
        if (chatData.lastMessage && chatData.lastMessage.expiresAt && chatData.lastMessage.expiresAt <= now) {
          await chatDoc.ref.update({
            lastMessage: admin.firestore.FieldValue.delete()
          });
          console.log(`Cleared expired lastMessage preview in chat ${chatDoc.id}`);
        }
      }
    } catch (error) {
      console.error("Cleanup task failed:", error);
    }
  }, 5 * 60 * 1000);

  // Socket.io for WebRTC Signaling and Presence
  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    socket.on("join-chat", (chatId) => {
      socket.join(chatId);
    });

    socket.on("typing", ({ chatId, userId, isTyping }) => {
      socket.to(chatId).emit("user-typing", { userId, isTyping });
    });

    // WebRTC Signaling
    socket.on("call-user", ({ to, offer, from, fromName }) => {
      io.to(to).emit("incoming-call", { from, offer, fromName });
    });

    socket.on("answer-call", ({ to, answer }) => {
      io.to(to).emit("call-answered", { answer });
    });

    socket.on("ice-candidate", ({ to, candidate }) => {
      io.to(to).emit("ice-candidate", { candidate });
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
