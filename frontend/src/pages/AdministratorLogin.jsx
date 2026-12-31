import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import { FiRefreshCcw } from "react-icons/fi";
import Logo from "../assets/logo1.png";
import { loginUser, logout } from "../redux/slices/authSlice";

// Staff sign-in (admin, merchandise, marketing, fulfillment). Reached only by typing
// /administrator — nothing on the site links here.

const STAFF_ROLES = ["admin", "merchantise", "marketing", "fulfillment_executive"];
const homeOf = (role) => (role === "fulfillment_executive" ? "/executive" : "/admin");
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhoneLike = (v) => /^\+?\d[\d\s-]{8,}$/.test(String(v).trim());

const newCaptcha = () => {
  const a = Math.floor(Math.random() * 10) + 1;
  const b = Math.floor(Math.random() * 10) + 1;
  return { a, b, answer: a + b };
};

const AdministratorLogin = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, loading } = useSelector((s) => s.auth);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [requiresCaptcha, setRequiresCaptcha] = useState(false);
  const [captcha, setCaptcha] = useState(newCaptcha);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const canvasRef = useRef(null);

  // Already signed in as staff → straight to the dashboard.
  useEffect(() => {
    if (user && STAFF_ROLES.includes(user.role)) navigate(homeOf(user.role), { replace: true });
  }, [user, navigate]);

  // Ask the server whether this account needs a captcha.
  useEffect(() => {
    const v = identifier.trim().toLowerCase();
    if (!isEmail(v)) {
      setRequiresCaptcha(false);
      return;
    }
    const t = setTimeout(() => {
      axios
        .post(`${import.meta.env.VITE_BACKEND_URL}/api/users/prelogin-role`, { email: v })
        .then(({ data }) => setRequiresCaptcha(Boolean(data?.requiresCaptcha)))
        .catch(() => setRequiresCaptcha(false));
    }, 300);
    return () => clearTimeout(t);
  }, [identifier]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 120, 40);
    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(0, 0, 120, 40);
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = "rgba(17,24,39,0.3)";
      ctx.beginPath();
      ctx.moveTo(Math.random() * 120, Math.random() * 40);
      ctx.lineTo(Math.random() * 120, Math.random() * 40);
      ctx.stroke();
    }
    ctx.font = "700 24px monospace";
    ctx.fillStyle = "#111827";
    ctx.textBaseline = "middle";
    ctx.fillText(`${captcha.a}+${captcha.b}=?`, 8, 21);
  }, [captcha, requiresCaptcha]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const raw = identifier.trim();
    if (!raw || !password) return toast.error("Enter your email/phone and password");
    if (!isEmail(raw.toLowerCase()) && raw.replace(/\D/g, "").length !== 10) {
      return toast.error("Enter a valid email address or 10-digit phone number");
    }
    if (requiresCaptcha && Number(captchaAnswer) !== captcha.answer) {
      setCaptcha(newCaptcha());
      setCaptchaAnswer("");
      return toast.error("Captcha is incorrect");
    }

    const id = isPhoneLike(raw) ? raw.replace(/\D/g, "").slice(-10) : raw.toLowerCase();
    const res = await dispatch(loginUser({ identifier: id, email: id, password, portal: "staff" }));
    if (res.type.endsWith("/fulfilled")) {
      // Belt and braces: never keep a non-staff session from this page.
      if (!STAFF_ROLES.includes(res.payload?.user?.role)) {
        dispatch(logout());
        toast.error("This sign-in is for staff accounts only.");
        return;
      }
      toast.success(`Welcome, ${res.payload.user.name || "back"}`);
      navigate(homeOf(res.payload.user.role), { replace: true });
    }
  };

  const input =
    "w-full h-11 px-3.5 text-sm rounded-lg border border-sky-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#7DD3FC]/60 focus:border-sky-400 transition";

  return (
    <>
      <Helmet>
        <title>Staff Sign In | Raphaaa</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div className="min-h-screen flex items-center justify-center bg-[#D6F1FF] px-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-6">
            <img src={Logo} alt="Raphaaa" className="mx-auto h-9 w-auto mb-4" />
            <h1 className="text-lg font-semibold tracking-tight text-gray-900">Staff Sign In</h1>
            <p className="text-xs text-gray-500 mt-1">Admin, merchandise, marketing and fulfillment team sign in</p>
          </div>

          <form onSubmit={handleSubmit} className="bg-white border border-[#7DD3FC] rounded-2xl shadow-lg shadow-sky-200/50 p-6 space-y-4">
            <div>
              <label htmlFor="staff-id" className="block text-xs font-medium text-gray-700 mb-1.5">
                Email or phone number
              </label>
              <input
                id="staff-id"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                autoComplete="username"
                autoFocus
                className={input}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="staff-pass" className="block text-xs font-medium text-gray-700">
                  Password
                </label>
              </div>
              <div className="relative">
                <input
                  id="staff-pass"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className={`${input} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-400 hover:text-sky-700"
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            {requiresCaptcha && (
              <div className="flex items-center gap-2">
                <canvas
                  ref={canvasRef}
                  width={120}
                  height={40}
                  role="img"
                  aria-label={`Captcha: what is ${captcha.a} plus ${captcha.b}?`}
                  className="rounded-md border border-gray-200"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCaptcha(newCaptcha());
                    setCaptchaAnswer("");
                  }}
                  aria-label="Refresh captcha"
                  className="w-9 h-9 flex items-center justify-center rounded-md bg-[#7DD3FC] text-black hover:bg-sky-400"
                >
                  <FiRefreshCcw />
                </button>
                <input
                  type="number"
                  value={captchaAnswer}
                  onChange={(e) => setCaptchaAnswer(e.target.value)}
                  placeholder="Answer"
                  aria-label="Captcha answer"
                  className={`${input} h-10 flex-1`}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#7DD3FC] hover:bg-sky-400 text-black text-sm font-semibold transition disabled:opacity-60"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="text-center text-[11px] text-sky-800/60 mt-5">Authorised personnel only. Activity is logged.</p>
        </div>
      </div>
    </>
  );
};

export default AdministratorLogin;
