const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const sessionController = require("../controllers/sessionController");

const protect = typeof auth === "function" ? auth : auth.protect || auth.auth || auth.verifyToken;

router.use(protect);

router.post("/", sessionController.createSession);
router.post("/join", sessionController.joinSession);
router.get("/my", sessionController.getMySessions);
router.get("/:roomCode", sessionController.getSessionByCode);
router.patch("/:roomCode/end", sessionController.endSession);

module.exports = router;