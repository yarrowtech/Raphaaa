import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";

/**
 * "Shop by Category" strip under the hero: one row per gender (Men, then Women),
 * compact cards with a cover photo, category name, offer/price line and "Shop Now".
 * Scrolls sideways on phones, 6-up grid on desktop.
 */
const ROWS = [
  { gender: "Men", label: "Men" },
  { gender: "Women", label: "Women" },
];

const toThumb = (url) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url || "")
    ? url.replace("/upload/", "/upload/f_auto,q_auto,c_fill,g_auto,w_360,h_420/")
    : url;

const offerLine = ({ minOff, maxOff, minPrice }) => {
  if (maxOff > 0) return minOff > 0 && minOff !== maxOff ? `${minOff}-${maxOff}% OFF` : `UP TO ${maxOff}% OFF`;
  if (minPrice > 0) return `From ₹${Number(minPrice).toLocaleString("en-IN")}`;
  return "New Arrivals";
};

const CategoryCard = ({ gender, item }) => (
  <Link
    to={`/collections/all?gender=${gender}&category=${encodeURIComponent(item.category)}`}
    className="group shrink-0 w-[140px] sm:w-[160px] lg:w-auto snap-start rounded-xl p-[5px] bg-linear-to-b from-sky-300 via-sky-400 to-indigo-500 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200"
  >
    <div className="overflow-hidden rounded-lg bg-white aspect-[6/7]">
      {item.image ? (
        <img
          src={toThumb(item.image)}
          alt={item.category}
          loading="lazy"
          className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <div className="w-full h-full bg-sky-50" />
      )}
    </div>
    <div className="px-1 pt-2 pb-1.5 text-center text-white">
      <p className="text-[12px] sm:text-[13px] font-semibold leading-tight truncate">{item.category}</p>
      <p className="text-[15px] sm:text-[17px] font-extrabold leading-tight mt-0.5 tracking-tight">{offerLine(item)}</p>
      <p className="text-[12px] font-bold mt-0.5 opacity-95 group-hover:underline">Shop Now</p>
    </div>
  </Link>
);

const ShopByCategory = () => {
  const [data, setData] = useState({});

  useEffect(() => {
    ROWS.forEach(({ gender }) => {
      axios
        .get(`${import.meta.env.VITE_BACKEND_URL}/api/products/category-showcase?gender=${gender}&limit=6`)
        .then(({ data: rows }) => setData((d) => ({ ...d, [gender]: Array.isArray(rows) ? rows : [] })))
        .catch(() => setData((d) => ({ ...d, [gender]: [] })));
    });
  }, []);

  const rows = ROWS.filter(({ gender }) => data[gender] === undefined || data[gender].length > 0);
  if (!rows.length) return null;

  return (
    <section className="w-full bg-white py-8 sm:py-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
        <h2 className="text-center text-2xl sm:text-3xl font-extrabold tracking-tight uppercase mb-6 sm:mb-8">
          <span className="text-[#111111]">Shop by </span>
          <span className="bg-linear-to-r from-sky-500 to-indigo-600 bg-clip-text text-transparent">Category</span>
        </h2>

        <div className="space-y-7">
          {rows.map(({ gender, label }) => (
            <div key={gender}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm sm:text-base font-extrabold uppercase tracking-widest text-[#111111]">{label}</h3>
                <Link
                  to={`/collections/all?gender=${gender}`}
                  className="text-xs sm:text-sm font-bold text-sky-600 hover:text-sky-700"
                >
                  View all →
                </Link>
              </div>

              <div className="flex lg:grid lg:grid-cols-6 gap-3 sm:gap-4 overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-2 -mx-4 px-4 lg:mx-0 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {data[gender] === undefined
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="shrink-0 w-[140px] sm:w-[160px] lg:w-auto rounded-xl bg-gray-100 animate-pulse aspect-[6/9]" />
                    ))
                  : data[gender].map((item) => <CategoryCard key={item.category} gender={gender} item={item} />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ShopByCategory;
