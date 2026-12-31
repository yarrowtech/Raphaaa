import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { RiDashboardHorizontalFill } from "react-icons/ri";
import { FaBoxOpen, FaClipboardList, FaHistory, FaSignOutAlt, FaTruck, FaUndo } from "react-icons/fa";
import { MdFiberNew, MdPauseCircle, MdSchedule } from "react-icons/md";
import { FiCheckCircle, FiPackage, FiSend } from "react-icons/fi";
import { CgProfile } from "react-icons/cg";
import { TbProgress } from "react-icons/tb";
import AdminLayout from "../Admin/AdminLayout";
import { NavItem, SectionLabel } from "../Admin/AdminSidebar";
import { logout } from "../../redux/slices/authSlice";
import { clearCart } from "../../redux/slices/cartSlice";
import { CHANGED, load } from "../../utils/fulfillment";
import Logo from "../../assets/logo1.png";

const LINKS = [
  ["Work", [["", RiDashboardHorizontalFill, "Dashboard"], ["orders", FaClipboardList, "All Orders"], ["new", MdFiberNew, "New Orders", "new"], ["processing", TbProgress, "Processing Orders", "processing"], ["packaging", FaBoxOpen, "Packaging", "packaging"], ["packed", FiPackage, "Packed Orders", "packed"]]],
  ["Shipping", [["shipping", FiSend, "Shipping Management", "shipping"], ["pickups", MdSchedule, "Pickup Management", "pickup"], ["dispatched", FaTruck, "Dispatched Orders", "dispatched"], ["delivered", FiCheckCircle, "Delivered Orders", "delivered"]]],
  ["Problems", [["on-hold", MdPauseCircle, "On Hold Orders", "on_hold"], ["returns", FaUndo, "Returns & RTO", "returns"]]],
  ["Account", [["activity", FaHistory, "Activity History"], ["profile", CgProfile, "My Profile"]]],
];

const ExecutiveSidebar = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [counts, setCounts] = useState({});
  useEffect(() => {
    const refresh = () => document.visibilityState === "visible" && load("/counts").then(setCounts).catch(() => {});
    refresh();
    const timer = setInterval(refresh, 60 * 1000);
    window.addEventListener(CHANGED, refresh);
    return () => { clearInterval(timer); window.removeEventListener(CHANGED, refresh); };
  }, []);
  const leave = () => {
    dispatch(logout());
    dispatch(clearCart());
    navigate("/administrator");
    toast.success("Logged out successfully");
  };
  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-r border-white/5 bg-gray-900 text-gray-100">
      <div className="flex shrink-0 items-center gap-3 border-b border-white/8 px-5 py-4">
        <img src={Logo} alt="Raphaaa" className="h-8 w-auto max-w-32 object-contain" />
        <p className="text-[10px] font-medium text-gray-500">Fulfillment Panel</p>
      </div>
      <nav className="custom-scrollbar min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {LINKS.map(([title, links]) => (
          <React.Fragment key={title}>
            <SectionLabel>{title}</SectionLabel>
            {links.map(([to, icon, label, count]) => <NavItem key={label} to={`/executive${to && `/${to}`}`} icon={icon} label={label} count={counts[count]} end={!to} />)}
          </React.Fragment>
        ))}
      </nav>
      <div className="shrink-0 border-t border-white/8 px-4 py-3">
        <button type="button" onClick={leave} className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-red-500/20 bg-red-500/15 px-4 py-2.5 text-sm font-semibold text-red-400 transition-all hover:bg-red-500/25"><FaSignOutAlt className="text-sm" /> Logout</button>
      </div>
    </aside>
  );
};

/* The admin layout with the executive's own menu. */
const ExecutiveLayout = () => <AdminLayout sidebar={<ExecutiveSidebar />} title="Fulfillment" />;

export default ExecutiveLayout;
