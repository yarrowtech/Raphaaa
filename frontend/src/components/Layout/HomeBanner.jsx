import React, { useEffect, useState } from "react";
import axios from "axios";

const CACHE_KEY = "raphaaa:hero-slide";

/* Cloudinary images: request a right-sized, auto-format (webp/avif) version */
const optimizeBannerUrl = (url, width) => {
  if (!url || !/res\.cloudinary\.com\/.+\/image\/upload\//.test(url)) return url;
  if (/\/upload\/[^/]*(w_|q_auto|f_auto)/.test(url)) return url;
  return url.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${width}/`);
};

const readCache = () => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
  } catch {
    return null;
  }
};

/**
 * HomeBanner — full-width responsive hero banner.
 * The last banner is cached so repeat visits render instantly (index.html also
 * preloads it before the JS bundle runs); the API refreshes it in the background.
 */
const HomeBanner = () => {
  const [slide, setSlide] = useState(() => readCache());

  useEffect(() => {
    const applyData = (data) => {
      const first = Array.isArray(data) ? data[0] : null;
      if (first?.image) {
        const next = { image: first.image, title: first.title || "" };
        localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        setSlide((prev) => (prev?.image === next.image ? prev : next));
      } else {
        localStorage.removeItem(CACHE_KEY);
        setSlide(null);
      }
    };

    // index.html already fires this request immediately (before this JS bundle
    // even finishes downloading) — reuse it instead of firing a duplicate.
    if (window.__heroSlidesPromise) {
      window.__heroSlidesPromise.then((data) => data && applyData(data)).catch(() => {});
      return;
    }

    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/hero-slides`)
      .then(({ data }) => applyData(data))
      .catch(() => {});
  }, []);

  if (!slide?.image) {
    // Reserve the banner's space on phones while the first fetch is in flight (no layout jump)
    return <section className="home-banner w-full h-[62vw] min-h-[240px] max-h-[480px] bg-gray-100 animate-pulse sm:hidden" />;
  }

  const src = slide.image;
  const resizable = optimizeBannerUrl(src, 800) !== src;
  return (
    <section className="home-banner relative w-full bg-gray-100">
      <img
        src={optimizeBannerUrl(src, 1600)}
        srcSet={
          resizable
            ? [640, 960, 1600, 2400].map((w) => `${optimizeBannerUrl(src, w)} ${w}w`).join(", ")
            : undefined
        }
        sizes="100vw"
        alt={slide.title || "Raphaaa"}
        loading="eager"
        fetchPriority="high"
        className="block w-full h-[62vw] min-h-[240px] max-h-[480px] object-cover object-center sm:h-auto sm:min-h-0 sm:max-h-none sm:object-contain"
      />
    </section>
  );
};

export default HomeBanner;
