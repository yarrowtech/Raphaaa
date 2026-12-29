import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import axios from "axios";
import { ProductRow } from "./NewArrivalsRow";

/* Products the logged-in customer looked at last. Nothing is shown to guests or before the first view. */
const RecentlyViewedRow = ({ wishlistItems, onToggleWish }) => {
  const userId = useSelector((state) => state.auth.user?._id);
  const [viewed, setViewed] = useState({ userId: null, products: [] });

  useEffect(() => {
    const token = localStorage.getItem("userToken");
    if (!userId || !token) return;
    let alive = true;
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/recommendations/recently-viewed?limit=12`, { headers: { Authorization: `Bearer ${token}` } })
      .then(({ data }) => { if (alive) setViewed({ userId, products: Array.isArray(data) ? data : [] }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [userId]);

  if (!userId || viewed.userId !== userId || !viewed.products.length) return null;

  return (
    <section className="w-full bg-white pt-8 sm:pt-10" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <ProductRow fullWidth title="Recently Viewed" subtitle="Pick up where you left off" viewAllTo="/recently-viewed" products={viewed.products} wishlistItems={wishlistItems} onToggleWish={onToggleWish} />
      </div>
    </section>
  );
};

export default RecentlyViewedRow;
