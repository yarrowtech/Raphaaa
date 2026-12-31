/* ── Indian states for Shiprocket ── */
export const INDIA_STATES = [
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
export const validateAddress = (f) => {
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
