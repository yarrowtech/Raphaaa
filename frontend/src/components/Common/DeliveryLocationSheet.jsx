import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";
import AddressForm from "../Cart/AddressForm";

/* Shared "Select Delivery Location" bottom sheet + full-page "Add New Address"
   (mobile / tablet). Used on the cart page. The chosen location is remembered
   in localStorage so other pages can read it. */

export const LOC_KEY = "deliveryLocation";
export const readSavedLocation = () => {
  try {
    const v = JSON.parse(localStorage.getItem(LOC_KEY) || "null");
    return v && /^\d{6}$/.test(String(v.pin || "")) ? v : null;
  } catch {
    return null;
  }
};
export const saveLocation = (loc) => {
  try { localStorage.setItem(LOC_KEY, JSON.stringify(loc)); } catch { /* ignore */ }
};

export const addressToLoc = (a) => {
  const pin = String(a?.postalCode || a?.pincode || "").trim();
  if (!/^\d{6}$/.test(pin)) return null;
  return { pin, label: [a.city, a.state].filter(Boolean).join(" - "), addr: a };
};

export const AddressTypeTag = ({ type, className = "" }) => {
  if (!type) return null;
  const t = String(type);
  const d = t === "Home"
    ? "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"
    : t === "Work"
    ? "M4 8h16v12H4zM9 8V5h6v3M4 13h16"
    : "M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z";
  return (
    <span className={`inline-flex items-center gap-1 align-middle text-[10.5px] font-bold uppercase text-white bg-sky-700 rounded px-1.5 py-0.5 ${className}`}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
      {t === "Work" ? "Office" : t}
    </span>
  );
};

