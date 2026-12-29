import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { googleLoginSuccess } from "../redux/slices/authSlice";
import { useDispatch, useSelector } from "react-redux";
import { mergecart } from "../redux/slices/cartSlice";
import { toast } from "sonner";
import { GoogleLogin } from "@react-oauth/google";
import { jwtDecode } from "jwt-decode";
import axios from "axios";
import { FaWhatsapp } from "react-icons/fa";
import OtpInput from "../components/Common/OtpInput";

const RESEND_SECONDS = 30;

/* Mobile browsers often reload a backgrounded tab (e.g. while the user opens
   WhatsApp to read the OTP). Keep the OTP step in sessionStorage so the user
   lands back on the OTP screen instead of having to request a new code. */
const OTP_FLOW_KEY = "otpLoginFlow";
const OTP_FLOW_TTL = 10 * 60 * 1000; // match the OTP's validity window
const readOtpFlow = () => {
  try {
    const f = JSON.parse(sessionStorage.getItem(OTP_FLOW_KEY) || "null");
    if (!f || !f.mobile || !f.step || Date.now() - Number(f.sentAt || 0) > OTP_FLOW_TTL) return null;
    return f;
  } catch {
    return null;
  }
};
const saveOtpFlow = (f) => {
  try {
    if (f) sessionStorage.setItem(OTP_FLOW_KEY, JSON.stringify(f));
    else sessionStorage.removeItem(OTP_FLOW_KEY);
  } catch { /* storage unavailable */ }
};

