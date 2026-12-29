import React, { useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";
import { Helmet } from "react-helmet-async";
import FitFinder from "../components/Products/FitFinder";
import HomeBanner from "../components/Layout/HomeBanner";
import CommunityBanner from "../components/Layout/CommunityBanner";
import HomeFeatures from "../components/Layout/HomeFeatures";
import RecentlyViewedRow from "../components/Products/RecentlyViewedRow";
import ShopByCategory from "../components/Products/ShopByCategory";
import ShopByBudgetOccasion from "../components/Products/ShopByBudgetOccasion";
import LookAndReviews from "../components/Products/LookAndReviews";
import ReelsAndStores from "../components/Products/ReelsAndStores";
import LandingFooter from "../components/Layout/LandingFooter";
import { toast } from "sonner";
import { useNavigate, Link } from "react-router-dom";

const FeaturedCollection = React.lazy(() => import("../components/Products/FeaturedCollection"));

const Home = () => {
  const [fitOpen, setFitOpen] = useState(false);
  const navigate = useNavigate();
  const [activeOffer, setActiveOffer] = useState(null);
  const [offerDismissed, setOfferDismissed] = useState(
    () => sessionStorage.getItem("homeOfferDismissed") === "true"
  );
  const [collabActive, setCollabActive] = useState(null);
  const [wishlistItems, setWishlistItems] = useState([]);

  /* ── Active offer (real, from /api/offers/public) ── */
  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/offers/public`)
      .then(({ data }) => {
        const now = new Date();
        const visible = Array.isArray(data)
          ? data.filter(
              (offer) =>
                offer?.isActive !== false &&
                !offer.couponCode &&
                new Date(offer.startDate) <= now &&
                new Date(offer.endDate) >= now
            )
          : [];
        setActiveOffer(visible[0] || null);
      })
      .catch(() => setActiveOffer(null));
  }, []);

  /* ── Collab gate (existing site behaviour) ── */
  useEffect(() => {
    cachedGet("collabs:active", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/collabs/active`), 2 * 60 * 1000)
      .then((data) => setCollabActive(data.isActive))
      .catch(() => setCollabActive(false));
  }, []);

  /* ── Wishlist (real, for the product-card heart buttons) ── */
  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!token) return;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then((r) => setWishlistItems(Array.isArray(r.data) ? r.data : []))
      .catch(() => {});
  }, []);

  const toggleWish = async (e, product) => {
    e.preventDefault();
    e.stopPropagation();
    const token = localStorage.getItem("userToken");
    if (!token) {
      toast.warning("Please login");
      navigate("/login");
      return;
    }
    const inWishlist = wishlistItems.some((i) => i._id === product._id);
    try {
      if (inWishlist) {
        await axios.delete(
          `${import.meta.env.VITE_BACKEND_URL}/api/wishlist/remove/${product._id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setWishlistItems((prev) => prev.filter((x) => x._id !== product._id));
        toast.success("Removed from wishlist");
      } else {
        await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/wishlist/add/${product._id}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setWishlistItems((prev) => [...prev, product]);
        toast.success("Added to wishlist");
      }
      window.dispatchEvent(new Event("wishlist-updated"));
    } catch {
      toast.error("Something went wrong");
    }
  };

  if (collabActive) {
    return (
      <div>
        <React.Suspense fallback={null}>
          <FeaturedCollection />
        </React.Suspense>
      </div>
    );
  }

  return (
    <>

      <Helmet>
        <title>Raphaaa | Premium Streetwear & Lifestyle</title>
        <meta
          name="description"
          content="Shop premium streetwear, sneakers, and exclusive collections from Raphaaa."
        />
      </Helmet>

      {/* ── Desktop / tablet layout (≥ 1024px) ── */}
      <div className="reference-home" style={{ background: "#faf9fb" }}>
        {activeOffer && !offerDismissed && (
          <div
            className="relative flex items-center justify-center text-center text-white text-sm font-semibold"
            style={{ height: "40px", background: "#111111" }}
          >
            <Link to="/offers" className="px-8">
              {activeOffer.title || "Limited time offer"}
              {activeOffer.offerPercentage > 0 ? ` — ${activeOffer.offerPercentage}% OFF` : ""}
            </Link>
            <button
              type="button"
              aria-label="Dismiss offer banner"
              onClick={() => {
                sessionStorage.setItem("homeOfferDismissed", "true");
                setOfferDismissed(true);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/70 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        <HomeBanner />
        <HomeFeatures />

        <RecentlyViewedRow wishlistItems={wishlistItems} onToggleWish={toggleWish} />
        <ShopByCategory wishlistItems={wishlistItems} onToggleWish={toggleWish} />
        <ShopByBudgetOccasion />
        <LookAndReviews onFindFit={() => setFitOpen(true)} />
        <ReelsAndStores />
        <CommunityBanner />

        <LandingFooter />
        <FitFinder open={fitOpen} onClose={() => setFitOpen(false)} />
      </div>
    </>
  );
};

export default Home;
