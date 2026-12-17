const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    senderName: { type: String, required: true },
    senderRole: { type: String, default: "student" },
    content: { type: String, required: true },
    isSystem: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const sessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    language: { type: String, default: "javascript", trim: true },
    roomCode: { type: String, required: true, unique: true, uppercase: true, trim: true },
    mentorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status: {
      type: String,
      enum: ["waiting", "active", "ended"],
      default: "waiting",
    },
    codeContent: {
      type: String,
      default: "// Welcome to PairDesk\nconsole.log('Ready to collaborate!');\n",
    },
    messages: { type: [messageSchema], default: [] },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Session", sessionSchema);