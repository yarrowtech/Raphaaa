import React, { useEffect, useState, useMemo, useRef } from "react";
import { toast } from "sonner";
import { trackView } from "../../utils/recentlyViewed";
import { prettyColorLabel, displayColorName } from "../../utils/colorCatalog";
import ProductGrid from "./ProductGrid";
import { HiOutlineShoppingBag } from "react-icons/hi";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
  fetchProductDetails,
  fetchSimilarProducts,
} from "../../redux/slices/productsSlice";
import { addToCart } from "../../redux/slices/cartSlice";
import useCartDrawer from "../../hooks/useCartDrawer";
import useShippingConfig from "../../hooks/useShippingConfig";
import { readSavedLocation, saveLocation } from "../Common/DeliveryLocationSheet";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { BsPatchCheckFill, BsSearch, BsCartPlus, BsCartCheck } from "react-icons/bs";
import { AiOutlineHeart, AiFillHeart } from "react-icons/ai";
import axios from "axios";
import { FiShoppingCart, FiZap } from "react-icons/fi";
import { FiBell } from "react-icons/fi";
import { GoDotFill } from "react-icons/go";
import { FaCartShopping, FaRuler, FaRulerHorizontal } from "react-icons/fa6";
import { FiShare2 } from "react-icons/fi";
import { FiCopy } from "react-icons/fi";
import { buildTrackedProductUrl } from "../../utils/attribution";
//import ProductQA from "./ProductQA";
import { Helmet } from "react-helmet-async";
import { formatCountdown, isSaleLive, isSaleUpcoming } from "../../utils/offerCountdown";
import { cachedGet } from "../../utils/httpCache";
import { trackEvent } from "../Common/SiteTracker";
import CollectionMobileHeader from "./CollectionMobileHeader";
import AddressForm from "../Cart/AddressForm";
import { useSecureImage, proxyImageUrl } from "../../utils/secureImages";
import { HiScale } from "react-icons/hi2";
import {
  getPendingCoupons,
  addPendingCoupon,
  removePendingCoupon,
  onPendingCouponsChange,
} from "../../utils/pendingCoupons";

// Local CSS for the size-chart drawer animation (kept here to avoid global CSS churn)
const _sizeChartDrawerAnim = `
@keyframes slideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
`;

// ─── Shared UI tokens (match the HTML design exactly) ───────────────────────
const UI = {
  accent:        "#7DD3FC",
  accentFg:      "#111111",
  text:          "#111111",
  muted:         "#707072",
  border:        "#EEEEEE",
  borderStrong:  "#D4D5D9",
  surface:       "#faf9fb",
  surfaceAlt:    "#f5f3f5",
  success:       "#0D8275",
  danger:        "#bb0013",
  badgeBg:       "#F8FDFF",
  badgeBorder:   "#7dd3fc",
};

const cx = (...c) => c.filter(Boolean).join(" ");

