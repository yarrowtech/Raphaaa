import React, { useEffect, useState } from "react";
import axios from "axios";
import ProductGrid from "../components/Products/ProductGrid";

const PreviouslyViewed = ({ hideWhenEmpty = false }) => {
  const [viewedProducts, setViewedProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem("userToken");
        if (!token) {
          setViewedProducts([]);
          return;
        }

        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/recommendations/recently-viewed?limit=12`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setViewedProducts(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to load recently viewed:", err);
        setViewedProducts([]);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  if (hideWhenEmpty && (loading || viewedProducts.length === 0)) return null;

  return (
    <div className="container mx-auto px-4 sm:px-6 py-10 md:py-12 pb-24 md:pb-12">
      <h2 className="text-2xl sm:text-3xl font-bold text-center mb-5 md:mb-6 text-sky-700">
        Previously Viewed
      </h2>
      {loading && (
        <p className="text-center text-sm text-gray-500">Loading…</p>
      )}
      {!loading && viewedProducts.length === 0 && (
        <p className="text-center text-sm text-gray-500">
          No recently viewed products yet.
        </p>
      )}
      {viewedProducts.length > 0 && <ProductGrid products={viewedProducts} variant="editorial" />}
    </div>
  );
};

export default PreviouslyViewed;
