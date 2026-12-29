import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { FaDesktop, FaImage, FaMobileAlt } from "react-icons/fa";
import { CommunityBannerView, DEFAULT_THEME } from "../components/Layout/CommunityBanner";
import { ThemeBarView } from "../components/Layout/ThemeBar";

const URL_PATH = `${import.meta.env.VITE_BACKEND_URL}/api/home-theme/community`;
const authH = () => ({ Authorization: `Bearer ${localStorage.getItem("userToken")}` });
const MAX_SIZE = 10 * 1024 * 1024;
const SWATCHES = ["#111111", "#ffffff", "#38b6f1", "#7a0c14", "#0b2e59", "#f5c542"];
const COLORS = [
  { name: "textColor", label: "Text color", hint: "Top bar and community section" },
  { name: "buttonColor", label: "Button color", hint: "Subscribe button and coupon code" },
  { name: "buttonTextColor", label: "Button text color", hint: "Text on the button and the code" },
];
const TEXTS = [
  { name: "barTitle", label: "Title", hint: "e.g. New Year Special" },
  { name: "barOffer", label: "Offer text", hint: "e.g. Flat 10% OFF on your first order" },
  { name: "barCode", label: "Coupon code", hint: "e.g. WELCOME10" },
  { name: "barShipping", label: "Right side: shipping", hint: "e.g. Free Shipping on all orders" },
  { name: "barPayment", label: "Right side: payment", hint: "e.g. 100% Secure Payment" },
];
const barOf = (theme) => ({ barEnabled: theme.barEnabled, ...Object.fromEntries(TEXTS.map(({ name }) => [name, theme[name]])) });
const colorsOf = (theme) => Object.fromEntries(COLORS.map(({ name }) => [name, theme[name] || DEFAULT_THEME[name]]));
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);
const card = "rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5";
const plain = "rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-gray-50 disabled:opacity-40";

const ColorField = ({ label, hint, value, fallback, onChange }) => (
  <div>
    <h3 className="text-[13px] font-bold text-gray-800">{label} <span className="ml-1 text-xs font-normal text-gray-500">{hint}</span></h3>
    <div className="mt-2 flex flex-wrap items-center gap-2.5">
      <input type="color" aria-label={`Pick: ${label}`} value={isColor(value) ? value : fallback} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 cursor-pointer rounded-lg border border-gray-300 bg-white p-1" />
      <input type="text" aria-label={`Code: ${label}`} value={value} maxLength={7} spellCheck={false} onChange={(e) => onChange(e.target.value.trim())} className={`h-10 w-24 rounded-lg border px-3 text-sm uppercase outline-none ${isColor(value) ? "border-gray-300 focus:border-sky-500" : "border-red-400"}`} />
      {SWATCHES.map((c) => (
        <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value.toLowerCase() === c} onClick={() => onChange(c)} className={`h-7 w-7 rounded-full border border-gray-300 ${value.toLowerCase() === c ? "ring-2 ring-sky-500 ring-offset-2" : ""}`} style={{ background: c }} />
      ))}
    </div>
    {!isColor(value) && <p role="alert" className="mt-2 text-xs text-red-600">Use a code like #111111.</p>}
  </div>
);

