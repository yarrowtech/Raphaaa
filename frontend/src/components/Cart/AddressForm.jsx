import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { FaHome, FaBriefcase, FaMapMarkerAlt } from "react-icons/fa";
import { FaLocationCrosshairs } from "react-icons/fa6";
import { HiCheckCircle, HiTrash } from "react-icons/hi2";
import axios from "axios";
import { useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";

/* ── Indian states for Shiprocket ── */
const INDIA_STATES = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh",
  "Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka",
  "Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram",
  "Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu",
  "Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal",
  "Andaman and Nicobar Islands","Chandigarh","Dadra and Nagar Haveli and Daman and Diu",
  "Delhi","Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry",
];

/* ── Validation rules ── */
const NAME_RE = /^[A-Za-z\u0900-\u097F][A-Za-z\u0900-\u097F .'-]*$/;
const validateAddress = (f) => {
  const e = {};
  const t = (v) => String(v || "").trim();
  if (!t(f.firstName)) e.firstName = "First name is required";
  else if (t(f.firstName).length < 2) e.firstName = "Enter at least 2 letters";
  else if (t(f.firstName).length > 40) e.firstName = "Max 40 characters";
  else if (!NAME_RE.test(t(f.firstName))) e.firstName = "Use letters only";
  if (t(f.lastName) && !NAME_RE.test(t(f.lastName))) e.lastName = "Use letters only";
  else if (t(f.lastName).length > 40) e.lastName = "Max 40 characters";
  if (!t(f.phone)) e.phone = "Mobile number is required";
  else if (!/^[6-9]\d{9}$/.test(t(f.phone))) e.phone = "Enter a valid 10-digit mobile number starting with 6–9";
  if (!t(f.address)) e.address = "Street address is required";
  else if (t(f.address).length < 5) e.address = "Add house / flat no. and street (min 5 characters)";
  else if (t(f.address).length > 150) e.address = "Max 150 characters";
  if (t(f.landmark).length > 80) e.landmark = "Max 80 characters";
  if (f.country === "India" || !f.country) {
    if (!t(f.postalCode)) e.postalCode = "PIN code is required";
    else if (!/^[1-9]\d{5}$/.test(t(f.postalCode))) e.postalCode = "Enter a valid 6-digit PIN code";
  } else if (!t(f.postalCode)) e.postalCode = "Postal code is required";
  if (!t(f.city)) e.city = "City is required";
  else if (!/^[A-Za-z\u0900-\u097F .'-]{2,}$/.test(t(f.city))) e.city = "Enter a valid city name";
  if (!t(f.state)) e.state = "Please select a state";
  if (!t(f.country)) e.country = "Country is required";
  return e;
};
const FIELD_ORDER = ["firstName", "lastName", "phone", "address", "landmark", "postalCode", "city", "state", "country"];

const EMPTY_ADDRESS = {
  firstName: "", lastName: "", phone: "",
  address: "", landmark: "",
  city: "", state: "", postalCode: "",
  country: "India", addressType: "Home",
};

const baseInputCls = "w-full px-3.5 py-2.5 border border-gray-200 bg-gray-50 rounded-xl text-sm text-gray-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-sky-400 transition placeholder-gray-400";
const baseLabelCls = "block text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1.5";

/* "page" variant: modern full-screen layout (mobile Add New Address page)
   with the two actions fixed at the bottom. */
const pageInputCls = "w-full h-12 px-4 border border-gray-300 bg-white rounded-xl text-[15px] text-gray-900 focus:outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100 transition placeholder-gray-400";
const pageLabelCls = "block text-[13px] font-semibold text-gray-700 mb-1.5";

const AddressForm = ({ showSavedList = true, initialEditIndex = null, initialEditAddress = null, onSaved, variant = "default" }) => {
  const isPage = variant === "page";
  const inputCls = isPage ? pageInputCls : baseInputCls;
  const labelCls = isPage ? pageLabelCls : baseLabelCls;
  const { user } = useSelector((s) => s.auth);
  const navigate  = useNavigate();
  const location = useLocation();
  const authHeaders = () => {
    const token = localStorage.getItem("userToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const [addresses, setAddresses]   = useState([]);
  const [form,      setForm]        = useState(EMPTY_ADDRESS);
  const [locating,  setLocating]    = useState(false);
  const [saving,    setSaving]      = useState(false);
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);

  const mapAddressToForm = (addr) => ({
    firstName: addr?.firstName || "",
    lastName: addr?.lastName || "",
    phone: String(addr?.phone || ""),
    address: addr?.address || "",
    landmark: addr?.landmark || "",
    city: addr?.city || "",
    state: addr?.state || "",
    postalCode: addr?.postalCode || "",
    country: addr?.country || "India",
    addressType: addr?.addressType || "Home",
  });

  useEffect(() => {
    if (!user) {
      const redirect = encodeURIComponent(location.pathname || "/checkout");
      navigate(`/login?redirect=${redirect}`);
    }
  }, [user, navigate, location.pathname]);

  /* ── fetch saved addresses ── */
  useEffect(() => {
    if (!user) return;
    if (!localStorage.getItem("userToken")) return;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/user/addresses`,
      { headers: authHeaders() })
      .then(({ data }) => setAddresses(data))
      .catch(console.error);
  }, [user]);

  useEffect(() => {
    if (initialEditIndex === null || !initialEditAddress) return;
    setForm(mapAddressToForm(initialEditAddress));
    setEditingIndex(initialEditIndex);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [initialEditIndex, initialEditAddress]);

  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [pinError, setPinError] = useState("");
  const allErrors = { ...validateAddress(form), ...(pinError ? { postalCode: pinError } : {}) };
  const showErr = (k) => (submitted || touched[k]) && allErrors[k];
  const errCls = (k) => (showErr(k) ? " !border-red-500 focus:!ring-red-100 bg-red-50/40" : "");
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));
  const FieldError = ({ k }) =>
    showErr(k) ? (
      <p id={`err-${k}`} role="alert" className="mt-1 flex items-center gap-1 text-[12px] font-medium text-red-600">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2zm0-4h-2V7h2z" /></svg>
        {allErrors[k]}
      </p>
    ) : null;

  const upd = (field, val) => setForm((p) => ({ ...p, [field]: val }));

  /* ── Auto-fill city/state from pincode (India only) ── */
  const handlePincodeChange = async (e) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 6);
    upd("postalCode", val);
    setPinError("");
    if (val.length === 6 && form.country === "India") {
      setPincodeLoading(true);
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${val}`);
        const [result] = await res.json();
        if (result.Status === "Success" && result.PostOffice?.length > 0) {
          const po = result.PostOffice[0];
          setForm((p) => ({
            ...p, postalCode: val,
            city: po.District || p.city,
            state: po.State   || p.state,
          }));
          toast.success("City & State auto-filled from pincode!");
        } else if (result?.Status === "Error") {
          setPinError("This PIN code doesn't exist. Please check it");
          setTouched((t) => ({ ...t, postalCode: true }));
        }
      } catch { /* silent: network issue shouldn't block saving */ }
      finally { setPincodeLoading(false); }
    }
  };

  /* ── GPS auto-fill ── */
  const handleGPS = () => {
    if (!navigator.geolocation) return toast.error("Geolocation not supported");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords: { latitude, longitude } }) => {
        try {
          const res  = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
          const data = await res.json();
          const a    = data.address || {};
          setForm((p) => ({
            ...p,
            address:    a.road || a.neighbourhood || a.suburb || a.display_name || p.address,
            city:       a.city || a.town || a.village || p.city,
            state:      a.state || p.state,
            postalCode: a.postcode || p.postalCode,
            country:    a.country || p.country,
          }));
          toast.success("Address auto-filled from your location!");
        } catch { toast.error("Could not fetch address from location."); }
        finally { setLocating(false); }
      },
      (err) => {
        toast.error(err.code === 1 ? "Location permission denied." : "Could not get location.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    const errs = { ...validateAddress(form), ...(pinError ? { postalCode: pinError } : {}) };
    const first = FIELD_ORDER.find((k) => errs[k]);
    if (first) {
      toast.error(errs[first]);
      const el = document.querySelector(`[data-field="${first}"]`);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus({ preventScroll: true }); }
      return;
    }
    if (pincodeLoading) return toast.info("Checking PIN code… please try again in a moment");
    setSaving(true);
    try {
      let data;
      if (editingIndex !== null) {
        const putRes = await axios.put(
          `${import.meta.env.VITE_BACKEND_URL}/api/user/addresses/${editingIndex}`,
          form,
          { headers: authHeaders() }
        );
        data = putRes.data;
      } else {
        const postRes = await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/user/addresses`,
          form,
          { headers: authHeaders() }
        );
        data = postRes.data;
      }
      setAddresses(data.addresses);
      window.dispatchEvent(new CustomEvent("address:list-updated", { detail: data.addresses || data }));
      toast.success(editingIndex !== null ? "Address updated!" : "Address saved!");
      setForm(EMPTY_ADDRESS);
      setEditingIndex(null);
      setTouched({});
      setSubmitted(false);
      setPinError("");
      if (typeof onSaved === "function") onSaved(data.addresses || []);
    } catch { toast.error("Failed to save address."); }
    finally { setSaving(false); }
  };

  /* ── Delete ── */
  const handleDelete = async (index) => {
    if (!window.confirm("Delete this address?")) return;
    try {
      const { data } = await axios.delete(
        `${import.meta.env.VITE_BACKEND_URL}/api/user/addresses/${index}`,
        { headers: authHeaders() }
      );
      setAddresses(data.addresses);
      window.dispatchEvent(new CustomEvent("address:list-updated", { detail: data.addresses || data }));
      toast.success("Address removed.");
    } catch { toast.error("Failed to delete."); }
  };

  const handleEdit = (index) => {
    const addr = addresses[index];
    if (!addr) return;
    setForm(mapAddressToForm(addr));
    setEditingIndex(index);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const typeIcon = { Home: <FaHome />, Work: <FaBriefcase />, Other: <FaMapMarkerAlt /> };

  return (
    <div className="space-y-6">
      {/* ── Form ── */}
      <form noValidate onSubmit={handleSubmit} className={isPage ? "flex flex-col gap-4 pb-24" : "space-y-4"}>

        {isPage && (
          <div className="order-first -mx-4 -mt-4 mb-1 px-4 py-4 bg-linear-to-r from-sky-50 to-indigo-50">
            <p className="text-[15px] font-bold text-gray-900">Where should we deliver?</p>
            <p className="text-[13px] text-gray-600">Tip: use your current location to fill this in faster.</p>
          </div>
        )}

        {/* Address type toggle */}
        <div className={isPage ? "order-last pt-1" : ""}>
          <label className={labelCls}>{isPage ? "Save address as" : "Address Type"}</label>
          <div className="flex gap-2">
            {["Home", "Work", "Other"].map((t) => (
              <button key={t} type="button"
                onClick={() => upd("addressType", t)}
                className={isPage
                  ? `flex items-center gap-1.5 h-10 px-4 rounded-full border text-[13px] font-semibold transition-all ${form.addressType === t ? "border-sky-700 bg-sky-700 text-white" : "border-gray-300 text-gray-700 bg-white"}`
                  : `flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all
                  ${form.addressType === t
                    ? "border-sky-500 bg-sky-50 text-sky-700"
                    : "border-gray-200 text-gray-500 hover:border-gray-300 hover:bg-gray-50"
                  }`}
              >
                {typeIcon[t]} {isPage && t === "Work" ? "Office" : t}
              </button>
            ))}
          </div>
        </div>

        {/* Name row */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
            <input type="text" value={form.firstName} required data-field="firstName" autoComplete="given-name" maxLength={40}
              onChange={(e) => upd("firstName", e.target.value)} onBlur={touch("firstName")} aria-invalid={!!showErr("firstName")}
              placeholder="e.g. Rahul" className={inputCls + errCls("firstName")} />
            <FieldError k="firstName" />
          </div>
          <div>
            <label className={labelCls}>Last Name</label>
            <input type="text" value={form.lastName} data-field="lastName" autoComplete="family-name" maxLength={40}
              onChange={(e) => upd("lastName", e.target.value)} onBlur={touch("lastName")} aria-invalid={!!showErr("lastName")}
              placeholder="e.g. Sharma" className={inputCls + errCls("lastName")} />
            <FieldError k="lastName" />
          </div>
        </div>

        {/* Phone */}
        <div>
          <label className={labelCls}>Mobile Number <span className="text-red-500">*</span></label>
          <div className="flex">
            <span className={isPage ? "flex items-center px-3.5 border border-r-0 border-gray-300 bg-gray-50 rounded-l-xl text-[15px] font-medium text-gray-700 shrink-0" : "flex items-center px-3 border border-r-0 border-gray-200 bg-gray-100 rounded-l-xl text-sm font-medium text-gray-600 shrink-0"}>
              🇮🇳 +91
            </span>
            <input type="tel" inputMode="numeric" value={form.phone} required maxLength={10} data-field="phone" autoComplete="tel-national"
              onChange={(e) => upd("phone", e.target.value.replace(/\D/g, "").slice(0, 10))} onBlur={touch("phone")} aria-invalid={!!showErr("phone")}
              placeholder="10-digit mobile number"
              className={`${inputCls} rounded-l-none border-l-0 focus:border-l-2${errCls("phone")}`} />
          </div>
          <FieldError k="phone" />
        </div>

        {/* Street address + landmark */}
        <div>
          <label className={labelCls}>Street Address <span className="text-red-500">*</span></label>
          <input type="text" value={form.address} required data-field="address" autoComplete="street-address" maxLength={150}
            onChange={(e) => upd("address", e.target.value)} onBlur={touch("address")} aria-invalid={!!showErr("address")}
            placeholder="House / Flat no., Street, Area"
            className={inputCls + errCls("address")} />
          <FieldError k="address" />
        </div>
        <div>
          <label className={labelCls}>Landmark <span className="text-gray-400 font-normal normal-case tracking-normal">(optional)</span></label>
          <input type="text" value={form.landmark} data-field="landmark" maxLength={80}
            onChange={(e) => upd("landmark", e.target.value)} onBlur={touch("landmark")}
            placeholder="Near park, opposite school…"
            className={inputCls + errCls("landmark")} />
          <FieldError k="landmark" />
        </div>

        {/* Pincode + City */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>PIN Code <span className="text-red-500">*</span></label>
            <div className="relative">
              <input type="text" inputMode="numeric" value={form.postalCode} required maxLength={6} data-field="postalCode" autoComplete="postal-code"
                onChange={handlePincodeChange} onBlur={touch("postalCode")} aria-invalid={!!showErr("postalCode")}
                placeholder="6-digit PIN"
                className={inputCls + errCls("postalCode")} />
              {pincodeLoading && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
              )}
            </div>
            <FieldError k="postalCode" />
          </div>
          <div>
            <label className={labelCls}>City <span className="text-red-500">*</span></label>
            <input type="text" value={form.city} required data-field="city" autoComplete="address-level2" maxLength={60}
              onChange={(e) => upd("city", e.target.value)} onBlur={touch("city")} aria-invalid={!!showErr("city")}
              placeholder="Auto-filled from PIN"
              className={inputCls + errCls("city")} />
            <FieldError k="city" />
          </div>
        </div>

        {/* State + Country */}
        <div className={isPage ? "grid grid-cols-1 gap-3" : "grid grid-cols-2 gap-3"}>
          <div>
            <label className={labelCls}>State <span className="text-red-500">*</span>{!isPage && <span className="text-sky-500 font-medium normal-case tracking-normal text-[10px]"> (required for delivery)</span>}</label>
            {form.country === "India" ? (
              <select value={form.state} required data-field="state"
                onChange={(e) => upd("state", e.target.value)} onBlur={touch("state")} aria-invalid={!!showErr("state")}
                className={inputCls + errCls("state")}
              >
                <option value="">Select State</option>
                {INDIA_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            ) : (
              <input type="text" value={form.state} required data-field="state"
                onChange={(e) => upd("state", e.target.value)} onBlur={touch("state")}
                placeholder="State / Province" className={inputCls + errCls("state")} />
            )}
            <FieldError k="state" />
          </div>
          <div className={isPage ? "hidden" : ""}>
            <label className={labelCls}>Country <span className="text-red-500">*</span></label>
            <select value={form.country} required
              onChange={(e) => { upd("country", e.target.value); upd("state", ""); }}
              className={inputCls}
            >
              {["India","United States","United Kingdom","Canada","Australia",
                "Germany","France","Japan","Singapore","UAE"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className={isPage ? "fixed inset-x-0 bottom-0 z-20 flex gap-3 bg-white border-t border-gray-200 px-4 pt-3 shadow-[0_-4px_14px_rgba(0,0,0,0.06)]" : "space-y-4"} style={isPage ? { paddingBottom: "max(12px, env(safe-area-inset-bottom))" } : undefined}>
        {/* GPS button */}
        <button type="button" onClick={handleGPS} disabled={locating}
          className={isPage ? "flex-1 h-12 flex items-center justify-center gap-2 border border-sky-600 bg-white text-sky-700 text-[14px] font-bold rounded-xl transition disabled:opacity-60" : "w-full flex items-center justify-center gap-2 py-2.5 border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-sm font-semibold rounded-xl transition disabled:opacity-60 disabled:cursor-not-allowed"}
        >
          {locating ? (
            <><span className="w-4 h-4 border-2 border-sky-400/40 border-t-sky-600 rounded-full animate-spin" /> {isPage ? "Locating…" : "Detecting location…"}</>
          ) : (
            <><FaLocationCrosshairs className="text-base" /> {isPage ? "Current Location" : "Use My Current Location"}</>
          )}
        </button>

        {/* Save button */}
        <button type="submit" disabled={saving}
          className={`${isPage ? "flex-1 h-12 text-[14px]" : "w-full py-3 text-sm"} rounded-xl font-bold transition-all flex items-center justify-center gap-2
            ${saving
              ? "bg-gray-100 text-gray-400 cursor-not-allowed"
              : "bg-linear-to-r from-sky-600 to-blue-700 text-white hover:opacity-90 shadow-sm shadow-sky-200"
            }`}
        >
          {saving
            ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Saving…</>
            : <><HiCheckCircle className="text-lg" /> {editingIndex !== null ? "Update Address" : "Save Address"}</>
          }
        </button>
        </div>
      </form>

      {/* ── Saved addresses ── */}
      {showSavedList && addresses.length > 0 && (
        <div>
          <p className="text-[11px] font-bold text-gray-400 uppercase tracking-widest mb-3">Saved Addresses</p>
          <div className="space-y-3">
            {addresses.map((addr, idx) => (
              <div key={idx}
                className="flex items-start gap-3 bg-gray-50 border border-gray-100 rounded-xl p-4 group"
              >
                <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-600 flex items-center justify-center text-sm shrink-0 mt-0.5">
                  {typeIcon[addr.addressType] || <FaHome />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="text-sm font-semibold text-gray-800">
                      {[addr.firstName, addr.lastName].filter(Boolean).join(" ") || "—"}
                    </p>
                    {addr.addressType && (
                      <span className="text-[10px] font-bold bg-sky-100 text-sky-700 px-1.5 py-0.5 rounded-full">{addr.addressType}</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 leading-relaxed">
                    {addr.address}{addr.landmark ? `, ${addr.landmark}` : ""}<br />
                    {addr.city}{addr.state ? `, ${addr.state}` : ""} — {addr.postalCode}<br />
                    {addr.country}
                  </p>
                  {addr.phone && <p className="text-xs text-gray-500 mt-0.5">📞 +91 {addr.phone}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEdit(idx)}
                    className="px-2 py-1 text-xs font-semibold rounded-lg bg-white border border-gray-200 text-sky-600 hover:bg-sky-50 hover:border-sky-200 transition"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(idx)}
                    className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition"
                  >
                    <HiTrash className="text-sm" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default AddressForm;
