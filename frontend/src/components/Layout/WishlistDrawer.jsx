import { useState } from "react";
import { IoIosClose } from "react-icons/io";
import { FaHeart, FaTrash, FaBell, FaCheck } from "react-icons/fa";
import { useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { toast } from "sonner";
import { addToCart } from "../../redux/slices/cartSlice";
import useModalFocus from "../../hooks/useModalFocus";
import { wishlistChoice } from "../../utils/wishlistChoice";

const API = import.meta.env.VITE_BACKEND_URL;

const getProductUrl = (item) => {
  const slug = item?.name
    ? item.name.toLowerCase().trim().replace(/\s+/g, "-")
    : String(item?._id || "");
  const sku = item?.skuCode || item?.sku || item?._id;
  return `/product/${slug}/p/${encodeURIComponent(String(sku || ""))}`;
};

const getImage = (item) =>
  wishlistChoice(item).variant?.images?.[0]?.url || item?.images?.[0]?.url || "/placeholder.png";

// Total stock: sum of variant sizes when variants exist, else product-level stock.
const getStock = (item) => {
  const sizes = (item?.colorVariants || []).flatMap((v) => v?.sizes || []);
  const withStock = sizes.filter((s) => typeof s?.countInStock === "number");
  if (withStock.length) return withStock.reduce((sum, s) => sum + s.countInStock, 0);
  return Number(item?.countInStock || 0);
};

const hasDiscount = (item) => item?.discountPrice && item.discountPrice < item.price;

const WishlistDrawer = ({ drawerOpen, toggleWishlistDrawer, wishlistItems }) => {
  const modalRef = useModalFocus(drawerOpen, toggleWishlistDrawer);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const { cart } = useSelector((state) => state.cart);
  const [buyingId, setBuyingId] = useState(null);
  const [notifyingId, setNotifyingId] = useState(null);
  const [notifiedIds, setNotifiedIds] = useState(() => new Set());
  const [removingId, setRemovingId] = useState(null);

  const count = wishlistItems?.length || 0;

  const goToProduct = (item) => {
    toggleWishlistDrawer();
    navigate(getProductUrl(item));
  };

  // Buy Now: add the saved colour/size (or the first in stock) to the cart, then go to checkout.
  const handleBuyNow = async (item) => {
    const variants = item?.colorVariants || [];
    const saved = wishlistChoice(item);
    let color = "";
    let size = "";
    let sku = item?.skuCode || item?.sku || item?._id;
    for (const v of saved.variant ? [saved.variant, ...variants] : []) {
      const s = (v === saved.variant && saved.size?.countInStock > 0 ? saved.size : null) || (v?.sizes || []).find((sz) => typeof sz?.countInStock !== "number" || sz.countInStock > 0);
      if (s) {
        color = v?.color || v?.colorName || "";
        size = s?.size || "";
        sku = s?.sku || sku;
        break;
      }
    }
    if (variants.length && !size) {
      toast.error("This product is out of stock.");
      return;
    }

    const alreadyInCart = (cart?.products || []).some(
      (p) => String(p.productId) === String(item._id) && p.size === size && p.color === color
    );

    try {
      setBuyingId(item._id);
      if (!alreadyInCart) {
        await dispatch(
          addToCart({
            productId: item._id,
            quantity: 1,
            color,
            size,
            sku,
            userId: user?._id,
            guestId: localStorage.getItem("guestId"),
          })
        ).unwrap();
      }
      toggleWishlistDrawer();
      navigate(user ? "/checkout" : "/login?redirect=%2Fcheckout");
    } catch (err) {
      toast.error(err?.message || "Failed to add product. Try again.");
    } finally {
      setBuyingId(null);
    }
  };

  const handleNotifyMe = async (item) => {
    let email = String(
      user?.email || JSON.parse(localStorage.getItem("userInfo") || "{}")?.email || ""
    ).trim().toLowerCase();
    if (!email) {
      email = String(window.prompt("Enter your email to get notified when this item is back in stock:") || "")
        .trim().toLowerCase();
    }
    if (!/.+@.+\..+/.test(email)) {
      toast.error("Please enter a valid email address.");
      return;
    }
    try {
      setNotifyingId(item._id);
      await axios.post(`${API}/api/alerts/subscribe`, {
        type: "back_in_stock",
        productId: item._id,
        sku: item?.skuCode || item?.sku || "",
        email,
      });
      setNotifiedIds((prev) => new Set(prev).add(item._id));
      toast.success("We'll email you when it's back in stock.");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to subscribe for restock alert.");
    } finally {
      setNotifyingId(null);
    }
  };

  const handleRemove = async (item) => {
    try {
      setRemovingId(item._id);
      await axios.delete(`${API}/api/wishlist/remove/${item._id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` },
      });
      window.dispatchEvent(new Event("wishlist-updated"));
      toast.success("Removed from wishlist");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to remove");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <>
      {/* Overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 bg-black/40 z-40" onClick={toggleWishlistDrawer} />
      )}

      {/* Drawer */}
      <div
        ref={modalRef}
        role="dialog"
        aria-modal={drawerOpen ? true : undefined}
        aria-label="Wishlist"
        className={`fixed top-0 right-0 w-[88%] sm:w-1/2 md:w-120 max-w-full h-full bg-gray-50 shadow-2xl transform transition-transform duration-300 flex flex-col z-50 overflow-hidden ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-gray-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-red-50 flex items-center justify-center">
              <FaHeart className="text-red-400 text-sm" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 leading-none">My Wishlist</h2>
              <p className="text-[11px] text-gray-400 mt-1">
                {count} item{count !== 1 ? "s" : ""} saved
              </p>
            </div>
          </div>
          <button
            onClick={toggleWishlistDrawer}
            className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-600"
            aria-label="Close wishlist"
          >
            <IoIosClose className="h-7 w-7" />
          </button>
        </div>

        {/* Contents */}
        <div className="flex-1 min-h-0 p-4 overflow-y-auto overflow-x-hidden">
          {count > 0 ? (
            <div className="space-y-3">
              {wishlistItems.map((item) => {
                const stock = getStock(item);
                const outOfStock = stock <= 0;
                const lowStock = !outOfStock && stock < 5;
                const notified = notifiedIds.has(item._id);

                return (
                  <div
                    key={item._id}
                    className="flex gap-3 p-3 bg-white rounded-2xl border border-gray-100 shadow-sm min-w-0"
                  >
                    {/* Image */}
                    <button
                      type="button"
                      onClick={() => goToProduct(item)}
                      className="relative shrink-0 w-20 h-24 rounded-xl overflow-hidden bg-gray-100"
                    >
                      <img
                        src={getImage(item)}
                        alt={item.name}
                        className={`w-full h-full object-cover ${outOfStock ? "grayscale opacity-60" : ""}`}
                      />
                      {outOfStock && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/60 text-white text-[9px] font-bold uppercase tracking-wide py-0.5 text-center">
                          Sold out
                        </span>
                      )}
                    </button>

                    {/* Details */}
                    <div className="flex-1 min-w-0 flex flex-col">
                      <div className="flex items-start gap-2">
                        <div className="flex-1 min-w-0">
                          {item.brand && (
                            <p className="text-[10px] font-bold uppercase tracking-widest text-sky-600 truncate">
                              {item.brand}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => goToProduct(item)}
                            className="text-left text-sm font-semibold text-gray-900 leading-snug line-clamp-2 wrap-break-word hover:text-sky-700"
                          >
                            {item.name}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemove(item)}
                          disabled={removingId === item._id}
                          className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 disabled:opacity-50"
                          aria-label="Remove from wishlist"
                        >
                          <FaTrash className="text-[11px]" />
                        </button>
                      </div>

                      {/* Price */}
                      <div className="flex items-baseline flex-wrap gap-x-2 mt-1">
                        {hasDiscount(item) ? (
                          <>
                            <span className="text-sm font-extrabold text-gray-900">
                              ₹{item.discountPrice?.toLocaleString()}
                            </span>
                            <span className="text-[11px] text-gray-400 line-through">
                              ₹{item.price?.toLocaleString()}
                            </span>
                            <span className="text-[10px] font-bold text-emerald-600">
                              {item.offerPercentage || Math.round(100 - (item.discountPrice / item.price) * 100)}% OFF
                            </span>
                          </>
                        ) : (
                          <span className="text-sm font-extrabold text-gray-900">
                            ₹{item.price?.toLocaleString()}
                          </span>
                        )}
                      </div>

                      {/* Stock + action */}
                      <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                        {outOfStock ? (
                          <span className="text-[11px] font-semibold text-red-600">Out of stock</span>
                        ) : lowStock ? (
                          <span className="text-[11px] font-semibold text-amber-600">Only {stock} left</span>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-600">In stock</span>
                        )}

                        {outOfStock ? (
                          <button
                            type="button"
                            onClick={() => handleNotifyMe(item)}
                            disabled={notified || notifyingId === item._id}
                            className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition ${
                              notified
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-white text-sky-700 border border-sky-300 hover:bg-sky-50"
                            } disabled:cursor-default`}
                          >
                            {notified ? <FaCheck className="text-[10px]" /> : <FaBell className="text-[10px]" />}
                            {notified ? "Notified" : notifyingId === item._id ? "Saving…" : "Notify Me"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleBuyNow(item)}
                            disabled={buyingId === item._id}
                            className="shrink-0 whitespace-nowrap text-xs font-semibold px-4 py-1.5 rounded-lg bg-linear-to-r from-sky-500 to-blue-600 text-white shadow-sm hover:opacity-90 transition disabled:opacity-60"
                          >
                            {buyingId === item._id ? "Adding…" : "Buy Now"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center text-center mt-16 px-6">
              <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mb-3">
                <FaHeart className="text-2xl text-red-300" />
              </div>
              <p className="font-semibold text-gray-700">Your wishlist is empty</p>
              <p className="text-xs text-gray-400 mt-1">Save items you like and find them here.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        {count > 0 && (
          <div className="shrink-0 p-4 bg-white border-t border-gray-100">
            <Link
              to="/wishlist"
              onClick={toggleWishlistDrawer}
              className="block text-center text-sm font-semibold py-2.5 rounded-xl border border-sky-200 text-sky-700 hover:bg-sky-50"
            >
              View full wishlist
            </Link>
          </div>
        )}
      </div>
    </>
  );
};

export default WishlistDrawer;
