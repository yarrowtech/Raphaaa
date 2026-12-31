import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { FiArrowLeft, FiCrosshair, FiGrid, FiHome, FiMapPin } from "react-icons/fi";
import { LuBriefcase } from "react-icons/lu";
import { INDIA_STATES, validateAddress } from "../../utils/address";

const cx = (...c) => c.filter(Boolean).join(" ");
const API = `${import.meta.env.VITE_BACKEND_URL}/api/user/addresses`;
const INPUT = "h-9 w-full rounded-md border bg-white px-3 text-[13px] outline-none focus:border-sky-500";
const TYPES = [["Home", "Home", FiHome], ["Work", "Office", LuBriefcase], ["Other", "Other", FiMapPin]];
const ORDER = ["name", "phone", "postalCode", "state", "city", "area", "house", "landmark"];

const OTHER = "__other";

const Field = ({ id, label, required, error, className, children }) => (
  <div className={className}>
    <label htmlFor={`addr-${id}`} className="mb-1 block text-xs font-semibold">{label} {required && <span className="text-red-600">*</span>}</label>
    {children}
    {error && <p role="alert" className="mt-0.5 w-0 min-w-full text-[11px] text-red-600">{error}</p>}
  </div>
);

/* "House 12, Dum Dum" saved with area "Dum Dum" -> the two boxes again. */
const splitAddress = (a) => {
  const full = a?.address || "";
  const tail = `, ${a?.area}`;
  return a?.area && full.endsWith(tail) ? { house: full.slice(0, -tail.length), area: a.area } : { house: full, area: "" };
};

