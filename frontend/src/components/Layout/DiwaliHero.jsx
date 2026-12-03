import React, { useEffect, useState } from "react";
import axios from "axios";
import sparklesSvg from "../../assets/diwali-hero-sparkles.svg?raw";
import lightStringSvg from "../../assets/diwali-hero-lightstring.svg?raw";
import lanternSvg from "../../assets/diwali-hero-lantern.svg?raw";

/**
 * DiwaliHero — matches Reference/Landing Page 2 Diwali/Main.dc.html #top
 * section literally: fixed 1436px content width (capped, fluid below that),
 * 700px height, padding "56px 80px 0", grid-template-columns
 * "minmax(0,1fr) 620px", gap 40px, the radial purple gradient, the gold
 * top accent bar, twinkling bulbs, hanging light string, the lantern/rangoli
 * artwork and the diya row fading into the next section.
 */
const DiwaliHero = () => {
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

      {/* Text column intentionally left empty — banner visuals only */}
      <div className="relative z-20" aria-hidden="true" />

      {/* Admin-managed banner image, falling back to the festive artwork */}
      <div className="relative z-10 overflow-hidden rounded-[32px]" style={{ height: "600px" }}>
        {!customHeroSlide?.image && (
          <div className="h-full w-full" dangerouslySetInnerHTML={{ __html: lanternSvg }} />
        )}
      </div>
    </section>
  );
};

export default DiwaliHero;