/* Admin → Website Settings → Add Theme: the bar above the navbar and "Join the Raphaaa Community" on the home page. */
export default function AdminTheme() {
  const [saved, setSaved] = useState(null); // null while loading
  const [failed, setFailed] = useState(false);
  const [image, setImage] = useState(""); // what the preview shows
  const [file, setFile] = useState(null);
  const [colors, setColors] = useState(colorsOf(DEFAULT_THEME));
  const [bar, setBar] = useState({});
  const [codeLive, setCodeLive] = useState(true);
  const [phone, setPhone] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const show = (theme) => {
    setSaved(theme);
    setImage(theme.image);
    setColors(colorsOf(theme));
    setBar(barOf(theme));
    setFile(null);
  };

  useEffect(() => {
    axios.get(URL_PATH).then(({ data }) => show(data)).catch(() => setFailed(true));
  }, []);
  // Is the typed coupon code usable today?
  const code = (bar.barCode || "").trim();
  useEffect(() => {
    if (!code) { setCodeLive(true); return; }
    let alive = true;
    const timer = setTimeout(() => {
      axios
        .post(`${import.meta.env.VITE_BACKEND_URL}/api/offers/validate`, { code })
        .then(({ data }) => { if (alive) setCodeLive(Boolean(data.valid)); })
        .catch((err) => { if (alive && err.response?.status === 404) setCodeLive(false); });
    }, 400);
    return () => { alive = false; clearTimeout(timer); };
  }, [code]);
  // Free the picture chosen from the computer once it is no longer shown.
  useEffect(() => () => { if (image.startsWith("blob:")) URL.revokeObjectURL(image); }, [image]);

  const choose = (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(picked.type)) return toast.error("Please choose a JPG, PNG or WebP image");
    if (picked.size > MAX_SIZE) return toast.error("Image must be smaller than 10MB");
    setFile(picked);
    setImage(URL.createObjectURL(picked));
  };
  const removeImage = () => { setFile(null); setImage(""); };

  const validColors = COLORS.every(({ name }) => isColor(colors[name]));
  const changed = saved && (image !== saved.image || JSON.stringify(bar) !== JSON.stringify(barOf(saved)) || COLORS.some(({ name }) => colors[name].toLowerCase() !== colorsOf(saved)[name]));

  const save = async () => {
    setSaving(true);
    try {
      const body = new FormData();
      COLORS.forEach(({ name }) => body.append(name, colors[name]));
      Object.entries(bar).forEach(([name, value]) => body.append(name, value));
      if (file) body.append("image", file);
      else if (!image) body.append("removeImage", "true");
      const { data } = await axios.put(URL_PATH, body, { headers: authH() });
      show(data);
      toast.success("Theme saved. It is live on the website.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Theme could not be saved");
    } finally {
      setSaving(false);
    }
  };

  if (failed) return <p role="alert" className="p-8 text-center text-sm text-gray-600">The theme could not be loaded. Please refresh the page.</p>;
  if (!saved) return <p role="status" className="p-8 text-center text-sm text-gray-500">Loading…</p>;

  const preview = { image, ...bar, barCode: code.toUpperCase(), barCodeLive: codeLive, ...Object.fromEntries(COLORS.map(({ name }) => [name, isColor(colors[name]) ? colors[name] : colorsOf(saved)[name]])) };

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <div>
        <h1 className="text-xl font-extrabold text-gray-800">Add Theme</h1>
        <p className="mt-1 text-xs text-gray-500">The bar above the navbar and the “Join the Raphaaa Community” section share the same background and colors</p>
      </div>

      <section className={card}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-gray-800">Preview{changed && <span className="ml-2 font-semibold text-amber-600">Not saved yet</span>}</h2>
          <div className="flex gap-1.5" role="group" aria-label="Preview size">
            {[[false, "Desktop", FaDesktop], [true, "Phone", FaMobileAlt]].map(([value, label, Icon]) => (
              <button key={label} type="button" aria-pressed={phone === value} onClick={() => setPhone(value)} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${phone === value ? "bg-sky-100 text-sky-800" : "text-gray-500 hover:bg-gray-100"}`}>
                <Icon aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className={phone ? "mx-auto w-[360px] max-w-full" : "min-w-[720px]"}>
            <p className="mb-1.5 text-xs font-semibold text-gray-500">Bar above the navbar{!bar.barEnabled && " (hidden)"}</p>
            {bar.barEnabled && <ThemeBarView preview theme={preview} />}
            <p className="mb-1.5 mt-4 text-xs font-semibold text-gray-500">Community section</p>
            <CommunityBannerView preview theme={preview} />
          </div>
        </div>
      </section>

      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-gray-800">Top bar text</h2>
            <p className="mt-1 text-xs text-gray-500">Leave a box empty to hide that part. Phones show only the offer and the code.</p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-gray-700">
            <input type="checkbox" checked={Boolean(bar.barEnabled)} onChange={(e) => setBar((b) => ({ ...b, barEnabled: e.target.checked }))} className="h-4 w-4 accent-sky-600" /> Show the top bar
          </label>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEXTS.map(({ name, label, hint }) => (
            <label key={name} className="block text-[13px] font-bold text-gray-800">{label}
              <input type="text" value={bar[name]} maxLength={60} placeholder={hint} onChange={(e) => setBar((b) => ({ ...b, [name]: e.target.value }))} className={`mt-1.5 h-10 w-full rounded-lg border border-gray-300 px-3 text-sm font-normal outline-none placeholder:text-gray-400 focus:border-sky-500 ${name === "barCode" ? "uppercase placeholder:normal-case" : ""}`} />
            </label>
          ))}
        </div>
        {!codeLive && <p role="alert" className="mt-3 text-xs font-semibold text-red-600">The code {code.toUpperCase()} is not active, so the offer text and the code are hidden from customers. Create or activate it under Coupons first.</p>}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-sm font-extrabold text-gray-800">Background image</h2>
          <p className="mt-1 text-xs text-gray-500">A wide image works best, about 1920 × 200px. The edges are cut off on phones. JPG, PNG or WebP, up to 10MB. Without an image the background is white.</p>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="hidden" />
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button type="button" onClick={() => fileRef.current.click()} className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-bold text-sky-700 transition hover:bg-sky-100">
              <FaImage aria-hidden /> {image ? "Change image" : "Upload image"}
            </button>
            {image && <button type="button" onClick={removeImage} className={plain}>Remove image</button>}
          </div>
        </section>

        <section className={card}>
          <h2 className="text-sm font-extrabold text-gray-800">Colors</h2>
          <p className="mt-1 text-xs text-gray-500">Choose colors that are easy to read.</p>
          <div className="mt-4 space-y-5">
            {COLORS.map(({ name, label, hint }) => (
              <ColorField key={name} label={label} hint={hint} value={colors[name]} fallback={colorsOf(saved)[name]} onChange={(value) => setColors((c) => ({ ...c, [name]: value }))} />
            ))}
          </div>
        </section>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" disabled={saving} onClick={() => { removeImage(); setColors(colorsOf(DEFAULT_THEME)); }} className={plain}>Use default (white)</button>
        <button type="button" disabled={saving || !changed} onClick={() => show(saved)} className={plain}>Undo changes</button>
        <button type="button" disabled={saving || !changed || !validColors} onClick={save} className="rounded-xl bg-sky-600 px-7 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500">{saving ? "Saving…" : "Save settings"}</button>
      </div>
    </div>
  );
}
