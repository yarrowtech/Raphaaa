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
import WishlistDesktop from "../components/Common/WishlistDesktop";
import BestsellerTag from "../components/Common/BestsellerTag";
import useBestsellers from "../hooks/useBestsellers";
import useCartDrawer from "../hooks/useCartDrawer";
import { displayColorName } from "../utils/colorCatalog";
import { wishlistChoice } from "../utils/wishlistChoice";

const getProductUrl = (item) => {
  const slug = item?.name
    ? item.name.toLowerCase().trim().replace(/\s+/g, "-")
    : String(item?._id || "");
  const sku = item?.skuCode || item?.sku || item?._id;
  return `/product/${slug}/p/${encodeURIComponent(String(sku || ""))}`;
};

const getProductImage = (item) =>
  wishlistChoice(item).variant?.images?.[0]?.url ||
  item?.images?.[0]?.url ||
  "/placeholder.png";

const getDefaultCartSelection = (item) => {
  const { variant: colorVariant, size: savedSize } = wishlistChoice(item);
  const sizeVariant = savedSize
    || colorVariant?.sizes?.find((entry) => entry?.countInStock !== 0)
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
  const { openCart } = useCartDrawer();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { cart } = useSelector((state) => state.cart);
  const cartCount = cart?.products?.reduce((n, p) => n + Number(p.quantity || 0), 0) || 0;
  const isBestseller = useBestsellers();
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

  // One by one: the server rewrites the whole list on every removal.
  const removeMany = async (ids) => {
    if (ids.length === 1) return removeWishlist(ids[0]);
    let removed = 0;
    try {
      for (const id of ids) {
        await axios.delete(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist/remove/${id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` },
        });
        setWishlistItems((items) => items.filter((item) => item._id !== id));
        removed += 1;
      }
      toast.success(`${removed} items removed from your wishlist`);
    } catch {
      toast.error("Some items could not be removed. Please try again.");
    }
    if (removed) window.dispatchEvent(new Event("wishlist-updated"));
  };

  const handleAddToCart = async (item, selection) => {
    try {
      setAddingId(item._id);
      const guestId = localStorage.getItem("guestId");
      const { color, size, sku } = selection || getDefaultCartSelection(item);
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
      // Moved to bag → take it off the wishlist
      await axios
        .delete(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist/remove/${item._id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` },
        })
        .catch(() => null);
      setWishlistItems((items) => items.filter((it) => it._id !== item._id));
      window.dispatchEvent(new Event("wishlist-updated"));
      openCart();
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

      {!embedded && (
        <>
          <div className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 bg-white shadow-[0_1px_0_#EEE] flex items-center gap-1 px-2">
            <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))} aria-label="Go back" className="w-10 h-10 flex items-center justify-center rounded-full active:bg-gray-100">
              <ArrowLeft size={22} />
            </button>
            <div className="flex-1 min-w-0">
              <p className="text-[16px] font-bold text-[#17181A] leading-tight">Wishlist</p>
              {!loading && wishlistItems.length > 0 && (
                <p className="text-[12px] text-[#5E605F] leading-tight">{wishlistItems.length} {wishlistItems.length === 1 ? "item" : "items"}</p>
              )}
            </div>
            <button type="button" onClick={openCart} aria-label={`Cart, ${cartCount} items`} className="relative w-10 h-10 flex items-center justify-center rounded-full active:bg-gray-100">
              <ShoppingBag size={22} />
              {cartCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-[#0284C7] text-white text-[10px] font-bold flex items-center justify-center">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </button>
          </div>
          <div className="lg:hidden h-14" aria-hidden />
        </>
      )}
      {!embedded && <WishlistDesktop user={user} items={wishlistItems} loading={loading} busyId={removingId || addingId} productUrl={getProductUrl} onRemove={removeMany} onAdd={handleAddToCart} />}
      <main className={embedded ? pageClass : `${pageClass} lg:hidden`}>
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

          <header className="hidden lg:flex border-b border-[#eeeeee] pb-5 md:items-end md:justify-between md:pb-7">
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
                  className="mt-8 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#0284C7] to-[#4F46E5] px-7 text-sm font-bold text-white shadow-md shadow-sky-200 transition hover:opacity-95 active:scale-[0.98]"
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
                  const choice = wishlistChoice(item);
                  const outOfStock = item.countInStock === 0 || choice.size?.countInStock === 0;
                  const lowStock = item.countInStock > 0 && item.countInStock < 5;
                  const cv0 = choice.variant;
                  const rawColor = cv0?.color || item.colors?.[0] || "";
                                    const color = displayColorName(cv0?.colorName, rawColor);
                  const swatch = rawColor || color;
                  const size = (choice.size || cv0?.sizes?.[0])?.size;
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
                          className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#3E4152] hover:text-[#E11B22] shadow-sm backdrop-blur-sm transition hover:scale-105 hover:bg-white disabled:cursor-wait sm:right-3 sm:top-3 sm:h-10 sm:w-10"
                        >
                          {isRemoving ? (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#E11B22]/25 border-t-[#E11B22]" />
                          ) : (
                            <Trash2 size={17} strokeWidth={1.9} />
                          )}
                        </button>

                        {!outOfStock && isBestseller(item) && <BestsellerTag size="sm" className="absolute bottom-2 left-0" />}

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
                          {color && (
                            <span className="inline-flex items-center gap-1.5 capitalize">
                              <span className="h-3.5 w-3.5 rounded-full border border-black/15 shadow-inner" style={{ background: swatch.toLowerCase() }} />
                              {color}
                            </span>
                          )}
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
                          className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#0284C7] to-[#4F46E5] px-3 text-xs font-bold text-white shadow-md shadow-sky-200 transition hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:from-[#f1f2f4] disabled:to-[#f1f2f4] disabled:text-[#94969f] disabled:shadow-none sm:min-h-11 sm:text-sm"
                        >
                          {isAdding ? (
                            <>
                              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/25 border-t-current" />
                              Adding…
                            </>
                          ) : (
                            <>
                              <ShoppingBag size={16} strokeWidth={2} />
                              {outOfStock ? "Out of Stock" : "Add to Bag"}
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
