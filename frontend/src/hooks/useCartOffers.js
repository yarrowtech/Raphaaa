import { useEffect, useState } from "react";
import axios from "axios";

const API = import.meta.env.VITE_BACKEND_URL;

/* What a coupon would take off this subtotal (0 when it doesn't qualify). */
export const offerSaving = (offer, subtotal) => {
  if (!subtotal || offer.scope === "shipping") return 0;
  if (offer.minCartSubtotal && subtotal < offer.minCartSubtotal) return 0;
  let s = offer.benefitType === "flat" ? Number(offer.amount) || 0 : (subtotal * (Number(offer.percent) || 0)) / 100;
  if (offer.maxDiscount != null) s = Math.min(s, Number(offer.maxDiscount));
  return Math.max(0, Math.min(subtotal, s));
};

/* Coupons available for the products in the cart. `idsKey` is their ids, comma-joined. */
export default function useCartOffers(idsKey, active, userId) {
  const [coupons, setCoupons] = useState([]);
  useEffect(() => {
    if (!active) return undefined;
    if (!idsKey) { setCoupons([]); return undefined; }
    let alive = true;
    const token = localStorage.getItem("userToken");
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    Promise.all(
      idsKey.split(",").map((id) =>
        axios.get(`${API}/api/offers/for-product/${id}`, { headers }).then((r) => r.data).catch(() => [])
      )
    ).then((lists) => {
      if (!alive) return;
      const byCode = new Map();
      lists.flat().forEach((o) => { if (o?.couponCode && !byCode.has(o.couponCode)) byCode.set(o.couponCode, o); });
      setCoupons([...byCode.values()]);
    });
    return () => { alive = false; };
  }, [active, idsKey, userId]);
  return coupons;
}
