import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  FaChevronLeft, FaChevronRight, FaUserCircle,
  FaGlobe, FaInfoCircle, FaTrash, FaPen,
} from "react-icons/fa";
import { toast } from "sonner";
import axios from "axios";
import { updateProfile } from "../redux/slices/authSlice";
import Logo from "../assets/logo1.png";
import { displayEmail } from "../utils/orderTimeline";

const BUILD_DATE = new Date(__APP_BUILD_DATE__).toLocaleDateString("en-IN", {
  month: "long",
  year: "numeric",
});

function SettingsRow({ icon: _Icon, label, value, sub, onClick, danger, tone = "text-sky-600 bg-sky-50" }) {
  void _Icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-3.5 px-4 py-3.5 active:bg-gray-50 transition-colors text-left"
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${danger ? "bg-red-50 text-red-500" : tone}`}>
        <_Icon className="text-[15px]" />
      </div>
      <span className="flex-1 min-w-0">
        <span className={`block text-[14.5px] font-semibold ${danger ? "text-red-500" : "text-[#17181A]"}`}>{label}</span>
        {sub && <span className="block text-[12px] text-[#7E818C] truncate">{sub}</span>}
      </span>
      {value && <span className="text-[12.5px] font-medium text-[#7E818C] bg-gray-100 rounded-full px-2.5 py-0.5">{value}</span>}
      {!danger && <FaChevronRight className="text-gray-300 text-xs shrink-0" />}
    </button>
  );
}

function SettingsSection({ title, children }) {
  return (
    <div className="px-4 mb-5">
      <p className="text-[11.5px] font-bold text-[#7E818C] uppercase tracking-widest px-1 pb-2">{title}</p>
      <div className="bg-white rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.05)] divide-y divide-gray-100 overflow-hidden">
        {children}
      </div>
    </div>
  );
}

/* ─── Fixed header shared by both Settings views ─── */
function SettingsHeader({ title = "Settings", onBack }) {
  return (
    <>
      <div className="fixed top-0 inset-x-0 z-30 h-14 bg-white/95 backdrop-blur flex items-center gap-2 px-2 shadow-[0_1px_0_#EEE]">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Go back" className="w-10 h-10 rounded-full flex items-center justify-center active:bg-gray-100">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
          </button>
        )}
        <h1 className="text-[17px] font-bold text-[#17181A]">{title}</h1>
      </div>
      <div className="h-14" aria-hidden />
    </>
  );
}

/* ─── Edit Profile sub-view ─── */
function EditProfileView({ onBack }) {
  const dispatch = useDispatch();
  const { user, loading } = useSelector((s) => s.auth);

  const [formData, setFormData] = useState({ name: "", email: "", gender: "", dob: "" });
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || "",
        email: displayEmail(user.email),
        gender: user.gender || "",
        dob: user.dob ? new Date(user.dob).toISOString().slice(0, 10) : "",
      });
    }
  }, [user]);

  // Login payload may not include gender/DOB — load the full profile once
  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!token) return;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/users/profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => {
        if (!data) return;
        setFormData((p) => ({
          ...p,
          gender: p.gender || data.gender || "",
          dob: p.dob || (data.dob ? new Date(data.dob).toISOString().slice(0, 10) : ""),
        }));
      })
      .catch(() => {});
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const cloudForm = new FormData();
    cloudForm.append("image", file);
    try {
      setUploading(true);
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/upload`,
        cloudForm,
        { headers: { "Content-Type": "multipart/form-data", Authorization: `Bearer ${localStorage.getItem("userToken")}` } }
      );
      setFormData((prev) => ({ ...prev, photo: data.imageUrl }));
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Please enter your name");
      return;
    }
    const email = formData.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Please enter a valid email address");
      return;
    }
    const payload = { name: formData.name.trim(), gender: formData.gender, dob: formData.dob || "" };
    if (email) payload.email = email;
    const result = await dispatch(updateProfile(payload));
    if (result?.meta?.requestStatus !== "fulfilled") {
      toast.error("Failed to update profile");
    }
  };

  const initials = (formData.name || user?.name || "?").charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F4F6FA] pb-28">
      <SettingsHeader title="Edit Profile" onBack={onBack} />
      <div className="h-6" />

      <form onSubmit={handleSubmit} className="px-5 flex flex-col">
        {/* Avatar with edit badge */}
        <div className="relative w-24 h-24 mb-8 self-center">
          <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-white shadow-lg bg-linear-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-2xl font-bold shadow-sm">
            {user?.photo ? <img src={user.photo} alt="" className="w-full h-full object-cover" /> : initials}
          </div>
        </div>

        <div className="space-y-4">
          <label className="block">
            <span className="block mb-1.5 text-[13px] font-semibold text-[#3E4152]">Full Name <span className="text-red-500">*</span></span>
            <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="e.g. Rahul Sharma" required className="w-full px-4 h-12 rounded-xl bg-white text-[14.5px] text-[#17181A] placeholder:text-gray-400 outline-none border border-gray-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 transition" />
          </label>
          <label className="block">
            <span className="block mb-1.5 text-[13px] font-semibold text-[#3E4152]">Mobile Number</span>
            <div className="flex items-center h-12 rounded-xl bg-gray-50 border border-gray-200 px-4 gap-2">
              <span className="text-[14.5px] text-[#7E818C]">+91</span>
              <input type="tel" value={String(user?.mobile || "").replace(/^\+?91(?=\d{10}$)/, "")} readOnly className="flex-1 min-w-0 bg-transparent text-[14.5px] text-[#17181A] outline-none" placeholder="Not added" />
              {user?.mobile && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A] bg-green-50 border border-green-200 rounded-full pl-1 pr-2 py-0.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
                    <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                  </span>
                  Verified
                </span>
              )}
            </div>
            <span className="block mt-1 text-[11.5px] text-[#7E818C]">Your login number can't be changed here.</span>
          </label>
          <label className="block">
            <span className="block mb-1.5 text-[13px] font-semibold text-[#3E4152]">Gender</span>
            <div className="grid grid-cols-3 gap-2">
              {["Male", "Female", "Other"].map((g) => {
                const on = formData.gender === g;
                return (
                  <button key={g} type="button" onClick={() => setFormData((p) => ({ ...p, gender: on ? "" : g }))}
                    className={`h-11 rounded-xl border text-[14px] font-semibold transition flex items-center justify-center gap-1.5 ${on ? "border-[#0284C7] bg-sky-50 text-[#0284C7]" : "border-gray-200 bg-white text-[#3E4152]"}`}>
                    {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>}
                    {g}
                  </button>
                );
              })}
            </div>
          </label>
          <label className="block">
            <span className="block mb-1.5 text-[13px] font-semibold text-[#3E4152]">Date of Birth</span>
            <input type="date" name="dob" value={formData.dob} onChange={handleChange} max={new Date().toISOString().slice(0, 10)} min="1900-01-01"
              className="w-full px-4 h-12 rounded-xl bg-white text-[14.5px] text-[#17181A] outline-none border border-gray-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 transition" />
          </label>
          <label className="block">
            <span className="block mb-1.5 text-[13px] font-semibold text-[#3E4152]">Email Address <span className="text-[#94969F] font-normal">(optional)</span></span>
            <input type="email" name="email" value={formData.email} onChange={handleChange} placeholder="e.g. you@example.com" className="w-full px-4 h-12 rounded-xl bg-white text-[14.5px] text-[#17181A] placeholder:text-gray-400 outline-none border border-gray-200 focus:border-sky-500 focus:ring-4 focus:ring-sky-100 transition" />
          </label>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-10 w-full h-12 rounded-xl bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white text-[15px] font-bold shadow-md shadow-sky-200 disabled:opacity-50 transition"
        >
          {loading ? "Saving…" : "Save Changes"}
        </button>
      </form>
    </div>
  );
}

