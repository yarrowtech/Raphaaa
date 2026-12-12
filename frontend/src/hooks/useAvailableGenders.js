import { useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";

// Genders that have at least one published product (e.g. ["Men", "Women"]).
// Used to hide empty sections such as Kids from menus and filters.
// Returns null until loaded.
const useAvailableGenders = () => {
  const [genders, setGenders] = useState(null);

  useEffect(() => {
    let cancelled = false;
    cachedGet(
      "products:genders",
      () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/genders`),
      5 * 60 * 1000
    )
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data) ? data.filter((g) => g.count > 0).map((g) => g.gender) : [];
        setGenders(list);
      })
      .catch(() => !cancelled && setGenders(["Men", "Women", "Kids"])); // fail open
    return () => {
      cancelled = true;
    };
  }, []);

  return genders;
};

export default useAvailableGenders;

// "male" / "men" / "Men" → "Men" etc., so meta-option values compare cleanly.
export const canonicalGender = (value) => {
  const k = String(value || "").trim().toLowerCase();
  if (["men", "man", "male"].includes(k)) return "Men";
  if (["women", "woman", "female"].includes(k)) return "Women";
  if (["kids", "kid", "child", "children"].includes(k)) return "Kids";
  return value;
};

// Keep only genders that have products (all of them while still loading).
export const onlyAvailable = (list, available) =>
  available ? list.filter((g) => available.includes(canonicalGender(g))) : list;
