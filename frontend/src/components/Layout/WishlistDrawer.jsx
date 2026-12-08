import { useState } from "react";
import { IoIosClose } from "react-icons/io";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";

const WishlistDrawer = ({ drawerOpen, toggleWishlistDrawer, wishlistItems }) => {
  const modalRef = useModalFocus(drawerOpen, toggleWishlistDrawer);
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const goToProduct = (item) => {
    toggleWishlistDrawer();
    if (!user) {
      navigate(`/login?redirect=checkout`);
    } else {
      navigate(`/checkout?productId=${productId}`);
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
        className={`fixed top-0 right-0 w-3/4 sm:w-1/2 md:w-[30rem] h-full bg-white shadow-lg transform transition-transform duration-300 flex flex-col z-50 ${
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
            aria-label="Close wishlist"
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
