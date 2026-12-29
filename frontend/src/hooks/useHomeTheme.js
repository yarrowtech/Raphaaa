import { useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";

const KEY = "homeTheme";
export const toWide = (url) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url) ? url.replace("/upload/", "/upload/f_auto,q_auto,c_limit,w_1920/") : url;

const remembered = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};

/* Theme from Admin → Website Settings → Add Theme. Starts with the one from the last visit, so the page doesn't change color while loading; null when unknown. */
export default function useHomeTheme() {
  const [theme, setTheme] = useState(remembered);
  useEffect(() => {
    let alive = true;
    cachedGet("home-theme", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/home-theme/community`), 60_000)
      .then((data) => {
        if (!alive || !data?.textColor) return;
        setTheme(data);
        try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return theme;
}
