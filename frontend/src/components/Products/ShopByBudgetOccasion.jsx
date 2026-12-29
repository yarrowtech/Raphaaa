import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ALL_OCCASIONS, OCCASIONS, occasionUrl } from "../../utils/occasions";

const BUDGETS = [
  { max: 299, box: "from-[#FFF3DC] to-[#FCE6BF]", text: "text-[#5B2A06]" },
  { max: 499, box: "from-[#E3F2FD] to-[#C9E4F8]", text: "text-[#0B2E59]" },
  { max: 699, box: "from-[#FFE3E8] to-[#FBCBD4]", text: "text-[#6B0F1E]" },
  { max: 999, box: "from-[#EFE8FC] to-[#DDD0F6]", text: "text-[#1E1238]" },
];

const toThumb = (url) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url || "") ? url.replace("/upload/", "/upload/f_auto,q_auto,c_fill,g_auto,w_340,h_400/") : url;

const heading = "text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl";

/* Two small rows side by side, below the Men and Women categories. */
const ShopByBudgetOccasion = () => {
  const [photos, setPhotos] = useState({});

  useEffect(() => {
    let alive = true;
    OCCASIONS.forEach(({ label, cover }) => {
      axios
        .get(`${import.meta.env.VITE_BACKEND_URL}/api/products`, { params: { category: cover, sortBy: "newest", limit: 1 } })
        .then(({ data }) => {
          const url = data?.[0]?.images?.[0]?.url || data?.[0]?.colorVariants?.[0]?.images?.[0]?.url;
          if (alive && url) setPhotos((p) => ({ ...p, [label]: url }));
        })
        .catch(() => {});
    });
    return () => { alive = false; };
  }, []);

  return (
    <section className="w-full bg-white pb-8 sm:pb-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:px-10">
        <div className="min-w-0">
          <h2 className={`${heading} mb-3`}>Shop by Budget</h2>
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {BUDGETS.map(({ max, box, text }) => (
              <Link key={max} to={`/collections/all?maxPrice=${max}`} className={`flex h-[104px] flex-col lg:h-[160px] items-center justify-center rounded-xl bg-linear-to-b ${box} ${text} transition-shadow hover:shadow-md`}>
                <span className="text-[12px] font-semibold">Under</span>
                <span className="text-[19px] font-extrabold leading-tight sm:text-[22px]">₹{max}</span>
                <span className="mt-1.5 whitespace-nowrap text-[10px] font-bold sm:text-[11px]">Shop Now →</span>
              </Link>
            ))}
          </div>
        </div>

        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className={heading}>Shop by Occasion</h2>
            <Link to={occasionUrl(ALL_OCCASIONS)} className="shrink-0 text-xs font-bold text-sky-600 hover:text-sky-700 sm:text-sm">View All →</Link>
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-3 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {OCCASIONS.map((occasion) => (
              <Link key={occasion.label} to={occasionUrl(occasion)} className="group relative h-[160px] w-[124px] shrink-0 overflow-hidden rounded-xl bg-gray-300 sm:w-auto">
                {photos[occasion.label] && <img src={toThumb(photos[occasion.label])} alt="" loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />}
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-linear-to-t from-black/80 to-transparent px-2 pb-2 pt-8 text-[11px] font-bold leading-tight text-white xl:text-[12px]">
                  {occasion.label}<span aria-hidden>→</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ShopByBudgetOccasion;
