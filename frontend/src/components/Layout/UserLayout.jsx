import React from 'react'
import Header from '../Common/Header'
import Footer from '../Common/Footer'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDispatch, useSelector } from 'react-redux'
import ScrollToTopButton from '../Common/ScrollToTopButton'
import WhatsAppWidget from '../Common/WhatsAppWidget'
import ExitIntentPopup from '../Common/ExitIntentPopup'
import MobileFooterNav from './MobileFooterNav'
import { fetchCart } from '../../redux/slices/cartSlice'
import PushNotificationRegistrar from '../Common/PushNotificationRegistrar'

const UserLayout = () => {
  const dispatch = useDispatch()
  const { user, guestId } = useSelector((state) => state.auth)
  const location = useLocation()
  const isOrderDetailsPage = /^\/order\/[^/]+$/.test(location.pathname)
  const isTrackPage = /^\/track\/[^/]+$/.test(location.pathname)
  const isMyOrdersPage = location.pathname === "/my-orders"
  const isCheckoutPage = location.pathname === "/checkout"
  const isCartPage = location.pathname === "/cart"
  const isCollectionsPage = location.pathname.startsWith("/collections/")
  const isProductPage = location.pathname.startsWith("/product/")
  const isWishlistPage = location.pathname === "/wishlist"
  const isRecentlyViewedPage = location.pathname === "/recently-viewed"
  const isMyActivityPage = location.pathname === "/my-activity"
  const isSettingsPage = location.pathname === "/settings"
  const isUpdateProfilePage = location.pathname === "/update-profile"
  const isHomePage = location.pathname === "/"
  const isStudioPage = location.pathname === "/studio"
  const isContactPage = location.pathname === "/contact-us"
  const isAboutPage = location.pathname === "/about"
  const navigate = useNavigate()
  // Info pages opened from the profile menu get a simple back header on mobile
  const INFO_PAGES = {
    "/about": "About Us",
    "/contact-us": "Contact Us",
    "/privacy-policy": "Privacy Policy",
    "/terms": "Terms & Conditions",
    "/shipping-policy": "Shipping Policy",
  }
  const infoTitle = INFO_PAGES[location.pathname]
  const hideMobileFooterMenu = Boolean(infoTitle) || isCheckoutPage || isSettingsPage || isUpdateProfilePage || isMyOrdersPage || isOrderDetailsPage || isTrackPage || isWishlistPage || isCartPage || isCollectionsPage || isProductPage
  const hideNavbarOnMobile = Boolean(infoTitle) || isCollectionsPage || isMyOrdersPage || isOrderDetailsPage || isTrackPage || isWishlistPage || isProductPage || isCartPage || location.pathname === "/profile" || isRecentlyViewedPage || isMyActivityPage || isSettingsPage || isUpdateProfilePage
  const hideFooterOnMobileRoutes = [
    "/profile",
    "/login",
    "/register",
    "/forgot-password",
    "/checkout",
    "/cart",
  ]
  const hideFooterOnMobile = hideFooterOnMobileRoutes.includes(location.pathname) || isOrderDetailsPage || isRecentlyViewedPage || isMyActivityPage
  const hideFooterOnMobileOnly = (Boolean(infoTitle) && !isContactPage && !isAboutPage) || isMyOrdersPage || isSettingsPage || isUpdateProfilePage
  const hideTopbarOnMobile = true

  React.useEffect(() => {
    if (user?._id) {
      dispatch(fetchCart({ userId: user._id }))
      return
    }
    if (guestId) {
      dispatch(fetchCart({ guestId }))
    }
  }, [dispatch, user?._id, guestId])

  return (
    <>
      <div
        className={
          isCheckoutPage
            ? "hidden lg:block"
            : isWishlistPage || isRecentlyViewedPage || isMyActivityPage
              ? "hidden"
              : ""
        }
      >
        <Header
          hideTopbarOnMobile={hideTopbarOnMobile}
          hideNavbarOnMobile={hideNavbarOnMobile}
        />
      </div>
      {infoTitle && (
        <div className="lg:hidden">
          <div className="fixed top-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur flex items-center gap-2 px-2 shadow-[0_1px_0_#EEE]">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/profile"))}
              aria-label="Go back"
              className="w-10 h-10 rounded-full flex items-center justify-center active:bg-gray-100"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
            </button>
            <h1 className="text-[17px] font-bold text-[#17181A]">{infoTitle}</h1>
          </div>
          <div className="h-14" aria-hidden />
        </div>
      )}
      <main className={hideMobileFooterMenu ? "pb-0" : "pb-20 lg:pb-0"}>
        <Outlet/>
      </main>
      <div
        className={
          isCollectionsPage
            ? "hidden"
            : isWishlistPage || isRecentlyViewedPage || isMyActivityPage || hideFooterOnMobile
              ? "hidden"
              : isProductPage
                ? "hidden lg:block"
              : hideFooterOnMobileOnly
                ? "hidden lg:block"
                : isHomePage || isStudioPage || isContactPage || isAboutPage
                  // The home and studio pages render their own footer (or none).
                  ? "hidden"
                  : ""
        }
      >
        <Footer/>
      </div>
      {!hideMobileFooterMenu && <MobileFooterNav />}
      <div className="hidden lg:block">
        <ScrollToTopButton/>
      </div>
      <WhatsAppWidget />
      <ExitIntentPopup />
      {user?._id && <PushNotificationRegistrar />}
    </>
  )
}

export default UserLayout
