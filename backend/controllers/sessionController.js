const crypto = require("crypto");
const Session = require("../models/Session");

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

exports.createSession = async (req, res) => {
  try {
    if (req.user.role !== "mentor") {
      return res.status(403).json({ message: "Only mentors can create sessions" });
    }

    const { title, language } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: "Session title is required" });
    }

    let roomCode = generateRoomCode();
    while (await Session.exists({ roomCode })) {
      roomCode = generateRoomCode();
    }

    const now = new Date();
    const session = await Session.create({
      title: String(title).trim(),
      language: language || "javascript",
      roomCode,
      mentorId: req.user.id,
      status: "waiting",
      startedAt: now,
      endedAt: null,
      messages: [
        {
          senderName: "System",
          senderRole: "system",
          content: `Session "${String(title).trim()}" created by ${req.user.fullName} (Mentor).`,
          isSystem: true,
          createdAt: now,
        },
      ],
    });

    const populated = await Session.findById(session._id)
      .populate("mentorId", "fullName email role")
      .populate("studentId", "fullName email role");

    return res.status(201).json({ session: populated });
  } catch (err) {
    console.error("Create session error:", err);
    return res.status(500).json({ message: "Failed to create session" });
  }
};

exports.joinSession = async (req, res) => {
  try {
    const code = String(req.body.roomCode || "").trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ message: "Room code is required" });
    }

    const session = await Session.findOne({ roomCode: code });
    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    if (session.status === "ended") {
      const populatedEnded = await Session.findById(session._id)
        .populate("mentorId", "fullName email role")
        .populate("studentId", "fullName email role");
      return res.json({ session: populatedEnded });
    }

    if (req.user.role === "student" && !session.studentId) {
      session.studentId = req.user.id;
    }

    if (!session.startedAt) {
      session.startedAt = session.createdAt || new Date();
    }
    session.status = "active";
    await session.save();

    const populated = await Session.findById(session._id)
      .populate("mentorId", "fullName email role")
      .populate("studentId", "fullName email role");

    return res.json({ session: populated });
  } catch (err) {
    console.error("Join session error:", err);
    return res.status(500).json({ message: "Failed to join session" });
  }
};

exports.getMySessions = async (req, res) => {
  try {
    const filter =
      req.user.role === "mentor"
        ? { mentorId: req.user.id }
        : { studentId: req.user.id };

    const sessions = await Session.find(filter)
      .populate("mentorId", "fullName email role")
      .populate("studentId", "fullName email role")
      .sort({ createdAt: -1 });

    return res.json({ sessions });
  } catch (err) {
    console.error("Get my sessions error:", err);
    return res.status(500).json({ message: "Failed to load sessions" });
  }
};

exports.getSessionByCode = async (req, res) => {
  try {
    const code = String(req.params.roomCode || "").trim().toUpperCase();
    const session = await Session.findOne({ roomCode: code })
      .populate("mentorId", "fullName email role")
      .populate("studentId", "fullName email role");

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    return res.json({ session });
  } catch (err) {
    console.error("Get session by code error:", err);
    return res.status(500).json({ message: "Failed to fetch session" });
  }
};

exports.endSession = async (req, res) => {
  try {
    if (req.user.role !== "mentor") {
      return res.status(403).json({ message: "Only the mentor can end this session" });
    }

    const code = String(req.params.roomCode || "").trim().toUpperCase();
    const session = await Session.findOne({ roomCode: code });

    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }

    if (String(session.mentorId) !== String(req.user.id)) {
      return res.status(403).json({ message: "You are not the mentor of this session" });
    }

    const endTime = new Date();
    if (!session.startedAt) {
      session.startedAt = session.createdAt || endTime;
    }

    session.status = "ended";
    session.endedAt = endTime;
    session.messages.push({
      senderName: "System",
      senderRole: "system",
      content: `Session ended by ${req.user.fullName} (Mentor).`,
      isSystem: true,
      createdAt: endTime,
    });

    await session.save();

    const populated = await Session.findById(session._id)
      .populate("mentorId", "fullName email role")
      .populate("studentId", "fullName email role");

    return res.json({ session: populated });
  } catch (err) {
    console.error("End session error:", err);
    return res.status(500).json({ message: "Failed to end session" });
  }
};