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
    // Phones: a taller, centre-cropped banner so it isn't a thin strip.
    // sm and up: height follows the image's own proportions (nothing cropped).
    <section className="home-banner relative w-full bg-[#111827]">
      <img
        src={customHeroSlide.image}
        alt={customHeroSlide?.title || "Raphaaa"}
        className="block w-full h-[62vw] min-h-[240px] max-h-[480px] object-cover object-center sm:h-auto sm:min-h-0 sm:max-h-none sm:object-contain"
        fetchPriority="high"
      />
    </section>
  );
};

export default HomeBanner;
