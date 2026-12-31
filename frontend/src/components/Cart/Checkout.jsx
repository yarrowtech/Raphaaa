import React, { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import RazorpayButton from "./RazorpayButton";
import GuestCheckout from "./GuestCheckout";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import {
  createRazorpayOrder,
  createCODOrder,
  verifyRazorpayPayment,
  handlePaymentFailure,
  clearCheckout,
} from "../../redux/slices/checkoutSlice";
import { logout } from "../../redux/slices/authSlice";
import { clearCart, removeFromCart, updateCartItemQuantity } from "../../redux/slices/cartSlice";
import axios from "axios";
import { v4 as uuidv4 } from "uuid";

import { buildOrderAttribution } from "../../utils/attribution";
import AddressForm from "./AddressForm";
import { HiX } from "react-icons/hi";
import {
  getPendingCoupons,
  clearPendingCoupons,
  addPendingCoupon,
  removePendingCoupon,
  onPendingCouponsChange,
} from "../../utils/pendingCoupons";
import { RC } from "./checkoutShared";
import CheckoutModal from "./CheckoutModal";
import useUpiPayment from "../../hooks/useUpiPayment";
import { displayColorName } from "../../utils/colorCatalog";
import { AddAddressPage, AddressTypeTag } from "../Common/DeliveryLocationSheet";

const Modal = ({ isOpen, onClose, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${RC.border2}` }}>
          <h3 className="text-sm font-bold uppercase tracking-wide" style={{ color: RC.navy, fontFamily: "'Space Grotesk', sans-serif" }}>
            Add New Address
          </h3>
          <button type="button" onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full transition"
            style={{ background: RC.border2, color: RC.muted }}>
            <HiX className="text-sm" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

/* `asModal`: tablet, laptop and desktop show this over the previous page (see
   App.jsx). Phones get the full-page steps. */
const Checkout = ({ asModal = false, onClose }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [guestMode] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  // Opened from the cart drawer: going back returns to that page with the cart open.
  const backToCart = () => (location.state?.fromCart ? navigate(-1) : navigate("/cart"));
  const dispatch = useDispatch();
  const {
    cart,
    loading: cartLoading,
    error: cartError,
  } = useSelector((state) => state.cart);
  const { user } = useSelector((state) => state.auth);
  const {
    
    loading: checkoutLoading,
    error: checkoutError,
    razorpayOrderId,
    orderId,
    razorpayKeyId,
    amount,
    currency,
  } = useSelector((state) => state.checkout);

  const [paymentMethod, setPaymentMethod] = useState("razorpay");
  const [orderProcessing, setOrderProcessing] = useState(false);
  const [phoneError, setPhoneError] = useState("");
  const [submitDisabled, setSubmitDisabled] = useState(false);
  const [orderInitiated, setOrderInitiated] = useState(false);
  const [selectedAddressIndex, setSelectedAddressIndex] = useState(null);
  const [fullUser, setFullUser] = useState(null);
  const [stockByItem, setStockByItem] = useState({});
  const [productMetaByItem, setProductMetaByItem] = useState({});

  // Phase 4: promos + wallet


  /* ── Mobile step flow (Step 2 = Address, Step 3 = Payment) ── */
  const [mStep, setMStep] = useState("address");
  const [mAddrSheet, setMAddrSheet] = useState(false);
  const [mAddPage, setMAddPage] = useState(false);
  const [mPriceSheet, setMPriceSheet] = useState(false);
  const [mCouponOpen, setMCouponOpen] = useState(false);
  const [mEta, setMEta] = useState(null);
  const [mOnlineKey, setMOnlineKey] = useState("upi");
  /* In-app notice modal (replaces browser alert) */
  const [notice, setNotice] = useState(null); // { title, message, tone: "error" | "warn" }
  const alert = (message, title = "Something went wrong", tone = "error") =>
    setNotice({ title, message: String(message || ""), tone });
  useEffect(() => { if (!asModal) window.scrollTo(0, 0); }, [mStep, asModal]);
  useEffect(() => {
    const locked = mAddrSheet || mPriceSheet;
    if (!locked) return undefined;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [mAddrSheet, mPriceSheet]);

  const computedQuantity = (cart?.products || []).reduce(
    (acc, p) => acc + Number(p.quantity || 0),
    0
  );

  const computedSubtotal = Number(
    (cart?.products || []).reduce((sum, p) => {
      const price = resolveDisplayPrice(p, productMetaByItem[itemKey(p)] || {});
      const qty = Number(p.quantity || 0);
      return sum + price * qty;
    }, 0).toFixed(2)
  );

  const [couponCode, setCouponCode] = useState("");
  const [couponCodes, setCouponCodes] = useState(() => getPendingCoupons());
  // Coupons applied or removed in the cart drawer while it is open over checkout.
  useEffect(() => {
    let known = getPendingCoupons();
    return onPendingCouponsChange((next) => {
      const before = known;
      known = next;
      setCouponCodes((prev) =>
        [...new Set([...prev.filter((c) => next.includes(c) || !before.includes(c)), ...next])].slice(0, 5)
      );
    });
  }, []);
  const [couponError, setCouponError] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const walletRedeem = useWallet ? 1e7 : 0; // as much as the server finds in the wallet
  const [orderNote, setOrderNote] = useState("");
  const [shippingAddress, setShippingAddress] = useState({
    firstName: "",
    lastName: "",
    address: "",
    city: "",
    postalCode: "",
    country: "India",
    phone: "+91",
  });
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const quoteRequestIdRef = useRef(0);
  const [quotedInputs, setQuotedInputs] = useState("");
  const quoteInputs = JSON.stringify([cart?.products, paymentMethod, couponCodes, walletRedeem, shippingAddress]);
  const quoteIsCurrent = !!quote && quotedInputs === quoteInputs;

  /* Modal: the total for both payment methods, for the prices in the payment list. */
  const pricingKey = JSON.stringify([cart?.products, couponCodes, walletRedeem, shippingAddress]);
  const [methodTotals, setMethodTotals] = useState({});
  const saveTotal = (method, value) =>
    setMethodTotals((prev) => ({ ...(prev.key === pricingKey ? prev : { key: pricingKey }), [method]: Number(value?.totalAfterWallet) }));
  const requestQuote = (method) =>
    axios.post(
      `${import.meta.env.VITE_BACKEND_URL}/api/checkout/quote`,
      {
        checkoutItems: cart.products.map((p) => ({
          productId: p.productId,
          name: p.name,
          image: p.image,
          price: resolveDisplayPrice(p, productMetaByItem[itemKey(p)] || {}),
          quantity: p.quantity,
          size: p.size,
          color: p.color,
          sku: p.sku,
        })),
        paymentMethod: method === "cash_on_delivery" ? "cash_on_delivery" : "Razorpay",
        couponCodes,
        walletRedeem,
        shippingAddress: shippingAddress.postalCode ? shippingAddress : undefined,
      },
      { headers: { Authorization: `Bearer ${localStorage.getItem("userToken")}` } }
    );
  // Shown while a newer quote loads, so the figures don't jump.
  const lastQuote = useRef(null);
  if (quote) lastQuote.current = quote;

  const displaySubtotal  = Number(quote?.subtotal    ?? computedSubtotal);
  const freeThreshold    = Number(quote?.freeShippingThreshold ?? 999);
  const displayShipping  = Number(quote?.shipping    ?? (computedSubtotal >= freeThreshold ? 0 : 99));
  const shippingDiscount = Number(quote?.shippingDiscount ?? 0);
  const netShipping      = Math.max(0, displayShipping - shippingDiscount);

  const displayTotal     = Number(quote?.totalAfterWallet ?? (computedSubtotal + netShipping));
  const zoneCharge       = Number(quote?.zoneCharge ?? 0);
  const zoneName         = quote?.zoneName || null;

  // The wallet covers the whole order: nothing is left to pay online or on delivery.
  const priced = quote || lastQuote.current;
  const walletBalance = Number(priced?.wallet?.balance || 0);
  const walletCovers = useWallet && priced?.wallet?.applied > 0 && priced.totalAfterWallet - Number(priced.codCharge || 0) <= 0;
  useEffect(() => {
    if (walletCovers && paymentMethod === "cash_on_delivery") setPaymentMethod("razorpay"); // no COD charge
  }, [walletCovers, paymentMethod]);
  const placeByWallet = walletCovers && paymentMethod === "razorpay" && Number(quote?.totalAfterWallet) === 0;

  // Mobile price breakdown helpers
  const discountsTotal = Number(quote?.itemDiscountTotal || 0) + Number(quote?.cartDiscount || 0);

  useEffect(() => {
    // If user switches from online payment to COD after creating/canceling Razorpay flow,
    // reset checkout payment state so COD can proceed normally.
    if (paymentMethod !== "cash_on_delivery") return;
    if (!razorpayOrderId && !orderId) return;
    dispatch(clearCheckout());
    setOrderProcessing(false);
    setOrderInitiated(false);
    setSubmitDisabled(false);
  }, [paymentMethod, razorpayOrderId, orderId, dispatch]);

  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!token) return;
    if (!cart?.products || cart.products.length === 0) return;

    const requestId = ++quoteRequestIdRef.current;
    setQuote(null);
    setQuoteError("");
    setQuoteLoading(true);

    const run = async () => {
      setQuoteLoading(true);
      try {
        const { data } = await requestQuote(paymentMethod);
        // Discard this response if a newer quote request has since been fired.
        if (requestId !== quoteRequestIdRef.current) return;
        setQuote(data?.quote || null);
        setQuotedInputs(quoteInputs);
        if (data?.quote) saveTotal(paymentMethod, data.quote);
      } catch (err) {
        if (requestId !== quoteRequestIdRef.current) return;
        console.error("Quote failed:", err);
        setQuoteError(err?.response?.data?.message || "Couldn't load the latest price.");
        setQuote(null);
      } finally {
        if (requestId === quoteRequestIdRef.current) setQuoteLoading(false);
      }
    };

    const t = setTimeout(run, 250);
    return () => { clearTimeout(t); ++quoteRequestIdRef.current; };
  }, [
    cart?.products,
    paymentMethod,
    couponCodes,
    walletRedeem,
    quoteInputs,
    quoteAttempt,
    user?.token,
  ]);

  const otherMethod = paymentMethod === "razorpay" ? "cash_on_delivery" : "razorpay";
  const needsOtherTotal = asModal && quoteIsCurrent && !(methodTotals.key === pricingKey && otherMethod in methodTotals);
  useEffect(() => {
    if (!needsOtherTotal) return undefined;
    let alive = true;
    requestQuote(otherMethod)
      .then(({ data }) => { if (alive && data?.quote) saveTotal(otherMethod, data.quote); })
      .catch(() => {});
    return () => { alive = false; };
  }, [needsOtherTotal, otherMethod, pricingKey]); // eslint-disable-line react-hooks/exhaustive-deps



  function itemKey(p) {
    return `${p?.productId || ""}::${p?.size || ""}::${p?.color || ""}::${p?.sku || ""}`;
  }

  function resolveDisplayPrice(product, meta = {}) {
    const candidates = [
      meta.displayPrice,
      meta.discountPrice,
      product?.discountPrice,
      product?.price,
    ]
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0);

    return candidates.length > 0 ? Math.min(...candidates) : 0;
  }

  const resolveAvailableStock = (product, cartItem) => {
    if (!product) return 0;
    const itemSku = String(cartItem?.sku || "").trim().toLowerCase();
    const itemColor = String(cartItem?.color || "").trim().toLowerCase();
    const itemSize = String(cartItem?.size || "").trim().toLowerCase();

    if (Array.isArray(product.colorVariants) && product.colorVariants.length > 0) {
      if (itemSku) {
        for (const cv of product.colorVariants) {
          const matched = (cv?.sizes || []).find(
            (s) => String(s?.sku || "").trim().toLowerCase() === itemSku
          );
          if (matched) return Number(matched?.countInStock || 0);
        }
      }
      for (const cv of product.colorVariants) {
        const colorHex = String(cv?.color || "").trim().toLowerCase();
        const colorName = String(cv?.colorName || "").trim().toLowerCase();
        if (itemColor && itemColor !== colorHex && itemColor !== colorName) continue;
        const matched = (cv?.sizes || []).find(
          (s) => String(s?.size || "").trim().toLowerCase() === itemSize
        );
        if (matched) return Number(matched?.countInStock || 0);
      }
    }

    if (Array.isArray(product.variants) && product.variants.length > 0) {
      if (itemSku) {
        const bySku = product.variants.find(
          (v) => String(v?.sku || "").trim().toLowerCase() === itemSku
        );
        if (bySku) return Number(bySku?.countInStock || 0);
      }
      const matched = product.variants.find(
        (v) =>
          String(v?.color || "").trim().toLowerCase() === itemColor &&
          String(v?.size || "").trim().toLowerCase() === itemSize
      );
      if (matched) return Number(matched?.countInStock || 0);
    }

    return Number(product?.countInStock || 0);
  };

  

  useEffect(() => {
    dispatch(clearCheckout());
    setOrderInitiated(false);
  }, [dispatch]);

  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        const token = localStorage.getItem("userToken");
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/users/profile`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setFullUser(data);
      } catch (error) {
        console.error("Failed to load user profile:", error.response?.data?.message || error.message);
        setFullUser((prev) => prev || {});
      }
    };
    fetchUserProfile();
  }, []);

  useEffect(() => {
    const products = cart?.products || [];
    if (products.length === 0) {
      setStockByItem({});
      return;
    }

    const run = async () => {
      try {
        const rows = await Promise.all(
          products.map(async (p) => {
            const pid = p?.productId;
            if (!pid) return { key: itemKey(p), stock: Number(p?.quantity || 0), meta: {} };
            const { data } = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/${pid}`);
            return {
              key: itemKey(p),
              stock: resolveAvailableStock(data, p),
              meta: {
                mrp:        Number(data?.price      || 0),
                rating:     Number(data?.rating     || 0),
                numReviews: Number(data?.numReviews || 0),
                slug: String(data?.name || p?.name || "").toLowerCase().replace(/\s+/g, "-"),
              },
            };
          })
        );
        setStockByItem(Object.fromEntries(rows.map((r) => [r.key, r.stock])));
        setProductMetaByItem(Object.fromEntries(rows.map((r) => [r.key, r.meta])));
      } catch (err) {
        console.error("Failed to fetch stock:", err);
      }
    };

    run();
  }, [cart?.products]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRemoveItem = async (product) => {
    await dispatch(
      removeFromCart({
        productId: product.productId,
        userId: user?._id,
        size: product.size,
        color: product.color,
      })
    );
  };

  const validatePhone = (phone) => {
    if (!phone.startsWith("+91")) phone = "+91" + phone.replace(/^\+91/, "");
    const phoneWithoutCode = phone.slice(3);
    if (phoneWithoutCode.length !== 10 || !/^\d{10}$/.test(phoneWithoutCode)) {
      setPhoneError("Phone number must be exactly 10 digits after +91");
      return false;
    }
    setPhoneError("");
    return true;
  };

  const handleAddressSelect = (address, index) => {
    setSelectedAddressIndex(index);
    const firstName = address?.firstName || fullUser?.name?.split(" ")?.[0] || "";
    const lastName  = address?.lastName  || (fullUser?.name ? fullUser.name.split(" ").slice(1).join(" ") : "");
    setShippingAddress({
      firstName,
      lastName,
      address: address.address   || "",
      city:    address.city      || "",
      postalCode: address.postalCode || "",
      country: address.country   || "India",
      phone:   String(address.phone || ""),
    });
    validatePhone(String(address.phone || ""));
  };

  const applyCoupon = async () => {
    const c = couponCode.trim().toUpperCase();
    setCouponError("");
    if (!c) return;
    if (couponCodes.includes(c)) {
      setCouponError("This coupon is already applied.");
      return;
    }
    if (couponCodes.length >= 5) {
      setCouponError("You can apply up to 5 coupons.");
      return;
    }
    try {
      setCouponChecking(true);
      const token = localStorage.getItem("userToken");
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/offers/validate`,
        { code: c },
        token ? { headers: { Authorization: `Bearer ${token}` } } : {}
      );
      if (data?.valid && Number(data.minCartSubtotal || 0) > displaySubtotal) {
        setCouponError(`Add ₹${Math.ceil(data.minCartSubtotal - displaySubtotal).toLocaleString("en-IN")} more to use this coupon`);
      } else if (data?.valid) {
        setCouponCodes((prev) => [...prev, c].slice(0, 5));
        setCouponCode("");
        setCouponError("");
        toast.success(`Coupon ${c} applied`);
      } else {
        setCouponError(data?.message || "No coupon found for this code");
      }
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404) {
        setCouponError(err.response?.data?.message || "No coupon found for this code");
      } else {
        setCouponError("Could not check that coupon. Please try again.");
      }
    } finally {
      setCouponChecking(false);
    }
  };

  const getOrderDetails = () => ({
    orderItems: cart.products.map((p) => ({
      productId: p.productId,
      name:      p.name,
      image:     p.image,
      price:     resolveDisplayPrice(p, productMetaByItem[itemKey(p)] || {}),
      quantity:  p.quantity,
      size:      p.size,
      color:     p.color,
      sku:       p.sku,
    })),
    shippingAddress: {
      firstName:  shippingAddress.firstName,
      lastName:   shippingAddress.lastName,
      address:    shippingAddress.address,
      city:       shippingAddress.city,
      postalCode: shippingAddress.postalCode,
      country:    shippingAddress.country,
      phone:      shippingAddress.phone,
    },
    couponCodes,
    walletRedeem: Number(quote?.wallet?.applied || 0),
    orderNote: orderNote.trim() || undefined,
    trackingInfo: buildOrderAttribution({
      customerName: user?.name || fullUser?.name || "",
      customerEmail: user?.email || fullUser?.email || "",
      customerPhone: shippingAddress.phone || "",
    }),
  });

  /* Modal: UPI opens Razorpay's popup on its QR code. */
  const upi = useUpiPayment({
    getOrder: getOrderDetails,
    onPaid: (paidOrderId) => {
      dispatch(clearCart());
      dispatch(clearCheckout());
      clearPendingCoupons();
      toast.success("Payment received. Order placed successfully!");
      navigate(`/order/${paidOrderId}`);
    },
    onError: (message) => {
      setQuoteAttempt((n) => n + 1); // the price or wallet balance may have changed
      alert(message || "Couldn't start the UPI payment. Please try again.");
    },
  });

  const handleCreateOrder = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!quoteIsCurrent || quoteLoading || orderProcessing || submitDisabled || orderInitiated) return;
    if (!shippingAddress.address) {
      toast.error("Please select an address first.");
      return;
    }
    if (!shippingAddress.city?.trim() || !shippingAddress.postalCode?.trim()) {
      toast.error("Address is missing city or PIN code. Please edit and complete it.");
      return;
    }
    if (!/^\d{6}$/.test(String(shippingAddress.postalCode).trim())) {
      toast.error("Enter a valid 6-digit PIN code.");
      return;
    }
    if (!validatePhone(shippingAddress.phone)) return;
    if (orderInitiated || submitDisabled) return;
    if (!placeByWallet && asModal && paymentMethod === "razorpay" && payKey === "upi") { upi.start(); return; }

    if (cart && cart.products.length > 0) {
      setOrderProcessing(true);
      setSubmitDisabled(true);
      setOrderInitiated(true);

      const orderData = {
        ...getOrderDetails(),
        paymentMethod: placeByWallet ? "wallet" : paymentMethod,
        totalPrice:    displayTotal,
        idempotencyKey: uuidv4(),
      };

      try {
        if (placeByWallet || paymentMethod === "cash_on_delivery") {
          const result = await dispatch(createCODOrder(orderData));
          if (result.type === "checkout/createCODOrder/fulfilled") {
            upi.cancel();
            dispatch(clearCart());
            dispatch(clearCheckout());
            clearPendingCoupons();
            setOrderInitiated(false);
            toast.success("Order placed successfully!");
            navigate(`/order/${result.payload._id}`);
          } else {
            console.error("[ERROR] COD Order Creation Failed:", result.error);
            alert(result.payload || result.error?.message || "Failed to place the order. Please try again.");
            dispatch(clearCheckout());
            setQuoteAttempt((n) => n + 1);
            setOrderInitiated(false);
            setOrderProcessing(false);
          }
        } else {
          const result = await dispatch(createRazorpayOrder(orderData));
          if (result.type === "checkout/createRazorpayOrder/fulfilled") {
            if (Number(result.payload.amount) !== Number(displayTotal)) {
              alert(`A pending order (${result.payload.orderId}) exists with a different amount (₹${result.payload.amount}). Please complete or cancel it.`, "Pending Order Found", "warn");
              dispatch(clearCheckout());
              setOrderInitiated(false);
              navigate(`/order/${result.payload.orderId}`);
            } else {
              setOrderProcessing(false);
            }
          } else {
            console.error("[ERROR] Razorpay Order Creation Failed:", result.error);
            alert(result.payload || result.error?.message || "Failed to create Razorpay order. Please try again.");
            dispatch(clearCheckout());
            setQuoteAttempt((n) => n + 1);
            setOrderInitiated(false);
            setOrderProcessing(false);
          }
        }
      } catch (error) {
        console.error("[ERROR] Order creation error:", error);
        alert("Failed to create order. Please try again.");
        setOrderInitiated(false);
        setOrderProcessing(false);
      } finally {
        setSubmitDisabled(false);
      }
    }
  };

  const handleRazorpaySuccess = async (paymentData) => {
    try {
      setOrderProcessing(true);
      const result = await dispatch(
        verifyRazorpayPayment({
          razorpayPaymentId: paymentData.razorpay_payment_id,
          razorpayOrderId,
          razorpaySignature: paymentData.razorpay_signature,
          orderId,
        })
      );
      if (result.type === "checkout/verifyRazorpayPayment/fulfilled") {
        upi.cancel();
        dispatch(clearCart());
        dispatch(clearCheckout());
        clearPendingCoupons();
        setOrderInitiated(false);
        toast.success("Order placed successfully!");
        navigate(`/order/${result.payload.orderId}`);
      } else {
        console.error("[ERROR] Payment verification failed:", result.error);
        alert(result.payload || result.error?.message || "Payment verification failed. Please contact support.");
        setOrderInitiated(false);
      }
    } catch (error) {
      console.error("[ERROR] Payment processing error:", error);
      alert("Payment processing failed. Please contact support.");
      setOrderInitiated(false);
    } finally {
      setOrderProcessing(false);
    }
  };

  const handleRazorpayError = async (errorData) => {
    console.error("[ERROR] Razorpay error:", errorData);
    setOrderProcessing(false);
    try {
      const code        = errorData?.code        || errorData?.error?.code        || "PAYMENT_FAILED";
      const description = errorData?.description || errorData?.error?.description || errorData?.reason || "Unknown error";
      const result = await dispatch(handlePaymentFailure({ razorpayOrderId, error_code: code, error_description: description }));
      if (result.type === "checkout/handlePaymentFailure/rejected") throw new Error(result.payload || "Failed to update payment failure status");
      const cancelled = code === "USER_CANCELLED" || errorData?.reason === "user_cancelled";
      if (cancelled) {
        alert("You cancelled the payment. Your items are still in your bag — you can try again or choose Cash on Delivery.", "Payment Cancelled", "warn");
      } else {
        alert(`${description}. No money was deducted — if it was, it will be refunded automatically.`, "Payment Failed");
      }
      dispatch(clearCheckout());
      setOrderInitiated(false);
    } catch (error) {
      console.error("[ERROR] Failed to handle payment failure:", error);
      alert("Payment failed and status update failed. Please contact support.");
      setOrderInitiated(false);
    }
  };

  const loading = cartLoading || checkoutLoading;
  const error   = cartError  || checkoutError;

  useEffect(() => {
    const onAddressUpdated = (e) => {
      const next = Array.isArray(e.detail) ? e.detail : e.detail?.addresses;
      if (!Array.isArray(next)) return;
      setFullUser((prev) => ({ ...(prev || {}), addresses: next }));
      setIsModalOpen(false);
      if (next.length > 0) {
        const idx = next.length - 1;
        handleAddressSelect(next[idx], idx);
      }
    };
    window.addEventListener("address:list-updated", onAddressUpdated);
    return () => window.removeEventListener("address:list-updated", onAddressUpdated);
  }, []);

  useEffect(() => {
    const list = fullUser?.addresses || [];
    if (!Array.isArray(list) || list.length === 0) return;
    if (selectedAddressIndex !== null) return;
    const defaultIndex = list.findIndex((a) => a?.isDefault);
    const index = defaultIndex >= 0 ? defaultIndex : 0;
    handleAddressSelect(list[index], index);
  }, [fullUser?.addresses]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const pin = String(shippingAddress.postalCode || "").trim();
    if (!/^\d{6}$/.test(pin)) { setMEta(null); return undefined; }
    let alive = true;
    axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/delivery/check`, { params: { pincode: pin } })
      .then(({ data }) => { if (alive) setMEta(data?.deliveryDate ? data : null); })
      .catch(() => { if (alive) setMEta(null); });
    return () => { alive = false; };
  }, [shippingAddress.postalCode]);

  /* Modal: a tap on a payment option pays with it as soon as its price is confirmed. */
  const [pendingPay, setPendingPay] = useState(false);
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [payKey, setPayKey] = useState("upi");
  const startPay = (method, key) => {
    if (!shippingAddress.address) {
      toast.error("Please add a delivery address");
      setIsModalOpen(true);
      return;
    }
    if (!validatePhone(shippingAddress.phone)) {
      toast.error("Please add a valid mobile number to this address");
      return;
    }
    if (key) setPayKey(key);
    setPaymentMethod(method);
    setPendingPay(true);
  };
  useEffect(() => {
    if (!pendingPay) return;
    if (quoteError) { setPendingPay(false); return; }
    if (cartLoading || quoteLoading || !quoteIsCurrent) return;
    setPendingPay(false);
    handleCreateOrder();
  }, [pendingPay, quoteError, cartLoading, quoteLoading, quoteIsCurrent]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading && !asModal) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Loading your cart…</p>
      </div>
    </div>
  );

  if (error && !asModal) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-6 max-w-sm w-full text-center">
        <p className="text-red-600 font-semibold mb-4">Something went wrong: {error}</p>
        <button onClick={() => navigate("/")} className="px-5 py-2.5 bg-sky-600 text-white text-sm font-semibold rounded-xl hover:bg-sky-700 transition">
          Go Home
        </button>
      </div>
    </div>
  );

  if (!asModal && !orderProcessing && (!cart || !cart.products || cart.products.length === 0)) return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center p-6">
      <div className="text-5xl mb-4">
        <img src="https://cdni.iconscout.com/illustration/premium/thumb/empty-cart-illustration-svg-download-png-1800917.png" alt="empty cart" />
      </div>
      <h2 className="text-xl font-bold text-gray-800 mb-2">Your cart is empty</h2>
      <p className="text-gray-500 text-sm mb-6">Add some products before checking out.</p>
      <button onClick={() => navigate("/collections/all")}
        className="px-6 py-3 bg-gradient-to-r from-sky-600 to-blue-600 text-white font-semibold rounded-xl hover:opacity-90 transition shadow-sm">
        Continue Shopping
      </button>
    </div>
  );

  if (!user && guestMode) return <GuestCheckout />;

  if (!user) return <Navigate to="/login?redirect=%2Fcheckout" replace />;

  const deliveryDate = new Date();
  deliveryDate.setDate(deliveryDate.getDate() + (paymentMethod === "cash_on_delivery" ? 5 : 4));

  const isContinueDisabled =
    loading || orderProcessing || !!phoneError || submitDisabled || orderInitiated || quoteLoading || !quoteIsCurrent;

  const hasAddress = !!shippingAddress.address;

  /* ───────── Mobile (Myntra-style) checkout ───────── */
  const selAddr = (fullUser?.addresses || [])[selectedAddressIndex] || null;
  const mrpTotal = (cart?.products || []).reduce((sum, p) => {
    const meta = productMetaByItem[itemKey(p)] || {};
    const sell = resolveDisplayPrice(p, meta);
    const mrp = Math.max(Number(meta.mrp || 0), Number(p.price || 0), sell);
    return sum + mrp * Number(p.quantity || 0);
  }, 0);
  const mrpDiscount = Math.max(0, Math.round(mrpTotal - computedSubtotal));
  const codCharge = paymentMethod === "cash_on_delivery" ? Number(quote?.codCharge || 0) : 0;
  const etaText = mEta?.deliveryDate
    ? new Date(mEta.deliveryDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : deliveryDate.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const inr = (n) => `₹${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
  const inr2 = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const goToPayment = () => {
    if (!hasAddress) { toast.error("Please add a delivery address"); setMAddPage(true); return; }
    if (!shippingAddress.city?.trim() || !/^\d{6}$/.test(String(shippingAddress.postalCode).trim())) {
      toast.error("Address is missing city or PIN code. Please edit and complete it.");
      return;
    }
    if (!validatePhone(shippingAddress.phone)) { toast.error("Please add a valid mobile number to this address"); return; }
    setMStep("payment");
  };

  const MHeader = ({ title, step, onBack }) => (
    <>
      <div className="fixed top-0 inset-x-0 z-30 h-14 bg-white flex items-center gap-3 px-2 shadow-[0_2px_6px_rgba(0,0,0,0.06)]">
        <button type="button" onClick={onBack} aria-label="Go back" className="w-10 h-10 flex items-center justify-center rounded-full active:bg-gray-100">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
        </button>
        <p className="flex-1 text-[17px] font-bold tracking-wide text-[#17181A]">{title}</p>
        <span className="pr-3 text-[13px] font-semibold tracking-wide text-[#5E605F]">STEP {step}/3</span>
      </div>
      <div className="h-14" aria-hidden />
    </>
  );

  const PriceRows = () => (
    <div className="flex flex-col gap-3 text-[14.5px] text-[#3E4152]">
      <div className="flex justify-between"><span>Total MRP</span><span>{inr(mrpTotal)}</span></div>
      {mrpDiscount > 0 && <div className="flex justify-between"><span>Discount on MRP</span><span className="text-[#16A34A]">- {inr(mrpDiscount)}</span></div>}
      {discountsTotal > 0 && <div className="flex justify-between"><span>Coupon Discount</span><span className="text-[#16A34A]">- {inr(discountsTotal)}</span></div>}
      <div className="flex justify-between"><span>Shipping Fee</span>{netShipping === 0 ? <span className="text-[#16A34A] font-semibold">FREE</span> : <span>{inr(netShipping)}</span>}</div>
      {zoneCharge > 0 && <div className="flex justify-between"><span>{zoneName ? `${zoneName} surcharge` : "Delivery surcharge"}</span><span>{inr(zoneCharge)}</span></div>}
      {codCharge > 0 && <div className="flex justify-between"><span>COD Charges</span><span>{inr(codCharge)}</span></div>}
      {quote?.wallet?.applied > 0 && <div className="flex justify-between"><span>Wallet</span><span className="text-[#16A34A]">- {inr(quote.wallet.applied)}</span></div>}
      <div className="border-t border-dashed border-gray-300 pt-3 flex justify-between text-[16px] font-bold text-[#17181A]">
        <span>Total Amount</span><span>{inr(displayTotal)}</span>
      </div>
    </div>
  );

  const payBtnCls = "w-full h-12 rounded-xl text-white text-[16px] font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5] shadow-md shadow-sky-200 disabled:from-gray-300 disabled:to-gray-300 disabled:shadow-none flex items-center justify-center gap-2";
  const payLabel = loading || orderProcessing || quoteLoading
    ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> {quoteLoading ? "Updating…" : "Processing…"}</>
    : walletCovers || paymentMethod === "cash_on_delivery" ? "Place Order" : `Pay ${inr(displayTotal)}`;

  const onlineOptions = [
    { key: "upi", label: "UPI (Pay via any App)", icon: "M4 17l4-10h3l-4 10zM11 17l4-10h3l-4 10z" },
    { key: "card", label: "Credit/Debit Card", icon: "M3 6h18v12H3zM3 10h18M7 15h3" },
    { key: "wallet", label: "Wallets", icon: "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4zM4 7l10-3v3M16 13h1" },
    { key: "netbanking", label: "Net Banking", icon: "M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18" },
  ];
  const pickOnline = (k) => { setMOnlineKey((prev) => (prev === k && paymentMethod === "razorpay" ? null : k)); setPaymentMethod("razorpay"); };

  const mobileView = (
    <div className="min-h-screen bg-[#F1F2F4] text-[#17181A]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      {mStep === "address" ? (
        <>
          <MHeader title="ADDRESS" step={2} onBack={backToCart} />

          <section className="bg-white px-4 py-4 mt-2">
            {hasAddress ? (
              <>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[16px] font-bold">{`${shippingAddress.firstName} ${shippingAddress.lastName}`.trim() || fullUser?.name}</span>
                    {selAddr?.isDefault && <span className="text-[13px] text-[#7E818C]">(Default)</span>}
                    <AddressTypeTag type={selAddr?.addressType || "Home"} />
                  </div>
                  <button type="button" onClick={() => setMAddrSheet(true)} className="text-[15px] font-bold text-[#0284C7]">Change</button>
                </div>
                <p className="mt-2 text-[14.5px] leading-relaxed text-[#3E4152]">
                  {[shippingAddress.address, selAddr?.landmark].filter(Boolean).join(", ")}
                  <br />
                  {[shippingAddress.city, selAddr?.state].filter(Boolean).join(", ")} {shippingAddress.postalCode}
                </p>
                <p className="mt-2 text-[14.5px] text-[#3E4152]">Mobile: <b className="text-[#17181A]">{String(shippingAddress.phone || "").replace(/^\+91/, "")}</b></p>
                {phoneError && <p className="mt-1 text-[12.5px] text-red-600">{phoneError}</p>}
              </>
            ) : (
              <button type="button" onClick={() => setMAddPage(true)} className="w-full h-12 rounded-xl border-2 border-dashed border-sky-300 text-[15px] font-bold text-[#0284C7]">
                + Add Delivery Address
              </button>
            )}
          </section>

          <h3 className="px-4 pt-5 pb-2 text-[13px] font-bold tracking-wide text-[#535766]">DELIVERY ESTIMATES</h3>
          <section className="bg-white divide-y divide-gray-100">
            {(cart?.products || []).map((p, i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3">
                <img src={p.image} alt="" className="w-12 h-16 object-cover object-top rounded bg-[#F1F2F4] shrink-0" />
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#17181A] truncate">{p.name}</p>
                  {(p.color || p.size || p.quantity > 1) && <p className="text-[12.5px] text-[#7E818C] capitalize">{[p.color && displayColorName("", p.color), p.size && `Size ${p.size}`, p.quantity > 1 && `Qty ${p.quantity}`].filter(Boolean).join(" · ")}</p>}
                  <p className="mt-0.5 text-[14px] text-[#3E4152]">Estimated delivery by <b className="text-[#17181A]">{etaText}</b></p>
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white mt-3 px-4 py-4 pb-32">
            <h3 className="text-[13px] font-bold tracking-wide text-[#535766] mb-3 pb-3 border-b border-gray-100">PRICE DETAILS ({computedQuantity} Item{computedQuantity !== 1 ? "s" : ""})</h3>
            <PriceRows />
          </section>

          <div className="fixed bottom-0 inset-x-0 z-40 bg-white px-4 pt-3 shadow-[0_-4px_14px_rgba(0,0,0,0.06)]" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
            <button type="button" onClick={goToPayment} className={payBtnCls}>Continue to Payment</button>
          </div>
        </>
      ) : (
        <>
          <MHeader title="PAYMENT" step={3} onBack={() => setMStep("address")} />

          {/* Coupons */}
          <div className="px-4 pt-4">
            <p className="text-[16px] font-bold text-[#535766] mb-2">Coupons &amp; Offers</p>
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <button type="button" onClick={() => setMCouponOpen((v) => !v)} className="w-full flex items-center gap-3 text-left">
                <span className="w-10 h-10 rounded-full bg-linear-to-br from-amber-300 to-amber-500 flex items-center justify-center text-white font-bold shrink-0">₹</span>
                <span className="flex-1 min-w-0">
                  {discountsTotal > 0 ? (
                    <span className="block text-[15px] font-bold text-[#16A34A]">You saved {inr(discountsTotal)}</span>
                  ) : (
                    <span className="block text-[15px] font-bold text-[#17181A]">Apply Coupon</span>
                  )}
                  <span className="block text-[13px] text-[#5E605F] truncate">{couponCodes.length ? `Applied: ${couponCodes.join(", ")}` : "Have a coupon code? Apply it here"}</span>
                </span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#535766" strokeWidth="2" strokeLinecap="round" className={`transition ${mCouponOpen ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
              </button>
              {mCouponOpen && (
                <div className="mt-3">
                  <div className="flex gap-2">
                    <input
                      value={couponCode}
                      onChange={(e) => { setCouponCode(e.target.value); setCouponError(""); }}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                      placeholder="Enter coupon code"
                      className="flex-1 min-w-0 h-11 border border-gray-300 rounded-xl px-3 text-sm uppercase placeholder:normal-case focus:outline-none focus:border-sky-500"
                    />
                    <button type="button" onClick={applyCoupon} disabled={couponChecking} className="h-11 px-4 rounded-xl text-white text-sm font-bold bg-[#0284C7] disabled:opacity-50">
                      {couponChecking ? "…" : "Apply"}
                    </button>
                  </div>
                  {couponError && <p className="mt-1.5 text-xs text-red-500">{couponError}</p>}
                  {couponCodes.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {couponCodes.map((code) => (
                        <button key={code} type="button" onClick={() => { removePendingCoupon(code); setCouponCodes((prev) => prev.filter((x) => x !== code)); }} className="text-xs font-bold px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-[#0284C7]">
                          {code} ×
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Raphaaa Wallet */}
          {walletBalance > 0 && (
            <div className="px-4 pt-5">
              <p className="text-[16px] font-bold text-[#535766] mb-2">Raphaaa Wallet</p>
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={useWallet} disabled={orderProcessing || orderInitiated} onChange={(e) => setUseWallet(e.target.checked)} className="w-5 h-5 shrink-0 accent-[#0284C7]" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold">Use wallet balance</span>
                    <span className="block text-[13px] text-[#5E605F]">Balance: {inr2(walletBalance)}</span>
                  </span>
                  {useWallet && priced?.wallet?.applied > 0 && <span className="text-[15px] font-bold text-[#16A34A]">- {inr2(priced.wallet.applied)}</span>}
                </label>
                {walletCovers && (
                  <>
                    <p className="mt-3 text-[13px] text-[#5E605F]">Your wallet covers this order. There is nothing more to pay.</p>
                    <button type="button" onClick={handleCreateOrder} disabled={isContinueDisabled || !placeByWallet} className={`mt-3 ${payBtnCls}`}>{payLabel}</button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Recommended: COD */}
          {!walletCovers && <div className="px-4 pt-5">
            <p className="text-[16px] font-bold text-[#535766] mb-2">Recommended Payment Options</p>
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <button type="button" onClick={() => setPaymentMethod("cash_on_delivery")} className="w-full flex items-start gap-3 text-left">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#17181A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5"><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>
                <span className="flex-1">
                  <span className="block text-[16px] font-medium">Cash on Delivery (Cash/UPI)</span>
                  <span className="block mt-1 text-[13.5px] text-[#5E605F]">You can pay via Cash/UPI on delivery.</span>
                </span>
                <span className={`w-5 h-5 mt-1 rounded-full border-2 flex items-center justify-center shrink-0 ${paymentMethod === "cash_on_delivery" ? "border-[#0284C7]" : "border-gray-400"}`}>
                  {paymentMethod === "cash_on_delivery" && <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />}
                </span>
              </button>
              {paymentMethod === "cash_on_delivery" && (
                <button type="button" onClick={handleCreateOrder} disabled={isContinueDisabled} className={`mt-4 ${payBtnCls}`}>{payLabel}</button>
              )}
            </div>
          </div>}

          {/* Other: online via Razorpay */}
          {walletCovers ? <div className="h-28" /> : <div className="px-4 pt-5 pb-28">
            <p className="text-[16px] font-bold text-[#535766] mb-2">Other Payment Options</p>
            <div className="bg-white rounded-2xl shadow-sm divide-y divide-gray-100">
              {onlineOptions.map((o) => {
                const open = paymentMethod === "razorpay" && mOnlineKey === o.key;
                return (
                  <div key={o.key} className="px-4">
                    <button type="button" onClick={() => pickOnline(o.key)} className="w-full flex items-center gap-4 py-4 text-left">
                      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#17181A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={o.icon} /></svg>
                      <span className="flex-1 text-[16px]">{o.label}</span>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#535766" strokeWidth="2" strokeLinecap="round" className={`transition ${open ? "rotate-180" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                    {open && (
                      <div className="pb-4">
                        <p className="mb-3 text-[13px] text-[#5E605F]">You'll complete the payment securely on Razorpay.</p>
                        {razorpayOrderId ? (
                          <div className={payBtnCls}><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Opening payment…</div>
                        ) : (
                          <button type="button" onClick={handleCreateOrder} disabled={isContinueDisabled} className={payBtnCls}>{payLabel}</button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>}

          {/* Bottom price bar */}
          <button type="button" onClick={() => setMPriceSheet(true)} className="fixed bottom-0 inset-x-0 z-40 bg-white rounded-t-2xl px-5 pt-4 flex items-center gap-2 shadow-[0_-4px_14px_rgba(0,0,0,0.08)] text-left" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
            <span className="flex-1 text-[16px] font-bold">Price Details ({computedQuantity} item{computedQuantity !== 1 ? "s" : ""})</span>
            <span className="text-[15px] text-[#5E605F]">Total Amount: <b className="text-[#17181A] text-[17px]">{inr(displayTotal)}</b></span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#17181A" strokeWidth="2.2" strokeLinecap="round"><path d="M6 15l6-6 6 6" /></svg>
          </button>

          {mPriceSheet && (
            <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMPriceSheet(false)} />
              <div className="absolute inset-x-0 bottom-0 bg-white rounded-t-3xl px-5 pt-5" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
                <div className="flex items-center justify-between mb-4">
                  <p className="text-[16px] font-bold">Price Details ({computedQuantity} item{computedQuantity !== 1 ? "s" : ""})</p>
                  <button type="button" onClick={() => setMPriceSheet(false)} aria-label="Close" className="text-[26px] leading-none w-8 h-8">×</button>
                </div>
                <PriceRows />
              </div>
            </div>
          )}
        </>
      )}

      {orderProcessing && (
        <div className="fixed inset-0 z-[95] bg-white/70 flex items-center justify-center">
          <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Address picker sheet */}
      {mAddrSheet && (
        <div className="fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label="Select address">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMAddrSheet(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] flex flex-col bg-white rounded-t-3xl" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
              <p className="text-[16px] font-bold">Select Delivery Address</p>
              <button type="button" onClick={() => setMAddrSheet(false)} aria-label="Close" className="text-[26px] leading-none w-8 h-8">×</button>
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {(fullUser?.addresses || []).map((a, i) => {
                const on = selectedAddressIndex === i;
                return (
                  <button key={i} type="button" onClick={() => { handleAddressSelect(a, i); setMAddrSheet(false); }}
                    className={`w-full text-left rounded-2xl border p-3.5 flex gap-3 ${on ? "border-[#0284C7] bg-sky-50/60" : "border-gray-200"}`}>
                    <span className={`w-5 h-5 mt-0.5 rounded-full border-2 flex items-center justify-center shrink-0 ${on ? "border-[#0284C7]" : "border-gray-400"}`}>
                      {on && <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <b className="text-[15px]">{[a.firstName, a.lastName].filter(Boolean).join(" ") || fullUser?.name}</b>
                        <AddressTypeTag type={a.addressType || "Home"} />
                      </span>
                      <span className="block mt-1 text-[13.5px] text-[#5E605F]">{[a.address, a.landmark, a.city, a.state].filter(Boolean).join(", ")} {a.postalCode}</span>
                      {a.phone && <span className="block mt-1 text-[13px] text-[#5E605F]">Mobile: <b className="text-[#17181A]">{String(a.phone).replace(/^\+91/, "")}</b></span>}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="px-4 pt-2">
              <button type="button" onClick={() => { setMAddrSheet(false); setMAddPage(true); }} className="w-full h-12 rounded-xl border-2 border-[#0284C7] text-[15px] font-bold text-[#0284C7]">
                + Add New Address
              </button>
            </div>
          </div>
        </div>
      )}

      <AddAddressPage open={mAddPage} onClose={() => setMAddPage(false)} onSaved={() => setMAddPage(false)} />
    </div>
  );

  const stepQty = (product, delta) => {
    const key = itemKey(product);
    const maxStock = Number(stockByItem[key] ?? 0);
    const next = Number(product.quantity || 1) + delta;
    if (next < 1) return;
    if (maxStock > 0 && next > maxStock) {
      toast.error(`Only ${maxStock} left in stock`);
      return;
    }
    dispatch(
      updateCartItemQuantity({
        productId: product.productId,
        quantity: next,
        userId: user?._id,
        size: product.size,
        color: product.color,
      })
    );
  };

  const shown = quote || lastQuote.current;
  const totals = methodTotals.key === pricingKey ? methodTotals : {};
  const processing = pendingPay || orderProcessing || submitDisabled || orderInitiated || checkoutLoading || upi.status !== "idle";
  const closeModal = () => {
    if (notice) setNotice(null);
    else if (isModalOpen) setIsModalOpen(false);
    else if (confirmingExit) setConfirmingExit(false);
    else if (processing) return;
    else if (cart?.products?.length) setConfirmingExit(true);
    else onClose();
  };
  // Phone sign-ups have no email; older ones carry a made-up one (…@phone.raphaaa, …@otp.raphaaa.com).
  const email = [user?.email, fullUser?.email].find((e) => e && !/@(phone|otp)\.raphaaa(\.com)?$/i.test(e)) || "";
  const modalProps = () => {
    const coupon = Number(shown?.itemDiscountTotal || 0) + Number(shown?.cartDiscount || 0);
    const shipping = Math.max(0, Number(shown?.shipping || 0) - Number(shown?.shippingDiscount || 0));
    const zone = Number(shown?.zoneCharge || 0);
    const cod = paymentMethod === "cash_on_delivery" ? Number(shown?.codCharge || 0) : 0;
    return {
      items: cart?.products || [],
      user: { ...user, email, mobile: user?.mobile || fullUser?.mobile },
      busy: processing,
      loading: cartLoading,
      error: quoteError || (cart?.products?.length ? "" : cartError),
      onRetry: quoteError ? () => setQuoteAttempt((n) => n + 1) : undefined,
      trapFocus: !razorpayOrderId && upi.status !== "open",
      onClose: closeModal,
      confirmingExit,
      onStay: () => setConfirmingExit(false),
      onExit: onClose,
      onLogout: () => {
        localStorage.removeItem("userInfo");
        dispatch(logout());
        toast.success("Logged out");
      },
      summary: {
        itemKey,
        priceOf: (p) => resolveDisplayPrice(p, productMetaByItem[itemKey(p)] || {}),
        stockOf: (p) => stockByItem[itemKey(p)],
        quantity: computedQuantity,
        total: totals[paymentMethod] ?? shown?.totalAfterWallet ?? computedSubtotal,
        rows: [
          ["Total MRP", mrpTotal],
          mrpTotal > computedSubtotal && ["Discount on MRP", computedSubtotal - mrpTotal, true],
          coupon > 0 && ["Coupon discount", -coupon, true],
          shown && ["Shipping", shipping > 0 ? shipping : "Free", shipping === 0],
          zone > 0 && [zoneName ? `${zoneName} surcharge` : "Delivery surcharge", zone],
          cod > 0 && ["COD charges", cod],
          shown?.wallet?.applied > 0 && ["Wallet", -shown.wallet.applied, true],
        ].filter(Boolean),
        onStep: stepQty,
        onRemove: handleRemoveItem,
      },
      delivery: {
        loading: !fullUser,
        address: shippingAddress,
        meta: selAddr,
        addresses: fullUser?.addresses || [],
        selectedIndex: selectedAddressIndex,
        fallbackName: user?.name || fullUser?.name || "",
        email,
        phoneError,
        onSelect: handleAddressSelect,
        onAdd: () => setIsModalOpen(true),
        eta: mEta?.deliveryDate ? etaText : "",
        shippingFee: shown ? shipping + zone : null,
        note: orderNote,
        onNote: setOrderNote,
      },
      offers: {
        subtotal: displaySubtotal,
        applied: couponCodes,
        discount: coupon,
        code: couponCode,
        onCode: (value) => { setCouponCode(value); setCouponError(""); },
        error: couponError,
        checking: couponChecking,
        onSubmit: applyCoupon,
        onApply: (code) => {
          if (couponCodes.length >= 5) toast.error("You can apply up to 5 coupons.");
          else addPendingCoupon(code);
        },
        onRemove: (code) => { removePendingCoupon(code); setCouponCodes((prev) => prev.filter((c) => c !== code)); },
      },
      wallet: {
        balance: walletBalance,
        applied: Number(shown?.wallet?.applied || 0),
        on: useWallet,
        onToggle: setUseWallet,
      },
      payments: {
        walletCovers,
        onWallet: () => startPay("razorpay"),
        method: paymentMethod,
        onlineKey: payKey,
        confirming: upi.status === "confirming",
        totals,
        disabled: processing || cartLoading || !!quoteError,
        onOnline: (key) => startPay("razorpay", key),
        onCod: () => setPaymentMethod((m) => (m === "cash_on_delivery" ? "razorpay" : "cash_on_delivery")),
        onPlaceCod: () => startPay("cash_on_delivery"),
      },
    };
  };

  const dialogs = (
    <>
      {notice && (
        <div className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center" role="alertdialog" aria-modal="true" aria-labelledby="notice-title">
          <div className="absolute inset-0 bg-black/45" onClick={() => setNotice(null)} />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl px-6 pt-6 text-center shadow-2xl" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
            <div className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center ${notice.tone === "warn" ? "bg-amber-100 text-amber-600" : "bg-red-100 text-red-600"}`}>
              {notice.tone === "warn" ? (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5h.01" /></svg>
              ) : (
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              )}
            </div>
            <h3 id="notice-title" className="mt-4 text-[18px] font-bold text-[#17181A]">{notice.title}</h3>
            <p className="mt-2 text-[14px] leading-relaxed text-[#5E605F]">{notice.message}</p>
            <button type="button" onClick={() => setNotice(null)} className="mt-6 w-full h-12 rounded-xl text-white text-[15px] font-bold bg-linear-to-r from-[#0284C7] to-[#4F46E5] shadow-md shadow-sky-200">
              {notice.title === "Payment Cancelled" || notice.title === "Payment Failed" ? "Try Again" : "OK"}
            </button>
          </div>
        </div>
      )}
      {razorpayOrderId && (
        <div hidden>
          <RazorpayButton
            amount={amount} currency={currency}
            name={`${shippingAddress.firstName} ${shippingAddress.lastName}`}
            email={asModal ? email : user?.email} contact={shippingAddress.phone}
            orderId={razorpayOrderId} keyId={razorpayKeyId}
            method={asModal ? payKey : undefined}
            onSuccess={handleRazorpaySuccess} onError={handleRazorpayError}
            autoOpen
          />
        </div>
      )}

      {upi.status === "open" && (
        <div hidden>
          <RazorpayButton
            amount={upi.amount / 100}
            name={`${shippingAddress.firstName} ${shippingAddress.lastName}`}
            email={email} contact={shippingAddress.phone}
            orderId={upi.razorpayOrderId} keyId={upi.key}
            method="upi"
            // Otherwise the QR starts blurred on tablets, behind a "Refresh QR" button.
            theme={{ hide_topbar: true }}
            onSuccess={upi.confirm}
            onError={(err) => {
              upi.dismiss();
              if (err?.reason !== "user_cancelled") alert(`${err?.description || "The payment didn't go through"}. No money was deducted — if it was, it will be refunded automatically.`, "Payment Failed");
            }}
            autoOpen
          />
        </div>
      )}

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <AddressForm />
      </Modal>
    </>
  );

  return asModal ? <CheckoutModal {...modalProps()}>{dialogs}</CheckoutModal> : <>{mobileView}{dialogs}</>;
};

export default Checkout;
