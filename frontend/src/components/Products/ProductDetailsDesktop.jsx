import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AiFillHeart, AiOutlineHeart } from "react-icons/ai";
import { FaCartShopping, FaRulerHorizontal, FaStar } from "react-icons/fa6";
import {
  FiBell, FiCheck, FiChevronDown, FiChevronLeft, FiChevronRight, FiChevronUp, FiCopy, FiFeather,
  FiGift, FiHome, FiLayers, FiMapPin, FiMaximize2, FiShare2, FiShield, FiTag, FiTruck, FiZap,
} from "react-icons/fi";
import { LuFlame, LuShirt } from "react-icons/lu";
import BestsellerTag from "../Common/BestsellerTag";

const cx = (...c) => c.filter(Boolean).join(" ");
const inr = (n) => `₹${Math.floor(Number(n) || 0).toLocaleString("en-IN")}`;
const PRIMARY = "bg-sky-500 text-white hover:bg-sky-600";
const DISABLED = "bg-gray-100 text-gray-400 cursor-not-allowed";
const CARD = "rounded-lg border border-gray-200 bg-white";

const Stars = ({ value, className }) => (
  <span className={cx("inline-flex gap-0.5", className)}>
    {[1, 2, 3, 4, 5].map((s) => (
      <FaStar key={s} className={s <= Math.round(value) ? "text-amber-400" : "text-gray-200"} />
    ))}
  </span>
);

/* ── Gallery ─────────────────────────────────────────────── */
const Gallery = ({ product, images, mainImage, onSelect, onOpen, zoom, zoomHandlers, badges, wished, onToggleWish, onShare }) => {
  const thumbs = useRef(null);
  const scroll = (top) => thumbs.current?.scrollBy({ top, behavior: "smooth" });
  const arrow = "w-full h-5 flex items-center justify-center rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-50";
  const round = "w-9 h-9 flex items-center justify-center rounded-full bg-white shadow text-[#17181A] hover:scale-105 transition";
  return (
    <div className="flex gap-3 lg:sticky lg:top-24">
      <div className="w-16 shrink-0 space-y-1.5">
        {images.length > 6 && (
          <button type="button" aria-label="Previous images" onClick={() => scroll(-180)} className={arrow}><FiChevronUp /></button>
        )}
        <div ref={thumbs} data-thumbs className="flex flex-col gap-2 max-h-[490px] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((img, i) => (
            <button
              key={img.url + i}
              type="button"
              onClick={() => onSelect(img.url)}
              aria-label={`Show image ${i + 1}`}
              className={cx("w-16 h-[74px] shrink-0 rounded-lg overflow-hidden bg-gray-100 border-2 transition", mainImage === img.url ? "border-sky-500" : "border-transparent hover:border-sky-200")}
            >
              <img src={img.url} alt={img.altText || `View ${i + 1}`} className="w-full h-full object-cover object-top" />
            </button>
          ))}
        </div>
        {images.length > 6 && (
          <button type="button" aria-label="Next images" onClick={() => scroll(180)} className={arrow}><FiChevronDown /></button>
        )}
      </div>

      <div className="relative flex-1 min-w-0">
        <div
          className={cx("relative w-full aspect-[7/10] overflow-hidden rounded-lg bg-[#ECEAE4] select-none", zoom.active ? "cursor-crosshair" : "cursor-zoom-in")}
          {...zoomHandlers}
          onClick={onOpen}
        >
          <img src={mainImage} alt={product.name} className="w-full h-full object-cover" draggable={false} />
          {zoom.active && (
            <div
              className="absolute pointer-events-none border-2 border-sky-300 bg-sky-300/15 w-1/3 h-1/3"
              style={{ left: `calc(${zoom.x}% - 16.67%)`, top: `calc(${zoom.y}% - 16.67%)` }}
            />
          )}
        </div>
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5 pointer-events-none">
          {badges.map(({ label, className }) => (
            <span key={label} className={cx("rounded px-2 py-0.5 text-[11px] font-bold text-white", className)}>{label}</span>
          ))}
        </div>
        <div className="absolute top-2.5 right-2.5 flex flex-col gap-2">
          <button type="button" onClick={onToggleWish} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} className={cx(round, wished && "text-[#E11B22]")}>
            {wished ? <AiFillHeart className="text-lg" /> : <AiOutlineHeart className="text-lg" />}
          </button>
          <button type="button" onClick={onShare} aria-label="Share" className={round}><FiShare2 /></button>
        </div>
        <button type="button" onClick={onOpen} aria-label="View full screen" className={cx(round, "absolute bottom-2.5 right-2.5")}><FiMaximize2 /></button>
      </div>
    </div>
  );
};

