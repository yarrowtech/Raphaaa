import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Heart,
  PackageOpen,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { addToCart } from "../redux/slices/cartSlice";

const getProductUrl = (item) => {
  const slug = item?.name
    ? item.name.toLowerCase().trim().replace(/\s+/g, "-")
    : String(item?._id || "");
  const sku = item?.skuCode || item?.sku || item?._id;
  return `/product/${slug}/p/${encodeURIComponent(String(sku || ""))}`;
};

const getProductImage = (item) =>
  item?.colorVariants?.[0]?.images?.[0]?.url ||
  item?.images?.[0]?.url ||
  "/placeholder.png";

const getDefaultCartSelection = (item) => {
  const colorVariant = item?.colorVariants?.[0];
  const sizeVariant = colorVariant?.sizes?.find((entry) => entry?.countInStock !== 0)
    || colorVariant?.sizes?.[0];

  return {
    color: colorVariant?.color || colorVariant?.colorName || "",
    size: sizeVariant?.size || "",
    sku: sizeVariant?.sku || item?.skuCode || item?.sku || item?._id,
  };
};

const formatPrice = (value) =>
  Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

const WishlistSkeleton = () => (
  <div className="grid grid-cols-2 gap-x-2.5 gap-y-8 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4">
    {Array.from({ length: 8 }).map((_, index) => (
      <div key={index} className="animate-pulse">
        <div className="aspect-4/5 rounded-md bg-[#f2f2f2]" />
        <div className="mt-3 h-3 w-20 rounded bg-[#ededed]" />
        <div className="mt-2 h-4 w-4/5 rounded bg-[#ededed]" />
        <div className="mt-3 h-9 rounded bg-[#ededed]" />
      </div>
    ))}
  </div>
);

