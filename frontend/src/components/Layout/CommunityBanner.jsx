import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";

const API = import.meta.env.VITE_BACKEND_URL;
export const DEFAULT_THEME = { image: "", textColor: "#111111", buttonColor: "#38b6f1", buttonTextColor: "#111111" };

const toWide = (url) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url) ? url.replace("/upload/", "/upload/f_auto,q_auto,c_limit,w_1920/") : url;

/* How the section looks. Sizes follow the width of the section itself, so the admin preview can show the phone version too. */
export const CommunityBannerView = ({ theme, email = "", onEmail, onSubmit, busy = false, preview = false }) => (
  <section className="@container relative w-full overflow-hidden border-y border-gray-200 bg-white" style={{ color: theme.textColor, fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
    {theme.image && <img src={toWide(theme.image)} alt="" className="absolute inset-0 h-full w-full object-cover" />}
    <div className="relative mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 @2xl:flex-row @2xl:items-center @2xl:justify-between @2xl:gap-8 @2xl:px-6 @2xl:py-5 @5xl:px-10">
      <div className="min-w-0">
        <h2 className="text-[19px] font-extrabold leading-tight tracking-tight @2xl:text-[22px]">Join the Raphaaa Community</h2>
        <p className="mt-1 text-[12.5px] @2xl:text-[14px]">Get exclusive offers, new arrivals and early access.</p>
      </div>
      <form onSubmit={onSubmit} inert={preview ? "" : undefined} className="flex h-12 w-full items-center rounded-full border border-gray-300 bg-white p-1 text-[#111111] @2xl:w-[52%] @2xl:max-w-[520px]">
        <label className="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-3.5 pr-2">
          <svg aria-hidden width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className="shrink-0"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3.5 6.5L12 13l8.5-6.5" /></svg>
          <input type="email" required value={email} onChange={onEmail} readOnly={preview} disabled={busy} autoComplete="email" aria-label="Your email address" placeholder="Enter your email address" className="h-full min-w-0 flex-1 bg-transparent text-[16px] !outline-none placeholder:text-[13px] placeholder:text-gray-500 @2xl:text-[14px]" />
        </label>
        <button type="submit" disabled={busy} style={{ background: theme.buttonColor, color: theme.buttonTextColor }} className="h-full shrink-0 rounded-full px-4 text-[13px] font-extrabold transition hover:brightness-95 disabled:opacity-60 @2xl:px-6 @2xl:text-[14px]">
          {busy ? "Please wait…" : <>Subscribe <span aria-hidden>→</span></>}
        </button>
      </form>
    </div>
  </section>
);

/* Newsletter sign-up on the home page. Its background and colors are set in Admin → Website Settings → Add Theme. */
const CommunityBanner = () => {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    axios
      .get(`${API}/api/home-theme/community`)
      .then(({ data }) => { if (alive && data?.textColor) setTheme({ ...DEFAULT_THEME, ...data }); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const subscribe = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await axios.post(`${API}/api/subscribe`, { email: email.trim().toLowerCase() });
      toast.success(data.message || "Subscribed successfully!");
      setEmail("");
    } catch (err) {
      toast.error(err.response?.data?.message || "Subscription failed");
    } finally {
      setBusy(false);
    }
  };

  return <CommunityBannerView theme={theme} email={email} onEmail={(e) => setEmail(e.target.value)} onSubmit={subscribe} busy={busy} />;
};

export default CommunityBanner;
