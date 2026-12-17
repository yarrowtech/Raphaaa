import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import LandingProductCard from "./LandingProductCard";

/**
 * LandingProductSection — matches the reference's #shop / #shirts sections
 * literally: 1436px content width, 920px height, padding "80px 80px 0",
 * gap 32px; kicker 12/700/0.12em/#707072, heading 40/48/800/-0.02em;
 * pager 44x44 radius-4 border #D4D5D9; filter chips h44 radius-full border
 * #7DD3FC; 4-col grid gap 24px.
 */
const LandingProductSection = ({
  kicker,
  heading,
  products = [],
  loading,
  error,
  filters = [],
  activeFilter,
  onFilterChange,
  wishlistItems = [],
  onToggleWish,
  viewAllTo = "/collections/all",
  background, // CSS background value for the section (first vs second section differ)
  borderTop,
  hideHeadingOnMobile = false, // hide heading + page arrows below 1024px (mobile / tablet)
}) => {
  const PER_PAGE = 4;
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(products.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = products.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  useEffect(() => { setPage(1); }, [activeFilter]);

  return (
    <section
      className="landing-product-section w-full flex flex-col"
      style={{
        width: "100%",
        minHeight: "920px",
        padding: "80px 80px 0",
        gap: "32px",
        background: background || "#ffffff",
        borderTop: borderTop || "none",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
      }}
    >
      <div className="flex flex-col" style={{ gap: "20px" }}>
        <div className={`landing-section-heading flex justify-between items-end ${hideHeadingOnMobile ? "hidden lg:flex" : ""}`}>
          <div className="flex flex-col" style={{ gap: "8px" }}>
            <div style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.12em", color: "#707072" }}>
              {kicker}
            </div>
            <h2 className="m-0" style={{ fontSize: "40px", lineHeight: "48px", fontWeight: 800, letterSpacing: "-0.02em", color: "#111111" }}>
              {heading}
            </h2>
          </div>

        </div>

        {filters.length > 0 && (
          <div
            className="landing-filter-chips flex flex-nowrap items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-1 px-1 py-1"
            style={{ gap: "8px" }}
          >
            {filters.map((f) => {
              const active = activeFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => onFilterChange?.(f.value)}
                  aria-pressed={active}
                  className={`shrink-0 whitespace-nowrap inline-flex items-center gap-2 h-10 px-4 rounded-full text-[13px] font-semibold border transition-all duration-200 ${
                    active
                      ? "bg-linear-to-r from-sky-500 to-indigo-600 border-transparent text-white shadow-md shadow-sky-200"
                      : "bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100 hover:border-sky-300"
                  }`}
                >
                  {f.label}
                  {typeof f.count === "number" && (
                    <span className={`text-[11px] font-bold ${active ? "text-white/80" : "text-sky-600"}`}>{f.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {loading ? (
        <div className="landing-product-grid grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "24px" }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="bg-gray-100" style={{ height: "400px", marginBottom: "12px" }} />
              <div className="h-3 bg-gray-100 w-1/3 mb-2" />
              <div className="h-3 bg-gray-100 w-2/3" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="py-16 text-center text-[#707072] text-sm">Unable to load this collection. Please try again later.</div>
      ) : pageItems.length === 0 ? (
        <div className="py-16 text-center text-[#707072] text-sm">No products found in this collection yet.</div>
      ) : (
        <div className="landing-product-grid grid" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "24px" }}>
          {pageItems.map((p) => (
            <LandingProductCard
              key={p._id}
              product={p}
              wishlistItems={wishlistItems}
              onToggleWish={onToggleWish}
            />
          ))}
        </div>
      )}

      <div className="text-center" style={{ paddingTop: "8px", paddingBottom: "32px" }}>
        <Link
          to={viewAllTo}
          className="inline-flex items-center font-bold"
          style={{ gap: "6px", fontSize: "13px", color: "#111111" }}
        >
          View all →
        </Link>
      </div>
    </section>
  );
};

export default LandingProductSection;
