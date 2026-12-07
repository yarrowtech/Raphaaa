import React from 'react'
import Header from '../Common/Header'
import Footer from '../Common/Footer'
import { Outlet, useLocation } from 'react-router-dom'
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
  const isCheckoutPage = location.pathname === "/checkout"
  const isCartPage = location.pathname === "/cart"
  const isCollectionsPage = location.pathname.startsWith("/collections/")
  const isWishlistPage = location.pathname === "/wishlist"
  const isRecentlyViewedPage = location.pathname === "/recently-viewed"
  const isMyActivityPage = location.pathname === "/my-activity"
  const isSettingsPage = location.pathname === "/settings"
  const isUpdateProfilePage = location.pathname === "/update-profile"
  const isHomePage = location.pathname === "/"
  const isStudioPage = location.pathname === "/studio"
  const isVirtualTryOnPage = location.pathname === "/virtual-try-on"
  const isContactPage = location.pathname === "/contact-us"
  const isAboutPage = location.pathname === "/about"
  const hideMobileFooterMenu = isCheckoutPage || isCartPage || isVirtualTryOnPage
  const hideNavbarOnMobile = isCartPage || location.pathname === "/profile" || isRecentlyViewedPage || isMyActivityPage || isSettingsPage || isUpdateProfilePage
  const hideFooterOnMobileRoutes = [
    "/profile",
    "/login",
    "/register",
    "/forgot-password",
    "/checkout",
    "/cart",
  ]
  const hideFooterOnMobile = hideFooterOnMobileRoutes.includes(location.pathname) || isOrderDetailsPage || isRecentlyViewedPage || isMyActivityPage
  const hideFooterOnMobileOnly = isSettingsPage || isUpdateProfilePage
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
          isVirtualTryOnPage
            ? "hidden"
            : isCheckoutPage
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
      <main className={hideMobileFooterMenu ? "pb-0" : "pb-20 lg:pb-0"}>
        <Outlet/>
      </main>
      <div
        className={
          isCollectionsPage
            ? "hidden"
            : isWishlistPage || isRecentlyViewedPage || isMyActivityPage || hideFooterOnMobile
              ? "hidden"
              : hideFooterOnMobileOnly
                ? "hidden lg:block"
                : isHomePage || isStudioPage || isVirtualTryOnPage || isContactPage || isAboutPage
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
      {!isVirtualTryOnPage && <WhatsAppWidget />}
      {!isVirtualTryOnPage && <ExitIntentPopup />}
      {user?._id && <PushNotificationRegistrar />}
    </>
  )
}

export default UserLayout
