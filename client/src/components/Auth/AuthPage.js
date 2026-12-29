// src/components/Auth/AuthPage.jsx
import React, { useState, useEffect, useRef, useCallback } from "react";
import { ArrowRight, BarChart3, CalendarDays, Eye, EyeOff, LockKeyhole, Mail, MapPin, ShieldCheck, UserRound, Zap } from "lucide-react";
import "./Auth.css";
import "./AuthPage.css";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import sarathiLogo  from "../../assets/sarathi-logo.png";
import { API_URL } from "../../config";
import GoogleSignInButton from "./GoogleSignInButton";
import { exchangeGoogleCredential } from "./googleSignIn";

const API_BASE = API_URL;

/* ─────────────────────────────────────────────────────────────────────
   Forgot-password sub-steps
───────────────────────────────────────────────────────────────────── */
const FP_STEP = {
  EMAIL:    "email",    // enter email → send OTP
  OTP:      "otp",     // verify 6-digit OTP
  PASSWORD: "password", // enter + confirm new password
  SUCCESS:  "success",  // done
};

const FEATURES = [
  { icon: CalendarDays, title: "Trip Ideas", description: "Organize places by day" },
  { icon: MapPin, title: "Explore Places", description: "Find attractions and temples" },
  { icon: BarChart3, title: "Trip Planning", description: "Explore places and estimate costs" },
];

const TRUST_ITEMS = [
  { icon: LockKeyhole, title: "Your Account" },
  { icon: Zap, title: "Plan Your Way" },
  { icon: ShieldCheck, title: "Plan with Context" },
];

