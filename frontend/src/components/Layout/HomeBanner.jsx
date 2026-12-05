import React, { useEffect, useState } from "react";
import axios from "axios";
import heroImg from "../../assets/heroimg.webp";

/**
 * HomeBanner — full-width responsive hero banner. Shows the admin-managed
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
      className="home-banner relative overflow-hidden w-full"
      style={{ height: "clamp(380px, 75vw, 700px)", background: "#111827" }}
    >
      <img
        src={customHeroSlide?.image || heroImg}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: "center" }}
      />
    </section>
  );
};

export default HomeBanner;
