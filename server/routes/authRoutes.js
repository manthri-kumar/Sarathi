const express = require("express");
const router = express.Router();
const { recoveryRateLimit } = require("../middleware/recoveryRateLimit");
const requireAuth = require("../middleware/authMiddleware");
const User = require("../models/User");

const {
  login, googleLogin, googleChallenge,
  sendOtp, resendOtp, verifyOtp,
  sendForgotOtp, verifyForgotOtp, resetPassword,
} = require("../controllers/authController");

// Signup OTP flow
router.post("/send-otp", recoveryRateLimit("send"), sendOtp);
router.post("/verify-otp", recoveryRateLimit("verify"), verifyOtp);
router.post("/resend-otp", recoveryRateLimit("send"), resendOtp);

// Forgot-password flow
router.post("/forgot-password/send-otp", recoveryRateLimit("send"), sendForgotOtp);
router.post("/forgot-password/verify-otp", recoveryRateLimit("verify"), verifyForgotOtp);
router.post("/forgot-password/reset", recoveryRateLimit("reset"), resetPassword);

// Login attempts use the same shared Mongo-backed limiter as recovery.
router.post("/login", recoveryRateLimit("login"), login);
router.post("/google", googleLogin);
router.get("/google/challenge", googleChallenge);

router.get("/profile", requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("_id username email picture");
    if (!user) return res.status(404).json({ message: "Account not found." });
    return res.json({ user: { _id: user._id, username: user.username, email: user.email, picture: user.picture || undefined } });
  } catch {
    return res.status(500).json({ message: "Could not load profile." });
  }
});

router.put("/profile", requireAuth, async (req, res) => {
  const username = req.body?.username;
  if (typeof username !== "string" || username.trim().length < 2 || username.trim().length > 80) {
    return res.status(400).json({ message: "Name must be 2–80 characters." });
  }
  try {
    const user = await User.findByIdAndUpdate(req.user.id, { $set: { username: username.trim() } },
      { new: true, runValidators: true }).select("_id username email picture");
    if (!user) return res.status(404).json({ message: "Account not found." });
    return res.json({ user: { _id: user._id, username: user.username, email: user.email, picture: user.picture || undefined } });
  } catch {
    return res.status(500).json({ message: "Could not update profile." });
  }
});

module.exports = router;
