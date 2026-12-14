import React, { useEffect, useState } from "react";
import axios from "axios";

/**
 * HomeBanner — full-width responsive hero banner. Only shows the
 * admin-managed banner image when one is configured.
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

  if (!customHeroSlide?.image) return null;

  return (
    // Height follows the image's own proportions, so the whole banner is always
    // visible — nothing is cropped off the sides on any screen size.
    <section className="home-banner relative w-full bg-[#111827]">
      <img
        src={customHeroSlide.image}
        alt={customHeroSlide?.title || "Raphaaa"}
        className="block w-full h-auto"
        fetchPriority="high"
      />
    </section>
  );
};

export default HomeBanner;
