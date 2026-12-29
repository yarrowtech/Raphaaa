import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import SearchBar from "../Common/SearchBar";
import useWishlistCount from "../../hooks/useWishlistCount";
import useCartDrawer from "../../hooks/useCartDrawer";

/**
 * Mobile / tablet (< 1024px) header for collection pages:
 *   ← Title                     🔍 ♡ 👜
 *   📍 deliver-to strip (if the user has a saved address)
 *   quick sort chips (scroll sideways)
 *   round category thumbnails (scroll sideways)
 * Replaces the normal navbar on these pages (see UserLayout).
 */
const QUICK = [
  { label: "New Arrivals", sortBy: "newest", icon: "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2 8 12.7 4 8.8l5.5-.8z" },
  { label: "Price: Low to High", sortBy: "priceAsc", icon: "M7 17V5M3 9l4-4 4 4M17 7v12M13 15l4 4 4-4" },
  { label: "Top Rated", sortBy: "popularity", icon: "M12 2l3 6.3 6.9 1-5 4.8 1.2 6.9L12 17.8 5.9 21l1.2-6.9-5-4.8 6.9-1z" },
  { label: "Price: High to Low", sortBy: "priceDesc", icon: "M7 5v12M3 13l4 4 4-4M17 19V7M13 9l4-4 4 4" },
];

const thumb = (url) =>
  /res\.cloudinary\.com\/.+\/upload\//.test(url || "")
    ? url.replace("/upload/", "/upload/f_auto,q_auto,c_fill,g_auto,w_160,h_160/")
    : url;

