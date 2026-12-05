import React, { useEffect, useState } from "react";
import axios from "axios";
import heroImg from "../../assets/heroimg.webp";

/**
 * HomeBanner — 700px full-width hero banner. Shows the admin-managed
 * banner image when set, otherwise a plain default banner image.
 */
const HomeBanner = () => {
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
      className="home-banner relative overflow-hidden grid items-center w-full"
      style={{
        height: "700px",
        width: "100%",
        padding: "56px 80px 0",
        gridTemplateColumns: "minmax(0, 1fr) 620px",
        gap: "40px",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
        background: "#111827",
      }}
    >
      <div className="absolute inset-0 z-0" aria-hidden="true">
        <img
          src={customHeroSlide?.image || heroImg}
          alt=""
          className="h-full w-full object-cover"
          style={{ objectPosition: "center" }}
        />
      </div>

      {/* Text column intentionally left empty — banner visuals only */}
      <div className="relative z-20" aria-hidden="true" />

      <div className="relative z-10 overflow-hidden rounded-[32px]" style={{ height: "600px" }} />
    </section>
  );
};

export default HomeBanner;
