import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { clearCart, removeFromCart, updateCartItemQuantity } from "../../redux/slices/cartSlice";
import axios from "axios";
import { v4 as uuidv4 } from "uuid";

import { buildOrderAttribution } from "../../utils/attribution";
import AddressForm from "./AddressForm";
import { FaArrowLeft } from "react-icons/fa";
import { HiX } from "react-icons/hi";
import { getOrderGstSummary } from "../../utils/gst";
import {
  getPendingCoupons,
  clearPendingCoupons,
  removePendingCoupon,
} from "../../utils/pendingCoupons";



// Raphaaa design tokens (from the Checkout Redesign reference)
const RC = {
  navy: "#101736",
  accent: "#3D5BFF",
  border: "#D9DCE6",
  border2: "#E8EAF1",
  border3: "#DFE3EE",
  muted: "#5D6275",
  text2: "#3C4157",
  green: "#0F7A3D",
  greenD: "#0B5E2F",
  greenBg: "#E3F3E9",
  orange: "#A34700",
  pageBg: "#E8ECF8",
  cardBg2: "#FBFBFD",
};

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

const CheckoutProgress = ({ currentStep = 2, compact = false }) => {
  const steps = [
    { id: 1, label: "Bag" },
    { id: 2, label: "Details & payment" },
    { id: 3, label: "Confirmation" },
  ];
  const fs = compact ? 13 : 16;
  const padY = compact ? "8px" : "16px";

  return (
    <nav
      aria-label="Checkout steps"
      className="flex items-center gap-1"
      style={{ background: "#FFFFFF", borderRadius: 999, padding: compact ? 5 : 10, fontWeight: 600, fontSize: fs }}
    >
      {steps.map((s) => {
        const done = s.id < currentStep;
        const active = s.id === currentStep;
        return (
          <span
            key={s.id}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-1.5 whitespace-nowrap"
            style={{
              padding: active ? `${padY} ${compact ? 14 : 32}px` : `${padY} ${compact ? 12 : 28}px`,
              borderRadius: 999,
              background: active ? RC.navy : "transparent",
              color: active ? "#FFFFFF" : done ? RC.green : RC.muted,
            }}
          >
            {done && (
              <svg width={compact ? 14 : 22} height={compact ? 14 : 22} viewBox="0 0 24 24" fill="none" stroke={RC.green} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12l5 5L20 7" />
              </svg>
            )}
            {s.label}
          </span>
        );
      })}
    </nav>
  );
};