const PinIcon = ({ size = 18, color = "#17181A" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
);

const useLockScroll = (on) => {
  useEffect(() => {
    if (!on) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [on]);
};

export const AddAddressPage = ({ open, onClose, onSaved }) => {
  useLockScroll(open);
  if (!open) return null;
  return (
    <div className="lg:hidden fixed inset-0 z-[96] bg-white overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="dialog" aria-modal="true" aria-label="Add new address">
      <div className="sticky top-0 z-10 flex items-center gap-2 h-14 px-2 bg-white border-b border-gray-100">
        <button type="button" onClick={onClose} aria-label="Back" className="w-10 h-10 flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
        </button>
        <p className="text-[17px] font-bold text-[#17181A]">Add New Address</p>
      </div>
      <div className="p-4 pb-10">
        <AddressForm showSavedList={false} variant="page" onSaved={onSaved} />
      </div>
    </div>
  );
};

const DeliveryLocationSheet = ({ open, onClose, activeLoc, savedAddrs = [], isLoggedIn, onPick, onAddNew }) => {
  const [pin, setPin] = useState("");
  const [locating, setLocating] = useState(false);
  useLockScroll(open);
  useEffect(() => { if (open) setPin(activeLoc?.pin || ""); }, [open, activeLoc?.pin]);
  if (!open) return null;

  const pick = (loc) => {
    if (!loc || !/^\d{6}$/.test(loc.pin)) { toast.error("Please enter a valid 6-digit pincode"); return; }
    onPick(loc);
  };

  const checkPin = async () => {
    if (!/^[1-9]\d{5}$/.test(pin)) { toast.error("Please enter a valid 6-digit pincode"); return; }
    let label = "";
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
      const [r] = await res.json();
      const po = r?.PostOffice?.[0];
      if (r?.Status === "Error") { toast.error("This PIN code doesn't exist"); return; }
      if (po) label = [po.District, po.State].filter(Boolean).join(" - ");
    } catch { /* label optional */ }
    pick({ pin, label });
  };

  const useCurrent = () => {
    if (!navigator.geolocation) { toast.error("Location is not supported on this device"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { data } = await axios.get("https://nominatim.openstreetmap.org/reverse", {
            params: { format: "json", lat: coords.latitude, lon: coords.longitude, addressdetails: 1 },
          });
          const a = data?.address || {};
          const p = String(a.postcode || "").replace(/\s/g, "");
          if (!/^\d{6}$/.test(p)) throw new Error("no pin");
          pick({ pin: p, label: [a.suburb || a.village || a.town || a.city || a.county, a.state].filter(Boolean).join(" - ") });
        } catch {
          toast.error("Couldn't detect your pincode. Please enter it manually.");
        } finally {
          setLocating(false);
        }
      },
      () => { setLocating(false); toast.error("Location permission is off. Please allow it or enter a pincode."); },
      { timeout: 10000 }
    );
  };

  const sel = activeLoc?.addr;
  return (
    <div className="lg:hidden fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Select delivery location">
      <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-t-3xl bg-white px-5 pt-5" style={{ animation: "sheetUp .28s ease-out", paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center justify-between">
          <p className="text-[18px] font-bold text-[#17181A]">Select Delivery Location</p>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center text-[28px] leading-none text-[#17181A]">×</button>
        </div>

        {activeLoc && (
          <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 flex items-start gap-2.5">
            <span className="mt-0.5"><PinIcon /></span>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-[#17181A]">
                Selected Location{activeLoc.label ? ` - ${activeLoc.label.split(" - ")[0]}` : ""}
              </p>
              <p className="text-[14px] text-[#5E605F] leading-snug">
                {sel
                  ? [sel.address, sel.landmark, sel.city, sel.state].filter(Boolean).join(", ") + ` ${activeLoc.pin}, India`
                  : [activeLoc.label.split(" - ").slice(1).join(" - "), activeLoc.pin, "India"].filter(Boolean).join(" ")}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); checkPin(); }} className="mt-4 flex items-center rounded-xl border border-gray-300 h-14 px-4 focus-within:border-sky-500">
          <input
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="Enter pincode"
            className="flex-1 min-w-0 h-full outline-none text-[16px] bg-transparent"
          />
          <button type="submit" disabled={pin.length !== 6} className="shrink-0 text-[15px] font-bold text-sky-600 disabled:text-gray-400">Check Pincode</button>
        </form>

        <button type="button" onClick={useCurrent} disabled={locating} className="mt-4 inline-flex items-center gap-2.5 text-[15.5px] font-bold text-sky-600 disabled:opacity-60">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></svg>
          {locating ? "Detecting location…" : "Use my current Location"} <span aria-hidden>›</span>
        </button>

        {isLoggedIn && (
          <>
            <div className="my-5 flex items-center gap-3 text-[#17181A]">
              <span className="flex-1 h-px bg-gray-200" /><span className="text-[17px] font-bold">Or</span><span className="flex-1 h-px bg-gray-200" />
            </div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[16px] font-bold text-[#17181A]">Select Saved Address</p>
              <button type="button" onClick={onAddNew} className="text-[14.5px] font-bold text-sky-600">Add New ›</button>
            </div>
            <div className="space-y-3">
              {savedAddrs.map((a, i) => {
                const loc = addressToLoc(a);
                const selected = activeLoc?.addr ? activeLoc.addr._id ? activeLoc.addr._id === a._id : activeLoc.addr === a : activeLoc?.pin === loc?.pin;
                return (
                  <button
                    key={a._id || i}
                    type="button"
                    onClick={() => pick(loc)}
                    className={`w-full text-left rounded-2xl border px-4 py-3.5 ${selected ? "border-sky-500 bg-sky-50/40" : "border-gray-200"}`}
                  >
                    <p className="flex items-center gap-2 text-[15px] font-bold text-[#17181A]">
                      <PinIcon size={16} />
                      <span className="truncate">{[a.firstName, a.lastName].filter(Boolean).join(" ") || a.city}, {loc?.pin}</span>
                      <AddressTypeTag type={a.addressType} className="shrink-0" />
                    </p>
                    <p className="mt-1 flex items-start gap-2 text-[14px] text-[#5E605F] leading-snug">
                      <span className={`mt-0.5 w-4 h-4 shrink-0 rounded-full border-2 flex items-center justify-center ${selected ? "border-[#16A34A] bg-[#16A34A] text-white" : "border-gray-400"}`}>
                        {selected && <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                      </span>
                      {[a.address, a.landmark, a.city, a.state].filter(Boolean).join(", ")}
                    </p>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {!isLoggedIn && (
          <Link to={`/login?redirect=${encodeURIComponent(window.location.pathname)}`} className="mt-5 inline-flex text-[15px] font-bold text-[#17181A]">
            Log in to use your saved addresses ›
          </Link>
        )}
      </div>
    </div>
  );
};

export default DeliveryLocationSheet;
