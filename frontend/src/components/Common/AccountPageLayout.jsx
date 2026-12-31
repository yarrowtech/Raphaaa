import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { FiHome } from "react-icons/fi";
import { logout } from "../../redux/slices/authSlice";
import { clearCart } from "../../redux/slices/cartSlice";
import { ProfileSidebar } from "./ProfileDesktop";

/* Laptop / desktop: account menu on the left, breadcrumb and page on the right. */
const AccountPageLayout = ({ user, title, tab = "orders", children }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const openTab = (id) => navigate(id === "wishlist" ? "/wishlist" : id === "account" ? "/profile" : `/profile?tab=${id}`);
  const signOut = () => {
    dispatch(logout());
    dispatch(clearCart());
    navigate("/login");
  };
  return (
    <div className="profile-desktop hidden min-h-screen bg-white text-[#17181A] lg:block">
      <div className="flex min-h-screen items-start">
        <ProfileSidebar user={user} activeTab={tab} onSelect={openTab} onLogout={signOut} />
        <main className="min-w-0 flex-1 px-6 py-4">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-gray-600">
            <Link to="/" className="flex items-center gap-1.5 hover:text-sky-600"><FiHome /> Home</Link> ›
            {tab === "orders" && <><Link to="/profile?tab=orders" className="hover:text-sky-600">My Orders</Link> ›</>}
            <span className="text-[#17181A]">{title}</span>
          </nav>
          {children}
        </main>
      </div>
    </div>
  );
};

export default AccountPageLayout;
