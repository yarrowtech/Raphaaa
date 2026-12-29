import { useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";

/* Delivery fee and free-delivery minimum from Admin → Shipping settings. Null until loaded. */
export default function useShippingConfig() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let alive = true;
    cachedGet("shipping-config", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/shipping-config`), 60_000)
      .then((d) => {
        if (alive && d) setConfig({ base: Number(d.baseShippingFee) || 0, freeAbove: Number(d.freeShippingThreshold) || 0 });
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return config;
}
