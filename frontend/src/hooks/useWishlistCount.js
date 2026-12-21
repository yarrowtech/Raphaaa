import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";

/* Number of wishlist items for the logged-in user. Refreshes on the
   "wishlist-updated" window event (fired wherever the wishlist changes). */
const useWishlistCount = () => {
  const { user } = useSelector((s) => s.auth);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!user || !token) { setCount(0); return; }
    const refresh = () =>
      axios
        .get(`${import.meta.env.VITE_BACKEND_URL}/api/wishlist`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => setCount(Array.isArray(r.data) ? r.data.length : 0))
        .catch(() => {});
    refresh();
    window.addEventListener("wishlist-updated", refresh);
    return () => window.removeEventListener("wishlist-updated", refresh);
  }, [user]);

  return count;
};

export default useWishlistCount;