const Wishlist = ({ embedded = false, onBack = null }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState(null);
  const [addingId, setAddingId] = useState(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    const fetchWishlist = async () => {
      try {
        setLoading(true);
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/wishlist`,
          { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } }
        );
        setWishlistItems(Array.isArray(data) ? data : []);
      } catch {
        toast.error("We couldn't load your wishlist. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    fetchWishlist();
  }, [user]);

  const removeWishlist = async (id) => {
    try {
      setRemovingId(id);
      await axios.delete(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist/remove/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` },
      });
      setWishlistItems((items) => items.filter((item) => item._id !== id));
      window.dispatchEvent(new Event("wishlist-updated"));
      toast.success("Removed from your wishlist");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to remove this item");
    } finally {
      setRemovingId(null);
    }
  };

  const handleAddToCart = async (item) => {
    try {
      setAddingId(item._id);
      const guestId = localStorage.getItem("guestId");
      const { color, size, sku } = getDefaultCartSelection(item);
      await dispatch(
        addToCart({
          productId: item._id,
          quantity: 1,
          color,
          size,
          sku,
          userId: user?._id,
          guestId,
        })
      ).unwrap();
      toast.success("Added to your bag");
    } catch (error) {
      toast.error(error?.message || "Failed to add this item to your bag");
    } finally {
      setAddingId(null);
    }
  };

  const showBackButton = Boolean(onBack) || Boolean(location.state?.fromProfile);
  const handleBack = () => {
    if (typeof onBack === "function") {
      onBack();
      return;
    }
    navigate("/profile");
  };

  const pageClass = embedded
    ? "bg-white"
    : "min-h-screen bg-white pb-24 lg:pb-16";

  return (
    <>
      <Helmet>
        <title>My Wishlist | Raphaaa</title>
        <meta
          name="description"
          content="Review your saved Raphaaa styles and move your favourites to your bag."
        />
      </Helmet>

      <main className={pageClass}>
        <div className={`mx-auto w-full max-w-350 px-4 sm:px-6 lg:px-10 ${embedded ? "py-5" : "py-7 md:py-12"}`}>
          {showBackButton && (
            <button
              type="button"
              onClick={handleBack}
              className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#111111] transition-colors hover:text-[#E11B22]"
            >
              <ArrowLeft size={17} strokeWidth={2} />
              Back to profile
            </button>
          )}

          <header className="border-b border-[#eeeeee] pb-5 md:flex md:items-end md:justify-between md:pb-7">
            <div>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#94969f] md:text-xs">
                Your saved edit
              </p>
              <div className="flex items-baseline gap-3">
                <h1 className="text-3xl font-extrabold tracking-[-0.04em] text-[#111111] sm:text-4xl md:text-5xl">
                  Wishlist
                </h1>
                {!loading && wishlistItems.length > 0 && (
                  <span className="text-sm font-semibold text-[#707072]">
                    {wishlistItems.length} {wishlistItems.length === 1 ? "item" : "items"}
                  </span>
                )}
              </div>
              <p className="mt-2 max-w-lg text-sm leading-6 text-[#707072] md:mt-3 md:text-base">
                The pieces you love, saved in one place.
              </p>
            </div>

            <Link
              to="/collections/all"
              className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#111111] underline decoration-[#cfcfcf] underline-offset-4 transition hover:decoration-[#111111] md:mt-0"
            >
              Continue shopping
              <ArrowRight size={16} />
            </Link>
          </header>

          <section className="pt-6 md:pt-8" aria-live="polite">
            {loading ? (
              <WishlistSkeleton />
            ) : wishlistItems.length === 0 ? (
              <div className="mx-auto flex max-w-xl flex-col items-center py-16 text-center md:py-24">
                <div className="relative mb-7 flex h-24 w-24 items-center justify-center rounded-full bg-[#f7f7f7]">
                  <PackageOpen size={39} strokeWidth={1.35} className="text-[#707072]" />
                  <span className="absolute -right-1 top-1 flex h-9 w-9 items-center justify-center rounded-full border-4 border-white bg-[#E11B22] text-white">
                    <Heart size={16} fill="currentColor" />
                  </span>
                </div>
                <h2 className="text-2xl font-extrabold tracking-[-0.025em] text-[#111111]">
                  Nothing saved yet
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-[#707072]">
                  Tap the heart on anything you love and it will be waiting for you here.
                </p>
                <Link
                  to="/collections/all"
                  className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-sm bg-[#111111] px-7 text-sm font-bold text-white transition-colors hover:bg-[#2a2a2a]"
                >
                  Discover the collection
                  <ArrowRight size={16} />
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-x-2.5 gap-y-9 sm:gap-x-4 md:grid-cols-3 md:gap-y-12 lg:grid-cols-4 lg:gap-x-5">
                {wishlistItems.map((item) => {
                  const hasDiscount = Boolean(
                    Number(item.discountPrice) > 0 &&
                    Number(item.discountPrice) < Number(item.price)
                  );
                  const displayPrice = hasDiscount ? item.discountPrice : item.price;
                  const discountPercent = hasDiscount
                    ? item.offerPercentage || Math.round((1 - item.discountPrice / item.price) * 100)
                    : 0;
                  const outOfStock = item.countInStock === 0;
                  const lowStock = item.countInStock > 0 && item.countInStock < 5;
                  const color = item.colorVariants?.[0]?.color || item.colorVariants?.[0]?.colorName;
                  const size = item.colorVariants?.[0]?.sizes?.[0]?.size;
                  const isRemoving = removingId === item._id;
                  const isAdding = addingId === item._id;

                  return (
                    <article key={item._id} className={`group min-w-0 ${isRemoving ? "opacity-50" : ""}`}>
                      <div className="relative aspect-4/5 overflow-hidden rounded-sm bg-[#f5f5f5]">
                        <Link to={getProductUrl(item)} className="block h-full w-full">
                          <img
                            src={getProductImage(item)}
                            alt={item.name || "Saved product"}
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.src = "/placeholder.png";
                            }}
                            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
                          />
                        </Link>

                        {hasDiscount && (
                          <span className="absolute left-2 top-2 rounded-sm bg-white/95 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-[#E11B22] shadow-sm backdrop-blur-sm sm:left-3 sm:top-3 sm:text-[10px]">
                            {discountPercent}% off
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => removeWishlist(item._id)}
                          disabled={isRemoving}
                          aria-label={`Remove ${item.name || "item"} from wishlist`}
                          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#E11B22] shadow-sm backdrop-blur-sm transition hover:scale-105 hover:bg-white disabled:cursor-wait sm:right-3 sm:top-3 sm:h-10 sm:w-10"
                        >
                          {isRemoving ? (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#E11B22]/25 border-t-[#E11B22]" />
                          ) : (
                            <Heart size={18} fill="currentColor" strokeWidth={1.75} />
                          )}
                        </button>

                        {outOfStock && (
                          <div className="absolute inset-x-0 bottom-0 bg-[#111111]/80 px-3 py-2 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur-sm">
                            Currently unavailable
                          </div>
                        )}
                      </div>

                      <div className="pt-3">
                        <div className="flex min-w-0 items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#707072] sm:text-[11px]">
                              {item.brand || item.category || "Raphaaa"}
                            </p>
                            <Link
                              to={getProductUrl(item)}
                              className="mt-1 block truncate text-sm font-semibold text-[#111111] transition-colors hover:text-[#E11B22] sm:text-[15px]"
                            >
                              {item.name}
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeWishlist(item._id)}
                            disabled={isRemoving}
                            aria-label={`Remove ${item.name || "item"}`}
                            title="Remove"
                            className="hidden shrink-0 p-1 text-[#94969f] transition-colors hover:text-[#E11B22] sm:block"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          <span className="text-sm font-extrabold text-[#111111] sm:text-base">
                            ₹{formatPrice(displayPrice)}
                          </span>
                          {hasDiscount && (
                            <>
                              <span className="text-[11px] text-[#94969f] line-through sm:text-xs">
                                ₹{formatPrice(item.price)}
                              </span>
                              <span className="text-[10px] font-bold text-[#E11B22] sm:text-[11px]">
                                ({discountPercent}% OFF)
                              </span>
                            </>
                          )}
                        </div>

                        <div className="mt-2 flex min-h-5 items-center gap-2 text-[10px] font-medium text-[#707072] sm:text-[11px]">
                          {color && <span>{color}</span>}
                          {color && size && <span className="h-3 w-px bg-[#d4d5d9]" />}
                          {size && <span>Size {size}</span>}
                          {lowStock && (
                            <span className="ml-auto font-bold text-[#E11B22]">
                              Only {item.countInStock} left
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddToCart(item)}
                          disabled={outOfStock || isAdding || isRemoving}
                          className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-sm border border-[#111111] bg-[#111111] px-3 text-xs font-bold text-white transition-colors hover:bg-white hover:text-[#111111] disabled:cursor-not-allowed disabled:border-[#e5e5e5] disabled:bg-[#f5f5f5] disabled:text-[#94969f] sm:min-h-11 sm:text-sm"
                        >
                          {isAdding ? (
                            <>
                              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/25 border-t-current" />
                              Adding…
                            </>
                          ) : (
                            <>
                              <ShoppingBag size={16} strokeWidth={2} />
                              {outOfStock ? "Out of stock" : "Add to bag"}
                            </>
                          )}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
};

export default Wishlist;
