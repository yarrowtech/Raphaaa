import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { prettyColorLabel } from "../../utils/colorCatalog";

/**
 * Full-screen filter page for mobile / tablet (Myntra-style):
 * left = filter types, right = options with counts, bottom = CLOSE | APPLY.
 * Selections are staged locally and only written to the URL on APPLY.
 */
const TABS = [
  { key: "category", label: "Categories", facet: "categories", multi: true, searchable: false },
  { key: "size", label: "Size", facet: "sizes", multi: true, searchable: true },
  { key: "price", label: "Price" },
  { key: "brand", label: "Brand", facet: "brands", multi: true, searchable: true },
  { key: "color", label: "Color", facet: "colors", multi: true, searchable: true },
  { key: "minDiscount", label: "Discount Range" },
];

const SIZE_ORDER = ["3XS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "5XL"];
const sortSizes = (a, b) => {
  const ia = SIZE_ORDER.indexOf(String(a._id).toUpperCase());
  const ib = SIZE_ORDER.indexOf(String(b._id).toUpperCase());
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return String(a._id).localeCompare(String(b._id), undefined, { numeric: true });
};

const labelOf = (key, v) => (key === "color" ? prettyColorLabel(v) || v : v);
const split = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const Check = ({ on }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={on ? "#0284c7" : "#cbd5e1"} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const MobileFilterPanel = ({ open, onClose }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState("category");
  const [facets, setFacets] = useState(null);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({});

  // Reset the draft from the URL each time the panel opens.
  useEffect(() => {
    if (!open) return;
    setDraft({
      category: split(searchParams.get("category")),
      size: split(searchParams.get("size")),
      brand: split(searchParams.get("brand")),
      color: split(searchParams.get("color")),
      minPrice: searchParams.get("minPrice") || "",
      maxPrice: searchParams.get("maxPrice") || "",
      minDiscount: searchParams.get("minDiscount") || "",
    });
    setQuery("");
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Options + counts for the current gender / search / collection.
  useEffect(() => {
    if (!open) return;
    const base = new URLSearchParams();
    ["gender", "search", "collection"].forEach((k) => searchParams.get(k) && base.set(k, searchParams.get(k)));
    const ctrl = new AbortController();
    fetch(`${import.meta.env.VITE_BACKEND_URL}/api/products/facets?${base}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then(setFacets)
      .catch(() => {});
    return () => ctrl.abort();
  }, [open, searchParams]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const priceMax = Math.max(100, Math.ceil(Number(facets?.price?.max || 5000) / 100) * 100);
  const lo = Number(draft.minPrice || 0);
  const hi = Number(draft.maxPrice || priceMax);

  const active = TABS.find((t) => t.key === tab);
  const options = useMemo(() => {
    if (!active?.facet || !facets) return [];
    let list = [...(facets[active.facet] || [])].filter((o) => o._id);
    if (active.key === "size") list.sort(sortSizes);
    else if (active.key !== "category") list.sort((a, b) => String(labelOf(active.key, a._id)).localeCompare(String(labelOf(active.key, b._id))));
    if (query.trim()) list = list.filter((o) => String(labelOf(active.key, o._id)).toLowerCase().includes(query.trim().toLowerCase()));
    return list;
  }, [active, facets, query]);

  const toggle = (key, value) =>
    setDraft((d) => {
      const cur = d[key] || [];
      return { ...d, [key]: cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value] };
    });

  const countFor = (key) => {
    if (key === "price") return draft.minPrice || draft.maxPrice ? 1 : 0;
    if (key === "minDiscount") return draft.minDiscount ? 1 : 0;
    return (draft[key] || []).length;
  };

  const apply = () => {
    const next = new URLSearchParams(searchParams);
    ["category", "size", "brand", "color"].forEach((k) =>
      draft[k]?.length ? next.set(k, draft[k].join(",")) : next.delete(k)
    );
    lo > 0 ? next.set("minPrice", String(lo)) : next.delete("minPrice");
    hi < priceMax ? next.set("maxPrice", String(hi)) : next.delete("maxPrice");
    draft.minDiscount ? next.set("minDiscount", draft.minDiscount) : next.delete("minDiscount");
    setSearchParams(next);
    onClose();
  };

  const clearAll = () =>
    setDraft({ category: [], size: [], brand: [], color: [], minPrice: "", maxPrice: "", minDiscount: "" });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-white flex flex-col lg:hidden" role="dialog" aria-modal="true" aria-label="Filters" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      {/* Header */}
      <div className="flex items-center justify-between h-14 px-5 border-b border-gray-200 shrink-0">
        <h2 className="text-[15px] font-bold uppercase tracking-wide text-[#282c3f]">Filters</h2>
        <button onClick={clearAll} className="text-[13px] font-bold uppercase text-sky-600">Clear all</button>
      </div>

      <div className="flex flex-1 min-h-0">
        {/* Left: filter types */}
        <nav className="w-[36%] max-w-[180px] bg-[#f5f5f6] overflow-y-auto shrink-0">
          {TABS.map((t) => {
            const on = t.key === tab;
            const n = countFor(t.key);
            return (
              <button
                key={t.key}
                onClick={() => { setTab(t.key); setQuery(""); }}
                className={`relative w-full text-left px-4 py-4 text-[14px] border-b border-[#eaeaec] ${
                  on ? "bg-white font-bold text-[#282c3f]" : "text-[#3e4152]"
                }`}
              >
                {on && <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-sky-500" />}
                {t.label}
                {n > 0 && (
                  <span className="ml-1.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-sky-500 text-white text-[10px] font-bold align-middle">
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: options */}
        <div className="flex-1 overflow-y-auto px-4 py-2">
          {active?.searchable && (
            <div className="sticky top-0 bg-white pt-2 pb-2 z-10">
              <label className="flex items-center gap-2 h-11 px-3 rounded-md border border-gray-200 bg-[#f5f5f6]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94969f" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search by ${active.label}`}
                  className="flex-1 bg-transparent outline-none text-[14px]"
                />
              </label>
            </div>
          )}

          {!facets && <p className="py-6 text-sm text-gray-400">Loading…</p>}

          {/* List filters */}
          {facets && active?.facet && (
            options.length ? (
              <ul>
                {options.map(({ _id: value, count }) => {
                  const on = (draft[tab] || []).includes(value);
                  return (
                    <li key={value}>
                      <button
                        onClick={() => toggle(tab, value)}
                        aria-pressed={on}
                        className="w-full flex items-center gap-3 py-4 border-b border-[#f0f0f2] text-left"
                      >
                        <Check on={on} />
                        {tab === "color" && (
                          <span className="w-7 h-4 rounded-sm border border-black/10 shrink-0" style={{ background: String(value) }} />
                        )}
                        <span className={`flex-1 text-[15px] ${on ? "font-bold text-[#282c3f]" : "text-[#282c3f]"}`}>{labelOf(tab, value)}</span>
                        <span className="text-[11px] text-[#94969f] self-start mt-0.5">{count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-6 text-sm text-gray-400">No options</p>
            )
          )}

          {/* Price range */}
          {facets && tab === "price" && (
            <div className="pt-4 px-1">
              <p className="text-[13px] text-[#535766]">Selected price range</p>
              <p className="text-[17px] font-bold text-[#282c3f] mt-1">
                {inr(lo)} - {inr(hi)}{hi >= priceMax ? "+" : ""}
              </p>
              <p className="text-[12px] text-[#94969f] mt-1">{facets.total} products found</p>
              <div className="relative h-10 mt-8 mx-2">
                <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 h-1 rounded bg-gray-200" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 h-1 rounded bg-sky-500"
                  style={{ left: `${(lo / priceMax) * 100}%`, right: `${100 - (hi / priceMax) * 100}%` }}
                />
                {[
                  { v: lo, set: (x) => setDraft((d) => ({ ...d, minPrice: String(Math.min(x, hi - 100)) })) },
                  { v: hi, set: (x) => setDraft((d) => ({ ...d, maxPrice: String(Math.max(x, lo + 100)) })) },
                ].map((h, i) => (
                  <input
                    key={i}
                    type="range"
                    min={0}
                    max={priceMax}
                    step={100}
                    value={h.v}
                    onChange={(e) => h.set(Number(e.target.value))}
                    aria-label={i ? "Maximum price" : "Minimum price"}
                    className="mf-range absolute inset-0 w-full appearance-none bg-transparent pointer-events-none"
                  />
                ))}
              </div>
            </div>
          )}

          {/* Discount */}
          {facets && tab === "minDiscount" && (
            facets.discounts?.length ? (
              <ul>
                {facets.discounts.map(({ min, count }) => {
                  const on = String(draft.minDiscount) === String(min);
                  return (
                    <li key={min}>
                      <button
                        onClick={() => setDraft((d) => ({ ...d, minDiscount: on ? "" : String(min) }))}
                        aria-pressed={on}
                        className="w-full flex items-center gap-3 py-4 border-b border-[#f0f0f2] text-left"
                      >
                        <Check on={on} />
                        <span className={`flex-1 text-[15px] text-[#282c3f] ${on ? "font-bold" : ""}`}>{min}% and higher</span>
                        <span className="text-[11px] text-[#94969f] self-start mt-0.5">{count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-6 text-sm text-gray-400">No discounted products right now</p>
            )
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="flex h-14 border-t border-gray-200 shrink-0" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <button onClick={onClose} className="flex-1 text-[14px] font-semibold uppercase tracking-wide text-[#282c3f]">
          Close
        </button>
        <span className="w-px my-3 bg-gray-200" />
        <button onClick={apply} className="flex-1 text-[14px] font-bold uppercase tracking-wide text-sky-600">
          Apply
        </button>
      </div>
    </div>
  );
};

export default MobileFilterPanel;
