import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight } from "react-icons/fi";
import axios from "axios";
import sparklesSvg from "../../assets/diwali-hero-sparkles.svg?raw";
import lightStringSvg from "../../assets/diwali-hero-lightstring.svg?raw";
import lanternSvg from "../../assets/diwali-hero-lantern.svg?raw";

const FIT_FILTERS = [
  { label: "Relaxed", to: "/collections/all?search=relaxed" },
  { label: "T-Shirt", to: "/collections/all?search=t-shirt" },
  { label: "Casual Shirt", to: "/collections/all?search=casual+shirt" },
];

/**
 * DiwaliHero — matches Reference/Landing Page 2 Diwali/Main.dc.html #top
 * section literally: fixed 1436px content width (capped, fluid below that),
 * 700px height, padding "56px 80px 0", grid-template-columns
 * "minmax(0,1fr) 620px", gap 40px, the radial purple gradient, the gold
 * top accent bar, twinkling bulbs, hanging light string, the lantern/rangoli
 * artwork and the diya row fading into the next section.
 */
const DiwaliHero = ({ activeOffer }) => {
  const [customHeroSlide, setCustomHeroSlide] = useState(null);

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/hero-slides`)
      .then(({ data }) => {
        const firstVisibleSlide = Array.isArray(data) ? data[0] : null;
        if (firstVisibleSlide?.image) setCustomHeroSlide(firstVisibleSlide);
      })
      .catch(() => setCustomHeroSlide(null));
  }, []);

  const customTitleLines = customHeroSlide?.title?.trim()
    ? customHeroSlide.title.trim().split(/\r?\n/)
    : [];
  const customDescription = customHeroSlide?.description?.trim() || customHeroSlide?.subtitle?.trim();
  const customOfferText = customHeroSlide?.offerText?.trim();

  return (
    <section
      className="diwali-hero relative overflow-hidden grid items-center w-full"
      style={{
        height: "700px",
        width: "100%",
        padding: "56px 80px 0",
        gridTemplateColumns: "minmax(0, 1fr) 620px",
        gap: "40px",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        background:
          customHeroSlide?.image
            ? "#573070"
            : "radial-gradient(ellipse 70% 85% at 72% 45%, #a06db6 0%, #84529c 35%, #6c3f86 65%, #573070 100%)",
      }}
    >
      {customHeroSlide?.image && (
        <div className="absolute inset-0 z-0" aria-hidden="true">
          <img
            src={customHeroSlide.image}
            alt=""
            className="h-full w-full object-cover"
            style={{ objectPosition: "center" }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(28, 10, 43, .82) 0%, rgba(28, 10, 43, .48) 45%, rgba(28, 10, 43, .18) 100%)",
            }}
          />
        </div>
      )}

      {/* Gold festive top accent */}
      <div
        className="absolute left-0 right-0 top-0"
        style={{
          height: "8px",
          background: "linear-gradient(90deg, #f5b942, #ff8a1f, #d81b60, #ff8a1f, #f5b942)",
        }}
      />

      {/* Twinkling bulbs scattered across the hero */}
      <div
        className="absolute inset-0 pointer-events-none"
        dangerouslySetInnerHTML={{ __html: sparklesSvg }}
      />

      {/* Hanging marigold light string under the top accent */}
      <div
        className="absolute left-0 right-0 pointer-events-none"
        style={{ top: 0 }}
        dangerouslySetInnerHTML={{ __html: lightStringSvg }}
      />

      {/* Text column */}
      <div className="relative z-20 flex flex-col" style={{ gap: "28px", width: "641px", maxWidth: "100%" }}>
        <div className="flex items-center" style={{ gap: "12px" }}>
          <span
            lang={customHeroSlide?.badge ? undefined : "bn"}
            style={{ fontFamily: customHeroSlide?.badge ? "inherit" : "'Hind Siliguri', sans-serif", fontSize: customHeroSlide?.badge ? "14px" : "20px", fontWeight: 700, color: "rgb(255, 207, 90)" }}
          >
            {customHeroSlide?.badge || "শুভ দীপাবলি"}
          </span>
          <span aria-hidden="true" style={{ width: "6px", height: "6px", borderRadius: "9999px", background: "rgb(255, 138, 31)" }} />
          <span style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "rgb(243, 217, 177)" }}>
            &nbsp;{customHeroSlide?.subtitle || "1,240 STYLES"}
          </span>
        </div>

        <h1 className="m-0" style={{ fontSize: "72px", lineHeight: 1.02, fontWeight: 800, letterSpacing: "-0.035em", width: "621px", maxWidth: "100%" }}>
          {(customTitleLines.length ? customTitleLines : ["Light up in", "style that fits."]).map((line, index) => (
            <span
              key={`${line}-${index}`}
              className="block"
              style={{ color: index === 0 ? "#fff4e0" : "#ffc24a", textShadow: index === 0 ? "none" : "0 0 24px rgba(255,170,60,.45)" }}
            >
              {line}
            </span>
          ))}
        </h1>

        <p className="m-0" style={{ maxWidth: "520px", fontSize: "18px", lineHeight: "28px", color: "#e6d6ee" }}>
          {customDescription || "Diyas, rangoli and a fresh fit. Heavyweight cottons, waffle knits and knitted polos from Raphaaa Studio and the labels you trust."}
          {!customDescription && (activeOffer?.offerPercentage ? ` Up to ${activeOffer.offerPercentage}% off this Diwali.` : " Up to 57% off this Diwali.")}
        </p>

        {/* Fit filter pills */}
        <div role="group" aria-label="Pick your silhouette" className="flex flex-wrap" style={{ gap: "8px" }}>
          {FIT_FILTERS.map((f) => (
            <Link
              key={f.label}
              to={f.to}
              className="inline-flex items-center font-semibold"
              style={{
                height: "48px",
                padding: "0 22px",
                borderRadius: "9999px",
                fontSize: "14px",
                fontWeight: 600,
                color: "#fff4e0",
                border: "1px solid #f5b942",
                background: "rgba(255,255,255,.04)",
              }}
            >
              {f.label}
            </Link>
          ))}
        </div>

        <div className="flex items-center flex-wrap" style={{ gap: "12px", marginTop: "4px" }}>
          <Link
            to={customHeroSlide?.ctaLink || "/collections/all"}
            className="inline-flex items-center justify-center font-bold"
            style={{
              height: "44px",
              width: "160px",
              padding: "0 22px",
              borderRadius: "9999px",
              fontSize: "15px",
              fontWeight: 700,
              gap: "10px",
              background: "#00adfd",
              color: "#ffffff",
            }}
          >
            {customHeroSlide?.ctaText || "Shop Now"} <FiArrowRight />
          </Link>

          <span
            className="inline-flex items-center font-bold"
            style={{
              height: "40px",
              padding: "0 16px",
              borderRadius: "9999px",
              background: "rgba(245,185,66,.14)",
              border: "1px dashed #f5b942",
              color: "#ffd98a",
              fontSize: "13px",
              fontWeight: 700,
              gap: "8px",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f5b942" strokeWidth="1.6" strokeLinejoin="round">
              <path d="M12 3c2 3 3 5 0 8-3-3-2-5 0-8z" fill="#ffb21a" stroke="none" />
              <path d="M3 13h18c0 4-4 7-9 7s-9-3-9-7z" />
            </svg>
            {customOfferText || `Diwali Special · up to ${activeOffer?.offerPercentage || 57}% off`}
          </span>
        </div>
      </div>

      {/* Admin-managed banner image, falling back to the festive artwork */}
      <div className="relative z-10 overflow-hidden rounded-[32px]" style={{ height: "600px" }}>
        {!customHeroSlide?.image && (
          <div className="h-full w-full" dangerouslySetInnerHTML={{ __html: lanternSvg }} />
        )}
      </div>

      {/* Blend the purple hero into the cream product section below */}
      <div
        aria-hidden="true"
        className="absolute left-0 right-0 bottom-0 pointer-events-none"
        style={{
          height: "260px",
          zIndex: 1,
          background:
            "linear-gradient(to bottom, rgba(255,247,234,0) 0%, rgba(255,247,234,.55) 55%, rgba(255,247,234,.9) 80%, #fff7ea 100%)",
        }}
      />
    </section>
  );
};

export default DiwaliHero;
