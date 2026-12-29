import { useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";

const KEY = "homeTheme";
const isCloudinary = (url) => /res\.cloudinary\.com\/.+\/upload\//.test(url || "");
const widthVariant = (url, w) => url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${w}/`);

// These banners render as a short full-width strip (ThemeBar/CommunityBanner), so
// a single fixed w_1920 asset was wildly oversized on mobile viewports — this gives
// each viewport a right-sized version instead, the same technique HomeBanner uses.
export const toWideSrcSet = (url) =>
  isCloudinary(url)
    ? { src: widthVariant(url, 1600), srcSet: [480, 768, 1200, 1920].map((w) => `${widthVariant(url, w)} ${w}w`).join(", ") }
    : { src: url, srcSet: undefined };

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
