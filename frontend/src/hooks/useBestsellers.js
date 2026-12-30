import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { cachedGet } from "../utils/httpCache";

/* Returns isBestseller(product): featured in Admin, or among the top-selling products. */
export default function useBestsellers() {
  const [topIds, setTopIds] = useState([]);
  useEffect(() => {
    let alive = true;
    cachedGet("best-sellers", () => axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/products/best-seller`), 5 * 60_000)
      .then((list) => { if (alive && Array.isArray(list)) setTopIds(list.map((p) => String(p.productId))); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return useCallback((product) => Boolean(product?.isFeatured) || topIds.includes(String(product?._id)), [topIds]);
}
