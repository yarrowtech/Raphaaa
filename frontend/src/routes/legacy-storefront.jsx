import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "../components/Common/ProtectedRoute";

const Login = lazy(() => import("../pages/Login"));
const Register = lazy(() => import("../pages/Register"));
const Profile = lazy(() => import("../pages/Profile"));
const Wishlist = lazy(() => import("../pages/Wishlist"));
const RecentlyViewed = lazy(() => import("../pages/RecentlyViewed"));
const Settings = lazy(() => import("../pages/Settings"));
const MyActivity = lazy(() => import("../pages/MyActivity"));
const Checkout = lazy(() => import("../components/Cart/Checkout"));
const CartPage = lazy(() => import("../components/Cart/CartPage"));
const OrderDetailsPage = lazy(() => import("../pages/OrderDetailsPage"));
const MyOrders = lazy(() => import("../pages/MyOrdersPage"));
const MyPrebookings = lazy(() => import("../pages/MyPrebookings"));
const ReviewForm = lazy(() => import("../pages/ReviewForm"));
const RegisterDeliveryBoy = lazy(() => import("../pages/RegisterDeliveryBoy"));
const ForgotPassword = lazy(() => import("../pages/ForgotPassword"));
const ResetPasswordUser = lazy(() => import("../pages/ResetPasswordUser"));
const VerifyMobile = lazy(() => import("../pages/VerifyMobile"));
const ReferAndEarn = lazy(() => import("../pages/ReferAndEarn"));
const StudioPage = lazy(() => import("../pages/StudioPage"));
const NotFound = lazy(() => import("../pages/NotFound"));

export const meta = () => [{ name: "robots", content: "noindex,nofollow" }];

export default function LegacyStorefront() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="profile" element={<Profile />} />
        <Route path="wishlist" element={<ProtectedRoute><Wishlist /></ProtectedRoute>} />
        <Route path="recently-viewed" element={<RecentlyViewed />} />
        <Route path="settings" element={<Settings />} />
        <Route path="update-profile" element={<Settings initialView="profile" />} />
        <Route path="my-activity" element={<ProtectedRoute><MyActivity /></ProtectedRoute>} />
        <Route path="studio" element={<StudioPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="order/:id" element={<OrderDetailsPage />} />
        <Route path="my-orders" element={<div className="min-h-screen bg-white py-5"><div className="max-w-6xl mx-auto px-6"><MyOrders /></div></div>} />
        <Route path="prebookings" element={<ProtectedRoute><MyPrebookings /></ProtectedRoute>} />
        <Route path="review" element={<ReviewForm />} />
        <Route path="review/:productId" element={<ReviewForm />} />
        <Route path="register-delivery" element={<RegisterDeliveryBoy />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password/:token" element={<ResetPasswordUser />} />
        <Route path="verify-mobile" element={<VerifyMobile />} />
        <Route path="refer" element={<ReferAndEarn />} />
        <Route path="404" element={<NotFound />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
