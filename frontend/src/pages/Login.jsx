import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { googleLoginSuccess } from "../redux/slices/authSlice";
import { useDispatch, useSelector } from "react-redux";
import { mergecart } from "../redux/slices/cartSlice";
import { toast } from "sonner";
import { GoogleLogin, GoogleOAuthProvider } from "@react-oauth/google";
import axios from "axios";
import { FaWhatsapp } from "react-icons/fa";
import OtpInput from "../components/Common/OtpInput";
import useModalFocus from "../hooks/useModalFocus";
import Logo from "../assets/logo1.png";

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

const CONSENT_KEY = "loginConsent";

/* Login, shown over the page the visitor was on (see App.jsx). */
const LoginModal = ({ page, onClose }) => {
  const [otpMobileTouched, setOtpMobileTouched] = useState(false);
  // Ticked unless this visitor unticked it before.
  const [agreed, setAgreed] = useState(() => {
    try { return localStorage.getItem(CONSENT_KEY) !== "0"; } catch { return true; }
  });
  const [consentError, setConsentError] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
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

  // Runs once, when logged in: on to where the visitor was heading, or back to their page.
  const finished = useRef(false);
  useEffect(() => {
    if (!user || finished.current) return;
    finished.current = true;
    const finish = () => {
      if (!redirectParam || [page.pathname, page.pathname + page.search].includes(redirect)) onClose();
      else navigate(redirect, { replace: true });
    };
    if (["admin", "merchantise", "marketing"].includes(user.role)) navigate("/admin");
    else if (user.role === "fulfillment_executive") navigate("/executive");
    else if (cart?.products.length > 0 && guestId) dispatch(mergecart({ guestId, user })).then(finish);
    else finish();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const signIn = (data, message) => {
    saveOtpFlow(null);
    toast.success(message);
    dispatch(googleLoginSuccess({ user: data.user, token: data.token }));
  };

  const setConsent = (value) => {
    setAgreed(value);
    setConsentError(false);
    try { localStorage.setItem(CONSENT_KEY, value ? "1" : "0"); } catch { /* storage unavailable */ }
  };
  const hasConsent = () => {
    if (!agreed) setConsentError(true);
    return agreed;
  };

  const close = () => {
    // A half-finished sign-up would otherwise come back with no way to change the number.
    if (otpStep === "name") saveOtpFlow(null);
    onClose();
  };
  const modalRef = useModalFocus(true, close);

  const handleSendOtp = async () => {
    const d10 = otpMobile.replace(/\D/g, "").slice(-10);
    if (d10.length !== 10) {
      toast.error("Enter a valid 10-digit phone number");
      return;
    }
    if (!hasConsent()) return;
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
          signIn(data, "Login successful!");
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
      signIn(data, "Account created — you're logged in!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to create account");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleGoogle = async (credentialResponse) => {
    try {
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/users/google-login`,
        { credential: credentialResponse.credential }
      );
      signIn(data, "Login successful!");
    } catch (error) {
      console.error(error);
      toast.error(error.response?.data?.message || "Login failed");
    }
  };

  const field = "flex h-11 items-center overflow-hidden rounded-lg border border-gray-300 bg-white focus-within:border-gray-900";
  const input = "h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] outline-none sm:text-[14px]";
  const primary = "flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#38B6F1] text-[14px] font-bold text-black hover:bg-[#25a8e6] disabled:opacity-50";
  const link = "font-semibold text-gray-900 underline underline-offset-2";

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center sm:items-center sm:p-4" style={{ fontFamily: "Inter, 'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <Helmet><title>Login | Raphaaa</title></Helmet>
      <style>{`@keyframes lgFade{from{opacity:0}}@keyframes lgPop{from{opacity:0;transform:translateY(24px)}}@media (prefers-reduced-motion:reduce){.lg-anim{animation:none!important}}`}</style>
      <div aria-hidden onClick={close} className="lg-anim absolute inset-0 bg-black/55 backdrop-blur-[2px]" style={{ animation: "lgFade .25s ease-out" }} />
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-label="Login"
        tabIndex={-1}
        className="lg-anim relative max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white px-6 pt-8 text-gray-900 shadow-2xl outline-none sm:max-w-[360px] sm:rounded-2xl"
        style={{ animation: "lgPop .32s cubic-bezier(.32,.72,0,1)", paddingBottom: "max(24px, env(safe-area-inset-bottom))" }}
      >
        <div className="mb-5 text-center">
          <p className="text-[13px] text-gray-500">Welcome to</p>
          <img src={Logo} alt="Raphaaa" className="mx-auto mt-2 h-14 w-auto" />
        </div>

        <div className="mx-auto max-w-[312px]">
          {otpStep === "mobile" && (
            <>
              <form noValidate onSubmit={(e) => { e.preventDefault(); handleSendOtp(); }}>
                <div className={field}>
                  <span className="flex h-full items-center border-r border-gray-200 px-3 text-[14px] font-semibold">+91</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    aria-label="Mobile number"
                    placeholder="Enter mobile number"
                    maxLength={10}
                    value={otpMobile}
                    onChange={(e) => setOtpMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    onBlur={() => setOtpMobileTouched(true)}
                    className={input}
                  />
                </div>
                {otpMobileTouched && otpMobile.length > 0 && otpMobile.length !== 10 && (
                  <p className="mt-1 text-[12px] text-red-600">Enter a valid 10-digit phone number</p>
                )}
                <button type="submit" disabled={otpLoading || otpMobile.length !== 10} className={`${primary} mt-3`}>
                  {!otpLoading && <FaWhatsapp aria-hidden className="text-[18px]" />}
                  {otpLoading ? "Sending…" : "Send OTP on WhatsApp"}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-[12px] text-gray-500">
                <span className="h-px flex-1 bg-gray-200" />or<span className="h-px flex-1 bg-gray-200" />
              </div>

              <div className="relative h-10">
                <button type="button" tabIndex={agreed ? -1 : 0} onClick={hasConsent} className="flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-gray-300 bg-white text-[14px] font-semibold hover:bg-gray-50">
                  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.4-.2-2H12v3.9h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-7.9z" />
                    <path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.2-1.9-6.1-4.5H2.3v2.8A11 11 0 0 0 12 23z" />
                    <path fill="#FBBC05" d="M5.9 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.3a11 11 0 0 0 0 9.8z" />
                    <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.1 1.6l3.1-3.1A11 11 0 0 0 2.3 7.1l3.6 2.8C6.8 7.3 9.2 5.4 12 5.4z" />
                  </svg>
                  Sign in with Google
                </button>
                {/* Google's own button lies invisibly on top and takes the click once agreed. */}
                <div inert={agreed ? undefined : ""} className="absolute inset-0 overflow-hidden opacity-0">
                  <GoogleLogin onSuccess={handleGoogle} onError={() => toast.error("Login failed")} width={String(Math.min(312, window.innerWidth - 48))} />
                </div>
              </div>

              <div className="mt-4 text-[12px] leading-snug text-gray-600">
                <div className="flex items-start gap-2">
                  <input id="login-consent" type="checkbox" checked={agreed} onChange={(e) => setConsent(e.target.checked)} aria-describedby={consentError ? "login-consent-error" : undefined} className="mt-px h-4 w-4 shrink-0 accent-[#0369A1]" />
                  <p>
                    <label htmlFor="login-consent" className="cursor-pointer">I agree to Raphaaa using my data for login &amp; offers.</label>{" "}
                    <button type="button" aria-expanded={detailsOpen} onClick={() => setDetailsOpen((v) => !v)} className={link}>{detailsOpen ? "Hide details" : "Read details"}</button>
                  </p>
                </div>
                {consentError && <p id="login-consent-error" role="alert" className="mt-1.5 text-red-600">Please tick the box to continue.</p>}
                {detailsOpen && (
                  <p className="mt-2 rounded-lg bg-gray-50 p-2.5">
                    We use your mobile number, name and email to log you in, handle your orders and tell you about offers. See our{" "}
                    <a href="/privacy-policy" target="_blank" rel="noreferrer" className={link}>Privacy Policy</a> and{" "}
                    <a href="/terms" target="_blank" rel="noreferrer" className={link}>Terms of Use</a>.
                  </p>
                )}
              </div>
            </>
          )}

          {otpStep === "otp" && (
            <div className="space-y-3 text-[13px] text-gray-600">
              <p className="text-center">
                OTP sent to <b className="text-gray-900">+91 {otpMobile}</b> on WhatsApp{" "}
                {otpStatus !== "success" && (
                  <button type="button" aria-label="Edit phone number" onClick={() => { setOtpStep("mobile"); setOtpCode(""); setOtpStatus("idle"); setResendIn(0); }} className={link}>Edit</button>
                )}
              </p>
              {otpVerifiedShown ? (
                <div role="status" className="otp-fade-in flex min-h-12 items-center justify-center gap-2.5 rounded-lg border-2 border-green-500 bg-green-50 text-[15px] font-bold text-green-700">
                  <span className="otp-pop flex h-7 w-7 items-center justify-center rounded-full bg-green-500">
                    <svg aria-hidden className="otp-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                  OTP verified
                </div>
              ) : (
                <OtpInput length={6} value={otpCode} onChange={setOtpCode} onComplete={handleVerifyOtp} disabled={otpLoading || otpStatus !== "idle"} status={otpStatus} />
              )}
              {otpStatus !== "success" && (
                <div className="flex justify-between">
                  <span>{otpLoading ? "Verifying…" : "Didn't get the code?"}</span>
                  {resendIn > 0
                    ? <span>Resend OTP in <b className="tabular-nums text-gray-900">0:{String(resendIn).padStart(2, "0")}</b></span>
                    : <button type="button" onClick={handleResendOtp} disabled={resending} className={link}>{resending ? "Sending…" : "Resend OTP"}</button>}
                </div>
              )}
            </div>
          )}

          {otpStep === "name" && (
            <form onSubmit={(e) => { e.preventDefault(); handleCompleteSignup(); }}>
              <p className="mb-3 text-center text-[13px] text-gray-600">Looks like you&apos;re new here! Tell us your name to finish creating your account.</p>
              <div className={field}>
                <input type="text" autoComplete="name" autoFocus aria-label="Your full name" placeholder="Your full name" value={otpName} onChange={(e) => setOtpName(e.target.value)} className={input} />
              </div>
              <button type="submit" disabled={otpLoading} className={`${primary} mt-3`}>{otpLoading ? "Creating account…" : "Continue"}</button>
            </form>
          )}
        </div>

        {/* Last, so that opening the modal focuses the number field and not this button. */}
        <button type="button" onClick={close} aria-label="Close login" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100">
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </div>
  );
};

// The Google Identity script is only loaded once Login actually mounts,
// instead of sitewide on every page (see main.jsx).
const Login = (props) => (
  <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
    <LoginModal {...props} />
  </GoogleOAuthProvider>
);

export default Login;
