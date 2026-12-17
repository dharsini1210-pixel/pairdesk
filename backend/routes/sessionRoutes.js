const express = require("express");
const router = express.Router();
const {
  createSession,
  joinSession,
  getSessionByRoomCode,
  listMySessions,
  endSession,
} = require("../controllers/sessionController");
const { protect, requireRole } = require("../middleware/auth");

router.post("/", protect, requireRole("mentor"), createSession);
router.post("/join", protect, joinSession);
router.get("/my", protect, listMySessions);
router.get("/:roomCode", protect, getSessionByRoomCode);
router.post("/:roomCode/end", protect, requireRole("mentor"), endSession);

module.exports = router;