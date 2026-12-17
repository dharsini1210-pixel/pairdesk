require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const authRoutes = require("./routes/authRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const Session = require("./models/Session");

const app = express();
const server = http.createServer(app);

const ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  process.env.FRONTEND_URL,
].filter(Boolean);

// CORS middleware (must be before routes)
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Body parsers
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// Health check route
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "PairDesk backend is running" });
});

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/sessions", sessionRoutes);

// Socket.IO setup with CORS
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    credentials: true,
    methods: ["GET", "POST"],
  },
});

io.on("connection", (socket) => {
  socket.on("join-room", async ({ roomCode, user }) => {
    if (!roomCode) return;
    const code = String(roomCode).toUpperCase();
    socket.join(code);

    try {
      const existing = await Session.findOne({ roomCode: code }).lean();
      if (!existing) return;

      const isEnded = existing.status === "ended";

      if (!isEnded) {
        socket.to(code).emit("peer-joined", {
          socketId: socket.id,
          user: user || null,
        });

        if (user?.fullName) {
          const systemMsg = {
            senderName: "System",
            senderRole: "system",
            content: `${user.fullName} (${user.role || "user"}) joined the room`,
            isSystem: true,
            createdAt: new Date(),
          };
          await Session.findOneAndUpdate(
            { roomCode: code, status: { $ne: "ended" } },
            { $push: { messages: systemMsg }, $set: { status: "active" } }
          );
          io.to(code).emit("new-message", systemMsg);
        }
      }
    } catch (err) {
      console.error("Join room error:", err.message);
    }
  });

  socket.on("code-change", async ({ roomCode, codeContent, language }) => {
    if (!roomCode) return;
    const code = String(roomCode).toUpperCase();
    socket.to(code).emit("code-update", { codeContent, language });

    try {
      const update = {};
      if (typeof codeContent === "string") update.codeContent = codeContent;
      if (typeof language === "string") update.language = language;
      if (Object.keys(update).length > 0) {
        await Session.findOneAndUpdate(
          { roomCode: code, status: { $ne: "ended" } },
          { $set: update }
        );
      }
    } catch (err) {
      console.error("Failed to persist code change:", err.message);
    }
  });

  socket.on("language-change", async ({ roomCode, language }) => {
    if (!roomCode || !language) return;
    const code = String(roomCode).toUpperCase();
    socket.to(code).emit("language-update", { language });

    try {
      await Session.findOneAndUpdate(
        { roomCode: code, status: { $ne: "ended" } },
        { $set: { language } }
      );
    } catch (err) {
      console.error("Failed to persist language change:", err.message);
    }
  });

  socket.on("chat-message", async ({ roomCode, content, sender }) => {
    if (!roomCode || !content || !sender) return;
    const code = String(roomCode).toUpperCase();

    try {
      const existing = await Session.findOne({ roomCode: code }).lean();
      if (!existing || existing.status === "ended") return;

      const message = {
        senderName: sender.fullName || "Unknown",
        senderRole: sender.role || "student",
        content: String(content).trim(),
        isSystem: false,
        createdAt: new Date(),
      };

      await Session.findOneAndUpdate(
        { roomCode: code, status: { $ne: "ended" } },
        { $push: { messages: message } }
      );

      io.to(code).emit("new-message", message);
    } catch (err) {
      console.error("Failed to persist chat message:", err.message);
    }
  });

  // WebRTC signaling
  socket.on("webrtc-offer", ({ roomCode, offer, toSocketId }) => {
    const payload = { offer, fromSocketId: socket.id };
    if (toSocketId) {
      io.to(toSocketId).emit("webrtc-offer", payload);
    } else if (roomCode) {
      socket.to(String(roomCode).toUpperCase()).emit("webrtc-offer", payload);
    }
  });

  socket.on("webrtc-answer", ({ roomCode, answer, toSocketId }) => {
    const payload = { answer, fromSocketId: socket.id };
    if (toSocketId) {
      io.to(toSocketId).emit("webrtc-answer", payload);
    } else if (roomCode) {
      socket.to(String(roomCode).toUpperCase()).emit("webrtc-answer", payload);
    }
  });

  socket.on("webrtc-ice-candidate", ({ roomCode, candidate, toSocketId }) => {
    const payload = { candidate, fromSocketId: socket.id };
    if (toSocketId) {
      io.to(toSocketId).emit("webrtc-ice-candidate", payload);
    } else if (roomCode) {
      socket
        .to(String(roomCode).toUpperCase())
        .emit("webrtc-ice-candidate", payload);
    }
  });

  socket.on("session-ended", ({ roomCode }) => {
    if (!roomCode) return;
    io.to(String(roomCode).toUpperCase()).emit("session-ended");
  });

  socket.on("disconnecting", () => {
    socket.rooms.forEach((room) => {
      if (room !== socket.id) {
        socket.to(room).emit("peer-left", { socketId: socket.id });
      }
    });
  });
});

const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

if (!MONGO_URI) {
  console.error("Missing MONGO_URI in backend/.env");
  process.exit(1);
}

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("Connected to MongoDB Atlas");
    server.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  });