/* Laptop / desktop form to add or edit a saved address. */
const AddressFormDesktop = ({ title, user, index, address, isDefault, onClose }) => {
  const editing = index >= 0;
  const [form, setForm] = useState(() => ({
    name: address ? [address.firstName, address.lastName].filter(Boolean).join(" ") : user?.name || "",
    phone: String(address ? address.phone || "" : user?.mobile || "").replace(/\D/g, "").slice(-10),
    postalCode: address?.postalCode || "",
    state: address?.state || "",
    city: address?.city || "",
    landmark: address?.landmark || "",
    addressType: address?.addressType || "Home",
    isDefault: null, // null until the box is clicked: the list may still be loading
    ...splitAddress(address),
  }));
  const [submitted, setSubmitted] = useState(false);
  const [pinError, setPinError] = useState("");
  const [areas, setAreas] = useState([]);
  const [typeArea, setTypeArea] = useState(""); // "other" picked, or "failed" lookup: a box instead of the dropdown
  const latestPin = useRef("");
  const [busy, setBusy] = useState(""); // "pin" | "locate" | "save"
  const country = address?.country || "India";
  const india = country === "India";
  // Addresses saved before this form have no separate area.
  const needsArea = !editing || Boolean(splitAddress(address).area);

  const [firstName, ...others] = form.name.trim().split(/\s+/);
  const area = form.area.trim();
  const body = {
    firstName, lastName: others.join(" "), phone: form.phone, area, landmark: form.landmark.trim(),
    address: [form.house.trim(), area].filter(Boolean).join(", "),
    city: form.city.trim(), state: form.state, postalCode: form.postalCode, country,
    addressType: form.addressType, isDefault: form.isDefault ?? isDefault,
  };
  const found = validateAddress({ ...body, address: form.house });
  const errors = {
    name: !form.name.trim() ? "Full name is required" : found.firstName || found.lastName,
    phone: found.phone, postalCode: pinError || found.postalCode, state: found.state, city: found.city,
    area: needsArea && !area ? "Area is required" : area.length > 80 ? "Max 80 characters" : "",
    house: found.address && (form.house.trim() ? found.address : "House no., building and street are required"),
    landmark: found.landmark,
  };
  const errorOf = (k) => (submitted || (k === "postalCode" && pinError) ? errors[k] : "");
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const input = (k, props) => ({ id: `addr-${k}`, value: form[k], onChange: (e) => set(k, e.target.value), "aria-invalid": Boolean(errorOf(k)), className: cx(INPUT, errorOf(k) ? "border-red-500" : "border-gray-300"), ...props });

  // Loads the areas of a PIN. fill: also set city and state, and drop an area of the old PIN.
  const loadPin = async (pin, fill) => {
    latestPin.current = pin;
    setPinError("");
    setAreas([]);
    setTypeArea("");
    if (!india || pin.length !== 6) return;
    setBusy("pin");
    let result;
    try {
      [result] = await (await fetch(`https://api.postalpincode.in/pincode/${pin}`)).json();
    } catch { /* The lookup only helps; the address can be typed by hand. */ }
    if (latestPin.current !== pin) return; // the PIN was changed again while this was loading
    setBusy((v) => (v === "pin" ? "" : v));
    const offices = result?.PostOffice || [];
    if (offices.length) {
      const names = [...new Set(offices.map((o) => o.Name))].sort();
      setAreas(names);
      if (fill) setForm((f) => ({ ...f, city: offices[0].District || f.city, state: INDIA_STATES.includes(offices[0].State) ? offices[0].State : f.state, area: names.includes(f.area) ? f.area : "" }));
    } else if (result?.Status === "Error" && fill) setPinError("This pincode doesn't exist. Please check it");
    else setTypeArea("failed");
  };

  const changePin = (e) => {
    const pin = india ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value;
    if (pin === form.postalCode) return;
    set("postalCode", pin);
    setBusy((v) => (v === "pin" ? "" : v));
    loadPin(pin, true);
  };

  // Editing: fill the area dropdown for the saved PIN, without touching the saved details.
  useEffect(() => {
    if (form.postalCode) loadPin(form.postalCode, false);
    return () => { latestPin.current = ""; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = () => {
    if (!navigator.geolocation) { toast.error("Location is not supported on this device"); return; }
    setBusy("locate");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const a = (await (await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json&accept-language=en`)).json()).address || {};
        const pin = String(a.postcode || "").replace(/\D/g, "");
        setPinError("");
        setForm((f) => ({
          ...f,
          postalCode: pin.length === 6 ? pin : f.postalCode,
          state: INDIA_STATES.includes(a.state) ? a.state : f.state,
          city: a.city || a.town || a.state_district || a.village || f.city,
          area: a.suburb || a.neighbourhood || a.village || f.area,
        }));
        if (pin.length === 6) loadPin(pin, false);
        toast.success("Location found. Please check the details.");
      } catch { toast.error("Could not find your address"); }
      setBusy("");
    }, (err) => {
      toast.error(err.code === 1 ? "Location permission denied" : "Could not get your location");
      setBusy("");
    }, { enableHighAccuracy: true, timeout: 10000 });
  };

  const save = async (e) => {
    e.preventDefault();
    setSubmitted(true);
    const first = ORDER.find((k) => errors[k]);
    if (first) { document.getElementById(`addr-${first}`)?.focus(); return; }
    setBusy("save");
    try {
      const headers = { Authorization: `Bearer ${localStorage.getItem("userToken")}` };
      const { data } = editing ? await axios.put(`${API}/${index}`, body, { headers }) : await axios.post(API, body, { headers });
      window.dispatchEvent(new CustomEvent("address:list-updated", { detail: data.addresses }));
      toast.success(editing ? "Address updated" : "Address saved");
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save the address");
      setBusy("");
    }
  };

  return (
    <form noValidate onSubmit={save}>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={onClose} aria-label="Back to My Addresses" className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200 text-lg hover:border-sky-500 hover:bg-sky-50 hover:text-sky-600"><FiArrowLeft /></button>
        <div>
          <h1 className="text-xl font-extrabold leading-tight">{title}</h1>
          <p className="text-[13px] text-gray-600">{editing ? "Change the details of this delivery address." : "Add a delivery address to make checkout faster and easier."}</p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-gray-200 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><FiMapPin className="text-lg text-sky-600" /> Address Details</h2>
        <div className="grid grid-cols-4 items-start gap-x-4 gap-y-3">
          <div className="col-span-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-x-4">
          <Field id="name" label="Full Name" required error={errorOf("name")}><input {...input("name", { autoComplete: "name", maxLength: 80 })} /></Field>
          <Field id="phone" label="Mobile Number" required error={errorOf("phone")}>
            <div className="flex">
              <span className="flex h-9 shrink-0 items-center rounded-l-md border border-r-0 border-gray-300 bg-gray-50 px-3 text-[13px]">+91</span>
              <input {...input("phone", { type: "tel", autoComplete: "tel-national", onChange: (e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 10)), className: cx(INPUT, "rounded-l-none", errorOf("phone") ? "border-red-500" : "border-gray-300") })} />
            </div>
          </Field>
          <Field id="postalCode" label="Pincode" required error={errorOf("postalCode")}>
            <div className="flex gap-2">
              <div className={india ? "w-[84px] shrink-0" : "w-32"}><input {...input("postalCode", { inputMode: india ? "numeric" : undefined, autoComplete: "postal-code", onChange: changePin })} /></div>
              {india && <button type="button" disabled={busy === "locate"} onClick={locate} aria-label="Detect Location" title="Detect Location" className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-600 hover:bg-sky-100 disabled:opacity-60"><FiCrosshair className={cx("text-sm", busy === "locate" && "animate-spin")} /><span className="hidden xl:inline">Detect<span className="hidden min-[1400px]:inline"> Location</span></span></button>}
            </div>
          </Field>
          <Field id="state" label="State" required error={errorOf("state")}>
            {india ? (
              <select {...input("state")}>
                <option value="">Select state</option>
                {form.state && !INDIA_STATES.includes(form.state) && <option>{form.state}</option>}
                {INDIA_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            ) : <input {...input("state")} />}
          </Field>
          </div>
          <Field id="city" label="City / District" required error={errorOf("city")} className="col-span-2"><input {...input("city", { autoComplete: "address-level2", maxLength: 60 })} /></Field>
          <Field id="area" label="Area / Locality" required={needsArea} error={errorOf("area")} className="col-span-2">
            {!india || typeArea ? (
              <div className="flex gap-2">
                <input {...input("area", { maxLength: 80, autoFocus: typeArea === "other", placeholder: "Type your area" })} />
                {areas.length > 0 && <button type="button" onClick={() => { setTypeArea(""); set("area", ""); }} className="h-9 shrink-0 rounded-md border border-sky-300 bg-sky-50 px-3 text-xs font-bold text-sky-600 hover:bg-sky-100">Choose from list</button>}
              </div>
            ) : (
              <select {...input("area", { onChange: (e) => { const other = e.target.value === OTHER; if (other) setTypeArea("other"); set("area", other ? "" : e.target.value); } })}>
                <option value="">{busy === "pin" ? "Loading areas…" : areas.length ? "Select area" : "Enter pincode to see areas"}</option>
                {form.area && !areas.includes(form.area) && <option>{form.area}</option>}
                {areas.map((a) => <option key={a}>{a}</option>)}
                <option value={OTHER}>Other (type my area)</option>
              </select>
            )}
          </Field>
          <Field id="house" label="House No., Building, Street" required error={errorOf("house")} className="col-span-4"><input {...input("house", { autoComplete: "street-address", maxLength: 150 })} /></Field>
          <Field id="landmark" label="Landmark (Optional)" error={errorOf("landmark")} className="col-span-4"><input {...input("landmark", { maxLength: 80 })} /></Field>
        </div>

        <fieldset className="mt-4">
          <legend className="mb-2 flex items-center gap-2 text-sm font-bold"><FiGrid className="text-base text-sky-600" /> Address Type</legend>
          <div className="grid grid-cols-3 gap-3">
            {TYPES.map(([id, label, Icon]) => (
              <label key={id} className={cx("flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-[13px] font-semibold", form.addressType === id ? "border-sky-500 bg-sky-50 text-sky-700" : "border-gray-200 hover:border-sky-300")}>
                <Icon className="text-base" /> <span className="flex-1">{label}</span>
                <input type="radio" name="addressType" checked={form.addressType === id} onChange={() => set("addressType", id)} className="h-4 w-4 accent-sky-500" />
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-4 flex w-fit cursor-pointer items-center gap-2 text-[13px]"><input type="checkbox" checked={form.isDefault ?? isDefault} onChange={(e) => set("isDefault", e.target.checked)} className="h-4 w-4 accent-sky-500" /> Set as default address</label>

        <div className="mt-4 flex gap-3">
          <button type="button" onClick={onClose} className="h-9 w-40 rounded-md border border-gray-300 text-[13px] font-bold hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={busy === "save" || busy === "pin"} className="h-9 w-56 rounded-md bg-sky-500 text-[13px] font-bold text-white hover:bg-sky-600 disabled:opacity-60">{busy === "save" ? "Saving…" : busy === "pin" ? "Checking pincode…" : "Save Address"}</button>
        </div>
      </div>
    </form>
  );
};

export default AddressFormDesktop;