function AuthPage() {
  /* ── Existing state (unchanged) ── */
  const [isLogin,          setIsLogin]          = useState(false);
  const [form,             setForm]             = useState({ username: "", email: "", password: "" });
  const [signupLoading,    setSignupLoading]    = useState(false);
  const [isGoogleRedirect, setIsGoogleRedirect] = useState(false);
  const [googleError,      setGoogleError]      = useState(null);
  const [authError,        setAuthError]        = useState("");
  const [showPassword,     setShowPassword]     = useState(false);

  /* ── Signup OTP modal state (unchanged) ── */
  const [showOtp,    setShowOtp]    = useState(false);
  const [otpEmail,   setOtpEmail]   = useState("");
  const [otpDigits,  setOtpDigits]  = useState(["", "", "", "", "", ""]);
  const [otpState,   setOtpState]   = useState({ loading: false, success: false, error: "" });
  const [resendIn,   setResendIn]   = useState(0);

  /* ── Forgot-password modal state (new) ── */
  const [showForgot,       setShowForgot]       = useState(false);
  const [fpStep,           setFpStep]           = useState(FP_STEP.EMAIL);
  const [fpEmail,          setFpEmail]          = useState("");
  const [fpOtpDigits,      setFpOtpDigits]      = useState(["", "", "", "", "", ""]);
  const [fpNewPassword,    setFpNewPassword]    = useState("");
  const [fpConfirmPassword,setFpConfirmPassword]= useState("");
  const [fpResetToken,     setFpResetToken]     = useState("");   // short-lived JWT from server
  const [fpLoading,        setFpLoading]        = useState(false);
  const [fpError,          setFpError]          = useState("");
  const [fpResendIn,       setFpResendIn]       = useState(0);
  const [fpShowNewPw,      setFpShowNewPw]      = useState(false);
  const [fpShowConfirmPw,  setFpShowConfirmPw]  = useState(false);

  const navigate    = useNavigate();
  const fpOtpRefs   = useRef([]);           // refs for the 6 forgot-pw OTP boxes
  const authCardRef = useRef(null);
  const usernameRef = useRef(null);
  const tabRefs = useRef([]);

  const switchAuthMode = (login) => {
    setIsLogin(login);
    setShowPassword(false);
    setAuthError("");
    setGoogleError(null);
  };

  const handleTabKey = (event, index) => {
    let next;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") next = 1 - index;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = 1;
    else return;
    event.preventDefault();
    switchAuthMode(next === 1);
    tabRefs.current[next]?.focus();
  };

  const startSignup = () => {
    switchAuthMode(false);
    authCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    requestAnimationFrame(() => usernameRef.current?.focus({ preventScroll: true }));
  };

  /* ── Signup OTP resend countdown (unchanged) ── */
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setInterval(() => setResendIn((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendIn]);

  /* ── Forgot-password OTP resend countdown (new) ── */
  useEffect(() => {
    if (fpResendIn <= 0) return;
    const t = setInterval(() => setFpResendIn((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [fpResendIn]);

  const handleGoogleCredential = useCallback(async (response, challenge) => {
    setGoogleError(null);
    setIsGoogleRedirect(true);
    try {
      const backendRes = await exchangeGoogleCredential(API_BASE, response, challenge);
      localStorage.setItem("token", backendRes.data.token);
      localStorage.setItem("user", JSON.stringify(backendRes.data.user));
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setIsGoogleRedirect(false);
      setGoogleError(err.response?.data?.message || "Google sign-in failed");
    }
  }, [navigate]);

  /* ── Login / Signup submit (unchanged) ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (isLogin) {
      setSignupLoading(true);
      try {
        const res = await axios.post(
          `${API_BASE}/api/auth/login`,
          { email: form.email, password: form.password }
        );
        localStorage.setItem("token", res.data.token);
        localStorage.setItem("user", JSON.stringify(res.data.user));
        navigate("/dashboard");
      } catch (err) {
        setAuthError(err.response?.data?.message || "Could not log in. Please try again.");
      } finally {
        setSignupLoading(false);
      }
      return;
    }
    // Signup → send OTP
    if (!form.username || !form.email || !form.password) {
      setAuthError("Please fill all fields");
      return;
    }
    setSignupLoading(true);
    try {
      await axios.post(`${API_BASE}/api/auth/send-otp`, form);
      setOtpEmail(form.email);
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpState({ loading: false, success: false, error: "" });
      setResendIn(60);
      setShowOtp(true);
    } catch (err) {
      setAuthError(err.response?.data?.message || "Could not send verification code");
    } finally {
      setSignupLoading(false);
    }
  };

  /* ── Signup OTP handlers (unchanged) ── */
  const handleOtpChange = (idx, val) => {
    if (!/^\d?$/.test(val)) return;
    const next = [...otpDigits];
    next[idx] = val;
    setOtpDigits(next);
    if (val && idx < 5) document.getElementById(`otp-${idx + 1}`)?.focus();
  };

  const handleOtpKeyDown = (idx, e) => {
    if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
      document.getElementById(`otp-${idx - 1}`)?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const txt = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!txt) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    txt.split("").forEach((d, i) => (next[i] = d));
    setOtpDigits(next);
    document.getElementById(`otp-${Math.min(txt.length, 6) - 1}`)?.focus();
  };

  const handleVerifyOtp = async () => {
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setOtpState({ loading: false, success: false, error: "Enter all 6 digits" });
      return;
    }
    setOtpState({ loading: true, success: false, error: "" });
    try {
      await axios.post(`${API_BASE}/api/auth/verify-otp`, { email: otpEmail, otp: code });
      setOtpState({ loading: false, success: true, error: "" });
      setTimeout(() => {
        setShowOtp(false);
        setIsLogin(true);
        setForm({ username: "", email: "", password: "" });
      }, 1400);
    } catch (err) {
      setOtpState({
        loading: false, success: false,
        error: err.response?.data?.message || "Verification failed",
      });
    }
  };

  const handleResendOtp = async () => {
    if (resendIn > 0) return;
    setOtpState({ loading: false, success: false, error: "" });
    try {
      await axios.post(`${API_BASE}/api/auth/resend-otp`, { email: otpEmail });
      setResendIn(60);
      setOtpDigits(["", "", "", "", "", ""]);
    } catch (err) {
      setOtpState({
        loading: false, success: false,
        error: err.response?.data?.message || "Could not resend code",
      });
    }
  };

  /* ══════════════════════════════════════════════════════════════════
     FORGOT PASSWORD HANDLERS  (new)
  ══════════════════════════════════════════════════════════════════ */

  /** Open modal, pre-fill email from login form if available */
  const openForgot = () => {
    setFpEmail(form.email || "");
    setFpStep(FP_STEP.EMAIL);
    setFpOtpDigits(["", "", "", "", "", ""]);
    setFpNewPassword("");
    setFpConfirmPassword("");
    setFpResetToken("");
    setFpError("");
    setFpLoading(false);
    setFpResendIn(0);
    setShowForgot(true);
  };

  const closeForgot = () => {
    if (fpLoading) return;   // block close during network call
    setShowForgot(false);
  };

  /** Step 1 → send OTP to email */
  const handleFpSendOtp = async (e) => {
    e.preventDefault();
    if (!fpEmail.trim()) {
      setFpError("Please enter your email address");
      return;
    }
    setFpLoading(true);
    setFpError("");
    try {
      await axios.post(`${API_BASE}/api/auth/forgot-password/send-otp`, { email: fpEmail });
      setFpOtpDigits(["", "", "", "", "", ""]);
      setFpResendIn(60);
      setFpStep(FP_STEP.OTP);
      // Focus first OTP box after render
      setTimeout(() => fpOtpRefs.current[0]?.focus(), 80);
    } catch (err) {
      setFpError(err.response?.data?.message || "Could not send reset code. Please try again.");
    } finally {
      setFpLoading(false);
    }
  };

  /** Forgot-pw OTP input handlers */
  const handleFpOtpChange = (idx, val) => {
    if (!/^\d?$/.test(val)) return;
    const next = [...fpOtpDigits];
    next[idx] = val;
    setFpOtpDigits(next);
    if (val && idx < 5) fpOtpRefs.current[idx + 1]?.focus();
  };

  const handleFpOtpKeyDown = (idx, e) => {
    if (e.key === "Backspace" && !fpOtpDigits[idx] && idx > 0) {
      fpOtpRefs.current[idx - 1]?.focus();
    }
  };

  const handleFpOtpPaste = (e) => {
    const txt = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!txt) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    txt.split("").forEach((d, i) => (next[i] = d));
    setFpOtpDigits(next);
    fpOtpRefs.current[Math.min(txt.length, 6) - 1]?.focus();
  };

  /** Step 2 → verify OTP */
  const handleFpVerifyOtp = async () => {
    const code = fpOtpDigits.join("");
    if (code.length !== 6) {
      setFpError("Please enter all 6 digits");
      return;
    }
    setFpLoading(true);
    setFpError("");
    try {
      const res = await axios.post(`${API_BASE}/api/auth/forgot-password/verify-otp`, {
        email: fpEmail,
        otp:   code,
      });
      setFpResetToken(res.data.resetToken);
      setFpNewPassword("");
      setFpConfirmPassword("");
      setFpStep(FP_STEP.PASSWORD);
    } catch (err) {
      setFpError(err.response?.data?.message || "Verification failed. Please try again.");
    } finally {
      setFpLoading(false);
    }
  };

  /** Resend forgot-pw OTP */
  const handleFpResendOtp = async () => {
    if (fpResendIn > 0) return;
    setFpError("");
    setFpLoading(true);
    try {
      await axios.post(`${API_BASE}/api/auth/forgot-password/send-otp`, { email: fpEmail });
      setFpOtpDigits(["", "", "", "", "", ""]);
      setFpResendIn(60);
      setTimeout(() => fpOtpRefs.current[0]?.focus(), 80);
    } catch (err) {
      setFpError(err.response?.data?.message || "Could not resend code. Please try again.");
    } finally {
      setFpLoading(false);
    }
  };

  /** Step 3 → reset password */
  const handleFpResetPassword = async (e) => {
    e.preventDefault();
    if (fpNewPassword.length < 6) {
      setFpError("Password must be at least 6 characters");
      return;
    }
    if (fpNewPassword !== fpConfirmPassword) {
      setFpError("Passwords do not match");
      return;
    }
    setFpLoading(true);
    setFpError("");
    try {
      await axios.post(`${API_BASE}/api/auth/forgot-password/reset`, {
        resetToken:  fpResetToken,
        newPassword: fpNewPassword,
      });
      setFpStep(FP_STEP.SUCCESS);
      // Auto-close and return to login after 2.2 s
      setTimeout(() => {
        setShowForgot(false);
        setIsLogin(true);
        setForm({ username: "", email: fpEmail, password: "" });
      }, 2200);
    } catch (err) {
      setFpError(err.response?.data?.message || "Could not reset password. Please try again.");
    } finally {
      setFpLoading(false);
    }
  };

  /* ── Render: Google auth loader (unchanged) ── */
  if (isGoogleRedirect) {
    return (
      <div className="google-auth-loader">
        <div className="loader-card">
          <div className="spinner-ring" />
          <p className="loader-title">Signing you in</p>
          <p className="loader-subtitle">Verifying your Google account…</p>
        </div>
      </div>
    );
  }

  const BrandMark = (
    <img src={sarathiLogo} alt="Sarathi Logo" className="brand-mark" />
  );

  /* ════════════════════════════════════════════════════════════════════
     MAIN RENDER
  ════════════════════════════════════════════════════════════════════ */
  return (
    <div className="main-container sarathi-auth">

      {/* ── LEFT PANEL (unchanged) ── */}
      <div className="left-panel">
        <div className="lp-bg" aria-hidden="true">
          <svg className="lp-glow" viewBox="0 0 400 190" preserveAspectRatio="none">
            <defs>
              <linearGradient id="auth-top-fill" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor="#0c4222" stopOpacity="0" />
                <stop offset="55%" stopColor="#0c4222" stopOpacity=".45" />
                <stop offset="100%" stopColor="#0c4222" stopOpacity=".6" />
              </linearGradient>
              <linearGradient id="auth-top-line">
                <stop offset="0%" stopColor="#248b47" stopOpacity="0" />
                <stop offset="100%" stopColor="#248b47" stopOpacity=".65" />
              </linearGradient>
            </defs>
            <path d="M0 190 C95 75 230 95 320 0 L400 0 L0 0Z" fill="url(#auth-top-fill)" />
            <path d="M0 190 C95 75 230 95 320 0" fill="none" stroke="url(#auth-top-line)" />
          </svg>
          <div className="lp-mesh" />
          <div className="lp-grid" />
          <div className="lp-particles">
            <span /><span /><span /><span /><span /><span /><span /><span />
          </div>
        </div>
        <div className="left-top">
          <span className="left-logo">{BrandMark}</span>
          <span className="left-brand-name">Sarathi</span>
        </div>
        <div className="left-content">
          <h2 className="hero-title">
            Plan Smarter. <span className="hero-grad">Travel Better<span className="hero-period">.</span></span>
          </h2>
          <p className="desc">
            Sarathi is a travel companion that helps users discover temples, attractions,
            and hidden destinations through personalized recommendations, real-time insights,
            and smart trip planning.
          </p>
          <button
            className="explore-btns"
            type="button"
            onClick={startSignup}
          >
            Create Your Account <ArrowRight aria-hidden="true" size={18} strokeWidth={2.5} />
          </button>
          <div className="hero-pills">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <div className="hero-pill" key={title}>
                <Icon className="hp-icon" aria-hidden="true" strokeWidth={2} />
                <div className="hp-text"><h3>{title}</h3><p>{description}</p></div>
              </div>
            ))}
          </div>
        </div>
        <div className="lp-mountains" aria-hidden="true">
          <svg viewBox="0 0 1000 180" preserveAspectRatio="none">
            <defs>
              <linearGradient id="auth-wave-line">
                <stop offset="0%" stopColor="#279645" />
                <stop offset="52%" stopColor="#16552d" />
                <stop offset="100%" stopColor="#082015" />
              </linearGradient>
            </defs>
            <path d="M0 93 C80 75 126 29 175 43 S275 86 340 79 S430 104 510 91 S580 58 645 75 S725 31 785 48 S911 91 1000 65 L1000 180 L0 180Z" fill="#052015" />
            <path d="M0 106 C80 86 135 34 180 46 S265 80 335 83 S468 132 565 119 S715 54 775 66 S868 35 925 57 S977 71 1000 68 L1000 180 L0 180Z" fill="#061a11" stroke="url(#auth-wave-line)" strokeWidth="1" />
            <path d="M0 120 C105 103 170 80 238 94 S357 130 465 135 S586 115 655 99 S751 74 815 81 S920 95 1000 78 L1000 180 L0 180Z" fill="#05120c" />
          </svg>
        </div>
      </div>

      {/* ── RIGHT PANEL ── */}
      <div className="right-panel">

        <div className="auth-brand-heading">
          <h1>Sarathi</h1>
          <p>Your New Journey Begins Here</p>
        </div>

        <div className="auth-card" ref={authCardRef}>
          <h2>{isLogin ? "Welcome Back" : "Welcome to Sarathi"}</h2>
          <p className="auth-subtitle">
            {isLogin ? "Sign in to continue" : "Create your account to get started"}
          </p>

          {googleError && (
            <div className="auth-error-banner" role="alert"> {googleError}</div>
          )}

          <div className="toggle" role="tablist" aria-label="Authentication">
            <button type="button" role="tab" id="signup-tab" aria-controls="auth-form-panel" aria-selected={!isLogin} tabIndex={isLogin ? -1 : 0} ref={(el) => { tabRefs.current[0] = el; }} className={!isLogin ? "active" : ""} onKeyDown={(e) => handleTabKey(e, 0)} onClick={() => switchAuthMode(false)}>
              Sign Up
            </button>
            <button type="button" role="tab" id="login-tab" aria-controls="auth-form-panel" aria-selected={isLogin} tabIndex={isLogin ? 0 : -1} ref={(el) => { tabRefs.current[1] = el; }} className={isLogin ? "active" : ""} onKeyDown={(e) => handleTabKey(e, 1)} onClick={() => switchAuthMode(true)}>
              Log In
            </button>
          </div>

          {authError && <div className="auth-error-banner" role="alert">{authError}</div>}

          <form id="auth-form-panel" role="tabpanel" aria-labelledby={isLogin ? "login-tab" : "signup-tab"} onSubmit={handleSubmit}>
            {!isLogin && (
              <div className="auth-field">
                <UserRound aria-hidden="true" />
                <input ref={usernameRef} type="text" placeholder="Username" aria-label="Username" value={form.username} autoComplete="username" required
                  onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
            )}
            <div className="auth-field">
              <Mail aria-hidden="true" />
              <input type="email" placeholder="Email" aria-label="Email" value={form.email} autoComplete="email" required
                onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="auth-field">
              <LockKeyhole aria-hidden="true" />
              <input type={showPassword ? "text" : "password"} placeholder="Password" aria-label="Password" value={form.password}
                autoComplete={isLogin ? "current-password" : "new-password"} required minLength={isLogin ? undefined : 6}
                onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button className="auth-eye" type="button" aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
                {showPassword ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
              </button>
            </div>

            {isLogin && (
              <div className="forgot-row">
                <button type="button" className="forgot-link" onClick={openForgot}>
                  Forgot Password?
                </button>
              </div>
            )}

            <button className="auth-btn" type="submit" disabled={signupLoading}>
              {isLogin ? (signupLoading ? "Logging in…" : "Log In") : signupLoading ? "Sending code…" : "Sign Up"}
            </button>
          </form>

          <div className="divider"><span>{isLogin ? "Or log in with" : "Or sign up with"}</span></div>

          <GoogleSignInButton apiBase={API_BASE} onCredential={handleGoogleCredential} />

          <p className="switch-text">
            {isLogin ? (
              <>Don't have an account? <button type="button" className="switch-action" onClick={() => switchAuthMode(false)}>Sign Up</button></>
            ) : (
              <>Already have an account? <button type="button" className="switch-action" onClick={() => switchAuthMode(true)}>Log In</button></>
            )}
          </p>

          <div className="trust-row">
            {TRUST_ITEMS.map(({ icon: Icon, title }) => (
              <div className="trust-item" key={title}><Icon aria-hidden="true" /><p>{title}</p></div>
            ))}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          SIGNUP OTP VERIFICATION MODAL  (unchanged)
      ══════════════════════════════════════════════════════════════ */}
      {showOtp && (
        <div className="forgot-overlay" onClick={() => !otpState.loading && setShowOtp(false)}>
          <div className="forgot-modal otp-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="signup-otp-title">
            <button className="forgot-close" onClick={() => setShowOtp(false)} aria-label="Close">✕</button>
            <h3 id="signup-otp-title">Verify Your Email</h3>
            <p className="forgot-sub">
              We sent a 6-digit code to{" "}
              <strong style={{ color: "#86efac" }}>{otpEmail}</strong>.
              It expires in 5 minutes.
            </p>

            {otpState.success ? (
              <div className="forgot-success">
                ✅ Email Verified Successfully.<br />Redirecting to login…
              </div>
            ) : (
              <>
                <div className="otp-inputs" onPaste={handleOtpPaste}>
                  {otpDigits.map((d, i) => (
                    <input
                      key={i}
                      id={`otp-${i}`}
                      className="otp-box"
                      type="text"
                      inputMode="numeric"
                      aria-label={`Verification digit ${i + 1}`}
                      maxLength={1}
                      value={d}
                      onChange={(e) => handleOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(i, e)}
                      autoFocus={i === 0}
                    />
                  ))}
                </div>

                {otpState.error && (
                  <div className="forgot-error"> {otpState.error}</div>
                )}

                <button
                  className="forgot-submit"
                  onClick={handleVerifyOtp}
                  disabled={otpState.loading}
                >
                  {otpState.loading ? "Verifying…" : "Verify OTP"}
                </button>

                <div className="otp-resend-row">
                  {resendIn > 0 ? (
                    <span className="otp-resend-wait">Resend OTP in {resendIn}s</span>
                  ) : (
                    <button type="button" className="otp-resend-btn" onClick={handleResendOtp}>
                      Resend OTP
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          FORGOT PASSWORD MODAL  (new — multi-step)
      ══════════════════════════════════════════════════════════════ */}
      {showForgot && (
        <div className="forgot-overlay" onClick={closeForgot}>
          <div className="forgot-modal otp-modal fp-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Password recovery">

            {/* Close button — always visible */}
            <button className="forgot-close" onClick={closeForgot} aria-label="Close">✕</button>

            {/* Step indicator */}
            {fpStep !== FP_STEP.SUCCESS && (
              <div className="fp-steps">
                {[FP_STEP.EMAIL, FP_STEP.OTP, FP_STEP.PASSWORD].map((s, idx) => (
                  <React.Fragment key={s}>
                    <div className={`fp-step-dot ${fpStep === s ? "fp-step-active" : [FP_STEP.OTP, FP_STEP.PASSWORD, FP_STEP.SUCCESS].includes(fpStep) && idx === 0 ? "fp-step-done" : fpStep === FP_STEP.PASSWORD && idx === 1 ? "fp-step-done" : ""}`}>
                      {(idx === 0 && [FP_STEP.OTP, FP_STEP.PASSWORD].includes(fpStep)) ||
                       (idx === 1 && fpStep === FP_STEP.PASSWORD)
                        ? "✓"
                        : idx + 1}
                    </div>
                    {idx < 2 && <div className={`fp-step-line ${(idx === 0 && [FP_STEP.OTP, FP_STEP.PASSWORD].includes(fpStep)) || (idx === 1 && fpStep === FP_STEP.PASSWORD) ? "fp-step-line-done" : ""}`} />}
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* ── STEP 1: Enter email ── */}
            {fpStep === FP_STEP.EMAIL && (
              <>
                <h3>Reset Password</h3>
                <p className="forgot-sub">
                  Enter the email address linked to your Sarathi account and we'll send you a verification code.
                </p>
                <form onSubmit={handleFpSendOtp} autoComplete="off">
                  <input
                    type="email"
                    placeholder="Your email address"
                    value={fpEmail}
                    onChange={(e) => { setFpEmail(e.target.value); setFpError(""); }}
                    autoFocus
                    disabled={fpLoading}
                  />
                  {fpError && <div className="forgot-error">⚠️ {fpError}</div>}
                  <button className="forgot-submit" type="submit" disabled={fpLoading}>
                    {fpLoading ? "Sending code…" : "Send Verification Code"}
                  </button>
                </form>
              </>
            )}

            {/* ── STEP 2: Verify OTP ── */}
            {fpStep === FP_STEP.OTP && (
              <>
                <h3>Enter Verification Code</h3>
                <p className="forgot-sub">
                  We sent a 6-digit code to{" "}
                  <strong style={{ color: "#86efac" }}>{fpEmail}</strong>.
                  {" "}It expires in 5 minutes.
                </p>

                <div className="otp-inputs" onPaste={handleFpOtpPaste}>
                  {fpOtpDigits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => (fpOtpRefs.current[i] = el)}
                      className="otp-box"
                      type="text"
                      inputMode="numeric"
                      aria-label={`Reset verification digit ${i + 1}`}
                      autoComplete={i === 0 ? "one-time-code" : "off"}
                      maxLength={1}
                      value={d}
                      onChange={(e) => handleFpOtpChange(i, e.target.value)}
                      onKeyDown={(e) => handleFpOtpKeyDown(i, e)}
                      disabled={fpLoading}
                    />
                  ))}
                </div>

                {fpError && <div className="forgot-error">⚠️ {fpError}</div>}

                <button
                  className="forgot-submit"
                  onClick={handleFpVerifyOtp}
                  disabled={fpLoading}
                >
                  {fpLoading ? "Verifying…" : "Verify Code"}
                </button>

                <div className="otp-resend-row">
                  {fpResendIn > 0 ? (
                    <span className="otp-resend-wait">Resend code in {fpResendIn}s</span>
                  ) : (
                    <button
                      type="button"
                      className="otp-resend-btn"
                      onClick={handleFpResendOtp}
                      disabled={fpLoading}
                    >
                      Resend Code
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  className="fp-back-btn"
                  onClick={() => { setFpStep(FP_STEP.EMAIL); setFpError(""); }}
                  disabled={fpLoading}
                >
                  ← Change Email
                </button>
              </>
            )}

            {/* ── STEP 3: New password ── */}
            {fpStep === FP_STEP.PASSWORD && (
              <>
                <h3>Set New Password</h3>
                <p className="forgot-sub">
                  Choose a strong password for your Sarathi account.
                </p>
                <form onSubmit={handleFpResetPassword} autoComplete="off">
                  <div className="fp-pw-wrap">
                    <input
                      type={fpShowNewPw ? "text" : "password"}
                      placeholder="New password (min. 6 characters)"
                      value={fpNewPassword}
                      onChange={(e) => { setFpNewPassword(e.target.value); setFpError(""); }}
                      autoFocus
                      disabled={fpLoading}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="fp-eye-btn"
                      onClick={() => setFpShowNewPw((p) => !p)}
                      tabIndex={-1}
                      aria-label={fpShowNewPw ? "Hide password" : "Show password"}
                    >
                      {fpShowNewPw ? "🙈" : "👁"}
                    </button>
                  </div>

                  <div className="fp-pw-wrap">
                    <input
                      type={fpShowConfirmPw ? "text" : "password"}
                      placeholder="Confirm new password"
                      value={fpConfirmPassword}
                      onChange={(e) => { setFpConfirmPassword(e.target.value); setFpError(""); }}
                      disabled={fpLoading}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="fp-eye-btn"
                      onClick={() => setFpShowConfirmPw((p) => !p)}
                      tabIndex={-1}
                      aria-label={fpShowConfirmPw ? "Hide password" : "Show password"}
                    >
                      {fpShowConfirmPw ? "🙈" : "👁"}
                    </button>
                  </div>

                  {/* Password strength hints */}
                  {fpNewPassword && (
                    <div className="fp-pw-hints">
                      <span className={fpNewPassword.length >= 6 ? "fp-hint-ok" : "fp-hint-bad"}>
                        {fpNewPassword.length >= 6 ? "✓" : "✗"} At least 6 characters
                      </span>
                      {fpConfirmPassword && (
                        <span className={fpNewPassword === fpConfirmPassword ? "fp-hint-ok" : "fp-hint-bad"}>
                          {fpNewPassword === fpConfirmPassword ? "✓" : "✗"} Passwords match
                        </span>
                      )}
                    </div>
                  )}

                  {fpError && <div className="forgot-error">⚠️ {fpError}</div>}

                  <button className="forgot-submit" type="submit" disabled={fpLoading}>
                    {fpLoading ? "Updating password…" : "Reset Password"}
                  </button>
                </form>
              </>
            )}

            {/* ── STEP 4: Success ── */}
            {fpStep === FP_STEP.SUCCESS && (
              <div className="fp-success-view">
                <div className="fp-success-icon">✅</div>
                <h3>Password Updated!</h3>
                <p className="forgot-sub">
                  Your password has been reset successfully.
                  <br />
                  Redirecting you to login…
                </p>
                <div className="fp-success-bar">
                  <div className="fp-success-bar-fill" />
                </div>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
}

export default AuthPage;
