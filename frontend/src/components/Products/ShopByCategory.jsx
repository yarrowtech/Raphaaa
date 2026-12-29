import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import NewArrivalsRow from "./NewArrivalsRow";

/**
 * "Shop by Category" under the hero: round shortcuts beside the new arrivals, then one row per gender (Men, then Women),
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

const MAX_CIRCLES = 10;
const CIRCLE = "shrink-0 w-[76px] sm:w-[92px] lg:w-full lg:max-w-[96px]";

const photoOf = (p) => p.images?.[0]?.url || p.colorVariants?.[0]?.images?.[0]?.url;

/* Men and Women, then the biggest categories of both in turn. Each shows its newest product. */
const circles = (data, newest) => {
  const genders = ROWS.filter(({ gender }) => data[gender]?.length);
  const list = [];
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    for (const gender of ["Women", "Men"]) {
      const item = data[gender]?.[i];
      const name = item?.category.trim().toLowerCase();
      if (!item || seen.has(name)) continue;
      seen.add(name);
      const same = ROWS.map((r) => data[r.gender]?.find((x) => x.category.trim().toLowerCase() === name)).filter(Boolean);
      const inBoth = same.length === ROWS.length;
      list.push({
        label: item.category,
        image: same.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt))[0].image,
        to: `/collections/all?${inBoth ? "" : `gender=${gender}&`}category=${encodeURIComponent(item.category)}`,
      });
    }
  }
  const shown = list.slice(0, MAX_CIRCLES - genders.length);
  const used = new Set(shown.map((c) => c.image));
  const genderCircles = genders.map(({ gender, label }) => {
    // The newest product whose photo isn't in another circle already.
    const photos = (newest[gender] || []).map(photoOf).filter(Boolean);
    return { label, image: photos.find((url) => !used.has(url)) || photos[0] || data[gender][0].image, to: `/collections/all?gender=${gender}` };
  });
  return [...genderCircles, ...shown];
};

const CategoryCircle = ({ label, image, to }) => (
  <Link to={to} className={`${CIRCLE} group text-center`}>
    <span className="block aspect-square overflow-hidden rounded-full bg-[#F3E9E4]">
      {image && <img src={toThumb(image).replace("w_360,h_420", "w_240,h_240")} alt="" loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />}
    </span>
    <span className="mt-2 line-clamp-2 text-[12px] font-semibold leading-tight text-[#111111] sm:text-[13px]">{label}</span>
  </Link>
);

/* The newest of each gender in turn. */
const newArrivals = (newest) => {
  const lists = ["Women", "Men"].map((g) => newest[g]);
  if (lists.some((l) => !l)) return null;
  return Array.from({ length: MAX_CIRCLES }).flatMap((_, i) => lists.map((l) => l[i])).filter(Boolean).slice(0, 12);
};

const ShopByCategory = ({ wishlistItems, onToggleWish }) => {
  const [data, setData] = useState({});
  const [newest, setNewest] = useState({});

  useEffect(() => {
    ROWS.forEach(({ gender }) => {
      axios
        .get(`${import.meta.env.VITE_BACKEND_URL}/api/products/category-showcase?gender=${gender}&limit=6`)
        .then(({ data: rows }) => setData((d) => ({ ...d, [gender]: Array.isArray(rows) ? rows : [] })))
        .catch(() => setData((d) => ({ ...d, [gender]: [] })));
      axios
        .get(`${import.meta.env.VITE_BACKEND_URL}/api/products`, { params: { gender, sortBy: "newest", limit: MAX_CIRCLES } })
        .then(({ data: products }) => setNewest((n) => ({ ...n, [gender]: Array.isArray(products) ? products : [] })))
        .catch(() => setNewest((n) => ({ ...n, [gender]: [] })));
    });
  }, []);

  const rows = ROWS.filter(({ gender }) => data[gender] === undefined || data[gender].length > 0);
  if (!rows.length) return null;
  const loading = ROWS.some(({ gender }) => data[gender] === undefined || newest[gender] === undefined);

  return (
    <section className="w-full bg-white py-8 sm:py-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
        <div className="mb-8 grid gap-8 lg:grid-cols-2 lg:gap-10">
        <div className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">Shop by Category</h2>
          <Link to="/collections/all" className="shrink-0 text-xs font-bold text-sky-600 hover:text-sky-700 sm:text-sm">View All →</Link>
        </div>

        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1 sm:gap-4 lg:mx-0 lg:grid lg:grid-cols-5 lg:justify-items-center lg:gap-x-3 lg:gap-y-5 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {loading
            ? Array.from({ length: MAX_CIRCLES }).map((_, i) => <div key={i} className={`${CIRCLE} animate-pulse rounded-full bg-gray-100 aspect-square`} />)
            : circles(data, newest).map((circle) => <CategoryCircle key={circle.to} {...circle} />)}
        </div>
        </div>
        <NewArrivalsRow products={newArrivals(newest)} wishlistItems={wishlistItems} onToggleWish={onToggleWish} />
        </div>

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
