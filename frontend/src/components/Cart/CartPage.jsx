import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { fetchCart } from "../../redux/slices/cartSlice";
import CartContents from "./CartContents";
import MobileCart from "./MobileCart";
import { RC } from "./checkoutShared";

// Step 1 of the checkout flow — Bag. A full page (not a drawer) so the cart
// review is its own real step instead of a transient popup before checkout.
const CartPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user, guestId } = useSelector((state) => state.auth);
  const { cart, loading } = useSelector((state) => state.cart);
  const userId = user ? user._id : null;

  useEffect(() => {
    if (userId) {
      dispatch(fetchCart({ userId }));
    } else if (guestId) {
      dispatch(fetchCart({ guestId }));
    }
  }, [dispatch, userId, guestId]);

  const hasItems = Boolean(cart?.products?.length);

  return (
    <>
    <div className="lg:hidden"><MobileCart /></div>
    <div className="hidden lg:block min-h-screen bg-[#E8ECF8] text-[#111111]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>

      <div className="max-w-[860px] mx-auto px-4 lg:px-7 pb-32 lg:pb-16 pt-6 lg:pt-10">
        <div className="flex items-baseline justify-between mb-5 lg:mb-7">
          <h1 className="m-0 text-[22px] lg:text-[28px] font-semibold text-[#101736]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            Your bag
          </h1>
          {hasItems && (
            <button
              type="button"
              onClick={() => navigate("/collections/all")}
              className="text-[13px] lg:text-[14px] font-semibold text-[#101736]"
            >
              + Add more items
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-9 h-9 border-4 border-[#3D5BFF] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-[#5D6275] font-medium">Loading your bag…</p>
          </div>
        ) : (
          <CartContents
            cart={cart}
            userId={userId}
            guestId={guestId}
            onContinueShopping={() => navigate("/collections/all")}
          />
        )}
      </div>

      {hasItems && !loading && (
        <div
          className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#DFE3EE] px-4 py-3 z-40 lg:static lg:border-none lg:px-0 lg:py-0 lg:max-w-[860px] lg:mx-auto lg:pb-16"
          style={{ boxShadow: "0 -6px 20px rgba(16,23,54,0.06)" }}
        >
          <button
            type="button"
            onClick={() => navigate("/checkout")}
            className="w-full h-[54px] lg:h-[58px] border-none rounded-2xl text-white text-[16px] lg:text-[17px] font-semibold flex items-center justify-center gap-2.5"
            style={{ background: RC.accent }}
          >
            Continue to Details &amp; Payment
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </div>
      )}
    </div>
    </>
  );
};

export default CartPage;
