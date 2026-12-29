import React from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import { FaStore, FaHeart, FaShoppingBag, FaUser } from "react-icons/fa";
import { useSelector } from "react-redux";
import { BiSolidHome } from "react-icons/bi";
import useWishlistCount from "../../hooks/useWishlistCount";
import useCartDrawer from "../../hooks/useCartDrawer";

const MobileFooterNav = () => {
  const { isOpen: cartOpen, openCart } = useCartDrawer();
  const { cart } = useSelector((state) => state.cart);
  const navigate = useNavigate();
  const location = useLocation();

  const cartItemCount =
    cart?.products?.reduce((total, p) => total + Number(p.quantity || 0), 0) || 0;

  const isWishlistActive = location.pathname === "/wishlist";
  const wishlistCount = useWishlistCount();

  const itemCls = (active) =>
    `flex flex-col items-center justify-center gap-0.5 w-full pt-2 pb-1.5 transition-all duration-200 ${
      active ? "text-sky-600" : "text-gray-400"
    }`;

  const bubbleCls = (active) =>
    `flex items-center justify-center w-10 h-6 rounded-full transition-transform duration-200 ${
      active ? "scale-110" : "scale-100"
    }`;

  

  const labelCls = (active) =>
    `text-[10px] leading-none tracking-wide transition-colors duration-200 ${
      active ? "font-bold text-sky-600" : "font-medium text-gray-500"
    }`;


  return (
    <nav className="fixed bottom-1 pb-0.5 inset-x-0 z-50 lg:hidden bg-white/90 backdrop-blur-3xl border-t border-gray-100 shadow-[0_-2px_16px_rgba(0,0,0,0.08)] rounded-full">
      <ul className="flex">

        {/* Home */}
        <li className="flex-1">
          <NavLink to="/" end className={({ isActive }) => itemCls(isActive)}>
            {({ isActive }) => (
              <>
                <span className={bubbleCls(isActive)}>
                  <BiSolidHome className={`transition-all duration-200 ${isActive ? "text-[23px]" : "text-[21px]"}`} />
                </span>
                <span className={labelCls(isActive)}>Home</span>
              </>
            )}
          </NavLink>
        </li>

        {/* Shop */}
        <li className="flex-1">
          <NavLink to="/collections/all" className={({ isActive }) => itemCls(isActive)}>
            {({ isActive }) => (
              <>
                <span className={bubbleCls(isActive)}>
                  <FaStore className={`transition-all duration-200 ${isActive ? "text-[23px]" : "text-[21px]"}`} />
                </span>
                <span className={labelCls(isActive)}>Collections</span>
              </>
            )}
          </NavLink>
        </li>

        {/* Wishlist */}
        <li className="flex-1">
          <button
            onClick={() => navigate("/wishlist")}
            className={itemCls(isWishlistActive)}
          >
            <span className={`${bubbleCls(isWishlistActive)} relative`}>
              <FaHeart className={`transition-all duration-200 ${isWishlistActive ? "text-[23px]" : "text-[21px]"}`} />
              {wishlistCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-sky-500 text-white text-[9px] font-bold leading-4 text-center">
                  {wishlistCount > 99 ? "99+" : wishlistCount}
                </span>
              )}
            </span>
            <span className={labelCls(isWishlistActive)}>Wishlist</span>
          </button>
        </li>

        {/* Cart */}
        <li className="flex-1">
          <button type="button" onClick={openCart} aria-label={`Cart, ${cartItemCount} items`} className={itemCls(cartOpen)}>
            <span className={`${bubbleCls(cartOpen)} relative`}>
              <FaShoppingBag className={`transition-all duration-200 ${cartOpen ? "text-[21px]" : "text-[19px]"}`} />
              {cartItemCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-sky-500 text-white text-[9px] font-bold leading-4 text-center">
                  {cartItemCount > 99 ? "99+" : cartItemCount}
                </span>
              )}
            </span>
            <span className={labelCls(cartOpen)}>Cart</span>
          </button>
        </li>

        {/* Profile */}
        <li className="flex-1">
          <NavLink
            to="/profile"
            className={({ isActive }) => itemCls(isActive)}
          >
            {({ isActive }) => (
              <>
                <span className={bubbleCls(isActive)}>
                  <FaUser className={`transition-all duration-200 ${isActive ? "text-[23px]" : "text-[21px]"}`} />
                </span>
                <span className={labelCls(isActive)}>Profile</span>
              </>
            )}
          </NavLink>
        </li>

      </ul>
    </nav>
  );
};

export default MobileFooterNav;