const Icon = ({ d, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const CollectionMobileHeader = ({ title, compact = false, onBack, showAccount = false }) => {
  const { openCart } = useCartDrawer();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useSelector((s) => s.auth);
  const { cart } = useSelector((s) => s.cart);
  const wishlistCount = useWishlistCount();
  const cartCount = cart?.products?.reduce((n, p) => n + Number(p.quantity || 0), 0) || 0;

  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setSearchOpen(false), [location.pathname, location.search]);
  const [cats, setCats] = useState([]);
  const gender = searchParams.get("gender") || "";
  const activeCategory = searchParams.get("category") || "";
  const activeSort = searchParams.get("sortBy") || "";

  useEffect(() => {
    if (compact) return undefined;
    let alive = true;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/products/category-showcase`, {
        params: { gender: gender || undefined, limit: 12 },
      })
      .then(({ data }) => alive && setCats(Array.isArray(data) ? data : []))
      .catch(() => alive && setCats([]));
    return () => { alive = false; };
  }, [gender, compact]);

  useEffect(() => {
    document.body.style.overflow = searchOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [searchOpen]);

  const setParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  const address = (user?.addresses || []).find((a) => a?.isDefault) || user?.addresses?.[0];

  const goBack = () => (onBack ? onBack() : window.history.length > 1 ? navigate(-1) : navigate("/"));

  return (
    <div className={compact ? "lg:hidden h-14" : "lg:hidden"} style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {/* Top bar */}
      <div className={`${compact ? "fixed inset-x-0" : "sticky"} top-0 z-40 bg-white border-b border-gray-100 shadow-[0_1px_6px_rgba(0,0,0,0.04)]`}>
        <div className="flex items-center h-14 px-2 gap-1">
          <button onClick={goBack} aria-label="Go back" className="w-10 h-10 flex items-center justify-center text-[#111111] rounded-full active:bg-gray-100">
            <Icon d="M19 12H5M11 18l-6-6 6-6" size={24} />
          </button>
          <h1 className="flex-1 min-w-0 truncate text-[17px] font-bold text-[#111111] ml-1">{title}</h1>
          <button onClick={() => setSearchOpen(true)} aria-label="Search" className="w-10 h-10 flex items-center justify-center text-[#111111] rounded-full active:bg-gray-100">
            <Icon d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5" />
          </button>
          {showAccount ? (
            <Link to="/profile" aria-label="Account" className="w-10 h-10 flex items-center justify-center text-[#111111] rounded-full active:bg-gray-100">
              <Icon d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
            </Link>
          ) : (
          <Link to="/wishlist" aria-label={`Wishlist, ${wishlistCount} items`} className="relative w-10 h-10 flex items-center justify-center text-[#111111] rounded-full active:bg-gray-100">
            <Icon d="M12 20.5s-7.5-4.6-9.4-9.1C1.2 7.9 3.4 4.5 6.9 4.5c2 0 3.5 1.1 5.1 3 1.6-1.9 3.1-3 5.1-3 3.5 0 5.7 3.4 4.3 6.9-1.9 4.5-9.4 9.1-9.4 9.1z" />
            {wishlistCount > 0 && (
              <span className="absolute top-1 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#E11B22] text-white text-[9px] font-bold leading-4 text-center">
                {wishlistCount > 99 ? "99+" : wishlistCount}
              </span>
            )}
          </Link>
          )}
          <button type="button" onClick={openCart} aria-label={`Cart, ${cartCount} items`} className="relative w-10 h-10 flex items-center justify-center text-[#111111] rounded-full active:bg-gray-100">
            <Icon d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" />
            {cartCount > 0 && (
              <span className="absolute top-1 right-0.5 min-w-4 h-4 px-1 rounded-full bg-[#E11B22] text-white text-[9px] font-bold leading-4 text-center">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {!compact && (<>
      {/* Deliver-to strip */}
      {address && (
        <Link to="/profile" className="flex items-center gap-2 px-4 py-2.5 bg-sky-50 text-[13px] text-gray-700">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="#374151"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" /></svg>
          <span className="truncate">
            <b className="text-[#111111]">{address.city}</b>
            {" - "}
            {[address.state, address.postalCode].filter(Boolean).join(" ")}
          </span>
          <svg className="ml-auto shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2"><path d="M6 9l6 6 6-6" /></svg>
        </Link>
      )}

      {/* Quick sort chips */}
      <div className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {QUICK.map((q) => {
          const active = activeSort === q.sortBy;
          return (
            <button
              key={q.sortBy}
              onClick={() => setParam("sortBy", active ? "" : q.sortBy)}
              aria-pressed={active}
              className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-[13px] font-semibold whitespace-nowrap transition ${
                active ? "bg-sky-600 border-sky-600 text-white" : "bg-white border-gray-300 text-[#111111]"
              }`}
            >
              <Icon d={q.icon} size={16} />
              {q.label}
            </button>
          );
        })}
      </div>

      {/* Round category thumbnails */}
      {cats.length > 0 && (
        <div className="flex gap-3 overflow-x-auto px-4 pt-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {cats.map((c) => {
            const active = activeCategory === c.category;
            return (
              <button
                key={c.category}
                onClick={() => setParam("category", active ? "" : c.category)}
                aria-pressed={active}
                className="shrink-0 w-[76px] flex flex-col items-center gap-1.5"
              >
                <span className={`w-[68px] h-[68px] rounded-full overflow-hidden bg-gray-100 ring-2 transition ${active ? "ring-sky-500" : "ring-transparent"}`}>
                  {c.image && <img src={thumb(c.image)} alt="" loading="lazy" className="w-full h-full object-cover object-top" />}
                </span>
                <span className={`text-[12px] leading-tight text-center line-clamp-2 ${active ? "font-bold text-sky-700" : "font-semibold text-[#111111]"}`}>
                  {c.category}
                </span>
              </button>
            );
          })}
        </div>
      )}

      </>)}

      {/* Full-screen search */}
      {searchOpen && (
        <div className="storefront-mobile-search fixed inset-0 z-[100] bg-white overflow-y-auto" role="dialog" aria-modal="true" aria-label="Search">
          <div className="relative px-3 pt-3 pb-6">
            <button
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="absolute left-3 top-[16px] z-10 w-9 h-9 flex items-center justify-center rounded-full hover:bg-[#F5F5F6]"
            >
              <Icon d="M15 18l-6-6 6-6" />
            </button>
            <SearchBar variant="pillDesktop" autoFocus fullscreen className="w-full" />
          </div>
        </div>
      )}
    </div>
  );
};

export default CollectionMobileHeader;
