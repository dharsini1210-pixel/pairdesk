const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const authController = require("../controllers/authController");

const protect =
  typeof auth === "function" ? auth : auth.protect || auth.auth || auth.verifyToken;

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/me", protect, authController.me);

module.exports = router;