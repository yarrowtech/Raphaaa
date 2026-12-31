import { useEffect, lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import useRouteModal from "./hooks/useRouteModal";
import UserLayout from "./components/Layout/UserLayout";
import { CurveTransitionProvider } from "./components/Common/CurveTransition";
const Home = lazy(() => import("./pages/Home"));
import { Toaster } from "sonner";
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const Profile = lazy(() => import("./pages/Profile"));
const Wishlist = lazy(() => import("./pages/Wishlist"));
const RecentlyViewed = lazy(() => import("./pages/RecentlyViewed"));
const Settings = lazy(() => import("./pages/Settings"));
const MyActivity = lazy(() => import("./pages/MyActivity"));
const ExclusiveDrop = lazy(() => import("./pages/ExclusiveDrop"));
const DropDetail = lazy(() => import("./pages/DropDetail"));
const ShortLinkRedirect = lazy(() => import("./pages/ShortLinkRedirect"));
const CollectionPage = lazy(() => import("./pages/CollectionPage"));
const StudioPage = lazy(() => import("./pages/StudioPage"));
const ProductDetails = lazy(() => import("./components/Products/ProductDetails"));
const Checkout = lazy(() => import("./components/Cart/Checkout"));
const OrderDetailsPage = lazy(() => import("./pages/OrderDetailsPage"));
const TrackOrderPage = lazy(() => import("./pages/TrackOrderPage"));
const InvoiceRedirect = lazy(() => import("./pages/InvoiceRedirect"));
const MyOrders = lazy(() => import("./pages/MyOrdersPage"));
const MobileMyOrders = lazy(() => import("./pages/MobileMyOrders"));
const MyPrebookings = lazy(() => import("./pages/MyPrebookings"));
const AdminPrebookings = lazy(() => import("./pages/AdminPrebookings"));
const AdminLayout = lazy(() => import("./components/Admin/AdminLayout"));
const AdminHomePage = lazy(() => import("./pages/AdminHomePage"));
const UserManagement = lazy(() => import("./components/Admin/UserManagement"));
const MobileLogins = lazy(() => import("./components/Admin/MobileLogins"));
const ProductManagement = lazy(() => import("./components/Admin/ProductManagement"));
const EditProductPage = lazy(() => import("./components/Admin/EditProductPage"));
const OrderManagement = lazy(() => import("./components/Admin/OrderManagement"));
import { Provider } from "react-redux";
import store from "./redux/store";
import ProtectedRoute from "./components/Common/ProtectedRoute";
import SiteTracker from "./components/Common/SiteTracker";
const ButtonAnalytics = lazy(() => import("./pages/ButtonAnalytics"));
const AddProduct = lazy(() => import("./components/Admin/AddProduct"));
const About = lazy(() => import("./components/Common/About"));
const Contact = lazy(() => import("./components/Common/Contact"));
const FAQ = lazy(() => import("./components/Common/FAQ"));
const PrivacyPolicy = lazy(() => import("./components/Common/PrivacyPolicy"));
const LegalPage = lazy(() => import("./components/Common/LegalPage"));
const SubmitReview = lazy(() => import("./pages/SubmitReview"));
const SubmitReviewFromOrder = lazy(() => import("./pages/SubmitReviewFromOrder"));
const UpdateProfile = lazy(() => import("./pages/UpdateProfile"));
const ReviewForm = lazy(() => import("./pages/ReviewForm"));
const CreateTask = lazy(() => import("./pages/CreateTask"));
const ViewTasks = lazy(() => import("./pages/ViewTasks"));
const InventoryPage = lazy(() => import("./pages/InventoryPage"));
const SalesTrendsPage = lazy(() => import("./pages/SalesTrendsPage"));
const RevenueReport = lazy(() => import("./pages/RevenueReport"));
const AdminReports = lazy(() => import("./pages/AdminReports"));
const AdministratorLogin = lazy(() => import("./pages/AdministratorLogin"));
const RegisterDeliveryBoy = lazy(() => import("./pages/RegisterDeliveryBoy"));
const ViewContacts = lazy(() => import("./pages/ViewContacts"));
const HeroSettings = lazy(() => import("./pages/HeroSettings"));
const AdminTheme = lazy(() => import("./pages/AdminTheme"));
const AdminContactSettings = lazy(() => import("./pages/AdminContactSettings"));
import ScrollToTop from "./components/Common/ScrollToTop";
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const AdminCollabSettings = lazy(() => import("./pages/AdminCollabSettings"));
const AdminCollabPreview = lazy(() => import("./pages/AdminCollabPreview"));
const EditCollab = lazy(() => import("./pages/EditCollab"));
const AdminAboutSettings = lazy(() => import("./pages/AdminAboutSettings"));
const PrivacyPolicySettings = lazy(() => import("./pages/PrivacyPolicySettings"));
const AddEditOffer = lazy(() => import("./pages/AddEditOffer"));
const AdminOffersList = lazy(() => import("./pages/AdminOffersList"));
const AddEditCoupon = lazy(() => import("./pages/AddEditCoupon"));
const AdminCouponsList = lazy(() => import("./pages/AdminCouponsList"));
const OffersShowcase = lazy(() => import("./pages/OffersShowcase"));
const VerifyMobile = lazy(() => import("./pages/VerifyMobile"));
import AutoLogout from "./components/Common/AutoLogout";
const ViewSubscribers = lazy(() => import("./pages/ViewSubscribers"));
const AddMetaOption = lazy(() => import("./components/Admin/AddMetaOption"));
const NotFound = lazy(() => import("./pages/NotFound"));
const UserHierarchy = lazy(() => import("./pages/UserHierarchy"));
const CampaignTracker = lazy(() => import("./pages/CampaignTracker"));
const MarketingBroadcast = lazy(() => import("./pages/MarketingBroadcast"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ResetPasswordUser = lazy(() => import("./pages/ResetPasswordUser"));
const AdminSizeCharts = lazy(() => import("./pages/AdminSizeCharts"));
const AdminShippingSettings = lazy(() => import("./pages/AdminShippingSettings"));
const AdminLegalSettings = lazy(() => import("./pages/AdminLegalSettings"));
const ReferAndEarn = lazy(() => import("./pages/ReferAndEarn"));
const AdminReturnsManagement = lazy(() => import("./pages/AdminReturnsManagement"));
const AdminFulfillment = lazy(() => import("./pages/fulfillment/AdminFulfillment"));
const AdminFulfillmentOrder = lazy(() => import("./pages/fulfillment/AdminFulfillmentOrder"));
const ExecutiveApp = lazy(() => import("./pages/fulfillment/ExecutiveApp"));
import {
  captureAttribution,
  rememberCampaignClick,
  trackCampaignLanding,
  trackCampaignImpression,
} from "./utils/attribution";
// const AdminAboutSettings = lazy(() => import("./pages/AdminAboutSettings"));

/* Routes, plus login and (on tablet and larger) checkout as modals over the current page. */
const SiteRoutes = ({ children }) => {
  const { location, modal, close } = useRouteModal();
  return (
    <>
      <ScrollToTop pathname={location.pathname} />
      <Suspense fallback={null}>
        <Routes location={location}>{children}</Routes>
      </Suspense>
      {modal && (
        <Suspense fallback={<div className="fixed inset-0 z-[1000] bg-black/55" />}>
          {modal === "login" ? <Login page={location} onClose={close} /> : <Checkout asModal onClose={close} />}
        </Suspense>
      )}
    </>
  );
};

const App = () => {
  useEffect(() => {
    captureAttribution();
    rememberCampaignClick();
    trackCampaignLanding().catch(() => {});
    trackCampaignImpression();


  }, []);

  return (
    <Provider store={store}>
      <Toaster position="top-right" duration={2000} />
      <BrowserRouter>
        <CurveTransitionProvider>
        <AutoLogout />
        <SiteTracker />
        <SiteRoutes>
          <Route path="/s/:code" element={<ShortLinkRedirect />} />
          <Route path="/" element={<UserLayout />}>
            <Route path="/404" element={<NotFound />} />
            <Route path="*" element={<NotFound />} />
            <Route index element={<Home />} />
            <Route path="home" element={<Home />} />
            <Route path="register" element={<Register />} />
            <Route path="profile" element={<Profile />} />
            <Route
              path="wishlist"
              element={
                <ProtectedRoute>
                  <Wishlist />
                </ProtectedRoute>
              }
            />
            <Route path="recently-viewed" element={<RecentlyViewed />} />
            <Route path="settings" element={<Settings />} />
            <Route path="update-profile" element={<Settings initialView="profile" />} />
            <Route
              path="my-activity"
              element={
                <ProtectedRoute>
                  <MyActivity />
                </ProtectedRoute>
              }
            />
            <Route
              path="collections/:collection"
              element={<CollectionPage />}
            />
            <Route path="studio" element={<StudioPage />} />
            <Route path="product/:slug" element={<ProductDetails />} />
            <Route path="product/:slug/p/:sku" element={<ProductDetails />} />
            {/* The cart is a drawer; /cart links open it over the home page */}
            <Route path="cart" element={<Navigate to="/" replace state={{ cartOpen: true }} />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="order/:id" element={<OrderDetailsPage />} />
            <Route path="track/:id" element={<TrackOrderPage />} />
            <Route path="invoice/:token" element={<InvoiceRedirect />} />
            <Route path="/my-orders" element={
              <>
                <div className="lg:hidden"><MobileMyOrders /></div>
                <div className="hidden lg:block min-h-screen bg-white py-5">
                  <div className="max-w-6xl mx-auto px-6">
                    <MyOrders />
                  </div>
                </div>
              </>
            } />
            <Route
              path="/prebookings"
              element={
                <ProtectedRoute>
                  <MyPrebookings />
                </ProtectedRoute>
              }
            />
            <Route path="/about" element={<About />} />
            <Route path="/contact-us" element={<Contact />} />
            <Route path="/faq" element={<FAQ />} />
            <Route path="/refer"               element={<ReferAndEarn />} />
            <Route path="/privacy-policy"      element={<PrivacyPolicy />} />
            <Route path="/terms"               element={<LegalPage type="terms" />} />
            <Route path="/shipping-policy"     element={<LegalPage type="shipping-policy" />} />
            <Route path="/return-policy"       element={<LegalPage type="return-policy" />} />
            <Route path="/cancellation-policy" element={<LegalPage type="cancellation-policy" />} />
            <Route path="/review" element={<ReviewForm />} />
            <Route path="/review/:productId" element={<ReviewForm />} />
            <Route
              path="/register-delivery"
              element={<RegisterDeliveryBoy />}
            />
            {/* <Route path="/review-order/:orderId" element={<SubmitReviewFromOrder />} /> */}

            {/* extra added */}
            <Route path="/exclusive-drop" element={<ExclusiveDrop />} />
            <Route path="/exclusive-drop/:slug" element={<DropDetail />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPasswordUser />} />
            <Route path="/offers" element={<OffersShowcase />} />
            <Route path="/verify-mobile" element={<VerifyMobile />} />

            {/* User Layout */}
          </Route>

          {/* <Route path="/admin" element={<AdminLayout/>}/> */}
          {/* Admin Layout */}
          {/* <Route path="/admin" element={<AdminLayout/>}>
            <Route index element={<ProtectedRoute role="admin"> <AdminHomePage/> </ProtectedRoute>} />
            <Route path="users" element={<UserManagement/>}/>
            <Route path="products" element={<ProductManagement/>}/>
            <Route path="products/:id/edit" element={<EditProductPage/>}/>
            <Route path="orders" element={<OrderManagement/>}/>
            <Route path="add-product" element={<AddProduct/> }/>
            <Route path="update-profile" element={<UpdateProfile/> }/>
          </Route> */}
          {/* Staff sign-in — intentionally not linked anywhere */}
          <Route path="/administrator" element={<AdministratorLogin />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route
              index
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <AdminHomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="add-task"
              element={
                <ProtectedRoute role={["merchantise"]}>
                  <CreateTask />
                </ProtectedRoute>
              }
            />
            <Route
              path="view-tasks"
              element={
                <ProtectedRoute role={["merchantise"]}>
                  <ViewTasks />
                </ProtectedRoute>
              }
            />
            <Route
              path="all-tasks"
              element={
                <ProtectedRoute role={["admin"]}>
                  <ViewTasks />
                </ProtectedRoute>
              }
            />
            <Route
              path="inventory"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <InventoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="trend-analysis"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <SalesTrendsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="reports"
              element={
                <ProtectedRoute role={["admin"]}>
                  <AdminReports />
                </ProtectedRoute>
              }
            />
            <Route
              path="revenue"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <RevenueReport />
                </ProtectedRoute>
              }
            />
            <Route
              path="users"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <UserManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="mobile-logins"
              element={
                <ProtectedRoute role={["admin"]}>
                  <MobileLogins />
                </ProtectedRoute>
              }
            />
            <Route
              path="reset-password"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <ResetPassword />
                </ProtectedRoute>
              }
            />
            <Route
              path="products"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <ProductManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="prebookings"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminPrebookings />
                </ProtectedRoute>
              }
            />
            <Route
              path="collab-settings"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <AdminCollabSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="collabs"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <AdminCollabPreview />
                </ProtectedRoute>
              }
            />
            <Route
              path="edit-collab/:id"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <EditCollab />
                </ProtectedRoute>
              }
            />
            <Route
              path="products/:id/edit"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <EditProductPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="orders"
              element={
                <ProtectedRoute role={["admin", "merchantise", "delivery_boy"]}>
                  <OrderManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="returns"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <AdminReturnsManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="add-product"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddProduct />
                </ProtectedRoute>
              }
            />
            <Route
              path="create-offers"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddEditOffer />
                </ProtectedRoute>
              }
            />
            <Route
              path="offers"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminOffersList />
                </ProtectedRoute>
              }
            />
            <Route
              path="edit-offer/:id"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddEditOffer />
                </ProtectedRoute>
              }
            />
            <Route
              path="create-coupon"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddEditCoupon />
                </ProtectedRoute>
              }
            />
            <Route
              path="coupons"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminCouponsList />
                </ProtectedRoute>
              }
            />
            <Route
              path="edit-coupon/:id"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddEditCoupon />
                </ProtectedRoute>
              }
            />

            <Route
              path="contact-messages"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <ViewContacts />
                </ProtectedRoute>
              }
            />
            <Route
              path="website-settings/hero"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <HeroSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="website-settings/theme"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminTheme />
                </ProtectedRoute>
              }
            />
            <Route
              path="website-settings/about"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminAboutSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="website-settings/privacy&policy"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <PrivacyPolicySettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="website-settings/contact"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminContactSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="update-profile"
              element={
                <ProtectedRoute role={["admin", "merchantise", "delivery_boy", "marketing"]}>
                  <UpdateProfile />
                </ProtectedRoute>
              }
            />
            <Route
              path="subscribed-users"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <ViewSubscribers/>
                </ProtectedRoute>
              }
            />
            <Route
              path="email-scheduler"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <MarketingBroadcast />
                </ProtectedRoute>
              }
            />
            <Route
              path="custom-categories"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddMetaOption/>
                </ProtectedRoute>
              }
            />
            <Route
              path="hierarchy"
              element={
                <ProtectedRoute role={["admin", "merchantise", "marketing"]}>
                  <UserHierarchy/>
                </ProtectedRoute>
              }
            />
            <Route
              path="custom-categories"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AddMetaOption/>
                </ProtectedRoute>
              }
            />
            <Route
              path="campaigns"
              element={
                <ProtectedRoute role={["admin", "marketing"]}>
                  <CampaignTracker/>
                </ProtectedRoute>
              }
            />
            <Route
              path="button-analytics"
              element={
                <ProtectedRoute role={["admin", "marketing"]}>
                  <ButtonAnalytics />
                </ProtectedRoute>
              }
            />
            <Route
              path="size-charts"
              element={
                <ProtectedRoute role={["admin", "merchantise"]}>
                  <AdminSizeCharts />
                </ProtectedRoute>
              }
            />
            <Route
              path="shipping-settings"
              element={
                <ProtectedRoute role={["admin"]}>
                  <AdminShippingSettings />
                </ProtectedRoute>
              }
            />
            <Route
              path="legal-settings"
              element={
                <ProtectedRoute role={["admin"]}>
                  <AdminLegalSettings />
                </ProtectedRoute>
              }
            />
            <Route path="fulfillment" element={<ProtectedRoute role={["admin", "merchantise"]}><AdminFulfillment /></ProtectedRoute>} />
            <Route path="fulfillment/orders/:id" element={<ProtectedRoute role="admin"><AdminFulfillmentOrder /></ProtectedRoute>} />
          </Route>

          {/* Fulfillment Executive panel */}
          <Route path="/executive/*" element={<ExecutiveApp />} />
        </SiteRoutes>
        </CurveTransitionProvider>
      </BrowserRouter>
    </Provider>
  );
};

export default App;