/* ── Coupon strip ────────────────────────────────────────── */
const CouponStrip = ({ offer, applied, onApply }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(offer.couponCode);
      toast.success(`${offer.couponCode} copied`);
    } catch {
      toast.error("Couldn't copy the code");
    }
  };
  const conditions = [
    offer.minCartSubtotal && `min order ${inr(offer.minCartSubtotal)}`,
    offer.newUserOnly && "first order only",
  ].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center gap-3 rounded-lg bg-sky-50 px-3 py-2">
      <FiTag className="shrink-0 text-xl text-sky-600" />
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-bold text-sky-700 truncate">{offer.description || offer.title}</p>
        <p className="text-[11px] text-gray-700 truncate">
          {applied
            ? <><strong className="text-sky-700">{offer.couponCode}</strong> is applied to your cart</>
            : <>Use Code: <strong className="text-sky-700">{offer.couponCode}</strong> at checkout{conditions && ` · ${conditions}`}</>}
        </p>
      </div>
      {applied && <span className="flex items-center gap-1 text-xs font-bold text-emerald-700"><FiCheck strokeWidth={3} /> Applied</span>}
      <button type="button" onClick={onApply} className={cx("text-xs font-bold hover:underline", applied ? "text-gray-500" : "text-sky-700")}>
        {applied ? "Remove" : "Apply"}
      </button>
      {!applied && (
        <button type="button" onClick={copy} className="flex items-center gap-1.5 rounded-md border border-sky-200 bg-white px-2.5 h-7 text-[11px] font-bold text-sky-700 hover:bg-sky-100">
          Copy Code <FiCopy />
        </button>
      )}
    </div>
  );
};