const Checkout = () => {
  const formatColor = (value) => {
    const c = String(value || "").trim();
    if (!c) return "";
    return /^#(?:[0-9a-fA-F]{3}){1,2}$/.test(c) ? "Selected Color" : c;
  };
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [guestMode] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const {
    cart,
    loading: cartLoading,
    error: cartError,
  } = useSelector((state) => state.cart);
  const {  similarProducts } = useSelector(
    (state) => state.products
  );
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
  const [displayCount, setDisplayCount] = useState(4);
  const [addressesOpen, setAddressesOpen] = useState(false);
  const [featuredCollab, setFeaturedCollab] = useState(null);
  const [showPriceDetails, setShowPriceDetails] = useState(true);
  const [stockByItem, setStockByItem] = useState({});
  const [qtyModeByItem, setQtyModeByItem] = useState({});
  const [customQtyByItem, setCustomQtyByItem] = useState({});
  const [productMetaByItem, setProductMetaByItem] = useState({});

  // Phase 4: promos + wallet

  const currentStep = razorpayOrderId ? 3 : 2;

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

  // Informational only — prices (and shipping/zone fees) are GST-inclusive,
  // so this doesn't change the total. Freight is taxed at the goods' blended rate.
  const gstSummary = getOrderGstSummary(
    cart?.products || [],
    (p) => resolveDisplayPrice(p, productMetaByItem[itemKey(p)] || {}),
    0 // Assuming fees are added later or handled within quote
  );

  const [couponCode, setCouponCode] = useState("");
  const [couponCodes, setCouponCodes] = useState(() => getPendingCoupons());
  const [couponError, setCouponError] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [walletRedeem, setWalletRedeem] = useState(0);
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
  const quoteRequestIdRef = useRef(0);
  const [quotedInputs, setQuotedInputs] = useState("");
  const quoteInputs = JSON.stringify([cart?.products, paymentMethod, couponCodes, walletRedeem, shippingAddress]);
  const quoteIsCurrent = !!quote && quotedInputs === quoteInputs;

  const displaySubtotal  = Number(quote?.subtotal    ?? computedSubtotal);
  const freeThreshold    = Number(quote?.freeShippingThreshold ?? 999);
  const displayShipping  = Number(quote?.shipping    ?? (computedSubtotal >= freeThreshold ? 0 : 99));
  const shippingDiscount = Number(quote?.shippingDiscount ?? 0);
  const netShipping      = Math.max(0, displayShipping - shippingDiscount);

  const displayTotal     = Number(quote?.totalAfterWallet ?? (computedSubtotal + netShipping));
  const isFirstOrder     = quote?.isNewUser === true;
  const zoneCharge       = Number(quote?.zoneCharge ?? 0);
  const zoneName         = quote?.zoneName || null;

  // Mobile price breakdown helpers
  const feesTotal      = netShipping;
  const discountsTotal = Number(quote?.itemDiscountTotal || 0) + Number(quote?.cartDiscount || 0);
  const savingsTotal   = discountsTotal;

  useEffect(() => {
    const fetchCollab = async () => {
      try {
        const { data } = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/collabs`);
        if (Array.isArray(data) && data.length > 0) setFeaturedCollab(data[0]);
      } catch (err) {
        console.error("Failed to load feature collab", err);
      }
    };
    fetchCollab();
  }, []);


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
    setQuoteLoading(true);

    const run = async () => {
      setQuoteLoading(true);
      try {
        const pm = paymentMethod === "cash_on_delivery" ? "cash_on_delivery" : "Razorpay";
        const { data } = await axios.post(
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
            paymentMethod: pm,
            couponCodes,
            walletRedeem,
            shippingAddress: shippingAddress.postalCode ? shippingAddress : undefined,
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        // Discard this response if a newer quote request has since been fired.
        if (requestId !== quoteRequestIdRef.current) return;
        setQuote(data?.quote || null);
        setQuotedInputs(quoteInputs);
      } catch (err) {
        if (requestId !== quoteRequestIdRef.current) return;
        console.error("Quote failed:", err);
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
    user?.token,
  ]);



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

  const handleQtySelect = async (product, value) => {
    const key = itemKey(product);
    const maxStock = Number(stockByItem[key] ?? 0);
    if (value === "more") {
      setQtyModeByItem((prev) => ({ ...prev, [key]: "more" }));
      setCustomQtyByItem((prev) => ({ ...prev, [key]: String(product.quantity || "") }));
      return;
    }

    const nextQty = Number(value);
    if (!Number.isFinite(nextQty) || nextQty < 1) return;
    if (maxStock > 0 && nextQty > maxStock) {
      toast.error(`Only ${maxStock} left in stock`);
      return;
    }

    setQtyModeByItem((prev) => ({ ...prev, [key]: "preset" }));
    await dispatch(
      updateCartItemQuantity({
        productId: product.productId,
        quantity: nextQty,
        userId: user?._id,
        size: product.size,
        color: product.color,
      })
    );
  };

  const applyCustomQty = async (product) => {
    const key = itemKey(product);
    const maxStock = Number(stockByItem[key] ?? 0);
    const value = Number(customQtyByItem[key] || 0);
    if (!Number.isFinite(value) || value < 1) {
      toast.error("Enter a valid quantity");
      return;
    }
    if (maxStock > 0 && value > maxStock) {
      toast.error(`Only ${maxStock} available in stock`);
      return;
    }

    await dispatch(
      updateCartItemQuantity({
        productId: product.productId,
        quantity: value,
        userId: user?._id,
        size: product.size,
        color: product.color,
      })
    );
    setQtyModeByItem((prev) => ({ ...prev, [key]: "preset" }));
  };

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
      if (data?.valid) {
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

    if (cart && cart.products.length > 0) {
      setOrderProcessing(true);
      setSubmitDisabled(true);
      setOrderInitiated(true);

      const shipping = {
        firstName:  shippingAddress.firstName,
        lastName:   shippingAddress.lastName,
        address:    shippingAddress.address,
        city:       shippingAddress.city,
        postalCode: shippingAddress.postalCode,
        country:    shippingAddress.country,
        phone:      shippingAddress.phone,
      };

      const orderData = {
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
        shippingAddress: shipping,
        paymentMethod,
        totalPrice:    displayTotal,
        couponCodes,
        walletRedeem,
        orderNote:     orderNote.trim() || undefined,
        idempotencyKey: uuidv4(),
        trackingInfo: buildOrderAttribution({
          customerName: user?.name || fullUser?.name || "",
          customerEmail: user?.email || fullUser?.email || "",
          customerPhone: shippingAddress.phone || "",
        }),
      };

      try {
        if (paymentMethod === "cash_on_delivery") {
          const result = await dispatch(createCODOrder(orderData));
          if (result.type === "checkout/createCODOrder/fulfilled") {
            dispatch(clearCart());
            dispatch(clearCheckout());
            clearPendingCoupons();
            setOrderInitiated(false);
            navigate("/order-confirmation", {
              state: { order: result.payload, paymentMethod: "cash_on_delivery" },
            });
          } else {
            console.error("[ERROR] COD Order Creation Failed:", result.error);
            alert(result.payload || result.error?.message || "Failed to create COD order. Please try again.");
            setOrderInitiated(false);
            setOrderProcessing(false);
          }
        } else {
          const result = await dispatch(createRazorpayOrder(orderData));
          if (result.type === "checkout/createRazorpayOrder/fulfilled") {
            if (Number(result.payload.amount) !== Number(displayTotal)) {
              alert(`A pending order (${result.payload.orderId}) exists with a different amount (₹${result.payload.amount}). Please complete or cancel it.`);
              dispatch(clearCheckout());
              setOrderInitiated(false);
              navigate("/order-confirmation", { state: { orderId: result.payload.orderId } });
            } else {
              setOrderProcessing(false);
            }
          } else {
            console.error("[ERROR] Razorpay Order Creation Failed:", result.error);
            alert(result.payload || result.error?.message || "Failed to create Razorpay order. Please try again.");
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
        dispatch(clearCart());
        dispatch(clearCheckout());
        clearPendingCoupons();
        setOrderInitiated(false);
        navigate("/order-confirmation", {
          state: { order: result.payload.order, paymentMethod: "razorpay" },
        });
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
      alert(`Payment failed: ${description}. Please try again.`);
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

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-500 font-medium">Loading your cart…</p>
      </div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-red-100 shadow-sm p-6 max-w-sm w-full text-center">
        <p className="text-red-600 font-semibold mb-4">Something went wrong: {error}</p>
        <button onClick={() => navigate("/")} className="px-5 py-2.5 bg-sky-600 text-white text-sm font-semibold rounded-xl hover:bg-sky-700 transition">
          Go Home
        </button>
      </div>
    </div>
  );

  if (!orderProcessing && (!cart || !cart.products || cart.products.length === 0)) return (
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

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Ready to checkout?</h2>
          <p className="text-gray-500 text-sm">Sign in for a faster experience, or continue as a guest.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-4 w-full max-w-sm">
          <button
            onClick={() => navigate("/login?redirect=%2Fcheckout")}
            className="flex-1 px-6 py-3 bg-sky-600 text-white font-semibold rounded-xl hover:bg-sky-700 transition shadow-sm"
          >
            Sign In
          </button>
        </div>
      </div>
    );
  }

  const deliveryDate = new Date();
  deliveryDate.setDate(deliveryDate.getDate() + (paymentMethod === "cash_on_delivery" ? 5 : 4));
  const deliveryStr = deliveryDate.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

  const isContinueDisabled =
    loading || orderProcessing || !!phoneError || submitDisabled || orderInitiated || quoteLoading || !quoteIsCurrent;

  const hasAddress = !!shippingAddress.address;
  const addressCount = fullUser?.addresses?.length || 0;

  const dotStyle = (on) => ({
    width: 20, height: 20, borderRadius: 10,
    border: `2px solid ${on ? RC.navy : "#A9AEBF"}`,
    boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  });
  const innerDotStyle = (on) => ({ width: 10, height: 10, borderRadius: 5, background: on ? RC.navy : "transparent" });

  const paymentOptions = [
    { value: "razorpay", label: "Pay online", sub: "UPI, cards, net banking or wallets", tag: "RECOMMENDED" },
    { value: "cash_on_delivery", label: "Cash on delivery", sub: "Pay when your order arrives", tag: "" },
  ];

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

  return (
    <>
      <div className="min-h-screen bg-[#E8ECF8] text-[#111111]" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>

        {/* Mobile sticky header */}
        <div className="lg:hidden sticky top-0 z-30 bg-white">
          <div className="grid grid-cols-[44px_1fr_44px] items-center px-4 pt-2.5">
            <button onClick={() => navigate(-1)} aria-label="Back to bag" className="w-11 h-11 flex items-center justify-center">
              <FaArrowLeft size={18} className="text-[#101736]" />
            </button>
            <span className="text-center font-bold text-[20px] tracking-[0.02em] text-[#101736]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              RAPHAAA
            </span>
            <span />
          </div>
          <div className="flex justify-center px-4 py-3.5">
            <CheckoutProgress currentStep={currentStep} compact />
          </div>
        </div>

        {/* Desktop header */}
        <header className="hidden lg:grid max-w-[1240px] mx-auto px-7 py-5 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
          <a
            href="/"
            onClick={(e) => { e.preventDefault(); navigate("/"); }}
            className="font-bold text-[26px] tracking-[0.02em] text-[#101736] no-underline"
            style={{ fontFamily: "'Space Grotesk', sans-serif" }}
          >
            RAPHAAA
          </a>
          <div className="justify-self-center"><CheckoutProgress currentStep={currentStep} /></div>
          <div aria-hidden="true" />
        </header>

        <div className="max-w-[1240px] mx-auto px-4 lg:px-7 pb-28 lg:pb-16 pt-1 lg:pt-2 flex flex-col gap-10 lg:gap-12">
          <div className="flex flex-wrap gap-4 lg:gap-6 items-start">

            {/* MAIN */}
            <main className="flex-[999_1_600px] min-w-0 bg-white rounded-[22px] lg:rounded-[24px] px-4 lg:px-9 pt-1 lg:pt-3 pb-2 lg:pb-7 box-border">

              {/* Contact */}
              <section className="flex flex-wrap gap-4 lg:gap-8 py-5 lg:py-[26px]">
                <div className="flex-[1_1_190px] max-w-[230px] flex flex-col gap-1.5">
                  <span className="text-[11px] lg:text-[12px] font-bold tracking-[0.08em] text-[#5D6275]">STEP 01</span>
                  <h2 className="m-0 text-[18px] lg:text-[21px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Contact</h2>
                  <p className="m-0 text-[13px] leading-relaxed text-[#5D6275]">Order updates go to this email.</p>
                </div>
                <div className="flex-[999_1_340px] min-w-0 flex flex-col gap-2">
                  <label htmlFor="email" className="text-[13px] font-semibold text-[#3C4157]">Email</label>
                  <div className="flex items-center gap-2.5 h-[50px] lg:h-[52px] border border-[#D9DCE6] rounded-[14px] px-4 bg-[#F7F8FB]">
                    <input id="email" readOnly value={user?.email || ""} className="flex-1 border-none bg-transparent text-[15px] text-[#111] outline-none min-w-0" />
                    <span className="flex items-center gap-1 text-[12px] font-semibold text-[#0B5E2F] bg-[#E3F3E9] px-2.5 py-1 rounded-full shrink-0">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#0B5E2F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
                      Verified
                    </span>
                  </div>
                </div>
              </section>

              {/* Delivery */}
              <section className="flex flex-wrap gap-4 lg:gap-8 py-5 lg:py-[26px] border-t border-[#E8EAF1]">
                <div className="flex-[1_1_190px] max-w-[230px] flex flex-col gap-1.5">
                  <span className="text-[11px] lg:text-[12px] font-bold tracking-[0.08em] text-[#5D6275]">STEP 02</span>
                  <h2 className="m-0 text-[18px] lg:text-[21px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Delivery</h2>
                  <p className="m-0 text-[13px] leading-relaxed text-[#5D6275]">Free shipping on this order.</p>
                </div>
                <div className="flex-[999_1_340px] min-w-0 flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (addressCount > 1) setAddressesOpen((v) => !v);
                        else if (!hasAddress) setIsModalOpen(true);
                      }}
                      aria-pressed={hasAddress}
                      className="flex items-start gap-3 w-full p-4 rounded-2xl box-border text-left transition"
                      style={{ background: hasAddress ? "#F3F5FF" : "#FFFFFF", border: `1.5px solid ${hasAddress ? RC.navy : RC.border}` }}
                    >
                      <span style={dotStyle(hasAddress)} className="mt-0.5"><span style={innerDotStyle(hasAddress)} /></span>
                      {hasAddress ? (
                        <span className="flex flex-col gap-1 text-left text-[14px] leading-relaxed text-[#3C4157]">
                          <span className="flex items-center gap-2 font-semibold text-[#111]">
                            {`${shippingAddress.firstName} ${shippingAddress.lastName}`.trim() || fullUser?.name || "—"}
                            <span className="text-[11px] font-bold bg-[#EEF0F6] text-[#3C4157] px-2 py-0.5 rounded-full">HOME</span>
                          </span>
                          <span>{shippingAddress.address}, {shippingAddress.city}, {shippingAddress.country} – {shippingAddress.postalCode}</span>
                          <span>{shippingAddress.phone}</span>
                        </span>
                      ) : (
                        <span className="text-[14px] font-semibold text-[#5D6275]">No address selected yet</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(true)}
                      className="flex flex-col items-center justify-center gap-2 w-full min-h-[110px] p-4 rounded-2xl box-border bg-white"
                      style={{ border: `1.5px dashed ${RC.border}` }}
                    >
                      <span className="w-9 h-9 rounded-full bg-[#EEF0F6] flex items-center justify-center">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#101736" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                      </span>
                      <span className="text-[14px] font-semibold text-[#111]">New address</span>
                    </button>
                  </div>

                  {addressesOpen && addressCount > 1 && (
                    <div className="border border-[#E8EAF1] rounded-2xl overflow-hidden">
                      {fullUser.addresses.map((addr, index) => (
                        <div
                          key={index}
                          onClick={() => { handleAddressSelect(addr, index); setAddressesOpen(false); }}
                          className={`px-4 py-3 border-t first:border-t-0 border-[#E8EAF1] cursor-pointer text-sm ${
                            selectedAddressIndex === index ? "bg-[#F3F5FF]" : "hover:bg-[#FBFBFD]"
                          }`}
                        >
                          <p className="font-semibold text-[#111]">{[addr.firstName, addr.lastName].filter(Boolean).join(" ") || fullUser?.name}</p>
                          <p className="text-[#5D6275] text-xs mt-0.5">{addr.address}, {addr.city} {addr.postalCode}</p>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => { setAddressesOpen(false); setIsModalOpen(true); }}
                        className="w-full px-4 py-3 border-t border-[#E8EAF1] text-sm font-semibold text-[#101736]"
                      >
                        + Add new address
                      </button>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 text-[14px] text-[#0B5E2F]">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0B5E2F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="1.6" /><circle cx="17" cy="18" r="1.6" />
                    </svg>
                    <span>Arrives <b>{deliveryStr}</b></span>
                  </div>
                </div>
              </section>

              {/* Payment */}
              <section className="flex flex-wrap gap-4 lg:gap-8 py-5 lg:py-[26px] border-t border-[#E8EAF1]">
                <div className="flex-[1_1_190px] max-w-[230px] flex flex-col gap-1.5">
                  <span className="text-[11px] lg:text-[12px] font-bold tracking-[0.08em] text-[#5D6275]">STEP 03</span>
                  <h2 className="m-0 text-[18px] lg:text-[21px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Payment</h2>
                  <p className="m-0 text-[13px] leading-relaxed text-[#5D6275]">Choose how you'd like to pay.</p>
                </div>
                <div className="flex-[999_1_340px] min-w-0 grid grid-cols-2 gap-3">
                  {paymentOptions.map((opt) => {
                    const on = paymentMethod === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPaymentMethod(opt.value)}
                        aria-pressed={on}
                        className="flex flex-col items-start gap-2 w-full min-h-[112px] lg:min-h-[120px] p-3.5 lg:p-4 rounded-2xl box-border text-left"
                        style={{ background: on ? "#F3F5FF" : "#FFFFFF", border: `1.5px solid ${on ? RC.navy : RC.border}` }}
                      >
                        <span className="flex items-center justify-between w-full">
                          <span style={dotStyle(on)}><span style={innerDotStyle(on)} /></span>
                          {opt.tag && <span className="text-[11px] font-bold tracking-wide text-[#0B5E2F]">{opt.tag}</span>}
                        </span>
                        <span className="text-[15px] lg:text-[16px] font-semibold text-[#111]">{opt.label}</span>
                        <span className="text-[12px] lg:text-[13px] leading-relaxed text-[#5D6275]">{opt.sub}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Order note */}
              <section className="py-5 lg:py-[26px] border-t border-[#E8EAF1]">
                <h2 className="m-0 mb-2 text-[16px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                  Order note <span className="text-[#5D6275] font-normal text-xs">(optional)</span>
                </h2>
                <textarea
                  rows={2}
                  placeholder="E.g. Please leave at the door, gift wrap requested…"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  maxLength={300}
                  className="w-full px-3.5 py-2.5 text-sm border border-[#D9DCE6] bg-[#F7F8FB] focus:bg-white rounded-xl focus:outline-none resize-none transition"
                />
                <p className="text-[10px] text-[#5D6275] mt-1 text-right">{orderNote.length}/300</p>
              </section>

              {orderProcessing && (
                <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <p className="text-xs text-amber-700 font-semibold flex items-center gap-1.5">
                    <span className="w-3 h-3 border-2 border-amber-400 border-t-amber-600 rounded-full animate-spin shrink-0" />
                    Processing your order… please wait.
                  </p>
                </div>
              )}
              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl">
                  <p className="text-xs text-red-700 font-semibold">⚠ {error}</p>
                </div>
              )}
            </main>

            {/* SIDEBAR */}
            <aside className="flex-[1_1_360px] max-w-full lg:max-w-[420px] w-full min-w-0 bg-[#FBFBFD] text-[#111111] border border-[#DFE3EE] rounded-[22px] lg:rounded-[24px] p-5 lg:p-7 flex flex-col gap-4 lg:gap-5 box-border">
              <div className="flex justify-between items-baseline">
                <h2 className="m-0 text-[18px] lg:text-[21px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Your order</h2>
                <span className="text-[13px] text-[#5D6275]">{computedQuantity} item{computedQuantity !== 1 ? "s" : ""}</span>
              </div>

              <div className="flex flex-col gap-3 max-h-[340px] overflow-y-auto pr-1">
                {cart?.products?.map((product, index) => {
                  const key = itemKey(product);
                  const maxStock = Number(stockByItem[key] ?? 0);
                  const qty = Number(product.quantity || 1);
                  const price = resolveDisplayPrice(product, productMetaByItem[key] || {});
                  return (
                    <div key={index} className="flex gap-3.5 bg-white border border-[#E8EAF1] rounded-2xl p-3 relative">
                      <img src={product.image} alt={product.name} className="w-[76px] lg:w-[88px] h-[96px] lg:h-[110px] object-cover rounded-[10px] shrink-0 bg-[#EEF0F6]" />
                      <div className="flex-1 flex flex-col gap-1 min-w-0">
                        <span className="text-[14px] lg:text-[15px] font-semibold leading-tight line-clamp-2">{product.name}</span>
                        <span className="text-[12px] lg:text-[13px] text-[#5D6275]">
                          {product.color && formatColor(product.color)}
                          {product.color && product.size && " · "}
                          {product.size && `Size ${product.size}`}
                        </span>
                        {maxStock > 0 && maxStock <= 3 && (
                          <span className="text-[11px] lg:text-[12px] font-semibold text-[#A34700]">Only {maxStock} left</span>
                        )}
                        <div className="flex items-center justify-between mt-auto pt-1">
                          <div className="flex items-center border border-[#D9DCE6] rounded-full h-[32px] lg:h-[34px]">
                            <button type="button" aria-label="Decrease quantity" onClick={() => stepQty(product, -1)} className="w-8 h-8 border-none bg-transparent text-[#111] text-[16px]">−</button>
                            <span className="w-6 text-center text-[13px] lg:text-[14px] font-semibold">{qty}</span>
                            <button type="button" aria-label="Increase quantity" onClick={() => stepQty(product, 1)} className="w-8 h-8 border-none bg-transparent text-[#111] text-[16px]">+</button>
                          </div>
                          <span className="text-[15px] lg:text-[17px] font-semibold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                            ₹{Math.round(price * qty).toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(product)}
                        aria-label="Remove item"
                        className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center rounded-full text-[#A9AEBF] hover:text-red-500 hover:bg-red-50 transition"
                      >
                        <HiX className="text-xs" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Coupon */}
              <div className="flex gap-2">
                <label htmlFor="coupon" className="sr-only">Coupon code</label>
                <input
                  id="coupon"
                  value={couponCode}
                  onChange={(e) => { setCouponCode(e.target.value); setCouponError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyCoupon(); } }}
                  placeholder="Coupon code"
                  className="flex-1 min-w-0 h-[44px] lg:h-[46px] box-border border border-[#D9DCE6] rounded-xl px-3.5 text-sm bg-white uppercase placeholder:normal-case focus:outline-none"
                />
                <button
                  type="button"
                  onClick={applyCoupon}
                  disabled={couponChecking}
                  className="h-[44px] lg:h-[46px] px-4 lg:px-[18px] rounded-xl border-none text-white text-sm font-semibold disabled:opacity-50"
                  style={{ background: RC.navy }}
                >
                  {couponChecking ? "…" : "Apply"}
                </button>
              </div>
              {couponError && <p className="text-xs font-medium text-red-500">{couponError}</p>}
              {couponCodes.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {couponCodes.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => { removePendingCoupon(c); setCouponCodes((prev) => prev.filter((x) => x !== c)); }}
                      className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F3F5FF] border border-[#D9DCE6] text-[#101736]"
                    >
                      {c} ×
                    </button>
                  ))}
                </div>
              )}
              {Array.isArray(quote?.appliedOffers) && quote.appliedOffers.length > 0 && (
                <div className="text-xs text-[#0B5E2F] bg-[#E3F3E9] border border-[#BFE3CC] rounded-xl p-3">
                  <div className="font-bold uppercase tracking-wide mb-1">Applied offers</div>
                  <div className="flex flex-wrap gap-2">
                    {quote.appliedOffers.map((o) => (
                      <span key={o.offerId} className="px-2 py-0.5 rounded-full bg-white/70 border border-[#BFE3CC]">{o.title}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Totals */}
              <div className="flex flex-col gap-2.5 text-[14px] text-[#5D6275] border-t border-[#E8EAF1] pt-4">
                <div className="flex justify-between"><span>Subtotal</span><span className="text-[#111]">₹{displaySubtotal.toLocaleString("en-IN")}</span></div>
                <div className="flex justify-between">
                  <span>Shipping</span>
                  {netShipping === 0 ? (
                    <span className="text-[#0F7A3D] font-semibold">Free</span>
                  ) : (
                    <span className="text-[#111]">₹{netShipping.toLocaleString("en-IN")}</span>
                  )}
                </div>
                {zoneCharge > 0 && (
                  <div className="flex justify-between">
                    <span>{zoneName ? `${zoneName} surcharge (included)` : "Delivery surcharge"}</span>
                    <span className="text-[#111]">₹{zoneCharge.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {paymentMethod === "cash_on_delivery" && (
                  <div className="flex justify-between"><span>COD charges (included)</span><span className="text-[#111]">₹{Number(quote?.codCharge || 0)}</span></div>
                )}
                <div className="flex justify-between"><span>GST (included)</span><span className="text-[#111]">₹{gstSummary.gstAmount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span></div>
                {discountsTotal > 0 && (
                  <div className="flex justify-between"><span>Discounts</span><span className="text-[#0F7A3D] font-semibold">−₹{discountsTotal.toLocaleString("en-IN")}</span></div>
                )}
                {quote?.wallet?.applied > 0 && (
                  <div className="flex justify-between"><span>Wallet</span><span className="text-[#0F7A3D] font-semibold">−₹{Number(quote.wallet.applied).toLocaleString("en-IN")}</span></div>
                )}
                <div className="flex justify-between items-baseline text-[#111] mt-1">
                  <span className="font-semibold text-[15px]">Total</span>
                  <span className="text-[28px] lg:text-[32px] font-bold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
                    ₹{displayTotal.toLocaleString("en-IN")}
                  </span>
                </div>
                {netShipping > 0 && displaySubtotal < 999 && (
                  <p className="text-[11px] text-center text-[#A34700] bg-[#FBEFE4] border border-[#F0DCC2] rounded-lg px-3 py-2">
                    Add ₹{(999 - displaySubtotal).toLocaleString("en-IN")} more for <strong>FREE shipping</strong>
                  </p>
                )}
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl">
                  <p className="text-xs text-red-700 font-semibold">⚠ {error}</p>
                </div>
              )}

              {!razorpayOrderId ? (
                <button
                  type="button"
                  onClick={handleCreateOrder}
                  disabled={isContinueDisabled}
                  className="h-[54px] lg:h-[58px] border-none rounded-2xl text-white text-[16px] lg:text-[17px] font-semibold flex items-center justify-center gap-2.5 disabled:opacity-50"
                  style={{ background: isContinueDisabled ? "#A9AEBF" : RC.accent }}
                >
                  {loading || orderProcessing ? (
                    <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Processing…</>
                  ) : paymentMethod === "cash_on_delivery" ? "Place order" : `Pay ₹${displayTotal.toLocaleString("en-IN")}`}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </button>
              ) : (
                <div className="bg-white rounded-2xl border border-[#D9DCE6] p-4">
                  <h3 className="text-sm font-bold mb-3 uppercase tracking-wide text-[#101736]">Complete Payment</h3>
                  <RazorpayButton
                    amount={amount} currency={currency}
                    name={`${shippingAddress.firstName} ${shippingAddress.lastName}`}
                    email={user?.email} contact={shippingAddress.phone}
                    orderId={razorpayOrderId || orderId} keyId={razorpayKeyId}
                    onSuccess={handleRazorpaySuccess} onError={handleRazorpayError}
                  />
                </div>
              )}
            </aside>
          </div>

          {/* Complete the look */}
          {similarProducts.length > 0 && (
            <section className="flex flex-col gap-4 lg:gap-[18px]">
              <div className="flex justify-between items-baseline">
                <h2 className="m-0 text-[20px] lg:text-[24px] font-semibold text-[#101736]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Complete the look</h2>
                <a href="/collections/all" className="text-[13px] lg:text-[14px] font-semibold no-underline text-[#101736]">View all</a>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3.5 lg:gap-5">
                {similarProducts.slice(0, displayCount).map((product) => (
                  <div key={product._id} className="bg-white rounded-[16px] lg:rounded-[18px] p-2.5 flex flex-col gap-2.5 lg:gap-3">
                    <img
                      src={product.images?.[0]?.url || "/no-image.png"}
                      alt={product.name}
                      onClick={() => navigate(`/product/${product.name.toLowerCase().replace(/\s+/g, "-")}`)}
                      className="w-full aspect-[4/5] object-cover rounded-xl bg-[#EEF0F6] cursor-pointer"
                    />
                    <div className="flex items-center justify-between gap-2 px-1 pb-1">
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <a href={`/product/${product.name.toLowerCase().replace(/\s+/g, "-")}`} className="text-[13px] lg:text-[14px] font-medium text-[#111] no-underline truncate">
                          {product.name}
                        </a>
                        <span className="text-[14px] lg:text-[15px] font-bold">₹{Math.floor(product.discountPrice || product.price).toLocaleString("en-IN")}</span>
                      </div>
                      <button
                        aria-label="Add to bag"
                        onClick={() => navigate(`/product/${product.name.toLowerCase().replace(/\s+/g, "-")}`)}
                        className="w-9 h-9 lg:w-10 lg:h-10 shrink-0 rounded-full border-[1.5px] border-[#101736] bg-white flex items-center justify-center"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#101736" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {similarProducts.length > displayCount && (
                <button onClick={() => setDisplayCount((p) => p + 4)} className="self-center mt-1 text-xs font-semibold text-[#101736] border border-[#D9DCE6] rounded-xl px-4 py-2">
                  Load more
                </button>
              )}
            </section>
          )}
        </div>

        {/* Mobile fixed footer */}
        {!razorpayOrderId && (
          <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#DFE3EE] px-4 py-3 flex items-center gap-3.5 z-40" style={{ boxShadow: "0 -6px 20px rgba(16,23,54,0.06)" }}>
            <div className="flex flex-col gap-0.5">
              <span className="text-[20px] font-bold" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>₹{displayTotal.toLocaleString("en-IN")}</span>
              <span className="text-[12px] text-[#5D6275]">Incl. GST</span>
            </div>
            <button
              type="button"
              onClick={handleCreateOrder}
              disabled={isContinueDisabled}
              className="flex-1 h-[54px] border-none rounded-2xl text-white text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              style={{ background: isContinueDisabled ? "#A9AEBF" : RC.accent }}
            >
              {loading || orderProcessing ? "Processing…" : paymentMethod === "cash_on_delivery" ? "Place order" : `Pay ₹${displayTotal.toLocaleString("en-IN")}`}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)}>
        <AddressForm />
      </Modal>
    </>
  );
};

export default Checkout;