const Login = () => {
  const loginMode = "otp";
  const [otpMobileTouched, setOtpMobileTouched] = useState(false);
  const [savedFlow] = useState(readOtpFlow);
  const [otpMobile, setOtpMobile] = useState(savedFlow?.mobile || "");
  const [otpCode, setOtpCode] = useState("");
  const [otpStep, setOtpStep] = useState(savedFlow?.step || "mobile"); // "mobile" | "otp" | "name"
  const [otpName, setOtpName] = useState(savedFlow?.name || "");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpStatus, setOtpStatus] = useState("idle"); // idle | success | error
  const [otpVerifiedShown, setOtpVerifiedShown] = useState(false);
  const [resendIn, setResendIn] = useState(() =>
    savedFlow ? Math.max(0, RESEND_SECONDS - Math.floor((Date.now() - Number(savedFlow.sentAt || 0)) / 1000)) : 0
  );
  const [sentAt, setSentAt] = useState(savedFlow?.sentAt || 0);

  // Persist the in-progress OTP flow (cleared on "mobile" step / login)
  useEffect(() => {
    if (otpStep === "mobile") saveOtpFlow(null);
    else saveOtpFlow({ mobile: otpMobile, step: otpStep, name: otpName, sentAt });
  }, [otpStep, otpMobile, otpName, sentAt]);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, guestId } = useSelector((state) => state.auth);
  const { cart } = useSelector((state) => state.cart);

  const redirectParam = new URLSearchParams(location.search).get("redirect");
  const redirect =
    redirectParam && redirectParam.startsWith("/") ? redirectParam : "/";

  useEffect(() => {
    if (user) {
      if (!sessionStorage.getItem("loginToastShown")) {
        sessionStorage.setItem("loginToastShown", "1");
        toast.success("Login successful!");
      }

      if (["admin", "merchantise", "marketing"].includes(user.role)) {
        navigate("/admin");
        return;
      }
      if (cart?.products.length > 0 && guestId) {
        dispatch(mergecart({ guestId, user })).then(() => {
          navigate(redirect, { replace: true });
        });
      } else {
        navigate(redirect, { replace: true });
      }
    }
  }, [user, guestId, cart, navigate, redirect, dispatch]);

  useEffect(() => {
    sessionStorage.removeItem("loginToastShown");
  }, []);


  const handleSendOtp = async () => {
    const d10 = otpMobile.replace(/\D/g, "").slice(-10);
    if (d10.length !== 10) {
      toast.error("Enter a valid 10-digit phone number");
      return;
    }
    setOtpLoading(true);
    try {
      await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/otp/send`,
        { mobile: d10 }
      );
      toast.success("OTP sent to your WhatsApp");
      setOtpCode("");
      setOtpStatus("idle");
      setResendIn(RESEND_SECONDS);
      setSentAt(Date.now());
      setOtpStep("otp");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to send OTP");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtp = async (codeArg) => {
    const code = typeof codeArg === "string" ? codeArg : otpCode;
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the 6-digit OTP");
      return;
    }
    if (otpLoading || otpStatus === "success") return;
    setOtpLoading(true);
    setOtpStatus("idle");
    try {
      const d10 = otpMobile.replace(/\D/g, "").slice(-10);
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/otp/verify`,
        { mobile: d10, otp: code }
      );
      // 1) boxes turn green, 2) swap to "OTP verified ✓", 3) continue
      setOtpStatus("success");
      setOtpLoading(false);
      setTimeout(() => setOtpVerifiedShown(true), 600);
      setTimeout(() => {
        if (data.isNewUser) {
          setOtpStep("name");
        } else {
          saveOtpFlow(null);
      dispatch(googleLoginSuccess({ user: data.user, token: data.token }));
          toast.success("Login successful!");
          navigate(redirect, { replace: true });
        }
      }, 1600);
    } catch (error) {
      setOtpLoading(false);
      setOtpStatus("error");
      toast.error(error.response?.data?.message || "Incorrect or expired OTP");
      setTimeout(() => {
        setOtpCode("");
        setOtpStatus("idle");
      }, 700);
    }
  };

  const handleResendOtp = async () => {
    if (resendIn > 0 || resending) return;
    setResending(true);
    try {
      const d10 = otpMobile.replace(/\D/g, "").slice(-10);
      await axios.post(`${import.meta.env.VITE_BACKEND_URL}/api/users/otp/send`, { mobile: d10 });
      toast.success("New OTP sent to your WhatsApp");
      setOtpCode("");
      setOtpStatus("idle");
      setResendIn(RESEND_SECONDS);
      setSentAt(Date.now());
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to resend OTP");
    } finally {
      setResending(false);
    }
  };

  const handleCompleteSignup = async () => {
    if (!otpName.trim()) {
      toast.error("Enter your name");
      return;
    }
    setOtpLoading(true);
    try {
      const d10 = otpMobile.replace(/\D/g, "").slice(-10);
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/otp/complete-signup`,
        { mobile: d10, name: otpName.trim() }
      );
      saveOtpFlow(null);
      dispatch(googleLoginSuccess({ user: data.user, token: data.token }));
      toast.success("Account created — you're logged in!");
      navigate(redirect, { replace: true });
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to create account");
    } finally {
      setOtpLoading(false);
    }
  };

  // ---- NEW DESIGN FOLLOWS ----
  return (
    <>
    <Helmet>
      <title>Login | Raphaaa</title>
    </Helmet>
    <div className="flex h-[80vh]" style={{ fontFamily: "Manrope, sans-serif", background: "#F6F1EA" }}>
      <div
        className="w-full md:w-full flex flex-col justify-center items-center p-6 sm:p-12"
        style={{ background: "#D6F1FF" }}
      >
        <form
          onSubmit={(e) => e.preventDefault()}
          className="w-full max-w-md p-8"
          style={{
            background: "transparent",
            display: "flex",
            flexDirection: "column",
            gap: 24,
          }}
        >
          {/* Header */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h1
              style={{
                margin: 0,
                fontFamily: "Fraunces, serif",
                fontSize: 40,
                fontWeight: 600,
                color: "#000000",
                opacity: 1,
                textAlign: "center",
              }}
            >
              Welcome Back
            </h1>
            <p style={{ margin: 0, fontSize: 15, color: "#5F574F", textAlign: "center" }}>
              Log in or create an account with your phone number.
            </p>
          </div>

          {/* OTP MODE (default) */}
          {loginMode === "otp" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {otpStep === "mobile" && (
                <>
                  {/* <label
                    htmlFor="phone"
                    style={{ fontSize: 13, fontWeight: 600, color: "#3A342E" }}
                  >
                    Phone number
                  </label> */}
                  <div
                    style={{
                      display: "flex",
                      height: 52,
                      border: "1px solid #7DD3FC",
                      borderRadius: 12,
                      background: "#FFFFFF",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        padding: "0 16px",
                        borderRight: "1px solid #E6DDD2",
                        fontSize: 15,
                        fontWeight: 600,
                        color: "#3A342E",
                      }}
                    >
                      +91
                    </div>
                    <input
                      id="phone"
                      type="tel"
                      placeholder="10-digit mobile number"
                      value={otpMobile}
                      onChange={(e) =>
                        setOtpMobile(e.target.value.replace(/\D/g, "").slice(0, 10))
                      }
                      onBlur={() => setOtpMobileTouched(true)}
                      inputMode="numeric"
                      maxLength={10}
                      style={{
                        flexGrow: 1,
                        border: 0,
                        outline: "none",
                        padding: "0 16px",
                        fontFamily: "Manrope, sans-serif",
                        fontSize: 15,
                        background: "transparent",
                      }}
                    />
                  </div>
                  {otpMobileTouched && otpMobile.length > 0 && otpMobile.length !== 10 && (
                    <p style={{ margin: 0, fontSize: 12, color: "#ef4444" }}>
                      Enter a valid 10-digit phone number
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={otpLoading || otpMobile.length !== 10}
                    style={{
                      height: 52,
                      border: 0,
                      borderRadius: 12,
                      color: "#000000",
                      fontFamily: "Manrope, sans-serif",
                      fontSize: 15,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 10,
                      cursor: "pointer",
                      background: "#7DD3FC",
                      opacity: 1,
                    }}
                  >
                    {!otpLoading && <FaWhatsapp style={{ fontSize: 20, color: "#000000" }} />}
                    {otpLoading ? "Sending..." : "Send OTP on WhatsApp"}
                  </button>
                </>
              )}

              {otpStep === "otp" && (
                <>
                  <p className="flex items-center flex-wrap gap-x-2" style={{ margin: 0, fontSize: 14, color: "#5F574F" }}>
                    <span>
                      OTP sent to <span style={{ fontWeight: 600 }}>{otpMobile}</span> on WhatsApp
                    </span>
                    {otpStatus !== "success" && (
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStep("mobile");
                          setOtpCode("");
                          setOtpStatus("idle");
                          setResendIn(0);
                        }}
                        aria-label="Edit phone number"
                        title="Edit phone number"
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-sky-50"
                        style={{ border: 0, background: "transparent", cursor: "pointer", color: "#0284c7", fontWeight: 700, fontSize: 13, fontFamily: "Manrope, sans-serif" }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                        </svg>
                        Edit
                      </button>
                    )}
                  </p>
                  {otpVerifiedShown ? (
                    <div
                      className="otp-fade-in flex items-center justify-center gap-3 rounded-xl border-2 border-green-500 bg-green-50"
                      style={{ minHeight: 56 }}
                      role="status"
                    >
                      <span className="otp-pop flex items-center justify-center w-8 h-8 rounded-full bg-green-500">
                        <svg className="otp-check" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5l4.5 4.5L19 7.5" />
                        </svg>
                      </span>
                      <span style={{ fontFamily: "Manrope, sans-serif", fontSize: 16, fontWeight: 700, color: "#15803d" }}>
                        OTP verified
                      </span>
                    </div>
                  ) : (
                    <OtpInput
                      length={6}
                      value={otpCode}
                      onChange={setOtpCode}
                      onComplete={handleVerifyOtp}
                      disabled={otpLoading || otpStatus !== "idle"}
                      status={otpStatus}
                    />
                  )}

                  {/* Status / resend row */}
                  {otpStatus !== "success" && (
                    <div
                      className="flex items-center justify-between"
                      style={{ fontFamily: "Manrope, sans-serif", fontSize: 13, minHeight: 20 }}
                    >
                      <span style={{ color: otpLoading ? "#0284c7" : "#8A8178" }}>
                        {otpLoading ? "Verifying…" : "Didn't get the code?"}
                      </span>
                      {resendIn > 0 ? (
                        <span style={{ color: "#8A8178" }}>
                          Resend OTP in{" "}
                          <span style={{ fontWeight: 700, color: "#3a342e", fontVariantNumeric: "tabular-nums" }}>
                            0:{String(resendIn).padStart(2, "0")}
                          </span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={resending}
                          style={{ background: "none", border: 0, padding: 0, cursor: "pointer", fontWeight: 700, color: "#0284c7", fontFamily: "inherit", fontSize: 13 }}
                        >
                          {resending ? "Sending…" : "Resend OTP"}
                        </button>
                      )}
                    </div>
                  )}

                </>
              )}

              {otpStep === "name" && (
                <>
                  <p style={{ margin: 0, fontSize: 14, color: "#5F574F" }}>
                    Looks like you're new here! Tell us your name to finish creating your account.
                  </p>
                  <div
                    style={{
                      display: "flex",
                      height: 52,
                      border: "1px solid #7DD3FC",
                      borderRadius: 12,
                      background: "#FFFFFF",
                      overflow: "hidden",
                    }}
                  >
                    <input
                      type="text"
                      value={otpName}
                      onChange={(e) => setOtpName(e.target.value)}
                      placeholder="Your full name"
                      autoFocus
                      style={{
                        flexGrow: 1,
                        border: 0,
                        outline: "none",
                        padding: "0 16px",
                        fontFamily: "Manrope, sans-serif",
                        fontSize: 15,
                        background: "transparent",
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteSignup}
                    disabled={otpLoading}
                    style={{
                      height: 52,
                      border: 0,
                      borderRadius: 12,
                      color: "#3a342e",
                      fontFamily: "Manrope, sans-serif",
                      fontSize: 15,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 10,
                      cursor: "pointer",
                      background: "#7DD3FC",
                      opacity: otpLoading ? 0.6 : 1,
                    }}
                  >
                    {otpLoading ? "Creating account..." : "Continue"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Divider */}
          <div style={{ display: "flex", alignItems: "center", gap: 16, color: "#8C8278", fontSize: 13 }}>
            <div style={{ flexGrow: 1, height: 1, background: "#7dd3fc" }} />
            <span>or</span>
            <div style={{ flexGrow: 1, height: 1, background: "#7dd3fc" }} />
          </div>

          {/* Social Buttons */}
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ position: "relative", flexGrow: 1, height: 52 }}>
              <button
                type="button"
                tabIndex={-1}
                style={{
                  width: "100%",
                  height: 52,
                  border: "1px solid #7dd3fc",
                  borderRadius: 12,
                  background: "#FFFFFF",
                  fontFamily: "Manrope, sans-serif",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#1C1A17",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  cursor: "pointer",
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.4-.2-2H12v3.9h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-7.9z" />
                  <path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.2-1.9-6.1-4.5H2.3v2.8A11 11 0 0 0 12 23z" />
                  <path fill="#FBBC05" d="M5.9 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.3a11 11 0 0 0 0 9.8z" />
                  <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.1 1.6l3.1-3.1A11 11 0 0 0 2.3 7.1l3.6 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
                </svg>
                Google
              </button>
              {/* Real GoogleLogin rendered transparently on top so clicks on the
                  styled button above actually trigger Google's OAuth flow */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  opacity: 0,
                  overflow: "hidden",
                }}
              >
                <GoogleLogin
                  onSuccess={async (credentialResponse) => {
                    try {
                      const decoded = jwtDecode(credentialResponse.credential);
                      const { name, email, picture } = decoded;

                      const { data } = await axios.post(
                        `${import.meta.env.VITE_BACKEND_URL}/api/users/google-login`,
                        { name, email, photo: picture }
                      );

                      saveOtpFlow(null);
      dispatch(googleLoginSuccess({ user: data.user, token: data.token }));
                      navigate(redirect, { replace: true });
                    } catch (error) {
                      console.error(error);
                      toast.error(error.response?.data?.message || "Login failed");
                    }
                  }}
                  onError={() => toast.error("Login failed")}
                  width="300"
                />
              </div>
            </div>
          </div>

          {/* Terms */}
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: "#6E645B", textAlign: "center" }}>
            By continuing you agree to Raphaaa's <a href="/terms" style={{ color: "#1C1A17" }}>Terms of Use</a> and <a href="/privacy-policy" style={{ color: "#1C1A17" }}>Privacy Policy</a>.
          </p>
        </form>
      </div>
    </div>
    </>
  );
};

export default Login;
