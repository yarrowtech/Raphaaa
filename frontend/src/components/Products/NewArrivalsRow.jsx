import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { cachedGet } from "../../utils/httpCache";
import { displayColorName } from "../../utils/colorCatalog";

const rupees = (n) => `₹${Math.floor(Number(n)).toLocaleString("en-IN")}`;
const photo = (p) => {
  const url = p.colorVariants?.[0]?.images?.[0]?.url || p.images?.[0]?.url || "";
  return /res\.cloudinary\.com\/.+\/upload\//.test(url) ? url.replace("/upload/", "/upload/f_auto,q_auto,c_fill,g_auto,w_400,h_400/") : url;
};

// Card widths: half the page (three cards) or the full page (six cards).
const HALF = "lg:w-[calc((100%-12px)/2)] xl:w-[calc((100%-24px)/3)]";
const FULL = "lg:w-[calc((100%-48px)/5)] xl:w-[calc((100%-60px)/6)]";

const Card = ({ product, badge, width, wished, onToggleWish }) => {
  const mrp = Number(product.price);
  const price = Number(product.displayPrice || product.discountPrice || product.price);
  const off = price < mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const url = `/product/${(product.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${product._id}`;
  return (
    <article className={`relative w-[156px] shrink-0 snap-start overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition-shadow hover:shadow-md sm:w-[176px] ${width}`}>
      <Link to={url} className="block">
        <div className="relative aspect-square bg-gray-100 xl:aspect-[10/9]">
          <img src={photo(product)} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
          {badge && <span className="absolute left-2 top-2 rounded-full bg-[#C2134B] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">{badge}</span>}
          {product.numReviews > 0 && product.rating > 0 && (
            <span className="absolute bottom-0 left-0 rounded-tr-lg bg-white px-2 pt-1 text-[11px] font-bold text-[#111111]">
              <span aria-hidden className="text-amber-500">★</span> {Number(product.rating).toFixed(1)} <span className="font-medium text-gray-500">({product.numReviews})</span>
            </span>
          )}
        </div>
        <div className="px-2.5 pb-2.5 pt-2">
          <h3 className="truncate text-[12px] font-bold text-[#111111]">{product.name}</h3>
          <p className="mt-0.5 whitespace-nowrap text-[14px] font-extrabold text-[#111111]">
            {rupees(price)}
            {off > 0 && <><s className="ml-1.5 text-[11px] font-medium text-gray-500">{rupees(mrp)}</s><span className="ml-1.5 text-[11px] font-bold text-red-600">{off}% OFF</span></>}
          </p>
          <p className="mt-1.5 flex h-3 gap-1.5">
            {(product.colorVariants || []).slice(0, 5).map((c, i) => (
              <span key={i} title={displayColorName(c.colorName, c.color)} className="h-3 w-3 rounded-full border border-black/15" style={{ background: c.color }} />
            ))}
          </p>
        </div>
      </Link>
      <button
        type="button"
        onClick={(e) => onToggleWish(e, product)}
        aria-pressed={wished}
        aria-label={`${wished ? "Remove" : "Add"} ${product.name} ${wished ? "from" : "to"} wishlist`}
        className="absolute right-1.5 top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm"
      >
        <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill={wished ? "#E11B22" : "none"} stroke={wished ? "#E11B22" : "#111111"} strokeWidth="1.8" strokeLinejoin="round">
          <path d="M12 20.5s-7.5-4.6-9.4-9.1C1.2 7.9 3.4 4.5 6.9 4.5c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.5 0 5.7 3.4 4.3 6.9-1.9 4.5-9.4 9.1-9.4 9.1z" />
        </svg>
      </button>
    </article>
  );
};

/* A titled row of product cards that slides sideways. `products` is null while loading. */
export const ProductRow = ({ title, subtitle, viewAllTo, products, defaultBadge = "", fullWidth = false, wishlistItems = [], onToggleWish }) => {
  const width = fullWidth ? FULL : HALF;
  const [bestSellers, setBestSellers] = useState([]);
  const listRef = useRef(null);
  const [more, setMore] = useState({ before: false, after: false }); // cards hidden on either side
  const updateMore = () => {
    const el = listRef.current;
    if (el) setMore({ before: el.scrollLeft > 4, after: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  const count = products?.length || 0;
  useEffect(() => {
    updateMore();
    window.addEventListener("resize", updateMore);
    return () => window.removeEventListener("resize", updateMore);
  }, [count]);
  useEffect(() => {
    let alive = true;
    cachedGet("best-sellers", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/best-seller`), 5 * 60_000)
      .then((list) => { if (alive && Array.isArray(list)) setBestSellers(list.map((p) => String(p.productId))); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const slide = (dir) => listRef.current?.scrollBy({ left: dir * listRef.current.clientWidth, behavior: "smooth" });

  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2 className="shrink-0 text-xl font-extrabold tracking-tight text-[#111111] sm:text-2xl">{title}</h2>
          <p className="truncate text-[12px] text-gray-600 sm:text-[13px]">{subtitle}</p>
        </div>
        <Link to={viewAllTo} className="shrink-0 text-xs font-bold text-sky-600 hover:text-sky-700 sm:text-sm">View All →</Link>
      </div>
      <div className="relative">
        <div ref={listRef} onScroll={updateMore} className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {products === null
            ? Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-[270px] w-[156px] shrink-0 animate-pulse rounded-xl bg-gray-100 sm:w-[176px] lg:w-[calc((100%-24px)/3)]" />)
            : products.map((p) => <Card key={p._id} product={p} badge={bestSellers.includes(String(p._id)) ? "Bestseller" : defaultBadge} width={width} wished={wishlistItems.some((w) => w._id === p._id)} onToggleWish={onToggleWish} />)}
        </div>
        {[[-1, `Previous ${title.toLowerCase()}`, "-left-4", "M15 5l-7 7 7 7", more.before], [1, `Next ${title.toLowerCase()}`, "-right-4", "M9 5l7 7-7 7", more.after]].map(([dir, label, side, d, show]) => show && (
          <button key={label} type="button" aria-label={label} onClick={() => slide(dir)} className={`absolute ${side} top-[38%] hidden h-9 w-9 items-center justify-center rounded-full border border-gray-100 bg-white text-[#111111] shadow-md hover:bg-gray-50 lg:flex`}>
            <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
          </button>
        ))}
      </div>
    </div>
  );
};

/* "New Arrivals" beside the category circles. */
const NewArrivalsRow = (props) => (
  <ProductRow title="New Arrivals" subtitle="Latest styles, just in!" viewAllTo="/collections/all?sortBy=newest" defaultBadge="New" {...props} />
);

export default NewArrivalsRow;
