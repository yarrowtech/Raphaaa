import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import AdminLayout from "../components/Admin/AdminLayout";
import ProtectedRoute from "../components/Common/ProtectedRoute";

const pages = {
  home: lazy(() => import("../pages/AdminHomePage")),
  createTask: lazy(() => import("../pages/CreateTask")),
  tasks: lazy(() => import("../pages/ViewTasks")),
  inventory: lazy(() => import("../pages/InventoryPage")),
  trends: lazy(() => import("../pages/SalesTrendsPage")),
  reports: lazy(() => import("../pages/AdminReports")),
  revenue: lazy(() => import("../pages/RevenueReport")),
  users: lazy(() => import("../components/Admin/UserManagement")),
  mobileLogins: lazy(() => import("../components/Admin/MobileLogins")),
  resetPassword: lazy(() => import("../pages/ResetPassword")),
  products: lazy(() => import("../components/Admin/ProductManagement")),
  prebookings: lazy(() => import("../pages/AdminPrebookings")),
  collabSettings: lazy(() => import("../pages/AdminCollabSettings")),
  collabs: lazy(() => import("../pages/AdminCollabPreview")),
  editCollab: lazy(() => import("../pages/EditCollab")),
  editProduct: lazy(() => import("../components/Admin/EditProductPage")),
  orders: lazy(() => import("../components/Admin/OrderManagement")),
  returns: lazy(() => import("../pages/AdminReturnsManagement")),
  addProduct: lazy(() => import("../components/Admin/AddProduct")),
  editOffer: lazy(() => import("../pages/AddEditOffer")),
  offers: lazy(() => import("../pages/AdminOffersList")),
  editCoupon: lazy(() => import("../pages/AddEditCoupon")),
  coupons: lazy(() => import("../pages/AdminCouponsList")),
  contacts: lazy(() => import("../pages/ViewContacts")),
  hero: lazy(() => import("../pages/HeroSettings")),
  about: lazy(() => import("../pages/AdminAboutSettings")),
  privacy: lazy(() => import("../pages/PrivacyPolicySettings")),
  contactSettings: lazy(() => import("../pages/AdminContactSettings")),
  updateProfile: lazy(() => import("../pages/UpdateProfile")),
  subscribers: lazy(() => import("../pages/ViewSubscribers")),
  marketing: lazy(() => import("../pages/MarketingBroadcast")),
  meta: lazy(() => import("../components/Admin/AddMetaOption")),
  hierarchy: lazy(() => import("../pages/UserHierarchy")),
  campaigns: lazy(() => import("../pages/CampaignTracker")),
  analytics: lazy(() => import("../pages/ButtonAnalytics")),
  sizeCharts: lazy(() => import("../pages/AdminSizeCharts")),
  shipping: lazy(() => import("../pages/AdminShippingSettings")),
  legal: lazy(() => import("../pages/AdminLegalSettings")),
  fulfillment: lazy(() => import("../pages/fulfillment/AdminFulfillment")),
  fulfillmentOrder: lazy(() => import("../pages/fulfillment/AdminFulfillmentOrder")),
};

const routes = [
  ["add-task", "createTask", ["merchantise"]], ["view-tasks", "tasks", ["merchantise"]],
  ["all-tasks", "tasks", ["admin"]], ["inventory", "inventory", ["admin", "merchantise"]],
  ["trend-analysis", "trends", ["admin", "merchantise"]], ["reports", "reports", ["admin"]],
  ["revenue", "revenue", ["admin", "merchantise"]], ["users", "users", ["admin", "merchantise"]],
  ["mobile-logins", "mobileLogins", ["admin"]], ["reset-password", "resetPassword", ["admin", "merchantise"]],
  ["products", "products", ["admin", "merchantise"]], ["prebookings", "prebookings", ["admin", "merchantise"]],
  ["collab-settings", "collabSettings", ["admin", "merchantise", "marketing"]], ["collabs", "collabs", ["admin", "merchantise", "marketing"]],
  ["edit-collab/:id", "editCollab", ["admin", "merchantise"]], ["products/:id/edit", "editProduct", ["admin", "merchantise"]],
  ["orders", "orders", ["admin", "merchantise", "delivery_boy"]], ["returns", "returns", ["admin", "merchantise", "marketing"]],
  ["add-product", "addProduct", ["admin", "merchantise"]], ["create-offers", "editOffer", ["admin", "merchantise"]],
  ["offers", "offers", ["admin", "merchantise"]], ["edit-offer/:id", "editOffer", ["admin", "merchantise"]],
  ["create-coupon", "editCoupon", ["admin", "merchantise"]], ["coupons", "coupons", ["admin", "merchantise"]],
  ["edit-coupon/:id", "editCoupon", ["admin", "merchantise"]], ["contact-messages", "contacts", ["admin", "merchantise", "marketing"]],
  ["website-settings/hero", "hero", ["admin", "merchantise"]], ["website-settings/about", "about", ["admin", "merchantise"]],
  ["website-settings/privacy&policy", "privacy", ["admin", "merchantise"]], ["website-settings/contact", "contactSettings", ["admin", "merchantise"]],
  ["update-profile", "updateProfile", ["admin", "merchantise", "delivery_boy", "marketing"]],
  ["subscribed-users", "subscribers", ["admin", "merchantise", "marketing"]], ["email-scheduler", "marketing", ["admin", "merchantise", "marketing"]],
  ["custom-categories", "meta", ["admin", "merchantise"]], ["hierarchy", "hierarchy", ["admin", "merchantise", "marketing"]],
  ["campaigns", "campaigns", ["admin", "marketing"]], ["button-analytics", "analytics", ["admin", "marketing"]],
  ["size-charts", "sizeCharts", ["admin", "merchantise"]], ["shipping-settings", "shipping", ["admin"]],
  ["legal-settings", "legal", ["admin"]],
  ["fulfillment", "fulfillment", ["admin", "merchantise"]], ["fulfillment/orders/:id", "fulfillmentOrder", ["admin"]],
];

export const meta = () => [{ title: "Raphaaa Administration" }, { name: "robots", content: "noindex,nofollow" }];

export default function LegacyAdmin() {
  const Home = pages.home;
  return <Suspense fallback={null}><Routes><Route path="/admin" element={<AdminLayout />}>
    <Route index element={<ProtectedRoute role={["admin", "merchantise", "marketing"]}><Home /></ProtectedRoute>} />
    {routes.map(([path, key, roles]) => { const Component = pages[key]; return <Route key={path} path={path} element={<ProtectedRoute role={roles}><Component /></ProtectedRoute>} />; })}
  </Route></Routes></Suspense>;
}