const ProductDetails = () => {
  const { slug, sku } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { selectedProduct, loading, error, similarProducts } = useSelector(
    (state) => state.products
  );
  const { user, guestId } = useSelector((state) => state.auth);
  const [mainImage, setMainImage] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [isButtonDisabled, setIsButtonDisabled] = useState(
    selectedProduct?.countInStock === 0
  );
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [reviews, setReviews] = useState([]);

  const [myPrebooking, setMyPrebooking] = useState(null);
  const [prebookSubmitting, setPrebookSubmitting] = useState(false);

  const [pincode, setPincode] = useState("");
  const [] = useState(false);

  const productFetchId = selectedProduct?._id;
  const [sortOption, setSortOption] = useState("newest");
  const [ratingFilter, setRatingFilter] = useState(null);
  const [withPhotosFilter, setWithPhotosFilter] = useState(false);
  const [] = useState({});
  const [showAllReviews, setShowAllReviews] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [modalImage, setModalImage] = useState("");
  const [modalIndex, setModalIndex] = useState(0);
  const [modalIsGallery, setModalIsGallery] = useState(false);
  const [paymentOffers, setPaymentOffers] = useState([]);
  const [bankOffersOpen, setBankOffersOpen] = useState(false);
  const [productOffers, setProductOffers] = useState([]);
  const [appliedCoupons, setAppliedCoupons] = useState(() => getPendingCoupons());
  const [modalZoom, setModalZoom] = useState(1);
  const [modalOffset, setModalOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [couponCode] = useState("");
  const [finalPrice, setFinalPrice] = useState(null);
  const [wishlistItems, setWishlistItems] = useState([]);
  const [isBuyingNow, setIsBuyingNow] = useState(false);
  const [isBuyNowDisabled, setIsBuyNowDisabled] = useState(false);
  const [displayCount, setDisplayCount] = useState(8);

  const [, setFeaturedCollab] = useState(null);
  const [zoom, setZoom] = useState({ active: false, x: 50, y: 50 });
  const [zoomPanel, setZoomPanel] = useState({ top: 0, left: 0, size: 0 });

  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [publicOffers, setPublicOffers] = useState([]);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [catalogProducts, setCatalogProducts] = useState([]);
  const [fbtProducts, setFbtProducts] = useState([]);
  const [ctlProducts, setCtlProducts] = useState([]);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [sizeChartTab, setSizeChartTab] = useState("chart");
  const [isNotifySubmitting, setIsNotifySubmitting] = useState(false);
  const [isNotifySubscribed, setIsNotifySubscribed] = useState(false);
  const [thumbAtTop, setThumbAtTop] = useState(true);
  const [thumbAtBottom, setThumbAtBottom] = useState(false);
  const modalTouchRef = useRef({
    mode: null,
    startX: 0,
    startY: 0,
    startOffsetX: 0,
    startOffsetY: 0,
    startDistance: 0,
    startZoom: 1,
  });

  const cart = useSelector((state) => state.cart);

  useEffect(() => {
    const styleTag = document.createElement("style");
    styleTag.setAttribute("data-sizechart-drawer", "true");
    styleTag.innerHTML = _sizeChartDrawerAnim;
    document.head.appendChild(styleTag);
    return () => {
      try {
        document.head.removeChild(styleTag);
      } catch { /* Already removed on cleanup. */ }
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    cachedGet(
      "offers:public",
      () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/offers/public`),
      60 * 1000
    )
      .then((data) => setPublicOffers(Array.isArray(data) ? data : []))
      .catch(() => setPublicOffers([]));
  }, []);

  useEffect(() => {
    const fetchOffers = async () => {
      try {
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/offers/payment`
        );
        if (Array.isArray(data)) setPaymentOffers(data);
      } catch (error) {
        console.error("Failed to fetch payment offers:", error);
      }
    };
    fetchOffers();
  }, []);

  useEffect(() => {
    const pid = selectedProduct?._id;
    if (!pid) {
      setProductOffers([]);
      return;
    }
    let cancelled = false;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/offers/for-product/${pid}`, {
        headers: localStorage.getItem("userToken") ? { Authorization: `Bearer ${localStorage.getItem("userToken")}` } : {},
      })
      .then(({ data }) => {
        if (!cancelled && Array.isArray(data)) setProductOffers(data);
      })
      .catch(() => {
        if (!cancelled) setProductOffers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProduct?._id]);

  useEffect(() => onPendingCouponsChange(setAppliedCoupons), []);

  const hasColorVariants =
    Array.isArray(selectedProduct?.colorVariants) && selectedProduct.colorVariants.length > 0;
  const hasLegacyVariants =
    !hasColorVariants &&
    Array.isArray(selectedProduct?.variants) && selectedProduct.variants.length > 0;

  const effectiveColors = hasColorVariants
    ? [...new Set(selectedProduct.colorVariants.map((cv) => cv.color).filter(Boolean))]
    : hasLegacyVariants
    ? [...new Set(selectedProduct.variants.map((v) => v.color).filter(Boolean))]
    : selectedProduct?.colors || [];

  const activeColorVariant = hasColorVariants && selectedColor
    ? selectedProduct.colorVariants.find(
        (cv) => String(cv.color || "").toLowerCase() === String(selectedColor || "").toLowerCase()
      )
    : null;

  const displayImages = activeColorVariant?.images?.length
    ? activeColorVariant.images
    : selectedProduct?.images || [];

  const effectiveMainImage =
    displayImages.length > 0
      ? (displayImages.some((img) => img.url === mainImage)
          ? mainImage
          : displayImages[0].url)
      : mainImage;
  const modalImages = displayImages.map((img) => img.url).filter(Boolean);
  const modalCurrentImage = modalIsGallery
    ? (modalImages[modalIndex] || modalImage || effectiveMainImage || selectedProduct?.images?.[0]?.url || "")
    : (modalImage || effectiveMainImage || selectedProduct?.images?.[0]?.url || "");

  // Hover-zoom lens uses a CSS background, so give it the secured (blob:) image too.
  const zoomImageSrc = useSecureImage(effectiveMainImage || selectedProduct?.images?.[0]?.url || "");

  // Analytics: record each gallery image (front, back, …) the shopper actually
  // looks at — once per image per visit to this product page.
  const seenImagesRef = useRef({ productId: null, urls: new Set() });
  const zoomedImage = modalImage ? modalCurrentImage : "";
  useEffect(() => {
    const productId = selectedProduct?._id;
    if (!productId || !displayImages.length) return;
    if (seenImagesRef.current.productId !== productId) {
      seenImagesRef.current = { productId, urls: new Set() };
    }
    for (const url of [effectiveMainImage, zoomedImage]) {
      if (!url || seenImagesRef.current.urls.has(url)) continue;
      const index = displayImages.findIndex((img) => img.url === url);
      if (index < 0) continue;
      seenImagesRef.current.urls.add(url);
      const colour = activeColorVariant ? activeColorVariant.colorName || activeColorVariant.color : "";
      const name = displayImages[index].altText?.trim() || `Image ${index + 1}`;
      trackEvent({ type: "image_view", product: productId, index, label: colour ? `${colour} · ${name}` : name });
    }
  }, [selectedProduct?._id, effectiveMainImage, zoomedImage]); // eslint-disable-line react-hooks/exhaustive-deps

  const effectiveSizes = hasColorVariants
    ? activeColorVariant
      ? activeColorVariant.sizes.map((s) => s.size).filter(Boolean)
      : []
    : hasLegacyVariants
    ? [...new Set(
        selectedProduct.variants
          .filter((v) => !selectedColor || String(v.color || "").toLowerCase() === String(selectedColor || "").toLowerCase())
          .map((v) => v.size)
          .filter(Boolean)
      )]
    : selectedProduct?.sizes || [];

  const getSizeStock = (size, forColor = selectedColor) => {
    const sameColor = (c) => String(c || "").toLowerCase() === String(forColor || "").toLowerCase();
    if (hasColorVariants) {
      const sz = selectedProduct.colorVariants.find((cv) => sameColor(cv.color))?.sizes.find(
        (s) => String(s.size || "").toLowerCase() === String(size || "").toLowerCase()
      );
      return Number(sz?.countInStock || 0);
    }
    if (hasLegacyVariants) {
      const v = selectedProduct.variants.find(
        (v) =>
          sameColor(v.color) &&
          String(v.size  || "").toLowerCase() === String(size  || "").toLowerCase()
      );
      return Number(v?.countInStock || 0);
    }
    return Number(selectedProduct?.countInStock || 0);
  };

  const matchedColorSizeEntry = (() => {
    if (hasColorVariants && activeColorVariant && selectedSize) {
      return activeColorVariant.sizes.find(
        (s) => String(s.size || "").toLowerCase() === String(selectedSize || "").toLowerCase()
      ) || null;
    }
    if (hasLegacyVariants && selectedColor && selectedSize) {
      return selectedProduct.variants.find(
        (v) =>
          String(v.color || "").toLowerCase() === String(selectedColor || "").toLowerCase() &&
          String(v.size  || "").toLowerCase() === String(selectedSize  || "").toLowerCase()
      ) || null;
    }
    return null;
  })();

  const matchedVariantBySku =
    hasLegacyVariants && sku
      ? selectedProduct.variants.find((v) => String(v?.sku || "") === String(sku))
      : null;

  const overallStock = Number(selectedProduct?.countInStock || 0);
  const selectedVariantStock = matchedColorSizeEntry
    ? Number(matchedColorSizeEntry.countInStock || 0)
    : matchedVariantBySku
    ? Number(matchedVariantBySku.countInStock || 0)
    : overallStock;

  const isOutOfStock = overallStock <= 0 || (selectedSize ? selectedVariantStock <= 0 : false);

  const isPrebookOpenMode = Boolean(
    selectedProduct?.prebooking?.enabled && selectedProduct?.prebooking?.status === "open"
  );
  const resolveTimedOffer = (product) => {
    const timed = product?.timedOffer || null;
    if (timed) return timed;

    const matched = publicOffers.find((offer) =>
      Array.isArray(offer.productIds) &&
      offer.productIds.some((item) => String(item?._id || item) === String(product?._id))
    );
    if (!matched) return null;

    const nowTs = Date.now();
    const startsAt = matched.startDate;
    const endsAt = matched.endDate;
    const isLive = nowTs >= new Date(startsAt).getTime() && nowTs <= new Date(endsAt).getTime();
    const isUpcoming = nowTs < new Date(startsAt).getTime();
    return {
      status: isLive ? "live" : isUpcoming ? "upcoming" : "expired",
      startsAt,
      endsAt,
      offerPercentage: Number(matched.offerPercentage || matched.benefit?.percent || 0),
      title: matched.title,
      originalPrice: Number(product?.price || 0),
      discountPrice: Number(
        (
          Number(product?.price || 0) -
          (Number(product?.price || 0) * Number(matched.offerPercentage || matched.benefit?.percent || 0)) / 100
        ).toFixed(2)
      ),
    };
  };
  const matchingPublicOffer = publicOffers.find((offer) =>
    Array.isArray(offer.productIds) &&
    offer.productIds.some((item) => String(item?._id || item) === String(selectedProduct?._id))
  );
  const timedOffer = resolveTimedOffer(selectedProduct);
  const fallbackOffer = !timedOffer && matchingPublicOffer ? {
    status: Date.now() >= new Date(matchingPublicOffer.startDate).getTime() && Date.now() <= new Date(matchingPublicOffer.endDate).getTime()
      ? "live"
      : Date.now() < new Date(matchingPublicOffer.startDate).getTime()
      ? "upcoming"
      : "expired",
    startsAt: matchingPublicOffer.startDate,
    endsAt: matchingPublicOffer.endDate,
    offerPercentage: Number(matchingPublicOffer.offerPercentage || matchingPublicOffer.benefit?.percent || 0),
    title: matchingPublicOffer.title,
    originalPrice: Number(selectedProduct?.price || 0),
    discountPrice: Number(
      (
        Number(selectedProduct?.price || 0) -
        (Number(selectedProduct?.price || 0) * Number(matchingPublicOffer.offerPercentage || matchingPublicOffer.benefit?.percent || 0)) / 100
      ).toFixed(2)
    ),
  } : null;
  const activeSaleOffer = timedOffer || fallbackOffer;
  const saleStartAt = activeSaleOffer?.startsAt || activeSaleOffer?.startDate || null;
  const saleEndAt = activeSaleOffer?.endsAt || activeSaleOffer?.endDate || null;
  const salePhase = activeSaleOffer && saleStartAt && saleEndAt
    ? now >= new Date(saleStartAt).getTime() && now <= new Date(saleEndAt).getTime()
      ? "live"
      : now < new Date(saleStartAt).getTime()
      ? "upcoming"
      : "expired"
    : activeSaleOffer?.status || null;
  const saleLabel = activeSaleOffer
    ? (salePhase === "live"
        ? "Sale is live now"
        : salePhase === "upcoming"
        ? `💥 Sale starts in ${formatCountdown(saleStartAt, now)}`
        : "")
    : "";
  const saleLive = salePhase === "live";
  const saleUpcoming = salePhase === "upcoming";
  const originalPrice = Number(selectedProduct?.price || 0);
  const apiDisplayPrice = Number(
    selectedProduct?.displayPrice ??
      selectedProduct?.discountPrice ??
      originalPrice
  );
  const resolvedOfferPercentage = Number(
    activeSaleOffer?.offerPercentage ||
      selectedProduct?.offerPercentage ||
      0
  );
  const computedOfferPrice = resolvedOfferPercentage > 0
    ? Number((originalPrice - (originalPrice * resolvedOfferPercentage) / 100).toFixed(2))
    : originalPrice;
  const priceCandidates = [
    activeSaleOffer?.discountPrice,
    selectedProduct?.timedOffer?.discountPrice,
    apiDisplayPrice,
    computedOfferPrice,
  ]
    .map(Number)
    .filter((price) => Number.isFinite(price) && price > 0);
  const displayPrice = priceCandidates.length > 0
    ? Math.min(...priceCandidates)
    : originalPrice;
  const showDiscount = displayPrice > 0 && displayPrice < originalPrice;
  const timedOfferBadge = saleLabel;

  const PM_LABELS = {
    Razorpay: "prepaid / cards / UPI",
    cash_on_delivery: "Cash on Delivery",
    PayPal: "PayPal",
  };

  const estimateOfferSaving = (offer) => {
    const unit = Number(displayPrice) || 0;
    if (unit <= 0 || offer.scope === "shipping") return 0;
    let saving = 0;
    if (offer.benefitType === "flat") {
      saving = Math.min(unit, Number(offer.amount) || 0);
    } else {
      saving = (unit * (Number(offer.percent) || 0)) / 100;
      if (offer.maxDiscount != null) saving = Math.min(saving, Number(offer.maxDiscount));
    }
    return Math.round(saving);
  };

  const couponOffers = productOffers.filter((o) => o.couponCode);
  const autoOffers = productOffers.filter((o) => !o.couponCode);
  const [dealSheetOpen, setDealSheetOpen] = useState(false);
  const bestCouponSaving = couponOffers.reduce((m, o) => Math.max(m, estimateOfferSaving(o)), 0);
  const autoSaving = autoOffers.reduce((m, o) => m + estimateOfferSaving(o), 0);
  const dealSaving = Math.min(Math.max(0, Number(displayPrice) - 1), bestCouponSaving + autoSaving);
  const dealPrice = Math.max(0, Math.floor(Number(displayPrice) - dealSaving));
  const hasAnyDeal = couponOffers.length > 0 || autoOffers.length > 0 || paymentOffers.length > 0;
  useEffect(() => {
    if (!dealSheetOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [dealSheetOpen]);

  const isCouponApplied = (code) =>
    appliedCoupons.includes(String(code || "").trim().toUpperCase());

  const handleApplyCouponOffer = (offer) => {
    if (!offer?.couponCode) return;
    if (isCouponApplied(offer.couponCode)) {
      setAppliedCoupons(removePendingCoupon(offer.couponCode));
      toast.success(`Removed ${offer.couponCode}`);
      return;
    }
    setAppliedCoupons(addPendingCoupon(offer.couponCode));
    const saved = estimateOfferSaving(offer);
    toast.success(
      saved > 0
        ? `${offer.couponCode} applied — save about ₹${saved.toLocaleString("en-IN")} at checkout`
        : `${offer.couponCode} applied — savings shown at checkout`
    );
  };

  const getCardTimedOffer = (product) => {
    const timed = product?.timedOffer || null;
    if (timed) return timed;

    const matched = publicOffers.find((offer) =>
      Array.isArray(offer.productIds) &&
      offer.productIds.some((item) => String(item?._id || item) === String(product?._id))
    );
    if (!matched) return null;

    const nowTs = Date.now();
    const startsAt = matched.startDate;
    const endsAt = matched.endDate;
    const isLive = nowTs >= new Date(startsAt).getTime() && nowTs <= new Date(endsAt).getTime();
    const isUpcoming = nowTs < new Date(startsAt).getTime();

    return {
      status: isLive ? "live" : isUpcoming ? "upcoming" : "expired",
      startsAt,
      endsAt,
      offerPercentage: Number(matched.offerPercentage || matched.benefit?.percent || 0),
      title: matched.title,
      originalPrice: Number(product?.price || 0),
      discountPrice: Number(
        (
          Number(product?.price || 0) -
          (Number(product?.price || 0) * Number(matched.offerPercentage || matched.benefit?.percent || 0)) / 100
        ).toFixed(2)
      ),
    };
  };

  const getColorVariantCount = (product) => {
    if (Array.isArray(product?.colorVariants) && product.colorVariants.length > 0) {
      return new Set(product.colorVariants.map((variant) => String(variant?.color || "").trim()).filter(Boolean)).size;
    }
    if (Array.isArray(product?.variants) && product.variants.length > 0) {
      return new Set(product.variants.map((variant) => String(variant?.color || "").trim()).filter(Boolean)).size;
    }
    return 0;
  };

  const [, setViewersNow] = React.useState(() => Math.floor(Math.random() * 18) + 4);
  React.useEffect(() => {
    const id = setInterval(() => setViewersNow(Math.floor(Math.random() * 18) + 4), 30000);
    return () => clearInterval(id);
  }, []);

  /* Mobile/tablet: swipe gallery index + fixed "Add to Bag" bar that
     hides while the in-page Add to Bag button is on screen. */
  const [mobileSlide, setMobileSlide] = React.useState(0);
  const [similarSheetOpen, setSimilarSheetOpen] = React.useState(false);
  /* Size required before Add to Cart:
     - in-page button (with quantity): shake the size chips
     - fixed bottom bar: open a "Select Size" sheet */
  const [sizeShake, setSizeShake] = React.useState(0);
  const [sizeSheetOpen, setSizeSheetOpen] = React.useState(false);
  const needsSize = () => !isOutOfStock && (effectiveSizes?.length || 0) > 0 && !selectedSize;
  const handleInlineAddToCart = () => {
    if (needsSize()) {
      setSizeShake((n) => n + 1);
      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (navigator.vibrate) navigator.vibrate(60);
      toast.error("Please select a size", { duration: 1500 });
      return;
    }
    handleAddToCart();
  };
  /* Already in the cart (same product + selected size)? -> "Go to Cart" */
  const inCart = Boolean(
    selectedSize &&
    (cart?.cart?.products || []).some(
      (it) => String(it?.productId) === String(selectedProduct?._id) && String(it?.size || "") === String(selectedSize)
    )
  );
  const { openCart: goToCart } = useCartDrawer();
  const handleInlineBuyNow = () => {
    if (needsSize()) {
      setSizeShake((n) => n + 1);
      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (navigator.vibrate) navigator.vibrate(60);
      toast.error("Please select a size", { duration: 1500 });
      return;
    }
    handleBuyNow();
  };
  const handleFixedBuyNow = () => {
    if (needsSize()) { setSizeSheetOpen(true); return; }
    handleBuyNow();
  };
  const handleFixedAddToCart = () => {
    if (needsSize()) { setSizeSheetOpen(true); return; }
    handleAddToCart();
  };
  React.useEffect(() => {
    if (!sizeSheetOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [sizeSheetOpen]);
  const openSizeChart = () => {
    if (!selectedProduct?.sizeChart?.imageUrl && !selectedProduct?.sizeChart?.measureImageUrl) {
      toast.error("Size chart not available for this product.");
      return;
    }
    setSizeChartTab("chart");
    setSizeChartOpen(true);
  };
  /* Short share link (server renders the image/name preview for WhatsApp etc.) */
  const [shortLink, setShortLink] = React.useState("");
  React.useEffect(() => { setShortLink(""); }, [selectedProduct?._id]);
  React.useEffect(() => {
    if (!shareOpen || shortLink || !selectedProduct?._id) return;
    axios
      .post(`${import.meta.env.VITE_BACKEND_URL}/api/share/product/${selectedProduct._id}`)
      .then(({ data }) => data?.url && setShortLink(data.url))
      .catch(() => {});
  }, [shareOpen, shortLink, selectedProduct?._id]);
  const shareUrl = (platform) => (shortLink ? `${shortLink}?src=${platform}` : buildTrackedProductUrl(platform));
  const shareText = (platform) => `${selectedProduct?.name || "Check this out"}\n${shareUrl(platform)}`;
  const [reviewsPageOpen, setReviewsPageOpen] = React.useState(false);
  const [expandedReviews, setExpandedReviews] = React.useState({});
  React.useEffect(() => {
    if (!reviewsPageOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [reviewsPageOpen]);
  const [bestSellers, setBestSellers] = React.useState([]);
  React.useEffect(() => {
    let alive = true;
    cachedGet("best-sellers", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/best-seller`).then((r) => r.data), 5 * 60_000)
      .then((d) => alive && setBestSellers(Array.isArray(d) ? d : []))
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  React.useEffect(() => {
    if (!similarSheetOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [similarSheetOpen]);
  const etaUser = useSelector((st) => st.auth?.user);
  /* Saved addresses come from /api/user/addresses (the auth user object in
     Redux doesn't carry them). */
  const [savedAddrs, setSavedAddrs] = React.useState([]);
  React.useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!etaUser || !token) { setSavedAddrs([]); return undefined; }
    let alive = true;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/user/addresses`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => alive && setSavedAddrs(Array.isArray(data) ? data : data?.addresses || []))
      .catch(() => alive && setSavedAddrs(etaUser?.addresses || []));
    const onUpdate = (e) => Array.isArray(e.detail) && setSavedAddrs(e.detail);
    window.addEventListener("address:list-updated", onUpdate);
    return () => { alive = false; window.removeEventListener("address:list-updated", onUpdate); };
  }, [etaUser]);
  const etaAddr = savedAddrs.find((a) => a?.isDefault) || savedAddrs[0];
  /* Delivery location chosen in the mobile "Select Delivery Location" sheet
     (saved address, typed pincode or current location). Falls back to the
     user's default address. */
  const [pickedLoc, setPickedLoc] = React.useState(() => {
    const saved = readSavedLocation();
    return saved?.pin ? { pin: saved.pin, label: saved.label || "" } : null;
  }); // { pin, label }
  const [addrSheetOpen, setAddrSheetOpen] = React.useState(false);
  const [newAddrOpen, setNewAddrOpen] = React.useState(false);
  React.useEffect(() => {
    if (!newAddrOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [newAddrOpen]);
  const [sheetPin, setSheetPin] = React.useState("");
  const [locating, setLocating] = React.useState(false);
  const defaultLoc = etaAddr && /^\d{6}$/.test(String(etaAddr.postalCode || etaAddr.pincode || "").trim())
    ? { pin: String(etaAddr.postalCode || etaAddr.pincode).trim(), label: [etaAddr.city, etaAddr.state].filter(Boolean).join(" - "), addr: etaAddr }
    : null;
  const activeLoc = pickedLoc || (etaUser ? defaultLoc : null);
  const etaPin = activeLoc?.pin || "";
  const [etaRetry, setEtaRetry] = React.useState(0);
  const [etaDate, setEtaDate] = React.useState(null);
  const [etaInfo, setEtaInfo] = React.useState(null); // full /delivery/check response
  React.useEffect(() => {
    setEtaDate(null);
    setEtaInfo(null);
    if (!/^\d{6}$/.test(etaPin)) return undefined;
    let alive = true;
    cachedGet(`delivery-eta:${etaPin}`, () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/delivery/check?pincode=${etaPin}`).then((r) => r.data), 10 * 60_000)
      .then((d) => {
        if (!alive || !d) return;
        setEtaInfo(d);
        if (!d.isDeliverable || !d.deliveryDate) return;
        const dt = new Date(d.deliveryDate);
        setEtaDate(isNaN(dt) ? String(d.deliveryDate) : dt.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }));
      })
      .catch(() => alive && setEtaInfo({ error: true }));
    return () => { alive = false; };
  }, [etaPin, etaRetry]);
  // Remember the pincode (not the full address) so the next product shows its date straight away.
  React.useEffect(() => {
    if (pickedLoc?.pin) saveLocation({ pin: pickedLoc.pin, label: pickedLoc.label || "" });
  }, [pickedLoc]);
  // The desktop pincode box and the mobile address sheet share one location.
  React.useEffect(() => { if (etaPin) setPincode(etaPin); }, [etaPin]);
  React.useEffect(() => {
    if (!/^\d{6}$/.test(pincode) || pincode === etaPin) return undefined;
    const timer = setTimeout(() => setPickedLoc({ pin: pincode, label: "" }), 450);
    return () => clearTimeout(timer);
  }, [pincode, etaPin]);
  const isCheckingDelivery = Boolean(etaPin) && pincode === etaPin && !etaInfo;
  const deliveryInfo = !etaInfo || pincode !== etaPin
    ? null
    : etaInfo.error
    ? { isDeliverable: false, message: "Unable to check delivery now. Please try again." }
    : etaInfo;

  /* Returns: the product's own window, counted from the estimated delivery date. */
  const returnPolicy = selectedProduct?.returnPolicy;
  const returnDays = Number.isFinite(Number(returnPolicy?.days ?? 7)) ? Number(returnPolicy?.days ?? 7) : 7;
  const isReturnable = returnPolicy?.eligible !== false && returnDays > 0;
  const returnByDate = (() => {
    if (!isReturnable || !etaInfo?.isDeliverable || !etaInfo.deliveryDate) return "";
    const d = new Date(etaInfo.deliveryDate);
    if (isNaN(d)) return "";
    d.setDate(d.getDate() + returnDays);
    return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  })();
  /* Delivery charge, by the same rules the checkout uses. */
  const shipConfig = useShippingConfig();
  const deliveryFeeText = (() => {
    if (!shipConfig) return "";
    const rupees = (n) => `₹${n.toLocaleString("en-IN")}`;
    const extra = Number(selectedProduct?.extraShippingCharge) || 0;
    const baseFree =
      selectedProduct?.freeShipping === true ||
      shipConfig.base <= 0 ||
      Number(displayPrice || 0) * quantity >= shipConfig.freeAbove;
    if (baseFree) return extra > 0 ? `${rupees(extra)} delivery charge` : "Free delivery";
    return `${rupees(shipConfig.base + extra)} delivery · ${extra > 0 ? "less" : "free"} above ${rupees(shipConfig.freeAbove)}`;
  })();
  React.useEffect(() => {
    if (!addrSheetOpen) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [addrSheetOpen]);
  const addrTypeTag = (type) => {
    if (!type) return null;
    const t = String(type);
    const d = t === "Home"
      ? "M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"
      : t === "Work"
      ? "M4 8h16v12H4zM9 8V5h6v3M4 13h16"
      : "M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z";
    return (
      <span className="ml-2 inline-flex items-center gap-1 align-middle text-[10.5px] font-bold uppercase text-white bg-sky-700 rounded px-1.5 py-0.5">
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
        {t === "Work" ? "Office" : t}
      </span>
    );
  };
  const pickPin = (pin, label = "", addr = null) => {
    if (!/^\d{6}$/.test(pin)) { toast.error("Please enter a valid 6-digit pincode"); return; }
    setPickedLoc({ pin, label, addr });
    setAddrSheetOpen(false);
  };
  const useCurrentLocation = () => {
    if (!navigator.geolocation) { toast.error("Location is not supported on this device"); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { data } = await axios.get("https://nominatim.openstreetmap.org/reverse", {
            params: { format: "json", lat: coords.latitude, lon: coords.longitude, addressdetails: 1 },
          });
          const a = data?.address || {};
          const pin = String(a.postcode || "").replace(/\s/g, "");
          if (!/^\d{6}$/.test(pin)) throw new Error("no pin");
          pickPin(pin, [a.suburb || a.village || a.town || a.city || a.county, a.state].filter(Boolean).join(" - "));
        } catch {
          toast.error("Couldn't detect your pincode. Please enter it manually.");
        } finally {
          setLocating(false);
        }
      },
      () => { setLocating(false); toast.error("Location permission is off. Please allow it or enter a pincode."); },
      { enableHighAccuracy: false, timeout: 10000 }
    );
  };
  const [inlineCtaVisible, setInlineCtaVisible] = React.useState(true);
  const [inlineCtaEl, setInlineCtaEl] = React.useState(null);
  React.useEffect(() => {
    if (!inlineCtaEl) { setInlineCtaVisible(true); return undefined; }
    // Show the fixed bar only while the in-page button is still BELOW the
    // screen. Once the user has scrolled to / past it, keep it hidden.
    const io = new IntersectionObserver(([e]) => setInlineCtaVisible(e.isIntersecting || e.boundingClientRect.top < 0), { threshold: 0.1 });
    io.observe(inlineCtaEl);
    return () => io.disconnect();
  }, [inlineCtaEl]);

  const [showStickyCTA, setShowStickyCTA] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setShowStickyCTA(window.scrollY > 300);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const selectedVariantSku =
    matchedColorSizeEntry?.sku ||
    matchedVariantBySku?.sku ||
    selectedProduct?.skuCode ||
    selectedProduct?.sku;

  const handleZoomEnter = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.min(rect.height, 440);
    setZoomPanel({ top: rect.top, left: rect.right + 14, size });
    setZoom((s) => ({ ...s, active: true }));
  };

  const handleZoomLeave = () => setZoom({ active: false, x: 50, y: 50 });

  const handleZoomMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoom((prev) => ({ ...prev, x, y }));
  };

  const handleZoomTouchMove = (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((t.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((t.clientY - rect.top) / rect.height) * 100));
    setZoom((prev) => ({ ...prev, x, y }));
  };

  useEffect(() => {
    const fetchWishlist = async () => {
      const token = localStorage.getItem("userToken");
      if (!token) return;
      try {
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/wishlist`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setWishlistItems(data);
      } catch (err) {
        console.error("Error fetching wishlist:", err);
      }
    };
    fetchWishlist();
  }, []);

  const isInWishlist = (productId) => {
    return wishlistItems.some((item) => item._id === productId);
  };

  useEffect(() => {
    const productId = selectedProduct?._id;
    if (!productId || !selectedProduct?.prebooking?.enabled) {
      setMyPrebooking(null);
      return;
    }
    const token = localStorage.getItem("userToken");
    if (!token) {
      setMyPrebooking(null);
      return;
    }
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/prebookings/mine/${productId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      .then(({ data }) => setMyPrebooking(data))
      .catch(() => setMyPrebooking(null));
  }, [selectedProduct?._id, selectedProduct?.prebooking?.enabled]);

  const handlePrebook = async () => {
    const token = localStorage.getItem("userToken");
    if (!token) {
      toast.warning("Please login to prebook this product");
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (hasColorVariants && (!selectedColor || !selectedSize)) {
      toast.warning("Please select a color and size before prebooking");
      return;
    }
    setPrebookSubmitting(true);
    try {
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/prebookings/${selectedProduct._id}`,
        { size: selectedSize, color: selectedColor },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMyPrebooking(data);
      toast.success("You're in! We'll email you the moment this product is ready.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to reserve a prebooking slot");
    } finally {
      setPrebookSubmitting(false);
    }
  };

  const handleRemoveFromWishlist = async (productId) => {
    try {
      const token = localStorage.getItem("userToken");
      if (!token) {
        toast.warning("Please login to add itmes to wishlist");
        navigate("/login");
        return;
      }
      await axios.delete(
        `${import.meta.env.VITE_BACKEND_URL}/api/wishlist/remove/${productId}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success("Removed from wishlist");
      setWishlistItems((prev) => prev.filter((item) => item._id !== productId));
      window.dispatchEvent(new Event("wishlist-updated"));
    } catch (err) {
      console.error("Failed to remove from wishlist:", err);
      toast.error("Failed to remove from wishlist");
    }
  };

  const handleAddToWishlist = async (product) => {
    try {
      const token = localStorage.getItem("userToken");
      if (!token) {
        toast.warning("Please login to add itmes to wishlist");
        navigate("/login");
        return;
      }
      await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/wishlist/add/${product._id}`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      toast.success(`${product.name} added to wishlist`);
      setWishlistItems((prev) => [...prev, product]);
      window.dispatchEvent(new Event("wishlist-updated"));
    } catch (error) {
      console.error("Failed to add to wishlist:", error);
      toast.error("Failed to add to wishlist");
    }
  };

  useEffect(() => {
    const isMongoId = (s) => /^[a-f\d]{24}$/i.test(String(s || ""));

    const fetchByParams = async () => {
      try {
        if (isMongoId(sku)) {
          dispatch(fetchProductDetails(sku));
          dispatch(fetchSimilarProducts(sku));
          axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products`)
            .then(({ data }) => setCatalogProducts(Array.isArray(data) ? data : []))
            .catch(() => {});
          return;
        }

        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/products`
        );
        setCatalogProducts(Array.isArray(data) ? data : []);

        const toSlug = (name = "") =>
          name.toLowerCase().trim().replace(/\s+/g, "-");

        let matchedProduct = null;
        if (sku) {
          matchedProduct = data.find((p) => {
            if (String(p.skuCode || p.sku || p._id) === String(sku)) return true;
            if (Array.isArray(p.colorVariants)) {
              for (const cv of p.colorVariants) {
                if (Array.isArray(cv.sizes) && cv.sizes.some((s) => String(s?.sku || "") === String(sku)))
                  return true;
              }
            }
            if (Array.isArray(p.variants) && p.variants.some((v) => String(v?.sku || "") === String(sku)))
              return true;
            return false;
          });
        }

        if (!matchedProduct && slug) {
          matchedProduct = data.find((p) => toSlug(p.name) === toSlug(slug));
        }

        if (matchedProduct) {
          dispatch(fetchProductDetails(matchedProduct._id));
          dispatch(fetchSimilarProducts(matchedProduct._id));
        } else {
          toast.error("Product not found");
        }
      } catch (err) {
        console.error("Error fetching product by slug:", err);
      }
    };

    fetchByParams();
  }, [slug, sku, dispatch]);

  const resolvedSimilarProducts = useMemo(() => {
    if (Array.isArray(similarProducts) && similarProducts.length > 0) {
      return similarProducts;
    }
    if (!selectedProduct || !Array.isArray(catalogProducts)) return [];
    return catalogProducts
      .filter(
        (p) =>
          p?._id !== selectedProduct?._id &&
          String(p?.category || "").toLowerCase() ===
            String(selectedProduct?.category || "").toLowerCase()
      )
      .slice(0, 12);
  }, [similarProducts, selectedProduct, catalogProducts]);

  

  useEffect(() => {
    const p = selectedProduct;
    if (!p?._id) return;

    trackView(p);

    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/recommendations/fbt/${p._id}?limit=8`)
      .then((res) => setFbtProducts(Array.isArray(res.data) ? res.data : []))
      .catch(() => setFbtProducts([]));

    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/recommendations/complete-the-look/${p._id}?limit=6`)
      .then((res) => setCtlProducts(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCtlProducts([]));
  }, [selectedProduct?._id]);

  useEffect(() => {
    if (!sizeChartOpen) return;
    const escHandler = (e) => {
      if (e.key === "Escape") setSizeChartOpen(false);
    };
    document.addEventListener("keydown", escHandler);
    return () => document.removeEventListener("keydown", escHandler);
  }, [sizeChartOpen]);

  const handleBuyNow = async () => {
    if (isOutOfStock) {
      toast.error("This product is out of stock.");
      return;
    }
    if (!selectedSize || !selectedColor) {
      toast.error("Please select a size and color.");
      return;
    }
    const cartItems = cart?.products || [];
    const totalQuantity = cartItems.reduce((acc, item) => acc + item.quantity, 0);
    if (totalQuantity >= 10) {
      toast.error("You can buy up to 10 items only.");
      return;
    }
    setIsBuyingNow(true);
    setIsBuyNowDisabled(true);

    const alreadyInCart = cartItems.find(
      (item) =>
        item.productId === selectedProduct._id &&
        item.size === selectedSize &&
        item.color === selectedColor
    );

    try {
      if (!user) {
        if (!alreadyInCart) {
          const guestId = localStorage.getItem("guestId");
          const res = await dispatch(
            addToCart({
              productId: selectedProduct._id,
              quantity,
              size: selectedSize,
              color: selectedColor,
              sku: selectedVariantSku,
              guestId,
            })
          );
          if (res.meta.requestStatus !== "fulfilled") {
            toast.error("Failed to add product. Try again.");
            return;
          }
        }
        toast.warning("Please login to continue.");
        navigate("/login?redirect=%2Fcheckout");
        return;
      }

      if (!alreadyInCart) {
        const user = JSON.parse(localStorage.getItem("userInfo"));
        const guestId = localStorage.getItem("guestId");
        const res = await dispatch(
          addToCart({
            productId: selectedProduct._id,
            quantity,
            size: selectedSize,
            color: selectedColor,
            sku: selectedVariantSku,
            userId: user?._id,
            guestId,
          })
        );
        if (res.meta.requestStatus !== "fulfilled") {
          toast.error("Failed to add product. Try again.");
          return;
        }
      }

      navigate("/checkout");
    } catch (error) {
      console.error("Buy Now Error:", error);
      toast.error("Error while adding to cart.");
    } finally {
      setIsBuyingNow(false);
      setIsBuyNowDisabled(false);
    }
  };

  useEffect(() => {
    const validateUserCoupon = async () => {
      try {
        const token = localStorage.getItem("userToken");
        if (!token || !couponCode.trim()) {
          setFinalPrice(null);
          return;
        }
        const { data } = await axios.post(
          `${import.meta.env.VITE_BACKEND_URL}/api/users/validate-coupon`,
          { couponCode },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (data.valid && selectedProduct) {
          const discount = data.discount || 0;
          const discounted =
            selectedProduct.discountPrice -
            selectedProduct.discountPrice * (discount / 100);
          setFinalPrice(Math.round(discounted));
          toast.success("Coupon applied successfully!");
        } else {
          setFinalPrice(null);
          toast.error("Invalid or expired coupon");
        }
      } catch (err) {
        console.error("Coupon validation error:", err);
        toast.error("Failed to validate coupon");
        setFinalPrice(null);
      }
    };
    validateUserCoupon();
  }, [couponCode, selectedProduct]);

  const handleImageClick = (imgUrl, index = 0) => {
    const galleryIndex = index >= 0 ? index : modalImages.findIndex((url) => url === imgUrl);
    setModalImage(imgUrl);
    setModalIndex(galleryIndex >= 0 ? galleryIndex : 0);
    setModalIsGallery(galleryIndex >= 0);
    setModalZoom(1);
    setModalOffset({ x: 0, y: 0 });
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setModalZoom(1);
    setModalOffset({ x: 0, y: 0 });
    setIsPanning(false);
    setModalIsGallery(false);
  };

  const goToModalImage = (dir) => {
    if (!modalIsGallery || !modalImages.length) return;
    setModalIndex((prev) => (prev + dir + modalImages.length) % modalImages.length);
    setModalZoom(1);
    setModalOffset({ x: 0, y: 0 });
  };

  const getTouchDistance = (touches) => {
    if (!touches || touches.length < 2) return 0;
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleModalTouchStart = (e) => {
    if (e.touches.length === 2) {
      modalTouchRef.current = {
        ...modalTouchRef.current,
        mode: "pinch",
        startDistance: getTouchDistance(e.touches),
        startZoom: modalZoom,
      };
      return;
    }
    if (e.touches.length === 1 && modalZoom > 1) {
      const t = e.touches[0];
      modalTouchRef.current = {
        ...modalTouchRef.current,
        mode: "pan",
        startX: t.clientX,
        startY: t.clientY,
        startOffsetX: modalOffset.x,
        startOffsetY: modalOffset.y,
      };
      setIsPanning(true);
    }
  };

  const handleModalTouchMove = (e) => {
    if (modalTouchRef.current.mode === "pinch" && e.touches.length === 2) {
      const nextDistance = getTouchDistance(e.touches);
      if (!modalTouchRef.current.startDistance) return;
      const ratio = nextDistance / modalTouchRef.current.startDistance;
      const nextZoom = Math.max(1, Math.min(4, modalTouchRef.current.startZoom * ratio));
      setModalZoom(nextZoom);
      if (nextZoom <= 1) setModalOffset({ x: 0, y: 0 });
      return;
    }
    if (modalTouchRef.current.mode === "pan" && e.touches.length === 1 && modalZoom > 1) {
      e.preventDefault();
      const t = e.touches[0];
      const dx = t.clientX - modalTouchRef.current.startX;
      const dy = t.clientY - modalTouchRef.current.startY;
      setModalOffset({
        x: modalTouchRef.current.startOffsetX + dx,
        y: modalTouchRef.current.startOffsetY + dy,
      });
    }
  };

  const handleModalTouchEnd = () => {
    modalTouchRef.current.mode = null;
    setIsPanning(false);
  };

  useEffect(() => {
    const escHandler = (e) => {
      if (e.key === "Escape") handleCloseModal();
    };
    document.addEventListener("keydown", escHandler);
    return () => document.removeEventListener("keydown", escHandler);
  }, []);

  useEffect(() => {
    if (selectedProduct) {
      setIsButtonDisabled(isOutOfStock);
    }
  }, [selectedProduct, isOutOfStock]);

  useEffect(() => {
    if (productFetchId) {
      setSelectedColor("");
      setSelectedSize("");
      setMainImage("");
    }
  }, [productFetchId]);

  useEffect(() => {
    if (!selectedProduct) return;
    const firstImg =
      selectedProduct.colorVariants?.[0]?.images?.[0]?.url ||
      selectedProduct.images?.[0]?.url ||
      "";
    if (firstImg && !mainImage) setMainImage(firstImg);
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedColor || !selectedProduct) return;
    if (hasColorVariants) {
      const cv = selectedProduct.colorVariants.find(
        (c) => String(c.color || "").toLowerCase() === String(selectedColor || "").toLowerCase()
      );
      const img = cv?.images?.[0]?.url;
      if (img) setMainImage(img);
    } else {
      const colorIdx = (selectedProduct.colors || []).indexOf(selectedColor);
      const posImg =
        (colorIdx >= 0 && selectedProduct.images?.[colorIdx]?.url) ||
        selectedProduct.images?.[0]?.url;
      if (posImg) setMainImage(posImg);
    }
  }, [selectedColor]);

  // Always keep a colour and size selected: the first ones in stock by default.
  // Runs before the SKU effect below, so a SKU in the URL still wins.
  useEffect(() => {
    if (!selectedProduct) return;
    const includes = (list, value) =>
      list.some((x) => String(x).toLowerCase() === String(value || "").toLowerCase());

    if (effectiveColors.length > 0 && !includes(effectiveColors, selectedColor)) {
      const hasStock = (color) =>
        hasColorVariants
          ? selectedProduct.colorVariants.find((cv) => cv.color === color)?.sizes.some((s) => Number(s.countInStock) > 0)
          : hasLegacyVariants
          ? selectedProduct.variants.some((v) => v.color === color && Number(v.countInStock) > 0)
          : true;
      setSelectedColor(effectiveColors.find(hasStock) || effectiveColors[0]);
      setSelectedSize("");
      return; // sizes depend on the colour, so pick one on the next pass
    }

    if (effectiveSizes.length > 0 && !includes(effectiveSizes, selectedSize)) {
      const size =
        effectiveSizes.find((s) => getSizeStock(s) > 0) || (isPrebookOpenMode ? effectiveSizes[0] : "");
      if (size !== selectedSize) setSelectedSize(size);
    }
  }, [selectedProduct, selectedColor, selectedSize]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedProduct) return;

    if (hasColorVariants) {
      if (sku) {
        for (const cv of selectedProduct.colorVariants) {
          const sz = cv.sizes.find((s) => String(s.sku || "") === String(sku));
          if (sz) {
            setSelectedColor(cv.color || "");
            setSelectedSize(sz.size || "");
            return;
          }
        }
      }
      return;
    }

    if (hasLegacyVariants) {
      if (sku) {
        const m = selectedProduct.variants.find((v) => String(v?.sku || "") === String(sku));
        if (m) {
          setSelectedColor(m.color || "");
          setSelectedSize(m.size || "");
          return;
        }
      }
    }
  }, [selectedProduct, hasColorVariants, hasLegacyVariants, sku]);

  const sortedReviews = useMemo(() => {
    let filtered = [...reviews];
    if (ratingFilter !== null) filtered = filtered.filter((r) => r.rating === ratingFilter);
    if (withPhotosFilter) filtered = filtered.filter((r) => r.image && r.image.length > 0);
    if (sortOption === "highest") return filtered.sort((a, b) => b.rating - a.rating);
    if (sortOption === "lowest") return filtered.sort((a, b) => a.rating - b.rating);
    return filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [sortOption, reviews, ratingFilter, withPhotosFilter]);

  useEffect(() => {
    const fetchReviews = async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_BACKEND_URL}/api/reviews/product/${productFetchId}`
        );
        const data = await res.json();
        setReviews(data);
      } catch (error) {
        console.error("Failed to fetch reviews:", error);
      }
    };

    if (productFetchId) {
      fetchReviews();
    }
  }, [productFetchId]);

  useEffect(() => {
    setShowFullDescription(false);
  }, [productFetchId]);

  const handleQuantityChange = (action) => {
    if (action === "plus") {
      setQuantity((prev) => prev + 1);
    }
    if (action === "minus" && quantity > 1) {
      setQuantity((prev) => prev - 1);
    }
  };

  const handleDeliveryCheck = () => {
    const pin = pincode.trim();
    if (!/^\d{6}$/.test(pin)) {
      toast.error("Please enter a valid 6-digit pincode", { duration: 1500 });
    } else if (pin !== etaPin) {
      setPickedLoc({ pin, label: "" });
    } else if (etaInfo?.error) {
      setEtaRetry((n) => n + 1);
    }
  };

  const handleAddToCart = () => {
    if (isOutOfStock) {
      toast.error("This product is out of stock.", { duration: 1500 });
      return;
    }

    if (!selectedSize || !selectedColor) {
      toast.error("Please select a size and color before adding to cart.", {
        duration: 1500,
      });
      return;
    }

    const totalProductsInCart = (cart.cart?.products || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    if (totalProductsInCart + quantity > 10) {
      toast.error("You can buy up to 10 items", { duration: 2000 });
      return;
    }

    setIsButtonDisabled(true);
    setIsAddingToCart(true);
    const selectedColorLabel =
      hasColorVariants
        ? (selectedProduct?.colorVariants?.find(
            (cv) =>
              String(cv?.color || "").toLowerCase() ===
              String(selectedColor || "").toLowerCase()
          )?.colorName || selectedColor)
        : selectedColor;

    dispatch(
      addToCart({
        productId: productFetchId,
        quantity,
        size: selectedSize,
        color: selectedColorLabel,
        sku: selectedVariantSku,
        guestId,
        userId: user?._id,
      })
    )
      .unwrap()
      .then(goToCart)
      .catch((err) => {
        toast.error(err?.message || "Failed to add to cart. Please try again.", { duration: 2000 });
      })
      .finally(() => {
        setIsButtonDisabled(false);
        setIsAddingToCart(false);
      });
  };

  /* Restore "Subscribed" after a refresh: load this user's active alerts for the product */
  const [mySubscribedSkus, setMySubscribedSkus] = useState(() => new Set());
  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!token || !selectedProduct?._id) { setMySubscribedSkus(new Set()); return undefined; }
    let alive = true;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/alerts/my`, {
      params: { productId: selectedProduct._id },
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(({ data }) => {
        if (!alive || !Array.isArray(data)) return;
        setMySubscribedSkus(new Set(data.filter((a) => a.type === "back_in_stock").map((a) => String(a.sku || "").trim().toLowerCase())));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [selectedProduct?._id, user?._id]);
  useEffect(() => {
    setIsNotifySubscribed(!!selectedVariantSku && mySubscribedSkus.has(String(selectedVariantSku).trim().toLowerCase()));
  }, [selectedVariantSku, mySubscribedSkus]);

  const handleNotifyMe = async () => {
    if (!selectedProduct?._id) return;
    if (!isOutOfStock) {
      toast.success("This product is currently in stock.");
      return;
    }
    if (!selectedVariantSku) {
      toast.error("Please select a size and color first.");
      return;
    }

    const normalizedUserEmail =
      String(user?.email || JSON.parse(localStorage.getItem("userInfo") || "{}")?.email || "")
        .trim()
        .toLowerCase();

    // WhatsApp first (login mobile); real email as a fallback channel
    const mobile = String(user?.mobile || JSON.parse(localStorage.getItem("userInfo") || "{}")?.mobile || "").replace(/\D/g, "").slice(-10);
    const email = /@(phone\.raphaaa|otp\.raphaaa\.com)$/i.test(normalizedUserEmail) ? "" : normalizedUserEmail;

    if (mobile.length !== 10 && !/.+@.+\..+/.test(email)) {
      toast.info("Please log in to get a WhatsApp alert when this is back in stock.");
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }

    try {
      setIsNotifySubmitting(true);
      const token = localStorage.getItem("userToken");
      const { data } = await axios.post(`${import.meta.env.VITE_BACKEND_URL}/api/alerts/subscribe`, {
        type: "back_in_stock",
        productId: selectedProduct._id,
        sku: selectedVariantSku,
        ...(mobile.length === 10 ? { phone: mobile } : {}),
        ...(email ? { email } : {}),
        name: user?.name || "",
      }, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      setIsNotifySubscribed(true);
      setMySubscribedSkus((prev) => new Set(prev).add(String(selectedVariantSku).trim().toLowerCase()));
      toast.success(mobile.length === 10
        ? (data?.whatsapp ? "Done! We've sent you a WhatsApp — we'll message you when it's back." : "Done! We'll WhatsApp you when it's back in stock.")
        : "You'll get an email when this item is back in stock.");
    } catch (err) {
      console.error("Notify subscription failed:", err);
      toast.error(err?.response?.data?.message || "Failed to subscribe for restock alert.");
    } finally {
      setIsNotifySubmitting(false);
    }
  };

  useEffect(() => {
    const fetchCollab = async () => {
      try {
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/collabs`
        );
        if (data && data.length > 0) {
          setFeaturedCollab(data[0]);
        }
      } catch (err) {
        console.error("Failed to load featured collab", err);
      }
    };

    fetchCollab();
  }, []);

  if (loading) return <ProductDetailsSkeleton />;
  if (error && !selectedProduct) return <p className="text-center text-red-500 py-10">{error}</p>;
  if (!selectedProduct) return <ProductDetailsSkeleton />;

  
  const totalReviews = reviews.length || 1;
  const ratingCounts = [5, 4, 3, 2, 1].map((star) => {
    const count = reviews.filter((r) => r.rating === star).length;
    return {
      star,
      count,
      percentage: Math.round((count / totalReviews) * 100),
    };
  });
  const totalQuantity =
    cart?.products?.reduce((acc, item) => acc + item.quantity, 0) || 0;
  const maxLimitReached = totalQuantity >= 10;

  

  const productSchema = selectedProduct
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: selectedProduct.name,
        description: selectedProduct.description || selectedProduct.name,
        image:
          selectedProduct.colorVariants?.[0]?.images?.map((img) => proxyImageUrl(img.url)) ||
          selectedProduct.images?.map((img) => proxyImageUrl(img.url)) ||
          [],
        sku: selectedProduct.skuCode || selectedProduct.sku || selectedProduct._id,
        brand: {
          "@type": "Brand",
          name: selectedProduct.brand || "Raphaaa",
        },
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          price: displayPrice,
          availability:
            selectedProduct.stock > 0
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          url: typeof window !== "undefined" ? window.location.href : "",
          seller: { "@type": "Organization", name: "Raphaaa" },
        },
        ...(selectedProduct.rating > 0 && {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: selectedProduct.rating.toFixed(1),
            reviewCount: selectedProduct.numReviews || 0,
            bestRating: "5",
            worstRating: "1",
          },
        }),
      }
    : null;

  /* Small product card used in the "Similar Products" sheet and the
     "Best Selling Products" row (mobile / tablet). */
  const renderMiniCard = (product) => {
                    const timed = getCardTimedOffer(product);
                    const live = isSaleLive(timed);
                    const price = live ? Number(timed?.discountPrice || product.price || 0) : Number(product.discountPrice || product.price || 0);
                    const mrp = Number(product.price || 0);
                    const hasDis = price > 0 && price < mrp;
                    const pct = hasDis ? Math.round((1 - price / mrp) * 100) : 0;
                    const url = `/product/${String(product.name || "").toLowerCase().replace(/\s+/g, "-")}/p/${encodeURIComponent(product._id)}`;
                    const go = () => { setSimilarSheetOpen(false); navigate(url); window.scrollTo({ top: 0 }); };
                    const wished = isInWishlist(product._id);
                    return (
                      <div key={product._id} className="snap-start shrink-0 w-[25vw] max-w-[115px] flex flex-col">
                        <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-[#F0F9FF]">
                          <button type="button" onClick={go} className="block w-full h-full" aria-label={product.name}>
                            <img
                              src={product.colorVariants?.[0]?.images?.[0]?.url || product.images?.[0]?.url || "/no-image.png"}
                              alt={product.name}
                              loading="lazy"
                              className="w-full h-full object-cover object-top"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => (wished ? handleRemoveFromWishlist(product._id) : handleAddToWishlist(product))}
                            aria-label={wished ? "Remove from wishlist" : "Add to wishlist"}
                            className={cx("absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 shadow flex items-center justify-center", wished ? "text-[#E11B22]" : "text-[#17181A]")}
                          >
                            {wished ? <AiFillHeart className="text-xs" /> : <AiOutlineHeart className="text-xs" />}
                          </button>
                          {Number(product.rating) > 0 && (
                            <span className="absolute bottom-1 left-1 flex items-center gap-0.5 bg-white/90 rounded px-1 py-[1px] text-[9px] font-bold text-[#17181A]">
                              {Number(product.rating).toFixed(1)} <span className="text-[#0D8275]">★</span>
                            </span>
                          )}
                        </div>
                        <button type="button" onClick={go} className="text-left mt-1.5 flex-1">
                          <p className="text-[11px] font-bold text-[#17181A] truncate">{product.name}</p>
                          <p className="text-[10px] text-[#5E605F] truncate">{product.brand || "Raphaaa"}</p>
                          <p className="mt-0.5 flex items-baseline gap-1 whitespace-nowrap overflow-hidden">
                            {hasDis && <span className="text-[9px] text-[#94969F] line-through">₹{Math.floor(mrp).toLocaleString("en-IN")}</span>}
                            <span className="text-[11px] font-bold text-[#17181A]">₹{Math.floor(price).toLocaleString("en-IN")}</span>
                            {hasDis && <span className="text-[9px] font-bold text-[#F57C3A]">{pct}%</span>}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={go}
                          className="mt-1.5 h-7 rounded-md border border-sky-500 text-sky-700 text-[10.5px] font-bold active:bg-sky-50"
                        >
                          Add to Cart
                        </button>
                      </div>
                    );
  };

  const bestSellerCards = (bestSellers || [])
    .filter((b) => b && b.productId && String(b.productId) !== String(selectedProduct?._id) && b.isPublished !== false)
    .map((b) => ({ _id: b.productId, name: b.name, brand: b.brand, rating: b.rating, price: b.price, discountPrice: b.discountPrice, images: [{ url: b.image }] }));

  return (
    <div
      className={cx(
        "min-h-screen transition-[padding] duration-300 bg-[#faf9fb] text-[#111111]",
        showStickyCTA ? "pb-24" : "pb-20"
      )}
    >
      {selectedProduct && (
        <>
          <Helmet>
            <title>{selectedProduct.name} — Raphaaa</title>
            <meta name="description" content={selectedProduct.description?.slice(0, 160) || selectedProduct.name} />
            <meta property="og:title" content={`${selectedProduct.name} — Raphaaa`} />
            <meta property="og:type" content="product" />
            <meta
              property="og:image"
              content={proxyImageUrl(
                selectedProduct.colorVariants?.[0]?.images?.[0]?.url ||
                selectedProduct.images?.[0]?.url ||
                ""
              )
              }
            />
            <meta property="og:url" content={typeof window !== "undefined" ? window.location.href : ""} />
            <meta property="product:price:amount" content={String(displayPrice)} />
            <meta property="product:price:currency" content="INR" />
            {productSchema && (
              <script type="application/ld+json">{JSON.stringify(productSchema)}</script>
            )}
          </Helmet>

          <CollectionMobileHeader compact title={selectedProduct.name} />

          {sizeSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Select size">
              <div className="absolute inset-0 bg-black/40" onClick={() => setSizeSheetOpen(false)} />
              <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-5 pt-5" style={{ animation: "sheetUp .28s ease-out", paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
                <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
                <div className="flex items-center justify-between">
                  <p className="text-[17px] font-bold text-[#17181A]">Select Size</p>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={openSizeChart} className="text-[13px] font-bold text-[#0369A1] flex items-center gap-1 px-2 h-9">
                      <FaRulerHorizontal size={13} /> Size Chart ›
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-start gap-2.5">
                  {effectiveSizes.map((size) => {
                    const st = getSizeStock(size);
                    const out = !isPrebookOpenMode && st <= 0;
                    const active = selectedSize === size;
                    return (
                      <div key={size} className="flex flex-col items-center">
                        <button
                          type="button"
                          disabled={out}
                          onClick={() => !out && setSelectedSize(size)}
                          className={cx(
                            "relative overflow-hidden min-w-[60px] h-[60px] px-3 rounded-2xl text-[15px] font-bold transition-all",
                            out ? "border border-[#E6E3DC] text-[#B8B9BE] bg-[#FAFAFA]" : active ? "bg-[#7dd3fc] text-white" : "border border-[#D6D2C9] text-[#17181A] bg-white"
                          )}
                        >
                          {size}
                          {out && (
                            <svg aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none" viewBox="0 0 100 100">
                              <line x1="0" y1="100" x2="100" y2="0" stroke="#C9CACE" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                            </svg>
                          )}
                        </button>
                        {out ? (
                          <span className="mt-1.5 text-[11px] font-semibold text-[#E11B22] leading-none">Sold out</span>
                        ) : st > 0 && st <= 5 && !isPrebookOpenMode ? (
                          <span className="mt-1.5 text-[11px] font-semibold text-[#F57C3A] leading-none">{st} left</span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    disabled={!selectedSize || isBuyNowDisabled || maxLimitReached}
                    onClick={() => { setSizeSheetOpen(false); handleBuyNow(); }}
                    className={cx(
                      "flex-1 h-12 rounded-xl flex items-center justify-center gap-2 font-bold text-[15px] border-[1.5px] transition active:scale-[0.99]",
                      !selectedSize || isBuyNowDisabled || maxLimitReached ? "border-[#EEEEEE] bg-white text-[#B8B9BE]" : "border-transparent bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white shadow-md shadow-indigo-200 hover:brightness-110"
                    )}
                  >
                    <FiZap className={cx("text-base", isBuyingNow && "animate-pulse")} />
                    {isBuyingNow ? "Processing…" : "Buy Now"}
                  </button>
                  <button
                    type="button"
                    disabled={!inCart && (!selectedSize || isButtonDisabled)}
                    onClick={() => { setSizeSheetOpen(false); if (inCart) goToCart(); else handleAddToCart(); }}
                    className={cx(
                      "flex-1 h-12 rounded-xl flex items-center justify-center gap-2 font-bold text-[15px] transition active:scale-[0.99]",
                      inCart ? "bg-[#16A34A] text-white" : !selectedSize || isButtonDisabled ? "bg-[#f5f3f5] text-[#94969F]" : "bg-[#38BDF8] text-white"
                    )}
                  >
                    {inCart ? <BsCartCheck className="text-[17px]" /> : <FaCartShopping className="text-base" />}
                    {isAddingToCart ? "Adding…" : inCart ? "Go to Cart" : "Add to Cart"}
                  </button>
                </div>
                {!selectedSize && <p className="mt-2 text-center text-[12.5px] text-[#707072]">Select a size to continue</p>}
              </div>
            </div>
          )}

          {similarSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Similar products">
              <div className="absolute inset-0 bg-black/40" onClick={() => setSimilarSheetOpen(false)} />
              <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white pb-5" style={{ animation: "sheetUp .28s ease-out" }}>
                <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
                <div className="flex items-center justify-between px-5 pt-5 pb-3">
                  <h3 className="text-[16px] font-bold text-[#17181A]">Similar Products</h3>
                  <button onClick={() => setSimilarSheetOpen(false)} aria-label="Close" className="w-9 h-9 flex items-center justify-center text-[26px] leading-none text-[#17181A]">×</button>
                </div>
                <div className="flex flex-nowrap gap-2 w-full overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x touch-pan-y px-4 pb-1 snap-x scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ WebkitOverflowScrolling: "touch" }}>
                  {resolvedSimilarProducts.slice(0, 12).map((product) => renderMiniCard(product))}
                </div>
              </div>
            </div>
          )}

          {newAddrOpen && (
            <div className="lg:hidden fixed inset-0 z-[96] bg-white overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden animate-[slideIn_250ms_ease-out]" role="dialog" aria-modal="true" aria-label="Add new address">
              <div className="sticky top-0 z-10 flex items-center gap-2 h-14 px-2 bg-white border-b border-gray-100">
                <button type="button" onClick={() => { setNewAddrOpen(false); setAddrSheetOpen(true); }} aria-label="Back" className="w-10 h-10 flex items-center justify-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
                </button>
                <p className="text-[17px] font-bold text-[#17181A]">Add New Address</p>
              </div>
              <div className="p-4 pb-10">
                <AddressForm
                  showSavedList={false}
                  variant="page"
                  onSaved={(list) => {
                    if (Array.isArray(list) && list.length) {
                      setSavedAddrs(list);
                      const a = list[list.length - 1];
                      const pin = String(a.postalCode || "").trim();
                      if (/^\d{6}$/.test(pin)) setPickedLoc({ pin, label: [a.city, a.state].filter(Boolean).join(" - "), addr: a });
                    }
                    setNewAddrOpen(false);
                  }}
                />
              </div>
            </div>
          )}

          {addrSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Select delivery location">
              <div className="absolute inset-0 bg-black/40" onClick={() => setAddrSheetOpen(false)} />
              <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-t-3xl bg-white pb-6" style={{ animation: "sheetUp .28s ease-out" }}>
                <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
                <div className="flex items-start gap-3 px-5 py-5 bg-linear-to-r from-sky-50 to-indigo-50 rounded-t-3xl">
                  <svg className="shrink-0 mt-0.5 text-sky-600" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" fill="currentColor" /><path d="M12 1v3M12 20v3M1 12h3M20 12h3" /></svg>
                  <div className="flex-1">
                    <p className="text-[17px] font-bold text-[#17181A]">Use current location</p>
                    <p className="text-[13px] text-[#5E605F] leading-snug">Allow location access for an accurate delivery date</p>
                  </div>
                  <button type="button" onClick={useCurrentLocation} disabled={locating} className="shrink-0 h-9 px-4 rounded-lg bg-sky-600 text-white text-[14px] font-bold disabled:opacity-60">
                    {locating ? "…" : "Grant"}
                  </button>
                </div>

                <div className="px-5 pt-5 space-y-3">
                  <p className="text-[16px] font-bold text-[#17181A]">Select Delivery Location</p>

                  {activeLoc && (
                    <div className="flex items-start gap-3 rounded-xl bg-sky-50 px-4 py-3">
                      <svg className="shrink-0 mt-0.5" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#17181A" strokeWidth="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] font-bold text-[#17181A] truncate">Selected Location{activeLoc.label ? ` - ${activeLoc.label.split(" - ")[0]}` : ""}</p>
                        <p className="text-[14px] text-[#5E605F] truncate">{[activeLoc.label.split(" - ").slice(1).join(" - "), activeLoc.pin, "India"].filter(Boolean).join(" ")}</p>
                      </div>
                    </div>
                  )}

                  {savedAddrs.length > 0 && (
                    <div className="space-y-2">
                      {savedAddrs.map((a, i) => {
                        const pin = String(a.postalCode || a.pincode || "").trim();
                        const label = [a.city, a.state].filter(Boolean).join(" - ");
                        const selected = activeLoc?.addr ? activeLoc.addr === a : activeLoc?.pin === pin;
                        return (
                          <button
                            key={a._id || i}
                            type="button"
                            onClick={() => pickPin(pin, label, a)}
                            className={cx("w-full text-left rounded-xl border px-4 py-3 flex items-start gap-3", selected ? "border-sky-500 bg-sky-50/40" : "border-gray-200")}
                          >
                            <span className={cx("mt-1 w-4 h-4 rounded-full border-2 shrink-0", selected ? "border-sky-600 bg-sky-600 shadow-[inset_0_0_0_2px_white]" : "border-gray-400")} />
                            <span className="min-w-0">
                              <span className="block text-[14.5px] font-bold text-[#17181A] truncate">
                                {[a.firstName || a.name, a.lastName].filter(Boolean).join(" ") || label}
                                {addrTypeTag(a.addressType)}
                                {a.isDefault && <span className="ml-2 text-[11px] font-bold text-sky-700 bg-sky-100 rounded px-1.5 py-0.5">DEFAULT</span>}
                              </span>
                              <span className="block text-[13px] text-[#5E605F] line-clamp-2">
                                {[a.address || a.street || a.addressLine1, a.city, a.state, pin].filter(Boolean).join(", ")}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => { e.preventDefault(); pickPin(sheetPin); }}
                    className="flex items-center gap-2 rounded-xl border border-gray-300 px-3 h-12 focus-within:border-sky-500"
                  >
                    <svg className="shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#707072" strokeWidth="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" /></svg>
                    <input
                      inputMode="numeric"
                      placeholder="Enter pincode"
                      value={sheetPin}
                      onChange={(e) => setSheetPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      className="flex-1 min-w-0 h-full outline-none text-[15px] bg-transparent"
                    />
                    <button type="submit" disabled={sheetPin.length !== 6} className="shrink-0 text-[14px] font-bold text-sky-600 disabled:text-gray-400">Check</button>
                  </form>

                  {etaUser ? (
                    <button type="button" onClick={() => { setAddrSheetOpen(false); setNewAddrOpen(true); }} className="inline-flex items-center gap-2 pt-1 text-[15px] font-bold text-[#17181A]">
                      + Add new address <span aria-hidden>›</span>
                    </button>
                  ) : (
                    <Link to={`/login?redirect=${encodeURIComponent(window.location.pathname)}`} className="inline-flex items-center gap-2 pt-1 text-[15px] font-bold text-[#17181A]">
                      Log in to use your saved addresses <span aria-hidden>›</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {dealSheetOpen && (
            <div className="lg:hidden fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Offers">
              <div className="absolute inset-0 bg-black/40 animate-[fadeIn_.2s_ease]" onClick={() => setDealSheetOpen(false)} />
              <div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-t-3xl bg-white pb-6" style={{ animation: "sheetUp .28s ease-out" }}>
                <style>{"@keyframes sheetUp{from{transform:translateY(100%)}to{transform:translateY(0)}}"}</style>
                <div className="relative px-5 pt-6 pb-4 text-center bg-linear-to-b from-sky-50 to-white">
                  <button onClick={() => setDealSheetOpen(false)} aria-label="Close" className="absolute right-3 top-3 w-10 h-10 flex items-center justify-center text-2xl text-[#17181A]">×</button>
                  <span className="mx-auto mb-2 w-14 h-14 rounded-full bg-linear-to-br from-sky-400 to-indigo-500 text-white text-[11px] font-extrabold leading-[1.05] flex items-center justify-center -rotate-6 shadow">MEGA<br />DEAL</span>
                  <p className="flex items-center justify-center gap-2 text-[20px] font-bold text-[#17181A]">
                    {dealSaving > 0 ? <>Get at <span className="underline decoration-sky-400 decoration-2 underline-offset-4">₹{dealPrice.toLocaleString("en-IN")}</span></> : "Offers for you"}
                    {dealSaving > 0 && <span className="rounded-lg bg-[#16A34A] text-white text-[13px] px-2.5 py-1">Extra ₹{dealSaving.toLocaleString("en-IN")} Off</span>}
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#5E605F]">Combine coupons &amp; offers to get maximum discount</p>
                </div>

                <div className="px-4 space-y-3">
                  {couponOffers.map((offer) => {
                    const applied = isCouponApplied(offer.couponCode);
                    const saving = estimateOfferSaving(offer);
                    return (
                      <div key={offer._id} className="rounded-2xl border border-gray-200 p-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[15px] text-[#17181A]">
                              Coupon <span className="font-bold">{offer.couponCode}</span>
                              {offer.newUserOnly && <span className="ml-2 align-middle text-[10.5px] font-bold uppercase tracking-wide text-rose-600 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5">First order only</span>}
                            </p>
                            {saving > 0 && <p className="text-[14px] font-bold text-[#0D8275]">₹{saving.toLocaleString("en-IN")} off</p>}
                            <p className="mt-0.5 text-[14px] text-[#3E4152]">
                              {offer.minCartSubtotal ? `On orders above ₹${Number(offer.minCartSubtotal).toLocaleString("en-IN")}` : offer.title}
                            </p>
                            {offer.minCartSubtotal && offer.title && <p className="text-[12.5px] text-[#707072] mt-0.5">{offer.title}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleApplyCouponOffer(offer)}
                            className={cx("shrink-0 h-9 px-4 rounded-lg text-[13px] font-bold border", applied ? "border-[#0D8275] text-[#0D8275] bg-[#e6f6f3]" : "border-sky-500 text-sky-600 bg-white")}
                          >
                            {applied ? "Applied ✓" : "Apply"}
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {autoOffers.map((offer) => {
                    const saving = estimateOfferSaving(offer);
                    return (
                      <div key={offer._id} className="rounded-2xl border border-gray-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[15px] font-bold text-[#17181A]">{offer.title}</p>
                          {saving > 0 && <span className="shrink-0 text-[14px] font-bold text-[#0D8275]">₹{saving.toLocaleString("en-IN")} off</span>}
                        </div>
                        <p className="mt-1 text-[13px] font-semibold text-[#0D8275]">Auto-applied at checkout</p>
                      </div>
                    );
                  })}

                  {paymentOffers.length > 0 && (
                    <div className="rounded-2xl border border-sky-100 overflow-hidden">
                      <p className="px-4 py-3 bg-sky-50 text-[14.5px] font-bold text-[#17181A]">Bank Offers</p>
                      <ul className="divide-y divide-gray-100">
                        {paymentOffers.map((offer, i) => (
                          <li key={offer.id || i} className="flex items-start gap-3 px-4 py-3 text-[13.5px] text-[#17181A]">
                            {offer.logo ? (
                              <img src={offer.logo} alt="" className="w-7 h-7 object-contain shrink-0 rounded" />
                            ) : (
                              <span className="w-7 h-7 shrink-0 rounded bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-bold">%</span>
                            )}
                            <span className="flex-1 leading-snug">{offer.displayText}</span>
                            {offer.tncUrl && (
                              <a href={offer.tncUrl} target="_blank" rel="noreferrer" className="shrink-0 text-[12px] font-bold text-sky-600">T&amp;C</a>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {inlineCtaEl && !inlineCtaVisible && (
            <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-100 px-4 pt-2.5 shadow-[0_-4px_14px_rgba(0,0,0,0.06)]" style={{ paddingBottom: "max(10px, env(safe-area-inset-bottom))" }}>
              {isOutOfStock ? (
                <button
                  type="button"
                  onClick={handleNotifyMe}
                  disabled={isNotifySubmitting || isNotifySubscribed || !selectedVariantSku}
                  className={cx(
                    "w-full h-12 rounded-xl flex items-center justify-center gap-2 font-bold text-[15px] transition active:scale-[0.99]",
                    isNotifySubscribed
                      ? "bg-[#e6f6f3] text-[#0D8275]"
                      : isNotifySubmitting || !selectedVariantSku
                      ? "bg-[#f5f3f5] text-[#94969F]"
                      : "bg-[#38BDF8] text-white"
                  )}
                >
                  <FiBell className="text-base" />
                  {isNotifySubscribed ? "Subscribed" : isNotifySubmitting ? "Submitting..." : "Notify Me"}
                </button>
              ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleFixedBuyNow}
                  disabled={isBuyNowDisabled || maxLimitReached}
                  className={cx(
                    "flex-1 h-12 rounded-xl flex items-center justify-center gap-2 font-bold text-[15px] border-[1.5px] transition active:scale-[0.99]",
                    isBuyNowDisabled || maxLimitReached ? "border-[#EEEEEE] bg-white text-[#B8B9BE]" : "border-transparent bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white shadow-md shadow-indigo-200 hover:brightness-110"
                  )}
                >
                  <FiZap className={cx("text-base", isBuyingNow && "animate-pulse")} />
                  {isBuyingNow ? "Processing…" : "Buy Now"}
                </button>
                <button
                  onClick={inCart ? goToCart : handleFixedAddToCart}
                  disabled={!inCart && isButtonDisabled}
                  className={cx(
                    "flex-1 h-12 rounded-xl flex items-center justify-center gap-2 font-bold text-[15px] transition active:scale-[0.99]",
                    inCart ? "bg-[#16A34A] text-white" : isButtonDisabled ? "bg-[#f5f3f5] text-[#94969F]" : "bg-[#38BDF8] text-white"
                  )}
                >
                  {inCart ? <BsCartCheck className="text-[17px]" /> : <FaCartShopping className="text-base" />}
                  {isAddingToCart ? "Adding…" : inCart ? "Go to Cart" : "Add to Cart"}
                </button>
              </div>
              )}
            </div>
          )}

          <div className="max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 pt-0 lg:pt-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
              {/* LEFT: Image Gallery */}
              <div className="lg:col-span-5">
                {/* Mobile / tablet swipe gallery */}
                <div className="lg:hidden -mx-4 md:-mx-8 relative">
                  <div className="relative rounded-b-[32px] overflow-hidden isolate [transform:translateZ(0)] shadow-[0_8px_18px_-8px_rgba(0,0,0,0.18)] border-b border-x border-gray-200/70">
                  <div
                    className="flex overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-[#F1F2F4]"
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      setMobileSlide(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
                    }}
                  >
                    {(displayImages.length ? displayImages : selectedProduct.images || []).map((img, i, arr) => (
                      <button
                        key={i}
                        type="button"
                        className="w-full shrink-0 snap-center h-[62vh] max-h-[520px] md:h-[58vh] md:max-h-[640px]"
                        onClick={() => handleImageClick(img.url, Math.max(0, modalImages.findIndex((u) => u === img.url)))}
                        aria-label={"Image " + (i + 1) + " of " + arr.length}
                      >
                        <img src={img.url} alt={img.altText || selectedProduct.name} loading={i ? "lazy" : "eager"} className="w-full h-full object-contain" draggable={false} />
                      </button>
                    ))}
                  </div>
                  </div>

                  {(() => {
                    const ageDays = (Date.now() - new Date(selectedProduct.createdAt).getTime()) / 86400000;
                    const tag = saleLive ? "Sale Live"
                      : selectedProduct.isFeatured ? "BESTSELLER"
                      : ageDays < 14 ? "Just Launched"
                      : Number(selectedProduct.rating) >= 4.2 && Number(selectedProduct.numReviews) >= 3 ? "Rising Star"
                      : null;
                    return tag ? (
                      <span className="absolute top-3 left-0 pl-2.5 pr-5 py-1 text-white font-bold text-[11px]" style={{ background: "#0284C7", clipPath: "polygon(0 0, 100% 0, calc(100% - 9px) 100%, 0 100%)" }}>
                        {tag}
                      </span>
                    ) : null;
                  })()}

                  <button
                    onClick={() => (isInWishlist(selectedProduct._id) ? handleRemoveFromWishlist(selectedProduct._id) : handleAddToWishlist(selectedProduct))}
                    aria-label={isInWishlist(selectedProduct._id) ? "Remove from wishlist" : "Add to wishlist"}
                    className={cx("absolute top-3 right-3 w-10 h-10 rounded-full bg-white/90 shadow flex items-center justify-center", isInWishlist(selectedProduct._id) ? "text-[#E11B22]" : "text-[#17181A]")}
                  >
                    {isInWishlist(selectedProduct._id) ? <AiFillHeart className="text-xl" /> : <AiOutlineHeart className="text-xl" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => (resolvedSimilarProducts.length ? setSimilarSheetOpen(true) : toast.info("No similar products yet"))}
                    className={cx("absolute left-3 flex items-center gap-1.5 bg-white rounded-lg px-3 h-9 text-[13px] font-bold text-[#17181A] shadow", displayImages.length > 1 ? "bottom-9" : "bottom-3")}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M3 7v10M21 7v10" /></svg>
                    View Similar
                  </button>

                  {selectedProduct.rating > 0 && selectedProduct.numReviews > 0 && (
                    <span className={cx("absolute right-3 flex items-center gap-1.5 bg-white rounded-lg px-2.5 h-9 text-[13px] font-bold text-[#17181A] shadow", displayImages.length > 1 ? "bottom-9" : "bottom-3")}>
                      {Number(selectedProduct.rating).toFixed(1)} <span className="text-[#0D8275]">★</span>
                      <span className="text-gray-300 font-normal">|</span>
                      <span className="font-medium text-gray-600">{selectedProduct.numReviews}</span>
                    </span>
                  )}

                  {displayImages.length > 1 && (
                    <div className="flex justify-center gap-1.5 py-2.5 bg-transparent">
                      {displayImages.map((_, i) => (
                        <span key={i} className={cx("h-1.5 rounded-full transition-all", i === mobileSlide ? "w-4 bg-sky-500" : "w-1.5 bg-gray-300")} />
                      ))}
                    </div>
                  )}
                </div>

                <div className="hidden lg:block lg:sticky lg:top-20">
                  <div className="flex gap-3 relative">
                    {/* Thumbnails (desktop) */}
                    <div className="hidden md:flex flex-col items-center gap-1.5 flex-shrink-0 w-[68px]">
                    {displayImages.length > 5 && !thumbAtTop && (
                      <button
                        type="button"
                        aria-label="Previous images"
                        onClick={(e) =>
                          e.currentTarget.parentElement
                            .querySelector("[data-thumbs]")
                            .scrollBy({ top: -200, behavior: "smooth" })
                        }
                        className="w-[68px] h-6 flex items-center justify-center rounded-md border border-[#E6E3DC] bg-white text-[#17181A] hover:bg-[#F3F1EC] transition"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 15l-6-6-6 6" /></svg>
                      </button>
                    )}
                    <div
                      data-thumbs
                      className="flex flex-col gap-2.5 w-[68px] max-h-[490px] overflow-y-auto overscroll-contain [&::-webkit-scrollbar]:hidden"
                      style={{ scrollbarWidth: "none" }}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        setThumbAtTop(el.scrollTop <= 2);
                        setThumbAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 2);
                      }}
                    >
                      {displayImages.map((img, i) => (
                        <button
                          key={i}
                          onClick={() => setMainImage(img.url)}
                          className={cx(
                            "w-[68px] h-[90px] rounded-[10px] overflow-hidden transition-all flex-shrink-0 bg-[#ECEAE4]",
                            effectiveMainImage === img.url
                              ? "border-2 border-[#17181A]"
                              : "border border-[#E6E3DC] opacity-80 hover:opacity-100"
                          )}
                        >
                          <img
                            src={img.url}
                            alt={img.altText || `View ${i + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                    {displayImages.length > 5 && !thumbAtBottom && (
                      <button
                        type="button"
                        aria-label="Next images"
                        onClick={(e) =>
                          e.currentTarget.parentElement
                            .querySelector("[data-thumbs]")
                            .scrollBy({ top: 200, behavior: "smooth" })
                        }
                        className="w-[68px] h-6 flex items-center justify-center rounded-md border border-[#E6E3DC] bg-white text-[#17181A] hover:bg-[#F3F1EC] transition"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                      </button>
                    )}
                    </div>

                    {/* Main image */}
                    <div className="flex-1 relative">
                      <div className="absolute top-3.5 left-3.5 z-10 flex flex-col gap-1.5 items-start">
                        {saleUpcoming && (
                          <span className="bg-[#e0a526] text-white text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-sm">
                            {timedOfferBadge}
                          </span>
                        )}
                        {saleLive && (
                          <span className="bg-[#0D8275] text-white text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-sm">
                            {timedOfferBadge}
                          </span>
                        )}
                        {!timedOffer && selectedProduct.offerPercentage > 0 && (
                          <span className="bg-[#bb0013] text-white text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded-sm">
                            {selectedProduct.offerPercentage}% off
                          </span>
                        )}
                        {new Date() - new Date(selectedProduct.createdAt) < 2 * 24 * 60 * 60 * 1000 && (
                          <span className="bg-[#17181A] text-white text-[11px] font-bold tracking-[0.08em] uppercase px-2.5 py-1 rounded-full">
                            New
                          </span>
                        )}
                      </div>

                      <div
                        className={cx(
                          "relative w-full aspect-[302/451] overflow-hidden select-none rounded-2xl bg-[#ECEAE4]",
                          zoom.active ? "cursor-crosshair" : "cursor-zoom-in"
                        )}
                        onMouseEnter={handleZoomEnter}
                        onMouseLeave={handleZoomLeave}
                        onMouseMove={handleZoomMove}
                        onTouchStart={() => setZoom((s) => ({ ...s, active: true }))}
                        onTouchEnd={handleZoomLeave}
                        onTouchMove={handleZoomTouchMove}
                        onClick={() =>
                          handleImageClick(
                            effectiveMainImage,
                            Math.max(0, modalImages.findIndex((url) => url === effectiveMainImage))
                          )
                        }
                      >
                        <img
                          src={effectiveMainImage || selectedProduct.images?.[0]?.url}
                          alt="Main Product"
                          className="w-full h-full object-contain select-none"
                          draggable={false}
                        />

                        {zoom.active && (
                          <div
                            className="hidden md:block absolute pointer-events-none border-2 border-[#7DD3FC] bg-[#7DD3FC]/15"
                            style={{
                              width: "33.33%",
                              height: "33.33%",
                              left: `calc(${zoom.x}% - 16.67%)`,
                              top: `calc(${zoom.y}% - 16.67%)`,
                            }}
                          />
                        )}
                      </div>

                      {/* Action buttons */}
                      <div className="absolute top-3 right-3 flex flex-col gap-2 z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            isInWishlist(selectedProduct._id)
                              ? handleRemoveFromWishlist(selectedProduct._id)
                              : handleAddToWishlist(selectedProduct);
                          }}
                          aria-label="Add to wishlist"
                          className={cx(
                            "w-11 h-11 flex items-center justify-center rounded-full bg-white transition-all hover:scale-105",
                            isInWishlist(selectedProduct._id) ? "text-[#E11B22]" : "text-[#17181A]"
                          )}
                        >
                          {isInWishlist(selectedProduct._id) ? (
                            <AiFillHeart className="text-lg" />
                          ) : (
                            <AiOutlineHeart className="text-lg" />
                          )}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setShareOpen(true);
                          }}
                          aria-label="Share"
                          className="w-11 h-11 flex items-center justify-center rounded-full bg-white text-[#17181A] hover:scale-105 transition"
                        >
                          <FiShare2 className="text-base" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Mobile thumbnails */}
                  <div className="flex md:hidden mt-3 gap-2 overflow-x-auto pb-1">
                    {displayImages.map((img, i) => (
                      <button
                        key={i}
                        onClick={() => setMainImage(img.url)}
                        className={cx(
                          "w-16 h-16 rounded-[10px] overflow-hidden flex-shrink-0 transition-all bg-[#ECEAE4]",
                          effectiveMainImage === img.url
                            ? "border-2 border-[#17181A]"
                            : "border border-[#E6E3DC] opacity-80 hover:opacity-100"
                        )}
                      >
                        <img src={img.url} alt={img.altText || `View ${i + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>

                  <p className="hidden md:flex items-center justify-center gap-1.5 mt-3 text-[11px] text-[#5E605F]">
                    <BsSearch size={10} />
                    Move mouse over image to zoom
                  </p>
                </div>
              </div>

              {/* RIGHT — Buy box */}
              <div className="lg:col-span-7 min-w-0">
                <div className="min-w-0 space-y-5">
                  {/* Brand + Title */}
                  <div>
                    {selectedProduct.brand && (
                      <p className="hidden lg:block text-xs font-bold tracking-[0.16em] text-[#5E605F] uppercase">
                        {selectedProduct.brand}
                      </p>
                    )}
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <h1 className="mt-1 mb-0 text-[17px] leading-snug font-bold text-[#17181A] lg:mt-1.5 lg:mb-1 lg:text-[30px] lg:leading-[1.15] lg:font-extrabold lg:text-[#17181A] lg:tracking-[-0.01em]">
                          {selectedProduct.name}
                        </h1>
                        <p className="lg:hidden mt-0.5 text-[14px] font-normal text-[#5E605F]">{selectedProduct.brand || "Raphaaa"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShareOpen(true)}
                        aria-label="Share"
                        className="lg:hidden shrink-0 mt-1 w-11 h-11 rounded-full border border-gray-200 shadow-sm bg-white flex items-center justify-center text-[#17181A] active:bg-gray-50"
                      >
                        <FiShare2 className="text-[20px]" />
                      </button>
                    </div>
                  </div>

                  {/* Rating row */}
                  {selectedProduct.rating > 0 && selectedProduct.numReviews > 0 && (
                    <div className="hidden lg:flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1 bg-[#0D8275] text-white text-xs font-bold px-2 py-0.5 rounded">
                        {selectedProduct.rating.toFixed(1)} ★
                      </div>
                      <span className="text-[#5E605F] text-xs font-medium">
                        {selectedProduct.numReviews} ratings
                      </span>
                      <span className="ml-auto flex items-center gap-1 text-[#5E605F] text-[11px] font-medium">
                        <BsPatchCheckFill className="text-[#0D8275]" /> Raphaaa Assured
                      </span>
                    </div>
                  )}

                  {/* Price — mobile / tablet */}
                  <div className="lg:hidden -mt-3 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {showDiscount && (
                        <span className="text-[15px] text-[#94969F]">
                          MRP <span className="line-through">₹{Math.floor(originalPrice).toLocaleString("en-IN")}</span>
                        </span>
                      )}
                      <span className="text-[20px] font-extrabold text-[#17181A]">₹{Math.floor(displayPrice).toLocaleString("en-IN")}</span>
                      {showDiscount && (
                        <span className="text-[13px] font-bold text-white bg-rose-500 pl-2 pr-3 py-0.5" style={{ clipPath: "polygon(0 0, 100% 0, calc(100% - 6px) 100%, 0 100%)" }}>
                          {resolvedOfferPercentage || selectedProduct.offerPercentage || Math.round((1 - displayPrice / originalPrice) * 100)}% OFF!
                        </span>
                      )}
                    </div>
                    {saleLive ? (
                      <p className="text-[14px] font-bold text-sky-600">Sale Live</p>
                    ) : showDiscount ? (
                      <p className="text-[14px] font-bold text-sky-600">Great Deal</p>
                    ) : null}
                    <p className="text-[12px] text-[#5E605F]">Inclusive of all taxes</p>
                    {finalPrice && (
                      <div className="inline-flex items-center gap-2 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded text-sm text-sky-700">
                        <span className="font-bold">Coupon price: ₹{finalPrice}</span>
                        <span className="text-xs">Applied!</span>
                      </div>
                    )}
                  </div>

                  {/* Mega deal card — mobile / tablet */}
                  {hasAnyDeal && (
                    <button
                      type="button"
                      onClick={() => setDealSheetOpen(true)}
                      className="lg:hidden w-full text-left rounded-2xl border border-sky-100 overflow-hidden bg-white"
                    >
                      <div className="flex items-center gap-3 px-3.5 py-3 bg-sky-50/70">
                        <span className="shrink-0 w-11 h-11 rounded-full bg-linear-to-br from-sky-400 to-indigo-500 text-white text-[9px] font-extrabold leading-[1.05] flex items-center justify-center text-center -rotate-6">MEGA<br />DEAL</span>
                        <span className="flex-1 text-[18px] font-bold text-[#17181A]">
                          {dealSaving > 0 ? <>Get at <span className="underline decoration-sky-400 decoration-2 underline-offset-4">₹{dealPrice.toLocaleString("en-IN")}</span></> : "Offers for you"}
                        </span>
                        {dealSaving > 0 && (
                          <span className="shrink-0 rounded-lg bg-[#16A34A] text-white text-[13px] font-bold px-2.5 py-1.5">Extra ₹{dealSaving.toLocaleString("en-IN")} Off</span>
                        )}
                      </div>
                      <div className="flex items-center justify-between px-3.5 py-2.5 text-[13.5px] text-[#3E4152]">
                        <span>
                          {[couponOffers.length > 0 && "With Coupon", autoOffers.length > 0 && "Auto Offer", paymentOffers.length > 0 && "Bank Offer"].filter(Boolean).join(" + ")}
                        </span>
                        <span className="font-bold text-sky-600 flex items-center gap-1">Details <span aria-hidden>›</span></span>
                      </div>
                    </button>
                  )}

                  {/* Price */}
                  <div className="hidden lg:block space-y-1">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="text-[28px] font-extrabold text-[#17181A]">
                        ₹{Math.floor(displayPrice).toLocaleString("en-IN")}
                      </span>
                      <span className="text-[13px] text-[#5E605F]">Incl. of all taxes</span>
                    </div>
                    {showDiscount && (
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span className="text-sm text-[#5E605F] line-through">
                          ₹{Math.floor(originalPrice).toLocaleString("en-IN")}
                        </span>
                        <span className="text-[#bb0013] font-bold text-xs">
                          ({resolvedOfferPercentage || selectedProduct.offerPercentage || 0}% OFF)
                        </span>
                        <span className="text-[#0D8275] text-xs font-semibold">
                          You save ₹{Math.floor(Math.max(0, originalPrice - displayPrice)).toLocaleString("en-IN")}
                        </span>
                      </div>
                    )}
                    {selectedProduct.mrp && selectedProduct.mrp > (displayPrice || selectedProduct.price) && (
                      <p className="text-xs text-[#5E605F]">
                        MRP: <span className="line-through">₹{Math.floor(selectedProduct.mrp).toLocaleString("en-IN")}</span>
                        <span className="ml-1.5 text-[#0D8275] font-semibold">
                          {Math.round(100 - ((displayPrice || selectedProduct.price) / selectedProduct.mrp) * 100)}% off on MRP
                        </span>
                      </p>
                    )}
                    {finalPrice && (
                      <div className="mt-2 inline-flex items-center gap-2 bg-[#e6f6f3] border border-[#0D8275]/30 px-3 py-1.5 rounded text-sm text-[#0D8275]">
                        <span className="font-bold">Coupon price: ₹{finalPrice}</span>
                        <span className="text-[#0D8275] text-xs">Applied!</span>
                      </div>
                    )}
                  </div>

                  {/* Colour */}
                  {effectiveColors.length > 0 && (
                    <div className="pt-2">
                      <p className="text-[13px] mb-2.5">
                        <span className="text-[#5E605F]">Colour:</span>{" "}
                        {selectedColor && (
                          <span className="font-bold text-[#17181A]">
                            {hasColorVariants
                              ? displayColorName(
                                  selectedProduct.colorVariants.find(
                                    (cv) => cv.color.toLowerCase() === selectedColor.toLowerCase()
                                  )?.colorName,
                                  selectedColor
                                )
                              : prettyColorLabel(selectedColor)}
                          </span>
                        )}
                      </p>
                      <div className="flex gap-3 overflow-x-auto pb-1 pt-1 pl-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:overflow-visible">
                        {effectiveColors.map((color) => {
                          const cvEntry = hasColorVariants
                            ? selectedProduct.colorVariants.find(
                                (cv) => cv.color.toLowerCase() === color.toLowerCase()
                              )
                            : null;
                          const thumb = cvEntry?.images?.[0]?.url;
                          const isActive = selectedColor.toLowerCase() === color.toLowerCase();
                          const label = displayColorName(cvEntry?.colorName, color);
                          return (
                            <button
                              key={color}
                              onClick={() => {
                                setSelectedColor(color);
                                // Keep the chosen size if this colour has it; otherwise a default is picked.
                                if (getSizeStock(selectedSize, color) <= 0) setSelectedSize("");
                                const firstImg = cvEntry?.images?.[0]?.url;
                                if (firstImg) {
                                  setMainImage(firstImg);
                                } else {
                                  const colorIdx = effectiveColors.indexOf(color);
                                  const posImg =
                                    (colorIdx >= 0 && selectedProduct?.images?.[colorIdx]?.url) ||
                                    selectedProduct?.images?.[0]?.url;
                                  if (posImg) setMainImage(posImg);
                                }
                              }}
                              title={label}
                              aria-label={isActive ? `${label}, selected` : label}
                              className={cx(
                                "relative shrink-0 transition-all duration-200 rounded-full",
                                thumb
                                  ? cx(
                                      "w-[74px] h-[98px] rounded-lg lg:w-14 lg:h-14 lg:rounded overflow-hidden",
                                      isActive
                                        ? "ring-2 ring-sky-500 lg:ring-[#17181A] ring-offset-2"
                                        : "opacity-60 hover:opacity-100"
                                    )
                                  : cx(
                                      "w-11 h-11 p-[3px] bg-white",
                                      isActive
                                        ? "border-2 border-[#17181A]"
                                        : "border border-[#E6E3DC]"
                                    )
                              )}
                              style={!thumb ? {} : {}}
                            >
                              {thumb ? (
                                <img src={thumb} alt={label} className="w-full h-full object-cover" />
                              ) : (
                                <span
                                  className="block w-full h-full rounded-full"
                                  style={{ backgroundColor: color.toLowerCase() }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Size */}
                  {effectiveSizes.length > 0 && (
                    <div className="pt-2">
                      <div className="flex items-center justify-between mb-2.5">
                        <p className="text-[13px]">
                          <span className="text-[#5E605F]">Size:</span>{" "}
                          {selectedSize && <span className="font-bold text-[#17181A]">{selectedSize}</span>}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!selectedProduct?.sizeChart?.imageUrl && !selectedProduct?.sizeChart?.measureImageUrl) {
                              toast.error("Size chart not available for this product.");
                              return;
                            }
                            setSizeChartTab("chart");
                            setSizeChartOpen(true);
                          }}
                          className="text-[13px] font-bold text-[#0369A1] hover:text-[#075985] transition flex items-center gap-1"
                        >
                          <FaRulerHorizontal size={13} /> Size guide
                        </button>
                      </div>
                      <div id="size-selector" key={`sizes-${sizeShake}`} className={cx("flex flex-wrap items-start gap-2 scroll-mt-24", sizeShake > 0 && "otp-shake")}>
                        {effectiveSizes.map((size) => {
                          const sizeStock = getSizeStock(size);
                          const outOfStock = !isPrebookOpenMode && sizeStock <= 0;

                          return (
                            <div key={size} className="relative flex flex-col items-center">
                            <button
                              onClick={() => !outOfStock && setSelectedSize(size)}
                              disabled={outOfStock}
                              title={outOfStock ? "Out of stock" : `${size} — ${sizeStock} left`}
                              className={cx(
                                "relative overflow-hidden min-w-[60px] h-[60px] rounded-2xl text-[15px] lg:min-w-[56px] lg:h-11 lg:rounded-[10px] lg:text-sm px-3 font-bold transition-all",
                                outOfStock
                                  ? "border border-[#E6E3DC] text-[#B8B9BE] bg-[#FAFAFA] cursor-not-allowed"
                                  : selectedSize === size
                                  ? "bg-[#7dd3fc] text-white border-0"
                                  : "border border-[#D6D2C9] text-[#17181A] bg-white hover:border-[#17181A]"
                              )}
                            >
                              {size}
                              {outOfStock && (
                                <svg aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none" viewBox="0 0 100 100">
                                  <line x1="0" y1="100" x2="100" y2="0" stroke="#C9CACE" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                                </svg>
                              )}
                            </button>
                            {outOfStock ? (
                              <span className="mt-1.5 text-[11px] font-semibold text-[#E11B22] leading-none whitespace-nowrap">Sold out</span>
                            ) : !isPrebookOpenMode && sizeStock > 0 && sizeStock <= 5 ? (
                              <span className="mt-1.5 text-[11px] font-semibold text-[#F57C3A] leading-none whitespace-nowrap">{sizeStock} left</span>
                            ) : null}
                            </div>
                          );
                        })}
                      </div>
                      {matchedColorSizeEntry?.designName && (
                        <p className="text-xs text-[#5E605F] mt-2">
                          Design: <span className="font-medium text-[#17181A]">{matchedColorSizeEntry.designName}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Price recap + delivery — mobile / tablet */}
                  <div className="lg:hidden space-y-1 text-[14px] text-[#3E4152]">
                    {etaDate && !isOutOfStock && (
                      <p>Delivery by <span className="font-semibold text-[#17181A]">{etaDate}</span> - {etaPin}</p>
                    )}
                  </div>

                  {/* Prebooking banners */}
                  {selectedProduct?.prebooking?.enabled && selectedProduct.prebooking.status === "open" && (
                    <div className="rounded border border-violet-200 bg-violet-50 px-4 py-3.5 text-sm text-violet-800 space-y-2.5">
                      <p className="font-semibold">You can prebook it here.</p>
                      {myPrebooking && myPrebooking.status === "booked" ? (
                        <p className="text-xs font-semibold text-[#0D8275]">
                          🎉 You've reserved a spot
                          {(myPrebooking.color || myPrebooking.size) && (
                            <> — {[myPrebooking.color, myPrebooking.size].filter(Boolean).join(", ")}</>
                          )}
                          ! You will be notified when it's ready.
                        </p>
                      ) : Number(selectedProduct.prebooking.bookedCount) >= Number(selectedProduct.prebooking.limit) ? (
                        <p className="text-xs font-semibold text-[#bb0013]">All prebooking slots are full.</p>
                      ) : (
                        <button
                          type="button"
                          onClick={handlePrebook}
                          disabled={prebookSubmitting}
                          className="inline-flex items-center justify-center px-4 py-2 rounded text-sm font-bold text-white bg-violet-600 hover:bg-violet-700 transition disabled:opacity-50"
                        >
                          {prebookSubmitting ? "Reserving…" : "Prebook Now"}
                        </button>
                      )}
                    </div>
                  )}

                  {selectedProduct?.prebooking?.enabled &&
                    selectedProduct.prebooking.status === "ready" &&
                    myPrebooking &&
                    ["ready", "fulfilled"].includes(myPrebooking.status) && (
                      <div className="rounded border border-[#0D8275]/30 bg-[#e6f6f3] px-4 py-3.5 text-sm text-[#0D8275]">
                        <p className="font-semibold">✅ Your prebooked item is ready — proceed to buy it below.</p>
                      </div>
                    )}

                  {/* Actions: quantity + CTA */}
                  {selectedProduct?.prebooking?.enabled && selectedProduct.prebooking.status === "open" ? null : !isOutOfStock ? (
                    <div ref={setInlineCtaEl} className="flex gap-3 flex-nowrap lg:flex-wrap pt-3">
                      <div className="flex items-center border border-[#D6D2C9] rounded-xl bg-white h-[52px] shrink-0">
                        <button
                          onClick={() => handleQuantityChange("minus")}
                          disabled={quantity <= 1}
                          aria-label="Decrease quantity"
                          className="w-11 h-full flex items-center justify-center text-[#17181A] hover:bg-[#FAF9FB] disabled:opacity-30 disabled:cursor-not-allowed transition text-lg"
                        >−</button>
                        <span className="w-8 text-center text-[15px] font-bold text-[#17181A]">{quantity}</span>
                        <button
                          onClick={() => handleQuantityChange("plus")}
                          disabled={quantity >= 10 || quantity >= selectedVariantStock || isOutOfStock}
                          aria-label="Increase quantity"
                          className="w-11 h-full flex items-center justify-center text-[#17181A] hover:bg-[#FAF9FB] disabled:opacity-30 disabled:cursor-not-allowed transition text-lg"
                        >+</button>
                      </div>
                      <button
                        onClick={inCart ? goToCart : handleInlineAddToCart}
                        disabled={!inCart && isButtonDisabled}
                        aria-label={inCart ? "Go to Cart" : "Add to Cart"}
                        className={cx(
                          "order-3 lg:order-none shrink-0 w-[52px] lg:w-auto lg:flex-1 lg:min-w-[160px] flex items-center justify-center gap-2 h-[52px] rounded-xl font-bold text-[15px] transition-all active:scale-[0.99]",
                          inCart
                            ? "bg-[#16A34A] text-white hover:brightness-95"
                            : isButtonDisabled
                            ? "bg-[#f5f3f5] text-[#D4D5D9] cursor-not-allowed"
                            : "bg-[#38BDF8] text-white hover:brightness-95"
                        )}
                      >
                        {isAddingToCart ? (
                          <span className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin lg:hidden" />
                        ) : inCart ? (
                          <BsCartCheck className="text-[22px] lg:hidden" />
                        ) : (
                          <BsCartPlus className="text-[22px] lg:hidden" />
                        )}
                        <FaCartShopping className="text-base hidden lg:inline" />
                        <span className="hidden lg:inline">{isAddingToCart ? "Adding…" : inCart ? "Go to Cart" : "Add to Cart"}</span>
                      </button>
                      <button
                        onClick={handleInlineBuyNow}
                        disabled={isBuyNowDisabled || maxLimitReached}
                        className={cx(
                          "order-2 lg:order-none flex flex-1 min-w-0 lg:min-w-[140px] items-center justify-center gap-2 h-[52px] rounded-xl font-bold text-[15px] border-[1.5px] transition-all active:scale-[0.99]",
                          isBuyNowDisabled || maxLimitReached
                            ? "border-[#EEEEEE] text-[#D4D5D9] cursor-not-allowed bg-white"
                            : "border-transparent bg-linear-to-r from-[#0284C7] to-[#4F46E5] text-white shadow-md shadow-indigo-200 hover:brightness-110"
                        )}
                      >
                        <FiZap className={cx("text-base", isBuyingNow && "animate-pulse")} />
                        {isBuyingNow ? "Processing…" : "Buy Now"}
                      </button>
                    </div>
                  ) : (
                    <div ref={setInlineCtaEl} className="pt-3">
                      <button
                        type="button"
                        onClick={handleNotifyMe}
                        disabled={isNotifySubmitting || isNotifySubscribed || !selectedVariantSku}
                        className={cx(
                          "w-full flex items-center justify-center gap-2 h-[52px] rounded-xl font-bold text-[15px] transition-all active:scale-[0.99]",
                          isNotifySubscribed
                            ? "bg-[#e6f6f3] text-[#0D8275] cursor-default"
                            : isNotifySubmitting || !selectedVariantSku
                            ? "bg-[#f5f3f5] text-[#94969F] cursor-not-allowed"
                            : "bg-[#38BDF8] text-white hover:brightness-95"
                        )}
                      >
                        <FiBell className="text-base" />
                        {isNotifySubscribed ? "Subscribed" : isNotifySubmitting ? "Submitting..." : "Notify Me"}
                      </button>
                    </div>
                  )}

                  {/* Delivery & Services — mobile / tablet */}
                  <div className="lg:hidden pt-2">
                    <h3 className="text-[17px] font-bold text-[#17181A] mb-3">Delivery Address</h3>
                    <button
                      type="button"
                      onClick={() => { setSheetPin(etaPin); setAddrSheetOpen(true); }}
                      className="w-full flex items-center gap-3 rounded-xl border border-gray-300 px-4 min-h-14 py-2.5 text-left"
                    >
                      {activeLoc?.addr ? (
                        <span className="flex-1 min-w-0">
                          <span className="block truncate text-[14.5px] font-bold text-[#17181A]">
                            {[activeLoc.addr.firstName, activeLoc.addr.lastName].filter(Boolean).join(" ") || "Deliver here"}
                            {addrTypeTag(activeLoc.addr.addressType)}
                          </span>
                          <span className="block truncate text-[13px] text-[#5E605F]">
                            {[activeLoc.addr.address, activeLoc.addr.landmark, activeLoc.addr.city, activeLoc.addr.state].filter(Boolean).join(", ")} - {activeLoc.pin}
                          </span>
                        </span>
                      ) : (
                        <span className="flex-1 min-w-0 truncate text-[14.5px] font-semibold text-[#17181A]">
                          {activeLoc ? `${activeLoc.label ? activeLoc.label + " " : ""}${activeLoc.pin}` : <span className="font-normal text-[#707072]">Enter pincode for delivery details</span>}
                        </span>
                      )}
                      <span className="shrink-0 text-[13px] font-bold text-sky-600 underline decoration-dotted underline-offset-4">{activeLoc ? "Change" : "Enter"}</span>
                    </button>

                    <ul className="mt-4 space-y-4">
                      <li className="flex items-center gap-3">
                        <span className="shrink-0 w-[30px] flex justify-center text-sky-600"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4h13v11H1zM14 8h4.5L22 11.5V15h-8" /><circle cx="5.5" cy="17.5" r="2" fill="white" /><circle cx="17.5" cy="17.5" r="2" fill="white" /></svg></span>
                        {!activeLoc ? (
                          <span className="text-[15px] text-[#3E4152]">Enter a pincode to see the delivery date</span>
                        ) : etaInfo && etaInfo.isDeliverable === false ? (
                          <span className="text-[15px] font-bold text-[#bb0013]">Not deliverable to this pincode</span>
                        ) : etaDate ? (
                          <span>
                            <span className="block text-[15px] font-bold text-[#17181A]">Get it by {etaDate}</span>
                            {Number(etaInfo?.deliveryDays) > 0 && (
                              <span className="block text-[12px] text-[#5E605F]">
                                {Number(etaInfo.deliveryDays) <= 3 ? "Express delivery" : "Standard delivery"} in {etaInfo.deliveryDays} day{Number(etaInfo.deliveryDays) > 1 ? "s" : ""}
                              </span>
                            )}
                            {deliveryFeeText && <span className="block text-[12px] font-semibold text-[#16A34A]">{deliveryFeeText}</span>}
                          </span>
                        ) : (
                          <span className="text-[15px] text-[#707072]">{etaInfo?.error ? "Couldn't fetch the delivery date" : "Checking delivery date…"}</span>
                        )}
                      </li>
                      <li className="flex items-center gap-3">
                        <span className="relative shrink-0 w-[30px] flex justify-center text-[#17181A]">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.8" /><path d="M6 9.5v.01M18 14.5v.01" strokeWidth="2.4" /></svg>
                          <span className="absolute -right-1.5 -bottom-1 w-4 h-4 rounded-full bg-[#16A34A] ring-2 ring-white text-white flex items-center justify-center"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
                        </span>
                        <span>
                          <span className="block text-[15px] font-bold text-[#17181A]">
                            {etaInfo && etaInfo.isDeliverable && etaInfo.codAvailable === false ? "Pay on Delivery is not available" : "Pay on Delivery is available"}
                          </span>
                          <span className="block text-[12px] text-[#5E605F]">Cash / UPI on delivery accepted</span>
                        </span>
                      </li>
                      <li className="flex items-center gap-3">
                        <span className="relative shrink-0 w-[30px] flex justify-center text-[#17181A]">
                          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5" /></svg>
                          <span className="absolute -right-1.5 -bottom-1 w-4 h-4 rounded-full bg-[#16A34A] ring-2 ring-white text-white flex items-center justify-center"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
                        </span>
                        <span>
                          <span className="block text-[15px] font-bold text-[#17181A]">
                            {isReturnable ? `Hassle free ${returnDays} days Return & Exchange` : "This item is not returnable"}
                          </span>
                          {returnByDate && <span className="block text-[12px] text-[#5E605F]">Return until {returnByDate}</span>}
                        </span>
                      </li>
                    </ul>

                    {/* Product details card */}
                    {(() => {
                      const pairs = [
                        ["Brand", selectedProduct.brand],
                        ["Material", selectedProduct.material],
                        ["Gender", selectedProduct.gender],
                        ["Category", selectedProduct.category],
                        ["Country of Origin", selectedProduct.countryOfOrigin],
                      ].filter(([, v]) => v);
                      const desc = String(selectedProduct.description || "").trim();
                      const lines = desc.split(/\n+|•/).map((l) => l.trim()).filter(Boolean);
                      const care = [selectedProduct.materialComposition, selectedProduct.washCare].filter(Boolean);
                      return (
                        <div className="mt-6 rounded-2xl border border-gray-300 p-5 space-y-5 text-[15px]">
                          {pairs.length > 0 && (
                            <div className="grid grid-cols-2 gap-x-4 gap-y-4">
                              {pairs.map(([k, v]) => (
                                <div key={k}>
                                  <p className="font-bold text-[#17181A]">{k}</p>
                                  <p className="text-[#3E4152]">{v}</p>
                                </div>
                              ))}
                            </div>
                          )}
                          {lines.length > 0 && (
                            <div>
                              <p className="font-bold text-[#17181A] mb-1.5">Product Details</p>
                              {lines.length > 1 ? (
                                <ul className="list-disc pl-8 space-y-1 text-[#3E4152]">
                                  {lines.map((l, i) => <li key={i}>{l}</li>)}
                                </ul>
                              ) : (
                                <p className="text-[#3E4152] leading-relaxed">{lines[0]}</p>
                              )}
                            </div>
                          )}
                          {selectedProduct?.sizeChart?.title && (
                            <div>
                              <p className="font-bold text-[#17181A] mb-1">Size &amp; Fit</p>
                              <p className="text-[#3E4152]">{selectedProduct.sizeChart.title}</p>
                            </div>
                          )}
                          {care.length > 0 && (
                            <div>
                              <p className="font-bold text-[#17181A] mb-1">Material &amp; Care</p>
                              {care.map((c, i) => <p key={i} className="text-[#3E4152]">{c}</p>)}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                  </div>

                  {/* Best Selling Products — mobile / tablet */}
                  {bestSellerCards.length > 0 && (
                    <div className="lg:hidden -mx-4 md:-mx-8 pt-2 min-w-0 overflow-hidden">
                      <h3 className="px-4 md:px-8 mb-3 text-[16px] font-bold text-[#17181A]">Best Selling Products</h3>
                      <div className="flex flex-nowrap gap-2 w-full overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x touch-pan-y px-4 md:px-8 pb-1 snap-x scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ WebkitOverflowScrolling: "touch" }}>
                        {bestSellerCards.map((product) => renderMiniCard(product))}
                      </div>
                    </div>
                  )}

                  {/* Similar Products — mobile / tablet */}
                  {resolvedSimilarProducts.slice(0, 12).length > 0 && (
                    <div className="lg:hidden -mx-4 md:-mx-8 pt-2 min-w-0 overflow-hidden">
                      <h3 className="px-4 md:px-8 mb-3 text-[16px] font-bold text-[#17181A]">Similar Products</h3>
                      <div className="flex flex-nowrap gap-2 w-full overflow-x-auto overflow-y-hidden overscroll-x-contain touch-pan-x touch-pan-y px-4 md:px-8 pb-1 snap-x scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ WebkitOverflowScrolling: "touch" }}>
                        {resolvedSimilarProducts.slice(0, 12).map((product) => renderMiniCard(product))}
                      </div>
                    </div>
                  )}

                  {/* Delivery Check (+ offers) */}
                  <div className="hidden lg:block border border-[#E6E3DC] bg-white rounded-xl p-3.5 space-y-3">
                    {(couponOffers.length > 0 || autoOffers.length > 0 || paymentOffers.length > 0) && (
                      <div className="hidden lg:block space-y-3">
                        <div className="flex flex-col gap-2">
                          {couponOffers.map((offer, i) => {
                            const applied = isCouponApplied(offer.couponCode);
                            const saving = estimateOfferSaving(offer);
                            return (
                              <React.Fragment key={offer._id}>
                                {i > 0 && <div className="h-px bg-[#EFECE6]" />}
                                <div className="flex items-center gap-3 flex-wrap">
                                  <span className="text-xs font-extrabold text-[#0D8275] border border-dashed border-[#0D8275] rounded px-2 py-1 font-mono shrink-0">
                                    {offer.couponCode}
                                  </span>
                                  <span className="flex-1 min-w-[120px] text-[13px] text-[#17181A]">
                                    {offer.title}
                                    {offer.minCartSubtotal
                                      ? ` · min ₹${Number(offer.minCartSubtotal).toLocaleString("en-IN")}`
                                      : ""}
                                    {offer.newUserOnly ? " · first order only" : ""}
                                    {applied && saving > 0 ? ` · saves ~₹${saving.toLocaleString("en-IN")}` : ""}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyCouponOffer(offer)}
                                    className={cx(
                                      "shrink-0 border-0 bg-transparent font-bold text-[13px] min-h-[36px] px-1",
                                      applied ? "text-[#0D8275]" : "text-[#7dd3fc]"
                                    )}
                                  >
                                    {applied ? "Applied ✓" : "Apply"}
                                  </button>
                                </div>
                              </React.Fragment>
                            );
                          })}
                          {autoOffers.map((offer, i) => (
                            <React.Fragment key={offer._id}>
                              {(i > 0 || couponOffers.length > 0) && <div className="h-px bg-[#EFECE6]" />}
                              <div className="flex items-center gap-3 flex-wrap">
                                <span className="text-[#0D8275] shrink-0">✓</span>
                                <span className="flex-1 min-w-[120px] text-[13px] text-[#17181A]">{offer.title}</span>
                                <span className="shrink-0 text-[11px] font-semibold text-[#0D8275]">Auto-applied</span>
                              </div>
                            </React.Fragment>
                          ))}
                          {paymentOffers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setBankOffersOpen(true)}
                              className="text-[12px] font-semibold text-left"
                            >
                              +{paymentOffers.length} bank cashback offer{paymentOffers.length > 1 ? "s" : ""}
                            </button>
                          )}
                        </div>
                        <div className="h-px bg-[#EFECE6]" />
                      </div>
                    )}
                    <label htmlFor="pin" className="block text-[13px] font-bold text-[#17181A]">
                      Check delivery
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="pin"
                        type="text"
                        placeholder="Enter 6-digit pincode"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        maxLength={6}
                        className="flex-1 min-w-0 h-11 px-3 text-sm border border-[#D6D2C9] bg-white rounded-[10px] outline-none focus:border-[#7dd3fc] transition"
                      />
                      <button
                        onClick={handleDeliveryCheck}
                        disabled={isCheckingDelivery}
                        className="h-11 px-5 text-sm font-bold rounded-[10px] border-0 text-[#17181A] bg-[#7dd3fc] hover:brightness-95 transition disabled:opacity-50"
                      >
                        {isCheckingDelivery ? "Checking…" : "Check"}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs text-[#3F4140]">
                      {[
                        ...(deliveryFeeText ? [{ icon: "🚚", label: deliveryFeeText }] : []),
                        { icon: "↩", label: isReturnable ? `${returnDays}-day returns` : "No returns" },
                        { icon: "✔", label: "100% authentic" },
                      ].map(({ icon, label }) => (
                        <div key={label} className="flex items-center gap-1.5">
                          <span className="text-[#1F4D3A]">{icon}</span>
                          <span>{label}</span>
                        </div>
                      ))}
                    </div>
                    {(selectedProduct?.deliveryPromise?.text || selectedProduct?.returnPolicy?.text) && (
                      <div className="pt-1 space-y-1 text-xs text-[#3F4140]">
                        {selectedProduct?.deliveryPromise?.text && (
                          <p>
                            <span className="font-semibold text-[#17181A]">Delivery promise:</span>{" "}
                            {selectedProduct.deliveryPromise.text}
                          </p>
                        )}
                        {selectedProduct?.returnPolicy?.text && (
                          <p>
                            <span className="font-semibold text-[#17181A]">Return policy:</span>{" "}
                            {selectedProduct.returnPolicy.text}
                          </p>
                        )}
                      </div>
                    )}
                    {deliveryInfo && (
                      <div
                        className={cx(
                          "p-3 rounded-lg text-sm border",
                          deliveryInfo.isDeliverable
                            ? "bg-[#e6f6f3] border-[#0D8275]/30 text-[#0D8275]"
                            : "bg-[#ffe9ec] border-[#bb0013]/20 text-[#bb0013]"
                        )}
                      >
                        <p className="font-semibold">{deliveryInfo.message}</p>
                        {deliveryInfo.isDeliverable && deliveryInfo.deliveryDate && (
                          <p className="mt-0.5 text-xs">
                            Get it by <strong>{etaDate}</strong>
                            {Number(deliveryInfo.deliveryDays) > 0 && ` (${deliveryInfo.deliveryDays} day${Number(deliveryInfo.deliveryDays) > 1 ? "s" : ""})`}
                          </p>
                        )}
                        {returnByDate && (
                          <p className="mt-0.5 text-xs">
                            Return until: <strong>{returnByDate}</strong> ({returnDays} days after delivery)
                          </p>
                        )}
                        {deliveryInfo.isDeliverable && deliveryFeeText && (
                          <p className="mt-0.5 text-xs">
                            <strong>{deliveryFeeText}</strong>
                          </p>
                        )}
                        {deliveryInfo.isDeliverable && deliveryInfo.courierName && (
                          <p className="mt-0.5 text-xs">
                            Courier: <strong>{deliveryInfo.courierName}</strong>
                            {deliveryInfo.courierCount > 1 ? ` +${deliveryInfo.courierCount - 1} more` : ""}
                          </p>
                        )}
                        {deliveryInfo.isDeliverable && (
                          <p className="mt-0.5 text-xs">
                            COD: <strong>{deliveryInfo.codAvailable ? "Available" : "Not available"}</strong>
                          </p>
                        )}
                        {deliveryInfo.location && (
                          <p className="mt-0.5 text-xs text-[#5E605F]">{deliveryInfo.location}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Product Details + Specs (accordion) */}
          <div className="hidden lg:block max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 py-6">
            <div className="border-t border-[#E6E3DC]">
              <details open className="border-b border-[#E6E3DC] py-3.5 group">
                <summary className="font-bold text-sm text-[#17181A] cursor-pointer list-none flex items-center justify-between">
                  Product details
                  <span className="text-[#5E605F] text-xs group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
                  {selectedProduct.description && (
                    <div>
                      <h4 className="font-bold text-[#17181A] text-sm mb-3 tracking-wide">Description</h4>
                      <p className="text-sm text-[#3F4140] leading-relaxed whitespace-pre-line">
                        {(() => {
                          const description = String(selectedProduct.description || "");
                          const previewLength = 260;
                          const isLong = description.length > previewLength;
                          if (!isLong || showFullDescription) return description;
                          return `${description.slice(0, previewLength)}...`;
                        })()}
                      </p>
                      {String(selectedProduct.description || "").length > 260 && (
                        <button
                          type="button"
                          onClick={() => setShowFullDescription((prev) => !prev)}
                          className="mt-2 text-sm font-semibold text-[#0D8275] hover:text-[#0D8275]/80"
                        >
                          {showFullDescription ? "See less" : "See more"}
                        </button>
                      )}
                    </div>
                  )}
                  <div>
                    <h4 className="font-bold text-[#17181A] text-sm mb-3 tracking-wide">Specifications</h4>
                    <table className="w-full text-sm border border-[#E6E3DC] rounded-lg overflow-hidden">
                      <tbody>
                        {[
                          ["Brand", selectedProduct.brand],
                          ["Material", selectedProduct.material],
                          ["Material Composition", selectedProduct.materialComposition],
                          ["Gender", selectedProduct.gender],
                          ["Country of Origin", selectedProduct.countryOfOrigin],
                          ["Wash Care", selectedProduct.washCare],
                          ["Manufacturer", selectedProduct.manufacturerInfo],
                          // Only when at least one real measurement was entered (skip "0 × 0 × 0")
                          (() => {
                            const d = selectedProduct.dimensions || {};
                            const parts = [d.length, d.width, d.height].map((v) => Number(v) || 0);
                            return parts.some((v) => v > 0) && ["Dimensions", `${parts.join(" × ")} cm`];
                          })(),
                          Number(selectedProduct.weight) > 0 && ["Weight", `${selectedProduct.weight} gm`],
                        ]
                          .filter((row) => row && row[1])
                          .map(([label, value], i) => (
                            <tr key={label} className={i % 2 === 0 ? "bg-[#FAF9FB]" : "bg-white"}>
                              <td className="px-3 py-2.5 text-[#5E605F] font-medium w-[40%] border-r border-[#E6E3DC]">
                                {label}
                              </td>
                              <td className="px-3 py-2.5 text-[#17181A]">{value}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              {selectedProduct?.sizeChart && (
                <details className="border-b border-[#E6E3DC] py-3.5 group">
                  <summary className="font-bold text-sm text-[#17181A] cursor-pointer list-none flex items-center justify-between">
                    Size &amp; fit
                    <span className="text-[#5E605F] text-xs group-open:rotate-180 transition-transform">▾</span>
                  </summary>
                  <p className="mt-3 text-sm text-[#3F4140]">
                    {selectedProduct.sizeChart?.title || "See the size guide for measurements and fit notes."}
                  </p>
                </details>
              )}

              <details className="border-b border-[#E6E3DC] py-3.5 group">
                <summary className="font-bold text-sm text-[#17181A] cursor-pointer list-none flex items-center justify-between">
                  Delivery &amp; returns
                  <span className="text-[#5E605F] text-xs group-open:rotate-180 transition-transform">▾</span>
                </summary>
                <div className="mt-3 text-sm text-[#3F4140] space-y-1.5">
                  <p>{[deliveryFeeText && `${deliveryFeeText}.`, etaDate && `Get it by ${etaDate} at ${etaPin}.`, selectedProduct?.deliveryPromise?.text].filter(Boolean).join(" ")}</p>
                  <p>
                    {isReturnable
                      ? `${returnDays}-day easy returns${returnByDate ? `, until ${returnByDate}` : ""}.`
                      : "Not eligible for return."}{" "}
                    {selectedProduct?.returnPolicy?.text || ""}
                  </p>
                </div>
              </details>
            </div>
          </div>

          {/* Ratings & Reviews — mobile / tablet (only when there are reviews) */}
          {reviews.length > 0 && (() => {
            const avg = Number(selectedProduct?.rating) || reviews.reduce((n, rv) => n + Number(rv.rating || 0), 0) / reviews.length;
            const ratingCount = Math.max(Number(selectedProduct?.numReviews) || 0, reviews.length);
            const photos = reviews.flatMap((rv) => (Array.isArray(rv.image) ? rv.image : []).filter(Boolean));
            const fmt = (d) => new Date(d).toLocaleDateString("en-IN", { month: "short", day: "2-digit", year: "numeric" });
            const pill = (n) => cx("inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[12px] font-bold text-white", n >= 4 ? "bg-[#16A34A]" : n === 3 ? "bg-[#e0a526]" : "bg-[#E11B22]");
            const ReviewCard = ({ review, i, full = false }) => {
              const open = !!expandedReviews[review._id || i];
              const imgs = Array.isArray(review.image) ? review.image.filter(Boolean) : [];
              const text = String(review.comment || "");
              const long = text.length > 90;
              return (
                <div className={cx("rounded-2xl border border-gray-200 bg-white p-4 flex flex-col", full ? "w-full" : "snap-start shrink-0 w-[80vw] max-w-[340px]")}>
                  <div className="flex items-center gap-2">
                    <span className={pill(Number(review.rating))}>{review.rating} ★</span>
                    <span className="text-[13px] text-[#707072]">{fmt(review.createdAt)}</span>
                  </div>
                  <div className="mt-3 flex gap-3 flex-1">
                    <p className="flex-1 text-[14px] leading-relaxed text-[#17181A]">
                      {open || !long || full ? text : <>{text.slice(0, 90).trimEnd()}<button type="button" onClick={() => setExpandedReviews((m) => ({ ...m, [review._id || i]: true }))} className="font-bold">… read more</button></>}
                    </p>
                    {imgs.length > 0 && (
                      <button type="button" onClick={() => handleImageClick(imgs[0])} className="relative shrink-0 w-16 h-16">
                        {imgs.length > 1 && <span className="absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-xl bg-white border border-gray-200 shadow" />}
                        <img src={imgs[0]} alt="Review photo" className="relative w-16 h-16 rounded-xl object-cover border border-white shadow" />
                        {imgs.length > 1 && <span className="absolute inset-0 rounded-xl bg-black/35 text-white text-[13px] font-bold flex items-center justify-center">+{imgs.length - 1}</span>}
                      </button>
                    )}
                  </div>
                  <p className="mt-3 flex items-center gap-1.5 text-[13px] text-[#3E4152]">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M7.5 12.5l3 3 6-6" /></svg>
                    {review.user?.name || "Customer"}
                  </p>
                </div>
              );
            };
            return (
              <div className="lg:hidden px-4 md:px-8 pt-4 pb-6">
                <h2 className="text-[19px] font-bold text-[#17181A]">Ratings &amp; Reviews</h2>
                <div className="mt-3 flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 text-[20px] font-bold text-white">
                    {avg.toFixed(1)} <span className="text-[16px]">★</span>
                  </span>
                  <button type="button" onClick={() => setReviewsPageOpen(true)} className="inline-flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2 text-[12.5px] text-[#3E4152]">
                    {ratingCount} rating{ratingCount !== 1 ? "s" : ""}
                    <span className="w-px h-3.5 bg-gray-300" />
                    {reviews.length} review{reviews.length !== 1 ? "s" : ""}
                    <span aria-hidden>›</span>
                  </button>
                </div>

                {photos.length > 0 && (
                  <div className="mt-4 flex gap-2">
                    {photos.slice(0, 3).map((url, i) => {
                      const more = i === 2 && photos.length > 3;
                      return (
                        <button key={i} type="button" onClick={() => handleImageClick(url)} className="relative w-[29%] max-w-[120px] aspect-square rounded-xl overflow-hidden bg-gray-100">
                          <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
                          {more && <span className="absolute inset-0 bg-black/45 text-white text-[18px] font-bold flex items-center justify-center">+{photos.length - 3}</span>}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-6 flex items-center justify-between">
                  <h3 className="text-[17px] font-bold text-[#17181A]">Customer Reviews ({reviews.length})</h3>
                  <button type="button" onClick={() => setReviewsPageOpen(true)} className="text-[15px] font-semibold text-[#17181A] underline underline-offset-4">View All</button>
                </div>
                <div className="-mx-4 md:-mx-8 mt-3 min-w-0 overflow-hidden">
                  <div className="flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain px-4 md:px-8 pb-1 snap-x scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ WebkitOverflowScrolling: "touch" }}>
                    {sortedReviews.slice(0, 10).map((review, i) => <ReviewCard key={review._id || i} review={review} i={i} />)}
                  </div>
                </div>

                {reviewsPageOpen && (
                  <div className="fixed inset-0 z-[95] bg-[#F5F5F6] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden animate-[slideIn_250ms_ease-out]" role="dialog" aria-modal="true" aria-label="All reviews">
                    <div className="sticky top-0 z-10 flex items-center gap-2 h-14 px-2 bg-white border-b border-gray-100">
                      <button type="button" onClick={() => setReviewsPageOpen(false)} aria-label="Back" className="w-10 h-10 flex items-center justify-center">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
                      </button>
                      <p className="text-[17px] font-bold text-[#17181A]">Reviews ({reviews.length})</p>
                    </div>
                    <div className="p-4 space-y-3">
                      {sortedReviews.map((review, i) => <ReviewCard key={review._id || i} review={review} i={i} full />)}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Ratings & Reviews — desktop */}
          {reviews.length > 0 && (
          <div className="hidden lg:block max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 py-6">
            <h2 className="text-lg font-bold text-[#111111] mb-4 pb-2 border-b border-[#7DD3FC]">
              Ratings &amp; Reviews
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {(() => {
                const LABELS = { 5: "Excellent", 4: "Very Good", 3: "Good", 2: "Average", 1: "Poor" };
                const BAR_COLOR = (star) =>
                  star >= 4 ? "bg-[#0D8275]" : star === 3 ? "bg-[#e0a526]" : star === 2 ? "bg-[#e0a526]" : "bg-[#bb0013]";
                const totalRatings =
                  selectedProduct?.numRatings ?? ratingCounts.reduce((sum, r) => sum + (r.count || 0), 0);
                const avg = selectedProduct?.rating || 0;
                const totalReviewCount = selectedProduct?.numReviews || 0;
                return (
                  <div className="bg-[#f5f3f5] rounded p-5 self-start border border-[#EEEEEE]">
                    <div className="mb-4">
                      <p className="text-4xl font-extrabold text-[#111111]">{avg.toFixed(1)}</p>
                      <div className="flex gap-0.5 mt-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <span
                            key={s}
                            className={cx(
                              "text-lg",
                              s <= Math.round(avg) ? "text-[#0D8275]" : "text-[#D4D5D9]"
                            )}
                          >
                            ★
                          </span>
                        ))}
                      </div>
                      <p className="text-xs text-[#707072] mt-1">
                        {totalRatings} Ratings · {totalReviewCount} Reviews
                      </p>
                    </div>
                    <div className="space-y-2">
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = ratingCounts.find((r) => r.star === star)?.count || 0;
                        const pct = totalRatings ? (count / totalRatings) * 100 : 0;
                        return (
                          <div key={star} className="flex items-center gap-2 text-xs text-[#707072]">
                            <span className="w-16 shrink-0">{LABELS[star]}</span>
                            <div className="flex-1 h-1.5 bg-[#EEEEEE] rounded-full overflow-hidden">
                              <div
                                className={cx("h-full rounded-full transition-all duration-500", BAR_COLOR(star))}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-5 text-right">{count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="lg:col-span-2">
                <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                  <p className="font-semibold text-[#111111] text-sm">
                    {sortedReviews.length} Review{sortedReviews.length !== 1 ? "s" : ""}
                    {(ratingFilter !== null || withPhotosFilter) && (
                      <span className="ml-2 text-xs text-[#0D8275] font-normal">(filtered)</span>
                    )}
                  </p>
                  <select
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value)}
                    className="text-xs border border-[#D4D5D9] rounded px-2 py-1.5 text-[#111111] bg-white outline-none focus:border-[#7DD3FC]"
                  >
                    <option value="newest">Newest First</option>
                    <option value="highest">Highest Rating</option>
                    <option value="lowest">Lowest Rating</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = reviews.filter((r) => r.rating === star).length;
                    return (
                      <button
                        key={star}
                        onClick={() => setRatingFilter(ratingFilter === star ? null : star)}
                        className={cx(
                          "flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full border transition",
                          ratingFilter === star
                            ? "bg-[#111111] border-[#111111] text-white"
                            : "bg-white border-[#D4D5D9] text-[#111111] hover:border-[#7DD3FC]"
                        )}
                      >
                        {star}★ <span className="opacity-60">({count})</span>
                      </button>
                    );
                  })}
                  <button
                    onClick={() => setWithPhotosFilter((v) => !v)}
                    className={cx(
                      "flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full border transition",
                      withPhotosFilter
                        ? "bg-[#111111] border-[#111111] text-white"
                        : "bg-white border-[#D4D5D9] text-[#111111] hover:border-[#7DD3FC]"
                    )}
                  >
                    📷 With Photos
                  </button>
                  {(ratingFilter !== null || withPhotosFilter) && (
                    <button
                      onClick={() => {
                        setRatingFilter(null);
                        setWithPhotosFilter(false);
                      }}
                      className="text-xs text-[#bb0013] px-3 py-1.5 rounded-full border border-[#bb0013]/30 hover:bg-[#ffe9ec] transition"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
                {sortedReviews.length > 0 ? (
                  <>
                    <div className="space-y-3">
                      {(showAllReviews ? sortedReviews : sortedReviews.slice(0, 3)).map((review, index) => (
                        <div
                          key={index}
                          className="p-4 rounded border border-[#EEEEEE] bg-white hover:bg-[#faf9fb] transition"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-10 h-10 bg-[#7DD3FC]/30 text-[#0D8275] rounded-full flex items-center justify-center font-bold text-base flex-shrink-0">
                              {review.user?.name?.charAt(0).toUpperCase() || "U"}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div>
                                  <p className="font-semibold text-[#111111] text-sm">
                                    {review.user?.name || "Anonymous"}
                                  </p>
                                  <p className="text-xs text-[#707072] mt-0.5">
                                    {new Date(review.createdAt).toLocaleDateString("en-IN", {
                                      day: "numeric",
                                      month: "long",
                                      year: "numeric",
                                    })}
                                  </p>
                                </div>
                                <span
                                  className={cx(
                                    "text-white text-xs font-bold px-2 py-0.5 rounded",
                                    review.rating >= 4
                                      ? "bg-[#0D8275]"
                                      : review.rating === 3
                                      ? "bg-[#e0a526]"
                                      : review.rating === 2
                                      ? "bg-[#e0a526]"
                                      : "bg-[#bb0013]"
                                  )}
                                >
                                  {review.rating} ★
                                </span>
                              </div>
                              <p className="text-[#444748] text-sm mt-2 leading-relaxed">{review.comment}</p>
                              {review.image && review.image.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {review.image.map((imgUrl, idx) => (
                                    <img
                                      key={idx}
                                      src={imgUrl}
                                      alt={`Review ${idx + 1}`}
                                      onClick={() => handleImageClick(imgUrl)}
                                      className="w-16 h-16 rounded object-cover cursor-zoom-in border border-[#EEEEEE] hover:border-[#7DD3FC] transition"
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {sortedReviews.length > 3 && (
                      <div className="text-center mt-4">
                        <button
                          onClick={() => setShowAllReviews((v) => !v)}
                          className="px-5 py-2 text-sm font-semibold text-[#111111] border border-[#D4D5D9] rounded bg-white hover:bg-[#f5f3f5] transition"
                        >
                          {showAllReviews ? "Show Less" : `View All ${sortedReviews.length} Reviews`}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-10 text-[#707072]">
                    <p className="text-3xl mb-2">💬</p>
                    <p className="font-medium text-[#111111]">No reviews yet</p>
                    <p className="text-sm mt-1">Be the first to review this product</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          )}

          {/* Product Q&A */}
          

          {/* Frequently Bought Together */}
          {Array.isArray(fbtProducts) && fbtProducts.length > 0 && (
            <div className="max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 border-t border-[#EEEEEE] mt-8 pt-8 pb-4">
              <h3 className="text-[11px] font-bold tracking-[0.15em] text-[#707072] uppercase mb-6">
                Frequently Bought Together
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
                {fbtProducts.slice(0, 8).map((product) => {
                  const cardTimedOffer = getCardTimedOffer(product);
                  const cardSaleLive = isSaleLive(cardTimedOffer);
                  const cardSaleSoon = isSaleUpcoming(cardTimedOffer);
                  const colorVariantCount = getColorVariantCount(product);
                  const cardBadgeText = cardSaleLive
                    ? "Sale is live now"
                    : cardSaleSoon
                    ? `💥 Sale starts in ${formatCountdown(cardTimedOffer?.startsAt, now)}`
                    : "";

                  return (
                    <div
                      key={product._id}
                      onClick={() =>
                        navigate(
                          `/product/${product.name.toLowerCase().replace(/\s+/g, "-")}/p/${encodeURIComponent(product._id)}`
                        )
                      }
                      className="cursor-pointer group"
                    >
                      <div className="relative overflow-hidden bg-[#f5f3f5] aspect-[3/4] rounded mb-2.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            isInWishlist(product._id)
                              ? handleRemoveFromWishlist(product._id)
                              : handleAddToWishlist(product);
                          }}
                          className={cx(
                            "absolute top-2 right-2 z-10 w-9 h-9 flex items-center justify-center rounded-full border bg-white/95 transition-all",
                            isInWishlist(product._id)
                              ? "border-[#E11B22] text-[#E11B22]"
                              : "border-[#EEEEEE] text-[#111111] hover:border-[#7DD3FC]"
                          )}
                        >
                          {isInWishlist(product._id) ? (
                            <AiFillHeart className="text-base" />
                          ) : (
                            <AiOutlineHeart className="text-base" />
                          )}
                        </button>
                        <img
                          src={product.colorVariants?.[0]?.images?.[0]?.url || product.images?.[0]?.url || "/no-image.png"}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                        {cardSaleSoon && (
                          <div className="absolute top-2 left-2 bg-[#e0a526] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {cardBadgeText}
                          </div>
                        )}
                        {cardSaleLive && (
                          <div className="absolute top-2 left-2 bg-[#0D8275] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {cardBadgeText}
                          </div>
                        )}
                        {!cardTimedOffer && product.offerPercentage > 0 && (
                          <div className="absolute top-2 left-2 bg-[#bb0013] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {product.offerPercentage}% off
                          </div>
                        )}
                        {colorVariantCount > 0 && (
                          <div className="absolute bottom-2 right-2 z-10 rounded-full bg-black/75 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white border border-white/10">
                            {colorVariantCount === 2
                              ? "2 variants"
                              : colorVariantCount > 2
                              ? "2+ variants available"
                              : "1 variant"}
                          </div>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#111111] leading-snug line-clamp-2">{product.name}</p>
                      <p className="text-xs text-[#707072] mt-0.5">{product.category}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Complete the Look */}
          {Array.isArray(ctlProducts) && ctlProducts.length > 0 && (
            <div className="max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 border-t border-[#EEEEEE] mt-8 pt-8 pb-4">
              <div className="flex items-center gap-3 mb-6">
                <h3 className="text-[11px] font-bold tracking-[0.15em] text-[#707072] uppercase">
                  Complete the Look
                </h3>
                <span className="text-[10px] font-semibold text-white bg-[#bb0013] px-2 py-0.5 rounded-full uppercase tracking-wide">
                  Style It
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
                {ctlProducts.map((product) => {
                  const cardTimedOffer = getCardTimedOffer(product);
                  const cardSaleLive = isSaleLive(cardTimedOffer);
                  const cardSaleSoon = isSaleUpcoming(cardTimedOffer);
                  const colorVariantCount = getColorVariantCount(product);
                  const cardPrice = cardSaleLive
                    ? Number(cardTimedOffer?.discountPrice || product.price || 0)
                    : Number(product.discountPrice || product.price || 0);
                  const cardHasDiscount = cardSaleLive
                    ? Number(cardTimedOffer?.discountPrice || 0) < Number(product.price || 0)
                    : !cardTimedOffer && product.discountPrice && product.discountPrice < product.price;
                  const cardBadgeText = cardSaleLive
                    ? "Sale is live now"
                    : cardSaleSoon
                    ? `💥 Sale starts in ${formatCountdown(cardTimedOffer?.startsAt, now)}`
                    : "";

                  return (
                    <div
                      key={product._id}
                      onClick={() =>
                        navigate(
                          `/product/${product.name.toLowerCase().replace(/\s+/g, "-")}/p/${encodeURIComponent(product._id)}`
                        )
                      }
                      className="cursor-pointer group"
                    >
                      <div className="relative overflow-hidden bg-[#f5f3f5] aspect-[3/4] rounded mb-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            isInWishlist(product._id)
                              ? handleRemoveFromWishlist(product._id)
                              : handleAddToWishlist(product);
                          }}
                          className={cx(
                            "absolute top-2 right-2 z-10 w-8 h-8 flex items-center justify-center rounded-full border bg-white/95 transition-all",
                            isInWishlist(product._id)
                              ? "border-[#E11B22] text-[#E11B22]"
                              : "border-[#EEEEEE] text-[#111111] hover:border-[#7DD3FC]"
                          )}
                        >
                          {isInWishlist(product._id) ? (
                            <AiFillHeart className="text-sm" />
                          ) : (
                            <AiOutlineHeart className="text-sm" />
                          )}
                        </button>
                        <img
                          src={product.colorVariants?.[0]?.images?.[0]?.url || product.images?.[0]?.url || "/no-image.png"}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                        {cardSaleSoon && (
                          <span className="absolute top-1.5 left-1.5 bg-[#e0a526] text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            {cardBadgeText}
                          </span>
                        )}
                        {cardSaleLive && (
                          <span className="absolute top-1.5 left-1.5 bg-[#0D8275] text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            {cardBadgeText}
                          </span>
                        )}
                        {!cardTimedOffer && product.offerPercentage > 0 && (
                          <span className="absolute top-1.5 left-1.5 bg-[#bb0013] text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                            -{product.offerPercentage}%
                          </span>
                        )}
                        {colorVariantCount > 0 && (
                          <span className="absolute bottom-1.5 right-1.5 z-10 rounded-full bg-black/75 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white border border-white/10">
                            {colorVariantCount === 2
                              ? "2 variants"
                              : colorVariantCount > 2
                              ? "2+ variants available"
                              : "1 variant"}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#111111] leading-snug line-clamp-2">{product.name}</p>
                      <p className="text-xs text-[#707072] mt-0.5 capitalize">{product.category}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        {cardHasDiscount ? (
                          <>
                            <span className="text-xs font-bold text-[#111111]">
                              ₹{Math.floor(cardPrice).toLocaleString("en-IN")}
                            </span>
                            <span className="text-[10px] line-through text-[#707072]">
                              ₹{Math.floor(product.price).toLocaleString("en-IN")}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-[#111111]">
                            ₹{Math.floor(cardPrice).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Similar Products */}
          {resolvedSimilarProducts.length > 0 && (
            <div id="similar-products" className="hidden lg:block scroll-mt-16 max-w-[1436px] mx-auto px-4 md:px-8 lg:px-20 border-t border-[#7DD3FC] mt-8 pt-8 pb-4">
              <h3 className="text-[11px] font-bold tracking-[0.15em] text-[#707072] uppercase mb-6">
                You May Also Like
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
                {resolvedSimilarProducts.slice(0, displayCount).map((product) => {
                  const cardTimedOffer = getCardTimedOffer(product);
                  const cardSaleLive = isSaleLive(cardTimedOffer);
                  const cardSaleSoon = isSaleUpcoming(cardTimedOffer);
                  const colorVariantCount = getColorVariantCount(product);
                  const cardPrice = cardSaleLive
                    ? Number(cardTimedOffer?.discountPrice || product.price || 0)
                    : Number(product.discountPrice || product.price || 0);
                  const cardHasDiscount = cardSaleLive
                    ? Number(cardTimedOffer?.discountPrice || 0) < Number(product.price || 0)
                    : !cardTimedOffer && product.discountPrice && product.discountPrice < product.price;
                  const cardBadgeText = cardSaleLive
                    ? "Sale is live now"
                    : cardSaleSoon
                    ? `💥 Sale starts in ${formatCountdown(cardTimedOffer?.startsAt, now)}`
                    : "";

                  return (
                    <div
                      key={product._id}
                      onClick={() =>
                        navigate(
                          `/product/${product.name.toLowerCase().replace(/\s+/g, "-")}/p/${encodeURIComponent(product._id)}`
                        )
                      }
                      className="cursor-pointer group bg-white rounded border border-[#EEEEEE] p-3 hover:border-[#7DD3FC] transition"
                    >
                      <div className="relative overflow-hidden bg-[#f5f3f5] aspect-[3/4] rounded mb-2.5">
                        <img
                          src={product.colorVariants?.[0]?.images?.[0]?.url || product.images?.[0]?.url || "/no-image.png"}
                          alt={product.name}
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                        {cardSaleSoon && (
                          <div className="absolute top-2 left-2 bg-[#e0a526] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {cardBadgeText}
                          </div>
                        )}
                        {cardSaleLive && (
                          <div className="absolute top-2 left-2 bg-[#0D8275] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {cardBadgeText}
                          </div>
                        )}
                        {!cardTimedOffer && product.offerPercentage > 0 && (
                          <div className="absolute top-2 left-2 bg-[#bb0013] text-white text-[9px] font-bold tracking-wide uppercase px-1.5 py-0.5 rounded-sm">
                            {product.offerPercentage}% off
                          </div>
                        )}
                        {colorVariantCount > 0 && (
                          <div className="absolute bottom-2 right-2 z-10 rounded-full bg-black/75 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-white border border-white/10">
                            {colorVariantCount === 2
                              ? "2 variants"
                              : colorVariantCount > 2
                              ? "2+ variants available"
                              : "1 variant"}
                          </div>
                        )}
                      </div>
                      <div className="pt-0.5">
                        {product.brand && (
                          <p className="text-[10px] font-bold tracking-[0.12em] text-[#707072] uppercase mb-0.5 truncate">
                            {product.brand}
                          </p>
                        )}
                        <h4 className="text-sm font-medium text-[#111111] line-clamp-1">{product.name}</h4>
                        <div className="flex items-baseline gap-1.5 mt-1">
                          <span className="font-bold text-sm text-[#111111]">
                            ₹{Math.floor(cardPrice).toLocaleString("en-IN")}
                          </span>
                          {cardHasDiscount && (
                            <span className="text-xs line-through text-[#707072]">
                              ₹{Math.floor(product.price).toLocaleString("en-IN")}
                            </span>
                          )}
                          {cardHasDiscount && (
                            <span className="text-[#0D8275] text-[10px] font-semibold">
                              {cardSaleLive
                                ? `${cardTimedOffer?.offerPercentage || 0}% off`
                                : `${product.offerPercentage}% off`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {resolvedSimilarProducts.length > displayCount && (
                <div className="flex justify-center mt-6">
                  <button
                    onClick={() => setDisplayCount((prev) => prev + 4)}
                    className="px-6 py-2.5 text-xs font-bold tracking-widest uppercase border border-[#111111] text-[#111111] hover:bg-[#111111] hover:text-white transition rounded"
                  >
                    Load More
                  </button>
                </div>
              )}
            </div>
          )}
          

          {/* Zoom panel */}
          {zoom.active && (
            <div
              className="hidden md:block fixed rounded border-2 border-[#7DD3FC] pointer-events-none overflow-hidden bg-white"
              style={{
                zIndex: 99999,
                top: zoomPanel.top,
                left: zoomPanel.left,
                width: zoomPanel.size,
                height: zoomPanel.size,
                backgroundImage: zoomImageSrc ? `url(${zoomImageSrc})` : "none",
                backgroundSize: "300%",
                backgroundRepeat: "no-repeat",
                backgroundPosition: `${zoom.x}% ${zoom.y}%`,
              }}
            />
          )}
        </>
      )}

      {/* Bank Offers Modal */}
      {bankOffersOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setBankOffersOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded border border-[#EEEEEE] p-6 relative max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setBankOffersOpen(false)}
              className="absolute top-3 right-3 text-[#707072] hover:text-[#bb0013] text-xl transition"
            >
              ×
            </button>
            <h2 className="text-lg font-bold text-[#111111] mb-1">Bank &amp; Payment Offers</h2>
            <p className="text-xs text-[#707072] mb-4">
              Applied by the bank / payment provider at the time of payment.
            </p>
            <ul className="space-y-3">
              {paymentOffers.map((offer) => (
                <li key={offer.id} className="flex items-center gap-3 text-[13px] text-[#111111] leading-snug">
                  {offer.logo ? (
                    <img
                      src={offer.logo}
                      alt=""
                      className="h-8 w-11 object-contain shrink-0 bg-white rounded border border-[#EEEEEE] p-0.5"
                    />
                  ) : (
                    <span className="text-[#7DD3FC] shrink-0">💳</span>
                  )}
                  <span>
                    {offer.displayText}
                    {offer.tncUrl && (
                      <a
                        href={offer.tncUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-1 text-[#0D8275] underline"
                      >
                        T&amp;C
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-[95] flex items-end lg:items-center justify-center p-0 lg:p-4"
          onClick={() => setShareOpen(false)}
        >
          <style>{"@keyframes shareUp{from{transform:translateY(100%)}to{transform:translateY(0)}}@media(min-width:1024px){.share-sheet{animation:none!important}}"}</style>
          <div
            className="share-sheet bg-white w-full lg:max-w-sm rounded-t-3xl lg:rounded border-0 lg:border border-[#EEEEEE] p-6 pb-8 lg:pb-6 relative"
            style={{ animation: "shareUp .28s ease-out" }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShareOpen(false)}
              className="absolute top-3 right-3 text-[#707072] hover:text-[#bb0013] text-xl transition"
            >
              ×
            </button>
            <h2 className="text-lg font-bold text-[#111111] mb-4 text-center">Share this Product</h2>
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-gray-200 p-2.5">
              <img
                src={selectedProduct.colorVariants?.[0]?.images?.[0]?.url || selectedProduct.images?.[0]?.url}
                alt=""
                className="w-14 h-14 rounded-xl object-cover object-top bg-gray-100 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-[#17181A] line-clamp-2 leading-snug">{selectedProduct.name}</p>
                <p className="text-[12.5px] text-sky-700 truncate">{shortLink ? shortLink.replace(/^https?:\/\//, "") : "Creating short link…"}</p>
              </div>
            </div>
            {typeof navigator !== "undefined" && navigator.share && (
              <button
                type="button"
                onClick={() => navigator.share({ title: selectedProduct.name, text: selectedProduct.name, url: shareUrl("native") }).catch(() => {})}
                className="mb-4 w-full h-11 rounded-xl bg-[#38BDF8] text-white font-bold text-[14px] flex items-center justify-center gap-2"
              >
                <FiShare2 /> Share via…
              </button>
            )}
            <div className="-mx-6 px-6 flex flex-nowrap gap-5 overflow-x-auto overscroll-x-contain pb-1 text-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:px-0 lg:grid lg:grid-cols-3 lg:gap-3 lg:overflow-visible" style={{ WebkitOverflowScrolling: "touch" }}>
              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText("whatsapp"))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <img src="https://cdn-icons-png.flaticon.com/512/733/733585.png" className="w-10 h-10" alt="" />
                <span className="text-xs text-[#707072]">WhatsApp</span>
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl("facebook"))}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <img src="https://cdn-icons-png.flaticon.com/512/733/733547.png" className="w-10 h-10" alt="" />
                <span className="text-xs text-[#707072]">Facebook</span>
              </a>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(shareUrl("instagram"));
                  setCopied(true);
                  toast.success("Instagram link copied!");
                  setTimeout(() => setCopied(false), 1000);
                }}
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <img src="https://cdn-icons-png.flaticon.com/512/2111/2111463.png" className="w-10 h-10" alt="" />
                <span className="text-xs text-[#707072]">Instagram</span>
              </button>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl("telegram"))}&text=${encodeURIComponent(selectedProduct?.name || "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <img src="https://cdn-icons-png.flaticon.com/512/2111/2111646.png" className="w-10 h-10" alt="" />
                <span className="text-xs text-[#707072]">Telegram</span>
              </a>
              <a
                href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl("twitter"))}&text=${encodeURIComponent(selectedProduct?.name || "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <img src="https://cdn-icons-png.flaticon.com/512/733/733579.png" className="w-10 h-10" alt="" />
                <span className="text-xs text-[#707072]">Twitter</span>
              </a>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(shareUrl("copy"));
                  setCopied(true);
                  toast.success("Link Copied!");
                  setTimeout(() => setCopied(false), 1000);
                }}
                className="shrink-0 w-16 flex flex-col items-center gap-1.5 hover:opacity-80 transition"
              >
                <FiCopy
                  className={cx(
                    "w-10 h-10 p-1 transition-all duration-300",
                    copied ? "text-[#0D8275] scale-110" : "text-[#111111]"
                  )}
                />
                <span className="text-xs text-[#707072]">{copied ? "Copied!" : "Copy link"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Size Chart Drawer */}
      {sizeChartOpen && (
        <div className="fixed inset-0 z-[95]">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setSizeChartOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 w-full lg:max-w-2xl bg-white lg:border-l border-[#EEEEEE] overflow-y-auto animate-[slideIn_250ms_ease-out]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EEEEEE]">
              <div>
                <p className="text-xs font-bold text-[#707072] uppercase tracking-widest">Size Guide</p>
                <h3 className="text-base font-extrabold text-[#111111]">
                  {selectedProduct?.sizeChart?.title || "Size Chart"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSizeChartOpen(false)}
                className="w-9 h-9 rounded-full bg-[#f5f3f5] hover:bg-[#EEEEEE] text-[#111111] flex items-center justify-center transition"
                aria-label="Close size chart"
              >
                ×
              </button>
            </div>

            <div className="px-5 pt-4">
              <div className="flex gap-2 rounded bg-[#f5f3f5] border border-[#EEEEEE] p-1">
                <button
                  type="button"
                  onClick={() => setSizeChartTab("chart")}
                  className={cx(
                    "flex-1 text-sm font-bold py-2 rounded transition",
                    sizeChartTab === "chart" ? "bg-white text-[#111111]" : "text-[#707072] hover:text-[#111111]"
                  )}
                >
                  Size Chart
                </button>
                <button
                  type="button"
                  onClick={() => setSizeChartTab("measure")}
                  className={cx(
                    "flex-1 text-sm font-bold py-2 rounded transition",
                    sizeChartTab === "measure" ? "bg-white text-[#111111]" : "text-[#707072] hover:text-[#111111]"
                  )}
                >
                  How to Measure
                </button>
              </div>
            </div>

            <div className="px-5 py-4 overflow-y-auto h-[calc(100vh-132px)]">
              {sizeChartTab === "chart" ? (
                selectedProduct?.sizeChart?.imageUrl ? (
                  <img
                    src={selectedProduct.sizeChart.imageUrl}
                    alt="Size chart"
                    className="w-full rounded border border-[#EEEEEE] bg-white"
                  />
                ) : (
                  <div className="p-4 rounded border border-[#EEEEEE] bg-[#f5f3f5] text-sm text-[#707072]">
                    Size chart image not available for this product.
                  </div>
                )
              ) : selectedProduct?.sizeChart?.measureImageUrl ? (
                <img
                  src={selectedProduct.sizeChart.measureImageUrl}
                  alt="How to measure"
                  className="w-full rounded border border-[#EEEEEE] bg-white"
                />
              ) : (
                <div className="p-4 rounded border border-[#EEEEEE] bg-[#f5f3f5] text-sm text-[#707072]">
                  How-to-measure image not available for this product.
                </div>
              )}
              <p className="mt-3 text-[11px] text-[#707072]">
                Tip: If you are between sizes, choose the larger size for a relaxed fit.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Image Modal — full-page viewer (Amazon style) */}
      {showModal && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col" role="dialog" aria-modal="true" aria-label="Image viewer">
          {/* Top bar */}
          <div className="flex items-center gap-2 h-14 px-2 border-b border-gray-100 shrink-0">
            <button onClick={handleCloseModal} aria-label="Close" className="w-11 h-11 flex items-center justify-center rounded-full text-[#17181A] active:bg-gray-100">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
            <p className="flex-1 min-w-0 truncate text-[15px] font-semibold text-[#17181A]">{selectedProduct?.name}</p>
            {modalIsGallery && modalImages.length > 1 && (
              <span className="shrink-0 pr-3 text-[13px] font-medium text-[#5E605F]">{modalIndex + 1} / {modalImages.length}</span>
            )}
          </div>

          {/* Image stage */}
          <div className="relative flex-1 min-h-0 bg-white">
            <div
              className="w-full h-full flex items-center justify-center overflow-hidden touch-none select-none"
              onDoubleClick={() => {
                if (modalZoom > 1) {
                  setModalZoom(1);
                  setModalOffset({ x: 0, y: 0 });
                } else {
                  setModalZoom(2);
                }
              }}
              onTouchStart={(e) => {
                if (e.touches.length === 1 && modalZoom <= 1) modalTouchRef.current = { ...modalTouchRef.current, swipeX: e.touches[0].clientX, swipeY: e.touches[0].clientY };
                handleModalTouchStart(e);
              }}
              onTouchMove={handleModalTouchMove}
              onTouchEnd={(e) => {
                const sx = modalTouchRef.current?.swipeX;
                const t = e.changedTouches?.[0];
                if (sx != null && t && modalZoom <= 1 && modalIsGallery && modalImages.length > 1) {
                  const dx = t.clientX - sx;
                  const dy = t.clientY - (modalTouchRef.current.swipeY || 0);
                  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goToModalImage(dx < 0 ? 1 : -1);
                }
                if (modalTouchRef.current) modalTouchRef.current.swipeX = null;
                handleModalTouchEnd(e);
              }}
            >
              <img
                key={modalCurrentImage}
                src={modalCurrentImage}
                alt={selectedProduct?.name || "Product image"}
                className="max-w-full max-h-full object-contain transition-transform duration-100"
                style={{
                  userSelect: "none",
                  touchAction: "none",
                  transform: `translate(${modalOffset.x}px, ${modalOffset.y}px) scale(${modalZoom})`,
                }}
                draggable={false}
              />
            </div>

            {modalIsGallery && modalImages.length > 1 && (
              <>
                <button
                  onClick={() => goToModalImage(-1)}
                  className="flex absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/95 border border-gray-200 shadow-md items-center justify-center text-[#17181A] active:scale-95 hover:bg-gray-50"
                  aria-label="Previous image"
                ><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg></button>
                <button
                  onClick={() => goToModalImage(1)}
                  className="flex absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-white/95 border border-gray-200 shadow-md items-center justify-center text-[#17181A] active:scale-95 hover:bg-gray-50"
                  aria-label="Next image"
                ><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg></button>
              </>
            )}

            {modalZoom <= 1 && (
              <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-[11.5px] text-[#5E605F] bg-white/90 border border-gray-200 px-3 py-1 rounded-full whitespace-nowrap">
                Double-tap or pinch to zoom
              </p>
            )}
          </div>

          {/* Thumbnails */}
          {modalIsGallery && modalImages.length > 1 && (
            <div className="shrink-0 border-t border-gray-100 bg-white" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
              <div className="flex justify-start sm:justify-center gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {modalImages.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    onClick={() => {
                      setModalIndex(i);
                      setModalImage(url);
                      setModalZoom(1);
                      setModalOffset({ x: 0, y: 0 });
                    }}
                    className={cx(
                      "w-14 h-16 sm:w-16 sm:h-20 shrink-0 rounded-lg overflow-hidden border-2 transition bg-[#F1F2F4]",
                      i === modalIndex ? "border-[#0EA5E9]" : "border-transparent opacity-70"
                    )}
                    aria-label={`View image ${i + 1}`}
                  >
                    <img src={url} alt="" className="w-full h-full object-cover object-top" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const ProductDetailsSkeleton = () => {
  return (
    <div className="max-w-[1436px] mx-auto p-6 md:p-12 animate-pulse bg-[#faf9fb]">
      <div className="flex flex-col md:flex-row gap-8">
        <div className="hidden md:flex flex-col space-y-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} width={80} height={80} circle />
          ))}
        </div>

        <div className="md:w-1/2 w-full">
          <Skeleton height={400} className="rounded" />
          <div className="flex md:hidden mt-4 space-x-4 overflow-x-auto">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} width={80} height={80} circle />
            ))}
          </div>

          <div className="mt-4 space-y-2">
            <Skeleton height={20} width={150} />
            <Skeleton height={80} />
          </div>
        </div>

        <div className="md:w-1/2 space-y-4">
          <Skeleton height={40} width={`80%`} />
          <Skeleton height={20} width={`60%`} />
          <Skeleton height={30} width={`30%`} />
          <Skeleton height={60} />
          <Skeleton height={20} width={`40%`} />
          <Skeleton count={3} height={20} />
          <Skeleton height={45} width={`100%`} className="rounded" />
        </div>
      </div>

      <div className="mt-20">
        <Skeleton height={30} width={200} className="mx-auto mb-6" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} height={250} className="rounded" />
          ))}
        </div>
      </div>
    </div>
  );
};

export default ProductDetails;