/* ── Reviews ─────────────────────────────────────────────── */
const Reviews = ({ product, reviews, sorted, ratingCounts, sort, setSort, rating, setRating, withPhotos, setWithPhotos, onImage }) => {
  const [showAll, setShowAll] = useState(false);
  const avg = Number(product.rating) || reviews.reduce((n, r) => n + Number(r.rating || 0), 0) / reviews.length;
  const chip = (on) => cx("rounded-full border px-2.5 py-1 text-[11px] font-semibold", on ? "border-sky-500 bg-sky-500 text-white" : "border-gray-200 bg-white hover:border-sky-400");
  return (
    <div className="mt-3 grid grid-cols-12 items-start gap-8 text-[13px]">
      <div className={cx(CARD, "col-span-4 flex items-center gap-6 p-4")}>
        <div>
          <p className="text-2xl font-extrabold leading-none">{avg.toFixed(1)}</p>
          <Stars value={avg} className="mt-1 text-xs" />
          <p className="mt-1 text-[11px] text-gray-500">{reviews.length} review{reviews.length > 1 ? "s" : ""}</p>
        </div>
        <div className="flex-1 space-y-1">
          {ratingCounts.map(({ star, count, percentage }) => (
            <div key={star} className="flex items-center gap-2 text-[11px] text-gray-500">
              <span className="w-5">{star}★</span>
              <span className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden"><span className="block h-full bg-sky-500" style={{ width: `${percentage}%` }} /></span>
              <span className="w-5 text-right">{count}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="col-span-8 min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[5, 4, 3, 2, 1].map((s) => (
            <button key={s} type="button" onClick={() => setRating(rating === s ? null : s)} className={chip(rating === s)}>{s}★</button>
          ))}
          <button type="button" onClick={() => setWithPhotos(!withPhotos)} className={chip(withPhotos)}>With photos</button>
          <select aria-label="Sort reviews" value={sort} onChange={(e) => setSort(e.target.value)} className="ml-auto rounded border border-gray-200 bg-white px-2 py-1 text-[11px]">
            <option value="newest">Newest First</option>
            <option value="highest">Highest Rating</option>
            <option value="lowest">Lowest Rating</option>
          </select>
        </div>
        {!sorted.length && <p className="py-3 text-center text-xs text-gray-500">No reviews match these filters.</p>}
        {(showAll ? sorted : sorted.slice(0, 3)).map((r, i) => (
          <div key={r._id || i} className={cx(CARD, "p-3")}>
            <div className="flex items-center gap-2 text-xs">
              <Stars value={r.rating} className="text-[11px]" />
              <span className="font-semibold">{r.user?.name || "Customer"}</span>
              <span className="ml-auto text-[11px] text-gray-500">{new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
            </div>
            <p className="mt-1.5 text-[13px] text-gray-700">{r.comment}</p>
            {r.image?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {r.image.map((url, n) => (
                  <button key={url + n} type="button" onClick={() => onImage(url)} aria-label={`Open review photo ${n + 1}`} className="w-12 h-12 rounded overflow-hidden">
                    <img src={url} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        {sorted.length > 3 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs font-bold text-sky-700 hover:underline">
            {showAll ? "Show less" : `View all ${sorted.length} reviews`}
          </button>
        )}
      </div>
    </div>
  );
};

/* ── You may also like ───────────────────────────────────── */
const SimilarRow = ({ products, viewAllTo, getCardPrice, isWished, isBestseller, onToggleWish }) => {
  const row = useRef(null);
  const scroll = (dir) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "absolute top-[38%] z-10 w-8 h-8 rounded-full bg-white shadow-md flex items-center justify-center hover:bg-sky-50";
  return (
    <section className="mt-6">
      <div className="mb-3 flex items-center justify-between">
        <SectionTitle>You May Also Like</SectionTitle>
        <Link to={viewAllTo} className="text-xs font-semibold text-sky-600 hover:underline">View All →</Link>
      </div>
      <div className="relative">
        {products.length > 5 && (
          <>
            <button type="button" aria-label="Previous products" onClick={() => scroll(-1)} className={cx(arrow, "-left-4")}><FiChevronLeft /></button>
            <button type="button" aria-label="Next products" onClick={() => scroll(1)} className={cx(arrow, "-right-4")}><FiChevronRight /></button>
          </>
        )}
        <div ref={row} className="flex gap-4 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {products.map((p) => {
            const { price, mrp, percent } = getCardPrice(p);
            const wished = isWished(p._id);
            return (
              <div key={p._id} className={cx(CARD, "relative shrink-0 snap-start w-[calc((100%-64px)/5)] xl:w-[calc((100%-80px)/6)] overflow-hidden hover:border-sky-300 transition")}>
                <Link to={`/product/${String(p.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${encodeURIComponent(p._id)}`} className="block">
                  <div className="relative aspect-[7/8] bg-gray-100">
                    <img src={p.colorVariants?.[0]?.images?.[0]?.url || p.images?.[0]?.url || "/no-image.png"} alt={p.name} loading="lazy" className="w-full h-full object-cover object-top" />
                    {isBestseller(p) && <BestsellerTag size="sm" className="absolute bottom-1.5 left-0" />}
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="text-[10px] uppercase text-gray-500 truncate">{p.brand || "Raphaaa"}</p>
                    <p className="text-xs font-bold truncate">{p.name}</p>
                    {p.rating > 0 && p.numReviews > 0 && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px]"><FaStar className="text-amber-400" />{Number(p.rating).toFixed(1)} ({p.numReviews})</p>
                    )}
                    <p className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="text-sm font-extrabold">{inr(price)}</span>
                      {percent > 0 && <span className="text-[11px] text-gray-500 line-through">{inr(mrp)}</span>}
                      {percent > 0 && <span className="text-[11px] font-bold text-red-600">{percent}% OFF</span>}
                    </p>
                  </div>
                </Link>
                {percent > 0 && <span className="absolute top-1.5 left-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{percent}% OFF</span>}
                <button type="button" onClick={() => onToggleWish(p)} aria-label={wished ? "Remove from wishlist" : "Add to wishlist"} className={cx("absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white shadow flex items-center justify-center", wished && "text-[#E11B22]")}>
                  {wished ? <AiFillHeart /> : <AiOutlineHeart />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

const SectionTitle = ({ children }) => (
  <h2 className="inline-block border-b-2 border-sky-500 pb-1 text-base font-bold">{children}</h2>
);

/* Product page layout for laptops and desktops (lg and up). State and
   handlers live in ProductDetails, which also renders the mobile/tablet page. */
const ProductDetailsDesktop = ({
  product, gallery, pricing, offers, colors, sizes, sizeShake, selectedSize, onSelectSize, onSizeGuide, designName,
  stock, prebookSlot, purchase, delivery, reviewProps, similar,
}) => {
  const reviewsRef = useRef(null);
  const [tab, setTab] = useState("size");
  const [fullDescription, setFullDescription] = useState(false);

  const text = `${product.name} ${product.category}`;
  const fit = text.match(/\b(boxy|over ?sized?|slim|relaxed|regular|loose)\b/i)?.[1];
  const fitLabel = fit ? `${/^over/i.test(fit) ? "Oversized" : fit[0].toUpperCase() + fit.slice(1).toLowerCase()} Fit` : "";
  const hasPrint = /print|graphic/i.test(text);
  const fabric = product.material || product.materialComposition;
  const description = String(product.description || "");
  const longDescription = description.length > 260;
  const reviewCount = reviewProps.reviews.length;
  const origin = product.countryOfOrigin;

  const dims = [product.dimensions?.length, product.dimensions?.width, product.dimensions?.height].map((v) => Number(v) || 0);
  const specs = [
    ["Brand", product.brand],
    ["Material", product.material],
    ["Composition", product.materialComposition],
    ["Fit", fitLabel],
    ["Gender", product.gender],
    ["Category", product.category],
    ["Net Quantity", product.netQuantity],
    ["Country of Origin", origin],
    ["Manufacturer", product.manufacturerInfo],
    ["Dimensions", dims.some(Boolean) && `${dims.join(" × ")} cm`],
    ["Weight", Number(product.weight) > 0 && `${product.weight} gm`],
  ].filter(([, v]) => v);

  const features = [
    { Icon: FiLayers, title: "Quality Fabric", sub: fabric || "Made for everyday wear" },
    { Icon: LuShirt, title: fitLabel || "Easy Fit", sub: "Comfortable & stylish" },
    { Icon: FiFeather, title: hasPrint ? "Printed Design" : "Everyday Style", sub: "Easy to pair" },
    { Icon: FiShield, title: "100% Authentic", sub: origin ? `Made in ${origin}` : "Direct from Raphaaa" },
  ];

  const tabs = [["size", "Size & Fit"], ["fabric", "Fabric & Care"], ["shipping", "Shipping & Returns"]];
  const chart = product.sizeChart || {};
  const collectionUrl = `/collections/all${product.gender ? `?gender=${encodeURIComponent(product.gender)}` : ""}`;
  const categoryUrl = `${collectionUrl}${product.gender ? "&" : "?"}category=${encodeURIComponent(product.category || "")}`;

  return (
    <div className="hidden lg:block bg-white text-[#17181A]">
      <div className="max-w-[1436px] mx-auto px-20 pt-3 pb-6">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs text-gray-600 [&_a:hover]:text-sky-600">
          <Link to="/" className="flex items-center gap-1.5"><FiHome /> Home</Link>
          {product.gender && <><FiChevronRight /><Link to={collectionUrl}>{product.gender}</Link></>}
          {product.category && <><FiChevronRight /><Link to={categoryUrl}>{product.category}</Link></>}
          <FiChevronRight /><span className="text-[#17181A] truncate">{product.name}</span>
        </nav>

        <div className="grid grid-cols-12 gap-8">
          <div className="col-span-5"><Gallery product={product} {...gallery} /></div>

          <div className="col-span-7 min-w-0 space-y-3">
            <div>
              {product.brand && <p className="text-xs uppercase">{product.brand}</p>}
              {/* The mobile markup holds the page's h1 */}
              <p role="heading" aria-level={1} className="text-2xl leading-tight font-extrabold">{product.name}</p>
              {(reviewCount > 0 || product.totalSold > 0 || similar.isBestseller(product)) && (
                <div className="mt-1.5 flex items-center gap-4 text-xs">
                  {reviewCount > 0 && product.rating > 0 && (
                    <button type="button" onClick={() => reviewsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex items-center gap-1">
                      <FaStar className="text-amber-400 text-sm" /><strong>{Number(product.rating).toFixed(1)}</strong> ({reviewCount} reviews)
                    </button>
                  )}
                  {product.totalSold > 0 && <span className="flex items-center gap-1 font-semibold"><LuFlame className="text-orange-500 text-sm" />{product.totalSold} sold</span>}
                  {similar.isBestseller(product) && <BestsellerTag />}
                </div>
              )}
              <div className="mt-1.5 flex items-center gap-3">
                <span className="text-[26px] leading-tight font-extrabold">{inr(pricing.price)}</span>
                {pricing.discounted && (
                  <>
                    <span className="text-sm text-gray-500 line-through">{inr(pricing.original)}</span>
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[13px] font-bold text-red-600">{pricing.percent}% OFF</span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">You save {inr(pricing.original - pricing.price)}</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-gray-600">
                Inclusive of all taxes
                {product.mrp > pricing.price && <> · MRP <span className="line-through">{inr(product.mrp)}</span></>}
              </p>
            </div>

            {offers.coupons.map((o) => (
              <CouponStrip key={o._id} offer={o} applied={offers.isApplied(o)} onApply={() => offers.onApply(o)} />
            ))}
            {(offers.auto.length > 0 || offers.bankCount > 0) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {offers.auto.map((o) => <span key={o._id} className="flex items-center gap-1 text-emerald-700"><FiCheck />{o.title} (auto-applied)</span>)}
                {offers.bankCount > 0 && (
                  <button type="button" onClick={offers.onBankOffers} className="font-semibold text-sky-700 hover:underline">
                    +{offers.bankCount} bank cashback offer{offers.bankCount > 1 ? "s" : ""}
                  </button>
                )}
              </div>
            )}

            {colors.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs">Colour: <strong>{colors.find((c) => c.active)?.label}</strong></p>
                <div className="flex flex-wrap gap-2.5">
                  {colors.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={c.onSelect}
                      title={c.label}
                      aria-label={c.active ? `${c.label}, selected` : c.label}
                      className={cx("relative w-[52px] h-[56px] rounded-lg border-2 bg-gray-100", c.active ? "border-sky-500" : "border-transparent hover:border-sky-200")}
                    >
                      {c.image
                        ? <img src={c.image} alt="" className="w-full h-full rounded-md object-cover object-top" />
                        : <span className="block w-full h-full rounded-md" style={{ backgroundColor: c.value.toLowerCase() }} />}
                      {c.active && <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-sky-500 text-white text-[10px] flex items-center justify-center"><FiCheck strokeWidth={4} /></span>}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {sizes.length > 0 && (
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <p>Size: <strong>{selectedSize}</strong></p>
                  <button type="button" onClick={onSizeGuide} className="flex items-center gap-1.5 font-semibold text-sky-600 hover:underline"><FaRulerHorizontal /> Size Guide</button>
                </div>
                <div data-size-selector key={sizeShake} className={cx("flex flex-wrap gap-2 scroll-mt-24", sizeShake > 0 && "otp-shake")}>
                  {sizes.map(({ size, soldOut }) => (
                    <button
                      key={size}
                      type="button"
                      disabled={soldOut}
                      aria-pressed={selectedSize === size}
                      title={soldOut ? "Out of stock" : size}
                      onClick={() => onSelectSize(size)}
                      className={cx(
                        "min-w-[42px] h-8 px-3 rounded-md border text-xs font-bold transition",
                        soldOut ? "border-gray-200 bg-gray-50 text-gray-400 line-through cursor-not-allowed"
                          : selectedSize === size ? "border-sky-500 bg-sky-500 text-white"
                          : "border-gray-300 bg-white hover:border-sky-500"
                      )}
                    >
                      {size}
                    </button>
                  ))}
                </div>
                {designName && <p className="mt-1.5 text-xs text-gray-600">Design: <strong>{designName}</strong></p>}
              </div>
            )}

            {!purchase.hidden && (
              <p className="flex items-center gap-1.5 text-xs font-medium">
                <span className={cx("w-2 h-2 rounded-full", stock.out ? "bg-red-600" : "bg-emerald-600")} />
                {stock.out ? <span className="text-red-600">Out of Stock</span> : <span className="text-emerald-700">In Stock</span>}
                {!stock.out && stock.left > 0 && stock.left <= 10 && <span className="text-red-600">· Only {stock.left} left!</span>}
              </p>
            )}

            {prebookSlot}

            {!purchase.hidden && (stock.out ? (
              <button type="button" onClick={purchase.onNotify} disabled={purchase.notifyDisabled} className={cx("w-full h-10 rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold", purchase.notifyDisabled ? DISABLED : PRIMARY)}>
                <FiBell /> {purchase.notifyLabel}
              </button>
            ) : (
              <div className="flex gap-3 h-10">
                <div className="flex items-center rounded-lg border border-gray-300">
                  <button type="button" aria-label="Decrease quantity" disabled={purchase.quantity <= 1} onClick={() => purchase.onQuantity("minus")} className="w-9 h-full disabled:opacity-30">−</button>
                  <span className="w-7 text-center text-[13px] font-bold">{purchase.quantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={purchase.quantity >= 10 || purchase.quantity >= stock.left} onClick={() => purchase.onQuantity("plus")} className="w-9 h-full disabled:opacity-30">+</button>
                </div>
                <button type="button" onClick={purchase.onCart} disabled={purchase.cartDisabled} className={cx("flex-[3] rounded-lg flex items-center justify-center gap-2 text-[13px] font-bold transition", purchase.cartDisabled ? DISABLED : PRIMARY)}>
                  <FaCartShopping /> {purchase.cartLabel}
                </button>
                <button type="button" onClick={purchase.onBuy} disabled={purchase.buyDisabled} className={cx("flex-[2] rounded-lg border flex items-center justify-center gap-2 text-[13px] font-bold transition", purchase.buyDisabled ? `border-gray-200 ${DISABLED}` : "border-sky-500 bg-white text-sky-600 hover:bg-sky-50")}>
                  {purchase.buyLabel} <FiZap />
                </button>
              </div>
            ))}

            <div className={cx(CARD, "p-3 space-y-2")}>
              <label htmlFor="desktop-pin" className="flex items-center gap-2 text-xs font-semibold"><FiMapPin className="text-sky-600 text-sm" /> Check delivery &amp; estimated date</label>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); delivery.onCheck(); }}>
                <input id="desktop-pin" inputMode="numeric" maxLength={6} placeholder="Enter 6-digit pincode" value={delivery.pincode} onChange={(e) => delivery.onPincode(e.target.value.replace(/\D/g, "").slice(0, 6))} className="flex-1 min-w-0 h-8 rounded-md border border-gray-300 px-3 text-[13px] outline-none focus:border-sky-500" />
                <button type="submit" disabled={delivery.checking} className={cx("h-8 px-4 rounded-md text-xs font-bold disabled:opacity-60", PRIMARY)}>{delivery.checking ? "Checking…" : "Check"}</button>
              </form>
              {delivery.info && !delivery.info.isDeliverable ? (
                <p className="rounded-md bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{delivery.info.message}</p>
              ) : (delivery.info || delivery.feeText) && (
                <div className="flex items-center rounded-md bg-emerald-50 px-3 py-2 text-xs divide-x divide-emerald-200">
                  {delivery.info && (
                    <div className="flex flex-1 items-center gap-3 pr-3">
                      <FiTruck className="shrink-0 text-lg text-emerald-700" />
                      <div>
                        <p className="font-bold">{delivery.date ? `Delivery by ${delivery.date}` : delivery.info.message}</p>
                        <p className="text-[11px] text-emerald-700">
                          {[delivery.returnBy && `Return until ${delivery.returnBy}`, delivery.info.location].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                    </div>
                  )}
                  {delivery.feeText && (
                    <div className={cx("flex flex-1 items-center gap-3", delivery.info && "pl-4")}>
                      <FiGift className="shrink-0 text-lg text-emerald-700" />
                      <p className="font-bold">{delivery.feeText}</p>
                    </div>
                  )}
                </div>
              )}
            </div>

          </div>
        </div>
      </div>

      <div className="bg-sky-50/60">
        <div className="max-w-[1436px] mx-auto px-20 py-2.5 grid grid-cols-4 divide-x divide-sky-100">
          {features.map((f) => (
            <div key={f.title} className="flex items-center justify-center gap-3">
              <f.Icon className="text-2xl shrink-0" strokeWidth={1.5} />
              <p className="text-xs leading-snug"><strong className="block">{f.title}</strong><span className="text-gray-600">{f.sub}</span></p>
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-[1436px] mx-auto px-20 pt-5 pb-2">
        <div className="grid grid-cols-12 gap-8">
          <section className="col-span-5">
            <SectionTitle>Product Details</SectionTitle>
            <p className="mt-2.5 text-[13px] leading-relaxed text-gray-700 whitespace-pre-line">
              {longDescription && !fullDescription ? `${description.slice(0, 260)}…` : description}
              {longDescription && (
                <button type="button" onClick={() => setFullDescription((v) => !v)} className="ml-1 font-semibold text-sky-600">{fullDescription ? "See less" : "See more"}</button>
              )}
            </p>
            <ul className="mt-2.5 space-y-1 text-[13px]">
              {specs.map(([label, value]) => (
                <li key={label} className="flex items-baseline gap-2.5"><span className="w-1.5 h-1.5 shrink-0 rounded-full bg-sky-500 -translate-y-0.5" /><span><strong>{label}:</strong> {value}</span></li>
              ))}
            </ul>
          </section>

          <section className="col-span-7 min-w-0">
            <div role="tablist" className="flex w-fit rounded-lg bg-gray-100">
              {tabs.map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cx("h-8 px-4 rounded-lg text-xs font-semibold transition", tab === id ? "bg-sky-500 text-white" : "hover:text-sky-600")}>{label}</button>
              ))}
            </div>
            <div role="tabpanel" className="pt-3 text-[13px] text-gray-700">
              {tab === "size" && (chart.imageUrl || chart.measureImageUrl ? (
                <>
                  <p className="mb-2 text-xs font-bold text-[#17181A]">Size Chart{chart.title && ` – ${chart.title}`}</p>
                  <div className="flex items-start gap-4">
                    {[[chart.imageUrl, "Size chart"], [chart.measureImageUrl, "How to measure"]].filter(([url]) => url).map(([url, alt]) => (
                      <button key={alt} type="button" onClick={onSizeGuide} aria-label={`Open ${alt.toLowerCase()}`} className="flex-1 min-w-0 max-w-[340px] h-[210px] rounded-lg border border-gray-200 bg-white p-1.5 hover:border-sky-300">
                        <img src={url} alt={alt} loading="lazy" className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px]">Between sizes? Choose the larger one for a relaxed fit.</p>
                </>
              ) : <p>Size chart not available for this product.</p>)}
              {tab === "fabric" && (
                <div className="space-y-1.5">
                  {fabric && <p><strong>Fabric:</strong> {[product.material, product.materialComposition].filter(Boolean).join(" · ")}</p>}
                  <p><strong>Care:</strong> {product.washCare || "Please follow the instructions on the garment's care label."}</p>
                </div>
              )}
              {tab === "shipping" && (
                <div className="space-y-1.5">
                  {delivery.feeText && <p><strong>Shipping:</strong> {delivery.feeText}</p>}
                  {delivery.date && <p><strong>Estimated delivery:</strong> {delivery.date}, to {delivery.pincode}</p>}
                  {delivery.info?.courierName && <p><strong>Courier:</strong> {delivery.info.courierName}</p>}
                  {delivery.info?.isDeliverable && <p><strong>Cash on Delivery:</strong> {delivery.info.codAvailable ? "Available" : "Not available"}</p>}
                  {product.deliveryPromise?.text && <p><strong>Delivery promise:</strong> {product.deliveryPromise.text}</p>}
                  <p><strong>Returns:</strong> {delivery.isReturnable ? `${delivery.returnDays}-day easy returns${delivery.returnBy ? `, until ${delivery.returnBy}` : ""}.` : "Not eligible for return."} {product.returnPolicy?.text}</p>
                </div>
              )}
            </div>
          </section>
        </div>

        {reviewCount > 0 && (
          <section ref={reviewsRef} className="mt-6 scroll-mt-24">
            <SectionTitle>Ratings &amp; Reviews ({reviewCount})</SectionTitle>
            <Reviews product={product} {...reviewProps} />
          </section>
        )}

        {similar.products.length > 0 && <SimilarRow viewAllTo={categoryUrl} {...similar} />}
      </div>
    </div>
  );
};

export default ProductDetailsDesktop;