export default function Settings({ initialView = "menu" }) {
  const navigate = useNavigate();
  const [view, setView] = useState(initialView);

  const { user } = useSelector((s) => s.auth);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const handleDeleteAccount = () => setConfirmDelete(true);

  if (view === "profile") {
    return <EditProfileView onBack={() => setView("menu")} />;
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] pb-16" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <SettingsHeader onBack={() => navigate("/profile")} />

      {/* Account card */}
      <button type="button" onClick={() => setView("profile")} className="mx-4 mt-4 mb-6 w-[calc(100%-2rem)] flex items-center gap-4 p-4 rounded-3xl text-left text-white bg-linear-to-br from-[#0284C7] via-[#2563EB] to-[#4F46E5] shadow-lg shadow-indigo-200 relative overflow-hidden">
        <span className="absolute -top-10 -right-8 w-32 h-32 rounded-full bg-white/10" aria-hidden />
        <span className="w-14 h-14 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/40 flex items-center justify-center text-[20px] font-extrabold shrink-0">
          {user?.photo ? <img src={user.photo} alt="" className="w-full h-full object-cover" /> : (user?.name || "?").charAt(0).toUpperCase()}
        </span>
        <span className="flex-1 min-w-0 relative">
          <span className="block text-[17px] font-bold truncate">{user?.name || "Your account"}</span>
          <span className="block text-[12.5px] text-white/80 truncate">{user?.mobile ? `+91 ${String(user.mobile).replace(/^\+?91(?=\d{10}$)/, "")}` : displayEmail(user?.email)}</span>
        </span>
        <span className="relative text-[12px] font-bold bg-white text-[#2563EB] rounded-full px-3 py-1.5">Edit</span>
      </button>

      <SettingsSection title="Preferences">
        <SettingsRow icon={FaGlobe} label="Language" value="English" onClick={() => toast.info("More languages coming soon!")} tone="text-indigo-600 bg-indigo-50" />
        <SettingsRow icon={FaInfoCircle} label="About Raphaaa" sub="Our story & brand" onClick={() => navigate("/about")} tone="text-emerald-600 bg-emerald-50" />
      </SettingsSection>

      <SettingsSection title="Danger zone">
        <SettingsRow icon={FaTrash} label="Delete My Account" onClick={handleDeleteAccount} danger />
      </SettingsSection>

      <div className="mt-8 flex flex-col items-center gap-1.5">
        <img src={Logo} alt="Raphaaa" className="h-8 w-auto opacity-80" />
        <p className="text-[11px] text-gray-400">Version 1.0 · Updated {BUILD_DATE}</p>
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center" role="alertdialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/45" onClick={() => setConfirmDelete(false)} />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl px-6 pt-6 text-center" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
            <div className="mx-auto w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center"><FaTrash className="text-[20px]" /></div>
            <h3 className="mt-4 text-[18px] font-bold text-[#17181A]">Delete your account?</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#5E605F]">Deleting your account is permanent and can't be undone. To proceed, please contact our support team.</p>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={() => setConfirmDelete(false)} className="flex-1 h-12 rounded-xl border border-gray-300 font-bold text-[#17181A]">Cancel</button>
              <button type="button" onClick={() => navigate("/contact-us")} className="flex-1 h-12 rounded-xl bg-red-600 text-white font-bold">Contact Support</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
